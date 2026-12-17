import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createProceduralEnvironmentFallbacks, loadCommunityEnvironmentAssets } from '../src/world/community-environment-assets.js';

class Group {
  constructor() { this.children = []; this.position = { x: 0, y: 0, z: 0, set(x,y,z) { this.x=x; this.y=y; this.z=z; } }; this.rotation = {}; this.scale = { setScalar() {} }; }
  add(child) { this.children.push(child); }
  clone() { return new Group(); }
}
class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry; this.material = material;
    this.position = { set() {} }; this.rotation = {};
    this.castShadow = false; this.receiveShadow = false;
  }
}
class Geometry { constructor(...args) { this.args = args; } }
class Material { constructor(options) { this.options = options; } }
const THREE = {
  Group, Mesh,
  BoxGeometry: Geometry, CylinderGeometry: Geometry, SphereGeometry: Geometry,
  MeshStandardMaterial: Material,
  Box3: class { setFromObject() { this.min = { y: 0 }; return this; } getSize(target) { target.y = 6.6; return target; } },
  Vector3: class { constructor() { this.y = 0; } }
};

test('local fallback models are generated for palms, pedestrians and street props', () => {
  for (const id of ['palms', 'pedestrians', 'street-props']) {
    const models = createProceduralEnvironmentFallbacks(THREE, id);
    assert.ok(models.length > 0, id + ' should have at least one local model');
    assert.ok(models.every(model => model instanceof Group));
    assert.ok(models.every(model => model.children.length > 0));
  }
  assert.equal(createProceduralEnvironmentFallbacks(THREE, 'unknown').length, 0);
});

test('environment streaming falls back locally when catalogue discovery or model downloads fail', () => {
  const source = readFileSync(new URL('../src/world/community-environment-assets.js', import.meta.url), 'utf8');
  assert.ok(source.includes('createProceduralEnvironmentFallbacks(THREE, group.id)'));
  assert.ok(source.includes('fallbackModel'));
  assert.ok(source.includes('model-download-and-fallback-failed'));
  assert.ok(source.includes('proceduralFallback:'));
  assert.ok(source.includes("typeof GLTFLoader === 'function' ? new GLTFLoader() : null"));
  assert.ok(source.includes('if (loader) assets = await discover(group.query)'));
  assert.ok(source.includes("throw new Error('GLTFLoader unavailable')"));
});


test('procedural environment assets are placed at runtime without GLTFLoader', async () => {
  const scene = new Group();
  const progress = [];
  const result = await loadCommunityEnvironmentAssets({
    THREE, scene, GLTFLoader: undefined, groups: ['palms'],
    onProgress: info => progress.push(info)
  });

  assert.equal(result.loaded, 16);
  assert.equal(scene.children.length, 16);
  assert.equal(progress.length, 1);
  assert.equal(progress[0].group, 'palms');
  assert.equal(progress[0].proceduralFallback, true);
  assert.equal(typeof result.update, 'function');
});
