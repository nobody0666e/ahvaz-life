import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAhvazUrbanFurnitureTransforms, findNearestAhvazBench } from '../src/world/urban-furniture.js';
import { findNearestAhvazBusStop, findAhvazBusRoadRoute } from '../src/world/bus-stop-structures.js';
import { buildOverpassQuery } from '../src/world/ahvaz-osm-world.js';

const road = [{ a: { x: 0, z: 0 }, b: { x: 100, z: 0 } }];
const mapped = (id, x, z, amenity, tags = {}) => ({ id, x, z, tags: { amenity, ...tags } });

test('OSM benches and waste containers become deterministic street-furniture transforms', () => {
  const nodes = [
    mapped(1, 12, 3, 'bench'),
    mapped(2, 22, -4, 'waste_basket'),
    mapped(3, 32, 5, 'recycling', { recycling_type: 'container' })
  ];
  const first = buildAhvazUrbanFurnitureTransforms(nodes, road);
  assert.deepEqual(first, buildAhvazUrbanFurnitureTransforms(nodes, road));
  assert.deepEqual(first.map(item => item.kind), ['bench', 'waste-basket', 'recycling-bin']);
  assert.ok(first.every(item => Number.isFinite(item.yaw) && Number.isFinite(item.baseY)));
});

test('unmapped or unsupported amenities are ignored', () => {
  const nodes = [
    mapped(1, 12, 3, 'cafe'),
    mapped(2, 22, -4, 'parking'),
    { id: 3, x: 32, z: 5, tags: { shop: 'bakery' } },
    { id: 4, x: NaN, z: 5, tags: { amenity: 'bench' } }
  ];
  assert.deepEqual(buildAhvazUrbanFurnitureTransforms(nodes, road), []);
});

test('furniture outside parks must be close to a mapped road', () => {
  const nodes = [mapped(1, 80, 90, 'bench'), mapped(2, 15, 4, 'bench')];
  const transforms = buildAhvazUrbanFurnitureTransforms(nodes, road, [], [], { maxRoadDistance: 8 });
  assert.deepEqual(transforms.map(item => item.id), ['2']);
});

test('park furniture can be placed away from roads while building footprints stay blocked', () => {
  const park = [{ points: [{ x: 40, z: 40 }, { x: 80, z: 40 }, { x: 80, z: 80 }, { x: 40, z: 80 }] }];
  const footprints = [{ points: [{ x: 54, z: 54 }, { x: 64, z: 54 }, { x: 64, z: 64 }, { x: 54, z: 64 }] }];
  const nodes = [mapped(1, 45, 50, 'bench'), mapped(2, 58, 58, 'waste_basket')];
  const transforms = buildAhvazUrbanFurnitureTransforms(nodes, [], park, footprints);
  assert.deepEqual(transforms.map(item => item.id), ['1']);
});

test('furniture without a direction tag aligns with its nearest mapped road', () => {
  const transforms = buildAhvazUrbanFurnitureTransforms(
    [mapped(1, 3, 15, 'bench')],
    [{ a: { x: 0, z: 0 }, b: { x: 0, z: 100 } }]
  );
  assert.ok(Math.abs(transforms[0].yaw + Math.PI / 2) < 1e-10);
});

test('OSM direction tags override road orientation', () => {
  const transforms = buildAhvazUrbanFurnitureTransforms(
    [mapped(1, 12, 3, 'bench', { direction: 'south' })],
    road
  );
  assert.ok(Math.abs(transforms[0].yaw - Math.PI) < 1e-10);
});

test('terrain height and instance limits are applied safely', () => {
  const nodes = [
    mapped(1, 10, 3, 'bench'),
    mapped(2, 20, 3, 'bench'),
    mapped(3, 30, 3, 'waste_basket')
  ];
  const transforms = buildAhvazUrbanFurnitureTransforms(nodes, road, [], [], {
    maxTotal: 2,
    maxPerType: 1,
    heightAt: point => point.x / 10
  });
  assert.equal(transforms.length, 2);
  assert.deepEqual(transforms.map(item => item.baseY), [1, 3]);
  assert.deepEqual(buildAhvazUrbanFurnitureTransforms(nodes, road, [], [], { maxTotal: 0 }), []);
});

test('OSM query and world loader connect the mapped furniture renderer', () => {
  const query = buildOverpassQuery({ south: 31, west: 48, north: 32, east: 49 });
  const source = readFileSync(new URL('../src/world/ahvaz-osm-world.js', import.meta.url), 'utf8');
  assert.ok(query.includes('node["amenity"]'));
  assert.ok(source.includes("from './urban-furniture.js'"));
  assert.ok(source.includes('addUrbanFurniture'));
  assert.ok(source.includes('urbanFurniture'));
  assert.ok(source.includes('recyclingBins'));
});

