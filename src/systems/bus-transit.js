// Time-based, road-following bus trips with mapped intermediate-stop dwell.
function projectStopOntoRoute(stop, points, cumulative) {
  let nearest = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
    if (length2 < 0.0025) continue;
    const t = Math.max(0, Math.min(1, ((stop.x - a.x) * dx + (stop.z - a.z) * dz) / length2));
    const x = a.x + dx * t, z = a.z + dz * t;
    const distanceToRoad = Math.hypot(stop.x - x, stop.z - z);
    if (!nearest || distanceToRoad < nearest.distanceToRoad) nearest = {
      distanceToRoad, distance: cumulative[i - 1] + Math.sqrt(length2) * t,
      x, z, yaw: Math.atan2(dx, dz)
    };
  }
  return nearest;
}

export function createAhvazBusTrip(route, {
  from = null, to = null, speed = 13.9, stops = [],
  stopRadius = 12, dwellSeconds = 8, maxIntermediateStops = 12
} = {}) {
  const raw = Array.isArray(route?.nodes) ? route.nodes : [];
  const points = [];
  if (Number.isFinite(from?.x) && Number.isFinite(from?.z)) points.push({ x: from.x, z: from.z });
  for (const node of raw) if (Number.isFinite(node?.x) && Number.isFinite(node?.z)) points.push({ x: node.x, z: node.z });
  if (Number.isFinite(to?.x) && Number.isFinite(to?.z)) points.push({ x: to.x, z: to.z });
  const compact = points.filter((p, i) => !i || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 0.05);
  if (compact.length < 2 || !Number.isFinite(speed) || speed <= 0) return null;
  const cumulative = [0];
  for (let i = 1; i < compact.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(compact[i].x - compact[i - 1].x, compact[i].z - compact[i - 1].z));
  const distance = cumulative.at(-1);
  if (distance < 1) return null;

  const safeRadius = Number.isFinite(stopRadius) ? Math.max(0, stopRadius) : 12;
  const safeDwell = Number.isFinite(dwellSeconds) ? Math.max(0, dwellSeconds) : 8;
  const limit = Number.isInteger(maxIntermediateStops) ? Math.max(0, maxIntermediateStops) : 12;
  const intermediateStops = [];
  for (const stop of Array.isArray(stops) ? stops : []) {
    if (!Number.isFinite(stop?.x) || !Number.isFinite(stop?.z)) continue;
    const projected = projectStopOntoRoute(stop, compact, cumulative);
    if (!projected || projected.distanceToRoad > safeRadius || projected.distance < 8 || projected.distance > distance - 8) continue;
    if (intermediateStops.some(item => Math.abs(item.distance - projected.distance) < 18)) continue;
    const tags = stop.tags || {};
    intermediateStops.push({
      id: String(stop.id ?? intermediateStops.length),
      name: String(tags['name:fa'] || tags.name || 'ایستگاه بین‌راهی'),
      distance: projected.distance, x: projected.x, z: projected.z, yaw: projected.yaw
    });
  }
  intermediateStops.sort((a, b) => a.distance - b.distance);
  intermediateStops.splice(limit);
  return {
    points: compact, cumulative, distance, speed,
    stops: intermediateStops, dwellSeconds: safeDwell,
    durationSeconds: distance / speed + intermediateStops.length * safeDwell,
    elapsedSeconds: 0, progress: 0, from, to, complete: false, announcedStopId: null
  };
}


/** Return the next scheduled stop and its remaining arrival time in simulation seconds. */
export function getAhvazBusTripNextStop(trip) {
  if (!trip || !Number.isFinite(trip.speed) || trip.speed <= 0 ||
      !Number.isFinite(trip.durationSeconds)) return null;
  const elapsed = Math.max(0, Number(trip.elapsedSeconds) || 0);
  const stops = Array.isArray(trip.stops) ? trip.stops : [];
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i];
    const dwell = Math.max(0, Number(trip.dwellSeconds) || 0);
    const arrival = stop.distance / trip.speed + i * dwell;
    const departure = arrival + dwell;
    if (elapsed < departure) {
      return { stop, etaSeconds: Math.max(0, arrival - elapsed), stopped: elapsed >= arrival, destination: false };
    }
  }
  const tags = trip.to?.tags || {};
  return {
    stop: trip.to ? { id: String(trip.to.id ?? 'destination'), name: String(tags['name:fa'] || tags.name || 'پایانهٔ مقصد'), x: trip.to.x, z: trip.to.z } : { id: 'destination', name: 'مقصد' },
    etaSeconds: Math.max(0, trip.durationSeconds - elapsed),
    stopped: false, destination: true
  };
}

export function advanceAhvazBusTrip(trip, dt) {
  if (!trip || trip.complete) return true;
  trip.elapsedSeconds = Math.min(trip.durationSeconds, trip.elapsedSeconds + Math.max(0, Number(dt) || 0));
  trip.progress = Math.min(1, trip.elapsedSeconds / trip.durationSeconds);
  trip.complete = trip.elapsedSeconds >= trip.durationSeconds;
  return trip.complete;
}

export function sampleAhvazBusTrip(trip) {
  if (!trip?.points?.length || !trip.cumulative?.length) return null;
  const elapsed = Math.max(0, Number(trip.elapsedSeconds) || 0);
  let completedDwell = 0;
  const stops = Array.isArray(trip.stops) ? trip.stops : [];
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i];
    const arrival = stop.distance / trip.speed + i * trip.dwellSeconds;
    const departure = arrival + trip.dwellSeconds;
    if (elapsed >= arrival && elapsed < departure) {
      return { x: stop.x, z: stop.z, yaw: stop.yaw, progress: stop.distance / trip.distance, stopped: true, stop };
    }
    if (elapsed >= departure) completedDwell += trip.dwellSeconds;
  }
  const travelElapsed = Math.max(0, elapsed - completedDwell);
  const target = Math.min(trip.distance, travelElapsed * trip.speed);
  let i = 1;
  while (i < trip.cumulative.length - 1 && trip.cumulative[i] < target) i++;
  const a = trip.points[i - 1], b = trip.points[i], span = trip.cumulative[i] - trip.cumulative[i - 1];
  const t = span > 0 ? (target - trip.cumulative[i - 1]) / span : 0;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    yaw: Math.atan2(b.x - a.x, b.z - a.z),
    progress: Math.min(1, target / trip.distance), stopped: false, stop: null
  };
}


/** Smoothly animate passenger doors during mapped stop dwell, without opening at traffic lights. */
export function advanceAhvazBusDoorState(state, stopped, dt, {
  openSeconds = 0.65, closeSeconds = 0.55
} = {}) {
  const current = Math.max(0, Math.min(1, Number(state?.openAmount) || 0));
  const target = stopped ? 1 : 0;
  const duration = target > current ? openSeconds : closeSeconds;
  const safeDuration = Number.isFinite(duration) ? Math.max(0.05, duration) : 0.65;
  const step = Math.max(0, Number(dt) || 0) / safeDuration;
  const openAmount = target > current
    ? Math.min(target, current + step)
    : Math.max(target, current - step);
  return { openAmount, targetOpen: !!stopped, isOpen: openAmount >= 0.995 };
}
