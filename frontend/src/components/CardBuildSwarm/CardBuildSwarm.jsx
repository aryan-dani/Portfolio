import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "../../context/ThemeContext";
import {
  FINE_POINTER_QUERY,
  REDUCED_MOTION_QUERY,
} from "../../utils/device";
import { getPortfolioScrollY, smoothScrollTo, smoothScrollToTop } from "../../utils/smoothScroll";
import { getCursorSpawnOrigin, emitCursorDispatch } from "../../utils/pointerBridge";
import {
  SWARM_CREW,
  SWARM_PAGE_LINES,
  DODGE_LINES,
  resolveCrewAccent,
  resolveTargetQuip,
  pickRandom,
} from "../../data/swarmCrew";
import CrewCursorSprites from "../Swarm/CrewCursorSprites";
import {
  syncCanvasSize,
  pushSparks,
  stepAndDrawSparks,
  drawRibbonTrail,
  drawSpawnTether,
  drawSelectionMarquee,
  applyPillViewportFit,
} from "../Swarm/swarmCanvasFx";

const INTRO_Z = 100008;
const STORAGE_PREFIX = "portfolio_card_build:";
const BLURB_MAX = 68;
const FULL_TYPE_LIMIT = 9;
const FAST_SWEEP_KEYS = new Set(["skills", "achievements"]);
const ROW_TOLERANCE = 56;
const PEN_MS = 22;
const CHAOS_PEN_MS = 18;
const CHAOS_FLY_MS = 96;
const CHARGE_DWELL_MS = 38;
const STROKE_MS = 205;
const TYPE_MS = 22;
const META_TAP_MS = 24;
const IDLE_POLL_MS = 110;
const KURO_SWARM_EVENT = "portfolio:kuro-swarm";
const REPLAY_SWARM_EVENT = "portfolio:replay-swarm";
const KURO_LAUNCH_MS = 380;
const KURO_DOCK_MS = 460;
const KURO_STAGGER_MS = 55;
const TRAIL_POINTS = 14;

function storageKeyFor(id) {
  return `${STORAGE_PREFIX}${id}`;
}

function isAutomationClient() {
  if (typeof navigator === "undefined") return true;
  if (navigator.webdriver) return true;
  const ua = navigator.userAgent || "";
  return /bot|crawl|spider|lighthouse|pagespeed|chrome-lighthouse|headless/i.test(ua);
}

function waitForBootDone() {
  return new Promise((resolve) => {
    const check = () => {
      if (!document.querySelector(".page-loader, .grounded-intro, .gi")) {
        resolve();
        return;
      }
      window.setTimeout(check, 80);
    };
    check();
  });
}

function spawnPoint(index, vw, vh) {
  const pads = [
    { x: vw * 0.1, y: vh * 0.2 },
    { x: vw * 0.82, y: vh * 0.18 },
    { x: vw * 0.14, y: vh * 0.7 },
    { x: vw * 0.78, y: vh * 0.66 },
  ];
  return pads[index % pads.length];
}

function exitPoint(index, vw, vh) {
  const exits = [
    { x: -90, y: vh * 0.28 },
    { x: vw + 90, y: vh * 0.22 },
    { x: vw * 0.18, y: vh + 90 },
    { x: vw * 0.88, y: -90 },
  ];
  return exits[index % exits.length];
}

function getKuroDockPoint(index = 0) {
  const el = document.querySelector("[data-kuro-dock]");
  const jitter = [
    { x: -6, y: -4 },
    { x: 8, y: -2 },
    { x: -2, y: 6 },
    { x: 5, y: 4 },
  ][index % 4];
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) {
      return {
        x: r.left + r.width * 0.5 + jitter.x,
        y: r.top + r.height * 0.52 + jitter.y,
      };
    }
  }
  return {
    x: 56 + jitter.x,
    y: Math.max(80, window.innerHeight - 56) + jitter.y,
  };
}

function docTop(el) {
  return el.getBoundingClientRect().top + getPortfolioScrollY();
}

function isInViewport(el, margin = 80) {
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  return (
    rect.bottom >= -margin &&
    rect.top <= window.innerHeight + margin &&
    rect.right >= -margin &&
    rect.left <= window.innerWidth + margin
  );
}

function collectAllCards(scope) {
  if (!scope) return [];
  return [...scope.querySelectorAll("[data-build-card]")].filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 4 && rect.height > 4;
  });
}

// Smooth "pause + charge -> fast whoosh -> crisp lock" progress curve for card strokes
function easeChargeWhoosh(t) {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.18) {
    const p = clamped / 0.18;
    return 0.08 * p * p;
  }
  if (clamped < 0.86) {
    const p = (clamped - 0.18) / 0.68;
    return 0.08 + 0.86 * (1 - Math.pow(1 - p, 2.2));
  }
  const p = (clamped - 0.86) / 0.14;
  return 0.94 + 0.06 * (1 - (1 - p) ** 2);
}

// Smooth quadratic Bezier sampler for fluid between-card arcs
function sampleQuadArc(from, via, to, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * from.x + 2 * mt * t * via.x + t * t * to.x,
    y: mt * mt * from.y + 2 * mt * t * via.y + t * t * to.y,
  };
}

function groupIntoRows(cards) {
  const sorted = [...cards].sort((a, b) => {
    const dy = docTop(a) - docTop(b);
    if (Math.abs(dy) > ROW_TOLERANCE) return dy;
    return a.getBoundingClientRect().left - b.getBoundingClientRect().left;
  });

  const rows = [];
  for (const card of sorted) {
    const top = docTop(card);
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.top - top) <= ROW_TOLERANCE) {
      last.cards.push(card);
    } else {
      rows.push({ top, cards: [card] });
    }
  }
  return rows.map((row) => row.cards);
}

function pickStarterCards(cards) {
  const headers = cards.filter((card) => card.tagName === "HEADER");
  const rest = cards.filter((card) => card.tagName !== "HEADER");
  const visible = rest.filter((card) => isInViewport(card, 140));
  const pool = visible.length ? visible : rest;
  return [...headers, ...pool.slice(0, 4)];
}

function setPhase(card, phase) {
  if (!card) return;
  if (phase) card.setAttribute("data-build-phase", phase);
  else card.removeAttribute("data-build-phase");
}

function resetDrawVars(card) {
  if (!card) return;
  card.style.setProperty("--draw-top", "0%");
  card.style.setProperty("--draw-right", "0%");
  card.style.setProperty("--draw-bottom", "0%");
  card.style.setProperty("--draw-left", "0%");
  card.style.removeProperty("--media-reveal");
  card.removeAttribute("data-framed");
}

function clearBuildAttrs(card) {
  if (!card) return;
  resetDrawVars(card);
  card.classList.remove("build-typing");
  card.querySelectorAll("[data-writing], [data-written], [data-built], [data-media-open]").forEach((el) => {
    el.removeAttribute("data-writing");
    el.removeAttribute("data-written");
    el.removeAttribute("data-built");
    el.removeAttribute("data-media-open");
  });
  const media = card.querySelector('[data-build-part="media"]');
  if (media) media.style.removeProperty("clip-path");
}

function isPlainTextPart(el) {
  if (!el) return false;
  const nodes = [...el.childNodes].filter(
    (n) => !(n.nodeType === Node.TEXT_NODE && !(n.textContent || "").trim()),
  );
  if (nodes.length === 0) return true;
  return nodes.length === 1 && nodes[0].nodeType === Node.TEXT_NODE;
}

function stashOriginals(card, store) {
  const titles = [...card.querySelectorAll('[data-build-part="title"]')];
  const blurbs = [...card.querySelectorAll('[data-build-part="blurb"]')];
  const title = titles[0];
  const blurb = blurbs[0];
  store.set(card, {
    titles: titles.map((el) => ({ text: el.textContent ?? "", plain: isPlainTextPart(el) })),
    blurbs: blurbs.map((el) => ({ text: el.textContent ?? "", plain: isPlainTextPart(el) })),
    title: title?.textContent ?? "",
    blurb: blurb?.textContent ?? "",
    titlePlain: isPlainTextPart(title),
    blurbPlain: isPlainTextPart(blurb),
  });
}

