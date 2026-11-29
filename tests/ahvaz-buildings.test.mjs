import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AHVAZ_BUILDING_CONFIG,
  getAhvazBuildingChunk,
  getAhvazBuildingHeight,
  getAhvazBuildingChunkKey,
  projectAhvazBuildingCoordinate
} from '../src/world/ahvaz-building-data.js';

test('building dataset covers the same fixed 20km Ahvaz world',()=>{
  assert.equal(AHVAZ_BUILDING_CONFIG.worldSizeMeters,20000);
  assert.equal(AHVAZ_BUILDING_CONFIG.chunkSizeMeters,1000);
  assert.equal(AHVAZ_BUILDING_CONFIG.center.lat,31.31901);
});

test('building coordinates are projected into local metric world units',()=>{
  const center=projectAhvazBuildingCoordinate([48.6842,31.31901]);
  assert.deepEqual(center,{x:0,z:0});
  const east=projectAhvazBuildingCoordinate([48.6852,31.31901]);
  assert.ok(east.x>90&&east.x<100);
});

test('building footprints are assigned to 1km chunks and clipped to world bounds',()=>{
  assert.deepEqual(getAhvazBuildingChunk(120,-80),{x:0,z:-1});
  assert.equal(getAhvazBuildingChunk(10000,0),null);
  assert.deepEqual(getAhvazBuildingChunk(-10000,0),{x:-10,z:0});
  assert.equal(getAhvazBuildingChunkKey(-2,3),'-2:3');
});

test('mapped building height is preferred and marked as measured',()=>{
  assert.deepEqual(getAhvazBuildingHeight({height:'12 m'}),{meters:12,estimated:false});
  assert.deepEqual(getAhvazBuildingHeight({height:'30 ft'}),{meters:30*.3048,estimated:false});
});

test('building levels and fallback categories are explicitly marked as estimates',()=>{
  assert.deepEqual(getAhvazBuildingHeight({'building:levels':'4'}),{meters:12.6,estimated:true});
  assert.deepEqual(getAhvazBuildingHeight({building:'house'}),{meters:3.4,estimated:true});
  assert.deepEqual(getAhvazBuildingHeight({building:'apartments'}),{meters:6.3,estimated:true});
});
