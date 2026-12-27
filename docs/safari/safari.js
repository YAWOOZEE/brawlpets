// Pet Safari: a walking game. The real map around you, wild pets on it, your buddy pet as you.
// world.js = what lives where, catch.js = catching, battle.js + fight.js = battles, rules.js = what is saved.
// Your location stays on this phone: it is never put in the database (only map pictures are asked for, by area).
import * as R from './rules.js?v=3';
import * as W from './world.js?v=1';
import * as B from './battle.js?v=1';
import { mapStyle } from './mapstyle.js?v=1';
import { catchPet, perkOf } from './catch.js?v=1';
import { fight } from './fight.js?v=2';
import { raid } from './raidfight.js?v=1';
import { sfx, buzz, soundOn, toggleSound, burst } from './fx.js?v=1';
import { Lobby, Lockstep, encodeLoadout, decodeLoadout } from '../siege/net.js?v=4';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('en-US');
const now = () => Date.now();
let BP, C, KEY, PETS = [], MINE = [], BYUID = {}, ME = null, POS = null, MAP = null, avatar = null, NEAR = { wild: [], giants: [], stands: [], hab: null }, riding = false, busy = false, rideUntil = 0;

// ---------- what this phone remembers ----------
const FRESH = { bag: [], done: {}, fought: {}, won: {}, stands: {}, treats: [2, 2, 2, 2, 2], walk: { last: null, m: 0, total: 0, finds: 0 }, buddy: null, team: null, dex: {}, caught: 0, rival: null, feedSeen: null, intro: false };
let ST = structuredClone(FRESH);
const loadST = () => { try { ST = { ...structuredClone(FRESH), ...JSON.parse(localStorage.getItem('bps_' + KEY) || '{}') }; } catch { } };
const save = () => { try { localStorage.setItem('bps_' + KEY, JSON.stringify(ST)); } catch { } };
const online = () => !!(BP?.ME && BP.dbUrl());
const mineSt = () => BP.safariOf(BP.ME), today = () => R.dayKey();
const keepsLeft = () => Math.max(0, (C.keeps || 1) - (mineSt()?.keeps[today()] || 0));   // keeps you still have today
const partner = () => BP.player(BP.PARTNER), partnerName = () => partner()?.name || 'your partner';
const thumb = id => BP.artUrl(`art/pets/sm/${encodeURIComponent(id)}.png`);
const line = p => [p.finish, p.size].filter(Boolean).join(' ');
const typeTag = p => { const t = B.TYPES[B.typeOf(p)]; return `<span class="ty" style="--c:${t.color}" title="${t.name}">${t.icon}</span>`; };

let toastT; function toast(msg, ms = 2800) { const e = $('toast'); e.textContent = msg; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, ms); }
const fail = html => { $('loading').hidden = false; $('loading').innerHTML = `<div class="lmsg">${html}<p><a class="btn" href="./">‹ Brawl Pets</a></p></div>`; };

// ---------- saving to the shared database ----------
let lastMs = 0;
async function put(ev) {
  const ms = Math.max(now(), lastMs + 1); lastMs = ms;
  const id = `b${ms}-10`, body = Object.fromEntries(Object.entries({ ...ev, t: new Date(ms).toISOString() }).filter(([, v]) => v !== undefined && v !== null));
  const r = await fetch(`${BP.dbUrl()}/safari/${KEY}/${id}.json`, { method: 'PUT', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  BP.setSafari(BP.ME, id, body); refreshPets(); hud(); return id;
}
const why = e => e.message === 'rules' ? "Pet Safari isn't switched on in the database yet (it needs the new database rules)." : "Couldn't reach the database. Check your signal and try again.";
// Battle results wait on the phone until there's signal
async function queue(ev) { ST.queue = [...(ST.queue || []), { a: 'battle', ...ev, day: today() }]; save(); await flushQueue(); }
const saveBattle = (vs, won) => queue({ ...(vs === 'raid' ? { vs: 'giant', n: 2 } : { vs }), won });
let flushing = false;
async function flushQueue() {
  if (flushing || !online()) return; flushing = true;
  try { while (ST.queue?.length) { await put(ST.queue[0]); ST.queue.shift(); save(); } } catch (e) { console.warn('Safari result not sent yet:', e.message); } finally { flushing = false; }
}

// ---------- your pets ----------
function refreshPets() {
  MINE = BP.myPets(); BYUID = Object.fromEntries(MINE.map(x => [x.uid, x]));
  const best = [...MINE].sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet));
  if (!BYUID[ST.buddy]) ST.buddy = best[0]?.uid || null;
  const t = (ST.team || mineSt()?.team || []).filter(u => BYUID[u]); ST.team = (t.length ? t : best.slice(0, 3).map(x => x.uid));
  $('b-buddy').querySelector('img').src = ST.buddy ? thumb(BYUID[ST.buddy].pet.id) : 'art/eggs/common.png';
  if (avatar) avatar.getElement().querySelector('img').src = $('b-buddy').querySelector('img').src;
}
const buddy = () => BYUID[ST.buddy]?.pet || null;
const team = () => ST.team.map(u => BYUID[u]?.pet).filter(Boolean);
const reach = () => C.reach + (buddy()?.finish === 'Cosmic' ? 25 : 0);
function rivalTeam() {   // the pets your partner put on defence, or their best 3
  const all = BP.myPets(BP.PARTNER), by = Object.fromEntries(all.map(x => [x.uid, x])), t = (BP.safariOf(BP.PARTNER)?.team || []).filter(u => by[u]);
  return (t.length ? t.map(u => by[u]) : [...all].sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet)).slice(0, 3)).map(x => x.pet);
}

// ---------- map tiles, read for habitats and landmarks ----------
const TILES = new Map(); let TILE_URL = null, FONTS = null;
async function loadTileInfo() {
  try { const r = await fetch(C.tiles); if (!r.ok) throw 0; TILE_URL = (await r.json()).tiles[0]; FONTS = new URL(C.tiles).origin + '/fonts/{fontstack}/{range}.pbf'; } catch { TILE_URL = null; }
}
function getTile(x, y) {
  if (!TILE_URL) return undefined;
  const k = x + ',' + y, h = TILES.get(k); if (h && (h.v !== undefined || h.busy || now() < h.retry)) return h.v;
  const e = { v: undefined, busy: true, retry: 0 }; TILES.set(k, e);
  fetch(TILE_URL.replace('{z}', 14).replace('{x}', x).replace('{y}', y)).then(async r => { if (r.status === 404 || r.status === 204) e.v = null; else if (!r.ok) throw 0; else { const b = await r.arrayBuffer(); e.v = b.byteLength ? W.readTile(b) : null; } e.busy = false; refresh(); }).catch(() => { e.busy = false; e.retry = now() + 8000; });
  if (TILES.size > 24) TILES.delete(TILES.keys().next().value);
  return undefined;
}

