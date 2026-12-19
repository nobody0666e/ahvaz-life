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
  assert.equal(layout.entrance.width, 0.92);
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
  const layout = buildBuildingInteriorLayout(footprint, { entrance: { x: -5, z: 0 } });
  const scene = createBuildingInteriorScene(fakeThree(), layout);
  const westWalls = scene.children.filter(mesh => mesh.name.startsWith('INTERIOR_WALL_WEST'));
  assert.equal(westWalls.length, 2);
  assert.ok(westWalls.every(mesh => mesh.geometry.parameters.depth < 4));
});

test('game passes the selected facade door into the generated interior layout', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('buildBuildingInteriorLayout(building,{entrance:nearest})'));
});

test('commercial shop footprints receive retail furniture instead of residential furniture', () => {
  const shop = { ...footprint, tags: { building: 'retail', shop: 'convenience' } };
  const layout = buildBuildingInteriorLayout(shop);
  assert.equal(layout.usage, 'shop');
  assert.equal(layout.commercialCategory, 'convenience');
  assert.ok(layout.furniture.some(item => item.type === 'service-counter'));
  assert.ok(layout.furniture.some(item => item.type === 'display-shelf'));
  assert.ok(!layout.furniture.some(item => item.type === 'sofa'));
});

test('cafes receive a service counter and dining tables', () => {
  const cafe = { ...footprint, tags: { amenity: 'cafe', building: 'commercial' } };
  const layout = buildBuildingInteriorLayout(cafe);
  assert.equal(layout.usage, 'cafe');
  assert.ok(layout.furniture.some(item => item.type === 'service-counter'));
  assert.ok(layout.furniture.some(item => item.type === 'dining-table'));
});

test('residential buildings keep residential furniture generation', () => {
  const home = { ...footprint, tags: { building: 'apartments' } };
  const layout = buildBuildingInteriorLayout(home);
  assert.equal(layout.usage, 'residential');
  assert.ok(layout.furniture.some(item => item.type === 'sofa'));
});

test('large residential footprints generate a separate furnished bathroom', () => {
  const largeHome = {
    id: 'large-home-bathroom',
    points: [[0, 0], [16, 0], [16, 14], [0, 14]],
    tags: { building: 'house' }
  };
  const layout = buildBuildingInteriorLayout(largeHome);
  assert.deepEqual(layout.rooms.map(room => room.type), ['living', 'bedroom', 'kitchen', 'bathroom']);
  const scene = createBuildingInteriorScene(fakeThree(), layout);
  const names = scene.children.map(mesh => mesh.name);
  assert.ok(names.includes('BATHROOM_SHOWER_GLASS'));
  assert.ok(names.includes('BATHROOM_SINK_BASIN'));
  assert.ok(names.includes('BATHROOM_TOILET_BASE'));
  assert.ok(names.includes('INTERIOR_PARTITION_HORIZONTAL'));
  assert.ok(names.includes('INTERIOR_PARTITION_VERTICAL'));
});

test('small residential footprints keep a compact plan without forcing a bathroom', () => {
  const layout = buildBuildingInteriorLayout(footprint);
  assert.ok(!layout.rooms.some(room => room.type === 'bathroom'));
});

test('multi-storey mapped buildings receive an interior stair run and landing', () => {
  const tallHome = {
    id: 'tall-home-stairs',
    points: [[0, 0], [16, 0], [16, 14], [0, 14]],
    height: 9,
    tags: { building: 'apartments' }
  };
  const layout = buildBuildingInteriorLayout(tallHome);
  const scene = createBuildingInteriorScene(fakeThree(), layout);
  const names = scene.children.map(mesh => mesh.name);
  assert.equal(layout.buildingHeight, 9);
  assert.ok(names.includes('INTERIOR_STAIR_STEP_0'));
  assert.ok(names.includes('INTERIOR_STAIR_STEP_9'));
  assert.ok(names.includes('INTERIOR_STAIR_LANDING'));
});
