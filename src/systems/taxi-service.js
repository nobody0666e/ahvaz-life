import { findRoadRoute } from './citizen-ai.js';

const TAXI_BASE_FARE = 15000;
const TAXI_PER_METER = 18;
const TAXI_MINIMUM_DISTANCE = 5;
const TAXI_MAX_DISTANCE = 25000;
const TAXI_SPEED_METERS_PER_SECOND = 10;

function fareForDistance(distanceMeters) {
  const rawFare = TAXI_BASE_FARE + Math.max(0, distanceMeters - 500) * TAXI_PER_METER;
  return Math.ceil(rawFare / 500) * 500;
}

export function estimateTaxiTrip(from, to) {
  const values = [from?.x, from?.z, to?.x, to?.z].map(Number);
  if (!values.every(Number.isFinite)) return { ok: false, reason: 'invalid-coordinates' };
  const [fromX, fromZ, toX, toZ] = values;
  const distanceMeters = Math.hypot(toX - fromX, toZ - fromZ);
  if (distanceMeters < TAXI_MINIMUM_DISTANCE) return { ok: false, reason: 'destination-too-close' };
  if (distanceMeters > TAXI_MAX_DISTANCE) return { ok: false, reason: 'outside-service-area' };
  return { ok: true, distanceMeters: Math.round(distanceMeters), fare: fareForDistance(distanceMeters),
    durationMinutes: Math.max(3, Math.ceil(distanceMeters / (TAXI_SPEED_METERS_PER_SECOND * 60)) + 2) };
}

export function createTaxiRoadTrip(network, from, to) {
  const values = [from?.x, from?.z, to?.x, to?.z].map(Number);
  if (!values.every(Number.isFinite)) return { ok: false, reason: 'invalid-coordinates' };
  if (!network?.nodes || network.nodes.length < 2) return { ok: false, reason: 'road-network-unavailable' };
  const roadNodes = findRoadRoute(network, { x: values[0], z: values[1] }, { x: values[2], z: values[3] });
  if (roadNodes.length < 2) return { ok: false, reason: 'no-road-route' };
  const points = [];
  const append = point => {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return;
    const previous = points[points.length - 1];
    if (!previous || Math.hypot(point.x - previous.x, point.z - previous.z) > 0.1) points.push({ x: point.x, z: point.z });
  };
  append({ x: values[0], z: values[1] });
  roadNodes.forEach(append);
  append({ x: values[2], z: values[3] });
  if (points.length < 2) return { ok: false, reason: 'no-road-route' };
  const distanceMeters = points.reduce((sum, point, index) => index ? sum + Math.hypot(point.x - points[index-1].x, point.z - points[index-1].z) : sum, 0);
  if (!Number.isFinite(distanceMeters) || distanceMeters < TAXI_MINIMUM_DISTANCE) return { ok: false, reason: 'destination-too-close' };
  if (distanceMeters > TAXI_MAX_DISTANCE) return { ok: false, reason: 'outside-service-area' };
  return { ok: true, route: points, distanceMeters: Math.round(distanceMeters), fare: fareForDistance(distanceMeters),
    durationMinutes: Math.max(3, Math.ceil(distanceMeters / (TAXI_SPEED_METERS_PER_SECOND * 60)) + 2),
    speedMetersPerSecond: TAXI_SPEED_METERS_PER_SECOND, travelledMeters: 0 };
}

export function advanceTaxiRoadTrip(trip, deltaSeconds) {
  if (!trip?.ok || !Array.isArray(trip.route) || trip.route.length < 2) return null;
  const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(1, deltaSeconds)) : 0;
  const total = Number(trip.distanceMeters);
  if (!Number.isFinite(total) || total <= 0) return null;
  trip.travelledMeters = Math.min(total, Math.max(0, Number(trip.travelledMeters) || 0) + dt * (Number(trip.speedMetersPerSecond) || TAXI_SPEED_METERS_PER_SECOND));
  let remaining = trip.travelledMeters, position = trip.route[0], heading = 0;
  for (let index = 1; index < trip.route.length; index++) {
    const start = trip.route[index-1], end = trip.route[index];
    const dx = end.x-start.x, dz = end.z-start.z, length = Math.hypot(dx,dz);
    if (length < 0.001) continue;
    heading = Math.atan2(-dz,dx);
    if (remaining <= length) { const ratio=remaining/length; position={x:start.x+dx*ratio,z:start.z+dz*ratio}; break; }
    remaining -= length; position = end;
  }
  const done = trip.travelledMeters >= total - 0.001;
  if (done) position = trip.route[trip.route.length-1];
  return { position:{x:position.x,z:position.z}, heading, progress:Math.min(1,trip.travelledMeters/total), done };
}
