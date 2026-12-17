// Runtime discovery and streaming of CC0 environment models for AHVAZ LIFE.
// Catalogue: 3DAssets.dev public REST API. Models are streamed as self-contained GLB files.
export const ENVIRONMENT_SEARCHES = Object.freeze([
  // Decorative assets only. Buildings and storefronts must come from OSM footprints.
  { id: 'palms', query: 'palm tree', count: 3, height: 7, placements: [[-22,-125],[-22,-85],[-22,-45],[-22,45],[-22,85],[-22,125],[22,-125],[22,-85],[22,-45],[22,45],[22,85],[22,125],[92,-90],[92,-30],[92,30],[92,90]] },
  { id: 'pedestrians', query: 'human pedestrian person', count: 3, height: 1.75, placements: [[-8,-18],[8,-18],[-18,18],[18,18],[-30,55],[30,55],[-30,-55],[30,-55],[-48,8],[48,8]] },
  { id: 'street-props', query: 'urban street furniture bus stop bench street lamp', count: 4, height: 2.8, placements: [[-35,-35],[35,-35],[-35,35],[35,35],[-75,0],[75,0],[0,-75],[0,75]] }
]);

const API = 'https://3dassets.dev/api/v1/assets';
const asArray = (value) => Array.isArray(value) ? value : [];
export function recordsFrom(payload) {
  if (Array.isArray(payload)) return payload;
  for (const key of ['assets','items','results','data']) {
    if (Array.isArray(payload?.[key])) return payload[key];
    if (Array.isArray(payload?.[key]?.assets)) return payload[key].assets;
  }
  return [];
}
function assetSlug(asset) {
  return asset?.slug || asset?.id || asset?.asset?.slug || null;
}
export function unwrapAssetPayload(payload) {
  const data = payload?.data ?? payload;
  if (data && typeof data === 'object' && !Array.isArray(data) && data.asset && typeof data.asset === 'object') {
    return data.asset;
  }
  return data;
}

export function assetUrl(payload) {
  const asset = unwrapAssetPayload(payload);
  return asset?.cdnUrl || asset?.cdn_url || asset?.url || asset?.asset?.cdnUrl || asset?.asset?.cdn_url || null;
}
async function discover(query) {
  const response = await fetch(API + '?q=' + encodeURIComponent(query) + '&limit=20&sort=popular');
  if (!response.ok) throw new Error('Catalogue search failed: ' + response.status);
  const records = recordsFrom(await response.json());
  const candidates = [];
  for (const item of records) {
    let url = assetUrl(item);
    const slug = assetSlug(item);
    if (!url && slug) {
      try {
        const detailResponse = await fetch(API + '/' + encodeURIComponent(slug));
        if (detailResponse.ok) {
          const detail = await detailResponse.json();
          url = assetUrl(detail);
        }
      } catch { /* Skip unavailable catalogue entries. */ }
    }
    if (typeof url === 'string' && /^https:\/\/cdn\.3dassets\.dev\/.+\.glb(?:\?.*)?$/.test(url)) {
      candidates.push({ slug: slug || item.title || item.name || query, title: item.title || item.name || query, url });
    }
  }
  return candidates;
}
function prepareModel(THREE, model, targetHeight) {
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) throw new Error('Invalid model bounds');
  model.scale.setScalar(targetHeight / size.y);
  model.updateMatrixWorld(true);
  const scaledBounds = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBounds.min.y;
  model.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) node.material.side = THREE.FrontSide;
    }
  });
}

// Fully local fallbacks keep the city populated when the optional 3DAssets catalogue
// is unavailable (for example, when its API does not send CORS headers).
export function createProceduralEnvironmentFallbacks(THREE, groupId) {
  const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const trunk = mat(0x765238), leaf = mat(0x47754c), dark = mat(0x35434a);
  const wood = mat(0x8a6847), metal = mat(0x59636a, 0.65), skin = mat(0xb98768), shirt = mat(0x47718a);
  const box = (w, h, d, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  };
  const cylinder = (rt, rb, h, material, x, y, z, segments = 8) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  };
  const models = [];
  if (groupId === 'palms') {
    const palm = new THREE.Group();
    palm.add(cylinder(0.19, 0.34, 6.6, trunk, 0, 3.3, 0, 9));
    for (let i = 0; i < 7; i++) {
      const angle = i * Math.PI * 2 / 7;
      const frond = cylinder(0.035, 0.12, 3.5, leaf, Math.cos(angle) * 1.05, 6.35, Math.sin(angle) * 1.05, 5);
      frond.rotation.z = Math.cos(angle) * 0.72;
      frond.rotation.x = Math.sin(angle) * 0.72;
      palm.add(frond);
    }
    models.push(palm);
  } else if (groupId === 'pedestrians') {
    for (const color of [0x47718a, 0x9a6848, 0x687d55]) {
      const person = new THREE.Group();
      person.add(cylinder(0.22, 0.27, 0.92, mat(color), 0, 1.05, 0, 8));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), skin);
      head.position.y = 1.66; person.add(head);
      person.add(cylinder(0.075, 0.09, 0.72, dark, -0.12, 0.36, 0, 6));
      person.add(cylinder(0.075, 0.09, 0.72, dark, 0.12, 0.36, 0, 6));
      models.push(person);
    }
  } else if (groupId === 'street-props') {
    const bench = new THREE.Group();
    bench.add(box(1.7, 0.13, 0.48, wood, 0, 0.52, 0));
    bench.add(box(1.7, 0.55, 0.12, wood, 0, 0.91, -0.18));
    for (const x of [-0.62, 0.62]) bench.add(box(0.1, 0.5, 0.42, metal, x, 0.25, 0));
    const lamp = new THREE.Group();
    lamp.add(cylinder(0.055, 0.085, 5.2, metal, 0, 2.6, 0));
    lamp.add(box(0.48, 0.18, 0.28, dark, 0, 5.12, 0));
    const shelter = new THREE.Group();
    shelter.add(box(2.4, 0.12, 1.15, dark, 0, 2.35, 0));
    for (const x of [-1.05, 1.05]) shelter.add(cylinder(0.045, 0.045, 2.25, metal, x, 1.12, 0, 6));
    models.push(bench, lamp, shelter);
  }
  return models;
}