test('nearest bench lookup is distance-limited and ignores non-benches', () => {
  const records = [
    { id: 'bin', kind: 'waste-basket', x: 1, z: 0 },
    { id: 'far', kind: 'bench', x: 5, z: 0 },
    { id: 'near', kind: 'bench', x: 1.2, z: 0 }
  ];
  assert.equal(findNearestAhvazBench({ x: 0, z: 0 }, records, 2).id, 'near');
  assert.equal(findNearestAhvazBench({ x: 0, z: 0 }, records, 1), null);
  assert.equal(findNearestAhvazBench({ x: NaN, z: 0 }, records), null);
});

test('browser exposes mapped benches as a sit-and-rest interaction', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("import { findNearestAhvazBench } from \"./src/world/urban-furniture.js\""));
  assert.ok(html.includes('mappedFurnitureRecords=result.urbanFurnitureRecords||[]'));
  assert.ok(html.includes("if(a==='sitBench')"));
  assert.ok(html.includes('advanceCityMinutes(state,20)'));
  assert.ok(html.includes('findNearestAhvazBench({x:state.x,z:state.z},mappedFurnitureRecords,2.2)'));
});


test('nearest mapped bus stop lookup selects the closest stop within range', () => {
  const stops = [
    { id: 'far', x: 7, z: 0, tags: { name: 'Far stop' } },
    { id: 'near', x: 2, z: 0, tags: { name: 'Near stop' } }
  ];
  assert.equal(findNearestAhvazBusStop({ x: 0, z: 0 }, stops, 3).id, 'near');
  assert.equal(findNearestAhvazBusStop({ x: 0, z: 0 }, stops, 1), null);
  assert.equal(findNearestAhvazBusStop({ x: NaN, z: 0 }, stops), null);
});

test('browser exposes OSM bus stops as a grounded waiting interaction', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const world = readFileSync(new URL('../src/world/ahvaz-osm-world.js', import.meta.url), 'utf8');
  assert.ok(html.includes('findNearestAhvazBusStop'));
  assert.ok(html.includes('liveBusStopRecords=result.busStopRecords||[]'));
  assert.ok(html.includes('refreshMappedBusStops()'));
  assert.ok(html.includes('mappedRoadNetwork=result.roadNetwork||null'));
  assert.ok(html.includes("action:'waitBusStop'"));
  assert.ok(html.includes('advanceCityMinutes(state,5)'));
  assert.ok(world.includes('busStopRecords'));
});


test('bus route planner finds the shortest connected street path between mapped stops', () => {
  const network = { nodes: [
    { id: 'a', x: 0, z: 0, edges: [{ id: 'b', cost: 100 }, { id: 'c', cost: 60 }] },
    { id: 'b', x: 100, z: 0, edges: [{ id: 'a', cost: 100 }, { id: 'd', cost: 100 }] },
    { id: 'c', x: 0, z: 60, edges: [{ id: 'a', cost: 60 }, { id: 'd', cost: 60 }] },
    { id: 'd', x: 100, z: 60, edges: [{ id: 'b', cost: 100 }, { id: 'c', cost: 60 }] }
  ] };
  const route = findAhvazBusRoadRoute(network, { x: 0, z: 0 }, { x: 100, z: 60 });
  assert.deepEqual(route.nodes.map(node => node.id), ['a', 'c', 'd']);
  assert.equal(route.distance, 120);
  assert.equal(findAhvazBusRoadRoute(network, { x: 0, z: 0 }, { x: 500, z: 500 }), null);
});


test('bus passenger can disembark or choose a paid return trip at the destination', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("if(a==='leaveBus')"));
  assert.ok(html.includes("if(a==='returnBus')"));
  assert.ok(html.includes("action:'leaveBus'"));
  assert.ok(html.includes("action:'returnBus'"));
  assert.ok(html.includes('busAtStop=completed'));
  assert.ok(html.includes('findAhvazBusRoadRoute(mappedRoadNetwork,busAtStop.to,busAtStop.from)'));
  assert.ok(html.includes('if(activeBusTrip||busAtStop||activeTaxiRide){f=0;s=0;}'));
});

test('bus route planner rejects disconnected street components', () => {
  const network = { nodes: [
    { id: 'a', x: 0, z: 0, edges: [] },
    { id: 'b', x: 20, z: 0, edges: [] }
  ] };
  assert.equal(findAhvazBusRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }), null);
});
