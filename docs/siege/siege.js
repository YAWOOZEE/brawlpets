// Pet Siege: setup screen, 3D view and HUD. The game rules live in sim.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flapMaterial, wingAngle, bodyLift, FLAP } from './flap.js?v=5';
import * as S from './sim.js?v=126';
import { Lobby, Lockstep, listLobbies, sweepLobbies, encodeLoadout, decodeLoadout } from './net.js?v=4';
import { initJaeger } from './jaeger.js?v=2';
import { initToy } from './toy.js?v=2';
import { initAlchemy } from './alchemy.js?v=2';
import { initPatient } from './patient.js?v=1';
import { initPrism } from './prism.js?v=1';
import { THEMES } from './themes.js?v=11';
import { play as sfx, cycleSfx, sfxLevel, setSfxSpeed } from './sfx.js?v=14';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const thumb = id => `art/pets/sm/${encodeURIComponent(id)}.png`;
const LOADOUT_N = 6;   // pets in a loadout
let ME = 'Y';   // your player id in the game: your tag key once Brawl Pets says who you are ('Y' in practice without it)

// ---------- data ----------
let PETS = [], BYID = {}, MODELS = new Set(), CLASSES = {}, RIVALS = [], COINCFG = null;
const KIND_ROLE = { artist: 'Artist', candy: 'Candy', fruit: 'Farm', plush: 'Summoner', olympian: 'Olympian', event: 'Festive', kaiju: 'Kaiju', gem: 'Fossil', titan: 'Titan', jaeger: 'Jaeger', toy: 'Toy', alchemy: 'Alchemist', patient: 'Patient', prism: 'Prism' };
const BRAWLER_ROLES = ['Damage Dealer', 'Tank', 'Marksman', 'Artillery', 'Controller', 'Assassin', 'Support'];
const KIND_COLOR = { brawler: 0x4dc3ff, artist: 0xb07bff, candy: 0xff6fb5, fruit: 0xffb02e, plush: 0x3fd6c6, olympian: 0xf5c542, event: 0xff4d5e, kaiju: 0x3dff9a, sin: 0xd4145a, titan: 0x7b8cff, gem: 0x3ee0d0, jaeger: 0xff8a3d, toy: 0x3d6bff, patient: 0x3ddcb0, alchemy: 0xc77a2e, prism: 0xe6a8ff };
// Pets that can be placed on water. Brawler pets: the brawlers whose trait lets them move over
// water in Brawl Stars. Kaiju: the ones that swim. Candy and Christmas: characters who swim.
// Artist pets never swim.
const SWIM_BRAWLERS = new Set(['Eve', 'Angelo', 'Juju', 'Shade', 'Alli']);
const SWIM_PETS = new Set(['whitebeard-godzilla', 'luffy-king-kong', 'shanks-destroyah', 'sanji-scylla', 'nami-tiamat',
  'nemo-gummy', 'donald-duck-lemon-drop', 'skipper-peppermint', 'private-cookies-and-cream', 'kowalski-licorice-allsort', 'rico-chocolate-truffle',
  'donatello-grape-taffy', 'leonardo-rock-candy', 'raphael-cherry-gummy', 'michelangelo-lollipop', 'fall-guys-narwhal']);
const canSwim = pet => !!pet && pet.kind !== 'artist' && (SWIM_PETS.has(pet.id) || (pet.kind === 'brawler' && SWIM_BRAWLERS.has(pet.baseName)));
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
// Deadly Sins each get their own role
const PET_ROLE = { sloth: 'Sloth', envy: 'Envy', greed: 'Greed' };
function roleOf(pet) {
  if (PET_ROLE[pet.id]) return PET_ROLE[pet.id];
  if (KIND_ROLE[pet.kind]) return KIND_ROLE[pet.kind];
  const c = CLASSES[String(pet.baseName || '').toUpperCase()];
  return BRAWLER_ROLES.includes(c) ? c : BRAWLER_ROLES[hash(pet.id) % BRAWLER_ROLES.length];
}

async function loadData() {
  const j = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [roster, models, classes, game, cfg] = await Promise.all([j('roster.json'), j('art/models/index.json'), j('siege/classes.json'), j('state/game.json'), j('config.json')]);
  COINCFG = cfg?.coins || null;
  PETS = roster?.pets || []; PETS.forEach(p => BYID[p.id] = p); ARTISTS = roster?.artists || {};
  MODELS = new Set(models || []); CLASSES = classes || {};
  // Rivals who beat us most: their brawler pets become bosses.
  RIVALS = (game?.bosses || []).filter(b => b.type === 'rival').sort((a, b) => (b.facts?.beatUs || 0) - (a.facts?.beatUs || 0)).map(b => b.key);
}
// Every boss wave is a different pet the team owns (with a 3D model), wearing that pet's own finish and size,
// shuffled by the game seed so both co-op players see the same bosses. Looks only, the boss's stats don't depend on it.
function pickBosses(seed, count) {
  const pool = (BP?.teamPetSpecs ? BP.teamPetSpecs() : (BP?.teamPets ? BP.teamPets() : []).map(id => ({ id }))).filter(p => MODELS.has(p.id));
  if (!pool.length) { const one = pickBossPet(); return one ? [{ id: one }] : []; }
  const rnd = S.makeRng(seed ^ 0x5eed), deck = pool.slice();
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return Array.from({ length: Math.max(1, count) }, (_, i) => deck[i % deck.length]);
}
const BOSS_SIZE = { Huge: 1.2, Tiny: 0.75, Titanic: 1.45, Mini: 0.6 };
const bossName = bp => bp && BYID[bp.id] ? [bp.finish, bp.size, BYID[bp.id].name].filter(Boolean).join(' ') : 'Pest King';
const bossPetFor = wave => BOSSES.length ? BOSSES[Math.max(0, Math.floor(wave / 10) - 1) % BOSSES.length] : null;
function pickBossPet() {
  for (const key of RIVALS) {
    const p = PETS.find(x => x.kind === 'brawler' && x.base === key && MODELS.has(x.id));
    if (p) return p.id;
  }
  const withModel = PETS.filter(p => p.kind === 'brawler' && MODELS.has(p.id));
  return withModel.length ? withModel[hash(String(RIVALS[0] || 'x')) % withModel.length].id : null;
}

const ROLE_DESC = {
  'Damage Dealer': 'Steady single-target shots. A good all-rounder.',
  Tank: 'Stomps every pest around it at once. Short range, and it can\'t hit flying pests.',
  Marksman: 'The longest range of any pet, with big hits that ignore armor. Sees hidden pests from the start, but fires slowly.',
  Artillery: 'Lobs big shells high over the path that explode where they land, hitting a whole group. Can\'t hit flying pests.',
  Controller: 'Weak hits that slow pests down a lot, so other pets get more time.',
  Assassin: 'Very fast hits at short range. Shreds anything that walks past.',
  Support: 'Boosts the damage and range of pets near it. Barely attacks itself.',
  Artist: 'Plays nonstop: big range, steady damage to every pest in range, and boosts the attack speed of pets near it.',
  Candy: 'Lobs a bottle of magic syrup that bursts into a huge splash, leaving a purple residue that slows and hurts every pest walking on it.',
  Olympian: 'Shoots big peas that hit one pest hard. Every few seconds it calls a bolt of lightning down from the sky onto the biggest crowd in its long reach, hitting every pest under it, flyers too.',
  Fossil: 'Rakes everything in a cone in front of it with fast claw swipes. Every so often a huge crystal of its gem bursts out of the ground under a pest, knocking pests back. The crystal stays on the path, blocking pests like a walker that never moves, and when it breaks it shatters into shards that hit every pest around.',
  Titan: 'Hurls a huge, slow cosmic ball that homes in on one pest. The pest swallows it and is eaten from the inside for big damage over a few seconds, frozen in place (bosses keep walking). Every so often it opens a black hole over its target that sucks in up to 10 pests, then bursts, hurting them all and dropping them back down the path behind where they were.',
  Sloth: 'Blows a big, slow dreamy bubble that drifts after a pest and pops on it. The pest it hits falls fast asleep and gets hurt in its dreams (bosses stay awake and only slow down a little), and the pop makes pests around it drowsy. Passive: a sleepy aura that slows every pest near it.',
  Envy: 'Spits a thick cloud of poison that rolls out in a wide cone and hangs there, choking every pest inside it, armor or not. Passive: an envious aura that makes every pest near it take more damage from all attacks, yours and your teammate\'s.',
  Greed: 'Blasts rows of gold coins in a cone. Each coin stops at the first pest it hits, so the closer the pest, the more coins land and the harder it hurts. Passive: a golden aura that makes every pest that dies inside it pay out extra cash, whoever pops it.',
  Prism: 'Light Refraction: shoots a bolt of light that ricochets from pest to pest, changing color with every bounce. Prismatic Orb: launches a slow rainbow mirror ball that floats up the path and keeps firing little lasers at every pest nearby. Light goes straight through armor.',
  Patient: `An unstable test subject: every ${S.ROLES.Patient.turn.every} seconds it turns into another tower on the map, completely at random, and fights as that tower at its own level. It always looks like itself; the bubble over its head shows what it is right now.`,
  Alchemist: 'Equivalent Exchange: fires golden energy that turns part of the health a pest has left into damage, armor or not, so it hits the toughest pests hardest. Mutagen: injects pests with unstable chemicals. When an injected pest dies, it explodes and hurts everything around it, and one blast can set off the next.',
  Toy: 'Throws a big yo-yo at its target that flies out like a boomerang and snaps back, hitting every pest on its line both ways. Every few seconds it also tosses a big building brick onto the path: pests that step on it get hurt, armor or not, until all its studs are knocked off.',
  Jaeger: 'Fires salvos of homing missiles, each at a random pest in range. Every few seconds its Chain Sabre slides out and sweeps through everything around it in a wide arc, armor or not. Plus its own natural disaster as a special ability.',
  Festive: 'Sends out a freezing ring that stops every pest around it for a moment.',
  Kaiju: 'Breathes a beam that burns its target, everything around it and every pest in its path, ignoring armor. Plus a special ability. Very expensive. Bring several different Kaiju and place one of each.',
  Summoner: 'Never attacks. Sends little walkers out of your hut, back down the path. A walker hits the first pest it touches for all its health and loses the pest\'s health; if it survives it keeps going. Upgrades send more, more often, and tougher ones. Walkers can\'t reach flyers.',
  Farm: 'Never attacks. Every wave it grows cash for you, more with each upgrade. Build them early so they pay off.',
};
const KIND_NAME = { brawler: 'Brawler pet', artist: 'Artist pet', candy: 'Candy hybrid', fruit: 'Fruit hybrid', plush: 'Horror plushie', olympian: 'Olympian', event: 'Christmas pet', kaiju: 'Kaiju', sin: 'Deadly Sin', titan: 'Space Titan', gem: 'Gem Fossil', jaeger: 'Disaster Jaeger', toy: 'Living Toy', patient: 'Patient', alchemy: 'Alchemist Creation', prism: 'Prismatic Beast' };
let mvLoading = null;
function loadModelViewer() {
  if (!mvLoading) mvLoading = new Promise(res => { const sc = document.createElement('script'); sc.type = 'module'; sc.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/4.1.0/model-viewer.min.js'; sc.onload = res; sc.onerror = res; document.head.appendChild(sc); });
  return mvLoading;
}
// Farms: what one makes each wave, and what finishes and sizes do for it (they don't attack, so the usual notes don't apply)
const FARM_SIZE = { Huge: '+25% cash per drop, costs 20% more', Tiny: '+25% cash per drop', Titanic: '+50% cash per drop, costs 40% more', Mini: '+50% cash per drop' };
// Summoners: how many walkers, how often, and how much health each has (= the damage it can deal)
const finNote = spec => (S.ROLES[spec.role]?.kind === 'summon' && S.W_NOTE[spec.finish]) || (spec.finish === 'Toxic' && S.ROLES[spec.role]?.fin?.toxic ? `Hits poison: ${Math.round(30 * S.ROLES[spec.role].fin.toxic)}% of the hit every second for 3s (${Math.round(90 * S.ROLES[spec.role].fin.toxic)}% more in all)` : S.FINISHES[spec.finish].note);
const sizeNote = spec => (S.ROLES[spec.role]?.kind === 'summon' && S.W_SIZE[spec.size]) || S.SIZES[spec.size].note + (S.ROLES[spec.role]?.aura && S.AURA_SIZE[spec.size] ? `, boost ${Math.round((S.AURA_SIZE[spec.size] - 1) * 100)}% stronger` : '');
const summonLine = (spec, lv) => { const st = S.towerStats(spec, lv); return `${S.SUMMON_N(lv)} × ${fmt(S.walkerHp(spec, lv))} hp every ${(1 / st.rate).toFixed(1)}s`; };
const ringR = (spec, lv) => { const k = S.ROLES[spec.role].kind; return k === 'summon' || (k === 'farm' && !S.FARM_PING.has(spec.finish)) ? 0.6 : S.towerStats(spec, lv).range; };
const farmLine = (spec, lv) => { const c = S.farmCash(spec, lv), n = S.farmDrops(spec, lv); return `$${c} × ${n} = $${c * n}`; };
const farmVar = spec => [spec.finish && `<li><b>${spec.finish}</b> ${S.FARM_NOTE[spec.finish]}</li>`, spec.size && `<li><b>${spec.size}</b> ${FARM_SIZE[spec.size]}</li>`].filter(Boolean).join('');
function effectsList(spec, st) {
  const R = S.ROLES[spec.role];
  if (R.kind === 'summon') return ['🧸 Sends walkers out of your hut', summonLine(spec, 0), 'Walkers hit hidden pests, not flyers', 'Finishes work on walker hits', `Up to ${S.SLOT_LIMIT} per game`];
  if (R.kind === 'farm') return ['🌾 Makes cash every wave', 'Never attacks', 'Boosted by Support and Artist pets', `Up to ${S.SLOT_LIMIT} per game`];
  return [st.turn ? `🎲 Turns into a random tower on the map every ${st.turn.every}s` : '', st.turn ? `🔬 Copies are at its own level; towers over $${st.turn.full} come out weaker` : '', st.refract ? `🔷 Light Refraction: each bolt hits ${st.refract.n} times, bouncing between pests up to ${st.refract.reach} tiles apart` : '', st.disco ? `🪩 Prismatic Orb: every ${st.disco.cd.toFixed(0)}s, floats up the path for ${st.disco.life}s firing ${(S.TPS / st.disco.gap).toFixed(1)} lasers a second` : '', st.gild ? `🪙 Equivalent Exchange: each hit also takes ${Math.round(st.gild.k * 100)}% of the health a pest has left (bosses ${(st.gild.k * st.gild.boss * 100).toFixed(1)}%), up to ${fmt(st.gild.cap)}, ignoring armor` : '', st.mut ? `🧬 Mutagen: injects ${st.mut.n} pests every ${st.mut.cd.toFixed(0)}s; they explode when they die for ${Math.round(st.mut.k * 100)}% of their max health, up to ${fmt(st.mut.cap)}` : '', st.yoyo ? '🪀 Big yo-yo: hits every pest on its way out, and again on its way back' : '', st.brick ? `🧱 Brick traps: tosses one on the path every ${st.brick.cd.toFixed(0)}s, each hurts ${st.brick.studs} pests that step on it` : '', st.missiles ? `🚀 ${st.missiles.n} homing missiles a salvo, each at a random pest` : '', st.sabre ? `⚔️ Chain Sabre: a wide sword sweep every ${st.sabre.cd.toFixed(0)}s that ignores armor` : '', R.kind === 'coins' ? '🔸 Coin blast: rows of coins in a cone, each stops at the first pest it hits' : '', st.gold ? `💰 Golden aura: pests that die within ${st.gold.r.toFixed(1)} tiles pay ${Math.round(st.gold.k * 100)}% more cash` : '', R.kind === 'spray' ? '☁️ Poison cloud: a wide cone that hangs in the air and hurts every pest inside, again and again' : '', st.envy ? `👁️ Envious aura: pests within ${st.envy.r.toFixed(1)} tiles take ${Math.round(st.envy.k * 100)}% more damage from everything` : '', R.kind === 'bubble' ? '🫧 Slow dream bubble: puts the pest it pops on to sleep, and it takes damage in its dreams' : '', st.drowse ? `💤 Sleepy aura: slows every pest within ${st.drowse.r.toFixed(1)} tiles by ${Math.round(st.drowse.slow * 100)}%` : '', R.kind === 'orb' ? '🪐 Homing cosmic ball: big damage over time, holds the pest still' : '', st.hole ? `🕳️ Black hole every ${st.hole.cd.toFixed(0)}s: sucks in up to ${st.hole.cap} pests, then bursts` : '', R.kind === 'claw' ? 'Claw swipes hit every pest in a cone' : '', st.crystal ? `💎 Crystal every ${st.crystal.cd.toFixed(0)}s: knockback, blocks, shatters` : '', R.kind === 'splash' ? 'Splash damage' : '', R.kind === 'stomp' ? 'Hits everything in range' : '', R.kind === 'music' ? 'Constant damage (per second) to every pest in range' : '', st.slow ? 'Slows pests' : '', st.residue ? 'Leaves a residue that slows and hurts' : '', st.freeze ? 'Freezes pests' : '', st.bolt ? `⚡ Calls lightning every ${st.bolt.cd.toFixed(1)}s` : '',
    st.aura ? 'Boosts nearby pets' : '', R.ground ? "Can't hit flying pests" : '', st.pierce ? 'Ignores armor' : '',
    R.detect || spec.finish === 'Shadow' || spec.finish === 'Cosmic' ? 'Sees hidden pests' : 'Sees hidden pests from level 2', R.limit ? 'Only 1 of this Kaiju per game' : `Up to ${S.SLOT_LIMIT} per game`,
    spec.swim ? '🌊 Swimmer: can be placed on water and lava' : ''].filter(Boolean);
}

// "How it works" on the pet card: every number the game uses for this pet's attack, finish, size, boosts and ability,
// at level 1 and fully upgraded (→). Kept next to effectsList so the wording matches the sim.
function howItWorks(spec, st, mx) {
  const R = S.ROLES[spec.role], k = R.kind, f = spec.finish, L = [], two = (a, b, u = '') => a === b ? `${a}${u}` : `${a} → ${b}${u}`;
  const d0 = st.dmg, d1 = mx.dmg, dps0 = d0 * st.rate, dps1 = d1 * mx.rate, armor = st.pierce ? 'ignores armor' : 'armor blocks some of each hit (never more than 75%)';
  const hit = (a, b) => two(fmt(a), fmt(b));
  if (k === 'farm' || k === 'summon') {
    if (k === 'farm') L.push(`Each wave: ${farmLine(spec, 0)} → ${farmLine(spec, S.maxLevel(spec))} (drops come one by one once the wave starts)`, 'Support pets near it add cash per drop, Artists near it add more drops');
    else L.push(`Walkers: ${summonLine(spec, 0)} → ${summonLine(spec, S.maxLevel(spec))}`, "A walker hits the first pest it meets for all its health, loses that pest's health, and keeps going if it survives", "Walkers ignore flyers but hit hidden pests");
  } else if (k === 'music') {
    L.push(`Plays nonstop: ${hit(dps0, dps1)} damage per second to every pest within ${two(st.range.toFixed(1), mx.range.toFixed(1), ' tiles')}`);
    L.push(`70% of it is steady damage every moment; the other 30% lands once a beat (every ${(1 / st.rate).toFixed(1)}s) as a hit on each pest, and that's what triggers the finish`);
  } else {
    const how = {
      orb: `Throws a cosmic ball every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')} that flies ${st.orb?.speed} tiles/s and homes in on one pest (if it dies first, the ball turns to the nearest other pest). The pest absorbs it: ${hit(d0, d1)} over ${st.orb?.hold}s in ${st.orb?.pulses} pulses (finishes apply to each), and it can't move meanwhile (bosses can). It aims for pests no other ball is already after`,
      bubble: !st.sleep ? '' : `Blows a dream bubble every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')} that drifts ${st.bubble?.speed} tiles/s after one pest (if it dies first, the bubble turns to the nearest other pest). It pops on it for ${hit(d0, d1)}, and the pest falls asleep for ${st.sleep?.dur}s (bosses stay awake: only ${Math.round(st.sleep?.boss[0] * 100)}% slower for ${st.sleep?.boss[1]}s, no stacking) and takes ${hit(st.sleep?.dream, mx.sleep?.dream)} more in its dreams over ${st.sleep?.dur}s in ${st.sleep?.pulses} pulses, ignoring armor. The pop also hits pests within ${st.bubble?.pop} tiles for ${Math.round(st.bubble?.popK * 100)}% and makes them drowsy (${Math.round(st.bubble?.drowsy[0] * 100)}% slower for ${st.bubble?.drowsy[1]}s). It aims for pests that aren't asleep yet`,
      spray: !st.spray ? '' : `Sprays a poison cloud every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')}: a ${st.spray.cone}° cone toward the target that rolls out to ${two((st.range + st.spray.over).toFixed(1), (mx.range + st.spray.over).toFixed(1), ' tiles')} and hangs there for ${st.spray.dur}s. A pest that stays in it the whole time takes ${hit(d0, d1)}, in ${st.spray.pulses} pulses of ${hit(d0 / st.spray.pulses, d1 / st.spray.pulses)} (finishes apply to each). Hits every pest inside, flyers too, and clouds stack`,
      coins: !st.coins ? '' : (n => `Blasts ${n} coins every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')}: ${st.coins.rows} rows, one right after another, fanned over a ${st.coins.cone}° cone toward the target. Each coin hits the first pest it touches for ${hit(d0 / n, d1 / n)} and stops there (finishes apply to each), so a pest up close takes most of the ${hit(d0, d1)} and one far away only some of it (${hit(dps0, dps1)} per second if every coin lands). Coins fly ${two((st.range + st.coins.over).toFixed(1), (mx.range + st.coins.over).toFixed(1), ' tiles')} and hit flyers too`)(S.coinCount(st.coins)),
      missiles: !st.missiles ? '' : `Fires ${st.missiles.n} missiles every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')}, one after another, each at a random pest in range (all different while there are enough). Each hits only its own pest for ${hit(d0 / st.missiles.n, d1 / st.missiles.n)}, finishes included: ${hit(d0, d1)} a salvo, ${hit(dps0, dps1)} per second. If its pest pops first, a missile turns to the nearest one within ${st.missiles.seek} tiles. Hits flyers too`,
      refract: !st.refract ? '' : `Shoots one bolt of light every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')} that hits ${two(st.refract.n, mx.refract.n)} times. The first hit deals ${hit(d0, d1)}, and every bounce ${Math.round((1 - st.refract.keep) * 100)}% less than the one before. It jumps to the nearest pest within ${st.refract.reach} tiles that it hasn't hit yet, or back to one it has if there's nobody new. A pest all alone gets hit once. Finishes apply to every hit. Hits flyers too`,
      exchange: !st.gild ? '' : `Fires one homing orb of golden energy every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')} at its target. It deals ${hit(d0, d1)} plus ${two(Math.round(st.gild.k * 100), Math.round(mx.gild.k * 100), '%')} of the health the pest has left, ignoring armor. A boss loses ${two((st.gild.k * st.gild.boss * 100).toFixed(1), (mx.gild.k * st.gild.boss * 100).toFixed(1), '%')} instead. That share is never more than ${hit(st.gild.cap, mx.gild.cap)} a hit. Finishes apply to the whole hit. If its pest dies first, the orb turns to one close by. Hits flyers too`,
      yoyo: !st.yoyo ? '' : `Throws one big yo-yo every ${two((1 / st.rate).toFixed(1), (1 / mx.rate).toFixed(1), 's')} in a straight line toward the target. It flies out ${two((st.range + st.yoyo.over).toFixed(1), (mx.range + st.yoyo.over).toFixed(1), ' tiles')} and comes back, hitting every pest it touches for ${hit(d0, d1)} each way: ${hit(d0 * 2, d1 * 2)} a throw to a pest it catches twice (${hit(dps0 * 2, dps1 * 2)} per second). Finishes apply to each hit. Hits flyers too`,
      claw: `Claw swipes at the target: ${hit(d0, d1)} to every pest in a ${st.cone}° cone toward it (within range), ${two(st.rate.toFixed(2), mx.rate.toFixed(2), '/s')} (${hit(dps0, dps1)} per second to each)`,
      single: `Shoots one pest at a time: ${hit(d0, d1)} per hit, ${two(st.rate.toFixed(2), mx.rate.toFixed(2), '/s')} (${hit(dps0, dps1)} per second)`,
      stomp: `Stomps every pest within ${two(st.range.toFixed(1), mx.range.toFixed(1), ' tiles')} at once: ${hit(d0, d1)} each, every ${(1 / st.rate).toFixed(1)}s`,
      pulse: `Freezing ring every ${(1 / st.rate).toFixed(1)}s: ${hit(d0, d1)} to every pest within ${two(st.range.toFixed(1), mx.range.toFixed(1), ' tiles')}, and freezes them for ${st.freeze}s (not bosses)`,
      splash: R.beam ? `Breath beam for ${R.beam}s, ${hit(d0, d1)} in all: the target takes 100%, pests within ${st.splash} tiles of it 70%, pests along the beam 50%`
        : `${R.lob ? `Lobs a ${spec.role === 'Candy' ? 'syrup bottle' : 'shell'} that lands ${R.lob}s later where the pest will be` : 'Hits a pest'}: ${hit(d0, d1)} to the pest it lands on, 70% to every other pest within ${st.splash} tiles`,
    }[k];
    if (how) L.push(how + (k === 'splash' ? `, every ${(1 / st.rate).toFixed(1)}s` : ''));
    if (k !== 'single' && k !== 'music' && k !== 'claw' && k !== 'orb' && k !== 'bubble' && k !== 'spray' && k !== 'coins' && k !== 'missiles' && k !== 'yoyo' && k !== 'exchange' && k !== 'refract') L.push(`About ${hit(dps0, dps1)} damage per second to each pest it reaches`);
    L.push(`Range ${two(st.range.toFixed(1), mx.range.toFixed(1), ' tiles')} (a circle round the pet) · ${armor}`);
    if (R.ground) L.push("Can't hit flying pests");
  }
  if (st.envy) { const v = st.envy, v1 = mx.envy; L.push(`👁️ Envious aura (always on): every pest within ${two(v.r.toFixed(1), v1.r.toFixed(1), ' tiles')} takes ${two(Math.round(v.k * 100), Math.round(v1.k * 100), '%')} more damage from everything: every pet, ability and finish, bosses included. Several Envy auras don't stack, the strongest one counts`); }
  if (st.gold) { const v = st.gold, v1 = mx.gold; L.push(`💰 Golden aura (always on): every pest that dies within ${two(v.r.toFixed(1), v1.r.toFixed(1), ' tiles')} pays ${two(Math.round(v.k * 100), Math.round(v1.k * 100), '%')} more cash, whichever pet popped it. Kill cash goes to every player, so your teammate gets the extra too. Several Greed auras don't stack, the strongest one counts`); }
  if (st.drowse) { const d = st.drowse, d1 = mx.drowse; L.push(`💤 Sleepy aura (always on): every pest within ${two(d.r.toFixed(1), d1.r.toFixed(1), ' tiles')} moves ${two(Math.round(d.slow * 100), Math.round(d1.slow * 100), '%')} slower (bosses half that), flyers and hidden pests too. Stacks with other slows`); }
  if (st.hole) { const h = st.hole, h1 = mx.hole; L.push(`🕳️ Black hole every ${two(h.cd.toFixed(1), h1.cd.toFixed(1), 's')} over the pest it's targeting: for ${h.dur}s it sucks in every pest within ${h.r} tiles (not bosses), up to ${h.cap}. Then, or as soon as it's full, it bursts: ${hit(h.boom, h1.boom)} to every pest it held and every pest within ${h.r} tiles, ignoring armor. The ones it held drop back onto the path ${h.drop[0]}–${h.drop[1]} tiles behind where they were, dazed for ${h.daze}s`); }
  if (st.turn) {
    const pw = q => Math.round(S.copyPower(q) * 100), dear = S.ROLE_NAMES.filter(q => S.ROLES[q].cost > st.turn.full && q !== 'Patient').sort((a, b) => S.ROLES[a].cost - S.ROLES[b].cost);
    L.unshift(`🎲 ${st.turn.first}s after you place it, and every ${st.turn.every}s after that, it turns into one of the towers on the map, each with the same chance: yours or a teammate's, any except other Patients. It can get the same one twice in a row. What it is now shows in the bubble over its head, and the ring round its feet runs down to the next turn`,
      `🔬 It attacks, boosts, grows cash or sends walkers just like that tower, at the Patient's own level. Its own finish and size are added on top, never the copied tower's: a Huge Patient copying a Titanic pet is a Huge one. It keeps Patient prices, so towers up to $${st.turn.full} are copied at full strength and pricier ones deal less: ${dear.map(q => `${q} ${pw(q)}%`).join(', ')}`,
      `🚫 It doesn't get ability buttons: as a Kaiju or a Jaeger it only copies the attacks`,
      `The rest of this list is its own little attack, which it only uses with no other tower on the map`);
  }
  if (st.mut) { const m = st.mut, m1 = mx.mut; L.push(`🧬 Mutagen every ${two(m.cd.toFixed(1), m1.cd.toFixed(1), 's')}: syringes inject up to ${two(m.n, m1.n)} pests in range, picking the thickest crowds. An injected pest stays that way, and explodes when it dies, no matter who kills it: ${two(Math.round(m.k * 100), Math.round(m1.k * 100), '%')} of its max health, but never more than ${hit(m.cap, m1.cap)}, to every pest within ${m.r} tiles, ignoring armor (${two(Math.round(m.k * m.boss * 100), Math.round(m1.k * m.boss * 100), '%')} for a boss). Pests killed by a blast explode too if they were injected. A pest can only be injected once`); }
  if (st.disco) { const b = st.disco, b1 = mx.disco; L.push(`🪩 Prismatic Orb every ${two(b.cd.toFixed(1), b1.cd.toFixed(1), 's')}: it floats out to the path, then slowly up it toward the pests, for ${b.life}s in all. ${(S.TPS / b.gap).toFixed(1)} times a second it fires a laser at a random pest within ${b.r} tiles of it: ${hit(b.dmg, b1.dmg)} each, up to ${hit(b.dmg * S.TPS / b.gap, b1.dmg * S.TPS / b.gap)} per second, ignoring armor. Finishes apply. Hits flyers and bosses too`); }
  if (st.brick) { const b = st.brick, b1 = mx.brick; L.push(`🧱 Building brick every ${two(b.cd.toFixed(1), b1.cd.toFixed(1), 's')} during a wave, onto a random open spot of path in range, up to ${two(b.max, b1.max)} lying around at once (they stay between waves). Every ground pest that steps on one takes ${hit(b.dmg, b1.dmg)}, ignoring armor, and knocks off one of its ${b.studs} studs (once per pest; finishes apply). A boss takes ${b.boss} hits at once and knocks off ${b.boss}. With no studs left it falls apart. Bricks don't block the path`); }
  if (st.sabre) { const b = st.sabre, b1 = mx.sabre; L.push(`⚔️ Chain Sabre every ${two(b.cd.toFixed(1), b1.cd.toFixed(1), 's')}, when a pest is close enough: sweeps a ${b.arc}° arc out to ${two(b.reach.toFixed(1), b1.reach.toFixed(1), ' tiles')} and hits every pest the blade passes through once for ${hit(b.dmg, b1.dmg)}, ignoring armor (flyers too; finishes apply)`); }
  if (st.crystal) { const c = st.crystal, c1 = mx.crystal; L.push(`💎 Crystal every ${two(c.cd.toFixed(1), c1.cd.toFixed(1), 's')}: bursts out under a ground pest within ${two((st.range * c.reach).toFixed(1), (mx.range * c.reach).toFixed(1), ' tiles')}, hitting pests within ${c.r} tiles for ${hit(c.pop, c1.pop)} and knocking them back ${c.knock} tiles (not bosses)`, `The crystal stays on the path with ${hit(c.hp, c1.hp)} health: like a walker, pests that touch it take damage and it loses the same health. When it breaks (or after ${c.life}s) it shatters: ${hit(c.shard, c1.shard)} to every pest within ${c.sr} tiles, flyers too, ignoring armor`); }
  if (st.bolt) { const b = st.bolt, b1 = mx.bolt; L.push(`⚡ Lightning every ${two(b.cd.toFixed(1), b1.cd.toFixed(1), 's')}: strikes the biggest group of pests within ${two(b.range.toFixed(1), b1.range.toFixed(1), ' tiles')} and hits every pest within ${b.r} tile of where it lands for ${hit(b.dmg, b1.dmg)} (flyers too; finishes apply)`); }
  if (st.slow) L.push(`Each hit slows the pest by ${Math.round(st.slow[0] * 100)}% for ${st.slow[1]}s`);
  if (st.residue) { const r = st.residue; L.push(`Leaves syrup over the whole splash for ${r.dur}s: pests walking on it (not flyers) are slowed ${Math.round(r.slow * 100)}% and take ${Math.round(r.dps * 100)}% of the hit every second (${hit(d0 * r.dps, d1 * r.dps)}/s), ignoring armor`); }
  if (st.aura) {
    const a = st.aura, pct = (v, lv) => Math.round(v * (1 + 0.25 * lv) * st.auraK * 100);
    const parts = [a.dmg && `+${pct(a.dmg, 0)}% → +${pct(a.dmg, S.maxLevel(spec))}% damage`, a.rate && `+${pct(a.rate, 0)}% → +${pct(a.rate, S.maxLevel(spec))}% attack speed`, a.range && `+${pct(a.range, 0)}% → +${pct(a.range, S.maxLevel(spec))}% range`].filter(Boolean);
    L.push(`Boosts every other pet within its range: ${parts.join(', ')} (grows with its level; boosts of the same kind don't stack, the biggest one counts)`);
  }
  // the finish, with its numbers worked out from this pet's hit
  if (f && k !== 'farm' && k !== 'summon') {
    const cn = k === 'coins' ? S.coinCount(st.coins) : k === 'missiles' ? st.missiles.n : 1, h0 = k === 'music' ? dps0 * 0.3 : d0 / cn, h1 = k === 'music' ? dps1 * 0.3 : d1 / cn, per = k === 'music' ? 'beat hit' : k === 'coins' ? 'coin' : k === 'missiles' ? 'missile' : 'hit', tox = 0.3 * (st.fin?.toxic || 1);
    const F = {
      Frost: st.slow ? `Frost: its slow gets 10% stronger and 0.4s longer` : `Frost: every hit slows the pest 25% for 0.8s`,
      Rainbow: 'Rainbow: +$2 for every pest it pops itself',
      Aqua: `Aqua: each ${k === 'coins' ? 'coin' : 'hit'} has a ${Math.round((st.fin?.aqua ?? 0.2) * 100)}% chance to knock the pest 0.45 tiles back (not bosses)`,
      Cosmic: 'Cosmic: +0.5 range and sees hidden pests from level 1',
      Shadow: 'Shadow: sees hidden pests from level 1',
      Electric: `Electric: each ${per} zaps the nearest other pest within 1.6 tiles for 50% (${hit(h0 * 0.5, h1 * 0.5)})`,
      Glitch: `Glitch: 15% of hits crit for triple damage (${hit(h0 * 3, h1 * 3)})`,
      Meteor: `Meteor: each ${per} bursts into fire: every other pest within 0.7 tiles takes 35% (${hit(h0 * 0.35, h1 * 0.35)}), ignoring armor`,
      Toxic: `Toxic: each ${per} poisons the pest for 3s: ${st.gild ? `${Math.round(tox * 100)}% of the hit every second, the health share included (${Math.round(tox * 300)}% more in all)` : st.fin?.toxic ? `${hit(h0 * tox, h1 * tox)} damage a second` : `30% of the hit every second (${hit(h0 * 0.3, h1 * 0.3)}/s, 90% more in all)`}. Poison doesn't stack, the strongest counts`,
    }[f];
    if (F) L.push(F);
  }
  if (spec.size && S.SIZES[spec.size] && k !== 'farm' && k !== 'summon') L.push(`${spec.size}: ${S.SIZES[spec.size].note}`);
  if (k !== 'farm') L.push(`Each upgrade: ${k === 'summon' ? `walker health ×${S.SUMMON_UP}` : 'damage ×1.45, range +6%'}, speed ×1.1${k === 'summon' || R.detect || f === 'Shadow' || f === 'Cosmic' ? '' : '; level 2 and up sees hidden pests'}`);
  return L;
}
// Ability numbers: D is half the pet's hit (a Jaeger's: half a salvo) (see castAbility in sim.js)
function abilityNumbers(key, st, mx) {
  const D0 = st.dmg * S.ABILITY_D, D1 = mx.dmg * S.ABILITY_D, x = m => `${fmt(D0 * m)} → ${fmt(D1 * m)}`;
  const T = S.ST;
  return {
    avalanche: `Starts ahead of the leading pest and rolls ${T.avalanche.len} tiles back up the path: ${x(3)} to every ground pest it hits, pushes them 1 tile back and buries them 2s (bosses 0.5s, no push)`,
    blizzard: `Within ${T.blizzard.r} tiles for ${T.blizzard.dur}s: 45% slower (bosses 20%), ${x(0.6)} a second, and a 0.8s freeze every 2s (not bosses)`,
    cyclone: `Pulls every pest within ${T.cyclone.r} tiles of the biggest crowd into its middle for ${T.cyclone.dur}s, ${x(0.51)} a second, then blows up for ${x(1.5)}. Bosses are slowed 40% instead of pulled`,
    drought: `Within ${T.drought.r} tiles for ${T.drought.dur}s: 4% of a pest's full health a second, 5.6% fully upgraded (bosses 0.8%), plus ${x(0.24)} a second. Armor is gone for good, and no healing`,
    earthquake: `${T.earthquake.n} tremors, ${T.earthquake.gap}s apart, on the whole map: ${x(T.earthquake.dmg)} each to every ground pest and a 0.7s stun (bosses 0.15s)`,
    flood: `Within ${T.flood.r} tiles for ${T.flood.dur}s: ground pests are carried back 0.75 tiles a second (bosses slowed 35%) and take ${x(0.5)} a second`,
    hailstorm: `${T.hailstorm.n} hailstones over ${(T.hailstorm.n * T.hailstorm.gap / S.TPS).toFixed(1)}s at random pests within ${T.hailstorm.reach} tiles: ${x(1.1)} each, ${T.hailstorm.r} tiles wide, slowing 30% for 1.5s (bosses 15%)`,
    heatwave: `Within ${T.heatwave.r} tiles for ${T.heatwave.dur}s: burns for ${x(0.18)} a second at first, rising to ${x(1.08)} after 5s inside`,
    landslide: `${x(3)} where the rocks land (${T.landslide.r} tiles), then a wall no ground pest can pass for ${T.landslide.dur}s. It bursts for ${x(4)} within ${(T.landslide.r + 0.3).toFixed(1)} tiles. Bosses break it early`,
    sandstorm: `Crosses the whole map in ${T.sandstorm.dur}s: ${x(1.6)} to every pest, which then walks backwards for 2.5s (bosses 35% slower instead). Reveals hidden pests for good`,
    thunderstorm: `A bolt every ${(T.thunderstorm.gap / S.TPS).toFixed(1)}s for ${T.thunderstorm.dur}s at a random pest within ${T.thunderstorm.reach} tiles: ${x(1.5)}, and ${x(0.6)} to 2 pests beside it`,
    tornado: `Runs back up the path for ${T.tornado.dur}s carrying up to ${T.tornado.cap} pests about ${(T.tornado.speed * T.tornado.dur).toFixed(0)} tiles: ${x(1.35)} a second, then a 0.8s stun. Can't lift bosses: ${x(1.5)} a second and 40% slower`,
    tsunami: `Runs the entire path in ${T.tsunami.dur}s: ${x(2.4)} to every ground pest, 2 tiles back (bosses 0.4) and 35% slower for 3s (bosses 15%)`,
    eruption: `${T.eruption.n} lava bombs at ground pests within ${T.eruption.reach} tiles: ${x(1.2)} each, ${T.eruption.r} tiles wide. Each leaves lava for ${T.eruption.pool}s: ${x(0.25)} a second`,
    wildfire: `${x(1.5)} to 3 pests and sets them on fire for ${T.wildfire.burn}s (${x(1.15)} a second). The fire jumps to any pest within ${T.wildfire.jump} tiles that hasn't burned yet, for up to ${T.wildfire.dur}s`,
    beam: `${x(8)} to every pest in a 9-tile line, then poison for 3s (${x(1)}/s). Ignores armor`,
    pound: `${x(3)} to every pest within 3.2 tiles and stuns them 2.5s (bosses 0.8s)`,
    bolts: `The 3 toughest pests take ${x(9)} each; each bolt chains to 2 more within 2 tiles for ${x(3)}`,
    emp: `${x(2)} to every pest within 5 tiles, slows them 60% for 5s and reveals hidden pests for good`,
    melt: `${x(2)} to every pest within 3.5 tiles; their armor is gone for good and they take +50% damage for 8s`,
    missiles: `12 rockets, ${x(1.3)} each, exploding 0.85 tiles wide`,
    dust: 'Pets within 4.5 tiles attack 80% faster, hit 30% harder and see hidden pests for 12s',
    dive: `${x(20)} to a flying target (${x(10)} if not), and ${x(3)} to pests within 1.3 tiles (flyers ${x(6)})`,
    saw: `Bounces through up to 7 pests (each within 2.2 tiles of the last): ${x(6)} to the first, 15% less each bounce`,
    grab: `Pulls up to 6 pests 4 tiles back (bosses 1.6), stuns them 1s and hits for ${x(2)}`,
    wave: `${x(3)} to every pest within 4.5 tiles, pushes them 2.2 tiles back (not bosses) and slows 50% for 3s`,
    rampage: 'For 10s it attacks twice as fast and hits 30% harder',
    swallow: `Eats the 7 toughest non-boss pests nearby outright; bosses take ${x(16)}`,
    ice: `${x(3)} to every pest in a 5.5-tile cone and freezes them 3s (bosses 1s)`,
    roar: `${x(3)} to every pest within 5 tiles; bosses take ${x(12)} and are slowed 35% for 2.5s`,
    gear5: `${x(5)} around the biggest crowd (5 tiles), ${x(0.4)} to every pest on the map with a 1s stun, and all pets hit 30% harder and 25% faster for 10s`,
  }[key] || '';
}

// ---------- setup screen ----------
const LS = 'siege.v1';
// loadout: practice picks (any pet, finish and size by hand); mine: uids of pets you own (real games)
let setup = { map: 'zigzag', mode: 'normal', loadout: [], mine: [], practice: false };
try { Object.assign(setup, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { /* fresh */ }
if (!S.MAPS[setup.map]) setup.map = 'zigzag';
if (!S.MODES[setup.mode]) setup.mode = 'normal';
const save = () => localStorage.setItem(LS, JSON.stringify(setup));

// ---------- account: your Brawl Pets pets and Paw Coins ----------
// Siege loads the Brawl Pets app without its screens (app.js headless mode) to learn who you are, which pets you own
// and your coin balance. Runs are saved to /siege/<you>/<run id>: the fee when the game starts, the reward when it ends.
let BP = null, MYPETS = [], BYUID = {};
// Entry fee for each player, and what a clear pays each player: one reward, or a pick between two (siege-design.md).
const ECON = {
  easy: { fee: 50, perWave: 1, win: [{ egg: 'common', coins: 100 }] },
  normal: { fee: 100, perWave: 3, win: [{ egg: 'rare', coins: 300 }] },
  hard: { fee: 100, perWave: 5, win: [{ egg: 'epic', coins: 500 }, { egg: 'mythic', coins: 300 }] },
  nightmare: { fee: 100, perWave: 7, win: [{ egg: 'legendary', coins: 1000 }] },
};   // perWave: coins back for each wave you got through, when you lose or leave
const EGG_NAME = { common: 'Common', rare: 'Rare', epic: 'Epic', mythic: 'Mythic', legendary: 'Legendary', kaiju: 'Kaiju' };
const online = () => !!(BP && BP.ME && BP.dbUrl());
const real = () => online() && !setup.practice;
const myKey = () => BP.syncKey(BP.ME);
const partnerKey = () => BP?.PARTNER ? BP.syncKey(BP.PARTNER) : null;
const nameOfKey = k => BP?.CFG.players.find(p => BP.syncKey(p.tag) === k)?.name || 'Partner';
const fmtC = n => Math.floor(n).toLocaleString('en-US');
const dbErr = e => e.message === 'rules' ? "Pet Siege isn't switched on in the database yet (it needs the new database rules)."
  : e.message === 'poor' ? 'Not enough Paw Coins.' : "Couldn't reach the database. Check your connection and try again.";
const optText = o => `${/^[aeiou]/i.test(EGG_NAME[o.egg]) ? 'an' : 'a'} ${EGG_NAME[o.egg]} egg + 🪙 ${fmtC(o.coins)}`;
function rewardText(mode) {
  return ECON[mode].win.map(optText).join(' <i>or</i> ');
}
async function loadAccount() {
  try {
    window.BP_HEADLESS = true;
    await import('../app.js?v=69');
    BP = await window.BP_HEAD;
  } catch (e) { console.warn('Brawl Pets data unavailable:', e); BP = null; }
}
// No pets: either none hatched yet, or Brawl Pets' database couldn't be reached (then we keep retrying)
const noPetsText = () => BP && !BP.synced() ? "Couldn't load your pets (no connection to Brawl Pets). Trying again…" : "You don't have any hatched pets yet. Hatch some in Brawl Pets first.";
let retryT = 0;
function retrySync() {
  if (retryT || !online() || BP.synced() || G) return;
  retryT = setTimeout(() => BP.sync().then(() => {
    retryT = 0; refreshPets();
    if (!setup.mine.some(u => BYUID[u])) setup.mine = defaultMine();
    save(); renderSetup(); if (!$('picker').hidden && !infoPet) drawPicker(); retrySync();
  }, () => { retryT = 0; retrySync(); }), 4000);
}
function refreshPets() {
  MYPETS = BP?.ME ? BP.myPets() : []; BYUID = Object.fromEntries(MYPETS.map(x => [x.uid, x]));
  if (BP?.ME) ME = myKey();
}

// A loadout slot -> { pet, finish, size } (practice: picked by hand; real: the pet you own, as it is)
function specOf(slot) {
  if (!real()) return slot && BYID[slot.pet] ? slot : null;
  const x = slot && BYUID[slot];
  return x && BYID[x.pet.id] ? { pet: x.pet.id, finish: x.pet.finish || '', size: x.pet.size || '', uid: slot } : null;
}
const slots = () => real() ? setup.mine : setup.loadout;
const withRole = s => ({ pet: s.pet, finish: s.finish || '', size: s.size || '', role: roleOf(BYID[s.pet]), swim: canSwim(BYID[s.pet]) });
const specs = () => slots().map(specOf).filter(Boolean).map(withRole);
const slotPet = i => specOf(slots()[i])?.pet;
// At most CLASS_MAX pets of each class (role) in a loadout.
const CLASS_MAX = 2;
const roleAt = i => (id => id && BYID[id] ? roleOf(BYID[id]) : null)(slotPet(i));
function overClass(list = slots().map((x, i) => roleAt(i))) {   // the first class with too many, or null
  const n = {}; for (const r of list) if (r && (n[r] = (n[r] || 0) + 1) > CLASS_MAX) return r;
  return null;
}
// The class that putting `key` (pet id, or uid on the real site) into pickSlot would overfill, or null.
function pickOver(key) {
  const list = slots().map((x, i) => roleAt(i)), id = real() ? BYUID[key]?.pet.id : key;
  if (real()) { const j = setup.mine.findIndex((u, i) => u === key && i !== pickSlot); if (j >= 0) list[j] = list[pickSlot]; }
  list[pickSlot] = id && BYID[id] ? roleOf(BYID[id]) : null;
  return overClass(list);
}

function defaultLoadout() {
  const want = ['Damage Dealer', 'Marksman', 'Artillery', 'Controller', 'Assassin', 'Support'];
  return want.map(role => {
    const p = PETS.find(x => MODELS.has(x.id) && roleOf(x) === role) || PETS.find(x => roleOf(x) === role);
    return p ? { pet: p.id, finish: '', size: '' } : null;
  });
}
// Your best 5: one of each role first (fanciest first), then the fanciest of the rest.
function defaultMine() {
  const score = x => (x.tier || 0) + (x.pet.finish ? 2 : 0) + (x.pet.size ? 2 : 0) + (MODELS.has(x.pet.id) ? 1 : 0);
  const list = MYPETS.filter(x => BYID[x.pet.id]).sort((a, b) => score(b) - score(a)), out = [], roles = new Set();
  for (const x of list) { const r = roleOf(BYID[x.pet.id]); if (out.length < LOADOUT_N && !roles.has(r)) { roles.add(r); out.push(x.uid); } }
  for (const x of list) if (out.length < LOADOUT_N && !out.includes(x.uid)) out.push(x.uid);
  return out;
}

function renderAcct() {
  const el = $('acct');
  if (!BP) el.innerHTML = `<div class="acct warn">Couldn't load your Brawl Pets, so only practice games work right now.</div>`;
  else if (!BP.ME) el.innerHTML = `<div class="acct warn">To play for coins and eggs, open <a href="./">Brawl Pets</a> on this device and pick who's playing. Practice games work without it.</div>`;
  else if (!BP.dbUrl()) el.innerHTML = `<div class="acct warn">Hatch sync isn't set up, so only practice games work.</div>`;
  else {
    const eggs = BP.unopenedSiege();
    el.innerHTML = `<div class="acct"><span>Playing as <b>${esc(BP.player(BP.ME).name)}</b></span><span class="coin">🪙 <b>${fmtC(BP.coins())}</b></span>
      ${eggs ? `<a class="eggs" href="./#eggs">🥚 ${eggs} egg${eggs > 1 ? 's' : ''} to hatch</a>` : ''}</div>`;
  }
}

// ---------- past games ----------
// Coin games come from the database (/siege/<player>/<run>: map, mode, fee, t, duo, end, stats), so both players can
// see each other's. Practice games are kept on this device only (localStorage siege.log, newest 60).
const PLOG = 'siege.log';
const practiceLog = () => { try { return JSON.parse(localStorage.getItem(PLOG)) || []; } catch { return []; } };
let histWho = 'me', histN = 8, gameT0 = null;
// What the end screen knows that's worth keeping: your pops, damage, lives left, best pet, and your share in a duo.
function gameStats() {
  const p = meP(), by = {};
  for (const t of G.towers.concat(G.soldTowers || [])) if (t.p === p.id) by[t.spec.pet] = (by[t.spec.pet] || 0) + (t.dmg || 0);
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0], total = G.players.reduce((a, x) => a + x.dmg, 0) || 1;
  const st = { kills: p.kills, dmg: Math.round(p.dmg), lives: Math.max(0, G.lives) };
  if (top) { st.best = top[0]; st.bestDmg = Math.round(top[1]); }
  if (G.players.length > 1) st.share = Math.round(100 * p.dmg / total);
  return st;
}
function logGame(won, survived) {
  const st = gameStats();
  if (RUN) {   // saved next to the run, on its own: a missing database rule can't get in the way of the reward
    fetch(`${BP.dbUrl()}/siege/${ME}/${RUN.id}/stats.json`, { method: 'PUT', body: JSON.stringify(st) })
      .then(r => { if (r.ok) BP.sync().then(() => !$('setup').hidden && renderHistory(), () => {}); }, () => {});
    return;
  }
  const l = practiceLog();
  l.unshift({ t: gameT0, map: G.map, mode: G.mode, practice: true, duo: NET ? 'duo' : undefined, partner: NET ? G.players.find(x => x.id !== ME)?.name : undefined,
    end: { won, waves: survived, coins: 0, t: new Date().toISOString() }, stats: st });
  localStorage.setItem(PLOG, JSON.stringify(l.slice(0, 60)));
}
function historyRows() {
  const mine = online() ? BP.siegeRuns(BP.ME) : {}, theirs = online() && BP.PARTNER ? BP.siegeRuns(BP.PARTNER) : {};
  const duoName = (run, other, name) => run.duo && Object.values(other).some(x => x?.duo === run.duo) ? name : run.duo ? 'your partner' : '';
  if (histWho === 'practice') return practiceLog().map(r => ({ ...r, with: r.partner || '' }));
  const [runs, other, name] = histWho === 'them' ? [theirs, mine, 'you'] : [mine, theirs, BP?.PARTNER ? BP.player(BP.PARTNER).name : ''];
  return Object.entries(runs).filter(([, r]) => r && r.t).map(([id, r]) => ({ ...r, id, with: duoName(r, other, name) }));
}
const histDate = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
function histRow(r) {
  const e = r.end, m = S.MAPS[r.map], md = S.MODES[r.mode], max = md?.waves || '?';
  const res = !e ? ['left', '⏸', 'Unfinished'] : refunded(r) ? ['left', '↩️', 'Left before wave 1 · coins back'] : e.won ? ['won', '🏆', `Won · all ${max} waves`] : ['lost', '💀', `Lost · got through ${e.waves} of ${max}`];
  const mins = e && r.t ? Math.round((new Date(e.t) - new Date(r.t)) / 60000) : null;
  const who = r.duo ? `🤝 ${r.with ? 'With ' + esc(r.with) : 'Duo'}` : '👤 Solo';
  const st = r.stats, best = st?.best && BYID[st.best];
  const eggs = Object.values(e?.eggs || {});
  return `<div class="hrow ${res[0]}"><div class="hres">${res[1]}</div>
    <div class="hmain"><b>${esc(m?.name || r.map)} · ${esc(md?.name || r.mode)}</b>
      <span>${res[2]}</span>
      <span class="hmeta">${who} · ${histDate(r.t)}${mins != null && mins >= 0 && mins < 600 ? ` · ${mins} min` : ''}</span>
      ${st ? `<span class="hst">💥 ${fmtC(st.kills)} pops · ${fmtC(st.dmg)} dmg${st.share != null ? ` (${st.share}%)` : ''} · ❤️ ${st.lives}${best ? ` · ⭐ ${esc(best.name)}` : ''}</span>` : ''}</div>
    <div class="hrw">${r.practice ? '<small>Practice</small>' : `${e ? `<span>🪙 +${fmtC(e.coins)}</span>` : `<span class="bad">🪙 −${fmtC(r.fee || 0)}</span>`}`}
      ${eggs.map(x => { const p = BYID[x.pet?.id]; return p ? `<img src="${thumb(p.id)}" alt="" title="${esc(p.name)}${x.pet.finish ? ' · ' + esc(x.pet.finish) : ''}">` : '🥚'; }).join('')}</div></div>`;
}
function renderHistory() {
  const box = $('hist'); if (!box) return;
  const hasP = online() && !!BP.PARTNER, hasPr = practiceLog().length > 0;
  if (!online() && histWho !== 'practice') histWho = 'practice';
  const tabs = [online() && ['me', 'You'], hasP && ['them', BP.player(BP.PARTNER).name], hasPr && ['practice', 'Practice']].filter(Boolean);
  const rows = historyRows().sort((a, b) => String(b.t).localeCompare(String(a.t)));
  const done = rows.filter(r => r.end && !refunded(r)), wins = done.filter(r => r.end.won).length;
  const net = rows.reduce((a, r) => a + (r.end?.coins || 0) - (r.fee || 0), 0);
  $('histsum').textContent = rows.length ? `${rows.length} game${rows.length === 1 ? '' : 's'} · ${wins} won${done.length ? ` (${Math.round(100 * wins / done.length)}%)` : ''}${histWho !== 'practice' ? ` · 🪙 ${net >= 0 ? '+' : '−'}${fmtC(Math.abs(net))} net` : ''}` : '';
  box.innerHTML = (tabs.length > 1 ? `<div class="htabs">${tabs.map(([k, n]) => `<button class="${histWho === k ? 'on' : ''}" data-hist="${k}">${esc(n)}</button>`).join('')}</div>` : '')
    + (rows.length ? rows.slice(0, histN).map(histRow).join('') : `<p class="note">${histWho === 'practice' ? 'No practice games on this device yet.' : 'No games yet. Your games show up here once you play one.'}</p>`)
    + (rows.length > histN ? `<button class="alt hmore" id="hmore">Show more (${rows.length - histN} older)</button>` : '');
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-hist]'); if (t) { histWho = t.dataset.hist; histN = 8; renderHistory(); return; }
  if (e.target.closest('#hmore')) { histN += 20; renderHistory(); }
});

function renderSetup() {
  renderAcct();
  const lock = !!LOBBY, R = real();
  $('maps').innerHTML = Object.entries(S.MAPS).map(([k, m]) =>
    `<button class="choice${setup.map === k ? ' on' : ''}" data-map="${k}" ${lock && setup.map !== k ? 'disabled' : ''}><b>${esc(m.name)}</b><span>${esc(m.blurb || '')}</span></button>`).join('');
  $('modes').innerHTML = Object.entries(S.MODES).map(([k, m]) =>
    `<button class="choice${setup.mode === k ? ' on' : ''}" data-mode="${k}" ${lock && setup.mode !== k ? 'disabled' : ''}><b>${m.name}</b><span>${m.waves} waves · ${m.lives} lives${R ? ` · 🪙 ${ECON[k].fee}` : ''}</span></button>`).join('');
  $('rwline').innerHTML = R ? `Clear ${S.MODES[setup.mode].name}: <b>${rewardText(setup.mode)}</b> each. Lose: 🪙 ${ECON[setup.mode].perWave} back for every wave you got through.` : '';
  $('rwline').hidden = !R;
  const ready = !!(LOBBY && LOBBY.lobby.data?.ready?.[ME]);
  $('loadout').innerHTML = [...Array(LOADOUT_N).keys()].map(i => {
    const s = specOf(slots()[i]), p = s && BYID[s.pet];
    if (!p) return `<button class="slot empty" data-slot="${i}" ${ready ? 'disabled' : ''}>+</button>`;
    const role = roleOf(p), st = S.towerStats({ role, size: s.size, finish: s.finish });
    return `<button class="slot" data-slot="${i}" ${ready ? 'disabled' : ''}><img src="${thumb(p.id)}" alt=""><span class="nm">${esc(p.name)}</span>
      <span class="rl">${S.ROLES[role].icon} ${role} · $${st.cost}</span>${s.finish || s.size ? `<span class="vr">${esc([s.finish, s.size].filter(Boolean).join(' '))}</span>` : ''}
      ${MODELS.has(p.id) ? '<span class="m3">3D</span>' : ''}${canSwim(p) ? '<span class="m3 sw">🌊 Swims</span>' : ''}</button>`;
  }).join('');
  const n = specs().length, fee = ECON[setup.mode].fee, poor = R && BP.coins() < fee, over = overClass();
  $('play').hidden = lock;
  $('play').disabled = !n || poor || !!over;
  $('play').textContent = over ? `Max ${CLASS_MAX} ${over} pets` : !R ? 'Play practice' : poor ? `Need 🪙 ${fmtC(fee - BP.coins())} more` : `Play solo · 🪙 ${fee}`;
  $('duo').hidden = lock || !R || !BP.PARTNER;
  $('duo').textContent = `Play with ${BP?.PARTNER ? BP.player(BP.PARTNER).name : ''}`;
  $('duo').disabled = !n || poor || !!over;
  $('prac').hidden = !online() || lock;
  $('practice').checked = !!setup.practice;
  $('lnote').textContent = R ? (MYPETS.length ? 'Your loadout is pets you own, with their real finish and size. Tap a slot to swap one.' : noPetsText() + ' Or play practice.')
    : 'Practice: any pet, with any finish and size you like, and unlimited cash. Free, and no rewards.';
  renderLobby(); renderHistory();
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-map]'), md = e.target.closest('[data-mode]'), sl = e.target.closest('[data-slot]');
  if (LOBBY && (m || md)) return;
  if (m) { setup.map = m.dataset.map; save(); renderSetup(); }
  if (md) { setup.mode = md.dataset.mode; save(); renderSetup(); }
  if (sl && !sl.disabled) openPicker(+sl.dataset.slot);
});

// Pet picker
let pickSlot = 0, pkSort = 'coins', pkRole = '';
// Paw Coins a pet earns per day when equipped in Brawl Pets (same formula as app.js petRate): a good stand-in for rarity.
function coinRate(p, finish, size) {
  const c = COINCFG; if (!c || !p) return 0;
  const f = c.finishMult?.[finish] || 0, z = c.sizeMult?.[size] || 0, mult = f || z ? f + z : 1;
  const kind = p.ultra ? 'ultra' : p.kind; let base = c.perDay[kind] || 0;
  for (const [from, x] of c.perDayFrom || []) if (Date.now() >= from && x[kind] != null) base = x[kind];
  return Math.round(base * mult * 100) / 100;
}
const fmtRate = n => (Math.round(n * 10) / 10).toLocaleString();
function drawPickBar(roles) {
  const chip = (k, label, on, attr) => `<button class="pkc${on ? ' on' : ''}" ${attr}="${k}">${label}</button>`;
  $('pk-bar').innerHTML = `<div class="pkrow"><span>Sort</span>${chip('coins', '🪙 Coins/day', pkSort === 'coins', 'data-pksort')}${chip('role', '🗂️ Category', pkSort === 'role', 'data-pksort')}${chip('name', 'A–Z', pkSort === 'name', 'data-pksort')}</div>` +
    `<div class="pkrow pkroles">${chip('', 'All', !pkRole, 'data-pkrole')}${S.ROLE_NAMES.filter(r => roles.has(r)).map(r => chip(r, `${S.ROLES[r].icon} ${r}`, pkRole === r, 'data-pkrole')).join('')}</div>`;
}
// Sorted, filtered, with headers: items are { p (roster pet), rate, key, html }
function pickList(items) {
  const roles = new Set(items.map(x => roleOf(x.p)));
  if (pkRole && !roles.has(pkRole)) pkRole = '';
  drawPickBar(roles);
  const list = items.filter(x => !pkRole || roleOf(x.p) === pkRole);
  const byCoins = (a, b) => b.rate - a.rate || a.p.name.localeCompare(b.p.name);
  if (pkSort === 'name') list.sort((a, b) => a.p.name.localeCompare(b.p.name) || b.rate - a.rate);
  else list.sort(byCoins);
  if (pkSort !== 'role') return list.map(x => x.html).join('');
  return S.ROLE_NAMES.map(r => { const g = list.filter(x => roleOf(x.p) === r); return g.length ? `<div class="pkh">${S.ROLES[r].icon} ${r} (${g.length})</div>` + g.map(x => x.html).join('') : ''; }).join('');
}
document.addEventListener('click', e => {
  const so = e.target.closest('[data-pksort]'), ro = e.target.closest('[data-pkrole]');
  if (so) { pkSort = so.dataset.pksort; drawPicker(); }
  if (ro) { pkRole = ro.dataset.pkrole; drawPicker(); }
});
function openPicker(i) {
  pickSlot = i;
  const s = setup.loadout[i] || {};
  $('pk-title').textContent = `Slot ${i + 1}`;
  $('pk-finish').innerHTML = '<option value="">No finish</option>' + Object.entries(S.FINISHES).map(([f, v]) => `<option${s.finish === f ? ' selected' : ''} value="${f}">${f} – ${v.note}</option>`).join('');
  $('pk-size').innerHTML = '<option value="">Normal size</option>' + Object.entries(S.SIZES).map(([f, v]) => `<option${s.size === f ? ' selected' : ''} value="${f}">${f} – ${v.note}</option>`).join('');
  $('pk-var').hidden = real();
  $('pk-search').value = '';
  closeInfo(); drawPicker();
  $('picker').hidden = false;
}
function drawPicker() {
  const q = $('pk-search').value.trim().toLowerCase();
  const words = (p, extra = '') => (p.name + ' ' + roleOf(p) + ' ' + p.kind + ' ' + extra + (canSwim(p) ? ' swimmer swim water' : '')).toLowerCase();
  if (real()) {
    // Pets already in another slot are listed too (marked); picking one swaps the two slots.
    const cur = setup.mine[pickSlot], slotOf = uid => setup.mine.findIndex((u, i) => u === uid && i !== pickSlot);
    const list = MYPETS.filter(x => BYID[x.pet.id] && (!q || words(BYID[x.pet.id], `${x.pet.finish || ''} ${x.pet.size || ''}`).includes(q)));
    if (!list.length) { drawPickBar(new Set()); $('pk-grid').innerHTML = `<p class="note">${MYPETS.length ? 'No pets match.' : noPetsText()}</p>`; return; }
    $('pk-grid').innerHTML = pickList(list.map(x => {
      const p = BYID[x.pet.id], v = [x.pet.finish, x.pet.size].filter(Boolean).join(' '), rate = coinRate(p, x.pet.finish, x.pet.size);
      return { p, rate, html: `<button class="pk${x.uid === cur ? ' on' : ''}" data-pick="${x.uid}"><img loading="lazy" src="${thumb(p.id)}" alt="">${esc(p.name)}<small>${S.ROLES[roleOf(p)].icon} ${roleOf(p)}${canSwim(p) ? ' · 🌊' : ''}</small>${v ? `<em>${esc(v)}</em>` : ''}${slotOf(x.uid) >= 0 ? `<b class="inslot">Slot ${slotOf(x.uid) + 1}</b>` : ''}${COINCFG ? `<i class="pkr">🪙 ${fmtRate(rate)}/day</i>` : ''}</button>` };
    })) || '<p class="note">No pets match.</p>';
    return;
  }
  const cur = setup.loadout[pickSlot]?.pet;
  const list = PETS.filter(p => !q || words(p).includes(q));
  // Practice: the rate shown is the plain pet's (finish and size are picked above)
  $('pk-grid').innerHTML = pickList(list.map(p => {
    const rate = coinRate(p);
    return { p, rate, html: `<button class="pk${p.id === cur ? ' on' : ''}" data-pick="${p.id}"><img loading="lazy" src="${thumb(p.id)}" alt="">${esc(p.name)}<small>${S.ROLES[roleOf(p)].icon} ${roleOf(p)}${canSwim(p) ? ' · 🌊' : ''}</small>${COINCFG ? `<i class="pkr">🪙 ${fmtRate(rate)}/day</i>` : ''}</button>` };
  })) || '<p class="note">No pets match.</p>';
}
$('pk-search').addEventListener('input', drawPicker);
$('pk-close').onclick = () => { closeInfo(); $('picker').hidden = true; };
$('picker').addEventListener('click', e => {
  if (e.target === $('picker')) { $('picker').hidden = true; return; }
  if (e.target.closest('[data-use]')) {
    if (pickOver(infoPet)) return;   // button is disabled; just in case
    if (real()) {   // a pet already in another slot swaps places with this slot's pet
      const j = setup.mine.findIndex((u, i) => u === infoPet && i !== pickSlot), prev = setup.mine[pickSlot] ?? null;
      setup.mine[pickSlot] = infoPet; if (j >= 0) setup.mine[j] = prev;
    } else setup.loadout[pickSlot] = { pet: infoPet, finish: $('pk-finish').value, size: $('pk-size').value };
    save(); renderSetup(); closeInfo(); $('picker').hidden = true; return;
  }
  if (e.target.closest('[data-back]')) { closeInfo(); return; }
  const b = e.target.closest('[data-pick]'); if (!b) return;
  showInfo(b.dataset.pick);
});

let infoPet = null;
function closeInfo() { infoPet = null; $('pk-info').hidden = true; $('pk-info').innerHTML = ''; $('pk-grid').hidden = false; $('pk-search').hidden = false; $('pk-bar').hidden = false; }
// Pet card: what this pet does as a tower, with its finish and size. key = a pet id (practice) or a pet you own (uid).
function showInfo(key) {
  infoPet = key;
  const base = real() ? specOf(key) : { pet: key, finish: $('pk-finish').value, size: $('pk-size').value };
  const id = base.pet, p = BYID[id], role = roleOf(p), spec = { ...base, role, swim: canSwim(p) };
  const st = S.towerStats(spec, 0), mx = S.towerStats(spec, S.maxLevel(spec)), R = S.ROLES[role];
  let upTotal = 0; for (let l = 1; l <= S.maxLevel(spec); l++) upTotal += S.upgradeCost(st.cost, l);
  const row = (lab, a, b) => `<div><span>${lab}</span><b>${a}</b><em>${lab === "Cost" ? b + " max" : "max " + b}</em></div>`;
  const fx = effectsList(spec, st);
  const vari = R.kind === 'farm' ? farmVar(spec) : [spec.finish && `<li><b>${spec.finish}</b> ${esc(finNote(spec))}</li>`, spec.size && `<li><b>${spec.size}</b> ${esc(sizeNote(spec))}</li>`].filter(Boolean).join('');
  const hasModel = MODELS.has(id), over = pickOver(key);
  $('pk-info').innerHTML = `<div class="pi">
    <div class="piart">${hasModel ? `<model-viewer src="art/models/${encodeURIComponent(id)}.glb" camera-controls disable-zoom auto-rotate rotation-per-second="40deg" interaction-prompt="none" camera-orbit="0deg 80deg auto" environment-image="neutral" shadow-intensity="0"></model-viewer>` : `<img src="art/pets/${encodeURIComponent(id)}.png" alt="">`}</div>
    <div class="pitop"><b class="lil">${esc(p.name)}</b><small>${KIND_NAME[p.kind] || p.kind}${hasModel ? ' · 3D' : ' · standee'}</small></div>
    <div class="pirole">${R.icon} <b>${role}</b> — ${esc(ROLE_DESC[role])}</div>
    <div class="pistats">${row('Cost', '$' + st.cost, '+$' + upTotal + ' to')}${R.kind === 'summon' ? row('Walkers', summonLine(spec, 0), summonLine(spec, S.maxLevel(spec))) : R.kind === 'farm' ? row('Per wave', farmLine(spec, 0), farmLine(spec, S.maxLevel(spec))) : row('Damage', fmt(st.dmg), fmt(mx.dmg)) + row('Range', st.range.toFixed(1), mx.range.toFixed(1)) + row('Speed', st.rate.toFixed(2) + '/s', mx.rate.toFixed(2) + '/s')}</div>
    <div class="pifx">${fx.map(f => `<span>${esc(f)}</span>`).join('')}</div>
    ${vari ? `<ul class="pivar">${vari}</ul>` : ''}
    ${S.abilityOf(spec) ? (A => `<div class="pikab"><i>${A.icon}</i><div><b>${esc(A.name)}</b><small>Ability · ${A.cd}s cooldown (first one ready after half that)</small><span>${esc(A.desc)}</span>${(n => n ? `<span class="pikn">${esc(n)}</span>` : '')(abilityNumbers(S.abilityOf(spec), st, mx))}</div></div>`)(S.ABILITIES[S.abilityOf(spec)]) : ''}
    <details class="pihow" open><summary>How it works <small>level 1 → fully upgraded</small></summary><ul>${howItWorks(spec, st, mx).map(l => `<li>${esc(l)}</li>`).join('')}</ul></details>
    ${over ? `<p class="pione">${R.icon} You already have ${CLASS_MAX} ${esc(over)} pets in this loadout (max ${CLASS_MAX} of each class). Swap one of those instead.</p>` : ''}
    ${!real() ? '' : (j => j >= 0 ? `<p class="pione">Already in slot ${j + 1}: this swaps it with slot ${pickSlot + 1}.</p>` : '')(setup.mine.findIndex((u, i) => u === key && i !== pickSlot))}
    <div class="piab"><button class="alt2" data-back>Back</button><button class="go small" data-use${over ? ' disabled' : ''}>Use in slot ${pickSlot + 1}</button></div></div>`;
  $('pk-info').hidden = false; $('pk-grid').hidden = true; $('pk-search').hidden = true; $('pk-bar').hidden = true;
  if (hasModel) loadModelViewer();
}
['pk-finish', 'pk-size'].forEach(id => $(id).addEventListener('change', () => {
  const s = setup.loadout[pickSlot];
  if (infoPet) showInfo(infoPet);
  if (!s) return;
  s.finish = $('pk-finish').value; s.size = $('pk-size').value; save(); renderSetup();
}));

// ---------- duo lobby ----------
// The host makes /siegelobby/<id>; the other player sees an invite and joins. Both pick pets and tap Ready (which
// checks they can pay); when both are ready the host writes "go" with the seed and both games start together.
let LOBBY = null;   // { lobby, host, started, going }
async function hostLobby() {
  const id = `b${Date.now()}-5`, lb = new Lobby(BP.dbUrl(), id, ME);
  try { await lb.put('', { host: ME, map: setup.map, mode: setup.mode, t: new Date().toISOString() }); }
  catch (e) { alert(dbErr(e)); return; }
  await enterLobby(lb, true);
}
async function joinLobby(id) {
  const lb = new Lobby(BP.dbUrl(), id, ME);
  try { await lb.put('guest', ME); } catch (e) { alert(dbErr(e)); pollInvites(); return; }
  await enterLobby(lb, false);
}
async function enterLobby(lb, host) {
  LOBBY = { lobby: lb, host, started: false, going: false };
  showInvite(null);
  lb.onChange = d => onLobby(d);
  try { await lb.open(); } catch (e) { LOBBY = null; alert(dbErr(e)); }
  renderSetup();
}
function onLobby(d) {
  if (!LOBBY) return;
  if (LOBBY.started) { if (NET) netUpdate(d); return; }
  if (!d) { closeLobby('The lobby was closed.'); return; }
  if (!LOBBY.host && d.map && S.MAPS[d.map] && S.MODES[d.mode]) { setup.map = d.map; setup.mode = d.mode; }
  const other = LOBBY.host ? d.guest : d.host;
  if (other && d.left?.[other] !== undefined) { closeLobby(`${nameOfKey(other)} left the lobby.`); return; }
  if (d.go) { startDuo(d); return; }
  if (LOBBY.host && d.guest && d.ready?.[d.host] && d.ready?.[d.guest] && !LOBBY.going) {
    LOBBY.going = true;
    LOBBY.lobby.put('go', { seed: Math.floor(Math.random() * 2147483646) + 1, t: new Date().toISOString() })
      .catch(e => { if (LOBBY) LOBBY.going = false; alert(dbErr(e)); });
  }
  renderSetup();
}
function closeLobby(msg) {
  const L = LOBBY; LOBBY = null; L?.lobby.close();
  renderSetup();
  if (msg) setupMsg(msg);
}
async function leaveLobby() {
  const L = LOBBY; if (!L) return;
  LOBBY = null; L.lobby.close(); renderSetup();
  if (L.host) await L.lobby.remove().catch(() => {}); else await L.lobby.put(`left/${ME}`, 0).catch(() => {});
}
async function toggleReady() {
  const d = LOBBY.lobby.data || {};
  if (d.ready?.[ME]) { await LOBBY.lobby.put(`ready/${ME}`, null).catch(e => alert(dbErr(e))); return; }
  const sp = specs(), fee = ECON[d.mode || setup.mode].fee;
  if (!sp.length) { alert('Pick at least one pet first.'); return; }
  await BP.sync(); renderAcct();
  if (BP.coins() < fee) { alert(`You need 🪙 ${fee} to play this.`); return; }
  await LOBBY.lobby.put(`ready/${ME}`, encodeLoadout(sp)).catch(e => alert(dbErr(e)));
}
function renderLobby() {
  const el = $('lobby');
  if (!LOBBY) { el.hidden = true; el.innerHTML = ''; return; }
  const d = LOBBY.lobby.data || {}, other = LOBBY.host ? d.guest : d.host, mode = d.mode || setup.mode, map = d.map || setup.map;
  const otherName = other ? nameOfKey(other) : BP.player(BP.PARTNER)?.name || 'Your partner';
  const st = k => !k ? '<em>not here yet</em>' : d.ready?.[k] ? '<b class="ok">✓ Ready</b>' : '<em>picking pets…</em>';
  el.innerHTML = `<div class="lobbox"><div class="lbh"><b>🤝 Duo lobby</b><span>${esc(S.MAPS[map]?.name)} · ${S.MODES[mode]?.name} · 🪙 ${ECON[mode].fee} each</span></div>
    <div class="lbp"><div><b>${esc(nameOfKey(ME))}</b> <small>you</small>${st(ME)}</div><div><b>${esc(otherName)}</b>${st(other)}</div></div>
    <p class="note">${!other ? `Waiting for ${esc(otherName)} to open Pet Siege and tap Join.` : `Starts when you're both ready. Shared lives; you each have your own cash and pets. Pests have double health.`}</p>
    <div class="row"><button class="go small" id="lb-ready">${d.ready?.[ME] ? 'Not ready' : `Ready · 🪙 ${ECON[mode].fee}`}</button><button class="alt" id="lb-leave">Leave lobby</button></div></div>`;
  el.hidden = false;
  $('lb-ready').onclick = toggleReady; $('lb-leave').onclick = leaveLobby;
}
// Invites: the other player's newest open lobby (checked every few seconds on the setup screen).
async function pollInvites() {
  if (!online() || LOBBY || G || setup.practice || document.hidden) { if (!online() || LOBBY || G || setup.practice) showInvite(null); return; }
  try {
    const list = await listLobbies(BP.dbUrl()), pk = partnerKey(), now = Date.now();
    showInvite(list.find(l => S.MAPS[l.map] && l.host === pk && !l.guest && !l.go && now - Date.parse(l.t) < 30 * 60e3) || null);
  } catch { showInvite(null); }
}
function showInvite(l) {
  const el = $('invite');
  if (!l || LOBBY || G) { el.hidden = true; el.innerHTML = ''; return; }
  el.innerHTML = `<div class="invite"><span>🤝 <b>${esc(nameOfKey(l.host))}</b> invited you: ${esc(S.MAPS[l.map]?.name || l.map)} · ${esc(S.MODES[l.mode]?.name || l.mode)} · 🪙 ${ECON[l.mode]?.fee ?? '?'} each</span><button class="go small" data-join="${esc(l.id)}">Join</button></div>`;
  el.hidden = false;
}
$('invite').addEventListener('click', e => { const b = e.target.closest('[data-join]'); if (b) { b.disabled = true; joinLobby(b.dataset.join); } });
let msgT;
function setupMsg(text) { const el = $('smsg'); el.textContent = text; el.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { el.hidden = true; }, 6000); }

// ---------- 3D ----------
const loader = new GLTFLoader();
const modelCache = {};
function loadModel(id) {
  if (!modelCache[id]) modelCache[id] = new Promise(res => loader.load(`art/models/${encodeURIComponent(id)}.glb`, g => res(g.scene), undefined, () => res(null)));
  return modelCache[id];
}
const texLoader = new THREE.TextureLoader();

let hemiLight, sunLight, renderer, scene, camera, controls, board, raycaster = new THREE.Raycaster(), groundPlane;
let G = null, speed = 1, paused = false, acc = 0, last = 0, early = 0;
let towerObjs = new Map(), enemyObjs = new Map(), minionObjs = new Map(), fx = [], selected = null, placing = -1, ghost = null, hoverCell = null;
let BOSSES = [], specsUI = [];

function initThree() {
  const cv = $('cv');
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1438);
  scene.fog = new THREE.Fog(0x1a1438, 30, 60);
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  controls = new OrbitControls(camera, cv);
  controls.enableDamping = true; controls.minDistance = 7; controls.maxDistance = 32;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI / 2 - 0.01;   // drag all the way down to ground level controls.screenSpacePanning = false;
  hemiLight = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a55, 1.4); scene.add(hemiLight);
  const sun = sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-8, 16, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 50 });
  scene.add(sun);
  addEventListener('resize', resize);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  frameCamera();
}

// Rippling water: two shades and light streaks, scrolled every frame.
function waterMat([deep, light]) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), d = new THREE.Color(deep), l = new THREE.Color(light);
  x.fillStyle = '#' + d.getHexString(); x.fillRect(0, 0, 128, 128);
  let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  x.strokeStyle = '#' + l.getHexString(); x.lineCap = 'round';
  for (let i = 0; i < 26; i++) { x.globalAlpha = .25 + r() * .45; x.lineWidth = 1.5 + r() * 2; const px = r() * 128, py = r() * 128; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 8, py - 4, px + 18 + r() * 10, py); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: t, roughness: .08, metalness: .15, transparent: true, opacity: .92, emissive: deep, emissiveIntensity: .15 });
}
let curTheme = null;
// Board: grid in sim coordinates, shifted so the map's centre is the world origin.
let ambientUpd = null, spinners = [];
function buildBoard() {
  if (board) scene.remove(board);
  board = new THREE.Group();
  const { w, h } = G, MAP = S.MAPS[G.map], T = curTheme = THEMES[MAP.theme] || THEMES.meadow;
  board.position.set(-w / 2, 0, -h / 2);
  scene.add(board);
  // Sky and light.
  scene.background = new THREE.Color(T.sky); scene.fog = new THREE.Fog(T.sky, T.fogNear, T.fogFar);
  hemiLight.color.set(T.hemi[0]); hemiLight.groundColor.set(T.hemi[1]); hemiLight.intensity = T.hemi[2];
  sunLight.color.set(T.sun[0]); sunLight.intensity = T.sun[1];
  // Ground block: themed top, plain sides.
  const top = new THREE.MeshStandardMaterial({ map: T.ground(w, h) }), side = new THREE.MeshStandardMaterial({ color: T.side });
  const ground = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, h), [side, side, top, side, side, side]);
  ground.position.set(w / 2, -0.2, h / 2); ground.receiveShadow = true; board.add(ground);
  groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  if (T.outer != null) {
    const outer = new THREE.Mesh(new THREE.CircleGeometry(42, 48), new THREE.MeshStandardMaterial({ color: T.outer }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(w / 2, -0.41, h / 2); outer.receiveShadow = true; board.add(outer);
  }
  // Lava cells (swimmers only, like water), sunk a little below the ground.
  T._lava = G.lava.size && T.lava ? T.lava() : null;
  // Water cells (swimmers only), sunk a little, with the theme's floating bits.
  T._water = G.water.size ? waterMat(T.water || [0x3aa0d8, 0x7fd0f5]) : null;
  const wrnd = S.makeRng(hash(G.map + 'w'));
  for (const k of G.water) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), T._water);
    m.position.set(cx + 0.5, -0.015, cz + 0.5); m.receiveShadow = true; board.add(m);
    if (T.waterDecor && wrnd() < 0.45) { const d = T.waterDecor(wrnd); d.position.set(cx + 0.2 + wrnd() * 0.6, 0.02, cz + 0.2 + wrnd() * 0.6); board.add(d); }
  }
  for (const k of G.lava) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), T._lava || new THREE.MeshStandardMaterial({ color: 0xff5a00, emissive: 0xff4a00 }));
    m.position.set(cx + 0.5, 0.0, cz + 0.5); board.add(m);
  }
  // Scenery around the board (kept off the board and, on islands, on the beach).
  const rnd = S.makeRng(hash(G.map));
  spinners = [];
  let placed = 0;
  for (let i = 0; placed < (T.decorCount || 60) && i < 600; i++) {
    let tx, tz;
    if (T.decorMaxR) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()); tx = w / 2 + Math.cos(a) * r * (w / 2 + T.decorMaxR - 0.8); tz = h / 2 + Math.sin(a) * r * (h / 2 + T.decorMaxR - 0.8); }
    else { const a = rnd() * Math.PI * 2, r = Math.max(w, h) * 0.62 + rnd() * 10; tx = w / 2 + Math.cos(a) * r * (w / Math.max(w, h) + 0.15); tz = h / 2 + Math.sin(a) * r * (h / Math.max(w, h) + 0.25); }
    if (tx > -1.4 && tx < w + 1.4 && tz > -1.4 && tz < h + 1.4) continue;
    if (T.decorMaxR && (tz > h + 0.6 || tx > w + 0.6)) continue;   // keep the camera side of small islands clear
    const d = T.decor(rnd, placed++); if (!d) continue;
    d.position.set(tx, T.decorMaxR ? -0.22 : 0, tz); board.add(d);
    if (d.userData.spin) spinners.push(d);
  }
  // Path tiles.
  const tile = new THREE.BoxGeometry(1, 0.1, 1), pathMat = T.path(G);
  for (const k of G.cells) {
    const [cx, cz] = k.split(',').map(Number);
    const m = new THREE.Mesh(tile, pathMat(cx, cz));
    m.position.set(cx + 0.5, 0.01, cz + 0.5); m.receiveShadow = true; board.add(m);
  }
  // A burrow at the start of every lane, the den at the end.
  const starts = new Set();
  for (const p of G.paths) {
    const s0 = p.segs[0], key = s0.ax + ',' + s0.az; if (starts.has(key)) continue; starts.add(key);
    const b = T.burrow(); b.position.set(s0.ax, 0, s0.az); board.add(b);
  }
  const sN = G.paths[0].segs[G.paths[0].segs.length - 1];
  const den = T.den();
  const inside = sN.bx > 0 && sN.bx < w && sN.bz > 0 && sN.bz < h;
  den.position.set(sN.bx + (inside ? 0 : 0.2), 0, sN.bz); den.rotation.y = Math.atan2(sN.ax - sN.bx, sN.az - sN.bz) + Math.PI;
  if (inside) den.position.add(new THREE.Vector3(sN.bx - sN.ax, 0, sN.bz - sN.az).normalize().multiplyScalar(0.3));
  board.add(den);
  ambientUpd = T.ambient ? T.ambient(board, w, h, T, G) : null;
  frameCamera();
}
// Fit the whole board on screen. Tall (phone) screens look along the board's long side.
function frameCamera() {
  if (!G || !camera) return;
  const aspect = innerWidth / innerHeight, tall = aspect < 0.9, polar = 0.72;
  const across = tall ? G.h + 1.2 : G.w + 3, deep = (tall ? G.w : G.h) + 2;
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2, hf = Math.atan(Math.tan(vf) * aspect);
  const dist = Math.max((across / 2) / Math.tan(hf), (deep * Math.cos(polar) * 0.62) / Math.tan(vf)) * 1.04;
  const dir = tall ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  controls.target.set(0, 0, 0);
  camera.position.copy(dir.multiplyScalar(Math.sin(polar) * dist)).setY(Math.cos(polar) * dist);
  controls.maxDistance = dist * 1.6; controls.update();
  if (scene.fog) { const T = THEMES[S.MAPS[G.map].theme] || THEMES.meadow; scene.fog.near = Math.max(T.fogNear, dist * 1.15); scene.fog.far = Math.max(T.fogFar, dist * 2.4); }
}

// ---------- towers ----------
const pedGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.14, 24);
const ringGeo = new THREE.TorusGeometry(0.44, 0.035, 8, 32);
function rangeRing(r, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.05, r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.06;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, depthWrite: false }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.055;
  const g = new THREE.Group(); g.add(m, fill); return g;
}
function sizeHeight(spec, pet) {
  let h = pet?.kind === 'kaiju' ? 1.7 : pet?.kind === 'jaeger' ? 1.6 : 1.3;
  h *= { Huge: 1.2, Tiny: 0.75, Titanic: 1.45, Mini: 0.6 }[spec.size] || 1;
  return h;
}
function fitModel(src, height, maxW) {
  const m = src.clone(true);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
  let s = height / (size.y || 1);
  if (Math.max(size.x, size.z) * s > maxW) s = maxW / Math.max(size.x, size.z);
  m.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const wrap = new THREE.Group(); wrap.add(m); return wrap;
}
function standee(petId, height) {
  const g = new THREE.Group();
  const tex = texLoader.load(thumb(petId)); tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(height, height), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
  card.position.y = height / 2 + 0.05; card.castShadow = true;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a3366 }));
  g.add(card, stand); g.userData.billboard = true; return g;
}
// Finish looks on 3D pets, the same as in Brawl Pets (app.js styleModel): the model's own texture is gradient-mapped
// into the finish's colours, its shine changes, and it glows in time (Electric flickers; Glitch flashes a corrupted
// copy of its texture; Rainbow cycles its glow through the hues). Materials are made once per pet + finish and shared
// by every copy of that pet; the glow is driven for all of them at once in finishTick().
const V3D = {
  Frost: { map: ['#ffffff', '#dff7ff', '#8fd4ff', '#3f86cc'], amt: .75, wash: .15, lift: .3, rough: .15, metal: .1, glow: [.3, .55, .75], pulse: 3.2 },
  Aqua: { map: ['#e6ffff', '#6ff0ff', '#1aa8d8', '#0a5a9a'], amt: .65, wash: .15, lift: .15, rough: .1, metal: .05, glow: [.1, .45, .55], pulse: 2.4 },
  Cosmic: { map: ['#fff0ff', '#d79bff', '#7a3cff', '#1a0a4a'], amt: .5, wash: .12, rough: .3, metal: .35, glow: [.45, .2, .8], pulse: 2.6 },
  Electric: { map: ['#ffffff', '#9fe8ff', '#3f8cff', '#2a1a8a'], amt: .58, wash: .15, rough: .3, metal: .3, glow: [.55, .85, 1], flicker: true },
  Meteor: { map: ['#fff3b0', '#ffb030', '#e8401a', '#4a0800'], amt: .65, wash: .2, rough: .45, metal: .2, glow: [1, .4, .08], pulse: 1.6 },
  Toxic: { map: ['#f4ffb0', '#a8ff3a', '#22c93a', '#063a18'], amt: .65, wash: .2, rough: .25, metal: .1, glow: [.45, 1, .15], pulse: 1.8 },
  Shadow: { map: ['#cdb4ff', '#6a3cf0', '#22094f', '#030008'], amt: .62, wash: .18, dark: .35, rough: .6, metal: .15, glow: [.5, .25, 1], pulse: 2.6, low: true },
  Rainbow: { rough: .25, metal: .15, rainbow: true },
  Glitch: { glitch: true },
};
const FIN_ROUGH = .8, FIN_EASE = .4, FIN_TEX = 512;
const finCache = new Map(), finMats = new Map();   // pet|finish -> Map(original material -> finished one); finish -> [materials]
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function texCanvas(img) {
  const w0 = img.width || img.videoWidth, h0 = img.height || img.videoHeight, k = Math.min(1, FIN_TEX / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height); return c;
}
function finGradMap(x, w, h, stops) {
  const cols = stops.map(hexRGB), d = x.getImageData(0, 0, w, h), p = d.data, n = cols.length - 1;
  for (let i = 0; i < p.length; i += 4) {
    const l = 1 - (p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114) / 255, f = Math.min(n - 1e-6, l * n), k = Math.floor(f), t = f - k;
    for (let c = 0; c < 3; c++) p[i + c] = cols[k][c] + (cols[k + 1][c] - cols[k][c]) * t;
  }
  return d;
}
function finRecolor(c, v) {
  const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
  if (v.dark) { x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgba(40,20,80,${v.dark})`; x.fillRect(0, 0, w, h); }
  const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d', { willReadFrequently: true });
  mx.drawImage(c, 0, 0); mx.putImageData(finGradMap(mx, w, h, v.map), 0, 0);
  x.globalCompositeOperation = 'color'; x.globalAlpha = v.amt; x.drawImage(m, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = v.wash; x.drawImage(m, 0, 0);
  if (v.lift) { x.globalCompositeOperation = 'screen'; x.globalAlpha = v.lift; x.drawImage(m, 0, 0); }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}
function finGlitch(c) {
  const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height;
  const sI = x.getImageData(0, 0, w, h), d = x.createImageData(w, h), a = sI.data, b = d.data, sh = Math.round(w * .02);
  for (let y = 0; y < h; y++) {
    const off = (y >> 4) % 3 === 0 ? Math.round(w * .04 * Math.sin(y * 7.1)) : 0;
    for (let xx = 0; xx < w; xx++) {
      const o = (y * w + xx) * 4, at = dx => (y * w + Math.min(w - 1, Math.max(0, xx + off + dx))) * 4;
      b[o] = a[at(sh)] >> 5 << 5; b[o + 1] = a[at(0) + 1] >> 5 << 5; b[o + 2] = a[at(-sh) + 2] >> 5 << 5; b[o + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0); return c;
}
function texLike(orig, canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.flipY = orig.flipY; t.wrapS = orig.wrapS; t.wrapT = orig.wrapT; t.colorSpace = orig.colorSpace || THREE.SRGBColorSpace;
  t.offset.copy(orig.offset); t.repeat.copy(orig.repeat); t.rotation = orig.rotation; t.center.copy(orig.center); t.channel = orig.channel;
  t.needsUpdate = true; return t;
}
function finishMaterial(orig, finish) {
  const v = V3D[finish]; if (!v || !orig?.isMeshStandardMaterial) return orig;
  const m = orig.clone(), img = orig.map?.image;
  if (v.rough != null) m.roughness = v.rough + (FIN_ROUGH - v.rough) * FIN_EASE;
  if (v.metal != null) m.metalness = v.metal * (1 - FIN_EASE);
  try {
    if (img && v.map) { m.map = texLike(orig.map, finRecolor(texCanvas(img), v)); }
    if (img && v.glitch) { m.userData.clean = orig.map; m.userData.bad = texLike(orig.map, finGlitch(texCanvas(img))); m.userData.next = performance.now() + 600 + Math.random() * 1800; }
  } catch (e) { console.warn('finish texture', e); }
  if (v.glow || v.rainbow) { m.emissiveMap = m.map || null; m.emissive = new THREE.Color(0, 0, 0); m.emissiveIntensity = 1; }
  m.userData.fin = finish; m.userData.ph = Math.random() * 6.28;
  (finMats.get(finish) || finMats.set(finish, []).get(finish)).push(m);
  return m;
}
// Give a freshly fitted model its finish look (shared materials per pet + finish).
function applyFinish(model, petId, finish) {
  if (!finish || !V3D[finish]) return;
  const key = petId + '|' + finish; let map = finCache.get(key);
  if (!map) finCache.set(key, map = new Map());
  model.traverse(o => {
    if (!o.isMesh) return;
    const one = mt => { if (!map.has(mt)) map.set(mt, finishMaterial(mt, finish)); return map.get(mt); };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}
// Every frame: glows breathe (or flicker), Rainbow cycles hues, Glitch flashes its corrupted texture now and then.
const _fc = new THREE.Color();
function finishTick(time) {
  const now = performance.now();
  for (const [finish, mats] of finMats) {
    const v = V3D[finish];
    for (const m of mats) {
      if (v.glow) {
        const k = (v.flicker ? (Math.random() < .05 ? .9 : .2 + .06 * Math.sin(time * 9)) : .28 + .16 * Math.sin(time / v.pulse * Math.PI * 2 + m.userData.ph)) * (v.low ? .7 : 1);
        m.emissive.setRGB(v.glow[0] * k, v.glow[1] * k, v.glow[2] * k);
      } else if (v.rainbow) { _fc.setHSL((time * 0.25 + m.userData.ph / 6.28) % 1, 1, 0.5); m.emissive.copy(_fc).multiplyScalar(0.35); }
      else if (v.glitch && m.userData.bad && now > m.userData.next) {
        const on = m.map !== m.userData.bad;
        m.map = on ? m.userData.bad : m.userData.clean; m.needsUpdate = true;
        m.userData.next = now + (on ? 70 + Math.random() * 90 : 700 + Math.random() * 1800);
      }
    }
  }
}
function makeTowerVisual(spec, forGhost = false) {
  const pet = BYID[spec.pet];
  const root = new THREE.Group();
  const kc = KIND_COLOR[pet?.kind] ?? 0x4dc3ff;
  const ped = new THREE.Mesh(pedGeo, new THREE.MeshStandardMaterial({ color: 0x2c2552, roughness: .6, transparent: forGhost, opacity: forGhost ? .6 : 1 }));
  ped.position.y = 0.07; ped.receiveShadow = true; ped.castShadow = !forGhost;
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: kc, emissive: kc, emissiveIntensity: .6 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.14;
  root.add(ped, ring);
  if (spec.finish && S.FINISHES[spec.finish]) {
    const fc = S.FINISHES[spec.finish].color;
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: fc }));
    glow.rotation.x = Math.PI / 2; glow.position.y = 0.16; root.add(glow);
    root.userData.glow = glow;
  }
  const body = new THREE.Group(); body.position.y = 0.14; root.add(body);
  root.userData.body = body;
  const h = sizeHeight(spec, pet);
  if (MODELS.has(spec.pet)) {
    loadModel(spec.pet).then(src => {
      const v = src ? fitModel(src, h, 1.15 * (h / 1.0)) : standee(spec.pet, h);
      if (src && !forGhost) applyFinish(v, spec.pet, spec.finish);
      if (forGhost) v.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .55; } });
      body.add(v); if (v.userData.billboard) root.userData.billboard = v;
    });
  } else {
    const v = standee(spec.pet, h * 0.95); body.add(v); root.userData.billboard = v;
  }
  return root;
}

// ---------- pests ----------
const PEST_LOOK = {
  grub:    { color: 0x8fd14f, body: [0.32, 0.26, 0.42] },
  skitter: { color: 0xff6b4a, body: [0.2, 0.17, 0.24], legs: 1 },
  beetle:  { color: 0x3b3f8f, body: [0.36, 0.3, 0.4], shell: 0x262a66 },
  ghost:   { color: 0xe8e4ff, body: [0.28, 0.26, 0.3], wings: 0xffffff, ghost: 1 },
  glow:    { color: 0xffe14a, body: [0.3, 0.26, 0.46], emissive: 1 },
  mom:     { color: 0xc04bd6, body: [0.5, 0.42, 0.56], legs: 1 },
  gremlin: { color: 0x5be0c0, body: [0.26, 0.24, 0.28], wings: 0x2e8c78, ears: 1 },
  boss:    { color: 0x4a2a7a, body: [0.9, 0.8, 0.95], ears: 1, emissive: 0 },
};
// Animated Meshy pests (docs/siege/pests/<type>.glb, made by engine/siege_pests.py). Length = nose to tail on the board.
// If a file is missing the code-built pest below is used instead.
const PEST_GLB = { grub: 0.62, skitter: 0.5, beetle: 0.7, ghost: 0.66, glow: 0.72, mom: 1.0, gremlin: 0.8 };
// The Ghostmoth was rigged with their wingspan squashed to 40% (so Meshy laid the spine front to back);
// stretch them back out sideways here.
const PEST_WIDEN = { ghost: 2.5 };
const pestGlb = {};   // type -> { scene, clip } once loaded, null if missing
function loadPests() {
  return Promise.all(Object.keys(PEST_GLB).map(t => t in pestGlb ? null : new Promise(res => loader.load(`siege/pests/${t}.glb?v=5`,
    g => { pestGlb[t] = { scene: g.scene, clip: g.animations[0] || null }; res(); }, undefined, () => { pestGlb[t] = null; res(); }))));
}
// Summoner walkers: docs/siege/walkers/<plush-id>.glb, rigged by Meshy with a walk clip (see engine/walkers.py).
let walkerIds = null;
const walkerGlb = {};   // plush id -> { scene, clip } once loaded, null if it has none
// Projectile models (docs/siege/projectiles, made from Meshy models by engine/usdz_to_glb.py): [file, length in tiles, motion].
// bullet: flies tip-first (the models point along -X); spin: a shuriken lying flat and spinning; tumble: rolls end over end.
const PROJ = {
  'Damage Dealer': ['damage-dealer', 0.45, 'bullet'], Marksman: ['marksman', 0.55, 'bullet'],
  Assassin: ['assassin', 0.45, 'spin'], Controller: ['controller', 0.34, 'tumble'], Artillery: ['artillery', 0.48, 'tumble'],
  Candy: ['candy', 0.55, 'tumble'],
};
const projGlb = {};
function loadProjectiles(roles) {
  return Promise.all([...new Set(roles)].filter(r => PROJ[r] && !(r in projGlb)).map(r => new Promise(res => loader.load(`siege/projectiles/${PROJ[r][0]}.glb?v=1`, g => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), size = box.getSize(V(0, 0, 0)), c = box.getCenter(V(0, 0, 0));
    const k = PROJ[r][1] / Math.max(size.x, size.y, size.z);
    // simplified meshes have rough normals: flat shading + both sides keeps the lighting clean
    m.traverse(o => { if (o.isMesh) { o.material.flatShading = true; o.material.side = THREE.DoubleSide; o.castShadow = false; } });
    m.scale.setScalar(k); m.position.set(-c.x * k, -c.y * k, -c.z * k);
    projGlb[r] = m; res();
  }, undefined, () => res()))));
}
// wrap (aims at the target) > spin (animated) > orient (fixed turn so the model faces forward) > model
function projMesh(role) {
  const src = projGlb[role]; if (!src) return null;
  const kind = PROJ[role][2], wrap = new THREE.Group(), spin = new THREE.Group(), orient = new THREE.Group();
  orient.add(src.clone()); spin.add(orient); wrap.add(spin);
  if (kind === 'bullet') orient.rotation.y = Math.PI / 2;   // -X tip -> +Z (forward)
  if (kind === 'spin') orient.rotation.x = Math.PI / 2;     // lie the shuriken flat
  wrap.rotation.order = 'YXZ';
  return { wrap, spin, kind };
}
function aim(wrap, from, to) { const d = to.clone().sub(from); wrap.rotation.y = Math.atan2(d.x, d.z); wrap.rotation.x = -Math.atan2(d.y, Math.hypot(d.x, d.z)); }
// a shot with the class's projectile model; false if this class has none (or it hasn't loaded)
function projectileFx(role, from, to, color) {
  if (role === 'Olympian') { peaFx(from, to, color); return true; }
  const p = projMesh(role); if (!p) return false;
  const { wrap, spin, kind } = p, dur = Math.min(0.3, Math.max(0.1, from.distanceTo(to) / 18));
  aim(wrap, from, to);
  const tumble = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize();
  let last = 0;
  gfx(wrap, dur, f => {
    wrap.position.lerpVectors(from, to, f); wrap.position.y += Math.sin(f * Math.PI) * 0.1;
    const dt = (f - last) * dur; last = f;
    if (kind === 'spin') spin.rotation.y += dt * 40;
    else if (kind === 'tumble') spin.rotateOnAxis(tumble, dt * 18);
    else spin.rotation.z += dt * 25;   // bullets roll
    if (Math.random() < 0.6) {   // a short glowing trail in the finish / pet color
      const t = new THREE.Mesh(sphGeo, glowMat(color, 0.5)); t.position.copy(wrap.position); const s = 0.05;
      gfx(t, 0.18, g2 => { t.scale.setScalar(s * (1 - g2)); t.material.opacity = 0.5 * (1 - g2); });
    }
  });
  return true;
}
async function loadWalkers(petIds) {
  if (!walkerIds) walkerIds = new Set(await fetch('siege/walkers/index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []));
  return Promise.all([...new Set(petIds)].filter(id => walkerIds.has(id) && !(id in walkerGlb)).map(id => new Promise(res => loader.load(`siege/walkers/${id}.glb?v=1`,
    g => { walkerGlb[id] = fitWalker(g.scene, g.animations[0] || null); res(); }, undefined, () => { walkerGlb[id] = null; res(); }))));
}
// Measure a walker once, from its skinned vertices (Meshy rigs in centimetres under a 0.01 armature, so the
// rest-pose box is far off from what's drawn): scale to WALKER_H tall, feet on the ground, centred.
function fitWalker(scene, clip) {
  const m = cloneSkinned(scene); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m, true), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = WALKER_H / (size.y || 1);
  return { scene, clip, k, off: new THREE.Vector3(-c.x * k, -box.min.y * k, -c.z * k) };
}
const WALKER_H = 0.7;   // a level-0 walker's height, in tiles
const WALKER_BIG = 2;   // every walker drawn twice as big (looks only; the sim is unchanged)
function glbWalker(petId) {
  const src = walkerGlb[petId]; if (!src) return null;
  const m = cloneSkinned(src.scene);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  m.scale.setScalar(src.k); m.position.copy(src.off);
  const wrap = new THREE.Group(); wrap.add(m);
  let mixer = null;
  if (src.clip) { mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(src.clip); a.time = Math.random() * src.clip.duration; a.play(); }
  return { obj: wrap, mixer };
}
function glbPest(type) {
  const src = pestGlb[type]; if (!src) return null;
  const m = cloneSkinned(src.scene);
  const flap = type === 'gremlin' && !src.clip ? { value: 0 } : null, beat = { value: Math.random() };   // unrigged flyer: wings hinged in the shader
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); o.userData.own = 1;
    if (flap) flapMaterial(o.material, o.geometry, flap, beat);
    if (type === 'ghost') { o.material.transparent = true; o.material.opacity = .6; o.material.depthWrite = false; }} });
  // Size by the rest pose: longest flat side = the pest's length, feet on the ground.
  const wx = PEST_WIDEN[type] || 1; m.scale.set(wx, 1, 1);
  const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
  const k = PEST_GLB[type] / (Math.max(size.x, size.z) || 1); m.scale.set(wx * k, k, k);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const wrap = new THREE.Group(); wrap.add(m);
  let mixer = null;
  if (src.clip) { mixer = new THREE.AnimationMixer(m); const a = mixer.clipAction(src.clip); a.time = Math.random() * src.clip.duration; a.play(); }
  return { obj: wrap, mixer, flap, beat, height: b2.max.y - b2.min.y };
}
const sphere = new THREE.SphereGeometry(1, 20, 14);
const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }), eyeB = new THREE.MeshStandardMaterial({ color: 0x111111 });
const pestMats = {};
function pestMat(type) {
  if (!pestMats[type]) {
    const L = PEST_LOOK[type];
    pestMats[type] = new THREE.MeshStandardMaterial({ color: L.color, roughness: .55, emissive: L.emissive ? L.color : 0x000000, emissiveIntensity: L.emissive ? .55 : 0,
      transparent: !!L.ghost, opacity: L.ghost ? .55 : 1 });
  }
  return pestMats[type];
}
const PEST_SIZE = 2;
function makePest(e) {
  const L = PEST_LOOK[e.type], g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  let [rx, ry, rz] = L.body;
  const gp = e.type !== 'boss' && glbPest(e.type);
  if (gp) { body.add(gp.obj); g.userData.mixer = gp.mixer; g.userData.flap = gp.flap; g.userData.beatU = gp.beat; g.userData.beat = gp.beat.value; g.userData.glb = 1; ry = gp.height / 2; }
  else {
  const b = new THREE.Mesh(sphere, pestMat(e.type)); b.scale.set(rx, ry, rz); b.position.y = ry; b.castShadow = true; body.add(b);
  if (L.shell) { const sh = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: L.shell, roughness: .25, metalness: .3 })); sh.scale.set(rx * 1.08, ry * 0.8, rz * 1.02); sh.position.set(0, ry * 1.25, -rz * 0.12); body.add(sh); }
  for (const s of [-1, 1]) {
    const ew = new THREE.Mesh(sphere, eyeW); ew.scale.setScalar(rx * 0.32); ew.position.set(s * rx * 0.38, ry * 1.35, rz * 0.72); body.add(ew);
    const eb = new THREE.Mesh(sphere, eyeB); eb.scale.setScalar(rx * 0.16); eb.position.set(s * rx * 0.38, ry * 1.37, rz * 0.72 + rx * 0.22); body.add(eb);
    if (L.legs) for (const z of [-0.5, 0, 0.5]) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, rx * 0.9), eyeB); lg.rotation.z = s * 1.1; lg.position.set(s * rx * 0.95, ry * 0.4, z * rz); body.add(lg); }
    if (L.wings) { const w = new THREE.Mesh(new THREE.CircleGeometry(rx * 0.95, 16), new THREE.MeshStandardMaterial({ color: L.wings, transparent: true, opacity: .55, side: THREE.DoubleSide })); w.position.set(s * rx * 0.95, ry * 1.45, -rz * 0.2); w.rotation.set(0, s * 0.4, s * 0.5); body.add(w); g.userData.wings = (g.userData.wings || []).concat(w); }
    if (L.ears) { const ear = new THREE.Mesh(new THREE.ConeGeometry(rx * 0.22, rx * 0.6, 6), pestMat(e.type)); ear.position.set(s * rx * 0.55, ry * 1.95, 0); ear.rotation.z = -s * 0.4; body.add(ear); }
  }
  }
  if (e.type !== 'boss') {   // pests are drawn PEST_SIZE times bigger than their base size (looks only)
    const inner = new THREE.Group(); inner.scale.setScalar(PEST_SIZE);
    while (body.children.length) inner.add(body.children[0]);
    body.add(inner); ry *= PEST_SIZE;
  }
  if (e.type === 'boss') {
    g.userData.bossCode = body;
    const bp = bossPetFor(G.wave);
    if (bp && MODELS.has(bp.id)) loadModel(bp.id).then(src => {
      if (!src || !g.parent) return;
      const k = BOSS_SIZE[bp.size] || 1, v = fitModel(src, 2.2 * k, 2.4 * k);
      if (bp.finish) applyFinish(v, 'boss:' + bp.id, bp.finish);   // its own materials, so pest tints don't touch the placed pets
      else v.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
      body.clear(); body.add(v);
    });
    const ac = bp?.finish && S.FINISHES[bp.finish] ? S.FINISHES[bp.finish].color : 0xffc93c;
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), new THREE.MeshBasicMaterial({ color: ac, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }));
    aura.rotation.x = -Math.PI / 2; aura.position.y = 0.05; g.add(aura); g.userData.aura = aura;
  }
  // Health bar (billboard).
  const hb = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.08), new THREE.MeshBasicMaterial({ color: 0x1b1530, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.06), new THREE.MeshBasicMaterial({ color: e.type === 'boss' ? 0xff5d6c : 0x5fe39a, depthTest: false }));
  fg.position.z = 0.001; bg.renderOrder = 5; fg.renderOrder = 6; hb.add(bg, fg);
  hb.position.y = (e.type === 'boss' ? 2.6 : ry * 2 + 0.35); hb.scale.setScalar(e.type === 'boss' ? 2.2 : 1); hb.visible = false;
  g.add(hb); g.userData.hb = hb; g.userData.fg = fg;
  g.userData.phase = (e.id * 1.7) % 6.28;
  board.add(g);
  return g;
}

// A Summoner's walker (placeholder until it gets its own model): a little plush blob, bigger when it has more health.
function makeMinion(m) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  if (m.gem) return makeCrystal(m, g, body);
  const s = WALKER_BIG * Math.min(2, Math.max(1, Math.sqrt(m.max / S.ROLES.Summoner.dmg)));   // 2-4x: bigger with more health
  const pet = G.towers.find(t => t.id === m.t)?.spec.pet, w = pet && glbWalker(pet);
  if (w) { body.add(w.obj); g.userData.mixer = w.mixer; g.userData.s = s; board.add(g); return g; }
  const mat = new THREE.MeshStandardMaterial({ color: KIND_COLOR.plush, roughness: 0.9 });
  const b = new THREE.Mesh(sphere, mat); b.scale.set(0.13, 0.15, 0.13); b.position.y = 0.15; b.castShadow = true; body.add(b);
  for (const k of [-1, 1]) {
    const ear = new THREE.Mesh(sphere, mat); ear.scale.setScalar(0.05); ear.position.set(k * 0.09, 0.29, 0); body.add(ear);
    const ew = new THREE.Mesh(sphere, eyeB); ew.scale.setScalar(0.025); ew.position.set(k * 0.05, 0.19, 0.115); body.add(ew);
  }
  g.userData.s = s; board.add(g);
  return g;
}

// ---------- effects ----------
const fxSphere = new THREE.SphereGeometry(0.07, 8, 6);
const confettiGeo = new THREE.BoxGeometry(0.07, 0.07, 0.02);
const CONF = [0xff6b7a, 0xffc93c, 0x4dc3ff, 0x5fe39a, 0xb57bff, 0xff7ad9];
function addFx(o) { fx.push(o); board.add(o.mesh); }
function shotFx(from, to, color) {
  const m = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color }));
  addFx({ mesh: m, t: 0, dur: 0.14, upd(f) { m.position.lerpVectors(from, to, f); m.position.y += Math.sin(f * Math.PI) * 0.25; } });
}
function ringFx(x, z, r, color, dur = 0.35) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.1, z);
  addFx({ mesh: m, t: 0, dur, upd(f) { m.scale.setScalar(Math.max(0.01, r * f)); m.material.opacity = 0.8 * (1 - f); } });
}
function zapFx(a, b, color = 0xffe14a) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, new THREE.Vector3((a.x + b.x) / 2 + .15, a.y + .2, (a.z + b.z) / 2 - .1), b]);
  const m = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
  addFx({ mesh: m, t: 0, dur: 0.12, upd() {} });
}
// Electric finish: a crackling chain-lightning arc from the hit pest to the next one. A white-hot core in an electric-blue
// glow re-strikes a few times (three jagged shapes flicker in turn), with a thin fork, a flash and pale-gold sparks where
// it lands, and a little static crackle around the zapped pest. Crowd budget (an Artist zaps every beat): full looks for
// the first few at once, then a single quick arc, then just a thin flicker line.
const ELEC = { core: 0xffffff, glow: 0x5aa8ff, deep: 0x3a4cff, spark: 0xfff2a8 };
let elecRecent = [];
function arcMesh(curve, r, color, op, seg = 16) {   // drawn over the pests, so the arc never hides inside a body
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 5), glowMat(color, op)); m.material.depthTest = false; m.renderOrder = 5; return m;
}
// a jagged arc that leaps up over the pests between a and b
function arcCurve(a, b, n, amp) {
  const lift = 0.12 + Math.min(0.3, a.distanceTo(b) * 0.25), pts = jagged(a, b, n, amp).points;
  pts.forEach((p, i) => { p.y += Math.sin(i / (pts.length - 1) * Math.PI) * lift; });
  return new THREE.CatmullRomCurve3(pts);
}
// a small hot flash (flashLight is sized for big blasts)
function zapFlash(p, size, dur = 0.16) {
  const m = new THREE.Mesh(sphGeo, glowMat(ELEC.glow, 0.7)); m.material.depthTest = false; m.renderOrder = 5; m.position.copy(p);
  const w = new THREE.Mesh(sphGeo, glowMat(ELEC.core, 0.9)); w.material.depthTest = false; w.renderOrder = 6; w.position.copy(p);
  const g = new THREE.Group(); g.add(m, w);
  gfx(g, dur, f => { m.scale.setScalar(size * (0.7 + 0.6 * f)); m.material.opacity = 0.7 * (1 - f); w.scale.setScalar(size * 0.4 * (1 - f)); w.material.opacity = 0.9 * (1 - f); });
}
function electricFx(a, b) {
  const now = performance.now(); elecRecent = elecRecent.filter(t => now - t < 350); elecRecent.push(now);
  const busy = elecRecent.length, full = busy <= 4, light = busy > 10;
  const d = a.distanceTo(b), amp = Math.min(0.22, 0.08 + d * 0.08), n = Math.max(4, Math.round(d * 5));
  if (light) {   // a crowd: one thin flickering line, nothing else
    const geo = new THREE.BufferGeometry().setFromPoints(arcCurve(a, b, n, amp).getPoints(n * 2));
    const m = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: ELEC.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); m.renderOrder = 5;
    gfx(m, 0.14, f => { m.material.opacity = (1 - f) * (0.5 + 0.5 * Math.random()); });
    return;
  }
  // the arc: a few jagged shapes that take turns, so it crackles and re-strikes instead of sitting still
  const shapes = full ? 3 : 1, g = new THREE.Group(), forms = [];
  for (let i = 0; i < shapes; i++) {
    const c = arcCurve(a, b, n, amp), form = new THREE.Group();
    form.add(arcMesh(c, 0.014, ELEC.core, 1), arcMesh(c, 0.05, ELEC.glow, 0.5));
    if (full) form.add(arcMesh(c, 0.11, ELEC.deep, 0.18, 10));
    if (full && i === 0) {   // a short fork off the middle of the arc
      const p = c.getPoint(rr(0.35, 0.65)), q = p.clone().add(V(rr(-0.35, 0.35), rr(0.05, 0.3), rr(-0.35, 0.35)));
      form.add(arcMesh(jagged(p, q, 3, 0.08), 0.01, ELEC.core, 0.9, 6), arcMesh(jagged(p, q, 3, 0.08), 0.035, ELEC.glow, 0.4, 6));
    }
    forms.push(form); g.add(form);
  }
  const dur = full ? 0.26 : 0.16;
  gfx(g, dur, f => {
    const k = Math.min(shapes - 1, Math.floor(f * shapes * 1.6) % shapes);
    forms.forEach((form, i) => { form.visible = i === k; });
    const fade = (1 - f) * (0.55 + 0.45 * Math.random());
    g.traverse(o => { if (o.isMesh) { o.material.opacity = (o.userData.op ??= o.material.opacity) * fade; } });
  });
  // where it lands: a bright flash and sparks; where it leaves: a little spark too
  zapFlash(b, full ? 0.16 : 0.1);
  sparks(b.x, b.y, b.z, ELEC.spark, full ? 7 : 3, 2.4, 0.35, 0.03);
  if (!full) return;
  sparks(a.x, a.y, a.z, ELEC.glow, 3, 1.6, 0.25, 0.025);
  // static crackle around the zapped pest: tiny arcs that snap on and off for a moment
  for (let i = 0; i < 3; i++) {
    const ang = rr(0, Math.PI * 2), r0 = rr(0.12, 0.2), p = V(b.x + Math.cos(ang) * r0, b.y + rr(-0.12, 0.18), b.z + Math.sin(ang) * r0);
    const q = V(b.x + Math.cos(ang + rr(0.9, 1.6)) * r0, b.y + rr(-0.12, 0.18), b.z + Math.sin(ang + rr(0.9, 1.6)) * r0);
    const c = jagged(p, q, 3, 0.06), arc = new THREE.Group(); arc.add(arcMesh(c, 0.008, ELEC.core, 1, 6), arcMesh(c, 0.028, ELEC.glow, 0.5, 6));
    gfx(arc, 0.32, f => { arc.visible = Math.random() < 0.6; arc.children.forEach((m, j) => { m.material.opacity = (j ? 0.5 : 1) * (1 - f); }); }, 0.04 + i * 0.05);
  }
}
function popFx(x, z, big) {
  for (let i = 0; i < (big ? 60 : 14); i++) {
    const m = new THREE.Mesh(confettiGeo, new THREE.MeshBasicMaterial({ color: CONF[i % CONF.length], side: THREE.DoubleSide }));
    const v = new THREE.Vector3((Math.random() - .5) * 2.4, 2 + Math.random() * 2.2, (Math.random() - .5) * 2.4).multiplyScalar(big ? 1.6 : 1);
    m.position.set(x, 0.3, z);
    const spin = new THREE.Vector3(Math.random() * 12, Math.random() * 12, 0);
    addFx({ mesh: m, t: 0, dur: 0.9, last: 0, upd(f) {
      const dt = (f - this.last) * this.dur; this.last = f;
      v.y -= 9 * dt; m.position.addScaledVector(v, dt); if (m.position.y < 0.05) { m.position.y = 0.05; v.multiplyScalar(0.5); }
      m.rotation.x += spin.x * dt; m.rotation.y += spin.y * dt; m.material.transparent = true; m.material.opacity = 1 - Math.max(0, f - .6) / .4;
    } });
  }
}
const floatTxt = (text, x, z, color = '#ffc93c') => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const ctx = c.getContext('2d'); ctx.font = '32px "Lilita One", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.strokeText(text, 64, 36); ctx.fillStyle = color; ctx.fillText(text, 64, 36);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sp.scale.set(1, 0.38, 1); sp.position.set(x, 1, z); sp.renderOrder = 9;
  addFx({ mesh: sp, t: 0, dur: 0.9, upd(f) { sp.position.y = 1 + f * 0.8; sp.material.opacity = 1 - f; } });
};

// ---------- game flow ----------
// ---------- starting a game ----------
let NET = null, RUN = null;   // NET: co-op lockstep (duo games); RUN: { id, mode, paid } for a game played for coins
const meP = () => G.players.find(p => p.id === ME) || G.players[0];

// Pay the entry fee: saves the run, so the fee comes off your balance. Returns the run id, or null.
async function payFee(mode, map, duo) {
  const fee = ECON[mode].fee, id = `b${Date.now()}-6`;
  try {
    await BP.sync();
    if (BP.coins() < fee) throw new Error('poor');
    const r = await fetch(`${BP.dbUrl()}/siege/${ME}/${id}.json`, { method: 'PUT',
      body: JSON.stringify({ map, mode, fee, t: new Date().toISOString(), ...(duo ? { duo } : {}) }) });
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
    BP.sync().then(renderAcct, () => {});
    return id;
  } catch (e) { alert(dbErr(e)); return null; }
}
async function playSolo() {
  const sp = specs(); if (!sp.length) return;
  let run = null;
  if (real()) {
    $('play').disabled = true;
    run = await payFee(setup.mode, setup.map, '');
    $('play').disabled = false;
    if (!run) return;
  }
  startGame({ map: setup.map, mode: setup.mode, seed: (Date.now() & 0x7fffffff) || 1, players: [{ id: ME, name: 'You', loadout: sp }], run });
}
async function startDuo(d) {
  if (LOBBY.started) return;
  LOBBY.started = true;
  const other = LOBBY.host ? d.guest : d.host;
  const players = [d.host, d.guest].map(k => ({ id: k, name: nameOfKey(k), loadout: decodeLoadout(d.ready[k]).filter(s => BYID[s.pet]).map(withRole) }));
  NET = new Lockstep(LOBBY.lobby, ME, other, { tps: S.TPS, isHost: LOBBY.host });
  const run = await payFee(d.mode, d.map, LOBBY.lobby.id);
  if (!run) { await NET.leave(); NET = null; closeLobby(); return; }
  startGame({ map: d.map, mode: d.mode, seed: d.go.seed, players, run });
  netUpdate(LOBBY.lobby.data);
}
function startGame({ map, mode, seed, players, run }) {
  G = S.newGame({ map, mode, seed, players, infinite: !run }); gameT0 = new Date().toISOString();
  BOSSES = pickBosses(seed, Math.floor(G.maxWaves / 10));
  RUN = run ? { id: run, mode, paid: null } : null;
  specsUI = meP().loadout;
  $('setup').hidden = true; $('game').hidden = false; $('endbox').hidden = true; $('netwait').hidden = true;
  $('pause').hidden = !!NET;
  if (!renderer) initThree();
  resize();
  for (const o of towerObjs.values()) o.removeFromParent();
  towerObjs.clear(); enemyObjs.clear(); minionObjs.clear(); orbObjs.clear(); holeObjs.clear(); bubObjs.clear(); gasObjs.clear(); jag.reset(); toy.reset(); alch.reset(); pat.reset(); pris.reset(); fx = []; toxBubbles = 0; selected = null; placing = -1; speed = 1; paused = false; ghost = null; selRing = null; acc = 0;
  buildBoard();
  // Preload loadout models so placing is instant.
  const all = players.flatMap(p => p.loadout);
  Promise.all(all.filter(s => MODELS.has(s.pet)).map(s => loadModel(s.pet)).concat(BOSSES.map(b => loadModel(b.id)), [loadPests(), loadWalkers(all.map(s => s.pet)), loadProjectiles(all.map(s => s.role))])).then(() => { $('loading').hidden = true; });
  setTimeout(() => { $('loading').hidden = true; }, 8000);
  $('loading').hidden = false;
  drawHotbar(); drawHud(); drawPanel();
  last = performance.now();
  if (!looping) { looping = true; raf(frame); }
}

// A move from this player. Solo: runs now. Duo: checked here, then sent to run on a tick both browsers agree on.
function cmd(c) {
  if (NET) {
    const me = meP();
    let ok = G.phase !== 'won' && G.phase !== 'lost';
    if (c.t === 'place') {
      const spec = me.loadout[c.slot];
      ok = ok && !!spec && S.canPlace(G, c.cx, c.cz, spec) && me.cash >= S.towerStats(spec, 0).cost;
      if (ok) ringFx(c.cx + 0.5, c.cz + 0.5, 0.6, 0x4dc3ff, 0.6);
    }
    if (ok) NET.send(c, G.tick, speed);
    return ok;
  }
  const ok = S.apply(G, { p: ME, ...c });
  handleEvents(); drawHud(); drawHotbar(); drawPanel();
  return ok;
}
function runCmd(c) { if (c.t === 'speed') speed = c.v; else S.apply(G, c); }

// ---------- co-op ----------
let snapAt = 0, goneTold = false;
function netUpdate(d) {
  if (!NET || !G) return;
  NET.update(d);
  if (!d) return;
  // a split: the host sends its whole game, the guest takes it
  if (NET.isHost && NET.split(d) && performance.now() - snapAt > 3000) {
    snapAt = performance.now();
    NET.lobby.put('snap', `${G.tick}|${S.snapshot(G)}`).catch(() => {});
  }
  if (!NET.isHost && d.snap && d.snap !== NET.snapSeen) {
    const first = NET.snapSeen === '';
    NET.snapSeen = d.snap;
    if (!first || G.tick > 0) {
      const i = d.snap.indexOf('|');
      S.restore(G, d.snap.slice(i + 1)); NET.myHashes.clear(); rebuildTowers(); acc = 0;
    }
  }
}
function rebuildTowers() {
  for (const o of towerObjs.values()) o.removeFromParent();
  towerObjs.clear();
  for (const t of G.towers) {
    const o = makeTowerVisual(t.spec); o.position.set(t.x, 0, t.z); o.userData.t = t; o.userData.hop = 0; o.userData.lvl = t.level;
    board.add(o); towerObjs.set(t.id, o);
  }
  selected = null; drawPanel(); updateSelRing(); drawHud(); drawHotbar();
}
function netStatus() {
  const el = $('netwait'), other = nameOfKey(NET.other);
  if (NET.kicked) { G.phase = 'lost'; showEnd('lost', `You lost connection, so ${esc(other)} kept playing without you.`); return; }
  if (NET.gone !== null && !goneTold) { goneTold = true; toast(`${other} left`, 'Their pets stay. Keep going!'); }
  const w = !NET.canStep(G.tick) ? NET.waitingFor() : 0;
  if (w < 2500) { el.hidden = true; return; }
  const html = `Waiting for ${esc(other)}…${w > 90000 ? ' <button class="go small" id="dropbtn">Keep playing solo</button>' : ''}`;
  if (el._html !== html) { el._html = html; el.innerHTML = html; const b = $('dropbtn'); if (b) b.onclick = () => NET.dropOther(); }
  el.hidden = false;
}

// Which sound each game event makes (sounds live in sfx.js). Panned left/right by where it happens on the board.
const SHOT_SFX = { Olympian: 'pea', 'Damage Dealer': 'dd', Marksman: 'marks', Controller: 'ctrl', Assassin: 'assn', Support: 'supp', Kaiju: 'kaiju' };
const AB_SFX = { bolts: 'bolt', emp: 'bolt', pound: 'kaiju', dive: 'kaiju', missiles: 'artyBoom', beam: 'kaiju' };
function eventSfx(ev) {
  const t = ev.id != null && ev.e !== 'pop' && ev.e !== 'crit' ? G.towers.find(x => x.id === ev.id) : null, role = t?.spec.role;
  const eo = (ev.e === 'pop' || ev.e === 'crit') && enemyObjs.get(ev.id);
  const x = t ? t.x : eo ? eo.position.x : ev.x ?? G.w / 2, pan = (x / G.w) * 2 - 1;
  switch (ev.e) {
    case 'shot': return sfx(ev.lob ? (role === 'Candy' ? 'candyLob' : 'artyFire') : SHOT_SFX[role] || 'dd', pan);
    case 'boom': return sfx(role === 'Candy' ? 'candyPop' : 'artyBoom', pan);
    case 'stomp': return sfx('stomp', pan);
    case 'pulse': return sfx('frost', pan);
    case 'music': return sfx('note', pan);
    case 'beam': return sfx('beam', pan);
    case 'bolt': return sfx('charge', pan);
    case 'strike': return sfx('thunder', pan);
    case 'claw': return sfx('claw', pan);
    case 'orb': return sfx('orb', pan);
    case 'absorb': return sfx('absorb', pan);
    case 'drain': return sfx('drain', pan);
    case 'hole': return sfx('hole', pan);
    case 'suck': return sfx('suck', pan);
    case 'holeBoom': return sfx('holeBoom', pan);
    case 'orbFizz': return sfx('orbFizz', pan);
    case 'blow': return sfx('blow', pan);
    case 'bubPop': sfx('bpop', pan); return sfx('lull', pan);
    case 'dream': return sfx('dream', pan);
    case 'spray': return sfx('spray', pan);
    case 'gas': return sfx('gas', pan);
    case 'coinHit': return sfx('coinHit', pan);
    case 'coinDrop': return sfx('coinDrop', pan);
    case 'gold': return sfx(ev.type === 'boss' ? 'jackpot' : 'goldPay', (ev.x / G.w) * 2 - 1);
    case 'bubFizz': return sfx('bubFizz', pan);
    case 'crystal': return sfx('crystal', pan);
    case 'shatter': return sfx('shatter', pan);
    case 'ab': if (role === 'Jaeger') return sfx('j_' + ev.key, pan); sfx('ability', pan); return AB_SFX[ev.key] && sfx(AB_SFX[ev.key], pan);
    case 'rayHit': return sfx('prHit' + Math.min(8, ev.k), (ev.x / G.w) * 2 - 1);
    case 'ray': return sfx('prRay', pan); case 'disco': return sfx('prOrb', pan); case 'discoZap': return sfx('prZap', (ev.x / G.w) * 2 - 1); case 'discoEnd': return sfx('prEnd', (ev.x / G.w) * 2 - 1);
    case 'morph': return sfx(ev.big ? 'ptBig' : 'ptTurn', pan);
    case 'exch': case 'exHit': case 'mutThrow': case 'mutStick': case 'mutBoom': case 'yoyo': case 'yoHit': case 'yoBack': case 'brick': case 'brickLand': case 'brickHit': case 'brickBreak': case 'missileHit': case 'sabreHit': case 'buried': case 'iced': case 'cycloneBoom': case 'tremor': case 'hailHit': case 'lavaHit': case 'wallBreak': case 'blinded': case 'lifted': case 'twisterEnd': case 'swept': case 'ignite':
      return sfx(ev.e, ev.x != null ? (ev.x / G.w) * 2 - 1 : (o => o ? (o.position.x / G.w) * 2 - 1 : pan)(enemyObjs.get(ev.to ?? ev.ids?.[0])));
    case 'superBolt': return sfx('superBolt', (ev.x / G.w) * 2 - 1);
    case 'zap': return sfx('zap', pan);
    case 'burst': return sfx('burst', pan);
    case 'crit': return sfx('crit', pan);
    case 'pop': return sfx(ev.type === 'boss' ? 'bossPop' : 'pop', pan);
    case 'leak': return sfx('leak');
    case 'farm': return t?.p === ME && sfx(ev.lucky ? 'lucky' : 'farm', pan);
    case 'summon': return sfx('summon', pan);
    case 'place': return sfx('place', pan);
    case 'upgrade': return sfx('upgrade', pan);
    case 'sell': return sfx('sell', pan);
    case 'wave': return sfx(G.spawns.some(s => s.type === 'boss' && (s.w ?? ev.wave) === ev.wave) ? 'bossWave' : 'wave');
    case 'cleared': return sfx('cleared');
    case 'won': case 'lost': return sfx(ev.e);
  }
}

function handleEvents() {
  setSfxSpeed(speed);
  for (const ev of G.events) {
    eventSfx(ev);
    if (ev.e === 'place') {
      const t = G.towers.find(x => x.id === ev.id); if (!t) continue;
      const o = makeTowerVisual(t.spec); o.position.set(t.x, 0, t.z); o.userData.t = t; o.userData.hop = 0;
      board.add(o); towerObjs.set(t.id, o); ringFx(t.x, t.z, 0.8, 0xffffff, 0.3);
    } else if (ev.e === 'morph') {   // a Patient turned: same looks, but built again so nothing of the last tower sticks to it
      const t = G.towers.find(x => x.id === ev.id), old = towerObjs.get(ev.id); if (!t || !old) continue;
      const o = makeTowerVisual(t.spec); o.position.set(t.x, 0, t.z); o.userData.t = t; o.userData.hop = 0; o.userData.lvl = t.level; o.userData.body.rotation.y = old.userData.body.rotation.y;
      old.removeFromParent(); board.add(o); towerObjs.set(t.id, o); pat.event(ev); if (selected === t.id) { updateSelRing(); drawPanel(); }
    } else if (ev.e === 'sell') {
      const o = towerObjs.get(ev.id); if (o) { popFx(o.position.x, o.position.z, false); o.removeFromParent(); towerObjs.delete(ev.id); }
      if (selected === ev.id) selected = null;
    } else if (ev.e === 'upgrade') {
      const o = towerObjs.get(ev.id); if (o) { ringFx(o.position.x, o.position.z, 1, 0xffc93c, 0.4); o.userData.lvl = (G.towers.find(x => x.id === ev.id) || {}).level; }
    } else if (ev.e === 'boom') { if (G.towers.find(x => x.id === ev.id)?.spec.role === 'Candy') syrupSplash(ev); else shellBoom(ev); }
    else if (ev.e === 'summon') { const o = towerObjs.get(ev.id); if (o) o.userData.hop = 1; }
    else if (ev.e === 'bump') ringFx(ev.x, ev.z, 0.35, KIND_COLOR.plush, 0.25);
    else if (ev.e === 'beam') atomicBeam(ev);
    else if (ev.e === 'bolt') { const o = towerObjs.get(ev.id); if (o) o.userData.hop = 1; boltCall(o, ev); }
    else if (ev.e === 'strike') lightningStrike(ev);
    else if (ev.e === 'claw') { const o = towerObjs.get(ev.id); if (o) { o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0; clawFx(o, ev); } }
    else if (ev.e === 'crystal') { const o = towerObjs.get(ev.id); if (o) o.userData.hop = 1; crystalPop(ev); }
    else if (ev.e === 'shatter') shardBurst(ev);
    else if (ev.e === 'orb') { const o = towerObjs.get(ev.id); if (o) { o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0; orbLaunch(o); } }
    else if (ev.e === 'absorb') absorbFx(ev);
    else if (ev.e === 'drain') drainFx(ev);
    else if (ev.e === 'hole') { const o = towerObjs.get(ev.id); if (o) o.userData.hop = 1; holeOpen(ev); }
    else if (ev.e === 'suck') suckFx(ev);
    else if (ev.e === 'holeBoom') holeBoom(ev);
    else if (ev.e === 'orbFizz') orbFizz(ev);
    else if (ev.e === 'blow') { const o = towerObjs.get(ev.id); if (o) { o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0; blowFx(o); } }
    else if (ev.e === 'bubPop') bubPop(ev);
    else if (ev.e === 'dream') dreamFx(ev);
    else if (ev.e === 'bubFizz') bubFizz(ev);
    else if (ev.e === 'spray') { const o = towerObjs.get(ev.id); if (o) { o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0; sprayFx(o); } }
    else if (ev.e === 'gas') gasHit(ev);
    else if (ev.e === 'coins') { const o = towerObjs.get(ev.id), C = S.ROLES.Greed.coins; if (o) { o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0; o.userData.rows = Array.from({ length: C.rows }, (_, n) => ({ n, t: n * C.gap / S.TPS })); } }
    else if (ev.e === 'coinHit') coinHitFx(ev);
    else if (ev.e === 'coinDrop') coinDropFx(ev);
    else if (toy.has(ev.e)) toy.event(ev);
    else if (alch.has(ev.e)) alch.event(ev);
    else if (pris.has(ev.e)) pris.event(ev);
    else if (jag.has(ev.e)) jag.event(ev);
    else if (ev.e === 'gold') { goldFx(ev); const a = towerObjs.get(ev.id)?.userData.goldAura; if (a) a.userData.pay = 1; }
    else if (ev.e === 'shot') {
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? 0;
      const spec = o.userData.t.spec;
      const color = S.FINISHES[spec.finish]?.color ?? (KIND_COLOR[BYID[spec.pet]?.kind] || 0xffffff);
      if (ev.lob) { lobShell(o.position, ev, color, spec.role); continue; }   // Artillery / Candy: the burst comes with the 'boom' event when it lands
      const from = new THREE.Vector3(o.position.x, 0.8, o.position.z), to = new THREE.Vector3(ev.x, 0.3, ev.z);
      if (!projectileFx(spec.role, from, to, color)) shotFx(from, to, color);
      if (ev.splash) ringFx(ev.x, ev.z, ev.splash, color, 0.3);
    } else if (ev.e === 'stomp' || ev.e === 'pulse') {
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.hop = 1; o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? o.userData.face;
      ringFx(o.position.x, o.position.z, ev.r, ev.e === 'pulse' ? 0x9fe3ff : 0xffb36b, 0.4);
    } else if (ev.e === 'music') {   // an Artist's beat: a soft sound wave out to its range and a note or two
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.face = G.towers.find(x => x.id === ev.id)?.face ?? o.userData.face;
      const spec = o.userData.t.spec, color = S.FINISHES[spec.finish]?.color ?? 0xff7ad9;
      const w = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 72), glowMat(color, 0.5)); w.material.side = THREE.DoubleSide;
      w.rotation.x = -Math.PI / 2; w.position.set(o.position.x, 0.1, o.position.z);
      gfx(w, 0.9, f => { w.scale.setScalar(Math.max(0.01, ev.r * ease.out(f))); w.material.opacity = 0.5 * (1 - f); });
      noteFx(o.position.x, o.position.z, color);
    } else if (ev.e === 'farm') {   // a Farm's harvest: a little hop and the cash floating up
      const o = towerObjs.get(ev.id); if (!o) continue;
      o.userData.hop = 1; floatTxt((ev.lucky ? '2× +$' : '+$') + ev.n, o.position.x, o.position.z, ev.lucky ? '#3dff9a' : '#7dff6a');
    } else if (ev.e === 'ping') {   // a Farm drop pinging a pest with its finish
      const a = towerObjs.get(ev.id), b = enemyObjs.get(ev.to);
      if (a && b) { if (ev.color === S.FINISHES.Electric.color) electricFx(a.position.clone().setY(0.5), b.position.clone().setY(0.3)); else zapFx(a.position.clone().setY(0.5), b.position.clone().setY(0.3), ev.color); }
    } else if (ev.e === 'burst') { if (ev.r) ringFx(ev.x, ev.z, ev.r, ev.color, 0.5); else meteorFx(ev.x, ev.z); }
    else if (ev.e === 'zap') {
      const a = enemyObjs.get(ev.from), b = enemyObjs.get(ev.to);
      if (a && b) electricFx(a.position.clone().setY(0.4), b.position.clone().setY(0.38));
    } else if (ev.e === 'crit') {
      const o = enemyObjs.get(ev.id); if (o) floatTxt('CRIT', o.position.x, o.position.z, '#3dff9a');
    } else if (ev.e === 'pop') {
      const o = enemyObjs.get(ev.id);
      if (o) { popFx(o.position.x, o.position.z, ev.type === 'boss'); floatTxt('+' + Math.round(S.PESTS[ev.type].cash * S.TUNE.kill * S.cashMul(G.wave)), o.position.x, o.position.z); }
    } else if (ev.e === 'leak') {
      flashLives();
      const o = enemyObjs.get(ev.id);   // bosses take lives by how much health they have left: show how many
      if (o && ev.boss) floatTxt(`−${ev.n} ❤️`, o.position.x, o.position.z);
    } else if (ev.e === 'wave') {
      const boss = G.spawns.some(s => s.type === 'boss' && (s.w ?? ev.wave) === ev.wave);
      toast(early ? `Wave ${ev.wave}, sent early` : `Wave ${ev.wave}`, boss ? `Boss: ${bossName(bossPetFor(ev.wave))}` : early ? `+$${early}` : '', boss);
      early = 0;
    } else if (ev.e === 'cleared') {
      toast(`Wave ${ev.wave} cleared`, `+$${ev.bonus}`);
    } else if (ev.e === 'skipped') {
      early = ev.bonus;   // shown with the next wave's toast
    } else if (ev.e === 'ab') abilityFx(ev);
    else if (ev.e === 'abfail') { if (G.towers.find(t => t.id === ev.id)?.p === ME) toast('No pests in range', 'Wait until pests get closer'); }
    else if (ev.e === 'won' || ev.e === 'lost') showEnd(ev.e);
  }
  G.events.length = 0;
}

let toastT;
function toast(a, b = '', boss = false) {
  const t = $('toast'); t.innerHTML = esc(a) + (b ? `<small>${esc(b)}</small>` : ''); t.className = 'toast show' + (boss ? ' boss' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800);
}
function flashLives() { const b = $('h-lives'); b.animate([{ transform: 'scale(1.4)', color: '#fff' }, { transform: 'scale(1)' }], 300); }

// ---------- artist music ----------
// One pill per different artist on the board (anyone's pets, one per artist however many of theirs are placed).
// Tap a pill to play that artist's SoundCloud (a random track, hidden player); tapping another switches over.
// Pills go away when an artist's last pet is sold, and all music stops when you leave the game.
let ARTISTS = {}, MUS = new Map(), musKey = '', musOn = null, scApi = null;
const loadSC = () => scApi ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
  s.onload = () => res(window.SC); s.onerror = () => { scApi = null; rej(); }; document.head.appendChild(s);
});
function musShow(base) {
  const m = MUS.get(base); if (!m) return;
  m.pill.innerHTML = `<i>${m.playing ? '⏸' : '▶'}</i><b>${esc(m.name)}</b>${m.song ? `<small>${esc(m.song)}</small>` : ''}`;
  m.pill.classList.toggle('on', m.playing); m.pill.title = m.song || `Play ${m.name}`;
}
function musPlay(base) {
  const m = MUS.get(base); if (!m) return;
  for (const [k, o] of MUS) if (k !== base && o.playing) o.w?.pause();   // one artist at a time
  if (m.w) return m.playing ? m.w.pause() : m.w.play();
  if (m.iframe) return;   // still loading
  m.iframe = document.createElement('iframe'); m.iframe.className = 'schide'; m.iframe.allow = 'autoplay; encrypted-media'; m.iframe.title = 'SoundCloud player';
  m.iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(m.url)}&auto_play=false&visual=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false`;
  document.body.appendChild(m.iframe);
  m.pill.innerHTML = `<i>…</i><b>${esc(m.name)}</b>`;
  loadSC().then(SC => {
    const w = SC.Widget(m.iframe); let skips = 0, started = false;
    const tell = on => { m.playing = on; if (on) { musOn = base; for (const [k, o] of MUS) if (k !== base && o.playing) o.w?.pause(); } w.getCurrentSound(s => { m.song = s?.title || ''; musShow(base); }); musShow(base); };
    w.bind(SC.Widget.Events.PLAY_PROGRESS, e => { if (e.currentPosition > 0) started = true; });
    w.bind(SC.Widget.Events.PLAY, () => tell(true)); w.bind(SC.Widget.Events.PAUSE, () => tell(false)); w.bind(SC.Widget.Events.FINISH, () => tell(false));
    const check = () => setTimeout(() => { if (!m.iframe?.isConnected || started) return; w.isPaused(p => { if (p && skips++ < 3) { w.next(); w.play(); check(); } }); }, 2500);
    w.bind(SC.Widget.Events.READY, () => { m.w = w; w.getSounds(list => { const n = (list || []).length; if (n > 1) w.skip(Math.floor(Math.random() * n)); w.play(); check(); }); });
  }, () => { window.open(m.url, '_blank', 'noopener'); m.iframe?.remove(); m.iframe = null; musShow(base); });
}
// Tap or double-tap: a single tap waits a moment to see if a second one follows.
function tapOrDouble(el, one, two) {
  let t = null; el.onclick = () => { if (t) { clearTimeout(t); t = null; two(); } else t = setTimeout(() => { t = null; one(); }, 260); };
}
// Next song in that artist's list (back to the first after the last); starts it if nothing was playing yet.
function musNext(base) {
  const m = MUS.get(base); if (!m) return;
  if (!m.w) return musPlay(base);
  for (const [k, o] of MUS) if (k !== base && o.playing) o.w?.pause();
  m.w.getSounds(list => m.w.getCurrentSoundIndex(i => { const n = (list || []).length || 1; m.w.skip(((i ?? 0) + 1) % n); m.w.play(); }));
}
function musDrop(base) { const m = MUS.get(base); if (!m) return; m.w?.pause(); m.iframe?.remove(); m.pill.remove(); MUS.delete(base); }
// Called with the HUD: builds/removes pills when the set of artists on the board changes.
function drawMusic() {
  const box = $('music'); if (!box) return;
  const bases = G ? [...new Set(G.towers.map(t => BYID[t.spec.pet]).filter(p => p?.kind === 'artist' && ARTISTS[p.base]?.song).map(p => p.base))].sort() : [];
  const key = bases.join(','); if (key === musKey) return; musKey = key;
  for (const b of [...MUS.keys()]) if (!bases.includes(b)) musDrop(b);
  for (const b of bases) if (!MUS.has(b)) {
    const pill = document.createElement('button'); pill.className = 'mus'; tapOrDouble(pill, () => musPlay(b), () => musNext(b));
    MUS.set(b, { name: ARTISTS[b].name, url: ARTISTS[b].song, pill, playing: false, song: '' }); musShow(b);
  }
  for (const b of bases) box.appendChild(MUS.get(b).pill);   // keep them in a steady order
  box.hidden = !bases.length;
}
function stopMusic() { for (const b of [...MUS.keys()]) musDrop(b); musKey = ''; if ($('music')) $('music').hidden = true; }

function drawHud() {
  const p = meP();
  drawMusic();
  $('h-wave').textContent = `${G.wave}/${G.maxWaves}`;
  $('h-lives').textContent = Math.max(0, Math.ceil(G.lives));
  $('h-cash').textContent = G.infinite ? '$∞' : '$' + Math.floor(p.cash);   // practice: unlimited cash
  $('speed').textContent = speed + 'x';
  $('pause').textContent = paused ? '▶' : '⏸';
  $('auto').classList.toggle('on', G.autoSkip);
  const sb = $('startwave');
  if (G.phase === 'ready') { sb.hidden = false; sb.textContent = 'Start wave 1'; $('nextin').textContent = 'Place some pets, then start'; }
  else if (G.phase === 'between') { sb.hidden = false; sb.textContent = `Skip to wave ${G.wave + 1}`; $('nextin').textContent = `Next wave in ${Math.ceil(G.betweenT / S.TPS)}s`; }
  else if (G.phase === 'wave' && G.wave < G.maxWaves) {   // early skip, 30 s of game time into a wave (15 s at 2x)
    const ok = S.canSkipEarly(G); sb.hidden = !ok; sb.textContent = `Send wave ${G.wave + 1} early`;
    $('nextin').textContent = ok ? `+$${Math.round((S.TUNE.bonus0 + S.TUNE.bonusW * G.wave) * S.cashMul(G.wave))} now` : `Early skip in ${Math.ceil(S.skipEarlyIn(G) / speed)}s`;
  }
  else { sb.hidden = true; $('nextin').textContent = ''; }
}

// Only rewrite the HTML when it changed: replacing a button between press and release drops the click.
const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
function drawHotbar() {
  const p = meP();
  setHTML($('hotbar'), specsUI.map((s, i) => {
    const st = S.towerStats(s, 0), lim = S.ROLES[s.role].limit;
    const n = G.towers.filter(t => t.p === ME && t.slot === i).length, cap = lim || S.SLOT_LIMIT;
    const maxed = (lim && G.towers.filter(t => t.p === ME && t.spec.role === s.role && t.spec.pet === s.pet).length >= lim) || n >= S.SLOT_LIMIT;
    return `<button class="hs${placing === i ? ' on' : ''}${p.cash < st.cost ? ' poor' : ''}${maxed ? ' maxed' : ''}" data-hs="${i}"><img src="${thumb(s.pet)}" alt=""><span class="c">$${st.cost}</span>${n ? `<span class="n">${n}/${cap}</span>` : ''}<span class="r">${s.swim ? '🌊' : S.ROLES[s.role].icon} ${esc(BYID[s.pet]?.name || '')}</span></button>`;
  }).join(''));
}
$('hotbar').addEventListener('pointerdown', e => {
  if (e.button) return;
  const b = e.target.closest('[data-hs]'); if (!b) return;
  e.preventDefault();
  const i = +b.dataset.hs;
  if (b.classList.contains('maxed') && placing !== i) { toast(S.ROLES[specsUI[i].role].limit ? 'Only 1 of each Kaiju per game' : `Only ${S.SLOT_LIMIT} of each pet`, 'Upgrade the ones you have instead'); return; }
  placing = placing === i ? -1 : i; selected = null;
  setGhost(); drawHotbar(); drawPanel();
});

function setGhost() {
  if (ghost) { ghost.removeFromParent(); ghost = null; }
  if (placing < 0) return;
  const spec = specsUI[placing];
  ghost = makeTowerVisual(spec, true);
  const ring = rangeRing(ringR(spec, 0), 0xffffff); ghost.add(ring); ghost.userData.ring = ring;
  ghost.visible = false; board.add(ghost);
}

const fmt = n => n >= 100 ? Math.round(n) : n >= 10 ? n.toFixed(0) : n.toFixed(1);
function drawPanel() {
  const el = $('tpanel');
  const t = selected && G.towers.find(x => x.id === selected);
  if (!t) { el.hidden = true; return; }
  const st = S.towerStats(t.spec, t.level), nx = t.level < S.maxLevel(t.spec) ? S.towerStats(t.spec, t.level + 1) : null;
  const cost = nx ? S.upgradeCost(S.towerStats(t.spec, 0).cost, t.level + 1) : 0;
  const pet = BYID[t.spec.pet], mine = t.p === ME, cash = meP().cash, farmT = S.ROLES[t.spec.role].kind === 'farm';
  const fx2 = [st.refract ? `Bolt hits ${st.refract.n} times, bouncing between pests` : '', st.disco ? `Prismatic Orb every ${st.disco.cd.toFixed(1)}s: ${fmt(st.disco.dmg)} a laser, ${(S.TPS / st.disco.gap).toFixed(1)} lasers a second for ${st.disco.life}s` : '', st.gild ? `+${Math.round(st.gild.k * 100)}% of the health a pest has left per hit, up to ${fmt(st.gild.cap)} (bosses ${(st.gild.k * st.gild.boss * 100).toFixed(1)}%)` : '', st.mut ? `Mutagen: ${st.mut.n} pests every ${st.mut.cd.toFixed(1)}s, each explodes for ${Math.round(st.mut.k * 100)}% of its max health, up to ${fmt(st.mut.cap)}` : '', st.yoyo ? 'Yo-yo hits every pest on its line, out and back' : '', st.brick ? `Brick traps: ${fmt(st.brick.dmg)} to each of ${st.brick.studs} pests, one every ${st.brick.cd.toFixed(1)}s, up to ${st.brick.max}` : '', st.missiles ? `${st.missiles.n} homing missiles a salvo at random pests` : '', st.sabre ? `Chain Sabre: ${fmt(st.sabre.dmg)} to every pest it sweeps through, every ${st.sabre.cd.toFixed(1)}s` : '', st.coins ? 'Coins stop at the first pest they hit: closer pests take more' : '', st.gold ? `Golden aura: pests that die nearby pay ${Math.round(st.gold.k * 100)}% more cash` : '', st.spray ? 'Poison cloud hurts every pest inside it' : '', st.envy ? `Envious aura: pests nearby take ${Math.round(st.envy.k * 100)}% more damage` : '', st.bubble ? 'Dream bubbles put pests to sleep' : '', st.drowse ? `Sleepy aura: pests nearby ${Math.round(st.drowse.slow * 100)}% slower` : '', st.orb ? 'Homing cosmic ball holds pests still' : '', st.hole ? `Black hole every ${st.hole.cd.toFixed(0)}s` : '', S.ROLES[t.spec.role].kind === 'splash' ? 'Splash damage' : '', S.ROLES[t.spec.role].kind === 'music' ? 'Constant damage (per second) to every pest in range' : '', st.slow ? 'Slows pests' : '', st.residue ? 'Leaves a residue that slows and hurts' : '', st.freeze ? 'Freezes pests in a ring' : '', st.aura ? 'Boosts nearby pets' : '',
    S.ROLES[t.spec.role].ground ? "Can't hit flying pests" : '', st.pierce ? 'Ignores armor' : '', st.detect ? 'Sees hidden pests' : 'Sees hidden pests at level 2',
    t.spec.finish ? `${t.spec.finish}: ${finNote(t.spec)}` : '', t.spec.swim ? 'Swimmer' : '', t.spec.size ? `${t.spec.size}: ${S.SIZES[t.spec.size].note}` : ''].filter(Boolean);
  const stat = (lab, a, b) => `<div><span>${lab}</span>${a}${b != null && b !== a ? ` <em>→ ${b}</em>` : ''}</div>`;
  setHTML(el, `<div class="th"><img src="${thumb(t.spec.pet)}" alt=""><div><b>${esc(pet?.name)}</b><small>${t.spec.home ? (t.spec.role === t.spec.home ? '🧪 Patient, waiting for a tower to copy' : `🧪 Now: ${S.ROLES[t.spec.role].icon} ${t.spec.role} · turns in ${Math.max(0, Math.ceil(((t.next ?? G.tick) - G.tick) / S.TPS))}s`) : `${S.ROLES[t.spec.role].icon} ${t.spec.role}`}</small></div></div>
    <div class="lv">${Array.from({ length: S.maxLevel(t.spec) }, (_, i) => i + 1).map(i => `<i class="${i <= t.level ? 'f' : ''}"></i>`).join('')}</div>
    ${farmT ? `<div class="ts">${stat('Per drop', '$' + S.farmCash(t.spec, t.level), nx && '$' + S.farmCash(t.spec, t.level + 1))}${stat('Drops', S.farmDrops(t.spec, t.level) + '/wave', nx && S.farmDrops(t.spec, t.level + 1) + '/wave')}${stat('Per wave', '$' + S.farmCash(t.spec, t.level) * S.farmDrops(t.spec, t.level), nx && '$' + S.farmCash(t.spec, t.level + 1) * S.farmDrops(t.spec, t.level + 1))}</div>
    <div class="tdmg">🌾 <b>$${Math.round(t.made || 0).toLocaleString()}</b> grown this game</div>
    <div class="fx">${esc(['Never attacks', 'Support and Artist pets nearby boost it', t.spec.finish ? `${t.spec.finish}: ${S.FARM_NOTE[t.spec.finish]}` : '', t.spec.size ? `${t.spec.size}: ${FARM_SIZE[t.spec.size]}` : ''].filter(Boolean).join(' · '))}</div>`
    : S.ROLES[t.spec.role].kind === 'summon' ? `<div class="ts">${stat('Walker hp', fmt(S.walkerHp(t.spec, t.level)), nx && fmt(S.walkerHp(t.spec, t.level + 1)))}${stat('Walkers', S.SUMMON_N(t.level), nx && S.SUMMON_N(t.level + 1))}${stat('Every', (1 / st.rate).toFixed(1) + 's', nx && (1 / nx.rate).toFixed(1) + 's')}</div>
    <div class="tdmg">💥 <b>${Math.round(t.dmg || 0).toLocaleString()}</b> damage dealt this game</div>
    <div class="fx">${esc(['Never attacks: sends walkers from your hut', "Walkers can't reach flyers", t.spec.finish ? `${t.spec.finish}: ${finNote(t.spec)}` : '', t.spec.size ? `${t.spec.size}: ${sizeNote(t.spec)}` : ''].filter(Boolean).join(' · '))}</div>`
    : `<div class="ts">${stat('Damage', fmt(st.dmg), nx && fmt(nx.dmg))}${stat('Range', st.range.toFixed(1), nx && nx.range.toFixed(1))}${stat('Speed', st.rate.toFixed(2) + '/s', nx && nx.rate.toFixed(2) + '/s')}</div>
    <div class="tdmg">💥 <b>${Math.round(t.dmg || 0).toLocaleString()}</b> damage dealt this game${st.gold ? `<br>💰 <b>$${Math.round(t.made || 0).toLocaleString()}</b> extra cash from the golden aura` : ''}</div>
    <div class="fx">${fx2.map(esc).join(' · ')}</div>`}
    ${S.abilityOf(t.spec) ? (A => `<div class="abline"><b>${A.icon} ${esc(A.name)}</b> · ${A.cd}s cooldown<br>${esc(A.desc)}</div>`)(S.ABILITIES[S.abilityOf(t.spec)]) : ''}
    ${mine && (S.ROLES[t.spec.role].kind === 'single' || S.ROLES[t.spec.role].kind === 'splash' || S.ROLES[t.spec.role].kind === 'orb' || S.ROLES[t.spec.role].kind === 'bubble' || S.ROLES[t.spec.role].kind === 'spray' || S.ROLES[t.spec.role].kind === 'coins' || S.ROLES[t.spec.role].kind === 'yoyo' || S.ROLES[t.spec.role].kind === 'exchange' || S.ROLES[t.spec.role].kind === 'refract') ? `<div class="tg">${['first', 'last', 'strong'].map(m => `<button data-tm="${m}" class="${t.mode === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : ''}
    ${mine ? `<div class="ab"><button class="up" data-up ${!nx || cash < cost ? 'disabled' : ''}>${nx ? `Upgrade $${cost}` : 'Max level'}</button><button class="sell" data-sell>Sell $${Math.floor(t.spent * 0.6)}</button></div>` : `<div class="owner">${esc(G.players.find(p => p.id === t.p)?.name || 'Teammate')}'s pet</div>`}`);
  el.hidden = false;
}
$('tpanel').addEventListener('pointerdown', e => {
  if (!selected || e.button) return;
  const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
  e.preventDefault();
  if (e.target.closest('[data-up]')) cmd({ t: 'upgrade', id: selected });
  else if (e.target.closest('[data-sell]')) cmd({ t: 'sell', id: selected });
  else { const m = e.target.closest('[data-tm]'); if (m) cmd({ t: 'target', id: selected, mode: m.dataset.tm }); }
});
let selRing = null;
function updateSelRing() {
  if (selRing) { selRing.removeFromParent(); selRing = null; }
  const t = selected && G.towers.find(x => x.id === selected); if (!t) return;
  selRing = rangeRing(ringR(t.spec, t.level), 0x4dc3ff); selRing.position.set(t.x, 0, t.z); board.add(selRing);
}

$('startwave').onclick = () => { if (G.phase === 'ready' || G.phase === 'between' || S.canSkipEarly(G)) cmd({ t: G.phase === 'ready' ? 'start' : 'skip' }); };
const sfxIcon = () => { $('sound').textContent = sfxLevel() === 1 ? '🔊' : sfxLevel() ? '🔉' : '🔇'; $('sound').title = sfxLevel() === 1 ? 'Sound: on' : sfxLevel() ? 'Sound: low' : 'Sound: off'; };
$('sound').onclick = () => { cycleSfx(); sfxIcon(); }; sfxIcon();
$('speed').onclick = () => { const v = speed === 1 ? 2 : speed === 2 ? 3 : 1; if (NET) cmd({ t: 'speed', v }); else { speed = v; drawHud(); } };
$('pause').onclick = () => { paused = !paused; drawHud(); };
$('auto').onclick = () => cmd({ t: 'auto', on: !G.autoSkip });
$('exit').onclick = async () => {
  if (G.phase === 'won' || G.phase === 'lost' || endShown) { leave(); return; }
  const back = RUN ? lossCoins(G.wave - 1) : 0, refund = RUN && G.wave === 0;
  if (!confirm(refund ? `Leave this game? The first wave hasn't started, so you get your 🪙 ${back} back.` : RUN ? `Leave this game? You get 🪙 ${back} back for the waves you survived.` : 'Leave this game?')) return;
  if (refund && !RUN.paid) {   // the refund first: if it can't be saved, stay here so it can be tried again
    $('exit').disabled = true;
    const err = await payReward(false, 0).then(() => null, e => e);
    $('exit').disabled = false;
    if (err) { alert(`Your coins couldn't be given back yet, so you're still in the game. ${dbErr(err)}`); return; }
  }
  if (NET) await NET.leave();
  if (RUN && !RUN.paid) await payReward(false, Math.max(0, G.wave - 1)).catch(() => {});
  leave();
};
addEventListener('beforeunload', e => { if (G && RUN && !RUN.paid) e.preventDefault(); });
// Closing the tab in a duo game: say so straight away (keepalive survives the page closing), so the other player
// carries on solo at once instead of waiting.
// Closing the tab before the first wave gives the entry fee back too.
addEventListener('pagehide', e => {
  if (!G || !RUN || RUN.paid || G.wave !== 0 || e.persisted) return;
  fetch(`${BP.dbUrl()}/siege/${ME}/${RUN.id}/end.json`, { method: 'PUT', keepalive: true, body: JSON.stringify({ won: false, waves: 0, coins: ECON[RUN.mode].fee, t: new Date().toISOString() }) }).catch(() => {});
});
addEventListener('pagehide', e => { if (NET && G && !e.persisted && G.phase !== 'won' && G.phase !== 'lost') NET.leave(true); });
function leave() {
  stopMusic();
  G = null; NET = null; RUN = null; endShown = false; goneTold = false;
  if (LOBBY) { const L = LOBBY; LOBBY = null; L.lobby.close(); }
  $('game').hidden = true; $('setup').hidden = false; $('netwait').hidden = true;
  refreshPets(); renderSetup();
  if (online()) BP.sync().then(() => { refreshPets(); renderSetup(); }, () => {});
}

// ---------- rewards ----------
// Leaving before the first wave starts gives the whole entry fee back.
const lossCoins = survived => !RUN ? 0 : G.wave === 0 ? ECON[RUN.mode].fee : ECON[RUN.mode].perWave * Math.max(0, survived);
const refunded = r => !!r.end && !r.end.won && !r.end.waves && r.end.coins > 0 && r.end.coins === r.fee;   // a game left before wave 1
// Saves the end of the run: coins (and eggs, which are yours alone). choice = which reward, where a mode offers two.
async function payReward(won, survived, choice = 0) {
  const o = ECON[RUN.mode].win[choice] || ECON[RUN.mode].win[0];
  const coins = won ? o.coins : lossCoins(survived);
  const eggs = {}, ts = RUN.id.match(/^b(\d+)-/)[1];
  const egg = (key, n) => {
    const tier = key === 'kaiju' ? BP.CFG.coins.specialVariantTier : BP.SHOP_TIER[key];
    const p = BP.rollPet(tier, key === 'kaiju' ? { kind: 'kaiju', vt: tier } : {}), pet = { id: p.id, kind: p.kind };
    if (p.finish) pet.finish = p.finish; if (p.size) pet.size = p.size;
    eggs[`b${ts}-${n}`] = { egg: key, tier, pet };
  };
  if (won) {
    egg(o.egg, 7);
  }
  const end = { won, waves: survived, coins, t: new Date().toISOString(), ...(Object.keys(eggs).length ? { eggs } : {}) };
  const r = await fetch(`${BP.dbUrl()}/siege/${ME}/${RUN.id}/end.json`, { method: 'PUT', body: JSON.stringify(end) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'rules' : 'HTTP ' + r.status);
  RUN.paid = end;
  await BP.sync().catch(() => {});
  return RUN.paid;
}
function rewardHTML(end) {
  const eggs = Object.values(end.eggs || {});
  return `<div class="rwgot">${end.coins ? `<span>🪙 <b>+${fmtC(end.coins)}</b> Paw Coins</span>` : ''}
    ${eggs.map(x => `<span>🥚 <b>${EGG_NAME[x.egg] || x.egg} egg!</b></span>`).join('')}
    ${!end.coins && !eggs.length ? '<span>No coins this time</span>' : ''}</div>
    ${eggs.length ? '<a class="go small hatch" href="./#eggs">Hatch it in Brawl Pets</a>' : ''}`;
}
let endShown = false;
function showEnd(kind, why = '') {
  if (endShown) return;
  endShown = true;
  const won = kind === 'won', p = meP(), md = S.MODES[G.mode];
  const survived = won ? G.wave : Math.max(0, G.wave - 1);
  // Damage split between players, and each player's best pet (pets that were sold still count).
  const total = G.players.reduce((a, x) => a + x.dmg, 0) || 1;
  const best = id => { const by = {}; for (const t of G.towers.concat(G.soldTowers || [])) if (t.p === id) by[t.spec.pet] = (by[t.spec.pet] || 0) + (t.dmg || 0);
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; return top ? `${esc(BYID[top[0]]?.name || top[0])} ${Math.round(top[1]).toLocaleString()}` : ''; };
  const team = `<div class="dsplit">${G.players.map(x => `<div class="dsrow"><span>${esc(x.id === ME ? 'You' : x.name)}</span><div class="dsbar"><i class="${x.id === ME ? 'me' : ''}" style="width:${(100 * x.dmg / total).toFixed(1)}%"></i></div><b>${Math.round(x.dmg).toLocaleString()}</b><small>${Math.round(100 * x.dmg / total)}% · ${x.kills} pops${best(x.id) ? ` · best: ${best(x.id)}` : ''}</small></div>`).join('')}</div>`;
  $('endbox').innerHTML = `<div class="endcard ${kind}"><h2>${won ? 'Victory!' : why ? 'Disconnected' : 'Den overrun'}</h2>
    ${why ? `<p>${why}</p>` : ''}
    <p>${md.name} · ${esc(S.MAPS[G.map].name)} · ${won ? `all ${G.maxWaves} waves` : `survived ${survived} of ${G.maxWaves} waves`}</p>
    <p>${p.kills} pests popped · ${Math.round(p.dmg).toLocaleString()} damage</p>${G.players.length > 1 ? team : ''}
    <div class="rw" id="rw">${RUN ? 'Paying out…' : 'Practice game: no rewards'}</div>
    <div class="row">${!NET && !RUN ? '<button class="go small" id="again">Play again</button>' : ''}</div>
    <button class="alt" id="toSetup">${NET ? 'Back' : 'Change loadout'}</button></div>`;
  $('endbox').hidden = false;
  logGame(won, survived);
  if ($('again')) $('again').onclick = playSolo;
  $('toSetup').onclick = leave;
  if (NET) { NET.flush(G.tick, speed, true); LOBBY?.lobby.close(); }
  if (!RUN || RUN.paid) return;
  const pay = choice => payReward(won, survived, choice).then(end => { $('rw').innerHTML = rewardHTML(end); renderAcct(); },
    err => { $('rw').innerHTML = `<span class="bad">${esc(dbErr(err))}</span> <button class="go small" id="retry">Try again</button>`; $('retry').onclick = () => { $('rw').textContent = 'Paying out…'; pay(choice); }; });
  const win = ECON[RUN.mode].win;
  if (won && win.length > 1) {
    $('rw').innerHTML = `Pick your reward:<div class="pickrw">${win.map((o, i) => `<button class="go small" data-rw="${i}">🥚 ${EGG_NAME[o.egg]} egg + 🪙 ${fmtC(o.coins)}</button>`).join('')}</div>`;
    $('rw').querySelectorAll('[data-rw]').forEach(b => b.onclick = () => { $('rw').textContent = 'Paying out…'; pay(+b.dataset.rw); });
  } else pay(0);
}

// ---------- input: placing and selecting ----------
const ndc = new THREE.Vector2(), hit = new THREE.Vector3();
function cellAt(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
  const x = hit.x - board.position.x, z = hit.z - board.position.z;
  return [Math.floor(x), Math.floor(z)];
}
// The pet whose 3D model is under the pointer (nearest hit), if any.
function towerUnder(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([...towerObjs.values()], true);
  for (const h of hits) { let o = h.object; while (o && !o.userData.t) o = o.parent; if (o && G.towers.includes(o.userData.t)) return o.userData.t; }
  return null;
}
let downAt = null;
$('cv').addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
$('cv').addEventListener('pointermove', e => {
  if (!G || placing < 0 || !ghost) return;
  const c = cellAt(e); hoverCell = c;
  if (!c) { ghost.visible = false; return; }
  ghost.visible = true; ghost.position.set(c[0] + 0.5, 0, c[1] + 0.5);
  const ok = S.canPlace(G, c[0], c[1], specsUI[placing]) && meP().cash >= S.towerStats(specsUI[placing], 0).cost;
  ghost.userData.ring.children.forEach(m => m.material.color.set(ok ? 0xffffff : 0xff4d5e));
});
$('cv').addEventListener('pointerup', e => {
  if (!G || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) { downAt = null; return; }
  downAt = null;
  const c = cellAt(e); if (!c) return;
  if (placing >= 0) {
    if (cmd({ t: 'place', slot: placing, cx: c[0], cz: c[1] })) { placing = -1; setGhost(); drawHotbar(); }
    else if (ghost) { ghost.visible = true; ghost.position.set(c[0] + 0.5, 0, c[1] + 0.5); }
    return;
  }
  const t = towerUnder(e) || G.towers.find(x => x.cx === c[0] && x.cz === c[1]);
  selected = t ? t.id : null; drawPanel(); updateSelRing();
});
addEventListener('keydown', e => {
  if (!G) return;
  if (e.key === 'Escape') { placing = -1; selected = null; setGhost(); drawHotbar(); drawPanel(); updateSelRing(); }
  const n = +e.key; if (n >= 1 && n <= 5 && specsUI[n - 1]) { placing = placing === n - 1 ? -1 : n - 1; setGhost(); drawHotbar(); }
  if (e.key === ' ') { e.preventDefault(); if (G.phase === 'ready' || G.phase === 'between') $('startwave').click(); }
  if ((e.key === 'u' || e.key === 'e') && selected) cmd({ t: 'upgrade', id: selected });
});

// ---------- frame loop ----------
let hudTick = 0, looping = false;
// Local testing only (?testloop): run the loop on a timer, so a game keeps going in a background tab.
// Duo: browsers stop animation frames in a hidden tab, which used to freeze the game for both players whenever one of
// you switched tabs. A Web Worker's timer keeps running in the background, so a hidden tab keeps stepping the game on it.
let bgQ = null, bgWorker = null;
function bgTick() {
  if (!bgWorker) {
    bgWorker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 40)'], { type: 'text/javascript' })));
    bgWorker.onmessage = () => { if (bgQ && (document.hidden || performance.now() - bgQ.at > 120)) { const q = bgQ; bgQ = null; q.go(performance.now()); } };
  }
}
const raf = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('testloop')
  ? cb => setTimeout(() => cb(performance.now()), 33)
  : cb => {
    let done = false; const go = t => { if (!done) { done = true; cb(t); } };
    requestAnimationFrame(go);
    if (NET) { bgTick(); bgQ = { go, at: performance.now() }; }
  };
function frame(now) {
  if (!G) { looping = false; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!paused && G.phase !== 'won' && G.phase !== 'lost') {
    acc += dt * speed;
    let n = 0;
    if (NET) {
      // lockstep: run my and the other player's moves on their tick; never step past their beat
      const ahead = NET.otherThrough - NET.delay(speed) - G.tick;   // ticks the other player is ahead of me
      if (ahead > 4) acc += Math.min(ahead, 6) / S.TPS;
      while (acc >= 1 / S.TPS && n < 12) {
        if (!NET.canStep(G.tick)) { acc = Math.min(acc, 1 / S.TPS); break; }
        for (const x of NET.cmdsAt(G.tick)) runCmd(x.c);
        S.step(G); acc -= 1 / S.TPS; n++;
        if (G.tick % 90 === 0) NET.checkpoint(G.tick, S.stateHash(G));
      }
      NET.flush(G.tick, speed);
      netStatus();
      if (!G) return;
    } else while (acc >= 1 / S.TPS && n < 12) { S.step(G); acc -= 1 / S.TPS; n++; }
    if (n) handleEvents();
    if ((hudTick += n) >= 6) { hudTick = 0; drawHud(); drawHotbar(); if (selected) drawPanel(); }
    if (selected && !G.towers.some(t => t.id === selected)) { selected = null; drawPanel(); updateSelRing(); }
  }
  const alpha = Math.min(1, acc * S.TPS), time = now / 1000;
  // Pests.
  const alive = new Set();
  for (const e of G.enemies) {
    alive.add(e.id);
    let o = enemyObjs.get(e.id);
    if (!o) { o = makePest(e); enemyObjs.set(e.id, o); }
    const d = e.pd + (e.d - e.pd) * alpha;
    const [x, z, hd, warp] = S.posAt(G.paths[e.lane || 0], d);
    o.scale.setScalar(warp ?? 1);   // shrinking into / growing out of a wormhole
    const fly = e.flying ? 1.1 + (o.userData.flap ? 0 : Math.sin(time * 4 + o.userData.phase) * 0.12) : 0;   // flappers bob with their wingbeat instead
    o.position.set(x, fly, z); o.rotation.y = hd;
    if (e.hole || o.userData.sk != null || o.userData.fall) heldPose(o, e, dt, time);   // caught in / dropping out of a black hole
    jag.pose(o, e, paused ? 0 : dt * speed, time, d);
    const body = o.children[0], sp = e.frozeT > 0 ? 0 : S.PESTS[e.type].speed * (e.slowT > 0 ? 1 - e.slowF : 1);
    const ph = time * sp * 9 + o.userData.phase;
    if (o.userData.mixer) o.userData.mixer.update(paused ? 0 : dt * speed * (0.6 + sp * 0.55));
    else if (o.userData.glb) {   // Meshy model with no run clip: flyers hover and bank, walkers hop and wiggle
      const u = o.userData;
      if (u.flap) {   // wingbeats: faster when the pest is faster, slower when slowed, stopped when frozen
        if (!paused) u.beat += dt * speed * FLAP.rate * (sp > 0 ? 0.6 + sp * 0.3 : 0);
        u.flap.value = wingAngle(u.beat); u.beatU.value = u.beat;
        body.position.y = bodyLift(u.beat) * 0.07;
        body.rotation.x = 0.16 + Math.sin(2 * Math.PI * u.beat) * 0.04;             // nose down into the flight
        body.rotation.z = Math.sin(time * 0.9 + u.phase) * 0.1;                      // slow, gentle bank
      } else if (e.flying) { body.position.y = 0; body.rotation.z = Math.sin(time * 2.2 + u.phase) * 0.22; body.rotation.x = 0.12 + Math.sin(time * 4.4) * 0.05; }
      else { body.position.y = Math.abs(Math.sin(ph * 1.4)) * 0.06; body.rotation.y = Math.sin(ph * 1.4) * 0.18; }
    } else {
      body.position.y = e.flying ? 0 : Math.abs(Math.sin(ph)) * 0.07;
      body.scale.set(1 + Math.sin(ph * 2) * 0.04, 1 - Math.sin(ph * 2) * 0.05, 1);
    }
    if (o.userData.wings) o.userData.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.5 + Math.sin(time * 22) * 0.45); });
    if (o.userData.aura) o.userData.aura.rotation.z = time;
    const hb = o.userData.hb;
    hb.visible = e.hp < e.max || e.type === 'boss';
    if (hb.visible) { hb.quaternion.copy(o.quaternion).invert().multiply(camera.quaternion); const f = Math.max(0, e.hp / e.max); o.userData.fg.scale.x = Math.max(0.001, f); o.userData.fg.position.x = -0.29 * (1 - f); }
    // Frozen pests turn icy; poisoned ones glow a pulsing toxic green.
    const tox = e.poisonT > 0 && e.hp > 0;
    const tint = e.sleepT > 0 ? SLP.tint : e.cosT > 0 ? COS.tint : e.frozeT > 0 ? 0x9fe3ff : e.fireT > 0 || e.heat > 2 ? 0xff5a14 : e.dryT > 0 ? 0xc07a3a : e.gasT > 0 ? ENV.tint : tox ? TOX.body : null;
    if (o.userData.tint !== tint) { o.userData.tint = tint; o.userData.tintMats = []; body.traverse(m => { if (m.isMesh && m.material.emissive && m.material !== eyeW && m.material !== eyeB) { if (m.material.userData.fin) { if (tint != null) { m.material.emissive.set(tint); m.material.emissiveIntensity = .8; o.userData.tintMats.push(m.material); } else m.material.emissiveIntensity = 1; return; } if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = 1; } const own = !o.userData.glb && PEST_LOOK[e.type].emissive; m.material.emissive.set(tint ?? (own ? PEST_LOOK[e.type].color : 0x000000)); m.material.emissiveIntensity = tint ? .8 : (own ? .55 : 0); o.userData.tintMats.push(m.material); } }); }
    if (tint === TOX.body) { const k = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 7 + o.userData.phase)); for (const m of o.userData.tintMats) m.emissiveIntensity = k; }
    toxicLook(o, e, tox, time);
  }
  for (const [id, o] of enemyObjs) if (!alive.has(id)) { o.removeFromParent(); enemyObjs.delete(id); }
  // Summoner walkers: come out of the hut and waddle back up the path.
  const aliveM = new Set();
  for (const m of G.minions || []) {
    aliveM.add(m.id);
    let o = minionObjs.get(m.id);
    if (!o) { o = makeMinion(m); minionObjs.set(m.id, o); }
    const path = G.paths[m.lane], d = m.pd + (m.d - m.pd) * alpha;
    o.visible = d <= path.total;
    const [x, z, hd] = S.posAt(path, d), ph = time * 11 + m.id;
    if (o.userData.gem) { crystalPose(o, m, x, z, hd); continue; }
    o.position.set(x, o.userData.mixer ? 0 : Math.abs(Math.sin(ph)) * 0.06, z); o.rotation.y = hd + Math.PI;
    if (o.userData.mixer) o.userData.mixer.update(paused ? 0 : dt * speed * 1.3);   // walk clip, a bit quick: they're little
    else o.children[0].rotation.z = Math.sin(ph) * 0.15;
    const f = Math.max(0.35, m.hp / m.max); o.children[0].scale.setScalar(o.userData.s * (0.6 + 0.4 * f));   // shrinks as it gets hurt
  }
  for (const [id, o] of minionObjs) if (!aliveM.has(id)) { o.removeFromParent(); minionObjs.delete(id); }
  syncTitan(alpha, dt, time);
  syncSloth(alpha, dt, time);
  syncEnvy(alpha, dt, time);
  syncGreed(alpha, dt, time);
  pris.sync(alpha, dt, time);
  pat.sync(alpha, dt, time);
  alch.sync(alpha, dt, time);
  toy.sync(alpha, dt, time);   // before the Jaegers: they draw the particles both use
  jag.sync(alpha, dt, time);
  // Towers: hop on attack, turn to face the target, standees face the camera.
  for (const o of towerObjs.values()) {
    const u = o.userData;
    if (u.t.spec.role === 'Artist') {   // grooving to their own music: a smooth bob and a little sway, once per beat
      const ph = time * Math.PI * 2 + u.t.id * 0.9;
      u.body.position.y = 0.14 + 0.09 * (0.5 - 0.5 * Math.cos(ph));
      u.body.rotation.z = Math.sin(ph / 2) * 0.09;
      const sq = Math.sin(ph) * 0.025; u.body.scale.set(1 + sq, 1 - sq, 1 + sq);
    } else {
    if (u.hop > 0) u.hop = Math.max(0, u.hop - dt * 5);
    const k = Math.sin((1 - u.hop) * Math.PI) * (u.hop > 0 ? 1 : 0);
    u.body.position.y = 0.14 + k * 0.14;
    u.body.scale.set(1 + k * 0.06, 1 - k * 0.04, 1 + k * 0.06);
    }
    if (u.face != null) { let d = u.face - u.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); u.body.rotation.y += d * Math.min(1, dt * 12); }
    if (u.billboard) u.billboard.rotation.y = Math.atan2(camera.position.x - o.position.x - board.position.x, camera.position.z - o.position.z - board.position.z) - u.body.rotation.y;
    if (u.glow) u.glow.material.color.setHSL(...hslPulse(u.t.spec.finish, time));
  }
  finishTick(time);
  if (ghost?.userData.billboard) ghost.userData.billboard.rotation.y = Math.atan2(camera.position.x - ghost.position.x - board.position.x, camera.position.z - ghost.position.z - board.position.z);
  if (ambientUpd) ambientUpd(dt, time);
  if (curTheme?._water) curTheme._water.map.offset.set(time * 0.02, Math.sin(time * 0.4) * 0.05);
  for (const sp of spinners) sp.rotation.y += sp.userData.spin * dt;
  // Effects.
  const cur = fx; fx = [];   // effects can start new effects while updating (trails, smoke): those land in the new fx list
  const keep = cur.filter(f => {
    f.t += f.game ? (paused || G.phase === 'won' || G.phase === 'lost' ? 0 : dt * speed) : dt;
    if (f.t < 0) { f.mesh.visible = false; return true; }
    f.mesh.visible = true;
    const k = Math.min(1, f.t / f.dur); f.upd.call(f, k); if (k >= 1) { f.mesh.removeFromParent(); return false; } return true;
  });
  fx = keep.concat(fx);
  syncBuffFx(time); drawAbility();
  controls.update();
  // screen shake from big abilities
  let sx = 0, sy = 0;
  if (shake > 0.002) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; camera.position.x += sx; camera.position.y += sy; shake *= Math.pow(0.02, dt); } else shake = 0;
  if (!document.hidden) renderer.render(scene, camera);   // a hidden duo tab keeps playing, but skips drawing
  camera.position.x -= sx; camera.position.y -= sy;
  raf(frame);
}
const _c = new THREE.Color(), _h = {};
function hslPulse(finish, t) {
  if (finish === 'Rainbow') return [(t * 0.3) % 1, 1, 0.6];
  _c.set(S.FINISHES[finish]?.color ?? 0xffffff).getHSL(_h);
  return [_h.h, _h.s, _h.l * (0.75 + 0.25 * Math.sin(t * 4))];
}

// ---------- Disaster Jaegers (looks in jaeger.js) ----------
const fxTools = { S, G: () => G, board: () => board, camera: () => camera, renderer: () => renderer, paused: () => paused, speed: () => speed, towerObjs, enemyObjs, sfx, gfx, shockRing, ringFx, bolt, twinkle, screenFlash,
  softTex: () => (slothTextures(), softTex), starTex: () => (greedTextures(), starTex), shake: v => { shake = Math.max(shake, v); }, height: o => sizeHeight(o.userData.t.spec, BYID[o.userData.t.spec.pet]) };
const jag = initJaeger(fxTools);
// ---------- Living Toys (looks in toy.js) ----------
const toy = initToy(fxTools);
// ---------- Alchemist Creations (looks in alchemy.js) ----------
const alch = initAlchemy(fxTools);
const pris = initPrism(fxTools);   // Prismatic Beasts (looks in prism.js)
const pat = initPatient(fxTools);   // Patients (looks in patient.js)

// ---------- Kaiju and Jaeger abilities: button and effects ----------
// One button per Kaiju you've placed: a round portrait with a cooldown sweep; glows when ready. Tap it to fire;
// Q fires the first one that's ready.
function myKaijus() { return G ? G.towers.filter(t => t.p === ME && S.abilityOf(t.spec)).sort((a, b) => a.id - b.id) : []; }
function drawAbility() {
  const box = $('abil'), ts = myKaijus();
  if (!ts.length) { box.hidden = true; box._ids = ''; box.innerHTML = ''; return; }
  const ids = ts.map(t => t.id + S.abilityOf(t.spec)).join(',');
  if (box._ids !== ids) {
    box._ids = ids; box.hidden = false; box.classList.toggle('many', ts.length > 1);
    box.innerHTML = ts.map(t => { const A = S.ABILITIES[S.abilityOf(t.spec)];
      return `<div class="abil" data-id="${t.id}" style="--ac:#${A.color.toString(16).padStart(6, '0')}"><button class="abtn" aria-label="${esc(A.name)}"><img src="${thumb(t.spec.pet)}" alt=""><i class="abicon">${A.icon}</i><b class="abcd"></b></button><span class="abname">${esc(A.name)}</span></div>`; }).join('');
    for (const el of box.children) {
      const id = +el.dataset.id, btn = el.querySelector('.abtn');
      btn.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); fireAbility(id); });
      btn.addEventListener('click', e => { if (e.detail === 0) fireAbility(id); });   // keyboard Enter/Space
    }
  }
  for (const el of box.children) {
    const t = ts.find(x => x.id === +el.dataset.id); if (!t) continue;
    const total = S.ABILITIES[S.abilityOf(t.spec)].cd * S.TPS, left = Math.max(0, t.ab || 0);
    el.style.setProperty('--p', (1 - left / total).toFixed(4));
    el.classList.toggle('ready', left <= 0);
    el.querySelector('.abcd').textContent = left > 0 ? Math.ceil(left / S.TPS) : '';
  }
}
function fireAbility(id) {
  const ts = myKaijus(); if (!ts.length) return;
  const t = id != null ? ts.find(x => x.id === id) : (ts.find(x => !(x.ab > 0)) || ts[0]); if (!t) return;
  if (t.ab > 0) { $('abil').querySelector(`[data-id="${t.id}"]`)?.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 180); return; }
  cmd({ t: 'ability', id: t.id });
}
addEventListener('keydown', e => { if (G && (e.key === 'q' || e.key === 'Q')) fireAbility(); });

// Effects run on game time, so they keep pace at 2x and 3x speed.
const glowMat = (color, opacity = 0.9) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
const sphGeo = new THREE.SphereGeometry(1, 24, 16), cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), boxGeo = new THREE.BoxGeometry(1, 1, 1);
const octGeo = new THREE.OctahedronGeometry(1, 0), coneGeo = new THREE.ConeGeometry(1, 1, 24, 1, true), torGeo = new THREE.TorusGeometry(1, 0.06, 8, 48);
const ease = { out: f => 1 - (1 - f) * (1 - f), in: f => f * f, inOut: f => f < .5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f) };
const rr = (a, b) => a + Math.random() * (b - a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let shake = 0;
function gfx(mesh, dur, upd, delay = 0) {
  const f = { mesh, t: -delay, dur, upd, game: true };
  if (delay > 0) mesh.visible = false; else upd.call(f, 0);   // never show a frame of the raw mesh
  addFx(f); return mesh;
}
// Artillery: a big round shell lobbed high, trailing smoke, landing where the sim says (ev.lob seconds of game time).
const shellMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.45, metalness: 0.4 });
function lobShell(from, ev, color, role = 'Artillery') {
  if (role === 'Candy') return syrupLob(from, ev);
  const a = V(from.x, 0.9, from.z), b = V(ev.x, 0.15, ev.z), h = 2.4 + a.distanceTo(b) * 0.18;
  const m = new THREE.Group(), pm = projMesh('Artillery'), glow = new THREE.Mesh(sphGeo, glowMat(color, pm ? 0.3 : 0.55));
  const ball = pm ? pm.wrap : new THREE.Mesh(sphGeo, shellMat);
  if (!pm) ball.scale.setScalar(0.17); glow.scale.setScalar(0.24); m.add(ball, glow);
  gfx(m, ev.lob, f => {
    m.position.copy(a).lerp(b, f); m.position.y += Math.sin(f * Math.PI) * h;
    m.rotation.x += 0.3; glow.material.opacity = 0.35 + 0.25 * Math.sin(f * 30);
    if (Math.random() < 0.5) {   // smoke trail
      const sm = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.45, depthWrite: false })); sm.position.copy(m.position); const s = rr(0.06, 0.11);
      gfx(sm, 0.5, g2 => { sm.scale.setScalar(s * (1 + g2 * 2)); sm.material.opacity = 0.4 * (1 - g2); });
    }
  });
}
// Kaiju attack: an atomic breath beam from the mouth to the target for ev.dur seconds (game time), following the target.
// Layers: white-hot core, cyan body, deep-blue glow and halo, two spiralling energy strands, sparks racing down the beam,
// a flaring mouth glow and a burning blue impact with shockwaves. Width ramps in fast and flickers; the tail fades after.
let helixGeo = null;
function helix() {
  if (helixGeo) return helixGeo;
  const pts = []; for (let i = 0; i <= 160; i++) { const f = i / 160, a = f * Math.PI * 2 * 7; pts.push(V(Math.cos(a), f, Math.sin(a))); }
  helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.11, 6, false);
  return helixGeo;
}
const BEAM_C = { core: 0xe2f9ff, body: 0x3cb8ff, glow: 0x1a66ff, halo: 0x0f2fc8, spark: 0x8fe8ff };
// a see-through color that tints instead of adding light, so the blue stays blue on bright ground
const tintMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
function atomicBeam(ev) {
  const o = towerObjs.get(ev.id); if (!o) return;
  const spec = o.userData.t.spec, H = sizeHeight(spec, BYID[spec.pet]), k = H / 1.7;
  const end = V(ev.x, 0.35, ev.z);
  const mouth = () => { const f = o.userData.face ?? 0; return V(o.position.x + Math.sin(f) * 0.28 * k, H * 0.8, o.position.z + Math.cos(f) * 0.28 * k); };
  const target = () => { const to = G.towers.find(x => x.id === ev.id)?.beam?.to ?? ev.to, p = enemyObjs.get(to)?.position; if (p) end.set(p.x, 0.35, p.z); return end; };
  o.userData.hop = 1;
  const beam = new THREE.Group();
  const core = new THREE.Mesh(cylGeo, glowMat(BEAM_C.core, 1)), body = new THREE.Mesh(cylGeo, glowMat(BEAM_C.body, 0.7));
  const glow = new THREE.Mesh(cylGeo, tintMat(BEAM_C.glow, 0.55)), halo = new THREE.Mesh(cylGeo, tintMat(BEAM_C.halo, 0.22));
  const spin = new THREE.Group(), s1 = new THREE.Mesh(helix(), glowMat(BEAM_C.spark, 0.9)), s2 = new THREE.Mesh(helix(), tintMat(BEAM_C.glow, 0.8));
  s2.rotation.y = Math.PI; spin.add(s1, s2);
  beam.add(halo, glow, body, core, spin);
  const lip = new THREE.Mesh(sphGeo, glowMat(BEAM_C.core, 0.9)), lipHalo = new THREE.Mesh(sphGeo, tintMat(BEAM_C.glow, 0.45));
  const hit = new THREE.Mesh(sphGeo, glowMat(BEAM_C.body, 0.8)), hitHalo = new THREE.Mesh(sphGeo, tintMat(BEAM_C.glow, 0.4));
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), tintMat(BEAM_C.halo, 0.4)); scorch.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group(); grp.add(beam, lip, lipHalo, hit, hitHalo, scorch);
  const D = ev.dur, tail = 0.16, T = D + tail;
  let lastPulse = -1;
  // charge: blue sparks rise around the Kaiju (its spines lighting up) just before it fires
  sparks(o.position.x, H * 0.4, o.position.z, BEAM_C.body, 10, 1.6, 0.35, 0.04, 0, 2);
  flashLight(o.position.x, H * 0.7, o.position.z, BEAM_C.glow, 40, 0.3);
  shockRing(o.position.x, o.position.z, 0.9 * k, BEAM_C.glow, 0.35);
  gfx(grp, T, function (f) {
    const t = f * T, a = mouth(), b = target();
    o.userData.face = Math.atan2(b.x - o.position.x, b.z - o.position.z);
    const L = orient(beam, a, b);
    const grow = Math.min(1, t / 0.06), fade = t < D ? 1 : Math.max(0, 1 - (t - D) / tail), w = grow * fade;
    const fl = 0.85 + 0.15 * Math.sin(t * 95) + 0.08 * (Math.random() - 0.5);
    core.scale.set(0.042 * w * fl, L, 0.042 * w * fl);
    body.scale.set(0.08 * w * fl, L, 0.08 * w * fl);
    glow.scale.set(0.15 * w * (0.9 + 0.1 * fl), L, 0.15 * w * (0.9 + 0.1 * fl));
    halo.scale.set(0.27 * w, L, 0.27 * w);
    spin.position.y = -L / 2; spin.scale.set(0.16 * w, L, 0.16 * w); spin.rotation.y = -t * 26;
    core.material.opacity = fade; body.material.opacity = 0.6 * fade; glow.material.opacity = 0.55 * fade; halo.material.opacity = (0.18 + 0.06 * fl) * fade;
    s1.material.opacity = 0.9 * fade; s2.material.opacity = 0.8 * fade;
    lip.position.copy(a); lip.scale.setScalar(0.16 * k * w * fl); lipHalo.position.copy(a); lipHalo.scale.setScalar(0.34 * k * w);
    lip.material.opacity = 0.9 * fade; lipHalo.material.opacity = 0.45 * fade;
    hit.position.copy(b); hit.scale.setScalar(0.18 * w * fl); hitHalo.position.copy(b); hitHalo.scale.setScalar((0.36 + 0.14 * Math.sin(t * 40)) * w);
    hit.material.opacity = 0.8 * fade; hitHalo.material.opacity = 0.4 * fade;
    scorch.position.set(b.x, 0.07, b.z); scorch.scale.setScalar((ev.splash || 1.2) * 0.5 * w); scorch.material.opacity = 0.35 * fade;
    if (t < D) {
      // energy racing down the beam
      if (Math.random() < 0.9) {
        const p = new THREE.Mesh(sphGeo, glowMat(Math.random() < 0.5 ? BEAM_C.core : BEAM_C.spark, 0.95)), s = rr(0.03, 0.06);
        gfx(p, 0.18, g2 => { const a2 = mouth(), b2 = target(); p.position.copy(a2).lerp(b2, g2); p.position.y += Math.sin(g2 * 20) * 0.04; p.scale.setScalar(s * (1 - g2 * 0.5)); p.material.opacity = 0.95 * (1 - g2 * 0.6); });
      }
      // the impact boils: sparks every frame-ish, a shockwave on each damage pulse
      if (Math.random() < 0.55) sparks(b.x, 0.3, b.z, Math.random() < 0.4 ? BEAM_C.core : BEAM_C.body, 3, 2.6, 0.4, 0.04);
      const pulse = Math.floor(t / (D / S.BEAM_PULSES));
      if (pulse !== lastPulse && pulse < S.BEAM_PULSES) { lastPulse = pulse; shockRing(b.x, b.z, (ev.splash || 1.2) * 0.75, BEAM_C.body, 0.3, 0, 0.1, 1.5); flashLight(b.x, 0.4, b.z, BEAM_C.glow, 25, 0.15); }
      shake = Math.max(shake, 0.05);
    } else if (!this.done) {   // closing blast where the beam ends
      this.done = true; shockRing(b.x, b.z, ev.splash || 1.2, BEAM_C.glow, 0.45, 0, 0.12, 2); sparks(b.x, 0.3, b.z, BEAM_C.body, 14, 3.2, 0.5, 0.05);
    }
  });
}
// ...and the explosion where it lands: fireball, shockwave across the splash, sparks and a puff of dirt.
// Candy: a bottle of glowing purple syrup lobbed high and slow, tumbling end over end and dripping syrup on the way;
// it lands with a glassy crack and a huge sticky splash that lingers as a shimmering puddle while the slow lasts.
const SYRUP = { deep: 0x5a12c8, body: 0x9b3cff, bright: 0xd07bff, glint: 0xf3d9ff, dark: 0x2a0657 };
let splatGeo = null;
function syrupLob(from, ev) {
  const a = V(from.x, 1.0, from.z), b = V(ev.x, 0.2, ev.z), h = 3.2 + a.distanceTo(b) * 0.22;
  const m = new THREE.Group(), pm = projMesh('Candy'), aura = new THREE.Mesh(sphGeo, glowMat(SYRUP.body, 0.35));
  const bottle = pm ? pm.wrap : new THREE.Mesh(sphGeo, tintMat(SYRUP.body, 0.9));
  if (!pm) bottle.scale.setScalar(0.16); aura.scale.setScalar(0.3); m.add(aura, bottle);
  const spinAxis = V(rr(-0.3, 0.3), 0, 1).normalize();
  gfx(m, ev.lob, f => {
    m.position.copy(a).lerp(b, f); m.position.y += Math.sin(f * Math.PI) * h;
    bottle.rotateOnAxis(spinAxis, 0.14);   // slow end-over-end tumble
    aura.material.opacity = 0.25 + 0.15 * Math.sin(f * 24); aura.scale.setScalar(0.28 + 0.05 * Math.sin(f * 18));
    if (Math.random() < 0.55) {   // syrup drips that fall and fade
      const d = new THREE.Mesh(sphGeo, tintMat(Math.random() < 0.5 ? SYRUP.body : SYRUP.deep, 0.85)), s = rr(0.035, 0.06);
      d.position.copy(m.position); d.scale.set(s, s * 1.5, s); let vy = 0, last = 0;
      gfx(d, 0.55, function (g2) { const dt = (g2 - last) * this.dur; last = g2; vy -= 7 * dt; d.position.y = Math.max(0.05, d.position.y + vy * dt); d.material.opacity = 0.85 * (1 - g2); });
    }
    if (Math.random() < 0.35) {   // magic sparkles shed from the glass
      const sp = new THREE.Mesh(sphGeo, glowMat(SYRUP.glint, 0.9)), s = rr(0.02, 0.04);
      sp.position.copy(m.position).add(V(rr(-0.12, 0.12), rr(-0.12, 0.12), rr(-0.12, 0.12)));
      gfx(sp, 0.45, g2 => { sp.scale.setScalar(s * (1 - g2)); sp.position.y += 0.006; sp.material.opacity = 0.9 * (1 - g2); });
    }
  });
}
function syrupSplash(ev) {
  const { x, z, r } = ev, slow = S.ROLES.Candy.residue.dur;   // the puddle is the residue: it lasts exactly as long
  splatGeo ||= new THREE.CircleGeometry(1, 28);
  flashLight(x, 0.5, z, SYRUP.body, 14, 0.22);
  // glass shards
  for (let i = 0; i < 10; i++) {
    const sh = new THREE.Mesh(boxGeo, glowMat(SYRUP.glint, 0.95)), v = V(rr(-1, 1), rr(0.6, 1.4), rr(-1, 1)).normalize().multiplyScalar(rr(2.2, 3.6));
    sh.scale.set(rr(0.02, 0.04), rr(0.05, 0.09), 0.01); sh.position.set(x, 0.3, z); const spin = V(rr(-12, 12), rr(-12, 12), rr(-12, 12)); let last = 0;
    gfx(sh, rr(0.45, 0.7), function (f) { const dt = (f - last) * this.dur; last = f; v.y -= 9 * dt; sh.position.addScaledVector(v, dt); if (sh.position.y < 0.04) { sh.position.y = 0.04; v.multiplyScalar(0.4); } sh.rotation.x += spin.x * dt; sh.rotation.y += spin.y * dt; sh.material.opacity = 0.95 * (1 - f); });
  }
  // the burst: a syrup dome that blooms out and slumps flat
  const dome = new THREE.Mesh(sphGeo, tintMat(SYRUP.deep, 0.7)), domeGlow = new THREE.Mesh(sphGeo, glowMat(SYRUP.body, 0.22));
  dome.position.set(x, 0.05, z); domeGlow.position.set(x, 0.05, z);
  gfx(dome, 0.55, f => { const k = ease.out(f); dome.scale.set(0.2 + r * 0.75 * k, (0.2 + 0.9 * Math.sin(Math.min(1, f * 1.6) * Math.PI)) * 0.55, 0.2 + r * 0.75 * k); dome.material.opacity = 0.7 * (1 - f * f); });
  gfx(domeGlow, 0.4, f => { domeGlow.scale.setScalar(0.3 + r * 0.5 * ease.out(f)); domeGlow.material.opacity = 0.22 * (1 - f); });
  // syrup globs flung out in arcs, each leaving a splat where it lands
  for (let i = 0; i < 26; i++) {
    const ang = rr(0, Math.PI * 2), dist = r * rr(0.35, 1.0), peak = rr(0.4, 1.1), s = rr(0.06, 0.13);
    const blob = new THREE.Mesh(sphGeo, tintMat(i % 3 ? SYRUP.body : SYRUP.deep, 0.9));
    const ex = x + Math.cos(ang) * dist, ez = z + Math.sin(ang) * dist, dur = rr(0.35, 0.6);
    gfx(blob, dur, f => { blob.position.set(x + (ex - x) * f, 0.15 + Math.sin(f * Math.PI) * peak, z + (ez - z) * f); blob.scale.set(s, s * (1 + 0.6 * Math.sin(f * Math.PI)), s); if (f >= 1) blob.visible = false; });
    const sp = new THREE.Mesh(splatGeo, tintMat(SYRUP.deep, 0.7)); sp.rotation.x = -Math.PI / 2; sp.position.set(ex, 0.07 + i * 0.0004, ez); const ss = s * rr(1.6, 2.6);
    gfx(sp, slow, f => { sp.scale.setScalar(ss * Math.min(1, f * 12)); sp.material.opacity = 0.7 * (f < 0.75 ? 1 : (1 - f) / 0.25); }, dur);
  }
  // the puddle: overlapping syrup pools across the whole splash, shimmering while the slow lasts
  const pool = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(splatGeo, tintMat(i ? SYRUP.deep : SYRUP.dark, i ? 0.4 : 0.35)), ang = rr(0, Math.PI * 2), d = i ? r * rr(0.15, 0.45) : 0;
    p.rotation.x = -Math.PI / 2; p.position.set(Math.cos(ang) * d, 0.055 + i * 0.002, Math.sin(ang) * d); p.userData.s = i ? r * rr(0.45, 0.65) : r * 0.9; pool.add(p);
  }
  const sheen = new THREE.Mesh(splatGeo, glowMat(SYRUP.body, 0.25)); sheen.rotation.x = -Math.PI / 2; sheen.position.y = 0.07; pool.add(sheen);
  pool.position.set(x, 0, z);
  gfx(pool, slow, f => {
    const grow = ease.out(Math.min(1, f * 5)), fade = f < 0.7 ? 1 : (1 - f) / 0.3;
    pool.children.forEach((p, i) => { if (p === sheen) return; p.scale.setScalar(p.userData.s * grow); p.material.opacity = (i ? 0.4 : 0.35) * fade; });
    sheen.scale.setScalar(r * 0.8 * grow * (0.9 + 0.1 * Math.sin(f * 20))); sheen.material.opacity = (0.18 + 0.1 * Math.sin(f * 14)) * fade;
    if (Math.random() < 0.4 * fade) {   // mystic bubbles and motes rising off the puddle
      const ang = rr(0, Math.PI * 2), d = rr(0, r * 0.85), b = new THREE.Mesh(sphGeo, glowMat(Math.random() < 0.5 ? SYRUP.bright : SYRUP.glint, 0.8)), s = rr(0.025, 0.05);
      b.position.set(x + Math.cos(ang) * d, 0.08, z + Math.sin(ang) * d);
      gfx(b, rr(0.6, 1), g2 => { b.position.y = 0.08 + g2 * 0.6; b.scale.setScalar(s * (1 - g2 * 0.5)); b.material.opacity = 0.8 * (1 - g2); });
    }
  });
  shockRing(x, z, r, SYRUP.body, 0.45); shockRing(x, z, r * 0.7, SYRUP.deep, 0.55, 0.06);
  sparks(x, 0.3, z, SYRUP.glint, 14, 3.2, 0.6, 0.04);
}
function shellBoom(ev) {
  const { x, z, r } = ev;
  flashLight(x, 0.4, z, 0xffa040, 30, 0.25);
  const fb = new THREE.Mesh(sphGeo, glowMat(0xff8a3d, 0.9)); fb.position.set(x, 0.25, z);
  gfx(fb, 0.45, f => { fb.scale.setScalar(0.2 + ease.out(f) * r * 0.55); fb.material.opacity = 0.9 * (1 - f); });
  shockRing(x, z, r, 0xffd27a, 0.4);
  sparks(x, 0.2, z, 0xffb347, 12, 3, 0.5, 0.05);
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x6b5236, transparent: true, opacity: 0.7, depthWrite: false }));
    const ang = rr(0, Math.PI * 2), dist = rr(0.1, r * 0.5), s = rr(0.1, 0.18); d.position.set(x, 0.15, z);
    gfx(d, 0.6, f => { d.position.set(x + Math.cos(ang) * dist * ease.out(f), 0.15 + Math.sin(f * Math.PI) * 0.4, z + Math.sin(ang) * dist * ease.out(f)); d.scale.setScalar(s * (1 + f)); d.material.opacity = 0.7 * (1 - f); });
  }
}
// ---------- Gem Fossil ----------
// Each Gem Fossil's crystals (and claw slashes) take the colour of its gem: the first word of the pet's id.
const GEM_COLOR = { amber: 0xffa82e, amethyst: 0xa45cff, azurite: 0x2f6bff, diamond: 0xd8f4ff, opal: 0xf6d8ff, fluorite: 0x5effc4, garnet: 0xc8173f,
  gold: 0xffd23f, topaz: 0xffb347, jade: 0x2fbf71, malachite: 0x18a36d, marble: 0xf1ede4, lapis: 0x2346c8, obsidian: 0x3a2f52, peridot: 0xa6e22e,
  ruby: 0xff2d55, sapphire: 0x2d6bff, silver: 0xd3dce8, copper: 0xd9774a };
const gemColor = pet => GEM_COLOR[String(pet || '').split('-')[0]] ?? KIND_COLOR.gem ?? 0x7fe8ff;
const towerGem = id => gemColor(G.towers.find(x => x.id === id)?.spec.pet);
const crystalGeo = new THREE.OctahedronGeometry(1, 0), arcGeos = new Map();
// a flat claw-mark arc (radius r, 34° long, thin), centred on +z so a group's rotation.y aims it
function arcGeo(r) {
  const k = Math.round(r * 20) / 20;
  if (!arcGeos.has(k)) { const len = 0.6; arcGeos.set(k, new THREE.RingGeometry(k - 0.035, k + 0.035, 18, 1, -Math.PI / 2 - len / 2, len)); }
  return arcGeos.get(k);
}
// A claw mark as a 3D tube along a curve: full width with short pointed ends. Built fresh per swipe (it draws in with
// drawRange) and thrown away when the swipe ends.
function clawTube(pts, R, seg = 28, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(pts), frames = curve.computeFrenetFrames(seg, false);
  const pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t), r = R * Math.max(0.05, Math.min(1, t / 0.14, (1 - t) / 0.14));
    for (let j = 0; j < rad; j++) {
      const a = (j / rad) * Math.PI * 2, n = frames.normals[i], b = frames.binormals[i];
      pos.push(p.x + r * (Math.cos(a) * n.x + Math.sin(a) * b.x), p.y + r * (Math.cos(a) * n.y + Math.sin(a) * b.y), p.z + r * (Math.cos(a) * n.z + Math.sin(a) * b.z));
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * rad + j, b2 = i * rad + (j + 1) % rad, c = a + rad, d = b2 + rad; idx.push(a, c, b2, b2, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.per = rad * 6; g.userData.seg = seg; return g;
}
// Claw swipe: a cone flash on the ground toward the target, then a slash of three parallel 3D claw marks cuts through
// the air over the target. The slash stands upright across the Fossil's line of attack (it turns with the Fossil, it
// doesn't face the camera), tilted 45 degrees, and the marks bow out away from the Fossil like a real swipe. Swipes
// alternate: a left slash (\) on the left of the target, then its mirror (/) on the right; side by side the two just miss.
// Each mark: a glossy lit body in the gem's colour, a soft glow around it and a white-hot streak down its front.
// They draw in together from the top, hold, then fade.
function clawFx(o, ev) {
  const col = towerGem(ev.id), tx = o.position.x, tz = o.position.z;
  const face = Math.atan2(ev.x - tx, ev.z - tz), half = (ev.cone / 2) * Math.PI / 180;
  const wk = `${Math.round(ev.r * 20)}:${ev.cone}`;
  if (!arcGeos.has(wk)) arcGeos.set(wk, new THREE.CircleGeometry(Math.round(ev.r * 20) / 20, 20, -Math.PI / 2 - half, half * 2));
  const wedge = new THREE.Mesh(arcGeos.get(wk), glowMat(col, 0.12));
  wedge.rotation.x = -Math.PI / 2; const wg = new THREE.Group(); wg.add(wedge); wg.position.set(tx, 0.07, tz); wg.rotation.y = face;
  gfx(wg, 0.22, f => { wedge.material.opacity = 0.18 * (1 - f); });
  // the slash's frame: across (sideways to the attack, pointing to the camera's right), up, and fwd (away from the Fossil)
  const fwd = V(Math.sin(face), 0, Math.cos(face)), across = V(fwd.z, 0, -fwd.x);
  if (across.dot(V(1, 0, 0).applyQuaternion(camera.quaternion)) < 0) across.negate();
  const L = 1.5, gap = 0.27, R = 0.06, A = Math.PI / 4, sd = ev.side ? -1 : 1;   // sd -1: left slash, +1: right slash
  const d = [-sd * Math.sin(A), -Math.cos(A)], pp = [Math.cos(A), -sd * Math.sin(A)];   // down the stroke / across it, in (across, up)
  const off = sd * (Math.sin(A) * L * 0.36 + Math.cos(A) * gap * 0.55), mid = V(ev.x, 0.7, ev.z).addScaledVector(across, off);   // the two slashes' tips just about meet
  // the slash leans back ~35 degrees (top away from the Fossil) so the high camera sees its face, not just its edge
  const lean = 0.6, upL = V(0, Math.cos(lean), 0).addScaledVector(fwd, Math.sin(lean)), fwL = fwd.clone().multiplyScalar(Math.cos(lean)).add(V(0, -Math.sin(lean), 0));
  const P = (u, v, w) => mid.clone().addScaledVector(across, u).addScaledVector(upL, v).addScaledVector(fwL, w);
  const camDir = V(0, 0, 1).applyQuaternion(camera.quaternion);   // toward the camera: the white streak sits on the side we see
  const g = new THREE.Group(); const meshes = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.4), roughness: 0.25, metalness: 0.2, transparent: true });
  const glowM = glowMat(col, 0.22), hotM = glowMat(0xffffff, 0.9);
  for (const i of [-1, 0, 1]) {
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, s = (t - 0.5) * L, bow = Math.sin(t * Math.PI);
      pts.push(P(d[0] * s + pp[0] * (i * gap + bow * 0.06), d[1] * s + pp[1] * (i * gap + bow * 0.06), bow * 0.22));
    }
    const hot = pts.map(q => q.clone().addScaledVector(camDir, R * 0.9));
    for (const [geo, mat] of [[clawTube(pts, R), bodyMat], [clawTube(pts, R * 2.4, 28, 10), glowM], [clawTube(hot, R * 0.3, 28, 6), hotM]]) {
      const m = new THREE.Mesh(geo, mat); m.renderOrder = 12; g.add(m); meshes.push(m);
    }
  }
  gfx(g, 0.34, f => {
    const draw = ease.out(Math.min(1, f / 0.26)), fade = f < 0.45 ? 1 : 1 - ease.in((f - 0.45) / 0.55);
    for (const m of meshes) { const u = m.geometry.userData; m.geometry.setDrawRange(0, Math.ceil(u.seg * draw) * u.per); }
    bodyMat.opacity = fade; glowM.opacity = 0.22 * fade; hotM.opacity = 0.9 * fade;
    if (f >= 1) { for (const m of meshes) m.geometry.dispose(); bodyMat.dispose(); glowM.dispose(); hotM.dispose(); }
  });
  sparks(ev.x, 0.45, ev.z, col, 7, 2.2, 0.35, 0.04, 0.05);
  sparks(ev.x, 0.45, ev.z, 0xffffff, 3, 1.6, 0.25, 0.03, 0.05);
}
// The crystal itself: a big cluster of faceted gem spikes (one tall, four leaning), glassy with a glow inside.
function makeCrystal(m, g, body) {
  const col = towerGem(m.t), c = new THREE.Color(col);
  const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c.clone().multiplyScalar(0.35), roughness: 0.12, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.92 });
  const spikes = [[0, 0, 0, 0.22, 0.75], [0.2, 0.05, 0.45, 0.13, 0.45], [-0.2, -0.05, -0.5, 0.12, 0.4], [0.05, -0.22, 0.4, 0.1, 0.35], [-0.08, 0.2, -0.35, 0.11, 0.38]];
  for (const [x, z, lean, w, h] of spikes) {
    const sp = new THREE.Mesh(crystalGeo, mat); sp.scale.set(w, h, w); sp.position.set(x, h * 0.75, z); sp.rotation.set(z * 1.4, lean * 2, -x * 1.6 + lean * 0.3); body.add(sp);
  }
  const core = new THREE.Mesh(sphGeo, glowMat(col, 0.35)); core.scale.setScalar(0.28); core.position.y = 0.45; body.add(core);
  const base = new THREE.Mesh(new THREE.CircleGeometry(0.63, 16), new THREE.MeshBasicMaterial({ color: 0x3a2c22, transparent: true, opacity: 0.55, depthWrite: false }));
  base.rotation.x = -Math.PI / 2; base.position.y = 0.06; g.add(base);
  g.userData.gem = true; g.userData.born = performance.now(); g.userData.s = 1.35 * 1.5; g.userData.core = core;   // drawn 1.5x (looks only)
  board.add(g); return g;
}
// rises out of the ground fast with a little overshoot, glints, and sinks a bit / dims as it loses health
function crystalPose(o, m, x, z, hd) {
  const u = o.userData, age = (performance.now() - u.born) / 1000, f = Math.max(0.3, m.hp / m.max);
  const rise = age < 0.22 ? ease.out(age / 0.22) * 1.12 : age < 0.35 ? 1.12 - 0.12 * (age - 0.22) / 0.13 : 1;
  o.position.set(x, 0, z); o.rotation.y = hd + (m.id % 7) * 0.4;
  o.children[0].scale.set(u.s * (0.8 + 0.2 * f), u.s * rise * (0.75 + 0.25 * f), u.s * (0.8 + 0.2 * f));
  u.core.material.opacity = 0.2 + 0.25 * f + 0.1 * Math.sin(age * 5 + m.id);
}
// The crystal bursting out under a pest: the ground cracks open in a dusty ring, gem chips and sparkles fly up,
// small spikes jut out around it for a moment and a flash of the gem's colour lights the spot.
function crystalPop(ev) {
  const { x, z, r } = ev, col = towerGem(ev.id);
  flashLight(x, 0.6, z, col, 35, 0.3);
  shockRing(x, z, r, col, 0.4);
  shockRing(x, z, r * 0.6, 0xffffff, 0.25, 0, 0.1, 0.6);
  sparks(x, 0.3, z, col, 14, 3.2, 0.55, 0.05);
  sparks(x, 0.3, z, 0xffffff, 6, 2.5, 0.4, 0.035);
  const mat = new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.3), roughness: 0.15, flatShading: true, transparent: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rr(-0.3, 0.3), d = rr(0.35, r * 0.9), h = rr(0.18, 0.32);
    const sp = new THREE.Mesh(crystalGeo, mat); sp.position.set(x + Math.cos(a) * d, 0, z + Math.sin(a) * d); sp.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5);
    gfx(sp, 0.7, f => { const k = f < 0.2 ? ease.out(f / 0.2) : 1 - ease.in((f - 0.2) / 0.8); sp.scale.set(0.08, h * k, 0.08); sp.position.y = h * k * 0.5; mat.opacity = f < 0.7 ? 1 : (1 - f) / 0.3; });
  }
  for (let i = 0; i < 7; i++) {
    const d = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x7a6247, transparent: true, opacity: 0.6, depthWrite: false }));
    const a = rr(0, Math.PI * 2), dist = rr(0.2, r), s = rr(0.08, 0.15);
    gfx(d, 0.55, f => { d.position.set(x + Math.cos(a) * dist * ease.out(f), 0.1 + Math.sin(f * Math.PI) * 0.3, z + Math.sin(a) * dist * ease.out(f)); d.scale.setScalar(s * (1 + f)); d.material.opacity = 0.6 * (1 - f); });
  }
}
// The crystal breaking: a bright flash, a ring out to the shards' reach, and a spray of spinning gem shards that arc out,
// bounce on the ground and fade, with glitter.
function shardBurst(ev) {
  const { x, z, r } = ev, col = towerGem(ev.id);
  flashLight(x, 0.7, z, col, 45, 0.3);
  const fl = new THREE.Mesh(sphGeo, glowMat(0xffffff, 0.9)); fl.position.set(x, 0.5, z);
  gfx(fl, 0.25, f => { fl.scale.setScalar(0.2 + ease.out(f) * 0.6); fl.material.opacity = 0.9 * (1 - f); });
  shockRing(x, z, r, col, 0.45);
  sparks(x, 0.5, z, 0xffffff, 10, 3, 0.5, 0.035);
  const mat = new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col).multiplyScalar(0.4), roughness: 0.1, flatShading: true, transparent: true });
  for (let i = 0; i < 16; i++) {
    const sh = new THREE.Mesh(crystalGeo, mat), s = rr(0.05, 0.11); sh.scale.set(s, s * 2, s);
    const a = rr(0, Math.PI * 2), sp = rr(0.6, 1) * r * 1.6, vy = rr(2, 3.6), spin = V(rr(-14, 14), rr(-14, 14), rr(-14, 14));
    let px = x, pz = z, py = 0.5, v = vy, last = 0;
    gfx(sh, 0.8, function (f) {
      const d = (f - last) * this.dur; last = f;
      if (py > 0.05) { px += Math.cos(a) * sp * d; pz += Math.sin(a) * sp * d; v -= 12 * d; py = Math.max(0.05, py + v * d); if (py === 0.05) v = -v * 0.3; }
      sh.position.set(px, py, pz); sh.rotation.x += spin.x * d; sh.rotation.y += spin.y * d; sh.rotation.z += spin.z * d;
      mat.opacity = f < 0.6 ? 1 : (1 - f) / 0.4;
    });
  }
}
// ---------- Sloth (Deadly Sin) ----------
// The dream bubble: a soap bubble with a rainbow film swirling round its edge, a white shine, a little crescent moon
// sleeping inside it and a trail of tiny bubbles; it drifts slowly, wobbling. The pest it pops on falls asleep: it turns
// a sleepy night blue and nods, Zzz's float up from it and a dream cloud full of twinkling stars hangs over its head;
// every pulse of dream damage flashes the cloud and rains stars into it. Round the Sloth there's always a sleepy aura:
// a slowly turning lavender mist on the ground with a breathing edge, motes and little z's drifting up.
const SLP = { lav: 0xb9a6ff, blue: 0x8fa8ff, night: 0x2c2f7a, mint: 0x9ff5e0, pink: 0xffb3e6, moon: 0xfff1b0, tint: 0x4a58d8 };
const SLP_COL = [0xb9a6ff, 0x8fa8ff, 0x9ff5e0, 0xffb3e6, 0xfff1b0];
const bubObjs = new Map();
let bubTex = null, shineTex = null, moonTex = null, zTex = null, cloudTex = null, mistTex = null, softTex = null;
const slpCol = () => SLP_COL[(Math.random() * SLP_COL.length) | 0];
const sprite = (map, color, opacity, additive = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
function slothTextures() {
  if (bubTex) return;
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
  // the bubble's film: clear in the middle, a thin rainbow band round the edge (brighter on one side)
  let [c, k] = canvas(128);
  const hues = [190, 260, 310, 40, 150, 210];
  for (let i = 0; i < 360; i += 2) {
    const h = hues[Math.floor(i / 60)] + (i % 60), a0 = i * Math.PI / 180;
    k.strokeStyle = `hsla(${h},90%,72%,${0.35 + 0.45 * (0.5 + 0.5 * Math.cos(a0 - 2.4))})`; k.lineWidth = 7;
    k.beginPath(); k.arc(64, 64, 56, a0, a0 + 0.06); k.stroke();
  }
  let g = k.createRadialGradient(64, 64, 30, 64, 64, 62); g.addColorStop(0, 'rgba(200,210,255,0)'); g.addColorStop(0.75, 'rgba(200,210,255,.12)'); g.addColorStop(0.95, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  k.fillStyle = g; k.fillRect(0, 0, 128, 128);
  bubTex = new THREE.CanvasTexture(c);
  // the shine: a soft white crescent and a dot
  [c, k] = canvas(64); k.fillStyle = 'rgba(255,255,255,.95)'; k.beginPath(); k.ellipse(22, 20, 12, 6, -0.7, 0, 6.29); k.fill(); k.beginPath(); k.arc(40, 13, 3, 0, 6.29); k.fill();
  shineTex = new THREE.CanvasTexture(c);
  // a crescent moon with a glow
  [c, k] = canvas(64); g = k.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(255,241,176,.5)'); g.addColorStop(1, 'rgba(255,241,176,0)'); k.fillStyle = g; k.fillRect(0, 0, 64, 64);
  k.fillStyle = '#fff3c0'; k.beginPath(); k.arc(32, 32, 15, 0, 6.29); k.fill(); k.globalCompositeOperation = 'destination-out'; k.beginPath(); k.arc(40, 27, 13, 0, 6.29); k.fill();
  moonTex = new THREE.CanvasTexture(c);
  // a "Z"
  [c, k] = canvas(64); k.font = '900 50px "Arial Rounded MT Bold", Arial, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
  k.lineWidth = 8; k.strokeStyle = 'rgba(70,60,170,.9)'; k.strokeText('Z', 32, 34); k.fillStyle = '#ffffff'; k.fillText('Z', 32, 34);
  zTex = new THREE.CanvasTexture(c);
  // a dream cloud (thought bubble) with a dark dreamy sky inside
  [c, k] = canvas(128); k.fillStyle = 'rgba(255,255,255,.95)';
  const puffs = [[40, 58, 24], [64, 46, 28], [90, 56, 24], [52, 74, 22], [80, 76, 22], [104, 98, 7], [114, 112, 4]];
  for (const [x, y, r] of puffs) { k.beginPath(); k.arc(x, y, r + 4, 0, 6.29); k.fill(); }
  k.fillStyle = '#3a3590';
  for (const [x, y, r] of puffs.slice(0, 5)) { k.beginPath(); k.arc(x, y, r, 0, 6.29); k.fill(); }
  for (let i = 0; i < 26; i++) { k.fillStyle = `rgba(255,${230 + Math.random() * 25},${180 + Math.random() * 75},${0.5 + Math.random() * 0.5})`; const x = 28 + Math.random() * 74, y = 36 + Math.random() * 46, z = Math.random() < 0.3 ? 2.5 : 1.3; k.beginPath(); k.arc(x, y, z, 0, 6.29); k.fill(); }
  cloudTex = new THREE.CanvasTexture(c);
  // the aura's ground mist: soft lavender swirls fading out to the edge
  [c, k] = canvas(256); g = k.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(130,95,255,.45)'); g.addColorStop(0.7, 'rgba(110,110,255,.3)'); g.addColorStop(1, 'rgba(110,110,255,0)'); k.fillStyle = g; k.fillRect(0, 0, 256, 256);
  k.translate(128, 128);
  for (let i = 0; i < 70; i++) { const r = 20 + Math.random() * 100, a0 = Math.random() * 6.28; k.strokeStyle = `rgba(${Math.random() < 0.5 ? '175,150,255' : '140,215,255'},${0.2 + Math.random() * 0.3})`; k.lineWidth = 3 + Math.random() * 8; k.lineCap = 'round'; k.beginPath(); k.arc(0, 0, r, a0, a0 + 0.4 + Math.random() * 0.9); k.stroke(); }
  mistTex = new THREE.CanvasTexture(c);
  [c, k] = canvas(64); g = k.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = g; k.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  for (const t of [bubTex, shineTex, moonTex, zTex, cloudTex, mistTex, softTex]) t.colorSpace = THREE.SRGBColorSpace;
}
// a "z" that floats up, drifting side to side, growing and fading
function floatZ(x, y, z, s = 0.18, col = 0xffffff, dur = 1.3) {
  slothTextures();
  const m = sprite(zTex, col, 1, false), side = rr(-0.25, 0.25), tilt = rr(-0.4, 0.4); m.material.depthTest = false; m.renderOrder = 7;
  gfx(m, dur, f => { m.position.set(x + side * f + Math.sin(f * 7) * 0.06, y + f * 0.7, z); m.scale.setScalar(s * (0.5 + f)); m.material.rotation = tilt + Math.sin(f * 5) * 0.2; m.material.opacity = f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85; });
}
// a tiny bubble drifting up and popping
function tinyBubble(x, y, z, s = rr(0.03, 0.06), up = 0.3) {
  slothTextures();
  const m = sprite(bubTex, 0xffffff, 0.9, false), dx = rr(-0.08, 0.08), dz = rr(-0.08, 0.08);
  gfx(m, rr(0.5, 0.9), f => { m.position.set(x + dx * f, y + up * f + Math.sin(f * 9) * 0.02, z + dz * f); m.scale.setScalar(s * 2 * (1 + 0.2 * Math.sin(f * 12))); m.material.opacity = f > 0.85 ? (1 - f) / 0.15 : 0.9; });
}
function makeBubble() {
  slothTextures();
  const g = new THREE.Group(), body = new THREE.Group();
  const fill = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.12, depthWrite: false })); fill.scale.setScalar(0.3);
  const film = sprite(bubTex, 0xffffff, 0.95, false); film.scale.setScalar(0.66);
  const glow = sprite(softTex, SLP.lav, 0.35); glow.scale.setScalar(0.95);
  const shine = sprite(shineTex, 0xffffff, 0.9, false); shine.scale.setScalar(0.62); shine.renderOrder = 5;
  const moon = sprite(moonTex, 0xffffff, 0.95); moon.scale.setScalar(0.3);
  body.add(glow, fill, moon, film, shine); g.add(body);
  Object.assign(g.userData, { body, film, moon, glow, shine, age: 0, trail: 0, zz: 0.3 });
  board.add(g); return g;
}
// the Sloth taking a slow, deep breath and blowing: tiny bubbles puff out in front of it and a soft ring spreads
function blowFx(o) {
  const x = o.position.x, z = o.position.z, f = o.userData.face ?? 0, mx = x + Math.sin(f) * 0.3, mz = z + Math.cos(f) * 0.3;
  ringFx(x, z, 0.6, SLP.lav, 0.4);
  for (let i = 0; i < 6; i++) tinyBubble(mx + rr(-0.12, 0.12), 0.7 + rr(-0.1, 0.15), mz + rr(-0.12, 0.12), rr(0.025, 0.05), 0.4);
  floatZ(x + rr(-0.2, 0.2), 1.1, z, 0.13, SLP.lav, 1.1);
}
// The pop: a flash, a soapy ring racing out, droplets flung in every direction, a puff of foam, and the splash ring on the
// ground. The pest it hit falls asleep (sleepFx); the ones round it get a little sleepy swirl.
function bubPop(ev) {
  slothTextures();
  const eo = enemyObjs.get(ev.to), x = eo ? eo.position.x : ev.x, z = eo ? eo.position.z : ev.z, y = (eo ? eo.position.y : 0) + 0.45 * (ev.boss ? 1.6 : 1);
  flashLight(x, y, z, 0xffffff, 12, 0.2);
  const ring = new THREE.Mesh(torGeo, glowMat(0xffffff, 0.9)); ring.position.set(x, y, z); ring.quaternion.copy(camera.quaternion);
  gfx(ring, 0.25, f => { ring.scale.setScalar(0.25 + ease.out(f) * 0.5); ring.material.opacity = 0.9 * (1 - f); });
  const film = sprite(bubTex, 0xffffff, 0.9, false); film.position.set(x, y, z);
  gfx(film, 0.18, f => { film.scale.setScalar(0.66 * (1 + 0.6 * f)); film.material.opacity = 0.9 * (1 - f); });
  sparks(x, y, z, 0xdff4ff, 14, 2.6, 0.5, 0.035);
  sparks(x, y, z, SLP.lav, 8, 2, 0.5, 0.03);
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(sphGeo, tintMat(0xffffff, 0.5)), a = rr(0, 6.28), r = rr(0.1, 0.3), s = rr(0.06, 0.12);   // a puff of foam
    gfx(m, rr(0.4, 0.6), f => { m.position.set(x + Math.cos(a) * r * (0.3 + f), y + rr(-0.02, 0.02) + f * 0.15, z + Math.sin(a) * r * (0.3 + f)); m.scale.setScalar(s * (1 + f)); m.material.opacity = 0.5 * (1 - f); }); }
  shockRing(x, z, ev.r, SLP.blue, 0.45, 0, 0.1, 0.5);
  for (const id of ev.ids || []) { const o = enemyObjs.get(id); if (o) { ringFx(o.position.x, o.position.z, 0.3, SLP.lav, 0.4); floatZ(o.position.x, o.position.y + 0.6, o.position.z, 0.11, SLP.lav, 0.9); } }
  if (eo) sleepFx(ev);
}
// a pest falling asleep: a moon rises over it and a dream cloud puffs up above its head for the whole sleep
function sleepFx(ev) {
  const big = ev.boss ? 1.6 : 1, cloud = sprite(cloudTex, 0xffffff, 0.95, false), moon = sprite(moonTex, 0xffffff, 0.9);
  cloud.material.depthTest = false; cloud.renderOrder = 7; moon.material.depthTest = false; moon.renderOrder = 8;
  const g = new THREE.Group(); g.add(cloud, moon);
  let last = 0, zt = 0;
  gfx(g, ev.dur, function (f) {
    const d = (f - last) * this.dur; last = f;
    const o = enemyObjs.get(ev.to); if (!o) { g.visible = false; return; }
    const sc = o.scale.x * big, pop = f < 0.12 ? ease.out(f / 0.12) * (1 + 0.25 * Math.sin(f / 0.12 * Math.PI)) : f > 0.88 ? (1 - f) / 0.12 : 1;
    g.position.set(o.position.x, o.position.y + 0.95 * sc + Math.sin(f * this.dur * 2.5) * 0.04, o.position.z);
    cloud.scale.setScalar(0.62 * sc * pop * (1 + 0.03 * Math.sin(f * this.dur * 4))); cloud.position.set(0.12, 0, 0);
    moon.scale.setScalar(0.2 * sc * pop); moon.position.set(0.05 + Math.cos(f * this.dur * 1.5) * 0.08, 0.03, 0); moon.material.rotation = Math.sin(f * this.dur * 2) * 0.3;
    zt -= d; if (zt <= 0 && d > 0) { zt = 0.42; floatZ(o.position.x - 0.15 * sc, o.position.y + 0.55 * sc, o.position.z, 0.15 * Math.sqrt(sc), 0xffffff, 1.3); }
  });
  const o = enemyObjs.get(ev.to); if (o) { const s = o.scale.x * big;   // a wave of drowsiness washing down over it
    const ring = new THREE.Mesh(torGeo, glowMat(SLP.lav, 0.8)); ring.rotation.x = Math.PI / 2;
    gfx(ring, 0.5, f => { const p = enemyObjs.get(ev.to)?.position || o.position; ring.position.set(p.x, p.y + 0.9 * s * (1 - f), p.z); ring.scale.setScalar(0.35 * s * (1 + 0.3 * f)); ring.material.opacity = 0.8 * (1 - f); }); }
}
// a pulse of dream damage: the dream cloud's stars rain down into the pest with a twinkle
function dreamFx(ev) {
  const o = enemyObjs.get(ev.to); if (!o) return;
  const s = o.scale.x, p = o.position, top = p.y + 0.9 * s, mid = p.y + 0.35 * s;
  const tw = sprite(softTex, ev.last ? 0xffffff : SLP.pink, 0.9); tw.position.set(p.x + 0.12, top, p.z);
  gfx(tw, 0.3, f => { tw.scale.setScalar((0.25 + 0.5 * Math.sin(f * Math.PI)) * s); tw.material.opacity = 0.9 * (1 - f); });
  for (let i = 0; i < (ev.last ? 8 : 4); i++) {
    const m = new THREE.Mesh(octGeo, glowMat(i % 2 ? SLP.moon : slpCol(), 0.95)), ox = rr(-0.18, 0.18), oz = rr(-0.18, 0.18), sz = rr(0.025, 0.045);
    gfx(m, 0.35, f => { const q = enemyObjs.get(ev.to)?.position || p; m.position.set(q.x + ox * (1 - f), top - (top - mid) * ease.in(f), q.z + oz * (1 - f)); m.scale.setScalar(sz); m.rotation.y = f * 8; m.material.opacity = 0.95 * (1 - f * 0.5); }, i * 0.04);
  }
  const sh = new THREE.Mesh(sphGeo, glowMat(SLP.lav, 0.5)); sh.position.set(p.x, mid, p.z);
  gfx(sh, 0.3, f => { sh.scale.setScalar((0.2 + ease.out(f) * (ev.last ? 0.6 : 0.35)) * s); sh.material.opacity = 0.5 * (1 - f); }, 0.3);
  if (ev.last) sparks(p.x, mid, p.z, SLP.moon, 10, 2, 0.5, 0.035, 0.3);
}
function bubFizz(ev) {
  sparks(ev.x, 0.9, ev.z, 0xdff4ff, 8, 1.6, 0.4, 0.03);
  ringFx(ev.x, ev.z, 0.3, SLP.lav, 0.3);
}
// the aura round a Sloth: a turning lavender mist on the ground, a breathing edge, motes and z's drifting up out of it
function makeSleepAura() {
  slothTextures();
  const g = new THREE.Group();
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.9 })); mist.rotation.x = -Math.PI / 2; mist.position.y = 0.06;
  const mist2 = new THREE.Mesh(mist.geometry, mist.material.clone()); mist2.rotation.x = -Math.PI / 2; mist2.position.y = 0.065; mist2.material.opacity = 0.5;
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 72), glowMat(SLP.lav, 0.3)); edge.material.side = THREE.DoubleSide; edge.rotation.x = -Math.PI / 2; edge.position.y = 0.07;
  g.add(mist, mist2, edge);
  Object.assign(g.userData, { mist, mist2, edge, mote: 0, zz: rr(0.5, 1.5) });
  return g;
}
function syncSloth(alpha, dt, time) {
  const gdt = paused ? 0 : dt * speed, live = new Set();
  for (const b of G.bubbles || []) {
    live.add(b.id);
    let o = bubObjs.get(b.id); if (!o) { o = makeBubble(); bubObjs.set(b.id, o); }
    const u = o.userData; u.age += gdt;
    const x = b.px + (b.x - b.px) * alpha, z = b.pz + (b.z - b.pz) * alpha, tg = enemyObjs.get(b.to);
    const ty = tg ? tg.position.y + 0.4 * tg.scale.x : 0.5, dist = tg ? Math.hypot(tg.position.x - x, tg.position.z - z) : 2;
    const cruise = 0.85 + Math.sin(u.age * 2.2) * 0.1;
    o.position.set(x + Math.sin(u.age * 1.7) * 0.05, ty + (cruise - ty) * Math.min(1, dist / 1.0), z);   // drifts lazily, sinks onto the pest
    const grow = ease.out(Math.min(1, u.age / 0.45)), w = Math.sin(u.age * 6) * 0.07;   // swells as it's blown, then wobbles
    u.body.scale.set(grow * (1 + w), grow * (1 - w), grow * (1 + w));
    u.film.material.rotation += gdt * 0.8; u.moon.material.rotation = Math.sin(u.age * 1.5) * 0.4;
    u.moon.position.y = Math.sin(u.age * 2) * 0.03;
    u.glow.material.opacity = 0.28 + 0.1 * Math.sin(u.age * 4);
    u.trail -= gdt; if (u.trail <= 0 && gdt > 0) { u.trail = 0.09; tinyBubble(o.position.x + rr(-0.1, 0.1), o.position.y - 0.1, o.position.z + rr(-0.1, 0.1), rr(0.02, 0.04), 0.15); }
    u.zz -= gdt; if (u.zz <= 0 && gdt > 0) { u.zz = 0.7; floatZ(o.position.x, o.position.y + 0.25, o.position.z, 0.09, SLP.lav, 0.9); }
  }
  for (const [id, o] of bubObjs) if (!live.has(id)) { o.removeFromParent(); bubObjs.delete(id); }
  // auras on every Sloth (sized to its reach at its level)
  for (const o of towerObjs.values()) {
    const t = o.userData.t; if (t?.spec.role !== 'Sloth') continue;
    let a = o.userData.sleepAura; if (!a) { a = o.userData.sleepAura = makeSleepAura(); o.add(a); }
    const r = S.towerStats(t.spec, t.level).drowse.r, br = 1 + 0.03 * Math.sin(time * 1.6 + t.id);   // slow breathing
    a.scale.setScalar(r * br);
    const v = a.userData; v.mist.rotation.z += gdt * 0.25; v.mist2.rotation.z -= gdt * 0.4;
    v.edge.material.opacity = 0.18 + 0.12 * (0.5 + 0.5 * Math.sin(time * 1.6 + t.id));
    v.mote -= gdt; if (v.mote <= 0 && gdt > 0) {
      v.mote = 0.12; const ang = rr(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.95, px = o.position.x + Math.cos(ang) * d, pz = o.position.z + Math.sin(ang) * d;
      const m = new THREE.Mesh(sphGeo, glowMat(slpCol(), 0.7)), s = rr(0.02, 0.04), dy = rr(0.4, 0.9), sw = rr(-0.15, 0.15);
      gfx(m, rr(1.2, 2), f => { m.position.set(px + sw * Math.sin(f * 4), 0.1 + dy * f, pz); m.scale.setScalar(s); m.material.opacity = 0.7 * Math.sin(f * Math.PI); });
    }
    v.zz -= gdt; if (v.zz <= 0 && gdt > 0) { v.zz = rr(1.2, 2.2); const ang = rr(0, 6.28), d = rr(0.3, 0.8) * r; floatZ(o.position.x + Math.cos(ang) * d, 0.3, o.position.z + Math.sin(ang) * d, 0.1, SLP.lav, 1.6); }
  }
  // sleeping pests nod and sway; drowsy ones in an aura now and then let out a little z
  for (const e of G.enemies) {
    const o = enemyObjs.get(e.id); if (!o) continue;
    if (e.sleepT > 0 && !e.hole) { const u = o.userData; u.nod = 1; o.rotation.z = Math.sin(time * 1.4 + u.phase) * 0.18; o.children[0].rotation.x = 0.25 + Math.sin(time * 1.4 + u.phase + 1) * 0.08; }
    else if (o.userData.nod) { o.userData.nod = 0; o.rotation.z = 0; o.children[0].rotation.x = 0; }
    if (e.drowsy > 0 && !(e.sleepT > 0) && gdt > 0 && Math.random() < gdt * 0.5) floatZ(o.position.x, o.position.y + 0.55 * o.scale.x, o.position.z, 0.08, SLP.blue, 0.9);
  }
}
// ---------- Envy (Deadly Sin) ----------
// The poison cloud: a real 3D bank of lumpy puffs (one instanced mesh, all moved in the shader) that billows out of Envy's
// mouth in a cone, boils while it hangs there, and finally breaks up into holes and sinks away. The nearest surface is drawn
// see-through on its own (depth first, then color), so pests show dimly inside it. Under it the ground is stained green, bubbles
// pop on top and pests inside turn sickly green. Round Envy there's always an envious aura: dark emerald smoke turning on
// the ground, a ring of slit eyes that drift round and blink, and wisps curling up. Pests in it are marked by a green eye.
const ENV = { lime: 0xb6ff2e, green: 0x45d94a, teal: 0x0f6b5a, dark: 0x0a3b3a, tint: 0x3f9e2c };
const GAS_N = 46, gasObjs = new Map();
let gasGeo = null, eyeTex = null, smokeTex = null, stainTex = null, gasBub = 0;
function envyTextures() {
  if (eyeTex) return;
  slothTextures();   // for the soft round glow
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };
  // a slit-pupil snake eye, like the ones on Envy's hood
  let [c, k] = canvas(128), g;
  const lid = grow => { k.beginPath(); k.moveTo(8 - grow, 64); k.quadraticCurveTo(64, 14 - grow * 2, 120 + grow, 64); k.quadraticCurveTo(64, 114 + grow * 2, 8 - grow, 64); k.closePath(); };
  k.shadowColor = '#8dff2a'; k.shadowBlur = 12; lid(0); k.fillStyle = '#0a3b2c'; k.fill(); k.shadowBlur = 0;
  g = k.createRadialGradient(64, 64, 4, 64, 64, 50); g.addColorStop(0, '#f2ff8a'); g.addColorStop(0.45, '#a8f52a'); g.addColorStop(1, '#1f9e3a');
  k.save(); lid(-7); k.clip(); k.fillStyle = g; k.fillRect(0, 0, 128, 128); k.fillStyle = '#04211a'; k.beginPath(); k.ellipse(64, 64, 7, 30, 0, 0, 6.29); k.fill();
  k.fillStyle = 'rgba(255,255,255,.9)'; k.beginPath(); k.arc(50, 50, 5, 0, 6.29); k.fill(); k.restore();
  eyeTex = new THREE.CanvasTexture(c);
  // the aura's smoke: dark emerald curls, thicker toward the edge
  [c, k] = canvas(256); g = k.createRadialGradient(128, 128, 0, 128, 128, 127); g.addColorStop(0, 'rgba(10,70,50,.25)'); g.addColorStop(0.6, 'rgba(12,96,62,.4)'); g.addColorStop(0.88, 'rgba(40,190,80,.5)'); g.addColorStop(1, 'rgba(40,190,80,0)'); k.fillStyle = g; k.fillRect(0, 0, 256, 256);
  k.translate(128, 128); k.lineCap = 'round';
  for (let i = 0; i < 64; i++) {   // curls that spiral inward
    const a0 = Math.random() * 6.28, r0 = 40 + Math.random() * 74, len = 0.5 + Math.random() * 0.9; k.strokeStyle = `rgba(${Math.random() < 0.35 ? '182,255,60' : Math.random() < 0.5 ? '50,205,95' : '6,50,44'},${0.12 + Math.random() * 0.28})`; k.lineWidth = 2 + Math.random() * 8;
    k.beginPath(); for (let j = 0; j <= 10; j++) { const a = a0 + len * j / 10, r = r0 * (1 - 0.28 * j / 10); k[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } k.stroke();
  }
  smokeTex = new THREE.CanvasTexture(c);
  // the stain under a cloud: a soft-edged cone (apex at the bottom middle, spreading 60 degrees upward)
  [c, k] = canvas(128); const im = k.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const dx = (x - 63.5) / 127, dz = (127 - y) / 127, d = Math.hypot(dx, dz), an = Math.abs(Math.atan2(dx, dz)), n = 0.8 + 0.2 * Math.sin(x * 0.21 + Math.sin(y * 0.17) * 2) * Math.cos(y * 0.19);
    const v = Math.max(0, Math.min(1, (0.56 - an) / 0.12)) * Math.max(0, Math.min(1, (0.99 - d) / 0.12)) * n, i = (y * 128 + x) * 4;
    im.data[i] = 70; im.data[i + 1] = 200; im.data[i + 2] = 50; im.data[i + 3] = 150 * v;
  }
  k.putImageData(im, 0, 0); stainTex = new THREE.CanvasTexture(c);
  for (const t of [eyeTex, smokeTex, stainTex]) t.colorSpace = THREE.SRGBColorSpace;
}
const GAS_VERT = `
attribute vec4 aP; attribute vec4 aQ;   // aP: angle, how far out (0-1), height, size; aQ: phase, spin, delay, shade
uniform float uAge, uDur, uReach, uFront, uGrow;
varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vShade; varying float vFade;
void main() {
  float born = aP.y * uReach / uFront + aQ.z, a = uAge - born;
  float k = clamp(a / 0.45, 0.0, 1.0), pop = k <= 0.0 ? 0.0 : 1.0 + 2.2 * pow(k - 1.0, 3.0) + 1.2 * pow(k - 1.0, 2.0);   // swells past its size, then settles
  float end = clamp((uAge - uDur + 0.35 - aQ.z) / 0.7, 0.0, 1.0);
  float ang = aP.x + 0.05 * sin(uAge * 1.7 + aQ.x), out_ = aP.y * uReach * (1.0 - 0.28 * exp(-max(a, 0.0) * 5.0)) + 0.06 * sin(uAge * 1.3 + aQ.x * 2.0);
  vec3 q = position;
  float w = uAge * aQ.y;
  float bump = 0.13 * sin(q.x * 3.4 + w * 2.0 + aQ.x) * sin(q.y * 3.1 - w * 1.6 + aQ.x * 1.7) + 0.09 * sin(q.z * 3.8 + w * 2.3 + aQ.x * 2.3);
  float s = aP.w * pop * (1.0 + 0.07 * sin(uAge * 3.1 + aQ.x)) * (1.0 + 0.25 * end) * uGrow;
  q *= s * (1.0 + bump);
  q.y *= 0.86;
  vec3 c = vec3(sin(ang) * out_, aP.z * (0.45 + 0.55 * k) + 0.05 * sin(uAge * 2.0 + aQ.x) - 0.12 * end, cos(ang) * out_);
  vec4 mv = modelViewMatrix * vec4(c + q, 1.0);
  vN = normalize(normalMatrix * normalize(position - 0.14 * vec3(cos(position.x * 3.4 + w * 2.0 + aQ.x), cos(position.y * 3.1 - w * 1.6 + aQ.x * 1.7), cos(position.z * 3.8 + w * 2.3 + aQ.x * 2.3))));
  vV = normalize(-mv.xyz); vO = position * 2.3 + aQ.x; vShade = aQ.w + (c.y + q.y) * 0.55; vFade = end;
  gl_Position = projectionMatrix * mv;
}`;
const GAS_FRAG = `
uniform float uAlpha, uAge; uniform vec3 uUp, uLite, uMid, uDark;
varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vShade; varying float vFade;
void main() {
  float n = sin(vO.x * 3.1 + uAge) * sin(vO.y * 2.7 - uAge * 0.8) * sin(vO.z * 3.3 + uAge * 0.6);
  if (vFade > 0.0 && 0.5 + 0.5 * n < vFade * 1.05) discard;   // breaks up into holes at the end
  vec3 N = normalize(vN);
  float up = dot(N, uUp) * 0.5 + 0.5, rim = pow(1.0 - clamp(dot(N, normalize(vV)), 0.0, 1.0), 2.2);
  float l = clamp(up * 0.75 + vShade * 0.42 + n * 0.08 - 0.24, 0.0, 1.0);
  vec3 col = mix(uDark, uMid, smoothstep(0.12, 0.55, l)); col = mix(col, uLite, smoothstep(0.55, 0.95, l));
  col += uLite * rim * 0.28;
  gl_FragColor = vec4(col, uAlpha * (0.86 + 0.14 * rim) * (1.0 - 0.7 * vFade));
  #include <colorspace_fragment>
}`;
function gasGeometry() {
  if (gasGeo) return gasGeo;
  const b = new THREE.IcosahedronGeometry(1, 4), g = gasGeo = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', b.getAttribute('position')); if (b.index) g.setIndex(b.index);
  const P = new Float32Array(GAS_N * 4), Q = new Float32Array(GAS_N * 4), half = Math.PI / 6;
  for (let i = 0; i < GAS_N; i++) {   // evenly spread over the cone, thickest in the middle, small lumps riding on top of big ones
    const f = (i + 0.5) / GAS_N, r = 0.08 + 0.85 * Math.sqrt(f), side = ((i * 0.61803) % 1) * 2 - 1, small = i % 4 === 3;
    const thick = (1 - 0.45 * side * side) * (0.5 + 0.5 * Math.min(1, r * 1.8));
    P.set([side * half * 0.86, r, (small ? 0.62 : 0.3) * thick + 0.12 + Math.random() * 0.12, (small ? 0.17 : 0.31) * (0.55 + 0.6 * r) * (0.85 + Math.random() * 0.3)], i * 4);
    Q.set([Math.random() * 6.28, 0.7 + Math.random() * 0.7, Math.random() * 0.12, Math.random() * 0.3], i * 4);
  }
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4)); g.instanceCount = GAS_N;
  return g;
}
function makeGas(c) {
  envyTextures();
  const g = new THREE.Group(), geo = gasGeometry(), C = S.ROLES.Envy.spray;
  const uniforms = { uAge: { value: 0 }, uDur: { value: C.dur }, uReach: { value: c.reach }, uFront: { value: C.speed }, uGrow: { value: Math.pow(c.reach / 3.4, 0.6) }, uAlpha: { value: 0.74 }, uUp: { value: new THREE.Vector3() },
    uLite: { value: new THREE.Color(0xc4ff3a) }, uMid: { value: new THREE.Color(0x2ba84a) }, uDark: { value: new THREE.Color(0x063f45) } };
  const base = { uniforms, vertexShader: GAS_VERT, fragmentShader: GAS_FRAG, side: THREE.FrontSide };
  const pre = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...base, transparent: true, colorWrite: false, depthWrite: true }));
  const puff = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...base, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth }));
  pre.frustumCulled = puff.frustumCulled = false; pre.renderOrder = 4; puff.renderOrder = 4.1;
  const stain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: stainTex, transparent: true, depthWrite: false, opacity: 0 }));
  stain.geometry.translate(0, 0.5, 0); stain.rotation.x = Math.PI / 2; stain.position.y = 0.11;   // lies flat, apex at Envy, spreading along +z
  stain.material.side = THREE.DoubleSide;
  g.add(stain, pre, puff); g.position.set(c.x, 0, c.z); g.rotation.y = Math.atan2(c.ux, c.uz);
  Object.assign(g.userData, { c, uniforms, pre, puff, stain, bub: 0, age: 0 });
  board.add(g); return g;
}
function dropGas(o) { o.userData.pre.material.dispose(); o.userData.puff.material.dispose(); o.userData.stain.material.dispose(); o.userData.stain.geometry.dispose(); o.removeFromParent(); }
// a poison bubble that swells on top of the cloud and pops
function gasBubble(x, y, z, s = rr(0.04, 0.09)) {
  if (gasBub > 50) return; gasBub++;
  const m = sprite(bubTex, ENV.lime, 0.95, false); m.renderOrder = 5;
  gfx(m, rr(0.45, 0.8), f => {
    m.position.set(x, y + 0.28 * f, z); const pop = f > 0.86 ? 1 + (f - 0.86) * 6 : ease.out(f / 0.86);
    m.scale.setScalar(s * 2 * pop); m.material.opacity = f > 0.86 ? 0.95 * (1 - f) / 0.14 : 0.95; if (f >= 1) gasBub--;
  });
}
// Envy spitting: a green flash at its mouth, droplets flung out along the cone and jets of vapor racing ahead of the cloud
function sprayFx(o) {
  envyTextures();
  const x = o.position.x, z = o.position.z, f = o.userData.face ?? 0, mx = x + Math.sin(f) * 0.32, mz = z + Math.cos(f) * 0.32;
  flashLight(mx, 0.8, mz, ENV.lime, 10, 0.25);
  const gl = sprite(softTex, ENV.lime, 0.9); gl.position.set(mx, 0.72, mz); gfx(gl, 0.28, k => { gl.scale.setScalar(0.35 + 0.9 * ease.out(k)); gl.material.opacity = 0.9 * (1 - k); });
  for (let i = 0; i < 9; i++) {   // jets
    const a = f + rr(-0.5, 0.5), L = rr(1.2, 2.6), m = sprite(softTex, i % 3 ? ENV.green : ENV.lime, 0.7), y1 = rr(0.25, 0.9), s = rr(0.18, 0.34);
    gfx(m, rr(0.3, 0.5), k => { const e = ease.out(k); m.position.set(mx + Math.sin(a) * L * e, 0.72 + (y1 - 0.72) * e, mz + Math.cos(a) * L * e); m.scale.setScalar(s * (0.6 + 1.6 * e)); m.material.opacity = 0.7 * (1 - k); }, i * 0.025);
  }
  for (let i = 0; i < 10; i++) {   // droplets, arcing down
    const a = f + rr(-0.55, 0.55), L = rr(0.8, 2.4), m = new THREE.Mesh(sphGeo, tintMat(i % 2 ? ENV.lime : ENV.green, 0.95)), s = rr(0.02, 0.045), h = rr(0.2, 0.55);
    gfx(m, rr(0.35, 0.6), k => { m.position.set(mx + Math.sin(a) * L * k, 0.72 * (1 - k) + 0.05 + h * 4 * k * (1 - k), mz + Math.cos(a) * L * k); m.scale.setScalar(s * (1 - 0.4 * k)); });
  }
}
// a pulse of poison: every pest in the cloud coughs out a green puff and a pop of light
function gasHit(ev) {
  envyTextures();
  let n = 0;
  for (const id of ev.ids) {
    const o = enemyObjs.get(id); if (!o) continue; if (++n > 8) break;
    const p = o.position, s = o.scale.x, m = sprite(softTex, ENV.lime, 0.75); m.renderOrder = 5; const y = p.y + 0.4 * s;
    m.position.set(p.x, y, p.z); gfx(m, 0.28, f => { m.scale.setScalar((0.35 + 0.55 * ease.out(f)) * s); m.material.opacity = 0.75 * (1 - f); });
    for (let i = 0; i < 2; i++) gasBubble(p.x + rr(-0.2, 0.2), y + rr(0, 0.3), p.z + rr(-0.2, 0.2), rr(0.03, 0.06));
  }
}
function makeEnvyAura() {
  envyTextures();
  const g = new THREE.Group(), flat = (map, op, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: op })); m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
  const smoke = flat(smokeTex, 0.85, 0.09), smoke2 = flat(smokeTex, 0.5, 0.096); smoke2.scale.setScalar(0.72);
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 72), glowMat(ENV.green, 0.4)); edge.material.side = THREE.DoubleSide; edge.rotation.x = -Math.PI / 2; edge.position.y = 0.1;
  const ring = new THREE.Group(), eyes = [];
  for (let i = 0; i < 6; i++) {   // eyes lying on the ground round the edge, all looking in at Envy
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, depthWrite: false })), h = new THREE.Group(), a = i / 6 * Math.PI * 2;
    e.rotation.x = -Math.PI / 2; h.position.set(Math.sin(a) * 0.84, 0.105, Math.cos(a) * 0.84); h.rotation.y = a; h.add(e); ring.add(h); eyes.push({ e, h, next: rr(0.5, 4), t: 9 });
  }
  g.add(smoke, smoke2, edge, ring);
  Object.assign(g.userData, { smoke, smoke2, edge, ring, eyes, wisp: 0 });
  return g;
}
// the mark on a pest in the aura: a green eye over it that snaps open, stares and blinks, and a slit reticle at its feet
function makeMark(o, e) {
  envyTextures();
  const g = new THREE.Group(), sz = e.type === 'boss' ? 2 : 1, eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, transparent: true, depthWrite: false, depthTest: false })); eye.renderOrder = 8;
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 24, 1, 0, 2.2), glowMat(ENV.lime, 0.6)), foot2 = foot.clone(); foot.material.side = THREE.DoubleSide; foot2.rotation.z = Math.PI;
  const feet = new THREE.Group(); feet.add(foot, foot2); feet.rotation.x = -Math.PI / 2; feet.position.y = 0.08; feet.scale.setScalar(sz);
  g.add(eye, feet); o.add(g);
  return { g, eye, feet, foot, sz, k: 0, blink: rr(1, 3) };
}
function syncEnvy(alpha, dt, time) {
  const gdt = paused ? 0 : dt * speed, live = new Set(), C = S.ROLES.Envy.spray;
  // clouds: sprayed ones follow the sim's clock; when the sim drops one, it keeps breaking up for a moment on its own
  for (const c of G.clouds || []) {
    live.add(c.id);
    let o = gasObjs.get(c.id); if (!o) { o = makeGas(c); gasObjs.set(c.id, o); }
    o.userData.age = Math.max(o.userData.age, (G.tick - c.born + alpha) / S.TPS);
  }
  for (const [id, o] of gasObjs) {
    const u = o.userData, c = u.c; if (!live.has(id)) u.age += gdt;
    if (u.age > C.dur + 0.5) { dropGas(o); gasObjs.delete(id); continue; }
    u.uniforms.uAge.value = u.age; u.uniforms.uUp.value.set(0.25, 1, 0.15).normalize().transformDirection(camera.matrixWorldInverse);
    const front = S.cloudFront(c, u.age), end = Math.max(0, (u.age - C.dur + 0.3) / 0.8);
    u.stain.scale.setScalar(Math.max(0.01, front)); u.stain.material.opacity = Math.min(1, u.age * 4) * Math.max(0, 1 - end);
    u.bub -= gdt; if (u.bub <= 0 && gdt > 0 && u.age < C.dur) { u.bub = 0.09; const a = o.rotation.y + rr(-0.42, 0.42), d = Math.sqrt(Math.random()) * front * 0.9; gasBubble(c.x + Math.sin(a) * d, rr(0.6, 0.85), c.z + Math.cos(a) * d); }
  }
  // auras on every Envy (sized to its reach at its level)
  for (const o of towerObjs.values()) {
    const t = o.userData.t; if (t?.spec.role !== 'Envy') continue;
    let a = o.userData.envyAura; if (!a) { a = o.userData.envyAura = makeEnvyAura(); o.add(a); }
    const r = S.towerStats(t.spec, t.level).envy.r, v = a.userData; a.scale.set(r, 1, r); a.rotation.y = -o.rotation.y;
    v.smoke.rotation.z -= gdt * 0.35; v.smoke2.rotation.z -= gdt * 0.7; v.smoke2.scale.setScalar(0.72 + 0.05 * Math.sin(time * 1.3 + t.id));
    v.edge.material.opacity = 0.3 + 0.18 * Math.sin(time * 2.1 + t.id);
    v.ring.rotation.y += gdt * 0.18;
    for (const q of v.eyes) {
      q.next -= gdt; if (q.next <= 0) { q.next = rr(1.5, 5); q.t = 0; } q.t += gdt;
      q.e.scale.set(1 / r * 1.5, Math.max(0.06, q.t < 0.24 ? Math.abs(1 - q.t / 0.12) : 1) * 1.5, 1); q.e.scale.y /= r;   // even eyes at any aura size
    }
    v.wisp -= gdt; if (v.wisp <= 0 && gdt > 0) {   // a wisp curling up out of the smoke, spiralling in
      v.wisp = 0.16; const a0 = rr(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.95, m = sprite(softTex, Math.random() < 0.3 ? ENV.lime : ENV.green, 0.4), s = rr(0.12, 0.26), h = rr(0.4, 0.9), X = o.position.x, Z = o.position.z;
      gfx(m, rr(1.1, 1.8), f => { const q = a0 + f * 0.9, w = d * (1 - 0.25 * f); m.position.set(X + Math.cos(q) * w, 0.1 + h * f, Z + Math.sin(q) * w); m.scale.set(s * (1 - 0.4 * f), s * (1 + 1.2 * f), 1); m.material.opacity = 0.4 * Math.sin(f * Math.PI); });
    }
  }
  // marks on the pests inside an aura
  for (const e of G.enemies) {
    const o = enemyObjs.get(e.id); if (!o) continue;
    const u = o.userData, on = e.envy > 0 && !e.hole && e.hp > 0; let m = u.mark;
    if (!m) { if (!on) continue; m = u.mark = makeMark(o, e); }
    if (on && m.k <= 0) sfx('envyMark', o.position.x / G.w * 2 - 1);
    m.k = Math.max(0, Math.min(1, m.k + (on ? 1 : -1) * gdt * 4)); m.g.visible = m.k > 0; if (!m.g.visible) continue;
    m.blink -= gdt; if (m.blink < 0) m.blink = rr(1.5, 3.5);
    const lid = (m.blink < 0.2 ? Math.abs(m.blink / 0.1 - 1) : 1) * ease.out(m.k), w = 0.3 * m.sz * (1 + 0.5 * Math.sin(m.k * Math.PI));
    m.eye.position.y = u.hb.position.y + 0.2 * m.sz + (e.poisonT > 0 ? 0.24 * m.sz : 0) + Math.sin(time * 3 + u.phase) * 0.02; m.eye.scale.set(w, Math.max(0.03, w * lid), 1);
    m.feet.rotation.z = time * 1.8; m.foot.material.opacity = (0.45 + 0.2 * Math.sin(time * 6 + u.phase)) * m.k;
  }
}

// ---------- Greed (Deadly Sin) ----------
// Real 3D gold coins like the one Greed holds: a thick rim and a cut diamond on both faces. Every coin in the sim is drawn
// tumbling end over end with a gold streak behind it; each row kicks Greed back with a flash and a puff of banknotes. Spent
// coins ricochet off and bounce on the ground. Round Greed there's always a golden aura: an engraved gold seal turning on the
// ground with green gems, coins standing on its edge, and twinkles. Pests inside carry a coin over their heads, and when one
// dies there it bursts into a fountain of coins that bounce, then fly to Greed. All coins share one instanced mesh.
const GRD = { gold: 0xffc21f, pale: 0xfff0a8, amber: 0xff9a14, green: 0x1fae5a };
const COIN_MAX = 700;
let coinMesh = null, streakMesh = null, starTex = null, sealTex = null, billTex = null, streakTex = null, loose = [], stars = 0;
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(0, 0, 0, 'YXZ'), _cp = new THREE.Vector3(), _cs = new THREE.Vector3();
function greedTextures() {
  if (starTex) return;
  slothTextures();   // for the soft round glow
  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  // a four-point twinkle
  let [c, k] = canvas(64), g = k.createRadialGradient(32, 32, 0, 32, 32, 20); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = g; k.fillRect(0, 0, 64, 64);
  k.fillStyle = '#fff'; k.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 4 : 31; k[i ? 'lineTo' : 'moveTo'](32 + Math.sin(a) * r, 32 - Math.cos(a) * r); } k.fill();
  starTex = new THREE.CanvasTexture(c);
  // the seal: engraved like a giant coin, with a ring of green gems
  [c, k] = canvas(512); k.translate(256, 256);
  g = k.createRadialGradient(0, 0, 30, 0, 0, 254); g.addColorStop(0, 'rgba(255,206,50,.8)'); g.addColorStop(0.5, 'rgba(255,184,26,.56)'); g.addColorStop(0.86, 'rgba(255,168,16,.72)'); g.addColorStop(1, 'rgba(255,170,20,0)');
  k.fillStyle = g; k.beginPath(); k.arc(0, 0, 254, 0, 6.29); k.fill();
  const ring = (r, w, col) => { k.strokeStyle = col; k.lineWidth = w; k.beginPath(); k.arc(0, 0, r, 0, 6.29); k.stroke(); };
  ring(244, 9, 'rgba(178,104,0,.75)'); ring(242, 4, 'rgba(255,236,140,1)'); ring(192, 3, 'rgba(255,226,110,.9)'); ring(120, 2.5, 'rgba(255,226,110,.7)');
  const dia = (r, a, s, fill, line) => { k.save(); k.rotate(a); k.translate(0, -r); k.beginPath(); k.moveTo(0, -s * 1.35); k.lineTo(s, 0); k.lineTo(0, s * 1.35); k.lineTo(-s, 0); k.closePath(); k.fillStyle = fill; k.fill(); k.strokeStyle = line; k.lineWidth = 3; k.stroke(); k.beginPath(); k.moveTo(0, -s * 1.35); k.lineTo(0, s * 1.35); k.moveTo(-s, 0); k.lineTo(s, 0); k.lineWidth = 1.2; k.stroke(); k.restore(); };
  for (let i = 0; i < 8; i++) dia(218, i * Math.PI / 4, 13, 'rgba(24,170,86,.95)', 'rgba(255,240,170,1)');
  for (let i = 0; i < 48; i++) if (i % 6) { k.save(); k.rotate(i * Math.PI / 24); k.fillStyle = 'rgba(255,232,130,.85)'; k.fillRect(-1.5, -226, 3, 16); k.restore(); }
  for (let i = 0; i < 8; i++) {   // curling filigree between the rings
    k.save(); k.rotate(i * Math.PI / 4 + Math.PI / 8); k.strokeStyle = 'rgba(255,224,110,.8)'; k.lineWidth = 3.5; k.lineCap = 'round';
    for (const m of [1, -1]) { k.beginPath(); k.moveTo(0, -126); k.bezierCurveTo(m * 52, -132, m * 62, -186, m * 26, -182); k.bezierCurveTo(m * 8, -178, m * 14, -158, m * 28, -162); k.stroke(); } k.restore();
  }
  sealTex = new THREE.CanvasTexture(c); sealTex.anisotropy = 8;
  // a banknote
  [c, k] = canvas(64, 32); k.fillStyle = '#2fae62'; k.fillRect(0, 0, 64, 32); k.strokeStyle = '#d6ffd9'; k.lineWidth = 2.5; k.strokeRect(3, 3, 58, 26); k.fillStyle = '#ffd34d'; k.beginPath(); k.moveTo(32, 6); k.lineTo(40, 16); k.lineTo(32, 26); k.lineTo(24, 16); k.fill();
  billTex = new THREE.CanvasTexture(c);
  [c, k] = canvas(16, 64); g = k.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,246,190,.95)'); g.addColorStop(0.3, 'rgba(255,196,40,.6)'); g.addColorStop(1, 'rgba(255,150,10,0)'); k.fillStyle = g; k.beginPath(); k.moveTo(2, 0); k.lineTo(14, 0); k.lineTo(8, 64); k.fill();
  streakTex = new THREE.CanvasTexture(c);
  for (const t of [starTex, sealTex, billTex, streakTex]) t.colorSpace = THREE.SRGBColorSpace;
}
function coinMeshes() {
  if (!coinMesh) {
    greedTextures();
    const paint = (geo, hex) => { const q = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
    const disc = new THREE.CylinderGeometry(0.9, 0.9, 0.2, 24); disc.rotateX(Math.PI / 2);
    const rim = new THREE.TorusGeometry(0.88, 0.15, 8, 24), gem = new THREE.OctahedronGeometry(1, 0); gem.scale(0.5, 0.68, 0.26);
    const geo = mergeGeometries([paint(disc, 0xffad0f), paint(rim, 0xffd23a), paint(gem, 0xfff0a0)]);
    coinMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.25, emissive: 0xd98200, emissiveIntensity: 0.7 }), COIN_MAX);
    const pl = new THREE.PlaneGeometry(1, 1); pl.translate(0, -0.5, 0); pl.rotateX(-Math.PI / 2); pl.rotateY(Math.PI);   // flat, trailing behind (-z)
    streakMesh = new THREE.InstancedMesh(pl, new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 260);
    coinMesh.frustumCulled = streakMesh.frustumCulled = false; streakMesh.renderOrder = 3; coinMesh.raycast = streakMesh.raycast = () => {};
  }
  if (coinMesh.parent !== board) { board.add(coinMesh, streakMesh); loose = []; stars = 0; }
}
let coinN = 0;
function putCoin(x, y, z, s, yaw, pitch, roll = 0) {
  if (coinN >= COIN_MAX) return;
  _cm.compose(_cp.set(x, y, z), _cq.setFromEuler(_ce.set(pitch, yaw, roll)), _cs.setScalar(s)); coinMesh.setMatrixAt(coinN++, _cm);
}
// a coin thrown loose: it falls, bounces and shrinks away, or (home) flies to Greed after a moment
function looseCoin(x, y, z, vx, vy, vz, { s = 0.11, life = 0.75, home = null, wait = 0.6 } = {}) {
  if (loose.length > 320) return;
  loose.push({ x, y, z, vx, vy, vz, s, life, t: 0, home, wait, yaw: rr(0, 6.28), p: rr(0, 6.28), w: rr(9, 18) });
}
function twinkle(x, y, z, s, color = GRD.pale, dur = 0.35, rise = 0) {
  if (stars > 70) return; stars++; greedTextures();   // makes the star the first time (a sprite without it is a white square)
  const m = sprite(starTex, color, 1, false); m.material.toneMapped = false; m.renderOrder = 6; const r0 = rr(-0.4, 0.4);
  gfx(m, dur, f => { m.position.set(x, y + rise * f, z); m.scale.setScalar(Math.max(0.001, s * Math.sin(Math.min(1, f * 1.15 + 0.12) * Math.PI))); m.material.rotation = r0 + f * 0.9; m.material.opacity = 1 - f * f; if (f >= 1) stars--; });
}
// one row leaving Greed's hands
function coinRowFx(o, row) {
  const f = o.userData.t.face ?? 0, sx = Math.sin(f), cz = Math.cos(f), x = o.position.x + sx * 0.42, z = o.position.z + cz * 0.42, y = 0.62;
  const gl = sprite(softTex, GRD.gold, 0.95, false); gl.material.toneMapped = false; gl.position.set(x, y, z); gfx(gl, 0.14, k => { gl.scale.setScalar(0.45 + 0.5 * ease.out(k)); gl.material.opacity = 0.9 * (1 - k); });
  twinkle(x, y + 0.05, z, 0.85, 0xffffff, 0.16);
  for (let i = 0; i < 6; i++) {   // sparks fanned along the cone
    const a = f + rr(-0.42, 0.42), L = rr(0.5, 1.1), m = sprite(softTex, i % 2 ? GRD.pale : GRD.amber, 1, false), s = rr(0.05, 0.1); m.material.toneMapped = false;
    gfx(m, rr(0.16, 0.28), k => { const e = ease.out(k); m.position.set(x + Math.sin(a) * L * e, y - 0.15 * k, z + Math.cos(a) * L * e); m.scale.setScalar(s * (1 - 0.6 * k)); m.material.opacity = 1 - k; });
  }
  if (row !== 1) {   // a banknote flutters off
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: billTex, side: THREE.DoubleSide, transparent: true, toneMapped: false })), a = f + Math.PI + rr(-1.3, 1.3), L = rr(0.25, 0.6), ph = rr(0, 6);
    gfx(m, 1.1, function (k) { const e = ease.out(k); m.position.set(o.position.x + Math.sin(a) * L * e + Math.sin(k * 9 + ph) * 0.06, 0.7 + 0.55 * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2) - 1.15 * k * k, o.position.z + Math.cos(a) * L * e); m.rotation.set(Math.sin(k * 11 + ph) * 0.9, ph + k * 4, Math.cos(k * 8) * 0.7); m.material.opacity = Math.min(1, (1 - k) * 4); if (k >= 1) { m.geometry.dispose(); m.material.dispose(); } });
  }
}
function coinHitFx(ev) {
  const o = enemyObjs.get(ev.to), y = (o ? o.position.y : 0) + 0.35, x = o ? (o.position.x + ev.x) / 2 : ev.x, z = o ? (o.position.z + ev.z) / 2 : ev.z;
  twinkle(x + rr(-0.08, 0.08), y + rr(-0.06, 0.12), z + 0.05, rr(0.38, 0.55), GRD.pale, 0.22);
  const a = Math.atan2(-ev.ux, -ev.uz) + rr(-1.1, 1.1), v = rr(0.8, 1.7);
  looseCoin(x, y, z, Math.sin(a) * v, rr(2, 3.4), Math.cos(a) * v, { s: 0.1, life: 0.7 });
}
function coinDropFx(ev) { const v = rr(0.9, 1.7); looseCoin(ev.x, 0.36, ev.z, ev.ux * v, rr(0.4, 1.3), ev.uz * v, { s: 0.115, life: 0.75 }); }
// a pest dying in the golden aura: a fountain of coins that bounce, then stream to Greed, with the extra cash over it
function goldFx(ev) {
  const g = towerObjs.get(ev.id), boss = ev.type === 'boss', n = boss ? 46 : Math.min(12, 5 + Math.floor(ev.n / 2));
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rr(-0.3, 0.3), v = rr(0.5, boss ? 2.4 : 1.25); looseCoin(ev.x, 0.35, ev.z, Math.sin(a) * v, rr(3, boss ? 6.2 : 4.6), Math.cos(a) * v, { s: rr(0.09, boss ? 0.17 : 0.125), life: 3, home: g || null, wait: rr(0.5, 0.75) + i * (boss ? 0.012 : 0.025) }); }
  const gl = sprite(softTex, GRD.gold, 0.9, false); gl.material.toneMapped = false; gl.position.set(ev.x, 0.45, ev.z); const R0 = boss ? 3 : 1.15; gfx(gl, 0.35, k => { gl.scale.setScalar(R0 * (0.35 + 0.65 * ease.out(k))); gl.material.opacity = 0.85 * (1 - k); });
  ringFx(ev.x, ev.z, boss ? 1.8 : 0.7, GRD.gold, 0.35);
  for (let i = 0; i < (boss ? 14 : 4); i++) twinkle(ev.x + rr(-0.45, 0.45), rr(0.4, 1.1), ev.z + rr(-0.45, 0.45), rr(0.25, 0.5), i % 2 ? 0xffffff : GRD.pale, rr(0.35, 0.6), 0.3);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const k = c.getContext('2d'), txt = `+$${ev.n}`;
  k.font = '900 62px "Lilita One", "Arial Rounded MT Bold", Arial, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineJoin = 'round'; k.lineWidth = 14; k.strokeStyle = '#0b4a2a'; k.strokeText(txt, 128, 50);
  const lg = k.createLinearGradient(0, 18, 0, 80); lg.addColorStop(0, '#fff6b8'); lg.addColorStop(0.5, '#ffcb2e'); lg.addColorStop(1, '#ff9a14'); k.fillStyle = lg; k.fillText(txt, 128, 50);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const m = sprite(tx, 0xffffff, 1, false); m.material.depthTest = false; m.material.toneMapped = false; m.renderOrder = 12; const sz = boss ? 1.9 : 1;
  gfx(m, boss ? 1.6 : 1.05, f => { const p = f < 0.16 ? 1.35 * ease.out(f / 0.16) : 1 + 0.35 * Math.max(0, 1 - (f - 0.16) / 0.14); m.position.set(ev.x, 1.25 + 0.75 * ease.out(f), ev.z); m.scale.set(1.1 * sz * p, 0.41 * sz * p, 1); m.material.opacity = Math.min(1, (1 - f) * 3.5); if (f >= 1) { tx.dispose(); m.material.dispose(); } });
}
function makeGoldAura() {
  greedTextures();
  const g = new THREE.Group(), seal = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: sealTex, transparent: true, depthWrite: false, opacity: 0.8, toneMapped: false }));
  seal.rotation.x = -Math.PI / 2; seal.position.y = 0.095;
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72), new THREE.MeshBasicMaterial({ color: GRD.pale, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); wave.rotation.x = -Math.PI / 2; wave.position.y = 0.1;
  g.add(seal, wave); Object.assign(g.userData, { seal, wave, tw: 0, pay: 0 }); return g;
}
function syncGreed(alpha, dt, time) {
  const greeds = [...towerObjs.values()].filter(o => o.userData.t?.spec.role === 'Greed');
  if (!greeds.length && !G.coins?.length && !loose.length) { if (coinMesh) coinMesh.count = streakMesh.count = 0; return; }
  coinMeshes(); coinN = 0; let sn = 0;
  const gdt = paused ? 0 : dt * speed, reach = [];
  // coins in flight: tumbling end over end, dipping from Greed's hands to pest height, a streak behind each
  for (const c of G.coins || []) {
    if (G.tick < c.at) continue;
    const x = c.px + (c.x - c.px) * alpha, z = c.pz + (c.z - c.pz) * alpha, yaw = Math.atan2(c.ux, c.uz), age = (G.tick - c.at + alpha) / S.TPS, y = 0.36 + 0.28 * Math.exp(-age * 7);
    putCoin(x, y, z, 0.125 * Math.min(1, 0.5 + age * 8), yaw, age * 24 + c.id);
    if (sn < 260) { _cm.compose(_cp.set(x, y, z), _cq.setFromEuler(_ce.set(0, yaw, 0)), _cs.set(0.17, 1, Math.min(0.75, age * 6))); streakMesh.setMatrixAt(sn++, _cm); }
  }
  // loose coins
  for (const c of loose) {
    c.t += gdt; const w = c.w * gdt;
    if (c.home && c.t > c.wait && c.home.parent) {   // pulled in to Greed, faster and faster
      c.pull = (c.pull || 0) + gdt * 1.9; if (c.sx === undefined) { c.sx = c.x; c.sy = c.y; c.sz = c.z; }
      const k = Math.min(1, c.pull * c.pull * 2.2), h = c.home.position; c.p += w * 1.5;
      c.x = c.sx + (h.x - c.sx) * k; c.z = c.sz + (h.z - c.sz) * k; c.y = c.sy + (0.62 - c.sy) * k + Math.sin(k * Math.PI) * 0.75;
      putCoin(c.x, c.y, c.z, c.s * (1 - 0.45 * k), c.yaw, c.p);
      if (k >= 1) { c.dead = 1; const u = c.home.userData; u.gulp = 1; if (Math.random() < 0.5) twinkle(h.x + rr(-0.2, 0.2), rr(0.6, 0.95), h.z + 0.25, rr(0.22, 0.4), GRD.pale, 0.25); if (gdt) sfx('coinIn', h.x / G.w * 2 - 1); }
      continue;
    }
    c.vy -= 13 * gdt; c.x += c.vx * gdt; c.y += c.vy * gdt; c.z += c.vz * gdt; c.p += w; c.yaw += w * 0.2;
    if (c.y < 0.13) { c.y = 0.13; if (c.vy < -1) { c.vy *= -0.42; c.vx *= 0.6; c.vz *= 0.6; c.w *= 0.6; } else { c.vy = 0; c.vx *= 0.9; c.vz *= 0.9; c.w *= 0.85; c.p += (Math.PI / 2 - (c.p % Math.PI)) * 0.25; } }
    const end = c.home && c.home.parent ? 1 : Math.min(1, (c.life - c.t) / 0.2); if (end <= 0) { c.dead = 1; continue; }
    putCoin(c.x, c.y, c.z, c.s * end, c.yaw, c.p);
  }
  loose = loose.filter(c => !c.dead);
  for (const o of greeds) {
    const u = o.userData, t = u.t, r = S.towerStats(t.spec, t.level).gold.r, X = o.position.x, Z = o.position.z; reach.push([t.x, t.z, r]);
    // each row kicks: flash, sound and recoil, timed to the sim's rows
    if (u.rows?.length) { for (const q of u.rows) { q.t -= gdt; if (q.t <= 0 && gdt > 0) { q.done = 1; u.kick = 1; coinRowFx(o, q.n); sfx('coinRow' + q.n, X / G.w * 2 - 1); } } u.rows = u.rows.filter(q => !q.done); u.idle = 0; }
    u.kick = Math.max(0, (u.kick || 0) - gdt * 8); u.gulp = Math.max(0, (u.gulp || 0) - gdt * 6); u.idle = (u.idle || 0) + gdt;
    const b = u.body, f = b.rotation.y, kk = u.kick; b.rotation.order = 'YXZ'; b.rotation.x = -0.2 * kk; b.position.x = -Math.sin(f) * 0.1 * kk; b.position.z = -Math.cos(f) * 0.1 * kk;
    if (u.idle > 2.2) {   // nothing to shoot: Greed flips a coin, over and over
      const q = ((time * speed + t.id) % 2.6) / 0.95; if (q < 1 && !paused) putCoin(X + Math.sin(f) * 0.34, 0.85 + 4 * q * (1 - q) * 0.7, Z + Math.cos(f) * 0.34, 0.11, f, q * 25);
    }
    // the aura (sized to its reach at its level)
    let a = u.goldAura; if (!a) { a = u.goldAura = makeGoldAura(); o.add(a); }
    const v = a.userData; v.pay = Math.max(0, v.pay - gdt * 2.5); a.scale.set(r, 1, r); v.seal.rotation.z += gdt * (0.14 + v.pay * 1.6);
    v.seal.material.opacity = 0.5 + 0.08 * Math.sin(time * 1.8 + t.id) + 0.4 * v.pay;
    const w = (time * 0.38 + t.id * 0.3) % 1; v.wave.scale.setScalar(0.12 + 0.86 * w); v.wave.material.opacity = 0.34 * (1 - w) * Math.min(1, w * 6);
    for (let i = 0; i < 6; i++) { const q = i / 6 * 6.283 - time * 0.22; putCoin(X + Math.sin(q) * r * 0.955, 0.27 + 0.05 * Math.sin(time * 2.2 + i * 1.9), Z + Math.cos(q) * r * 0.955, 0.115, time * 2.4 + i, 0); }
    v.tw -= gdt; if (v.tw <= 0 && gdt > 0) { v.tw = 0.17; const q = rr(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.95; twinkle(X + Math.sin(q) * d, 0.16, Z + Math.cos(q) * d, rr(0.14, 0.3), Math.random() < 0.25 ? 0x7dffb0 : GRD.pale, rr(0.6, 1.1), rr(0.2, 0.6)); }
  }
  // the price on their heads: a coin spinning over every pest inside an aura
  for (const e of G.enemies) {
    const o = enemyObjs.get(e.id); if (!o) continue;
    const u = o.userData; let on = false; if (e.hp > 0 && !e.hole) { const [ex, ez] = S.epos(G, e); on = reach.some(([x, z, r]) => Math.hypot(ex - x, ez - z) <= r); }
    if (!on && !u.gk) continue;
    if (on && !u.gk) { sfx('goldMark', o.position.x / G.w * 2 - 1); twinkle(o.position.x, u.hb.position.y + o.position.y + 0.25, o.position.z, 0.45, GRD.pale, 0.3); }
    u.gk = Math.max(0, Math.min(1, (u.gk || 0) + (on ? 1 : -1) * gdt * 5)); const sz = e.type === 'boss' ? 1.8 : 1, p = ease.out(u.gk);
    putCoin(o.position.x, o.position.y + u.hb.position.y + 0.2 * sz + (e.poisonT > 0 ? 0.24 * sz : 0) + (u.mark?.k > 0 ? 0.3 * sz : 0) + 0.02 * Math.sin(time * 3 + u.phase) + 0.18 * (1 - p), o.position.z, 0.115 * sz * p, time * 4 + u.phase, 0);
  }
  coinMesh.count = coinN; streakMesh.count = sn; coinMesh.instanceMatrix.needsUpdate = true; streakMesh.instanceMatrix.needsUpdate = true;
}

// ---------- Space Titans ----------
// The cosmic ball: a swirling nebula sphere with a white-hot heart, two tilted rings and little moons circling it, a soft
// violet halo and a trail of star dust. The pest that swallows it glows violet inside, ringed and shedding stars, while it's
// eaten. The black hole: a pitch-black sphere with a burning golden photon ring, a tilted accretion disk spinning round it
// (hot white inside, fading through orange and pink to violet), a void that darkens what's behind it, a spiral turning on the
// ground out to its reach and star dust spiralling in. Pests caught in it are pulled up and whirl round it, shrinking; when it
// bursts (white flash, a violet shell, cosmic rays, a nebula cloud and rings racing out) they tumble back down to the path.
const COS = { violet: 0x9b7bff, deep: 0x4b2bd6, pink: 0xff7ad9, cyan: 0x7fe8ff, gold: 0xffd27a, tint: 0x8a5cff };
const COS_STAR = [0xffffff, 0xc9b8ff, 0x9b7bff, 0x7fe8ff, 0xff9ce6];
const HOLE_Y = 1.15;
const orbObjs = new Map(), holeObjs = new Map();
let nebTex = null, nebSoft = null, glowTex = null, darkTex = null, diskTex = null, spiralTex = null;
const cosStar = () => COS_STAR[(Math.random() * COS_STAR.length) | 0];
const addSprite = (map, color, opacity, additive = true) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
function cosTextures() {
  if (nebTex) return;
  const canvas = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const radial = (k, n, stops) => { const g = k.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([o, c]) => g.addColorStop(o, c)); k.fillStyle = g; k.fillRect(0, 0, n, n); };
  // nebula: deep violet with pink, cyan, gold and lilac clouds and a scatter of stars
  const nc = canvas(128); let k = nc.getContext('2d');
  const lg = k.createLinearGradient(0, 0, 128, 128); lg.addColorStop(0, '#2a1470'); lg.addColorStop(0.5, '#5a2fd0'); lg.addColorStop(1, '#1d0f55'); k.fillStyle = lg; k.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 44; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, r = 8 + Math.random() * 26, c = ['255,122,217', '127,232,255', '190,160,255', '255,210,122'][i % 4];
    const g = k.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},${0.25 + Math.random() * 0.35})`); g.addColorStop(1, `rgba(${c},0)`); k.fillStyle = g; k.fillRect(0, 0, 128, 128);
  }
  for (let i = 0; i < 80; i++) { k.fillStyle = `rgba(255,255,255,${0.4 + Math.random() * 0.6})`; const z = Math.random() < 0.15 ? 2 : 1; k.fillRect(Math.random() * 128, Math.random() * 128, z, z); }
  nebTex = new THREE.CanvasTexture(nc);
  // the same nebula in a soft round cloud (for sprites)
  const sc = canvas(128); k = sc.getContext('2d'); k.drawImage(nc, 0, 0);
  k.globalCompositeOperation = 'destination-in'; radial(k, 128, [[0, 'rgba(0,0,0,1)'], [0.45, 'rgba(0,0,0,.7)'], [1, 'rgba(0,0,0,0)']]);
  nebSoft = new THREE.CanvasTexture(sc);
  let c = canvas(64); radial(c.getContext('2d'), 64, [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]); glowTex = new THREE.CanvasTexture(c);
  c = canvas(64); radial(c.getContext('2d'), 64, [[0, 'rgba(0,0,0,1)'], [0.4, 'rgba(6,0,22,.85)'], [1, 'rgba(12,0,36,0)']]); darkTex = new THREE.CanvasTexture(c);
  // accretion disk: hundreds of glowing arcs, white-hot at the inner edge, then gold, pink and violet outward
  c = canvas(256); k = c.getContext('2d'); k.translate(128, 128);
  const base = k.createRadialGradient(0, 0, 44, 0, 0, 128);   // a solid glowing band under the swirls
  [[0, 'rgba(255,236,190,.95)'], [0.1, 'rgba(255,170,60,.9)'], [0.32, 'rgba(255,80,140,.75)'], [0.6, 'rgba(150,70,255,.5)'], [1, 'rgba(80,40,200,0)']].forEach(([o, col]) => base.addColorStop(o, col));
  k.fillStyle = base; k.beginPath(); k.arc(0, 0, 128, 0, 6.29); k.fill();
  for (let i = 0; i < 460; i++) {
    const f = Math.pow(Math.random(), 1.3), r = (0.36 + f * 0.62) * 128, a0 = Math.random() * 6.28, len = 0.4 + Math.random() * 1.8;
    const col = f < 0.06 ? '255,244,214' : f < 0.22 ? '255,176,64' : f < 0.45 ? '255,96,150' : f < 0.72 ? '176,92,255' : '96,64,230';
    k.strokeStyle = `rgba(${col},${(0.3 + Math.random() * 0.45) * (1 - f * 0.6)})`; k.lineWidth = 1.5 + Math.random() * 3.5 * (1 - f * 0.5);
    k.beginPath(); k.arc(0, 0, r, a0, a0 + len); k.stroke();
  }
  diskTex = new THREE.CanvasTexture(c);
  // the ground under the hole: a dark violet pool with four lighter spiral arms
  c = canvas(256); k = c.getContext('2d'); radial(k, 256, [[0, 'rgba(14,0,32,.92)'], [0.5, 'rgba(60,22,140,.4)'], [1, 'rgba(60,22,140,0)']]); k.translate(128, 128);
  for (let arm = 0; arm < 4; arm++) for (let i = 0; i < 140; i++) {
    const f = i / 140, r = 128 * (0.06 + f * 0.9), a = arm * Math.PI / 2 + f * 5.5;
    k.fillStyle = `rgba(185,150,255,${0.55 * Math.sin(f * Math.PI)})`; k.beginPath(); k.arc(Math.cos(a) * r, Math.sin(a) * r, 1.5 + f * 6, 0, 6.28); k.fill();
  }
  spiralTex = new THREE.CanvasTexture(c);
  for (const t of [nebTex, nebSoft, glowTex, darkTex, diskTex, spiralTex]) t.colorSpace = THREE.SRGBColorSpace;   // true colours, not washed out
}
// a speck of star dust that drifts and fades
function starMote(p, spread = 0.15, col = cosStar()) {
  const m = new THREE.Mesh(sphGeo, glowMat(col, 0.9)), s = rr(0.025, 0.06);
  const x = p.x + rr(-spread, spread), y = p.y + rr(-spread, spread), z = p.z + rr(-spread, spread), dy = rr(-0.1, 0.25);
  gfx(m, rr(0.4, 0.75), f => { m.position.set(x, y + dy * f, z); m.scale.setScalar(s * (1 - f)); m.material.opacity = 0.9 * (1 - f); });
}
function makeOrb() {
  cosTextures();
  const g = new THREE.Group(), body = new THREE.Group();
  const halo = addSprite(glowTex, COS.violet, 0.55); halo.scale.setScalar(1.8);
  const neb = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ map: nebTex, toneMapped: false })); neb.scale.setScalar(0.36);
  const shell = new THREE.Mesh(sphGeo, glowMat(COS.violet, 0.3)); shell.scale.setScalar(0.44);
  const core = addSprite(glowTex, 0xffffff, 0.9); core.scale.setScalar(0.45); core.material.depthTest = false; core.renderOrder = 6;
  const r1 = new THREE.Mesh(torGeo, glowMat(0xb9a6ff, 0.8)); r1.scale.setScalar(0.6);
  const r2 = new THREE.Mesh(torGeo, glowMat(COS.cyan, 0.55)); r2.scale.setScalar(0.72);
  const t1 = new THREE.Group(), t2 = new THREE.Group(); t1.rotation.x = 1.15; t2.rotation.set(0.35, 0, 0.95); t1.add(r1); t2.add(r2);
  const moons = [0, 1, 2].map(i => { const m = new THREE.Mesh(sphGeo, glowMat(i ? COS.cyan : 0xffffff, 0.95)); m.scale.setScalar(0.045); return m; });
  body.add(neb, shell, t1, t2, ...moons); g.add(halo, body, core);
  Object.assign(g.userData, { body, neb, shell, core, halo, r1, r2, moons, age: 0, trail: 0 });
  board.add(g); return g;
}
// the Titan winding up: specks of light rush into it and a violet ring pulses out round its feet
function orbLaunch(o) {
  const x = o.position.x, z = o.position.z;
  flashLight(x, 1.0, z, COS.violet, 25, 0.35);
  shockRing(x, z, 0.9, COS.violet, 0.4, 0, 0.1, 0.6);
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(sphGeo, glowMat(COS_STAR[i % 5], 0.9)), a = rr(0, 6.28), r0 = rr(0.6, 1.0), y0 = rr(0.4, 1.6), s = rr(0.03, 0.055);
    gfx(m, 0.3, f => { const k = ease.in(f); m.position.set(x + Math.cos(a) * r0 * (1 - k), y0 + (1 - y0) * k, z + Math.sin(a) * r0 * (1 - k)); m.scale.setScalar(s); m.material.opacity = 0.9 * (1 - f * 0.5); });
  }
}
// the ball hits: a white flash collapses into the pest, a ring and stars are pulled in, then the ball glows inside it
function absorbFx(ev) {
  const eo = enemyObjs.get(ev.to); if (!eo) return;
  cosTextures();
  const big = ev.boss ? 1.8 : 1, p0 = eo.position.clone(), cy = 0.33 * big;
  const fl = new THREE.Mesh(sphGeo, glowMat(0xffffff, 0.9)); fl.position.set(p0.x, p0.y + cy, p0.z);
  gfx(fl, 0.3, f => { fl.scale.setScalar((0.5 - 0.4 * ease.out(f)) * big); fl.material.opacity = 0.9 * (1 - f); });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), glowMat(COS.violet, 0.8)); ring.material.side = THREE.DoubleSide; ring.rotation.x = -Math.PI / 2; ring.position.set(p0.x, 0.12, p0.z);
  gfx(ring, 0.35, f => { ring.scale.setScalar(Math.max(0.01, (1.2 - ease.in(f) * 1.1) * big)); ring.material.opacity = 0.8 * Math.min(1, f * 3) * (1 - f * 0.5); });
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(sphGeo, glowMat(cosStar(), 0.9)), a = rr(0, 6.28), r0 = rr(0.5, 0.9) * big, dy = rr(-0.2, 0.5), s = rr(0.03, 0.05);
    gfx(m, 0.28, f => { const k = ease.in(f); m.position.set(p0.x + Math.cos(a) * r0 * (1 - k), p0.y + cy + dy * (1 - k), p0.z + Math.sin(a) * r0 * (1 - k)); m.scale.setScalar(s); m.material.opacity = 0.9; });
  }
  const g = new THREE.Group();
  const neb = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ map: nebTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  const halo = addSprite(glowTex, COS.violet, 0.75);
  const r1 = new THREE.Mesh(torGeo, glowMat(0xd9ccff, 0.7)), r2 = new THREE.Mesh(torGeo, glowMat(COS.cyan, 0.5));
  g.add(neb, halo, r1, r2);
  let last = 0, mote = 0;
  gfx(g, ev.dur, function (f) {
    const d = (f - last) * this.dur; last = f;
    const o = enemyObjs.get(ev.to), on = o ? 1 : 0;
    if (o) g.position.set(o.position.x, o.position.y + cy * o.scale.x, o.position.z);
    const fade = (f < 0.1 ? f / 0.1 : f > 0.85 ? (1 - f) / 0.15 : 1) * on, br = 1 + 0.1 * Math.sin(f * this.dur * 10), sc = o ? o.scale.x : 1;
    neb.scale.setScalar(0.42 * big * br * sc); neb.rotation.y += d * 3; neb.rotation.x += d; neb.material.opacity = 0.45 * fade;
    halo.scale.setScalar(1.3 * big * br * sc); halo.material.opacity = 0.75 * fade;
    r1.scale.setScalar(0.5 * big * sc); r1.rotation.set(1.2, 0, f * this.dur * 5);
    r2.scale.setScalar(0.62 * big * sc); r2.rotation.set(0.5, f * this.dur * 3, -f * this.dur * 4);
    r1.material.opacity = 0.7 * fade; r2.material.opacity = 0.5 * fade;
    mote -= d; if (on && mote <= 0 && d > 0) { mote = 0.05; starMote(g.position, 0.3 * big); }
  });
}
// each pulse of damage from the swallowed ball: a pink-violet throb and a few stars (the last one brighter)
function drainFx(ev) {
  const o = enemyObjs.get(ev.to); if (!o) return;
  const p = o.position, y = p.y + 0.33 * o.scale.x;
  const sh = new THREE.Mesh(sphGeo, glowMat(ev.last ? 0xffffff : COS.pink, 0.6)); sh.position.set(p.x, y, p.z);
  gfx(sh, 0.3, f => { sh.scale.setScalar(0.2 + ease.out(f) * (ev.last ? 0.7 : 0.42)); sh.material.opacity = 0.6 * (1 - f); });
  sparks(p.x, y, p.z, cosStar(), ev.last ? 12 : 5, 2, 0.4, 0.035);
}
// a ball with nothing left to chase breaks up into star dust
function orbFizz(ev) {
  sparks(ev.x, 1.05, ev.z, COS.violet, 10, 1.6, 0.6, 0.04);
  sparks(ev.x, 1.05, ev.z, 0xffffff, 5, 1.2, 0.5, 0.03);
  flashLight(ev.x, 1.05, ev.z, COS.violet, 15, 0.3);
}
// space tearing open where the black hole forms
function holeOpen(ev) {
  flashLight(ev.x, HOLE_Y, ev.z, COS.violet, 20, 0.45);
  shockRing(ev.x, ev.z, ev.r * 1.3, COS.violet, 0.5);
  shake = Math.max(shake, 0.06);
  const tear = new THREE.Mesh(sphGeo, glowMat(0xffffff, 0.95)); tear.position.set(ev.x, HOLE_Y, ev.z);
  gfx(tear, 0.35, f => { const w = 0.04 + 0.45 * Math.sin(f * Math.PI); tear.scale.set(w, 0.9 * (1 - f) + 0.05, w); tear.material.opacity = 0.95 * (1 - f); });
}
function makeHole(h) {
  cosTextures();
  const g = new THREE.Group(), top = new THREE.Group(); g.position.set(h.x, 0, h.z); top.position.y = HOLE_Y; g.add(top);
  const outer = addSprite(glowTex, 0x1a0838, 0.6, false); outer.scale.setScalar(2.6); outer.renderOrder = 1;   // a dark violet haze round it
  const rim = addSprite(glowTex, COS.violet, 0.4); rim.scale.setScalar(1.15); rim.renderOrder = 2;
  const dark = addSprite(darkTex, 0xffffff, 0.92, false); dark.scale.setScalar(1.5); dark.renderOrder = 2;   // the void dims what's behind it
  const horizon = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x000000 })); horizon.scale.setScalar(0.34);
  const diskMat = new THREE.MeshBasicMaterial({ map: diskTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const disk = new THREE.Mesh(new THREE.RingGeometry(0.35, 1, 72, 1), diskMat), disk2 = new THREE.Mesh(disk.geometry, diskMat.clone());
  diskMat.opacity = 1; disk.scale.setScalar(1.05); disk2.scale.setScalar(1.5); disk2.material.opacity = 0.22; disk2.material.color.set(0xb9a6ff); disk.renderOrder = disk2.renderOrder = 3;
  const tilt = new THREE.Group(); tilt.rotation.set(-Math.PI / 2 - 0.22, 0, 0.3); tilt.add(disk, disk2);
  const photon = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), glowMat(COS.gold, 0.9)); photon.scale.setScalar(0.38); photon.renderOrder = 4;
  const photon2 = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 64), glowMat(COS.violet, 0.5)); photon2.scale.setScalar(0.47); photon2.renderOrder = 4;
  top.add(outer, rim, dark, horizon, tilt, photon, photon2);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: spiralTex, transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.065; ground.scale.setScalar(h.r);
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 64), glowMat(COS.violet, 0.3)); edge.material.side = THREE.DoubleSide; edge.rotation.x = -Math.PI / 2; edge.position.y = 0.07; edge.scale.setScalar(h.r);
  const pull = new THREE.Mesh(coneGeo, glowMat(COS.violet, 0.1)); pull.position.y = HOLE_Y / 2; pull.scale.set(h.r * 0.8, HOLE_Y, h.r * 0.8);   // a faint funnel of pull
  g.add(ground, edge, pull);
  Object.assign(g.userData, { top, disk, disk2, photon, photon2, outer, ground, edge, pull, r: h.r, age: 0, mote: 0 });
  board.add(g); return g;
}
// star dust spiralling in from round the hole's reach
function inflow(x, z, r) {
  const m = new THREE.Mesh(sphGeo, glowMat(cosStar(), 0.85)), a0 = rr(0, 6.28), r0 = r + rr(0, 0.5), y0 = rr(0.1, 1.9), s = rr(0.025, 0.05), spin = rr(3, 5);
  gfx(m, rr(0.5, 0.8), f => {
    const k = ease.in(f), a = a0 + spin * f, rad = r0 * (1 - k);
    m.position.set(x + Math.cos(a) * rad, y0 + (HOLE_Y - y0) * k, z + Math.sin(a) * rad);
    m.scale.setScalar(s * (1 - 0.5 * k)); m.material.opacity = 0.85 * Math.min(1, f * 4);
  });
}
// a pest getting caught: a streak of stars from it up into the hole, and a little ring where it stood
function suckFx(ev) {
  const o = enemyObjs.get(ev.to), h = holeObjs.get(ev.h); if (!o || !h) return;
  const a = o.position.clone(), b = V(h.position.x, HOLE_Y, h.position.z);
  ringFx(a.x, a.z, 0.4, COS.violet, 0.3);
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(sphGeo, glowMat(COS_STAR[i % 5], 0.9)), off = V(rr(-0.15, 0.15), rr(0, 0.4), rr(-0.15, 0.15)), s = rr(0.03, 0.05);
    gfx(m, 0.4, f => { const k = ease.in(f); m.position.copy(a).add(off).lerp(b, k); m.scale.setScalar(s * (1 - k * 0.5)); m.material.opacity = 0.9 * (1 - k * 0.4); }, i * 0.03);
  }
}
// The black hole bursting: a white flash, a violet shell and a nebula cloud blowing out, a tilted ring of light, rings racing
// out along the ground, cosmic rays shooting off and a spray of stars.
function holeBoom(ev) {
  cosTextures();
  const { x, z, r } = ev, y = HOLE_Y;
  shake = Math.max(shake, 0.22);
  flashLight(x, y, z, COS.violet, 20, 0.4);
  const core = new THREE.Mesh(sphGeo, glowMat(0xffffff, 1)); core.position.set(x, y, z);
  gfx(core, 0.3, f => { core.scale.setScalar(0.15 + ease.out(f) * 0.55); core.material.opacity = 1 - f; });
  const shell = new THREE.Mesh(sphGeo, tintMat(COS.violet, 0.35)); shell.position.set(x, y, z);
  gfx(shell, 0.6, f => { shell.scale.setScalar(0.3 + ease.out(f) * r * 1.3); shell.material.opacity = 0.35 * (1 - f) * (1 - f); });
  const neb = addSprite(nebSoft, 0xffffff, 0.9, false); neb.position.set(x, y, z);
  gfx(neb, 1.0, f => { neb.scale.setScalar(0.5 + ease.out(f) * r * 2.8); neb.material.opacity = 0.9 * (1 - f) * Math.min(1, f * 6); neb.material.rotation = f * 1.5; });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64), tintMat(COS.pink, 0.85)); halo.material.side = THREE.DoubleSide; halo.position.set(x, y, z); halo.rotation.set(-Math.PI / 2 - 0.22, 0, 0.3);
  gfx(halo, 0.55, f => { halo.scale.setScalar(0.3 + ease.out(f) * r * 2.2); halo.material.opacity = 0.85 * (1 - f); });
  for (const [col, rr2, dur, th] of [[0x7a4dff, r * 1.9, 0.65, 0.84], [COS.pink, r * 1.35, 0.45, 0.9]]) {   // rings of violet and pink racing out along the ground
    const ring = new THREE.Mesh(new THREE.RingGeometry(th, 1, 64), tintMat(col, 0.85)); ring.material.side = THREE.DoubleSide; ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.1, z);
    gfx(ring, dur, f => { ring.scale.setScalar(Math.max(0.01, rr2 * ease.out(f))); ring.material.opacity = 0.85 * (1 - f); });
  }
  for (let i = 0; i < 12; i++) {
    const dir = V(rr(-1, 1), rr(-0.35, 1), rr(-1, 1)).normalize(), len = rr(0.8, 1.7) * r, ray = new THREE.Mesh(boxGeo, glowMat(COS_STAR[i % 5], 0.9));
    ray.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
    gfx(ray, 0.4, f => { const k = ease.out(f), w = 0.035 * (1 - f) + 0.003; ray.scale.set(w, w, len * k + 0.01); ray.position.set(x + dir.x * len * k * 0.5, y + dir.y * len * k * 0.5, z + dir.z * len * k * 0.5); ray.material.opacity = 0.9 * (1 - f); });
  }
  sparks(x, y, z, 0xffffff, 14, 4.5, 0.7, 0.05);
  sparks(x, y, z, COS.violet, 14, 3.5, 0.8, 0.045);
  sparks(x, y, z, COS.cyan, 8, 3, 0.8, 0.04);
}
// Balls in flight and open black holes, kept in step with the sim every frame.
function syncTitan(alpha, dt, time) {
  const gdt = paused ? 0 : dt * speed, live = new Set();
  for (const b of G.orbs || []) {
    live.add(b.id);
    let o = orbObjs.get(b.id); if (!o) { o = makeOrb(); orbObjs.set(b.id, o); }
    const u = o.userData; u.age += gdt;
    const x = b.px + (b.x - b.px) * alpha, z = b.pz + (b.z - b.pz) * alpha, tg = enemyObjs.get(b.to);
    const ty = tg ? tg.position.y + 0.35 * tg.scale.x : 0.5, dist = tg ? Math.hypot(tg.position.x - x, tg.position.z - z) : 2;
    const cruise = 1.05 + Math.sin(u.age * 3) * 0.06;
    o.position.set(x, ty + (cruise - ty) * Math.min(1, dist / 1.2), z);   // floats high, dips into the pest at the end
    o.scale.setScalar(Math.max(0.01, ease.out(Math.min(1, u.age / 0.3)) * (1 + 0.05 * Math.sin(u.age * 9))));
    u.neb.rotation.y += gdt * 1.6; u.neb.rotation.x += gdt * 0.5;
    u.r1.rotation.z += gdt * 2.4; u.r2.rotation.z -= gdt * 1.7;
    u.moons.forEach((m, i) => { const a = u.age * (2.5 + i) + i * 2.1; m.position.set(Math.cos(a) * 0.54, Math.sin(a * 1.3) * 0.2, Math.sin(a) * 0.54); });
    u.shell.material.opacity = 0.22 + 0.12 * Math.sin(u.age * 7);
    u.halo.material.opacity = 0.5 + 0.12 * Math.sin(u.age * 5);
    u.core.material.opacity = 0.8 + 0.2 * Math.sin(u.age * 11);
    u.trail -= gdt; if (u.trail <= 0 && gdt > 0) { u.trail = 0.035; starMote(o.position, 0.2); }
  }
  for (const [id, o] of orbObjs) if (!live.has(id)) { o.removeFromParent(); orbObjs.delete(id); }
  const liveH = new Set();
  for (const h of G.holes || []) {
    liveH.add(h.id);
    let o = holeObjs.get(h.id); if (!o) { o = makeHole(h); holeObjs.set(h.id, o); }
    const u = o.userData; u.age += gdt;
    const left = (h.until - G.tick) / S.TPS, op = Math.min(1, u.age / 0.45);
    const open = ease.out(op) * (1 + 0.18 * Math.sin(op * Math.PI));        // opens with an overshoot
    const end = left < 0.35 ? Math.max(0.25, left / 0.35) : 1;               // collapses just before it bursts
    const full = h.n / h.cap;                                                 // swells as it fills up
    u.top.scale.setScalar(Math.max(0.01, open * end * (1 + 0.3 * full) * (1 + 0.04 * Math.sin(time * 14))));
    u.disk.rotation.z -= gdt * (3 + 4 * full); u.disk2.rotation.z -= gdt * 1.6;
    u.photon.quaternion.copy(camera.quaternion); u.photon2.quaternion.copy(camera.quaternion);
    u.photon.material.opacity = 0.7 + 0.3 * Math.sin(time * 9);
    u.photon.material.color.set(end < 1 ? 0xffffff : COS.gold);
    u.ground.rotation.z -= gdt * 1.8; u.ground.material.opacity = Math.min(1, u.age * 3) * end;
    u.edge.material.opacity = (0.22 + 0.1 * Math.sin(time * 6)) * end;
    u.pull.material.opacity = (0.07 + 0.04 * Math.sin(time * 5)) * end;
    u.mote -= gdt; if (u.mote <= 0 && gdt > 0) { u.mote = 0.035; inflow(o.position.x, o.position.z, u.r); }
  }
  for (const [id, o] of holeObjs) if (!liveH.has(id)) { o.removeFromParent(); holeObjs.delete(id); }
}
// A pest in a black hole is pulled up off the path and whirls round it, shrinking; when the hole bursts it tumbles back
// down onto the path (the sim has already moved it back a little).
function heldPose(o, e, dt, time) {
  const u = o.userData, gdt = paused ? 0 : dt * speed, h = e.hole && G.holes?.find(x => x.id === e.hole);
  if (h) {
    if (u.sk == null) { u.sk = 0; u.hpos = o.position.clone(); u.fall = null; }
    u.sk += gdt;
    const k = ease.inOut(Math.min(1, u.sk / 0.5)), a = u.phase * 7 + time * 4.5, orbit = 0.45 + 0.15 * Math.sin(u.phase * 3);
    const tx = h.x + Math.cos(a) * orbit, ty = HOLE_Y - 0.25 + Math.sin(time * 3 + u.phase) * 0.12, tz = h.z + Math.sin(a) * orbit;
    const sx = o.position.x, sy = o.position.y, sz = o.position.z;
    o.position.set(sx + (tx - sx) * k, sy + (ty - sy) * k, sz + (tz - sz) * k);
    o.scale.multiplyScalar(1 - 0.5 * k);
    o.rotation.y += time * 6 * k; o.rotation.z = Math.sin(time * 5 + u.phase) * 0.5 * k;
    u.hpos.copy(o.position);
    return;
  }
  if (u.sk != null) { u.sk = null; u.fall = { t: 0, from: u.hpos.clone() }; }
  const F = u.fall; if (!F) return;
  F.t += gdt; const f = Math.min(1, F.t / 0.55);
  if (f >= 1) { u.fall = null; o.rotation.z = 0; return; }
  const k = ease.out(f), bx = o.position.x, by = o.position.y, bz = o.position.z;
  o.position.set(F.from.x + (bx - F.from.x) * k, F.from.y * (1 - f) + by * f + Math.sin(f * Math.PI) * 0.5, F.from.z + (bz - F.from.z) * k);
  o.scale.multiplyScalar(0.5 + 0.5 * f);
  o.rotation.y += (1 - f) * 12; o.rotation.z = (1 - f) * 0.8 * Math.sin(time * 9);
}
function sparks(x, y, z, color, n = 16, spd = 3, dur = 0.6, size = 0.06, delay = 0, up = 1) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sphGeo, glowMat(color)); m.scale.setScalar(size); m.position.set(x, y, z);
    const v = V(rr(-1, 1), rr(0.2, 1) * up, rr(-1, 1)).normalize().multiplyScalar(spd * rr(0.4, 1));
    let last = 0;
    gfx(m, dur * rr(0.7, 1.2), function (f) {
      const d = (f - last) * this.dur; last = f; v.y -= 6 * d; m.position.addScaledVector(v, d);
      m.material.opacity = 1 - f; m.scale.setScalar(size * (1 - f * 0.6));
    }, delay);
  }
}
// Toxic finish: a poisoned pest glows green (see the tint in the frame loop), its health bar turns toxic green,
// a bubbling green haze swirls at its feet, a little skull bobs over it, and toxic bubbles rise off it and pop.
const TOX = { body: 0x29c42a, bar: 0xa6ff3a, haze: 0x3cff6a, deep: 0x1f9e3a, bubble: 0xb8ff5a, skull: '#c9ff5a' };
let skullTex = null, toxHazeTex = null, toxBubbles = 0;
function toxTextures() {
  if (skullTex) return;
  let c = document.createElement('canvas'); c.width = c.height = 64; let k = c.getContext('2d');
  k.font = '46px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle';
  k.shadowColor = '#7dff3a'; k.shadowBlur = 10; k.fillText('☠️', 32, 36);
  skullTex = new THREE.CanvasTexture(c);
  c = document.createElement('canvas'); c.width = c.height = 128; k = c.getContext('2d');
  const g = k.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(160,255,90,.85)'); g.addColorStop(0.45, 'rgba(60,220,80,.45)'); g.addColorStop(1, 'rgba(20,120,40,0)');
  k.fillStyle = g; k.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = 18 + Math.random() * 34; k.fillStyle = `rgba(200,255,120,${0.25 + Math.random() * 0.3})`; k.beginPath(); k.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + Math.random() * 5, 0, 6.28); k.fill(); }
  toxHazeTex = new THREE.CanvasTexture(c);
}
function toxicLook(o, e, on, time) {
  const u = o.userData;
  if (!on && !u.tox) return;
  if (!u.tox) {
    toxTextures();
    const grp = new THREE.Group();
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: toxHazeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 }));
    haze.rotation.x = -Math.PI / 2; haze.position.y = 0.06;
    const haze2 = haze.clone(); haze2.material = haze.material.clone(); haze2.position.y = 0.07;
    const skull = new THREE.Sprite(new THREE.SpriteMaterial({ map: skullTex, transparent: true, depthWrite: false, depthTest: false })); skull.renderOrder = 7;
    grp.add(haze, haze2, skull); o.add(grp);
    u.tox = { grp, haze, haze2, skull, next: 0, size: e.type === 'boss' ? 2.2 : 1 };
  }
  const t = u.tox, sz = t.size;
  t.grp.visible = on;
  u.fg.material.color.set(on ? TOX.bar : (e.type === 'boss' ? 0xc49bff : 0x5fe39a));
  if (!on) return;
  // swirling haze: two layers turning opposite ways, breathing in and out
  const br = 1 + 0.12 * Math.sin(time * 5 + u.phase);
  t.haze.scale.setScalar(0.95 * sz * br); t.haze.rotation.z = time * 1.4;
  t.haze2.scale.setScalar(0.7 * sz / br); t.haze2.rotation.z = -time * 2.1;
  // skull: just over the health bar, bobbing and wobbling, fading as the poison runs out
  const fade = Math.min(1, e.poisonT / 0.6);
  t.skull.position.set(0, u.hb.position.y + 0.22 * sz + Math.sin(time * 4 + u.phase) * 0.04, 0);
  t.skull.scale.setScalar(0.26 * sz * (1 + 0.08 * Math.sin(time * 9 + u.phase))); t.skull.material.rotation = Math.sin(time * 3 + u.phase) * 0.25;
  t.skull.material.opacity = fade; t.haze.material.opacity = 0.75 * fade; t.haze2.material.opacity = 0.6 * fade;
  // bubbles rise off the pest and pop (capped across the board so a big poisoned crowd stays smooth)
  if (!paused && time > t.next && toxBubbles < 60) {
    t.next = time + rr(0.08, 0.16) / Math.max(1, speed);
    const b = new THREE.Mesh(sphGeo, glowMat(Math.random() < 0.7 ? TOX.bubble : TOX.haze, 0.8)), wp = o.position.clone();
    const ox = rr(-0.22, 0.22) * sz, oz = rr(-0.22, 0.22) * sz, s0 = rr(0.035, 0.07) * sz, rise = rr(0.5, 0.9) * sz, y0 = rr(0.15, 0.45) * sz, wob = rr(0, 6.28);
    toxBubbles++;
    gfx(b, rr(0.45, 0.7), f => {
      b.position.set(wp.x + ox + Math.sin(f * 9 + wob) * 0.04, wp.y + y0 + rise * f, wp.z + oz);
      const pop = f > 0.85 ? 1 + (f - 0.85) * 8 : 1; b.scale.setScalar(s0 * (0.6 + f * 0.6) * pop); b.material.opacity = f > 0.85 ? 0.8 * (1 - (f - 0.85) / 0.15) : 0.8;
      if (f >= 1) toxBubbles--;
    });
  }
}
// Meteor finish: a little flaming rock streaks down onto the target and blows up in fire. Pets that hit a lot of pests
// at once (an Artist hits everything in range each beat) can start a dozen of these together, so past a budget the
// extra ones only get the impact, and past a bigger one only a quick flash.
const METEOR_C = { white: 0xfff6d8, yellow: 0xffd23a, orange: 0xff7a1a, red: 0xe0300f, rock: 0x3b1d12, smoke: 0x4a3a34, scorch: 0x1c120c };
let meteorGeo = null, meteorRecent = [];
function meteorFx(x, z) {
  meteorGeo ||= new THREE.DodecahedronGeometry(1, 0);
  const now = performance.now(); meteorRecent = meteorRecent.filter(t => now - t < 400); meteorRecent.push(now);
  const busy = meteorRecent.length, full = busy <= 3, light = busy > 7;
  if (light) {   // a crowd all bursting at once (an Artist's beat): just embers and a thin ring each, so it doesn't white out
    sparks(x, 0.2, z, Math.random() < 0.5 ? METEOR_C.orange : METEOR_C.yellow, 4, 2.2, 0.4, 0.035);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24), glowMat(METEOR_C.orange, 0.45)); ring.material.side = THREE.DoubleSide; ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.1, z);
    gfx(ring, 0.28, f => { ring.scale.setScalar(Math.max(0.01, 0.6 * ease.out(f))); ring.material.opacity = 0.45 * (1 - f); });
    return;
  }
  const fall = full ? 0.16 : 0;
  if (full) {   // the rock: a dark tumbling stone in a hot shell, leaving a fire trail
    const from = V(x + rr(-1.4, -0.8), 3.4, z + rr(-1.0, -0.4)), to = V(x, 0.2, z);
    const rock = new THREE.Group(), stone = new THREE.Mesh(meteorGeo, new THREE.MeshBasicMaterial({ color: METEOR_C.rock }));
    const shell = new THREE.Mesh(sphGeo, glowMat(METEOR_C.orange, 0.75)), hot = new THREE.Mesh(sphGeo, glowMat(METEOR_C.yellow, 0.6));
    stone.scale.setScalar(0.11); shell.scale.setScalar(0.17); hot.scale.setScalar(0.12); rock.add(shell, stone, hot);
    gfx(rock, fall, f => {
      rock.position.copy(from).lerp(to, ease.in(f)); stone.rotation.x += 0.5; stone.rotation.y += 0.3;
      const puff = new THREE.Mesh(sphGeo, glowMat(Math.random() < 0.5 ? METEOR_C.orange : METEOR_C.yellow, 0.7)); puff.position.copy(rock.position); const ps = rr(0.07, 0.13);
      gfx(puff, 0.28, g2 => { puff.scale.setScalar(ps * (1 - g2 * 0.7)); puff.material.opacity = 0.7 * (1 - g2); puff.material.color.lerp(new THREE.Color(METEOR_C.red), 0.08); });
    });
  }
  // the blast: white-hot core, an orange fireball inside a red one, a shockwave and a flash
  if (full) flashLight(x, 0.35, z, METEOR_C.orange, 10, 0.2, fall);
  const core = new THREE.Mesh(sphGeo, glowMat(METEOR_C.white, 0.7)), ball = new THREE.Mesh(sphGeo, tintMat(METEOR_C.orange, 0.75)), outer = new THREE.Mesh(sphGeo, tintMat(METEOR_C.red, 0.4));
  core.position.set(x, 0.22, z); ball.position.set(x, 0.25, z); outer.position.set(x, 0.25, z);
  gfx(core, 0.16, f => { core.scale.setScalar(0.08 + 0.16 * ease.out(f)); core.material.opacity = 0.7 * (1 - f); }, fall);
  gfx(ball, 0.38, f => { const k = ease.out(f); ball.scale.set(0.12 + 0.33 * k, 0.1 + 0.26 * k, 0.12 + 0.33 * k); ball.position.y = 0.2 + 0.25 * f; ball.material.opacity = 0.75 * (1 - f * f); ball.material.color.lerp(new THREE.Color(METEOR_C.red), 0.05); }, fall);
  gfx(outer, 0.45, f => { const k = ease.out(f); outer.scale.set(0.15 + 0.45 * k, 0.12 + 0.3 * k, 0.15 + 0.45 * k); outer.position.y = 0.2 + 0.35 * f; outer.material.opacity = 0.4 * (1 - f); }, fall);
  shockRing(x, z, 0.7, METEOR_C.orange, 0.35, fall, 0.1, 1.2);
  sparks(x, 0.2, z, METEOR_C.yellow, full ? 10 : 5, 3.2, 0.55, 0.045, fall);
  if (!full) return;
  sparks(x, 0.2, z, METEOR_C.orange, 6, 2.2, 0.7, 0.035, fall, 1.6);
  // flame tongues licking up from the crater
  for (let i = 0; i < 4; i++) {
    const fl = new THREE.Mesh(coneGeo, glowMat(i % 2 ? METEOR_C.orange : METEOR_C.yellow, 0.75)), ang = rr(0, Math.PI * 2), d = rr(0.05, 0.3), h = rr(0.35, 0.6), w = rr(0.07, 0.11);
    fl.position.set(x + Math.cos(ang) * d, 0, z + Math.sin(ang) * d);
    gfx(fl, rr(0.35, 0.5), f => { const k = Math.sin(Math.min(1, f * 1.3) * Math.PI); fl.scale.set(w * (0.5 + k * 0.6), h * k + 0.01, w * (0.5 + k * 0.6)); fl.position.y = fl.scale.y / 2; fl.material.opacity = 0.75 * (1 - f); }, fall + rr(0, 0.06));
  }
  // smoke rolling up
  for (let i = 0; i < 3; i++) {
    const sm = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: METEOR_C.smoke, transparent: true, opacity: 0.5, depthWrite: false })), dx = rr(-0.2, 0.2), dz = rr(-0.2, 0.2), s0 = rr(0.1, 0.16);
    gfx(sm, rr(0.7, 0.95), f => { sm.position.set(x + dx * (1 + f), 0.3 + f * 0.9, z + dz * (1 + f)); sm.scale.setScalar(s0 * (1 + f * 1.6)); sm.material.opacity = 0.45 * (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85); }, fall + 0.08);
  }
  // a scorch mark with a glowing rim that cools and fades
  splatGeo ||= new THREE.CircleGeometry(1, 28);
  const sc = new THREE.Mesh(splatGeo, tintMat(METEOR_C.scorch, 0.55)), rim = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 28), glowMat(METEOR_C.orange, 0.7));
  for (const m of [sc, rim]) { m.rotation.x = -Math.PI / 2; m.position.set(x, 0.058 + Math.random() * 0.004, z); }
  rim.material.side = THREE.DoubleSide;
  gfx(sc, 1.3, f => { sc.scale.setScalar(0.42 * Math.min(1, f * 10)); sc.material.opacity = 0.55 * (f < 0.6 ? 1 : (1 - f) / 0.4); }, fall);
  gfx(rim, 0.8, f => { rim.scale.setScalar(0.42 * Math.min(1, f * 8)); rim.material.opacity = 0.7 * (1 - f); rim.material.color.lerp(new THREE.Color(METEOR_C.red), 0.06); }, fall);
}
// a music note that floats up from an Artist and fades
let noteTex = null;
function noteFx(x, z, color) {
  if (!noteTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const k = c.getContext('2d');
    k.fillStyle = '#fff'; k.font = 'bold 52px sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('♪', 32, 34);
    noteTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, color, transparent: true, depthWrite: false }));
  const side = (Math.random() - 0.5) * 0.8; m.position.set(x, 1.2, z);
  gfx(m, 1.3, f => { m.position.set(x + side * f + Math.sin(f * 9) * 0.08, 1.2 + f * 0.9, z); m.scale.setScalar(0.32 + 0.1 * f); m.material.opacity = f < 0.2 ? f * 5 : 1 - (f - 0.2) / 0.8; });
}
function shockRing(x, z, r, color, dur = 0.5, delay = 0, y = 0.12, thick = 1) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.86 - 0.1 * thick, 1, 64), glowMat(color, 0.9));
  m.material.side = THREE.DoubleSide; m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
  gfx(m, dur, f => { m.scale.setScalar(Math.max(0.01, r * ease.out(f))); m.material.opacity = 0.9 * (1 - f); }, delay);
}
// a bright glow ball instead of a real light (adding lights would make every material recompile: a stutter)
function flashLight(x, y, z, color, power = 30, dur = 0.25, delay = 0) {
  const m = new THREE.Mesh(sphGeo, glowMat(color, 0.6)), s = 0.4 + power / 40; m.position.set(x, y, z);
  gfx(m, dur, f => { m.scale.setScalar(s * (0.6 + 0.4 * f)); m.material.opacity = 0.6 * (1 - f); }, delay);
}
function screenFlash(color = '#fff', ms = 350, a = 0.8) {
  const d = document.createElement('div'); d.className = 'sflash'; d.style.background = color; $('game').appendChild(d);
  d.animate([{ opacity: a }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }).onfinish = () => d.remove();
}
function abBanner(A, big = false) {
  const d = document.createElement('div'); d.className = 'abban' + (big ? ' big' : '');
  d.style.setProperty('--ac', '#' + A.color.toString(16).padStart(6, '0'));
  d.innerHTML = `<i>${A.icon}</i><b>${esc(A.name)}</b>`;
  $('game').appendChild(d); setTimeout(() => d.remove(), big ? 2200 : 1500);
}
function jagged(a, b, n = 8, amp = 0.35) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i && i < n) p.add(V(rr(-amp, amp), rr(-amp, amp) * 0.5, rr(-amp, amp))); pts.push(p); }
  return new THREE.CatmullRomCurve3(pts);
}
// Olympian pea: a big glossy green pea (the projectile art is a plain shaded ball, so it's made here, no model needed)
// with a soft green glow and a trail, and a juicy green splat where it hits.
const PEA = { body: 0x7fe01c, glow: 0xb6ff5a, splat: 0x5cc414 };
const peaMat = new THREE.MeshStandardMaterial({ color: PEA.body, emissive: 0x2e7a00, emissiveIntensity: 0.35, roughness: 0.32, metalness: 0 });
function peaFx(from, to, color) {
  const m = new THREE.Group(), pea = new THREE.Mesh(sphGeo, peaMat), halo = new THREE.Mesh(sphGeo, glowMat(PEA.glow, 0.25));
  const R = 0.22; pea.scale.setScalar(R); halo.scale.setScalar(R * 1.35); m.add(pea, halo);
  const trail = color === KIND_COLOR.olympian ? PEA.glow : color, dur = Math.min(0.3, Math.max(0.1, from.distanceTo(to) / 16));
  gfx(m, dur, f => {
    m.position.lerpVectors(from, to, f); m.position.y += Math.sin(f * Math.PI) * 0.12;
    pea.scale.set(R * (1 + 0.1 * Math.sin(f * 20)), R, R);   // a little wobble
    if (Math.random() < 0.6) {
      const t = new THREE.Mesh(sphGeo, glowMat(trail, 0.45)); t.position.copy(m.position);
      gfx(t, 0.2, g2 => { t.scale.setScalar(0.12 * (1 - g2)); t.material.opacity = 0.45 * (1 - g2); });
    }
    if (f >= 1) {   // splat
      sparks(to.x, to.y, to.z, PEA.body, 7, 2.4, 0.3, 0.06);
      const s = new THREE.Mesh(sphGeo, glowMat(PEA.glow, 0.6)); s.position.copy(to);
      gfx(s, 0.18, g2 => { s.scale.setScalar(0.18 + 0.25 * ease.out(g2)); s.material.opacity = 0.6 * (1 - g2); });
    }
  });
}
// Olympian lightning, in two parts. The call (sim 'bolt', bolt.delay s before it lands): a golden spark shoots up out of
// the pet, a dark storm cloud gathers over the spot and a golden target circle with a spinning Greek-key ring closes in on
// the ground. The strike (sim 'strike'): a huge white-gold bolt from the sky that re-strikes and forks, a blinding flash,
// a golden shockwave the size of the strike, little ground arcs racing out, sparks, a scorched mark, and a camera shake.
const ZEUS = { core: 0xffffff, gold: 0xffd75a, glow: 0xfff2a8, sky: 0x8fc4ff, cloud: 0x2a2d3c, scorch: 0x1a1410 };
let keyTex = null;
function greekKeyTex() {   // a golden Greek-key (meander) band around a ring, drawn once
  if (keyTex) return keyTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d'), R = 118, w = 18;
  k.strokeStyle = '#ffd75a'; k.lineWidth = 3; k.lineCap = 'square';
  k.beginPath(); k.arc(128, 128, R, 0, 7); k.stroke(); k.beginPath(); k.arc(128, 128, R - w, 0, 7); k.stroke();
  const n = 24;
  for (let i = 0; i < n; i++) {   // one meander hook per step, in polar coordinates
    const a0 = i / n * Math.PI * 2, da = Math.PI * 2 / n, P = (a, r) => [128 + Math.cos(a) * r, 128 + Math.sin(a) * r];
    const pts = [[a0, R - w + 3], [a0, R - 3], [a0 + da * 0.7, R - 3], [a0 + da * 0.7, R - w + 8], [a0 + da * 0.35, R - w + 8], [a0 + da * 0.35, R - 9]];
    k.beginPath(); pts.forEach(([a, r], j) => { const [x, y] = P(a, r); j ? k.lineTo(x, y) : k.moveTo(x, y); }); k.stroke();
  }
  keyTex = new THREE.CanvasTexture(c); return keyTex;
}
function boltCall(o, ev) {
  const { x, z, r, delay } = ev, d = delay;
  if (o) {   // the pet calls it: a golden spark streaks up into the sky
    const p = new THREE.Mesh(sphGeo, glowMat(ZEUS.gold, 0.9)), y0 = 1.1;
    gfx(p, 0.3, f => { p.position.set(o.position.x, y0 + ease.in(f) * 5, o.position.z); p.scale.setScalar(0.09 * (1 - f * 0.5)); p.material.opacity = 0.9 * (1 - f * 0.6); });
    flashLight(o.position.x, 1.1, o.position.z, ZEUS.gold, 14, 0.25);
  }
  // the storm cloud: dark puffs gathering high over the spot, with gold flickers inside
  // flat, wide puffs (squashed spheres) in two rings round a middle one, lit from inside by gold flickers
  const cloud = new THREE.Group(), puffs = [];
  for (let i = 0; i < 11; i++) {
    const c = new THREE.Mesh(sphGeo, new THREE.MeshLambertMaterial({ color: i % 3 ? ZEUS.cloud : 0x40445a, transparent: true, opacity: 0, depthWrite: false }));
    const ring = i === 0 ? 0 : i < 5 ? 0.42 : 0.85, a = i / (i < 5 ? 4 : 6) * Math.PI * 2 + rr(-0.3, 0.3);
    c.position.set(Math.cos(a) * ring * r, rr(-0.06, 0.1) + (ring ? 0 : 0.08), Math.sin(a) * ring * r); c.userData.s = rr(0.38, 0.55) * (ring > 0.5 ? 0.85 : 1.1);
    puffs.push(c); cloud.add(c);
  }
  const glowIn = new THREE.Mesh(sphGeo, glowMat(ZEUS.gold, 0)); glowIn.scale.set(0.9 * r, 0.12, 0.9 * r); glowIn.position.y = -0.12; cloud.add(glowIn);
  cloud.position.set(x, 4.3, z);
  gfx(cloud, d + 0.7, f => {
    const t = f * (d + 0.7), inT = Math.min(1, t / d), out = t > d ? (t - d) / 0.7 : 0;
    cloud.rotation.y = t * 0.8;
    for (const c of puffs) { const k = c.userData.s * (0.4 + 0.6 * ease.out(inT)) * (1 + out * 0.3); c.scale.set(k, k * 0.42, k); c.material.opacity = 0.85 * ease.out(inT) * (1 - out); }
    glowIn.material.opacity = t < d ? (Math.random() < 0.3 ? 0.5 * inT : 0) : 0.7 * (1 - out);
  });
  // the target on the ground: a golden circle that closes in, with a Greek-key ring spinning the other way
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glowMat(ZEUS.gold, 0)); disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.11, z);
  gfx(disc, d, f => { disc.scale.setScalar(Math.max(0.01, r * ease.out(f))); disc.material.opacity = 0.22 * f; });
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), glowMat(ZEUS.glow, 0)); edge.material.side = THREE.DoubleSide; edge.rotation.x = -Math.PI / 2; edge.position.set(x, 0.12, z);
  gfx(edge, d, f => { edge.scale.setScalar(r * (1.6 - 0.6 * ease.out(f))); edge.material.opacity = 0.9 * Math.min(1, f * 3); });
  const key = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: greekKeyTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  key.rotation.x = -Math.PI / 2; key.position.set(x, 0.13, z);
  gfx(key, d + 0.25, f => { const t = f * (d + 0.25); key.scale.setScalar(r * 1.02); key.rotation.z = -t * 3; key.material.opacity = t < d ? 0.9 * Math.min(1, t / d * 2) : 0.9 * (1 - (t - d) / 0.25); });
}
function lightningStrike(ev) {
  const { x, z, r } = ev, top = V(x + rr(-0.3, 0.3), 4.2, z + rr(-0.3, 0.3)), hit = V(x, 0.05, z);
  // the bolt: three jagged shapes that take turns (it re-strikes), each with a white core, a gold glow and a pale-blue haze
  const g = new THREE.Group(), forms = [];
  for (let i = 0; i < 3; i++) {
    const c = jagged(top, hit, 12, 0.42), form = new THREE.Group();
    form.add(arcMesh(c, 0.045, ZEUS.core, 1, 40), arcMesh(c, 0.13, ZEUS.gold, 0.55, 40), arcMesh(c, 0.3, ZEUS.sky, 0.16, 24));
    for (let j = 0; j < 2 + (i === 0); j++) {   // forks branching down and out
      const p = c.getPoint(rr(0.2, 0.7)), q = p.clone().add(V(rr(-1, 1), -rr(0.6, 1.4), rr(-1, 1)));
      const fc = jagged(p, q, 5, 0.14); form.add(arcMesh(fc, 0.02, ZEUS.core, 0.9, 12), arcMesh(fc, 0.07, ZEUS.gold, 0.4, 12));
    }
    forms.push(form); g.add(form);
  }
  gfx(g, 0.45, f => {
    const k = Math.min(2, Math.floor(f * 7) % 3); forms.forEach((form, i) => { form.visible = i === k; });
    const fade = f < 0.15 ? 1 : (1 - f) * (0.6 + 0.4 * Math.random());
    g.traverse(o => { if (o.isMesh) o.material.opacity = (o.userData.op ??= o.material.opacity) * fade; });
  });
  // the flash and blast where it lands
  flashLight(x, 0.5, z, ZEUS.glow, 30, 0.25);
  const fb = new THREE.Mesh(sphGeo, glowMat(ZEUS.core, 0.95)); fb.position.set(x, 0.2, z);
  gfx(fb, 0.3, f => { fb.scale.setScalar(0.15 + ease.out(f) * r * 0.7); fb.material.opacity = 0.95 * (1 - f); });
  const col = new THREE.Mesh(cylGeo, glowMat(ZEUS.glow, 0.3)); col.position.set(x, 2.2, z);   // a column of light that narrows away
  gfx(col, 0.3, f => { col.scale.set(0.16 * (1 - f), 4.4, 0.16 * (1 - f)); col.material.opacity = 0.3 * (1 - f); });
  shockRing(x, z, r, ZEUS.gold, 0.4, 0, 0.12, 2); shockRing(x, z, r * 1.25, ZEUS.sky, 0.55, 0.05); shockRing(x, z, r * 0.6, ZEUS.core, 0.3);
  sparks(x, 0.15, z, ZEUS.gold, 18, 3.6, 0.6, 0.05); sparks(x, 0.15, z, ZEUS.core, 8, 2.4, 0.4, 0.035);
  for (let i = 0; i < 6; i++) {   // little arcs racing out along the ground to the edge of the strike
    const a = i / 6 * Math.PI * 2 + rr(-0.3, 0.3), p = V(x, 0.08, z), q = V(x + Math.cos(a) * r, 0.08, z + Math.sin(a) * r);
    const c = jagged(p, q, 5, 0.12), arc = new THREE.Group(); arc.add(arcMesh(c, 0.012, ZEUS.core, 1, 10), arcMesh(c, 0.04, ZEUS.gold, 0.5, 10));
    gfx(arc, 0.3, f => { arc.visible = Math.random() < 0.75; arc.children.forEach((m, j) => { m.material.opacity = (j ? 0.5 : 1) * (1 - f); }); }, 0.02);
  }
  // the pests it hit crackle
  for (const e of G.enemies) { const o = enemyObjs.get(e.id); if (o && Math.hypot(o.position.x - x, o.position.z - z) <= r) zapFlash(V(o.position.x, o.position.y + 0.3, o.position.z), 0.14, 0.2); }
  // a scorch mark that fades away
  const sc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: ZEUS.scorch, transparent: true, opacity: 0.5, depthWrite: false }));
  sc.rotation.x = -Math.PI / 2; sc.position.set(x, 0.1, z);
  gfx(sc, 1.6, f => { sc.scale.setScalar(r * 0.75); sc.material.opacity = 0.5 * (1 - ease.in(f)); });
  shake = Math.max(shake, 0.12);
}
function bolt(a, b, color, dur = 0.35, delay = 0, r = 0.05) {
  const g = new THREE.Group(), curve = jagged(a, b);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 6), glowMat(0xffffff, 1)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r * 3.5, 6), glowMat(color, 0.45)));
  gfx(g, dur, f => { g.children.forEach((m, i) => { m.material.opacity = (i ? 0.45 : 1) * (1 - f) * (0.6 + 0.4 * Math.random()); }); }, delay);
}
const tw = id => towerObjs.get(id);
const ePos = id => enemyObjs.get(id)?.position;
// a beam / cone / tube from a to b (y up cylinder rotated into place)
function orient(m, a, b) { const d = b.clone().sub(a), L = d.length(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return L; }

function abilityFx(ev) {
  const A = S.ABILITIES[ev.key], o = tw(ev.id), x = ev.x, z = ev.z, col = A.color;
  abBanner(A, ev.key === 'gear5');
  if (o) { o.userData.hop = 1; }
  // charge-up glow on the Kaiju
  const ch = new THREE.Mesh(sphGeo, glowMat(col, 0.7));
  ch.position.set(x, 1.1, z);
  gfx(ch, 0.45, f => { ch.scale.setScalar(0.2 + ease.out(f) * 1.1); ch.material.opacity = 0.7 * (1 - f); });
  const K = FX[ev.key]; if (K) K(ev, A, col, x, z); else jag.cast(ev, o);
}

const FX = {
  beam(ev, A, col, x, z) {
    const a = V(x, 1.35, z), b = V(ev.x2, 0.5, ev.z2);
    const core = new THREE.Mesh(cylGeo, glowMat(0xffffff, 1)), outer = new THREE.Mesh(cylGeo, glowMat(col, 0.55)), halo = new THREE.Mesh(cylGeo, glowMat(0x2a6bff, 0.25));
    const g = new THREE.Group(); g.add(core, outer, halo);
    const L = orient(g, a, b);
    gfx(g, 1.1, f => {
      const grow = Math.min(1, f / 0.12), fade = f < 0.65 ? 1 : 1 - (f - 0.65) / 0.35, fl = 0.85 + 0.15 * Math.sin(f * 90);
      g.scale.set(1, grow, 1);
      g.position.copy(a).lerp(b, grow * 0.5);
      core.scale.set(0.12 * fade * fl, L, 0.12 * fade * fl); outer.scale.set(0.3 * fade * fl, L, 0.3 * fade * fl); halo.scale.set(0.6 * fade, L, 0.6 * fade);
      core.material.opacity = fade; outer.material.opacity = 0.55 * fade; halo.material.opacity = 0.25 * fade;
    });
    for (let i = 0; i < 10; i++) { const p = a.clone().lerp(b, i / 9); sparks(p.x, 0.4, p.z, col, 5, 2.4, 0.7, 0.05, 0.08 + i * 0.02); }
    const end = new THREE.Mesh(sphGeo, glowMat(col, 0.8)); end.position.copy(b);
    gfx(end, 0.9, f => { end.scale.setScalar(0.3 + 0.6 * Math.sin(Math.min(1, f * 1.5) * Math.PI)); end.material.opacity = 0.8 * (1 - f); });
    flashLight(x, 1.5, z, col, 40, 0.6); shake = Math.max(shake, 0.12);
  },
  pound(ev, A, col, x, z) {
    const o = tw(ev.id);
    if (o) gfx(new THREE.Group(), 0.55, f => { o.userData.body.position.y = 0.14 + Math.sin(Math.min(1, f / 0.75) * Math.PI) * 0.9 * (f < 0.75 ? 1 : 0); });
    const d = 0.4;
    shockRing(x, z, ev.r, 0xffe1b0, 0.55, d, 0.12, 2); shockRing(x, z, ev.r * 0.7, col, 0.5, d + 0.08); shockRing(x, z, ev.r * 1.15, 0xffffff, 0.7, d + 0.15, 0.1, 0.5);
    for (let i = 0; i < 14; i++) {   // rocks
      const m = new THREE.Mesh(octGeo, new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1, transparent: true }));
      m.scale.setScalar(rr(0.06, 0.14)); m.position.set(x, 0.1, z);
      const v = V(rr(-1, 1), rr(1.2, 2.2), rr(-1, 1)).multiplyScalar(2.2); let last = 0;
      gfx(m, 0.9, function (f) { const dd = (f - last) * this.dur; last = f; v.y -= 9 * dd; m.position.addScaledVector(v, dd); if (m.position.y < 0.05) { m.position.y = 0.05; v.multiplyScalar(0.4); } m.rotation.x += dd * 8; m.material.opacity = 1 - Math.max(0, f - 0.7) / 0.3; }, d);
    }
    sparks(x, 0.2, z, 0xd8b98e, 30, 3.5, 0.8, 0.09, d, 0.4);
    flashLight(x, 0.8, z, col, 25, 0.4, d);
    setTimeout(() => { shake = Math.max(shake, 0.35); }, d * 1000 / Math.max(1, speed));
  },
  bolts(ev, A, col) {
    ev.hits.forEach(([[tx, tz], chain], i) => {
      const dl = i * 0.13, top = V(tx + rr(-1.5, 1.5), 8, tz + rr(-1.5, 1.5)), hit = V(tx, 0.3, tz);
      bolt(top, hit, col, 0.4, dl, 0.06); bolt(top, hit, 0xffffff, 0.25, dl + 0.05, 0.03);
      shockRing(tx, tz, 1.3, col, 0.4, dl); sparks(tx, 0.3, tz, col, 14, 3, 0.5, 0.05, dl);
      flashLight(tx, 1.2, tz, col, 45, 0.3, dl);
      chain.forEach(([cx, cz], j) => bolt(hit, V(cx, 0.3, cz), col, 0.3, dl + 0.12 + j * 0.06, 0.035));
    });
    shake = Math.max(shake, 0.18);
  },
  emp(ev, A, col, x, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, 0.2, z);
    gfx(m, 0.9, f => { m.scale.setScalar(0.3 + ev.r * ease.out(f)); m.scale.y *= 0.55; m.material.opacity = 0.6 * (1 - f); m.rotation.y = f * 2; });
    const s2 = new THREE.Mesh(sphGeo, glowMat(col, 0.25)); s2.position.set(x, 0.2, z);
    gfx(s2, 0.7, f => { s2.scale.set(ev.r * ease.out(f), ev.r * 0.5 * ease.out(f), ev.r * ease.out(f)); s2.material.opacity = 0.25 * (1 - f); });
    for (let i = 0; i < 3; i++) shockRing(x, z, ev.r, col, 0.8, i * 0.15, 0.12, 0.6);
    flashLight(x, 1, z, col, 30, 0.5);
  },
  melt(ev, A, col, x, z) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glowMat(col, 0.35)); disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.09, z);
    gfx(disc, 1.4, f => { disc.scale.setScalar(ev.r * ease.out(Math.min(1, f * 2))); disc.material.opacity = 0.35 * (1 - f) * (0.7 + 0.3 * Math.sin(f * 40)); });
    for (let i = 0; i < 50; i++) {
      const a = rr(0, Math.PI * 2), r = rr(0, ev.r), m = new THREE.Mesh(sphGeo, glowMat(i % 3 ? col : 0xb44dff, 0.8));
      const s = rr(0.08, 0.2); m.position.set(x + Math.cos(a) * r, 0.1, z + Math.sin(a) * r);
      gfx(m, rr(0.9, 1.6), f => { m.position.y = 0.1 + f * 1.6; m.scale.setScalar(s * (1 - f)); m.material.opacity = 0.8 * (1 - f); }, rr(0, 0.3));
    }
    for (const id of ev.ids || []) {   // pests glow red while melting
      const m = new THREE.Mesh(sphGeo, glowMat(col, 0.35)); m.scale.setScalar(0.4);
      gfx(m, 8, f => { const p = ePos(id); if (!p) { m.visible = false; return; } m.position.copy(p).setY(p.y + 0.3); m.material.opacity = 0.3 * (0.6 + 0.4 * Math.sin(f * 60)) * (1 - f); });
    }
  },
  missiles(ev, A, col, x, z) {
    ev.shots.forEach(([tx, tz, t], i) => {
      const launch = i * 0.06, fly = Math.max(0.15, t - launch), a = V(x, 1.4, z), b = V(tx, 0.1, tz), h = 2.5 + rr(0, 1.5);
      const r = new THREE.Group(), body = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xdddddd })), fire = new THREE.Mesh(sphGeo, glowMat(col, 0.9));
      body.scale.set(0.06, 0.22, 0.06); fire.scale.setScalar(0.08); fire.position.y = -0.14; r.add(body, fire);
      const prev = V(0, 0, 0);
      gfx(r, fly, f => {
        prev.copy(r.position);
        r.position.copy(a).lerp(b, f); r.position.y += Math.sin(f * Math.PI) * h;
        if (f > 0.02) r.quaternion.setFromUnitVectors(V(0, 1, 0), r.position.clone().sub(prev).normalize());
        if (Math.random() < 0.6) {   // smoke trail
          const sm = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: 0x999999, transparent: true, opacity: 0.5, depthWrite: false })); sm.position.copy(r.position); const s = rr(0.05, 0.1);
          gfx(sm, 0.6, g2 => { sm.scale.setScalar(s * (1 + g2 * 2)); sm.material.opacity = 0.45 * (1 - g2); });
        }
      }, launch);
      const ex = new THREE.Mesh(sphGeo, glowMat(col, 0.9)); ex.position.set(tx, 0.2, tz);
      gfx(ex, 0.4, f => { ex.scale.setScalar(0.15 + ease.out(f) * 0.9); ex.material.opacity = 0.9 * (1 - f); }, t);
      shockRing(tx, tz, 0.9, 0xffd27a, 0.35, t); sparks(tx, 0.2, tz, col, 8, 2.5, 0.5, 0.05, t);
    });
    flashLight(x, 1.5, z, col, 20, 0.4);
  },
  dust(ev, A, col, x, z) {
    for (let i = 0; i < 70; i++) {
      const a0 = rr(0, Math.PI * 2), m = new THREE.Mesh(sphGeo, glowMat(i % 4 ? col : 0xffffff, 0.9)), s = rr(0.03, 0.07), h = rr(0.6, 1.6);
      gfx(m, rr(1.2, 1.8), f => { const r = ev.r * ease.out(f), a = a0 + f * 4; m.position.set(x + Math.cos(a) * r, h * (1 - f * 0.6), z + Math.sin(a) * r); m.scale.setScalar(s); m.material.opacity = 0.9 * (1 - f * f); }, rr(0, 0.25));
    }
    shockRing(x, z, ev.r, col, 0.9, 0, 0.12, 0.5);
  },
  dive(ev, A, col, x, z) {
    const a = V(x, 1.2, z), b = V(ev.tx, 0.2, ev.tz), fly = 0.5;
    const ball = new THREE.Group(), core = new THREE.Mesh(sphGeo, glowMat(0xfff1c0, 1)), out = new THREE.Mesh(sphGeo, glowMat(col, 0.6));
    core.scale.setScalar(0.25); out.scale.setScalar(0.5); ball.add(core, out);
    gfx(ball, fly, f => {
      const p = a.clone().lerp(b, ease.in(f)); p.y += Math.sin(f * Math.PI) * 4 * (1 - f * 0.3); ball.position.copy(p);
      const tr = new THREE.Mesh(sphGeo, glowMat(f > 0.5 ? col : 0xffb36b, 0.7)); tr.position.copy(p); const s = rr(0.15, 0.3);
      gfx(tr, 0.4, g2 => { tr.scale.setScalar(s * (1 - g2)); tr.material.opacity = 0.7 * (1 - g2); });
    });
    const ex = new THREE.Mesh(sphGeo, glowMat(col, 0.9)); ex.position.copy(b);
    gfx(ex, 0.55, f => { ex.scale.setScalar(0.3 + ease.out(f) * 1.6); ex.material.opacity = 0.9 * (1 - f); }, fly);
    shockRing(ev.tx, ev.tz, 1.6, 0xffe08a, 0.5, fly, 0.12, 2); sparks(ev.tx, 0.3, ev.tz, col, 26, 4, 0.8, 0.07, fly);
    flashLight(ev.tx, 1, ev.tz, col, 50, 0.4, fly);
    setTimeout(() => { shake = Math.max(shake, 0.3); }, fly * 1000 / Math.max(1, speed));
  },
  saw(ev, A, col, x, z) {
    const pts = [V(x, 0.9, z), ...ev.path.map(([px, pz]) => V(px, 0.4, pz))], hop = 0.11;
    const saw = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24), new THREE.MeshStandardMaterial({ color: 0xc8d2e6, metalness: 0.9, roughness: 0.25 }));
    saw.add(disc);
    for (let i = 0; i < 12; i++) { const t = new THREE.Mesh(boxGeo, disc.material); t.scale.set(0.1, 0.035, 0.06); const a = i / 12 * Math.PI * 2; t.position.set(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36); t.rotation.y = -a + 0.6; saw.add(t); }
    const blur = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.42, 32), glowMat(col, 0.35)); blur.rotation.x = -Math.PI / 2; saw.add(blur);
    const n = pts.length - 1;
    gfx(saw, hop * n + 0.25, f => {
      const tt = f * (hop * n + 0.25) / hop, i = Math.min(n - 1, Math.floor(tt)), k = Math.min(1, tt - i);
      saw.position.copy(pts[i]).lerp(pts[i + 1], k); saw.rotation.y += 0.9; saw.rotation.z = 0.35;
      saw.scale.setScalar(tt > n ? Math.max(0.01, 1 - (tt - n) / 2.3) : 1);
    });
    ev.path.forEach(([px, pz], i) => { sparks(px, 0.4, pz, 0xfff6cf, 12, 3.5, 0.4, 0.035, (i + 1) * hop); floatTxt('✂', px, pz, '#e6eeff'); });
  },
  grab(ev, A, col, x, z) {
    ev.from.forEach(([fx2, fz], i) => {
      const [tx, tz] = ev.to[i], base = V(x + rr(-0.3, 0.3), 0.2, z + rr(-0.3, 0.3)), mat = new THREE.MeshStandardMaterial({ color: 0x8a4fd8, roughness: 0.5, emissive: 0x3a1066 });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat), tipFrom = V(fx2, 0.3, fz), tipTo = V(tx, 0.3, tz);
      gfx(mesh, 1, f => {
        const out = f < 0.25 ? ease.out(f / 0.25) : 1, drag = f < 0.25 ? 0 : f < 0.6 ? ease.inOut((f - 0.25) / 0.35) : 1, back = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4;
        const tip = tipFrom.clone().lerp(tipTo, drag), end = base.clone().lerp(tip, out * back);
        const mid = base.clone().lerp(end, 0.5).add(V(0, 1.2 * out * back + 0.2, 0));
        mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(base, mid, end), 20, 0.07 * (0.4 + 0.6 * back), 6);
      }, i * 0.05);
      shockRing(fx2, fz, 0.7, col, 0.3, 0.2 + i * 0.05);
    });
  },
  wave(ev, A, col, x, z) {
    const wall = new THREE.Mesh(cylGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    const foam = new THREE.Mesh(torGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    foam.rotation.x = -Math.PI / 2;
    gfx(wall, 1.1, f => {
      const r = 0.4 + ev.r * ease.out(f), h = Math.sin(Math.min(1, f * 1.2) * Math.PI) * 1.3;
      wall.scale.set(r, Math.max(0.01, h), r); wall.position.set(x, h / 2, z); wall.material.opacity = 0.55 * (1 - f * 0.7);
      foam.scale.set(r, r, 1 + h * 2); foam.position.set(x, h, z); foam.material.opacity = 0.9 * (1 - f);
    });
    gfx(foam, 1.1, () => {});
    for (let i = 0; i < 40; i++) { const a = rr(0, Math.PI * 2); sparks(x + Math.cos(a) * ev.r * 0.6, 0.6, z + Math.sin(a) * ev.r * 0.6, i % 2 ? 0xffffff : col, 1, 3, 0.8, 0.06, rr(0.1, 0.5)); }
    shake = Math.max(shake, 0.15);
  },
  rampage(ev, A, col, x, z) {
    shockRing(x, z, 2.2, col, 0.5, 0, 0.12, 2); shockRing(x, z, 1.4, 0xffa04d, 0.4, 0.1);
    sparks(x, 0.8, z, col, 30, 3, 0.9, 0.07);
    floatTxt('RAGE!', x, z, '#ff5a5a');
  },
  swallow(ev, A, col, x, z) {
    const mouth = V(x, 1.3, z);
    ev.eaten.forEach(([ex, ez], i) => {
      const orb = new THREE.Mesh(sphGeo, glowMat(col, 0.9)), a = V(ex, 0.4, ez);
      gfx(orb, 0.45, f => { orb.position.copy(a).lerp(mouth, ease.in(f)); orb.position.y += Math.sin(f * Math.PI) * 0.8; orb.scale.setScalar(0.22 * (1 - f * 0.8)); }, i * 0.07);
      floatTxt('💀', ex, ez, '#9dff6b');
    });
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 8, 32, Math.PI * 1.6), glowMat(col, 0.8)); jaw.position.copy(mouth);
    gfx(jaw, 0.8, f => { const k = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4; jaw.scale.setScalar(0.6 + 0.6 * ease.out(Math.min(1, f * 2))); jaw.rotation.set(0, 0, Math.PI * 0.2 + Math.sin(f * 20) * 0.3); jaw.material.opacity = 0.8 * k; jaw.lookAt(camera.position.clone().sub(board.position)); });
    setTimeout(() => { const o = tw(ev.id); if (o) o.userData.hop = 1; floatTxt('CHOMP!', x, z, '#9dff6b'); }, 450 / Math.max(1, speed));
  },
  ice(ev, A, col, x, z) {
    const a = V(x, 1.0, z), b = V(x + ev.dx * ev.len, 0.3, z + ev.dz * ev.len);
    const cone = new THREE.Mesh(coneGeo, glowMat(0x6fd6ff, 0.22)); cone.material.side = THREE.DoubleSide;
    const L = orient(cone, b, a);
    gfx(cone, 0.8, f => { const s = ease.out(Math.min(1, f * 2.5)); cone.scale.set(ev.len * 0.62 * s, L * s, ev.len * 0.62 * s); cone.position.copy(a).lerp(b, 0.5 * s); cone.material.opacity = 0.22 * (1 - f); });
    for (let i = 0; i < 45; i++) {
      const m = new THREE.Mesh(octGeo, glowMat(0xffffff, 0.9)), s = rr(0.03, 0.07), spread = V(rr(-1, 1), rr(-0.2, 0.4), rr(-1, 1)).multiplyScalar(0.5);
      gfx(m, rr(0.5, 0.8), f => { m.position.copy(a).lerp(b, f).addScaledVector(spread, f * ev.len * 0.5); m.scale.setScalar(s); m.rotation.y += 0.2; m.material.opacity = 0.9 * (1 - f); }, rr(0, 0.2));
    }
    for (const id of ev.ids || []) {   // ice blocks on the frozen pests
      const block = new THREE.Mesh(octGeo, new THREE.MeshStandardMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2, emissive: 0x2a6a88 }));
      block.scale.set(0.38, 0.55, 0.38);
      gfx(block, 3, f => { const p = ePos(id); if (!p) { block.visible = false; return; } block.position.copy(p).setY(p.y + 0.3); block.scale.setScalar(f < 0.1 ? f * 5 : 0.5); block.scale.y = 0.7 * Math.min(1, f * 10); block.material.opacity = f > 0.9 ? 0.55 * (1 - f) * 10 : 0.55; }, 0.15);
    }
    flashLight(x, 1, z, col, 20, 0.5);
  },
  roar(ev, A, col, x, z) {
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(torGeo, glowMat(i % 2 ? 0xffffff : col, 0.8)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.9, z);
      gfx(m, 0.7, f => { m.scale.set(0.3 + ev.r * ease.out(f), 0.3 + ev.r * ease.out(f), 1 + f * 6); m.material.opacity = 0.8 * (1 - f); }, i * 0.08);
    }
    shake = Math.max(shake, 0.3); flashLight(x, 1.2, z, col, 30, 0.6);
    for (const e of G.enemies) if (S.PESTS[e.type].boss) { const p = ePos(e.id); if (p) floatTxt('CRUSHED', p.x, p.z, '#c9b6ff'); }
  },
  gear5(ev, A, col, x, z) {
    screenFlash('#fff', 500, 0.9);
    const tx = ev.tx, tz = ev.tz, drop = 0.5, fist = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xfff6ee, roughness: 0.55, emissive: 0x5a4a40 });
    const hand = new THREE.Mesh(sphGeo, skin); hand.scale.set(1.5, 1.1, 1.5);
    for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(sphGeo, skin); k.scale.setScalar(0.45); k.position.set(-0.9 + i * 0.6, -0.65, 0.9); fist.add(k); }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1, 18), skin); arm.position.y = 0; fist.add(hand, arm);
    const aura = new THREE.Mesh(sphGeo, glowMat(0xffffff, 0.35)); aura.scale.setScalar(2.2); fist.add(aura);
    gfx(fist, drop + 0.9, f => {
      const t2 = f * (drop + 0.9);
      const y = t2 < drop ? 14 - 13 * ease.in(t2 / drop) : 1 + 13 * ease.in(Math.max(0, (t2 - drop - 0.35) / 0.55));
      fist.position.set(tx, y + 0.3, tz);
      const stretch = t2 < drop ? 1 + (1 - t2 / drop) * 0.6 : 1 + Math.max(0, (t2 - drop - 0.35)) * 2;
      hand.scale.set(1.5 / Math.sqrt(stretch), 1.1 * stretch, 1.5 / Math.sqrt(stretch));
      arm.scale.set(1, 14, 1); arm.position.y = 7.5;
      aura.material.opacity = 0.35 * (0.7 + 0.3 * Math.sin(t2 * 30));
    });
    // impact
    shockRing(tx, tz, ev.r * 1.3, 0xffffff, 0.8, drop, 0.12, 2.5); shockRing(tx, tz, ev.r, 0xb57bff, 0.7, drop + 0.08, 0.14, 1.5); shockRing(tx, tz, ev.r * 0.7, 0xffd54a, 0.6, drop + 0.16);
    const boom = new THREE.Mesh(sphGeo, glowMat(0xffffff, 1)); boom.position.set(tx, 0.3, tz);
    gfx(boom, 0.7, f => { boom.scale.set(ev.r * 0.8 * ease.out(f), ev.r * 0.4 * ease.out(f), ev.r * 0.8 * ease.out(f)); boom.material.opacity = 1 - f; }, drop);
    flashLight(tx, 2, tz, 0xffffff, 120, 0.7, drop);
    sparks(tx, 0.4, tz, 0xffffff, 40, 6, 1.1, 0.08, drop); sparks(tx, 0.4, tz, 0xffd54a, 30, 5, 1, 0.07, drop);
    for (let i = 0; i < 12; i++) {   // SpaceGodzilla crystals burst out of the ground
      const a = i / 12 * Math.PI * 2 + rr(-0.2, 0.2), r = rr(1.2, ev.r * 0.9), cr = new THREE.Mesh(octGeo, new THREE.MeshStandardMaterial({ color: 0xc58bff, transparent: true, opacity: 0.85, emissive: 0x6a2aa8, roughness: 0.15, metalness: 0.3 }));
      const h = rr(0.6, 1.3); cr.position.set(tx + Math.cos(a) * r, 0, tz + Math.sin(a) * r); cr.rotation.set(rr(-0.4, 0.4), rr(0, 3), rr(-0.4, 0.4));
      gfx(cr, 2.6, f => { const k = f < 0.12 ? ease.out(f / 0.12) : f > 0.8 ? 1 - (f - 0.8) / 0.2 : 1; cr.scale.set(0.22 * k, h * k, 0.22 * k); cr.position.y = h * k * 0.5; }, drop + i * 0.02);
    }
    setTimeout(() => { shake = Math.max(shake, 0.7); screenFlash('#fff', 300, 0.6); popFx(tx, tz, true); }, drop * 1000 / Math.max(1, speed));
    for (const o of towerObjs.values()) shockRing(o.position.x, o.position.z, 1.1, 0xffffff, 0.5, drop + 0.2);
  },
};

// Lasting looks: Mothra's dust zone, the Drums of Liberation beat on every pet, a raging Behemoth.
const buffFx = new Map();
function syncBuffFx(time) {
  const live = new Set();
  let drums = false;
  for (const b of G.buffs || []) {
    if (b.all) { drums = true; continue; }
    const k = `${b.x},${b.z},${b.until}`; live.add(k);
    let m = buffFx.get(k);
    if (!m) {
      m = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(b.r, 48), glowMat(0xffe9a0, 0.12)), edge = new THREE.Mesh(new THREE.RingGeometry(b.r - 0.06, b.r, 64), glowMat(0xffe9a0, 0.6));
      disc.rotation.x = edge.rotation.x = -Math.PI / 2; disc.position.y = 0.08; edge.position.y = 0.09; m.add(disc, edge);
      for (let i = 0; i < 24; i++) { const s = new THREE.Mesh(sphGeo, glowMat(0xffffff, 0.8)); s.scale.setScalar(0.03); s.userData.a = Math.random() * 6.3; s.userData.r = Math.random() * b.r; s.userData.h = Math.random(); m.add(s); }
      m.position.set(b.x, 0, b.z); board.add(m); buffFx.set(k, m);
    }
    m.children.forEach((c, i) => { if (i < 2) c.material.opacity = (i ? 0.5 : 0.12) * (0.75 + 0.25 * Math.sin(time * 3)); else { c.userData.a += 0.01; c.position.set(Math.cos(c.userData.a) * c.userData.r, 0.2 + ((time * 0.4 + c.userData.h) % 1) * 1.4, Math.sin(c.userData.a) * c.userData.r); } });
  }
  for (const [k, m] of buffFx) if (!live.has(k)) { m.removeFromParent(); buffFx.delete(k); }
  // drums: every pet bounces on the beat, white rings pulse out twice a second
  const beat = drums ? (time * 2) % 1 : 0;
  if (drums && beat < syncBuffFx.lastBeat) for (const o of towerObjs.values()) shockRing(o.position.x, o.position.z, 1.2, 0xffffff, 0.45, 0, 0.11, 0.8);
  syncBuffFx.lastBeat = beat;
  $('game').classList.toggle('drums', drums);
  for (const o of towerObjs.values()) {
    const t = o.userData.t, rage = t.rageT > 0;
    if (rage && !o.userData.rage) {
      const g = new THREE.Group(), a = new THREE.Mesh(sphGeo, glowMat(0xff3b3b, 0.45)); a.scale.set(0.9, 1.4, 0.9); a.position.y = 0.9; g.add(a);
      for (let i = 0; i < 10; i++) { const f = new THREE.Mesh(coneGeo, glowMat(i % 2 ? 0xff7a2b : 0xff3b3b, 0.7)); f.userData.a = i / 10 * 6.28; g.add(f); }
      o.add(g); o.userData.rage = g;
    } else if (!rage && o.userData.rage) { o.userData.rage.removeFromParent(); o.userData.rage = null; }
    if (o.userData.rage) o.userData.rage.children.forEach((c, i) => {
      if (!i) { c.material.opacity = 0.35 + 0.15 * Math.sin(time * 12); return; }
      const a = c.userData.a + time * 2, h = (time * 1.5 + i * 0.13) % 1;
      c.position.set(Math.cos(a) * 0.5, 0.2 + h * 1.6, Math.sin(a) * 0.5); c.scale.set(0.13 * (1 - h), 0.45 * (1 - h), 0.13 * (1 - h));
    });
    if (o.userData.scale0 === undefined) o.userData.scale0 = o.scale.x;
    const big = (rage ? 1.2 : 1) * (drums ? 1 + 0.08 * Math.max(0, 1 - beat * 4) : 1);
    o.scale.setScalar(o.userData.scale0 * big);
  }
}

window.__siege = () => G;   // for debugging in the console
window.__siegeCmd = c => cmd(c);   // send a move exactly as a tap would (for testing)
window.__siegeR = () => ({ renderer, scene, camera, controls });
window.__siegeStart = o => startGame(o);   // start a practice game with any loadout (for testing)

// ---------- boot ----------
(async () => {
  await Promise.all([loadData(), loadAccount()]);
  refreshPets();
  if (!setup.loadout.length || !setup.loadout.some(s => s && BYID[s?.pet])) setup.loadout = defaultLoadout();
  if (online() && !setup.mine.some(u => BYUID[u])) setup.mine = defaultMine();
  save(); renderSetup(); retrySync();
  $('play').onclick = playSolo;
  $('duo').onclick = hostLobby;
  $('practice').onchange = e => { setup.practice = e.target.checked; save(); renderSetup(); pollInvites(); };
  if (online()) {
    sweepLobbies(BP.dbUrl()).catch(() => {});
    pollInvites(); setInterval(pollInvites, 4000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !G) BP.sync().then(() => { refreshPets(); renderSetup(); }, () => {}); });
  }
})();
