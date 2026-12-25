import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhvazPlaceStreaming } from '../src/world/ahvaz-place-streaming.js';

test('place streaming ignores malformed POI records and invalid coordinates', async t=>{
  const originalFetch=globalThis.fetch;
  const dataset={
    schema:'ahvaz-places-v1',
    chunkSizeMeters:1000,
    worldSizeMeters:20000,
    stats:{pois:6,chunks:2},
    chunks:{
      '0:0':{pois:[
        {id:'valid',x:100,z:0,tags:{amenity:'cafe'}},
        null,
        'not-a-place',
        {id:'missing-x',z:10},
        {id:'infinite-z',x:20,z:Infinity},
        {id:'array-record',x:30,z:30}
      ]},
      '1:0':{pois:{id:'not-an-array',x:1100,z:0}},
      '0:1':null
    }
  };
  dataset.chunks['0:0'].pois[5]=Object.assign([], {id:'array-record',x:30,z:30});
  globalThis.fetch=async()=>({ok:true,json:async()=>dataset});
  t.after(()=>{globalThis.fetch=originalFetch;});

  const streaming=await createAhvazPlaceStreaming({chunkRadiusMeters:200});
  t.after(()=>streaming.destroy());

  assert.deepEqual(streaming.allPois.map(poi=>poi.id),['valid']);
  assert.deepEqual(streaming.update(0,0).map(poi=>poi.id),['valid']);
  assert.equal(streaming.pois[0].distance,100);
});
