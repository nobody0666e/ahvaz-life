import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const url = 'https://nobody0666e.github.io/ahvaz-life/';
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl']
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const pageErrors = [];
const browserDiagnostics = [];
page.on('pageerror', error => { pageErrors.push(error.message); browserDiagnostics.push('PAGE ERROR: '+error.stack); });
page.on('console', message => { if (message.type() === 'error') browserDiagnostics.push('CONSOLE ERROR: '+message.text()); });
page.on('requestfailed', request => browserDiagnostics.push('REQUEST FAILED: '+request.url()+' :: '+(request.failure()?.errorText||'unknown')));

try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  try {
    await page.waitForSelector('#game canvas', { timeout: 60000 });
  } catch (error) {
    await page.screenshot({ path: 'artifacts/ahvaz-life-startup-failure.png', fullPage: true }).catch(() => {});
    throw new Error('3D startup failed before canvas creation. '+browserDiagnostics.join('\n')+'\nPage title: '+await page.title()+'\nBody: '+(await page.locator('body').innerText()).slice(0,2500));
  }

  // Dismiss the branded loading screen before interacting with the game UI.
  await page.locator('#ahvazIntroEnter.ready').click({ timeout: 30000, noWaitAfter: true });
  await page.waitForSelector('#ahvazIntro', { state: 'detached', timeout: 10000 });
  await page.waitForFunction(() => window.renderer?.info?.render?.calls > 0 && window.scene?.children?.length > 5, null, { timeout: 15000 });

  // The main menu is a modal overlay; enter the city before testing map controls.
  await page.locator('#ahvazMenuContinue').click({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#ahvazMainMenu')?.hidden === true, null, { timeout: 10000 });

  // Verify the generated OSM road and building datasets and player-start chunks.
  await page.waitForFunction(() => {
    const roads = window.__AHVAZ_ROAD_NETWORK__;
    const player = window.__AHVAZ_PLAYER__?.position;
    const expectedCenter = player ? `${Math.floor(player.x / 1000)}:${Math.floor(player.z / 1000)}` : null;
    return roads?.status === 'ready'
      && roads.worldSizeMeters === 20000
      && roads.chunkSizeMeters === 1000
      && roads.ways >= 1000
      && roads.segments >= 1000
      && roads.chunks >= 1
      && roads.centerChunk === expectedCenter
      && roads.sidewalkQuads > 0
      && roads.curbQuads > 0
      && roads.streetLights > 0
      && roads.bridgeRails >= 0 && roads.bridgePiers >= 0;
  }, null, { timeout: 90000 });

  await page.waitForFunction(() => {
    const collision = window.__AHVAZ_COLLISION_WORLD__;
    return collision?.status === 'ready' && collision.footprints > 0;
  }, null, { timeout: 30000 });

  await page.waitForFunction(() => {
    const places = window.__AHVAZ_PLACE_NETWORK__;
    return places?.status === 'ready';
  }, null, { timeout: 30000 });

  await page.waitForFunction(() => window.__AHVAZ_BUILDING_INTERIORS__?.status === 'ready'
    && typeof window.__AHVAZ_BUILDING_INTERIORS__?.interact === 'function'
    && document.querySelector('#buildingActionButton'), null, { timeout: 30000 });

  // Exercise an inferred mapped entrance and verify the enter/exit round trip.
  const interiorResult = await page.evaluate(() => {
    const api = window.__AHVAZ_BUILDING_INTERIORS__;
    const player = window.__AHVAZ_PLAYER__;
    const original = player.position.clone();
    const doors = api.findEntrances?.() || [];
    if (!doors.length) return { skipped: true, reason: 'no-inferred-entrances' };
    player.position.set(doors[0].x, 0.2, doors[0].z);
    const outside = player.position.clone();
    const entered = api.interact();
    const inside = window.__AHVAZ_BUILDING_INTERIORS__?.active === true;
    const exited = inside ? api.interact() : false;
    const restored = player.position.distanceTo(outside) < 0.01;
    return { entered, inside, exited, restored };
  });
  if (!interiorResult.skipped && (!interiorResult.entered || !interiorResult.inside || !interiorResult.exited || !interiorResult.restored)) {
    throw new Error('Building interior enter/exit round trip failed: ' + JSON.stringify(interiorResult));
  }

  try {
    await page.waitForFunction(() => {
      const buildings = window.__AHVAZ_BUILDING_NETWORK__;
      const player = window.__AHVAZ_PLAYER__?.position;
      const expectedCenter = player ? `${Math.floor(player.x / 1000)}:${Math.floor(player.z / 1000)}` : null;
      return buildings?.status === 'ready'
        && buildings.worldSizeMeters === 20000
        && buildings.chunkSizeMeters === 1000
        && buildings.footprints >= 1000
        && buildings.chunks >= 1
        && buildings.centerChunk === expectedCenter
        && buildings.facadeWindowInstances > 0
        && buildings.facadeDoorInstances > 0
        && buildings.buildingMeshes > 100;
    }, null, { timeout: 90000 });
  } catch (error) {
    const diagnostics = await page.evaluate(() => ({
      player: window.__AHVAZ_PLAYER__?.position?.toArray?.() || null,
      roads: window.__AHVAZ_ROAD_NETWORK__ || null,
      buildings: window.__AHVAZ_BUILDING_NETWORK__ || null,
      collision: window.__AHVAZ_COLLISION_WORLD__ || null,
      renderer: window.renderer ? {
        size: [window.renderer.domElement.width, window.renderer.domElement.height],
        calls: window.renderer.info.render.calls,
        triangles: window.renderer.info.render.triangles
      } : null
    }));
    await mkdir('artifacts', { recursive: true });
    await page.screenshot({ path: 'artifacts/ahvaz-life-building-failure.png', fullPage: true }).catch(() => {});
    throw new Error('Mapped building stream did not meet visual readiness criteria: ' + JSON.stringify(diagnostics) + '\\n' + error.message + '\\n' + browserDiagnostics.join('\\n'));
  }

  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ahvaz-life-road-network.png' });

  // Verify the separate interactive city map still works.
  await page.locator('[data-act="map"]').first().evaluate(element => element.click());
  await page.waitForSelector('#cityMapModal.show', { timeout: 15000 });
  await page.waitForSelector('#cityMap canvas.maplibregl-canvas', { timeout: 45000 });
  await page.waitForFunction(() => window.__AHVAZ_CITY_MAP__?.loaded() === true, null, { timeout: 60000 });

  // Verify the named-citizen Gemma chat UI without downloading the model in CI.
  await page.locator('[data-act="closeMap"]').click();
  await page.locator('[data-act="people"]').first().evaluate(element => element.click());
  await page.getByRole('button', { name: /گفت‌وگو با آرمان/ }).click();
  await page.waitForSelector('#npcChatPanel', { state: 'visible', timeout: 10000 });
  const gemmaChatReady = await page.evaluate(() => ({
    model: window.__AHVAZ_GEMMA_NPC__?.model,
    status: window.__AHVAZ_GEMMA_NPC__?.status,
    loadButton: document.querySelector('#npcChatLoad')?.textContent || '',
    inputDisabled: document.querySelector('#npcChatInput')?.disabled
  }));
  if (gemmaChatReady.model !== 'onnx-community/gemma-3-1b-it-ONNX'
      || gemmaChatReady.status !== 'idle'
      || !gemmaChatReady.loadButton.includes('۸۶۰')
      || gemmaChatReady.inputDisabled !== true) {
    throw new Error('Gemma NPC chat UI is not ready for explicit model activation: ' + JSON.stringify(gemmaChatReady));
  }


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
    collisionWorld: window.__AHVAZ_COLLISION_WORLD__ || null,
    expectedCenterChunk: window.__AHVAZ_PLAYER__?.position ? `${Math.floor(window.__AHVAZ_PLAYER__.position.x / 1000)}:${Math.floor(window.__AHVAZ_PLAYER__.position.z / 1000)}` : null,
    gemmaNPC: window.__AHVAZ_GEMMA_NPC__ || null,
    environmentAssets: window.__AHVAZ_ENVIRONMENT_ASSETS__ || null
  }));

  if (!state.gameCanvas || !state.mapCanvas || !state.mapLoaded
      || state.collisionWorld?.status !== 'ready' || state.collisionWorld?.footprints < 1
      || state.roadNetwork?.status !== 'ready'
      || state.roadNetwork?.worldSizeMeters !== 20000
      || state.roadNetwork?.ways < 1000
      || state.roadNetwork?.segments < 1000
      || state.roadNetwork?.centerChunk !== state.expectedCenterChunk
      || state.roadNetwork?.sidewalkQuads < 1 || state.roadNetwork?.curbQuads < 1 || state.roadNetwork?.streetLights < 1
      || state.buildingNetwork?.status !== 'ready'
      || state.buildingNetwork?.footprints < 1000
      || state.buildingNetwork?.centerChunk !== state.expectedCenterChunk
      || state.buildingNetwork?.facadeWindowInstances < 1 || state.buildingNetwork?.facadeDoorInstances < 1 || state.buildingNetwork?.buildingMeshes < 1) {
    throw new Error('Game, road network, or interactive map did not become ready: ' + JSON.stringify(state));
  }

  if (state.placeNetwork?.status !== 'ready' || state.placeNetwork.pois < 10) {
    throw new Error('Offline place dataset was marked ready but contains too few POIs: ' + JSON.stringify(state.placeNetwork));
  }

  await page.screenshot({ path: 'artifacts/ahvaz-life-smoke.png' });
  console.log('AHVAZ LIFE road and building network browser smoke passed:', JSON.stringify(state));
} finally {
  await browser.close();
}
