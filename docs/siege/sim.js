// Pet Siege simulation. Pure and deterministic: same seed + same commands = same game on
// every device, so co-op only has to share player commands. No DOM, no Math.random.

export const TPS = 30;                       // simulation ticks per second
const DT = 1 / TPS;

// Only + - * / and sqrt in game logic: those give the same bits in every browser engine (Math.hypot, pow, sin
// etc. can differ in the last digit between Safari and Chrome, which would slowly split a co-op game in two).
const hyp = (x, z) => Math.sqrt(x * x + z * z);
const powi = (b, n) => { let r = 1; for (let i = 0; i < n; i++) r *= b; return r; };

export function makeRng(seed) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.get = () => s; f.set = v => { s = v >>> 0; };
  return f;
}

// ---------- maps ----------
// Grid cells; waypoints are cell coordinates the path runs through (centre of each cell).
// A map has one or more lanes; pests take turns between lanes. hp evens out difficulty
// between maps (from bot runs), so one map isn't a free win.
export const MAPS = {
  zigzag: {
    name: 'Zigzag Meadow', theme: 'meadow', blurb: 'Winding path, lots of corners', w: 20, h: 12, hp: 1,
    lanes: [[[-1, 2], [15, 2], [15, 6], [4, 6], [4, 9], [20, 9]]],
    water: [[5, 7], [6, 7], [7, 7], [5, 8], [6, 8], [7, 8], [12, 3], [13, 3], [12, 4], [13, 4]],
  },
  candy: {
    name: 'Sugar Spiral', theme: 'candy', blurb: 'Spirals in to the gingerbread house in the middle', w: 17, h: 15, hp: 1.15,
    lanes: [[[-1, 1], [15, 1], [15, 13], [1, 13], [1, 4], [12, 4], [12, 10], [4, 10], [4, 7], [9, 7]]],
  },
  frost: {
    name: 'Glacier Crossroads', theme: 'frost', blurb: 'The path crosses itself twice', w: 20, h: 12, hp: 1.3,
    lanes: [[[-1, 3], [6, 3], [6, 9], [13, 9], [13, 2], [17, 2], [17, 6], [2, 6], [2, 11], [20, 11]]],
    water: [[14, 4], [15, 4], [14, 5], [15, 5], [4, 8], [5, 8], [4, 9], [5, 9]],
  },
  magma: {
    name: 'Magma Ring', theme: 'volcano', blurb: 'Circles the crater, then charges the fortress. Only swimmers can stand on lava', w: 18, h: 14, hp: 0.855,
    lanes: [[[-1, 1], [16, 1], [16, 12], [1, 12], [1, 4], [8, 4], [8, 8], [13, 8]]],
    // Lava: a crater and the river running out of it. Only swimmers can stand in lava (like water).
    lava: [[11, 3], [12, 3], [13, 3], [11, 4], [12, 4], [13, 4], [11, 5], [12, 5], [13, 5],
           [12, 0], [12, 2], [12, 6], [12, 7], [12, 9], [12, 10], [12, 11], [12, 13]],
  },
  tides: {
    name: 'Twin Tides', theme: 'tides', blurb: 'Two lanes merge into one. Made for duos', w: 20, h: 13, hp: 0.65,
    lanes: [[[-1, 2], [7, 2], [7, 6], [12, 6], [12, 2], [16, 2], [16, 10], [20, 10]],
            [[-1, 10], [7, 10], [7, 6], [12, 6], [12, 2], [16, 2], [16, 10], [20, 10]]],
    water: [[9, 3], [10, 3], [9, 4], [10, 4], [9, 5], [10, 5], [13, 4], [14, 4], [15, 4], [13, 5], [14, 5], [15, 5]],
  },
  haunted: {
    name: 'Haunted Hollow', theme: 'haunted', blurb: 'Out of the crypt, round the bog, up to the manor. Only swimmers can stand in the bog', w: 20, h: 13, hp: 0.7,
    lanes: [[[-1, 2], [6, 2], [6, 10], [13, 10], [13, 3], [17, 3], [17, 11], [20, 11]]],
    // The bog in the middle of the loop, and a little pond by the crypt.
    water: [[8, 5], [9, 5], [10, 5], [11, 5], [8, 6], [9, 6], [10, 6], [11, 6], [8, 7], [9, 7], [10, 7], [11, 7],
            [2, 6], [3, 6], [2, 7], [3, 7]],
  },
  sky: {
    name: 'Sky Citadel', theme: 'sky', blurb: 'Two rainbow bridges meet, then spiral up round the cloud castle', w: 21, h: 13, hp: 0.9,
    // Mirror-image bridges from the left and right edges meet at the bottom, then share one spiral in to the castle.
    lanes: [[[-1, 6], [3, 6], [3, 11], [10, 11], [10, 9], [6, 9], [6, 3], [14, 3], [14, 7], [10, 7], [10, 5]],
            [[21, 6], [17, 6], [17, 11], [10, 11], [10, 9], [6, 9], [6, 3], [14, 3], [14, 7], [10, 7], [10, 5]]],
    water: [[7, 4], [8, 4], [7, 5], [8, 5], [12, 4], [13, 4], [12, 5], [13, 5]],
  },
  temple: {
    name: 'Lost Temple', theme: 'jungle', blurb: 'Over the jungle river three times on rope bridges, up to the old pyramid', w: 21, h: 13, hp: 0.95,
    lanes: [[[-1, 2], [14, 2], [14, 6], [4, 6], [4, 10], [17, 10], [17, 4]]],
    // The river winds top to bottom through the middle; where the path crosses it the tiles are bridges.
    water: [[10, 0], [11, 0], [10, 1], [11, 1], [11, 2], [12, 2], [10, 3], [11, 3], [10, 4], [11, 4], [9, 5], [10, 5], [8, 6], [9, 6], [8, 7], [9, 7], [7, 8], [8, 8], [8, 9], [9, 9], [8, 10], [9, 10], [9, 11], [10, 11], [10, 12], [11, 12]],
  },
  foundry: {
    name: 'Clockwork Foundry', theme: 'foundry', blurb: 'A long conveyor that switches back three times. Molten metal runs between the belts', w: 20, h: 13, hp: 1,
    lanes: [[[-1, 2], [17, 2], [17, 5], [2, 5], [2, 8], [17, 8], [17, 11], [1, 11]]],
    // Molten-metal channels between the first and last pairs of belts (swimmers only); the middle gap is open floor.
    lava: [[5, 3], [6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [12, 3], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4], [12, 4],
           [7, 9], [8, 9], [9, 9], [10, 9], [11, 9], [12, 9], [13, 9], [14, 9], [7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10], [13, 10], [14, 10]],
  },
  nebula: {
    name: 'Wormhole Nebula', theme: 'cosmos', blurb: 'Pests loop the left side, dive into a black hole and burst out of a white hole on the right', w: 19, h: 15, hp: 0.8,
    lanes: [[[-1, 2], [7, 2], [7, 12], [2, 12], [2, 6], [4, 6], [13, 8, 'warp'], [13, 2], [16, 2], [16, 12], [11, 12]]],
    // Stardust pools in the gap between the two halves (swimmers only).
    water: [[9, 4], [10, 4], [9, 5], [10, 5], [10, 10], [11, 10], [10, 11], [11, 11], [4, 9], [5, 9]],
  },
};

export const MODES = {
  easy:      { name: 'Easy', waves: 20, hp: 0.91, cash: 700, lives: 150 },
  normal:    { name: 'Normal', waves: 30, hp: 1.2, cash: 650, lives: 100 },
  hard:      { name: 'Hard', waves: 40, hp: 1.49, cash: 600, lives: 100 },
  nightmare: { name: 'Nightmare', waves: 50, hp: 2, cash: 600, lives: 75 },
};

export function buildPaths(map) {
  const paths = map.lanes.map(buildPath), cells = new Set();
  for (const p of paths) for (const c of p.cells) cells.add(c);
  return { paths, cells };
}
// A waypoint marked 'warp' ([x, z, 'warp']) is a wormhole: pests sink into the point before it and
// come out at it, without crossing the tiles in between. The jump counts as WARP_LEN tiles of walking.
export const WARP_LEN = 1;
export function buildPath(points) {
  const pts = points.map(([x, z, k]) => [x + 0.5, z + 0.5, k]);
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz, k] = pts[i + 1], warp = k === 'warp';
    const len = warp ? WARP_LEN : hyp(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, start: total, warp });
    total += len;
  }
  const cells = new Set();
  for (const s of segs) {
    if (s.warp) { cells.add(Math.floor(s.ax) + ',' + Math.floor(s.az)); cells.add(Math.floor(s.bx) + ',' + Math.floor(s.bz)); continue; }
    const steps = Math.ceil(s.len * 2);
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor(s.ax + (s.bx - s.ax) * k / steps), z = Math.floor(s.az + (s.bz - s.az) * k / steps);
      cells.add(x + ',' + z);
    }
  }
  return { segs, total, cells };
}

export function posAt(path, d) {
  d = Math.max(0, Math.min(path.total, d));
  for (let i = 0; i < path.segs.length; i++) {
    const s = path.segs[i];
    if (d <= s.start + s.len || i === path.segs.length - 1) {
      const f = s.len ? (d - s.start) / s.len : 0;
      if (s.warp) {   // in the wormhole: shrink into the entrance, then grow out of the exit (4th value = size)
        const o = f < 0.5 ? path.segs[i - 1] : path.segs[i + 1], h = o ? Math.atan2(o.bx - o.ax, o.bz - o.az) : 0;
        return f < 0.5 ? [s.ax, s.az, h, 1 - f * 2] : [s.bx, s.bz, h, f * 2 - 1];
      }
      return [s.ax + (s.bx - s.ax) * f, s.az + (s.bz - s.az) * f, Math.atan2(s.bx - s.ax, s.bz - s.az)];
    }
  }
  return [0, 0, 0];
}

// ---------- towers ----------
// range in cells, dmg per hit, rate = hits per second.
// kind: single | splash | stomp (everything in range) | pulse (freeze ring) | music (constant damage to everything in range) | aura (buffs only)
export const ROLES = {
  'Damage Dealer': { cost: 300, range: 3.3, dmg: 7, rate: 1.3, kind: 'single', icon: '🎯' },
  Tank:            { cost: 525, range: 1.615, dmg: 6.48, rate: 0.541875, kind: 'stomp', ground: true, icon: '🛡️' },
  Marksman:        { cost: 400, range: 8, dmg: 25, rate: 0.425, kind: 'single', detect: true, pierce: true, icon: '🔭' },
  // Artillery lobs a shell: it lands `lob` seconds later where the pest will be, and explodes (full damage near the middle).
  Artillery:       { cost: 400, range: 4.125, dmg: 10.8, rate: 0.324, kind: 'splash', splash: 1.6, lob: 0.6, ground: true, icon: '💣' },
  Controller:      { cost: 325, range: 3.4, dmg: 7, rate: 1, kind: 'single', slow: [0.3, 1.4], icon: '🌀' },
  Assassin:        { cost: 275, range: 2.4, dmg: 6.5, rate: 2.4, kind: 'single', icon: '🗡️' },
  Support:         { cost: 350, range: 6, dmg: 4, rate: 1, kind: 'single', aura: { dmg: 0.2, range: 0.1 }, icon: '💚' },
  Artist:          { cost: 450, range: 5, dmg: 1.575, rate: 1, kind: 'music', aura: { rate: 0.25 }, icon: '🎤' },
  // Candy lobs a syrup bottle every 6 s (1 s flight) that bursts into a huge splash of damage and leaves a purple residue
  // over the whole splash for `residue.dur` s: pests on it (not flyers) are slowed by `slow` and take `dps` x the hit's damage per second.
  Candy:           { cost: 425, range: 4.0, dmg: 21.6, rate: 1 / 6, kind: 'splash', splash: 2.0, lob: 1.0, residue: { dur: 3, slow: 0.2, dps: 0.1 }, icon: '🍬' },
  Festive:         { cost: 400, range: 1.575, dmg: 6.3, rate: 0.16875, kind: 'pulse', freeze: 0.675, icon: '❄️' },
  // Farms (fruit hybrids) never attack: each wave they harvest rate x 10 drops of `dmg` cash for their owner (see farm()).
  // Summoners (horror plushies) never attack: they send walkers out of the hut, back along the path. dmg = a walker's health,
  // rate = waves of walkers per second, SUMMON_N(level) walkers each time (see summon()).
  Summoner:        { cost: 1080, range: 1.2, dmg: 245.76, rate: 1 / 24, kind: 'summon', pierce: true, max: 5, icon: '🧸' },
  Farm:            { cost: 400, range: 1.5, dmg: 18, rate: 0.5, kind: 'farm', icon: '🌾' },
  // Olympians shoot hard single-target peas, and every `bolt.cd` s call a lightning strike from the sky on the biggest crowd
  // within `bolt.range`: `bolt.dmg` to every pest (flyers too) within `bolt.r` tiles. The strike lands `bolt.delay` s after the call.
  Olympian:        { cost: 1000, range: 3.7, dmg: 12.75, rate: 0.85, kind: 'single', bolt: { dmg: 25.5, cd: 10 / 0.85, range: 5.8, r: 1, delay: 0.35 }, icon: '⚡' },
  // Gem Fossils rake a cone in front of them with fast claw swipes (every pest in the cone that's in range, aimed at the target).
  // Every `crystal.cd` s a crystal of their gem bursts out of the ground under a pest within `crystal.reach` x range: `pop` damage
  // and a knockback (not bosses) to ground pests within `r`. The crystal then stays on the path like a walker that doesn't move:
  // pests that touch it trade health with it. When it breaks (or after `life` s) it shatters: `shard` to every pest within `sr`.
  Fossil:          { cost: 1400, range: 2.6, dmg: 15, rate: 1.2, kind: 'claw', cone: 50, crystal: { cd: 15, reach: 1.85, pop: 10, r: 0.8, knock: 0.7, hp: 80, shard: 40, sr: 1.4, life: 20 }, icon: '💎' },
  // Space Titans throw a huge, slow cosmic ball at one pest. It flies at `orb.speed` tiles/s and homes in on it (if the pest
  // dies first it turns to the pest nearest the ball). The pest absorbs it: the damage lands over `orb.hold` s in `orb.pulses`
  // pulses, ignoring armor, and the pest can't move meanwhile (bosses can). Every `hole.cd` s a black hole opens over its target:
  // for `hole.dur` s it sucks in every pest within `hole.r` (not bosses), up to `hole.cap`. Then (or as soon as it's full) it
  // bursts: `hole.boom` to every pest inside and within `hole.r`, and the ones it held drop back onto the path a little behind.
  Titan:           { cost: 1800, range: 4.4, dmg: 170, rate: 0.3, kind: 'orb', pierce: true, orb: { speed: 2.6, hold: 2.5, pulses: 5 }, hole: { cd: 14 / 0.75, dur: 4, r: 1.3, cap: 10, boom: 72, drop: [0.4, 1.3], daze: 0.6 }, icon: '🪐' },
  // Sloth (Deadly Sin) blows a big, slow soap bubble (`bubble.speed` tiles/s) that drifts after one pest and pops on it:
  // `dmg` to it, and it falls asleep for `sleep.dur` s (bosses never fall asleep or stop: they're only slowed `sleep.boss`, which doesn't stack). Meanwhile it takes
  // `sleep.dream` damage in its dreams, in `sleep.pulses` pulses, ignoring armor. The pop splashes pests within `bubble.pop`
  // tiles for `bubble.popK` of the hit and makes them drowsy (slowed `bubble.drowsy`). Passive: a sleepy aura slows every pest
  // within `aura.r` tiles by `aura.slow` (+`aura.up` per level; bosses half as much). Stacks with other slows.
  Sloth:           { cost: 800, range: 3.6, dmg: 18, rate: 0.5, kind: 'bubble', bubble: { speed: 2.2, pop: 0.8, popK: 0.4, drowsy: [0.35, 1.2] }, sleep: { dur: 2, boss: [0.15, 1.2], dream: 48, pulses: 4 }, drowse: { r: 2.2, slow: 0.25, up: 0.04, boss: 0.5 }, icon: '🦥' },
  // Envy (Deadly Sin) spits a thick poison cloud (like Emz's spray): a cone toward its target that rolls out at `spray.speed`
  // tiles/s to `spray.over` tiles past its range and hangs there for `spray.dur` s. Every pest inside takes `dmg` / `spray.pulses`
  // per pulse, ignoring armor. `cos` = cosine of half the cone's angle. Passive: an envious aura makes every pest within `envy.r`
  // tiles take `envy.k` more damage from everything (+`envy.up` per level). Auras don't stack: the strongest one counts.
  Envy:            { cost: 800, range: 3, dmg: 28.9, rate: 0.405, kind: 'spray', pierce: true, spray: { speed: 5, over: 0.4, dur: 2, pulses: 5, cone: 60, cos: 0.866 }, envy: { r: 2.3, k: 0.25, up: 0.04 }, icon: '🐍' },
  // Greed (Deadly Sin) blasts coins like Griff: `coins.rows` rows of them, one after another, fanned over a `coins.cone` degree
  // cone (`coins.per` coins in a row, every other row one fewer, in the gaps). Each coin flies straight at `coins.speed` tiles/s
  // to `coins.over` tiles past its range and stops at the first pest it touches. `dmg` is the whole blast, split evenly over its
  // coins, so the closer the pest the more of it lands. Passive: a golden aura: a pest that dies within `gold.r` tiles pays
  // `gold.k` more kill cash (+`gold.up` per level), whoever killed it. Auras don't stack: the strongest one counts.
  // `fin`: finishes that roll or land per hit, evened out for this many small hits (Aqua's chance, Toxic's strength).
  Greed:           { cost: 800, range: 3, dmg: 90, rate: 0.65, kind: 'coins', coins: { rows: 3, per: 5, gap: 4, cone: 44, speed: 7.5, over: 0.4 }, gold: { r: 2.6, k: 0.5, up: 0.075 }, fin: { aqua: 0.05, toxic: 2 }, icon: '💰' },
  // Living Toys throw one big yo-yo at a time in a straight line toward their target, out to range + `yoyo.over` and back like
  // a boomerang (`yoyo.time` s for the trip, less when they attack faster): `dmg` to every pest it touches on the way out and
  // again on the way back. Every `brick.cd` s they also toss a building brick somewhere on the path in range, up to
  // `brick.max` lying there (+1 at levels 2 and 4). Each ground pest that steps on one takes `brick.dmg`, ignoring armor, and
  // knocks a stud off (a boss takes three hits and three studs); with no studs left the brick falls apart.
  Toy:             { cost: 550, range: 3.1, dmg: 6, rate: 0.62, kind: 'yoyo', yoyo: { over: 0.4, time: 1, r: 0.42, boss: 0.75 }, brick: { cd: 7, dmg: 12, studs: 8, max: 3, r: 0.42, fly: 18, boss: 3 }, icon: '🪀' },
  // Alchemist Creations: Equivalent Exchange fires a homing orb of golden energy: `dmg` plus `gild.k` of the health its pest has
  // left (+`gild.up` per level), ignoring armor; a boss loses only `gild.boss` of that share. Mutagen: every `mut.cd` s it
  // injects up to `mut.n` pests (+1 per 2 levels), picking the ones in the thickest crowds. An injected pest explodes when it
  // dies, whoever kills it: `mut.k` of its max health (`mut.boss` of that for a boss) to everything within `mut.r` tiles.
  // Both shares of a pest's health are capped (`gild.cap` a hit, `mut.cap` a pest for each blast), or they'd outgrow every other
  // pet as pests get tougher. The caps grow with level, size and boosts like normal damage.
  Alchemist:       { cost: 1000, range: 3.4, dmg: 12, rate: 0.9, kind: 'exchange', pierce: true, gild: { k: 0.12, up: 0.02, boss: 0.02, max: 0.6, cap: 14, speed: 9 }, fin: { toxic: 0.6 }, mut: { cd: 10, n: 4, k: 0.2, up: 0.01, boss: 0.1, cap: 12, r: 1.1, speed: 6.5 }, icon: '⚗️' },
  // Prismatic Beasts. Light Refraction: a bolt of light that jumps from pest to pest, `refract.n` hits (+1 per level), each
  // to the nearest pest within `refract.reach` tiles it hasn't hit yet, or back to one it has when there's nobody new; `keep` of
  // its damage is left after every bounce. Prismatic Orb: every `disco.cd` s, a mirror ball floats to the path and then up it
  // toward the pests for `disco.life` s, firing a laser of `disco.dmg` at a random pest within `disco.r` tiles every
  // `disco.gap` ticks. Light ignores armor.
  Prism:           { cost: 1300, range: 4.2, dmg: 13, rate: 0.6, kind: 'refract', pierce: true, refract: { n: 4, reach: 2.6, keep: 0.88, speed: 11 }, disco: { cd: 14, dmg: 3.5, r: 2, gap: 4, life: 7, fly: 2.6, speed: 0.7 }, icon: '🔷' },
  // Patients turn into another tower on the map every `turn.every` s, picked completely at random from everyone's towers that
  // aren't Patients (the same one twice is fine), at their own level, finish and size. Their spec keeps `home: 'Patient'` while
  // `role` is what they are right now. They copy attacks and auras, never a Kaiju's or Jaeger's ability button. They pay Patient prices, so towers that
  // cost more than `turn.full` come out weaker: see copyPower. With no other tower around they fight with this little attack.
  Patient:         { cost: 750, range: 3, dmg: 9, rate: 1, kind: 'single', turn: { every: 30, first: 2, full: 500 }, icon: '🧪' },
  // Disaster Jaegers fire `missiles.n` homing missiles, one after another, each at a random pest in range (different ones while
  // there are enough). `dmg` is the whole salvo, split evenly. If its pest dies, a missile turns to the nearest one within
  // `missiles.seek` tiles. Every `sabre.cd` s a Chain Sabre slides out and sweeps an `sabre.arc` degree arc out to `sabre.reach`
  // tiles: `sabre.dmg` once to every pest the blade passes through, ignoring armor. Each Jaeger also has its own natural
  // disaster as an ability (see ABILITIES and stormStep).
  Jaeger:          { cost: 1900, range: 4.4, dmg: 69, rate: 0.5, kind: 'missiles', missiles: { n: 4, gap: 4, speed: 6.5, seek: 2.5 }, sabre: { dmg: 74, cd: 8, reach: 2.6, arc: 200, steps: 10, delay: 9 }, fin: { toxic: 0.6 }, icon: '🤖' },
  Kaiju:           { cost: 2000, range: 4.2, dmg: 157.5, rate: 0.173, kind: 'splash', splash: 1.6, pierce: true, beam: 1, icon: '🦖' },
};
export const ROLE_NAMES = Object.keys(ROLES);

