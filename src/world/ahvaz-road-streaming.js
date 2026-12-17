import { AHVAZ_ROAD_DATA_CONFIG, classifyAhvazRoad, getAhvazRoadChunkKey } from './ahvaz-road-data.js';
import { getAhvazRoadsideOffsets } from './roadside-geometry.js';
import { buildAhvazStreetLightTransforms } from './street-furniture.js';
import { buildAhvazBridgeTransforms } from './bridge-structures.js';
import { buildAhvazBusStopTransforms, getAhvazBusStopPoints } from './bus-stop-structures.js';
import { sampleTerrainHeight } from './terrain-heightfield.js';

function makeRoadMesh(THREE,vertices,uvs,indices,material,name){
  if(!indices.length)return null;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  if(material&&material.side!==THREE.DoubleSide){material.side=THREE.DoubleSide;material.needsUpdate=true;}
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}
const ROAD_TEXTURE_WORLD_SPAN_METERS = 72; // Asphalt material repeats 18 times: one texture tile per ~4m.
export function pushRoadQuad(vertices,uvs,indices,a,b,halfWidth,elevation,heightAt=()=>0){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<.05)return;
  const nx=-dz/length,nz=dx/length,px=nx*halfWidth,pz=nz*halfWidth,base=vertices.length/3;
  const u=length/ROAD_TEXTURE_WORLD_SPAN_METERS,v=(halfWidth*2)/ROAD_TEXTURE_WORLD_SPAN_METERS;
  const ya=elevation+heightAt(a.x,a.z),yb=elevation+heightAt(b.x,b.z);
   vertices.push(a.x+px,ya,a.z+pz,a.x-px,ya,a.z-pz,b.x-px,yb,b.z-pz,b.x+px,yb,b.z+pz);
  uvs.push(0,0,0,v,u,v,u,0);
  indices.push(base,base+1,base+2,base,base+2,base+3);
}
function roadElevation(way){const layer=Number.isFinite(Number(way.layer))?Number(way.layer):0;if(way.tunnel)return -1.1+layer*.12;if(way.bridge)return Math.max(.65,.45+Math.max(0,layer)*.35);return Math.max(.035,layer*.12+.035);}
function makeStreetLights(THREE,transforms,key,heightAt){
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const group=new THREE.Group();group.name='AHVAZ_STREET_LIGHTS_'+key;
  const poleMaterial=new THREE.MeshStandardMaterial({color:0x4d5558,metalness:.72,roughness:.38});
  const armMaterial=new THREE.MeshStandardMaterial({color:0x60696b,metalness:.65,roughness:.4});
  const lampMaterial=new THREE.MeshStandardMaterial({color:0xffe4a3,emissive:0xffb84a,emissiveIntensity:.8,roughness:.35});
  poleMaterial.userData.ownedByChunk=true;armMaterial.userData.ownedByChunk=true;lampMaterial.userData.ownedByChunk=true;
  const pole=new THREE.InstancedMesh(new THREE.CylinderGeometry(.075,.11,5.8,7),poleMaterial,transforms.length);
  const arm=new THREE.InstancedMesh(new THREE.BoxGeometry(.85,.09,.11),armMaterial,transforms.length);
  const head=new THREE.InstancedMesh(new THREE.BoxGeometry(.48,.12,.28),lampMaterial,transforms.length);
  const dummy=new THREE.Object3D();
  transforms.forEach((t,i)=>{
    const ground=heightAt(t.x,t.z);dummy.position.set(t.x,ground+2.9,t.z);dummy.rotation.set(0,0,0);dummy.updateMatrix();pole.setMatrixAt(i,dummy.matrix);
    dummy.position.set(t.x,ground+5.55,t.z);dummy.rotation.set(0,t.yaw,0);dummy.updateMatrix();arm.setMatrixAt(i,dummy.matrix);
    dummy.position.set(t.x+Math.sin(t.yaw)*.42,ground+5.48,t.z+Math.cos(t.yaw)*.42);dummy.rotation.set(0,t.yaw,0);dummy.updateMatrix();head.setMatrixAt(i,dummy.matrix);
  });
  pole.instanceMatrix.needsUpdate=true;arm.instanceMatrix.needsUpdate=true;head.instanceMatrix.needsUpdate=true;
  pole.castShadow=true;arm.castShadow=true;head.castShadow=false;
  group.add(pole,arm,head);group.userData={count:transforms.length};return group;
}


