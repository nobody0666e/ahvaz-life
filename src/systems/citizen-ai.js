import { createNpcSocialSimulation, getNpcActivity } from './npc-social.js';
import { createAhvazBusStopQueue, getAhvazBusQueuePosition } from './bus-stop-queue.js';
// Yuka-backed pedestrian AI: OSM-road routing, daily routines and crowd separation.
// Yuka is MIT licensed. ANIMA remains responsible for humanoid rigs and animation.
const YUKA_MODULE_URL = 'https://esm.sh/yuka@0.7.8';
let yukaPromise;

function loadYuka() {
  if (!yukaPromise) {
    yukaPromise = import(YUKA_MODULE_URL).then(module => {
      for (const name of ['EntityManager','Vehicle','WanderBehavior','Path','Vector3','FollowPathBehavior','SeparationBehavior']) {
        if (!module[name]) throw new Error('Yuka export unavailable: ' + name);
      }
      return module;
    });
  }
  return yukaPromise;
}

const ROAD_GRAPH_CACHE = new WeakMap();
const ROAD_GRID_CELL_METERS = 128;

function buildRoadGraphIndex(network) {
  if (!network || typeof network !== 'object') return { nodes: [], byId: new Map(), grid: new Map() };
  const cached = ROAD_GRAPH_CACHE.get(network);
  if (cached && cached.nodes === network.nodes) return cached;
  const nodes = Array.isArray(network.nodes) ? network.nodes : [];
  const byId = new Map();
  const grid = new Map();
  let minGX = Infinity, maxGX = -Infinity, minGZ = Infinity, maxGZ = -Infinity;
  for (const node of nodes) {
    if (!node || !Number.isFinite(node.x) || !Number.isFinite(node.z) || node.id == null) continue;
    const id = String(node.id);
    byId.set(id, node);
    const gx = Math.floor(node.x / ROAD_GRID_CELL_METERS);
    const gz = Math.floor(node.z / ROAD_GRID_CELL_METERS);
    minGX = Math.min(minGX, gx); maxGX = Math.max(maxGX, gx);
    minGZ = Math.min(minGZ, gz); maxGZ = Math.max(maxGZ, gz);
    const key = gx + ':' + gz;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(node);
  }
  const index = { nodes, byId, grid, minGX, maxGX, minGZ, maxGZ };
  ROAD_GRAPH_CACHE.set(network, index);
  return index;
}

function nearestNode(point, nodes, index = null) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  if (!index || !index.grid.size) {
    let best = null, bestDistance = Infinity;
    for (const node of nodes || []) {
      const distance = (node.x-point.x)**2 + (node.z-point.z)**2;
      if (distance < bestDistance) { best = node; bestDistance = distance; }
    }
    return best;
  }

  const cell = ROAD_GRID_CELL_METERS;
  const cx = Math.floor(point.x / cell), cz = Math.floor(point.z / cell);
  let best = null, bestDistance = Infinity;
  const maxRing = Math.max(0, cx-index.minGX, index.maxGX-cx, cz-index.minGZ, index.maxGZ-cz);
  if (maxRing > 256) return nearestNode(point, index.nodes);
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let gx = cx-ring; gx <= cx+ring; gx++) {
      for (let gz = cz-ring; gz <= cz+ring; gz++) {
        if (ring && Math.abs(gx-cx) !== ring && Math.abs(gz-cz) !== ring) continue;
        const bucket = index.grid.get(gx + ':' + gz);
        if (!bucket) continue;
        for (const node of bucket) {
          const distance = (node.x-point.x)**2 + (node.z-point.z)**2;
          if (distance < bestDistance) { best = node; bestDistance = distance; }
        }
      }
    }
    if (best) {
      const left = (cx-ring) * cell;
      const right = (cx+ring+1) * cell;
      const top = (cz-ring) * cell;
      const bottom = (cz+ring+1) * cell;
      const outsideDistance = Math.min(point.x-left, right-point.x, point.z-top, bottom-point.z);
      if (outsideDistance * outsideDistance >= bestDistance) break;
    }
  }
  return best;
}

