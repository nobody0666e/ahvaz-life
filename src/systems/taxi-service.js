const TAXI_BASE_FARE = 15000;
const TAXI_PER_METER = 18;
const TAXI_MINIMUM_DISTANCE = 5;
const TAXI_MAX_DISTANCE = 25000;
const TAXI_AVERAGE_SPEED_METERS_PER_MINUTE = 350;

export function estimateTaxiTrip(from, to) {
  const values = [from?.x, from?.z, to?.x, to?.z].map(Number);
  if (!values.every(Number.isFinite)) {
    return { ok: false, reason: 'invalid-coordinates' };
  }

  const [fromX, fromZ, toX, toZ] = values;
  const distanceMeters = Math.hypot(toX - fromX, toZ - fromZ);
  if (distanceMeters < TAXI_MINIMUM_DISTANCE) {
    return { ok: false, reason: 'destination-too-close' };
  }
  if (distanceMeters > TAXI_MAX_DISTANCE) {
    return { ok: false, reason: 'outside-service-area' };
  }

  const rawFare = TAXI_BASE_FARE + Math.max(0, distanceMeters - 500) * TAXI_PER_METER;
  const fare = Math.ceil(rawFare / 500) * 500;
  const durationMinutes = Math.max(
    3,
    Math.ceil(distanceMeters / TAXI_AVERAGE_SPEED_METERS_PER_MINUTE) + 2
  );

  return {
    ok: true,
    distanceMeters: Math.round(distanceMeters),
    fare,
    durationMinutes
  };
}