function makeBusStopShelters(THREE,transforms,key,heightAt){
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const group=new THREE.Group();
  group.name='AHVAZ_BUS_STOP_SHELTERS_'+key;
  const roofMaterial=new THREE.MeshStandardMaterial({color:0x858d90,metalness:.42,roughness:.55});
  const frameMaterial=new THREE.MeshStandardMaterial({color:0x465157,metalness:.62,roughness:.4});
  const benchMaterial=new THREE.MeshStandardMaterial({color:0x806044,roughness:.84});
  for(const material of [roofMaterial,frameMaterial,benchMaterial])material.userData.ownedByChunk=true;
  const roofs=new THREE.InstancedMesh(new THREE.BoxGeometry(3.6,.16,1.5),roofMaterial,transforms.length);
  const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.055,.065,2.45,6),frameMaterial,transforms.length*4);
  const seats=new THREE.InstancedMesh(new THREE.BoxGeometry(2.1,.16,.46),benchMaterial,transforms.length);
  const backs=new THREE.InstancedMesh(new THREE.BoxGeometry(2.1,.58,.1),benchMaterial,transforms.length);
  const dummy=new THREE.Object3D();
  const local=(stop,x,z)=>({
    x:stop.x+x*Math.cos(stop.yaw)+z*Math.sin(stop.yaw),
    z:stop.z-x*Math.sin(stop.yaw)+z*Math.cos(stop.yaw)
  });
  transforms.forEach((stop,index)=>{
    const ground=heightAt(stop.x,stop.z);
    dummy.position.set(stop.x,ground+2.65,stop.z);
    dummy.rotation.set(0,stop.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    roofs.setMatrixAt(index,dummy.matrix);
    let postIndex=0;
    for(const x of [-1.55,1.55])for(const z of [-.58,.58]){
      const point=local(stop,x,z),postGround=heightAt(point.x,point.z);
      dummy.position.set(point.x,postGround+1.22,point.z);
      dummy.rotation.set(0,stop.yaw,0);dummy.updateMatrix();
      posts.setMatrixAt(index*4+postIndex++,dummy.matrix);
    }
    const seat=local(stop,0,.2),seatGround=heightAt(seat.x,seat.z);
    dummy.position.set(seat.x,seatGround+.53,seat.z);
    dummy.rotation.set(0,stop.yaw,0);dummy.updateMatrix();
    seats.setMatrixAt(index,dummy.matrix);
    const back=local(stop,0,.42),backGround=heightAt(back.x,back.z);
    dummy.position.set(back.x,backGround+.88,back.z);
    dummy.rotation.set(0,stop.yaw,0);dummy.updateMatrix();
    backs.setMatrixAt(index,dummy.matrix);
  });
  for(const mesh of [roofs,posts,seats,backs]){
    mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=true;mesh.receiveShadow=true;
  }
  roofs.name='AHVAZ_BUS_STOP_ROOFS';
  posts.name='AHVAZ_BUS_STOP_SUPPORTS';
  seats.name='AHVAZ_BUS_STOP_BENCHES';
  backs.name='AHVAZ_BUS_STOP_BACKRESTS';
  group.add(roofs,posts,seats,backs);
  group.userData={count:transforms.length};
  return group;
}

