import { buildAhvazParkPalmTransforms } from './park-vegetation.js';
import { buildAhvazMappedTreeTransforms } from './mapped-tree-vegetation.js';
import { buildAhvazBusStopTransforms } from './bus-stop-structures.js';
import { buildAhvazStreetLightTransforms } from './street-furniture.js';
import { buildAhvazUrbanFurnitureTransforms } from './urban-furniture.js';
import { buildAhvazRiverbankGeometry } from './riverbank-geometry.js';
import { buildMappedBridgeDeckGeometry } from './bridge-deck-geometry.js';
import { buildCommercialSignTransforms } from './building-facades.js';
import { getAhvazRoadSpeedLimitKmh } from './ahvaz-road-data.js';
import { sampleTerrainRibbonHeights, sampleTerrainHeight, conformFlatVerticesToTerrain } from './terrain-heightfield.js';
// Exact, data-driven Ahvaz street network and building footprints.
// Geometry is positioned directly from OpenStreetMap coordinates (ODbL 1.0).
export const AHVAZ_OSM_CONFIG = Object.freeze({
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  radiusMeters: 1200, // active OSM request radius; request adjacent chunks for wider coverage
  worldSizeMeters: 20000,
  chunkSizeMeters: 1000,
  endpoints: Object.freeze([
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ])
});

export function getAhvazOsmBounds(radius = AHVAZ_OSM_CONFIG.radiusMeters, center = AHVAZ_OSM_CONFIG.center) {
  const latDelta = radius / 111320;
  const lonDelta = radius / (111320 * Math.cos(center.lat * Math.PI / 180));
  return { south: center.lat - latDelta, north: center.lat + latDelta, west: center.lon - lonDelta, east: center.lon + lonDelta };
}

export function getAhvazWorldBounds(center = AHVAZ_OSM_CONFIG.center) {
  return getAhvazOsmBounds(AHVAZ_OSM_CONFIG.worldSizeMeters / 2, center);
}

export function getAhvazChunkBounds(chunkX, chunkZ, chunkSize = AHVAZ_OSM_CONFIG.chunkSizeMeters, center = AHVAZ_OSM_CONFIG.center) {
  if (!Number.isInteger(chunkX) || !Number.isInteger(chunkZ)) throw new TypeError('Chunk coordinates must be integers.');
  if (!Number.isFinite(chunkSize) || chunkSize <= 0) throw new RangeError('Chunk size must be positive.');
  const halfWorld = AHVAZ_OSM_CONFIG.worldSizeMeters / 2;
  const minIndex = -Math.ceil(halfWorld / chunkSize);
  const maxIndex = Math.ceil(halfWorld / chunkSize) - 1;
  if (chunkX < minIndex || chunkX > maxIndex || chunkZ < minIndex || chunkZ > maxIndex) return null;
  const southMeters = chunkZ * chunkSize;
  const northMeters = southMeters + chunkSize;
  const westMeters = chunkX * chunkSize;
  const eastMeters = westMeters + chunkSize;
  const metersPerLon = 111320 * Math.cos(center.lat * Math.PI / 180);
  return {
    south: center.lat + southMeters / 111320,
    north: center.lat + northMeters / 111320,
    west: center.lon + westMeters / metersPerLon,
    east: center.lon + eastMeters / metersPerLon
  };
}

export function getAhvazChunkKey(chunkX, chunkZ) {
  return chunkX + ':' + chunkZ;
}

export function localizeOsmCoordinate(lat, lon, center = AHVAZ_OSM_CONFIG.center) {
  const metersPerLat = 111320;
  const metersPerLon = metersPerLat * Math.cos(center.lat * Math.PI / 180);
  return { x: (lon - center.lon) * metersPerLon, z: (lat - center.lat) * metersPerLat };
}

export function getAhvazWaterwayWidth(way={}) {
  const raw=String(way.tags?.width||way.width||'').trim().toLowerCase();
  const explicit=Number.parseFloat(raw.replace(',', '.'));
  if(Number.isFinite(explicit)&&explicit>=1&&explicit<=1200){
    return /ft|feet|foot|['′]/.test(raw)?explicit*.3048:explicit;
  }
  const kind=String(way.tags?.waterway||'').toLowerCase();
  if(kind==='river')return 140;
  if(kind==='canal')return 18;
  if(kind==='stream')return 4.5;
  if(kind==='drain')return 2.5;
  if(kind==='ditch')return 1.8;
  return 5.5;
}

export function roadWidthForClass(highway) {
  const widths = {
    motorway: 14, trunk: 12, primary: 10, secondary: 8,
    tertiary: 6, residential: 4.5, unclassified: 4,
    living_street: 4, service: 3, pedestrian: 3,
    footway: 1.5, path: 1.5, cycleway: 1.8
  };
  return widths[highway] || 3.5;
}

export function roadWidthForWay(way) {
  const tagged=Number.parseFloat(String(way?.tags?.width||'').replace(/[^0-9.]/g,''));
  if(Number.isFinite(tagged)&&tagged>=2&&tagged<=35)return tagged;
  const lanes=Number.parseInt(way?.tags?.lanes||'',10);
  if(Number.isFinite(lanes)&&lanes>=1&&lanes<=10)return Math.max(3,lanes*3.15);
  return roadWidthForClass(way?.tags?.highway);
}

export function buildOverpassQuery(bounds) {
  const box = `(${bounds.south},${bounds.west},${bounds.north},${bounds.east})`;
  return `[out:json][timeout:60];
(
  way["highway"]${box};
  way["building"]${box};
  way["building:part"]${box};
  way["shop"]${box};
  way["amenity"]${box};
  way["office"]${box};
  way["craft"]${box};
  way["waterway"]${box};
  way["natural"="water"]${box};
  way["leisure"="park"]${box};
  way["landuse"~"grass|forest|recreation_ground"]${box};
  node["shop"]${box};
  node["amenity"]${box};
  node["office"]${box};
  node["craft"]${box};
  node["natural"="tree"]${box};
  node["highway"="crossing"]${box};
  node["highway"="traffic_signals"]${box};
  node["highway"="bus_stop"]${box};
  node["public_transport"="platform"]${box};
);
out body;
>;
out skel qt;`;
}

export function pointInOsmPolygon(point, polygon, boundaryTolerance = 0.8) {
  let inside = false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i], b=polygon[j];
    const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
    if(len2>0){
      const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/len2));
      if(Math.hypot(point.x-(a.x+t*dx),point.z-(a.z+t*dz))<boundaryTolerance)return true;
    }
    const crosses=((a.z>point.z)!==(b.z>point.z)) &&
      (point.x < (b.x-a.x)*(point.z-a.z)/(b.z-a.z+Number.EPSILON)+a.x);
    if(crosses) inside=!inside;
  }
  return inside;
}

export function isBlockedByFootprints(point, footprints, clearance = 0.65) {
  for (const footprint of footprints || []) {
    const polygon = footprint.points || footprint;
    if (!Array.isArray(polygon) || polygon.length < 3) continue;
    const safeClearance = Number.isFinite(clearance) ? Math.max(0.05, clearance) : 0.65;
    if (pointInOsmPolygon(point, polygon, safeClearance)) return true;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const dx = b.x-a.x, dz = b.z-a.z, length2 = dx*dx+dz*dz;
      if (length2 < 0.0001) continue;
      const t = Math.max(0, Math.min(1, ((point.x-a.x)*dx+(point.z-a.z)*dz)/length2));
      if (Math.hypot(point.x-(a.x+t*dx), point.z-(a.z+t*dz)) < safeClearance) return true;
    }
  }
  return false;
}

