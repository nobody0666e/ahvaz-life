// Raised deck geometry for bridges explicitly tagged in OpenStreetMap.
// Deck elevation is a visual placeholder until surveyed bridge levels are available.
export function buildMappedBridgeDeckGeometry(ways, nodes, options = {}) {
  const vertices = [], uvs = [], indices = [];
  const toLocal = options.toLocal || ((lat, lon) => ({ x: lon, z: lat }));
  const widthForWay = options.widthForWay || (() => 8);
  const elevation = Number.isFinite(options.elevation) ? options.elevation : 0.22;
  const heightAt = typeof options.heightAt === 'function' ? options.heightAt : null;
  const repeat = Number.isFinite(options.textureRepeatMeters) ? Math.max(1, options.textureRepeatMeters) : 6;
  let segmentCount = 0;
  for (const way of Array.isArray(ways) ? ways : []) {
    const tags = way.tags || {};
    if (!(tags.bridge === 'yes' || tags.man_made === 'bridge')) continue;
    const points = (way.nodes || []).map(id => nodes.get(id)).filter(Boolean)
      .map(node => toLocal(node.lat, node.lon));
    const half = Math.max(1, Math.min(30, (Number(widthForWay(way)) || 8) / 2));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (!Number.isFinite(len) || len < 0.5) continue;
      const nx = -dz / len, nz = dx / len, base = vertices.length / 3;
      const quadPoints=[
        {x:a.x+nx*half,z:a.z+nz*half},{x:a.x-nx*half,z:a.z-nz*half},
        {x:b.x-nx*half,z:b.z-nz*half},{x:b.x+nx*half,z:b.z+nz*half}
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
      const along = len / repeat, across = (half * 2) / repeat;
      uvs.push(0, 0, 0, across, along, across, along, 0);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      segmentCount++;
    }
  }
  return { vertices, uvs, indices, segmentCount };
}
