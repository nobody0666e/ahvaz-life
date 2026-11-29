// Interactive real-world Ahvaz map built with MapLibre GL JS and OpenFreeMap vector tiles.
// Map data: © OpenStreetMap contributors, ODbL 1.0. MapLibre GL JS: BSD-3-Clause.
export const AHVAZ_MAP_CENTER = Object.freeze({ lon: 48.6842, lat: 31.31901 });
// Landmark coordinates are geographic reference points, not fabricated building footprints.
// White Bridge: 31.3196, 48.6818; Black Bridge: 31.3328, 48.6802.
export const AHVAZ_LANDMARKS = Object.freeze([
  Object.freeze({ id: 'white-bridge', name: 'پل سفید اهواز', lat: 31.3196, lon: 48.6818, color: '#f3eee0', description: 'پل تاریخی روی رود کارون' }),
  Object.freeze({ id: 'black-bridge', name: 'پل سیاه اهواز', lat: 31.3328, lon: 48.6802, color: '#26313a', description: 'پل سیاه راه‌آهن' })
]);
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
    center: [48.6842, 31.31901],
    zoom: 11.8, pitch: 28, bearing: -12, maxPitch: 70,
    antialias: true, attributionControl: true
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  const marker = new maplibregl.Marker({ color: '#e7ad4d' })
    .setLngLat(worldToAhvazLngLat(playerPosition.x, playerPosition.z))
    .setPopup(new maplibregl.Popup({ offset: 24 }).setText('موقعیت بازیکن'))
    .addTo(map);
  const landmarkMarkers = AHVAZ_LANDMARKS.map(landmark => new maplibregl.Marker({ color: landmark.color })
    .setLngLat([landmark.lon, landmark.lat])
    .setPopup(new maplibregl.Popup({ offset: 22 }).setText(landmark.name + ' · ' + landmark.description))
    .addTo(map));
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
    onStatus('نقشهٔ اهواز آماده است؛ ساختمان‌ها و خیابان‌ها به‌همراه نشانگر پل سفید و پل سیاه نمایش داده شدند.');
  });
  map.on('error', event => {
    if (event?.error) onStatus('در حال بارگذاری نقشهٔ اهواز؛ بعضی کاشی‌ها ممکن است دیر برسند.');
  });
  return {
    map,
    resize() { map.resize(); },
    setPlayerPosition(x, z) { marker.setLngLat(worldToAhvazLngLat(x, z)); },
    fitLandmarks() { map.fitBounds([[48.5795, 31.2292], [48.7889, 31.4088]], { padding: 48, maxZoom: 12.1, duration: 650 }); },
    destroy() { landmarkMarkers.forEach(item => item.remove()); marker.remove(); map.remove(); }
  };
}
