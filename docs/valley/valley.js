// Pet Valley: the 3D town, walking and building. The rules live in sim.js; this file only draws and saves events.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as S from './sim.js?v=9';
import { makeCity, COLLIDERS, ROOMS } from './city.js?v=2';
import { casinoRoom, CASINO_ROOM } from './casino-room.js?v=1';
import { openCasino, casinoOpen, GAME_LIST } from './casino.js?v=2';
import { Live } from './live.js?v=2';
import { BIGW } from './casino-rules.js?v=2';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('en-US');
const thumb = id => `art/pets/sm/${encodeURIComponent(id)}.png`;
const CELL = 2;   // world units per plot
const TOUCH = matchMedia('(pointer: coarse)').matches;
const DRAW_MAX = TOUCH ? 16 : 40;   // pets drawn at once (phones get fewer)
const SIZE_H = { Huge: 1.2, Tiny: 0.75, Titanic: 1.45, Mini: 0.6 };
const KIND_ICON = { brawler: '⚔️', artist: '★', candy: '🍬', fruit: '🍓', plush: '🧸', olympian: '🏛️', event: '🎄', kaiju: '🦖', sin: '😈', titan: '🪐', gem: '💎', jaeger: '🌪️', toy: '🪀', patient: '🩹', alchemy: '⚗️', prism: '💠' };
const LSV = { get(k, d) { try { return JSON.parse(localStorage.getItem('bpv_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bpv_' + k, JSON.stringify(v)); } catch { } } };
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// ---------- data ----------
let BP = null, V = null, KEY = '', HOST = '', VISIT = false, ME_AV = null, ctx = null, BYID = {}, MODELS = new Set(), MYPETS = [], BYUID = {}, town = null;
const MAT = () => V.materials;
const bname = b => V.buildings[b.type].name;
const bicon = type => V.buildings[type].icon;
const petName = p => BYID[p.id]?.name || p.id;
const petLine = p => [p.finish, p.size].filter(Boolean).join(' ');
const events = () => BP.valleyEvents(HOST);   // HOST: whose valley this is (you, or a friend you're visiting)
const hostName = () => BP.CFG.players.find(p => p.tag === HOST)?.name || HOST;
const now = () => Date.now();
function refreshTown() { town = S.replay(V, ctx, events(), now()); return town; }
function refreshPets() {
  MYPETS = BP.myPets(HOST); BYUID = Object.fromEntries(MYPETS.map(x => [x.uid, x]));
  if (VISIT) {   // you walk in as the pet you walk as at home (or your best one)
    const mine = BP.myPets(BP.ME), home = S.replay(V, BP.valleyCtx(BP.ME), BP.valleyEvents(BP.ME), now());
    ME_AV = mine.find(x => x.uid === home.avatar) || mine.slice().sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet))[0] || null;
    if (ME_AV) BYUID[ME_AV.uid] = ME_AV;
  }
}

async function boot() {
  try {
    window.BP_HEADLESS = true;
    await import('../app.js?v=74');
    BP = await window.BP_HEAD;
  } catch (e) { console.warn(e); }
  const fail = html => { $('loading').innerHTML = `<div class="lmsg">${html}<p><a class="btn" href="./">‹ Brawl Pets</a></p></div>`; };
  if (!BP) return fail("Couldn't load Brawl Pets. Check your connection and try again.");
  V = BP.CFG.valley;
  if (!V) return fail('Pet Valley isn’t switched on yet.');
  if (!BP.ME) return fail('Open Brawl Pets first and pick who you are, then come back.');
  if (!BP.dbUrl()) return fail('Pet Valley needs the shared database.');
  HOST = BP.ME;
  const vq = new URLSearchParams(location.search).get('visit');
  if (vq) {
    const tag = '#' + vq.replace(/^#/, '').toUpperCase();
    if (!BP.CFG.players.some(p => p.tag === tag)) return fail('There’s no player with that tag.');
    if (tag !== BP.ME) { HOST = tag; VISIT = true; document.body.classList.add('visiting'); }
  }
  KEY = BP.syncKey(HOST); ctx = BP.valleyCtx(HOST);
  const [roster, models] = await Promise.all([fetch('roster.json').then(r => r.json()).catch(() => ({ pets: [] })), fetch('art/models/index.json').then(r => r.ok ? r.json() : []).catch(() => [])]);
  for (const p of roster.pets || []) BYID[p.id] = p;
  MODELS = new Set(models || []);
  $('r-mats-box').title = MAT().name; $('r-mats-box').firstChild.textContent = MAT().icon + ' ';
  refreshPets(); refreshTown();
  if (VISIT && !town.founded) return fail(`${esc(hostName())} hasn’t started a Pet Valley yet.`);
  initThree();
  wireUI();
  $('loading').hidden = true;
  if (VISIT) visitIntro();
  else if (!town.founded) foundFlow();
  else awayFlow();
  syncWorld(true); startLive();
  setInterval(tick, 1000); tick();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { if (!VISIT) LSV.set('seen_' + KEY, now()); return; }
    try { await BP.sync(); } catch { }
    refreshPets(); refreshTown(); syncWorld(); if (!VISIT) awayFlow();
  });
  addEventListener('pagehide', () => { if (!VISIT) LSV.set('seen_' + KEY, now()); });
}

