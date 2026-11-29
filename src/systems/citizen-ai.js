import { createNpcSocialSimulation } from './npc-social.js';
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

function nearestNode(point, nodes) {
  let best = null, bestDistance = Infinity;
  for (const node of nodes) {
    const distance = (node.x-point.x)**2 + (node.z-point.z)**2;
    if (distance < bestDistance) { best = node; bestDistance = distance; }
  }
  return best;
}

export function findRoadRoute(network, fromPoint, toPoint) {
  const nodes = network?.nodes || [];
  if (nodes.length < 2) return [];
  const byId = new Map(nodes.map(node => [String(node.id), node]));
  const start = nearestNode(fromPoint, nodes), goal = nearestNode(toPoint, nodes);
  if (!start || !goal) return [];
  const distances = new Map([[start.id, 0]]);
  const previous = new Map();
  const open = new Set([start.id]);
  while (open.size) {
    let currentId = null, currentDistance = Infinity;
    for (const id of open) {
      const distance = distances.get(id) ?? Infinity;
      if (distance < currentDistance) { currentDistance = distance; currentId = id; }
    }
    if (currentId === null || currentId === goal.id) break;
    open.delete(currentId);
    const current = byId.get(currentId);
    for (const edge of current?.edges || []) {
      const next = String(edge.id);
      if (!byId.has(next)) continue;
      const candidate = currentDistance + Math.max(0.01, Number(edge.cost) || 1);
      if (candidate < (distances.get(next) ?? Infinity)) {
        distances.set(next, candidate);
        previous.set(next, currentId);
        open.add(next);
      }
    }
  }
  if (start.id !== goal.id && !previous.has(goal.id)) return [];
  const route = [goal];
  let cursor = goal.id;
  while (cursor !== start.id) {
    cursor = previous.get(cursor);
    if (!cursor) return [];
    route.push(byId.get(cursor));
  }
  route.reverse();
  return route;
}

function activityFor(hour, role) {
  if (hour < 6 || hour >= 21) return 'home';
  if (hour < 8) return 'morning';
  if (hour < 12) return 'work';
  if (hour < 14) return 'meal';
  if (hour < 18) return 'work';
  if (hour < 21) return 'leisure';
  return 'home';
}

function poiMatches(poi, activity, role) {
  const tags = poi.tags || {};
  const shop = String(tags.shop || '');
  const amenity = String(tags.amenity || '');
  const office = String(tags.office || '');
  if (activity === 'meal') return ['restaurant','cafe','fast_food','food_court'].includes(amenity) || ['bakery','convenience'].includes(shop);
  if (activity === 'leisure') return ['park','cafe','cinema','sports_centre','library'].includes(amenity) || ['books','clothes','mall'].includes(shop);
  if (activity === 'work') {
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
  if (activity === 'home') return nearestNode(citizen.origin, nodes);
  const local = nodes.filter(node => Math.hypot(node.x-citizen.p.position.x,node.z-citizen.p.position.z) < 55);
  const pool = local.length ? local : nodes;
  return pool[Math.floor(citizen.rand() * pool.length)];
}

export async function createCitizenAI(citizens, { roamRadius = 30, roadNetwork = null, savedState = {} } = {}) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const social = createNpcSocialSimulation(citizens, savedState);
  let activeNetwork = roadNetwork;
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

  function routeAgent(agent, activity) {
    const { citizen, vehicle } = agent;
    const destination = pickDestination(citizen, activeNetwork, activity);
    if (!destination) return false;
    const route = findRoadRoute(activeNetwork, {x:vehicle.position.x,z:vehicle.position.z}, destination);
    if (!route.length) return false;
    const path = new YUKA.Path();
    path.loop = false;
    path.add(new YUKA.Vector3(vehicle.position.x, 0, vehicle.position.z));
    for (const node of route) path.add(new YUKA.Vector3(node.x, 0, node.z));
    vehicle.steering.clear();
    const follow = new YUKA.FollowPathBehavior(path, 1.25);
    follow.weight = 1.0;
    vehicle.steering.add(follow);
    const separation = new YUKA.SeparationBehavior();
    separation.weight = 0.8;
    vehicle.steering.add(separation);
    agent.destination = {x:destination.x,z:destination.z};
    agent.reached = false;
    agent.behavior = follow;
    return true;
  }

  function applySchedule() {
    const slot = Math.floor(clock.hour / 2);
    for (const agent of agents) {
      if (agent.slot === slot) continue;
      agent.slot = slot;
      const activity = activityFor(clock.hour, agent.citizen.role);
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

  function setClock(nextClock = {}) {
    clock = { ...clock, ...nextClock };
    applySchedule();
  }

  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph + Dijkstra + FollowPathBehavior',
    schedule: 'role-aware daily routines',
    social: 'persistent personality, memories and relationships',
    count: agents.length,
    get socialInteractions() { return social.interactions; },
    snapshot() { return social.snapshot(); },
    setRoadNetwork,
    setClock,
    update(delta, nextClock) {
      if (nextClock) setClock(nextClock);
      manager.update(Math.min(delta, 0.05));
      social.update(clock);
      for (const agent of agents) {
        const { citizen, vehicle } = agent;
        const distance = agent.destination
          ? Math.hypot(vehicle.position.x-agent.destination.x, vehicle.position.z-agent.destination.z)
          : Infinity;
        if (distance < 2.1 && !agent.reached) {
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
