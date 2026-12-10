import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphicsPreset } from '../src/core/graphics-settings.js';

function createHarness() {
  const renderer = {
    shadowMap: { autoUpdate: false, enabled: false },
    setPixelRatio(value) { this.pixelRatio = value; },
    setSize(width, height) { this.size = [width, height]; }
  };
  const sun = {
    castShadow: false,
    shadow: {
      mapSize: { set(width, height) { this.width = width; this.height = height; } },
      camera: { updateProjectionMatrix() { this.updated = true; } }
    }
  };
  const scene = { fog: { near: 0, far: 0 } };
  return { renderer, sun, scene };
}

test('mobile Ultra preset caps shadow-map allocation at 1024', () => {
  const previousWidth = globalThis.innerWidth;
  globalThis.innerWidth = 390;
  try {
    const harness = createHarness();
    applyGraphicsPreset({ ...harness, preset: 'Ultra', pixelRatio: 3, THREE: {} });
    assert.equal(harness.sun.shadow.mapSize.width, 1024);
    assert.equal(harness.sun.shadow.mapSize.height, 1024);
    assert.equal(harness.renderer.pixelRatio, 1.2);
    assert.equal(harness.renderer.shadowMap.enabled, true);
  } finally {
    if (previousWidth === undefined) delete globalThis.innerWidth;
    else globalThis.innerWidth = previousWidth;
  }
});

test('desktop keeps the selected shadow-map resolution', () => {
  const previousWidth = globalThis.innerWidth;
  globalThis.innerWidth = 1280;
  try {
    const harness = createHarness();
    applyGraphicsPreset({ ...harness, preset: 'Ultra', pixelRatio: 2, THREE: {} });
    assert.equal(harness.sun.shadow.mapSize.width, 4096);
    assert.equal(harness.sun.shadow.mapSize.height, 4096);
    assert.equal(harness.renderer.pixelRatio, 2);
  } finally {
    if (previousWidth === undefined) delete globalThis.innerWidth;
    else globalThis.innerWidth = previousWidth;
  }
});
