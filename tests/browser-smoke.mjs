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
  await page.waitForFunction(
    () => document.querySelector('#notice')?.textContent.includes('نقشه OSM فعال'),
    null,
    { timeout: 75000 }
  );
  const state = await page.evaluate(() => ({
    title: document.title,
    canvas: Boolean(document.querySelector('#game canvas')),
    mapStatus: document.querySelector('#notice')?.textContent || '',
    mapPanel: document.querySelector('#district')?.textContent || ''
  }));
  if (!state.canvas || !state.mapStatus.includes('نقشه OSM فعال')) {
    throw new Error('The live game canvas or OSM map did not become ready: ' + JSON.stringify(state));
  }
  if (pageErrors.length) throw new Error('Browser page errors: ' + pageErrors.join(' | '));
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/ahvaz-life-smoke.png' });
  console.log('AHVAZ LIFE browser smoke passed:', JSON.stringify(state));
} finally {
  await browser.close();
}
