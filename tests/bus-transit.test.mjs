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

test('road streaming progress counts only visible chunks while retaining hidden cached chunks', () => {
  const road = readFileSync(new URL('../src/world/ahvaz-road-streaming.js', import.meta.url), 'utf8');
  assert.ok(road.includes("const visible=[...cache.values()].filter(group=>group.visible)"));
  assert.ok(road.includes("visibleChunks:visible.length,cachedChunks:cache.size"));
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


test('autonomous buses render seated passengers and animate occupied seats from live per-bus counts', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("person.name='AHVAZ_BUS_PASSENGER'"));
  assert.ok(html.includes('function createBusPassengerVisuals(visual)'));
  assert.ok(html.includes('function updateBusPassengerVisuals(bus,dt,busId='));
  assert.ok(html.includes("const passengers=citizenAI?.getTransitBusPassengerCount('city-'+item.bus.lineIndex)||0"));
  assert.ok(html.includes("updateBusPassengerVisuals(playerBusPassengerState,dt,'player')"));
  assert.ok(html.includes('getTransitBusPassengerCount(busId)'));
  assert.ok(html.includes('passengerSeats:collectBusPassengerVisuals(visual)'));
  assert.ok(html.includes('seat.root.visible=occupied'));
  assert.ok(html.includes('seat.torso.scale.y=breath'));
});

