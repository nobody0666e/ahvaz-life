import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazTrafficSignalPhase, getAhvazSignalMovementLimit, synchronizeTrafficSignalControllers } from '../src/systems/traffic-ai.js';
test('mapped signal phases cycle green, amber, then red',()=>{const signal={phaseOffset:0};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,15),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,18),'red');assert.equal(getAhvazTrafficSignalPhase(signal,36),'green');});
test('signal offsets are deterministic and wrap across cycles',()=>{const signal={phaseOffset:7.5};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,8),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,11),'red');assert.equal(getAhvazTrafficSignalPhase(signal,28.5),'green');});

test('player vehicle cannot cross a red or amber stop line',()=>{
 assert.equal(getAhvazSignalMovementLimit(8,2,'red'),2);
 assert.ok(Math.abs(getAhvazSignalMovementLimit(4,2,'red')-0.6)<1e-12);
 assert.equal(getAhvazSignalMovementLimit(2,2,'red'),0);
 assert.ok(Math.abs(getAhvazSignalMovementLimit(4,2,'amber')-0.6)<1e-12);
});
test('player vehicle proceeds on green',()=>{
 assert.equal(getAhvazSignalMovementLimit(2,2,'green'),2);
});

test('opposing approaches at one controller receive alternating right-of-way',()=>{
 const signal={phaseOffset:0,axisX:1,axisZ:0};
 assert.equal(getAhvazTrafficSignalPhase(signal,0,{x:1,z:0}),'green');
 assert.equal(getAhvazTrafficSignalPhase(signal,0,{x:0,z:1}),'red');
 assert.equal(getAhvazTrafficSignalPhase(signal,15,{x:1,z:0}),'amber');
 assert.equal(getAhvazTrafficSignalPhase(signal,18,{x:1,z:0}),'red');
 assert.equal(getAhvazTrafficSignalPhase(signal,18,{x:0,z:1}),'green');
 assert.equal(getAhvazTrafficSignalPhase(signal,33,{x:0,z:1}),'amber');
});
test('nearby mapped signal heads share a deterministic junction controller',()=>{
 const input=[{id:'a',x:10,z:10,axisX:1,axisZ:0},{id:'b',x:18,z:12,axisX:0,axisZ:1},{id:'c',x:100,z:100,axisX:1,axisZ:0}];
 const grouped=synchronizeTrafficSignalControllers(input);
 assert.equal(grouped[0].controllerId,grouped[1].controllerId);
 assert.equal(grouped[0].phaseOffset,grouped[1].phaseOffset);
 assert.notEqual(grouped[0].controllerId,grouped[2].controllerId);
 assert.deepEqual(grouped,synchronizeTrafficSignalControllers(input));
 const separated=synchronizeTrafficSignalControllers([{id:'a',x:10,z:10,axisX:1,axisZ:0},{id:'d',x:33,z:12,axisX:1,axisZ:0}]);
 assert.notEqual(separated[0].controllerId,separated[1].controllerId);
});
