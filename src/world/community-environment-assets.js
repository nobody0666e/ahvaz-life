// Runtime discovery and streaming of CC0 environment models for AHVAZ LIFE.
// Catalogue: 3DAssets.dev public REST API. Models are streamed as self-contained GLB files.
export const ENVIRONMENT_SEARCHES = Object.freeze([
  { id: 'buildings', query: 'urban building apartment house', count: 4, height: 22, placements: [[-95,-95],[-95,-45],[-95,45],[-95,95],[95,-95],[95,-45],[95,45],[95,95],[-145,-20],[145,20]] },
  { id: 'houses', query: 'small residential house low rise home', count: 4, height: 8.5, placements: [[-42,-58],[-42,58],[42,-58],[42,58],[-70,-18],[70,18]] },
  { id: 'shops', query: 'small urban shop storefront commercial building', count: 3, height: 6.5, placements: [[-30,-26],[30,-26],[-30,26],[30,26]] },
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
function seededOffset(index, spread) {
  return ((index * 37) % (spread * 2 + 1)) - spread;
}

export async function loadCommunityEnvironmentAssets({ THREE, scene, GLTFLoader, origin = { x: 0, z: 0 }, onProgress = () => {} }) {
  if (!THREE || !scene || typeof GLTFLoader !== 'function') return { loaded: 0, update() {} };
  const loader = new GLTFLoader();
  const movingPedestrians = [];
  let loaded = 0;

  for (const group of ENVIRONMENT_SEARCHES) {
    let assets = [];
    try { assets = await discover(group.query); }
    catch (error) {
      onProgress({ group: group.id, loaded: 0, error: error?.message || 'search-failed' });
      continue;
    }
    if (!assets.length) {
      onProgress({ group: group.id, loaded: 0, error: 'no-published-models' });
      continue;
    }

    const unique = assets.slice(0, group.count);
    const models = [];
    for (const asset of unique) {
      try {
        const gltf = await loader.loadAsync(asset.url);
        const model = gltf.scene;
        prepareModel(THREE, model, group.height);
        model.name = 'AHVAZ_CC0_' + group.id + '_' + asset.slug;
        models.push(model);
      } catch { /* A missing model never blocks the procedural fallback. */ }
    }
    if (!models.length) {
      onProgress({ group: group.id, loaded: 0, error: 'model-download-failed' });
      continue;
    }

    group.placements.forEach(([x,z], index) => {
      const source = models[index % models.length];
      const model = source.clone(true);
      model.position.x = origin.x + x + seededOffset(index, group.id === 'buildings' ? 3 : 1);
      model.position.z = origin.z + z + seededOffset(index + 11, group.id === 'buildings' ? 3 : 1);
      if (group.id === 'buildings') {
        model.rotation.y = (index % 4) * Math.PI / 2;
      } else {
        model.rotation.y = ((index * 73) % 360) * Math.PI / 180;
      }
      scene.add(model);
      loaded++;
      if (group.id === 'pedestrians') {
        movingPedestrians.push({ model, x: model.position.x, z: model.position.z, phase: index * 0.83, speed: 0.45 + (index % 3) * 0.12 });
      }
    });
    onProgress({ group: group.id, loaded: group.placements.length, models: models.length });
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
