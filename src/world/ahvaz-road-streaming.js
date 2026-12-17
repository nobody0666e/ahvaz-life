import { AHVAZ_ROAD_DATA_CONFIG, classifyAhvazRoad, getAhvazRoadChunkKey } from './ahvaz-road-data.js';
import { getAhvazRoadsideOffsets } from './roadside-geometry.js';
import { buildAhvazStreetLightTransforms } from './street-furniture.js';
import { buildAhvazCrosswalkTransforms } from './crosswalk-geometry.js';
import { buildAhvazBridgeTransforms } from './bridge-structures.js';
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
function makePedestrianCrossings(THREE,transforms,key,heightAt){
  if(!transforms.length)return null;
  const vertices=[],uvs=[],indices=[];
  for(const crossing of transforms){
    const ux=Math.cos(crossing.yaw),uz=Math.sin(crossing.yaw),nx=-uz,nz=ux;
    // Stop bars sit on both approaches, before the zebra stripes.
    const stopOffset=crossing.stopLineOffset||2.8;
    for(const direction of [-1,1]){
      const sx=crossing.x+ux*stopOffset*direction,sz=crossing.z+uz*stopOffset*direction;
      pushRoadQuad(vertices,uvs,indices,{x:sx+nx*crossing.span/2,z:sz+nz*crossing.span/2},{x:sx-nx*crossing.span/2,z:sz-nz*crossing.span/2},.09,.068,heightAt);
    }
    const count=crossing.stripeCount||7,pitch=crossing.stripePitch||.72,thickness=crossing.stripeThickness||.36;
    for(let i=0;i<count;i++){
      const along=(i-(count-1)/2)*pitch,cx=crossing.x+ux*along,cz=crossing.z+uz*along;
      const a={x:cx+nx*crossing.span/2,z:cz+nz*crossing.span/2};
      const b={x:cx-nx*crossing.span/2,z:cz-nz*crossing.span/2};
      pushRoadQuad(vertices,uvs,indices,a,b,thickness/2,.065,heightAt);
    }
  }
  if(!indices.length)return null;
  const material=new THREE.MeshStandardMaterial({color:0xf0eee5,roughness:.92});
  material.userData.ownedByChunk=true;
  const mesh=makeRoadMesh(THREE,vertices,uvs,indices,material,'AHVAZ_PEDESTRIAN_CROSSINGS_'+key);
  if(mesh){mesh.castShadow=false;mesh.receiveShadow=false;}
  return mesh;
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
function buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid){
   const heightAt=(x,z)=>heightGrid?(sampleTerrainHeight(heightGrid,x,z)??0):0;
  const asphaltVertices=[],asphaltUvs=[],asphaltIndices=[],pathVertices=[],pathUvs=[],pathIndices=[],markingVertices=[],markingUvs=[],markingIndices=[],sidewalkVertices=[],sidewalkUvs=[],sidewalkIndices=[],curbVertices=[],curbUvs=[],curbIndices=[],streetSegments=[],bridgeSegments=[];
  for(const segment of chunk.segments||[]){
    const [wayIndex,ax,az,bx,bz]=segment,way=chunk.ways[wayIndex];if(!way)continue;
    const a={x:ax,z:az},b={x:bx,z:bz},category=classifyAhvazRoad(way.highway),width=Math.max(1,Math.min(45,Number(way.width)||3.5)),elevation=roadElevation(way);
    if(way.bridge)bridgeSegments.push({way,a,b});
    if(category==='path')pushRoadQuad(pathVertices,pathUvs,pathIndices,a,b,width/2,elevation+.012,heightAt);
    else{
      pushRoadQuad(asphaltVertices,asphaltUvs,asphaltIndices,a,b,width/2,elevation,heightAt);
      if(category!=='service'&&!way.tunnel){for(const edge of getAhvazRoadsideOffsets(a,b,width)){pushRoadQuad(sidewalkVertices,sidewalkUvs,sidewalkIndices,edge.sidewalk.a,edge.sidewalk.b,edge.sidewalk.width/2,elevation+.025,heightAt);pushRoadQuad(curbVertices,curbUvs,curbIndices,edge.curb.a,edge.curb.b,edge.curb.width/2,elevation+.105,heightAt);}}
      if(['arterial','collector'].includes(category))streetSegments.push({way,a,b});
      const length=Math.hypot(b.x-a.x,b.z-a.z);
      if(['arterial','collector'].includes(category)&&width>=6.2&&length>=7){const dx=b.x-a.x,dz=b.z-a.z,ux=dx/length,uz=dz/length;for(let distance=2;distance<length;distance+=13){const dashEnd=Math.min(length-.5,distance+3.2);if(dashEnd>distance)pushRoadQuad(markingVertices,markingUvs,markingIndices,{x:a.x+ux*distance,z:a.z+uz*distance},{x:a.x+ux*dashEnd,z:a.z+uz*dashEnd},.055,elevation+.045,heightAt);}}
    }
  }
  const group=new THREE.Group();group.name='AHVAZ_ROAD_CHUNK_'+key;
  const add=(vertices,uvs,indices,material,name)=>{const mesh=makeRoadMesh(THREE,vertices,uvs,indices,material,name+'_'+key);if(mesh)group.add(mesh);};
  add(asphaltVertices,asphaltUvs,asphaltIndices,materials.asphalt,'AHVAZ_ROAD_SURFACE');add(pathVertices,pathUvs,pathIndices,materials.sidewalk||materials.asphalt,'AHVAZ_PATH_SURFACE');add(sidewalkVertices,sidewalkUvs,sidewalkIndices,materials.sidewalk||materials.asphalt,'AHVAZ_SIDEWALK_SURFACE');add(curbVertices,curbUvs,curbIndices,materials.white||materials.sidewalk||materials.asphalt,'AHVAZ_CURB_SURFACE');add(markingVertices,markingUvs,markingIndices,materials.roadLine,'AHVAZ_ROAD_MARKINGS');
  const lights=makeStreetLights(THREE,buildAhvazStreetLightTransforms(streetSegments,{maxTotal:500}),key,heightAt);if(lights)group.add(lights);
  const crossingTransforms=buildAhvazCrosswalkTransforms(chunk.segments,chunk.ways,{maxTotal:28});
  const crossingMesh=makePedestrianCrossings(THREE,crossingTransforms,key,heightAt);if(crossingMesh)group.add(crossingMesh);
  const bridges=makeBridgeStructures(THREE,bridgeSegments,key,heightAt);if(bridges)group.add(bridges);
  group.userData={sidewalkQuads:sidewalkIndices.length/6,curbQuads:curbIndices.length/6,streetLights:lights?.userData.count||0,pedestrianCrossings:crossingTransforms.length,pedestrianCrossingRecords:crossingTransforms.map(crossing=>({...crossing,id:String(crossing.id??`${crossing.roadId??key}:${Math.round(crossing.x*10)}:${Math.round(crossing.z*10)}`)})),bridgeRails:bridges?.userData.bridgeRails||0,bridgePiers:bridges?.userData.bridgePiers||0};
  scene.add(group);return group;
}
function disposeGroup(group){if(!group)return;group.traverse(object=>{if(object.geometry)object.geometry.dispose();if(object.material){if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());else if(object.material!==undefined&&object.material.userData?.ownedByChunk)object.material.dispose();}});group.parent?.remove(group);}

