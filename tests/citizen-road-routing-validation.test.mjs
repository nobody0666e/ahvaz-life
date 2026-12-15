import test from 'node:test';
import assert from 'node:assert/strict';
import { findRoadRoute } from '../src/systems/citizen-ai.js';

test('road routing skips null and id-less edge records', () => {
  const network = {
    nodes: [
      { id: 'a', x: 0, z: 0, edges: [null, {}, { id: 'missing' }, { id: 'b', cost: 1 }] },
      { id: 'b', x: 10, z: 0, edges: [{ id: 'c', cost: 1 }] },
      { id: 'c', x: 20, z: 0, edges: [] }
    ]
  };

  assert.deepEqual(
    findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }).map(node => node.id),
    ['a', 'b', 'c']
  );
});

test('road routing still rejects a disconnected destination', () => {
  const network = {
    nodes: [
      { id: 'a', x: 0, z: 0, edges: [null, { id: 'missing' }] },
      { id: 'b', x: 20, z: 0, edges: [] }
    ]
  };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }), []);
});
