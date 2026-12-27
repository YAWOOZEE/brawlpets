// Brawl Pets front end. No 3D engine: pets are AI-art PNGs on CSS pedestals with tilt, bob and variant effects.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
import * as SR from './safari/rules.js?v=2';   // Pet Safari: the catches you kept, and battle coins
import * as LEDGER from './valley/ledger.js?v=1';   // Casino rounds not in the database yet
import * as VS from './valley/sim.js?v=9';   // Pet Valley rules: its Coin Bank replaces the equip slots
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('bp_' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bp_' + k, JSON.stringify(v)); } catch { } },
};
const fmt = n => Math.round(n).toLocaleString('en-US');
const icon = id => `https://cdn.brawlify.com/brawlers/borderless/${id}.png`;
const title = s => String(s || '').toLowerCase().replace(/(^|[\s\-&.])(\w)/g, (m, a, b) => a + b.toUpperCase());
const rnd = (a, b) => a + Math.random() * (b - a);
const TYPE_LABEL = { rival: 'Rival', random: 'Random', team: 'Rival Team' };
const TIER_FILE = { 0: 'common', 1: 'rare', 2: 'epic', 3: 'mythic', 4: 'legendary', xmas: 'christmas', artist: 'artist', candy: 'candy', fruit: 'fruit', plush: 'plush', olympian: 'olympian', titan: 'titan', gem: 'gem', jaeger: 'jaeger', toy: 'toy', patient: 'patient', alchemy: 'alchemy', prism: 'prism', kaiju: 'kaiju', sin: 'sin' };

let CFG, ROSTER, STATE, GAMES, GBY, ME, PARTNER, ARTV = {}, MODELS = new Set();
// art/versions.json (written by shrink-art.sh) fingerprints each image, so replaced art skips the browser cache
const artUrl = path => ARTV[path] ? `${path}?v=${ARTV[path]}` : path;

