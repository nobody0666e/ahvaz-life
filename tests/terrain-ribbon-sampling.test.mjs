import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleTerrainRibbonHeights } from '../src/world/terrain-heightfield.js';

const slope = {
  columns: 3, rows: 2, heights: [0, 5, 10, 0, 5, 10],
  spacingX: 5, spacingZ: 10
};

test('samples each ribbon vertex and applies the requested clearance', () => {
  const heights = sampleTerrainRibbonHeights(slope, [
    {x:0,z:0},{x:5,z:0},{x:10,z:10},{x:2.5,z:10}
  ], 0.04);
  assert.deepEqual(heights, [0.04, 5.04, 10.04, 2.54]);
});

test('returns null rather than flattening ribbon vertices outside the DEM', () => {
  assert.equal(sampleTerrainRibbonHeights(slope, [
    {x:0,z:0},{x:12,z:0}
  ], 0.02), null);
});

test('rejects malformed ribbon points and non-finite elevation', () => {
  assert.throws(() => sampleTerrainRibbonHeights(slope, [], 0), /non-empty/);
  assert.throws(() => sampleTerrainRibbonHeights(slope, [{x:0,z:NaN}], 0), /finite/);
  assert.throws(() => sampleTerrainRibbonHeights(slope, [{x:0,z:0}], Infinity), /finite/);
});
