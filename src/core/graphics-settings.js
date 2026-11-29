export const GRAPHICS_QUALITY_LEVELS = Object.freeze(['Low', 'Medium', 'High', 'Ultra']);
export const GRAPHICS_PROFILES = Object.freeze({
  Low: Object.freeze({ pixel: 0.8, shadows: false, shadowMap: 512, fogFar: 190 }),
  Medium: Object.freeze({ pixel: 1, shadows: true, shadowMap: 1024, fogFar: 250 }),
  High: Object.freeze({ pixel: 1.35, shadows: true, shadowMap: 2048, fogFar: 310 }),
  Ultra: Object.freeze({ pixel: 1.8, shadows: true, shadowMap: 4096, fogFar: 420 })
});
export function applyGraphicsPreset({ renderer, sun, scene, preset = 'High', pixelRatio = globalThis.devicePixelRatio || 1 }) {
  const profile = GRAPHICS_PROFILES[preset] || GRAPHICS_PROFILES.High;
  renderer.setPixelRatio(Math.min(pixelRatio, profile.pixel));
  renderer.shadowMap.enabled = profile.shadows;
  sun.castShadow = profile.shadows;
  sun.shadow.mapSize.set(profile.shadowMap, profile.shadowMap);
  scene.fog.far = profile.fogFar;
  renderer.setSize(globalThis.innerWidth || 1, globalThis.innerHeight || 1);
  return profile;
}
