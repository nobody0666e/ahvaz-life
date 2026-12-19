import {AHVAZ_BUILDING_CONFIG,getAhvazBuildingChunkKey,findNearestAhvazBuilding} from './ahvaz-building-data.js';
import { buildFacadeWindowTransforms, buildFacadeDoorTransforms, buildRoofParapetTransforms, buildFacadeBalconyTransforms, buildFacadeACTransforms, buildCommercialFrontTransforms, buildCommercialSignTransforms, buildCommercialFrameTransforms, buildCommercialEntryTransforms } from './building-facades.js';
import { sampleTerrainHeight } from './terrain-heightfield.js';
import { buildRooftopWaterTankTransforms } from './rooftop-equipment.js';
import { getBuildingArchetype, getBuildingQualityProfile } from './building-archetypes.js';

function makeBuildingMesh(THREE,building,material,heightGrid){
  const points=building.points||[];if(points.length<4)return null;
  const shape=new THREE.Shape();shape.moveTo(points[0][0],-points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],-points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:Math.max(2.5,Number(building.height)||3.4),bevelEnabled:false,curveSegments:1});
  geometry.rotateX(-Math.PI/2);geometry.computeVertexNormals();
  const archetype=getBuildingArchetype(building);
  const qualityProfile=getBuildingQualityProfile(archetype);
  const hash=archetype.seed>>>0;
  const variation=.91+((hash>>>8)%1000)/1000*.14;
  const hex=archetype.palette?.wall??0xc8bba6;
  const baseR=((hex>>16)&255)/255,baseG=((hex>>8)&255)/255,baseB=(hex&255)/255;
  const colors=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){
    const faceVariation=variation*(.94+((hash>>>((i/3)%16))&7)/100);
    colors[i]=Math.min(1,baseR*faceVariation);
    colors[i+1]=Math.min(1,baseG*faceVariation);
    colors[i+2]=Math.min(1,baseB*faceVariation);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geometry,material);
   if(heightGrid){const center=points.reduce((sum,point)=>({x:sum.x+point[0]/points.length,z:sum.z+point[1]/points.length}),{x:0,z:0});mesh.position.y=sampleTerrainHeight(heightGrid,center.x,center.z)??0;}
   mesh.name='AHVAZ_OSM_BUILDING_'+building.id;
  mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData={osmId:building.id,heightEstimated:!!building.heightEstimated,tags:building.tags||{},archetypeId:archetype.variantId,qualityProfile};
  return mesh;
}

function makeFacadeWindows(THREE,buildings,material,heightGrid){
  const transforms=buildFacadeWindowTransforms(buildings,{maxTotal:6000});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const geometry=new THREE.BoxGeometry(1.05,1.18,.12);
  const mesh=new THREE.InstancedMesh(geometry,material,transforms.length);
  mesh.name='AHVAZ_OSM_FACADE_WINDOWS';
  const dummy=new THREE.Object3D();
  transforms.forEach((window,index)=>{
    dummy.position.set(window.x,window.y+(heightGrid?(sampleTerrainHeight(heightGrid,window.x,window.z)??0):0),window.z);
    dummy.rotation.set(0,window.yaw,0);
    dummy.scale.set(1,1,1);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}

function makeFacadeDoors(THREE,buildings,material,heightGrid){
  const transforms=buildFacadeDoorTransforms(buildings,{maxTotal:1800});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.92,2.15,0.14),material,transforms.length);
  mesh.name='AHVAZ_OSM_FACADE_ENTRANCES';
  const dummy=new THREE.Object3D();
  transforms.forEach((door,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,door.x,door.z)??0):0;
    dummy.position.set(door.x,ground+door.y,door.z);
    dummy.rotation.set(0,door.yaw,0);
    dummy.scale.set(1,door.height/2.15,1);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length,inferredEntrances:true};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}


function makeRoofParapets(THREE,buildings,material,heightGrid){
  const transforms=buildRoofParapetTransforms(buildings,{
    maxTotal:2400,
    heightAt:(x,z)=>heightGrid?(sampleTerrainHeight(heightGrid,x,z)??0):0
  });
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,transforms.length);
  mesh.name='AHVAZ_OSM_ROOF_PARAPETS';
  const dummy=new THREE.Object3D();
  transforms.forEach((parapet,index)=>{
    dummy.position.set(parapet.x,parapet.y,parapet.z);
    dummy.rotation.set(0,parapet.yaw,0);
    dummy.scale.set(parapet.length,parapet.height,parapet.thickness);
    dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length,osmFootprintDerived:true};
  mesh.castShadow=true;mesh.receiveShadow=true;
  return mesh;
}


