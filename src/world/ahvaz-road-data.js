// Shared geometry rules for the 20km x 20km AHVAZ LIFE road dataset.
export const AHVAZ_ROAD_DATA_CONFIG = Object.freeze({
  schema: 'ahvaz-roads-v1',
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  worldSizeMeters: 20000,
  chunkSizeMeters: 1000
});
const DEFAULT_WIDTHS = Object.freeze({
  motorway:14,motorway_link:8,trunk:12,trunk_link:8,primary:10,primary_link:7,
  secondary:8,secondary_link:6,tertiary:6,tertiary_link:5,residential:4.5,
  unclassified:4,living_street:4,service:3.2,pedestrian:3,track:2.8,
  cycleway:1.8,footway:1.5,path:1.5,steps:1.2,road:4
});
export function inferAhvazRoadWidth(tags = {}) {
  const raw = String(tags.width || tags.est_width || '').trim().toLowerCase();
  const numeric = Number.parseFloat(raw.replace(',', '.'));
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 45) {
    return /ft|feet|foot|['′]/.test(raw) ? numeric * 0.3048 : numeric;
  }
  const lanes = Number.parseInt(String(tags.lanes || ''), 10);
  if (Number.isFinite(lanes) && lanes >= 1 && lanes <= 12) return Math.max(3, lanes * 3.15);
  return DEFAULT_WIDTHS[String(tags.highway || 'road').toLowerCase()] || 3.5;
}
export function classifyAhvazRoad(highway) {
  const kind = String(highway || 'road').toLowerCase();
  if (['motorway','motorway_link','trunk','trunk_link','primary','primary_link'].includes(kind)) return 'arterial';
  if (['secondary','secondary_link','tertiary','tertiary_link'].includes(kind)) return 'collector';
  if (['footway','path','steps','pedestrian','cycleway'].includes(kind)) return 'path';
  if (['service','track','bridleway'].includes(kind)) return 'service';
  return 'local';
}
export function getAhvazRoadChunkKey(chunkX, chunkZ) { return chunkX + ':' + chunkZ; }
export function clipRoadSegmentToWorld(a, b, worldSizeMeters = AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters) {
  if (![a?.x,a?.z,b?.x,b?.z,worldSizeMeters].every(Number.isFinite) || worldSizeMeters <= 0) return null;
  const half=worldSizeMeters/2, dx=b.x-a.x, dz=b.z-a.z;
  let t0=0,t1=1;
  const constraints=[[-dx,a.x+half],[dx,half-a.x],[-dz,a.z+half],[dz,half-a.z]];
  for (const [p,q] of constraints) {
    if (Math.abs(p)<1e-10) { if(q<0)return null; continue; }
    const ratio=q/p;
    if(p<0)t0=Math.max(t0,ratio); else t1=Math.min(t1,ratio);
    if(t0>t1)return null;
  }
  return {a:{x:a.x+dx*t0,z:a.z+dz*t0},b:{x:a.x+dx*t1,z:a.z+dz*t1}};
}
export function splitRoadSegmentToChunks(a, b, options = {}) {
  const worldSize=options.worldSizeMeters ?? AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters;
  const chunkSize=options.chunkSizeMeters ?? AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters;
  if(!Number.isFinite(chunkSize)||chunkSize<=0)throw new RangeError('Road chunk size must be positive.');
  const clipped=clipRoadSegmentToWorld(a,b,worldSize);
  if(!clipped)return [];
  const start=clipped.a,end=clipped.b,dx=end.x-start.x,dz=end.z-start.z;
  if(Math.hypot(dx,dz)<.05)return [];
  const parameters=[0,1],half=worldSize/2;
  const minIndex=-Math.ceil(half/chunkSize),maxIndex=Math.ceil(half/chunkSize)-1;
  const minX=Math.min(start.x,end.x),maxX=Math.max(start.x,end.x);
  const minZ=Math.min(start.z,end.z),maxZ=Math.max(start.z,end.z);
  if(Math.abs(dx)>1e-10)for(let i=minIndex;i<=maxIndex+1;i++){
    const boundary=i*chunkSize;if(boundary<=minX+1e-8||boundary>=maxX-1e-8)continue;
    const t=(boundary-start.x)/dx;if(t>1e-8&&t<1-1e-8)parameters.push(t);
  }
  if(Math.abs(dz)>1e-10)for(let i=minIndex;i<=maxIndex+1;i++){
    const boundary=i*chunkSize;if(boundary<=minZ+1e-8||boundary>=maxZ-1e-8)continue;
    const t=(boundary-start.z)/dz;if(t>1e-8&&t<1-1e-8)parameters.push(t);
  }
  parameters.sort((a,b)=>a-b);
  const unique=parameters.filter((value,index)=>index===0||value-parameters[index-1]>1e-8);
  const pieces=[];
  for(let i=0;i<unique.length-1;i++){
    const t0=unique[i],t1=unique[i+1];
    const p0={x:start.x+dx*t0,z:start.z+dz*t0},p1={x:start.x+dx*t1,z:start.z+dz*t1};
    const mid={x:(p0.x+p1.x)/2,z:(p0.z+p1.z)/2};
    const chunkX=Math.floor(mid.x/chunkSize),chunkZ=Math.floor(mid.z/chunkSize);
    if(chunkX<minIndex||chunkX>maxIndex||chunkZ<minIndex||chunkZ>maxIndex)continue;
    pieces.push({chunkX,chunkZ,a:p0,b:p1});
  }
  return pieces;
}
