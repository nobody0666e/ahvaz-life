import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advanceAhvazBusDoor } from '../src/systems/bus-doors.js';

test('bus doors open and close smoothly over the configured duration', () => {
  assert.equal(advanceAhvazBusDoor(0, true, 0.325), 0.5);
  assert.equal(advanceAhvazBusDoor(0.5, true, 0.325), 1);
  assert.equal(advanceAhvazBusDoor(1, false, 0.325), 0.5);
  assert.equal(advanceAhvazBusDoor(0.5, false, 0.325), 0);
});

test('bus door animation clamps invalid state, target and elapsed time', () => {
  assert.equal(advanceAhvazBusDoor(-4, true, 0), 0);
  assert.equal(advanceAhvazBusDoor(4, false, 0), 1);
  assert.equal(advanceAhvazBusDoor(0.2, true, -2), 0.2);
  assert.equal(advanceAhvazBusDoor(0.2, true, Number.NaN), 0.2);
  assert.equal(advanceAhvazBusDoor(0.2, true, 8), 1);
  assert.equal(advanceAhvazBusDoor(0.2, true, 1, { durationSeconds: 0 }), 1);
});

test('player and autonomous buses animate split passenger doors at mapped stops', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("import { advanceAhvazBusDoor } from \"./src/systems/bus-doors.js\""));
  assert.ok(html.includes("name:'AHVAZ_BUS_DOOR_FRONT'"));
  assert.ok(html.includes("name:'AHVAZ_BUS_DOOR_REAR'"));
  assert.ok(html.includes('function setAhvazBusDoorAmount(root,amount)'));
  assert.ok(html.includes('advanceAhvazBusDoor(bus.doorAmount,sample.stopped,step)'));
  assert.ok(html.includes('advanceAhvazBusDoor(playerBusDoorAmount,sample.stopped,dt)'));
  assert.ok(html.includes('playerBusDoorAmount=1;setAhvazBusDoorAmount(busVisual,1)'));
});
