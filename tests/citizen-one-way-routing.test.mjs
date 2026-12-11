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
