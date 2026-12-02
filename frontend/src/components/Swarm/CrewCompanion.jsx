import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { FINE_POINTER_QUERY, REDUCED_MOTION_QUERY } from "../../utils/device";
import {
  getCursorSpawnOrigin,
  emitCursorDispatch,
  consumePendingCrewLaunch,
  setCrewListenerReady,
  setVisitorPointer,
} from "../../utils/pointerBridge";
import {
  SWARM_CREW,
  AMBIENT_BANTER_PAIRS,
  SWARM_PAGE_LINES,
  CLICK_LINES,
  TOGGLE_CREW_SWARM_EVENT,
  CREW_SWARM_STATE_EVENT,
  resolveCrewAccent,
  resolveTargetQuip,
  pickRandom,
  pickCrewIdleLine,
} from "../../data/swarmCrew";
import CrewCursorSprites from "./CrewCursorSprites";
import {
  syncCanvasSize,
  pushSparks,
  stepAndDrawSparks,
  drawRibbonTrail,
  drawSpawnTether,
  drawSelectionMarquee,
  applyPillViewportFit,
} from "./swarmCanvasFx";

export { TOGGLE_CREW_SWARM_EVENT, CREW_SWARM_STATE_EVENT };

const COMPANION_Z = 100009;
const TRAIL_POINTS = 14;
const IDLE_DOCK_MS = 28000;
const AMBIENT_FIRST_MS = 8500;
const AMBIENT_COOLDOWN_MS = 22000;
const AMBIENT_STAY_MS = 7600;

// Orbital offsets around visitor pointer: left pills stay well left so labels never overlap reticle
const ORBIT_OFFSETS = [
  { x: -198, y: -58 },
  { x: 96, y: -68 },
  { x: -184, y: 74 },
  { x: 112, y: 68 },
];

function getKuroAnchor(index = 0) {
  const el = document.querySelector("[data-kuro-dock]");
  const j = [
    { x: -4, y: -4 },
    { x: 6, y: -2 },
    { x: -2, y: 6 },
    { x: 4, y: 4 },
  ][index % 4];
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) {
      return { x: r.left + r.width * 0.5 + j.x, y: r.top + r.height * 0.5 + j.y };
    }
  }
  return { x: 56 + j.x, y: Math.max(80, window.innerHeight - 56) + j.y };
}

function pageKeyFromPath(pathname) {
  const seg = (pathname || "/").split("/").filter(Boolean)[0] || "home";
  if (seg === "work") return "projects";
  return seg;
}

function pickVisibleShowcaseCard() {
  const cards = [...document.querySelectorAll("[data-build-card]:not(header), [data-intro-name-target]")];
  const visible = cards.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 80 && r.height > 40 && r.top >= 72 && r.bottom <= window.innerHeight - 60;
  });
  if (!visible.length) return null;
  return visible[Math.floor(Math.random() * visible.length)];
}

