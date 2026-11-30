import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazParkPalmTransforms } from '../src/world/park-vegetation.js';

const park={id:'park-1',points:[{x:0,z:0},{x:100,z:0},{x:100,z:100},{x:0,z:100}]};
test('palm transforms are generated only inside mapped park polygons',()=>{
 const trees=buildAhvazParkPalmTransforms([park],[],{spacing:12});
 assert.ok(trees.length>0);
 assert.ok(trees.every(t=>t.x>0&&t.x<100&&t.z>0&&t.z<100));
});
test('building footprints block tree placements',()=>{
 const building=[{points:[{x:20,z:20},{x:80,z:20},{x:80,z:80},{x:20,z:80}]}];
 const trees=buildAhvazParkPalmTransforms([park],building,{spacing:10,buildingClearance:2});
 assert.ok(trees.length>0);
 assert.ok(trees.every(t=>!(t.x>20&&t.x<80&&t.z>20&&t.z<80)));
});
test('park placement is deterministic and bounded',()=>{
 const first=buildAhvazParkPalmTransforms([park],[],{spacing:8,maxTotal:17});
 assert.deepEqual(first,buildAhvazParkPalmTransforms([park],[],{spacing:8,maxTotal:17}));
 assert.ok(first.length<=17);
});
test('invalid, undersized and missing parks are ignored',()=>{
 assert.deepEqual(buildAhvazParkPalmTransforms([{points:[]}]),[]);
 assert.deepEqual(buildAhvazParkPalmTransforms([{id:'tiny',points:[{x:0,z:0},{x:2,z:0},{x:2,z:2}]}]),[]);
});


test('palm transforms use sampled terrain base elevations and skip unsampled points',()=>{
 const heightAt=point=>point.x+point.z;
 const trees=buildAhvazParkPalmTransforms([park],[],{spacing:12,heightAt});
 assert.ok(trees.length>0);
 assert.ok(trees.every(tree=>tree.baseY===tree.x+tree.z));
 const partial=buildAhvazParkPalmTransforms([park],[],{
  spacing:12,heightAt:point=>point.x<50?point.x+point.z:null
 });
 assert.ok(partial.length>0);
 assert.ok(partial.every(tree=>tree.x<50&&Number.isFinite(tree.baseY)));
});