// ---------- the map ----------
const night = () => W.isNight(now());
let styleNight = null, following = true;
function initMap(ll) {
  styleNight = night(); document.body.classList.toggle('night', styleNight);
  MAP = new maplibregl.Map({ container: 'map', style: mapStyle(TILE_URL, FONTS, styleNight), center: [ll[1], ll[0]], zoom: 17, pitch: 58, minZoom: 14.6, maxZoom: 18.6, maxPitch: 68, dragPan: false, dragRotate: false, keyboard: false, doubleClickZoom: false, attributionControl: false, fadeDuration: 0, pixelRatio: Math.min(devicePixelRatio, 2) });
  MAP.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left'); MAP.touchZoomRotate.enable({ around: 'center' }); MAP.scrollZoom.enable({ around: 'center' });
  MAP.on('error', e => console.debug('map:', e.error?.message));
  const a = document.createElement('div'); a.className = 'avatar'; a.innerHTML = '<span class="pulse"></span><span class="reach"></span><img alt="You">'; avatar = new maplibregl.Marker({ element: a, anchor: 'bottom' }).setLngLat([ll[1], ll[0]]).addTo(MAP);
  a.style.pointerEvents = 'none';
  // one finger spins the world round you
  const cv = MAP.getCanvasContainer(); let g = null, fingers = new Set();
  cv.addEventListener('pointerdown', e => { fingers.add(e.pointerId); g = fingers.size === 1 && !e.target.closest('.mk') ? [e.clientX, e.clientY, MAP.getBearing()] : null; });
  addEventListener('pointermove', e => { if (g && fingers.size === 1) { const r = cv.getBoundingClientRect(), up = e.clientY > r.height * .55 ? -1 : 1; MAP.setBearing(g[2] + (e.clientX - g[0]) * .35 * up * -1); } });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { fingers.delete(e.pointerId); g = null; });
  const ring = () => { const mpp = 40075016 * Math.cos((POS?.ll[0] || 0) * Math.PI / 180) / 512 / 2 ** MAP.getZoom(); a.style.setProperty('--r', reach() * 2 / mpp + 'px'); a.style.setProperty('--sq', Math.cos(MAP.getPitch() * Math.PI / 180)); };
  MAP.on('zoom', ring); MAP.on('pitch', ring); ring(); initMap.ring = ring;
}
// Markers are kept by key and only touched when something about them changes
const MK = new Map();
function syncMarkers() {
  if (!MAP) return; const seen = new Set(), rch = reach();
  const add = (o, cls, html, sig) => {
    seen.add(o.key); let m = MK.get(o.key);
    if (!m) { const e = document.createElement('button'); e.className = 'mk'; e.onclick = ev => { ev.stopPropagation(); const cur = MK.get(o.key); if (cur) tapped(cur.o); }; m = { mk: new maplibregl.Marker({ element: e, anchor: 'bottom' }).setLngLat([o.ll[1], o.ll[0]]).addTo(MAP), sig: '' }; MK.set(o.key, m); }
    m.o = o; const e = m.mk.getElement(); e.classList.toggle('near', o.d <= rch + (o.giant ? C.giantReach - C.reach : 0)); if (m.sig !== sig) { m.sig = sig; for (const c of [...e.classList]) if (/^(wild|giant|stand|rival|dim|special|used|sniffed)$/.test(c)) e.classList.remove(c); cls.split(' ').forEach(c => c && e.classList.add(c)); e.innerHTML = html; }
  };
  for (const w of NEAR.wild) {
    const far = w.d > 150, sp = w.pet.finish || w.pet.size || !['brawler', 'artist'].includes(w.pet.kind);
    add(w, `wild ${far ? 'dim' : ''} ${sp ? 'special' : ''} ${w.find ? 'sniffed' : ''}`, `<span class="shd"></span><img src="${thumb(w.pet.id)}" alt="${far ? 'A wild pet, too far to tell' : esc(BP.petName(w.pet))}">${sp ? '<i class="spk">✦</i>' : ''}`, `${far}${w.pet.id}`);
  }
  for (const g of NEAR.giants) add(g, ST.won[g.key] ? 'giant' : fought(g) ? 'giant used' : 'giant', `<span class="shd"></span><img src="${thumb(g.pet.id)}" alt="Giant ${esc(BP.petName(g.pet))}"><b>${ST.won[g.key] ? '🥜 BEFRIEND' : fought(g) ? 'FOUGHT' : '⚔️ GIANT'}</b>`, 'g' + (ST.won[g.key] ? 'w' : fought(g) ? 'f' : ''));
  for (const s of NEAR.stands) { const u = (ST.stands[s.key] || 0) > now(); add(s, `stand ${u ? 'used' : ''}`, `<span class="cartb">${s.name === 'Snack cart' ? '🛒' : '🎪'}</span>`, 's' + u); }
  if (ST.rival?.day === today() && !rivalDone()) { const o = { key: 'rival', rival: true, ll: ST.rival.ll, d: W.dist(POS.ll, ST.rival.ll) }, t = rivalTeam(); if (o.d < C.view && t.length) add(o, 'rival', `<span class="shd"></span><img src="${thumb(t[0].id)}" alt=""><b style="background:${partner().color}">${esc(partnerName())}</b>`, t[0].id); }
  for (const [k, m] of MK) if (!seen.has(k)) { m.mk.remove(); MK.delete(k); }
}
const rivalDone = () => R.nextPay(C, mineSt(), 'team', today()) === 0;

