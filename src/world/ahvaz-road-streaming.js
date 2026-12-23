import { AHVAZ_ROAD_DATA_CONFIG, classifyAhvazRoad, getAhvazRoadChunkKey } from './ahvaz-road-data.js';
import { getAhvazRoadsideOffsets } from './roadside-geometry.js';
import { buildAhvazStreetLightTransforms } from './street-furniture.js';
import { buildAhvazCrosswalkTransforms } from './crosswalk-geometry.js';
import { buildAhvazBridgeTransforms } from './bridge-structures.js';
import { sampleTerrainHeight } from './terrain-heightfield.js';
import { buildAhvazBusStopTransforms, isAhvazMappedBusTerminal } from './bus-stop-structures.js';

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

function createBusStopShelterAssets(THREE) {
  const geometry=new THREE.BoxGeometry(1,1,1);
  geometry.userData.shared=true;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.fillStyle='#102b43';ctx.fillRect(0,0,512,256);
    ctx.strokeStyle='#e2b65f';ctx.lineWidth=12;ctx.strokeRect(8,8,496,240);
    ctx.direction='rtl';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff';ctx.font='bold 43px Tahoma,Arial';ctx.fillText('ایستگاه اتوبوس',256,86);
    ctx.fillStyle='#f0c77e';ctx.font='bold 38px Tahoma,Arial';ctx.fillText('خطوط ۱  •  ۲  •  ۳',256,174);
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const terminalCanvas=document.createElement('canvas');terminalCanvas.width=512;terminalCanvas.height=256;
  const terminalContext=terminalCanvas.getContext('2d');
  if(terminalContext){
    terminalContext.fillStyle='#102b43';terminalContext.fillRect(0,0,512,256);
    terminalContext.strokeStyle='#e2b65f';terminalContext.lineWidth=12;terminalContext.strokeRect(8,8,496,240);
    terminalContext.direction='rtl';terminalContext.textAlign='center';terminalContext.textBaseline='middle';
    terminalContext.fillStyle='#fff';terminalContext.font='bold 54px Tahoma,Arial';terminalContext.fillText('پایانه اتوبوس',256,100);
    terminalContext.fillStyle='#f0c77e';terminalContext.font='bold 30px Tahoma,Arial';terminalContext.fillText('سکوهای سوار و پیاده شدن',256,174);
  }
  const terminalSignTexture=new THREE.CanvasTexture(terminalCanvas);terminalSignTexture.colorSpace=THREE.SRGBColorSpace;
  const platformSignMaterials=[1,2,3].map(number=>{
    const signCanvas=document.createElement('canvas');signCanvas.width=256;signCanvas.height=192;
    const signContext=signCanvas.getContext('2d');
    if(signContext){
      signContext.fillStyle='#102b43';signContext.fillRect(0,0,256,192);
      signContext.strokeStyle='#e2b65f';signContext.lineWidth=10;signContext.strokeRect(6,6,244,180);
      signContext.textAlign='center';signContext.textBaseline='middle';signContext.direction='rtl';
      signContext.fillStyle='#f0c77e';signContext.font='bold 34px Tahoma,Arial';signContext.fillText('سکوی',128,55);
      signContext.fillStyle='#fff';signContext.font='bold 92px Tahoma,Arial';signContext.fillText(['۱','۲','۳'][number-1],128,132);
    }
    const signTexture=new THREE.CanvasTexture(signCanvas);signTexture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshStandardMaterial({color:0xffffff,map:signTexture,roughness:.62});
    material.userData.ownedPlatformTexture=signTexture;return material;
  });
  const makeMaterial=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.72,...extra});
  return {
    geometry,texture,terminalSignTexture,
    roof:makeMaterial(0x24465c),
    post:makeMaterial(0x647783,{metalness:.48,roughness:.5}),
    bench:makeMaterial(0x9b7044),
    sign:makeMaterial(0xffffff,{map:texture,roughness:.65}),
    terminalRoof:makeMaterial(0x1d3d50,{metalness:.18,roughness:.62}),
    terminalWall:makeMaterial(0xe4dfd1,{roughness:.88}),
    terminalGlass:makeMaterial(0x78a9b9,{metalness:.12,roughness:.22,transparent:true,opacity:.72}),
    terminalBench:makeMaterial(0x8c6844),
    terminalSign:makeMaterial(0xffffff,{map:terminalSignTexture,roughness:.62}),
    platformSignMaterials,
    boarding:makeMaterial(0xd4a34c,{roughness:.86}),
    dispose(){geometry.dispose();texture.dispose();terminalSignTexture.dispose();for(const material of platformSignMaterials){material.userData.ownedPlatformTexture?.dispose();material.dispose();}this.roof.dispose();this.post.dispose();this.bench.dispose();this.sign.dispose();this.terminalRoof.dispose();this.terminalWall.dispose();this.terminalGlass.dispose();this.terminalBench.dispose();this.terminalSign.dispose();this.boarding.dispose();}
  };
}
function createBusStopShelterGroup(THREE,key,stops,roadSegments,heightAt,assets) {
  const transforms=buildAhvazBusStopTransforms(stops.filter(stop=>!isAhvazMappedBusTerminal(stop)),roadSegments,{maxTotal:24,maxSnapDistance:28});
  const terminals=buildAhvazBusStopTransforms(stops.filter(isAhvazMappedBusTerminal),roadSegments,{maxTotal:8,maxSnapDistance:38});
  if(!transforms.length&&!terminals.length)return null;
  const group=new THREE.Group();group.name='AHVAZ_PUBLIC_TRANSPORT_STRUCTURES_'+key;
  const addInstances=(target,name,material,records,parts)=>{
    if(!records.length||!parts.length)return;
    const mesh=new THREE.InstancedMesh(assets.geometry,material,records.length*parts.length);
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    const dummy=new THREE.Object3D();let index=0;
    for(const stop of records){
      const baseY=heightAt(stop.x,stop.z);
      for(const part of parts){
        const c=Math.cos(stop.yaw),s=Math.sin(stop.yaw),ox=part.offset[0],oz=part.offset[1];
        dummy.position.set(stop.x+ox*c+oz*s,baseY+part.offset[2],stop.z-ox*s+oz*c);
        dummy.rotation.set(0,stop.yaw,0);dummy.scale.set(...part.scale);dummy.updateMatrix();
        mesh.setMatrixAt(index++,dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate=true;mesh.userData.instanceCount=index;target.add(mesh);
  };
  if(transforms.length){
    const shelters=new THREE.Group();shelters.name='AHVAZ_BUS_STOP_SHELTERS_'+key;
    addInstances(shelters,'AHVAZ_BUS_STOP_CANOPIES',assets.roof,transforms,[{offset:[0,2.38,0],scale:[3.5,.16,1.9]}]);
    addInstances(shelters,'AHVAZ_BUS_STOP_SUPPORTS',assets.post,transforms,[
      {offset:[-1.48,1.15,-.76],scale:[.12,2.3,.12]},
      {offset:[1.48,1.15,-.76],scale:[.12,2.3,.12]},
      {offset:[-1.48,1.15,.76],scale:[.12,2.3,.12]},
      {offset:[1.48,1.15,.76],scale:[.12,2.3,.12]}
    ]);
    addInstances(shelters,'AHVAZ_BUS_STOP_BENCHES',assets.bench,transforms,[{offset:[0,.52,.34],scale:[2.15,.12,.48]}]);
    addInstances(shelters,'AHVAZ_BUS_STOP_BOARDING_BAYS',assets.boarding,transforms,[{offset:[0,.105,1.28],scale:[3.05,.07,.42]}]);
    addInstances(shelters,'AHVAZ_BUS_STOP_ROUTE_SIGNS',assets.sign,transforms,[{offset:[0,1.88,-.91],scale:[.92,.58,.08]}]);
    shelters.userData={count:transforms.length,stopIds:transforms.map(stop=>stop.id)};
    group.add(shelters);
  }
  if(terminals.length){
    const terminalGroup=new THREE.Group();terminalGroup.name='AHVAZ_MAPPED_BUS_TERMINALS_'+key;
    addInstances(terminalGroup,'AHVAZ_TERMINAL_CANOPIES',assets.terminalRoof,terminals,[{offset:[0,4.05,0],scale:[9.2,.24,6.1]}]);
    addInstances(terminalGroup,'AHVAZ_TERMINAL_COLUMNS',assets.post,terminals,[
      {offset:[-4.25,1.95,-2.72],scale:[.2,3.9,.2]},
      {offset:[0,1.95,-2.72],scale:[.2,3.9,.2]},
      {offset:[4.25,1.95,-2.72],scale:[.2,3.9,.2]},
      {offset:[-4.25,1.95,2.72],scale:[.2,3.9,.2]},
      {offset:[0,1.95,2.72],scale:[.2,3.9,.2]},
      {offset:[4.25,1.95,2.72],scale:[.2,3.9,.2]}
    ]);
    addInstances(terminalGroup,'AHVAZ_TERMINAL_TICKET_OFFICES',assets.terminalWall,terminals,[{offset:[-2.65,1.45,-.65],scale:[2.6,2.9,2.35]}]);
    addInstances(terminalGroup,'AHVAZ_TERMINAL_TICKET_WINDOWS',assets.terminalGlass,terminals,[{offset:[-2.65,1.8,.56],scale:[1.65,.78,.045]}]);
    addInstances(terminalGroup,'AHVAZ_TERMINAL_BOARDING_BAYS',assets.boarding,terminals,[
      {offset:[-2.65,.105,3.35],scale:[2.15,.07,.62]},
      {offset:[0,.105,3.35],scale:[2.15,.07,.62]},
      {offset:[2.65,.105,3.35],scale:[2.15,.07,.62]}
    ]);
    for(let platformIndex=0;platformIndex<3;platformIndex++){
      addInstances(terminalGroup,'AHVAZ_TERMINAL_PLATFORM_SIGN_'+(platformIndex+1),assets.platformSignMaterials[platformIndex],terminals,[{offset:[(platformIndex-1)*2.65,2.85,3.02],scale:[1.08,.82,.1]}]);
    }
    addInstances(terminalGroup,'AHVAZ_TERMINAL_BENCHES',assets.terminalBench,terminals,[
      {offset:[1.2,.55,.95],scale:[2.4,.14,.5]},
      {offset:[3.1,.55,-.85],scale:[1.7,.14,.5]}
    ]);
    addInstances(terminalGroup,'AHVAZ_TERMINAL_SIGNBOARDS',assets.terminalSign,terminals,[{offset:[0,3.25,-3.08],scale:[2.8,.82,.1]}]);
    terminalGroup.userData={count:terminals.length,terminalIds:terminals.map(stop=>stop.id)};
    group.add(terminalGroup);
  }
  group.userData={count:transforms.length+terminals.length,shelterCount:transforms.length,terminalCount:terminals.length,stopIds:[...transforms,...terminals].map(stop=>stop.id)};
  return group;
}
function chunkRoadSegments(chunk){
  const result=[];
  for(const segment of chunk?.segments||[]){
    const [wayIndex,ax,az,bx,bz]=segment,way=chunk.ways?.[wayIndex];
    if(!way||![ax,az,bx,bz].every(Number.isFinite))continue;
    result.push({way,a:{x:ax,z:az},b:{x:bx,z:bz}});
  }
  return result;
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
  group.userData={sourceChunk:chunk,busStopShelterGroup:null,busStopShelters:0,busStopRevision:-1,sidewalkQuads:sidewalkIndices.length/6,curbQuads:curbIndices.length/6,streetLights:lights?.userData.count||0,pedestrianCrossings:crossingTransforms.length,pedestrianCrossingRecords:crossingTransforms.map(crossing=>({...crossing,id:String(crossing.id??`${crossing.roadId??key}:${Math.round(crossing.x*10)}:${Math.round(crossing.z*10)}`)})),bridgeRails:bridges?.userData.bridgeRails||0,bridgePiers:bridges?.userData.bridgePiers||0};
  scene.add(group);return group;
}
function disposeGroup(group){if(!group)return;group.traverse(object=>{if(object.geometry&&!object.geometry.userData?.shared)object.geometry.dispose();if(object.material){if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());else if(object.material!==undefined&&object.material.userData?.ownedByChunk)object.material.dispose();}});group.parent?.remove(group);}

export async function createAhvazRoadStreaming({THREE,scene,materials={},heightGrid=null,busStops=[],url='./data/ahvaz-roads.json',visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be a non-negative integer.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});if(!response.ok)throw new Error('AHVAZ OSM road dataset unavailable: HTTP '+response.status);
  const data=await response.json();if(data?.schema!==AHVAZ_ROAD_DATA_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM road dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters,worldHalf=(Number(data.worldSizeMeters)||AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters)/2,cache=new Map();let centerKey=null;
  const shelterAssets=createBusStopShelterAssets(THREE);let mappedBusStops=Array.isArray(busStops)?busStops:[];let busStopsRevision=0;
  const heightAt=(x,z)=>heightGrid?(sampleTerrainHeight(heightGrid,x,z)??0):0;
  const stats=Object.freeze({...data.stats,worldSizeMeters:worldHalf*2,chunkSizeMeters:size});
  function refreshChunkShelters(key,group){
    const [cx,cz]=key.split(':').map(Number);
    const stops=mappedBusStops.filter(stop=>Math.floor(stop.x/size)===cx&&Math.floor(stop.z/size)===cz);
    const previous=group.userData.busStopShelterGroup;
    if(previous)group.remove(previous);
    const shelter=createBusStopShelterGroup(THREE,key,stops,chunkRoadSegments(group.userData.sourceChunk),heightAt,shelterAssets);
    if(shelter)group.add(shelter);
    group.userData.busStopShelterGroup=shelter;
    group.userData.busStopShelters=shelter?.userData.count||0;
    group.userData.busStopRevision=busStopsRevision;
  }
  function setBusStops(records){
    mappedBusStops=Array.isArray(records)?records.filter(stop=>Number.isFinite(stop?.x)&&Number.isFinite(stop?.z)):[];
    busStopsRevision++;
    for(const [key,group] of cache){
      if(group.visible)refreshChunkShelters(key,group);
      else{
        if(group.userData.busStopShelterGroup)group.remove(group.userData.busStopShelterGroup);
        group.userData.busStopShelterGroup=null;group.userData.busStopShelters=0;group.userData.busStopRevision=-1;
      }
    }
    return [...cache.values()].filter(group=>group.visible).reduce((sum,group)=>sum+(group.userData.busStopShelters||0),0);
  }

  function update(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const safeX=Math.max(-worldHalf,Math.min(worldHalf-.001,x)),safeZ=Math.max(-worldHalf,Math.min(worldHalf-.001,z)),chunkX=Math.floor(safeX/size),chunkZ=Math.floor(safeZ/size),nextCenterKey=getAhvazRoadChunkKey(chunkX,chunkZ);
    if(nextCenterKey===centerKey)return false;centerKey=nextCenterKey;const wanted=new Set();
    for(let dx=-visibleRadiusChunks;dx<=visibleRadiusChunks;dx++)for(let dz=-visibleRadiusChunks;dz<=visibleRadiusChunks;dz++){
      const cx=chunkX+dx,cz=chunkZ+dz,key=getAhvazRoadChunkKey(cx,cz);wanted.add(key);const chunk=data.chunks[key];if(!chunk)continue;
      let group=cache.get(key);if(!group){group=buildChunkGroup(THREE,scene,key,chunk,materials,heightGrid);cache.set(key,group);}group.visible=true;if(group.userData.busStopRevision!==busStopsRevision)refreshChunkShelters(key,group);
    }
    for(const [key,group] of cache){if(wanted.has(key))continue;group.visible=false;const coords=key.split(':').map(Number);if(Math.abs(coords[0]-chunkX)>cacheRadiusChunks||Math.abs(coords[1]-chunkZ)>cacheRadiusChunks){disposeGroup(group);cache.delete(key);}}
    const visible=[...cache.values()].filter(group=>group.visible);onProgress({status:'ready',centerChunk:nextCenterKey,visibleChunks:visible.length,cachedChunks:cache.size,sidewalkQuads:visible.reduce((sum,g)=>sum+(g.userData.sidewalkQuads||0),0),curbQuads:visible.reduce((sum,g)=>sum+(g.userData.curbQuads||0),0),streetLights:visible.reduce((sum,g)=>sum+(g.userData.streetLights||0),0),pedestrianCrossings:visible.reduce((sum,g)=>sum+(g.userData.pedestrianCrossings||0),0),bridgeRails:visible.reduce((sum,g)=>sum+(g.userData.bridgeRails||0),0),bridgePiers:visible.reduce((sum,g)=>sum+(g.userData.bridgePiers||0),0)});return true;
  }
  function destroy(){for(const group of cache.values())disposeGroup(group);cache.clear();shelterAssets.dispose();}
  onProgress({status:'loaded',...stats});return {stats,update,destroy,setBusStops,get busStopShelterCount(){return [...cache.values()].filter(group=>group.visible).reduce((sum,group)=>sum+(group.userData.busStopShelters||0),0);},get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;},get pedestrianCrossings(){const records=new Map();for(const group of cache.values()){if(!group.visible)continue;for(const crossing of group.userData.pedestrianCrossingRecords||[])if(!records.has(crossing.id))records.set(crossing.id,crossing);}return [...records.values()];}};
}
