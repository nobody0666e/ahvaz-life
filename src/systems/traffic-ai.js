// Road-network traffic simulation using Yuka steering and OSM street topology.
import { findRoadRoute } from './citizen-ai.js';

const YUKA_URL = 'https://esm.sh/yuka@0.7.8';
let yukaPromise;
function loadYuka() {
  if (!yukaPromise) yukaPromise = import(YUKA_URL).then(module => {
    for (const name of ['EntityManager','Vehicle','Path','Vector3','FollowPathBehavior','SeparationBehavior']) {
      if (!module[name]) throw new Error('Yuka traffic export unavailable: ' + name);
    }
    return module;
  });
  return yukaPromise;
}

export function createAhvazTrafficRandom(seed = 1400) {
  let state = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % 2147483647 : 1400;
  if (state === 0) state = 1400;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function getAhvazRouteSpeedLimit(route, defaultKmh = 40) {
  const fallback = Number.isFinite(defaultKmh) ? Math.max(3, Math.min(160, defaultKmh)) : 40;
  let limit = Infinity;
  for (let index = 1; index < (Array.isArray(route) ? route.length : 0); index++) {
    const previous = route[index - 1];
    const currentId = String(route[index]?.id ?? '');
    const edge = (previous?.edges || []).find(item => String(item?.id ?? '') === currentId);
    const value = Number(edge?.speedLimitKmh);
    if (Number.isFinite(value) && value >= 3 && value <= 160) limit = Math.min(limit, value);
  }
  return (Number.isFinite(limit) ? limit : fallback) / 3.6;
}

export function getAhvazRouteTurnIntent(route, minimumAngle = 28) {
  if (!Array.isArray(route) || route.length < 3) return null;
  const threshold = Number.isFinite(minimumAngle)
    ? Math.max(0, Math.min(150, minimumAngle))
    : 28;
  for (let index = 1; index < route.length - 1; index++) {
    const previous = route[index - 1];
    const current = route[index];
    const next = route[index + 1];
    const ax = current.x - previous.x;
    const az = current.z - previous.z;
    const bx = next.x - current.x;
    const bz = next.z - current.z;
    const aLength = Math.hypot(ax, az);
    const bLength = Math.hypot(bx, bz);
    if (aLength < 0.01 || bLength < 0.01) continue;
    const cross = (ax * bz) - (az * bx);
    const dot = (ax * bx) + (az * bz);
    const angle = Math.atan2(cross, dot) * 180 / Math.PI;
    if (Math.abs(angle) < threshold) continue;
    return {
      direction: angle < 0 ? 'right' : 'left',
      angle,
      waypointIndex: index,
      waypoint: { x: current.x, z: current.z }
    };
  }
  return null;
}


export function isAhvazVehicleBraking(previousSpeed, currentSpeed, brakeInput = false, threshold = 0.35) {
  if (brakeInput) return true;
  if (!Number.isFinite(previousSpeed) || !Number.isFinite(currentSpeed)) return false;
  const minimumDrop = Number.isFinite(threshold) ? Math.max(0, threshold) : 0.35;
  return previousSpeed - currentSpeed > minimumDrop;
}

export function hasAhvazPlayerCompletedTurn(startHeading, currentHeading, minimumAngle = 38) {
  if (!Number.isFinite(startHeading) || !Number.isFinite(currentHeading)) return false;
  const threshold = Number.isFinite(minimumAngle)
    ? Math.max(5, Math.min(150, minimumAngle))
    : 38;
  const difference = Math.atan2(Math.sin(currentHeading - startHeading), Math.cos(currentHeading - startHeading));
  return Math.abs(difference) >= threshold * Math.PI / 180;
}

export function getAhvazVehicleLightState(turnSignal, braking, elapsedSeconds = 0, headlightsEnabled = false) {
  const validSignal = turnSignal === 'left' || turnSignal === 'right' || turnSignal === 'hazard' ? turnSignal : null;
  const time = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  return {
    turnSignal: validSignal,
    turnSignalOn: Boolean(validSignal) && (time % 0.9) < 0.45,
    brakeLights: Boolean(braking),
    headlights: Boolean(headlightsEnabled)
  };
}


export function applyAhvazVehicleLightState(car, lightState = car?.lightState) {
  if (!car || !lightState || !car.lightMeshes) return false;
  const meshes = car.lightMeshes;
  const setIntensity = (mesh, intensity) => {
    if (mesh?.material) mesh.material.emissiveIntensity = intensity;
  };
  const indicatorsOn = Boolean(lightState.turnSignalOn);
  setIntensity(meshes.leftIndicator, (lightState.turnSignal === 'left' || lightState.turnSignal === 'hazard') && indicatorsOn ? 2.4 : 0.04);
  setIntensity(meshes.rightIndicator, (lightState.turnSignal === 'right' || lightState.turnSignal === 'hazard') && indicatorsOn ? 2.4 : 0.04);
  setIntensity(meshes.leftBrake, lightState.brakeLights ? 2.1 : 0.035);
  setIntensity(meshes.rightBrake, lightState.brakeLights ? 2.1 : 0.035);
  setIntensity(meshes.leftHeadlight, lightState.headlights ? 2.8 : 0.025);
  setIntensity(meshes.rightHeadlight, lightState.headlights ? 2.8 : 0.025);
  for (const spot of car.headlightSpots || []) spot.intensity = lightState.headlights ? 18 : 0;
  return true;
}

export function shouldAhvazBusWaitAtSignal(directive, stopDistance = 8.5) {
 if(!directive||!Number.isFinite(directive.distance))return false;
 const limit=Number.isFinite(stopDistance)?Math.max(0,stopDistance):8.5;
 return (directive.phase==='red'||directive.phase==='amber')&&directive.distance<=limit;
}


export function getAhvazVehicleFollowingLimit(gap, movementLength, safeGap = 5.2) {
 if (!Number.isFinite(movementLength) || movementLength <= 0) return 0;
 if (!Number.isFinite(gap) || gap < 0) return movementLength;
 const clearance = Number.isFinite(safeGap) ? Math.max(0, safeGap) : 5.2;
 return Math.min(movementLength, Math.max(0, gap - clearance));
}


export function getAhvazVehicleFollowingSpeed(gap, leaderSpeed, baseSpeed, safeGap = 5.2, deceleration = 3) {
 if (!Number.isFinite(baseSpeed) || baseSpeed <= 0) return 0;
 if (!Number.isFinite(gap) || gap < 0) return baseSpeed;
 const clearance = Number.isFinite(safeGap) ? Math.max(0, safeGap) : 5.2;
 const leader = Number.isFinite(leaderSpeed) ? Math.max(0, leaderSpeed) : 0;
 const braking = Number.isFinite(deceleration) ? Math.max(0.1, deceleration) : 3;
 const available = Math.max(0, gap - clearance);
 return Math.min(baseSpeed, Math.sqrt(leader * leader + 2 * braking * available));
}

export function getAhvazTrafficSignalPhase(signal, elapsedSeconds, direction = null) {
 const cycle=((elapsedSeconds+(signal?.phaseOffset||0))%36+36)%36;
 const ax=signal?.axisX??1,az=signal?.axisZ??0;
 const dx=direction?.x??ax,dz=direction?.z??az;
 const along=Math.abs(dx*ax+dz*az),across=Math.abs(dx*az-dz*ax);
 const primary=along>=across;
 if(primary)return cycle<15?'green':cycle<18?'amber':'red';
 const shifted=(cycle+18)%36;
 return shifted<15?'green':shifted<18?'amber':'red';
}
export function synchronizeTrafficSignalControllers(signals, radius = 12) {
 const source=(signals||[]).filter(s=>Number.isFinite(s.x)&&Number.isFinite(s.z));
 const visited=new Set(),result=[];
 for(let i=0;i<source.length;i++){
  if(visited.has(i))continue;
  const cluster=[],queue=[i];visited.add(i);
  while(queue.length){const current=queue.shift(),signal=source[current];cluster.push(signal);
   for(let j=0;j<source.length;j++){if(visited.has(j))continue;const other=source[j];if(Math.hypot(signal.x-other.x,signal.z-other.z)<=radius){visited.add(j);queue.push(j);}}
  }
  let sumX=0,sumZ=0,axisCos=0,axisSin=0;
  for(const signal of cluster){sumX+=signal.x;sumZ+=signal.z;const angle=Math.atan2(signal.axisZ??0,signal.axisX??1);axisCos+=Math.cos(2*angle);axisSin+=Math.sin(2*angle);}
  const x=sumX/cluster.length,z=sumZ/cluster.length,angle=.5*Math.atan2(axisSin,axisCos);
  const axisX=Math.cos(angle),axisZ=Math.sin(angle);
  const key=Math.round(x/8)+':'+Math.round(z/8);
  const hash=[...key].reduce((v,ch)=>(v*31+ch.charCodeAt(0))>>>0,7);
  const phaseOffset=(hash%36000)/1000;
  const controllerId='junction-'+key;
  for(const signal of cluster)result.push({...signal,axisX,axisZ,phaseOffset,controllerId});
 }
 return result;
}

export function getAhvazPedestrianCrossingId(crossing) {
 if(crossing?.id!==undefined&&crossing?.id!==null)return String(crossing.id);
 const road=String(crossing?.roadId??'road');
 const x=Number.isFinite(crossing?.x)?Math.round(crossing.x*10):0;
 const z=Number.isFinite(crossing?.z)?Math.round(crossing.z*10):0;
 return road+':'+x+':'+z;
}
export function getAhvazPedestrianCrossingApproach(position,direction,crossings,maxDistance=28) {
 const length=Math.hypot(direction?.x||0,direction?.z||0);
 if(length<.001||!Number.isFinite(position?.x)||!Number.isFinite(position?.z))return null;
 const fx=direction.x/length,fz=direction.z/length;
 let nearest=null;
 for(const crossing of crossings||[]){
  if(!Number.isFinite(crossing?.x)||!Number.isFinite(crossing?.z))continue;
  const dx=crossing.x-position.x,dz=crossing.z-position.z,distance=Math.hypot(dx,dz);
  if(distance<.5||distance>maxDistance)continue;
  const yaw=Number.isFinite(crossing.yaw)?crossing.yaw:Math.atan2(crossing.axisZ||0,crossing.axisX??1);
  const alignment=Math.abs(fx*Math.cos(yaw)+fz*Math.sin(yaw));
  if(alignment<.55)continue;
  const along=dx*fx+dz*fz,lateral=Math.abs(dx*fz-dz*fx);
  const lateralLimit=Math.max(2.6,Math.min(8,(Number(crossing.span)||3)*.5+1.4));
  if(along<.5||lateral>lateralLimit)continue;
  if(!nearest||distance<nearest.distance)nearest={crossing,crossingId:getAhvazPedestrianCrossingId(crossing),distance,lateral,along};
 }
 return nearest;
}
export function isAhvazPedestrianCrossingOccupied(crossing,pedestrians,radius=null) {
 if(!crossing||!Number.isFinite(crossing.x)||!Number.isFinite(crossing.z))return false;
 const limit=Number.isFinite(radius)?Math.max(0,radius):Math.max(2.8,(Number(crossing.span)||3)*.5+1.8);
 return (Array.isArray(pedestrians)?pedestrians:[]).some(person=>Number.isFinite(person?.x)&&Number.isFinite(person?.z)&&Math.hypot(person.x-crossing.x,person.z-crossing.z)<=limit);
}

export function getAhvazPedestrianStopLimit(distance,movementLength,requested,stopOffset=4.8) {
 if(!requested)return movementLength;
 return Math.min(movementLength,Math.max(0,distance-stopOffset));
}

export function getAhvazSignalMovementLimit(distance,movementLength,phase,stopOffset=3.4) {
 if(phase!=='red'&&phase!=='amber')return movementLength;
 return Math.min(movementLength,Math.max(0,distance-stopOffset));
}
function getSignalApproach(vehicle,signals,elapsedSeconds) {
 let nearest=null;const vx=vehicle.velocity.x,vz=vehicle.velocity.z,len=Math.hypot(vx,vz);
 const fx=len>.08?vx/len:vehicle.forward.x,fz=len>.08?vz/len:vehicle.forward.z;
 for(const signal of signals||[]){const dx=signal.x-vehicle.position.x,dz=signal.z-vehicle.position.z,distance=Math.hypot(dx,dz);if(distance<.5||distance>17)continue;const along=(dx*fx+dz*fz)/distance,lateral=Math.abs(dx*fz-dz*fx);if(along<.58||lateral>4.5)continue;if(!nearest||distance<nearest.distance)nearest={distance,phase:getAhvazTrafficSignalPhase(signal,elapsedSeconds,{x:fx,z:fz})};}
 return nearest;
}
export function createAhvazTrafficSpatialIndex(records, cellSize = 20) {
  const size = Number.isFinite(cellSize) ? Math.max(4, cellSize) : 20;
  const cells = new Map();
  for (const record of Array.isArray(records) ? records : []) {
    if (!Number.isFinite(record?.x) || !Number.isFinite(record?.z)) continue;
    const key = Math.floor(record.x / size) + ':' + Math.floor(record.z / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(record);
  }
  return {
    query(position, radius = size) {
      if (!Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return [];
      const limit = Number.isFinite(radius) ? Math.max(0, radius) : size;
      const minX = Math.floor((position.x - limit) / size), maxX = Math.floor((position.x + limit) / size);
      const minZ = Math.floor((position.z - limit) / size), maxZ = Math.floor((position.z + limit) / size);
      const result = [];
      for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
        const bucket = cells.get(x + ':' + z);
        if (!bucket) continue;
        for (const record of bucket) if (Math.hypot(record.x - position.x, record.z - position.z) <= limit) result.push(record);
      }
      return result;
    }
  };
}

export function getAhvazJunctionYieldDirective(position, direction, nearbyVehicles, radius = 7, junctionNodes = []) {
  const directionLength = Math.hypot(direction?.x || 0, direction?.z || 0);
  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.z) || directionLength < 0.001) return null;
  const fx = direction.x / directionLength;
  const fz = direction.z / directionLength;
  const limit = Number.isFinite(radius) ? Math.max(0, radius) : 7;
  const intersections = Array.isArray(junctionNodes)
    ? junctionNodes.filter(node => node && Array.isArray(node.edges) && node.edges.length >= 3 &&
      Number.isFinite(node.x) && Number.isFinite(node.z) && node.id != null)
    : [];
  if (!intersections.length) return null;
  let nearest = null;
  for (const other of Array.isArray(nearbyVehicles) ? nearbyVehicles : []) {
    if (!Number.isFinite(other?.x) || !Number.isFinite(other?.z)) continue;
    const dx = other.x - position.x;
    const dz = other.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.5 || distance > limit) continue;
    const otherDirection = other.direction;
    const otherLength = Math.hypot(otherDirection?.x || 0, otherDirection?.z || 0);
    if (otherLength < 0.001) continue;
    const ox = otherDirection.x / otherLength;
    const oz = otherDirection.z / otherLength;
    const headingDot = fx * ox + fz * oz;
    if (Math.abs(headingDot) > 0.82) continue;
    const side = fx * dz - fz * dx;
    if (side >= -0.15) continue;
    const towardUs = (ox * -dx + oz * -dz) / distance;
    if (towardUs < 0.3) continue;
    for (const junction of intersections) {
      const ownDx = junction.x - position.x;
      const ownDz = junction.z - position.z;
      const otherDx = junction.x - other.x;
      const otherDz = junction.z - other.z;
      const ownDistance = Math.hypot(ownDx, ownDz);
      const otherDistance = Math.hypot(otherDx, otherDz);
      if (ownDistance > limit || otherDistance > limit || ownDistance < 0.35 || otherDistance < 0.35) continue;
      const ownApproach = (ownDx * fx + ownDz * fz) / ownDistance;
      const otherApproach = (otherDx * ox + otherDz * oz) / otherDistance;
      if (ownApproach < 0.35 || otherApproach < 0.35) continue;
      const priorityDistance = Math.max(ownDistance, otherDistance);
      if (!nearest || priorityDistance < nearest.distance) {
        nearest = {
          yield: true,
          distance: priorityDistance,
          junctionId: String(junction.id),
          reason: 'vehicle-approaching-from-right-at-mapped-junction'
        };
      }
    }
  }
  return nearest;
}

