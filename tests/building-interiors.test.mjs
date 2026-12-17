import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBuildingInteriorLayout, createBuildingInteriorScene } from '../src/world/building-interiors.js';

const footprint = {
  id: 'ahvaz-block-01',
  points: [[-5, -4], [5, -4], [5, 4], [-5, 4]]
};

function fakeThree() {
  class Group {
    constructor() { this.children = []; this.userData = {}; this.visible = true; }
    add(mesh) { this.children.push(mesh); }
  }
  class BoxGeometry {
    constructor(width, height, depth) { this.parameters = { width, height, depth }; }
  }
  class MeshStandardMaterial { constructor(options = {}) { this.options = options; } }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry;
      this.material = material;
      this.name = '';
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    }
  }
  return { Group, BoxGeometry, MeshStandardMaterial, Mesh };
}

test('interior entrance follows the nearest mapped facade door', () => {
  const layout = buildBuildingInteriorLayout(footprint, { entrance: { x: 5, z: 0, width: 0.92 } });
  assert.equal(layout.entrance.side, 'east');
  assert.equal(layout.entrance.x, 4.2);
  assert.equal(layout.entrance.z, 0);
  assert.equal(layout.entrance.width, 1.05);
});

test('interior scene leaves an opening in the selected north facade', () => {
  const layout = buildBuildingInteriorLayout(footprint, { entrance: { x: 0, z: -4 } });
  const scene = createBuildingInteriorScene(fakeThree(), layout);
  const northWalls = scene.children.filter(mesh => mesh.name.startsWith('INTERIOR_WALL_NORTH'));
  assert.equal(northWalls.length, 2);
  assert.ok(northWalls.every(mesh => mesh.geometry.parameters.width < 5));
  assert.equal(scene.visible, false);
});

test('interior scene leaves an opening in a vertical facade too', () => {
  const layout = buildBuildingInteriorLayout(footprint, { entrance: { x: -5, z: 1.5 } });
  const scene = createBuildingInteriorScene(fakeThree(), layout);
  const westWalls = scene.children.filter(mesh => mesh.name.startsWith('INTERIOR_WALL_WEST'));
  assert.equal(westWalls.length, 2);
  assert.ok(westWalls.every(mesh => mesh.geometry.parameters.depth < 4));
});

test('game passes the selected facade door into the generated interior layout', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('buildBuildingInteriorLayout(building,{entrance:nearest})'));
});
