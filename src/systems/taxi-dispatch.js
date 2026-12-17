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
  const nodes = roadNodes.filter(node =>
    node && Number.isFinite(Number(node.x)) && Number.isFinite(Number(node.z))
  );
  if (!nodes.length) return [];
  const size = Math.max(1, Math.min(nodes.length, Math.floor(Number(count) || 1)));
  const fleet = [];
  const used = new Set();
  for (let i = 0; i < size; i += 1) {
    const index = Math.round(i * (nodes.length - 1) / Math.max(1, size - 1));
    if (used.has(index)) continue;
    used.add(index);
    fleet.push({
      id: 'ahvaz-taxi-' + String(i + 1).padStart(2, '0'),
      x: Number(nodes[index].x),
      z: Number(nodes[index].z),
      available: true,
      status: 'available'
    });
  }
  return fleet;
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
