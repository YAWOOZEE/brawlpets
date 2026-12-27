// The Casino's odds. Pure maths: no graphics, no DOM. engine/casino_test.js checks what every game pays back.
//
// Every multiplier (×) here is what comes BACK for each coin bet, the bet included: 2× on a 🪙 10 bet returns 🪙 20.
// Bets are always a multiple of 10, so one-decimal multipliers give whole coins.

// ---------- chance ----------
let src = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
export const setRandom = f => { src = f; };   // (tests only)
export const rand = () => src();
export const int = n => Math.floor(src() * n);
export const pickOf = a => a[int(a.length)];
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function weighted(w) { let r = src() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i; return w.length - 1; }
export const pays = (bet, x) => Math.floor(bet * x + 1e-6);

export const MIN_BET = 10;

// ---------- cards: { r: 1-13, s: 0-3 } ----------
export const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export function deck(n = 1) { const d = []; for (let k = 0; k < n; k++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push({ r, s }); return shuffle(d); }

// the same shuffled shoe on two phones, from a random seed (sfc32)
export const newSeed = () => Array.from({ length: 4 }, () => int(4294967296).toString(36)).join('.');
export function deckFrom(seed, n = 6) {
  let [a, b, c, d] = seed.split('.').map(x => parseInt(x, 36) | 0); const next = () => { const t = (a + b | 0) + d | 0; d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = (c << 21 | c >>> 11) + t | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 15; i++) next(); const l = []; for (let k = 0; k < n; k++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) l.push({ r, s });
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l;
}

// ---------- Paw Slots: 5 reels, 3 rows, 10 lines ----------
// w = how often it lands on each spot, pay = × the line's share of the bet (a tenth) for 3, 4 or 5 from the left.
export const SLOT = {
  sym: [
    { k: 'wild', w: 4, pay: [100, 400, 2000] }, { k: 'p1', w: 6, pay: [50, 200, 1000] }, { k: 'p2', w: 7, pay: [40, 150, 600] }, { k: 'p3', w: 8, pay: [28, 90, 400] },
    { k: 'seven', w: 10, pay: [18, 65, 250] }, { k: 'bell', w: 12, pay: [14, 40, 150] }, { k: 'melon', w: 14, pay: [9, 30, 100] }, { k: 'cherry', w: 16, pay: [7, 20, 60] }, { k: 'bone', w: 18, pay: [5, 14, 40] },
    { k: 'star', w: 4, scatter: [2, 10, 50] },   // anywhere: × the whole bet for 3, 4, 5, and free spins
  ],
  lines: [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1]],
  free: 8, freeX: 2,
};
const SW = SLOT.sym.map(s => s.w), WILD = 0, STAR = SLOT.sym.length - 1;
export const slotGrid = () => Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => weighted(SW)));   // [reel][row]
export function linePay(cells) {   // the best win on one line, as × the line bet
  let best = { x: 0, n: 0, s: -1 };
  let wl = 0; while (wl < 5 && cells[wl] === WILD) wl++;
  if (wl >= 3) best = { x: SLOT.sym[WILD].pay[wl - 3], n: wl, s: WILD };
  const s = cells[wl];
  if (wl < 5 && s !== STAR) { let n = wl; while (n < 5 && (cells[n] === s || cells[n] === WILD)) n++; if (n >= 3 && SLOT.sym[s].pay[n - 3] > best.x) best = { x: SLOT.sym[s].pay[n - 3], n, s }; }
  return best;
}
export function slotResult(grid) {   // { x: total × the whole bet, wins: [{ line, n, s, x }], stars, free }
  const wins = []; let x = 0;
  SLOT.lines.forEach((L, line) => { const w = linePay(L.map((row, reel) => grid[reel][row])); if (w.x) { wins.push({ line, ...w }); x += w.x / 10; } });
  const stars = grid.flat().filter(s => s === STAR).length, sx = stars >= 3 ? SLOT.sym[STAR].scatter[Math.min(stars, 5) - 3] : 0;
  return { x: Math.round((x + sx) * 10) / 10, wins, stars, starX: sx, free: stars >= 3 ? SLOT.free : 0 };
}

