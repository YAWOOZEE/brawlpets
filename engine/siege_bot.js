// Siege balance bot (copy to docs/siege/_bot.js to load it in a local browser tab; don't deploy it). Plays like a solid player: places pets where they cover the most path,
// upgrades, saves up for the Kaiju, fires its ability on cooldown. run(S, opts) -> result.
export const LOADOUTS = {
  you: [
    { pet: 'nami-tiamat', role: 'Kaiju', finish: 'Electric', size: 'Huge', swim: true },
    { pet: 'osamason-raccoon', role: 'Artist', finish: 'Shadow', size: 'Huge', swim: false },
    { pet: 'grom-bulldog', role: 'Artillery', finish: 'Frost', size: 'Tiny', swim: false },
    { pet: 'cosmo-owl', role: 'Tank', finish: 'Aqua', size: 'Tiny', swim: false },
    { pet: 'bleood-raven', role: 'Artist', finish: 'Rainbow', size: '', swim: false },
  ],
  cozzlo: [
    { pet: 'sirius-lion-cub', role: 'Marksman', finish: '', size: 'Titanic', swim: false },
    { pet: 'mina-fox', role: 'Assassin', finish: 'Frost', size: 'Huge', swim: false },
    { pet: 'doug-dachshund', role: 'Support', finish: 'Rainbow', size: 'Huge', swim: false },
    { pet: 'chopper-behemoth', role: 'Kaiju', finish: 'Rainbow', size: '', swim: false },
    { pet: 'yeti-kevin', role: 'Festive', finish: 'Cosmic', size: '', swim: false },
  ],
};

export function run(S, { map = 'zigzag', mode = 'hard', seed = 1, who = 'you', every = 10, cap = 30 * 60 * 90 } = {}) {
  const loadout = LOADOUTS[who];
  const g = S.newGame({ map, mode, seed, players: [{ id: 'Y', name: 'Y', loadout }] });
  const p = g.players[0];
  const path = [...g.cells].map(c => c.split(',').map(Number));
  const score = (spec, x, z) => {
    const st = S.towerStats(spec, 0), cx = x + 0.5, cz = z + 0.5;
    let n = 0; for (const [a, b] of path) if (Math.hypot(a + 0.5 - cx, b + 0.5 - cz) <= st.range) n++;
    if (st.aura) { let m = 0; for (const t of g.towers) if (Math.hypot(t.x - cx, t.z - cz) <= st.range) m += 3; return n * 0.3 + m; }
    return n;
  };
  const bestSpot = slot => {
    const spec = loadout[slot]; let best = null, bs = -1;
    for (let x = 0; x < g.w; x++) for (let z = 0; z < g.h; z++) {
      if (!S.canPlace(g, x, z, spec)) continue;
      const s = score(spec, x, z); if (s > bs) { bs = s; best = [x, z]; }
    }
    return best;
  };
  const count = slot => g.towers.filter(t => t.slot === slot).length;
  const kSlot = loadout.findIndex(s => s.role === 'Kaiju');
  S.apply(g, { p: 'Y', t: 'auto', on: true });
  S.apply(g, { t: 'start' });
  let i = 0;
  while (g.phase !== 'won' && g.phase !== 'lost' && g.tick < cap) {
    if (i++ % every === 0) {
      for (const t of g.towers) if (t.ab != null && t.ab <= 0) S.apply(g, { p: 'Y', t: 'ability', id: t.id });
      for (let guard = 0; guard < 6; guard++) {
        const opts = [];
        const saving = false;   // (saving up for the Kaiju starved the defense; it now buys it when it's the best option)
        for (let s = 0; s < loadout.length; s++) {
          const lim = loadout[s].role === 'Kaiju' ? 1 : (S.SLOT_LIMIT || 99);
          if (count(s) >= lim) continue;
          const cost = S.towerStats(loadout[s], 0).cost;
          // first copy of each pet is worth more than a second one
          opts.push({ kind: 'place', s, cost, w: cost * (1 + count(s) * 0.8) * (loadout[s].role === 'Kaiju' ? 0.5 : 1) });
        }
        for (const t of g.towers) if (t.level < S.MAX_LEVEL) {
          const cost = S.upgradeCost(S.towerStats(t.spec, 0).cost, t.level + 1);
          opts.push({ kind: 'up', t, cost, w: cost * 1.1 });
        }
        let pick = opts.sort((a, b) => a.w - b.w)[0];
        if (saving) pick = opts.find(o => o.kind === 'place' && o.s === kSlot) || pick;
        if (!pick || pick.cost > p.cash) break;
        if (pick.kind === 'place') { const at = bestSpot(pick.s); if (!at || !S.apply(g, { p: 'Y', t: 'place', slot: pick.s, cx: at[0], cz: at[1] })) break; }
        else if (!S.apply(g, { p: 'Y', t: 'upgrade', id: pick.t.id })) break;
      }
    }
    S.step(g); g.events.length = 0;
  }
  return { won: g.phase === 'won', wave: g.wave, lives: g.lives, max: g.maxWaves };
}
