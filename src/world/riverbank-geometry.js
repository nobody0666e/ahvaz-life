// Lightweight procedural riverbank strips derived from mapped OSM waterway centerlines.
// Widths are visual estimates unless the source way carries a surveyed width tag.
export function buildAhvazRiverbankGeometry(ways, nodes, options = {}) {
  const vertices = [], uvs = [], indices = [];
  const widthForWay = options.widthForWay || (() => 140);
  const toLocal = options.toLocal || ((lat, lon) => ({ x: lon, z: lat }));
  const bankWidth = Number.isFinite(options.bankWidth) ? Math.max(1, Math.min(30, options.bankWidth)) : 7;
  const elevation = Number.isFinite(options.elevation) ? options.elevation : 0.035;
  const textureRepeatMeters = Number.isFinite(options.textureRepeatMeters) ? Math.max(1, options.textureRepeatMeters) : 8;

  for (const way of Array.isArray(ways) ? ways : []) {
    const points = (way.nodes || []).map(id => nodes.get(id)).filter(Boolean)
      .map(node => toLocal(node.lat, node.lon));
    if (points.length < 2) continue;
    const half = Math.max(0.5, Math.min(600, Number(widthForWay(way)) || 140)) / 2;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (!Number.isFinite(length) || length < 0.5) continue;
      const nx = -dz / length, nz = dx / length;
      for (const side of [-1, 1]) {
        const inner = half * side, outer = (half + bankWidth) * side;
        const base = vertices.length / 3;
        vertices.push(
          a.x + nx * inner, elevation, a.z + nz * inner,
          a.x + nx * outer, elevation, a.z + nz * outer,
          b.x + nx * outer, elevation, b.z + nz * outer,
          b.x + nx * inner, elevation, b.z + nz * inner
        );
        const along = length / textureRepeatMeters, across = bankWidth / textureRepeatMeters;
        uvs.push(0, 0, 0, across, along, across, along, 0);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }
  return { vertices, uvs, indices, quadCount: indices.length / 6 };
}
