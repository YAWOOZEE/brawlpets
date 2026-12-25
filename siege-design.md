# Pet Siege — design (agreed 2026-12-12)

A 3D co-op tower defense game inside Brawl Pets (`docs/siege.html`). Your hatched pets are the towers; pests attack the den.

## Match flow
1. Pick a map and a mode, any time.
2. Lobby: one player creates it, the other joins. Each picks a 5-pet loadout and taps Ready. Solo is allowed.
3. Entry fee in Paw Coins is paid by each player when both are ready (nobody pays if someone backs out).
4. Shared map and lives; each player has their own cash and places their own pets.
5. Clear = rewards for both (Hard lets you pick between two). Loss = coins back per wave survived: Easy 1, Normal 3, Hard 5, Nightmare 7.

| Mode | Waves | Entry (each) | Clear reward (each) |
|---|---|---|---|
| Easy | 20 | 50 | Common egg + 100 coins |
| Normal | 30 | 100 | Rare egg + 300 coins |
| Hard | 40 | 100 | Epic egg + 500 coins, or Mythic egg + 300 coins (you pick) |
| Nightmare | 50 | 100 | Legendary egg + 1000 coins |
| Endless | until you lose | 100 | coins per wave + leaderboard |

Duo games: pests have 2x health (each player gets full starting cash and every kill pays both, so the team has twice the money; bot runs on Hard showed 2x makes duo about as hard as solo, 1.75x was noticeably easier).

Soft daily cap: rewards drop off after ~5 clears a day.

