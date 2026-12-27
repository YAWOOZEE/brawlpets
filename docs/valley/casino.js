// The Casino's tables: one full-screen game at a time, opened from the machines and tables in the room (casino-room.js).
// The odds live in casino-rules.js. Money: take() writes a bet down the moment it is made and book() writes the winnings down
// as soon as they are decided, before anything spins (ledger.js), so closing the page never changes a result. Games you
// decide on as you go (cards, digging, craps bets on the table) are kept on the phone and carry on when you come back.
import * as R from './casino-rules.js?v=2';
import { mates, cEnc, cDec, tag } from './casino-live.js?v=1';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('en-US');
const xs = x => (x >= 100 ? Math.round(x) : +x.toFixed(2)) + '×';
const thumb = id => `art/pets/sm/${encodeURIComponent(id)}.png`;
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem('bpv_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('bpv_' + k) : localStorage.setItem('bpv_' + k, JSON.stringify(v)); } catch { } } };
const TAU = Math.PI * 2, ease = k => 1 - (1 - k) ** 3;

// ---------- sounds, made in code ----------
let ac = null, sound = LS.get('cas_sound', true), fast = LS.get('cas_fast', false);
function tone(f0, f1, dur, vol = .1, at = 0, type = 'triangle') { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02); }
function hiss(dur, freq, vol, at = 0) { const t = ac.currentTime + at, n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start(t); }
const SND = {
  chip: () => { tone(2100, 1700, .05, .06); tone(2900, 2500, .04, .04, .03); }, tick: () => tone(1300, 900, .025, .035, 0, 'square'), card: () => hiss(.08, 2600, .35), stop: () => { tone(190, 90, .09, .16); hiss(.04, 900, .2); },
  peg: () => tone(900 + Math.random() * 700, 800, .035, .03), dice: () => { for (let i = 0; i < 5; i++) hiss(.04, 1400 + i * 200, .35, i * .07); }, dig: () => { hiss(.1, 700, .3); tone(620, 930, .12, .07, .05); }, boom: () => { hiss(.6, 260, 1); tone(140, 32, .5, .25); },
  up: () => tone(520, 780, .1, .07), lose: () => tone(300, 190, .22, .05), push: () => tone(520, 520, .12, .05), star: () => [880, 1320, 1760].forEach((f, i) => tone(f, f, .16, .07, i * .06)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .16, .09, i * .07)), big: () => [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f, .24, .11, i * .1)),
};
function sfx(n) { if (!sound) return; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); SND[n]?.(); } catch { } }
const buzz = p => { try { navigator.vibrate?.(p); } catch { } };

// ---------- the table you're at ----------
let H = null, T = null;
const CLOSED = Symbol('closed');
export const casinoOpen = () => !!T;
export const GAME_LIST = () => Object.entries(GAMES).map(([id, g]) => ({ id, name: g.name, icon: g.icon, shared: !!g.shared }));
// host.watch: look on while the other player plays a one-player game (nothing here can touch your coins then)
export function openCasino(id, host) {
  if (T) closeCasino(); H = host;
  const G = GAMES[id], root = $('#casino'), watching = !!host.watch; let base = H.coins(), delta = 0, held = 0, main = null, hideRes = 0;
  root.hidden = false; root.className = 'cas'; root.dataset.g = id;
  root.innerHTML = `<div class="cas-box"><div class="cas-head"><button class="cas-ic" data-c="x" aria-label="Leave the table">‹</button><b>${G.name}</b><span class="cas-bal" title="Your Paw Coins">🪙 <b></b></span>
      <button class="cas-ic" data-c="fast" aria-label="Fast mode">⚡</button><button class="cas-ic" data-c="how" aria-label="How to play">?</button></div>
    <div class="cas-mate" hidden></div><div class="cas-stage"></div><div class="cas-res" hidden></div><div class="cas-foot"></div><div class="cas-how" hidden></div></div>`;
  const t = T = {
    id, el: $('.cas-stage', root), foot: watching ? document.createElement('div') : $('.cas-foot', root), watching, max: H.max, busy: false, raf: 0, offs: [],
    bal: () => Math.floor(base + delta - held + 1e-6),
    take(n) { if (watching) return true; if (n > t.bal()) { t.say(`You need 🪙 ${fmt(n)} for that`, 'bad'); return false; } H.add(id, { in: n }); delta -= n; paint(); return true; },
    // winnings: written down now, shown when the returned function is called
    book(back, bet, n = 1) { if (watching || !bet) return () => { }; H.add(id, { out: back, n, w: Math.max(0, back - bet) }); delta += back; held += back; let done = false; return (part = back) => { if (done) return; if (part >= back) done = true; held -= part; back -= part; if (T === t) paint(); }; },
    round: watching ? { get: () => null, set() { } } : { get: () => LS.get(`casr_${H.key}_${id}`, null), set: v => LS.set(`casr_${H.key}_${id}`, v) },
    wait: ms => new Promise((ok, no) => setTimeout(() => T === t ? ok() : no(CLOSED), ms * (fast ? .4 : 1))),
    anim: (ms, f) => new Promise((ok, no) => { const t0 = performance.now(), d = ms * (fast ? .45 : 1); const step = now => { if (T !== t) return no(CLOSED); const k = Math.min(1, (now - t0) / d); f(k); k < 1 ? requestAnimationFrame(step) : ok(); }; requestAnimationFrame(step); }),
    loop(f) { let l = performance.now(); const step = now => { if (T !== t) return; f(now / 1000, Math.min(.05, (now - l) / 1000)); l = now; requestAnimationFrame(step); }; requestAnimationFrame(step); },
    async run(f) { if (t.busy) return; t.busy = true; root.classList.add('busy'); t.clear(); try { await f(); } catch (e) { if (e !== CLOSED) { console.error(e); t.say('Something went wrong. Your coins are safe.', 'bad'); } else return; } t.busy = false; root.classList.remove('busy'); t.idle?.(); },
    main(label, f, cls = '') { main = f; const b = $('.cas-go', t.foot); if (!b) return; if (b._l !== label) { b._l = label; b.innerHTML = label; } b.className = 'cas-go ' + cls; b.disabled = !f; },
    say(msg, cls = '') { const r = $('.cas-res', root); r.className = 'cas-res note ' + cls; r.innerHTML = msg; r.hidden = false; clearTimeout(hideRes); hideRes = setTimeout(() => { if (T === t) r.hidden = true; }, 2200); },
    clear() { clearTimeout(hideRes); $('.cas-res', root).hidden = true; },
    // the end of a round: bet = what went in, back = what came out
    result(bet, back, note = '') {
      t.mate.tell(); if (!bet) return t.say(note);
      const r = $('.cas-res', root), p = back - bet, big = back >= bet * 10; r.hidden = false; r.className = 'cas-res ' + (p > 0 ? 'win' : p === 0 ? 'push' : 'lose') + (big ? ' big' : '');
      r.innerHTML = `${watching ? `<small>${esc(t.mate.name)}</small>` : ''}<b>${p > 0 ? `+🪙 ${fmt(p)}` : p === 0 ? 'Bet back' : `−🪙 ${fmt(-p)}`}</b><small>${note ? note + (back ? ' · ' : '') : back ? '' : 'No win this time'}${p > 0 ? `🪙 ${fmt(back)} back for a 🪙 ${fmt(bet)} bet` : p === 0 ? `${watching ? 'the' : 'your'} 🪙 ${fmt(bet)} is returned` : back ? `🪙 ${fmt(back)} back for a 🪙 ${fmt(bet)} bet` : ''}</small>`;
      clearTimeout(hideRes); hideRes = setTimeout(() => { if (T === t) r.hidden = true; }, big ? 5200 : 2800);
      sfx(p > 0 ? big ? 'big' : 'win' : p === 0 ? 'push' : 'lose'); if (p > 0) { if (!watching) buzz(big ? [60, 40, 60, 40, 160] : 40); t.coins(big ? 46 : 14); }
    },
    coins(n) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const box = $('.cas-box', root), w = box.clientWidth, h = box.clientHeight; for (let i = 0; i < n; i++) { const e = document.createElement('i'); e.className = 'cas-pt'; e.textContent = i % 5 ? '🪙' : '✨'; e.style.left = w * (.5 + (Math.random() - .5) * .3) + 'px'; e.style.top = h * .5 + 'px'; box.append(e); const dx = (Math.random() - .5) * w * .9, up = 90 + Math.random() * h * .3; e.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(${dx * .6}px,${-up}px) scale(1.1) rotate(${dx}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${dx}px,${h * .4}px) scale(.8) rotate(${dx * 2}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.2,.6,.5,1)', delay: Math.random() * (n > 20 ? 500 : 120), fill: 'backwards' }).onfinish = () => e.remove(); } },
  };
  function paint() { $('.cas-bal b', root).textContent = fmt(t.bal()); t.onBal?.(); }
  const heads = () => { { const s = $('[data-c=snd]', root); if (s) s.textContent = sound ? '🔊 Sound on' : '🔇 Sound off'; } $('[data-c=fast]', root).classList.toggle('on', fast); };
  root.onclick = e => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'x') return closeCasino(); const mt = e.target.closest('[data-mate]')?.dataset.mate; if (mt) return t.mate.click(mt);
    if (c === 'snd') { sound = !sound; LS.set('cas_sound', sound); heads(); sfx('chip'); }
    if (c === 'fast') { fast = !fast; LS.set('cas_fast', fast); heads(); t.say(fast ? '⚡ Fast mode on' : 'Fast mode off'); }
    if (c === 'how') { const h = $('.cas-how', root); h.innerHTML = `<div class="cas-card0"><h3>${G.icon} ${G.name}</h3>${G.how(t)}<p class="cas-dim">× is what comes back for each coin you bet, your bet included. Up to 🪙 ${fmt(t.max)} a round here.</p><div class="cas-row"><button class="t" data-c="snd"></button><button class="cas-go" data-c="howx">Got it</button></div></div>`; h.hidden = false; heads(); }
    if (c === 'howx' || e.target.classList.contains('cas-how')) $('.cas-how', root).hidden = true;
    if (e.target.closest('.cas-go:not([data-c])') && main) main();
  };
  const key = e => { if (T !== t) return; e.stopImmediatePropagation(); if (e.type !== 'keydown') return; const how = $('.cas-how', root); if (e.key === 'Escape') { e.preventDefault(); if (!how.hidden) how.hidden = true; else closeCasino(); } if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); const b = $('.cas-foot .cas-go', root); if (how.hidden && b && !b.disabled) b.click(); } };
  addEventListener('keydown', key, true); t.offs.push(() => removeEventListener('keydown', key, true));
  const hide = () => { if (document.hidden) { t.onHide?.(); H.flush(); } }; document.addEventListener('visibilitychange', hide); t.offs.push(() => document.removeEventListener('visibilitychange', hide));
  const gone = () => t.onHide?.(); addEventListener('pagehide', gone); t.offs.push(() => removeEventListener('pagehide', gone));
  t.heldNow = () => held;
  root.classList.toggle('watching', watching);
  t.mate = mates(t, H, { shared: !!G.shared, watching, games: GAMES, fmt, esc, draw: h => { const s = $('.cas-mate', root); s.innerHTML = h; s.hidden = !h; } }); t.offs.push(t.mate.stop);
  heads(); paint(); G.start(t); paint(); t.mate.tick();
}
export function closeCasino() {
  const t = T; if (!t) return; t.onHide?.(); const left = t.heldNow(); T = null; for (const f of t.offs) f();
  const root = $('#casino'); root.hidden = true; root.innerHTML = ''; H.flush(); H.onClose(left);
}

