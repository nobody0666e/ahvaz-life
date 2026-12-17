// Deterministic shelter placement for OSM-mapped public transport stop nodes.
export function buildAhvazBusStopTransforms(stops,roadSegments=[],options={}) {
  const maxTotal=Number.isInteger(options.maxTotal)?Math.max(0,options.maxTotal):160;
  const maxSnapDistance=Number.isFinite(options.maxSnapDistance)?Math.max(0,options.maxSnapDistance):28;
  const result=[],seen=new Set();
  for(const stop of Array.isArray(stops)?stops:[]){
    if(result.length>=maxTotal)break;
    if(!Number.isFinite(stop?.x)||!Number.isFinite(stop?.z))continue;
    const key=Math.round(stop.x*2)+':'+Math.round(stop.z*2);
    if(seen.has(key))continue;seen.add(key);
    let nearest=null;
    for(const segment of Array.isArray(roadSegments)?roadSegments:[]){
      const {a,b}=segment||{};
      if(!a||!b||![a.x,a.z,b.x,b.z].every(Number.isFinite))continue;
      const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
      if(len2<.05)continue;
      const t=Math.max(0,Math.min(1,((stop.x-a.x)*dx+(stop.z-a.z)*dz)/len2));
      const x=a.x+t*dx,z=a.z+t*dz,distance=Math.hypot(stop.x-x,stop.z-z);
      if(!nearest||distance<nearest.distance)nearest={distance,yaw:Math.atan2(-dz,dx)};
    }
    if(nearest&&nearest.distance>maxSnapDistance)continue;
    result.push({id:String(stop.id??result.length),x:stop.x,z:stop.z,yaw:nearest?.yaw||0});
  }
  return result;
}


// Find the closest mapped public-transport stop for an on-foot interaction.
export function findNearestAhvazBusStop(point, stopRecords, maxDistance = 8) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  const limit = Number.isFinite(maxDistance) ? Math.max(0, maxDistance) : 8;
  let nearest = null;
  for (const stop of Array.isArray(stopRecords) ? stopRecords : []) {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) continue;
    const distance = Math.hypot(point.x - stop.x, point.z - stop.z);
    if (distance <= limit && (!nearest || distance < nearest.distance)) nearest = { ...stop, distance };
  }
  return nearest;
}