// ---------- saving events ----------
let lastMs = 0, saving = false;
async function save(ev, { quiet = false } = {}) {
  if (VISIT) { if (!quiet) toast(`👋 You’re visiting ${hostName()}’s valley: only they can build, collect or change things here.`, 3500); return false; }
  const ms = Math.max(now(), lastMs + 1); lastMs = ms;
  const body = Object.fromEntries(Object.entries({ ...ev, t: new Date(ms).toISOString() }).filter(([, v]) => v !== undefined));
  const why = S.check(V, ctx, S.replay(V, ctx, events(), ms), body);
  if (why) { if (!quiet) toast(why); return false; }
  if ((ev.a === 'build' || ev.a === 'up') && ev.c > 0 && BP.coins() < ev.c) { toast(`Needs 🪙 ${fmt(ev.c)} Paw Coins`); return false; }
  const id = `b${ms}-9`;
  try {
    const r = await fetch(`${BP.dbUrl()}/valley/${KEY}/${id}.json`, { method: 'PUT', body: JSON.stringify(body) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  } catch (e) {
    toast(e.message === 'rules' ? "Pet Valley isn't switched on in the database yet (it needs the new database rules)." : "Couldn't reach the database. Check your connection and try again.", 4000);
    return false;
  }
  BP.setValley(BP.ME, id, body);
  refreshTown(); syncWorld(); tick();
  if (ev.a === 'collect') todo('collect');
  return true;
}

// ---------- founding: the equips move into the Coin Bank ----------
function foundFlow() {
  const eq = BP.equippedNow(BP.ME), bank = V.buildings.bank;
  const names = eq.map(u => BYUID[u]).filter(Boolean).map(x => esc(petName(x.pet)));
  openModal(`<h2>Welcome to <b>Pet Valley</b></h2>
    <p>Your own town, built around your pets. Pets live here and work jobs while you're away.</p>
    <ul class="pts">
      <li>🪙 <b>The Coin Bank replaces the 3 equip slots.</b> ${names.length ? `${names.join(', ')} move in right away.` : 'Your best pets move in.'}
        It has ${bank.slots[0]} slots, and each pet earns ${Math.round(bank.rate[0] * 100)}% of its old equipped rate.</li>
      <li>⏰ ${S.capped(V) ? `The bank fills at full speed for ${bank.capHours[0]} hours${bank.slowHours ? `, then at ${Math.round(V.buildings.bank.slowRate * 100)}% speed for ${bank.slowHours[0]} more` : ''}, then stops. Collect it once or twice a day.` : 'It never stops filling: everything that piles up while you’re away is waiting for you.'}</li>
      <li>${MAT().icon} <b>Workshops</b> make ${esc(MAT().name)}, used only for building and upgrading.</li>
      <li>✨ Kind, finish and size matter a lot: your best variants carry the valley.</li>
      <li>Coins you've already earned stay yours. Your equips stop earning the moment you found the valley.</li>
    </ul>
    <button class="go" id="found">Found my valley</button>
    <p class="note">Walk around as one of your pets, or switch to Build to place buildings.</p>`, m => {
    $('found', m).onclick = async e => {
      e.target.disabled = true; e.target.textContent = 'Founding…';
      const pets = BP.equippedNow(BP.ME).filter(u => BYUID[u]);
      const ok = await save({ a: 'found', pets: pets.join(',') });
      if (!ok) { e.target.disabled = false; e.target.textContent = 'Found my valley'; return; }
      closeModal(); LSV.set('seen_' + KEY, now());
      await autoJobs(true);
      toast('Your valley is founded! Upgrade the Town Hall first.', 4000);
    };
  });
}
// Fill jobs with your best pets (Coin Bank first, then Workshops), within beds and slots.
async function autoJobs(quiet = false) {
  refreshTown();
  const plan = S.bestPlan(V, ctx, town, MYPETS.map(x => ({ uid: x.uid, pet: x.pet })));
  const moves = [];
  for (const u of Object.keys(town.jobs)) if (!plan[u] && town.jobs[u] !== 'roam') moves.push({ a: 'job', u, to: '' });
  // pets that change building: clear them first so slots free up in order
  for (const [u, bid] of Object.entries(plan)) if (town.jobs[u] && town.jobs[u] !== bid) moves.push({ a: 'job', u, to: '' });
  for (const [u, bid] of Object.entries(plan)) if (town.jobs[u] !== bid) moves.push({ a: 'job', u, to: bid });
  if (!moves.length) { if (!quiet) toast('Your best pets already have the best jobs.'); return; }
  saving = true;
  let n = 0;
  for (const ev of moves) if (await save(ev, { quiet: true })) n++;
  saving = false;
  if (!quiet) toast(`${n} job change${n === 1 ? '' : 's'} saved.`);
  renderSheet();
}

// ---------- while you were away ----------
function awayFlow() {
  if (!town?.founded) return;
  const seen = LSV.get('seen_' + KEY, 0), t = now();
  LSV.set('seen_' + KEY, t);
  if (!seen || t - seen < 20 * 60e3 || !$('modal').hidden) return;
  const r = S.awayReport(V, ctx, events(), Math.max(seen, town.founded), t);
  const story = r.story ? r.story.text.replace('{p}', esc(petName(BYUID[r.story.p]?.pet || { id: '?' }))).replace('{q}', esc(r.story.q ? petName(BYUID[r.story.q]?.pet || { id: '?' }) : '')).replace('{b}', esc(V.buildings[r.story.b]?.name || 'Town Hall')) : '';
  const hrs = r.hours < 48 ? `${Math.round(r.hours)} hours` : `${Math.round(r.hours / 24)} days`;
  const full = r.full.map(id => town.b[id]).filter(Boolean);
  openModal(`<h2>While you were away</h2><p class="note" style="margin-top:-4px">${hrs}</p>
    <div class="away">
      <div><b>🪙 ${fmt(r.coins)}</b><span>coins made</span></div>
      <div><b>${MAT().icon} ${fmt(r.mats)}</b><span>${esc(MAT().name)} made</span></div>
    </div>
    ${r.done.length ? `<p>🏗️ Finished: ${r.done.map(d => `${esc(town.b[d.id] ? bname(town.b[d.id]) : d.type)} ${d.lvl > 1 ? 'Lv ' + d.lvl : ''}`).join(', ')}</p>` : ''}
    ${full.length ? `<p>📦 Full and stopped: ${full.map(b => esc(bname(b))).join(', ')}. Collect to start them again.</p>` : ''}
    ${r.gifts.length ? `<p>🎁 ${r.gifts.length === 1 ? 'A gift is' : r.gifts.length + ' gifts are'} waiting in the Town Hall (${MAT().icon} ${fmt(r.gifts.reduce((n, g) => n + g.mats, 0))}).</p>` : ''}
    ${story ? `<p class="story">🐾 ${story}</p>` : ''}
    <button class="go" id="awaygo">Collect everything</button>`, m => {
    $('awaygo', m).onclick = async () => { closeModal(); await collectAll(); };
  });
}
async function collectAll() {
  const before = { c: town.coinsIn, m: town.mats };
  if (await save({ a: 'collect', id: 'all' })) toast(`Collected 🪙 ${fmt(town.coinsIn - before.c)} and ${MAT().icon} ${fmt(town.mats - before.m)}`);
}

// ---------- HUD ----------
let toastT;
function toast(msg, ms = 2600) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms); }
const dur = ms => { const m = Math.max(0, Math.ceil(ms / 6e4)); return m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m % 1440 / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
let lastSig = '';
function tick() {
  if (!town) return;
  const before = town.done.length;
  refreshTown();
  if (town.done.length !== before) { syncWorld(); toast(`🏗️ ${town.done.slice(-1).map(d => `${town.b[d.id] ? bname(town.b[d.id]) : ''} reached level ${d.lvl}`)[0]}!`); }
  $('r-coins').textContent = fmt(BP.coins());
  $('r-mats').textContent = fmt(town.mats);
  $('r-bld').innerHTML = `👷 <b>${S.busy(town)}/${S.builders(V, town)}</b>`;
  $('r-charm').innerHTML = `⭐ <b>${S.charm(V, town)}</b>`;
  updateLabels(); paintFriend();
  if (!$('sheet').hidden && sheetFor && !sheetFor.picker) renderSheet(true);
  renderBuildbar();
}

// ---------- modal and sheets ----------
function openModal(html, wire) { $('mbox').innerHTML = html; $('modal').hidden = false; wire?.($('mbox')); }
function closeModal() { $('modal').hidden = true; }
let sheetFor = null;
function openSheet(what) { sheetFor = what; $('sheet').hidden = false; renderSheet(); }
function closeSheet() { $('sheet').hidden = true; sheetFor = null; }
function renderSheet(soft = false) {
  if (!sheetFor || $('sheet').hidden) return;
  const box = $('sheetbox'), sc = box.querySelector('.sbody')?.scrollTop || 0;
  if (sheetFor.picker) { if (!soft) pickerHTML(box); return; }
  if (sheetFor.menu) box.innerHTML = menuHTML();
  else if (sheetFor.pet) box.innerHTML = petCardHTML(sheetFor.pet);
  else if (sheetFor.board) box.innerHTML = boardHTML();
  else if (sheetFor.fish) box.innerHTML = fishHTML();
  else if (sheetFor.news) box.innerHTML = newsHTML();
  else if (sheetFor.map) box.innerHTML = mapHTML();
  else if (sheetFor.museum) box.innerHTML = head('🖼️ Collection Museum', VISIT ? `Every pet ${esc(hostName())} owns, on show` : 'Every pet you own, on show') + `<div class="sbody">${museumHTML()}</div>`;
  else if (sheetFor.html) box.innerHTML = sheetFor.html();
  else { const b = town.b[sheetFor.bid]; if (!b) return closeSheet(); box.innerHTML = buildingHTML(b); }
  const body = box.querySelector('.sbody'); if (body) body.scrollTop = sc;
}
const head = (title, sub = '') => `<div class="shead"><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="x" data-act="close" aria-label="Close">✕</button></div>`;
// how much counts as a "full pile" for bars, bubbles and coin piles (the cap, or a day's worth with no cap)
const pileOf = st => Number.isFinite(st.cap) ? st.cap || 1 : Math.max(1, st.rate);
function costHTML(c) { return `${MAT().icon} ${fmt(c.mats)}${c.coins ? ` · 🪙 ${fmt(c.coins)}` : ''} · ⏱ ${dur(c.min * 6e4)}`; }
function nextInfo(b, to) {
  const d = V.buildings[b.type], at = (a, l) => a ? a[Math.min(a.length, l) - 1] : null, out = [];
  if (b.type === 'hall') {
    out.push(`plots ${at(d.grid, to - 1)}×${at(d.grid, to - 1)} → ${at(d.grid, to)}×${at(d.grid, to)}`);
    if (at(d.builders, to) > at(d.builders, to - 1)) out.push(`builders ${at(d.builders, to - 1)} → ${at(d.builders, to)}`);
    for (const [k, x] of Object.entries(V.buildings)) if (x.count && at(x.count, to) > at(x.count, to - 1)) out.push(`${x.name}s ${at(x.count, to - 1)} → ${at(x.count, to)}`);
    out.push(`other buildings up to level ${to}`);
    const un = Object.values(V.buildings).filter(x => x.count && at(x.count, to) > 0 && !(at(x.count, to - 1) > 0)).map(x => x.icon + ' ' + x.name);
    if (un.length) out.push('unlocks ' + un.join(', '));
  } else {
    if (d.slots && to > 1) out.push(`slots ${at(d.slots, to - 1)} → ${at(d.slots, to)}`);
    if (d.slots && to === 1) out.push(`${at(d.slots, 1)} slots`);
    if (d.beds) out.push(to > 1 ? `beds ${at(d.beds, to - 1)} → ${at(d.beds, to)}` : `${at(d.beds, 1)} beds`);
    if (S.resOf(b) === 'mats' && to > 1) out.push(`speed ×${at(d.rate, to - 1)} → ×${at(d.rate, to)}`);
    if (d.charm && !d.deco) out.push(`⭐ charm ${d.charm * (to - 1)} → ${d.charm * to}`);
    if (d.bets) out.push(to > 1 ? `bets up to 🪙 ${at(d.bets, to - 1)} → ${at(d.bets, to)}` : `bets up to 🪙 ${at(d.bets, 1)}`);
    if (FUN_UP[b.type]?.[to]) out.push(FUN_UP[b.type][to]);
    if (S.capped(V) && d.capHours && to > 1 && at(d.capHours, to) !== at(d.capHours, to - 1)) out.push(`storage ${at(d.capHours, to - 1)}h → ${at(d.capHours, to)}h`);
  }
  return out.join(' · ');
}
function buildingHTML(b) {
  const d = V.buildings[b.type], st = S.resOf(b) ? S.storage(V, ctx, town, b) : null;
  let h = head(`${d.icon} ${esc(d.name)}`, b.lvl >= 1 ? `Level ${b.lvl}` : 'Being built') + '<div class="sbody">';
  if (b.up) h += `<div class="upbox">🏗️ ${b.lvl < 1 ? 'Building' : `Upgrading to level ${b.up.to}`} · <b>${dur(b.up.done - now())}</b> left</div>`;
  if (b.type === 'hall') {
    const gifts = S.giftsWaiting(V, town), beds = S.beds(V, town), n = S.placed(town);
    h += `<div class="stats"><div><b>${S.area(V, b.lvl)[2] - S.area(V, b.lvl)[0]}×${S.area(V, b.lvl)[2] - S.area(V, b.lvl)[0]}</b><span>plots</span></div><div><b>${S.busy(town)}/${S.builders(V, town)}</b><span>builders busy</span></div><div><b>${n}/${beds}</b><span>pets in town</span></div></div>
      <div class="stats"><div><b>⭐ ${S.charm(V, town)}</b><span>City Charm</span></div><div><b>+${(S.charmBonus(V, town) * 100).toFixed(1)}%</b><span>${esc(MAT().name)} from charm (max ${Math.round((V.charm?.max || 0) * 100)}%)</span></div><div><b>${Object.keys(town.jobs).filter(u => town.jobs[u] !== 'roam').length}</b><span>pets with jobs</span></div></div>
      <p class="note">The Town Hall's level sets how big the city is, how many of each building you can have and how high they can go. Fun buildings and decorations add City Charm, which speeds up every ${esc(MAT().name)} building.</p>
      ${gifts.length ? `<p>🎁 ${gifts.length === 1 ? 'A gift is' : gifts.length + ' gifts are'} waiting: ${MAT().icon} ${fmt(gifts.reduce((s, g) => s + g.mats, 0))}${gifts.some(g => g.rare) ? ' (one is a rare one!)' : ''}</p>` : ''}
      <div class="btnrow"><button class="btn gold" data-act="collectall">Collect everything</button><button class="btn" data-act="auto">⚡ Best pets to work</button></div>`;
  }
  if (st) {
    const icon = b.type === 'bank' ? '🪙' : MAT().icon, pct = Math.min(100, st.st / pileOf(st) * 100) || 0, capd = Number.isFinite(st.cap);
    h += `<div class="store"><div class="bar"><i style="width:${pct}%"></i></div>
      <div class="storeline"><span>${icon} <b>${fmt(st.st)}</b>${capd ? ` / ${fmt(st.cap)}` : ''} · ${fmt(st.rate)}/day</span>
      <button class="btn gold" data-act="collect" ${st.st < 1 ? 'disabled' : ''}>Collect</button></div>
      <p class="note">${st.rate <= 0 ? 'Nobody works here yet: add pets below.' : !capd ? `No limit: it keeps piling up while you’re away${st.st >= 1 ? ` (${dur(st.st / st.rate * 864e5)} of work waiting)` : ''}.` : st.full ? 'Full: it has stopped. Collect to start it again.' : st.slow ? `Slowed down (it's been a while). Full in ${dur(st.fullAt - now())}.` : `Full in ${dur(st.fullAt - now())}.`}</p></div>`;
  }
  if (S.isJob(b.type) && b.lvl >= 1) {
    const ws = S.jobsIn(town, b.id), n = S.slots(V, b);
    h += `<div class="row"><h3>Workers ${ws.length}/${n}</h3>${d.kind ? `<span class="note">${KIND_ICON[d.kind] || ''} ${d.kind} pets +${Math.round(S.kindBonusOf(V, b.type) * 100)}% here</span>` : ''}</div><div class="slots">`;
    for (let i = 0; i < n; i++) {
      const u = ws[i], x = u && BYUID[u];
      h += x ? `<div class="wslot">${petImg(x.pet)}<span>${esc(petName(x.pet))}</span><em>+${fmt(S.power(V, ctx, b, x.pet))}/day</em><button class="mini" data-act="unjob" data-u="${u}" aria-label="Remove">✕</button></div>`
        : `<button class="wslot empty" data-act="pick" data-bid="${b.id}"><i>+</i><span>Add a pet</span></button>`;
    }
    h += '</div>';
  }
  if (d.desc) h += `<p class="note">${esc(d.desc)}</p>`;
  if (d.group === 'fun') h += `<div class="stats"><div><b>⭐ ${d.charm * Math.max(1, b.lvl)}</b><span>City Charm (+${d.charm} a level)</span></div><div><b>${ROOMS.has(b.type) ? '🚪' : '🎟️'}</b><span>${ROOMS.has(b.type) ? 'walk up to the door to go in' : 'walk up to it to play'}</span></div></div>`;
  if (b.type === 'museum') h += museumHTML();
  if (b.type === 'casino') h += `<p>${GAME_LIST().map(g => `<span class="chipg">${g.icon} ${esc(g.name)}</span>`).join(' ')}</p><p class="note">Bets from 🪙 10 to 🪙 ${betLimit(b.lvl)} a round here.</p>`;
  if (d.deco) h += `<p class="note">⭐ +${d.charm} City Charm (decorations count up to ${V.charm?.decoMax ?? '∞'} in all).</p>`;
  if (b.type === 'house') h += `<p>🛏️ ${S.slots(V, b) || V.buildings.house.beds[Math.max(0, b.lvl - 1)]} beds here. Pets in town (working or roaming): <b>${S.placed(town)}/${S.beds(V, town)}</b></p>
    <div class="btnrow"><button class="btn" data-act="pick" data-bid="roam">🐾 Let a pet roam the valley</button></div>`;
  // upgrade
  const max = d.max;
  if (b.lvl >= 1 && !b.up && b.lvl < max) {
    const c = S.costOf(V, b.type, b.lvl + 1), why = S.check(V, ctx, town, { a: 'up', id: b.id, m: c.mats, c: c.coins, d: c.min });
    h += `<div class="upg"><div><b>Upgrade to level ${b.lvl + 1}</b><small>${nextInfo(b, b.lvl + 1)}</small><small>${costHTML(c)}</small></div>
      <button class="btn gold" data-act="up" ${why ? 'disabled' : ''}>${why ? esc(why) : 'Upgrade'}</button></div>`;
  } else if (b.lvl >= max) h += '<p class="note">Max level.</p>';
  h += `<div class="btnrow"><button class="btn" data-act="move">✥ Move</button>${ROOMS.has(b.type) && b.lvl >= 1 ? '<button class="btn" data-act="goin">🚪 Go inside</button>' : ''}${S.canSell(b) && !VISIT ? `<button class="btn" data-act="sell">💰 Sell · ${MAT().icon} ${fmt(S.sellValue(b))}</button>` : ''}</div></div>`;
  return h;
}
// Selling: says exactly what you get and lose, then asks. Nothing is saved until you press Sell.
function sellFlow(b) {
  const d = V.buildings[b.type], back = S.sellValue(b), why = S.check(V, ctx, town, { a: 'remove', id: b.id, m: back }), pts = [];
  if (why) return toast(why, 3500);
  const ws = S.isJob(b.type) ? S.jobsIn(town, b.id).length : 0, st = S.resOf(b) ? Math.floor(S.storage(V, ctx, town, b).st) : 0;
  pts.push(back ? `You get back ${MAT().icon} <b>${fmt(back)}</b>: half the ${esc(MAT().name)} spent on it.` : `You get nothing back: it cost no ${esc(MAT().name)}.`);
  if (b.lvl > 1) pts.push(`All ${b.lvl} levels are lost. A new one starts at level 1.`);
  if (b.up) pts.push(b.lvl < 1 ? 'It stops being built.' : `Its upgrade to level ${b.up.to} is cancelled.`);
  if (st) pts.push(`The ${MAT().icon} ${fmt(st)} waiting inside ${st === 1 ? 'is' : 'are'} collected too.`);
  if (ws) pts.push(`${ws === 1 ? 'The pet working here roams' : `The ${ws} pets working here roam`} the valley until you give ${ws === 1 ? 'it' : 'them'} a new job.`);
  if (d.charm) pts.push(`You lose the ⭐ City Charm it gives.`);
  openModal(`<h2>Sell the <b>${esc(d.name)}</b>?</h2><ul class="pts">${pts.map(p => `<li>${p}</li>`).join('')}</ul>
    <div class="btnrow"><button class="btn" id="sell-no">Keep it</button><button class="btn gold" id="sell-yes">💰 Sell it</button></div>`, m => {
    m.querySelector('#sell-no').onclick = closeModal;
    m.querySelector('#sell-yes').onclick = async e => {
      e.target.disabled = true;
      if (avatar?.act?.b?.id === b.id) endAvatarAct();   // hop off the ride first
      if (inside) leaveBuilding();
      const pre = town.mats, ok = await save({ a: 'remove', id: b.id, m: back });
      closeModal(); if (!ok) return;
      closeSheet(); toast(`💰 Sold the ${d.name}${town.mats > pre ? `: +${fmt(town.mats - pre)} ${MAT().icon}` : ''}`);
    };
  });
}
function petImg(p) { return `<img src="${thumb(p.id)}" alt="" loading="lazy" class="${p.finish ? 'f-' + p.finish : ''}">`; }
function jobLabel(u) { const j = town.jobs[u]; return !j ? '' : j === 'roam' ? 'roaming' : town.b[j] ? 'in ' + bname(town.b[j]) : ''; }
function pickerHTML(box) {
  const bid = sheetFor.picker, b = bid === 'roam' || bid === 'avatar' ? null : town.b[bid];
  const q = (sheetFor.q || '').toLowerCase();
  const score = x => b ? S.power(V, ctx, b, x.pet) : BP.petRate(x.pet);
  const list = MYPETS.filter(x => !q || petName(x.pet).toLowerCase().includes(q) || petLine(x.pet).toLowerCase().includes(q))
    .sort((x, y) => score(y) - score(x) || (petName(x.pet) < petName(y.pet) ? -1 : 1));
  const title = bid === 'avatar' ? 'Walk as…' : bid === 'roam' ? 'Let a pet roam' : `${bicon(b.type)} ${esc(bname(b))}: pick a worker`;
  box.innerHTML = head(title, bid === 'avatar' ? 'Pets with a 3D model look best' : `${S.placed(town)}/${S.beds(V, town)} pets in town`) +
    `<input id="pk-q" type="search" placeholder="Search your ${MYPETS.length} pets" value="${esc(sheetFor.q || '')}" autocomplete="off">
    <div class="pkgrid sbody">${list.map(x => {
      const lab = jobLabel(x.uid), here = b ? town.jobs[x.uid] === bid : bid === 'avatar' ? town.avatar === x.uid : town.jobs[x.uid] === 'roam';
      return `<button class="pk${here ? ' on' : ''}" data-act="choose" data-u="${x.uid}">${petImg(x.pet)}<b>${esc(petName(x.pet))}</b>
        <small>${esc(petLine(x.pet))}${MODELS.has(x.pet.id) ? ' <i class="m3">3D</i>' : ''}</small>
        ${bid === 'avatar' ? '' : `<em>${b ? `+${fmt(score(x))}${b.type === 'bank' ? '🪙' : MAT().icon}/day` : `🪙 ${fmt(score(x))}/day`}</em>`}${lab ? `<u>${esc(lab)}</u>` : ''}</button>`;
    }).join('') || '<p class="note">No pets match.</p>'}</div>`;
  const inp = $('pk-q');
  inp.oninput = () => { sheetFor.q = inp.value; const pos = inp.selectionStart; pickerHTML(box); const i2 = $('pk-q'); i2.focus(); i2.setSelectionRange(pos, pos); };
}
function petCardHTML(u) {
  const x = BYUID[u]; if (!x) return head('Pet') + '<p class="note sbody">This pet left.</p>';
  const p = x.pet, j = town.jobs[u], b = j && town.b[j];
  return head(esc(petName(p)), esc([p.finish, p.size, p.kind].filter(Boolean).join(' · '))) + `<div class="sbody petcard">
    <img src="art/pets/${encodeURIComponent(p.id)}.png" alt="" class="big ${p.finish ? 'f-' + p.finish : ''}">
    <div class="stats"><div><b>🪙 ${fmt(BP.petRate(p))}</b><span>power (coins/day equipped)</span></div>
    <div><b>${b ? `+${fmt(S.power(V, ctx, b, p))}${b.type === 'bank' ? '🪙' : MAT().icon}` : j === 'roam' ? '🐾' : '—'}</b><span>${b ? `a day in the ${esc(bname(b))}` : j === 'roam' ? 'roaming the valley' : 'not in town'}</span></div></div>
    <div class="btnrow">${j ? `<button class="btn" data-act="unjob" data-u="${u}">Send home</button>` : ''}<button class="btn" data-act="avatar" data-u="${u}">🐾 Walk as this pet</button></div></div>`;
}
function visitMenuHTML() {
  const n = Object.keys(town.jobs).length, sp = ownedSpecies().size;
  return head(`👋 ${esc(hostName())}’s valley`, 'You’re visiting: look around, ride, swim and play') + `<div class="sbody">
    <div class="stats"><div><b>${S.hallLvl(town)}</b><span>Town Hall</span></div><div><b>${S.list(town).filter(b => b.lvl >= 1 && b.type !== 'hall').length}</b><span>buildings</span></div><div><b>⭐ ${S.charm(V, town)}</b><span>City Charm</span></div><div><b>${n}</b><span>pets in town</span></div><div><b>${sp}</b><span>different pets</span></div></div>
    <div class="btnrow col">
      <button class="btn" data-act="map">🗺️ City map and fast travel</button>
      ${otherValleys().map(p => `<a class="btn" href="valley.html?visit=${encodeURIComponent(p.tag.replace(/^#/, ''))}">👋 Visit ${esc(p.name)}’s valley</a>`).join('')}
      <a class="btn gold" href="valley.html">🏠 Back to my valley</a>
    </div>
    <p class="note">When you’re both in the same valley you see each other live. Visiting is look-only: you can ride, swim, sit, play and explore, but building, collecting and rewards only happen in your own valley.</p></div>`;
}
const otherValleys = () => BP.CFG.players.filter(p => p.tag !== BP.ME && p.tag !== HOST && BP.valleyFounded(p.tag));
function visitIntro() {
  const pill = document.createElement('a'); pill.className = 'res visitpill'; pill.href = 'valley.html'; pill.title = 'Back to my valley';
  pill.innerHTML = `👋 <b>${esc(hostName())}</b>’s valley · 🏠`; $('r-charm').after(pill);
  toast(`👋 Welcome to ${hostName()}’s valley! Look around: you can’t change anything here.`, 4000);
}
function menuHTML() {
  if (VISIT) return visitMenuHTML();
  const bank = V.buildings.bank;
  return head('🏡 Pet Valley', esc(BP.CFG.players.find(p => p.tag === BP.ME)?.name || '')) + `<div class="sbody">
    <div class="btnrow col">
      <button class="btn gold" data-act="collectall">Collect everything</button>
      <button class="btn" data-act="auto">⚡ Put my best pets to work</button>
      <button class="btn" data-act="pickavatar">🐾 Choose who you walk as</button>
      <button class="btn" data-act="away">📜 While you were away</button>
      <button class="btn" data-act="board">📋 Today's to-dos and places</button>
      <button class="btn" data-act="fishj">🐟 Fish Journal</button>
      <button class="btn" data-act="map">🗺️ City map and fast travel</button>
      ${otherValleys().map(p => `<a class="btn" href="valley.html?visit=${encodeURIComponent(p.tag.replace(/^#/, ''))}">👋 Visit ${esc(p.name)}’s valley</a>`).join('')}
    </div>
    <h3>How it works</h3>
    <ul class="pts">
      <li>🪙 The Coin Bank replaced the 3 equip slots. Each pet there earns ${Math.round(bank.rate[0] * 100)}% of its equipped rate. ${S.capped(V) ? `Collect it in time: it fills for ${bank.capHours[0]}h at full speed${bank.slowHours ? `, ${bank.slowHours[0]}h more at ${Math.round(bank.slowRate * 100)}%` : ''}, then stops.` : 'There’s no limit: it keeps filling however long you’re away.'}</li>
      <li>${MAT().icon} Workshops make ${esc(MAT().name)} for building. ${KIND_ICON[V.buildings.workshop.kind] || ''} ${esc(V.buildings.workshop.kind)} pets get +${Math.round(V.kindBonus * 100)}% there.</li>
      <li>🏛️ The Town Hall's level unlocks more plots, buildings, builders and levels.</li>
      <li>🛏️ Pet Houses set how many pets can have a job or roam. The rest of your collection still visits the city for fun (they don't earn).</li>
      <li>🍬 Kind buildings (Candy Shop, Fruit Farm, Toy Factory, Gym, Temple, Festival Hall, Quarry) make ${esc(MAT().name)}; their own kind works twice as hard there.</li>
      <li>🎡 Fun buildings and 🌳 decorations add ⭐ City Charm: up to +${Math.round((V.charm?.max || 0) * 100)}% ${esc(MAT().name)} everywhere. Coins only ever come from the Coin Bank.</li>
      <li>🪙 Paw Coins are only spent on Coin Bank upgrades (more pets earning coins). Everything else is built with ${esc(MAT().name)} only.</li>
      <li>💰 Tap a building to sell it for half the ${esc(MAT().name)} you spent on it, upgrades too. The Town Hall and Coin Bank can’t be sold.</li>
      <li>🗺️ Outside the fence: the Plaza (south), the Pond (east), the Park (west) and Campfire Hill (north). The 🗺️ button fast-travels anywhere.</li>
      <li>🚪 Walk up to a building's door to go inside. Ride the Carousel and Ferris Wheel, swim, catch a show, play in the Arcade.</li>
      <li>Hold Shift to run.</li>
      <li>On a computer: WASD or the arrow keys to walk, E and F for the buttons that pop up. On a phone: the joystick, or tap where to go.</li>
    </ul></div>`;
}
function wireUI() {
  $('b-menu').onclick = () => openSheet({ menu: true });
  $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
  $('modal').addEventListener('click', e => { if (e.target === $('modal') && town.founded) closeModal(); });
  $('sheetbox').addEventListener('click', async e => {
    const t = e.target.closest('[data-act]'); if (!t || t.disabled) return;
    const act = t.dataset.act, b = sheetFor?.bid && town.b[sheetFor.bid];
    if (act === 'close') return closeSheet();
    if (act === 'collect' && b) { const pre = b.type === 'bank' ? town.coinsIn : town.mats; t.disabled = true; if (await save({ a: 'collect', id: b.id })) toast(`+${fmt((b.type === 'bank' ? town.coinsIn : town.mats) - pre)} ${b.type === 'bank' ? '🪙' : MAT().icon}`); renderSheet(); }
    if (act === 'collectall') { t.disabled = true; await collectAll(); renderSheet(); }
    if (act === 'auto') { t.disabled = true; await autoJobs(); }
    if (act === 'up' && b) { const c = S.costOf(V, b.type, b.lvl + 1); t.disabled = true; if (await save(S.costEvent(V, { a: 'up', id: b.id }, b.type, b.lvl + 1))) toast(`🏗️ Upgrading ${bname(b)} (${dur(c.min * 6e4)})`); renderSheet(); }
    if (act === 'move' && b) { closeSheet(); setMode('build'); startPlace({ type: b.type, id: b.id }); }
    if (act === 'sell' && b) sellFlow(b);
    if (act === 'goin' && b) { closeSheet(); if (mode !== 'walk') setMode('walk'); travelTo(...doorOf(b), () => enterBuilding(town.b[b.id])); }
    if (act === 'mile') { t.disabled = true; const r = +t.dataset.r, w = await claim({ k: 'museum', r }); toast(w ? `🖼️ Collection milestone! ${rewardTxt(w)}` : 'Not yet!'); renderSheet(); }
    if (act === 'go') { closeSheet(); const [x, z] = t.dataset.at.split(',').map(Number); if (mode !== 'walk') setMode('walk'); travelTo(x, z); }
    if (act === 'map') return openSheet({ map: true });
    if (act === 'pick') openSheet({ picker: t.dataset.bid, back: sheetFor });
    if (act === 'pickavatar') openSheet({ picker: 'avatar', back: sheetFor });
    if (act === 'board') return openSheet({ board: true });
    if (act === 'claimday') { t.disabled = true; return claimDay(); }
    if (act === 'fishj') return openSheet({ fish: true });
    if (act === 'away') { closeSheet(); LSV.set('seen_' + KEY, Math.min(LSV.get('seen_' + KEY, now()), now() - 864e5)); awayFlow(); }
    if (act === 'unjob') { t.disabled = true; await save({ a: 'job', u: t.dataset.u, to: '' }); renderSheet(); }
    if (act === 'avatar') { t.disabled = true; if (await save({ a: 'avatar', u: t.dataset.u })) { closeSheet(); toast('🐾 Walking as ' + petName(BYUID[t.dataset.u].pet)); } }
    if (act === 'choose') {
      const u = t.dataset.u, to = sheetFor.picker, back = sheetFor.back;
      t.disabled = true;
      const ok = to === 'avatar' ? await save({ a: 'avatar', u }) : await save({ a: 'job', u, to });
      if (ok) { if (back) openSheet(back); else closeSheet(); }
      else t.disabled = false;
    }
  });
  $('m-walk').onclick = () => setMode('walk');
  $('m-build').onclick = () => setMode('build');
  $('near').onclick = e => { const b = e.target.closest('[data-i]'); if (b) NEAR[+b.dataset.i]?.run(); };
  $('fishui').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; if (b.dataset.f === 'main') fishMain(); else endFishing(); };
  $('r-todo').onclick = () => openSheet({ board: true });
  $('b-map').onclick = () => openSheet({ map: true });
  $('r-charm').onclick = () => openSheet({ bid: 'hall' });
  renderTodoChip();
}
let mode = 'walk';
function setMode(m) {
  if (VISIT && m === 'build') return;
  mode = m; $('m-walk').classList.toggle('on', m === 'walk'); $('m-build').classList.toggle('on', m === 'build');
  $('buildbar').hidden = m !== 'build'; $('joy').hidden = m !== 'walk' || !TOUCH;
  controls.enabled = m === 'build';
  if (m === 'build') { if (inside) leaveBuilding(); if (FISHING) endFishing(); endAvatarAct(); endTour(); }
  nearSig = '';
  if (m === 'build') { controls.target.set(avatar ? avatar.obj.position.x : 0, 0, avatar ? avatar.obj.position.z : 0); camera.position.set(controls.target.x + 12, 22, controls.target.z + 18); controls.update(); }
  else cancelPlace();
  $('near').hidden = true;
  renderBuildbar();
}
let bbSig = '', bbTab = 'jobs';
const BB_TABS = [['jobs', '🔨 Jobs'], ['homes', '🏠 Homes'], ['fun', '🎡 Fun'], ['decor', '🌳 Decor']];
function renderBuildbar() {
  if (mode !== 'build' || !town) return;
  const items = Object.entries(V.buildings).filter(([, d]) => d.cost[1] && (d.group || 'jobs') === bbTab).map(([type, d]) => {
    const n = S.ofType(town, type).length, mx = S.maxCount(V, town, type), c = S.costOf(V, type, 1), un = S.unlockLvl(V, type);
    const why = !mx ? `🔒 Town Hall ${un}` : n >= mx ? '' : !d.deco && S.busy(town) >= S.builders(V, town) ? 'builders busy' : town.mats < c.mats ? `needs ${MAT().icon} ${fmt(c.mats)}` : '';
    return { type, d, n, mx, c, why };
  }).sort((a, b) => (!a.mx) - (!b.mx) || (S.unlockLvl(V, a.type) || 0) - (S.unlockLvl(V, b.type) || 0));
  const sig = JSON.stringify([bbTab, items.map(i => [i.why, i.n, i.mx]), placing?.type, S.charm(V, town)]);
  if (sig === bbSig) return; bbSig = sig;
  $('buildbar').innerHTML = `<div class="bbtabs">${BB_TABS.map(([k, l]) => `<button class="bt${k === bbTab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}<span class="charm">⭐ ${S.charm(V, town)} charm · +${(S.charmBonus(V, town) * 100).toFixed(1)}% ${MAT().icon}</span></div>
    <div class="bbrow">${items.map(i => `<button class="bb${placing?.type === i.type && !placing.id ? ' on' : ''}" data-type="${i.type}" ${!i.mx || i.n >= i.mx ? 'disabled' : ''} title="${esc(i.d.desc || '')}">
    <i>${i.d.icon}</i><b>${esc(i.d.name)}</b><small>${!i.mx ? esc(i.d.desc || '').slice(0, 34) : i.n >= i.mx ? `${i.n}/${i.mx} built` : `${MAT().icon} ${fmt(i.c.mats)}${i.c.coins ? ` · 🪙 ${fmt(i.c.coins)}` : ''}`}</small>${i.d.charm ? `<small>⭐ +${i.d.charm}${i.d.deco ? '' : '/level'}</small>` : ''}${i.why ? `<u${!i.mx ? ' class="lock"' : ''}>${esc(i.why)}</u>` : ''}</button>`).join('')}</div>
    <p class="note">Tap a building to open it or move it. Drag to look around, pinch or scroll to zoom.</p>`;
  $('buildbar').querySelectorAll('[data-tab]').forEach(el => el.onclick = () => { bbTab = el.dataset.tab; bbSig = ''; renderBuildbar(); });
  $('buildbar').querySelectorAll('[data-type]').forEach(el => el.onclick = () => placing?.type === el.dataset.type && !placing.id ? cancelPlace() : startPlace({ type: el.dataset.type }));
}

// ---------- 3D ----------
const loader = new GLTFLoader(), texLoader = new THREE.TextureLoader(), modelCache = {};
function loadModel(id) {
  if (!modelCache[id]) modelCache[id] = new Promise(res => loader.load(`art/models/${encodeURIComponent(id)}.glb`, g => res(g.scene), undefined, () => res(null)));
  return modelCache[id];
}
let renderer, scene, camera, controls, sun, hemi, world, groundMesh, areaMesh, fenceGroup, treeGroup, lampLights = [], water;
const raycaster = new THREE.Raycaster(), ptr = new THREE.Vector2();
const W = () => V.world;
const CENTER = () => V.center ?? W() / 2;   // the plot at the middle of the island
const cx = x => (x - CENTER()) * CELL;   // plot -> world
const toPlot = w => w / CELL + CENTER();   // world -> plot
function initThree() {
  const cv = $('cv');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd8ff); scene.fog = new THREE.Fog(0x9fd8ff, 70, 190);
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  camera.position.set(0, 30, 30);
  hemi = new THREE.HemisphereLight(0xdff3ff, 0x5a7a3a, 1.1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff2d6, 2.2); sun.castShadow = true;
  sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -24; sc.right = sc.top = 24; sc.near = 1; sc.far = 120;
  scene.add(sun, sun.target);
  controls = new OrbitControls(camera, cv);
  controls.enableDamping = true; controls.maxPolarAngle = 1.25; controls.minDistance = 8; controls.maxDistance = 70; controls.enabled = false;
  controls.screenSpacePanning = false;
  world = new THREE.Group(); scene.add(world);
  // water all around, the island, the locked land (darker) and the unlocked plots
  water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0x3fa9e0, roughness: .25, metalness: .1 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.6; scene.add(water);
  const isl = new THREE.Mesh(new THREE.CylinderGeometry(ISL() + 0.4, ISL() + 1.2, 1.2, 64), new THREE.MeshStandardMaterial({ color: 0xd9c38a, roughness: 1 }));
  isl.position.y = -0.62; isl.receiveShadow = true; scene.add(isl);
  groundMesh = new THREE.Mesh(new THREE.CircleGeometry(ISL() - 1.0, 64), new THREE.MeshStandardMaterial({ color: 0x5f9e45, roughness: 1 }));
  groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.y = -0.01; groundMesh.receiveShadow = true; scene.add(groundMesh);
  areaMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
  areaMesh.rotation.x = -Math.PI / 2; areaMesh.receiveShadow = true; scene.add(areaMesh);
  fenceGroup = new THREE.Group(); treeGroup = new THREE.Group(); scene.add(fenceGroup, treeGroup);
  buildPlaces();
  addEventListener('resize', resize); resize();
  initInput();
  renderer.setAnimationLoop(frame);
}
function grassTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#7cc957'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#74bf50'; x.fillRect(0, 0, 32, 32); x.fillRect(32, 32, 32, 32);
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 62 : 50; camera.updateProjectionMatrix(); }

// the unlocked area, its fence, the forest on the land that's still locked, scenery
let areaSig = '';
function syncLand() {
  const [x0, y0, x1, y1] = S.area(V, S.hallLvl(town) || 1), sig = [x0, y0, x1, y1].join();
  if (sig === areaSig) return; areaSig = sig;
  const w = (x1 - x0) * CELL;
  areaMesh.scale.set(w, w, 1); areaMesh.position.set(cx((x0 + x1) / 2), 0, cx((y0 + y1) / 2));
  areaMesh.material.map.repeat.set(x1 - x0, y1 - y0);
  fenceGroup.clear(); treeGroup.clear(); lampLights = [];
  const wood = new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: .9 });
  const post = new THREE.BoxGeometry(0.18, 0.7, 0.18), rail = new THREE.BoxGeometry(CELL, 0.1, 0.08);
  const mid = CENTER(), gate = i => i === mid - 1 || i === mid, fb = [], fc = [];   // a gate (two plots wide) in the middle of each side
  for (let i = x0; i <= x1; i++) for (const y of [y0, y1]) { if (i !== mid) { const m = new THREE.Mesh(post, wood); m.position.set(cx(i), 0.35, cx(y)); fenceGroup.add(m); } if (i < x1 && !gate(i)) { const r = new THREE.Mesh(rail, wood); r.position.set(cx(i) + CELL / 2, 0.5, cx(y)); fenceGroup.add(r); } }
  for (let j = y0; j <= y1; j++) for (const x of [x0, x1]) { if (j !== mid) { const m = new THREE.Mesh(post, wood); m.position.set(cx(x), 0.35, cx(j)); fenceGroup.add(m); } if (j < y1 && !gate(j)) { const r = new THREE.Mesh(rail, wood); r.rotation.y = Math.PI / 2; r.position.set(cx(x), 0.5, cx(j) + CELL / 2); fenceGroup.add(r); } }
  for (const z of [cx(y0), cx(y1)]) for (const [a, b] of [[cx(x0), cx(mid - 1)], [cx(mid + 1), cx(x1)]]) fb.push({ x: (a + b) / 2, z, hx: (b - a) / 2 + 0.05, hz: 0.12 });
  for (const x of [cx(x0), cx(x1)]) for (const [a, b] of [[cx(y0), cx(mid - 1)], [cx(mid + 1), cx(y1)]]) fb.push({ x, z: (a + b) / 2, hx: 0.12, hz: (b - a) / 2 + 0.05 });
  // lamps at the corners
  for (const [lx, ly] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const g = new THREE.Group(); g.position.set(cx(lx) + (lx === x0 ? -0.6 : 0.6), 0, cx(ly) + (ly === y0 ? -0.6 : 0.6));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x333344 })); pole.position.y = 1.2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc860, emissiveIntensity: 0 })); bulb.position.y = 2.5;
    const light = new THREE.PointLight(0xffc860, 0, 14, 1.6); light.position.y = 2.5;
    g.add(pole, bulb, light); fenceGroup.add(g); lampLights.push({ bulb, light });
  }
  // the forest and meadow: a fixed scatter on the island, only where the land is still locked (instanced, so a big
  // island stays quick). Unlocking land clears the trees on it.
  const R = S.makeRng(hash(V.seed + KEY)), rad = ISL() - 1.8, road = 3.2;
  const keepOut = (x, z, pad) => { const px = toPlot(x), py = toPlot(z); if (px > x0 - pad && px < x1 + pad && py > y0 - pad && py < y1 + pad) return true; if (Math.abs(x) < road || Math.abs(z) < road) return true; return Object.values(PLACES).some(pl => Math.hypot(x - pl.x, z - pl.z) < pl.r + 2.2); };
  const trees = [], bushes = [], rocks = [], blooms = [];
  for (let i = 0; i < 1400; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d, kind = R(), sc2 = 0.7 + R() * 0.7, col = R();
    if (keepOut(x, z, kind < 0.62 ? 0.8 : 0.3)) continue;
    if (kind < 0.62) trees.push({ x, z, s: sc2, cone: R() < 0.45, col }); else if (kind < 0.8) bushes.push({ x, z, s: sc2, col }); else if (kind < 0.88) rocks.push({ x, z, s: sc2, col }); else blooms.push({ x, z, s: sc2, col });
  }
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), colr = new THREE.Color();
  const inst = (geo, mat, list, place) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => { place(t, pv, sv, colr); q.setFromAxisAngle(up, t.col * 6.28); mtx.compose(pv, q, sv); m.setMatrixAt(i, mtx); m.setColorAt(i, colr); }); m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; treeGroup.add(m); };
  const leafCols = [0x3f8f3a, 0x4fa548, 0x2f7a3f, 0x5fb84a, 0x3a9a50], white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 });
  inst(new THREE.CylinderGeometry(0.15, 0.2, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1 }), trees, (t, p, sc, c) => { p.set(t.x, 0.45 * t.s, t.z); sc.setScalar(t.s); c.set(0xffffff); });
  inst(new THREE.ConeGeometry(0.9, 2.2, 7), white, trees.filter(t => t.cone), (t, p, sc, c) => { p.set(t.x, 1.8 * t.s, t.z); sc.setScalar(t.s); c.setHex(leafCols[Math.floor(t.col * 5)]); });
  inst(new THREE.IcosahedronGeometry(0.95, 1), white, trees.filter(t => !t.cone), (t, p, sc, c) => { p.set(t.x, 1.55 * t.s, t.z); sc.setScalar(t.s); c.setHex(leafCols[Math.floor(t.col * 5)]); });
  inst(new THREE.IcosahedronGeometry(0.5, 1), white, bushes, (t, p, sc, c) => { p.set(t.x, 0.3 * t.s, t.z); sc.set(t.s * 1.2, t.s * 0.8, t.s); c.setHex(leafCols[Math.floor(t.col * 5)]).offsetHSL(0, 0, -0.04); });
  inst(new THREE.DodecahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), rocks, (t, p, sc, c) => { p.set(t.x, 0.18 * t.s, t.z); sc.set(t.s, t.s * 0.7, t.s); c.setHSL(0.08, 0.08, 0.5 + t.col * 0.15); });
  inst(new THREE.SphereGeometry(0.12, 6, 4), white, blooms.flatMap(b => [0, 1, 2, 3, 4].map(k => ({ x: b.x + Math.cos(k * 1.3) * 0.4 * b.s, z: b.z + Math.sin(k * 1.3) * 0.4 * b.s, s: 1, col: b.col }))), (t, p, sc, c) => { p.set(t.x, 0.14, t.z); sc.setScalar(1); c.setHex([0xff7aa8, 0xffd75e, 0xb57bff, 0xffffff, 0xff9a5a][Math.floor(t.col * 5)]); });
  for (const t of trees) fc.push({ x: t.x, z: t.z, r: 0.36 * t.s });
  for (const t of rocks) fc.push({ x: t.x, z: t.z, r: 0.35 * t.s });
  STATIC = { boxes: fb.concat(PSTATIC.boxes), circles: fc.concat(PSTATIC.circles), bridges: PSTATIC.bridges, v: (STATIC.v || 0) + 1 };
  navSync(); syncGates();
}

// ---------- buildings ----------
const bObjs = new Map();   // id -> { obj, sig, label, bubble }
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
function roof(w, h, d, mat, y) {   // a pitched roof (triangular prism)
  const g = new THREE.CylinderGeometry(0.0001, 1, 1, 4, 1); g.rotateY(Math.PI / 4);
  const m = new THREE.Mesh(g, mat); m.scale.set(w * 0.72, h, d * 0.72); m.position.y = y + h / 2; m.castShadow = true; return m;
}
const ROOF = [0xd9534f, 0x3f7fd9, 0x9b59b6, 0xe67e22, 0x2eaa6a, 0xe0b030];
const cityH = id => ({ THREE, box, roof, cyl, M, textPlane, canvasTex, R: S.makeRng(hash(id)) });
const isDeco = type => !!V.buildings[type]?.deco;
function makeBuilding(b) {
  let g = new THREE.Group();
  const n = V.buildings[b.type].size * CELL, L = Math.max(1, b.lvl), s = isDeco(b.type) ? 1 : 0.86 + L * 0.03;
  const col = ROOF[hash(b.id) % ROOF.length];
  const city = makeCity(b.type, L, n, cityH(b.id));
  if (city) { g = city; if (g.userData.statueAt) statuePet(g, g.userData.statueAt); }
  else if (b.type === 'hall') {
    const w = n * 0.78;
    g.add(box(w, 0.5, w, M(0xbfb6a8), 0, 0.25, 0));
    g.add(box(w * 0.82, 1.6 + L * 0.35, w * 0.7, M(0xf3e6c8), 0, 0.5 + (1.6 + L * 0.35) / 2, 0));
    const top = 0.5 + 1.6 + L * 0.35;
    g.add(roof(w * 0.95, 1.4, w * 0.85, M(0xc0392b), top));
    if (L >= 3) { g.add(box(1, 1.4, 1, M(0xf3e6c8), 0, top + 1.2, 0)); g.add(roof(1.3, 0.9, 1.3, M(0xc0392b), top + 1.9)); }
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20), M(0xffffff, { emissive: 0x332200 })); clock.rotation.x = Math.PI / 2; clock.position.set(0, top - 0.55, w * 0.35 + 0.05); g.add(clock);
    g.add(box(0.9, 1.2, 0.1, M(0x6b4226), 0, 1.1, w * 0.35 + 0.02));
    const flag = new THREE.Group(); flag.position.set(w * 0.3, top, -w * 0.2);
    flag.add(box(0.06, 2.2, 0.06, M(0xdddddd), 0, 1.1, 0)); const fl = box(0.7, 0.45, 0.03, M(0xffc93c, { emissive: 0x332200 }), 0.38, 1.95, 0); flag.add(fl); g.userData.flag = fl;
    g.add(flag);
  } else if (b.type === 'bank') {
    const w = n * 0.8;
    g.add(box(w, 0.35, w * 0.8, M(0xd8d2c4), 0, 0.17, 0));
    g.add(box(w * 0.86, 1.7 + L * 0.2, w * 0.6, M(0xf5f1e6), 0, 0.35 + (1.7 + L * 0.2) / 2, -0.15));
    const top = 0.35 + 1.7 + L * 0.2;
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, top - 0.35, 10), M(0xffffff)); c.position.set(-w * 0.33 + i * w * 0.22, 0.35 + (top - 0.35) / 2, w * 0.28); c.castShadow = true; g.add(c); }
    g.add(box(w * 0.95, 0.3, w * 0.8, M(0xd8d2c4), 0, top + 0.15, 0));
    g.add(roof(w * 0.95, 0.8, w * 0.8, M(0x2e86de), top + 0.3));
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 24), M(0xffc93c, { metalness: .7, roughness: .3, emissive: 0x442a00 }));
    coin.rotation.x = Math.PI / 2; coin.position.y = top + 1.6; g.add(coin); g.userData.spin = coin;
  } else if (b.type === 'workshop') {
    const w = n * 0.8;
    g.add(box(w, 1.6 + L * 0.15, w * 0.75, M(0xb07a4a), 0, (1.6 + L * 0.15) / 2, 0));
    const top = 1.6 + L * 0.15;
    g.add(roof(w * 1.05, 1.0, w * 0.85, M(col), top));
    g.add(box(0.4, 1.4, 0.4, M(0x8a8a8a), w * 0.28, top + 0.5, -w * 0.15));
    g.add(box(1.1, 1.0, 0.1, M(0x5a3a1c), 0, 0.5, w * 0.38));
    const gear = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 6, 10), M(0x9aa4b0, { metalness: .6, roughness: .4 }));
    gear.position.set(-w * 0.22, top - 0.4, w * 0.39); g.add(gear); g.userData.gear = gear;
    const pile = box(0.5, 0.3, 0.3, M(0xc0583c), w * 0.36, 0.15, w * 0.5); g.add(pile);
  } else if (b.type === 'house') {
    const w = n * 0.62;
    g.add(box(w, 1.1 + L * 0.12, w * 0.85, M(0xfaf0dc), 0, (1.1 + L * 0.12) / 2, 0));
    const top = 1.1 + L * 0.12;
    g.add(roof(w * 1.15, 1.0, w, M(col), top));
    g.add(box(0.45, 0.75, 0.06, M(0x7a4a2a), 0, 0.37, w * 0.43));
    g.add(box(0.36, 0.36, 0.06, M(0xaee4ff, { emissive: 0x000000 }), w * 0.28, top * 0.6, w * 0.43));
    g.userData.win = g.children[g.children.length - 1];
    if (L >= 3) g.add(box(0.3, 0.8, 0.3, M(0x9a6a5a), -w * 0.25, top + 0.7, 0));
  }
  // level stars on a little sign
  for (let i = 0; i < Math.min(L, 5) && b.lvl >= 1 && !isDeco(b.type); i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), M(0xffd75e, { emissive: 0x664400 })); st.position.set((i - (L - 1) / 2) * 0.26, 0.12, n / 2 - 0.12); g.add(st); }
  g.scale.setScalar(s);
  // being built / upgraded: scaffolding
  if (b.up) {
    const sm = M(0xe8b04a), w = n * 0.85, h = 2.6;
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.1, h, 0.1, sm, px * w / 2, h / 2, pz * w / 2));
    for (const y of [0.9, 1.8]) { g.add(box(w, 0.06, 0.06, sm, 0, y, w / 2)); g.add(box(w, 0.06, 0.06, sm, 0, y, -w / 2)); g.add(box(0.06, 0.06, w, sm, w / 2, y, 0)); g.add(box(0.06, 0.06, w, sm, -w / 2, y, 0)); }
    if (b.lvl < 1) g.children.forEach(c => { if (c.material && c.material !== sm) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = 0.35; } });
  }
  const wrap = new THREE.Group();
  if (!isDeco(b.type)) { const pad = new THREE.Mesh(new THREE.PlaneGeometry(n - 0.2, n - 0.2), M(b.type === 'garden' ? 0x9fd07a : 0xcdb68a)); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.01; pad.receiveShadow = true; wrap.add(pad); }
  wrap.add(g); wrap.rotation.y = ROT(b); wrap.userData.bid = b.id; wrap.userData.inner = g;
  wrap.traverse(o => { o.userData.bid = b.id; });
  return wrap;
}
// a golden copy of the pet you walk as, on top of a Pet Statue
function statuePet(g, y) {
  const x = town?.avatar && BYUID[town.avatar]; if (!x) return;
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd75e, metalness: .85, roughness: .28, emissive: 0x2a1a00 }), h = 1.3;
  const holder = new THREE.Group(); holder.position.y = y; g.add(holder);
  if (MODELS.has(x.pet.id)) loadModel(x.pet.id).then(src => { if (!src) return; const m = fitModel(src, h, h); m.traverse(o => { if (o.isMesh) o.material = gold; }); holder.add(m); });
  else { const sd = standee(x.pet.id, h); sd.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(0xffd75e); o.material.metalness = .8; o.material.roughness = .3; } }); sd.userData.billboard = null; holder.add(sd); }
}
function bCenter(b) { const n = V.buildings[b.type].size; return [cx(b.x + n / 2), cx(b.y + n / 2)]; }
// Buildings can face 4 ways (b.o = quarter turns, 0 = front towards +z). Every footprint is square, so turning never changes
// the plots it covers. turn() takes a building-local offset (x across, z towards its front) to a world offset.
const QT = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // cos, sin of each quarter turn
const ROT = b => ((b.o || 0) & 3) * Math.PI / 2;
function turn(b, x, z) { const [c, s] = QT[(b.o || 0) & 3]; return [x * c + z * s, -x * s + z * c]; }
function bAt(b, x, z) { const [bx, bz] = bCenter(b), [dx, dz] = turn(b, x, z); return [bx + dx, bz + dz]; }
// text labels and the "ready to collect" bubbles
function labelSprite(text, sub, color = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 80; const x = c.getContext('2d');
  x.fillStyle = 'rgba(18,15,36,.72)'; roundRect(x, 4, 8, 248, sub ? 64 : 44, 18); x.fill();
  x.fillStyle = color; x.font = '26px "Lilita One", system-ui'; x.textAlign = 'center'; x.fillText(text, 128, 38);
  if (sub) { x.fillStyle = '#ffd75e'; x.font = '800 18px Nunito, system-ui'; x.fillText(sub, 128, 62); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(3.2, 1, 1); sp.renderOrder = 10; return sp;
}
function roundRect(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
function bubbleSprite(icon) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.arc(48, 44, 38, 0, 7); x.fill(); x.beginPath(); x.moveTo(36, 76); x.lineTo(48, 94); x.lineTo(60, 76); x.fill();
  x.font = '44px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, 48, 46);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(1.3, 1.3, 1); sp.renderOrder = 11; return sp;
}
function syncBuildings() {
  const seen = new Set();
  for (const b of S.list(town)) {
    seen.add(b.id);
    const sig = [b.type, b.x, b.y, b.o || 0, b.lvl, !!b.up].join();
    let o = bObjs.get(b.id);
    if (!o || o.sig !== sig) {
      if (o) o.obj.removeFromParent();
      const obj = makeBuilding(b), [x, z] = bCenter(b); obj.position.set(x, 0, z); world.add(obj);
      o = { obj, sig, label: null, labelTxt: '', bubble: null }; bObjs.set(b.id, o);
    }
  }
  for (const [id, o] of bObjs) if (!seen.has(id)) { o.obj.removeFromParent(); o.label?.removeFromParent(); o.bubble?.removeFromParent(); bObjs.delete(id); }
  updateLabels(); citySig = ''; citySync(); dnLast = -1;
}
function updateLabels() {
  for (const b of S.list(town)) {
    const o = bObjs.get(b.id); if (!o) continue;
    const [x, z] = bCenter(b), n = V.buildings[b.type].size;
    const txt = `${bname(b)}${b.lvl >= 1 ? ' · ' + b.lvl : ''}`, sub = b.up ? `🏗️ ${dur(b.up.done - now())}` : '';
    if (o.labelTxt !== txt + sub) {
      o.label?.removeFromParent(); o.label = labelSprite(txt, sub); o.labelTxt = txt + sub;
      o.label.position.set(x, b.type === 'hall' ? 7 : isDeco(b.type) ? 3 : b.type === 'wheel' ? 8.5 : b.type === 'casino' ? 7.6 : V.buildings[b.type].size >= 3 ? 6 : 4.6, z); world.add(o.label);
    }
    o.label.visible = isDeco(b.type) ? mode === 'build' && !!placing : mode === 'build' || !!b.up || (avatar && Math.hypot(avatar.obj.position.x - x, avatar.obj.position.z - z) < n * CELL * 0.9 + 3);
    const st = S.resOf(b) ? S.storage(V, ctx, town, b) : null, show = !VISIT && st && st.st >= 1 && (st.full || st.slow || st.st >= pileOf(st) * 0.25);
    const gifts = !VISIT && b.type === 'hall' && S.giftsWaiting(V, town).length;
    if ((show || gifts) && !o.bubble) { o.bubble = bubbleSprite(gifts ? '🎁' : b.type === 'bank' ? '🪙' : MAT().icon); o.bubble.userData.collect = gifts ? 'gift' : b.id; o.bubble.position.set(x, b.type === 'hall' ? 5.6 : 3.4, z); world.add(o.bubble); }
    else if (!(show || gifts) && o.bubble) { o.bubble.removeFromParent(); o.bubble = null; }
    if (o.bubble) o.bubble.userData.full = !!(st && st.full);
  }
}

// ---------- pets ----------
const pets = new Map();   // uid -> { obj, body, mode, home, tx, tz, wait, phase, hop }
let avatar = null;
function sizeH(p) { return (p.kind === 'kaiju' ? 1.35 : 1.0) * (SIZE_H[p.size] || 1); }
function fitModel(src, height, maxW) {
  const m = src.clone(true);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const bx = new THREE.Box3().setFromObject(m), size = bx.getSize(new THREE.Vector3());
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
  g.add(card); g.userData.billboard = card; return g;
}
function makePet(uid, pet) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const h = sizeH(pet);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35 * h, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; root.add(shadow);
  if (pet.kind === 'olympian') {   // Olympians shimmer gold
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38 * h, 0.03, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd75e })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; root.add(ring); root.userData.shimmer = ring;
  }
  if (pet.kind === 'sin') {   // Sins walk in a dark crimson aura
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4 * h, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color: 0xd4145a })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; root.add(ring); root.userData.sinRing = ring;
  }
  if (MODELS.has(pet.id)) loadModel(pet.id).then(src => {
    if (!src) { body.add(standee(pet.id, h)); return; }
    const m = fitModel(src, h, h * 1.1); applyFinish(m, pet.id, pet.finish); body.add(m);
  });
  else { const s = standee(pet.id, h); body.add(s); root.userData.billboard = s.userData.billboard; }
  root.traverse(o => { o.userData.uid = uid; });
  root.userData.uid = uid;
  return { obj: root, body, phase: (hash(uid) % 1000) / 160, hop: 0, wait: 0, tx: null, tz: null, h };
}
let petSig = '';
function syncPets() {
  // which pets to draw: your avatar, then pets in town by power (phones draw fewer)
  const inTown = Object.keys(town.jobs).filter(u => BYUID[u]).sort((a, b) => BP.petRate(BYUID[b].pet) - BP.petRate(BYUID[a].pet) || (a < b ? -1 : 1));
  const av = VISIT ? ME_AV?.uid : town.avatar && BYUID[town.avatar] ? town.avatar : (inTown[0] || MYPETS.slice().sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet))[0]?.uid);
  const fu = friendHere() ? FR.s.uid : null;   // the pet they walk as isn't strolling around too
  const draw = inTown.filter(u => u !== av && u !== fu).slice(0, DRAW_MAX);
  // the rest of your collection visits the city too (no job, no pay): a different few every day
  const day = todayKey(), seenIds = new Set(draw.map(u => BYUID[u].pet.id));
  const visitors = MYPETS.filter(x => x.uid !== av && x.uid !== fu && !town.jobs[x.uid]).sort((a, b) => hash(a.uid + day) - hash(b.uid + day))
    .filter(x => { if (seenIds.has(x.pet.id)) return false; seenIds.add(x.pet.id); return true; }).slice(0, Math.max(0, DRAW_MAX - draw.length)).map(x => x.uid);
  draw.push(...visitors);
  const sig = JSON.stringify([av, draw.map(u => [u, town.jobs[u]]), areaSig, S.list(town).map(b => [b.id, b.x, b.y])]);
  if (sig === petSig) return; petSig = sig;
  const keep = new Set([av, ...draw]);
  if (inside && avatar && av !== avatar.uid) leaveBuilding();
  for (const [u, p] of pets) if (!keep.has(u)) { resetPet(p); p.obj.removeFromParent(); pets.delete(u); }
  for (const u of keep) {
    if (!u || !BYUID[u]) continue;
    let p = pets.get(u);
    if (!p) { p = makePet(u, BYUID[u].pet); pets.set(u, p); world.add(p.obj); const [hx, hz] = homeSpot(u), [x, z] = freeNear(hx, hz); p.obj.position.set(x, 0, z); }
    const md = u === av ? 'avatar' : !town.jobs[u] ? 'visit' : town.jobs[u] === 'roam' ? 'roam' : 'work';
    if (p.mode !== md || p.home !== town.jobs[u]) { resetPet(p); p.mode = md; p.home = town.jobs[u]; }
    if (!p.nav) p.nav = OUT;
  }
  const was = avatar?.uid;
  avatar = av ? { uid: av, p: pets.get(av), obj: pets.get(av).obj } : null;
  if (avatar && was !== av) {
    for (const p of pets.values()) if (p.ring) { p.ring.removeFromParent(); p.ring = null; }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42 * avatar.p.h, 0.52 * avatar.p.h, 28), new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: .9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; avatar.obj.add(ring); avatar.p.ring = ring;
    const [ax, az] = freeNear(...bAt(town.b.hall, 0, V.buildings.hall.size * CELL / 2 + 1.2)); avatar.obj.position.set(ax, 0, az);
  }
}
// where a worker stands: spread around the free sides of its building (front first), never inside anything
const spotCache = new Map();
function workSpots(b) {
  const key = [b.id, b.x, b.y, b.o || 0, areaSig, S.list(town).map(x => x.id + x.x + ',' + x.y).join('|')].join(';');
  if (spotCache.has(key)) return spotCache.get(key);
  const n = V.buildings[b.type].size * CELL, [x, z] = bCenter(b), r = n / 2 * 0.86 + 0.55, out = [];
  // walk the outline: front edge, right, back, left, a point every 0.9 units
  const per = Math.round(n / 0.9);
  const edges = [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]];
  for (const [[ax, az], [bx2, bz2]] of edges) for (let i = 0; i < per; i++) {
    const f = (i + 0.5) / per, px = x + (ax + (bx2 - ax) * f) * r, pz = z + (az + (bz2 - az) * f) * r;
    if (!blocked(px, pz, PR + 0.1)) out.push([px, pz]);
  }
  // the front edge comes first: spread the first workers out from its middle
  const [fx, fz] = turn(b, 0, 1), [sx, sz] = turn(b, 1, 0), lz = q => (q[0] - x) * fx + (q[1] - z) * fz, lx = q => Math.abs((q[0] - x) * sx + (q[1] - z) * sz);
  const front = out.filter(q => lz(q) > r - 0.01), rest = out.filter(q => lz(q) <= r - 0.01);
  front.sort((p, q) => lx(p) - lx(q)); out.length = 0; out.push(...front, ...rest);
  if (spotCache.size > 200) spotCache.clear();
  spotCache.set(key, out); return out;
}
function homeSpot(u) {
  const bid = town.jobs[u], b = town.b[bid];
  if (!b) return randomSpot(S.makeRng(hash(u)));
  const ws = S.jobsIn(town, bid), i = Math.max(0, ws.indexOf(u)), spots = workSpots(b);
  if (!spots.length) { const [x, z] = bCenter(b); return freeNear(x, z); }
  return spots[i % spots.length];
}
// blocked plots: building footprints and outside the unlocked area
// ---------- walking: collision and paths ----------
// A "nav" is somewhere you can walk: the island outdoors, or a room inside a building. Only a building's drawn body
// blocks (its paved pad is walkable); fences have gates; trees, props and the pond block too, but the dock is walkable.
// Pets are circles of radius PR that get pushed out of boxes and circles, so they slide along walls and round corners.
const PR = 0.32, BODY = { hall: [0.76, 0.7], bank: [0.8, 0.78], workshop: [0.86, 0.72], house: [0.74, 0.66] };   // width, depth of the drawn body (roof)
const ISL = () => (W() / 2 + 13) * CELL;   // the island's radius: room for the whole town plus the places round it
let AREA = [0, 0, 0, 0];   // the fenced town
let STATIC = { boxes: [], circles: [], bridges: [] };   // fences, trees and the places' props (rebuilt with the land)
const OUT = { sig: '', grid: null, boxes: [], circles: [], bridges: [], bbox: [0, 0, 0, 0], R: 0 };
function bodyBox(b) { return bodyBoxes(b)[0] || { x: bCenter(b)[0], z: bCenter(b)[1], hx: 0.2, hz: 0.2 }; }
function bodyBoxes(b) {
  const [bx, bz] = bCenter(b), k = V.buildings[b.type].size * CELL / 2 * (isDeco(b.type) ? 1 : 0.86 + Math.max(1, b.lvl) * 0.03);
  const odd = (b.o || 0) & 1, box1 = (x, z, w, d) => { const [dx, dz] = turn(b, x * k, z * k); return { x: bx + dx, z: bz + dz, hx: (odd ? d : w) * k, hz: (odd ? w : d) * k }; };
  if (COLLIDERS[b.type]) return COLLIDERS[b.type].map(([x, z, w, d]) => box1(x, z, w, d));
  const [fw, fd] = BODY[b.type] || [0.8, 0.8]; return [box1(0, 0, fw, fd)];
}
function navSync() {
  const list = town?.founded ? S.list(town) : [];
  const sig = areaSig + '|' + STATIC.v + '|' + list.map(b => [b.id, b.type, b.x, b.y, b.o || 0, b.lvl].join()).join(';');
  if (sig === OUT.sig) return; OUT.sig = sig;
  const [x0, y0, x1, y1] = S.area(V, S.hallLvl(town) || 1);
  AREA = [cx(x0), cx(y0), cx(x1), cx(y1)];
  OUT.R = ISL() - 0.9; OUT.bbox = [-OUT.R, -OUT.R, OUT.R, OUT.R];
  OUT.boxes = list.flatMap(bodyBoxes).concat(STATIC.boxes); OUT.circles = STATIC.circles; OUT.bridges = STATIC.bridges;
  OUT.grid = null; spotCache.clear(); hashNav(OUT);
}
// a coarse grid of buckets, so collision checks only look at what's nearby (the island has a lot of trees)
const HB = 6, EMPTYB = { boxes: [], circles: [] };
function hashNav(nav) {
  const h = new Map(), put = (x0, z0, x1, z1, k, o) => { for (let i = Math.floor(x0 / HB); i <= Math.floor(x1 / HB); i++) for (let j = Math.floor(z0 / HB); j <= Math.floor(z1 / HB); j++) { const key = i * 4096 + j; let c = h.get(key); if (!c) h.set(key, c = { boxes: [], circles: [] }); c[k].push(o); } };
  for (const q of nav.boxes) put(q.x - q.hx - 1, q.z - q.hz - 1, q.x + q.hx + 1, q.z + q.hz + 1, 'boxes', q);
  for (const c of nav.circles) put(c.x - c.r - 1, c.z - c.r - 1, c.x + c.r + 1, c.z + c.r + 1, 'circles', c);
  nav.hash = h;
}
const near = (nav, x, z) => nav.hash ? (nav.hash.get(Math.floor(x / HB) * 4096 + Math.floor(z / HB)) || EMPTYB) : nav;
const inRect = (x, z, q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1;
const onBridge = (x, z, nav) => nav.bridges.some(q => inRect(x, z, q));
function blocked(x, z, r = PR, nav = OUT) {
  if (nav === OUT) navSync();
  if (nav.R) { if (x * x + z * z > (nav.R - r) ** 2) return true; }
  else if (x < nav.bbox[0] + r || x > nav.bbox[2] - r || z < nav.bbox[1] + r || z > nav.bbox[3] - r) return true;
  const nb = near(nav, x, z);
  for (const q of nb.boxes) if (Math.abs(x - q.x) < q.hx + r && Math.abs(z - q.z) < q.hz + r) {
    const ex = Math.max(Math.abs(x - q.x) - q.hx, 0), ez = Math.max(Math.abs(z - q.z) - q.hz, 0);
    if (ex * ex + ez * ez < r * r) return true;
  }
  for (const c of nb.circles) { const dx = x - c.x, dz = z - c.z, rr = c.r + r; if (dx * dx + dz * dz < rr * rr && !(c.water && onBridge(x, z, nav))) return true; }
  return false;
}
// push a point out of everything (circle vs box / circle), so movement slides; (px, pz) is where it came from
function resolve(x, z, r = PR, nav = OUT, px = x, pz = z) {
  if (nav === OUT) navSync();
  const br = nav.bridges.find(q => inRect(px, pz, q));
  const nb = near(nav, x, z);
  for (let it = 0; it < 3; it++) {
    for (const q of nb.boxes) {
      const dx = x - q.x, dz = z - q.z, ex = Math.abs(dx) - q.hx, ez = Math.abs(dz) - q.hz;
      if (ex >= r || ez >= r) continue;
      if (ex > 0 && ez > 0) {   // near a corner: push out radially from it
        const d = Math.hypot(ex, ez); if (d >= r) continue;
        const k = (r - d) / (d || 1); x += Math.sign(dx) * ex * k; z += Math.sign(dz) * ez * k;
      } else if (ex > ez) x = q.x + Math.sign(dx || 1) * (q.hx + r);   // push out the short way
      else z = q.z + Math.sign(dz || 1) * (q.hz + r);
    }
    for (const c of nb.circles) {
      const dx = x - c.x, dz = z - c.z, rr = c.r + r, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      if (c.water && (br || onBridge(x, z, nav))) continue;
      const d = Math.sqrt(d2) || 1e-3; x = c.x + dx / d * rr; z = c.z + dz / d * rr;
    }
    if (br && !onBridge(x, z, nav) && nav.circles.some(c => c.water && Math.hypot(x - c.x, z - c.z) < c.r + r)) {   // stay on the dock
      x = Math.min(br.x1, Math.max(br.x0, x)); z = Math.min(br.z1, Math.max(br.z0, z));
    }
    if (nav.R) { const d = Math.hypot(x, z), m = nav.R - r; if (d > m) { x *= m / d; z *= m / d; } }
    else { x = Math.min(nav.bbox[2] - r, Math.max(nav.bbox[0] + r, x)); z = Math.min(nav.bbox[3] - r, Math.max(nav.bbox[1] + r, z)); }
  }
  return [x, z];
}
// A* on a fine grid, so pets (and tap-to-walk) go round buildings, through gates and along the dock
const NG = 0.5;
function navGrid(nav) {
  if (nav === OUT) navSync();
  if (nav.grid) return nav.grid;
  const [bx0, bz0, bx1, bz1] = nav.bbox, w = Math.ceil((bx1 - bx0) / NG), h = Math.ceil((bz1 - bz0) / NG), free = new Uint8Array(w * h).fill(1), r = PR;
  // mark what each obstacle covers (only the cells near it), with the same tests as blocked()
  const span = (a0, a1, o, mx) => [Math.max(0, Math.floor((a0 - o) / NG)), Math.min(mx - 1, Math.floor((a1 - o) / NG))];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = bx0 + (i + 0.5) * NG, z = bz0 + (j + 0.5) * NG; if (nav.R ? x * x + z * z > (nav.R - r) ** 2 : (x < bx0 + r || x > bx1 - r || z < bz0 + r || z > bz1 - r)) free[j * w + i] = 0; }
  for (const q of nav.boxes) { const [i0, i1] = span(q.x - q.hx - r, q.x + q.hx + r, bx0, w), [j0, j1] = span(q.z - q.hz - r, q.z + q.hz + r, bz0, h);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = bx0 + (i + 0.5) * NG, z = bz0 + (j + 0.5) * NG, ex = Math.max(Math.abs(x - q.x) - q.hx, 0), ez = Math.max(Math.abs(z - q.z) - q.hz, 0); if (ex * ex + ez * ez < r * r) free[j * w + i] = 0; } }
  for (const c of nav.circles) { const rr = c.r + r, [i0, i1] = span(c.x - rr, c.x + rr, bx0, w), [j0, j1] = span(c.z - rr, c.z + rr, bz0, h);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = bx0 + (i + 0.5) * NG, z = bz0 + (j + 0.5) * NG, dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < rr * rr && !(c.water && onBridge(x, z, nav))) free[j * w + i] = 0; } }
  return nav.grid = { w, h, free, x0: bx0, z0: bz0 };
}
const cellOf = (g, x, z) => [Math.max(0, Math.min(g.w - 1, Math.floor((x - g.x0) / NG))), Math.max(0, Math.min(g.h - 1, Math.floor((z - g.z0) / NG)))];
function nearestFree(g, i, j) {
  if (g.free[j * g.w + i]) return [i, j];
  for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.free[b * g.w + a]) return [a, b];
  }
  return [i, j];
}
function clearLine(x0, z0, x1, z1, nav = OUT) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2);
  for (let k = 1; k <= n; k++) { const f = k / n; if (blocked(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, PR * 0.9, nav)) return false; }
  return true;
}
function findPath(x0, z0, x1, z1, nav = OUT) {
  if (clearLine(x0, z0, x1, z1, nav)) return [[x1, z1]];
  const g = navGrid(nav), [si, sj] = nearestFree(g, ...cellOf(g, x0, z0)), [ti, tj] = nearestFree(g, ...cellOf(g, x1, z1));
  const N = g.w * g.h, start = sj * g.w + si, goal = tj * g.w + ti, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const hh = k => Math.hypot(k % g.w - ti, Math.floor(k / g.w) - tj);
  // a binary heap of [f, k]
  const heap = []; const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  gs[start] = 0; push(hh(start), start);
  while (heap.length) {
    const [, cur] = pop();
    if (cur === goal) break;
    if (done[cur]) continue; done[cur] = 1;
    const ci = cur % g.w, cj = (cur - ci) / g.w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue;
      const k = b * g.w + a; if (!g.free[k] || done[k]) continue;
      if (di && dj && (!g.free[cj * g.w + a] || !g.free[b * g.w + ci])) continue;   // no cutting corners
      const ng = gs[cur] + (di && dj ? 1.414 : 1);
      if (ng < gs[k]) { gs[k] = ng; from[k] = cur; push(ng + hh(k), k); }
    }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const pts = [];
  for (let k = goal; k !== start && k >= 0; k = from[k]) pts.push([g.x0 + (k % g.w + 0.5) * NG, g.z0 + (Math.floor(k / g.w) + 0.5) * NG]);
  pts.reverse(); pts.push([x1, z1]);
  // smooth: skip any waypoint we can see past
  const out = []; let px = x0, pz = z0;
  for (let k = 0; k < pts.length; k++) {
    let far = k; while (far + 1 < pts.length && clearLine(px, pz, pts[far + 1][0], pts[far + 1][1], nav)) far++;
    out.push(pts[far]); [px, pz] = pts[far]; k = far;
  }
  return out;
}

function syncWorld(first = false) {
  if (!town?.founded) { syncLand(); return; }
  syncLand(); syncBuildings(); syncPets();
  if (first && avatar) { const [dx, dz] = doorOf(town.b.hall), [x, z] = freeNear(dx, dz + 0.8); avatar.obj.position.set(x, 0, z); }
}

// ---------- finishes (the same look as Pet Siege and Brawl Pets) ----------
// Finish looks on 3D pets, the same as in Brawl Pets (app.js styleModel): the model's own texture is gradient-mapped
// into the finish's colours, its shine changes, and it glows in time (Electric flickers; Glitch flashes a corrupted
// copy of its texture; Rainbow cycles its glow through the hues). Materials are made once per pet + finish and shared
// by every copy of that pet; the glow is driven for all of them at once in finishTick().
const V3D = {
  Frost: { map: ['#ffffff', '#dff7ff', '#8fd4ff', '#3f86cc'], amt: .75, wash: .15, lift: .3, rough: .15, metal: .1, glow: [.3, .55, .75], pulse: 3.2 },
  Aqua: { map: ['#e6ffff', '#6ff0ff', '#1aa8d8', '#0a5a9a'], amt: .65, wash: .15, lift: .15, rough: .1, metal: .05, glow: [.1, .45, .55], pulse: 2.4 },
  Cosmic: { map: ['#fff0ff', '#d79bff', '#7a3cff', '#1a0a4a'], amt: .5, wash: .12, rough: .3, metal: .35, glow: [.45, .2, .8], pulse: 2.6 },
  Electric: { map: ['#ffffff', '#9fe8ff', '#3f8cff', '#2a1a8a'], amt: .58, wash: .15, rough: .3, metal: .3, glow: [.55, .85, 1], flicker: true },
  Meteor: { map: ['#fff3b0', '#ffb030', '#e8401a', '#4a0800'], amt: .65, wash: .2, rough: .45, metal: .2, glow: [1, .4, .08], pulse: 1.6 },
  Toxic: { map: ['#f4ffb0', '#a8ff3a', '#22c93a', '#063a18'], amt: .65, wash: .2, rough: .25, metal: .1, glow: [.45, 1, .15], pulse: 1.8 },
  Shadow: { map: ['#cdb4ff', '#6a3cf0', '#22094f', '#030008'], amt: .62, wash: .18, dark: .35, rough: .6, metal: .15, glow: [.5, .25, 1], pulse: 2.6, low: true },
  Rainbow: { rough: .25, metal: .15, rainbow: true },
  Glitch: { glitch: true },
};
const FIN_ROUGH = .8, FIN_EASE = .4, FIN_TEX = 512;
const finCache = new Map(), finMats = new Map();   // pet|finish -> Map(original material -> finished one); finish -> [materials]
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function texCanvas(img) {
  const w0 = img.width || img.videoWidth, h0 = img.height || img.videoHeight, k = Math.min(1, FIN_TEX / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height); return c;
}
function finGradMap(x, w, h, stops) {
  const cols = stops.map(hexRGB), d = x.getImageData(0, 0, w, h), p = d.data, n = cols.length - 1;
  for (let i = 0; i < p.length; i += 4) {
    const l = 1 - (p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114) / 255, f = Math.min(n - 1e-6, l * n), k = Math.floor(f), t = f - k;
    for (let c = 0; c < 3; c++) p[i + c] = cols[k][c] + (cols[k + 1][c] - cols[k][c]) * t;
  }
  return d;
}
function finRecolor(c, v) {
  const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
  if (v.dark) { x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgba(40,20,80,${v.dark})`; x.fillRect(0, 0, w, h); }
  const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d', { willReadFrequently: true });
  mx.drawImage(c, 0, 0); mx.putImageData(finGradMap(mx, w, h, v.map), 0, 0);
  x.globalCompositeOperation = 'color'; x.globalAlpha = v.amt; x.drawImage(m, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = v.wash; x.drawImage(m, 0, 0);
  if (v.lift) { x.globalCompositeOperation = 'screen'; x.globalAlpha = v.lift; x.drawImage(m, 0, 0); }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}
function finGlitch(c) {
  const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
  const sI = x.getImageData(0, 0, w, h), d = x.createImageData(w, h), a = sI.data, b = d.data, sh = Math.round(w * .02);
  for (let y = 0; y < h; y++) {
    const off = (y >> 4) % 3 === 0 ? Math.round(w * .04 * Math.sin(y * 7.1)) : 0;
    for (let xx = 0; xx < w; xx++) {
      const o = (y * w + xx) * 4, at = dx => (y * w + Math.min(w - 1, Math.max(0, xx + off + dx))) * 4;
      b[o] = a[at(sh)] >> 5 << 5; b[o + 1] = a[at(0) + 1] >> 5 << 5; b[o + 2] = a[at(-sh) + 2] >> 5 << 5; b[o + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0); return c;
}
function texLike(orig, canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = orig.flipY; t.wrapS = orig.wrapS; t.wrapT = orig.wrapT; t.colorSpace = orig.colorSpace || THREE.SRGBColorSpace;
  t.offset.copy(orig.offset); t.repeat.copy(orig.repeat); t.rotation = orig.rotation; t.center.copy(orig.center); t.channel = orig.channel;
  t.needsUpdate = true; return t;
}
function finishMaterial(orig, finish) {
  const v = V3D[finish]; if (!v || !orig?.isMeshStandardMaterial) return orig;
  const m = orig.clone(), img = orig.map?.image;
  if (v.rough != null) m.roughness = v.rough + (FIN_ROUGH - v.rough) * FIN_EASE;
  if (v.metal != null) m.metalness = v.metal * (1 - FIN_EASE);
  try {
    if (img && v.map) { m.map = texLike(orig.map, finRecolor(texCanvas(img), v)); }
    if (img && v.glitch) { m.userData.clean = orig.map; m.userData.bad = texLike(orig.map, finGlitch(texCanvas(img))); m.userData.next = performance.now() + 600 + Math.random() * 1800; }
  } catch (e) { console.warn('finish texture', e); }
  if (v.glow || v.rainbow) { m.emissiveMap = m.map || null; m.emissive = new THREE.Color(0, 0, 0); m.emissiveIntensity = 1; }
  m.userData.fin = finish; m.userData.ph = Math.random() * 6.28;
  (finMats.get(finish) || finMats.set(finish, []).get(finish)).push(m);
  return m;
}
// Give a freshly fitted model its finish look (shared materials per pet + finish).
function applyFinish(model, petId, finish) {
  if (!finish || !V3D[finish]) return;
  const key = petId + '|' + finish; let map = finCache.get(key);
  if (!map) finCache.set(key, map = new Map());
  model.traverse(o => {
    if (!o.isMesh) return;
    const one = mt => { if (!map.has(mt)) map.set(mt, finishMaterial(mt, finish)); return map.get(mt); };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}
// Every frame: glows breathe (or flicker), Rainbow cycles hues, Glitch flashes its corrupted texture now and then.
const _fc = new THREE.Color();
function finishTick(time) {
  const now = performance.now();
  for (const [finish, mats] of finMats) {
    const v = V3D[finish];
    for (const m of mats) {
      if (v.glow) {
        const k = (v.flicker ? (Math.random() < .05 ? .9 : .2 + .06 * Math.sin(time * 9)) : .28 + .16 * Math.sin(time / v.pulse * Math.PI * 2 + m.userData.ph)) * (v.low ? .7 : 1);
        m.emissive.setRGB(v.glow[0] * k, v.glow[1] * k, v.glow[2] * k);
      } else if (v.rainbow) { _fc.setHSL((time * 0.25 + m.userData.ph / 6.28) % 1, 1, 0.5); m.emissive.copy(_fc).multiplyScalar(0.35); }
      else if (v.glitch && m.userData.bad && now > m.userData.next) {
        const on = m.map !== m.userData.bad;
        m.map = on ? m.userData.bad : m.userData.clean; m.needsUpdate = true;
        m.userData.next = now + (on ? 70 + Math.random() * 90 : 700 + Math.random() * 1800);
      }
    }
  }
}

// ---------- input: walking, the joystick, tapping, building ----------
const keys = new Set();
let camYaw = 0, camDist = 13, joyVec = null, walkTo = null, placing = null, ghost = null, ghostCell = null;
function initInput() {
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys.add(e.key.toLowerCase());
    const free = mode === 'walk' && $('sheet').hidden && $('modal').hidden && !GAME;
    if (e.key === 'm' && free && !e.repeat) openSheet({ map: true });
    if (camTour && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'escape'].includes(e.key.toLowerCase())) endTour();
    if (FISHING && free && (e.key === ' ' || e.key === 'e' || e.key === 'Enter')) { e.preventDefault(); fishMain(); return; }
    if ((e.key === 'e' || e.key === 'Enter') && free && !e.repeat) NEAR[0]?.run();
    if (e.key === 'f' && free && !e.repeat) NEAR[1]?.run();
    if (e.key === 'Escape') { if (GAME) endGame(); else if (!$('sheet').hidden) closeSheet(); else if (placing) cancelPlace(); else if (FISHING) endFishing(); }
    if (e.key === 'b' && $('sheet').hidden) setMode(mode === 'build' ? 'walk' : 'build');
    if (e.key.toLowerCase() === 'r' && placing && $('sheet').hidden && !e.repeat) rotatePlace();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  const cv = $('cv');
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: camYaw, id: e.pointerId, moved: false }; });
  cv.addEventListener('pointermove', e => {
    if (placing && e.pointerType === 'mouse') moveGhost(e);
    if (!down || down.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
    if (mode === 'walk' && down.moved) camYaw = down.yaw - (e.clientX - down.x) * 0.008;
  });
  cv.addEventListener('pointerup', e => { if (down && !down.moved) tap(e); down = null; });
  cv.addEventListener('wheel', e => { if (mode === 'walk') camDist = Math.min(26, Math.max(7, camDist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
  // the joystick (phones)
  const joy = $('joy'), knob = $('knob'); let jid = null, jc = null;
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); const r = joy.getBoundingClientRect(); jc = [r.left + r.width / 2, r.top + r.height / 2]; jmove(e); });
  const jmove = e => { if (e.pointerId !== jid) return; let dx = e.clientX - jc[0], dy = e.clientY - jc[1]; const d = Math.hypot(dx, dy), m = 46; if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; joyVec = [dx / m, dy / m]; walkTo = null; };
  joy.addEventListener('pointermove', jmove);
  const jend = e => { if (e.pointerId !== jid) return; jid = null; joyVec = null; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  if (TOUCH) $('joy').hidden = false;
  // pinch to zoom while walking
  const touches = new Map(); let pinch0 = null;
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touches.set(e.pointerId, [e.clientX, e.clientY]); });
  cv.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2 && mode === 'walk') { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) camDist = Math.min(26, Math.max(7, pinch0.dist * pinch0.d / d)); else pinch0 = { d, dist: camDist }; if (down) down.moved = true; }
  });
  const tend = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch0 = null; };
  cv.addEventListener('pointerup', tend); cv.addEventListener('pointercancel', tend);
}
function pick(e) {
  ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ptr, camera);
  return raycaster;
}
function groundAt(e) { const r = pick(e), p = new THREE.Vector3(); return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; }
async function tap(e) {
  if (camTour) { endTour(); return; }
  if (placing) { moveGhost(e); if (ghostCell?.ok) commitPlace(); else if (ghostCell) toast("It doesn't fit there: pick an empty spot inside the fence."); return; }
  if (FISHING) return;
  const r = pick(e);
  if (!inside) {
    const bub = r.intersectObjects([...bObjs.values()].map(o => o.bubble).filter(Boolean), false)[0];
    if (bub) { const id = bub.object.userData.collect; if (id === 'gift') { await save({ a: 'collect', id: 'gift' }); toast('🎁 Gifts collected!'); } else { const b = town.b[id], pre = b.type === 'bank' ? town.coinsIn : town.mats; if (await save({ a: 'collect', id })) toast(`+${fmt((b.type === 'bank' ? town.coinsIn : town.mats) - pre)} ${b.type === 'bank' ? '🪙' : MAT().icon}`); } return; }
  }
  if (FR?.p?.obj.visible && friendSeen() && r.intersectObject(FR.p.obj, true)[0]) return say(0);   // tap them to wave
  const ps = inside ? [...pets.values(), ...inside.pets] : [...pets.values()];
  const hit = r.intersectObjects(ps.filter(p => p.obj.visible).map(p => p.obj).concat(inside ? [] : [...bObjs.values()].map(o => o.obj)), true)[0];
  if (hit?.object.userData.uid) { const u = hit.object.userData.uid, p = ps.find(x => x.obj.userData.uid === u && x.obj.visible); if (p && p !== avatar?.p) { emote(p, '❤️'); p.hop = 1; } return openSheet({ pet: u }); }
  if (hit?.object.userData.bid) return openSheet({ bid: hit.object.userData.bid });
  if (mode === 'walk' && avatar) { const g = groundAt(e); if (g) { if (avatar.act?.cancel !== false) endAvatarAct(); else return; const nav = avatar.p.nav || OUT, [tx, tz] = resolve(g.x, g.z, PR, nav), o = avatar.obj.position; walkTo = findPath(o.x, o.z, tx, tz, nav); } }
}
// placing a new building, or moving one
function startPlace(p) {
  cancelPlace(); placing = p; p.o = p.id ? town.b[p.id].o || 0 : (p.o || 0);
  const fake = { id: '_ghost', type: p.type, x: 0, y: 0, lvl: 1, up: null };
  ghost = makeBuilding(fake); ghost.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } o.userData = {}; });
  const n = V.buildings[p.type].size;
  const hi = new THREE.Mesh(new THREE.PlaneGeometry(n * CELL, n * CELL), new THREE.MeshBasicMaterial({ color: 0x5fe39a, transparent: true, opacity: .45, depthWrite: false })); hi.rotation.x = -Math.PI / 2; hi.position.y = 0.03; ghost.add(hi); ghost.userData.hi = hi;
  ghost.rotation.y = p.o * Math.PI / 2; world.add(ghost);
  if (p.id) { const b = town.b[p.id]; bObjs.get(p.id).obj.visible = false; setGhost(b.x, b.y); }
  else { const t = controls.target, x = Math.round(toPlot(t.x) - n / 2), y = Math.round(toPlot(t.z) - n / 2); setGhost(x, y); }
  renderPlaceBar(); bbSig = ''; renderBuildbar();
}
function setGhost(x, y) {
  const n = V.buildings[placing.type].size;
  ghostCell = [x, y]; ghost.position.set(cx(x + n / 2), 0, cx(y + n / 2));
  const ok = S.fitsAt(V, town, placing.type, x, y, placing.id);
  ghost.userData.hi.material.color.set(ok ? 0x5fe39a : 0xff5d6c); ghostCell.ok = ok;
  renderPlaceBar();
}
function rotatePlace() {
  if (!placing || !ghost) return;
  placing.o = (placing.o + 1) & 3; ghost.rotation.y = placing.o * Math.PI / 2;
  if (ghostCell) setGhost(ghostCell[0], ghostCell[1]);
}
function moveGhost(e) { const g = groundAt(e); if (!g) return; const n = V.buildings[placing.type].size; setGhost(Math.round(toPlot(g.x) - n / 2), Math.round(toPlot(g.z) - n / 2)); }
function renderPlaceBar() {
  const el = $('place'); if (!placing) { el.hidden = true; el.dataset.for = ''; return; }
  const d = V.buildings[placing.type], c = S.costOf(V, placing.type, 1), key = placing.type + (placing.id || '');
  if (el.dataset.for !== key) {   // built once per placement, so it never changes under your finger
    el.dataset.for = key; el.hidden = false;
    el.innerHTML = `<span>${placing.id ? `Move the ${esc(d.name)}` : `${d.icon} ${esc(d.name)} · ${costHTML(c)}`}<small id="pl-hint"></small></span><button class="btn" id="pl-r" title="Turn it (R)">↻ Turn</button><button class="btn" id="pl-x">✕ Cancel</button>`;
    $('pl-r').onclick = rotatePlace; $('pl-x').onclick = cancelPlace;
  }
  $('pl-hint').textContent = `${TOUCH ? 'Tap' : 'Click'} an empty spot to ${placing.id ? 'move it there' : 'build it there'}${ghostCell && !ghostCell.ok ? " · it doesn't fit here" : ''}`;
}
let committing = false;
async function commitPlace() {
  if (committing || !placing || !ghostCell?.ok) return;
  const [x, y] = ghostCell, p = placing, o = p.o ? { o: p.o } : {};
  const ev = p.id ? { a: 'move', id: p.id, x, y, o: p.o } : S.costEvent(V, { a: 'build', b: p.type, x, y, ...o }, p.type, 1);
  committing = true;
  const ok = await save(ev);
  committing = false;
  if (ok) { cancelPlace(); toast(p.id ? 'Moved.' : `🏗️ Building a ${V.buildings[p.type].name}`); }
}
function cancelPlace() {
  if (placing?.id) { const o = bObjs.get(placing.id); if (o) o.obj.visible = true; }
  placing = null; ghost?.removeFromParent(); ghost = null; ghostCell = null; renderPlaceBar(); bbSig = ''; renderBuildbar();
}

