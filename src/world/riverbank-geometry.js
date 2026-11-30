// Lightweight procedural riverbank strips derived from mapped OSM waterway centerlines.
// Widths are visual estimates unless the source way carries a surveyed width tag.
export function buildAhvazRiverbankGeometry(ways, nodes, options = {}) {
  const vertices = [], uvs = [], indices = [];
  const widthForWay = options.widthForWay || (() => 140);
  const toLocal = options.toLocal || ((lat, lon) => ({ x: lon, z: lat }));
  const bankWidth = Number.isFinite(options.bankWidth) ? Math.max(1, Math.min(30, options.bankWidth)) : 7;
  const elevation = Number.isFinite(options.elevation) ? options.elevation : 0.035;
  const heightAt = typeof options.heightAt === 'function' ? options.heightAt : null;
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
        const quadPoints=[
          {x:a.x+nx*inner,z:a.z+nz*inner},{x:a.x+nx*outer,z:a.z+nz*outer},
          {x:b.x+nx*outer,z:b.z+nz*outer},{x:b.x+nx*inner,z:b.z+nz*inner}
        ];
        const sampled=heightAt?quadPoints.map(point=>heightAt(point,elevation)):null;
        if(heightAt&&(!sampled||sampled.some(value=>!Number.isFinite(value))))continue;
        const ys=heightAt?sampled:[elevation,elevation,elevation,elevation];
        vertices.push(
          quadPoints[0].x,ys[0],quadPoints[0].z,
          quadPoints[1].x,ys[1],quadPoints[1].z,
          quadPoints[2].x,ys[2],quadPoints[2].z,
          quadPoints[3].x,ys[3],quadPoints[3].z
        );
        const along = length / textureRepeatMeters, across = bankWidth / textureRepeatMeters;
        uvs.push(0, 0, 0, across, along, across, along, 0);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }
  return { vertices, uvs, indices, quadCount: indices.length / 6 };
}
