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


export function findAhvazBusRoadRoute(roadNetwork, fromStop, toStop) {
  const graphNodes = Array.isArray(roadNetwork?.nodes) ? roadNetwork.nodes : [];
  if (!fromStop || !toStop || !Number.isFinite(fromStop.x) || !Number.isFinite(fromStop.z) ||
      !Number.isFinite(toStop.x) || !Number.isFinite(toStop.z) || graphNodes.length < 2) return null;
  let start = null, goal = null, startDistance = Infinity, goalDistance = Infinity;
  for (const node of graphNodes) {
    if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z) || node.id == null) continue;
    const a = Math.hypot(node.x - fromStop.x, node.z - fromStop.z);
    const b = Math.hypot(node.x - toStop.x, node.z - toStop.z);
    if (a < startDistance) { start = node; startDistance = a; }
    if (b < goalDistance) { goal = node; goalDistance = b; }
  }
  if (!start || !goal || startDistance > 80 || goalDistance > 80) return null;
  const startId = String(start.id), goalId = String(goal.id);
  if (startId === goalId) return { nodes: [start], distance: startDistance + goalDistance };
  const byId = new Map(graphNodes.map(node => [String(node.id), node]));
  const distances = new Map([[startId, 0]]);
  const previous = new Map();
  const open = [{ id: startId, distance: 0 }];
  while (open.length) {
    open.sort((a,b) => a.distance - b.distance);
    const currentEntry = open.shift();
    if (currentEntry.distance !== distances.get(currentEntry.id)) continue;
    if (currentEntry.id === goalId) break;
    const current = byId.get(currentEntry.id);
    for (const edge of current?.edges || []) {
      const nextId = String(edge.id);
      if (!byId.has(nextId)) continue;
      const cost = Number(edge.cost);
      if (!Number.isFinite(cost) || cost <= 0) continue;
      const candidate = currentEntry.distance + cost;
      if (candidate < (distances.get(nextId) ?? Infinity)) {
        distances.set(nextId, candidate);
        previous.set(nextId, currentEntry.id);
        open.push({ id: nextId, distance: candidate });
      }
    }
  }
  if (!distances.has(goalId)) return null;
  const route = [goal];
  let cursor = goalId;
  while (cursor !== startId) {
    cursor = previous.get(cursor);
    if (!cursor || !byId.has(cursor)) return null;
    route.push(byId.get(cursor));
  }
  route.reverse();
  return { nodes: route, distance: startDistance + distances.get(goalId) + goalDistance };
}


// Merge live Overpass and offline chunk records without inventing stop locations.
export function collectAhvazBusStopRecords(...sources) {
  const records = new Map();
  for (const source of sources) {
    for (const stop of Array.isArray(source) ? source : []) {
      if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) continue;
      const tags = stop.tags || {};
      const isMappedStop = tags.highway === 'bus_stop'
        || tags.amenity === 'bus_station'
        || ['platform', 'stop_position', 'station'].includes(String(tags.public_transport || ''));
      if (!isMappedStop) continue;
      const id = String(stop.id ?? `mapped:${Math.round(stop.x * 10)}:${Math.round(stop.z * 10)}`);
      if (!records.has(id)) records.set(id, { ...stop, id, tags: { ...tags } });
    }
  }
  return [...records.values()];
}


// Only explicit OSM bus-station tags qualify as a mapped terminal.
export function isAhvazMappedBusTerminal(stop) {
  const tags = stop?.tags || {};
  return tags.amenity === 'bus_station'
    || (tags.public_transport === 'station' && (tags.bus === 'yes' || tags.train !== 'yes'));
}

export function getAhvazBusStopCategory(stop) {
  if (isAhvazMappedBusTerminal(stop)) return 'terminal';
  const tags = stop?.tags || {};
  if (tags.public_transport === 'platform' || tags.highway === 'bus_stop') return 'stop';
  if (tags.public_transport === 'stop_position') return 'stop-position';
  return 'mapped-stop';
}
