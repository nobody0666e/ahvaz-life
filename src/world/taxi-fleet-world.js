import { createTaxiFleet, setTaxiAvailability } from '../systems/taxi-dispatch.js';

/**
 * Create a lightweight, persistent set of parked yellow taxis on mapped roads.
 * Geometry is intentionally low-poly; only nearby cabs remain visible.
 */
export function createAhvazTaxiFleetWorld({ THREE, scene, roadNodes, count = 12, visibleRadius = 240 }) {
  if (!THREE || !scene) throw new TypeError('THREE and scene are required');
  const fleet = createTaxiFleet(roadNodes, count);
  const taxis = new Map();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xf2bd32, roughness: 0.72 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: 0x263b4a, roughness: 0.35, metalness: 0.15 });
  const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.95 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f0dc, roughness: 0.7 });

  function makeTaxi(record) {
    const root = new THREE.Group();
    root.name = 'AHVAZ_IDLE_TAXI_' + record.id;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.58, 4.25), bodyMaterial);
    chassis.position.y = 0.72;
    chassis.castShadow = true;
    root.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.78, 2.15), glassMaterial);
    cabin.position.set(0, 1.34, -0.12);
    cabin.castShadow = true;
    root.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.42), trimMaterial);
    roof.position.set(0, 1.8, -0.12);
    root.add(roof);
    for (const x of [-1.04, 1.04]) for (const z of [-1.35, 1.35]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.22, 10), tireMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.43, z);
      root.add(wheel);
    }
    root.position.set(record.x, 0, record.z);
    const node = roadNodes.find(item => Math.hypot(Number(item.x) - record.x, Number(item.z) - record.z) < 0.01);
    const edge = node?.edges?.[0];
    const next = edge && roadNodes.find(item => String(item.id) === String(edge.id));
    if (next) root.rotation.y = Math.atan2(-(Number(next.z) - record.z), Number(next.x) - record.x);
    root.userData.taxiId = record.id;
    root.userData.status = 'available';
    scene.add(root);
    taxis.set(record.id, root);
  }

  fleet.forEach(makeTaxi);
  let lastCullPosition = null;
  function update(playerPosition) {
    if (!playerPosition || !Number.isFinite(Number(playerPosition.x)) || !Number.isFinite(Number(playerPosition.z))) return;
    if (lastCullPosition && Math.hypot(Number(playerPosition.x) - lastCullPosition.x, Number(playerPosition.z) - lastCullPosition.z) < 8) return;
    lastCullPosition = { x: Number(playerPosition.x), z: Number(playerPosition.z) };
    for (const record of fleet) {
      const mesh = taxis.get(record.id);
      if (!mesh) continue;
      const nearby = Math.hypot(record.x - lastCullPosition.x, record.z - lastCullPosition.z) <= visibleRadius;
      mesh.visible = nearby && record.available !== false;
    }
  }

  function setAvailability(id, available, position = null) {
    if (!setTaxiAvailability(fleet, id, available, position)) return false;
    const mesh = taxis.get(id);
    if (mesh) {
      mesh.userData.status = available ? 'available' : 'busy';
      if (position) mesh.position.set(Number(position.x), 0, Number(position.z));
      mesh.visible = Boolean(available) && (!lastCullPosition || Math.hypot(Number(position?.x ?? record.x) - lastCullPosition.x, Number(position?.z ?? record.z) - lastCullPosition.z) <= visibleRadius);
    }
    return true;
  }

  function snapshot() {
    return fleet.map(record => ({ ...record }));
  }

  return { fleet, taxis, update, setAvailability, snapshot };
}
