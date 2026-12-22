import { DEPTH_STOPS } from '../data/catalog';

export function wrap(x: number, n: number): number {
  return ((x % n) + n) % n;
}

export function clamp(x: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, x));
}

export function interpolateStop(stops: readonly number[], k: number): number {
  const clamped = clamp(k, 0, stops.length - 1);
  const a = Math.floor(clamped);
  const b = Math.min(stops.length - 1, a + 1);
  const t = clamped - a;
  return stops[a] + (stops[b] - stops[a]) * t;
}

export interface ModelTransform {
  depth: number;
  x: number;
  y: number;
  scale: number;
  blurPx: number;
  opacity: number;
  zIndex: number;
}

/**
 * Computes the exact transform, blur (divided by scale), opacity, and z-index
 * for model `modelIndex` when the runway line is at float position `p`.
 */
export function computeModelTransform(
  modelIndex: number,
  p: number,
  count: number,
  stageW: number,
  stageH: number,
  baseH: number,
  aspectRatio: number
): ModelTransform {
  let d = wrap(modelIndex - p, count);
  if (d > count - 1) d -= count;
  const k = clamp(d + 1, 0, 6);
  const h = interpolateStop(DEPTH_STOPS.KH, k) * stageH;
  const scale = baseH > 0 ? h / baseH : 1;
  const w = h * aspectRatio;
  const x = interpolateStop(DEPTH_STOPS.KX, k) * stageW - w / 2;
  const y = interpolateStop(DEPTH_STOPS.KF, k) * stageH - h;
  const blurPx = scale > 0 ? interpolateStop(DEPTH_STOPS.KB, k) / scale : 0;
  const opacity = interpolateStop(DEPTH_STOPS.KO, k);
  const zIndex = 100 - Math.round(d * 10);
  return { depth: d, x, y, scale, blurPx, opacity, zIndex };
}

/**
 * Computes the wrapped card offset along the 12-card looping product rail.
 */
export function computeCardOffset(
  cardIndex: number,
  p: number,
  cardSize: number,
  totalItems: number
): number {
  const all = cardSize * totalItems;
  if (all <= 0) return 0;
  let y = wrap(cardIndex * cardSize - p * 2 * cardSize, all);
  if (y > all - cardSize) y -= all;
  return y;
}

/**
 * Steps `p` toward `target` with exponential damping (dt capped at 50 ms).
 */
export function stepEase(
  p: number,
  target: number,
  dtMs: number,
  reducedMotion: boolean,
  dampingRate = 0.0072,
): number {
  if (reducedMotion) return target;
  const dt = Math.min(50, Math.max(0, dtMs)) || 16;
  const next = p + (target - p) * (1 - Math.exp(-dt * dampingRate));
  return Math.abs(target - next) < 0.0004 ? target : next;
}

export interface ParallaxOffset {
  /** Horizontal pixel shift for this depth layer */
  dx: number;
  /** Vertical pixel shift for this depth layer */
  dy: number;
  /** Subtle Y-axis tilt in degrees for the runway corridor */
  rotateYDeg: number;
  /** Subtle X-axis tilt in degrees for the runway corridor */
  rotateXDeg: number;
  /** Deep background lighting shift X (px) */
  bgX: number;
  /** Deep background lighting shift Y (px) */
  bgY: number;
}

/**
 * Computes counter-moving camera parallax offset for a model at `depth` (-1..5)
 * given normalized pointer offsets `pointerX`, `pointerY` in [-1, 1].
 * Pivots gently around depth ~1.15 so foreground models and distant models
 * move in opposite directions, reinforcing the receding corridor illusion.
 */
export function computeParallaxOffset(
  depth: number,
  pointerX: number,
  pointerY: number,
  stageW: number,
  stageH: number,
): ParallaxOffset {
  const px = clamp(Number.isFinite(pointerX) ? pointerX : 0, -1, 1);
  const py = clamp(Number.isFinite(pointerY) ? pointerY : 0, -1, 1);

  // Pivot around the second model so front hero slides counter to the receding hallway
  const pivotFactor = clamp((depth - 1.15) / 3.0, -0.75, 1.35);
  // Subtle amplitude so composition stays balanced and couture-calm
  const maxSpreadX = Math.min(34, stageW * 0.026);
  const maxSpreadY = Math.min(16, stageH * 0.018);

  return {
    dx: px * pivotFactor * maxSpreadX || 0,
    dy: py * pivotFactor * maxSpreadY || 0,
    rotateYDeg: px * 1.45 || 0,
    rotateXDeg: -py * 0.95 || 0,
    bgX: -px * Math.min(28, stageW * 0.022) || 0,
    bgY: -py * Math.min(18, stageH * 0.018) || 0,
  };
}

/**
 * Smoothly damps a normalized parallax axis value toward `target`.
 */
export function stepParallax(
  current: number,
  target: number,
  dtMs: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0;
  const clampedTarget = clamp(Number.isFinite(target) ? target : 0, -1, 1);
  const dt = Math.min(50, Math.max(0, dtMs)) || 16;
  const next = current + (clampedTarget - current) * (1 - Math.exp(-dt * 0.0085));
  return Math.abs(clampedTarget - next) < 0.0005 ? clampedTarget : next;
}

export function formatCurrency(amount: number): string {
  return '$' + amount.toLocaleString('en-US');
}