export const FINISHES = {
  Frost:    { color: 0x9fe3ff, note: 'Hits slow pests a little (slowing pets slow harder)' },
  Rainbow:  { color: 0xff8ad8, note: '+2 cash for each pest it pops' },
  Aqua:     { color: 0x3fb8ff, note: 'Sometimes knocks pests back' },
  Cosmic:   { color: 0x9b7bff, note: 'Sees hidden pests, +0.5 range' },
  Shadow:   { color: 0x6a5a8a, note: 'Sees hidden pests' },
  Electric: { color: 0xffe14a, note: 'Hits chain to 1 more pest (half damage)' },
  Glitch:   { color: 0x3dff9a, note: '15% chance of a triple-damage crit' },
  Meteor:   { color: 0xff7a2a, note: 'Hits burst into fire: pests right around the target take 35% of the hit' },
  Toxic:    { color: 0x8cff3a, note: 'Hits poison: 30% of the hit every second for 3s (90% more in all)' },
};
// Sizes on boosting pets (Support, Artist) also make the boost itself stronger: the +X% they give is multiplied by this.
export const AURA_SIZE = { Huge: 1.25, Tiny: 1.25, Titanic: 1.5, Mini: 1.5 };
export const SIZES = {
  Huge:    { dmg: 1.25, cost: 1.2, note: '+25% damage' },
  Tiny:    { rate: 1.25, note: '+25% attack speed' },
  Titanic: { dmg: 1.5, cost: 1.4, note: '+50% damage, costs 40% more' },
  Mini:    { rate: 1.5, note: '+50% attack speed' },
};
// Each upgrade: damage x1.45, range +6%, rate x1.1. Level 2+ sees hidden pests.
export const MAX_LEVEL = 4;
export const maxLevel = spec => ROLES[spec.home || spec.role].max || MAX_LEVEL;   // Summoners get a 5th upgrade, for late game
export let FARM_UP = 0.25;   // farm cash per upgrade level (see towerStats)
export const setFarmUp = v => { FARM_UP = v; };   // for balance testing
export let SUMMON_UP = 1.65;   // walker health per upgrade level (other pets' damage: 1.45)
export const setSummonUp = v => { SUMMON_UP = v; };   // for balance testing
export const SLOT_LIMIT = 3;
// Cash: pests pay 90% of their listed cash, and clearing wave w pays 75 + 12w (was 100% and 90 + 15w: too much money).
export const TUNE = { kill: 0.9, bonus0: 75, bonusW: 12, lateFrom: 15, lateK: 0.01, lateMin: 0.75 };
// Late-game cash: from wave 15, kill cash, clear bonuses and farm harvests shrink 1% a wave, down to 75%
// (x0.95 at wave 20, x0.85 at 30, x0.75 from 40). Money came in too fast late on.
export const cashMul = w => Math.max(TUNE.lateMin, 1 - TUNE.lateK * Math.max(0, w - TUNE.lateFrom));
export function upgradeCost(base, level) { return Math.round(base * (0.55 + 0.35 * level) / 5) * 5; }

// spec = { pet, role, finish, size } — the loadout entry; level from the placed tower.
// How strong a Patient's copy of a tower is: full strength for towers up to `turn.full`, then less the more the tower costs.
export const copyPower = role => { const x = ROLES.Patient.turn.full / ROLES[role].cost; return x >= 1 ? 1 : Math.sqrt(x) * Math.sqrt(Math.sqrt(x)); };
export function towerStats(spec, level = 0) {
  const r = ROLES[spec.role]; let sz = SIZES[spec.size] || {};
  if (spec.home && spec.role !== spec.home) sz = { ...sz, dmg: (sz.dmg || 1) * copyPower(spec.role) };
  const up = r.kind === 'farm' ? 1 + FARM_UP * level : powi(r.kind === 'summon' ? SUMMON_UP : 1.45, level);   // walkers toughen faster, to keep up with late pests; farms grow +25% cash per level (x1.45 each snowballed)
  return {
    role: spec.role, kind: r.kind, ground: !!r.ground, pierce: !!r.pierce,
    cost: Math.round(ROLES[spec.home || spec.role].cost * (sz.cost || 1) / 5) * 5, turn: ROLES[spec.home || spec.role].turn || null,
    range: (r.range + (sz.range || 0) + (spec.finish === 'Cosmic' ? 0.5 : 0)) * (1 + 0.06 * level),
    dmg: r.dmg * (sz.dmg || 1) * up,
    rate: r.rate * (sz.rate || 1) * powi(1.1, level),
    splash: r.splash || 0, slow: r.slow || null, residue: r.residue || null, freeze: r.freeze || 0, aura: r.aura || null, auraK: AURA_SIZE[spec.size] || 1,
    // the lightning strike grows like the attack: damage with damage, how often with attack speed, reach with range
    bolt: r.bolt ? { dmg: r.bolt.dmg * (sz.dmg || 1) * up, cd: r.bolt.cd / ((sz.rate || 1) * powi(1.1, level)), r: r.bolt.r, delay: r.bolt.delay,
      range: (r.bolt.range + (spec.finish === 'Cosmic' ? 0.5 : 0)) * (1 + 0.06 * level) } : null,
    // the crystal grows like the claws: pop, health and shards with damage, how often with attack speed
    crystal: r.crystal ? { ...r.crystal, pop: r.crystal.pop * (sz.dmg || 1) * up, hp: r.crystal.hp * (sz.dmg || 1) * up, shard: r.crystal.shard * (sz.dmg || 1) * up,
      cd: r.crystal.cd / ((sz.rate || 1) * powi(1.1, level)) } : null,
    cone: r.cone || 0,
    orb: r.orb || null,
    // the black hole grows like the ball: its burst with damage, how often with attack speed
    hole: r.hole ? { ...r.hole, boom: r.hole.boom * (sz.dmg || 1) * up, cd: r.hole.cd / ((sz.rate || 1) * powi(1.1, level)) } : null,
    bubble: r.bubble || null,
    // the dream grows like the pop: damage with damage upgrades and size
    sleep: r.sleep ? { ...r.sleep, dream: r.sleep.dream * (sz.dmg || 1) * up } : null,
    // the sleepy aura: stronger and a little wider each level
    drowse: r.drowse ? { ...r.drowse, slow: r.drowse.slow + r.drowse.up * level, r: r.drowse.r * (1 + 0.06 * level) } : null,
    spray: r.spray || null,
    // the envious aura: stronger and a little wider each level
    envy: r.envy ? { ...r.envy, k: r.envy.k + r.envy.up * level, r: r.envy.r * (1 + 0.06 * level) } : null,
    missiles: r.missiles || null,
    yoyo: r.yoyo || null,
    // one more bounce per level; the orb grows like the bolt: lasers with damage, how often with attack speed
    refract: r.refract ? { ...r.refract, n: r.refract.n + level } : null,
    disco: r.disco ? { ...r.disco, dmg: r.disco.dmg * (sz.dmg || 1) * up, cd: r.disco.cd / ((sz.rate || 1) * powi(1.1, level)) } : null,
    // the share of health it takes grows with size and level; so does the mutagen's blast
    gild: r.gild ? { ...r.gild, k: Math.min(r.gild.max, (r.gild.k + r.gild.up * level) * (sz.dmg || 1)), cap: r.gild.cap * (sz.dmg || 1) * up } : null,
    mut: r.mut ? { ...r.mut, n: r.mut.n + Math.floor(level / 2), k: (r.mut.k + r.mut.up * level) * (sz.dmg || 1), cap: r.mut.cap * (sz.dmg || 1) * up, cd: r.mut.cd / ((sz.rate || 1) * powi(1.1, level)) } : null,
    // bricks grow like the yo-yo: damage with damage, how often with attack speed; two more can lie around by level 4
    brick: r.brick ? { ...r.brick, dmg: r.brick.dmg * (sz.dmg || 1) * up, cd: r.brick.cd / ((sz.rate || 1) * powi(1.1, level)), max: r.brick.max + Math.floor(level / 2) } : null,
    // the sabre grows like the missiles: damage with damage, how often with attack speed, reach with range
    sabre: r.sabre ? { ...r.sabre, dmg: r.sabre.dmg * (sz.dmg || 1) * up, cd: r.sabre.cd / ((sz.rate || 1) * powi(1.1, level)), reach: r.sabre.reach * (1 + 0.06 * level) } : null,
    coins: r.coins || null, fin: r.fin || null,
    // the golden aura: richer and a little wider each level
    gold: r.gold ? { ...r.gold, k: r.gold.k + r.gold.up * level, r: r.gold.r * (1 + 0.06 * level) } : null,
    detect: !!r.detect || level >= 2 || spec.finish === 'Shadow' || spec.finish === 'Cosmic',
  };
}

// ---------- pests ----------
export const PESTS = {
  grub:     { name: 'Grub', hp: 16, speed: 1.0, cash: 4, leak: 1 },
  skitter:  { name: 'Skitter', hp: 8, speed: 2.1, cash: 3, leak: 1 },
  beetle:   { name: 'Beetle', hp: 26, speed: 0.85, cash: 8, leak: 2, armor: 4, child: ['grub', 1] },
  ghost:    { name: 'Ghostmoth', hp: 16, speed: 1.35, cash: 7, leak: 2, hidden: true },
  glow:     { name: 'Glowworm', hp: 34, speed: 0.8, cash: 9, leak: 2, heal: 0.01, deathHeal: [0.15, 2] },   // heal: share of max hp every 0.5s to pests close by; deathHeal: [share, reach] burst when it dies
  mom:      { name: 'Swarm Mom', hp: 60, speed: 0.75, cash: 10, leak: 4, child: ['skitter', 4] },
  gremlin:  { name: 'Gremlin', hp: 22, speed: 1.45, cash: 7, leak: 2, flying: true },
  boss:     { name: 'Boss', hp: 450, speed: 0.45, cash: 120, leak: 60, armor: 3, boss: true },
};

// Spawn plan for a wave: list of { type, at (ticks from wave start) }. Deterministic per wave.
export function wavePlan(w, rnd) {
  const groups = [];
  const add = (type, n, gap) => groups.push({ type, n, gap });
  add('grub', 5 + Math.round(w * 1.3), 0.9);
  if (w >= 3) add('skitter', 2 + Math.round(w * 0.9), 0.45);
  if (w >= 5) add('beetle', 1 + Math.round((w - 4) * 0.55), 1.4);
  if (w >= 7) add('ghost', 1 + Math.round((w - 6) * 0.45), 1.2);
  if (w >= 9) add('glow', Math.round((w - 7) * 0.3), 2);
  if (w >= 12) add('mom', Math.round((w - 10) * 0.3), 2.5);
  if (w >= 14) add('gremlin', Math.round((w - 12) * 0.45), 1.1);
  const out = []; let t = 0;
  // Interleave groups a little so waves aren't single-file blocks.
  groups.forEach((g, gi) => {
    let gt = Math.round(gi * 1.6 * TPS);
    for (let i = 0; i < g.n; i++) { out.push({ type: g.type, at: gt }); gt += Math.round(g.gap * TPS * (0.85 + rnd() * 0.3)); }
    t = Math.max(t, gt);
  });
  if (w % 10 === 0) out.push({ type: 'boss', at: t + 2 * TPS });
  out.sort((a, b) => a.at - b.at);
  return out;
}
export function hpScale(w, mode) { const k = w - 1; return MODES[mode].hp * (1 + 0.11 * k + 0.0055 * k * k); }
// Normal pests get extra health after wave LATE.from, growing faster the later it gets (bosses don't: they were fine).
// Without it, waves 15+ got shredded while bosses still felt right.
export let LATE = { from: 10, k: 0.01, p: 1.5 };   // x1.32 at wave 20, x1.9 at 30, x2.6 at 40, x3.5 at 50
export const setLate = o => { LATE = { ...LATE, ...o }; };   // for balance testing
export const lateMul = w => 1 + LATE.k * Math.pow(Math.max(0, w - LATE.from), LATE.p);
// After wave 20 every pest (bosses too) gets +3% health a wave on top, up to +30% at wave 30, then it holds there.
// Waves 21-30 on Normal were a breeze: the bot could take ~1.5x tougher pests there solo and 2-2.6x in duos.
// With this its whole-game room on Normal is 1.1-1.3x solo, 1.4-1.6x duo (was ~1.8-2.2x duo).
export let LATE2 = { from: 20, k: 0.03, span: 10 };
export const setLate2 = o => { LATE2 = { ...LATE2, ...o }; };   // for balance testing
// Bosses after wave 20 (waves 30, 40, 50) get 1.5x health: they went down too easily.
export const BOSS_LATE = 1.25;
export const BOSS_W10 = 0.8;   // the wave 10 boss has 80% health (the first boss was too tough)
export const late2Mul = w => 1 + LATE2.k * Math.min(Math.max(0, w - LATE2.from), LATE2.span);

// ---------- game ----------
// Duo games: both players get full starting cash and every kill pays both, so the team has
// twice the money. Pests get extra health to match (tuned with bot runs, see siege-design.md).
export const DUO_HP = 2.1;   // was 2
// Solo games: pests have 0.75x base health (was 0.8; ~0.36x of a duo game at 2.1x). Bot runs showed a duo could take ~1.9x tougher pests than a solo player (two loadouts, two Kaiju, more boosts and
// coverage), and solo felt harder in play.
export const SOLO_HP = 0.75;

// players: [{ id, name, loadout: [spec x6] }]
// infinite: practice games (no fee, no rewards) keep every player's cash topped up at INF_CASH.
export const INF_CASH = 1e9;
export function newGame({ map = 'zigzag', mode = 'normal', seed = 1, players, bossPet = null, infinite = false }) {
  const m = MAPS[map], md = MODES[mode];
  return {
    map, mode, seed, tick: 0, rnd: makeRng(seed), ...buildPaths(m), lava: new Set((m.lava || []).map(([x, z]) => x + ',' + z)), water: new Set((m.water || []).map(([x, z]) => x + ',' + z)), spawned: 0, w: m.w, h: m.h, mapHp: m.hp || 1,
    lives: md.lives, maxWaves: md.waves, wave: 0, phase: 'ready', // ready | wave | between | won | lost
    waveTick: 0, spawns: [], betweenT: 0, autoSkip: false,
    players: players.map(p => ({ ...p, cash: infinite ? INF_CASH : md.cash, kills: 0, dmg: 0 })), infinite,
    towers: [], soldTowers: [], enemies: [], minions: [], nextId: 1, events: [], bossPet, buffs: [], pending: [], hpMul: players.length > 1 ? DUO_HP : SOLO_HP,
  };
}

// Water and lava cells only take swimmers (spec.swim).
const cellFree = (g, cx, cz, spec) => cx >= 0 && cz >= 0 && cx < g.w && cz < g.h && !g.cells.has(cx + ',' + cz) &&
  (!(g.water.has(cx + ',' + cz) || g.lava.has(cx + ',' + cz)) || !!spec?.swim) && !g.towers.some(t => t.cx === cx && t.cz === cz);
export const canPlace = cellFree;

