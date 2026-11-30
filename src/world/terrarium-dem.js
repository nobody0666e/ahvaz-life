// Real elevation sampling from AWS Terrain Tiles (Terrarium encoding).
// Local X/Z coordinates match AHVAZ_ROAD_DATA_CONFIG: X east, Z north.
import { AHVAZ_ROAD_DATA_CONFIG } from './ahvaz-road-data.js';

const TILE_SIZE = 256;
const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';

export function terrariumElevation(red, green, blue) {
  return red * 256 + green + blue / 256 - 32768;
}

export function lonLatToTerrariumPixel(lon, lat, zoom = 12) {
  if (![lon, lat, zoom].every(Number.isFinite) || zoom < 0 || zoom > 22) {
    throw new RangeError('Longitude, latitude and zoom must be valid finite values.');
  }
  const boundedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const scale = 2 ** zoom;
  const x = (lon + 180) / 360 * scale;
  const sin = Math.sin(boundedLat * Math.PI / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  const tileX = Math.floor(x), tileY = Math.floor(y);
  return {
    tileX, tileY,
    pixelX: Math.min(TILE_SIZE - 1, Math.floor((x - tileX) * TILE_SIZE)),
    pixelY: Math.min(TILE_SIZE - 1, Math.floor((y - tileY) * TILE_SIZE))
  };
}

export function localAhvazToLonLat(x, z, center = AHVAZ_ROAD_DATA_CONFIG.center) {
  if (![x, z, center?.lon, center?.lat].every(Number.isFinite)) {
    throw new TypeError('Local coordinates and map center must be finite.');
  }
  const latitude = center.lat + z / 111320;
  const longitude = center.lon + x / (111320 * Math.cos(center.lat * Math.PI / 180));
  return { lon: longitude, lat: latitude };
}

export async function loadAhvazTerrariumHeightGrid({
  widthMeters = AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters,
  depthMeters = AHVAZ_ROAD_DATA_CONFIG.worldSizeMeters,
  columns = 257,
  rows = 257,
  zoom = 12,
  fetchImpl = globalThis.fetch,
  bitmapFactory = globalThis.createImageBitmap,
  canvasFactory = () => {
    const canvas = document.createElement('canvas');
    canvas.width = TILE_SIZE;
    canvas.height = TILE_SIZE;
    return canvas;
  },
  center = AHVAZ_ROAD_DATA_CONFIG.center,
  onProgress = () => {}
} = {}) {
  if (![widthMeters, depthMeters].every(v => Number.isFinite(v) && v > 0) ||
      !Number.isInteger(columns) || columns < 2 || !Number.isInteger(rows) || rows < 2) {
    throw new RangeError('Terrain dimensions must be positive and the grid must be at least 2 by 2.');
  }
  if (typeof fetchImpl !== 'function' || typeof bitmapFactory !== 'function') {
    throw new Error('This browser does not support fetching and decoding terrain tiles.');
  }

  const positions = [];
  const needed = new Map();
  for (let row = 0; row < rows; row++) {
    const z = -depthMeters / 2 + row * depthMeters / (rows - 1);
    for (let column = 0; column < columns; column++) {
      const x = -widthMeters / 2 + column * widthMeters / (columns - 1);
      const { lon, lat } = localAhvazToLonLat(x, z, center);
      const pixel = lonLatToTerrariumPixel(lon, lat, zoom);
      positions.push({ x, z, ...pixel });
      const key = pixel.tileX + '/' + pixel.tileY;
      if (!needed.has(key)) needed.set(key, { x: pixel.tileX, y: pixel.tileY });
    }
  }

  const tiles = new Map();
  let completed = 0;
  await Promise.all([...needed].map(async ([key, tile]) => {
    const response = await fetchImpl(`${TERRARIUM_URL}/${zoom}/${tile.x}/${tile.y}.png`, { mode: 'cors' });
    if (!response.ok) throw new Error(`Terrain tile request failed (${response.status}): ${key}`);
    const bitmap = await bitmapFactory(await response.blob());
    const canvas = canvasFactory();
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not create a canvas context for terrain decoding.');
    context.drawImage(bitmap, 0, 0, TILE_SIZE, TILE_SIZE);
    if (typeof bitmap.close === 'function') bitmap.close();
    const rgba = context.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
    tiles.set(key, rgba);
    completed++;
    onProgress({ completed, total: needed.size });
  }));

  const heights = new Float32Array(columns * rows);
  for (let index = 0; index < positions.length; index++) {
    const p = positions[index];
    const rgba = tiles.get(p.tileX + '/' + p.tileY);
    const pixelIndex = (p.pixelY * TILE_SIZE + p.pixelX) * 4;
    heights[index] = terrariumElevation(rgba[pixelIndex], rgba[pixelIndex + 1], rgba[pixelIndex + 2]);
  }

  return {
    schema: 'ahvaz-terrarium-dem-v1',
    source: 'AWS Terrain Tiles / Terrarium',
    zoom, columns, rows, heights,
    originX: -widthMeters / 2,
    originZ: -depthMeters / 2,
    spacingX: widthMeters / (columns - 1),
    spacingZ: depthMeters / (rows - 1),
    center: { ...center },
    tileCount: needed.size
  };
}
