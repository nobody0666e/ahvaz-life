import test from 'node:test';
import assert from 'node:assert/strict';
import { createProceduralCityBus } from '../src/world/procedural-city-bus.js';

class Group {
  constructor() {
    this.children = [];
    this.position = { set(x,y,z) { Object.assign(this,{x,y,z}); } };
    this.rotation = { x: 0, y: 0, z: 0 };
    this.userData = {};
  }
  add(...objects) { this.children.push(...objects); }
}
class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry;
    this.material = material;
    this.userData = {};
    this.position = { set(x,y,z) { Object.assign(this,{x,y,z}); } };
    this.rotation = { x: 0, y: 0, z: 0 };
    this.castShadow = false;
    this.receiveShadow = false;
  }
}
class BoxGeometry {
  constructor(width,height,depth) { Object.assign(this,{width,height,depth}); }
}
class CylinderGeometry {
  constructor(radiusTop,radiusBottom,height,segments) {
    Object.assign(this,{radiusTop,radiusBottom,height,segments});
  }
}
class MeshStandardMaterial {
  constructor(options) { this.options = options; }
}
const THREE = { Group, Mesh, BoxGeometry, CylinderGeometry, MeshStandardMaterial };

test('procedural city bus is created without external model assets', () => {
  const bus = createProceduralCityBus(THREE);
  assert.equal(bus.name, 'AHVAZ_PROCEDURAL_CITY_BUS');
  assert.equal(bus.userData.vehicleType, 'city-bus');
  assert.equal(bus.userData.procedural, true);
  assert.equal(bus.userData.lengthMeters, 9.5);
  assert.equal(bus.userData.passengerCapacity, 30);
  assert.equal(bus.userData.passengerCount, 0);
  assert.deepEqual(bus.userData.passengers, []);
  assert.equal(bus.userData.passengerVisuals.length, 30);
  assert.ok(bus.userData.passengerVisuals.every(rider => rider.visible === false));
  assert.equal(bus.userData.passengerVisuals.filter(rider => rider.userData.pose === 'seated').length, 12);
  assert.equal(bus.userData.passengerVisuals.filter(rider => rider.userData.pose === 'standing').length, 18);
  assert.ok(bus.userData.passengerVisuals.every((rider, index) => rider.userData.slotIndex === index));
  assert.equal(bus.children.filter(child => child.name.startsWith('BUS_PASSENGER_SEAT_')).length, 12);
  assert.equal(bus.children.filter(child => child.name.startsWith('BUS_SIDE_WINDOW_')).length, 14);
  assert.equal(bus.children.some(child => child.name === 'BUS_UPPER_BODY'), false);
  assert.ok(bus.children.length > 25);
});

test('city bus includes passenger windows, doors, wheels and front/rear lights', () => {
  const bus = createProceduralCityBus(THREE);
  const names = bus.children.map(child => child.name);
  assert.equal(names.filter(name => name.startsWith('BUS_SIDE_WINDOW_')).length, 14);
  assert.equal(names.filter(name => name.startsWith('BUS_PASSENGER_DOOR_')).length, 2);
  assert.equal(names.filter(name => name === 'BUS_TIRE').length, 4);
  assert.equal(names.filter(name => name === 'BUS_HEADLIGHT').length, 2);
  assert.equal(names.filter(name => name === 'BUS_TAILLIGHT').length, 2);
  assert.equal(bus.userData.passengerDoors.length, 2);
  assert.ok(bus.userData.passengerDoors.every(door => Number.isFinite(door.userData.openAngle)));
  assert.ok(bus.userData.passengerDoors.every(door => door.userData.openAngle * Math.sign(door.position.x) < 0),
    'doors should swing outward from the bus body');
  for (const door of bus.userData.passengerDoors) {
    const panel = door.children.find(child => child.name.startsWith('BUS_PASSENGER_DOOR_PANEL_'));
    assert.ok(panel, 'door pivot should contain a separate glass panel');
    assert.equal(door.position.z, 3.83);
    assert.equal(panel.position.z, -0.46);
    assert.ok(Math.abs(door.rotation.y) < 1e-9, 'door starts closed at its hinge pivot');
  }
});

test('city bus geometry is oriented along the local forward axis and rejects incomplete Three.js', () => {
  const bus = createProceduralCityBus(THREE);
  const body = bus.children.find(child => child.name === 'BUS_LOWER_BODY');
  assert.deepEqual(
    [body.geometry.width, body.geometry.height, body.geometry.depth],
    [2.48, 1.12, 9.35]
  );
  assert.throws(() => createProceduralCityBus({ Group }), /Three.js mesh primitives/);
});