// Commands come in from the local UI (and, in co-op, from the other player).
export function apply(g, c) {
  const p = g.players.find(x => x.id === c.p);
  if (c.t === 'start' && g.phase === 'ready') { startWave(g); return true; }
  if (c.t === 'skip' && g.phase === 'between') { startWave(g); return true; }
  if (c.t === 'skip' && canSkipEarly(g)) { skipEarly(g); return true; }
  if (c.t === 'auto') { g.autoSkip = !!c.on; return true; }
  if (!p) return false;
  if (c.t === 'place') {
    let spec = p.loadout[c.slot]; if (!spec) return false;
    if (spec.role === 'Patient') spec = { ...spec, home: 'Patient' };
    const st = towerStats(spec, 0);
    if (p.cash < st.cost || !cellFree(g, c.cx, c.cz, spec)) return false;
    // Kaiju: only 1 of each Kaiju pet per player (several different Kaiju are fine)
    if (ROLES[spec.role].limit && g.towers.filter(t => t.p === p.id && t.spec.role === spec.role && t.spec.pet === spec.pet).length >= ROLES[spec.role].limit) return false;
    if (g.towers.filter(t => t.p === p.id && t.slot === c.slot).length >= SLOT_LIMIT) return false;   // at most 3 of each loadout pet
    p.cash -= st.cost;
    const ab = abilityOf(spec);
    g.towers.push({ id: g.nextId++, p: p.id, slot: c.slot, spec, cx: c.cx, cz: c.cz, x: c.cx + 0.5, z: c.cz + 0.5, level: 0, spent: st.cost, cd: 0, mode: 'first', face: 0,
      ...(ab ? { ab: Math.round(ABILITIES[ab].cd * TPS * 0.5), rageT: 0, placedWave: g.wave } : {}) });
    g.events.push({ e: 'place', id: g.nextId - 1 });
    return true;
  }
  const t = g.towers.find(x => x.id === c.id && x.p === p.id); if (!t) return false;
  if (c.t === 'upgrade') {
    if (t.level >= maxLevel(t.spec)) return false;
    const cost = upgradeCost(towerStats(t.spec, 0).cost, t.level + 1);
    if (p.cash < cost) return false;
    p.cash -= cost; t.spent += cost; t.level++;
    g.events.push({ e: 'upgrade', id: t.id });
    return true;
  }
  if (c.t === 'sell') {
    p.cash += Math.floor(t.spent * 0.6);
    g.towers = g.towers.filter(x => x !== t);
    if (t.dmg) g.soldTowers.push({ p: t.p, spec: { pet: t.spec.pet }, dmg: t.dmg });   // keeps its damage for the end-of-game stats
    g.events.push({ e: 'sell', id: t.id });
    return true;
  }
  if (c.t === 'target') { t.mode = c.mode; return true; }
  if (c.t === 'ability') return castAbility(g, t);
  return false;
}

function startWave(g, keep = []) {
  g.wave++; g.phase = 'wave'; g.waveTick = 0;
  g.spawns = [...keep, ...wavePlan(g.wave, g.rnd).map(x => ({ ...x, w: g.wave }))].sort((a, b) => a.at - b.at);
  g.events.push({ e: 'wave', wave: g.wave });
}
// Early skip: SKIP_AFTER seconds of game time into a wave (so 15 s at 2x), you can start the next one on top of it.
// The skipped wave's clear bonus is paid right away, and pests it hasn't sent yet still come (with their own wave's health).
export const SKIP_AFTER = 30;
export const canSkipEarly = g => g.phase === 'wave' && g.waveTick >= SKIP_AFTER * TPS && g.wave < g.maxWaves;
export const skipEarlyIn = g => Math.max(0, SKIP_AFTER - g.waveTick / TPS);
function skipEarly(g) {
  const bonus = Math.round((TUNE.bonus0 + TUNE.bonusW * g.wave) * cashMul(g.wave));
  for (const p of g.players) p.cash += bonus;
  g.events.push({ e: 'skipped', wave: g.wave, bonus });
  startWave(g, g.spawns.map(x => ({ ...x, at: x.at - g.waveTick })));
}

function spawn(g, type, d = 0, lane = null, w = g.wave) {
  const P = PESTS[type], s = hpScale(w, g.mode) * (P.boss ? (1 + w / 20) * (w > 20 ? BOSS_LATE : w === 10 ? BOSS_W10 : 1) : lateMul(w));
  const hp = Math.round(P.hp * s * late2Mul(w) * (g.hpMul || 1) * (g.mapHp || 1));
  const e = { id: g.nextId++, type, w, hp, max: hp, d, pd: d, speed: P.speed, armor: (P.armor || 0) + (P.armor ? Math.floor(w / 12) : 0),
    lane: lane ?? (g.spawned++ % g.paths.length), hidden: !!P.hidden, flying: !!P.flying, slowT: 0, slowF: 0, frozeT: 0, poisonT: 0, poison: 0 };
  g.enemies.push(e);
  return e;
}

function auraFor(g, t) {
  const b = { dmg: 1, rate: 1, range: 1 };
  for (const o of g.towers) {
    if (o === t) continue;
    const st = towerStats(o.spec, o.level);
    if (!st.aura || hyp(o.x - t.x, o.z - t.z) > st.range) continue;
    const lv = (1 + 0.25 * o.level) * st.auraK;   // grows with level, and with size (AURA_SIZE)
    if (st.aura.dmg) b.dmg = Math.max(b.dmg, 1 + st.aura.dmg * lv);
    if (st.aura.rate) b.rate = Math.max(b.rate, 1 + st.aura.rate * lv);
    if (st.aura.range) b.range = Math.max(b.range, 1 + st.aura.range * lv);
  }
  return b;
}

function hurt(g, t, e, dmg, pierce) {
  if (e.hp <= 0) return;
  const d = (pierce ? dmg : Math.max(dmg * 0.25, dmg - e.armor)) * (e.vulnT > 0 ? 1.5 : 1) * (1 + (e.envy || 0));
  const real = Math.min(d, e.hp);   // damage that actually landed (no overkill), for the stats
  e.hp -= d;
  t.dmg = (t.dmg || 0) + real;
  const p = g.players.find(x => x.id === t.p); if (p) p.dmg += real;
  if (e.hp <= 0) kill(g, e, t);
}

// The strongest golden aura (Greed) a pest is standing in, if any: { t: the Greed, k: how much more cash it pays }
function goldAt(g, e) {
  let best = null, pos = null;
  for (const t of g.towers) {
    if (t.spec.role !== 'Greed') continue;
    const A = towerStats(t.spec, t.level).gold; pos ||= epos(g, e);
    if (hyp(pos[0] - t.x, pos[1] - t.z) <= A.r && (!best || A.k > best.k)) best = { t, k: A.k };
  }
  return best;
}
function kill(g, e, t) {
  const P = PESTS[e.type];
  // Kill cash is shared by every player, so co-op never fights over last hits.
  const base = Math.round(P.cash * TUNE.kill * cashMul(g.wave)), rich = goldAt(g, e), extra = rich ? Math.max(1, Math.round(base * rich.k)) : 0;
  for (const p of g.players) p.cash += base + extra;
  if (t) { const p = g.players.find(x => x.id === t.p); if (p) { p.kills++; if (t.spec.finish === 'Rainbow') p.cash += 2; } }
  g.events.push({ e: 'pop', id: e.id, type: e.type });
  if (extra) { rich.t.made = (rich.t.made || 0) + extra; const [x, z] = epos(g, e); g.events.push({ e: 'gold', id: rich.t.id, x, z, n: extra, type: e.type }); }
  if (e.mut) {   // full of mutagen: it bursts a moment later, so a crowd goes off one after another
    const [x, z] = epos(g, e), M = e.mut; e.mut = null;
    (g.booms ||= []).push({ at: g.tick + 5, t: M.t, p: M.p, x, z, dmg: Math.min(M.cap, e.max * M.k * (P.boss ? ROLES.Alchemist.mut.boss : 1)) });
    g.events.push({ e: 'mutPrime', id: M.t, x, z });
  }
  if (P.deathHeal) {   // a Glowworm bursts when it dies, healing the pests around it
    const [amt, reach] = P.deathHeal, [x, z] = epos(g, e);
    for (const o of g.enemies) if (o.hp > 0 && o !== e && !(o.dryT > 0) && (o.lane || 0) === (e.lane || 0) && Math.abs(o.d - e.d) < reach) o.hp = Math.min(o.max, o.hp + o.max * amt);
    g.events.push({ e: 'burst', x, z, r: reach, color: 0x7dff6a });
  }
  if (P.child) for (let i = 0; i < P.child[1]; i++) {
    const c = spawn(g, P.child[0], Math.max(0, e.d - 0.25 * i), e.lane, e.w ?? g.wave); c.pd = c.d;
  }
}

// Kaiju breath: the attack's damage lands in BEAM_PULSES pulses over the beam's life. Each pulse hits the target (full),
// pests in the splash around where the beam lands (70%) and pests the beam passes through on the way (50%).
// The beam follows its target; if the target dies (or leaves range) it swings to the next pest the Kaiju would pick.
// With nothing left in range it keeps burning the last spot.
export const BEAM_PULSES = 10, BEAM_W = 0.45, ABILITY_D = 0.5;
function beamTick(g, t, st, range) {
  const b = t.beam; b.left--;
  const inR = o => { const [x, z] = epos(g, o); return hyp(x - t.x, z - t.z) <= range; };
  let tg = g.enemies.find(o => o.id === b.to && o.hp > 0);
  if (!tg || !inR(tg)) {
    const c = g.enemies.filter(o => o.hp > 0 && (!o.hidden || b.det) && inR(o)).sort(pickFn(g, t))[0];
    if (c) { tg = c; b.to = c.id; }
  }
  if (tg) { [b.x, b.z] = epos(g, tg); t.face = Math.atan2(b.x - t.x, b.z - t.z); }
  const every = Math.max(1, Math.round((ROLES[t.spec.role].beam * TPS) / BEAM_PULSES));
  if (b.left % every === 0) {
    const L = Math.max(0.01, hyp(b.x - t.x, b.z - t.z)), ux = (b.x - t.x) / L, uz = (b.z - t.z) / L;
    for (const o of g.enemies) {
      if (o.hp <= 0 || (o.hidden && !b.det)) continue;
      const [ox, oz] = epos(g, o);
      let k = 0;
      if (hyp(ox - b.x, oz - b.z) <= st.splash) k = o.id === b.to ? 1 : 0.7;
      else { const s = (ox - t.x) * ux + (oz - t.z) * uz; if (s > 0 && s < L && Math.abs((ox - t.x) * uz - (oz - t.z) * ux) < BEAM_W) k = 0.5; }
      if (k) onHit(g, t, st, o, b.dmg * k);
    }
  }
  if (b.left <= 0) t.beam = null;
}

// how a tower picks its target from the pests in range (its First / Last / Strong setting)
const pickFn = (g, t) => ({
  first: (a2, b2) => left(g, a2) - left(g, b2), last: (a2, b2) => left(g, b2) - left(g, a2), strong: (a2, b2) => b2.hp - a2.hp || left(g, a2) - left(g, b2),
}[t.mode] || ((a2, b2) => left(g, a2) - left(g, b2)));

// Poison doesn't stack: the strongest one counts (and its pet gets the credit), and every new poison resets the 3 s.
function poisonE(e, dps, t) {
  if (e.poisonT <= 0 || dps > e.poison) { e.poison = dps; e.poisonBy = t.id; }
  e.poisonT = 3;
}
function onHit(g, t, st, e, dmg, walker = false) {
  const f = t.spec.finish;
  let hit = dmg;
  if (f === 'Glitch' && !walker && g.rnd() < 0.15) { hit *= 3; g.events.push({ e: 'crit', id: e.id }); }
  hurt(g, t, e, hit, st.pierce);
  // Frost: a little slow on every hit; on pets that already slow (Controller, Candy) it makes their slow stronger and longer.
  const sl = st.slow ? (f === 'Frost' ? [st.slow[0] + 0.1, st.slow[1] + 0.4] : st.slow) : f === 'Frost' ? [0.25, 0.8] : null;
  if (sl) { e.slowF = Math.max(e.slowF, sl[0]); e.slowT = Math.max(e.slowT, sl[1]); }
  if (f === 'Toxic') poisonE(e, dmg * 0.3 * (st.fin?.toxic || 1), t);
  if (f === 'Aqua' && g.rnd() < (walker ? W_FIN.aqua[0] : st.fin?.aqua ?? 0.2) && !PESTS[e.type].boss) e.d = Math.max(0, e.d - (walker ? W_FIN.aqua[1] : 0.45));
  if (f === 'Meteor') {
    const [x, z] = epos(g, e);
    for (const o of g.enemies) if (o !== e && o.hp > 0 && hyp(...sub(epos(g, o), x, z)) < 0.7) hurt(g, t, o, dmg * 0.35, false);
    g.events.push({ e: 'burst', x, z, color: FINISHES.Meteor.color });
  }
  if (f === 'Electric') {
    const [x, z] = epos(g, e);
    const near = g.enemies.filter(o => o !== e && o.hp > 0 && (!o.hidden || st.detect)).map(o => [o, hyp(...sub(epos(g, o), x, z))]).filter(a => a[1] < 1.6).sort((a, b) => a[1] - b[1]).slice(0, 1);
    for (const [o] of near) { hurt(g, t, o, dmg * (walker ? W_FIN.zap : 0.5), false); g.events.push({ e: 'zap', from: e.id, to: o.id }); }
  }
}
// Artists play nonstop: every pest in range takes damage every tick (70% of it), and once per beat
// (1 s, faster with speed boosts) the rest lands as a hit so finishes (Frost, Toxic, Glitch...) still work.
function music(g, t, st, a, range) {
  const per = st.dmg * a.dmg * st.rate * a.rate;   // damage per second to each pest in range
  t.cd -= DT * a.rate;
  const beat = t.cd <= 0; if (beat) t.cd = 1 / st.rate;
  const inRange = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || (e.hidden && !st.detect && !a.detect)) continue;
    const [x, z] = epos(g, e);
    if (hyp(x - t.x, z - t.z) <= range) inRange.push(e);
  }
  if (!inRange.length) return;
  for (const e of inRange) {
    hurt(g, t, e, Math.max(per * 0.25, per - e.armor) * 0.7 * DT, true);
    if (beat && e.hp > 0) onHit(g, t, st, e, per * 0.3);
  }
  if (beat) {
    let lead = inRange[0]; for (const e of inRange) if (left(g, e) < left(g, lead)) lead = e;
    const [lx, lz] = epos(g, lead); t.face = Math.atan2(lx - t.x, lz - t.z);
    g.events.push({ e: 'music', id: t.id, r: range });
  }
}
// Farms make a set harvest each wave: rate x 10 drops (5 at base), one every 1/rate seconds once the wave starts, each worth
// `dmg` cash. Upgrades and size (Huge/Titanic more cash, Tiny/Mini more drops) and Support (+damage) / Artist (+speed)
// boosts all count. Long waves don't pay more, so farms can't snowball.
// Finishes on farms: Rainbow +20% cash; Glitch: 15% of drops pay double; Cosmic: 1 more drop a wave. The rest add 10% cash,
// and each drop also pings the nearest pest in the farm's range (the drop's cash as damage) with the finish's effect:
// Frost slows, Aqua may knock back, Electric chains, Meteor bursts into fire, Toxic poisons, Shadow makes it take +50% damage.
export const FARM_FIN = { rainbow: 1.2, glitch: [0.15, 2], other: 1.1, shadowVuln: 2 };
export const FARM_PING = new Set(['Frost', 'Aqua', 'Electric', 'Meteor', 'Toxic', 'Shadow']);
export const FARM_NOTE = {
  Rainbow: '+20% cash', Glitch: '15% of drops pay double', Cosmic: '1 more drop every wave',
  Frost: '+10% cash; each drop chills the nearest pest', Aqua: '+10% cash; each drop may knock the nearest pest back',
  Electric: '+10% cash; each drop zaps the nearest pest (chains)', Meteor: '+10% cash; each drop sets fire around the nearest pest',
  Toxic: '+10% cash; each drop poisons the nearest pest', Shadow: '+10% cash; each drop makes the nearest pest take +50% damage for 2s',
};
export const FARM_FINISH = f => f === 'Rainbow' ? FARM_FIN.rainbow : f && f !== 'Glitch' && f !== 'Cosmic' ? FARM_FIN.other : 1;
// A Farm's size boosts its cash per drop by the same share it boosts other pets (damage x attack speed: Huge +25%,
// Tiny +25%, Titanic +50%, Mini +50%); the number of drops is the same for every size.
export const farmCash = (spec, level, a = { dmg: 1 }) => Math.round(towerStats(spec, level).dmg * (SIZES[spec.size]?.rate || 1) * a.dmg * FARM_FINISH(spec.finish));
export const farmDrops = (spec, level, a = { rate: 1 }) => Math.round(towerStats({ ...spec, size: undefined }, level).rate * a.rate * 10) + (spec.finish === 'Cosmic' ? 1 : 0);
// Summoners: walkers come out of the hut (the end of the path) and walk back toward the pests. When a walker touches a pest
// they trade health: the pest takes the walker's health as damage (finishes apply), the walker loses the pest's health.
// Whoever has health left keeps going. Walkers can't touch flyers. More walkers per wave at levels 2 and 4.
export const SUMMON_N = level => 1 + Math.floor(level / 2);
export const MINION_SPEED = 1.3, MINION_REACH = 0.3, WALKER_GAP = 0.6;
// Finishes on walkers (most finishes act after the health trade, so some get walker-only versions):
// ghost = Shadow/Cosmic walkers lose only this share of the health they deal; cosmicHp = Cosmic walker health bonus;
// glitch = a crit costs this share; frost = [freeze s, share]; aqua = [knockback chance, distance, share]; zap = Electric chain share.
export const W_FIN = { ghost: 0.85, cosmicHp: 1.1, glitch: 1 / 3, frost: [0.8, 0.8], aqua: [0.5, 0.9, 0.8], zap: 0.3 };
export const W_NOTE = {
  Frost: 'Bumped pests freeze for a moment; walkers lose 20% less health',
  Aqua: 'Bumps often knock pests far back; walkers lose 20% less health',
  Cosmic: 'Ghost walkers: +10% health and lose 15% less health in bumps',
  Shadow: 'Ghost walkers: lose 15% less health in bumps',
  Electric: 'Bumps zap 1 more pest (30% damage)',
  Glitch: '15% of bumps crit: up to triple damage for the same walker health',
};
export const W_SIZE = { Huge: '+25% walker health', Tiny: 'Walkers come 35% more often', Titanic: '+50% walker health, costs more', Mini: 'Cheap, and walkers come much more often' };
export const walkerHp = (spec, level) => towerStats(spec, level).dmg * (spec.finish === 'Cosmic' ? W_FIN.cosmicHp : 1);
const walkerCost = (g, f) => f === 'Shadow' || f === 'Cosmic' ? W_FIN.ghost : f === 'Frost' ? W_FIN.frost[1] : f === 'Aqua' ? W_FIN.aqua[2] : f === 'Glitch' && g.rnd() < 0.15 ? W_FIN.glitch : 1;
function summon(g, t, st, a) {
  if (g.phase !== 'wave') return;
  if (t.cd > 0) t.cd -= DT * a.rate;
  if (t.cd > 0) return;
  // send them down the lane with the most ground pest health; wait if there's nothing to walk into
  const by = g.paths.map(() => 0);
  for (const e of g.enemies) if (e.hp > 0 && !e.flying) by[e.lane || 0] += e.hp;
  let lane = -1; by.forEach((v, i) => { if (v > 0 && (lane < 0 || v > by[lane])) lane = i; });
  if (lane < 0) return;
  t.cd = 1 / st.rate;
  const n = SUMMON_N(t.level), hp = walkerHp(t.spec, t.level) * a.dmg, end = g.paths[lane].total;
  // walkers in one group come out one behind the other, spaced by how big they're drawn (bigger with more health)
  const gap = WALKER_GAP * Math.min(2, Math.max(1, Math.sqrt(hp / ROLES.Summoner.dmg)));
  for (let i = 0; i < n; i++) g.minions.push({ id: g.nextId++, t: t.id, p: t.p, lane, d: end + gap * i, pd: end + gap * i, hp, max: hp });
  g.events.push({ e: 'summon', id: t.id });
}
function moveMinions(g) {
  for (const m of g.minions) {
    m.pd = m.d;
    if (m.gem) { if (g.tick >= m.until) m.hp = 0; }   // Fossil crystals stand still, and crack after their life runs out
    else { m.d -= MINION_SPEED * DT; if (m.d > g.paths[m.lane].total) continue; }   // still coming out of the hut
    for (const e of g.enemies) {
      if (m.hp <= 0) break;
      if (e.hp <= 0 || e.flying || (e.lane || 0) !== m.lane || Math.abs(e.d - m.d) > MINION_REACH) continue;
      const t = g.towers.find(o => o.id === m.t), f = t?.spec.finish, c = t ? walkerCost(g, f) : 1;
      const x = Math.min(m.hp / c, e.hp), [ex, ez] = epos(g, e);
      if (t) {
        if (c < 1 && f === 'Glitch') g.events.push({ e: 'crit', id: e.id });
        onHit(g, t, asRole(t, m.gem ? 'Fossil' : 'Summoner'), e, x, true);
        if (f === 'Frost' && e.hp > 0 && !PESTS[e.type].boss) e.frozeT = Math.max(e.frozeT, W_FIN.frost[0]);
      } else hurt(g, { p: m.p, spec: {} }, e, x, true);
      m.hp -= x * c;
      g.events.push({ e: 'bump', x: ex, z: ez });
    }
  }
  for (const m of g.minions) if (m.gem && m.hp <= 0) shatter(g, m);
  g.minions = g.minions.filter(m => m.hp > 0 && m.d > 0);
}
// Gem Fossil crystal: on its own timer (starts half charged), waits for a ground pest within reach, picks one the tower's
// way (First / Last / Strong) and bursts out of the ground under it.
function crystalTick(g, t, st, a) {
  const C = st.crystal;
  if (t.ccd === undefined) t.ccd = C.cd * 0.5;
  if (t.ccd > 0) { t.ccd -= DT * a.rate; return; }
  const reach = st.range * a.range * C.reach, det = st.detect || a.detect, cand = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.flying || (e.hidden && !det)) continue;
    const [x, z] = epos(g, e); if (hyp(x - t.x, z - t.z) <= reach) cand.push(e);
  }
  if (!cand.length) return;
  const e = cand.sort(pickFn(g, t))[0], [x, z] = epos(g, e), k = a.dmg;
  for (const o of pestsNear(g, x, z, C.r, false)) {
    hurt(g, t, o, C.pop * k, true);
    if (o.hp > 0 && !isBoss(o)) { o.d = Math.max(0, o.d - C.knock); o.pd = o.d; }
  }
  const hp = C.hp * k;
  g.minions.push({ id: g.nextId++, t: t.id, p: t.p, lane: e.lane || 0, d: e.d + 0.05, pd: e.d + 0.05, hp, max: hp, gem: 1,
    until: g.tick + Math.round(C.life * TPS), shard: C.shard * k, sr: C.sr });
  g.events.push({ e: 'crystal', id: t.id, x, z, r: C.r });
  t.ccd = C.cd;
}
function shatter(g, m) {
  const [x, z] = posAt(g.paths[m.lane], m.d), t = g.towers.find(o => o.id === m.t) || { p: m.p, spec: {} };
  blast(g, t, x, z, m.sr, m.shard, true);
  g.events.push({ e: 'shatter', id: m.t, x, z, r: m.sr });
}

