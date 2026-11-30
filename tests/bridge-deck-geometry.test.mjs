import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMappedBridgeDeckGeometry } from '../src/world/bridge-deck-geometry.js';

test('only explicitly mapped bridges produce raised deck segments', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:20}]]);
  const ways = [
    {nodes:[1,2],tags:{highway:'primary',bridge:'yes'}},
    {nodes:[1,2],tags:{highway:'primary'}}
  ];
  const result = buildMappedBridgeDeckGeometry(ways,nodes,{
    toLocal:(lat,lon)=>({x:lon,z:lat}),widthForWay:()=>10,elevation:0.4
  });
  assert.equal(result.segmentCount,1);
  assert.equal(result.vertices.length,12);
  assert.equal(result.uvs.length,8);
  assert.equal(result.indices.length,6);
  assert.ok(result.vertices.every((value,index)=>index%3!==1||value===0.4));
});

test('missing nodes and zero-length segments are safely ignored', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:0}]]);
  const result = buildMappedBridgeDeckGeometry([{nodes:[1,99,2],tags:{bridge:'yes'}}],nodes,{
    toLocal:()=>({x:0,z:0})
  });
  assert.equal(result.segmentCount,0);
  assert.deepEqual(result.indices,[]);
});


test('bridge deck samples DEM height independently at every corner', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:10}]]);
  const result = buildMappedBridgeDeckGeometry(
    [{nodes:[1,2],tags:{bridge:'yes'}}], nodes, {
      toLocal:(lat,lon)=>({x:lon,z:lat}), widthForWay:()=>4,
      heightAt:(point,clearance)=>point.x+point.z+clearance
    }
  );
  assert.equal(result.segmentCount,1);
  assert.deepEqual(result.vertices.filter((value,index)=>index%3===1), [2.22, -1.78, 8.22, 12.22]);
});

test('bridge deck skips a segment when any corner is outside the DEM', () => {
  const nodes = new Map([[1,{lat:0,lon:0}],[2,{lat:0,lon:10}]]);
  const result = buildMappedBridgeDeckGeometry(
    [{nodes:[1,2],tags:{bridge:'yes'}}], nodes, {
      toLocal:(lat,lon)=>({x:lon,z:lat}), heightAt:()=>null
    }
  );
  assert.equal(result.segmentCount,0);
  assert.deepEqual(result.indices,[]);
});
