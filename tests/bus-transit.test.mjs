import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAhvazBusTrip, advanceAhvazBusTrip, sampleAhvazBusTrip, advanceAhvazBusDoorState } from '../src/systems/bus-transit.js';

const route = { nodes: [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 100, z: 0 }, { id: 'c', x: 200, z: 0 }] };
const from = { x: 0, z: 0 }, to = { x: 300, z: 0 };

test('mapped intermediate stops are projected onto the route and add dwell time', () => {
  const trip = createAhvazBusTrip(route, {
    from, to, speed: 10, dwellSeconds: 5, stopRadius: 8,
    stops: [
      { id: 'mid-1', x: 150, z: 2, tags: { name: 'ایستگاه یک' } },
      { id: 'mid-2', x: 250, z: -1, tags: { 'name:fa': 'ایستگاه دو' } },
      { id: 'off-route', x: 170, z: 30, tags: { name: 'خارج مسیر' } }
    ]
  });
  assert.deepEqual(trip.stops.map(stop => stop.id), ['mid-1', 'mid-2']);
  assert.equal(trip.durationSeconds, 40);
  advanceAhvazBusTrip(trip, 15);
  const firstStop = sampleAhvazBusTrip(trip);
  assert.equal(firstStop.stopped, true);
  assert.equal(firstStop.stop.name, 'ایستگاه یک');
  assert.equal(firstStop.x, 150);
  advanceAhvazBusTrip(trip, 5);
  assert.equal(sampleAhvazBusTrip(trip).stopped, false);
  assert.equal(sampleAhvazBusTrip(trip).x, 150);
});

test('bus trip completes only after all intermediate stop dwell periods', () => {
  const trip = createAhvazBusTrip(route, {
    from, to, speed: 10, dwellSeconds: 5,
    stops: [{ id: 'mid', x: 150, z: 0, tags: {} }]
  });
  assert.equal(trip.durationSeconds, 35);
  assert.equal(advanceAhvazBusTrip(trip, 30), false);
  assert.equal(advanceAhvazBusTrip(trip, 5), true);
  assert.equal(sampleAhvazBusTrip(trip).progress, 1);
});

test('invalid routes and distant stops are ignored safely', () => {
  assert.equal(createAhvazBusTrip({ nodes: [{ x: 0, z: 0 }] }), null);
  const trip = createAhvazBusTrip(route, {
    from, to, speed: 10,
    stops: [{ id: 'far', x: 150, z: 90, tags: {} }]
  });
  assert.equal(trip.stops.length, 0);
  assert.equal(trip.durationSeconds, 30);
});


test('autonomous city buses use mapped stops and advance road-based trips', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('function dispatchAutonomousCityBus(bus)'));
  assert.ok(html.includes('function ensureAutonomousCityBuses()'));
  assert.ok(html.includes('function updateAutonomousCityBuses(dt)'));
  assert.ok(html.includes('findAhvazBusRoadRoute(mappedRoadNetwork,from,to)'));
  assert.ok(html.includes('updateAutonomousCityBuses(dt)'));
  assert.ok(html.includes('AHVAZ_AUTONOMOUS_BUS_'));
  assert.ok(html.includes('while(autonomousCityBuses.length<3)'));
  assert.ok(html.includes('launchDelaySeconds:lineIndex*35'));
  assert.ok(html.includes('autonomousBusLineColors=[0xf0c94b,0x3f9f91,0xd8754d]'));
  assert.ok(html.includes('retrySeconds=25'));
});

test('autonomous buses keep passenger groups isolated by vehicle id', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes('const transitBusPositions = new Map()'));
  assert.ok(ai.includes('transitBusId === id'));
  assert.ok(ai.includes('transitBusPositions.get(agent.transitBusId)'));
  assert.ok(html.includes("const busId='city-'+bus.lineIndex"));
  assert.ok(html.includes('boardAtBusStop(sample.stop,{capacity:8,radius:18,busId})'));
  assert.ok(html.includes('disembarkAtBusStop(previousTo,busId)'));
});

