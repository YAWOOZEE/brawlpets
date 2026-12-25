// Pet Valley rules. Pure and deterministic, no graphics, no DOM, no Math.random.
//
// A town is never stored: only what the player did is, as write-once events in /valley/<tag key>/<id>:
//   { a: 'found', t, pets }        the town starts; pets = the 3 pets that were equipped (they move into the Coin Bank,
//                                  which then earns a share of the old equipped rate: config valley.buildings.bank.rate)
//   { a: 'build', t, b, x, y, m, c, d }  a new building of type b with its corner on plot x, y (it builds to level 1)
//   { a: 'up', t, id, m, c, d }    start upgrading a building
//     m, c, d = the materials, coins and build minutes it cost then (from config), so retuning costs never changes the past
//   { a: 'move', t, id, x, y, o }  move a building (o = which way it faces, 0-3 quarter turns; build events can carry o too)
//   { a: 'job', t, u, to }         put pet u in building `to` ('roam' = lives in town with no job, '' = back home)
//   { a: 'collect', t, id }        empty a building's storage ('all' = every one, 'gift' = the gift box)
//   { a: 'avatar', t, u }          the pet you walk around as
//   { a: 'reward', t, k, ... }     a reward for playing (fish, goal, game, day, museum milestone r)
//   { a: 'remove', t, id, m }      sell a building or decoration: m = the Bricks given back (half of what it cost, see sellValue).
//                                  Decorations taken away before selling existed have no m and gave nothing back.
//   { a: 'casino', t, g, in, out, n, w }  rounds played at one Casino game, added up (ledger.js): coins bet, coins paid back,
//                                  how many rounds and the biggest win. Your own town's log, also when you played at a friend's.
// Every phone replays the same events in the same order, so both of us always see the same town, the same
// storage and the same coins. Events that break a rule (not enough materials, no free slot...) are skipped.
//
// app.js uses netCoins() for the Paw Coin balance: equip earnings stop when your town is founded, and from then on
// what you collect from the Coin Bank is added and what you spend on buildings is taken off.

export const DAY = 864e5;
export const MIN = 6e4;

// ---------- small helpers ----------
const ms = t => typeof t === 'number' ? t : Date.parse(t);
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// what each job building makes (every other building is for homes, fun or decoration)
const RES = { bank: 'coins', workshop: 'mats', candy: 'mats', farm: 'mats', toys: 'mats', gym: 'mats', temple: 'mats', festival: 'mats', quarry: 'mats' };
export const JOB_TYPES = Object.keys(RES);   // buildings with job slots
export const isJob = type => !!RES[type];
const at = (arr, lvl) => arr ? arr[Math.max(0, Math.min(arr.length, lvl) - 1)] : 0;

// ---------- the starting town ----------
// Plots are cells of a WxW world (V.world); the usable area is the middle grid[hall level] x grid[...] square.
// The town grows around plot V.center (8: where the first towns were laid out), so plots can go below 0 later on.
export function area(V, hallLvl) {
  const n = at(V.buildings.hall.grid, hallLvl), o = (V.center ?? (V.world >> 1)) - (n >> 1);
  return [o, o, o + n, o + n];
}
const START = [
  { id: 'hall', type: 'hall', x: 6, y: 6 },
  { id: 'bank', type: 'bank', x: 4, y: 4 },
  { id: 'ws1', type: 'workshop', x: 9, y: 4 },
  { id: 'h1', type: 'house', x: 4, y: 9 },
  { id: 'h2', type: 'house', x: 9, y: 9 },
  { id: 'h3', type: 'house', x: 4, y: 7 },
];

