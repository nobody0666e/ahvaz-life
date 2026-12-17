import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAhvazBusTrip, advanceAhvazBusTrip, sampleAhvazBusTrip } from '../src/systems/bus-transit.js';
import { isAhvazMappedBusTerminal, getAhvazBusStopCategory } from '../src/world/bus-stop-structures.js';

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
  assert.ok(html.includes('boardAtBusStop(sample.stop,{capacity:bus.capacity,radius:18,busId})'));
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
  assert.ok(html.includes('ahvazRoadStream.setBusStops(mappedBusStopRecords)'));
  assert.ok(html.includes('render:{roads:true,buildings:true,busStops:true}'));
});


test('only explicit OSM bus-station tags are classified as mapped terminals', () => {
  const terminal = { tags: { amenity: 'bus_station', name: 'پایانه ثبت‌شده' } };
  const platform = { tags: { public_transport: 'platform', bus: 'yes' } };
  const genericStop = { tags: { highway: 'bus_stop' } };
  assert.equal(isAhvazMappedBusTerminal(terminal), true);
  assert.equal(getAhvazBusStopCategory(terminal), 'terminal');
  assert.equal(isAhvazMappedBusTerminal(platform), false);
  assert.equal(getAhvazBusStopCategory(platform), 'stop');
  assert.equal(isAhvazMappedBusTerminal(genericStop), false);
  assert.equal(getAhvazBusStopCategory(genericStop), 'stop');
  assert.equal(isAhvazMappedBusTerminal({ tags: { public_transport: 'station', train: 'yes' } }), false);
});

test('destination picker prioritizes mapped terminals and distinguishes them from ordinary stops', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('isAhvazMappedBusTerminal(stop)?Math.hypot(stop.x-origin.x,stop.z-origin.z)<6000'));
  assert.ok(html.includes('پایانه‌ها فقط وقتی نمایش داده می‌شوند'));
  assert.ok(html.includes("isAhvazMappedBusTerminal(item.stop)?'پایانه · ':'ایستگاه · '"));
});


test('mapped bus terminals receive distinct larger terminal structures instead of ordinary shelters', () => {
  const road = readFileSync(new URL('../src/world/ahvaz-road-streaming.js', import.meta.url), 'utf8');
  assert.ok(road.includes('stops.filter(isAhvazMappedBusTerminal)'));
  assert.ok(road.includes('AHVAZ_MAPPED_BUS_TERMINALS_'));
  assert.ok(road.includes('AHVAZ_TERMINAL_TICKET_OFFICES'));
  assert.ok(road.includes('AHVAZ_TERMINAL_SIGNBOARDS'));
  assert.ok(road.includes('سکوهای سوار و پیاده شدن'));
  assert.ok(road.includes('terminalCount:terminals.length'));
});


test('autonomous buses render independent Persian line and destination displays', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('function createAutonomousBusRouteSign(visual,lineIndex)'));
  assert.ok(html.includes("ctx.fillText('خط '+lineLabel"));
  assert.ok(html.includes("ctx.fillText('مقصد: '+name"));
  assert.ok(html.includes('routeSign:createAutonomousBusRouteSign(visual,lineIndex)'));
  assert.ok(html.includes('updateAutonomousBusRouteSign(bus)'));
});

test('mapped bus stops and terminals include visible boarding bay markers', () => {
  const road = readFileSync(new URL('../src/world/ahvaz-road-streaming.js', import.meta.url), 'utf8');
  assert.ok(road.includes('AHVAZ_BUS_STOP_BOARDING_BAYS'));
  assert.ok(road.includes('AHVAZ_TERMINAL_BOARDING_BAYS'));
  assert.ok(road.includes('boarding:makeMaterial'));
});


test('mapped terminals expose three numbered in-game boarding platforms', () => {
  const road = readFileSync(new URL('../src/world/ahvaz-road-streaming.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(road.includes('platformSignMaterials'));
  assert.ok(road.includes('AHVAZ_TERMINAL_PLATFORM_SIGN_'));
  assert.ok(road.includes('AHVAZ_TERMINAL_BOARDING_BAYS'));
  assert.ok(road.includes("['۱','۲','۳']"));
  assert.ok(html.includes('سکوی بازی '));
  assert.ok(html.includes('isAhvazMappedBusTerminal(item.bus.to)'));
});


test('citizen AI exposes isolated per-bus passenger counts for live capacity displays', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes('function getTransitBusPassengerCount(busId = \'player\')'));
  assert.ok(ai.includes('getTransitBusPassengerCount,'));
  assert.ok(html.includes('capacity:8,routeSign:createAutonomousBusRouteSign'));
  assert.ok(html.includes('getTransitBusPassengerCount(\'city-\'+item.bus.lineIndex)'));
  assert.ok(html.includes("occupancy.textContent='مسافر '+passengers+' از '+item.bus.capacity"));
  assert.ok(html.includes('capacity:bus.capacity'));
});