export function shouldAhvazVehicleRecoverFromStall(stuckSeconds, cooldownSeconds = 0, speed = 0, thresholdSeconds = 5, minimumSpeed = 0.12) {
  if (!Number.isFinite(stuckSeconds) || !Number.isFinite(cooldownSeconds) || !Number.isFinite(speed)) return false;
  const threshold = Number.isFinite(thresholdSeconds) ? Math.max(1, thresholdSeconds) : 5;
  const minimum = Number.isFinite(minimumSpeed) ? Math.max(0, minimumSpeed) : 0.12;
  return stuckSeconds >= threshold && cooldownSeconds <= 0 && speed <= minimum;
}


// Deterministic parking registry for mapped OSM lots and building garages.
export function getAhvazParkingCapacity(tags = {}, fallback = 4) {
  const values = [tags['parking:spaces'], tags['capacity'], tags['building:parking:spaces']];
  for (const raw of values) {
    const value = Number.parseInt(String(raw ?? '').trim(), 10);
    if (Number.isFinite(value) && value > 0) return Math.max(1, Math.min(200, value));
  }
  return Number.isFinite(fallback) ? Math.max(1, Math.min(200, Math.trunc(fallback))) : 4;
}

export function classifyAhvazParkingFacility(tags = {}) {
  if (tags.amenity === 'parking') return tags.parking === 'underground' ? 'underground' : 'surface';
  if (tags.amenity === 'parking_entrance' || tags.parking === 'underground') return 'garage';
  if (tags.building === 'garage' || tags.building === 'parking') return 'building-garage';
  if (tags['parking:lane'] && tags['parking:lane'] !== 'no') return 'street';
  return null;
}