export function polygonCentroid(points) {
  if (!points.length) return {x:0,z:0};
  let area2=0,cx=0,cz=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const cross=a.x*b.z-b.x*a.z;
    area2+=cross;cx+=(a.x+b.x)*cross;cz+=(a.z+b.z)*cross;
  }
  if(Math.abs(area2)<1e-6){
    return points.reduce((p,v)=>({x:p.x+v.x/points.length,z:p.z+v.z/points.length}),{x:0,z:0});
  }
  return {x:cx/(3*area2),z:cz/(3*area2)};
}

export function classifyOsmBuilding(tags={}) {
  const kind=String(tags.building||tags['building:part']||'yes').toLowerCase();
  if(['house','detached','semidetached_house','terrace','bungalow','cabin'].includes(kind)) return 'house';
  if(['retail','commercial','kiosk','supermarket','hotel','office'].includes(kind) || tags.shop || tags.amenity || tags.office) return 'commercial';
  if(['apartments','residential','dormitory','hotel'].includes(kind)) return 'residential';
  return 'building';
}

export function buildRoadNetwork(roads, nodes) {
  const graphNodes = new Map();
  const edgeKeys = new Set();
  const ensureNode = id => {
    if (!graphNodes.has(id)) {
      const source = nodes.get(id);
      if (!source) return null;
      const point = localizeOsmCoordinate(source.lat, source.lon);
      graphNodes.set(id, { id: String(id), x: point.x, z: point.z, edges: [] });
    }
    return graphNodes.get(id);
  };
  for (const way of roads || []) {
    const ids = way.nodes || [];
    for (let i = 0; i < ids.length - 1; i++) {
      const a = ensureNode(ids[i]), b = ensureNode(ids[i + 1]);
      if (!a || !b || a.id === b.id) continue;
      const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
      if (edgeKeys.has(key)) continue;
      edgeKeys.add(key);
      const cost = Math.hypot(a.x - b.x, a.z - b.z);
      if (cost < 0.1) continue;
      const speedLimitKmh = getAhvazRoadSpeedLimitKmh(way.tags || {});
      a.edges.push({ id: b.id, cost, speedLimitKmh });
      b.edges.push({ id: a.id, cost, speedLimitKmh });
    }
  }
  const pois = [...(nodes || new Map()).values()]
    .filter(node => node.tags && (node.tags.shop || node.tags.amenity || node.tags.office || node.tags.craft||node.tags.highway==='bus_stop'||node.tags.public_transport==='platform'))
    .map(node => {
      const point = localizeOsmCoordinate(node.lat, node.lon);
      return { id: String(node.id), x: point.x, z: point.z, tags: { ...node.tags } };
    });
  return { nodes: [...graphNodes.values()], pois, edgeCount: edgeKeys.size };
}

