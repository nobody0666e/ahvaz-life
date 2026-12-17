import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRooftopWaterTankTransforms } from '../src/world/rooftop-equipment.js';

const house={id:'res-home-1',height:7.2,tags:{building:'house'},points:[[0,0],[12,0],[12,9],[0,9]]};

test('residential flat-roof footprints produce deterministic rooftop tanks',()=>{
  const a=buildRooftopWaterTankTransforms([house]);
  const b=buildRooftopWaterTankTransforms([house]);
  assert.deepEqual(a,b);
  assert.equal(a.length,1);
  assert.equal(a[0].id,'res-home-1');
  assert.equal(a[0].estimated,true);
  assert.ok(a[0].y>house.height);
});

test('pitched roofs, commercial buildings and invalid footprints are skipped',()=>{
  assert.deepEqual(buildRooftopWaterTankTransforms([{...house,tags:{building:'house','roof:shape':'gabled'}}]),[]);
  assert.deepEqual(buildRooftopWaterTankTransforms([{...house,tags:{building:'commercial'}}]),[]);
  assert.deepEqual(buildRooftopWaterTankTransforms([{...house,points:[[0,0],[1,0],[1,1]]}]),[]);
});

test('tank placement respects footprint area, height and total limits',()=>{
  const tall={...house,id:'too-tall',height:80};
  const tiny={...house,id:'tiny',points:[[0,0],[3,0],[3,3],[0,3]]};
  assert.deepEqual(buildRooftopWaterTankTransforms([tall,tiny]),[]);
  const many=Array.from({length:20},(_,i)=>({...house,id:'home-'+i,points:house.points.map(([x,z])=>[x+i*20,z])}));
  assert.ok(buildRooftopWaterTankTransforms(many,{maxTotal:3}).length<=3);
});
