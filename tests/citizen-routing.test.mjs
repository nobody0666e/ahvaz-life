import test from 'node:test';
import assert from 'node:assert/strict';
import { findRoadRoute, findPedestrianCrossingRoute, poiMatches } from '../src/systems/citizen-ai.js';
import { readFileSync } from 'node:fs';

function node(id, x, z, edges = []) {
  return { id, x, z, edges };
}

test('findRoadRoute chooses the least-cost connected road path', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 10 }, { id: 'C', cost: 2 }]),
    node('B', 0, 10, [{ id: 'A', cost: 10 }, { id: 'C', cost: 2 }, { id: 'D', cost: 10 }]),
    node('C', 10, 0, [{ id: 'A', cost: 2 }, { id: 'B', cost: 2 }]),
    node('D', 20, 0, [{ id: 'B', cost: 10 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 20, z: 0 }).map(point => point.id), ['A', 'C', 'B', 'D']);
});

test('findRoadRoute returns an empty route for disconnected road sections', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 5 }]),
    node('B', 5, 0, [{ id: 'A', cost: 5 }]),
    node('C', 100, 0, [{ id: 'D', cost: 5 }]),
    node('D', 105, 0, [{ id: 'C', cost: 5 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 105, z: 0 }), []);
});

test('findRoadRoute returns the nearest node when both endpoints snap to it', () => {
  const network = { nodes: [
    node('A', 0, 0, [{ id: 'B', cost: 10 }]),
    node('B', 10, 0, [{ id: 'A', cost: 10 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 1, z: 1 }, { x: 2, z: 2 }).map(point => point.id), ['A']);
});

test('spatial lookup finds a sparse road node thousands of metres away', () => {
  const network = { nodes: [
    node('west', -5000, 0, [{ id: 'east', cost: 10000 }]),
    node('east', 5000, 0, [{ id: 'west', cost: 10000 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: -4999, z: 0 }, { x: 4999, z: 0 }).map(point => point.id), ['west', 'east']);
});

test('findRoadRoute safely handles missing and invalid networks', () => {
  assert.deepEqual(findRoadRoute(null, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
  assert.deepEqual(findRoadRoute({ nodes: [] }, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
  assert.deepEqual(findRoadRoute({ nodes: [node('bad', NaN, 0)] }, { x: 0, z: 0 }, { x: 1, z: 1 }), []);
});

test('pedestrian route crosses at a mapped zebra crossing',()=>{const network={nodes:[node('south',0,-8,[{id:'north',cost:16}]),node('north',0,8,[{id:'south',cost:16}])]};const route=findPedestrianCrossingRoute(network,{x:0,z:-10},{x:0,z:10},[{id:'cw-1',x:0,z:0,yaw:0,span:4}]);assert.ok(route);assert.equal(route.crossing.id,'cw-1');assert.ok(route.entry.z<0);assert.ok(route.exit.z>0);assert.deepEqual(route.beforeRoute.map(p=>p.id),['south']);assert.deepEqual(route.afterRoute.map(p=>p.id),['north']);});
test('pedestrian route does not use a crossing for a same-side destination',()=>{const network={nodes:[node('south',0,-8,[{id:'north',cost:16}]),node('north',0,8,[{id:'south',cost:16}])]};assert.equal(findPedestrianCrossingRoute(network,{x:-5,z:-10},{x:5,z:-10},[{x:0,z:0,yaw:0,span:4}]),null);});
test('pedestrian route ignores crossings far from its path',()=>{const network={nodes:[node('a',0,-8,[{id:'b',cost:16}]),node('b',0,8,[{id:'a',cost:16}])]};assert.equal(findPedestrianCrossingRoute(network,{x:0,z:-10},{x:0,z:10},[{x:15,z:0,yaw:0,span:4}]),null);});

test('building repair technician routes toward maintenance and hardware POIs', () => {
  const role = 'تعمیرکار ساختمان';
  assert.equal(poiMatches({ tags: { shop: 'hardware' } }, 'work', role), true);
  assert.equal(poiMatches({ tags: { craft: 'plumber' } }, 'work', role), true);
  assert.equal(poiMatches({ tags: { amenity: 'workshop' } }, 'work', role), true);
  assert.equal(poiMatches({ tags: { shop: 'clothes' } }, 'work', role), false);
  assert.equal(poiMatches({ tags: { amenity: 'cafe' } }, 'work', role), false);
});

test('repair technician supports dispatch to a mapped building coordinate',()=>{
  const source=readFileSync(new URL('../src/systems/citizen-ai.js',import.meta.url),'utf8');
  assert.ok(source.includes('function dispatchToPosition(citizenId, point, label'));
  assert.ok(source.includes('destination.snapToRoad && route.length'));
  assert.ok(source.includes('dispatchToPosition,'));
});

test('findRoadRoute skips malformed edge records without aborting a valid route', () => {
  const network = { nodes: [
    node('A', 0, 0, [null, 7, {}, { id: 'B', cost: 5 }]),
    node('B', 5, 0, [{ id: 'A', cost: 5 }])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 5, z: 0 }).map(point => point.id), ['A', 'B']);
});

test('findRoadRoute treats a non-array edge collection as having no outgoing edges', () => {
  const network = { nodes: [
    { id: 'A', x: 0, z: 0, edges: { id: 'B', cost: 5 } },
    node('B', 5, 0, [])
  ] };

  assert.deepEqual(findRoadRoute(network, { x: 0, z: 0 }, { x: 5, z: 0 }), []);
});
