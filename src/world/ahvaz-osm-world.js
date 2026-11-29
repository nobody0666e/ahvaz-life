// Live OpenStreetMap geometry for the central Ahvaz playable area.
// Source data: OpenStreetMap contributors, ODbL 1.0.
export const AHVAZ_OSM_CONFIG = Object.freeze({
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  radiusMeters: 290,
  endpoints: Object.freeze([
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ])
});

export function localizeOsmCoordinate(lat, lon, center = AHVAZ_OSM_CONFIG.center) {
  const metersPerLat = 111320;
  const metersPerLon = metersPerLat * Math.cos(center.lat * Math.PI / 180);
  return {
    x: (lon - center.lon) * metersPerLon,
    z: (lat - center.lat) * metersPerLat
  };
}

export function roadWidthForClass(highway) {
  const widths = {
    motorway: 14, trunk: 12, primary: 10, secondary: 8,
    tertiary: 6, residential: 4.5, unclassified: 4,
    living_street: 4, service: 3, pedestrian: 3,
    footway: 1.5, path: 1.5, cycleway: 1.8
  };
  return widths[highway] || 3.5;
}

export function buildOverpassQuery(bounds) {
  const box = `(${bounds.south},${bounds.west},${bounds.north},${bounds.east})`;
  return `[out:json][timeout:25];
(
  way["highway"]${box};
  way["building"]${box};
  way["waterway"]${box};
  way["natural"="water"]${box};
  way["leisure"="park"]${box};
  way["landuse"~"grass|forest|recreation_ground"]${box};
);
out body;
>;
out skel qt;`;
}

function makeRibbon(THREE, scene, ways, nodes, material, widthForWay, name, elevation = 0.045) {
  const vertices = [];
  const indices = [];
  for (const way of ways) {
    const points = (way.nodes || []).map(id => nodes.get(id)).filter(Boolean)
      .map(node => localizeOsmCoordinate(node.lat, node.lon));
    if (points.length < 2) continue;
    const width = widthForWay(way);
    const half = width / 2;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.2) continue;
      const px = -dz / length * half, pz = dx / length * half;
      const base = vertices.length / 3;
      vertices.push(
        a.x + px, elevation, a.z + pz,
        a.x - px, elevation, a.z - pz,
        b.x - px, elevation, b.z - pz,
        b.x + px, elevation, b.z + pz
      );
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  if (!indices.length) return 0;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return indices.length / 6;
}

function wayCoordinates(way, nodes) {
  return (way.nodes || []).map(id => nodes.get(id)).filter(Boolean)
    .map(node => localizeOsmCoordinate(node.lat, node.lon));
}

function addPolygon(THREE, scene, points, material, name, height = 0) {
  if (points.length < 3) return false;
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, -points[0].z);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i].x, -points[i].z);
  shape.closePath();
  const geometry = height > 0
    ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 })
    : new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = height > 0;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return true;
}

function parseBuildingHeight(tags = {}) {
  const explicit = Number.parseFloat(String(tags.height || '').replace(/[^0-9.]/g, ''));
  if (Number.isFinite(explicit) && explicit >= 3 && explicit <= 120) return explicit;
  const levels = Number.parseFloat(tags['building:levels'] || tags.levels || '');
  if (Number.isFinite(levels) && levels >= 1 && levels <= 35) return Math.max(3.2, levels * 3.1);
  return 7;
}

async function fetchOsmData(query) {
  let lastError = null;
  for (const endpoint of AHVAZ_OSM_CONFIG.endpoints) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 32000);
    try {
      const url = endpoint + '?data=' + encodeURIComponent(query);
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'force-cache'
      });
      if (!response.ok) throw new Error('OpenStreetMap query failed: HTTP ' + response.status);
      const data = await response.json();
      if (data.remark) throw new Error(String(data.remark));
      if (!Array.isArray(data.elements)) throw new Error('OpenStreetMap returned an invalid response.');
      return data.elements;
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error('OpenStreetMap data is unavailable.');
}

