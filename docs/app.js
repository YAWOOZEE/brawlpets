// Brawl Pets front end. No 3D engine: pets are AI-art PNGs on CSS pedestals with tilt, bob and variant effects.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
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
const TIER_FILE = ['common', 'rare', 'epic', 'mythic', 'legendary'];

let CFG, ROSTER, STATE, GAMES, GBY, ME, PARTNER;

// ---------------------------------------------------------------- data
async function getJSON(url, bust) {
  const r = await fetch(url + (bust ? `?t=${Date.now()}` : ''), { cache: bust ? 'no-store' : 'default' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function load() {
  [CFG, ROSTER, STATE, GAMES] = await Promise.all([getJSON('config.json', true), getJSON('roster.json', true),
    getJSON('state/game.json', true), getJSON('state/games.json', true)]);
  ROSTER.by = Object.fromEntries(ROSTER.pets.map(p => [p.id, p]));
  GBY = Object.fromEntries(GAMES.map(g => [g.t, g]));
}
const tierName = t => CFG.tiers[t];
const tierColor = t => CFG.tierColors[t];
const player = tag => CFG.players.find(p => p.tag === tag);
const playerByKey = k => CFG.players.find(p => p.key === k);
const bossById = id => STATE.bosses.find(b => b.id === id);
const rosterPet = pet => ROSTER.by[pet.id] || { id: pet.id, name: '???', kind: pet.kind, baseName: '?', animal: '?' };
const petName = pet => rosterPet(pet).name;
const petTags = pet => [pet.kind === 'artist' ? 'artist' : null, pet.finish, pet.size].filter(Boolean);
const tagHTML = pet => petTags(pet).map(t => `<span class="tag ${t}">${t === 'artist' ? '★ Artist' : t}</span>`).join('');
const bossName = b => b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · ');
const opened = tag => LS.get('opened_' + tag, {});
function markOpened(tag, id, t) { const o = opened(tag); if (o[id]) return false; o[id] = t; LS.set('opened_' + tag, o); return true; }
const myEggs = () => STATE.eggs[ME] || [];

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
async function syncNow() {
  await syncPush();
  if (await syncPull()) { updateEggBadge(); if (!$('#v-pets').hidden) renderPets(); if (!$('#v-eggs').hidden) renderEggs(); }
}
function unopened() { const o = opened(ME); return myEggs().filter(e => !o[e.id]); }
function timeLeft(ms) {
  if (ms <= 0) return 'time up';
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m ${Math.floor(ms % 60e3 / 1000)}s`;
}
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ---------------------------------------------------------------- pet stage (art on a pedestal)
const SIL = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M27 30 L22 10 L40 22 Z M73 30 L78 10 L60 22 Z"/><circle cx="50" cy="38" r="25"/><ellipse cx="50" cy="72" rx="22" ry="19"/><ellipse cx="38" cy="91" rx="8" ry="5"/><ellipse cx="62" cy="91" rx="8" ry="5"/></svg>`;
function petStage(pet, { tier = 0, size = 'md', tilt = false } = {}) {
  const full = `art/pets/${encodeURIComponent(pet.id)}.png`;
  const src = size === 'sm' ? `art/pets/sm/${encodeURIComponent(pet.id)}.png` : full;   // grids use small thumbnails
  const glitch = pet.finish === 'Glitch' ? `<img class="gl-r" src="${src}" alt=""><img class="gl-c" src="${src}" alt="">` : '';
  const spk = pet.finish === 'Shiny' || pet.finish === 'Golden' || pet.size === 'Titanic'
    ? `<div class="spks">${[...Array(size === 'sm' ? 4 : 8)].map(() => `<i style="--x:${rnd(8, 92).toFixed(0)}%;--y:${rnd(5, 80).toFixed(0)}%;--d:${rnd(0, 2.4).toFixed(2)}s;--s:${rnd(.6, 1.2).toFixed(2)}"></i>`).join('')}</div>` : '';
  const cls = ['pstage', size, pet.finish ? 'v-' + pet.finish : '', pet.size ? 's-' + pet.size : '', tilt ? 'tiltable' : ''].join(' ');
  return `<div class="${cls}" style="--tc:${tierColor(tier)};--mask:url('${src}');--bd:${rnd(0, 2).toFixed(2)}s">
    <div class="aura"></div>
    <div class="tilt"><div class="ped"><i></i></div><div class="pshadow"></div>
      <div class="bob"><div class="petimg"><img class="main" src="${src}" alt="${esc(petName(pet))}" draggable="false" onerror="petImgErr(this,'${full}')">${glitch}<div class="sil">${SIL}</div><div class="shine"></div></div>${spk}</div>
    </div>${pet.size === 'Titanic' ? '<div class="crown">👑</div>' : ''}</div>`;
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
  const st = e.target.closest?.('.pstage'); if (!st) return;
  if (e.pointerType === 'mouse' || st.classList.contains('tiltable')) { st.classList.add('tilting'); setTilt(st, ...rel(st, e)); }
});
document.addEventListener('pointerout', e => { const st = e.target.closest?.('.pstage'); if (st && !st.contains(e.relatedTarget)) { st.classList.remove('tilting'); setTilt(st, 0, 0); } });
document.addEventListener('pointerup', e => { const st = e.target.closest?.('.pstage'); if (st && e.pointerType !== 'mouse') { st.classList.remove('tilting'); setTilt(st, 0, 0); } });

function eggArt(tier, cls = '') {
  return `<div class="eggart ${cls}" style="--tc:${tierColor(tier)}"><img src="art/eggs/${TIER_FILE[tier]}.png" alt="" draggable="false" onerror="this.parentNode.classList.add('missing')"><div class="eggcss"></div></div>`;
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
    $('#b-type').textContent = boss ? `${TYPE_LABEL[boss.type]} · #${boss.id}` : '';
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
  const eggs = `${b.eggs} ${tierName(b.tier)} egg${b.eggs > 1 ? 's' : ''}`;
  const status = b.status === 'waiting'
    ? `<p class="note">This boss shows up with your next ranked game. Beat it for <b>${eggs}</b>.</p>`
    : `<div class="stats"><div><b>${n}</b><small>games so far</small></div><div><b>${fmt(per)}</b><small>dmg per game</small></div><div><b>~${need}</b><small>avg games left</small></div></div>
       <p class="note">Reward: <b>${eggs}</b> for each of you. Wins hit 1.4× harder, S grades crit.</p>`;
  const hits = b.hits.slice(-15).reverse().map(h => {
    const g = GBY[h.t]; if (!g) return '';
    return `<div class="hit"><span class="r ${g.r}"></span>${g.p.map(p => `<img src="${icon(p.b)}" alt="" loading="lazy">`).join('')}<span class="m">${esc(g.map || '')}</span><b>${h.p.some(p => p[2]) ? '💥 ' : ''}${fmt(h.d)}</b></div>`;
  }).join('');
  const un = unopened().length;
  el.innerHTML = `<h3>${esc(TYPE_LABEL[b.type])}: ${esc(bossName(b))}</h3><div class="facts">${factsHTML(b)}</div>${status}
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
    if (seg.fresh) await normalSpeed(async () => { await Arena.intro(); await banner(`NEW BOSS!<small>${tierName(b.tier)} ${TYPE_LABEL[b.type]}</small>`, tierColor(b.tier), 1300); });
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
        await Arena.dropEggs(b.eggs, b.tier);
        await banner(`+${b.eggs} ${tierName(b.tier)} egg${b.eggs > 1 ? 's' : ''}!<small>for both of you</small>`, tierColor(b.tier), 1600);
      });
      newEggs += b.eggs;
    } else if (b.status === 'escaped' && seg.ended) {
      await normalSpeed(async () => {
        gameCard(null);
        await banner(`ESCAPED!<small>${Math.round(Math.min(1, b.dealt / b.hp) * 100)}% damage done. No worries, the next boss is coming.</small>`, '#a59fcf', 1600);
        await Arena.escape();
      });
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
$('#rp-skip').onclick = () => { RP.skip = true; document.getAnimations().forEach(a => { try { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); } catch { } }); };
$('#rp-speed').onclick = () => { RP.speed = SPEEDS[(SPEEDS.indexOf(RP.speed) + 1) % SPEEDS.length]; $('#rp-speed').textContent = RP.speed + '×'; };

// ---------------------------------------------------------------- music
function musicHTML(pet) {
  if (pet.kind !== 'artist') return '';
  const a = ROSTER.artists[rosterPet(pet).base];
  if (!a) return '';
  if (!a.song) return `<div class="music"><a class="btn" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://soundcloud.com/search?q=${encodeURIComponent(a.name)}">Find ${esc(a.name)} on SoundCloud ↗</a></div>`;
  return `<div class="music" data-song="${esc(a.song)}"><button class="playbtn">▶ Play ${esc(a.name)}</button></div>`;
}
// An artist's newest upload can be unplayable in embeds (preview-only releases), which stops auto_play cold.
// SoundCloud's widget API picks a random track, presses play, and skips ahead (up to 3 tracks) until something is actually playing.
let scApi = null;
const loadSC = () => scApi ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
  s.onload = () => res(window.SC); s.onerror = () => { scApi = null; rej(); }; document.head.appendChild(s);
});
function kickPlayer(iframe) {
  loadSC().then(SC => {
    const w = SC.Widget(iframe); let skips = 0, started = false;
    w.bind(SC.Widget.Events.PLAY_PROGRESS, e => { if (e.currentPosition > 0) started = true; });   // once sound plays, leave it alone (so your own pause sticks)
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
  }).catch(() => { });   // without the API the plain player still works
}
// autoplay: start the player right away (opening a pet is a tap, so browsers allow sound; if a phone still
// blocks it, the SoundCloud player shows its own play button)
function wireMusic(root, autoplay = false) {
  const m = $('.music[data-song]', root); if (!m) return;
  const play = () => {
    const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(m.dataset.song)}&auto_play=false&visual=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&color=%23ff5500`;
    m.innerHTML = `<iframe allow="autoplay; encrypted-media" src="${src}" title="SoundCloud player"></iframe>`;
    kickPlayer($('iframe', m));
  };
  if (autoplay) play(); else $('.playbtn', m).onclick = play;
}

// ---------------------------------------------------------------- modal + viewer
function openModal(html, onOpen) {
  const m = $('#modal'); m.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">✕</button>${html}</div>`; m.hidden = false;
  $('.x', m).onclick = closeModal; m.onclick = e => { if (e.target === m) closeModal(); };
  onOpen?.(m);
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function viewPet(egg, ownerTag) {
  const pet = egg.pet, r = rosterPet(pet), b = bossById(egg.boss);
  const when = opened(ownerTag)[egg.id];
  openModal(`<div class="viewer">${petStage(pet, { tier: egg.tier, size: 'lg', tilt: true })}</div>
    <div class="vname">${esc(r.name)}</div><div class="vsub">${esc(r.baseName)}${r.kind === 'artist' ? ' (artist)' : ''} × ${esc(title(r.animal))}</div>
    <div class="tags" style="margin-top:6px">${tagHTML(pet)}</div>
    ${musicHTML(pet)}
    <div class="vrows">
      <div><small>Egg</small><span style="color:${tierColor(egg.tier)}">${tierName(egg.tier)}</span></div>
      <div><small>Owner</small>${esc(player(ownerTag)?.name)}</div>
      <div><small>From boss</small>#${b?.id} ${esc(b ? bossName(b) : '?')}</div>
      <div><small>${when ? 'Hatched' : 'Dropped'}</small>${day(when || egg.t)}</div>
    </div><p class="note" style="text-align:center">Drag the pet to tilt it.</p>`, m => wireMusic(m, true));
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
    const egg = eggs[i], pet = egg.pet, col = tierColor(egg.tier);
    ov.classList.remove('open'); ov.style.setProperty('--hc', col + '55'); ov.style.setProperty('--hc2', col);
    $('.htop', ov).textContent = `${tierName(egg.tier)} Egg${eggs.length > 1 ? ` · ${i + 1}/${eggs.length}` : ''}`;
    $('.htext', ov).innerHTML = `<div class="sub">Tap to crack it open!</div>`;
    $('.hbtns', ov).innerHTML = '';
    const stage = $('.hstage', ov); stage.innerHTML = eggArt(egg.tier, 'big');
    const eg = $('.eggart', stage);
    await anim(eg, [{ transform: 'translateY(-60vh)' }, { transform: 'translateY(0)', offset: .75 }, { transform: 'translateY(-20px)', offset: .88 }, { transform: 'translateY(0)' }], 650, { easing: 'ease-in' });
    const rare = pet.kind === 'artist' || pet.finish || pet.size, need = rare ? 5 : 3;
    let taps = 0; const t0 = performance.now();
    await new Promise(res => {
      const loop = now => {
        const k = Math.min(1, taps / need + (now - t0) / 9000), t = now / 1000;
        eg.style.transform = `rotate(${(Math.sin(t * (14 + k * 22)) * (3 + k * 16)).toFixed(2)}deg) scale(${(1 + k * .08).toFixed(3)})`;
        eg.style.setProperty('--glow', (k * (rare ? 1 : .6)).toFixed(2));
        if (rare && k > .5) eg.style.setProperty('--tc', pet.size === 'Titanic' ? '#ff2a6a' : '#ffc93c');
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
    const headline = pet.size === 'Titanic' ? `${vname.toUpperCase()}!!` : pet.kind === 'artist' ? (vname ? `${vname} artist pet!` : 'ARTIST PET!') : vname ? `${vname}!` : 'New pet!';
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
    el.innerHTML = `<div class="row"><h2>Eggs</h2></div><div class="empty"><b>No eggs to hatch</b>Beat the boss to get eggs. You both get every egg, but each of you hatches your own pet from it.</div>`;
    return;
  }
  el.innerHTML = `<div class="row"><h2>Eggs</h2><button class="btn big" id="hatch-all">Hatch ${list.length > 1 ? 'all ' + list.length : 'it'}!</button></div>
    <div class="eggs">${list.map(e => { const b = bossById(e.boss); return `<button class="eggcard" data-egg="${e.id}" style="--tc:${tierColor(e.tier)}">${eggArt(e.tier, 'wob')}<b>${tierName(e.tier)}</b><small>from #${b?.id} ${esc(b ? (b.type === 'random' ? b.name : title(b.brawlers[0].name)) : '')}</small></button>`; }).join('')}</div>
    <p class="note">Bigger bosses drop rarer eggs. Rarer eggs mean better odds for artist pets (${Math.round(CFG.eggs.artistChanceByTier[0] * 100)}%–${Math.round(CFG.eggs.artistChanceByTier[4] * 100)}%) and variants.</p>`;
  $('#hatch-all').onclick = () => hatchFlow(list);
  $$('[data-egg]', el).forEach(b => b.onclick = () => hatchFlow([list.find(e => e.id === b.dataset.egg)]));
}

// ---------------------------------------------------------------- pets view
const PV = { owner: null, filter: 'all' };
function petsOf(tag) {
  const o = opened(tag);
  const eggs = (STATE.eggs[tag] || []).slice().reverse();
  if (tag === ME) return eggs.filter(e => o[e.id]).map(e => ({ egg: e }));
  return eggs.map(e => ({ egg: e, mystery: !o[e.id] }));   // only pets they've actually hatched (known via sync)
}
function renderPets() {
  const el = $('#v-pets');
  PV.owner = PV.owner || ME;
  const all = petsOf(PV.owner), pets = all.filter(x => !x.mystery).map(x => x.egg.pet);
  const found = new Set(pets.map(p => p.id));
  const nb = ROSTER.pets.filter(p => p.kind === 'brawler').length, na = ROSTER.pets.length - nb;
  const fb = ROSTER.pets.filter(p => p.kind === 'brawler' && found.has(p.id)).length, fa = found.size - fb;
  const variants = pets.filter(p => p.finish || p.size).length;
  const filters = { all: 'All', artist: '★ Artists', brawler: 'Brawlers', variant: 'Variants', index: '📖 Index' };
  const seg = CFG.players.map(p => `<button data-owner="${p.tag}" class="${PV.owner === p.tag ? 'on' : ''}">${p.tag === ME ? 'Mine' : esc(p.name) + "'s"}</button>`).join('');
  let body;
  if (PV.filter === 'index') {
    const card = r => `<div class="ix ${found.has(r.id) ? 'yes' : 'no'}">${petStage({ id: r.id, kind: r.kind }, { size: 'sm' })}<span>${found.has(r.id) ? esc(r.name) : '???'}</span></div>`;
    body = `<h4 class="sec">Brawler pets ${fb}/${nb}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'brawler').map(card).join('')}</div>
      <h4 class="sec">Artist pets ${fa}/${na}</h4><div class="index">${ROSTER.pets.filter(p => p.kind === 'artist').map(card).join('')}</div>`;
  } else {
    let list = all;
    if (PV.filter === 'artist') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'artist');
    if (PV.filter === 'brawler') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'brawler');
    if (PV.filter === 'variant') list = all.filter(x => !x.mystery && (x.egg.pet.finish || x.egg.pet.size));
    body = list.length ? `<div class="grid">${list.map(({ egg, mystery }) => mystery
      ? `<div class="pcard mystery" style="--tc:${tierColor(egg.tier)}">${eggArt(egg.tier, 'wob')}<b>Not hatched yet</b><small>${tierName(egg.tier)} egg</small></div>`
      : `<button class="pcard ${egg.pet.kind} ${egg.pet.finish ? 'f-' + egg.pet.finish : ''} ${egg.pet.size || ''}" data-pet="${egg.id}" style="--tc:${tierColor(egg.tier)}">${petStage(egg.pet, { tier: egg.tier, size: 'sm' })}<b>${esc(petName(egg.pet))}</b><div class="tags">${tagHTML(egg.pet)}</div></button>`).join('')}</div>`
      : `<div class="empty"><b>${PV.owner === ME ? 'No pets yet' : 'Nothing here yet'}</b>${PV.owner === ME && unopened().length ? `You have ${unopened().length} egg${unopened().length > 1 ? 's' : ''} waiting. <p><button class="btn big" data-go="eggs">Go hatch</button></p>` : 'Beat bosses to get eggs.'}</div>`;
  }
  el.innerHTML = `<div class="row"><h2>Pets</h2><div class="seg">${seg}</div></div>
    <div class="progress"><div><b>${pets.length}</b><small>pets</small></div><div><b>${fb}/${nb}</b><small>brawler pets</small></div><div><b>${fa}/${na}</b><small>artist pets</small></div><div><b>${variants}</b><small>variants</small></div></div>
    <div class="chips">${Object.entries(filters).map(([k, v]) => `<button data-f="${k}" class="${PV.filter === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${body}
    ${PV.owner !== ME ? `<p class="note">${!SYNC.url ? 'Hatch sharing isn\'t set up yet, so their eggs stay hidden.' : SYNC.ok ? 'Eggs they haven\'t hatched yet show as eggs.' : 'Couldn\'t reach hatch sharing right now, so some of their pets may still show as eggs.'}</p>` : ''}`;
  $$('[data-owner]', el).forEach(b => b.onclick = () => { PV.owner = b.dataset.owner; renderPets(); if (PV.owner !== ME) syncNow(); });
  $$('[data-f]', el).forEach(b => b.onclick = () => { PV.filter = b.dataset.f; renderPets(); });
  $$('[data-pet]', el).forEach(b => b.onclick = () => viewPet((STATE.eggs[PV.owner] || []).find(e => e.id === b.dataset.pet), PV.owner));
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
      return `<button class="lb" data-b="${b.id}"><span class="imgs">${b.brawlers.map(x => `<img src="${icon(x.id)}" alt="" loading="lazy">`).join('')}</span><div><b>#${b.id} ${esc(bossName(b))}</b><small>${sub}</small></div><span class="res ${b.status}">${res}${b.status === 'dead' ? `<br><small style="color:${tierColor(b.tier)}">+${b.eggs} 🥚</small>` : ''}</span></button>`;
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
  w.onclick = async () => { ME = await pickPlayer(); PARTNER = CFG.players.find(x => x.tag !== ME)?.tag; PV.owner = ME; setWho(); updateEggBadge(); go('boss'); renderBossInfo(); };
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
async function boot() {
  try { await load(); } catch (e) { $('#loading').textContent = 'Could not load the game data. Try again in a minute.'; console.error(e); return; }
  Arena.init();
  window.__bp = { CFG, ROSTER, STATE, GAMES, LS, petStage };
  $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 300);
  ME = LS.get('me', null);
  if (!player(ME)) ME = await pickPlayer();
  PARTNER = CFG.players.find(p => p.tag !== ME)?.tag;
  SYNC.url = (CFG.sync?.url || '').trim().replace(/\/+$/, '');
  await Promise.race([syncNow(), new Promise(r => setTimeout(r, 2500))]);   // don't hold the page if the database is slow
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setWho(); updateEggBadge();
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
}
boot();
