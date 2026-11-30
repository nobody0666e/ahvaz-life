import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazRiverbankGeometry } from '../src/world/riverbank-geometry.js';

test('riverbank geometry creates two bank strips beside a mapped river segment', () => {
  const nodes = new Map([
    [1, { lat: 0, lon: 0 }],
    [2, { lat: 0, lon: 100 }]
  ]);
  const result = buildAhvazRiverbankGeometry(
    [{ nodes: [1, 2], tags: { waterway: 'river' } }],
    nodes,
    { toLocal: (lat, lon) => ({ x: lon, z: lat }), widthForWay: () => 20, bankWidth: 5 }
  );
  assert.equal(result.quadCount, 2);
  assert.equal(result.vertices.length, 24);
  assert.equal(result.uvs.length, 16);
  assert.equal(result.indices.length, 12);
  assert.ok(result.vertices.some(value => value === 15));
});

test('riverbank geometry ignores missing and degenerate segments', () => {
  const nodes = new Map([[1, { lat: 0, lon: 0 }], [2, { lat: 0, lon: 0.1 }]]);
  const result = buildAhvazRiverbankGeometry(
    [{ nodes: [1, 99], tags: { waterway: 'river' } }, { nodes: [1, 2], tags: { waterway: 'river' } }],
    nodes,
    { toLocal: () => ({ x: 0, z: 0 }) }
  );
  assert.equal(result.quadCount, 0);
  assert.deepEqual(result.indices, []);
});


test('riverbank strips follow sampled terrain elevations on both banks', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:10}]]);
  const result = buildAhvazRiverbankGeometry(
    [{nodes:[1,2],tags:{waterway:'river'}}], nodes, {
      toLocal:(lat,lon)=>({x:lon,z:lat}), widthForWay:()=>10, bankWidth:2,
      heightAt:(point,clearance)=>point.x+point.z+clearance
    }
  );
  assert.equal(result.quadCount,2);
  const ys=result.vertices.filter((value,index)=>index%3===1);
  assert.ok(ys.some(value=>value!==0.035));
  assert.ok(ys.every(Number.isFinite));
});

test('riverbank quad is skipped when a corner cannot be sampled', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:10}]]);
  const result = buildAhvazRiverbankGeometry(
    [{nodes:[1,2],tags:{waterway:'river'}}], nodes, {
      toLocal:(lat,lon)=>({x:lon,z:lat}), heightAt:()=>null
    }
  );
  assert.equal(result.quadCount,0);
  assert.deepEqual(result.indices,[]);
});
