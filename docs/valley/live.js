// Pet Valley, live: see each other walk around the same valley and the same rooms.
//
// Both phones share one small note a day in the database, /siegelobby/b<start of the UTC day + 1>-5 { map: 'lounge',
// ready: { <player key>: "state" } } (Pet Siege's lobbies already allow this shape, and clear away old ones). Each phone only
// ever writes its own state, and nothing about coins or buildings goes through here. Moves are sent about 4 times a second
// while you're both in the same valley, and hardly at all otherwise.
import { Lobby } from '../siege/net.js?v=4';

// valley = whose valley, room = building id or '', act = what they're busy with ('ride:<building>:<seat>', 'game:<id>', 'swim'...)
const FIELDS = ['valley', 'room', 'x', 'z', 'rot', 'y', 'act', 'prop', 'uid', 'pet', 'finish', 'size', 'say', 'win', 'rev', 't', 'tbl'], NUM = new Set(['x', 'z', 'rot', 'y', 'rev', 't']);
export const pack = s => FIELDS.map(k => String(s[k] ?? '').replace(/[~\n]/g, '').slice(0, k === 'tbl' ? 340 : 60)).join('~');   // tbl: their Casino table (casino-live.js)
export function unpack(str) {
  const a = String(str || '').split('~'); if (a.length < FIELDS.length - 1) return null;
  const s = Object.fromEntries(FIELDS.map((k, i) => [k, NUM.has(k) ? +a[i] : a[i] ?? ''])); return [...NUM].every(k => Number.isFinite(s[k])) ? s : null;
}
const DEAD = 40000, dayId = () => `b${Math.floor(Date.now() / 864e5) * 864e5 + 1}-5`;
export class Live {
  // state() -> my state now; onFriend(state | null) is called on every change
  constructor(url, me, friend, { state, onFriend }) { Object.assign(this, { url, me, friend, state, onFriend }); this.f = null; this.raw = null; this.heard = 0; this.sent = ''; this.sentAt = 0; this.busy = false; this.lb = null; this.fails = 0; }
  start() { if (this.timer) return; this.timer = setInterval(() => this.tick(), 110); this.open(); }
  stop(closing = false) {
    if (!this.timer) return; clearInterval(this.timer); this.timer = null; const lb = this.lb; this.lb = null; this.gone(); if (!lb) return; lb.close();
    const url = lb.path() + '?x-http-method-override=PATCH', body = JSON.stringify({ [`ready/${this.me}`]: 'off' });   // tells the other phone right away
    if (!closing || !navigator.sendBeacon?.(url, body)) fetch(lb.path(), { method: 'PATCH', body, keepalive: true }).catch(() => { });
  }
  gone() { if (this.f) { this.f = null; this.onFriend(null); } }
  async open() {
    if (this.opening) return; this.opening = true; this.lb?.close(); const lb = this.lb = new Lobby(this.url, dayId(), this.me); this.raw = null; this.first = true; this.sent = '';
    lb.onChange = d => { if (this.lb === lb) this.read(d); };
    try { await lb.open(); if (!lb.data) await this.make(lb); } catch { if (this.lb === lb) { this.lb = null; this.retry = Date.now() + 8000; } } this.opening = false;
  }
  make(lb) { return lb.put('', { host: this.me, map: 'lounge', mode: 'live', t: new Date().toISOString() }).catch(() => { }); }   // refused = the other phone just made it
  read(d) {
    const raw = d?.ready?.[this.friend] ?? null; if (raw === this.raw) return; const first = this.first; this.raw = raw; this.first = false;
    const s = unpack(raw); if (!s) return this.gone(); if (first && Math.abs(Date.now() - s.t) > DEAD) return;   // left over from earlier
    this.heard = Date.now(); this.f = s; this.onFriend(s);
  }
  tick() {
    const now = Date.now(); if (!this.lb) { if (!this.opening && now > (this.retry || 0)) this.open(); return; }
    if (this.lb.id !== dayId()) return void this.open();
    if (this.f && now - this.heard > DEAD) this.gone();
    if (!this.opening && !this.lb.data?.host && now > (this.madeAt || 0)) { this.madeAt = now + 5000; this.make(this.lb); return; }   // cleared away: put it back
    if (this.busy || this.opening || now < this.wait) return; const s = this.state(); if (!s) return;
    const together = this.f && this.f.valley === s.valley, key = pack({ ...s, t: 0 }), place = s.valley + s.room + s.say + s.win + s.pet, age = now - this.sentAt;
    if (!(age > 12000 || place !== this.place && age > 200 || together && key !== this.sent && age > 240)) return;
    const lb = this.lb; this.busy = true; this.sent = key; this.place = place; this.sentAt = now;
    lb.patch({ [`ready/${this.me}`]: pack({ ...s, t: now }) }).then(() => { this.fails = 0; }, async () => { this.sent = this.place = ''; this.wait = Date.now() + Math.min(20000, 1000 * 2 ** this.fails++); if (this.fails > 1 && this.lb === lb) await this.make(lb); }).finally(() => { this.busy = false; });
  }
}