function wayCoordinates(way,nodes) {
  return (way.nodes||[]).map(id=>nodes.get(id)).filter(Boolean)
    .map(node=>localizeOsmCoordinate(node.lat,node.lon));
}
function isClosedFootprint(way) {
  return (way.nodes||[]).length>=4 && way.nodes[0]===way.nodes[way.nodes.length-1];
}
function isMappedBuildingFootprint(way) {
  if(way.tags?.building||way.tags?.['building:part']||way.tags?.shop||way.tags?.office)return true;
  return /^(restaurant|cafe|bank|pharmacy|school|clinic|hospital|fast_food|fuel|cinema|theatre|library|university|place_of_worship)$/.test(way.tags?.amenity||'');
}
function parseBuildingHeight(tags={}) {
  const explicit=Number.parseFloat(String(tags.height||'').replace(/[^0-9.]/g,''));
  if(Number.isFinite(explicit)&&explicit>=3&&explicit<=120)return explicit;
  const levels=Number.parseFloat(tags['building:levels']||tags.levels||'');
  if(Number.isFinite(levels)&&levels>=1&&levels<=35)return Math.max(3.2,levels*3.1);
  const kind=classifyOsmBuilding(tags);
  return kind==='house'?4.8:kind==='commercial'?5.8:7;
}
function makeMesh(THREE,scene,geometry,material,name) {
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;
}
function makeRibbon(THREE,scene,ways,nodes,material,widthForWay,name,elevation=0.045,offsetForWay=()=>0,heightAt=null) {
  const vertices=[],uvs=[],indices=[];
  for(const way of ways){
    const points=wayCoordinates(way,nodes);
    if(points.length<2)continue;
    const half=widthForWay(way)/2,offset=offsetForWay(way);
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len<.2)continue;
      const nx=-dz/len,nz=dx/len;
      const ox=nx*offset,oz=nz*offset,px=nx*half,pz=nz*half,base=vertices.length/3;
      const quadPoints=[
        {x:a.x+ox+px,z:a.z+oz+pz},{x:a.x+ox-px,z:a.z+oz-pz},
        {x:b.x+ox-px,z:b.z+oz-pz},{x:b.x+ox+px,z:b.z+oz+pz}
      ];
      const sampled=heightAt?heightAt(quadPoints,elevation):null;
      if(heightAt&&(!sampled||sampled.length!==4||sampled.some(value=>!Number.isFinite(value))))continue;
      const ys=heightAt?sampled:[elevation,elevation,elevation,elevation];
      vertices.push(quadPoints[0].x,ys[0],quadPoints[0].z,quadPoints[1].x,ys[1],quadPoints[1].z,
        quadPoints[2].x,ys[2],quadPoints[2].z,quadPoints[3].x,ys[3],quadPoints[3].z);
      const tileLength=len/6,tileWidth=Math.max(.15,(half*2)/6);
      uvs.push(0,0,0,tileWidth,tileLength,tileWidth,tileLength,0);
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  if(!indices.length)return 0;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;scene.add(mesh);
  return indices.length/6;
}
function pushQuad(vertices,indices,a,b,halfWidth,y=.09) {
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  if(len<.05)return;
  const px=-dz/len*halfWidth,pz=dx/len*halfWidth,base=vertices.length/3;
  vertices.push(a.x+px,y,a.z+pz,a.x-px,y,a.z-pz,b.x-px,y,b.z-pz,b.x+px,y,b.z+pz);
  indices.push(base,base+1,base+2,base,base+2,base+3);
}
function makeRoadMarkings(THREE,scene,roads,nodes,material) {
  const vertices=[],indices=[];
  for(const way of roads){
    const kind=way.tags?.highway||'';
    const width=roadWidthForWay(way);
    if(width<5.5 || ['footway','path','cycleway','pedestrian','service'].includes(kind))continue;
    const pts=wayCoordinates(way,nodes);
    for(let i=0;i<pts.length-1;i++){
      const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len<2)continue;
      const ux=dx/len,uz=dz/len;
      // Broken centre line, aligned with the actual OSM road segment.
      if(!['motorway','trunk'].includes(kind)){
        for(let d=0;d<len;d+=8){
          const end=Math.min(len,d+3.2);
          pushQuad(vertices,indices,{x:a.x+ux*d,z:a.z+uz*d},{x:a.x+ux*end,z:a.z+uz*end},.055,.085);
        }
      }
      // Edge lines only on wider primary roads.
      if(width>=9){
        const nx=-uz,nz=ux;
        for(const side of [-1,1]){
          const off=side*(width/2-.35);
          pushQuad(vertices,indices,{x:a.x+nx*off,z:a.z+nz*off},{x:b.x+nx*off,z:b.z+nz*off},.045,.086);
        }
      }
    }
  }
  if(!indices.length)return 0;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  makeMesh(THREE,scene,geometry,material,'AHVAZ_OSM_ROAD_MARKINGS');
  return indices.length/6;
}
function makeCrossingMarkings(THREE,scene,crossings,roads,nodes,material) {
  const vertices=[],indices=[];
  let count=0;
  for(const node of crossings){
    const p=localizeOsmCoordinate(node.lat,node.lon);
    let best=null;
    for(const way of roads){
      const pts=wayCoordinates(way,nodes);
      for(let i=0;i<pts.length-1;i++){
        const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
        if(len2<.1)continue;
        const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/len2));
        const q={x:a.x+t*dx,z:a.z+t*dz};
        const distance=Math.hypot(p.x-q.x,p.z-q.z);
        if(!best||distance<best.distance)best={distance,q,dx,dz,way};
      }
    }
    if(!best||best.distance>7)continue;
    const len=Math.hypot(best.dx,best.dz),tx=best.dx/len,tz=best.dz/len;
    const nx=-tz,nz=tx,width=Math.min(roadWidthForWay(best.way)*.72,7.5);
    for(let stripe=-3;stripe<=3;stripe++){
      const along=stripe*.78;
      const a={x:best.q.x+tx*along-nx*width/2,z:best.q.z+tz*along-nz*width/2};
      const b={x:best.q.x+tx*along+nx*width/2,z:best.q.z+tz*along+nz*width/2};
      pushQuad(vertices,indices,a,b,.12,.095);
    }
    count++;
  }
  if(indices.length){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    makeMesh(THREE,scene,geometry,material,'AHVAZ_OSM_CROSSWALKS');
  }
  return count;
}
function addMappedStreetTrees(THREE,scene,treeNodes,buildingRecords,terrainGrid=null){
  const mapped=treeNodes.map(node=>({id:node.id,...localizeOsmCoordinate(node.lat,node.lon),tags:node.tags||{}}));
  const footprints=buildingRecords.map(record=>record.points);
  const trees=buildAhvazMappedTreeTransforms(mapped,footprints,{
    maxTotal:900,buildingClearance:1.6,
    heightAt:terrainGrid?point=>sampleTerrainHeight(terrainGrid,point.x,point.z):null
  });
  if(!trees.length||!THREE.InstancedMesh)return {count:0,trees:[]};
  const trunkMaterial=new THREE.MeshStandardMaterial({color:0x725039,roughness:.94});
  const crownMaterial=new THREE.MeshStandardMaterial({color:0x397044,roughness:.9});
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.18,1,7),trunkMaterial,trees.length);
  const broadleaf=trees.filter(tree=>tree.kind==='broadleaf');
  const palms=trees.filter(tree=>tree.kind==='palm');
  const crowns=broadleaf.length?new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),crownMaterial,broadleaf.length):null;
  const fronds=palms.length?new THREE.InstancedMesh(new THREE.BoxGeometry(.16,.12,2.4),crownMaterial,palms.length*6):null;
  const dummy=new THREE.Object3D();
  trees.forEach((tree,index)=>{
    const trunkHeight=tree.height*(tree.kind==='palm'?.78:.66);
    dummy.position.set(tree.x,tree.baseY+trunkHeight/2,tree.z);
    dummy.rotation.set(0,0,0);dummy.scale.set(1,trunkHeight,1);dummy.updateMatrix();trunk.setMatrixAt(index,dummy.matrix);
  });
  broadleaf.forEach((tree,index)=>{
    const crownY=tree.baseY+tree.height*.78;
    dummy.position.set(tree.x,crownY,tree.z);
    dummy.scale.set(tree.crownRadius,tree.crownRadius*.88,tree.crownRadius);
    dummy.rotation.set(0,tree.yaw,0);dummy.updateMatrix();crowns.setMatrixAt(index,dummy.matrix);
  });
  palms.forEach((tree,index)=>{
    for(let leaf=0;leaf<6;leaf++){
      const angle=tree.yaw+leaf*Math.PI/3;
      dummy.position.set(tree.x+Math.sin(angle)*.58,tree.baseY+tree.height*.88,tree.z+Math.cos(angle)*.58);
      dummy.rotation.set(-.42,angle,0);dummy.scale.set(1,1,tree.crownRadius);
      dummy.updateMatrix();fronds.setMatrixAt(index*6+leaf,dummy.matrix);
    }
  });
  for(const mesh of [trunk,crowns,fronds])if(mesh){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;}
  trunk.name='AHVAZ_OSM_MAPPED_TREE_TRUNKS';
  if(crowns)crowns.name='AHVAZ_OSM_MAPPED_TREE_CROWNS';
  if(fronds)fronds.name='AHVAZ_OSM_MAPPED_PALM_FRONDS';
  scene.add(trunk);if(crowns)scene.add(crowns);if(fronds)scene.add(fronds);
  return {count:trees.length,trees};
}
function addParkPalmTrees(THREE,scene,parks,nodes,buildingRecords,terrainGrid=null){
  const polygons=parks.map(way=>({id:String(way.id),points:wayCoordinates(way,nodes)}));
  const footprints=buildingRecords.map(record=>record.points);
  const trees=buildAhvazParkPalmTransforms(polygons,footprints,{maxTotal:320,maxPerPark:80,spacing:16,
    heightAt:terrainGrid?point=>sampleTerrainHeight(terrainGrid,point.x,point.z):null});
  if(!trees.length||!THREE.InstancedMesh)return 0;
  const trunkMaterial=new THREE.MeshStandardMaterial({color:0x765035,roughness:.96});
  const leafMaterial=new THREE.MeshStandardMaterial({color:0x3d7040,roughness:.88});
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.22,1,7),trunkMaterial,trees.length);
  const fronds=new THREE.InstancedMesh(new THREE.BoxGeometry(.17,.11,3.5),leafMaterial,trees.length*6);
  const dummy=new THREE.Object3D();
  trees.forEach((tree,index)=>{
    dummy.position.set(tree.x,tree.baseY+tree.height/2,tree.z);dummy.scale.set(1,tree.height,1);dummy.rotation.set(0,0,0);dummy.updateMatrix();trunks.setMatrixAt(index,dummy.matrix);
    for(let leaf=0;leaf<6;leaf++){
      const angle=tree.yaw+leaf*Math.PI/3;
      dummy.position.set(tree.x+Math.sin(angle)*.88,tree.baseY+tree.height+.22,tree.z+Math.cos(angle)*.88);
      dummy.rotation.set(-.48,angle,0);dummy.scale.set(1,1,.9+(leaf%2)*.12);dummy.updateMatrix();fronds.setMatrixAt(index*6+leaf,dummy.matrix);
    }
  });
  trunks.name='AHVAZ_OSM_PARK_PALM_TRUNKS';fronds.name='AHVAZ_OSM_PARK_PALM_FRONDS';
  trunks.castShadow=true;trunks.receiveShadow=true;fronds.castShadow=true;fronds.receiveShadow=true;
  scene.add(trunks,fronds);return trees.length;
}
function addBusStopShelters(THREE,scene,stops,roads,nodes){
  const segments=[];
  for(const way of roads){const points=wayCoordinates(way,nodes);for(let i=0;i<points.length-1;i++)segments.push({a:points[i],b:points[i+1]});}
  const points=stops.map(node=>({id:node.id,...localizeOsmCoordinate(node.lat,node.lon)}));
  const transforms=buildAhvazBusStopTransforms(points,segments,{maxTotal:160});
  const tagsById=new Map(stops.map(stop=>[String(stop.id),{...(stop.tags||{})}]));
  const records=transforms.map(transform=>({...transform,tags:tagsById.get(String(transform.id))||{}}));
  if(!transforms.length||!THREE.InstancedMesh)return {count:0,records};
  const roofMaterial=new THREE.MeshStandardMaterial({color:0x7d8588,metalness:.48,roughness:.5});
  const metalMaterial=new THREE.MeshStandardMaterial({color:0x454e52,metalness:.68,roughness:.42});
  const benchMaterial=new THREE.MeshStandardMaterial({color:0x806044,roughness:.82});
  const roof=new THREE.InstancedMesh(new THREE.BoxGeometry(3.6,.16,1.5),roofMaterial,transforms.length);
  const posts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.055,.065,2.45,6),metalMaterial,transforms.length*4);
  const seats=new THREE.InstancedMesh(new THREE.BoxGeometry(2.1,.16,.46),benchMaterial,transforms.length);
  const backs=new THREE.InstancedMesh(new THREE.BoxGeometry(2.1,.58,.1),benchMaterial,transforms.length);
  const dummy=new THREE.Object3D();
  const local=(t,x,z)=>({x:t.x+x*Math.cos(t.yaw)+z*Math.sin(t.yaw),z:t.z-x*Math.sin(t.yaw)+z*Math.cos(t.yaw)});
  transforms.forEach((t,i)=>{
    dummy.position.set(t.x,2.65,t.z);dummy.rotation.set(0,t.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();roof.setMatrixAt(i,dummy.matrix);
    let post=0;
    for(const x of [-1.55,1.55])for(const z of [-.58,.58]){
      const p=local(t,x,z);dummy.position.set(p.x,1.22,p.z);dummy.rotation.set(0,t.yaw,0);dummy.updateMatrix();posts.setMatrixAt(i*4+post++,dummy.matrix);
    }
    let p=local(t,0,.2);dummy.position.set(p.x,.53,p.z);dummy.rotation.set(0,t.yaw,0);dummy.updateMatrix();seats.setMatrixAt(i,dummy.matrix);
    p=local(t,0,.42);dummy.position.set(p.x,.88,p.z);dummy.rotation.set(0,t.yaw,0);dummy.updateMatrix();backs.setMatrixAt(i,dummy.matrix);
  });
  for(const mesh of [roof,posts,seats,backs]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;}
  roof.name='AHVAZ_OSM_BUS_STOP_ROOFS';posts.name='AHVAZ_OSM_BUS_STOP_SUPPORTS';seats.name='AHVAZ_OSM_BUS_STOP_BENCHES';backs.name='AHVAZ_OSM_BUS_STOP_BACKRESTS';
  scene.add(roof,posts,seats,backs);return {count:transforms.length,records};
}