function restoreOriginals(card, store) {
  const saved = store.get(card);
  if (!saved) return;
  const titles = [...card.querySelectorAll('[data-build-part="title"]')];
  const blurbs = [...card.querySelectorAll('[data-build-part="blurb"]')];
  const media = card.querySelector('[data-build-part="media"]');
  titles.forEach((title, index) => {
    const part = saved.titles?.[index];
    if (part?.plain) title.textContent = part.text;
    else if (!saved.titles && index === 0 && saved.titlePlain) title.textContent = saved.title;
    title.removeAttribute("data-writing");
    title.setAttribute("data-written", "");
  });
  blurbs.forEach((blurb, index) => {
    const part = saved.blurbs?.[index];
    if (part?.plain) blurb.textContent = part.text;
    else if (!saved.blurbs && index === 0 && saved.blurbPlain) blurb.textContent = saved.blurb;
    blurb.removeAttribute("data-writing");
    blurb.setAttribute("data-written", "");
  });
  card.querySelectorAll('[data-build-part="meta"] > *').forEach((el) => {
    el.setAttribute("data-built", "");
  });
  if (media) {
    media.style.removeProperty("clip-path");
    media.setAttribute("data-media-open", "");
  }
  card.setAttribute("data-framed", "");
  resetDrawVars(card);
  card.classList.remove("build-typing");
}

function truncateBlurb(text) {
  const raw = (text || "").trim();
  if (raw.length <= BLURB_MAX) return raw;
  return `${raw.slice(0, BLURB_MAX).trimEnd()}...`;
}

function caretPoint(el) {
  if (!el) return { x: 0, y: 0 };
  const rect = el.getBoundingClientRect();
  const textNode = el.firstChild;
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) {
    return { x: rect.left + 6, y: rect.top + rect.height * 0.55 };
  }
  const len = textNode.textContent?.length ?? 0;
  if (len === 0) {
    return { x: rect.left + 4, y: rect.top + rect.height * 0.55 };
  }
  const range = document.createRange();
  range.setStart(textNode, len);
  range.setEnd(textNode, len);
  const rects = range.getClientRects();
  const tip = rects[rects.length - 1];
  if (!tip || (tip.width === 0 && tip.height === 0)) {
    return {
      x: rect.left + Math.min(rect.width - 4, 8 + len * 7),
      y: rect.top + rect.height * 0.55,
    };
  }
  return { x: tip.right, y: tip.top + tip.height * 0.55 };
}

function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
}

function diagonalVia(from, to, bias = 1, amount = 0.34) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const shove = Math.min(130, len * amount) * bias;
  return {
    x: mx - (dy / len) * shove,
    y: my + (dx / len) * shove,
  };
}

