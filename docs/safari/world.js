// Pet Safari world: what lives where. Everything comes from the map square, the clock and a seed, so two phones
// standing in the same place see exactly the same wild pets, with nothing sent anywhere. No DOM here.
//
// The world is cut into zoom-18 map squares (~100-130 m wide). Each can hold one wild pet, which changes every
// `slotMin` minutes at its own moment. The real map (vector tiles) decides the habitat, the habitat decides the kinds.

export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; }
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- map maths ----------
export const Z = 18, TZ = 14;   // spawn squares, and the zoom of the map tiles they are looked up in
export function toWorld(lat, lng, z = Z) { const n = 2 ** z, s = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; }
export function toLatLng(x, y, z = Z) { const n = 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180]; }
export function dist(a, b) {   // metres between [lat, lng] points
  const k = Math.PI / 180, dy = (b[0] - a[0]) * k, dx = (b[1] - a[1]) * k * Math.cos((a[0] + b[0]) / 2 * k);
  return Math.sqrt(dx * dx + dy * dy) * 6371000;
}

// ---------- a tiny vector tile reader (just the layers we need) ----------
const WANT = new Set(['water', 'landcover', 'landuse', 'park', 'poi', 'waterway']);
export function readTile(buf) {
  const B = new Uint8Array(buf), dv = new DataView(B.buffer, B.byteOffset, B.byteLength), td = new TextDecoder();
  let p = 0;
  const vi = () => { let r = 0, m = 1, b; do { b = B[p++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; };
  const skip = w => { if (w === 0) vi(); else if (w === 1) p += 8; else if (w === 2) { const n = vi(); p += n; } else if (w === 5) p += 4; };
  const each = (end, fn) => { while (p < end) { const k = vi(), f = k >> 3, w = k & 7, at = p; if (!fn(f, w)) { p = at; skip(w); } } };
  const str = () => { const n = vi(), s = td.decode(B.subarray(p, p + n)); p += n; return s; };
  const out = {};
  each(B.length, f => {
    if (f !== 3) return false;
    const end = vi() + p, L = { ext: 4096, keys: [], vals: [], raw: [] }; let name = '';
    each(end, g => {
      if (g === 1) { name = str(); return true; }
      if (g === 2) { const n = vi(); L.raw.push([p, p + n]); p += n; return true; }
      if (g === 3) { L.keys.push(str()); return true; }
      if (g === 4) {
        const e2 = vi() + p; let v = null;
        each(e2, h => { if (h === 1) v = str(); else if (h === 2) { v = dv.getFloat32(p, true); p += 4; } else if (h === 3) { v = dv.getFloat64(p, true); p += 8; } else if (h === 7) v = !!vi(); else if (h === 4 || h === 5) v = vi(); else if (h === 6) { const z = vi(); v = z % 2 ? -(z + 1) / 2 : z / 2; } else return false; return true; });
        L.vals.push(v); return true;
      }
      if (g === 5) { L.ext = vi(); return true; }
      return false;
    });
    p = end;
    if (!WANT.has(name)) return true;
    const feats = out[name] = [];
    for (const [a, z] of L.raw) {
      p = a; const F = { props: {}, type: 0, geom: [] };
      each(z, g => {
        if (g === 2) { const e2 = vi() + p; while (p < e2) { const k = vi(), v = vi(); F.props[L.keys[k]] = L.vals[v]; } return true; }
        if (g === 3) { F.type = vi(); return true; }
        if (g === 4) {
          const e2 = vi() + p; let x = 0, y = 0, cur = null;
          const zz = () => { const n = vi(); return n % 2 ? -(n + 1) / 2 : n / 2; };
          while (p < e2) { const c = vi(), id = c & 7, n = c >> 3; for (let i = 0; i < n; i++) { if (id === 7) continue; x += zz(); y += zz(); if (id === 1) F.geom.push(cur = []); cur.push([x / L.ext, y / L.ext]); } }
          return true;
        }
        return false;
      });
      feats.push(F);
    }
    p = end; return true;
  });
  return out;
}
const inside = (geom, x, y) => { let c = false; for (const r of geom) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const segD = (geom, x, y) => { let m = 9; for (const r of geom) for (let i = 1; i < r.length; i++) { const [ax, ay] = r[i - 1], dx = r[i][0] - ax, dy = r[i][1] - ay, L = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)), ex = ax + dx * t - x, ey = ay + dy * t - y; m = Math.min(m, ex * ex + ey * ey); } return Math.sqrt(m); };

// ---------- habitats ----------
export const HABITATS = {
  water:  { name: 'Waterside', icon: '🌊', kinds: { fruit: 1.5, event: 2 }, hint: 'Swimmers love it here' },
  forest: { name: 'Woods', icon: '🌲', kinds: { gem: 5, fruit: 2, plush: 2, kaiju: 2 }, hint: 'Fossils and big ones' },
  park:   { name: 'Park', icon: '🌳', kinds: { fruit: 6, candy: 3, olympian: 3 }, hint: 'Fruit, candy and Olympians' },
  play:   { name: 'Play area', icon: '🛝', kinds: { toy: 9, candy: 4 }, hint: 'Living Toys come alive' },
  campus: { name: 'Campus', icon: '🎓', kinds: { alchemy: 7, patient: 5 }, hint: 'Experiments got loose' },
  city:   { name: 'Downtown', icon: '🏙️', kinds: { artist: 2.2, jaeger: 4, prism: 3 }, hint: 'Artists and machines' },
  street: { name: 'Neighborhood', icon: '🏘️', kinds: {}, hint: 'A bit of everything' },
};
const LU = { playground: 'play', theme_park: 'play', zoo: 'play', stadium: 'play', pitch: 'play', school: 'campus', university: 'campus', college: 'campus', library: 'campus', commercial: 'city', retail: 'city', industrial: 'city' };
// x, y: 0-1 inside the tile. m: tile units per metre.
export function habitatAt(tile, x, y, m) {
  if (!tile) return 'street';
  const on = (l, fn = () => true) => (tile[l] || []).some(f => f.type === 3 && fn(f.props) && inside(f.geom, x, y));
  if (on('water') || (tile.water || []).some(f => f.type === 3 && f.props.class !== 'swimming_pool' && segD(f.geom, x, y) < 45 * m) || (tile.waterway || []).some(f => f.type === 2 && f.props.class === 'river' && segD(f.geom, x, y) < 45 * m)) return 'water';
  for (const f of tile.landuse || []) if (f.type === 3 && LU[f.props.class] && LU[f.props.class] !== 'city' && inside(f.geom, x, y)) return LU[f.props.class];
  if (on('landcover', p => p.class === 'wood')) return 'forest';
  if (on('landcover', p => p.class === 'grass' || p.class === 'farmland' || p.class === 'wetland' || p.class === 'sand') || on('park')) return 'park';
  const shops = (tile.poi || []).filter(f => f.geom[0]?.[0] && Math.abs(f.geom[0][0][0] - x) < 70 * m && Math.abs(f.geom[0][0][1] - y) < 70 * m).length;
  return shops >= 8 || on('landuse', p => LU[p.class] === 'city') ? 'city' : 'street';
}

// ---------- which pet ----------
// Pets that swim (the same ones Pet Siege lets stand on water): they gather by water.
const SWIM_BRAWLERS = new Set(['Eve', 'Angelo', 'Juju', 'Shade', 'Alli']);
const SWIM_WORDS = /otter|penguin|duck|frog|crocodile|lobster|crab|narwhal|turtle|tortoise|seal|shark|octopus|squid|axolotl|dolphin|whale|fish|swan|beaver|platypus|jellyfish|orca|walrus|koi|manatee|alligator|hippo/i;
export const swims = p => p.kind !== 'artist' && (SWIM_BRAWLERS.has(p.baseName) || SWIM_WORDS.test(p.animal || ''));
export const isNight = t => { const h = new Date(t).getHours(); return h >= 20 || h < 6; };
const NIGHT = { plush: 4, titan: 4, sin: 2, alchemy: 1.5, fruit: 0.5 };
export function rollWild(C, pets, R, { hab = 'street', night = false, event = null, luck = 1 } = {}) {
  const byKind = {}; for (const p of pets) if (p.kind !== 'event' || p.event === event) (byKind[p.kind] ||= []).push(p);
  const ks = Object.keys(C.kinds).filter(k => byKind[k]?.length);
  const w = ks.map(k => C.kinds[k] * (HABITATS[hab].kinds[k] || 1) * (night ? NIGHT[k] || 1 : 1) * (k === 'brawler' || k === 'artist' ? 1 : luck));
  let x = R() * w.reduce((a, b) => a + b, 0), kind = ks[ks.length - 1];
  for (let i = 0; i < ks.length; i++) if ((x -= w[i]) < 0) { kind = ks[i]; break; }
  let pool = byKind[kind]; const sw = hab === 'water' ? pool.filter(swims) : [];
  if (sw.length && R() < 0.7) pool = sw;
  const pet = pool[Math.floor(R() * pool.length)];
  const pick = (t, k) => { const r = R(); let a = 0; for (const [n, p] of Object.entries(t)) { a += p * k * luck; if (r < a) return n; } return null; };
  return { kind, id: pet.id, finish: pick(C.finishes, C.finishMult), size: pick(C.sizes, C.sizeMult) };
}

// ---------- what's around a point ----------
// getTile(x, y) -> a read tile, null (no data) or undefined (still loading: that square is skipped for now)
export function around(C, pets, seed, at, t, radius, getTile, event) {
  const [wx, wy] = toWorld(at[0], at[1]), mPer = 40075016 * Math.cos(at[0] * Math.PI / 180) / 2 ** Z, r = Math.ceil(radius / mPer);
  const out = { wild: [], giants: [], stands: [], hab: null }, slot = C.slotMin * 6e4, gslot = C.giantHours * 36e5;
  const D = 2 ** (Z - TZ), m = 1 / (mPer * D);
  const tileOf = (cx, cy) => getTile(Math.floor(cx / D), Math.floor(cy / D));
  const here = tileOf(wx, wy); if (here !== undefined) out.hab = habitatAt(here, wx / D % 1, wy / D % 1, m);
  const groups = new Set();
  for (let cx = Math.floor(wx) - r; cx <= Math.floor(wx) + r; cx++) for (let cy = Math.floor(wy) - r; cy <= Math.floor(wy) + r; cy++) {
    groups.add(`${cx >> 2},${cy >> 2}`);
    const tile = tileOf(cx, cy); if (tile === undefined) continue;
    // a wild pet
    const off = hash(`${seed}|o|${cx}|${cy}`) % slot, n = Math.floor((t + off) / slot), start = n * slot - off;
    const R = makeRng(hash(`${seed}|w|${cx}|${cy}|${n}`));
    if (R() < C.density) {
      const px = cx + 0.12 + R() * 0.76, py = cy + 0.12 + R() * 0.76, ll = toLatLng(px, py), d = dist(at, ll);
      const hab = habitatAt(tile, px / D % 1, py / D % 1, m);
      const pet = rollWild(C, pets, R, { hab, night: isNight(start), event });
      if (d <= radius) out.wild.push({ key: `w${cx}.${cy}.${n}`, ll, d, hab, pet, until: start + slot });
    }
    // a snack stand: at a real landmark if this square has one, else now and then a wandering cart
    const pois = (tile?.poi || []).filter(f => POI[f.props.class] && f.geom[0]?.[0]).map(f => ({ f, x: (Math.floor(cx / D) + f.geom[0][0][0]) * D, y: (Math.floor(cy / D) + f.geom[0][0][1]) * D })).filter(q => Math.floor(q.x) === cx && Math.floor(q.y) === cy);
    // everyday shops only count now and then, or a city centre would be wall-to-wall stands
    const best = pois.filter(q => POI[q.f.props.class] > 3 || hash(`${seed}|p|${cx}|${cy}`) % 5 === 0).sort((a, b) => POI[b.f.props.class] - POI[a.f.props.class] || a.x - b.x || a.y - b.y)[0], S = makeRng(hash(`${seed}|s|${cx}|${cy}`));
    const cart = !best && S() < C.cartChance, q = best || (cart ? { x: cx + 0.2 + S() * 0.6, y: cy + 0.2 + S() * 0.6 } : null);
    if (q) { const ll = toLatLng(q.x, q.y), d = dist(at, ll); if (d <= radius) out.stands.push({ key: `s${cx}.${cy}`, ll, d, name: best ? String(best.f.props['name:en'] || best.f.props['name:latin'] || best.f.props.name || 'Snack stand') : 'Snack cart', type: Math.floor(S() * 5) }); }
  }
  for (const g of groups) {   // giants: one possible per ~450 m block, every few hours
    const [gx, gy] = g.split(',').map(Number), off = hash(`${seed}|go|${g}`) % gslot, n = Math.floor((t + off) / gslot), R = makeRng(hash(`${seed}|g|${g}|${n}`));
    if (R() >= C.giantChance) continue;
    const px = (gx + 0.15 + R() * 0.7) * 4, py = (gy + 0.15 + R() * 0.7) * 4, tile = tileOf(px, py), ll = toLatLng(px, py), d = dist(at, ll);
    if (tile === undefined || d > radius * 1.5) continue;
    const start = n * gslot - off, hab = habitatAt(tile, px / D % 1, py / D % 1, m);
    out.giants.push({ key: `g${g}.${n}`, ll, d, hab, giant: true, pet: { ...rollWild(C, pets, R, { hab, night: isNight(start), event, luck: C.giantLuck }), size: 'Huge' }, until: start + gslot });
  }
  return out;
}
// Real places that become snack stands, best first. Nothing like hospitals, graveyards or schools.
const POI = { castle: 9, monument: 9, museum: 8, attraction: 8, art_gallery: 8, theatre: 7, stadium: 7, zoo: 7, garden: 6, park: 6, playground: 6, library: 6, cinema: 6, music: 5, ice_cream: 5, golf: 4, swimming: 4, cafe: 3, bakery: 3, town_hall: 3, restaurant: 2, fast_food: 2, shop: 1, grocery: 1, bus: 1, railway: 1 };

// ---------- walking ----------
// Distance credit from one position fix to the next. While the page is closed it can't follow you, so coming back
// counts the straight line from where you last looked, at walking speed at most, up to maxGap metres.
export function walkCredit(W, from, to) {
  if (!from) return 0;
  const d = dist(from.ll, to.ll), s = Math.max(1, (to.t - from.t) / 1000);
  if (d < Math.max(12, Math.min(40, to.acc || 0))) return -1;   // GPS wobble: keep the old point
  if (s < 90 && d / s > W.maxSpeed) return 0;                    // riding: moves the point, earns nothing
  return Math.min(d, s * W.walkSpeed, s >= 90 ? W.maxGap : Infinity);
}
