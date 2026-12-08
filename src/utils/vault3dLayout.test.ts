import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCardTiltAngles,
  computeExplodedOffset,
  computeRingNodes,
  VAULT3D_CAMERA_PRESETS,
} from './vault3dLayout';

test('computeRingNodes places items evenly around radius without overlap', () => {
  assert.deepEqual(computeRingNodes([], 4, 1), []);

  const nodes = computeRingNodes(['a', 'b', 'c', 'd'], 5, 1.5, 0);
  assert.equal(nodes.length, 4);

  for (const node of nodes) {
    const dist = Math.hypot(node.position.x, node.position.z);
    assert.ok(Math.abs(dist - 5) < 1e-6, `Expected radius 5, got ${dist}`);
    assert.equal(node.position.y, 1.5);
  }

  // Opposite nodes on 4-node ring should be ~10 units apart
  const oppositeDist = Math.hypot(
    nodes[0].position.x - nodes[2].position.x,
    nodes[0].position.z - nodes[2].position.z
  );
  assert.ok(Math.abs(oppositeDist - 10) < 1e-6);
});

test('computeExplodedOffset clamps factor to [0, 1] and scales linearly', () => {
  assert.equal(computeExplodedOffset(2, 0, 1.5), 2);
  assert.equal(computeExplodedOffset(2, 0.5, 1.5), 2.75);
  assert.equal(computeExplodedOffset(2, 1, 1.5), 3.5);
  assert.equal(computeExplodedOffset(2, 5, 1.5), 3.5);
  assert.equal(computeExplodedOffset(2, -2, 1.5), 2);
});

test('computeCardTiltAngles returns centered neutral angles and bounded extremes', () => {
  const center = computeCardTiltAngles(0.5, 0.5, 8);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.glareX, 50);
  assert.equal(center.glareY, 50);

  const topRight = computeCardTiltAngles(1, 0, 8);
  assert.equal(topRight.rotateX, 8);
  assert.equal(topRight.rotateY, 8);

  const clamped = computeCardTiltAngles(2, -1, 6);
  assert.equal(clamped.rotateX, 6);
  assert.equal(clamped.rotateY, 6);
  assert.ok(VAULT3D_CAMERA_PRESETS.overview.position.z > 0);
});
