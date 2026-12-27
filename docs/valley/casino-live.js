// The Casino, two at a time: sharing a table, or watching the other player's game.
//
// What each player is doing at a table is one small object, sent with where they stand (live.js):
//   { g: game, w: 1 if only watching, b: bets down for the next round, k: 1 = ready, go: [id, result] (a round I started),
//     p: [id, my bets, extra] (what I have on the round being played), x: my moves this round, z: 1 = busy with a round, f: extras, v: what a watcher sees }
// Sharing: press the button and the round waits a few seconds for the other one, then one phone draws the result and sends it
// in `go`. Both play the same result against their OWN bets and their own coins, so nothing the other phone sends can move
// your coins, and a lost connection only means you carry on alone.
const WAIT = 10000, SHORT = 7000;
export function mates(t, H, { shared, watching, games, draw, fmt, esc }) {
  const M = H.mate, me = { g: t.id }; if (watching) me.w = 1;
  const F = () => M?.get() || null, here = () => { const f = F(); return f && f.g === t.id && !f.w ? f : null }, sum = b => Object.values(b || {}).reduce((n, x) => n + x, 0);
  let wait = null, seen = here()?.go?.[0] ?? null, skips = 0, cur = null, told = null, fired = 0,   // fired: when I last started a round, until the friend is seen to join it
     view = '', chips = '', both = 0;
  const push = () => M?.set({ ...me });
  const A = {
    G: null,   // the game: { roll() -> result, play(result, bets, n), pay(result, bets, extra) -> [bet, back], stake(bets), status(friend), tick(friend) }
    me, here, name: M?.name || '', first: !M || M.key < M.friendKey, get waiting() { return !!wait; }, get round() { return cur; },
    set(k, v) { if (JSON.stringify(me[k]) === JSON.stringify(v)) return; me[k] = v; push(); },
    bets(b) { if (!wait) A.set('b', sum(b) ? { ...b } : undefined); },
    show(v) { if (!watching) { me.v = v; push(); } },   // for watchers
    // what the friend has on the round being played: [bets, extra], or null
    theirs() { const f = here(); return cur && f?.p?.[0] === cur.id && f.p[1] ? [f.p[1], f.p[2], f.x] : null; },
    start(b, n) {   // the button was pressed
      if (wait) return fire(); if (t.busy || t.inRound) return; const f = shared && here();
      wait = { b, n, t0: Date.now() }; if (!f || (!f.k && !f.b && skips >= 2)) return fire();
      wait.till = Date.now() + (f.b || f.k ? WAIT : SHORT); me.b = b; me.k = 1; push(); t.hold?.(true); tick();
    },
    say(txt) { told = [txt, Date.now() + 6000]; strip(); },
    tell() {   // how the friend did, at the same moment as your own result
      const q = A.theirs(); if (!q || !A.G?.pay) return; const [bet, back] = A.G.pay(cur.v, q[0], q[1], q[2]), d = back - bet; if (bet) A.say(`<b>${esc(M.name)}</b> ${d > 0 ? `won 🪙 ${fmt(d)}` : d === 0 ? 'got the bet back' : `lost 🪙 ${fmt(-d)}`}`);
    },
    stop() { clearInterval(timer); M?.set(null); },
  };
  function fire() {
    const w = wait; wait = null; me.k = undefined; t.hold?.(false); if (w.n && w.n > t.bal()) { t.say('Not enough coins', 'bad'); push(); t.idle?.(); return; }
    const f = here(); skips = f && !f.k && !f.b ? skips + 1 : 0; const id = Date.now() + (A.first ? 0 : .5); me.go = [id, A.G.roll()]; fired = Date.now(); begin(me.go, w.b, w.n);
  }
  function begin([id, v], b, n) {
    if (n && !t.take(n)) { b = {}; n = 0; } if (n) t.begun?.(b); const p = A.G.stake ? A.G.stake(b, v) : n ? [b] : [null];
    cur = { id, v, mine: n > 0 }; me.k = undefined; me.p = [id, ...p]; me.b = undefined; me.x = undefined; push(); A.G.play(v, b, n);
  }
  function tick() {
    const f = here(), now = Date.now();
    if (watching) { const s = f?.v ? JSON.stringify(f.v) : ''; if (s && s !== view && !t.busy) { view = s; t.watch?.(f.v); } return strip(); }
    if (shared) {
      if (!f) { seen = null; both = 0; } else if (!both) { both = now; if (seen === null) seen = f.go?.[0] ?? 0; skips = 0; if (!t.busy && !t.inRound && !wait && A.G.joined?.(f)) { seen = f.go[0]; begin(f.go, {}, 0); } }
      A.G.tick?.(f); A.set('z', t.busy || t.inRound ? 1 : undefined);
      if (wait && f?.z && !f.k) wait.till = Math.min(wait.t0 + 25000, Math.max(wait.till, now + SHORT));   // still on the last round: give them time
      const g = f?.go; if (f?.p && me.go && f.p[0] === me.go[0]) fired = 0; if (g && g[0] !== seen && now - fired < 2500) seen = g[0];   // we both started at once: each plays their own
      if (g && g[0] !== seen && !t.busy && !t.inRound) { seen = g[0]; const w = wait; wait = null; if (w) t.hold?.(false); if (A.G.same && !A.G.same(g[1])) { begin(g, {}, 0); if (w) t.say('New line-up: your chips came back'); } else begin(g, w?.b || {}, w?.n || 0); }
      else if (wait) {
        if (f?.k && !wait.both) wait.both = now;
        if (!f || now > wait.till && !f.k || f.k && (A.first || now - wait.both > 4000)) fire(); else t.main(`Waiting for ${esc(M.name)} · ${Math.max(1, Math.ceil((wait.till - now) / 1000))}<small>Tap to go now</small>`, fire, 'wait');
      }
      const c = f ? f.b || (cur && f.p?.[0] === cur.id && (t.busy || t.inRound) ? f.p[1] : null) || {} : {}, s = JSON.stringify(c); if (s !== chips) { chips = s; t.friendChips?.(c); }
    }
    strip();
  }
  let html = null;
  function strip() {
    const f = F(), n = `<i></i><span><b>${esc(M?.name)}</b> `, gm = f && games[f.g], btn = (d, l) => `</span><button class="t" data-mate="${d}">${l}</button>`; let h = '';
    if (told && Date.now() < told[1] && f) h = `<i></i><span>${told[0]}</span>`;
    else if (watching && !(f && f.g !== t.id && !f.w)) h = `${here() ? `<i></i><span>Watching <b>${esc(M.name)}</b>` : `<span><b>${esc(M.name)}</b> left the table`}${btn('play', 'Play')}`;
    else if (!f || !gm) h = '';
    else if (f.g === t.id) h = shared ? `${n}${A.G.status?.(f) || (f.z && !t.busy ? 'is still on the last round' : f.k ? 'is ready' : f.b ? `has 🪙 ${fmt(sum(f.b))} down` : 'is at your table')}</span>` : f.w ? `${n}is watching you 👀</span>` : `${n}is playing this too${btn('go', 'Watch')}`;
    else h = f.w ? `${n}is watching ${esc(gm.name)}</span>` : `${n}is playing ${esc(gm.name)}${btn('go', gm.shared ? 'Join' : 'Watch')}`;
    if (h !== html) { html = h; draw(h); }
  }
  const timer = M ? setInterval(tick, 120) : 0; push();
  A.click = what => { const f = F(); if (what === 'play') M.open(t.id, false); else if (f && games[f.g]) M.open(f.g, !games[f.g].shared); };
  A.tick = tick; return A;
}
// cards as one letter each, and short names for pets, to keep the messages small
export const cEnc = l => l.map(c => String.fromCharCode(65 + c.s * 13 + c.r - 1)).join(''), cDec = s => [...s].map(ch => { const n = ch.charCodeAt(0) - 65; return { r: n % 13 + 1, s: Math.floor(n / 13) }; });
export const tag = id => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36).padStart(7, '0').slice(-6); };