// ---------- Space Titans ----------
// Stats for something a tower sent out as `role`: a Patient may have turned into something else since.
const asRole = (t, role) => towerStats(role && t.spec.role !== role ? { ...t.spec, role } : t.spec, t.level);
const towerOr = (g, id, p) => g.towers.find(o => o.id === id) || { p, spec: {} };
// The ball creeps toward its pest's current spot. If the pest is gone (or swallowed by a black hole) it turns to the pest
// nearest it within 3 tiles; with none it fizzles out. On contact the pest absorbs it (see drainTick).
export const ORB_HIT = 0.3, ORB_SEEK = 3;
function moveOrbs(g) {
  for (const o of g.orbs) {
    o.px = o.x; o.pz = o.z;
    const R = ROLES.Titan.orb;
    let e = g.enemies.find(x => x.id === o.to && x.hp > 0 && !x.hole);
    if (!e) {
      let best = null, bd = ORB_SEEK;
      for (const x of g.enemies) {
        if (x.hp <= 0 || x.hole || (x.hidden && !o.det)) continue;
        const [ex, ez] = epos(g, x), d = hyp(ex - o.x, ez - o.z); if (d < bd) { bd = d; best = x; }
      }
      if (!best) { o.gone = 1; g.events.push({ e: 'orbFizz', orb: o.id, x: o.x, z: o.z }); continue; }
      e = best; o.to = e.id;
    }
    const [ex, ez] = epos(g, e), dx = ex - o.x, dz = ez - o.z, d = hyp(dx, dz), step = R.speed * DT;
    if (d <= step + ORB_HIT) {
      o.gone = 1;
      const every = Math.round(R.hold * TPS / R.pulses);
      (g.drains ||= []).push({ t: o.t, p: o.p, e: e.id, n: R.pulses, next: g.tick + every, every, dmg: o.dmg / R.pulses });
      if (!isBoss(e)) e.frozeT = Math.max(e.frozeT, R.hold);
      e.cosT = Math.max(e.cosT || 0, R.hold);
      g.events.push({ e: 'absorb', id: o.t, orb: o.id, to: e.id, dur: R.hold, boss: isBoss(e) });
    } else { o.x += dx / d * step; o.z += dz / d * step; }
  }
  g.orbs = g.orbs.filter(o => !o.gone);
}
function drainTick(g) {
  for (const d of g.drains) {
    if (g.tick < d.next) continue;
    const e = g.enemies.find(x => x.id === d.e && x.hp > 0); if (!e) { d.n = 0; continue; }
    const t = towerOr(g, d.t, d.p), st = t.id ? asRole(t, 'Titan') : { pierce: true };
    onHit(g, t, st, e, d.dmg); d.n--; d.next += d.every;
    g.events.push({ e: 'drain', to: e.id, last: d.n === 0 });
  }
  g.drains = g.drains.filter(d => d.n > 0);
}
// Black hole: on its own timer (starts half charged), opens over the pest the Titan would pick (any pest, bosses too).
function holeTick(g, t, st, a) {
  const H = st.hole;
  if (t.hcd === undefined) t.hcd = H.cd * 0.5;
  if (t.hcd > 0) { t.hcd -= DT * a.rate; return; }
  const range = st.range * a.range, det = st.detect || a.detect, cand = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.hole || (e.hidden && !det)) continue;
    const [x, z] = epos(g, e); if (hyp(x - t.x, z - t.z) > range) continue;
    if ((g.holes || []).some(h => hyp(x - h.x, z - h.z) <= h.r + 0.3)) continue;   // another black hole already has this spot
    cand.push(e);
  }
  if (!cand.length) return;
  const e = cand.sort(pickFn(g, t))[0], [x, z] = epos(g, e);
  (g.holes ||= []).push({ id: g.nextId++, t: t.id, p: t.p, x, z, r: H.r, cap: H.cap, n: 0, until: g.tick + Math.round(H.dur * TPS), boom: H.boom * a.dmg, det: !!det });
  g.events.push({ e: 'hole', id: t.id, x, z, r: H.r, dur: H.dur });
  t.hcd = H.cd;
}
function holeStep(g) {
  const H = ROLES.Titan.hole;
  for (const h of g.holes) {
    if (h.n < h.cap) for (const e of g.enemies) {
      if (e.hp <= 0 || e.hole || isBoss(e) || (e.hidden && !h.det)) continue;
      const [ex, ez] = epos(g, e); if (hyp(ex - h.x, ez - h.z) > h.r) continue;
      e.hole = h.id; h.n++;
      g.events.push({ e: 'suck', h: h.id, to: e.id });
      if (h.n >= h.cap) { h.until = Math.min(h.until, g.tick + Math.round(0.5 * TPS)); break; }   // full: a beat to swallow the last one, then burst
    }
    if (g.tick < h.until) continue;
    h.gone = 1;
    const t = towerOr(g, h.t, h.p), st = t.id ? asRole(t, 'Titan') : { pierce: true }, ids = [];
    for (const e of g.enemies) {
      if (e.hp <= 0) continue;
      const held = e.hole === h.id;
      if (!held) { const [ex, ez] = epos(g, e); if (hyp(ex - h.x, ez - h.z) > h.r || (e.hidden && !h.det)) continue; }
      if (held) {   // dropped back onto the path a little behind where it was caught, dazed for a moment
        e.hole = 0; ids.push(e.id);
        e.d = Math.max(0, e.d - (H.drop[0] + g.rnd() * (H.drop[1] - H.drop[0]))); e.pd = e.d;
        e.frozeT = Math.max(e.frozeT, H.daze);
      }
      onHit(g, t, st, e, h.boom);
    }
    g.events.push({ e: 'holeBoom', h: h.id, id: h.t, x: h.x, z: h.z, r: h.r, ids });
  }
  g.holes = g.holes.filter(h => !h.gone);
}

// ---------- Sloth ----------
// The bubble drifts toward its pest's current spot. If the pest is gone it turns to the pest nearest it within BUB_SEEK
// tiles; with none it pops on its own. On contact it pops: the pest falls asleep and dreams (see dreamTick).
export const BUB_HIT = 0.28, BUB_SEEK = 2;
function moveBubbles(g) {
  const R = ROLES.Sloth;
  for (const b of g.bubbles) {
    b.px = b.x; b.pz = b.z;
    let e = g.enemies.find(x => x.id === b.to && x.hp > 0 && !x.hole);
    if (!e) {
      let best = null, bd = BUB_SEEK;
      for (const x of g.enemies) {
        if (x.hp <= 0 || x.hole || (x.hidden && !b.det)) continue;
        const [ex, ez] = epos(g, x), d = hyp(ex - b.x, ez - b.z); if (d < bd) { bd = d; best = x; }
      }
      if (!best) { b.gone = 1; g.events.push({ e: 'bubFizz', b: b.id, x: b.x, z: b.z }); continue; }
      e = best; b.to = e.id;
    }
    const [ex, ez] = epos(g, e), dx = ex - b.x, dz = ez - b.z, d = hyp(dx, dz), step = R.bubble.speed * DT;
    if (d > step + BUB_HIT) { b.x += dx / d * step; b.z += dz / d * step; continue; }
    b.gone = 1;
    const t = towerOr(g, b.t, b.p), st = t.id ? asRole(t, 'Sloth') : { pierce: false };
    onHit(g, t, st, e, b.dmg);
    const boss = isBoss(e);
    if (e.hp > 0) {
      if (boss) slowE(e, R.sleep.boss[0], R.sleep.boss[1]);
      else { e.frozeT = Math.max(e.frozeT, R.sleep.dur); e.sleepT = Math.max(e.sleepT || 0, R.sleep.dur); }
      const every = Math.round(R.sleep.dur * TPS / R.sleep.pulses);
      (g.dreams ||= []).push({ t: b.t, p: b.p, e: e.id, n: R.sleep.pulses, next: g.tick + every, every, dmg: b.dream / R.sleep.pulses });
    }
    const ids = [];   // the pop splashes the pests right around it and makes them drowsy
    for (const o of g.enemies) {
      if (o === e || o.hp <= 0 || (o.hidden && !b.det)) continue;
      const [ox, oz] = epos(g, o); if (hyp(ox - ex, oz - ez) > R.bubble.pop) continue;
      onHit(g, t, st, o, b.dmg * R.bubble.popK); slowE(o, ...(isBoss(o) ? R.sleep.boss : R.bubble.drowsy)); ids.push(o.id);
    }
    g.events.push({ e: 'bubPop', id: b.t, b: b.id, to: e.id, x: ex, z: ez, r: R.bubble.pop, dur: R.sleep.dur, boss, ids });
  }
  g.bubbles = g.bubbles.filter(b => !b.gone);
}
function dreamTick(g) {
  for (const d of g.dreams) {
    if (g.tick < d.next) continue;
    const e = g.enemies.find(x => x.id === d.e && x.hp > 0); if (!e) { d.n = 0; continue; }
    const t = towerOr(g, d.t, d.p), st = t.id ? asRole(t, 'Sloth') : {};
    onHit(g, t, { ...st, pierce: true }, e, d.dmg); d.n--; d.next += d.every;   // dreams ignore armor
    g.events.push({ e: 'dream', to: e.id, last: d.n === 0 });
  }
  g.dreams = g.dreams.filter(d => d.n > 0);
}

// ---------- Envy ----------
// A cloud rolls out from where it was sprayed and then hangs still. Each pulse hurts every pest the cloud has reached.
export const cloudFront = (c, age) => Math.min(c.reach, ROLES.Envy.spray.speed * age);   // how far out it is, `age` s after the spray
function cloudTick(g) {
  const C = ROLES.Envy.spray;
  for (const c of g.clouds) {
    if (g.tick < c.next) continue;
    const t = towerOr(g, c.t, c.p), st = t.id ? asRole(t, 'Envy') : { pierce: true }, front = cloudFront(c, (g.tick - c.born) * DT), ids = [];
    for (const e of g.enemies) {
      if (e.hp <= 0 || (e.hidden && !c.det)) continue;
      const [ex, ez] = epos(g, e), dx = ex - c.x, dz = ez - c.z, d = hyp(dx, dz);
      if (d > front || (d > 0.45 && dx * c.ux + dz * c.uz < d * C.cos)) continue;
      ids.push(e.id); e.gasT = 0.5; onHit(g, t, st, e, c.dmg);
    }
    c.n--; c.next += c.every;
    if (ids.length) g.events.push({ e: 'gas', id: c.t, ids });
  }
  g.clouds = g.clouds.filter(c => c.n > 0);
}

// ---------- Greed ----------
// Every coin flies on its own, in a straight line, and is spent on the first pest it touches (bosses are bigger). Coins of the
// later rows wait in the pet's hands until `at`. A coin that hits nothing drops to the ground at the end of its reach.
export const COIN_HIT = 0.3, COIN_BOSS = 0.6;
export const coinCount = C => { let n = 0; for (let r = 0; r < C.rows; r++) n += C.per - (r % 2); return n; };
// sine and cosine of a small angle, with plain arithmetic only (Math.sin can differ between browsers, see hyp)
const sinS = x => { const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42))); };
const cosS = x => { const q = x * x; return 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56))); };
function throwCoins(g, t, st, a, range, dmg, dx, dz) {   // (dx, dz): the way it aims, length 1
  const C = st.coins, n = coinCount(C), half = C.cone / 2 * 0.0174532925199, step = 2 * half / (C.per - 1), det = !!(st.detect || a.detect);
  for (let r = 0; r < C.rows; r++) {
    const m = C.per - (r % 2);
    for (let i = 0; i < m; i++) {
      const an = (i - (m - 1) / 2) * step, s = sinS(an), k = cosS(an), ux = dx * k + dz * s, uz = dz * k - dx * s, x = t.x + ux * 0.3, z = t.z + uz * 0.3;
      (g.coins ||= []).push({ id: g.nextId++, t: t.id, p: t.p, at: g.tick + r * C.gap, x, z, px: x, pz: z, ux, uz, left: range + C.over - 0.3, dmg: dmg / n, det });
    }
  }
}
function moveCoins(g) {
  const step = ROLES.Greed.coins.speed * DT, pests = [];
  for (const e of g.enemies) if (e.hp > 0 && !e.hole) { const [x, z] = epos(g, e); pests.push([e, x, z, isBoss(e) ? COIN_BOSS : COIN_HIT]); }
  for (const c of g.coins) {
    if (g.tick < c.at) continue;
    c.px = c.x; c.pz = c.z; c.x += c.ux * step; c.z += c.uz * step; c.left -= step;
    let hit = null, bd = 9;   // the closest pest it's touching (dead ones let it through to the next)
    for (const q of pests) {
      if (q[0].hp <= 0 || (q[0].hidden && !c.det)) continue;
      const d = hyp(q[1] - c.x, q[2] - c.z); if (d <= q[3] && d < bd) { bd = d; hit = q; }
    }
    if (hit) {
      c.gone = 1;
      const t = towerOr(g, c.t, c.p), st = t.id ? asRole(t, 'Greed') : { pierce: false };
      g.events.push({ e: 'coinHit', id: c.t, to: hit[0].id, x: c.x, z: c.z, ux: c.ux, uz: c.uz });
      onHit(g, t, st, hit[0], c.dmg);
    } else if (c.left <= 0) { c.gone = 1; g.events.push({ e: 'coinDrop', id: c.t, x: c.x, z: c.z, ux: c.ux, uz: c.uz }); }
  }
  g.coins = g.coins.filter(c => !c.gone);
}

function farm(g, t, st, a) {
  if (g.phase !== 'wave') return;
  if (t.wv !== g.wave) { t.wv = g.wave; t.left = farmDrops(t.spec, t.level, a); t.cd = 0.5; t.pings = 0; t.pcd = 0; }
  if (t.pings > 0) farmPing(g, t, st);
  if (!(t.left > 0)) return;
  t.cd -= DT * a.rate;
  if (t.cd > 0) return;
  t.cd = 1 / st.rate; t.left--;
  const f = t.spec.finish, base = farmCash(t.spec, t.level, a), lucky = f === 'Glitch' && g.rnd() < FARM_FIN.glitch[0];
  const n = Math.round(base * (lucky ? FARM_FIN.glitch[1] : 1) * cashMul(g.wave)), p = g.players.find(x => x.id === t.p);
  if (p) { p.cash += n; p.farmed = (p.farmed || 0) + n; }
  t.made = (t.made || 0) + n;
  g.events.push({ e: 'farm', id: t.id, n, lucky });
  if (FARM_PING.has(f)) { t.pings++; t.pdmg = base; }   // each drop earns a ping, saved until a pest comes in range (this wave only)
}
// A saved ping hits the nearest pest in range with the finish's effect, at most one every 0.5 s.
function farmPing(g, t, st) {
  if ((t.pcd -= DT) > 0) return;
  let best = null, bd = st.range;
  for (const e of g.enemies) { if (e.hp <= 0) continue; const [x, z] = epos(g, e), d = hyp(x - t.x, z - t.z); if (d <= bd) { bd = d; best = e; } }
  if (!best) return;
  t.pings--; t.pcd = 0.5;
  const f = t.spec.finish;
  if (f === 'Shadow') { best.vulnT = Math.max(best.vulnT || 0, FARM_FIN.shadowVuln); hurt(g, t, best, t.pdmg, true); }
  else onHit(g, t, st, best, t.pdmg);
  g.events.push({ e: 'ping', id: t.id, to: best.id, color: FINISHES[f].color });
}
const sub = (p, x, z) => [p[0] - x, p[1] - z];
export const epos = (g, e) => posAt(g.paths[e.lane || 0], e.d);
const left = (g, e) => g.paths[e.lane || 0].total - e.d;

