import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFacadeWindowTransforms, buildFacadeDoorTransforms, buildRoofParapetTransforms, buildFacadeBalconyTransforms, buildFacadeACTransforms, buildCommercialFrontTransforms, buildCommercialSignTransforms, buildCommercialFrameTransforms, buildCommercialEntryTransforms } from '../src/world/building-facades.js';
import { buildBuildingInteriorLayout } from '../src/world/building-interiors.js';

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


test('flat-roof parapets follow mapped footprint edges and sampled ground height', () => {
  const parapets = buildRoofParapetTransforms([{ ...house, tags: { 'roof:shape': 'flat' } }], {
    heightAt: () => 1.75
  });
  assert.equal(parapets.length, 4);
  assert.ok(parapets.every(item => Math.abs(item.y - (house.height + 1.75 + 0.31)) < 1e-9));
  assert.ok(parapets.every(item => item.length >= 9 && item.height > 0 && item.thickness > 0));
  assert.ok(parapets.every(item => Number.isFinite(item.yaw)));
});

test('parapets skip explicitly pitched roofs and malformed footprints', () => {
  assert.deepEqual(buildRoofParapetTransforms([{ ...house, tags: { 'roof:shape': 'gabled' } }]), []);
  assert.deepEqual(buildRoofParapetTransforms([{ height: 6, points: [[0,0],[1,0],[1,1]] }]), []);
});

