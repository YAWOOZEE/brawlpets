# Brawl Pets

A co-op pet-hatching boss game, powered by our real Brawl Stars ranked games.

- **Live site:** https://yawoozee.github.io/brawlpets/
- **Game data:** read from the stats site's public `battles.json`. This site never calls the Brawl Stars API.

## How it works

1. Every 15 minutes (except 12am–7am Pacific, when it pauses), `.github/workflows/update.yml` runs `engine/engine.py`.
2. The engine copies any new games into `docs/state/games.json`. That's our own permanent copy, so stats-site resets don't matter.
3. It then advances the boss chain and writes `docs/state/game.json`. That file holds every boss, every hit and every egg, including what's inside each egg.
4. The site (`docs/`) is plain static HTML/CSS/JS. Pets are AI-generated images shown on a 3D-feeling pedestal (tilt, bob, shadow). Bosses use Brawlify portraits.
   - Each device remembers the last game it showed, so it can replay new games as attacks.
   - It also remembers which player you are and which eggs you've opened.

### Bosses

When a boss dies or escapes, the next one is picked right away. Its timer starts with your next ranked game.

| Type | Chance | Who | Strength from | Eggs |
|---|---|---|---|---|
| Rival | 50% | An enemy brawler we've faced 5+ times | How often it beat us, adjusted for small samples | 1 |
| Random | 30% | A past random teammate (shown with their most-played brawler) | Their average grade with us | 1 |
| Rival Team | 20% | 3 rivals (frequent ones more likely), 25% more HP than a single boss of the same tier | Their average strength, +1 tier | 3 |

- **Tier from strength:** strength is ranked against the other candidates; bottom 20% = Common, then Rare, Epic, Mythic, top 20% = Legendary.
- **Random swing:** there's a 35% chance the tier moves one step up or down, so any type can be easy or hard.
- **No repeats:** the same boss can't come back within 6 bosses.
- **HP:** 5 / 7 / 9.25 / 11.75 / 14.25 average games of damage (Common to Legendary). Every boss runs on a 72-hour (3-day) timer, except rival teams, which get 84 hours (3.5 days).

### Damage

Each game, all three of us (you two plus the random) attack.

- **By grade:** S 1.5 (a critical hit, then ×1.8), A 1.3, B 1.0, C 0.75, D 0.5.
- **By exact score:** plus or minus a bit for the exact grade number.
- **By result:** wins ×1.4, draws ×1.15, losses ×1.
- **Floor:** every player always deals at least 0.35, so every game chips.
- **Scale:** everything is scaled so that an average past game deals 1,000 damage.

### Difficulty (simulated on our real games)

| Scenario | Bosses beaten | Avg kill |
|---|---|---|
| Our real history | 5/5 | 46 games |
| Real pace (~34 games/day, real days reshuffled) | 99.6% | 1.1 days |
| ~20 games/day | **90.7%** | 1.9 days |
| ~20/day with 1 day in 5 off | 76% | 1.9 days |

Rerun it after changing the config:

```bash
python3 engine/simulate.py
```

### Eggs and pets