// ---------- the other player, live (live.js) ----------
// They walk around here when you're both in the same valley (and the same room). Everything else in town (other pets, the
// ball) runs on each phone by itself.
const SAYS = ['👋', '❤️', '😂', '🔥', '😭', '🎉', 'Follow me!', 'Casino?', 'Over here!', 'GG', 'Yes!', 'Nope'];
let LIVE = null, FR = null, frSay = '', frWin = '', mySay = '', myWin = '', sayN = 0, frSync = 0, noteT = 0, tableNow = '', myTable = null;   // FR: { s: state, p: their pet, key }
const friendP = () => BP.CFG.players.find(p => p.tag === BP.PARTNER), friendName = () => friendP()?.name || 'Your partner';
const roomId = () => inside?.b.id || '', revOf = () => Object.keys(events() || {}).length;
const friendHere = () => !!FR && FR.s.valley === KEY, friendSeen = () => friendHere() && FR.s.room === roomId();
function startLive() {
  if (!BP.PARTNER || !friendP()) return; LIVE = new Live(BP.dbUrl(), BP.syncKey(BP.ME), BP.syncKey(BP.PARTNER), { state: myState, onFriend: onFriend });
  LIVE.start(); $('saybar').innerHTML = `<button class="hb" id="say-b" aria-label="Say something">💬</button><div class="says" id="says" hidden>${SAYS.map((e, i) => `<button data-say="${i}">${e}</button>`).join('')}</div>`;
  $('say-b').onclick = () => { $('says').hidden = !$('says').hidden; }; $('says').onclick = e => { const b = e.target.closest('[data-say]'); if (b) { say(+b.dataset.say); $('says').hidden = true; } };
  $('friend').onclick = e => { if (e.target.closest('button')) goToFriend(); };
  document.addEventListener('visibilitychange', () => document.hidden ? LIVE.stop() : LIVE.start()); addEventListener('pagehide', () => LIVE.stop(true)); addEventListener('pageshow', () => { if (!document.hidden) LIVE.start(); });
}
function myState() {
  if (!avatar || !town?.founded) return null; const a = avatar.act, p = avatar.p, o = p.obj.position, pet = BYUID[avatar.uid]?.pet; if (!pet) return null; const r = n => Math.round(n * 100) / 100;
  let act = a?.type || ''; if (casinoOpen()) act = 'game:' + tableNow; else if (act === 'ride') act = `ride:${a.b.id}:${(RIDES.find(x => x.b.id === a.b.id)?.seats || []).indexOf(a.seat)}`; else if (GAME) act = 'arcade';
  return { valley: KEY, room: roomId(), x: r(o.x), z: r(o.z), rot: r(Math.atan2(Math.sin(p.obj.rotation.y), Math.cos(p.obj.rotation.y))), y: a ? r(p.body.position.y) : 0, act, prop: p.propKind || '', uid: avatar.uid, pet: pet.id, finish: pet.finish, size: pet.size, say: mySay, win: myWin, rev: revOf(), tbl: myTable && casinoOpen() ? tableText(myTable) : '' };
}
// what I'm doing at a Casino table, for the other phone (casino-live.js); huge bets lists are cut to their total
function tableText(m) { let s = JSON.stringify(m); if (s.length > 335) { const { b, ...r } = m; s = JSON.stringify(b ? { ...r, b: { all: Object.values(b).reduce((n, x) => n + x, 0) } } : r); } if (s.length > 335) { const { p, ...r } = JSON.parse(s); s = JSON.stringify(r); } return s; }
const tableOf = s => { try { const m = JSON.parse(s.tbl); return m && typeof m === 'object' && typeof m.g === 'string' ? m : null; } catch { return null; } };
function tableMate() { return LIVE && { key: BP.syncKey(BP.ME), friendKey: BP.syncKey(BP.PARTNER), name: friendName(), get: () => friendSeen() ? FR.table : null, set: m => { myTable = m; }, open: (id, watch) => playCasino(id, watch) }; }
function say(i) { mySay = `${++sayN}:${i}`; if (avatar) speak(avatar.p, SAYS[i]); }
function speak(p, text) {   // one emoji, or a few words in a bubble
  if (text.length <= 3) { emote(p, text, 3); p.hop = 1; return; } clearEmote(p); const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '800 40px Nunito, system-ui'; c.width = Math.ceil(x.measureText(text).width) + 56; c.height = 84;
  x.font = '800 40px Nunito, system-ui'; x.fillStyle = 'rgba(255,255,255,.96)'; x.beginPath(); x.roundRect(2, 2, c.width - 4, 64, 28); x.fill(); x.beginPath(); x.moveTo(c.width / 2 - 10, 64); x.lineTo(c.width / 2, 82); x.lineTo(c.width / 2 + 10, 64); x.fill(); x.fillStyle = '#1b1240'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 36);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); s.scale.set(c.width / c.height * .75, .75, 1); s.renderOrder = 13; s.position.y = p.h * 1.1 + .6; p.obj.add(s); p.emo = s; p.emoT = 3.5; p.hop = 1;
}
function note(text) { const e = $('frnote'); e.textContent = text; e.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { e.hidden = true; }, 3800); }   // shows over the Casino tables too
const gameOf = s => s.act.startsWith('game:') ? GAME_LIST().find(g => g.id === s.act.slice(5)) : null;
function onFriend(s) {
  const was = friendHere(), old = FR?.s;
  if (!s || !BYID[s.pet]) { if (FR) { dropFriendPet(); FR = null; if (was) note(`${friendName()} left`); petSig = ''; syncPets(); } paintFriend(); return; }
  if (!FR) { FR = { s, p: null, key: '' }; frSay = s.say; frWin = s.win; } FR.s = s; FR.table = tableOf(s);
  if (friendHere() && !was) note(`👋 ${friendName()} is here!`); else if (was && !friendHere()) note(`${friendName()} went to another valley`);
  if (was !== friendHere() || old?.uid !== s.uid) { petSig = ''; syncPets(); }   // their pet shouldn't also be strolling around as a townsperson
  if (friendHere()) {
    if (s.say !== frSay) { const t = SAYS[+s.say.split(':')[1]]; if (t) { if (FR.p && friendSeen()) speak(FR.p, t); if (!friendSeen() || casinoOpen()) note(`${friendName()}: ${t}`); } }
    if (s.win !== frWin && s.win) { const [, g, n] = s.win.split(':'), G = GAME_LIST().find(x => x.id === g); if (G && +n > 0) { if (!casinoOpen() || FR.table?.g !== tableNow) note(`🎉 ${friendName()} won 🪙 ${fmt(+n)} on ${G.name}!`); if (FR.p && friendSeen()) { emote(FR.p, '🎉', 3); FR.p.hop = 1; } } }
    if (s.rev > revOf() && now() - frSync > 5000) { frSync = now(); BP.sync().then(() => { refreshPets(); refreshTown(); syncWorld(); tick(); }).catch(() => { }); }   // something was built or collected
  }
  frSay = s.say; frWin = s.win; paintFriend();
}
let frSig = '';
function paintFriend() {   // the little chip under the top bar
  const e = $('friend'), here = friendHere(); $('saybar').hidden = !here; if (!here) $('says').hidden = true; let h = '';
  if (FR) {
    const s = FR.s, n = `<i></i><b>${esc(friendName())}</b>`, G = gameOf(s), at = s.room && town?.b[s.room];
    if (here) h = `<button>${n} ${G ? `is playing ${esc(G.name)}` : friendSeen() ? 'is here' : at ? `is in the ${esc(bname(at))}` : 'is outside'} · ${G && friendSeen() ? G.shared ? 'Join' : 'Watch' : 'Go'}</button>`;
    else { const mine = s.valley === BP.syncKey(BP.ME), P = BP.CFG.players.find(p => BP.syncKey(p.tag) === s.valley); if (P) h = `<a href="valley.html${mine ? '' : '?visit=' + encodeURIComponent(P.tag.replace(/^#/, ''))}">${n} is in ${mine ? 'your' : P.tag === BP.PARTNER ? 'their' : esc(P.name) + '’s'} valley · Join</a>`; }
  }
  if (h !== frSig) { frSig = h; e.innerHTML = h; } e.hidden = !h;
}
function dropFriendPet() { if (!FR?.p) return; clearEmote(FR.p); if (FR.seat?.user === 'friend') FR.seat.user = null; FR.p.obj.removeFromParent(); FR.p = null; FR.key = ''; }
function goToFriend() {   // hop over to wherever they are
  if (!friendHere() || !avatar) return; const s = FR.s; if (mode === 'build') setMode('walk'); if (FISHING) endFishing(); endAvatarAct(); endTour(); if (avatar.act) return; closeSheet();
  if (s.room !== roomId()) { if (inside) leaveBuilding(); if (s.room) { const b = town.b[s.room]; if (!b || !ROOMS.has(b.type) || b.lvl < 1) return toast('Can’t get in there right now.'); enterBuilding(b); } }
  const near = friendSeen(), nav = avatar.p.nav || OUT, [x, z] = freeNear(s.x + 1, s.z + .3, 0, nav); avatar.obj.position.set(x, 0, z); walkTo = null; nearSig = ''; const G = gameOf(s); if (G && near && inside?.b.type === 'casino') playCasino(G.id, !G.shared); paintFriend();
}
function friendTick(dt, t) {
  if (!FR) return; const s = FR.s, seen = friendSeen(), key = [s.pet, s.finish, s.size].join();
  if (FR.p && FR.key !== key) dropFriendPet();
  if (!FR.p) { if (!seen) return; const P = friendP(), pet = { ...BYID[s.pet], finish: s.finish || null, size: s.size || null }, p = FR.p = makePet('@friend', pet); FR.key = key; p.obj.position.set(s.x, 0, s.z); p.obj.rotation.y = s.rot; FR.at = '';
    const ring = new THREE.Mesh(new THREE.RingGeometry(.42 * p.h, .52 * p.h, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(P.color || '#ff7ad9'), transparent: true, opacity: .9, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .04; p.obj.add(ring); world.add(p.obj); }
  const p = FR.p, o = p.obj.position, G = gameOf(s), tag = G ? `${G.icon} ${G.name}` : s.act === 'arcade' ? '🕹️ Arcade' : ''; p.obj.visible = seen; if (!seen) { FR.at = ''; return; }
  if (FR.tag !== tag || !p.name) { FR.tag = tag; p.name?.removeFromParent(); p.name = labelSprite(friendName(), tag); p.name.scale.multiplyScalar(.62); p.name.position.set(0, p.h * 1.1 + .35, 0); p.name.renderOrder = 11; p.obj.add(p.name); } p.name.visible = !p.emo;
  if ((p.propKind || '') !== s.prop) setProp(p, s.prop || null);
  const [kind, bid, i] = s.act.split(':'), seat = kind === 'ride' ? RIDES.find(r => r.b.id === bid)?.seats?.[+i] : null;
  if (FR.seat !== seat) { if (FR.seat?.user === 'friend') FR.seat.user = null; FR.seat = seat; if (seat && !seat.user) seat.user = 'friend'; }
  if (seat) { seat.obj.getWorldPosition(tmpV); o.set(tmpV.x, 0, tmpV.z); p.body.position.y = tmpV.y; p.obj.rotation.y = seat.face() + (seat.rot || 0); FR.at = ''; return; }
  const dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz), place = s.valley + s.room; p.body.rotation.x = kind === 'swim' ? .9 : 0;
  if (FR.at !== place || d > 9) { o.set(s.x, 0, s.z); p.obj.rotation.y = s.rot; FR.at = place; }
  else if (d > .02) { const k = Math.min(1, dt / .22); o.x += dx * k; o.z += dz * k; }
  const busyAct = s.act && !G && !['arcade', 'fish', 'hammer', 'water', 'stage'].includes(kind), moving = d > .12 && !busyAct;
  turnTo(p, moving ? Math.atan2(dx, dz) : s.rot, dt);
  if (busyAct) { p.body.position.y += (s.y - p.body.position.y) * Math.min(1, dt * 7); p.body.rotation.z *= .8; } else { if ((kind === 'stage' || kind === 'hammer') && p.hop <= 0) p.hop = 1; walkAnim(p, moving, t, dt); }
}

// ---------- every frame ----------
let lastT = 0;
const tmpV = new THREE.Vector3();
const sunOff = new THREE.Vector3(0, 50, 20);
function frame(tms) {
  const t = tms / 1000, dt = Math.min(0.1, t - (lastT || t)); lastT = t;
  if (casinoOpen()) return;   // a Casino table covers the whole screen: save the battery
  if (town?.founded) {
    moveAvatar(dt, t); friendTick(dt, t);
    for (const p of pets.values()) if (p.mode !== 'avatar') petAI(p, dt, t);
    if (inside) { for (const p of inside.pets) petAI(p, dt, t); inside.tick(t, dt); }
    const ao = avatar?.obj.position;
    for (const p of [...pets.values(), ...(inside ? inside.pets : []), ...(FR?.p ? [FR.p] : [])]) {
      if (p.obj.userData.billboard) p.obj.userData.billboard.rotation.y = Math.atan2(camera.position.x - p.obj.position.x, camera.position.z - p.obj.position.z) - p.obj.rotation.y - p.body.rotation.y;
      if (p.obj.userData.shimmer) p.obj.userData.shimmer.material.color.setHSL(0.13, 1, 0.55 + 0.2 * Math.sin(t * 3 + p.phase));
      if (p.obj.userData.sinRing) p.obj.userData.sinRing.material.color.setHSL(0.94, 0.85, 0.35 + 0.15 * Math.sin(t * 2 + p.phase));
      emoteTick(p, dt, t);
      if (ao && p !== avatar.p && p !== FR?.p && p.obj.visible && (p.greetT || 0) < t && Math.abs(p.obj.position.x - ao.x) < 1.8 && Math.abs(p.obj.position.z - ao.z) < 1.8) { p.greetT = t + 25; if (!p.emo) emote(p, pickOne(['👋', '😊', '❤️', '🐾'])); }
    }
    for (const o of bObjs.values()) {
      const g = o.obj.userData.inner;
      if (g.userData.spin) g.userData.spin.rotation.z = t * 1.5;
      if (g.userData.gear) g.userData.gear.rotation.z = t * 1.2;
      if (g.userData.flag) g.userData.flag.rotation.y = Math.sin(t * 2) * 0.25;
      if (g.userData.tick && !inside && Math.abs(o.obj.position.x - camera.position.x) < 90 && Math.abs(o.obj.position.z - camera.position.z) < 90) g.userData.tick(t, dt);
      if (o.bubble) { o.bubble.position.y = o.bubble.userData.y0 ??= o.bubble.position.y; o.bubble.position.y += Math.sin(t * 3) * 0.12; const s = o.bubble.userData.full ? 1.3 + Math.sin(t * 6) * 0.1 : 1.15; o.bubble.scale.set(s, s, 1); }
    }
    placesTick(t, dt); ballTick(dt); fishTick(dt, t);
    if (inside) { const n = isNight(); for (const w of inside.wins) w.material.emissive.setHex(n ? 0x1a2a5a : 0x9fd8ff); }
  }
  dayNight();
  finishTick(t);
  const sc = mode === 'build' ? controls.target : avatar ? avatar.obj.position : null;
  if (sc) { sun.target.position.set(sc.x, 0, sc.z); sun.position.set(sc.x + sunOff.x, sunOff.y, sc.z + sunOff.z); sun.target.updateMatrixWorld(); }
  if (camTour && t - camTour.t0 > camTour.dur) endTour();
  if (camTour) { const a = (t - camTour.t0) * 0.25 + camYaw, rr = Math.max(40, AREA[2] - AREA[0] + 26); camera.position.set(Math.sin(a) * rr, rr * 0.62, Math.cos(a) * rr); camera.lookAt(0, 0, 0); }
  else if (mode === 'build') controls.update();
  else if (avatar) {
    const p = avatar.obj.position, dist = inside ? Math.min(camDist, 11) : camDist, yb = Math.max(0, avatar.p.body.position.y);
    tmpV.set(p.x + Math.sin(camYaw) * dist, dist * 0.85 + yb * 0.8, p.z + Math.cos(camYaw) * dist);
    if (camera.position.distanceTo(tmpV) > 60) camera.position.copy(tmpV); else camera.position.lerp(tmpV, Math.min(1, dt * 5));
    camera.lookAt(p.x, 1 + yb, p.z);
  } else { camera.position.set(0, 34, 30); camera.lookAt(0, 0, 0); }
  renderer.render(scene, camera);
}
function walkAnim(p, moving, t, dt) {
  // the Siege walk: hop and wiggle while moving, a little breathing bounce when still
  const ph = t * 9 + p.phase;
  if (moving) { p.body.position.y = Math.abs(Math.sin(ph * 1.2)) * 0.14 * p.h; p.body.rotation.z = Math.sin(ph * 1.2) * 0.14; }
  else {
    if (p.hop > 0) { p.hop = Math.max(0, p.hop - dt * 3); p.body.position.y = Math.sin((1 - p.hop) * Math.PI) * 0.25 * p.h; }
    else p.body.position.y *= 0.8;
    p.body.rotation.z *= 0.85;
    const br = 1 + Math.sin(t * 2 + p.phase) * 0.015; p.body.scale.set(1, br, 1);
  }
}
function turnTo(p, ang, dt) { let d = ang - p.obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.obj.rotation.y += d * Math.min(1, dt * 10); }
function moveAvatar(dt, t) {
  if (!avatar) return;
  const p = avatar.p, o = p.obj.position, nav = p.nav || OUT;
  let mx = 0, mz = 0;
  const free = mode === 'walk' && $('sheet').hidden && $('modal').hidden && !camTour && !FISHING && !GAME;
  if (free) {
    if (keys.has('w') || keys.has('arrowup')) mz -= 1; if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1; if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (joyVec) { mx = joyVec[0]; mz = joyVec[1]; }
  }
  const input = Math.hypot(mx, mz) > 0.05;
  if (input) walkTo = null;
  if (avatar.act) {
    if (input && avatar.act.cancel !== false) endAvatarAct();
    else { avatarActTick(dt, t); updateNear(); return; }
  }
  if (free && !input && walkTo) {
    while (walkTo.length && Math.hypot(walkTo[0][0] - o.x, walkTo[0][1] - o.z) < 0.2) walkTo.shift();
    if (!walkTo.length) walkTo = null;
    else { const dx = walkTo[0][0] - o.x, dz = walkTo[0][1] - o.z, d = Math.hypot(dx, dz), c = Math.cos(-camYaw), s = Math.sin(-camYaw); mx = (dx * c - dz * s) / d; mz = (dx * s + dz * c) / d; }
  }
  const len = Math.hypot(mx, mz), sp = keys.has('shift') || (walkTo && walkTo.length && Math.hypot(walkTo[walkTo.length - 1][0] - o.x, walkTo[walkTo.length - 1][1] - o.z) > 14) ? 9.5 : 5.5;
  if (len > 0.05) {
    const k = Math.min(1, len), nx = mx / len, nz = mz / len, c = Math.cos(camYaw), s = Math.sin(camYaw);
    const wx = nx * c + nz * s, wz = -nx * s + nz * c;   // camera-relative
    const step = sp * k * dt;
    const [rx, rz] = resolve(o.x + wx * step, o.z + wz * step, PR, nav, o.x, o.z);   // slides along walls and round corners
    o.x = rx; o.z = rz;
    turnTo(p, Math.atan2(wx, wz), dt);
    walkAnim(p, true, t, dt);
    if (!inside && BALL && Math.hypot(BALL.x - o.x, BALL.z - o.z) < PR + BALL.r + 0.1 && BALL.cool < t) { kickBall(wx * 7 * k, wz * 7 * k, 'me'); BALL.cool = t + 0.3; }
    if (inside && o.z > inside.matZ && Math.abs(o.x - IX) < 1.4 && t - inside.t0 > 0.6 && wz > 0.3) { leaveBuilding(); return; }
  } else walkAnim(p, false, t, dt);
  updateNear();
}
// ---------- pet life ----------
// Every pet runs a little daily routine from a queue of tasks: walk somewhere, do something there (work, sit, fish,
// swing, chat, play ball, warm up at the campfire...), then pick the next thing. At night they go home to bed.
const tnow = () => performance.now() / 1000;
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = a => a[Math.floor(Math.random() * a.length)];
function hourNow() { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
const isNight = (h = hourNow()) => h >= 23 || h < 6;
const isEve = (h = hourNow()) => h >= 18 && h < 23;
const WORK_EMO = { bank: ['🪙', '💰', '🧮'], workshop: ['🔨', '🧱', '💪'], hall: ['📋'], house: ['🧹'] };

// a free spot near (x, z) (spiralling out), so no pet is ever parked inside something
function freeNear(x, z, r0 = 0, nav = OUT) {
  if (!blocked(x, z, PR, nav)) return [x, z];
  for (let r = Math.max(0.5, r0); r < 12; r += 0.5) for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + r, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
    if (!blocked(nx, nz, PR, nav)) return [nx, nz];
  }
  return [x, z];
}
function randomSpot(R = Math.random) {   // somewhere inside the fence
  navSync(); const [x0, z0, x1, z1] = AREA;
  for (let i = 0; i < 20; i++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!blocked(x, z)) return [x, z]; }
  return freeNear((x0 + x1) / 2, (z0 + z1) / 2);
}
function placeSpot(pl) {   // somewhere in one of the places outside
  for (let i = 0; i < 20; i++) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * pl.r * 0.85, x = pl.x + Math.cos(a) * d, z = pl.z + Math.sin(a) * d; if (!blocked(x, z)) return [x, z]; }
  return freeNear(pl.x, pl.z + pl.r * 0.7);
}
function stepPet(p, dt, speed) {
  const o = p.obj.position;
  if (!p.path || !p.path.length) return 'there';
  const [wx, wz] = p.path[0], dx = wx - o.x, dz = wz - o.z, d = Math.hypot(dx, dz);
  if (d < 0.15) { p.path.shift(); return p.path.length ? 'moving' : 'there'; }
  const s = Math.min(d, speed * dt), [nx, nz] = resolve(o.x + dx / d * s, o.z + dz / d * s, PR, p.nav || OUT, o.x, o.z);
  const moved = Math.hypot(nx - o.x, nz - o.z);
  o.x = nx; o.z = nz;
  turnTo(p, Math.atan2(dx, dz), dt);
  return moved < s * 0.25 ? 'blocked' : 'moving';
}
function goTo(p, tx, tz) {
  const o = p.obj.position, path = findPath(o.x, o.z, tx, tz, p.nav || OUT);
  if (!path) return false;
  p.path = path; return true;
}

