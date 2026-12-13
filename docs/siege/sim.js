// Pet Siege simulation. Pure and deterministic: same seed + same commands = same game on
// every device, so co-op only has to share player commands. No DOM, no Math.random.

export const TPS = 30;                       // simulation ticks per second
const DT = 1 / TPS;

// Only + - * / and sqrt in game logic: those give the same bits in every browser engine (Math.hypot, pow, sin
// etc. can differ in the last digit between Safari and Chrome, which would slowly split a co-op game in two).
const hyp = (x, z) => Math.sqrt(x * x + z * z);
const powi = (b, n) => { let r = 1; for (let i = 0; i < n; i++) r *= b; return r; };

export function makeRng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.get = () => s; f.set = v => { s = v >>> 0; };
  return f;
}

// ---------- maps ----------
// Grid cells; waypoints are cell coordinates the path runs through (centre of each cell).
// A map has one or more lanes; pests take turns between lanes. hp evens out difficulty
// between maps (from bot runs), so one map isn't a free win.
export const MAPS = {
  zigzag: {
    name: 'Zigzag Meadow', theme: 'meadow', blurb: 'Winding path, lots of corners', w: 20, h: 12, hp: 1,
    lanes: [[[-1, 2], [15, 2], [15, 6], [4, 6], [4, 9], [20, 9]]],
    water: [[5, 7], [6, 7], [7, 7], [5, 8], [6, 8], [7, 8], [12, 3], [13, 3], [12, 4], [13, 4]],
  },
  candy: {
    name: 'Sugar Spiral', theme: 'candy', blurb: 'Spirals in to the gingerbread house in the middle', w: 17, h: 15, hp: 1.1,
    lanes: [[[-1, 1], [15, 1], [15, 13], [1, 13], [1, 4], [12, 4], [12, 10], [4, 10], [4, 7], [9, 7]]],
  },
  frost: {
    name: 'Glacier Crossroads', theme: 'frost', blurb: 'The path crosses itself twice', w: 20, h: 12, hp: 1.35,
    lanes: [[[-1, 3], [6, 3], [6, 9], [13, 9], [13, 2], [17, 2], [17, 6], [2, 6], [2, 11], [20, 11]]],
    water: [[14, 4], [15, 4], [14, 5], [15, 5], [4, 8], [5, 8], [4, 9], [5, 9]],
  },
  magma: {
    name: 'Magma Ring', theme: 'volcano', blurb: 'Circles the crater, then charges the fortress. No building on lava', w: 18, h: 14, hp: 1.05,
    lanes: [[[-1, 1], [16, 1], [16, 12], [1, 12], [1, 4], [8, 4], [8, 8], [13, 8]]],
    // Lava: a crater and the river running out of it. Pets can't stand in lava.
    lava: [[11, 3], [12, 3], [13, 3], [11, 4], [12, 4], [13, 4], [11, 5], [12, 5], [13, 5],
           [12, 0], [12, 2], [12, 6], [12, 7], [12, 9], [12, 10], [12, 11], [12, 13]],
  },
  tides: {
    name: 'Twin Tides', theme: 'tides', blurb: 'Two lanes merge into one. Made for duos', w: 20, h: 13, hp: 0.65,
    lanes: [[[-1, 2], [7, 2], [7, 6], [12, 6], [12, 2], [16, 2], [16, 10], [20, 10]],
            [[-1, 10], [7, 10], [7, 6], [12, 6], [12, 2], [16, 2], [16, 10], [20, 10]]],
    water: [[9, 3], [10, 3], [9, 4], [10, 4], [9, 5], [10, 5], [13, 4], [14, 4], [15, 4], [13, 5], [14, 5], [15, 5]],
  },
};

export const MODES = {
  easy:      { name: 'Easy', waves: 20, hp: 0.8, cash: 700, lives: 150 },
  normal:    { name: 'Normal', waves: 30, hp: 1, cash: 650, lives: 100 },
  hard:      { name: 'Hard', waves: 40, hp: 1.2, cash: 600, lives: 100 },
  nightmare: { name: 'Nightmare', waves: 50, hp: 1.7, cash: 600, lives: 75 },
};

