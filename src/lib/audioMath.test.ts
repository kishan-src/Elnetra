import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDragAudioParams,
  computePassCue,
  computeSpatialDragState,
  computeSpatialPan,
  getFabricProfile,
  getLookFrequency,
  LOOK_FABRIC_PROFILES,
  LOOK_NOTES_HZ,
} from './audioMath';

test('getLookFrequency wraps negative and out-of-range look indices cleanly', () => {
  assert.equal(getLookFrequency(0), LOOK_NOTES_HZ[0]);
  assert.equal(getLookFrequency(5), LOOK_NOTES_HZ[5]);
  assert.equal(getLookFrequency(6), LOOK_NOTES_HZ[0]);
  assert.equal(getLookFrequency(-1), LOOK_NOTES_HZ[5]);
});

test('computeDragAudioParams stays silent at rest and clamps high speed safely', () => {
  const idle = computeDragAudioParams(0);
  assert.equal(idle.gain, 0);
  assert.equal(idle.filterHz, 380);
  assert.equal(idle.normalizedSpeed, 0);

  const mid = computeDragAudioParams(1.75);
  assert.ok(mid.gain > 0 && mid.gain < 0.045);
  assert.ok(mid.filterHz > 380 && mid.filterHz < 1200);

  const fast = computeDragAudioParams(100);
  assert.equal(fast.normalizedSpeed, 1);
  assert.equal(fast.gain, 0.045);
  assert.equal(fast.filterHz, 1200);
});

test('getFabricProfile wraps across garments and distinguishes wool from pleated gowns', () => {
  assert.equal(getFabricProfile(0).name, LOOK_FABRIC_PROFILES[0].name);
  assert.equal(getFabricProfile(6).name, LOOK_FABRIC_PROFILES[0].name);
  assert.equal(getFabricProfile(-1).name, LOOK_FABRIC_PROFILES[5].name);

  const pleat = getFabricProfile(1); // Look 16 sage pleated gown
  const wool = getFabricProfile(4); // Look 19 powder-blue wool coat
  assert.ok(pleat.weaveBaseHz > wool.weaveBaseHz, 'pleated gown should rustle brighter than wool coat');
  assert.ok(pleat.weaveQ > wool.weaveQ, 'pleated gown should have crisper resonance than wool coat');
});

test('computeSpatialPan tracks stage position and drag direction within safe bounds', () => {
  const left = computeSpatialPan(0.1, -3);
  const center = computeSpatialPan(0.5, 0);
  const right = computeSpatialPan(0.9, 3);

  assert.equal(center, 0);
  assert.ok(left < 0 && left >= -0.78);
  assert.ok(right > 0 && right <= 0.78);

  // Extreme inputs clamp cleanly
  assert.equal(computeSpatialPan(-10, -100), -0.78);
  assert.equal(computeSpatialPan(10, 100), 0.78);
});

test('computeSpatialDragState produces layered silent-at-rest fabric rustle tuned by look', () => {
  const rest = computeSpatialDragState({
    signedVelocity: 0,
    lookPos: 0,
    pointerXNorm: 0.65,
    isDragging: false,
  });
  assert.equal(rest.bodyGain, 0);
  assert.equal(rest.weaveGain, 0);
  assert.equal(rest.flutterDepth, 0);

  const draggingWool = computeSpatialDragState({
    signedVelocity: 1.8,
    lookPos: 4,
    pointerXNorm: 0.3,
    isDragging: true,
  });
  const draggingTaffeta = computeSpatialDragState({
    signedVelocity: 1.8,
    lookPos: 5,
    pointerXNorm: 0.8,
    isDragging: true,
  });

  assert.ok(draggingWool.bodyGain > 0);
  assert.ok(draggingTaffeta.weaveGain > draggingWool.weaveGain);
  assert.ok(draggingTaffeta.weaveFilterHz > draggingWool.weaveFilterHz);
  assert.ok(draggingTaffeta.pan > draggingWool.pan);
});

test('computePassCue fires once when crossing a look threshold and wraps cleanly', () => {
  assert.equal(computePassCue(0.1, 0.42, 0.8, 6), null);

  const forward = computePassCue(0.42, 0.56, 1.4, 6);
  assert.ok(forward !== null);
  assert.equal(forward.lookIndex, 1);
  assert.equal(forward.direction, 1);
  assert.ok(forward.pan > 0);

  const backwardWrap = computePassCue(0.05, -0.55, -1.6, 6);
  assert.ok(backwardWrap !== null);
  assert.equal(backwardWrap.lookIndex, 5);
  assert.equal(backwardWrap.direction, -1);
  assert.ok(backwardWrap.pan < 0);
});
