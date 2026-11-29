import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CHARACTER_PROFILE,
  deriveCharacterFromPrompt,
  normalizeCharacterProfile,
  validateCharacterReferenceImage
} from '../src/systems/character-studio.js';

test('normalizes character profiles and clamps supported rig values', () => {
  const profile = normalizeCharacterProfile({ bodyType: 'feminine', height: 2.8, build: 0.1, seed: 12 });
  assert.equal(profile.bodyType, 'feminine');
  assert.equal(profile.height, 2);
  assert.equal(profile.build, 0.75);
  assert.equal(profile.seed, 12);
});

test('interprets supported gender, build and height hints from Persian prompt text', () => {
  const profile = deriveCharacterFromPrompt('یک شخصیت زن با قد ۱۷۰ سانت و اندام ظریف', DEFAULT_CHARACTER_PROFILE);
  assert.equal(profile.bodyType, 'feminine');
  assert.equal(profile.height, 1.7);
  assert.equal(profile.build, 0.88);
});

test('uses a stable seed for the same prompt', () => {
  const first = deriveCharacterFromPrompt('مرد با لباس مشکی');
  const second = deriveCharacterFromPrompt('مرد با لباس مشکی');
  assert.equal(first.seed, second.seed);
});

test('accepts only small supported image reference files', () => {
  assert.deepEqual(validateCharacterReferenceImage({ type: 'image/png', size: 1024 }), { ok: true });
  assert.equal(validateCharacterReferenceImage({ type: 'image/gif', size: 1024 }).reason, 'unsupported-type');
  assert.equal(validateCharacterReferenceImage({ type: 'image/jpeg', size: 9 * 1024 * 1024 }).reason, 'invalid-size');
});
