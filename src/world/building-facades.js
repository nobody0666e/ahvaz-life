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

    let longest = null;
    for (let edge = 0; edge < points.length; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length > (longest?.length || 2.8)) longest = { a, b, dx, dz, length };
    }
    if (!longest) continue;

    const midX = (longest.a.x + longest.b.x) / 2;
    const midZ = (longest.a.z + longest.b.z) / 2;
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


// Residential balconies are visual estimates; OSM footprints rarely record
// their exact positions. Their placement stays aligned to mapped facade edges.
export function buildFacadeBalconyTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 900;
  const maxPerBuilding = Number.isInteger(options.maxPerBuilding) ? Math.max(0, options.maxPerBuilding) : 8;
  const result = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const tags = building?.tags || {};
    const kind = String(tags.building || '').toLowerCase();
    if (!['apartments', 'residential', 'house', 'dormitory', 'terrace'].includes(kind)) continue;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < 6) continue;
    const points = (building?.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;
    const center = points.reduce((sum, point) => ({
      x: sum.x + point.x / points.length,
      z: sum.z + point.z / points.length
    }), { x: 0, z: 0 });
    let placed = 0;
    const floors = Math.min(5, Math.max(1, Math.floor((height - 3.2) / 3.2)));
    for (let edge = 0; edge < points.length && placed < maxPerBuilding && result.length < maxTotal; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < 6) continue;
      const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
      let nx = midX - center.x, nz = midZ - center.z;
      const normalLength = Math.hypot(nx, nz) || 1;
      nx /= normalLength; nz /= normalLength;
      const yaw = Math.atan2(nx, nz);
      for (let floor = 1; floor <= floors && placed < maxPerBuilding && result.length < maxTotal; floor += 2) {
        const y = 1.6 + floor * 3.15;
        if (y + 0.2 >= height) continue;
        const x = midX + nx * 0.48, z = midZ + nz * 0.48;
        result.push({
          x, y, z, yaw, width: Math.min(2.2, length * 0.34),
          depth: 0.95, thickness: 0.16,
          railX: x + nx * 0.88, railY: y + 0.48, railZ: z + nz * 0.88,
          railHeight: 0.78, railThickness: 0.07
        });
        placed++;
      }
    }
  }
  return result;
}

// Outdoor AC units are inferred facade details, not surveyed equipment locations.
export function buildFacadeACTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 1400;
  const facadeBuildings = (Array.isArray(buildings) ? buildings : []).filter(building => {
    const kind = String(building?.tags?.building || '').toLowerCase();
    return ['apartments', 'residential', 'house', 'dormitory', 'terrace', 'commercial', 'retail', 'office'].includes(kind);
  });
  const windows = buildFacadeWindowTransforms(facadeBuildings, {
    spacing: Number.isFinite(options.spacing) ? Math.max(3.8, options.spacing) : 5.2,
    maxPerBuilding: 48,
    maxTotal: maxTotal * 3
  });
  const result = [];
  for (let index = 1; index < windows.length && result.length < maxTotal; index += 3) {
    const window = windows[index];
    result.push({
      x: window.x, y: Math.max(0.42, window.y - 0.82), z: window.z,
      yaw: window.yaw, width: 0.72, height: 0.42, depth: 0.32
    });
  }
  return result;
}


// Commercial frontage is inferred from OSM shop/amenity tags and the mapped
// footprint. It is a visual approximation, not a surveyed storefront location.
export function buildCommercialFrontTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 500;
  const eligibleAmenities = new Set(['restaurant', 'cafe', 'fast_food', 'bank', 'pharmacy', 'marketplace', 'bureau_de_change', 'bakery']);
  const result = [];
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (result.length >= maxTotal) break;
    const tags = building?.tags || {};
    const shop = String(tags.shop || '').trim().toLowerCase();
    const amenity = String(tags.amenity || '').trim().toLowerCase();
    const kind = String(tags.building || '').trim().toLowerCase();
    const commercial = Boolean(shop) || eligibleAmenities.has(amenity) ||
      ['commercial', 'retail', 'supermarket'].includes(kind) ||
      Boolean(tags.office);
    if (!commercial) continue;
    const height = Number(building?.height);
    if (!Number.isFinite(height) || height < 2.8) continue;
    const points = (building?.points || []).map(point => Array.isArray(point)
      ? { x: Number(point[0]), z: Number(point[1]) }
      : { x: Number(point?.x), z: Number(point?.z) })
      .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
    if (points.length < 4) continue;
    const center = points.reduce((sum, point) => ({
      x: sum.x + point.x / points.length,
      z: sum.z + point.z / points.length
    }), { x: 0, z: 0 });
    let longest = null;
    for (let edge = 0; edge < points.length; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length > (longest?.length || 3.2)) longest = { a, b, dx, dz, length };
    }
    if (!longest) continue;
    const midX = (longest.a.x + longest.b.x) / 2;
    const midZ = (longest.a.z + longest.b.z) / 2;
    let nx = midX - center.x, nz = midZ - center.z;
    const normalLength = Math.hypot(nx, nz) || 1;
    nx /= normalLength; nz /= normalLength;
    const width = Math.min(6.2, Math.max(2.2, longest.length * 0.72));
    const yaw = Math.atan2(nx, nz);
    result.push({
      id: String(building.id ?? ''),
      x: midX + nx * 0.105, y: Math.min(1.55, height * 0.34), z: midZ + nz * 0.105,
      yaw, width, height: Math.min(1.75, height * 0.58), depth: 0.12,
      awningX: midX + nx * 0.72, awningY: Math.min(2.55, height - 0.35), awningZ: midZ + nz * 0.72,
      awningWidth: width + 0.36, awningHeight: 0.16, awningDepth: 0.9,
      awningYaw: yaw
    });
  }
  return result;
}


