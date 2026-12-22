import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIGHTING_MOOD,
  getLightingMoodConfig,
  getNextLightingMood,
  isLightingMood,
  LIGHTING_MOODS,
  normalizeLightingMood,
} from './lightingMoods';

test('LIGHTING_MOODS exposes the three requested runway moods in order', () => {
  assert.deepEqual(
    LIGHTING_MOODS.map((m) => m.label),
    ['Golden Hour', 'Spotlight Noir', 'Backstage Neon'],
  );
  assert.equal(DEFAULT_LIGHTING_MOOD, 'golden-hour');
});

test('isLightingMood and normalizeLightingMood guard persisted values', () => {
  assert.equal(isLightingMood('golden-hour'), true);
  assert.equal(isLightingMood('spotlight-noir'), true);
  assert.equal(isLightingMood('backstage-neon'), true);
  assert.equal(isLightingMood('daylight'), false);
  assert.equal(isLightingMood(null), false);

  assert.equal(normalizeLightingMood('backstage-neon'), 'backstage-neon');
  assert.equal(normalizeLightingMood('unknown'), DEFAULT_LIGHTING_MOOD);
  assert.equal(normalizeLightingMood(undefined), DEFAULT_LIGHTING_MOOD);
});

test('getNextLightingMood cycles cleanly through all three moods and wraps', () => {
  assert.equal(getNextLightingMood('golden-hour'), 'spotlight-noir');
  assert.equal(getNextLightingMood('spotlight-noir'), 'backstage-neon');
  assert.equal(getNextLightingMood('backstage-neon'), 'golden-hour');
});

test('getLightingMoodConfig returns matching config for each mood', () => {
  assert.equal(getLightingMoodConfig('spotlight-noir').label, 'Spotlight Noir');
  assert.equal(getLightingMoodConfig('backstage-neon').label, 'Backstage Neon');
});