function heapPush(heap, item) {
  let index = heap.length;
  heap.push(item);
  while (index > 0) {
    const parent = (index - 1) >> 1;
    if (heap[parent].priority <= item.priority) break;
    heap[index] = heap[parent];
    index = parent;
  }
  heap[index] = item;
}

function heapPop(heap) {
  if (!heap.length) return null;
  const first = heap[0];
  const last = heap.pop();
  if (heap.length) {
    let index = 0;
    while (true) {
      const left = index * 2 + 1, right = left + 1;
      if (left >= heap.length) break;
      let child = left;
      if (right < heap.length && heap[right].priority < heap[left].priority) child = right;
      if (heap[child].priority >= last.priority) break;
      heap[index] = heap[child];
      index = child;
    }
    heap[index] = last;
  }
  return first;
}

export function findRoadRoute(network, fromPoint, toPoint) {
  const index = buildRoadGraphIndex(network);
  if (index.nodes.length < 2) return [];
  const start = nearestNode(fromPoint, index.nodes, index);
  const goal = nearestNode(toPoint, index.nodes, index);
  if (!start || !goal) return [];
  if (String(start.id) === String(goal.id)) return [start];

  const distances = new Map([[String(start.id), 0]]);
  const previous = new Map();
  const open = [];
  heapPush(open, { id: String(start.id), priority: 0 });
  while (open.length) {
    const currentEntry = heapPop(open);
    const currentId = currentEntry.id;
    const currentDistance = distances.get(currentId);
    if (currentDistance == null) continue;
    if (currentEntry.distance != null && currentEntry.distance > currentDistance) continue;
    if (currentId === String(goal.id)) break;
    const current = index.byId.get(currentId);
    for (const edge of current?.edges || []) {
      const next = String(edge.id);
      if (!index.byId.has(next)) continue;
      const cost = Number(edge.cost);
      const candidate = currentDistance + (Number.isFinite(cost) && cost > 0 ? cost : 1);
      if (candidate < (distances.get(next) ?? Infinity)) {
        distances.set(next, candidate);
        previous.set(next, currentId);
        heapPush(open, { id: next, priority: candidate, distance: candidate });
      }
    }
  }
  const goalId = String(goal.id);
  if (!previous.has(goalId)) return [];
  const route = [goal];
  let cursor = goalId;
  while (cursor !== String(start.id)) {
    cursor = previous.get(cursor);
    if (!cursor) return [];
    route.push(index.byId.get(cursor));
  }
  route.reverse();
  return route;
}

export function findPedestrianCrossingRoute(network, fromPoint, toPoint, crossings = []) {
  if (!fromPoint || !toPoint || !Number.isFinite(fromPoint.x) || !Number.isFinite(fromPoint.z) || !Number.isFinite(toPoint.x) || !Number.isFinite(toPoint.z)) return null;
  const dx=toPoint.x-fromPoint.x,dz=toPoint.z-fromPoint.z,lengthSquared=dx*dx+dz*dz;
  if(lengthSquared<16)return null;
  let best=null;
  for(const crossing of Array.isArray(crossings)?crossings:[]){
    if(!Number.isFinite(crossing?.x)||!Number.isFinite(crossing?.z))continue;
    const yaw=Number.isFinite(crossing.yaw)?crossing.yaw:0,nx=-Math.sin(yaw),nz=Math.cos(yaw);
    const sx=fromPoint.x-crossing.x,sz=fromPoint.z-crossing.z,ex=toPoint.x-crossing.x,ez=toPoint.z-crossing.z;
    const startSide=sx*nx+sz*nz,endSide=ex*nx+ez*nz;
    if(startSide*endSide>=-2.25)continue;
    const t=((crossing.x-fromPoint.x)*dx+(crossing.z-fromPoint.z)*dz)/lengthSquared;
    if(t<.08||t>.92)continue;
    const miss=Math.hypot(fromPoint.x+dx*t-crossing.x,fromPoint.z+dz*t-crossing.z);
    if(miss>5.5)continue;
    const offset=Math.max(1.5,Math.min(9,(Number(crossing.span)||3)*.5))+1.25,direction=Math.sign(startSide)||1;
    const entry={x:crossing.x+nx*direction*offset,z:crossing.z+nz*direction*offset};
    const exit={x:crossing.x-nx*direction*offset,z:crossing.z-nz*direction*offset};
    const beforeRoute=findRoadRoute(network,fromPoint,entry),afterRoute=findRoadRoute(network,exit,toPoint);
    if(!beforeRoute.length||!afterRoute.length)continue;
    const routeLength=route=>route.reduce((sum,node,index)=>index?sum+Math.hypot(node.x-route[index-1].x,node.z-route[index-1].z):sum,0);
    const score=routeLength(beforeRoute)+routeLength(afterRoute)+offset*2+miss*2;
    if(!best||score<best.score)best={score,crossing:{...crossing},entry,center:{x:crossing.x,z:crossing.z},exit,beforeRoute,afterRoute};
  }
  return best;
}

