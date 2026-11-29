#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AHVAZ_PLACE_CONFIG, projectAhvazPlaceCoordinate, getAhvazPlaceChunk,
  getAhvazPlaceChunkKey, hasAhvazPlaceTags, getAhvazPlaceKind, cleanAhvazPlaceTags
} from '../src/world/ahvaz-place-data.js';

function polygonRings(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}
function polygonCentroid(points) {
  let area2=0,cx=0,cz=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],cross=a.x*b.z-b.x*a.z;
    area2+=cross;cx+=(a.x+b.x)*cross;cz+=(a.z+b.z)*cross;
  }
  if(Math.abs(area2)<1e-6){
    return points.reduce((sum,p)=>({x:sum.x+p.x/points.length,z:sum.z+p.z/points.length}),{x:0,z:0});
  }
  return {x:cx/(3*area2),z:cz/(3*area2)};
}
function getFeatureId(feature) {
  const id=feature?.id??feature?.properties?.['@id']??feature?.properties?.osm_id;
  if(id===undefined||id===null||String(id).trim()==='') throw new Error('OSM place feature is missing a stable ID; export with --add-unique-id=type_id.');
  return String(id);
}
function getChunk(chunks,key) {
  return chunks[key]||(chunks[key]={pois:[]});
}

export function buildAhvazPlaceDataset(features) {
  if(!Array.isArray(features)) throw new TypeError('GeoJSON features must be an array.');
  const chunks=Object.create(null),ids=new Set(),typeCounts=Object.create(null);
  let poiCount=0;
  for(const feature of features){
    const tags=feature?.properties||{};
    if(!hasAhvazPlaceTags(tags)) continue;
    const rings=polygonRings(feature.geometry);
    const candidates=[];
    if(feature.geometry?.type==='Point'){
      candidates.push(projectAhvazPlaceCoordinate(feature.geometry.coordinates));
    } else {
      for(const polygon of rings){
        const outer=polygon?.[0];
        if(!Array.isArray(outer)||outer.length<4) continue;
        const points=outer.map(coord=>projectAhvazPlaceCoordinate(coord));
        if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.z))) continue;
        candidates.push(polygonCentroid(points));
      }
    }
    if(!candidates.length) continue;
    const id=getFeatureId(feature);
    const cleanTags=cleanAhvazPlaceTags(tags),kind=getAhvazPlaceKind(cleanTags);
    for(let index=0;index<candidates.length;index++){
      const point=candidates[index],chunk=getAhvazPlaceChunk(point.x,point.z);
      if(!chunk) continue;
      const uniqueId=candidates.length>1?id+':'+index:id;
      if(ids.has(uniqueId)) continue;
      ids.add(uniqueId);
      getChunk(chunks,getAhvazPlaceChunkKey(chunk.x,chunk.z)).pois.push({
        id:uniqueId,x:Math.round(point.x*10)/10,z:Math.round(point.z*10)/10,
        kind:kind.key,value:kind.value,tags:cleanTags
      });
      poiCount++;
      const typeKey=kind.key+':'+kind.value;
      typeCounts[typeKey]=(typeCounts[typeKey]||0)+1;
    }
  }
  const chunkKeys=Object.keys(chunks);
  return {
    schema:AHVAZ_PLACE_CONFIG.schema,
    source:'Geofabrik Iran extract derived from OpenStreetMap',
    license:'Open Database License (ODbL) 1.0',
    center:AHVAZ_PLACE_CONFIG.center,
    worldSizeMeters:AHVAZ_PLACE_CONFIG.worldSizeMeters,
    chunkSizeMeters:AHVAZ_PLACE_CONFIG.chunkSizeMeters,
    stats:{pois:poiCount,chunks:chunkKeys.length,types:typeCounts},
    chunks
  };
}

async function main() {
  const inputPath=process.argv[2],outputPath=process.argv[3]||'data/ahvaz-places.json';
  if(!inputPath) throw new Error('Usage: node scripts/pack-ahvaz-places.mjs <osmium-export.geojson> [output.json]');
  const source=JSON.parse(await readFile(inputPath,'utf8'));
  if(source?.type!=='FeatureCollection'||!Array.isArray(source.features)) throw new Error('Osmium output is not a GeoJSON FeatureCollection.');
  const output=buildAhvazPlaceDataset(source.features);
  if(output.stats.pois<10||output.stats.chunks<1) throw new Error('Place extract appears incomplete: '+output.stats.pois+' POIs in '+output.stats.chunks+' chunks.');
  await mkdir(dirname(outputPath),{recursive:true});
  await writeFile(outputPath,JSON.stringify(output));
  console.log(JSON.stringify({outputPath,bytes:(await readFile(outputPath)).byteLength,...output.stats},null,2));
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error=>{console.error(error);process.exitCode=1;});
}
