import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhvazPlaceStreaming } from '../src/world/ahvaz-place-streaming.js';

test('place streaming refreshes nearby POIs when the player moves within the same chunk', async t=>{
  const originalFetch=globalThis.fetch;
  const dataset={
    schema:'ahvaz-places-v1',
    chunkSizeMeters:1000,
    worldSizeMeters:20000,
    stats:{pois:2,chunks:1},
    chunks:{
      '0:0':{pois:[
        {id:'near-start',x:100,z:0,tags:{amenity:'cafe'}},
        {id:'near-end',x:400,z:0,tags:{shop:'supermarket'}}
      ]}
    }
  };
  globalThis.fetch=async()=>({ok:true,json:async()=>dataset});
  t.after(()=>{globalThis.fetch=originalFetch;});
  const streaming=await createAhvazPlaceStreaming({chunkRadiusMeters:150});
  t.after(()=>streaming.destroy());

  const first=streaming.update(0,0);
  assert.deepEqual(first.map(p=>p.id),['near-start']);
  assert.equal(streaming.centerChunk,'0:0');

  const second=streaming.update(300,0);
  assert.deepEqual(second.map(p=>p.id),['near-end']);
  assert.equal(second[0].distance,100);
});