// ---------- reading a town ----------
export const hallOf = town => town.b.hall;
export const hallLvl = town => town.b.hall ? town.b.hall.lvl : 0;
export const list = town => Object.values(town.b);
export const ofType = (town, type) => list(town).filter(b => b.type === type);
export const jobsIn = (town, bid) => Object.keys(town.jobs).filter(u => town.jobs[u] === bid).sort();
export const slots = (V, b) => b.lvl >= 1 ? at(V.buildings[b.type].slots, b.lvl) || 0 : 0;
export const beds = (V, town) => ofType(town, 'house').reduce((n, b) => n + (b.lvl >= 1 ? at(V.buildings.house.beds, b.lvl) : 0), 0);
export const placed = town => Object.keys(town.jobs).length;
export const builders = (V, town) => at(V.buildings.hall.builders, hallLvl(town));
export const busy = town => list(town).filter(b => b.up).length;
export const maxCount = (V, town, type) => at(V.buildings[type].count, hallLvl(town)) || 0;
export const unlockLvl = (V, type) => { const c = V.buildings[type].count || [1]; for (let l = 1; l <= V.buildings.hall.max; l++) if (at(c, l) > 0) return l; return null; };
export const maxLvl = (V, b, town) => b.type === 'hall' ? V.buildings.hall.max : Math.min(V.buildings[b.type].max, hallLvl(town));
export const costOf = (V, type, lvl) => { const c = V.buildings[type].cost[lvl]; return c ? { mats: c[0], coins: c[1], min: c[2] } : null; };
// the cost saved in a build/up event (what it cost when it was done), else today's config
const evCost = (V, ev, type, lvl) => Number.isFinite(ev.m) && Number.isFinite(ev.c) && Number.isFinite(ev.d) ? { mats: ev.m, coins: ev.c, min: ev.d } : costOf(V, type, lvl);
// the event to save for building / upgrading (with today's cost in it)
export function costEvent(V, ev, type, lvl) { const c = costOf(V, type, lvl); return { ...ev, m: c.mats, c: c.coins, d: c.min }; }
// Selling: half the Bricks spent on it (building and upgrades), rounded down. Never the Town Hall or the Coin Bank.
export const SELL = 0.5;
export const canSell = b => b.type !== 'hall' && b.type !== 'bank';
export const sellValue = b => Math.floor((b.spent || 0) * SELL);
export const footprint = (V, type) => V.buildings[type].size;

// City Charm: fun buildings (charm x level) and decorations (their charm, up to charm.decoMax in all) make every
// Brick building a little faster: per x charm, up to charm.max.
export function charm(V, town) {
  let fun = 0, deco = 0;
  for (const b of list(town)) { const d = V.buildings[b.type]; if (!d?.charm || b.lvl < 1) continue; if (d.deco) deco += d.charm; else fun += d.charm * b.lvl; }
  return fun + Math.min(deco, V.charm?.decoMax ?? Infinity);
}
export const charmBonus = (V, town) => V.charm ? Math.min(V.charm.max, charm(V, town) * V.charm.per) : 0;

// What one pet makes in a building, per day: coins in the Coin Bank (its Brawl Pets coin rate x the bank's rate, 0.5),
// materials in the Workshop (that rate x the Workshop's level rate x matRate, +kindBonus if its kind matches).
// The Bricks rate at time t: V.matRates lists [from ms, rate] in order (so a lower rate never shrinks Bricks already made).
export function matRateAt(V, t = Date.now()) {
  let r = V.matRates?.length ? V.matRates[0][1] : V.matRate;
  for (const [from, x] of V.matRates || []) if (t >= from) r = x;
  return r;
}
export function power(V, ctx, b, pet, t = Date.now()) {
  if (!pet || b.lvl < 1) return 0;
  const r = ctx.rate(pet, t), def = V.buildings[b.type];
  if (b.type === 'bank') return r * (at(def.rate, b.lvl) || 1);
  if (RES[b.type] === 'mats') return r * matRateAt(V, t) * at(def.rate, b.lvl) * (def.kind && pet.kind === def.kind ? 1 + (def.kindBonus ?? V.kindBonus) : 1);
  return 0;
}
export const kindBonusOf = (V, type) => V.buildings[type].kindBonus ?? V.kindBonus;
export const resOf = b => RES[b.type] || null;
function perDay(V, ctx, town, b, t) {
  let n = 0;
  for (const u of jobsIn(town, b.id)) n += power(V, ctx, b, ctx.petAt(u, t), t);
  return RES[b.type] === 'mats' ? n * (1 + charmBonus(V, town)) : n;
}
// Storage: fills at full speed for capHours, then (if the building has slowHours) at slowRate of the speed for
// slowHours more, then stops. capOf = the most it can hold. With V.noCap storage never stops: it holds whatever piles up.
export const capped = V => !V.noCap;
const fastCap = (V, b, rate) => capped(V) ? rate * (at(V.buildings[b.type].capHours, b.lvl) || 24) / 24 : Infinity;
const slowPart = (V, b) => { const d = V.buildings[b.type]; return { h: at(d.slowHours, b.lvl) || 0, k: d.slowRate || 0 }; };
export const capOf = (V, b, rate) => { if (!capped(V)) return Infinity; const s = slowPart(V, b); return fastCap(V, b, rate) + rate * s.k * s.h / 24; };
// how much storage grows in dt ms from st at this rate
function fill(V, b, rate, st, dt) {
  if (rate <= 0) return 0;
  const c1 = fastCap(V, b, rate), c2 = capOf(V, b, rate);
  let add = 0, left = dt;
  if (st < c1) { const need = (c1 - st) / rate * DAY; const used = Math.min(left, need); add += rate * used / DAY; left -= used; st += rate * used / DAY; }
  if (left > 0 && st < c2) { const r2 = rate * slowPart(V, b).k; if (r2 > 0) add += Math.min(c2 - st, r2 * left / DAY); }
  return add;
}
// Storage of building b right now (rate, cap, stored, when it is full)
export function storage(V, ctx, town, b) {
  const rate = perDay(V, ctx, town, b, town.now), cap = capOf(V, b, rate);
  const c1 = fastCap(V, b, rate), k = slowPart(V, b).k;
  const fullAt = rate <= 0 || b.st >= cap || !Number.isFinite(cap) ? null : town.now + (b.st < c1 ? (c1 - b.st) / rate * DAY + (cap - c1) / (rate * k || 1) * DAY : (cap - b.st) / (rate * k) * DAY);
  return { rate, cap, st: b.st, slow: rate > 0 && b.st >= c1 - 1e-9 && b.st < cap - 1e-9, full: rate > 0 && b.st >= cap - 1e-9, fullAt };
}

