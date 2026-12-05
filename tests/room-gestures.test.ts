import assert from 'node:assert/strict';
import test from 'node:test';
import { floorDrag, pinchScale } from '../apps/web/src/features/demo-models/roomGestures';

void test('drag stays on the floor and follows the direction the phone faces', () => {
  assert.deepEqual(floorDrag(10, -20, 0.01, 0), { x: 0.1, z: -0.2 });
  const turned = floorDrag(10, -20, 0.01, Math.PI / 2);
  assert.ok(Math.abs(turned.x + 0.2) < 1e-8);
  assert.ok(Math.abs(turned.z + 0.1) < 1e-8);
});

void test('pinch maintains proportions, ignores coincident fingers and limits scale', () => {
  assert.equal(pinchScale(1, 40, 60), 1.5);
  assert.equal(pinchScale(1.5, 60, 40), 1);
  assert.equal(pinchScale(1, 0, 50), 1);
  assert.equal(pinchScale(1, 20, 1000), 4);
  assert.equal(pinchScale(1, 200, 5), 0.2);
});
