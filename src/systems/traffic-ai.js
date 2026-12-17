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

export async function createTrafficSimulation(cars, roadNetwork) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const agents = (cars || []).map((car,index) => {
    const vehicle = new YUKA.Vehicle();
    vehicle.position.set(car.x,0,car.z);
    vehicle.maxSpeed = car?.isBus ? 4.1 : 3.2 + (index % 4) * 0.65;
    vehicle.maxForce = 8;
    vehicle.mass = 1;
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 5.2;
    manager.add(vehicle);
    return { car, vehicle, destination: null, snappedToRoad: false };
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
    const candidates = nodes.filter(node => Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z)>35);
    const pool = candidates.length ? candidates : nodes;
    const target = pool[Math.floor(Math.random()*pool.length)];
    const route = findRoadRoute(roadNetwork,{x:vehicle.position.x,z:vehicle.position.z},target);
    if (route.length < 2) return false;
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
    agent.destination = {x:target.x,z:target.z};
    return true;
  }

  agents.forEach(agent => {
    if (!plan(agent)) agent.vehicle.active = false;
  });

  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph',
    count: agents.length,
    update(delta) {
      manager.update(Math.min(delta,0.05));
      for (const agent of agents) {
        const {car,vehicle}=agent;
        if (!vehicle.active) continue;
        if (agent.destination && Math.hypot(vehicle.position.x-agent.destination.x,vehicle.position.z-agent.destination.z)<4.2) {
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