// ---------- time passing ----------
function grow(V, ctx, town, b, t) {
  if (t <= b.at) return;
  const res = resOf(b);
  if (res) {
    const add = fill(V, b, perDay(V, ctx, town, b, b.at), b.st, t - b.at);
    if (add > 0) { b.st += add; town.made[res] += add; }
  }
  b.at = t;
}
function advance(V, ctx, town, t) {
  for (;;) {   // finish upgrades in time order (a building's rate changes when it levels up)
    let nx = null;
    for (const b of list(town)) if (b.up && b.up.done <= t && (!nx || b.up.done < nx.up.done || (b.up.done === nx.up.done && b.id < nx.id))) nx = b;
    if (!nx) break;
    for (const b of list(town)) grow(V, ctx, town, b, nx.up.done);
    nx.lvl = nx.up.to; town.done.push({ id: nx.id, type: nx.type, lvl: nx.lvl, t: nx.up.done }); nx.up = null;
  }
  for (const b of list(town)) grow(V, ctx, town, b, t);
  town.now = Math.max(town.now, t);
}

// ---------- gifts: a little seeded surprise each day ----------
// Day d starts at giftHour UTC. Each day rolls (from the seed and your key) whether something left materials in your
// gift box. Only the last keepDays days wait for you; collecting the gift box takes them all.
export const dayOf = (V, t) => Math.floor((t - V.gift.hour * 36e5) / DAY);
export function giftOn(V, key, d) {
  const r = makeRng(hash(`${V.seed}|${key}|${d}`)), g = V.gift;
  const roll = r(), who = r(), amt = r();
  if (roll < g.rareChance) return { mats: g.rare, rare: true, who };
  if (roll < g.chance) return { mats: Math.round(g.min + (g.max - g.min) * amt), who };
  return null;
}
export function giftsWaiting(V, town) {
  if (!town.founded) return [];
  const now = dayOf(V, town.now), from = Math.max(town.giftDay, dayOf(V, town.founded), now - V.gift.keepDays);
  const out = [];
  for (let d = from + 1; d <= now; d++) { const g = giftOn(V, town.key, d); if (g) out.push({ d, ...g }); }
  return out;
}

