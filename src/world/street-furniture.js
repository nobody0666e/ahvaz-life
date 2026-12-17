// Deterministic street-light placement derived from mapped roads and OSM lighting tags.
// When lighting is not mapped, only arterial and collector roads receive inferred lights.
import { classifyAhvazRoad } from './ahvaz-road-data.js';

function isExplicitlyUnlit(value) {
  return ['no', 'false', '0', 'unlit'].includes(String(value ?? '').trim().toLowerCase());
}

function isExplicitlyLit(value) {
  return ['yes', 'automatic', '24/7'].includes(String(value ?? '').trim().toLowerCase());
}

function sidesForWay(way) {
  const sidewalk = String(way.sidewalk ?? '').trim().toLowerCase();
  if (sidewalk === 'left') return [1];
  if (sidewalk === 'right') return [-1];
  return [-1, 1];
}

export function buildAhvazStreetLightTransforms(segments, options = {}) {
  const spacing = Number.isFinite(options.spacing) ? Math.max(18, options.spacing) : 38;
  const sidewalkWidth = Number.isFinite(options.sidewalkWidth) ? Math.max(0.8, options.sidewalkWidth) : 1.7;
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 1200;
  if (maxTotal === 0) return [];

  const result = [];
  for (const item of Array.isArray(segments) ? segments : []) {
    const { way, a, b } = item || {};
    if (!way || !a || !b || ![a.x, a.z, b.x, b.z].every(Number.isFinite)) continue;

    const category = classifyAhvazRoad(way.highway);
    if (category === 'path' || category === 'service') continue;
    if (isExplicitlyUnlit(way.lit)) continue;
    if (!['arterial', 'collector'].includes(category) && !isExplicitlyLit(way.lit)) continue;
    if (way.bridge || way.tunnel) continue;

    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < spacing) continue;

    const width = Math.max(1, Math.min(45, Number(way.width) || 3.5));
    const nx = -dz / length, nz = dx / length;
    const hasSidewalk = !['no', 'none'].includes(String(way.sidewalk ?? '').trim().toLowerCase());
    const offset = width / 2 + (hasSidewalk ? 0.18 + Math.min(0.55, sidewalkWidth * 0.3) : 0.65);
    const sides = sidesForWay(way);

    for (let distance = spacing / 2; distance < length; distance += spacing) {
      const x = a.x + dx * distance / length;
      const z = a.z + dz * distance / length;
      for (const side of sides) {
        result.push({
          x: x + nx * offset * side,
          z: z + nz * offset * side,
          yaw: Math.atan2(-nx * side, -nz * side),
          height: 5.8
        });
        if (result.length >= maxTotal) return result;
      }
    }
  }
  return result;
}
