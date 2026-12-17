// Pet Valley: the 3D town, walking and building. The rules live in sim.js; this file only draws and saves events.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as S from './sim.js?v=1';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('en-US');
const thumb = id => `art/pets/sm/${encodeURIComponent(id)}.png`;
const CELL = 2;   // world units per plot
const TOUCH = matchMedia('(pointer: coarse)').matches;
const DRAW_MAX = TOUCH ? 14 : 32;   // pets drawn at once (phones get fewer)
const SIZE_H = { Huge: 1.2, Tiny: 0.75, Titanic: 1.45, Mini: 0.6 };
const KIND_ICON = { brawler: '⚔️', artist: '★', candy: '🍬', fruit: '🍓', plush: '🧸', olympian: '🏛️', event: '🎄', kaiju: '🦖' };
const LSV = { get(k, d) { try { return JSON.parse(localStorage.getItem('bpv_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('bpv_' + k, JSON.stringify(v)); } catch { } } };
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// ---------- data ----------
let BP = null, V = null, KEY = '', ctx = null, BYID = {}, MODELS = new Set(), MYPETS = [], BYUID = {}, town = null;
const MAT = () => V.materials;
const bname = b => V.buildings[b.type].name;
const bicon = type => V.buildings[type].icon;
const petName = p => BYID[p.id]?.name || p.id;
const petLine = p => [p.finish, p.size].filter(Boolean).join(' ');
const events = () => BP.valleyEvents(BP.ME);
const now = () => Date.now();
function refreshTown() { town = S.replay(V, ctx, events(), now()); return town; }
function refreshPets() { MYPETS = BP.myPets(); BYUID = Object.fromEntries(MYPETS.map(x => [x.uid, x])); }

async function boot() {
  try {
    window.BP_HEADLESS = true;
    await import('../app.js?v=54');
    BP = await window.BP_HEAD;
  } catch (e) { console.warn(e); }
  const fail = html => { $('loading').innerHTML = `<div class="lmsg">${html}<p><a class="btn" href="./">‹ Brawl Pets</a></p></div>`; };
  if (!BP) return fail("Couldn't load Brawl Pets. Check your connection and try again.");
  V = BP.CFG.valley;
  if (!V) return fail('Pet Valley isn’t switched on yet.');
  if (!BP.ME) return fail('Open Brawl Pets first and pick who you are, then come back.');
  if (!BP.dbUrl()) return fail('Pet Valley needs the shared database.');
  KEY = BP.syncKey(BP.ME); ctx = BP.valleyCtx(BP.ME);
  const [roster, models] = await Promise.all([fetch('roster.json').then(r => r.json()).catch(() => ({ pets: [] })), fetch('art/models/index.json').then(r => r.ok ? r.json() : []).catch(() => [])]);
  for (const p of roster.pets || []) BYID[p.id] = p;
  MODELS = new Set(models || []);
  $('r-mats-box').title = MAT().name; $('r-mats-box').firstChild.textContent = MAT().icon + ' ';
  refreshPets(); refreshTown();
  initThree();
  wireUI();
  $('loading').hidden = true;
  if (!town.founded) foundFlow();
  else awayFlow();
  syncWorld(true);
  setInterval(tick, 1000); tick();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { LSV.set('seen_' + KEY, now()); return; }
    try { await BP.sync(); } catch { }
    refreshPets(); refreshTown(); syncWorld(); awayFlow();
  });
  addEventListener('pagehide', () => LSV.set('seen_' + KEY, now()));
}

// ---------- saving events ----------
let lastMs = 0, saving = false;
async function save(ev, { quiet = false } = {}) {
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
      <li>⏰ The bank fills at full speed for ${bank.capHours[0]} hours${bank.slowHours ? `, then at ${Math.round(V.buildings.bank.slowRate * 100)}% speed for ${bank.slowHours[0]} more` : ''}, then stops. Collect it once or twice a day.</li>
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
  updateLabels();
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
  else { const b = town.b[sheetFor.bid]; if (!b) return closeSheet(); box.innerHTML = buildingHTML(b); }
  const body = box.querySelector('.sbody'); if (body) body.scrollTop = sc;
}
const head = (title, sub = '') => `<div class="shead"><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><button class="x" data-act="close" aria-label="Close">✕</button></div>`;
function costHTML(c) { return `${MAT().icon} ${fmt(c.mats)}${c.coins ? ` · 🪙 ${fmt(c.coins)}` : ''} · ⏱ ${dur(c.min * 6e4)}`; }
function nextInfo(b, to) {
  const d = V.buildings[b.type], at = (a, l) => a ? a[Math.min(a.length, l) - 1] : null, out = [];
  if (b.type === 'hall') {
    out.push(`plots ${at(d.grid, to - 1)}×${at(d.grid, to - 1)} → ${at(d.grid, to)}×${at(d.grid, to)}`);
    if (at(d.builders, to) > at(d.builders, to - 1)) out.push(`builders ${at(d.builders, to - 1)} → ${at(d.builders, to)}`);
    for (const [k, x] of Object.entries(V.buildings)) if (x.count && at(x.count, to) > at(x.count, to - 1)) out.push(`${x.name}s ${at(x.count, to - 1)} → ${at(x.count, to)}`);
    out.push(`other buildings up to level ${to}`);
  } else {
    if (d.slots && to > 1) out.push(`slots ${at(d.slots, to - 1)} → ${at(d.slots, to)}`);
    if (d.slots && to === 1) out.push(`${at(d.slots, 1)} slots`);
    if (d.beds) out.push(to > 1 ? `beds ${at(d.beds, to - 1)} → ${at(d.beds, to)}` : `${at(d.beds, 1)} beds`);
    if (b.type === 'workshop' && to > 1) out.push(`speed ×${at(d.rate, to - 1)} → ×${at(d.rate, to)}`);
    if (d.capHours && to > 1 && at(d.capHours, to) !== at(d.capHours, to - 1)) out.push(`storage ${at(d.capHours, to - 1)}h → ${at(d.capHours, to)}h`);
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
      <p class="note">The Town Hall's level sets how big the valley is, how many of each building you can have and how high they can go.</p>
      ${gifts.length ? `<p>🎁 ${gifts.length === 1 ? 'A gift is' : gifts.length + ' gifts are'} waiting: ${MAT().icon} ${fmt(gifts.reduce((s, g) => s + g.mats, 0))}${gifts.some(g => g.rare) ? ' (one is a rare one!)' : ''}</p>` : ''}
      <div class="btnrow"><button class="btn gold" data-act="collectall">Collect everything</button><button class="btn" data-act="auto">⚡ Best pets to work</button></div>`;
  }
  if (st) {
    const icon = b.type === 'bank' ? '🪙' : MAT().icon, pct = st.cap > 0 ? Math.min(100, st.st / st.cap * 100) : 0;
    h += `<div class="store"><div class="bar"><i style="width:${pct}%"></i></div>
      <div class="storeline"><span>${icon} <b>${fmt(st.st)}</b> / ${fmt(st.cap)} · ${fmt(st.rate)}/day</span>
      <button class="btn gold" data-act="collect" ${st.st < 1 ? 'disabled' : ''}>Collect</button></div>
      <p class="note">${st.rate <= 0 ? 'Nobody works here yet: add pets below.' : st.full ? 'Full: it has stopped. Collect to start it again.' : st.slow ? `Slowed down (it's been a while). Full in ${dur(st.fullAt - now())}.` : `Full in ${dur(st.fullAt - now())}.`}</p></div>`;
  }
  if (S.isJob(b.type) && b.lvl >= 1) {
    const ws = S.jobsIn(town, b.id), n = S.slots(V, b);
    h += `<div class="row"><h3>Workers ${ws.length}/${n}</h3>${d.kind ? `<span class="note">${KIND_ICON[d.kind] || ''} ${d.kind} pets +${Math.round(V.kindBonus * 100)}% here</span>` : ''}</div><div class="slots">`;
    for (let i = 0; i < n; i++) {
      const u = ws[i], x = u && BYUID[u];
      h += x ? `<div class="wslot">${petImg(x.pet)}<span>${esc(petName(x.pet))}</span><em>+${fmt(S.power(V, ctx, b, x.pet))}/day</em><button class="mini" data-act="unjob" data-u="${u}" aria-label="Remove">✕</button></div>`
        : `<button class="wslot empty" data-act="pick" data-bid="${b.id}"><i>+</i><span>Add a pet</span></button>`;
    }
    h += '</div>';
  }
  if (b.type === 'house') h += `<p>🛏️ ${S.slots(V, b) || V.buildings.house.beds[Math.max(0, b.lvl - 1)]} beds here. Pets in town (working or roaming): <b>${S.placed(town)}/${S.beds(V, town)}</b></p>
    <div class="btnrow"><button class="btn" data-act="pick" data-bid="roam">🐾 Let a pet roam the valley</button></div>`;
  // upgrade
  const max = d.max;
  if (b.lvl >= 1 && !b.up && b.lvl < max) {
    const c = S.costOf(V, b.type, b.lvl + 1), why = S.check(V, ctx, town, { a: 'up', id: b.id, m: c.mats, c: c.coins, d: c.min });
    h += `<div class="upg"><div><b>Upgrade to level ${b.lvl + 1}</b><small>${nextInfo(b, b.lvl + 1)}</small><small>${costHTML(c)}</small></div>
      <button class="btn gold" data-act="up" ${why ? 'disabled' : ''}>${why ? esc(why) : 'Upgrade'}</button></div>`;
  } else if (b.lvl >= max) h += '<p class="note">Max level.</p>';
  h += `<div class="btnrow"><button class="btn" data-act="move">✥ Move</button></div></div>`;
  return h;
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
function menuHTML() {
  const bank = V.buildings.bank;
  return head('🏡 Pet Valley', esc(BP.CFG.players.find(p => p.tag === BP.ME)?.name || '')) + `<div class="sbody">
    <div class="btnrow col">
      <button class="btn gold" data-act="collectall">Collect everything</button>
      <button class="btn" data-act="auto">⚡ Put my best pets to work</button>
      <button class="btn" data-act="pickavatar">🐾 Choose who you walk as</button>
      <button class="btn" data-act="away">📜 While you were away</button>
    </div>
    <h3>How it works</h3>
    <ul class="pts">
      <li>🪙 The Coin Bank replaced the 3 equip slots. Each pet there earns ${Math.round(bank.rate[0] * 100)}% of its equipped rate. Collect it in time: it fills for ${bank.capHours[0]}h at full speed${bank.slowHours ? `, ${bank.slowHours[0]}h more at ${Math.round(bank.slowRate * 100)}%` : ''}, then stops.</li>
      <li>${MAT().icon} Workshops make ${esc(MAT().name)} for building. ${KIND_ICON[V.buildings.workshop.kind] || ''} ${esc(V.buildings.workshop.kind)} pets get +${Math.round(V.kindBonus * 100)}% there.</li>
      <li>🏛️ The Town Hall's level unlocks more plots, buildings, builders and levels.</li>
      <li>🛏️ Pet Houses set how many pets can be in town.</li>
      <li>On a computer: WASD or the arrow keys to walk, E to open what's nearby. On a phone: the joystick, or tap where to go.</li>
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
    if (act === 'pick') openSheet({ picker: t.dataset.bid, back: sheetFor });
    if (act === 'pickavatar') openSheet({ picker: 'avatar', back: sheetFor });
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
  $('near').onclick = () => { if (nearB) openSheet({ bid: nearB }); };
}
let mode = 'walk';
function setMode(m) {
  mode = m; $('m-walk').classList.toggle('on', m === 'walk'); $('m-build').classList.toggle('on', m === 'build');
  $('buildbar').hidden = m !== 'build'; $('joy').hidden = m !== 'walk' || !TOUCH;
  controls.enabled = m === 'build';
  if (m === 'build') { controls.target.set(avatar ? avatar.obj.position.x : 0, 0, avatar ? avatar.obj.position.z : 0); camera.position.set(controls.target.x + 12, 22, controls.target.z + 18); controls.update(); }
  else cancelPlace();
  $('near').hidden = true;
  renderBuildbar();
}
let bbSig = '';
function renderBuildbar() {
  if (mode !== 'build' || !town) return;
  const items = Object.entries(V.buildings).filter(([, d]) => d.cost[1]).map(([type, d]) => {
    const n = S.ofType(town, type).length, mx = S.maxCount(V, town, type), c = S.costOf(V, type, 1);
    const why = n >= mx ? `${n}/${mx}` : S.busy(town) >= S.builders(V, town) ? 'builders busy' : town.mats < c.mats ? `${MAT().icon} ${fmt(c.mats)}` : '';
    return { type, d, n, mx, c, why };
  });
  const sig = JSON.stringify([items.map(i => [i.why, i.n]), placing?.type]);
  if (sig === bbSig) return; bbSig = sig;
  $('buildbar').innerHTML = items.map(i => `<button class="bb${placing?.type === i.type && !placing.id ? ' on' : ''}" data-type="${i.type}" ${i.n >= i.mx ? 'disabled' : ''}>
    <i>${i.d.icon}</i><b>${esc(i.d.name)}</b><small>${i.n >= i.mx ? `${i.n}/${i.mx} built` : `${MAT().icon} ${fmt(i.c.mats)} · 🪙 ${fmt(i.c.coins)}`}</small>${i.why && i.n < i.mx ? `<u>${esc(i.why)}</u>` : ''}</button>`).join('') +
    '<p class="note">Tap a building to open it or move it. Drag to look around, pinch or scroll to zoom.</p>';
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
const cx = x => (x - W() / 2) * CELL;   // plot -> world
function initThree() {
  const cv = $('cv');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !TOUCH, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd8ff); scene.fog = new THREE.Fog(0x9fd8ff, 60, 140);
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
  const isl = new THREE.Mesh(new THREE.CylinderGeometry(W() * CELL * 0.82, W() * CELL * 0.86, 1.2, 48), new THREE.MeshStandardMaterial({ color: 0xd9c38a, roughness: 1 }));
  isl.position.y = -0.62; isl.receiveShadow = true; scene.add(isl);
  groundMesh = new THREE.Mesh(new THREE.CircleGeometry(W() * CELL * 0.8, 48), new THREE.MeshStandardMaterial({ color: 0x5f9e45, roughness: 1 }));
  groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.y = -0.01; groundMesh.receiveShadow = true; scene.add(groundMesh);
  areaMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
  areaMesh.rotation.x = -Math.PI / 2; areaMesh.receiveShadow = true; scene.add(areaMesh);
  fenceGroup = new THREE.Group(); treeGroup = new THREE.Group(); scene.add(fenceGroup, treeGroup);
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

// the unlocked area, its fence, trees outside it, lamps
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
  for (let i = x0; i <= x1; i++) for (const y of [y0, y1]) { const m = new THREE.Mesh(post, wood); m.position.set(cx(i), 0.35, cx(y)); fenceGroup.add(m); if (i < x1) { const r = new THREE.Mesh(rail, wood); r.position.set(cx(i) + CELL / 2, 0.5, cx(y)); fenceGroup.add(r); } }
  for (let j = y0; j <= y1; j++) for (const x of [x0, x1]) { const m = new THREE.Mesh(post, wood); m.position.set(cx(x), 0.35, cx(j)); fenceGroup.add(m); if (j < y1) { const r = new THREE.Mesh(rail, wood); r.rotation.y = Math.PI / 2; r.position.set(cx(x), 0.5, cx(j) + CELL / 2); fenceGroup.add(r); } }
  // lamps at the corners
  for (const [lx, ly] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    const g = new THREE.Group(); g.position.set(cx(lx) + (lx === x0 ? -0.6 : 0.6), 0, cx(ly) + (ly === y0 ? -0.6 : 0.6));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x333344 })); pole.position.y = 1.2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff1b0, emissive: 0xffc860, emissiveIntensity: 0 })); bulb.position.y = 2.5;
    const light = new THREE.PointLight(0xffc860, 0, 14, 1.6); light.position.y = 2.5;
    g.add(pole, bulb, light); fenceGroup.add(g); lampLights.push({ bulb, light });
  }
  // trees: a fixed scatter on the island, only where the land is still locked
  const tm = [new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: .9 }), new THREE.MeshStandardMaterial({ color: 0x4fa548, roughness: .9 }), new THREE.MeshStandardMaterial({ color: 0x2f7a3f, roughness: .9 })];
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x7a5230 }), cone = new THREE.ConeGeometry(0.9, 2.2, 7), ball = new THREE.SphereGeometry(0.9, 8, 6), trunk = new THREE.CylinderGeometry(0.15, 0.2, 0.9, 6);
  const R = S.makeRng(hash(V.seed + KEY)), rad = W() * CELL * 0.78;
  for (let i = 0; i < 170; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d, kind = R(), sc2 = 0.7 + R() * 0.6;
    const px = x / CELL + W() / 2, py = z / CELL + W() / 2;
    if (px > x0 - 0.6 && px < x1 + 0.6 && py > y0 - 0.6 && py < y1 + 0.6) continue;
    const g = new THREE.Group(), t = new THREE.Mesh(trunk, trunkM); t.position.y = 0.45;
    const top = new THREE.Mesh(kind < .5 ? cone : ball, tm[i % 3]); top.position.y = kind < .5 ? 1.8 : 1.5; top.castShadow = true;
    g.add(t, top); g.position.set(x, 0, z); g.scale.setScalar(sc2); treeGroup.add(g);
  }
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
function makeBuilding(b) {
  const g = new THREE.Group(), n = V.buildings[b.type].size * CELL, L = Math.max(1, b.lvl), s = 0.86 + L * 0.03;
  const col = ROOF[hash(b.id) % ROOF.length];
  if (b.type === 'hall') {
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
  for (let i = 0; i < Math.min(L, 5) && b.lvl >= 1; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), M(0xffd75e, { emissive: 0x664400 })); st.position.set((i - (L - 1) / 2) * 0.26, 0.12, n / 2 - 0.12); g.add(st); }
  g.scale.setScalar(s);
  // being built / upgraded: scaffolding
  if (b.up) {
    const sm = M(0xe8b04a), w = n * 0.85, h = 2.6;
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.1, h, 0.1, sm, px * w / 2, h / 2, pz * w / 2));
    for (const y of [0.9, 1.8]) { g.add(box(w, 0.06, 0.06, sm, 0, y, w / 2)); g.add(box(w, 0.06, 0.06, sm, 0, y, -w / 2)); g.add(box(0.06, 0.06, w, sm, w / 2, y, 0)); g.add(box(0.06, 0.06, w, sm, -w / 2, y, 0)); }
    if (b.lvl < 1) g.children.forEach(c => { if (c.material && c.material !== sm) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = 0.35; } });
  }
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(n - 0.2, n - 0.2), M(0xcdb68a)); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.01; pad.receiveShadow = true;
  const wrap = new THREE.Group(); wrap.add(pad, g); wrap.userData.bid = b.id; wrap.userData.inner = g;
  wrap.traverse(o => { o.userData.bid = b.id; });
  return wrap;
}
function bCenter(b) { const n = V.buildings[b.type].size; return [cx(b.x + n / 2), cx(b.y + n / 2)]; }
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
    const sig = [b.type, b.x, b.y, b.lvl, !!b.up].join();
    let o = bObjs.get(b.id);
    if (!o || o.sig !== sig) {
      if (o) o.obj.removeFromParent();
      const obj = makeBuilding(b), [x, z] = bCenter(b); obj.position.set(x, 0, z); world.add(obj);
      o = { obj, sig, label: null, labelTxt: '', bubble: null }; bObjs.set(b.id, o);
    }
  }
  for (const [id, o] of bObjs) if (!seen.has(id)) { o.obj.removeFromParent(); o.label?.removeFromParent(); o.bubble?.removeFromParent(); bObjs.delete(id); }
  updateLabels();
}
function updateLabels() {
  for (const b of S.list(town)) {
    const o = bObjs.get(b.id); if (!o) continue;
    const [x, z] = bCenter(b), n = V.buildings[b.type].size;
    const txt = `${bname(b)}${b.lvl >= 1 ? ' · ' + b.lvl : ''}`, sub = b.up ? `🏗️ ${dur(b.up.done - now())}` : '';
    if (o.labelTxt !== txt + sub) {
      o.label?.removeFromParent(); o.label = labelSprite(txt, sub); o.labelTxt = txt + sub;
      o.label.position.set(x, b.type === 'hall' ? 7 : 4.6, z); world.add(o.label);
    }
    o.label.visible = mode === 'build' || !!b.up || (avatar && Math.hypot(avatar.obj.position.x - x, avatar.obj.position.z - z) < n * CELL * 0.9 + 3);
    const st = S.resOf(b) ? S.storage(V, ctx, town, b) : null, show = st && st.st >= 1 && (st.full || st.slow || st.st >= st.cap * 0.25);
    const gifts = b.type === 'hall' && S.giftsWaiting(V, town).length;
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
  const av = town.avatar && BYUID[town.avatar] ? town.avatar : (inTown[0] || MYPETS.slice().sort((a, b) => BP.petRate(b.pet) - BP.petRate(a.pet))[0]?.uid);
  const draw = inTown.filter(u => u !== av).slice(0, DRAW_MAX);
  const sig = JSON.stringify([av, draw.map(u => [u, town.jobs[u]]), areaSig, S.list(town).map(b => [b.id, b.x, b.y])]);
  if (sig === petSig) return; petSig = sig;
  const keep = new Set([av, ...draw]);
  for (const [u, p] of pets) if (!keep.has(u)) { p.obj.removeFromParent(); pets.delete(u); }
  for (const u of keep) {
    if (!u || !BYUID[u]) continue;
    let p = pets.get(u);
    if (!p) { p = makePet(u, BYUID[u].pet); pets.set(u, p); world.add(p.obj); const [hx, hz] = homeSpot(u), [x, z] = freeNear(hx, hz); p.obj.position.set(x, 0, z); }
    p.mode = u === av ? 'avatar' : town.jobs[u] === 'roam' ? 'roam' : 'work';
    p.home = town.jobs[u];
    p.state = 'idle'; p.wait = Math.random() * 1.5; p.atWork = p.mode === 'work';
  }
  const was = avatar?.uid;
  avatar = av ? { uid: av, p: pets.get(av), obj: pets.get(av).obj } : null;
  if (avatar && was !== av) {
    for (const p of pets.values()) if (p.ring) { p.ring.removeFromParent(); p.ring = null; }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42 * avatar.p.h, 0.52 * avatar.p.h, 28), new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: .9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; avatar.obj.add(ring); avatar.p.ring = ring;
    const [hx, hz] = bCenter(town.b.hall); const [ax, az] = freeNear(hx, hz + V.buildings.hall.size * CELL / 2 + 1.2); avatar.obj.position.set(ax, 0, az);
  }
}
// where a worker stands: spread around the free sides of its building (front first), never inside anything
const spotCache = new Map();
function workSpots(b) {
  const key = [b.id, b.x, b.y, areaSig, S.list(town).map(x => x.id + x.x + ',' + x.y).join('|')].join(';');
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
  const front = out.filter(q => q[1] > z + r - 0.01), rest = out.filter(q => q[1] <= z + r - 0.01);
  front.sort((p, q) => Math.abs(p[0] - x) - Math.abs(q[0] - x)); out.length = 0; out.push(...front, ...rest);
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
// Only a building's body blocks (its paved pad around it is walkable). Pets are circles of radius PR that get pushed
// out of boxes, so they slide smoothly along walls and round corners instead of stopping.
const PR = 0.32, BODY = { hall: [0.76, 0.7], bank: [0.8, 0.78], workshop: [0.86, 0.72], house: [0.74, 0.66] };   // width, depth of the drawn body (roof)
let navSig = '', BOXES = [], AREA = [0, 0, 0, 0], NAV = null;
function navSync() {
  const sig = areaSig + '|' + S.list(town).map(b => [b.id, b.type, b.x, b.y, b.lvl].join()).join(';');
  if (sig === navSig) return; navSig = sig;
  const [x0, y0, x1, y1] = S.area(V, S.hallLvl(town) || 1);
  AREA = [cx(x0), cx(y0), cx(x1), cx(y1)];
  BOXES = S.list(town).map(b => { const [bx, bz] = bCenter(b), k = V.buildings[b.type].size * CELL / 2 * (0.86 + Math.max(1, b.lvl) * 0.03), [fw, fd] = BODY[b.type] || [0.8, 0.8]; return { x: bx, z: bz, hx: k * fw, hz: k * fd }; });
  NAV = null; spotCache.clear();
}
function blocked(x, z, r = PR) {
  navSync();
  if (x < AREA[0] + r || x > AREA[2] - r || z < AREA[1] + r || z > AREA[3] - r) return true;
  for (const q of BOXES) if (Math.abs(x - q.x) < q.hx + r && Math.abs(z - q.z) < q.hz + r) {
    const ex = Math.max(Math.abs(x - q.x) - q.hx, 0), ez = Math.max(Math.abs(z - q.z) - q.hz, 0);
    if (ex * ex + ez * ez < r * r) return true;
  }
  return false;
}
// push a point out of every box and back inside the fence (circle vs box), so movement slides
function resolve(x, z, r = PR) {
  navSync();
  for (let it = 0; it < 3; it++) {
    for (const q of BOXES) {
      const dx = x - q.x, dz = z - q.z, ex = Math.abs(dx) - q.hx, ez = Math.abs(dz) - q.hz;
      if (ex >= r || ez >= r) continue;
      if (ex > 0 && ez > 0) {   // near a corner: push out radially from it
        const d = Math.hypot(ex, ez); if (d >= r) continue;
        const k = (r - d) / (d || 1); x += Math.sign(dx) * ex * k; z += Math.sign(dz) * ez * k;
      } else if (ex > ez) x = q.x + Math.sign(dx || 1) * (q.hx + r);   // push out the short way
      else z = q.z + Math.sign(dz || 1) * (q.hz + r);
    }
    x = Math.min(AREA[2] - r, Math.max(AREA[0] + r, x)); z = Math.min(AREA[3] - r, Math.max(AREA[1] + r, z));
  }
  return [x, z];
}
// A* on a fine grid over the valley, so pets (and tap-to-walk) go round buildings instead of into them
const NG = 0.5;
function navGrid() {
  navSync(); if (NAV) return NAV;
  const w = Math.round((AREA[2] - AREA[0]) / NG), h = Math.round((AREA[3] - AREA[1]) / NG), free = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[j * w + i] = blocked(AREA[0] + (i + 0.5) * NG, AREA[1] + (j + 0.5) * NG, PR) ? 0 : 1;
  return NAV = { w, h, free };
}
const cellOf = (g, x, z) => [Math.max(0, Math.min(g.w - 1, Math.floor((x - AREA[0]) / NG))), Math.max(0, Math.min(g.h - 1, Math.floor((z - AREA[1]) / NG)))];
function nearestFree(g, i, j) {
  if (g.free[j * g.w + i]) return [i, j];
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.free[b * g.w + a]) return [a, b];
  }
  return [i, j];
}
function clearLine(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2);
  for (let k = 1; k <= n; k++) { const f = k / n; if (blocked(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, PR * 0.9)) return false; }
  return true;
}
function findPath(x0, z0, x1, z1) {
  if (clearLine(x0, z0, x1, z1)) return [[x1, z1]];
  const g = navGrid(), [si, sj] = nearestFree(g, ...cellOf(g, x0, z0)), [ti, tj] = nearestFree(g, ...cellOf(g, x1, z1));
  const N = g.w * g.h, start = sj * g.w + si, goal = tj * g.w + ti, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const open = [start]; gs[start] = 0;
  const hh = k => Math.hypot(k % g.w - ti, Math.floor(k / g.w) - tj);
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (gs[open[k]] + hh(open[k]) < gs[open[bi]] + hh(open[bi])) bi = k;
    const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (cur === goal) break;
    if (done[cur]) continue; done[cur] = 1;
    const ci = cur % g.w, cj = (cur - ci) / g.w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue;
      const k = b * g.w + a; if (!g.free[k] || done[k]) continue;
      if (di && dj && (!g.free[cj * g.w + a] || !g.free[b * g.w + ci])) continue;   // no cutting corners
      const ng = gs[cur] + (di && dj ? 1.414 : 1);
      if (ng < gs[k]) { gs[k] = ng; from[k] = cur; open.push(k); }
    }
  }
  if (from[goal] < 0 && goal !== start) return null;
  const pts = [];
  for (let k = goal; k !== start && k >= 0; k = from[k]) pts.push([AREA[0] + (k % g.w + 0.5) * NG, AREA[1] + (Math.floor(k / g.w) + 0.5) * NG]);
  pts.reverse(); pts.push([x1, z1]);
  // smooth: skip any waypoint we can see past
  const out = []; let px = x0, pz = z0;
  for (let k = 0; k < pts.length; k++) {
    let far = k; while (far + 1 < pts.length && clearLine(px, pz, pts[far + 1][0], pts[far + 1][1])) far++;
    out.push(pts[far]); [px, pz] = pts[far]; k = far;
  }
  return out;
}
function syncWorld(first = false) {
  if (!town?.founded) { syncLand(); return; }
  syncLand(); syncBuildings(); syncPets();
  if (first && avatar) { const [hx, hz] = bCenter(town.b.hall); avatar.obj.position.set(hx, 0, hz + V.buildings.hall.size * CELL / 2 + 1.2); }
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
let camYaw = 0, camDist = 13, joyVec = null, walkTo = null, nearB = null, placing = null, ghost = null, ghostCell = null;
function initInput() {
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    keys.add(e.key.toLowerCase());
    if ((e.key === 'e' || e.key === 'Enter') && nearB && mode === 'walk' && $('sheet').hidden && $('modal').hidden) openSheet({ bid: nearB });
    if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); else if (placing) cancelPlace(); }
    if (e.key === 'b' && $('sheet').hidden) setMode(mode === 'build' ? 'walk' : 'build');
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
  if (placing) { moveGhost(e); if (ghostCell?.ok) commitPlace(); else if (ghostCell) toast("It doesn't fit there: pick an empty spot inside the fence."); return; }
  const r = pick(e);
  const bub = r.intersectObjects([...bObjs.values()].map(o => o.bubble).filter(Boolean), false)[0];
  if (bub) { const id = bub.object.userData.collect; if (id === 'gift') { await save({ a: 'collect', id: 'gift' }); toast('🎁 Gifts collected!'); } else { const b = town.b[id], pre = b.type === 'bank' ? town.coinsIn : town.mats; if (await save({ a: 'collect', id })) toast(`+${fmt((b.type === 'bank' ? town.coinsIn : town.mats) - pre)} ${b.type === 'bank' ? '🪙' : MAT().icon}`); } return; }
  const hit = r.intersectObjects([...pets.values()].map(p => p.obj).concat([...bObjs.values()].map(o => o.obj)), true)[0];
  if (hit?.object.userData.uid) return openSheet({ pet: hit.object.userData.uid });
  if (hit?.object.userData.bid) return openSheet({ bid: hit.object.userData.bid });
  if (mode === 'walk' && avatar) { const g = groundAt(e); if (g) { const [tx, tz] = resolve(g.x, g.z), o = avatar.obj.position; walkTo = findPath(o.x, o.z, tx, tz); } }
}
// placing a new building, or moving one
function startPlace(p) {
  cancelPlace(); placing = p;
  const fake = { id: '_ghost', type: p.type, x: 0, y: 0, lvl: 1, up: null };
  ghost = makeBuilding(fake); ghost.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; } o.userData = {}; });
  const n = V.buildings[p.type].size;
  const hi = new THREE.Mesh(new THREE.PlaneGeometry(n * CELL, n * CELL), new THREE.MeshBasicMaterial({ color: 0x5fe39a, transparent: true, opacity: .45, depthWrite: false })); hi.rotation.x = -Math.PI / 2; hi.position.y = 0.03; ghost.add(hi); ghost.userData.hi = hi;
  world.add(ghost);
  if (p.id) { const b = town.b[p.id]; bObjs.get(p.id).obj.visible = false; setGhost(b.x, b.y); }
  else { const t = controls.target, x = Math.round(t.x / CELL + W() / 2 - n / 2), y = Math.round(t.z / CELL + W() / 2 - n / 2); setGhost(x, y); }
  renderPlaceBar(); bbSig = ''; renderBuildbar();
}
function setGhost(x, y) {
  const n = V.buildings[placing.type].size;
  ghostCell = [x, y]; ghost.position.set(cx(x + n / 2), 0, cx(y + n / 2));
  const ok = S.fitsAt(V, town, placing.type, x, y, placing.id);
  ghost.userData.hi.material.color.set(ok ? 0x5fe39a : 0xff5d6c); ghostCell.ok = ok;
  renderPlaceBar();
}
function moveGhost(e) { const g = groundAt(e); if (!g) return; const n = V.buildings[placing.type].size; setGhost(Math.round(g.x / CELL + W() / 2 - n / 2), Math.round(g.z / CELL + W() / 2 - n / 2)); }
function renderPlaceBar() {
  const el = $('place'); if (!placing) { el.hidden = true; el.dataset.for = ''; return; }
  const d = V.buildings[placing.type], c = S.costOf(V, placing.type, 1), key = placing.type + (placing.id || '');
  if (el.dataset.for !== key) {   // built once per placement, so it never changes under your finger
    el.dataset.for = key; el.hidden = false;
    el.innerHTML = `<span>${placing.id ? `Move the ${esc(d.name)}` : `${d.icon} ${esc(d.name)} · ${costHTML(c)}`}<small id="pl-hint"></small></span><button class="btn" id="pl-x">✕ Cancel</button>`;
    $('pl-x').onclick = cancelPlace;
  }
  $('pl-hint').textContent = `${TOUCH ? 'Tap' : 'Click'} an empty spot to ${placing.id ? 'move it there' : 'build it there'}${ghostCell && !ghostCell.ok ? " · it doesn't fit here" : ''}`;
}
let committing = false;
async function commitPlace() {
  if (committing || !placing || !ghostCell?.ok) return;
  const [x, y] = ghostCell, p = placing;
  const ev = p.id ? { a: 'move', id: p.id, x, y } : S.costEvent(V, { a: 'build', b: p.type, x, y }, p.type, 1);
  committing = true;
  const ok = await save(ev);
  committing = false;
  if (ok) { cancelPlace(); toast(p.id ? 'Moved.' : `🏗️ Building a ${V.buildings[p.type].name}`); }
}
function cancelPlace() {
  if (placing?.id) { const o = bObjs.get(placing.id); if (o) o.obj.visible = true; }
  placing = null; ghost?.removeFromParent(); ghost = null; ghostCell = null; renderPlaceBar(); bbSig = ''; renderBuildbar();
}

