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
ARTIST_NOTE = ("This pet is a cute chibi tribute to a rapper's signature style. Fans should recognize the artist from the "
               "HAIR, accessories, outfit, symbols and colors, so make those big, bold and exact, exaggerated like a toy. "
               "Keep the animal's own cute face and body; don't draw a realistic human face.")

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

# key: (name, song, [two animals], hair, face, outfit, signature details, colors)
# Researched from each artist's photos and album covers (Dec 2026). Hair is the #1 thing that makes a pet read as the artist.
ARTISTS = {
 "sofaygo": ("SoFaygo", "https://soundcloud.com/imsofaygo/off-the-map", ["cat", "bunny"],
   "chunky twisted locs dyed hot pink, tied up into a few spiky bunches on top of its head",
   "black wraparound sport sunglasses and a shiny silver grill",
   "white tank top under an oversized black leather jacket, a heavy iced-out silver Cuban link chain",
   "a small glowing orange-pink fire orb floating next to it", "hot pink, black, silver"),
 "ninevicious": ("Nine Vicious", "https://soundcloud.com/nine-vicious", ["wolf pup", "bat"],
   "long thin black braids hanging past its shoulders",
   "a small silver nose ring and a black-and-gold grill",
   "black leather jacket over a white graphic tank top, layered silver chains",
   "a red paisley bandana tied around its neck, posing with one paw making a hand sign", "black, red, white"),
 "bleood": ("Bleood", "https://soundcloud.com/bleoodbath/flying-dutchman", ["seal", "raven"],
   "shoulder-length black dreads with dark blood-red tips, falling over its face",
   "eyes half hidden behind the dreads, a mysterious shadowy look",
   "all-black layered gothic streetwear, thin silver chains",
   "a draped hot-pink satin sash and both paws making hand signs", "black, blood red, hot pink"),
 "raininglol": ("RainingLol", "https://soundcloud.com/raininglol", ["frog", "duckling"],
   "long black dreads",
   "big sad glossy eyes",
   "oversized dark charcoal hoodie",
   "hugging a creepy-cute white teddy bear with a wide toothy grin, a tiny grey rain cloud drizzling above its head",
   "black, purple, white, rainy grey"),
 "protect": ("Protect", "https://soundcloud.com/protectx", ["hog", "armadillo"],
   "short black twists peeking out from under its hood",
   "calm, cool expression",
   "oversized royal-blue zip-up hoodie with the hood up, baggy dark jeans",
   "spinning a sparkly blue glitter basketball on one paw", "royal blue, black"),
 "boolymon": ("Boolymon", "https://soundcloud.com/boolymon", ["monkey", "gecko"],
   "short messy black dreads",
   "a goofy wide-open grin with two big buck teeth",
   "plain baggy white tee",
   "rough black pencil-scribble doodle lines all over it like a hand-drawn sketch come to life, a cartoon green snake with dollar bills coiled around its shoulders",
   "black-and-white scribbles with pops of yellow and green"),
 "nettspend": ("Nettspend", "https://soundcloud.com/nettspend", ["arctic fox", "lamb"],
   "shaggy messy platinum-blond hair with dark black roots and long bangs over its eyes",
   "sleepy half-closed eyes, pale",
   "grey zip hoodie, baggy jeans, a thin silver chain",
   "covered in chaotic colorful graffiti stickers with little red hearts, and a scribbly orange skeleton patch", "platinum blond, black, neon graffiti colors"),
 "osamason": ("Osamason", "https://soundcloud.com/osamason", ["raccoon", "black panther cub"],
   "long bleached-blonde dreads with dark roots, hanging over its face",
   "a chunky white puka-shell necklace",
   "oversized dark purple hoodie, camo cargo pants",
   "a small red triangle emblem on its chest, gothic rock-poster attitude", "bleached blonde, purple, red, black"),
 "destroylonely": ("Destroy Lonely", "https://soundcloud.com/destroylonely", ["black cat", "crow"],
   "black braids pulled back tight into a braided crown with a long braided tail",
   "small black sunglasses, little face-tattoo marks in its fur, diamond stud earrings",
   "black leather jacket, black flared pants, silver rosary and cross chains",
   "an iced-out gothic cross pendant, moody dark-purple glow around it", "black, dark purple, silver"),
 "kencarson": ("Ken Carson", "https://soundcloud.com/kencarson", ["doberman puppy", "porcupine"],
   "long dreads with bleached blonde ends",
   "cool unbothered stare",
   "a big fluffy white-and-tan fur stole over a white tee, black cargo pants, a silver cross chain",
   "arms crossed in an X pose, a shiny chrome tribal-heart symbol on its back", "black, white, chrome"),
 "1oneam": ("1oneam", "https://soundcloud.com/1oneam", ["moth", "possum"],
   "long black dreads",
   "long glossy black claw rings on its fingers, held up near its face",
   "all-black fitted outfit, an iced-out silver chain",
   "moody black-and-white night-time city penthouse vibe", "black, white, silver"),
 "glokk40spazz": ("Glokk40Spazz", "https://soundcloud.com/user-97328661", ["hyena", "tasmanian devil"],
   "short black twists",
   "wild hyped-up grin",
   "white tee splattered with red paint, black jeans, a silver chain",
   "red paint splatters and scratchy red graffiti scribbles around it", "black, white, blood red"),
 "summrs": ("Summrs", "https://soundcloud.com/summrs", ["hedgehog", "capybara"],
   "long straight black hair falling past its face, a black bandana tied across its forehead",
   "quiet moody look",
   "all black: black zip hoodie, black jeans, white sneakers",
   "a black raven feather tucked in the bandana, drawn with black-and-white sketchy manga-style shading", "black, white, grey"),
 "travisscott": ("Travis Scott", "https://soundcloud.com/travisscott-2", ["jackrabbit", "camel"],
   "long brown braids",
   "small gold grill",
   "earthy mocha-brown and olive streetwear, brown-and-white high-top sneakers",
   "small dark angel wings, a little cactus with a smiley face, and a tiny golden theme-park roller coaster", "mocha brown, gold, desert tan"),
 "juicewrld": ("Juice WRLD", "https://soundcloud.com/uiceheidd", ["koala", "dolphin"],
   "short twisted dreads with bright-colored tips",
   "a black paisley bandana pulled down around its neck",
   "bright cartoon-print hoodie",
   "a cracked broken-heart patch, a 999 graphic, and a little purple butterfly", "purple, electric blue, bright cartoon colors"),
 "liltecca": ("Lil Tecca", "https://soundcloud.com/liltecca", ["puppy", "seahorse"],
   "short black twists",
   "round clear glasses and a big friendly smile",
   "oversized glossy black leather puffer jacket over a white tank top, a studded belt, silver chains",
   "a pastel sunset sky with a tiny UFO, and a red heart with the Virgo zodiac sign on it", "pastel pink, sky blue, black"),
 "hollowtiphero": ("hollowtiphero", "https://soundcloud.com/hollowtiphero", ["white fox", "mouse"],
   "long black braids",
   "a cool anime-hero stare",
   "all-black outfit and chunky black boots, a silver pendant chain",
   "sitting on a tiny lime-green supercar toy", "lime green, black"),
 "prettifun": ("Prettifun", "https://soundcloud.com/prettifun", ["kitten", "pink axolotl"],
   "neon pink twists",
   "big sparkly cartoon eyes",
   "loud neon outfit covered in rainbow pop-art patterns",
   "a pink heart-shaped camera lens, swirly pink-and-white candy spirals and a little green cartoon monster sidekick", "neon pink, lime green, rainbow"),
 "slayr": ("slayr", "https://soundcloud.com/slayr", ["goat kid", "spider"],
   "a red-and-black checkered durag-style cap over its head",
   "soft, sincere expression",
   "black fur-trimmed puffer jacket",
   "psychedelic rainbow mandala swirls and holographic paint splashes around it", "red and black, plus rainbow"),
 "offset": ("Offset", "https://soundcloud.com/offset-sc", ["bulldog", "peacock"],
   "long dreads",
   "black rectangular sunglasses, a black beret-style cap with gold embroidery",
   "denim jacket with a cream shearling collar, lots of iced-out chains",
   "a snarling rottweiler patch on the jacket and a fan of peacock feathers behind it", "denim blue, black, gold"),
 "gunna": ("Gunna", "https://soundcloud.com/gunna", ["green tree python", "iguana"],
   "long dreads pulled back",
   "small oval blue-tinted sunglasses",
   "sharp navy pinstripe suit with a tie",
   "a little crown of white flowers with a tiny skull, and a shiny silver mirror-chrome sheen on its scales", "navy, silver, emerald green"),
 "apollored1": ("ApolloRed1", "https://soundcloud.com/apollored1", ["cardinal bird", "red fox"],
   "long black dreads under a red bandana tied over its head",
   "vampire fangs",
   "bare chest with a big iced-out chain and cross pendant, black pants",
   "a dark demon-heart symbol with a lit candle inside it", "red, black"),
 "carti": ("Carti", "https://soundcloud.com/playboicarti", ["vampire bat", "black bunny"],
   "long thin black dreads",
   "a silver grill with little vampire fangs",
   "black leather punk outfit with spikes and safety pins",
   "a small bat-wing cape and red punk-zine style ink scribbles", "red, black"),
 "tezzus": ("Tezzus", "https://soundcloud.com/tezzus", ["husky", "hamster"],
   "short black twists",
   "big excited grin",
   "bright yellow puffer hoodie",
   "a slashed-zero Ø symbol, tiger-stripe graffiti and a little skull", "bright yellow, black, red"),
 "pz": ("PZ", "https://soundcloud.com/user-256865929", ["panda", "penguin"],
   "big messy shaggy black curly hair",
   "moody stare",
   "black leather jacket over a black-and-white striped shirt, a leopard-print scarf",
   "looks like a grainy black-and-white photo come to life", "black, white"),
 "diamond": ("Diamond", "", ["arctic hare", "snow leopard"],
   "short black dreads",
   "cool confident stare",
   "black suit jacket over a crisp white shirt",
   "a white sparkle asterisk star, a tiny gothic cathedral spire and tiger-stripe graffiti", "black, white"),
 "xaviersobased": ("xaviersobased", "https://soundcloud.com/xaviersobased", ["bumblebee", "duckling"],
   "messy black curly hair",
   "laid-back half smile",
   "baggy grey hoodie, loose jeans",
   "a little red cartoon crab buddy riding on its shoulder, dark-blue New York night vibe", "grey, navy, red"),
 "uzi": ("Uzi", "https://soundcloud.com/liluzivert", ["alpaca", "cockatoo"],
   "long dreads with neon-green and purple tips",
   "a pink diamond set in the middle of its forehead",
   "punk rockstar outfit: black leather, chains, oversized",
   "purple-and-blue outer space around it with little planets, alien vibe", "pink, purple, electric blue"),
 "youngthug": ("Young Thug", "https://soundcloud.com/youngthug", ["toad", "caterpillar"],
   "long cornrow braids",
   "little face-tattoo marks in its skin",
   "a flowing light-blue ruffled dress, pearl necklaces",
   "dripping green slime and a small green snake", "slime green, light blue, pearl"),
 "trippieredd": ("Trippie Redd", "https://soundcloud.com/trippie-hippie-2/me-likely", ["ladybug", "fox kit"],
   "bright red dreads poking out from under a head wrap",
   "head wrapped in a black paisley bandana scarf that leaves only its eyes showing, a small cross marking between its eyes",
   "black streetwear",
   "a little winged pegasus emblem and a small white heart", "black, red, white"),
 "che": ("Che", "https://soundcloud.com/che", ["lion cub", "skunk"],
   "long thick dark-brown dreads with lighter honey-brown ends, hanging down over its face",
   "head tilted down moodily, dark smudged eyes, a small silver nose stud",
   "black tee with a big silver face-pendant chain, a purple-and-white striped long-sleeve underneath, tattoo marks on its arms",
   "gothic metal-rock vibe: a chrome skull with dreads, a little bass speaker, and a black-and-white paisley bandana tied around one wrist", "black, chrome silver, blood red"),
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
FULL = {"uzi": "Lil Uzi Vert", "carti": "Playboi Carti", "diamond": "diamond*"}   # full stage names help the image tool
artists = {}
for key, (name, song, animals, hair, face, outfit, sig, colors) in ARTISTS.items():
    artists[key] = {"name": name, "song": song}
    for a in animals:
        pid = f"{key}-{slug(a)}"
        pets.append({"id": pid, "kind": "artist", "base": key, "baseName": name, "animal": a,
                     "name": f"{name} {a.split()[-1].title()}", "prompt": f"{'An' if a[0] in 'aeiou' else 'A'} {a} styled as a chibi tribute to rapper {FULL.get(key, name)}'s signature look. "
                                f"Hair: {hair}. Face: {face}. Outfit: {outfit}. Signature details: {sig}. Colors: {colors}."})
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
      "   - pets: `~/Developer/brawlpets/docs/art/pets/`",
      "   - eggs: `~/Developer/brawlpets/docs/art/eggs/`",
      "4. Run this after adding art. It shrinks the images and makes the small thumbnails the grids use (keeps the site fast on phones):",
      "   ```bash\n   bash ~/Developer/brawlpets/shrink-art.sh\n   ```",
      "5. Commit and push in GitHub Desktop. Pets without art show a silhouette until you add theirs.\n",
      "## Master style (use for every pet)\n", "```", MASTER, "```\n",
      "Add this line for artist pets:\n", "```", ARTIST_NOTE, "```\n",
      "### Getting artist pets to look like the artist\n",
      "- **Attach a reference.** This helps the most. Upload the artist's album cover or a photo along with the prompt, and add: "
      "*\"Use this only for the hair, accessories, outfit and colors. Keep the animal's face.\"* If the tool refuses a photo "
      "of a real person, use an album cover instead.",
      "- **Hair first.** Hair is what makes a pet read as the artist. If it comes out wrong, regenerate and say "
      "*\"make the hair bigger and exactly as described\"*.",
      "- **One fix at a time.** If one detail is off, ask for just that change (\"add the pink diamond on the forehead\") instead of rewriting the prompt.",
      "- **Keep the art style.** If a result drifts from the brawler pets' look, paste the master style again.\n",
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