function makeBridgeStructures(THREE,segments,key,heightAt){
  const transforms=buildAhvazBridgeTransforms(segments,{maxTotal:1600});
  if(!transforms.rails.length&&!transforms.piers.length)return null;
  const group=new THREE.Group();group.name='AHVAZ_BRIDGE_STRUCTURES_'+key;
  const railMaterial=new THREE.MeshStandardMaterial({color:0x858d91,metalness:.62,roughness:.42});
  const pierMaterial=new THREE.MeshStandardMaterial({color:0x777b78,roughness:.9});
  railMaterial.userData.ownedByChunk=true;pierMaterial.userData.ownedByChunk=true;
  if(transforms.rails.length){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),railMaterial,transforms.rails.length);
    const dummy=new THREE.Object3D();
    transforms.rails.forEach((t,i)=>{dummy.position.set(t.x,heightAt(t.x,t.z)+t.deckY+t.height/2,t.z);dummy.rotation.set(0,t.yaw,0);dummy.scale.set(t.length,t.height,.12);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='AHVAZ_BRIDGE_RAILS';group.add(mesh);
  }
  if(transforms.piers.length){
    const mesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.42,.58,1,8),pierMaterial,transforms.piers.length);
    const dummy=new THREE.Object3D();
    transforms.piers.forEach((t,i)=>{dummy.position.set(t.x,heightAt(t.x,t.z)+t.deckY-t.height/2,t.z);dummy.scale.set(1,t.height,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='AHVAZ_BRIDGE_PIERS';group.add(mesh);
  }
  group.userData={bridgeRails:transforms.rails.length,bridgePiers:transforms.piers.length};return group;
}
function buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid,busStopPoints){
   const heightAt=(x,z)=>heightGrid?(sampleTerrainHeight(heightGrid,x,z)??0):0;
  const asphaltVertices=[],asphaltUvs=[],asphaltIndices=[],pathVertices=[],pathUvs=[],pathIndices=[],markingVertices=[],markingUvs=[],markingIndices=[],sidewalkVertices=[],sidewalkUvs=[],sidewalkIndices=[],curbVertices=[],curbUvs=[],curbIndices=[],streetSegments=[],busStopSegments=[],bridgeSegments=[];
  for(const segment of chunk.segments||[]){
    const [wayIndex,ax,az,bx,bz]=segment,way=chunk.ways[wayIndex];if(!way)continue;
    const a={x:ax,z:az},b={x:bx,z:bz},category=classifyAhvazRoad(way.highway),width=Math.max(1,Math.min(45,Number(way.width)||3.5)),elevation=roadElevation(way);
    if(way.bridge)bridgeSegments.push({way,a,b});
    if(category==='path')pushRoadQuad(pathVertices,pathUvs,pathIndices,a,b,width/2,elevation+.012,heightAt);
    else{
      pushRoadQuad(asphaltVertices,asphaltUvs,asphaltIndices,a,b,width/2,elevation,heightAt);
      if(category!=='service'&&!way.tunnel){for(const edge of getAhvazRoadsideOffsets(a,b,width)){pushRoadQuad(sidewalkVertices,sidewalkUvs,sidewalkIndices,edge.sidewalk.a,edge.sidewalk.b,edge.sidewalk.width/2,elevation+.025,heightAt);pushRoadQuad(curbVertices,curbUvs,curbIndices,edge.curb.a,edge.curb.b,edge.curb.width/2,elevation+.105,heightAt);}}
      if(['arterial','collector'].includes(category))streetSegments.push({way,a,b});
      if(category!=='path'&&!way.tunnel)busStopSegments.push({way,a,b});
      const length=Math.hypot(b.x-a.x,b.z-a.z);
      if(['arterial','collector'].includes(category)&&width>=6.2&&length>=7){const dx=b.x-a.x,dz=b.z-a.z,ux=dx/length,uz=dz/length;for(let distance=2;distance<length;distance+=13){const dashEnd=Math.min(length-.5,distance+3.2);if(dashEnd>distance)pushRoadQuad(markingVertices,markingUvs,markingIndices,{x:a.x+ux*distance,z:a.z+uz*distance},{x:a.x+ux*dashEnd,z:a.z+uz*dashEnd},.055,elevation+.045,heightAt);}}
    }
  }
  const group=new THREE.Group();group.name='AHVAZ_ROAD_CHUNK_'+key;
  const add=(vertices,uvs,indices,material,name)=>{const mesh=makeRoadMesh(THREE,vertices,uvs,indices,material,name+'_'+key);if(mesh)group.add(mesh);};
  add(asphaltVertices,asphaltUvs,asphaltIndices,materials.asphalt,'AHVAZ_ROAD_SURFACE');add(pathVertices,pathUvs,pathIndices,materials.sidewalk||materials.asphalt,'AHVAZ_PATH_SURFACE');add(sidewalkVertices,sidewalkUvs,sidewalkIndices,materials.sidewalk||materials.asphalt,'AHVAZ_SIDEWALK_SURFACE');add(curbVertices,curbUvs,curbIndices,materials.white||materials.sidewalk||materials.asphalt,'AHVAZ_CURB_SURFACE');add(markingVertices,markingUvs,markingIndices,materials.roadLine,'AHVAZ_ROAD_MARKINGS');
  const lights=makeStreetLights(THREE,buildAhvazStreetLightTransforms(streetSegments,{maxTotal:500}),key,heightAt);if(lights)group.add(lights);
  const [chunkX,chunkZ]=key.split(':').map(Number),chunkSize=AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters;
  const localStops=(busStopPoints||[]).filter(stop=>Math.floor(stop.x/chunkSize)===chunkX&&Math.floor(stop.z/chunkSize)===chunkZ);
  const stopTransforms=buildAhvazBusStopTransforms(localStops,busStopSegments,{maxTotal:40,maxSnapDistance:35,requireRoadSnap:true});
  const shelters=makeBusStopShelters(THREE,stopTransforms,key,heightAt);if(shelters)group.add(shelters);
  const bridges=makeBridgeStructures(THREE,bridgeSegments,key,heightAt);if(bridges)group.add(bridges);
  group.userData={sidewalkQuads:sidewalkIndices.length/6,curbQuads:curbIndices.length/6,streetLights:lights?.userData.count||0,busStopShelters:shelters?.userData.count||0,bridgeRails:bridges?.userData.bridgeRails||0,bridgePiers:bridges?.userData.bridgePiers||0};
  scene.add(group);return group;
}
function disposeGroup(group){if(!group)return;group.traverse(object=>{if(object.geometry)object.geometry.dispose();if(object.material){if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());else if(object.material!==undefined&&object.material.userData?.ownedByChunk)object.material.dispose();}});group.parent?.remove(group);}