// ---------- Blackjack: 6 decks, dealer stands on every 17, blackjack pays 2.5×, double on any two, split once ----------
export function bjTotal(cards) { let t = 0, a = 0; for (const c of cards) { t += Math.min(10, c.r); if (c.r === 1) a++; } const soft = a > 0 && t + 10 <= 21; return { t: soft ? t + 10 : t, soft }; }
export const isBJ = cards => cards.length === 2 && bjTotal(cards).t === 21;
// A shared table is dealt from one shuffled shoe: seat 0, seat 1 and the dealer each take cards from their own part of it, so
// your hand never depends on how the other player plays theirs.
export function bjStart(bet, cards = deck(6), seat = 0) {
  const shoe = cards.slice(seat * 40, seat * 40 + 40), dshoe = cards.slice(80, 110), hand = [shoe.pop(), shoe.pop()], dealer = [dshoe.pop(), dshoe.pop()];
  const R = { shoe, dshoe, dealer, hands: [{ cards: hand, bet, done: false }], at: 0, split: false, over: false };
  if (isBJ(hand) || isBJ(dealer)) { R.hands[0].done = true; R.over = true; }
  return R;
}
export const bjCan = R => { const h = R.hands[R.at]; if (!h || R.over) return {}; const two = h.cards.length === 2, aces = R.split && h.cards[0].r === 1; return { hit: !aces, stand: true, double: two && !aces, split: two && !R.split && Math.min(10, h.cards[0].r) === Math.min(10, h.cards[1].r) }; };
function bjNext(R) {
  while (R.at < R.hands.length && R.hands[R.at].done) R.at++;
  if (R.at < R.hands.length) return;
  R.over = true;
  if (R.hands.some(h => bjTotal(h.cards).t <= 21)) while (bjTotal(R.dealer).t < 17) R.dealer.push((R.dshoe || R.shoe).pop());
}
export function bjAct(R, a) {   // hit, stand, double (the bet was doubled by the caller), split (the second bet was paid)
  const h = R.hands[R.at];
  if (a === 'hit') { h.cards.push(R.shoe.pop()); if (bjTotal(h.cards).t >= 21) h.done = true; }
  else if (a === 'stand') h.done = true;
  else if (a === 'double') { h.bet *= 2; h.dbl = true; h.cards.push(R.shoe.pop()); h.done = true; }
  else if (a === 'split') {
    const c = h.cards.pop(); R.split = true; h.cards.push(R.shoe.pop()); R.hands.push({ cards: [c, R.shoe.pop()], bet: h.bet, done: false });
    for (const x of R.hands) if (x.cards[0].r === 1 || bjTotal(x.cards).t === 21) x.done = true;   // split aces get one card each
  }
  bjNext(R);
}
export function bjPay(R, h) {   // coins back for one hand
  const p = bjTotal(h.cards).t, d = bjTotal(R.dealer).t, pb = !R.split && isBJ(h.cards), db = isBJ(R.dealer);
  if (p > 21) return 0; if (pb && db) return h.bet; if (pb) return pays(h.bet, 2.5); if (db) return 0;
  return d > 21 || p > d ? h.bet * 2 : p === d ? h.bet : 0;
}

// ---------- Roulette: one zero ----------
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export function rouX(k, n) {   // × back for bet k when the ball lands on n
  if (/^n\d+$/.test(k)) return +k.slice(1) === n ? 36 : 0;
  if (n === 0) return 0;
  switch (k) { case 'red': return REDS.has(n) ? 2 : 0; case 'black': return REDS.has(n) ? 0 : 2; case 'even': return n % 2 ? 0 : 2; case 'odd': return n % 2 ? 2 : 0; case 'low': return n <= 18 ? 2 : 0; case 'high': return n > 18 ? 2 : 0; }
  if (k[0] === 'd') return Math.ceil(n / 12) === +k[1] ? 3 : 0;   // d1-d3: dozens
  if (k[0] === 'c') return (n - 1) % 3 + 1 === +k[1] ? 3 : 0;     // c1-c3: columns
  return 0;
}

