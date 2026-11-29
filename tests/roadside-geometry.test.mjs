import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazRoadsideOffsets } from '../src/world/roadside-geometry.js';

test('roadside strips are generated on both sides of a mapped road', () => {
  const sides = getAhvazRoadsideOffsets({x:0,z:0},{x:20,z:0},8);
  assert.equal(sides.length,2);
  assert.ok(sides.every(side => side.sidewalk.width > 0 && side.curb.width > 0));
  assert.ok(sides[0].sidewalk.a.z * sides[1].sidewalk.a.z < 0);
});

test('roadside offsets remain outside the mapped road corridor', () => {
  const width = 10;
  const sides = getAhvazRoadsideOffsets({x:0,z:0},{x:0,z:20},width);
  for (const side of sides) {
    assert.ok(Math.abs(side.curb.a.x) >= width / 2);
    assert.ok(Math.abs(side.sidewalk.a.x) > Math.abs(side.curb.a.x));
  }
});

test('invalid and very short road segments are ignored', () => {
  assert.deepEqual(getAhvazRoadsideOffsets({x:0,z:0},{x:.1,z:.1},5),[]);
  assert.deepEqual(getAhvazRoadsideOffsets({x:0,z:0},{x:2,z:2},NaN),[]);
});
