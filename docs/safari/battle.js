// Pet Safari battles. Pure and deterministic (only + - * /, no Math.random): the same commands on the same ticks give the
// same fight on both phones, so live battles run on Pet Siege's lockstep (siege/net.js).
//
// Pets hit on their own once a second. You decide: tap on the beat for extra energy, when to spend it on a special
// (stop the needle for power), when to shield, and when to tag in another pet (right after a special = bonus energy).

export const TPS = 10, HP = 130, LIMIT = 120 * TPS;
export const TYPES = [   // each one beats the next, the last beats the first
  { id: 'power', name: 'Power', icon: '💥', color: '#ff6b5e', treat: '🍖', treatName: 'Drumstick', why: 'Power smashes Spooky' },
  { id: 'spooky', name: 'Spooky', icon: '👻', color: '#9a7bff', treat: '🍪', treatName: 'Midnight cookie', why: 'Spooky silences Vibe' },
  { id: 'vibe', name: 'Vibe', icon: '🎵', color: '#ff7ad9', treat: '🍿', treatName: 'Popcorn', why: 'Vibe shatters Cosmic' },
  { id: 'cosmic', name: 'Cosmic', icon: '✨', color: '#4dc3ff', treat: '🍙', treatName: 'Rice star', why: 'Cosmic melts Sweet' },
  { id: 'sweet', name: 'Sweet', icon: '🍭', color: '#ffb02e', treat: '🍓', treatName: 'Berry', why: 'Sweet gums up Power' },
];
const KT = { brawler: 0, kaiju: 0, jaeger: 0, plush: 1, sin: 1, patient: 1, artist: 2, toy: 2, alchemy: 2, olympian: 3, titan: 3, gem: 3, prism: 3, candy: 4, fruit: 4, event: 4 };
export const typeOf = pet => KT[pet.kind] ?? 0;
export const STRONG = 1.3;
export const matchup = (a, b) => (a + 1) % 5 === b ? STRONG : (b + 1) % 5 === a ? 1 / STRONG : 1;
// Two specials per kind: a quick one and a big one [name, emoji]
export const MOVES = {
  brawler: [['Quick Shot', '🔫'], ['Super!', '💥']], kaiju: [['Tail Slam', '🦖'], ['Atomic Breath', '☢️']], jaeger: [['Rocket Fist', '🤖'], ['Disaster Core', '🌪️']],
  plush: [['Loose Stitch', '🧵'], ['Jump Scare', '🧸']], sin: [['Temptation', '😈'], ['Deadly Sin', '🔥']], patient: [['Side Effect', '💊'], ['Outbreak', '🧪']],
  artist: [['Ad-lib', '🎤'], ['Bass Drop', '🔊']], toy: [['Yo-yo Snap', '🪀'], ['Toy Box Riot', '🎁']], alchemy: [['Acid Flask', '⚗️'], ['Transmute', '🌀']],
  olympian: [['Pea Volley', '🌿'], ['Thunderbolt', '⚡']], titan: [['Moon Toss', '🌙'], ['Black Hole', '🕳️']], gem: [['Shard Swipe', '💎'], ['Fossil Quake', '🦴']], prism: [['Refraction', '🔷'], ['Prism Beam', '🌈']],
  candy: [['Syrup Splash', '🍬'], ['Sugar Crash', '🍭']], fruit: [['Juice Jet', '🧃'], ['Fruit Salad', '🍉']], event: [['Snowball', '❄️'], ['Holly Jolly', '🎄']],
};
export const SPECIALS = [{ cost: 40, dmg: 30 }, { cost: 70, dmg: 62 }];
// What a finish does in a fight: small, and always on a special that lands
export const FIN = { Frost: 'Specials slow their hits for 2 s', Aqua: 'Specials wash away 5 energy', Electric: 'Specials zap a benched pet too', Toxic: 'Specials poison for 4', Meteor: 'Specials hit 6% harder', Shadow: 'A quarter of a special gets past shields', Cosmic: 'Specials heal you 3', Rainbow: 'Specials give back 4 energy', Glitch: 'Every 3rd special hits 25% harder' };
const KB = { titan: .01, gem: .01, prism: .01, alchemy: .005, kaiju: .02, jaeger: .02, sin: .02 };
export const LEANS = [{ name: 'Bruiser', icon: '🥊', atk: 1.07, hp: .94, en: 1 }, { name: 'Guard', icon: '🪨', atk: .95, hp: 1.07, en: 1 }, { name: 'Quick', icon: '💨', atk: .96, hp: .98, en: 1.08 }];
const h32 = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 15)) >>> 0; };
export const leanOf = pet => LEANS[h32('lean' + pet.id) % 3];
export function stats(pet, boost = 1) {
  const L = leanOf(pet), k = 1 + (KB[pet.kind] || 0), s = pet.size;
  return { type: typeOf(pet), hp: Math.round(HP * L.hp * k * boost * (s === 'Titanic' ? 1.045 : s === 'Huge' ? 1.03 : 1)), atk: L.atk * k, en: L.en * (s === 'Mini' ? 1.045 : s === 'Tiny' ? 1.03 : 1) };
}
export function newBattle(teams, { boost = [1, 1], shields = [2, 2] } = {}) {
  return { tick: 0, phase: 'fight', sp: null, win: null, events: [], side: teams.map((t, i) => ({
    cur: 0, shields: shields[i], swapAt: 0, tagUntil: 0, need: 0,
    pets: t.slice(0, 3).map(pet => { const s = stats(pet, boost[i]); return { pet, ...s, max: s.hp, e: 0, next: TPS, beat: -1, slow: 0, tox: 0, n: 0 }; }) })) };
}
export const active = (g, p) => g.side[p].pets[g.side[p].cur];
const alive = s => s.pets.some(x => x.hp > 0);
const ev = (g, k, o = {}) => g.events.push({ k, ...o });
export const canSpecial = (g, p, i) => g.phase === 'fight' && !g.side[0].need && !g.side[1].need && active(g, p).hp > 0 && active(g, p).e >= SPECIALS[i].cost;
export const canSwap = (g, p, i) => { const s = g.side[p]; return g.phase === 'fight' && i !== s.cur && s.pets[i]?.hp > 0 && (s.need > 0 || g.tick >= s.swapAt); };
export const SP_TICKS = 28, SWAP_CD = 8 * TPS, FAINT = 5 * TPS;
function bringIn(g, p, i, forced) {
  const s = g.side[p], tag = !forced && g.tick <= s.tagUntil;
  s.cur = i; s.need = 0; if (!forced) s.swapAt = g.tick + SWAP_CD;
  const x = s.pets[i]; x.next = g.tick + TPS; if (tag) x.e = Math.min(100, x.e + 14);
  s.tagUntil = 0; ev(g, 'swap', { p, i, tag });
}
// c: { p: side, t: 'beat' | 's0' | 's1' | 'q0'..'q10' | 'shield' | 'swap0'..'swap2' }
export function apply(g, c) {
  if (g.phase === 'over') return;
  const s = g.side[c.p]; if (!s) return; const x = s.pets[s.cur], n = +c.t.slice(-1);
  if (c.t === 'beat') { if (g.phase === 'fight' && x.hp > 0 && x.beat !== x.next) { x.beat = x.next; x.e = Math.min(100, x.e + 3 * x.en); ev(g, 'beat', { p: c.p }); } }
  else if (c.t === 's0' || c.t === 's1') { if (canSpecial(g, c.p, n)) { x.e -= SPECIALS[n].cost; g.phase = 'special'; g.sp = { p: c.p, i: n, at: g.tick + SP_TICKS, q: 4, shield: false }; ev(g, 'charge', { p: c.p, i: n }); } }
  else if (c.t[0] === 'q') { if (g.sp && g.sp.p === c.p) g.sp.q = Math.max(0, Math.min(10, +c.t.slice(1) || 0)); }
  else if (c.t === 'shield') { if (g.sp && g.sp.p !== c.p && s.shields > 0 && !g.sp.shield) { g.sp.shield = true; s.shields--; } }
  else if (c.t.startsWith('swap')) { if (canSwap(g, c.p, n)) bringIn(g, c.p, n, s.need > 0); }
}
function hit(g, p, dmg) {   // side p's active pet takes damage
  const s = g.side[p], x = s.pets[s.cur]; x.hp = Math.max(0, x.hp - dmg);
  if (x.hp <= 0 && !s.need) { ev(g, 'faint', { p, i: s.cur }); if (alive(s)) s.need = g.tick + FAINT; else over(g, 1 - p); }
}
function over(g, w) { if (g.phase !== 'over') { g.phase = 'over'; g.win = w; ev(g, 'over', { win: w }); } }
function land(g) {
  const { p, i, q, shield } = g.sp, a = active(g, p), o = 1 - p, d = active(g, o), f = a.pet.finish; a.n++;
  let dmg = SPECIALS[i].dmg * a.atk * (0.6 + 0.04 * q) * matchup(a.type, d.type) * (f === 'Meteor' ? 1.06 : 1) * (f === 'Glitch' && a.n % 3 === 0 ? 1.25 : 1);
  g.phase = 'fight'; g.sp = null; g.side[p].tagUntil = g.tick + 2.5 * TPS;
  for (const s of g.side) for (const x of s.pets) x.next += SP_TICKS;   // everyone held still while it charged
  if (shield) dmg = f === 'Shadow' ? dmg * 0.25 : 1;
  ev(g, 'special', { p, i, q, shield, dmg, eff: matchup(a.type, d.type) });
  if (!shield) {
    if (f === 'Frost') d.slow = g.tick + 2 * TPS; else if (f === 'Aqua') d.e = Math.max(0, d.e - 5); else if (f === 'Toxic') d.tox = 4;
    else if (f === 'Cosmic') a.hp = Math.min(a.max, a.hp + 3); else if (f === 'Rainbow') a.e = Math.min(100, a.e + 4);
    else if (f === 'Electric') { const b = g.side[o].pets.find((y, k) => k !== g.side[o].cur && y.hp > 5); if (b) b.hp -= 4; }
  }
  hit(g, o, dmg);
}
export function step(g) {
  if (g.phase === 'over') return;
  g.tick++;
  if (g.phase === 'special') { if (g.tick >= g.sp.at) land(g); return; }
  for (let p = 0; p < 2; p++) { const s = g.side[p]; if (s.need && g.tick >= s.need) bringIn(g, p, s.pets.findIndex(x => x.hp > 0), true); }
  if (g.side[0].need || g.side[1].need) { for (const s of g.side) s.pets[s.cur].next++; return; }   // wait while someone picks
  const hits = [];
  for (let p = 0; p < 2; p++) {
    const x = active(g, p);
    if (x.tox > 0 && g.tick % 5 === 0) { x.tox--; hits.push([p, 1, true]); }
    if (g.tick >= x.next) { x.next = g.tick + (g.tick < x.slow ? 13 : TPS); x.e = Math.min(100, x.e + 8 * x.en); hits.push([1 - p, 5 * x.atk * matchup(x.type, active(g, 1 - p).type)]); }
  }
  for (const [p, d, tox] of hits) { if (g.phase === 'over') break; ev(g, 'hit', { p, d, tox: !!tox }); hit(g, p, d); }
  if (g.phase === 'fight' && g.tick >= LIMIT) { const f = s => s.pets.reduce((n, x) => n + x.hp / x.max, 0) / s.pets.length; over(g, f(g.side[0]) >= f(g.side[1]) ? 0 : 1); }
}
export const snapshot = g => JSON.stringify({ ...g, events: [] });
export const stateHash = g => h32(snapshot(g)).toString(36);