export function buildPaths(map) {
  const paths = map.lanes.map(buildPath), cells = new Set();
  for (const p of paths) for (const c of p.cells) cells.add(c);
  return { paths, cells };
}
export function buildPath(points) {
  const pts = points.map(([x, z]) => [x + 0.5, z + 0.5]);
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = hyp(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, start: total });
    total += len;
  }
  const cells = new Set();
  for (const s of segs) {
    const steps = Math.ceil(s.len * 2);
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor(s.ax + (s.bx - s.ax) * k / steps), z = Math.floor(s.az + (s.bz - s.az) * k / steps);
      cells.add(x + ',' + z);
    }
  }
  return { segs, total, cells };
}

export function posAt(path, d) {
  d = Math.max(0, Math.min(path.total, d));
  for (const s of path.segs) {
    if (d <= s.start + s.len || s === path.segs[path.segs.length - 1]) {
      const f = s.len ? (d - s.start) / s.len : 0;
      return [s.ax + (s.bx - s.ax) * f, s.az + (s.bz - s.az) * f, Math.atan2(s.bx - s.ax, s.bz - s.az)];
    }
  }
  return [0, 0, 0];
}

// ---------- towers ----------
// range in cells, dmg per hit, rate = hits per second.
// kind: single | splash | stomp (everything in range) | pulse (freeze ring) | aura (buffs only)
export const ROLES = {
  'Damage Dealer': { cost: 300, range: 3.3, dmg: 7, rate: 1.3, kind: 'single', icon: '🎯' },
  Tank:            { cost: 350, range: 1.9, dmg: 11, rate: 0.75, kind: 'stomp', ground: true, icon: '🛡️' },
  Marksman:        { cost: 400, range: 5, dmg: 22, rate: 0.5, kind: 'single', detect: true, pierce: true, icon: '🔭' },
  Artillery:       { cost: 400, range: 4.6, dmg: 9, rate: 0.6, kind: 'splash', splash: 1.3, ground: true, icon: '💣' },
  Controller:      { cost: 325, range: 3.4, dmg: 3, rate: 1, kind: 'single', slow: [0.4, 1.4], icon: '🌀' },
  Assassin:        { cost: 275, range: 2.4, dmg: 7, rate: 2.4, kind: 'single', icon: '🗡️' },
  Support:         { cost: 350, range: 3, dmg: 2, rate: 1, kind: 'single', aura: { dmg: 0.2, range: 0.1 }, icon: '💚' },
  Artist:          { cost: 450, range: 3.2, dmg: 4, rate: 1, kind: 'single', aura: { rate: 0.25 }, icon: '🎤' },
  Candy:           { cost: 425, range: 3.2, dmg: 5, rate: 0.85, kind: 'splash', splash: 1, slow: [0.3, 1.2], icon: '🍬' },
  Festive:         { cost: 400, range: 2.8, dmg: 6, rate: 0.25, kind: 'pulse', freeze: 0.9, icon: '❄️' },
  Kaiju:           { cost: 2000, range: 4.2, dmg: 70, rate: 0.4, kind: 'splash', splash: 1.6, pierce: true, limit: 1, icon: '🦖' },
};
export const ROLE_NAMES = Object.keys(ROLES);

export const FINISHES = {
  Frost:    { color: 0x9fe3ff, note: 'Hits slow pests a little' },
  Rainbow:  { color: 0xff8ad8, note: '+1 cash per hit' },
  Aqua:     { color: 0x3fb8ff, note: 'Sometimes knocks pests back' },
  Cosmic:   { color: 0x9b7bff, note: 'Sees hidden pests, +0.5 range' },
  Shadow:   { color: 0x6a5a8a, note: 'Sees hidden pests' },
  Electric: { color: 0xffe14a, note: 'Hits chain to 2 more pests' },
  Glitch:   { color: 0x3dff9a, note: '15% chance of a triple-damage crit' },
  Meteor:   { color: 0xff7a2a, note: 'Hits burst into fire around the target' },
  Toxic:    { color: 0x8cff3a, note: 'Hits poison pests over time' },
};
export const SIZES = {
  Huge:    { dmg: 1.3, cost: 1.2, note: '+30% damage' },
  Tiny:    { rate: 1.35, note: '+35% attack speed' },
  Titanic: { dmg: 2, range: 0.5, cost: 1.6, note: 'Double damage, +0.5 range, costs more' },
  Mini:    { rate: 1.7, dmg: 0.7, cost: 0.7, note: 'Cheap and very fast, weaker hits' },
};
// Each upgrade: damage x1.45, range +6%, rate x1.1. Level 2+ sees hidden pests.
export const MAX_LEVEL = 4;
export function upgradeCost(base, level) { return Math.round(base * (0.55 + 0.35 * level) / 5) * 5; }

