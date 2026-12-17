import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazCrosswalkTransforms } from '../src/world/crosswalk-geometry.js';

function build(ways, segments, options = {}) {
  return buildAhvazCrosswalkTransforms(segments, ways, options);
}

test('a mapped footway crossing a mapped residential road creates a zebra crossing', () => {
  const ways = [
    { id: 'road-1', highway: 'primary', width: 10 },
    { id: 'foot-1', highway: 'footway' }
  ];
  const crossings = build(ways, [
    [0, -30, 0, 30, 0],
    [1, 0, -20, 0, 20]
  ]);
  assert.equal(crossings.length, 1);
  assert.equal(crossings[0].roadId, 'road-1');
  assert.equal(crossings[0].stripeCount, 7);
  assert.ok(crossings[0].span > 7);
  assert.equal(crossings[0].inferred, true);
  assert.equal(crossings[0].stopLineOffset, 2.8);
});

test('a footway ending at the mapped road edge can still infer a crossing', () => {
  const ways = [
    { id: 'road-2', highway: 'residential', width: 6 },
    { id: 'foot-2', highway: 'footway' }
  ];
  const crossings = build(ways, [
    [0, -20, 0, 20, 0],
    [1, 0, -12, 0, -4]
  ]);
  assert.equal(crossings.length, 1);
  assert.ok(Math.abs(crossings[0].z) < 1e-8);
});

test('parallel sidewalks and cycleways do not create pedestrian crossings', () => {
  const ways = [
    { id: 'road-3', highway: 'primary', width: 10 },
    { id: 'sidewalk', highway: 'footway' },
    { id: 'cycleway', highway: 'cycleway' }
  ];
  assert.deepEqual(build(ways, [
    [0, -30, 0, 30, 0],
    [1, -30, 5, 30, 5],
    [2, 0, -20, 0, 20]
  ]), []);
});

test('motorways, bridges, tunnels and service roads are excluded', () => {
  const ways = [
    { id: 'motorway', highway: 'motorway', width: 20 },
    { id: 'bridge', highway: 'primary', width: 10, bridge: 'yes' },
    { id: 'tunnel', highway: 'secondary', width: 8, tunnel: 'yes' },
    { id: 'service', highway: 'service', width: 4 }
  ];
  const segments = ways.map((_, index) => [index, -20, index * 10, 20, index * 10]);
  const footway = { id: 'foot', highway: 'footway' };
  const allWays = [...ways, footway];
  segments.push([4, 0, -10, 0, 50]);
  assert.deepEqual(build(allWays, segments), []);
});

test('split road segments at one crossing are de-duplicated by OSM way id', () => {
  const ways = [
    { id: 'road-split', highway: 'tertiary', width: 8 },
    { id: 'foot-split', highway: 'footway' }
  ];
  const crossings = build(ways, [
    [0, -20, 0, 0, 0],
    [0, 0, 0, 20, 0],
    [1, 0, -15, 0, 15]
  ]);
  assert.equal(crossings.length, 1);
});

test('crosswalk count is deterministic, bounded and supports a zero budget', () => {
  const ways = [
    { id: 'road-a', highway: 'primary', width: 10 },
    { id: 'foot-a', highway: 'footway' }
  ];
  const segments = [
    [0, -50, 0, 50, 0],
    [1, -25, -10, -25, 10],
    [1, 0, -10, 0, 10],
    [1, 25, -10, 25, 10]
  ];
  assert.deepEqual(build(ways, segments), build(ways, segments));
  assert.equal(build(ways, segments, { maxTotal: 2 }).length, 2);
  assert.equal(build(ways, segments, { maxTotal: 0 }).length, 0);
});

test('malformed geometry is ignored', () => {
  const ways = [{ id: 'road', highway: 'primary', width: 8 }, { id: 'foot', highway: 'footway' }];
  assert.deepEqual(build(ways, [[0, 0, 0, 1], [4, 1, 2, 3, 4], [1, 0, NaN, 0, 10]]), []);
});