export const BOSS_LEAK = 2;   // a full-health boss reaching the base costs 2 x 60 lives; a boss on 10% health costs 12
export function step(g) {
  g.tick++;
  if (g.infinite) for (const p of g.players) p.cash = INF_CASH;
  if (g.phase === 'won' || g.phase === 'lost') return;
  if (g.phase === 'between') {
    g.betweenT--;
    if (g.betweenT <= 0) startWave(g);
  }
  if (g.phase === 'wave') {
    while (g.spawns.length && g.spawns[0].at <= g.waveTick) { const x = g.spawns.shift(); spawn(g, x.type, 0, null, x.w); }
    g.waveTick++;
  }
  // Sloth auras: every pest inside one is drowsy (slowed; the strongest aura counts, bosses half).
  const sleepy = [];
  for (const t of g.towers) if (t.spec.role === 'Sloth') { const D = towerStats(t.spec, t.level).drowse; sleepy.push([t.x, t.z, D.r, D.slow, D.boss]); }
  // Envy auras: every pest inside one takes more damage from everything (the strongest aura counts).
  const jealous = [];
  for (const t of g.towers) if (t.spec.role === 'Envy') { const E = towerStats(t.spec, t.level).envy; jealous.push([t.x, t.z, E.r, E.k]); }
  const walls = g.storms?.length ? stormStep(g) : null;   // Jaeger disasters: they set how pests move this tick
  // Pests move, heal and take poison.
  for (const e of g.enemies) {
    e.pd = e.d;
    if (e.hp <= 0) continue;
    e.drowsy = 0;
    if (sleepy.length) { const [ex, ez] = epos(g, e); for (const [x, z, r, f, bk] of sleepy) if (hyp(ex - x, ez - z) <= r) e.drowsy = Math.max(e.drowsy, isBoss(e) ? f * bk : f); }
    e.envy = 0;
    if (jealous.length) { const [ex, ez] = epos(g, e); for (const [x, z, r, k] of jealous) if (hyp(ex - x, ez - z) <= r) e.envy = Math.max(e.envy, k); }
    if (e.gasT > 0) e.gasT -= DT;   // choking in an Envy cloud (looks only)
    if (e.sleepT > 0) e.sleepT -= DT;   // asleep from a Sloth bubble (looks only; the hold itself is frozeT)
    if (e.cosT > 0) e.cosT -= DT;   // absorbing a Titan's cosmic ball (looks only; the hold itself is frozeT)
    if (e.hole || e.twist) { /* caught in a black hole or carried by a tornado (which moves it) */ }
    else if (e.frozeT > 0) e.frozeT -= DT;
    else if (e.confT > 0) e.d = Math.max(0, e.d - e.speed * 0.8 * DT);   // lost in a sandstorm: walks the wrong way
    else e.d = Math.max(0, e.d + (e.speed * (e.slowT > 0 ? 1 - e.slowF : 1) * (1 - e.drowsy) * (1 - (e.ss || 0)) + (e.dv || 0)) * DT);
    if (e.confT > 0) e.confT -= DT;
    if (e.dryT > 0) e.dryT -= DT;
    if (walls && !e.flying) for (const w of walls) {   // a Landslide's rock wall across the path (bosses smash through)
      const q = w.ds[e.lane || 0]; if (q == null || e.pd > q || e.d <= q) continue;
      if (isBoss(e)) w.broken = 1; else e.d = q;
    }
    if (e.slowT > 0) { e.slowT -= DT; if (e.slowT <= 0) e.slowF = 0; }
    if (e.vulnT > 0) e.vulnT -= DT;
    if (e.poisonT > 0) {
      e.poisonT -= DT;
      const dps = e.poison; if (e.poisonT <= 0) e.poison = 0;   // worn off: the next poison starts fresh
      const src = g.towers.find(t => t.id === e.poisonBy);
      if (src) hurt(g, src, e, dps * DT, true); else { e.hp -= dps * DT; if (e.hp <= 0) kill(g, e, null); }
    }
    const P = PESTS[e.type];
    if (P.heal && e.hp > 0 && g.tick % 15 === 0) {
      { for (const o of g.enemies) if (o.hp > 0 && o !== e && !(o.dryT > 0) && (o.lane || 0) === (e.lane || 0) && Math.abs(o.d - e.d) < 1.5) o.hp = Math.min(o.max, o.hp + o.max * P.heal); }
    }
    if (e.hp > 0 && e.d >= g.paths[e.lane || 0].total) {
      // Bosses hit for BOSS_LEAK x their listed leak, times the share of their health they still have (at least 1)
      const n = P.boss ? Math.max(1, Math.ceil(P.leak * BOSS_LEAK * e.hp / e.max)) : P.leak;
      g.lives -= n; e.hp = 0; e.leaked = true;
      g.events.push({ e: 'leak', id: e.id, n, boss: !!P.boss });
    }
  }
  // Delayed ability hits (missiles) and timed buffs.
  if (g.pending.length) {
    const now = g.pending.filter(h => h.at <= g.tick); g.pending = g.pending.filter(h => h.at > g.tick);
    for (const h of now) { const t = g.towers.find(x => x.id === h.t) || { p: h.p, spec: {} }; if (h.shell) shellHit(g, t, h); else if (h.bolt) boltHit(g, t, h); else if (h.sky) skyHit(g, t, h); else blast(g, t, h.x, h.z, h.r, h.dmg, true); }
  }
  if (g.buffs.length) g.buffs = g.buffs.filter(b => b.until > g.tick);
  if (g.puddles?.length) {   // Candy residue: pests on it are slowed and take damage every tick (ignores armor, like poison)
    g.puddles = g.puddles.filter(p => p.until > g.tick);
    for (const p of g.puddles) {
      const t = g.towers.find(x => x.id === p.t) || { p: p.p, spec: {} };
      for (const e of pestsNear(g, p.x, p.z, p.r, false)) if (e.hp > 0) { slowE(e, p.f, 0.2); hurt(g, t, e, p.dps * DT, true); }
    }
  }
  for (const t of g.towers) if (t.spec.home) patientTick(g, t);
  // Towers attack.
  for (const t of g.towers) {
    const st = towerStats(t.spec, t.level), a = auraFor(g, t);
    if (t.ab !== undefined) { if (t.ab > 0) t.ab--; if (t.rageT > 0) { t.rageT--; a.rate *= 2; a.dmg *= 1.3; } }
    for (const b of g.buffs) if (b.all || hyp(b.x - t.x, b.z - t.z) <= b.r) { a.dmg *= b.dmg || 1; a.rate *= b.rate || 1; if (b.detect) a.detect = true; }
    const range = st.range * a.range;
    if (t.beam) beamTick(g, t, st, range);
    if (st.kind === 'farm') { farm(g, t, st, a); continue; }
    if (st.kind === 'summon') { summon(g, t, st, a); continue; }
    if (st.kind === 'music') { music(g, t, st, a, range); continue; }
    if (st.bolt) boltTick(g, t, st, a);
    if (st.crystal) crystalTick(g, t, st, a);
    if (st.hole) holeTick(g, t, st, a);
    if (st.sabre) sabreTick(g, t, st, a);
    if (st.brick) brickTick(g, t, st, a, range);
    if (st.mut) mutTick(g, t, st, a, range);
    if (st.disco) discoTick(g, t, st, a, range);
    t.cd -= DT * a.rate;
    if (t.cd > 0) continue;
    const inRange = [];
    for (const e of g.enemies) {
      if (e.hp <= 0) continue;
      if (e.hidden && !st.detect && !a.detect) continue;
      if (e.flying && st.ground) continue;
      const [x, z] = epos(g, e);
      if (hyp(x - t.x, z - t.z) <= range) inRange.push(e);
    }
    if (!inRange.length) continue;
    const dmg = st.dmg * a.dmg;
    t.cd = 1 / st.rate;
    if (st.kind === 'stomp' || st.kind === 'pulse') {
      // face the pest that's furthest along (looks only: not part of the game state fingerprint)
      let lead = inRange[0]; for (const e of inRange) if (left(g, e) < left(g, lead)) lead = e;
      const [lx, lz] = epos(g, lead); t.face = Math.atan2(lx - t.x, lz - t.z);
      for (const e of inRange) { onHit(g, t, st, e, dmg); if (st.freeze && !PESTS[e.type].boss) e.frozeT = Math.max(e.frozeT, st.freeze); }
      g.events.push({ e: st.kind, id: t.id, r: range });
      continue;
    }
    inRange.sort(pickFn(g, t));
    const e = inRange[0];
    const [ex, ez] = epos(g, e);
    t.face = Math.atan2(ex - t.x, ez - t.z);
    const lob = ROLES[t.spec.role].lob;
    if (st.kind === 'claw') {   // Gem Fossil: one claw swipe hits every pest in a cone toward the target
      const half = (st.cone / 2) * Math.PI / 180;
      let n = 0;
      for (const o of inRange) {
        const [ox, oz] = epos(g, o);
        let da = Math.abs(Math.atan2(ox - t.x, oz - t.z) - t.face); if (da > Math.PI) da = 2 * Math.PI - da;
        if (o === e || da <= half || hyp(ox - t.x, oz - t.z) < 0.45) { onHit(g, t, st, o, dmg); n++; }
      }
      t.sw = (t.sw || 0) + 1;
      g.events.push({ e: 'claw', id: t.id, to: e.id, x: ex, z: ez, r: range, cone: st.cone, n, side: t.sw % 2 });
      continue;
    }
    if (st.kind === 'orb') {   // Space Titan: a slow homing cosmic ball. Prefer a pest no ball is already on its way to / in.
      const busy = new Set([...(g.orbs || []).map(o => o.to), ...(g.drains || []).map(d => d.e)]);
      const tg = inRange.find(o => !busy.has(o.id)) || e, [tx, tz] = epos(g, tg);
      t.face = Math.atan2(tx - t.x, tz - t.z);
      const id = g.nextId++, sx = t.x + Math.sin(t.face) * 0.35, sz2 = t.z + Math.cos(t.face) * 0.35;
      (g.orbs ||= []).push({ id, t: t.id, p: t.p, to: tg.id, x: sx, z: sz2, px: sx, pz: sz2, dmg, det: !!(st.detect || a.detect) });
      g.events.push({ e: 'orb', id: t.id, orb: id, to: tg.id });
      continue;
    }
    if (st.kind === 'bubble') {   // Sloth: a slow drifting bubble. Prefer a pest that isn't dreaming or already being chased by one.
      const busy = new Set([...(g.bubbles || []).map(o => o.to), ...g.enemies.filter(o => o.sleepT > 0).map(o => o.id), ...(g.dreams || []).map(o => o.e)]);
      const tg = inRange.find(o => !busy.has(o.id)) || e, [tx, tz] = epos(g, tg);
      t.face = Math.atan2(tx - t.x, tz - t.z);
      const id = g.nextId++, sx = t.x + Math.sin(t.face) * 0.3, sz2 = t.z + Math.cos(t.face) * 0.3;
      (g.bubbles ||= []).push({ id, t: t.id, p: t.p, to: tg.id, x: sx, z: sz2, px: sx, pz: sz2, dmg, dream: st.sleep.dream * a.dmg, det: !!(st.detect || a.detect) });
      g.events.push({ e: 'blow', id: t.id, b: id, to: tg.id });
      continue;
    }
    if (st.kind === 'spray') {   // Envy: a cone of poison cloud, aimed a little ahead of the pest
      const S = st.spray, sp = e.frozeT > 0 ? 0 : e.speed * (e.slowT > 0 ? 1 - e.slowF : 1), pa = g.paths[e.lane || 0];
      const [ax, az] = posAt(pa, Math.min(pa.total, e.d + sp * 0.6)), L = Math.max(0.01, hyp(ax - t.x, az - t.z)), every = Math.round(S.dur * TPS / S.pulses);
      t.face = Math.atan2(ax - t.x, az - t.z);
      const id = g.nextId++;
      (g.clouds ||= []).push({ id, t: t.id, p: t.p, x: t.x, z: t.z, ux: (ax - t.x) / L, uz: (az - t.z) / L, reach: range + S.over, born: g.tick, n: S.pulses, every, next: g.tick + every, dmg: dmg / S.pulses, det: !!(st.detect || a.detect) });
      g.events.push({ e: 'spray', id: t.id, c: id });
      continue;
    }
    if (st.kind === 'yoyo') {   // Living Toy: aimed at where the target will be when the yo-yo gets there
      const Y = st.yoyo, reach = range + Y.over, T = Math.round(Math.min(Y.time, 0.8 / (st.rate * a.rate)) * TPS), p = g.paths[e.lane || 0];
      const [ax, az] = posAt(p, Math.min(p.total, e.d + (e.frozeT > 0 ? 0 : e.speed * (e.slowT > 0 ? 1 - e.slowF : 1)) * T * 0.2 * DT)), L = hyp(ax - t.x, az - t.z);
      const ux = L > 0.05 ? (ax - t.x) / L : 0, uz = L > 0.05 ? (az - t.z) / L : 1; t.face = Math.atan2(ux, uz);
      (g.yoyos ||= []).push({ id: g.nextId++, t: t.id, p: t.p, x: t.x, z: t.z, ux, uz, reach, k: 0, T, s: 0, ps: 0, dmg, det: !!(st.detect || a.detect), out: [], back: [] });
      g.events.push({ e: 'yoyo', id: t.id });
      continue;
    }
    if (st.kind === 'refract') {   // Prismatic Beast: one bolt of light, off to its first pest
      const id = g.nextId++; g.events.push({ e: 'ray', id: t.id });
      (g.rays ||= []).push({ id, t: t.id, p: t.p, to: e.id, x: t.x, z: t.z, px: t.x, pz: t.z, dmg, k: 0, n: st.refract.n, hit: [], det: !!(st.detect || a.detect) });
      continue;
    }
    if (st.kind === 'exchange') {   // Alchemist: one homing orb of golden energy
      const id = g.nextId++; g.events.push({ e: 'exch', id: t.id });
      (g.shots ||= []).push({ id, t: t.id, p: t.p, to: e.id, x: t.x, z: t.z, px: t.x, pz: t.z, d0: hyp(ex - t.x, ez - t.z), dmg, k: Math.min(st.gild.max, st.gild.k * a.dmg), cap: st.gild.cap * a.dmg, det: !!(st.detect || a.detect) });
      continue;
    }
    if (st.kind === 'missiles') {   // Jaeger: a salvo of homing missiles at random pests
      const M = st.missiles; let pool = [];
      for (let i = 0; i < M.n; i++) {
        if (!pool.length) pool = inRange.slice();
        const tg = pool.splice(Math.floor(g.rnd() * pool.length), 1)[0], [tx, tz] = epos(g, tg), d0 = hyp(tx - t.x, tz - t.z);
        if (!i) t.face = Math.atan2(tx - t.x, tz - t.z);
        (g.missiles ||= []).push({ id: g.nextId++, t: t.id, p: t.p, to: tg.id, at: g.tick + i * M.gap, x: t.x, z: t.z, px: t.x, pz: t.z, d0, dmg: dmg / M.n, det: !!(st.detect || a.detect) });
      }
      g.events.push({ e: 'salvo', id: t.id, n: M.n });
      continue;
    }
    if (st.kind === 'coins') {   // Greed: rows of coins fanned toward where the pest will be when they get there
      const sp = e.frozeT > 0 ? 0 : e.speed * (e.slowT > 0 ? 1 - e.slowF : 1) * (1 - (e.drowsy || 0)), pa = g.paths[e.lane || 0];
      const [ax, az] = posAt(pa, Math.min(pa.total, e.d + sp * (hyp(ex - t.x, ez - t.z) / st.coins.speed + st.coins.gap * DT)));
      const L = Math.max(0.01, hyp(ax - t.x, az - t.z));
      t.face = Math.atan2(ax - t.x, az - t.z);
      throwCoins(g, t, st, a, range, dmg, (ax - t.x) / L, (az - t.z) / L);
      g.events.push({ e: 'coins', id: t.id });
      continue;
    }
    if (lob) {   // a shell aimed where the pest will be when it lands
      const sp = e.frozeT > 0 ? 0 : e.speed * (e.slowT > 0 ? 1 - e.slowF : 1);
      const [lx, lz] = posAt(g.paths[e.lane || 0], Math.min(g.paths[e.lane || 0].total, e.d + sp * lob));
      g.pending.push({ at: g.tick + Math.round(lob * TPS), t: t.id, p: t.p, x: lx, z: lz, r: st.splash, dmg, shell: true, role: t.spec.role });
      g.events.push({ e: 'shot', id: t.id, to: e.id, x: lx, z: lz, lob, splash: st.splash });
      continue;
    }
    if (ROLES[t.spec.role].beam) {   // Kaiju: a breath beam that follows the target for 1 s (see beamTick)
      const B = ROLES[t.spec.role].beam;
      t.beam = { to: e.id, x: ex, z: ez, left: Math.round(B * TPS), dmg: dmg / BEAM_PULSES, det: !!(st.detect || a.detect) };
      g.events.push({ e: 'beam', id: t.id, to: e.id, x: ex, z: ez, dur: B, splash: st.splash });
      continue;
    }
    g.events.push({ e: 'shot', id: t.id, to: e.id, x: ex, z: ez, splash: st.splash });
    if (st.kind === 'splash') {
      for (const o of g.enemies) {
        if (o.hp <= 0 || (o.flying && st.ground)) continue;
        const [ox, oz] = epos(g, o);
        if (hyp(ox - ex, oz - ez) <= st.splash) onHit(g, t, st, o, o === e ? dmg : dmg * 0.7);
      }
    } else onHit(g, t, st, e, dmg);
  }
  if (g.orbs?.length) moveOrbs(g);       // Space Titan balls in flight
  if (g.drains?.length) drainTick(g);    // ...and the ones being absorbed
  if (g.holes?.length) holeStep(g);      // ...and their black holes
  if (g.bubbles?.length) moveBubbles(g); // Sloth bubbles in flight
  if (g.dreams?.length) dreamTick(g);    // ...and the pests dreaming
  if (g.clouds?.length) cloudTick(g);    // Envy's poison clouds
  if (g.coins?.length) moveCoins(g);     // Greed's coins in flight
  if (g.yoyos?.length) moveYoyos(g);       // Living Toy yo-yos, out and back
  if (g.bricks?.length) stepBricks(g);     // and their bricks on the path
  if (g.rays?.length) moveRays(g);         // Prismatic Beast bolts
  if (g.discos?.length) discoStep(g);      // and their orbs
  if (g.shots?.length) moveShots(g);       // Alchemist orbs and syringes in flight
  if (g.booms?.length) boomStep(g);        // and injected pests bursting
  if (g.missiles?.length) moveMissiles(g); // Jaeger missiles in flight
  if (!g.minions) g.minions = [];
  if (g.minions.length) moveMinions(g);   // walkers from Summoners
  g.enemies = g.enemies.filter(e => e.hp > 0);
  if (g.lives <= 0) { g.lives = 0; g.phase = 'lost'; g.events.push({ e: 'lost' }); return; }
  if (g.phase === 'wave' && !g.spawns.length && !g.enemies.length) {
    const bonus = Math.round((TUNE.bonus0 + TUNE.bonusW * g.wave) * cashMul(g.wave));
    for (const p of g.players) p.cash += bonus;
    g.events.push({ e: 'cleared', wave: g.wave, bonus });
    if (g.wave >= g.maxWaves) { g.phase = 'won'; g.events.push({ e: 'won' }); return; }
    g.phase = 'between'; g.betweenT = (g.autoSkip ? 3 : 8) * TPS;
  }
}

