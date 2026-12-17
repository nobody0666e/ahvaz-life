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
 * once the passenger is aboard, the fare is retained.
 */
export function cancelTaxiDispatch(ride) {
  if (!ride || ride.status === 'completed' || ride.status === 'cancelled') {
    return { ok: false, reason: 'no-active-ride', refund: 0 };
  }
  const refund = ride.stage === 'pickup' ? Math.max(0, Number(ride.fare) || 0) : 0;
  return { ok: true, status: 'cancelled', refund };
}
