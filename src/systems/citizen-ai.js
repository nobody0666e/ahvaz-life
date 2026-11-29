// Yuka-backed autonomous steering for AHVAZ LIFE citizens.
// Yuka is MIT-licensed and runs independently from the Three.js render layer.
const YUKA_MODULE_URL = 'https://esm.sh/yuka@0.7.8';
let yukaPromise;

function loadYuka() {
  if (!yukaPromise) {
    yukaPromise = import(YUKA_MODULE_URL).then(module => {
      if (!module.EntityManager || !module.Vehicle || !module.WanderBehavior) {
        throw new Error('Yuka steering exports are unavailable');
      }
      return module;
    });
  }
  return yukaPromise;
}

export async function createCitizenAI(citizens, { roamRadius = 30 } = {}) {
  const YUKA = await loadYuka();
  const manager = new YUKA.EntityManager();
  const agents = citizens.map(citizen => {
    const vehicle = new YUKA.Vehicle();
    vehicle.maxSpeed = Math.max(0.35, citizen.speed);
    vehicle.maxForce = 3.5;
    vehicle.mass = 1;
    vehicle.position.set(citizen.p.position.x, 0, citizen.p.position.z);
    vehicle.steering.add(new YUKA.WanderBehavior());
    manager.add(vehicle);
    return { citizen, vehicle };
  });

  return {
    engine: 'Yuka 0.7.8',
    count: agents.length,
    update(delta) {
      manager.update(Math.min(delta, 0.05));
      for (const { citizen, vehicle } of agents) {
        const dx = vehicle.position.x - citizen.origin.x;
        const dz = vehicle.position.z - citizen.origin.z;
        const distance = Math.hypot(dx, dz);
        // Keep each citizen in their local neighborhood while the wander
        // steering behavior continuously chooses new movement directions.
        if (distance > roamRadius) {
          const scale = roamRadius / Math.max(distance, 0.001);
          vehicle.position.set(
            citizen.origin.x + dx * scale,
            0,
            citizen.origin.z + dz * scale
          );
          vehicle.velocity.set(0, 0, 0);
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
