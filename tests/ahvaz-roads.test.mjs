import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AHVAZ_ROAD_DATA_CONFIG,
  classifyAhvazRoad,
  inferAhvazRoadWidth,
  getAhvazRoadSpeedLimitKmh,
  clipRoadSegmentToWorld,
  splitRoadSegmentToChunks
} from '../src/world/ahvaz-road-data.js';
import { pushRoadQuad } from '../src/world/ahvaz-road-streaming.js';

test('road dataset uses the fixed 20km by 20km AHVAZ LIFE world', () => {
  assert.equal(AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters, 20000);
  assert.equal(AHVAZ_ROAD_DATA_CONFIG.chunkSizeMeters, 1000);
  assert.equal(AHVAZ_ROAD_DATA_CONFIG.center.lat, 31.31901);
});

test('road hierarchy maps motorways, collectors, local roads, and footpaths', () => {
  assert.equal(classifyAhvazRoad('primary'), 'arterial');
  assert.equal(classifyAhvazRoad('secondary'), 'collector');
  assert.equal(classifyAhvazRoad('residential'), 'local');
  assert.equal(classifyAhvazRoad('footway'), 'path');
});

test('road widths prefer mapped width and lane count over fallback estimates', () => {
  assert.equal(inferAhvazRoadWidth({ highway: 'residential', width: '7.5 m' }), 7.5);
  assert.equal(inferAhvazRoadWidth({ highway: 'primary', lanes: '2' }), 6.3);
  assert.equal(inferAhvazRoadWidth({ highway: 'footway' }), 1.5);
});

test('road segment is clipped to the exact 20km square', () => {
  const clipped = clipRoadSegmentToWorld({ x: -15000, z: 0 }, { x: 15000, z: 0 });
  assert.deepEqual(clipped, { a: { x: -10000, z: 0 }, b: { x: 10000, z: 0 } });
  assert.equal(clipRoadSegmentToWorld({ x: 12000, z: 0 }, { x: 15000, z: 0 }), null);
});

test('long road lines are split at 1km chunk boundaries without gaps', () => {
  const pieces = splitRoadSegmentToChunks({ x: -1500, z: 10 }, { x: 1500, z: 10 });
  assert.deepEqual(pieces.map(piece => [piece.chunkX, piece.chunkZ]), [[-2, 0], [-1, 0], [0, 0], [1, 0]]);
  assert.deepEqual(pieces[0].a, { x: -1500, z: 10 });
  assert.deepEqual(pieces[0].b, { x: -1000, z: 10 });
  assert.deepEqual(pieces[3].b, { x: 1500, z: 10 });
});

test('a road crossing the outer world boundary never creates an outside chunk', () => {
  const pieces = splitRoadSegmentToChunks({ x: 9500, z: 9900 }, { x: 10500, z: 10100 });
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].chunkX, 9);
  assert.equal(pieces[0].chunkZ, 9);
  assert.ok(pieces[0].b.x <= 10000 && pieces[0].b.z <= 10000);
});


test('streamed road quads include continuous world-space UV coordinates', () => {
  const vertices = [], uvs = [], indices = [];
  pushRoadQuad(vertices, uvs, indices, { x: 0, z: 0 }, { x: 8, z: 0 }, 2, 0.05);
  assert.equal(vertices.length, 12);
  assert.equal(uvs.length, 8);
  assert.deepEqual(indices, [0, 1, 2, 0, 2, 3]);
  assert.deepEqual(uvs, [0, 0, 0, 4 / 72, 8 / 72, 4 / 72, 8 / 72, 0]);
});

test('degenerate streamed road quads do not append geometry or UVs', () => {
  const vertices = [], uvs = [], indices = [];
  pushRoadQuad(vertices, uvs, indices, { x: 1, z: 1 }, { x: 1.01, z: 1 }, 2, 0.05);
  assert.deepEqual(vertices, []);
  assert.deepEqual(uvs, []);
  assert.deepEqual(indices, []);
});


test('mapped OSM maxspeed tags override sensible street-class defaults', () => {
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'residential' }), 30);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'primary' }), 60);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'living_street' }), 10);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'residential', maxspeed: '50' }), 50);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'primary', maxspeed: '25 mph' }), 40.2);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'service', maxspeed: 'signals' }), 20);
  assert.equal(getAhvazRoadSpeedLimitKmh({ highway: 'residential', maxspeed: '250' }), 30);
});
