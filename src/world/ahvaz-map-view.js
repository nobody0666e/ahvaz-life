// Interactive real-world Ahvaz map built with MapLibre GL JS and OpenFreeMap vector tiles.
// Map data: © OpenStreetMap contributors, ODbL 1.0. MapLibre GL JS: BSD-3-Clause.
export const AHVAZ_MAP_CENTER = Object.freeze({ lon: 48.6842, lat: 31.31901 });
export const AHVAZ_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const MAPLIBRE_MODULE = 'https://esm.sh/maplibre-gl@5.6.2';

export function worldToAhvazLngLat(x, z, center = AHVAZ_MAP_CENTER) {
  const metersPerLat = 111320;
  const metersPerLon = metersPerLat * Math.cos(center.lat * Math.PI / 180);
  return [center.lon + x / metersPerLon, center.lat + z / metersPerLat];
}

export async function createAhvazMapView({ container, playerPosition = { x: 0, z: 0 }, onStatus = () => {} }) {
  if (!container) throw new Error('A map container is required.');
  const imported = await import(MAPLIBRE_MODULE);
  const maplibregl = imported.default || imported;
  const map = new maplibregl.Map({
    container, style: AHVAZ_MAP_STYLE,
    center: [AHVAZ_MAP_CENTER.lon, AHVAZ_MAP_CENTER.lat],
    zoom: 14.2, pitch: 55, bearing: -18, maxPitch: 70,
    antialias: true, attributionControl: true
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  const marker = new maplibregl.Marker({ color: '#e7ad4d' })
    .setLngLat(worldToAhvazLngLat(playerPosition.x, playerPosition.z))
    .setPopup(new maplibregl.Popup({ offset: 24 }).setText('موقعیت بازیکن'))
    .addTo(map);
  map.on('load', () => {
    const style = map.getStyle();
    const sourceId = style.sources?.openmaptiles ? 'openmaptiles' : Object.keys(style.sources || {}).find(id => style.sources[id]?.type === 'vector');
    const labelLayer = (style.layers || []).find(layer => layer.type === 'symbol');
    if (sourceId && !map.getLayer('ahvaz-life-3d-buildings')) {
      map.addLayer({
        id: 'ahvaz-life-3d-buildings', source: sourceId,
        'source-layer': 'building', type: 'fill-extrusion', minzoom: 13,
        paint: {
          'fill-extrusion-color': ['coalesce', ['get', 'render_color'], '#c9bca6'],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.88
        }
      }, labelLayer?.id);
    }
    onStatus('نقشهٔ تعاملی اهواز آماده است؛ ساختمان‌های سه‌بعدی و خیابان‌ها بارگذاری شدند.');
  });
  map.on('error', event => {
    if (event?.error) onStatus('در حال بارگذاری نقشهٔ اهواز؛ بعضی کاشی‌ها ممکن است دیر برسند.');
  });
  return {
    map,
    resize() { map.resize(); },
    setPlayerPosition(x, z) { marker.setLngLat(worldToAhvazLngLat(x, z)); },
    destroy() { marker.remove(); map.remove(); }
  };
}