function seededOffset(index, spread) {
  return ((index * 37) % (spread * 2 + 1)) - spread;
}

export async function loadCommunityEnvironmentAssets({ THREE, scene, GLTFLoader, origin = { x: 0, z: 0 }, groups = ENVIRONMENT_SEARCHES.map(group => group.id), isPlacementSafe = () => true, onProgress = () => {} }) {
  if (!THREE || !scene) return { loaded: 0, update() {} };
  // Procedural models are native Three.js objects and must still load when GLTFLoader
  // itself is unavailable (CDN blocked, import failure, or offline startup).
  const loader = typeof GLTFLoader === 'function' ? new GLTFLoader() : null;
  const movingPedestrians = [];
  let loaded = 0;

  for (const group of ENVIRONMENT_SEARCHES.filter(item => groups.includes(item.id))) {
    let assets = [];
    try { if (loader) assets = await discover(group.query); }
    catch (error) {
      onProgress({ group: group.id, loaded: 0, fallback: true, error: error?.message || 'search-failed' });
    }
    if (!assets.length) assets = createProceduralEnvironmentFallbacks(THREE, group.id).map((model, index) => ({ fallbackModel: model, slug: 'procedural-' + index }));
    if (!assets.length) {
      onProgress({ group: group.id, loaded: 0, error: 'no-fallback-models' });
      continue;
    }

    const unique = assets.slice(0, group.count);
    const models = [];
    for (const asset of unique) {
      try {
        let model;
        if (asset.fallbackModel) {
          model = asset.fallbackModel;
          const bounds = new THREE.Box3().setFromObject(model);
          const size = bounds.getSize(new THREE.Vector3());
          if (size.y > 0 && Number.isFinite(size.y)) model.scale.setScalar(group.height / size.y);
        } else {
          if (!loader) throw new Error('GLTFLoader unavailable');
          const gltf = await loader.loadAsync(asset.url);
          model = gltf.scene;
          prepareModel(THREE, model, group.height);
        }
        model.name = 'AHVAZ_' + (asset.fallbackModel ? 'PROCEDURAL_' : 'CC0_') + group.id + '_' + asset.slug;
        models.push(model);
      } catch { /* A missing model never blocks the procedural fallback. */ }
    }
    if (!models.length) {
      const fallbackModels = createProceduralEnvironmentFallbacks(THREE, group.id);
      models.push(...fallbackModels);
      if (!models.length) {
        onProgress({ group: group.id, loaded: 0, error: 'model-download-and-fallback-failed' });
        continue;
      }
    }

    let placed = 0, skipped = 0;
    group.placements.forEach(([x,z], index) => {
      const px = origin.x + x + seededOffset(index, group.id === 'buildings' ? 3 : 1);
      const pz = origin.z + z + seededOffset(index + 11, group.id === 'buildings' ? 3 : 1);
      if (!isPlacementSafe({ x: px, z: pz, group, index })) { skipped++; return; }
      const source = models[index % models.length];
      const model = source.clone(true);
      model.position.x = px;
      model.position.z = pz;
      if (group.id === 'buildings') {
        model.rotation.y = (index % 4) * Math.PI / 2;
      } else {
        model.rotation.y = ((index * 73) % 360) * Math.PI / 180;
      }
      scene.add(model);
      loaded++; placed++;
      if (group.id === 'pedestrians') {
        movingPedestrians.push({ model, x: model.position.x, z: model.position.z, phase: index * 0.83, speed: 0.45 + (index % 3) * 0.12 });
      }
    });
    onProgress({ group: group.id, loaded: placed, skipped, models: models.length, proceduralFallback: models.some(model => model.name?.includes('PROCEDURAL')) });
  }

  return {
    loaded,
    update(time) {
      for (const person of movingPedestrians) {
        person.model.position.x = person.x + Math.sin(time * person.speed + person.phase) * 1.8;
        person.model.position.z = person.z + Math.cos(time * person.speed + person.phase) * 1.8;
        person.model.rotation.y = Math.atan2(Math.cos(time * person.speed + person.phase), -Math.sin(time * person.speed + person.phase));
      }
    }
  };
}
