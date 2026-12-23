// Pet Valley pace check (town-design.md "Pace"): plays a month (and on to max) of check-ins with a real collection,
// once and twice a day, through the real rules in docs/valley/sim.js, and reports when each Town Hall level comes
// and how coin income compares with today's 3 equips.
//
// It runs in a browser (there's no Node here): copy it next to the game and open the harness page.
//   mkdir -p docs/_tmp && cp engine/valley_pace.js docs/_tmp/ && cp engine/valley_pace.html docs/_tmp/
//   then open http://127.0.0.1:<port>/_tmp/valley_pace.html?sync=http://127.0.0.1:<fake db port>
// (docs/_tmp is never committed.)
//
// run(S, V, coinCfg, pets, opts) -> report.  pets: [{ uid, pet }] (the collection; it doesn't grow during the run)
// profile: 'afk' (sets the town up once with the best jobs, then only collects once a day and never builds),
//          'once' (once a day: collect, best jobs, build), 'twice' (the same at 6pm and 6am).
export function run(S, V, coinCfg, pets, { profile = 'once', days = 120, startHour = 18 } = {}) {
  const perDay = profile === 'twice' ? 2 : 1, afk = profile === 'afk';
  const mult = p => { const f = coinCfg.finishMult[p.finish] || 0, s = coinCfg.sizeMult[p.size] || 0; return f || s ? f + s : 1; };
  const per = Object.assign({}, coinCfg.perDay, ...(coinCfg.perDayFrom || []).map(x => x[1]));   // the newest rates
  const rate = p => Math.round((p.ultra ? per.ultra : per[p.kind] || 0) * mult(p) * 100) / 100;
  const byUid = Object.fromEntries(pets.map(x => [x.uid, x.pet]));
  const ctx = { key: 'SIM', rate, petAt: u => byUid[u] || null };
  const best3 = pets.map(x => rate(x.pet)).sort((a, b) => b - a).slice(0, 3);
  const equipRate = best3.reduce((a, b) => a + b, 0);
  const t0 = Date.UTC(2027, 0, 1, startHour);
  const events = [];
  let n = 0;
  const add = (ev, t) => { const e = { ...ev, t: new Date(t).toISOString(), eid: `b${t}-${String(++n).padStart(5, '0')}`, ms: t }; events.push(e); return e; };
  const town = t => S.replay(V, ctx, events, t);
  add({ a: 'found', pets: pets.slice().sort((a, b) => rate(b.pet) - rate(a.pet)).slice(0, 3).map(x => x.uid).join(',') }, t0);
  const out = { equipRate, th: { 1: 0 }, daily: [], coinsSpent: 0, matsMade: 0 };
  const visits = perDay === 2 ? [0, 12 * 36e5] : [0];   // 6pm, and 6am
  // free spot for a new building (spiral out from the middle)
  const spot = (tw, type) => {
    const [x0, y0, x1, y1] = S.area(V, S.hallLvl(tw)), cells = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cells.push([x, y]);
    const mid = (x0 + x1) / 2;
    cells.sort((a, b) => Math.hypot(a[0] - mid, a[1] - mid) - Math.hypot(b[0] - mid, b[1] - mid));
    return cells.find(([x, y]) => S.fitsAt(V, tw, type, x, y)) || null;
  };
  for (let d = 0; d < days; d++) {
    for (const off of visits) {
      let t = t0 + d * S.DAY + off + (d === 0 && off === 0 ? 60000 : 0);
      if (t <= t0) continue;
      add({ a: 'collect', id: 'all' }, t);
      if (afk && d > 0) continue;
      // jobs: the best plan
      let tw = town(t);
      const plan = S.bestPlan(V, ctx, tw, pets);
      for (const u of Object.keys(tw.jobs)) if (plan[u] !== tw.jobs[u]) add({ a: 'job', u, to: '' }, t);
      for (const [u, bid] of Object.entries(plan)) if (tw.jobs[u] !== bid) add({ a: 'job', u, to: bid }, t);
      // spend: Town Hall first, then new buildings, then upgrades (cheapest first)
      for (let k = 0; k < (afk ? 0 : 12); k++) {
        tw = town(t);
        if (S.busy(tw) >= S.builders(V, tw)) break;
        const opts = [];
        const hall = tw.b.hall;
        if (!hall.up) opts.push({ ev: { a: 'up', id: 'hall' }, type: 'hall', lvl: hall.lvl + 1, pri: 0 });
        const BUILD = Object.keys(V.buildings).filter(k => k !== 'hall' && k !== 'bank' && !V.buildings[k].deco);
        for (const type of BUILD) {
          if (type === 'house' && S.beds(V, tw) >= pets.length) continue;
          if (S.ofType(tw, type).length < S.maxCount(V, tw, type)) { const p = spot(tw, type); if (p) opts.push({ ev: { a: 'build', b: type, x: p[0], y: p[1] }, type, lvl: 1, pri: V.buildings[type].group === 'fun' ? 2 : 1 }); }
        }
        for (const b of S.list(tw)) if (b.type !== 'hall' && !b.up && b.lvl >= 1 && !(b.type === 'house' && S.beds(V, tw) >= pets.length)) opts.push({ ev: { a: 'up', id: b.id }, type: b.type, lvl: b.lvl + 1, pri: 2 });
        const ok = opts.filter(o => S.costOf(V, o.type, o.lvl) && !S.check(V, ctx, tw, S.costEvent(V, o.ev, o.type, o.lvl)))
          .sort((a, b) => a.pri - b.pri || S.costOf(V, a.type, a.lvl).mats - S.costOf(V, b.type, b.lvl).mats);
        // save up for the Town Hall when it's the next thing and within a day's reach
        const hallNext = !hall.up && hall.lvl < V.buildings.hall.max && S.costOf(V, 'hall', hall.lvl + 1);
        if (!ok.length) break;
        const pickO = ok[0];
        if (pickO.type !== 'hall' && hallNext && tw.mats + matsPerDay(tw) >= hallNext.mats && tw.mats - S.costOf(V, pickO.type, pickO.lvl).mats < hallNext.mats) break;
        add(S.costEvent(V, pickO.ev, pickO.type, pickO.lvl), t);
        out.coinsSpent += S.costOf(V, pickO.type, pickO.lvl).coins;
      }
    }
    const tw = town(t0 + (d + 1) * S.DAY - 1);
    const hl = S.hallLvl(tw);
    for (let l = 1; l <= hl; l++) if (out.th[l] == null) out.th[l] = d + 1;
    const coinRate = S.ofType(tw, 'bank').reduce((s, b) => s + S.storage(V, ctx, tw, b).rate, 0);
    out.daily.push({ day: d + 1, hall: hl, buildings: S.list(tw).filter(b => b.lvl >= 1).length, slots: S.list(tw).reduce((s, b) => s + S.slots(V, b), 0),
      workers: Object.keys(tw.jobs).length, coinRate, got: tw.coinsIn, ratio: coinRate / equipRate, matsPerDay: matsPerDay(tw), mats: tw.mats, coinsIn: tw.coinsIn, coinsOut: tw.coinsOut,
      charm: S.charm ? S.charm(V, tw) : 0, levels: S.list(tw).map(b => (({ hall: 'T', bank: 'B', workshop: 'W', house: 'h' })[b.type] || b.type.slice(0, 3)) + b.lvl).sort().join(' ') });
  }
  // what was really collected per day (the last 7 days), as a share of today's equips
  out.daily.forEach((x, i) => { const j = Math.max(0, i - 7), y = out.daily[j]; x.gotRate = i >= 7 ? (x.got - y.got) / 7 : x.got / (i + 1); x.gotRatio = x.gotRate / equipRate; });
  function matsPerDay(tw) { return S.list(tw).filter(b => S.resOf ? S.resOf(b) === 'mats' : b.type === 'workshop').reduce((s, b) => s + S.storage(V, ctx, tw, b).rate, 0); }
  // at max: a full Coin Bank (best pets)
  const topN = pets.map(x => rate(x.pet)).sort((a, b) => b - a);
  const bk = V.buildings.bank, maxSlots = bk.slots[bk.slots.length - 1];
  out.dayOneRatio = topN.slice(0, bk.slots[0]).reduce((a, b) => a + b, 0) * bk.rate[0] / equipRate;
  out.maxRatio = topN.slice(0, maxSlots).reduce((a, b) => a + b, 0) * bk.rate[bk.rate.length - 1] / equipRate;
  return out;
}