test('citizen bus boarding and disembarking are connected to the active bus trip', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes('function boardAtBusStop'));
  assert.ok(ai.includes('function setTransitBusPosition'));
  assert.ok(ai.includes('function disembarkAtBusStop'));
  assert.ok(ai.includes('get onboardPassengers()'));
  assert.ok(html.includes('citizenAI?.boardAtBusStop(origin)'));
  assert.ok(html.includes('citizenAI?.boardAtBusStop(sample.stop)'));
  assert.ok(html.includes('citizenAI?.disembarkAtBusStop(completed.to)'));
});

test('next-stop ETA counts intermediate dwell and falls back to the destination', async () => {
  const { getAhvazBusTripNextStop } = await import('../src/systems/bus-transit.js');
  const trip = createAhvazBusTrip(route, {
    from, to: { x: 300, z: 0, id: 'terminal', tags: { 'name:fa': 'پایانه' } },
    speed: 10, dwellSeconds: 5,
    stops: [{ id: 'mid', x: 150, z: 0, tags: { 'name:fa': 'ایستگاه میانی' } }]
  });
  const approaching = getAhvazBusTripNextStop(trip);
  assert.equal(approaching.stop.name, 'ایستگاه میانی');
  assert.equal(approaching.etaSeconds, 15);
  trip.elapsedSeconds = 17;
  const dwelling = getAhvazBusTripNextStop(trip);
  assert.equal(dwelling.stop.id, 'mid');
  assert.equal(dwelling.etaSeconds, 0);
  assert.equal(dwelling.stopped, true);
  trip.elapsedSeconds = 20;
  const destination = getAhvazBusTripNextStop(trip);
  assert.equal(destination.stop.name, 'پایانه');
  assert.equal(destination.destination, true);
  assert.equal(destination.etaSeconds, 15);
});

test('road chunk streaming builds instanced mapped bus-stop shelters and refreshes them with live stop data', () => {
  const road = readFileSync(new URL('../src/world/ahvaz-road-streaming.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(road.includes('createBusStopShelterAssets'));
  assert.ok(road.includes('new THREE.InstancedMesh'));
  assert.ok(road.includes('function setBusStops(records)'));
  assert.ok(road.includes('get busStopShelterCount()'));
  assert.ok(road.includes('buildAhvazBusStopTransforms'));
  assert.ok(html.includes('ahvazRoadStream?.setBusStops(mappedBusStopRecords)'));
  assert.ok(html.includes('render:{roads:false,buildings:false,busStops:false}'));
});


test('passenger doors ease open during a stop and close after departure', () => {
  let doors = advanceAhvazBusDoorState(null, true, 0.325);
  assert.equal(doors.openAmount, 0.5);
  assert.equal(doors.targetOpen, true);
  assert.equal(doors.isOpen, false);
  doors = advanceAhvazBusDoorState(doors, true, 0.325);
  assert.equal(doors.openAmount, 1);
  assert.equal(doors.isOpen, true);
  doors = advanceAhvazBusDoorState(doors, false, 0.275);
  assert.equal(doors.openAmount, 0.5);
  assert.equal(doors.targetOpen, false);
  doors = advanceAhvazBusDoorState(doors, false, 0.275);
  assert.equal(doors.openAmount, 0);
  assert.equal(doors.isOpen, false);
});

test('door animation ignores invalid time steps and clamps the open amount', () => {
  const doors = advanceAhvazBusDoorState({ openAmount: 4 }, true, -2);
  assert.equal(doors.openAmount, 1);
  const closed = advanceAhvazBusDoorState({ openAmount: -4 }, false, Infinity);
  assert.equal(closed.openAmount, 0);
});

test('autonomous bus visuals contain animated passenger-side sliding door panels', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('AHVAZ_BUS_SLIDING_DOORS'));
  assert.ok(html.includes('AHVAZ_BUS_DOOR_FRONT'));
  assert.ok(html.includes('AHVAZ_BUS_DOOR_REAR'));
  assert.ok(html.includes('setBusDoorAmount(bus.visual,bus.doorState.openAmount)'));
  assert.ok(html.includes('!!sample?.stopped&&!waitingAtSignal'));
});