// spec = { pet, role, finish, size } — the loadout entry; level from the placed tower.
export function towerStats(spec, level = 0) {
  const r = ROLES[spec.role], sz = SIZES[spec.size] || {};
  const up = powi(1.45, level);
  return {
    role: spec.role, kind: r.kind, ground: !!r.ground, pierce: !!r.pierce,
    cost: Math.round(r.cost * (sz.cost || 1) / 5) * 5,
    range: (r.range + (sz.range || 0) + (spec.finish === 'Cosmic' ? 0.5 : 0)) * (1 + 0.06 * level),
    dmg: r.dmg * (sz.dmg || 1) * up,
    rate: r.rate * (sz.rate || 1) * powi(1.1, level),
    splash: r.splash || 0, slow: r.slow || null, freeze: r.freeze || 0, aura: r.aura || null,
    detect: !!r.detect || level >= 2 || spec.finish === 'Shadow' || spec.finish === 'Cosmic',
  };
}

// ---------- pests ----------
export const PESTS = {
  grub:     { name: 'Grub', hp: 16, speed: 1.0, cash: 4, leak: 1 },
  skitter:  { name: 'Skitter', hp: 8, speed: 2.1, cash: 3, leak: 1 },
  beetle:   { name: 'Beetle', hp: 26, speed: 0.85, cash: 8, leak: 2, armor: 4, child: ['grub', 1] },
  ghost:    { name: 'Ghostmoth', hp: 16, speed: 1.35, cash: 7, leak: 2, hidden: true },
  glow:     { name: 'Glowworm', hp: 34, speed: 0.8, cash: 9, leak: 2, heal: 0.04 },
  mom:      { name: 'Swarm Mom', hp: 60, speed: 0.75, cash: 10, leak: 4, child: ['skitter', 4] },
  gremlin:  { name: 'Gremlin', hp: 22, speed: 1.45, cash: 7, leak: 2, flying: true },
  boss:     { name: 'Boss', hp: 450, speed: 0.45, cash: 120, leak: 60, armor: 3, boss: true },
};

// Spawn plan for a wave: list of { type, at (ticks from wave start) }. Deterministic per wave.
export function wavePlan(w, rnd) {
  const groups = [];
  const add = (type, n, gap) => groups.push({ type, n, gap });
  add('grub', 5 + Math.round(w * 1.3), 0.9);
  if (w >= 3) add('skitter', 2 + Math.round(w * 0.9), 0.45);
  if (w >= 5) add('beetle', 1 + Math.round((w - 4) * 0.55), 1.4);
  if (w >= 7) add('ghost', 1 + Math.round((w - 6) * 0.45), 1.2);
  if (w >= 9) add('glow', Math.round((w - 7) * 0.3), 2);
  if (w >= 12) add('mom', Math.round((w - 10) * 0.3), 2.5);
  if (w >= 14) add('gremlin', Math.round((w - 12) * 0.45), 1.1);
  const out = []; let t = 0;
  // Interleave groups a little so waves aren't single-file blocks.
  groups.forEach((g, gi) => {
    let gt = Math.round(gi * 1.6 * TPS);
    for (let i = 0; i < g.n; i++) { out.push({ type: g.type, at: gt }); gt += Math.round(g.gap * TPS * (0.85 + rnd() * 0.3)); }
    t = Math.max(t, gt);
  });
  if (w % 10 === 0) out.push({ type: 'boss', at: t + 2 * TPS });
  out.sort((a, b) => a.at - b.at);
  return out;
}
export function hpScale(w, mode) { const k = w - 1; return MODES[mode].hp * (1 + 0.11 * k + 0.0055 * k * k); }

// ---------- game ----------
// Duo games: both players get full starting cash and every kill pays both, so the team has
// twice the money. Pests get extra health to match (tuned with bot runs, see siege-design.md).
export const DUO_HP = 2;

// players: [{ id, name, loadout: [spec x5] }]
export function newGame({ map = 'zigzag', mode = 'normal', seed = 1, players, bossPet = null }) {
  const m = MAPS[map], md = MODES[mode];
  return {
    map, mode, seed, tick: 0, rnd: makeRng(seed), ...buildPaths(m), lava: new Set((m.lava || []).map(([x, z]) => x + ',' + z)), water: new Set((m.water || []).map(([x, z]) => x + ',' + z)), spawned: 0, w: m.w, h: m.h, mapHp: m.hp || 1,
    lives: md.lives, maxWaves: md.waves, wave: 0, phase: 'ready', // ready | wave | between | won | lost
    waveTick: 0, spawns: [], betweenT: 0, autoSkip: false,
    players: players.map(p => ({ ...p, cash: md.cash, kills: 0, dmg: 0 })),
    towers: [], enemies: [], nextId: 1, events: [], bossPet, hpMul: players.length > 1 ? DUO_HP : 1,
  };
}

