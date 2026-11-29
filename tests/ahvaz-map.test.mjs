import test from 'node:test';
import assert from 'node:assert/strict';
import { AHVAZ_MAP_CENTER, AHVAZ_LANDMARKS, worldToAhvazLngLat } from '../src/world/ahvaz-map-view.js';
import { AHVAZ_OSM_CONFIG, getAhvazOsmBounds } from '../src/world/ahvaz-osm-world.js';

test('Ahvaz map uses a city-centre coordinate', () => {
  assert.equal(AHVAZ_MAP_CENTER.lon, 48.6842);
  assert.equal(AHVAZ_MAP_CENTER.lat, 31.31901);
});

test('world coordinates convert to geographic coordinates around Ahvaz', () => {
  const origin = worldToAhvazLngLat(0, 0);
  assert.deepEqual(origin, [48.6842, 31.31901]);
  const east = worldToAhvazLngLat(100, 0);
  const north = worldToAhvazLngLat(0, 100);
  assert.ok(east[0] > origin[0]);
  assert.equal(east[1], origin[1]);
  assert.ok(north[1] > origin[1]);
});

test('Ahvaz map exposes verified White and Black Bridge reference markers', () => {
  const white = AHVAZ_LANDMARKS.find(item => item.id === 'white-bridge');
  const black = AHVAZ_LANDMARKS.find(item => item.id === 'black-bridge');
  assert.deepEqual([white.lat, white.lon], [31.3196, 48.6818]);
  assert.deepEqual([black.lat, black.lon], [31.3328, 48.6802]);
  assert.equal(AHVAZ_LANDMARKS.length, 2);
});

test('playable Ahvaz OSM region expands beyond the original 580m prototype', () => {
  assert.equal(AHVAZ_OSM_CONFIG.radiusMeters, 1200);
  const bounds = getAhvazOsmBounds();
  assert.ok(bounds.north - bounds.south > 0.02);
  assert.ok(bounds.east - bounds.west > 0.04);
  assert.ok(bounds.west < AHVAZ_MAP_CENTER.lon && bounds.east > AHVAZ_MAP_CENTER.lon);
});