// ---------- rules ----------
function fits(V, town, type, x, y, skip) {
  const n = footprint(V, type), [x0, y0, x1, y1] = area(V, hallLvl(town) || 1);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < x0 || y < y0 || x + n > x1 || y + n > y1) return false;
  for (const b of list(town)) {
    if (b.id === skip) continue;
    const m = footprint(V, b.type);
    if (x < b.x + m && b.x < x + n && y < b.y + m && b.y < y + n) return false;
  }
  return true;
}
export const fitsAt = fits;
// Why an event can't happen in this town right now (null = it can). The town must be advanced to the event's time.
export function check(V, ctx, town, ev) {
  const a = ev.a;
  if (a === 'found') return town.founded ? 'Already founded' : null;
  if (!town.founded) return 'No town yet';
  if ((a === 'build' || a === 'move') && ev.o != null && !(Number.isInteger(ev.o) && ev.o >= 0 && ev.o <= 3)) return 'Bad direction';
  if (a === 'build') {
    const def = V.buildings[ev.b];
    if (!def || !def.cost[1]) return 'Unknown building';
    if (ofType(town, ev.b).length >= maxCount(V, town, ev.b)) return maxCount(V, town, ev.b) ? `Town Hall ${hallLvl(town) + 1} lets you build more` : `Unlocks at Town Hall ${unlockLvl(V, ev.b)}`;
    if (!fits(V, town, ev.b, ev.x, ev.y)) return "It doesn't fit there";
    if (!def.deco && busy(town) >= builders(V, town)) return 'Every builder is busy';
    const c = evCost(V, ev, ev.b, 1);
    if (town.mats < c.mats) return `Needs ${c.mats} ${V.materials.name}`;
    return null;
  }
  const b = ev.id != null ? town.b[ev.id] : null;
  if (a === 'up') {
    if (!b) return 'No such building';
    if (b.up) return 'Already upgrading';
    if (b.lvl < 1) return 'Still being built';
    if (b.lvl >= V.buildings[b.type].max) return 'Max level';
    if (b.lvl >= maxLvl(V, b, town)) return `Needs Town Hall ${b.lvl + 1}`;
    if (busy(town) >= builders(V, town)) return 'Every builder is busy';
    const c = evCost(V, ev, b.type, b.lvl + 1);
    if (town.mats < c.mats) return `Needs ${c.mats} ${V.materials.name}`;
    return null;
  }
  if (a === 'move') return !b ? 'No such building' : fits(V, town, b.type, ev.x, ev.y, b.id) ? null : "It doesn't fit there";
  if (a === 'job') {
    if (!ctx.petAt(ev.u, town.now)) return "That pet isn't yours";
    if (ev.to === '' || ev.to == null) return town.jobs[ev.u] ? null : 'Not in town';
    if (town.jobs[ev.u] === ev.to) return 'Already there';
    if (!town.jobs[ev.u] && placed(town) >= beds(V, town)) return 'No room: build or upgrade a Pet House';
    if (ev.to === 'roam') return null;
    const t = town.b[ev.to];
    if (!t || !isJob(t.type)) return 'No such job';
    if (t.lvl < 1) return 'Still being built';
    if (jobsIn(town, t.id).length >= slots(V, t)) return 'Every slot is taken';
    return null;
  }
  if (a === 'remove') {
    if (!b) return 'No such building';
    if (!canSell(b)) return `The ${V.buildings[b.type].name} can't be sold`;
    if (ev.m == null && !V.buildings[b.type].deco) return 'Only decorations can be taken away';
    if (b.type === 'house' && b.lvl >= 1) {   // pets in town need their beds
      const over = placed(town) - (beds(V, town) - at(V.buildings.house.beds, b.lvl));
      if (over > 0) return `Send ${over} pet${over > 1 ? 's' : ''} home first: they need these beds`;
    }
    return null;
  }
  if (a === 'collect') return ev.id === 'all' || ev.id === 'gift' || (b && resOf(b)) ? null : 'Nothing to collect';
  if (a === 'avatar') return ctx.petAt(ev.u, town.now) ? null : "That pet isn't yours";
  if (a === 'reward') return rewardWhyNot(V, town, ev, ctx);
  if (a === 'casino') return typeof ev.g === 'string' && [ev.in, ev.out, ev.n, ev.w].every(x => Number.isInteger(x) && x >= 0) ? null : 'Unknown round';
  return 'Unknown';
}
// the Casino's totals per game: { game: { in, out, n, w } }
export function casinoAdd(all, e) { const g = (all[e.g] ||= { in: 0, out: 0, n: 0, w: 0 }); g.in += e.in; g.out += e.out; g.n += e.n; g.w = Math.max(g.w, e.w); }
// ---------- rewards for playing in the valley (fishing, goals, finishing the day's to-dos) ----------
// Each reward is an event; its size comes from config (never from the event), and each kind has a daily limit
// (by UTC day; the to-do reward is once per to-do day, the player's own date, which must be near the event's time).
export const utcDay = t => Math.floor(t / DAY);
export function rewardOf(V, ev) {
  const R = V.rewards; if (!R) return null;
  if (ev.k === 'fish') return Number.isInteger(ev.r) && ev.r >= 0 && ev.r < R.fish.length ? { mats: R.fish[ev.r], coins: 0 } : null;
  if (ev.k === 'goal') return { mats: R.goal, coins: 0 };
  if (ev.k === 'game') return R.game ? { mats: R.game, coins: 0 } : null;
  if (ev.k === 'museum') { const M = V.museum; return M && Number.isInteger(ev.r) && ev.r >= 0 && ev.r < M.need.length ? { mats: M.mats[ev.r], coins: 0 } : null; }
  if (ev.k === 'day') return { mats: R.day[0], coins: R.day[1] };
  return null;
}
export function rewardsToday(town, k, t = town.now) { return town.rew[utcDay(t)]?.[k] || { n: 0, mats: 0 }; }
function rewardWhyNot(V, town, ev, ctx) {
  const w = rewardOf(V, ev); if (!w) return 'Unknown reward';
  if (ev.k === 'museum') {
    if (!ofType(town, 'museum').some(b => b.lvl >= 1)) return 'Build the Collection Museum first';
    if (town.museum.includes(ev.r)) return 'Already collected';
    if (!ctx.species || ctx.species(town.now) < V.museum.need[ev.r]) return `Own ${V.museum.need[ev.r]} different pets first`;
    return null;
  }
  if (ev.k === 'day') {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(ev.day || ''); if (!m) return 'Unknown day';
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3]); if (Math.abs(at - town.now) > 2 * DAY) return 'Unknown day';
    return town.days.includes(ev.day) ? 'Already claimed today' : null;
  }
  const got = rewardsToday(town, ev.k);
  if (got.n >= V.rewards.cap[ev.k]) return 'Daily reward limit reached';
  if (ev.k === 'fish' && got.mats + w.mats > V.rewards.fishMats) return 'Daily reward limit reached';
  return null;
}
function collectB(town, b) {
  const n = Math.floor(b.st + 1e-9); if (n <= 0) return 0;
  b.st -= n; if (b.type === 'bank') town.coinsIn += n; else town.mats += n;
  return n;
}
function apply(V, ctx, town, ev, t) {
  // pets that left you (traded, fused) leave their jobs
  for (const u of Object.keys(town.jobs)) if (!ctx.petAt(u, t)) delete town.jobs[u];
  const why = check(V, ctx, town, ev);
  if (why) { town.skipped.push({ eid: ev.eid, why }); return false; }
  const a = ev.a;
  if (a === 'found') {
    town.founded = t; town.giftDay = dayOf(V, t); town.mats = V.startMaterials;
    for (const s of START) town.b[s.id] = { ...s, lvl: 1, up: null, st: 0, at: t };
    String(ev.pets || '').split(',').filter(u => u && ctx.petAt(u, t)).slice(0, slots(V, town.b.bank)).forEach(u => { town.jobs[u] = 'bank'; });
    town.avatar = Object.keys(town.jobs)[0] || null;
  } else if (a === 'build') {
    const c = evCost(V, ev, ev.b, 1);
    town.mats -= c.mats; town.coinsOut += c.coins;
    town.b[ev.eid] = c.min > 0 ? { id: ev.eid, type: ev.b, x: ev.x, y: ev.y, o: ev.o || 0, lvl: 0, up: { to: 1, done: t + c.min * MIN }, st: 0, at: t, spent: c.mats }
      : { id: ev.eid, type: ev.b, x: ev.x, y: ev.y, o: ev.o || 0, lvl: 1, up: null, st: 0, at: t, spent: c.mats };   // decorations go up at once
  } else if (a === 'up') {
    const b = town.b[ev.id], c = evCost(V, ev, b.type, b.lvl + 1);
    town.mats -= c.mats; town.coinsOut += c.coins;
    b.up = { to: b.lvl + 1, done: t + c.min * MIN }; b.spent = (b.spent || 0) + c.mats;
  } else if (a === 'move') { const b = town.b[ev.id]; b.x = ev.x; b.y = ev.y; if (ev.o != null) b.o = ev.o; }
  else if (a === 'job') { if (!ev.to) delete town.jobs[ev.u]; else town.jobs[ev.u] = ev.to; }
  else if (a === 'collect') {
    if (ev.id === 'gift' || ev.id === 'all') { for (const g of giftsWaiting(V, town)) town.mats += g.mats; town.giftDay = dayOf(V, t); }
    if (ev.id === 'all') for (const b of list(town)) { if (resOf(b)) collectB(town, b); }
    else if (ev.id !== 'gift') collectB(town, town.b[ev.id]);
  } else if (a === 'avatar') town.avatar = ev.u;
  else if (a === 'remove') {
    const b = town.b[ev.id];
    if (resOf(b)) collectB(town, b);   // whatever was waiting inside is yours
    if (ev.m > 0) town.mats += Math.min(Math.floor(ev.m), sellValue(b));
    for (const u of jobsIn(town, b.id)) town.jobs[u] = 'roam';   // its workers stay in town
    delete town.b[b.id];
  }
  else if (a === 'casino') { town.coinsIn += ev.out; town.coinsOut += ev.in; casinoAdd(town.casino, ev); }
  else if (a === 'reward') {
    const w = rewardOf(V, ev), d = utcDay(t);
    town.mats += w.mats; town.coinsIn += w.coins; town.rewards.mats += w.mats; town.rewards.coins += w.coins;
    if (ev.k === 'day') { town.days.push(ev.day); if (town.days.length > 5) town.days.shift(); }
    else if (ev.k === 'museum') town.museum.push(ev.r);
    else { const r = (town.rew[d] ||= {}), g = (r[ev.k] ||= { n: 0, mats: 0 }); g.n++; g.mats += w.mats; for (const k of Object.keys(town.rew)) if (+k < d - 2) delete town.rew[k]; }
    if (ev.k === 'fish' && ev.f) { const f = (town.fish[ev.f] ||= { n: 0, best: 0 }); f.n++; f.best = Math.max(f.best, +ev.cm || 0); }
  }
  return true;
}