// Water cells only take swimmers (spec.swim); lava takes nobody.
const cellFree = (g, cx, cz, spec) => cx >= 0 && cz >= 0 && cx < g.w && cz < g.h && !g.cells.has(cx + ',' + cz) && !g.lava.has(cx + ',' + cz) &&
  (!g.water.has(cx + ',' + cz) || !!spec?.swim) && !g.towers.some(t => t.cx === cx && t.cz === cz);
export const canPlace = cellFree;

// Commands come in from the local UI (and, in co-op, from the other player).
export function apply(g, c) {
  const p = g.players.find(x => x.id === c.p);
  if (c.t === 'start' && g.phase === 'ready') { startWave(g); return true; }
  if (c.t === 'skip' && g.phase === 'between') { startWave(g); return true; }
  if (c.t === 'auto') { g.autoSkip = !!c.on; return true; }
  if (!p) return false;
  if (c.t === 'place') {
    const spec = p.loadout[c.slot]; if (!spec) return false;
    const st = towerStats(spec, 0);
    if (p.cash < st.cost || !cellFree(g, c.cx, c.cz, spec)) return false;
    if (ROLES[spec.role].limit && g.towers.filter(t => t.p === p.id && t.spec.role === spec.role).length >= ROLES[spec.role].limit) return false;
    p.cash -= st.cost;
    g.towers.push({ id: g.nextId++, p: p.id, slot: c.slot, spec, cx: c.cx, cz: c.cz, x: c.cx + 0.5, z: c.cz + 0.5, level: 0, spent: st.cost, cd: 0, mode: 'first', face: 0 });
    g.events.push({ e: 'place', id: g.nextId - 1 });
    return true;
  }
  const t = g.towers.find(x => x.id === c.id && x.p === p.id); if (!t) return false;
  if (c.t === 'upgrade') {
    if (t.level >= MAX_LEVEL) return false;
    const cost = upgradeCost(towerStats(t.spec, 0).cost, t.level + 1);
    if (p.cash < cost) return false;
    p.cash -= cost; t.spent += cost; t.level++;
    g.events.push({ e: 'upgrade', id: t.id });
    return true;
  }
  if (c.t === 'sell') {
    p.cash += Math.floor(t.spent * 0.6);
    g.towers = g.towers.filter(x => x !== t);
    g.events.push({ e: 'sell', id: t.id });
    return true;
  }
  if (c.t === 'target') { t.mode = c.mode; return true; }
  return false;
}

function startWave(g) {
  g.wave++; g.phase = 'wave'; g.waveTick = 0;
  g.spawns = wavePlan(g.wave, g.rnd);
  g.events.push({ e: 'wave', wave: g.wave });
}

function spawn(g, type, d = 0, lane = null) {
  const P = PESTS[type], s = hpScale(g.wave, g.mode) * (P.boss ? 1 + g.wave / 20 : 1);
  const hp = Math.round(P.hp * s * (g.hpMul || 1) * (g.mapHp || 1));
  const e = { id: g.nextId++, type, hp, max: hp, d, pd: d, speed: P.speed, armor: (P.armor || 0) + (P.armor ? Math.floor(g.wave / 12) : 0),
    lane: lane ?? (g.spawned++ % g.paths.length), hidden: !!P.hidden, flying: !!P.flying, slowT: 0, slowF: 0, frozeT: 0, poisonT: 0, poison: 0 };
  g.enemies.push(e);
  return e;
}

function auraFor(g, t) {
  const b = { dmg: 1, rate: 1, range: 1 };
  for (const o of g.towers) {
    if (o === t) continue;
    const st = towerStats(o.spec, o.level);
    if (!st.aura || hyp(o.x - t.x, o.z - t.z) > st.range) continue;
    const lv = 1 + 0.25 * o.level;
    if (st.aura.dmg) b.dmg = Math.max(b.dmg, 1 + st.aura.dmg * lv);
    if (st.aura.rate) b.rate = Math.max(b.rate, 1 + st.aura.rate * lv);
    if (st.aura.range) b.range = Math.max(b.range, 1 + st.aura.range * lv);
  }
  return b;
}