function makeFacadeDetails(THREE,transforms,material,name,heightGrid=null){
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,transforms.length);
  mesh.name=name;
  const dummy=new THREE.Object3D();
  transforms.forEach((item,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,item.x,item.z)??0):0;
    dummy.position.set(item.x,item.y+ground,item.z);
    dummy.rotation.set(0,item.yaw,0);
    dummy.scale.set(item.width,item.height,item.depth);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length,inferredFacadeDetails:true};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}
function makeRooftopWaterTanks(THREE,buildings,bodyMaterial,capMaterial,heightGrid){
  const transforms=buildRooftopWaterTankTransforms(buildings,{maxTotal:700,selectionRate:.62});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const group=new THREE.Group();group.name='AHVAZ_OSM_ROOFTOP_WATER_TANKS';
  const bodies=new THREE.InstancedMesh(new THREE.CylinderGeometry(.62,.68,1.55,12),bodyMaterial,transforms.length);
  const caps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.55,.62,.16,12),capMaterial,transforms.length);
  const dummy=new THREE.Object3D();
  transforms.forEach((item,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,item.x,item.z)??0):0;
    dummy.position.set(item.x,ground+item.y,item.z);dummy.rotation.set(0,item.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();bodies.setMatrixAt(index,dummy.matrix);
    dummy.position.y+=.82;dummy.scale.set(1,1,1);dummy.updateMatrix();caps.setMatrixAt(index,dummy.matrix);
  });
  bodies.instanceMatrix.needsUpdate=true;caps.instanceMatrix.needsUpdate=true;
  bodies.userData={instanceCount:transforms.length,estimated:true};
  caps.userData={instanceCount:transforms.length,estimated:true};
  group.add(bodies,caps);group.userData={instanceCount:transforms.length,estimated:true};
  return group;
}

function makeFacadeBalconies(THREE,buildings,baseMaterial,railMaterial,heightGrid){
  const transforms=buildFacadeBalconyTransforms(buildings,{maxTotal:900});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const group=new THREE.Group();group.name='AHVAZ_OSM_FACADE_BALCONIES';
  const base=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),baseMaterial,transforms.length);
  const rail=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),railMaterial,transforms.length);
  const dummy=new THREE.Object3D();
  transforms.forEach((item,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,item.x,item.z)??0):0;
    dummy.position.set(item.x,ground+item.y,item.z);
    dummy.rotation.set(0,item.yaw,0);
    dummy.scale.set(item.width,item.thickness,item.depth);
    dummy.updateMatrix();base.setMatrixAt(index,dummy.matrix);
    dummy.position.set(item.railX,ground+item.railY,item.railZ);
    dummy.scale.set(item.width,item.railHeight,item.railThickness);
    dummy.updateMatrix();rail.setMatrixAt(index,dummy.matrix);
  });
  base.instanceMatrix.needsUpdate=true;rail.instanceMatrix.needsUpdate=true;
  base.userData={instanceCount:transforms.length};rail.userData={instanceCount:transforms.length};
  group.add(base,rail);return group;
}

