// Chunked point-of-interest data for the 20km x 20km AHVAZ LIFE world.
export const AHVAZ_PLACE_CONFIG = Object.freeze({
  schema: 'ahvaz-places-v1',
  center: Object.freeze({ lon: 48.6842, lat: 31.31901 }),
  worldSizeMeters: 20000,
  chunkSizeMeters: 1000
});

const POI_KEYS = Object.freeze([
  'shop','amenity','office','craft','tourism','healthcare',
  'leisure','historic','public_transport','emergency'
]);
const RETAINED_TAGS = Object.freeze([
  ...POI_KEYS,'name','name:fa','brand','operator','addr:street',
  'addr:housenumber','addr:city','cuisine','opening_hours','wheelchair'
]);

export function projectAhvazPlaceCoordinate(coord, center = AHVAZ_PLACE_CONFIG.center) {
  if (!Array.isArray(coord) || coord.length < 2 || !Number.isFinite(coord[0]) || !Number.isFinite(coord[1])) {
    throw new TypeError('A finite [longitude, latitude] coordinate is required.');
  }
  const metersPerLat = 111320;
  const metersPerLon = metersPerLat * Math.cos(center.lat * Math.PI / 180);
  return { x: (coord[0] - center.lon) * metersPerLon, z: (coord[1] - center.lat) * metersPerLat };
}

export function getAhvazPlaceChunkKey(x, z) {
  if (!Number.isInteger(x) || !Number.isInteger(z)) throw new TypeError('Chunk coordinates must be integers.');
  return x + ':' + z;
}

export function getAhvazPlaceChunk(x, z, options = {}) {
  const world = options.worldSizeMeters ?? AHVAZ_PLACE_CONFIG.worldSizeMeters;
  const size = options.chunkSizeMeters ?? AHVAZ_PLACE_CONFIG.chunkSizeMeters;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(world) || world <= 0 || !Number.isFinite(size) || size <= 0) return null;
  const half = world / 2;
  if (x < -half || x >= half || z < -half || z >= half) return null;
  return { x: Math.floor(x / size), z: Math.floor(z / size) };
}

export function hasAhvazPlaceTags(tags = {}) {
  return POI_KEYS.some(key => {
    const value = tags[key];
    return value !== undefined && value !== null && String(value).trim() !== '' && String(value).toLowerCase() !== 'no';
  });
}

export function getAhvazPlaceKind(tags = {}) {
  for (const key of POI_KEYS) {
    const value = tags[key];
    if (value !== undefined && value !== null && String(value).trim() !== '' && String(value).toLowerCase() !== 'no') {
      return { key, value: String(value) };
    }
  }
  return { key: 'place', value: 'unknown' };
}

export function cleanAhvazPlaceTags(tags = {}) {
  const clean = {};
  for (const key of RETAINED_TAGS) {
    const value = tags[key];
    if (value === undefined || value === null) continue;
    const text = String(value).trim();
    if (text && text.length <= 120) clean[key] = text;
  }
  return clean;
}
