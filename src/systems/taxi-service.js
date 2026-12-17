import { findRoadRoute } from './citizen-ai.js';
const TAXI_BASE_FARE=15000,TAXI_PER_METER=18,TAXI_MINIMUM_DISTANCE=5,TAXI_MAX_DISTANCE=25000,TAXI_SPEED_METERS_PER_SECOND=10;
function fareForDistance(distanceMeters){return Math.ceil((TAXI_BASE_FARE+Math.max(0,distanceMeters-500)*TAXI_PER_METER)/500)*500;}
export function createTaxiRoadTrip(network,from,to){
 const values=[from?.x,from?.z,to?.x,to?.z].map(Number);
 if(!values.every(Number.isFinite))return{ok:false,reason:'invalid-coordinates'};
 if(!network?.nodes||network.nodes.length<2)return{ok:false,reason:'road-network-unavailable'};
 const roadNodes=findRoadRoute(network,{x:values[0],z:values[1]},{x:values[2],z:values[3]});
 if(roadNodes.length<2)return{ok:false,reason:'no-road-route'};
 const route=[];
 const append=point=>{if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.z))return;const prev=route[route.length-1];if(!prev||Math.hypot(point.x-prev.x,point.z-prev.z)>.1)route.push({x:point.x,z:point.z});};
 append({x:values[0],z:values[1]});roadNodes.forEach(append);append({x:values[2],z:values[3]});
 if(route.length<2)return{ok:false,reason:'no-road-route'};
 const distanceMeters=route.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):sum,0);
 if(!Number.isFinite(distanceMeters)||distanceMeters<TAXI_MINIMUM_DISTANCE)return{ok:false,reason:'destination-too-close'};
 if(distanceMeters>TAXI_MAX_DISTANCE)return{ok:false,reason:'outside-service-area'};
 return{ok:true,route,distanceMeters:Math.round(distanceMeters),fare:fareForDistance(distanceMeters),durationMinutes:Math.max(3,Math.ceil(distanceMeters/(TAXI_SPEED_METERS_PER_SECOND*60))+2),speedMetersPerSecond:TAXI_SPEED_METERS_PER_SECOND,travelledMeters:0};
}
export function advanceTaxiRoadTrip(trip,deltaSeconds){
 if(!trip?.ok||!Array.isArray(trip.route)||trip.route.length<2)return null;
 const dt=Number.isFinite(deltaSeconds)?Math.max(0,deltaSeconds):0,total=Number(trip.distanceMeters);
 if(!Number.isFinite(total)||total<=0)return null;
 trip.travelledMeters=Math.min(total,Math.max(0,Number(trip.travelledMeters)||0)+dt*(Number(trip.speedMetersPerSecond)||TAXI_SPEED_METERS_PER_SECOND));
 let remaining=trip.travelledMeters,position=trip.route[0],heading=0;
 for(let i=1;i<trip.route.length;i++){const a=trip.route[i-1],b=trip.route[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.001)continue;heading=Math.atan2(-dz,dx);if(remaining<=len){const ratio=remaining/len;position={x:a.x+dx*ratio,z:a.z+dz*ratio};break;}remaining-=len;position=b;}
 const done=trip.travelledMeters>=total-.001;if(done)position=trip.route[trip.route.length-1];
 return{position:{x:position.x,z:position.z},heading,progress:Math.min(1,trip.travelledMeters/total),done};
}