export function poiMatches(poi, activity, role) {
  const tags = poi.tags || {};
  const shop = String(tags.shop || '');
  const amenity = String(tags.amenity || '');
  const office = String(tags.office || '');
  if (activity === 'meal') return ['restaurant','cafe','fast_food','food_court'].includes(amenity) || ['bakery','convenience'].includes(shop);
  if (activity === 'leisure') return ['park','cafe','cinema','sports_centre','library'].includes(amenity) || ['books','clothes','mall'].includes(shop);
  if (activity === 'work') {
    if (role.includes('املاک') || role.includes('صاحب‌خانه')) return shop === 'estate_agent' || office === 'estate_agent' || amenity === 'estate_agent';
    if (role.includes('تعمیرکار ساختمان')) {
      const craft = String(tags.craft || '');
      const service = String(tags.service || '');
      return ['hardware','building_materials','paint'].includes(shop) ||
        ['carpenter','plumber','electrician','handyman','roofer','painter','builder'].includes(craft) ||
        ['workshop','construction','building_maintenance'].includes(amenity) ||
        ['construction','building_maintenance'].includes(service) ||
        ['construction','building_maintenance'].includes(office);
    }
    if (role.includes('دانشجو')) return ['university','college','school'].includes(amenity);
    if (role.includes('راننده')) return ['taxi','bus_station','fuel'].includes(amenity);
    if (role.includes('فروشنده') || role.includes('مغازه‌دار') || role.includes('کافه')) return !!shop || ['marketplace','retail','cafe','restaurant'].includes(amenity);
    if (role.includes('کارمند') || role.includes('برنامه‌نویس') || role.includes('طراح')) return !!office || ['bank','townhall','office'].includes(amenity);
    return !!shop || !!office || ['school','hospital','clinic','university'].includes(amenity);
  }
  if (activity === 'morning') return ['cafe','bakery'].includes(amenity) || ['bakery','convenience'].includes(shop);
  return false;
}

function pickDestination(citizen, network, activity) {
  const pois = (network?.pois || []).filter(poi => poiMatches(poi, activity, citizen.role));
  if (pois.length) return pois[Math.floor(citizen.rand() * pois.length)];
  const nodes = network?.nodes || [];
  if (!nodes.length) return null;
  if (activity === 'home') return nearestNode(citizen.origin, nodes, buildRoadGraphIndex(network));
  const local = nodes.filter(node => Math.hypot(node.x-citizen.p.position.x,node.z-citizen.p.position.z) < 55);
  const pool = local.length ? local : nodes;
  return pool[Math.floor(citizen.rand() * pool.length)];
}

