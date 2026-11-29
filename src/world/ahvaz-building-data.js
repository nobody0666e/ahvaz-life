// Shared rules for the 20km x 20km mapped Ahvaz building dataset.
export const AHVAZ_BUILDING_CONFIG = Object.freeze({
  schema: 'ahvaz-buildings-v1',
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  worldSizeMeters: 20000,
  chunkSizeMeters: 1000
});

export function getAhvazBuildingChunkKey(x,z){return x+':'+z;}

export function projectAhvazBuildingCoordinate(coord,center=AHVAZ_BUILDING_CONFIG.center){
  const metersPerLat=111320;
  const metersPerLon=metersPerLat*Math.cos(center.lat*Math.PI/180);
  return {x:(coord[0]-center.lon)*metersPerLon,z:(coord[1]-center.lat)*metersPerLat};
}

export function getAhvazBuildingHeight(tags={}){
  const raw=String(tags.height||'').trim().toLowerCase();
  const parsed=Number.parseFloat(raw.replace(',','.'));
  if(Number.isFinite(parsed)&&parsed>=2&&parsed<=250){
    return {meters:/ft|feet|foot|['′]/.test(raw)?parsed*.3048:parsed,estimated:false};
  }
  const levels=Number.parseFloat(String(tags['building:levels']||tags.levels||'').replace(',','.'));
  if(Number.isFinite(levels)&&levels>=1&&levels<=80)return {meters:Math.max(3,levels*3.15),estimated:true};
  const kind=String(tags.building||'').toLowerCase();
  if(['garage','garages','shed','hut','service'].includes(kind))return {meters:3.1,estimated:true};
  if(['apartments','residential','commercial','retail','office','industrial','hotel','school','hospital'].includes(kind))return {meters:6.3,estimated:true};
  return {meters:3.4,estimated:true};
}

export function getAhvazBuildingChunk(x,z,options={}){
  const size=options.chunkSizeMeters??AHVAZ_BUILDING_CONFIG.chunkSizeMeters;
  const world=options.worldSizeMeters??AHVAZ_BUILDING_CONFIG.worldSizeMeters;
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(size)||size<=0)return null;
  const half=world/2;
  if(x< -half||x>=half||z< -half||z>=half)return null;
  return {x:Math.floor(x/size),z:Math.floor(z/size)};
}