// emote bubbles over a pet's head
const emoTex = new Map();
function emoteSprite(e) {
  let t = emoTex.get(e);
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(48, 42, 34, 0, 7); x.fill(); x.beginPath(); x.moveTo(40, 70); x.lineTo(48, 88); x.lineTo(58, 70); x.fill();
    x.font = '42px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 48, 44);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; emoTex.set(e, t);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(0.85, 0.85, 1); s.renderOrder = 12; return s;
}
function emote(p, e, sec = 2.2) {
  clearEmote(p); const s = emoteSprite(e); s.userData.uid = p.obj.userData.uid; s.position.y = p.h * 1.1 + 0.6; p.obj.add(s); p.emo = s; p.emoT = sec;
}
function clearEmote(p) { if (p.emo) { p.emo.removeFromParent(); p.emo.material.dispose(); p.emo = null; } }
function emoteTick(p, dt, t) { if (!p.emo) return; p.emoT -= dt; p.emo.position.y = p.h * 1.1 + 0.6 + Math.sin(t * 4 + p.phase) * 0.05; if (p.emoT <= 0) clearEmote(p); }

// things pets carry
const PROPS = {
  rod: p => { const g = new THREE.Group(); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 1.7, 6), M(0x8a5a2b)); st.position.set(0, 0.8, 0.75); st.rotation.x = 1.0; const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.3, 3), M(0xffffff)); ln.position.set(0, 0.95, 1.45); g.add(st, ln); g.position.set(0.22 * p.h, 0.35 * p.h, 0); return g; },
  brick: p => { const g = new THREE.Group(); g.add(box(0.42, 0.2, 0.26, M(0xc0583c), 0, 0, 0), box(0.42, 0.2, 0.26, M(0xb04a30), 0, 0.21, 0)); g.position.y = p.h + 0.15; return g; },
  bag: p => { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), M(0xe8b04a, { metalness: .3, roughness: .5 })); s.scale.y = 0.85; const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.12, 8), M(0xa07020)); tie.position.y = 0.22; g.add(s, tie); g.position.y = p.h + 0.22; return g; },
  balloon: p => { const g = new THREE.Group(); g.add(box(0.01, 1.2, 0.01, M(0xffffff), 0, 0.6, 0)); const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), M(pickOne([0xff3b3b, 0xffd75e, 0x5cc8ff, 0xb57bff, 0x5fe39a]), { roughness: .3 })); b.scale.y = 1.2; b.position.y = 1.35; g.add(b); g.position.set(0.25 * p.h, 0.4 * p.h, 0); return g; },
  can: p => { const g = new THREE.Group(); g.add(cyl(0.12, 0.14, 0.22, M(0x5fa8e0), 0.11, 10)); const sp = box(0.04, 0.04, 0.3, M(0x5fa8e0), 0, 0.15, 0.2); sp.rotation.x = -0.6; g.add(sp); g.position.set(0.25 * p.h, 0.3 * p.h, 0.15); return g; },
  cup: p => { const g = new THREE.Group(); g.add(cyl(0.08, 0.06, 0.16, M(0xffffff), 0.08, 10), cyl(0.07, 0.07, 0.02, M(0x6b4226), 0.16, 10)); g.position.set(0.25 * p.h, 0.45 * p.h, 0.1); return g; },
  book: p => { const g = new THREE.Group(); g.add(box(0.3, 0.04, 0.22, M(pickOne([0xd9534f, 0x3f7fd9, 0x2eaa6a])), 0, 0, 0)); g.position.set(0, 0.55 * p.h, 0.28); g.rotation.x = -0.6; return g; },
  hammer: p => { const g = new THREE.Group(); g.add(box(0.06, 0.5, 0.06, M(0x8a5a2b), 0, 0, 0), box(0.24, 0.12, 0.12, M(0x777788, { metalness: .6 }), 0, 0.25, 0)); g.position.set(0.3 * p.h, 0.5 * p.h, 0.15); g.rotation.z = -0.5; return g; },
};
function setProp(p, kind) { p.propKind = kind || ''; if (p.prop) { p.prop.removeFromParent(); p.prop = null; } if (kind && PROPS[kind]) { p.prop = PROPS[kind](p); p.body.add(p.prop); } }

// spots in the places: a spot is free when nobody has reserved it
const freeSpot = list => { const f = list.filter(s => (s.busy || 0) < tnow()); return f.length ? pickOne(f) : null; };
const reserve = (s, sec = 60) => { s.busy = tnow() + sec; return s; };
function homeHouse(u) { const hs = S.ofType(town, 'house').filter(b => b.lvl >= 1); return hs.length ? hs[hash(u) % hs.length] : town.b.hall; }
function doorOf(b) { const q = bodyBox(b), odd = (b.o || 0) & 1, [dx, dz] = turn(b, 0, (odd ? q.hx : q.hz) + 0.5); return [q.x + dx, q.z + dz]; }
function pileSpot() { const q = bodyBox(town.b.hall); return freeNear(q.x - q.hx - 0.8, q.z + q.hz * 0.4); }
const ballPlayers = () => [...pets.values()].filter(p => p.q?.[0]?.play != null).length;

function chooseAct(p) {
  const h = hourNow();
  if (isNight(h) && Math.random() < 0.85) return 'sleep';
  if (p.mode === 'work' && Math.random() < 0.6) { const t = town.b[p.home]?.type; return (t === 'workshop' || t === 'bank') && Math.random() < 0.4 ? 'carry' : 'work'; }
  const opts = [['sit', 12], ['fish', 11], ['play', 9], ['swing', 6], ['chat', 15], ['wander', 14], ['fountain', 7], ['sand', 4], ['slide', 4]];
  if (isEve(h) || isNight(h)) opts.push(['camp', 30]);
  const has = t => S.ofType(town, t).some(b => b.lvl >= 1);
  if (has('cafe')) opts.push(['cafe', 12]); if (has('museum')) opts.push(['museum', 7]); if (has('library')) opts.push(['library', 6]); if (has('arcade')) opts.push(['arcade', 7]); if (has('casino')) opts.push(['casino', 9]);
  if (RIDES.some(r => r.kind === 'carousel' || r.kind === 'wheel')) opts.push(['ride', 12]); if (has('pool')) opts.push(['swim', 10]); if (has('garden')) opts.push(['garden', 7]);
  if (has('theater')) opts.push(['show', isEve(h) ? 40 : 6]); if (S.list(town).some(b => isDeco(b.type))) opts.push(['decor', 8]);
  let r = Math.random() * opts.reduce((a, o) => a + o[1], 0);
  for (const [k, w] of opts) if ((r -= w) < 0) return k;
  return 'wander';
}
function planAct(p, type) {
  const u = p.obj.userData.uid, q = [], go = (x, z, run) => q.push({ go: [x, z], run });
  switch (type) {
    case 'work': {
      const b = town.b[p.home]; if (!b) return planAct(p, 'wander');
      const [hx, hz] = homeSpot(u), c = bCenter(b), emos = WORK_EMO[b.type] || ['💪'];
      for (let i = 0; i < 3; i++) { const [x, z] = freeNear(hx + rnd(-0.9, 0.9), hz + rnd(-0.9, 0.9)); go(x, z); q.push({ do: rnd(2.5, 5), anim: 'work', face: c, emos }); }
      break;
    }
    case 'carry': {
      const b = town.b[p.home]; if (!b) return planAct(p, 'wander');
      const [hx, hz] = homeSpot(u), c = bCenter(b), [px, pz] = pileSpot(), bag = b.type === 'bank';
      go(hx, hz); q.push({ do: 1.5, anim: 'work', face: c, emos: [bag ? '🪙' : '🧱'] });
      q.push({ fn: p => setProp(p, bag ? 'bag' : 'brick') });
      go(px, pz); q.push({ do: 1.2, anim: 'work', face: bCenter(town.b.hall), prop: true, emo: bag ? '💰' : '🧱' });
      go(hx, hz);
      break;
    }
    case 'cafe': case 'museum': case 'library': case 'arcade': case 'casino': {   // pop inside for a while (and sometimes sit at a café table)
      if (type === 'cafe' && Math.random() < 0.5) { const st = freeSpot(CSEATS.filter(x => x.place === 'cafe')); if (st) { reserve(st); go(st.x, st.z); q.push({ fn: p => setProp(p, 'cup') }, { do: rnd(10, 20), anim: 'sit', face: st.face, y: st.y, spot: st, at: [st.x, st.z], prop: true, emos: ['☕', '🍰', '😋', '💬'] }); break; } }
      const b = pickOne(S.ofType(town, type).filter(x => x.lvl >= 1)); if (!b) return planAct(p, 'wander');
      go(...doorOf(b)); q.push({ do: rnd(12, 30), anim: 'hide' }, { fn: p => { if (type === 'cafe') setProp(p, 'cup'); emote(p, { cafe: '☕', museum: '🖼️', library: '📖', arcade: '🕹️', casino: pickOne(['🎰', '🤑', '😭', '🎲']) }[type], 2); } }, { go: freeNear(doorOf(b)[0] + rnd(-2, 2), doorOf(b)[1] + rnd(1, 3)) }, { do: 3, anim: 'look', prop: type === 'cafe' });
      break;
    }
    case 'ride': {
      const r = pickOne(RIDES.filter(x => x.seats)), st = r && freeSeat(r); if (!st) return planAct(p, 'wander');
      const n = V.buildings[r.b.type].size * CELL; st.user = p;
      go(...freeNear(...bAt(r.b, rnd(-1, 1), n / 2 + 0.5))); q.push({ do: rnd(25, 45), anim: 'ride', seat: st, spot: st, emos: ['😆', '🎵', '✨', '🙌', '📸'] });
      break;
    }
    case 'swim': {
      const r = pickOne(RIDES.filter(x => x.kind === 'pool')); if (!r) return planAct(p, 'wander');
      const u2 = bObjs.get(r.b.id)?.obj.userData.inner.userData, wt = u2.water, k = innerScale(r.b), [cx2, cz2] = loc(r.b, wt.x, wt.z), n = V.buildings.pool.size * CELL;
      go(...freeNear(...bAt(r.b, rnd(-1.5, 1.5), n / 2 + 0.3))); q.push({ do: rnd(15, 30), anim: 'swim', pool: { cx: cx2, cz: cz2, hw: wt.w / 2 * k - 0.4, lane: rnd(-1, 1) * (wt.d / 2 * k - 0.4), ph: rnd(0, 6), b: r.b }, emos: ['💦', '😎', '🏊', '🐬'] });
      break;
    }
    case 'garden': {
      const r = pickOne(RIDES.filter(x => x.kind === 'garden')); if (!r?.beds?.length) return planAct(p, 'wander');
      const [x, z] = pickOne(r.beds), [ox, oz] = turn(r.b, 0, 0.9), [gx, gz] = freeNear(x + ox, z + oz); go(gx, gz); q.push({ fn: p => setProp(p, 'can') }, { do: rnd(5, 9), anim: 'work', face: [x, z], prop: true, emos: ['💧', '🌷', '🌼', '😊'] });
      break;
    }
    case 'show': {   // evenings: up to 3 pets put on a show, the rest watch
      const r = pickOne(RIDES.filter(x => x.kind === 'stage')); if (!r) return planAct(p, 'wander');
      const u2 = bObjs.get(r.b.id)?.obj.userData.inner.userData, actors = [...pets.values()].filter(m => m.q?.[0]?.anim === 'dance').length;
      if (actors < 3 && Math.random() < 0.5) { const [x, z] = loc(r.b, rnd(-1.6, 1.6), u2.stage.z + rnd(-0.2, 0.4)), [ox, oz] = turn(r.b, 0, 2.2); go(...freeNear(x + ox, z + oz)); q.push({ do: rnd(15, 25), anim: 'dance', at: [x, z], y: 0.55, emos: ['🎵', '💃', '🎤', '✨', '🎶'] }); break; }
      const st = freeSpot(CSEATS.filter(x => x.place === 'theater')); if (!st) return planAct(p, 'wander');
      reserve(st); go(st.x, st.z); q.push({ do: rnd(15, 30), anim: 'sit', face: st.face, y: st.y, spot: st, at: [st.x, st.z], emos: ['👏', '😍', '🍿', '😂'] });
      break;
    }
    case 'decor': {
      const b = pickOne(S.list(town).filter(x => isDeco(x.type))); if (!b) return planAct(p, 'wander');
      if (b.type === 'bench') return planAct(p, 'sit');
      const [bx, bz] = bCenter(b), a = Math.random() * Math.PI * 2, [x, z] = freeNear(bx + Math.cos(a) * 1.3, bz + Math.sin(a) * 1.3);
      go(x, z); q.push({ do: rnd(3, 6), anim: 'look', face: [bx, bz], emos: { statue: ['😍', '🏆', '✨'], fountain: ['✨', '💧', '🪙'], balloons: ['🎈', '😆'], tree: ['🌳', '🐦', '😌'], flowers: ['🌼', '🐝', '😍'] }[b.type] || ['😊', '👀'] });
      break;
    }
    case 'sit': case 'camp': {
      const s = freeSpot(SEATS.concat(CSEATS.filter(s => s.place === 'town')).filter(s => type === 'camp' ? s.place === 'camp' : s.place !== 'camp')); if (!s) return planAct(p, 'wander');
      reserve(s); go(s.x, s.z);
      q.push({ do: type === 'camp' ? rnd(15, 30) : rnd(8, 18), anim: 'sit', face: s.face, y: s.y, spot: s, at: [s.x, s.z], emos: type === 'camp' ? ['🍡', '🔥', '🎵', '😌', '🌙'] : ['💭', '😊', '🎵', '😌', '☀️'] });
      break;
    }
    case 'fish': {
      const s = freeSpot(FISHSPOTS); if (!s) return planAct(p, 'wander');
      reserve(s); go(s.x, s.z); q.push({ do: rnd(10, 20), anim: 'fish', face: s.face, spot: s, at: [s.x, s.z] });
      break;
    }
    case 'play': {
      if (!BALL || ballPlayers() >= 3) return planAct(p, 'wander');
      go(...freeNear(BALL.x + rnd(-2, 2), BALL.z + rnd(-2, 2)), true); q.push({ play: rnd(12, 22) });
      break;
    }
    case 'swing': {
      const s = freeSpot(SWINGS); if (!s) return planAct(p, 'wander');
      reserve(s); go(s.x, s.z); q.push({ do: rnd(8, 15), anim: 'swing', spot: s, emos: ['😆', '🎵', '💨'] });
      break;
    }
    case 'slide': {
      if (!SLIDE || (SLIDE.busy || 0) > tnow()) return planAct(p, 'wander');
      reserve(SLIDE, 20); go(SLIDE.x, SLIDE.z); q.push({ do: 1.6, anim: 'slide', spot: SLIDE });
      break;
    }
    case 'chat': {
      const o = p.obj.position;
      const mates = [...pets.values()].filter(m => m !== p && m.mode !== 'avatar' && m.obj.visible && m.act === 'wander' && m.q?.length && !m.q[0].chat && Math.hypot(m.obj.position.x - o.x, m.obj.position.z - o.z) < 20);
      if (!mates.length) return planAct(p, 'wander');
      const m = pickOne(mates), mp = m.obj.position, [cx2, cz2] = freeNear((o.x + mp.x) / 2, (o.z + mp.z) / 2);
      const dx = mp.x - o.x, dz = mp.z - o.z, d = Math.hypot(dx, dz) || 1, ox = dx / d * 0.6, oz = dz / d * 0.6, len = rnd(6, 10);
      resetPet(m); m.act = 'chat';
      m.q = [{ go: freeNear(cx2 + ox, cz2 + oz) }, { do: len, anim: 'chat', with: p, chat: true, emos: ['💬', '😄', '❤️', '🎵', '😂', '👋'] }];
      go(...freeNear(cx2 - ox, cz2 - oz)); q.push({ do: len, anim: 'chat', with: m, chat: true, emos: ['💬', '😄', '❤️', '🎵', '😂', '👋'] });
      break;
    }
    case 'fountain': {
      if (!FOUNTAIN) return planAct(p, 'wander');
      const a = Math.random() * Math.PI * 2, [x, z] = freeNear(FOUNTAIN.x + Math.cos(a) * 2.4, FOUNTAIN.z + Math.sin(a) * 2.4);
      go(x, z); q.push({ do: rnd(4, 8), anim: 'look', face: [FOUNTAIN.x, FOUNTAIN.z], emos: ['✨', '🪙', '😍', '💧'] });
      break;
    }
    case 'sand': {
      if (!SAND) return planAct(p, 'wander');
      const [x, z] = freeNear(SAND.x + rnd(-0.6, 0.6), SAND.z + rnd(-0.6, 0.6));
      go(x, z); q.push({ do: rnd(6, 10), anim: 'work', face: [SAND.x, SAND.z], emos: ['🏰', '🏖️', '🪣'] });
      break;
    }
    case 'sleep': {
      const h = homeHouse(u); if (!h) return planAct(p, 'wander');
      go(...doorOf(h)); q.push({ fn: p => emote(p, '💤', 1.5) }); q.push({ do: 25, anim: 'hide', until: () => isNight() });
      break;
    }
    default: {   // wander: around one of the places, or around town
      const pl = Math.random() < 0.6 ? pickOne(Object.values(PLACES)) : null, [x, z] = pl ? placeSpot(pl) : randomSpot();
      go(x, z); q.push({ do: rnd(2, 5), anim: 'look', emos: ['👀', '🌸', '😊', '🎵', '🦋'] });
    }
  }
  return q;
}
function resetPet(p) {
  if (p.q) { for (const k of p.q) { if (k.spot) { k.spot.busy = 0; if (k.spot.user === p) k.spot.user = null; } if (k.seat && k.seat.user === p) k.seat.user = null; } }
  p.q = null; p.path = null; setProp(p, null); p.obj.visible = true; p.body.position.y = 0; p.body.scale.set(1, 1, 1); p.body.rotation.x = 0;
}
function startAnim(p, task) {
  const o = p.obj.position;
  if (task.at && Math.hypot(task.at[0] - o.x, task.at[1] - o.z) < 1.4) { o.x = task.at[0]; o.z = task.at[1]; }
  if (task.anim === 'fish') setProp(p, 'rod');
  if (task.anim === 'hide') p.obj.visible = false;
  if (task.anim === 'swing') task.spot.user = p;
  if (task.anim === 'swim') { const P2 = task.pool, [lx, lz] = turn(P2.b, 0, P2.lane); o.set(P2.cx + lx, 0, P2.cz + lz); burst(o.x, 0.2, o.z, [0xbfeaff, 0xffffff], 20, 2, 0.8, 1.5); }
  if (task.anim === 'dance' && task.at) { o.set(task.at[0], 0, task.at[1]); }
  if (task.anim === 'slide') task.t0 = 0;
  if (task.emo) emote(p, task.emo);
}
function endAnim(p, task) {
  p.obj.visible = true; p.body.scale.set(1, 1, 1);
  if (task.prop || task.anim === 'fish') setProp(p, null);
  if (task.spot) { task.spot.busy = 0; if (task.spot.user === p) task.spot.user = null; }
  if (task.anim === 'ride' && task.seat) task.seat.user = null;
  if (task.anim === 'swim') p.body.rotation.x = 0;
  if (task.anim === 'swing' || task.anim === 'slide' || task.anim === 'ride' || task.anim === 'swim' || task.anim === 'dance') { p.body.position.y = 0; const [x, z] = freeNear(p.obj.position.x, p.obj.position.z + (task.anim === 'dance' ? 2.2 : 0), 0.5, p.nav || OUT); p.obj.position.set(x, 0, z); }
}
function animDo(p, task, t, dt) {
  const o = p.obj.position, f = task.face, a = task.anim;
  if (f != null) turnTo(p, typeof f === 'number' ? f : Math.atan2(f[0] - o.x, f[1] - o.z), dt);
  if (task.emos && !p.emo && Math.random() < dt * (a === 'chat' ? 0.8 : 0.12)) emote(p, pickOne(task.emos));
  if (a === 'hide') { p.obj.visible = false; return; }
  if (a === 'sit' || a === 'sleep') {
    p.body.position.y += ((task.y ?? 0.3) - p.body.position.y) * Math.min(1, dt * 8); p.body.rotation.z *= 0.85;
    const br = 1 + Math.sin(t * 2 + p.phase) * 0.02; p.body.scale.set(1, (a === 'sleep' ? 0.8 : 0.94) * br, 1);
    if (a === 'sleep' && !p.emo && Math.random() < dt * 0.6) emote(p, '💤', 2.5);
    return;
  }
  if (a === 'swing') {
    const s = task.spot; s.user = p; s.seat.getWorldPosition(tmpV);
    o.set(tmpV.x, 0, tmpV.z); p.body.position.y = Math.max(0, tmpV.y - 0.05); turnTo(p, s.face, dt); return;
  }
  if (a === 'slide') {   // up the ladder, down the chute
    const s = task.spot, k = 1 - task.left / task.do;
    if (k < 0.45) { const f2 = k / 0.45; o.set(s.lx, 0, s.lz0 + (s.lz1 - s.lz0) * f2); p.body.position.y = s.top * f2; turnTo(p, s.face, dt); }
    else { const f2 = Math.min(1, (k - 0.45) / 0.55); o.set(s.lx, 0, s.cz0 + (s.cz1 - s.cz0) * f2); p.body.position.y = s.top * (1 - f2) + 0.1 * f2; turnTo(p, s.face, dt); if (f2 > 0.2 && !p.emo) emote(p, '😆', 1.2); }
    return;
  }
  if (a === 'ride') { const st = task.seat; st.user = p; st.obj.getWorldPosition(tmpV); o.set(tmpV.x, 0, tmpV.z); p.body.position.y = tmpV.y; p.obj.rotation.y = st.face() + (st.rot || 0); p.body.scale.set(1, 0.94, 1); return; }
  if (a === 'swim') { const P2 = task.pool, k = (task.do - task.left) * 0.45 + P2.ph, [dx, dz] = turn(P2.b, Math.sin(k) * P2.hw, P2.lane); o.set(P2.cx + dx, 0, P2.cz + dz); turnTo(p, (Math.cos(k) > 0 ? Math.PI / 2 : -Math.PI / 2) + ROT(P2.b), dt); p.body.position.y = -0.18 + Math.sin(t * 6 + p.phase) * 0.05; p.body.rotation.x = 0.9; return; }
  if (a === 'dance') { p.obj.rotation.y += dt * 2; p.body.position.y = (task.y || 0) + Math.abs(Math.sin(t * 6 + p.phase)) * 0.25 * p.h; p.body.rotation.z = Math.sin(t * 6 + p.phase) * 0.15; return; }
  if (a === 'work' && p.hop <= 0 && Math.random() < dt * 0.9) p.hop = 1;
  if (a === 'fish' && p.prop) {
    p.prop.rotation.x = Math.sin(t * 1.7 + p.phase) * 0.06;
    if (task.left < 1.5 && !task.caught) { task.caught = true; if (Math.random() < 0.55) { emote(p, pickOne(['🐟', '🐠', '🦀', '👢', '🐡']), 2.5); p.hop = 1; } else emote(p, '💧'); }
  }
  if (a === 'chat' && task.with) { const w = task.with.obj.position; turnTo(p, Math.atan2(w.x - o.x, w.z - o.z), dt); if (Math.random() < dt * 0.4) p.hop = 1; }
  walkAnim(p, false, t, dt);
}
function petAI(p, dt, t) {
  if (!p.q || !p.q.length) {
    if (p.planner) p.q = p.planner(p);
    else { p.act = chooseAct(p); p.q = planAct(p, p.act); }
    if (!p.q?.length) p.q = [{ do: 1, anim: 'look' }];
  }
  const task = p.q[0], o = p.obj.position;
  if (task.go) {
    if (!task.started) { task.started = true; p.obj.visible = true; if (!goTo(p, task.go[0], task.go[1])) { p.q.shift(); return; } p.speed = task.run ? 3.4 : rnd(2.1, 2.7); }
    const r = stepPet(p, dt, p.speed);
    if (r === 'moving') { p.stuckT = 0; walkAnim(p, true, t, dt); return; }
    if (r === 'blocked' && (p.stuckT = (p.stuckT || 0) + dt) < 0.5) { walkAnim(p, true, t, dt); return; }
    p.stuckT = 0; p.q.shift(); return;
  }
  if (task.fn) { p.q.shift(); task.fn(p); return; }
  if (task.play != null) {   // chase the ball and kick it at a goal
    if (!task.started) { task.started = true; task.left = task.play; task.goal = BALL && pickOne(BALL.goals); }
    task.left -= dt; task.cool = (task.cool || 0) - dt;
    if (!BALL || task.left <= 0) { p.q.shift(); return; }
    const b = BALL, gx = task.goal.x - b.x, gz = task.goal.z - b.z, gd = Math.hypot(gx, gz) || 1;
    const ax = b.x - gx / gd * 0.55, az = b.z - gz / gd * 0.55, dx = ax - o.x, dz = az - o.z, d = Math.hypot(dx, dz);
    if (Math.hypot(b.x - o.x, b.z - o.z) < 0.75 && task.cool <= 0 && !b.scored) { const k = rnd(4.5, 7.5); kickBall(gx / gd * k + rnd(-1.2, 1.2), gz / gd * k + rnd(-1.2, 1.2), p); task.cool = 1.1; p.hop = 1; }
    if (d > 0.2) { const s = Math.min(d, 3.6 * dt), [nx, nz] = resolve(o.x + dx / d * s, o.z + dz / d * s, PR, OUT, o.x, o.z); o.x = nx; o.z = nz; turnTo(p, Math.atan2(dx, dz), dt); walkAnim(p, true, t, dt); }
    else walkAnim(p, false, t, dt);
    return;
  }
  if (!task.started) { task.started = true; task.left = task.do; startAnim(p, task); }
  task.left -= dt;
  animDo(p, task, t, dt);
  if (task.left <= 0) { if (task.until?.()) task.left = task.do; else { p.q.shift(); endAnim(p, task); } }
}

