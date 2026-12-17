// Road-network traffic simulation using Yuka steering and OSM street topology.
import { findRoadRoute } from './citizen-ai.js';
import { getBusPassengerCapacity, getAvailableBusBoardingCapacity, getWaitingPassengersAtStop, interpolatePassengerPosition, planPassengerBoarding, planPassengerAlighting } from './bus-passenger-ai.js';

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

export function syncBusPassengerVisuals(bus) {
  if (!bus?.userData) return;
  const passengers = Array.isArray(bus.userData.passengers) ? bus.userData.passengers : [];
  const onboard = passengers
    .map(passenger => passenger?.citizen)
    .filter(citizen => citizen?.onBus === true);
  const visuals = Array.isArray(bus.userData.passengerVisuals) ? bus.userData.passengerVisuals : [];
  const assigned = new Set();

  // Preserve each rider's visual slot while they remain onboard. This keeps
  // identities stable when another passenger boards or leaves the vehicle.
  for (const visual of visuals) {
    const citizen = onboard.find(candidate => candidate === visual.userData?.citizen);
    if (citizen) {
      visual.visible = true;
      assigned.add(citizen);
    } else {
      visual.visible = false;
      visual.userData.citizen = null;
      visual.userData.citizenId = null;
    }
  }

  for (const citizen of onboard) {
    if (assigned.has(citizen)) continue;
    const visual = visuals.find(candidate => !candidate.visible && !candidate.userData?.citizen);
    if (!visual) break;
    visual.userData.citizen = citizen;
    visual.userData.citizenId = citizen.id ?? citizen.citizenId ?? null;
    visual.visible = true;
    assigned.add(citizen);
  }
  bus.userData.visiblePassengerCount = onboard.length;
}

export function getBusStopRoadYaw(stop, roadNetwork, nodeIndex = null) {
  if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) return null;
  const nodes = Array.isArray(roadNetwork?.nodes) ? roadNetwork.nodes : [];
  const byId = nodeIndex || new Map(nodes.filter(node => node?.id != null).map(node => [String(node.id), node]));
  let best = null;
  for (const node of nodes) {
    if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z)) continue;
    for (const edge of Array.isArray(node.edges) ? node.edges : []) {
      const next = byId.get(String(edge?.id));
      if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.z)) continue;
      const dx = next.x - node.x, dz = next.z - node.z;
      const lengthSq = dx*dx + dz*dz;
      if (lengthSq < 0.1) continue;
      const t = Math.max(0, Math.min(1, ((stop.x-node.x)*dx + (stop.z-node.z)*dz) / lengthSq));
      const x = node.x + dx*t, z = node.z + dz*t;
      const distance = Math.hypot(stop.x-x, stop.z-z);
      if (!best || distance < best.distance) best = { distance, yaw: Math.atan2(-dz, dx) };
    }
  }
  return best?.yaw ?? null;
}

