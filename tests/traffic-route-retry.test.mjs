import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTrafficRetry } from '../src/systems/traffic-ai.js';

test('traffic route retry waits until its cooldown expires', () => {
  const agent = { retryIn: 5 };

  assert.equal(advanceTrafficRetry(agent, 2), false);
  assert.equal(agent.retryIn, 3);
  assert.equal(advanceTrafficRetry(agent, 2.5), false);
  assert.equal(agent.retryIn, 0.5);
  assert.equal(advanceTrafficRetry(agent, 1), true);
  assert.equal(agent.retryIn, 0);
});

test('traffic route retry clamps elapsed time and ignores invalid timers', () => {
  const agent = { retryIn: 1 };

  assert.equal(advanceTrafficRetry(agent, -3), false);
  assert.equal(agent.retryIn, 1);
  assert.equal(advanceTrafficRetry(agent, 4), true);
  assert.equal(agent.retryIn, 0);
  assert.equal(advanceTrafficRetry({ retryIn: null }, 4), false);
  assert.equal(advanceTrafficRetry(null, 4), false);
});
