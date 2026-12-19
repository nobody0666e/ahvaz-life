// Deterministic procedural architecture catalogue for Ahvaz Life.
// 500,000 building combinations are composed from authored design dimensions;
// 300 residential house archetypes are addressable as stable, distinct types.
const BUILDING_AXES = Object.freeze({
  categories: ['residential','apartments','office','retail','hospitality','education','healthcare','industrial','civic','recreation'],
  massing: ['compact','courtyard','linear','L-shaped','U-shaped','tower','podium','terraced','corner','mixed-use'],
  facade: ['warm-brick','limestone','plaster','glass-curtain','shade-screen','arched','modern-concrete','tile','metal-panel','heritage'],
  roof: ['flat-parapet','terrace','screened-mechanical','green-roof','clerestory','pitched','stepped','solar-canopy','courtyard','mixed'],
  materialSet: ['sandstone','cream-stucco','terracotta','cool-concrete','blue-glass'],
  detailSet: ['balcony-rich','deep-recess','sunshade','ornamental','minimal','shopfront','loggia','perforated','corner-bay','mixed-detail']
});
const HOUSE_AXES = Object.freeze({
  plan: ['compact-courtyard','linear-family','L-courtyard','U-courtyard','split-level','atrium','narrow-urban','wide-family','corner-villa','two-wing'],
  facade: ['southern-modern','brick-and-stone','traditional-iranian','minimal-plaster','arched-veranda','contemporary-shade'],
  roof: ['flat-parapet','terrace-garden','pergola','solar-canopy','stepped-roof']
});
const PALETTES = [
  { wall: 0xe7d9c4, floor: 0xb9a58b, trim: 0x8c6547, fabric: 0x687f85 },
  { wall: 0xd8d0c1, floor: 0x9d8a73, trim: 0x594b40, fabric: 0x8a6c58 },
  { wall: 0xe8dfd0, floor: 0xc3b9a7, trim: 0x9b7656, fabric: 0x68755f },
  { wall: 0xd5d9d5, floor: 0xaaa99e, trim: 0x59666a, fabric: 0x6d8290 },
  { wall: 0xe4d2bd, floor: 0xb38b6b, trim: 0x75513c, fabric: 0x9a6f5c }
];
function hashString(value) {
  let hash = 2166136261;
  for (const char of String(value ?? 'ahvaz-life')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function decode(index, axes) {
  let value = index;
  const result = {};
  for (const [key, choices] of Object.entries(axes)) {
    result[key] = choices[value % choices.length];
    value = Math.floor(value / choices.length);
  }
  return result;
}
export const AHVAZ_BUILDING_VARIANT_COUNT = 500000;
export const AHVAZ_HOUSE_ARCHETYPE_COUNT = 300;
export const AHVAZ_BUILDING_ARCHITECTURE_AXES = BUILDING_AXES;
export const AHVAZ_HOUSE_ARCHITECTURE_AXES = HOUSE_AXES;
export function getBuildingArchetype(building = {}) {
  const tags = building.tags || {};
  const rawKind = String(tags.building || tags.amenity || tags.shop || 'residential').toLowerCase();
  const residential = ['house','detached','semidetached_house','terrace','bungalow','residential','apartments','houseboat'].includes(rawKind);
  const seed = hashString(building.id ?? JSON.stringify(building.points || []));
  if (residential) {
    const houseType = seed % AHVAZ_HOUSE_ARCHETYPE_COUNT;
    const plan = decode(houseType, HOUSE_AXES);
    const palette = PALETTES[Math.floor(seed / 17) % PALETTES.length];
    return Object.freeze({
      kind: 'house', variantId: 'HOUSE-' + String(houseType + 1).padStart(3, '0'),
      houseType, houseTypeCount: AHVAZ_HOUSE_ARCHETYPE_COUNT, ...plan, palette,
      quality: 'ultra', detailTier: 4, seed
    });
  }
  const variant = seed % AHVAZ_BUILDING_VARIANT_COUNT;
  const design = decode(variant, BUILDING_AXES);
  const palette = PALETTES[Math.floor(seed / 29) % PALETTES.length];
  return Object.freeze({
    kind: 'building', variantId: 'BLDG-' + String(variant + 1).padStart(6, '0'),
    variant, variantCount: AHVAZ_BUILDING_VARIANT_COUNT, ...design, palette,
    quality: 'ultra', detailTier: 4, seed
  });
}
export function getBuildingQualityProfile(archetype = {}) {
  return Object.freeze({
    geometry: 'high-detail',
    interior: true,
    furnishing: 'room-specific',
    facadeDetails: true,
    materialLayers: true,
    interactiveProps: true,
    shadowCasting: true,
    lod: ['hero','near','mid','far'],
    detailTier: Math.max(1, Math.min(4, Number(archetype.detailTier) || 4))
  });
}