// ---------- Video Poker: jacks or better ----------
export const POKER = [['Royal flush', 250], ['Straight flush', 50], ['Four of a kind', 25], ['Full house', 9], ['Flush', 6], ['Straight', 4], ['Three of a kind', 3], ['Two pair', 2], ['Jacks or better', 1]];
export function pokerHand(cards) {   // index into POKER, or -1
  const cnt = {}; for (const c of cards) cnt[c.r] = (cnt[c.r] || 0) + 1;
  const v = Object.values(cnt).sort((a, b) => b - a), rs = Object.keys(cnt).map(Number).sort((a, b) => a - b), fl = cards.every(c => c.s === cards[0].s);
  const royal = rs.join() === '1,10,11,12,13', st = rs.length === 5 && (rs[4] - rs[0] === 4 || royal);
  if (st && fl) return royal ? 0 : 1; if (v[0] === 4) return 2; if (v[0] === 3 && v[1] === 2) return 3; if (fl) return 4; if (st) return 5; if (v[0] === 3) return 6; if (v[0] === 2 && v[1] === 2) return 7;
  return v[0] === 2 && +Object.keys(cnt).find(k => cnt[k] === 2 && (+k === 1 || +k >= 11)) ? 8 : -1;
}

// ---------- Baccarat: no commission (the Banker winning with 6 pays 1.5×), a tie pays 10× and hands back the other bets ----------
const bv = c => c.r >= 10 ? 0 : c.r;
export const bacTotal = cards => cards.reduce((n, c) => n + bv(c), 0) % 10;
export function bacDeal() {
  const d = deck(6), P = [d.pop(), d.pop()], B = [d.pop(), d.pop()];
  if (bacTotal(P) < 8 && bacTotal(B) < 8) {
    let t = null; if (bacTotal(P) <= 5) { const c = d.pop(); P.push(c); t = bv(c); }
    const b = bacTotal(B);
    if (t === null ? b <= 5 : b <= 2 || (b === 3 && t !== 8) || (b === 4 && t >= 2 && t <= 7) || (b === 5 && t >= 4 && t <= 7) || (b === 6 && (t === 6 || t === 7))) B.push(d.pop());
  }
  return bacScore(P, B);
}
export function bacScore(P, B) {
  const p = bacTotal(P), b = bacTotal(B); return { P, B, p, b, win: p > b ? 'player' : b > p ? 'banker' : 'tie' };
}
export const bacX = (k, D) => D.win === 'tie' ? (k === 'tie' ? 10 : 1) : k !== D.win ? 0 : k === 'banker' && D.b === 6 ? 1.5 : 2;

// ---------- Craps ----------
// pass / dont stay on the table until they win or lose; field and seven are for the next roll only.
export function crapsRoll(bets, point, a, b) {   // { out: { bet: × back }, stay: [bets that stay], point }
  const n = a + b, out = {}, stay = []; let pt = point;
  if (bets.field) out.field = n === 2 ? 3 : n === 12 ? 4 : [3, 4, 9, 10, 11].includes(n) ? 2 : 0;
  if (bets.seven) out.seven = n === 7 ? 5.8 : 0;
  let pass = null, dont = null;   // null = still going
  if (!point) { if (n === 7 || n === 11) { pass = 2; dont = 0; } else if (n === 2 || n === 3) { pass = 0; dont = 2; } else if (n === 12) { pass = 0; dont = 1; } else pt = n; }
  else if (n === point) { pass = 2; dont = 0; pt = 0; } else if (n === 7) { pass = 0; dont = 2; pt = 0; }
  if (bets.pass) { if (pass === null) stay.push('pass'); else out.pass = pass; }
  if (bets.dont) { if (dont === null) stay.push('dont'); else out.dont = dont; }
  return { n, out, stay, point: pt };
}

