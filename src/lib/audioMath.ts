// Pure acoustic spatial & fabric-rustle mapping helpers for the RAI&CO. procedural runway soundscape.

export const LOOK_NOTES_HZ = [
  293.66, // Look 15: D4
  329.63, // Look 16: E4
  392.0,  // Look 17: G4
  440.0,  // Look 18: A4
  493.88, // Look 19: B4
  587.33, // Look 20: D5
] as const;

export interface FabricAcousticProfile {
  name: string;
  /** Low-mid body filter center frequency (Hz) when moving slowly */
  bodyBaseHz: number;
  /** Additional body sweep range (Hz) at full drag speed */
  bodySweepHz: number;
  /** Body resonance Q */
  bodyQ: number;
  /** High-mid fabric weave/rustle center frequency (Hz) */
  weaveBaseHz: number;
  /** Additional weave sweep range (Hz) at full drag speed */
  weaveSweepHz: number;
  /** Weave resonance Q (higher = crisper pleat/silk shimmer) */
  weaveQ: number;
  /** Relative rustle brightness multiplier (0.7..1.25) */
  rustleWeight: number;
  /** Subtle flutter modulation rate (Hz) for folds/feathers brushing */
  flutterHz: number;
  /** Relative harmonic brightness for acoustic spatial cues */
  cueBrightness: number;
}

/**
 * Garment-matched procedural fabric profiles for Looks 15–20.
 */
export const LOOK_FABRIC_PROFILES: readonly FabricAcousticProfile[] = [
  {
    // Look 15: Blush feather jacket and satin trousers
    name: 'feather-satin',
    bodyBaseHz: 340,
    bodySweepHz: 460,
    bodyQ: 1.0,
    weaveBaseHz: 2150,
    weaveSweepHz: 1850,
    weaveQ: 1.4,
    rustleWeight: 1.05,
    flutterHz: 11.5,
    cueBrightness: 1.08,
  },
  {
    // Look 16: Sage pleated gown
    name: 'sunray-pleat',
    bodyBaseHz: 390,
    bodySweepHz: 520,
    bodyQ: 1.25,
    weaveBaseHz: 2450,
    weaveSweepHz: 2050,
    weaveQ: 2.35,
    rustleWeight: 1.15,
    flutterHz: 14.5,
    cueBrightness: 1.16,
  },
  {
    // Look 17: Champagne satin trench
    name: 'liquid-satin',
    bodyBaseHz: 310,
    bodySweepHz: 490,
    bodyQ: 1.15,
    weaveBaseHz: 1850,
    weaveSweepHz: 1550,
    weaveQ: 1.75,
    rustleWeight: 0.96,
    flutterHz: 9.2,
    cueBrightness: 1.0,
  },
  {
    // Look 18: Blush billow blouse and trousers
    name: 'billow-organza',
    bodyBaseHz: 365,
    bodySweepHz: 500,
    bodyQ: 1.05,
    weaveBaseHz: 2300,
    weaveSweepHz: 1900,
    weaveQ: 1.85,
    rustleWeight: 1.1,
    flutterHz: 12.8,
    cueBrightness: 1.12,
  },
  {
    // Look 19: Powder-blue wool coat
    name: 'tailored-wool',
    bodyBaseHz: 235,
    bodySweepHz: 320,
    bodyQ: 0.9,
    weaveBaseHz: 1350,
    weaveSweepHz: 1050,
    weaveQ: 1.2,
    rustleWeight: 0.82,
    flutterHz: 7.4,
    cueBrightness: 0.84,
  },
  {
    // Look 20: Ivory ruffle gown
    name: 'sculpted-taffeta',
    bodyBaseHz: 410,
    bodySweepHz: 540,
    bodyQ: 1.3,
    weaveBaseHz: 2600,
    weaveSweepHz: 2100,
    weaveQ: 2.2,
    rustleWeight: 1.2,
    flutterHz: 15.2,
    cueBrightness: 1.2,
  },
] as const;

export function wrapIndex(index: number, count: number): number {
  return ((Math.round(index) % count) + count) % count;
}

export function getLookFrequency(lookIndex: number): number {
  return LOOK_NOTES_HZ[wrapIndex(lookIndex, LOOK_NOTES_HZ.length)];
}

export function getFabricProfile(lookIndex: number): FabricAcousticProfile {
  return LOOK_FABRIC_PROFILES[wrapIndex(lookIndex, LOOK_FABRIC_PROFILES.length)];
}

export function clampPan(pan: number): number {
  if (!Number.isFinite(pan)) return 0;
  return Math.max(-0.78, Math.min(0.78, pan));
}

/**
 * Computes subtle stereo pan (-0.78..0.78) from pointer horizontal stage position
 * (0 = far left / distant line, 1 = far right / front model) blended with signed drag direction.
 */