export function getAhvazBusRouteStops(pois, roadNetwork = null) {
  const seen = new Set();
  const nodes = Array.isArray(roadNetwork?.nodes) ? roadNetwork.nodes : [];
  const nodeIndex = new Map(nodes.filter(node => node?.id != null).map(node => [String(node.id), node]));
  return (Array.isArray(pois) ? pois : [])
    .filter(poi => Number.isFinite(poi?.x) && Number.isFinite(poi?.z) &&
      (poi.tags?.public_transport === 'platform' || poi.tags?.highway === 'bus_stop'))
    .filter(poi => {
      const key = String(poi.id ?? Math.round(poi.x) + ':' + Math.round(poi.z));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(poi => {
      const stop = {
        id: String(poi.id ?? Math.round(poi.x) + ':' + Math.round(poi.z)),
        x: poi.x,
        z: poi.z,
        name: String(poi.tags?.name || 'ایستگاه اتوبوس')
      };
      const yaw = getBusStopRoadYaw(stop, roadNetwork, nodeIndex);
      if (yaw !== null) stop.yaw = yaw;
      return stop;
    });
}

export async function createTrafficSimulation(cars, roadNetwork) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const busStops = getAhvazBusRouteStops(roadNetwork?.pois, roadNetwork);
  let citizens = [];
  const agents = (cars || []).map((car,index) => {
    const vehicle = new YUKA.Vehicle();
    vehicle.position.set(car.x,0,car.z);
    vehicle.maxSpeed = car?.isBus ? 4.1 : 3.2 + (index % 4) * 0.65;
    vehicle.maxForce = 8;
    vehicle.mass = 1;
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 5.2;
    manager.add(vehicle);
    return { car, vehicle, destination: null, snappedToRoad: false, lastStopId: null, targetStop: null, dwellRemaining: 0, passengerExchangeDone: false, passengerTransitions: [] };
  });

  function plan(agent) {
    const { car, vehicle } = agent;
    const nodes = roadNetwork?.nodes || [];
    if (nodes.length < 2) return false;
    if (car.isBus && !agent.snappedToRoad) {
      const nearest = nodes.reduce((best,node) => {
        const distance = Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z);
        return !best || distance < best.distance ? {node,distance} : best;
      }, null);
      if (nearest) {
        vehicle.position.set(nearest.node.x,0,nearest.node.z);
        car.x=nearest.node.x;car.z=nearest.node.z;agent.snappedToRoad=true;
        if (car.g) car.g.position.set(car.x,0,car.z);
      }
    }
    let target, route;
    if (car.isBus && busStops.length) {
      const candidates = busStops
        .filter(stop => stop.id !== agent.lastStopId)
        .map(stop => ({stop,distance:Math.hypot(stop.x-vehicle.position.x,stop.z-vehicle.position.z)}))
        .filter(item => item.distance > 12)
        .sort((a,b) => a.distance-b.distance);
      if (!candidates.length) {
        candidates.push(...busStops
          .map(stop => ({stop,distance:Math.hypot(stop.x-vehicle.position.x,stop.z-vehicle.position.z)}))
          .sort((a,b) => b.distance-a.distance));
      }
      for (const candidate of candidates) {
        const candidateRoute = findRoadRoute(roadNetwork,{x:vehicle.position.x,z:vehicle.position.z},candidate.stop);
        if (candidateRoute.length >= 2) {
          agent.targetStop = candidate.stop;
          target = candidate.stop;
          route = candidateRoute;
          break;
        }
      }
      if (!route) return false;
    } else {
      const candidates = nodes.filter(node => Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z)>35);
      const pool = candidates.length ? candidates : nodes;
      target = pool[Math.floor(Math.random()*pool.length)];
      agent.targetStop = null;
      route = findRoadRoute(roadNetwork,{x:vehicle.position.x,z:vehicle.position.z},target);
      if (route.length < 2) return false;
    }
    const path = new YUKA.Path();
    path.add(new YUKA.Vector3(vehicle.position.x,0,vehicle.position.z));
    for (const node of route) {
      if (Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z) < 0.6) continue;
      path.add(new YUKA.Vector3(node.x,0,node.z));
    }
    vehicle.steering.clear();
    const follow = new YUKA.FollowPathBehavior(path,2.4);
    vehicle.steering.add(follow);
    const separation = new YUKA.SeparationBehavior();
    separation.weight = 1.1;
    vehicle.steering.add(separation);
    agent.destination = {x:route[route.length-1].x,z:route[route.length-1].z};
    return true;
  }

  function getBusDoorWorldPosition(agent) {
    const { car } = agent;
    const angle = Number.isFinite(car.angle) ? car.angle : 0;
    const side = car.g?.userData?.boardingSide === 'left' ? -1 : 1;
    const localX = side * 1.15, localZ = 0.35;
    return {
      x: agent.vehicle.position.x + Math.cos(angle) * localX + Math.sin(angle) * localZ,
      y: 0,
      z: agent.vehicle.position.z - Math.sin(angle) * localX + Math.cos(angle) * localZ
    };
  }

  function beginPassengerTransition(agent, citizen, from, to, kind, destinationStopId = null) {
    if (!citizen?.p?.position || !from || !to) return false;
    citizen.p.position.set(from.x, from.y || 0, from.z);
    citizen.p.visible = true;
    citizen.transitState = kind;
    if (kind === 'alighting') citizen.onBus = true;
    agent.passengerTransitions.push({
      citizen, from: {x:from.x,y:from.y||0,z:from.z},
      to: {x:to.x,y:to.y||0,z:to.z},
      elapsed: 0, duration: 0.85, kind, destinationStopId
    });
    return true;
  }

  function updatePassengerTransitions(agent, delta) {
    const active = [];
    for (const transition of agent.passengerTransitions) {
      transition.elapsed = Math.min(transition.duration, transition.elapsed + delta);
      const progress = transition.elapsed / transition.duration;
      const position = interpolatePassengerPosition(transition.from, transition.to, progress);
      if (position) transition.citizen.p.position.set(position.x, position.y, position.z);
      transition.citizen.locomotion?.update?.(delta, transition.citizen.velocity);
      if (progress >= 1) {
        const citizen = transition.citizen;
        if (transition.kind === 'boarding') {
          citizen.onBus = true;
          citizen.transitState = 'onboard';
          citizen.transitDestinationStopId = transition.destinationStopId;
          citizen.p.visible = false;
        } else {
          citizen.onBus = false;
          citizen.transitState = 'arrived';
          citizen.transitStopId = null;
          citizen.transitDestinationStopId = null;
          citizen.p.visible = true;
        }
      } else active.push(transition);
    }
    agent.passengerTransitions = active;
  }

  function exchangeBusPassengers(agent) {
    const bus = agent.car.g;
    if (!bus?.userData || !agent.targetStop) return;
    const stop = agent.targetStop;
    const current = Array.isArray(bus.userData.passengers) ? bus.userData.passengers : [];
    const { alighting, remaining } = planPassengerAlighting(current, stop.id);
    const door = getBusDoorWorldPosition(agent);
    alighting.forEach((passenger, index) => {
      const citizen = passenger.citizen;
      if (!citizen?.p?.position) return;
      const offset = index - (alighting.length - 1) / 2;
      const destination = {x:stop.x + offset * 0.9, y:0, z:stop.z + 2.4};
      beginPassengerTransition(agent, citizen, door, destination, 'alighting');
    });
    const capacity = getBusPassengerCapacity(bus);
    const waitingAtThisStop = getWaitingPassengersAtStop(citizens, stop.id);
    const pendingBoardings = agent.passengerTransitions.filter(item => item.kind === 'boarding').length;
    const availableSeats = getAvailableBusBoardingCapacity(capacity, remaining.length, pendingBoardings);
    // planPassengerBoarding subtracts the current passenger records itself,
    // so add the remaining onboard count back to express the free-seat limit.
    const boarded = planPassengerBoarding(waitingAtThisStop, door, remaining, remaining.length + availableSeats, 7);
    const destinations = busStops.filter(candidate => candidate.id !== stop.id);
    const boardingRecords = [];
    boarded.forEach((citizen, index) => {
      if (!destinations.length) return;
      const destination = destinations[(busStops.indexOf(stop) + index + 1) % destinations.length];
      citizen.transitState = 'boarding';
      citizen.transitDestinationStopId = destination.id;
      const from = {x:citizen.p.position.x,y:0,z:citizen.p.position.z};
      if (beginPassengerTransition(agent, citizen, from, door, 'boarding', destination.id)) {
        boardingRecords.push({citizen, destinationStopId:destination.id});
      }
    });
    bus.userData.passengers = remaining.concat(boardingRecords);
    bus.userData.passengerCount = bus.userData.passengers.length;
    syncBusPassengerVisuals(bus);
    bus.userData.lastPassengerExchange = { stopId: stop.id, boarded: boardingRecords.length, alighted: alighting.length };
  }

  agents.forEach(agent => {
    if (!plan(agent)) agent.vehicle.active = false;
  });

  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph',
    count: agents.length,
    busStopCount: busStops.length,
    busStops: busStops.map(stop => ({ ...stop })),
    get waitingPassengerCount() {
      return citizens.filter(citizen => citizen.transitState === 'waiting').length;
    },
    get onboardPassengerCount() {
      return agents.reduce((total, agent) => total + (agent.car.isBus ? Number(agent.car.g?.userData?.visiblePassengerCount || 0) : 0), 0);
    },
    get activePassengerTransitionCount() {
      return agents.reduce((total, agent) => total + agent.passengerTransitions.length, 0);
    },
    setCitizens(nextCitizens) { citizens = Array.isArray(nextCitizens) ? nextCitizens : []; },
    update(delta) {
      const step = Math.min(delta,0.05);
      manager.update(step);
      for (const agent of agents) {
        const {car,vehicle}=agent;
        updatePassengerTransitions(agent, step);
        if (car.isBus) syncBusPassengerVisuals(car.g);
        if (car.isBus && Array.isArray(car.g?.userData?.passengerDoors)) {
          const opening = car.g.userData.doorState === 'open';
          for (const door of car.g.userData.passengerDoors) {
            const target = opening ? door.userData.openAngle : 0;
            door.rotation.y += (target - door.rotation.y) * Math.min(1, step * 5);
          }
        }
        if (car.isBus && agent.dwellRemaining > 0) {
          if (!agent.passengerExchangeDone && car.g?.userData?.doorState === 'open') {
            const doors = car.g.userData.passengerDoors || [];
            const doorsOpen = !doors.length || doors.every(door => Math.abs(door.rotation.y - door.userData.openAngle) < 0.08);
            if (doorsOpen) { exchangeBusPassengers(agent); agent.passengerExchangeDone = true; }
          }
          agent.dwellRemaining = Math.max(0,agent.dwellRemaining-step);
          if (agent.dwellRemaining === 0) {
            vehicle.active = plan(agent);
            if (car.g?.userData) car.g.userData.doorState = 'closed';
            agent.passengerExchangeDone = false;
          }
          continue;
        }
        if (!vehicle.active) continue;
        if (agent.destination && Math.hypot(vehicle.position.x-agent.destination.x,vehicle.position.z-agent.destination.z)<4.2) {
          if (car.isBus && agent.targetStop) {
            agent.lastStopId = agent.targetStop.id;
            agent.dwellRemaining = 5;
            agent.passengerExchangeDone = false;
            agent.destination = null;
            vehicle.active = false;
            if (car.g?.userData) {
              car.g.userData.doorState = 'open';
              car.g.userData.currentStop = agent.targetStop.name;
              car.g.userData.currentStopId = agent.targetStop.id;
            }
            continue;
          }
          if (!plan(agent)) vehicle.active = false;
        }
        car.x=vehicle.position.x;
        car.z=vehicle.position.z;
        car.angle=vehicle.velocity.lengthSq()>0.04?Math.atan2(vehicle.velocity.x,vehicle.velocity.z):car.angle;
        if (car.g) {car.g.position.set(car.x,0,car.z);car.g.rotation.y=car.angle;}
        if (car.visual) {car.visual.position.set(car.x,0,car.z);car.visual.rotation.y=car.angle;}
      }
    }
  };
}
