import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFacadeWindowTransforms } from '../src/world/building-facades.js';

const house = { id: 'h1', height: 6.4, points: [[0,0],[12,0],[12,9],[0,9]] };

test('facade windows are generated on valid building edges and inside the height', () => {
  const windows = buildFacadeWindowTransforms([house]);
  assert.ok(windows.length > 0);
  assert.ok(windows.every(window => Number.isFinite(window.x) && Number.isFinite(window.z) && window.y > 0 && window.y < house.height));
});

test('facade window generation is deterministic and bounded', () => {
  const first = buildFacadeWindowTransforms([house], { maxTotal: 5 });
  const second = buildFacadeWindowTransforms([house], { maxTotal: 5 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 5);
});

test('invalid and tiny footprints do not create facade windows', () => {
  assert.deepEqual(buildFacadeWindowTransforms([{ height: 5, points: [[0,0],[1,0],[1,1]] }]), []);
  assert.deepEqual(buildFacadeWindowTransforms([{ height: 1.5, points: [[0,0],[8,0],[8,8],[0,8]] }]), []);
});

test('window transforms respect custom per-building limits', () => {
  const windows = buildFacadeWindowTransforms([{ ...house, height: 40 }], { maxPerBuilding: 3 });
  assert.ok(windows.length <= 3);
});
