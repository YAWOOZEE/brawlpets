// The Safari map look: the real streets, in Brawl Pets colours. Layers follow the OpenMapTiles names.
const DAY = { land: '#8fd694', park: '#5fc27a', wood: '#3fa566', sand: '#f3dc9a', built: '#b5dfa5', water: '#46b8ee', shore: '#c9f1ff', road: '#fff6df', casing: '#6db47e', big: '#ffd873', path: '#f2e2b0', b: '#c9b8f2', bt: '#efe6ff', text: '#3a2f7a', halo: '#ffffff', fog: '#bfe6ff', sky: '#6cc3ff' };
const NIGHT = { land: '#2b2560', park: '#28456b', wood: '#1f3a5c', sand: '#4b3f73', built: '#30296b', water: '#1c66b0', shore: '#4a9be0', road: '#6a5cc0', casing: '#1b1645', big: '#a07bff', path: '#544a9a', b: '#473c96', bt: '#6b5cd0', text: '#e9e3ff', halo: '#1b1645', fog: '#2a2160', sky: '#15103a' };
export function mapStyle(tiles, fonts, night) {
  const c = night ? NIGHT : DAY, src = { source: 'm' }, poly = ['==', ['geometry-type'], 'Polygon'];
  const wide = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 14, a, 19, b];
  const cls = (...k) => ['match', ['get', 'class'], k, true, false];
  const fill = (id, layer, color, filter) => ({ id, type: 'fill', ...src, 'source-layer': layer, ...(filter ? { filter } : {}), paint: { 'fill-color': color } });
  const road = (id, color, a, b, filter, extra = {}) => ({ id, type: 'line', ...src, 'source-layer': 'transportation', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': wide(a, b), ...extra } });
  const small = cls('minor', 'service', 'track', 'busway'), big = cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary'), path = cls('path', 'pedestrian');
  return {
    version: 8, ...(fonts ? { glyphs: fonts } : {}),
    sources: tiles ? { m: { type: 'vector', tiles: [tiles], minzoom: 0, maxzoom: 14, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } } : {},
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': c.land } }, ...(!tiles ? [] : [
      fill('built', 'landuse', c.built, cls('residential', 'commercial', 'retail', 'industrial')),
      fill('grass', 'landcover', c.park, cls('grass', 'farmland', 'wetland')), fill('wood', 'landcover', c.wood, cls('wood')), fill('sand', 'landcover', c.sand, cls('sand')),
      fill('pitch', 'landuse', c.park, cls('pitch', 'playground', 'stadium', 'zoo')),
      { ...fill('water', 'water', c.water), paint: { 'fill-color': c.water } },
      { id: 'shore', type: 'line', ...src, 'source-layer': 'water', paint: { 'line-color': c.shore, 'line-width': wide(1, 6), 'line-opacity': .8 } },
      { id: 'river', type: 'line', ...src, 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': wide(1.5, 9) } },
      road('path', c.path, 1.2, 9, path, { 'line-dasharray': [1.4, 1.1] }),
      road('small-c', c.casing, 4, 40, small), road('big-c', c.casing, 7, 62, big), road('small', c.road, 2.6, 32, small), road('big', c.big, 5, 52, big),
      { id: 'build', type: 'fill-extrusion', ...src, 'source-layer': 'building', minzoom: 14, filter: poly, paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 4, c.b, 40, c.bt], 'fill-extrusion-height': ['min', ['*', ['coalesce', ['get', 'render_height'], 6], .55], 26], 'fill-extrusion-opacity': .82 } },
      ...(fonts ? [{ id: 'names', type: 'symbol', ...src, 'source-layer': 'transportation_name', minzoom: 15, layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } }] : []),
    ])],
  };
}
