// Pet Siege: setup screen, 3D view and HUD. The game rules live in sim.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { flapMaterial, wingAngle, bodyLift, FLAP } from './flap.js?v=5';
import * as S from './sim.js?v=7';
import { Lobby, Lockstep, listLobbies, sweepLobbies, encodeLoadout, decodeLoadout } from './net.js?v=1';
import { THEMES } from './themes.js?v=5';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const thumb = id => `art/pets/sm/${encodeURIComponent(id)}.png`;
let ME = 'Y';   // your player id in the game: your tag key once Brawl Pets says who you are ('Y' in practice without it)

// ---------- data ----------
let PETS = [], BYID = {}, MODELS = new Set(), CLASSES = {}, RIVALS = [];
const KIND_ROLE = { artist: 'Artist', candy: 'Candy', event: 'Festive', kaiju: 'Kaiju' };
const BRAWLER_ROLES = ['Damage Dealer', 'Tank', 'Marksman', 'Artillery', 'Controller', 'Assassin', 'Support'];
const KIND_COLOR = { brawler: 0x4dc3ff, artist: 0xb07bff, candy: 0xff6fb5, event: 0xff4d5e, kaiju: 0x3dff9a };
// Pets that can be placed on water. Brawler pets: the brawlers whose trait lets them move over
// water in Brawl Stars. Kaiju: the ones that swim. Candy and Christmas: characters who swim.
// Artist pets never swim.
const SWIM_BRAWLERS = new Set(['Eve', 'Angelo', 'Juju', 'Shade', 'Alli']);
const SWIM_PETS = new Set(['whitebeard-godzilla', 'luffy-king-kong', 'shanks-destroyah', 'sanji-scylla', 'nami-tiamat',
  'nemo-gummy', 'donald-duck-lemon-drop', 'skipper-peppermint', 'private-cookies-and-cream', 'kowalski-licorice-allsort', 'rico-chocolate-truffle',
  'donatello-grape-taffy', 'leonardo-rock-candy', 'raphael-cherry-gummy', 'michelangelo-lollipop', 'fall-guys-narwhal']);
const canSwim = pet => !!pet && pet.kind !== 'artist' && (SWIM_PETS.has(pet.id) || (pet.kind === 'brawler' && SWIM_BRAWLERS.has(pet.baseName)));
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function roleOf(pet) {
  if (KIND_ROLE[pet.kind]) return KIND_ROLE[pet.kind];
  const c = CLASSES[String(pet.baseName || '').toUpperCase()];
  return BRAWLER_ROLES.includes(c) ? c : BRAWLER_ROLES[hash(pet.id) % BRAWLER_ROLES.length];
}

async function loadData() {
  const j = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [roster, models, classes, game] = await Promise.all([j('roster.json'), j('art/models/index.json'), j('siege/classes.json'), j('state/game.json')]);
  PETS = roster?.pets || []; PETS.forEach(p => BYID[p.id] = p);
  MODELS = new Set(models || []); CLASSES = classes || {};
  // Rivals who beat us most: their brawler pets become bosses.
  RIVALS = (game?.bosses || []).filter(b => b.type === 'rival').sort((a, b) => (b.facts?.beatUs || 0) - (a.facts?.beatUs || 0)).map(b => b.key);
}
function pickBossPet() {
  for (const key of RIVALS) {
    const p = PETS.find(x => x.kind === 'brawler' && x.base === key && MODELS.has(x.id));
    if (p) return p.id;
  }
  const withModel = PETS.filter(p => p.kind === 'brawler' && MODELS.has(p.id));
  return withModel.length ? withModel[hash(String(RIVALS[0] || 'x')) % withModel.length].id : null;
}

