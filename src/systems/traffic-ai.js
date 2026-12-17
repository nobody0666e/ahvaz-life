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

export function getAhvazTrafficSignalPhase(signal, elapsedSeconds) {
 const elapsed=Number.isFinite(Number(elapsedSeconds))?Number(elapsedSeconds):0;
 const offset=Number.isFinite(Number(signal?.phaseOffset))?Number(signal.phaseOffset):0;
 const cycle=((elapsed+offset)%30+30)%30;
 return cycle<15?'green':cycle<18?'amber':'red';
}
function getSignalApproach(vehicle,signals,elapsedSeconds) {
 let nearest=null;const vx=vehicle.velocity.x,vz=vehicle.velocity.z,len=Math.hypot(vx,vz);
 const fx=len>.08?vx/len:vehicle.forward.x,fz=len>.08?vz/len:vehicle.forward.z;
 for(const signal of signals||[]){const dx=signal.x-vehicle.position.x,dz=signal.z-vehicle.position.z,distance=Math.hypot(dx,dz);if(distance<.5||distance>17)continue;const along=(dx*fx+dz*fz)/distance,lateral=Math.abs(dx*fz-dz*fx);if(along<.58||lateral>4.5)continue;if(!nearest||distance<nearest.distance)nearest={distance,phase:getAhvazTrafficSignalPhase(signal,elapsedSeconds)};}
 return nearest;
}
export async function createTrafficSimulation(cars, roadNetwork, trafficSignals = []) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const agents = (cars || []).map((car,index) => {
    const vehicle = new YUKA.Vehicle();
    vehicle.position.set(car.x,0,car.z);
    vehicle.maxSpeed = 3.2 + (index % 4) * 0.65;
    vehicle.maxForce = 8;
    vehicle.mass = 1;
    vehicle.updateNeighborhood = true;
    vehicle.neighborhoodRadius = 5.2;
    manager.add(vehicle);
    return { car, vehicle, destination: null };
  });

  function plan(agent) {
    const { car, vehicle } = agent;
    const nodes = roadNetwork?.nodes || [];
    if (nodes.length < 2) return false;
    const candidates = nodes.filter(node => Math.hypot(node.x-vehicle.position.x,node.z-vehicle.position.z)>35);
    const pool = candidates.length ? candidates : nodes;
    const target = pool[Math.floor(Math.random()*pool.length)];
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
    return true;
  }

  agents.forEach(agent => {
    if (!plan(agent)) agent.vehicle.active = false;
  });

  let elapsedSeconds=0;
  return {
    engine: 'Yuka 0.7.8',
    navigation: 'OSM road graph',
    count: agents.length,
    trafficSignals: trafficSignals.length,
    update(delta) {
      const frameDelta=Number.isFinite(Number(delta))?Math.max(0,Number(delta)):0;
      const step=Math.min(frameDelta,0.05);elapsedSeconds+=step;
      for(const signal of trafficSignals){const phase=getAhvazTrafficSignalPhase(signal,elapsedSeconds);if(signal.lights)signal.lights.forEach((light,index)=>{light.material.emissiveIntensity=index===(phase==='red'?0:phase==='amber'?1:2)?1.8:.08;});}
      for(let index=0;index<agents.length;index++){
        const vehicle=agents[index].vehicle;if(!vehicle.active)continue;
        const approach=getSignalApproach(vehicle,trafficSignals,elapsedSeconds),baseSpeed=3.2+(index%4)*.65;
        if(approach&&(approach.phase==='red'||approach.phase==='amber')){vehicle.maxSpeed=baseSpeed*Math.max(0,Math.min(1,(approach.distance-3.1)/10));if(approach.distance<3.1)vehicle.velocity.set(0,0,0);}
        else vehicle.maxSpeed=baseSpeed;
      }
      manager.update(step);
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
