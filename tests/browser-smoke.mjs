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

  // Verify the generated OSM road and building datasets and player-start chunks.
  await page.waitForFunction(() => {
    const roads = window.__AHVAZ_ROAD_NETWORK__;
    return roads?.status === 'ready'
      && roads.worldSizeMeters === 20000
      && roads.chunkSizeMeters === 1000
      && roads.ways >= 1000
      && roads.segments >= 1000
      && roads.chunks >= 1
      && roads.centerChunk === '0:0';
  }, null, { timeout: 90000 });

  await page.waitForFunction(() => {
    const collision = window.__AHVAZ_COLLISION_WORLD__;
    return collision?.status === 'ready' && collision.footprints > 0;
  }, null, { timeout: 30000 });

  await page.waitForFunction(() => {
    const places = window.__AHVAZ_PLACE_NETWORK__;
    return places?.status === 'ready' || places?.status === 'unavailable';
  }, null, { timeout: 30000 });

  await page.waitForFunction(() => {
    const buildings = window.__AHVAZ_BUILDING_NETWORK__;
    return buildings?.status === 'ready'
      && buildings.worldSizeMeters === 20000
      && buildings.chunkSizeMeters === 1000
      && buildings.footprints >= 1000
      && buildings.chunks >= 1
      && buildings.centerChunk === '0:0';
  }, null, { timeout: 90000 });

  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ahvaz-life-road-network.png' });

  // Verify the separate interactive city map still works.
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
    mapCenter: window.__AHVAZ_CITY_MAP__?.getCenter().toArray(),
    roadNetwork: window.__AHVAZ_ROAD_NETWORK__ || null,
    buildingNetwork: window.__AHVAZ_BUILDING_NETWORK__ || null,
    placeNetwork: window.__AHVAZ_PLACE_NETWORK__ || null,
    collisionWorld: window.__AHVAZ_COLLISION_WORLD__ || null
  }));

  if (!state.gameCanvas || !state.mapCanvas || !state.mapLoaded
      || state.collisionWorld?.status !== 'ready' || state.collisionWorld?.footprints < 1
      || state.roadNetwork?.status !== 'ready'
      || state.roadNetwork?.worldSizeMeters !== 20000
      || state.roadNetwork?.ways < 1000
      || state.roadNetwork?.segments < 1000
      || state.roadNetwork?.centerChunk !== '0:0'
      || state.buildingNetwork?.status !== 'ready'
      || state.buildingNetwork?.footprints < 1000
      || state.buildingNetwork?.centerChunk !== '0:0') {
    throw new Error('Game, road network, or interactive map did not become ready: ' + JSON.stringify(state));
  }

  if (state.placeNetwork?.status === 'ready' && state.placeNetwork.pois < 10) {
    throw new Error('Offline place dataset was marked ready but contains too few POIs: ' + JSON.stringify(state.placeNetwork));
  }

  await page.screenshot({ path: 'artifacts/ahvaz-life-smoke.png' });
  console.log('AHVAZ LIFE road and building network browser smoke passed:', JSON.stringify(state));
} finally {
  await browser.close();
}
