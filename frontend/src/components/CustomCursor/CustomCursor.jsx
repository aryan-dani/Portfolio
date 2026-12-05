import { useCallback, useEffect, useRef, useState, memo } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "../../context/ThemeContext";
import { readStorage, writeStorage } from "../../utils/storage";
import { REDUCED_MOTION_QUERY } from "../../utils/device";
import { CURSOR_DISPATCH_EVENT, setVisitorPointer } from "../../utils/pointerBridge";

/* ────────────────────────────────────────────────────────────
   Calm Architectural Crosshair Cursor + Spawn Dispatch Pulse
   - Direct DOM & lightweight pulse canvas (no spinning clutter).
   - Broadcasts exact pointer coords via pointerBridge so crew cursors
     legitimately split out of and return to the visitor's cursor.
   - Sleeps RAF immediately at rest for ~0% idle CPU.
   ──────────────────────────────────────────────────────────── */
const LIGHT = "#f8f7f4";
const DARK = "#131316";
const CRT_PHOSPHOR = "#39ff14";
const CRT_BG = "#050805";
const NATIVE_CURSOR_KEY = "portfolio_native_cursor";
const CUSTOM_CURSOR_CLASS = "custom-cursor-active";
const CUSTOM_CURSOR_PORTAL_CLASS = "portfolio-custom-cursor";
const CURSOR_Z_INDEX = 100020;