export async function createCitizenAI(citizens, { roamRadius = 30, roadNetwork = null, savedState = {} } = {}) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const social = createNpcSocialSimulation(citizens, savedState);
  let activeNetwork = roadNetwork;
  let pedestrianCrossings = [];
  let clock = { hour: 8, minute: 0, day: 1 };
  const agents = citizens.map(citizen => {
    const vehicle = new YUKA.Vehicle();
    vehicle.maxSpeed = Math.max(0.55, citizen.speed);
    vehicle.maxForce = 7;
    vehicle.mass = 1;
    vehicle.position.set(citizen.p.position.x, 0, citizen.p.position.z);
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 2.8;
    vehicle.steering.add(new YUKA.WanderBehavior(1.2, 4, 2.4));
    vehicle.steering.add(new YUKA.SeparationBehavior());
    manager.add(vehicle);
    return { citizen, vehicle, slot: -1, destination: null, reached: false, behavior: null };
  });

  function routeAgent(agent, activity, forcedDestination = null) {
    const { citizen, vehicle } = agent;
    const destination = forcedDestination || pickDestination(citizen, activeNetwork, activity);
    if (!destination) return false;
    const fromPoint={x:vehicle.position.x,z:vehicle.position.z};
    const crossingRoute=findPedestrianCrossingRoute(activeNetwork,fromPoint,destination,pedestrianCrossings);
    const route=crossingRoute?crossingRoute.beforeRoute:findRoadRoute(activeNetwork,fromPoint,destination);
    if (!route.length) return false;
    const path = new YUKA.Path();
    path.loop = false;
    path.add(new YUKA.Vector3(vehicle.position.x, 0, vehicle.position.z));
    for (const node of route) path.add(new YUKA.Vector3(node.x, 0, node.z));
    if(crossingRoute){path.add(new YUKA.Vector3(crossingRoute.entry.x,0,crossingRoute.entry.z));path.add(new YUKA.Vector3(crossingRoute.center.x,0,crossingRoute.center.z));path.add(new YUKA.Vector3(crossingRoute.exit.x,0,crossingRoute.exit.z));for(const node of crossingRoute.afterRoute)path.add(new YUKA.Vector3(node.x,0,node.z));}
    vehicle.steering.clear();
    const follow = new YUKA.FollowPathBehavior(path, 1.25);
    follow.weight = 1.0;
    vehicle.steering.add(follow);
    const separation = new YUKA.SeparationBehavior();
    separation.weight = 0.8;
    vehicle.steering.add(separation);
    const reachedPoint = destination.snapToRoad && route.length ? (crossingRoute?.afterRoute?.at(-1) || route[route.length - 1]) : destination;
    agent.destination = {x:reachedPoint.x,z:reachedPoint.z};
    agent.crossingRoute = crossingRoute;
    agent.reached = false;
    agent.behavior = follow;
    return true;
  }

  function applySchedule() {
    const slot = clock.hour;
    for (const agent of agents) {
      if (agent.slot === slot) continue;
      agent.slot = slot;
      if (agent.dispatched) continue;
      const activity = getNpcActivity(clock.hour, agent.citizen.role, agent.citizen.social?.routine);
      if (!routeAgent(agent, activity)) {
        agent.vehicle.steering.clear();
        agent.vehicle.steering.add(new YUKA.WanderBehavior(1.2, 4, 2.4));
        const separation = new YUKA.SeparationBehavior();
        separation.weight = 0.8;
        agent.vehicle.steering.add(separation);
        agent.destination = null;
      }
    }
  }

  function setRoadNetwork(network) {
    activeNetwork = network;
    agents.forEach(agent => { agent.slot = -1; });
    applySchedule();
  }

  function dispatchToWork(citizenId) {
    const agent = agents.find(item => item.citizen.id === citizenId);
    if (!agent) return { ok: false, message: 'شهروند موردنظر در شهر فعال نیست.' };
    if (!activeNetwork?.nodes?.length) return { ok: false, message: 'شبکه مسیرهای شهر هنوز آماده نیست.' };
    const maintenancePois = (activeNetwork.pois || []).filter(poi => Number.isFinite(poi?.x) && Number.isFinite(poi?.z) && poiMatches(poi, 'work', agent.citizen.role));
    if (!maintenancePois.length) return { ok: false, message: 'مقصد تعمیرگاهی معتبر در داده‌های نقشه پیدا نشد.' };
    const candidates = maintenancePois.slice().sort((a, b) =>
      Math.hypot(a.x - agent.vehicle.position.x, a.z - agent.vehicle.position.z) -
      Math.hypot(b.x - agent.vehicle.position.x, b.z - agent.vehicle.position.z)
    );
    let routed = false;
    for (const destination of candidates) {
      if (routeAgent(agent, 'work', destination)) { routed = true; break; }
    }
    if (!routed) return { ok: false, message: 'برای مقصدهای تعمیرگاهی مسیر پیاده‌روی پیوسته پیدا نشد.' };
    agent.dispatched = true;
    return { ok: true, destination: agent.destination, message: 'مسیر مستقیم به نزدیک‌ترین مقصد تعمیرگاهی نقشه تنظیم شد.' };
  }

  function dispatchToPosition(citizenId, point, label = 'محل مأموریت') {
    const agent = agents.find(item => item.citizen.id === citizenId);
    if (!agent) return { ok: false, message: 'شهروند موردنظر در شهر فعال نیست.' };
    if (!activeNetwork?.nodes?.length) return { ok: false, message: 'شبکه مسیرهای شهر هنوز آماده نیست.' };
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return { ok: false, message: 'مختصات مقصد معتبر نیست.' };
    const destination = { x: point.x, z: point.z, name: label, tags: { name: label }, snapToRoad: true };
    if (!routeAgent(agent, 'work', destination)) return { ok: false, message: 'مسیر پیاده‌روی پیوسته تا ساختمان هدف پیدا نشد.' };
    agent.dispatched = true;
    return { ok: true, destination: agent.destination, message: 'مسیر پیاده‌روی تا نزدیک‌ترین نقطهٔ دسترسی خیابانی ساختمان تنظیم شد.' };
  }

  function releaseWorkDispatch(citizenId) {
    const agent = agents.find(item => item.citizen.id === citizenId);
    if (!agent || !agent.dispatched) return false;
    agent.dispatched = false;
    agent.slot = -1;
    applySchedule();
    return true;
  }

  function setPedestrianCrossings(records) {
    const unique=new Map();
    for(const crossing of Array.isArray(records)?records:[]){if(!Number.isFinite(crossing?.x)||!Number.isFinite(crossing?.z))continue;const id=String(crossing.id??`${crossing.roadId??'road'}:${Math.round(crossing.x*10)}:${Math.round(crossing.z*10)}`);if(!unique.has(id))unique.set(id,{...crossing,id});}
    pedestrianCrossings=[...unique.values()];agents.forEach(agent=>{agent.slot=-1;});applySchedule();return pedestrianCrossings.length;
  }


  const transitBusPositions = new Map();
  const busStopQueue = createAhvazBusStopQueue({ spacing: 1.15, maxLength: 32 });

  function getBusStopQueueId(stop) {
    return stop?.id != null ? String(stop.id) : `${Math.round(stop.x * 10)}:${Math.round(stop.z * 10)}`;
  }

  function repositionBusQueue(stop, busId) {
    const stopId = getBusStopQueueId(stop);
    const queued = busStopQueue.snapshot(stopId, busId);
    for (const entry of queued) {
      const agent = agents.find(item => String(item.citizen.id) === entry.passengerId);
      if (!agent || agent.onBus) continue;
      const target = getAhvazBusQueuePosition(stop, entry.index);
      if (!target) continue;
      const current = agent.busQueue?.target;
      if (current && Math.hypot(current.x - target.x, current.z - target.z) < 0.1) continue;
      agent.busQueue = { stopId, busId: String(busId), target };
      if (Math.hypot(agent.vehicle.position.x - target.x, agent.vehicle.position.z - target.z) > 0.65) {
        routeAgent(agent, 'bus-queue', { ...target, name: 'صف ایستگاه اتوبوس', snapToRoad: false });
      } else {
        agent.vehicle.steering.clear();
        agent.vehicle.velocity.set(0, 0, 0);
        agent.destination = target;
      }
    }
    return queued.length;
  }

  function queueAtBusStop(stop, { radius = 18, busId = 'player' } = {}) {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return 0;
    const stopId = getBusStopQueueId(stop), id = String(busId);
    const nearby = agents
      .filter(agent => !agent.onBus && !agent.busQueue)
      .map(agent => ({ agent, distance: Math.hypot(agent.vehicle.position.x - stop.x, agent.vehicle.position.z - stop.z) }))
      .filter(item => item.distance <= Math.max(1, radius))
      .sort((a, b) => a.distance - b.distance);
    for (const { agent } of nearby) {
      const result = busStopQueue.enqueue(agent.citizen.id, stopId, id);
      if (result.ok) agent.busQueue = { stopId, busId: id, target: null };
    }
    return repositionBusQueue(stop, id);
  }

  function releaseBusStopQueue(stop, { busId = 'player' } = {}) {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return 0;
    const stopId = getBusStopQueueId(stop), id = String(busId);
    busStopQueue.clear(stopId, id);
    let released = 0;
    for (const agent of agents) {
      if (agent.busQueue?.stopId !== stopId || agent.busQueue?.busId !== id) continue;
      agent.busQueue = null;
      agent.slot = -1;
      released++;
    }
    if (released) applySchedule();
    return released;
  }

  function boardAtBusStop(stop, { capacity = 8, radius = 18, busId = 'player' } = {}) {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return 0;
    const id = String(busId);
    const onboard = agents.filter(agent => agent.onBus && agent.transitBusId === id).length;
    let seats = Math.max(0, Math.floor(capacity) - onboard);
    const stopId = getBusStopQueueId(stop);
    const queued = busStopQueue.snapshot(stopId, id);
    if (queued.length) {
      let boarded = 0;
      while (seats > 0 && queued.length) {
        const first = queued[0];
        const agent = agents.find(item => String(item.citizen.id) === first.passengerId);
        if (!agent || agent.onBus) {
          busStopQueue.dequeue(first.passengerId, stopId, id);
          queued.shift();
          continue;
        }
        const distance = Math.hypot(agent.vehicle.position.x - stop.x, agent.vehicle.position.z - stop.z);
        if (distance > Math.max(2.4, radius * 0.2)) break;
        busStopQueue.dequeue(first.passengerId, stopId, id);
        agent.busQueue = null;
        agent.onBus = true;
        agent.transitBusId = id;
        agent.vehicle.steering.clear();
        agent.vehicle.velocity.set(0, 0, 0);
        agent.citizen.p.visible = false;
        seats--;
        boarded++;
        queued.shift();
      }
      repositionBusQueue(stop, id);
      return boarded;
    }
    const available = agents.filter(agent => !agent.onBus && !agent.busQueue)
      .map(agent => ({ agent, distance: Math.hypot(agent.vehicle.position.x - stop.x, agent.vehicle.position.z - stop.z) }))
      .filter(item => item.distance <= Math.max(1, radius))
      .sort((a, b) => a.distance - b.distance);
    const boarded = available.slice(0, seats);
    for (const { agent } of boarded) {
      agent.onBus = true;
      agent.transitBusId = id;
      agent.vehicle.steering.clear();
      agent.vehicle.velocity.set(0, 0, 0);
      agent.citizen.p.visible = false;
    }
    return boarded.length;
  }

  function setTransitBusPosition(position, busId = 'player') {
    const id = String(busId);
    if (position && Number.isFinite(position.x) && Number.isFinite(position.z)) {
      transitBusPositions.set(id, { x: position.x, z: position.z });
    } else {
      transitBusPositions.delete(id);
    }
    return agents.filter(agent => agent.onBus && agent.transitBusId === id).length;
  }

  function disembarkAtBusStop(stop, busId = 'player') {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return 0;
    const id = String(busId);
    const passengers = agents.filter(agent => agent.onBus && agent.transitBusId === id);
    passengers.forEach((agent, index) => {
      const angle = index * 2.399963229728653;
      const radius = 2.2 + Math.floor(index / 8) * 1.1;
      const x = stop.x + Math.cos(angle) * radius, z = stop.z + Math.sin(angle) * radius;
      agent.onBus = false;
      agent.transitBusId = null;
      agent.vehicle.position.set(x, 0, z);
      agent.vehicle.velocity.set(0, 0, 0);
      agent.citizen.p.position.set(x, 0, z);
      agent.citizen.p.visible = true;
      agent.slot = -1;
    });
    transitBusPositions.delete(id);
    if (passengers.length) applySchedule();
    return passengers.length;
  }

  function setClock(nextClock = {}) {
    clock = { ...clock, ...nextClock };
    applySchedule();
  }

  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph + indexed nearest-node lookup + binary-heap Dijkstra + FollowPathBehavior',
    schedule: 'role-aware daily routines',
    social: 'persistent personality, memories and relationships',
    count: agents.length,
    get socialInteractions() { return social.interactions; },
    snapshot() { return social.snapshot(); },
    setRoadNetwork,
    dispatchToWork,
    dispatchToPosition,
    releaseWorkDispatch,
    setPedestrianCrossings,
    setClock,
    queueAtBusStop,
    releaseBusStopQueue,
    boardAtBusStop,
    setTransitBusPosition,
    disembarkAtBusStop,
    get onboardPassengers() { return agents.filter(agent => agent.onBus).length; },
    update(delta, nextClock) {
      if (nextClock) setClock(nextClock);
      manager.update(Math.min(delta, 0.05));
      social.update(clock);
      for (const agent of agents) {
        const { citizen, vehicle } = agent;
        if (agent.onBus) {
          const busPosition = transitBusPositions.get(agent.transitBusId);
          if (busPosition) vehicle.position.set(busPosition.x, 0, busPosition.z);
          vehicle.velocity.set(0, 0, 0);
          citizen.p.visible = false;
          citizen.p.position.set(vehicle.position.x, 0, vehicle.position.z);
          continue;
        }
        if (agent.busQueue?.target && Math.hypot(vehicle.position.x - agent.busQueue.target.x, vehicle.position.z - agent.busQueue.target.z) < 0.7) {
          vehicle.steering.clear();
          vehicle.velocity.set(0, 0, 0);
        }
        const distance = agent.destination
          ? Math.hypot(vehicle.position.x-agent.destination.x, vehicle.position.z-agent.destination.z)
          : Infinity;
        if (distance < 2.1 && !agent.reached && !agent.busQueue) {
          agent.reached = true;
          vehicle.steering.clear();
          vehicle.steering.add(new YUKA.WanderBehavior(0.45, 1.5, 0.5));
          const separation = new YUKA.SeparationBehavior();
          separation.weight = 0.65;
          vehicle.steering.add(separation);
        }
        const dx = vehicle.position.x - citizen.origin.x;
        const dz = vehicle.position.z - citizen.origin.z;
        if (Math.hypot(dx,dz) > roamRadius * 2.8) {
          vehicle.position.set(citizen.origin.x + dx * 0.82, 0, citizen.origin.z + dz * 0.82);
          vehicle.velocity.set(0,0,0);
        }
        citizen.p.position.set(vehicle.position.x, 0, vehicle.position.z);
        citizen.velocity.set(vehicle.velocity.x, 0, vehicle.velocity.z);
        if (citizen.velocity.lengthSq() > 0.0064) {
          citizen.p.rotation.y = Math.atan2(citizen.velocity.x, citizen.velocity.z);
        }
        citizen.locomotion.update(delta, citizen.velocity);
      }
    }
  };
}
