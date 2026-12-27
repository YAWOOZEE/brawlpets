// Pet Safari checks: saving rules, the map reader, wild odds against the egg shop, and battle balance.
//   node engine/safari_test.js [tiles folder]
const fs = require('fs'), path = require('path'), assert = require('assert');
const D = path.join(__dirname, '..', 'docs');
(async () => {
  const load = f => import('data:text/javascript;base64,' + fs.readFileSync(path.join(D, 'safari', f)).toString('base64'));
  const [R, W, B] = await Promise.all(['rules.js', 'world.js', 'battle.js'].map(load));
  const CFG = JSON.parse(fs.readFileSync(path.join(D, 'config.json'))), C = { ...CFG.safari, finishes: CFG.eggs.finishes, sizes: CFG.eggs.sizes };
  const pets = JSON.parse(fs.readFileSync(path.join(D, 'roster.json'))).pets;
  // ---- rules
  const e = (a, t, o) => ({ a, t: `2026-12-26T${t}:00Z`, day: '2026-12-26', ...o });
  const st = R.replay(C, { 'b1-10': e('keep', '10:00', { id: 'a', kind: 'fruit' }), 'b2-10': e('keep', '11:00', { id: 'b', kind: 'fruit', n: 40 }), 'b21-10': e('keep', '11:30', { id: 'c', kind: 'fruit', n: 5 }), 'b3-10': e('battle', '12:00', { vs: 'team', won: true }),
    'b4-10': e('battle', '12:01', { vs: 'team', won: true }), 'b5-10': e('battle', '12:02', { vs: 'giant', won: false }), 'b6-10': e('keep', '13:00', { id: 'z', kind: 'sin', day: '2026-01-01' }), 'b7-10': e('battle', '12:03', { vs: 'bogus', won: true }) });
  assert.deepEqual(st.kept.map(k => k.pet.id), ['a', 'b']); assert.equal(st.coins, 80 + 60); assert.deepEqual(st.record.team, { won: 2, lost: 0 });
  // ---- walking
  const at = (m, t, acc = 10) => ({ ll: [47 + m / 111195, 8], t: t * 1000, acc });
  assert.equal(W.walkCredit(C.walk, at(0, 0), at(5, 5)), -1); assert(Math.abs(W.walkCredit(C.walk, at(0, 0), at(50, 40)) - 50) < 1);
  assert.equal(W.walkCredit(C.walk, at(0, 0), at(500, 20)), 0); assert.equal(W.walkCredit(C.walk, at(0, 0), at(9000, 7200)), 1500);
  // ---- same place, same pets; every pet drawn from the roster
  const q = () => W.around(C, pets, C.seed, [34.05, -118.25], 1.8e12, 330, () => null, null);
  assert.deepEqual(q(), q()); const near = W.around(C, pets, C.seed, [34.0503, -118.2503], 1.8e12, 330, () => null, null), ids = new Map(q().wild.map(w => [w.key, w.pet.id]));
  assert(near.wild.filter(w => ids.has(w.key)).length > 5); for (const w of near.wild) if (ids.has(w.key)) assert.equal(ids.get(w.key), w.pet.id);
  // ---- odds: a day's best catch, valued by coins/day like the shop's eggs
  const rate = p => { const c = CFG.coins, f = c.finishMult[p.finish] || 0, s = c.sizeMult[p.size] || 0; let k = c.perDay[p.kind]; for (const [, x] of c.perDayFrom) if (x[p.kind]) k = x[p.kind]; return k * (f || s ? f + s : 1); };
  const rng = W.makeRng(7), eggC = tier => { const E = CFG.eggs, ks = {}; let sum = 0; for (const k of Object.keys(CFG.coins.perDay)) { const x = E[k + 'ChanceByTier']?.[tier]; if (x) { ks[k] = x; sum += x; } } ks.brawler = 1 - sum; return { kinds: ks, finishes: E.finishes, sizes: E.sizes, finishMult: E.boostByTier[tier], sizeMult: E.boostByTier[tier] }; };
  const avg = (n, f) => { let s = 0; for (let i = 0; i < n; i++) s += f(); return s / n; };
  console.log('coins/day of one egg:', ['common', 'rare', 'epic', 'mythic', 'legendary'].map((n, t) => `${n} ${avg(20000, () => rate(W.rollWild(eggC(t), pets, rng))).toFixed(0)}`).join(', '));
  for (const n of [1, 4, 8, 12]) console.log(`best of ${n} catches:`, ['street', 'park', 'city', 'campus'].map(hab => `${hab} ${avg(3000, () => Math.max(...Array.from({ length: n }, () => rate(W.rollWild(C, pets, rng, { hab }))))).toFixed(0)}`).join(', '));
  for (const n of [4, 8, 12]) console.log(`day's keeps (best ${C.keeps} of ${n}), coins/day together:`, ['street', 'park', 'city'].map(hab => `${hab} ${avg(3000, () => Array.from({ length: n }, () => rate(W.rollWild(C, pets, rng, { hab }))).sort((a, b) => b - a).slice(0, C.keeps).reduce((a, b) => a + b, 0)).toFixed(0)}`).join(', '));
  // ---- battles
  const run = (a, b, sa, sb, o) => { const g = B.newBattle([a, b], o), ai = [B.makeAI(0, sa, rng), B.makeAI(1, sb, rng)]; while (g.phase !== 'over') { for (const f of ai) for (const c of f(g)) B.apply(g, c); B.step(g); g.events.length = 0; } return g; };
  const byK = {}; for (const p of pets) (byK[p.kind] ||= []).push(p);
  const common = () => Array.from({ length: 3 }, () => { const k = rng() < .65 ? 'brawler' : 'artist'; return { kind: k, id: byK[k][Math.floor(rng() * byK[k].length)].id, finish: null, size: null }; });
  const any = (o = {}) => Array.from({ length: 3 }, () => { const k = Object.keys(byK)[Math.floor(rng() * 16)]; return { kind: k, id: byK[k][Math.floor(rng() * byK[k].length)].id, finish: null, size: null, ...o }; });
  const F = Object.keys(B.FIN), rare = () => Array.from({ length: 3 }, () => { const k = ['kaiju', 'jaeger', 'sin', 'titan', 'prism'][Math.floor(rng() * 5)]; return { kind: k, id: byK[k][Math.floor(rng() * byK[k].length)].id, finish: F[Math.floor(rng() * 9)], size: ['Titanic', 'Mini'][Math.floor(rng() * 2)] }; });
  const wr = (A, Bt, sa, sb, n = 2500, o) => { let w = 0, t = 0; for (let i = 0; i < n; i++) { const g = run(A(), Bt(), sa, sb, o); w += g.win === 0; t += g.tick; } return `${(w / n * 100).toFixed(0)}% (${(t / n / 10).toFixed(0)} s)`; };
  console.log('mirror', wr(any, any, .6, .6), '| rare vs common, same skill', wr(rare, common, .6, .6), '| plain mixed skill .9 vs .4', wr(any, any, .9, .4), '| good common vs sloppy rare', wr(common, rare, .9, .4));
  console.log('finishes vs plain:', F.map(f => `${f} ${wr(() => any({ finish: f }), any, .6, .6, 1500).split(' ')[0]}`).join(' '));
  console.log('sizes vs plain:', ['Huge', 'Tiny', 'Titanic', 'Mini'].map(s => `${s} ${wr(() => any({ size: s }), any, .6, .6, 1500).split(' ')[0]}`).join(' '));
  const giant = () => [{ ...any()[0], size: 'Huge' }];
  console.log('vs giant, skill .3/.6/.9:', [.3, .6, .9].map(s => wr(any, giant, s, .55, 1500, { boost: [1, C.giantHp] })).join(', '));
  // ---- team-ups: two players against a mega giant
  { const src = fs.readFileSync(path.join(D, 'safari', 'raid.js'), 'utf8').replace('./battle.js?v=1', 'data:text/javascript;base64,' + fs.readFileSync(path.join(D, 'safari', 'battle.js')).toString('base64')), A = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
    const go = (s, seed, r) => { const b = giant()[0], g = A.newRaid([any(), any()], b, { hp: C.raidHp, seed }), ai = [A.makeAlly(0, s, r), A.makeAlly(1, s, r)], log = []; const t0 = structuredClone(g); while (g.phase !== 'over') { for (const f of ai) for (const c of f(g)) { log.push([g.tick, c]); A.apply(g, c); } A.step(g); g.events.length = 0; } return { g, t0, log }; };
    const { g, t0, log } = go(.6, 9, rng); let i = 0; while (t0.phase !== 'over') { while (log[i]?.[0] === t0.tick) A.apply(t0, log[i++][1]); A.step(t0); t0.events.length = 0; } assert.equal(A.stateHash(t0), A.stateHash(g));   // same commands, same fight
    console.log('team-up vs mega giant, skill .3/.6/.9:', [.3, .6, .9].map(s => { let w = 0; for (let i = 0; i < 500; i++) w += go(s, i, rng).g.win; return (w / 5).toFixed(0) + '%'; }).join(', ')); }
  { const q = R.replay(C, { 'b1-10': e('battle', '10:00', { vs: 'giant', n: 2, won: true }), 'b2-10': e('battle', '11:00', { vs: 'giant', n: 2, won: true }), 'b3-10': e('battle', '12:00', { vs: 'giant', won: true }) }); assert.equal(q.coins, C.coins.raid.win + C.coins.giant.win); }
  { const q = R.replay(C, { 'b1-10': e('battle', '10:00', { vs: 'live', n: 4, won: false }), 'b2-10': e('battle', '11:00', { vs: 'live', n: 9, won: false }), 'b3-10': e('battle', '12:00', { vs: 'live', won: false }) });   // sold from the bag: paid up to the day's cap, and not a battle
    assert.equal(q.coins, 60); assert.deepEqual(q.record.live, { won: 0, lost: 1 }); assert.equal(q.feed.length, 1); assert.equal(R.sellPay(C, q, 3, '2026-12-26'), 0); assert.equal(R.sellPay(C, q, 3, '2026-12-27'), 18); }
  // ---- real map tiles, if given
  if (process.argv[2]) for (const f of fs.readdirSync(process.argv[2])) {
    const t0 = Date.now(), t = W.readTile(fs.readFileSync(path.join(process.argv[2], f))), [x, y] = f.split(/[-.]/).map(Number), ll = W.toLatLng(x + .5, y + .5, 14), c = {};
    const a = W.around(C, pets, C.seed, ll, 1.8e12, 900, (i, j) => i === x && j === y ? t : undefined, null); for (const w of a.wild) c[w.hab] = (c[w.hab] || 0) + 1;
    console.log(f, `${Date.now() - t0} ms`, JSON.stringify(c), 'giants', a.giants.length, 'stands', a.stands.length, a.stands.slice(0, 4).map(s => s.name).join(' / '));
  }
  console.log('all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
