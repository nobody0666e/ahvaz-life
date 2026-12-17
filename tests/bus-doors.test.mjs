import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advanceAhvazBusDoor, getAhvazBusDoorPanelOffset } from '../src/systems/bus-doors.js';

test('bus doors open and close smoothly over the configured duration', () => {
  assert.equal(advanceAhvazBusDoor(0, true, 0.325), 0.5);
  assert.equal(advanceAhvazBusDoor(0.5, true, 0.325), 1);
  assert.equal(advanceAhvazBusDoor(1, false, 0.325), 0.5);
  assert.equal(advanceAhvazBusDoor(0.5, false, 0.325), 0);
});

test('door motion clamps invalid state and elapsed time', () => {
  assert.equal(advanceAhvazBusDoor(-4, true, 0), 0);
  assert.equal(advanceAhvazBusDoor(4, false, 0), 1);
  assert.equal(advanceAhvazBusDoor(0.2, true, -2), 0.2);
  assert.equal(advanceAhvazBusDoor(0.2, true, Number.NaN), 0.2);
  assert.equal(advanceAhvazBusDoor(0.2, true, 8), 1);
});

test('split door panels slide apart and return to their closed positions', () => {
  assert.equal(getAhvazBusDoorPanelOffset(1, 0), 0);
  assert.equal(getAhvazBusDoorPanelOffset(1, 1), 0.48);
  assert.equal(getAhvazBusDoorPanelOffset(-1, 1), -0.48);
  assert.equal(getAhvazBusDoorPanelOffset(1, 0.5), 0.24);
});

test('player and autonomous bus models animate passenger doors at stops', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('advanceAhvazBusDoor'));
  assert.ok(html.includes('AHVAZ_BUS_DOOR_FRONT'));
  assert.ok(html.includes('AHVAZ_BUS_DOOR_REAR'));
  assert.ok(html.includes('setAhvazBusDoorAmount'));
  assert.ok(html.includes('bus.doorAmount=advanceAhvazBusDoor'));
  assert.ok(html.includes('playerBusDoorAmount=advanceAhvazBusDoor'));
});
