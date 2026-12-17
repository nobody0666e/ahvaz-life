import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceAhvazPassengerMotion } from '../src/systems/bus-passenger-motion.js';
import { readFileSync } from 'node:fs';

test('passenger walks smoothly from stop to bus door and reaches the endpoint', () => {
  const motion = { start: { x: 0, z: 0 }, end: { x: 10, z: 0 }, elapsed: 0, duration: 1 };
  const middle = advanceAhvazPassengerMotion(motion, 0.5);
  assert.equal(middle.x, 5);
  assert.equal(middle.z, 0);
  assert.equal(middle.done, false);
  const end = advanceAhvazPassengerMotion(motion, 0.5);
  assert.equal(end.x, 10);
  assert.equal(end.done, true);
});

test('passenger motion clamps negative and oversized frame deltas', () => {
  const motion = { start: { x: 2, z: 3 }, end: { x: 4, z: 7 }, elapsed: 0, duration: 0.8 };
  assert.deepEqual(advanceAhvazPassengerMotion(motion, -1), { x: 2, z: 3, progress: 0, done: false });
  const done = advanceAhvazPassengerMotion(motion, 9);
  assert.deepEqual(done, { x: 4, z: 7, progress: 1, done: true });
});

test('citizen AI uses explicit boarding and alighting animation states', () => {
  const source = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  assert.ok(source.includes('agent.boarding = { start:'));
  assert.ok(source.includes('agent.alighting = { start, end: destination'));
  assert.ok(source.includes('if (agent.boarding)'));
  assert.ok(source.includes('if (agent.alighting)'));
  assert.ok(source.includes('transitBusId === id && (agent.onBus || agent.boarding)'));
});
