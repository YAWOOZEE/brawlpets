// Pet Siege co-op over the Firebase Realtime Database (plain REST + its live stream, no SDK).
//
// /siegelobby/<id> = { host, map, mode, t, guest, ready: { <key>: loadout }, go: { seed, t },
//                      beat: { <key>: tick }, cmd: { <key>: { <n>: "tick|type|args" } }, hash: { <key>: "tick:hash" },
//                      snap: "tick|state", left: { <key>: tick } }
//
// Lockstep: both browsers run the same simulation (sim.js is deterministic). A command is stamped with a tick a little in
// the future and sent; "beat" says "I've sent every command up to this tick". Nobody steps past the other's beat, so both
// apply the same commands on the same ticks. Now and then both post a fingerprint of the game; if they ever differ the
// host posts its whole game state and the guest takes it.

export class Lobby {
  constructor(url, id, me) { this.url = url; this.id = id; this.me = me; this.data = null; this.es = null; this.onChange = null; }
  path(p = '') { return `${this.url}/siegelobby/${this.id}${p ? '/' + p : ''}.json`; }
  async req(method, p, body) {
    const r = await fetch(this.path(p), { method, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
    return r.json();
  }
  put(p, v) { return this.req('PUT', p, v); }
  patch(obj) { return this.req('PATCH', '', obj); }
  remove() { return this.req('DELETE', ''); }
  // Live copy of the lobby in this.data, kept up to date by the database's event stream.
  open() {
    this.close();
    return new Promise((res, rej) => {
      const es = this.es = new EventSource(this.path());
      let first = true;
      const take = kind => ev => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (!m) return;
        if (kind === 'put') this.data = setAt(this.data, m.path, m.data);
        else for (const [k, v] of Object.entries(m.data || {})) this.data = setAt(this.data, joinPath(m.path, k), v);
        if (first) { first = false; res(this); }
        this.onChange?.(this.data);
      };
      es.addEventListener('put', take('put'));
      es.addEventListener('patch', take('patch'));
      es.addEventListener('cancel', () => { this.onChange?.(this.data, 'cancel'); });
      es.onerror = () => { if (first) { first = false; this.close(); rej(new Error('stream')); } };   // later errors: EventSource reconnects by itself
    });
  }
  close() { this.es?.close(); this.es = null; }
}

const joinPath = (a, b) => (a.replace(/\/+$/, '') + '/' + b).replace(/^\/+/, '/');
function setAt(root, path, val) {
  const ps = path.split('/').filter(Boolean);
  if (!ps.length) return val ?? null;
  root = root && typeof root === 'object' ? root : {};
  let o = root;
  for (const k of ps.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
  if (val === null || val === undefined) delete o[ps[ps.length - 1]]; else o[ps[ps.length - 1]] = val;
  return root;
}

// Open lobbies (newest first), from a plain read. A lobby is "open" while nobody has started it and it's under 30 minutes old.
export async function listLobbies(url) {
  const r = await fetch(`${url}/siegelobby.json?orderBy="$key"&limitToLast=5`, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  return Object.entries((await r.json()) || {}).map(([id, l]) => ({ id, ...l })).sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
}
// Lobbies older than a day are deleted by whoever opens Siege next, so the database doesn't fill up.
export async function sweepLobbies(url) {
  const r = await fetch(`${url}/siegelobby.json?shallow=true`, { cache: 'no-store' }); if (!r.ok) return;
  const ids = Object.keys((await r.json()) || {}), old = Date.now() - 864e5;
  await Promise.all(ids.filter(id => +(id.match(/^b(\d+)-/)?.[1] || 0) < old).map(id => fetch(`${url}/siegelobby/${id}.json`, { method: 'DELETE' }).catch(() => {})));
}

// ---- commands as short text: "tick|type|a|b|c"
export function encodeCmd(at, c) {
  const a = c.t === 'place' ? [c.slot, c.cx, c.cz] : c.t === 'upgrade' || c.t === 'sell' || c.t === 'ability' ? [c.id] : c.t === 'target' ? [c.id, c.mode]
    : c.t === 'auto' ? [c.on ? 1 : 0] : c.t === 'speed' ? [c.v] : [];
  return [at, c.t, ...a].join('|');
}
export function decodeCmd(s, p) {
  const [at, t, a, b, c] = String(s).split('|'), n = x => +x;
  const cmd = t === 'place' ? { t, slot: n(a), cx: n(b), cz: n(c) } : t === 'upgrade' || t === 'sell' || t === 'ability' ? { t, id: n(a) } : t === 'target' ? { t, id: n(a), mode: b }
    : t === 'auto' ? { t, on: a === '1' } : t === 'speed' ? { t, v: n(a) } : { t };
  return { at: n(at), c: { ...cmd, p } };
}

// ---- loadouts as short text: "petId~finish~size,..."
export const encodeLoadout = l => l.map(s => [s.pet, s.finish || '', s.size || ''].join('~')).join(',');
export const decodeLoadout = t => String(t || '').split(',').filter(Boolean).map(x => { const [pet, finish, size] = x.split('~'); return { pet, finish, size }; });

// ---- lockstep driver for one game
export class Lockstep {
  constructor(lobby, me, other, { tps, isHost }) {
    Object.assign(this, { lobby, me, other, tps, isHost });
    this.through = -1;          // my beat: every command of mine for ticks <= this has been sent
    this.seq = 0;               // my next command number
    this.cmds = new Map();      // tick -> [{ p, n, c }]
    this.seen = { [me]: -1, [other]: -1 };   // highest command number read per player
    this.otherThrough = -1; this.otherAt = performance.now();
    this.myHashes = new Map(); this.snapSeen = ''; this.sentAt = 0; this.pending = {};
    this.gone = null;           // tick after which the other player is gone (left or dropped)
    this.kicked = false;        // the other player gave up on me
  }
  delay(speed) { return Math.ceil(0.55 * this.tps * speed) + 2; }
  // Queue a command of mine: it runs on a tick far enough ahead that the other browser hears about it in time.
  send(c, tick, speed) {
    const at = Math.max(tick + this.delay(speed), this.through + 1), n = this.seq++;
    this.add(this.me, n, { ...c, p: this.me }, at);
    this.through = Math.max(this.through, at);
    this.pending[`cmd/${this.me}/${n}`] = encodeCmd(at, c);
    this.flush(tick, speed, true);
  }
  add(p, n, c, at) {
    const l = this.cmds.get(at) || []; l.push({ p, n, c }); l.sort((a, b) => a.p.localeCompare(b.p) || a.n - b.n); this.cmds.set(at, l);
  }
  // Send my beat (and any queued commands) about every 120 ms of real time.
  flush(tick, speed, force = false) {
    const now = performance.now();
    if (!force && now - this.sentAt < 120) return;
    this.through = Math.max(this.through, tick + this.delay(speed));
    this.pending[`beat/${this.me}`] = this.through;
    const body = this.pending; this.pending = {}; this.sentAt = now;
    this.lobby.patch(body).catch(() => { this.pending = { ...body, ...this.pending }; });   // retry with the next beat
  }
  // Read the other player's new commands, beat, fingerprint and the host's state (from the live lobby copy).
  update(d) {
    if (!d) return;
    for (const p of [this.me, this.other]) {
      const l = d.cmd?.[p] || {};
      for (let n = this.seen[p] + 1; l[n] !== undefined; n++) {
        if (p !== this.me) { const { at, c } = decodeCmd(l[n], p); this.add(p, n, c, at); }
        this.seen[p] = n;
      }
    }
    const b = +(d.beat?.[this.other] ?? -1);
    if (b > this.otherThrough) { this.otherThrough = b; this.otherAt = performance.now(); }
    if (d.left?.[this.other] !== undefined && this.gone === null) this.gone = +d.left[this.other];
    if (d.left?.[this.me] !== undefined) this.kicked = true;
  }
  canStep(tick) { return tick <= this.otherThrough || (this.gone !== null && tick > Math.min(this.gone, this.otherThrough)); }
  cmdsAt(tick) { return this.cmds.get(tick) || []; }
  waitingFor() { return performance.now() - this.otherAt; }
  // Stop waiting for the other player: they're out from their last beat on.
  dropOther() { this.gone = this.otherThrough; return this.lobby.put(`left/${this.other}`, this.otherThrough).catch(() => {}); }
  // Leaving: my last commands, beat and "left" go in one write, so the other player knows exactly where I stopped.
  leave(closing = false) {
    const body = { ...this.pending, [`beat/${this.me}`]: this.through, [`left/${this.me}`]: this.through }; this.pending = {};
    // A closing page: sendBeacon is a plain POST (no CORS preflight), so browsers always send it; Firebase reads
    // x-http-method-override=PATCH and treats it as a PATCH.
    if (closing) { if (navigator.sendBeacon?.(this.lobby.path() + '?x-http-method-override=PATCH', JSON.stringify(body))) return Promise.resolve(); return fetch(this.lobby.path(), { method: 'PATCH', body: JSON.stringify(body), keepalive: true }).catch(() => {}); }
    return this.lobby.patch(body).catch(() => {});
  }
  // fingerprints: every 90 ticks
  checkpoint(tick, h) { this.myHashes.set(tick, h); if (this.myHashes.size > 40) this.myHashes.delete(this.myHashes.keys().next().value); this.pending[`hash/${this.me}`] = `${tick}:${h}`; }
  split(d) {   // true when the other player's latest fingerprint doesn't match mine for the same tick
    const [t, h] = String(d?.hash?.[this.other] || '').split(':');
    return t !== undefined && this.myHashes.has(+t) && this.myHashes.get(+t) !== h;
  }
}