// day and night follow your clock; lamps and house windows light up at night
let dnLast = -1;
function dayNight() {
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  if (Math.abs(h - dnLast) < 0.02) return; dnLast = h;
  const el = Math.sin((h - 6) / 12 * Math.PI), day = Math.max(0, Math.min(1, el * 2 + 0.3)), ang = (h - 6) / 12 * Math.PI;
  sunOff.set(Math.cos(ang) * 40, Math.max(8, Math.sin(ang) * 50), 20); sun.intensity = 0.25 + 2.0 * day;
  sun.color.setHSL(0.1, 0.6, 0.55 + 0.35 * day);
  hemi.intensity = 0.35 + 0.8 * day;
  const sky = new THREE.Color().lerpColors(new THREE.Color(0x1a1f4a), new THREE.Color(0x9fd8ff), day);
  if (h > 5 && h < 8 || h > 17 && h < 20) sky.lerp(new THREE.Color(0xffa070), 0.25 * (1 - Math.abs(day - 0.5) * 2));
  if (!inside || camTour) { scene.background.copy(sky); scene.fog.color.copy(sky); }
  const night = 1 - day;
  for (const l of lampLights.concat(placeLamps)) { if (l.light) l.light.intensity = night > 0.4 ? 18 * night : 0; l.bulb.material.emissiveIntensity = night > 0.4 ? 2 * night : 0; }
  for (const o of bObjs.values()) {
    const u = o.obj.userData.inner.userData, lit = night > 0.4;
    if (u.win) u.win.material.emissive.setHex(lit ? 0xffb040 : 0x000000);
    for (const w of u.wins || []) w.material.emissive?.setHex(lit ? 0xffb040 : 0x000000);
    for (const b of u.glow || []) b.material.emissiveIntensity = lit ? 1.6 : 0.15;
    if (u.pool) u.pool.material.opacity = lit ? 0.22 * night : 0;
    if (u.spots && avatar?.act?.type !== 'stage') for (const sp of u.spots) sp.intensity = isEve(h) || isNight(h) ? 25 : 0;
  }
  NIGHT_SHOW = isEve() || isNight();
}