function hurt(g, t, e, dmg, pierce) {
  if (e.hp <= 0) return;
  const d = pierce ? dmg : Math.max(dmg * 0.25, dmg - e.armor);
  e.hp -= d;
  const p = g.players.find(x => x.id === t.p); if (p) p.dmg += d;
  if (t.spec.finish === 'Rainbow' && p) p.cash += 1;
  if (e.hp <= 0) kill(g, e, t);
}

function kill(g, e, t) {
  const P = PESTS[e.type];
  // Kill cash is shared by every player, so co-op never fights over last hits.
  for (const p of g.players) p.cash += P.cash;
  if (t) { const p = g.players.find(x => x.id === t.p); if (p) p.kills++; }
  g.events.push({ e: 'pop', id: e.id, type: e.type });
  if (P.child) for (let i = 0; i < P.child[1]; i++) {
    const c = spawn(g, P.child[0], Math.max(0, e.d - 0.25 * i), e.lane); c.pd = c.d;
  }
}

function onHit(g, t, st, e, dmg) {
  const f = t.spec.finish;
  let hit = dmg;
  if (f === 'Glitch' && g.rnd() < 0.15) { hit *= 3; g.events.push({ e: 'crit', id: e.id }); }
  hurt(g, t, e, hit, st.pierce);
  if (st.slow) { e.slowF = Math.max(e.slowF, st.slow[0]); e.slowT = Math.max(e.slowT, st.slow[1]); }
  if (f === 'Frost') { e.slowF = Math.max(e.slowF, 0.25); e.slowT = Math.max(e.slowT, 0.8); }
  if (f === 'Toxic') { e.poison = Math.max(e.poison, dmg * 0.3); e.poisonT = 3; e.poisonBy = t.id; }
  if (f === 'Aqua' && g.rnd() < 0.2 && !PESTS[e.type].boss) e.d = Math.max(0, e.d - 0.45);
  if (f === 'Meteor') {
    const [x, z] = epos(g, e);
    for (const o of g.enemies) if (o !== e && o.hp > 0 && hyp(...sub(epos(g, o), x, z)) < 0.9) hurt(g, t, o, dmg * 0.45, false);
    g.events.push({ e: 'burst', x, z, color: FINISHES.Meteor.color });
  }
  if (f === 'Electric') {
    const [x, z] = epos(g, e);
    const near = g.enemies.filter(o => o !== e && o.hp > 0 && (!o.hidden || st.detect)).map(o => [o, hyp(...sub(epos(g, o), x, z))]).filter(a => a[1] < 1.6).sort((a, b) => a[1] - b[1]).slice(0, 2);
    for (const [o] of near) { hurt(g, t, o, dmg * 0.5, false); g.events.push({ e: 'zap', from: e.id, to: o.id }); }
  }
}
const sub = (p, x, z) => [p[0] - x, p[1] - z];
export const epos = (g, e) => posAt(g.paths[e.lane || 0], e.d);
const left = (g, e) => g.paths[e.lane || 0].total - e.d;

