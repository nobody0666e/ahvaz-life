import {AHVAZ_BUILDING_CONFIG,getAhvazBuildingChunkKey} from './ahvaz-building-data.js';

function makeBuildingMesh(THREE,building,material){
  const points=building.points||[];if(points.length<4)return null;
  const shape=new THREE.Shape();shape.moveTo(points[0][0],-points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],-points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:Math.max(2.5,Number(building.height)||3.4),bevelEnabled:false,curveSegments:1});
  geometry.rotateX(-Math.PI/2);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);mesh.name='AHVAZ_OSM_BUILDING_'+building.id;
  mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData={osmId:building.id,heightEstimated:!!building.heightEstimated,tags:building.tags||{}};
  return mesh;
}

export async function createAhvazBuildingStreaming({THREE,scene,url='./data/ahvaz-buildings.json',visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be non-negative.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});
  if(!response.ok)throw new Error('AHVAZ OSM building dataset unavailable: HTTP '+response.status);
  const data=await response.json();
  if(data?.schema!==AHVAZ_BUILDING_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM building dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_BUILDING_CONFIG.chunkSizeMeters;
  const half=Number(data.worldSizeMeters||AHVAZ_BUILDING_CONFIG.worldSizeMeters)/2;
  const material=new THREE.MeshStandardMaterial({color:0xc8bba6,roughness:.88,metalness:.02});
  const cache=new Map();let centerKey=null;
  const stats=Object.freeze({...data.stats,worldSizeMeters:half*2,chunkSizeMeters:size});
  let activeFootprints=[];
  function update(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const cx=Math.floor(Math.max(-half,Math.min(half-.001,x))/size),cz=Math.floor(Math.max(-half,Math.min(half-.001,z))/size);
    const next=getAhvazBuildingChunkKey(cx,cz);if(next===centerKey)return false;centerKey=next;
    const wanted=new Set(),nextFootprints=[];
    for(let dx=-visibleRadiusChunks;dx<=visibleRadiusChunks;dx++)for(let dz=-visibleRadiusChunks;dz<=visibleRadiusChunks;dz++){
      const bx=cx+dx,bz=cz+dz,key=getAhvazBuildingChunkKey(bx,bz);wanted.add(key);
      const chunk=data.chunks[key];if(!chunk)continue;
      for(const building of chunk.buildings||[]){
        if(Array.isArray(building.points)&&building.points.length>=4){
          nextFootprints.push({id:String(building.id),points:building.points.map(point=>({x:Number(point[0]),z:Number(point[1])}))});
        }
      }
      let group=cache.get(key);
      if(!group){
        group=new THREE.Group();group.name='AHVAZ_BUILDING_CHUNK_'+key;
        for(const building of chunk.buildings||[]){const mesh=makeBuildingMesh(THREE,building,material);if(mesh)group.add(mesh);}
        scene.add(group);cache.set(key,group);
      }
      group.visible=true;
    }
    for(const [key,group] of cache){
      if(wanted.has(key))continue;group.visible=false;
      const [x0,z0]=key.split(':').map(Number);
      if(Math.abs(x0-cx)>cacheRadiusChunks||Math.abs(z0-cz)>cacheRadiusChunks){group.traverse(o=>{if(o.geometry)o.geometry.dispose();});group.parent?.remove(group);cache.delete(key);}
    }
    activeFootprints=nextFootprints;
    onProgress({status:'ready',centerChunk:next,visibleChunks:wanted.size,cachedChunks:cache.size,collisionFootprints:activeFootprints.length});
    return true;
  }
  function destroy(){for(const group of cache.values()){group.traverse(o=>{if(o.geometry)o.geometry.dispose();});group.parent?.remove(group);}cache.clear();material.dispose();}
  onProgress({status:'loaded',...stats});
  return {stats,update,destroy,get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;},get footprints(){return activeFootprints;}};
}
