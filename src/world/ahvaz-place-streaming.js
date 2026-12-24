import { AHVAZ_PLACE_CONFIG, getAhvazPlaceChunkKey } from './ahvaz-place-data.js';

export async function createAhvazPlaceStreaming({
  url='./data/ahvaz-places.json', chunkRadiusMeters=1400, onProgress=()=>{}
}={}) {
  const response=await fetch(url,{cache:'force-cache'});
  if(!response.ok) throw new Error('AHVAZ OSM place dataset unavailable: HTTP '+response.status);
  const data=await response.json();
  if(data?.schema!==AHVAZ_PLACE_CONFIG.schema||!data.chunks||!data.stats) throw new Error('AHVAZ OSM place dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_PLACE_CONFIG.chunkSizeMeters;
  const allPois=Object.values(data.chunks).flatMap(chunk=>chunk.pois||[]);
  const stats=Object.freeze({...data.stats,worldSizeMeters:Number(data.worldSizeMeters)||AHVAZ_PLACE_CONFIG.worldSizeMeters,chunkSizeMeters:size});
  let centerKey=null,candidateCenterKey=null,candidateReach=null,candidatePois=[],currentPois=[];
  function update(x,z,radius=chunkRadiusMeters) {
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radius)||radius<0) return currentPois;
    const cx=Math.floor(x/size),cz=Math.floor(z/size),key=getAhvazPlaceChunkKey(cx,cz);
    const reach=Math.ceil(radius/size)+1;
    centerKey=key;
    // Reuse the chunk-neighborhood candidates, but recalculate distances from
    // the current player position so movement inside one chunk cannot return stale POIs.
    if(key!==candidateCenterKey||reach!==candidateReach) {
      const nearby=[];
      for(let dx=-reach;dx<=reach;dx++) for(let dz=-reach;dz<=reach;dz++){
        const chunk=data.chunks[getAhvazPlaceChunkKey(cx+dx,cz+dz)];
        for(const poi of chunk?.pois||[]) nearby.push(poi);
      }
      candidatePois=nearby;
      candidateCenterKey=key;
      candidateReach=reach;
    }
    const nearby=[];
    for(const poi of candidatePois){
      const distance=Math.hypot(poi.x-x,poi.z-z);
      if(distance<=radius) nearby.push({...poi,distance});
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
    destroy(){centerKey=null;candidateCenterKey=null;candidateReach=null;candidatePois=[];currentPois=[];}
  };
}
