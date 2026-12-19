import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhvazBusStopService, advanceAhvazBusStopService } from '../src/systems/bus-stop-service.js';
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
  state = advanceAhvazBusStopService(service, .8);
  assert.equal(state.phase, 'boarding');
  assert.equal(state.boardNow, true);
  state = advanceAhvazBusStopService(service, 1.2);
  assert.equal(state.phase, 'doorsClosing');
  state = advanceAhvazBusStopService(service, .65);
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