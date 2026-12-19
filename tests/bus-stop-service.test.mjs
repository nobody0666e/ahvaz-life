import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhvazBusStopService, advanceAhvazBusStopService } from '../src/systems/bus-stop-service.js';

function advanceFor(service, seconds) {
  let state;
  let remaining = seconds;
  while (remaining > 0) {
    const step = Math.min(0.25, remaining);
    state = advanceAhvazBusStopService(service, step);
    remaining = Math.max(0, remaining - step);
  }
  return state;
}
test('doors open before alighting and boarding, then close', () => {
  const service = createAhvazBusStopService('stop-1');
  let state = advanceAhvazBusStopService(service, .25);
  assert.equal(state.phase, 'doorsOpening');
  state = advanceAhvazBusStopService(service, .25);
  assert.equal(state.phase, 'doorsOpening');
  state = advanceAhvazBusStopService(service, .25);
  assert.equal(state.phase, 'alighting');
  assert.equal(state.doorAmount, 1);
  assert.equal(state.alightNow, true);
  state = advanceFor(service, .8);
  assert.equal(state.phase, 'boarding');
  assert.equal(state.boardNow, true);
  state = advanceFor(service, 1.2);
  assert.equal(state.phase, 'doorsClosing');
  state = advanceFor(service, .65);
  assert.equal(state.complete, true);
  assert.equal(state.doorAmount, 0);
});
test('negative and non-finite frame deltas do not move the service backwards', () => {
  const service = createAhvazBusStopService();
  const before = advanceAhvazBusStopService(service, -1);
  assert.equal(before.doorAmount, 0);
  const after = advanceAhvazBusStopService(service, Number.NaN);
  assert.equal(after.doorAmount, 0);
});