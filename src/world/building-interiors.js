// Deterministic, lightweight interior floor-plan generation from OSM footprints.
// This creates a plausible prototype layout, not a surveyed real-world floor plan.
export function buildBuildingInteriorLayout(building, options = {}) {
  const points = (building?.points || []).map(point => Array.isArray(point)
    ? { x: Number(point[0]), z: Number(point[1]) }
    : { x: Number(point?.x), z: Number(point?.z) })
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.z));
  if (points.length < 4) return null;

  const minX = Math.min(...points.map(point => point.x));
  const maxX = Math.max(...points.map(point => point.x));
  const minZ = Math.min(...points.map(point => point.z));
  const maxZ = Math.max(...points.map(point => point.z));
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const maxDimension = Number.isFinite(options.maxDimension) ? Math.max(5, options.maxDimension) : 36;
  if (width < 4 || depth < 4 || width > maxDimension || depth > maxDimension) return null;

  const wallHeight = Number.isFinite(options.wallHeight) ? Math.max(2.2, Math.min(4, options.wallHeight)) : 2.8;
  const wallThickness = 0.16;
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const inset = 0.22;
  const usableWidth = Math.max(2, width - inset * 2);
  const usableDepth = Math.max(2, depth - inset * 2);
  const splitX = usableWidth >= 8;
  const splitZ = usableDepth >= 8;
  const rooms = [{ id: 'main', type: 'living', x: centerX, z: centerZ, width: usableWidth, depth: usableDepth }];

  // Split larger footprints into simple connected rooms while preserving a clear circulation strip.
  if (splitX && splitZ) {
    rooms.splice(0, 1,
      { id: 'living', type: 'living', x: minX + width * 0.28, z: centerZ, width: width * 0.54, depth: usableDepth },
      { id: 'bedroom', type: 'bedroom', x: minX + width * 0.77, z: minZ + depth * 0.28, width: width * 0.40, depth: depth * 0.52 },
      { id: 'kitchen', type: 'kitchen', x: minX + width * 0.77, z: minZ + depth * 0.77, width: width * 0.40, depth: depth * 0.40 }
    );
  } else if (splitX) {
    rooms.splice(0, 1,
      { id: 'living', type: 'living', x: minX + width * 0.28, z: centerZ, width: width * 0.54, depth: usableDepth },
      { id: 'bedroom', type: 'bedroom', x: minX + width * 0.77, z: centerZ, width: width * 0.40, depth: usableDepth }
    );
  } else if (splitZ) {
    rooms.splice(0, 1,
      { id: 'living', type: 'living', x: centerX, z: minZ + depth * 0.28, width: usableWidth, depth: depth * 0.54 },
      { id: 'kitchen', type: 'kitchen', x: centerX, z: minZ + depth * 0.77, width: usableWidth, depth: depth * 0.40 }
    );
  }

  const furniture = [];
  for (const room of rooms) {
    if (room.type === 'living') furniture.push({ type: 'sofa', x: room.x - room.width * 0.18, z: room.z, rotation: 0 });
    if (room.type === 'bedroom') furniture.push({ type: 'bed', x: room.x, z: room.z, rotation: 0 });
    if (room.type === 'kitchen') furniture.push({ type: 'counter', x: room.x, z: room.z, rotation: 0 });
  }

  return {
    buildingId: String(building.id ?? ''),
    bounds: { minX, maxX, minZ, maxZ, centerX, centerZ, width, depth },
    floor: { y: 0, thickness: 0.18 },
    walls: { height: wallHeight, thickness: wallThickness },
    entrance: { x: centerX, z: minZ, width: 1.05 },
    rooms,
    furniture,
    estimated: true
  };
}
