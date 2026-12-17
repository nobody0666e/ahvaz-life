// Lightweight facade detail generation for OSM building footprints.
// Geometry remains derived from mapped footprints; windows are visual detail only.
export function buildFacadeWindowTransforms(buildings, options = {}) {
  const spacing = Number.isFinite(options.spacing) ? Math.max(2.6, options.spacing) : 3.6;
  const maxPerBuilding = Number.isInteger(options.maxPerBuilding) ? Math.max(0, options.maxPerBuilding) : 120;
  const transforms = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    const points = (building?.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;
    const height = Number(building.height);
    if (!Number.isFinite(height) || height < 2.8) continue;
    const center = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, z: sum.z + point.z / points.length }), { x: 0, z: 0 });
    const floors = Math.min(12, Math.max(1, Math.floor((height - 0.25) / 3.15)));
    let placed = 0;
    for (let edge = 0; edge < points.length && placed < maxPerBuilding; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < 3.1) continue;
      const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
      let nx = midX - center.x, nz = midZ - center.z;
      const normalLength = Math.hypot(nx, nz) || 1;
      nx /= normalLength; nz /= normalLength;
      const yaw = Math.atan2(nx, nz);
      const count = Math.max(1, Math.floor((length - 1.8) / spacing));
      for (let i = 0; i < count && placed < maxPerBuilding; i++) {
        const along = Math.min(length - 0.9, 0.9 + (i + 0.5) * (length - 1.8) / count);
        const x = a.x + dx * along / length + nx * 0.055;
        const z = a.z + dz * along / length + nz * 0.055;
        for (let floor = 0; floor < floors && placed < maxPerBuilding; floor++) {
          const y = 1.55 + floor * 3.15;
          if (y > height - 0.65) continue;
          transforms.push({ x, y, z, yaw, width: 1.05, height: 1.18 });
          placed++;
        }
      }
    }
  }
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 6000;
  return transforms.length > maxTotal ? transforms.slice(0, maxTotal) : transforms;
}


// One inferred ground-floor entrance per mapped building footprint.
// The longest edge is used as a stable facade candidate; OSM footprints do not
// normally encode the real entrance position, so this is visual approximation.
export function buildFacadeDoorTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 1800;
  const minHeight = Number.isFinite(options.minHeight) ? Math.max(2.2, options.minHeight) : 2.7;
  const outwardOffset = Number.isFinite(options.outwardOffset) ? Math.max(0, options.outwardOffset) : 0.085;
  const result = [];

  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < minHeight) continue;
    const points = (building?.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;

    const center = points.reduce((sum, point) => ({
      x: sum.x + point.x / points.length,
      z: sum.z + point.z / points.length
    }), { x: 0, z: 0 });

    // Keep the exterior entrance on the north-facing footprint edge because
    // the prototype interior doorway is generated on its north wall.
    const minZ = Math.min(...points.map(point => point.z));
    let entranceEdge = null;
    for (let edge = 0; edge < points.length; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 1.2) continue;
      const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
      const score = Math.abs(midZ - minZ) + Math.abs(midX - center.x) * 0.015;
      if (!entranceEdge || score < entranceEdge.score) entranceEdge = { a, b, dx, dz, length, score };
    }
    if (!entranceEdge) continue;

    const midX = (entranceEdge.a.x + entranceEdge.b.x) / 2;
    const midZ = (entranceEdge.a.z + entranceEdge.b.z) / 2;
    let nx = midX - center.x, nz = midZ - center.z;
    const normalLength = Math.hypot(nx, nz) || 1;
    nx /= normalLength;
    nz /= normalLength;

    const doorHeight = Math.min(2.15, height - 0.35);
    result.push({
      id: String(building.id ?? ''),
      x: midX + nx * outwardOffset,
      y: doorHeight / 2,
      z: midZ + nz * outwardOffset,
      yaw: Math.atan2(nx, nz),
      width: 0.92,
      height: doorHeight
    });
  }
  return result;
}


