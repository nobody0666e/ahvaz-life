// Community vehicle models for AHVAZ LIFE.
// Sources: 3DAssets.dev public CC0 catalogue. Keep procedural cars as offline fallbacks.
export const COMMUNITY_VEHICLE_ASSETS = Object.freeze([
  { id: 'city-car', label: 'City car', url: 'https://cdn.3dassets.dev/assets/32487/v1/model.glb', license: 'CC0-1.0', source: 'https://3dassets.dev/packs/car-park-and-road-vehicle-fleet', targetCarIndex: 0 },
  { id: 'five-door-hatchback', label: 'Five-door hatchback', url: 'https://cdn.3dassets.dev/assets/15109/v1/model.glb', license: 'CC0-1.0', source: 'https://3dassets.dev/packs/road-car-showroom-lineup', targetCarIndex: 1 }
]);

const API = 'https://3dassets.dev/api/v1/assets';
const SEARCHES = [
  { query: 'executive sedan car', targetCarIndex: 2 },
  { query: 'SUV crossover car', targetCarIndex: 3 },
  { query: 'pickup truck vehicle', targetCarIndex: 4 },
  { query: 'delivery van vehicle', targetCarIndex: 5 }
];

function recordsFrom(payload) {
  if (Array.isArray(payload)) return payload;
  for (const key of ['assets','items','results','data']) {
    if (Array.isArray(payload?.[key])) return payload[key];
    if (Array.isArray(payload?.[key]?.assets)) return payload[key].assets;
  }
  return [];
}
function assetUrl(item) {
  const data = item?.data ?? item;
  const asset = data?.asset ?? data;
  return asset?.cdnUrl || asset?.cdn_url || asset?.url || null;
}
function assetId(item) {
  const data = item?.data ?? item;
  const asset = data?.asset ?? data;
  return asset?.slug || asset?.id || item?.slug || item?.id || 'vehicle';
}
async function discoverVehicles() {
  const found = await Promise.all(SEARCHES.map(async entry => {
    try {
      const response = await fetch(API + '?q=' + encodeURIComponent(entry.query) + '&limit=12&sort=popular');
      if (!response.ok) return null;
      const candidates = recordsFrom(await response.json());
      const item = candidates.find(candidate => {
        const url = assetUrl(candidate);
        return typeof url === 'string' && /^https:\/\/cdn\.3dassets\.dev\/.+\.glb(?:\?.*)?$/.test(url);
      });
      if (!item) return null;
      return {
        id: 'catalogue-' + entry.targetCarIndex + '-' + assetId(item),
        label: item.title || item.name || entry.query,
        url: assetUrl(item),
        license: 'CC0-1.0',
        source: 'https://3dassets.dev/',
        targetCarIndex: entry.targetCarIndex
      };
    } catch { return null; }
  }));
  const seen = new Set(COMMUNITY_VEHICLE_ASSETS.map(item => item.url));
  return found.filter(item => item && !seen.has(item.url) && seen.add(item.url));
}

function fitVehicleModel(THREE, model, targetLength = 4.2) {
  const initial = new THREE.Box3().setFromObject(model);
  const initialSize = initial.getSize(new THREE.Vector3());
  const horizontalLength = Math.max(initialSize.x, initialSize.z);
  if (!Number.isFinite(horizontalLength) || horizontalLength <= 0) throw new Error('Invalid vehicle model bounds');
  model.scale.setScalar(targetLength / horizontalLength);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.y -= bounds.min.y;
  model.position.z -= center.z;
  model.traverse(node => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
}

export async function loadCommunityVehicleModels({ THREE, scene, cars, GLTFLoader, onProgress = () => {} }) {
  if (!THREE || !scene || !Array.isArray(cars) || typeof GLTFLoader !== 'function') return [];
  const dynamic = await discoverVehicles();
  const assets = [...COMMUNITY_VEHICLE_ASSETS, ...dynamic];
  const loader = new GLTFLoader();
  const results = await Promise.all(assets.map(async asset => {
    const car = cars[asset.targetCarIndex];
    if (!car) return { id: asset.id, loaded: false, reason: 'missing-target' };
    try {
      const gltf = await loader.loadAsync(asset.url);
      const model = gltf.scene;
      fitVehicleModel(THREE, model);
      model.name = 'AHVAZ_COMMUNITY_VEHICLE_' + asset.id;
      const visual = new THREE.Group();
      visual.add(model);
      visual.position.set(car.x, 0, car.z);
      visual.rotation.y = car.angle;
      scene.add(visual);
      car.g.visible = false;
      car.visual = visual;
      car.animations = gltf.animations || [];
      return { id: asset.id, loaded: true, model: visual, label: asset.label };
    } catch (error) {
      return { id: asset.id, loaded: false, reason: error?.message || 'load-failed' };
    }
  }));
  onProgress({ loaded: results.filter(result => result.loaded).length, total: results.length, results });
  return results;
}