test('citizen AI exposes isolated per-bus passenger counts for live capacity displays', () => {
  const ai = readFileSync(new URL('../src/systems/citizen-ai.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(ai.includes('function getTransitBusPassengerCount(busId = \'player\')'));
  assert.ok(ai.includes('getTransitBusPassengerCount,'));
  assert.ok(html.includes('capacity:8,passengerSeats:collectBusPassengerVisuals(visual)'));
  assert.ok(html.includes('getTransitBusPassengerCount(\'city-\'+item.bus.lineIndex)'));
  assert.ok(html.includes("occupancy.textContent='مسافر '+passengers+' از '+item.bus.capacity"));
  assert.ok(html.includes('capacity:bus.capacity'));
});


test('transit wallet top-ups and fare payments are atomic and discount-aware', async () => {
  const { getTransitFare, topUpTransitWallet, payTransitFare } = await import('../src/systems/transit-wallet.js');
  const state = { money: 100000, transitWalletBalance: 0, activeEvent: null };
  assert.equal(getTransitFare(state), 5000);
  assert.equal(topUpTransitWallet(state, 50000).ok, true);
  assert.equal(state.money, 50000);
  assert.equal(state.transitWalletBalance, 50000);
  const paidFromWallet = payTransitFare(state, 5000);
  assert.equal(paidFromWallet.fromWallet, 5000);
  assert.equal(paidFromWallet.fromCash, 0);
  assert.equal(state.transitWalletBalance, 45000);
  state.activeEvent = { id: 'bus-discount' };
  assert.equal(getTransitFare(state), 4000);
  state.transitWalletBalance = 1000;
  const split = payTransitFare(state, 5000);
  assert.equal(split.fare, 4000);
  assert.equal(split.fromWallet, 1000);
  assert.equal(split.fromCash, 3000);
  assert.equal(state.money, 47000);
  const before = { money: state.money, wallet: state.transitWalletBalance };
  assert.equal(payTransitFare(state, 90000).ok, false);
  assert.deepEqual({ money: state.money, wallet: state.transitWalletBalance }, before);
  assert.equal(topUpTransitWallet(state, 100000).ok, false);
  assert.deepEqual({ money: state.money, wallet: state.transitWalletBalance }, before);
});

test('save migration initializes and sanitizes transit wallet balance', async () => {
  const { createSaveSystem } = await import('../src/core/save-system.js');
  const values = new Map([['ahvaz-life-save-v5', JSON.stringify({ saveVersion: 5, money: 1200, transitWalletBalance: -90 })]]);
  const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const system = createSaveSystem(store);
  const state = system.load();
  assert.equal(state.transitWalletBalance, 0);
  state.transitWalletBalance = 7500;
  system.save(state);
  assert.equal(JSON.parse(values.get('ahvaz-life-save-v5')).transitWalletBalance, 7500);
});


test('citizen transit card IDs persist and trip receipts record split fare payments', async () => {
  const { ensureTransitCardId, recordTransitTrip } = await import('../src/systems/transit-wallet.js');
  const state = { transitWalletBalance: 1200, money: 900, transitTripHistory: [] };
  const id = ensureTransitCardId(state, () => 'ABC12345');
  assert.equal(id, 'AHV-ABC12345');
  assert.equal(ensureTransitCardId(state, () => 'SHOULDNOTCHANGE'), id);
  const saved = recordTransitTrip(state, {
    from: { tags: { name: 'میدان' } },
    to: { tags: { 'name:fa': 'پایانه' } },
    payment: { ok: true, fare: 5000, fromWallet: 1200, fromCash: 3800 },
    timestamp: 123456
  });
  assert.equal(saved.ok, true);
  assert.equal(saved.receipt.id, 'AL-000001');
  assert.equal(saved.receipt.from, 'میدان');
  assert.equal(saved.receipt.to, 'پایانه');
  assert.equal(saved.receipt.fromWallet + saved.receipt.fromCash, saved.receipt.fare);
  assert.equal(state.transitTripHistory.length, 1);
  assert.equal(recordTransitTrip(state, { payment: { ok: false } }).ok, false);
});

test('transit receipt history is bounded to the latest twenty trips', async () => {
  const { recordTransitTrip } = await import('../src/systems/transit-wallet.js');
  const state = { transitTripHistory: [] };
  for (let i = 0; i < 25; i++) {
    recordTransitTrip(state, { from: 'A', to: 'B', payment: { ok: true, fare: 10 }, timestamp: i + 1 });
  }
  assert.equal(state.transitTripHistory.length, 20);
  assert.equal(state.transitTripHistory[0].id, 'AL-000006');
  assert.equal(state.transitTripHistory.at(-1).id, 'AL-000025');
});


test('monthly transit pass covers fares for thirty in-game days without charging wallet or cash', async () => {
  const { purchaseTransitMonthlyPass, getTransitPassStatus, payTransitFare, TRANSIT_MONTHLY_PASS_PRICE } = await import('../src/systems/transit-wallet.js');
  const state = { money: 150000, transitWalletBalance: 12000, cityDay: 4, transitPass: null };
  const purchased = purchaseTransitMonthlyPass(state);
  assert.equal(purchased.ok, true);
  assert.equal(purchased.expiresAtDay, 33);
  assert.equal(state.money, 150000 - TRANSIT_MONTHLY_PASS_PRICE);
  const before = { money: state.money, wallet: state.transitWalletBalance };
  const covered = payTransitFare(state, 5000, 33);
  assert.equal(covered.ok, true);
  assert.equal(covered.passCovered, true);
  assert.equal(covered.fare, 0);
  assert.deepEqual({ money: state.money, wallet: state.transitWalletBalance }, before);
  assert.equal(getTransitPassStatus(state, 34).active, false);
  assert.equal(payTransitFare(state, 5000, 34).fare, 5000);
  assert.equal(purchaseTransitMonthlyPass({ money: 1000, cityDay: 1 }).ok, false);
});

test('monthly transit pass cannot be purchased twice while active and expires in save data', async () => {
  const { purchaseTransitMonthlyPass } = await import('../src/systems/transit-wallet.js');
  const { createSaveSystem } = await import('../src/core/save-system.js');
  const state = { money: 200000, cityDay: 8 };
  assert.equal(purchaseTransitMonthlyPass(state).ok, true);
  const afterPurchase = state.money;
  assert.equal(purchaseTransitMonthlyPass(state).ok, false);
  assert.equal(state.money, afterPurchase);
  const values = new Map([['ahvaz-life-save-v5', JSON.stringify({ ...state, saveVersion: 5 })]]);
  const system = createSaveSystem({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  assert.deepEqual(system.load().transitPass, state.transitPass);
});


test('transit neighborhood discounts apply only inside mapped Ahvaz gameplay zones', async () => {
  const { getTransitFare, getTransitDiscountZone, TRANSIT_NEIGHBORHOOD_ZONE_RADIUS } = await import('../src/systems/transit-wallet.js');
  const { getAhvazNeighborhoodAnchor } = await import('../src/world/ahvaz-building-data.js');
  const anchor = getAhvazNeighborhoodAnchor('کیانپارس');
  const inside = { x: anchor.x + 120, z: anchor.z - 80 };
  const outside = { x: anchor.x + TRANSIT_NEIGHBORHOOD_ZONE_RADIUS + 100, z: anchor.z };
  assert.equal(getTransitDiscountZone({}, inside).district, 'کیانپارس');
  assert.equal(getTransitFare({ x: inside.x, z: inside.z }, 5000), 4250);
  assert.equal(getTransitDiscountZone({}, outside), null);
  assert.equal(getTransitFare({ x: outside.x, z: outside.z }, 5000), 5000);
  assert.equal(getTransitFare({ x: inside.x, z: inside.z, activeEvent: { id: 'bus-discount' } }, 5000), 4000);
});

test('transit payment uses the same neighborhood fare as the displayed fare', async () => {
  const { getTransitFare, payTransitFare } = await import('../src/systems/transit-wallet.js');
  const state = { x: 0, z: 0, money: 5000, transitWalletBalance: 0 };
  const { getAhvazNeighborhoodAnchor } = await import('../src/world/ahvaz-building-data.js');
  const anchor = getAhvazNeighborhoodAnchor('گلستان');
  state.x = anchor.x;
  state.z = anchor.z;
  const shown = getTransitFare(state, 5000);
  const paid = payTransitFare(state, 5000);
  assert.equal(shown, 4250);
  assert.equal(paid.fare, shown);
  assert.equal(state.money, 750);
});


test('player bus fare is calculated at the actual boarding stop, not the previous player position', async () => {
  const { payTransitFare, getTransitFare } = await import('../src/systems/transit-wallet.js');
  const { getAhvazNeighborhoodAnchor } = await import('../src/world/ahvaz-building-data.js');
  const anchor = getAhvazNeighborhoodAnchor('کیانپارس');
  const boardingStop = { x: anchor.x + 30, z: anchor.z + 20 };
  const state = { x: 90000, z: 90000, money: 10000, transitWalletBalance: 0 };
  assert.equal(getTransitFare(state, 5000, boardingStop), 4250);
  const payment = payTransitFare(state, 5000, 1, boardingStop);
  assert.equal(payment.ok, true);
  assert.equal(payment.fare, 4250);
  assert.equal(state.money, 5750);
});

test('bus boarding UI explains neighborhood and event discounts and avoids a second card-reader charge', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('function transitBoardingFeedback(position,payment,receipt,label)'));
  assert.ok(html.includes('getTransitDiscountZone(state,position)'));
  assert.ok(html.includes('تخفیف محله‌ای ۱۵٪'));
  assert.ok(html.includes('تخفیف رویدادی ۲۰٪'));
  assert.ok(html.includes('کارت‌خوان فقط تأیید را نشان می‌دهد'));
  assert.ok(html.includes("reader.name='AHVAZ_TRANSIT_CARD_READER'"));
  assert.ok(html.includes('createTransitCardReader(busVisual)'));
  assert.ok(html.includes('payTransitFare(state,5000,state.cityDay??1,origin)'));
  assert.ok(html.includes('payTransitFare(state,5000,state.cityDay??1,busAtStop.to)'));
});


test('monthly pass purchases create separate persistent receipt records', async () => {
  const { purchaseTransitMonthlyPass, recordTransitPassPurchase, TRANSIT_MONTHLY_PASS_PRICE } = await import('../src/systems/transit-wallet.js');
  const state = { money: 100000, cityDay: 4, transitPass: null, transitPassReceiptSequence: 0, transitPassPurchaseHistory: [] };
  const purchase = purchaseTransitMonthlyPass(state, TRANSIT_MONTHLY_PASS_PRICE, 4);
  assert.equal(purchase.ok, true);
  const recorded = recordTransitPassPurchase(state, purchase, 123456);
  assert.equal(recorded.ok, true);
  assert.equal(recorded.receipt.id, 'AP-000001');
  assert.equal(recorded.receipt.price, TRANSIT_MONTHLY_PASS_PRICE);
  assert.equal(state.transitPassPurchaseHistory.length, 1);
  assert.equal(state.money, 20000);
});

test('monthly pass receipt history survives save loading and is capped at ten records', async () => {
  const { createSaveSystem } = await import('../src/core/save-system.js');
  const records = Array.from({ length: 12 }, (_, i) => ({ id: 'AP-' + String(i + 1).padStart(6, '0'), price: 80000, purchasedAtDay: i + 1, expiresAtDay: i + 30, timestamp: i + 100 }));
  const storage = { value: null, getItem() { return this.value; }, setItem(_key, value) { this.value = value; } };
  const save = createSaveSystem(storage);
  save.save({ transitPassReceiptSequence: 12, transitPassPurchaseHistory: records });
  const loaded = save.load();
  assert.equal(loaded.transitPassPurchaseHistory.length, 10);
  assert.equal(loaded.transitPassPurchaseHistory[0].id, 'AP-000003');
});
