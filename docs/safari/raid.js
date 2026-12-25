// Pet Safari team-ups: two players' teams against one mega giant, at the same time. Pure and deterministic like battle.js
// (same commands on the same ticks = same fight on both phones), so it runs on the same lockstep.
//
// Nothing freezes: both players hit, charge and swap on their own. The giant winds up big attacks: a SLAM hits both players
// (each blocks for themselves), a BEAM hits one, and either player can spend a shield on it. Two specials landing close
// together are a DOUBLE TEAM. When all your pets are down you can still tap the beat to cheer energy to your teammate.
import { TPS, SPECIALS, SP_TICKS, SWAP_CD, FAINT, matchup, stats } from './battle.js?v=1';

export const LIMIT = 150 * TPS, SHIELDS = 3, WIND = 38, COMBO = 2.5 * TPS, DOUBLE = 1.4;
export const ATKS = { slam: { dmg: 30 }, beam: { dmg: 58 } };
export function newRaid(teams, boss, { hp = 1000, seed = 1 } = {}) {
  const b = stats(boss);
  return { tick: 0, phase: 'fight', win: null, rng: seed >>> 0, events: [], combo: null,
    boss: { pet: boss, type: b.type, atk: b.atk, hp, max: hp, next: TPS * 2, aim: 0, big: 9 * TPS, atkNow: null, n: 0, slow: 0, tox: 0, mad: false },
    side: teams.map(t => ({ cur: 0, shields: SHIELDS, swapAt: 0, tagUntil: 0, need: 0, out: false, sp: null, cheer: 0, dealt: 0,
      pets: t.slice(0, 3).map(pet => { const s = stats(pet); return { pet, ...s, max: s.hp, e: 0, next: TPS, beat: -1, n: 0 }; }) })) };
}
const rnd = g => { g.rng = (Math.imul(g.rng, 1664525) + 1013904223) >>> 0; return g.rng / 4294967296; };
const ev = (g, k, o = {}) => g.events.push({ k, ...o });
export const active = (g, p) => g.side[p].pets[g.side[p].cur];
export const up = (g, p) => { const s = g.side[p]; return !s.out && !s.need && s.pets[s.cur].hp > 0; };
export const canSpecial = (g, p, i) => g.phase === 'fight' && up(g, p) && !g.side[p].sp && active(g, p).e >= SPECIALS[i].cost;
export const canSwap = (g, p, i) => { const s = g.side[p]; return g.phase === 'fight' && !s.out && !s.sp && i !== s.cur && s.pets[i]?.hp > 0 && (s.need > 0 || g.tick >= s.swapAt); };
// Can player p still block what the giant is winding up? A beam at your teammate counts too.
export const canBlock = (g, p) => { const a = g.boss.atkNow, s = g.side[p]; return !!a && g.phase === 'fight' && s.shields > 0 && !s.out && (a.t === 'slam' ? !a.block[p] && up(g, p) : !a.block[a.p]); };
function bringIn(g, p, i, forced) {
  const s = g.side[p], tag = !forced && g.tick <= s.tagUntil; s.cur = i; s.need = 0; if (!forced) s.swapAt = g.tick + SWAP_CD;
  const x = s.pets[i]; x.next = g.tick + TPS; if (tag) x.e = Math.min(100, x.e + 14); s.tagUntil = 0; ev(g, 'swap', { p, i, tag });
}
// c: { p, t: 'beat' | 's0' | 's1' | 'q0'..'q10' | 'shield' | 'swap0'..'swap2' }
export function apply(g, c) {
  if (g.phase === 'over') return; const s = g.side[c.p]; if (!s) return; const x = s.pets[s.cur], n = +c.t.slice(-1);
  if (c.t === 'beat') {
    if (s.out) { const o = 1 - c.p; if (g.tick >= s.cheer && up(g, o)) { s.cheer = g.tick + TPS - 1; const y = active(g, o); y.e = Math.min(100, y.e + 3); ev(g, 'cheer', { p: c.p }); } }
    else if (up(g, c.p) && x.beat !== x.next) { x.beat = x.next; x.e = Math.min(100, x.e + 3 * x.en); ev(g, 'beat', { p: c.p }); }
  } else if (c.t === 's0' || c.t === 's1') { if (canSpecial(g, c.p, n)) { x.e -= SPECIALS[n].cost; s.sp = { i: n, at: g.tick + SP_TICKS, q: 4 }; ev(g, 'charge', { p: c.p, i: n }); } }
  else if (c.t[0] === 'q') { if (s.sp) s.sp.q = Math.max(0, Math.min(10, +c.t.slice(1) || 0)); }
  else if (c.t === 'shield') { if (canBlock(g, c.p)) { const a = g.boss.atkNow; s.shields--; const to = a.t === 'slam' ? c.p : a.p; a.block[to] = true; ev(g, 'shield', { p: c.p, to }); } }
  else if (c.t.startsWith('swap')) { if (canSwap(g, c.p, n)) bringIn(g, c.p, n, s.need > 0); }
}
function over(g, win) { if (g.phase !== 'over') { g.phase = 'over'; g.win = win; ev(g, 'over', { win }); } }
function hurt(g, p, dmg) {
  const s = g.side[p], x = s.pets[s.cur]; if (!up(g, p)) return; x.hp = Math.max(0, x.hp - dmg); if (x.hp > 0) return;
  s.sp = null; ev(g, 'faint', { p, i: s.cur });
  if (s.pets.some(y => y.hp > 0)) s.need = g.tick + FAINT; else { s.out = true; ev(g, 'out', { p }); if (g.side.every(y => y.out)) over(g, false); }
}
function hitBoss(g, p, dmg) {
  const b = g.boss; g.side[p].dealt += Math.min(b.hp, dmg); b.hp = Math.max(0, b.hp - dmg);
  if (!b.mad && b.hp > 0 && b.hp < b.max * .35) { b.mad = true; ev(g, 'mad'); } if (b.hp <= 0) over(g, true);
}
function land(g, p) {   // a player's special reaches the giant
  const s = g.side[p], a = s.pets[s.cur], { i, q } = s.sp, b = g.boss, f = a.pet.finish; s.sp = null; a.n++; a.next = g.tick + TPS; s.tagUntil = g.tick + 2.5 * TPS;
  const duo = !!g.combo && g.combo.p !== p && g.tick <= g.combo.until; g.combo = duo ? null : { p, until: g.tick + COMBO };
  const eff = matchup(a.type, b.type), dmg = SPECIALS[i].dmg * a.atk * (0.6 + 0.04 * q) * eff * (f === 'Meteor' ? 1.06 : 1) * (f === 'Glitch' && a.n % 3 === 0 ? 1.25 : 1) * (f === 'Shadow' ? 1.04 : 1) * (duo ? DOUBLE : 1);
  if (f === 'Frost') b.slow = g.tick + 2 * TPS; else if (f === 'Toxic') b.tox = 4; else if (f === 'Aqua') b.big += 4;
  else if (f === 'Cosmic') a.hp = Math.min(a.max, a.hp + 3); else if (f === 'Rainbow') a.e = Math.min(100, a.e + 4);
  else if (f === 'Electric' && up(g, 1 - p)) { const y = active(g, 1 - p); y.e = Math.min(100, y.e + 4); }
  ev(g, 'special', { p, i, q, dmg, eff, duo }); hitBoss(g, p, dmg);
}
export function step(g) {
  if (g.phase === 'over') return; g.tick++; const b = g.boss;
  for (let p = 0; p < 2; p++) {
    const s = g.side[p]; if (s.out) continue; if (s.need) { if (g.tick >= s.need) bringIn(g, p, s.pets.findIndex(x => x.hp > 0), true); continue; }
    const x = s.pets[s.cur];
    if (s.sp) { if (g.tick >= s.sp.at) land(g, p); else x.next = g.tick + TPS; }
    else if (g.tick >= x.next) { x.next = g.tick + TPS; x.e = Math.min(100, x.e + 8 * x.en); const d = 5 * x.atk * matchup(x.type, b.type); ev(g, 'hit', { p: 2, by: p, d }); hitBoss(g, p, d); }
    if (g.phase === 'over') return;
  }
  if (b.tox > 0 && g.tick % 5 === 0) { b.tox--; b.hp = Math.max(1, b.hp - 1); ev(g, 'hit', { p: 2, by: -1, d: 1, tox: true }); }
  const targets = [0, 1].filter(p => up(g, p)); if (!targets.length) { b.next++; b.big++; if (b.atkNow) b.atkNow.at++; return; }
  if (b.atkNow) {
    if (g.tick >= b.atkNow.at) {
      const a = b.atkNow; b.atkNow = null; b.next = g.tick + TPS; b.big = g.tick + (b.mad ? 8 : 11) * TPS; ev(g, 'boom', { t: a.t, p: a.p });
      for (const p of a.t === 'slam' ? targets : targets.filter(q => q === a.p)) { const d = a.block[p] ? 1 : ATKS[a.t].dmg * b.atk * matchup(b.type, active(g, p).type); ev(g, 'took', { p, d, block: a.block[p] }); hurt(g, p, d); }
    }
  } else if (g.tick >= b.big) {
    const t = rnd(g) < .5 ? 'slam' : 'beam'; b.atkNow = { t, p: targets[Math.floor(rnd(g) * targets.length)], at: g.tick + WIND, block: [false, false] }; b.n++; ev(g, 'wind', { t, p: b.atkNow.p });
  } else if (g.tick >= b.next) {
    b.aim = 1 - b.aim; const p = targets.includes(b.aim) ? b.aim : targets[0]; b.next = g.tick + (g.tick < b.slow ? 11 : b.mad ? 7 : 8);
    const d = 6 * b.atk * matchup(b.type, active(g, p).type); ev(g, 'hit', { p, by: 2, d }); hurt(g, p, d);
  }
  if (g.phase === 'fight' && g.tick >= LIMIT) over(g, false);
}
export const snapshot = g => JSON.stringify({ ...g, events: [] });
export const stateHash = g => { const s = snapshot(g); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

// Plays one side by itself: takes over for a teammate who lost signal (and tests the balance). R: its own rng.
export function makeAlly(p, skill, R) {
  let beat = -1, sp = 0, seen = 0, need = 0, wait = 0;
  return g => {
    const out = [], s = g.side[p], cmd = t => out.push({ p, t }), a = g.boss.atkNow; if (g.phase === 'over') return out;
    if (s.out) { if (g.tick >= s.cheer && R() < skill) cmd('beat'); return out; }
    const val = y => y.hp > 0 ? matchup(y.type, g.boss.type) / matchup(g.boss.type, y.type) + y.hp / 1000 : -1;
    if (s.need) { need ||= g.tick + 10; if (g.tick >= need) { need = 0; cmd('swap' + s.pets.map((y, i) => [R() < skill ? val(y) : y.hp > 0 ? R() : -1, i]).sort((c, d) => d[0] - c[0])[0][1]); } return out; } need = 0;
    if (a && a.at !== seen && a.at - g.tick < 14) { seen = a.at; if (canBlock(g, p) && (a.t === 'slam' ? R() < skill * .6 : R() < skill * (a.p === p ? .95 : .5))) cmd('shield'); }
    const x = s.pets[s.cur];
    if (s.sp) { if (s.sp.at !== sp) { sp = s.sp.at; cmd('q' + Math.max(0, Math.min(10, Math.round(3 + 7 * skill + (R() - .5) * 5 * (1.2 - skill))))); } return out; }
    if (x.next !== beat && x.next - g.tick <= 2) { beat = x.next; if (R() < skill * .9) cmd('beat'); }
    if (g.tick < wait) return out;
    const mate = g.side[1 - p].sp || (g.combo && g.combo.p !== p && g.combo.until > g.tick + SP_TICKS);
    if (canSpecial(g, p, 1)) cmd('s1'); else if (canSpecial(g, p, 0) && (x.hp < 25 || (mate && R() < skill * .5) || R() > skill)) { cmd('s0'); } if (canSpecial(g, p, 0)) wait = g.tick + 5;
    return out;
  };
}