// ---------- co-op sync helpers ----------
// Everything that changes during a game, as text (the map, paths and rng function are rebuilt from the seed).
const FIXED = new Set(['paths', 'cells', 'lava', 'water', 'rnd', 'events']);
export function snapshot(g) {
  const o = { rs: g.rnd.get() };
  for (const [k, v] of Object.entries(g)) if (!FIXED.has(k)) o[k] = v;
  return JSON.stringify(o);
}
export function restore(g, text) {
  const o = JSON.parse(text);
  g.rnd.set(o.rs); delete o.rs;
  Object.assign(g, o); g.events = [];
}
// A short fingerprint of the game state; both players compare it now and then to catch a split.
export function stateHash(g) {
  let h = 2166136261;
  const mix = n => { h = Math.imul(h ^ (n | 0), 16777619); h = Math.imul(h ^ ((n / 4294967296) | 0), 16777619); };
  mix(g.tick); mix(g.lives); mix(g.wave); mix(g.nextId); mix(g.enemies.length); mix(g.towers.length);
  for (const p of g.players) { mix(Math.round(p.cash * 100)); mix(p.kills); }
  for (const e of g.enemies) { mix(e.id); mix(Math.round(e.hp * 1000)); mix(Math.round(e.d * 10000)); }
  for (const t of g.towers) { mix(t.id); mix(t.level); mix(Math.round(t.cd * 10000)); mix(Math.round((t.bcd || 0) * 10000)); if (t.spec.home) { mix(t.next || 0); mix(ROLE_NAMES.indexOf(t.spec.role)); } }
  for (const o of g.orbs || []) { mix(o.id); mix(Math.round(o.x * 10000)); mix(Math.round(o.z * 10000)); }
  for (const h of g.holes || []) { mix(h.id); mix(h.n); }
  for (const b of g.bubbles || []) { mix(b.id); mix(Math.round(b.x * 10000)); mix(Math.round(b.z * 10000)); }
  for (const c of g.clouds || []) { mix(c.id); mix(c.n); mix(Math.round(c.ux * 10000)); mix(Math.round(c.uz * 10000)); }
  for (const c of g.coins || []) { mix(c.id); mix(Math.round(c.x * 10000)); mix(Math.round(c.z * 10000)); }
  for (const y of g.yoyos || []) { mix(y.id); mix(y.k); mix(Math.round(y.ux * 10000)); }
  for (const b of g.bricks || []) { mix(b.id); mix(b.left); mix(Math.round(b.x * 10000)); mix(Math.round(b.z * 10000)); }
  for (const q of g.rays || []) { mix(q.id); mix(q.to); mix(q.k); mix(Math.round(q.x * 10000)); }
  for (const q of g.discos || []) { mix(q.id); mix(q.n); mix(Math.round(q.x * 10000)); mix(Math.round(q.z * 10000)); }
  for (const q of g.shots || []) { mix(q.id); mix(q.to); mix(Math.round(q.x * 10000)); mix(Math.round(q.z * 10000)); }
  for (const b of g.booms || []) { mix(b.at); mix(Math.round(b.x * 10000)); mix(Math.round(b.dmg * 1000)); }
  for (const m of g.missiles || []) { mix(m.id); mix(m.to); mix(Math.round(m.x * 10000)); mix(Math.round(m.z * 10000)); }
  for (const q of g.storms || []) { mix(q.id); mix(Math.round((q.d || q.x || 0) * 10000)); }
  for (const m of g.minions || []) { mix(m.id); mix(Math.round(m.hp * 1000)); mix(Math.round(m.d * 10000)); }
  return (h >>> 0).toString(36);
}

// ---------- Kaiju abilities ----------
// Each Kaiju has a signature move on a cooldown (seconds of game time), fired by its owner from the ability button.
// D = the Kaiju's damage per hit right now (level and size count), so abilities grow with upgrades.
export const ABILITIES = {
  beam:     { pet: 'whitebeard-godzilla', name: 'Atomic Breath', icon: '☢️', cd: 45, color: 0x5fd8ff, desc: 'A blue beam that blasts every pest in a long line and sets them burning.' },
  pound:    { pet: 'luffy-king-kong', name: 'Ground Pound', icon: '👊', cd: 40, color: 0xffb36b, desc: 'Slams the ground: big damage around him and every pest nearby is stunned.' },
  bolts:    { pet: 'blackbeard-king-ghidorah', name: 'Triple Bolt', icon: '⚡', cd: 35, color: 0xffd54a, desc: 'Three heads, three lightning strikes on the toughest pests, each chaining to two more.' },
  emp:      { pet: 'usopp-muto', name: 'EMP Pulse', icon: '📡', cd: 40, color: 0x7dffcf, desc: 'A pulse that slows everything in a huge circle and reveals hidden pests for good.' },
  melt:     { pet: 'shanks-destroyah', name: 'Micro-Oxygen', icon: '🔥', cd: 45, color: 0xff4d6d, desc: "Melts pests' armor away for good, and they take 50% more damage for 8 s." },
  missiles: { pet: 'buggy-mechagodzilla', name: 'Missile Barrage', icon: '🚀', cd: 35, color: 0xff8a3d, desc: 'Twelve rockets rain down on pests all around.' },
  dust:     { pet: 'robin-mothra', name: 'Wing Dust', icon: '🦋', cd: 50, color: 0xffe9a0, desc: 'Golden dust: nearby pets attack 80% faster, hit 30% harder and see hidden pests for 12 s.' },
  dive:     { pet: 'ace-rodan', name: 'Dive Bomb', icon: '☄️', cd: 35, color: 0xff6a2b, desc: 'Dives onto the toughest pest (flyers first) and explodes. Double damage to flyers.' },
  saw:      { pet: 'zoro-gigan', name: 'Chainsaw', icon: '🪚', cd: 30, color: 0xd6e2ff, desc: 'A spinning saw that cuts through a pest and ricochets through 6 more.' },
  grab:     { pet: 'sanji-scylla', name: 'Tentacle Grab', icon: '🐙', cd: 40, color: 0xb57bff, desc: 'Tentacles drag the 6 pests closest to the den far back down the path.' },
  wave:     { pet: 'nami-tiamat', name: 'Tidal Wave', icon: '🌊', cd: 45, color: 0x3da9ff, desc: 'A wave that knocks every pest around back and slows them.' },
  rampage:  { pet: 'chopper-behemoth', name: 'Rampage', icon: '💢', cd: 60, color: 0xff3b3b, desc: 'Goes berserk for 10 s: double attack speed and +30% damage.' },
  swallow:  { pet: 'brook-skullcrawler', name: 'Swallow', icon: '💀', cd: 40, color: 0x9dff6b, desc: 'Gulps down the 7 toughest normal pests in one bite. Bosses take a huge bite instead.' },
  ice:      { pet: 'jinbe-shimo', name: 'Ice Breath', icon: '❄️', cd: 40, color: 0xbff4ff, desc: 'A cone of frost that freezes pests solid for 3 s.' },
  roar:     { pet: 'garp-titan-x', name: 'Sonic Roar', icon: '📢', cd: 45, color: 0xc9b6ff, desc: 'A roar that hits everything in range, crushes bosses and slows them down.' },
  gear5:    { pet: 'gear-5-luffy-spacegodzilla', name: 'Drums of Liberation', icon: '🥁', cd: 60, color: 0xffffff,
              desc: 'A giant rubber fist slams down for massive damage, every pest on the map bounces in place, and ALL pets (yours and your teammate\'s) hit 30% harder and 25% faster for 10 s.' },
  // Disaster Jaegers
  avalanche:    { pet: 'jaeger-avalanche', name: 'Avalanche', icon: '🏔️', cd: 40, color: 0xcfe8ff, desc: 'A roaring wall of snow thunders back up the path, burying every pest it rolls over.' },
  blizzard:     { pet: 'jaeger-blizzard', name: 'Whiteout', icon: '❄️', cd: 45, color: 0x8fd8ff, desc: 'A howling blizzard rages around it: pests crawl through the snow, take damage and keep freezing solid.' },
  cyclone:      { pet: 'jaeger-cyclone', name: 'Eye of the Storm', icon: '🌀', cd: 45, color: 0x3fe0d0, desc: 'A giant cyclone spins up over the biggest crowd, drags every pest into its eye and then blows apart.' },
  drought:      { pet: 'jaeger-drought', name: 'Bone Dry', icon: '🏜️', cd: 50, color: 0xff9a4d, desc: 'The ground cracks and dries out: pests on it wither away by a share of their full health, lose their armor and can\'t be healed.' },
  earthquake:   { pet: 'jaeger-earthquake', name: 'Magnitude 9', icon: '💥', cd: 55, color: 0xffb84a, desc: 'Three huge tremors shake the whole map, each one hurting and knocking down every pest on the ground.' },
  flood:        { pet: 'jaeger-flood', name: 'Flash Flood', icon: '💧', cd: 50, color: 0x3fb4ff, desc: 'Water bursts out and floods the ground: pests in it are swept back down the path until it drains away.' },
  hailstorm:    { pet: 'jaeger-hailstorm', name: 'Hail Mary', icon: '🧊', cd: 40, color: 0xa9b8ff, desc: 'Giant hailstones hammer down on pests all around, chilling whatever they smash into.' },
  heatwave:     { pet: 'jaeger-heatwave', name: 'Heat Dome', icon: '☀️', cd: 45, color: 0xffa02e, desc: 'A dome of blazing heat. The longer a pest stays inside, the hotter it gets and the more it burns.' },
  landslide:    { pet: 'jaeger-landslide', name: 'Landslide', icon: '🪨', cd: 45, color: 0xc08a4a, desc: 'Boulders crash down and block the path. Pests pile up behind the wall until it bursts apart on them. Bosses smash through it.' },
  sandstorm:    { pet: 'jaeger-sandstorm', name: 'Desert Fury', icon: '🏝️', cd: 50, color: 0xffc85a, desc: 'A towering wall of sand sweeps across the whole map. Blinded pests lose their way and walk backwards, and hidden ones are revealed.' },
  thunderstorm: { pet: 'jaeger-thunderstorm', name: 'Supercell', icon: '⛈️', cd: 45, color: 0xffe24a, desc: 'A black storm cloud gathers and hurls lightning at pest after pest, each bolt jumping to the ones beside it.' },
  tornado:      { pet: 'jaeger-tornado', name: 'Twister', icon: '🌪️', cd: 50, color: 0x8ff0c8, desc: 'A tornado tears back down the path, picking up every pest it meets and dropping them far behind.' },
  tsunami:      { pet: 'jaeger-tsunami', name: 'Tsunami', icon: '🌊', cd: 60, color: 0x2fd0e0, desc: 'A colossal wave rises at your den and crashes down the entire path, throwing every pest on the ground back.' },
  eruption:     { pet: 'jaeger-volcanic-eruption', name: 'Eruption', icon: '🌋', cd: 45, color: 0xff5a1e, desc: 'Its volcano blows: lava bombs rain down on the path and leave burning pools of lava.' },
  wildfire:     { pet: 'jaeger-wildfire', name: 'Wildfire', icon: '🔥', cd: 40, color: 0xff7a1e, desc: 'Sets pests alight. The fire jumps from pest to pest, and it can burn through a whole crowd.' },
};
const AB_BY_PET = Object.fromEntries(Object.entries(ABILITIES).map(([k, a]) => [a.pet, k]));
export const abilityOf = spec => spec && !spec.home && (spec.role === 'Kaiju' || spec.role === 'Jaeger') ? AB_BY_PET[spec.pet] || null : null;

const isBoss = e => !!PESTS[e.type].boss;
function pestsNear(g, x, z, r, flyers = true) {
  const out = [];
  for (const e of g.enemies) { if (e.hp <= 0 || (!flyers && e.flying)) continue; const [ex, ez] = epos(g, e); if (hyp(ex - x, ez - z) <= r) out.push(e); }
  return out.sort((a, b) => left(g, a) - left(g, b));   // closest to the den first
}
// An Artillery shell landing: full damage in the middle, 70% toward the edge. Ground pests only; finishes apply.
function shellHit(g, t, h) {
  const st = t.id ? asRole(t, h.role) : { pierce: false };
  for (const e of pestsNear(g, h.x, h.z, h.r, !st.ground)) {   // Artillery shells miss flyers; Candy syrup splashes them
    if (e.hp <= 0) continue;
    const [ex, ez] = epos(g, e);
    onHit(g, t, st, e, hyp(ex - h.x, ez - h.z) <= h.r * 0.45 ? h.dmg : h.dmg * 0.7);
  }
  // Candy: the syrup leaves a residue over the splash that slows and hurts every pest touching it until it dries up
  const R = st.residue;
  if (R) (g.puddles ||= []).push({ t: t.id, p: t.p, x: h.x, z: h.z, r: h.r, f: R.slow, dps: h.dmg * R.dps, until: g.tick + Math.round(R.dur * TPS) });   // ground only: flyers float over it
  g.events.push({ e: 'boom', id: t.id, x: h.x, z: h.z, r: h.r });
}
// Olympian lightning: on its own timer (starts half charged), waits until a pest is in reach, then calls a strike on the
// pest with the most others within the strike's radius (ties: the one furthest along), aimed where it will be when it lands.
function boltTick(g, t, st, a) {
  const B = st.bolt;
  if (t.bcd === undefined) t.bcd = B.cd * 0.5;
  if (t.bcd > 0) { t.bcd -= DT * a.rate; return; }
  const reach = B.range * a.range, det = st.detect || a.detect, cand = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || (e.hidden && !det)) continue;
    const [x, z] = epos(g, e); if (hyp(x - t.x, z - t.z) <= reach) cand.push([e, x, z]);
  }
  if (!cand.length) return;
  let best = null, bn = -1;
  for (const [e, x, z] of cand) {
    let n = 0; for (const [, ox, oz] of cand) if (hyp(ox - x, oz - z) <= B.r) n++;
    if (n > bn || (n === bn && left(g, e) < left(g, best))) { best = e; bn = n; }
  }
  const sp = best.frozeT > 0 ? 0 : best.speed * (best.slowT > 0 ? 1 - best.slowF : 1), path = g.paths[best.lane || 0];
  const [x, z] = best.flying ? epos(g, best) : posAt(path, Math.min(path.total, best.d + sp * B.delay));
  g.pending.push({ at: g.tick + Math.round(B.delay * TPS), t: t.id, p: t.p, x, z, r: B.r, dmg: B.dmg * a.dmg, bolt: true });
  g.events.push({ e: 'bolt', id: t.id, x, z, r: B.r, delay: B.delay });
  t.bcd = B.cd;
}
function boltHit(g, t, h) {
  const st = t.id ? asRole(t, 'Olympian') : { pierce: false };
  const hit = pestsNear(g, h.x, h.z, h.r, true);
  for (const e of hit) if (e.hp > 0) onHit(g, t, st, e, h.dmg);
  g.events.push({ e: 'strike', id: t.id, x: h.x, z: h.z, r: h.r, n: hit.length });
}
function blast(g, t, x, z, r, dmg, flyers = true) {
  const hit = pestsNear(g, x, z, r, flyers); for (const e of hit) hurt(g, t, e, dmg, true); return hit;
}
const stun = (e, s, bossS = s * 0.3) => { e.frozeT = Math.max(e.frozeT, isBoss(e) ? bossS : s); };
const slowE = (e, f, s) => { e.slowF = Math.max(e.slowF, f); e.slowT = Math.max(e.slowT, s); };
const P2 = (g, e) => { const [x, z] = epos(g, e); return [Math.round(x * 100) / 100, Math.round(z * 100) / 100]; };

// ---------- Living Toys ----------
// How far out the yo-yo is, `u` (0..1) of the way through its trip: fast off the hand, slowing to a stop at the end of the
// string, then faster and faster back.
export const yoyoOut = (y, u) => { const f = u < 0.5 ? 1 - 2 * u : 2 * u - 1; return y.reach * (1 - f * f); };
function moveYoyos(g) {
  for (const y of g.yoyos) {
    const t = g.towers.find(o => o.id === y.t); if (!t) { y.gone = 1; continue; }   // sold: the yo-yo goes too
    y.k++; y.ps = y.s; y.s = yoyoOut(y, y.k / y.T);
    const st = asRole(t, 'Toy'), Y = ROLES.Toy.yoyo, back = y.k * 2 > y.T, list = back ? y.back : y.out, a = Math.min(y.s, y.ps), b = Math.max(y.s, y.ps);
    for (const e of [...g.enemies]) {
      if (e.hp <= 0 || e.hole || (e.hidden && !y.det) || list.includes(e.id)) continue;
      const [ex, ez] = epos(g, e), dx = ex - y.x, dz = ez - y.z, al = Math.max(a, Math.min(b, dx * y.ux + dz * y.uz));   // nearest point of the stretch it just covered
      if (hyp(dx - y.ux * al, dz - y.uz * al) > (isBoss(e) ? Y.boss : Y.r)) continue;
      list.push(e.id); g.events.push({ e: 'yoHit', id: t.id, to: e.id, x: ex, z: ez, back: back ? 1 : 0 });
      onHit(g, t, st, e, y.dmg);
    }
    if (y.k >= y.T) { y.gone = 1; g.events.push({ e: 'yoBack', id: t.id }); }
  }
  g.yoyos = g.yoyos.filter(y => !y.gone);
}
function brickTick(g, t, st, a, range) {
  const B = st.brick; if (g.phase !== 'wave') return;
  if (t.brc === undefined) t.brc = B.cd * 0.3;
  if (t.brc > 0) { t.brc -= DT * a.rate; return; }
  const all = g.bricks || []; let mine = 0; for (const b of all) if (b.t === t.id) mine++;
  if (mine >= B.max) return;   // ready: the next one goes out as soon as one breaks
  const spots = [];   // anywhere on the path in range, not on top of another brick, not in a wormhole or at the very ends
  for (const p of g.paths) for (let d = 1.2; d < p.total - 0.8; d += 0.25) {
    const [x, z, , w] = posAt(p, d); if (w !== undefined || hyp(x - t.x, z - t.z) > range) continue;
    let free = true; for (const b of all) if (hyp(b.x - x, b.z - z) < 0.85) { free = false; break; }
    if (free) spots.push([x, z]);
  }
  if (!spots.length) { t.brc = 0.5; return; }
  const [x, z] = spots[Math.floor(g.rnd() * spots.length)], id = g.nextId++;
  (g.bricks ||= []).push({ id, t: t.id, p: t.p, x, z, at: g.tick + B.fly, left: B.studs, dmg: B.dmg * a.dmg, lv: t.level, hit: [] });
  g.events.push({ e: 'brick', id: t.id, b: id, x, z }); t.brc = B.cd;
}
function stepBricks(g) {
  const B = ROLES.Toy.brick;
  for (const b of g.bricks) {
    if (g.tick < b.at) continue;
    if (g.tick === b.at) g.events.push({ e: 'brickLand', id: b.t, b: b.id, x: b.x, z: b.z });
    for (const e of pestsNear(g, b.x, b.z, B.r, false)) {
      if (e.hole || e.twist || b.hit.includes(e.id)) continue;
      const t = towerOr(g, b.t, b.p), st = t.id ? asRole(t, 'Toy') : {}, n = Math.min(b.left, isBoss(e) ? B.boss : 1), d = t.id && t.level > b.lv ? Math.max(b.dmg, st.brick.dmg) : b.dmg;   // old bricks get stronger with an upgrade
      b.left -= n; b.hit.push(e.id); g.events.push({ e: 'brickHit', id: b.t, b: b.id, to: e.id, x: b.x, z: b.z, n });
      onHit(g, t, { ...st, pierce: true }, e, d * n);
      if (b.left <= 0) { b.gone = 1; g.events.push({ e: 'brickBreak', id: b.t, b: b.id, x: b.x, z: b.z }); break; }
    }
  }
  g.bricks = g.bricks.filter(b => !b.gone);
}

