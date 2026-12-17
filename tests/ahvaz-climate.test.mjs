import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { getAhvazSolarState, AHVAZ_LATITUDE_DEG } from '../src/systems/ahvaz-climate.js';

test('Ahvaz summer noon has a higher sun than winter noon', () => {
  const summer = getAhvazSolarState({ hour: 12, dayOfYear: 172 });
  const winter = getAhvazSolarState({ hour: 12, dayOfYear: 355 });
  assert.ok(summer.solarAltitudeDeg > 75);
  assert.ok(summer.solarAltitudeDeg > winter.solarAltitudeDeg);
  assert.equal(summer.daylight, 1);
  assert.equal(summer.sunPosition.y > 0, true);
});

test('night has no direct sun and uses the night sky palette', () => {
  const night = getAhvazSolarState({ hour: 0, minute: 30, dayOfYear: 172 });
  assert.ok(night.solarAltitudeDeg < -20);
  assert.equal(night.sunIntensity, 0.08);
  assert.equal(night.skyColor, 0x17263b);
  assert.ok(night.fogFarScale > 1);
});

test('low sun produces a warmer golden-hour palette than high noon', () => {
  const dawn = getAhvazSolarState({ hour: 6, dayOfYear: 172 });
  const noon = getAhvazSolarState({ hour: 12, dayOfYear: 172 });
  assert.ok(dawn.goldenHour > 0);
  assert.ok(dawn.sunColor !== noon.sunColor);
  assert.ok(dawn.hemisphereIntensity < noon.hemisphereIntensity);
});

test('solar output is deterministic and contains finite scene values', () => {
  const input = { hour: 17, minute: 42, dayOfYear: 240 };
  const first = getAhvazSolarState(input);
  const second = getAhvazSolarState(input);
  assert.deepEqual(first, second);
  assert.ok(Number.isFinite(first.sunPosition.x));
  assert.ok(Number.isFinite(first.sunPosition.y));
  assert.ok(Number.isFinite(first.sunPosition.z));
  assert.ok(first.solarAzimuthDeg >= 0 && first.solarAzimuthDeg < 360);
  assert.equal(AHVAZ_LATITUDE_DEG, 31.32);
});

test('clock and calendar inputs are normalized safely', () => {
  const normalized = getAhvazSolarState({ hour: 25, minute: 90, dayOfYear: 366 });
  const equivalent = getAhvazSolarState({ hour: 2, minute: 30, dayOfYear: 1 });
  assert.equal(normalized.hour, 2);
  assert.equal(normalized.minute, 30);
  assert.equal(normalized.dayOfYear, 1);
  assert.equal(normalized.solarAltitudeDeg, equivalent.solarAltitudeDeg);
});

test('live renderer follows the saved game clock and season', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('const dayOfYear=((state.cityDay-1)%365)+1;'));
  assert.ok(html.includes('getAhvazSolarState({hour:state.hour,minute:state.minute,dayOfYear})'));
  assert.ok(html.includes('getAhvazHeatState({hour:state.hour,minute:state.minute,dayOfYear})'));
  assert.ok(html.includes('sun.position.set(climate.sunPosition.x,climate.sunPosition.y,climate.sunPosition.z)'));
  assert.ok(html.includes('hemisphere.intensity=climate.hemisphereIntensity'));
  assert.ok(html.includes('updateAhvazClimate();update()'));
  assert.ok(!html.includes('let night=state.hour<6||state.hour>=19;sun.intensity=night?.22:2.4'));
});