function addMappedStreetLights(THREE,scene,roads,nodes,terrainGrid=null){
  const segments=[];
  for(const way of roads){
    const points=wayCoordinates(way,nodes);
    const tags=way.tags||{};
    const record={highway:tags.highway,width:roadWidthForWay(way),sidewalk:tags.sidewalk,lit:tags.lit,bridge:tags.bridge==='yes',tunnel:tags.tunnel==='yes'};
    for(let i=0;i<points.length-1;i++)segments.push({way:record,a:points[i],b:points[i+1]});
  }
  const lights=buildAhvazStreetLightTransforms(segments,{maxTotal:1200});
  if(!lights.length||!THREE.InstancedMesh)return 0;
  const poleMaterial=new THREE.MeshStandardMaterial({color:0x454c50,metalness:.72,roughness:.42});
  const armMaterial=new THREE.MeshStandardMaterial({color:0x596267,metalness:.65,roughness:.4});
  const lampMaterial=new THREE.MeshStandardMaterial({color:0xffe2a2,emissive:0xffbd63,emissiveIntensity:.7,roughness:.38});
  const poles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.065,.09,5.8,7),poleMaterial,lights.length);
  const arms=new THREE.InstancedMesh(new THREE.BoxGeometry(.09,.09,.92),armMaterial,lights.length);
  const heads=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.13,.62),lampMaterial,lights.length);
  const dummy=new THREE.Object3D();
  lights.forEach((light,i)=>{
    const ground=terrainGrid?sampleTerrainHeight(terrainGrid,light.x,light.z)??0:0;
    dummy.position.set(light.x,ground+light.height/2,light.z);dummy.rotation.set(0,light.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();poles.setMatrixAt(i,dummy.matrix);
    dummy.position.set(light.x,ground+light.height-.12,light.z);dummy.rotation.set(0,light.yaw,0);dummy.updateMatrix();arms.setMatrixAt(i,dummy.matrix);
    dummy.position.set(light.x,ground+light.height-.2,light.z+.35);dummy.rotation.set(0,light.yaw,0);dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);
  });
  for(const mesh of [poles,arms,heads]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;}
  poles.name='AHVAZ_OSM_STREET_LIGHT_POLES';arms.name='AHVAZ_OSM_STREET_LIGHT_ARMS';heads.name='AHVAZ_OSM_STREET_LIGHT_HEADS';
  scene.add(poles,arms,heads);
  return lights.length;
}


function addUrbanFurniture(THREE,scene,furnitureNodes,roads,parks,nodes,buildingRecords,terrainGrid=null){
  const roadSegments=[];
  for(const way of roads){
    const points=wayCoordinates(way,nodes);
    for(let i=0;i<points.length-1;i++)roadSegments.push({a:points[i],b:points[i+1]});
  }
  const parkPolygons=parks.map(way=>({id:String(way.id),points:wayCoordinates(way,nodes)}));
  const footprints=buildingRecords.map(record=>record.points);
  const mapped=furnitureNodes.map(node=>({id:node.id,...localizeOsmCoordinate(node.lat,node.lon),tags:node.tags||{}}));
  const transforms=buildAhvazUrbanFurnitureTransforms(mapped,roadSegments,parkPolygons,footprints,{
    maxTotal:850,maxPerType:400,buildingClearance:1.15,maxRoadDistance:26,
    heightAt:terrainGrid?point=>sampleTerrainHeight(terrainGrid,point.x,point.z):null
  });
  const benches=transforms.filter(item=>item.kind==='bench');
  const wasteBaskets=transforms.filter(item=>item.kind==='waste-basket');
  const recyclingBins=transforms.filter(item=>item.kind==='recycling-bin');
  if(!transforms.length||!THREE.InstancedMesh)return {benches:0,wasteBaskets:0,recyclingBins:0,records:[]};

  const wood=new THREE.MeshStandardMaterial({color:0x805d40,roughness:.88});
  const metal=new THREE.MeshStandardMaterial({color:0x41494d,metalness:.62,roughness:.48});
  const basketMaterial=new THREE.MeshStandardMaterial({color:0x626b6c,roughness:.82});
  const basketLidMaterial=new THREE.MeshStandardMaterial({color:0x343b3e,roughness:.72});
  const recycleMaterial=new THREE.MeshStandardMaterial({color:0x246e9c,roughness:.78});
  const recycleLidMaterial=new THREE.MeshStandardMaterial({color:0x164f78,roughness:.74});
  const labelMaterial=new THREE.MeshStandardMaterial({color:0xe5e8df,roughness:.8});
  const dummy=new THREE.Object3D();
  const local=(item,x,z)=>({
    x:item.x+x*Math.cos(item.yaw)+z*Math.sin(item.yaw),
    z:item.z-x*Math.sin(item.yaw)+z*Math.cos(item.yaw)
  });
  const place=(mesh,index,item,x,z,y)=>{
    const point=local(item,x,z);
    dummy.position.set(point.x,item.baseY+y,point.z);
    dummy.rotation.set(0,item.yaw,0);
    dummy.scale.set(1,1,1);
    dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);
  };
  const finish=(mesh,name)=>{
    mesh.name=name;mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  };

  if(benches.length){
    const seats=new THREE.InstancedMesh(new THREE.BoxGeometry(1.72,.075,.12),wood,benches.length*3);
    const backs=new THREE.InstancedMesh(new THREE.BoxGeometry(1.72,.085,.11),wood,benches.length*3);
    const legs=new THREE.InstancedMesh(new THREE.CylinderGeometry(.035,.045,.48,6),metal,benches.length*4);
    benches.forEach((item,index)=>{
      for(let slat=0;slat<3;slat++){
        const z=(slat-1)*.135;
        place(seats,index*3+slat,item,0,z,.49);
        place(backs,index*3+slat,item,0,-.235,.66+slat*.145);
      }
      let leg=0;
      for(const x of [-.65,.65])for(const z of [-.14,.14])place(legs,index*4+leg++,item,x,z,.24);
    });
    finish(seats,'AHVAZ_OSM_URBAN_BENCH_SEATS');
    finish(backs,'AHVAZ_OSM_URBAN_BENCH_BACKRESTS');
    finish(legs,'AHVAZ_OSM_URBAN_BENCH_LEGS');
  }
  if(wasteBaskets.length){
    const bodies=new THREE.InstancedMesh(new THREE.CylinderGeometry(.23,.27,.76,9),basketMaterial,wasteBaskets.length);
    const lids=new THREE.InstancedMesh(new THREE.CylinderGeometry(.26,.26,.06,9),basketLidMaterial,wasteBaskets.length);
    wasteBaskets.forEach((item,index)=>{
      place(bodies,index,item,0,0,.4);
      place(lids,index,item,0,0,.81);
    });
    finish(bodies,'AHVAZ_OSM_WASTE_BASKET_BODIES');
    finish(lids,'AHVAZ_OSM_WASTE_BASKET_LIDS');
  }
  if(recyclingBins.length){
    const bodies=new THREE.InstancedMesh(new THREE.BoxGeometry(.48,.82,.42),recycleMaterial,recyclingBins.length);
    const lids=new THREE.InstancedMesh(new THREE.BoxGeometry(.5,.07,.44),recycleLidMaterial,recyclingBins.length);
    const labels=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,.11,.018),labelMaterial,recyclingBins.length);
    recyclingBins.forEach((item,index)=>{
      place(bodies,index,item,0,0,.44);
      place(lids,index,item,0,0,.885);
      place(labels,index,item,0,.22,.57);
    });
    finish(bodies,'AHVAZ_OSM_RECYCLING_BIN_BODIES');
    finish(lids,'AHVAZ_OSM_RECYCLING_BIN_LIDS');
    finish(labels,'AHVAZ_OSM_RECYCLING_BIN_LABELS');
  }
  return {benches:benches.length,wasteBaskets:wasteBaskets.length,recyclingBins:recyclingBins.length,records:transforms};
}

