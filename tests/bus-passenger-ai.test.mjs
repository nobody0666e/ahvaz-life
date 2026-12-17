import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BUS_PASSENGER_CAPACITY, getBusPassengerCapacity, getAvailableBusBoardingCapacity, planPassengerBoarding, planPassengerAlighting } from '../src/systems/bus-passenger-ai.js';

const citizen = (id, x, z, visible = true) => ({
  id, onBus: false, p: { visible, position: { x, z } }
});

test('bus capacity uses a safe default and accepts a positive configured value', () => {
  assert.equal(getBusPassengerCapacity(null), DEFAULT_BUS_PASSENGER_CAPACITY);
  assert.equal(getBusPassengerCapacity({ userData: { passengerCapacity: 24.8 } }), 24);
  assert.equal(getBusPassengerCapacity({ userData: { passengerCapacity: -1 } }), DEFAULT_BUS_PASSENGER_CAPACITY);
});

test('boarding selects nearest visible pedestrians and respects capacity and radius', () => {
  const near = citizen('near', 1, 0);
  const far = citizen('far', 6, 0);
  const hidden = citizen('hidden', 0.5, 0, false);
  const alreadyOnboard = citizen('onboard', 0.2, 0);
  alreadyOnboard.onBus = true;
  const boarded = planPassengerBoarding([far, hidden, alreadyOnboard, near], { x: 0, z: 0 }, [], 1, 7);
  assert.deepEqual(boarded, [near]);
});

test('boarding rejects invalid positions and fills only remaining seats', () => {
  const people = [citizen('a', 1, 0), citizen('b', 2, 0), citizen('c', 3, 0)];
  assert.deepEqual(planPassengerBoarding(people, { x: NaN, z: 0 }), []);
  assert.deepEqual(planPassengerBoarding(people, { x: 0, z: 0 }, [{ citizen: {} }], 2, 7), [people[0]]);
});

test('alighting separates passengers whose destination matches the current stop', () => {
  const first = { citizen: citizen('a', 0, 0), destinationStopId: 'stop-a' };
  const second = { citizen: citizen('b', 0, 0), destinationStopId: 'stop-b' };
  const result = planPassengerAlighting([first, second], 'stop-a');
  assert.deepEqual(result.alighting, [first]);
  assert.deepEqual(result.remaining, [second]);
});


test('boarding never duplicates a passenger already recorded on the bus', () => {
  const onboard = citizen('onboard', 0.2, 0);
  const waiting = citizen('waiting', 0.4, 0);
  const boarded = planPassengerBoarding(
    [onboard, waiting, waiting],
    { x: 0, z: 0 },
    [{ citizen: onboard, destinationStopId: 'stop-b' }],
    3,
    7
  );
  assert.deepEqual(boarded, [waiting]);
});

test('boarding clamps invalid limits and keeps stable order for equal distances', () => {
  const first = citizen('first', 1, 0);
  const second = citizen('second', -1, 0);
  assert.deepEqual(planPassengerBoarding([first, second], { x: 0, z: 0 }, [], 2, NaN), [first, second]);
  assert.deepEqual(planPassengerBoarding([first, second], { x: 0, z: 0 }, [], -4, 7), []);
});

test('configured bus capacity is capped to avoid unbounded passenger state', () => {
  assert.equal(getBusPassengerCapacity({ userData: { passengerCapacity: 10000 } }), 100);
});


test('bus stop queue positions are deterministic and remain close to the stop', async () => {
  const { getBusStopQueuePosition } = await import('../src/systems/bus-passenger-ai.js');
  const stop = { id: 'stop-a', x: 10, z: 20 };
  const first = getBusStopQueuePosition(stop, 0);
  const second = getBusStopQueuePosition(stop, 1);
  assert.deepEqual(first, getBusStopQueuePosition(stop, 0));
  assert.notDeepEqual(first, second);
  assert.ok(Math.hypot(first.x - stop.x, first.z - stop.z) <= 7);
  assert.equal(getBusStopQueuePosition({ x: NaN, z: 0 }, 0), null);
});

test('queue slots support rotated stops and expand into a second row', async () => {
  const { getBusStopQueuePosition } = await import('../src/systems/bus-passenger-ai.js');
  const stop = { x: 0, z: 0, yaw: Math.PI / 2 };
  const first = getBusStopQueuePosition(stop, 0);
  const fourth = getBusStopQueuePosition(stop, 3);
  assert.ok(Number.isFinite(first.x) && Number.isFinite(first.z));
  assert.ok(Math.hypot(fourth.x - first.x, fourth.z - first.z) > 0.5);
});


test('only citizens waiting at the arriving bus stop enter its boarding pool', async () => {
  const { getWaitingPassengersAtStop } = await import('../src/systems/bus-passenger-ai.js');
  const first = citizen('first', 1, 0);
  const second = citizen('second', 2, 0);
  const aboard = citizen('aboard', 3, 0);
  first.transitState = 'waiting';
  first.transitStopId = 'stop-a';
  second.transitState = 'waiting';
  second.transitStopId = 'stop-b';
  aboard.transitState = 'onboard';
  aboard.transitStopId = 'stop-a';
  aboard.onBus = true;
  assert.deepEqual(getWaitingPassengersAtStop([first, second, aboard], 'stop-a'), [first]);
  assert.deepEqual(getWaitingPassengersAtStop([first, second], 'missing-stop'), []);
});


test('passenger transition interpolation eases between queue and bus door', async () => {
  const { interpolatePassengerPosition } = await import('../src/systems/bus-passenger-ai.js');
  assert.deepEqual(interpolatePassengerPosition({ x: 0, y: 0, z: 0 }, { x: 10, y: 2, z: 4 }, 0), { x: 0, y: 0, z: 0 });
  assert.deepEqual(interpolatePassengerPosition({ x: 0, y: 0, z: 0 }, { x: 10, y: 2, z: 4 }, 1), { x: 10, y: 2, z: 4 });
  const middle = interpolatePassengerPosition({ x: 0, z: 0 }, { x: 10, z: 4 }, 0.5);
  assert.deepEqual(middle, { x: 5, y: 0, z: 2 });
  assert.equal(interpolatePassengerPosition({ x: NaN, z: 0 }, { x: 1, z: 1 }, 0.5), null);
});


test('available boarding capacity reserves seats for passengers already in transition', () => {
  assert.equal(getAvailableBusBoardingCapacity(30, 12, 3), 15);
  assert.equal(getAvailableBusBoardingCapacity(30, 30, 0), 0);
  assert.equal(getAvailableBusBoardingCapacity(30, 29, 4), 0);
  assert.equal(getAvailableBusBoardingCapacity(12, 5, 2), 5);
  assert.equal(getAvailableBusBoardingCapacity(-1, 0, 0), DEFAULT_BUS_PASSENGER_CAPACITY);
  assert.equal(getAvailableBusBoardingCapacity(10000, 0, 0), 100);
});
