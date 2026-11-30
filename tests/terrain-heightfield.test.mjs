import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTerrainHeightfieldGeometry, sampleTerrainHeight } from '../src/world/terrain-heightfield.js';

test('builds a regular terrain mesh from supplied elevation samples', () => {
  const grid = {
    columns: 2, rows: 2, heights: [10, 12, 14, 16],
    originX: 100, originZ: 200, spacingX: 5, spacingZ: 7
  };
  const mesh = buildTerrainHeightfieldGeometry(grid);
  assert.deepEqual(mesh.vertices, [100,10,200, 105,12,200, 100,14,207, 105,16,207]);
  assert.deepEqual(mesh.uvs, [0,0, 1,0, 0,1, 1,1]);
  assert.deepEqual(mesh.indices, [0,2,1, 1,2,3]);
  assert.equal(mesh.minHeight, 10);
  assert.equal(mesh.maxHeight, 16);
  assert.deepEqual(mesh.bounds, { minX:100, maxX:105, minZ:200, maxZ:207 });
});

test('samples the heightfield with bilinear interpolation and vertical scaling', () => {
  const grid = {
    columns: 2, rows: 2, heights: [10, 20, 30, 40],
    spacingX: 10, spacingZ: 10, verticalScale: 2, verticalOffset: 3
  };
  assert.equal(sampleTerrainHeight(grid, 0, 0), 23);
  assert.equal(sampleTerrainHeight(grid, 10, 10), 83);
  assert.equal(sampleTerrainHeight(grid, 5, 5), 53);
  assert.equal(sampleTerrainHeight(grid, 11, 5), null);
});

test('rejects incomplete or invalid elevation grids', () => {
  assert.throws(() => buildTerrainHeightfieldGeometry({ columns:2, rows:2, heights:[1,2,3] }), /sample count/);
  assert.throws(() => buildTerrainHeightfieldGeometry({ columns:2, rows:2, heights:[1,2,NaN,4] }), /finite/);
  assert.throws(() => buildTerrainHeightfieldGeometry({ columns:2, rows:2, heights:[1,2,3,4], spacingX:0 }), /positive/);
});