// ---------- betting: one amount ----------
const STEPS = [10, 20, 30, 40, 50, 70, 100, 150, 200, 250, 300, 400, 500, 700, 1000];
function betBar(t, { label = b => `Play · 🪙 ${fmt(b)}`, go, extra = '' }) {
  const list = STEPS.filter(x => x <= t.max); let bet = Math.min(LS.get('casb_' + t.id, 20), list[list.length - 1]); if (!list.includes(bet)) bet = 10;
  t.foot.innerHTML = `${extra}<div class="cas-bet"><button data-s="-1" aria-label="Bet less">−</button><span>Bet<b></b></span><button data-s="1" aria-label="Bet more">+</button><button class="t" data-s="max">Max</button></div><button class="cas-go"></button>`;
  const bar = $('.cas-bet', t.foot);
  const draw = () => { $('b', bar).textContent = `🪙 ${fmt(bet)}`; const poor = t.bal() < bet; t.main(poor ? t.bal() < 10 ? 'Out of coins' : 'Not enough coins' : label(bet), poor ? null : () => go(bet)); };
  bar.onclick = e => { const s = e.target.closest('[data-s]')?.dataset.s; if (!s || t.locked || t.mate.waiting) return; const can = list.filter(x => x <= Math.max(10, t.bal())); bet = s === 'max' ? can[can.length - 1] : list[Math.max(0, Math.min(list.length - 1, list.indexOf(bet) + +s))]; LS.set('casb_' + t.id, bet); sfx('chip'); draw(); t.onBet?.(bet); };
  const api = { draw, get bet() { return bet; }, lock(on) { t.locked = on; bar.classList.toggle('off', on); } };
  t.onBal = () => { if (!t.busy && !t.locked && !t.mate.waiting) draw(); }; t.hold = on => { bar.classList.toggle('off', on); if (!on && !t.locked && !t.busy) draw(); };
  draw(); return api;
}
// ---------- betting: chips on a board ----------
// Spots are elements with data-b in the stage. fixed() = bets already on the table (paid for earlier).
// The game itself (roll, play, pay...) is in game, see casino-live.js.
function chipBoard(t, { word = 'Spin', ok = () => true, fixed = () => ({}), can = () => null, ...game }) {
  t.mate.G = game; const free = () => !t.busy && !t.mate.waiting;
  const vals = [10, 20, 50, 100, 200].filter(v => v <= t.max); let chip = Math.min(LS.get('casc_' + t.id, 10), vals[vals.length - 1]), bets = {}, hist = [], last = LS.get('casl_' + t.id, null);
  const sum = b => Object.values(b).reduce((n, x) => n + x, 0);
  t.foot.innerHTML = `<div class="cas-chips">${vals.map(v => `<button class="cas-chip c${v}" data-v="${v}" aria-label="${v} coin chip">${v}</button>`).join('')}<i></i><button class="t" data-a="undo">Undo</button><button class="t" data-a="clear">Clear</button><button class="t" data-a="again">Same again</button></div><button class="cas-go"></button>`;
  const draw = () => {
    const f = fixed(); $$('.cas-chip', t.foot).forEach(b => b.classList.toggle('on', +b.dataset.v === chip));
    $$('[data-b]', t.el).forEach(s => { let c = $('.cas-on:not(.fr)', s); const n = (bets[s.dataset.b] || 0) + (f[s.dataset.b] || 0); if (!n) return c?.remove(); if (!c) { c = document.createElement('i'); c.className = 'cas-on'; s.append(c); } c.textContent = n; c.classList.toggle('fix', !!f[s.dataset.b]); });
    t.mate.bets(bets); if (t.mate.waiting) return; const n = sum(bets), a = $('[data-a=again]', t.foot); a.disabled = !last || n > 0 || sum(last) > t.bal() || sum(last) > t.max; $('[data-a=undo]', t.foot).disabled = $('[data-a=clear]', t.foot).disabled = !n;
    const good = n || sum(f); t.main(good ? n ? `${word} · 🪙 ${fmt(n)}` : word : t.bal() < 10 ? 'Out of coins' : 'Tap the table to bet', good && ok(bets) ? () => t.mate.start(bets, n) : null);
  };
  t.begun = b => { last = { ...b }; LS.set('casl_' + t.id, last); bets = {}; hist = []; }; t.hold = on => { t.foot.firstChild.classList.toggle('off', on); if (!on && !t.busy) draw(); };
  t.friendChips = b => { $$('.cas-on.fr', t.el).forEach(c => c.remove()); for (const [k, n] of Object.entries(b)) $(`[data-b="${k.replace(/[^a-z0-9]/g, '')}"]`, t.el)?.insertAdjacentHTML('beforeend', `<i class="cas-on fr">${+n || ''}</i>`); };
  const place = (k, v) => { if (!free()) return; const why = can(k); if (why) return t.say(why); const n = sum(bets) + sum(fixed()); if (n + v > t.max) return t.say(`The table limit is 🪙 ${fmt(t.max)} a round`); if (sum(bets) + v > t.bal()) return t.say('Not enough coins for that chip', 'bad'); t.clear(); bets[k] = (bets[k] || 0) + v; hist.push([k, v]); sfx('chip'); draw(); };
  t.el.addEventListener('click', e => { const s = e.target.closest('[data-b]'); if (s) place(s.dataset.b, chip); });
  t.foot.addEventListener('click', e => {
    const v = e.target.closest('[data-v]')?.dataset.v, a = e.target.closest('[data-a]')?.dataset.a; if (!free()) return;
    if (v) { chip = +v; LS.set('casc_' + t.id, chip); sfx('chip'); }
    if (a === 'undo') { const h = hist.pop(); if (h) { bets[h[0]] -= h[1]; if (!bets[h[0]]) delete bets[h[0]]; } } if (a === 'clear') { bets = {}; hist = []; }
    if (a === 'again') for (const [k, n] of Object.entries(last)) if (!can(k)) { bets[k] = n; hist.push([k, n]); sfx('chip'); }
    if (v || a) draw();
  });
  t.onBal = () => { if (free()) draw(); }; t.idle = draw; draw();
  return { draw, wipe() { bets = {}; hist = []; draw(); }, show(b) { $$('.cas-on:not(.fr)', t.el).forEach(c => c.remove()); for (const [k, n] of Object.entries(b)) { const s = $(`[data-b="${k}"]`, t.el); if (s && n) s.insertAdjacentHTML('beforeend', `<i class="cas-on">${n}</i>`); } }, mark(f) { $$('[data-b]', t.el).forEach(s => s.classList.toggle('hit', f(s.dataset.b))); } };
}
const cardHTML = (c, o = {}) => c ? `<div class="cas-pc ${c.s === 1 || c.s === 2 ? 'red' : ''} ${o.cls || ''}" ${o.at || ''}><b>${R.RANKS[c.r]}</b><i>${R.SUITS[c.s]}</i><u>${R.SUITS[c.s]}</u></div>` : `<div class="cas-pc back ${o.cls || ''}"><s>🐾</s></div>`;
function canvas(t, w, h, cls = '') { const cv = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); cv.width = w * k; cv.height = h * k; cv.className = 'cas-cv ' + cls; cv.style.aspectRatio = `${w} / ${h}`; const x = cv.getContext('2d'); x.scale(k, k); return [cv, x]; }

