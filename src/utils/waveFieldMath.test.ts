import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCursorWaveTarget,
  computeWaveCameraParallax,
  dampScalar,
  getWavePaletteForView,
} from './waveFieldMath';

test('computeCursorWaveTarget maps viewport center and corners cleanly within bounds', () => {
  const center = computeCursorWaveTarget(720, 450, 1440, 900);
  assert.equal(center.normX, 0);
  assert.equal(center.normY, 0);
  assert.equal(center.worldX, 0);
  assert.equal(center.worldZ, 0);

  const clamped = computeCursorWaveTarget(3000, -500, 1440, 900, 14, 9.5);
  assert.equal(clamped.normX, 1);
  assert.equal(clamped.normY, 1);
  assert.equal(clamped.worldX, 14);
  assert.equal(clamped.worldZ, -9.5);
});

test('computeWaveCameraParallax offsets camera smoothly around base position', () => {
  const neutral = computeWaveCameraParallax(0, 0);
  assert.deepEqual(neutral, { x: 0, y: 5.4, z: 12.6 });

  const shifted = computeWaveCameraParallax(1, -1);
  assert.ok(shifted.x > neutral.x);
  assert.ok(shifted.y < neutral.y);
  assert.ok(shifted.z < neutral.z);
});

test('dampScalar converges monotonically toward target and getWavePaletteForView returns distinct page themes', () => {
  const step1 = dampScalar(0, 10, 6, 0.05);
  const step2 = dampScalar(step1, 10, 6, 0.05);
  assert.ok(step1 > 0 && step1 < 10);
  assert.ok(step2 > step1 && step2 < 10);

  const onboarding = getWavePaletteForView('onboarding');
  const materials = getWavePaletteForView('materials');
  assert.notEqual(onboarding.crestColor, materials.crestColor);
});
