export const GRAPHICS_QUALITY_LEVELS = Object.freeze(['Low', 'Medium', 'High', 'Ultra']);
export const GRAPHICS_PROFILES = Object.freeze({
  Low: Object.freeze({ pixel: 0.8, shadows: false, shadowMap: 512, fogNear: 28, fogFar: 150, exposure: 1.04 }),
  Medium: Object.freeze({ pixel: 1, shadows: true, shadowMap: 1024, fogNear: 38, fogFar: 220, exposure: 1.08 }),
  High: Object.freeze({ pixel: 1.25, shadows: true, shadowMap: 2048, fogNear: 48, fogFar: 300, exposure: 1.12 }),
  Ultra: Object.freeze({ pixel: 1.6, shadows: true, shadowMap: 4096, fogNear: 60, fogFar: 410, exposure: 1.16 })
});
export function applyGraphicsPreset({ renderer, sun, scene, preset = 'High', pixelRatio = globalThis.devicePixelRatio || 1, THREE = globalThis.THREE }) {
  const profile = GRAPHICS_PROFILES[preset] || GRAPHICS_PROFILES.High;
  const mobile = (globalThis.innerWidth || 1024) < 760;
  const pixelCap = mobile ? Math.min(profile.pixel, preset === 'Ultra' ? 1.15 : 1) : profile.pixel;
  renderer.setPixelRatio(Math.min(pixelRatio, pixelCap));
  renderer.shadowMap.enabled = profile.shadows;
  if (THREE?.PCFSoftShadowMap) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = profile.shadows;
  sun.shadow.mapSize.set(profile.shadowMap, profile.shadowMap);
  if (sun.shadow.camera) {
    Object.assign(sun.shadow.camera, { near: 1, far: 360, left: -175, right: 175, top: 175, bottom: -175 });
    sun.shadow.camera.updateProjectionMatrix?.();
  }
  if (scene.fog) { scene.fog.near = profile.fogNear; scene.fog.far = profile.fogFar; }
  if (THREE) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }
  renderer.toneMappingExposure = profile.exposure;
  renderer.setSize(globalThis.innerWidth || 1, globalThis.innerHeight || 1);
  return profile;
}
