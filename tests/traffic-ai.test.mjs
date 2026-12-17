import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazTrafficSignalPhase, getAhvazSignalMovementLimit } from '../src/systems/traffic-ai.js';
test('mapped signal phases cycle green, amber, then red',()=>{const signal={phaseOffset:0};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,15),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,18),'red');assert.equal(getAhvazTrafficSignalPhase(signal,30),'green');});
test('signal offsets are deterministic and wrap across cycles',()=>{const signal={phaseOffset:7.5};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,8),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,11),'red');assert.equal(getAhvazTrafficSignalPhase(signal,22.5),'green');});

test('player vehicle cannot cross a red or amber stop line',()=>{
 assert.equal(getAhvazSignalMovementLimit(8,2,'red'),2);
 assert.equal(getAhvazSignalMovementLimit(4,2,'red'),0.6);
 assert.equal(getAhvazSignalMovementLimit(2,2,'red'),0);
 assert.equal(getAhvazSignalMovementLimit(4,2,'amber'),0.6);
});
test('player vehicle proceeds on green',()=>{
 assert.equal(getAhvazSignalMovementLimit(2,2,'green'),2);
});
