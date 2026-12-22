// Pure runway stance variations and stride speed helpers for RAI&CO.

export type StanceMode = 'classic' | 'dynamic' | 'sculpted';
export type StrideSpeed = 'slow' | 'normal' | 'brisk';

export interface StanceOption {
  id: StanceMode;
  label: string;
  shortLabel: string;
  ariaLabel: string;
  /** Subtle heel-step vertical bob amplitude (px) while moving */
  bobAmplitudePx: number;
}

export interface StrideOption {
  id: StrideSpeed;
  label: string;
  ariaLabel: string;
  /** Exponential damping coefficient used by stepEase */
  dampingRate: number;
  /** Looks per second during auto-stride walk */
  autoWalkLooksPerSec: number;
  /** Speed label suffix */
  tempo: string;
}

export const DEFAULT_STANCE: StanceMode = 'classic';
export const DEFAULT_STRIDE_SPEED: StrideSpeed = 'normal';

export const STANCE_OPTIONS: readonly StanceOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    shortLabel: 'Classic',
    ariaLabel: 'Model stance: Classic. Click to switch stance.',
    bobAmplitudePx: 0,
  },
  {
    id: 'dynamic',
    label: 'Dynamic',
    shortLabel: 'Dynamic',
    ariaLabel: 'Model stance: Dynamic. Click to switch stance.',
    bobAmplitudePx: 5.5,
  },
  {
    id: 'sculpted',
    label: 'Sculpted',
    shortLabel: 'Sculpted',
    ariaLabel: 'Model stance: Sculpted. Click to switch stance.',
    bobAmplitudePx: 2.0,
  },
] as const;

export const STRIDE_OPTIONS: readonly StrideOption[] = [
  {
    id: 'slow',
    label: 'Slow',
    ariaLabel: 'Runway stride speed: Slow. Click to switch speed.',
    dampingRate: 0.0038,
    autoWalkLooksPerSec: 0.22,
    tempo: '0.5x',
  },
  {
    id: 'normal',
    label: 'Normal',
    ariaLabel: 'Runway stride speed: Normal. Click to switch speed.',
    dampingRate: 0.0072,
    autoWalkLooksPerSec: 0.42,
    tempo: '1.0x',
  },
  {
    id: 'brisk',
    label: 'Brisk',
    ariaLabel: 'Runway stride speed: Brisk. Click to switch speed.',
    dampingRate: 0.014,
    autoWalkLooksPerSec: 0.78,
    tempo: '1.8x',
  },
] as const;

export function isStanceMode(value: unknown): value is StanceMode {
  return STANCE_OPTIONS.some((o) => o.id === value);
}

export function normalizeStance(value: unknown): StanceMode {
  return isStanceMode(value) ? value : DEFAULT_STANCE;
}

export function getStanceOption(id: StanceMode): StanceOption {
  return STANCE_OPTIONS.find((o) => o.id === id) ?? STANCE_OPTIONS[0];
}

export function getNextStance(current: StanceMode): StanceMode {
  const idx = STANCE_OPTIONS.findIndex((o) => o.id === current);
  return STANCE_OPTIONS[(idx + 1) % STANCE_OPTIONS.length].id;
}

export function isStrideSpeed(value: unknown): value is StrideSpeed {
  return STRIDE_OPTIONS.some((o) => o.id === value);
}

export function normalizeStrideSpeed(value: unknown): StrideSpeed {
  return isStrideSpeed(value) ? value : DEFAULT_STRIDE_SPEED;
}

export function getStrideOption(id: StrideSpeed): StrideOption {
  return STRIDE_OPTIONS.find((o) => o.id === id) ?? STRIDE_OPTIONS[1];
}

export function getNextStrideSpeed(current: StrideSpeed): StrideSpeed {
  const idx = STRIDE_OPTIONS.findIndex((o) => o.id === current);
  return STRIDE_OPTIONS[(idx + 1) % STRIDE_OPTIONS.length].id;
}

export function getStrideDampingRate(speed: StrideSpeed): number {
  return getStrideOption(speed).dampingRate;
}

export function getAutoWalkSpeed(speed: StrideSpeed): number {
  return getStrideOption(speed).autoWalkLooksPerSec;
}

export interface StancePose {
  rotateDeg: number;
  skewXDeg: number;
  scaleX: number;
  scaleY: number;
  /** Vertical heel-step bob in pixels while moving */
  bobPx: number;
}

/**
 * Computes heel-anchored posture variation for model `modelIndex` at runway depth `depth`.
 * Keeps `rotate`, `skewX`, `scale`, and subtle vertical cadence coherent across looks.
 */
export function computeStancePose(
  stance: StanceMode,
  modelIndex: number,
  depth: number,
  stridePhase: number,
  motionFactor = 0,
): StancePose {
  const m = Math.max(0, Math.min(1, Number.isFinite(motionFactor) ? motionFactor : 0));
  const sign = modelIndex % 2 === 0 ? 1 : -1;
  const depthAtten = Math.max(0.55, 1 - Math.max(0, depth) * 0.08);
  const wave = Math.sin(stridePhase + modelIndex * 0.9);
  const stepLift = Math.abs(Math.sin(stridePhase * 0.5 + modelIndex * 0.65));

  if (stance === 'dynamic') {
    const lean = -2.2 * depthAtten + wave * 0.95 * m;
    return {
      rotateDeg: lean || 0,
      skewXDeg: (-1.8 * depthAtten + wave * 0.6 * m) || 0,
      scaleX: 1.0,
      scaleY: 1.016 + stepLift * 0.012 * m,
      bobPx: (-stepLift * getStanceOption('dynamic').bobAmplitudePx * m) || 0,
    };
  }

  if (stance === 'sculpted') {
    return {
      rotateDeg: (sign * 2.1 * depthAtten + wave * 0.45 * m) || 0,
      skewXDeg: (sign * -1.3 * depthAtten) || 0,
      scaleX: sign === 1 ? 1.02 : 0.985,
      scaleY: 1.024,
      bobPx: (-stepLift * getStanceOption('sculpted').bobAmplitudePx * m) || 0,
    };
  }

  // Classic editorial poise
  return {
    rotateDeg: 0,
    skewXDeg: 0,
    scaleX: 1,
    scaleY: 1,
    bobPx: 0,
  };
}
