#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {AHVAZ_BUILDING_CONFIG,getAhvazBuildingChunkKey,getAhvazBuildingChunk,getAhvazBuildingHeight,projectAhvazBuildingCoordinate} from '../src/world/ahvaz-building-data.js';

const inputPath=process.argv[2],outputPath=process.argv[3]||'data/ahvaz-buildings.json';
if(!inputPath){console.error('Usage: node scripts/pack-ahvaz-buildings.mjs <buildings.geojson> [output.json]');process.exit(2);}
const source=JSON.parse(await readFile(inputPath,'utf8'));
if(source?.type!=='FeatureCollection'||!Array.isArray(source.features))throw new Error('Osmium output is not a GeoJSON FeatureCollection.');
const config=AHVAZ_BUILDING_CONFIG,chunks=Object.create(null),ids=new Set();
const project=coord=>projectAhvazBuildingCoordinate(coord),round=n=>Math.round(n*10)/10;
function polygonRings(geometry){
  if(!geometry)return [];
  if(geometry.type==='Polygon')return [geometry.coordinates];
  if(geometry.type==='MultiPolygon')return geometry.coordinates;
  return [];
}
export function getAhvazOsmFeatureId(feature){
  const raw=feature?.id??feature?.properties?.['@id']??feature?.properties?.osm_id;
  if(raw===undefined||raw===null||String(raw).trim()==='')throw new Error('OSM export feature is missing its stable unique ID; export with --add-unique-id=type_id.');
  return String(raw);
}
function featureId(feature){return getAhvazOsmFeatureId(feature);}
function getChunk(key){return chunks[key]||(chunks[key]={buildings:[]});}
let vertices=0,footprints=0,estimatedHeights=0;
for(const feature of source.features){
  const tags=feature?.properties||{};
  if(!tags.building&&!tags['building:part'])continue;
  const id=featureId(feature);if(ids.has(id))continue;
  const ringsByPolygon=polygonRings(feature.geometry);
  if(!ringsByPolygon.length)continue;
  const polygons=[];
  for(const rings of ringsByPolygon){
    const outer=rings?.[0];
    if(!Array.isArray(outer)||outer.length<4)continue;
    const points=outer.map(project);
    if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.z)))continue;
    const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
    const minZ=Math.min(...points.map(p=>p.z)),maxZ=Math.max(...points.map(p=>p.z));
    const center={x:(minX+maxX)/2,z:(minZ+maxZ)/2};
    const chunk=getAhvazBuildingChunk(center.x,center.z);
    if(!chunk)continue;
    polygons.push({chunk,points:points.map(p=>[round(p.x),round(p.z)])});
  }
  if(!polygons.length)continue;
  const height=getAhvazBuildingHeight(tags);
  const cleanTags={};
  for(const key of ['building','building:part','name','addr:street','addr:housenumber','building:levels','height','roof:shape','material','shop','amenity','office','craft']){
    const value=tags[key];if(value!==undefined&&value!==null&&String(value).length<=120)cleanTags[key]=String(value);
  }
  for(const polygon of polygons){
    const key=getAhvazBuildingChunkKey(polygon.chunk.x,polygon.chunk.z);
    getChunk(key).buildings.push({id,points:polygon.points,height:round(height.meters),heightEstimated:height.estimated,tags:cleanTags});
    vertices+=polygon.points.length;
  }
  ids.add(id);footprints++;if(height.estimated)estimatedHeights++;
}
const chunkCount=Object.keys(chunks).length;
if(footprints<20||vertices<100||chunkCount<1)throw new Error('Building extract appears incomplete: '+footprints+' footprints, '+vertices+' vertices, '+chunkCount+' chunks.');
const output={schema:config.schema,source:'Geofabrik Iran extract derived from OpenStreetMap',license:'Open Database License (ODbL) 1.0',center:config.center,worldSizeMeters:config.worldSizeMeters,chunkSizeMeters:config.chunkSizeMeters,stats:{footprints,vertices,chunks:chunkCount,estimatedHeights},chunks};
await mkdir(dirname(outputPath),{recursive:true});await writeFile(outputPath,JSON.stringify(output));
console.log(JSON.stringify({outputPath,bytes:(await readFile(outputPath)).byteLength,...output.stats},null,2));