// ---------- replay ----------
// events: { event id: event } as stored (sorted, each gets eid = its key and ms = its time). ctx: { key, rate(pet) -> coins/day, petAt(uid, ms) -> pet you own at that time or null }.
// Returns the town as it is at `until` (ms; default: now).
export function sortEvents(events) {
  return Object.entries(events || {}).map(([eid, e]) => ({ ...e, eid, ms: ms(e.t) })).filter(e => e && e.a && Number.isFinite(e.ms))
    .sort((x, y) => x.ms - y.ms || (x.eid < y.eid ? -1 : x.eid > y.eid ? 1 : 0));
}
export function newTown(key) {
  return { key, founded: 0, now: 0, b: {}, jobs: {}, mats: 0, coinsIn: 0, coinsOut: 0, giftDay: 0, avatar: null,
    made: { coins: 0, mats: 0 }, done: [], skipped: [], last: 0, rew: {}, days: [], fish: {}, rewards: { mats: 0, coins: 0 }, museum: [], casino: {} };
}
export function replay(V, ctx, events, until = Date.now()) {
  const town = newTown(ctx.key);
  const turns = [...new Set([...(V.matRates || []).map(x => x[0]), ...(ctx.rateTurns || [])])].filter(x => x > 0).sort((a, b) => a - b);   // Bricks-rate and coin-rate changes: storage grows at the old rate up to each one
  let k = 0;
  const upTo = t => { while (k < turns.length && turns[k] <= t) advance(V, ctx, town, turns[k++]); };
  for (const ev of Array.isArray(events) ? events : sortEvents(events)) {
    if (ev.ms > until) break;
    upTo(ev.ms);
    advance(V, ctx, town, ev.ms);
    if (apply(V, ctx, town, ev, ev.ms)) town.last = ev.ms;
  }
  upTo(until);
  advance(V, ctx, town, until);
  return town;
}
// Try an event on a copy of the town at time t (for the UI, before saving it): null if it's fine, else why not.
export function tryEvent(V, ctx, events, ev, t = Date.now()) {
  const town = replay(V, ctx, events, t);
  return check(V, ctx, town, ev);
}
// Coins the town has added to your balance (collected from the Coin Bank) minus what you spent on building.
export const netCoins = town => town.coinsIn - town.coinsOut;
// When your equips stop earning (the town's founding), or null if you have no town yet.
export function foundedAt(events) {
  const f = sortEvents(events).find(e => e.a === 'found');
  return f ? f.ms : null;
}