// Flat-roof parapets are common in Ahvaz's low-rise and apartment streets.
// They follow the real OSM footprint; explicitly mapped pitched roofs are left alone.
export function buildRoofParapetTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 2400;
  const maxPerBuilding = Number.isInteger(options.maxPerBuilding) ? Math.max(0, options.maxPerBuilding) : 40;
  const parapetHeight = Number.isFinite(options.parapetHeight) ? Math.max(0.2, options.parapetHeight) : 0.62;
  const thickness = Number.isFinite(options.thickness) ? Math.max(0.08, options.thickness) : 0.16;
  const result = [];

  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < 3) continue;
    const tags = building?.tags || {};
    const roofShape = String(tags['roof:shape'] || tags.roof_shape || '').trim().toLowerCase();
    if (roofShape && !['flat', 'terrace'].includes(roofShape)) continue;

    const points = (building?.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;

    const center = points.reduce((sum, point) => ({
      x: sum.x + point.x / points.length,
      z: sum.z + point.z / points.length
    }), { x: 0, z: 0 });
    const sampledGround = typeof options.heightAt === 'function'
      ? Number(options.heightAt(center.x, center.z))
      : 0;
    const ground = Number.isFinite(sampledGround) ? sampledGround : 0;
    let placed = 0;

    for (let edge = 0; edge < points.length && placed < maxPerBuilding && result.length < maxTotal; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 2) continue;
      result.push({
        x: (a.x + b.x) / 2,
        y: ground + height + parapetHeight / 2,
        z: (a.z + b.z) / 2,
        yaw: Math.atan2(-dz, dx),
        length,
        height: parapetHeight,
        thickness
      });
      placed++;
    }
  }
  return result;
}


// Thin trim pieces around generated facade windows.
export function buildFacadeWindowFrameTransforms(buildings, options = {}) {
  const windows = buildFacadeWindowTransforms(buildings, options);
  const frameWidth = Number.isFinite(options.frameWidth) ? Math.max(0.035, options.frameWidth) : 0.07;
  const depth = Number.isFinite(options.depth) ? Math.max(0.035, options.depth) : 0.09;
  const outwardOffset = Number.isFinite(options.outwardOffset) ? Math.max(0, options.outwardOffset) : 0.11;
  const result = [];
  for (const window of windows) {
    const halfW = window.width / 2 + frameWidth / 2;
    const halfH = window.height / 2 + frameWidth / 2;
    const frontX = window.x + Math.sin(window.yaw) * outwardOffset;
    const frontZ = window.z + Math.cos(window.yaw) * outwardOffset;
    result.push(
      { x: frontX, y: window.y - halfH, z: frontZ, yaw: window.yaw, width: window.width + frameWidth, height: frameWidth, depth },
      { x: frontX, y: window.y + halfH, z: frontZ, yaw: window.yaw, width: window.width + frameWidth, height: frameWidth, depth },
      { x: frontX - Math.cos(window.yaw) * halfW, y: window.y, z: frontZ + Math.sin(window.yaw) * halfW, yaw: window.yaw, width: frameWidth, height: window.height, depth },
      { x: frontX + Math.cos(window.yaw) * halfW, y: window.y, z: frontZ - Math.sin(window.yaw) * halfW, yaw: window.yaw, width: frameWidth, height: window.height, depth }
    );
  }
  return result;
}

// Awnings are limited to mapped shops and commercial ground-floor buildings.
export function buildShopAwningTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 500;
  const result = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const tags = building?.tags || {};
    const buildingType = String(tags.building || '').toLowerCase();
    const amenity = String(tags.amenity || '').toLowerCase();
    const isShop = Boolean(tags.shop) || ['restaurant', 'cafe', 'fast_food'].includes(amenity);
    if (!isShop || buildingType === 'roof') continue;
    const height = Number(building.height);
    if (!Number.isFinite(height) || height < 3.2) continue;
    const points = (building.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;
    const center = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, z: sum.z + point.z / points.length }), { x: 0, z: 0 });
    let edge = null;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length >= 2.8 && (!edge || length > edge.length)) edge = { a, b, dx, dz, length };
    }
    if (!edge) continue;
    const midX = (edge.a.x + edge.b.x) / 2, midZ = (edge.a.z + edge.b.z) / 2;
    let nx = midX - center.x, nz = midZ - center.z;
    const normalLength = Math.hypot(nx, nz) || 1;
    nx /= normalLength; nz /= normalLength;
    const width = Math.min(4.2, edge.length - 0.5);
    const depth = Number.isFinite(options.depth) ? Math.max(0.45, options.depth) : 0.9;
    result.push({
      id: String(building.id ?? ''),
      x: midX + nx * (depth / 2 + 0.12),
      y: Math.min(3.05, height - 0.28),
      z: midZ + nz * (depth / 2 + 0.12),
      yaw: Math.atan2(nx, nz),
      width,
      depth,
      thickness: 0.14
    });
  }
  return result;
}


