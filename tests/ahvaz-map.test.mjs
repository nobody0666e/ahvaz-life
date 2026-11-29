import test from 'node:test';
import assert from 'node:assert/strict';
import { AHVAZ_MAP_CENTER, AHVAZ_LANDMARKS, worldToAhvazLngLat } from '../src/world/ahvaz-map-view.js';
import { AHVAZ_OSM_CONFIG, getAhvazOsmBounds, getAhvazWorldBounds, getAhvazChunkBounds, getAhvazChunkKey } from '../src/world/ahvaz-osm-world.js';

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

test('AHVAZ LIFE world boundary is exactly 20 by 20 kilometres', () => {
  assert.equal(AHVAZ_OSM_CONFIG.worldSizeMeters, 20000);
  const bounds = getAhvazWorldBounds();
  const northSouthMeters = (bounds.north - bounds.south) * 111320;
  const eastWestMeters = (bounds.east - bounds.west) * 111320 * Math.cos(AHVAZ_MAP_CENTER.lat * Math.PI / 180);
  assert.ok(Math.abs(northSouthMeters - 20000) < 1);
  assert.ok(Math.abs(eastWestMeters - 20000) < 1);
});

test('20km world is addressable as real OSM request chunks', () => {
  assert.equal(AHVAZ_OSM_CONFIG.chunkSizeMeters, 1000);
  const southwest = getAhvazChunkBounds(-10, -10);
  const northeast = getAhvazChunkBounds(9, 9);
  assert.ok(southwest.south < AHVAZ_MAP_CENTER.lat && southwest.west < AHVAZ_MAP_CENTER.lon);
  assert.ok(northeast.north > AHVAZ_MAP_CENTER.lat && northeast.east > AHVAZ_MAP_CENTER.lon);
  assert.equal(getAhvazChunkBounds(10, 0), null);
  assert.equal(getAhvazChunkKey(-3, 7), '-3:7');
});

test('current OSM request remains a bounded local load, not a 400km2 one-shot query', () => {
  assert.equal(AHVAZ_OSM_CONFIG.radiusMeters, 1200);
  const bounds = getAhvazOsmBounds();
  assert.ok(bounds.north - bounds.south > 0.02);
  assert.ok(bounds.east - bounds.west > 0.02);
  assert.ok(bounds.west < AHVAZ_MAP_CENTER.lon && bounds.east > AHVAZ_MAP_CENTER.lon);
});
