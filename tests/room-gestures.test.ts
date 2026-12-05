import assert from 'node:assert/strict';
import test from 'node:test';
import { floorDrag, pinchScale, twistYaw } from '../apps/web/src/features/demo-models/roomGestures';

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

void test('twisting rotates in either direction, ignores pure pinch and crosses the angle seam', () => {
  assert.equal(twistYaw(20, 0, 0, 20), -Math.PI / 2);
  assert.equal(twistYaw(0, 20, 20, 0), Math.PI / 2);
  assert.ok(Math.abs(twistYaw(20, 0, 40, 0)) < 1e-8);
  assert.ok(Math.abs(twistYaw(-30, 1, -30, -1)) < 0.1);
  assert.equal(twistYaw(1, 0, 0, 20), 0);
});

void test('marked floor measures each clearance after rotating, dragging and scaling', async () => {
  const { floorArea, fitClearance } = await import('../apps/web/src/features/demo-models/roomFit');
  const left = { x: 5, y: -1, z: -4 };
  const right = { ...left, z: -1 };
  const front = { ...left, x: 3 };
  const area = floorArea(left, right, front)!;
  assert.equal(area.width, 3);
  assert.equal(area.depth, 2);
  const center = { ...left, x: 4, z: -2.5 };
  assert.deepEqual(fitClearance(area, center, area.yaw, 2, 1), {left: 0.5, right: 0.5, back: 0.5, front: 0.5});
  const rotated = fitClearance(area, {...center, x: 3.5}, area.yaw + Math.PI/2, 4, 2);
  assert.ok(Math.abs(rotated.front + 1.5) < 1e-8);
  assert.equal(floorArea(left, left, front), null);
  assert.equal(floorArea(left, right, {...front, y: 0}), null);
  assert.equal(floorArea(left, right, {...front, x: 6}), null);
});
