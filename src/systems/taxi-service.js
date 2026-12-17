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
export function advanceTaxiRoadTrip(trip,seconds){
 if(!trip?.ok||!Array.isArray(trip.route)||trip.route.length<2)return null;
 const dt=Number.isFinite(seconds)?Math.max(0,seconds):0,total=Number(trip.distanceMeters);
 if(!Number.isFinite(total)||total<=0)return null;
 trip.travelledMeters=Math.min(total,Math.max(0,Number(trip.travelledMeters)||0)+dt*(Number(trip.speedMetersPerSecond)||SPEED));
 let left=trip.travelledMeters,pos=trip.route[0],heading=0;
 for(let i=1;i<trip.route.length;i++){const a=trip.route[i-1],b=trip.route[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.001)continue;heading=Math.atan2(-dz,dx);if(left<=len){const f=left/len;pos={x:a.x+dx*f,z:a.z+dz*f};break;}left-=len;pos=b;}
 const done=trip.travelledMeters>=total-.001;if(done)pos=trip.route.at(-1);
 return{position:{x:pos.x,z:pos.z},heading,progress:Math.min(1,trip.travelledMeters/total),done};
}