// ---------- Prismatic Beasts ----------
function moveRays(g) {
  const F = ROLES.Prism.refract, step = F.speed * DT;
  const next = (r, not) => {   // the nearest pest it hasn't hit, else the nearest one it has
    let e = null, bd = 0, old = true;
    for (const o of g.enemies) {
      if (o.hp <= 0 || o.hole || o.id === not || (o.hidden && !r.det)) continue;
      const [x, z] = epos(g, o), d = hyp(x - r.x, z - r.z), was = r.hit.includes(o.id); if (d > F.reach) continue;
      if (!e || (old && !was) || (old === was && d < bd)) { e = o; bd = d; old = was; }
    }
    return e;
  };
  for (const r of g.rays) {
    r.px = r.x; r.pz = r.z; let e = g.enemies.find(o => o.id === r.to && o.hp > 0 && !o.hole);
    if (!e) { e = next(r, 0); if (!e) { r.gone = 1; continue; } r.to = e.id; }
    const [ex, ez] = epos(g, e), dx = ex - r.x, dz = ez - r.z, d = hyp(dx, dz);
    if (d > step) { r.x += dx / d * step; r.z += dz / d * step; continue; }
    r.x = ex; r.z = ez; r.hit.push(e.id); r.n--; const t = towerOr(g, r.t, r.p), st = t.id ? asRole(t, 'Prism') : { pierce: true }, o = r.n > 0 ? next(r, e.id) : null;
    g.events.push({ e: 'rayHit', id: r.t, ray: r.id, to: e.id, x: ex, z: ez, k: r.k, more: !!o });
    onHit(g, t, st, e, r.dmg); r.k++; r.dmg *= F.keep; if (o) r.to = o.id; else r.gone = 1;
  }
  g.rays = g.rays.filter(r => !r.gone);
}
function discoTick(g, t, st, a, range) {
  const D = st.disco; if (t.dcd === undefined) t.dcd = D.cd * 0.3;
  if (t.dcd > 0) { t.dcd -= DT * a.rate; return; }
  const det = st.detect || a.detect; let e = null;   // out to the pest that's furthest along
  for (const o of g.enemies) { if (o.hp <= 0 || o.hole || (o.hidden && !det)) continue; const [x, z] = epos(g, o); if (hyp(x - t.x, z - t.z) <= range && (!e || left(g, o) < left(g, e))) e = o; }
  if (!e) return;
  const id = g.nextId++; (g.discos ||= []).push({ id, t: t.id, p: t.p, x: t.x, z: t.z, px: t.x, pz: t.z, lane: e.lane || 0, d: e.d, on: 0, n: 0, until: g.tick + Math.round(D.life * TPS), next: g.tick + 14, dmg: D.dmg * a.dmg, det: !!det });
  g.events.push({ e: 'disco', id: t.id, o: id }); t.dcd = D.cd;
}
function discoStep(g) {
  const D = ROLES.Prism.disco;
  for (const b of g.discos) {
    b.px = b.x; b.pz = b.z;
    if (g.tick >= b.until) { b.gone = 1; g.events.push({ e: 'discoEnd', id: b.t, o: b.id, x: b.x, z: b.z }); continue; }
    if (b.on) b.d = Math.max(0.5, b.d - D.speed * DT);   // on the path: up it, to meet them
    const [x, z] = posAt(g.paths[b.lane], b.d), dx = x - b.x, dz = z - b.z, d = hyp(dx, dz), step = (b.on ? 1.6 : D.fly) * DT;
    if (d <= step) { b.x = x; b.z = z; b.on = 1; } else { b.x += dx / d * step; b.z += dz / d * step; }
    if (g.tick < b.next) continue; b.next = g.tick + D.gap;
    const near = pestsNear(g, b.x, b.z, D.r, true).filter(e => !e.hole && (!e.hidden || b.det)); if (!near.length) continue;
    const e = near[Math.floor(g.rnd() * near.length)], [ex, ez] = epos(g, e), t = towerOr(g, b.t, b.p);
    g.events.push({ e: 'discoZap', id: b.t, o: b.id, to: e.id, x: ex, z: ez, n: b.n++ });
    onHit(g, t, t.id ? asRole(t, 'Prism') : { pierce: true }, e, b.dmg);
  }
  g.discos = g.discos.filter(b => !b.gone);
}

// ---------- Patients ----------
function patientTick(g, t) {
  const T = ROLES.Patient.turn; if (t.next === undefined) t.next = g.tick + T.first * TPS;
  if (g.tick < t.next) return;
  const pool = g.towers.filter(o => !o.spec.home), o = pool.length ? pool[Math.floor(g.rnd() * pool.length)] : null, role = o ? o.spec.role : t.spec.home;
  t.next = g.tick + (o ? T.every : 1) * TPS;   // nobody to copy yet: look again in a second
  if (!o && t.spec.role === role) return;
  t.spec = { ...t.spec, role };
  // a clean start: nothing half-done from the last tower (what's already flying lands as usual, but its yo-yo goes with it)
  for (const k of ['beam', 'sab', 'bcd', 'ccd', 'hcd', 'brc', 'mcd', 'scd', 'dcd']) delete t[k];
  t.cd = 0.4; if (g.yoyos) g.yoyos = g.yoyos.filter(y => y.t !== t.id);
  g.events.push({ e: 'morph', id: t.id, role, big: ROLES[role].cost >= 1400 });
}

// ---------- Alchemist Creations ----------
function mutTick(g, t, st, a, range) {
  const M = st.mut; if (t.mcd === undefined) t.mcd = M.cd * 0.25;
  if (t.mcd > 0) { t.mcd -= DT * a.rate; return; }
  const det = st.detect || a.detect, taken = new Set((g.shots || []).filter(s => s.syr).map(s => s.to)), c = [];
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.hole || e.mut || (e.hidden && !det) || taken.has(e.id)) continue;
    const [x, z] = epos(g, e); if (hyp(x - t.x, z - t.z) <= range) c.push({ e, x, z, n: 0 });
  }
  if (!c.length) return;
  for (const q of c) for (const o of c) if (hyp(o.x - q.x, o.z - q.z) <= M.r) q.n++;
  c.sort((p, q) => q.n - p.n || left(g, p.e) - left(g, q.e) || p.e.id - q.e.id);
  t.face = Math.atan2(c[0].x - t.x, c[0].z - t.z);
  for (const q of c.slice(0, M.n)) (g.shots ||= []).push({ id: g.nextId++, syr: 1, t: t.id, p: t.p, to: q.e.id, x: t.x, z: t.z, px: t.x, pz: t.z, d0: hyp(q.x - t.x, q.z - t.z), k: M.k * a.dmg, cap: M.cap * a.dmg, det: !!det });
  g.events.push({ e: 'mutThrow', id: t.id }); t.mcd = M.cd;
}
function moveShots(g) {
  const R = ROLES.Alchemist;
  for (const s of g.shots) {
    const step = (s.syr ? R.mut.speed : R.gild.speed) * DT; s.px = s.x; s.pz = s.z;
    let e = g.enemies.find(o => o.id === s.to && o.hp > 0 && !o.hole && !(s.syr && o.mut));
    if (!e) {   // its pest is gone: on to the nearest one
      let bd = 1.8;
      for (const o of g.enemies) {
        if (o.hp <= 0 || o.hole || (o.hidden && !s.det) || (s.syr && o.mut)) continue;
        const [ex, ez] = epos(g, o), d = hyp(ex - s.x, ez - s.z); if (d < bd) { bd = d; e = o; }
      }
      if (!e) { s.gone = 1; continue; }
      s.to = e.id;
    }
    const [ex, ez] = epos(g, e), dx = ex - s.x, dz = ez - s.z, d = hyp(dx, dz);
    if (d > step + 0.15) { s.x += dx / d * step; s.z += dz / d * step; continue; }
    s.gone = 1;
    if (s.syr) { e.mut = { t: s.t, p: s.p, k: s.k, cap: s.cap }; g.events.push({ e: 'mutStick', id: s.t, to: e.id, x: ex, z: ez }); continue; }
    const t = towerOr(g, s.t, s.p), st = t.id ? asRole(t, 'Alchemist') : { pierce: true }, k = s.k * (isBoss(e) ? R.gild.boss : 1);
    g.events.push({ e: 'exHit', id: s.t, to: e.id, x: ex, z: ez, k: s.k });
    onHit(g, t, st, e, s.dmg + Math.min(s.cap, e.hp * k));
  }
  g.shots = g.shots.filter(s => !s.gone);
}
function boomStep(g) {
  const due = g.booms.filter(b => b.at <= g.tick); if (!due.length) return;
  g.booms = g.booms.filter(b => b.at > g.tick);
  for (const b of due) {
    const r = ROLES.Alchemist.mut.r, hit = blast(g, towerOr(g, b.t, b.p), b.x, b.z, r, b.dmg);
    g.events.push({ e: 'mutBoom', id: b.t, x: b.x, z: b.z, r, n: hit.length });
  }
}

// ---------- Disaster Jaegers ----------
export const MISSILE_HIT = 0.28;
function moveMissiles(g) {
  const M = ROLES.Jaeger.missiles, step = M.speed * DT;
  for (const m of g.missiles) {
    if (g.tick < m.at) continue;
    m.px = m.x; m.pz = m.z;
    let e = g.enemies.find(x => x.id === m.to && x.hp > 0 && !x.hole);
    if (!e) {   // its pest is gone: on to the nearest one
      let bd = M.seek;
      for (const x of g.enemies) {
        if (x.hp <= 0 || x.hole || (x.hidden && !m.det)) continue;
        const [ex, ez] = epos(g, x), d = hyp(ex - m.x, ez - m.z); if (d < bd) { bd = d; e = x; }
      }
      if (!e) { m.gone = 1; g.events.push({ e: 'missileHit', id: m.t, m: m.id, x: m.x, z: m.z }); continue; }
      m.to = e.id;
    }
    const [ex, ez] = epos(g, e), dx = ex - m.x, dz = ez - m.z, d = hyp(dx, dz);
    if (d > step + MISSILE_HIT) { m.x += dx / d * step; m.z += dz / d * step; continue; }
    m.gone = 1;
    const t = towerOr(g, m.t, m.p), st = t.id ? asRole(t, 'Jaeger') : { pierce: false };
    g.events.push({ e: 'missileHit', id: m.t, m: m.id, to: e.id, x: ex, z: ez });
    onHit(g, t, st, e, m.dmg);
  }
  g.missiles = g.missiles.filter(m => !m.gone);
}
// The Chain Sabre: slides out for `delay` ticks, then the blade turns one step a tick through its arc, hitting each pest once.
function sabreTick(g, t, st, a) {
  const B = st.sabre, det = st.detect || a.detect, reach = B.reach * a.range;
  if (t.sab) {
    const q = t.sab;
    if (g.tick < q.at) return;
    const w = B.arc * 0.0174532925199 / B.steps, an = q.side * (q.k + 0.5 - B.steps / 2) * w, s = sinS(an), c = cosS(an), ux = q.dx * c + q.dz * s, uz = q.dz * c - q.dx * s, lim = cosS(w * 0.75), ids = [];
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.hole || (e.hidden && !det) || q.hit.includes(e.id)) continue;
      const [ex, ez] = epos(g, e), dx = ex - t.x, dz = ez - t.z, d = hyp(dx, dz);
      if (d > reach || (d > 0.3 && dx * ux + dz * uz < d * lim)) continue;
      q.hit.push(e.id); ids.push(e.id); onHit(g, t, { ...st, pierce: true }, e, q.dmg);
    }
    if (ids.length) g.events.push({ e: 'sabreHit', id: t.id, ids });
    if (++q.k >= B.steps) t.sab = null;
    return;
  }
  if (t.scd === undefined) t.scd = B.cd * 0.4;
  if (t.scd > 0) { t.scd -= DT * a.rate; return; }
  const near = pestsNear(g, t.x, t.z, reach * 0.95).filter(e => !e.hole && (!e.hidden || det)); if (!near.length) return;
  const [x, z] = epos(g, near[0]), L = Math.max(0.01, hyp(x - t.x, z - t.z));
  t.scd = B.cd; t.sside = t.sside === 1 ? -1 : 1; t.face = Math.atan2(x - t.x, z - t.z);
  t.sab = { at: g.tick + B.delay, k: 0, dx: (x - t.x) / L, dz: (z - t.z) / L, side: t.sside, dmg: B.dmg * a.dmg, hit: [] };
  g.events.push({ e: 'sabre', id: t.id, face: t.face, side: t.sside, reach });
}

// Their disasters. STORM[key] starts one (false = nothing to hit); the ones that last live in g.storms and run in stormStep.
const addStorm = (g, t, key, o) => { const s = { id: g.nextId++, key, t: t.id, p: t.p, born: g.tick, ...o }; (g.storms ||= []).push(s); return s; };
const secs = n => Math.round(n * TPS);
const lead = (g, t, r, flyers = true) => pestsNear(g, t.x, t.z, r, flyers)[0];
// how far along each lane's path passes the point (x, z), or null if it doesn't come by
function laneSpots(g, x, z, r) {
  return g.paths.map(p => { let best = null, bd = r; for (let d = 0; d <= p.total; d += 0.1) { const [px, pz] = posAt(p, d), q = hyp(px - x, pz - z); if (q < bd) { bd = q; best = d; } } return best; });
}
export const ST = { avalanche: { speed: 4.5, len: 8, r: 0.95 }, blizzard: { r: 3.8, dur: 7 }, cyclone: { r: 3, dur: 4.5, eye: 1.8 }, drought: { r: 4.2, dur: 8 }, earthquake: { n: 3, gap: 0.8, first: 0.2, dmg: 1 }, flood: { r: 4.4, dur: 4.5 },
  hailstorm: { n: 24, gap: 4, reach: 6, r: 0.7, fall: 0.5 }, heatwave: { r: 4, dur: 6 }, landslide: { dur: 6, r: 1.5 }, sandstorm: { dur: 2.8 }, thunderstorm: { dur: 7.2, gap: 12, reach: 6.5 }, tornado: { speed: 1.8, dur: 4.5, r: 1, cap: 14 },
  tsunami: { dur: 3.6 }, eruption: { n: 12, gap: 4, reach: 6, r: 0.9, pool: 5, first: 0.8 }, wildfire: { dur: 9, burn: 5, jump: 1.3 } };