function findBusinessFacadeEdge(building, minLength = 2.4) {
  const points = (building?.points || []).map(point => Array.isArray(point)
    ? { x: Number(point[0]), z: Number(point[1]) }
    : { x: Number(point?.x), z: Number(point?.z) })
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
  if (points.length < 4) return null;
  const center = points.reduce((sum, point) => ({
    x: sum.x + point.x / points.length,
    z: sum.z + point.z / points.length
  }), { x: 0, z: 0 });
  let best = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < minLength || (best && length <= best.length)) continue;
    const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
    let nx = midX - center.x, nz = midZ - center.z;
    const normalLength = Math.hypot(nx, nz) || 1;
    nx /= normalLength; nz /= normalLength;
    best = { length, x: midX, z: midZ, nx, nz, yaw: Math.atan2(nx, nz) };
  }
  return best;
}

export function buildShopStorefrontTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 400;
  const result = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const tags = building?.tags || {};
    const amenity = String(tags.amenity || '').toLowerCase();
    if (!tags.shop && !['restaurant', 'cafe', 'fast_food'].includes(amenity)) continue;
    if (String(building?.building || tags.building || '').toLowerCase() === 'roof') continue;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < 3.2) continue;
    const edge = findBusinessFacadeEdge(building, 2.2);
    if (!edge) continue;
    const width = Math.min(3.8, edge.length - 0.45);
    if (width < 1.55) continue;
    const depth = Number.isFinite(options.depth) ? Math.max(0.06, options.depth) : 0.1;
    const outwardOffset = Number.isFinite(options.outwardOffset) ? Math.max(0, options.outwardOffset) : 0.075;
    result.push({
      id: String(building.id ?? ''),
      x: edge.x + edge.nx * outwardOffset,
      y: Math.min(1.18, height * 0.36),
      z: edge.z + edge.nz * outwardOffset,
      yaw: edge.yaw,
      width,
      height: Math.min(1.28, height * 0.42),
      depth
    });
  }
  return result;
}

export function buildShopSignTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 250;
  const result = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const tags = building?.tags || {};
    const amenity = String(tags.amenity || '').toLowerCase();
    const eligible = Boolean(tags.shop) || ['restaurant', 'bank', 'post_office'].includes(amenity);
    if (!eligible || String(tags.building || '').toLowerCase() === 'roof') continue;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < 3.0) continue;
    const edge = findBusinessFacadeEdge(building, 2.2);
    if (!edge) continue;
    const width = Math.min(3.9, edge.length - 0.35);
    if (width < 1.45) continue;
    const signHeight = Number.isFinite(options.height) ? Math.max(0.28, options.height) : 0.48;
    const depth = Number.isFinite(options.depth) ? Math.max(0.05, options.depth) : 0.12;
    const outwardOffset = Number.isFinite(options.outwardOffset) ? Math.max(0, options.outwardOffset) : 0.13;
    result.push({
      id: String(building.id ?? ''),
      label: String(tags.name || '').trim(),
      shopType: String(tags.shop || amenity || ''),
      x: edge.x + edge.nx * outwardOffset,
      y: Math.min(2.55, height - signHeight * 0.8),
      z: edge.z + edge.nz * outwardOffset,
      yaw: edge.yaw,
      width,
      height: signHeight,
      depth
    });
  }
  return result;
}

export function getFacadeMaterialTint(building = {}) {
  const tags = building?.tags || {};
  const type = String(tags.building || '').toLowerCase();
  const shop = Boolean(tags.shop);
  if (['industrial', 'warehouse', 'factory'].includes(type)) return { r: 0.86, g: 0.89, b: 0.91 };
  if (['mosque', 'church', 'shrine'].includes(type)) return { r: 0.94, g: 0.86, b: 0.75 };
  if (['school', 'hospital', 'university', 'college'].includes(type)) return { r: 0.96, g: 0.94, b: 0.87 };
  if (shop || ['commercial', 'retail', 'supermarket'].includes(type)) return { r: 1.0, g: 0.91, b: 0.80 };
  if (['apartments', 'residential', 'dormitory'].includes(type)) return { r: 0.94, g: 0.92, b: 0.87 };
  if (type === 'house') return { r: 1.0, g: 0.96, b: 0.89 };
  return { r: 0.97, g: 0.94, b: 0.88 };
}
