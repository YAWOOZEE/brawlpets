#!/usr/bin/env python3
"""Builds the fixed pet roster (docs/roster.json) and the image prompts (PET_PROMPTS.md).
Edit the tables below, then run:  python3 engine/make_roster.py
Already-dropped eggs keep their pet id, so don't rename ids of pets that may have hatched."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MASTER = ("Cute chibi creature, a hybrid pet for a mobile collecting game. Polished stylized 3D render, like a "
          "high-end mobile pet game: soft rounded shapes, big glossy eyes, smooth clay-like materials with subtle "
          "subsurface glow, rich saturated colors. Soft studio lighting with a gentle rim light. Front 3/4 view, full "
          "body visible, standing, centered in a square frame with a little empty space around it. TRANSPARENT "
          "background, no ground, no shadow on the floor. No text, no words, no letters, no watermark "
          "(simple graphic symbols on clothing are fine).")
ARTIST_NOTE = ("This is a fun character INSPIRED by a musician's style only: use the hair, colors, outfit and "
               "symbol described. It must not resemble any real person; the face is the animal's cute face.")

# (brawler id offset, brawler name, animal, look). Favoring the brawlers we actually play.
BRAWLERS = [
 (43, "Edgar", "black cat", "emo teen look: messy black hair swoop over one eye, long flowing pink-red scarf, black hoodie"),
 (69, "Hank", "goldfish", "wears a round glass diving-helmet bubble full of water, orange-and-teal diving suit, chunky little metal boots"),
 (50, "Griff", "raccoon", "greedy shopkeeper: little green bowler hat, green vest, grey mustache, gold coins spilling from its paws"),
 (38, "Surge", "electric eel", "head topped with a glowing blue soda-can dome, pink-and-blue robot armor pieces, crackling electric sparks"),
 (45, "Stu", "cheetah", "stunt racer: red-and-white crash helmet with a dark visor, racing number decal, small rocket-wheel boosters with flame trails"),
 (75, "Mico", "ring-tailed lemur", "rock-star monkey vibe: huge headphones, purple vest, holding a microphone, mischievous grin"),
 (64, "Gray", "penguin", "mime: white face paint, black beret, black-and-white striped shirt, red scarf, fancy walking cane"),
 (109, "Cosmo", "owl", "stargazer robot: one big telescope eye lens glowing purple with tiny stars inside, sleek grey space-armor plates"),
 (31, "Mr. P", "walrus", "grumpy hotel bellhop: red bellhop cap with gold band, red jacket with gold buttons, carrying a small suitcase"),
 (71, "Doug", "dachshund", "hot-dog themed: body tucked in a soft bun with a yellow mustard squiggle on top, tiny white chef apron"),
 (41, "Lou", "polar bear cub", "snow-cone themed: a melting pink-and-blue snow cone on its head, icy sparkles, holding a little cone"),
 (47, "Squeak", "axolotl", "squishy light-blue goo-blob texture, sticky slime drips, holding a tiny round goo bomb"),
 (20, "Frank", "grizzly bear", "Frankenstein-style roadie: grey-green fur tint, flat-top black hair, metal neck bolts, giant toy hammer"),
 (2, "Bull", "bison", "tough biker: black leather vest, short red mohawk, gold nose ring, chunky toy blaster"),
 (35, "Gale", "snowy owl", "kindly old janitor: bushy grey mustache, blue beanie, red scarf, holding a snowflake-blowing fan machine"),
 (22, "Tick", "armadillo", "little robot: head shaped like a round red-and-black mine with a fuse, one big glowing eye, tiny metal claws"),
 (73, "Chuck", "ferret", "ghost train conductor: red conductor cap, see-through glowing blue ghost tail, holding a little railway signpost"),
 (67, "Willow", "frog", "lake witch: green-and-purple witch hood, glowing yellow eyes, magic staff topped with a lily pad"),
 (39, "Colette", "bunny", "super-fan: pink hair in two buns, round glasses, oversized pink sweater, clutching a scrapbook"),
 (3, "Brock", "otter", "cool beach vibe: black sunglasses, orange jacket, toy rocket launcher on its shoulder"),
 (103, "Najia", "sphinx cat", "Egyptian style: purple headscarf with a golden sphinx-cat headpiece and a green gem, gold jewelry"),
 (23, "Leon", "chameleon", "green dinosaur hoodie with orange spikes, holding a swirly lollipop, half of its body shimmering invisible"),
 (81, "Lily", "fennec fox", "thorny flower assassin: purple flower-petal hood, green vines, tiny thorn dagger"),
 (59, "Otis", "octopus", "sea-creature painter: glass dome helmet, purple and pink, holding a paintbrush, colorful paint splashes"),
 (12, "Crow", "raven chick", "assassin bird: black cape, spiky green crest, glowing toxic-green daggers"),
 (102, "Sirius", "lion cub", "sun-themed: glowing golden sun-ray mane, bright yellow face, mischievous red eyes, blue tunic"),
 (17, "Tara", "lynx", "mystic: purple turban with a gold gem, black eye patch, tarot cards floating around"),
 (63, "Chester", "lemur", "jester: red-and-yellow jester hat with bells, playful grin, juggling colorful candies"),
 (19, "Penny", "parrot", "pirate: red bandana and pirate hat, little gold coin bag, tiny toy cannon"),
 (40, "Amber", "red panda", "fire dancer: wild flame-red hair, holding a glowing torch, little fire sparks"),
 (101, "Glowy", "anglerfish", "glowing plant monster: big pink plant-mouth hood, glowing yellow lantern orbs on stalks, tiny round goggles"),
 (46, "Belle", "wolf", "wild-west bounty hunter: brown cowboy hat, long ginger hair, sheriff star badge, toy rifle"),
 (1, "Colt", "pony", "cowboy: red pompadour hair, blue jacket, twin toy revolvers"),
 (11, "Mortis", "bat", "vampire undertaker: tall black top hat, purple cape, little shovel"),
 (42, "Byron", "tortoise", "old-fashioned snake-oil doctor: top hat, curled mustache, brown coat, glowing green potion syringe"),
 (56, "Eve", "hen", "alien mom: green tint, two little antennae, pink outfit, sitting on a nest of glowing eggs"),
 (89, "Meeple", "hamster", "board-game piece: white rounded meeple-shaped body, black hood, purple sign-shaped hat, pink foam finger"),
 (18, "Darryl", "hermit crab", "robot pirate: a wooden barrel as its shell, pirate captain hat, twin toy blasters"),
 (5, "Spike", "hedgehog", "cactus: green cactus-like spines, a pink flower on its head, big happy smile"),
 (96, "Trunk", "anteater", "ant soldier: red-brown ant helmet with antennae, leaf shield"),
 (84, "Moe", "mole", "miner rat: helmet with a drill on top, goggles, purple overalls"),
 (104, "Damian", "cockatoo", "glam-rock knight: silver knight helmet, black-and-white face paint stripes, red lightning collar, holding a microphone"),
 (28, "Sandy", "sloth", "sleepy sandman: purple sleeping cap, starry pajama poncho, golden sand sparkles, eyes half closed"),
 (61, "Gus", "puppy", "friendly ghost kid: soft pale-blue ghostly glow, backward cap, holding a floating balloon"),
 (52, "Meg", "pug", "pilot sitting in a chunky pink-and-blue robot mech suit, pink hair"),
 (0, "Shelly", "shiba inu", "purple bandana, ponytail, purple jacket, toy shotgun"),
 (10, "El Primo", "gorilla", "luchador: blue-and-gold wrestling mask, red cape, shiny championship belt"),
 (13, "Poco", "chihuahua", "mariachi: giant sombrero, skull face paint, small guitar"),
 (8, "Nita", "bear cub", "young hunter: bear-skin hood with ears, red tunic, feather in its hair"),
 (54, "Fang", "tiger", "kung-fu star: spiky blond hair, red headband, black tracksuit with yellow stripe, flying sneaker kick pose"),
 (16, "Pam", "hippo", "scrap mechanic mom: curly purple hair, headband, tool belt, big toy scrap-gun"),
 (30, "Emz", "skunk", "influencer: purple side-swept hair, green-and-purple outfit, hairspray can"),
 (49, "Buzz", "crocodile", "lifeguard: orange dino hoodie, red lifebuoy ring around its waist, whistle"),
 (37, "Sprout", "turtle", "garden robot: glass dome on its head with a little sprout inside, green-and-grey shell"),
 (15, "Piper", "swan", "elegant lady: pastel pink parasol, sun hat with a bow, frilly dress"),
 (29, "Bea", "bumblebee", "beekeeper girl: yellow-black striped hoodie, antenna headband, honey jar"),
 (7, "Jessie", "beaver", "young engineer: orange ponytail, goggles on forehead, blue overalls, big wrench"),
 (25, "Carl", "badger", "geologist robot: mining helmet with a lamp, pickaxe"),
 (26, "Bibi", "kitten", "baseball punk: pink-and-black outfit, backward cap, bubblegum bubble, baseball bat"),
 (32, "Max", "hare", "speedster: spiky yellow hair, red headband, energy-drink can, motion streaks"),
 (60, "Sam", "rhino", "street brawler: grey beanie, beard, giant orange knuckle busters"),
 (85, "Kenji", "tanuki", "sushi-chef samurai: red headband, white chef jacket, toy katana"),
 (65, "Mandy", "flamingo", "candy queen: candy crown, pink-and-red gown, swirl lollipop"),
 (70, "Cordelius", "fawn", "mushroom wizard: red mushroom cap with white spots, purple cloak"),
 (57, "Janet", "hummingbird", "pop star: pink pigtails, headphones, microphone, sparkly jacket"),
 (4, "Rico", "pufferfish", "bouncy robot: shiny blue metal body, pink lights, toy blaster"),
]

# key: (name, look, song, [two animals]). Looks are style-inspired only.
ARTISTS = {
 "sofaygo": ("SoFaygo", "long bright pink dreads, black outfit with a white four-point sparkle symbol on the shirt, silver chain", "https://soundcloud.com/imsofaygo/off-the-map", ["cat", "bunny"]),
 "ninevicious": ("Nine Vicious", "spiky black hair, black-and-red streetwear, a red number nine graphic on the shirt", "https://soundcloud.com/nine-vicious", ["wolf pup", "bat"]),
 "bleood": ("Bleood", "messy black hair, dark red and black clothes, a red blood-drop symbol on the shirt, silver chain", "https://soundcloud.com/bleoodbath/flying-dutchman", ["seal", "raven"]),
 "raininglol": ("RainingLol", "blue beanie, light blue hoodie with an umbrella symbol, a tiny rain cloud floating above its head", "https://soundcloud.com/raininglol", ["frog", "duckling"]),
 "protect": ("Protect", "dark hoodie pulled up, purple glowing shield symbol on the chest", "https://soundcloud.com/protectx", ["owl", "armadillo"]),
 "boolymon": ("Boolymon", "short twists hair, green and yellow streetwear, gold chain", "https://soundcloud.com/boolymon", ["monkey", "gecko"]),
 "nettspend": ("Nettspend", "spiky platinum-white hair, white tee with a small pink star, silver chain", "https://soundcloud.com/nettspend", ["arctic fox", "lamb"]),
 "osamason": ("Osamason", "backwards black cap, purple and black hoodie, silver chain", "https://soundcloud.com/osamason", ["raccoon", "black panther cub"]),
 "destroylonely": ("Destroy Lonely", "black dreads, dark sunglasses, black leather jacket, a red heart symbol, layered chains", "https://soundcloud.com/destroylonely", ["black cat", "crow"]),
 "kencarson": ("Ken Carson", "long black dreads, black and silver outfit with a bold X symbol, chains", "https://soundcloud.com/kencarson", ["doberman puppy", "porcupine"]),
 "1oneam": ("1oneam", "dark beanie, midnight-blue outfit with a crescent moon symbol", "https://soundcloud.com/1oneam", ["moth", "possum"]),
 "glokk40spazz": ("Glokk40Spazz", "black dreads, black and red outfit with a red number forty graphic, chain", "https://soundcloud.com/user-97328661", ["hyena", "tasmanian devil"]),
 "summrs": ("Summrs", "messy brown hair, orange and yellow outfit with a sun symbol", "https://soundcloud.com/summrs", ["hedgehog", "capybara"]),
 "travisscott": ("Travis Scott", "brown braids, earthy brown and green outfit with a small cactus symbol, chain", "https://soundcloud.com/travisscott-2", ["jackrabbit", "camel"]),
 "juicewrld": ("Juice WRLD", "short dreads, purple and electric-blue outfit with a number 999 graphic, chain", "https://soundcloud.com/uiceheidd", ["koala", "dolphin"]),
 "liltecca": ("Lil Tecca", "royal-blue durag, white and blue outfit with a star symbol, chain", "https://soundcloud.com/liltecca", ["puppy", "seahorse"]),
 "hollowtiphero": ("hollowtiphero", "white hero mask over the eyes, small cape, crossed-swords symbol", "https://soundcloud.com/hollowtiphero", ["white fox", "mouse"]),
 "prettifun": ("Prettifun", "pink twists hair, white and pink outfit with a black star symbol", "https://soundcloud.com/prettifun", ["kitten", "pink axolotl"]),
 "slayr": ("slayr", "spiky black hair, black and deep-red outfit with a dark star symbol, chain", "https://soundcloud.com/slayr", ["goat kid", "spider"]),
 "offset": ("Offset", "black braids, dark sunglasses, black and gold outfit, big gold chains", "https://soundcloud.com/offset-sc", ["bulldog", "peacock"]),
 "gunna": ("Gunna", "long dreads, green and gold outfit with a snake symbol, sunglasses, chains", "https://soundcloud.com/gunna", ["green tree python", "iguana"]),
 "apollored1": ("ApolloRed1", "backwards black cap, bright red outfit, chain", "https://soundcloud.com/apollored1", ["cardinal bird", "red fox"]),
 "carti": ("Carti", "spiky black dreads, gothic black and deep-red outfit, small cape, silver chain", "https://soundcloud.com/playboicarti", ["vampire bat", "black bunny"]),
 "tezzus": ("Tezzus", "messy brown hair, grey and sky-blue outfit, chain", "https://soundcloud.com/tezzus", ["husky", "hamster"]),
 "pz": ("PZ", "black beanie, grey and teal outfit, chain", "https://soundcloud.com/user-256865929", ["panda", "penguin"]),
 "diamond": ("Diamond", "icy light-blue spiky hair, white and ice-blue outfit with a diamond symbol, sparkly chain", "", ["arctic hare", "snow leopard"]),
 "xaviersobased": ("xaviersobased", "messy black hair, dark outfit with yellow accents, chain", "https://soundcloud.com/xaviersobased", ["bumblebee", "duckling"]),
 "uzi": ("Uzi", "rainbow-colored dreads, pink and blue outfit with a sparkle symbol, chains", "https://soundcloud.com/liluzivert", ["alpaca", "cockatoo"]),
 "youngthug": ("Young Thug", "bright slime-green dreads, green and pink outfit with a snake symbol", "https://soundcloud.com/youngthug", ["toad", "caterpillar"]),
 "trippieredd": ("Trippie Redd", "bright red dreads, black and red outfit with a number 14 graphic, chain", "https://soundcloud.com/trippie-hippie-2/me-likely", ["ladybug", "fox kit"]),
}

EGGS = {
 "common": "soft mint-green", "rare": "sky-blue", "epic": "glowing violet", "mythic": "crimson-red", "legendary": "radiant gold",
}

slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
pets = []
for off, name, animal, look in BRAWLERS:
    pid = f"{slug(name)}-{slug(animal)}"
    pets.append({"id": pid, "kind": "brawler", "base": 16000000 + off, "baseName": name, "animal": animal,
                 "name": f"{name} {animal.split()[-1].title()}", "prompt": f"A {animal} hybrid inspired by the Brawl Stars brawler {name}: {look}."})
artists = {}
for key, (name, look, song, animals) in ARTISTS.items():
    artists[key] = {"name": name, "song": song}
    for a in animals:
        pid = f"{key}-{slug(a)}"
        pets.append({"id": pid, "kind": "artist", "base": key, "baseName": name, "animal": a,
                     "name": f"{name} {a.split()[-1].title()}", "prompt": f"A {a} with a streetwear music-artist style: {look}."})
ids = [p["id"] for p in pets]
assert len(ids) == len(set(ids)), "duplicate pet ids"

out = {"_help": "Fixed pet roster. Generated by engine/make_roster.py; edit that file, not this one. Art goes in docs/art/pets/<id>.png",
       "artists": artists, "pets": [{k: v for k, v in p.items() if k != "prompt"} for p in pets]}
with open(os.path.join(ROOT, "docs", "roster.json"), "w") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)

nb = sum(p["kind"] == "brawler" for p in pets); na = len(pets) - nb
md = [f"# Brawl Pets: image prompts\n",
      f"{len(pets)} pets ({nb} brawler hybrids, {na} artist pets) + 5 eggs.\n",
      "## How to use\n",
      "1. For every image, paste the **master style** first, then the pet's line.",
      "2. Ask for a **square PNG with a transparent background** (1024×1024 is perfect).",
      "3. Save it with the **exact filename** shown, into the folder shown:",
      "   - pets: `brawlpets/docs/art/pets/`",
      "   - eggs: `brawlpets/docs/art/eggs/`",
      "4. Run this after adding art. It shrinks the images and makes the small thumbnails the grids use (keeps the site fast on phones):",
      "   ```bash\n   bash ~/Documents/brawl-pets/brawlpets/shrink-art.sh\n   ```",
      "5. Commit and push in GitHub Desktop. Pets without art show a silhouette until you add theirs.\n",
      "## Master style (use for every pet)\n", "```", MASTER, "```\n",
      "Add this line for artist pets:\n", "```", ARTIST_NOTE, "```\n",
      "## Eggs\n",
      "Master style for eggs:\n", "```",
      "A single cute collectible egg for a mobile pet game, polished stylized 3D render, glossy smooth shell with soft "
      "rounded spots, soft studio lighting with a gentle rim light, front view, centered, TRANSPARENT background, "
      "no ground, no text.", "```\n",
      "| File | Prompt |", "|---|---|"]
for t, col in EGGS.items():
    extra = {"legendary": ", ornate golden filigree and a faint magical aura", "mythic": ", glowing cracks of light",
             "epic": ", small sparkling stars", "rare": ", little white clouds pattern", "common": ""}[t]
    md.append(f"| `{t}.png` | {col.capitalize()} egg{extra}. |")
md += ["", f"## Brawler pets ({nb})\n", "| File | Prompt |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['prompt']} |" for p in pets if p["kind"] == "brawler"]
md += ["", f"## Artist pets ({na}), add the artist line from above\n", "| File | Prompt |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['prompt']} |" for p in pets if p["kind"] == "artist"]
with open(os.path.join(ROOT, "PET_PROMPTS.md"), "w") as f:
    f.write("\n".join(md) + "\n")
print(f"{len(pets)} pets: {nb} brawler, {na} artist")
