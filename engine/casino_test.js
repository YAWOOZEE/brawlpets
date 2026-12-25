// Checks what every Casino game pays back over time (docs/valley/casino-rules.js): node engine/casino_test.js
// Exact sums where they are small, otherwise a long simulation with a fixed seed. Exits 1 if a game pays back 100% or more,
// or less than 90%.
const path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const src = require('fs').readFileSync(path.join(__dirname, '../docs/valley/casino-rules.js'), 'utf8');
  const R = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  let s = 12345; R.setRandom(() => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
  const only = process.argv[2]; let bad = 0;
  const show = (g, r, note = '', lo = .9) => { const ok = r < 1 && r >= lo; if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${g.padEnd(26)} ${(r * 100).toFixed(2)}%  ${note}`); };
  const test = (n, f) => { if (!only || n === only) f(); };
  test('slots', () => {
    const w = R.SLOT.sym.map(x => x.w), W = w.reduce((a, b) => a + b), N = w.length; let line = 0, hit = 0;
    for (let i = 0; i < N ** 5; i++) { let k = i, p = 1; const c = []; for (let j = 0; j < 5; j++) { c.push(k % N); p *= w[k % N] / W; k = Math.floor(k / N); } const x = R.linePay(c).x; line += p * x; if (x) hit += p; }
    const q = w[N - 1] / W, ch = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }, P = k => ch(15, k) * q ** k * (1 - q) ** (15 - k);
    const sc = R.SLOT.sym[N - 1].scatter; let star = P(3) * sc[0] + P(4) * sc[1], trig = P(3) + P(4), rest = 0; for (let k = 5; k <= 15; k++) rest += P(k); star += rest * sc[2]; trig += rest;
    const base = line + star, total = base + trig * R.SLOT.free * R.SLOT.freeX * base; let wins = 0, big = 0; for (let i = 0; i < 2e5; i++) { const r = R.slotResult(R.slotGrid()); if (r.x) wins++; if (r.x > 1) big++; }
    show('slots', total, `lines ${(line * 100).toFixed(1)}%, stars ${(star * 100).toFixed(1)}%, free spins 1 in ${(1 / trig).toFixed(0)}, a win ${(wins / 2e3).toFixed(1)}% of spins, a profit ${(big / 2e3).toFixed(1)}%`);
  });
  test('blackjack', () => {   // basic strategy
    const play = R1 => { for (;;) { if (R1.over) return; const h = R1.hands[R1.at], c = R.bjCan(R1), { t, soft } = R.bjTotal(h.cards), d = Math.min(10, R1.dealer[0].r) === 1 ? 11 : Math.min(10, R1.dealer[0].r), v = Math.min(10, h.cards[0].r);
      if (c.split && (v === 1 || v === 8 || ([2, 3, 7].includes(v) && d <= 7) || (v === 6 && d <= 6) || (v === 9 && d !== 7 && d < 10))) { R.bjAct(R1, 'split'); R1.n++; continue; }
      if (c.double && !soft && ((t === 11 && d < 11) || (t === 10 && d < 10) || (t === 9 && d >= 3 && d <= 6))) { R1.n++; R.bjAct(R1, 'double'); continue; }
      if (c.double && soft && ((t >= 17 && t <= 18 && d >= 3 && d <= 6) || (t >= 15 && t < 17 && d >= 4 && d <= 6) || (t >= 13 && t < 15 && d >= 5 && d <= 6))) { R1.n++; R.bjAct(R1, 'double'); continue; }
      R.bjAct(R1, soft ? (t >= 19 || (t === 18 && d <= 8) ? 'stand' : 'hit') : t >= 17 || (t >= 13 && d <= 6) || (t === 12 && d >= 4 && d <= 6) ? 'stand' : 'hit'); } };
    let inn = 0, out = 0; const N = 3e5; for (let i = 0; i < N; i++) { const g = R.bjStart(10); g.n = 1; play(g); inn += 10; for (const h of g.hands) out += R.bjPay(g, h); inn += g.hands.reduce((n, h) => n + h.bet, 0) - 10; }
    show('blackjack (good play)', 1 - (inn - out) / (N * 10), 'per starting bet');
  });
  test('roulette', () => { for (const k of ['n0', 'n17', 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3', 'c1', 'c2', 'c3']) { let x = 0; for (let n = 0; n < 37; n++) x += R.rouX(k, n); show('roulette ' + k, x / 37); } if (new Set(R.WHEEL).size !== 37) bad++; });
  test('poker', () => {   // simple strategy: hold made hands, four to a flush, pairs, high cards
    let out = 0; const N = 4e5, cnt = Array(9).fill(0);
    for (let i = 0; i < N; i++) { const d = Array.from({ length: 10 }, () => null), seen = new Set(); for (let j = 0; j < 10;) { const c = R.int(52); if (!seen.has(c)) { seen.add(c); d[j++] = { r: 1 + c % 13, s: Math.floor(c / 13) }; } }
      let h = d.slice(0, 5); const k = R.pokerHand(h), by = {}; h.forEach(c => by[c.r] = (by[c.r] || 0) + 1); let hold;
      if (k >= 0 && k <= 5) hold = h; else { const m = h.filter(c => by[c.r] > 1), fl = [0, 1, 2, 3].map(x => h.filter(c => c.s === x)).find(x => x.length === 4), hi = h.filter(c => c.r === 1 || c.r >= 11); hold = k >= 0 ? m : fl || (m.length ? m : hi.slice(0, 2)); }
      h = hold.concat(d.slice(5, 10 - hold.length)); const e = R.pokerHand(h); if (e >= 0) { cnt[e]++; out += R.POKER[e][1]; } }
    show('video poker (plain play)', out / N, cnt.join(' '));
  });
  test('baccarat', () => { const o = { player: 0, banker: 0, tie: 0 }, N = 3e5; for (let i = 0; i < N; i++) { const D = R.bacDeal(); for (const k in o) o[k] += R.bacX(k, D); } for (const k in o) show('baccarat ' + k, o[k] / N); });
  test('craps', () => { const prob = {}; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) (prob[a + b] ||= []).push([a, b]);
    for (const k of ['field', 'seven']) { let x = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) x += R.crapsRoll({ [k]: 1 }, 0, a, b).out[k]; show('craps ' + k, x / 36); }
    for (const k of ['pass', 'dont']) { let x = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) { const r = R.crapsRoll({ [k]: 1 }, 0, a, b); if (!r.point) { x += r.out[k]; continue; } let w = 0, t = 0; for (let c = 1; c < 7; c++) for (let d = 1; d < 7; d++) { const q = R.crapsRoll({ [k]: 1 }, r.point, c, d); if (!q.stay.length) { t++; w += q.out[k]; } } x += w / t; } show('craps ' + k, x / 36); } });
  test('wheel', () => R.BIG.x.forEach((x, i) => { const n = R.BIGW.filter(k => k === i).length; if (n !== R.BIG.n[i]) bad++; show('big wheel ' + x + '×', x * n / 50, `${n} of 50`); }));
  test('races', () => { let w = 0, p = 0, lo = 9, hi = 0, mx = 0, sim = 0; const N = 5e4; for (let i = 0; i < N; i++) { const f = R.raceField(); f.p.forEach((q, j) => { const a = q * f.win[j], b = f.top2[j] * f.place[j]; w += a / 6; p += b / 6; lo = Math.min(lo, a, b); hi = Math.max(hi, a, b); mx = Math.max(mx, f.win[j]); }); const o = R.raceOrder(f.p); sim += f.place[o[0]] / 6 + f.place[o[1]] / 6; }
    show('races win', w / N, `any single bet ${(lo * 100).toFixed(1)}% to ${(hi * 100).toFixed(1)}%, longest odds ${mx}×`); show('races place', p / N, `simulated ${(sim / N * 100).toFixed(1)}%`); if (hi >= 1) bad++; });
  test('plinko', () => { const b = [1, 12, 66, 220, 495, 792, 924, 792, 495, 220, 66, 12, 1]; for (const k in R.PLINKO) show('plinko ' + k, R.PLINKO[k].reduce((n, x, i) => n + x * b[i], 0) / 4096); });
  test('rocket', () => { const N = 2e6, m = [1.2, 2, 5, 20, 100], w = m.map(() => 0); for (let i = 0; i < N; i++) { const e = R.rocketEnd(); m.forEach((x, j) => { if (e >= x) w[j] += x; }); } m.forEach((x, j) => show(`rocket out at ${x}×`, w[j] / N)); });
  test('dig', () => { for (const n of R.MINES) { let lo = 9, hi = 0, q = 1; for (let k = 1; k <= 25 - n; k++) { q *= (25 - n - k + 1) / (25 - k + 1); const x = R.digX(n, k); if (x >= R.MINES_MAX) break; lo = Math.min(lo, q * x); hi = Math.max(hi, q * x); } show(`bone dig ${n} traps`, hi, `lowest ${(lo * 100).toFixed(1)}%`); } });
  test('hilo', () => { let lo = 9, hi = 0; for (let r = 1; r <= 13; r++) for (const d of ['hi', 'lo']) { const p = R.hiloP(r, d); let c = 0; for (let n = 1; n <= 13; n++) if (R.hiloWins(r, n, d)) c++; if (Math.abs(c / 13 - p) > 1e-9) { bad++; console.log('BAD hilo odds', r, d); } lo = Math.min(lo, p * R.hiloX(p)); hi = Math.max(hi, p * R.hiloX(p)); } show('higher or lower', hi, `lowest ${(lo * 100).toFixed(1)}%`); });
  test('hands', () => { const H = s => s.split(' ').map(x => ({ r: R.RANKS.indexOf(x.slice(0, -1)), s: 'shdc'.indexOf(x.slice(-1)) })), T = [['As Ks Qs Js 10s', 0], ['9h 8h 7h 6h 5h', 1], ['Ah 2h 3h 4h 5h', 1], ['9h 9s 9d 9c 2h', 2], ['9h 9s 9d 2c 2h', 3], ['2h 9h 4h Kh 7h', 4], ['As 2h 3d 4c 5h', 5], ['As Kh Qd Jc 10h', 5], ['Qs Kh Ad 2c 3h', -1], ['9h 9s 9d 2c 3h', 6], ['9h 9s 2d 2c 3h', 7], ['Jh Js 2d 4c 3h', 8], ['Ah As 2d 4c 3h', 8], ['10h 10s 2d 4c 3h', -1]];
    for (const [h, w] of T) if (R.pokerHand(H(h)) !== w) { bad++; console.log('BAD poker hand', h, R.pokerHand(H(h))); } console.log('ok  poker hands'); });
  console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
})();
