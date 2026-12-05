import { THREE, buildPet, buildFigure, buildEgg, makeRenderer, lights, tick } from './models.js';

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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ANIMAL_EMOJI = { cat: '🐱', dog: '🐶', frog: '🐸', bunny: '🐰', bear: '🐻', fox: '🦊', penguin: '🐧', owl: '🦉', duck: '🦆', pig: '🐷', monkey: '🐵', panda: '🐼',
  koala: '🐨', shark: '🦈', turtle: '🐢', bee: '🐝', bat: '🦇', dragon: '🐉', sheep: '🐑', lion: '🦁', tiger: '🐯', raccoon: '🦝', hedgehog: '🦔', axolotl: '🦎',
  chick: '🐤', mouse: '🐭', elephant: '🐘', giraffe: '🦒', crab: '🦀', octopus: '🐙', unicorn: '🦄', capybara: '🦫' };
const TYPE_LABEL = { rival: 'Rival', random: 'Random', team: 'Rival Team' };

let CFG, POOLS, STATE, GAMES, GBY, ME, PARTNER;

// ---------------------------------------------------------------- data
async function getJSON(url, bust) {
  const r = await fetch(url + (bust ? `?t=${Date.now()}` : ''), { cache: bust ? 'no-store' : 'default' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function load() {
  [CFG, POOLS, STATE, GAMES] = await Promise.all([getJSON('config.json', true), getJSON('pools.json', true),
    getJSON('state/game.json', true), getJSON('state/games.json', true)]);
  POOLS.brawlersBy = Object.fromEntries(POOLS.brawlers.map(b => [b.id, b]));
  POOLS.artistsBy = Object.fromEntries(POOLS.artists.map(a => [a.key, a]));
  POOLS.animalsBy = Object.fromEntries(POOLS.animals.map(a => [a.key, a]));
  GBY = Object.fromEntries(GAMES.map(g => [g.t, g]));
}
const tierName = t => CFG.tiers[t];
const tierColor = t => CFG.tierColors[t];
const player = tag => CFG.players.find(p => p.tag === tag);
const playerByKey = k => CFG.players.find(p => p.key === k);
const bossById = id => STATE.bosses.find(b => b.id === id);
const kitFor = id => POOLS.brawlersBy[id]?.kit;
function petBaseName(pet) {
  return pet.kind === 'artist' ? (POOLS.artistsBy[pet.base]?.name || pet.base) : title(POOLS.brawlersBy[pet.base]?.name || '???');
}
const animalName = pet => POOLS.animalsBy[pet.animal]?.name || pet.animal;
const petName = pet => `${petBaseName(pet)}-${animalName(pet)}`;
const petTags = pet => [pet.kind === 'artist' ? 'artist' : null, pet.finish, pet.size].filter(Boolean);
function tagHTML(pet) {
  return petTags(pet).map(t => `<span class="tag ${t}">${t === 'artist' ? '★ Artist' : t}</span>`).join('');
}
const opened = tag => LS.get('opened_' + tag, {});
function myEggs() { return (STATE.eggs[ME] || []); }
function unopened() { const o = opened(ME); return myEggs().filter(e => !o[e.id]); }
function timeLeft(ms) {
  if (ms <= 0) return 'time up';
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m ${Math.floor(ms % 60e3 / 1000)}s`;
}
const ago = t => { const d = (Date.now() - new Date(t)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : `${Math.floor(d)} days ago`; };
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ---------------------------------------------------------------- tween engine (shared)
const SPEEDS = [1, 2, 4, 8];
const RP = { speed: 1, skip: false, running: false };
const tweens = [];
function tween(ms, fn, ease = e => e) {
  return new Promise(res => {
    if (RP.skip) { fn(1); return res(); }
    tweens.push({ t0: performance.now(), dur: ms / RP.speed, fn, ease, res });
  });
}
function wait(ms) { if (RP.skip) return Promise.resolve(); return new Promise(r => setTimeout(r, ms / RP.speed)); }
function runTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; const p = Math.min(1, (now - tw.t0) / tw.dur);
    tw.fn(tw.ease(p));
    if (p >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}
function flushTweens() { while (tweens.length) { const tw = tweens.pop(); tw.fn(1); tw.res(); } }
const easeOut = p => 1 - (1 - p) ** 3, easeIn = p => p * p, back = p => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;

// ---------------------------------------------------------------- arena
class Arena {
  constructor(canvas) {
    this.canvas = canvas; this.r = makeRenderer(canvas);
    this.scene = new THREE.Scene(); lights(this.scene);
    this.cam = new THREE.PerspectiveCamera(38, 1, .1, 100);
    this.cam.position.set(0, 3.1, 8.6); this.cam.lookAt(0, 1.35, 0);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.4, .3, 28), new THREE.MeshStandardMaterial({ color: '#3d3380', flatShading: true, roughness: .9 }));
    floor.position.y = -.15; this.scene.add(floor);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, .07, 6, 40), new THREE.MeshBasicMaterial({ color: '#7a6bff' }));
    ring.rotation.x = Math.PI / 2; this.scene.add(ring);
    for (let i = 0; i < 9; i++) { // rocks
      const a = i / 9 * Math.PI * 2 + .3; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(.25 + (i % 3) * .12, 0), new THREE.MeshStandardMaterial({ color: '#5a4fa0', flatShading: true }));
      m.position.set(Math.cos(a) * 4.6, .1, Math.sin(a) * 4.6 - .4); this.scene.add(m);
    }
    this.bossG = new THREE.Group(); this.bossG.position.set(0, 0, -.8); this.scene.add(this.bossG);
    this.allyG = new THREE.Group(); this.scene.add(this.allyG);
    this.fxG = new THREE.Group(); this.scene.add(this.fxG);
    this.allyCache = new Map(); this.allies = [];
    this.bosses = []; this.hitFlash = 0; this.visible = true;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = now => { requestAnimationFrame(loop); if (!this.visible || document.hidden) return; runTweens(now); this.frame(now / 1000); };
    requestAnimationFrame(loop);
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.position.z = w / h < .8 ? 10.2 : 8.6;
    this.cam.updateProjectionMatrix();
  }
  frame(t) {
    this.bosses.forEach((b, i) => { if (!b.userData.busy) b.userData.pivot.position.y = Math.sin(t * 2 + i) * .05; b.userData.pivot.rotation.y = Math.sin(t * .7 + i) * .12; });
    this.allies.forEach((a, i) => { if (!a.userData.busy) a.userData.pivot.position.y = Math.abs(Math.sin(t * 3 + i * 1.3)) * .06; });
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - .06);
      this.bosses.forEach(b => b.userData.ctx.mats.forEach(m => { if (!m.userData.keep) { m.emissive.set('#ffffff'); m.emissiveIntensity = this.hitFlash; } }));
    }
    tick(this.scene, t);
    this.r.render(this.scene, this.cam);
  }
  clear(g) { while (g.children.length) g.remove(g.children[0]); }
  setBoss(boss) {
    this.clear(this.bossG); this.clear(this.fxG); this.bosses = [];
    if (!boss) return;
    const n = boss.brawlers.length;
    boss.brawlers.forEach((b, i) => {
      const f = buildFigure(kitFor(b.id), { angry: true });
      const s = n === 1 ? 2.1 : 1.45; f.scale.setScalar(s);
      f.position.set(n === 1 ? 0 : (i - 1) * 1.9, 0, n === 1 ? 0 : (i === 1 ? -.4 : 0));
      this.bossG.add(f); this.bosses.push(f);
    });
    this.bossG.scale.setScalar(1); this.bossG.rotation.set(0, 0, 0); this.bossG.position.set(0, 0, -.8);
    this.bossG.visible = true;
  }
  setAllies(players) {
    this.clear(this.allyG); this.allies = [];
    const pos = [[-1.55, 0, 2.5], [0, 0, 3.0], [1.55, 0, 2.5]];
    players.forEach((p, i) => {
      const key = p.b + ':' + i;
      let f = this.allyCache.get(key);
      if (!f) { f = buildFigure(kitFor(p.b)); f.scale.setScalar(.72); this.allyCache.set(key, f); }
      f.position.set(...pos[i]); f.rotation.y = Math.PI + (i - 1) * -.55 + .25; f.userData.busy = false;
      this.allyG.add(f); this.allies.push(f);
    });
  }
  screen(v) {
    const p = v.clone().project(this.cam);
    return { x: (p.x + 1) / 2 * this.canvas.clientWidth, y: (1 - p.y) / 2 * this.canvas.clientHeight };
  }
  bossPoint(i = 0) {
    const b = this.bosses[Math.min(i, this.bosses.length - 1)] || this.bossG;
    const v = new THREE.Vector3(); b.getWorldPosition(v); v.y += (this.bosses.length === 1 ? 2.3 : 1.7); return v;
  }
  async attack(i, color, crit) {
    const a = this.allies[i]; if (!a) return;
    const target = this.bossPoint(Math.floor(Math.random() * this.bosses.length));
    a.userData.busy = true;
    const p0 = a.position.clone(); const toward = target.clone().sub(p0).setY(0).normalize().multiplyScalar(.4);
    await tween(140, p => { a.position.copy(p0).addScaledVector(toward, p); a.userData.pivot.position.y = Math.sin(p * Math.PI) * .35; });
    const start = a.position.clone(); start.y += .9;
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(crit ? .22 : .14, 1), new THREE.MeshBasicMaterial({ color }));
    this.fxG.add(ball);
    await tween(230, p => { ball.position.lerpVectors(start, target, p); ball.position.y += Math.sin(p * Math.PI) * 1.0; });
    this.fxG.remove(ball); ball.geometry.dispose();
    this.burst(target, crit ? '#ffc93c' : color, crit ? 14 : 6);
    this.hitFlash = crit ? 1 : .6;
    this.bosses.forEach(b => { b.userData.busy = true; });
    tween(220, p => this.bosses.forEach(b => { b.userData.pivot.position.z = -Math.sin(p * Math.PI) * (crit ? .35 : .15); })).then(() => this.bosses.forEach(b => b.userData.busy = false));
    tween(160, p => { a.position.copy(start.setY(0)).addScaledVector(toward, -p); a.userData.pivot.position.y = 0; }).then(() => { a.position.copy(p0); a.userData.busy = false; });
    return target;
  }
  burst(at, color, n) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true });
    const parts = [...Array(n)].map(() => {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(.08, 0), m); s.position.copy(at);
      s.userData.v = new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 2.5, (Math.random() - .5) * 3); this.fxG.add(s); return s;
    });
    tween(500, p => { parts.forEach(s => { s.position.addScaledVector(s.userData.v, .016 * 1); s.userData.v.y -= .08; s.scale.setScalar(1 - p); }); m.opacity = 1 - p; })
      .then(() => parts.forEach(s => { this.fxG.remove(s); s.geometry.dispose(); }));
  }
  async intro() {
    this.bossG.scale.setScalar(.01);
    await tween(700, p => this.bossG.scale.setScalar(Math.max(.01, back(p))));
  }
  async death() {
    this.bosses.forEach(b => b.userData.busy = true);
    await tween(700, p => this.bosses.forEach(b => { b.rotation.x = -p * Math.PI / 2; b.position.y = Math.sin(p * Math.PI) * .4; }), easeIn);
    this.burst(new THREE.Vector3(0, 1, -.8), '#ffffff', 24);
    await tween(400, p => this.bossG.scale.setScalar(1 - p));
    this.bossG.visible = false;
  }
  async escape() {
    this.bosses.forEach(b => b.userData.busy = true);
    await tween(300, p => this.bosses.forEach(b => { b.rotation.y = p * Math.PI * .5; }));
    await tween(1100, p => { this.bossG.position.x = p * 9; this.bosses.forEach(b => b.userData.pivot.position.y = Math.abs(Math.sin(p * 30)) * .25); }, easeIn);
    this.bossG.visible = false;
  }
  async dropEggs(n, color) {
    const eggs = [...Array(n)].map((_, i) => { const e = buildEgg(color, { glow: .35 }); e.position.set((i - (n - 1) / 2) * 1.3, 6, .9); e.scale.setScalar(1.1); this.fxG.add(e); return e; });
    await tween(700, p => eggs.forEach(e => { e.position.y = 6 * (1 - p) ** 2 - (p > .8 ? Math.sin((p - .8) * 5 * Math.PI) * .3 : 0); e.rotation.y = p * 4; }), e => e);
    eggs.forEach(e => e.position.y = 0);
    this.burst(new THREE.Vector3(0, .4, -.6), color, 16);
  }
}

// ---------------------------------------------------------------- HUD
const HUD = {
  boss: null, dealt: 0,
  set(boss, dealt) {
    this.boss = boss; this.dealt = dealt;
    const t = boss ? boss.tier : 0;
    $('#b-tier').textContent = boss ? tierName(t) : '';
    $('#b-tier').style.setProperty('--tc', tierColor(t));
    $('#b-type').textContent = boss ? `${TYPE_LABEL[boss.type]} · #${boss.id}` : '';
    $('#b-name').textContent = boss ? (boss.type === 'random' ? boss.name : boss.type === 'team' ? boss.brawlers.map(b => title(b.name)).join(' · ') : title(boss.name)) : 'No boss yet';
    this.hp(dealt, true); this.timer();
  },
  hp(dealt, instant) {
    const b = this.boss; if (!b) return;
    this.dealt = dealt;
    const left = Math.max(0, b.hp - dealt), f = left / b.hp * 100;
    const fill = $('#hp-fill'), ghost = $('#hp-ghost');
    if (instant) { fill.style.transition = ghost.style.transition = 'none'; requestAnimationFrame(() => { fill.style.transition = ghost.style.transition = ''; }); }
    fill.style.width = f + '%'; ghost.style.width = f + '%';
    $('#hp-text').textContent = `${fmt(left)} / ${fmt(b.hp)} HP`;
    if (!instant) { const hp = $('.hp'); hp.classList.remove('hpflash'); void hp.offsetWidth; hp.classList.add('hpflash'); }
  },
  timer() {
    const b = this.boss, el = $('#b-timer');
    if (!b) { el.textContent = ''; return; }
    if (RP.running) { el.textContent = ''; el.hidden = true; return; }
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
function gameCard(g, hit) {
  const el = $('#gamecard');
  if (!g) { el.hidden = true; return; }
  const res = { v: 'Victory', l: 'Defeat', d: 'Draw' }[g.r];
  const parts = Object.fromEntries((hit?.p || []).map(p => [p[0], p]));
  el.innerHTML = `<div class="gc-top"><b class="${g.r}">${res}</b><span>${esc(title(g.mode?.replace(/([A-Z])/g, ' $1')))} · ${esc(g.map || '')}</span><span>${day(g.t)}</span></div>
    <div class="gc-row">${g.p.map(p => {
      const who = p.w === 'R' ? 'Random' : playerByKey(p.w)?.name;
      return `<div class="gc-p"><img src="${icon(p.b)}" alt=""><div><b>${esc(who)}</b>${esc(title(p.bn))}</div><span class="gl gl-${p.g || '?'}">${p.g || '?'}</span></div>`;
    }).join('')}</div>`;
  el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}

// ---------------------------------------------------------------- boss view
let arena;
function currentBoss() { return STATE.bosses[STATE.bosses.length - 1] || null; }
function lastGame() { return GAMES[GAMES.length - 1]; }
function allyPlayers(g) { return (g?.p || []).slice(0, 3); }

function showBossState() {
  const b = currentBoss();
  arena.setBoss(b); arena.bossG.visible = !!b;
  const g = b?.hits?.length ? GBY[b.hits[b.hits.length - 1].t] : lastGame();
  arena.setAllies(allyPlayers(g));
  HUD.set(b, b ? b.dealt : 0);
  gameCard(null);
  renderBossInfo();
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
  let status;
  if (b.status === 'waiting') status = `<p class="note">This boss shows up with your next ranked game. Beat it for <b>${eggs}</b>.</p>`;
  else status = `<div class="stats"><div><b>${n}</b><small>games so far</small></div><div><b>${fmt(per)}</b><small>dmg per game</small></div><div><b>~${need}</b><small>avg games left</small></div></div>
    <p class="note">Reward: <b>${eggs}</b> for each of you. Wins hit 1.4× harder, S grades crit.</p>`;
  const hits = b.hits.slice(-15).reverse().map(h => {
    const g = GBY[h.t]; if (!g) return '';
    return `<div class="hit"><span class="r ${g.r}"></span>${g.p.map(p => `<img src="${icon(p.b)}" alt="" loading="lazy">`).join('')}<span class="m">${esc(g.map || '')}</span><b>${h.p.some(p => p[2]) ? '💥 ' : ''}${fmt(h.d)}</b></div>`;
  }).join('');
  el.innerHTML = `<h3>${esc(TYPE_LABEL[b.type])}: ${esc(b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · '))}</h3>
    <div class="facts">${factsHTML(b)}</div>${status}
    ${hits ? `<h4 class="sec">Recent hits</h4><div class="hits">${hits}</div>` : ''}
    ${unopened().length ? `<p style="text-align:center;margin:14px 0 2px"><button class="btn big" data-go="eggs">Hatch ${unopened().length} egg${unopened().length > 1 ? 's' : ''}!</button></p>` : ''}`;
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
async function replay(segs) {
  const total = segs.reduce((s, x) => s + x.hits.length, 0);
  RP.running = true; RP.skip = false;
  RP.speed = total > 40 ? 8 : total > 20 ? 4 : total > 8 ? 2 : 1;
  $('#rp-speed').textContent = RP.speed + '×';
  $('#replaybar').hidden = false;
  let done = 0, newEggs = 0;
  const totalEl = document.createElement('div'); totalEl.className = 'total'; $('#fx').appendChild(totalEl);
  for (const seg of segs) {
    const b = seg.boss;
    arena.setBoss(b);
    let dealt = seg.before; HUD.set(b, dealt);
    if (seg.fresh) { const sp = RP.speed; RP.speed = 1; await arena.intro(); await banner(`NEW BOSS!<small>${tierName(b.tier)} ${TYPE_LABEL[b.type]}</small>`, tierColor(b.tier), 1300); RP.speed = sp; }
    let run = 0;
    for (const h of seg.hits) {
      const g = GBY[h.t];
      $('#rp-count').textContent = `Game ${++done} of ${total}`;
      gameCard(g, h); arena.setAllies(allyPlayers(g));
      for (let i = 0; i < h.p.length; i++) {
        const [w, d, c] = h.p[i];
        const col = w === 'R' ? '#ffffff' : playerByKey(w)?.color || '#fff';
        const pt = await arena.attack(i, col, !!c);
        dealt += d; run += d; HUD.hp(dealt);
        totalEl.textContent = `−${fmt(run)}`;
        if (pt && !RP.skip) {
          const s = arena.screen(pt);
          floatText(s.x + (Math.random() - .5) * 40, s.y, fmt(d), c ? 'crit' : d < CFG.damage.perGame * .2 ? 'chip' : '');
          if (c) { const a = $('.arena'); a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); }
        }
        await wait(90);
      }
      await wait(380);
    }
    if (RP.skip) { dealt = seg.before + seg.hits.reduce((s, h) => s + h.d, 0); HUD.hp(dealt, true); }
    RP.skip = false;
    const sp = RP.speed; RP.speed = 1;  // big moments always play at normal speed
    if (b.status === 'dead' && seg.hits.length && seg.hits[seg.hits.length - 1] === b.hits[b.hits.length - 1]) {
      gameCard(null);
      await arena.death();
      await banner(`DEFEATED!<small>${esc(b.type === 'random' ? b.name : title(b.name))} went down in ${b.hits.length} games</small>`, '#5fe39a', 1500);
      await arena.dropEggs(b.eggs, tierColor(b.tier));
      newEggs += b.eggs;
      await banner(`+${b.eggs} ${tierName(b.tier)} egg${b.eggs > 1 ? 's' : ''}!<small>for both of you</small>`, tierColor(b.tier), 1600);
    } else if (b.status === 'escaped' && seg.ended) {
      gameCard(null);
      await banner(`ESCAPED!<small>${Math.round(Math.min(1, b.dealt / b.hp) * 100)}% damage done. No worries, the next boss is coming.</small>`, '#a59fcf', 1600);
      await arena.escape();
    }
    RP.speed = sp;
  }
  totalEl.remove();
  $('#replaybar').hidden = true; gameCard(null);
  RP.running = false; RP.speed = 1;
  markSeen();
  const cur = currentBoss();
  if (cur && cur.status === 'waiting' && segs.length) { showBossState(); await arena.intro(); await banner(`NEXT BOSS<small>${tierName(cur.tier)} ${TYPE_LABEL[cur.type]}: arrives with your next game</small>`, tierColor(cur.tier), 1800); }
  showBossState(); updateEggBadge();
  if (newEggs && unopened().length) setTimeout(() => go('eggs'), 400);
}
$('#rp-skip').onclick = () => { RP.skip = true; flushTweens(); };
$('#rp-speed').onclick = () => { RP.speed = SPEEDS[(SPEEDS.indexOf(RP.speed) + 1) % SPEEDS.length]; $('#rp-speed').textContent = RP.speed + '×'; };

// ---------------------------------------------------------------- thumbnails (one offscreen renderer)
const Thumbs = {
  cache: new Map(), queue: [], busy: false,
  init() {
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 220;
    this.r = makeRenderer(this.canvas, 1); this.r.setSize(220, 220, false);
    this.scene = new THREE.Scene(); lights(this.scene);
    this.cam = new THREE.PerspectiveCamera(32, 1, .1, 50);
  },
  key: pet => JSON.stringify(pet),
  get(pet, cb) {
    const k = this.key(pet);
    if (this.cache.has(k)) return cb(this.cache.get(k));
    this.queue.push({ pet, k, cb }); this.pump();
  },
  pump() {
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    setTimeout(() => {
      const { pet, k, cb } = this.queue.shift();
      if (!this.r) this.init();
      const m = buildPet({ ...pet, size: null }, POOLS); m.rotation.y = -.55;
      this.scene.add(m); tick(m, 1.3);
      const h = m.userData.height;
      this.cam.position.set(0, h * .6, h * 1.55 + .45); this.cam.lookAt(0, h * .47, 0);
      this.r.render(this.scene, this.cam);
      const url = this.canvas.toDataURL('image/png');
      this.scene.remove(m); disposeObj(m);
      this.cache.set(k, url); cb(url);
      this.busy = false; this.pump();
    }, 0);
  },
};
function disposeObj(o) { o.userData?.ctx?.mats.forEach(m => m.dispose()); o.traverse(x => { if (x.material?.map) { x.material.map.dispose(); x.material.dispose(); } }); }

// small 3D stage for viewer + hatch
class Stage {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.r = makeRenderer(canvas);
    this.scene = new THREE.Scene(); lights(this.scene);
    this.cam = new THREE.PerspectiveCamera(34, 1, .1, 60);
    this.obj = null; this.spin = opts.spin ?? .6; this.rotY = -.4; this.drag = null; this.alive = true; this.extra = null;
    const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); };
    this.ro = new ResizeObserver(resize); this.ro.observe(canvas); resize();
    if (opts.drag) {
      canvas.addEventListener('pointerdown', e => { this.drag = { x: e.clientX, r: this.rotY }; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', e => { if (this.drag) this.rotY = this.drag.r + (e.clientX - this.drag.x) * .012; });
      canvas.addEventListener('pointerup', () => { this.drag = null; });
    }
    const loop = now => { if (!this.alive) return; requestAnimationFrame(loop); runTweens(now); this.frame(now / 1000); };
    requestAnimationFrame(loop);
  }
  set(obj, frame) {
    if (this.obj) { this.scene.remove(this.obj); disposeObj(this.obj); }
    this.obj = obj; if (!obj) return;
    this.scene.add(obj);
    const h = frame ?? obj.userData.height ?? 1.5;
    this.cam.position.set(0, h * .62, h * 1.75 + .5); this.cam.lookAt(0, h * .45, 0);
  }
  frame(t) {
    if (this.obj) { if (!this.drag) this.rotY += this.spin * .016; this.obj.rotation.y = this.rotY; tick(this.obj, t); }
    this.extra?.(t);
    this.r.render(this.scene, this.cam);
  }
  destroy() { this.alive = false; this.ro.disconnect(); if (this.obj) disposeObj(this.obj); this.r.dispose(); }
}

// ---------------------------------------------------------------- music
function musicHTML(pet) {
  if (pet.kind !== 'artist') return '';
  const a = POOLS.artistsBy[pet.base];
  if (!a) return '';
  if (!a.song) return `<div class="music"><a class="btn" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://soundcloud.com/search?q=${encodeURIComponent(a.name)}">Find ${esc(a.name)} on SoundCloud ↗</a></div>`;
  return `<div class="music" data-song="${esc(a.song)}"><button class="playbtn">▶ Play ${esc(a.name)}</button></div>`;
}
function wireMusic(root) {
  const m = $('.music[data-song]', root); if (!m) return;
  $('.playbtn', m).onclick = () => {
    const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(m.dataset.song)}&auto_play=true&visual=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&color=%23ff5500`;
    m.innerHTML = `<iframe allow="autoplay; encrypted-media" src="${src}" title="SoundCloud player"></iframe>`;
  };
}

// ---------------------------------------------------------------- modal
let modalStage = null;
function openModal(html, onOpen) {
  const m = $('#modal'); m.innerHTML = `<div class="sheet"><button class="x" aria-label="Close">✕</button>${html}</div>`; m.hidden = false;
  $('.x', m).onclick = closeModal; m.onclick = e => { if (e.target === m) closeModal(); };
  onOpen?.(m);
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; if (modalStage) { modalStage.destroy(); modalStage = null; } }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function viewPet(egg, ownerTag) {
  const pet = egg.pet, b = bossById(egg.boss);
  const made = pet.kind === 'artist' ? `${petBaseName(pet)} (artist) × ${animalName(pet)}` : `${petBaseName(pet)} × ${animalName(pet)}`;
  const when = opened(ownerTag)[egg.id];
  openModal(`<div class="viewer"><canvas></canvas></div>
    <div class="vname">${esc(petName(pet))}</div><div class="vsub">${esc(made)}</div><div class="tags" style="margin-top:6px">${tagHTML(pet)}</div>
    ${musicHTML(pet)}
    <div class="vrows">
      <div><small>Egg</small><span style="color:${tierColor(egg.tier)}">${tierName(egg.tier)}</span></div>
      <div><small>Owner</small>${esc(player(ownerTag)?.name)}</div>
      <div><small>From boss</small>#${b?.id} ${esc(b ? (b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · ')) : '?')}</div>
      <div><small>${when ? 'Hatched' : 'Dropped'}</small>${day(when ? when : egg.t)}</div>
    </div><p class="note" style="text-align:center">Drag to spin.</p>`, m => {
    modalStage = new Stage($('canvas', m), { drag: true, spin: .5 });
    const obj = buildPet(pet, POOLS); modalStage.set(obj, Math.max(1.6, obj.userData.height));
    wireMusic(m);
  });
}

// ---------------------------------------------------------------- hatching
async function hatchFlow(eggs) {
  const ov = document.createElement('div'); ov.className = 'hatch';
  ov.innerHTML = `<div class="rays"></div><canvas></canvas><div class="htop"></div><div class="htext"></div><div class="hbtns"></div>`;
  document.body.appendChild(ov);
  const stage = new Stage($('canvas', ov), { spin: 0 });
  const prevRP = { ...RP }; RP.skip = false; RP.speed = 1;
  let i = 0;
  const next = async () => {
    const egg = eggs[i]; const pet = egg.pet; const col = tierColor(egg.tier);
    ov.classList.remove('open'); ov.style.setProperty('--hc', col + '55'); ov.style.setProperty('--hc2', col);
    $('.htop', ov).textContent = `${tierName(egg.tier)} Egg${eggs.length > 1 ? ` · ${i + 1}/${eggs.length}` : ''}`;
    $('.htext', ov).innerHTML = `<div class="sub">Tap to crack it open!</div>`;
    $('.hbtns', ov).innerHTML = '';
    const eg = buildEgg(col, { glow: .25 }); stage.set(eg, 1.6); stage.rotY = 0; stage.spin = 0;
    const rare = pet.kind === 'artist' || pet.finish || pet.size;
    let taps = 0, cracked = false;
    await tween(500, p => { eg.position.y = 3 * (1 - p) ** 2; }, e => e);
    const need = rare ? 5 : 3;
    await new Promise(res => {
      const t0 = performance.now();
      stage.extra = t => {
        const k = Math.min(1, taps / need + (performance.now() - t0) / 9000);
        eg.rotation.z = Math.sin(t * (14 + k * 20)) * (.06 + k * .25);
        eg.userData.mat.emissiveIntensity = .2 + k * (rare ? 1.2 : .7) + Math.sin(t * 20) * .05 * k;
        if (rare && k > .5) eg.userData.mat.emissive.set(pet.size === 'Titanic' ? '#ff2a6a' : '#ffc93c');
        if (k >= 1 && !cracked) { cracked = true; res(); }
      };
      ov.onclick = () => { taps++; const s = 1 + .12; tween(120, p => eg.scale.setScalar(s - .12 * p)); };
    });
    ov.onclick = null; stage.extra = null;
    const fl = document.createElement('div'); fl.className = 'flash'; document.body.appendChild(fl); setTimeout(() => fl.remove(), 800);
    const opens = opened(ME); opens[egg.id] = new Date().toISOString(); LS.set('opened_' + ME, opens); updateEggBadge();
    const obj = buildPet(pet, POOLS);
    stage.set(obj, Math.max(1.7, obj.userData.height)); stage.spin = .7; stage.rotY = 0;
    ov.classList.add('open');
    await tween(600, p => obj.scale.setScalar(Math.max(.01, back(p))));
    const headline = pet.size === 'Titanic' ? 'TITANIC!!' : pet.kind === 'artist' ? 'ARTIST PET!' : pet.finish || pet.size ? `${pet.finish || pet.size}!` : 'New pet!';
    $('.htext', ov).innerHTML = `<div class="sub">${headline}</div><div class="lilita">${esc(petName(pet))}</div><div class="tags">${tagHTML(pet)}</div>`;
    const btns = $('.hbtns', ov);
    if (pet.kind === 'artist' && POOLS.artistsBy[pet.base]?.song) {
      const pb = document.createElement('button'); pb.className = 'btn'; pb.textContent = '▶ Song';
      pb.onclick = () => { closeHatch(); viewPet(egg, ME); setTimeout(() => $('#modal .playbtn')?.click(), 50); };
      btns.appendChild(pb);
    }
    const nb = document.createElement('button'); nb.className = 'btn big';
    nb.textContent = i < eggs.length - 1 ? `Next egg (${eggs.length - i - 1})` : 'Done';
    nb.onclick = () => { i++; if (i < eggs.length) next(); else { closeHatch(); go('pets'); } };
    btns.appendChild(nb);
  };
  const closeHatch = () => { stage.destroy(); ov.remove(); Object.assign(RP, { skip: false, speed: prevRP.speed }); renderEggs(); renderBossInfo(); };
  next();
}

// ---------------------------------------------------------------- eggs view
function updateEggBadge() { const n = unopened().length; const e = $('#eggcount'); e.hidden = !n; e.textContent = n; }
function renderEggs() {
  const el = $('#v-eggs'), list = unopened();
  if (!list.length) {
    el.innerHTML = `<div class="row"><h2>Eggs</h2></div><div class="empty"><b>No eggs to hatch</b>Beat the boss to get eggs. Every win, both of you get the same eggs, but each of you hatches your own pets.</div>`;
    return;
  }
  el.innerHTML = `<div class="row"><h2>Eggs</h2><button class="btn big" id="hatch-all">Hatch ${list.length > 1 ? 'all ' + list.length : 'it'}!</button></div>
    <div class="eggs">${list.map(e => { const b = bossById(e.boss); return `<button class="eggcard" data-egg="${e.id}" style="--tc:${tierColor(e.tier)}"><div class="eggicon"></div><b>${tierName(e.tier)}</b><small>from #${b?.id} ${esc(b ? (b.type === 'random' ? b.name : title(b.brawlers[0].name)) : '')}</small></button>`; }).join('')}</div>
    <p class="note">Bigger bosses drop rarer eggs. Rarer eggs mean better odds for artist pets (${Math.round(CFG.eggs.artistChanceByTier[0] * 100)}%–${Math.round(CFG.eggs.artistChanceByTier[4] * 100)}%) and variants.</p>`;
  $('#hatch-all').onclick = () => hatchFlow(list);
  $$('[data-egg]', el).forEach(b => b.onclick = () => hatchFlow([list.find(e => e.id === b.dataset.egg)]));
}

// ---------------------------------------------------------------- pets view
const PV = { owner: null, filter: 'all' };
function petsOf(tag) {
  const own = tag === ME, o = opened(tag), cutoff = Date.now() - CFG.eggs.partnerSpoilerHours * 3600e3;
  const eggs = (STATE.eggs[tag] || []).slice().reverse();
  if (own) return eggs.filter(e => o[e.id]).map(e => ({ egg: e }));
  return eggs.map(e => ({ egg: e, mystery: new Date(e.t) > cutoff && !o[e.id] }));
}
function renderPets() {
  const el = $('#v-pets');
  PV.owner = PV.owner || ME;
  const all = petsOf(PV.owner), shown = all.filter(x => !x.mystery), pets = shown.map(x => x.egg.pet);
  const bset = new Set(pets.filter(p => p.kind === 'brawler').map(p => p.base)), aset = new Set(pets.filter(p => p.kind === 'artist').map(p => p.base));
  const anset = new Set(pets.map(p => p.animal));
  const variants = pets.filter(p => p.finish || p.size).length;
  const filters = { all: 'All', artist: '★ Artists', brawler: 'Brawlers', variant: 'Variants', index: '📖 Index' };
  const seg = CFG.players.map(p => `<button data-owner="${p.tag}" class="${PV.owner === p.tag ? 'on' : ''}">${p.tag === ME ? 'Mine' : esc(p.name) + "'s"}</button>`).join('');
  let body;
  if (PV.filter === 'index') body = indexHTML(bset, aset, anset, pets);
  else {
    let list = all;
    if (PV.filter === 'artist') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'artist');
    if (PV.filter === 'brawler') list = all.filter(x => !x.mystery && x.egg.pet.kind === 'brawler');
    if (PV.filter === 'variant') list = all.filter(x => !x.mystery && (x.egg.pet.finish || x.egg.pet.size));
    body = list.length ? `<div class="grid">${list.map(({ egg, mystery }) => mystery
      ? `<div class="pcard mystery" style="--tc:${tierColor(egg.tier)}"><span class="tierdot"></span><div class="ph">🥚</div><b>Not hatched yet</b><small>${tierName(egg.tier)} egg</small></div>`
      : `<button class="pcard ${egg.pet.kind} ${egg.pet.size || ''}" data-pet="${egg.id}" style="--tc:${tierColor(egg.tier)}"><span class="tierdot"></span><div class="ph" data-th="${egg.id}">…</div><b>${esc(petName(egg.pet))}</b><div class="tags">${tagHTML(egg.pet)}</div></button>`).join('')}</div>`
      : `<div class="empty"><b>${PV.owner === ME ? 'No pets yet' : 'Nothing here yet'}</b>${PV.owner === ME && unopened().length ? `You have ${unopened().length} egg${unopened().length > 1 ? 's' : ''} waiting. <p><button class="btn big" data-go="eggs">Go hatch</button></p>` : 'Beat bosses to get eggs.'}</div>`;
  }
  el.innerHTML = `<div class="row"><h2>Pets</h2><div class="seg">${seg}</div></div>
    <div class="progress"><div><b>${pets.length}</b><small>pets</small></div><div><b>${bset.size}/${POOLS.brawlers.length}</b><small>brawlers</small></div><div><b>${aset.size}/${POOLS.artists.length}</b><small>artists</small></div><div><b>${variants}</b><small>variants</small></div></div>
    <div class="chips">${Object.entries(filters).map(([k, v]) => `<button data-f="${k}" class="${PV.filter === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${body}
    ${PV.owner !== ME ? `<p class="note">Their newest pets stay hidden as eggs for ${CFG.eggs.partnerSpoilerHours}h, or until they hatch them on this device, so they get to see them first.</p>` : ''}`;
  $$('[data-owner]', el).forEach(b => b.onclick = () => { PV.owner = b.dataset.owner; renderPets(); });
  $$('[data-f]', el).forEach(b => b.onclick = () => { PV.filter = b.dataset.f; renderPets(); });
  $$('[data-pet]', el).forEach(b => b.onclick = () => viewPet((STATE.eggs[PV.owner] || []).find(e => e.id === b.dataset.pet), PV.owner));
  const eggsBy = Object.fromEntries((STATE.eggs[PV.owner] || []).map(e => [e.id, e]));
  $$('[data-th]', el).forEach(ph => Thumbs.get(eggsBy[ph.dataset.th].pet, url => { ph.outerHTML = `<img class="th" src="${url}" alt="">`; }));
}
function indexHTML(bset, aset, anset, pets) {
  const fin = Object.keys(CFG.eggs.finishes), sizes = Object.keys(CFG.eggs.sizes);
  const has = v => pets.some(p => p.finish === v || p.size === v);
  return `<h4 class="sec">Artists ${aset.size}/${POOLS.artists.length}</h4><div class="index">${POOLS.artists.map(a => `<div class="ix ${aset.has(a.key) ? 'yes' : 'no'}"><div class="an" style="font-size:20px;color:${a.look.c[1]}">${esc(a.look.s)}</div><span>${esc(aset.has(a.key) ? a.name : '???')}</span></div>`).join('')}</div>
    <h4 class="sec">Animals ${anset.size}/${POOLS.animals.length}</h4><div class="index">${POOLS.animals.map(a => `<div class="ix ${anset.has(a.key) ? 'yes' : 'no'}"><div class="an">${ANIMAL_EMOJI[a.key] || '🐾'}</div><span>${esc(a.name)}</span></div>`).join('')}</div>
    <h4 class="sec">Variants</h4><div class="tags" style="justify-content:flex-start">${[...fin, ...sizes].map(v => `<span class="tag ${has(v) ? v : ''}" style="${has(v) ? '' : 'opacity:.35'}">${v}</span>`).join('')}</div>
    <h4 class="sec">Brawlers ${bset.size}/${POOLS.brawlers.length}</h4><div class="index">${POOLS.brawlers.map(b => `<div class="ix ${bset.has(b.id) ? 'yes' : 'no'}"><img src="${icon(b.id)}" alt="" loading="lazy"><span>${esc(title(b.name))}</span></div>`).join('')}</div>`;
}

// ---------------------------------------------------------------- history view
function renderLog() {
  const el = $('#v-log'), bs = STATE.bosses.slice().reverse();
  const done = STATE.bosses.filter(b => b.status === 'dead' || b.status === 'escaped'), beat = done.filter(b => b.status === 'dead');
  el.innerHTML = `<div class="row"><h2>Boss history</h2></div>
    <div class="stats" style="margin:0 0 12px"><div><b>${beat.length}</b><small>beaten</small></div><div><b>${done.length - beat.length}</b><small>escaped</small></div><div><b>${(STATE.eggs[ME] || []).length}</b><small>eggs each</small></div></div>
    <div class="log">${bs.map(b => {
      const pct = Math.round(Math.min(1, b.dealt / b.hp) * 100);
      const res = { dead: 'Beaten', escaped: 'Escaped', alive: `${pct}%<br><small>done</small>`, waiting: 'Next' }[b.status];
      let sub = `${TYPE_LABEL[b.type]} · <span style="color:${tierColor(b.tier)}">${tierName(b.tier)}</span>`;
      if (b.status === 'dead') { const hrs = (new Date(b.end) - new Date(b.start)) / 3600e3; sub += ` · ${b.hits.length} games in ${hrs < 24 ? Math.max(1, Math.round(hrs)) + 'h' : (hrs / 24).toFixed(1) + ' days'}`; }
      if (b.status === 'escaped') sub += ` · got it to ${100 - pct}% HP`;
      if (b.start) sub += ` · ${day(b.start)}`;
      return `<button class="lb" data-b="${b.id}"><span class="imgs">${b.brawlers.map(x => `<img src="${icon(x.id)}" alt="" loading="lazy">`).join('')}</span><div><b>#${b.id} ${esc(b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · '))}</b><small>${sub}</small></div><span class="res ${b.status}">${res}${b.status === 'dead' ? `<br><small style="color:${tierColor(b.tier)}">+${b.eggs} 🥚</small>` : ''}</span></button>`;
    }).join('')}</div>`;
  $$('[data-b]', el).forEach(x => x.onclick = () => bossDetail(bossById(+x.dataset.b)));
}
function bossDetail(b) {
  const best = b.hits.slice().sort((x, y) => y.d - x.d)[0];
  const crits = b.hits.reduce((s, h) => s + h.p.filter(p => p[2]).length, 0);
  const by = {}; b.hits.forEach(h => h.p.forEach(([w, d]) => by[w] = (by[w] || 0) + d));
  openModal(`<h3 class="lilita" style="font-size:24px;margin:4px 0">#${b.id} ${esc(b.type === 'random' ? b.name : b.brawlers.map(x => title(x.name)).join(' · '))}</h3>
    <div class="facts">${factsHTML(b)}</div>
    <div class="stats"><div><b>${b.hits.length}</b><small>games</small></div><div><b>${crits}</b><small>crits</small></div><div><b>${best ? fmt(best.d) : 0}</b><small>best game</small></div></div>
    <div class="stats">${['Y', 'C', 'R'].map(k => `<div><b>${fmt(by[k] || 0)}</b><small>${k === 'R' ? 'randoms' : esc(playerByKey(k)?.name)}</small></div>`).join('')}</div>
    <p class="note">HP ${fmt(b.hp)} · ${b.start ? 'started ' + day(b.start) : 'not started'}${b.end ? ' · ended ' + day(b.end) : ''}</p>`);
}

// ---------------------------------------------------------------- nav / identity
const VIEWS = { boss: () => { arena.visible = true; arena.resize(); }, eggs: renderEggs, pets: renderPets, log: renderLog };
function go(v) {
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.hidden = s.id !== 'v-' + v);
  arena.visible = v === 'boss';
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
    m.onclick = null; $('#wgo').onclick = () => { closeModal(); res(); }; $('.x', m).onclick = () => { closeModal(); res(); };
  }));
}

// ---------------------------------------------------------------- boot
async function boot() {
  try { await load(); } catch (e) { $('#loading').textContent = 'Could not load the game data. Try again in a minute.'; console.error(e); return; }
  arena = new Arena($('#arena'));
  window.__bp = { CFG, POOLS, STATE, GAMES, arena, LS };
  $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 300);
  ME = LS.get('me', null);
  if (!player(ME)) ME = await pickPlayer();
  PARTNER = CFG.players.find(p => p.tag !== ME)?.tag;
  setWho(); updateEggBadge();
  const start = location.hash.slice(1);
  showBossState(); go(VIEWS[start] ? start : 'boss');
  const firstVisit = LS.get('seen', null) === null;
  if (firstVisit) {
    await welcome();
    const cur = currentBoss();
    // show off: replay the last few games against the current boss
    const demo = cur?.hits?.slice(-6) || [];
    const i = demo.length ? GAMES.findIndex(g => g.t === demo[0].t) : -1;
    LS.set('seen', i > 0 ? GAMES[i - 1].t : STATE.processed);
    LS.set('status', Object.fromEntries(STATE.bosses.map(b => [b.id, b.status])));
  }
  const segs = buildSegments();
  if (segs.length) { go('boss'); await replay(segs); } else markSeen();
}
boot();
