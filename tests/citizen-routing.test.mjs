import test from 'node:test';
import assert from 'node:assert/strict';
import { findRoadRoute, normalizeCitizenDelta } from '../src/systems/citizen-ai.js';

function node(id, x, z, edges = []) {
  return { id, x, z, edges };
}

test('findRoadRoute chooses the least-cost connected road path', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 10 }, { id: 'C', cost: 2 }]),
    node('B', 0, 10, [{ id: 'A', cost: 10 }, { id: 'C', cost: 2 }, { id: 'D', cost: 10 }]),
    node('C', 10, 0, [{ id: 'A', cost: 2 }, { id: 'B', cost: 2 }]),
    node('D', 20, 0, [{ id: 'B', cost: 10 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }).map(point => point.id), ['A', 'C', 'B', 'D']);
});

test('findRoadRoute returns an empty route for disconnected road sections', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 5 }]),
    node('B', 5, 0, [{ id: 'A', cost: 5 }]),
    node('C', 100, 0, [{ id: 'D', cost: 5 }]),
    node('D', 105, 0, [{ id: 'C', cost: 5 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 105, z: 0 }), []);
});

test('findRoadRoute returns the nearest node when both endpoints snap to it', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 10 }]),
    node('B', 10, 0, [{ id: 'A', cost: 10 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 1, z: 1 }, { x: 2, z: 2 }).map(point => point.id), ['A']);
});

test('spatial lookup finds a sparse road node thousands of metres away', () => {
  const network = { nodes: [
    node('west', -5000, 0, [{ id: 'east', cost: 10000 }]),
    node('east', 5000, 0, [{ id: 'west', cost: 10000 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: -4999, z: 0 }, { x: 4999, z: 0 }).map(point => point.id), ['west', 'east']);
});

test('findRoadRoute safely handles missing and invalid networks', () => {
  assert.deepEqual(findRoadRoute(null, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
  assert.deepEqual(findRoadRoute({ nodes: [] }, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
  assert.deepEqual(findRoadRoute({ nodes: [node('bad', NaN, 0)] }, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
});

test('normalizeCitizenDelta rejects invalid and negative frame times', () => {
  for (const value of [NaN, Infinity, -Infinity, -1, 0, '0.016']) {
    assert.equal(normalizeCitizenDelta(value), 0);
  }
});

test('normalizeCitizenDelta caps long frames and preserves normal frame time', () => {
  assert.equal(normalizeCitizenDelta(0.016), 0.016);
  assert.equal(normalizeCitizenDelta(0.2), 0.05);
});
