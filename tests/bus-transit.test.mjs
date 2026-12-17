import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAhvazBusTrip, advanceAhvazBusTrip, sampleAhvazBusTrip, getAhvazBusPassengerPosition } from '../src/systems/bus-transit.js';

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

test('bus cabin passenger slots remain unique and rotate with bus heading', () => {
  const northbound = Array.from({ length: 8 }, (_, index) => getAhvazBusPassengerPosition({ x: 10, z: 20, yaw: 0 }, index));
  assert.equal(new Set(northbound.map(point => point.x.toFixed(3) + ':' + point.z.toFixed(3))).size, 8);
  assert.equal(northbound[0].x, 9.45);
  assert.equal(northbound[0].z, 22.15);
  const eastbound = getAhvazBusPassengerPosition({ x: 10, z: 20, yaw: Math.PI / 2 }, 0);
  assert.ok(Math.abs(eastbound.x - 12.15) < 1e-9);
  assert.ok(Math.abs(eastbound.z - 20.55) < 1e-9);
});

test('bus passenger slots reject invalid and out-of-capacity indices', () => {
  assert.equal(getAhvazBusPassengerPosition(null, 0), null);
  assert.equal(getAhvazBusPassengerPosition({ x: 0, z: 0 }, -1), null);
  assert.equal(getAhvazBusPassengerPosition({ x: 0, z: 0 }, 8), null);
});

test('bus model includes visible passenger seats and overhead handrails', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("busCabin.name='AHVAZ_BUS_CABIN'"));
  assert.ok(html.includes("seat.name='BUS_PASSENGER_SEAT'"));
  assert.ok(html.includes('addBusRail([-.38,2.43,-2.65]'));
  assert.ok(html.includes('transparent:true,opacity:.18,depthWrite:false'));
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  assert.ok(ai.includes('function placePassengerInCabin(agent)'));
  assert.ok(ai.includes('agent.busSeatIndex = freeSeats[index]'));
  assert.ok(ai.includes('agent.transitBusId === id'));
  assert.ok(ai.includes('citizen.p.visible = true'));
});
