// Pet Safari rules for what gets saved. Pure: no DOM, no Math.random. app.js uses this for pets and coins.
//
// Your location is never saved. The database only gets, as write-once events in /safari/<tag key>/<b<ms>-10>:
//   { a: 'keep', t, day, id, kind, finish, size, n }   a catch you kept (safari.keeps a day; n = how many the bag let go with the last one: old saves only)
//                                                      the pet's uid is "<tag key>_<event id>", so it trades and fuses like any pet
//   { a: 'team', t, pets: "uid,uid,uid" }              the 3 pets that defend for you (the newest one counts)
//   { a: 'battle', t, day, vs, won, n }                a finished battle: vs = 'giant' | 'team' | 'live'; giant with n: 2 = both of you together ('raid')
//   { a: 'battle', t, day, vs: 'live', won: false, n }  not a battle: n pets sold from the bag (this shape is one the database rules already allow)
// Coin amounts are never in an event: they come from config safari.coins (daily cap per kind of battle) and safari.letGo.
// `day` is the player's own date (YYYY-MM-DD), which must be near the event's time.

const DAY = 864e5;
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayOk = (day, ms) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || ''); return !!m && Math.abs(Date.UTC(+m[1], +m[2] - 1, +m[3]) + DAY / 2 - ms) < 2 * DAY; };

export function sortEvents(events) {
  return Object.entries(events || {}).map(([eid, e]) => ({ ...e, eid, ms: Date.parse(e?.t) })).filter(e => e.a && Number.isFinite(e.ms))
    .sort((x, y) => x.ms - y.ms || (x.eid < y.eid ? -1 : 1));
}
// Coins for selling n pets from the bag (safari.letGo: so much each, and only so many a day pay)
export const letGoPay = (C, n) => C.letGo ? C.letGo.win * Math.min(C.letGo.cap, Math.max(0, Math.floor(+n || 0))) : 0;
// Everything one player's events add up to, as of `until`.
export function replay(C, events, until = Infinity) {
  const out = { kept: [], keeps: {}, coins: 0, team: [], record: {}, paid: {}, feed: [] };
  for (const e of sortEvents(events)) {
    if (e.ms > until) break;
    if (e.a === 'keep') {
      if (!dayOk(e.day, e.ms) || (out.keeps[e.day] || 0) >= (C.keeps || 1) || !e.id || !e.kind) continue;   // only so many a day
      out.keeps[e.day] = (out.keeps[e.day] || 0) + 1;
      const pet = { kind: e.kind, id: e.id, finish: e.finish || null, size: e.size || null };
      out.kept.push({ id: e.eid, t: e.t, pet, tier: C.keepTier ?? 1 }); { const k = `${e.day}|letGo`, p = Math.min(letGoPay(C, e.n), letGoPay(C, 1e9) - (out.paid[k] || 0)); out.paid[k] = (out.paid[k] || 0) + p; out.coins += p; } out.feed.push({ ...e, pet });
    } else if (e.a === 'team') out.team = String(e.pets || '').split(',').filter(Boolean).slice(0, 3);
    else if (e.a === 'battle') {
      if (!dayOk(e.day, e.ms)) continue;
      if (e.vs === 'live' && e.n) { const k = `${e.day}|letGo`, p = Math.max(0, Math.min(letGoPay(C, e.n), letGoPay(C, 1e9) - (out.paid[k] || 0))); out.paid[k] = (out.paid[k] || 0) + p; out.coins += p; continue; }
      const vs = e.vs === 'giant' && e.n === 2 ? 'raid' : e.vs, r = C.coins?.[vs]; if (!r) continue;
      const rec = (out.record[vs] ||= { won: 0, lost: 0 }); rec[e.won ? 'won' : 'lost']++;
      let pay = 0;
      if (e.won) { const k = `${e.day}|${vs}`; if ((out.paid[k] || 0) < r.cap) { out.paid[k] = (out.paid[k] || 0) + 1; pay = r.win; } }
      out.coins += pay; out.feed.push({ ...e, vs, pay });
    }
  }
  return out;
}
// What selling n pets would pay right now, and what a win would (0 once today's cap is used up)
export const sellPay = (C, st, n, day) => Math.max(0, Math.min(letGoPay(C, n), letGoPay(C, 1e9) - (st.paid[`${day}|letGo`] || 0)));
export const nextPay = (C, st, vs, day) => (st.paid[`${day}|${vs}`] || 0) < (C.coins?.[vs]?.cap || 0) ? C.coins[vs].win : 0;
