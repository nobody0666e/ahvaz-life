import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazMappedTreeTransforms } from '../src/world/mapped-tree-vegetation.js';

test('mapped OSM trees preserve location and infer a bounded broadleaf size',()=>{
 const trees=buildAhvazMappedTreeTransforms([{id:1,x:12,z:24,tags:{natural:'tree'}}]);
 assert.equal(trees.length,1);
 assert.equal(trees[0].x,12);assert.equal(trees[0].z,24);
 assert.equal(trees[0].kind,'broadleaf');
 assert.equal(trees[0].height,5.2);
});
test('palm species and tagged heights are respected',()=>{
 const [tree]=buildAhvazMappedTreeTransforms([{id:2,x:0,z:0,tags:{species:'Phoenix dactylifera',height:'7.5'}}]);
 assert.equal(tree.kind,'palm');assert.equal(tree.height,7.5);
});
test('tree placement avoids building footprints and samples terrain',()=>{
 const buildings=[{points:[{x:10,z:10},{x:20,z:10},{x:20,z:20},{x:10,z:20}]}];
 const trees=buildAhvazMappedTreeTransforms([
  {id:1,x:15,z:15,tags:{}},{id:2,x:30,z:30,tags:{}},{id:3,x:40,z:40,tags:{}}
 ],buildings,{heightAt:p=>p.x+p.z});
 assert.equal(trees.length,2);
 assert.ok(trees.every(tree=>tree.baseY===tree.x+tree.z));
});
test('invalid dimensions, points and excessive counts are bounded',()=>{
 const trees=buildAhvazMappedTreeTransforms([
  {id:1,x:1,z:1,tags:{height:'900m'}},{id:2,x:NaN,z:0,tags:{}},
  {id:3,x:3,z:3,tags:{}},{id:4,x:4,z:4,tags:{}}
 ],[],{maxTotal:2});
 assert.equal(trees.length,2);assert.equal(trees[0].height,5.2);
});