const STORM = {
  avalanche(g, t, D, R) { const e = lead(g, t, R * 1.6, false); if (!e) return false; const p = g.paths[e.lane || 0], d = Math.min(p.total, e.d + 1.2); addStorm(g, t, 'avalanche', { D, lane: e.lane || 0, d, pd: d, end: Math.max(0, d - ST.avalanche.len), hit: [] }); return true; },
  blizzard(g, t, D) { if (!lead(g, t, ST.blizzard.r)) return false; addStorm(g, t, 'blizzard', { D, x: t.x, z: t.z, r: ST.blizzard.r, until: g.tick + secs(ST.blizzard.dur) }); return true; },
  cyclone(g, t, D, R) {
    const pool = pestsNear(g, t.x, t.z, R * 1.5); if (!pool.length) return false;
    let best = null, bn = -1; for (const e of pool) { const [x, z] = epos(g, e), n = pestsNear(g, x, z, ST.cyclone.r).length; if (n > bn) { bn = n; best = [x, z]; } }
    addStorm(g, t, 'cyclone', { D, x: best[0], z: best[1], r: ST.cyclone.r, until: g.tick + secs(ST.cyclone.dur) }); return true;
  },
  drought(g, t, D) { if (!lead(g, t, ST.drought.r)) return false; addStorm(g, t, 'drought', { D, x: t.x, z: t.z, r: ST.drought.r, lv: t.level, until: g.tick + secs(ST.drought.dur) }); return true; },
  earthquake(g, t, D) { if (!g.enemies.some(e => e.hp > 0 && !e.flying)) return false; addStorm(g, t, 'earthquake', { D, x: t.x, z: t.z, until: g.tick + secs(ST.earthquake.first + ST.earthquake.gap * (ST.earthquake.n - 1)) + 1 }); return true; },
  flood(g, t, D) { if (!lead(g, t, ST.flood.r, false)) return false; addStorm(g, t, 'flood', { D, x: t.x, z: t.z, r: ST.flood.r, until: g.tick + secs(ST.flood.dur) }); return true; },
  hailstorm(g, t, D) { if (!lead(g, t, ST.hailstorm.reach)) return false; addStorm(g, t, 'hailstorm', { D, x: t.x, z: t.z, r: ST.hailstorm.reach, until: g.tick + ST.hailstorm.n * ST.hailstorm.gap }); return true; },
  heatwave(g, t, D) { if (!lead(g, t, ST.heatwave.r)) return false; addStorm(g, t, 'heatwave', { D, x: t.x, z: t.z, r: ST.heatwave.r, until: g.tick + secs(ST.heatwave.dur) }); return true; },
  landslide(g, t, D, R, ev) {   // just ahead of the leading pest
    const e = lead(g, t, R * 1.4, false); if (!e) return false;
    const p = g.paths[e.lane || 0], [x, z] = posAt(p, Math.min(p.total - 0.6, e.d + 0.9)), ds = laneSpots(g, x, z, 0.55).map(d => d == null ? null : d - 0.35);
    addStorm(g, t, 'landslide', { D, x, z, ds, until: g.tick + secs(ST.landslide.dur) });
    for (const o of pestsNear(g, x, z, ST.landslide.r, false)) { hurt(g, t, o, D * 3, true); stun(o, 0.8, 0.2); }
    ev.tx = x; ev.tz = z; return true;
  },
  sandstorm(g, t, D) { if (!g.enemies.some(e => e.hp > 0)) return false; addStorm(g, t, 'sandstorm', { D, x: -1, hit: [], until: g.tick + secs(ST.sandstorm.dur) }); return true; },
  thunderstorm(g, t, D) { if (!lead(g, t, ST.thunderstorm.reach)) return false; addStorm(g, t, 'thunderstorm', { D, x: t.x, z: t.z, r: ST.thunderstorm.reach, until: g.tick + secs(ST.thunderstorm.dur) }); return true; },
  tornado(g, t, D, R) { const e = lead(g, t, R * 1.6); if (!e) return false; const d = Math.min(g.paths[e.lane || 0].total, e.d + 0.5); addStorm(g, t, 'tornado', { D, lane: e.lane || 0, d, pd: d, got: [], until: g.tick + secs(ST.tornado.dur) }); return true; },
  tsunami(g, t, D) { if (!g.enemies.some(e => e.hp > 0 && !e.flying)) return false; addStorm(g, t, 'tsunami', { D, d: 1, hit: [], until: g.tick + secs(ST.tsunami.dur) }); return true; },
  eruption(g, t, D, R, ev) {
    const E = ST.eruption, pool = pestsNear(g, t.x, t.z, E.reach, false); if (!pool.length) return false;
    ev.shots = [];
    for (let i = 0; i < E.n; i++) {   // aimed where the pest will be
      const e = pool[Math.floor(g.rnd() * pool.length)], at = secs(E.first) + i * E.gap, p = g.paths[e.lane || 0], [x, z] = posAt(p, Math.min(p.total, e.d + e.speed * (0.5 + g.rnd() * 0.5) * at * DT));
      g.pending.push({ at: g.tick + at, t: t.id, p: t.p, x, z, r: E.r, dmg: D * 1.2, sky: 'lava', D });
      ev.shots.push([x, z, at * DT]);
    }
    return true;
  },
  wildfire(g, t, D, R) {
    const pool = pestsNear(g, t.x, t.z, R * 1.5).slice(0, 3); if (!pool.length) return false;
    const s = addStorm(g, t, 'wildfire', { D, lit: [], until: g.tick + secs(ST.wildfire.dur) });
    for (const e of pool) { hurt(g, t, e, D * 1.5, true); ignite(g, s, e, null); } return true;
  },
};
function ignite(g, s, e, from) { if (e.hp <= 0) return; s.lit.push(e.id); e.fireT = ST.wildfire.burn; e.fireS = s.id; g.events.push({ e: 'ignite', to: e.id, from }); }
// something falling out of the sky: a hailstone (chills) or a lava bomb (leaves a burning pool)
function skyHit(g, t, h) {
  for (const e of pestsNear(g, h.x, h.z, h.r, h.sky !== 'lava')) { hurt(g, t, e, h.dmg, true); if (h.sky === 'hail') slowE(e, isBoss(e) ? 0.15 : 0.3, 1.5); }
  if (h.sky === 'lava') (g.puddles ||= []).push({ t: t.id, p: t.p, x: h.x, z: h.z, r: h.r, f: 0.1, dps: h.D * 0.25, lava: 1, until: g.tick + secs(ST.eruption.pool) });
  g.events.push({ e: h.sky === 'hail' ? 'hailHit' : 'lavaHit', id: t.id, x: h.x, z: h.z, r: h.r });
}
// Runs every disaster for one tick, before the pests move. Sets e.ss (how much slower) and e.dv (tiles/s it's dragged).
function stormStep(g) {
  const walls = [];
  for (const e of g.enemies) { e.ss = 0; e.dv = 0; }
  for (const s of g.storms) {
    const age = g.tick - s.born, t = towerOr(g, s.t, s.p), D = s.D, pulse = n => age % n === 0, hit = (e, k) => hurt(g, t, e, D * k, true);
    const inside = (flyers = true) => pestsNear(g, s.x, s.z, s.r, flyers).filter(e => !e.hole);
    const slow = (e, f) => { e.ss = Math.max(e.ss, f); };
    let over = s.until !== undefined && g.tick >= s.until;
    switch (s.key) {
      case 'avalanche': {
        const A = ST.avalanche; s.pd = s.d; s.d = Math.max(s.end, s.d - A.speed * DT);
        const [x, z] = posAt(g.paths[s.lane], s.d), ids = [];
        for (const e of pestsNear(g, x, z, A.r, false)) { if (e.hole || e.twist || s.hit.includes(e.id)) continue; s.hit.push(e.id); ids.push(e.id); hit(e, 3); if (!isBoss(e)) e.d = Math.max(0, e.d - 1); stun(e, 2, 0.5); }
        if (ids.length) g.events.push({ e: 'buried', ids });
        over = s.d <= s.end; break;
      }
      case 'blizzard': for (const e of inside()) { slow(e, isBoss(e) ? 0.2 : 0.45); if (pulse(15)) hit(e, 0.3); if (age && pulse(60) && !isBoss(e)) { e.frozeT = Math.max(e.frozeT, 0.8); g.events.push({ e: 'iced', to: e.id }); } } break;
      case 'cyclone':
        for (const e of inside()) {
          if (pulse(10)) hit(e, 0.17);
          if (isBoss(e)) { slow(e, 0.4); continue; }
          const p = g.paths[e.lane || 0], [x, z] = epos(g, e), [ax, az] = posAt(p, Math.min(p.total, e.d + 0.2)), d = hyp(x - s.x, z - s.z);
          slow(e, 1); if (d > 0.3) e.dv = hyp(ax - s.x, az - s.z) < d ? 1.7 : -1.7;
        }
        if (over) { const ids = []; for (const e of pestsNear(g, s.x, s.z, ST.cyclone.eye)) { hit(e, 1.5); stun(e, 0.6, 0.1); ids.push(e.id); } g.events.push({ e: 'cycloneBoom', x: s.x, z: s.z, r: s.r, ids }); }
        break;
      case 'drought': for (const e of inside()) { e.dryT = 0.3; if (pulse(15)) { e.armor = 0; hurt(g, t, e, e.max * (isBoss(e) ? 0.004 : 0.02 + 0.002 * s.lv) + D * 0.12, true); } } break;
      case 'earthquake':
        if (age >= secs(ST.earthquake.first) && (age - secs(ST.earthquake.first)) % secs(ST.earthquake.gap) === 0) { for (const e of g.enemies) if (e.hp > 0 && !e.flying && !e.hole) { hit(e, ST.earthquake.dmg); stun(e, 0.7, 0.15); } g.events.push({ e: 'tremor', id: s.t, x: s.x, z: s.z, n: (age - secs(ST.earthquake.first)) / secs(ST.earthquake.gap) }); }
        break;
      case 'flood': for (const e of inside(false)) { if (isBoss(e)) slow(e, 0.35); else { slow(e, 1); e.dv = -0.75; } if (pulse(15)) hit(e, 0.25); } break;
      case 'hailstorm':
        if (pulse(ST.hailstorm.gap)) {
          const pool = inside(), f = ST.hailstorm.fall; if (!pool.length) break;
          const e = pool[Math.floor(g.rnd() * pool.length)], p = g.paths[e.lane || 0], sp = e.frozeT > 0 ? 0 : e.speed * (e.slowT > 0 ? 1 - e.slowF : 1), [x, z] = posAt(p, Math.min(p.total, e.d + sp * f));
          g.pending.push({ at: g.tick + secs(f), t: s.t, p: s.p, x, z, r: ST.hailstorm.r, dmg: D * 1.1, sky: 'hail' }); g.events.push({ e: 'hailFall', x, z, dur: f });
        }
        break;
      case 'heatwave': {
        const ins = new Set(inside());
        for (const e of g.enemies) if (ins.has(e)) { e.heat = Math.min(5, (e.heat || 0) + DT); if (pulse(10)) hit(e, 0.06 + 0.06 * e.heat); } else if (e.heat > 0) e.heat = Math.max(0, e.heat - 2 * DT);
        break;
      }
      case 'landslide':
        if (over || s.broken) { over = true; for (const e of pestsNear(g, s.x, s.z, ST.landslide.r + 0.3, false)) hit(e, 4); g.events.push({ e: 'wallBreak', x: s.x, z: s.z, r: ST.landslide.r + 0.3 }); } else walls.push(s);
        break;
      case 'sandstorm': {
        s.x = -1 + (g.w + 2) * age / secs(ST.sandstorm.dur);
        for (const e of g.enemies) {
          if (e.hp <= 0 || e.hole || s.hit.includes(e.id)) continue; const [x] = epos(g, e); if (x > s.x || x < s.x - 1.2) continue;
          s.hit.push(e.id); e.hidden = false; if (isBoss(e)) slowE(e, 0.35, 2.5); else e.confT = 2.5; hit(e, 1.6); g.events.push({ e: 'blinded', to: e.id });
        }
        break;
      }
      case 'thunderstorm':
        if (age && pulse(ST.thunderstorm.gap)) {
          const pool = inside(); if (!pool.length) break;
          const e = pool[Math.floor(g.rnd() * pool.length)], [x, z] = epos(g, e), ch = pestsNear(g, x, z, 1.6).filter(o => o !== e).slice(0, 2);
          g.events.push({ e: 'superBolt', x, z, sx: s.x, sz: s.z, ch: ch.map(o => P2(g, o)) }); hit(e, 1.5); for (const o of ch) hit(o, 0.6);
        }
        break;
      case 'tornado': {
        const T = ST.tornado; s.pd = s.d; s.d = Math.max(0, s.d - T.speed * DT); if (s.d <= 0) over = true;
        const [x, z] = posAt(g.paths[s.lane], s.d);
        for (const e of pestsNear(g, x, z, T.r)) {
          if (isBoss(e)) { slow(e, 0.4); if (pulse(10)) hit(e, 0.5); continue; }
          if (e.hole || e.twist || (e.lane || 0) !== s.lane || s.got.length >= T.cap) continue;
          e.twist = s.id; s.got.push(e.id); g.events.push({ e: 'lifted', to: e.id });
        }
        for (const e of g.enemies) if (e.twist === s.id) {
          if (e.hole) { e.twist = 0; continue; }
          e.d = Math.max(0, Math.min(s.d + 0.12 * (s.got.indexOf(e.id) % 5 - 2), g.paths[s.lane].total)); if (pulse(10)) hit(e, 0.45);
          if (over) { e.twist = 0; stun(e, 0.8); }
        }
        if (over) g.events.push({ e: 'twisterEnd', x, z });
        break;
      }
      case 'tsunami': {
        s.d = Math.max(0, 1 - age / secs(ST.tsunami.dur));
        for (const e of g.enemies) {
          if (e.hp <= 0 || e.flying || e.hole || e.twist || s.hit.includes(e.id) || e.d < g.paths[e.lane || 0].total * s.d) continue;
          s.hit.push(e.id); g.events.push({ e: 'swept', to: e.id }); e.d = Math.max(0, e.d - (isBoss(e) ? 0.4 : 2)); slowE(e, isBoss(e) ? 0.15 : 0.35, 3); hit(e, 2.4);
        }
        break;
      }
      case 'wildfire':
        for (const e of [...g.enemies]) {
          if (e.fireS !== s.id || !(e.fireT > 0) || e.hp <= 0) continue;
          if (pulse(8)) { const [x, z] = epos(g, e); for (const o of pestsNear(g, x, z, ST.wildfire.jump)) if (!o.hole && !s.lit.includes(o.id)) ignite(g, s, o, e.id); }
          e.fireT -= DT; if (pulse(5)) hit(e, 1.15 / 6);
        }
        if (over) for (const e of g.enemies) if (e.fireS === s.id) e.fireT = 0;
        break;
    }
    if (over) s.gone = 1;
  }
  g.storms = g.storms.filter(s => !s.gone);
  if (!g.storms.length) for (const e of g.enemies) { e.ss = e.dv = 0; if (e.heat) e.heat = 0; }   // the last one is over: back to normal
  return walls.length ? walls : null;
}

function castAbility(g, t) {
  const key = abilityOf(t.spec); if (!key || t.ab > 0) return false;
  // D: abilities were tuned when a Kaiju hit for half as much (before the beam), so they use half its beam damage
  const A = ABILITIES[key], st = towerStats(t.spec, t.level), D = st.dmg * ABILITY_D, R = st.range;
  const ev = { e: 'ab', key, id: t.id, x: t.x, z: t.z };
  const near = r => pestsNear(g, t.x, t.z, r);
  let ok = true;
  if (key === 'beam') {
    const tgt = near(R * 1.8)[0];
    if (!tgt) ok = false; else {
      const [tx, tz] = epos(g, tgt), dx = tx - t.x, dz = tz - t.z, L = hyp(dx, dz) || 1, ux = dx / L, uz = dz / L, len = 9;
      const hit = [];
      for (const e of g.enemies) {
        if (e.hp <= 0) continue;
        const [ex, ez] = epos(g, e), px = ex - t.x, pz = ez - t.z, along = px * ux + pz * uz;
        if (along < 0 || along > len) continue;
        if (hyp(px - ux * along, pz - uz * along) <= 0.6) hit.push(e);
      }
      for (const e of hit) { hurt(g, t, e, D * 8, true); poisonE(e, D, t); }
      Object.assign(ev, { x2: t.x + ux * len, z2: t.z + uz * len, n: hit.length });
    }
  } else if (key === 'pound') {
    const hit = near(3.2); if (!hit.length) ok = false; else { for (const e of hit) { hurt(g, t, e, D * 3, true); stun(e, 2.5, 0.8); } ev.r = 3.2; }
  } else if (key === 'bolts') {
    const pool = near(R * 2).sort((a, b) => b.hp - a.hp).slice(0, 3);
    if (!pool.length) ok = false; else {
      ev.hits = [];
      for (const e of pool) {
        const [x, z] = epos(g, e), chain = pestsNear(g, x, z, 2).filter(o => o !== e).slice(0, 2);
        ev.hits.push([P2(g, e), chain.map(o => P2(g, o))]);
        hurt(g, t, e, D * 9, true); for (const o of chain) hurt(g, t, o, D * 3, true);
      }
    }
  } else if (key === 'emp') {
    const hit = near(5); if (!hit.length) ok = false; else { for (const e of hit) { slowE(e, 0.6, 5); e.hidden = false; hurt(g, t, e, D * 2, true); } ev.r = 5; }
  } else if (key === 'melt') {
    const hit = near(3.5); if (!hit.length) ok = false; else { for (const e of hit) { e.armor = 0; e.vulnT = 8; hurt(g, t, e, D * 2, true); } ev.r = 3.5; ev.ids = hit.map(e => e.id); }
  } else if (key === 'missiles') {
    const pool = near(R * 2.2); if (!pool.length) ok = false; else {
      ev.shots = [];
      for (let i = 0; i < 12; i++) {
        const e = pool[Math.floor(g.rnd() * pool.length)], [x, z] = P2(g, e), at = g.tick + 6 + i * 3;
        g.pending.push({ at, t: t.id, p: t.p, x, z, r: 0.85, dmg: D * 1.3 });
        ev.shots.push([x, z, (at - g.tick) / TPS]);
      }
    }
  } else if (key === 'dust') {
    g.buffs.push({ x: t.x, z: t.z, r: 4.5, rate: 1.8, dmg: 1.3, detect: true, until: g.tick + 12 * TPS }); ev.r = 4.5; ev.dur = 12;
  } else if (key === 'dive') {
    const pool = near(R * 2.5), tgt = pool.filter(e => e.flying).sort((a, b) => b.hp - a.hp)[0] || pool.sort((a, b) => b.hp - a.hp)[0];
    if (!tgt) ok = false; else {
      const [x, z] = P2(g, tgt);
      hurt(g, t, tgt, D * (tgt.flying ? 20 : 10), true);
      for (const e of pestsNear(g, x, z, 1.3)) if (e !== tgt) hurt(g, t, e, D * (e.flying ? 6 : 3), true);
      Object.assign(ev, { tx: x, tz: z });
    }
  } else if (key === 'saw') {
    let cur = near(R * 1.6)[0];
    if (!cur) ok = false; else {
      const done = new Set(), path = []; let dmg = D * 6;
      for (let i = 0; i < 7 && cur; i++) {
        done.add(cur); path.push(P2(g, cur)); hurt(g, t, cur, dmg, true); dmg *= 0.85;
        const [x, z] = epos(g, cur);
        cur = g.enemies.filter(o => o.hp > 0 && !done.has(o)).map(o => [o, hyp(...sub(epos(g, o), x, z))]).filter(a => a[1] <= 2.2).sort((a, b) => a[1] - b[1])[0]?.[0];
      }
      ev.path = path;
    }
  } else if (key === 'grab') {
    const pool = near(R * 1.8).slice(0, 6);
    if (!pool.length) ok = false; else {
      ev.from = []; ev.to = [];
      for (const e of pool) {
        ev.from.push(P2(g, e));
        e.d = Math.max(0, e.d - (isBoss(e) ? 1.6 : 4)); e.pd = e.d; stun(e, 1, 0.3); hurt(g, t, e, D * 2, true);
        ev.to.push(P2(g, e));
      }
    }
  } else if (key === 'wave') {
    const hit = near(4.5); if (!hit.length) ok = false; else {
      for (const e of hit) { if (!isBoss(e)) { e.d = Math.max(0, e.d - 2.2); e.pd = e.d; } slowE(e, 0.5, 3); hurt(g, t, e, D * 3, true); }
      ev.r = 4.5;
    }
  } else if (key === 'rampage') {
    t.rageT = 10 * TPS; ev.dur = 10;
  } else if (key === 'swallow') {
    const pool = near(R * 1.5); if (!pool.length) ok = false; else {
      const small = pool.filter(e => !isBoss(e)).sort((a, b) => b.hp - a.hp).slice(0, 7), bosses = pool.filter(isBoss);
      ev.eaten = small.map(e => P2(g, e));
      for (const e of small) { if (e.hp <= 0) continue; e.hp = 0; kill(g, e, t); }
      for (const e of bosses) hurt(g, t, e, D * 16, true);
    }
  } else if (key === 'ice') {
    const tgt = near(R * 1.5)[0];
    if (!tgt) ok = false; else {
      const [tx, tz] = epos(g, tgt), dx = tx - t.x, dz = tz - t.z, L = hyp(dx, dz) || 1, ux = dx / L, uz = dz / L;
      ev.ids = [];
      for (const e of g.enemies) {
        if (e.hp <= 0) continue;
        const [ex, ez] = epos(g, e), px = ex - t.x, pz = ez - t.z, dist = hyp(px, pz);
        if (dist > 5.5 || (dist > 0.3 && (px * ux + pz * uz) / dist < 0.8)) continue;   // about a 37° half-angle cone
        stun(e, 3, 1); hurt(g, t, e, D * 3, true); ev.ids.push(e.id);
      }
      Object.assign(ev, { dx: ux, dz: uz, len: 5.5 });
    }
  } else if (key === 'roar') {
    const hit = near(5); if (!hit.length) ok = false; else { for (const e of hit) { hurt(g, t, e, isBoss(e) ? D * 12 : D * 3, true); if (isBoss(e)) slowE(e, 0.35, 2.5); } ev.r = 5; }
  } else if (key === 'gear5') {
    // Lands on the biggest crowd near the Kaiju (or on the Kaiju itself), hits hard everywhere around it, and the whole map bounces.
    const pool = near(R * 2.5);
    let cx = t.x, cz = t.z, best = -1;
    for (const e of pool) { const [x, z] = epos(g, e), n = pestsNear(g, x, z, 2.5).length; if (n > best) { best = n; cx = x; cz = z; } }
    blast(g, t, cx, cz, 5, D * 5);
    for (const e of g.enemies) if (e.hp > 0) { stun(e, 1, 0.3); hurt(g, t, e, D * 0.4, true); }
    g.buffs.push({ all: true, dmg: 1.3, rate: 1.25, until: g.tick + 10 * TPS });
    Object.assign(ev, { tx: Math.round(cx * 100) / 100, tz: Math.round(cz * 100) / 100, r: 5, dur: 10 });
  }
  else if (STORM[key]) ok = STORM[key](g, t, D, R, ev);
  if (!ok) { g.events.push({ e: 'abfail', id: t.id }); return false; }
  t.ab = A.cd * TPS;
  g.events.push(ev);
  return true;
}