function addMappedTrafficSignals(THREE,scene,signalNodes,roads,nodes,terrainGrid=null){
 const signals=[];
 for(const node of signalNodes||[]){
  const point=localizeOsmCoordinate(node.lat,node.lon);let nearest=null;
  for(const way of roads){if(!['primary','secondary','tertiary','residential','unclassified','living_street','road'].includes(String(way.tags?.highway||'')))continue;const pts=wayCoordinates(way,nodes);
   for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz;if(l2<.1)continue;const q=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.z-a.z)*dz)/l2)),distance=Math.hypot(point.x-a.x-q*dx,point.z-a.z-q*dz);if(!nearest||distance<nearest.distance)nearest={distance,dx,dz};}}
  if(!nearest||nearest.distance>9)continue;
  const yaw=Math.atan2(-nearest.dx,nearest.dz),ground=terrainGrid?sampleTerrainHeight(terrainGrid,point.x,point.z)??0:0,group=new THREE.Group();group.name='AHVAZ_OSM_TRAFFIC_SIGNAL_'+node.id;
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,3.2,7),new THREE.MeshStandardMaterial({color:0x343b40,metalness:.55,roughness:.5}));pole.position.set(point.x,ground+1.6,point.z);group.add(pole);
  const head=new THREE.Mesh(new THREE.BoxGeometry(.48,1.18,.42),new THREE.MeshStandardMaterial({color:0x20262b,metalness:.25,roughness:.55}));head.position.set(point.x+Math.sin(yaw)*.28,ground+3.15,point.z+Math.cos(yaw)*.28);head.rotation.y=yaw;group.add(head);
  const lights=[];for(let k=0;k<3;k++){const color=[0xff3030,0xffb52e,0x35d46b][k],material=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.08,roughness:.3}),bulb=new THREE.Mesh(new THREE.SphereGeometry(.125,8,7),material);bulb.position.set(point.x+Math.sin(yaw)*.51,ground+3.55-k*.39,point.z+Math.cos(yaw)*.51);group.add(bulb);lights.push(bulb);}
  group.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});scene.add(group);
  const id=String(node.id),hash=[...id].reduce((v,ch)=>(v*31+ch.charCodeAt(0))>>>0,7);signals.push({id,x:point.x,z:point.z,axisX:nearest.dx/Math.hypot(nearest.dx,nearest.dz),axisZ:nearest.dz/Math.hypot(nearest.dx,nearest.dz),phaseOffset:(hash%30000)/1000,lights,group});
 }
 return signals;
}

