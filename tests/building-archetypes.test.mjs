import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AHVAZ_BUILDING_VARIANT_COUNT,
  AHVAZ_HOUSE_ARCHETYPE_COUNT,
  getBuildingArchetype,
  getBuildingQualityProfile
} from '../src/world/building-archetypes.js';

test('architecture catalogue exposes the requested 500,000 building variants', () => {
  assert.equal(AHVAZ_BUILDING_VARIANT_COUNT, 500000);
  const a = getBuildingArchetype({ id: 'commercial-001', tags: { building: 'commercial' } });
  const b = getBuildingArchetype({ id: 'commercial-002', tags: { building: 'commercial' } });
  assert.match(a.variantId, /^BLDG-\d{6}$/);
  assert.match(b.variantId, /^BLDG-\d{6}$/);
  assert.notEqual(a.variantId, b.variantId);
});

test('residential catalogue exposes 300 deterministic house archetypes', () => {
  assert.equal(AHVAZ_HOUSE_ARCHETYPE_COUNT, 300);
  const a = getBuildingArchetype({ id: 'house-001', tags: { building: 'house' } });
  const again = getBuildingArchetype({ id: 'house-001', tags: { building: 'house' } });
  assert.equal(a.kind, 'house');
  assert.match(a.variantId, /^HOUSE-\d{3}$/);
  assert.equal(a.variantId, again.variantId);
});

test('every archetype receives a high-detail interior and LOD quality profile', () => {
  const archetype = getBuildingArchetype({ id: 'villa-001', tags: { building: 'house' } });
  const quality = getBuildingQualityProfile(archetype);
  assert.equal(quality.interior, true);
  assert.equal(quality.furnishing, 'room-specific');
  assert.deepEqual(quality.lod, ['hero', 'near', 'mid', 'far']);
});
