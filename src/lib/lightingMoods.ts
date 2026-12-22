// Pure lighting mood definitions and persistence helpers for the RAI&CO. runway stage.

export type LightingMoodId = 'golden-hour' | 'spotlight-noir' | 'backstage-neon';

export interface LightingMoodConfig {
  id: LightingMoodId;
  label: string;
  shortLabel: string;
  ariaLabel: string;
  swatchColor: string;
  /** Pitch offset multiplier for subtle mood-switch acoustic cue */
  cueLookIndex: number;
}

export const DEFAULT_LIGHTING_MOOD: LightingMoodId = 'golden-hour';

export const LIGHTING_MOODS: readonly LightingMoodConfig[] = [
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    shortLabel: 'Golden',
    ariaLabel: 'Switch runway lighting to Golden Hour',
    swatchColor: '#dfb071',
    cueLookIndex: 2,
  },
  {
    id: 'spotlight-noir',
    label: 'Spotlight Noir',
    shortLabel: 'Noir',
    ariaLabel: 'Switch runway lighting to Spotlight Noir',
    swatchColor: '#d9dde4',
    cueLookIndex: 0,
  },
  {
    id: 'backstage-neon',
    label: 'Backstage Neon',
    shortLabel: 'Neon',
    ariaLabel: 'Switch runway lighting to Backstage Neon',
    swatchColor: '#58d8f5',
    cueLookIndex: 4,
  },
] as const;

export function isLightingMood(value: unknown): value is LightingMoodId {
  return LIGHTING_MOODS.some((mood) => mood.id === value);
}

export function normalizeLightingMood(value: unknown): LightingMoodId {
  return isLightingMood(value) ? value : DEFAULT_LIGHTING_MOOD;
}

export function getLightingMoodConfig(id: LightingMoodId): LightingMoodConfig {
  return LIGHTING_MOODS.find((mood) => mood.id === id) ?? LIGHTING_MOODS[0];
}

export function getNextLightingMood(current: LightingMoodId): LightingMoodId {
  const idx = LIGHTING_MOODS.findIndex((mood) => mood.id === current);
  const nextIdx = idx === -1 ? 0 : (idx + 1) % LIGHTING_MOODS.length;
  return LIGHTING_MOODS[nextIdx].id;
}