// ---------------------------------------------------------------- data
async function getJSON(url, bust) {
  const r = await fetch(url + (bust ? `?t=${Date.now()}` : ''), { cache: bust ? 'no-store' : 'default' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function load() {
  [CFG, ROSTER, STATE, GAMES] = await Promise.all([getJSON('config.json', true), getJSON('roster.json', true),
    getJSON('state/game.json', true), getJSON('state/games.json', true),
    getJSON('art/versions.json', true).then(v => { ARTV = v; }, () => {}),
    getJSON('art/models/index.json', true).then(v => { MODELS = new Set(v); }, () => {})]);   // pets with a 3D model (engine/meshy.py)
  ROSTER.by = Object.fromEntries(ROSTER.pets.map(p => [p.id, p]));
  // Shiny and Golden were replaced by Frost and Cosmic; old pets switch over
  const RENAMED = { Shiny: 'Frost', Golden: 'Cosmic' };
  for (const list of Object.values(STATE.eggs)) for (const e of list) if (RENAMED[e.pet.finish]) e.pet.finish = RENAMED[e.pet.finish];
  // a Christmas boss still standing when the event ends is a normal boss again (engine.py does the same)
  for (const b of STATE.bosses) if (b.event && !b.end && new Date().toISOString() >= (CFG.eggs.events?.[b.event]?.to || '')) delete b.event;
  GBY = Object.fromEntries(GAMES.map(g => [g.t, g]));
}
const SPECIAL_TIER = { xmas: ['Christmas', '#ff4d5e'], artist: ['Artist', '#b07bff'], candy: ['Candy', '#ff6fb5'], fruit: ['Fruit', '#ffb02e'], plush: ['Plush', '#3fd6c6'], olympian: ['Olympian', '#f5c542'], titan: ['Titan', '#7b8cff'], gem: ['Gem', '#3ee0d0'], jaeger: ['Jaeger', '#ff8a3d'], toy: ['Toy', '#3d6bff'], patient: ['Patient', '#3ddcb0'], alchemy: ['Alchemy', '#c77a2e'], prism: ['Prism', '#e6a8ff'], kaiju: ['Kaiju', '#3dff9a'], sin: ['Sin', '#d4145a'] };
const tierName = t => SPECIAL_TIER[t]?.[0] ?? CFG.tiers[t];
const tierColor = t => SPECIAL_TIER[t]?.[1] ?? CFG.tierColors[t];
// egg look: event eggs (Christmas bosses, gift, shop) show as Christmas eggs; shop Artist/Candy/Kaiju eggs have their own
const eT = e => e.event ? 'xmas' : e.shop === 'artist' || e.shop === 'candy' || e.shop === 'fruit' || e.shop === 'plush' || e.shop === 'olympian' || e.shop === 'titan' || e.shop === 'gem' || e.shop === 'jaeger' || e.shop === 'toy' || e.shop === 'patient' || e.shop === 'alchemy' || e.shop === 'prism' || e.shop === 'kaiju' || e.shop === 'sin' ? e.shop : e.tier;
const player = tag => CFG.players.find(p => p.tag === tag);
const playerByKey = k => CFG.players.find(p => p.key === k);
const bossById = id => STATE.bosses.find(b => b.id === id);
const rosterPet = pet => ROSTER.by[pet.id] || { id: pet.id, name: '???', kind: pet.kind, baseName: '?', animal: '?' };
const petName = pet => rosterPet(pet).name;
const isUltra = pet => !!ROSTER.by[pet.id]?.ultra;
const petTags = pet => [isUltra(pet) ? 'ultra' : null, pet.kind === 'sin' ? 'sin' : pet.kind === 'kaiju' ? 'kaiju' : pet.kind === 'candy' ? 'candy' : pet.kind === 'fruit' ? 'fruit' : pet.kind === 'plush' ? 'plush' : pet.kind === 'olympian' ? 'olympian' : pet.kind === 'titan' ? 'titan' : pet.kind === 'gem' ? 'gem' : pet.kind === 'jaeger' ? 'jaeger' : pet.kind === 'toy' ? 'toy' : pet.kind === 'patient' ? 'patient' : pet.kind === 'alchemy' ? 'alchemy' : pet.kind === 'prism' ? 'prism' : pet.kind === 'artist' ? 'artist' : pet.kind === 'event' ? ROSTER.by[pet.id]?.event : null, pet.finish, pet.size].filter(Boolean);
const TAGNAME = { artist: '★ Artist', candy: '🍬 Candy', fruit: '🍓 Fruit', plush: '🧸 Plush', olympian: '🏛️ Olympian', titan: '🪐 Space Titan', gem: '💎 Gem Fossil', jaeger: '🌪️ Disaster Jaeger', toy: '🪀 Living Toy', patient: '🩹 Patient', alchemy: '⚗️ Alchemist', prism: '💠 Prismatic', kaiju: '🦖 Kaiju', sin: '😈 Deadly Sin', ultra: '✦ ULTRA', christmas: '🎄 Christmas' };
// Limited-time event running now (config eggs.events), or null.
const liveEvent = () => { const now = new Date().toISOString(); const e = Object.entries(CFG.eggs.events || {}).find(([, v]) => v.from <= now && now < v.to); return e ? { key: e[0], ...e[1] } : null; };
const evEnd = ev => new Date(new Date(ev.to) - 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const tagHTML = pet => petTags(pet).map(t => `<span class="tag ${t}">${TAGNAME[t] || t}</span>`).join('');
const bossName = b => b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · ');
const opened = tag => LS.get('opened_' + tag, {});
function markOpened(tag, id, t) { const o = opened(tag); if (o[id]) return false; o[id] = t; LS.set('opened_' + tag, o); return true; }
const myEggs = () => STATE.eggs[ME] || [];
const titleCase = x => String(x).toLowerCase().replace(/\b\w+/g, w => /^[iv]+$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
// Where an egg came from: a beaten boss, an escaped boss (pity), the daily egg or a ranked season reward.
function eggFrom(e) {
  const b = bossById(e.boss), bn = b ? `#${b.id} ${b.type === 'team' ? 'Rival Team' : b.type === 'random' ? b.name : title(b.brawlers[0].name)}` : '';
  if (e.src === 'daily') return 'Daily egg';
  if (e.src === 'season') return `Season ${e.season} reward · ${titleCase(e.rank)}`;
  if (e.src === 'pity') return `Pity egg · ${bn} escaped`;
  if (e.src === 'gift') return '🎁 Christmas gift';
  if (e.src === 'shop') return `🛒 Egg shop · bought by ${esc(player(tagOfKey(e.buyer))?.name || '?')}`;
  if (e.src === 'safari') return '🧭 Caught on Pet Safari';
  if (e.src === 'siege') return '🏰 Pet Siege reward';
  if (e.event) return `🎄 from ${bn}`;
  return `from ${bn}`;
}
const hasPity = b => (STATE.eggs[ME] || []).some(e => e.src === 'pity' && e.boss === b.id);

// ---------------------------------------------------------------- shared hatch sync
// Hatches are saved to a Firebase Realtime Database (config.json "sync.url") through its plain REST API,
// so each player sees what the other has actually hatched (and your own hatches follow you across devices).
// Layout: /hatched/<tag without #>/<egg id> = hatch time. Without a url, the partner's eggs simply stay hidden.
const SYNC = { url: '', ok: false };
const syncKey = tag => tag.replace(/[^A-Za-z0-9]/g, '');
async function syncPull() {
  if (!SYNC.url) return false;
  try {
    const r = await fetch(`${SYNC.url}/hatched.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = (await r.json()) || {};
    let changed = false;
    for (const p of CFG.players) {
      const remote = d[syncKey(p.tag)] || {};
      for (const [id, t] of Object.entries(remote)) changed = markOpened(p.tag, id, String(t)) || changed;
      if (p.tag === ME) { const sent = LS.get('synced_' + ME, {}); Object.keys(remote).forEach(id => sent[id] = 1); LS.set('synced_' + ME, sent); }
    }
    SYNC.ok = true;
    return changed;
  } catch (e) { SYNC.ok = false; console.warn('Hatch sync unavailable:', e); return false; }
}
async function syncPush() {   // send any of my hatches the database doesn't have yet (retried on next visit if offline)
  if (!SYNC.url || !ME) return;
  const sent = LS.get('synced_' + ME, {});
  for (const [id, t] of Object.entries(opened(ME))) {
    if (sent[id]) continue;
    try {
      const r = await fetch(`${SYNC.url}/hatched/${syncKey(ME)}/${encodeURIComponent(id)}.json`, { method: 'PUT', body: JSON.stringify(t) });
      if (!r.ok) break;
      sent[id] = 1; LS.set('synced_' + ME, sent);
    } catch { break; }
  }
}
let SYNCING = null, PETS_DIRTY = false;
const syncNow = () => SYNCING ||= syncOnce().finally(() => { SYNCING = null; });   // one at a time: overlapping syncs could finish out of order
async function syncOnce() {
  await syncPush();
  const hatched = await syncPull(), traded = await pullTrades(), fused = await pullFusions(), coins = await pullCoins();
  refreshCoins();
  if (hatched || coins) { updateEggBadge(); if (!$('#v-eggs').hidden) renderEggs(); }
  if (hatched || traded || fused || coins) { updateTradeBadge(); if (TRADE_VIEW) PETS_DIRTY = true; else if (!$('#v-pets').hidden) renderPets(); TRADE_VIEW?.(); }
  if (coins && LS.get('seen', null) !== null && $('#modal').hidden) buyNews();
  if (traded) tradeNews();
}

// ---------------------------------------------------------------- trading
// Trades live in the same database: /trades/<push id> = { from, to, give: {uid: true}, get: {uid: true}, t, status, doneAt }
// "give" pets go from -> to, "get" pets go to -> from. A pet's uid is "<tag without #>_<egg id>".
// Ownership is never stored: both phones start from who hatched what and replay accepted trades in order,
// skipping any trade whose pets had already moved, so both collections always agree.
let TRADES = LS.get('trades', {}), TRADE_VIEW = null;
const uidOf = (tag, eggId) => `${syncKey(tag)}_${eggId}`;
const tagOfKey = k => CFG.players.find(p => syncKey(p.tag) === k)?.tag;
function eggByUidRaw(uid) {
  if (FUSED[uid]) return FUSED[uid];
  const i = uid.indexOf('_'), tag = tagOfKey(uid.slice(0, i)), egg = (STATE.eggs[tag] || []).find(e => e.id === uid.slice(i + 1));
  return egg ? { tag, egg } : null;
}
function eggByUid(uid) { return eggByUidRaw(uid) || (FUSIONS_READY() && !FUSED[uid] ? (ownership(), eggByUidRaw(uid)) : null); }
const sideOf = (t, s) => Object.keys(t[s] || {});
function tradeOk(t, own) {
  const from = tagOfKey(t.from), to = tagOfKey(t.to);
  return !!from && !!to && from !== to && sideOf(t, 'give').every(u => own[u] === from) && sideOf(t, 'get').every(u => own[u] === to);
}
function ownership() {
  const own = {};
  HIST = {};   // uid -> [[time, owner or null], ...] for coins (a pet only earns while you own it)
  for (const p of CFG.players) { const o = opened(p.tag); for (const e of STATE.eggs[p.tag] || []) if (o[e.id]) { const u = uidOf(p.tag, e.id); own[u] = p.tag; HIST[u] = [[String(o[e.id]), p.tag]]; } }
  const moved = (u, who, t) => (HIST[u] ||= []).push([t, who]);
  // accepted trades and fusions, replayed in time order (both phones get the same answer)
  const events = Object.entries(TRADES).filter(([, t]) => t.status === 'accepted').map(([id, t]) => ({ t: String(t.doneAt), id, trade: t }));
  for (const [key, list] of Object.entries(FUSIONS || {})) for (const [fid, f] of Object.entries(list || {})) events.push({ t: String(f.t), id: `${key}_${fid}`, fusion: f, key });
  events.sort((x, y) => x.t.localeCompare(y.t) || x.id.localeCompare(y.id));
  const skipped = new Set();
  FUSED = {};
  for (const ev of events) {
    if (ev.trade) {
      const t = ev.trade;
      if (!tradeOk(t, own)) { skipped.add(ev.id); continue; }
      const from = tagOfKey(t.from), to = tagOfKey(t.to);
      sideOf(t, 'give').forEach(u => { own[u] = to; moved(u, to, ev.t); }); sideOf(t, 'get').forEach(u => { own[u] = from; moved(u, from, ev.t); });
    } else {
      const tag = tagOfKey(ev.key), { a, b } = ev.fusion, A = a && eggByUidRaw(a), B = b && eggByUidRaw(b);
      if (!tag || a === b || own[a] !== tag || own[b] !== tag || !A || !B || fuseKey(A.egg.pet) !== fuseKey(B.egg.pet) || !fuseTo(A.egg.pet)) { skipped.add(ev.id); continue; }
      delete own[a]; delete own[b]; moved(a, null, ev.t); moved(b, null, ev.t);
      FUSED[ev.id] = { tag, egg: { id: ev.id.slice(ev.key.length + 1), tier: Math.max(A.egg.tier, B.egg.tier), t: ev.t, fused: [a, b],
        pet: { ...A.egg.pet, finish: bestFinish(A.egg.pet.finish, B.egg.pet.finish), size: fuseTo(A.egg.pet) } } };
      own[ev.id] = tag; moved(ev.id, tag, ev.t);
    }
  }
  return { own, skipped };
}

// ---------------------------------------------------------------- fusing
// /fusions/<tag key>/<fusion id> = { a: uid, b: uid, t }. Two of the same pet with the same size fuse into one
// (the better finish of the two stays: higher coin multiplier, then rarer; or the only one). Was: same finish too.
// bigger pet (normal -> Huge, Huge -> Titanic, Tiny -> Mini), keeping the finish. The new pet's uid is "<tag key>_<fusion id>",
// so it trades like any other pet. Like trades, nothing is stored about ownership; both phones replay the history.
let FUSIONS = LS.get('fusions', {}), FUSED = {};
const FUSIONS_READY = () => Object.keys(FUSIONS || {}).length > 0;
const FUSE_TO = { '': 'Huge', Huge: 'Titanic', Tiny: 'Mini' };
const fuseTo = p => FUSE_TO[p.size || ''];
const fuseKey = p => `${p.id}|${p.size || ''}`;
// Ties (same coin value and rarity) go to the finish that does more in Pet Siege: Cosmic (sees hidden + range) beats Shadow.
const FINISH_TIE = { Cosmic: 1 };
const finishRank = f => !f ? [0, 0, 0, ''] : [CFG.coins?.finishMult?.[f] || 1, -(CFG.eggs.finishes[f] ?? 1), FINISH_TIE[f] || 0, f];
const bestFinish = (f, g) => { const a = finishRank(f), b = finishRank(g); return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || (a[3] > b[3] ? 1 : a[3] < b[3] ? -1 : 0)) >= 0 ? f || null : g || null; };
const byFinish = (x, y) => { const f = x.egg.pet.finish || null, g = y.egg.pet.finish || null; return f === g ? 0 : bestFinish(f, g) === f ? -1 : 1; };
// which 2 to fuse from a group: the best finish (or the pet you opened) with the plainest other one, so no good finish is lost
const fusePair = (group, uid) => { const l = [...group].sort(byFinish), x = l.find(p => p.uid === uid) || l[0]; return [x, l.filter(p => p !== x).pop()]; };
async function pullFusions() {
  if (!SYNC.url) return false;
  try {
    const r = await fetch(`${SYNC.url}/fusions.json`, { cache: 'no-store' });
    SYNC.fuseRules = r.status === 401 || r.status === 403;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = (await r.json()) || {}, changed = JSON.stringify(d) !== JSON.stringify(FUSIONS);
    FUSIONS = d; LS.set('fusions', d); SYNC.fuseOk = true;
    return changed;
  } catch (e) { SYNC.fuseOk = false; console.warn('Fusions unavailable:', e); return false; }
}
// My pets that can fuse right now, grouped: same pet and size, not locked in an open trade offer. Best finish first.
function fuseGroups() {
  const { own } = ownership();
  const locked = new Set(openTrades().filter(([, t]) => tradeOk(t, own)).flatMap(([, t]) => [...sideOf(t, 'give'), ...sideOf(t, 'get')]));
  const g = {};
  for (const x of petsOf(ME)) if (!x.mystery && fuseTo(x.egg.pet) && !locked.has(x.uid)) (g[fuseKey(x.egg.pet)] ||= []).push(x);
  return Object.values(g).filter(l => l.length >= 2).map(l => l.sort(byFinish));
}
function fuseFlow([x, y]) {
  const pet = x.egg.pet, to = fuseTo(pet), fin = bestFinish(pet.finish, y.egg.pet.finish), result = { ...pet, finish: fin, size: to };
  const tier = Math.max(x.egg.tier, y.egg.tier);
  if (!SYNC.url) return;
  openModal(`<h3 class="lilita" style="font-size:24px;margin:4px 0;text-align:center">🧬 Fuse into ${to}?</h3>
    <div class="fuserow"><div>${petStage(pet, { tier: x.egg.tier, size: 'sm' })}</div><b>+</b><div>${petStage(y.egg.pet, { tier: y.egg.tier, size: 'sm' })}</div><b>→</b><div class="fuseout">${petStage(result, { tier, size: 'sm' })}</div></div>
    <div class="vname" style="font-size:20px">${esc(petName(result))}</div><div class="tags" style="justify-content:center;margin-top:6px">${tagHTML(result)}</div>
    <p class="note" style="text-align:center">Your 2 ${esc(petName(pet))} pets become 1 ${to} pet${fin ? `, ${esc(fin)}${pet.finish && y.egg.pet.finish && pet.finish !== y.egg.pet.finish ? ` (the better finish; the ${esc(fin === pet.finish ? y.egg.pet.finish : pet.finish)} is lost)` : ''}` : ''}. This can't be undone.</p>
    <p id="fmsg" class="tmsg bad" hidden></p>
    <p style="text-align:center;margin:12px 0 0"><button class="btn big" id="fgo">🧬 Fuse!</button></p>`, m => {
    $('#fgo', m).onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Fusing…';
      const fid = `b${Date.now()}-1`, msg = $('#fmsg', m);
      try {
        const r = await fetch(`${SYNC.url}/fusions/${syncKey(ME)}/${fid}.json`, { method: 'PUT', body: JSON.stringify({ a: x.uid, b: y.uid, t: new Date().toISOString() }) });
        if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
        await pullFusions();
        const made = FUSED[`${syncKey(ME)}_${fid}`] || (ownership(), FUSED[`${syncKey(ME)}_${fid}`]);
        if (!made) throw new Error('lost');
        await fuseShow(m, pet, made.egg);
        renderPets();
      } catch (err) {
        msg.hidden = false; e.target.disabled = false; e.target.textContent = '🧬 Fuse!';
        msg.textContent = err.message === 'rules' ? 'Fusing isn\'t switched on in the database yet (it needs the new database rules).'
          : err.message === 'lost' ? 'One of those pets moved (a trade or another fuse got there first), so this fuse didn\'t happen.'
          : 'Couldn\'t reach the database. Check your connection and try again.';
      }
    };
  });
}
async function fuseShow(m, pet, egg) {   // the two pets slam together, flash, and the bigger one pops out
  const row = $('.fuserow', m), [l, , r] = row.children;
  row.querySelectorAll('b').forEach(b => b.style.opacity = 0); $('.fuseout', m).style.opacity = 0;
  await Promise.all([anim(l, [{ transform: 'none' }, { transform: 'translateX(60%) scale(.8)', filter: 'brightness(3)' }], 600, { fill: 'forwards' }),
    anim(r, [{ transform: 'none' }, { transform: 'translateX(-60%) scale(.8)', filter: 'brightness(3)' }], 600, { fill: 'forwards' })]);
  const fl = document.createElement('div'); fl.className = 'flash'; document.body.appendChild(fl); setTimeout(() => fl.remove(), 800);
  const p = egg.pet;
  const sheet = $('.sheet', m);
  sheet.innerHTML = `<button class="x" aria-label="Close">✕</button><div class="viewer">${petStage(p, { tier: egg.tier, size: 'lg', tilt: true })}</div>
    <div class="sub lilita" style="text-align:center;color:#ffc93c;font-size:22px;margin-top:6px">🧬 FUSED! ${esc(p.size.toUpperCase())}!</div>
    <div class="vname">${esc(petName(p))}</div><div class="tags" style="justify-content:center;margin-top:6px">${tagHTML(p)}</div>
    <p style="text-align:center;margin:12px 0 0"><button class="btn" id="fdone">Nice!</button></p>`;
  await anim($('.pstage', m), [{ transform: 'scale(.1)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: .65 }, { transform: 'scale(1)', opacity: 1 }], 650);
  $('#fdone', m).onclick = closeModal; $('.x', m).onclick = closeModal;
}
const openTrades = () => Object.entries(TRADES).filter(([, t]) => t.status === 'open').sort(([, a], [, b]) => String(b.t).localeCompare(String(a.t)));
const incoming = () => { const { own } = ownership(); return openTrades().filter(([, t]) => tagOfKey(t.to) === ME && tradeOk(t, own)); };
function updateTradeBadge() { const n = incoming().length, e = $('#tradecount'); if (!e) return; e.hidden = !n; e.textContent = n; }
let TSENT = 0, TDONE = 0;
async function pullTrades() {
  if (!SYNC.url) return false;
  const n = ++TSENT;
  try {
    const r = await fetch(`${SYNC.url}/trades.json`, { cache: 'no-store' });
    SYNC.tradesRules = r.status === 401 || r.status === 403;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = (await r.json()) || {}; if (n < TDONE) return false; TDONE = n;   // a slow old answer never replaces a newer one
    const changed = JSON.stringify(d) !== JSON.stringify(TRADES);
    TRADES = d; LS.set('trades', d); SYNC.tradesOk = true;
    return changed;
  } catch (e) { SYNC.tradesOk = false; console.warn('Trades unavailable:', e); return false; }
}
async function tradeWrite(path, method, body) {
  const r = await fetch(`${SYNC.url}/${path}.json`, { method, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  return r.json();
}
function unopened() { const o = opened(ME); return myEggs().filter(e => !o[e.id] && !soldEgg(ME, e.id)); }
function timeLeft(ms) {
  if (ms <= 0) return 'time up';
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m ${Math.floor(ms % 60e3 / 1000)}s`;
}
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ---------------------------------------------------------------- pet stage (art on a pedestal)
const SIL = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M27 30 L22 10 L40 22 Z M73 30 L78 10 L60 22 Z"/><circle cx="50" cy="38" r="25"/><ellipse cx="50" cy="72" rx="22" ry="19"/><ellipse cx="38" cy="91" rx="8" ry="5"/><ellipse cx="62" cy="91" rx="8" ry="5"/></svg>`;
// 3D models (art/models/<id>.glb) show in the pet viewer with Google's <model-viewer>, loaded only when needed.
// Variants tint the model's colours; the stage, glow and particle effects stay the same as the 2D art.
const MODEL_LIB = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.1.0/model-viewer.min.js';
let mvLib = null;
const loadModelViewer = () => mvLib ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.type = 'module'; s.src = MODEL_LIB;
  s.onload = res; s.onerror = () => { mvLib = null; rej(); }; document.head.appendChild(s);
});
// ---- variants on 3D models. The flat art colours the pet with an overlay in its shape; a model is recoloured on
// its own texture instead (so it works from every side), then gets material shine/glow and a little animation.
//   map: colours by brightness, light→dark (gradient map, like the 2D overlay)   amt: how much of it (colour blend)
//   wash: multiply with the map too, so white/black parts also take the colour   lift: lighten darks   dark: darken first (Shadow)
//   rough/metal: surface   glow: emissive colour, pulsing every `pulse` seconds (or flickering for Electric)
const V3D = {
  Frost: { map: ['#ffffff', '#dff7ff', '#8fd4ff', '#3f86cc'], amt: .75, wash: .15, lift: .3, rough: .15, metal: .1, glow: [.3, .55, .75], pulse: 3.2 },
  Aqua: { map: ['#e6ffff', '#6ff0ff', '#1aa8d8', '#0a5a9a'], amt: .65, wash: .15, lift: .15, rough: .1, metal: .05, glow: [.1, .45, .55], pulse: 2.4 },
  Cosmic: { map: ['#fff0ff', '#d79bff', '#7a3cff', '#1a0a4a'], amt: .5, wash: .12, rough: .3, metal: .35, glow: [.45, .2, .8], pulse: 2.6 },
  Electric: { map: ['#ffffff', '#9fe8ff', '#3f8cff', '#2a1a8a'], amt: .58, wash: .15, rough: .3, metal: .3, glow: [.55, .85, 1], flicker: true },
  Meteor: { map: ['#fff3b0', '#ffb030', '#e8401a', '#4a0800'], amt: .65, wash: .2, rough: .45, metal: .2, glow: [1, .4, .08], pulse: 1.6 },
  Toxic: { map: ['#f4ffb0', '#a8ff3a', '#22c93a', '#063a18'], amt: .65, wash: .2, rough: .25, metal: .1, glow: [.45, 1, .15], pulse: 1.8 },
  Shadow: { map: ['#cdb4ff', '#6a3cf0', '#22094f', '#030008'], amt: .62, wash: .18, dark: .35, rough: .6, metal: .15, glow: [.5, .25, 1], pulse: 2.6, low: true },
  Rainbow: { rough: .25, metal: .15 },   // colours come from the #rb3d filter (index.html), in screen space
  Glitch: { glitch: true },
};
const BASE_ROUGH = .8, SHINE_EASE = .4;   // 0 = full finish shine, 1 = no extra shine
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// draw an image to a canvas, apply fn(ctx, w, h), return a data URL
async function retexture(src, fn) {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  fn(x, c.width, c.height, img);
  return c.toDataURL('image/jpeg', .9);
}
// gradient map: every pixel's brightness picks a colour from `stops` (light→dark)
function gradMap(x, w, h, stops) {
  const cols = stops.map(hex), d = x.getImageData(0, 0, w, h), p = d.data, n = cols.length - 1;
  for (let i = 0; i < p.length; i += 4) {
    const l = 1 - (p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114) / 255, f = Math.min(n - 1e-6, l * n), k = Math.floor(f), t = f - k;
    for (let c = 0; c < 3; c++) p[i + c] = cols[k][c] + (cols[k + 1][c] - cols[k][c]) * t;
  }
  return d;
}
function recolor(v) {
  return (x, w, h, img) => {
    if (v.dark) { x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgba(40,20,80,${v.dark})`; x.fillRect(0, 0, w, h); }
    const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d');
    mx.drawImage(x.canvas, 0, 0); mx.putImageData(gradMap(mx, w, h, v.map), 0, 0);
    x.globalCompositeOperation = 'color'; x.globalAlpha = v.amt; x.drawImage(m, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.globalAlpha = v.wash; x.drawImage(m, 0, 0);
    if (v.lift) { x.globalCompositeOperation = 'screen'; x.globalAlpha = v.lift; x.drawImage(m, 0, 0); }   // lighten the darks (icy)
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  };
}
// Glitch: a corrupted copy of the texture (colour channels pulled apart, blocks shifted, posterized) flashed in bursts
const glitchPaint = (x, w, h) => {
  const s = x.getImageData(0, 0, w, h), d = x.createImageData(w, h), a = s.data, b = d.data, sh = Math.round(w * .02);
  for (let y = 0; y < h; y++) {
    const off = (y >> 5) % 3 === 0 ? Math.round(w * .04 * Math.sin(y * 7.1)) : 0;
    for (let xx = 0; xx < w; xx++) {
      const o = (y * w + xx) * 4, at = dx => (y * w + Math.min(w - 1, Math.max(0, xx + off + dx))) * 4;
      b[o] = a[at(sh)] >> 5 << 5; b[o + 1] = a[at(0) + 1] >> 5 << 5; b[o + 2] = a[at(-sh) + 2] >> 5 << 5; b[o + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0);
};
async function styleModel(mv, finish) {
  const v = V3D[finish]; if (!v) return;
  const mats = mv.model?.materials || [];
  for (const m of mats) {
    const pbr = m.pbrMetallicRoughness, tex = pbr.baseColorTexture?.texture;
    // ease the shine part of the way back to the model's own matte surface (roughness .8, metal 0)
    if (v.rough != null) pbr.setRoughnessFactor(v.rough + (BASE_ROUGH - v.rough) * SHINE_EASE);
    if (v.metal != null) pbr.setMetallicFactor(v.metal * (1 - SHINE_EASE));
    if (!tex?.source) continue;
    const src = await tex.source.createThumbnail(1024, 1024);
    if (v.map) {
      const t = await mv.createTexture(await retexture(src, recolor(v)));
      pbr.baseColorTexture.setTexture(t);
      m.emissiveTexture.setTexture(t);   // the glow follows the pet's own colours, so details stay
    }
    if (v.glitch) {
      const clean = tex, bad = await mv.createTexture(await retexture(src, glitchPaint));
      const burst = () => {
        if (!mv.isConnected) return;
        const st = mv.closest('.pstage'); st.classList.add('gburst'); pbr.baseColorTexture.setTexture(bad);
        const orbit = mv.getCameraOrbit(); mv.cameraOrbit = `${orbit.theta + (Math.random() < .5 ? -.35 : .35)}rad ${orbit.phi}rad auto`; mv.jumpCameraToGoal();
        setTimeout(() => { pbr.baseColorTexture.setTexture(clean); st.classList.remove('gburst'); mv.cameraOrbit = `${orbit.theta}rad ${orbit.phi}rad auto`; mv.jumpCameraToGoal(); }, 70 + Math.random() * 90);
        setTimeout(burst, 700 + Math.random() * 1800);
      };
      setTimeout(burst, 900);
    }
  }
  if (v.glow) {   // emissive glow that breathes (or flickers like a live wire)
    const t0 = performance.now();
    const tick = now => {
      if (!mv.isConnected) return;
      const t = (now - t0) / 1000;
      const k = (v.flicker ? (Math.random() < .05 ? .9 : .2 + .06 * Math.sin(t * 9)) : .28 + .16 * Math.sin(t / v.pulse * Math.PI * 2)) * (v.low ? .7 : 1);
      for (const m of mats) m.setEmissiveFactor(v.glow.map(c => c * k));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
function wireModel(root) {
  const mv = $('model-viewer', root); if (!mv) return;
  const st = mv.closest('.pstage');
  mv.addEventListener('load', async () => {
    try { await styleModel(mv, st.dataset.finish); } catch (e) { console.warn('variant', e); }
    st.classList.add('m3d-on');   // model (with its variant look) is in: hide the flat picture
  });
  mv.addEventListener('error', () => mv.parentNode.remove());   // keep the 2D art
  loadModelViewer().catch(() => mv.parentNode.remove());
}
function petStage(pet, { tier = 0, size = 'md', tilt = false, model = false, lite = false } = {}) {   // lite: still picture with its colours, for long lists
  const full = artUrl(`art/pets/${encodeURIComponent(pet.id)}.png`);
  const m3d = model && MODELS.has(pet.id);
  if (m3d) tilt = false;   // dragging spins the model instead
  const src = size === 'sm' ? artUrl(`art/pets/sm/${encodeURIComponent(pet.id)}.png`) : full;   // grids use small thumbnails
  const glitch = pet.finish === 'Glitch' ? `<img class="gl-r" src="${src}" alt=""><img class="gl-c" src="${src}" alt="">` : '';
  const spk = !lite && (pet.finish === 'Shadow' || pet.size === 'Titanic')
    ? `<div class="spks">${[...Array(size === 'sm' ? 4 : 8)].map(() => `<i style="--x:${rnd(8, 92).toFixed(0)}%;--y:${rnd(5, 80).toFixed(0)}%;--d:${rnd(0, 2.4).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)}"></i>`).join('')}</div>` : '';
  // Frost / Cosmic / Aqua / Electric effects live in layers behind and in front of the pet, so tilting shows depth
  const dots = (n, extra = () => '', y0 = -8, y1 = 60) => [...Array(n)].map(() => `<i style="--x:${rnd(2, 94).toFixed(0)}%;--y:${rnd(y0, y1).toFixed(0)}%;--d:${rnd(-6, 0).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)};${extra()}"></i>`).join('');
  const few = size === 'sm' ? .5 : 1;
  // Aqua: bubbles rising from the pedestal; Electric: lightning bolts that flash around the pet
  const bubbles = n => [...Array(n)].map(() => `<i style="--x:${rnd(8, 88).toFixed(0)}%;--y:${rnd(62, 88).toFixed(0)}%;--d:${rnd(-5, 0).toFixed(2)}s;--s:${rnd(.5, 1.3).toFixed(2)};--t:${rnd(3.2, 5).toFixed(2)}s"></i>`).join('');
  // Meteor: fireballs streaking down past the pet, embers rising; Toxic: fumes and radioactive sparks rising, bubbles popping in the puddle
  const meteors = n => [...Array(n)].map(() => `<i class="mt" style="--x:${rnd(20, 80).toFixed(0)}%;--y:${rnd(0, 45).toFixed(0)}%;--d:${rnd(-4, 0).toFixed(2)}s;--t:${rnd(2.4, 3.8).toFixed(2)}s;--a:${rnd(118, 142).toFixed(0)}deg;--s:${rnd(.7, 1.15).toFixed(2)}"></i>`).join('');
  const embers = n => [...Array(n)].map(() => `<i class="em" style="--x:${rnd(10, 88).toFixed(0)}%;--y:${rnd(60, 90).toFixed(0)}%;--d:${rnd(-3, 0).toFixed(2)}s;--t:${rnd(2, 3.4).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)}"></i>`).join('');
  const fumes = n => [...Array(n)].map(() => `<i class="fm" style="--x:${rnd(8, 80).toFixed(0)}%;--y:${rnd(55, 80).toFixed(0)}%;--d:${rnd(-5, 0).toFixed(2)}s;--t:${rnd(3.5, 5.5).toFixed(2)}s;--s:${rnd(.7, 1.3).toFixed(2)}"></i>`).join('');
  const sparks = n => [...Array(n)].map(() => `<i class="rs" style="--x:${rnd(6, 90).toFixed(0)}%;--y:${rnd(55, 92).toFixed(0)}%;--d:${rnd(-3, 0).toFixed(2)}s;--t:${rnd(1.6, 2.8).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)}"></i>`).join('');
  const pops = n => [...Array(n)].map((_, k) => `<i style="--x:${(k % 2 ? rnd(66, 90) : rnd(4, 28)).toFixed(0)}%;--d:${rnd(-2, 0).toFixed(2)}s;--t:${rnd(1.2, 2.2).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)}"></i>`).join('');
  const bolt = () => { let x = 10, pts = '10,0'; for (let y = 8; y <= 60; y += 8) { x = Math.max(2, Math.min(18, x + rnd(-7, 7))); pts += ` ${x.toFixed(1)},${y}`; } return pts; };
  const bolts = n => [...Array(n)].map(() => { const left = Math.random() < .5;
    return `<i style="--x:${(left ? rnd(-4, 14) : rnd(70, 88)).toFixed(0)}%;--y:${rnd(2, 40).toFixed(0)}%;--d:${rnd(-3, 0).toFixed(2)}s;--t:${rnd(1.6, 3).toFixed(2)}s;--r:${(left ? rnd(-35, 5) : rnd(-5, 35)).toFixed(0)}deg"><svg viewBox="0 0 20 60"><polyline points="${bolt()}"/></svg></i>`; }).join('');
  const fx = pet.finish === 'Frost'
    ? [`<div class="fx fxb">${dots(Math.round(10 * few), () => `--t:${rnd(4, 6.5).toFixed(2)}s`, -10, 20)}</div>`, `<div class="fx fxf">${dots(Math.round(5 * few), () => `--t:${rnd(3, 4.5).toFixed(2)}s`, -10, 20)}</div>`]
    : pet.finish === 'Cosmic'
      ? [`<div class="fx fxb">${dots(Math.round(8 * few))}</div><div class="ring rb"></div>`, `<div class="ring rf"></div><div class="orb o1"></div><div class="orb o2"></div>`]
      : pet.finish === 'Aqua'
        ? [`<div class="fx fxb">${bubbles(Math.round(7 * few))}</div>`, `<div class="fx fxf">${bubbles(Math.round(4 * few))}</div>`]
        : pet.finish === 'Electric'
          ? [`<div class="fx fxb">${bolts(size === 'sm' ? 2 : 3)}</div><div class="ring rb"></div>`, `<div class="ring rf"></div><div class="fx fxf">${bolts(size === 'sm' ? 1 : 2)}</div>`]
          : pet.finish === 'Meteor'
            ? [`<div class="shock"></div><div class="shock s2"></div><div class="fx fxb">${meteors(size === 'sm' ? 2 : 3)}${embers(Math.round(8 * few))}</div>`, `<div class="fx fxf">${meteors(size === 'sm' ? 1 : 2)}${embers(Math.round(4 * few))}</div>`]
            : pet.finish === 'Toxic'
              ? [`<div class="pops">${pops(size === 'sm' ? 4 : 6)}</div><div class="fx fxb">${fumes(Math.round(8 * few))}${sparks(Math.round(8 * few))}</div>`, `<div class="fx fxf">${fumes(Math.round(5 * few))}${sparks(Math.round(5 * few))}</div>`]
              : ['', ''];
  if (lite) fx[0] = fx[1] = '';
  const cls = ['pstage', size, lite ? 'lite' : '', pet.finish ? 'v-' + pet.finish : '', pet.size ? 's-' + pet.size : '', tilt ? 'tiltable' : '', m3d ? 'has3d' : ''].join(' ');
  const mv = m3d ? `<div class="m3dw"><model-viewer class="m3d" src="${artUrl(`art/models/${encodeURIComponent(pet.id)}.glb`)}" alt="${esc(petName(pet))} in 3D" camera-controls disable-zoom disable-pan interaction-prompt="none" touch-action="pan-y" camera-orbit="0deg 82deg auto" environment-image="neutral" exposure="1.05" shadow-intensity="0"></model-viewer></div>` : '';
  return `<div class="${cls}" data-finish="${pet.finish || ''}" style="--tc:${tierColor(tier)};--mask:url('${src}');--bd:${rnd(0, 2).toFixed(2)}s">
    <div class="aura"></div>
    <div class="tilt"><div class="ped"><i></i></div><div class="pshadow"></div>${fx[0]}
      <div class="bob"><div class="petimg"><img class="main" src="${src}" alt="${esc(petName(pet))}" draggable="false" onerror="petImgErr(this,'${full}')">${glitch}<div class="sil">${SIL}</div><div class="shine"></div>${mv}</div>${spk}</div>${fx[1]}
    </div></div>`;
}
// missing thumbnail -> try the full image -> silhouette
window.petImgErr = (img, full) => {
  const st = img.closest('.pstage');
  if (!img.src.endsWith(full) && img.dataset.tried !== '1') {
    img.dataset.tried = '1';
    st.querySelectorAll('.petimg img').forEach(i => { i.src = full; });
    st.style.setProperty('--mask', `url('${full}')`);
  } else img.closest('.petimg').classList.add('missing');
};
// tilt + parallax: hover on desktop, drag on phone (only stages marked tiltable, so grids still scroll)
function setTilt(st, x, y) { st.style.setProperty('--ry', (x * 22).toFixed(1) + 'deg'); st.style.setProperty('--rx', (-y * 16).toFixed(1) + 'deg'); st.style.setProperty('--px', (x * 10).toFixed(1) + 'px'); st.style.setProperty('--py', (y * 6).toFixed(1) + 'px'); }
function rel(st, e) { const r = st.getBoundingClientRect(); return [Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)), Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1))]; }
document.addEventListener('pointermove', e => {
  const st = e.target.closest?.('.pstage'); if (!st || st.classList.contains('has3d')) return;   // 3D models: drag rotates them instead
  if (e.pointerType === 'mouse' || st.classList.contains('tiltable')) { st.classList.add('tilting'); setTilt(st, ...rel(st, e)); }
});
document.addEventListener('pointerout', e => { const st = e.target.closest?.('.pstage'); if (st && !st.contains(e.relatedTarget)) { st.classList.remove('tilting'); setTilt(st, 0, 0); } });
document.addEventListener('pointerup', e => { const st = e.target.closest?.('.pstage'); if (st && e.pointerType !== 'mouse') { st.classList.remove('tilting'); setTilt(st, 0, 0); } });

function eggArt(tier, cls = '') {
  return `<div class="eggart ${cls}${SPECIAL_TIER[tier] ? ' ' + tier : ''}" style="--tc:${tierColor(tier)}"><img src="${artUrl(`art/eggs/${TIER_FILE[tier]}.png`)}" alt="" draggable="false" onerror="this.parentNode.classList.add('missing')"><div class="eggcss"></div></div>`;
}

// ---------------------------------------------------------------- animation helpers (respect replay speed / skip)
const SPEEDS = [1, 2, 4, 8];
const RP = { speed: 1, skip: false, running: false };
function anim(el, frames, ms, opts = {}) {
  if (!el) return Promise.resolve();
  const a = el.animate(frames, { duration: RP.skip ? 0 : ms / RP.speed, easing: opts.easing || 'ease-out', fill: opts.fill || 'none' });
  return a.finished.catch(() => { });
}
const wait = ms => RP.skip ? Promise.resolve() : new Promise(r => setTimeout(r, ms / RP.speed));
function center(el, host) { const r = el.getBoundingClientRect(), h = host.getBoundingClientRect(); return { x: r.left - h.left + r.width / 2, y: r.top - h.top + r.height / 2 }; }

// ---------------------------------------------------------------- arena (DOM)
const Arena = {
  init() { this.el = $('.arena'); this.bossRow = $('#bossrow'); this.allyRow = $('#allyrow'); this.fx = $('#fx'); },
  setBoss(b) {
    this.bossRow.getAnimations().forEach(a => a.cancel());
    this.bossRow.className = 'bossrow' + (b && b.brawlers.length > 1 ? ' team' : '');
    this.el.classList.toggle('xmas', !!b?.event);
    this.bossRow.innerHTML = '';
    if (!b) return;
    this.bossRow.style.setProperty('--tc', tierColor(b.tier));
    this.bossRow.innerHTML = b.brawlers.map((x, i) => `<div class="bport" style="--i:${i}"><div class="bglow"></div><img src="${icon(x.id)}" alt="" draggable="false"><div class="bped"></div></div>`).join('');
    this.bossRow.style.opacity = 1;
  },
  setAllies(players) {
    this.allyRow.innerHTML = players.map(p => {
      const col = p.w === 'R' ? '#e8e4ff' : playerByKey(p.w)?.color || '#fff';
      const who = p.w === 'R' ? 'Random' : playerByKey(p.w)?.name;
      return `<div class="aport" style="--pc:${col}"><img src="${icon(p.b)}" alt="" draggable="false"><span>${esc(who)}</span></div>`;
    }).join('');
  },
  bosses() { return $$('.bport img', this.bossRow); },
  async attack(i, color, crit) {
    const a = $$('.aport', this.allyRow)[i]; const targets = this.bosses(); if (!a || !targets.length) return null;
    const t = targets[Math.floor(Math.random() * targets.length)];
    const from = center(a, this.el), to = center(t, this.el);
    await anim(a, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-18px) scale(1.12)' }], 130);
    const ball = document.createElement('div'); ball.className = 'shot' + (crit ? ' crit' : ''); ball.style.setProperty('--c', color);
    this.fx.appendChild(ball);
    const mid = { x: (from.x + to.x) / 2 + rnd(-40, 40), y: Math.min(from.y, to.y) - 60 };
    await anim(ball, [{ transform: `translate(${from.x}px,${from.y}px) scale(.6)` }, { transform: `translate(${mid.x}px,${mid.y}px) scale(1)`, offset: .5 }, { transform: `translate(${to.x}px,${to.y}px) scale(1.2)` }], 240, { easing: 'linear' });
    ball.remove();
    anim(a, [{ transform: 'translateY(-18px) scale(1.12)' }, { transform: 'translateY(0) scale(1)' }], 160);
    this.burst(to, crit ? '#ffc93c' : color, crit ? 14 : 7);
    anim(t, [{ transform: 'none', filter: 'brightness(3)' }, { transform: `translateX(${crit ? 12 : 6}px) rotate(${crit ? 4 : 2}deg)`, filter: 'brightness(1.6)', offset: .35 }, { transform: 'translateX(-4px)', filter: 'brightness(1)', offset: .7 }, { transform: 'none', filter: 'none' }], crit ? 320 : 220);
    if (crit) { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
    return to;
  },
  burst(at, color, n) {
    if (RP.skip) return;
    for (let k = 0; k < n; k++) {
      const p = document.createElement('i'); p.className = 'pt'; p.style.setProperty('--c', color); this.fx.appendChild(p);
      const ang = rnd(0, Math.PI * 2), d = rnd(30, 90);
      p.animate([{ transform: `translate(${at.x}px,${at.y}px) scale(1)`, opacity: 1 }, { transform: `translate(${at.x + Math.cos(ang) * d}px,${at.y + Math.sin(ang) * d + 30}px) scale(0)`, opacity: 0 }], { duration: 550, easing: 'cubic-bezier(.2,.8,.4,1)' }).finished.then(() => p.remove());
    }
  },
  intro() { return anim(this.bossRow, [{ transform: 'scale(.2) translateY(40px)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: .7 }, { transform: 'scale(1)', opacity: 1 }], 650); },
  async death() {
    const c = center(this.bossRow, this.el);
    await anim(this.bossRow, [{ transform: 'none', filter: 'none' }, { transform: 'rotate(-8deg) scale(1.05)', filter: 'brightness(2.5)', offset: .3 }, { transform: 'rotate(20deg) scale(.2) translateY(60px)', filter: 'brightness(4)', opacity: 0 }], 900, { fill: 'forwards' });
    this.burst(c, '#ffffff', 26);
    this.bossRow.getAnimations().forEach(a => a.cancel()); this.bossRow.style.opacity = 0;
  },
  async escape() {
    await anim(this.bossRow, [{ transform: 'none' }, { transform: 'translateX(-14px) rotate(-6deg)', offset: .25 }, { transform: 'translateX(130vw) rotate(8deg)' }], 1300, { easing: 'ease-in', fill: 'forwards' });
    this.bossRow.getAnimations().forEach(a => a.cancel()); this.bossRow.style.opacity = 0;
  },
  async dropEggs(n, tier) {
    const box = document.createElement('div'); box.className = 'eggdrop';
    box.innerHTML = [...Array(n)].map(() => eggArt(tier)).join(''); this.fx.appendChild(box);
    await Promise.all($$('.eggart', box).map((e, i) => anim(e, [{ transform: 'translateY(-320px) rotate(-20deg)' }, { transform: 'translateY(0) rotate(0)', offset: .7 }, { transform: 'translateY(-26px) rotate(6deg)', offset: .85 }, { transform: 'translateY(0) rotate(0)' }], 900 + i * 120, { easing: 'ease-in' })));
    this.burst(center(box, this.el), tierColor(tier), 18);
  },
};

// ---------------------------------------------------------------- HUD
const HUD = {
  boss: null,
  set(boss, dealt) {
    this.boss = boss;
    const t = boss ? boss.tier : 0;
    $('#b-tier').textContent = boss ? tierName(t) : '';
    $('#b-tier').style.setProperty('--tc', tierColor(t));
    $('#b-type').textContent = boss ? `${boss.event ? '🎄 Christmas ' : ''}${TYPE_LABEL[boss.type]} · #${boss.id}` : '';
    $('#b-name').textContent = boss ? bossName(boss) : 'No boss yet';
    this.hp(dealt, true); this.timer();
  },
  hp(dealt, instant) {
    const b = this.boss; if (!b) return;
    const left = Math.max(0, b.hp - dealt), f = left / b.hp * 100;
    const fill = $('#hp-fill'), ghost = $('#hp-ghost');
    if (instant) { fill.style.transition = ghost.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transition = ghost.style.transition = ''; })); }
    fill.style.width = f + '%'; ghost.style.width = f + '%';
    $('#hp-text').textContent = `${fmt(left)} / ${fmt(b.hp)} HP`;
    if (!instant) { const hp = $('.hp'); hp.classList.remove('hpflash'); void hp.offsetWidth; hp.classList.add('hpflash'); }
  },
  timer() {
    const b = this.boss, el = $('#b-timer');
    if (!el) return;
    if (!b || RP.running) { el.hidden = true; return; }
    el.hidden = false;
    if (b.status === 'waiting') { el.textContent = 'waiting for your next game'; el.classList.remove('low'); return; }
    if (b.status !== 'alive') { el.textContent = b.status === 'dead' ? 'defeated' : 'escaped'; return; }
    const ms = new Date(b.deadline) - Date.now();
    el.textContent = '⏱ ' + timeLeft(ms); el.classList.toggle('low', ms < 12 * 3600e3);
  },
};
setInterval(() => HUD.timer(), 1000);

function floatText(x, y, text, cls) {
  const d = document.createElement('div'); d.className = 'dmg ' + (cls || ''); d.textContent = text;
  d.style.left = x + 'px'; d.style.top = y + 'px'; $('#fx').appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
function banner(html, color, ms = 1400) {
  const b = $('#banner'); b.innerHTML = html; b.style.setProperty('--bc', color || '#ff5d6c'); b.hidden = false;
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  return wait(ms).then(() => { b.hidden = true; });
}
function gameCard(g) {
  const el = $('#gamecard');
  if (!g) { el.hidden = true; return; }
  const res = { v: 'Victory', l: 'Defeat', d: 'Draw' }[g.r];
  el.innerHTML = `<div class="gc-top"><b class="${g.r}">${res}</b><span>${esc(title(String(g.mode || '').replace(/([A-Z])/g, ' $1')))} · ${esc(g.map || '')}</span><span>${day(g.t)}</span></div>
    <div class="gc-row">${g.p.map(p => `<div class="gc-p"><img src="${icon(p.b)}" alt=""><div><b>${esc(p.w === 'R' ? 'Random' : playerByKey(p.w)?.name)}</b>${esc(title(p.bn))}</div><span class="gl gl-${p.g || 'x'}">${p.g || '?'}</span></div>`).join('')}</div>`;
  el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}

// ---------------------------------------------------------------- boss view
const currentBoss = () => STATE.bosses[STATE.bosses.length - 1] || null;
const allyPlayers = g => (g?.p || []).slice(0, 3);
function showBossState() {
  const b = currentBoss();
  Arena.setBoss(b);
  const g = b?.hits?.length ? GBY[b.hits[b.hits.length - 1].t] : GAMES[GAMES.length - 1];
  Arena.setAllies(allyPlayers(g));
  HUD.set(b, b ? b.dealt : 0);
  gameCard(null); renderBossInfo();
}
function factsHTML(b) {
  const f = b.facts || {};
  if (b.type === 'rival') return `Enemy <b>${esc(title(b.name))}</b> has faced us <b>${f.faced}</b> times and beaten us in <b>${f.beatUs}</b> (we won ${f.weWon}).`;
  if (b.type === 'random') return `<b>${esc(b.name)}</b> was our random teammate in <b>${f.games}</b> game${f.games === 1 ? '' : 's'}, playing mostly <b>${esc(title(b.brawlers[0].name))}</b>. Average grade <span class="gl gl-${f.letter}" style="display:inline-grid">${f.letter}</span> (${f.avg}). Record together ${f.won}-${f.lost}.`;
  return 'A squad of rivals: ' + (f.members || []).map(m => `<b>${esc(title(m.name))}</b> (beat us ${m.beatUs}/${m.faced})`).join(', ') + '. Drops <b>3 eggs</b>.';
}
function renderBossInfo() {
  const b = currentBoss(), el = $('#boss-info');
  if (!b) { el.innerHTML = `<div class="empty"><b>No games yet</b>Play a ranked game and the first boss appears.</div>`; return; }
  const n = b.hits.length, per = n ? b.dealt / n : 0, left = Math.max(0, b.hp - b.dealt);
  const need = Math.ceil(left / CFG.damage.perGame);
  const eggs = `${b.eggs} ${tierName(b.event ? 'xmas' : b.tier)} egg${b.eggs > 1 ? 's' : ''}${b.event ? ' (a Christmas pet in every one)' : ''}`;
  const status = b.status === 'waiting'
    ? `<p class="note">This boss shows up with your next ranked game. Beat it for <b>${eggs}</b>.</p>`
    : `<div class="stats"><div><b>${n}</b><small>games so far</small></div><div><b>${fmt(per)}</b><small>dmg per game</small></div><div><b>~${need}</b><small>avg games left</small></div></div>
       <p class="note">Reward: <b>${eggs}</b> for each of you. Wins hit 1.4× harder, S grades crit.</p>`;
  const hits = b.hits.slice(-15).reverse().map(h => {
    const g = GBY[h.t]; if (!g) return '';
    return `<div class="hit"><span class="r ${g.r}"></span>${g.p.map(p => `<img src="${icon(p.b)}" alt="" loading="lazy">`).join('')}<span class="m">${esc(g.map || '')}</span><b>${h.p.some(p => p[2]) ? '💥 ' : ''}${fmt(h.d)}</b></div>`;
  }).join('');
  const un = unopened().length;
  el.innerHTML = `<h3>${b.event ? '🎄 Christmas ' : ''}${esc(TYPE_LABEL[b.type])}: ${esc(bossName(b))}</h3><div class="facts">${factsHTML(b)}</div>${status}
    ${hits ? `<h4 class="sec">Recent hits</h4><div class="hits">${hits}</div>` : ''}
    ${un ? `<p style="text-align:center;margin:14px 0 2px"><button class="btn big" data-go="eggs">Hatch ${un} egg${un > 1 ? 's' : ''}!</button></p>` : ''}`;
}

// ---------------------------------------------------------------- replay
function buildSegments() {
  const seen = LS.get('seen', null), statuses = LS.get('status', {});
  const segs = [];
  for (const b of STATE.bosses) {
    const hits = seen ? b.hits.filter(h => h.t > seen) : [];
    const wasAlive = statuses[b.id] === 'alive' || statuses[b.id] === 'waiting';
    const ended = (b.status === 'dead' || b.status === 'escaped') && (hits.length || wasAlive);
    if (!hits.length && !ended) continue;
    const before = b.hits.filter(h => !hits.includes(h)).reduce((s, h) => s + h.d, 0);
    segs.push({ boss: b, hits, before, ended, fresh: hits.length && hits[0] === b.hits[0] });
  }
  return segs;
}
function markSeen() {
  LS.set('seen', STATE.processed || null);
  LS.set('status', Object.fromEntries(STATE.bosses.map(b => [b.id, b.status])));
}
async function normalSpeed(fn) { const sp = RP.speed; RP.speed = 1; RP.skip = false; try { await fn(); } finally { RP.speed = sp; } }
async function replay(segs) {
  const total = segs.reduce((s, x) => s + x.hits.length, 0);
  RP.running = true; RP.skip = false;
  RP.speed = total > 40 ? 8 : total > 20 ? 4 : total > 8 ? 2 : 1;
  $('#rp-speed').textContent = RP.speed + '×'; $('#replaybar').hidden = false;
  let done = 0, newEggs = 0;
  const totalEl = document.createElement('div'); totalEl.className = 'total'; $('#fx').appendChild(totalEl);
  for (const seg of segs) {
    const b = seg.boss;
    $$('.eggdrop').forEach(e => e.remove()); Arena.setBoss(b);
    let dealt = seg.before; HUD.set(b, dealt);
    if (seg.fresh) await normalSpeed(async () => { await Arena.intro(); await banner(b.event ? `🎄 CHRISTMAS BOSS! 🎄<small>${tierName(b.tier)} ${TYPE_LABEL[b.type]} · drops Christmas eggs</small>` : `NEW BOSS!<small>${tierName(b.tier)} ${TYPE_LABEL[b.type]}</small>`, b.event ? tierColor('xmas') : tierColor(b.tier), b.event ? 1800 : 1300); });
    let run = 0;
    for (const h of seg.hits) {
      const g = GBY[h.t];
      $('#rp-count').textContent = `Game ${++done} of ${total}`;
      if (!RP.skip) { gameCard(g); Arena.setAllies(allyPlayers(g)); }
      for (let i = 0; i < h.p.length; i++) {
        const [w, d, c] = h.p[i];
        const col = w === 'R' ? '#ffffff' : playerByKey(w)?.color || '#fff';
        const pt = RP.skip ? null : await Arena.attack(i, col, !!c);
        dealt += d; run += d;
        if (!RP.skip) { HUD.hp(dealt); totalEl.textContent = `−${fmt(run)}`; }
        if (pt) floatText(pt.x + rnd(-30, 30), pt.y - 20, fmt(d), c ? 'crit' : d < CFG.damage.perGame * .2 ? 'chip' : '');
        await wait(90);
      }
      await wait(360);
    }
    HUD.hp(dealt, RP.skip);
    if (b.status === 'dead' && seg.hits.length && seg.hits[seg.hits.length - 1] === b.hits[b.hits.length - 1]) {
      await normalSpeed(async () => {
        gameCard(null);
        await Arena.death();
        await banner(`DEFEATED!<small>${esc(bossName(b))} went down in ${b.hits.length} games</small>`, '#5fe39a', 1500);
        await Arena.dropEggs(b.eggs, b.event ? 'xmas' : b.tier);
        await banner(`+${b.eggs} ${tierName(b.event ? 'xmas' : b.tier)} egg${b.eggs > 1 ? 's' : ''}!<small>for both of you</small>`, tierColor(b.event ? 'xmas' : b.tier), 1600);
      });
      newEggs += b.eggs;
    } else if (b.status === 'escaped' && seg.ended) {
      await normalSpeed(async () => {
        gameCard(null);
        await banner(`ESCAPED!<small>${Math.round(Math.min(1, b.dealt / b.hp) * 100)}% damage done. No worries, the next boss is coming.</small>`, '#a59fcf', 1600);
        await Arena.escape();
        if (hasPity(b)) {
          await Arena.dropEggs(1, 0);
          await banner(`+1 ${tierName(0)} pity egg!<small>for both of you</small>`, tierColor(0), 1500);
        }
      });
      if (hasPity(b)) newEggs += 1;
    }
  }
  totalEl.remove(); $$('.eggdrop').forEach(e => e.remove());
  $('#replaybar').hidden = true; gameCard(null);
  RP.running = false; RP.speed = 1; RP.skip = false;
  markSeen();
  const cur = currentBoss();
  showBossState();
  if (cur && cur.status === 'waiting' && segs.length) { await Arena.intro(); await banner(`NEXT BOSS<small>${tierName(cur.tier)} ${TYPE_LABEL[cur.type]}: arrives with your next game</small>`, tierColor(cur.tier), 1800); }
  updateEggBadge();
  if (newEggs && unopened().length) setTimeout(() => go('eggs'), 400);
}
if ($('#rp-skip')) $('#rp-skip').onclick = () => { RP.skip = true; document.getAnimations().forEach(a => { try { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); } catch { } }); };
if ($('#rp-speed')) $('#rp-speed').onclick = () => { RP.speed = SPEEDS[(SPEEDS.indexOf(RP.speed) + 1) % SPEEDS.length]; $('#rp-speed').textContent = RP.speed + '×'; };

// ---------------------------------------------------------------- music
function musicHTML(pet) {
  if (pet.kind !== 'artist') return '';
  const a = ROSTER.artists[rosterPet(pet).base];
  if (!a) return '';
  if (!a.song) return `<div class="music"><a class="btn" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://soundcloud.com/search?q=${encodeURIComponent(a.name)}">Find ${esc(a.name)} on SoundCloud ↗</a></div>`;
  return `<div class="music" data-song="${esc(a.song)}" data-name="${esc(a.name)}"><button class="playbtn">▶ Play ${esc(a.name)}</button></div>`;
}
// An artist's newest upload can be unplayable in embeds (preview-only releases), which stops auto_play cold.
// SoundCloud's widget API picks a random track, presses play, and skips ahead (up to 3 tracks) until something is actually playing.
let scApi = null;
const loadSC = () => scApi ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
  s.onload = () => res(window.SC); s.onerror = () => { scApi = null; rej(); }; document.head.appendChild(s);
});
function kickPlayer(iframe, onState = () => { }) {
  return loadSC().then(SC => {
    const w = SC.Widget(iframe); let skips = 0, started = false;
    w.bind(SC.Widget.Events.PLAY_PROGRESS, e => { if (e.currentPosition > 0) started = true; });
    const tell = on => w.getCurrentSound(s => onState(on, s?.title || ''));   // play state + the song's title
    w.bind(SC.Widget.Events.PLAY, () => tell(true)); w.bind(SC.Widget.Events.PAUSE, () => tell(false)); w.bind(SC.Widget.Events.FINISH, () => tell(false));   // once sound plays, leave it alone (so your own pause sticks)
    const check = () => setTimeout(() => {
      if (!iframe.isConnected || started) return;   // pet closed, or music is going
      w.isPaused(paused => { if (paused && skips++ < 3) { w.next(); w.play(); check(); } });
    }, 2500);
    w.bind(SC.Widget.Events.READY, () => {
      w.getSounds(list => {   // start on a random track from the artist's list (single-track links just play that one)
        const n = (list || []).length;
        if (n > 1) w.skip(Math.floor(Math.random() * n));
        w.play(); check();
      });
    });
    return w;
  }).catch(() => null);
}
// autoplay: start the player right away (opening a pet is a tap, so browsers allow sound). The SoundCloud
// player itself is kept off screen; a small pill plays/pauses it, so the viewer stays short.
function wireMusic(root, autoplay = false) {
  const m = $('.music[data-song]', root); if (!m) return;
  const play = () => {
    const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(m.dataset.song)}&auto_play=false&visual=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&color=%23ff5500`;
    m.innerHTML = `<button class="mpill">▶ ${esc(m.dataset.name)}</button><iframe class="schide" allow="autoplay; encrypted-media" src="${src}" title="SoundCloud player"></iframe>`;
    const pill = $('.mpill', m); let playing = false;
    const show = (on, song = '') => { playing = on; pill.innerHTML = `${on ? '⏸' : '▶'} ${esc(m.dataset.name)}${song ? ` <span>· ${esc(song)}</span>` : ''}`; pill.title = song; pill.classList.toggle('on', on); };
    // tap = play/pause, double-tap = next song (back to the first after the last)
    kickPlayer($('iframe', m), show).then(w => {
      const one = () => w ? (playing ? w.pause() : w.play()) : window.open(m.dataset.song, '_blank', 'noopener');
      const two = () => w ? w.getSounds(list => w.getCurrentSoundIndex(i => { const n = (list || []).length || 1; w.skip(((i ?? 0) + 1) % n); w.play(); })) : one();
      let t = null; pill.onclick = () => { if (t) { clearTimeout(t); t = null; two(); } else t = setTimeout(() => { t = null; one(); }, 260); };
    });
  };
  if (autoplay) play(); else $('.playbtn', m).onclick = play;
}

// ---------------------------------------------------------------- modal + viewer
function openModal(html, onOpen) {
  TRADE_VIEW = null; document.body.classList.remove('trading'); const m = $('#modal'); m.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">✕</button>${html}</div>`; m.hidden = false;
  $('.x', m).onclick = closeModal; m.onclick = e => { if (e.target === m) closeModal(); };
  onOpen?.(m);
}
function closeModal() { const m = $('#modal'); if (!m) return; m.hidden = true; m.innerHTML = ''; TRADE_VIEW = null; clearInterval(TRADE_POLL); document.body.classList.remove('trading'); if (PETS_DIRTY) { PETS_DIRTY = false; if (!$('#v-pets').hidden) renderPets(); } }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function viewPet(egg, ownerTag, hatchedBy = ownerTag) {
  const pet = egg.pet, r = rosterPet(pet), b = bossById(egg.boss);
  const when = egg.fused ? egg.t : opened(hatchedBy)[egg.id], uid = uidOf(hatchedBy, egg.id);
  const fg = ownerTag === ME && SYNC.url ? fuseGroups().find(l => l.some(x => x.uid === uid)) : null;
  const canTrade = SYNC.url && when && (ownerTag === ME || ownerTag === PARTNER);
  const eqp = SYNC.url && CFG.coins && when && ownerTag === ME && !valleyFounded(ME) && ownership().own[uid] === ME ? equipPlan(uid) : null;
  const has3d = MODELS.has(pet.id);
  openModal(`<div class="viewer">${petStage(pet, { tier: egg.tier, size: 'lg', tilt: true, model: true })}</div>
    <div class="vname">${esc(r.name)}</div><div class="vsub">${esc(r.baseName)}${r.kind === 'artist' ? ' (artist)' : r.kind === 'kaiju' ? ' (One Piece)' : ''} × ${esc(r.kind === 'kaiju' || r.kind === 'event' || r.kind === 'candy' || r.kind === 'fruit' || r.kind === 'plush' || r.kind === 'olympian' || r.kind === 'titan' || r.kind === 'gem' || r.kind === 'jaeger' || r.kind === 'toy' || r.kind === 'patient' || r.kind === 'alchemy' || r.kind === 'prism' || r.kind === 'sin' ? r.animal : title(r.animal))}${r.kind === 'event' ? ` · ${esc(CFG.eggs.events?.[r.event]?.name || r.event)} limited edition` : ''}</div>
    <div class="tags" style="margin-top:6px">${tagHTML(pet)}</div>
    ${musicHTML(pet)}
    <div class="vrows">
      <div><small>Egg</small>${egg.fused ? '🧬 Fused' : `<span style="color:${tierColor(eT(egg))}">${tierName(eT(egg))}</span>`}</div>
      <div><small>Owner</small>${esc(player(ownerTag)?.name)}</div>
      <div><small>From</small>${egg.fused ? (src => `2 × ${src.size ? src.size + ' ' : ''}${esc(petName(src))}`)(eggByUid(egg.fused[0])?.egg.pet || { ...pet, size: null }) : egg.src ? esc(eggFrom(egg)) : `#${b?.id} ${esc(b ? bossName(b) : '?')}`}</div>
      <div><small>${egg.fused ? 'Fused' : when ? 'Hatched' : 'Dropped'}</small>${day(when || egg.t)}${hatchedBy !== ownerTag ? ` by ${esc(player(hatchedBy)?.name)}` : ''}</div>
    </div>
    ${CFG.coins && when ? `<p class="earn">🪙 <b>${fmtC(petRate(pet))}</b> ${esc(COIN().name)}/day ${valleyFounded(ownerTag) ? `at full rate (${Math.round((CFG.valley.buildings.bank.rate[0] || 1) * 100)}% in the Coin Bank)` : 'when equipped'}${petMult(pet) > 1 ? ` <small>(${+(COIN().perDay[isUltra(pet) ? 'ultra' : pet.kind])} × ${petMult(pet)})</small>` : ''}</p>` : ''}
    ${eqp ? `<p style="text-align:center;margin:12px 0 0"><button class="btn${eqp.off ? '' : ' eqbtn'}" id="vequip">${eqp.off ? 'Unequip' : `⚡ Equip${eqp.swap ? ` (swaps out ${esc(petName(eggByUid(eqp.swap).egg.pet))}, ${(d => (d >= 0 ? '+' : '−') + fmtC(Math.abs(d)))(petRate(pet) - petRate(eggByUid(eqp.swap).egg.pet))}/day)` : ` (+${fmtC(petRate(pet))}/day)`}`}</button></p>` : ''}
    ${fg ? `<p style="text-align:center;margin:12px 0 0"><button class="btn" id="vfuse">🧬 Fuse 2 into ${fuseTo(pet)}${fg.length > 2 ? ` (you have ${fg.length})` : ''}</button></p>` : ''}
    ${canTrade ? `<p style="text-align:center;margin:12px 0 0"><button class="btn" id="vtrade">🔁 ${ownerTag === ME ? 'Trade this pet' : 'Ask for this pet'}</button></p>` : ''}
    <p class="note" style="text-align:center">${has3d ? 'Drag the pet to spin it around.' : 'Drag the pet to tilt it.'}</p>`, m => {
    wireMusic(m, true); wireModel(m);
    $('#vtrade', m)?.addEventListener('click', () => tradeBuilder(ownerTag === ME ? { give: [uid] } : { get: [uid] }));
    $('#vfuse', m)?.addEventListener('click', () => fuseFlow(fusePair(fg, uid)));
    $('#vequip', m)?.addEventListener('click', async e => { e.target.disabled = true; try { await saveEquip(eqp.list); closeModal(); renderPets(); } catch (err) { e.target.disabled = false; equipErr(err); } });
  });
}

// ---------------------------------------------------------------- hatching
function hatchFlow(eggs) {
  const ov = document.createElement('div'); ov.className = 'hatch';
  ov.innerHTML = `<div class="rays"></div><div class="hstage"></div><div class="htop"></div><div class="htext"></div><div class="hbtns"></div>`;
  document.body.appendChild(ov);
  const keep = { speed: RP.speed, skip: RP.skip }; RP.speed = 1; RP.skip = false;
  let i = 0, raf = 0;
  const close = () => { cancelAnimationFrame(raf); ov.remove(); Object.assign(RP, keep); renderEggs(); renderBossInfo(); };
  const next = async () => {
    const egg = eggs[i], pet = egg.pet, col = tierColor(eT(egg));
    ov.classList.remove('open'); ov.style.setProperty('--hc', col + '55'); ov.style.setProperty('--hc2', col);
    $('.htop', ov).textContent = `${tierName(eT(egg))} Egg${eggs.length > 1 ? ` · ${i + 1}/${eggs.length}` : ''}`;
    $('.htext', ov).innerHTML = `<div class="sub">Tap to crack it open!</div>`;
    $('.hbtns', ov).innerHTML = '';
    const stage = $('.hstage', ov); stage.innerHTML = eggArt(eT(egg), 'big');
    const eg = $('.eggart', stage);
    await anim(eg, [{ transform: 'translateY(-60vh)' }, { transform: 'translateY(0)', offset: .75 }, { transform: 'translateY(-20px)', offset: .88 }, { transform: 'translateY(0)' }], 650, { easing: 'ease-in' });
    const rare = pet.kind === 'artist' || pet.kind === 'candy' || pet.kind === 'fruit' || pet.kind === 'plush' || pet.kind === 'olympian' || pet.kind === 'titan' || pet.kind === 'gem' || pet.kind === 'jaeger' || pet.kind === 'toy' || pet.kind === 'patient' || pet.kind === 'alchemy' || pet.kind === 'prism' || pet.kind === 'kaiju' || pet.kind === 'sin' || pet.kind === 'event' || pet.finish || pet.size, need = pet.kind === 'sin' ? 9 : pet.kind === 'kaiju' || pet.kind === 'prism' ? 7 : rare ? 5 : 3;
    let taps = 0; const t0 = performance.now();
    await new Promise(res => {
      const loop = now => {
        const k = Math.min(1, taps / need + (now - t0) / 9000), t = now / 1000;
        eg.style.transform = `rotate(${(Math.sin(t * (14 + k * 22)) * (3 + k * 16)).toFixed(2)}deg) scale(${(1 + k * .08).toFixed(3)})`;
        eg.style.setProperty('--glow', (k * (rare ? 1 : .6)).toFixed(2));
        if (rare && k > .5) eg.style.setProperty('--tc', isUltra(pet) ? '#ffffff' : pet.kind === 'sin' ? '#d4145a' : pet.kind === 'kaiju' ? '#3dff9a' : pet.kind === 'candy' ? '#ff6fb5' : pet.kind === 'fruit' ? '#ffb02e' : pet.kind === 'plush' ? '#3fd6c6' : pet.kind === 'olympian' ? '#f5c542' : pet.kind === 'titan' ? '#7b8cff' : pet.kind === 'gem' ? '#3ee0d0' : pet.kind === 'jaeger' ? '#ff8a3d' : pet.kind === 'toy' ? '#3d6bff' : pet.kind === 'patient' ? '#3ddcb0' : pet.kind === 'alchemy' ? '#c77a2e' : pet.kind === 'prism' ? '#e6a8ff' : pet.kind === 'event' ? '#ff4d5e' : pet.size === 'Titanic' ? '#ff2a6a' : pet.size === 'Mini' ? '#ff9ad5' : '#ffc93c');
        if (k >= 1) return res();
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      ov.onclick = () => { taps++; anim(eg, [{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], 160); };
    });
    ov.onclick = null;
    const fl = document.createElement('div'); fl.className = 'flash'; document.body.appendChild(fl); setTimeout(() => fl.remove(), 800);
    markOpened(ME, egg.id, new Date().toISOString()); updateEggBadge(); syncPush();
    stage.innerHTML = petStage(pet, { tier: egg.tier, size: 'lg', tilt: true });
    ov.classList.add('open');
    await anim($('.pstage', stage), [{ transform: 'scale(.1) translateY(80px)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .65 }, { transform: 'scale(1)', opacity: 1 }], 650);
    const r = rosterPet(pet);
    const vname = [pet.finish, pet.size].filter(Boolean).join(' ');
    const headline = isUltra(pet) ? `✦ ULTRA RARE${vname ? ' ' + vname.toUpperCase() : ''}!!! ✦` : pet.kind === 'sin' ? `😈 ${vname ? vname.toUpperCase() + ' ' : ''}DEADLY SIN: ${petName(pet).toUpperCase()}!!! 😈` : pet.kind === 'kaiju' ? `${vname ? vname.toUpperCase() + ' ' : ''}KAIJU HYBRID!!` : pet.kind === 'event' ? `🎄 ${vname ? vname.toUpperCase() + ' ' : ''}${(CFG.eggs.events?.[r.event]?.name || '').toUpperCase()} PET! 🎄` : pet.size === 'Titanic' || pet.size === 'Mini' ? `${vname.toUpperCase()}!!` : pet.kind === 'candy' ? `🍬 ${vname ? vname.toUpperCase() + ' ' : ''}CANDY HYBRID! 🍬` : pet.kind === 'fruit' ? `🍓 ${vname ? vname.toUpperCase() + ' ' : ''}FRUIT HYBRID! 🍓` : pet.kind === 'plush' ? `🧸 ${vname ? vname.toUpperCase() + ' ' : ''}HORROR PLUSH! 🧸` : pet.kind === 'olympian' ? `🏛️ ${vname ? vname.toUpperCase() + ' ' : ''}OLYMPIAN! 🏛️` : pet.kind === 'titan' ? `🪐 ${vname ? vname.toUpperCase() + ' ' : ''}SPACE TITAN!! 🪐` : pet.kind === 'gem' ? `💎 ${vname ? vname.toUpperCase() + ' ' : ''}GEM FOSSIL!! 💎` : pet.kind === 'jaeger' ? `🌪️ ${vname ? vname.toUpperCase() + ' ' : ''}DISASTER JAEGER!! 🌪️` : pet.kind === 'patient' ? `🩹 ${vname ? vname.toUpperCase() + ' ' : ''}PATIENT ESCAPED THE LAB! 🧪` : pet.kind === 'toy' ? `🪀 ${vname ? vname.toUpperCase() + ' ' : ''}LIVING TOY! 🪀` : pet.kind === 'alchemy' ? `⚗️ ${vname ? vname.toUpperCase() + ' ' : ''}ALCHEMIST CREATION!! ⚗️` : pet.kind === 'prism' ? `💠 ${vname ? vname.toUpperCase() + ' ' : ''}PRISMATIC BEAST!! 💠` : pet.kind === 'artist' ? (vname ? `${vname} artist pet!` : 'ARTIST PET!') : vname ? `${vname}!` : 'New pet!';
    $('.htext', ov).innerHTML = `<div class="sub">${headline}</div><div class="lilita">${esc(r.name)}</div><div class="tags">${tagHTML(pet)}</div>`;
    const btns = $('.hbtns', ov);
    if (pet.kind === 'artist' && ROSTER.artists[r.base]?.song) {
      const pb = document.createElement('button'); pb.className = 'btn'; pb.textContent = '▶ Song';
      pb.onclick = () => { close(); viewPet(egg, ME); setTimeout(() => $('#modal .playbtn')?.click(), 50); };
      btns.appendChild(pb);
    }
    const nb = document.createElement('button'); nb.className = 'btn big';
    nb.textContent = i < eggs.length - 1 ? `Next egg (${eggs.length - i - 1})` : 'Done';
    nb.onclick = () => { i++; if (i < eggs.length) next(); else { close(); go('pets'); } };
    btns.appendChild(nb);
  };
  next();
}

// ---------------------------------------------------------------- eggs view
function updateEggBadge() { const n = unopened().length; const e = $('#eggcount'); e.hidden = !n; e.textContent = n; }
function renderEggs() {
  const el = $('#v-eggs'), list = unopened();
  if (!list.length) {
    el.innerHTML = `<div class="row"><h2>Eggs</h2></div><div class="empty"><b>No eggs to hatch</b>Beat the boss to get eggs, or buy one below. You both get every egg, but each of you hatches your own pet from it.</div>${shopHTML()}`;
    $$('[data-buy]', el).forEach(b => b.onclick = () => buyFlow(b.dataset.buy));
    return;
  }
  el.innerHTML = `<div class="row"><h2>Eggs</h2><button class="btn big" id="hatch-all">Hatch ${list.length > 1 ? 'all ' + list.length : 'it'}!</button></div>
    <div class="eggs">${list.map(e => { return `<div class="eggslot"><button class="eggcard" data-egg="${e.id}" style="--tc:${tierColor(eT(e))}">${eggArt(eT(e), 'wob')}<b>${tierName(eT(e))}</b><small>${esc(eggFrom(e))}</small></button>${SYNC.url && CFG.coins ? `<button class="sellegg" data-sell="${e.id}">Sell 🪙 ${fmtC(eggSellValue(e))}</button>` : ''}</div>`; }).join('')}</div>
    ${(ev => ev ? `<p class="note event">🎄 <b>${esc(ev.name)} event until ${evEnd(ev)}:</b> eggs have a ${Math.round(ev.chanceByTier[0] * 100)}% (Common) to ${Math.round(ev.chanceByTier[4] * 100)}% (Legendary) chance of one of ${ROSTER.pets.filter(p => p.event === ev.key).length} limited-edition ${esc(ev.name)} pets, and ones neither of you has yet come up more often. ${Math.round((ev.bossChance || 0) * 100)}% of rival bosses are 🎄 Christmas bosses: same HP and eggs, but every egg is a Christmas egg. Plus 🎁 ${ev.giftCount || 1} Christmas egg${ev.giftCount > 1 ? 's' : ''} each on Christmas Day${ev.sale ? `, and Christmas eggs are ${Math.round((1 - ev.sale) * 100)}% off in the shop` : ''}.</p>` : '')(liveEvent())}
    ${shopHTML()}
    <p class="note">Bigger bosses drop rarer eggs. You also each get a Common pity egg when a boss escapes, and Mythic/Legendary eggs at the end of each ranked season (Diamond and up). Rarer eggs mean better odds for ${[['sinChanceByTier', 'Deadly Sins'], ['kaijuChanceByTier', 'kaiju hybrids'], ['titanChanceByTier', 'Space Titans'], ['gemChanceByTier', 'Gem Fossils'], ['jaegerChanceByTier', 'Disaster Jaegers'], ['prismChanceByTier', 'Prismatic Beasts'], ['alchemyChanceByTier', 'Alchemist Creations'], ['toyChanceByTier', 'Living Toys'], ['patientChanceByTier', 'Patients'], ['candyChanceByTier', 'candy hybrids'], ['fruitChanceByTier', 'fruit hybrids'], ['plushChanceByTier', 'horror plushies'], ['olympianChanceByTier', 'Olympians'], ['artistChanceByTier', 'artist pets']].filter(([k]) => CFG.eggs[k]).map(([k, n]) => `${n} (${+(CFG.eggs[k][0] * 100).toFixed(1)}%–${+(CFG.eggs[k][4] * 100).toFixed(1)}%)`).join(', ')} and variants.</p>`;
  $('#hatch-all').onclick = () => hatchFlow(list);
  $$('[data-buy]', el).forEach(b => b.onclick = () => buyFlow(b.dataset.buy));
  $$('[data-egg]', el).forEach(b => b.onclick = () => hatchFlow([list.find(e => e.id === b.dataset.egg)]));
  $$('[data-sell]', el).forEach(b => b.onclick = () => sellFlow(list.find(e => e.id === b.dataset.sell)));
}
// Sell an unopened egg for sellShare of its shop price. You never see what was inside.
function sellFlow(e) {
  if (!e) return;
  const value = eggSellValue(e), key = eggSellKey(e);
  openModal(`<div style="text-align:center">${eggArt(eT(e), 'wob big')}
    <h3 class="lilita" style="font-size:24px;margin:6px 0">Sell this ${esc(tierName(eT(e)))} egg?</h3>
    <p class="note">You get 🪙 <b>${fmtC(value)}</b> (${Math.round((COIN().sellShare ?? 0.75) * 100)}% of ${e.paid && e.paid < COIN().shop[key] ? 'its sale price' : 'its shop price'}) and never find out what was inside. This can't be undone.</p>
    <p id="smsg" class="tmsg bad" hidden></p>
    <p><button class="btn big" id="sgo">Sell for 🪙 ${fmtC(value)}</button></p></div>`, m => {
    $('#sgo', m).onclick = async ev => {
      ev.target.disabled = true; ev.target.textContent = 'Selling…';
      const msg = $('#smsg', m);
      try {
        if (opened(ME)[e.id]) throw new Error('hatched');
        const r = await fetch(`${SYNC.url}/sells/${syncKey(ME)}/${encodeURIComponent(e.id)}.json`, { method: 'PUT', body: JSON.stringify({ egg: key, coins: value, t: new Date().toISOString() }) });
        if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
        await pullCoins(); refreshCoins();
        closeModal(); updateEggBadge(); renderEggs(); if (!$('#v-pets').hidden) renderPets();
      } catch (err) {
        msg.hidden = false; ev.target.disabled = false; ev.target.textContent = `Sell for 🪙 ${fmtC(value)}`;
        msg.textContent = err.message === 'rules' ? 'Selling isn\'t switched on in the database yet (it needs the new database rules), or this egg was already hatched or sold.'
          : err.message === 'hatched' ? 'This egg was already hatched.' : 'Couldn\'t reach the database. Check your connection and try again.';
      }
    };
  });
}

// ---------------------------------------------------------------- pets view
const PV = { owner: null, filter: 'all', sort: LS.get('psort', 'new') };
// Pet list order. "Newest" is when the pet became yours (hatched, traded in or fused), not when its egg dropped.
const SORTS = { new: 'Newest', coins: '🪙 Coins/day', rare: 'Rarest', name: 'A–Z' };
const gotAt = (x, tag) => { let t = ''; for (const [ht, who] of HIST[x.uid] || []) if (who === tag && ht > t) t = ht; return t || String(x.egg.t || ''); };
function sortPets(list, tag) {
  const pets = list.filter(x => !x.mystery), eggs = list.filter(x => x.mystery);
  const rate = x => CFG.coins ? petRate(x.egg.pet) : 0, name = x => petName(x.egg.pet);
  const by = {
    new: (a, b) => gotAt(b, tag).localeCompare(gotAt(a, tag)),
    coins: (a, b) => rate(b) - rate(a),
    rare: (a, b) => (b.egg.tier - a.egg.tier) || (rate(b) - rate(a)),
    name: (a, b) => name(a).localeCompare(name(b)) || (rate(b) - rate(a)),
  }[PV.sort] || (() => 0);
  return [...pets.sort((a, b) => by(a, b) || gotAt(b, tag).localeCompare(gotAt(a, tag))), ...eggs];
}
function petsOf(tag) {   // pets this player owns now (hatched or traded in); for the partner also their unhatched eggs
  const { own } = ownership(), o = opened(tag);
  const list = Object.keys(own).filter(u => own[u] === tag).map(u => ({ uid: u, ...eggByUid(u) })).filter(x => x.egg)
    .map(x => ({ egg: x.egg, uid: x.uid, hatchedBy: x.tag }));
  if (tag !== ME) list.push(...(STATE.eggs[tag] || []).filter(e => !o[e.id] && !soldEgg(tag, e.id)).map(e => ({ egg: e, mystery: true })));
  return list.sort((a, b) => String(b.egg.t).localeCompare(String(a.egg.t)) || b.egg.id.localeCompare(a.egg.id, undefined, { numeric: true }));
}
const petCard = ({ egg, uid, hatchedBy }, owner, extra = '') => `<button class="pcard ${EQ_NOW.has(uid) ? 'equipped ' : ''}${egg.pet.kind}${isUltra(egg.pet) ? ' ultra' : ''} ${egg.pet.finish ? 'f-' + egg.pet.finish : ''} ${egg.pet.size || ''}${extra}" data-pet="${uid}" style="--tc:${tierColor(egg.tier)}">${petStage(egg.pet, { tier: egg.tier, size: 'sm' })}<b>${esc(petName(egg.pet))}</b><div class="tags">${tagHTML(egg.pet)}${egg.fused ? '<span class="tag fused">🧬 Fused</span>' : ''}${hatchedBy !== owner ? '<span class="tag traded">🔁 Traded</span>' : ''}</div></button>`;
let EQ_NOW = new Set(), PETS_IO = null;
function renderPets() {
  const el = $('#v-pets');
  PV.owner = PV.owner || ME;
  EQ_NOW = new Set(SYNC.url && CFG.coins ? equippedNow(PV.owner) : []);
  const all = petsOf(PV.owner), pets = all.filter(x => !x.mystery).map(x => x.egg.pet);
  const found = new Set(pets.map(p => p.id));
  const count = (kind, only = () => true) => ROSTER.pets.filter(p => p.kind === kind && only(p)).length, has = p => found.has(p.id);
  const nb = count('brawler'), na = count('artist'), nk = count('kaiju'), fb = count('brawler', has), fa = count('artist', has), fk = count('kaiju', has);
  const nc = count('candy'), fc = count('candy', has), nfr = count('fruit'), ffr = count('fruit', has), npl = count('plush'), fpl = count('plush', has), nol = count('olympian'), fol = count('olympian', has), nti = count('titan'), fti = count('titan', has), ngm = count('gem'), fgm = count('gem', has), nja = count('jaeger'), fja = count('jaeger', has), nty = count('toy'), fty = count('toy', has), npa = count('patient'), fpa = count('patient', has), nal = count('alchemy'), fal = count('alchemy', has), npr = count('prism'), fpr = count('prism', has), nsn = count('sin'), fsn = count('sin', has);
  const variants = pets.filter(p => p.finish || p.size).length;
  const ne = count('event'), fe = count('event', has);
  const together = new Set(CFG.players.flatMap(p => petsOf(p.tag).filter(x => !x.mystery).map(x => x.egg.pet.id)));
  const evName = k => CFG.eggs.events?.[k]?.name || k;
  const fgs = PV.owner === ME && SYNC.url ? fuseGroups() : [];
  const filters = { all: 'All', ...(PV.owner === ME && SYNC.url ? { fuse: `🧬 Fuse${fgs.length ? ` (${fgs.length})` : ''}` } : {}), event: '🎄 Christmas', sin: '😈 Sins', kaiju: '🦖 Kaiju', titan: '🪐 Titans', gem: '💎 Gems', jaeger: '🌪️ Jaegers', prism: '💠 Prismatic', alchemy: '⚗️ Alchemy', toy: '🪀 Toys', patient: '🩹 Patients', candy: '🍬 Candy', fruit: '🍓 Fruit', plush: '🧸 Plush', olympian: '🏛️ Olympian', artist: '★ Artists', brawler: 'Brawlers', variant: 'Variants', index: '📖 Index' };
  const seg = CFG.players.map(p => `<button data-owner="${p.tag}" class="${PV.owner === p.tag ? 'on' : ''}">${p.tag === ME ? 'Mine' : esc(p.name) + "'s"}</button>`).join('');
  let body;
  if (PV.filter === 'fuse' && PV.owner !== ME) PV.filter = 'all';
  if (PV.filter === 'fuse') {
    body = `<p class="note">Fuse 2 of the same pet with the same size: normal → <b>Huge</b>, Huge → <b>Titanic</b>, Tiny → <b>Mini</b>. The better finish stays (or the one finish if only one has it). Pets in an open trade offer can't be fused.</p>` +
      (fgs.length ? `<div class="grid">${fgs.map((l, i) => { const p = l[0].egg.pet;
        return `<button class="pcard fusecard ${p.kind} ${p.finish ? 'f-' + p.finish : ''} ${p.size || ''}" data-fuse="${i}" style="--tc:${tierColor(l[0].egg.tier)}">${petStage(p, { tier: l[0].egg.tier, size: 'sm' })}<em class="fx2">×${l.length}</em><b>${esc(petName(p))}</b><div class="tags">${tagHTML(p)}</div><span class="fuseto">🧬 → ${fuseTo(p)}</span></button>`; }).join('')}</div>`
        : `<div class="empty"><b>Nothing to fuse yet</b>Get 2 of the same pet with the same size.</div>`);
  } else if (PV.filter === 'index') {
    const card = r => `<div class="ix ${found.has(r.id) ? 'yes' : 'no'}">${petStage({ id: r.id, kind: r.kind }, { size: 'sm' })}<span>${found.has(r.id) ? esc(r.name) : '???'}</span></div>`;
    body = `<h4 class="sec">Brawler pets ${fb}/${nb}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'brawler').map(card).join('')}</div>
      <h4 class="sec">Artist pets ${fa}/${na}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'artist').map(card).join('')}</div>
      <h4 class="sec">Candy hybrids ${fc}/${nc}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'candy').map(card).join('')}</div>
      <h4 class="sec">Fruit hybrids ${ffr}/${nfr}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'fruit').map(card).join('')}</div>
      <h4 class="sec">Horror plushies ${fpl}/${npl}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'plush').map(card).join('')}</div>
      <h4 class="sec">Olympians ${fol}/${nol}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'olympian').map(card).join('')}</div>
      <h4 class="sec">🪐 Space Titans ${fti}/${nti}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'titan').map(card).join('')}</div>
      <h4 class="sec">💎 Gem Fossils ${fgm}/${ngm}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'gem').map(card).join('')}</div>
      <h4 class="sec">🌪️ Disaster Jaegers ${fja}/${nja}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'jaeger').map(card).join('')}</div>
      <h4 class="sec">💠 Prismatic Beasts ${fpr}/${npr}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'prism').map(card).join('')}</div>
      <h4 class="sec">⚗️ Alchemist Creations ${fal}/${nal}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'alchemy').map(card).join('')}</div>
      <h4 class="sec">🪀 Living Toys ${fty}/${nty}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'toy').map(card).join('')}</div>
      <h4 class="sec">🩹 Patients ${fpa}/${npa}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'patient').map(card).join('')}</div>
      <h4 class="sec">Kaiju hybrids ${fk}/${nk}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'kaiju').map(card).join('')}</div>
      <h4 class="sec">😈 Seven Deadly Sins ${fsn}/${nsn}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'sin').map(card).join('')}</div>
      ${[...new Set(ROSTER.pets.filter(p => p.kind === 'event').map(p => p.event))].map(k => { const l = ROSTER.pets.filter(p => p.event === k), ev = CFG.eggs.events?.[k];
        return `<h4 class="sec">🎄 ${esc(evName(k))} pets ${l.filter(has).length}/${l.length} <small>· together ${l.filter(p => together.has(p.id)).length}/${l.length}${ev ? (new Date().toISOString() < ev.to ? ` · until ${evEnd(ev)}` : ' · event over') : ''}</small></h4><div class="index">${l.map(card).join('')}</div>`; }).join('')}`;
  } else {
    let list = all;
    if (PV.filter === 'artist') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'artist');
    if (PV.filter === 'candy') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'candy');
    if (PV.filter === 'fruit') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'fruit');
    if (PV.filter === 'plush') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'plush');
    if (PV.filter === 'olympian') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'olympian');
    if (PV.filter === 'sin') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'sin');
    if (PV.filter === 'titan' || PV.filter === 'gem' || PV.filter === 'jaeger' || PV.filter === 'toy' || PV.filter === 'patient' || PV.filter === 'alchemy' || PV.filter === 'prism') list = all.filter(x => !x.mystery && x.egg.pet.kind === PV.filter);
    if (PV.filter === 'kaiju') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'kaiju');
    if (PV.filter === 'event') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'event');
    if (PV.filter === 'brawler') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'brawler');
    if (PV.filter === 'variant') list = all.filter(x => !x.mystery && (x.egg.pet.finish || x.egg.pet.size));
    list = sortPets(list, PV.owner);
    body = list.length ? `<div class="grid">${list.map(x => x.mystery
      ? `<div class="pcard mystery" style="--tc:${tierColor(eT(x.egg))}">${eggArt(eT(x.egg), 'wob')}<b>Not hatched yet</b><small>${tierName(eT(x.egg))} egg</small></div>`
      : petCard(x, PV.owner)).join('')}</div>`
      : `<div class="empty"><b>${PV.owner === ME ? 'No pets yet' : 'Nothing here yet'}</b>${PV.owner === ME && unopened().length ? `You have ${unopened().length} egg${unopened().length > 1 ? 's' : ''} waiting. <p><button class="btn big" data-go="eggs">Go hatch</button></p>` : 'Beat bosses to get eggs.'}</div>`;
  }
  const nIn = incoming().length;
  el.innerHTML = `<div class="row"><h2>Pets</h2>${SYNC.url ? `<button class="btn tradebtn" id="opentrades">🔁 Trades${nIn ? `<em>${nIn}</em>` : ''}</button>` : ''}<div class="seg">${seg}</div></div>
    <div class="progress"><div><b>${pets.length}</b><small>pets</small></div><div><b>${fb}/${nb}</b><small>brawler pets</small></div><div><b>${fa}/${na}</b><small>artist pets</small></div><div><b>${fc}/${nc}</b><small>candy</small></div><div><b>${ffr}/${nfr}</b><small>fruit</small></div><div><b>${fpl}/${npl}</b><small>plush</small></div><div><b>${fol}/${nol}</b><small>olympian</small></div><div><b>${fk}/${nk}</b><small>kaiju</small></div><div><b>${fti}/${nti}</b><small>titans</small></div><div><b>${fgm}/${ngm}</b><small>gems</small></div><div><b>${fja}/${nja}</b><small>jaegers</small></div><div><b>${fpr}/${npr}</b><small>prismatic</small></div><div><b>${fal}/${nal}</b><small>alchemy</small></div><div><b>${fty}/${nty}</b><small>toys</small></div><div><b>${fpa}/${npa}</b><small>patients</small></div><div><b>${fsn}/${nsn}</b><small>sins</small></div><div class="evbox"><b>${fe}/${ne}</b><small>🎄 Christmas</small></div><div><b>${variants}</b><small>variants</small></div></div>
    ${SYNC.url && CFG.coins && PV.filter !== 'index' && PV.filter !== 'fuse' ? equipPanel(PV.owner) : ''}
    <div class="chips">${Object.entries(filters).map(([k, v]) => `<button data-f="${k}" class="${PV.filter === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${PV.filter !== 'index' && PV.filter !== 'fuse' ? `<div class="sortby">Sort <select id="psort">${Object.entries(SORTS).filter(([k]) => k !== 'coins' || CFG.coins).map(([k, v]) => `<option value="${k}"${PV.sort === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div>` : ''}
    ${body}
    ${PV.owner !== ME ? `<p class="note">${!SYNC.url ? 'Hatch sharing isn\'t set up yet, so their eggs stay hidden.' : SYNC.ok ? 'Eggs they haven\'t hatched yet show as eggs.' : 'Couldn\'t reach hatch sharing right now, so some of their pets may still show as eggs.'}</p>` : ''}`;
  $$('[data-owner]', el).forEach(b => b.onclick = () => { PV.owner = b.dataset.owner; renderPets(); if (PV.owner !== ME) syncNow(); });
  $$('[data-f]', el).forEach(b => b.onclick = () => { PV.filter = b.dataset.f; renderPets(); });
  $('#psort', el)?.addEventListener('change', e => { PV.sort = e.target.value; LS.set('psort', PV.sort); renderPets(); });
  $$('[data-pet]', el).forEach(b => b.onclick = () => { const x = eggByUid(b.dataset.pet); if (x) viewPet(x.egg, PV.owner, x.tag); });
  $$('[data-fuse]', el).forEach(b => b.onclick = () => fuseFlow(fusePair(fgs[+b.dataset.fuse])));
  PETS_IO?.disconnect(); PETS_IO = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '250px 0px' });
  $$('.pcard', el).forEach(c => { c.classList.add('off'); PETS_IO.observe(c); });
  $('#opentrades', el)?.addEventListener('click', () => tradesView());
  $('#eqbest', el)?.addEventListener('click', async e => { e.target.disabled = true; try { await saveEquip(bestThree()); renderPets(); } catch (err) { e.target.disabled = false; equipErr(err); } });
}

// ---------------------------------------------------------------- coins, equipped pets, egg shop
// Paw coins (config "coins"). Each player equips up to 3 pets; they earn coins every second. Like trades and fusions,
// nothing about balances is stored: equips and purchases are saved, and both phones work the balance out from them.
//   /equip/<tag key>/<id> = { pets: "uid,uid,uid", t }   (the newest one is what's equipped)
//   /buys/<tag key>/<id>  = { egg, tier, cost, t, pets: { <tag key>: pet, ... } }   (one egg for each of you, bought by one)
//   /siege/<tag key>/<id> = { map, mode, fee, t, duo, end: { won, waves, coins, t, eggs: { <egg id>: { egg, tier, pet } } } }
//     Pet Siege runs (siege.js): the entry fee is paid when the game starts, the reward when it ends. Eggs are only yours.
//   /sells/<tag key>/<egg id> = { egg, coins, t }   an unopened egg sold for coins (CFG.coins.sellShare of its shop price).
//     The rules stop an egg from being both sold and hatched.
//   /safari/<tag key>/<id> = Pet Safari events (safari/rules.js): kept catches are pets, won battles pay coins.
//   /valley/<tag key>/<id> = Pet Valley events (valley/sim.js). Once your town is founded your equips stop earning;
//     coins you collect from its Coin Bank are added and what you spend building is taken off.
let EQUIPS = LS.get('equips', {}), BUYS = LS.get('buys', {}), SIEGE = LS.get('siege', {}), SELLS = LS.get('sells', {}), VALLEY = LS.get('valley', {}), SAFARI = LS.get('safari', {}), HIST = {};
const soldEgg = (tag, id) => !!SELLS[syncKey(tag)]?.[id];
// What an unopened egg sells for: sellShare (75%) of the shop price of that kind of egg (special eggs by their kind, the rest by tier).
const TIER_KEYS = ['common', 'rare', 'epic', 'mythic', 'legendary'];
function eggSellKey(e) { return e.shop || (e.event === 'christmas' ? 'christmas' : TIER_KEYS[e.tier] || 'common'); }
// An egg bought on sale sells for that share of what was paid, so a sale never makes coins.
const eggSellValue = e => Math.round(Math.min(COIN().shop[eggSellKey(e)] || 0, e.paid || Infinity) * (COIN().sellShare ?? 0.75));
const COIN = () => CFG.coins;
const SHOP_TIER = { common: 0, rare: 1, epic: 2, mythic: 3, legendary: 4 };
const SPECIAL_EGGS = { christmas: { name: 'Christmas', look: 'xmas' }, artist: { name: 'Artist', look: 'artist' }, candy: { name: 'Candy', look: 'candy' }, fruit: { name: 'Fruit', look: 'fruit' }, plush: { name: 'Plush', look: 'plush' }, olympian: { name: 'Olympian', look: 'olympian' }, titan: { name: 'Titan', look: 'titan' }, gem: { name: 'Gem', look: 'gem' }, jaeger: { name: 'Jaeger', look: 'jaeger' }, toy: { name: 'Toy', look: 'toy' }, patient: { name: 'Patient', look: 'patient' }, alchemy: { name: 'Alchemy', look: 'alchemy' }, prism: { name: 'Prism', look: 'prism' }, kaiju: { name: 'Kaiju', look: 'kaiju' }, sin: { name: 'Sin', look: 'sin' } };
const petMult = p => { const c = COIN(), f = c.finishMult[p.finish] || 0, s = c.sizeMult[p.size] || 0; return f || s ? f + s : 1; };
// Coins/day of a kind at time t: perDay, then each perDayFrom change from its time on (so past earnings never change)
const perDayAt = (kind, t) => { let r = COIN().perDay[kind] || 0; for (const [from, x] of COIN().perDayFrom || []) if (t >= from && x[kind] != null) r = x[kind]; return r; };
const rateTurns = () => (COIN().perDayFrom || []).map(x => x[0]);
const petRate = (p, t = Date.now()) => Math.round(perDayAt(isUltra(p) ? 'ultra' : p.kind, t) * petMult(p) * 100) / 100;
const fmtC = n => Math.floor(n).toLocaleString();
const ownerAt = (uid, t) => { let o = null; for (const [ht, who] of HIST[uid] || []) { if (ht <= t) o = who; else break; } return o; };
async function pullCoins() {
  if (!SYNC.url) return false;
  try {
    const [e, b] = await Promise.all(['equip', 'buys'].map(async k => { const r = await fetch(`${SYNC.url}/${k}.json`, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()) || {}; }));
    // Pet Siege runs: read on their own, so coins still work before the database has the siege rules
    const sg = await fetch(`${SYNC.url}/siege.json`, { cache: 'no-store' }).then(r => r.ok ? r.json() : SIEGE, () => SIEGE) || {};
    const sl = await fetch(`${SYNC.url}/sells.json`, { cache: 'no-store' }).then(r => r.ok ? r.json() : SELLS, () => SELLS) || {};
    const vl = await fetch(`${SYNC.url}/valley.json`, { cache: 'no-store' }).then(r => r.ok ? r.json() : VALLEY, () => VALLEY) || {};
    const sf = await fetch(`${SYNC.url}/safari.json`, { cache: 'no-store' }).then(r => r.ok ? r.json() : SAFARI, () => SAFARI) || {};
    const changed = JSON.stringify([e, b, sg, sl, vl, sf]) !== JSON.stringify([EQUIPS, BUYS, SIEGE, SELLS, VALLEY, SAFARI]);
    EQUIPS = e; BUYS = b; SIEGE = sg; SELLS = sl; VALLEY = vl; SAFARI = sf; LS.set('safari', sf); LS.set('equips', e); LS.set('buys', b); LS.set('siege', sg); LS.set('sells', sl); LS.set('valley', vl); SYNC.coinOk = true; VCACHE.clear();
    if (ME) { const k = syncKey(ME); LEDGER.prune(k, vl[k] || {}); casinoFlush(); }
    applyBuys();
    return changed;
  } catch (err) { SYNC.coinOk = false; console.warn('Coins unavailable:', err); applyBuys(); return false; }
}
// A bought egg is an egg for each of you (same id), like boss eggs.
function applyBuys() {
  for (const [key, list] of Object.entries(BUYS || {})) for (const [id, b] of Object.entries(list || {})) {
    for (const p of CFG.players) {
      const pet = b.pets?.[syncKey(p.tag)], lst = (STATE.eggs[p.tag] ||= []);
      if (!pet || lst.some(e => e.id === id)) continue;
      lst.push({ id, boss: null, tier: +b.tier || 0, t: b.t, src: 'shop', shop: b.egg, buyer: key, paid: +b.cost || 0, pet: { kind: pet.kind, id: pet.id, finish: pet.finish || null, size: pet.size || null },
        ...(b.egg === 'christmas' ? { event: 'christmas' } : {}) });
    }
  }
  // Pet Siege reward eggs: only for the player who won them
  for (const [key, runs] of Object.entries(SIEGE || {})) {
    const tag = tagOfKey(key); if (!tag) continue;
    const lst = (STATE.eggs[tag] ||= []);
    for (const r of Object.values(runs || {})) for (const [id, x] of Object.entries(r?.end?.eggs || {})) {
      if (!x?.pet || lst.some(e => e.id === id)) continue;
      lst.push({ id, boss: null, tier: +x.tier || 0, t: r.end.t, src: 'siege', ...(SPECIAL_EGGS[x.egg] ? { shop: x.egg } : {}),
        pet: { kind: x.pet.kind, id: x.pet.id, finish: x.pet.finish || null, size: x.pet.size || null } });
    }
  }
  applySafari();
}
// Pet Safari catches you kept: already hatched pets, yours from the moment you kept them.
const safariOf = (tag, until) => CFG.safari ? SR.replay(CFG.safari, SAFARI[syncKey(tag)], until) : null;
function applySafari() {
  for (const p of CFG.players) for (const k of safariOf(p.tag)?.kept || []) {
    if (!ROSTER.by[k.pet.id]) continue;
    const lst = (STATE.eggs[p.tag] ||= []);
    if (!lst.some(e => e.id === k.id)) lst.push({ id: k.id, boss: null, tier: k.tier, t: k.t, src: 'safari', pet: k.pet });
    markOpened(p.tag, k.id, k.t);
  }
}
const safariNet = (tag, now) => safariOf(tag, Date.parse(now))?.coins || 0;
// Pet Siege: entry fees paid minus coins won
const siegeNet = tag => Object.values(SIEGE[syncKey(tag)] || {}).reduce((n, r) => n - (+r?.fee || 0) + (+r?.end?.coins || 0), 0);
function equipsOf(tag) {
  return Object.entries(EQUIPS[syncKey(tag)] || {}).map(([id, e]) => ({ id, t: String(e.t), pets: String(e.pets || '').split(',').filter(Boolean).slice(0, COIN().slots) }))
    .sort((a, b) => a.t.localeCompare(b.t) || a.id.localeCompare(b.id));
}
function equippedNow(tag) {   // pets that left (traded, fused) drop out on their own
  const l = equipsOf(tag), { own } = ownership();
  return (l.length ? l[l.length - 1].pets : []).filter(u => own[u] === tag && eggByUid(u));
}
const rateOf = tag => valleyFounded(tag) ? 0 : equippedNow(tag).reduce((n, u) => n + petRate(eggByUid(u).egg.pet), 0);
// ---- Pet Valley: the town replayed from its events (valley/sim.js), cached until the events change
const VCACHE = new Map();
const valleyEvents = tag => VALLEY[syncKey(tag)] || {};
function valleyCtx(tag) {
  return { key: syncKey(tag), rate: petRate, rateTurns: rateTurns(), petAt: (u, t) => { if (ownerAt(u, new Date(t).toISOString()) !== tag) return null; const x = eggByUid(u); return x ? x.egg.pet : null; },
    // how many different pets (by roster id) you owned at time t (the Collection Museum's milestones)
    species: t => { ownership(); const iso = new Date(t).toISOString(), ids = new Set(); for (const u of Object.keys(HIST)) if (ownerAt(u, iso) === tag) { const x = eggByUid(u); if (x) ids.add(x.egg.pet.id); } return ids.size; } };
}
function valleyFounded(tag) {   // ms the town was founded (equips stop earning then), or null
  if (!CFG.valley) return null;
  const k = 'f' + tag, raw = JSON.stringify(valleyEvents(tag));
  const c = VCACHE.get(k); if (c && c.raw === raw) return c.v;
  const v = VS.foundedAt(valleyEvents(tag)); VCACHE.set(k, { raw, v }); return v;
}
// ---- the Casino: rounds played on this phone that aren't saved yet still count in your balance
const casinoFlush = () => SYNC.url && ME && LEDGER.waiting(syncKey(ME), valleyEvents(ME)).length ? LEDGER.flush(syncKey(ME), SYNC.url, (id, ev) => setValley(ME, id, ev)) : Promise.resolve();
function setValley(tag, id, ev) { const k = syncKey(tag); VALLEY = { ...VALLEY, [k]: { ...(VALLEY[k] || {}), [id]: ev } }; LS.set('valley', VALLEY); VCACHE.clear(); refreshCoins(); }
function casinoStats(tag) {   // every game's totals for a player, unsaved rounds included
  const out = structuredClone(valleyTown(tag)?.casino || {});
  if (tag === ME) for (const e of LEDGER.waiting(syncKey(tag), valleyEvents(tag))) VS.casinoAdd(out, e);
  return out;
}
function casinoDays(tag) {   // the same, day by day (your own clock): { '2026-12-26': { in, out, n } }
  const out = {}, put = (e, at) => { if (!Number.isFinite(+at)) return; const k = dayOf(at), d = (out[k] ||= { in: 0, out: 0, n: 0 }); d.in += e.in; d.out += e.out; d.n += e.n; };
  const saved = valleyEvents(tag) || {};
  for (const [id, e] of Object.entries(saved)) if (e.a === 'casino' && [e.in, e.out, e.n].every(x => Number.isInteger(x) && x >= 0)) put(e, new Date(+id.slice(1, -2)));
  if (tag === ME) for (const e of LEDGER.waiting(syncKey(tag), saved)) put(e, new Date(e.t || Date.now()));
  return out;
}
const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function valleyTown(tag, now = Date.now()) {   // replayed town; the coin totals only change with new events
  if (!CFG.valley || !valleyFounded(tag)) return null;
  ownership();
  return VS.replay(CFG.valley, valleyCtx(tag), valleyEvents(tag), now);
}
function valleyNet(tag, now) {
  if (!CFG.valley || !valleyFounded(tag)) return 0;
  const k = 'n' + tag, raw = JSON.stringify(valleyEvents(tag)) + JSON.stringify(HIST);
  const c = VCACHE.get(k); if (c && c.raw === raw && c.upto >= now) return c.v;
  const evs = VS.sortEvents(valleyEvents(tag)), upto = Math.max(Date.now(), ...evs.map(e => e.ms));
  const v = VS.netCoins(VS.replay(CFG.valley, valleyCtx(tag), evs, Math.min(now, upto)));
  if (now >= upto) VCACHE.set(k, { raw, v, upto }); return v;
}
// coins/day the Coin Bank makes when it's collected in time (for "you can afford it in ~N hours")
function valleyRate(tag) {
  const town = valleyTown(tag); if (!town) return 0;
  return VS.ofType(town, 'bank').reduce((n, b) => n + VS.storage(CFG.valley, valleyCtx(tag), town, b).rate, 0);
}
// Balance: start + what equipped pets earned (only while you owned them) - what you spent.
function coinsOf(tag, now = new Date().toISOString()) {
  ownership();
  const eq = equipsOf(tag);
  let earned = 0;
  const fv = valleyFounded(tag), stop = fv && new Date(fv).toISOString() < now ? new Date(fv).toISOString() : now;   // equips stop when the town starts
  eq.forEach((e, i) => {
    const a = e.t, b = i + 1 < eq.length ? (eq[i + 1].t < stop ? eq[i + 1].t : stop) : stop;
    if (a >= b) return;
    const cuts = [...new Set([a, b, ...rateTurns().map(t => new Date(t).toISOString()).filter(t => t > a && t < b), ...e.pets.flatMap(u => (HIST[u] || []).map(h => h[0]).filter(t => t > a && t < b))])].sort();
    for (let k = 0; k + 1 < cuts.length; k++) {
      const rate = e.pets.filter(u => ownerAt(u, cuts[k]) === tag).reduce((n, u) => { const x = eggByUid(u); return n + (x ? petRate(x.egg.pet, Date.parse(cuts[k])) : 0); }, 0);
      earned += rate * (Date.parse(cuts[k + 1]) - Date.parse(cuts[k])) / 864e5;
    }
  });
  const spent = Object.values(BUYS[syncKey(tag)] || {}).reduce((n, b) => n + (+b.cost || 0), 0);
  // hand-given coins (config coins.grants: { "#TAG": [{ coins, t, why }] }), e.g. a reward that went missing
  const granted = (COIN().grants?.[tag] || []).filter(g => g.t <= now).reduce((n, g) => n + (+g.coins || 0), 0);
  const o = opened(tag), sold = Object.entries(SELLS[syncKey(tag)] || {}).reduce((n, [id, s]) => n + (o[id] ? 0 : +s?.coins || 0), 0);
  return COIN().start + earned - spent + siegeNet(tag) + granted + sold + valleyNet(tag, Date.parse(now)) + safariNet(tag, now)
    + (tag === ME && Date.parse(now) > Date.now() - 6e4 ? LEDGER.net(syncKey(tag), valleyEvents(tag)) : 0);
}
// live counter in the header (and anywhere with [data-coins])
let COIN_BASE = { at: 0, bal: 0, rate: 0 };
function refreshCoins() {
  if (!ME || !CFG.coins) return;
  COIN_BASE = { at: Date.now(), bal: coinsOf(ME), rate: rateOf(ME) };
  tickCoins();
}
const coinsNow = () => COIN_BASE.bal + COIN_BASE.rate * (Date.now() - COIN_BASE.at) / 864e5;
function tickCoins() {
  const pill = $('#coins'); if (pill && SYNC.url) { pill.hidden = false; $('b', pill).textContent = fmtC(coinsNow()); }
  $$('[data-coins]').forEach(e => e.textContent = fmtC(coinsNow()));
}
setInterval(tickCoins, 1000);
async function saveEquip(list) {
  const id = `b${Date.now()}-4`;
  const r = await fetch(`${SYNC.url}/equip/${syncKey(ME)}/${id}.json`, { method: 'PUT', body: JSON.stringify({ pets: list.join(','), t: new Date().toISOString() }) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  await pullCoins(); refreshCoins();
}
const equipErr = err => alert(err.message === 'rules' ? 'Coins aren\'t switched on in the database yet (it needs the new database rules).' : 'Couldn\'t reach the database. Check your connection and try again.');
// equip one pet: fills a free slot, or swaps out the lowest earner
function equipPlan(uid) {
  const cur = equippedNow(ME);
  if (cur.includes(uid)) return { list: cur.filter(u => u !== uid), off: true };
  if (cur.length < COIN().slots) return { list: [...cur, uid] };
  const low = [...cur].sort((a, b) => petRate(eggByUid(a).egg.pet) - petRate(eggByUid(b).egg.pet))[0];
  return { list: cur.map(u => u === low ? uid : u), swap: low };
}
function bestThree() {
  return petsOf(ME).filter(x => !x.mystery).sort((a, b) => petRate(b.egg.pet) - petRate(a.egg.pet)).slice(0, COIN().slots).map(x => x.uid);
}
function equipPanel(tag) {
  if (valleyFounded(tag)) {
    const mine = tag === ME, town = valleyTown(tag), n = town ? Object.keys(town.jobs).length : 0;
    return `<div class="equip"><div class="eqhead"><b>🏡 Pet Valley</b><span>${mine ? `<b data-coins>${fmtC(coinsNow())}</b> ${esc(COIN().name)}` : ''}</span>
      <a class="btn" href="valley.html${mine ? '' : `?visit=${encodeURIComponent(tag.replace(/^#/, ''))}`}">${mine ? 'Open your valley' : 'Visit their valley'}</a></div>
      <p class="note" style="margin:6px 0 0">${mine ? 'Your' : `${esc(player(tag)?.name)}'s`} pets work jobs in Pet Valley now (${n} in town, about 🪙 ${fmtC(valleyRate(tag))}/day from the Coin Bank when it's collected in time).</p></div>`;
  }
  const eq = equippedNow(tag), mine = tag === ME, n = COIN().slots, rate = eq.reduce((s, u) => s + petRate(eggByUid(u).egg.pet), 0);
  const best = mine ? bestThree() : [], better = mine && best.reduce((s, u) => s + petRate(eggByUid(u).egg.pet), 0) > rate + .001;
  return `<div class="equip"><div class="eqhead"><b>⚡ Equipped</b><span>🪙 ${fmtC(rate)}/day${mine ? ` · <b data-coins>${fmtC(coinsNow())}</b> ${esc(COIN().name)}` : ''}</span>
    ${better ? '<button class="btn" id="eqbest">Equip best 3</button>' : ''}</div>
    <div class="eqslots">${[...Array(n)].map((_, i) => { const u = eq[i], x = u && eggByUid(u);
      return x ? `<button class="eqslot" data-pet="${u}">${petStage(x.egg.pet, { tier: x.egg.tier, size: 'sm' })}<span>${esc(petName(x.egg.pet))}</span><em>+${fmtC(petRate(x.egg.pet))}/day</em></button>`
        : `<div class="eqslot empty"><i>+</i><span>${mine ? 'Open a pet and tap Equip' : 'Empty'}</span></div>`; }).join('')}</div></div>`;
}
// ---- the shop
const KIND_ROLL = ['kaiju', 'candy', 'fruit', 'plush', 'olympian', 'titan', 'gem', 'jaeger', 'toy', 'patient', 'alchemy', 'prism', 'artist', 'sin'];
// Pets this player has unlocked: every egg dealt to them (hatched or not: boss, bonus, shop, Siege) and pets they own now (trades)
function unlockedPets(tag) {
  const got = new Set((STATE.eggs[tag] || []).map(e => e.pet?.id));
  try { const { own } = ownership(); for (const [u, t] of Object.entries(own)) if (t === tag) { const x = eggByUidRaw(u); if (x) got.add(x.egg.pet.id); } } catch (err) { /* trades not loaded: eggs alone */ }
  return got;
}
function rollPet(tier, { kind = null, event = null, vt = tier, tag = ME } = {}) {
  const e = CFG.eggs, R = Math.random, boost = e.boostByTier[vt];
  const hasArt = p => !Object.keys(ARTV).length || !!ARTV[`art/pets/${p.id}.png`];
  let k = kind;
  if (!k) {
    // kinds in roll order (KIND_ROLL), each taking its chance out of [0, 1); then the live event; the rest are brawler pets
    const r = R(), ev = liveEvent();
    let acc = 0; k = 'brawler';
    for (const kk of KIND_ROLL) { acc += e[kk + 'ChanceByTier']?.[tier] || 0; if (r < acc) { k = kk; break; } }
    if (k === 'brawler' && ev && r < acc + ev.chanceByTier[tier]) k = 'event';
    if (k === 'event') event = ev.key;
  }
  let pet;
  if (k === 'event') {   // event pets neither of you has yet are missingWeight times as likely
    const pool = ROSTER.pets.filter(p => p.kind === 'event' && p.event === event), got = new Set(Object.values(STATE.eggs).flat().map(x => x.pet.id));
    const w = pool.map(p => got.has(p.id) ? 1 : (e.events[event].missingWeight || 1)); let x = R() * w.reduce((a, b) => a + b, 0);
    pet = pool.find((p, i) => (x -= w[i]) < 0) || pool[pool.length - 1];
  } else {
    let pool = ROSTER.pets.filter(p => p.kind === k && hasArt(p));
    if (!pool.length) { k = 'brawler'; pool = ROSTER.pets.filter(p => p.kind === 'brawler' && hasArt(p)); }
    // pets this player hasn't unlocked yet are newPetWeight times as likely (their own collection only)
    const got = unlockedPets(tag), nw = e.newPetWeight || 1, w = pool.map(p => got.has(p.id) ? 1 : nw);
    let x = R() * w.reduce((a, b) => a + b, 0);
    pet = pool.find((p, i) => (x -= w[i]) < 0) || pool[pool.length - 1];
  }
  const pick = t => { const r = R(); let acc = 0; for (const [n, p] of Object.entries(t)) { acc += p * boost; if (r < acc) return n; } return null; };
  return { kind: k, id: pet.id, finish: pick(e.finishes), size: pick(e.sizes) };
}
// odds shown before buying: pet category, then the chance of any finish / any size (same maths as rollPet)
function eggOdds(tier, { kind = null, event = null, vt = tier } = {}) {
  const e = CFG.eggs, boost = e.boostByTier[vt], ev = liveEvent();
  const hasArt = p => !Object.keys(ARTV).length || !!ARTV[`art/pets/${p.id}.png`];
  const pool = k => ROSTER.pets.filter(p => p.kind === k && hasArt(p));
  let cat = {};
  if (kind === 'event') cat = { [`🎄 ${e.events[event]?.name || 'Event'}`]: 1 };
  else if (kind) cat = { [kind]: 1 };
  else {
    const xp = ev ? ev.chanceByTier[tier] : 0, ch = Object.fromEntries(KIND_ROLL.map(kk => [kk, pool(kk).length ? e[kk + 'ChanceByTier']?.[tier] || 0 : 0]));
    cat = { sin: ch.sin, kaiju: ch.kaiju, prism: ch.prism, jaeger: ch.jaeger, titan: ch.titan, gem: ch.gem, alchemy: ch.alchemy, candy: ch.candy, fruit: ch.fruit, plush: ch.plush, olympian: ch.olympian, toy: ch.toy, patient: ch.patient, artist: ch.artist, ...(ev ? { [`🎄 ${ev.name}`]: xp } : {}), brawler: 1 - Object.values(ch).reduce((a2, b2) => a2 + b2, 0) - xp };
  }
  const NAME = { brawler: 'Brawler pet', artist: '★ Artist pet', candy: '🍬 Candy hybrid', fruit: '🍓 Fruit hybrid', plush: '🧸 Horror plushie', olympian: '🏛️ Olympian', titan: '🪐 Space Titan', gem: '💎 Gem Fossil', jaeger: '🌪️ Disaster Jaeger', toy: '🪀 Living Toy', patient: '🩹 Patient', alchemy: '⚗️ Alchemist Creation', prism: '💠 Prismatic Beast', kaiju: '🦖 Kaiju hybrid', sin: '😈 Deadly Sin' };
  const sum = t => Object.values(t).reduce((a, b) => a + b, 0);
  const pct = x => x >= .995 ? '100%' : x >= .1 ? `${Math.round(x * 100)}%` : `${+(x * 100).toFixed(x < .01 ? 2 : 1)}%`;
  const row = (n, x) => `<li><span>${n}</span><b>${pct(x)}</b></li>`;
  return `<div class="odds"><h4>Odds per pet</h4><ul>${Object.entries(cat).filter(([, x]) => x > 0).map(([k, x]) => row(NAME[k] || k, x)).join('')}</ul>
    <ul>${row('✨ Any finish', Math.min(1, sum(e.finishes) * boost))}${row('📏 Any size', Math.min(1, sum(e.sizes) * boost))}</ul></div>`;
}
function shopList() {
  const ev = liveEvent(), s = COIN().shop;
  return Object.keys(s).filter(k => k !== 'christmas' || ev?.key === 'christmas').map(k => ({ key: k, full: s[k], price: k === ev?.key ? Math.round(s[k] * (ev.sale || 1)) : s[k], tier: SHOP_TIER[k] ?? COIN().specialVariantTier,
    look: SPECIAL_EGGS[k]?.look ?? SHOP_TIER[k], name: SPECIAL_EGGS[k]?.name ?? tierName(SHOP_TIER[k]) }));
}
const SHOP_BLURB = { christmas: 'a Christmas pet, every time', artist: 'an artist pet, every time', candy: 'a candy hybrid, every time', fruit: 'a fruit hybrid, every time', plush: 'a horror plushie, every time', olympian: 'an Olympian, every time', titan: 'a Space Titan, every time', gem: 'a Gem Fossil, every time', jaeger: 'a Disaster Jaeger, every time', toy: 'a Living Toy, every time', patient: 'a Patient, every time', alchemy: 'an Alchemist Creation, every time', prism: 'a Prismatic Beast, every time', kaiju: 'a kaiju hybrid, every time', sin: 'one of the Seven Deadly Sins, every time' };
function shopHTML() {
  if (!SYNC.url) return '';
  const bal = coinsNow(), town = !!valleyFounded(ME), rate = town ? valleyRate(ME) : COIN_BASE.rate;
  return `<div class="row" style="margin-top:18px"><h2>🛒 Egg shop</h2><span class="coinbal">🪙 <b data-coins>${fmtC(bal)}</b></span></div>
    <p class="note" style="margin-top:0">Every egg you buy is an egg for <b>both</b> of you. ${town ? `Your Coin Bank in <a href="valley.html">Pet Valley</a> makes about <b>${fmtC(rate)}/day</b> when you collect it in time.` : `Your 3 equipped pets earn ${esc(COIN().name)}: <b>${fmtC(rate)}/day</b> right now (<a href="#pets" data-go="pets">equip pets</a>).`}</p>
    <div class="shop">${shopList().map(x => { const short = x.price - bal, wait = rate > 0 ? short / rate * 24 : Infinity;
      return `<button class="shopegg${x.look === 'xmas' || SPECIAL_EGGS[x.key] ? ' special' : ''}" data-buy="${x.key}" style="--tc:${tierColor(x.look)}" ${short > 0 ? 'data-short="1"' : ''}>
        ${eggArt(x.look, 'wob')}<b>${esc(x.name)} egg</b>${SHOP_BLURB[x.key] ? `<small>${SHOP_BLURB[x.key]}</small>` : ''}
        <span class="price">🪙 ${x.price < x.full ? `<s>${fmtC(x.full)}</s> ` : ''}${fmtC(x.price)}</span>${x.price < x.full ? `<small class="sale">${Math.round((1 - x.price / x.full) * 100)}% off until ${evEnd(liveEvent())}!</small>` : ''}${short > 0 ? `<small class="wait">${wait === Infinity ? (town ? 'put pets in the Coin Bank' : 'equip pets to earn') : wait < 1 ? 'in under an hour' : wait < 48 ? `in ~${Math.ceil(wait)}h` : `in ~${Math.ceil(wait / 24)} days`}</small>` : ''}</button>`; }).join('')}</div>
    <p class="note">Tap an egg to see its odds. Tier eggs have the same odds as boss eggs of that tier. Artist, Candy, Fruit, Plush, Olympian, Titan, Gem, Jaeger, Toy, Patient, Alchemy, Prism, Kaiju, Sin and Christmas eggs always give that kind of pet, with Mythic-egg variant odds.</p>`;
}
const buyOpts = (key, tier) => ({ vt: tier, ...(key === 'artist' || key === 'candy' || key === 'fruit' || key === 'plush' || key === 'olympian' || key === 'titan' || key === 'gem' || key === 'jaeger' || key === 'toy' || key === 'patient' || key === 'alchemy' || key === 'prism' || key === 'kaiju' || key === 'sin' ? { kind: key } : key === 'christmas' ? { kind: 'event', event: 'christmas' } : {}) });
function buyFlow(key) {
  const x = shopList().find(s => s.key === key); if (!x) return;
  const bal = coinsNow();
  openModal(`<div style="text-align:center">${eggArt(x.look, 'wob big')}
    <h3 class="lilita" style="font-size:24px;margin:6px 0">${esc(x.name)} egg</h3>
    <p class="note">🪙 ${x.price < x.full ? `<s>${fmtC(x.full)}</s> ` : ''}${fmtC(x.price)} · you have 🪙 ${fmtC(bal)}<br>${esc(player(PARTNER)?.name || 'Your partner')} gets one too.</p>
    ${eggOdds(x.tier, buyOpts(key, x.tier))}
    <p id="bmsg" class="tmsg bad" hidden></p>
    <p><button class="btn big" id="bgo" ${bal < x.price ? 'disabled' : ''}>${bal < x.price ? `Need 🪙 ${fmtC(x.price - bal)} more` : `Buy for 🪙 ${fmtC(x.price)}`}</button></p></div>`, m => {
    $('#bgo', m).onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Buying…';
      const id = `b${Date.now()}-3`, msg = $('#bmsg', m), opts = buyOpts(key, x.tier);
      const pets = Object.fromEntries(CFG.players.map(p => [syncKey(p.tag), rollPet(x.tier, { ...opts, tag: p.tag })]));
      try {
        if (shopList().find(s => s.key === key)?.price !== x.price) throw new Error('over');   // the sale or event ended while this was open
        await pullCoins(); refreshCoins();
        if (coinsNow() < x.price) throw new Error('poor');
        const r = await fetch(`${SYNC.url}/buys/${syncKey(ME)}/${id}.json`, { method: 'PUT', body: JSON.stringify({ egg: key, tier: x.tier, cost: x.price, t: new Date().toISOString(), pets }) });
        if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
        await pullCoins(); refreshCoins();
        LS.set('buySeen', [...LS.get('buySeen', []), id].slice(-200));
        const egg = myEggs().find(g => g.id === id);
        closeModal(); updateEggBadge();
        if (egg) hatchFlow([egg]);
      } catch (err) {
        msg.hidden = false; e.target.disabled = false; e.target.textContent = `Buy for 🪙 ${fmtC(x.price)}`;
        msg.textContent = err.message === 'rules' ? 'The shop isn\'t switched on in the database yet (it needs the new database rules).'
          : err.message === 'over' ? 'This offer just ended. Close this and check the shop again.'
          : err.message === 'poor' ? 'Not enough coins.' : 'Couldn\'t reach the database. Check your connection and try again.';
      }
    };
  });
}
// The other player bought an egg: you got one too. Shown once.
async function buyNews() {
  const seen = new Set(LS.get('buySeen', [])), open = opened(ME);
  const fresh = myEggs().filter(e => e.src === 'shop' && !seen.has(e.id) && !open[e.id]);
  if (!fresh.length) return;
  LS.set('buySeen', [...seen, ...fresh.map(e => e.id)].slice(-200));
  const by = fresh.filter(e => tagOfKey(e.buyer) !== ME);
  if (!by.length) return;
  go('boss');
  const top = by[0], look = eT(top);
  await Arena.dropEggs(Math.min(by.length, 3), look);
  await banner(`🛒 +${by.length} ${tierName(look)} EGG${by.length > 1 ? 'S' : ''}!<small>${esc(player(tagOfKey(top.buyer))?.name)} bought ${by.length > 1 ? 'eggs' : 'an egg'} for both of you</small>`, tierColor(look), 2200);
  $$('.eggdrop').forEach(e => e.remove());
  updateEggBadge(); setTimeout(() => go('eggs'), 400);
}

