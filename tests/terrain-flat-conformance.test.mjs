import test from 'node:test';
import assert from 'node:assert/strict';
import { conformFlatVerticesToTerrain } from '../src/world/terrain-heightfield.js';

const slope = {
  columns: 3, rows: 2, heights: [0, 5, 10, 0, 5, 10],
  spacingX: 5, spacingZ: 10
};

test('conforms flat polygon vertices to interpolated DEM elevations', () => {
  const vertices = [0, 0, 0, 5, 0, 0, 10, 0, 10, 2.5, 0, 10];
  assert.deepEqual(conformFlatVerticesToTerrain(vertices, slope), [
    0, 0, 0, 5, 5, 0, 10, 10, 10, 2.5, 2.5, 10
  ]);
  assert.deepEqual(vertices, [0, 0, 0, 5, 0, 0, 10, 0, 10, 2.5, 0, 10]);
});

test('returns null when any flat polygon vertex lies outside the DEM', () => {
  assert.equal(conformFlatVerticesToTerrain([0, 0, 0, 12, 0, 0, 5, 0, 5], slope), null);
});

test('rejects malformed position buffers and invalid elevation offsets', () => {
  assert.throws(() => conformFlatVerticesToTerrain([], slope), /non-empty XYZ/);
  assert.throws(() => conformFlatVerticesToTerrain([0, 0], slope), /non-empty XYZ/);
  assert.throws(() => conformFlatVerticesToTerrain([0, 0, 0], slope, Infinity), /finite/);
  assert.throws(() => conformFlatVerticesToTerrain([NaN, 0, 0], slope), /finite X and Z/);
});