export async function createAhvazBuildingStreaming({THREE,scene,heightGrid=null,url='./data/ahvaz-buildings.json',visibleRadiusChunks=1,cacheRadiusChunks=2,onProgress=()=>{}}){
  if(!THREE||!scene)throw new TypeError('Three.js and a scene are required.');
  if(!Number.isInteger(visibleRadiusChunks)||visibleRadiusChunks<0)throw new RangeError('visibleRadiusChunks must be non-negative.');
  if(!Number.isInteger(cacheRadiusChunks)||cacheRadiusChunks<visibleRadiusChunks)throw new RangeError('cacheRadiusChunks must be at least visibleRadiusChunks.');
  const response=await fetch(url,{cache:'force-cache'});
  if(!response.ok)throw new Error('AHVAZ OSM building dataset unavailable: HTTP '+response.status);
  const data=await response.json();
  if(data?.schema!==AHVAZ_BUILDING_CONFIG.schema||!data.chunks||!data.stats)throw new Error('AHVAZ OSM building dataset has an unsupported schema.');
  const size=Number(data.chunkSizeMeters)||AHVAZ_BUILDING_CONFIG.chunkSizeMeters;
  const half=Number(data.worldSizeMeters||AHVAZ_BUILDING_CONFIG.worldSizeMeters)/2;
  const material=new THREE.MeshStandardMaterial({color:0xc8bba6,roughness:.88,metalness:.02,vertexColors:true});
  const windowMaterial=new THREE.MeshStandardMaterial({color:0x476b7b,roughness:.22,metalness:.12,emissive:0x132b36,emissiveIntensity:.12});
  const doorMaterial=new THREE.MeshStandardMaterial({color:0x594334,roughness:.82,metalness:.04});
  const roofMaterial=new THREE.MeshStandardMaterial({color:0xa99b86,roughness:.94,metalness:0});
  const balconyMaterial=new THREE.MeshStandardMaterial({color:0x9a8b78,roughness:.9,metalness:0});
  const balconyRailMaterial=new THREE.MeshStandardMaterial({color:0x655f57,roughness:.72,metalness:.18});
  const acMaterial=new THREE.MeshStandardMaterial({color:0xd9d5ca,roughness:.78,metalness:.04});
  const storefrontMaterial=new THREE.MeshStandardMaterial({color:0x426b78,roughness:.24,metalness:.16,emissive:0x10232a,emissiveIntensity:.08});
  const awningMaterial=new THREE.MeshStandardMaterial({color:0xb76f45,roughness:.82,metalness:0});
  const shopSignMaterial=new THREE.MeshStandardMaterial({color:0xe4d6b8,roughness:.72,metalness:.04});
  const shopFrameMaterial=new THREE.MeshStandardMaterial({color:0x343b3c,roughness:.58,metalness:.22});
  const shopDoorGlassMaterial=new THREE.MeshStandardMaterial({color:0x315d70,roughness:.2,metalness:.18,emissive:0x0b1c25,emissiveIntensity:.1});
  const shopDoorHandleMaterial=new THREE.MeshStandardMaterial({color:0xb5b8b2,roughness:.28,metalness:.82});
  const tankMaterial=new THREE.MeshStandardMaterial({color:0xd9dedb,roughness:.76,metalness:.02});
  const tankCapMaterial=new THREE.MeshStandardMaterial({color:0xbfc8c5,roughness:.7,metalness:.03});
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
          nextFootprints.push({id:String(building.id),height:Number(building.height)||3.4,tags:building.tags||{},points:building.points.map(point=>({x:Number(point[0]),z:Number(point[1])}))});
        }
      }
      let group=cache.get(key);
      if(!group){
        group=new THREE.Group();group.name='AHVAZ_BUILDING_CHUNK_'+key;
        for(const building of chunk.buildings||[]){const mesh=makeBuildingMesh(THREE,building,material,heightGrid);if(mesh)group.add(mesh);}
        const windows=makeFacadeWindows(THREE,chunk.buildings||[],windowMaterial,heightGrid);if(windows)group.add(windows);
        const doors=makeFacadeDoors(THREE,chunk.buildings||[],doorMaterial,heightGrid);if(doors)group.add(doors);
        const parapets=makeRoofParapets(THREE,chunk.buildings||[],roofMaterial,heightGrid);if(parapets)group.add(parapets);
        const balconies=makeFacadeBalconies(THREE,chunk.buildings||[],balconyMaterial,balconyRailMaterial,heightGrid);if(balconies)group.add(balconies);
        const rooftopTanks=makeRooftopWaterTanks(THREE,chunk.buildings||[],tankMaterial,tankCapMaterial,heightGrid);if(rooftopTanks)group.add(rooftopTanks);
        const acTransforms=buildFacadeACTransforms(chunk.buildings||[],{maxTotal:1400});
        const acUnits=makeFacadeDetails(THREE,acTransforms,acMaterial,'AHVAZ_OSM_FACADE_AC_UNITS',heightGrid);if(acUnits)group.add(acUnits);
        const commercialFronts=buildCommercialFrontTransforms(chunk.buildings||[],{maxTotal:500});
        const shopWindows=makeFacadeDetails(THREE,commercialFronts,storefrontMaterial,'AHVAZ_OSM_COMMERCIAL_FRONT_WINDOWS',heightGrid);if(shopWindows)group.add(shopWindows);
        const frameTransforms=buildCommercialFrameTransforms(chunk.buildings||[],{maxTotal:2500});
        const shopFrames=makeFacadeDetails(THREE,frameTransforms,shopFrameMaterial,'AHVAZ_OSM_COMMERCIAL_FRAME_BARS',heightGrid);if(shopFrames)group.add(shopFrames);
        const entryTransforms=buildCommercialEntryTransforms(chunk.buildings||[],{maxTotal:3000});
        const entryGlass=makeFacadeDetails(THREE,entryTransforms.filter(item=>item.kind==='glass'),shopDoorGlassMaterial,'AHVAZ_OSM_COMMERCIAL_ENTRY_GLASS',heightGrid);if(entryGlass)group.add(entryGlass);
        const entryFrames=makeFacadeDetails(THREE,entryTransforms.filter(item=>item.kind==='frame'),shopFrameMaterial,'AHVAZ_OSM_COMMERCIAL_ENTRY_FRAMES',heightGrid);if(entryFrames)group.add(entryFrames);
        const entryHandles=makeFacadeDetails(THREE,entryTransforms.filter(item=>item.kind==='handle'),shopDoorHandleMaterial,'AHVAZ_OSM_COMMERCIAL_ENTRY_HANDLES',heightGrid);if(entryHandles)group.add(entryHandles);
        const awningTransforms=commercialFronts.map(item=>({x:item.awningX,y:item.awningY,z:item.awningZ,yaw:item.awningYaw,width:item.awningWidth,height:item.awningHeight,depth:item.awningDepth}));
        const awnings=makeFacadeDetails(THREE,awningTransforms,awningMaterial,'AHVAZ_OSM_COMMERCIAL_AWNINGS',heightGrid);if(awnings)group.add(awnings);
        const signTransforms=buildCommercialSignTransforms(chunk.buildings||[],{maxTotal:500});
        const signPanels=makeFacadeDetails(THREE,signTransforms,shopSignMaterial,'AHVAZ_OSM_COMMERCIAL_SIGN_PANELS',heightGrid);if(signPanels)group.add(signPanels);
        group.userData.facadeWindowInstances=windows?.count||windows?.userData?.instanceCount||0;
        group.userData.facadeDoorInstances=doors?.count||doors?.userData?.instanceCount||0;
        group.userData.roofParapetInstances=parapets?.count||parapets?.userData?.instanceCount||0;
        group.userData.balconyInstances=balconies?.children?.[0]?.count||balconies?.children?.[0]?.userData?.instanceCount||0;
        group.userData.rooftopWaterTankInstances=rooftopTanks?.userData?.instanceCount||0;
        group.userData.acUnitInstances=acUnits?.count||acUnits?.userData?.instanceCount||0;
        group.userData.commercialFrontInstances=shopWindows?.count||shopWindows?.userData?.instanceCount||0;
        group.userData.commercialFrameInstances=shopFrames?.count||shopFrames?.userData?.instanceCount||0;
        group.userData.commercialEntryInstances=entryGlass?.count||entryGlass?.userData?.instanceCount||0;
        group.userData.awningInstances=awnings?.count||awnings?.userData?.instanceCount||0;
        group.userData.commercialSignInstances=signPanels?.count||signPanels?.userData?.instanceCount||0;
        group.userData.buildingMeshes=group.children.filter(child=>child.name.startsWith('AHVAZ_OSM_BUILDING_')).length;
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
    onProgress({status:'ready',centerChunk:next,visibleChunks:wanted.size,cachedChunks:cache.size,collisionFootprints:activeFootprints.length,facadeWindowInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.facadeWindowInstances||0),0),facadeDoorInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.facadeDoorInstances||0),0),roofParapetInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.roofParapetInstances||0),0),balconyInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.balconyInstances||0),0),rooftopWaterTankInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.rooftopWaterTankInstances||0),0),acUnitInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.acUnitInstances||0),0),commercialFrontInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.commercialFrontInstances||0),0),commercialFrameInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.commercialFrameInstances||0),0),commercialEntryInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.commercialEntryInstances||0),0),awningInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.awningInstances||0),0),commercialSignInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.commercialSignInstances||0),0),buildingMeshes:[...cache.values()].reduce((sum,group)=>sum+(group.userData.buildingMeshes||0),0)});
    return true;
  }
  function setExteriorVisible(visible){for(const group of cache.values())group.visible=Boolean(visible);}
  function destroy(){for(const group of cache.values()){group.traverse(o=>{if(o.geometry)o.geometry.dispose();});group.parent?.remove(group);}cache.clear();material.dispose();windowMaterial.dispose();doorMaterial.dispose();roofMaterial.dispose();balconyMaterial.dispose();balconyRailMaterial.dispose();acMaterial.dispose();storefrontMaterial.dispose();awningMaterial.dispose();shopSignMaterial.dispose();shopFrameMaterial.dispose();shopDoorGlassMaterial.dispose();shopDoorHandleMaterial.dispose();tankMaterial.dispose();tankCapMaterial.dispose();}
  onProgress({status:'loaded',...stats});
  return {stats,update,destroy,setExteriorVisible,findNearestBuilding(point,options={}){return findNearestAhvazBuilding(data.chunks,point,options);},get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;},get footprints(){return activeFootprints;}};
}
