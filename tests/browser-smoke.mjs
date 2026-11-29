import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = 'https://nobody0666e.github.io/ahvaz-life/';
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl']
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#game canvas', { timeout: 60000 });
  await page.waitForFunction(() => window.__AHVAZ_CITIZENS__?.ai === 'Yuka 0.7.8', null, { timeout: 45000 });
  await page.waitForFunction(() => window.__AHVAZ_TRAFFIC__?.engine === 'Yuka 0.7.8', null, { timeout: 45000 });
  await page.waitForFunction(() => window.__AHVAZ_GENERATED_ASSET__?.status === 'loaded', null, { timeout: 45000 });
  await page.waitForFunction(() => ['ready','empty','failed'].includes(window.__AHVAZ_OSM_WORLD__?.status), null, { timeout: 90000 });
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ahvaz-life-game-world.png' });
  await page.locator('[data-act="map"]').first().click();
  await page.waitForSelector('#cityMapModal.show', { timeout: 15000 });
  await page.waitForSelector('#cityMap canvas.maplibregl-canvas', { timeout: 45000 });
  await page.waitForFunction(() => window.__AHVAZ_CITY_MAP__?.loaded() === true, null, { timeout: 60000 });
  if (pageErrors.length) throw new Error('Browser page errors: ' + pageErrors.join(' | '));
  const state = await page.evaluate(() => ({
    title: document.title,
    gameCanvas: Boolean(document.querySelector('#game canvas')),
    mapCanvas: Boolean(document.querySelector('#cityMap canvas.maplibregl-canvas')),
    mapLoaded: window.__AHVAZ_CITY_MAP__?.loaded() === true,
    mapCenter: window.__AHVAZ_CITY_MAP__?.getCenter().toArray()
    ,generatedStreetAsset: window.__AHVAZ_GENERATED_ASSET__?.status || 'not-started',
    osmWorld: window.__AHVAZ_OSM_WORLD__ || { status: 'not-started' },
    citizens: window.__AHVAZ_CITIZENS__ ? { count: window.__AHVAZ_CITIZENS__.count, ai: window.__AHVAZ_CITIZENS__.ai, navigation: window.__AHVAZ_CITIZENS__.navigation, schedule: window.__AHVAZ_CITIZENS__.schedule, social: window.__AHVAZ_CITIZENS__.social, roadGraphNodes: window.__AHVAZ_CITIZENS__.roadGraphNodes || 0 } : null,
    traffic: window.__AHVAZ_TRAFFIC__ || null,
    collision: window.__AHVAZ_COLLISION_WORLD__ || null
  }));
  if (!state.gameCanvas || !state.mapCanvas || !state.mapLoaded || state.generatedStreetAsset !== 'loaded' || state.osmWorld.status !== 'ready' || state.osmWorld.roads < 1 || state.osmWorld.buildings < 1 || state.citizens?.ai !== 'Yuka 0.7.8' || state.citizens?.roadGraphNodes < 2 || !state.citizens?.navigation || !state.citizens?.schedule || state.traffic?.engine !== 'Yuka 0.7.8' || state.collision?.status !== 'ready' || state.collision?.footprints < 1) {
    throw new Error('The game or interactive 3D map did not become ready: ' + JSON.stringify(state));
  }
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ahvaz-life-smoke.png' });
  console.log('AHVAZ LIFE browser smoke passed:', JSON.stringify(state));
} finally {
  await browser.close();
}