Maps (each has a theme and a health multiplier from bot runs so they're about equally hard):
- Zigzag Meadow (meadow, x1)
- Magma Ring (volcano: circles a lava crater then charges a stone fortress; lava cells can't be built on; x1.05). Replaced Straight Shot (too short and boring).
- Sugar Spiral (candy: candy-cane path spiralling in to a gingerbread house, x1.1)
- Glacier Crossroads (frost: ice path that crosses itself twice, falling snow, igloo, x1.3)
- Twin Tides (tropical island: two lanes merge into one, boardwalks, waves, tiki hut, x0.85)

## Towers (your pets)
- Kind → role. Brawler pets use the base brawler's class (Damage Dealer, Tank, Marksman, Artillery, Controller, Assassin, Support). Artist = aura buff. Candy = sticky slow + splash. Event = freeze. Kaiju = titan (1 per run).
- Finish → effect: Frost slow, Aqua knockback, Electric chain, Toxic poison, Meteor burn area, Shadow/Cosmic see hidden, Rainbow extra cash, Glitch crits.
- Size → stats: Huge more damage, Tiny faster, Titanic huge damage, Mini cheap and very fast.
- In-run cash to place and upgrade (4 upgrades).

## Pests (code-built 3D, pop into confetti)
Grub (basic), Skitter (fast), Beetle (armored, cracks into a Grub), Swarm Mom (splits into 4 Skitters), Ghostmoth (hidden), Glowworm (heals nearby), Gremlin (flying).
Bosses every 10 waves: a giant corrupted version of a pet based on a rival who beat us in ranked (pet model scaled up with a dark tint; code-built if no model).

## Ranked tie-ins
Daily modifier from the last day of duo games (good day = starting cash; bad day / D-Day = Punishment Wave for bonus rewards). Badges give buffs (Flawless = one life back, Super Team = damage buff for a day).

## Tech
Three.js; existing Meshy GLBs (lighter in-game copies later); standees for pets with no model.
Deterministic fixed-tick simulation; co-op sends only player actions through Firebase (lockstep), so both browsers run the same game.
Test only against the local fake Firebase until rules are approved.

## Water and swimmers
- Some maps have water cells at strong spots (Zigzag pond, Glacier meltwater, Twin Tides lagoons). Only swimmers can be placed there; lava (Magma Ring) takes nobody.
- Swimmers: brawler pets whose Brawl Stars brawler moves over water (Eve, Angelo, Juju, Shade, Alli); swimming kaiju (Godzilla, King Kong, Destroyah, Scylla, Tiamat); candy pets of characters who swim (Nemo, Donald Duck, the 4 penguins, the 4 Ninja Turtles); Christmas: Narwhal. Artist pets never swim.
- Map health after water: Glacier x1.35, Twin Tides x0.65 (lagoons took its best non-swimmer spots).

## Pest models
- The 7 pests are Meshy models made from art in engine/pest_art/ by engine/siege_pests.py (12k triangles each). Files: docs/siege/pests/<type>.glb.
- dog_run (Meshy action 1106) was added by engine/siege_pests_rig2.py, using v2 rigging as a four-legged animal ("quadruped"). Meshy's rigging check calls most of these bugs "other", but rigging the GLB file directly still works after a few tries with different height_meters (0.6, 0.3). v1 rigging never gave a usable skeleton.
- Ghostmoth: its first rig ran sideways (Meshy used the wingspan as the body). Fixed by rigging a copy with the wingspan squashed to 40% (SRC_DIR=... siege_pests_rig2.py) and stretching it back 2.5x in the game (PEST_WIDEN).
- Gremlin: same squash gave a rig whose neck stands straight up, so dog_run tipped it over; stretching it front to back (1.4x, 1.8x) wasn't recognized. It uses its still Meshy model with a code wing flap (docs/siege/flap.js): the wings hinge at the shoulders in the vertex shader, with a quick downstroke and slower upstroke. The body lifts on each beat, tilts nose-down and banks gently. Beats speed up with the pest and stop when frozen. The claws dangle like pendulums from the hips: they trail back slightly and swing out of step at half the wingbeat. (Shader includes must be written as `#include <begin_vertex>`, with brackets.)
- dog_run: all but the Gremlin. The Skitter failed 4 API rigs, so it was rigged by hand on meshy.ai (leg markers placed manually), exported as FBX and converted to GLB in the browser (three.js FBXLoader -> GLTFExporter).
- Credits: 245 (models + v1 rigs) + 105 (checks, v2 rigs, animations) = 350.
- The game plays the run clip faster for faster pests and stops it when frozen. If a file is missing it falls back to the code-built pest. The Boss is still a corrupted rival pet.

## Live version (Dec 13)
- Brawl Pets bottom bar has a 🏰 Siege tab. siege.html loads app.js in headless mode (window.BP_HEADLESS) for your player, owned pets and Paw Coins.
- Real games use only pets you own, with their real finish and size. Practice (checkbox) = any pet, free, no rewards.
- Fees/rewards per player (Dec 12): Easy costs 🪙50, the rest 🪙100. Easy → Common egg + 🪙100; Normal → Rare egg + 🪙300; Hard → pick Epic egg + 🪙500 or Mythic egg + 🪙300; Nightmare → Legendary egg + 🪙1000. Loss or leaving, per wave got through: Easy 🪙1, Normal 🪙3, Hard 🪙5, Nightmare 🪙7. (The 'halved after 5 clears a day' rule was removed Dec 13.)
- Egg shop prices are 2x the original (Dec 12): Common 200, Rare 300, Epic 450, Mythic 650, Legendary 900, Christmas/Artist 1400, Candy 2000, Kaiju 3000.
- Saved as /siege/<tag key>/<b…-6> = { map, mode, fee, t, duo } and its `end` = { won, waves, coins, t, eggs }. app.js counts fees and coins in the balance; reward eggs (ids b…-7/-8) are the winner's only ("🏰 Pet Siege reward").
- Duo: /siegelobby/<b…-5>. Host taps "Play with …", the other sees an invite and joins, both tap Ready (fee checked), host writes go {seed}. Lockstep (net.js): moves are sent ~0.55 s ahead with a "beat"; nobody steps past the other's beat. Fingerprints every 90 ticks; on a mismatch the host posts its full state and the guest takes it. No pause in duo; speed is shared. If one player stalls 15 s the other can keep playing solo. Lobbies older than a day are deleted on load.
- sim.js uses only + - * / sqrt in game logic so iPhone and Chrome stay identical.
- Testing: engine/fakefb.py is a local stand-in database (python3 engine/fakefb.py 8772 seed.json); open siege.html?sync=http://127.0.0.1:8772&testloop (testloop = timer loop for background tabs, localhost only).

## Kaiju abilities (Dec 12)
Each of the 16 Kaiju has a signature skill on a round button above the hotbar (or the Q key). The button shows the Kaiju's portrait, a cooldown sweep and the seconds left, and glows when ready. Cooldowns run 30–60 s and start half charged when the Kaiju is placed. A cast with nothing in reach does nothing and keeps its charge. Casts go through the lockstep command path, so they work in duo. All the math lives in `sim.js` (`ABILITIES`, `castAbility`); all the visuals live in `siege.js` (`abilityFx`, `syncBuffFx`).

| Ability | Kaiju | Cooldown | What it does |
|---|---|---|---|
| Atomic Breath | Whitebeard Godzilla | 45 s | Beam down a 9-tile line, big damage plus burn |
| Ground Pound | Luffy King Kong | 40 s | Slam, damage and stun all around |
| Triple Bolt | Blackbeard King Ghidorah | 35 s | Lightning on the 3 toughest pests, chains to 2 more each |
| EMP Pulse | Usopp MUTO | 40 s | Slows and unhides everything nearby |
| Meltdown | Shanks Destoroyah | 45 s | Strips armor; pests take +50% damage for 8 s |
| Missile Barrage | Buggy Mechagodzilla | 35 s | 12 rockets rain down nearby |
| Golden Dust | Robin Mothra | 50 s | Nearby pets +80% speed, +30% damage, see hidden, 12 s |
| Sky Dive | Ace Rodan | 35 s | Divebombs the toughest pest (flyers first) |
| Buzzsaw | Zoro Gigan | 30 s | Saw that ricochets through 8 pests |
| Tentacle Grab | Sanji Scylla | 40 s | Drags 6 pests back down the path and stuns them |
| Tidal Wave | Nami Tiamat | 45 s | Pushes pests back and slows them |
| Rampage | Chopper Behemoth | 60 s | 10 s berserk: 2x speed, +30% damage; also +2%/wave passive (max +40%) |
| Swallow | Brook Skullcrawler | 40 s | Eats the 7 toughest normal pests whole; bosses take a big bite |
| Ice Breath | Jinbe Shimo | 40 s | Cone that freezes pests solid for 3 s |
| Sonic Roar | Garp Titan X | 45 s | Damage around it, extra against bosses, slows them |
| Drums of Liberation | Gear 5 Luffy SpaceGodzilla | 60 s | Giant fist slams the biggest crowd, every pest on the map is stunned, ALL pets (both players) +30% damage and +25% speed for 10 s |

Balance check (bot runs, Nightmare waves 25–45, 3 maps, lives lost, lower is better): no ability 3808; most abilities 3100–3550; Missiles/Rampage ~2900; Gear 5 ~2050 (tuned down from 797 so it's the best but fair).

## Balance pass (Dec 2026: "too easy, we beat Hard without a struggle")
- Titanic: x1.5 damage, +0.3 range (was x2, +0.5). Mini unchanged (x1.7 speed, x0.7 damage, x0.7 cost): a Mini nerf was tried and undone.
- Rainbow: +2 cash per pest it pops (was +1 per hit, which made fast Rainbow pets print money).
- Cash: pests pay 90% of their listed cash; wave clear bonus 75 + 12 x wave (was 90 + 15 x wave).
- Pest health: Normal 1.05, Hard 1.3, Nightmare 1.75 (was 1, 1.2, 1.7).
- At most 3 of each loadout pet on the board (Kaiju still 1). Hotbar shows n/3.
- Bot check (Hard, both our loadouts, 4 maps): average wave reached 26 -> 23; Nightmare 17 -> about 13.
- Bosses: every 10th wave is a corrupted version of a different pet the team owns (with a 3D model), shuffled by the game seed so co-op players see the same ones. Looks only.
- Stats: each pet counts the damage it lands (no overkill); shown in its panel. The duo end screen shows each player's damage, share, pops and best pet.
- Tank damage 11 -> 8 (stomps hit everything in range, so it was far ahead). Pest health -5% in every mode to keep the difficulty the same:
  Easy 0.76, Normal 1.0, Hard 1.24, Nightmare 1.66. Bot check (highest Hard health the bot still beats): two Tanks -10%, one Tank -5%, no Tank 0%.
- Artists rework: range 5 (was 3.2). They play nonstop: 3.5 damage per second to every pest in range (70% as constant damage every tick, 30% as a hit on each 1 s beat so finishes still apply), plus the +25% attack speed aura. Look: smooth bob and sway, a thin sound wave to their range and a floating note each beat. Bot check (highest Hard health our loadout beats): old Artists 0.64, same slots as Damage Dealers 0.85, new Artists 0.95.
- Support: range 6 (was 3, so its boost reaches twice as far), damage 4 (was 2). Controller: damage 7 (was 3). Bot check (highest Hard health): Support team 0.80 -> 1.06 (same slot as Damage Dealer 0.90); Controller team 0.72 -> 0.94 (as Damage Dealer 1.07, it trades damage for its slow).
- Artist damage 3.5 -> 2.1 per second (x0.6): too strong in real games.
- Variant check (all 9 finishes x all 11 roles, headless games): all worked except Frost on Controller/Candy, whose own slow was already stronger. Frost now makes slowing pets slow harder (+0.1 strength, +0.4 s).
- Magma Ring: swimmers can now stand on lava too (same rule as water); non-swimmers still can't.
- Farm role (fruit hybrids): never attacks. Each wave it harvests rate x 10 drops (5 at base, 7 at max level) of 22 cash
  (+25% per upgrade, linear: x1.45 per level snowballed to 51k cash from 8k spent). Cost 400. Size/Support/Artist boosts
  apply; any finish +10% cash, Rainbow +30%. Pays a fixed harvest per wave, not per second (per-second farms paid 10x more
  in long late waves). Bot Hard limits: farm in the 5th slot ~= no 5th pet for YAWOOZEE's loadout (0.61 vs 0.64), and
  +0.29 for cozzlo's (1.53 vs 1.25 without Yeti); three maxed farms return ~3.4x their cost over 40 waves.
- Artist damage 2.1 -> 1.75 per second (x0.5 of the rework's 3.5)
- Late waves got shredded (bot pressure = how far the furthest pest gets, by wave, Hard: w6-10 0.86, w11-25 ~0.60,
  w31-40 0.44). Normal pests (not bosses) now get extra health after wave 10: x(1 + 0.0075 * (w - 10)^1.5), so x1.24 at
  20, x1.6 at 30, x2.2 at 40, x2.9 at 50. Pressure is now 0.61-0.75 from wave 11 on. Bot limits: Easy unchanged; Hard
  you 0.94 -> 0.88, cozzlo 1.0 -> 0.67; Nightmare cozzlo 0.70 -> 0.40.
- Kaiju nerf: damage 70 -> 35 (abilities scale off it, so they halved too). Test: one maxed tower alone on Hard waves
  18-30, % of pest health stopped: Kaiju 95% -> 72% avg (weakest 59%), best non-Kaiju Artist 58%, Tank 41%. Still the
  best single tower. Loadouts can now hold several Kaiju; still only 1 placed per player per game.
- Marksman damage 22 -> 27, Assassin 7 -> 6.5. One maxed tower alone, Hard waves 10-22, avg of 3 maps: Marksman 55.8% -> ~62%,
  Assassin 53.2% -> 50.8% (Assassin is $275 vs Marksman $400, so it was much better per coin).
- Kaiju: 1 of each Kaiju pet per player (equip 3 different Kaiju = can place all 3, one copy each).
- Harder (Dec 13): all modes +20% pest health (Easy 0.91, Normal 1.2, Hard 1.49, Nightmare 2), late-wave growth k 0.0075 -> 0.01.
- Loadouts: max 2 pets of each class (role). Picker blocks a 3rd; an old loadout with 3 can't start until fixed.
- Marksman: range 5 -> 8 (biggest in the game, Support is 6), damage 27 -> 25 to pay for it. One maxed tower alone, Hard 10-22, avg 3 maps: 54.8% -> ~57%.
- Glowworm (healer): heal 4% -> 1% of max hp per 0.5s; on death heals pests within 2 tiles (same lane) by 15%. Hard waves 15-35 with a 10-tower mix: healing as a share of all pest hp went 21-33% -> 12-23%.
- Horror plushies (Dec 13): 30 new pets, kind 'plush', role Summoner. Never attack: every 1/rate s they send SUMMON_N(level)
  (1/1/2/2/3) walkers out of the hut, back up the busiest lane. A walker trades health with the first ground pest it touches
  (pest takes the walker's hp as an onHit, so finishes work; walker loses the pest's hp). Walker hp = dmg 12 (x1.45/level).
  One maxed tower alone, avg 3 maps: Hard 10-22 54% (Marksman 57, Artillery 46), Hard 25-38 8% (Marksman 10, Artillery 7.5).
  Walkers are placeholder blobs until their own models exist.
- Egg odds with plush added: candy/fruit/plush each [4,6,8,10,12]%, artist [10,14,18,22,26]%.
- Kaiju damage 35 -> 52.5 (0.75x the original 70; abilities scale with it).
- Marksman attack speed 0.5 -> 0.425 hits/s (0.85x).
- Artillery: range 4.6 -> 5.5, dmg 9 -> 10.8, rate 0.6 -> 0.72 (each 1.2x), splash 1.3 -> 1.6. Shells now land 0.6s after firing (aimed where the pest will be) and explode: full damage within 45% of the splash, 70% further out. One maxed tower alone, Hard 10-22: 46% -> 71% (Tank 72, Artist 78).
- Brawler classes: the 22 brawlers that had no class (Unknown) were assigned to the smallest classes (seeded shuffle), so every class has 16 brawler pets (Controller 15). In docs/siege/classes.json.
- Class swaps by hand: Wendy Marksman, Ziggy Artillery, Starr Nova Assassin, Meeple Marksman, Bolt Tank, Sirius Artillery, Cosmo Controller, Damian Tank, Finx Marksman.
- Walkers have models (Dec 14): walker-art/<plush-id>.png (T-pose) -> engine/walkers.py -> Meshy image-to-3D (12k tris) + Rigging (walk clip included) -> docs/siege/walkers/<plush-id>.glb. ~35 credits each. The game sizes them from their skinned vertices (Meshy rigs in cm under a 0.01 armature, so the rest-pose box is wrong), WALKER_H 0.7 tiles, scaled up with level like the blobs.
- Summoner walkers: 12 hp every 4 s -> 36 hp every 12 s (fewer, tougher; same strength: 54% alone on Hard 10-22 either way).
- Mini size: no more weaker hits (rate x1.7, cost x0.7, no downside).
- Summoner finishes reworked (most finishes landed after the walker/pest health trade so did nothing): W_FIN in sim.js.
  Shadow/Cosmic ghost walkers lose 85% health per bump (Cosmic +10% hp); Frost freezes 0.8 s + walkers lose 80%; Aqua 50% knockback 0.9 + 80%;
  Glitch crit costs 1/3; Electric chain 30% from walkers. Solo maxed Summoner Hard 10-22: none 53.8, finishes 57-65.
- Titanic cost x1.6 -> x1.5.
- Electric chains to 1 pest (was 2). Damage Dealer solo Hard 10-22: Electric 55.8 -> 49.1 (Toxic 50.2, Meteor 48.8).
- Kaiju attack is now a 0.5 s breath beam (rate 0.4 -> 0.2, same damage per attack in 5 pulses: target 100%, splash 70%, pests along the beam 50%). Solo Hard 10-22: 97.5 -> 78.5. Visual: atomicBeam() in siege.js.
- Kaiju dmg 52.5 -> 105 to make up for the halved rate (abilities use ABILITY_D = 0.5 of it, so they're unchanged). Solo Hard 10-22: 95.3, 25-38: 40.4.
- Kaiju beam swings to the next target (tower's First/Last/Strong pick) when its target dies or leaves range. Solo Hard 10-22: 99.5, 25-38: 44.7.

- Kaiju rate 0.2 -> 0.177 so the beam matches pre-beam strength (solo Hard 10-22: 97.8 vs 97.5; 25-38: 40.2 vs 40.0).
- Kaiju beam lasts 1 s (10 pulses, same total damage); rate 0.177 -> 0.173. Solo Hard 10-22: 98.5 (pre-beam 97.5), 25-38: 39.9 (40.0).
- Festive damage 6 -> 12.
- Map health re-tuned with the bot (engine/siege_bot.js; it no longer saves up for the Kaiju, which starved its defense).
  Highest map health the bot clears Normal with (both loadouts, 3 seeds): Zigzag 1.23, Sugar 1.44, Glacier 1.57, Magma 1.14, Tides 0.80.
  New multipliers (limit / Zigzag's): Zigzag 1, Sugar 1.1 -> 1.15, Glacier 1.35 -> 1.3, Magma 1.05 -> 0.95, Tides 0.65. Headroom now 1.20-1.25 on every map.
- Class projectiles: Damage Dealer bullet, Marksman sci-fi bullet, Assassin skull shuriken (flat, spinning), Controller snowball, Artillery skull bomb (lobbed). Source .usdz in projectile-art/ (not committed), converted by engine/usdz_to_glb.py (vertex clustering to ~4-5k tris, texture baked into vertex colors, ~100 KB each). Drawn flat-shaded and two-sided. Other classes keep the glow ball.
- Ability buttons: one per Kaiju you've placed (stacked bottom-left, smaller when there are several), each with its own cooldown; Q fires the first ready one.
- Artillery attack speed x0.6 (rate 0.72 -> 0.432).
- Late-game cash taper: from wave 15, kill cash, clear bonuses and farm drops shrink 1% a wave, down to 75% (x0.95 at 20, x0.85 at 30, x0.75 from 40). Bot (cozzlo loadout, Normal) map-hp headroom: zigzag 1.18 -> 1.05, magma 1.33 -> 1.13, tides 1.63 -> 1.50. Pop numbers now show the real cash.
- Farm finishes reworked (FARM_FIN/FARM_NOTE): Rainbow +20% (was 30%); Glitch 15% of drops pay double; Cosmic +1 drop a wave; Frost/Aqua/Electric/Meteor/Toxic/Shadow +10% cash and each drop earns a ping (saved for the wave until a pest is in range, max one per 0.5 s) that hits the nearest pest with the drop's cash as damage plus the finish effect (Shadow: +50% damage taken for 2 s). Ping farms show their real range ring.
- Solo pest health 0.4x of duo (SOLO_HP 0.8; duo unchanged at DUO_HP 2). Bot can now play duos (run(S, {who: ['you','cozzlo']})). Before, Normal map-hp headroom: duo 1.81-2.22 vs solo 0.88-1.5 (duo ~1.9x easier). After: solo 1.22-1.41 on most maps (Tides: you-loadout 0.97, cozzlo 1.88); duo still wins everywhere.
- Early wave skip: 30 s of game time into a wave (15 s at 2x, 10 s at 3x) the wave button returns as "Send wave N early". It pays the current wave's clear bonus right away and starts the next wave on top; pests the skipped wave hadn't sent yet still come, with their own wave's health (spawns and pests carry w). Not on the last wave.
- Waves 21+ harder (players: 20-30 on Normal was a breeze). Two parts: pests get +2% health a wave after wave 20, up to +20% at 30, then it holds (LATE2, bosses too); and cash shrinks 2% a wave after 20 instead of 1%, floor 65% (x0.75 at 30, x0.65 from 35). Bot, Normal, wave 21+ only room before: solo 1.35-1.59x, duo 2.05-2.64x. Whole-game room after: solo 1.19-1.34, duo 1.50-1.59 (was ~1.8-2.2). Duo Hard still winnable (zigzag/tides 3/3, candy 1/3, losses at 38-39).
- Changed to the health ramp alone (players preferred it): +3% pest health a wave after 20, up to +30% at 30, then holds; the cash taper is back to 1% a wave from 15, floor 75%. Bot: Normal whole-game room solo 1.09-1.31, duo 1.38-1.63; duo Hard zigzag/tides 3/3, candy 0/3 (lost at 39).
- Candy rework: lobs a syrup bottle (projectiles/candy.glb, from projectile-art/candy.usdz) every 4 s, 1 s flight, range 4.0, dmg 30, huge 2.0 splash (hits flyers). No direct slow: it leaves a purple residue over the splash for 3.5 s that slows ground pests on it by 45% and deals 5% of the hit's damage per second (ignores armor). Solo bench (Hard 25-38, % of pest hp): old Candy 9.4, Tank 40.6, Artist 57.5, new Candy 47.3. Purple syrup visuals: dripping tumbling bottle, glass shards, syrup dome, flung globs with splats, shimmering puddle with rising bubbles for the residue's lifetime.
- Candy residue: 2.5 s (was 3.5), slow 15% (was 45%), 10% of the hit's damage per second (was 5%). Solo bench Hard 25-38: 47.3 -> 32 (Tank 40.6).
- Sound effects (sfx.js): every sound synthesized with Web Audio, no files. One per class attack (DD pew, Marksman crack, Artillery thump+boom, Controller bwoing, Assassin swish, Support chime, Tank stomp, Festive icy shimmer, Artist pentatonic note, Candy fwoop + glass shatter/splat/bubbles, Kaiju beam hum, ability whooshes, bolts/zaps), plus pops, boss pop, leak, farm coins (own only), place/upgrade/sell, wave/boss wave/cleared/won/lost. Crowd control: per-sound minimum gap x game speed, +-6% random pitch, voice cap 22 (big sounds always play), compressor on the master. Panned by board x. 🔊/🔉/🔇 button cycles full/low/off, saved in localStorage siege.sfx. Audio starts on first tap (browser rule), pauses when the tab is hidden.
- Candy nerf: fires every 6 s (was 4). Solo bench Hard 25-38: 32 -> 20.3 (old Candy 9.4, Tank 40.6).
- Controller nerf: slow 40% -> 30% (still 1.4 s; Frost finish makes it 40% / 1.8 s).
- Loadouts are 6 pets (was 5): LOADOUT_N in siege.js; practice default adds a Support. Phones: setup slots in 2 rows of 3, game bar cards shrink to fit 6, top bar tightened (the sound button had pushed Auto off-screen). Farm nerf: drop cash 22 -> 20 (about -9% at every level). Artist nerf: dmg 1.75 -> 1.575 (0.9x).
- Duo pest health 2x -> 2.1x (solo stays 0.8x). Farm drop cash 20 -> 18 (level 0: $18 x 5, max: $36 x 7).
- Two new maps (both themes all built in code in themes.js; glowTex/skyGradient helpers):
  - Haunted Hollow (haunted, 20x13, hp x0.7): one lane out of an open crypt, round a murky bog (water: swimmers only) and up to a crooked manor. Mossy ground with dead leaves, cobblestone lane, RIP gravestones and crosses, twisted dead trees, flickering jack-o'-lanterns, lantern posts, iron fences, a big moon with halo, drifting ground fog, wisps, bats circling outside the board.
  - Sky Citadel (sky, 21x13, hp x0.9): mirror-image rainbow bridges from storm-cloud portals on the left and right edges meet at the bottom, then share one spiral round a cloud castle in the middle. Floating island with rocky underside, waterfalls off the sides, sea of clouds, floating islets, hot-air balloons, birds, sky pools. First version had two lanes that never met: the bot (and a solo player) had to defend two separate paths and lost even at 0.1x health, so they now merge.
  - Bot map limits (Normal, ratio to Zigzag): solo Haunted ~0.76, Sky ~0.87; duo headroom Zigzag 1.50, Haunted 1.27 at 0.75, Sky 1.65 at 0.85, so settled on 0.7 and 0.9.
  - Lost Temple (jungle, 21x13, hp x0.95): one lane over a winding jade river three times on rope bridges (path tiles on river cells draw as planks with rope posts), up to a stepped pyramid with a glowing shrine. Waterfall off a cliff into the river, rainforest trees, stone heads, vine pillars, fireflies, butterflies.
  - Clockwork Foundry (foundry, 20x13, hp x1): a conveyor that switches back three times; belt slats scroll the way pests walk. Molten-metal channels (lava: swimmers only) between the first and last pairs of belts, open floor in the middle. Turning gears, smokestacks, pistons, sparks, a clock-tower boiler house.
  - Wormhole Nebula (cosmos, 19x15, hp x0.8): pests loop the left half, dive into a black hole and come out a white hole on the right half. New sim feature: a waypoint [x, z, 'warp'] is a wormhole (counts as WARP_LEN = 1 tile, no tiles between; posAt returns a 4th value, the pest's size, so they shrink in and grow out). Floating moon-rock island, neon path, stardust pools, observatory, ringed planet, shooting stars.
  - Bot limits Dec 2026 (Normal, max hp multiplier the bot still wins, 2 of 3 seeds): Zigzag solo 0.79 / duo 1.17; Haunted 0.62 / 0.86; Sky 0.66 / 1.03; Temple 0.80 / 1.09; Foundry 0.86 / 1.12; Nebula 0.66 / 0.88. Ratios to Zigzag set the new maps' hp.
- Past games log on the Siege setup screen: coin games from /siege (both players' tabs, duo partner matched by lobby id), practice games on this device (localStorage siege.log, newest 60). New coin games also save /siege/<you>/<run>/stats { kills, dmg, lives, best, bestDmg, share } next to the run, separately from the reward so a missing rule can't block a payout.
- Artist music in Siege: one pill per different artist on the board (anyone's pets), stacked down the left edge between the top bar and the hotbar. Tap = play/pause (one artist at a time), double-tap = next song (also on the Brawl Pets pet viewer pill). Pills go when an artist's last pet is sold; music stops when you leave.
- Duo no longer freezes when one player switches tabs: a hidden tab keeps stepping the game on a Web Worker timer (not throttled like animation frames) and skips drawing. Closing the tab sends "left" with sendBeacon (Firebase ?x-http-method-override=PATCH), so the other player carries on solo straight away. "Keep playing solo" now only appears after 90 s of silence (a frozen phone or a crash).
- Meteor burst 45% -> 35% of the hit; Meteor and Toxic finish notes now state their percentages.
- Meteor finish looks: a little flaming rock streaks down, then a fireball, shockwave, embers, flame tongues, smoke and a glowing scorch mark. A crowd bursting at once (an Artist's beat) gets the full effect on the first 3, a lighter blast up to 7, then just embers and a thin ring each, so it never whites out.
- Toxic finish looks: poisoned pests get a pulsing green sheen (their own colours still show), a toxic-green health bar, a swirling green haze at their feet, a bobbing skull over them, and bubbles that rise and pop (60 at most on the board). It all fades as the poison runs out.
- Candy base damage 30 -> 25 (residue damage scales with it).
- Pet card 'How it works': every number for the pet's attack (per hit, per second, range, splash, armor), slow/residue/aura, its finish worked out from its own hit, size, upgrades, and Kaiju ability damage, at level 1 -> fully upgraded. Finish/size dropdowns no longer overflow on phones.
- Chopper (Rampage Kaiju) no longer gets 2% stronger every wave; Rampage itself is unchanged.
- Candy base damage 25 -> 20.
- 3D pets in Siege now wear their finish, like in Brawl Pets: texture gradient-mapped to the finish colours, finish shine, and a pulsing glow (Electric flickers, Rainbow cycles hues, Glitch flashes a corrupted texture). Materials are cached per pet+finish (512px textures) and one finishTick drives all glows.
- Electric chain redesigned (electricFx): a white-hot core in electric-blue glow that arches over the pests and re-strikes (3 jagged shapes flicker), a fork, a small flash and pale-gold sparks on landing, static crackle on the zapped pest; drawn on top of bodies. Budget: full for <=4 zaps in 350 ms, single arc up to 10, then a thin line. Electric Farm pings use it too.
- Nerfs: Tank attack rate 0.75 -> 0.675/s (0.9x); Meteor burst radius 0.9 -> 0.7 tiles (ring visual and card text match).
- Tank nerf: range 1.9 -> 1.615 (0.85x), dmg 8 -> 7.2 (0.9x), rate now 0.6375/s (0.85x of the original 0.75, replacing the 0.9x nerf).
- Mini: now +50% attack speed at normal cost (was 1.7x rate, 0.7x cost). Festive nerf: dmg 12 -> 9, rate 0.25 -> 0.1875 (both 0.75x).
- Tiny: +35% -> +30% attack speed. Titanic: +50% -> +45% damage (so Titanic Farms +45% cash per drop).
- Titanic cost 1.5x -> 1.4x.
- Farm sizes: drops per wave are the same for every size; the size boost goes into cash per drop (dmg x rate multiplier: Huge +25%, Tiny +30%, Titanic +45%, Mini +50%). Costs as for other pets.
- Titanic: +50% damage, cost 1.4x, no range bonus. Tiny: +25% attack speed. Farms follow (Titanic +50%, Tiny +25% cash per drop).
- Festive range 2.8 -> 2.1 (0.75x).
- Festive freeze 0.9 -> 0.675 s (0.75x).
- Boss leaks cost lives in proportion to the health left: ceil(60 x hp/max), at least 1 (was a flat 60).
- Reverted: boss leaks cost a flat 60 lives again.
- Bosses after wave 20 (waves 30, 40, 50) get 1.5x health (BOSS_LATE).
- Tank dmg 7.2 -> 6.48 (0.9x), rate 0.6375 -> 0.541875 (0.85x). Candy dmg 20 -> 24 (1.2x); syrup residue 2.5 -> 3 s.
- Bosses are no longer purple 'corrupted' pets: each boss is a pet the team owns (3D model only), with that copy's own finish and size (BP.teamPetSpecs; distinct pet+finish+size, seed-shuffled). Aura ring takes the finish colour (gold without one), boss health bar red, banner says e.g. 'Boss: Meteor Huge Captain Underpants Ice Cream Sandwich'.
- Olympians (Greek god x PvZ2 plant), 30 pets, kind 'olympian': no Siege role yet (they fall back to a brawler role by hash). Hybrid odds now split 4 ways: candy/fruit/plush/olympian 3/4.5/6/7.5/9% each; kaiju, artist and brawler shares unchanged.
- Olympians get their own Siege role (Olympian, ⚡, $800): big green peas, 10 dmg once a second, range 3.7 (single target). Every 8 s they call lightning on the biggest crowd within 5.8 tiles: 40 dmg to every pest (flyers too) within 1 tile, landing 0.35 s after a storm cloud and a golden Greek-key target ring appear. The strike grows with damage/size (dmg), attack speed (how often) and level (reach).
- Olympian sounds: pea = peashooter-style hollow cork pop (air puff + dropping pop + low thump); lightning call = crackles + rising two-note shimmer; strike = crack, sizzle, deep boom, two rolling thunder echoes and a golden chime.
- Olympian base cost 800 -> 1200.
- Tank cost 350 -> 525 (1.5x).
- Olympian base cost 1200 -> 1000.
- Wave 10 boss health x0.8 (BOSS_W10).
- Candy dmg 24 -> 21.6 (0.9x); syrup residue slow 15% -> 20%.
- Solo pest health 0.8x -> 0.37 x duo (0.777x base; was ~0.38x of duo's 2.1x).
- Solo pest health set to 0.75x base instead (SOLO_HP 0.75).
- Odds: kaiju 3/4.5/6/8/10% -> 2/3/4/5/6% (rarer than candy/fruit/plush/olympian at 3..9%); sins 0.5..2% -> 1/1.5/2/2.5/3%.
- Odds steepened toward rare classes (Common..Legendary): sin 1/2/3.5/5/7%, kaiju 2/3.5/6/9/12%, candy/fruit/plush/olympian 3/5/8/11/14% each, artist 10/14/16/16/15%, brawler 75/60.5/42.5/26/10%. Christmas 6/8/9/9/9% (was up to 15%) so it fits in the brawler share.
- Bosses after wave 20: health x1.5 -> x1.25 (BOSS_LATE).
- 2026-12-18: Summoner (plush) walker health/damage 36 -> 72 (2x buff).
- 2026-12-18: Summoner (plush) base cost 400 -> 600.
- 2026-12-18: New kinds Space Titan (17) and Gem Fossil (19): no Siege role yet (random brawler role, like Sins). Egg odds rebalanced: kaiju 1.5-9.5%, titan/gem 2-10.5%, candy-group 2.5-11%, artist 9-7%.
- 2026-12-18: New kind Disaster Jaeger (15): no Siege role yet (random brawler role). Odds: jaeger = kaiju 1.5-8.5%, titan/gem 2-9.5%, candy-group 2.5-10%, artist 8-7%.
- 2026-12-18: Summoner walkers drawn 2x bigger at every level (looks only).
- 2026-12-19: Gem Fossils get their own Siege role, Fossil (💎, $1400). Claws: 7.5 dmg, 2.4 swipes/s, range 2.6, every swipe hits every pest in a 70° cone toward the target. Crystal every 15 s (starts half charged): bursts under a ground pest within 1.6x range (tower's First/Last/Strong pick), 10 dmg + 0.7-tile knockback (not bosses) within 0.8 tiles; then stays on the path as a still walker with 80 hp (pests that touch it trade health); when it breaks or after 20 s it shatters for 40 to every pest within 1.4 tiles (flyers too, ignores armor). Crystal pop/hp/shards scale with damage upgrades, its timer with speed. Solo damage over 30 Hard waves, level 1: about 1.1-1.6x an Olympian and 0.7-0.95x a Kaiju; per coin between them. Claws are ~70% of its damage. Visuals: claw marks sweep the cone (alternating sides), crystal and shards in the pet's gem colour (GEM_COLOR). Sounds: claw whoosh+scrape, crystal crunch+glassy chord, shatter crash+tinkles.
- 2026-12-19: Fossil crystal reach 1.6x -> 1.85x range (4.2 -> 4.8 tiles at level 1).
- 2026-12-19: Fossil claws: cone 70 -> 50 degrees, dmg 7.5 -> 15, rate 2.4 -> 1.2 (same damage per second to one pest, fewer pests per swipe, armor blocks less).
- 2026-12-19: Fossil claw slashes now cut diagonally (tilted 0.75 rad about the swipe's forward axis, high to low, alternating) and last a bit longer; claw sound gets a short landing thud to match the slower, heavier swipes.
- 2026-12-19: Fossil claw slashes redone: three big tapered claw-mark sprites (canvas textures: gem-colour body, additive halo, white-hot core) fanned like a paw (left leans left, middle straight, right leans right), raking down over the target one after another; replaces the flat 3D arcs.
- 2026-12-19: Fossil crystal drawn 1.5x bigger (looks only).
- 2026-12-19: Fossil slashes alternate: a left slash tilted 45 degrees (\) left of the target, then its mirror (/) on the right (mirrored textures). Each is three equal parallel marks that draw in together, so it stays symmetrical.
- 2026-12-19: Fossil slash marks are full-width lines (short pointed ends, no fade) packed close (0.3 apart, just not touching); softer halo.
- 2026-12-19: Fossil slash line spacing and halo back to before (0.46 apart); full-length lines kept. Left/right slashes now sit just either side of the target so together they'd form a V that just misses touching.
- 2026-12-19: Practice games (no fee, no rewards) have unlimited cash: newGame({ infinite }) keeps every player's cash at INF_CASH (1e9) each tick, HUD shows $∞. Paid games unchanged.
- 2026-12-19: Fossil slashes rebuilt in 3D (no more camera-facing sprites): each mark is a tapered tube along a curve (glossy lit body in gem colour, additive glow shell, white-hot streak on the camera side), drawn in with drawRange and disposed after. The slash stands across the line of attack, leans back ~35 degrees, marks bow away from the Fossil; left (\)/right (/) slashes sit just either side of the target so their tips nearly meet.
- 2026-12-19: Boss leak scales with health left and is doubled: lives lost = ceil(60 x BOSS_LEAK(2) x hp/max), at least 1 (full 120, half 60, 10% 12). A boss leak floats '-N ❤️'.
- 2026-12-19: Sizes now scale boosts from Support/Artist (AURA_SIZE): Huge/Tiny x1.15, Titanic/Mini x1.3 on the +X% they give (on top of level). Size notes and How it works show it.
- 2026-12-19: AURA_SIZE -> Huge/Tiny x1.25, Titanic/Mini x1.5.
- 2026-12-19: Magma Ring pest health ×0.9 (map hp 0.95 → 0.855), hardest map.
- 2026-12-19: Kaiju damage ×1.1 (105 → 115.5).
- 2026-12-19: Kaiju place limit back to 3 (same as every pet).
- 2026-12-19: Kaiju damage now 1.2× the old 105 (115.5 → 126).
- 2026-12-19: Space Titans get their own Siege role, Titan (🪐, $1800). Main attack: a huge slow homing cosmic ball (2.6 tiles/s) that the pest absorbs: 170 dmg over 2.5s in 5 pulses (pierce, finishes each pulse), non-bosses held still. Black hole every 14s over its target (not on a spot another hole covers): 4s, sucks in non-boss pests within 1.3 tiles up to 10, bursts when time's up or 0.5s after it's full: 72 to held + nearby, held pests dropped 0.4–1.3 tiles back and dazed 0.6s. Range 4.4, rate 0.3. Solo Hard 10–30 blocks 77.5% (Fossil 67, Kaiju 83). Visuals: nebula ball with rings, moons and star trail; violet absorb aura; black hole with gold photon ring, tilted accretion disk, ground spiral, inflowing star dust, pests whirling round it; nebula burst with cosmic rays. New sounds: orb, absorb, drain, hole, suck, holeBoom, orbFizz.
- 2026-12-20: Sloth (Deadly Sin) gets its own Siege role, Sloth (🦥, $800). Main attack: a slow homing dream bubble (2.2 tiles/s, every 2s) that pops on its pest: 18 dmg, the pest sleeps 2s (bosses 0.4s) and takes 48 more in its dreams over 2s in 4 pulses (ignores armor); the pop hits pests within 0.8 tiles for 40% and makes them drowsy (35% slower for 1.2s). Prefers pests not already asleep. Passive sleepy aura: every pest within 2.2 tiles (+6%/level) is 25% slower (+4%/level, bosses half), stacks with other slows. Solo bench, Hard 10–30, % of pest health, level 1 / max: Sloth 11–13 / 44–56, Olympian 11–13 / 59–60 (before counting sleep and aura). Visuals: rainbow-film soap bubble with a sleeping moon and bubble trail; soapy pop with droplets and foam; sleeping pests turn night blue, nod, float Zzz's and wear a starry dream cloud; dream pulses rain stars; lavender mist aura with drifting motes and z's. New sounds: blow, bpop, lull, dream, bubFizz.
- 2026-12-20: Artillery nerf: range 5.5 -> 4.125 and rate 0.432 -> 0.324 (both x0.75).
- 2026-12-20: Summoner walker health/damage x1.2 (72 -> 86.4). Walkers in one group now spawn WALKER_GAP 0.6 x their drawn size apart (0.6-1.2 tiles, was 0.45) so the big ones don't walk inside each other.
- 2026-12-21: Sloth nerf against bosses: its bubble no longer stops them (was a 0.4s hold per bubble with no limit, so several Sloths nearly locked a boss in place). Bosses are now only slowed 15% for 1.2s, which doesn't stack, also when caught in a pop's splash (was 35%). Bubble and dream damage, the aura and everything against normal pests are unchanged.
- 2026-12-21: Space Titan black hole rate x0.75 (every 14s -> 18.7s) and Olympian lightning rate x0.8 (every 8s -> 10s), before levels and size. Damage and main attacks unchanged.
- 2026-12-21: Summoner walker health/damage 86.4 -> 100.8 (x1.4 of the original 72, was x1.2).
- 2026-12-21: Envy (Deadly Sin) gets its own Siege role, Envy (🐍, $800), and a 3D model. Main attack, like Emz's spray: every 2.2s a 60° cone of poison cloud rolls out (5 tiles/s) to range 3 + 0.4 tiles and hangs for 2s; 34 dmg to a pest that stays in it, in 5 pulses (ignores armor, finishes on each pulse, clouds stack). Passive envious aura: pests within 2.3 tiles (+6%/level) take 25% more damage from everything (+4%/level, 41% at max, bosses too; auras don't stack). Solo bench, Hard, % of wave health, level 1 (waves 8-22) / max (27-38): Envy 49 / 53, Sloth 43 / 34, Olympian 47 / 36, Fossil 55 / 57. Added to a 3-pet team at level 4: Envy 82, Sloth 78, Olympian 72, Fossil 89. Visuals: instanced shader puffs with a depth pre-pass, green stain, bubbles; emerald smoke aura with blinking slit eyes; an eye mark over pests in it. New sounds: spray, gas, envyMark.
- 2026-12-21: Summoner walker health/damage 100.8 -> 108 (x1.5 of the original 72, was x1.4).
- 2026-12-21: Summoner cost 600 -> 900, walker health/damage 108 -> 160, and each upgrade now x1.65 walker health (was x1.45 like other pets), because they fell off late: max level 477 -> 1186 per walker. Solo bench, Hard, % of wave health: level 1 33 -> 46; max at wave 25/32/38: 62/25/14 -> 103/60/34 (Envy 90/49/31).
- 2026-12-22: Festive nerf: range ×0.75 (2.1 → 1.575), damage ×0.7 (9 → 6.3), attack speed ×0.9 (0.1875 → 0.16875). Olympian nerf: peas and lightning both ×0.85 damage (10 → 8.5, 40 → 34) and ×0.85 rate (1 → 0.85/s, lightning every 10 → 11.8s).
- 2026-12-22: Envy nerf: cloud damage ×0.85 (34 → 28.9), attack speed ×0.9 (0.45 → 0.405/s, every 2.2 → 2.5s). Aura unchanged.
- 2026-12-22: Toxic poison fixes: its strength is cleared when it wears off (a weak hit used to bring an old strong poison back), and damage/kill credit stays with the pet whose poison is strongest (was whoever hit last). Also covers the Kaiju poison beam.
- 2026-12-22: Summoner walker health/damage ×1.2 (160 → 192) and a 5th upgrade, Summoners only (ROLES max: 5; $2070, 3 × 2348 hp every 7.5s), because they were weak late. Solo bench, Hard, % of wave health at wave 25/32/38, maxed: 102/59/34 → 105/102/70 (Kaiju 114/64/40, Titan 77/51/31, Envy 83/41/25).
- 2026-12-22: coin rates matched to egg prices: Alchemy 40 → 45, Gem Fossil 45 → 50, Space Titan 45 → 55, Jaeger 60 → 65 coins/day, from 9:00 PM Pacific on (config coins.perDayFrom: dated changes, so past earnings and towns don't change). Change rates by adding a dated line there, never by editing perDay.
- 2026-12-22: Greed (Deadly Sin) gets its own Siege role, Greed (💰, $800), and a 3D model. Main attack, like Griff's: every 1.5s 3 rows of coins (5/4/5 = 14, rows 4 ticks apart) fanned over 44°, 7.5 tiles/s, to range 3 + 0.4; each coin stops at the first pest it touches (radius 0.3, bosses 0.6), 90 dmg if all land (6.4 each, armor counts, flyers too). Passive golden aura: pests that die within 2.6 tiles (+6%/level) pay 50% more kill cash (+7.5%/level, 80% at max) to every player; auras don't stack. Finishes evened out for many small hits: Aqua 5% a coin, Toxic x2. Solo bench, Hard, % of wave health, level 1 (waves 8/12/20) / max (25/32/38): Greed 82/60/15, 54/24/14; Olympian 72/46/12, 51/23/13; Envy 90/67/17, 83/41/25; Sloth 84/71/23, 59/30/19. Boss alone, wave 10 lvl 1 / wave 30 max: Greed 35/31, Olympian 21/14, Sloth 69/49, Fossil 46/33, Kaiju 51/34. Extra cash in a 3-4 pet team (measured with +10%/level): ~27 at wave 6, ~100 at 18, ~290 at 30 (Farm 90/157/214).
- 2026-12-22: Disaster Jaegers get their own Siege role, Jaeger (🤖, $1900, up to 3 per game). Main attack: every 2s 4 homing missiles (4 ticks apart, 6.5 tiles/s), each at a random pest in range 4.4 (all different while there are enough), 69 dmg a salvo split evenly, single target, armor counts, flyers too; if its pest dies a missile turns to the nearest within 2.5 tiles. Chain Sabre every 8s: 0.3s slide-out, then a 200° sweep to 2.6 tiles, 74 to each pest once, ignores armor. Toxic is ×0.6 on them (it was worth more than any other finish). Each has an owner-activated disaster like Kaiju (cd 40-60s, D = half a salvo; numbers in STORM/stormStep and ST): Avalanche, Whiteout, Eye of the Storm, Bone Dry, Magnitude 9, Flash Flood, Hail Mary, Heat Dome, Landslide (rock wall), Desert Fury (pests walk backwards), Supercell, Twister, Tsunami, Eruption, Wildfire. Lasting ones live in g.storms. Looks are in jaeger.js, sounds in sfx.js (j_<ability>). Solo bench with abilities, Hard, average (lvl 1 w20 / max w30 / max w38 / with an Envy and an Olympian w36): Jaeger 64/100/75/74, Kaiju 57/82/59/78 ($12730 maxed vs $13400).
- 2026-12-22: Living Toys get their own Siege role, Toy (🪀, $550, up to 3 per game; they had a random brawler role before). Main attack: one big yo-yo at a time, thrown in a straight line at the target, out to range 3.1 + 0.4 and back in 1s (faster when attacking faster), 0.62 throws/s, 6 dmg to every pest it touches each way (radius 0.42, bosses 0.75), armor counts, flyers too. Every 7s a building brick onto a random open path spot in range, up to 3 lying around (4 at level 2, 5 at level 4), kept between waves: each ground pest that steps on it takes 12, ignoring armor, and knocks off one of 8 studs (a boss: 3 hits, 3 studs). Doesn't block. Looks in toy.js. Solo bench, Hard, % of wave health (lvl 1 w8/12/20, max w25/32/38, lone boss w10/w30): Toy 84/55/13, 52/25/15, 13/11; Candy ($425) 76/48/11, 40/19/11, 13/11; Greed ($800) 82/60/15, 54/24/14, 34/32.
- 2026-12-22: Alchemist Creations get their own Siege role, Alchemist (⚗️, $750, up to 3 per game; they had a random brawler role before). Main attack, Equivalent Exchange: a homing gold orb, 0.9/s, range 3.4, 12 dmg + 12% of the health the pest has left (+2% per level, x size damage), ignoring armor; bosses lose 2% of that share. Mutagen: every 6s syringes inject up to 4 pests (+1 per 2 levels) in the thickest crowds; an injected pest explodes 5 ticks after it dies, whoever killed it, for 50% (+3% per level) of its max health within 1.1 tiles, ignoring armor (a boss: 10% of that), so crowds chain. Toxic at 0.6. Looks in alchemy.js. Solo bench, Hard, % of wave health (lvl 1 w8/12/20, max w25/32/38, lone boss w10/w30): Alchemist 76/46/15, 45/26/19, 27/36; Greed ($800) 82/60/15, 54/24/14, 34/32. With a Marksman and an Artillery (w12, w18 at level 2, w34 max): none 49/31/15, Toy 88/65/35, Greed 88/67/34, Alchemist 96/73/37, Envy 98/78/51.
- 2026-12-22: Alchemist's Mutagen explosion 50% (+3% per level) -> 30% (+2% per level) of the dead pest's max health. Three maxed on First were clearing late waves alone by chaining (Hard, 3 maps x 2 seeds, lives lost at w38: 30 -> 190; three Envys 168). On Strongest, how it's usually played, almost nothing changes (three at w38: 228 -> 228; one with a Marksman and an Artillery, max, w34: 185 -> 192).
- 2026-12-22: Patients get their own Siege role, Patient (🧪, $450, up to 3 of each per game; they had a random brawler role before). 2s after placing and every 20s after that, a Patient turns into a random tower on the map (g.rnd, every non-Patient tower of any player, repeats fine) at its OWN level, size and finish (the copied tower's size and finish never carry over); its looks never change. spec keeps home: 'Patient' while spec.role is the current form. Prices and max level stay Patient. Towers over $500 are copied at (500/cost)^0.75 damage (Alchemist 74%, Kaiju 35%), or one Kaiju plus Patients would be many cheap Kaijus. They copy attacks and auras only, never a Kaiju's or Jaeger's ability button. With nothing to copy: 9 dmg, 1/s, range 3. Looks in patient.js. Bench (Hard, 2 maps x 3 seeds, lives lost at w14 lvl 1 / w24 lvl 3 / w36 max), Marksman + Artillery + Candy + Envy: alone 21/74/171, + Toy 12/54/137, + Patient 14/56/150. One Kaiju: alone 12/61/150, + 3 Toys 1/28/101, + 3 Patients 4/17/85.
- 2026-12-22: Patient $450 -> $750, turns every 30s instead of 20s (asked for). Copy strength unchanged (full up to $500, then weaker).
- 2026-12-22: Alchemist's Mutagen cut again, percent and rate together: explosion 30% (+2% per level) -> 20% (+1%), every 6s -> 10s (6.8s maxed). In a full team (Marksman + Artillery + Candy + Envy + one more; Hard, 2 maps x 3 seeds; lives lost w14 lvl 1 / w24 lvl 3 / w36 max) the Alchemist was at 0/1/27 against Greed 14/56/141 and a second Envy 10/50/124; now 5/34/110 on First, 38/124 (w24/w36) on Strongest. Percent only at 15%: 3/30/93; rate only at 12s: 6/33/105. Bench new roles in a full team, not just solo.
- 2026-12-22: Prismatic Beasts get their own Siege role, Prism (🔷, $1300, up to 3 per game; they had a random brawler role before). Light Refraction: 0.6 bolts/s, range 4.2, 13 dmg, ignores armor, 4 hits (+1 per level), each jump to the nearest pest within 2.6 not hit yet (else back to one it has), 12% less per bounce. Prismatic Orb: every 14s a mirror ball floats to the path and up it for 7s, a 3.5 dmg laser at a random pest within 2 tiles every 4 ticks. Looks in prism.js. Solo bench, Hard, 3 maps x 2 seeds, % of wave health (lvl 1 w12/20, max w32/38, lone boss w10/w30): Prism 84/20/39/22, 37/23; Fossil ($1400) 71/22/48/30, 47/35; Olympian ($1000) 46/12/23/13, 23/20. As fifth in a full team (Marksman, Artillery, Candy, Envy), lives lost w14/w24/w36: Prism 6/42/109, Fossil 4/38/110, Olympian 10/58/159, Titan 3/32/91; three maxed at w38: Prism 131, Fossil 134.
- 2026-12-22: fixed twinkle() drawing white squares until a Greed was in the game (its star texture wasn't made yet); hit Toys, Alchemists and Patients.
- 2026-12-25: Summoner (plush) nerfed to 0.8x, and walkers come half as often but twice as strong: walker health/damage 192 → 307.2, one group every 12 → 24s. Bench, Hard, solo % at level 1 w8/12/20, max w25/32/38: before 109/57/16/105/101/71, now 99/49/13/105/96/61 (plain 0.8x at the old rate: 99/46/13/103/94/57). Fifth in a full team, lives lost w14/w24/w36: 1/26/17 → 5/30/38.
- 2026-12-25: Kaiju damage ×1.25 (126 → 157.5), abilities included. Same bench: 93/93/34/110/64/42 → 93/96/41/109/76/52; team 2/32/84 → 0/22/71.
- 2026-12-25: leaving a coin game (or closing the tab) before the first wave starts gives the whole entry fee back. Saved as a normal end: won false, waves 0, coins = fee; shown in Past games as "Left before wave 1 · coins back" and not counted in the win rate.
- 2026-12-25: Summoner (plush) walker health/damage ×0.8 (307.2 → 245.76) and cost ×1.2 (900 → 1080; upgrades follow, maxed total 8100 → 9720). Bench as above: solo 99/49/13/105/96/61 → 87/39/11/104/82/49; fifth in a full team 5/30/38 → 8/38/61.
- 2026-12-25: Alchemist cost 750 → 1000, and both health shares are now capped, because percent damage outgrew every other pet late. Equivalent Exchange's share: at most 14 a hit (62 maxed); Mutagen: at most 12 per pest per blast (53 maxed); caps grow ×1.45 per level and with size and boosts. The problem was stacking: 3 maxed in a full team lost 0/5 lives at w36/w40 (Hard), now 88/164 (Greed 101/190, Olympian 116/227, Envy 63/162, Prism 60/136). One in a full team w14/w24/w36: 7/37/102 → 9/49/135 (Strongest w24/w36: 37/136 → 57/166). Bench three of a pet in a team too, not just one.
- 2026-12-25: Olympian peas ×1.5 damage (8.5 → 12.75), lightning ×0.75 damage (34 → 25.5); cost and rates unchanged. About even overall. Hard, old → new: fifth in a full team w14/w24/w36 10/58/159 → 9/55/157 (Strongest 10/60/164 → 11/61/167), three maxed w36/w40 116/227 → 109/221; solo lvl 1 w8/12/20 70/46/12 → 75/46/12, max w25/32/38 52/23/13 → 49/21/12.