test('parapet generation is deterministic and bounded per building and chunk', () => {
  const buildings = Array.from({ length: 10 }, (_, index) => ({
    ...house,
    id: 'roof-' + index,
    points: house.points.map(([x,z]) => [x + index * 20,z])
  }));
  const first = buildRoofParapetTransforms(buildings, { maxTotal: 7, maxPerBuilding: 2 });
  const second = buildRoofParapetTransforms(buildings, { maxTotal: 7, maxPerBuilding: 2 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 7);
  assert.ok(first.every(item => item.length > 0));
});


test('residential balconies align to mapped footprint edges and stay bounded', () => {
  const apartment = { ...house, tags: { building: 'apartments' } };
  const balconies = buildFacadeBalconyTransforms([apartment]);
  assert.ok(balconies.length > 0);
  assert.ok(balconies.every(item => Number.isFinite(item.x) && Number.isFinite(item.z) && item.width > 0));
  assert.ok(balconies.every(item => item.depth > 0 && item.railHeight > 0 && Number.isFinite(item.yaw)));
  assert.deepEqual(buildFacadeBalconyTransforms([{ ...apartment, tags: { building: 'warehouse' } }]), []);
});

test('facade AC details are deterministic and respect total limits', () => {
  const apartments = Array.from({ length: 8 }, (_, index) => ({
    ...house, id: 'ac-' + index, tags: { building: 'apartments' },
    points: house.points.map(([x,z]) => [x + index * 20,z])
  }));
  const first = buildFacadeACTransforms(apartments, { maxTotal: 9 });
  const second = buildFacadeACTransforms(apartments, { maxTotal: 9 });
  assert.deepEqual(first, second);
  assert.ok(first.length <= 9);
  assert.ok(first.every(item => item.width > 0 && item.height > 0 && item.depth > 0));
});


test('commercial storefronts are generated only for mapped shop and public-service tags', () => {
  const candidates = [
    { ...house, id: 'shop', tags: { shop: 'convenience' } },
    { ...house, id: 'cafe', tags: { amenity: 'cafe' }, points: house.points.map(([x,z]) => [x + 20,z]) },
    { ...house, id: 'home', tags: { building: 'residential' }, points: house.points.map(([x,z]) => [x + 40,z]) }
  ];
  const fronts = buildCommercialFrontTransforms(candidates);
  assert.equal(fronts.length, 2);
  assert.ok(fronts.every(item => item.width >= 2.2 && item.height > 0 && item.depth > 0));
  assert.ok(fronts.every(item => item.awningWidth > item.width && item.awningDepth > 0));
  assert.ok(fronts.every(item => Number.isFinite(item.yaw) && Number.isFinite(item.awningYaw)));
});

test('commercial storefront generation is deterministic and bounded', () => {
  const shops = Array.from({ length: 12 }, (_, index) => ({
    ...house, id: 'store-' + index, tags: { shop: 'supermarket' },
    points: house.points.map(([x,z]) => [x + index * 20,z])
  }));
  const first = buildCommercialFrontTransforms(shops, { maxTotal: 4 });
  const second = buildCommercialFrontTransforms(shops, { maxTotal: 4 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 4);
});


test('commercial sign panels align above mapped storefront awnings and stay bounded', () => {
  const shops = [
    { ...house, id: 'market', tags: { shop: 'convenience' } },
    { ...house, id: 'home', tags: { building: 'residential' }, points: house.points.map(([x,z]) => [x + 20,z]) }
  ];
  const signs = buildCommercialSignTransforms(shops);
  const fronts = buildCommercialFrontTransforms(shops);
  assert.equal(signs.length, 1);
  assert.equal(signs[0].id, 'market');
  assert.ok(signs[0].y > fronts[0].awningY);
  assert.ok(signs[0].width > 0 && signs[0].height > 0 && signs[0].depth > 0);
  assert.deepEqual(buildCommercialSignTransforms(shops, { maxTotal: 0 }), []);
});


test('commercial storefront frame bars divide mapped glazing and remain bounded', () => {
  const shops = [
    { ...house, id: 'framed-market', tags: { shop: 'convenience' } },
    { ...house, id: 'not-a-shop', tags: { building: 'residential' }, points: house.points.map(([x,z]) => [x + 20,z]) }
  ];
  const frames = buildCommercialFrameTransforms(shops);
  assert.equal(frames.length, 5);
  assert.equal(new Set(frames.map(item => item.id)).size, 1);
  assert.ok(frames.every(item => item.width > 0 && item.height > 0 && item.depth > 0));
  assert.equal(buildCommercialFrameTransforms(shops, { maxTotal: 2 }).length, 2);
  assert.deepEqual(buildCommercialFrameTransforms(shops, { maxTotal: 0 }), []);
});


test('commercial entries include glazed door, metal frame and pull handle', () => {
  const shops = [
    { ...house, id: 'entry-market', tags: { shop: 'convenience' } },
    { ...house, id: 'entry-home', tags: { building: 'residential' }, points: house.points.map(([x,z]) => [x + 20,z]) }
  ];
  const entries = buildCommercialEntryTransforms(shops);
  assert.equal(entries.length, 6);
  assert.ok(entries.every(item => item.id === 'entry-market'));
  assert.equal(entries.filter(item => item.kind === 'glass').length, 1);
  assert.equal(entries.filter(item => item.kind === 'frame').length, 4);
  assert.equal(entries.filter(item => item.kind === 'handle').length, 1);
  assert.ok(entries.every(item => item.width > 0 && item.height > 0 && item.depth > 0));
  const front = buildCommercialFrontTransforms(shops)[0];
  const glass = entries.find(item => item.kind === 'glass');
  assert.ok(glass.y > 0 && glass.y < front.height + 1);
  assert.equal(glass.yaw, front.yaw);
});

test('commercial entry details are deterministic and respect total limits', () => {
  const shops = Array.from({ length: 8 }, (_, index) => ({
    ...house, id: 'entry-' + index, tags: { shop: 'supermarket' },
    points: house.points.map(([x,z]) => [x + index * 20,z])
  }));
  assert.deepEqual(buildCommercialEntryTransforms(shops), buildCommercialEntryTransforms(shops));
  assert.equal(buildCommercialEntryTransforms(shops, { maxTotal: 7 }).length, 7);
  assert.deepEqual(buildCommercialEntryTransforms(shops, { maxTotal: 0 }), []);
  assert.deepEqual(buildCommercialEntryTransforms([{ ...house, tags: { building: 'residential' } }]), []);
});
