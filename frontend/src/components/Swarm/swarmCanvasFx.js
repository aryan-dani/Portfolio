/**
 * Shared 60/120fps Canvas FX primitives used by CardBuildSwarm and CrewCompanion:
 * DPR resizing, buttery quadratic ribbon wakes, Figma marquee boxes, spawn leader lines,
 * and subtle geometric spark bursts.
 */

export const MAX_SPARKS = 90;

export function syncCanvasSize(canvas) {
  if (!canvas) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function pushSparks(sparks, x, y, color, count = 6) {
  for (let i = 0; i < count; i += 1) {
    if (sparks.length >= MAX_SPARKS) sparks.shift();
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
    const speed = 1.4 + Math.random() * 2.4;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.35,
      size: 2.4 + Math.random() * 2,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 0.22,
      life: 1,
      decay: 0.04 + Math.random() * 0.02,
      color,
    });
  }
}

export function stepAndDrawSparks(ctx, sparks, dtScale = 1) {
  if (!ctx || sparks.length === 0) return sparks;
  const friction = Math.pow(0.94, dtScale);
  const next = [];
  for (let s = 0; s < sparks.length; s += 1) {
    const sp = sparks[s];
    sp.x += sp.vx * dtScale;
    sp.y += sp.vy * dtScale;
    sp.vx *= friction;
    sp.vy = sp.vy * friction + 0.075 * dtScale;
    sp.rot += sp.vrot * dtScale;
    sp.life -= sp.decay * dtScale;
    if (sp.life <= 0) continue;

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.rot);
    ctx.globalAlpha = sp.life;
    ctx.fillStyle = sp.color;
    ctx.fillRect(-sp.size / 2, -sp.size / 2, sp.size, sp.size);
    ctx.restore();
    next.push(sp);
  }
  return next;
}

/**
 * Silky tapered bezier ribbon wake along an agent's motion history.
 */
export function drawRibbonTrail(ctx, trail, accent, opacity, baseWidth = 2.4) {
  if (!ctx || trail.length < 3 || opacity <= 0.05) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = accent;

  for (let t = 1; t < trail.length - 1; t += 1) {
    const frac = t / trail.length;
    const p0 = trail[t - 1];
    const p1 = trail[t];
    const p2 = trail[t + 1];
    const mx1 = (p0.x + p1.x) * 0.5;
    const my1 = (p0.y + p1.y) * 0.5;
    const mx2 = (p1.x + p2.x) * 0.5;
    const my2 = (p1.y + p2.y) * 0.5;

    ctx.beginPath();
    ctx.moveTo(mx1, my1);
    ctx.quadraticCurveTo(p1.x, p1.y, mx2, my2);
    ctx.globalAlpha = frac * frac * 0.44 * opacity;
    ctx.lineWidth = Math.max(0.75, frac * baseWidth);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Crisp fading dashed leader line connecting a newly-spawned crew member back to
 * the visitor's custom cursor origin during the initial split.
 */
export function drawSpawnTether(ctx, from, to, accent, life) {
  if (!ctx || life <= 0.02) return;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = life * 0.55;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawSelectionMarquee(ctx, { sx, sy, w, h, accent, darkText = false, alpha = 0.72 }) {
  if (!ctx) return;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.055;
  ctx.fillRect(sx, sy, w, h);
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(sx, sy, w, h);
  ctx.setLineDash([]);

  const hs = 5;
  ctx.fillStyle = "#ffffff";
  for (const [hx, hy] of [
    [sx, sy],
    [sx + w, sy],
    [sx + w, sy + h],
    [sx, sy + h],
  ]) {
    ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
    ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
  }

  if (w > 44 && h > 16) {
    const label = `${Math.round(w)} × ${Math.round(h)}`;
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(label).width + 10;
    const lx = Math.max(6, Math.min(window.innerWidth - tw - 6, sx + w / 2 - tw / 2));
    const ly = sy + h + 26 > window.innerHeight ? Math.max(6, sy - 22) : sy + h + 6;
    ctx.fillStyle = accent;
    ctx.fillRect(lx, ly, tw, 16);
    ctx.fillStyle = darkText ? "#0b0b0e" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx + tw / 2, ly + 8.5);
  }
  ctx.restore();
}

/**
 * Orient and bound a cursor pill inside left, right, and bottom viewport edges
 * so multi-line speech bubbles never clip on either side of the window.
 */
export function applyPillViewportFit(pillEl, x, y) {
  if (!pillEl || typeof window === "undefined") return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const spaceRight = vw - x - 20;
  const spaceLeft = x - 12;
  const flipLeft = spaceRight < 252 && spaceLeft > spaceRight;
  const availW = flipLeft ? spaceLeft : spaceRight;
  const maxW = Math.max(132, Math.min(256, Math.floor(availW - 6)));
  pillEl.dataset.flipX = flipLeft ? "left" : "right";
  pillEl.dataset.flipY = y > vh - 104 ? "up" : "down";
  pillEl.style.setProperty("--pill-max-w", `${maxW}px`);
}
