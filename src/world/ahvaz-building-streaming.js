import {AHVAZ_BUILDING_CONFIG,getAhvazBuildingChunkKey} from './ahvaz-building-data.js';
import { buildFacadeWindowTransforms, buildFacadeDoorTransforms, buildRoofParapetTransforms, buildFacadeWindowFrameTransforms, buildShopAwningTransforms, buildShopStorefrontTransforms, buildShopSignTransforms, getFacadeMaterialTint } from './building-facades.js';
import { sampleTerrainHeight } from './terrain-heightfield.js';

function makeBuildingMesh(THREE,building,material,heightGrid){
  const points=building.points||[];if(points.length<4)return null;
  const shape=new THREE.Shape();shape.moveTo(points[0][0],-points[0][1]);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],-points[i][1]);
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:Math.max(2.5,Number(building.height)||3.4),bevelEnabled:false,curveSegments:1});
  geometry.rotateX(-Math.PI/2);geometry.computeVertexNormals();
  const hash=String(building.id||'').split('').reduce((value,char)=>(value*31+char.charCodeAt(0))>>>0,2166136261);
  const variation=.88+((hash>>>8)%1000)/1000*.16;
  const tint=getFacadeMaterialTint(building);
  const colors=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3){colors[i]=variation*tint.r;colors[i+1]=variation*tint.g*(.97+((hash>>>4)%7)/100);colors[i+2]=variation*tint.b*(.92+((hash>>>12)%9)/100);}
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geometry,material);
   if(heightGrid){const center=points.reduce((sum,point)=>({x:sum.x+point[0]/points.length,z:sum.z+point[1]/points.length}),{x:0,z:0});mesh.position.y=sampleTerrainHeight(heightGrid,center.x,center.z)??0;}
   mesh.name='AHVAZ_OSM_BUILDING_'+building.id;
  mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData={osmId:building.id,heightEstimated:!!building.heightEstimated,tags:building.tags||{}};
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
    maxTotal:5000,
    heightAt:(x,z)=>heightGrid?sampleTerrainHeight(heightGrid,x,z)??0:0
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
  mesh.userData={instanceCount:transforms.length,flatRoofDetail:true};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}


function makeFacadeWindowFrames(THREE,buildings,material,heightGrid){
  const transforms=buildFacadeWindowFrameTransforms(buildings,{maxTotal:6000});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,transforms.length);
  mesh.name='AHVAZ_OSM_FACADE_WINDOW_FRAMES';
  const dummy=new THREE.Object3D();
  transforms.forEach((frame,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,frame.x,frame.z)??0):0;
    dummy.position.set(frame.x,frame.y+ground,frame.z);
    dummy.rotation.set(0,frame.yaw,0);
    dummy.scale.set(frame.width,frame.height,frame.depth);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}

function makeShopAwnings(THREE,buildings,material,heightGrid){
  const transforms=buildShopAwningTransforms(buildings,{maxTotal:500});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,transforms.length);
  mesh.name='AHVAZ_OSM_SHOP_AWNINGS';
  const dummy=new THREE.Object3D();
  transforms.forEach((awning,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,awning.x,awning.z)??0):0;
    dummy.position.set(awning.x,awning.y+ground,awning.z);
    dummy.rotation.set(0,awning.yaw,0);
    dummy.scale.set(awning.width,awning.thickness,awning.depth);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length,mappedCommercialOnly:true};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}


function makeShopStorefronts(THREE,buildings,material,heightGrid){
  const transforms=buildShopStorefrontTransforms(buildings,{maxTotal:400});
  if(!transforms.length||!THREE.InstancedMesh)return null;
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,transforms.length);
  mesh.name='AHVAZ_OSM_SHOP_STOREFRONTS';
  const dummy=new THREE.Object3D();
  transforms.forEach((front,index)=>{
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,front.x,front.z)??0):0;
    dummy.position.set(front.x,front.y+ground,front.z);
    dummy.rotation.set(0,front.yaw,0);
    dummy.scale.set(front.width,front.height,front.depth);
    dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;
  mesh.userData={instanceCount:transforms.length,mappedShopsOnly:true};
  mesh.castShadow=false;mesh.receiveShadow=false;
  return mesh;
}

function makeShopSigns(THREE,buildings,boardMaterial,heightGrid){
  const signs=buildShopSignTransforms(buildings,{maxTotal:250});
  if(!signs.length)return null;
  const group=new THREE.Group();
  group.name='AHVAZ_OSM_SHOP_SIGNBOARDS';
  for(const sign of signs){
    const ground=heightGrid?(sampleTerrainHeight(heightGrid,sign.x,sign.z)??0):0;
    const board=new THREE.Mesh(new THREE.BoxGeometry(sign.width,sign.height,sign.depth),boardMaterial);
    board.position.set(sign.x,sign.y+ground,sign.z);
    board.rotation.set(0,sign.yaw,0);
    board.castShadow=false;board.receiveShadow=false;
    group.add(board);
    if(!sign.label||typeof document==='undefined'||!THREE.CanvasTexture||!THREE.PlaneGeometry)continue;
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=192;
    const context=canvas.getContext('2d');
    if(!context)continue;
    context.clearRect(0,0,canvas.width,canvas.height);
    context.direction='rtl';
    context.textAlign='center';
    context.textBaseline='middle';
    let fontSize=76;
    context.font='bold '+fontSize+'px Tahoma, Arial, sans-serif';
    while(fontSize>28&&context.measureText(sign.label).width>canvas.width-48){
      fontSize-=4;
      context.font='bold '+fontSize+'px Tahoma, Arial, sans-serif';
    }
    context.fillStyle='#fff4dc';
    context.shadowColor='rgba(0,0,0,.4)';
    context.shadowBlur=5;
    context.fillText(sign.label,canvas.width/2,canvas.height/2,canvas.width-48);
    const texture=new THREE.CanvasTexture(canvas);
    if(THREE.SRGBColorSpace!==undefined)texture.colorSpace=THREE.SRGBColorSpace;
    const textMaterial=new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    const text=new THREE.Mesh(new THREE.PlaneGeometry(sign.width*.88,sign.height*.68),textMaterial);
    const frontOffset=sign.depth/2+.012;
    text.position.set(sign.x+Math.sin(sign.yaw)*frontOffset,sign.y+ground,sign.z+Math.cos(sign.yaw)*frontOffset);
    text.rotation.set(0,sign.yaw,0);
    text.userData.ownsMaterial=true;
    group.add(text);
  }
  group.userData={instanceCount:signs.length,mappedBusinessNames:true};
  return group;
}