const CrewCompanion = memo(function CrewCompanion() {
  const { theme, crtMode } = useTheme();
  const isDark = theme === "dark";
  const themeRef = useRef({ dark: isDark, crt: crtMode });
  themeRef.current = { dark: isDark, crt: crtMode };

  const location = useLocation();
  const pageKeyRef = useRef(pageKeyFromPath(location.pathname));
  pageKeyRef.current = pageKeyFromPath(location.pathname);

  const [eligible, setEligible] = useState(false);
  const [active, setActive] = useState(false);
  const [crewMode, setCrewMode] = useState("idle"); // "idle" | "full" | "ambient"
  const activeRef = useRef(false);
  const modeRef = useRef("idle"); // "idle" | "full" | "ambient"
  const phaseRef = useRef("idle"); // "idle" | "launching" | "live" | "docking"
  const spawnedFromCursorRef = useRef(false);
  const launchStartedAtRef = useRef(0);
  const dockStartedAtRef = useRef(0);

  const canvasRef = useRef(null);
  const cursorRefs = useRef([]);
  const pointerRefs = useRef([]);
  const planeRefs = useRef([]);
  const pillRefs = useRef([]);
  const chatRefs = useRef([]);

  const pointerRef = useRef({
    x: typeof window !== "undefined" ? window.innerWidth * 0.5 : 400,
    y: typeof window !== "undefined" ? window.innerHeight * 0.45 : 300,
    lastMoved: 0,
  });
  const crewStateRef = useRef([]);
  const sparksRef = useRef([]);
  const inspectRef = useRef(null); // { agentIdx, rect, until }
  const ambientTargetsRef = useRef(null); // Map<agentIdx, { x, y }>
  const chatTimersRef = useRef([]);
  const agentChatTimersRef = useRef({});
  const ambientTimerRef = useRef(0);
  const banterIntervalRef = useRef(0);
  const rafRef = useRef(0);
  const lastTickRef = useRef(0);
  const lastHoverCheckRef = useRef(0);
  const lastHoveredElRef = useRef(null);
  const lastQuipAtRef = useRef(0);

  const broadcastState = useCallback((isOn) => {
    window.dispatchEvent(new CustomEvent(CREW_SWARM_STATE_EVENT, { detail: { active: isOn } }));
  }, []);

  const clearAgentTimers = useCallback((idx) => {
    const entry = agentChatTimersRef.current[idx];
    if (!entry) return;
    if (entry.typeId) window.clearInterval(entry.typeId);
    if (entry.clearId) window.clearTimeout(entry.clearId);
    delete agentChatTimersRef.current[idx];
  }, []);

  const clearChats = useCallback(() => {
    chatTimersRef.current.forEach((id) => window.clearTimeout(id));
    chatTimersRef.current = [];
    Object.keys(agentChatTimersRef.current).forEach((k) => clearAgentTimers(k));
    if (banterIntervalRef.current) {
      window.clearInterval(banterIntervalRef.current);
      banterIntervalRef.current = 0;
    }
    pillRefs.current.forEach((pill, i) => {
      if (pill) pill.removeAttribute("data-chatting");
      const chat = chatRefs.current[i];
      if (chat) chat.textContent = "";
    });
  }, [clearAgentTimers]);

  const sayChat = useCallback(
    (idx, text, holdMs = 3400) => {
      const pill = pillRefs.current[idx];
      const chat = chatRefs.current[idx];
      if (!pill || !chat || !text || !activeRef.current) return;

      // Cancel only this agent's previous timer so stale timeouts never cut new messages short
      clearAgentTimers(idx);
      const chars = [...text];
      const stayMs = Math.max(holdMs, 2600 + chars.length * 52);

      pill.setAttribute("data-chatting", "true");
      chat.textContent = "";
      let step = 0;
      const typeId = window.setInterval(() => {
        step += 1;
        if (!activeRef.current) {
          window.clearInterval(typeId);
          return;
        }
        chat.textContent = chars.slice(0, step).join("");
        if (step >= chars.length) {
          window.clearInterval(typeId);
          const clearId = window.setTimeout(() => {
            pill.removeAttribute("data-chatting");
            chat.textContent = "";
          }, stayMs);
          agentChatTimersRef.current[idx] = { typeId: 0, clearId };
          chatTimersRef.current.push(clearId);
        }
      }, 12);
      agentChatTimersRef.current[idx] = { typeId, clearId: 0 };
      chatTimersRef.current.push(typeId);
    },
    [clearAgentTimers],
  );

  const spawnSparks = useCallback((x, y, color, count = 6) => {
    pushSparks(sparksRef.current, x, y, color, count);
  }, []);

  const stopImmediately = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    lastTickRef.current = 0;
    clearChats();
    activeRef.current = false;
    modeRef.current = "idle";
    phaseRef.current = "idle";
    inspectRef.current = null;
    ambientTargetsRef.current = null;
    sparksRef.current = [];
    setCrewMode("idle");
    setActive(false);
    broadcastState(false);
  }, [broadcastState, clearChats]);

  const dockCrew = useCallback(() => {
    if (!activeRef.current || phaseRef.current === "docking") return;
    const wasFull = modeRef.current === "full";
    dockStartedAtRef.current = performance.now();
    phaseRef.current = "docking";
    clearChats();
    inspectRef.current = null;

    if (spawnedFromCursorRef.current) {
      emitCursorDispatch("gather");
    }
    // Kuro always docks back into the corner pixel dog while the rest head to cursor
    window.dispatchEvent(new CustomEvent("portfolio:kuro-swarm", { detail: { phase: "absorb" } }));

    if (wasFull) {
      const farewellIdx = Math.floor(Math.random() * SWARM_CREW.length);
      const farewell =
        farewellIdx === 1
          ? "*hops back in dog*"
          : pickRandom(["brb tea break!", "*back in cursor*", "catch ya later!", "poof!"]);
      sayChat(farewellIdx, farewell, 700);
    }
    broadcastState(false);
  }, [broadcastState, clearChats, sayChat]);

  const launchCrew = useCallback(
    ({ mode = "full" } = {}) => {
      if (!eligible) return;
      if (document.querySelector(".gi, .swarm-agent-node")) return;

      const origin0 = getCursorSpawnOrigin(0, getKuroAnchor);
      spawnedFromCursorRef.current = origin0.fromVisitorCursor;
      if (origin0.fromVisitorCursor) {
        pointerRef.current.x = origin0.anchorX;
        pointerRef.current.y = origin0.anchorY;
        emitCursorDispatch("split");
      }
      // Kuro (index 1) always hops out of the corner pixel dog even when the rest burst from CustomCursor
      window.dispatchEvent(new CustomEvent("portfolio:kuro-swarm", { detail: { phase: "launch" } }));
      pointerRef.current.lastMoved = performance.now();

      clearChats();

      const pair = pickRandom(AMBIENT_BANTER_PAIRS);
      const cameoSpeakers = mode === "ambient" ? new Set(pair.map((item) => item.who)) : null;

      let targetsMap = null;
      if (mode === "ambient") {
        const card = pickVisibleShowcaseCard();
        const rect = card?.getBoundingClientRect?.();
        const rawX = rect ? rect.right - 220 : window.innerWidth * 0.56;
        const rawY = rect ? rect.top + 16 : window.innerHeight * 0.34;
        const baseX = Math.max(44, Math.min(window.innerWidth - 290, rawX));
        const baseY = Math.max(88, Math.min(window.innerHeight - 180, rawY));
        targetsMap = new Map();
        const pairIdx = [...cameoSpeakers];
        targetsMap.set(pairIdx[0], { x: baseX, y: baseY });
        targetsMap.set(pairIdx[1], {
          x: Math.max(44, Math.min(window.innerWidth - 270, baseX + 42)),
          y: baseY + 86,
        });
        if (rect) {
          inspectRef.current = {
            agentIdx: pairIdx[0],
            cardEl: card,
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            until: performance.now() + 4200,
          };
        }
      }
      ambientTargetsRef.current = targetsMap;

      launchStartedAtRef.current = performance.now();
      crewStateRef.current = SWARM_CREW.map((agent, i) => {
        const k = getCursorSpawnOrigin(i, getKuroAnchor);
        const participating = !cameoSpeakers || cameoSpeakers.has(i);
        const burstAngle = [-2.4, -0.65, 2.35, 0.7][i % 4];
        const launchApexX = k.isKuroDog
          ? k.anchorX + 42
          : k.anchorX + Math.cos(burstAngle) * 76;
        const launchApexY = k.isKuroDog
          ? k.anchorY - 82
          : k.anchorY + Math.sin(burstAngle) * 58;
        return {
          ...agent,
          index: i,
          participating,
          x: k.x,
          y: k.y,
          vx: participating ? Math.cos(burstAngle) * 4.4 : 0,
          vy: participating ? (k.isKuroDog ? -5.6 : Math.sin(burstAngle) * 4.0) : 0,
          scale: 0.2,
          opacity: participating ? 1 : 0,
          rotate: -28,
          tetherLife: (k.fromVisitorCursor || k.isKuroDog) && participating ? 1 : 0,
          anchorX: k.anchorX,
          anchorY: k.anchorY,
          launchApexX,
          launchApexY,
          trail: [],
        };
      });

      activeRef.current = true;
      modeRef.current = mode;
      phaseRef.current = "launching";
      setCrewMode(mode);
      setActive(true);
      broadcastState(mode === "full");

      const launchTimer = window.setTimeout(() => {
        if (!activeRef.current || phaseRef.current !== "launching") return;
        phaseRef.current = "live";

        if (mode === "ambient") {
          sayChat(pair[0].who, pair[0].text, 4400);
          const replyTimer = window.setTimeout(() => {
            if (activeRef.current && phaseRef.current === "live") {
              sayChat(pair[1].who, pair[1].text, 4200);
            }
          }, 900);
          const leaveTimer = window.setTimeout(() => {
            if (activeRef.current && modeRef.current === "ambient") {
              dockCrew();
            }
          }, AMBIENT_STAY_MS);
          chatTimersRef.current.push(replyTimer, leaveTimer);
          return;
        }

      // Full interactive crew launch greeting + periodic non-repeating duo banter
        const pageLines = SWARM_PAGE_LINES[pageKeyRef.current] || SWARM_CREW[0].idleLines;
        sayChat(0, pickRandom(pageLines), 3800);
        const t2 = window.setTimeout(() => {
          if (activeRef.current && phaseRef.current === "live") {
            const partner = pickRandom([1, 2, 3]);
            sayChat(partner, pickCrewIdleLine(SWARM_CREW[partner].id), 3600);
          }
        }, 560);
        chatTimersRef.current.push(t2);

        banterIntervalRef.current = window.setInterval(() => {
          if (!activeRef.current || modeRef.current !== "full" || phaseRef.current !== "live") return;
          if (performance.now() - lastQuipAtRef.current < 3400) return;
          const duet = pickRandom(AMBIENT_BANTER_PAIRS);
          sayChat(duet[0].who, duet[0].text, 4000);
          const rId = window.setTimeout(() => {
            if (activeRef.current && phaseRef.current === "live") {
              sayChat(duet[1].who, duet[1].text, 3800);
            }
          }, 950);
          chatTimersRef.current.push(rId);
        }, 7800);
      }, 420);
      chatTimersRef.current.push(launchTimer);
    },
    [broadcastState, clearChats, dockCrew, eligible, sayChat],
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const fine = window.matchMedia(FINE_POINTER_QUERY);
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => setEligible(fine.matches && !reduced.matches);
    sync();
    fine.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      fine.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  // Honor any toggle triggered while lazy chunk was loading
  useEffect(() => {
    if (!eligible || !consumePendingCrewLaunch()) return undefined;
    const t = window.setTimeout(() => launchCrew({ mode: "full" }), 40);
    return () => window.clearTimeout(t);
  }, [eligible, launchCrew]);

  // Gentle ambient cameos when living quietly on a page (no clutter while busy/modal/typing)
  useEffect(() => {
    if (!eligible) return undefined;

    const scheduleCameo = (waitMs) => {
      window.clearTimeout(ambientTimerRef.current);
      ambientTimerRef.current = window.setTimeout(() => {
        const busy =
          activeRef.current ||
          document.querySelector(".gi, .swarm-agent-node, .toast") ||
          document.documentElement.classList.contains("portfolio-modal-open") ||
          document.activeElement?.closest?.("input, textarea, select, [contenteditable='true']");
        if (!busy && !document.hidden) {
          launchCrew({ mode: "ambient" });
        }
        scheduleCameo(AMBIENT_COOLDOWN_MS);
      }, waitMs);
    };

    scheduleCameo(AMBIENT_FIRST_MS);
    return () => window.clearTimeout(ambientTimerRef.current);
  }, [eligible, location.pathname, launchCrew]);

  // Track pointer interactions & summon toggle shortcut (Ctrl+Alt+S)
  useEffect(() => {
    if (!eligible) return undefined;

    const onPointerMove = (event) => {
      pointerRef.current.x = event.clientX;
      pointerRef.current.y = event.clientY;
      pointerRef.current.lastMoved = performance.now();

      if (!activeRef.current || phaseRef.current !== "live" || modeRef.current !== "full") return;
      const now = performance.now();
      if (now - lastHoverCheckRef.current < 160) return;
      lastHoverCheckRef.current = now;

      const card = event.target?.closest?.("[data-build-card], [data-kuro-dock], [data-intro-name-target], a, button");
      if (!card || card === lastHoveredElRef.current) return;
      lastHoveredElRef.current = card;

      const quip = resolveTargetQuip(card);
      if (quip && now - lastQuipAtRef.current > 2100) {
        lastQuipAtRef.current = now;
        const rect = card.getBoundingClientRect();
        if (rect.width > 36 && rect.height > 20 && rect.width < window.innerWidth * 0.92) {
          inspectRef.current = {
            agentIdx: quip.who,
            cardEl: card,
            rect: {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            },
            until: now + 2600,
          };
          sayChat(quip.who, quip.text, 3600);
        }
      }
    };

    const onPointerDown = (event) => {
      pointerRef.current.x = event.clientX;
      pointerRef.current.y = event.clientY;
      pointerRef.current.lastMoved = performance.now();

      if (!activeRef.current || phaseRef.current !== "live") return;
      if (event.target?.closest?.("[data-crew-dock-btn]")) return;

      if (modeRef.current === "ambient") return;

      const themeState = themeRef.current;
      crewStateRef.current.forEach((a, i) => {
        if (!a.participating) return;
        const dx = a.x - event.clientX;
        const dy = a.y - event.clientY;
        const d = Math.hypot(dx, dy) || 1;
        a.vx += (dx / d) * (5.5 + i * 0.6);
        a.vy += (dy / d) * (5.5 + i * 0.6);
        spawnSparks(a.x, a.y, resolveCrewAccent(a, themeState), 4);
      });

      const now = performance.now();
      if (now - lastQuipAtRef.current > 1600) {
        lastQuipAtRef.current = now;
        const idx = Math.floor(Math.random() * SWARM_CREW.length);
        sayChat(idx, pickRandom(CLICK_LINES), 1200);
      }
    };

    const onKeyDown = (event) => {
      if (event.code === "KeyS" && event.ctrlKey && event.altKey) {
        if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
        event.preventDefault();
        if (activeRef.current && modeRef.current === "full") dockCrew();
        else launchCrew({ mode: "full" });
        return;
      }
      if (event.key === "Escape" && activeRef.current) {
        dockCrew();
      }
    };

    const onToggleEvent = (event) => {
      const desired = event?.detail?.active;
      const isFullActive = activeRef.current && modeRef.current === "full";
      if (desired === true) {
        if (!isFullActive) launchCrew({ mode: "full" });
      } else if (desired === false) {
        if (activeRef.current) dockCrew();
      } else if (isFullActive) {
        dockCrew();
      } else {
        launchCrew({ mode: "full" });
      }
    };

    const onDoubleClick = (event) => {
      if (
        event.target?.closest?.(
          "input, textarea, select, [contenteditable='true'], [data-crew-dock-btn]",
        )
      ) {
        return;
      }
      if (!event.target?.closest?.("pre, code")) {
        window.getSelection?.()?.removeAllRanges?.();
      }
      pointerRef.current.x = event.clientX;
      pointerRef.current.y = event.clientY;
      pointerRef.current.lastMoved = performance.now();
      setVisitorPointer({ x: event.clientX, y: event.clientY, active: true });

      const isFullActive =
        activeRef.current &&
        modeRef.current === "full" &&
        phaseRef.current !== "docking";
      if (isFullActive) {
        dockCrew();
      } else {
        launchCrew({ mode: "full" });
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("dblclick", onDoubleClick);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(TOGGLE_CREW_SWARM_EVENT, onToggleEvent);
    setCrewListenerReady(true);

    return () => {
      setCrewListenerReady(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("dblclick", onDoubleClick);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(TOGGLE_CREW_SWARM_EVENT, onToggleEvent);
    };
  }, [eligible, dockCrew, launchCrew, sayChat, spawnSparks]);

  // dt-normalized physics loop when active
  useEffect(() => {
    if (!active) return undefined;
    lastTickRef.current = 0;

    const tick = (now) => {
      if (!activeRef.current) {
        rafRef.current = 0;
        lastTickRef.current = 0;
        return;
      }

      if (document.querySelector(".swarm-agent-node")) {
        stopImmediately();
        return;
      }

      const prevNow = lastTickRef.current || now;
      lastTickRef.current = now;
      const dtScale = Math.min(2.2, Math.max(0.4, (now - prevNow) / 16.667));
      const vDamp = Math.pow(0.84, dtScale);
      const scaleLerp = 1 - Math.pow(0.78, dtScale);

      if (
        modeRef.current === "full" &&
        phaseRef.current === "live" &&
        now - pointerRef.current.lastMoved > IDLE_DOCK_MS
      ) {
        dockCrew();
      }

      const crew = crewStateRef.current;
      const themeState = themeRef.current;
      const vp = pointerRef.current;
      const canvasInfo = syncCanvasSize(canvasRef.current);
      const ctx = canvasInfo?.ctx;
      if (ctx) {
        ctx.clearRect(0, 0, canvasInfo.w, canvasInfo.h);
      }

      if (inspectRef.current && now > inspectRef.current.until) {
        inspectRef.current = null;
      }

      const liveInspectRect = (() => {
        if (!inspectRef.current) return null;
        const { cardEl, rect } = inspectRef.current;
        if (cardEl?.isConnected) {
          const r = cardEl.getBoundingClientRect();
          if (r.width > 10 && r.height > 10) return r;
        }
        return rect || null;
      })();

      let allDocked = true;

      for (let i = 0; i < crew.length; i += 1) {
        const a = crew[i];
        if (!a.participating) {
          const el = cursorRefs.current[i];
          if (el) el.style.opacity = "0";
          continue;
        }
        const accent = resolveCrewAccent(a, themeState);

        let targetX = a.x;
        let targetY = a.y;
        let targetScale = 1;
        let targetOpacity = 1;

        if (phaseRef.current === "docking") {
          const anchor = getCursorSpawnOrigin(i, getKuroAnchor);
          // Kuro (index 1) always returns to pixel dog; Aryan/Ishani/Mayhem return to CustomCursor
          const endPt = anchor.fromVisitorCursor ? anchor : getKuroAnchor(i);
          const dockArcPhase = now - dockStartedAtRef.current < 130;
          if (dockArcPhase && i === 1) {
            targetX = endPt.x + 26;
            targetY = endPt.y - 52;
            targetScale = 0.65;
            targetOpacity = 0.92;
          } else {
            targetX = endPt.x;
            targetY = endPt.y;
            targetScale = 0.14;
            targetOpacity = 0;
          }
          if (dockArcPhase || Math.hypot(endPt.x - a.x, endPt.y - a.y) > 16 || a.opacity > 0.08) {
            allDocked = false;
          }
        } else {
          allDocked = false;
          if (phaseRef.current === "launching" && now - launchStartedAtRef.current < 210) {
            targetX = a.launchApexX;
            targetY = a.launchApexY;
          } else if (modeRef.current === "ambient" && ambientTargetsRef.current?.has(i)) {
            const pt = ambientTargetsRef.current.get(i);
            targetX = pt.x + Math.sin(now * 0.002 + i * 2.1) * 10;
            targetY = pt.y + Math.cos(now * 0.0022 + i * 1.8) * 8;
          } else if (inspectRef.current && inspectRef.current.agentIdx === i && liveInspectRect) {
            targetX = Math.min(window.innerWidth - 52, liveInspectRect.left + liveInspectRect.width - 14);
            targetY = Math.max(24, liveInspectRect.top + 12);
          } else {
            const swayX = Math.sin(now * 0.002 + i * 1.9) * 14;
            const swayY = Math.cos(now * 0.0023 + i * 2.4) * 12;
            targetX = vp.x + ORBIT_OFFSETS[i].x + swayX;
            targetY = vp.y + ORBIT_OFFSETS[i].y + swayY;
          }
        }

        if (phaseRef.current === "live") {
          targetX = Math.max(24, Math.min(window.innerWidth - 40, targetX));
          targetY = Math.max(24, Math.min(window.innerHeight - 48, targetY));
        }

        const seekGain = (phaseRef.current === "docking" ? 0.13 : 0.068) * dtScale;
        let ax = (targetX - a.x) * seekGain;
        let ay = (targetY - a.y) * seekGain;

        if (phaseRef.current !== "docking") {
          const isAnyChatting = pillRefs.current[i]?.getAttribute("data-chatting") === "true";
          const minSep = isAnyChatting ? 124 : 88;
          for (let j = 0; j < crew.length; j += 1) {
            if (i === j || !crew[j].participating) continue;
            const o = crew[j];
            const sdx = a.x - o.x;
            const sdy = a.y - o.y;
            const d = Math.hypot(sdx, sdy);
            if (d > 0.1 && d < minSep) {
              const push = ((minSep - d) / minSep) * (isAnyChatting ? 1.15 : 0.85) * dtScale;
              ax += (sdx / d) * push;
              ay += (sdy / d) * push;
            }
          }

          if (modeRef.current === "full") {
            const mdx = a.x - vp.x;
            const mdy = a.y - vp.y;
            const md = Math.hypot(mdx, mdy);
            if (md > 0.1 && md < 68 && !(inspectRef.current?.agentIdx === i)) {
              const dodge = ((68 - md) / 68) * 1.45 * dtScale;
              ax += (mdx / md) * dodge;
              ay += (mdy / md) * dodge;
            }
          }
        }

        a.vx = (a.vx + ax) * vDamp;
        a.vy = (a.vy + ay) * vDamp;
        a.x += a.vx * dtScale;
        a.y += a.vy * dtScale;
        if (phaseRef.current === "live") {
          a.x = Math.max(20, Math.min(window.innerWidth - 28, a.x));
          a.y = Math.max(20, Math.min(window.innerHeight - 36, a.y));
        }
        a.scale += (targetScale - a.scale) * scaleLerp;
        a.opacity += (targetOpacity - a.opacity) * scaleLerp;

        const isFlyingPlane = phaseRef.current === "launching" || phaseRef.current === "docking";
        const desiredRot = isFlyingPlane
          ? (Math.atan2(a.vy, a.vx) * 180) / Math.PI
          : Math.max(-14, Math.min(14, a.vx * 1.35));
        let rotDelta = desiredRot - a.rotate;
        while (rotDelta > 180) rotDelta -= 360;
        while (rotDelta < -180) rotDelta += 360;
        a.rotate += rotDelta * scaleLerp;

        if (a.tetherLife > 0.02) {
          a.tetherLife = Math.max(0, a.tetherLife - 0.055 * dtScale);
          if (ctx) {
            drawSpawnTether(ctx, { x: a.anchorX, y: a.anchorY }, { x: a.x, y: a.y }, accent, a.tetherLife);
          }
        }

        if (Math.hypot(a.vx, a.vy) > 0.85 && a.opacity > 0.2) {
          a.trail.push({ x: a.x, y: a.y });
          if (a.trail.length > TRAIL_POINTS) a.trail.shift();
        } else if (a.trail.length > 0) {
          a.trail.shift();
        }

        if (ctx) {
          drawRibbonTrail(ctx, a.trail, accent, a.opacity, 2.4);
        }

        const el = cursorRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0) scale(${a.scale.toFixed(3)})`;
          el.style.opacity = a.opacity.toFixed(3);
          el.style.setProperty("--swarm-accent", accent);
          el.style.setProperty("--swarm-pill-ink", themeState.dark || themeState.crt ? "#0b0b0e" : "#ffffff");
        }
        applyPillViewportFit(pillRefs.current[i], a.x, a.y);
        const ptr = pointerRefs.current[i];
        const pln = planeRefs.current[i];
        if (ptr && pln) {
          ptr.style.display = isFlyingPlane ? "none" : "block";
          pln.style.display = isFlyingPlane ? "block" : "none";
          if (isFlyingPlane) pln.style.transform = `rotate(${a.rotate.toFixed(1)}deg)`;
          else ptr.style.transform = `rotate(${a.rotate.toFixed(1)}deg)`;
        }
      }

      if (ctx && inspectRef.current && liveInspectRect && phaseRef.current === "live") {
        const { agentIdx } = inspectRef.current;
        const inspAccent = resolveCrewAccent(SWARM_CREW[agentIdx], themeState);
        drawSelectionMarquee(ctx, {
          sx: liveInspectRect.left,
          sy: liveInspectRect.top,
          w: liveInspectRect.width,
          h: liveInspectRect.height,
          accent: inspAccent,
          darkText: themeState.dark || themeState.crt,
          alpha: modeRef.current === "ambient" ? 0.45 : 0.65,
        });
      }

      if (ctx && sparksRef.current.length > 0) {
        sparksRef.current = stepAndDrawSparks(ctx, sparksRef.current, dtScale);
      }

      if (phaseRef.current === "docking" && allDocked) {
        stopImmediately();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [active, dockCrew, stopImmediately]);

  useEffect(() => () => stopImmediately(), [stopImmediately]);

  if (!eligible || !active) return null;

  return createPortal(
    <>
      <canvas
        ref={canvasRef}
        className="fixed inset-0 pointer-events-none w-full h-full"
        style={{ zIndex: COMPANION_Z - 1 }}
        aria-hidden="true"
      />
      <CrewCursorSprites
        zIndex={COMPANION_Z}
        nodeClassName="crew-companion-node"
        cursorRefs={cursorRefs}
        pointerRefs={pointerRefs}
        planeRefs={planeRefs}
        pillRefs={pillRefs}
        chatRefs={chatRefs}
      />

      {crewMode === "full" && (
        <button
          type="button"
          data-crew-dock-btn
          onClick={dockCrew}
          className="fixed bottom-24 right-4 xl:bottom-5 xl:right-6 z-[70] hidden md:inline-flex items-center gap-2 border-2 border-outline bg-surface px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-on-surface shadow-[3px_3px_0_var(--shadow-color)] hover:bg-primary-container hover:text-on-primary-container transition-colors cursor-none"
          aria-label="Dock cursor crew"
        >
          <span className="inline-block h-2 w-2 bg-green-500 animate-pulse" aria-hidden="true" />
          <span>Crew Live (4) · Dblclick / Esc to dock</span>
        </button>
      )}
    </>,
    document.body,
  );
});

export default CrewCompanion;
