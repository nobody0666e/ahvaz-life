// Inferred zebra crossings from mapped pedestrian-path / road intersections.
// The base data contains OSM ways, not a complete inventory of crossing nodes.
import { classifyAhvazRoad } from './ahvaz-road-data.js';

const PEDESTRIAN_HIGHWAYS = new Set(['footway', 'path', 'pedestrian']);
const CROSSABLE_ROADS = new Set([
  'primary', 'primary_link', 'secondary', 'secondary_link',
  'tertiary', 'tertiary_link', 'residential', 'unclassified',
  'living_street', 'road'
]);
const CELL_SIZE = 32;

function segmentFromRaw(raw, ways) {
  if (!Array.isArray(raw) || raw.length < 5) return null;
  const wayIndex = raw[0], way = ways?.[wayIndex];
  if (!way || ![raw[1], raw[2], raw[3], raw[4]].every(Number.isFinite)) return null;
  return {
    way,
    a: { x: raw[1], z: raw[2] },
    b: { x: raw[3], z: raw[4] }
  };
}

function cross(a, b) {
  return a.x * b.z - a.z * b.x;
}

function segmentIntersection(a, b, c, d) {
  const r = { x: b.x - a.x, z: b.z - a.z };
  const s = { x: d.x - c.x, z: d.z - c.z };
  const denominator = cross(r, s);
  if (Math.abs(denominator) < 1e-8) return null;
  const q = { x: c.x - a.x, z: c.z - a.z };
  const t = cross(q, s) / denominator;
  const u = cross(q, r) / denominator;
  if (t < -1e-7 || t > 1 + 1e-7 || u < -1e-7 || u > 1 + 1e-7) return null;
  return {
    x: a.x + Math.max(0, Math.min(1, t)) * r.x,
    z: a.z + Math.max(0, Math.min(1, t)) * r.z
  };
}

function closestPoint(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (lengthSquared || 1)));
  const result = { x: a.x + t * dx, z: a.z + t * dz };
  return { point: result, distance: Math.hypot(point.x - result.x, point.z - result.z) };
}

function cellKey(x, z) {
  return Math.floor(x / CELL_SIZE) + ':' + Math.floor(z / CELL_SIZE);
}

function addRoadToBucket(index, road, buckets) {
  const padding = road.width / 2 + 2.2;
  const minX = Math.floor((Math.min(road.a.x, road.b.x) - padding) / CELL_SIZE);
  const maxX = Math.floor((Math.max(road.a.x, road.b.x) + padding) / CELL_SIZE);
  const minZ = Math.floor((Math.min(road.a.z, road.b.z) - padding) / CELL_SIZE);
  const maxZ = Math.floor((Math.max(road.a.z, road.b.z) + padding) / CELL_SIZE);
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      const key = x + ':' + z;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(index);
    }
  }
}

function nearbyRoadIndexes(path, buckets) {
  const indexes = new Set();
  const minX = Math.floor(Math.min(path.a.x, path.b.x) / CELL_SIZE);
  const maxX = Math.floor(Math.max(path.a.x, path.b.x) / CELL_SIZE);
  const minZ = Math.floor(Math.min(path.a.z, path.b.z) / CELL_SIZE);
  const maxZ = Math.floor(Math.max(path.a.z, path.b.z) / CELL_SIZE);
  for (let x = minX; x <= maxX; x++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (const index of buckets.get(x + ':' + z) || []) indexes.add(index);
    }
  }
  return indexes;
}

export function buildAhvazCrosswalkTransforms(segments = [], ways = [], options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 28;
  if (maxTotal === 0) return [];

  const roads = [];
  const paths = [];
  for (const raw of Array.isArray(segments) ? segments : []) {
    const segment = segmentFromRaw(raw, ways);
    if (!segment) continue;
    const highway = String(segment.way.highway || '').toLowerCase();
    const length = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
    if (length < 1.2) continue;

    if (PEDESTRIAN_HIGHWAYS.has(highway)) {
      paths.push(segment);
      continue;
    }
    if (!CROSSABLE_ROADS.has(highway) || classifyAhvazRoad(highway) === 'path') continue;
    if (segment.way.bridge || segment.way.tunnel) continue;

    const width = Number(segment.way.width);
    roads.push({
      ...segment,
      width: Number.isFinite(width) ? Math.max(3.2, Math.min(28, width)) : 4.5,
      id: String(segment.way.id ?? raw[0]),
      dx: segment.b.x - segment.a.x,
      dz: segment.b.z - segment.a.z,
      length
    });
  }
  if (!roads.length || !paths.length) return [];

  const buckets = new Map();
  roads.forEach((road, index) => addRoadToBucket(index, road, buckets));
  const result = [];

  for (const path of paths) {
    const pdx = path.b.x - path.a.x, pdz = path.b.z - path.a.z;
    const pathLength = Math.hypot(pdx, pdz);
    for (const roadIndex of nearbyRoadIndexes(path, buckets)) {
      const road = roads[roadIndex];
      const sine = Math.abs(pdx * road.dz - pdz * road.dx) / (pathLength * road.length);
      if (sine < 0.5) continue;

      let point = segmentIntersection(path.a, path.b, road.a, road.b);
      if (!point) {
        const first = closestPoint(path.a, road.a, road.b);
        const second = closestPoint(path.b, road.a, road.b);
        const nearest = first.distance <= second.distance ? first : second;
        if (nearest.distance > road.width / 2 + 1.8) continue;
        point = nearest.point;
      }

      if (result.some(item => item.roadId === road.id && Math.hypot(item.x - point.x, item.z - point.z) < 4.5)) continue;
      result.push({
        roadId: road.id,
        x: point.x,
        z: point.z,
        yaw: Math.atan2(road.dz, road.dx),
        span: Math.max(3, Math.min(18, road.width * 0.78)),
        stripeCount: 7,
        stripePitch: 0.72,
        stripeThickness: 0.36,
        stopLineOffset: 2.8,
        inferred: true
      });
      if (result.length >= maxTotal) return result;
    }
  }
  return result;
}