// ---------- the places outside the fence ----------
// Four places on the island around the town, reached through gates in the fence: the Plaza (fountain, benches, the
// notice board, the fish stall), the Pond (a dock to fish from, ducks), the Park (a ball pitch with goals, swings, a
// slide, a sandbox) and Campfire Hill (a campfire with log seats, a tent, a telescope).
let PLACES = {}, SEATS = [], FISHSPOTS = [], SWINGS = [], SPOTS = [], FOUNTAIN = null, SAND = null, SLIDE = null, BALL = null;
let placeGroup, placeLamps = [], placeLabels = [], PSTATIC = { boxes: [], circles: [], bridges: [] }, gateGroup;
const FX = { jets: null, flames: [], fireLight: null, ducks: [], castles: [], bobber: null, bursts: [] };
const cyl = (rt, rb, h, mat, y = 0, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; return m; };
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
function flat(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; return m; }
function textPlane(text, w = 2, h = 0.6, bg = '#7a5230', fg = '#fff3d6') {
  const t = canvasTex(256, Math.round(256 * h / w), (x, cw, ch) => { x.fillStyle = bg; x.fillRect(0, 0, cw, ch); x.fillStyle = fg; x.font = `${Math.round(ch * 0.55)}px "Lilita One", system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cw / 2, ch / 2 + 2); });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .9 }));
}
function placesDef() {
  const R = (W() / 2 + 6) * CELL;
  return {
    plaza: { id: 'plaza', x: 0, z: R, r: 6.5, name: 'Plaza', icon: '⛲' },
    pond: { id: 'pond', x: R, z: 0, r: 6.2, name: 'Pond', icon: '🎣' },
    park: { id: 'park', x: -R, z: 0, r: 7, name: 'Park', icon: '⚽' },
    camp: { id: 'camp', x: 0, z: -R, r: 6, name: 'Campfire Hill', icon: '🔥' },
  };
}
function makeLamp(x, z, list = placeLamps) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), M(0x333344)); pole.position.y = 1.2;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc860, emissiveIntensity: 0 })); bulb.position.y = 2.5;
  const light = new THREE.PointLight(0xffc860, 0, 14, 1.6); light.position.y = 2.5;
  g.add(pole, bulb, light); list.push({ bulb, light }); PSTATIC.circles.push({ x, z, r: 0.12 }); return g;
}
function bench(x, z, face, place) {
  const g = new THREE.Group(), wood = M(0xb07a4a), iron = M(0x444455);
  g.add(box(1.5, 0.08, 0.45, wood, 0, 0.45, 0), box(1.5, 0.4, 0.07, wood, 0, 0.75, -0.22));
  for (const sx of [-0.65, 0.65]) g.add(box(0.07, 0.45, 0.4, iron, sx, 0.22, 0));
  g.position.set(x, 0, z); g.rotation.y = face;
  const seat = { x: x + Math.sin(face) * 0.05, z: z + Math.cos(face) * 0.05, face, y: 0.32, place };
  SEATS.push(seat); SPOTS.push({ id: 'sit', label: '🪑 Sit down', x, z, r: 1.2, run: () => avatarSit(seat) });
  return g;
}
function buildPlaces() {
  placeGroup = new THREE.Group(); gateGroup = new THREE.Group(); scene.add(placeGroup, gateGroup);
  PLACES = placesDef(); const add = (...m) => placeGroup.add(...m), stone = M(0xd8d2c4), wood = M(0x9a6a3c);
  const C = PSTATIC.circles, B = PSTATIC.boxes;
  // ----- Plaza -----
  {
    const P = PLACES.plaza;
    const pave = canvasTex(128, 128, (x) => { x.fillStyle = '#e4d9bf'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#cbbd9c'; x.lineWidth = 3; for (let i = 0; i <= 128; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i + (i % 64 ? 16 : 0)); x.lineTo(128, i + (i % 64 ? 16 : 0)); x.stroke(); } }, [5, 5]);
    add(flat(new THREE.CircleGeometry(P.r, 48), new THREE.MeshStandardMaterial({ map: pave, roughness: 1 }), P.x, 0.016, P.z));
    const water = new THREE.MeshStandardMaterial({ color: 0x5cc8ff, roughness: .1, metalness: .2, transparent: true, opacity: .85 });
    const f = new THREE.Group(); f.position.set(P.x, 0, P.z);
    f.add(cyl(1.6, 1.7, 0.5, stone, 0.25, 28), cyl(1.42, 1.42, 0.06, water, 0.5, 28), cyl(0.22, 0.3, 1.5, stone, 0.95, 12), cyl(0.75, 0.35, 0.25, stone, 1.65, 20), cyl(0.62, 0.62, 0.04, water, 1.78, 20));
    add(f); C.push({ x: P.x, z: P.z, r: 1.65 }); FOUNTAIN = { x: P.x, z: P.z };
    // water jets: a little particle fountain
    const n = 70, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { vel.push([0, 0, 0, Math.random() * 1.2]); pos[i * 3 + 1] = -10; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    FX.jets = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbfeaff, size: 0.12, transparent: true, opacity: .9 })); FX.jets.userData = { vel, x: P.x, z: P.z }; add(FX.jets);
    SPOTS.push({ id: 'wish', label: '🪙 Make a wish', x: P.x, z: P.z, r: 2.7, run: () => wish() });
    for (const deg of [20, 160, 200, 340]) { const a = deg * Math.PI / 180, bx = P.x + Math.cos(a) * 4.2, bz = P.z + Math.sin(a) * 4.2; add(bench(bx, bz, Math.atan2(P.x - bx, P.z - bz), 'plaza')); }
    // the notice board, facing the town
    { const g = new THREE.Group(), x = P.x + 2.6, z = P.z - 4.7; g.position.set(x, 0, z); g.rotation.y = Math.PI;
      g.add(box(0.12, 2, 0.12, wood, -0.8, 1, 0), box(0.12, 2, 0.12, wood, 0.8, 1, 0), box(1.8, 1.1, 0.08, M(0x8a5a2b), 0, 1.4, 0), box(1.95, 0.12, 0.25, M(0x6b4226), 0, 2.02, 0));
      const pc = [0xfff6d8, 0xd8f0ff, 0xffe0e8, 0xe8ffd8]; for (let i = 0; i < 4; i++) { const pp = box(0.36, 0.42, 0.02, M(pc[i]), -0.55 + i * 0.37, 1.4 + (i % 2 ? 0.12 : -0.1), -0.05); pp.rotation.z = (i - 1.5) * 0.08; g.add(pp); }
      add(g); B.push({ x, z, hx: 0.95, hz: 0.15 });
      SPOTS.push({ id: 'board', label: () => `📋 Read the board (${todos().done.length}/${todos().list.length})`, x, z: z - 0.6, r: 1.6, run: () => openSheet({ board: true }) }); }
    // the fish stall
    { const g = new THREE.Group(), x = P.x, z = P.z + 4.9; g.position.set(x, 0, z); g.rotation.y = Math.PI;
      g.add(box(2.4, 0.9, 0.8, M(0x9a6a3c), 0, 0.45, 0), box(2.5, 0.08, 0.9, M(0xc8a070), 0, 0.92, 0));
      for (const sx of [-1.15, 1.15]) g.add(box(0.1, 2.2, 0.1, wood, sx, 1.1, -0.35));
      for (let i = 0; i < 6; i++) g.add(box(0.42, 0.08, 1.1, M(i % 2 ? 0xffffff : 0x3f7fd9), -1.05 + i * 0.42, 2.25, 0.05));
      const ice = box(1.6, 0.1, 0.6, M(0xd8f4ff), 0, 0.99, 0); g.add(ice);
      const sign = textPlane('🐟 Fish Journal', 1.7, 0.4, '#3f7fd9'); sign.position.set(0, 1.75, -0.36); sign.rotation.y = Math.PI; g.add(sign);
      add(g); B.push({ x, z, hx: 1.25, hz: 0.45 });
      SPOTS.push({ id: 'stall', label: '🐟 Fish Journal', x, z: z - 1.1, r: 1.6, run: () => openSheet({ fish: true }) }); }
    add(makeLamp(P.x - 5.6, P.z - 3), makeLamp(P.x + 5.6, P.z + 3));
    for (const [a, col] of [[0.9, 0xff7aa8], [2.2, 0xffd75e], [4.0, 0xb57bff], [5.4, 0xff9a5a]]) flowers(P.x + Math.cos(a) * 6, P.z + Math.sin(a) * 6, col, add);
  }
  // ----- Pond -----
  {
    const P = PLACES.pond, wr = 4.8;
    add(flat(new THREE.CircleGeometry(wr + 0.9, 40), M(0xdcc58f), P.x, 0.013, P.z));
    const wm = new THREE.MeshStandardMaterial({ color: 0x3aa0dd, roughness: .15, metalness: .15 });
    add(flat(new THREE.CircleGeometry(wr, 40), wm, P.x, 0.03, P.z));
    C.push({ x: P.x, z: P.z, r: wr - 0.25, water: true });
    const x0 = P.x - wr - 0.9, x1 = P.x - 1.2, dock = new THREE.Group();
    dock.add(box(x1 - x0, 0.12, 1.4, M(0xa8784a), (x0 + x1) / 2, 0.12, P.z));
    for (let x = x0 + 0.3; x < x1; x += 1.1) for (const s of [-0.62, 0.62]) dock.add(box(0.14, 0.5, 0.14, M(0x6b4226), x, 0.05, P.z + s));
    add(dock); PSTATIC.bridges.push({ x0: P.x - wr - 0.6, x1: x1 - 0.1, z0: P.z - 0.55, z1: P.z + 0.55 });
    const fx = x1 - 0.45;
    SPOTS.push({ id: 'fish', label: '🎣 Go fishing', x: fx, z: P.z, r: 1.3, run: startFishing });
    FX.cast = { x: fx, z: P.z, bx: fx + 2.4, bz: P.z + 0.3 };
    for (const a of [-1.3, -0.6, 0.15, 0.9, 1.6, 2.3]) { const x = P.x + Math.cos(a) * (wr + 0.5), z = P.z + Math.sin(a) * (wr + 0.5); FISHSPOTS.push({ x, z, face: Math.atan2(P.x - x, P.z - z) }); }
    FISHSPOTS.push({ x: x0 + 1.4, z: P.z + 0.35, face: Math.PI / 2 });
    const pad = M(0x4f9e3a); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4, d = 1.5 + (i % 3) * 1.0; const m = flat(new THREE.CircleGeometry(0.32, 10, 0.3, 5.8), pad, P.x + Math.cos(a) * d, 0.05, P.z + Math.sin(a) * d); add(m); if (i % 3 === 0) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), M(0xffb6d9)); fl.position.set(m.position.x, 0.1, m.position.z); add(fl); } }
    const reed = M(0x5f8f3a); for (let i = 0; i < 26; i++) { const a = 0.3 + i * 0.21, d = wr + 0.15; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 2.75) continue; const r = cyl(0.03, 0.04, 0.9 + (i % 4) * 0.2, reed, 0.45, 5); r.position.set(P.x + Math.cos(a) * d, r.position.y, P.z + Math.sin(a) * d); add(r); }
    for (let i = 0; i < 2; i++) { const d = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), M(i ? 0xffffff : 0xffe066)); body.scale.set(1, 0.7, 1.3); const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M(i ? 0xffffff : 0xffe066)); head.position.set(0, 0.22, 0.26); const beak = box(0.08, 0.05, 0.14, M(0xff9a2a), 0, 0.2, 0.42); d.add(body, head, beak); d.position.y = 0.12; add(d); FX.ducks.push({ obj: d, r: 2.4 + i * 0.9, sp: 0.25 + i * 0.12, ph: i * 3, x: P.x, z: P.z }); }
    const bob = new THREE.Group(); bob.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M(0xff3b3b)), Object.assign(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, 6.3, 0, 1.6), M(0xffffff)), {})); bob.visible = false; add(bob); FX.bobber = bob;
    for (const [a, s] of [[2.6, 0.5], [-2.5, 0.4], [0.6, 0.35]]) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s), M(0x9a9aa8)); r.position.set(P.x + Math.cos(a) * (wr + 1.2), s * 0.5, P.z + Math.sin(a) * (wr + 1.2)); r.castShadow = true; add(r); C.push({ x: r.position.x, z: r.position.z, r: s * 0.9 }); }
  }
  // ----- Park -----
  {
    const P = PLACES.park, PX = P.x + 1, PZ = P.z, L = 5.2;
    const pitch = canvasTex(128, 200, (x, w, h) => { x.fillStyle = '#69b84c'; x.fillRect(0, 0, w, h); x.fillStyle = '#62ad46'; for (let i = 0; i < h; i += 40) x.fillRect(0, i, w, 20); x.strokeStyle = '#ffffff'; x.lineWidth = 4; x.strokeRect(4, 4, w - 8, h - 8); x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); x.beginPath(); x.arc(w / 2, h / 2, 22, 0, 7); x.stroke(); x.strokeRect(w / 2 - 30, 4, 60, 26); x.strokeRect(w / 2 - 30, h - 30, 60, 26); });
    add(flat(new THREE.PlaneGeometry(6.4, L * 2 + 0.4), new THREE.MeshStandardMaterial({ map: pitch, roughness: 1 }), PX, 0.014, PZ));
    const white = M(0xffffff), net = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .35 });
    const goals = [];
    for (const s of [-1, 1]) {
      const gz = PZ + s * L, g = new THREE.Group();
      g.add(box(0.1, 1.3, 0.1, white, -1.1, 0.65, 0), box(0.1, 1.3, 0.1, white, 1.1, 0.65, 0), box(2.3, 0.1, 0.1, white, 0, 1.3, 0));
      g.add(box(2.3, 1.3, 0.04, net, 0, 0.65, s * 0.8), box(0.04, 1.3, 0.8, net, -1.1, 0.65, s * 0.4), box(0.04, 1.3, 0.8, net, 1.1, 0.65, s * 0.4), box(2.3, 0.04, 0.8, net, 0, 1.3, s * 0.4));
      g.position.set(PX, 0, gz); add(g);
      C.push({ x: PX - 1.1, z: gz, r: 0.1 }, { x: PX + 1.1, z: gz, r: 0.1 });
      B.push({ x: PX, z: gz + s * 0.8, hx: 1.2, hz: 0.06 }, { x: PX - 1.1, z: gz + s * 0.4, hx: 0.05, hz: 0.42 }, { x: PX + 1.1, z: gz + s * 0.4, hx: 0.05, hz: 0.42 });
      goals.push({ x: PX, z: gz + s * 0.42, s });
    }
    const bt = canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#222'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc((i * 37) % w, (i * 23) % h, 9, 0, 7); x.fill(); } });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), new THREE.MeshStandardMaterial({ map: bt, roughness: .5 })); ball.castShadow = true; add(ball);
    BALL = { x: PX, z: PZ, vx: 0, vz: 0, r: 0.3, mesh: ball, goals, home: [PX, PZ], last: null, scored: 0, cool: 0, park: P };
    SPOTS.push({ id: 'kick', label: '⚽ Kick the ball', get x() { return BALL.x; }, get z() { return BALL.z; }, r: 1.3, run: () => { const a = avatar.obj.rotation.y; kickBall(Math.sin(a) * 11, Math.cos(a) * 11, 'me'); avatar.p.hop = 1; } });
    // swings: two seats on one frame
    { const sx = P.x - 4.9, g = new THREE.Group(), red = M(0xd9534f);
      for (const s of [-1.9, 1.9]) { const a = box(0.12, 2.8, 0.12, red, -0.6, 1.3, s), b = box(0.12, 2.8, 0.12, red, 0.6, 1.3, s); a.rotation.z = 0.22; b.rotation.z = -0.22; g.add(a, b); C.push({ x: sx - 0.6, z: P.z + s, r: 0.15 }, { x: sx + 0.6, z: P.z + s, r: 0.15 }); }
      g.add(box(0.14, 0.14, 4.1, red, 0, 2.65, 0)); g.position.set(sx, 0, P.z); add(g);
      for (const s of [-0.85, 0.85]) {
        const pivot = new THREE.Group(); pivot.position.set(sx, 2.6, P.z + s);
        const rope = M(0x8a7a6a); pivot.add(box(0.03, 2.1, 0.03, rope, 0, -1.05, -0.25), box(0.03, 2.1, 0.03, rope, 0, -1.05, 0.25));
        const seat = box(0.45, 0.06, 0.6, M(0x5a3a1c), 0, -2.12, 0); pivot.add(seat); add(pivot);
        const seatPt = new THREE.Object3D(); seatPt.position.set(0, -2.1, 0); pivot.add(seatPt);
        const sw = { pivot, seat: seatPt, x: sx + 1.0, z: P.z + s, face: Math.PI / 2, amp: 0, ph: 0, user: null };
        SWINGS.push(sw); SPOTS.push({ id: 'swing', label: '🎠 Swing', x: sx + 0.5, z: P.z + s, r: 1.0, run: () => avatarSwing(sw) });
      } }
    // the slide: ladder at the north end, chute down to the south
    { const x = P.x + 5.3, z0 = P.z + 1.6, top = 1.7, g = new THREE.Group(), yel = M(0xffc93c), blue = M(0x3f7fd9);
      for (const s of [-0.35, 0.35]) g.add(box(0.08, top + 0.6, 0.08, blue, s, (top + 0.6) / 2, 0));
      for (let i = 1; i < 5; i++) g.add(box(0.7, 0.05, 0.05, blue, 0, i * top / 5, 0));
      g.add(box(0.8, 0.08, 0.7, blue, 0, top, 0.35));
      const ch = box(0.7, 0.06, 3.0, yel, 0, top / 2 + 0.05, 1.95); ch.rotation.x = Math.atan2(top, 2.8); g.add(ch);
      for (const s of [-0.36, 0.36]) { const r = box(0.05, 0.2, 3.0, yel, s, top / 2 + 0.17, 1.95); r.rotation.x = ch.rotation.x; g.add(r); }
      g.position.set(x, 0, z0); add(g); B.push({ x, z: z0 + 1.5, hx: 0.42, hz: 1.6 });
      SLIDE = { x, z: z0 - 0.5, lx: x, lz0: z0 - 0.3, lz1: z0 + 0.35, cz0: z0 + 0.5, cz1: z0 + 3.4, top, face: 0 };
      SPOTS.push({ id: 'slide', label: '🛝 Go down the slide', x, z: z0 - 0.5, r: 1.1, run: avatarSlide }); }
    // the sandbox
    { const x = P.x + 5.1, z = P.z - 3.3, sand = M(0xf0d9a0), fr = M(0xb07a4a);
      add(box(2.2, 0.12, 2.2, sand, x, 0.06, z)); for (const [dx, dz, w, d] of [[0, -1.1, 2.4, 0.15], [0, 1.1, 2.4, 0.15], [-1.1, 0, 0.15, 2.4], [1.1, 0, 0.15, 2.4]]) add(box(w, 0.25, d, fr, x + dx, 0.12, z + dz));
      const pail = cyl(0.14, 0.11, 0.22, M(0xff5d6c), 0.23, 10); pail.position.set(x + 0.6, 0.23, z - 0.5); add(pail);
      SAND = { x, z }; SPOTS.push({ id: 'sand', label: '🏰 Build a sandcastle', x, z, r: 1.6, run: sandcastle }); }
    add(makeLamp(P.x + 6.6, P.z - 1.6));
    for (const [a, col] of [[1.2, 0xffd75e], [2.0, 0xff7aa8], [4.3, 0x7ad9ff], [5.1, 0xffffff]]) flowers(P.x + Math.cos(a) * 6.6, P.z + Math.sin(a) * 6.6, col, add);
  }
  // ----- Campfire Hill -----
  {
    const P = PLACES.camp;
    add(flat(new THREE.CircleGeometry(3.6, 32), M(0xb08a5a), P.x, 0.014, P.z));
    const fire = new THREE.Group(); fire.position.set(P.x, 0, P.z);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2), M(0x8a8a94)); s.position.set(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65); fire.add(s); }
    for (let i = 0; i < 3; i++) { const l = cyl(0.08, 0.08, 1.0, M(0x6b4226), 0.12, 8); l.rotation.z = Math.PI / 2; l.rotation.y = i * Math.PI / 3; fire.add(l); }
    for (const [h, c, s] of [[0.9, 0xff6a00, 0.32], [0.65, 0xffb000, 0.22], [0.45, 0xfff07a, 0.13]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(s, h, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, transparent: true, opacity: .9 })); f.position.y = 0.2 + h / 2; fire.add(f); FX.flames.push(f); }
    FX.fireLight = new THREE.PointLight(0xff9a3a, 6, 12, 1.5); FX.fireLight.position.y = 1.2; fire.add(FX.fireLight);
    add(fire); C.push({ x: P.x, z: P.z, r: 0.85 });
    SPOTS.push({ id: 'camp', label: '🍡 Roast a marshmallow', x: P.x, z: P.z, r: 2.0, run: marshmallow });
    for (const deg of [10, 80, 150, 210, 300]) {   // log seats round the fire
      const a = deg * Math.PI / 180, x = P.x + Math.cos(a) * 2.5, z = P.z + Math.sin(a) * 2.5, face = Math.atan2(P.x - x, P.z - z);
      const lg = cyl(0.2, 0.2, 1.2, M(0x7a5230), 0.2, 10); lg.rotation.z = Math.PI / 2; const holder = new THREE.Group(); holder.add(lg); holder.position.set(x, 0, z); holder.rotation.y = face + Math.PI / 2; add(holder);
      const seat = { x, z, face, y: 0.2, place: 'camp' }; SEATS.push(seat); SPOTS.push({ id: 'log', label: '🪵 Sit by the fire', x, z, r: 0.9, run: () => avatarSit(seat) });
    }
    { const x = P.x + 4, z = P.z - 1.8, tent = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.9, 4), M(0x2eaa6a)); tent.position.set(x, 0.95, z); tent.rotation.y = Math.PI / 4 + 0.3; tent.castShadow = true; add(tent);
      const door = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.0, 3), M(0x1f6a44)); door.position.set(x - 0.55, 0.5, z + 0.65); add(door); C.push({ x, z, r: 1.15 }); }
    { const x = P.x, z = P.z - 5.0, g = new THREE.Group(); g.position.set(x, 0, z);
      g.add(box(1.6, 0.12, 1.6, M(0xa8784a), 0, 0.06, 0));
      for (const a of [0, 2.1, 4.2]) { const leg = box(0.05, 1.3, 0.05, M(0x444455), Math.cos(a) * 0.22, 0.65, Math.sin(a) * 0.22); leg.rotation.x = Math.sin(a) * 0.18; leg.rotation.z = -Math.cos(a) * 0.18; g.add(leg); }
      const tube = cyl(0.09, 0.14, 1.1, M(0xc8a040, { metalness: .6, roughness: .3 }), 0, 12); tube.rotation.x = -1.1; tube.position.set(0, 1.4, -0.2); g.add(tube);
      add(g); C.push({ x, z, r: 0.3 });
      SPOTS.push({ id: 'scope', label: '🔭 Look through the telescope', x, z: z + 0.7, r: 1.3, run: () => { tour(9); todo('look'); } }); }
    for (const [a, col] of [[0.5, 0xffd75e], [2.6, 0xb57bff], [3.6, 0xff7aa8]]) flowers(P.x + Math.cos(a) * 5.4, P.z + Math.sin(a) * 5.4, col, add);
  }
  for (const pl of Object.values(PLACES)) { const l = labelSprite(`${pl.icon} ${pl.name}`, ''); l.position.set(pl.x, 4.2, pl.z); l.visible = false; placeGroup.add(l); placeLabels.push({ l, pl }); }
}
function flowers(x, z, col, add) {
  const g = new THREE.Group(), stem = M(0x3f8f3a), pet = M(col), mid = M(0xfff07a);
  for (let i = 0; i < 6; i++) { const a = i * 1.05, d = 0.25 + (i % 2) * 0.25, s = cyl(0.02, 0.02, 0.35, stem, 0.17, 4); s.position.x = Math.cos(a) * d; s.position.z = Math.sin(a) * d; const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), pet); f.position.set(s.position.x, 0.38, s.position.z); const c = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), mid); c.position.set(f.position.x, 0.42, f.position.z); g.add(s, f, c); }
  g.position.set(x, 0, z); add(g);
}
// the gates, the avenues out to the places (paved, with street lamps) and signposts depend on how big the town is
let roadTex = null;
function syncGates() {
  gateGroup.clear();
  const [x0, z0, x1, z1] = AREA, P = PLACES, half = 1.5;
  roadTex ||= canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#cfc4ae'; x.fillRect(0, 0, w, h); x.fillStyle = '#bdb29a'; for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) { x.fillRect(c * 22 + (r % 2) * 11 - 10, r * 16 + 1, 20, 14); } x.fillStyle = '#e2d8c2'; for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) x.fillRect(c * 22 + (r % 2) * 11 - 9, r * 16 + 2, 18, 3); });
  const curbM = M(0xe8e2d4);
  const strip = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.5) return;
    const t = roadTex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, len / 4); t.needsUpdate = true;
    const m = flat(new THREE.PlaneGeometry(half * 2, len), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), (ax + bx) / 2, 0.012, (az + bz) / 2); m.rotation.z = Math.atan2(bx - ax, bz - az); gateGroup.add(m);
    const ang = Math.atan2(bx - ax, bz - az), nx = Math.cos(ang), nz = -Math.sin(ang);
    for (const s of [-1, 1]) { const c = box(0.16, 0.08, len, curbM, (ax + bx) / 2 + nx * s * (half + 0.05), 0.04, (az + bz) / 2 + nz * s * (half + 0.05)); c.rotation.y = ang; c.castShadow = false; gateGroup.add(c); }
    // street lamps along it, both sides in turn (bulbs only: the real lights stay at the corners and places)
    for (let k = 5; k < len - 3; k += 9) { const f = k / len, s = (Math.floor(k / 9) % 2) ? 1 : -1, lx = ax + (bx - ax) * f + nx * s * (half + 0.6), lz = az + (bz - az) * f + nz * s * (half + 0.6); gateGroup.add(streetLamp(lx, lz)); }
  };
  strip(0, z0, 0, P.camp.z + P.camp.r - 0.5); strip(0, z1, 0, P.plaza.z - P.plaza.r + 0.3);
  strip(x1, 0, P.pond.x - 4.8 - 0.9, 0); strip(x0, 0, P.park.x + P.park.r - 0.3, 0);
  // arches over the gates, with the way to each place
  const arch = (x, z, rot, pl) => {
    const g = new THREE.Group(), wood = M(0x8a5a2b); g.position.set(x, 0, z); g.rotation.y = rot;
    g.add(box(0.22, 2.6, 0.22, wood, -2, 1.3, 0), box(0.22, 2.6, 0.22, wood, 2, 1.3, 0), box(4.5, 0.25, 0.3, wood, 0, 2.6, 0));
    const t = textPlane(`${pl.icon} ${pl.name}`, 2.6, 0.55); t.position.set(0, 2.15, 0.16); g.add(t);
    const t2 = textPlane(`${pl.icon} ${pl.name}`, 2.6, 0.55); t2.position.set(0, 2.15, -0.16); t2.rotation.y = Math.PI; g.add(t2);
    gateGroup.add(g);
  };
  arch(0, z0, 0, P.camp); arch(0, z1, 0, P.plaza); arch(x1, 0, Math.PI / 2, P.pond); arch(x0, 0, Math.PI / 2, P.park);
}
const streetLampGeo = {};
function streetLamp(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  streetLampGeo.pole ||= new THREE.CylinderGeometry(0.05, 0.07, 2.3, 6); streetLampGeo.bulb ||= new THREE.SphereGeometry(0.18, 10, 8);
  const pole = new THREE.Mesh(streetLampGeo.pole, M(0x333344)); pole.position.y = 1.15;
  const bulb = new THREE.Mesh(streetLampGeo.bulb, new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc860, emissiveIntensity: 0 })); bulb.position.y = 2.35;
  g.add(pole, bulb); lampLights.push({ bulb, light: null }); return g;
}

// ---------- particles: sparkles, confetti, fireworks ----------
function burst(x, y, z, colors = [0xffd75e, 0xff7aa8, 0x7ad9ff, 0x5fe39a], n = 40, speed = 4, life = 1.4, up = 3) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); const c = new THREE.Color(colors[i % colors.length]); col.set([c.r, c.g, c.b], i * 3); const a = Math.random() * Math.PI * 2, e = Math.random() * 2 - 1; vel.push([Math.cos(a) * Math.sqrt(1 - e * e) * speed, Math.abs(e) * speed + up, Math.sin(a) * Math.sqrt(1 - e * e) * speed]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false }));
  scene.add(pts); FX.bursts.push({ pts, vel, life, left: life });
}
function fireworks(x, z) { for (let i = 0; i < 6; i++) setTimeout(() => burst(x + rnd(-4, 4), rnd(7, 11), z + rnd(-4, 4), [pickOne([0xff5d6c, 0xffd75e, 0x7ad9ff, 0xb57bff, 0x5fe39a]), 0xffffff], 70, 5, 1.8, 0), i * 380); }

// ---------- what's going on out there, every frame ----------
function placesTick(t, dt) {
  // fountain jets
  if (FX.jets) {
    const a = FX.jets.geometry.attributes.position, { vel, x, z } = FX.jets.userData;
    for (let i = 0; i < vel.length; i++) {
      const v = vel[i];
      if (v[3] > 0) { v[3] -= dt; if (v[3] <= 0) { const an = Math.random() * Math.PI * 2, s = rnd(0.4, 0.9); v[0] = Math.cos(an) * s; v[1] = rnd(2.2, 3.2); v[2] = Math.sin(an) * s; a.setXYZ(i, x, 1.85, z); } continue; }
      v[1] -= 9 * dt; a.setXYZ(i, a.getX(i) + v[0] * dt, a.getY(i) + v[1] * dt, a.getZ(i) + v[2] * dt);
      if (a.getY(i) < 0.55) v[3] = 0.001;
    }
    a.needsUpdate = true;
  }
  // campfire flicker, brighter at night
  const night = isNight() || isEve();
  FX.flames.forEach((f, i) => { const s = 1 + Math.sin(t * (9 + i * 3) + i) * 0.12 + Math.sin(t * 23 + i) * 0.05; f.scale.set(s, s * (night ? 1.15 : 0.7), s); });
  if (FX.fireLight) FX.fireLight.intensity = (night ? 9 : 2) + Math.sin(t * 13) * 1.2;
  for (const d of FX.ducks) { const a = t * d.sp + d.ph; d.obj.position.set(d.x + Math.cos(a) * d.r, 0.12 + Math.sin(t * 3 + d.ph) * 0.02, d.z + Math.sin(a) * d.r); d.obj.rotation.y = -a; }
  for (const s of SWINGS) { if (s.user) { s.amp = Math.min(s.user === 'me' ? 0.85 : 0.6, s.amp + dt * 0.25); } else s.amp *= Math.pow(0.4, dt); s.ph += dt * 2.3; s.pivot.rotation.z = Math.sin(s.ph) * s.amp; }
  for (let i = FX.bursts.length - 1; i >= 0; i--) {
    const b = FX.bursts[i], a = b.pts.geometry.attributes.position; b.left -= dt;
    for (let k = 0; k < b.vel.length; k++) { const v = b.vel[k]; v[1] -= 6 * dt; a.setXYZ(k, a.getX(k) + v[0] * dt, a.getY(k) + v[1] * dt, a.getZ(k) + v[2] * dt); }
    a.needsUpdate = true; b.pts.material.opacity = Math.max(0, b.left / b.life);
    if (b.left <= 0) { b.pts.removeFromParent(); b.pts.geometry.dispose(); b.pts.material.dispose(); FX.bursts.splice(i, 1); }
  }
  const o = avatar?.obj.position;
  for (const { l, pl } of placeLabels) l.visible = !inside && (mode === 'build' || (o && Math.hypot(o.x - pl.x, o.z - pl.z) < pl.r + 9));
}

// ---------- the ball ----------
function kickBall(vx, vz, who) { if (!BALL || BALL.scored) return; BALL.vx = vx; BALL.vz = vz; BALL.last = who; }
function ballTick(dt) {
  const b = BALL; if (!b) return;
  const sp = Math.hypot(b.vx, b.vz);
  if (sp > 0.02) {
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    if (blocked(nx, b.z, b.r)) b.vx *= -0.6; else b.x = nx;
    if (blocked(b.x, nz, b.r)) b.vz *= -0.6; else b.z = nz;
    const k = Math.pow(0.4, dt); b.vx *= k; b.vz *= k;
    const ax = new THREE.Vector3(b.vz, 0, -b.vx).normalize(); b.mesh.rotateOnWorldAxis(ax, sp * dt / b.r);
  } else { b.vx = b.vz = 0; }
  b.mesh.position.set(b.x, b.r, b.z);
  if (!b.scored) for (const g of b.goals) if (Math.abs(b.x - g.x) < 0.95 && Math.abs(b.z - g.z) < 0.45) {
    b.scored = 1.8; burst(g.x, 1, g.z, undefined, 60, 4);
    if (b.last === 'me') { toast('⚽ GOAL!'); todo('goal'); if (avatar) emote(avatar.p, '🎉'); claim({ k: 'goal' }).then(w => { if (w) toast(`⚽ GOAL! ${rewardTxt(w)}`); }); }
    else if (b.last?.obj) emote(b.last, '🎉');
    for (const p of pets.values()) if (p.mode !== 'avatar' && Math.hypot(p.obj.position.x - g.x, p.obj.position.z - g.z) < 9) { emote(p, pickOne(['🎉', '👏', '😮'])); p.hop = 1; }
  }
  if (b.scored) { b.scored -= dt; if (b.scored <= 0) { b.scored = 0; [b.x, b.z] = b.home; b.vx = b.vz = 0; } }
  if (Math.hypot(b.x - b.park.x, b.z - b.park.z) > b.park.r + 5) { b.lost = (b.lost || 0) + dt; if (b.lost > 6) { b.lost = 0; [b.x, b.z] = b.home; b.vx = b.vz = 0; } } else b.lost = 0;
}

// ---------- things you can do ----------
function avatarSit(seat) { const o = avatar.obj.position; o.set(seat.x, 0, seat.z); avatar.act = { type: 'sit', seat }; walkTo = null; }
function avatarSwing(sw) { if (sw.user && sw.user !== 'me') { toast('Someone is on that swing. Try the other one!'); return; } sw.user = 'me'; avatar.act = { type: 'swing', sw }; walkTo = null; todo('swing'); }
function avatarSlide() { avatar.act = { type: 'slide', t: 0, cancel: false }; walkTo = null; }
function endAvatarAct() {
  const a = avatar?.act; if (!a) return;
  avatar.act = null; const p = avatar.p; p.body.scale.set(1, 1, 1); cityActEnd(a);
  if (a.type === 'swing') { a.sw.user = null; const [x, z] = freeNear(a.sw.x, a.sw.z); avatar.obj.position.set(x, 0, z); }
  if (a.type === 'hammer') setProp(p, null);
}
function avatarActTick(dt, t) {
  const a = avatar.act, p = avatar.p, o = p.obj.position;
  if (cityActTick(a, dt, t)) return;
  if (a.type === 'sit') { p.body.position.y += (a.seat.y - p.body.position.y) * Math.min(1, dt * 8); turnTo(p, a.seat.face, dt); p.body.scale.set(1, 0.94, 1); return; }
  if (a.type === 'swing') { a.sw.seat.getWorldPosition(tmpV); o.set(tmpV.x, 0, tmpV.z); p.body.position.y = Math.max(0, tmpV.y - 0.05); turnTo(p, a.sw.face, dt); return; }
  if (a.type === 'slide') {
    const s = SLIDE; a.t += dt;
    if (a.t < 0.8) { const f = a.t / 0.8; o.set(s.lx, 0, s.lz0 + (s.lz1 - s.lz0) * f); p.body.position.y = s.top * f; turnTo(p, 0, dt); }
    else if (a.t < 1.6) { const f = (a.t - 0.8) / 0.8; o.set(s.lx, 0, s.cz0 + (s.cz1 - s.cz0) * f); p.body.position.y = s.top * (1 - f) + 0.1 * f; if (!p.emo) emote(p, '😆', 1.2); }
    else { avatar.act = null; o.set(s.lx, 0, s.cz1 + 0.6); p.hop = 1; todo('slide'); }
    return;
  }
  if (a.type === 'hammer') { a.t -= dt; if (p.hop <= 0) p.hop = 1; walkAnim(p, false, t, dt); if (a.t <= 0) { endAvatarAct(); toast(pickOne(['Bonk bonk! 🔨', 'You helped make a brick. Sort of. 🧱', 'The workers cheer you on 🎉'])); } return; }
  if (a.type === 'fish') { turnTo(p, Math.PI / 2, dt); walkAnim(p, false, t, dt); return; }
  walkAnim(p, false, t, dt);
}
const FORTUNES = ['A rare fish is close. Very close.', 'Your pets think you are great.', 'Someone in the valley is humming your song.', 'Tomorrow brings a gift.', 'A goal is in your future.', 'The ducks approve of you.', 'Good things come to those who collect on time.', 'The campfire will be extra cosy tonight.', 'A golden koi swims when the moon is up.'];
function wish(fx = FOUNTAIN.x, fz = FOUNTAIN.z) {
  const o = avatar.obj.position;
  burst(fx, 1.9, fz, [0xffd75e, 0xffffff, 0x7ad9ff], 50, 3); emote(avatar.p, '✨');
  for (const p of pets.values()) if (p.mode !== 'avatar' && p.obj.visible && Math.hypot(p.obj.position.x - o.x, p.obj.position.z - o.z) < 9) { emote(p, pickOne(['😍', '✨', '👏'])); p.hop = 1; }
  toast('🪙 ' + pickOne(FORTUNES), 3500); todo('wish');
}
function marshmallow() {
  emote(avatar.p, '🍡', 1.6); setTimeout(() => avatar && emote(avatar.p, pickOne(['😋', '🔥', '🤤']), 1.6), 1700);
  toast(isNight() || isEve() ? 'Toasty! The fire crackles in the dark.' : 'Golden brown. Perfect.'); todo('camp');
}
function sandcastle() {
  const c = new THREE.Group(), sand = M(0xe8c98a);
  c.add(box(0.5, 0.3, 0.5, sand, 0, 0.27, 0)); for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { const tw = cyl(0.09, 0.11, 0.45, sand, 0.33, 8); tw.position.x = dx; tw.position.z = dz; c.add(tw); }
  const flag = box(0.12, 0.08, 0.01, M(0xff5d6c), 0.06, 0.7, 0); c.add(flag, box(0.015, 0.3, 0.015, M(0x444444), 0, 0.6, 0));
  c.position.set(SAND.x + rnd(-0.6, 0.6), 0, SAND.z + rnd(-0.6, 0.6)); placeGroup.add(c); FX.castles.push(c);
  if (FX.castles.length > 3) FX.castles.shift().removeFromParent();
  emote(avatar.p, '🏰'); avatar.p.hop = 1; toast(pickOne(['A fine castle! 🏰', 'Your best castle yet.', 'The tide can’t reach this one.']));
}
let camTour = null;
function tour(sec) { camTour = { t0: lastT, dur: sec }; applyFog(); toast('Tap anywhere to stop looking', 2500); }
function endTour() { if (!camTour) return; camTour = null; applyFog(); }
function applyFog() {
  if (inside && !camTour) { scene.background.setHex(0x2a1f18); scene.fog.color.setHex(0x2a1f18); scene.fog.near = 30; scene.fog.far = 70; }
  else { scene.fog.near = 70; scene.fog.far = 190; dnLast = -1; }
}

// ---------- fishing ----------
const RAR = [{ n: 'Common', w: 55, c: '#cfd8e3', zone: 0.34 }, { n: 'Uncommon', w: 28, c: '#5fe39a', zone: 0.26 }, { n: 'Rare', w: 12, c: '#5cc8ff', zone: 0.19 }, { n: 'Epic', w: 4.5, c: '#c58bff', zone: 0.13 }, { n: 'Legendary', w: 0.5, c: '#ffc93c', zone: 0.09 }];
const FISH = [
  { id: 'minnow', name: 'Pebble Minnow', e: '🐟', r: 0, cm: [4, 9] }, { id: 'perch', name: 'Puddle Perch', e: '🐟', r: 0, cm: [10, 22] }, { id: 'boot', name: 'Old Boot', e: '👢', r: 0, cm: [24, 30] },
  { id: 'guppy', name: 'Sunny Guppy', e: '🐠', r: 1, cm: [3, 7] }, { id: 'puffer', name: 'Bubble Puffer', e: '🐡', r: 1, cm: [12, 25] }, { id: 'crab', name: 'Pond Crab', e: '🦀', r: 1, cm: [8, 16] }, { id: 'shrimp', name: 'Shrimpling', e: '🦐', r: 1, cm: [3, 6] },
  { id: 'turtle', name: 'Shell Turtle', e: '🐢', r: 2, cm: [20, 40] }, { id: 'squid', name: 'Ink Squid', e: '🦑', r: 2, cm: [15, 35] },
  { id: 'octo', name: 'Wiggly Octopus', e: '🐙', r: 3, cm: [30, 60] }, { id: 'koi', name: 'Golden Koi', e: '🎏', r: 3, cm: [40, 70], night: true }, { id: 'lobster', name: 'Moon Lobster', e: '🦞', r: 3, cm: [20, 45], night: true },
  { id: 'whale', name: 'Valley Whale', e: '🐳', r: 4, cm: [300, 600] },
];
let FISHING = null;
function journal() {
  const j = { ...LSV.get('fish_' + KEY, {}) };
  for (const [id, f] of Object.entries(town?.fish || {})) { const x = j[id]; j[id] = { n: Math.max(x?.n || 0, f.n), best: Math.max(x?.best || 0, f.best) }; }
  return j;
}
const RW = () => V.rewards;
// claim a reward: saved as an event (quiet: if today's limit is reached it just doesn't pay)
async function claim(ev) { if (!RW()) return null; const pre = [town.mats, town.coinsIn]; const ok = await save({ a: 'reward', ...ev }, { quiet: true }); return ok ? { mats: town.mats - pre[0], coins: town.coinsIn - pre[1] } : null; }
const rewardTxt = w => [w.mats ? `+${fmt(w.mats)} ${MAT().icon}` : '', w.coins ? `+${fmt(w.coins)} 🪙` : ''].filter(Boolean).join(' ');
function rollFish() {
  const night = isNight() || isEve(), w = RAR.map((r, i) => r.w * (night && i >= 2 ? 1.6 : 1));
  for (let k = 0; k < 20; k++) {
    let x = Math.random() * w.reduce((a, b) => a + b, 0), ri = 0; while ((x -= w[ri]) > 0 && ri < 4) ri++;
    const opts = FISH.filter(f => f.r === ri && (!f.night || night)); if (opts.length) return pickOne(opts);
  }
  return FISH[0];
}
function startFishing() {
  const c = FX.cast; avatar.obj.position.set(c.x, 0, c.z); walkTo = null;
  avatar.act = { type: 'fish', cancel: false }; setProp(avatar.p, 'rod');
  FISHING = { state: 'wait', t: rnd(1.8, 4.5) }; FX.bobber.visible = true; FX.bobber.position.set(c.bx, 0.08, c.bz);
  fishUI();
}
function endFishing() { FISHING = null; FX.bobber.visible = false; if (avatar) { setProp(avatar.p, null); avatar.act = null; } $('fishui').hidden = true; }
function fishMain() {   // the big button (also Space / E)
  const F = FISHING; if (!F) return;
  if (F.state === 'bite') { const f = rollFish(); F.fish = f; F.state = 'reel'; F.needle = 0; F.dir = 1; F.speed = 1.0 + f.r * 0.32; const z = RAR[f.r].zone; F.z0 = rnd(0.15, 0.85 - z); F.z1 = F.z0 + z; fishUI(); return; }
  if (F.state === 'reel') {
    if (F.needle >= F.z0 && F.needle <= F.z1) {
      const f = F.fish, cm = Math.round(rnd(...f.cm) * 10) / 10, j = journal(), had = j[f.id];
      j[f.id] = { n: (had?.n || 0) + 1, best: Math.max(had?.best || 0, cm) }; LSV.set('fish_' + KEY, j);
      F.state = 'got'; F.cm = cm; F.isNew = !had; F.best = j[f.id].best; F.paid = '…';
      claim({ k: 'fish', r: f.r, f: f.id, cm }).then(w => { if (FISHING === F) { F.paid = w ? rewardTxt(w) : VISIT ? 'no reward while visiting' : 'no reward: today’s fishing limit reached'; fishUI(); } });
      burst(FX.cast.bx, 0.5, FX.cast.bz, [0x7ad9ff, 0xffffff, RAR[f.r].c === '#ffc93c' ? 0xffd75e : 0x5cc8ff], 40, 3); emote(avatar.p, f.e, 2.5); avatar.p.hop = 1; todo('fish');
    } else F.state = 'snap';
    fishUI(); return;
  }
  if (F.state === 'miss' || F.state === 'snap' || F.state === 'got') { F.state = 'wait'; F.t = rnd(1.8, 4.5); fishUI(); }
}
function fishTick(dt, t) {
  const F = FISHING; if (!F) return;
  const b = FX.bobber, c = FX.cast;
  if (F.state === 'wait') { F.t -= dt; b.position.y = 0.08 + Math.sin(t * 3) * 0.02; if (F.t <= 0) { F.state = 'bite'; F.t = 0.95; fishUI(); } }
  else if (F.state === 'bite') { F.t -= dt; b.position.y = -0.04 + Math.sin(t * 30) * 0.04; if (F.t <= 0) { F.state = 'miss'; fishUI(); } }
  else if (F.state === 'reel') { F.needle += F.dir * F.speed * dt; if (F.needle > 1) { F.needle = 1; F.dir = -1; } if (F.needle < 0) { F.needle = 0; F.dir = 1; } const n = $('f-needle'); if (n) n.style.left = (F.needle * 100) + '%'; b.position.set(c.bx + Math.sin(t * 7) * 0.15, 0.02, c.bz + Math.cos(t * 5) * 0.1); }
  else b.position.y = 0.08;
}
function fishUI() {
  const F = FISHING, el = $('fishui'); if (!F) { el.hidden = true; return; } el.hidden = false;
  const k = TOUCH ? '' : ' <kbd>Space</kbd>';
  let h = '';
  if (F.state === 'wait') h = `<p class="fs">🎣 Waiting for a bite…</p><div class="btnrow"><button class="btn" data-f="stop">Stop fishing</button></div>`;
  if (F.state === 'bite') h = `<p class="fs big">❗ A bite!</p><button class="btn gold fbig pulse" data-f="main">REEL IT IN${k}</button>`;
  if (F.state === 'reel') h = `<p class="fs">Stop the needle in the green!</p><div class="fbar"><i class="fzone" style="left:${F.z0 * 100}%;width:${(F.z1 - F.z0) * 100}%"></i><b id="f-needle" class="fneedle"></b></div><button class="btn gold fbig" data-f="main">STOP${k}</button>`;
  if (F.state === 'miss') h = `<p class="fs">It got away… 💨</p><div class="btnrow"><button class="btn gold" data-f="main">Cast again${k}</button><button class="btn" data-f="stop">Done</button></div>`;
  if (F.state === 'snap') h = `<p class="fs">Snap! The line broke. 😵</p><div class="btnrow"><button class="btn gold" data-f="main">Cast again${k}</button><button class="btn" data-f="stop">Done</button></div>`;
  if (F.state === 'got') { const f = F.fish, r = RAR[f.r]; h = `<div class="fcard"><i>${f.e}</i><div><b>${esc(f.name)}${F.isNew ? ' <u>New!</u>' : ''}</b><small style="color:${r.c}">${r.n}</small><small>${F.cm} cm · best ${F.best} cm</small>${RW() ? `<small class="paid">${esc(F.paid || '')}</small>` : ''}</div></div><div class="btnrow"><button class="btn gold" data-f="main">Cast again${k}</button><button class="btn" data-f="stop">Done</button></div>`; }
  el.innerHTML = h;
}

// ---------- today's to-dos ----------
const TODO_NEEDS = { ride: ['carousel', 'wheel'], cafe: ['cafe'], arcade: ['arcade'], museum: ['museum'], swim: ['pool'], show: ['theater'], garden: ['garden'], library: ['library'] };
const TODO_ALL = { ride: ['🎡', 'Ride the Carousel or the Ferris Wheel'], cafe: ['☕', 'Have a drink at the Paw Café'], arcade: ['🕹️', 'Play Treat Catch in the Arcade'], museum: ['🖼️', 'Visit the Collection Museum'], swim: ['🏊', 'Go for a swim'], show: ['🎤', 'Get up on stage at the Theater'], garden: ['💧', 'Water the flowers in a garden'], library: ['📚', 'Read a book at the Library'],
  collect: ['🪙', 'Collect from a building'], fish: ['🎣', 'Catch a fish at the Pond'], goal: ['⚽', 'Score a goal in the Park'], wish: ['⛲', 'Make a wish at the fountain'], inside: ['🚪', 'Go inside a building'], camp: ['🍡', 'Roast a marshmallow at the campfire'], look: ['🔭', 'Look through the telescope'], swing: ['🎠', 'Have a go on the swings'], slide: ['🛝', 'Go down the slide'] };
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function todos() {
  const day = todayKey(); let st = LSV.get('todo_' + KEY, null);
  if (!st || st.day !== day) {
    const have = k => !TODO_NEEDS[k] || TODO_NEEDS[k].some(t => S.ofType(town, t).some(b => b.lvl >= 1));
    const R = S.makeRng(hash(day + KEY)), pool = Object.keys(TODO_ALL).filter(k => k !== 'collect' && have(k)), list = ['collect'];
    while (list.length < 4) { const k = pool.splice(Math.floor(R() * pool.length), 1)[0]; list.push(k); }
    st = { day, list, done: [] }; LSV.set('todo_' + KEY, st);
  }
  return st;
}
function todo(id) {
  if (VISIT) return;
  const st = todos(); if (!st.list.includes(id) || st.done.includes(id)) return;
  st.done.push(id); LSV.set('todo_' + KEY, st); renderTodoChip();
  const n = st.done.length;
  if (n === st.list.length) { const o = avatar?.obj.position; fireworks(o?.x || 0, o?.z || 0); claimDay(); }
  else toast(`✅ ${TODO_ALL[id][1]} (${n}/${st.list.length})`, 3000);
}
const dayClaimed = () => !!town?.days?.includes(todos().day);
async function claimDay() {
  const st = todos(); if (st.done.length < st.list.length || dayClaimed()) return;
  const w = await claim({ k: 'day', day: st.day });
  toast(w ? `🎉 Everything done today! ${rewardTxt(w)}` : '🎉 Everything done today! New things to do tomorrow.', 4500);
  renderTodoChip(); if (sheetFor?.board) renderSheet();
}
function renderTodoChip() { const st = todos(); $('r-todo').innerHTML = `📋 <b>${st.done.length}/${st.list.length}</b>`; $('r-todo').classList.toggle('done', st.done.length === st.list.length); }
function boardHTML() {
  const st = todos();
  return head('📋 Today in the valley', new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })) + `<div class="sbody">
    <div class="todos">${st.list.map(k => `<div class="td${st.done.includes(k) ? ' on' : ''}"><i>${st.done.includes(k) ? '✅' : TODO_ALL[k][0]}</i><span>${esc(TODO_ALL[k][1])}</span></div>`).join('')}</div>
    ${RW() ? `<div class="rwbox">${dayClaimed() ? `✅ Today's reward collected: ${rewardTxt({ mats: RW().day[0], coins: RW().day[1] })}` : st.done.length === st.list.length ? `<button class="btn gold" data-act="claimday">Collect ${rewardTxt({ mats: RW().day[0], coins: RW().day[1] })}</button>` : `🎁 Finish all ${st.list.length} for ${rewardTxt({ mats: RW().day[0], coins: RW().day[1] })}`}</div>
    <h3>Rewards</h3>
    <ul class="pts">
      <li>🎣 Fish: ${RW().fish.map((m, i) => `<span style="color:${RAR[i].c}">${RAR[i].n}</span> ${m}`).join(' · ')} ${MAT().icon} (up to ${RW().cap.fish} fish a day, ${S.rewardsToday(town, 'fish', now()).n} so far)</li>
      <li>⚽ Goals: ${RW().goal} ${MAT().icon} each (up to ${RW().cap.goal} a day, ${S.rewardsToday(town, 'goal', now()).n} so far)</li>
      ${RW().game ? `<li>🕹️ Arcade: score 30+ in Treat Catch for ${RW().game} ${MAT().icon} (up to ${RW().cap.game} a day, ${S.rewardsToday(town, 'game', now()).n} so far)</li>` : ''}
      ${V.museum ? `<li>🖼️ Museum milestones: ${MAT().icon} for every ${V.museum.need.slice(0, 3).join(', ')}… different pets you own</li>` : ''}
    </ul>` : ''}
    <h3>Places to go</h3>
    <ul class="pts">
      <li>⛲ <b>Plaza</b> (south gate): make a wish at the fountain, sit on a bench, see your Fish Journal.</li>
      <li>🎣 <b>Pond</b> (east gate): fish from the dock. Rarer fish bite in the evening and at night.</li>
      <li>⚽ <b>Park</b> (west gate): kick the ball into a goal, swings, the slide and the sandbox.</li>
      <li>🔥 <b>Campfire Hill</b> (north gate): marshmallows, log seats and a telescope. Pets gather there in the evening.</li>
      <li>🚪 Walk up to a building's door to go inside. Build 🎡 fun buildings in Build mode for more to do.</li>
      <li>🗺️ The map button (or M) fast-travels anywhere in the city.</li>
    </ul>
    <p class="note">Your pets keep their own day: they work, take breaks, play, chat with each other and go home to bed at night (your clock).</p></div>`;
}
function fishHTML() {
  const j = journal(), found = FISH.filter(f => j[f.id]).length;
  return head('🐟 Fish Journal', `${found}/${FISH.length} found`) + `<div class="sbody"><div class="fj">${FISH.map(f => { const r = RAR[f.r], x = j[f.id]; return `<div class="fjc${x ? '' : ' no'}"><i>${x ? f.e : '❓'}</i><b>${x ? esc(f.name) : '???'}</b><small style="color:${r.c}">${r.n}${f.night ? ' · 🌙' : ''}</small>${x ? `<small>×${x.n} · best ${x.best} cm</small>` : ''}</div>`; }).join('')}</div>
    <p class="note">Fish at the end of the dock at the Pond. 🌙 fish only bite in the evening and at night.${RW() ? ` Each catch pays ${MAT().icon} ${MAT().name} by rarity, up to ${RW().cap.fish} fish a day.` : ''}</p></div>`;
}
function newsHTML() {
  const list = S.list(town), inTown = Object.keys(town.jobs).filter(u => BYUID[u]).length, bank = S.ofType(town, 'bank')[0], st = bank ? S.storage(V, ctx, town, bank) : null;
  const heads = ['Local duck seen judging fishermen', 'Fountain wishes up 300%, say experts', 'Campfire marshmallow shortage: not true', 'Ball found in pond, again', 'Pets agree: naps are good'];
  return head('📺 Valley News', 'Live from the Town Hall') + `<div class="sbody"><div class="stats">
    <div><b>${inTown}</b><span>pets in town</span></div><div><b>${list.length}</b><span>buildings</span></div>
    <div><b>${S.hallLvl(town)}</b><span>Town Hall level</span></div><div><b>🪙 ${fmt(st?.st || 0)}</b><span>in the Coin Bank</span></div></div>
    <p class="story">📰 ${esc(heads[Math.floor(Date.now() / 6e4) % heads.length])}</p></div>`;
}

// ---------- going inside ----------
// Rooms are built far away from the island (the fog hides each from the other). The front wall is cut away so the
// camera can look in; walk back onto the doormat to go outside.
const IX = 0, IZ = 900;
let inside = null;
function floorTex(c1, c2) { return canvasTex(128, 128, (x) => { x.fillStyle = c1; x.fillRect(0, 0, 128, 128); x.fillStyle = c2; for (let i = 0; i < 8; i++) x.fillRect(0, i * 16, 128, 1.5); for (let i = 0; i < 8; i++) x.fillRect(((i * 53) % 128), i * 16, 1.5, 16); }, [4, 4]); }
function residentsOf(b) {
  const all = Object.keys(town.jobs).filter(u => BYUID[u] && homeHouse(u)?.id === b.id).sort((a, c) => hash(a + todayKey()) - hash(c + todayKey()));
  const notOut = all.filter(u => !pets.has(u));
  return isNight() ? all : (notOut.length ? notOut : all).slice(0, 2);   // in the day a couple stay home
}
function buildRoom(b) {
  const lvl = Math.max(1, b.lvl), beds = V.buildings.house.beds?.[lvl - 1] || 4;
  const [w, d] = b.type === 'museum' ? museumSize() : { hall: [14, 10], bank: [11, 9], workshop: [12, 9], house: [8 + Math.ceil(beds / 2) * 1.2, 8], cafe: [11, 9], arcade: [12, 10], library: [12, 9], casino: CASINO_ROOM }[b.type] || [12, 9];
  const g = new THREE.Group(), boxes = [], spots = [], stations = [], X = IX, Z = IZ, roomPets = [];
  const at = (m, x, y, z) => { m.position.set(X + x, y, Z + z); g.add(m); return m; };
  const furn = (bw, bh, bd, color, x, z, y0 = 0, solid = true) => { const m = at(box(bw, bh, bd, M(color)), x, y0 + bh / 2, z); if (solid) boxes.push({ x: X + x, z: Z + z, hx: bw / 2, hz: bd / 2 }); return m; };
  const wallC = { hall: 0xf3e6c8, bank: 0xdfeee6, workshop: 0xd9b48a, house: 0xfbe7d0, museum: 0xeee6d6, cafe: 0xf3d9b1, arcade: 0x2a1a44, casino: 0x6a1236, library: 0x8a5a3a, candy: 0xffd6e6, farm: 0xe8c89a, toys: 0xcfe0ff, gym: 0xc8ccd4, temple: 0xf5f1e6, festival: 0xfff0d8, quarry: 0xb8aa98 }[b.type] ?? 0xe8dcc0;
  const floorC = { hall: ['#b07a4a', '#94643a'], bank: ['#cfc8b8', '#b8b0a0'], workshop: ['#9a7a5a', '#7a5a3c'], house: ['#c8945a', '#a87a48'], museum: ['#e8e2d4', '#d0c8b4'], cafe: ['#b07a4a', '#8a5a3a'], arcade: ['#1a1030', '#2a1a50'], casino: ['#5a0f2c', '#48102e'], library: ['#7a4a2a', '#5a3a1c'], temple: ['#f0ead8', '#d8d0bc'], gym: ['#5a6270', '#4a5260'] }[b.type] || ['#9a7a5a', '#7a5a3c'];
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: floorTex(...floorC), roughness: .9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; at(fl, 0, 0, 0);
  at(box(w + 0.4, 3.2, 0.2, M(wallC)), 0, 1.6, -d / 2 - 0.1); at(box(0.2, 3.2, d + 0.2, M(wallC)), -w / 2 - 0.1, 1.6, 0); at(box(0.2, 3.2, d + 0.2, M(wallC)), w / 2 + 0.1, 1.6, 0);
  at(box(w + 0.4, 0.2, 0.24, M(0x7a5230)), 0, 0.1, -d / 2 + 0.02);
  for (const s of [-1, 1]) at(box((w - 2.4) / 2, 0.6, 0.2, M(wallC)), s * (w / 4 + 0.6), 0.3, d / 2 + 0.1);
  at(flat(new THREE.PlaneGeometry(1.8, 0.9), M(0x8a3b2b), 0, 0, 0), 0, 0.012, d / 2 - 0.45);
  const wins = [];
  for (const s of [-1, 1]) { const wn = at(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x9fd8ff, emissiveIntensity: 0.6 })), s * w / 4, 1.9, -d / 2 + 0.01); wins.push(wn); at(box(1.7, 0.1, 0.12, M(0xffffff)), s * w / 4, 1.32, -d / 2 + 0.06); stations.push({ x: X + s * w / 4, z: Z - d / 2 + 0.9, face: Math.PI, anim: 'look', emos: ['☀️', '🌙', '👀', '🐦'], dur: [3, 6] }); }
  const lamp = new THREE.PointLight(0xffe2b0, 26, w * 1.6, 1.3); at(lamp, 0, 3.4, 0);
  const lamp2 = new THREE.PointLight(0xffe2b0, 10, w, 1.5); at(lamp2, 0, 2.2, d / 2 - 1);
  const room = { b, g, w, d, group: g, nav: { bbox: [X - w / 2, Z - d / 2, X + w / 2, Z + d / 2 - 0.05], boxes, circles: [], bridges: [], R: 0, grid: null }, spots, stations, pets: roomPets, wins, entry: [X, Z + d / 2 - 1.4], door: [X, Z + d / 2 - 0.4], matZ: Z + d / 2 - 0.75, t0: lastT, anims: [] };
  const plant = (x, z) => { at(cyl(0.25, 0.2, 0.5, M(0xc0583c), 0, 10), x, 0.25, z); const lf = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), M(0x3f8f3a)); at(lf, x, 0.85, z); boxes.push({ x: X + x, z: Z + z, hx: 0.3, hz: 0.3 }); };
  plant(-w / 2 + 0.5, -d / 2 + 0.5); plant(w / 2 - 0.5, -d / 2 + 0.5);
  const bedCols = [0x5cc8ff, 0xff7aa8, 0x5fe39a, 0xffd75e, 0xb57bff, 0xff9a5a, 0x7ad9ff, 0xffffff];
  if (b.type === 'house') {
    const per = Math.max(1, Math.floor((w - 2) / 1.55)), bedPts = [];
    for (let i = 0; i < beds; i++) {
      const row = i < per ? 0 : 1, k = row ? i - per : i, bx = -w / 2 + 1.4 + k * 1.55, bz = row ? -d / 2 + 4.6 : -d / 2 + 1.15;
      furn(1.25, 0.4, 2.0, 0x8a5a2b, bx, bz); at(box(1.1, 0.16, 1.85, M(0xffffff)), bx, 0.48, bz); at(box(1.14, 0.1, 1.2, M(bedCols[i % 8])), bx, 0.6, bz + 0.3); at(box(0.8, 0.14, 0.4, M(0xfff6e8)), bx, 0.62, bz - 0.65);
      bedPts.push({ x: X + bx, z: Z + bz + 0.2, y: 0.58, face: 0 });
    }
    at(flat(new THREE.CircleGeometry(1.6, 28), M(0xff9aa8), 0, 0, 0), 1.2, 0.013, 1.4);
    furn(1.4, 0.1, 1.0, 0xb07a4a, w / 2 - 1.8, 1.4, 0.7); for (const [dx, dz] of [[-0.6, -0.4], [0.6, -0.4], [-0.6, 0.4], [0.6, 0.4]]) at(box(0.08, 0.7, 0.08, M(0x7a5230)), w / 2 - 1.8 + dx, 0.35, 1.4 + dz);
    boxes.push({ x: X + w / 2 - 1.8, z: Z + 1.4, hx: 0.7, hz: 0.5 });
    for (const s of [-1, 1]) { at(box(0.5, 0.45, 0.5, M(0xd9534f)), w / 2 - 1.8 + s * 1.05, 0.22, 1.4); stations.push({ x: X + w / 2 - 1.8 + s * 1.05, z: Z + 1.4, y: 0.32, face: -s * Math.PI / 2, anim: 'sit', emos: ['🍵', '🍪', '😋', '💬'], dur: [5, 10], at: [X + w / 2 - 1.8 + s * 1.05, Z + 1.4] }); }
    const shelf = furn(0.5, 2.2, 1.6, 0x7a5230, w / 2 - 0.35, -1.0); for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) at(box(0.3, 0.38, 0.2, M(bedCols[(r * 5 + i) % 8])), w / 2 - 0.42, 0.25 + r * 0.5 + 0.2, -1.6 + i * 0.27);
    spots.push({ id: 'read', label: '📖 Read a book', x: X + w / 2 - 1.1, z: Z - 1.0, r: 1.3, run: () => toast('📖 ' + pickOne(['Workshops make more Bricks with ★ artist pets in them.', 'Collect the Coin Bank twice a day and you never lose a coin.', 'Paw Coins only go into the Coin Bank. Everything else is built with Bricks.', 'Rare fish bite after dark.', 'Upgrading the Town Hall grows the town and adds builders.', 'Pet Houses decide how many pets can live in town.']), 4500) });
    furn(1.6, 0.5, 0.5, 0x444455, -w / 2 + 0.4, 2.2); const tv = at(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x88aaff, emissiveIntensity: 0.5 })), -w / 2 + 0.36, 1.05, 2.2); tv.rotation.y = Math.PI / 2; room.anims.push(t => { tv.material.emissiveIntensity = 0.4 + Math.abs(Math.sin(t * 3.1)) * 0.3 + Math.sin(t * 17) * 0.1; tv.material.emissive.setHSL((t * 0.05) % 1, 0.5, 0.6); });
    spots.push({ id: 'tv', label: '📺 Watch the news', x: X - w / 2 + 1.6, z: Z + 2.2, r: 1.4, run: () => openSheet({ news: true }) });
    stations.push({ x: X - w / 2 + 2.4, z: Z + 2.2, face: -Math.PI / 2, anim: 'look', emos: ['📺', '😂', '😮', '🍿'], dur: [6, 12] });
    spots.push({ id: 'nap', label: '😴 Take a nap', x: bedPts[0].x, z: bedPts[0].z + 1.2, r: 1.3, run: () => { const f = $('fade'); f.hidden = false; f.classList.add('on'); setTimeout(() => { f.classList.remove('on'); setTimeout(() => { f.hidden = true; }, 600); toast('😴 You feel rested.'); }, 1500); } });
    // residents: asleep in their beds at night, a few hanging around in the day
    residentsOf(b).slice(0, beds).forEach((u, i) => {
      const p = makePet(u, BYUID[u].pet), bed = bedPts[i % bedPts.length]; p.nav = room.nav; p.mode = 'room'; g.add(p.obj); roomPets.push(p);
      if (isNight()) { p.obj.position.set(bed.x, 0, bed.z); p.planner = () => [{ do: 30, anim: 'sleep', y: bed.y, face: bed.face, at: [bed.x, bed.z], until: () => true }]; }
      else { const [x, z] = freeNear(X + rnd(-2, 2), Z + rnd(-1, 2), 0, room.nav); p.obj.position.set(x, 0, z); p.planner = roomPlanner(room, bedPts); }
    });
  }
  if (b.type === 'hall') {
    at(flat(new THREE.PlaneGeometry(2, d - 1.2), M(0xb02a2a), 0, 0, 0), 0, 0.013, 0.6);
    furn(3.2, 0.95, 1.1, 0x6b4226, 0, -d / 2 + 1.7); at(box(3.3, 0.08, 1.2, M(0x8a5a2b)), 0, 0.99, -d / 2 + 1.7);
    const bell = at(new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8, 0, 6.3, 0, 1.6), M(0xffd75e, { metalness: .7, roughness: .3 })), 0.9, 1.03, -d / 2 + 1.6);
    at(box(0.9, 1.6, 0.2, M(0x7a1f2b)), 0, 0.8, -d / 2 + 0.6); at(box(0.9, 0.5, 0.7, M(0x7a1f2b)), 0, 0.25, -d / 2 + 0.95);
    spots.push({ id: 'desk', label: '🏛️ Town Hall desk', x: X, z: Z - d / 2 + 2.8, r: 1.6, run: () => openSheet({ bid: b.id }) });
    stations.push({ x: X + 0.6, z: Z - d / 2 + 2.7, face: Math.PI, anim: 'work', emos: ['📋', '🛎️', '✍️'], dur: [3, 6] });
    // portraits of your best pets
    const top = MYPETS.slice().sort((a, c) => BP.petRate(c.pet) - BP.petRate(a.pet)).slice(0, 6);
    const spotsAt = [[-w / 2 + 1.7, -d / 2 + 0.02, 0], [-w / 2 + 3.7, -d / 2 + 0.02, 0], [w / 2 - 1.7, -d / 2 + 0.02, 0], [w / 2 - 3.7, -d / 2 + 0.02, 0], [-w / 2 + 0.02, -0.5, Math.PI / 2], [w / 2 - 0.02, -0.5, -Math.PI / 2]];
    top.forEach((x, i) => {
      const [px, pz, ry] = spotsAt[i], fr = new THREE.Group();
      fr.add(box(1.35, 1.35, 0.08, M(0xe8b04a, { metalness: .5, roughness: .4 }), 0, 0, 0));
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 })); pic.position.z = 0.05; fr.add(pic);
      texLoader.load(thumb(x.pet.id), tx => { tx.colorSpace = THREE.SRGBColorSpace; pic.material.map = tx; pic.material.color.set(0xffffff); pic.material.needsUpdate = true; });
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), M(0x2a2350)); bg.position.z = 0.045; fr.add(bg);
      fr.rotation.y = ry; at(fr, px, 1.9, pz);
      const fx = X + px + Math.sin(ry) * 1.3, fz = Z + pz + Math.cos(ry) * 1.3;
      spots.push({ id: 'pic' + i, label: `🖼️ ${petName(x.pet)}`, x: fx, z: fz, r: 1.0, run: () => openSheet({ pet: x.uid }) });
      stations.push({ x: fx, z: fz, face: ry + Math.PI, anim: 'look', emos: ['😍', '🖼️', '✨'], dur: [3, 5] });
    });
    // a model of your valley on the map table
    furn(3.4, 0.85, 2.4, 0x7a5230, 0, 0.9); at(box(3.2, 0.04, 2.2, M(0x6fbf4f)), 0, 0.87, 0.9);
    const sc = 2.1 / (W() * CELL);
    for (const x of S.list(town)) { const [bx, bz] = bCenter(x), n = V.buildings[x.type].size * CELL * sc * 0.75, h = x.type === 'hall' ? 0.3 : 0.18; at(box(n, h, n, M(ROOF[hash(x.id) % ROOF.length])), bx * sc, 0.89 + h / 2, 0.9 + bz * sc); }
    spots.push({ id: 'map', label: '🗺️ Look at the map', x: X, z: Z + 2.6, r: 1.4, run: () => { tour(9); todo('look'); } });
    for (const [sx, sz] of [[-2.2, 0.9], [2.2, 0.9], [0, 2.6]]) stations.push({ x: X + sx, z: Z + sz, face: [X, Z + 0.9], anim: 'look', emos: ['🗺️', '🤔', '👀'], dur: [3, 6] });
    furn(0.5, 0.1, 2.6, 0x7a5230, w / 2 - 0.4, 2.0, 1.2); for (let i = 0; i < lvl; i++) { const cup = new THREE.Group(); cup.add(cyl(0.12, 0.06, 0.22, M(0xffd75e, { metalness: .7, roughness: .3 }), 0.11, 10), cyl(0.08, 0.1, 0.06, M(0x8a5a2b), 0.0, 8)); at(cup, w / 2 - 0.4, 1.31, 1.0 + i * 0.5); }
    for (const s of [-1, 1]) for (const z of [-d / 2 + 3.2, d / 2 - 2]) { at(cyl(0.3, 0.34, 3.2, M(0xf5f1e6), 0, 14), s * (w / 2 - 1.2), 1.6, z); boxes.push({ x: X + s * (w / 2 - 1.2), z: Z + z, hx: 0.34, hz: 0.34 }); }
    for (const s of [-1, 1]) { const bn = at(new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshStandardMaterial({ color: s < 0 ? 0x3f7fd9 : 0xd9534f, side: THREE.DoubleSide })), s * (w / 2 - 0.02), 2, 2.6); bn.rotation.y = Math.PI / 2; }
    const visitors = Object.keys(town.jobs).filter(u => BYUID[u] && town.jobs[u] === 'roam' && !pets.has(u)).slice(0, 3);
    for (const u of visitors) { const p = makePet(u, BYUID[u].pet); p.nav = room.nav; p.mode = 'room'; p.planner = roomPlanner(room); const [x, z] = freeNear(X + rnd(-3, 3), Z + rnd(0, 3), 0, room.nav); p.obj.position.set(x, 0, z); g.add(p.obj); roomPets.push(p); }
    room.anims.push(t => { bell.rotation.z = Math.sin(t * 2) * 0.05; });
  }
  if (S.resOf(b)) {
    const st = S.storage(V, ctx, town, b), fill = Math.min(1, st.st / pileOf(st)) || 0, coin = b.type === 'bank';
    const res = coin ? '🪙' : MAT().icon;
    const collectSpot = (x, z) => spots.push({ id: 'collect', label: () => { const s2 = S.storage(V, ctx, town, town.b[b.id] || b); return s2.st >= 1 ? `${res} Collect ${fmt(s2.st)}` : coin ? '🧮 The teller' : '🧱 The brick stack'; }, x: X + x, z: Z + z, r: 1.5, run: async () => { const bb = town.b[b.id], s2 = S.storage(V, ctx, town, bb); if (s2.st < 1) return openSheet({ bid: b.id }); const pre = coin ? town.coinsIn : town.mats; if (await save({ a: 'collect', id: b.id })) { toast(`+${fmt((coin ? town.coinsIn : town.mats) - pre)} ${res}`); burst(X + x, 1.2, Z + z, coin ? [0xffd75e, 0xffe9a0] : [0xc0583c, 0xffd75e], 40, 3); room.refill?.(); } } });
    const piles = new THREE.Group(); g.add(piles);
    const refill = () => {
      piles.clear(); const s2 = S.storage(V, ctx, town, town.b[b.id] || b), f = Math.min(1, s2.st / pileOf(s2)) || 0, n = Math.round(f * 9);
      for (let i = 0; i < n; i++) {
        const px = (coin ? w / 2 - 1.2 : -w / 2 + 1.3) - (i % 3) * 0.75 * (coin ? 1 : -1), pz = d / 2 - 1.6 - Math.floor(i / 3) * 0.8;
        if (coin) { const h = 2 + (i * 7) % 5; for (let k = 0; k < h; k++) { const c = cyl(0.26, 0.26, 0.07, M(0xffd75e, { metalness: .6, roughness: .35 }), 0, 14); c.position.set(X + px + Math.sin(k * 2.1) * 0.03, 0.04 + k * 0.075, Z + pz); piles.add(c); } }
        else { for (let k = 0; k < 2 + (i % 3); k++) { const br = box(0.5, 0.22, 0.28, M(k % 2 ? 0xc0583c : 0xb04a30)); br.position.set(X + px, 0.11 + k * 0.23, Z + pz + (k % 2) * 0.05); br.rotation.y = k * 0.3; piles.add(br); } }
      }
    };
    room.refill = refill; refill();
    if (coin) {
      const vault = at(cyl(1.3, 1.3, 0.3, M(0x9aa0a8, { metalness: .8, roughness: .3 }), 0, 28), 0, 1.5, -d / 2 + 0.2); vault.rotation.x = Math.PI / 2;
      const wheel = at(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 20), M(0xffd75e, { metalness: .7, roughness: .3 })), 0, 1.5, -d / 2 + 0.4);
      for (let i = 0; i < 4; i++) { const sp = box(0.06, 0.9, 0.06, M(0xffd75e, { metalness: .7 })); sp.rotation.z = i * Math.PI / 4; wheel.add(sp); }
      room.anims.push(t => { wheel.rotation.z = t * 0.4; });
      boxes.push({ x: X, z: Z - d / 2 + 0.3, hx: 1.3, hz: 0.3 });
      spots.push({ id: 'vault', label: '🔒 The vault', x: X, z: Z - d / 2 + 1.4, r: 1.3, run: () => toast(pickOne(['🔒 Locked tight. Your coins are safe.', '🔒 You hear faint jingling inside.', '🔒 The combination is… no, nice try.'])) });
      furn(3.6, 1.05, 0.7, 0x6b4226, -w / 2 + 2.4, -0.6); at(box(3.7, 0.08, 0.8, M(0x8a5a2b)), -w / 2 + 2.4, 1.09, -0.6);
      for (let i = 0; i < 3; i++) { const s = at(box(0.7, 0.8, 0.6, M(0x556070, { metalness: .5 })), -w / 2 + 0.6, 0.4, -d / 2 + 1 + i * 0.9); boxes.push({ x: X - w / 2 + 0.6, z: Z - d / 2 + 1 + i * 0.9, hx: 0.35, hz: 0.3 }); }
      collectSpot(-w / 2 + 2.4, 0.4);
      stations.push({ x: X - w / 2 + 2.4, z: Z + 0.3, face: Math.PI, anim: 'work', emos: ['🧮', '🪙', '📋'], dur: [3, 6] }, { x: X - w / 2 + 1.5, z: Z + 0.3, face: Math.PI, anim: 'work', emos: ['🧮', '💰'], dur: [3, 6] });
      for (let i = 0; i < 3; i++) stations.push({ x: X + w / 2 - 1.2 - i * 0.75, z: Z + d / 2 - 2.5, face: 0, anim: 'work', emos: ['🪙', '💰', '✨'], dur: [2, 5] });
      stations.push({ carry: [[X - w / 2 + 2.4, Z + 0.3], [X + w / 2 - 2, Z + d / 2 - 2.6], 'bag'] });
    } else {
      const kiln = furn(2, 2, 1.4, 0xb04a30, -w / 2 + 1.6, -d / 2 + 1.0); at(box(0.6, 1.6, 0.6, M(0x8a3a28)), -w / 2 + 1.6, 2.8, -d / 2 + 0.8);
      const glow = at(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff6a00, emissiveIntensity: 1.5 })), -w / 2 + 1.6, 0.6, -d / 2 + 1.71);
      const kl = new THREE.PointLight(0xff7a2a, 5, 6, 1.5); at(kl, -w / 2 + 1.6, 0.8, -d / 2 + 2.2);
      room.anims.push(t => { const k = 1.2 + Math.sin(t * 7) * 0.3 + Math.sin(t * 19) * 0.15; glow.material.emissiveIntensity = k; kl.intensity = 4 * k; });
      const benches = Math.max(2, Math.min(4, Math.ceil(lvl / 2) + 1));
      for (let i = 0; i < benches; i++) {
        const bz = -d / 2 + 1.4 + i * 1.8; furn(1.0, 0.9, 1.5, 0x8a5a2b, w / 2 - 0.8, bz); at(box(0.3, 0.12, 0.12, M(0x777788)), w / 2 - 0.9, 0.96, bz - 0.3); at(box(0.4, 0.2, 0.25, M(0xc0583c)), w / 2 - 0.7, 1.0, bz + 0.3);
        stations.push({ x: X + w / 2 - 1.75, z: Z + bz, face: Math.PI / 2, anim: 'work', emos: ['🔨', '💪', '🧱'], dur: [3, 6] });
        if (i === 0) spots.push({ id: 'help', label: '🔨 Help out', x: X + w / 2 - 1.8, z: Z + bz, r: 1.3, run: () => { avatar.act = { type: 'hammer', t: 2.2, cancel: true }; setProp(avatar.p, 'hammer'); turnTo(avatar.p, Math.PI / 2, 1); emote(avatar.p, '🔨'); } });
      }
      if (b.type === 'workshop') { const anvil = new THREE.Group(); anvil.add(box(0.5, 0.5, 0.4, M(0x555566), 0, 0.25, 0), box(0.9, 0.22, 0.4, M(0x666677, { metalness: .6 }), 0, 0.6, 0)); at(anvil, 0.3, 0, -0.6); boxes.push({ x: X + 0.3, z: Z - 0.6, hx: 0.45, hz: 0.22 });
        stations.push({ x: X + 0.3, z: Z + 0.05, face: Math.PI, anim: 'work', emos: ['🔨', '✨', '💥'], dur: [3, 6] }); }
      else stations.push({ x: X, z: Z + 0.9, face: Math.PI, anim: 'work', emos: [V.buildings[b.type].icon, '💪', '✨'], dur: [3, 6] });
      stations.push({ x: X - w / 2 + 1.6, z: Z - d / 2 + 2.3, face: Math.PI, anim: 'work', emos: ['🔥', '🧱', '🥵'], dur: [3, 6] });
      collectSpot(-w / 2 + 2.2, d / 2 - 2.2);
      stations.push({ carry: [[X - w / 2 + 1.6, Z - d / 2 + 2.3], [X - w / 2 + 2.2, Z + d / 2 - 2.6], 'brick'] });
    }
    const workers = S.jobsIn(town, b.id).filter(u => BYUID[u]).slice(0, 6);
    for (const u of workers) { const p = makePet(u, BYUID[u].pet); p.nav = room.nav; p.mode = 'room'; p.planner = roomPlanner(room); const st2 = pickOne(stations.filter(s => !s.carry)); const [x, z] = freeNear(st2.x, st2.z, 0, room.nav); p.obj.position.set(x, 0, z); g.add(p.obj); roomPets.push(p); }
  }
  CITY_ROOM[b.type]?.({ b, g, at, furn, boxes, spots, stations, roomPets, room, w, d, X, Z, lvl });
  room.tick = (t, dt) => { for (const f of room.anims) f(t, dt); };
  return room;
}
function roomPlanner(room, beds) {
  return p => {
    const st = pickOne(room.stations), q = [];
    if (beds && Math.random() < 0.15) { const bd = pickOne(beds); q.push({ go: [bd.x, bd.z + 1.0] }, { do: rnd(6, 12), anim: 'sleep', y: bd.y, face: bd.face, at: [bd.x, bd.z] }); return q; }
    if (st.carry) { const [[ax, az], [bx, bz], kind] = st.carry; q.push({ go: [ax, az] }, { do: 1.2, anim: 'work', emos: [kind === 'bag' ? '🪙' : '🧱'] }, { fn: p => setProp(p, kind) }, { go: [bx, bz] }, { do: 1.0, anim: 'work', prop: true }); return q; }
    q.push({ go: [st.x, st.z] }, { do: rnd(...(st.dur || [3, 6])), anim: st.anim, face: st.face, emos: st.emos, y: st.y, at: st.at });
    return q;
  };
}
function enterBuilding(b) {
  if (inside || !avatar) return;
  if (b.lvl < 1) { toast('🏗️ Still being built. Come back when it’s done!'); return; }
  endAvatarAct();
  const room = buildRoom(b); inside = room; scene.add(room.group);
  room.back = doorOf(b); room.av = avatar.uid;
  avatar.obj.position.set(room.entry[0], 0, room.entry[1]); avatar.obj.rotation.y = Math.PI; avatar.p.nav = room.nav; walkTo = null; camYaw = 0; camDist = Math.min(camDist, 10);
  applyFog();
  toast(`🚪 ${bname(b)}`); todo('inside'); nearSig = '';
}
function leaveBuilding() {
  if (!inside) return;
  const room = inside; inside = null;
  for (const p of room.pets) clearEmote(p);
  scene.remove(room.group);
  if (avatar) { const [dx, dz] = room.back; avatar.p.nav = OUT; const [x, z] = freeNear(dx, dz + 0.4); avatar.obj.position.set(x, 0, z); avatar.obj.rotation.y = 0; }
  applyFog(); walkTo = null; nearSig = '';
}

