// Community vehicle models for AHVAZ LIFE.
// Sources: 3DAssets.dev, CC0 1.0 Universal. Generic, unbranded models.
// Keep procedural cars visible until each remote GLB has loaded successfully.
export const COMMUNITY_VEHICLE_ASSETS = Object.freeze([
  {
    id: 'city-car',
    label: 'Generic city car',
    url: 'https://cdn.3dassets.dev/assets/32487/v1/model.glb',
    license: 'CC0-1.0',
    source: 'https://3dassets.dev/packs/car-park-and-road-vehicle-fleet',
    targetCarIndex: 0,
    scale: 1,
  },
  {
    id: 'five-door-hatchback',
    label: 'Generic five-door hatchback',
    url: 'https://cdn.3dassets.dev/assets/15109/v1/model.glb',
    license: 'CC0-1.0',
    source: 'https://3dassets.dev/packs/road-car-showroom-lineup',
    targetCarIndex: 1,
    scale: 1,
  },
]);

export function loadCommunityVehicleModels({ THREE, scene, cars, GLTFLoader }) {
  if (!THREE || !scene || !Array.isArray(cars) || typeof GLTFLoader !== 'function') {
    return Promise.resolve([]);
  }

  const loader = new GLTFLoader();
  const jobs = COMMUNITY_VEHICLE_ASSETS.map(async (asset) => {
    const car = cars[asset.targetCarIndex];
    if (!car) return { id: asset.id, loaded: false, reason: 'missing-target' };

    try {
      const gltf = await loader.loadAsync(asset.url);
      const model = gltf.scene;
      model.name = `AHVAZ_COMMUNITY_VEHICLE_${asset.id}`;
      model.scale.setScalar(asset.scale);
      model.position.set(car.x, 0, car.z);
      model.rotation.y = car.angle;
      model.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      scene.add(model);
      car.g.visible = false;
      car.visual = model;
      car.animations = gltf.animations || [];
      return { id: asset.id, loaded: true, model };
    } catch (error) {
      // Keep the built-in procedural vehicle as a reliable offline fallback.
      return { id: asset.id, loaded: false, reason: error?.message || 'load-failed' };
    }
  });

  return Promise.all(jobs);
}
