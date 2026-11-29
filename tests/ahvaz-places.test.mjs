import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AHVAZ_PLACE_CONFIG, projectAhvazPlaceCoordinate, getAhvazPlaceChunk,
  getAhvazPlaceChunkKey, hasAhvazPlaceTags, cleanAhvazPlaceTags
} from '../src/world/ahvaz-place-data.js';
import { buildAhvazPlaceDataset } from '../scripts/pack-ahvaz-places.mjs';

test('place dataset shares the fixed 20km Ahvaz world and 1km chunks',()=>{
  assert.equal(AHVAZ_PLACE_CONFIG.worldSizeMeters,20000);
  assert.equal(AHVAZ_PLACE_CONFIG.chunkSizeMeters,1000);
  assert.equal(getAhvazPlaceChunk(0,0).x,0);
  assert.equal(getAhvazPlaceChunk(0,0).z,0);
  assert.equal(getAhvazPlaceChunk(10000,0),null);
  assert.equal(getAhvazPlaceChunkKey(-1,2),'-1:2');
});

test('OSM coordinates project to the game origin and local meter coordinates',()=>{
  assert.deepEqual(projectAhvazPlaceCoordinate([48.6842,31.31901]),{x:0,z:0});
  const p=projectAhvazPlaceCoordinate([48.6842,31.31901+100/111320]);
  assert.ok(Math.abs(p.z-100)<.01);
});

test('business and public-service tags are recognized and retained safely',()=>{
  assert.equal(hasAhvazPlaceTags({amenity:'cafe'}),true);
  assert.equal(hasAhvazPlaceTags({building:'yes'}),false);
  assert.deepEqual(cleanAhvazPlaceTags({amenity:'cafe',name:'Cafe Ahvaz',secret:'x'}),{amenity:'cafe',name:'Cafe Ahvaz'});
});

test('packer creates stable chunked point and polygon POIs and excludes out-of-world points',()=>{
  const features=[
    {type:'Feature',id:'n100',properties:{amenity:'cafe',name:'Cafe'},geometry:{type:'Point',coordinates:[48.6842,31.31901]}},
    {type:'Feature',id:'a200',properties:{shop:'supermarket',name:'Market'},geometry:{type:'Polygon',coordinates:[[[48.6840,31.3189],[48.6844,31.3189],[48.6844,31.3191],[48.6840,31.3191],[48.6840,31.3189]]]}},
    {type:'Feature',id:'n300',properties:{amenity:'school'},geometry:{type:'Point',coordinates:[49.1,31.8]}},
    {type:'Feature',id:'n400',properties:{building:'yes'},geometry:{type:'Point',coordinates:[48.6842,31.31901]}}
  ];
  const output=buildAhvazPlaceDataset(features);
  assert.equal(output.stats.pois,2);
  assert.equal(output.stats.chunks,1);
  assert.equal(output.chunks['0:0'].pois.length,2);
  assert.ok(output.chunks['0:0'].pois.some(p=>p.tags.amenity==='cafe'));
  assert.ok(output.chunks['0:0'].pois.some(p=>p.tags.shop==='supermarket'));
});

test('a qualifying OSM POI without a stable feature ID is rejected',()=>{
  assert.throws(()=>buildAhvazPlaceDataset([
    {type:'Feature',properties:{amenity:'bank'},geometry:{type:'Point',coordinates:[48.6842,31.31901]}}
  ]),/stable ID/);
});