// ---------------------------------------------------------------- trade screens
let TRADE_POLL = null;
function tradeModal(draw) {   // a modal that redraws itself when trades change, and checks for news every 15s
  openModal(`<div class="tbody"></div>`);
  document.body.classList.add('trading'); TRADE_VIEW = draw; draw();
  clearInterval(TRADE_POLL); TRADE_POLL = setInterval(() => { if (TRADE_VIEW) syncNow(); else clearInterval(TRADE_POLL); }, 15000);
}
const tbody = () => $('#modal .tbody');
function tradeMsg(text, bad = true) { const e = $('#tmsg'); if (e) { e.textContent = text; e.className = 'tmsg' + (bad ? ' bad' : ''); e.hidden = !text; } }
const tradeErr = e => e.message === 'rules'
  ? 'The database isn\'t set up for trades yet. The new rules in firebase-rules.json need to be published in Firebase.'
  : 'Couldn\'t reach the trade database. Check your connection and try again.';
function tpet(uid, lite = true) {
  const x = eggByUid(uid); if (!x) return '';
  return `<div class="tpet" style="--tc:${tierColor(x.egg.tier)}">${petStage(x.egg.pet, { tier: x.egg.tier, size: 'sm', lite })}<span>${esc(petName(x.egg.pet))}</span><div class="tags">${tagHTML(x.egg.pet)}</div></div>`;
}
const tradeSide = uids => uids.length ? `<div class="tpets">${uids.map(u => tpet(u)).join('')}</div>` : '<div class="tnone">Nothing</div>';
function tradeCard([id, t], own, skipped) {
  const from = tagOfKey(t.from), mine = from === ME, ok = tradeOk(t, own), other = esc(player(mine ? tagOfKey(t.to) : from)?.name);
  const give = sideOf(t, 'give'), get = sideOf(t, 'get');
  const [left, right] = mine ? [['You give', give], ['You get', get]] : [['You get', give], ['You give', get]];
  const status = { accepted: skipped.has(id) ? 'Didn\'t go through' : 'Traded', declined: 'Declined', cancelled: 'Cancelled' }[t.status];
  let foot = '';
  if (t.status === 'open') {
    if (!ok) foot = `<p class="note">Not possible anymore: some of these pets have already moved.</p><div class="tbtns"><button class="btn" data-act="${mine ? 'cancelled' : 'declined'}" data-id="${id}">Remove</button></div>`;
    else if (mine) foot = `<div class="tbtns"><span class="note">Waiting for ${other}…</span><button class="btn" data-act="cancelled" data-id="${id}">Cancel</button></div>`;
    else foot = `<div class="tbtns"><button class="btn" data-act="declined" data-id="${id}">Decline</button><button class="btn big" data-act="accepted" data-id="${id}">Accept</button></div>`;
  }
  return `<div class="tcard ${t.status}${t.status === 'open' && !ok ? ' stale' : ''}">
    <div class="thead"><b>${mine ? `You → ${other}` : `${other} → you`}</b><small>${status ? `${status} · ${day(t.doneAt || t.t)}` : day(t.t)}</small></div>
    <div class="tswap"><div><h5>${left[0]}</h5>${tradeSide(left[1])}</div><div class="tarrow">⇄</div><div><h5>${right[0]}</h5>${tradeSide(right[1])}</div></div>${foot}</div>`;
}
function tradesView() {
  if (!SYNC.url) return;
  tradeModal(() => {
    const { own, skipped } = ownership(), open = openTrades();
    const inc = open.filter(([, t]) => tagOfKey(t.to) === ME), out = open.filter(([, t]) => tagOfKey(t.from) === ME);
    const past = Object.entries(TRADES).filter(([, t]) => t.status !== 'open').sort(([, a], [, b]) => String(b.doneAt).localeCompare(String(a.doneAt))).slice(0, 12);
    const list = (xs, none) => xs.length ? xs.map(x => tradeCard(x, own, skipped)).join('') : `<p class="note">${none}</p>`;
    const msg = $('#tmsg') && !$('#tmsg').hidden ? [$('#tmsg').textContent, $('#tmsg').classList.contains('bad')] : null;
    tbody().innerHTML = `<h2 class="ttitle">🔁 Trades</h2>
      <p class="tsub">Swap hatched pets with ${esc(player(PARTNER)?.name)}. Pets keep their finish and size.</p>
      <p style="text-align:center;margin:10px 0 4px"><button class="btn big" id="tnew">New trade</button></p>
      <p id="tmsg" class="tmsg" hidden></p>
      ${SYNC.tradesRules ? '<p class="tmsg bad">Trading isn\'t switched on in the database yet: the new rules in firebase-rules.json need to be published in Firebase (see SYNC_SETUP.md).</p>'
        : SYNC.tradesOk === false ? '<p class="tmsg bad">Couldn\'t reach the trade database, so this might be out of date.</p>' : ''}
      <h4 class="sec">Offers for you</h4>${list(inc, 'None right now.')}
      <h4 class="sec">Your offers</h4>${list(out, 'You haven\'t offered anything.')}
      ${past.length ? `<h4 class="sec">History</h4>${list(past, '')}` : ''}`;
    if (msg) tradeMsg(...msg);
    $('#tnew').onclick = () => tradeBuilder();
    $$('[data-act]', tbody()).forEach(b => b.onclick = () => tradeAct(b.dataset.id, b.dataset.act, b));
  });
}
async function tradeAct(id, status, btn) {
  $$('[data-act]', tbody()).forEach(b => b.disabled = true); btn.textContent = '…';
  try {
    await syncNow(); await pullTrades();
    const t = TRADES[id];
    if (!t || t.status !== 'open') { TRADE_VIEW?.(); return tradeMsg('That offer was already answered.'); }
    if (status === 'accepted' && !tradeOk(t, ownership().own)) { TRADE_VIEW?.(); return tradeMsg('Some of those pets have already moved, so this trade can\'t happen.'); }
    await tradeWrite(`trades/${id}`, 'PATCH', { status, doneAt: new Date().toISOString() });
    await pullTrades(); updateTradeBadge(); PETS_DIRTY = true;
    if (status === 'accepted') { LS.set('tradeSeen_' + ME, { ...LS.get('tradeSeen_' + ME, {}), [id]: 1 }); tradeDone(TRADES[id] || t); }
    else TRADE_VIEW?.();
  } catch (e) { TRADE_VIEW?.(); tradeMsg(tradeErr(e)); }
}
function tradeBuilder(pre = {}) {
  if (!SYNC.url) return;
  const sel = { give: new Set(pre.give || []), get: new Set(pre.get || []) };
  let sending = false, sig = null;
  tradeModal(() => {
    if (sending) return;
    const { own } = ownership();
    const locked = new Set(openTrades().filter(([, t]) => tradeOk(t, own)).flatMap(([, t]) => [...sideOf(t, 'give'), ...sideOf(t, 'get')]));
    const lists = { give: petsOf(ME), get: petsOf(PARTNER).filter(x => !x.mystery) };
    for (const s of ['give', 'get']) for (const u of [...sel[s]]) if (own[u] !== (s === 'give' ? ME : PARTNER) || locked.has(u)) sel[s].delete(u);
    const pick = (x, s) => `<button class="tpick${sel[s].has(x.uid) ? ' on' : ''}${locked.has(x.uid) ? ' locked' : ''}" data-side="${s}" data-uid="${x.uid}" ${locked.has(x.uid) ? 'disabled' : ''} style="--tc:${tierColor(x.egg.tier)}">
      ${petStage(x.egg.pet, { tier: x.egg.tier, size: 'sm', lite: true })}<span>${esc(petName(x.egg.pet))}</span><div class="tags">${tagHTML(x.egg.pet)}</div>${locked.has(x.uid) ? '<i>In an offer</i>' : '<i class="chk">✓</i>'}</button>`;
    const grid = (s, none) => lists[s].length ? `<div class="tgrid">${lists[s].map(x => pick(x, s)).join('')}</div>` : `<p class="note">${none}</p>`;
    const foot = () => {   // picking a pet only touches that pet, the counts and the button
      const n = sel.give.size + sel.get.size, b = $('#tsend'); b.disabled = !n; b.textContent = n ? `Send offer (${sel.give.size} for ${sel.get.size})` : 'Pick pets to trade';
      for (const s of ['give', 'get']) $('#tn-' + s).textContent = sel[s].size;
      $$('[data-uid]', tbody()).forEach(e => e.classList.toggle('on', sel[e.dataset.side].has(e.dataset.uid)));
    };
    const now = JSON.stringify([lists.give.map(x => x.uid), lists.get.map(x => x.uid), [...locked]]);
    if (now === sig && $('#tsend')) return foot();   // nothing moved: leave the list (and your place in it) alone
    sig = now; const n = sel.give.size + sel.get.size, sheet = $('#modal .sheet'), top = sheet.scrollTop;
    tbody().innerHTML = `<button class="tback" id="tback">← Trades</button><h2 class="ttitle">New trade</h2>
      <p class="tsub">Tap pets to add them. You can also just give a pet as a gift, or ask for one.</p>
      <h4 class="sec">You give <small id="tn-give">${sel.give.size}</small></h4>${grid('give', 'You don\'t have any hatched pets yet.')}
      <h4 class="sec">You get from ${esc(player(PARTNER)?.name)} <small id="tn-get">${sel.get.size}</small></h4>${grid('get', 'They haven\'t hatched any pets yet.')}
      <div class="tfoot"><p id="tmsg" class="tmsg" hidden></p><button class="btn big" id="tsend" ${n ? '' : 'disabled'}>${n ? `Send offer (${sel.give.size} for ${sel.get.size})` : 'Pick pets to trade'}</button></div>`;
    $('#tback').onclick = () => tradesView();
    $$('[data-uid]', tbody()).forEach(b => b.onclick = () => { const s = sel[b.dataset.side]; s.has(b.dataset.uid) ? s.delete(b.dataset.uid) : s.add(b.dataset.uid); tradeMsg(''); foot(); });
    sheet.scrollTop = top;
    $('#tsend').onclick = async e => {
      if (sending) return; sending = true; const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Sending…';
      const obj = s => s.size ? Object.fromEntries([...s].map(u => [u, true])) : undefined;
      const body = { from: syncKey(ME), to: syncKey(PARTNER), give: obj(sel.give), get: obj(sel.get), t: new Date().toISOString(), status: 'open' };
      const id = `m${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;   // our own id, so we can tell if it arrived when the reply gets lost
      let err = null;
      try { await tradeWrite(`trades/${id}`, 'PUT', body); } catch (x) { err = x; }
      await pullTrades(); if (TRADES[id]) err = null; else if (!err) TRADES = { ...TRADES, [id]: body };
      sending = false; updateTradeBadge(); PETS_DIRTY = true;
      if (!btn.isConnected) return;   // they closed the screen while it was sending
      if (err) { sig = null; TRADE_VIEW?.(); return tradeMsg(tradeErr(err)); }
      tradesView(); tradeMsg(`Offer sent! ${player(PARTNER)?.name} will see it next time they open the site.`, false);
    };
  });
}
function tradeDone(t) {   // celebrate the pets you received
  const sent = tagOfKey(t.from) === ME, got = sideOf(t, sent ? 'get' : 'give'), gave = sideOf(t, sent ? 'give' : 'get');
  TRADE_VIEW = null;
  openModal(`<div class="tdone"><div class="tburst">🔁</div><h2>Trade complete!</h2>
    ${got.length ? `<p>You got</p><div class="tpets big">${got.map(u => tpet(u, false)).join('')}</div>` : `<p>Your gift went to ${esc(player(PARTNER)?.name)}.</p>`}
    ${gave.length && got.length ? `<p class="note">You gave ${gave.map(u => esc(petName(eggByUid(u)?.egg.pet || {}))).join(', ')}.</p>` : ''}
    <div class="tbtns"><button class="btn" id="tdtr">Trades</button><button class="btn big" id="tdpets">See my pets</button></div></div>`, m => {
    $$('.tpets.big .tpet', m).forEach((e, i) => e.animate([{ transform: 'scale(.2) rotate(-12deg)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 600, delay: 150 + i * 120, easing: 'ease-out', fill: 'backwards' }));
    $('#tdtr').onclick = () => tradesView();
    $('#tdpets').onclick = () => { closeModal(); PV.owner = ME; PV.filter = 'all'; go('pets'); };
  });
}
function tradeNews() {   // the other player accepted one of my offers while I was away: show the newest, once
  if (!$('#modal').hidden || RP.running || !SYNC.tradesOk) return;
  const key = 'tradeSeen_' + ME, had = LS.get(key, null), { skipped } = ownership();
  const fresh = Object.entries(TRADES).filter(([id, t]) => t.status === 'accepted' && tagOfKey(t.from) === ME && !had?.[id] && !skipped.has(id)).sort(([, a], [, b]) => String(b.doneAt).localeCompare(String(a.doneAt)));
  if (had && !fresh.length) return;
  LS.set(key, { ...had, ...Object.fromEntries(fresh.map(([id]) => [id, 1])) });
  if (!had || Date.now() - Date.parse(fresh[0][1].doneAt) > 3 * 864e5) return;   // a new phone or app has "seen" nothing: old trades aren't news (they're under Trades > History)
  tradeDone(fresh[0][1]);
}

// ---------------------------------------------------------------- history view
function renderLog() {
  const el = $('#v-log'), bs = STATE.bosses.slice().reverse();
  const done = STATE.bosses.filter(b => b.status === 'dead' || b.status === 'escaped'), beat = done.filter(b => b.status === 'dead');
  el.innerHTML = `<div class="row"><h2>Boss history</h2></div>
    <div class="stats" style="margin:0 0 12px"><div><b>${beat.length}</b><small>beaten</small></div><div><b>${done.length - beat.length}</b><small>escaped</small></div><div><b>${myEggs().length}</b><small>eggs each</small></div></div>
    <div class="log">${bs.map(b => {
      const pct = Math.round(Math.min(1, b.dealt / b.hp) * 100);
      const res = { dead: 'Beaten', escaped: 'Escaped', alive: `${pct}%<br><small>done</small>`, waiting: 'Next' }[b.status];
      let sub = `${TYPE_LABEL[b.type]} · <span style="color:${tierColor(b.tier)}">${tierName(b.tier)}</span>`;
      if (b.status === 'dead') { const hrs = (new Date(b.end) - new Date(b.start)) / 3600e3; sub += ` · ${b.hits.length} games in ${hrs < 24 ? Math.max(1, Math.round(hrs)) + 'h' : (hrs / 24).toFixed(1) + ' days'}`; }
      if (b.status === 'escaped') sub += ` · got it to ${100 - pct}% HP`;
      if (b.start) sub += ` · ${day(b.start)}`;
      return `<button class="lb" data-b="${b.id}"><span class="imgs">${b.brawlers.map(x => `<img src="${icon(x.id)}" alt="" loading="lazy">`).join('')}</span><div><b>#${b.id} ${esc(bossName(b))}</b><small>${sub}</small></div><span class="res ${b.status}">${res}${b.status === 'dead' ? `<br><small style="color:${tierColor(b.event ? 'xmas' : b.tier)}">+${b.eggs} ${b.event ? '🎄' : '🥚'}</small>` : hasPity(b) ? `<br><small style="color:${tierColor(0)}">+1 🥚</small>` : ''}</span></button>`;
    }).join('')}</div>`;
  $$('[data-b]', el).forEach(x => x.onclick = () => bossDetail(bossById(+x.dataset.b)));
}
function bossDetail(b) {
  const best = b.hits.slice().sort((x, y) => y.d - x.d)[0];
  const crits = b.hits.reduce((s, h) => s + h.p.filter(p => p[2]).length, 0);
  const by = {}; b.hits.forEach(h => h.p.forEach(([w, d]) => by[w] = (by[w] || 0) + d));
  openModal(`<h3 class="lilita" style="font-size:24px;margin:4px 0">#${b.id} ${esc(bossName(b))}</h3>
    <div class="facts">${factsHTML(b)}</div>
    <div class="stats"><div><b>${b.hits.length}</b><small>games</small></div><div><b>${crits}</b><small>crits</small></div><div><b>${best ? fmt(best.d) : 0}</b><small>best game</small></div></div>
    <div class="stats">${['Y', 'C', 'R'].map(k => `<div><b>${fmt(by[k] || 0)}</b><small>${k === 'R' ? 'randoms' : esc(playerByKey(k)?.name)}</small></div>`).join('')}</div>
    <p class="note">HP ${fmt(b.hp)} · ${b.start ? 'started ' + day(b.start) : 'not started'}${b.end ? ' · ended ' + day(b.end) : ''}</p>`);
}

// ---------------------------------------------------------------- nav / identity / boot
const VIEWS = { boss: () => { }, eggs: renderEggs, pets: renderPets, log: renderLog };
function go(v) {
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
  VIEWS[v]?.(); window.scrollTo(0, 0);
  history.replaceState(null, '', '#' + v);
}
$$('.tabs button').forEach(b => b.onclick = () => go(b.dataset.v));
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { closeModal(); go(g.dataset.go); } });

function pickPlayer() {
  return new Promise(res => openModal(`<div class="pick"><div style="font-size:44px">🥚</div><h2>Who's playing?</h2><p>Your eggs hatch on this device. You can still look at the other collection anytime.</p>
    <div class="two">${CFG.players.map(p => `<button data-tag="${p.tag}" style="--pc:${p.color}">${esc(p.name)}</button>`).join('')}</div></div>`, m => {
    $('.x', m).hidden = true; m.onclick = null;
    $$('[data-tag]', m).forEach(b => b.onclick = () => { LS.set('me', b.dataset.tag); closeModal(); res(b.dataset.tag); });
  }));
}
function setWho() {
  const p = player(ME), w = $('#who'); w.hidden = false;
  w.innerHTML = `<i style="background:${p.color}"></i>${esc(p.name)}`;
  w.onclick = async () => { ME = await pickPlayer(); PARTNER = CFG.players.find(x => x.tag !== ME)?.tag; PV.owner = ME; setWho(); updateEggBadge(); refreshCoins(); go('boss'); renderBossInfo(); };
}
function welcome() {
  const done = STATE.bosses.filter(b => b.status === 'dead');
  return new Promise(res => openModal(`<div class="welcome pick"><div style="font-size:44px">⚔️</div><h2>The hunt is on</h2>
    <p>Bosses are rivals and randoms from your real ranked games. Every ranked game you play damages the current boss. Beat it before the timer runs out to get eggs.</p>
    <div class="stats"><div><b>${GAMES.length}</b><small>games counted</small></div><div><b>${done.length}</b><small>bosses beaten</small></div><div><b>${unopened().length}</b><small>eggs waiting</small></div></div>
    <button class="btn big" id="wgo">Let's go</button></div>`, m => {
    m.onclick = null; const fin = () => { closeModal(); res(); }; $('#wgo').onclick = fin; $('.x', m).onclick = fin;
  }));
}
// Announce daily and season-reward eggs once each (pity eggs show in the boss replay).
async function bonusNews() {
  const told = new Set(LS.get('bonusSeen', [])), open = opened(ME);
  const fresh = myEggs().filter(e => (e.src === 'daily' || e.src === 'season' || e.src === 'gift') && !told.has(e.id) && !open[e.id]);
  if (!fresh.length) return;
  go('boss');
  const season = fresh.filter(e => e.src === 'season'), daily = fresh.filter(e => e.src === 'daily'), gift = fresh.filter(e => e.src === 'gift');
  if (gift.length) {
    await Arena.dropEggs(gift.length, 'xmas');
    await banner(`🎁 MERRY CHRISTMAS! 🎄<small>${gift.length > 1 ? `${gift.length} Christmas eggs` : 'a Christmas egg'} for each of you</small>`, tierColor('xmas'), 2400);
  }
  if (season.length) {
    const s = season[0], top = Math.max(...season.map(e => e.tier)), names = season.map(e => tierName(e.tier)).join(' + ');
    await Arena.dropEggs(season.length, top);
    await banner(`SEASON ${s.season} REWARD!<small>You ended in ${esc(titleCase(s.rank))}: ${names} egg${season.length > 1 ? 's' : ''}</small>`, tierColor(top), 2400);
  }
  if (daily.length) {
    await Arena.dropEggs(Math.min(daily.length, 3), 0);
    await banner(`+${daily.length} DAILY EGG${daily.length > 1 ? 'S' : ''}!<small>a free ${tierName(0)} egg every day</small>`, tierColor(0), 1600);
  }
  $$('.eggdrop').forEach(e => e.remove());
  LS.set('bonusSeen', [...told, ...fresh.map(e => e.id)].slice(-200));
  updateEggBadge();
  setTimeout(() => go('eggs'), 400);
}
// Pet Siege (siege.html) loads this file with window.BP_HEADLESS set: it gets the data, your pets and your coins,
// without drawing any of the Brawl Pets screens.
async function headless() {
  await load();
  ME = LS.get('me', null); if (!player(ME)) ME = null;
  PARTNER = CFG.players.find(p => p.tag !== ME)?.tag || null;
  SYNC.url = (CFG.sync?.url || '').trim().replace(/\/+$/, '');
  const devSync = new URLSearchParams(location.search).get('sync');   // local testing only, as in boot()
  if (devSync && ['localhost', '127.0.0.1'].includes(location.hostname)) SYNC.url = devSync.replace(/\/+$/, '');
  const sync = async () => { await syncPull(); await pullTrades(); await pullFusions(); await pullCoins(); refreshCoins(); };
  await sync();
  return {
    CFG, ROSTER, ME, PARTNER, player, syncKey, dbUrl: () => SYNC.url, sync,
    synced: () => !!SYNC.ok,   // false when the last sync couldn't reach the database (pets may be missing)
    coins: () => (refreshCoins(), coinsNow()),
    // pets you own right now, hatched (not unopened eggs), as { uid, pet, tier }
    myPets: (tag = ME) => tag ? petsOf(tag).filter(x => !x.mystery && x.uid).map(x => ({ uid: x.uid, pet: x.egg.pet, tier: x.egg.tier })) : [],   // (or another player's, for visiting their valley)
    siegeRuns: tag => SIEGE[syncKey(tag)] || {},
    // ids of every hatched pet anyone on the team owns (Siege bosses are corrupted versions of these)
    teamPets: () => [...new Set(CFG.players.flatMap(p => petsOf(p.tag).filter(x => !x.mystery && x.uid).map(x => x.egg.pet.id)))],
    // every distinct pet anyone on the team owns, with its finish and size: { id, finish, size } (Siege bosses)
    teamPetSpecs: () => { const seen = new Map(); for (const p of CFG.players) for (const x of petsOf(p.tag)) if (!x.mystery && x.uid) { const q = x.egg.pet, k = [q.id, q.finish || '', q.size || ''].join('|'); if (!seen.has(k)) seen.set(k, { id: q.id, finish: q.finish || null, size: q.size || null }); } return [...seen.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(e => e[1]); },
    // Pet Safari (safari.js)
    safariOf, setSafari: (tag, id, ev) => { const k = syncKey(tag); SAFARI = { ...SAFARI, [k]: { ...(SAFARI[k] || {}), [id]: ev } }; LS.set('safari', SAFARI); applySafari(); VCACHE.clear(); refreshCoins(); },
    petStage, petName, tagHTML, artUrl, liveEvent, hasArt: id => !Object.keys(ARTV).length || !!ARTV[`art/pets/${id}.png`],
    // Pet Valley (valley.js)
    valleyEvents, valleyCtx, valleyFounded, refreshCoins,
    setValley,
    casino: { add: (g, d) => LEDGER.add(syncKey(ME), g, d), flush: casinoFlush, stats: casinoStats, days: casinoDays, today: () => dayOf(new Date()) },
    equippedNow: tag => equippedNow(tag), petRate, ownerAt: (u, t) => (ownership(), ownerAt(u, t)), eggByUid,
    rollPet, SHOP_TIER, unopenedSiege: () => myEggs().filter(e => e.src === 'siege' && !opened(ME)[e.id] && !soldEgg(ME, e.id)).length,
  };
}
async function boot() {
  try { await load(); } catch (e) { $('#loading').textContent = 'Could not load the game data. Try again in a minute.'; console.error(e); return; }
  Arena.init();
  window.__bp = { CFG, ROSTER, STATE, GAMES, LS, petStage, viewPet, coinsOf, rateOf };
  $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 300);
  ME = LS.get('me', null);
  if (!player(ME)) ME = await pickPlayer();
  PARTNER = CFG.players.find(p => p.tag !== ME)?.tag;
  SYNC.url = (CFG.sync?.url || '').trim().replace(/\/+$/, '');
  const devSync = new URLSearchParams(location.search).get('sync');   // local testing only: ?sync=http://127.0.0.1:PORT
  if (devSync && ['localhost', '127.0.0.1'].includes(location.hostname)) SYNC.url = devSync.replace(/\/+$/, '');
  await Promise.race([syncNow(), new Promise(r => setTimeout(r, 2500))]);   // don't hold the page if the database is slow
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setWho(); updateEggBadge(); updateTradeBadge(); refreshCoins();
  $('#coins').onclick = () => { go('eggs'); setTimeout(() => $('.shop')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); };
  const start = location.hash.slice(1);
  showBossState(); go(VIEWS[start] ? start : 'boss');
  if (LS.get('seen', null) === null) {
    await welcome();
    const cur = currentBoss(), demo = cur?.hits?.slice(-6) || [];   // first visit: replay the last few games as a demo
    const i = demo.length ? GAMES.findIndex(g => g.t === demo[0].t) : -1;
    LS.set('seen', i > 0 ? GAMES[i - 1].t : STATE.processed);
    LS.set('status', Object.fromEntries(STATE.bosses.map(b => [b.id, b.status])));
  }
  const segs = buildSegments();
  if (segs.length) { go('boss'); await replay(segs); } else markSeen();
  await bonusNews();
  await buyNews();
  tradeNews();
}
if (window.BP_HEADLESS) window.BP_HEAD = headless(); else boot();
// Installable app (Home Screen) and a spotty-signal fallback: see sw.js
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
