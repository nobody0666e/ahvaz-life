import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazBusStopTransforms, getAhvazBusStopPoints } from '../src/world/bus-stop-structures.js';

const roads=[{a:{x:-100,z:0},b:{x:100,z:0}}];
test('mapped bus stops snap their shelter orientation to the nearest road',()=>{
 const stops=[{id:1,x:10,z:4}];
 const result=buildAhvazBusStopTransforms(stops,roads);
 assert.equal(result.length,1);
 assert.ok(Math.abs(result[0].yaw)<1e-9);
});
test('duplicate, malformed and distant stop points are filtered',()=>{
 const result=buildAhvazBusStopTransforms([{x:10,z:4},{x:10.1,z:4.1},{x:10,z:NaN},{x:300,z:300}],roads);
 assert.equal(result.length,1);
});
test('bus stop generation is deterministic and bounded',()=>{
 const stops=Array.from({length:40},(_,i)=>({id:i,x:i*5,z:3}));
 const first=buildAhvazBusStopTransforms(stops,roads,{maxTotal:7});
 assert.deepEqual(first,buildAhvazBusStopTransforms(stops,roads,{maxTotal:7}));
 assert.equal(first.length,7);
});
test('invalid roads retain a safe default orientation',()=>{
 const result=buildAhvazBusStopTransforms([{x:1,z:2}],[]);
 assert.deepEqual(result,[{id:'0',x:1,z:2,yaw:0}]);
});


test('offline transit shelters use mapped passenger platforms, not stop-position graph nodes',()=>{
 const pois=[
  {id:'platform-1',x:10,z:4,tags:{public_transport:'platform'}},
  {id:'stop-position',x:11,z:4,tags:{public_transport:'stop_position'}},
  {id:'bus-stop',x:20,z:4,tags:{highway:'bus_stop'}},
  {id:'shop',x:30,z:4,tags:{shop:'bakery'}},
  {id:'invalid',x:NaN,z:4,tags:{public_transport:'platform'}}
 ];
 assert.deepEqual(getAhvazBusStopPoints(pois),[
  {id:'platform-1',x:10,z:4},
  {id:'bus-stop',x:20,z:4}
 ]);
});

test('road-snapped shelter mode skips stops with no nearby road segment',()=>{
 const stops=[{id:'far-stop',x:800,z:800}];
 assert.deepEqual(buildAhvazBusStopTransforms(stops,[],{requireRoadSnap:true}),[]);
});
