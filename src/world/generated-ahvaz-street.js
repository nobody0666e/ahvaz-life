// AI-generated Ahvaz street asset converted to GLB with to3D.
// Hosted on the to3D asset CDN; loaded directly into the Three.js world.
export const AHVAZ_GENERATED_STREET_ASSET = Object.freeze({
  url: 'https://storage.to3d.app/generated-3d/models/2026-11-29/task_835cf278-6e2d-4c63-a7e1-dca266f8b46d_model.glb',
  name: 'AHVAZ_AI_GENERATED_STREET',
  targetSizeMeters: 24,
  position: Object.freeze({ x: -10, z: 22 }),
  rotationY: 0
});

export function normalizeGeneratedAsset(model, THREE, config = AHVAZ_GENERATED_STREET_ASSET) {
  if (!model || !THREE) throw new Error('A GLTF model and Three.js are required.');
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    throw new Error('Generated Ahvaz GLB has invalid geometry bounds.');
  }

  const scale = config.targetSizeMeters / maxDimension;
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBounds = new THREE.Box3().setFromObject(model);
  const center = scaledBounds.getCenter(new THREE.Vector3());
  model.position.set(
    config.position.x - center.x,
    -scaledBounds.min.y || 0,
    config.position.z - center.z
  );
  model.rotation.y = config.rotationY ?? 0;
  model.name = config.name;
  model.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if ('side' in material) material.side = THREE.FrontSide;
      }
    }
  });
  return { scale, size, position: { ...config.position } };
}

export async function loadGeneratedAhvazStreet({ THREE, scene, GLTFLoader, position = AHVAZ_GENERATED_STREET_ASSET.position, onStatus = () => {} }) {
  if (!THREE || !scene || typeof GLTFLoader !== 'function') {
    return { ok: false, error: 'missing-three-or-loader' };
  }
  onStatus({ status: 'loading', name: AHVAZ_GENERATED_STREET_ASSET.name });
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(AHVAZ_GENERATED_STREET_ASSET.url);
    const model = gltf.scene;
    const details = normalizeGeneratedAsset(model, THREE, { ...AHVAZ_GENERATED_STREET_ASSET, position });
    scene.add(model);
    const result = {
      ok: true,
      name: AHVAZ_GENERATED_STREET_ASSET.name,
      animations: gltf.animations?.length || 0,
      ...details
    };
    onStatus({ status: 'loaded', ...result });
    return result;
  } catch (error) {
    const result = { ok: false, error: error?.message || 'generated-asset-load-failed' };
    onStatus({ status: 'failed', ...result });
    return result;
  }
}