const parseColor = (str) => {
  if (!str || str === "transparent" || str === "rgba(0, 0, 0, 0)") return null;
  const m = str.match(/rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
  if (!m) return null;
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
};

const getEffectiveBgLuminance = (el) => {
  let node = el;
  while (node && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    if (style.pointerEvents === "none" && parseInt(style.zIndex, 10) >= 9999) {
      node = node.parentElement;
      continue;
    }
    const color = parseColor(style.backgroundColor);
    if (color && color.a > 0.4) {
      const toLinear = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
    }
    node = node.parentElement;
  }
  return null;
};

function resolveSemanticBadge(target) {
  if (!target || !target.closest) return "";
  if (target.closest("[data-kuro-dock]")) return "PET KURO";

  const linkOrBtn = target.closest("a, button, [role='button'], [data-build-card]");
  if (!linkOrBtn) return "";

  const href = linkOrBtn.getAttribute("href") || "";
  const label = `${linkOrBtn.getAttribute("aria-label") || ""} ${linkOrBtn.textContent || ""}`.toLowerCase();

  if (href.includes("csimitwpu") || label.includes("csi mit-wpu")) return "CSIMITWPU";
  if (href.startsWith("/work/")) return "CASE STUDY";
  if (href.includes("github.com")) return "SOURCE";
  if (linkOrBtn.hasAttribute("download")) return "DOWNLOAD";
  if (label.includes("copy email") || label === "copy") return "COPY";
  if (label.includes("replay")) return "SPAWN CREW";
  if (href && /^https?:\/\//.test(href)) return "OPEN";
  return "";
}

const CustomCursor = memo(function CustomCursor() {
  const { theme, crtMode } = useTheme();
  const isDark = crtMode || theme === "dark";

  const resolveColors = useCallback(
    (darkBg, state) => {
      const isHover = state === "hover" || state === "image";
      if (crtMode) {
        return {
          primary: CRT_PHOSPHOR,
          inverted: CRT_BG,
          isHover,
        };
      }
      return {
        primary: darkBg ? LIGHT : DARK,
        inverted: darkBg ? DARK : LIGHT,
        isHover,
      };
    },
    [crtMode],
  );

  const [cursorState, setCursorState] = useState("default");
  const [onDarkBg, setOnDarkBg] = useState(isDark);
  const [isVisible, setIsVisible] = useState(false);
  const [nativeCursor, setNativeCursor] = useState(
    () => readStorage(NATIVE_CURSOR_KEY) === "true",
  );
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );

  const innerRef = useRef(null);
  const outerRef = useRef(null);
  const badgeRef = useRef(null);
  const portalRef = useRef(null);
  const visibleRef = useRef(false);
  const frameHiddenRef = useRef(false);
  const cursorStateRef = useRef(cursorState);
  const onDarkBgRef = useRef(onDarkBg);

  const hoverTargetRef = useRef(null);
  const hoverRafRef = useRef(0);
  const luminanceCacheRef = useRef(new WeakMap());
  const lastLuminanceElRef = useRef(null);
  const lastLuminanceValRef = useRef(null);

  const mousePosRef = useRef({ x: -100, y: -100 });
  const outerPosRef = useRef({ x: -100, y: -100 });
  const clickScaleInnerRef = useRef(1);
  const clickScaleOuterRef = useRef(1);
  const rotateRef = useRef(0);
  const loopActiveRef = useRef(false);
  const lastTickRef = useRef(0);

  const isHoverState = cursorState === "hover" || cursorState === "image";
  const shouldRenderCursor = cursorState !== "hidden";

  useEffect(() => {
    onDarkBgRef.current = isDark;
    setOnDarkBg(isDark);
    luminanceCacheRef.current = new WeakMap();
    lastLuminanceElRef.current = null;
    lastLuminanceValRef.current = null;
  }, [theme, crtMode, isDark]);

  useEffect(() => {
    const media = window.matchMedia(REDUCED_MOTION_QUERY);
    const sync = () => setReducedMotion(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("native-cursor", nativeCursor);
    document.documentElement.classList.toggle(CUSTOM_CURSOR_CLASS, !nativeCursor);
    writeStorage(NATIVE_CURSOR_KEY, String(nativeCursor));
    if (nativeCursor) {
      setVisitorPointer({ active: false });
    }
    return () => {
      document.documentElement.classList.remove(CUSTOM_CURSOR_CLASS);
    };
  }, [nativeCursor]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.code !== "KeyC" || !event.ctrlKey || !event.altKey) return;
      if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      setNativeCursor((prev) => !prev);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (nativeCursor || window.matchMedia("(pointer: coarse)").matches) return undefined;

    const triggerRipple = (x, y, { dashed = false, scale = 2.6 } = {}) => {
      if (reducedMotion || !portalRef.current || x < 0 || y < 0) return;
      const host = portalRef.current;
      const ring = document.createElement("div");
      const { primary, isHover } = resolveColors(onDarkBgRef.current, cursorStateRef.current);
      const rot = isHover ? " rotate(45deg)" : "";
      Object.assign(ring.style, {
        position: "absolute",
        left: `${x}px`,
        top: `${y}px`,
        width: "18px",
        height: "18px",
        marginLeft: "-9px",
        marginTop: "-9px",
        border: `2px ${dashed ? "dashed" : "solid"} ${primary}`,
        pointerEvents: "none",
      });
      host.appendChild(ring);
      const anim = ring.animate(
        [
          { transform: `scale(0.65)${rot}`, opacity: 0.85 },
          { transform: `scale(${scale})${rot}`, opacity: 0 },
        ],
        { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
      anim.onfinish = () => ring.remove();
    };

    const tick = (now) => {
      const prevNow = lastTickRef.current || now;
      lastTickRef.current = now;
      const dtScale = Math.min(2.2, Math.max(0.4, (now - prevNow) / 16.667));
      const followAlpha = 1 - Math.pow(0.7, dtScale);
      const springAlpha = 1 - Math.pow(0.74, dtScale);

      const targetX = mousePosRef.current.x;
      const targetY = mousePosRef.current.y;

      let ox = outerPosRef.current.x;
      let oy = outerPosRef.current.y;
      const dx = targetX - ox;
      const dy = targetY - oy;
      ox += dx * followAlpha;
      oy += dy * followAlpha;
      if (Math.hypot(targetX - ox, targetY - oy) < 0.15) {
        ox = targetX;
        oy = targetY;
      }
      outerPosRef.current = { x: ox, y: oy };

      clickScaleInnerRef.current += (1 - clickScaleInnerRef.current) * springAlpha;
      clickScaleOuterRef.current += (1 - clickScaleOuterRef.current) * springAlpha;
      if (Math.abs(clickScaleInnerRef.current - 1) < 0.01) clickScaleInnerRef.current = 1;
      if (Math.abs(clickScaleOuterRef.current - 1) < 0.01) clickScaleOuterRef.current = 1;

      const isDiagonalHover =
        cursorStateRef.current === "hover" || cursorStateRef.current === "image";
      const targetRotate = isDiagonalHover ? 45 : 0;
      rotateRef.current += (targetRotate - rotateRef.current) * springAlpha;
      if (Math.abs(targetRotate - rotateRef.current) < 0.15) {
        rotateRef.current = targetRotate;
      }
      const rotToken = rotateRef.current === 0 ? "0deg" : `${rotateRef.current.toFixed(2)}deg`;

      if (innerRef.current) {
        innerRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%) rotate(${rotToken}) scale(${clickScaleInnerRef.current.toFixed(3)})`;
      }
      if (outerRef.current) {
        outerRef.current.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rotToken}) scale(${clickScaleOuterRef.current.toFixed(3)})`;
      }
      if (badgeRef.current) {
        const bx = Math.min(window.innerWidth - 110, targetX + 20);
        const by = Math.min(window.innerHeight - 28, targetY + 18);
        badgeRef.current.style.transform = `translate3d(${bx}px, ${by}px, 0)`;
      }

      if (
        Math.hypot(dx, dy) > 0.15 ||
        clickScaleInnerRef.current !== 1 ||
        clickScaleOuterRef.current !== 1 ||
        Math.abs(targetRotate - rotateRef.current) > 0.15
      ) {
        requestAnimationFrame(tick);
      } else {
        loopActiveRef.current = false;
        lastTickRef.current = 0;
      }
    };

    const startLoop = () => {
      if (!loopActiveRef.current) {
        loopActiveRef.current = true;
        lastTickRef.current = 0;
        requestAnimationFrame(tick);
      }
    };

    const isPreviewFrame = (node) =>
      node?.id === "portfolio-site-frame" || !!node?.closest?.("#portfolio-site-frame");

    const hideForFrame = () => {
      if (frameHiddenRef.current) return;
      frameHiddenRef.current = true;
      visibleRef.current = false;
      setVisitorPointer({ active: false });
      if (portalRef.current) portalRef.current.style.transition = "none";
      setIsVisible(false);
    };

    const showAfterFrame = (x, y) => {
      if (!frameHiddenRef.current) return;
      frameHiddenRef.current = false;
      mousePosRef.current = { x, y };
      outerPosRef.current = { x, y };
      setVisitorPointer({ x, y, active: true });
      if (portalRef.current) portalRef.current.style.transition = "opacity 0.2s ease";
      visibleRef.current = true;
      setIsVisible(true);
      startLoop();
    };

    const onMouseMove = (e) => {
      if (isPreviewFrame(e.target)) {
        hideForFrame();
        return;
      }
      if (frameHiddenRef.current) showAfterFrame(e.clientX, e.clientY);

      mousePosRef.current = { x: e.clientX, y: e.clientY };
      setVisitorPointer({ x: e.clientX, y: e.clientY, active: true });

      if (!visibleRef.current) {
        visibleRef.current = true;
        outerPosRef.current = { x: e.clientX, y: e.clientY };
        setIsVisible(true);
      }
      startLoop();
    };

    const onMouseOut = (e) => {
      const enteredFrame =
        isPreviewFrame(e.relatedTarget) ||
        (e.target?.id === "portfolio-site-frame" && !e.relatedTarget);
      if (enteredFrame) hideForFrame();
    };

    const onMouseLeave = () => {
      setVisitorPointer({ active: false });
      if (visibleRef.current) {
        visibleRef.current = false;
        setIsVisible(false);
      }
    };

    let firstMoveHandler = null;
    const onMouseEnter = () => {
      if (frameHiddenRef.current) return;
      if (!visibleRef.current) {
        visibleRef.current = true;
        setIsVisible(true);
      }
      if (firstMoveHandler) {
        window.removeEventListener("mousemove", firstMoveHandler);
      }
      firstMoveHandler = (e) => {
        mousePosRef.current = { x: e.clientX, y: e.clientY };
        outerPosRef.current = { x: e.clientX, y: e.clientY };
        setVisitorPointer({ x: e.clientX, y: e.clientY, active: true });
        if (firstMoveHandler) {
          window.removeEventListener("mousemove", firstMoveHandler);
          firstMoveHandler = null;
        }
      };
      window.addEventListener("mousemove", firstMoveHandler);
    };

    const applyCursorColors = (darkBg, state, badgeText) => {
      const { primary, inverted, isHover } = resolveColors(darkBg, state);

      if (innerRef.current) {
        innerRef.current.style.background = isHover ? inverted : primary;
        innerRef.current.style.borderColor = primary;
        innerRef.current.style.width = state === "text" ? "3px" : "10px";
        innerRef.current.style.height = state === "text" ? "20px" : "10px";
      }
      if (outerRef.current) {
        outerRef.current.style.setProperty("--cursor-primary", primary);
        outerRef.current.style.width = isHover ? "38px" : "26px";
        outerRef.current.style.height = isHover ? "38px" : "26px";
        outerRef.current.style.opacity = state === "text" ? "0" : "1";
      }
      if (badgeRef.current) {
        if (badgeText && state !== "text") {
          badgeRef.current.textContent = badgeText;
          badgeRef.current.style.background = primary;
          badgeRef.current.style.color = inverted;
          badgeRef.current.style.borderColor = primary;
          badgeRef.current.style.opacity = "1";
        } else {
          badgeRef.current.style.opacity = "0";
        }
      }
    };

    const processHoverTarget = () => {
      hoverRafRef.current = 0;
      const target = hoverTargetRef.current;
      if (!target || !target.closest) return;

      const el = target.closest("a, button, [role='button'], .cursor-pointer, .nb-carousel-arrow");
      const img = target.closest("img, canvas, .cursor-image");
      const input = target.closest("input, textarea, select");

      let state = "default";
      if (input) state = "text";
      else if (img) state = "image";
      else if (el) state = "hover";

      if (cursorStateRef.current !== state) {
        cursorStateRef.current = state;
        setCursorState(state);
      }

      let resolvedDark = isDark;
      if (!el && !img && !input) {
        let lum = null;
        if (lastLuminanceElRef.current === target && lastLuminanceValRef.current != null) {
          lum = lastLuminanceValRef.current;
        } else if (luminanceCacheRef.current.has(target)) {
          lum = luminanceCacheRef.current.get(target);
          lastLuminanceElRef.current = target;
          lastLuminanceValRef.current = lum;
        } else {
          lum = getEffectiveBgLuminance(target);
          luminanceCacheRef.current.set(target, lum);
          lastLuminanceElRef.current = target;
          lastLuminanceValRef.current = lum;
        }
        resolvedDark = lum !== null ? lum < 0.4 : isDark;
      } else if (crtMode) {
        resolvedDark = true;
      }

      if (onDarkBgRef.current !== resolvedDark) {
        onDarkBgRef.current = resolvedDark;
        setOnDarkBg(resolvedDark);
      }

      const badgeText = resolveSemanticBadge(target);
      applyCursorColors(resolvedDark, state, badgeText);
      startLoop();
    };

    const handleHoverChange = (e) => {
      hoverTargetRef.current = e.target;
      if (!hoverRafRef.current) {
        hoverRafRef.current = requestAnimationFrame(processHoverTarget);
      }
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 || !innerRef.current) return;
      mousePosRef.current = { x: e.clientX, y: e.clientY };
      setVisitorPointer({ x: e.clientX, y: e.clientY, active: true });
      clickScaleInnerRef.current = 0.65;
      if (cursorStateRef.current !== "text") {
        clickScaleOuterRef.current = 1.24;
      }
      triggerRipple(e.clientX, e.clientY, { dashed: false, scale: 2.2 });
      startLoop();
    };

    const onCursorDispatch = (event) => {
      const phase = event?.detail?.phase;
      const { x, y, active } = mousePosRef.current.x > 0
        ? { ...mousePosRef.current, active: visibleRef.current }
        : { x: -1, y: -1, active: false };
      if (!active) return;

      clickScaleInnerRef.current = phase === "split" ? 0.55 : 1.18;
      clickScaleOuterRef.current = phase === "split" ? 1.55 : 0.72;
      triggerRipple(x, y, { dashed: true, scale: phase === "split" ? 3.2 : 2.1 });
      startLoop();
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseout", onMouseOut, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("mouseenter", onMouseEnter);
    window.addEventListener("mouseover", handleHoverChange, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener(CURSOR_DISPATCH_EVENT, onCursorDispatch);

    if (innerRef.current) {
      innerRef.current.style.transform = "translate3d(-100px, -100px, 0) translate(-50%, -50%)";
    }
    if (outerRef.current) {
      outerRef.current.style.transform = "translate3d(-100px, -100px, 0) translate(-50%, -50%)";
    }

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseout", onMouseOut);
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("mouseenter", onMouseEnter);
      window.removeEventListener("mouseover", handleHoverChange);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener(CURSOR_DISPATCH_EVENT, onCursorDispatch);
      if (firstMoveHandler) window.removeEventListener("mousemove", firstMoveHandler);
      if (hoverRafRef.current) cancelAnimationFrame(hoverRafRef.current);
    };
  }, [isDark, crtMode, nativeCursor, reducedMotion, resolveColors]);

  if (nativeCursor) return null;

  const { primary: primaryColor, inverted: invertedColor, isHover: isHoverStateColors } =
    resolveColors(onDarkBg, cursorState);
  const innerBg = isHoverStateColors ? invertedColor : primaryColor;

  return createPortal(
    <div
      ref={portalRef}
      className={CUSTOM_CURSOR_PORTAL_CLASS}
      style={{
        pointerEvents: "none",
        zIndex: CURSOR_Z_INDEX,
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        opacity: isVisible && shouldRenderCursor ? 1 : 0,
        transition: "opacity 0.2s ease",
      }}
    >
      {/* Calm Precision Core */}
      <div
        ref={innerRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: cursorState === "text" ? "3px" : "10px",
          height: cursorState === "text" ? "20px" : "10px",
          background: innerBg,
          border: `2px solid ${primaryColor}`,
          borderRadius: "0",
          transformOrigin: "center",
          transition: "width 0.14s, height 0.14s, background 0.12s, border-color 0.12s",
          willChange: "transform",
        }}
      />

      {/* Orthogonal Caliper Brackets (zero idle rotation) */}
      <div
        ref={outerRef}
        style={{
          "--cursor-primary": primaryColor,
          position: "absolute",
          top: 0,
          left: 0,
          width: isHoverState ? "38px" : "26px",
          height: isHoverState ? "38px" : "26px",
          transformOrigin: "center",
          transition: "width 0.16s, height 0.16s, opacity 0.16s",
          willChange: "transform",
          opacity: cursorState === "text" ? 0 : 1,
        }}
      >
        <span style={{ position: "absolute", top: 0, left: 0, width: "7px", height: "7px", borderTop: "2px solid var(--cursor-primary)", borderLeft: "2px solid var(--cursor-primary)" }} />
        <span style={{ position: "absolute", top: 0, right: 0, width: "7px", height: "7px", borderTop: "2px solid var(--cursor-primary)", borderRight: "2px solid var(--cursor-primary)" }} />
        <span style={{ position: "absolute", bottom: 0, left: 0, width: "7px", height: "7px", borderBottom: "2px solid var(--cursor-primary)", borderLeft: "2px solid var(--cursor-primary)" }} />
        <span style={{ position: "absolute", bottom: 0, right: 0, width: "7px", height: "7px", borderBottom: "2px solid var(--cursor-primary)", borderRight: "2px solid var(--cursor-primary)" }} />
      </div>

      {/* Semantic Target Context Pill */}
      <div
        ref={badgeRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          padding: "2px 6px",
          fontFamily: '"JetBrains Mono", ui-monospace, monospace',
          fontSize: "9px",
          fontWeight: 700,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          border: `2px solid ${primaryColor}`,
          boxShadow: "2px 2px 0 rgba(0, 0, 0, 0.3)",
          opacity: 0,
          transition: "opacity 0.12s ease",
          whiteSpace: "nowrap",
          willChange: "transform, opacity",
        }}
      />
    </div>,
    document.body,
  );
});

export default CustomCursor;
