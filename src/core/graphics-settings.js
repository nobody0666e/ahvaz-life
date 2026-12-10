export const GRAPHICS_QUALITY_LEVELS = Object.freeze(['Low', 'Medium', 'High', 'Ultra']);
export const GRAPHICS_PROFILES = Object.freeze({
  Low: Object.freeze({ pixel: 0.8, shadows: false, shadowMap: 512, fogNear: 28, fogFar: 150, exposure: 1.04 }),
  Medium: Object.freeze({ pixel: 1, shadows: true, shadowMap: 1024, fogNear: 38, fogFar: 220, exposure: 1.08 }),
  High: Object.freeze({ pixel: 1.5, shadows: true, shadowMap: 3072, fogNear: 55, fogFar: 340, exposure: 1.13 }),
  Ultra: Object.freeze({ pixel: 2, shadows: true, shadowMap: 4096, fogNear: 75, fogFar: 520, exposure: 1.18 })
});
export function applyGraphicsPreset({ renderer, sun, scene, preset = 'High', pixelRatio = globalThis.devicePixelRatio || 1, THREE = globalThis.THREE }) {
  const profile = GRAPHICS_PROFILES[preset] || GRAPHICS_PROFILES.High;
  const mobile = (globalThis.innerWidth || 1024) < 760;
  const pixelCap = mobile ? Math.min(profile.pixel, preset === 'Ultra' ? 1.2 : 1.05) : profile.pixel;
  // Large shadow maps are disproportionately expensive on mobile GPUs.
  const shadowMapSize = mobile ? Math.min(profile.shadowMap, 1024) : profile.shadowMap;
  renderer.setPixelRatio(Math.min(pixelRatio, pixelCap));
  renderer.shadowMap.autoUpdate = true;
  renderer.shadowMap.enabled = profile.shadows;
  if (THREE?.PCFSoftShadowMap) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = profile.shadows;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  if (sun.shadow.camera) {
    Object.assign(sun.shadow.camera, { near: 1, far: 360, left: -175, right: 175, top: 175, bottom: -175 });
    sun.shadow.camera.updateProjectionMatrix?.();
  }
  if (scene.fog) { scene.fog.near = profile.fogNear; scene.fog.far = profile.fogFar; }
  if (THREE) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = profile.exposure;
    renderer.useLegacyLights = false;
  }
  renderer.toneMappingExposure = profile.exposure;
  renderer.setSize(globalThis.innerWidth || 1, globalThis.innerHeight || 1);
  return profile;
}
