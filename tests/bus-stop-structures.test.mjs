import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazBusStopTransforms, collectAhvazBusStopRecords } from '../src/world/bus-stop-structures.js';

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


test('offline and live OSM transit records merge by mapped feature id',()=>{
 const live=[{id:'node-1',x:10,z:4,tags:{highway:'bus_stop',name:'Live stop'}}];
 const offline=[
  {id:'node-1',x:10,z:4,tags:{public_transport:'platform',name:'Offline duplicate'}},
  {id:'node-2',x:25,z:8,tags:{public_transport:'stop_position'}},
  {id:'area-1',x:40,z:12,tags:{amenity:'bus_station'}},
  {id:'shop-1',x:50,z:15,tags:{shop:'supermarket'}},
  {id:'bad',x:NaN,z:0,tags:{highway:'bus_stop'}}
 ];
 const merged=collectAhvazBusStopRecords(live,offline);
 assert.deepEqual(merged.map(stop=>stop.id),['node-1','node-2','area-1']);
 assert.equal(merged[0].tags.name,'Live stop');
});

test('transit record collector accepts mapped platforms and stations only',()=>{
 const records=collectAhvazBusStopRecords([
  {id:'platform',x:1,z:2,tags:{public_transport:'platform'}},
  {id:'station',x:3,z:4,tags:{public_transport:'station'}},
  {id:'crossing',x:5,z:6,tags:{highway:'crossing'}}
 ]);
 assert.deepEqual(records.map(stop=>stop.id),['platform','station']);
});
