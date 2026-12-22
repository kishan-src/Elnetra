import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wrap,
  clamp,
  interpolateStop,
  computeModelTransform,
  computeCardOffset,
  computeParallaxOffset,
  stepParallax,
  stepEase,
  formatCurrency,
} from './runwayMath';
import { DEPTH_STOPS } from '../data/catalog';

test('wrap always returns non-negative modulo', () => {
  assert.equal(wrap(0, 6), 0);
  assert.equal(wrap(-1, 6), 5);
  assert.equal(wrap(7, 6), 1);
  assert.ok(Math.abs(wrap(-0.25, 6) - 5.75) < 1e-9);
});

test('interpolateStop hits exact depth stops', () => {
  assert.equal(interpolateStop(DEPTH_STOPS.KX, 0), 1.2);
  assert.equal(interpolateStop(DEPTH_STOPS.KX, 1), 0.744);
  assert.equal(interpolateStop(DEPTH_STOPS.KO, 6), 0);
  assert.equal(interpolateStop(DEPTH_STOPS.KO, 4), 0.86);
  assert.equal(clamp(10, 0, 6), 6);
  assert.equal(clamp(-3, 0, 6), 0);
});

test('computeModelTransform places front model sharp and far model blurred/faded', () => {
  const stageW = 1200;
  const stageH = 800;
  const baseH = stageH * 1.2;
  const front = computeModelTransform(0, 0, 6, stageW, stageH, baseH, 0.36);
  assert.equal(front.depth, 0);
  assert.equal(front.blurPx, 0);
  assert.equal(front.opacity, 1);
  assert.equal(front.zIndex, 100);

  const far = computeModelTransform(5, 0, 6, stageW, stageH, baseH, 0.36);
  assert.equal(far.depth, 5);
  assert.equal(far.opacity, 0);
  assert.ok(far.blurPx > 50);
  assert.equal(far.zIndex, 50);
});

test('computeCardOffset loops 12 cards by 2 per look', () => {
  const card = 250;
  assert.equal(computeCardOffset(0, 0, card, 12), 0);
  assert.equal(computeCardOffset(2, 1, card, 12), 0);
  assert.equal(computeCardOffset(11, 0, card, 12), 2750);
  assert.equal(computeCardOffset(11, -0.2, card, 12), -150);
});

test('stepEase snaps under reduced motion or tiny residual', () => {
  assert.equal(stepEase(0, 3, 16, true), 3);
  assert.equal(stepEase(0.9999, 1, 16, false), 1);
  const moved = stepEase(0, 1, 16, false);
  assert.ok(moved > 0 && moved < 1);
});

test('computeParallaxOffset stays centered at rest and counter-moves foreground vs background', () => {
  const neutral = computeParallaxOffset(0, 0, 0, 1200, 800);
  assert.equal(neutral.dx, 0);
  assert.equal(neutral.dy, 0);
  assert.equal(neutral.rotateYDeg, 0);
  assert.equal(neutral.bgX, 0);

  const frontRight = computeParallaxOffset(0, 1, -0.5, 1200, 800);
  const farRight = computeParallaxOffset(4, 1, -0.5, 1200, 800);
  assert.ok(frontRight.dx < 0, 'foreground model should shift counter to camera lean right');
  assert.ok(farRight.dx > 0, 'distant corridor models should shift opposite foreground');
  assert.ok(frontRight.bgX < 0, 'deep lighting backdrop should drift gently');
  assert.ok(frontRight.rotateYDeg > 0);
  assert.ok(frontRight.rotateXDeg > 0);

  const clamped = computeParallaxOffset(2, 10, -10, 1200, 800);
  const unit = computeParallaxOffset(2, 1, -1, 1200, 800);
  assert.equal(clamped.dx, unit.dx);
  assert.equal(clamped.rotateYDeg, unit.rotateYDeg);
});

test('stepParallax returns 0 under reduced motion and eases smoothly otherwise', () => {
  assert.equal(stepParallax(0.5, 1, 16, true), 0);
  assert.equal(stepParallax(0.9998, 1, 16, false), 1);
  const next = stepParallax(0, 1, 16, false);
  assert.ok(next > 0 && next < 1);
});

test('formatCurrency formats USD cleanly', () => {
  assert.equal(formatCurrency(2900), '$2,900');
  assert.equal(formatCurrency(420), '$420');
});
