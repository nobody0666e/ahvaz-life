import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getAhvazHeatState } from '../src/systems/ahvaz-heat.js';

test('Ahvaz summer afternoon is hotter than winter afternoon', () => {
  const summer = getAhvazHeatState({ hour: 15, dayOfYear: 200 });
  const winter = getAhvazHeatState({ hour: 15, dayOfYear: 15 });
  assert.ok(summer.airTemperatureC >= 44);
  assert.ok(summer.airTemperatureC > winter.airTemperatureC + 20);
  assert.equal(summer.heatLevel, 'extreme');
});

test('night air cools and direct solar exposure disappears', () => {
  const night = getAhvazHeatState({ hour: 3, dayOfYear: 200 });
  const afternoon = getAhvazHeatState({ hour: 15, dayOfYear: 200 });
  assert.equal(night.sunExposure, 0);
  assert.ok(night.airTemperatureC < afternoon.airTemperatureC);
  assert.equal(night.feelsLikeC, night.airTemperatureC);
});

test('shade lowers the modelled radiant heat load', () => {
  const hot = getAhvazHeatState({ hour: 14, dayOfYear: 200 });
  assert.ok(hot.shadedFeelsLikeC < hot.feelsLikeC);
  assert.equal(hot.shadeReliefC, 3.5);
});

test('shade does not create artificial cooling after sunset', () => {
  const night = getAhvazHeatState({ hour: 23, dayOfYear: 200 });
  assert.equal(night.sunExposure, 0);
  assert.equal(night.shadedFeelsLikeC, night.feelsLikeC);
  assert.equal(night.shadedFeelsLikeC, night.airTemperatureC);
  assert.equal(night.effectiveShadeReliefC, 0);
});

test('effective shade relief scales with sunlight exposure', () => {
  const dawn = getAhvazHeatState({ hour: 7, dayOfYear: 200 });
  const afternoon = getAhvazHeatState({ hour: 14, dayOfYear: 200 });
  assert.ok(dawn.effectiveShadeReliefC > 0);
  assert.ok(dawn.effectiveShadeReliefC < dawn.shadeReliefC);
  assert.ok(afternoon.effectiveShadeReliefC > dawn.effectiveShadeReliefC);
  assert.ok(afternoon.effectiveShadeReliefC <= afternoon.shadeReliefC);
});

test('calendar and clock values wrap deterministically', () => {
  const wrapped = getAhvazHeatState({ hour: 25, minute: 90, dayOfYear: 366 });
  const equivalent = getAhvazHeatState({ hour: 2, minute: 30, dayOfYear: 1 });
  assert.deepEqual(wrapped, equivalent);
});

test('heat model returns finite values and useful advice', () => {
  for (const hour of [0, 6, 12, 15, 23]) {
    const heat = getAhvazHeatState({ hour, dayOfYear: 172 });
    assert.ok(Number.isFinite(heat.airTemperatureC));
    assert.ok(Number.isFinite(heat.feelsLikeC));
    assert.ok(heat.advice.length > 0);
    assert.ok(['comfortable', 'elevated', 'high', 'extreme'].includes(heat.heatLevel));
  }
});

test('player phone weather is driven by the live Ahvaz game clock', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('import { getAhvazHeatState } from "./src/systems/ahvaz-heat.js";'));
  assert.ok(html.includes('id="phoneTemperature"'));
  assert.ok(html.includes('id="phoneWeatherAdvice"'));
  assert.ok(html.includes('getAhvazHeatState({hour:state.hour,minute:state.minute,dayOfYear})'));
  assert.ok(html.includes("temperature.textContent=heat.airTemperatureC+'°'"));
  assert.ok(html.includes('advice.textContent=heat.advice'));
});
