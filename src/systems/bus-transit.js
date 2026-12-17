// Time-based, road-following bus trip interpolation. No teleporting between stops.
export function createAhvazBusTrip(route,{from=null,to=null,speed=13.9}={}){
  const raw=Array.isArray(route?.nodes)?route.nodes:[];
  const points=[];
  if(Number.isFinite(from?.x)&&Number.isFinite(from?.z))points.push({x:from.x,z:from.z});
  for(const node of raw)if(Number.isFinite(node?.x)&&Number.isFinite(node?.z))points.push({x:node.x,z:node.z});
  if(Number.isFinite(to?.x)&&Number.isFinite(to?.z))points.push({x:to.x,z:to.z});
  const compact=points.filter((p,i)=>!i||Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z)>.05);
  if(compact.length<2||!Number.isFinite(speed)||speed<=0)return null;
  const cumulative=[0];
  for(let i=1;i<compact.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(compact[i].x-compact[i-1].x,compact[i].z-compact[i-1].z));
  const distance=cumulative.at(-1);
  if(distance<1)return null;
  return {points:compact,cumulative,distance,speed,durationSeconds:distance/speed,elapsedSeconds:0,progress:0,from,to,complete:false};
}
export function advanceAhvazBusTrip(trip,dt){
  if(!trip||trip.complete)return true;
  trip.elapsedSeconds=Math.min(trip.durationSeconds,trip.elapsedSeconds+Math.max(0,Number(dt)||0));
  trip.progress=Math.min(1,trip.elapsedSeconds/trip.durationSeconds);
  trip.complete=trip.progress>=1;
  return trip.complete;
}
export function sampleAhvazBusTrip(trip){
  if(!trip?.points?.length||!trip.cumulative?.length)return null;
  const target=trip.distance*Math.max(0,Math.min(1,trip.progress||0));
  let i=1;while(i<trip.cumulative.length-1&&trip.cumulative[i]<target)i++;
  const a=trip.points[i-1],b=trip.points[i],span=trip.cumulative[i]-trip.cumulative[i-1];
  const t=span>0?(target-trip.cumulative[i-1])/span:0;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z),progress:trip.progress||0};
}
