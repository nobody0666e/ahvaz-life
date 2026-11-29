// AHVAZ LIFE uses a one-world-unit-per-metre convention throughout the 3D world.
export const WORLD_SCALE = Object.freeze({ metersPerWorldUnit: 1, worldUnitsPerMeter: 1 });

// Practical adult-human reference measurements in metres and metres per second.
// These are gameplay baselines, not limits on real human body variation.
export const HUMAN_METRICS = Object.freeze({
  playerHeight: 1.75,
  eyeHeightRatio: 0.93,
  shoulderWidth: 0.44,
  walkingSpeed: 1.4,
  runningSpeed: 4.5,
  npcWalkingSpeedMin: 0.95,
  npcWalkingSpeedMax: 1.45,
  thirdPersonDistance: 4.8,
  thirdPersonCameraHeight: 2.45,
  thirdPersonTargetHeight: 1.42
});

export const VEHICLE_METRICS = Object.freeze({
  citySpeed: 13.9,
  collisionRadius: 1.05
});

export function getHumanEyeHeight(height = HUMAN_METRICS.playerHeight) {
  if (!Number.isFinite(height) || height <= 0) throw new RangeError('Human height must be a positive metre value.');
  return height * HUMAN_METRICS.eyeHeightRatio;
}

export function getHumanCollisionRadius(height = HUMAN_METRICS.playerHeight) {
  if (!Number.isFinite(height) || height <= 0) throw new RangeError('Human height must be a positive metre value.');
  return Math.max(0.28, Math.min(0.4, height * 0.195));
}

export function getAdultHumanHeight(random = Math.random, bodyType = 'masculine') {
  if (typeof random !== 'function') throw new TypeError('A random-number function is required.');
  const value = Number(random());
  if (!Number.isFinite(value)) throw new TypeError('The random-number function must return a finite value.');
  const t = Math.max(0, Math.min(1, value));
  const [min, max] = bodyType === 'feminine' ? [1.5, 1.82] : [1.6, 1.92];
  return Math.round((min + (max - min) * t) * 100) / 100;
}

export function getNpcWalkingSpeed(random = Math.random) {
  if (typeof random !== 'function') throw new TypeError('A random-number function is required.');
  const value = Number(random());
  if (!Number.isFinite(value)) throw new TypeError('The random-number function must return a finite value.');
  const t = Math.max(0, Math.min(1, value));
  return HUMAN_METRICS.npcWalkingSpeedMin
    + t * (HUMAN_METRICS.npcWalkingSpeedMax - HUMAN_METRICS.npcWalkingSpeedMin);
}
