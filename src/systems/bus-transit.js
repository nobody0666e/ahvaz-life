// Lightweight procedural city bus following mapped OSM bus stops and road routes.
import { findRoadRoute } from './citizen-ai.js';

export function getAhvazBusServiceState(hour) {
  const normalized=((Math.floor(Number(hour)||0)%24)+24)%24;
  return {hour:normalized,active:normalized>=5&&normalized<23,label:normalized>=5&&normalized<23?'سرویس فعال':'پایان سرویس'};
}

function nearestRoadNode(point,nodes) {
  let nearest=null,best=Infinity;
  for(const node of nodes||[]){const d=Math.hypot(node.x-point.x,node.z-point.z);if(d<best){best=d;nearest=node;}}
  return best<180?nearest:null;
}

export function createAhvazBusTransit({THREE,scene,stops=[],roadNetwork}={}) {
  const nodes=roadNetwork?.nodes||[];
  const usable=(stops||[]).filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.z))
    .map(stop=>({...stop,node:nearestRoadNode(stop,nodes)})).filter(s=>s.node);
  if(!THREE||!scene||usable.length<2||nodes.length<2)
    return {status:'unavailable',stopCount:usable.length,busCount:0,routeName:'مسیر در دسترس نیست',update(){}};

  const center=usable.reduce((p,s)=>({x:p.x+s.x/usable.length,z:p.z+s.z/usable.length}),{x:0,z:0});
  usable.sort((a,b)=>Math.atan2(a.z-center.z,a.x-center.x)-Math.atan2(b.z-center.z,b.x-center.x));
  const ordered=usable.slice(0,Math.min(usable.length,18));
  const points=[],stopDistances=[];
  for(let i=0;i<ordered.length;i++){
    const from=ordered[i].node,to=ordered[(i+1)%ordered.length].node;
    const route=findRoadRoute(roadNetwork,{x:from.x,z:from.z},{x:to.x,z:to.z});
    if(route.length<2)continue;
    if(!points.length)points.push(...route.map(n=>({x:n.x,z:n.z})));
    else points.push(...route.slice(1).map(n=>({x:n.x,z:n.z})));
    stopDistances.push(points.reduce((sum,p,j)=>j===0?0:sum+Math.hypot(p.x-points[j-1].x,p.z-points[j-1].z),0));
  }
  if(points.length<3)return {status:'unavailable',stopCount:usable.length,busCount:0,routeName:'مسیر جاده‌ای پیدا نشد',update(){}};

  const segments=[];let totalLength=0;
  for(let i=1;i<points.length;i++){const length=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);if(length>.01){segments.push({a:points[i-1],b:points[i],start:totalLength,length});totalLength+=length;}}
  if(totalLength<20)return {status:'unavailable',stopCount:usable.length,busCount:0,routeName:'مسیر کوتاه است',update(){}};

  const bus=new THREE.Group(),bodyMat=new THREE.MeshStandardMaterial({color:0xe6b84f,roughness:.72}),glassMat=new THREE.MeshStandardMaterial({color:0x263e50,metalness:.25,roughness:.22});
  const body=new THREE.Mesh(new THREE.BoxGeometry(8.2,2.65,2.65),bodyMat);body.position.y=1.75;body.castShadow=true;bus.add(body);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(6.7,.32,2.5),new THREE.MeshStandardMaterial({color:0xf1d17e,roughness:.8}));roof.position.set(-.15,3.22,0);bus.add(roof);
  const windows=new THREE.Mesh(new THREE.BoxGeometry(6.3,1.05,2.69),glassMat);windows.position.set(-.15,2.18,0);bus.add(windows);
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(.22,.38,2.72),new THREE.MeshStandardMaterial({color:0x303b43}));bumper.position.set(4.12,.92,0);bus.add(bumper);
  for(const x of [-2.7,2.7])for(const z of [-1.37,1.37]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.22,12),new THREE.MeshStandardMaterial({color:0x171a1d}));wheel.rotation.x=Math.PI/2;wheel.position.set(x,.62,z);bus.add(wheel);}
  bus.name='AHVAZ_OSM_CITY_BUS';scene.add(bus);
  let distance=0,dwell=0;
  const locate=d=>{
    const wrapped=((d%totalLength)+totalLength)%totalLength;
    const segment=segments.find(s=>wrapped<=s.start+s.length)||segments[segments.length-1];
    const t=Math.max(0,Math.min(1,(wrapped-segment.start)/segment.length));
    return {x:segment.a.x+(segment.b.x-segment.a.x)*t,z:segment.a.z+(segment.b.z-segment.a.z)*t,angle:Math.atan2(segment.b.x-segment.a.x,segment.b.z-segment.a.z)};
  };
  const initial=locate(0);bus.position.set(initial.x,0,initial.z);bus.rotation.y=initial.angle;
  const stopMarkers=stopDistances.map(d=>d%totalLength);
  return {
    status:'ready',stopCount:ordered.length,busCount:1,routeName:'خط حلقه‌ای محلی بر پایه خیابان‌های OSM',
    update(delta,cityHour=12){
      const service=getAhvazBusServiceState(cityHour);bus.visible=service.active;if(!service.active)return;
      const dt=Math.max(0,Math.min(Number(delta)||0,.05));
      if(dwell>0){dwell=Math.max(0,dwell-dt);return;}
      const previous=distance;distance=(distance+7.2*dt)%totalLength;
      if(stopMarkers.some(mark=>previous<=mark&&distance>=mark&&distance-previous<totalLength*.5))dwell=5;
      const p=locate(distance);bus.position.set(p.x,0,p.z);bus.rotation.y=p.angle;
    }
  };
}