- **Both of you get every egg,** but each egg holds a different pet for each player.
- **Limited-time event pets** (`eggs.events` in the config): 10 Christmas pets drop only during Dec 6 to Dec 25, 2026 (Pacific). Chance per egg rises with egg tier: 6% Common, 8% Rare, 10% Epic, 12.5% Mythic, 15% Legendary (taken from the brawler share). 10% of rival and rival-team bosses spawned during the event are Christmas bosses: same HP and egg count, but every egg is a Christmas egg with a guaranteed Christmas pet. Christmas eggs (from these bosses and the Christmas Day gift) get Mythic-egg odds for finishes and sizes. Each of you also gets 2 Christmas eggs on Christmas Day (7am Pacific), and Christmas eggs are half price in the shop (`sale`) until the event ends. A Christmas boss still standing then goes back to normal eggs. Pets neither of you has yet are 5× as likely; repeats still happen. Simulated: ~31 Christmas pets between you (usually 22 to 41), 99% to get all 10. Egg art: `docs/art/eggs/christmas.png` (drawn candy-cane egg until then).
- **Sizes:** Huge 8%, Tiny 6% (0.6× size), Titanic 2%, Mini 1% (0.25× size) from Common eggs, multiplied by the tier boost below.
- **Fusing** (Pets → 🧬 Fuse, or the pet's own page): 2 of the same pet with the same finish and size fuse into one: normal → Huge, Huge → Titanic, Tiny → Mini. The finish stays. Pets in an open trade offer can't be fused. Fusions are saved in the database at `/fusions` (needs the current `firebase-rules.json`), and the fused pet can be traded like any other.
- **Bonus eggs** (settings in `bonusEggs` in the config), each for both of you:
  - A Common egg every day, from 7am Pacific.
  - A Common pity egg when a boss escapes.
  - Season-end eggs for the rank you finish a ranked season on: Diamond 1 Mythic, Mythic I 2 Mythic, Mythic II 1 Legendary + 1 Mythic, Mythic III 2 Legendary, Legendary and up 3 Legendary. The stats site saves the last rank it saw each season in its `ranked.json`.
- **Egg tier = boss tier.** Pets are rolled when the egg drops and saved, so changing the config later never changes them.
- **Pet types:** a fixed roster in `docs/roster.json` (126 pets).
  - 111 brawler × animal hybrids (one per brawler; each drops once its art is in).
  - 60 artist pets, 2 per artist: 10% chance from Common eggs, rising to 30% from Legendary. Each artist pet plays that artist's SoundCloud embed.
  - 16 kaiju hybrids (a kaiju fused with a One Piece character), rarer than artist pets: 3% from Common eggs, rising to 10% from Legendary. All 16 are equally likely; Gear 5 Luffy SpaceGodzilla gets a special ULTRA tag. Kaiju only drop once their art is in `docs/art/pets`; until then those rolls give brawler pets.
  - Within its half, the pet is picked evenly.
- **Variants** (drawn in code over the same image, no extra art):
  - Frost: icy tint, ice pedestal, snow falling in front of and behind the pet. Rainbow: hue cycle plus a rainbow layer. Cosmic: nebula tint, stars inside the pet, a ring with two orbs orbiting it. Shadow: violet void glow with embers. Glitch: chromatic split + scanlines. Aqua: sea-blue tint with moving light caustics, a rippling water pedestal, bubbles rising in front of and behind the pet. Electric: charged blue tint that surges, a crackling ring, lightning bolts flashing around the pet. Meteor (very rare): molten fiery pet with heat waves, fireballs streaking past, embers and a lava pedestal with shockwaves. Toxic (rarest): radioactive green pet with glowing drips, fumes and sparks rising, and a bubbling toxic puddle.
  - Huge: bigger with an aura. Tiny: half the normal size. Titanic: biggest, gold pedestal, aura and crown.
  - Finishes, at most one per pet: Frost 9.75%, Rainbow 6.75%, Aqua 6.5%, Cosmic 6%, Shadow 6%, Electric 4.5%, Glitch 4.5%, Meteor 3%, Toxic 1.5% (48.5% total). (Frost and Cosmic replaced Shiny and Golden; old pets were renamed.)
  - Sizes, at most one per pet: Huge 8%, Tiny 6%, Titanic 2%.
  - All variant odds are multiplied by 1.0 / 1.1 / 1.25 / 1.4 / 1.6 for Common through Legendary eggs.
  - A finish and a size can stack, for example a Rainbow Titanic.
- **Your partner's pets** show as eggs until they hatch them. Hatches are shared through a free Firebase database (`sync.url` in the config). Without it, their eggs always stay hidden. Setup: `SYNC_SETUP.md`.
- **Trading:** the 🔁 Trades button on the Pets tab lets you swap hatched pets, give gifts or ask for a pet. Offers live in the same Firebase database (`/trades`), and both phones replay accepted trades to work out who owns what. Turning it on needs the trade rules from `firebase-rules.json` published once (see `SYNC_SETUP.md`).

## Editing

- **`docs/config.json`:** every number above (odds, HP, timer, boss mix, damage). Each value has a `_...Help` note next to it.
- **`engine/make_roster.py`:** the pet roster (brawler + animal + look, artist looks and animals), song links, and the image prompts. Rerun `python3 engine/make_roster.py` after editing; it rewrites `docs/roster.json` and `PET_PROMPTS.md`. Don't rename pets that have already dropped.
- **Art:** see `PET_PROMPTS.md`.
  - Pet images: `docs/art/pets/<id>.png` (transparent PNG, e.g. `docs/art/pets/stu-cheetah.png`).
  - Egg images: `docs/art/eggs/<tier>.png` (`common`, `rare`, `epic`, `mythic`, `legendary`).
  - After adding art, run `bash shrink-art.sh`: it caps pets at 640px, eggs at 400px, and makes 240px thumbnails in `docs/art/pets/sm/` for the grids.
  - Missing images show a silhouette (pets) or a drawn egg, so the site never breaks. A pet only drops once its art is in `docs/art/pets`.

### Commands

Run the engine locally against a file:

```bash
python3 engine/engine.py --file ../brawl-ranked/docs/battles.json
```

Rebuild the whole boss chain from every game. This rerolls all eggs, so only use it before anyone has hatched:

```bash
python3 engine/engine.py --rebuild
```

## 3D models (Meshy)

Opening a pet shows a 3D model you can spin, if `docs/art/models/<pet id>.glb` exists. Otherwise it shows the flat
art like before. Variants tint the model, and sizes, glows and particles work the same as on the flat art.
`engine/meshy.py` makes the models from the pet art with Meshy's image-to-3D API. It needs a Pro plan or higher and
costs about 30 credits per pet.

1. Make an API key at https://www.meshy.ai/developers/keys and save it (never in this repo):
   `mkdir -p ~/.config/meshy && pbpaste > ~/.config/meshy/key` (with the key copied).
2. `python3 engine/meshy.py --dry-run` shows which pets it would do and the cost.
3. `python3 engine/meshy.py --limit 3` makes 3 (pets you own come first). `--ids a,b` picks pets, `--all` does every
   pet without a model, and `--redo id` remakes one. It asks before spending credits.
4. Commit `docs/art/models` and push.

It asks Meshy for about 30,000 triangles and shrinks the textures, so a model is a few MB. Models made on the
meshy.ai website are usually millions of triangles (70+ MB). Remesh them there to about 30,000 first, then
`python3 engine/meshy.py --import ~/Downloads/model.glb --id <pet id>`.

## Paw Coins and the egg shop

- **Earning:** each of you equips up to 3 pets (Pets tab, or open a pet and tap ⚡ Equip). Equipped pets earn coins
  every second; a pet only earns while you own it, so trading or fusing it stops its earnings.
- **Rates (coins a day):** Brawler 10, Artist 20, Christmas 25, Kaiju 60, ULTRA kaiju 100, times the pet's multiplier.
  - Finishes: Frost 1.5, Rainbow and Aqua 2, Cosmic and Shadow 2.25, Electric and Glitch 2.75, Meteor 3.5, Toxic 5.
  - Sizes: Huge 2, Tiny 2.5, Titanic 6, Mini 10.
  - A pet with a finish and a size adds the two (a Toxic Titanic is 5 + 6 = 11x). Plain pets are 1x.
- **Shop (Eggs tab):** Common 100, Rare 150, Epic 225, Mythic 325, Legendary 450, Christmas 700 (event only),
  Artist 700, Kaiju 1,500. Every egg bought is an egg for **both** of you; the buyer pays. Tier eggs roll like boss
  eggs of that tier. Artist, Kaiju and Christmas eggs always give that kind of pet, with Epic-egg variant odds.
- **Balance:** everyone starts with 150. Nothing about balances is stored; both phones work it out from the saved equips
  (`/equip`) and purchases (`/buys`) in the database, like trades and fusions.
- **Calibration:** your best 3 pets made about 140 and 175 a day when this started, so about one Rare egg a day. Change
  any of it in `docs/config.json` under `coins`.
- **Daily eggs ended** on Dec 7, 2026 (`bonusEggs.dailyUntil`); coins replaced them.
- **Database rules:** the shop needs the `equip` and `buys` sections of `firebase-rules.json` published (same as fusing).

## Pet Safari

A walking game for phones (`docs/safari.html`, 🧭 tab). The real map around you has wild pets on it; the place decides who shows up.

- **Catching**: flick treats when the pet's ring glows. No luck involved. Everything caught waits in your bag; you keep **two a day**. The rest stay in the bag for another day until you keep or sell them (6 coins each, the first 10 sold a day pay).
- **Giants** appear for 3 hours at a time. Get within 180 m of one (catching needs 60) and beat it (3v1) for a chance to befriend it.
- **Battles**: 3v3 against the other player's team, or live over the same lobbies Pet Siege uses.
- **Team-ups**: both players fight one Mega Giant together, live, from anywhere (`raid.js` + `raidfight.js`). A new one every day, or team up on a giant you're standing at. If someone drops, their pets fight on. Saved as a giant battle with `n: 2`.
- **Walking**: your buddy finds a pet every 400 m, and counts distance covered while the page was closed the next time you open it.
- Both players see the same wild pets with nothing sent: they are worked out from the map, the time and `safari.seed`.
- **Location never goes into the database.** Map tiles come from [OpenFreeMap](https://openfreemap.org), which sees which map squares are loaded.

Settings are in `docs/config.json` under `safari`. Files: `world.js` (what lives where), `catch.js`, `battle.js` + `fight.js`, `rules.js` (what is saved). Test with `node engine/safari_test.js`.
Changing `safari.coins` changes coins already won, so add to it rather than editing old amounts.

The site can be installed: on iPhone open it in Safari, Share, Add to Home Screen; on Android, menu, Install app.

## Together in the valley

When you're both in the same Pet Valley you see each other walk around, go into the same rooms and play in the same Casino (`docs/valley/live.js`, and the `LIVE` part of `valley.js`).

- Both phones share one small note a day in the database under `siegelobby` (map `lounge`), which the published rules already allow. Each phone only writes where it is and what it's doing; coins and buildings never go through it.
- Moves are sent up to 4 times a second while you're both in the same valley, otherwise about every 12 seconds. Someone who vanishes without saying so is dropped after 40 seconds.

## The Casino

A Pet Valley building (Town Hall 4) you walk into: slots, blackjack, roulette, video poker, baccarat, craps, a big wheel, pet races, plinko, a rocket, bone dig and higher or lower, all for Paw Coins. Higher levels raise the bet limit (`valley.buildings.casino.bets`).

- Files in `docs/valley/`: `casino-rules.js` (the odds), `casino.js` + `casino.css` (the tables), `casino-room.js` (the room), `ledger.js` (the money).
- Together (`casino-live.js`): blackjack, roulette, baccarat, craps, the wheel, races and the rocket are shared when you're both at that table in the same room. One phone draws the result and sends it; each phone settles only its own bets with its own coins. The other games can be watched.
- Every game pays back 94 to 99% over time. Check with `node engine/casino_test.js` after changing any odds. Changing odds never touches coins already won or lost.
- Bets and wins are written down on the phone before anything spins, then saved as one event per game when you leave the table.

## Updating the database rules

`python3 engine/push_rules.py` uploads `firebase-rules.json` to the database (shows the changes and asks first; `--check`
only compares). It uses the database secret in `~/.config/firebase/brawlpets-secret`, never in this repo. Pasting the
file into Firebase console > Realtime Database > Rules still works too.