// Sign panels sit above inferred commercial frontage and awnings. Their placement
// follows mapped shop/amenity footprints; the panel itself carries no invented text.
export function buildCommercialSignTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 500;
  const fronts = buildCommercialFrontTransforms(buildings, { maxTotal });
  const heights = new Map((Array.isArray(buildings) ? buildings : []).map(building => [String(building?.id ?? ''), Number(building?.height)]));
  return fronts.map(front => {
    const buildingHeight = heights.get(front.id);
    const y = Number.isFinite(buildingHeight)
      ? Math.min(buildingHeight - 0.42, Math.max(4.05, front.awningY + 0.7))
      : Math.max(4.05, front.awningY + 0.7);
    return {
      id: front.id,
      x: front.x,
      y,
      z: front.z,
      yaw: front.yaw,
      width: Math.max(1.8, front.width * 0.92),
      height: Math.min(0.82, Math.max(0.48, buildingHeight * 0.13 || 0.82)),
      depth: 0.16
    };
  }).filter(sign => Number.isFinite(sign.y) && sign.y > 0);
}


// A distinct glazed pedestrian door layered over each inferred commercial frontage.
export function buildCommercialEntryTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 3000;
  if (maxTotal === 0) return [];
  const fronts = buildCommercialFrontTransforms(buildings, { maxTotal: Math.ceil(maxTotal / 6) });
  const result = [];
  for (const front of fronts) {
    const normalX = Math.sin(front.yaw);
    const normalZ = Math.cos(front.yaw);
    const doorWidth = Math.min(0.98, Math.max(0.72, front.width * 0.3));
    const doorHeight = Math.min(2.08, Math.max(1.55, front.height * 0.94));
    const bottom = front.y - front.height / 2 + 0.025;
    const centerY = bottom + doorHeight / 2;
    const x = front.x + normalX * 0.085;
    const z = front.z + normalZ * 0.085;
    const depth = 0.13;
    const parts = [
      { kind: 'glass', x, y: centerY, z, yaw: front.yaw, width: doorWidth - 0.12, height: doorHeight - 0.12, depth: 0.075 },
      { kind: 'frame', x: x - Math.cos(front.yaw) * (doorWidth / 2 - 0.035), y: centerY, z: z + Math.sin(front.yaw) * (doorWidth / 2 - 0.035), yaw: front.yaw, width: 0.07, height: doorHeight, depth },
      { kind: 'frame', x: x + Math.cos(front.yaw) * (doorWidth / 2 - 0.035), y: centerY, z: z - Math.sin(front.yaw) * (doorWidth / 2 - 0.035), yaw: front.yaw, width: 0.07, height: doorHeight, depth },
      { kind: 'frame', x, y: bottom + doorHeight - 0.035, z, yaw: front.yaw, width: doorWidth, height: 0.07, depth },
      { kind: 'frame', x, y: bottom + 0.035, z, yaw: front.yaw, width: doorWidth, height: 0.07, depth },
      { kind: 'handle', x: x + Math.cos(front.yaw) * (doorWidth * 0.31), y: centerY, z: z - Math.sin(front.yaw) * (doorWidth * 0.31), yaw: front.yaw, width: 0.035, height: 0.34, depth: 0.19 }
    ];
    for (const part of parts) {
      if (result.length >= maxTotal) return result;
      result.push({ id: front.id, ...part });
    }
  }
  return result;
}

// Slim frame bars divide inferred storefront glazing into readable shop-window bays.
export function buildCommercialFrameTransforms(buildings, options = {}) {
  const maxTotal = Number.isInteger(options.maxTotal) ? Math.max(0, options.maxTotal) : 2500;
  if (maxTotal === 0) return [];
  const fronts = buildCommercialFrontTransforms(buildings, { maxTotal: Math.ceil(maxTotal / 5) });
  const result = [];
  for (const front of fronts) {
    const tangentX = Math.cos(front.yaw);
    const tangentZ = -Math.sin(front.yaw);
    const barDepth = Math.max(0.06, front.depth * 0.9);
    for (const offset of [-front.width * 0.25, 0, front.width * 0.25]) {
      if (result.length >= maxTotal) break;
      result.push({
        id: front.id,
        x: front.x + tangentX * offset,
        y: front.y,
        z: front.z + tangentZ * offset,
        yaw: front.yaw,
        width: 0.075,
        height: front.height,
        depth: barDepth
      });
    }
    for (const offsetY of [-front.height * 0.46, front.height * 0.46]) {
      if (result.length >= maxTotal) break;
      result.push({
        id: front.id,
        x: front.x,
        y: front.y + offsetY,
        z: front.z,
        yaw: front.yaw,
        width: front.width,
        height: 0.075,
        depth: barDepth
      });
    }
    if (result.length >= maxTotal) break;
  }
  return result;
}