// ---------- what's nearby: up to two buttons (E and F) ----------
let NEAR = [], nearSig = '';
function nearActions() {
  const o = avatar.obj.position, acts = [];
  if (avatar.act) { if (avatar.act.cancel !== false && avatar.act.type !== 'hammer') acts.push({ key: 'up', label: '⬆️ Get up', run: endAvatarAct }); return acts; }
  const list = inside ? inside.spots : SPOTS.concat(CSPOTS);
  let best = null, bd = 1e9;
  for (const s of list) { const d = Math.hypot(o.x - s.x, o.z - s.z); if (d < s.r && d < bd) { bd = d; best = s; } }
  if (best) acts.push({ key: best.id, label: typeof best.label === 'function' ? best.label() : best.label, run: best.run });
  if (inside) { if (Math.hypot(o.x - inside.door[0], o.z - inside.door[1]) < 1.8) acts.push({ key: 'out', label: '🚪 Go outside', run: leaveBuilding }); }
  else {
    let bb = null, bdd = 1e9;
    for (const b of S.list(town)) { if (isDeco(b.type) && best) continue; const [bx, bz] = bCenter(b), n = V.buildings[b.type].size * CELL / 2, d = Math.max(Math.abs(o.x - bx), Math.abs(o.z - bz)) - n; if (d < (isDeco(b.type) ? 0.6 : 1.4) && d < bdd) { bdd = d; bb = b; } }
    if (bb) {
      const [dx, dz] = doorOf(bb), atDoor = ROOMS.has(bb.type) && Math.hypot(o.x - dx, o.z - dz) < 1.7 && bb.lvl >= 1;
      const open = { key: 'open' + bb.id, label: `${bicon(bb.type)} Open ${bname(bb)}`, run: () => openSheet({ bid: bb.id }) };
      if (atDoor) acts.unshift({ key: 'in' + bb.id, label: '🚪 Go inside', run: () => enterBuilding(bb) });
      acts.push(open);
    }
  }
  return acts.slice(0, 2);
}
function updateNear() {
  const acts = mode === 'walk' && avatar && !camTour && !FISHING && $('sheet').hidden ? nearActions() : [];
  const sig = acts.map(a => a.key + a.label).join('|');
  NEAR = acts; if (sig === nearSig) return; nearSig = sig;
  const el = $('near'); el.hidden = !acts.length;
  el.innerHTML = acts.map((a, i) => `<button class="nb${i ? ' alt' : ''}" data-i="${i}">${esc(a.label)}${TOUCH ? '' : ` <kbd>${i ? 'F' : 'E'}</kbd>`}</button>`).join('');
}

// ---------- the city: spots, rides and things to do at the city buildings ----------
let CSPOTS = [], CSEATS = [], RIDES = [], NIGHT_SHOW = false, citySig = '';
const FUN_UP = {
  museum: { 2: 'a grander hall, a bigger dome', 3: 'the grandest museum in the land' }, garden: { 2: 'another flower bed', 3: 'four flower beds' },
  cafe: { 2: 'a bigger café', 3: 'the cosiest café in town' }, carousel: { 2: 'brighter lights', 3: 'the full fairground look' }, arcade: { 2: 'more neon', 3: 'a giant marquee' }, casino: { 2: 'fountains and golden chips', 3: 'searchlights over the city' },
  library: { 2: 'more shelves', 3: 'a grand reading room' }, wheel: { 2: 'a bigger wheel', 3: 'the biggest wheel: see the whole city' },
  theater: { 2: 'a taller stage', 3: 'a grand stage' }, pool: { 2: 'a fancier pool', 3: 'an olympic pool' },
};
const innerScale = b => isDeco(b.type) ? 1 : 0.86 + Math.max(1, b.lvl) * 0.03;
function loc(b, x, z) { const k = innerScale(b); return bAt(b, x * k, z * k); }
function citySync() {
  const sig = S.list(town).map(b => [b.id, b.type, b.x, b.y, b.o || 0, b.lvl].join()).join(';');
  if (sig === citySig) return; citySig = sig;
  for (const s2 of CSEATS) s2.busy = 0;
  CSPOTS = []; CSEATS = []; RIDES = [];
  for (const b of S.list(town)) {
    if (b.lvl < 1) continue;
    const o = bObjs.get(b.id), u = o?.obj.userData.inner.userData || {}, n = V.buildings[b.type].size * CELL, [bx, bz] = bCenter(b), fr = (x, d) => bAt(b, x, n / 2 + 0.2 + d), [frx, frz] = fr(0, 0);
    const seat = (x, z, face, y, place, label = '🪑 Sit down') => { const st = { x, z, face: face + ROT(b), y, place }; CSEATS.push(st); CSPOTS.push({ id: 'sit' + b.id + CSEATS.length, label, x, z, r: 1.0, run: () => avatarSit(st) }); };
    if (b.type === 'bench') { const [x, z] = loc(b, 0, 0.05); seat(x, z, 0, 0.32, 'town'); }
    if (b.type === 'cafe') for (const [tx, tz] of u.tables || []) for (const c of [-1, 1]) { const [x, z] = loc(b, tx + c * 0.55, tz); seat(x, z, c < 0 ? Math.PI / 2 : -Math.PI / 2, 0.3, 'cafe', '☕ Sit at a table'); }
    if (b.type === 'theater') { for (const st of u.seats2 || []) { const [x, z] = loc(b, st.x, st.z); seat(x, z, Math.PI, 0.3, 'theater', '🎭 Watch the show'); } const [sx, sz] = loc(b, 0, u.stage.z + 0.9), [ox, oz] = turn(b, 0, 1.2); CSPOTS.push({ id: 'stage' + b.id, label: '🎤 Get up on stage', x: sx + ox, z: sz + oz, r: 1.6, run: () => avatarStage(b) }); RIDES.push({ b, kind: 'stage' }); }
    if (b.type === 'carousel' || b.type === 'wheel') { for (const st of u.seats || []) st.rot = ROT(b); RIDES.push({ b, kind: b.type, seats: u.seats }); CSPOTS.push({ id: 'ride' + b.id, label: b.type === 'wheel' ? '🎡 Ride the Ferris Wheel' : '🎠 Ride the carousel', x: frx, z: frz, r: 1.8, run: () => avatarRide(b) }); }
    if (b.type === 'pool') { RIDES.push({ b, kind: 'pool' }); const [wx, wz] = fr(0, -0.6); CSPOTS.push({ id: 'swim' + b.id, label: '🏊 Go for a swim', x: wx, z: wz, r: 1.8, run: () => avatarSwim(b, false) }); const [dx, dz] = loc(b, u.board[0] - 1.0, u.board[1]), [ox, oz] = turn(b, -0.4, 0); CSPOTS.push({ id: 'dive' + b.id, label: '🤿 Dive in', x: dx + ox, z: dz + oz, r: 1.2, run: () => avatarSwim(b, true) }); }
    if (b.type === 'garden') { RIDES.push({ b, kind: 'garden', beds: (u.beds || []).map(([x, z]) => loc(b, x, z)) }); const [gx, gz] = bAt(b, 0, n * 0.3); CSPOTS.push({ id: 'water' + b.id, label: '💧 Water the flowers', x: gx, z: gz, r: 1.6, run: () => avatarWater(b) }); }
    if (b.type === 'fountain') CSPOTS.push({ id: 'wish' + b.id, label: '🪙 Make a wish', x: bx, z: bz, r: 1.8, run: () => wish(bx, bz) });
    if (b.type === 'statue') CSPOTS.push({ id: 'statue' + b.id, label: '🗿 Admire the statue', x: bAt(b, 0, 1)[0], z: bAt(b, 0, 1)[1], r: 1.6, run: () => { emote(avatar.p, pickOne(['😍', '✨', '🏆'])); avatar.p.hop = 1; toast(pickOne(['What a handsome statue.', 'Pure gold. Probably.', 'A hero of the valley!'])); } });
    if (b.type === 'balloons') CSPOTS.push({ id: 'bal' + b.id, label: '🎈 Get a balloon', x: bAt(b, 0, 1)[0], z: bAt(b, 0, 1)[1], r: 1.6, run: () => { setProp(avatar.p, 'balloon'); avatar.p.balloon = true; emote(avatar.p, '🎈'); toast('🎈 Up, up and away… well, not quite.'); } });
  }
}
// moving about: fast travel with a quick fade
function travelTo(x, z, after) {
  const f = $('fade'); f.hidden = false; f.classList.add('on');
  setTimeout(() => {
    if (inside) leaveBuilding(); if (FISHING) endFishing(); endAvatarAct(); endTour();
    if (avatar) { avatar.p.nav = OUT; const [ax, az] = freeNear(x, z); avatar.obj.position.set(ax, 0, az); walkTo = null; }
    f.classList.remove('on'); setTimeout(() => { f.hidden = true; }, 450);
    after?.();
  }, 350);
}
function mapHTML() {
  const P = Object.values(PLACES), here = avatar?.obj.position, groups = {};
  for (const b of S.list(town)) { const d = V.buildings[b.type]; if (d.deco) continue; (groups[d.group || (b.type === 'hall' || b.type === 'bank' ? 'main' : 'jobs')] ||= []).push(b); }
  const card = (icon, name, x, z, sub = '') => `<button data-act="go" data-at="${x.toFixed(1)},${z.toFixed(1)}"><i>${icon}</i>${esc(name)}<small>${sub || (here ? `${Math.round(Math.hypot(here.x - x, here.z - z))} m away` : '')}</small></button>`;
  const bcard = b => { const [dx, dz] = doorOf(b); return card(bicon(b.type), bname(b), dx, dz + 0.8, b.lvl >= 1 ? `Level ${b.lvl}` : '🏗️ being built'); };
  const sec = (title, list) => list.length ? `<h3>${title}</h3><div class="cards">${list.join('')}</div>` : '';
  return head('🗺️ City map', 'Tap somewhere to go there') + `<div class="sbody">
    ${sec('Places', P.map(pl => card(pl.icon, pl.name, pl.x, pl.z + pl.r * 0.5)))}
    ${sec('Main', (groups.main || []).map(bcard))}${sec('Fun', (groups.fun || []).map(bcard))}${sec('Jobs', (groups.jobs || []).map(bcard))}${sec('Homes', (groups.homes || []).map(bcard))}
    <p class="note">The city is ${S.area(V, S.hallLvl(town))[2] - S.area(V, S.hallLvl(town))[0]}×${S.area(V, S.hallLvl(town))[2] - S.area(V, S.hallLvl(town))[0]} plots now and grows to ${V.world}×${V.world} at Town Hall ${V.buildings.hall.max}.</p></div>`;
}

// ---------- the Collection Museum ----------
const KIND_ORDER = ['sin', 'olympian', 'kaiju', 'titan', 'gem', 'jaeger', 'prism', 'alchemy', 'event', 'patient', 'toy', 'plush', 'candy', 'fruit', 'artist', 'brawler'];
const KIND_NAME = { sin: 'Seven Deadly Sins', titan: 'Space Titans', gem: 'Gem Fossils', jaeger: 'Disaster Jaegers', toy: 'Living Toys', patient: 'Patients', alchemy: 'Alchemist Creations', prism: 'Prismatic Beasts', olympian: 'Olympians', kaiju: 'Kaiju', event: 'Event pets', plush: 'Plushies', candy: 'Candy pets', fruit: 'Fruit pets', artist: 'Artists', brawler: 'Brawlers' };
function ownedSpecies() { const m = new Map(); for (const x of MYPETS) { const c = m.get(x.pet.id); if (!c || BP.petRate(x.pet) > BP.petRate(c.pet)) m.set(x.pet.id, x); } return m; }
function museumHTML() {
  const own = ownedSpecies(), all = Object.values(BYID), M2 = V.museum, built = S.ofType(town, 'museum').some(b => b.lvl >= 1);
  const wings = KIND_ORDER.map(k => { const list = all.filter(p => p.kind === k); return { k, n: list.filter(p => own.has(p.id)).length, of: list.length }; });
  let h = `<div class="stats"><div><b>${own.size}/${all.length}</b><span>different pets</span></div><div><b>${Math.round(own.size / Math.max(1, all.length) * 100)}%</b><span>of the collection</span></div></div>
    <div class="kbar"><i style="width:${own.size / Math.max(1, all.length) * 100}%"></i></div>
    <div class="wings">${wings.map(x => `<div>${KIND_ICON[x.k] || ''} ${KIND_NAME[x.k]}<b>${x.n}/${x.of}</b></div>`).join('')}</div>`;
  if (M2) h += `<h3>Milestones</h3><div class="miles">${M2.need.map((need, r) => { const got = town.museum.includes(r), ok = own.size >= need; return `<div class="mile${got ? ' on' : ''}"><span>${got ? '✅' : ok ? '🎁' : '🔒'}</span><b>${need} different pets</b><span>${MAT().icon} ${fmt(M2.mats[r])}</span>${!got && ok && built ? `<button class="btn gold" data-act="mile" data-r="${r}">Collect</button>` : ''}</div>`; }).join('')}</div>
    ${built ? '' : '<p class="note">Build the Collection Museum (🎡 Fun, Town Hall 2) to collect milestone rewards.</p>'}`;
  return h;
}