// ---------- where you are ----------
function onPos(p) {
  const at = { ll: [p.coords.latitude, p.coords.longitude], t: now(), acc: p.coords.accuracy || 20 }, first = !POS;
  if (POS && at.acc > 120 && POS.acc < 60 && at.t - POS.t < 30000) return;   // a wild guess while we had a good fix
  const dt = POS ? (at.t - POS.t) / 1000 : 0, sp = p.coords.speed ?? (POS && dt > 2 && at.acc < 40 && POS.acc < 40 ? W.dist(POS.ll, at.ll) / dt : 0);
  if (sp > C.walk.maxSpeed) rideUntil = at.t + 15000; ridingNow();
  POS = at;
  if (at.acc < 100) {
    const L = ST.walk.last, c = W.walkCredit(C.walk, L, at);
    if (!L || c >= 0) { ST.walk.last = at; if (c > 0 && !riding) walked(c, at.t - L.t > 90000); save(); }
  }
  if (first) { firstFix(); return; }
  glide(at.ll); refresh();
}
function ridingNow() { const was = riding; riding = now() < rideUntil; if (riding && !was && !busy) toast('🚗 Riding doesn\'t count as walking. Only play if you\'re not the one driving.', 4500); }   // only the walking distance stops
function walked(m, away) {
  const k = ST.walk; k.m += m; k.total += m; let got = 0;
  while (k.m >= C.walk.find) { k.m -= C.walk.find; if (k.finds < C.walk.store) { k.finds++; got++; } }
  if (away && m > 60) toast(`👣 ${fmt(m)} m since you last looked. ${esc(buddyName())} kept count!`, 4000);
  if (got) { sfx('find'); buzz([20, 40, 20]); } hud();
}
const buddyName = () => buddy() ? BP.petName(buddy()) : 'Your egg';
let gl = null;
function glide(to) {   // the buddy walks smoothly to each new fix, the camera follows
  const a = avatar.getLngLat(), from = [a.lat, a.lng], d = W.dist(from, to), T = d > 300 ? 0 : 900, t0 = performance.now(); cancelAnimationFrame(gl);
  avatar.getElement().classList.toggle('walk', d > 1.5);
  const f = n => { const k = T ? Math.min(1, (n - t0) / T) : 1, ll = [from[1] + (to[1] - from[1]) * k, from[0] + (to[0] - from[0]) * k]; avatar.setLngLat(ll); if (following) MAP.setCenter(ll); if (k < 1) gl = requestAnimationFrame(f); else avatar.getElement().classList.remove('walk'); };
  gl = requestAnimationFrame(f);
}
async function firstFix() {
  $('loading').hidden = true; initMap(POS.ll); refreshPets();
  if (ST.rival?.day !== today()) { const r = W.makeRng(W.hash(today() + KEY)), a = r() * 6.283, d = 30 + r() * 20; ST.rival = { day: today(), ll: [POS.ll[0] + Math.cos(a) * d / 111195, POS.ll[1] + Math.sin(a) * d / 111195 / Math.cos(POS.ll[0] * Math.PI / 180)] }; save(); }
  
  if (!ST.findFix) { ST.findFix = 1; if (ST.walk.total >= C.walk.find && !ST.find) ST.walk.finds = Math.min(C.walk.store, ST.walk.finds + 1); save(); }   // sniffed-out pets could not be tapped at first: one find back
  if (ST.beaten) { const g = NEAR.giants.find(x => x.key === ST.beaten); ST.won[ST.beaten] = g?.until || now() + C.giantHours * 36e5; delete ST.beaten; save(); }
  giveBack(); refresh(); hud(); news();
}
// The bag used to empty itself after the day's last keep. These went that way and are put back, once.
function giveBack() {
  const lost = { '2QL9URJRV': [['freddy-plush', 'Toxic', null], ['plague-doctor-plush', null, 'Mini'], ['tumbleweed-hermes', 'Toxic', null], ['boom-balloon-flower-selene', 'Shadow', 'Huge']] }[KEY]; if (!lost || ST.gaveBack) return;
  for (const [id, finish, size] of lost) { const p = PETS.find(x => x.id === id); if (p) ST.bag.push({ k: 'back' + id, pet: { kind: p.kind, id, finish, size }, hab: 'park', giant: size === 'Huge', t: now() }); }
  ST.gaveBack = 1; save(); toast('🎒 4 pets you lost are back in your bag!', 6000);
}
function startGPS() {
  if (!navigator.geolocation) return fail('This browser can\'t share your location, and Pet Safari needs it.');
  $('loading').hidden = false; $('loading').textContent = 'Finding you…';
  navigator.geolocation.watchPosition(onPos, e => {
    if (POS) return; if (e.code === 1) fail('<b>Pet Safari needs your location</b><br>Allow it for this site, then reload.<br><small>iPhone: Settings › Privacy &amp; Security › Location Services › Safari Websites › While Using. Android: the lock icon next to the address › Permissions.</small><p><button class="btn big" onclick="location.reload()">Try again</button></p>');
    else $('loading').innerHTML = '<div class="lmsg">Still looking for you…<br><small>It works best outside or near a window.</small></div>';
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}

// ---------- the world around you ----------
function refresh() {
  if (!POS || !MAP) return; const t = now(), evk = BP.liveEvent()?.key || null;
  for (const o of [ST.done, ST.stands, ST.fought, ST.won]) for (const k in o) if (o[k] < t) delete o[k];
  const a = W.around(C, PETS, C.seed, POS.ll, t, C.view, getTile, evk);
  a.wild = a.wild.filter(w => !ST.done[w.key]).sort((x, y) => x.d - y.d).slice(0, 26); a.giants = a.giants.filter(g => !ST.done[g.key]); a.stands = a.stands.sort((x, y) => x.d - y.d).slice(0, 18);
  if (ST.find) { const f = ST.find; if (f.until < t) ST.find = null; else a.wild.push({ ...f, find: true, d: W.dist(POS.ll, f.ll) }); }
  NEAR = a; const h = $('hab'); if (a.hab) { const H = W.HABITATS[a.hab]; h.hidden = false; h.innerHTML = `${H.icon} <b>${H.name}</b><small>${H.hint}</small>`; }
  syncMarkers();
  if (!TILE_URL && t - (refresh.at || 0) > 15000) { refresh.at = t; loadTileInfo().then(() => { if (TILE_URL) { MAP.setStyle(mapStyle(TILE_URL, FONTS, styleNight)); refresh(); } else toast('No map data right now. Trying again…'); }); }
  if (night() !== styleNight) { styleNight = night(); document.body.classList.toggle('night', styleNight); MAP.setStyle(mapStyle(TILE_URL, FONTS, styleNight)); }
}
function hud() {
  $('scoins').textContent = BP.ME ? fmt(BP.coins()) : '…'; $('bagn').textContent = `${ST.bag.length}/${C.bag}`; const kept = !keepsLeft();
  $('b-bag').classList.toggle('glow', ST.bag.length > 0 && !kept); $('batn').hidden = rivalDone() || !rivalTeam().length;
  $('b-buddy').style.setProperty('--k', ST.walk.finds ? 1 : ST.walk.m / C.walk.find);
  const f = $('find'); f.hidden = !ST.walk.finds || !!ST.find; f.innerHTML = `<button>🐾 ${esc(buddyName())} sniffed something out!${ST.walk.finds > 1 ? ` (${ST.walk.finds})` : ''}</button>`;
}
function useFind() {
  if (!ST.walk.finds || !POS) return; ST.walk.finds--;
  const X = Math.random, a = X() * 6.283, d = 22 + X() * 10, ll = [POS.ll[0] + Math.cos(a) * d / 111195, POS.ll[1] + Math.sin(a) * d / 111195 / Math.cos(POS.ll[0] * Math.PI / 180)];
  ST.find = { key: 'f' + now(), ll, hab: NEAR.hab || 'street', until: now() + 20 * 6e4, pet: W.rollWild(C, PETS, X, { hab: NEAR.hab || 'street', night: night(), event: BP.liveEvent()?.key || null, luck: C.walk.findLuck }) };
  save(); sfx('find'); refresh(); hud(); toast('There it is! Tap it.');
}

// ---------- tapping things on the map ----------
async function tapped(o) {
  if (busy) return; sfx('tap'); o.d = W.dist(POS.ll, o.ll);
  const far = reach() + (o.giant ? C.giantReach - C.reach : 0);   // giants can be battled from further away
  if (o.key[0] === 's') return standTap(o);
  if (o.rival) return battleSheet();
  if (o.d > far) return toast(o.d > 150 && !o.giant ? `Something's rustling ${fmt(o.d)} m away…` : `${o.giant ? 'Giant ' : ''}${BP.petName(o.pet)} is ${fmt(o.d)} m away. Get within ${far} m${o.giant ? ' to battle it' : ''}.`);
  if (o.giant && !ST.won[o.key]) return fought(o) ? toast(`You already fought this giant. It leaves in ${Math.ceil((o.until - now()) / 6e4)} min.`) : giantSheet(o);
  if (o.giant && ST.bag.length < C.bag) return encounter(o, o.pet, o.hab, true);   // beaten: straight to the treats
  if (ST.bag.length >= C.bag) { toast('Your bag is full. Keep or sell some first.'); return bagSheet(); }
  await encounter(o, o.pet, o.hab, false);
}
async function encounter(o, pet, hab, giant) {
  busy = true; const res = await catchPet($('scene'), { BP, pet, buddy: buddy(), treats: ST.treats, hab, night: night(), giant, esc }); busy = false;
  if (res.left) { save(); return; }
  if (o.key[0] === 'f') ST.find = null; else ST.done[o.key] = o.until;
  ST.dex[pet.id] = ST.dex[pet.id] || 0;
  if (res.ok) { ST.dex[pet.id]++; ST.caught++; ST.bag.push({ k: o.key + now(), pet, hab, giant, t: now() }); toast(`${BP.petName(pet)} hopped in your bag!${ST.bag.length >= C.bag ? ' Bag full.' : ''}`); }
  save(); refresh(); hud();
}
function standTap(s) {
  if (s.d > reach()) return toast(`${s.name} is ${fmt(s.d)} m away. Get within ${reach()} m for treats.`);
  if (ST.stands[s.key] > now()) return toast(`${s.name}: more treats in ${Math.ceil((ST.stands[s.key] - now()) / 6e4)} min.`);
  const n = C.standTreats[0] + Math.floor(Math.random() * (C.standTreats[1] - C.standTreats[0] + 1)) + (buddy()?.finish === 'Rainbow' ? 2 : 0), got = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) got[Math.random() < .5 ? s.type : Math.floor(Math.random() * 5)]++;
  got.forEach((g, i) => ST.treats[i] = Math.min(99, ST.treats[i] + g)); ST.stands[s.key] = now() + C.standMin * 6e4; save(); sfx('stand'); buzz(20);
  const r = MK.get(s.key)?.mk.getElement().getBoundingClientRect(); if (r) burst(document.body, r.left + r.width / 2, r.top, got.flatMap((g, i) => Array(g).fill(B.TYPES[i].treat)), n, 90);
  toast(`${s.name}: ${got.map((g, i) => g ? `${B.TYPES[i].treat}×${g}` : '').filter(Boolean).join('  ')}`); syncMarkers();
}

// ---------- sheets ----------
function sheet(html, wire) { $('sbox').innerHTML = `<button class="x" data-x aria-label="Close">✕</button>${html}`; $('sheet').hidden = false; $('sbox').scrollTop = 0; wire?.($('sbox')); }
const closeSheet = () => { $('sheet').hidden = true; $('sbox').innerHTML = ''; };
const card = (p, attr = '', extra = '') => `<button class="pc ${p.finish ? 'f-' + p.finish : ''}" ${attr}>${typeTag(p)}<img src="${thumb(p.id)}" alt="" loading="lazy"><b>${esc(BP.petName(p))}</b><small>${esc(line(p)) || '&nbsp;'}</small>${extra}</button>`;
let picking = null;   // the catches ticked for selling, while choosing
const sellFor = n => R.sellPay(C, mineSt(), n + queued(), today()) - R.sellPay(C, mineSt(), queued(), today()), queued = () => (ST.queue || []).reduce((n, e) => n + (e.vs === 'live' && e.n && e.day === today() ? e.n : 0), 0);
function sell(ks) {
  const l = ST.bag.filter(b => ks.includes(b.k)), n = l.length; if (!n) return; const pay = sellFor(n);
  ST.bag = ST.bag.filter(b => !ks.includes(b.k)); picking = null; queue({ vs: 'live', won: false, n }).then(hud); save(); hud(); sfx('stand'); toast(`${n === 1 ? esc(BP.petName(l[0].pet)) + ' went home' : n + ' pets went home'}.${pay ? ` 🪙 +${pay}` : ''}`); bagSheet();
}
function bagSheet() {
  const left = keepsLeft(), kept = !left, n = ST.bag.length; if (!n) picking = null; if (picking) picking = picking.filter(k => ST.bag.some(b => b.k === k)); const sp = picking && sellFor(picking.length), each = C.letGo.win, more = Math.floor(sellFor(1e3) / each);
  sheet(`<h2>🎒 Your bag <small>${n}/${C.bag}</small></h2><p class="note">${picking ? 'Tap the ones you want to sell.' : !n ? `Catch wild pets and they wait here. Each day you can keep ${C.keeps}.` : `${kept ? "You've made today's keeps." : `You can keep <b>${left}</b>${left < C.keeps ? ' more' : ''} today.`} The rest stay in your bag until you keep or sell them.`}</p>
    <div class="grid">${ST.bag.map((b, i) => card(b.pet, `data-i="${i}" ${picking?.includes(b.k) ? 'aria-pressed="true" style="outline:3px solid var(--gold,#ffd84d)"' : ''}`, `<small class="co">🪙 ${fmt(BP.petRate(b.pet))}/day${MINE.some(x => x.pet.id === b.pet.id) ? '' : ' · <b>NEW</b>'}</small>`)).join('')}</div>
    ${!n ? '' : picking ? `<div class="row"><button class="btn" id="s-no">Cancel</button><button class="btn big" id="s-go" ${picking.length ? '' : 'disabled'}>${picking.length ? `Sell ${picking.length}${sp ? ` · 🪙 ${sp}` : ''}` : 'Sell'}</button></div>` : '<button class="btn wide" id="s-on">🪙 Sell some</button>'}
    ${n ? `<p class="note">${more ? `🪙 ${each} each for the next ${more} you sell today.` : `Selling pays for ${C.letGo.cap} pets a day, and you've sold them. More tomorrow.`}</p>` : ''}
    <div class="trow">${B.TYPES.map((t, i) => `<span title="${t.treatName}">${t.treat} ${ST.treats[i]}</span>`).join('')}</div>`, m => {
    m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { if (!picking) return keepSheet(+b.dataset.i); const k = ST.bag[+b.dataset.i].k, y = $('sbox').scrollTop; picking = picking.includes(k) ? picking.filter(x => x !== k) : [...picking, k]; bagSheet(); $('sbox').scrollTop = y; });
    const on = m.querySelector('#s-on'), no = m.querySelector('#s-no'), go = m.querySelector('#s-go'); if (on) on.onclick = () => { picking = []; bagSheet(); }; if (no) no.onclick = () => { picking = null; bagSheet(); }; if (go) go.onclick = () => sell(picking);
  });
}
function keepSheet(i) {
  const b = ST.bag[i]; if (!b) return bagSheet(); const left = keepsLeft(), kept = !left, pay = sellFor(1), H = W.HABITATS[b.hab] || W.HABITATS.street;
  sheet(`<div class="mid">${BP.petStage(b.pet, { tier: 1, size: 'lg', tilt: true })}<h2>${esc(BP.petName(b.pet))}</h2><div class="tags">${BP.tagHTML(b.pet)}</div><p class="note">${H.icon} Found ${{ water: 'by the water', forest: 'in the woods', park: 'in a park', play: 'near a play area', campus: 'on campus', city: 'downtown', street: 'in the neighborhood' }[b.hab] || 'outside'} · 🪙 ${fmt(BP.petRate(b.pet))}/day</p>
    <p id="kmsg" class="tmsg bad" hidden></p>
    ${kept ? '<p class="note">You\'ve made today\'s keeps. It stays in your bag, so you can keep it tomorrow.</p>' : `<button class="btn big" id="keep">Keep this one</button><p class="note">${left > 1 ? `You can keep ${left - 1} more after this.` : 'That\'s your last keep today. The rest stay in your bag.'}</p>`}
    <p><button class="btn" id="back">‹ Bag</button> <button class="btn" id="letgo">Sell${pay ? ` · 🪙 ${pay}` : ''}</button></p></div>`, m => {
    m.querySelector('#back').onclick = bagSheet; m.querySelector('#letgo').onclick = e => { const q = e.currentTarget; if ((b.pet.finish || b.pet.size) && !q.dataset.sure) { q.dataset.sure = '1'; q.textContent = 'Really sell it?'; return; } sell([b.k]); };
    const k = m.querySelector('#keep'); if (k) k.onclick = async () => {
      if (!online()) { toast('No connection to the shared database.'); return; } k.disabled = true; k.textContent = 'Saving…';
      try {
        await BP.sync(); if (keepsLeft() !== left) throw new Error('kept');   // kept one on another device
        await put({ a: 'keep', day: today(), id: b.pet.id, kind: b.pet.kind, finish: b.pet.finish, size: b.pet.size, n: 0 });
        ST.bag = ST.bag.filter(x => x.k !== b.k); save(); refreshPets(); hud();
        sfx('caught'); buzz([30, 40, 80]); sheet(`<div class="mid">${BP.petStage(b.pet, { tier: 1, size: 'lg', tilt: true })}<h2>${esc(BP.petName(b.pet))} is yours!</h2><p class="note">It's in your Pets, ready for Siege, Valley, trades and fusing.<br>${left > 1 ? `You can keep ${left - 1} more today.` : ST.bag.length ? `The other ${ST.bag.length} stay in your bag for another day.` : 'You can keep more tomorrow.'}</p><button class="btn big" data-x>Nice!</button></div>`);
        const r = $('sbox').getBoundingClientRect(); burst(document.body, r.left + r.width / 2, r.top + 160, ['🎉', '💛', '✨'], 26, 200);
      } catch (e) { const q = m.querySelector('#kmsg'); if (q) { q.hidden = false; q.textContent = e.message === 'kept' ? "You kept a pet on another device just now. Go back to your bag and look again." : why(e); k.disabled = false; k.textContent = 'Keep this one'; } }
    };
  });
}
let pq = '';
function picker(title, note, chosen, onPick, { multi = 0 } = {}) {   // choose pets you own: one (buddy) or up to `multi` (team)
  const sel = [...chosen], draw = () => {
    const l = MINE.filter(x => !pq || BP.petName(x.pet).toLowerCase().includes(pq) || (x.pet.finish || '').toLowerCase().includes(pq) || x.pet.kind.includes(pq)).sort((a, b) => sel.includes(b.uid) - sel.includes(a.uid) || BP.petRate(b.pet) - BP.petRate(a.pet));
    $('pgrid').innerHTML = l.slice(0, 120).map(x => card(x.pet, `data-u="${x.uid}" aria-pressed="${sel.includes(x.uid)}"`, multi ? `<small class="co">${B.leanOf(x.pet).icon} ${B.leanOf(x.pet).name}</small>` : '')).join('') || '<p class="note">No pets match.</p>';
    $('pgrid').querySelectorAll('[data-u]').forEach(b => b.onclick = () => { const u = b.dataset.u; sfx('tap'); if (!multi) { onPick(u); return; } const i = sel.indexOf(u); if (i >= 0) { if (sel.length > 1) sel.splice(i, 1); } else { if (sel.length >= multi) sel.shift(); sel.push(u); } onPick(sel); draw(); });
  };
  pq = ''; sheet(`<h2>${title}</h2><p class="note">${note}</p><input id="pq" type="search" placeholder="Search your ${MINE.length} pets" autocomplete="off"><div class="grid" id="pgrid"></div>`, m => { m.querySelector('#pq').oninput = e => { pq = e.target.value.trim().toLowerCase(); draw(); }; draw(); });
}
function buddySheet() {
  if (!MINE.length) return toast('Hatch or keep a pet first and it can walk with you.');
  const b = buddy(), k = ST.walk;
  picker('🐾 Your buddy', `<b>${esc(BP.petName(b))}</b> walks as you. ${esc(perkOf(b))}.<br>👣 ${k.finds >= C.walk.store ? `${k.finds} finds waiting` : `${fmt(C.walk.find - k.m)} m to its next find`} · ${(k.total / 1000).toFixed(1)} km together. It keeps count while the app is closed too: just open it now and then.`, [ST.buddy], u => { ST.buddy = u; save(); refreshPets(); hud(); refresh(); initMap.ring?.(); closeSheet(); toast(`${buddyName()}: ${perkOf(buddy())}`, 3500); });
}
const teamRow = l => `<div class="team">${l.map(p => `<div class="pc ${p.finish ? 'f-' + p.finish : ''}">${typeTag(p)}<img src="${thumb(p.id)}" alt=""><b>${esc(BP.petName(p))}</b></div>`).join('')}</div>`;
const wheel = () => `<div class="wheel">${B.TYPES.map(t => `<span><i class="ty" style="--c:${t.color}">${t.icon}</i>${t.why}</span>`).join('')}</div>`;
function battleSheet() {
  if (!MINE.length) return toast('Hatch or keep a pet first, then you can battle.');
  const st = mineSt(), rt = rivalTeam(), pay = R.nextPay(C, st, 'team', today()), rec = st.record.team || { won: 0, lost: 0 }, lp = R.nextPay(C, st, 'live', today()), def = st.team.join() === ST.team.join();
  sheet(`<h2>⚔️ Battles</h2><h3>Your team</h3>${teamRow(team())}<div class="row"><button class="btn" id="t-edit">Change</button><button class="btn" id="t-def" ${def ? 'disabled' : ''}>${def ? '🛡️ Defending' : '🛡️ Set as defenders'}</button></div>
    <p class="note">Defenders fight ${esc(partnerName())} for you, even when you're away.</p>
    <h3>${esc(partnerName())}'s team</h3>${rt.length ? `${teamRow(rt)}<button class="btn big wide" id="b-team">Battle ${esc(partnerName())}'s team${pay ? ` · Win 🪙 ${pay}` : ''}</button><p class="note">You: ${rec.won} won, ${rec.lost} lost.${pay ? '' : ' Today\'s coins are won; play on for fun.'}</p>` : `<p class="note">${esc(partnerName())} has no pets yet.</p>`}
    <h3>Team up with ${esc(partnerName())}</h3><div id="invite"></div>${megaHTML()}
    <h3>Live</h3><button class="btn wide" id="b-live">📡 Challenge ${esc(partnerName())} live${lp ? ` · Win 🪙 ${lp}` : ''}</button>
    <h3>How types work</h3>${wheel()}<p class="note">Strong hits do 30% more. <b>Tap on the beat</b> for energy, spend it on specials, and swap right after a special for a tag-team boost.</p>`, m => {
    m.querySelector('#t-edit').onclick = () => { picker('Your team', 'Pick 3. The first one starts. Mix your types!', ST.team, l => { ST.team = [...l]; save(); }, { multi: 3 }); const b = document.createElement('button'); b.className = 'btn big wide stick'; b.textContent = 'Done'; b.onclick = battleSheet; $('sbox').appendChild(b); };
    m.querySelector('#t-def').onclick = async e => { e.target.disabled = true; try { await put({ a: 'team', pets: ST.team.join(',') }); toast('🛡️ Your defenders are set.'); } catch (x) { toast(why(x), 4500); } if (!$('sheet').hidden) battleSheet(); };
    const t = m.querySelector('#b-team'); if (t) t.onclick = () => runBattle('team', rt, partnerName(), .72);
    m.querySelector('#b-live').onclick = () => hostLive(); wireMega(m); pollInvite();
  });
}
// Every giant can be fought once, alone or together, win or lose. Leaving counts too.
const giantLook = o => `${o.pet.id}|${o.pet.finish || ''}`;   // the other phone can't know which giant on the map it was, only what it looks like
const fought = o => !!(ST.fought[o.key] || ST.won[o.key] || ST.done[o.key] || ST.raidWin?.key === o.key || !o.daily && ST.fought[giantLook(o)]);
function markFought(o) { ST.fought[o.key] = o.until; if (!o.daily) ST.fought[giantLook(o)] = Math.min(o.until, now() + C.giantHours * 36e5); save(); syncMarkers(); }
function giantSheet(o) {
  if (!team().length) return toast('You need a pet of your own to take on a giant.'); const t = B.TYPES[B.typeOf(o.pet)], c = B.TYPES[(B.typeOf(o.pet) + 4) % 5], pay = R.nextPay(C, mineSt(), 'giant', today());
  sheet(`<div class="mid">${BP.petStage(o.pet, { tier: 1, size: 'lg' })}<h2>Giant ${esc(BP.petName(o.pet))}</h2><div class="tags">${BP.tagHTML(o.pet)}<span class="tag ty" style="--c:${t.color}">${t.icon} ${t.name}</span></div>
    <p class="note">Beat it and you get a shot at befriending it, <b>Huge</b> size and all.${pay ? ` 🪙 ${pay} for the win.` : ''}<br>${c.icon} ${c.name} pets hit it hardest. Leaves in ${Math.ceil((o.until - now()) / 6e4)} min.</p><p class="note"><b>You get one try</b>, alone or together, so bring your best team.</p>${teamRow(team())}
    <div class="row"><button class="btn" id="g-team">Change team</button><button class="btn big" id="g-go">Fight!</button></div><button class="btn wide" id="g-duo">🤝 Team up with ${esc(partnerName())}</button><p class="note">Together it's a Mega Giant: a lot tougher${raidPay() ? `, 🪙 ${raidPay()} each` : ''}, and you both get a shot at befriending it.</p></div>`, m => {
    m.querySelector('#g-duo').onclick = () => hostLive({ pet: o.pet, hab: o.hab, key: o.key, until: o.until });
    m.querySelector('#g-team').onclick = () => { picker('Your team', `It's ${t.icon} ${t.name}, so bring ${c.icon} ${c.name}.`, ST.team, l => { ST.team = [...l]; save(); }, { multi: 3 }); const b = document.createElement('button'); b.className = 'btn big wide stick'; b.textContent = 'Done'; b.onclick = () => giantSheet(o); $('sbox').appendChild(b); };
    m.querySelector('#g-go').onclick = () => runBattle('giant', [o.pet], 'Giant ' + BP.petName(o.pet), .55, o);
  });
}
async function runBattle(vs, theirs, name, skill, o = null) {
  if (o) { if (fought(o)) return toast('You already fought this giant.'); markFought(o); }
  closeSheet(); busy = true; const pay = R.nextPay(C, mineSt(), vs, today());
  const { won } = await fight($('scene'), { BP, mine: team(), theirs, name, giant: vs === 'giant', skill, seed: Math.floor(Math.random() * 1e9), esc, hab: o?.hab || NEAR.hab || 'street' }); busy = false;
  if (won === null) { if (o) toast('You left. That was your try at this giant.'); return; } saveBattle(vs, won).then(() => { hud(); syncMarkers(); });
  if (won && vs === 'giant') { ST.won[o.key] = o.until; save(); syncMarkers(); if (pay) toast(`🪙 +${pay}`); if (ST.bag.length >= C.bag) { toast('Your bag is full: make room, then tap the giant again.', 4500); return; } await encounter(o, o.pet, o.hab, true); return; }
  sheet(`<div class="mid"><div class="trophy">${won ? '🏆' : '💫'}</div><h2>${won ? 'You won!' : 'So close!'}</h2><p class="note">${won ? (pay ? `🪙 +${pay} Paw Coins.` : 'No coins this time, just glory.') + (vs === 'team' ? ` ${esc(partnerName())} will see it.` : '') : vs === 'giant' ? 'That was your try at this one. There are more giants around, and new ones every few hours.' : 'Nothing lost. Try a different order or save a shield for the big one.'}</p>${vs === 'giant' ? '<button class="btn big" data-x>Done</button>' : `<div class="row"><button class="btn" data-x>Done</button><button class="btn big" id="again">${won ? 'Again' : 'Rematch'}</button></div>`}</div>`, m => { const a = m.querySelector('#again'); if (a) a.onclick = () => runBattle(vs, theirs, name, skill, o); });
}

