import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazTreeShadeAt } from '../src/world/tree-shade.js';

const trees=[{id:'palm-1',x:0,z:0,height:7,crownRadius:1.05,kind:'palm'}];
test('mapped tree shade falls opposite the sun direction',()=>{
 const shade=getAhvazTreeShadeAt({x:-4,z:0},trees,{x:1,y:1,z:0});
 assert.equal(shade.isShaded,true);assert.equal(shade.treeId,'palm-1');
 assert.ok(shade.shadowLength>4);
});
test('points toward the sun and outside the shadow are not shaded',()=>{
 assert.equal(getAhvazTreeShadeAt({x:4,z:0},trees,{x:1,y:1,z:0}).isShaded,false);
 assert.equal(getAhvazTreeShadeAt({x:-4,z:8},trees,{x:1,y:1,z:0}).isShaded,false);
});
test('canopy gives shade near the trunk even with a high sun',()=>{
 assert.equal(getAhvazTreeShadeAt({x:.5,z:.3},trees,{x:.1,y:8,z:.1}).isShaded,true);
});
test('nighttime and invalid points never create directional shade',()=>{
 assert.equal(getAhvazTreeShadeAt({x:-3,z:0},trees,{x:1,y:-.2,z:0}).isShaded,false);
 assert.equal(getAhvazTreeShadeAt({x:NaN,z:0},trees,{x:1,y:1,z:0}).isShaded,false);
});