// ---------- the computer player ----------
// skill 0-1: how often it hits the beat, how well it stops the needle, and how smartly it shields and swaps. R: its own rng.
export function makeAI(p, skill, R) {
  let lastBeat = -1, sp = null, wait = 0, need = 0;
  return g => {
    const out = [], s = g.side[p], x = s.pets[s.cur], foe = active(g, 1 - p), cmd = t => out.push({ p, t });
    if (g.phase === 'over') return out;
    if (s.need) { if (!need) need = g.tick + 8; if (g.tick >= need) { const l = s.pets.map((y, i) => [y.hp > 0 ? (R() < skill ? matchup(typeOf(y.pet), foe.type) * 10 : 5) + y.hp / 100 : -1, i]).sort((a, b) => b[0] - a[0]); cmd('swap' + l[0][1]); need = 0; } return out; }
    if (g.phase === 'special') {
      if (sp !== g.sp.at) {
        sp = g.sp.at;
        if (g.sp.p === p) cmd('q' + Math.max(0, Math.min(10, Math.round(3 + 7 * skill + (R() - 0.5) * 5 * (1.2 - skill)))));
        else if (s.shields > 0) { const big = g.sp.i === 1, eff = matchup(foe.type, x.type) > 1, dies = SPECIALS[g.sp.i].dmg * matchup(foe.type, x.type) >= x.hp; const smart = dies ? .95 : big ? (eff ? .9 : .7) : .1; if (R() < smart * skill + .4 * (1 - skill)) cmd('shield'); }
      }
      return out;
    }
    if (x.next !== lastBeat && x.next - g.tick <= 2) { lastBeat = x.next; if (R() < skill * .9) cmd('beat'); }
    if (g.tick < wait) return out;
    if (canSpecial(g, p, 0)) {
      wait = g.tick + 4;
      const goBig = g.side[1 - p].shields === 0 || matchup(x.type, foe.type) > 1, kill = SPECIALS[0].dmg * .9 * matchup(x.type, foe.type) >= foe.hp;
      if (canSpecial(g, p, 1)) cmd('s1'); else if (R() < skill ? kill || !goBig || x.hp < 25 : R() < .3) cmd('s0');
      return out;
    }
    const bad = matchup(x.type, foe.type) < 1 || matchup(foe.type, x.type) > 1;
    if (bad && x.hp > 0 && g.tick >= s.swapAt && R() < skill * .12) { const i = s.pets.findIndex((y, k) => canSwap(g, p, k) && matchup(typeOf(y.pet), foe.type) >= 1 && matchup(foe.type, typeOf(y.pet)) <= 1); if (i >= 0) { cmd('swap' + i); wait = g.tick + 6; } }
    return out;
  };
}