// ---------- rides and things to do (you) ----------
function freeSeat(r) { const f = (r.seats || []).filter(st => !st.user); return f.length ? pickOne(f) : null; }
function avatarRide(b) {
  const r = RIDES.find(x => x.b.id === b.id), st = r && freeSeat(r); if (!st) { toast('Every seat is taken. Wait for the next go!'); return; }
  st.user = 'me'; avatar.act = { type: 'ride', seat: st, b, cancel: true }; walkTo = null; todo('ride'); emote(avatar.p, b.type === 'wheel' ? '🎡' : '🎠');
  toast(b.type === 'wheel' ? '🎡 Up you go! Move to hop off.' : '🎠 Round and round! Move to hop off.', 3000);
}
function avatarStage(b) {
  const u = bObjs.get(b.id)?.obj.userData.inner.userData, [x, z] = loc(b, rnd(-0.8, 0.8), u.stage.z + 0.2);
  avatar.obj.position.set(x, 0, z); avatar.act = { type: 'stage', t: 8, cancel: true, b }; walkTo = null; todo('show');
  for (const sp of u.spots || []) sp.intensity = 40;
  toast('🎤 You’re on! Everyone’s watching.', 2500);
  for (const p of pets.values()) if (p.mode !== 'avatar' && Math.hypot(p.obj.position.x - x, p.obj.position.z - z) < 14) { emote(p, pickOne(['👏', '😍', '🎉', '📸'])); p.hop = 1; }
}
function avatarSwim(b, dive) {
  const u = bObjs.get(b.id)?.obj.userData.inner.userData, wt = u.water, k = innerScale(b), [cx2, cz2] = loc(b, wt.x, wt.z);
  avatar.act = { type: 'swim', t: 0, cancel: true, b, cx: cx2, cz: cz2, hw: wt.w / 2 * k - 0.4, hd: wt.d / 2 * k - 0.3, dive, lane: rnd(-0.6, 0.6) };
  if (dive) { const [bx2, bz2] = loc(b, u.board[0] + 0.3, u.board[1]); avatar.act.from = [bx2, bz2]; }
  walkTo = null; todo('swim');
}
function avatarWater(b) { avatar.act = { type: 'water', t: 3, cancel: true, b }; setProp(avatar.p, 'can'); walkTo = null; todo('garden'); emote(avatar.p, '💧'); }
function cityActTick(a, dt, t) {   // returns true if it handled the act
  const p = avatar.p, o = p.obj.position;
  if (a.type === 'ride') { a.seat.obj.getWorldPosition(tmpV); o.set(tmpV.x, 0, tmpV.z); p.body.position.y = tmpV.y; p.obj.rotation.y = a.seat.face() + (a.seat.rot || 0); p.body.scale.set(1, 0.94, 1); if (!p.emo && Math.random() < dt * 0.2) emote(p, pickOne(['😆', '🎵', '✨', '🙌'])); return true; }
  if (a.type === 'stage') { a.t -= dt; p.obj.rotation.y += dt * 2.5; if (p.hop <= 0) p.hop = 1; walkAnim(p, false, t, dt); if (Math.random() < dt * 1.2) burst(o.x + rnd(-1, 1), 2.5, o.z + rnd(-1, 1), undefined, 20, 2, 1.0, 1); if (a.t <= 0) { endAvatarAct(); toast(pickOne(['🎤 Standing ovation!', '🌹 They threw flowers!', '🎉 Encore! Encore!'])); fireworks(o.x, o.z); } return true; }
  if (a.type === 'swim') {
    a.t += dt;
    if (a.dive && a.t < 1.1) { const f = a.t / 1.1, [fx, fz] = a.from; o.set(fx + (a.cx - fx) * f * 0.6, 0, fz + (a.cz - fz) * f * 0.6); p.body.position.y = 0.6 + Math.sin(f * Math.PI) * 1.6 - f * 0.9; p.body.rotation.x = f * 2.5; if (a.t + dt >= 1.1) burst(o.x, 0.2, o.z, [0xbfeaff, 0xffffff, 0x5cc8ff], 50, 3, 1.2, 2); return true; }
    p.body.rotation.x = 0.9; const lap = Math.sin(a.t * 0.45), [dx, dz] = turn(a.b, lap * a.hw, a.lane * a.hd), nx = a.cx + dx, nz = a.cz + dz;
    turnTo(p, (Math.cos(a.t * 0.45) > 0 ? Math.PI / 2 : -Math.PI / 2) + ROT(a.b), dt); o.set(nx, 0, nz); p.body.position.y = -0.18 + Math.sin(a.t * 6) * 0.05;
    if (Math.random() < dt * 2) burst(o.x, 0.15, o.z, [0xbfeaff, 0xffffff], 6, 1, 0.5, 1);
    return true;
  }
  if (a.type === 'water') { a.t -= dt; walkAnim(p, false, t, dt); if (Math.random() < dt * 6) burst(o.x + Math.sin(p.obj.rotation.y) * 0.7, 0.6, o.z + Math.cos(p.obj.rotation.y) * 0.7, [0x7ad9ff, 0xbfeaff], 5, 1, 0.6, 0.5); if (a.t <= 0) { endAvatarAct(); toast(pickOne(['🌷 The flowers perk right up.', '🌼 Blooming lovely.', '💧 Nice and fresh.'])); } return true; }
  return false;
}
function cityActEnd(a) {
  const p = avatar.p;
  if (a.type === 'ride') { a.seat.user = null; const n = V.buildings[a.b.type].size * CELL, [x, z] = freeNear(...bAt(a.b, 0, n / 2 + 0.6)); avatar.obj.position.set(x, 0, z); p.body.position.y = 0; p.body.scale.set(1, 1, 1); }
  if (a.type === 'stage') { const u = bObjs.get(a.b.id)?.obj.userData.inner.userData; for (const sp of u?.spots || []) sp.intensity = NIGHT_SHOW ? 25 : 0; const [ox, oz] = turn(a.b, 0, 2.5), [x, z] = freeNear(avatar.obj.position.x + ox, avatar.obj.position.z + oz); avatar.obj.position.set(x, 0, z); }
  if (a.type === 'swim') { p.body.rotation.x = 0; p.body.position.y = 0; const n = V.buildings[a.b.type].size * CELL, [x, z] = freeNear(...bAt(a.b, 0, n / 2 + 0.4)); avatar.obj.position.set(x, 0, z); }
  if (a.type === 'water') setProp(p, avatar.p.balloon ? 'balloon' : null);
}

// ---------- the Arcade: Treat Catch ----------
let GAME = null;
function startGame() {
  const el = $('game'); el.hidden = false;
  el.innerHTML = `<div class="gbox"><h3>🕹️ Treat Catch</h3><div class="gtop"><span>⭐ <b id="g-sc">0</b></span><span>❤️ <b id="g-lv">3</b></span><span>⏱ <b id="g-t">40</b></span></div><canvas id="g-cv" width="300" height="400"></canvas>
    <p class="note" id="g-msg">Catch treats 🍪, golden bones are worth 5. Dodge the 💣! ${TOUCH ? 'Drag' : 'Move the mouse or use ← →'} to move.${RW()?.game ? ` Score 30+ for ${MAT().icon} ${RW().game} (up to ${RW().cap.game} a day).` : ''}</p><div class="btnrow" style="justify-content:center"><button class="btn" id="g-x">Leave</button></div></div>`;
  const cv = $('g-cv'), x = cv.getContext('2d');
  GAME = { x: 150, items: [], score: 0, lives: 3, t: 40, spawn: 0, over: false };
  const setX = e => { const r = cv.getBoundingClientRect(); GAME.x = Math.max(25, Math.min(275, (e.clientX - r.left) / r.width * 300)); };
  cv.addEventListener('pointermove', setX); cv.addEventListener('pointerdown', setX);
  $('g-x').onclick = endGame;
  let last = performance.now();
  const loop = now => {
    if (!GAME || GAME.over) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const G = GAME;
    if (keys.has('arrowleft') || keys.has('a')) G.x = Math.max(25, G.x - 320 * dt); if (keys.has('arrowright') || keys.has('d')) G.x = Math.min(275, G.x + 320 * dt);
    G.t -= dt; G.spawn -= dt;
    if (G.spawn <= 0) { const r = Math.random(); G.items.push({ x: 20 + Math.random() * 260, y: -20, v: 120 + (40 - G.t) * 4 + Math.random() * 60, e: r < 0.12 ? '💣' : r < 0.2 ? '🦴' : pickOne(['🍪', '🍩', '🍬', '🍓']) }); G.spawn = Math.max(0.28, 0.7 - (40 - G.t) * 0.01); }
    x.fillStyle = '#0c0820'; x.fillRect(0, 0, 300, 400);
    for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + (i % 3) * 0.1})`; x.fillRect((i * 97) % 300, (i * 53 + now / 40 * (1 + i % 3)) % 400, 2, 2); }
    x.font = '28px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = G.items.length - 1; i >= 0; i--) {
      const it = G.items[i]; it.y += it.v * dt; x.fillText(it.e, it.x, it.y);
      if (it.y > 350 && it.y < 385 && Math.abs(it.x - G.x) < 34) { G.items.splice(i, 1); if (it.e === '💣') { G.lives--; flash('#ff3b3b'); } else { G.score += it.e === '🦴' ? 5 : 1; flash(it.e === '🦴' ? '#ffd75e' : '#5fe39a'); } continue; }
      if (it.y > 420) G.items.splice(i, 1);
    }
    x.font = '44px system-ui'; x.fillText('🧺', G.x, 368);
    if (G.fl > 0) { G.fl -= dt; x.fillStyle = G.flc; x.globalAlpha = G.fl * 1.5; x.fillRect(0, 0, 300, 400); x.globalAlpha = 1; }
    $('g-sc').textContent = G.score; $('g-lv').textContent = G.lives; $('g-t').textContent = Math.max(0, Math.ceil(G.t));
    if (G.t <= 0 || G.lives <= 0) { gameOver(); return; }
    requestAnimationFrame(loop);
  };
  const flash = c => { GAME.fl = 0.25; GAME.flc = c; };
  requestAnimationFrame(loop);
}
async function gameOver() {
  const G = GAME; G.over = true; todo('arcade');
  const best = Math.max(LSV.get('arcade_' + KEY, 0), G.score); LSV.set('arcade_' + KEY, best);
  let msg = `Score <b>${G.score}</b> · best ${best}.`;
  if (G.score >= 30 && RW()?.game) { const w = await claim({ k: 'game' }); msg += w ? ` 🎉 ${rewardTxt(w)}` : VISIT ? ' (Arcade rewards only count in your own valley)' : ' (today’s Arcade rewards are used up)'; }
  else if (RW()?.game) msg += ` Score 30 or more for ${MAT().icon} ${RW().game}.`;
  $('g-msg').innerHTML = msg;
  $('g-x').parentElement.innerHTML = '<button class="btn gold" id="g-again">Play again</button><button class="btn" id="g-x">Leave</button>';
  $('g-again').onclick = startGame; $('g-x').onclick = endGame;
}
function endGame() { if (GAME) GAME.over = true; GAME = null; $('game').hidden = true; $('game').innerHTML = ''; }

// ---------- inside the city buildings ----------
function roomVisitors(room, n, planner, used = new Set(pets.keys())) {
  const list = MYPETS.filter(x => !used.has(x.uid)).sort((a, b) => hash(a.uid + room.b.id + todayKey()) - hash(b.uid + room.b.id + todayKey())).slice(0, n);
  for (const x of list) { const p = makePet(x.uid, x.pet); p.nav = room.nav; p.mode = 'room'; p.planner = planner || roomPlanner(room); const [px, pz] = freeNear(IX + rnd(-2, 2), IZ + rnd(-1, 2), 0, room.nav); p.obj.position.set(px, 0, pz); room.g.add(p.obj); room.pets.push(p); }
}
const LORE = ['Long ago the valley was just one Town Hall and a very confused duck.', 'Kaiju pets once helped build the quarry. The rocks are still a bit scared.', 'Olympians say the Temple glows brighter when they work there.', 'Every Ferris Wheel ride is exactly as long as one good daydream.', 'Legend says a Valley Whale once swam in the pond. Nobody believes the fisherman.', 'City Charm is real: happy towns build faster.', 'The Paw Café’s secret recipe is “more sugar”.', 'Brawlers train at the Gym. Artists make Bricks at the Workshop. Everyone naps.', 'Collect the Coin Bank twice a day and you never lose a coin.', 'Museum milestones pay Bricks for every new kind of pet you find.', 'Plush pets stitch toys twice as fast at the Toy Factory.', 'Decorations count for charm up to a point. Fun buildings count more.'];
const CITY_ROOM = {
  cafe({ at, furn, boxes, spots, stations, room, w, d, X, Z }) {
    furn(w - 3, 1.0, 0.8, 0x6b4226, 0, -d / 2 + 1.6); at(box(w - 2.9, 0.08, 0.9, M(0xe8d8c0)), 0, 1.04, -d / 2 + 1.6);
    const mach = at(box(0.8, 0.7, 0.5, M(0x9aa4b0, { metalness: .7, roughness: .3 })), -1.2, 1.43, -d / 2 + 1.5); const steamL = [];
    for (let i = 0; i < 3; i++) { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M(0xffffff, { transparent: true, opacity: .5 })); at(sm, -1.2, 2, Z - Z - d / 2 + 1.5); steamL.push(sm); }
    room.anims.push(t => steamL.forEach((sm, i) => { const k = (t * 0.6 + i / 3) % 1; sm.position.y = 1.85 + k * 0.8; sm.material.opacity = 0.5 * (1 - k); }));
    for (let i = 0; i < 4; i++) at(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M([0xffb3d1, 0xc08a5a, 0xfff1a0, 0xd9534f][i])), 0.8 + i * 0.4, 1.17, -d / 2 + 1.6);
    const menu = at(textPlane('☕ Latte 🍰 Cake 🧋 Boba', 3.2, 0.6, '#2a1a10', '#ffe9c0'), 0, 2.4, -d / 2 + 0.02);
    spots.push({ id: 'order', label: '☕ Order a drink', x: X, z: Z - d / 2 + 2.6, r: 1.6, run: () => { setProp(avatar.p, 'cup'); emote(avatar.p, pickOne(['☕', '🧋', '🍰'])); toast(pickOne(['☕ One extra-foamy latte, coming up!', '🧋 Boba! The pearls are paw-shaped.', '🍰 A slice of cake. On the house.'])); todo('cafe'); } });
    stations.push({ x: X - 1.2, z: Z - d / 2 + 0.6, face: 0, anim: 'work', emos: ['☕', '🧁', '🎵'], dur: [4, 8] });
    for (const [tx, tz] of [[-w / 2 + 2, 0.8], [w / 2 - 2, 0.8], [-w / 2 + 2, d / 2 - 2.3], [w / 2 - 2, d / 2 - 2.3]]) {
      furn(0.9, 0.75, 0.9, 0xffffff, tx, tz); at(cyl(0.12, 0.08, 0.14, M(0xffffff), 0, 8), tx, 0.82, tz);
      for (const c of [-1, 1]) { at(box(0.45, 0.45, 0.45, M(0xd9534f)), tx + c * 0.8, 0.22, tz); const seat = { x: X + tx + c * 0.8, z: Z + tz, face: -c * Math.PI / 2, y: 0.32 }; spots.push({ id: 'cs' + tx + tz + c, label: '🪑 Sit down', x: seat.x, z: seat.z, r: 0.7, run: () => avatarSit(seat) }); stations.push({ ...seat, anim: 'sit', emos: ['☕', '🍰', '😋', '💬'], dur: [6, 12], at: [seat.x, seat.z] }); }
    }
    roomVisitors(room, 4);
  },
  arcade({ at, furn, boxes, spots, stations, room, w, d, X, Z }) {
    const screens = [];
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
      const x = side * (w / 2 - 0.6), z = -d / 2 + 1.3 + i * 1.5; if (z > d / 2 - 2) continue;
      furn(0.8, 1.7, 0.8, [0xff3bd1, 0x3bd9ff, 0xffd75e, 0x5fe39a, 0xb57bff][i], x, z);
      const sc = at(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x3bd9ff, emissiveIntensity: 1 })), x - side * 0.41, 1.25, z); sc.rotation.y = -side * Math.PI / 2; screens.push(sc);
      stations.push({ x: X + x - side * 1.0, z: Z + z, face: side * Math.PI / 2, anim: 'look', emos: ['🕹️', '😤', '🎉', '👾'], dur: [5, 10] });
      spots.push({ id: 'cab' + i + side, label: '🕹️ Play Treat Catch', x: X + x - side * 1.0, z: Z + z, r: 0.9, run: startGame });
    }
    room.anims.push(t => screens.forEach((sc, i) => sc.material.emissive.setHSL((t * 0.3 + i * 0.13) % 1, 0.9, 0.5)));
    const claw = furn(1.4, 2.2, 1.4, 0xff5d8f, 0, -d / 2 + 1.4); const glass = at(box(1.2, 1.0, 1.2, M(0xaee4ff, { transparent: true, opacity: .35 })), 0, 1.6, -d / 2 + 1.4);
    for (let i = 0; i < 6; i++) at(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M([0xffd75e, 0x5fe39a, 0xff7aa8][i % 3])), -0.35 + (i % 3) * 0.35, 1.25, -d / 2 + 1.2 + (i >> 1) * 0.15);
    spots.push({ id: 'claw', label: '🧸 Try the claw machine', x: X, z: Z - d / 2 + 2.6, r: 1.4, run: () => { emote(avatar.p, '🤞'); setTimeout(() => { const win = Math.random() < 0.3; emote(avatar.p, win ? '🧸' : '😩'); toast(win ? '🧸 You won a tiny plush! It looks just like you.' : 'So close! The claw just tickled it.'); }, 1400); } });
    const pl = new THREE.PointLight(0xff3bd1, 8, 14, 1.5); at(pl, -w / 4, 2.6, 0); const pl2 = new THREE.PointLight(0x3bd9ff, 8, 14, 1.5); at(pl2, w / 4, 2.6, 0);
    room.anims.push(t => { pl.intensity = 6 + Math.sin(t * 3) * 3; pl2.intensity = 6 + Math.cos(t * 2.3) * 3; });
    roomVisitors(room, 4);
  },
  library({ at, furn, boxes, spots, stations, room, w, d, X, Z }) {
    const cols = [0xd9534f, 0x3f7fd9, 0xffd75e, 0x2eaa6a, 0xb57bff, 0xff9a5a];
    const shelf = (x, z, len, rot) => { const g2 = new THREE.Group(); g2.add(box(len, 2.6, 0.5, M(0x5a3a1c), 0, 1.3, 0)); for (let r = 0; r < 5; r++) for (let i = 0; i < Math.floor(len / 0.2); i++) { const bh = 0.32 + ((i * 7 + r) % 4) * 0.03; g2.add(box(0.16, bh, 0.36, M(cols[(i + r * 3) % 6]), -len / 2 + 0.12 + i * 0.2, 0.15 + r * 0.5 + bh / 2, 0.08)); } g2.rotation.y = rot; g2.position.set(X + x, 0, Z + z); room.g.add(g2); boxes.push(rot ? { x: X + x, z: Z + z, hx: 0.3, hz: len / 2 } : { x: X + x, z: Z + z, hx: len / 2, hz: 0.3 }); };
    shelf(-w / 4, -d / 2 + 0.35, w / 2 - 1.5, 0); shelf(w / 4, -d / 2 + 0.35, w / 2 - 1.5, 0); shelf(-w / 2 + 0.35, 0, d - 3, Math.PI / 2); shelf(w / 2 - 0.35, 0, d - 3, -Math.PI / 2);
    for (const tx of [-2, 2]) { furn(2.2, 0.78, 1.1, 0x8a5a2b, tx, 0.4); const lamp = at(cyl(0.05, 0.15, 0.4, M(0x2eaa6a), 0, 10), tx, 0.98, 0.4); const lp = new THREE.PointLight(0xffe2b0, 4, 5, 1.5); at(lp, tx, 1.4, 0.4);
      for (const c of [-1, 1]) { const seat = { x: X + tx, z: Z + 0.4 + c * 0.95, face: c < 0 ? 0 : Math.PI, y: 0.3 }; at(box(0.5, 0.45, 0.45, M(0x7a1f2b)), tx, 0.22, 0.4 + c * 0.95); stations.push({ ...seat, anim: 'sit', emos: ['📖', '🤓', '💭', '😴'], dur: [8, 15], at: [seat.x, seat.z] }); } }
    spots.push({ id: 'read', label: '📖 Read a book', x: X - w / 4, z: Z - d / 2 + 1.4, r: 1.6, run: () => { setProp(avatar.p, 'book'); toast('📖 ' + pickOne(LORE), 5000); todo('library'); setTimeout(() => avatar && avatar.p.prop && setProp(avatar.p, null), 5000); } });
    spots.push({ id: 'read2', label: '📖 Read a book', x: X + w / 4, z: Z - d / 2 + 1.4, r: 1.6, run: () => { setProp(avatar.p, 'book'); toast('📖 ' + pickOne(LORE), 5000); todo('library'); setTimeout(() => avatar && avatar.p.prop && setProp(avatar.p, null), 5000); } });
    for (const sx of [-w / 4, w / 4]) stations.push({ x: X + sx, z: Z - d / 2 + 1.3, face: Math.PI, anim: 'look', emos: ['📚', '🤔', '👀'], dur: [4, 8] });
    roomVisitors(room, 3);
  },
  candy({ at, room, d }) { const vat = at(cyl(0.9, 0.8, 1.0, M(0xffb3d1), 0, 20), 0, 0.5, -0.4); at(cyl(0.8, 0.8, 0.04, M(0xff5d8f, { roughness: .2 }), 0, 20), 0, 1.0, -0.4); const paddle = at(box(0.08, 1.4, 0.08, M(0xffffff)), 0.3, 1.3, -0.4); room.nav.boxes.push({ x: IX, z: IZ - 0.4, hx: 0.9, hz: 0.9 }); room.anims.push(t => { paddle.position.x = IX + Math.cos(t * 1.5) * 0.4; paddle.position.z = IZ - 0.4 + Math.sin(t * 1.5) * 0.4; }); },
  farm({ at, room }) { for (let i = 0; i < 6; i++) { const x = -1.5 + (i % 3) * 1.0, z = -0.6 + Math.floor(i / 3) * 0.9; at(box(0.7, 0.45, 0.6, M(0xb07a4a)), x, 0.22, z); for (let k = 0; k < 3; k++) at(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), M([0xff3b3b, 0xffd75e, 0x5fe39a][(i + k) % 3])), x - 0.2 + k * 0.2, 0.5, z); } at(box(1.2, 0.8, 0.9, M(0xe8c060)), 1.6, 0.4, -0.2); room.nav.boxes.push({ x: IX - 0.5, z: IZ - 0.15, hx: 1.5, hz: 0.75 }, { x: IX + 1.6, z: IZ - 0.2, hx: 0.6, hz: 0.45 }); },
  toys({ at, room }) { at(box(4, 0.7, 0.8, M(0x444455)), 0, 0.35, -0.3); const balls = []; for (let i = 0; i < 6; i++) balls.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), M([0xff9ad1, 0xaee4ff, 0xfff1a0, 0xc9a0ff, 0xb8f0c0, 0xffc08a][i])), 0, 0.88, -0.3)); room.nav.boxes.push({ x: IX, z: IZ - 0.3, hx: 2, hz: 0.4 }); room.anims.push(t => balls.forEach((b2, i) => { b2.position.x = IX - 1.9 + ((t * 0.5 + i / 6) % 1) * 3.8; b2.rotation.z = -t * 3; })); },
  gym({ at, room }) { for (let i = 0; i < 3; i++) { const x = -1.6 + i * 1.6; at(box(0.9, 0.12, 1.6, M(0x2a2a33)), x, 0.06, -0.3); const bar = at(cyl(0.04, 0.04, 1.2, M(0x9aa4b0, { metalness: .7 }), 0, 8), x, 0.9, -0.3); bar.rotation.z = Math.PI / 2; for (const s2 of [-1, 1]) { const w2 = at(cyl(0.22, 0.22, 0.1, M(0x222228), 0, 14), x + s2 * 0.55, 0.9, -0.3); w2.rotation.z = Math.PI / 2; } } room.nav.boxes.push({ x: IX, z: IZ - 0.3, hx: 2.2, hz: 0.8 }); },
  temple({ at, room }) { at(box(1.6, 0.8, 1.0, M(0xf5f1e6)), 0, 0.4, -0.5); const orb = at(new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), M(0xffd75e, { metalness: .8, roughness: .2, emissive: 0x664400 })), 0, 1.3, -0.5); const gl = new THREE.PointLight(0xffd75e, 6, 6, 1.5); at(gl, 0, 1.6, -0.5); room.nav.boxes.push({ x: IX, z: IZ - 0.5, hx: 0.8, hz: 0.5 }); room.anims.push(t => { orb.rotation.y = t; orb.position.y = 1.3 + Math.sin(t * 2) * 0.1; }); },
  festival({ at, room }) { at(box(3, 0.4, 1.6, M(0x8a2a3a)), 0, 0.2, -0.6); const lights = []; for (let i = 0; i < 12; i++) lights.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M(0xffffff, { emissive: 0xffffff })), -2.2 + i * 0.4, 2.6 + Math.sin(i) * 0.1, -1.4)); room.nav.boxes.push({ x: IX, z: IZ - 0.6, hx: 1.5, hz: 0.8 }); room.anims.push(t => lights.forEach((l, i) => l.material.emissive.setHSL((t * 0.3 + i / 12) % 1, 1, 0.55))); },
  quarry({ at, room }) { for (let i = 0; i < 5; i++) at(new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + (i % 3) * 0.15), M([0x8a7a6a, 0x9a8a78, 0x6f6458][i % 3])), -1 + i * 0.5, 0.3, -0.5 + (i % 2) * 0.4); room.nav.boxes.push({ x: IX, z: IZ - 0.3, hx: 1.6, hz: 0.7 }); },
  museum(o) { museumRoom(o); },
  casino(o) {
    const dealers = casinoRoom(o, { THREE, box, cyl, M, flat, textPlane, canvasTex, BIGW, play: playCasino, records: () => openSheet({ html: rollersHTML }) }), { room, X, Z } = o;
    // your pets deal the cards; a few more play the machines
    const used = new Set([...pets.keys(), friendHere() ? FR.s.uid : '']), staff = MYPETS.filter(x => !used.has(x.uid) && !['kaiju'].includes(x.pet.kind)).sort((a, b) => hash(a.uid + 'deal' + todayKey()) - hash(b.uid + 'deal' + todayKey())).slice(0, dealers.length);
    staff.forEach((x, i) => { const q = dealers[i], p = makePet(x.uid, x.pet); p.nav = room.nav; p.mode = 'room'; p.obj.position.set(X + q.x, 0, Z + q.z); p.body.position.y = .5; p.planner = () => [{ do: rnd(5, 10), anim: 'sit', y: .5, face: 0, emos: q.emos, at: [X + q.x, Z + q.z] }]; room.g.add(p.obj); room.pets.push(p); used.add(x.uid); });
    roomVisitors(room, TOUCH ? 3 : 6, null, used);
  },
};
// ---------- the Casino: opening a table, and the High Rollers board ----------
const betLimit = lvl => { const a = V.buildings.casino.bets; return a[Math.max(0, Math.min(a.length, lvl) - 1)]; };
function playCasino(id, watch = false) {   // watch: look on at the other player's game
  if (!BP.valleyFounded(BP.ME)) return toast('Found your own Pet Valley first: that’s where your Casino coins are kept.', 4000);
  const mine = BP.myPets(watch ? BP.PARTNER : BP.ME).sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet)), seen = new Set(), best = mine.filter(x => !seen.has(x.pet.id) && seen.add(x.pet.id)).map(x => ({ id: x.pet.id, name: petName(x.pet) }));
  const ids = [...new Set(BP.teamPets())].filter(k => BYID[k]), all = ids.length >= 6 ? ids : Object.keys(BYID), rest = Object.keys(BYID).filter(k => !seen.has(k)).map(k => ({ id: k, name: BYID[k].name }));
  keys.clear(); joyVec = null; walkTo = null; $('near').hidden = true; nearSig = ''; tableNow = id;
  const add = (g, d) => { BP.casino.add(g, d); if (d.w >= 100) { const w = `${++sayN}:${g}:${d.w}`; setTimeout(() => { myWin = w; }, 4000); } };   // a big win is news for whoever is here (after the reels stop)
  openCasino(id, { watch, mate: tableMate(), allPets: () => Object.values(BYID).map(p => ({ id: p.id, name: p.name })), coins: () => BP.coins(), add, flush: BP.casino.flush, key: BP.syncKey(BP.ME), max: betLimit(inside?.b.lvl || 1), me: { id: ME_AV?.pet.id || avatar && BYUID[avatar.uid]?.pet.id || best[0]?.id }, racers: all.map(k => ({ id: k, name: BYID[k].name })), slotPets: best.concat(rest).slice(0, 3),
    onClose: left => { if (left > 0) toast(`Your last round paid 🪙 ${fmt(left)}`, 3500); if (avatar) emote(avatar.p, pickOne(['🎰', '😎', '🐾'])); refreshTown(); tick(); } });
}
function rollersHTML() {
  const G = Object.fromEntries(GAME_LIST().map(g => [g.id, g])), sgn = n => `<b style="color:var(--${n < 0 ? 'loss' : 'win'})">${n < 0 ? '−' : '+'}🪙 ${fmt(Math.abs(n))}</b>`;
  let h = head('🏆 High Rollers', 'Everything played in the Casinos so far') + '<div class="sbody">';
  // day by day, both players side by side
  const P = BP.CFG.players, by = P.map(p => BP.casino.days(p.tag)), today = BP.casino.today(), net = d => d?.n ? sgn(d.out - d.in) : '<span class="nil">–</span>';
  const days = [...new Set([today, ...by.flatMap(Object.keys)])].filter(k => k <= today).sort().reverse().slice(0, 7);
  const dname = k => { if (k === today) return 'Today'; const [y, m, d] = k.split('-').map(Number), t = new Date(y, m - 1, d); return t.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  h += `<h3 style="margin:4px 0 6px">Day by day</h3><table class="castab casdays"><tr><th></th>${P.map(p => `<th>${esc(p.name)}</th>`).join('')}</tr>${days.map(k => `<tr${k === today ? ' class="now"' : ''}><td>${dname(k)}</td>${by.map(d => `<td>${net(d[k])}</td>`).join('')}</tr>`).join('')}</table><h3 style="margin:18px 0 0">All time</h3>`;
  for (const p of BP.CFG.players) {
    const st = Object.entries(BP.casino.stats(p.tag)).filter(([, g]) => g.n > 0), sum = k => st.reduce((n, [, g]) => n + g[k], 0), top = st.slice().sort((a, b) => b[1].w - a[1].w)[0], fav = st.slice().sort((a, b) => b[1].n - a[1].n)[0];
    h += `<h3 style="margin:14px 0 6px">${esc(p.name)}</h3>`;
    if (!st.length) { h += '<p class="note">Hasn’t played yet.</p>'; continue; }
    h += `<div class="stats"><div><b>${fmt(sum('n'))}</b><span>rounds played</span></div><div>${sgn(sum('out') - sum('in'))}<span>won or lost overall</span></div><div><b>🪙 ${fmt(top[1].w)}</b><span>biggest win${top[1].w ? `, ${esc(G[top[0]]?.name || top[0])}` : ''}</span></div><div><b>${G[fav[0]]?.icon || ''} ${esc(G[fav[0]]?.name || fav[0])}</b><span>favourite game</span></div></div>`;
    h += `<table class="castab">${st.sort((a, b) => b[1].n - a[1].n).map(([k, g]) => `<tr><td>${G[k]?.icon || ''} ${esc(G[k]?.name || k)}</td><td>${fmt(g.n)}</td><td>${sgn(g.out - g.in)}</td></tr>`).join('')}</table>`;
  }
  return h + '</div>';
}
function museumLayout() {
  const all = Object.values(BYID), secs = KIND_ORDER.map(k => ({ k, list: all.filter(p => p.kind === k).sort((a, b) => (a.name < b.name ? -1 : 1)) })).filter(x => x.list.length);
  return { secs, C: 14, sx: 1.7, rg: 2.0, hg: 2.6 };
}
function museumSize() { const L2 = museumLayout(); let d = 6; for (const s2 of L2.secs) d += L2.hg + Math.ceil(s2.list.length / L2.C) * L2.rg; return [L2.C * L2.sx + 4.4, d + 1]; }
function museumRoom({ g, at, boxes, spots, stations, room, w, d, X, Z }) {
  const L2 = museumLayout(), own = ownedSpecies(), peds = [];
  const pedGeo = new THREE.CylinderGeometry(0.5, 0.58, 0.8, 16), total = L2.secs.reduce((n, s2) => n + s2.list.length, 0);
  const pedMesh = new THREE.InstancedMesh(pedGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }), total); pedMesh.receiveShadow = true;
  const mtx = new THREE.Matrix4(), col = new THREE.Color(), kc = { sin: 0xffb0c8, titan: 0xc8d0ff, gem: 0xb8f0ea, jaeger: 0xffd0b0, toy: 0xc8d4ff, patient: 0xc8fff0, alchemy: 0xf0d0a8, prism: 0xf4dcff, olympian: 0xffe9a0, kaiju: 0xb8d8a8, event: 0xffc8c8, plush: 0xe8d0ff, candy: 0xffd0e6, fruit: 0xffe0b8, artist: 0xd0e8ff, brawler: 0xe8e2d4 };
  let z = d / 2 - 5, k = 0;
  for (const sec of L2.secs) {
    const n2 = sec.list.filter(p => own.has(p.id)).length;
    const sign = textPlane(`${KIND_ICON[sec.k] || ''} ${KIND_NAME[sec.k]} · ${n2}/${sec.list.length}`, 5, 0.75, '#3a2a5a', '#ffe9a0'); at(sign, 0, 2.7, z - 0.2);
    at(flat(new THREE.PlaneGeometry(w - 1, 0.25), M(kc[sec.k] || 0xffffff), 0, 0, 0), 0, 0.014, z - 0.4);
    z -= L2.hg;
    sec.list.forEach((p, i) => {
      const c2 = i % L2.C, r = Math.floor(i / L2.C), side = c2 < L2.C / 2 ? -1 : 1, ci = side < 0 ? L2.C / 2 - 1 - c2 : c2 - L2.C / 2;
      const x = side * (1.8 + 0.85 + ci * L2.sx), pz = z - r * L2.rg;
      mtx.makeTranslation(X + x, 0.4, Z + pz); pedMesh.setMatrixAt(k, mtx); pedMesh.setColorAt(k, col.setHex(own.has(p.id) ? kc[sec.k] || 0xffffff : 0x8a8a9a)); k++;
      boxes.push({ x: X + x, z: Z + pz, hx: 0.5, hz: 0.5 });
      const mine = own.get(p.id), plane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ color: mine ? 0xffffff : 0x14101e, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: .8 }));
      plane.position.set(X + x, 1.4, Z + pz); plane.visible = false; g.add(plane);
      const ped = { x: X + x, z: Z + pz, p, mine, plane, tex: false, model: null };
      peds.push(ped);
      spots.push({ id: 'ped' + p.id, label: mine ? `🔍 ${p.name}` : '❓ Not found yet', x: X + x, z: Z + pz + 0.95, r: 0.75, run: () => mine ? openSheet({ pet: mine.uid }) : toast(`❓ A ${KIND_NAME[sec.k].replace(/s$/, '').toLowerCase()} you haven't found yet. Keep hatching!`) });
      if (mine && Math.random() < 0.08) stations.push({ x: X + x, z: Z + pz + 1.0, face: Math.PI, anim: 'look', emos: ['😍', '🖼️', '✨', '🤩'], dur: [3, 6] });
    });
    z -= Math.ceil(sec.list.length / L2.C) * L2.rg;
  }
  pedMesh.instanceMatrix.needsUpdate = true; if (pedMesh.instanceColor) pedMesh.instanceColor.needsUpdate = true; g.add(pedMesh);
  // the entrance desk: milestones
  const desk = new THREE.Group(); desk.add(box(2.6, 0.95, 0.8, M(0x6b4226), 0, 0.47, 0), box(2.7, 0.08, 0.9, M(0x8a5a2b), 0, 0.98, 0)); desk.position.set(X + w / 2 - 3, 0, Z + d / 2 - 2.6); g.add(desk); boxes.push({ x: X + w / 2 - 3, z: Z + d / 2 - 2.6, hx: 1.3, hz: 0.4 });
  spots.push({ id: 'miles', label: `🖼️ Collection milestones (${own.size}/${total})`, x: X + w / 2 - 3, z: Z + d / 2 - 1.7, r: 1.4, run: () => openSheet({ museum: true }) });
  stations.push({ x: X + w / 2 - 3, z: Z + d / 2 - 3.3, face: 0, anim: 'work', emos: ['🖼️', '📋', '👋'], dur: [4, 8] });
  for (let i = 0; i < 4; i++) { const lp = new THREE.PointLight(0xfff2d8, 14, 22, 1.4); at(lp, 0, 3.0, d / 2 - 6 - i * (d - 8) / 3); }
  todo('museum');
  // load the art as you walk past (and show the 3D model up close)
  let acc = 0;
  room.anims.push((t, dt) => {
    acc += dt || 0.016; if (acc < 0.25 || !avatar) return; acc = 0;
    const o = avatar.obj.position; let loads = 0;
    const byD = peds.map(pd => [Math.abs(pd.z - o.z) + Math.abs(pd.x - o.x) * 0.5, pd]).sort((a, b) => a[0] - b[0]);
    for (const [dd, pd] of byD) {
      if (dd > 22) break;
      if (!pd.tex && loads < 10) { loads++; pd.tex = true; texLoader.load(thumb(pd.p.id), tx => { tx.colorSpace = THREE.SRGBColorSpace; pd.plane.material.map = tx; pd.plane.material.needsUpdate = true; pd.plane.visible = !pd.model; }); }
    }
    for (const [dd, pd] of byD) {
      const want = pd.mine && MODELS.has(pd.p.id) && dd < 4.5;
      if (want && !pd.model) { pd.model = 'loading'; loadModel(pd.p.id).then(src => { if (!src || pd.model !== 'loading') return; const m = fitModel(src, 1.2, 1.3); applyFinish(m, pd.p.id, pd.mine.pet.finish); m.position.set(pd.x, 0.8, pd.z); g.add(m); pd.model = m; pd.plane.visible = false; }); }
      else if (!want && pd.model && dd > 7) { if (pd.model !== 'loading') pd.model.removeFromParent(); pd.model = null; pd.plane.visible = !!pd.plane.material.map; }
    }
    for (const pd of peds) if (pd.model && pd.model !== 'loading') pd.model.rotation.y = t * 0.6;
  });
  roomVisitors(room, 5);
}

boot();
