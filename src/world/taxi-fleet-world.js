import { createTaxiFleet, setTaxiAvailability, chooseTaxiPatrolEdge } from '../systems/taxi-dispatch.js';

/**
 * Create a lightweight city-wide fleet of yellow taxis.
 * Available taxis cruise slowly along mapped OSM streets; dispatched taxis pause patrol.
 */
export function createAhvazTaxiFleetWorld({ THREE, scene, roadNodes, count = 12, visibleRadius = 240 }) {
  if (!THREE || !scene) throw new TypeError('THREE and scene are required');
  const fleet = createTaxiFleet(roadNodes, count);
  const taxis = new Map();
  const nodeById = new Map((roadNodes || []).map(node => [String(node.id), node]));
  const patrol = new Map();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xf2bd32, roughness: 0.72 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: 0x263b4a, roughness: 0.35, metalness: 0.15 });
  const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.95 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f0dc, roughness: 0.7 });

  function nearestRoadNode(position) {
    let nearest = null, best = Infinity;
    for (const node of roadNodes || []) {
      const distance = Math.hypot(Number(node.x) - position.x, Number(node.z) - position.z);
      if (distance < best) { best = distance; nearest = node; }
    }
    return nearest;
  }

  function makeTaxi(record, index) {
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
    const node = nearestRoadNode(record);
    const edge = node?.edges?.[0];
    const next = edge && nodeById.get(String(edge.id));
    if (next) root.rotation.y = Math.atan2(-(Number(next.z) - record.z), Number(next.x) - record.x);
    root.userData.taxiId = record.id;
    root.userData.status = 'available';
    scene.add(root);
    taxis.set(record.id, root);
    patrol.set(record.id, {
      currentNodeId: node ? String(node.id) : null,
      previousNodeId: null,
      targetNodeId: null,
      hopCount: 0,
      speed: 3.2 + (index % 4) * 0.35
    });
  }

  fleet.forEach(makeTaxi);
  let lastCullPosition = null;

  function update(playerPosition, deltaSeconds = 0, getSignalDirective = null) {
    if (playerPosition && Number.isFinite(Number(playerPosition.x)) && Number.isFinite(Number(playerPosition.z))) {
      if (!lastCullPosition || Math.hypot(Number(playerPosition.x) - lastCullPosition.x, Number(playerPosition.z) - lastCullPosition.z) >= 8) {
        lastCullPosition = { x: Number(playerPosition.x), z: Number(playerPosition.z) };
        for (const record of fleet) {
          const mesh = taxis.get(record.id);
          if (mesh) mesh.visible = Boolean(record.available) &&
            Math.hypot(mesh.position.x - lastCullPosition.x, mesh.position.z - lastCullPosition.z) <= visibleRadius;
        }
      }
    }

    const dt = Number.isFinite(deltaSeconds) ? Math.min(0.12, Math.max(0, deltaSeconds)) : 0;
    if (dt <= 0) return;
    const occupied = new Set();
    for (const state of patrol.values()) if (state.currentNodeId) occupied.add(state.currentNodeId);

    for (const record of fleet) {
      if (!record.available) continue;
      record.waitingAtSignal = false;
      const mesh = taxis.get(record.id), state = patrol.get(record.id);
      if (!mesh || !state || !state.currentNodeId) continue;
      let remaining = dt;
      let transitions = 0;
      while (remaining > 0.0001 && transitions < 3) {
        if (!state.targetNodeId) {
          const node = nodeById.get(state.currentNodeId);
          const edge = chooseTaxiPatrolEdge(node, state.previousNodeId, record.id, state.hopCount, occupied);
          if (!edge) break;
          state.targetNodeId = String(edge.id);
          occupied.add(state.targetNodeId);
        }
        const target = nodeById.get(state.targetNodeId);
        if (!target) { state.targetNodeId = null; break; }
        const dx = Number(target.x) - mesh.position.x;
        const dz = Number(target.z) - mesh.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.05) {
          occupied.delete(state.currentNodeId);
          state.previousNodeId = state.currentNodeId;
          state.currentNodeId = state.targetNodeId;
          state.targetNodeId = null;
          state.hopCount += 1;
          transitions += 1;
          continue;
        }
        let travel = Math.min(distance, state.speed * remaining);
        if (typeof getSignalDirective === 'function') {
          const directive = getSignalDirective(
            { x: mesh.position.x, z: mesh.position.z },
            { x: dx / distance, z: dz / distance }
          );
          if (directive && (directive.phase === 'red' || directive.phase === 'amber') &&
              Number.isFinite(directive.distance)) {
            const allowed = Math.max(0, directive.distance - 3.4);
            if (allowed < travel) record.waitingAtSignal = true;
            travel = Math.min(travel, allowed);
          }
        }
        if (travel <= 0.0001) break;
        const heading = Math.atan2(-dz, dx);
        mesh.rotation.y = heading;
        mesh.position.x += dx / distance * travel;
        mesh.position.z += dz / distance * travel;
        record.x = mesh.position.x;
        record.z = mesh.position.z;
        remaining -= travel / state.speed;
        if (travel >= distance - 0.05) {
          mesh.position.set(Number(target.x), 0, Number(target.z));
          record.x = Number(target.x);
          record.z = Number(target.z);
          occupied.delete(state.currentNodeId);
          state.previousNodeId = state.currentNodeId;
          state.currentNodeId = state.targetNodeId;
          state.targetNodeId = null;
          state.hopCount += 1;
          transitions += 1;
        } else break;
      }
    }
  }

  function setAvailability(id, available, position = null) {
    if (!setTaxiAvailability(fleet, id, available, position)) return false;
    const mesh = taxis.get(id);
    const state = patrol.get(id);
    if (mesh) {
      const record = fleet.find(item => item.id === id);
      if (record) record.waitingAtSignal = false;
      mesh.userData.status = available ? 'available' : 'busy';
      if (available && position && state) {
        const node = nearestRoadNode(position);
        if (node) {
          mesh.position.set(Number(node.x), 0, Number(node.z));
          fleet.find(item => item.id === id).x = Number(node.x);
          fleet.find(item => item.id === id).z = Number(node.z);
          state.currentNodeId = String(node.id);
          state.previousNodeId = null;
          state.targetNodeId = null;
          state.hopCount += 1;
        }
      }
      mesh.visible = Boolean(available) && (!lastCullPosition ||
        Math.hypot(mesh.position.x - lastCullPosition.x, mesh.position.z - lastCullPosition.z) <= visibleRadius);
    }
    return true;
  }

  function snapshot() {
    return fleet.map(record => ({ ...record }));
  }

  return { fleet, taxis, update, setAvailability, snapshot };
}
