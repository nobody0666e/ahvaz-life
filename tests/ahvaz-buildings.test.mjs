import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AHVAZ_BUILDING_CONFIG,
  AHVAZ_NEIGHBORHOOD_CENTERS,
  getAhvazNeighborhoodAnchor,
  getAhvazBuildingChunk,
  getAhvazBuildingHeight,
  getAhvazBuildingChunkKey,
  projectAhvazBuildingCoordinate,
  findNearestAhvazBuilding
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

test('nearest mapped building lookup filters use and respects the distance limit',()=>{
  const chunks={'0:0':{buildings:[
    {id:'way-home',points:[[10,10],[20,10],[20,20],[10,20],[10,10]],tags:{building:'apartments',name:'ساختمان مسکونی'}},
    {id:'way-shop',points:[[80,80],[90,80],[90,90],[80,90],[80,80]],tags:{building:'retail',shop:'hardware'}}
  ]}};
  const home=findNearestAhvazBuilding(chunks,{x:14,z:14},{use:'residential',maxDistance:30});
  assert.equal(home.id,'way-home');
  assert.equal(home.label,'ساختمان مسکونی');
  assert.equal(findNearestAhvazBuilding(chunks,{x:14,z:14},{use:'commercial',maxDistance:30}),null);
  const shop=findNearestAhvazBuilding(chunks,{x:84,z:84},{use:'commercial',maxDistance:30});
  assert.equal(shop.id,'way-shop');
  assert.equal(findNearestAhvazBuilding(chunks,{x:500,z:500},{maxDistance:20}),null);
});

test('Ahvaz property neighborhood anchors use documented geographic centers',()=>{
  assert.deepEqual(AHVAZ_NEIGHBORHOOD_CENTERS['کیانپارس'],{lat:31.3413,lon:48.6835});
  assert.deepEqual(AHVAZ_NEIGHBORHOOD_CENTERS['گلستان'],{lat:31.2895,lon:48.6431});
  assert.deepEqual(AHVAZ_NEIGHBORHOOD_CENTERS['زیتون کارمندی'],{lat:31.3359,lon:48.7094});
  assert.deepEqual(AHVAZ_NEIGHBORHOOD_CENTERS['امانیه'],{lat:31.3211,lon:48.6663});
  const anchor=getAhvazNeighborhoodAnchor('گلستان');
  assert.equal(anchor.lat,31.2895);
  assert.equal(anchor.lon,48.6431);
  assert.deepEqual({x:anchor.x,z:anchor.z},projectAhvazBuildingCoordinate([48.6431,31.2895]));
  assert.equal(getAhvazNeighborhoodAnchor('محله ناشناخته'),null);
});