// ---------- live battles (Pet Siege's lobbies, with map "battle") ----------
let LIVE = null;
const pk = () => BP.PARTNER ? BP.syncKey(BP.PARTNER) : null;
// Team-ups: the same lobbies with map "raid". The host names the giant after their team in "ready" (never where it is).
const raidPay = () => R.nextPay(C, mineSt(), 'raid', today());
function mega(day = today()) {   // today's Mega Giant: the same for both, fought from anywhere
  const r = W.makeRng(W.hash(`${C.seed}|mega|${day}`)), hab = Object.keys(W.HABITATS)[Math.floor(r() * Object.keys(W.HABITATS).length)];
  return { key: 'r' + day, hab, until: Date.parse(day + 'T12:00:00') + 1.5 * 864e5, daily: true, pet: { ...W.rollWild(C, PETS, r, { hab, luck: C.giantLuck }), size: 'Huge' } };
}
function megaHTML() {
  const w = ST.raidWin && ST.raidWin.until > now() && !ST.done[ST.raidWin.key] ? ST.raidWin : null, o = mega(), over = fought(o), t = B.TYPES[B.typeOf(o.pet)], c = B.TYPES[(B.typeOf(o.pet) + 4) % 5], pay = raidPay();
  return `${w ? `<button class="btn big wide" id="m-treat">🥜 Befriend the giant you beat: ${esc(BP.petName(w.pet))}</button>` : ''}<div class="megab"><img src="${thumb(o.pet.id)}" alt=""><div><b>Mega ${esc(BP.petName(o.pet))}</b> ${typeTag(o.pet)}<p>Today's Mega Giant. Fight it together from anywhere. ${c.icon} ${c.name} pets hit it hardest.</p></div></div>
    ${over ? '<p class="note">You fought today\'s Mega Giant. A new one comes tomorrow.</p>' : `<button class="btn wide" id="m-go">🤝 Team up${pay ? ` · Win 🪙 ${pay} each` : ''}</button><p class="note">Beat it and you each get a shot at befriending it. You get one try a day, and you both need Pet Safari open.</p>`}`;
}
function wireMega(m) { const g = m.querySelector('#m-go'); if (g) g.onclick = () => hostLive(mega()); const t = m.querySelector('#m-treat'); if (t) t.onclick = () => raidTreat(); }
async function raidTreat() { const w = ST.raidWin; if (!w) return; if (ST.bag.length >= C.bag) { toast('Your bag is full. Keep or sell some, then find it under ⚔️ Battle.', 4500); return bagSheet(); } closeSheet(); await encounter(w, w.pet, w.hab, true); if (ST.done[w.key]) { ST.raidWin = null; save(); } }
const packBoss = o => [o.daily ? o.key.slice(1) : '', o.hab, o.pet.id, o.pet.finish || '', o.pet.size || ''].join('~');
function readBoss(d, id) { const [day, hab, pet, finish, size] = String(d.ready?.[d.host] || '').split(';')[1]?.split('~') || [], p = PETS.find(x => x.id === pet); if (!p) return null; return { ...(day ? mega(day) : { key: 'x' + id, until: now() + 6 * 36e5 }), hab: W.HABITATS[hab] ? hab : 'street', pet: { id: p.id, kind: p.kind, finish: finish || null, size: size || null } }; }
const inviteText = l => l.map === 'raid' ? `🤝 ${esc(partnerName())} wants to team up on a Mega Giant. Join!` : `🔥 ${esc(partnerName())} is waiting for a live battle. Join!`;
// Newest open lobby of the other player. Reads only the ids first, so nothing big is loaded while nobody is waiting.
async function openInvite() {
  const q = p => fetch(`${BP.dbUrl()}/siegelobby${p}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null), ids = Object.keys(await q('.json?shallow=true') || {}).filter(id => now() - (+id.match(/^b(\d+)-/)?.[1] || 0) < 10 * 6e4).sort().reverse();
  for (const id of ids.slice(0, 3)) { const l = await q(`/${id}.json`); if (l && ['battle', 'raid'].includes(l.map) && l.host === pk() && !l.guest && !l.go) { if (l.map === 'raid') { const o = readBoss(l, id); if (!o || fought(o)) continue; } return { ...l, id }; } } return null;
}
let called = null;
async function pollCall() {   // a banner on the map when they're waiting for you
  const e = $('call'); if (!online() || LIVE || busy || !MINE.length || !$('sheet').hidden) { e.hidden = true; return; }
  try { const l = await openInvite(); if (LIVE || busy || !$('sheet').hidden) return; e.hidden = !l; if (!l) return; e.innerHTML = `<button>${inviteText(l)}</button>`; e.firstChild.onclick = () => { e.hidden = true; joinLive(l.id, l.map); }; if (called !== l.id) { called = l.id; sfx('find'); buzz([40, 60, 40]); } } catch { }
}
async function pollInvite() {
  const e = $('invite'); if (!e || !online() || LIVE) return;
  try { const l = await openInvite(); if ($('invite')) $('invite').innerHTML = l ? `<button class="btn big wide">${inviteText(l)}</button>` : ''; if ($('invite') && l) $('invite').firstChild.onclick = () => joinLive(l.id, l.map); } catch { }
}
async function hostLive(o = null) { if (!team().length) return toast('You need a pet of your own first.'); if (!pk()) return; const lb = new Lobby(BP.dbUrl(), `b${now()}-5`, KEY); try { await lb.put('', { host: KEY, map: o ? 'raid' : 'battle', mode: '3v3', t: new Date().toISOString() }); await enterLive(lb, true, !!o, o); } catch (e) { LIVE = null; toast(why(e), 4500); } }
async function joinLive(id, map) { const lb = new Lobby(BP.dbUrl(), id, KEY); try { await lb.put('guest', KEY); await enterLive(lb, false, map === 'raid'); } catch (e) { LIVE = null; toast(why(e), 4500); } }
async function enterLive(lb, host, duo = false, boss = null) {
  LIVE = { lb, host, on: false, going: false }; const L = LIVE;
  const quit = async (msg) => { if (LIVE !== L) return; LIVE = null; lb.close(); closeSheet(); if (msg) toast(msg); if (host) await lb.remove().catch(() => { }); else await lb.put(`left/${KEY}`, 0).catch(() => { }); };
  sheet(`<div class="mid"><div class="trophy">${duo ? '🤝' : '📡'}</div><h2>${duo ? 'Team up' : 'Live battle'}</h2><p class="note">${host ? `Waiting for ${esc(partnerName())}. When they open Pet Safari, they get a button to join.${duo ? ' If they already fought this giant, they can\'t.' : ''}` : 'Getting ready…'}</p>${teamRow(team())}<button class="btn" id="quit">Cancel</button></div>`, m => m.querySelector('#quit').onclick = () => quit());
  L.quit = quit;
  lb.onChange = d => {
    if (LIVE !== L) return; if (L.on) { L.net?.onData?.(d); return; }
    if (!d) return void quit('The battle was called off.'); if (d.left?.[pk()] !== undefined) return void quit(`${partnerName()} left.`);
    if (host && d.ready?.[d.host] && d.ready?.[d.guest] && !L.going) { L.going = true; lb.put('go', { seed: Math.floor(Math.random() * 2e9), t: new Date().toISOString() }).catch(() => { L.going = false; }); }
    if (d.go && d.ready?.[d.host] && d.ready?.[d.guest]) { L.on = true; (duo ? playRaid : playLive)(L, d, boss); }
  };
  await lb.open(); await lb.put(`ready/${KEY}`, encodeLoadout(team().map(p => ({ pet: p.id, finish: p.finish, size: p.size }))) + (boss ? ';' + packBoss(boss) : ''));
}
async function playRaid(L, d, own) {
  const by = Object.fromEntries(PETS.map(p => [p.id, p])), dec = k => decodeLoadout(String(d.ready[k]).split(';')[0]).filter(x => by[x.pet]).map(x => ({ id: x.pet, kind: by[x.pet].kind, finish: x.finish || null, size: x.size || null })), o = own || readBoss(d, L.lb.id);
  if (o) markFought(o);
  if (!o) { L.on = false; return L.quit('Could not read that giant. Update the app on both phones.'); }
  const net = L.net = new Lockstep(L.lb, KEY, pk(), { tps: B.TPS, isHost: L.host }); net.update(d); closeSheet(); busy = true; const pay = raidPay();
  const { won, share } = await raid($('scene'), { BP, teams: [dec(d.host), dec(d.guest)], boss: o.pet, name: partnerName(), seed: d.go.seed, hp: C.raidHp, net, keys: [d.host, d.guest], esc, hab: o.hab }); busy = false;
  await net.leave().catch(() => { }); L.lb.close(); LIVE = null; if (L.host) setTimeout(() => L.lb.remove().catch(() => { }), 20000);
  if (won === null) return toast('You left or lost signal. That was your try at this one.'); saveBattle('raid', won).then(hud); const fresh = won && !ST.done[o.key]; if (fresh) { ST.raidWin = { key: o.key, pet: o.pet, hab: o.hab, until: o.until }; save(); }
  sheet(`<div class="mid"><div class="trophy">${won ? '🏆' : '💫'}</div><h2>${won ? `You and ${esc(partnerName())} did it!` : 'So close!'}</h2><p class="note">You did ${Math.round(share * 100)}% of the damage.<br>${won ? (pay ? `🪙 +${pay} Paw Coins each.` : 'Today\'s team-up coins are won already.') : 'That was your try at this one. Next time, bring pets it\'s weak against, save shields for beams, and land specials together.'}</p><div class="row"><button class="btn" data-x>Done</button>${fresh ? '<button class="btn big" id="r-treat">🥜 Befriend it!</button>' : ''}</div></div>`, m => { const t = m.querySelector('#r-treat'); if (t) t.onclick = () => raidTreat(); });
}
async function playLive(L, d) {
  const by = Object.fromEntries(PETS.map(p => [p.id, p])), dec = k => decodeLoadout(d.ready[k]).filter(x => by[x.pet]).map(x => ({ id: x.pet, kind: by[x.pet].kind, finish: x.finish || null, size: x.size || null }));
  const net = L.net = new Lockstep(L.lb, KEY, pk(), { tps: B.TPS, isHost: L.host }); net.update(d); closeSheet(); busy = true; const pay = R.nextPay(C, mineSt(), 'live', today());
  const { won } = await fight($('scene'), { BP, mine: dec(KEY), theirs: dec(pk()), name: partnerName(), net, keys: [d.host, d.guest], esc, hab: NEAR.hab || 'street' }); busy = false;
  await net.leave().catch(() => { }); L.lb.close(); LIVE = null; if (L.host) setTimeout(() => L.lb.remove().catch(() => { }), 20000);
  if (won === null) return; saveBattle('live', won); sheet(`<div class="mid"><div class="trophy">${won ? '🏆' : '🤝'}</div><h2>${won ? `You beat ${esc(partnerName())}!` : `${esc(partnerName())} got this one`}</h2><p class="note">${won && pay ? `🪙 +${pay} Paw Coins.` : 'Good game.'}</p><button class="btn big" data-x>Done</button></div>`);
}

// ---------- menu, field guide, news, how it works ----------
function menuSheet() {
  sheet(`<h2>Pet Safari</h2><div class="mlist"><button data-m="dex">📖 Field guide <small>${Object.values(ST.dex).filter(Boolean).length} caught</small></button><button data-m="feed">📰 What's new</button><button data-m="help">❔ How it works</button><button data-m="snd">${soundOn() ? '🔊 Sound on' : '🔇 Sound off'}</button></div><p class="note">Your location stays on this phone. It's never saved or shown to ${esc(partnerName())}. The map comes from OpenFreeMap, which only sees which map squares you load.</p>`, m => m.querySelectorAll('[data-m]').forEach(b => b.onclick = () => ({ dex: dexSheet, feed: feedSheet, help: helpSheet, snd: () => { toggleSound(); sfx('nice'); menuSheet(); } }[b.dataset.m]())));
}
function dexSheet() {
  const own = new Set(MINE.map(x => x.pet.id)), l = PETS.filter(p => ST.dex[p.id] !== undefined).sort((a, b) => ST.dex[b.id] - ST.dex[a.id]);
  sheet(`<h2>📖 Field guide</h2><p class="note">Wild pets you've met on this phone: ${l.length} of ${PETS.length}.</p><div class="habs">${Object.values(W.HABITATS).map(h => `<span>${h.icon} <b>${h.name}</b> ${h.hint}</span>`).join('')}<span>🌙 <b>After 8 pm</b> Plushies and Titans come out</span></div><div class="grid">${l.map(p => card({ id: p.id, kind: p.kind }, 'disabled', `<small class="co">${ST.dex[p.id] ? `caught ${ST.dex[p.id]}` : 'got away'}${own.has(p.id) ? ' · owned' : ''}</small>`)).join('')}</div>`);
}
const ago = t => { const m = (now() - Date.parse(t)) / 6e4; return m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
function feed() { return BP.CFG.players.flatMap(p => (BP.safariOf(p.tag)?.feed || []).map(e => ({ ...e, who: p }))).sort((a, b) => b.ms - a.ms); }
const feedText = e => { const o = BP.CFG.players.find(p => p.tag !== e.who.tag)?.name, n = `<b style="color:${e.who.color}">${esc(e.who.name)}</b>`; return e.a === 'keep' ? `${n} kept a wild ${esc([line(e.pet), BP.petName(e.pet)].filter(Boolean).join(' '))}` : e.vs === 'raid' ? `${n} and ${esc(o)} ${e.won ? 'beat' : 'lost to'} a Mega Giant together` : e.vs === 'giant' ? `${n} ${e.won ? 'beat' : 'lost to'} a giant` : e.vs === 'live' ? `${n} ${e.won ? 'won' : 'lost'} a live battle` : `${n} ${e.won ? 'beat' : 'lost to'} ${esc(o)}'s team`; };
function feedSheet() { const l = feed().slice(0, 40); sheet(`<h2>📰 What's new</h2><div class="feed">${l.map(e => `<div>${e.a === 'keep' ? `<img src="${thumb(e.pet.id)}" alt="">` : `<i>${e.won ? '🏆' : '💫'}</i>`}<span>${feedText(e)}<small>${ago(e.t)}</small></span></div>`).join('') || '<p class="note">Nothing yet. Go catch something!</p>'}</div>`); }
function news() { const l = feed().filter(e => e.who.tag !== BP.ME && e.t > (ST.feedSeen || '')), hit = l.find(e => e.a === 'keep') || l.find(e => e.vs === 'team' && e.won); ST.feedSeen = new Date().toISOString(); save(); if (hit) { const d = document.createElement('div'); d.innerHTML = feedText(hit); setTimeout(() => toast('📰 ' + d.textContent, 4500), 1200); } }
function helpSheet(first) {
  sheet(`<h2>🧭 Pet Safari</h2><div class="help"><div><i>🚶</i><span><b>Walk around for real.</b> Wild pets live on your actual map, and the place decides who shows up: fruit in parks, swimmers by water, plushies at night.</span></div><div><i>🥜</i><span><b>Win them over with treats.</b> Flick one up when the ring glows. Each type has a favorite snack. Snack stands at landmarks give you more.</span></div><div><i>🎒</i><span><b>Keep ${C.keeps} a day.</b> Everything you catch waits in your bag. Your picks are yours for good. The rest stay in the bag for another day, or sell them for coins.</span></div><div><i>⚔️</i><span><b>Battle giants, ${esc(partnerName())}, or team up.</b> You get one try at each giant. There's a new Mega Giant to fight together every day. Both of you see the same wild pets when you're together.</span></div><div><i>👣</i><span><b>Pocket your phone.</b> Your buddy still counts the distance, and sniffs out a pet every ${C.walk.find} m.</span></div></div><p class="note">Look up while you walk, stay off roads and private property, and go with someone after dark. You can always catch from ${C.reach} m away.</p><button class="btn big wide" data-x>${first === true ? "Let's go" : 'Got it'}</button>`);
  if (first === true) { const x = $('sheet'); x.dataset.first = '1'; }
}

// ---------- start ----------
function wire() {
  $('sheet').onclick = e => { if (e.target === $('sheet') || e.target.closest('[data-x]')) { if (LIVE && !LIVE.on) LIVE.quit(); const f = $('sheet').dataset.first; closeSheet(); if (f) { delete $('sheet').dataset.first; ST.intro = true; save(); startGPS(); } } };
  $('b-bag').onclick = bagSheet; $('b-buddy').onclick = buddySheet; $('b-battle').onclick = battleSheet; $('b-menu').onclick = menuSheet; $('find').onclick = useFind;
  $('b-center').onclick = () => { MAP.easeTo({ bearing: 0, pitch: 58, zoom: 17 }); };
  setInterval(() => { ridingNow(); if (!document.hidden && !busy) { refresh(); hud(); if (MAP) $('b-center').hidden = Math.abs(MAP.getBearing()) < 8 && Math.abs(MAP.getZoom() - 17) < .4; } }, 4000);
  setInterval(() => { if (document.hidden) return; if ($('invite')) pollInvite(); else pollCall(); }, 5000);
  document.addEventListener('visibilitychange', async () => { if (document.hidden || !BP) return; lock(); if (busy) return; await BP.sync().catch(() => { }); refreshPets(); refresh(); hud(); news(); flushQueue(); });
  addEventListener('online', flushQueue);
}
let wl = null; async function lock() { try { wl = await navigator.wakeLock?.request('screen'); } catch { } }   // keep the screen on while you explore
async function boot() {
  try { window.BP_HEADLESS = true; await import('../app.js?v=74'); BP = await window.BP_HEAD; } catch (e) { console.warn(e); }
  if (!BP) return fail("Couldn't load Brawl Pets. Check your connection and try again."); if (!BP.CFG.safari) return fail('Pet Safari isn\'t switched on yet.');
  if (!BP.ME) return fail('Open Brawl Pets first and pick who you are, then come back.');
  if (!window.maplibregl) return fail('The map couldn\'t load. Check your connection and try again.');
  C = { ...BP.CFG.safari, finishes: BP.CFG.eggs.finishes, sizes: BP.CFG.eggs.sizes }; KEY = BP.syncKey(BP.ME); PETS = BP.ROSTER.pets.filter(p => BP.hasArt(p.id));
  loadST(); refreshPets(); wire(); hud(); await loadTileInfo(); lock(); flushQueue();
  if (!ST.intro) { $('loading').hidden = true; helpSheet(true); } else startGPS();
}
boot();
