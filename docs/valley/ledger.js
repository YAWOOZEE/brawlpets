// The Casino's books. Playing makes a lot of tiny bets, so they are added up on the phone (localStorage) and saved to the
// database as one event per game each time you leave a table:
//   /valley/<tag key>/<id> { a: 'casino', t, g: game, in: coins bet, out: coins paid back, n: rounds, w: biggest win (profit) }
// A bet is written down the moment it is made, before anything spins, so closing the page can't undo a loss or lose a win.
// { open: { game: { in, out, n, w } }, sent: { event id: event } } : `sent` ones stay until the database is seen to have them.
const name = key => 'bpv_cas_' + key;
function read(key) { try { const b = JSON.parse(localStorage.getItem(name(key))); if (b?.open && b.sent) return b; } catch { } return { open: {}, sent: {} }; }
const write = (key, b) => { try { localStorage.setItem(name(key), JSON.stringify(b)); } catch { } };

export function add(key, g, d) {
  const b = read(key), o = (b.open[g] ||= { in: 0, out: 0, n: 0, w: 0 });
  o.in += d.in || 0; o.out += d.out || 0; o.n += d.n || 0; o.w = Math.max(o.w, d.w || 0); write(key, b);
}
// everything the database doesn't have yet, as a list of { g, in, out, n, w }
export function waiting(key, saved = {}) { const b = read(key); return [...Object.entries(b.open).map(([g, o]) => ({ g, ...o })), ...Object.entries(b.sent).filter(([id]) => !saved[id]).map(([, e]) => e)]; }
export const net = (key, saved) => waiting(key, saved).reduce((n, o) => n + o.out - o.in, 0);

let busy = null;
export const flush = (key, url, done) => busy ||= run(key, url, done).finally(() => { busy = null; });
async function run(key, url, done) {
  let b = read(key), ms = Date.now(); const ids = Object.keys(b.open).filter(g => b.open[g].n || b.open[g].in || b.open[g].out);
  if (ids.length) {
    for (const g of ids) { while (b.sent[`b${ms}-9`]) ms++; const o = b.open[g]; b.sent[`b${ms}-9`] = { a: 'casino', t: new Date(ms).toISOString(), g, in: o.in, out: o.out, n: o.n, w: o.w }; ms++; }
    b.open = {}; write(key, b);
  }
  for (const [id, ev] of Object.entries(read(key).sent)) {
    if (ev.ok) continue;
    const at = `${url}/valley/${key}/${id}.json`, { ok, ...body } = ev;
    try {
      let r = await fetch(at, { method: 'PUT', body: JSON.stringify(body), keepalive: true });
      if (r.status === 401 || r.status === 403) {   // refused: either it's already there (an earlier try got through) or the id is taken
        const now = await fetch(at, { cache: 'no-store' }).then(x => x.ok ? x.json() : null);
        if (now && now.a === 'casino' && now.t === ev.t && now.g === ev.g) r = { ok: true };
        else if (now) { b = read(key); delete b.sent[id]; let m = +id.slice(1, -2) + 1; while (b.sent[`b${m}-9`]) m++; b.sent[`b${m}-9`] = { ...body, t: new Date(m).toISOString() }; write(key, b); continue; }
      }
      if (!r.ok) continue;
      b = read(key); if (b.sent[id]) b.sent[id].ok = 1; write(key, b); done(id, body);
    } catch { return; }   // no signal: it goes next time
  }
}
// after reading the database: forget what it now has
export function prune(key, saved = {}) { const b = read(key), n = Object.keys(b.sent).length; for (const id of Object.keys(b.sent)) if (saved[id]) delete b.sent[id]; if (Object.keys(b.sent).length !== n) write(key, b); }