// ---------- every frame ----------
let lastT = 0;
const tmpV = new THREE.Vector3();
function frame(tms) {
  const t = tms / 1000, dt = Math.min(0.1, t - (lastT || t)); lastT = t;
  if (town?.founded) {
    moveAvatar(dt, t);
    for (const [u, p] of pets) if (p.mode !== 'avatar') petAI(p, dt, t);
    for (const p of pets.values()) {
      if (p.obj.userData.billboard) p.obj.userData.billboard.rotation.y = Math.atan2(camera.position.x - p.obj.position.x, camera.position.z - p.obj.position.z) - p.obj.rotation.y - p.body.rotation.y;
      if (p.obj.userData.shimmer) p.obj.userData.shimmer.material.color.setHSL(0.13, 1, 0.55 + 0.2 * Math.sin(t * 3 + p.phase));
    }
    for (const o of bObjs.values()) {
      const g = o.obj.userData.inner;
      if (g.userData.spin) g.userData.spin.rotation.z = t * 1.5;
      if (g.userData.gear) g.userData.gear.rotation.z = t * 1.2;
      if (g.userData.flag) g.userData.flag.rotation.y = Math.sin(t * 2) * 0.25;
      if (o.bubble) { o.bubble.position.y = o.bubble.userData.y0 ??= o.bubble.position.y; o.bubble.position.y += Math.sin(t * 3) * 0.12; const s = o.bubble.userData.full ? 1.3 + Math.sin(t * 6) * 0.1 : 1.15; o.bubble.scale.set(s, s, 1); }
    }
  }
  dayNight();
  finishTick(t);
  if (mode === 'build') controls.update();
  else if (avatar) {
    const p = avatar.obj.position;
    tmpV.set(p.x + Math.sin(camYaw) * camDist, camDist * 0.85, p.z + Math.cos(camYaw) * camDist);
    camera.position.lerp(tmpV, Math.min(1, dt * 5)); camera.lookAt(p.x, 1, p.z);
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
  const p = avatar.p, o = p.obj.position;
  let mx = 0, mz = 0;
  if (mode === 'walk' && $('sheet').hidden && $('modal').hidden) {
    if (keys.has('w') || keys.has('arrowup')) mz -= 1; if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1; if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (joyVec) { mx = joyVec[0]; mz = joyVec[1]; }
    if (mx || mz) walkTo = null;
    else if (walkTo) {
      while (walkTo.length && Math.hypot(walkTo[0][0] - o.x, walkTo[0][1] - o.z) < 0.2) walkTo.shift();
      if (!walkTo.length) walkTo = null;
      else { const dx = walkTo[0][0] - o.x, dz = walkTo[0][1] - o.z, d = Math.hypot(dx, dz), c = Math.cos(-camYaw), s = Math.sin(-camYaw); mx = (dx * c - dz * s) / d; mz = (dx * s + dz * c) / d; }
    }
  }
  const len = Math.hypot(mx, mz), sp = 5.5;
  if (len > 0.05) {
    const k = Math.min(1, len), nx = mx / len, nz = mz / len, c = Math.cos(camYaw), s = Math.sin(camYaw);
    const wx = nx * c + nz * s, wz = -nx * s + nz * c;   // camera-relative
    const step = sp * k * dt;
    const [rx, rz] = resolve(o.x + wx * step, o.z + wz * step);   // slides along walls and round corners
    o.x = rx; o.z = rz;
    turnTo(p, Math.atan2(wx, wz), dt);
    walkAnim(p, true, t, dt);
  } else walkAnim(p, false, t, dt);
  // what's nearby
  let best = null, bd = 1e9;
  if (mode === 'walk') for (const b of S.list(town)) { const [bx, bz] = bCenter(b), n = V.buildings[b.type].size * CELL / 2; const d = Math.max(Math.abs(o.x - bx), Math.abs(o.z - bz)) - n; if (d < 1.4 && d < bd) { bd = d; best = b; } }
  if ((best?.id || null) !== nearB) { nearB = best?.id || null; const el = $('near'); el.hidden = !nearB; if (nearB) el.innerHTML = `${bicon(best.type)} Open ${esc(bname(best))}${TOUCH ? '' : ' <kbd>E</kbd>'}`; }
}
// a free spot near (x, z) (spiralling out), so no pet is ever parked inside a building or outside the fence
function freeNear(x, z, r0 = 0) {
  if (!blocked(x, z)) return [x, z];
  for (let r = Math.max(0.5, r0); r < 12; r += 0.5) for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + r, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
    if (!blocked(nx, nz)) return [nx, nz];
  }
  return [x, z];
}
function randomSpot(R = Math.random) {
  const [x0, y0, x1, y1] = S.area(V, S.hallLvl(town) || 1);
  for (let i = 0; i < 20; i++) { const x = cx(x0) + R() * (x1 - x0) * CELL, z = cx(y0) + R() * (y1 - y0) * CELL; if (!blocked(x, z)) return [x, z]; }
  return freeNear(cx((x0 + x1) / 2), cx((y0 + y1) / 2));
}
// walk along the path to the target; resolve() slides round anything in the way
function stepPet(p, dt, speed) {
  const o = p.obj.position;
  if (!p.path || !p.path.length) return 'there';
  const [wx, wz] = p.path[0], dx = wx - o.x, dz = wz - o.z, d = Math.hypot(dx, dz);
  if (d < 0.15) { p.path.shift(); return p.path.length ? 'moving' : 'there'; }
  const s = Math.min(d, speed * dt), [nx, nz] = resolve(o.x + dx / d * s, o.z + dz / d * s);
  const moved = Math.hypot(nx - o.x, nz - o.z);
  o.x = nx; o.z = nz;
  turnTo(p, Math.atan2(dx, dz), dt);
  return moved < s * 0.25 ? 'blocked' : 'moving';
}
function goTo(p, tx, tz) {
  const o = p.obj.position, path = findPath(o.x, o.z, tx, tz);
  if (!path) return false;
  p.path = path; p.tx = tx; p.tz = tz; p.state = 'go'; return true;
}
// Pets live: workers bustle about in front of their building (a few steps, a hop of work, back again) and now and
// then stroll to another building and back; roamers wander the whole valley, stopping to look around.
function petAI(p, dt, t) {
  const o = p.obj.position, uid = p.obj.userData.uid;
  if (p.state === 'go') {
    const r = stepPet(p, dt, p.speed || 2.4);
    if (r === 'moving') { p.stuckT = 0; walkAnim(p, true, t, dt); return; }
    if (r === 'blocked' && (p.stuckT = (p.stuckT || 0) + dt) < 0.4) { walkAnim(p, true, t, dt); return; }
    p.state = 'idle'; p.stuckT = 0;
    p.wait = p.mode === 'work' ? 1.2 + Math.random() * 2.5 : 1 + Math.random() * 3.5;
    p.hops = p.mode === 'work' && p.atWork ? 2 + Math.floor(Math.random() * 3) : Math.random() < 0.4 ? 1 : 0;
  }
  // idle: the job animation (hops facing the building) or a look around
  p.wait -= dt;
  const b = p.mode === 'work' ? town.b[p.home] : null;
  if (b && p.atWork) { const [bx, bz] = bCenter(b); turnTo(p, Math.atan2(bx - o.x, bz - o.z), dt); }
  else p.obj.rotation.y += Math.sin(t * 1.3 + p.phase) * dt * 0.8;
  if (p.hops > 0 && p.hop <= 0) { p.hop = 1; p.hops--; }
  walkAnim(p, false, t, dt);
  if (p.wait > 0 || p.hop > 0) return;
  // pick where to go next
  let tx, tz;
  if (b) {
    const roll = Math.random();
    if (roll < 0.12) {   // a short trip to another building (or the Town Hall) and back
      const others = S.list(town).filter(x => x.id !== b.id), ob = others[Math.floor(Math.random() * others.length)] || town.b.hall, [ox, oz] = bCenter(ob);
      [tx, tz] = freeNear(ox, oz + V.buildings[ob.type].size * CELL / 2 + 0.6); p.atWork = false; p.speed = 2.8;
    } else {
      const [hx, hz] = homeSpot(uid);
      [tx, tz] = freeNear(hx + (Math.random() - 0.5) * 1.8, hz + (Math.random() - 0.5) * 1.8); p.atWork = true; p.speed = 2.2;
    }
  } else { [tx, tz] = randomSpot(); p.speed = 2 + Math.random(); }
  if (!goTo(p, tx, tz)) { p.wait = 0.3; }   // no way there: try somewhere else in a moment
}
// day and night follow your clock; lamps and house windows light up at night
let dnLast = -1;
function dayNight() {
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
  if (Math.abs(h - dnLast) < 0.02) return; dnLast = h;
  const el = Math.sin((h - 6) / 12 * Math.PI), day = Math.max(0, Math.min(1, el * 2 + 0.3)), ang = (h - 6) / 12 * Math.PI;
  sun.position.set(Math.cos(ang) * 40, Math.max(8, Math.sin(ang) * 50), 20); sun.intensity = 0.25 + 2.0 * day;
  sun.color.setHSL(0.1, 0.6, 0.55 + 0.35 * day);
  hemi.intensity = 0.35 + 0.8 * day;
  const sky = new THREE.Color().lerpColors(new THREE.Color(0x1a1f4a), new THREE.Color(0x9fd8ff), day);
  if (h > 5 && h < 8 || h > 17 && h < 20) sky.lerp(new THREE.Color(0xffa070), 0.25 * (1 - Math.abs(day - 0.5) * 2));
  scene.background.copy(sky); scene.fog.color.copy(sky);
  const night = 1 - day;
  for (const l of lampLights) { l.light.intensity = night > 0.4 ? 18 * night : 0; l.bulb.material.emissiveIntensity = night > 0.4 ? 2 * night : 0; }
  for (const o of bObjs.values()) { const w = o.obj.userData.inner.userData.win; if (w) w.material.emissive.setHex(night > 0.4 ? 0xffb040 : 0x000000); }
}

boot();