export async function loadAhvazOsmWorld({ THREE, scene, materials = {}, onProgress = () => {} }) {
  if (!THREE || !scene) return { ok: false, roads: 0, buildings: 0, parks: 0, waterways: 0 };
  const radius = AHVAZ_OSM_CONFIG.radiusMeters;
  const latDelta = radius / 111320;
  const lonDelta = radius / (111320 * Math.cos(AHVAZ_OSM_CONFIG.center.lat * Math.PI / 180));
  const bounds = {
    south: AHVAZ_OSM_CONFIG.center.lat - latDelta,
    north: AHVAZ_OSM_CONFIG.center.lat + latDelta,
    west: AHVAZ_OSM_CONFIG.center.lon - lonDelta,
    east: AHVAZ_OSM_CONFIG.center.lon + lonDelta
  };
  onProgress({ status: 'loading', bounds });
  const elements = await fetchOsmData(buildOverpassQuery(bounds));
  const nodes = new Map();
  const ways = [];
  for (const element of elements) {
    if (element.type === 'node' && Number.isFinite(element.lat) && Number.isFinite(element.lon)) nodes.set(element.id, element);
    else if (element.type === 'way') ways.push(element);
  }

  const roads = ways.filter(way => way.tags?.highway);
  const buildings = ways.filter(way => way.tags?.building);
  const waterways = ways.filter(way => way.tags?.waterway || way.tags?.natural === 'water');
  const parks = ways.filter(way => way.tags?.leisure === 'park' || /^(grass|forest|recreation_ground)$/.test(way.tags?.landuse || ''));

  const asphalt = materials.asphalt || new THREE.MeshStandardMaterial({ color: 0x343b40, roughness: 0.96, side: THREE.DoubleSide });
  asphalt.side = THREE.DoubleSide;
  const water = new THREE.MeshStandardMaterial({ color: 0x287f91, roughness: 0.3, metalness: 0.05, side: THREE.DoubleSide });
  const green = new THREE.MeshStandardMaterial({ color: 0x657d4b, roughness: 0.92, side: THREE.DoubleSide });
  const buildingMaterials = [
    materials.facade || new THREE.MeshStandardMaterial({ color: 0xc9bca6, roughness: 0.9 }),
    materials.brick || new THREE.MeshStandardMaterial({ color: 0xb7b0a2, roughness: 0.9 }),
    materials.roof || new THREE.MeshStandardMaterial({ color: 0xa9b8b8, roughness: 0.9 })
  ];
  const windowMaterial = materials.window || new THREE.MeshStandardMaterial({ color: 0x263f4c, roughness: 0.2, metalness: 0.15, side: THREE.DoubleSide });
  function addBuildingWindows(points, height, buildingId) {
    if (height < 5 || points.length < 3) return 0;
    const geometry = new THREE.PlaneGeometry(1.05, 1.35);
    const placements = [];
    for (let edge = 0; edge < points.length; edge++) {
      const a = points[edge], b = points[(edge + 1) % points.length];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 5) continue;
      const nx = dz / length, nz = -dx / length;
      const columns = Math.max(1, Math.floor(length / 3.2));
      const rows = Math.min(12, Math.max(1, Math.floor((height - 2.2) / 3.1)));
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < columns; col++) {
          const t = (col + 0.5) / columns;
          placements.push({
            x: a.x + dx * t + nx * 0.045,
            y: 1.65 + row * 3.05,
            z: a.z + dz * t + nz * 0.045,
            rotationY: Math.atan2(nx, nz)
          });
        }
      }
    }
    if (!placements.length) return 0;
    const windows = new THREE.InstancedMesh(geometry, windowMaterial, placements.length);
    windows.name = 'AHVAZ_OSM_WINDOWS_' + buildingId;
    const dummy = new THREE.Object3D();
    placements.forEach((p, index) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotationY, 0);
      dummy.updateMatrix();
      windows.setMatrixAt(index, dummy.matrix);
    });
    windows.instanceMatrix.needsUpdate = true;
    windows.castShadow = false;
    windows.receiveShadow = true;
    scene.add(windows);
    return placements.length;
  }

  const roadSegments = makeRibbon(THREE, scene, roads, nodes, asphalt, way => roadWidthForClass(way.tags.highway), 'AHVAZ_OSM_ROADS', 0.035);
  const waterSegments = makeRibbon(THREE, scene, waterways.filter(way => way.tags?.waterway), nodes, water, way => {
    const width = Number.parseFloat(way.tags?.width || '');
    return Number.isFinite(width) ? Math.min(24, Math.max(2, width)) : 5.5;
  }, 'AHVAZ_OSM_WATERWAYS', 0.02);

  let buildingCount = 0, parkCount = 0, waterAreaCount = 0;
  buildings.forEach((way, index) => {
    const points = wayCoordinates(way, nodes);
    const height = parseBuildingHeight(way.tags);
    if (addPolygon(THREE, scene, points, buildingMaterials[index % buildingMaterials.length], 'AHVAZ_OSM_BUILDING_' + way.id, height)) {
      buildingCount++;
      addBuildingWindows(points, height, way.id);
    }
  });
  parks.forEach(way => {
    const points = wayCoordinates(way, nodes);
    if (addPolygon(THREE, scene, points, green, 'AHVAZ_OSM_PARK_' + way.id)) parkCount++;
  });
  waterways.filter(way => way.tags?.natural === 'water').forEach(way => {
    const points = wayCoordinates(way, nodes);
    if (addPolygon(THREE, scene, points, water, 'AHVAZ_OSM_WATER_AREA_' + way.id)) waterAreaCount++;
  });

  const result = {
    ok: roadSegments > 0 || buildingCount > 0 || parkCount > 0 || waterSegments > 0 || waterAreaCount > 0,
    roads: roads.length,
    roadSegments,
    buildings: buildingCount,
    parks: parkCount,
    waterways: waterSegments,
    waterAreas: waterAreaCount,
    nodes: nodes.size,
    elements: elements.length,
    bounds
  };
  onProgress({ status: 'ready', ...result });
  return result;
}
