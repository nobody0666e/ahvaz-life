import { AHVAZ_ROAD_DATA_CONFIG, classifyAhvazRoad, getAhvazRoadChunkKey } from './ahvaz-road-data.js';
import { getAhvazRoadsideOffsets } from './roadside-geometry.js';

function makeRoadMesh(THREE,vertices,indices,material,name){
  if(!indices.length)return null;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if(material&&material.side!==THREE.DoubleSide){material.side=THREE.DoubleSide;material.needsUpdate=true;}
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=false;
  return mesh;
}
function pushRoadQuad(vertices,indices,a,b,halfWidth,elevation){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  if(length<.05)return;
  const nx=-dz/length,nz=dx/length,px=nx*halfWidth,pz=nz*halfWidth,base=vertices.length/3;
  vertices.push(a.x+px,elevation,a.z+pz,a.x-px,elevation,a.z-pz,b.x-px,elevation,b.z-pz,b.x+px,elevation,b.z+pz);
  indices.push(base,base+1,base+2,base,base+2,base+3);
}
function roadElevation(way){
  const layer=Number.isFinite(Number(way.layer))?Number(way.layer):0;
  if(way.tunnel)return -1.1+layer*.12;
  if(way.bridge)return Math.max(.65,.45+Math.max(0,layer)*.35);
  return Math.max(.035,layer*.12+.035);
}
function buildChunkGroup(THREE,scene,key,chunk,materials){
  const asphaltVertices=[],asphaltIndices=[],pathVertices=[],pathIndices=[],markingVertices=[],markingIndices=[];
  const sidewalkVertices=[],sidewalkIndices=[],curbVertices=[],curbIndices=[];
  for(const segment of chunk.segments||[]){
    const [wayIndex,ax,az,bx,bz]=segment,way=chunk.ways[wayIndex];
    if(!way)continue;
    const a={x:ax,z:az},b={x:bx,z:bz};
    const category=classifyAhvazRoad(way.highway);
    const width=Math.max(1,Math.min(45,Number(way.width)||3.5));
    const elevation=roadElevation(way);
    if(category==='path'){
      pushRoadQuad(pathVertices,pathIndices,a,b,width/2,elevation+.012);
    }else{
      pushRoadQuad(asphaltVertices,asphaltIndices,a,b,width/2,elevation);
      if(category!=='service'&&!way.tunnel){
        for(const edge of getAhvazRoadsideOffsets(a,b,width)){
          pushRoadQuad(sidewalkVertices,sidewalkIndices,edge.sidewalk.a,edge.sidewalk.b,edge.sidewalk.width/2,elevation+.025);
          pushRoadQuad(curbVertices,curbIndices,edge.curb.a,edge.curb.b,edge.curb.width/2,elevation+.105);
        }
      }
      const length=Math.hypot(b.x-a.x,b.z-a.z);
      if(['arterial','collector'].includes(category)&&width>=6.2&&length>=7){
        const dx=b.x-a.x,dz=b.z-a.z,ux=dx/length,uz=dz/length;
        for(let distance=2;distance<length;distance+=13){
          const dashEnd=Math.min(length-.5,distance+3.2);
          if(dashEnd<=distance)continue;
          pushRoadQuad(markingVertices,markingIndices,
            {x:a.x+ux*distance,z:a.z+uz*distance},
            {x:a.x+ux*dashEnd,z:a.z+uz*dashEnd},.055,elevation+.045);
        }
      }
    }
  }
  const group=new THREE.Group();group.name='AHVAZ_ROAD_CHUNK_'+key;
  const road=makeRoadMesh(THREE,asphaltVertices,asphaltIndices,materials.asphalt,'AHVAZ_ROAD_SURFACE_'+key);
  const paths=makeRoadMesh(THREE,pathVertices,pathIndices,materials.sidewalk||materials.asphalt,'AHVAZ_PATH_SURFACE_'+key);
  const sidewalks=makeRoadMesh(THREE,sidewalkVertices,sidewalkIndices,materials.sidewalk||materials.asphalt,'AHVAZ_SIDEWALK_SURFACE_'+key);
  const curbs=makeRoadMesh(THREE,curbVertices,curbIndices,materials.white||materials.sidewalk||materials.asphalt,'AHVAZ_CURB_SURFACE_'+key);
  const markings=makeRoadMesh(THREE,markingVertices,markingIndices,materials.roadLine,'AHVAZ_ROAD_MARKINGS_'+key);
  if(road)group.add(road);if(paths)group.add(paths);if(sidewalks)group.add(sidewalks);if(curbs)group.add(curbs);if(markings)group.add(markings);
  group.userData={sidewalkQuads:sidewalkIndices.length/6,curbQuads:curbIndices.length/6};
  scene.add(group);return group;
}
function disposeGroup(group){
  if(!group)return;
  group.traverse(object=>{if(object.geometry)object.geometry.dispose();});
  group.parent?.remove(group);
}

export async function createAhvazRoadStreaming({
  THREE,scene,materials={},url='./data/ahvaz-roads.json',
  visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}
}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be a non-negative integer.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});
  if(!response.ok)throw new Error('AHVAZ OSM road dataset unavailable: HTTP '+response.status);
  const data=await response.json();
  if(data?.schema!==AHVAZ_ROAD_DATA_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM road dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters;
  const worldHalf=(Number(data.worldSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters)/2;
  const cache=new Map();let centerKey=null;
  const stats=Object.freeze({...data.stats,worldSizeMeters:worldHalf*2,chunkSizeMeters:size});

  function update(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const safeX=Math.max(-worldHalf,Math.min(worldHalf-.001,x));
    const safeZ=Math.max(-worldHalf,Math.min(worldHalf-.001,z));
    const chunkX=Math.floor(safeX/size),chunkZ=Math.floor(safeZ/size);
    const nextCenterKey=getAhvazRoadChunkKey(chunkX,chunkZ);
    if(nextCenterKey===centerKey)return false;
    centerKey=nextCenterKey;
    const wanted=new Set();
    for(let dx=-visibleRadiusChunks;dx<=visibleRadiusChunks;dx++){
      for(let dz=-visibleRadiusChunks;dz<=visibleRadiusChunks;dz++){
        const cx=chunkX+dx,cz=chunkZ+dz,key=getAhvazRoadChunkKey(cx,cz);
        wanted.add(key);
        const chunk=data.chunks[key];
        if(!chunk)continue;
        let group=cache.get(key);
        if(!group){group=buildChunkGroup(THREE,scene,key,chunk,materials);cache.set(key,group);}
        group.visible=true;
      }
    }
    for(const [key,group] of cache){
      if(wanted.has(key))continue;
      group.visible=false;
      const coords=key.split(':').map(Number);
      if(Math.abs(coords[0]-chunkX)>cacheRadiusChunks||Math.abs(coords[1]-chunkZ)>cacheRadiusChunks){
        disposeGroup(group);cache.delete(key);
      }
    }
    onProgress({status:'ready',centerChunk:nextCenterKey,visibleChunks:wanted.size,cachedChunks:cache.size,sidewalkQuads:[...cache.values()].reduce((sum,group)=>sum+(group.userData.sidewalkQuads||0),0),curbQuads:[...cache.values()].reduce((sum,group)=>sum+(group.userData.curbQuads||0),0)});
    return true;
  }
  function destroy(){for(const group of cache.values())disposeGroup(group);cache.clear();}
  onProgress({status:'loaded',...stats});
  return {stats,update,destroy,get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;}};
}
