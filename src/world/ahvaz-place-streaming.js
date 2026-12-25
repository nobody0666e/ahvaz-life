import { AHVAZ_PLACE_CONFIG, getAhvazPlaceChunkKey } from './ahvaz-place-data.js';

function isValidPoi(poi) {
  return poi !== null && typeof poi === 'object' && !Array.isArray(poi)
    && Number.isFinite(poi.x) && Number.isFinite(poi.z);
}

export async function createAhvazPlaceStreaming({
  url='./data/ahvaz-places.json', chunkRadiusMeters=1400, onProgress=()=>{}
}={}) {
  const response=await fetch(url,{cache:'force-cache'});
  if(!response.ok) throw new Error('AHVAZ OSM place dataset unavailable: HTTP '+response.status);
  const data=await response.json();
  if(data?.schema!==AHVAZ_PLACE_CONFIG.schema||!data.chunks||!data.stats) throw new Error('AHVAZ OSM place dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_PLACE_CONFIG.chunkSizeMeters;
  const poisByChunk=Object.fromEntries(Object.entries(data.chunks).map(([key,chunk])=>[
    key,Array.isArray(chunk?.pois)?chunk.pois.filter(isValidPoi):[]
  ]));
  const allPois=Object.values(poisByChunk).flat();
  const stats=Object.freeze({...data.stats,worldSizeMeters:Number(data.worldSizeMeters)||AHVAZ_PLACE_CONFIG.worldSizeMeters,chunkSizeMeters:size});
  let centerKey=null,lastRadius=null,currentPois=[];
  function update(x,z,radius=chunkRadiusMeters) {
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radius)||radius<0) return currentPois;
    const cx=Math.floor(x/size),cz=Math.floor(z/size),key=getAhvazPlaceChunkKey(cx,cz);
    if(key===centerKey&&radius===lastRadius) return currentPois;
    centerKey=key;lastRadius=radius;
    const reach=Math.ceil(radius/size)+1,nearby=[];
    for(let dx=-reach;dx<=reach;dx++) for(let dz=-reach;dz<=reach;dz++){
      const chunkKey=getAhvazPlaceChunkKey(cx+dx,cz+dz);
      for(const poi of poisByChunk[chunkKey]||[]){
        const distance=Math.hypot(poi.x-x,poi.z-z);
        if(distance<=radius) nearby.push({...poi,distance});
      }
    }
    nearby.sort((a,b)=>a.distance-b.distance);
    currentPois=nearby;
    onProgress({status:'ready',centerChunk:key,nearbyPois:currentPois.length});
    return currentPois;
  }
  onProgress({status:'loaded',...stats});
  return {
    stats,allPois,update,
    get pois(){return currentPois;},
    get centerChunk(){return centerKey;},
    destroy(){centerKey=null;currentPois=[];}
  };
}