export async function createAhvazRoadStreaming({THREE,scene,materials={},heightGrid=null,url='./data/ahvaz-roads.json',visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be a non-negative integer.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});if(!response.ok)throw new Error('AHVAZ OSM road dataset unavailable: HTTP '+response.status);
  const data=await response.json();if(data?.schema!==AHVAZ_ROAD_DATA_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM road dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters,worldHalf=(Number(data.worldSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters)/2,cache=new Map();let centerKey=null;
  const stats=Object.freeze({...data.stats,worldSizeMeters:worldHalf*2,chunkSizeMeters:size});
  function update(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const safeX=Math.max(-worldHalf,Math.min(worldHalf-.001,x)),safeZ=Math.max(-worldHalf,Math.min(worldHalf-.001,z)),chunkX=Math.floor(safeX/size),chunkZ=Math.floor(safeZ/size),nextCenterKey=getAhvazRoadChunkKey(chunkX,chunkZ);
    if(nextCenterKey===centerKey)return false;centerKey=nextCenterKey;const wanted=new Set();
    for(let dx=-visibleRadiusChunks;dx<=visibleRadiusChunks;dx++)for(let dz=-visibleRadiusChunks;dz<=visibleRadiusChunks;dz++){
      const cx=chunkX+dx,cz=chunkZ+dz,key=getAhvazRoadChunkKey(cx,cz);wanted.add(key);const chunk=data.chunks[key];if(!chunk)continue;
      let group=cache.get(key);if(!group){group=buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid);cache.set(key,group);}group.visible=true;
    }
    for(const [key,group] of cache){if(wanted.has(key))continue;group.visible=false;const coords=key.split(':').map(Number);if(Math.abs(coords[0]-chunkX)>cacheRadiusChunks||Math.abs(coords[1]-chunkZ)>cacheRadiusChunks){disposeGroup(group);cache.delete(key);}}
    const visible=[...cache.values()];onProgress({status:'ready',centerChunk:nextCenterKey,visibleChunks:wanted.size,cachedChunks:cache.size,sidewalkQuads:visible.reduce((sum,g)=>sum+(g.userData.sidewalkQuads||0),0),curbQuads:visible.reduce((sum,g)=>sum+(g.userData.curbQuads||0),0),streetLights:visible.reduce((sum,g)=>sum+(g.userData.streetLights||0),0),pedestrianCrossings:visible.reduce((sum,g)=>sum+(g.userData.pedestrianCrossings||0),0),bridgeRails:visible.reduce((sum,g)=>sum+(g.userData.bridgeRails||0),0),bridgePiers:visible.reduce((sum,g)=>sum+(g.userData.bridgePiers||0),0)});return true;
  }
  function destroy(){for(const group of cache.values())disposeGroup(group);cache.clear();}
  onProgress({status:'loaded',...stats});return {stats,update,destroy,get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;},get pedestrianCrossings(){const records=new Map();for(const group of cache.values()){if(!group.visible)continue;for(const crossing of group.userData.pedestrianCrossingRecords||[])if(!records.has(crossing.id))records.set(crossing.id,crossing);}return [...records.values()];}};
}