const GAMES = {
  // ================= Paw Slots =================
  slots: {
    name: 'Paw Slots', icon: '🎰',
    how: t => `<p>Match 3, 4 or 5 of the same from the left on any of the 10 lines. 🐾 WILD stands in for anything except ⭐. Three ⭐ anywhere give ${R.SLOT.free} free spins where every win counts double.</p>
      <table class="cas-tab"><tr><td></td><th>3</th><th>4</th><th>5</th></tr>${R.SLOT.sym.map((s, i) => `<tr><td>${slotSym(i)}</td>${(s.scatter || s.pay.map(x => x / 10)).map(x => `<td>${xs(x)}</td>`).join('')}</tr>`).join('')}</table><p class="cas-dim">Times your whole bet. The three pets are your best earners. Pays back about 98% over time.</p>`,
    start(t) {
      const cell = i => `<div class="cas-sym s-${R.SLOT.sym[i].k}">${slotSym(i)}</div>`; let grid = R.slotGrid(), auto = 0;
      t.el.innerHTML = `<div class="cas-slot"><div class="cas-marq"><span>PAW SLOTS</span></div><div class="cas-reels">${grid.map(c => `<div class="cas-reel"><div>${c.map(cell).join('')}</div></div>`).join('')}<svg viewBox="0 0 50 30" preserveAspectRatio="none"></svg></div><div class="cas-line">Good luck!</div></div>`;
      const reels = $$('.cas-reel>div', t.el), line = $('.cas-line', t.el), svg = $('svg', t.el), box = $('.cas-slot', t.el); let loopId = 0;
      const bar = betBar(t, { label: b => `Spin · 🪙 ${fmt(b)}`, go: b => t.run(() => spin(b)), extra: '<button class="cas-auto t">Auto</button>' });
      const ab = $('.cas-auto', t.foot); ab.onclick = () => { auto = auto ? 0 : 1; ab.classList.toggle('on', !!auto); ab.textContent = auto ? 'Stop auto' : 'Auto'; sfx('chip'); if (auto && !t.busy) next(); };
      const next = () => { if (T !== t || !auto || t.busy) return; if (t.bal() < bar.bet) { ab.click(); return; } t.run(() => spin(bar.bet)); };
      t.idle = () => { bar.lock(false); bar.draw(); if (auto) setTimeout(next, fast ? 250 : 700); };
      const lines = wins => { clearInterval(loopId); svg.innerHTML = ''; $$('.cas-sym', t.el).forEach(s => s.classList.remove('hit', 'dim')); if (!wins.length) return; let i = 0;
        const one = () => { if (T !== t) return clearInterval(loopId); const all = i === 0, ws = all ? wins : [wins[(i - 1) % wins.length]]; $$('.cas-sym', t.el).forEach(s => { s.classList.remove('hit'); s.classList.add('dim'); }); svg.innerHTML = ws.map(w => `<polyline points="${R.SLOT.lines[w.line].map((r, k) => `${k * 10 + 5},${r * 10 + 5}`).join(' ')}" style="stroke:hsl(${w.line * 36},90%,65%)"/>`).join('');
          for (const w of ws) for (let k = 0; k < w.n; k++) { const s = reels[k].children[R.SLOT.lines[w.line][k]]; s?.classList.add('hit'); s?.classList.remove('dim'); } i++; };
        one(); if (wins.length > 1) loopId = setInterval(one, 1100); };
      async function turn(to) {
        lines([]); let stars = 0; const jobs = to.map((col, r) => {
          const n = 10 + r * 5, slow = stars >= 2, el = reels[r]; stars += col.filter(s => s === R.SLOT.sym.length - 1).length;
          el.innerHTML = col.map(cell).join('') + Array.from({ length: n }, () => cell(R.int(9))).join('') + grid[r].map(cell).join('');
          const total = n + 3, d = (620 + r * 260 + (slow ? 900 : 0)) * (fast ? .45 : 1); el.parentElement.classList.toggle('hot', slow);
          const a = el.animate([{ transform: `translateY(${-total / (total + 3) * 100}%)` }, { transform: 'translateY(1.2%)', offset: .93 }, { transform: 'translateY(0)' }], { duration: d, easing: 'cubic-bezier(.3,.55,.35,1)' });
          return new Promise(ok => { a.onfinish = () => { el.innerHTML = col.map(cell).join(''); el.parentElement.classList.remove('hot'); sfx(col.includes(R.SLOT.sym.length - 1) ? 'star' : 'stop'); buzz(8); ok(); }; });
        });
        await Promise.all(jobs); grid = to; await t.wait(60);
      }
      const gE = g => g.flat().join(''), gD = s => [0, 1, 2, 3, 4].map(i => [...s.slice(i * 3, i * 3 + 3)].map(Number)); t.watch = v => t.run(() => spin(v.b, v));
      async function spin(bet, w) {   // w: the other player's spin, when you're watching
        if (!t.take(bet)) { if (auto) ab.click(); return; } bar.lock(true);
        const g = w ? gD(w.g) : R.slotGrid(), r = R.slotResult(g), frees = r.free ? Array.from({ length: r.free }, (_, i) => { const f = w ? gD(w.f[i]) : R.slotGrid(); return [f, R.slotResult(f)]; }) : [];
        const w0 = R.pays(bet, r.x), fw = frees.map(([, q]) => R.pays(bet, q.x * R.SLOT.freeX)), all = w0 + fw.reduce((a, b) => a + b, 0), show = t.book(all, bet); t.mate.show({ n: Date.now(), b: bet, g: gE(g), f: frees.length ? frees.map(([f]) => gE(f)) : undefined });
        line.textContent = 'Spinning…'; await turn(g); lines(r.wins); if (w0 && frees.length) show(w0);
        line.innerHTML = w0 ? `Lines and stars pay 🪙 ${fmt(w0)}` : 'No win this time';
        if (frees.length) {
          box.classList.add('free'); sfx('big'); buzz([60, 40, 120]); line.innerHTML = `⭐ ${r.free} FREE SPINS! Wins count double ⭐`; await t.wait(1900); let sum = w0;
          for (let i = 0; i < frees.length; i++) { line.innerHTML = `Free spin ${i + 1} of ${frees.length} · won 🪙 ${fmt(sum)}`; await turn(frees[i][0]); lines(frees[i][1].wins); if (fw[i]) { sum += fw[i]; sfx('win'); if (i < frees.length - 1) show(fw[i]); line.innerHTML = `Free spin ${i + 1}: +🪙 ${fmt(fw[i])} · won 🪙 ${fmt(sum)}`; await t.wait(800); } else await t.wait(200); }
          box.classList.remove('free'); line.innerHTML = `Free spins over: 🪙 ${fmt(all)} in all`;
        }
        show(); if (all) t.result(bet, all); else sfx('lose');
      }
    },
  },
  // ================= Blackjack =================
  blackjack: {
    shared: true, name: 'Blackjack', icon: '🃏',
    how: () => `<p>Get closer to 21 than the dealer without going over. Face cards are 10, an ace is 1 or 11. The dealer draws to 16 and stands on 17.</p><ul><li><b>Win</b> 2×, <b>Blackjack</b> (an ace and a ten) 2.5×, a draw returns your bet.</li><li><b>Double</b>: double your bet for exactly one more card.</li><li><b>Split</b> a pair into two hands, with a second bet. Split aces get one card each.</li></ul><p>Together at the table, you both play your own hand against the same dealer. The dealer turns over when you’re both done.</p><p class="cas-dim">Six decks, shuffled every hand. Played well it pays back about 99.4%.</p>`,
    start(t) {
      t.el.innerHTML = '<div class="cas-felt"><div class="cas-seat dealer"></div><div class="cas-arc">BLACKJACK PAYS 2.5×<small>Dealer stands on 17</small></div><div class="cas-hands fr"></div><div class="cas-hands me"></div></div>';
      const D = $('.dealer', t.el), P = $('.cas-hands.me', t.el), Q = $('.cas-hands.fr', t.el); let G = null, FG = null, shoe = null, moved = 0, open = false, moves = '', seen = new Set(), bar;
      const cards = (l, id, hide) => l.map((c, i) => { const k = id + i + (hide && i === 1 ? 'h' : ''), nw = !seen.has(k); seen.add(k); return cardHTML(hide && i === 1 ? null : c, { cls: nw ? 'new' : '' }); }).join('');
      const tot = l => { const v = R.bjTotal(l); return l.length === 2 && v.t === 21 ? '21' : v.soft && v.t < 21 ? `${v.t - 10} / ${v.t}` : v.t; };
      const draw = (hide, dn = 99) => {
        const on = G || FG, dc = on ? dealer().slice(0, dn) : []; D.innerHTML = `<div class="cas-cards">${on ? cards(dc, 'd', hide) : cardHTML(null) + cardHTML(null)}</div><span class="cas-tot">Dealer ${on ? hide ? tot([dc[0]]) : tot(dc) : ''}</span>`;
        Q.innerHTML = FG ? `<div class="cas-fn">${esc(t.mate.name)}</div>` + FG.hands.map((h, i) => `<div class="cas-seat ${!FG.over && i === FG.at ? 'on' : ''} ${h.res || ''}"><div class="cas-cards">${cards(h.cards, 'f' + i + (FG.split ? 's' : '') + '-', false)}</div><span class="cas-tot">${tot(h.cards)}${R.bjTotal(h.cards).t > 21 ? ' bust' : ''} · 🪙 ${fmt(h.bet)}${h.msg ? ` · ${h.msg}` : ''}</span></div>`).join('') : '';
        P.hidden = !G && !!FG; P.innerHTML = (G ? G.hands : [{ cards: [], bet: 0 }]).map((h, i) => `<div class="cas-seat ${G && !G.over && i === G.at && G.hands.length > 1 ? 'on' : ''} ${h.res || ''}"><div class="cas-cards">${G ? cards(h.cards, 'p' + i + (G.split ? 's' : '') + '-', false) : cardHTML(null) + cardHTML(null)}</div><span class="cas-tot">${G ? `${tot(h.cards)}${R.bjTotal(h.cards).t > 21 ? ' bust' : ''} · 🪙 ${fmt(h.bet)}${h.msg ? ` · ${h.msg}` : ''}` : 'Your hand'}</span></div>`).join('');
      };
      // the other player's hand, worked out from the shoe and the moves they send
      const seat = t.mate.first ? 0 : 1, dealer = () => { const a = G?.dealer || [], b = FG?.dealer || []; return b.length > a.length ? b : a; };
      let sig = ''; const friend = f => {
        if (!t.inRound || !shoe) return; const q = t.mate.theirs(); if (!q) return; const s = JSON.stringify(q); if (s === sig) return; sig = s; moved = Date.now();
        FG = R.bjStart(+q[0].b || 0, shoe, 1 - seat); for (const m of String(q[2] || '')) { const c = R.bjCan(FG), a = { h: 'hit', s: 'stand', d: 'double', p: 'split' }[m]; if (a && c[a]) R.bjAct(FG, a); } if (!open) draw(true);
      };
      t.mate.G = { tick: friend, roll: () => R.newSeed(), play: (v, b, n) => t.run(() => deal(v, n)), joined: f => { if (G && !G.over || !f.go || f.p?.[0] !== f.go[0] || !f.p[1]) return false; const g = R.bjStart(+f.p[1].b || 0, R.deckFrom(f.go[1]), 1 - seat); for (const m of String(f.x || '')) if (!g.over) R.bjAct(g, { h: 'hit', s: 'stand', d: 'double', p: 'split' }[m]); return !g.over; }, status: f => t.inRound && FG ? FG.over ? 'is done' : G?.over || !G ? 'is still playing…' : 'is playing their hand' : '' };
      const betting = () => { bar = betBar(t, { label: b => `Deal · 🪙 ${fmt(b)}`, go: b => t.mate.start({ b }, b) }); };
      const acts = () => {
        const c = R.bjCan(G), h = G.hands[G.at], more = t.bal() >= h.bet;
        t.foot.innerHTML = `<div class="cas-acts"><button data-m="hit" ${c.hit ? '' : 'disabled'}>👆 Hit</button><button data-m="stand">✋ Stand</button><button data-m="double" ${c.double && more ? '' : 'disabled'}>Double <small>+🪙 ${fmt(h.bet)}</small></button><button data-m="split" ${c.split && more ? '' : 'disabled'}>Split <small>+🪙 ${fmt(h.bet)}</small></button></div>`;
        $('.cas-acts', t.foot).onclick = e => { const a = e.target.closest('[data-m]')?.dataset.m; if (a) t.run(() => act(a)); };
      };
      t.idle = () => { if (G && !G.over) acts(); else betting(); };
      async function deal(v, b) {   // b = 0: you sit this one out and look on
        seen = new Set(); shoe = R.deckFrom(v); G = FG = null; sig = moves = ''; open = false; moved = Date.now(); t.inRound = true; let show = null;
        if (b) { G = R.bjStart(b, shoe, seat); G.paid = b; show = settle(); } friend(); draw(true); for (let i = 0; i < 4; i++) { sfx('card'); await t.wait(110); } await t.wait(250); if (!G || G.over) await finish(show);
      }
      async function act(a) {
        const h = G.hands[G.at]; if (a === 'double' || a === 'split') { if (!t.take(h.bet)) return; G.paid += h.bet; } if (a === 'split') seen = new Set();
        R.bjAct(G, a); moves += { hit: 'h', stand: 's', double: 'd', split: 'p' }[a]; t.mate.set('x', moves); const show = settle(); sfx(a === 'stand' ? 'push' : 'card'); draw(true); if (G.over) { await t.wait(450); await finish(show); }
      }
      function settle() { if (!G.over) { t.round.set(G); return null; } G.back = G.hands.reduce((n, h) => n + R.bjPay(G, h), 0); t.round.set(null); return t.book(G.back, G.paid); }
      async function finish(show) {
        // wait for the other player: until they're done, gone, or haven't moved for 25 seconds
        const late = () => { const f = t.mate.here(), e = Date.now() - moved; return f && (FG ? !FG.over && e < 25000 : t.mate.round && (f.k || !G || f.go?.[0] === t.mate.round.id || f.b) && e < 3000); };
        if (late()) t.foot.innerHTML = `<button class="cas-go" disabled>Waiting for ${esc(t.mate.name)}…</button>`; while (late()) await t.wait(120); open = true; if (!G && !FG) { t.inRound = false; draw(); return; }
        const back = G?.back, last = dealer();
        draw(false, 2); sfx('card'); await t.wait(550); for (let n = 3; n <= last.length; n++) { draw(false, n); sfx('card'); await t.wait(600); }
        const d = R.bjTotal(last).t; if (FG) FG.dealer = last; for (const [g, h] of [...(G?.hands || []).map(h => [G, h]), ...(FG?.over ? FG.hands : []).map(h => [FG, h])]) { const w = R.bjPay(g, h); h.res = w > h.bet ? 'won' : w === h.bet ? 'tied' : 'lost'; h.msg = w > h.bet ? 'wins' : w === h.bet ? 'draw' : 'loses'; } draw(false); show?.(); t.inRound = false;
        if (FG?.over) { const x = FG.hands.reduce((n, h) => n + R.bjPay(FG, h) - h.bet, 0); t.mate.say(`<b>${esc(t.mate.name)}</b> ${x > 0 ? `won 🪙 ${fmt(x)}` : x ? `lost 🪙 ${fmt(-x)}` : 'got the bet back'}`); } if (!G) { await t.wait(1600); return; }
        t.result(G.paid, back, G.hands.length === 1 && !G.split && R.isBJ(G.hands[0].cards) && back ? 'Blackjack!' : R.isBJ(last) ? 'Dealer has blackjack' : d > 21 && back ? 'Dealer busts' : G.hands.every(h => R.bjTotal(h.cards).t > 21) ? 'Bust' : `Dealer has ${d}`);
      }
      G = t.round.get(); draw(true); if (G) { t.inRound = true; acts(); t.say('Carrying on with your hand'); } else betting();
    },
  },
  // ================= Roulette =================
  roulette: {
    shared: true, name: 'Roulette', icon: '🎡',
    how: () => `<p>Pick a chip, tap the table to bet, then spin. Bet on as many spots as you like.</p><ul><li><b>A number</b> 36×</li><li><b>A dozen or a column</b> 3×</li><li><b>Red, black, odd, even, 1-18, 19-36</b> 2×</li></ul><p class="cas-dim">One zero: outside bets lose on it. Pays back 97.3% over time.</p>`,
    start(t) {
      const hist = LS.get('cash_rou', []), col = n => n === 0 ? 'g' : R.REDS.has(n) ? 'r' : 'k'; let cells = `<button class="g" data-b="n0" style="grid-area:1/3/2/6">0</button>`;
      for (let n = 1; n <= 36; n++) cells += `<button class="${col(n)}" data-b="n${n}" style="grid-area:${Math.ceil(n / 3) + 1}/${(n - 1) % 3 + 3}">${n}</button>`;
      ['1st 12', '2nd 12', '3rd 12'].forEach((s, i) => { cells += `<button class="o v" data-b="d${i + 1}" style="grid-area:${2 + i * 4}/2/${6 + i * 4}/3"><span>${s}</span></button><button class="o" data-b="c${i + 1}" style="grid-area:14/${3 + i}">3×</button>`; });
      [['low', '1-18'], ['even', 'Even'], ['red', '', 'r'], ['black', '', 'k'], ['odd', 'Odd'], ['high', '19-36']].forEach(([k, s, c], i) => { cells += `<button class="o v ${c || ''}" data-b="${k}" aria-label="${k}" style="grid-area:${2 + i * 2}/1/${4 + i * 2}/2"><span>${s || (k === 'red' ? 'Red' : 'Black')}</span></button>`; });
      t.el.innerHTML = `<div class="cas-rou"><div class="cas-wh"><div class="cas-hist"></div></div><div class="cas-rt">${cells}</div></div>`;
      const [cv, x] = canvas(t, 260, 260, 'rou'); $('.cas-wh', t.el).prepend(cv); const seg = TAU / 37; let ang = 0, ball = null, spinning = false;
      const drawHist = () => { $('.cas-hist', t.el).innerHTML = hist.slice(0, 9).map(n => `<i class="${col(n)}">${n}</i>`).join(''); }; drawHist();
      const face = document.createElement('canvas'); face.width = face.height = 520; { const f = face.getContext('2d'); f.scale(2, 2); f.translate(130, 130); const gr = f.createRadialGradient(0, 0, 90, 0, 0, 130); gr.addColorStop(0, '#5a2c12'); gr.addColorStop(.8, '#8a4a20'); gr.addColorStop(1, '#3a1a08'); f.fillStyle = gr; f.beginPath(); f.arc(0, 0, 129, 0, TAU); f.fill(); f.strokeStyle = '#ffd75e'; f.lineWidth = 2; f.beginPath(); f.arc(0, 0, 108, 0, TAU); f.stroke();
        R.WHEEL.forEach((n, i) => { f.fillStyle = { g: '#128a4a', r: '#c8203a', k: '#17121f' }[col(n)]; f.beginPath(); f.moveTo(0, 0); f.arc(0, 0, 106, (i - .5) * seg, (i + .5) * seg); f.fill(); f.save(); f.rotate(i * seg); f.translate(95, 0); f.rotate(Math.PI / 2); f.fillStyle = '#fff'; f.font = '900 11px Nunito,system-ui'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText(n, 0, 0); f.restore(); });
        f.strokeStyle = 'rgba(255,215,94,.55)'; f.lineWidth = .8; for (let i = 0; i < 37; i++) { const a = (i + .5) * seg; f.beginPath(); f.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); f.lineTo(Math.cos(a) * 106, Math.sin(a) * 106); f.stroke(); } const g2 = f.createRadialGradient(-15, -15, 5, 0, 0, 62); g2.addColorStop(0, '#b8703a'); g2.addColorStop(1, '#5a2c12'); f.fillStyle = g2; f.beginPath(); f.arc(0, 0, 62, 0, TAU); f.fill(); f.strokeStyle = '#ffd75e'; f.lineWidth = 2; f.stroke(); for (let i = 0; i < 4; i++) { f.save(); f.rotate(i * TAU / 4); f.fillStyle = '#ffd75e'; f.fillRect(8, -2.5, 34, 5); f.beginPath(); f.arc(43, 0, 5, 0, TAU); f.fill(); f.restore(); } f.beginPath(); f.arc(0, 0, 13, 0, TAU); f.fillStyle = '#ffe9a0'; f.fill(); }
      const paint = () => { x.clearRect(0, 0, 260, 260); x.save(); x.translate(130, 130); x.rotate(ang); x.drawImage(face, -130, -130, 260, 260); x.restore(); if (ball) { const a = ball.rel ? ang + ball.a : ball.a, r = ball.r; x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.arc(131.5 + Math.cos(a) * r, 132 + Math.sin(a) * r, 6, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(130 + Math.cos(a) * r, 130 + Math.sin(a) * r, 5.5, 0, TAU); x.fill(); } };
      t.loop((_, dt) => { if (!spinning) { ang += dt * .25; paint(); } });
      const pay = (hit, b) => [Object.values(b).reduce((s, v) => s + v, 0), Object.entries(b).reduce((s, [k, v]) => s + v * R.rouX(k, hit), 0)];
      const B = chipBoard(t, { roll: () => R.int(37), pay, play: (hit, b, n) => t.run(async () => {
        B.mark(() => false); B.show(b); const back = pay(hit, b)[1], show = t.book(back, n);
        const a0 = ang, pocket = R.WHEEL.indexOf(hit) * seg, turns = 7 * TAU; spinning = true; t.el.scrollTo({ top: 0, behavior: 'smooth' }); let last = 0;
        await t.anim(4300, k => { const e = ease(k); ang = a0 + 5 * e; const rel = pocket - turns * (1 - e) * 1.6; const drop = Math.max(0, (k - .55) / .45); ball = { a: ang + rel, r: k < .55 ? 118 : 118 - 38 * Math.min(1, drop * 1.3) + Math.abs(Math.sin(drop * 14)) * 9 * (1 - drop) }; paint(); const c = Math.floor(rel / seg / (k < .6 ? 6 : 2)); if (c !== last) { last = c; sfx('tick'); } });
        ball = { rel: true, a: pocket, r: 80 }; spinning = false; sfx('stop'); hist.unshift(hit); hist.length = Math.min(hist.length, 20); LS.set('cash_rou', hist); drawHist(); B.mark(k => R.rouX(k, hit) > 0); await t.wait(500); show(); t.result(n, back, `${hit} ${hit ? R.REDS.has(hit) ? 'red' : 'black' : 'zero'}`); await t.wait(900);
      }) });
    },
  },
  // ================= Video Poker =================
  poker: {
    name: 'Video Poker', icon: '🂡',
    how: () => `<p>You get five cards. Tap the ones to keep, then draw to swap the rest once. A pair of jacks or better pays.</p><p class="cas-dim">Tip: always keep a paying hand, then four cards of one suit, then any pair. Pays back about 96.5% played simply, and over 98% played perfectly.</p>`,
    start(t) {
      t.el.innerHTML = `<div class="cas-vp"><table class="cas-tab">${R.POKER.map(([n, x]) => `<tr><td>${n}</td><td>${x}×</td></tr>`).join('')}</table><div class="cas-cards big"></div><div class="cas-line">Deal to start</div></div>`;
      const C = $('.cas-cards', t.el), line = $('.cas-line', t.el), rows = $$('tr', t.el); let G = t.round.get(), bar;
      const mark = i => rows.forEach((r, k) => r.classList.toggle('hit', k === i));
      const draw = nw => { C.innerHTML = Array.from({ length: 5 }, (_, i) => G ? cardHTML(G.cards[i], { cls: `${G.hold[i] && !G.done ? 'hold' : ''} ${nw?.includes(i) ? 'new' : ''}`, at: `data-i="${i}"` }) : cardHTML(null)).join(''); };
      const holdLine = () => { const k = R.pokerHand(G.cards); mark(k); line.innerHTML = k >= 0 ? `You have: <b>${R.POKER[k][0]}</b>. Tap cards to keep them.` : 'Tap the cards you want to keep.'; };
      const second = () => { t.foot.innerHTML = '<button class="cas-go"></button>'; const n = 5 - G.hold.filter(Boolean).length; t.main(n ? `Draw ${n} card${n > 1 ? 's' : ''}` : 'Keep them all', () => t.run(swap)); };
      const betting = () => { bar = betBar(t, { label: b => `Deal · 🪙 ${fmt(b)}`, go: b => t.run(() => deal(b)) }); };
      const share = () => t.mate.show({ n: G.id ||= Date.now(), b: G.bet, c: cEnc(G.cards), h: G.hold.map(x => x ? 1 : 0).join(''), d: G.done ? 1 : 0 });
      t.watch = v => { const same = G?.id === v.n; const nw = [0, 1, 2, 3, 4].filter(i => !same || cEnc([G.cards[i]]) !== v.c[i]); G = { id: v.n, bet: v.b, cards: cDec(v.c), hold: [...v.h].map(Number), done: v.d }; draw(nw); if (nw.length) sfx('card'); if (!v.d) return holdLine(); const k = R.pokerHand(G.cards); mark(k); line.innerHTML = k >= 0 ? `<b>${R.POKER[k][0]}</b>` : 'Nothing this time'; if (same) t.result(v.b, k < 0 ? 0 : v.b * R.POKER[k][1], k >= 0 ? R.POKER[k][0] : ''); };
      C.onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (i == null || !G || G.done || t.busy) return; G.hold[i] = !G.hold[i]; t.round.set(G); share(); sfx('chip'); draw(); second(); };
      t.idle = () => G && !G.done ? second() : betting();
      async function deal(b) { if (!t.take(b)) return; const d = R.deck().slice(0, 10); G = { bet: b, cards: d.slice(0, 5), rest: d.slice(5), hold: [0, 0, 0, 0, 0] }; share(); t.round.set(G); mark(-1); draw([0, 1, 2, 3, 4]); for (let i = 0; i < 5; i++) { sfx('card'); await t.wait(80); } holdLine(); }
      async function swap() {
        const nw = []; G.cards = G.cards.map((c, i) => G.hold[i] ? c : (nw.push(i), G.rest.pop())); G.done = 1; const k = R.pokerHand(G.cards), back = k < 0 ? 0 : G.bet * R.POKER[k][1], show = t.book(back, G.bet); t.round.set(null); share();
        draw(nw); for (const _ of nw) { sfx('card'); await t.wait(90); } await t.wait(250); mark(k); line.innerHTML = k >= 0 ? `<b>${R.POKER[k][0]}</b>` : 'Nothing this time'; show(); t.result(G.bet, back, k >= 0 ? R.POKER[k][0] : '');
      }
      draw(); if (G) { share(); holdLine(); second(); } else betting();
    },
  },
  // ================= Baccarat =================
  baccarat: {
    shared: true, name: 'Baccarat', icon: '🀄',
    how: () => `<p>Two hands are dealt, the Player and the Banker. Bet on which ends closer to 9 (only the last digit counts, face cards and tens are 0). Third cards follow the house rules by themselves.</p><ul><li><b>Player</b> 2×</li><li><b>Banker</b> 2× (1.5× when it wins with a 6)</li><li><b>Tie</b> 10×. Player and Banker bets come back on a tie.</li></ul><p class="cas-dim">Pays back about 99% on Player, 98% on Banker, 95% on Tie.</p>`,
    start(t) {
      const hist = LS.get('cash_bac', []);
      t.el.innerHTML = `<div class="cas-felt bac"><div class="cas-two"><div class="cas-seat" data-h="P"><b>Player</b><div class="cas-cards"></div><span class="cas-tot"></span></div><div class="cas-seat" data-h="B"><b>Banker</b><div class="cas-cards"></div><span class="cas-tot"></span></div></div>
        <div class="cas-hist"></div><div class="cas-spots"><button class="pl" data-b="player">Player<small>2×</small></button><button class="ti" data-b="tie">Tie<small>10×</small></button><button class="ba" data-b="banker">Banker<small>2×</small></button></div></div>`;
      const seat = k => $(`[data-h=${k}]`, t.el), put = (k, l, n, nw) => { const s = seat(k); $('.cas-cards', s).innerHTML = (l ? l.slice(0, n) : [null, null]).map((c, i) => cardHTML(c, { cls: i === nw ? 'new' : '' })).join(''); $('.cas-tot', s).textContent = l && n ? R.bacTotal(l.slice(0, n)) : '·'; };
      const dh = () => { $('.cas-hist', t.el).innerHTML = hist.slice(0, 14).map(k => `<i class="${{ p: 'b', b: 'r', t: 'g' }[k]}">${k.toUpperCase()}</i>`).join(''); }; dh(); put('P'); put('B');
      const deal = v => R.bacScore(cDec(v[0]), cDec(v[1])), pay = (v, b) => { const D = deal(v); return [Object.values(b).reduce((s, x) => s + x, 0), Object.entries(b).reduce((s, [k, x]) => s + R.pays(x, R.bacX(k, D)), 0)]; };
      const B = chipBoard(t, { word: 'Deal', pay, roll: () => { const D = R.bacDeal(); return [cEnc(D.P), cEnc(D.B)]; }, play: (v, b, n) => t.run(async () => {
        B.mark(() => false); B.show(b); const D = deal(v), back = pay(v, b)[1], show = t.book(back, n); $$('.cas-seat', t.el).forEach(s => s.classList.remove('won')); put('P', D.P, 0); put('B', D.B, 0);
        for (const [k, l, i] of [['P', D.P, 1], ['B', D.B, 1], ['P', D.P, 2], ['B', D.B, 2], ...(D.P[2] ? [['P', D.P, 3]] : []), ...(D.B[2] ? [['B', D.B, 3]] : [])]) { if (i === 3) await t.wait(450); put(k, l, i, i - 1); sfx('card'); await t.wait(380); }
        if (D.win !== 'tie') seat(D.win === 'player' ? 'P' : 'B').classList.add('won'); hist.unshift(D.win[0]); hist.length = Math.min(30, hist.length); LS.set('cash_bac', hist); dh(); B.mark(k => k === D.win); show(); t.result(n, back, D.win === 'tie' ? `Tie, ${D.p} each` : `${D.win === 'player' ? 'Player' : 'Banker'} wins ${Math.max(D.p, D.b)} to ${Math.min(D.p, D.b)}`); await t.wait(700);
      }) });
    },
  },
  // ================= Craps =================
  craps: {
    shared: true, name: 'Craps', icon: '🎲',
    how: () => `<p>Bet, then roll two dice.</p><ul><li><b>Pass</b> 2×: a first roll of 7 or 11 wins, 2, 3 or 12 loses. Anything else becomes <b>the point</b>: roll it again before a 7 to win.</li><li><b>Don't pass</b> 2×: the other way round (a first-roll 12 returns the bet).</li><li><b>Field</b>, next roll only: 3, 4, 9, 10, 11 pay 2×, a 2 pays 3× and a 12 pays 4×.</li><li><b>Lucky 7</b>, next roll only: 5.8×.</li></ul><p class="cas-dim">Pass and Don't pass bets stay on the table until they're settled, even if you leave and come back. Pays back 97 to 99%.</p>`,
    start(t) {
      let G = t.round.get() || { bets: {}, point: 0 };
      const PIP = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }, face = n => `<div class="f f${n}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIP[n].includes(i + 1) ? 'p' : ''}"></i>`).join('')}</div>`, die = () => `<div class="cas-die"><div class="cube">${[1, 2, 3, 4, 5, 6].map(face).join('')}</div></div>`;
      t.el.innerHTML = `<div class="cas-felt craps"><div class="cas-dice">${die()}${die()}</div><div class="cas-line"></div><div class="cas-pts">${[4, 5, 6, 8, 9, 10].map(n => `<span data-p="${n}">${n}</span>`).join('')}</div>
        <div class="cas-spots four"><button data-b="pass" class="pl">Pass<small>2×</small></button><button data-b="dont" class="ba">Don't pass<small>2×</small></button><button data-b="field">Field<small>3 4 9 10 11: 2×<br>2: 3× · 12: 4×</small></button><button data-b="seven" class="ti">Lucky 7<small>next roll · 5.8×</small></button></div></div>`;
      const cubes = $$('.cube', t.el), line = $('.cas-line', t.el), ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }, spin = [0, 0];
      const set = (i, n, ms) => { const [rx, ry] = ROT[n]; spin[i] += ms ? 720 : 0; cubes[i].style.transition = ms ? `transform ${ms}ms cubic-bezier(.15,.7,.3,1)` : 'none'; cubes[i].style.transform = `rotateX(${rx + spin[i]}deg) rotateY(${ry + spin[i]}deg)`; };
      // sharing the dice: without a bet riding on a point of your own, you play for the other player's
      const mine = () => Object.keys(G.bets).length > 0, pt = () => mine() ? G.point : t.mate.here()?.f || 0; let lastPt = 0;
      const point = () => { const q = pt(); $$('[data-p]', t.el).forEach(p => p.classList.toggle('on', +p.dataset.p === q)); line.innerHTML = q ? `The point is <b>${q}</b>. Roll it again before a 7.` : 'First roll: 7 or 11 wins for Pass.'; };
      set(0, 3); set(1, 4); point();
      const B = chipBoard(t, { word: 'Roll', fixed: () => G.bets, can: k => pt() && (k === 'pass' || k === 'dont') ? 'Pass and Don’t pass open again after this point' : null, roll: () => [1 + R.int(6), 1 + R.int(6), pt()],
        tick: () => { t.mate.set('f', mine() && G.point || undefined); if (!t.busy && pt() !== lastPt) { lastPt = pt(); point(); } }, stake: (b, v) => { const on = { ...G.bets }; for (const [k, v] of Object.entries(b)) on[k] = (on[k] || 0) + v; return [Object.keys(on).length ? on : null, mine() ? G.point : v[2]]; },
        pay: ([a, c], on, p) => { const d = Object.entries(R.crapsRoll(on, p || 0, a, c).out); return [d.reduce((n, [k]) => n + on[k], 0), d.reduce((n, [k, x]) => n + R.pays(on[k], x), 0)]; },
        play: ([a, c], b) => t.run(async () => {
        const at = t.mate.me.p[2]; B.mark(() => false); const on = { ...G.bets }; for (const [k, v] of Object.entries(b)) on[k] = (on[k] || 0) + v; B.show(on);
        const r = R.crapsRoll(on, at, a, c), done = Object.entries(r.out), bet = done.reduce((n, [k]) => n + on[k], 0), back = done.reduce((n, [k, x]) => n + R.pays(on[k], x), 0), was = at;
        const show = done.length ? t.book(back, bet) : () => { }; G = { bets: Object.fromEntries(r.stay.map(k => [k, on[k]])), point: r.stay.length ? r.point : 0 }; t.round.set(r.stay.length ? G : null);   // (a point nobody has a bet on is dropped)
        const ms = fast ? 420 : 950; sfx('dice'); buzz([15, 40, 15]); $('.cas-dice', t.el).classList.remove('roll'); void t.el.offsetWidth; $('.cas-dice', t.el).classList.add('roll'); set(0, a, ms); set(1, c, ms); await t.wait(fast ? 1150 : 1050); sfx('stop');
        const now = r.point; point(); line.innerHTML = `<b>${r.n}</b>. ${!was && now ? `The point is ${r.n}: roll it again before a 7.` : was && !now ? r.n === was ? 'The point! Pass wins.' : 'Seven out: Pass loses.' : now ? `Still going for ${now}.` : ''}`; B.draw(); B.mark(k => r.out[k] > 0);
        show(); if (done.length) t.result(bet, back, `Rolled ${r.n}`); else t.mate.tell(); if (done.length || t.mate.theirs()) await t.wait(500);
      }) });
    },
  },
  // ================= Big Wheel =================
  wheel: {
    shared: true, name: 'Big Wheel', icon: '🎯',
    how: () => `<p>Bet on one or more of the numbers and spin. If the wheel stops on yours, it pays that many times your bet.</p><table class="cas-tab">${R.BIG.x.map((x, i) => `<tr><td>${x}×</td><td>${R.BIG.n[i]} of 50 spaces</td></tr>`).join('')}</table><p class="cas-dim">Every number pays back 96% over time.</p>`,
    start(t) {
      const C = ['#e8b04a', '#3f8fe0', '#2eaa6a', '#b04ae0', '#e8304a'], seg = TAU / 50, hist = LS.get('cash_big', []);
      t.el.innerHTML = `<div class="cas-big"><div class="cas-hist"></div><div class="cas-spots five">${R.BIG.x.map((x, i) => `<button data-b="w${i}" style="--c:${C[i]}">${x}×<small>${R.BIG.n[i]} in 50</small></button>`).join('')}</div></div>`;
      const [cv, x] = canvas(t, 320, 330); $('.cas-big', t.el).prepend(cv); let ang = 0, spinning = false, flick = 0;
      const face = document.createElement('canvas'); face.width = face.height = 640; { const f = face.getContext('2d'); f.scale(2, 2); f.translate(160, 160); f.fillStyle = '#5a2c12'; f.beginPath(); f.arc(0, 0, 152, 0, TAU); f.fill(); R.BIGW.forEach((k, i) => { f.fillStyle = C[k]; f.beginPath(); f.moveTo(0, 0); f.arc(0, 0, 140, (i - .5) * seg, (i + .5) * seg); f.fill(); f.strokeStyle = 'rgba(0,0,0,.35)'; f.stroke(); f.save(); f.rotate(i * seg); f.translate(124, 0); f.rotate(Math.PI / 2); f.fillStyle = '#fff'; f.font = '900 12px Nunito,system-ui'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText(R.BIG.x[k], 0, 0); f.restore(); f.fillStyle = '#ffe9a0'; f.beginPath(); f.arc(Math.cos((i + .5) * seg) * 146, Math.sin((i + .5) * seg) * 146, 2.6, 0, TAU); f.fill(); }); const g = f.createRadialGradient(-15, -15, 4, 0, 0, 58); g.addColorStop(0, '#ffe9a0'); g.addColorStop(1, '#c07a12'); f.fillStyle = g; f.beginPath(); f.arc(0, 0, 56, 0, TAU); f.fill(); f.font = '58px system-ui'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText('🐾', 0, 4); }
      const paint = () => { x.clearRect(0, 0, 320, 330); x.save(); x.translate(160, 172); x.rotate(ang); x.drawImage(face, -160, -160, 320, 320); x.restore(); x.save(); x.translate(160, 10); x.rotate(flick * .5); x.fillStyle = '#fff'; x.strokeStyle = '#3a1a08'; x.lineWidth = 2; x.beginPath(); x.moveTo(-9, -4); x.lineTo(9, -4); x.lineTo(0, 26); x.closePath(); x.fill(); x.stroke(); x.restore(); };
      const dh = () => { $('.cas-hist', t.el).innerHTML = hist.slice(0, 10).map(k => `<i style="background:${C[k]}">${R.BIG.x[k]}</i>`).join(''); }; dh();
      t.loop((_, dt) => { if (!spinning) { ang += dt * .08; flick *= .8; paint(); } });
      const pay = ([i], b) => [Object.values(b).reduce((s, v) => s + v, 0), (b['w' + R.BIGW[i]] || 0) * R.BIG.x[R.BIGW[i]]];
      const B = chipBoard(t, { roll: () => [R.int(50), Math.round((R.rand() - .5) * 80)], pay, play: (v, b, n) => t.run(async () => {
        B.mark(() => false); B.show(b); const i = v[0], k = R.BIGW[i], back = pay(v, b)[1], show = t.book(back, n), a0 = ang, off = v[1] / 100 * seg; let to = -Math.PI / 2 - i * seg + off; while (to < a0 + TAU * 4) to += TAU; let last = 0; spinning = true;
        await t.anim(5200, q => { const e = 1 - (1 - q) ** 3.4; ang = a0 + (to - a0) * e; const c = Math.floor(ang / seg + .5); if (c !== last) { last = c; flick = -1; sfx('tick'); } flick *= .85; paint(); });
        spinning = false; hist.unshift(k); hist.length = Math.min(20, hist.length); LS.set('cash_big', hist); dh(); B.mark(s => s === 'w' + k); sfx('stop'); await t.wait(350); show(); t.result(n, back, `Stopped on ${R.BIG.x[k]}×`); await t.wait(700);
      }) });
    },
  },
  // ================= Pet Races =================
  races: {
    shared: true, name: 'Pet Races', icon: '🏁',
    how: () => `<p>Six pets race. Bet on who you like:</p><ul><li><b>Win</b>: it has to come first.</li><li><b>Top 2</b>: first or second is enough, for shorter odds.</li></ul><p>The number is what comes back for each coin. Favourites pay less, outsiders pay more. A new line-up every race.</p><p class="cas-dim">Pays back about 96% over time, whoever you pick.</p>`,
    start(t) {
      const COL = ['#e8304a', '#3f8fe0', '#e8b04a', '#2eaa6a', '#b04ae0', '#ff8a3a']; let F = null, pets = [], late = 0;
      t.el.innerHTML = '<div class="cas-race"><div class="cas-track"></div><div class="cas-line"></div><div class="cas-field"></div></div>'; const track = $('.cas-track', t.el), field = $('.cas-field', t.el), line = $('.cas-line', t.el);
      // the line-up as a short text, so both phones race the same six. The first player's phone picks it.
      const code = () => F.k.map(x => x.toString(36).padStart(3, '0')).join('') + pets.map(p => tag(p.id)).join('');
      const fresh = c => {
        late = 0; if (c) { F = R.raceOdds([0, 1, 2, 3, 4, 5].map(i => parseInt(c.slice(i * 3, i * 3 + 3), 36))); const all = Object.fromEntries(H.allPets().map(p => [tag(p.id), p])); pets = [0, 1, 2, 3, 4, 5].map(i => all[c.slice(18 + i * 6, 24 + i * 6)] || { id: '', name: 'Mystery pet' }); }
        else { F = R.raceField(); pets = R.shuffle(H.racers.slice()).slice(0, 6); } t.mate.set('f', code()); track.innerHTML = pets.map((p, i) => `<div class="lane" style="--c:${COL[i]}"><u>${i + 1}</u><img src="${thumb(p.id)}" alt=""></div>`).join('') + '<i class="fin"></i>';
        field.innerHTML = `<div class="r h"><span></span><span></span><small>Win</small><small>Top 2</small></div>` + pets.map((p, i) => `<div class="r" data-r="${i}"><u style="background:${COL[i]}">${i + 1}</u><span><img src="${thumb(p.id)}" alt=""><b>${esc(p.name)}</b></span><button data-b="w${i}">${xs(F.win[i])}</button><button data-b="p${i}">${xs(F.place[i])}</button></div>`).join(''); line.textContent = 'Place your bets!'; B?.wipe();
      }; let B = null; fresh();
      const pay = ([, o], b) => [Object.values(b).reduce((s, v) => s + v, 0), Object.entries(b).reduce((s, [k, v]) => s + (k[0] === 'w' ? +o[0] === +k[1] ? R.pays(v, F.win[+k[1]]) : 0 : o.indexOf(k[1]) < 2 ? R.pays(v, F.place[+k[1]]) : 0), 0)];
      const next = f => { if (t.busy || t.mate.waiting) return; const lead = f && !t.mate.first ? f.f : null; if (lead && lead !== code() && lead !== late) fresh(lead); else if (late && (!lead || Date.now() - lateT > 7000)) fresh(); }; let lateT = 0;
      B = chipBoard(t, { word: 'Start the race', can: () => late ? 'The next line-up is on its way' : null, tick: next, same: v => v[0] === code() && !late, pay, roll: () => [code(), R.raceOrder(F.p).join('')], play: (v, b, n) => t.run(async () => {
        if (v[0] !== code()) fresh(v[0]); B.show(b); const ord = [...v[1]].map(Number), back = pay(v, b)[1], show = t.book(back, n);
        const imgs = $$('.lane img', track), fin = []; let T0 = .8; ord.forEach((i, r) => { fin[i] = T0; T0 += r === 0 ? .015 + Math.random() * .03 : .015 + Math.random() * .035; });
        const wob = pets.map(() => [1, 2, 3, 4].map(k => (Math.random() - .5) * .2 / k)); t.el.scrollTo({ top: 0, behavior: 'smooth' }); for (const w of ['Ready…', 'Set…']) { line.textContent = w; sfx('push'); await t.wait(550); } line.textContent = 'Go!'; sfx('star'); let lead = -1, step = 0; const span = track.clientWidth - 78;
        await t.anim(8200, k => { let best = -1, bi = 0; imgs.forEach((im, i) => { const u = Math.min(1, k / fin[i]), p = u + wob[i].reduce((s, a, q) => s + a * Math.sin((q + 1) * Math.PI * u), 0), d = Math.max(0, Math.min(1, p)) + Math.max(0, k - fin[i]) * .4; if (d > best) { best = d; bi = i; } im.style.transform = `translate(${Math.min(1.06, d) * span}px,${-Math.abs(Math.sin(k * 60 + i)) * 7}px) rotate(${Math.sin(k * 60 + i) * 6}deg)`; }); if (Math.floor(k * 45) !== step) { step = Math.floor(k * 45); sfx('tick'); } if (bi !== lead && k > .04 && k < fin[ord[0]]) { lead = bi; line.innerHTML = `<b style="color:${COL[bi]}">${esc(pets[bi].name)}</b> takes the lead!`; } if (k >= fin[ord[0]]) line.innerHTML = `🏆 <b>${esc(pets[ord[0]].name)}</b> wins!`; });
        line.innerHTML = `🥇 ${esc(pets[ord[0]].name)} · 🥈 ${esc(pets[ord[1]].name)}`; B.mark(k => k === 'w' + ord[0] || k === 'p' + ord[0] || k === 'p' + ord[1]); show(); t.result(n, back, `${esc(pets[ord[0]].name)} wins`); await t.wait(2300); if (t.mate.here() && !t.mate.first) { late = v[0]; lateT = Date.now(); line.textContent = 'Next line-up…'; } else fresh();
      }) });
    },
  },
  // ================= Plinko =================
  plinko: {
    name: 'Plinko', icon: '🔻',
    how: () => `<p>Drop a ball and see where it lands: the number at the bottom is what comes back. Drop as many as you like, one after another.</p><p>Low risk pays a little, often. High risk usually pays nearly nothing, but the edges pay ${R.PLINKO.high[0]}×.</p><p class="cas-dim">Pays back about 98% on low and medium, 96% on high.</p>`,
    start(t) {
      let risk = LS.get('cas_risk', 'medium'), balls = [], pops = {}, hist = []; const W = 340, HH = 360, gap = 24.5, top = 26, rowH = 24;
      t.el.innerHTML = `<div class="cas-plk"><div class="cas-seg">${Object.keys(R.PLINKO).map(k => `<button data-k="${k}">${k[0].toUpperCase() + k.slice(1)} risk</button>`).join('')}</div><div class="cas-hist"></div></div>`; const [cv, x] = canvas(t, W, HH); $('.cas-plk', t.el).insertBefore(cv, $('.cas-hist', t.el));
      const seg = () => $$('.cas-seg button', t.el).forEach(b => b.classList.toggle('on', b.dataset.k === risk)); seg();
      $('.cas-seg', t.el).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; if (balls.length) return t.say('Wait for the balls to land'); risk = k; LS.set('cas_risk', k); sfx('chip'); seg(); };
      const colr = m => m >= 8 ? '#e8304a' : m >= 2 ? '#ff8a3a' : m >= 1 ? '#e8b04a' : '#6a5a8a', px = (r, i) => W / 2 + (i - r / 2) * gap;
      let drops = []; const drop = (path, b, rk) => { const slot = path.reduce((a, c) => a + c, 0), m = R.PLINKO[rk][slot], back = R.pays(b, m); balls.push({ path, slot, m, b, back, show: t.book(back, b), k: 0, row: -1, risk: rk, hue: Math.random() * 360, j: (Math.random() - .5) * 8 }); t.clear(); sfx('chip'); };
      let got = 0; t.watch = v => { if (v.r !== risk && R.PLINKO[v.r]) { risk = v.r; seg(); } const nw = v.d.filter(d => d[0] > got), l = got ? nw : nw.slice(-1); for (const [id, p, b] of l) { got = id; drop(Array.from({ length: 12 }, (_, i) => p >> i & 1), b, risk); } };
      const bar = betBar(t, { label: b => `Drop a ball · 🪙 ${fmt(b)}`, go: b => {
        if (balls.length >= 10 || !t.take(b)) return; const path = R.plinkoPath(); drop(path, b, risk); drops = [...drops, [Math.max(Date.now(), (drops[drops.length - 1]?.[0] || 0) + 1), path.reduce((n, x, i) => n | x << i, 0), b]].slice(-6); t.mate.show({ r: risk, d: drops }); bar.draw(); } });
      t.loop((now, dt) => {
        x.clearRect(0, 0, W, HH); x.fillStyle = '#ffe9c8'; for (let r = 0; r < 12; r++) for (let i = 0; i <= r + 2; i++) { x.beginPath(); x.arc(W / 2 + (i - (r + 2) / 2) * gap, top + 12 + r * rowH, 3, 0, TAU); x.fill(); }
        const M = R.PLINKO[risk], by = top + 12 + 12 * rowH; M.forEach((m, i) => { const p = pops[i] || 0; if (p > 0) pops[i] = Math.max(0, p - dt * 3); x.fillStyle = colr(m); x.beginPath(); x.roundRect(px(12, i) - 11.5, by - 6 + p * 8, 23, 24, 5); x.fill(); x.fillStyle = '#fff'; x.font = `900 ${m >= 100 ? 9.5 : 11}px Nunito,system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(m, px(12, i), by + 6 + p * 8); });
        for (const b of balls) {
          b.k += dt * (fast ? 13 : 6.2); const row = Math.min(12, Math.floor(b.k)), f = b.k - row; if (row !== b.row) { b.row = row; if (row > 0 && row < 12) sfx('peg'); }
          let at = 0; for (let i = 0; i < row; i++) at += b.path[i]; if (row >= 12) { b.end = 1; continue; } const nx = at + b.path[row], X = px(row, at) + (px(row + 1, nx) - px(row, at)) * f, Y = top + (row - .15) * rowH + rowH * f - Math.sin(f * Math.PI) * 7;
          x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(X + 2, Y + 3, 7, 0, TAU); x.fill(); const g = x.createRadialGradient(X - 2, Y - 3, 1, X, Y, 8); g.addColorStop(0, '#fff'); g.addColorStop(.4, `hsl(${b.hue},95%,65%)`); g.addColorStop(1, `hsl(${b.hue},80%,40%)`); x.fillStyle = g; x.beginPath(); x.arc(X, Y, 7.5, 0, TAU); x.fill();
        }
        const end = balls.filter(b => b.end); if (end.length) { balls = balls.filter(b => !b.end); for (const b of end) { pops[b.slot] = 1; b.show(); hist.unshift(b.m); $('.cas-hist', t.el).innerHTML = hist.slice(0, 9).map(m => `<i style="background:${colr(m)}">${m}×</i>`).join(''); if (b.m >= 8 || !balls.length) t.result(b.b, b.back, `Landed on ${b.m}×`); else sfx(b.m > 1 ? 'up' : 'push'); } }
      });
    },
  },
  // ================= Rocket =================
  rocket: {
    shared: true, name: 'Rocket Ride', icon: '🚀',
    how: () => `<p>Your pet takes off and the multiplier climbs. Cash out before the rocket blows up. Wait too long and the bet is gone.</p><p>Set an automatic cash out if you like: it gets out at that number for you. Leaving the table or the app in mid-air cashes you out on the spot.</p><p>Together at the table, you both ride the same rocket and get out when you like.</p><p class="cas-dim">It can blow up at any moment, even straight away. Tops out at ${R.ROCKET_MAX}×. Pays back about 97% over time.</p>`,
    start(t) {
      const AUTO = [0, 1.5, 2, 3, 5, 10, 25]; let auto = LS.get('cas_auto', 0), fly = null, hist = LS.get('cash_roc', []), boom = 0, parts = []; if (!AUTO.includes(auto)) auto = 0;
      t.el.innerHTML = `<div class="cas-roc"><div class="cas-hist"></div><div class="cas-seg sm"><span>Cash out at</span>${AUTO.map(a => `<button data-k="${a}">${a ? a + '×' : 'Off'}</button>`).join('')}</div></div>`; const W = 360, HH = 380, [cv, x] = canvas(t, W, HH); $('.cas-roc', t.el).prepend(cv);
      const img = new Image(); img.src = thumb(H.me.id); const stars = Array.from({ length: 60 }, () => [Math.random() * W, Math.random() * HH, .5 + Math.random() * 1.6]);
      const dh = () => { $('.cas-hist', t.el).innerHTML = hist.slice(0, 7).map(m => `<i style="background:${m < 2 ? '#6a5a8a' : m < 10 ? '#2eaa6a' : '#e8b04a'}">${xs(m)}</i>`).join(''); }, seg = () => $$('.cas-seg button', t.el).forEach(b => b.classList.toggle('on', +b.dataset.k === auto)); dh(); seg();
      $('.cas-seg', t.el).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k == null) return; if (fly && !fly.out) return t.say('Set this before take-off'); auto = +k; LS.set('cas_auto', auto); sfx('chip'); seg(); };
      const at = () => fly.held ?? R.rocketAt((performance.now() - fly.t0) / 1000);
      const cash = m => { if (!fly || !fly.bet || fly.out || fly.dead) return; m = Math.min(m, fly.end); fly.out = m; t.mate.set('x', m); const back = R.pays(fly.bet, m); t.book(back, fly.bet)(); if (T === t) { t.result(fly.bet, back, `Out at ${xs(m)}`);  t.main('It’s still flying…', null); } };
      const over = () => { hist.unshift(fly.end); hist.length = Math.min(20, hist.length); LS.set('cash_roc', hist); dh(); if (!fly.out) { t.book(0, fly.bet); sfx('boom'); buzz([120, 40, 80]); t.result(fly.bet, 0, `Blew up at ${xs(fly.end)}`); } else { sfx('stop'); t.mate.tell(); } boom = 1; for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, v = 40 + Math.random() * 170; parts.push([fly.x, fly.y, Math.cos(a) * v, Math.sin(a) * v, 1, 20 + Math.random() * 35]); } fly = null; t.busy = false; setTimeout(() => { if (T === t) { bar.lock(false); bar.draw(); } }, fast ? 350 : 800); };
      t.onHide = () => { if (fly && !fly.out) { const m = at(); if (m < fly.end) cash(m); else { t.book(0, fly.bet); fly.out = 1; fly.lost = 1; } } };
      t.mate.G = { roll: () => R.rocketEnd(), pay: (end, b, _, out) => fly && !fly.dead ? [0, 0] : [b.b, out ? R.pays(b.b, out) : 0], status: f => { const q = fly && t.mate.theirs(); return q ? q[2] ? `got out at <b>${xs(q[2])}</b>` : 'is still on board' : ''; },
        play: (end, b, n) => { bar.lock(true); t.busy = true; t.clear(); boom = 0; fly = { bet: n, end, t0: performance.now(), auto }; if (!n) t.main('Take-off! Watching this one', null); sfx('dice'); } };
      const bar = betBar(t, { label: b => `Launch · 🪙 ${fmt(b)}`, go: b => { if (!fly) t.mate.start({ b }, b); } });
      let lastTick = 0;
      t.loop((now, dt) => {
        let m = 1; if (fly) { m = at(); if (fly.auto && !fly.out && m >= fly.auto && fly.end >= fly.auto) cash(fly.auto); else if (!fly.out && m >= R.ROCKET_MAX && fly.end >= R.ROCKET_MAX) cash(R.ROCKET_MAX); if (m >= fly.end) { m = fly.end; fly.dead = 1; } }
        const g = x.createLinearGradient(0, 0, 0, HH), hi = fly ? Math.min(1, Math.log(m) / 2.5) : 0; g.addColorStop(0, `hsl(${255 - hi * 30},60%,${10 - hi * 6}%)`); g.addColorStop(1, `hsl(${280 - hi * 40},55%,${26 - hi * 17}%)`); x.fillStyle = g; x.fillRect(0, 0, W, HH);
        for (const s of stars) { s[1] += dt * (fly ? 40 + Math.log(m) * 170 : 4) * s[2]; if (s[1] > HH) { s[1] = -4; s[0] = Math.random() * W; } x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(s[0], s[1], s[2], s[2] + (fly ? Math.log(m) * 9 * s[2] : 0)); }
        const e = fly ? (performance.now() - fly.t0) / 1000 : 0, lift = Math.min(1, e / 2.2); if (lift < 1) { x.fillStyle = '#3a2a5a'; x.fillRect(0, HH - 34 + lift * 60, W, 60); x.fillStyle = '#ffd75e'; x.fillRect(W / 2 - 46, HH - 38 + lift * 60, 92, 5); }
        if (!boom || fly) { const sh = fly ? Math.min(3, Math.log(m) * 2) : 0, X = W / 2 + Math.sin(now * 2.3) * (fly ? 10 * lift : 0) + (Math.random() - .5) * sh, Y = HH - 92 - lift * 70 + (Math.random() - .5) * sh; if (fly) { fly.x = X; fly.y = Y; for (let i = 0; i < 3; i++) { const l = 26 + Math.random() * 34; x.fillStyle = ['rgba(255,110,40,.8)', 'rgba(255,190,60,.8)', 'rgba(255,245,200,.9)'][i]; x.beginPath(); x.moveTo(X - 13 + i * 4, Y + 44); x.lineTo(X + 13 - i * 4, Y + 44); x.lineTo(X, Y + 44 + l * (1.3 - i * .3)); x.fill(); } }
          x.fillStyle = '#e8304a'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(X + s * 20, Y + 12); x.lineTo(X + s * 38, Y + 46); x.lineTo(X + s * 16, Y + 40); x.fill(); } x.fillStyle = '#f4f1ff'; x.beginPath(); x.moveTo(X, Y - 58); x.bezierCurveTo(X + 34, Y - 26, X + 26, Y + 26, X + 16, Y + 44); x.lineTo(X - 16, Y + 44); x.bezierCurveTo(X - 26, Y + 26, X - 34, Y - 26, X, Y - 58); x.fill(); x.fillStyle = '#e8304a'; x.beginPath(); x.moveTo(X, Y - 58); x.quadraticCurveTo(X + 17, Y - 42, X + 20, Y - 28); x.lineTo(X - 20, Y - 28); x.quadraticCurveTo(X - 17, Y - 42, X, Y - 58); x.fill();
          x.fillStyle = '#2a2350'; x.beginPath(); x.arc(X, Y - 2, 19, 0, TAU); x.fill(); x.strokeStyle = '#ffd75e'; x.lineWidth = 3; x.stroke(); if (img.complete && img.naturalWidth) { x.save(); x.beginPath(); x.arc(X, Y - 2, 17.5, 0, TAU); x.clip(); x.drawImage(img, X - 19, Y - 20, 38, 38); x.restore(); } }
        parts = parts.filter(p => (p[4] -= dt * 1.1) > 0); for (const p of parts) { p[0] += p[2] * dt; p[1] += p[3] * dt; x.globalAlpha = p[4]; x.fillStyle = `hsl(${p[5]},95%,60%)`; x.beginPath(); x.arc(p[0], p[1], 6 * p[4] + 1, 0, TAU); x.fill(); } x.globalAlpha = 1;
        x.textAlign = 'center'; x.font = '54px "Lilita One",system-ui'; const c = boom && !fly ? hist[0] : m; x.fillStyle = boom && !fly ? '#ff6b7a' : fly?.out ? '#5fe39a' : '#fff'; x.fillText(c.toFixed(2) + '×', W / 2, 72); x.font = '800 14px Nunito,system-ui'; x.fillStyle = '#d8ccff'; x.fillText(boom && !fly ? 'Boom!' : fly ? fly.out ? `You got out at ${xs(fly.out)}` : !fly.bet ? 'Watching this one' : fly.auto ? `Cashing out at ${fly.auto}×` : 'Cash out any time' : 'Ready for take-off', W / 2, 96);
        if (fly) { if (now - lastTick > .5 / (1 + Math.log(m))) { lastTick = now; if (!fly.out) sfx('tick'); } if (fly.dead) over(); else if (!fly.out && fly.bet) t.main(`Cash out · 🪙 ${fmt(R.pays(fly.bet, m))}`, () => cash(at()), 'green'); }
      });
    },
  },
  // ================= Bone Dig =================
  dig: {
    name: 'Bone Dig', icon: '🦴',
    how: () => `<p>25 holes. Some hide a trap, the rest hide bones. Every bone raises the multiplier. Stop whenever you like and take the coins, but hit a trap and the bet is gone.</p><p>More traps means faster multipliers.</p><p class="cas-dim">Tops out at ${R.MINES_MAX}×. Pays back about 97% over time, however you play it.</p>`,
    start(t) {
      let n = LS.get('cas_traps', 3), G = t.round.get(), bar; if (!R.MINES.includes(n)) n = 3;
      t.el.innerHTML = `<div class="cas-dig"><div class="cas-seg sm"><span>Traps</span>${R.MINES.map(k => `<button data-k="${k}">${k}</button>`).join('')}</div><div class="cas-holes">${Array.from({ length: 25 }, (_, i) => `<button data-i="${i}" aria-label="Hole ${i + 1}"></button>`).join('')}</div><div class="cas-line"></div></div>`; const holes = $$('.cas-holes button', t.el), line = $('.cas-line', t.el);
      const seg = () => $$('.cas-seg button', t.el).forEach(b => b.classList.toggle('on', +b.dataset.k === (G && !G.over ? G.n : n)));
      const draw = () => { seg(); if (G) t.mate.show({ n: G.n, b: G.bet, o: G.open, v: G.over ? 1 : 0, t: G.over ? G.traps : [] }); holes.forEach((h, i) => { const o = G?.open.includes(i), tr = G?.over && G.traps.includes(i), txt = o ? tr ? '💥' : '🦴' : G?.over ? tr ? '🪤' : '🦴' : ''; h.className = (o ? 'dug' : G?.over ? 'shut' : '') + (tr ? ' trap' : ''); if (h.textContent !== txt) h.textContent = txt; h.disabled = !G || G.over || o; }); const k = G?.open.length || 0;
        line.innerHTML = G && !G.over ? k ? `<b>${xs(R.digX(G.n, k))}</b> now · next bone <b>${xs(R.digX(G.n, k + 1))}</b>` : `First bone pays <b>${xs(R.digX(G.n, 1))}</b>` : `First bone pays ${xs(R.digX(n, 1))}, five pay ${xs(R.digX(n, 5))}`; };
      const playing = () => { t.foot.innerHTML = '<button class="cas-go"></button>'; const k = G.open.length; t.main(k ? `Take 🪙 ${fmt(R.pays(G.bet, R.digX(G.n, k)))}` : 'Pick a hole', k ? take : null, 'green'); };
      const betting = () => { bar = betBar(t, { label: b => `Start digging · 🪙 ${fmt(b)}`, go: b => { if (!t.take(b)) return; t.clear(); G = { bet: b, n, traps: R.digBoard(n), open: [] }; t.round.set(G); sfx('chip'); draw(); playing(); } }); };
      const end = back => { G.over = 1; t.round.set(null); t.book(back, G.bet)(); draw(); t.result(G.bet, back, back ? `${G.open.length} bone${G.open.length > 1 ? 's' : ''}` : 'A trap!'); betting(); };
      const take = () => end(R.pays(G.bet, R.digX(G.n, G.open.length)));
      $('.cas-seg', t.el).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; if (G && !G.over) return t.say('Finish this dig first'); G = null; n = +k; LS.set('cas_traps', n); sfx('chip'); draw(); };
      $('.cas-holes', t.el).onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (i == null || !G || G.over || G.open.includes(+i)) return; G.open.push(+i); if (G.traps.includes(+i)) { sfx('boom'); buzz([120, 40, 80]); return end(0); } t.round.set(G); sfx('dig'); buzz(12); if (G.open.length === 25 - G.n || R.digX(G.n, G.open.length) >= R.MINES_MAX) return take(); draw(); playing(); };
      t.watch = v => { const k = G && !G.over ? G.open.length : 0, was = G; G = { n: v.n, bet: v.b, open: v.o, over: v.v, traps: v.t }; if (v.o.length > k && was) sfx('dig'); draw(); if (v.v && was) { const hit = v.o.some(i => v.t.includes(i)); if (hit) sfx('boom'); t.result(v.b, hit ? 0 : R.pays(v.b, R.digX(v.n, v.o.length)), hit ? 'A trap!' : `${v.o.length} bones`); } };
      draw(); if (G) { playing(); t.say('Carrying on with your dig'); } else betting();
    },
  },
  // ================= Higher or Lower =================
  hilo: {
    name: 'Higher or Lower', icon: '↕️',
    how: () => `<p>Will the next card be higher or lower? Every right guess grows your winnings: safe guesses a little, risky ones a lot. Take the coins whenever you like. One wrong guess and the bet is gone.</p><p>Getting the same card again counts as right. Ace is the lowest and King the highest, so next to those you pick between “different” and “the same”.</p><p class="cas-dim">Tops out at ${R.HILO_MAX}×. Pays back about 97% over time.</p>`,
    start(t) {
      let G = t.round.get(), last = G ? null : R.card(), bar; t.el.innerHTML = '<div class="cas-felt hilo"><div class="cas-trail"></div><div class="cas-one"></div><div class="cas-line"></div><div class="cas-guess"><button data-m="hi"></button><button data-m="lo"></button></div></div>';
      const one = $('.cas-one', t.el), line = $('.cas-line', t.el), gs = $$('.cas-guess button', t.el); const cur = () => G ? G.cards[G.cards.length - 1] : last;
      const draw = nw => { const c = cur(), r = c.r; one.innerHTML = cardHTML(c, { cls: 'huge ' + (nw ? 'new' : '') }); $('.cas-trail', t.el).innerHTML = (G ? G.cards.slice(0, -1).slice(-9) : []).map(c => cardHTML(c, { cls: 'mini' })).join('');
        const live = G && !G.over; if (G) t.mate.show({ b: G.bet, c: cEnc(G.cards.slice(-10)), q: G.q, k: G.k, v: G.over ? 1 : 0, w: G.back || 0 }); gs.forEach(b => { const d = b.dataset.m, p = R.hiloP(r, d); b.disabled = !live; b.innerHTML = `<b>${d === 'hi' ? r === 1 ? '⬆ Higher' : r === 13 ? '= Same' : '⬆ Higher or same' : r === 13 ? '⬇ Lower' : r === 1 ? '= Same' : '⬇ Lower or same'}</b><small>${Math.round(p * 100)}% chance · ${xs(R.hiloX((live ? G.q : 1) * p))}</small>`; });
        line.innerHTML = live ? G.k ? `Now worth <b>${xs(R.hiloX(G.q))}</b>` : 'What comes next?' : 'Bet, then guess the next card'; };
      const playing = () => { t.foot.innerHTML = '<button class="cas-go"></button>'; t.main(G.k ? `Take 🪙 ${fmt(R.pays(G.bet, R.hiloX(G.q)))}` : 'Pick higher or lower', G.k ? take : null, 'green'); };
      const betting = () => { bar = betBar(t, { label: b => `Start · 🪙 ${fmt(b)}`, go: b => { if (!t.take(b)) return; t.clear(); G = { bet: b, cards: [G ? cur() : last], q: 1, k: 0 }; t.round.set(G); sfx('card'); draw(); playing(); } }); };
      const end = (back, note) => { G.over = 1; G.back = back; t.round.set(null); t.book(back, G.bet)(); draw(!back); t.result(G.bet, back, note); betting(); };
      const take = () => end(R.pays(G.bet, R.hiloX(G.q)), `${G.k} right`);
      $('.cas-guess', t.el).onclick = e => { const d = e.target.closest('[data-m]')?.dataset.m; if (!d || !G || G.over) return; const c = cur(), n = R.card(), ok = R.hiloWins(c.r, n.r, d); G.cards.push(n); sfx('card'); if (!ok) return end(0, `It was ${R.RANKS[n.r]}${R.SUITS[n.s]}`); G.q *= R.hiloP(c.r, d); G.k++; t.round.set(G); sfx('up'); buzz(12); if (R.hiloX(G.q) >= R.HILO_MAX) return take(); draw(true); playing(); };
      t.watch = v => { const was = G; G = { bet: v.b, cards: cDec(v.c), q: v.q, k: v.k, over: v.v }; sfx('card'); draw(!was || !v.w); if (v.v && was) t.result(v.b, v.w, v.w ? `${v.k} right` : 'Wrong guess'); };
      draw(); if (G) { playing(); t.say('Carrying on with your cards'); } else betting();
    },
  },
};
function slotSym(i) { const s = R.SLOT.sym[i], p = H.slotPets[+s.k[1] - 1]; return s.k[0] === 'p' && p ? `<img src="${thumb(p.id)}" alt="">` : { wild: '<b class="w">🐾<small>WILD</small></b>', seven: '<b class="sv">7</b>', bell: '🔔', melon: '🍉', cherry: '🍒', bone: '🦴', star: '⭐' }[s.k]; }