export function computeSpatialPan(pointerXNorm: number, signedVelocity: number): number {
  const clampedX = Number.isFinite(pointerXNorm) ? Math.max(0, Math.min(1, pointerXNorm)) : 0.58;
  // Map stage position softly so far-left recedes slightly left and front-right sits gently right
  const basePan = (clampedX - 0.5) * 1.1;
  // Motion nudge reflects the acoustic sweep direction across the runway
  const velClamped = Math.max(-4, Math.min(4, Number.isFinite(signedVelocity) ? signedVelocity : 0));
  const motionOffset = (velClamped / 4) * 0.24;
  return clampPan(basePan + motionOffset);
}

export interface DragAudioParams {
  gain: number;
  filterHz: number;
  normalizedSpeed: number;
}

/**
 * Maps instantaneous look-space velocity (`|dp/dt|` in looks per second) to subtle
 * band-pass silk-brush foley parameters.
 */
export function computeDragAudioParams(looksPerSecond: number): DragAudioParams {
  const speed = Math.max(0, Math.abs(looksPerSecond));
  const normalized = Math.min(1, speed / 3.5);
  // Subtle eased curve so tiny micro-drags stay whispered
  const curved = normalized * normalized * (3 - 2 * normalized);
  return {
    normalizedSpeed: normalized,
    gain: curved * 0.045,
    filterHz: 380 + curved * 820,
  };
}

export interface SpatialDragAudioInput {
  signedVelocity: number;
  lookPos: number;
  pointerXNorm: number;
  isDragging: boolean;
}

export interface SpatialDragAudioState {
  normalizedSpeed: number;
  pan: number;
  bodyGain: number;
  bodyFilterHz: number;
  bodyQ: number;
  weaveGain: number;
  weaveFilterHz: number;
  weaveQ: number;
  flutterHz: number;
  flutterDepth: number;
  /** Backwards-compatible overall foley gain/frequency summary */
  gain: number;
  filterHz: number;
  fabricName: string;
}

/**
 * Computes layered acoustic fabric-rustle and stereo-panning parameters for active
 * runway dragging/scrolling, tinted by the garment currently closest to the foreground.
 */
export function computeSpatialDragState(input: SpatialDragAudioInput): SpatialDragAudioState {
  const { signedVelocity, lookPos, pointerXNorm, isDragging } = input;
  const speed = Math.max(0, Math.abs(Number.isFinite(signedVelocity) ? signedVelocity : 0));
  const normalized = Math.min(1, speed / 3.2);
  const curved = normalized * normalized * (3 - 2 * normalized);

  const profile = getFabricProfile(lookPos);
  const dragBoost = isDragging ? 1.2 : 1.0;
  const pan = computeSpatialPan(pointerXNorm, signedVelocity);

  // Subtle rhythmic modulation simulating pleats/hem folds catching air while moving
  const bodyGain = curved * 0.044 * dragBoost;
  const weaveGain = curved * 0.03 * profile.rustleWeight * dragBoost;
  const bodyFilterHz = profile.bodyBaseHz + curved * profile.bodySweepHz;
  const weaveFilterHz = profile.weaveBaseHz + curved * profile.weaveSweepHz;
  const flutterDepth = curved * 0.28;

  return {
    normalizedSpeed: normalized,
    pan,
    bodyGain,
    bodyFilterHz,
    bodyQ: profile.bodyQ,
    weaveGain,
    weaveFilterHz,
    weaveQ: profile.weaveQ,
    flutterHz: profile.flutterHz + curved * 4.5,
    flutterDepth,
    gain: Math.min(0.06, bodyGain),
    filterHz: bodyFilterHz,
    fabricName: profile.name,
  };
}

export interface PassCueParams {
  lookIndex: number;
  direction: 1 | -1;
  pan: number;
  intensity: number;
  cutoffHz: number;
  freqHz: number;
}

/**
 * Detects whether look position crossed a model focal threshold (half-integer boundary
 * between look indices) and computes spatial cue parameters.
 */
export function computePassCue(
  prevLookPos: number,
  nextLookPos: number,
  signedVelocity: number,
  lookCount: number,
): PassCueParams | null {
  const prevBucket = Math.floor(prevLookPos + 0.5);
  const nextBucket = Math.floor(nextLookPos + 0.5);
  if (prevBucket === nextBucket) return null;

  const direction: 1 | -1 = nextBucket > prevBucket ? 1 : -1;
  const lookIndex = wrapIndex(nextBucket, lookCount);
  const profile = getFabricProfile(lookIndex);
  const speed = Math.min(1, Math.abs(signedVelocity) / 3.0);

  // Forward walks glide in slightly from right toward center; backward recedes toward left
  const pan = clampPan(direction === 1 ? 0.34 - speed * 0.14 : -0.32 + speed * 0.12);
  const intensity = Math.max(0.28, Math.min(0.95, 0.35 + speed * 0.55));
  const freqHz = getLookFrequency(lookIndex);
  const cutoffHz = Math.round(920 * profile.cueBrightness + speed * 650);

  return {
    lookIndex,
    direction,
    pan,
    intensity,
    cutoffHz,
    freqHz,
  };
}
