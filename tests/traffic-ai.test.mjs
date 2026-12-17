import test from 'node:test';
import assert from 'node:assert/strict';
import { getAhvazTrafficSignalPhase } from '../src/systems/traffic-ai.js';
test('mapped signal phases cycle green, amber, then red',()=>{const signal={phaseOffset:0};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,15),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,18),'red');assert.equal(getAhvazTrafficSignalPhase(signal,30),'green');});
test('signal offsets are deterministic and wrap across cycles',()=>{const signal={phaseOffset:7.5};assert.equal(getAhvazTrafficSignalPhase(signal,0),'green');assert.equal(getAhvazTrafficSignalPhase(signal,8),'amber');assert.equal(getAhvazTrafficSignalPhase(signal,11),'red');assert.equal(getAhvazTrafficSignalPhase(signal,22.5),'green');});
