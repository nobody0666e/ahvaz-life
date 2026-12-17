import { findRoadRoute } from './citizen-ai.js';
const BASE=15000,PER_METER=18,MIN_DISTANCE=5,MAX_DISTANCE=25000,SPEED=10;
const fareFor=d=>Math.ceil((BASE+Math.max(0,d-500)*PER_METER)/500)*500;
export function createTaxiRoadTrip(network,from,to){
 const v=[from?.x,from?.z,to?.x,to?.z].map(Number);
 if(!v.every(Number.isFinite))return{ok:false,reason:'invalid-coordinates'};
 if(!network?.nodes||network.nodes.length<2)return{ok:false,reason:'road-network-unavailable'};
 const nodes=findRoadRoute(network,{x:v[0],z:v[1]},{x:v[2],z:v[3]});
 if(nodes.length<2)return{ok:false,reason:'no-road-route'};
 const route=[];const add=p=>{if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return;const q=route.at(-1);if(!q||Math.hypot(p.x-q.x,p.z-q.z)>.1)route.push({x:p.x,z:p.z});};
 add({x:v[0],z:v[1]});nodes.forEach(add);add({x:v[2],z:v[3]});
 if(route.length<2)return{ok:false,reason:'no-road-route'};
 const distance=route.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):sum,0);
 if(!Number.isFinite(distance)||distance<MIN_DISTANCE)return{ok:false,reason:'destination-too-close'};
 if(distance>MAX_DISTANCE)return{ok:false,reason:'outside-service-area'};
 return{ok:true,route,distanceMeters:Math.round(distance),fare:fareFor(distance),durationMinutes:Math.max(3,Math.ceil(distance/(SPEED*60))+2),speedMetersPerSecond:SPEED,travelledMeters:0};
}
export function sampleTaxiRoadTrip(trip){
 if(!trip?.ok||!Array.isArray(trip.route)||trip.route.length<2)return null;
 const total=Number(trip.distanceMeters);
 if(!Number.isFinite(total)||total<=0)return null;
 let left=Math.min(total,Math.max(0,Number(trip.travelledMeters)||0));
 let pos=trip.route[0],heading=0,direction={x:0,z:0};
 for(let i=1;i<trip.route.length;i++){
  const a=trip.route[i-1],b=trip.route[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  if(len<.001)continue;
  heading=Math.atan2(-dz,dx);direction={x:dx/len,z:dz/len};
  if(left<=len){const f=left/len;pos={x:a.x+dx*f,z:a.z+dz*f};break;}
  left-=len;pos=b;
 }
 const done=Number(trip.travelledMeters)>=total-.001;
 if(done)pos=trip.route.at(-1);
 return{position:{x:pos.x,z:pos.z},heading,direction,progress:Math.min(1,Math.max(0,Number(trip.travelledMeters)||0)/total),done};
}
export function advanceTaxiRoadTrip(trip,seconds,{getSignalDirective=null,stopOffset=3.4}={}){
 if(!trip?.ok||!Array.isArray(trip.route)||trip.route.length<2)return null;
 const dt=Number.isFinite(seconds)?Math.max(0,seconds):0,total=Number(trip.distanceMeters);
 if(!Number.isFinite(total)||total<=0)return null;
 const current=Math.min(total,Math.max(0,Number(trip.travelledMeters)||0));
 const requested=dt*(Number(trip.speedMetersPerSecond)||SPEED);
 let movement=requested;trip.waitingAtSignal=false;
 if(typeof getSignalDirective==='function'&&requested>0){
  const sample=sampleTaxiRoadTrip(trip);
  const directive=sample&&getSignalDirective(sample.position,sample.direction);
  if(directive&&(directive.phase==='red'||directive.phase==='amber')&&Number.isFinite(directive.distance)){
   const offset=Number.isFinite(stopOffset)?Math.max(0,stopOffset):3.4;
   movement=Math.min(requested,Math.max(0,directive.distance-offset));
   trip.waitingAtSignal=movement<requested-1e-6||directive.distance<=offset;
  }
 }
 trip.travelledMeters=Math.min(total,current+movement);
 const sample=sampleTaxiRoadTrip(trip);
 if(!sample)return null;
 return{position:sample.position,heading:sample.heading,progress:sample.progress,done:sample.done,waitingAtSignal:trip.waitingAtSignal};
}
