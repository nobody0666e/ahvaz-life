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

  const tags = building?.tags || {};
  const shop = String(tags.shop || '').trim().toLowerCase();
  const amenity = String(tags.amenity || '').trim().toLowerCase();
  const buildingKind = String(tags.building || '').trim().toLowerCase();
  const commercialKinds = new Set(['commercial', 'retail', 'supermarket']);
  const usage = shop ? 'shop'
    : ['restaurant', 'fast_food'].includes(amenity) ? 'restaurant'
    : amenity === 'cafe' ? 'cafe'
    : amenity === 'pharmacy' || shop === 'chemist' ? 'pharmacy'
    : amenity === 'bank' ? 'bank'
    : commercialKinds.has(buildingKind) ? 'shop'
    : 'residential';
  const furniture = [];
  for (const room of rooms) {
    if (room.type === 'living') furniture.push({ type: 'sofa', x: room.x - room.width * 0.18, z: room.z, rotation: 0 });
    if (room.type === 'bedroom') furniture.push({ type: 'bed', x: room.x, z: room.z, rotation: 0 });
    if (room.type === 'kitchen') furniture.push({ type: 'counter', x: room.x, z: room.z, rotation: 0 });
  }

  if (usage !== 'residential') {
    furniture.length = 0;
    const main = rooms[0] || { x: centerX, z: centerZ, width: usableWidth, depth: usableDepth };
    if (usage === 'restaurant' || usage === 'cafe') {
      furniture.push({ type: 'service-counter', x: centerX, z: minZ + depth * 0.22, rotation: 0 });
      const tableCount = Math.max(1, Math.min(4, Math.floor((width * depth) / 32)));
      for (let index = 0; index < tableCount; index++) {
        const column = index % 2, row = Math.floor(index / 2);
        furniture.push({ type: 'dining-table', x: centerX + (column ? 1 : -1) * Math.min(2.2, width * 0.22), z: centerZ + (row ? 1 : -1) * Math.min(1.8, depth * 0.2), rotation: 0 });
      }
    } else if (usage === 'bank') {
      furniture.push({ type: 'service-counter', x: centerX, z: minZ + depth * 0.22, rotation: 0 });
      furniture.push({ type: 'waiting-seat', x: centerX - Math.min(1.8, width * 0.2), z: centerZ, rotation: 0 });
      furniture.push({ type: 'waiting-seat', x: centerX + Math.min(1.8, width * 0.2), z: centerZ, rotation: 0 });
    } else {
      furniture.push({ type: 'service-counter', x: centerX, z: minZ + depth * 0.22, rotation: 0 });
      const shelfCount = Math.max(1, Math.min(4, Math.floor(width / 3.5)));
      for (let index = 0; index < shelfCount; index++) {
        furniture.push({ type: 'display-shelf', x: minX + width * (index + 1) / (shelfCount + 1), z: centerZ + depth * 0.12, rotation: 0 });
      }
    }
  }

  const requestedEntrance = options.entrance && Number.isFinite(Number(options.entrance.x)) && Number.isFinite(Number(options.entrance.z))
    ? { x: Number(options.entrance.x), z: Number(options.entrance.z) }
    : { x: centerX, z: minZ };
  const sideDistances = [
    { side: 'north', distance: Math.abs(requestedEntrance.z - minZ) },
    { side: 'south', distance: Math.abs(requestedEntrance.z - maxZ) },
    { side: 'west', distance: Math.abs(requestedEntrance.x - minX) },
    { side: 'east', distance: Math.abs(requestedEntrance.x - maxX) }
  ].sort((a, b) => a.distance - b.distance);
  const entranceSide = sideDistances[0].side;
  const entrance = {
    x: Math.max(minX + 0.8, Math.min(maxX - 0.8, requestedEntrance.x)),
    z: Math.max(minZ + 0.8, Math.min(maxZ - 0.8, requestedEntrance.z)),
    width: Math.min(1.15, Math.max(0.85, Number(options.entrance?.width ?? options.entranceWidth) || 1.05)),
    side: entranceSide
  };

  return {
    buildingId: String(building.id ?? ''),
    bounds: { minX, maxX, minZ, maxZ, centerX, centerZ, width, depth },
    floor: { y: 0, thickness: 0.18 },
    walls: { height: wallHeight, thickness: wallThickness },
    entrance,
    usage,
    commercialCategory: shop || amenity || buildingKind || null,
    rooms,
    furniture,
    estimated: true
  };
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
  const midY = wallHeight / 2;
  // Split the selected facade around the actual inferred door position.
  const opening = layout.entrance || { x: centerX, z: minZ, width: 1.05, side: 'north' };
  const halfOpening = Math.min(opening.width / 2, (opening.side === 'north' || opening.side === 'south' ? width : depth) * 0.3);
  const addHorizontalWall = (name, z) => {
    if (opening.side !== name.replace('INTERIOR_WALL_', '').toLowerCase()) {
      addBox(name, wallMaterial, centerX, midY, z, width, wallHeight, wallThickness);
      return;
    }
    const gapCenter = Math.max(minX + halfOpening + 0.35, Math.min(maxX - halfOpening - 0.35, opening.x));
    const leftWidth = Math.max(0, gapCenter - halfOpening - minX);
    const rightWidth = Math.max(0, maxX - (gapCenter + halfOpening));
    if (leftWidth > 0.15) addBox(name + '_A', wallMaterial, minX + leftWidth / 2, midY, z, leftWidth, wallHeight, wallThickness);
    if (rightWidth > 0.15) addBox(name + '_B', wallMaterial, gapCenter + halfOpening + rightWidth / 2, midY, z, rightWidth, wallHeight, wallThickness);
  };
  const addVerticalWall = (name, x) => {
    if (opening.side !== name.replace('INTERIOR_WALL_', '').toLowerCase()) {
      addBox(name, wallMaterial, x, midY, centerZ, wallThickness, wallHeight, depth);
      return;
    }
    const gapCenter = Math.max(minZ + halfOpening + 0.35, Math.min(maxZ - halfOpening - 0.35, opening.z));
    const nearDepth = Math.max(0, gapCenter - halfOpening - minZ);
    const farDepth = Math.max(0, maxZ - (gapCenter + halfOpening));
    if (nearDepth > 0.15) addBox(name + '_A', wallMaterial, x, midY, minZ + nearDepth / 2, wallThickness, wallHeight, nearDepth);
    if (farDepth > 0.15) addBox(name + '_B', wallMaterial, x, midY, gapCenter + halfOpening + farDepth / 2, wallThickness, wallHeight, farDepth);
  };
  addHorizontalWall('INTERIOR_WALL_NORTH', minZ);
  addHorizontalWall('INTERIOR_WALL_SOUTH', maxZ);
  addVerticalWall('INTERIOR_WALL_WEST', minX);
  addVerticalWall('INTERIOR_WALL_EAST', maxX);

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
    } else if (item.type === 'service-counter') {
      addBox('INTERIOR_SERVICE_COUNTER', trimMaterial, item.x, 0.52, item.z, Math.min(2.8, width * 0.58), 1.04, 0.72);
    } else if (item.type === 'display-shelf') {
      addBox('INTERIOR_DISPLAY_SHELF', furnitureMaterial, item.x, 0.92, item.z, 0.72, 1.84, 2.2);
      addBox('INTERIOR_DISPLAY_SHELF_TOP', trimMaterial, item.x, 1.82, item.z, 0.82, 0.08, 2.3);
    } else if (item.type === 'dining-table') {
      addBox('INTERIOR_DINING_TABLE', trimMaterial, item.x, 0.72, item.z, 1.15, 0.12, 0.9);
      addBox('INTERIOR_DINING_TABLE_LEG', furnitureMaterial, item.x, 0.36, item.z, 0.12, 0.66, 0.12);
    } else if (item.type === 'waiting-seat') {
      addBox('INTERIOR_WAITING_SEAT', furnitureMaterial, item.x, 0.34, item.z, 0.82, 0.62, 0.72);
    }
  }
  group.userData = { buildingId: layout.buildingId, estimated: true, usage: layout.usage || 'residential', commercialCategory: layout.commercialCategory || null, roomCount: layout.rooms.length, interactables: layout.furniture.map((item, index) => ({ id: item.type + '-' + index, type: item.type, x: item.x, z: item.z })) };
  group.visible = false;
  return group;
}