function headingBetween(from, to) {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

function emitKuroSwarm(phase) {
  window.dispatchEvent(
    new CustomEvent(KURO_SWARM_EVENT, { detail: { phase } }),
  );
}

function prepareCardForBuild(card, store) {
  let saved = store.get(card);
  if (!saved || (!saved.title && !saved.blurb)) {
    stashOriginals(card, store);
    saved = store.get(card) || {
      title: "",
      blurb: "",
      titlePlain: true,
      blurbPlain: true,
    };
  }
  clearBuildAttrs(card);
  resetDrawVars(card);
  const isHeader = card.tagName === "HEADER";
  const titles = [...card.querySelectorAll('[data-build-part="title"]')];
  const blurbs = [...card.querySelectorAll('[data-build-part="blurb"]')];
  if (!isHeader) {
    titles.forEach((title, index) => {
      const part = saved.titles?.[index];
      const plain = part ? part.plain : index === 0 && saved.titlePlain;
      if (plain) title.textContent = "";
    });
    blurbs.forEach((blurb, index) => {
      const part = saved.blurbs?.[index];
      const plain = part ? part.plain : index === 0 && saved.blurbPlain;
      if (plain) blurb.textContent = "";
    });
  }
  const media = card.querySelector('[data-build-part="media"]');
  if (media) media.style.clipPath = "inset(0 100% 0 0)";
  return saved;
}

function maybeFinishCard(card, progress, onFinishPoint) {
  const p = progress.get(card);
  if (!p || p.done) return;
  const edgesOk = p.edges.top && p.edges.right && p.edges.bottom && p.edges.left;
  if (edgesOk && !p.framed) {
    p.framed = true;
    card.setAttribute("data-framed", "");
    card.style.setProperty("--draw-top", "100%");
    card.style.setProperty("--draw-right", "100%");
    card.style.setProperty("--draw-bottom", "100%");
    card.style.setProperty("--draw-left", "100%");
  }
  if (edgesOk && p.media && p.title && p.blurb && p.metaLeft <= 0) {
    p.done = true;
    setPhase(card, "done");
    if (onFinishPoint) {
      const r = card.getBoundingClientRect();
      onFinishPoint({ x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 });
    }
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      card.animate(
        [
          { transform: "translate(-4px, -4px)" },
          { transform: "translate(1px, 1px)", offset: 0.55 },
          { transform: "translate(0, 0)" },
        ],
        { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }
}

function enqueueCardJobs(card, queue, progress, store, activeCards) {
  if (progress.has(card) || activeCards.has(card)) return;
  const saved = prepareCardForBuild(card, store);
  const isHeader = card.tagName === "HEADER";
  setPhase(card, "chaos");
  activeCards.add(card);

  const mediaEl = card.querySelector('[data-build-part="media"]');
  const titleEls = [...card.querySelectorAll('[data-build-part="title"]')];
  const blurbEls = [...card.querySelectorAll('[data-build-part="blurb"]')];
  const metaEl = card.querySelector('[data-build-part="meta"]');
  const allMetaKids = metaEl ? [...metaEl.children] : [];
  const metaKids = isHeader ? allMetaKids.slice(0, 3) : allMetaKids;
  if (isHeader && allMetaKids.length > 3) {
    allMetaKids.slice(3).forEach((el) => el.setAttribute("data-built", ""));
  }

  progress.set(card, {
    edges: { top: false, right: false, bottom: false, left: false },
    framed: false,
    media: !mediaEl,
    title: titleEls.length === 0,
    blurb: blurbEls.length === 0,
    titleLeft: titleEls.length,
    blurbLeft: blurbEls.length,
    metaLeft: metaKids.length,
    done: false,
    busy: 0,
    saved,
  });

  for (const edge of ["top", "right", "bottom", "left"]) {
    queue.push({ type: "edge", edge, card });
  }
  if (mediaEl) queue.push({ type: "media", card, el: mediaEl });
  titleEls.forEach((el, index) => {
    const part = saved.titles?.[index] || { text: saved.title, plain: saved.titlePlain };
    queue.push({ type: "title", card, el, text: part.text, plain: !isHeader && part.plain });
  });
  blurbEls.forEach((el, index) => {
    const part = saved.blurbs?.[index] || { text: saved.blurb, plain: saved.blurbPlain };
    queue.push({ type: "blurb", card, el, text: part.text, plain: !isHeader && part.plain });
  });
  metaKids.forEach((el, index) => {
    queue.push({ type: "meta", card, el, index });
  });
}

function claimJob(queue, progress, preferCard) {
  if (queue.length === 0) return null;
  if (preferCard) {
    const idx = queue.findIndex((j) => j.card === preferCard);
    if (idx >= 0) return queue.splice(idx, 1)[0];
  }
  // Spread agents onto unstarted visible cards first for genuine 4-cursor parallelism
  const freeIdx = queue.findIndex((j) => (progress.get(j.card)?.busy || 0) === 0);
  if (freeIdx >= 0) return queue.splice(freeIdx, 1)[0];
  const busyIdx = queue.findIndex((j) => (progress.get(j.card)?.busy || 0) > 0);
  if (busyIdx >= 0) return queue.splice(busyIdx, 1)[0];
  return queue.shift();
}

function makeInitialPhysicsState() {
  return SWARM_CREW.map((agent, index) => ({
    ...agent,
    index,
    x: -120,
    y: -120,
    tx: -120,
    ty: -120,
    vx: 0,
    vy: 0,
    scale: 0.85,
    targetScale: 0.85,
    opacity: 0,
    targetOpacity: 0,
    rotate: 0,
    targetRotate: 0,
    flight: "dock",
    pulse: 0,
    tetherLife: 0,
    anchorX: -120,
    anchorY: -120,
    trail: [],
    activeBox: null,
  }));
}

const CardBuildSwarm = memo(function CardBuildSwarm({
  storageKey,
  scopeRef,
  enabled = true,
  mode = "chaos",
}) {
  const chaos = mode === "chaos";
  const { theme, crtMode } = useTheme();
  const isDark = theme === "dark";
  const themeRef = useRef({ dark: isDark, crt: crtMode });
  themeRef.current = { dark: isDark, crt: crtMode };

  const timersRef = useRef([]);
  const generationRef = useRef(0);
  const enabledRef = useRef(enabled);
  const eligibleRef = useRef(false);
  const playingRef = useRef(false);
  const unmountedRef = useRef(false);
  const ignoreAbortRef = useRef(false);
  const originalsRef = useRef(new WeakMap());
  const observerRef = useRef(null);
  const revealedRef = useRef(new WeakSet());

  // High-frequency DOM + Canvas physics refs (zero per-frame React re-renders)
  const agentsRef = useRef(makeInitialPhysicsState());
  const cursorElsRef = useRef([]);
  const pointerElsRef = useRef([]);
  const planeElsRef = useRef([]);
  const pillElsRef = useRef([]);
  const chatElsRef = useRef([]);
  const agentChatTimersRef = useRef({});
  const canvasRef = useRef(null);
  const sparksRef = useRef([]);
  const visitorPointerRef = useRef({ x: -9999, y: -9999, active: false });
  const lastDodgeAtRef = useRef(0);
  const rafIdRef = useRef(0);
  const lastTickRef = useRef(0);

  const [eligible, setEligible] = useState(false);
  const [playing, setPlaying] = useState(false);

  enabledRef.current = enabled;
  eligibleRef.current = eligible;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((entry) => {
      window.clearTimeout(entry.id);
      entry.resolve();
    });
    timersRef.current = [];
    Object.values(agentChatTimersRef.current).forEach(({ typeId, clearId }) => {
      if (typeId) window.clearInterval(typeId);
      if (clearId) window.clearTimeout(clearId);
    });
    agentChatTimersRef.current = {};
  }, []);

  const delay = useCallback(
    (ms) =>
      new Promise((resolve) => {
        const entry = { id: 0, resolve };
        entry.id = window.setTimeout(() => {
          timersRef.current = timersRef.current.filter((t) => t !== entry);
          resolve();
        }, ms);
        timersRef.current.push(entry);
      }),
    [],
  );

  const resolveScope = useCallback(() => {
    if (scopeRef?.current) return scopeRef.current;
    return document.querySelector(`[data-build-grid="${storageKey}"]`);
  }, [scopeRef, storageKey]);

  const spawnSparks = useCallback((x, y, accent, count = 6) => {
    pushSparks(sparksRef.current, x, y, accent, count);
  }, []);

  const sayChat = useCallback((agentIndex, text, holdMs = 2600) => {
    const pill = pillElsRef.current[agentIndex];
    const chat = chatElsRef.current[agentIndex];
    if (!pill || !chat || !text) return;

    const prev = agentChatTimersRef.current[agentIndex];
    if (prev) {
      if (prev.typeId) window.clearInterval(prev.typeId);
      if (prev.clearId) window.clearTimeout(prev.clearId);
    }

    const chars = [...text];
    const stayMs = Math.max(holdMs, 2200 + chars.length * 42);
    pill.setAttribute("data-chatting", "true");
    chat.textContent = "";
    let step = 0;
    const typeId = window.setInterval(() => {
      step += 1;
      if (!playingRef.current) {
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
        agentChatTimersRef.current[agentIndex] = { typeId: 0, clearId };
        timersRef.current.push({ id: clearId, resolve: () => {} });
      }
    }, 14);
    agentChatTimersRef.current[agentIndex] = { typeId, clearId: 0 };
    timersRef.current.push({ id: typeId, resolve: () => window.clearInterval(typeId) });
  }, []);

  const stopPhysicsLoop = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    sparksRef.current = [];
  }, []);

  const startPhysicsLoop = useCallback(() => {
    if (rafIdRef.current) return;
    lastTickRef.current = 0;

    const tick = (now) => {
      if (!playingRef.current) {
        rafIdRef.current = 0;
        lastTickRef.current = 0;
        return;
      }

      const prevNow = lastTickRef.current || now;
      lastTickRef.current = now;
      const dtScale = Math.min(2.2, Math.max(0.4, (now - prevNow) / 16.667));
      const vDamp = Math.pow(0.64, dtScale);
      const seekGain = 1 - Math.pow(0.56, dtScale);
      const alphaLerp = 1 - Math.pow(0.7, dtScale);
      const pulseDamp = Math.pow(0.84, dtScale);

      const agents = agentsRef.current;
      const themeState = themeRef.current;
      const canvasInfo = syncCanvasSize(canvasRef.current);
      const ctx = canvasInfo?.ctx;
      if (ctx) {
        ctx.clearRect(0, 0, canvasInfo.w, canvasInfo.h);
      }

      const vp = visitorPointerRef.current;

      for (let i = 0; i < agents.length; i += 1) {
        const a = agents[i];
        const accent = resolveCrewAccent(a, themeState);

        // dt-normalized critically-damped steering toward assigned target
        const dx = a.tx - a.x;
        const dy = a.ty - a.y;
        a.vx = a.vx * vDamp + dx * seekGain;
        a.vy = a.vy * vDamp + dy * seekGain;

        // Subtle Boids pairwise separation during flight so crew tags stay legible
        if (a.flight === "work" && a.opacity > 0.4) {
          for (let j = 0; j < agents.length; j += 1) {
            if (i === j || agents[j].opacity < 0.4) continue;
            const ox = a.x - agents[j].x;
            const oy = a.y - agents[j].y;
            const od = Math.hypot(ox, oy);
            if (od > 0.1 && od < 56) {
              const push = ((56 - od) / 56) * 1.9 * dtScale;
              a.vx += (ox / od) * push;
              a.vy += (oy / od) * push;
            }
          }

          // Pointer awareness: dodge politely when visitor sweeps right into a flying agent
          if (vp.active) {
            const mx = a.x - vp.x;
            const my = a.y - vp.y;
            const md = Math.hypot(mx, my);
            if (md > 1 && md < 68) {
              const flee = ((68 - md) / 68) * 3.8 * dtScale;
              a.vx += (mx / md) * flee;
              a.vy += (my / md) * flee;
              if (now - lastDodgeAtRef.current > 2400) {
                lastDodgeAtRef.current = now;
                sayChat(i, pickRandom(DODGE_LINES), 1000);
              }
            }
          }
        }

        a.x += a.vx;
        a.y += a.vy;
        a.opacity += (a.targetOpacity - a.opacity) * alphaLerp;
        a.scale += (a.targetScale - a.scale) * alphaLerp;
        if (a.pulse > 0.01) a.pulse *= pulseDamp;
        else a.pulse = 0;

        // Smooth angular banking: plane points directly along trajectory, pointer tilts gently
        let targetRot = a.targetRotate;
        if (a.flight === "work") {
          targetRot = Math.max(-14, Math.min(14, a.vx * 0.72));
        }
        let angleDiff = targetRot - a.rotate;
        while (angleDiff > 180) angleDiff -= 360;
        while (angleDiff < -180) angleDiff += 360;
        a.rotate += angleDiff * alphaLerp;

        // Fade initial spawn leader tether back to visitor's custom cursor
        if (a.tetherLife > 0.02) {
          a.tetherLife = Math.max(0, a.tetherLife - 0.055 * dtScale);
          if (ctx) {
            drawSpawnTether(ctx, { x: a.anchorX, y: a.anchorY }, { x: a.x, y: a.y }, accent, a.tetherLife);
          }
        }

        // Record ribbon trail when moving fast
        if (a.opacity > 0.25 && Math.hypot(a.vx, a.vy) > 1.1) {
          a.trail.push({ x: a.x, y: a.y });
          if (a.trail.length > TRAIL_POINTS) a.trail.shift();
        } else if (a.trail.length > 0) {
          a.trail.shift();
        }

        // Paint ribbon wake on Canvas
        if (ctx) {
          drawRibbonTrail(ctx, a.trail, accent, a.opacity, a.flight === "work" ? 2.4 : 3.0);
        }

        // Paint live Figma marquee selection frame if dragging edge/media
        if (ctx && a.activeBox) {
          drawSelectionMarquee(ctx, {
            ...a.activeBox,
            accent,
            darkText: themeState.dark || themeState.crt,
            alpha: 0.78,
          });
        }

        // Apply direct DOM transforms
        const el = cursorElsRef.current[i];
        if (el) {
          const s = a.scale * (1 + a.pulse * 0.14);
          el.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
          el.style.opacity = a.opacity.toFixed(3);
          el.style.setProperty("--swarm-accent", accent);
          el.style.setProperty("--swarm-pill-ink", themeState.dark || themeState.crt ? "#0b0b0e" : "#ffffff");
        }
        applyPillViewportFit(pillElsRef.current[i], a.x, a.y);
        const ptr = pointerElsRef.current[i];
        const pln = planeElsRef.current[i];
        const isFlying = a.flight === "launch" || a.flight === "dock";
        if (ptr && pln) {
          ptr.style.display = isFlying ? "none" : "block";
          pln.style.display = isFlying ? "block" : "none";
          if (isFlying) {
            pln.style.transform = `rotate(${a.rotate.toFixed(1)}deg)`;
          } else {
            ptr.style.transform = `rotate(${a.rotate.toFixed(1)}deg)`;
          }
        }
      }

      // Draw & step geometric Neo-Brutalist sparks
      if (ctx && sparksRef.current.length > 0) {
        sparksRef.current = stepAndDrawSparks(ctx, sparksRef.current, dtScale);
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [sayChat]);

  const finish = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    agentsRef.current.forEach((a, i) => {
      a.targetOpacity = 0;
      a.opacity = 0;
      a.trail = [];
      a.activeBox = null;
      const pill = pillElsRef.current[i];
      const chat = chatElsRef.current[i];
      if (pill) pill.removeAttribute("data-chatting");
      if (chat) chat.textContent = "";
    });
    stopPhysicsLoop();
  }, [stopPhysicsLoop]);

  const revealAll = useCallback(
    (scope) => {
      const root = scope || resolveScope();
      if (!root) return;
      root.querySelectorAll("[data-build-card]").forEach((card) => {
        restoreOriginals(card, originalsRef.current);
        setPhase(card, "done");
        window.requestAnimationFrame(() => {
          clearBuildAttrs(card);
          setPhase(card, null);
        });
      });
    },
    [resolveScope],
  );

  const revealOneCard = useCallback((card) => {
    if (!card) return;
    revealedRef.current.add(card);
    restoreOriginals(card, originalsRef.current);
    setPhase(card, "done");
    const rect = card.getBoundingClientRect();
    spawnSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, resolveCrewAccent(SWARM_CREW[0], themeRef.current), 8);
    window.requestAnimationFrame(() => {
      clearBuildAttrs(card);
      setPhase(card, null);
    });
  }, [spawnSparks]);

  const abortAndReveal = useCallback(() => {
    generationRef.current += 1;
    clearTimers();
    playingRef.current = false;
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    revealAll(resolveScope());
    finish();
  }, [clearTimers, finish, resolveScope, revealAll]);

  const moveAgentTo = useCallback((agentIndex, target, opts = {}) => {
    const a = agentsRef.current[agentIndex];
    if (!a) return;
    if (opts.snap) {
      a.x = target.x;
      a.y = target.y;
      a.vx = 0;
      a.vy = 0;
    }
    a.tx = target.x;
    a.ty = target.y;
    if (opts.scale !== undefined) a.targetScale = opts.scale;
    if (opts.opacity !== undefined) a.targetOpacity = opts.opacity;
    if (opts.flight !== undefined) a.flight = opts.flight;
    if (opts.pulse) a.pulse = 1;
    if (opts.rotate !== undefined) a.targetRotate = opts.rotate;
  }, []);

  const buildOneCard = useCallback(
    async (card, agentIndex, { fast = false, stillActive, delayFn, moveCursor }) => {
      let saved = originalsRef.current.get(card);
      if (!saved || (!saved.title && !saved.blurb)) {
        stashOriginals(card, originalsRef.current);
        saved = originalsRef.current.get(card) || {
          title: "",
          blurb: "",
          titlePlain: true,
          blurbPlain: true,
        };
      }
      clearBuildAttrs(card);
      resetDrawVars(card);
      setPhase(card, "blueprint");

      const titleEl = card.querySelector('[data-build-part="title"]');
      const blurbEl = card.querySelector('[data-build-part="blurb"]');
      const mediaEl = card.querySelector('[data-build-part="media"]');
      const metaEl = card.querySelector('[data-build-part="meta"]');

      if (titleEl && saved.titlePlain) titleEl.textContent = "";
      if (blurbEl && saved.blurbPlain) blurbEl.textContent = "";

      setPhase(card, "frame");
      const edgeSteps = fast ? 3 : 6;
      const walkEdge = async (from, to, setVar) => {
        for (let i = 0; i <= edgeSteps; i += 1) {
          if (!stillActive()) return;
          const t = i / edgeSteps;
          setVar(t * 100);
          await moveCursor(agentIndex, {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t,
          });
        }
      };

      let rect = card.getBoundingClientRect();
      const pad = 2;
      await walkEdge(
        { x: rect.left + pad, y: rect.top + pad },
        { x: rect.right - pad, y: rect.top + pad },
        (pct) => card.style.setProperty("--draw-top", `${pct}%`),
      );
      if (!stillActive()) return;

      rect = card.getBoundingClientRect();
      await walkEdge(
        { x: rect.right - pad, y: rect.top + pad },
        { x: rect.right - pad, y: rect.bottom - pad },
        (pct) => card.style.setProperty("--draw-right", `${pct}%`),
      );
      if (!stillActive()) return;

      rect = card.getBoundingClientRect();
      await walkEdge(
        { x: rect.right - pad, y: rect.bottom - pad },
        { x: rect.left + pad, y: rect.bottom - pad },
        (pct) => card.style.setProperty("--draw-bottom", `${pct}%`),
      );
      if (!stillActive()) return;

      rect = card.getBoundingClientRect();
      await walkEdge(
        { x: rect.left + pad, y: rect.bottom - pad },
        { x: rect.left + pad, y: rect.top + pad },
        (pct) => card.style.setProperty("--draw-left", `${pct}%`),
      );
      if (!stillActive()) return;

      card.style.setProperty("--draw-top", "100%");
      card.style.setProperty("--draw-right", "100%");
      card.style.setProperty("--draw-bottom", "100%");
      card.style.setProperty("--draw-left", "100%");
      card.setAttribute("data-framed", "");

      setPhase(card, "media");
      if (mediaEl) {
        mediaEl.style.clipPath = "inset(0 100% 0 0)";
        const mRect = mediaEl.getBoundingClientRect();
        const sweepSteps = fast ? 4 : 8;
        for (let i = 0; i <= sweepSteps; i += 1) {
          if (!stillActive()) return;
          const t = i / sweepSteps;
          mediaEl.style.clipPath = `inset(0 ${(1 - t) * 100}% 0 0)`;
          card.style.setProperty("--media-reveal", `${t * 100}%`);
          await moveCursor(agentIndex, {
            x: mRect.left + mRect.width * t,
            y: mRect.top + mRect.height * 0.45,
          });
        }
        mediaEl.style.clipPath = "none";
        mediaEl.setAttribute("data-media-open", "");
      } else {
        await delayFn(fast ? 35 : 70);
      }
      if (!stillActive()) return;

      if (fast) {
        if (titleEl) {
          if (saved.titlePlain) titleEl.textContent = saved.title;
          titleEl.setAttribute("data-written", "");
        }
        if (blurbEl) {
          if (saved.blurbPlain) blurbEl.textContent = saved.blurb;
          blurbEl.setAttribute("data-written", "");
        }
        setPhase(card, "meta");
        const kids = metaEl ? [...metaEl.children] : [];
        for (const kid of kids) {
          if (!stillActive()) return;
          await moveCursor(agentIndex, centerOf(kid));
          kid.setAttribute("data-built", "");
          await delayFn(30);
        }
        setPhase(card, "done");
        return;
      }

      card.classList.add("build-typing");
      if (titleEl) titleEl.setAttribute("data-writing", "");
      setPhase(card, "type");

      if (titleEl) {
        if (saved.titlePlain) {
          titleEl.textContent = "";
          await moveCursor(agentIndex, caretPoint(titleEl), 32);
          for (let i = 0; i < saved.title.length; i += 1) {
            if (!stillActive()) return;
            titleEl.textContent = saved.title.slice(0, i + 1);
            await moveCursor(agentIndex, caretPoint(titleEl), 24);
          }
        } else {
          await moveCursor(agentIndex, centerOf(titleEl), 36);
        }
        titleEl.removeAttribute("data-writing");
        titleEl.setAttribute("data-written", "");
      }
      if (!stillActive()) return;

      if (blurbEl) {
        if (saved.blurbPlain) {
          const text = truncateBlurb(saved.blurb);
          blurbEl.textContent = "";
          blurbEl.setAttribute("data-writing", "");
          await moveCursor(agentIndex, caretPoint(blurbEl), 32);
          for (let i = 0; i < text.length; i += 1) {
            if (!stillActive()) return;
            blurbEl.textContent = text.slice(0, i + 1);
            await moveCursor(agentIndex, caretPoint(blurbEl), 20);
          }
          blurbEl.textContent = saved.blurb;
        } else {
          await moveCursor(agentIndex, centerOf(blurbEl), 36);
        }
        blurbEl.removeAttribute("data-writing");
        blurbEl.setAttribute("data-written", "");
      }
      if (!stillActive()) return;

      card.classList.remove("build-typing");
      setPhase(card, "meta");
      const kids = metaEl ? [...metaEl.children] : [];
      for (const kid of kids) {
        if (!stillActive()) return;
        await moveCursor(agentIndex, centerOf(kid));
        kid.setAttribute("data-built", "");
        await delayFn(50);
      }
      if (!stillActive()) return;

      if (titleEl && saved.titlePlain) titleEl.textContent = saved.title;
      if (blurbEl && saved.blurbPlain) blurbEl.textContent = saved.blurb;
      setPhase(card, "done");
    },
    [],
  );

  const runChaosBuild = useCallback(
    async ({ force = false } = {}) => {
      if (playingRef.current) {
        if (!force) return;
        generationRef.current += 1;
        clearTimers();
        playingRef.current = false;
        stopPhysicsLoop();
      }
      if (!eligibleRef.current) return;
      if (!enabledRef.current && !force) return;

      const key = storageKeyFor(storageKey);
      if (!force && sessionStorage.getItem(key)) return;

      await waitForBootDone();
      if (unmountedRef.current || !eligibleRef.current) return;
      if (!force) await delay(160);
      if (unmountedRef.current || !eligibleRef.current) return;

      let scope = resolveScope();
      let cards = [];
      for (let attempt = 0; attempt < 14; attempt += 1) {
        if (unmountedRef.current) return;
        scope = resolveScope();
        cards = collectAllCards(scope);
        if (cards.length > 0) break;
        await delay(100);
      }
      if (unmountedRef.current || !scope || cards.length === 0) return;

      const generation = generationRef.current + 1;
      generationRef.current = generation;
      playingRef.current = true;
      clearTimers();
      setPlaying(true);
      startPhysicsLoop();

      const queue = [];
      const progress = new Map();
      const activeCards = new Set();
      const enqueued = new WeakSet();
      const wakeWaiters = new Set();
      revealedRef.current = new WeakSet();

      const wake = () => {
        wakeWaiters.forEach((fn) => fn());
        wakeWaiters.clear();
      };

      const waitForWake = () =>
        new Promise((resolve) => {
          const entry = { id: 0, resolve: () => resolve() };
          const wrapped = () => {
            timersRef.current = timersRef.current.filter((t) => t !== entry);
            resolve();
          };
          entry.resolve = wrapped;
          entry.id = window.setTimeout(wrapped, IDLE_POLL_MS);
          timersRef.current.push(entry);
          wakeWaiters.add(wrapped);
        });

      const stillActive = () =>
        playingRef.current && generationRef.current === generation;

      const moveCursor = async (agentIndex, point, ms = CHAOS_PEN_MS, opts = {}) => {
        const resolvePoint = () => {
          if (typeof opts.live === "function") {
            try {
              return opts.live() || point;
            } catch {
              return point;
            }
          }
          return point;
        };

        const applyPos = (target, final = false) => {
          const agent = agentsRef.current[agentIndex];
          const from = agent ? { x: agent.x, y: agent.y } : target;
          const rotate = opts.rotate ?? (opts.flight === "launch" || opts.flight === "dock" ? headingBetween(from, target) : undefined);
          moveAgentTo(agentIndex, target, {
            opacity: opts.opacity ?? 1,
            scale: opts.scale ?? 1,
            flight: opts.flight ?? agent?.flight ?? "work",
            pulse: final ? false : opts.pulse,
            rotate,
          });
        };

        applyPos(resolvePoint(), false);
        const started = performance.now();
        while (performance.now() - started < ms) {
          if (!stillActive()) return;
          if (opts.live) applyPos(resolvePoint(), false);
          const left = ms - (performance.now() - started);
          if (left <= 0) break;
          await delay(Math.min(28, left));
        }
        applyPos(resolvePoint(), true);
      };

      const flyDiagonal = async (agentIndex, to, flight = "work") => {
        const agent = agentsRef.current[agentIndex];
        const from = agent ? { x: agent.x, y: agent.y } : to;
        const bias = agentIndex % 2 === 0 ? 1 : -1;
        const via = diagonalVia(from, to, bias, flight === "work" ? 0.42 : 0.5);
        if (flight === "launch") via.y -= 44 + agentIndex * 8;
        if (flight === "dock") via.y -= 32;
        const total = flight === "work" ? CHAOS_FLY_MS : flight === "launch" ? KURO_LAUNCH_MS : KURO_DOCK_MS;

        // Sample smooth quadratic Bezier curve via RAF for silky between-card flight
        await new Promise((resolve) => {
          const started = performance.now();
          const step = () => {
            if (!stillActive()) {
              resolve();
              return;
            }
            const raw = Math.min(1, (performance.now() - started) / total);
            const eased = raw < 0.5
              ? 4 * raw * raw * raw
              : 1 - Math.pow(-2 * raw + 2, 3) / 2;
            const pt = sampleQuadArc(from, via, to, eased);
            moveAgentTo(agentIndex, pt, {
              flight,
              scale: flight === "dock" ? 1 - eased * 0.86 : 1,
              opacity: flight === "dock" ? 1 - eased : 1,
              rotate: flight === "launch" || flight === "dock" ? headingBetween(from, to) : undefined,
            });
            if (raw < 1) {
              if (document.hidden) window.setTimeout(step, 32);
              else window.requestAnimationFrame(step);
            } else {
              resolve();
            }
          };
          step();
        });
      };

      const paintWhileMoving = async (agentIndex, to, ms, apply, live, boxFn) => {
        await new Promise((resolve) => {
          const start = performance.now();
          const tick = () => {
            if (!stillActive()) {
              const ag = agentsRef.current[agentIndex];
              if (ag) ag.activeBox = null;
              resolve();
              return;
            }
            const now = performance.now();
            const raw = Math.min(1, (now - start) / ms);
            const amount = easeChargeWhoosh(raw);
            apply(amount);
            const ag = agentsRef.current[agentIndex];
            if (ag) {
              ag.activeBox = boxFn ? boxFn(amount) : null;
              const liveTarget = typeof live === "function" ? live() : to;
              const anchorX = ag.tx ?? ag.x;
              const anchorY = ag.ty ?? ag.y;
              const posX = raw === 0 ? anchorX : anchorX + (liveTarget.x - anchorX) * Math.min(1, 0.25 + amount * 0.75);
              const posY = raw === 0 ? anchorY : anchorY + (liveTarget.y - anchorY) * Math.min(1, 0.25 + amount * 0.75);
              moveAgentTo(agentIndex, raw < 0.08 ? liveTarget : { x: posX, y: posY }, {
                flight: "work",
                opacity: 1,
                scale: raw < 0.18 ? 0.94 : 1,
              });
            }
            if (raw < 1) {
              if (document.hidden) window.setTimeout(tick, 48);
              else window.requestAnimationFrame(tick);
            } else {
              if (ag) ag.activeBox = null;
              moveAgentTo(agentIndex, typeof live === "function" ? live() : to, { flight: "work", scale: 1 });
              resolve();
            }
          };
          tick();
        });
      };

      const docked = SWARM_CREW.map(() => false);

      const resolveDockTarget = (agentIndex) => {
        const origin = getCursorSpawnOrigin(agentIndex, getKuroDockPoint);
        if (origin.fromVisitorCursor) return origin;
        return { ...getKuroDockPoint(agentIndex), fromVisitorCursor: false };
      };

      const dockIntoKuro = async (agentIndex) => {
        if (docked[agentIndex]) return;
        const targetOrigin = resolveDockTarget(agentIndex);
        if (targetOrigin.fromVisitorCursor) emitCursorDispatch("gather");
        else emitKuroSwarm("absorb");
        await delay(agentIndex * KURO_STAGGER_MS);
        if (!stillActive()) return;
        const kuro = resolveDockTarget(agentIndex);
        const agent = agentsRef.current[agentIndex];
        const from = agent ? { x: agent.x, y: agent.y } : kuro;
        agent.flight = "dock";
        agent.activeBox = null;
        await delay(60);
        if (!stillActive()) return;
        const peak = {
          x: from.x + (kuro.x - from.x) * 0.45,
          y: Math.min(from.y, kuro.y) - 42,
        };
        await moveCursor(agentIndex, peak, Math.round(KURO_DOCK_MS * 0.4), {
          flight: "dock",
          scale: 0.85,
        });
        if (!stillActive()) return;
        await moveCursor(agentIndex, kuro, Math.round(KURO_DOCK_MS * 0.6), {
          scale: 0.1,
          flight: "dock",
          opacity: 0,
        });
        spawnSparks(kuro.x, kuro.y, resolveCrewAccent(agent, themeRef.current), 4);
        docked[agentIndex] = true;
      };

      const emergeFromKuro = async (agentIndex, { quiet = false } = {}) => {
        const origin = getCursorSpawnOrigin(agentIndex, getKuroDockPoint);
        if (!quiet) {
          if (origin.fromVisitorCursor) emitCursorDispatch("split");
          else emitKuroSwarm("launch");
        }
        if (!quiet) await delay(agentIndex * 30);
        if (!stillActive()) return;

        // Fan radially outward straight from visitor CustomCursor (0/2/3) or pixel dog (1=Kuro)
        const splitAngles = [-2.45, -0.7, 2.35, 0.72];
        const angle = splitAngles[agentIndex % splitAngles.length];
        const lift = origin.fromVisitorCursor
          ? {
              x: Math.max(24, Math.min(window.innerWidth - 90, origin.x + Math.cos(angle) * 76)),
              y: Math.max(24, Math.min(window.innerHeight - 40, origin.y + Math.sin(angle) * 62)),
            }
          : {
              x: origin.x + 34 + agentIndex * 18,
              y: origin.y - (82 + agentIndex * 12),
            };

        const ag = agentsRef.current[agentIndex];
        if (ag) {
          ag.tetherLife = origin.fromVisitorCursor ? 1 : 0;
          ag.anchorX = origin.anchorX;
          ag.anchorY = origin.anchorY;
        }

        moveAgentTo(agentIndex, origin, {
          snap: true,
          opacity: 1,
          scale: 0.18,
          flight: "launch",
          rotate: headingBetween(origin, lift),
        });
        spawnSparks(origin.x, origin.y, resolveCrewAccent(ag, themeRef.current), 5);
        await delay(28);
        if (!stillActive()) return;
        await moveCursor(agentIndex, lift, origin.fromVisitorCursor ? 220 : KURO_LAUNCH_MS, {
          scale: 1,
          flight: "launch",
        });
        if (!stillActive()) return;
        agentsRef.current[agentIndex].flight = "work";
        docked[agentIndex] = false;
      };

      // Tuck Kuro inside the corner pixel dog and Aryan/Ishani/Mayhem inside CustomCursor
      const cursorOrigin = getCursorSpawnOrigin(0, getKuroDockPoint);
      SWARM_CREW.forEach((_, index) => {
        const p = getCursorSpawnOrigin(index, getKuroDockPoint);
        moveAgentTo(index, p, {
          snap: true,
          opacity: 0,
          scale: 0.12,
          flight: "dock",
          rotate: 0,
        });
        agentsRef.current[index].trail = [];
        agentsRef.current[index].activeBox = null;
        docked[index] = true;
      });

      await delay(36);
      if (!stillActive()) return;

      emitKuroSwarm("launch");
      if (cursorOrigin.fromVisitorCursor) emitCursorDispatch("split");
      await Promise.all(SWARM_CREW.map((_, index) => emergeFromKuro(index, { quiet: true })));
      if (!stillActive()) return;

      // Greet with signature page-aware quips from 2 crew members
      const pageLines = SWARM_PAGE_LINES[storageKey] || SWARM_CREW[0].idleLines;
      sayChat(0, pickRandom(pageLines), 2800);
      window.setTimeout(() => {
        if (stillActive()) sayChat(2, pickRandom(SWARM_CREW[2].idleLines), 2600);
      }, 320);

      const tryEnqueue = (card) => {
        if (!card || enqueued.has(card) || revealedRef.current.has(card)) return;
        enqueued.add(card);
        enqueueCardJobs(card, queue, progress, originalsRef.current, activeCards);
        wake();
      };

      const starters = pickStarterCards(cards);
      starters.forEach(tryEnqueue);
      const contentStarters = starters.filter((c) => c.tagName !== "HEADER");

      observerRef.current?.disconnect();
      const observer = new IntersectionObserver(
        (entries) => {
          if (!stillActive()) return;
          entries.forEach((entry) => {
            if (entry.isIntersecting) tryEnqueue(entry.target);
          });
        },
        { root: null, rootMargin: "220px 0px", threshold: 0.04 },
      );
      observerRef.current = observer;
      cards.forEach((card) => observer.observe(card));

      let completedJobs = 0;
      const agentLastCard = SWARM_CREW.map(() => null);

      const chargeOnCard = async (agentIndex, targetCard, point, accentColor) => {
        if (agentLastCard[agentIndex] === targetCard) return;
        agentLastCard[agentIndex] = targetCard;
        if (!targetCard || targetCard.tagName === "HEADER") return;
        moveAgentTo(agentIndex, point, { flight: "work", pulse: true, scale: 0.88 });
        spawnSparks(point.x, point.y, accentColor, 4);
        await delay(CHARGE_DWELL_MS);
      };

      const finishCardPoint = ({ x, y }, finishingCard, finisherIndex) => {
        const accent = resolveCrewAccent(SWARM_CREW[finisherIndex % SWARM_CREW.length], themeRef.current);
        spawnSparks(x, y, accent, 8);
        const cardQuip = resolveTargetQuip(finishingCard);
        if (cardQuip && Math.random() < 0.72) {
          sayChat(finisherIndex, cardQuip.text, 2400);
        }
      };

      const runJob = async (agentIndex, job) => {
        const { card } = job;
        if (revealedRef.current.has(card)) return;
        const p = progress.get(card);
        if (!p || p.done) return;
        p.busy += 1;

        const notifyCardDone = (pt) => finishCardPoint(pt, card, agentIndex);

        try {
          if (revealedRef.current.has(card)) return;
          const accent = resolveCrewAccent(SWARM_CREW[agentIndex], themeRef.current);
          const isHeader = card.tagName === "HEADER";

          // Occasional cheeky personality chatter mid-build
          completedJobs += 1;
          if (completedJobs % 10 === 0) {
            const member = SWARM_CREW[agentIndex];
            const pool = agentIndex === 0 && pageLines.length ? pageLines : member.idleLines;
            sayChat(agentIndex, pickRandom(pool), 950);
          }

          if (job.type === "edge") {
            const pad = 2;
            const rect = card.getBoundingClientRect();
            const map = {
              top: [
                { x: rect.left + pad, y: rect.top + pad },
                { x: rect.right - pad, y: rect.top + pad },
                "--draw-top",
              ],
              right: [
                { x: rect.right - pad, y: rect.top + pad },
                { x: rect.right - pad, y: rect.bottom - pad },
                "--draw-right",
              ],
              bottom: [
                { x: rect.right - pad, y: rect.bottom - pad },
                { x: rect.left + pad, y: rect.bottom - pad },
                "--draw-bottom",
              ],
              left: [
                { x: rect.left + pad, y: rect.bottom - pad },
                { x: rect.left + pad, y: rect.top + pad },
                "--draw-left",
              ],
            };
            const [from, to, prop] = map[job.edge];
            const liveEnd = () => {
              const r = card.getBoundingClientRect();
              const liveMap = {
                top: { x: r.right - pad, y: r.top + pad },
                right: { x: r.right - pad, y: r.bottom - pad },
                bottom: { x: r.left + pad, y: r.bottom - pad },
                left: { x: r.left + pad, y: r.top + pad },
              };
              return liveMap[job.edge] || to;
            };
            const showMarquee = !isHeader && (job.edge === "top" || job.edge === "right");
            await flyDiagonal(agentIndex, from);
            if (!stillActive()) return;
            await chargeOnCard(agentIndex, card, from, accent);
            if (!stillActive()) return;
            await paintWhileMoving(
              agentIndex,
              to,
              isHeader ? Math.round(STROKE_MS * 0.65) : STROKE_MS,
              (amount) => {
                card.style.setProperty(prop, `${amount * 100}%`);
              },
              liveEnd,
              showMarquee
                ? (amount) => {
                    const r = card.getBoundingClientRect();
                    return {
                      sx: r.left - 4,
                      sy: r.top - 4,
                      w: (r.width + 8) * amount,
                      h: (r.height + 8) * Math.min(1, amount * 1.15),
                    };
                  }
                : null,
            );
            const endCorner = liveEnd();
            spawnSparks(endCorner.x, endCorner.y, accent, 4);
            p.edges[job.edge] = true;
            maybeFinishCard(card, progress, notifyCardDone);
            return;
          }

          if (job.type === "media") {
            const el = job.el;
            el.style.clipPath = "inset(0 100% 0 0)";
            const liveStart = () => {
              const m = el.getBoundingClientRect();
              return { x: m.left, y: m.top + m.height * 0.45 };
            };
            const liveEnd = () => {
              const m = el.getBoundingClientRect();
              return { x: m.left + m.width, y: m.top + m.height * 0.45 };
            };
            await flyDiagonal(agentIndex, liveStart());
            if (!stillActive()) return;
            await chargeOnCard(agentIndex, card, liveStart(), accent);
            if (!stillActive()) return;
            await paintWhileMoving(
              agentIndex,
              liveEnd(),
              STROKE_MS,
              (amount) => {
                el.style.clipPath = `inset(0 ${(1 - amount) * 100}% 0 0)`;
                card.style.setProperty("--media-reveal", `${amount * 100}%`);
              },
              liveEnd,
              (amount) => {
                const m = el.getBoundingClientRect();
                return {
                  sx: m.left,
                  sy: m.top,
                  w: m.width * amount,
                  h: m.height,
                };
              },
            );
            el.style.clipPath = "none";
            el.setAttribute("data-media-open", "");
            p.media = true;
            maybeFinishCard(card, progress, notifyCardDone);
            return;
          }

          if (job.type === "title") {
            const el = job.el;
            const text = job.text || "";
            el.setAttribute("data-writing", "");
            if (job.plain && text) {
              el.textContent = "";
              const stepSize = Math.max(2, Math.ceil(text.length / 7));
              await flyDiagonal(agentIndex, caretPoint(el));
              for (let i = 0; i < text.length; i += stepSize) {
                if (!stillActive()) return;
                el.textContent = text.slice(0, i + stepSize);
                await moveCursor(agentIndex, caretPoint(el), TYPE_MS, {
                  live: () => caretPoint(el),
                });
              }
              el.textContent = text;
            } else {
              await flyDiagonal(agentIndex, centerOf(el));
              await moveCursor(agentIndex, centerOf(el), META_TAP_MS, {
                pulse: true,
                live: () => centerOf(el),
              });
              await delay(25);
            }
            el.removeAttribute("data-writing");
            el.setAttribute("data-written", "");
            p.titleLeft = Math.max(0, (p.titleLeft || 1) - 1);
            p.title = p.titleLeft <= 0;
            maybeFinishCard(card, progress, notifyCardDone);
            return;
          }

          if (job.type === "blurb") {
            const el = job.el;
            el.setAttribute("data-writing", "");
            if (job.plain && job.text) {
              const text = truncateBlurb(job.text);
              const stepSize = Math.max(3, Math.ceil(text.length / 7));
              el.textContent = "";
              await flyDiagonal(agentIndex, caretPoint(el));
              for (let i = 0; i < text.length; i += stepSize) {
                if (!stillActive()) return;
                el.textContent = text.slice(0, i + stepSize);
                await moveCursor(agentIndex, caretPoint(el), TYPE_MS, {
                  live: () => caretPoint(el),
                });
              }
              el.textContent = job.text;
            } else {
              await flyDiagonal(agentIndex, centerOf(el));
              await moveCursor(agentIndex, centerOf(el), META_TAP_MS, {
                pulse: true,
                live: () => centerOf(el),
              });
              await delay(25);
            }
            el.removeAttribute("data-writing");
            el.setAttribute("data-written", "");
            p.blurbLeft = Math.max(0, (p.blurbLeft || 1) - 1);
            p.blurb = p.blurbLeft <= 0;
            maybeFinishCard(card, progress, notifyCardDone);
            return;
          }

          if (job.type === "meta") {
            await flyDiagonal(agentIndex, centerOf(job.el));
            if (!stillActive()) return;
            const cPt = centerOf(job.el);
            await moveCursor(agentIndex, cPt, META_TAP_MS, {
              pulse: true,
              scale: 1.1,
              live: () => centerOf(job.el),
            });
            spawnSparks(cPt.x, cPt.y, accent, 3);
            job.el.setAttribute("data-built", "");
            p.metaLeft = Math.max(0, p.metaLeft - 1);
            await delay(18);
            maybeFinishCard(card, progress, notifyCardDone);
          }
        } finally {
          p.busy = Math.max(0, p.busy - 1);
        }
      };

      const restampActiveCards = () => {
        cards.forEach((card) => {
          if (!enqueued.has(card) || revealedRef.current.has(card)) return;
          if (progress.get(card)?.done) return;
          if (!card.getAttribute("data-build-phase")) {
            setPhase(card, "chaos");
            if (progress.get(card)?.framed) card.setAttribute("data-framed", "");
          }
        });
      };

      let sessionMarked = false;
      const markSession = () => {
        if (sessionMarked || queue.length > 0) return;
        const open = [...progress.keys()].some(
          (card) => !revealedRef.current.has(card) && !progress.get(card)?.done,
        );
        if (open || progress.size === 0) return;
        sessionMarked = true;
        sessionStorage.setItem(key, "true");
      };

      const worker = async (agentIndex) => {
        let preferCard =
          agentIndex === 0 && starters[0]?.tagName === "HEADER"
            ? starters[0]
            : contentStarters[agentIndex % Math.max(1, contentStarters.length)] || starters[0] || null;
        while (stillActive()) {
          while (queue.length && revealedRef.current.has(queue[0].card)) {
            queue.shift();
          }
          const job = claimJob(queue, progress, preferCard);
          if (job) {
            if (revealedRef.current.has(job.card)) continue;
            if (docked[agentIndex]) {
              await emergeFromKuro(agentIndex);
              if (!stillActive()) return;
            }
            preferCard = job.card;
            await runJob(agentIndex, job);
            continue;
          }

          const pending = cards.some(
            (c) => !revealedRef.current.has(c) && !progress.get(c)?.done,
          );
          if (!pending) break;

          if (agentIndex === 0) restampActiveCards();
          markSession();
          if (!docked[agentIndex]) {
            await dockIntoKuro(agentIndex);
            if (!stillActive()) return;
          }
          await waitForWake();
        }

        if (stillActive() && !docked[agentIndex]) {
          await dockIntoKuro(agentIndex);
        }
      };

      await Promise.all(SWARM_CREW.map((_, index) => worker(index)));
      if (!stillActive()) return;

      await Promise.all(
        SWARM_CREW.map(async (_, index) => {
          if (!docked[index]) await dockIntoKuro(index);
        }),
      );
      await delay(160);
      if (!stillActive()) return;

      cards.forEach((card) => {
        restoreOriginals(card, originalsRef.current);
        clearBuildAttrs(card);
        setPhase(card, null);
      });
      sessionStorage.setItem(key, "true");
      finish();
    },
    [storageKey, resolveScope, delay, clearTimers, finish, moveAgentTo, sayChat, spawnSparks, startPhysicsLoop, stopPhysicsLoop],
  );

  const runSyncBuild = useCallback(
    async ({ force = false } = {}) => {
      if (playingRef.current) {
        if (!force) return;
        generationRef.current += 1;
        clearTimers();
        playingRef.current = false;
        stopPhysicsLoop();
      }
      if (!eligibleRef.current) return;
      if (!enabledRef.current && !force) return;

      const key = storageKeyFor(storageKey);
      if (!force && sessionStorage.getItem(key)) return;

      await waitForBootDone();

      let scope = resolveScope();
      let cards = [];
      for (let attempt = 0; attempt < 14; attempt += 1) {
        scope = resolveScope();
        cards = collectAllCards(scope);
        if (cards.length > 0) break;
        await delay(100);
      }
      if (!scope || cards.length === 0) return;

      const generation = generationRef.current + 1;
      generationRef.current = generation;
      playingRef.current = true;
      clearTimers();
      setPlaying(true);
      startPhysicsLoop();

      cards.forEach((card) => {
        stashOriginals(card, originalsRef.current);
        clearBuildAttrs(card);
        resetDrawVars(card);
        setPhase(card, "blueprint");
        const title = card.querySelector('[data-build-part="title"]');
        const blurb = card.querySelector('[data-build-part="blurb"]');
        const saved = originalsRef.current.get(card);
        if (title && saved?.titlePlain !== false) title.textContent = "";
        if (blurb && saved?.blurbPlain !== false) blurb.textContent = "";
      });

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const stillActive = () =>
        playingRef.current && generationRef.current === generation;

      const moveCursor = async (agentIndex, point, ms = PEN_MS) => {
        moveAgentTo(agentIndex, point, { opacity: 1, scale: 1, flight: "work" });
        await delay(ms);
      };

      SWARM_CREW.forEach((_, index) => {
        const p = spawnPoint(index, vw, vh);
        moveAgentTo(index, p, { snap: true, opacity: 1, scale: 1, flight: "work" });
      });

      await delay(150);
      if (!stillActive()) return;

      const rows = groupIntoRows(cards);
      const useFastSweep = FAST_SWEEP_KEYS.has(storageKey);
      let builtCount = 0;

      try {
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
          if (!stillActive()) return;
          const row = rows[rowIndex];

          ignoreAbortRef.current = true;
          await smoothScrollTo(Math.max(0, docTop(row[0]) - 110));
          ignoreAbortRef.current = false;
          if (!stillActive()) return;
          await delay(50);

          SWARM_CREW.forEach((_, idx) => {
            agentsRef.current[idx].targetOpacity = idx < row.length ? 1 : 0.15;
          });

          await Promise.all(
            row.map((card, idx) => {
              const fast = useFastSweep && builtCount + idx >= FULL_TYPE_LIMIT;
              const agentIndex = idx % SWARM_CREW.length;
              return buildOneCard(card, agentIndex, {
                fast,
                stillActive,
                delayFn: delay,
                moveCursor,
              });
            }),
          );

          builtCount += row.length;
          if (!stillActive()) return;
          await delay(45);
        }

        if (!stillActive()) return;

        SWARM_CREW.forEach((_, i) => {
          moveAgentTo(i, exitPoint(i, vw, vh), { opacity: 0, scale: 0.9, flight: "dock" });
        });

        await delay(240);
        if (!stillActive()) return;

        ignoreAbortRef.current = true;
        await smoothScrollToTop();
        ignoreAbortRef.current = false;
        if (!stillActive()) return;

        sessionStorage.setItem(key, "true");
        cards.forEach((card) => {
          restoreOriginals(card, originalsRef.current);
          clearBuildAttrs(card);
          setPhase(card, null);
        });
        finish();
      } finally {
        ignoreAbortRef.current = false;
      }
    },
    [storageKey, resolveScope, delay, clearTimers, finish, buildOneCard, moveAgentTo, startPhysicsLoop, stopPhysicsLoop],
  );

  const runBuild = chaos ? runChaosBuild : runSyncBuild;

  useEffect(() => {
    if (isAutomationClient()) {
      setEligible(false);
      return undefined;
    }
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

  useEffect(() => {
    if (!eligible || !enabled) return undefined;
    if (sessionStorage.getItem(storageKeyFor(storageKey))) {
      revealAll(resolveScope());
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      runBuild({ force: false });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [eligible, enabled, storageKey, runBuild, chaos, revealAll, resolveScope]);

  useEffect(() => {
    if (!eligible || !enabled) return undefined;
    const onReplay = () => {
      runBuild({ force: true });
    };
    window.addEventListener(REPLAY_SWARM_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_SWARM_EVENT, onReplay);
  }, [eligible, enabled, runBuild]);

  useEffect(() => {
    if (!enabled && playingRef.current) {
      abortAndReveal();
    }
    if (!enabled) {
      revealAll(resolveScope());
    }
  }, [enabled, abortAndReveal, resolveScope, revealAll]);

  useEffect(() => {
    if (!playing) return undefined;

    const onPointerMove = (event) => {
      visitorPointerRef.current = { x: event.clientX, y: event.clientY, active: true };
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    if (chaos) {
      const onClickReveal = (event) => {
        if (!playingRef.current) return;
        const card = event.target?.closest?.("[data-build-card]");
        if (card) revealOneCard(card);
      };
      window.addEventListener("pointerdown", onClickReveal, { passive: true });
      return () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onClickReveal);
      };
    }

    const onAbort = () => {
      if (!playingRef.current) return;
      if (ignoreAbortRef.current) return;
      abortAndReveal();
    };

    window.addEventListener("wheel", onAbort, { passive: true });
    window.addEventListener("touchmove", onAbort, { passive: true });
    window.addEventListener("pointerdown", onAbort, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("wheel", onAbort);
      window.removeEventListener("touchmove", onAbort);
      window.removeEventListener("pointerdown", onAbort);
    };
  }, [playing, abortAndReveal, chaos, revealOneCard]);

  useEffect(() => {
    unmountedRef.current = false;
    const scopeNode = scopeRef?.current;
    const originals = originalsRef.current;
    return () => {
      unmountedRef.current = true;
      generationRef.current += 1;
      clearTimers();
      playingRef.current = false;
      stopPhysicsLoop();
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      const scope =
        scopeNode ||
        document.querySelector(`[data-build-grid="${storageKey}"]`);
      if (scope) {
        scope.querySelectorAll("[data-build-card]").forEach((card) => {
          restoreOriginals(card, originals);
          clearBuildAttrs(card);
          setPhase(card, null);
        });
      }
    };
  }, [clearTimers, scopeRef, storageKey, stopPhysicsLoop]);

  if (!eligible) return null;

  return createPortal(
    <>
      {playing && (
        <canvas
          ref={canvasRef}
          className="fixed inset-0 pointer-events-none w-full h-full"
          style={{ zIndex: INTRO_Z - 1 }}
          aria-hidden="true"
        />
      )}
      {playing && (
        <CrewCursorSprites
          zIndex={INTRO_Z}
          nodeClassName="swarm-agent-node"
          cursorRefs={cursorElsRef}
          pointerRefs={pointerElsRef}
          planeRefs={planeElsRef}
          pillRefs={pillElsRef}
          chatRefs={chatElsRef}
        />
      )}
    </>,
    document.body,
  );
});

export default CardBuildSwarm;