function addPolygon(THREE,scene,points,material,name,height=0,terrainGrid=null) {
  if(points.length<3)return false;
  const shape=new THREE.Shape();shape.moveTo(points[0].x,-points[0].z);
  for(let i=1;i<points.length;i++)shape.lineTo(points[i].x,-points[i].z);
  shape.closePath();
  const geometry=height>0?new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,curveSegments:1}):new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI/2);
  if(height===0&&terrainGrid){
    const position=geometry.getAttribute('position');
    const conformed=conformFlatVerticesToTerrain(position.array,terrainGrid);
    if(!conformed){geometry.dispose();return false;}
    position.array.set(conformed);position.needsUpdate=true;geometry.computeVertexNormals();
  }
  makeMesh(THREE,scene,geometry,material,name);
  return true;
}
function nearestRoadFrontage(points,roads,nodes) {
  const center=polygonCentroid(points);
  let nearest={distance:Infinity,point:null};
  for(const way of roads){
    const pts=wayCoordinates(way,nodes);
    for(let i=0;i<pts.length-1;i++){
      const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const length2=dx*dx+dz*dz;if(length2<.01)continue;
      const t=Math.max(0,Math.min(1,((center.x-a.x)*dx+(center.z-a.z)*dz)/length2));
      const q={x:a.x+t*dx,z:a.z+t*dz};
      const distance=Math.hypot(center.x-q.x,center.z-q.z);
      if(distance<nearest.distance)nearest={distance,point:q};
    }
  }
  if(!nearest.point)return null;
  let edgeBest=null;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
    const distance=Math.hypot(mid.x-nearest.point.x,mid.z-nearest.point.z);
    if(!edgeBest||distance<edgeBest.distance){
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len>.1){
        let nx=dz/len,nz=-dx/len;
        const toRoad={x:nearest.point.x-mid.x,z:nearest.point.z-mid.z};
        if(nx*toRoad.x+nz*toRoad.z<0){nx=-nx;nz=-nz;}
        edgeBest={distance,mid,nx,nz,length:len,angle:Math.atan2(nx,nz)};
      }
    }
  }
  return edgeBest;
}
function shopLabel(tags={}) {
  const value=String(tags.shop||tags.amenity||tags.office||tags.craft||'فروشگاه').toLowerCase();
  const labels={supermarket:'سوپرمارکت',convenience:'فروشگاه',bakery:'نانوایی',pharmacy:'داروخانه',
    restaurant:'رستوران',cafe:'کافه',clothes:'پوشاک',hairdresser:'آرایشگاه',butcher:'قصابی',
    greengrocer:'میوه‌فروشی',bank:'بانک',school:'مدرسه',clinic:'درمانگاه',hospital:'بیمارستان',
    university:'دانشگاه',fuel:'پمپ بنزین',library:'کتابخانه',place_of_worship:'عبادتگاه',
    fast_food:'فست‌فود',electronics:'لوازم الکترونیکی',mobile_phone:'موبایل',car_repair:'تعمیرگاه'};
  return labels[value]||'فروشگاه';
}
function addShopFront(THREE,scene,points,roads,nodes,tags,id,materials) {
  const front=nearestRoadFrontage(points,roads,nodes);
  if(!front||front.length<2.8)return false;
  const width=Math.min(front.length*.72,5.2),x=front.mid.x+front.nx*.16,z=front.mid.z+front.nz*.16;
  const glass=materials.glass||new THREE.MeshStandardMaterial({color:0x79a9b5,roughness:.2,metalness:.15});
  const dark=materials.dark||new THREE.MeshStandardMaterial({color:0x26343b,roughness:.55});
  const signMat=new THREE.MeshStandardMaterial({color:0x183e48,emissive:0x09252b,roughness:.55});
  const awningMaterial=new THREE.MeshStandardMaterial({color:0xc9a66b,roughness:.82});
  const stripeMaterials=[dark,awningMaterial];
  const stripeCount=6,stripeWidth=width/stripeCount;
  for(let stripe=0;stripe<stripeCount;stripe++){
    const band=new THREE.Mesh(new THREE.BoxGeometry(stripeWidth+.012,.3,.92),stripeMaterials[stripe%2]);
    const localX=(stripe-(stripeCount-1)/2)*stripeWidth;
    band.position.set(x+localX*Math.cos(front.angle),3.05,z-localX*Math.sin(front.angle));
    band.rotation.y=front.angle;band.castShadow=true;band.receiveShadow=true;
    band.name='AHVAZ_OSM_SHOP_AWNING_STRIPE_'+id+'_'+stripe;scene.add(band);
  }
  const supportMaterial=materials.metal||new THREE.MeshStandardMaterial({color:0x454e52,metalness:.62,roughness:.48});
  const supports=new THREE.InstancedMesh(new THREE.CylinderGeometry(.035,.045,1.05,6),supportMaterial,2);
  const supportDummy=new THREE.Object3D();
  for(let side=0;side<2;side++){
    const localX=(side===0?-1:1)*width*.43;
    supportDummy.position.set(x+localX*Math.cos(front.angle)+front.nx*.38,2.52,z-localX*Math.sin(front.angle)+front.nz*.38);
    supportDummy.rotation.set(0,0,0);supportDummy.updateMatrix();supports.setMatrixAt(side,supportDummy.matrix);
  }
  supports.instanceMatrix.needsUpdate=true;supports.castShadow=true;supports.receiveShadow=true;
  supports.name='AHVAZ_OSM_SHOP_AWNING_SUPPORTS_'+id;scene.add(supports);
  const windowMesh=new THREE.Mesh(new THREE.PlaneGeometry(width*.78,2.1),glass);
  windowMesh.position.set(x+front.nx*.06,1.48,z+front.nz*.06);
  windowMesh.rotation.y=front.angle;scene.add(windowMesh);
  const board=new THREE.Mesh(new THREE.BoxGeometry(width,.82,.16),signMat);
  board.position.set(x+front.nx*.13,4.05,z+front.nz*.13);board.rotation.y=front.angle;scene.add(board);
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=128;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#183e48';ctx.fillRect(0,0,768,128);
  ctx.fillStyle='#f6ead1';ctx.font='bold 58px Tahoma,Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(shopLabel(tags),384,66);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(width*.94,.68),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  sign.position.set(x+front.nx*.225,4.05,z+front.nz*.225);sign.rotation.y=front.angle;scene.add(sign);
  board.name='AHVAZ_OSM_SHOP_SIGN_'+id;
  return true;
}
function addBuildingWindows(THREE,scene,points,height,id,material) {
  if(height<4.8||points.length<3)return 0;
  const placements=[];
  for(let edge=0;edge<points.length;edge++){
    const a=points[edge],b=points[(edge+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    if(len<3.5)continue;
    const nx=dz/len,nz=-dx/len,columns=Math.max(1,Math.floor(len/3.3));
    const rows=Math.min(14,Math.max(1,Math.floor((height-2.1)/3.05)));
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const t=(col+.5)/columns;
      placements.push({x:a.x+dx*t+nx*.055,y:1.55+row*3.02,z:a.z+dz*t+nz*.055,angle:Math.atan2(nx,nz)});
    }
  }
  if(!placements.length)return 0;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.05,1.35),material,placements.length);
  mesh.name='AHVAZ_OSM_WINDOWS_'+id;
  const dummy=new THREE.Object3D();
  placements.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=p.angle;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=false;mesh.receiveShadow=true;scene.add(mesh);
  return placements.length;
}
function snapVehiclesToRoads(cars,roads,nodes) {
  let snapped=0;
  for(let index=0;index<(cars||[]).length;index++){
    const car=cars[index];let best=null;
    for(const way of roads){
      const pts=wayCoordinates(way,nodes);
      for(let i=0;i<pts.length-1;i++){
        const a=pts[i],b=pts[i+1],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
        if(len2<.1)continue;
        const t=Math.max(0,Math.min(1,((car.x-a.x)*dx+(car.z-a.z)*dz)/len2));
        const px=a.x+t*dx,pz=a.z+t*dz,dist=Math.hypot(car.x-px,car.z-pz);
        if(!best||dist<best.dist)best={dist,x:px,z:pz,dx,dz};
      }
    }
    if(!best||best.dist>95)continue;
    const len=Math.hypot(best.dx,best.dz),nx=-best.dz/len,nz=best.dx/len;
    const laneOffset=(index%2===0?1:-1)*Math.min(1.45,roadWidthForWay(best.way)*.24);
    car.x=best.x+nx*laneOffset;car.z=best.z+nz*laneOffset;
    car.angle=Math.atan2(-best.dz,best.dx);
    if(car.g){car.g.position.set(car.x,0,car.z);car.g.rotation.y=car.angle;}
    if(car.visual){car.visual.position.set(car.x,0,car.z);car.visual.rotation.y=car.angle;}
    snapped++;
  }
  return snapped;
}

async function fetchOsmData(query) {
  let lastError=null;
  for(const endpoint of AHVAZ_OSM_CONFIG.endpoints){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),65000);
    try{
      const response=await fetch(endpoint+'?data='+encodeURIComponent(query),{
        headers:{Accept:'application/json'},signal:controller.signal,cache:'force-cache'
      });
      if(!response.ok)throw new Error('OpenStreetMap query failed: HTTP '+response.status);
      const data=await response.json();
      if(data.remark)throw new Error(String(data.remark));
      if(!Array.isArray(data.elements))throw new Error('OpenStreetMap returned an invalid response.');
      return data.elements;
    }catch(error){lastError=error;}finally{clearTimeout(timeout);}
  }
  throw lastError||new Error('OpenStreetMap data is unavailable.');
}

