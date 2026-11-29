#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  AHVAZ_ROAD_DATA_CONFIG,
  inferAhvazRoadWidth,
  splitRoadSegmentToChunks,
  getAhvazRoadChunkKey
} from '../src/world/ahvaz-road-data.js';

const inputPath=process.argv[2];
const outputPath=process.argv[3]||'data/ahvaz-roads.json';
if(!inputPath){
  console.error('Usage: node scripts/pack-ahvaz-roads.mjs <osmium-export.geojson> [output.json]');
  process.exit(2);
}
const source=JSON.parse(await readFile(inputPath,'utf8'));
if(source?.type!=='FeatureCollection'||!Array.isArray(source.features))throw new Error('Osmium output is not a GeoJSON FeatureCollection.');

const config=AHVAZ_ROAD_DATA_CONFIG;
const metersPerLat=111320;
const metersPerLon=metersPerLat*Math.cos(config.center.lat*Math.PI/180);
const project=coord=>({x:(coord[0]-config.center.lon)*metersPerLon,z:(coord[1]-config.center.lat)*metersPerLat});
const round=value=>Math.round(value*10)/10;
const chunks=Object.create(null);
const wayIndexes=new Map();
const wayIds=new Set();
const roadTypeCounts=Object.create(null);
let segmentCount=0;

function lineStrings(geometry,tags){
  if(!geometry)return [];
  if(geometry.type==='LineString')return [geometry.coordinates];
  if(geometry.type==='MultiLineString')return geometry.coordinates;
  if(geometry.type==='Polygon'&&tags.area!=='yes')return geometry.coordinates;
  if(geometry.type==='MultiPolygon'&&tags.area!=='yes')return geometry.coordinates.flat();
  return [];
}
export function getAhvazOsmFeatureId(feature){
  const raw=feature?.id??feature?.properties?.['@id']??feature?.properties?.osm_id;
  if(raw===undefined||raw===null||String(raw).trim()==='')throw new Error('OSM export feature is missing its stable unique ID; export with --add-unique-id=type_id.');
  return String(raw);
}
function featureId(feature){return getAhvazOsmFeatureId(feature);}
function cleanWay(id,tags){
  const way={id,highway:String(tags.highway),width:Math.round(inferAhvazRoadWidth(tags)*100)/100};
  const fields=['name','ref','oneway','lanes','maxspeed','surface','access','motor_vehicle','service','junction','lit','sidewalk','smoothness','construction'];
  for(const key of fields){
    const value=tags[key];
    if(value!==undefined&&value!==null&&String(value).length<=100)way[key]=String(value);
  }
  const layer=Number.parseInt(String(tags.layer||'0'),10);
  if(Number.isFinite(layer))way.layer=Math.max(-5,Math.min(10,layer));
  for(const key of ['bridge','tunnel','covered']){
    if(tags[key]&&!['no','false','0'].includes(String(tags[key]).toLowerCase()))way[key]=String(tags[key]);
  }
  return way;
}
function getChunk(key){
  if(!chunks[key]){chunks[key]={ways:[],segments:[]};wayIndexes.set(key,new Map());}
  return chunks[key];
}

for(const feature of source.features){
  const tags=feature?.properties||{};
  const highway=String(tags.highway||'');
  if(!highway||['proposed','abandoned','razed','disused'].includes(highway))continue;
  const id=featureId(feature);
  const way=cleanWay(id,tags);
  let hasSegments=false;
  for(const line of lineStrings(feature.geometry,tags)){
    if(!Array.isArray(line)||line.length<2)continue;
    for(let i=0;i<line.length-1;i++){
      const a=project(line[i]),b=project(line[i+1]);
      if(Math.hypot(b.x-a.x,b.z-a.z)<.05)continue;
      const pieces=splitRoadSegmentToChunks(a,b,{
        worldSizeMeters:config.worldSizeMeters,
        chunkSizeMeters:config.chunkSizeMeters
      });
      for(const piece of pieces){
        const key=getAhvazRoadChunkKey(piece.chunkX,piece.chunkZ);
        const chunk=getChunk(key),indexes=wayIndexes.get(key);
        let wayIndex=indexes.get(id);
        if(wayIndex===undefined){
          wayIndex=chunk.ways.length;
          indexes.set(id,wayIndex);
          chunk.ways.push(way);
        }
        chunk.segments.push([wayIndex,round(piece.a.x),round(piece.a.z),round(piece.b.x),round(piece.b.z)]);
        segmentCount++;
        hasSegments=true;
      }
    }
  }
  if(hasSegments){
    wayIds.add(id);
    roadTypeCounts[highway]=(roadTypeCounts[highway]||0)+1;
  }
}
const chunkCount=Object.keys(chunks).length;
if(wayIds.size<20||segmentCount<50||chunkCount<1){
  throw new Error('Road extract appears incomplete: '+wayIds.size+' ways, '+segmentCount+' segments, '+chunkCount+' chunks.');
}
const output={
  schema:config.schema,
  source:'Geofabrik Iran extract derived from OpenStreetMap',
  license:'Open Database License (ODbL) 1.0',
  center:config.center,
  worldSizeMeters:config.worldSizeMeters,
  chunkSizeMeters:config.chunkSizeMeters,
  stats:{ways:wayIds.size,segments:segmentCount,chunks:chunkCount,roadTypes:roadTypeCounts},
  chunks
};
await mkdir(dirname(outputPath),{recursive:true});
await writeFile(outputPath,JSON.stringify(output));
const bytes=(await readFile(outputPath)).byteLength;
console.log(JSON.stringify({outputPath,bytes,...output.stats},null,2));