function disposeChunkGroup(group){
  group.traverse(object=>{
    if(object.geometry)object.geometry.dispose();
    if(object.userData?.ownsMaterial&&object.material){
      const materials=Array.isArray(object.material)?object.material:[object.material];
      for(const owned of materials){
        if(owned.map)owned.map.dispose();
        owned.dispose();
      }
    }
  });
  group.parent?.remove(group);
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
  const parapetMaterial=new THREE.MeshStandardMaterial({color:0xb8a58d,roughness:.9,metalness:0});
  const frameMaterial=new THREE.MeshStandardMaterial({color:0xe1d2b9,roughness:.72,metalness:0});
  const awningMaterial=new THREE.MeshStandardMaterial({color:0xb75c3d,roughness:.82,metalness:0});
  const storefrontMaterial=new THREE.MeshStandardMaterial({color:0x537b83,roughness:.24,metalness:.08,transparent:true,opacity:.72,emissive:0x0b1c20,emissiveIntensity:.16});
  const signBoardMaterial=new THREE.MeshStandardMaterial({color:0x56372d,roughness:.76,metalness:0});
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
        const parapets=makeRoofParapets(THREE,chunk.buildings||[],parapetMaterial,heightGrid);if(parapets)group.add(parapets);
        const frames=makeFacadeWindowFrames(THREE,chunk.buildings||[],frameMaterial,heightGrid);if(frames)group.add(frames);
        const awnings=makeShopAwnings(THREE,chunk.buildings||[],awningMaterial,heightGrid);if(awnings)group.add(awnings);
        const storefronts=makeShopStorefronts(THREE,chunk.buildings||[],storefrontMaterial,heightGrid);if(storefronts)group.add(storefronts);
        const signs=makeShopSigns(THREE,chunk.buildings||[],signBoardMaterial,heightGrid);if(signs)group.add(signs);
        group.userData.facadeWindowInstances=windows?.count||windows?.userData?.instanceCount||0;
        group.userData.facadeDoorInstances=doors?.count||doors?.userData?.instanceCount||0;
        group.userData.roofParapetInstances=parapets?.count||parapets?.userData?.instanceCount||0;
        group.userData.windowFrameInstances=frames?.count||frames?.userData?.instanceCount||0;
        group.userData.shopAwningInstances=awnings?.count||awnings?.userData?.instanceCount||0;
        group.userData.shopStorefrontInstances=storefronts?.count||storefronts?.userData?.instanceCount||0;
        group.userData.shopSignboards=signs?.userData?.instanceCount||0;
        group.userData.buildingMeshes=group.children.filter(child=>child.name.startsWith('AHVAZ_OSM_BUILDING_')).length;
        scene.add(group);cache.set(key,group);
      }
      group.visible=true;
    }
    for(const [key,group] of cache){
      if(wanted.has(key))continue;group.visible=false;
      const [x0,z0]=key.split(':').map(Number);
      if(Math.abs(x0-cx)>cacheRadiusChunks||Math.abs(z0-cz)>cacheRadiusChunks){disposeChunkGroup(group);cache.delete(key);}
    }
    activeFootprints=nextFootprints;
    onProgress({status:'ready',centerChunk:next,visibleChunks:wanted.size,cachedChunks:cache.size,collisionFootprints:activeFootprints.length,facadeWindowInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.facadeWindowInstances||0),0),facadeDoorInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.facadeDoorInstances||0),0),roofParapetInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.roofParapetInstances||0),0),windowFrameInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.windowFrameInstances||0),0),shopAwningInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.shopAwningInstances||0),0),shopStorefrontInstances:[...cache.values()].reduce((sum,group)=>sum+(group.userData.shopStorefrontInstances||0),0),shopSignboards:[...cache.values()].reduce((sum,group)=>sum+(group.userData.shopSignboards||0),0),buildingMeshes:[...cache.values()].reduce((sum,group)=>sum+(group.userData.buildingMeshes||0),0)});
    return true;
  }
  function setExteriorVisible(visible){for(const group of cache.values())group.visible=Boolean(visible);}
  function destroy(){for(const group of cache.values())disposeChunkGroup(group);cache.clear();material.dispose();windowMaterial.dispose();doorMaterial.dispose();parapetMaterial.dispose();frameMaterial.dispose();awningMaterial.dispose();storefrontMaterial.dispose();signBoardMaterial.dispose();}
  onProgress({status:'loaded',...stats});
  return {stats,update,destroy,setExteriorVisible,get centerChunk(){return centerKey;},get cachedChunkCount(){return cache.size;},get footprints(){return activeFootprints;}};
}
