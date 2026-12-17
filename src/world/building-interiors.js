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
    entrance: {
      x: Number.isFinite(options.entrance?.x)
        ? Math.max(minX + 0.525, Math.min(maxX - 0.525, options.entrance.x))
        : centerX,
      z: minZ,
      width: 1.05
    },
    rooms,
    furniture,
    estimated: true
  };
}

// Returns the north-wall pieces around the inferred doorway, plus a lintel above it.
// Keeping this geometry calculation pure makes the doorway dimensions testable.
export function getInteriorEntranceWallSegments(layout) {
  if (!layout?.bounds || !layout?.entrance || !layout?.walls) return [];
  const { minX, maxX, minZ, width } = layout.bounds;
  const wallHeight = layout.walls.height;
  const wallThickness = layout.walls.thickness;
  if (![minX, maxX, minZ, width, wallHeight, wallThickness].every(Number.isFinite) || width <= 1) return [];

  const openingWidth = Math.min(Math.max(0.8, Number(layout.entrance.width) || 1.05), width - 0.4);
  const openingX = Math.max(minX + openingWidth / 2,
    Math.min(maxX - openingWidth / 2, Number(layout.entrance.x) || (minX + maxX) / 2));
  const leftWidth = openingX - openingWidth / 2 - minX;
  const rightWidth = maxX - (openingX + openingWidth / 2);
  const segments = [];
  if (leftWidth > 0.05) segments.push({
    name: 'INTERIOR_WALL_NORTH_LEFT', x: minX + leftWidth / 2,
    y: wallHeight / 2, z: minZ, width: leftWidth, height: wallHeight, depth: wallThickness
  });
  if (rightWidth > 0.05) segments.push({
    name: 'INTERIOR_WALL_NORTH_RIGHT', x: openingX + openingWidth / 2 + rightWidth / 2,
    y: wallHeight / 2, z: minZ, width: rightWidth, height: wallHeight, depth: wallThickness
  });
  const lintelHeight = Math.min(0.32, wallHeight * 0.18);
  segments.push({
    name: 'INTERIOR_WALL_NORTH_LINTEL', x: openingX,
    y: wallHeight - lintelHeight / 2, z: minZ,
    width: openingWidth, height: lintelHeight, depth: wallThickness
  });
  return segments;
}


// Build a low-poly interior scene from a generated plan. Kept separate from the
// exterior chunk meshes so it can be shown/hidden when the player enters a building.
export function createBuildingInteriorScene(THREE, layout, options = {}) {
  if (!THREE?.Group || !layout?.bounds) throw new TypeError('Three.js and a valid interior layout are required.');
  const group = new THREE.Group();
  group.name = 'AHVAZ_BUILDING_INTERIOR_' + (layout.buildingId || 'unknown');
  const { minX, maxX, minZ, maxZ, centerX, centerZ, width, depth } = layout.bounds;
  const wallHeight = layout.walls.height;
  const wallThickness = layout.walls.thickness;
  const floorMaterial = options.floorMaterial || new THREE.MeshStandardMaterial({ color: 0xb9aa91, roughness: 0.94 });
  const wallMaterial = options.wallMaterial || new THREE.MeshStandardMaterial({ color: 0xe2d8c8, roughness: 0.9 });
  const trimMaterial = options.trimMaterial || new THREE.MeshStandardMaterial({ color: 0x8a6c4d, roughness: 0.82 });
  const furnitureMaterial = options.furnitureMaterial || new THREE.MeshStandardMaterial({ color: 0x596a70, roughness: 0.86 });
  const addBox = (name, material, x, y, z, sx, sy, sz) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  addBox('INTERIOR_FLOOR', floorMaterial, centerX, 0, centerZ, width, layout.floor.thickness, depth);

  // A warm, low-cost ceiling light makes the generated room readable on entry.
  const lampMaterial = new THREE.MeshStandardMaterial({
    color: 0xffdca8, emissive: 0xffb45c, emissiveIntensity: 0.65, roughness: 0.55
  });
  addBox('INTERIOR_CEILING_LAMP', lampMaterial, centerX, wallHeight - 0.12, centerZ, 0.42, 0.08, 0.42);
  if (typeof THREE.PointLight === 'function') {
    const ceilingLight = new THREE.PointLight(0xffd19a, 3.2, Math.max(width, depth) * 2.2, 2);
    ceilingLight.name = 'INTERIOR_WARM_POINT_LIGHT';
    ceilingLight.position.set(centerX, wallHeight - 0.28, centerZ);
    group.add(ceilingLight);
  }
  const midY = wallHeight / 2;
  // The north wall is split into two jambs and a lintel so the entrance is physically open.
  for (const segment of getInteriorEntranceWallSegments(layout)) {
    addBox(segment.name, wallMaterial, segment.x, segment.y, segment.z,
      segment.width, segment.height, segment.depth);
  }
  addBox('INTERIOR_WALL_SOUTH', wallMaterial, centerX, midY, maxZ, width, wallHeight, wallThickness);
  addBox('INTERIOR_WALL_WEST', wallMaterial, minX, midY, centerZ, wallThickness, wallHeight, depth);
  addBox('INTERIOR_WALL_EAST', wallMaterial, maxX, midY, centerZ, wallThickness, wallHeight, depth);

  // Interior partitions are deliberately low-count to keep mobile rendering inexpensive.
  for (const room of layout.rooms.slice(1)) {
    const dividerX = room.x - room.width / 2;
    if (dividerX > minX + 1.4 && dividerX < maxX - 1.4) {
      addBox('INTERIOR_PARTITION', wallMaterial, dividerX, midY, room.z, wallThickness, wallHeight, Math.min(room.depth, depth * 0.72));
    }
  }
  for (const item of layout.furniture) {
    if (item.type === 'sofa') {
      addBox('INTERIOR_SOFA_BASE', furnitureMaterial, item.x, 0.28, item.z, 1.9, 0.42, 0.82);
      addBox('INTERIOR_SOFA_BACK', trimMaterial, item.x, 0.68, item.z - 0.34, 1.9, 0.55, 0.18);
    } else if (item.type === 'bed') {
      addBox('INTERIOR_BED_BASE', trimMaterial, item.x, 0.22, item.z, 1.8, 0.3, 2.0);
      addBox('INTERIOR_BED_MATTRESS', wallMaterial, item.x, 0.42, item.z, 1.72, 0.14, 1.9);
    } else if (item.type === 'counter') {
      addBox('INTERIOR_KITCHEN_COUNTER', furnitureMaterial, item.x, 0.48, item.z, 1.8, 0.92, 0.62);
    }
  }
  group.userData = { buildingId: layout.buildingId, estimated: true, roomCount: layout.rooms.length };
  group.visible = false;
  return group;
}