// ---------- the Big Wheel: 50 spaces, every bet pays back 96% ----------
export const BIG = { x: [2, 3, 8, 16, 48], n: [24, 16, 6, 3, 1] };
export const BIGW = (() => {   // spread the spaces evenly round the wheel
  const w = Array(50).fill(-1); w[0] = 4; for (const i of [12, 25, 38]) w[i] = 3; for (const i of [4, 9, 17, 30, 34, 43]) w[i] = 2;
  let a = 24, b = 16; for (let i = 0, k = 0; i < 50; i++) if (w[i] < 0) { const three = k % 5 === 1 || k % 5 === 3; w[i] = (three && b) || !a ? (b--, 1) : (a--, 0); k++; } return w;
})();

// ---------- Pet Races: six runners ----------
export function raceField() {   // chances (they add up to 1) and the odds from them: win, and place (first or second)
  const s = shuffle([9, 6.5, 5, 3.6, 2.4, 1.4]).map(x => x * (0.8 + src() * 0.4)), sum = s.reduce((a, b) => a + b, 0); return raceOdds(s.map(x => Math.round(x / sum * 1e4)));
}
export function raceOdds(k) {   // k: chances in ten-thousandths
  const all = k.reduce((a, b) => a + b, 0), p = k.map(x => x / all);
  const top2 = p.map((x, i) => x + p.reduce((n, y, j) => j === i ? n : n + y * x / (1 - y), 0));
  const odds = q => Math.max(1.1, Math.floor(0.975 / q * 10) / 10);
  return { k, p, top2, win: p.map(odds), place: top2.map(odds) };
}
export function raceOrder(p) { const left = p.map((x, i) => i), out = []; while (left.length) out.push(left.splice(weighted(left.map(i => p[i])), 1)[0]); return out; }

// ---------- Plinko: 12 rows, 13 slots ----------
const mirror = a => a.concat(a.slice(0, -1).reverse());
export const PLINKO = { low: mirror([8, 3, 1.6, 1.3, 1.1, 1, 0.5]), medium: mirror([30, 10, 3.8, 2, 1.1, 0.6, 0.3]), high: mirror([120, 24, 8, 2, 0.7, 0.2, 0.2]) };
export const plinkoPath = () => Array.from({ length: 12 }, () => int(2));

// ---------- Rocket: it blows up at a random height; P(reaching m) = 0.97 / m, up to 100× ----------
export const ROCKET_MAX = 100;
export const rocketEnd = () => Math.max(1, Math.min(ROCKET_MAX, Math.floor(97 / (1 - src())) / 100));
export const rocketAt = sec => Math.floor(Math.exp(0.16 * sec) * 100) / 100;

// ---------- Bone Dig (mines): 25 holes, n traps ----------
export const MINES = [1, 3, 5, 8, 12], MINES_MAX = 200;
export function digX(n, k) { if (!k) return 1; let q = 1; for (let i = 0; i < k; i++) q *= (25 - n - i) / (25 - i); return Math.min(MINES_MAX, Math.floor(97 / q + 1e-9) / 100); }
export const digBoard = n => shuffle(Array.from({ length: 25 }, (_, i) => i)).slice(0, n);

// ---------- Higher or Lower ----------
// Ties win, except next to the ends (nothing is lower than an A or higher than a K), where the choice is "different" or "same".
export function hiloP(r, dir) { if (r === 1) return dir === 'hi' ? 12 / 13 : 1 / 13; if (r === 13) return dir === 'lo' ? 12 / 13 : 1 / 13; return (dir === 'hi' ? 14 - r : r) / 13; }
export const hiloWins = (r, n, dir) => r === 1 ? (dir === 'hi' ? n > 1 : n === 1) : r === 13 ? (dir === 'lo' ? n < 13 : n === 13) : dir === 'hi' ? n >= r : n <= r;
export const HILO_MAX = 200;
export const hiloX = q => Math.min(HILO_MAX, Math.floor(97 / q + 1e-9) / 100);   // q = the chance of everything guessed right so far
export const card = () => ({ r: 1 + int(13), s: int(4) });