export function createAhvazParkingRegistry(facilities = []) {
  const entries = [];
  for (const facility of Array.isArray(facilities) ? facilities : []) {
    if (!facility || facility.id == null || !Number.isFinite(facility.x) || !Number.isFinite(facility.z)) continue;
    const tags = facility.tags || {};
    const kind = classifyAhvazParkingFacility(tags);
    if (!kind) continue;
    const capacity = getAhvazParkingCapacity(tags, facility.capacity ?? 4);
    const slots = Array.from({ length: capacity }, (_, index) => {
      const column = index % 5, row = Math.floor(index / 5);
      return {
        id: String(facility.id) + ':' + (index + 1),
        facilityId: String(facility.id),
        x: facility.x + (column - Math.min(2, (capacity - 1) % 5 / 2)) * 2.6,
        z: facility.z + row * 5.2,
        occupiedBy: null
      };
    });
    entries.push({ id: String(facility.id), kind, capacity, slots });
  }
  return { facilities: entries, reservations: new Map() };
}

export function reserveAhvazParkingSpot(registry, vehicleId, position, maxDistance = 250) {
  if (!registry || !(registry.reservations instanceof Map) || vehicleId == null ||
      !Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return null;
  const key = String(vehicleId);
  const existingId = registry.reservations.get(key);
  if (existingId) {
    for (const facility of registry.facilities || []) {
      const slot = facility.slots.find(item => item.id === existingId);
      if (slot) return { ...slot, facilityKind: facility.kind };
    }
    registry.reservations.delete(key);
  }
  const limit = Number.isFinite(maxDistance) ? Math.max(0, maxDistance) : 250;
  let nearest = null;
  for (const facility of registry.facilities || []) for (const slot of facility.slots || []) {
    if (slot.occupiedBy != null) continue;
    const distance = Math.hypot(slot.x - position.x, slot.z - position.z);
    if (distance > limit || (nearest && distance >= nearest.distance)) continue;
    nearest = { facility, slot, distance };
  }
  if (!nearest) return null;
  nearest.slot.occupiedBy = key;
  registry.reservations.set(key, nearest.slot.id);
  return { ...nearest.slot, distance: nearest.distance, facilityKind: nearest.facility.kind };
}

export function releaseAhvazParkingSpot(registry, vehicleId) {
  if (!registry || !(registry.reservations instanceof Map) || vehicleId == null) return false;
  const key = String(vehicleId), slotId = registry.reservations.get(key);
  if (!slotId) return false;
  for (const facility of registry.facilities || []) {
    const slot = facility.slots.find(item => item.id === slotId);
    if (slot && slot.occupiedBy === key) {
      slot.occupiedBy = null;
      registry.reservations.delete(key);
      return true;
    }
  }
  registry.reservations.delete(key);
  return false;
}

export async function createTrafficSimulation(cars, roadNetwork, trafficSignals = []) {
  trafficSignals=synchronizeTrafficSignalControllers(trafficSignals);
  const junctionNodes = (Array.isArray(roadNetwork?.nodes) ? roadNetwork.nodes : [])
    .filter(node => node && Array.isArray(node.edges) && node.edges.length >= 3 &&
      Number.isFinite(node.x) && Number.isFinite(node.z) && node.id != null);
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const sourceCars = cars || [];
  const routeSeed = sourceCars.reduce((seed, car, index) => {
    const x = Number.isFinite(car?.x) ? Math.round(car.x * 10) : 0;
    const z = Number.isFinite(car?.z) ? Math.round(car.z * 10) : 0;
    return (Math.imul(seed ^ x, 16777619) ^ z ^ (index + 1)) >>> 0;
  }, 1400) || 1400;
  const randomRoute = createAhvazTrafficRandom(routeSeed);
  const agents = sourceCars.map((car,index) => {
    const vehicle = new YUKA.Vehicle();
    vehicle.position.set(car.x,0,car.z);
    vehicle.maxSpeed = 3.2 + (index % 4) * 0.65;
    vehicle.maxForce = 8;
    vehicle.mass = 1;
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 5.2;
    manager.add(vehicle);
    return { car, vehicle, destination: null, turnIntent: null, speedLimit: 40 / 3.6, stuckSeconds: 0, recoveryCooldown: 0, waitingAtControl: false };
  });

  function plan(agent) {
    const { car, vehicle } = agent;
    const nodes = roadNetwork?.nodes || [];
    if (nodes.length < 2) return false;
    const candidates = nodes.filter(node => Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z)>35);
    const pool = candidates.length ? candidates : nodes;
    const target = pool[Math.floor(randomRoute()*pool.length)];
    const route = findRoadRoute(roadNetwork,{x:vehicle.position.x,z:vehicle.position.z},target);
    if (route.length < 2) return false;
    const path = new YUKA.Path();
    path.add(new YUKA.Vector3(vehicle.position.x,0,vehicle.position.z));
    for (const node of route) path.add(new YUKA.Vector3(node.x,0,node.z));
    vehicle.steering.clear();
    const follow = new YUKA.FollowPathBehavior(path,2.4);
    vehicle.steering.add(follow);
    const separation = new YUKA.SeparationBehavior();
    separation.weight = 1.1;
    vehicle.steering.add(separation);
    agent.destination = {x:target.x,z:target.z};
    agent.speedLimit = getAhvazRouteSpeedLimit(route);
    agent.turnIntent = getAhvazRouteTurnIntent(route);
    car.turnSignal = agent.turnIntent?.direction || null;
    car.turnSignalWaypoint = agent.turnIntent?.waypoint || null;
    return true;
  }

  agents.forEach(agent => {
    if (!plan(agent)) agent.vehicle.active = false;
  });

  let elapsedSeconds=0;
  let headlightsEnabled=false;
  let pedestrianCrossings=[];
  let pedestrianPresence=[];
  const pedestrianRequests=new Map();
  function nearestPedestrianCrossing(position,maxDistance=7.5){
    let nearest=null;
    for(const crossing of pedestrianCrossings){
      const distance=Math.hypot(crossing.x-position.x,crossing.z-position.z);
      if(distance<=maxDistance&&(!nearest||distance<nearest.distance)){
        const crossingId=getAhvazPedestrianCrossingId(crossing),expiresAt=pedestrianRequests.get(crossingId)||0;
        nearest={...crossing,id:crossingId,distance,requested:expiresAt>elapsedSeconds,remainingSeconds:Math.max(0,expiresAt-elapsedSeconds)};
      }
    }
    return nearest;
  }
  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph',
    count: agents.length,
    trafficSignals: trafficSignals.length,
    setHeadlightsEnabled(enabled){headlightsEnabled=Boolean(enabled);return headlightsEnabled;},
    setPedestrianPresence(records){pedestrianPresence=(Array.isArray(records)?records:[]).filter(person=>Number.isFinite(person?.x)&&Number.isFinite(person?.z));return pedestrianPresence.length;},
    setPedestrianCrossings(records){
      const unique=new Map();
      for(const crossing of Array.isArray(records)?records:[]){
        if(!Number.isFinite(crossing?.x)||!Number.isFinite(crossing?.z))continue;
        const id=getAhvazPedestrianCrossingId(crossing);
        if(!unique.has(id))unique.set(id,{...crossing,id});
      }
      pedestrianCrossings=[...unique.values()];
      return pedestrianCrossings.length;
    },
    getNearbyPedestrianCrossing(position,maxDistance=7.5){return nearestPedestrianCrossing(position,maxDistance);},
    requestPedestrianCrossing(position,durationSeconds=10){
      const crossing=nearestPedestrianCrossing(position,7.5);
      if(!crossing)return {ok:false,reason:'در نزدیکی تو گذرگاه عابر نقشه‌برداری‌شده‌ای نیست.'};
      const duration=Math.max(4,Math.min(20,Number(durationSeconds)||10));
      const expiresAt=Math.max(pedestrianRequests.get(crossing.id)||0,elapsedSeconds+duration);
      pedestrianRequests.set(crossing.id,expiresAt);
      return {ok:true,crossingId:crossing.id,distance:crossing.distance,expiresIn:expiresAt-elapsedSeconds};
    },
    getPlayerSignalDirective(position,direction) {
      let nearest=null;
      const length=Math.hypot(direction.x,direction.z);
      if(length<0.001)return null;
      const fx=direction.x/length,fz=direction.z/length;
      for(const signal of trafficSignals){
        const dx=signal.x-position.x,dz=signal.z-position.z,distance=Math.hypot(dx,dz);
        if(distance<0.5||distance>22)continue;
        const along=(dx*fx+dz*fz)/distance,lateral=Math.abs(dx*fz-dz*fx);
        if(along<0.58||lateral>4.5)continue;
        if(!nearest||distance<nearest.distance)nearest={distance,phase:getAhvazTrafficSignalPhase(signal,elapsedSeconds,{x:fx,z:fz}),signalId:signal.id,controllerId:signal.controllerId};
      }
      return nearest;
    },
    update(delta) {
      const step=Math.min(delta,0.05);elapsedSeconds+=step;
      for(const [id,expiresAt] of pedestrianRequests)if(expiresAt<=elapsedSeconds)pedestrianRequests.delete(id);
      for(const signal of trafficSignals){const phase=getAhvazTrafficSignalPhase(signal,elapsedSeconds);if(signal.lights)signal.lights.forEach((light,index)=>{light.material.emissiveIntensity=index===(phase==='red'?0:phase==='amber'?1:2)?1.8:.08;});}
      const trafficRecords = agents.filter(agent => agent.vehicle.active).map(agent => {
        const vehicle = agent.vehicle;
        const speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
        return { agent, x: vehicle.position.x, z: vehicle.position.z, speed,
          direction: speed > 0.08
            ? { x: vehicle.velocity.x / speed, z: vehicle.velocity.z / speed }
            : { x: vehicle.forward.x, z: vehicle.forward.z } };
      });
      const trafficIndex = createAhvazTrafficSpatialIndex(trafficRecords, 20);
      for(let index=0;index<agents.length;index++){
        const vehicle=agents[index].vehicle;if(!vehicle.active)continue;
        const baseSpeed=Math.min(8.3+(index%4)*1.1,agents[index].speedLimit);
        const velocityLength=Math.hypot(vehicle.velocity.x,vehicle.velocity.z);
        const direction=velocityLength>.08?{x:vehicle.velocity.x/velocityLength,z:vehicle.velocity.z/velocityLength}:{x:vehicle.forward.x,z:vehicle.forward.z};
        let leaderGap=Infinity,leaderSpeed=0;
        const nearbyRecords = trafficIndex.query(vehicle.position, 18);
        for (const record of nearbyRecords) {
          if (record.agent === agents[index]) continue;
          const dx = record.x - vehicle.position.x, dz = record.z - vehicle.position.z;
          const along = dx * direction.x + dz * direction.z;
          if (along <= 0.5 || along >= 18) continue;
          const lateral = Math.abs(dx * direction.z - dz * direction.x);
          if (lateral > 2.8) continue;
          if (direction.x * record.direction.x + direction.z * record.direction.z < 0.65) continue;
          const gap = Math.hypot(dx, dz);
          if (gap < leaderGap) { leaderGap = gap; leaderSpeed = record.speed; }
        }
        const followingSpeed=getAhvazVehicleFollowingSpeed(leaderGap,leaderSpeed,baseSpeed,5.2,3);
        const followingFactor=Math.min(1,followingSpeed/baseSpeed);
        if(followingSpeed<=.05&&Number.isFinite(leaderGap))vehicle.velocity.set(0,0,0);
        agents[index].waitingAtControl=false;
        const crossingApproach=getAhvazPedestrianCrossingApproach(vehicle.position,direction,pedestrianCrossings,28);
        const crossingRequested=crossingApproach&&((pedestrianRequests.get(crossingApproach.crossingId)||0)>elapsedSeconds||isAhvazPedestrianCrossingOccupied(crossingApproach.crossing,pedestrianPresence));
        const approach=getSignalApproach(vehicle,trafficSignals,elapsedSeconds);
        if(crossingRequested){
          agents[index].waitingAtControl=true;
          const stopOffset=4.8,stepMovement=baseSpeed*step;
          const allowed=getAhvazPedestrianStopLimit(crossingApproach.distance,stepMovement,true,stopOffset);
          vehicle.maxSpeed=baseSpeed*Math.min(followingFactor,Math.max(0,Math.min(1,(crossingApproach.distance-stopOffset)/7.5)));
          if(allowed<=1e-6||crossingApproach.distance<=stopOffset){vehicle.maxSpeed=0;vehicle.velocity.set(0,0,0);}
        }else if(approach&&(approach.phase==='red'||approach.phase==='amber')){
          agents[index].waitingAtControl=true;vehicle.maxSpeed=baseSpeed*Math.min(followingFactor,Math.max(0,Math.min(1,(approach.distance-3.1)/10)));if(approach.distance<3.1)vehicle.velocity.set(0,0,0);}
        else vehicle.maxSpeed=baseSpeed*followingFactor;
        const nearbyVehicles = nearbyRecords
          .filter(record => record.agent !== agents[index])
          .map(record => ({ x: record.x, z: record.z, direction: record.direction }));
        const junctionYield = getAhvazJunctionYieldDirective(vehicle.position, direction, nearbyVehicles, 7, junctionNodes);
        if (junctionYield) {
          agents[index].waitingAtControl = true;
          const approachFactor = Math.max(0, Math.min(1, (junctionYield.distance - 2.8) / 4.2));
          vehicle.maxSpeed = Math.min(vehicle.maxSpeed, baseSpeed * approachFactor);
          if (junctionYield.distance <= 2.8) vehicle.velocity.set(0, 0, 0);
        }
      }
      manager.update(step);
      for (let index=0;index<agents.length;index++) {
        const agent=agents[index];
        const {car,vehicle}=agent;
        if (!vehicle.active) continue;
        agent.recoveryCooldown = Math.max(0, agent.recoveryCooldown - step);
        const speedNow = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
        const destinationDistance = agent.destination
          ? Math.hypot(vehicle.position.x-agent.destination.x, vehicle.position.z-agent.destination.z)
          : Infinity;
        if (agent.waitingAtControl || destinationDistance < 8 || speedNow > 0.12) agent.stuckSeconds = 0;
        else agent.stuckSeconds += step;
        if (shouldAhvazVehicleRecoverFromStall(agent.stuckSeconds, agent.recoveryCooldown, speedNow)) {
          agent.stuckSeconds = 0;
          agent.recoveryCooldown = 10;
          if (!plan(agent)) vehicle.active = false;
          if (!vehicle.active) continue;
        }
        if (agent.destination && Math.hypot(vehicle.position.x-agent.destination.x,vehicle.position.z-agent.destination.z)<4.2) {
          if (!plan(agent)) vehicle.active = false;
        }
        if (!vehicle.active) continue;
        const turnWaypoint=agent.turnIntent?.waypoint;
        if (turnWaypoint) {
          const turnDistance=Math.hypot(vehicle.position.x-turnWaypoint.x,vehicle.position.z-turnWaypoint.z);
          if (turnDistance<=4.5) {
            agent.turnIntent=null;
            car.turnSignal=null;
            car.turnSignalWaypoint=null;
          } else {
            car.turnSignal=turnDistance<=28?agent.turnIntent.direction:null;
            car.turnSignalWaypoint=turnWaypoint;
          }
        } else {
          car.turnSignal=null;
          car.turnSignalWaypoint=null;
        }
        const baseSpeed=Math.min(8.3+(index%4)*1.1,agent.speedLimit);
        const braking=vehicle.maxSpeed<baseSpeed*.94 ||
          (vehicle.velocity.length()<.18 && vehicle.maxSpeed<baseSpeed*.99);
        car.lightState=getAhvazVehicleLightState(car.turnSignal,braking,elapsedSeconds,headlightsEnabled);
        applyAhvazVehicleLightState(car,car.lightState);
        car.x=vehicle.position.x;
        car.z=vehicle.position.z;
        car.angle=Math.hypot(vehicle.velocity.x,vehicle.velocity.y,vehicle.velocity.z)>0.2?Math.atan2(vehicle.velocity.x,vehicle.velocity.z):car.angle;
        if (car.g) {car.g.position.set(car.x,0,car.z);car.g.rotation.y=car.angle;}
        if (car.visual) {car.visual.position.set(car.x,0,car.z);car.visual.rotation.y=car.angle;}
        if (car.lights) {car.lights.position.set(car.x,0,car.z);car.lights.rotation.y=car.angle;}
      }
    }
  };
}