// ---------- "while you were away" ----------
// Everything here comes from the events and the clock, so it's the same on every phone and on every reload.
const FLAVOR = [
  '{p} napped in the sun by the {b}.', '{p} chased a butterfly across the valley.', '{p} reorganised the {b} (badly).',
  '{p} held a tiny dance party at the {b}.', '{p} counted every coin in the bank. Twice.', '{p} built a sandcastle by the river.',
  '{p} told the other pets a very long story.', '{p} tried to climb the Town Hall.', '{p} planted a flower next to the {b}.',
  '{p} raced {q} around the Town Hall and won.', '{p} and {q} shared a snack.', '{p} found a shiny pebble.',
];
export function awayReport(V, ctx, events, since, now = Date.now()) {
  const evs = Array.isArray(events) ? events : sortEvents(events);
  const A = replay(V, ctx, evs, since), B = replay(V, ctx, evs, now);
  const done = B.done.filter(d => d.t > since && d.t <= now);
  const full = list(B).filter(b => resOf(b)).map(b => ({ b, s: storage(V, ctx, B, b) })).filter(x => x.s.full);
  const pets = Object.keys(B.jobs).sort();
  const r = makeRng(hash(`${V.seed}|${ctx.key}|away|${dayOf(V, now)}`));
  const pick = a => a.length ? a[Math.floor(r() * a.length)] : null;
  let story = null;
  if (pets.length) {
    const p = pick(pets), q = pick(pets.filter(u => u !== p)), b = B.b[B.jobs[p]] || B.b.hall;
    story = { text: pick(FLAVOR.filter(f => q || !f.includes('{q}'))), p, q, b: b.type };
  }
  return {
    hours: (now - since) / 36e5,
    coins: B.made.coins - A.made.coins, mats: B.made.mats - A.made.mats,
    done, full: full.map(x => x.b.id), gifts: giftsWaiting(V, B), story, town: B,
  };
}