const ROLE_DESC = {
  'Damage Dealer': 'Steady single-target shots. A good all-rounder.',
  Tank: 'Stomps every pest around it at once. Short range, and it can\'t hit flying pests.',
  Marksman: 'Long range and big hits that ignore armor. Sees hidden pests from the start, but fires slowly.',
  Artillery: 'Lobs shots that splash a whole group. Can\'t hit flying pests.',
  Controller: 'Weak hits that slow pests down a lot, so other pets get more time.',
  Assassin: 'Very fast hits at short range. Shreds anything that walks past.',
  Support: 'Boosts the damage and range of pets near it. Barely attacks itself.',
  Artist: 'Boosts the attack speed of pets near it, and attacks a little.',
  Candy: 'Sticky splash shots that slow down whole groups.',
  Festive: 'Sends out a freezing ring that stops every pest around it for a moment.',
  Kaiju: 'Huge splash hits that ignore armor. Very expensive, and only one per game.',
};
const KIND_NAME = { brawler: 'Brawler pet', artist: 'Artist pet', candy: 'Candy hybrid', event: 'Christmas pet', kaiju: 'Kaiju' };
let mvLoading = null;
function loadModelViewer() {
  if (!mvLoading) mvLoading = new Promise(res => { const sc = document.createElement('script'); sc.type = 'module'; sc.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.1.0/model-viewer.min.js'; sc.onload = res; sc.onerror = res; document.head.appendChild(sc); });
  return mvLoading;
}
function effectsList(spec, st) {
  const R = S.ROLES[spec.role];
  return [R.kind === 'splash' ? 'Splash damage' : '', R.kind === 'stomp' ? 'Hits everything in range' : '', st.slow ? 'Slows pests' : '', st.freeze ? 'Freezes pests' : '',
    st.aura ? 'Boosts nearby pets' : '', R.ground ? "Can't hit flying pests" : '', st.pierce ? 'Ignores armor' : '',
    R.detect || spec.finish === 'Shadow' || spec.finish === 'Cosmic' ? 'Sees hidden pests' : 'Sees hidden pests from level 2', R.limit ? 'Only 1 per game' : '',
    spec.swim ? '🌊 Swimmer: can be placed on water' : ''].filter(Boolean);
}

// ---------- setup screen ----------
const LS = 'siege.v1';
// loadout: practice picks (any pet, finish and size by hand); mine: uids of pets you own (real games)
let setup = { map: 'zigzag', mode: 'normal', loadout: [], mine: [], practice: false };
try { Object.assign(setup, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { /* fresh */ }
if (!S.MAPS[setup.map]) setup.map = 'zigzag';
if (!S.MODES[setup.mode]) setup.mode = 'normal';
const save = () => localStorage.setItem(LS, JSON.stringify(setup));

// ---------- account: your Brawl Pets pets and Paw Coins ----------
// Siege loads the Brawl Pets app without its screens (app.js headless mode) to learn who you are, which pets you own
// and your coin balance. Runs are saved to /siege/<you>/<run id>: the fee when the game starts, the reward when it ends.
let BP = null, MYPETS = [], BYUID = {};
const ECON = {   // entry fee for each player, and what a clear pays each player (siege-design.md)
  easy: { fee: 50, coins: 120 },
  normal: { fee: 120, coins: 300, choice: 'rare' },
  hard: { fee: 250, coins: 600, egg: 'epic' },
  nightmare: { fee: 500, coins: 0, egg: 'legendary', kaiju: 0.15 },
};
const DAILY_FULL = 5;   // clears a day at full coins; after that coin rewards are halved (eggs aren't)
const EGG_NAME = { rare: 'Rare', epic: 'Epic', legendary: 'Legendary', kaiju: 'Kaiju' };
const online = () => !!(BP && BP.ME && BP.dbUrl());
const real = () => online() && !setup.practice;
const myKey = () => BP.syncKey(BP.ME);
const partnerKey = () => BP?.PARTNER ? BP.syncKey(BP.PARTNER) : null;
const nameOfKey = k => BP?.CFG.players.find(p => BP.syncKey(p.tag) === k)?.name || 'Partner';
const fmtC = n => Math.floor(n).toLocaleString('en-US');
const dbErr = e => e.message === 'rules' ? "Pet Siege isn't switched on in the database yet (it needs the new database rules)."
  : e.message === 'poor' ? 'Not enough Paw Coins.' : "Couldn't reach the database. Check your connection and try again.";
function rewardText(mode) {
  const e = ECON[mode];
  return e.choice ? `🪙 ${e.coins} or a ${EGG_NAME[e.choice]} egg` : e.egg && e.coins ? `🪙 ${e.coins} + an ${EGG_NAME[e.egg]} egg`
    : e.egg ? `a ${EGG_NAME[e.egg]} egg + ${Math.round(e.kaiju * 100)}% chance of a Kaiju egg` : `🪙 ${e.coins}`;
}
function clearsToday() {
  const day = new Date().toDateString();
  return Object.values(BP.siegeRuns(BP.ME)).filter(r => r?.end?.won && new Date(r.end.t).toDateString() === day).length;
}
async function loadAccount() {
  try {
    window.BP_HEADLESS = true;
    await import('../app.js?v=41');
    BP = await window.BP_HEAD;
  } catch (e) { console.warn('Brawl Pets data unavailable:', e); BP = null; }
}
function refreshPets() {
  MYPETS = BP?.ME ? BP.myPets() : []; BYUID = Object.fromEntries(MYPETS.map(x => [x.uid, x]));
  if (BP?.ME) ME = myKey();
}

// A loadout slot -> { pet, finish, size } (practice: picked by hand; real: the pet you own, as it is)
function specOf(slot) {
  if (!real()) return slot && BYID[slot.pet] ? slot : null;
  const x = slot && BYUID[slot];
  return x && BYID[x.pet.id] ? { pet: x.pet.id, finish: x.pet.finish || '', size: x.pet.size || '', uid: slot } : null;
}
const slots = () => real() ? setup.mine : setup.loadout;
const withRole = s => ({ pet: s.pet, finish: s.finish || '', size: s.size || '', role: roleOf(BYID[s.pet]), swim: canSwim(BYID[s.pet]) });
const specs = () => slots().map(specOf).filter(Boolean).map(withRole);

function defaultLoadout() {
  const want = ['Damage Dealer', 'Marksman', 'Artillery', 'Controller', 'Assassin'];
  return want.map(role => {
    const p = PETS.find(x => MODELS.has(x.id) && roleOf(x) === role) || PETS.find(x => roleOf(x) === role);
    return p ? { pet: p.id, finish: '', size: '' } : null;
  });
}
// Your best 5: one of each role first (fanciest first), then the fanciest of the rest.
function defaultMine() {
  const score = x => (x.tier || 0) + (x.pet.finish ? 2 : 0) + (x.pet.size ? 2 : 0) + (MODELS.has(x.pet.id) ? 1 : 0);
  const list = MYPETS.filter(x => BYID[x.pet.id]).sort((a, b) => score(b) - score(a)), out = [], roles = new Set();
  for (const x of list) { const r = roleOf(BYID[x.pet.id]); if (out.length < 5 && !roles.has(r)) { roles.add(r); out.push(x.uid); } }
  for (const x of list) if (out.length < 5 && !out.includes(x.uid)) out.push(x.uid);
  return out;
}

function renderAcct() {
  const el = $('acct');
  if (!BP) el.innerHTML = `<div class="acct warn">Couldn't load your Brawl Pets, so only practice games work right now.</div>`;
  else if (!BP.ME) el.innerHTML = `<div class="acct warn">To play for coins and eggs, open <a href="./">Brawl Pets</a> on this device and pick who's playing. Practice games work without it.</div>`;
  else if (!BP.dbUrl()) el.innerHTML = `<div class="acct warn">Hatch sync isn't set up, so only practice games work.</div>`;
  else {
    const eggs = BP.unopenedSiege();
    el.innerHTML = `<div class="acct"><span>Playing as <b>${esc(BP.player(BP.ME).name)}</b></span><span class="coin">🪙 <b>${fmtC(BP.coins())}</b></span>
      ${eggs ? `<a class="eggs" href="./#eggs">🥚 ${eggs} egg${eggs > 1 ? 's' : ''} to hatch</a>` : ''}</div>`;
  }
}

function renderSetup() {
  renderAcct();
  const lock = !!LOBBY, R = real();
  $('maps').innerHTML = Object.entries(S.MAPS).map(([k, m]) =>
    `<button class="choice${setup.map === k ? ' on' : ''}" data-map="${k}" ${lock && setup.map !== k ? 'disabled' : ''}><b>${esc(m.name)}</b><span>${esc(m.blurb || '')}</span></button>`).join('');
  $('modes').innerHTML = Object.entries(S.MODES).map(([k, m]) =>
    `<button class="choice${setup.mode === k ? ' on' : ''}" data-mode="${k}" ${lock && setup.mode !== k ? 'disabled' : ''}><b>${m.name}</b><span>${m.waves} waves · ${m.lives} lives${R ? ` · 🪙 ${ECON[k].fee}` : ''}</span></button>`).join('');
  const capped = R && clearsToday() >= DAILY_FULL;
  $('rwline').innerHTML = R ? `Clear ${S.MODES[setup.mode].name}: <b>${rewardText(setup.mode)}</b> each. Lose: some coins back for the waves you survived.${capped ? ` <em>You've cleared ${DAILY_FULL} today, so coin rewards are halved until tomorrow.</em>` : ''}` : '';
  $('rwline').hidden = !R;
  const ready = !!(LOBBY && LOBBY.lobby.data?.ready?.[ME]);
  $('loadout').innerHTML = [0, 1, 2, 3, 4].map(i => {
    const s = specOf(slots()[i]), p = s && BYID[s.pet];
    if (!p) return `<button class="slot empty" data-slot="${i}" ${ready ? 'disabled' : ''}>+</button>`;
    const role = roleOf(p), st = S.towerStats({ role, size: s.size, finish: s.finish });
    return `<button class="slot" data-slot="${i}" ${ready ? 'disabled' : ''}><img src="${thumb(p.id)}" alt=""><span class="nm">${esc(p.name)}</span>
      <span class="rl">${S.ROLES[role].icon} ${role} · $${st.cost}</span>${s.finish || s.size ? `<span class="vr">${esc([s.finish, s.size].filter(Boolean).join(' '))}</span>` : ''}
      ${MODELS.has(p.id) ? '<span class="m3">3D</span>' : ''}${canSwim(p) ? '<span class="m3 sw">🌊 Swims</span>' : ''}</button>`;
  }).join('');
  const n = specs().length, fee = ECON[setup.mode].fee, poor = R && BP.coins() < fee;
  $('play').hidden = lock;
  $('play').disabled = !n || poor;
  $('play').textContent = !R ? 'Play practice' : poor ? `Need 🪙 ${fmtC(fee - BP.coins())} more` : `Play solo · 🪙 ${fee}`;
  $('duo').hidden = lock || !R || !BP.PARTNER;
  $('duo').textContent = `Play with ${BP?.PARTNER ? BP.player(BP.PARTNER).name : ''}`;
  $('duo').disabled = !n || poor;
  $('prac').hidden = !online() || lock;
  $('practice').checked = !!setup.practice;
  $('lnote').textContent = R ? (MYPETS.length ? 'Your loadout is pets you own, with their real finish and size. Tap a slot to swap one.' : "You don't have any hatched pets yet. Hatch some in Brawl Pets first, or play practice.")
    : 'Practice: any pet, with any finish and size you like. Free, and no rewards.';
  renderLobby();
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-map]'), md = e.target.closest('[data-mode]'), sl = e.target.closest('[data-slot]');
  if (LOBBY && (m || md)) return;
  if (m) { setup.map = m.dataset.map; save(); renderSetup(); }
  if (md) { setup.mode = md.dataset.mode; save(); renderSetup(); }
  if (sl && !sl.disabled) openPicker(+sl.dataset.slot);
});

// Pet picker
let pickSlot = 0;
function openPicker(i) {
  pickSlot = i;
  const s = setup.loadout[i] || {};
  $('pk-title').textContent = `Slot ${i + 1}`;
  $('pk-finish').innerHTML = '<option value="">No finish</option>' + Object.entries(S.FINISHES).map(([f, v]) => `<option${s.finish === f ? ' selected' : ''} value="${f}">${f} – ${v.note}</option>`).join('');
  $('pk-size').innerHTML = '<option value="">Normal size</option>' + Object.entries(S.SIZES).map(([f, v]) => `<option${s.size === f ? ' selected' : ''} value="${f}">${f} – ${v.note}</option>`).join('');
  $('pk-var').hidden = real();
  $('pk-search').value = '';
  closeInfo(); drawPicker();
  $('picker').hidden = false;
}
function drawPicker() {
  const q = $('pk-search').value.trim().toLowerCase();
  const words = (p, extra = '') => (p.name + ' ' + roleOf(p) + ' ' + p.kind + ' ' + extra + (canSwim(p) ? ' swimmer swim water' : '')).toLowerCase();
  if (real()) {
    const cur = setup.mine[pickSlot], used = new Set(setup.mine.filter((u, i) => u && i !== pickSlot));
    const list = MYPETS.filter(x => BYID[x.pet.id] && !used.has(x.uid) && (!q || words(BYID[x.pet.id], `${x.pet.finish || ''} ${x.pet.size || ''}`).includes(q)))
      .sort((a, b) => roleOf(BYID[a.pet.id]).localeCompare(roleOf(BYID[b.pet.id])) || BYID[a.pet.id].name.localeCompare(BYID[b.pet.id].name));
    $('pk-grid').innerHTML = list.length ? `<div class="pkh">Your pets (${list.length})</div>` + list.map(x => {
      const p = BYID[x.pet.id], v = [x.pet.finish, x.pet.size].filter(Boolean).join(' ');
      return `<button class="pk${x.uid === cur ? ' on' : ''}" data-pick="${x.uid}"><img loading="lazy" src="${thumb(p.id)}" alt="">${esc(p.name)}<small>${S.ROLES[roleOf(p)].icon} ${roleOf(p)}${canSwim(p) ? ' · 🌊' : ''}</small>${v ? `<em>${esc(v)}</em>` : ''}</button>`;
    }).join('') : `<p class="note">${MYPETS.length ? 'No pets match.' : 'You don\'t have any hatched pets yet. Hatch some in Brawl Pets first.'}</p>`;
    return;
  }
  const cur = setup.loadout[pickSlot]?.pet;
  const list = PETS.filter(p => !q || words(p).includes(q));
  const card = p => `<button class="pk${p.id === cur ? ' on' : ''}" data-pick="${p.id}"><img loading="lazy" src="${thumb(p.id)}" alt="">${esc(p.name)}<small>${S.ROLES[roleOf(p)].icon} ${roleOf(p)}${canSwim(p) ? ' · 🌊' : ''}</small></button>`;
  const a = list.filter(p => MODELS.has(p.id)), b = list.filter(p => !MODELS.has(p.id));
  $('pk-grid').innerHTML = (a.length ? `<div class="pkh">With 3D models (${a.length})</div>` + a.map(card).join('') : '') +
    (b.length ? `<div class="pkh">Shown as standees until they get a model (${b.length})</div>` + b.map(card).join('') : '');
}
$('pk-search').addEventListener('input', drawPicker);
$('pk-close').onclick = () => { closeInfo(); $('picker').hidden = true; };
$('picker').addEventListener('click', e => {
  if (e.target === $('picker')) { $('picker').hidden = true; return; }
  if (e.target.closest('[data-use]')) {
    if (real()) setup.mine[pickSlot] = infoPet;
    else setup.loadout[pickSlot] = { pet: infoPet, finish: $('pk-finish').value, size: $('pk-size').value };
    save(); renderSetup(); closeInfo(); $('picker').hidden = true; return;
  }
  if (e.target.closest('[data-back]')) { closeInfo(); return; }
  const b = e.target.closest('[data-pick]'); if (!b) return;
  showInfo(b.dataset.pick);
});

let infoPet = null;
function closeInfo() { infoPet = null; $('pk-info').hidden = true; $('pk-info').innerHTML = ''; $('pk-grid').hidden = false; $('pk-search').hidden = false; }
// Pet card: what this pet does as a tower, with its finish and size. key = a pet id (practice) or a pet you own (uid).
function showInfo(key) {
  infoPet = key;
  const base = real() ? specOf(key) : { pet: key, finish: $('pk-finish').value, size: $('pk-size').value };
  const id = base.pet, p = BYID[id], role = roleOf(p), spec = { ...base, role, swim: canSwim(p) };
  const st = S.towerStats(spec, 0), mx = S.towerStats(spec, S.MAX_LEVEL), R = S.ROLES[role];
  let upTotal = 0; for (let l = 1; l <= S.MAX_LEVEL; l++) upTotal += S.upgradeCost(st.cost, l);
  const row = (lab, a, b) => `<div><span>${lab}</span><b>${a}</b><em>${lab === "Cost" ? b + " max" : "max " + b}</em></div>`;
  const fx = effectsList(spec, st);
  const vari = [spec.finish && `<li><b>${spec.finish}</b> ${esc(S.FINISHES[spec.finish].note)}</li>`, spec.size && `<li><b>${spec.size}</b> ${esc(S.SIZES[spec.size].note)}</li>`].filter(Boolean).join('');
  const hasModel = MODELS.has(id);
  $('pk-info').innerHTML = `<div class="pi">
    <div class="piart">${hasModel ? `<model-viewer src="art/models/${encodeURIComponent(id)}.glb" camera-controls disable-zoom auto-rotate rotation-per-second="40deg" interaction-prompt="none" camera-orbit="0deg 80deg auto" environment-image="neutral" shadow-intensity="0"></model-viewer>` : `<img src="art/pets/${encodeURIComponent(id)}.png" alt="">`}</div>
    <div class="pitop"><b class="lil">${esc(p.name)}</b><small>${KIND_NAME[p.kind] || p.kind}${hasModel ? ' · 3D' : ' · standee'}</small></div>
    <div class="pirole">${R.icon} <b>${role}</b> — ${esc(ROLE_DESC[role])}</div>
    <div class="pistats">${row('Cost', '$' + st.cost, '+$' + upTotal + ' to')}${row('Damage', fmt(st.dmg), fmt(mx.dmg))}${row('Range', st.range.toFixed(1), mx.range.toFixed(1))}${row('Speed', st.rate.toFixed(2) + '/s', mx.rate.toFixed(2) + '/s')}</div>
    <div class="pifx">${fx.map(f => `<span>${esc(f)}</span>`).join('')}</div>
    ${vari ? `<ul class="pivar">${vari}</ul>` : ''}
    <div class="piab"><button class="alt2" data-back>Back</button><button class="go small" data-use>Use in slot ${pickSlot + 1}</button></div></div>`;
  $('pk-info').hidden = false; $('pk-grid').hidden = true; $('pk-search').hidden = true;
  if (hasModel) loadModelViewer();
}
['pk-finish', 'pk-size'].forEach(id => $(id).addEventListener('change', () => {
  const s = setup.loadout[pickSlot];
  if (infoPet) showInfo(infoPet);
  if (!s) return;
  s.finish = $('pk-finish').value; s.size = $('pk-size').value; save(); renderSetup();
}));

// ---------- duo lobby ----------
// The host makes /siegelobby/<id>; the other player sees an invite and joins. Both pick pets and tap Ready (which
// checks they can pay); when both are ready the host writes "go" with the seed and both games start together.
let LOBBY = null;   // { lobby, host, started, going }
async function hostLobby() {
  const id = `b${Date.now()}-5`, lb = new Lobby(BP.dbUrl(), id, ME);
  try { await lb.put('', { host: ME, map: setup.map, mode: setup.mode, t: new Date().toISOString() }); }
  catch (e) { alert(dbErr(e)); return; }
  await enterLobby(lb, true);
}
async function joinLobby(id) {
  const lb = new Lobby(BP.dbUrl(), id, ME);
  try { await lb.put('guest', ME); } catch (e) { alert(dbErr(e)); pollInvites(); return; }
  await enterLobby(lb, false);
}
async function enterLobby(lb, host) {
  LOBBY = { lobby: lb, host, started: false, going: false };
  showInvite(null);
  lb.onChange = d => onLobby(d);
  try { await lb.open(); } catch (e) { LOBBY = null; alert(dbErr(e)); }
  renderSetup();
}
function onLobby(d) {
  if (!LOBBY) return;
  if (LOBBY.started) { if (NET) netUpdate(d); return; }
  if (!d) { closeLobby('The lobby was closed.'); return; }
  if (!LOBBY.host && d.map && S.MAPS[d.map] && S.MODES[d.mode]) { setup.map = d.map; setup.mode = d.mode; }
  const other = LOBBY.host ? d.guest : d.host;
  if (other && d.left?.[other] !== undefined) { closeLobby(`${nameOfKey(other)} left the lobby.`); return; }
  if (d.go) { startDuo(d); return; }
  if (LOBBY.host && d.guest && d.ready?.[d.host] && d.ready?.[d.guest] && !LOBBY.going) {
    LOBBY.going = true;
    LOBBY.lobby.put('go', { seed: Math.floor(Math.random() * 2147483646) + 1, t: new Date().toISOString() })
      .catch(e => { if (LOBBY) LOBBY.going = false; alert(dbErr(e)); });
  }
  renderSetup();
}
function closeLobby(msg) {
  const L = LOBBY; LOBBY = null; L?.lobby.close();
  renderSetup();
  if (msg) setupMsg(msg);
}
async function leaveLobby() {
  const L = LOBBY; if (!L) return;
  LOBBY = null; L.lobby.close(); renderSetup();
  if (L.host) await L.lobby.remove().catch(() => {}); else await L.lobby.put(`left/${ME}`, 0).catch(() => {});
}
async function toggleReady() {
  const d = LOBBY.lobby.data || {};
  if (d.ready?.[ME]) { await LOBBY.lobby.put(`ready/${ME}`, null).catch(e => alert(dbErr(e))); return; }
  const sp = specs(), fee = ECON[d.mode || setup.mode].fee;
  if (!sp.length) { alert('Pick at least one pet first.'); return; }
  await BP.sync(); renderAcct();
  if (BP.coins() < fee) { alert(`You need 🪙 ${fee} to play this.`); return; }
  await LOBBY.lobby.put(`ready/${ME}`, encodeLoadout(sp)).catch(e => alert(dbErr(e)));
}
function renderLobby() {
  const el = $('lobby');
  if (!LOBBY) { el.hidden = true; el.innerHTML = ''; return; }
  const d = LOBBY.lobby.data || {}, other = LOBBY.host ? d.guest : d.host, mode = d.mode || setup.mode, map = d.map || setup.map;
  const otherName = other ? nameOfKey(other) : BP.player(BP.PARTNER)?.name || 'Your partner';
  const st = k => !k ? '<em>not here yet</em>' : d.ready?.[k] ? '<b class="ok">✓ Ready</b>' : '<em>picking pets…</em>';
  el.innerHTML = `<div class="lobbox"><div class="lbh"><b>🤝 Duo lobby</b><span>${esc(S.MAPS[map]?.name)} · ${S.MODES[mode]?.name} · 🪙 ${ECON[mode].fee} each</span></div>
    <div class="lbp"><div><b>${esc(nameOfKey(ME))}</b> <small>you</small>${st(ME)}</div><div><b>${esc(otherName)}</b>${st(other)}</div></div>
    <p class="note">${!other ? `Waiting for ${esc(otherName)} to open Pet Siege and tap Join.` : `Starts when you're both ready. Shared lives; you each have your own cash and pets. Pests have double health.`}</p>
    <div class="row"><button class="go small" id="lb-ready">${d.ready?.[ME] ? 'Not ready' : `Ready · 🪙 ${ECON[mode].fee}`}</button><button class="alt" id="lb-leave">Leave lobby</button></div></div>`;
  el.hidden = false;
  $('lb-ready').onclick = toggleReady; $('lb-leave').onclick = leaveLobby;
}
// Invites: the other player's newest open lobby (checked every few seconds on the setup screen).
async function pollInvites() {
  if (!online() || LOBBY || G || setup.practice || document.hidden) { if (!online() || LOBBY || G || setup.practice) showInvite(null); return; }
  try {
    const list = await listLobbies(BP.dbUrl()), pk = partnerKey(), now = Date.now();
    showInvite(list.find(l => l.host === pk && !l.guest && !l.go && now - Date.parse(l.t) < 30 * 60e3) || null);
  } catch { showInvite(null); }
}
function showInvite(l) {
  const el = $('invite');
  if (!l || LOBBY || G) { el.hidden = true; el.innerHTML = ''; return; }
  el.innerHTML = `<div class="invite"><span>🤝 <b>${esc(nameOfKey(l.host))}</b> invited you: ${esc(S.MAPS[l.map]?.name || l.map)} · ${esc(S.MODES[l.mode]?.name || l.mode)} · 🪙 ${ECON[l.mode]?.fee ?? '?'} each</span><button class="go small" data-join="${esc(l.id)}">Join</button></div>`;
  el.hidden = false;
}
$('invite').addEventListener('click', e => { const b = e.target.closest('[data-join]'); if (b) { b.disabled = true; joinLobby(b.dataset.join); } });
let msgT;
function setupMsg(text) { const el = $('smsg'); el.textContent = text; el.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { el.hidden = true; }, 6000); }

// ---------- 3D ----------
const loader = new GLTFLoader();
const modelCache = {};
function loadModel(id) {
  if (!modelCache[id]) modelCache[id] = new Promise(res => loader.load(`art/models/${encodeURIComponent(id)}.glb`, g => res(g.scene), undefined, () => res(null)));
  return modelCache[id];
}
const texLoader = new THREE.TextureLoader();

let hemiLight, sunLight, renderer, scene, camera, controls, board, raycaster = new THREE.Raycaster(), groundPlane;
let G = null, speed = 1, paused = false, acc = 0, last = 0;
let towerObjs = new Map(), enemyObjs = new Map(), fx = [], selected = null, placing = -1, ghost = null, hoverCell = null;
let bossPetId = null, specsUI = [];

function initThree() {
  const cv = $('cv');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1438);
  scene.fog = new THREE.Fog(0x1a1438, 30, 60);
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  controls = new OrbitControls(camera, cv);
  controls.enableDamping = true; controls.minDistance = 7; controls.maxDistance = 32;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.15; controls.screenSpacePanning = false;
  hemiLight = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a55, 1.4); scene.add(hemiLight);
  const sun = sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-8, 16, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
  scene.add(sun);
  addEventListener('resize', resize);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  frameCamera();
}

// Rippling water: two shades and light streaks, scrolled every frame.
function waterMat([deep, light]) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), d = new THREE.Color(deep), l = new THREE.Color(light);
  x.fillStyle = '#' + d.getHexString(); x.fillRect(0, 0, 128, 128);
  let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.strokeStyle = '#' + l.getHexString(); x.lineCap = 'round';
  for (let i = 0; i < 26; i++) { x.globalAlpha = .25 + r() * .45; x.lineWidth = 1.5 + r() * 2; const px = r() * 128, py = r() * 128; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 8, py - 4, px + 18 + r() * 10, py); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: .08, metalness: .15, transparent: true, opacity: .92, emissive: deep, emissiveIntensity: .15 });
}
let curTheme = null;
// Board: grid in sim coordinates, shifted so the map's centre is the world origin.
let ambientUpd = null, spinners = [];
function buildBoard() {
  if (board) scene.remove(board);
  board = new THREE.Group();
  const { w, h } = G, MAP = S.MAPS[G.map], T = curTheme = THEMES[MAP.theme] || THEMES.meadow;
  board.position.set(-w / 2, 0, -h / 2);
  scene.add(board);
  // Sky and light.
  scene.background = new THREE.Color(T.sky); scene.fog = new THREE.Fog(T.sky, T.fogNear, T.fogFar);
  hemiLight.color.set(T.hemi[0]); hemiLight.groundColor.set(T.hemi[1]); hemiLight.intensity = T.hemi[2];
  sunLight.color.set(T.sun[0]); sunLight.intensity = T.sun[1];
  // Ground block: themed top, plain sides.
  const top = new THREE.MeshStandardMaterial({ map: T.ground(w, h) }), side = new THREE.MeshStandardMaterial({ color: T.side });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, h), [side, side, top, side, side, side]);
  ground.position.set(w / 2, -0.2, h / 2); ground.receiveShadow = true; board.add(ground);
  groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  if (T.outer != null) {
    const outer = new THREE.Mesh(new THREE.CircleGeometry(42, 48), new THREE.MeshStandardMaterial({ color: T.outer }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(w / 2, -0.41, h / 2); outer.receiveShadow = true; board.add(outer);
  }
  // Lava cells (can't build there), sunk a little below the ground.
  T._lava = G.lava.size && T.lava ? T.lava() : null;
  // Water cells (swimmers only), sunk a little, with the theme's floating bits.
  T._water = G.water.size ? waterMat(T.water || [0x3aa0d8, 0x7fd0f5]) : null;
  const wrnd = S.makeRng(hash(G.map + 'w'));
  for (const k of G.water) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), T._water);
    m.position.set(cx + 0.5, -0.015, cz + 0.5); m.receiveShadow = true; board.add(m);
    if (T.waterDecor && wrnd() < 0.45) { const d = T.waterDecor(wrnd); d.position.set(cx + 0.2 + wrnd() * 0.6, 0.02, cz + 0.2 + wrnd() * 0.6); board.add(d); }
  }
  for (const k of G.lava) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), T._lava || new THREE.MeshStandardMaterial({ color: 0xff5a00, emissive: 0xff4a00 }));
    m.position.set(cx + 0.5, 0.0, cz + 0.5); board.add(m);
  }
  // Scenery around the board (kept off the board and, on islands, on the beach).
  const rnd = S.makeRng(hash(G.map));
  spinners = [];
  let placed = 0;
  for (let i = 0; placed < (T.decorCount || 60) && i < 600; i++) {
    let tx, tz;
    if (T.decorMaxR) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()); tx = w / 2 + Math.cos(a) * r * (w / 2 + T.decorMaxR - 0.8); tz = h / 2 + Math.sin(a) * r * (h / 2 + T.decorMaxR - 0.8); }
    else { const a = rnd() * Math.PI * 2, r = Math.max(w, h) * 0.62 + rnd() * 10; tx = w / 2 + Math.cos(a) * r * (w / Math.max(w, h) + 0.15); tz = h / 2 + Math.sin(a) * r * (h / Math.max(w, h) + 0.25); }
    if (tx > -1.4 && tx < w + 1.4 && tz > -1.4 && tz < h + 1.4) continue;
    if (T.decorMaxR && (tz > h + 0.6 || tx > w + 0.6)) continue;   // keep the camera side of small islands clear
    const d = T.decor(rnd, placed++); if (!d) continue;
    d.position.set(tx, T.decorMaxR ? -0.22 : 0, tz); board.add(d);
    if (d.userData.spin) spinners.push(d);
  }
  // Path tiles.
  const tile = new THREE.BoxGeometry(1, 0.1, 1), pathMat = T.path();
  for (const k of G.cells) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(tile, pathMat(cx, cz));
    m.position.set(cx + 0.5, 0.01, cz + 0.5); m.receiveShadow = true; board.add(m);
  }
  // A burrow at the start of every lane, the den at the end.
  const starts = new Set();
  for (const p of G.paths) {
    const s0 = p.segs[0], key = s0.ax + ',' + s0.az; if (starts.has(key)) continue; starts.add(key);
    const b = T.burrow(); b.position.set(s0.ax, 0, s0.az); board.add(b);
  }
  const sN = G.paths[0].segs[G.paths[0].segs.length - 1];
  const den = T.den();
  const inside = sN.bx > 0 && sN.bx < w && sN.bz > 0 && sN.bz < h;
  den.position.set(sN.bx + (inside ? 0 : 0.2), 0, sN.bz); den.rotation.y = Math.atan2(sN.ax - sN.bx, sN.az - sN.bz) + Math.PI;
  if (inside) den.position.add(new THREE.Vector3(sN.bx - sN.ax, 0, sN.bz - sN.az).normalize().multiplyScalar(0.3));
  board.add(den);
  ambientUpd = T.ambient ? T.ambient(board, w, h, T) : null;
  frameCamera();
}
// Fit the whole board on screen. Tall (phone) screens look along the board's long side.
function frameCamera() {
  if (!G || !camera) return;
  const aspect = innerWidth / innerHeight, tall = aspect < 0.9, polar = 0.72;
  const across = tall ? G.h + 1.2 : G.w + 3, deep = (tall ? G.w : G.h) + 2;
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(vf) * aspect);
  const dist = Math.max((across / 2) / Math.tan(hf), (deep * Math.cos(polar) * 0.62) / Math.tan(vf)) * 1.04;
  const dir = tall ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  controls.target.set(0, 0, 0);
  camera.position.copy(dir.multiplyScalar(Math.sin(polar) * dist)).setY(Math.cos(polar) * dist);
  controls.maxDistance = dist * 1.6; controls.update();
  if (scene.fog) { const T = THEMES[S.MAPS[G.map].theme] || THEMES.meadow; scene.fog.near = Math.max(T.fogNear, dist * 1.15); scene.fog.far = Math.max(T.fogFar, dist * 2.4); }
}

// ---------- towers ----------
const pedGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.14, 24);
const ringGeo = new THREE.TorusGeometry(0.44, 0.035, 8, 32);
function rangeRing(r, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.05, r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.06;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.055;
  const g = new THREE.Group(); g.add(m, fill); return g;
}
function sizeHeight(spec, pet) {
  let h = pet?.kind === 'kaiju' ? 1.7 : 1.3;
  h *= { Huge: 1.2, Tiny: 0.75, Titanic: 1.45, Mini: 0.6 }[spec.size] || 1;
  return h;
}
function fitModel(src, height, maxW) {
  const m = src.clone(true);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
  let s = height / (size.y || 1);
  if (Math.max(size.x, size.z) * s > maxW) s = maxW / Math.max(size.x, size.z);
  m.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const wrap = new THREE.Group(); wrap.add(m); return wrap;
}
function standee(petId, height) {
  const g = new THREE.Group();
  const tex = texLoader.load(thumb(petId)); tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(height, height), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
  card.position.y = height / 2 + 0.05; card.castShadow = true;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a3366 }));
  g.add(card, stand); g.userData.billboard = true; return g;
}
function makeTowerVisual(spec, forGhost = false) {
  const pet = BYID[spec.pet];
  const root = new THREE.Group();
  const kc = KIND_COLOR[pet?.kind] ?? 0x4dc3ff;
  const ped = new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({ color: 0x2c2552, roughness: .6, transparent: forGhost, opacity: forGhost ? .6 : 1 }));
  ped.position.y = 0.07; ped.receiveShadow = true; ped.castShadow = !forGhost;
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: kc, emissive: kc, emissiveIntensity: .6 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.14;
  root.add(ped, ring);
  if (spec.finish && S.FINISHES[spec.finish]) {
    const fc = S.FINISHES[spec.finish].color;
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: fc }));
    glow.rotation.x = Math.PI / 2; glow.position.y = 0.16; root.add(glow);
    root.userData.glow = glow;
  }
  const body = new THREE.Group(); body.position.y = 0.14; root.add(body);
  root.userData.body = body;
  const h = sizeHeight(spec, pet);
  if (MODELS.has(spec.pet)) {
    loadModel(spec.pet).then(src => {
      const v = src ? fitModel(src, h, 1.15 * (h / 1.0)) : standee(spec.pet, h);
      if (forGhost) v.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .55; } });
      body.add(v); if (v.userData.billboard) root.userData.billboard = v;
    });
  } else {
    const v = standee(spec.pet, h * 0.95); body.add(v); root.userData.billboard = v;
  }
  return root;
}

// ---------- pests ----------
const PEST_LOOK = {
  grub:    { color: 0x8fd14f, body: [0.32, 0.26, 0.42] },
  skitter: { color: 0xff6b4a, body: [0.2, 0.17, 0.24], legs: 1 },
  beetle:  { color: 0x3b3f8f, body: [0.36, 0.3, 0.4], shell: 0x262a66 },
  ghost:   { color: 0xe8e4ff, body: [0.28, 0.26, 0.3], wings: 0xffffff, ghost: 1 },
  glow:    { color: 0xffe14a, body: [0.3, 0.26, 0.46], emissive: 1 },
  mom:     { color: 0xc04bd6, body: [0.5, 0.42, 0.56], legs: 1 },
  gremlin: { color: 0x5be0c0, body: [0.26, 0.24, 0.28], wings: 0x2e8c78, ears: 1 },
  boss:    { color: 0x4a2a7a, body: [0.9, 0.8, 0.95], ears: 1, emissive: 0 },
};
// Animated Meshy pests (docs/siege/pests/<type>.glb, made by engine/siege_pests.py). Length = nose to tail on the board.
// If a file is missing the code-built pest below is used instead.
const PEST_GLB = { grub: 0.62, skitter: 0.5, beetle: 0.7, ghost: 0.66, glow: 0.72, mom: 1.0, gremlin: 0.8 };
// The Ghostmoth was rigged with their wingspan squashed to 40% (so Meshy laid the spine front to back);
// stretch them back out sideways here.
const PEST_WIDEN = { ghost: 2.5 };
const pestGlb = {};   // type -> { scene, clip } once loaded, null if missing
function loadPests() {
  return Promise.all(Object.keys(PEST_GLB).map(t => t in pestGlb ? null : new Promise(res => loader.load(`siege/pests/${t}.glb?v=5`,
    g => { pestGlb[t] = { scene: g.scene, clip: g.animations[0] || null }; res(); }, undefined, () => { pestGlb[t] = null; res(); }))));
}
function glbPest(type) {
  const src = pestGlb[type]; if (!src) return null;
  const m = cloneSkinned(src.scene);
  const flap = type === 'gremlin' && !src.clip ? { value: 0 } : null, beat = { value: Math.random() };   // unrigged flyer: wings hinged in the shader
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); o.userData.own = 1;
    if (flap) flapMaterial(o.material, o.geometry, flap, beat);
    if (type === 'ghost') { o.material.transparent = true; o.material.opacity = .6; o.material.depthWrite = false; }} });
  // Size by the rest pose: longest flat side = the pest's length, feet on the ground.
  const wx = PEST_WIDEN[type] || 1; m.scale.set(wx, 1, 1);
  const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
  const k = PEST_GLB[type] / (Math.max(size.x, size.z) || 1); m.scale.set(wx * k, k, k);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const wrap = new THREE.Group(); wrap.add(m);
  let mixer = null;
  if (src.clip) { mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(src.clip); a.time = Math.random() * src.clip.duration; a.play(); }
  return { obj: wrap, mixer, flap, beat, height: b2.max.y - b2.min.y };
}
const sphere = new THREE.SphereGeometry(1, 20, 14);
const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }), eyeB = new THREE.MeshStandardMaterial({ color: 0x111111 });
const pestMats = {};
function pestMat(type) {
  if (!pestMats[type]) {
    const L = PEST_LOOK[type];
    pestMats[type] = new THREE.MeshStandardMaterial({ color: L.color, roughness: .55, emissive: L.emissive ? L.color : 0x000000, emissiveIntensity: L.emissive ? .55 : 0,
      transparent: !!L.ghost, opacity: L.ghost ? .55 : 1 });
  }
  return pestMats[type];
}
function makePest(e) {
  const L = PEST_LOOK[e.type], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  let [rx, ry, rz] = L.body;
  const gp = e.type !== 'boss' && glbPest(e.type);
  if (gp) { body.add(gp.obj); g.userData.mixer = gp.mixer; g.userData.flap = gp.flap; g.userData.beatU = gp.beat; g.userData.beat = gp.beat.value; g.userData.glb = 1; ry = gp.height / 2; }
  else {
  const b = new THREE.Mesh(sphere, pestMat(e.type)); b.scale.set(rx, ry, rz); b.position.y = ry; b.castShadow = true; body.add(b);
  if (L.shell) { const sh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: L.shell, roughness: .25, metalness: .3 })); sh.scale.set(rx * 1.08, ry * 0.8, rz * 1.02); sh.position.set(0, ry * 1.25, -rz * 0.12); body.add(sh); }
  for (const s of [-1, 1]) {
    const ew = new THREE.Mesh(sphere, eyeW); ew.scale.setScalar(rx * 0.32); ew.position.set(s * rx * 0.38, ry * 1.35, rz * 0.72); body.add(ew);
    const eb = new THREE.Mesh(sphere, eyeB); eb.scale.setScalar(rx * 0.16); eb.position.set(s * rx * 0.38, ry * 1.37, rz * 0.72 + rx * 0.22); body.add(eb);
    if (L.legs) for (const z of [-0.5, 0, 0.5]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, rx * 0.9), eyeB); lg.rotation.z = s * 1.1; lg.position.set(s * rx * 0.95, ry * 0.4, z * rz); body.add(lg); }
    if (L.wings) { const w = new THREE.Mesh(new THREE.CircleGeometry(rx * 0.95, 16), new THREE.MeshStandardMaterial({ color: L.wings, transparent: true, opacity: .55, side: THREE.DoubleSide })); w.position.set(s * rx * 0.95, ry * 1.45, -rz * 0.2); w.rotation.set(0, s * 0.4, s * 0.5); body.add(w); g.userData.wings = (g.userData.wings || []).concat(w); }
    if (L.ears) { const ear = new THREE.Mesh(new THREE.ConeGeometry(rx * 0.22, rx * 0.6, 6), pestMat(e.type)); ear.position.set(s * rx * 0.55, ry * 1.95, 0); ear.rotation.z = -s * 0.4; body.add(ear); }
  }
  }
  if (e.type === 'boss') {
    g.userData.bossCode = body;
    if (bossPetId) loadModel(bossPetId).then(src => {
      if (!src || !g.parent) return;
      const v = fitModel(src, 2.2, 2.4);
      v.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(0x9a70ff)); o.material.emissive = new THREE.Color(0x3a0a6a); o.material.emissiveIntensity = .6; } });
      body.clear(); body.add(v);
    });
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), new THREE.MeshBasicMaterial({ color: 0x9b5cff, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }));
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.05; g.add(aura); g.userData.aura = aura;
  }
  // Health bar (billboard).
  const hb = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.08), new THREE.MeshBasicMaterial({ color: 0x1b1530, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.06), new THREE.MeshBasicMaterial({ color: e.type === 'boss' ? 0xc49bff : 0x5fe39a, depthTest: false }));
  fg.position.z = 0.001; bg.renderOrder = 5; fg.renderOrder = 6; hb.add(bg, fg);
  hb.position.y = (e.type === 'boss' ? 2.6 : ry * 2 + 0.35); hb.scale.setScalar(e.type === 'boss' ? 2.2 : 1); hb.visible = false;
  g.add(hb); g.userData.hb = hb; g.userData.fg = fg;
  g.userData.phase = (e.id * 1.7) % 6.28;
  board.add(g);
  return g;
}

// ---------- effects ----------
const fxSphere = new THREE.SphereGeometry(0.07, 8, 6);
const confettiGeo = new THREE.BoxGeometry(0.07, 0.07, 0.02);
const CONF = [0xff6b7a, 0xffc93c, 0x4dc3ff, 0x5fe39a, 0xb57bff, 0xff7ad9];
function addFx(o) { fx.push(o); board.add(o.mesh); }
function shotFx(from, to, color) {
  const m = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color }));
  addFx({ mesh: m, t: 0, dur: 0.14, upd(f) { m.position.lerpVectors(from, to, f); m.position.y += Math.sin(f * Math.PI) * 0.25; } });
}
function ringFx(x, z, r, color, dur = 0.35) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.1, z);
  addFx({ mesh: m, t: 0, dur, upd(f) { m.scale.setScalar(Math.max(0.01, r * f)); m.material.opacity = 0.8 * (1 - f); } });
}
function zapFx(a, b) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, new THREE.Vector3((a.x + b.x) / 2 + .15, a.y + .2, (a.z + b.z) / 2 - .1), b]);
  const m = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe14a }));
  addFx({ mesh: m, t: 0, dur: 0.12, upd() {} });
}
function popFx(x, z, big) {
  for (let i = 0; i < (big ? 60 : 14); i++) {
    const m = new THREE.Mesh(confettiGeo, new THREE.MeshBasicMaterial({ color: CONF[i % CONF.length], side: THREE.DoubleSide }));
    const v = new THREE.Vector3((Math.random() - .5) * 2.4, 2 + Math.random() * 2.2, (Math.random() - .5) * 2.4).multiplyScalar(big ? 1.6 : 1);
    m.position.set(x, 0.3, z);
    const spin = new THREE.Vector3(Math.random() * 12, Math.random() * 12, 0);
    addFx({ mesh: m, t: 0, dur: 0.9, last: 0, upd(f) {
      const dt = (f - this.last) * this.dur; this.last = f;
      v.y -= 9 * dt; m.position.addScaledVector(v, dt); if (m.position.y < 0.05) { m.position.y = 0.05; v.multiplyScalar(0.5); }
      m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.material.transparent = true; m.material.opacity = 1 - Math.max(0, f - .6) / .4;
    } });
  }
}
const floatTxt = (text, x, z, color = '#ffc93c') => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const ctx = c.getContext('2d'); ctx.font = '32px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.strokeText(text, 64, 36); ctx.fillStyle = color; ctx.fillText(text, 64, 36);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sp.scale.set(1, 0.38, 1); sp.position.set(x, 1, z); sp.renderOrder = 9;
  addFx({ mesh: sp, t: 0, dur: 0.9, upd(f) { sp.position.y = 1 + f * 0.8; sp.material.opacity = 1 - f; } });
};

// ---------- game flow ----------
// ---------- starting a game ----------
let NET = null, RUN = null;   // NET: co-op lockstep (duo games); RUN: { id, mode, paid } for a game played for coins
const meP = () => G.players.find(p => p.id === ME) || G.players[0];

// Pay the entry fee: saves the run, so the fee comes off your balance. Returns the run id, or null.
async function payFee(mode, map, duo) {
  const fee = ECON[mode].fee, id = `b${Date.now()}-6`;
  try {
    await BP.sync();
    if (BP.coins() < fee) throw new Error('poor');
    const r = await fetch(`${BP.dbUrl()}/siege/${ME}/${id}.json`, { method: 'PUT',
      body: JSON.stringify({ map, mode, fee, t: new Date().toISOString(), ...(duo ? { duo } : {}) }) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
    BP.sync().then(renderAcct, () => {});
    return id;
  } catch (e) { alert(dbErr(e)); return null; }
}
async function playSolo() {
  const sp = specs(); if (!sp.length) return;
  let run = null;
  if (real()) {
    $('play').disabled = true;
    run = await payFee(setup.mode, setup.map, '');
    $('play').disabled = false;
    if (!run) return;
  }
  startGame({ map: setup.map, mode: setup.mode, seed: (Date.now() & 0x7fffffff) || 1, players: [{ id: ME, name: 'You', loadout: sp }], run });
}
async function startDuo(d) {
  if (LOBBY.started) return;
  LOBBY.started = true;
  const other = LOBBY.host ? d.guest : d.host;
  const players = [d.host, d.guest].map(k => ({ id: k, name: nameOfKey(k), loadout: decodeLoadout(d.ready[k]).filter(s => BYID[s.pet]).map(withRole) }));
  NET = new Lockstep(LOBBY.lobby, ME, other, { tps: S.TPS, isHost: LOBBY.host });
  const run = await payFee(d.mode, d.map, LOBBY.lobby.id);
  if (!run) { await NET.leave(); NET = null; closeLobby(); return; }
  startGame({ map: d.map, mode: d.mode, seed: d.go.seed, players, run });
  netUpdate(LOBBY.lobby.data);
}
function startGame({ map, mode, seed, players, run }) {
  bossPetId = pickBossPet();
  G = S.newGame({ map, mode, seed, players });
  RUN = run ? { id: run, mode, paid: null } : null;
  specsUI = meP().loadout;
  $('setup').hidden = true; $('game').hidden = false; $('endbox').hidden = true; $('netwait').hidden = true;
  $('pause').hidden = !!NET;
  if (!renderer) initThree();
  resize();
  for (const o of towerObjs.values()) o.removeFromParent();
  towerObjs.clear(); enemyObjs.clear(); fx = []; selected = null; placing = -1; speed = 1; paused = false; ghost = null; selRing = null; acc = 0;
  buildBoard();
  // Preload loadout models so placing is instant.
  const all = players.flatMap(p => p.loadout);
  Promise.all(all.filter(s => MODELS.has(s.pet)).map(s => loadModel(s.pet)).concat(bossPetId ? [loadModel(bossPetId)] : [], [loadPests()])).then(() => { $('loading').hidden = true; });
  setTimeout(() => { $('loading').hidden = true; }, 8000);
  $('loading').hidden = false;
  drawHotbar(); drawHud(); drawPanel();
  last = performance.now();
  if (!looping) { looping = true; raf(frame); }
}

// A move from this player. Solo: runs now. Duo: checked here, then sent to run on a tick both browsers agree on.
function cmd(c) {
  if (NET) {
    const me = meP();
    let ok = G.phase !== 'won' && G.phase !== 'lost';
    if (c.t === 'place') {
      const spec = me.loadout[c.slot];
      ok = ok && !!spec && S.canPlace(G, c.cx, c.cz, spec) && me.cash >= S.towerStats(spec, 0).cost;
      if (ok) ringFx(c.cx + 0.5, c.cz + 0.5, 0.6, 0x4dc3ff, 0.6);
    }
    if (ok) NET.send(c, G.tick, speed);
    return ok;
  }
  const ok = S.apply(G, { p: ME, ...c });
  handleEvents(); drawHud(); drawHotbar(); drawPanel();
  return ok;
}
function runCmd(c) { if (c.t === 'speed') speed = c.v; else S.apply(G, c); }

// ---------- co-op ----------
let snapAt = 0, goneTold = false;
function netUpdate(d) {
  if (!NET || !G) return;
  NET.update(d);
  if (!d) return;
  // a split: the host sends its whole game, the guest takes it
  if (NET.isHost && NET.split(d) && performance.now() - snapAt > 3000) {
    snapAt = performance.now();
    NET.lobby.put('snap', `${G.tick}|${S.snapshot(G)}`).catch(() => {});
  }
  if (!NET.isHost && d.snap && d.snap !== NET.snapSeen) {
    const first = NET.snapSeen === '';
    NET.snapSeen = d.snap;
    if (!first || G.tick > 0) {
      const i = d.snap.indexOf('|');
      S.restore(G, d.snap.slice(i + 1)); NET.myHashes.clear(); rebuildTowers(); acc = 0;
    }
  }
}
function rebuildTowers() {
  for (const o of towerObjs.values()) o.removeFromParent();
  towerObjs.clear();
  for (const t of G.towers) {
    const o = makeTowerVisual(t.spec); o.position.set(t.x, 0, t.z); o.userData.t = t; o.userData.hop = 0; o.userData.lvl = t.level;
    board.add(o); towerObjs.set(t.id, o);
  }
  selected = null; drawPanel(); updateSelRing(); drawHud(); drawHotbar();
}
function netStatus() {
  const el = $('netwait'), other = nameOfKey(NET.other);
  if (NET.kicked) { G.phase = 'lost'; showEnd('lost', `You lost connection, so ${esc(other)} kept playing without you.`); return; }
  if (NET.gone !== null && !goneTold) { goneTold = true; toast(`${other} left`, 'Their pets stay. Keep going!'); }
  const w = !NET.canStep(G.tick) ? NET.waitingFor() : 0;
  if (w < 2500) { el.hidden = true; return; }
  const html = `Waiting for ${esc(other)}…${w > 15000 ? ' <button class="go small" id="dropbtn">Keep playing solo</button>' : ''}`;
  if (el._html !== html) { el._html = html; el.innerHTML = html; const b = $('dropbtn'); if (b) b.onclick = () => NET.dropOther(); }
  el.hidden = false;
}

function handleEvents() {
  for (const ev of G.events) {
    if (ev.e === 'place') {
      const t = G.towers.find(x => x.id === ev.id); if (!t) continue;
      const o = makeTowerVisual(t.spec); o.position.set(t.x, 0, t.z); o.userData.t = t; o.userData.hop = 0;
      board.add(o); towerObjs.set(t.id, o); ringFx(t.x, t.z, 0.8, 0xffffff, 0.3);
    } else if (ev.e === 'sell') {
      const o = towerObjs.get(ev.id); if (o) { popFx(o.position.x, o.position.z, false); o.removeFromParent(); towerObjs.delete(ev.id); }
      if (selected === ev.id) selected = null;
    } else if (ev.e === 'upgrade') {
      const o = towerObjs.get(ev.id); if (o) { ringFx(o.position.x, o.position.z, 1, 0xffc93c, 0.4); o.userData.lvl = (G.towers.find(x => x.id === ev.id) || {}).level; }
    } else if (ev.e === 'shot') {
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0;
      const spec = o.userData.t.spec;
      const color = S.FINISHES[spec.finish]?.color ?? (KIND_COLOR[BYID[spec.pet]?.kind] || 0xffffff);
      shotFx(new THREE.Vector3(o.position.x, 0.8, o.position.z), new THREE.Vector3(ev.x, 0.3, ev.z), color);
      if (ev.splash) ringFx(ev.x, ev.z, ev.splash, color, 0.3);
    } else if (ev.e === 'stomp' || ev.e === 'pulse') {
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.hop = 1;
      ringFx(o.position.x, o.position.z, ev.r, ev.e === 'pulse' ? 0x9fe3ff : 0xffb36b, 0.4);
    } else if (ev.e === 'burst') ringFx(ev.x, ev.z, 0.9, ev.color, 0.3);
    else if (ev.e === 'zap') {
      const a = enemyObjs.get(ev.from), b = enemyObjs.get(ev.to);
      if (a && b) zapFx(a.position.clone().setY(0.3), b.position.clone().setY(0.3));
    } else if (ev.e === 'crit') {
      const o = enemyObjs.get(ev.id); if (o) floatTxt('CRIT', o.position.x, o.position.z, '#3dff9a');
    } else if (ev.e === 'pop') {
      const o = enemyObjs.get(ev.id);
      if (o) { popFx(o.position.x, o.position.z, ev.type === 'boss'); floatTxt('+' + S.PESTS[ev.type].cash, o.position.x, o.position.z); }
    } else if (ev.e === 'leak') {
      flashLives();
    } else if (ev.e === 'wave') {
      const boss = G.spawns.some(s => s.type === 'boss');
      toast(`Wave ${ev.wave}`, boss ? `Boss: Corrupted ${BYID[bossPetId]?.name || 'Pest King'}` : '', boss);
    } else if (ev.e === 'cleared') {
      toast(`Wave ${ev.wave} cleared`, `+$${ev.bonus}`);
    } else if (ev.e === 'won' || ev.e === 'lost') showEnd(ev.e);
  }
  G.events.length = 0;
}

let toastT;
function toast(a, b = '', boss = false) {
  const t = $('toast'); t.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : ''); t.className = 'toast show' + (boss ? ' boss' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}
function flashLives() { const b = $('h-lives'); b.animate([{ transform: 'scale(1.4)', color: '#fff' }, { transform: 'scale(1)' }], 300); }

function drawHud() {
  const p = meP();
  $('h-wave').textContent = `${G.wave}/${G.maxWaves}`;
  $('h-lives').textContent = Math.max(0, Math.ceil(G.lives));
  $('h-cash').textContent = '$' + Math.floor(p.cash);
  $('speed').textContent = speed + 'x';
  $('pause').textContent = paused ? '▶' : '⏸';
  $('auto').classList.toggle('on', G.autoSkip);
  const sb = $('startwave');
  if (G.phase === 'ready') { sb.hidden = false; sb.textContent = 'Start wave 1'; $('nextin').textContent = 'Place some pets, then start'; }
  else if (G.phase === 'between') { sb.hidden = false; sb.textContent = `Skip to wave ${G.wave + 1}`; $('nextin').textContent = `Next wave in ${Math.ceil(G.betweenT / S.TPS)}s`; }
  else { sb.hidden = true; $('nextin').textContent = ''; }
}

// Only rewrite the HTML when it changed: replacing a button between press and release drops the click.
const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
function drawHotbar() {
  const p = meP();
  setHTML($('hotbar'), specsUI.map((s, i) => {
    const st = S.towerStats(s, 0), lim = S.ROLES[s.role].limit;
    const maxed = lim && G.towers.filter(t => t.p === ME && t.spec.role === s.role).length >= lim;
    return `<button class="hs${placing === i ? ' on' : ''}${p.cash < st.cost ? ' poor' : ''}${maxed ? ' maxed' : ''}" data-hs="${i}"><img src="${thumb(s.pet)}" alt=""><span class="c">$${st.cost}</span><span class="r">${s.swim ? '🌊' : S.ROLES[s.role].icon} ${esc(BYID[s.pet]?.name || '')}</span></button>`;
  }).join(''));
}
$('hotbar').addEventListener('pointerdown', e => {
  if (e.button) return;
  const b = e.target.closest('[data-hs]'); if (!b) return;
  e.preventDefault();
  const i = +b.dataset.hs;
  placing = placing === i ? -1 : i; selected = null;
  setGhost(); drawHotbar(); drawPanel();
});

function setGhost() {
  if (ghost) { ghost.removeFromParent(); ghost = null; }
  if (placing < 0) return;
  const spec = specsUI[placing];
  ghost = makeTowerVisual(spec, true);
  const ring = rangeRing(S.towerStats(spec, 0).range, 0xffffff); ghost.add(ring); ghost.userData.ring = ring;
  ghost.visible = false; board.add(ghost);
}

const fmt = n => n >= 100 ? Math.round(n) : n >= 10 ? n.toFixed(0) : n.toFixed(1);
function drawPanel() {
  const el = $('tpanel');
  const t = selected && G.towers.find(x => x.id === selected);
  if (!t) { el.hidden = true; return; }
  const st = S.towerStats(t.spec, t.level), nx = t.level < S.MAX_LEVEL ? S.towerStats(t.spec, t.level + 1) : null;
  const cost = nx ? S.upgradeCost(S.towerStats(t.spec, 0).cost, t.level + 1) : 0;
  const pet = BYID[t.spec.pet], mine = t.p === ME, cash = meP().cash;
  const fx2 = [S.ROLES[t.spec.role].kind === 'splash' ? 'Splash damage' : '', st.slow ? 'Slows pests' : '', st.freeze ? 'Freezes pests in a ring' : '', st.aura ? 'Boosts nearby pets' : '',
    S.ROLES[t.spec.role].ground ? "Can't hit flying pests" : '', st.pierce ? 'Ignores armor' : '', st.detect ? 'Sees hidden pests' : 'Sees hidden pests at level 2',
    t.spec.finish ? `${t.spec.finish}: ${S.FINISHES[t.spec.finish].note}` : '', t.spec.swim ? 'Swimmer' : '', t.spec.size ? `${t.spec.size}: ${S.SIZES[t.spec.size].note}` : ''].filter(Boolean);
  const stat = (lab, a, b) => `<div><span>${lab}</span>${a}${b != null && b !== a ? ` <em>→ ${b}</em>` : ''}</div>`;
  setHTML(el, `<div class="th"><img src="${thumb(t.spec.pet)}" alt=""><div><b>${esc(pet?.name)}</b><small>${S.ROLES[t.spec.role].icon} ${t.spec.role}</small></div></div>
    <div class="lv">${[1, 2, 3, 4].map(i => `<i class="${i <= t.level ? 'f' : ''}"></i>`).join('')}</div>
    <div class="ts">${stat('Damage', fmt(st.dmg), nx && fmt(nx.dmg))}${stat('Range', st.range.toFixed(1), nx && nx.range.toFixed(1))}${stat('Speed', st.rate.toFixed(2) + '/s', nx && nx.rate.toFixed(2) + '/s')}</div>
    <div class="fx">${fx2.map(esc).join(' · ')}</div>
    ${mine && (S.ROLES[t.spec.role].kind === 'single' || S.ROLES[t.spec.role].kind === 'splash') ? `<div class="tg">${['first', 'last', 'strong'].map(m => `<button data-tm="${m}" class="${t.mode === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : ''}
    ${mine ? `<div class="ab"><button class="up" data-up ${!nx || cash < cost ? 'disabled' : ''}>${nx ? `Upgrade $${cost}` : 'Max level'}</button><button class="sell" data-sell>Sell $${Math.floor(t.spent * 0.6)}</button></div>` : `<div class="owner">${esc(G.players.find(p => p.id === t.p)?.name || 'Teammate')}'s pet</div>`}`);
  el.hidden = false;
}
$('tpanel').addEventListener('pointerdown', e => {
  if (!selected || e.button) return;
  const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
  e.preventDefault();
  if (e.target.closest('[data-up]')) cmd({ t: 'upgrade', id: selected });
  else if (e.target.closest('[data-sell]')) cmd({ t: 'sell', id: selected });
  else { const m = e.target.closest('[data-tm]'); if (m) cmd({ t: 'target', id: selected, mode: m.dataset.tm }); }
});
let selRing = null;
function updateSelRing() {
  if (selRing) { selRing.removeFromParent(); selRing = null; }
  const t = selected && G.towers.find(x => x.id === selected); if (!t) return;
  selRing = rangeRing(S.towerStats(t.spec, t.level).range, 0x4dc3ff); selRing.position.set(t.x, 0, t.z); board.add(selRing);
}

$('startwave').onclick = () => cmd({ t: G.phase === 'ready' ? 'start' : 'skip' });
$('speed').onclick = () => { const v = speed === 1 ? 2 : speed === 2 ? 3 : 1; if (NET) cmd({ t: 'speed', v }); else { speed = v; drawHud(); } };
$('pause').onclick = () => { paused = !paused; drawHud(); };
$('auto').onclick = () => cmd({ t: 'auto', on: !G.autoSkip });
$('exit').onclick = async () => {
  if (G.phase === 'won' || G.phase === 'lost' || endShown) { leave(); return; }
  const back = RUN ? lossCoins(G.wave - 1) : 0;
  if (!confirm(RUN ? `Leave this game? You get 🪙 ${back} back for the waves you survived.` : 'Leave this game?')) return;
  if (NET) await NET.leave();
  if (RUN && !RUN.paid) await payReward(false, Math.max(0, G.wave - 1)).catch(() => {});
  leave();
};
addEventListener('beforeunload', e => { if (G && RUN && !RUN.paid) e.preventDefault(); });
function leave() {
  G = null; NET = null; RUN = null; endShown = false; goneTold = false;
  if (LOBBY) { const L = LOBBY; LOBBY = null; L.lobby.close(); }
  $('game').hidden = true; $('setup').hidden = false; $('netwait').hidden = true;
  refreshPets(); renderSetup();
  if (online()) BP.sync().then(() => { refreshPets(); renderSetup(); }, () => {});
}

// ---------- rewards ----------
const lossCoins = survived => RUN ? Math.round(ECON[RUN.mode].fee * 0.8 * Math.max(0, survived) / S.MODES[RUN.mode].waves) : 0;
// Saves the end of the run: coins (and eggs, which are yours alone). choice = 'coins' | 'egg' where a mode offers both.
async function payReward(won, survived, choice = 'coins') {
  const e = ECON[RUN.mode];
  let coins = won ? e.coins : lossCoins(survived), capped = false;
  if (won && coins && clearsToday() >= DAILY_FULL) { coins = Math.round(coins / 2); capped = true; }
  const eggs = {}, ts = RUN.id.match(/^b(\d+)-/)[1];
  const egg = (key, n) => {
    const tier = key === 'kaiju' ? BP.CFG.coins.specialVariantTier : BP.SHOP_TIER[key];
    const p = BP.rollPet(tier, key === 'kaiju' ? { kind: 'kaiju', vt: tier } : {}), pet = { id: p.id, kind: p.kind };
    if (p.finish) pet.finish = p.finish; if (p.size) pet.size = p.size;
    eggs[`b${ts}-${n}`] = { egg: key, tier, pet };
  };
  if (won) {
    if (e.choice && choice === 'egg') { coins = 0; egg(e.choice, 7); }
    if (e.egg) egg(e.egg, 7);
    if (e.kaiju && Math.random() < e.kaiju) egg('kaiju', 8);
  }
  const end = { won, waves: survived, coins, t: new Date().toISOString(), ...(Object.keys(eggs).length ? { eggs } : {}) };
  const r = await fetch(`${BP.dbUrl()}/siege/${ME}/${RUN.id}/end.json`, { method: 'PUT', body: JSON.stringify(end) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  RUN.paid = { ...end, capped };
  await BP.sync().catch(() => {});
  return RUN.paid;
}
function rewardHTML(end) {
  const eggs = Object.values(end.eggs || {});
  return `<div class="rwgot">${end.coins ? `<span>🪙 <b>+${fmtC(end.coins)}</b> Paw Coins${end.capped ? ' <small>(halved: 5+ clears today)</small>' : ''}</span>` : ''}
    ${eggs.map(x => `<span>🥚 <b>${EGG_NAME[x.egg] || x.egg} egg!</b></span>`).join('')}
    ${!end.coins && !eggs.length ? '<span>No coins this time</span>' : ''}</div>
    ${eggs.length ? '<a class="go small hatch" href="./#eggs">Hatch it in Brawl Pets</a>' : ''}`;
}
let endShown = false;
function showEnd(kind, why = '') {
  if (endShown) return;
  endShown = true;
  const won = kind === 'won', p = meP(), md = S.MODES[G.mode];
  const survived = won ? G.wave : Math.max(0, G.wave - 1);
  const team = G.players.length > 1 ? `<p class="team">${G.players.map(x => `${esc(x.id === ME ? 'You' : x.name)}: ${x.kills} pops`).join(' · ')}</p>` : '';
  $('endbox').innerHTML = `<div class="endcard ${kind}"><h2>${won ? 'Victory!' : why ? 'Disconnected' : 'Den overrun'}</h2>
    ${why ? `<p>${why}</p>` : ''}
    <p>${md.name} · ${esc(S.MAPS[G.map].name)} · ${won ? `all ${G.maxWaves} waves` : `survived ${survived} of ${G.maxWaves} waves`}</p>
    <p>${p.kills} pests popped · ${Math.round(p.dmg).toLocaleString()} damage</p>${team}
    <div class="rw" id="rw">${RUN ? 'Paying out…' : 'Practice game: no rewards'}</div>
    <div class="row">${!NET && !RUN ? '<button class="go small" id="again">Play again</button>' : ''}</div>
    <button class="alt" id="toSetup">${NET ? 'Back' : 'Change loadout'}</button></div>`;
  $('endbox').hidden = false;
  if ($('again')) $('again').onclick = playSolo;
  $('toSetup').onclick = leave;
  if (NET) { NET.flush(G.tick, speed, true); LOBBY?.lobby.close(); }
  if (!RUN || RUN.paid) return;
  const pay = choice => payReward(won, survived, choice).then(end => { $('rw').innerHTML = rewardHTML(end); renderAcct(); },
    err => { $('rw').innerHTML = `<span class="bad">${esc(dbErr(err))}</span> <button class="go small" id="retry">Try again</button>`; $('retry').onclick = () => { $('rw').textContent = 'Paying out…'; pay(choice); }; });
  const e = ECON[RUN.mode];
  if (won && e.choice) {
    $('rw').innerHTML = `Pick your reward:<div class="pickrw"><button class="go small" data-rw="coins">🪙 ${e.coins} coins</button><button class="go small" data-rw="egg">🥚 ${EGG_NAME[e.choice]} egg</button></div>`;
    $('rw').querySelectorAll('[data-rw]').forEach(b => b.onclick = () => { $('rw').textContent = 'Paying out…'; pay(b.dataset.rw); });
  } else pay('coins');
}

// ---------- input: placing and selecting ----------
const ndc = new THREE.Vector2(), hit = new THREE.Vector3();
function cellAt(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
  const x = hit.x - board.position.x, z = hit.z - board.position.z;
  return [Math.floor(x), Math.floor(z)];
}
// The pet whose 3D model is under the pointer (nearest hit), if any.
function towerUnder(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([...towerObjs.values()], true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.t) o = o.parent; if (o && G.towers.includes(o.userData.t)) return o.userData.t; }
  return null;
}
let downAt = null;
$('cv').addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
$('cv').addEventListener('pointermove', e => {
  if (!G || placing < 0 || !ghost) return;
  const c = cellAt(e); hoverCell = c;
  if (!c) { ghost.visible = false; return; }
  ghost.visible = true; ghost.position.set(c[0] + 0.5, 0, c[1] + 0.5);
  const ok = S.canPlace(G, c[0], c[1], specsUI[placing]) && meP().cash >= S.towerStats(specsUI[placing], 0).cost;
  ghost.userData.ring.children.forEach(m => m.material.color.set(ok ? 0xffffff : 0xff4d5e));
});
$('cv').addEventListener('pointerup', e => {
  if (!G || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) { downAt = null; return; }
  downAt = null;
  const c = cellAt(e); if (!c) return;
  if (placing >= 0) {
    if (cmd({ t: 'place', slot: placing, cx: c[0], cz: c[1] })) { placing = -1; setGhost(); drawHotbar(); }
    else if (ghost) { ghost.visible = true; ghost.position.set(c[0] + 0.5, 0, c[1] + 0.5); }
    return;
  }
  const t = towerUnder(e) || G.towers.find(x => x.cx === c[0] && x.cz === c[1]);
  selected = t ? t.id : null; drawPanel(); updateSelRing();
});
addEventListener('keydown', e => {
  if (!G) return;
  if (e.key === 'Escape') { placing = -1; selected = null; setGhost(); drawHotbar(); drawPanel(); updateSelRing(); }
  const n = +e.key; if (n >= 1 && n <= 5 && specsUI[n - 1]) { placing = placing === n - 1 ? -1 : n - 1; setGhost(); drawHotbar(); }
  if (e.key === ' ') { e.preventDefault(); if (G.phase === 'ready' || G.phase === 'between') $('startwave').click(); }
  if ((e.key === 'u' || e.key === 'e') && selected) cmd({ t: 'upgrade', id: selected });
});

// ---------- frame loop ----------
let hudTick = 0, looping = false;
// Local testing only (?testloop): run the loop on a timer, so a game keeps going in a background tab.
const raf = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('testloop')
  ? cb => setTimeout(() => cb(performance.now()), 33) : cb => requestAnimationFrame(cb);
function frame(now) {
  if (!G) { looping = false; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!paused && G.phase !== 'won' && G.phase !== 'lost') {
    acc += dt * speed;
    let n = 0;
    if (NET) {
      // lockstep: run my and the other player's moves on their tick; never step past their beat
      const ahead = NET.otherThrough - NET.delay(speed) - G.tick;   // ticks the other player is ahead of me
      if (ahead > 4) acc += Math.min(ahead, 6) / S.TPS;
      while (acc >= 1 / S.TPS && n < 12) {
        if (!NET.canStep(G.tick)) { acc = Math.min(acc, 1 / S.TPS); break; }
        for (const x of NET.cmdsAt(G.tick)) runCmd(x.c);
        S.step(G); acc -= 1 / S.TPS; n++;
        if (G.tick % 90 === 0) NET.checkpoint(G.tick, S.stateHash(G));
      }
      NET.flush(G.tick, speed);
      netStatus();
      if (!G) return;
    } else while (acc >= 1 / S.TPS && n < 12) { S.step(G); acc -= 1 / S.TPS; n++; }
    if (n) handleEvents();
    if ((hudTick += n) >= 6) { hudTick = 0; drawHud(); drawHotbar(); if (selected) drawPanel(); }
    if (selected && !G.towers.some(t => t.id === selected)) { selected = null; drawPanel(); updateSelRing(); }
  }
  const alpha = Math.min(1, acc * S.TPS), time = now / 1000;
  // Pests.
  const alive = new Set();
  for (const e of G.enemies) {
    alive.add(e.id);
    let o = enemyObjs.get(e.id);
    if (!o) { o = makePest(e); enemyObjs.set(e.id, o); }
    const d = e.pd + (e.d - e.pd) * alpha;
    const [x, z, hd] = S.posAt(G.paths[e.lane || 0], d);
    const fly = e.flying ? 1.1 + (o.userData.flap ? 0 : Math.sin(time * 4 + o.userData.phase) * 0.12) : 0;   // flappers bob with their wingbeat instead
    o.position.set(x, fly, z); o.rotation.y = hd;
    const body = o.children[0], sp = e.frozeT > 0 ? 0 : S.PESTS[e.type].speed * (e.slowT > 0 ? 1 - e.slowF : 1);
    const ph = time * sp * 9 + o.userData.phase;
    if (o.userData.mixer) o.userData.mixer.update(paused ? 0 : dt * speed * (0.6 + sp * 0.55));
    else if (o.userData.glb) {   // Meshy model with no run clip: flyers hover and bank, walkers hop and wiggle
      const u = o.userData;
      if (u.flap) {   // wingbeats: faster when the pest is faster, slower when slowed, stopped when frozen
        if (!paused) u.beat += dt * speed * FLAP.rate * (sp > 0 ? 0.6 + sp * 0.3 : 0);
        u.flap.value = wingAngle(u.beat); u.beatU.value = u.beat;
        body.position.y = bodyLift(u.beat) * 0.07;
        body.rotation.x = 0.16 + Math.sin(2 * Math.PI * u.beat) * 0.04;             // nose down into the flight
        body.rotation.z = Math.sin(time * 0.9 + u.phase) * 0.1;                      // slow, gentle bank
      } else if (e.flying) { body.position.y = 0; body.rotation.z = Math.sin(time * 2.2 + u.phase) * 0.22; body.rotation.x = 0.12 + Math.sin(time * 4.4) * 0.05; }
      else { body.position.y = Math.abs(Math.sin(ph * 1.4)) * 0.06; body.rotation.y = Math.sin(ph * 1.4) * 0.18; }
    } else {
      body.position.y = e.flying ? 0 : Math.abs(Math.sin(ph)) * 0.07;
      body.scale.set(1 + Math.sin(ph * 2) * 0.04, 1 - Math.sin(ph * 2) * 0.05, 1);
    }
    if (o.userData.wings) o.userData.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.5 + Math.sin(time * 22) * 0.45); });
    if (o.userData.aura) o.userData.aura.rotation.z = time;
    const hb = o.userData.hb;
    hb.visible = e.hp < e.max || e.type === 'boss';
    if (hb.visible) { hb.quaternion.copy(o.quaternion).invert().multiply(camera.quaternion); const f = Math.max(0, e.hp / e.max); o.userData.fg.scale.x = Math.max(0.001, f); o.userData.fg.position.x = -0.29 * (1 - f); }
    // Frozen pests turn icy; slowed ones tint blue.
    const tint = e.frozeT > 0 ? 0x9fe3ff : null;
    if (o.userData.tint !== tint) { o.userData.tint = tint; body.traverse(m => { if (m.isMesh && m.material.emissive && m.material !== eyeW && m.material !== eyeB) { if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = 1; } const own = !o.userData.glb && PEST_LOOK[e.type].emissive; m.material.emissive.set(tint ?? (own ? PEST_LOOK[e.type].color : 0x000000)); m.material.emissiveIntensity = tint ? .8 : (own ? .55 : 0); } }); }
  }
  for (const [id, o] of enemyObjs) if (!alive.has(id)) { o.removeFromParent(); enemyObjs.delete(id); }
  // Towers: hop on attack, turn to face the target, standees face the camera.
  for (const o of towerObjs.values()) {
    const u = o.userData;
    if (u.hop > 0) u.hop = Math.max(0, u.hop - dt * 5);
    const k = Math.sin((1 - u.hop) * Math.PI) * (u.hop > 0 ? 1 : 0);
    u.body.position.y = 0.14 + k * 0.14;
    u.body.scale.set(1 + k * 0.06, 1 - k * 0.04, 1 + k * 0.06);
    if (u.face != null) { let d = u.face - u.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.body.rotation.y += d * Math.min(1, dt * 12); }
    if (u.billboard) u.billboard.rotation.y = Math.atan2(camera.position.x - o.position.x - board.position.x, camera.position.z - o.position.z - board.position.z) - u.body.rotation.y;
    if (u.glow) u.glow.material.color.setHSL(...hslPulse(u.t.spec.finish, time));
  }
  if (ghost?.userData.billboard) ghost.userData.billboard.rotation.y = Math.atan2(camera.position.x - ghost.position.x - board.position.x, camera.position.z - ghost.position.z - board.position.z);
  if (ambientUpd) ambientUpd(dt, time);
  if (curTheme?._water) curTheme._water.map.offset.set(time * 0.02, Math.sin(time * 0.4) * 0.05);
  for (const sp of spinners) sp.rotation.y += sp.userData.spin * dt;
  // Effects.
  fx = fx.filter(f => { f.t += dt; const k = Math.min(1, f.t / f.dur); f.upd(k); if (k >= 1) { f.mesh.removeFromParent(); return false; } return true; });
  controls.update();
  renderer.render(scene, camera);
  raf(frame);
}
const _c = new THREE.Color(), _h = {};
function hslPulse(finish, t) {
  if (finish === 'Rainbow') return [(t * 0.3) % 1, 1, 0.6];
  _c.set(S.FINISHES[finish]?.color ?? 0xffffff).getHSL(_h);
  return [_h.h, _h.s, _h.l * (0.75 + 0.25 * Math.sin(t * 4))];
}

window.__siege = () => G;   // for debugging in the console
window.__siegeCmd = c => cmd(c);   // send a move exactly as a tap would (for testing)
window.__siegeR = () => ({ renderer, scene, camera, controls });

// ---------- boot ----------
(async () => {
  await Promise.all([loadData(), loadAccount()]);
  refreshPets();
  if (!setup.loadout.length || !setup.loadout.some(s => s && BYID[s?.pet])) setup.loadout = defaultLoadout();
  if (online() && !setup.mine.some(u => BYUID[u])) setup.mine = defaultMine();
  save(); renderSetup();
  $('play').onclick = playSolo;
  $('duo').onclick = hostLobby;
  $('practice').onchange = e => { setup.practice = e.target.checked; save(); renderSetup(); pollInvites(); };
  if (online()) {
    sweepLobbies(BP.dbUrl()).catch(() => {});
    pollInvites(); setInterval(pollInvites, 4000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !G) BP.sync().then(() => { refreshPets(); renderSetup(); }, () => {}); });
  }
})();