export function step(g) {
  g.tick++;
  if (g.phase === 'won' || g.phase === 'lost') return;
  if (g.phase === 'between') {
    g.betweenT--;
    if (g.betweenT <= 0) startWave(g);
  }
  if (g.phase === 'wave') {
    while (g.spawns.length && g.spawns[0].at <= g.waveTick) spawn(g, g.spawns.shift().type);
    g.waveTick++;
  }
  // Pests move, heal and take poison.
  for (const e of g.enemies) {
    e.pd = e.d;
    if (e.hp <= 0) continue;
    if (e.frozeT > 0) e.frozeT -= DT;
    else e.d += e.speed * (e.slowT > 0 ? 1 - e.slowF : 1) * DT;
    if (e.slowT > 0) { e.slowT -= DT; if (e.slowT <= 0) e.slowF = 0; }
    if (e.poisonT > 0) {
      e.poisonT -= DT;
      const src = g.towers.find(t => t.id === e.poisonBy);
      if (src) hurt(g, src, e, e.poison * DT, true); else { e.hp -= e.poison * DT; if (e.hp <= 0) kill(g, e, null); }
    }
    const P = PESTS[e.type];
    if (P.heal && e.hp > 0 && g.tick % 15 === 0) {
      { for (const o of g.enemies) if (o.hp > 0 && o !== e && (o.lane || 0) === (e.lane || 0) && Math.abs(o.d - e.d) < 1.5) o.hp = Math.min(o.max, o.hp + o.max * P.heal); }
    }
    if (e.hp > 0 && e.d >= g.paths[e.lane || 0].total) {
      g.lives -= P.leak; e.hp = 0; e.leaked = true;
      g.events.push({ e: 'leak', id: e.id, n: P.leak });
    }
  }
  // Towers attack.
  for (const t of g.towers) {
    const st = towerStats(t.spec, t.level), a = auraFor(g, t);
    const range = st.range * a.range;
    t.cd -= DT * a.rate;
    if (t.cd > 0) continue;
    const inRange = [];
    for (const e of g.enemies) {
      if (e.hp <= 0) continue;
      if (e.hidden && !st.detect) continue;
      if (e.flying && st.ground) continue;
      const [x, z] = epos(g, e);
      if (hyp(x - t.x, z - t.z) <= range) inRange.push(e);
    }
    if (!inRange.length) continue;
    const dmg = st.dmg * a.dmg;
    t.cd = 1 / st.rate;
    if (st.kind === 'stomp' || st.kind === 'pulse') {
      for (const e of inRange) { onHit(g, t, st, e, dmg); if (st.freeze && !PESTS[e.type].boss) e.frozeT = Math.max(e.frozeT, st.freeze); }
      g.events.push({ e: st.kind, id: t.id, r: range });
      continue;
    }
    const pick = {
      first: (a2, b2) => left(g, a2) - left(g, b2), last: (a2, b2) => left(g, b2) - left(g, a2), strong: (a2, b2) => b2.hp - a2.hp || left(g, a2) - left(g, b2),
    }[t.mode] || ((a2, b2) => left(g, a2) - left(g, b2));
    inRange.sort(pick);
    const e = inRange[0];
    const [ex, ez] = epos(g, e);
    t.face = Math.atan2(ex - t.x, ez - t.z);
    g.events.push({ e: 'shot', id: t.id, to: e.id, x: ex, z: ez, splash: st.splash });
    if (st.kind === 'splash') {
      for (const o of g.enemies) {
        if (o.hp <= 0 || (o.flying && st.ground)) continue;
        const [ox, oz] = epos(g, o);
        if (hyp(ox - ex, oz - ez) <= st.splash) onHit(g, t, st, o, o === e ? dmg : dmg * 0.7);
      }
    } else onHit(g, t, st, e, dmg);
  }
  g.enemies = g.enemies.filter(e => e.hp > 0);
  if (g.lives <= 0) { g.lives = 0; g.phase = 'lost'; g.events.push({ e: 'lost' }); return; }
  if (g.phase === 'wave' && !g.spawns.length && !g.enemies.length) {
    const bonus = 90 + 15 * g.wave;
    for (const p of g.players) p.cash += bonus;
    g.events.push({ e: 'cleared', wave: g.wave, bonus });
    if (g.wave >= g.maxWaves) { g.phase = 'won'; g.events.push({ e: 'won' }); return; }
    g.phase = 'between'; g.betweenT = (g.autoSkip ? 3 : 8) * TPS;
  }
}

// ---------- co-op sync helpers ----------
// Everything that changes during a game, as text (the map, paths and rng function are rebuilt from the seed).
const FIXED = new Set(['paths', 'cells', 'lava', 'water', 'rnd', 'events']);
export function snapshot(g) {
  const o = { rs: g.rnd.get() };
  for (const [k, v] of Object.entries(g)) if (!FIXED.has(k)) o[k] = v;
  return JSON.stringify(o);
}
export function restore(g, text) {
  const o = JSON.parse(text);
  g.rnd.set(o.rs); delete o.rs;
  Object.assign(g, o); g.events = [];
}
// A short fingerprint of the game state; both players compare it now and then to catch a split.
export function stateHash(g) {
  let h = 2166136261;
  const mix = n => { h = Math.imul(h ^ (n | 0), 16777619); h = Math.imul(h ^ ((n / 4294967296) | 0), 16777619); };
  mix(g.tick); mix(g.lives); mix(g.wave); mix(g.nextId); mix(g.enemies.length); mix(g.towers.length);
  for (const p of g.players) { mix(Math.round(p.cash * 100)); mix(p.kills); }
  for (const e of g.enemies) { mix(e.id); mix(Math.round(e.hp * 1000)); mix(Math.round(e.d * 10000)); }
  for (const t of g.towers) { mix(t.id); mix(t.level); mix(Math.round(t.cd * 10000)); }
  return (h >>> 0).toString(36);
}