// ---------- the best jobs (for the "auto" button and the pace simulation) ----------
// Coin Bank: your highest coin earners. Workshops: then the best remaining, matching kinds first.
export function bestPlan(V, ctx, town, pets) {
  // pets: [{ uid, pet }] you own. Returns { uid: bid|'roam' } within beds and slots.
  const room = beds(V, town), plan = {};
  const left = pets.filter(x => x.pet).slice().sort((a, b) => ctx.rate(b.pet) - ctx.rate(a.pet) || (a.uid < b.uid ? -1 : 1));
  const take = (bid, n, score) => {
    for (let i = 0; i < n && Object.keys(plan).length < room && left.length; i++) {
      left.sort((a, b) => score(b) - score(a) || (a.uid < b.uid ? -1 : 1));
      plan[left.shift().uid] = bid;
    }
  };
  for (const b of ofType(town, 'bank')) take(b.id, slots(V, b), x => power(V, ctx, b, x.pet));
  // Brick buildings: again and again, the best pet for the best free slot anywhere (so kinds end up in their own
  // building, where they work twice as hard)
  const mats = list(town).filter(b => RES[b.type] === 'mats' && b.lvl >= 1).sort((a, b) => (a.id < b.id ? -1 : 1));
  const free = Object.fromEntries(mats.map(b => [b.id, slots(V, b)]));
  while (Object.keys(plan).length < room && left.length) {
    let best = null;
    for (const b of mats) {
      if (free[b.id] <= 0) continue;
      for (let i = 0; i < left.length; i++) { const p = power(V, ctx, b, left[i].pet); if (!best || p > best.p) best = { p, b, i }; }
    }
    if (!best || best.p <= 0) break;
    plan[left[best.i].uid] = best.b.id; free[best.b.id]--; left.splice(best.i, 1);
  }
  return plan;
}
