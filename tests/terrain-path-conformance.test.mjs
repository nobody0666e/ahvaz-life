import test from 'node:test';
import assert from 'node:assert/strict';
import { drapePolylineOnTerrain } from '../src/world/terrain-heightfield.js';

const slope = {
  columns: 3, rows: 2, heights: [0, 5, 10, 0, 5, 10],
  spacingX: 5, spacingZ: 10
};

test('subdivides a path and conforms its points to DEM elevations', () => {
  const path = drapePolylineOnTerrain([{x:0,z:0},{x:10,z:0}], slope, {
    maxSegmentLength: 2.5, clearance: 0.1
  });
  assert.equal(path.length, 5);
  assert.deepEqual(path.map(point => point.x), [0,2.5,5,7.5,10]);
  assert.deepEqual(path.map(point => point.y), [0.1,2.6,5.1,7.6,10.1]);
  assert.ok(path.every(point => point.z === 0));
});

test('preserves corners and avoids duplicate shared endpoints', () => {
  const path = drapePolylineOnTerrain([
    {x:0,z:0},{x:5,z:0},{x:5,z:10}
  ], slope, {maxSegmentLength:5});
  assert.deepEqual(path.map(point => [point.x,point.z]), [
    [0,0],[5,0],[5,5],[5,10]
  ]);
});

test('rejects paths outside DEM bounds and invalid options', () => {
  assert.throws(() => drapePolylineOnTerrain([{x:0,z:0},{x:20,z:0}], slope), /outside/);
  assert.throws(() => drapePolylineOnTerrain([{x:0,z:0},{x:5,z:0}], slope, {maxSegmentLength:0}), /positive/);
  assert.throws(() => drapePolylineOnTerrain([{x:0,z:0},{x:5,z:0}], slope, {clearance:-1}), /non-negative/);
});
