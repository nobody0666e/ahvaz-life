import { createTaxiRoadTrip } from './taxi-service.js';

const TAXI_SPEED_METERS_PER_SECOND = 10;

/**
 * Pick the available taxi with the shortest valid street route to the pickup.
 * Taxi positions must be snapped to the mapped road network.
 */
export function dispatchNearestTaxi(network, taxis, pickup) {
  if (!Array.isArray(taxis) || taxis.length === 0) {
    return { ok: false, reason: 'no-taxis-available' };
  }
  const candidates = [];
  for (const taxi of taxis) {
    if (!taxi || taxi.available === false ||
        !Number.isFinite(Number(taxi.x)) || !Number.isFinite(Number(taxi.z))) continue;
    const trip = createTaxiRoadTrip(network, { x: Number(taxi.x), z: Number(taxi.z) }, pickup);
    if (!trip.ok) continue;
    candidates.push({
      taxi,
      pickupTrip: trip,
      pickupDistanceMeters: trip.distanceMeters,
      pickupEtaMinutes: Math.max(1, Math.ceil(trip.distanceMeters / (TAXI_SPEED_METERS_PER_SECOND * 60)) + 1)
    });
  }
  candidates.sort((a, b) =>
    a.pickupDistanceMeters - b.pickupDistanceMeters ||
    String(a.taxi.id ?? '').localeCompare(String(b.taxi.id ?? ''))
  );
  if (!candidates.length) return { ok: false, reason: 'no-reachable-taxi' };
  return { ok: true, ...candidates[0] };
}

/** Refund the full fare before pickup; retain half once the passenger is aboard. */
export function taxiCancellationRefund(ride) {
  const fare = Number(ride?.stage === 'pickup' ? ride?.destinationTrip?.fare : ride?.trip?.fare);
  if (!Number.isFinite(fare) || fare <= 0) return 0;
  return ride.stage === 'pickup' ? Math.round(fare) : Math.floor(fare / 2);
}

/**
 * Cancel an active ride. A pickup cancellation is fully refundable;
 * once the passenger is aboard, half the fare is refunded.
 */
export function cancelTaxiDispatch(ride) {
  if (!ride || ride.status === 'completed' || ride.status === 'cancelled') {
    return { ok: false, reason: 'no-active-ride', refund: 0 };
  }
  const refund = taxiCancellationRefund(ride);
  return { ok: true, status: 'cancelled', refund };
}


/**
 * Build a deterministic city-wide taxi fleet from evenly distributed road nodes.
 * Sampling avoids clustering the fleet at the first nodes returned by OSM.
 */
export function createTaxiFleet(roadNodes, count = 12) {
  if (!Array.isArray(roadNodes) || roadNodes.length === 0) return [];
  const sorted = roadNodes
    .filter(node => node && Number.isFinite(Number(node.x)) && Number.isFinite(Number(node.z)))
    .map(node => ({ x: Number(node.x), z: Number(node.z), id: String(node.id ?? '') }))
    .sort((a, b) => a.x - b.x || a.z - b.z || a.id.localeCompare(b.id));
  const nodes = sorted.filter((node, index) =>
    index === 0 || node.x !== sorted[index - 1].x || node.z !== sorted[index - 1].z
  );
  if (!nodes.length) return [];
  const size = Math.max(1, Math.min(nodes.length, Math.floor(Number(count) || 1)));
  const minX = Math.min(...nodes.map(node => node.x));
  const maxX = Math.max(...nodes.map(node => node.x));
  const minZ = Math.min(...nodes.map(node => node.z));
  const maxZ = Math.max(...nodes.map(node => node.z));
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  let first = 0;
  for (let i = 1; i < nodes.length; i += 1) {
    const d = (nodes[i].x - centerX) ** 2 + (nodes[i].z - centerZ) ** 2;
    const best = (nodes[first].x - centerX) ** 2 + (nodes[first].z - centerZ) ** 2;
    if (d < best) first = i;
  }
  const selected = [first];
  const chosen = new Set([first]);
  const minDistance = nodes.map((node, i) =>
    i === first ? 0 : (node.x - nodes[first].x) ** 2 + (node.z - nodes[first].z) ** 2
  );
  while (selected.length < size) {
    let next = -1;
    for (let i = 0; i < nodes.length; i += 1) {
      if (chosen.has(i)) continue;
      if (next < 0 || minDistance[i] > minDistance[next]) next = i;
    }
    if (next < 0) break;
    selected.push(next);
    chosen.add(next);
    for (let i = 0; i < nodes.length; i += 1) {
      if (chosen.has(i)) continue;
      const d = (nodes[i].x - nodes[next].x) ** 2 + (nodes[i].z - nodes[next].z) ** 2;
      if (d < minDistance[i]) minDistance[i] = d;
    }
  }
  return selected.map((index, i) => ({
    id: 'ahvaz-taxi-' + String(i + 1).padStart(2, '0'),
    x: nodes[index].x,
    z: nodes[index].z,
    available: true,
    status: 'available'
  }));
}

/** Mark a taxi busy while dispatched, or return it to the available fleet. */
export function setTaxiAvailability(taxis, taxiId, available, position = null) {
  if (!Array.isArray(taxis)) return false;
  const taxi = taxis.find(item => item && item.id === taxiId);
  if (!taxi) return false;
  taxi.available = Boolean(available);
  taxi.status = taxi.available ? 'available' : 'busy';
  if (position && Number.isFinite(Number(position.x)) && Number.isFinite(Number(position.z))) {
    taxi.x = Number(position.x);
    taxi.z = Number(position.z);
  }
  return true;
}

/** Choose a stable next road edge for an unoccupied taxi patrol. */
export function chooseTaxiPatrolEdge(node, previousNodeId = null, taxiId = 'taxi', hopCount = 0, occupiedNodeIds = []) {
  if (!node || !Array.isArray(node.edges) || node.edges.length === 0) return null;
  const occupied = new Set(Array.from(occupiedNodeIds || [], value => String(value)));
  const usable = node.edges
    .filter(edge => edge && edge.id !== undefined && Number.isFinite(Number(edge.cost)) && Number(edge.cost) > 0)
    .filter(edge => !occupied.has(String(edge.id)))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (!usable.length) return null;
  const forward = usable.filter(edge => String(edge.id) !== String(previousNodeId));
  const choices = forward.length ? forward : usable;
  const key = String(taxiId) + ':' + Math.max(0, Math.floor(Number(hopCount) || 0));
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  return choices[hash % choices.length];
}
