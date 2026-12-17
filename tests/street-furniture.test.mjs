import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAhvazStreetLightTransforms } from '../src/world/street-furniture.js';

const arterial = { highway: 'primary', width: 14 };

test('street lights are placed on both sides of long major roads', () => {
  const lights = buildAhvazStreetLightTransforms([{ way: arterial, a: { x: 0, z: 0 }, b: { x: 120, z: 0 } }]);
  assert.ok(lights.length >= 4);
  const firstPair = lights.slice(0, 2);
  assert.ok(firstPair[0].z * firstPair[1].z < 0);
});

test('explicit OSM lighting tags control local-road placement', () => {
  const residential = { highway: 'residential', width: 4.5, lit: 'yes' };
  const lights = buildAhvazStreetLightTransforms([{ way: residential, a: { x: 0, z: 0 }, b: { x: 120, z: 0 } }]);
  assert.ok(lights.length >= 2);
  assert.deepEqual(
    buildAhvazStreetLightTransforms([{ way: { ...arterial, lit: 'no' }, a: { x: 0, z: 0 }, b: { x: 120, z: 0 } }]),
    []
  );
});

test('mapped sidewalk side is respected for one-sided sidewalks', () => {
  const segment = { a: { x: 0, z: 0 }, b: { x: 0, z: 120 } };
  const left = buildAhvazStreetLightTransforms([{ ...segment, way: { ...arterial, sidewalk: 'left' } }]);
  const right = buildAhvazStreetLightTransforms([{ ...segment, way: { ...arterial, sidewalk: 'right' } }]);
  assert.ok(left.length > 0 && right.length > 0);
  assert.ok(left.every(light => light.x < 0));
  assert.ok(right.every(light => light.x > 0));
});

test('minor roads without mapped lighting, service roads, bridges and tunnels do not receive lights', () => {
  const segment = { a: { x: 0, z: 0 }, b: { x: 0, z: 120 } };
  assert.deepEqual(buildAhvazStreetLightTransforms([{ ...segment, way: { highway: 'residential' } }]), []);
  assert.deepEqual(buildAhvazStreetLightTransforms([{ ...segment, way: { highway: 'service', lit: 'yes' } }]), []);
  assert.deepEqual(buildAhvazStreetLightTransforms([{ ...segment, way: { ...arterial, bridge: true } }]), []);
  assert.deepEqual(buildAhvazStreetLightTransforms([{ ...segment, way: { ...arterial, tunnel: true } }]), []);
});

test('street-light generation is deterministic and respects zero and odd instance limits', () => {
  const segments = [{ way: arterial, a: { x: 0, z: 0 }, b: { x: 1000, z: 0 } }];
  assert.deepEqual(buildAhvazStreetLightTransforms(segments, { maxTotal: 7 }), buildAhvazStreetLightTransforms(segments, { maxTotal: 7 }));
  assert.equal(buildAhvazStreetLightTransforms(segments, { maxTotal: 0 }).length, 0);
  assert.equal(buildAhvazStreetLightTransforms(segments, { maxTotal: 3 }).length, 3);
});
