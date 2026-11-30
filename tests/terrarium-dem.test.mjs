import test from 'node:test';
import assert from 'node:assert/strict';
import { terrariumElevation, lonLatToTerrariumPixel, localAhvazToLonLat } from '../src/world/terrarium-dem.js';

test('decodes Terrarium RGB elevation values in metres', () => {
  assert.equal(terrariumElevation(128, 0, 0), 0);
  assert.equal(terrariumElevation(129, 0, 0), 256);
  assert.equal(terrariumElevation(127, 255, 0), -1);
  assert.equal(terrariumElevation(128, 0, 128), 0.5);
});

test('converts the Ahvaz local map origin to its configured geographic center', () => {
  const center = localAhvazToLonLat(0, 0);
  assert.ok(Math.abs(center.lon - 48.6842) < 1e-10);
  assert.ok(Math.abs(center.lat - 31.31901) < 1e-10);
});

test('converts geographic coordinates into valid Web Mercator tile pixels', () => {
  const point = lonLatToTerrariumPixel(48.6842, 31.31901, 12);
  assert.equal(point.tileX, 2601);
  assert.equal(point.tileY, 1789);
  assert.ok(point.pixelX >= 0 && point.pixelX < 256);
  assert.ok(point.pixelY >= 0 && point.pixelY < 256);
});