export async function loadAhvazOsmWorld({THREE,scene,materials={},cars=[],bounds=getAhvazOsmBounds(),onProgress=()=>{},render={},terrainGrid=null}) {
  if(!THREE||!scene)return {ok:false,roads:0,buildings:0,houses:0,shops:0,parks:0,waterways:0};
  onProgress({status:'loading',bounds});
  const elements=await fetchOsmData(buildOverpassQuery(bounds));
  const nodes=new Map(),ways=[];
  for(const element of elements){
    if(element.type==='node'&&Number.isFinite(element.lat)&&Number.isFinite(element.lon))nodes.set(element.id,element);
    else if(element.type==='way')ways.push(element);
  }
  const roads=ways.filter(way=>way.tags?.highway);
  const roadNetwork=buildRoadNetwork(roads,nodes);
  const buildings=ways.filter(way=>isMappedBuildingFootprint(way)&&isClosedFootprint(way));
  const waterways=ways.filter(way=>way.tags?.waterway||way.tags?.natural==='water');
  const parks=ways.filter(way=>way.tags?.leisure==='park'||/^(grass|forest|recreation_ground)$/.test(way.tags?.landuse||''));
  const pois=[...nodes.values()].filter(node=>node.tags&&(node.tags.shop||node.tags.amenity||node.tags.office||node.tags.craft));
  const busStopNodes=[...nodes.values()].filter(node=>node.tags&&(node.tags.highway==='bus_stop'||node.tags.public_transport==='platform'));
  const mappedTreeNodes=[...nodes.values()].filter(node=>node.tags?.natural==='tree');
  const crossings=[...nodes.values()].filter(node=>node.tags?.highway==='crossing');
  const trafficSignalNodes=[...nodes.values()].filter(node=>node.tags?.highway==='traffic_signals');
  const buildingRecords=buildings.map(way=>({way,points:wayCoordinates(way,nodes),tags:{...way.tags},id:way.id}));
  for (const record of buildingRecords) {
    if (record.tags.shop || record.tags.amenity || record.tags.office || record.tags.craft) {
      const center = polygonCentroid(record.points);
      roadNetwork.pois.push({ id: 'way-' + record.id, x: center.x, z: center.z, tags: { ...record.tags } });
    }
  }
  for (const way of parks) {
    const points = wayCoordinates(way, nodes);
    if (points.length >= 3) {
      const center = polygonCentroid(points);
      roadNetwork.pois.push({ id: 'park-' + way.id, x: center.x, z: center.z, tags: { leisure: 'park', ...way.tags } });
    }
  }
  const shopByBuilding=new Map();
  for(const poi of pois){
    const point=localizeOsmCoordinate(poi.lat,poi.lon);
    let match=null,smallest=Infinity;
    for(const record of buildingRecords){
      if(record.points.length<3||!pointInOsmPolygon(point,record.points))continue;
      const center=polygonCentroid(record.points);
      const area=Math.abs(record.points.reduce((sum,p,i)=>{const q=record.points[(i+1)%record.points.length];return sum+p.x*q.z-q.x*p.z;},0));
      if(area<smallest){smallest=area;match=record;}
    }
    if(match)shopByBuilding.set(match.id,{...poi.tags});
  }
  for(const record of buildingRecords){
    if(record.tags.shop||record.tags.amenity||record.tags.office||record.tags.craft)shopByBuilding.set(record.id,record.tags);
  }

  const asphalt=materials.asphalt||new THREE.MeshStandardMaterial({color:0x343b40,roughness:.96,side:THREE.DoubleSide});
  asphalt.side=THREE.DoubleSide;
  const sidewalk=materials.sidewalk||new THREE.MeshStandardMaterial({color:0xaaa69c,roughness:.92,side:THREE.DoubleSide});
  const water=materials.water||new THREE.MeshStandardMaterial({color:0x287f91,roughness:.3,side:THREE.DoubleSide});
  const green=new THREE.MeshStandardMaterial({color:0x657d4b,roughness:.92,side:THREE.DoubleSide});
  const buildingMaterials=[
    materials.facade||new THREE.MeshStandardMaterial({color:0xc9bca6,roughness:.9}),
    materials.brick||new THREE.MeshStandardMaterial({color:0xb77a5b,roughness:.9}),
    materials.roof||new THREE.MeshStandardMaterial({color:0xa9b8b8,roughness:.9})
  ];
  const windowMaterial=materials.window||new THREE.MeshStandardMaterial({color:0x263f4c,roughness:.2,metalness:.15,side:THREE.DoubleSide});
  const ribbonHeightAt=terrainGrid?(points,elevation)=>sampleTerrainRibbonHeights(terrainGrid,points,elevation):null;
  const roadSegments=render.roads===false?0:makeRibbon(THREE,scene,roads,nodes,asphalt,way=>roadWidthForWay(way),'AHVAZ_OSM_ROADS',.035,()=>0,ribbonHeightAt);
  const sidewalkSegments=render.roads===false?0:makeRibbon(THREE,scene,roads.filter(way=>roadWidthForWay(way)>=4.5),nodes,sidewalk,
    way=>1.35,'AHVAZ_OSM_SIDEWALKS',.018,way=>roadWidthForWay(way)/2+.78,ribbonHeightAt);
  let bridgeDeckSegments=0;
  if(render.bridges!==false){
    const bridgeWays=roads.filter(way=>way.tags?.bridge==='yes'||way.tags?.man_made==='bridge');
    const deck=buildMappedBridgeDeckGeometry(bridgeWays,nodes,{
      widthForWay:roadWidthForWay,
      toLocal:localizeOsmCoordinate,
      elevation:.22,
      heightAt:ribbonHeightAt
    });
    bridgeDeckSegments=deck.segmentCount;
    if(bridgeDeckSegments){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(deck.vertices,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(deck.uvs,2));
      geometry.setIndex(deck.indices);geometry.computeVertexNormals();
      const bridgeMaterial=materials.bridgeDeck||new THREE.MeshStandardMaterial({color:0x555b5e,roughness:.88,side:THREE.DoubleSide});
      makeMesh(THREE,scene,geometry,bridgeMaterial,'AHVAZ_OSM_MAPPED_BRIDGE_DECKS');
    }
  }
  const roadLineMaterial=materials.roadLine||new THREE.MeshStandardMaterial({color:0xe6dfc9,roughness:.8});
  const roadMarkings=render.roads===false?0:makeRoadMarkings(THREE,scene,roads,nodes,roadLineMaterial);
  const crosswalks=render.roads===false?0:makeCrossingMarkings(THREE,scene,crossings,roads,nodes,roadLineMaterial);
  const waterSegments=render.waterways===false?0:makeRibbon(THREE,scene,waterways.filter(way=>way.tags?.waterway),nodes,water,way=>
    getAhvazWaterwayWidth(way),'AHVAZ_OSM_WATERWAYS',.02,()=>0,ribbonHeightAt);
  let riverbankQuads=0;
  if(render.riverbanks!==false){
    const bankWays=waterways.filter(way=>['river','canal'].includes(String(way.tags?.waterway||'')));
    const bankGeometry=buildAhvazRiverbankGeometry(bankWays,nodes,{
      widthForWay:getAhvazWaterwayWidth,
      toLocal:localizeOsmCoordinate,
      bankWidth:7,
      elevation:.035,
      heightAt:ribbonHeightAt
    });
    riverbankQuads=bankGeometry.quadCount;
    if(riverbankQuads){
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(bankGeometry.vertices,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(bankGeometry.uvs,2));
      geometry.setIndex(bankGeometry.indices);
      geometry.computeVertexNormals();
      const riverbank=materials.riverbank||new THREE.MeshStandardMaterial({color:0x9a8061,roughness:.98,side:THREE.DoubleSide});
      makeMesh(THREE,scene,geometry,riverbank,'AHVAZ_OSM_RIVERBANKS');
    }
  }
  let buildingCount=0,houseCount=0,shopCount=0,shopSignPanels=0,parkCount=0,waterAreaCount=0,windowCount=0;
  const roofAcUnits=[],roofWaterTanks=[],balconyPlacements=[];
  if(render.buildings!==false)buildingRecords.forEach((record,index)=>{
    const {way,points,tags,id}=record;
    const kind=classifyOsmBuilding(tags),height=parseBuildingHeight(tags);
    const material=kind==='house'?buildingMaterials[0]:kind==='commercial'?buildingMaterials[1]:buildingMaterials[index%buildingMaterials.length];
    if(addPolygon(THREE,scene,points,[material,materials.roof||buildingMaterials[2]],'AHVAZ_OSM_BUILDING_'+id,height)){
      buildingCount++;if(kind==='house')houseCount++;
      windowCount+=addBuildingWindows(THREE,scene,points,height,id,windowMaterial);
      const center=polygonCentroid(points);
      if(index%2===0&&height>=4.5)roofAcUnits.push({x:center.x+(index%3-1)*1.1,z:center.z+(index%5-2)*.55,y:height+.38});
      if(index%6===0&&height>=4.5)roofWaterTanks.push({x:center.x-1.25,z:center.z+.8,y:height+.62});
      if(kind==='residential'&&height>=7&&index%3===0){
        const frontage=nearestRoadFrontage(points,roads,nodes);
        if(frontage&&frontage.length>=5)balconyPlacements.push({x:frontage.mid.x+frontage.nx*.58,y:1.55,z:frontage.mid.z+frontage.nz*.58,angle:frontage.angle});
      }
      const shopTags=shopByBuilding.get(id);
      if(shopTags&&addShopFront(THREE,scene,points,roads,nodes,shopTags,id,materials))shopCount++;
    }
  });
  if(render.buildings!==false){
    const signBuildings=buildingRecords.map(record=>({
      ...record,
      height:parseBuildingHeight(record.tags),
      tags:shopByBuilding.get(record.id)||record.tags
    }));
    const signTransforms=buildCommercialSignTransforms(signBuildings,{maxTotal:500});
    if(signTransforms.length){
      const material=materials.signPanel||new THREE.MeshStandardMaterial({color:0x183e48,roughness:.62,metalness:.18});
      const panels=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,signTransforms.length);
      const dummy=new THREE.Object3D();
      signTransforms.forEach((sign,index)=>{
        dummy.position.set(sign.x,sign.y,sign.z);
        dummy.rotation.set(0,sign.yaw,0);
        dummy.scale.set(sign.width,sign.height,sign.depth);
        dummy.updateMatrix();
        panels.setMatrixAt(index,dummy.matrix);
      });
      panels.instanceMatrix.needsUpdate=true;
      panels.name='AHVAZ_OSM_COMMERCIAL_SIGN_PANELS';
      panels.castShadow=true;panels.receiveShadow=true;scene.add(panels);
      shopSignPanels=signTransforms.length;
    }
  }
  if(roofAcUnits.length){
    const geometry=new THREE.BoxGeometry(1.05,.62,.82);
    const material=materials.metal||materials.dark;
    const mesh=new THREE.InstancedMesh(geometry,material,roofAcUnits.length),dummy=new THREE.Object3D();
    roofAcUnits.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=(i%4)*Math.PI/2;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.name='AHVAZ_OSM_ROOFTOP_AC_UNITS';mesh.castShadow=true;scene.add(mesh);
  }
  if(roofWaterTanks.length){
    const geometry=new THREE.CylinderGeometry(.48,.52,1.12,12);
    const mesh=new THREE.InstancedMesh(geometry,materials.dark||buildingMaterials[2],roofWaterTanks.length),dummy=new THREE.Object3D();
    roofWaterTanks.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.name='AHVAZ_OSM_ROOFTOP_WATER_TANKS';mesh.castShadow=true;scene.add(mesh);
  }
  if(balconyPlacements.length){
    const dummy=new THREE.Object3D();
    const floors=new THREE.InstancedMesh(new THREE.BoxGeometry(2.6,.16,.95),materials.roof||buildingMaterials[2],balconyPlacements.length);
    const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(2.55,.09,.09),materials.metal||materials.dark,balconyPlacements.length);
    balconyPlacements.forEach((p,i)=>{
      dummy.position.set(p.x,p.y,p.z);dummy.rotation.y=p.angle;dummy.updateMatrix();floors.setMatrixAt(i,dummy.matrix);
      dummy.position.set(p.x,p.y+.48,p.z);dummy.rotation.y=p.angle;dummy.updateMatrix();rails.setMatrixAt(i,dummy.matrix);
    });
    floors.name='AHVAZ_OSM_BALCONY_FLOORS';rails.name='AHVAZ_OSM_BALCONY_RAILS';
    floors.castShadow=true;rails.castShadow=true;scene.add(floors,rails);
  }
  let parkTrees=0,mappedTrees=0,busStops=0,mappedTreeRecords=[],busStopRecords=[];
  if(render.parks!==false){parks.forEach(way=>{const points=wayCoordinates(way,nodes);if(addPolygon(THREE,scene,points,green,'AHVAZ_OSM_PARK_'+way.id,0,terrainGrid))parkCount++;});parkTrees=addParkPalmTrees(THREE,scene,parks,nodes,buildingRecords,terrainGrid);}
  if(render.trees!==false){const treeResult=addMappedStreetTrees(THREE,scene,mappedTreeNodes,buildingRecords,terrainGrid);mappedTrees=treeResult.count;mappedTreeRecords=treeResult.trees;}
  if(render.busStops!==false){const busStopResult=addBusStopShelters(THREE,scene,busStopNodes,roads,nodes);busStops=busStopResult.count;busStopRecords=busStopResult.records;}
  const trafficSignals=render.trafficSignals===false?[]:addMappedTrafficSignals(THREE,scene,trafficSignalNodes,roads,nodes,terrainGrid);
  const streetLights=render.streetLights===false?0:addMappedStreetLights(THREE,scene,roads,nodes,terrainGrid);
  const furnitureNodes=[...nodes.values()].filter(node=>['bench','waste_basket','waste_disposal','recycling'].includes(String(node.tags?.amenity||'')));
  const urbanFurniture=render.urbanFurniture===false?{benches:0,wasteBaskets:0,recyclingBins:0}:addUrbanFurniture(THREE,scene,furnitureNodes,roads,parks,nodes,buildingRecords,terrainGrid);
  if(render.waterAreas!==false)waterways.filter(way=>way.tags?.natural==='water').forEach(way=>{
    const points=wayCoordinates(way,nodes);if(addPolygon(THREE,scene,points,water,'AHVAZ_OSM_WATER_AREA_'+way.id,0,terrainGrid))waterAreaCount++;
  });
  const snappedVehicles=snapVehiclesToRoads(cars,roads,nodes);
  const result={ok:roads.length>0||buildingRecords.length>0||parkCount>0||waterways.length>0||waterAreaCount>0||urbanFurniture.benches>0||urbanFurniture.wasteBaskets>0||urbanFurniture.recyclingBins>0,
    roads:roads.length,roadSegments,roadMarkings,sidewalkSegments,buildings:render.buildings===false?buildingRecords.length:buildingCount,houses:render.buildings===false?buildingRecords.filter(record=>classifyOsmBuilding(record.tags)==='house').length:houseCount,
    shops:render.buildings===false?shopByBuilding.size:shopCount,shopSignPanels,shopPois:pois.length,crossings:crosswalks,windows:windowCount,parks:parkCount,waterways:waterSegments,
    waterAreas:waterAreaCount,bridgeDeckSegments,riverbankQuads,parkTrees,mappedTrees,mappedTreeRecords,busStops,busStopRecords,streetLights,benches:urbanFurniture.benches,wasteBaskets:urbanFurniture.wasteBaskets,recyclingBins:urbanFurniture.recyclingBins,urbanFurnitureRecords:urbanFurniture.records||[],trafficSignals:trafficSignals.length,trafficSignalRecords:trafficSignals,snappedVehicles,nodes:nodes.size,elements:elements.length,bounds,roadNetwork,
    buildingFootprints:buildingRecords.map(record=>({id:String(record.id),points:record.points}))};
  onProgress({status:'ready',...result});
  return result;
}
