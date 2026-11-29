import test from 'node:test';
import assert from 'node:assert/strict';
import { createLifeState, purchaseItem } from '../src/systems/life-simulation.js';

test('new save initializes a separate motorcycle slot and fuel tank', () => {
  const state = createLifeState({ money: 5000000 });
  assert.equal(state.vehicle.motorcycleOwned, false);
  assert.equal(state.vehicle.motorcycleFuel, 100);
  assert.equal(state.inMotorcycle, false);
});

test('player can purchase a motorcycle and receives a full tank', () => {
  const state = createLifeState({ money: 5000000 });
  const result = purchaseItem(state, 'motorcycle');
  assert.equal(result.ok, true);
  assert.equal(state.vehicle.motorcycleOwned, true);
  assert.equal(state.vehicle.motorcycleFuel, 100);
  assert.equal(state.money, 500000);
});

test('motorcycle purchase rejects insufficient funds and duplicate ownership', () => {
  const poor = createLifeState({ money: 1000 });
  assert.equal(purchaseItem(poor, 'motorcycle').ok, false);
  const owner = createLifeState({ money: 5000000, vehicle: { motorcycleOwned: true } });
  assert.equal(purchaseItem(owner, 'motorcycle').ok, false);
});
