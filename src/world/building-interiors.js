import { getBuildingArchetype, getBuildingQualityProfile } from './building-archetypes.js';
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
      { id: 'living', type: 'living', x: minX + width * 0.28, z: minZ + depth * 0.28, width: width * 0.54, depth: depth * 0.54 },
      { id: 'bedroom', type: 'bedroom', x: minX + width * 0.77, z: minZ + depth * 0.28, width: width * 0.40, depth: depth * 0.52 },
      { id: 'kitchen', type: 'kitchen', x: minX + width * 0.28, z: minZ + depth * 0.77, width: width * 0.54, depth: depth * 0.40 },
      { id: 'bathroom', type: 'bathroom', x: minX + width * 0.77, z: minZ + depth * 0.77, width: width * 0.40, depth: depth * 0.40 }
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
  const officeKind = String(tags.office || '').trim().toLowerCase();
  const tourismKind = String(tags.tourism || '').trim().toLowerCase();
  const commercialKinds = new Set(['commercial', 'retail', 'supermarket']);
  const usage = shop ? (shop === 'chemist' ? 'pharmacy' : 'shop')
    : ['school', 'university', 'college', 'kindergarten'].includes(amenity) || ['school', 'university', 'college'].includes(buildingKind) ? 'school'
    : ['hospital', 'clinic', 'doctors', 'dentist'].includes(amenity) || ['hospital', 'clinic'].includes(buildingKind) ? 'hospital'
    : amenity === 'hotel' || tourismKind === 'hotel' || buildingKind === 'hotel' || buildingKind === 'guest_house' ? 'hotel'
    : officeKind || buildingKind === 'office' ? 'office'
    : ['industrial', 'warehouse', 'factory'].includes(buildingKind) || amenity === 'workshop' ? 'industrial'
    : ['restaurant', 'fast_food'].includes(amenity) ? 'restaurant'
    : amenity === 'cafe' ? 'cafe'
    : amenity === 'pharmacy' ? 'pharmacy'
    : amenity === 'bank' ? 'bank'
    : commercialKinds.has(buildingKind) ? 'shop'
    : 'residential';
  const archetype = getBuildingArchetype(building);
  const qualityProfile = getBuildingQualityProfile(archetype);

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
    } else if (usage === 'school') {
      furniture.push({ type: 'classroom-board', x: centerX, z: minZ + 0.9, rotation: 0 });
      furniture.push({ type: 'teacher-desk', x: centerX, z: minZ + 2.0, rotation: 0 });
      const columns = Math.max(1, Math.min(3, Math.floor(width / 2.8)));
      const rows = Math.max(1, Math.min(3, Math.floor(depth / 2.8)));
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
        furniture.push({ type: 'classroom-desk', x: centerX + (column - (columns - 1) / 2) * 2.1, z: minZ + 3.5 + row * 1.8, rotation: 0 });
      }
    } else if (usage === 'hospital') {
      furniture.push({ type: 'service-counter', x: centerX, z: minZ + 0.9, rotation: 0 });
      for (let index = 0; index < Math.max(1, Math.min(3, Math.floor(width / 3.2))); index++) {
        furniture.push({ type: 'hospital-bed', x: minX + width * (index + 1) / (Math.max(1, Math.min(3, Math.floor(width / 3.2))) + 1), z: centerZ + 0.7, rotation: 0 });
      }
      furniture.push({ type: 'medical-cart', x: centerX, z: maxZ - 1.1, rotation: 0 });
    } else if (usage === 'office') {
      for (let index = 0; index < Math.max(1, Math.min(4, Math.floor(width / 2.8))); index++) {
        furniture.push({ type: 'office-desk', x: minX + width * (index + 1) / (Math.max(1, Math.min(4, Math.floor(width / 2.8))) + 1), z: centerZ, rotation: 0 });
      }
      furniture.push({ type: 'file-cabinet', x: maxX - 0.8, z: minZ + 1.0, rotation: 0 });
    } else if (usage === 'hotel') {
      furniture.push({ type: 'service-counter', x: centerX, z: minZ + 0.9, rotation: 0 });
      furniture.push({ type: 'lobby-seat', x: centerX - 1.4, z: centerZ + 0.8, rotation: 0 });
      furniture.push({ type: 'lobby-seat', x: centerX + 1.4, z: centerZ + 0.8, rotation: 0 });
      furniture.push({ type: 'hotel-bed', x: centerX, z: maxZ - 1.7, rotation: 0 });
    } else if (usage === 'industrial') {
      furniture.push({ type: 'industrial-workbench', x: centerX, z: centerZ, rotation: 0 });
      furniture.push({ type: 'storage-rack', x: minX + 1.0, z: centerZ, rotation: 0 });
      furniture.push({ type: 'storage-rack', x: maxX - 1.0, z: centerZ, rotation: 0 });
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
    buildingHeight: Number(building?.height) || wallHeight,
    archetype,
    qualityProfile,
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
  const floorMaterial = options.floorMaterial || new THREE.MeshStandardMaterial({ color: layout.archetype?.palette?.floor ?? 0xb9aa91, roughness: 0.94 });
  const wallMaterial = options.wallMaterial || new THREE.MeshStandardMaterial({ color: layout.archetype?.palette?.wall ?? 0xe2d8c8, roughness: 0.9 });
  const trimMaterial = options.trimMaterial || new THREE.MeshStandardMaterial({ color: layout.archetype?.palette?.trim ?? 0x8a6c4d, roughness: 0.82 });
  const furnitureMaterial = options.furnitureMaterial || new THREE.MeshStandardMaterial({ color: layout.archetype?.palette?.fabric ?? 0x596a70, roughness: 0.86 });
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

  // A connected two-by-two room plan for larger homes: two central partitions
  // separate living, bedroom, kitchen and bathroom zones without blocking the entry.
  if (layout.rooms.some(room => room.type === 'bathroom')) {
    addBox('INTERIOR_PARTITION_VERTICAL', wallMaterial, centerX, midY, centerZ, wallThickness, wallHeight, depth * 0.88);
    addBox('INTERIOR_PARTITION_HORIZONTAL', wallMaterial, centerX, midY, centerZ, width * 0.88, wallHeight, wallThickness);
    addBox('INTERIOR_PARTITION_DOOR_LIVING', trimMaterial, centerX - 0.04, 1.02, centerZ - 0.16, 0.09, 2.04, 0.82);
    addBox('INTERIOR_BATHROOM_PRIVACY_WALL', wallMaterial, maxX - width * 0.20, midY, centerZ + depth * 0.02, wallThickness, wallHeight, depth * 0.38);
  } else {
    // Smaller footprints retain a simple open circulation plan.
    for (const room of layout.rooms.slice(1)) {
      const dividerX = room.x - room.width / 2;
      if (dividerX > minX + 1.4 && dividerX < maxX - 1.4) {
        addBox('INTERIOR_PARTITION', wallMaterial, dividerX, midY, room.z, wallThickness, wallHeight, Math.min(room.depth, depth * 0.72));
      }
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
    } else if (item.type === 'waiting-seat' || item.type === 'lobby-seat') {
      addBox('INTERIOR_WAITING_SEAT', furnitureMaterial, item.x, 0.34, item.z, 0.82, 0.62, 0.72);
      addBox('INTERIOR_WAITING_SEAT_BACK', trimMaterial, item.x, 0.78, item.z - 0.28, 0.82, 0.42, 0.14);
    } else if (item.type === 'classroom-board') {
      addBox('SCHOOL_CLASSROOM_BOARD', furnitureMaterial, item.x, 1.85, item.z, Math.min(3.2, width * 0.58), 1.25, 0.10);
      addBox('SCHOOL_BOARD_TRAY', trimMaterial, item.x, 1.18, item.z - 0.08, Math.min(3.2, width * 0.58), 0.08, 0.18);
    } else if (item.type === 'teacher-desk' || item.type === 'office-desk') {
      addBox(item.type === 'teacher-desk' ? 'SCHOOL_TEACHER_DESK' : 'OFFICE_WORKSTATION_DESK', trimMaterial, item.x, 0.72, item.z, 1.35, 0.12, 0.72);
      addBox('OFFICE_DESK_LEG_A', furnitureMaterial, item.x - 0.56, 0.36, item.z, 0.08, 0.68, 0.62);
      addBox('OFFICE_DESK_LEG_B', furnitureMaterial, item.x + 0.56, 0.36, item.z, 0.08, 0.68, 0.62);
      addBox('OFFICE_MONITOR', furnitureMaterial, item.x, 1.12, item.z - 0.20, 0.58, 0.42, 0.07);
      addBox('OFFICE_KEYBOARD', furnitureMaterial, item.x, 0.81, item.z + 0.12, 0.42, 0.035, 0.14);
    } else if (item.type === 'classroom-desk') {
      addBox('SCHOOL_STUDENT_DESK_TOP', trimMaterial, item.x, 0.72, item.z, 0.92, 0.10, 0.58);
      addBox('SCHOOL_STUDENT_DESK_LEGS', furnitureMaterial, item.x, 0.36, item.z, 0.07, 0.68, 0.48);
      addBox('SCHOOL_STUDENT_CHAIR', furnitureMaterial, item.x, 0.42, item.z + 0.52, 0.48, 0.12, 0.46);
    } else if (item.type === 'hospital-bed' || item.type === 'hotel-bed') {
      const prefix = item.type === 'hospital-bed' ? 'HOSPITAL' : 'HOTEL';
      addBox(prefix + '_BED_FRAME', trimMaterial, item.x, 0.30, item.z, 1.05, 0.18, 2.05);
      addBox(prefix + '_BED_MATTRESS', wallMaterial, item.x, 0.46, item.z, 0.98, 0.16, 1.92);
      addBox(prefix + '_BED_PILLOW', wallMaterial, item.x, 0.58, item.z - 0.72, 0.72, 0.12, 0.36);
      addBox(prefix + '_BED_HEADBOARD', trimMaterial, item.x, 0.78, item.z - 0.98, 1.05, 0.72, 0.10);
    } else if (item.type === 'medical-cart') {
      addBox('HOSPITAL_MEDICAL_CART_BODY', wallMaterial, item.x, 0.55, item.z, 0.78, 0.72, 0.48);
      addBox('HOSPITAL_MEDICAL_CART_TOP', trimMaterial, item.x, 0.94, item.z, 0.84, 0.08, 0.54);
    } else if (item.type === 'file-cabinet') {
      addBox('OFFICE_FILE_CABINET', furnitureMaterial, item.x, 1.0, item.z, 0.72, 2.0, 0.62);
      for (let drawer = 0; drawer < 4; drawer++) addBox('OFFICE_FILE_DRAWER_' + drawer, trimMaterial, item.x, 0.28 + drawer * 0.46, item.z - 0.33, 0.64, 0.38, 0.045);
    } else if (item.type === 'industrial-workbench') {
      addBox('INDUSTRIAL_WORKBENCH_TOP', trimMaterial, item.x, 0.92, item.z, 2.2, 0.14, 0.92);
      addBox('INDUSTRIAL_WORKBENCH_BASE', furnitureMaterial, item.x, 0.44, item.z, 1.9, 0.82, 0.72);
      addBox('INDUSTRIAL_TOOL_CASE', furnitureMaterial, item.x + 0.55, 1.12, item.z, 0.52, 0.24, 0.32);
    } else if (item.type === 'storage-rack') {
      addBox('INDUSTRIAL_STORAGE_RACK_FRAME', trimMaterial, item.x, 1.15, item.z, 0.12, 2.3, 2.0);
      for (let shelf = 0; shelf < 3; shelf++) {
        addBox('INDUSTRIAL_STORAGE_RACK_SHELF_' + shelf, trimMaterial, item.x, 0.45 + shelf * 0.68, item.z, 0.82, 0.08, 1.9);
        addBox('INDUSTRIAL_STORAGE_RACK_CRATE_' + shelf, furnitureMaterial, item.x, 0.68 + shelf * 0.68, item.z - 0.35, 0.56, 0.34, 0.48);
      }
    }
  }

  // High-detail furnishing pass: every room gets layered, readable furniture rather
  // than a few placeholder blocks. All dimensions are kept lightweight for runtime.
  const detailMat = (color, roughness = 0.82, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const woodDetail = detailMat(0x76543b);
  const fabricDetail = detailMat(0x667b83);
  const paleDetail = detailMat(0xe9e0d2);
  const darkDetail = detailMat(0x303b40, 0.58);
  const metalDetail = detailMat(0x9ca5a5, 0.36, 0.62);
  const glassDetail = detailMat(0x6d9eae, 0.2, 0.16);
  const ceramicDetail = detailMat(0xd8d5cc, 0.28);
  const greenDetail = detailMat(0x587a56);
  const addDetail = (name, mat, x, y, z, sx, sy, sz) =>
    addBox(name, mat, x, y, z, sx, sy, sz);

  // Door casing, handle and a small threshold make the entrance legible.
  const door = layout.entrance || { x: centerX, z: minZ, width: 1, side: 'north' };
  const doorY = Math.min(2.15, wallHeight - 0.25);
  if (door.side === 'north' || door.side === 'south') {
    const z = door.side === 'north' ? minZ - 0.025 : maxZ + 0.025;
    addDetail('INTERIOR_DOOR_FRAME_LEFT', woodDetail, door.x - door.width / 2 - 0.055, doorY / 2, z, 0.11, doorY, 0.12);
    addDetail('INTERIOR_DOOR_FRAME_RIGHT', woodDetail, door.x + door.width / 2 + 0.055, doorY / 2, z, 0.11, doorY, 0.12);
    addDetail('INTERIOR_DOOR_LINTEL', woodDetail, door.x, doorY + 0.055, z, door.width + 0.22, 0.11, 0.12);
    addDetail('INTERIOR_DOOR_HANDLE', metalDetail, door.x + door.width * 0.34, 1.02, z + (door.side === 'north' ? 0.09 : -0.09), 0.055, 0.055, 0.16);
    addDetail('INTERIOR_ENTRY_THRESHOLD', ceramicDetail, door.x, 0.025, z, door.width + 0.16, 0.05, 0.28);
  } else {
    const x = door.side === 'west' ? minX - 0.025 : maxX + 0.025;
    addDetail('INTERIOR_DOOR_FRAME_LEFT', woodDetail, x, doorY / 2, door.z - door.width / 2 - 0.055, 0.12, doorY, 0.11);
    addDetail('INTERIOR_DOOR_FRAME_RIGHT', woodDetail, x, doorY / 2, door.z + door.width / 2 + 0.055, 0.12, doorY, 0.11);
    addDetail('INTERIOR_DOOR_LINTEL', woodDetail, x, doorY + 0.055, door.z, 0.12, 0.11, door.width + 0.22);
    addDetail('INTERIOR_DOOR_HANDLE', metalDetail, x + (door.side === 'west' ? 0.09 : -0.09), 1.02, door.z + door.width * 0.34, 0.16, 0.055, 0.055);
    addDetail('INTERIOR_ENTRY_THRESHOLD', ceramicDetail, x, 0.025, door.z, 0.28, 0.05, door.width + 0.16);
  }

  // Repeated ceiling fixtures and wall trim add scale cues to otherwise empty rooms.
  const lightCount = Math.max(1, Math.min(4, Math.floor((width * depth) / 22)));
  for (let i = 0; i < lightCount; i++) {
    const lx = minX + width * (i + 1) / (lightCount + 1);
    addDetail('INTERIOR_CEILING_LIGHT_' + i, paleDetail, lx, wallHeight - 0.12, centerZ, 0.42, 0.08, 0.42);
    addDetail('INTERIOR_LIGHT_TRIM_' + i, metalDetail, lx, wallHeight - 0.18, centerZ, 0.52, 0.035, 0.52);
  }
  const baseY = 0.09, baseH = 0.14;
  addDetail('INTERIOR_BASEBOARD_NORTH', trimMaterial, centerX, baseY, minZ + 0.10, width - 0.25, baseH, 0.08);
  addDetail('INTERIOR_BASEBOARD_SOUTH', trimMaterial, centerX, baseY, maxZ - 0.10, width - 0.25, baseH, 0.08);
  addDetail('INTERIOR_BASEBOARD_WEST', trimMaterial, minX + 0.10, baseY, centerZ, 0.08, baseH, depth - 0.25);
  addDetail('INTERIOR_BASEBOARD_EAST', trimMaterial, maxX - 0.10, baseY, centerZ, 0.08, baseH, depth - 0.25);

  // A glazed window and frame on each usable long facade. These are inferred
  // architectural details, not claims about surveyed openings in OSM data.
  if (width > 5.2 && depth > 4.2) {
    const wx = centerX;
    const wz = minZ + 0.045;
    addDetail('INTERIOR_WINDOW_GLASS_NORTH', glassDetail, wx, Math.min(1.75, wallHeight * 0.58), wz, Math.min(1.65, width * 0.28), 1.05, 0.055);
    addDetail('INTERIOR_WINDOW_SILL_NORTH', paleDetail, wx, 1.18, wz + 0.06, Math.min(1.9, width * 0.32), 0.10, 0.18);
    addDetail('INTERIOR_WINDOW_MULLION_NORTH', metalDetail, wx, 1.72, wz + 0.04, 0.045, 1.05, 0.06);
  }

  for (const room of layout.rooms) {
    const rx = room.x, rz = room.z;
    if (room.type === 'living') {
      addDetail('LIVING_ROOM_RUG', fabricDetail, rx, 0.105, rz + 0.72, Math.min(2.8, room.width * 0.48), 0.035, Math.min(2.0, room.depth * 0.34));
      addDetail('LIVING_COFFEE_TABLE_TOP', woodDetail, rx, 0.48, rz + 0.72, 1.15, 0.10, 0.62);
      for (const dx of [-0.48, 0.48]) for (const dz of [0.48, 0.96])
        addDetail('LIVING_COFFEE_TABLE_LEG', metalDetail, rx + dx, 0.27, rz + dz, 0.055, 0.42, 0.055);
      addDetail('LIVING_TV_CONSOLE', woodDetail, rx + room.width * 0.30, 0.42, rz - room.depth * 0.28, Math.min(1.8, room.width * 0.34), 0.78, 0.42);
      addDetail('LIVING_TV_SCREEN', darkDetail, rx + room.width * 0.30, 1.15, rz - room.depth * 0.28, Math.min(1.35, room.width * 0.26), 0.72, 0.07);
      addDetail('LIVING_SOFA_CUSHION_A', paleDetail, rx - room.width * 0.18, 0.64, rz - 0.12, 0.48, 0.16, 0.52);
      addDetail('LIVING_SOFA_CUSHION_B', paleDetail, rx - room.width * 0.18 + 0.56, 0.64, rz - 0.12, 0.48, 0.16, 0.52);
      addDetail('LIVING_SIDE_TABLE', woodDetail, rx - room.width * 0.34, 0.38, rz + 0.08, 0.48, 0.72, 0.48);
      addDetail('LIVING_TABLE_LAMP_BASE', metalDetail, rx - room.width * 0.34, 0.79, rz + 0.08, 0.18, 0.10, 0.18);
      addDetail('LIVING_TABLE_LAMP_SHADE', paleDetail, rx - room.width * 0.34, 1.02, rz + 0.08, 0.32, 0.34, 0.32);
      addDetail('LIVING_PLANT_POT', ceramicDetail, rx + room.width * 0.36, 0.28, rz + room.depth * 0.30, 0.34, 0.48, 0.34);
      addDetail('LIVING_PLANT_FOLIAGE', greenDetail, rx + room.width * 0.36, 0.72, rz + room.depth * 0.30, 0.62, 0.58, 0.62);
    } else if (room.type === 'bedroom') {
      addDetail('BED_HEADBOARD', woodDetail, rx, 0.92, rz - 1.02, 1.95, 1.35, 0.16);
      addDetail('BED_PILLOW_LEFT', paleDetail, rx - 0.43, 0.58, rz - 0.66, 0.68, 0.16, 0.42);
      addDetail('BED_PILLOW_RIGHT', paleDetail, rx + 0.43, 0.58, rz - 0.66, 0.68, 0.16, 0.42);
      addDetail('BED_BEDSIDE_LEFT', woodDetail, rx - 1.35, 0.38, rz - 0.70, 0.48, 0.72, 0.48);
      addDetail('BED_BEDSIDE_RIGHT', woodDetail, rx + 1.35, 0.38, rz - 0.70, 0.48, 0.72, 0.48);
      addDetail('BED_WARDROBE_BODY', woodDetail, rx + room.width * 0.34, 1.05, rz + room.depth * 0.25, 1.25, 2.1, 0.62);
      addDetail('BED_WARDROBE_DOOR_A', paleDetail, rx + room.width * 0.34 - 0.30, 1.05, rz + room.depth * 0.25 - 0.33, 0.56, 1.96, 0.045);
      addDetail('BED_WARDROBE_DOOR_B', paleDetail, rx + room.width * 0.34 + 0.30, 1.05, rz + room.depth * 0.25 - 0.33, 0.56, 1.96, 0.045);
      addDetail('BED_DRAWER_CHEST', woodDetail, rx - room.width * 0.30, 0.48, rz + room.depth * 0.28, 0.92, 0.92, 0.48);
      for (let d = 0; d < 3; d++) addDetail('BED_DRAWER_HANDLE_' + d, metalDetail, rx - room.width * 0.30, 0.24 + d * 0.23, rz + room.depth * 0.03, 0.20, 0.035, 0.055);
    } else if (room.type === 'bathroom') {
      // Ceramic wet-room fixtures with separate controls, glass shower screen and mirror.
      addDetail('BATHROOM_FLOOR_MAT', ceramicDetail, rx, 0.075, rz, Math.max(1.2, room.width * 0.72), 0.035, Math.max(1.2, room.depth * 0.72));
      addDetail('BATHROOM_SHOWER_TRAY', paleDetail, rx + room.width * 0.22, 0.13, rz + room.depth * 0.20, 0.95, 0.12, 0.95);
      addDetail('BATHROOM_SHOWER_GLASS', glassDetail, rx - 0.24, 1.12, rz + room.depth * 0.20, 0.045, 1.95, 0.96);
      addDetail('BATHROOM_SHOWER_COLUMN', metalDetail, rx + room.width * 0.22, 1.35, rz + room.depth * 0.20, 0.08, 1.65, 0.08);
      addDetail('BATHROOM_SHOWER_HEAD', metalDetail, rx + room.width * 0.22, 2.12, rz + room.depth * 0.20, 0.34, 0.07, 0.34);
      addDetail('BATHROOM_VANITY_CABINET', woodDetail, rx - room.width * 0.22, 0.46, rz - room.depth * 0.22, 0.92, 0.82, 0.48);
      addDetail('BATHROOM_SINK_BASIN', paleDetail, rx - room.width * 0.22, 0.91, rz - room.depth * 0.22, 0.78, 0.14, 0.42);
      addDetail('BATHROOM_FAUCET', metalDetail, rx - room.width * 0.22, 1.08, rz - room.depth * 0.22 - 0.16, 0.06, 0.28, 0.06);
      addDetail('BATHROOM_MIRROR', glassDetail, rx - room.width * 0.22, 1.62, rz - room.depth * 0.22 - 0.25, 0.72, 0.92, 0.055);
      addDetail('BATHROOM_TOILET_BASE', ceramicDetail, rx + room.width * 0.20, 0.22, rz - room.depth * 0.22, 0.48, 0.40, 0.68);
      addDetail('BATHROOM_TOILET_CISTERN', paleDetail, rx + room.width * 0.20, 0.78, rz - room.depth * 0.22 - 0.22, 0.46, 0.72, 0.18);
      addDetail('BATHROOM_TOWEL_RAIL', metalDetail, rx - room.width * 0.20, 1.45, rz + room.depth * 0.28, 0.62, 0.06, 0.06);
      addDetail('BATHROOM_TOWEL', paleDetail, rx - room.width * 0.20, 1.22, rz + room.depth * 0.28, 0.42, 0.42, 0.06);
      addDetail('BATHROOM_FLOOR_DRAIN', metalDetail, rx + room.width * 0.22, 0.10, rz + room.depth * 0.20, 0.12, 0.025, 0.12);
    } else if (room.type === 'kitchen') {
      addDetail('KITCHEN_UPPER_CABINET_A', paleDetail, rx - 0.60, 2.05, rz - 0.48, 0.82, 0.72, 0.38);
      addDetail('KITCHEN_UPPER_CABINET_B', paleDetail, rx + 0.36, 2.05, rz - 0.48, 0.82, 0.72, 0.38);
      addDetail('KITCHEN_COUNTERTOP', paleDetail, rx, 0.98, rz, 2.0, 0.10, 0.72);
      addDetail('KITCHEN_SINK_BASIN', metalDetail, rx - 0.45, 1.04, rz, 0.58, 0.055, 0.40);
      addDetail('KITCHEN_SINK_TAP', metalDetail, rx - 0.45, 1.22, rz - 0.18, 0.06, 0.32, 0.06);
      addDetail('KITCHEN_HOB', darkDetail, rx + 0.48, 1.04, rz, 0.62, 0.055, 0.52);
      for (let b = 0; b < 4; b++) addDetail('KITCHEN_HOB_BURNER_' + b, metalDetail, rx + 0.32 + (b % 2) * 0.30, 1.09, rz - 0.12 + Math.floor(b / 2) * 0.24, 0.13, 0.035, 0.13);
      addDetail('KITCHEN_FRIDGE_BODY', paleDetail, rx + room.width * 0.34, 1.02, rz + room.depth * 0.24, 0.78, 2.04, 0.72);
      addDetail('KITCHEN_FRIDGE_FREEZER_LINE', metalDetail, rx + room.width * 0.34, 1.38, rz + room.depth * 0.24 - 0.37, 0.72, 0.035, 0.035);
      addDetail('KITCHEN_FRIDGE_HANDLE', metalDetail, rx + room.width * 0.34 + 0.26, 1.02, rz + room.depth * 0.24 - 0.39, 0.045, 0.48, 0.045);
      addDetail('KITCHEN_MICROWAVE', darkDetail, rx - room.width * 0.30, 1.48, rz - room.depth * 0.20, 0.62, 0.38, 0.42);
    }
  }

  // Multi-storey homes receive an interior stair run and landing. Building height
  // is approximate, so the stairs are presented as an accessible architectural feature.
  const storeyHeight = Number(options.storeys || layout.buildingHeight / 3 || 1);
  if ((Number.isFinite(storeyHeight) && storeyHeight > 1) || Number(options.buildingHeight ?? layout.buildingHeight) >= 6) {
    const stairX = minX + Math.min(1.2, width * 0.18);
    const stairZ = maxZ - Math.min(1.2, depth * 0.18);
    for (let step = 0; step < 10; step++) {
      addDetail('INTERIOR_STAIR_STEP_' + step, woodDetail,
        stairX + step * 0.18, 0.10 + step * 0.17, stairZ - step * 0.23,
        0.92, 0.18, 0.34);
    }
    addDetail('INTERIOR_STAIR_LANDING', woodDetail, stairX + 1.05, 1.82, stairZ - 1.38, 1.05, 0.16, 0.92);
    addDetail('INTERIOR_STAIR_HANDRAIL', metalDetail, stairX + 0.90, 1.35, stairZ - 0.70, 0.07, 1.65, 0.07);
  }

  // Retail stock, café seating and waiting-area details are category-specific.
  for (let i = 0; i < layout.furniture.length; i++) {
    const item = layout.furniture[i];
    if (item.type === 'display-shelf') {
      for (let level = 0; level < 4; level++) {
        addDetail('SHOP_SHELF_STOCK_' + i + '_' + level, level % 2 ? greenDetail : paleDetail,
          item.x, 0.34 + level * 0.39, item.z - 0.62, 0.52, 0.18, 0.34);
        addDetail('SHOP_SHELF_PRICE_TAG_' + i + '_' + level, paleDetail,
          item.x + 0.28, 0.34 + level * 0.39, item.z - 0.62, 0.08, 0.07, 0.035);
      }
    } else if (item.type === 'dining-table') {
      for (const dx of [-0.78, 0.78]) {
        addDetail('CAFE_CHAIR_SEAT', fabricDetail, item.x + dx, 0.46, item.z, 0.48, 0.12, 0.48);
        addDetail('CAFE_CHAIR_BACK', woodDetail, item.x + dx, 0.80, item.z - 0.20, 0.48, 0.64, 0.10);
      }
      addDetail('CAFE_TABLE_CENTERPIECE', greenDetail, item.x, 0.86, item.z, 0.20, 0.22, 0.20);
    } else if (item.type === 'service-counter') {
      addDetail('SERVICE_POS_TERMINAL', darkDetail, item.x + 0.55, 1.12, item.z - 0.16, 0.28, 0.24, 0.20);
      addDetail('SERVICE_COUNTER_DISPLAY', glassDetail, item.x - 0.45, 0.88, item.z - 0.18, 0.62, 0.32, 0.34);
    } else if (item.type === 'waiting-seat') {
      addDetail('WAITING_SEAT_BACK', fabricDetail, item.x, 0.78, item.z - 0.28, 0.82, 0.48, 0.16);
    }
  }

  group.userData = { buildingId: layout.buildingId, estimated: true, usage: layout.usage || 'residential', archetypeId: layout.archetype?.variantId || null, qualityProfile: layout.qualityProfile || null, commercialCategory: layout.commercialCategory || null, roomCount: layout.rooms.length, interactables: layout.furniture.map((item, index) => ({ id: item.type + '-' + index, type: item.type, x: item.x, z: item.z })) };
  group.visible = false;
  return group;
}
