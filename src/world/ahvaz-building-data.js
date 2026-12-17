// Shared rules for the 20km x 20km mapped Ahvaz building dataset.
export const AHVAZ_BUILDING_CONFIG = Object.freeze({
  schema: 'ahvaz-buildings-v1',
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  worldSizeMeters: 20000,
  chunkSizeMeters: 1000
});

export function getAhvazBuildingChunkKey(x,z){return x+':'+z;}

export const AHVAZ_NEIGHBORHOOD_CENTERS = Object.freeze({
  'کیانپارس': Object.freeze({ lat: 31.3413, lon: 48.6835 }),
  'گلستان': Object.freeze({ lat: 31.2895, lon: 48.6431 }),
  'زیتون کارمندی': Object.freeze({ lat: 31.3359, lon: 48.7094 }),
  'امانیه': Object.freeze({ lat: 31.3211, lon: 48.6663 })
});

export function getAhvazNeighborhoodAnchor(district) {
  const center = AHVAZ_NEIGHBORHOOD_CENTERS[district];
  if (!center) return null;
  return { ...center, ...projectAhvazBuildingCoordinate([center.lon, center.lat]) };
}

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

export function findNearestAhvazBuilding(chunks, point, options = {}) {
  if (!chunks || !point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  const maxDistance = Number.isFinite(options.maxDistance) ? Math.max(0, options.maxDistance) : 180;
  const use = options.use || 'any';
  let best = null, bestDistance = maxDistance;
  for (const [chunkKey, chunk] of Object.entries(chunks)) {
    for (const building of chunk?.buildings || []) {
      const tags = building?.tags || {};
      const kind = String(tags.building || tags['building:part'] || '').toLowerCase();
      if (use === 'residential' && (!['yes','house','detached','semidetached_house','terrace','apartments','residential','dormitory','bungalow','houseboat'].includes(kind) || tags.shop || tags.amenity || tags.office)) continue;
      if (use === 'commercial' && !tags.shop && !tags.amenity && !['retail','commercial','supermarket','kiosk'].includes(kind)) continue;
      if (use === 'office' && !tags.office && !['office','commercial'].includes(kind)) continue;
      const points = building.points;
      if (!Array.isArray(points) || points.length < 4) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const pair of points) {
        if (!Array.isArray(pair) || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue;
        minX = Math.min(minX, pair[0]); maxX = Math.max(maxX, pair[0]);
        minZ = Math.min(minZ, pair[1]); maxZ = Math.max(maxZ, pair[1]);
      }
      if (!Number.isFinite(minX) || !Number.isFinite(minZ)) continue;
      const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
      const distance = Math.hypot(x - point.x, z - point.z);
      if (distance > bestDistance) continue;
      bestDistance = distance;
      best = { id: String(building.id), x, z, distance, chunk: chunkKey, tags: { ...tags },
        label: String(tags.name || tags['addr:street'] || tags['addr:housenumber'] || 'ساختمان ثبت‌شده در نقشه') };
    }
  }
  return best;
}

export function getAhvazBuildingChunk(x,z,options={}){
  const size=options.chunkSizeMeters??AHVAZ_BUILDING_CONFIG.chunkSizeMeters;
  const world=options.worldSizeMeters??AHVAZ_BUILDING_CONFIG.worldSizeMeters;
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(size)||size<=0)return null;
  const half=world/2;
  if(x< -half||x>=half||z< -half||z>=half)return null;
  return {x:Math.floor(x/size),z:Math.floor(z/size)};
}
