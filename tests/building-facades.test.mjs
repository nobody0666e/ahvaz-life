import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFacadeWindowTransforms, buildFacadeDoorTransforms, buildRoofParapetTransforms, buildFacadeWindowFrameTransforms, buildShopAwningTransforms, buildShopStorefrontTransforms, buildShopSignTransforms, getFacadeMaterialTint } from '../src/world/building-facades.js';
import { buildBuildingInteriorLayout, getInteriorEntranceWallSegments, createBuildingInteriorScene } from '../src/world/building-interiors.js';

const house = { id: 'h1', height: 6.4, points: [[0,0],[12,0],[12,9],[0,9]] };

test('facade windows are generated on valid building edges and inside the height', () => {
  const windows = buildFacadeWindowTransforms([house]);
  assert.ok(windows.length > 0);
  assert.ok(windows.every(window => Number.isFinite(window.x) && Number.isFinite(window.z) && window.y > 0 && window.y < house.height));
});

test('facade window generation is deterministic and bounded', () => {
  const first = buildFacadeWindowTransforms([house], { maxTotal: 5 });
  const second = buildFacadeWindowTransforms([house], { maxTotal: 5 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 5);
});

test('invalid and tiny footprints do not create facade windows', () => {
  assert.deepEqual(buildFacadeWindowTransforms([{ height: 5, points: [[0,0],[1,0],[1,1]] }]), []);
  assert.deepEqual(buildFacadeWindowTransforms([{ height: 1.5, points: [[0,0],[8,0],[8,8],[0,8]] }]), []);
});

test('window transforms respect custom per-building limits', () => {
  const windows = buildFacadeWindowTransforms([{ ...house, height: 40 }], { maxPerBuilding: 3 });
  assert.ok(windows.length <= 3);
});


test('each valid mapped building receives one stable ground-floor entrance', () => {
  const doors = buildFacadeDoorTransforms([house]);
  assert.equal(doors.length, 1);
  assert.ok(Number.isFinite(doors[0].x) && Number.isFinite(doors[0].z));
  assert.ok(doors[0].height > 0 && doors[0].height <= 2.15);
  assert.ok(Math.abs(doors[0].y - doors[0].height / 2) < 1e-9);
  assert.ok(Number.isFinite(doors[0].yaw));
});

test('entrance generation skips invalid, short-edge and low buildings', () => {
  assert.deepEqual(buildFacadeDoorTransforms([{ height: 2, points: house.points }]), []);
  assert.deepEqual(buildFacadeDoorTransforms([{ height: 5, points: [[0,0],[1,0],[1,1],[0,1]] }]), []);
  assert.deepEqual(buildFacadeDoorTransforms([{ height: 5, points: [[0,0],[8,0],[8,8]] }]), []);
});

test('entrance generation is deterministic and respects the total limit', () => {
  const buildings = Array.from({ length: 8 }, (_, index) => ({
    ...house,
    id: 'house-' + index,
    points: house.points.map(([x,z]) => [x + index * 20,z])
  }));
  const first = buildFacadeDoorTransforms(buildings, { maxTotal: 3 });
  const second = buildFacadeDoorTransforms(buildings, { maxTotal: 3 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 3);
});


test('procedural interior layouts create connected rooms and usable furniture anchors', () => {
  const layout = buildBuildingInteriorLayout(house);
  assert.ok(layout);
  assert.equal(layout.buildingId, 'h1');
  assert.equal(layout.estimated, true);
  assert.ok(layout.rooms.some(room => room.type === 'living'));
  assert.ok(layout.rooms.some(room => room.type === 'bedroom'));
  assert.ok(layout.rooms.some(room => room.type === 'kitchen'));
  assert.ok(layout.furniture.length >= 3);
  assert.ok(layout.rooms.every(room => room.width > 0 && room.depth > 0));
});

test('interior generation rejects malformed and impractically large footprints', () => {
  assert.equal(buildBuildingInteriorLayout({ points: [[0,0],[1,0],[1,1]] }), null);
  assert.equal(buildBuildingInteriorLayout({ points: [[0,0],[80,0],[80,60],[0,60]] }), null);
});

test('interior entrance has a real opening with two jambs and a lintel', () => {
  const layout = buildBuildingInteriorLayout(house);
  const segments = getInteriorEntranceWallSegments(layout);
  assert.equal(segments.length, 3);
  const [left, right, lintel] = segments;
  const openingLeft = layout.entrance.x - layout.entrance.width / 2;
  const openingRight = layout.entrance.x + layout.entrance.width / 2;
  assert.ok(left.x + left.width / 2 <= openingLeft + 1e-9);
  assert.ok(right.x - right.width / 2 >= openingRight - 1e-9);
  assert.ok(lintel.height < layout.walls.height);
  assert.ok(Math.abs(lintel.x - layout.entrance.x) < 1e-9);
  assert.equal(left.z, layout.bounds.minZ);
  assert.equal(right.z, layout.bounds.minZ);
});

test('entrance opening stays within narrow building footprints', () => {
  const layout = buildBuildingInteriorLayout({
    id: 'narrow', points: [[0,0],[4.5,0],[4.5,7],[0,7]]
  });
  const segments = getInteriorEntranceWallSegments(layout);
  assert.equal(segments.length, 3);
  const occupiedWidth = segments.filter(segment => segment.name !== 'INTERIOR_WALL_NORTH_LINTEL')
    .reduce((sum, segment) => sum + segment.width, 0);
  assert.ok(occupiedWidth < layout.bounds.width);
});


test('facade entrance is placed on the north footprint edge used by the interior doorway', () => {
  const offsetBuilding = {
    id: 'north-door',
    height: 7,
    points: [[0,0],[4,0],[4,12],[0,12]]
  };
  const door = buildFacadeDoorTransforms([offsetBuilding])[0];
  const layout = buildBuildingInteriorLayout(offsetBuilding, { entrance: door });
  assert.ok(door);
  assert.ok(Math.abs(door.z) < 0.1);
  assert.ok(Math.abs(layout.entrance.x - door.x) < 1e-9);
  assert.equal(layout.entrance.z, layout.bounds.minZ);
});

test('interior doorway position is clamped inside narrow building bounds', () => {
  const narrow = { id: 'narrow-door', points: [[0,0],[4.5,0],[4.5,7],[0,7]] };
  const layout = buildBuildingInteriorLayout(narrow, { entrance: { x: 1000, z: 0 } });
  assert.ok(layout.entrance.x <= layout.bounds.maxX - layout.entrance.width / 2);
  assert.ok(layout.entrance.x >= layout.bounds.minX + layout.entrance.width / 2);
});


test('generated interior scenes include a warm ceiling fixture and point light', () => {
  class Group {
    constructor() { this.children = []; this.position = { set() {} }; this.userData = {}; }
    add(child) { this.children.push(child); }
  }
  class Mesh {
    constructor(geometry, material) {
      this.geometry = geometry; this.material = material;
      this.position = { set() {} };
    }
  }
  class PointLight {
    constructor(color, intensity, distance, decay) {
      Object.assign(this, { color, intensity, distance, decay });
      this.position = { set: (x, y, z) => Object.assign(this.position, { x, y, z }) };
    }
  }
  const THREE = {
    Group,
    Mesh,
    PointLight,
    BoxGeometry: class { constructor(...dimensions) { this.dimensions = dimensions; } },
    MeshStandardMaterial: class { constructor(options) { this.options = options; } }
  };
  const layout = buildBuildingInteriorLayout(house);
  const scene = createBuildingInteriorScene(THREE, layout);
  assert.ok(scene.children.some(child => child.name === 'INTERIOR_CEILING_LAMP'));
  const light = scene.children.find(child => child.name === 'INTERIOR_WARM_POINT_LIGHT');
  assert.ok(light);
  assert.equal(light.intensity, 3.2);
  assert.equal(light.position.y, layout.walls.height - 0.28);
});


test('flat-roof parapets follow footprint edges and terrain elevation', () => {
  const transforms = buildRoofParapetTransforms([{
    id: 'flat-roof', height: 8, points: [[0,0],[12,0],[12,9],[0,9]]
  }], { heightAt: () => 4 });
  assert.equal(transforms.length, 4);
  assert.ok(transforms.every(item => item.y > 8 && item.height > 0 && item.thickness > 0));
  assert.ok(transforms.every(item => Number.isFinite(item.yaw) && Number.isFinite(item.length)));
});

test('roof parapets skip explicitly pitched roofs and malformed footprints', () => {
  assert.deepEqual(buildRoofParapetTransforms([
    { height: 8, tags: { 'roof:shape': 'gabled' }, points: house.points },
    { height: 8, points: [[0,0],[1,0],[1,1]] }
  ]), []);
});


test('window frames generate four thin trim pieces for every facade window', () => {
  const windows = buildFacadeWindowTransforms([house], { maxTotal: 12 });
  const frames = buildFacadeWindowFrameTransforms([house], { maxTotal: 12 });
  assert.equal(frames.length, windows.length * 4);
  assert.ok(frames.every(frame => frame.width > 0 && frame.height > 0 && frame.depth > 0));
  assert.ok(frames.every(frame => Number.isFinite(frame.x) && Number.isFinite(frame.y) && Number.isFinite(frame.z)));
});

test('shop awnings are restricted to mapped commercial buildings', () => {
  const shop = { ...house, id: 'shop-1', height: 5, tags: { shop: 'bakery' } };
  const home = { ...house, id: 'home-1', tags: { building: 'house' } };
  const awnings = buildShopAwningTransforms([shop, home]);
  assert.equal(awnings.length, 1);
  assert.equal(awnings[0].id, 'shop-1');
  assert.ok(awnings[0].width > 0 && awnings[0].depth > 0);
  assert.ok(awnings[0].y < shop.height);
});

test('commercial awning generation respects limits and ignores malformed shops', () => {
  const shops = Array.from({ length: 5 }, (_, i) => ({
    ...house, id: 'shop-' + i, tags: { building: 'retail' }
  }));
  assert.equal(buildShopAwningTransforms(shops, { maxTotal: 2 }).length, 2);
  assert.deepEqual(buildShopAwningTransforms([
    { height: 5, tags: { shop: 'yes' }, points: [[0,0],[1,0],[1,1]] }
  ]), []);
});


test('commercial awnings require a mapped shop or food venue, not a generic office', () => {
  const office = { ...house, id: 'office', tags: { building: 'commercial' } };
  const shop = { ...house, id: 'shop', tags: { building: 'yes', shop: 'supermarket' } };
  const restaurant = { ...house, id: 'restaurant', tags: { building: 'yes', amenity: 'restaurant' } };
  const awnings = buildShopAwningTransforms([office, shop, restaurant]);
  assert.deepEqual(awnings.map(item => item.id), ['shop', 'restaurant']);
});

test('storefront glazing is generated only for mapped shops and food venues', () => {
  const shop = { ...house, id: 'shop-front', tags: { shop: 'greengrocer' } };
  const restaurant = { ...house, id: 'restaurant-front', tags: { amenity: 'restaurant' } };
  const office = { ...house, id: 'office-front', tags: { building: 'commercial' } };
  const canopy = { ...house, id: 'fuel-canopy', tags: { amenity: 'fuel', building: 'roof' } };
  const fronts = buildShopStorefrontTransforms([shop, restaurant, office, canopy]);
  assert.deepEqual(fronts.map(item => item.id), ['shop-front', 'restaurant-front']);
  assert.ok(fronts.every(item => item.width > 0 && item.height > 0 && item.depth > 0));
  assert.ok(fronts.every(item => Number.isFinite(item.yaw)));
});

test('shop signs preserve mapped Persian names and skip unnamed commercial offices', () => {
  const shop = { ...house, id: 'named-shop', tags: { shop: 'supermarket', name: 'پرهام مارکت' } };
  const bank = { ...house, id: 'named-bank', tags: { amenity: 'bank', name: 'بانک ملی' } };
  const office = { ...house, id: 'unnamed-office', tags: { building: 'commercial' } };
  const fuelCanopy = { ...house, id: 'fuel-canopy', tags: { amenity: 'fuel', building: 'roof', name: 'جایگاه سوخت' } };
  const signs = buildShopSignTransforms([shop, bank, office, fuelCanopy]);
  assert.deepEqual(signs.map(item => item.label), ['پرهام مارکت', 'بانک ملی']);
  assert.ok(signs.every(item => item.width > 0 && item.height > 0 && item.shopType));
});

test('storefront and sign transforms reject malformed footprints and respect total limits', () => {
  const invalid = { height: 5, tags: { shop: 'yes' }, points: [[0,0],[1,0],[1,1]] };
  const small = { height: 5, tags: { shop: 'yes' }, points: [[0,0],[2,0],[2,2],[0,2]] };
  assert.deepEqual(buildShopStorefrontTransforms([invalid, small]), []);
  assert.deepEqual(buildShopSignTransforms([invalid, small]), []);
  const shops = Array.from({ length: 4 }, (_, index) => ({
    ...house, id: 'shop-' + index, tags: { shop: 'yes', name: 'Shop ' + index }
  }));
  assert.equal(buildShopStorefrontTransforms(shops, { maxTotal: 2 }).length, 2);
  assert.equal(buildShopSignTransforms(shops, { maxTotal: 1 }).length, 1);
});

test('facade material palettes distinguish residential, industrial and religious buildings', () => {
  const houseTint = getFacadeMaterialTint({ tags: { building: 'house' } });
  const industrialTint = getFacadeMaterialTint({ tags: { building: 'industrial' } });
  const mosqueTint = getFacadeMaterialTint({ tags: { building: 'mosque' } });
  assert.ok(houseTint.r > industrialTint.r);
  assert.ok(houseTint.g > industrialTint.g);
  assert.ok(mosqueTint.r > 0 && mosqueTint.g > 0 && mosqueTint.b > 0);
  assert.deepEqual(getFacadeMaterialTint({ tags: { building: 'house' } }), houseTint);
});
