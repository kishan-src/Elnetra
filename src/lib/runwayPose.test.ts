import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStancePose,
  DEFAULT_STANCE,
  DEFAULT_STRIDE_SPEED,
  getAutoWalkSpeed,
  getNextStance,
  getNextStrideSpeed,
  getStrideDampingRate,
  normalizeStance,
  normalizeStrideSpeed,
} from './runwayPose';

test('stance cycling and validation behave deterministically', () => {
  assert.equal(DEFAULT_STANCE, 'classic');
  assert.equal(getNextStance('classic'), 'dynamic');
  assert.equal(getNextStance('dynamic'), 'sculpted');
  assert.equal(getNextStance('sculpted'), 'classic');
  assert.equal(normalizeStance('dynamic'), 'dynamic');
  assert.equal(normalizeStance('unknown'), 'classic');
});

test('stride cycling, damping rates, and auto-walk speeds scale monotonically', () => {
  assert.equal(DEFAULT_STRIDE_SPEED, 'normal');
  assert.equal(getNextStrideSpeed('slow'), 'normal');
  assert.equal(getNextStrideSpeed('normal'), 'brisk');
  assert.equal(getNextStrideSpeed('brisk'), 'slow');
  assert.equal(normalizeStrideSpeed('brisk'), 'brisk');
  assert.equal(normalizeStrideSpeed(null), 'normal');

  assert.ok(getStrideDampingRate('slow') < getStrideDampingRate('normal'));
  assert.ok(getStrideDampingRate('normal') < getStrideDampingRate('brisk'));
  assert.ok(getAutoWalkSpeed('slow') < getAutoWalkSpeed('normal'));
  assert.ok(getAutoWalkSpeed('normal') < getAutoWalkSpeed('brisk'));
});

test('computeStancePose differentiates classic, dynamic, and sculpted stances', () => {
  const classic = computeStancePose('classic', 0, 0, 0, 0);
  assert.equal(classic.rotateDeg, 0);
  assert.equal(classic.skewXDeg, 0);
  assert.equal(classic.bobPx, 0);

  const dynamicIdle = computeStancePose('dynamic', 0, 0, 1.2, 0);
  const dynamicMoving = computeStancePose('dynamic', 0, 0, Math.PI, 1);
  assert.ok(dynamicIdle.rotateDeg < 0, 'dynamic stance leans forward into the runway');
  assert.ok(dynamicIdle.skewXDeg < 0);
  assert.ok(dynamicMoving.bobPx <= 0);

  const sculptedEven = computeStancePose('sculpted', 0, 0, 0, 0);
  const sculptedOdd = computeStancePose('sculpted', 1, 0, 0, 0);
  assert.ok(sculptedEven.rotateDeg > 0);
  assert.ok(sculptedOdd.rotateDeg < 0);
  assert.ok(sculptedEven.scaleY > 1);
});
