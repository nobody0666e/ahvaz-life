// Deterministic placement for OSM-mapped benches, waste baskets and recycling bins.
function inside(point, polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (((a.z > point.z) !== (b.z > point.z)) &&
      point.x < (b.x - a.x) * (point.z - a.z) / (b.z - a.z + Number.EPSILON) + a.x) result = !result;
  }
  return result;
}

function blockedByBuildings(point, footprints, clearance) {
  for (const item of Array.isArray(footprints) ? footprints : []) {
    const polygon = item?.points || item;
    if (!Array.isArray(polygon) || polygon.length < 3) continue;
    if (inside(point, polygon)) return true;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
      if (length2 < 1e-8) continue;
      const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2));
      if (Math.hypot(point.x - a.x - dx * t, point.z - a.z - dz * t) < clearance) return true;
    }
  }
  return false;
}

function hashText(value) {
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function furnitureKind(tags = {}) {
  const amenity = String(tags.amenity || '').trim().toLowerCase();
  if (amenity === 'bench') return 'bench';
  if (amenity === 'waste_basket' || amenity === 'waste_disposal') return 'waste-basket';
  if (amenity === 'recycling' && !['centre', 'center'].includes(String(tags.recycling_type || '').toLowerCase())) {
    return 'recycling-bin';
  }
  return null;
}

function taggedDirection(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return null;
  const cardinal = {
    north: 0, n: 0, northeast: Math.PI / 4, ne: Math.PI / 4,
    east: Math.PI / 2, e: Math.PI / 2, southeast: Math.PI * .75, se: Math.PI * .75,
    south: Math.PI, s: Math.PI, southwest: Math.PI * 1.25, sw: Math.PI * 1.25,
    west: -Math.PI / 2, w: -Math.PI / 2, northwest: -Math.PI / 4, nw: -Math.PI / 4
  };
  if (Object.prototype.hasOwnProperty.call(cardinal, raw)) return cardinal[raw];
  const degrees = Number(raw);
  return Number.isFinite(degrees) && degrees >= 0 && degrees < 360 ? degrees * Math.PI / 180 : null;
}

function nearestRoad(point, segments) {
  let nearest = null;
  for (const segment of Array.isArray(segments) ? segments : []) {
    const a = segment?.a, b = segment?.b;
    if (!a || !b || ![a.x, a.z, b.x, b.z].every(Number.isFinite)) continue;
    const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
    if (length2 < .05) continue;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2));
    const x = a.x + t * dx, z = a.z + t * dz;
    const distance = Math.hypot(point.x - x, point.z - z);
    if (!nearest || distance < nearest.distance) {
      nearest = { distance, yaw: Math.atan2(-dz, dx) };
    }
  }
  return nearest;
}

export function buildAhvazUrbanFurnitureTransforms(nodes, roadSegments = [], parks = [], buildingFootprints = [], options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 850;
  const maxPerType = Number.isInteger(options.maxPerType) ? Math.max(0, options.maxPerType) : 400;
  const maxRoadDistance = Number.isFinite(options.maxRoadDistance) ? Math.max(0, options.maxRoadDistance) : 26;
  const buildingClearance = Number.isFinite(options.buildingClearance) ? Math.max(.1, options.buildingClearance) : 1.15;
  if (maxTotal === 0 || maxPerType === 0) return [];

  const parkPolygons = (Array.isArray(parks) ? parks : [])
    .map(park => park?.points || park)
    .filter(points => Array.isArray(points) && points.length >= 3);
  const counts = { bench: 0, 'waste-basket': 0, 'recycling-bin': 0 };
  const seen = new Set();
  const result = [];

  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (result.length >= maxTotal) break;
    const kind = furnitureKind(node?.tags);
    if (!kind || counts[kind] >= maxPerType) continue;
    if (!Number.isFinite(node?.x) || !Number.isFinite(node?.z)) continue;

    const point = { x: node.x, z: node.z };
    const key = kind + ':' + Math.round(point.x * 2) + ':' + Math.round(point.z * 2);
    if (seen.has(key) || blockedByBuildings(point, buildingFootprints, buildingClearance)) continue;

    const inPark = parkPolygons.some(polygon => inside(point, polygon));
    const road = nearestRoad(point, roadSegments);
    if (!inPark && (!road || road.distance > maxRoadDistance)) continue;

    const direction = taggedDirection(node.tags?.direction ?? node.tags?.facing);
    const stableYaw = ((hashText(node.id ?? key) % 36000) / 100) * Math.PI / 180;
    const yaw = direction ?? road?.yaw ?? stableYaw;
    const baseY = typeof options.heightAt === 'function' ? options.heightAt(point) : 0;
    if (!Number.isFinite(baseY)) continue;

    result.push({
      id: String(node.id ?? result.length),
      kind,
      x: point.x,
      z: point.z,
      yaw,
      baseY,
      height: kind === 'bench' ? 1.05 : kind === 'recycling-bin' ? .9 : .82
    });
    seen.add(key);
    counts[kind]++;
  }
  return result;
}

export function findNearestAhvazBench(point, furnitureRecords, maxDistance = 2.2) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return null;
  const limit = Number.isFinite(maxDistance) ? Math.max(0, maxDistance) : 2.2;
  let nearest = null;
  for (const item of Array.isArray(furnitureRecords) ? furnitureRecords : []) {
    if (item?.kind !== 'bench' || !Number.isFinite(item.x) || !Number.isFinite(item.z)) continue;
    const distance = Math.hypot(point.x - item.x, point.z - item.z);
    if (distance <= limit && (!nearest || distance < nearest.distance)) nearest = { ...item, distance };
  }
  return nearest;
}
