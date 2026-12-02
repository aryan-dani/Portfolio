/**
 * Lightweight shared pointer state so crew cursors (CardBuildSwarm & CrewCompanion)
 * can physically spawn from and interact with the visitor's live CustomCursor coordinates.
 */

export const CURSOR_DISPATCH_EVENT = "portfolio:cursor-dispatch";

const pointerState = {
  x: -100,
  y: -100,
  active: false,
  updatedAt: 0,
};

export function setVisitorPointer({ x, y, active = true }) {
  if (Number.isFinite(x) && Number.isFinite(y)) {
    pointerState.x = x;
    pointerState.y = y;
  }
  pointerState.active = Boolean(active);
  pointerState.updatedAt = typeof performance !== "undefined" ? performance.now() : 0;
}

export function getVisitorPointer() {
  return { ...pointerState };
}

const KURO_DOG_AGENT_INDEX = 1;

export function getCursorSpawnOrigin(agentIndex = 0, fallbackFn = null) {
  const jitter = [
    { x: -6, y: -6 },
    { x: 6, y: -4 },
    { x: -4, y: 6 },
    { x: 6, y: 6 },
  ][agentIndex % 4];

  // Kuro (index 1) ALWAYS spawns from & docks into the corner pixel dog
  if (agentIndex === KURO_DOG_AGENT_INDEX) {
    if (typeof fallbackFn === "function") {
      const pt = fallbackFn(agentIndex);
      return {
        ...pt,
        fromVisitorCursor: false,
        isKuroDog: true,
        anchorX: pt.x,
        anchorY: pt.y,
      };
    }
    const dx = 56;
    const dy = typeof window !== "undefined" ? Math.max(80, window.innerHeight - 56) : 400;
    return {
      x: dx + jitter.x,
      y: dy + jitter.y,
      fromVisitorCursor: false,
      isKuroDog: true,
      anchorX: dx,
      anchorY: dy,
    };
  }

  if (typeof window !== "undefined" && pointerState.active) {
    const inside =
      pointerState.x >= 12 &&
      pointerState.x <= window.innerWidth - 12 &&
      pointerState.y >= 12 &&
      pointerState.y <= window.innerHeight - 12;
    if (inside) {
      return {
        x: pointerState.x + jitter.x,
        y: pointerState.y + jitter.y,
        fromVisitorCursor: true,
        isKuroDog: false,
        anchorX: pointerState.x,
        anchorY: pointerState.y,
      };
    }
  }

  if (typeof fallbackFn === "function") {
    const pt = fallbackFn(agentIndex);
    return { ...pt, fromVisitorCursor: false, isKuroDog: false, anchorX: pt.x, anchorY: pt.y };
  }

  return {
    x: 56 + jitter.x,
    y: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 56) + jitter.y : 400,
    fromVisitorCursor: false,
    isKuroDog: false,
    anchorX: 56,
    anchorY: typeof window !== "undefined" ? Math.max(80, window.innerHeight - 56) : 400,
  };
}

export function emitCursorDispatch(phase = "split") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CURSOR_DISPATCH_EVENT, { detail: { phase } }));
}

let pendingCrewLaunch = false;
let crewListenerReady = false;

export function setCrewListenerReady(ready) {
  crewListenerReady = Boolean(ready);
}

export function isCrewListenerReady() {
  return crewListenerReady;
}

export function markPendingCrewLaunch() {
  pendingCrewLaunch = true;
}

export function consumePendingCrewLaunch() {
  const had = pendingCrewLaunch;
  pendingCrewLaunch = false;
  return had;
}
