import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazBusRouteStops, syncBusPassengerVisuals } from '../src/systems/traffic-ai.js';

test('bus route stops include mapped platforms and highway bus stops only', () => {
  const stops = getAhvazBusRouteStops([
    { id: 1, x: 10, z: 20, tags: { public_transport: 'platform', name: 'میدان' } },
    { id: 2, x: 30, z: 40, tags: { highway: 'bus_stop' } },
    { id: 3, x: 50, z: 60, tags: { amenity: 'bench' } },
    { id: 4, x: NaN, z: 70, tags: { highway: 'bus_stop' } }
  ]);
  assert.equal(stops.length, 2);
  assert.deepEqual(stops[0], { id: '1', x: 10, z: 20, name: 'میدان' });
  assert.equal(stops[1].id, '2');
  assert.equal(stops[1].name, 'ایستگاه اتوبوس');
});

test('bus route stop extraction removes duplicate IDs and supports missing IDs', () => {
  const stops = getAhvazBusRouteStops([
    { id: 'same', x: 1, z: 2, tags: { highway: 'bus_stop' } },
    { id: 'same', x: 3, z: 4, tags: { highway: 'bus_stop' } },
    { x: 8, z: 9, tags: { public_transport: 'platform' } },
    { x: 8, z: 9, tags: { public_transport: 'platform' } }
  ]);
  assert.equal(stops.length, 2);
  assert.equal(stops[0].x, 1);
  assert.equal(stops[1].id, '8:9');
});

test('mapped stop extraction preserves distinct stop names and finite coordinates', () => {
  const stops = getAhvazBusRouteStops([
    { id: 'a', x: 0, z: 0, tags: { public_transport: 'platform', name: 'ایستگاه مرکزی' } },
    { id: 'b', x: 10, z: 10, tags: { highway: 'bus_stop' } }
  ]);
  assert.deepEqual(stops.map(stop => stop.name), ['ایستگاه مرکزی', 'ایستگاه اتوبوس']);
  assert.ok(stops.every(stop => Number.isFinite(stop.x) && Number.isFinite(stop.z)));
});

test('invalid POI collections produce no bus route stops', () => {
  assert.deepEqual(getAhvazBusRouteStops(null), []);
  assert.deepEqual(getAhvazBusRouteStops([null, {}, { x: 0, z: 0, tags: {} }]), []);
});


test('bus stop queue orientation follows the nearest mapped road segment', async () => {
  const { getBusStopRoadYaw, getAhvazBusRouteStops } = await import('../src/systems/traffic-ai.js');
  const roadNetwork = {
    nodes: [
      { id: 'a', x: 0, z: 0, edges: [{ id: 'b' }] },
      { id: 'b', x: 10, z: 0, edges: [{ id: 'a' }] }
    ]
  };
  const stop = { x: 5, z: 2 };
  assert.ok(Math.abs(getBusStopRoadYaw(stop, roadNetwork)) < 1e-8);
  const mapped = getAhvazBusRouteStops([
    { id: 'platform', x: 5, z: 2, tags: { public_transport: 'platform' } }
  ], roadNetwork);
  assert.equal(mapped.length, 1);
  assert.ok(Math.abs(mapped[0].yaw) < 1e-8);
});

test('road yaw safely handles stops without adjacent mapped road edges', async () => {
  const { getBusStopRoadYaw } = await import('../src/systems/traffic-ai.js');
  assert.equal(getBusStopRoadYaw({ x: 1, z: 2 }, { nodes: [{ id: 'isolated', x: 0, z: 0, edges: [] }] }), null);
});


test('bus passenger visual slots keep citizen identity stable and release departed riders', () => {
  const first = { id: 'citizen-a', onBus: true };
  const second = { id: 'citizen-b', onBus: true };
  const third = { id: 'citizen-c', onBus: true };
  const visuals = Array.from({ length: 3 }, (_, slotIndex) => ({
    visible: false,
    userData: { slotIndex, citizen: null, citizenId: null }
  }));
  const bus = { userData: { passengers: [{ citizen: first }, { citizen: second }], passengerVisuals: visuals } };

  syncBusPassengerVisuals(bus);
  assert.equal(bus.userData.visiblePassengerCount, 2);
  assert.equal(visuals[0].userData.citizen, first);
  assert.equal(visuals[1].userData.citizen, second);

  bus.userData.passengers = [{ citizen: first }, { citizen: third }];
  syncBusPassengerVisuals(bus);
  assert.equal(visuals[0].userData.citizen, first, 'existing rider keeps the same visual slot');
  assert.equal(visuals[1].userData.citizen, third, 'new rider reuses the departed rider slot');
  assert.equal(visuals[2].visible, false);
  assert.equal(bus.userData.visiblePassengerCount, 2);
});
