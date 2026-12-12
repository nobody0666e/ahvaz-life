import test from 'node:test';
import assert from 'node:assert/strict';
import { findRoadRoute } from '../src/systems/citizen-ai.js';

function node(id, x, z, edges = []) {
  return { id, x, z, edges };
}

test('findRoadRoute preserves one-way road direction', () => {
  const network = { nodes: [
    node('west', 0, 0, [{ id: 'middle', cost: 10 }]),
    node('middle', 10, 0, [{ id: 'east', cost: 10 }]),
    node('east', 20, 0, [])
  ] };

  assert.deepEqual(
    findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }).map(point => point.id),
    ['west', 'middle', 'east']
  );
  assert.deepEqual(
    findRoadRoute(network, { x: 20, z: 0 }, { x: 0, z: 0 }),
    []
  );
});

test('findRoadRoute chooses the lowest-cost path and ignores missing edge targets', () => {
  const network = { nodes: [
    node('start', 0, 0, [
      { id: 'goal', cost: 50 },
      { id: 'cheap', cost: 5 },
      { id: 'missing-node', cost: 1 }
    ]),
    node('cheap', 10, 5, [{ id: 'goal', cost: 5 }]),
    node('goal', 20, 0, [])
  ] };

  assert.deepEqual(
    findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }).map(point => point.id),
    ['start', 'cheap', 'goal']
  );
});
