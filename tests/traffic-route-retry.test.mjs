import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTrafficRetry, normalizeTrafficDelta } from '../src/systems/traffic-ai.js';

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

test('traffic frame delta rejects invalid values without changing long valid cooldowns', () => {
  assert.equal(normalizeTrafficDelta(NaN), 0);
  assert.equal(normalizeTrafficDelta(Infinity), 0);
  assert.equal(normalizeTrafficDelta(-0.1), 0);
  assert.equal(normalizeTrafficDelta(0), 0);
  assert.equal(normalizeTrafficDelta(0.016), 0.016);
  assert.equal(normalizeTrafficDelta(2), 2);

  const agent = { retryIn: 5 };
  assert.equal(advanceTrafficRetry(agent, NaN), false);
  assert.equal(agent.retryIn, 5);
  assert.equal(advanceTrafficRetry(agent, 2), false);
  assert.equal(agent.retryIn, 3);
});