export async function createAhvazRoadStreaming({THREE,scene,materials={},heightGrid=null,url='./data/ahvaz-roads.json',visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be a non-negative integer.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});if(!response.ok)throw new Error('AHVAZ OSM road dataset unavailable: HTTP '+response.status);
  const data=await response.json();if(data?.schema!==AHVAZ_ROAD_DATA_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM road dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters,worldHalf=(Number(data.worldSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters)/2,cache=new Map();let centerKey=null,busStopPoints=[];
  const stats=Object.freeze({...data.stats,worldSizeMeters:worldHalf*2,chunkSizeMeters:size});
  function update(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const safeX=Math.max(-worldHalf,Math.min(worldHalf-.001,x)),safeZ=Math.max(-worldHalf,Math.min(worldHalf-.001,z)),chunkX=Math.floor(safeX/size),chunkZ=Math.floor(safeZ/size),nextCenterKey=getAhvazRoadChunkKey(chunkX,chunkZ);
    if(nextCenterKey===centerKey)return false;centerKey=nextCenterKey;const wanted=new Set();
    for(let dx=-visibleRadiusChunks;dx<=visibleRadiusChunks;dx++)for(let dz=-visibleRadiusChunks;dz<=visibleRadiusChunks;dz++){
      const cx=chunkX+dx,cz=chunkZ+dz,key=getAhvazRoadChunkKey(cx,cz);wanted.add(key);const chunk=data.chunks[key];if(!chunk)continue;
      let group=cache.get(key);if(!group){group=buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid,busStopPoints);cache.set(key,group);}group.visible=true;
    }
    for(const [key,group] of cache){if(wanted.has(key))continue;group.visible=false;const coords=key.split(':').map(Number);if(Math.abs(coords[0]-chunkX)>cacheRadiusChunks||Math.abs(coords[1]-chunkZ)>cacheRadiusChunks){disposeGroup(group);cache.delete(key);}}
    const visible=[...cache.values()];onProgress({status:'ready',centerChunk:nextCenterKey,visibleChunks:wanted.size,cachedChunks:cache.size,sidewalkQuads:visible.reduce((sum,g)=>sum+(g.userData.sidewalkQuads||0),0),curbQuads:visible.reduce((sum,g)=>sum+(g.userData.curbQuads||0),0),streetLights:visible.reduce((sum,g)=>sum+(g.userData.streetLights||0),0),busStopShelters:visible.reduce((sum,g)=>sum+(g.userData.busStopShelters||0),0),bridgeRails:visible.reduce((sum,g)=>sum+(g.userData.bridgeRails||0),0),bridgePiers:visible.reduce((sum,g)=>sum+(g.userData.bridgePiers||0),0)});return true;
  }
  function setBusStops(pois){
    busStopPoints=getAhvazBusStopPoints(pois);
    for(const [key,group] of cache){
      const chunk=data.chunks[key];if(!chunk)continue;
      const wasVisible=group.visible;disposeGroup(group);
      const rebuilt=buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid,busStopPoints);
      rebuilt.visible=wasVisible;cache.set(key,rebuilt);
    }
    const count=[...cache.values()].reduce((sum,group)=>sum+(group.userData.busStopShelters||0),0);
    onProgress({status:'ready',busStopPoints:busStopPoints.length,busStopShelters:count,centerChunk:centerKey,cachedChunks:cache.size});
    return busStopPoints.length;
  }
  function destroy(){for(const group of cache.values())disposeGroup(group);cache.clear();}
  onProgress({status:'loaded',...stats});return {stats,update,setBusStops,destroy,get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;}};
}
