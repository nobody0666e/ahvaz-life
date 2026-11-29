// Inferred roadside geometry for mapped road centerlines.
// These are visual sidewalk/curb estimates, not surveyed OSM sidewalk polygons.
export function getAhvazRoadsideOffsets(a, b, roadWidth, options = {}) {
  if (![a?.x, a?.z, b?.x, b?.z, roadWidth].every(Number.isFinite) || roadWidth <= 0) return [];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  if (length < 0.5) return [];
  const sidewalkWidth = Number.isFinite(options.sidewalkWidth) ? Math.max(0.8, options.sidewalkWidth) : 1.7;
  const curbWidth = Number.isFinite(options.curbWidth) ? Math.max(0.08, options.curbWidth) : 0.18;
  const nx = -dz / length, nz = dx / length, half = roadWidth / 2;
  return [-1, 1].map(side => {
    const offset = (distance) => ({ x: nx * distance * side, z: nz * distance * side });
    const c0 = offset(half + curbWidth / 2), s0 = offset(half + curbWidth + sidewalkWidth / 2);
    return {
      side,
      curb: { a: { x: a.x + c0.x, z: a.z + c0.z }, b: { x: b.x + c0.x, z: b.z + c0.z }, width: curbWidth },
      sidewalk: { a: { x: a.x + s0.x, z: a.z + s0.z }, b: { x: b.x + s0.x, z: b.z + s0.z }, width: sidewalkWidth }
    };
  });
}
