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
