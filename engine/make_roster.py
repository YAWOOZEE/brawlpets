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
 (6, "Barley", "beetle", "robot bartender: tiny round head on a tall bucket body, a white bartender towel over one arm, juggling a glowing purple potion bottle"),
 (9, "Dynamike", "mole rat", "old gold miner: big white bushy beard, yellow mining helmet with a lit candle on top, holding a sparkling red stick of dynamite"),
 (14, "Bo", "eagle", "proud forest hunter: carved wooden eagle-feather mask, feathered headband, leather vest, holding a little bow and arrow"),
 (21, "Gene", "seal", "magic lamp genie: floating on a swirl of purple smoke instead of a tail, curly black mustache, little golden lamp on its belly, glowing magic hand"),
 (24, "Rosa", "koala", "botanist boxer: wide-brimmed sun hat with a flower, overalls, chunky green leafy boxing gloves, tiny cactus sidekick"),
 (27, "8-Bit", "crab", "retro arcade-cabinet robot: body shaped like a red arcade machine, pixel face on a glowing screen, joystick on top, laser-blaster claws"),
 (34, "Jacky", "groundhog", "construction worker: yellow hard hat, ponytail, orange safety vest, hopping on a big rattling jackhammer"),
 (36, "Nani", "jellyfish", "tiny white robot with one huge round camera eye, a floating orb sidekick (Peep) beside it, glowing purple energy orbs"),
 (44, "Ruffs", "corgi", "space-army colonel: little green military beret with a star, epaulettes, monocle, laser pistol, proud salute"),
 (48, "Grom", "bulldog", "tough guy: red hood pulled tight with angry eyebrows, big toothy grin, orange-and-yellow vest, blue chain, a blue walkie-talkie bomb"),
 (51, "Ash", "possum", "grumpy trash-can robot: boxy blue robot body, little glasses, a cardboard box hat, a trash-lid shield with a castle sign, holding a mop like a broom-sword"),
 (53, "Lola", "poodle", "movie-star diva: big glamorous wavy hair, star-shaped sunglasses, red carpet gown, a tiny golden statuette trophy, an identical mini clone (Ego) behind her"),
 (58, "Bonnie", "kangaroo", "circus daredevil: pigtails, aviator cap and goggles, red-and-white stunt suit, riding a little circus cannon (Clyde)"),
 (62, "Buster", "basset hound", "movie theater bouncer: blue usher uniform with gold buttons and a bow tie, slick pompadour, a glowing film-projector shield"),
 (66, "R-T", "meerkat", "robot detective: head is a retro orange computer monitor with a green screen showing big eyes, red buttons below, white body"),
 (68, "Maisie", "squirrel", "tough mechanic: big fluffy white curly hair with a yellow headband, purple tank top, light-blue pants, a huge red-and-yellow power-gauntlet cannon"),
 (72, "Pearl", "mouse", "baking robot: round white oven body with gold dials and a little oven door, cherry-red mushroom chef hat, a fresh cookie and wavy heat lines"),
 (74, "Charlie", "jumping spider", "circus spider-woman: red-and-black ringmaster outfit, big curly hair, glossy black spider eyes, spinning a giant yo-yo on a silk thread"),
 (76, "Kit", "calico cat", "playful little cat brawler: tiny pink paws, a cardboard box it loves to hide in, a ball of yarn, ready to pounce onto a friend's head"),
 (77, "Larry & Lawrie", "ducklings", "a pair of matching robot traffic officers: white faces with black visor glasses, orange helmets with a red cap and a badge, orange whistle blasters"),
 (78, "Melodie", "canary", "K-pop idol: long pink hair with two cat-ear points, black-and-gold stage outfit, little purple music-note creatures floating around her"),
 (79, "Angelo", "dragonfly", "mosquito archer: messy dark-green hair, long pink-red nose, thin antennae, see-through wings, rope belt, holding a bow"),
 (80, "Draco", "bearded dragon", "rock-star knight: silver horned knight helmet, black eye mask, red-and-black armor, playing a green dragon-shaped guitar"),
 (82, "Berry", "llama", "ice-cream unicorn: lilac unicorn face with an ice-cream-cone horn, pink backwards cap over a pink mane, star on its cheek, purple shirt"),
 (83, "Clancy", "lobster", "crab-army soldier: orange-red skin, flat brown hat, yellow goggles, huge grin, teal tank top, green gloves, a crab-claw paintball blaster"),
 (86, "Shade", "bat", "ghost in a zipped-up hoodie: white-grey hoodie with a dark shadowy face inside, purple backwards cap with a yellow button, pink rectangle glasses, long floppy sleeves"),
 (87, "Juju", "alligator", "bayou voodoo girl: huge magenta-red hair, teal hat, teal outfit, a little green stitched voodoo doll (Gris-Gris) with X eyes"),
 (90, "Ollie", "monkey", "hypnotist skater: green hair with a pink X bandage on top, purple-and-white jacket, a boombox on the hip, riding a skateboard"),
 (91, "Lumi", "lamb", "heavy-metal drummer: spiky platinum-blonde hair, red-and-black face paint, armored chest plate with a dark cape, a spiked mace on a chain"),
 (92, "Finx", "sphinx cat", "pharaoh time wizard: a cardboard-box pharaoh headdress with one Egyptian eye and pointy purple ears, blue headphones, bandaged arms, a golden staff with a purple gem"),
 (93, "Jae-Yong", "golden retriever", "karaoke office worker: black hair, pink headband, orange-tinted sunglasses, giant grin, office shirt with a lanyard, holding a microphone"),
 (94, "Kaze", "crane", "geisha ninja: black hair in a bun with a hairpin, green hat, round red blush on the cheeks, red outfit with a white round crest, folding fan"),
 (95, "Alli", "alligator hatchling", "swamp girl: pink snorkel mask with black flower lenses, pink snorkel tube, green skin, purple vest, cheeky smile"),
 (97, "Mina", "fox", "street dancer: purple beanie with little ears and a yellow crown stripe, dark hair, yellow-green jacket, white pants, dance pose"),
 (98, "Ziggy", "hawk", "a hawk version of the brawler Ziggy, keeping his signature look, colors and props"),
 (99, "Pierce", "water dragon", "beach superhero: purple skin, blue backwards helmet, magenta cape, green swim trunks, a big yellow water-blaster with an orange soda tank"),
 (100, "Gigi", "magpie", "Brawl Stars brawler Gigi (attach her in-game picture as a reference: her outfit, hair and colors)"),
 (105, "Starr Nova", "unicorn foal", "space-knight idol: white-and-silver hood with a blue gem, pink heart visor glasses, long blonde twin tails, a big golden sword"),
 (106, "Bolt", "rhino beetle", "chunky party robot: navy-and-purple armor, wide shoulders, yellow chest with a blue X emblem, a tiny party hat"),
 (107, "Nori", "sea otter", "sushi warrior: black hair in a top-knot bun, green seaweed-wrap outfit, a cheeky red salmon fish buddy, a bamboo pole"),
 (108, "Wendy", "flying squirrel", "pilot girl: long teal hair, white aviator helmet with orange goggles, orange-and-white outfit, an orange-and-teal wind blaster"),
 (110, "Vince", "moth", "sleepy shopkeeper: dark-green bob hair, droopy eyelids, cream blouse with a pink bow, a magenta box, a little green-and-purple moth wearing a teacup on her head"),
 (111, "Thunder Frogs", "newts", "a stack of three frogs: orange frog on top in a purple wizard hat with a gold emblem, pink frog in the middle, blue frog at the bottom"),
 (112, "Rey", "black panther", "shadow king: dark purple armor with a spiky crown and pink gems, shadowy face with glowing white eyes, a royal scepter-cannon"),
 (113, "Ruby", "cardinal", "gem masquerade: ruby-red gem-shaped mask with white eyes, white dress with puffy cloud shoulders, yellow gloves, a little star")
]

# key: (name, song, [two animals], hair, face, outfit, signature details, colors)
# Researched from each artist's photos and album covers (Dec 2026). Hair is the #1 thing that makes a pet read as the artist.
ARTISTS = {
 "sofaygo": ("SoFaygo", "https://soundcloud.com/imsofaygo", ["cat", "bunny"],
   "chunky twisted locs dyed hot pink, tied up into a few spiky bunches on top of its head",
   "black wraparound sport sunglasses and a shiny silver grill",
   "white tank top under an oversized black leather jacket, a heavy iced-out silver Cuban link chain",
   "a small glowing orange-pink fire orb floating next to it", "hot pink, black, silver"),
 "ninevicious": ("Nine Vicious", "https://soundcloud.com/ninesomnia", ["wolf pup", "bat"],
   "long thin black braids hanging past its shoulders",
   "a small silver nose ring and a black-and-gold grill",
   "black leather jacket over a white graphic tank top, layered silver chains",
   "a red paisley bandana tied around its neck, posing with one paw making a hand sign", "black, red, white"),
 "bleood": ("Bleood", "https://soundcloud.com/bleoodbath", ["seal", "raven"],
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
 "protect": ("Protect", "https://soundcloud.com/seeingfaces", ["hog", "armadillo"],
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
 "1oneam": ("1oneam", "https://soundcloud.com/xx1oneam", ["moth", "possum"],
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
 "apollored1": ("ApolloRed1", "https://soundcloud.com/user-236037367", ["cardinal bird", "red fox"],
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
 "diamond": ("Diamond", "https://soundcloud.com/diamond-554292457", ["arctic hare", "snow leopard"],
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
 "trippieredd": ("Trippie Redd", "https://soundcloud.com/trippie-hippie-2", ["ladybug", "fox kit"],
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

# Kaiju hybrids (rarer than artist pets): a giant monster fused with an anime-pirate style character.
# Ids and in-game names use the familiar names; the image prompts only DESCRIBE the looks (no character or
# monster names, no named techniques), so image tools accept them.
# (in-game character, in-game kaiju, monster type, character type, monster body, character look, power effect, colors)
KAIJU_NOTE = ("This pet is a chibi FUSION of a giant movie-style monster and an anime-style pirate hero, collectible "
              "vinyl-figure quality. The body, silhouette, skin and scales come from the monster; the hair, face details, "
              "outfit, accessories and colors come from the hero, big and bold so both halves read at first glance. "
              "Keep it chibi and cute (big head, big glossy eyes, stubby limbs) but powerful and epic, with its power "
              "effect glowing around it. An original design. No text or letters anywhere, including on clothes.")
KAIJU = [
 ("Whitebeard", "Godzilla", "a giant prehistoric atomic sea-lizard monster", "a towering, legendary old pirate emperor",
  "charcoal-grey scaly lizard standing upright, a thick swinging tail, rows of jagged leaf-shaped back plates glowing icy blue-white",
  "an enormous white crescent-moon mustache curving up from its snout like two horns, a long white captain's coat draped over its shoulders like a cape with empty sleeves, a dark navy sash around its belly, a giant curved-blade polearm in one claw",
  "the air around its fist cracking like shattered glass, with white earthquake shockwave rings rippling out",
  "charcoal grey, white, gold, icy blue"),
 ("Luffy", "King Kong", "a giant island-king gorilla", "a cheerful rubber-limbed young pirate captain",
  "shaggy brown fur, a grey-black face, a broad chest and huge fists",
  "a straw hat with a red band, an open red sleeveless vest, blue denim shorts with rolled-up cuffs, straw sandals, a small scar under its left eye, a huge carefree grin",
  "one arm stretching super long like rubber into a giant punch, with a motion swirl behind it",
  "straw yellow, red, denim blue, brown fur"),
 ("Blackbeard", "King Ghidorah", "a three-headed golden space dragon", "a greedy, grinning pirate with a wild beard",
  "golden scaly body, two big golden wings, two tails and THREE dragon heads on long necks",
  "every head has a messy black curly beard and a wide gap-toothed grin; the middle head wears a black tricorn pirate hat, and a long black captain's coat with a red sash hangs over the body",
  "a swirling black-purple pool of darkness under its feet, golden lightning crackling between the three heads",
  "gold, black, deep purple"),
 ("Usopp", "MUTO", "a lanky winged insect-like monster", "a long-nosed sharpshooter pirate",
  "lanky bat-insect body, glossy black shell, angular folded wings and a glowing red chest",
  "a very long pointy nose forming its beak, curly black hair tied back under a bandana, sniper goggles with red lenses, brown overalls, holding a big slingshot",
  "a red electric pulse ring rippling outward, with a slingshot pellet mid-flight",
  "glossy black, olive, brown, glowing red"),
 ("Shanks", "Destroyah", "a crimson winged demon monster", "a calm red-haired pirate emperor swordsman",
  "crimson armored demon with big red bat-like wings, a curved horn crest and sharp claws",
  "bright red hair, three claw-mark scars across its left eye, a long black cloak over its shoulders with the left sleeve hanging empty, an open white shirt, a curved saber in its right claw",
  "black-and-red lightning crackling around it like an aura of pure willpower",
  "crimson, black, white"),
 ("Buggy", "Mechagodzilla", "a chrome robot dinosaur monster", "a flashy clown pirate captain",
  "shiny chrome robot reptile with metal plates, rivets and glowing yellow eyes; its head, hands and tail segments float separately, detached from the body",
  "a big round red clown nose on the robot snout, white clown face paint, wild blue hair poking out from a pirate captain's hat, a flowing cape",
  "small toy missiles and confetti popping out of the floating parts",
  "chrome silver, red, blue, white"),
 ("Robin", "Mothra", "a giant sacred moth guardian", "a calm, elegant archaeologist woman",
  "soft fuzzy moth body with huge wings patterned in orange, gold, black and sky blue",
  "long straight black hair, sunglasses pushed up on the head, a gentle mysterious smile, a sleek purple outfit, a small ancient book",
  "extra graceful arms sprouting from the wings like blooming flowers, with pink petals floating around",
  "orange, gold, black, purple"),
 ("Ace", "Rodan", "a giant fire pterosaur monster", "a freckled, fire-wielding pirate",
  "pterosaur with a pointed head crest and big wings glowing with molten lava cracks",
  "an orange cowboy hat with two little face buttons (one smiling, one sad), a necklace of big red beads, black wavy hair, freckles across its cheeks, black shorts and a bare chest",
  "wings and tail made of roaring flames, with a fist wrapped in fire",
  "orange, red, black, fire"),
 ("Zoro", "Gigan", "a cyborg space monster with blade arms", "a green-haired three-sword samurai",
  "green-and-silver cyborg with a glowing red visor stripe across its eyes and a spinning-saw belly",
  "short green hair, three gold earrings on its left ear, a scar over its closed left eye, a green sash around its belly, and THREE katanas: two as its arm blades and one held in its mouth",
  "sharp green sword-slash wind arcs swirling around it",
  "green, silver, red visor, gold"),
 ("Sanji", "Scylla", "a giant long-legged spider-squid monster", "a dapper blond chef who fights only with kicks",
  "armored spider-squid with a hard shell and long elegant legs",
  "blond hair covering one eye, a curly spiral eyebrow, a sharp black suit with a blue shirt and black tie, a tiny chef's ladle",
  "its long legs blazing red-hot with fire, mid-kick",
  "black, gold blond, flame red"),
 ("Nami", "Tiamat", "a giant sea-serpent dragon", "an orange-haired, weather-controlling navigator",
  "long serpent dragon with shimmering teal-blue scales and a fin-sail running down its back",
  "long orange hair, a small tangerine-and-pinwheel tattoo on its shoulder, a blue-and-white striped top, a segmented weather staff held in its tail, a rolled-up sea map",
  "a tiny fluffy thundercloud with lightning bolts beside it, storm swirls around its tail",
  "orange, teal, sea blue, gold"),
 ("Chopper", "Behemoth", "a giant shaggy mammoth-ape monster", "a tiny, adorable reindeer doctor",
  "huge fluffy furry mammoth-ape with two big curved tusks",
  "a pink top hat with a white X cross on it, a little blue nose, small antlers, a blue doctor's backpack",
  "a tiny glowing yellow candy-like pill in its paw, with little medical crosses sparkling around",
  "brown fur, pink, blue"),
 ("Brook", "Skullcrawler", "a skull-faced lizard monster", "a gentlemanly skeleton musician",
  "pale skeletal lizard with a skull face, two long arms and a long snake-like tail",
  "a huge round black afro, a black top hat, a black tailcoat suit with a white cravat, holding a violin and a thin cane sword",
  "ghostly blue soul flames flickering around it, with floating music notes",
  "bone white, black, ghostly blue"),
 ("Jinbe", "Shimo", "a giant horned frost titan", "a wise whale-shark fishman martial artist",
  "huge horned frost beast with icy blue-white fur, crystal-ice horns and frosty breath",
  "a whale-shark face: blue skin with white spots, two little white tusks, long black hair tied back, a traditional kimono with a wave pattern and a tied sash",
  "swirling water martial-arts strikes around its fists, freezing into sparkling ice shards",
  "ice cyan, navy blue, white, orange"),
 ("Garp", "Titan X", "a hulking armored monster", "a tough old navy hero with a legendary fist",
  "hulking armored beast with heavy dark steel-grey plates and a thick armored tail",
  "a silly dog-head hat, grey hair and a short beard, a scar over its left eye, a white navy admiral coat with gold epaulettes and blue trim",
  "a fist glowing with swirling galaxy energy and a cannonball held like a baseball, ready to throw",
  "white, navy blue, steel grey, gold"),
]
# The special kaiju: same odds as the other 15, but shown with an ULTRA tag.
ULTRA = ("Gear 5 Luffy", "SpaceGodzilla", "a cosmic crystal monster from outer space", "a joyful sun-god pirate in his glowing awakened form",
  "upright reptile with huge glowing crystal spires growing from its shoulders, scales full of a starry galaxy, crystals floating around it",
  "everything glowing white (white hair, white body, white clothes), fluffy white cloud wisps wrapping its neck and wrists like a scarf, a straw hat with a red band hanging behind it, and a wild cartoony laugh with wide bouncy eyes",
  "a radiant sun halo behind it, rubbery cartoon bounce lines and the crystals glowing gold; the most epic and detailed pet of all",
  "glowing white, sun gold, cosmic purple, crystal pink and blue")

EGG_STYLE = ("A single cute collectible egg for a mobile pet game, like a glossy vinyl toy: polished stylized 3D render, "
             "rounded egg shape slightly wider at the bottom, glossy candy-like shell with a few soft round spots and a "
             "bold swirling stripe that wraps around it, real 3D decorations sitting on the shell, soft studio lighting with "
             "a bright highlight and a gentle rim light, rich saturated colors, slight three-quarter view, centered, fills "
             "most of the frame, TRANSPARENT background, no ground, no shadow, no text.")
# Rarity shows in the decorations: Common is simple, each tier up gets bigger, shinier and more magical.
EGG_PROMPTS = {
 "common": "Common egg: soft mint-green shell with a cream-white swirling stripe and pale green spots. A tiny green sprout "
           "with two round leaves on top, and a little cluster of white daisies with yellow centers on one side. Fresh, "
           "simple and friendly, with no glow.",
 "rare": "Rare egg: sky-blue shell with a white swirling stripe and light-blue spots. A fluffy white cartoon cloud wraps "
         "around the top like a cap, with a pair of small white feathered wings on the sides. A tiny silver star twinkles "
         "on the cloud. Light, airy and a little shiny.",
 "epic": "Epic egg: deep violet shell with a swirling stripe of glittering purple galaxy (tiny stars inside it) and "
         "lavender spots. A cluster of glowing pink-and-purple crystal shards grows from the top like a crown, a small "
         "crescent moon charm hangs on one side, and a few sparkles float around it. A soft purple glow.",
 "mythic": "Mythic egg: dark crimson-red shell covered in small dragon scales, with a swirling stripe of glowing orange "
           "magma cracks. Two curved black-and-gold horns on top, a fiery red gem set in the front framed in gold, and "
           "small flickering flames licking up around the base. A warm red glow.",
 "legendary": "Legendary egg: radiant polished-gold shell with a swirling stripe of white pearl and ornate gold filigree "
              "engraved on it. A jeweled golden crown on top set with a big diamond and rubies, small golden angel wings "
              "on the sides, and a ring of light rays and glittering sparkles behind it. The most magical egg: a bright "
              "golden glow.",
 "artist": "Artist egg (egg shop): glossy purple-and-black shell with a swirling stripe of gold music notes and a few "
           "white star spots. A small golden microphone on top like a topper, a pair of chunky gold headphones wrapped around "
           "the egg, and a sparkly diamond chain hanging across the front. Stage-light purple glow.",
 "kaiju": "Kaiju egg (egg shop): dark jungle-green shell with rough monster scales and a swirling stripe of glowing toxic-green "
          "energy cracks. A row of jagged spikes like a dinosaur's back running over the top, a big clawed footprint pressed "
          "into the front, and small rocks floating around it. A powerful green glow; the toughest-looking egg.",
 "candy": "Candy egg (egg shop): glossy bubblegum-pink shell with a swirling candy-cane stripe of pink, white and mint "
          "green, and rainbow sprinkle spots. A swirly lollipop stuck in the top like a topper, a wrapped hard candy and a "
          "few gumdrops stuck to the sides, and a drizzle of melted chocolate dripping down from the top. Sweet pink glow.",
 "olympian": "Olympian egg (egg shop): glossy white marble shell with a swirling stripe of polished gold Greek key "
             "pattern and soft gold-flecked spots. A golden laurel wreath crowning the top like a topper, a tiny white "
             "Greek temple column on one side wrapped in a flowering green vine with small leaves and a little sunflower, "
             "and a small golden lightning bolt charm hanging on the front. A heavenly warm gold-and-violet glow.",
 "sin": "Sin egg (egg shop): glossy obsidian-black shell with a swirling stripe of molten crimson and deep violet, "
        "and seven small glowing gem spots in the sins' colors (purple, gold, pink, green, orange, red, blue). A pair of "
        "small curved demon horns on top, little bat wings on the sides, a thin golden halo tilted and cracked above it, "
        "and wisps of dark smoke curling around the base. An ominous crimson-and-violet glow; the rarest, most forbidden "
        "egg.",
 "titan": "Titan egg (egg shop): glossy deep-space navy shell with a swirling stripe of glowing nebula (pink, purple and "
          "teal clouds full of tiny stars) and small twinkling star spots. A little ringed planet like Saturn tilted on top as a "
          "topper, a crescent moon and a tiny comet with a glowing tail orbiting around it on a thin golden ring, and a few "
          "floating star sparkles. A cosmic blue-and-purple glow; an egg that holds a whole galaxy.",
 "gem": "Gem egg (egg shop): glossy stone-and-amber shell with a swirling stripe of shining gold, and spots that are small "
        "cut gems set into the shell (ruby red, sapphire blue, emerald green, amethyst purple). A cluster of big sparkling "
        "crystals (diamond, amethyst and topaz) growing from the top like a crown, a little fossil skull and an ammonite shell "
        "pressed into the front like a museum fossil, and a glittering amber droplet with a tiny insect inside hanging on one "
        "side. A rich gold-and-crystal glow.",
 "jaeger": "Jaeger egg (egg shop): glossy gunmetal-steel shell made of bolted armor plates, with a swirling stripe of "
           "stormy energy split into four elements (crackling lightning blue, molten lava orange, icy white and churning sea "
           "teal) and glowing rivet spots. A chunky robot-helmet visor with two glowing eyes on top, a little spinning tornado "
           "and a tiny thundercloud hovering beside it, small cracks of glowing magma at the base, and a round glowing reactor "
           "core set in the front. An electric orange-and-blue storm glow; a battle-ready egg.",
 "toy": "Toy egg (egg shop): glossy shell in bright primary toy colors, red, royal blue and sunny yellow, with a swirling "
        "stripe like a candy-striped spinning top and little round building-brick studs as spots. A tiny wind-up key sticking out "
        "of the back, a little red-and-white parachute floating on top as a topper, a small rubber duck and a spinning yo-yo "
        "sitting beside it, and a few scattered marbles and a jack-in-the-box spring peeking from a crack at the base. A warm, "
        "cheerful playroom glow; an egg straight out of a toy box.",
 "alchemy": "Alchemy egg (egg shop): glossy brass-and-copper shell with a swirling stripe of glowing bubbling potion (violet "
            "and emerald green), etched with small golden alchemy circles and rune spots. A little bubbling glass flask with a cork "
            "on top as a topper, a curled copper pipe winding around one side, a tiny leather spellbook and a mortar and pestle at "
            "the base, and a few drifting purple sparkles and potion bubbles floating up. A mysterious violet-and-gold glow; an egg "
            "brewed in a wizard's laboratory.",
 "prism": "Prism egg (egg shop): glossy shell made of faceted iridescent crystal that shimmers opal pink, lilac, mint and gold "
          "like a soap bubble, with a swirling stripe of rainbow light and small cut-gem spots. A pair of tiny crystal dragon wings "
          "on the sides, a little crystal horn and a crown of prism shards on top as a topper, and a soft rainbow light beam "
          "refracting out of it onto the ground. A dazzling pastel rainbow glow; the most beautiful, exotic egg.",
 "patient": "Patient egg (egg shop): glossy hospital-white shell with a swirling stripe of mint-green and soft baby-blue like "
            "scrubs, and little red plus-sign spots. A crisp white bandage wrapped around the middle with a small pink heart "
            "plaster stuck on it, a tiny nurse cap on top as a topper, a little stethoscope draped around one side, an ID wristband "
            "with a heart tag, and a small cartoon thermometer poking out. A soft, clean minty glow; a funny get-well-soon egg.",
 "christmas": "Christmas egg: candy-cane red shell with white and green swirling stripes and white spots. A little gold "
              "star on top, a sprig of holly with red berries on one side and a dusting of snow on the top "
              "(limited-time Christmas egg; already made).",
}
EGGS = list(EGG_PROMPTS)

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
def kaiju_pet(entry, ultra=False):
    char, kaiju, monster, hero, body, look, power, colors = entry
    return {"id": f"{slug(char)}-{slug(kaiju)}", "kind": "kaiju", **({"ultra": True} if ultra else {}), "base": kaiju, "baseName": char,
            "animal": kaiju, "name": f"{char} {kaiju}",
            "prompt": f"A chibi fusion creature: half {monster}, half {hero}. Monster body: {body}. Hero style: {look}. "
                      f"Power effect: {power}. Colors: {colors}."}
pets += [kaiju_pet(k) for k in KAIJU] + [kaiju_pet(ULTRA, ultra=True)]
# Limited-time event pets: only drop during their event's dates (config eggs.events). Art was made outside the prompt list.
EVENTS = {
 "christmas": [("Yeti", "Kevin"), ("Ebenezer", "Ghost"), ("Snowboarder", "Skeleton"), ("Fall Guys", "Narwhal"),
               ("Krampus", "Among Us"), ("Jolene", "Reindeer"), ("Blue", "Reindeer"), ("Among Us", "Santa"),
               ("Minion", "Snowman"), ("Sour Patch Kid", "Skier")],
}
for ev, lst in EVENTS.items():
    for a, b in lst:
        pets.append({"id": f"{slug(a)}-{slug(b)}", "kind": "event", "event": ev, "base": a, "baseName": a, "animal": b,
                     "name": f"{a} {b}", "prompt": ""})
# Candy hybrids: cartoon characters as candy (shop Candy egg, or rarer than artist pets in tier eggs). Art made by hand.
# (file name the art came in, character, candy)
CANDY = [
 ("baymax", "Baymax", "Mochi"), ("bignate", "Big Nate", "Jawbreaker"), ("charlie", "Charlie Brown", "Candy Stick"),
 ("chocolate penguin", "Rico", "Chocolate Truffle"), ("commander penguin", "Skipper", "Peppermint"),
 ("cookie and cream penguine", "Private", "Cookies and Cream"), ("smart penguin", "Kowalski", "Licorice Allsort"),
 ("dogman", "Dog Man", "Chocolate Bar"), ("don", "Donatello", "Grape Taffy"), ("leo", "Leonardo", "Rock Candy"),
 ("raph", "Raphael", "Cherry Gummy"), ("mikey", "Michelangelo", "Lollipop"), ("donald", "Donald Duck", "Lemon Drop"),
 ("dumbo", "Dumbo", "Cotton Candy"), ("greg", "Greg Heffley", "Gummy Bear"), ("rodrick", "Rodrick", "Licorice"),
 ("rowley", "Rowley", "Marshmallow"), ("manny", "Manny", "Candy Buttons"), ("mcqueen", "Lightning McQueen", "Cinnamon Candy"),
 ("mickey", "Mickey Mouse", "Chocolate"), ("mike", "Mike Wazowski", "Gumball"), ("sully", "Sully", "Cotton Candy"),
 ("nemo", "Nemo", "Gummy"), ("ratatouille", "Remy", "Cheese Fudge"), ("simba", "Simba", "Honey Candy"),
 ("snoopy", "Snoopy", "Marshmallow"), ("woodstock", "Woodstock", "Candy Corn"), ("underpants", "Captain Underpants", "Ice Cream Sandwich"),
 ("walle", "WALL-E", "Butterscotch"), ("woody", "Woody", "Caramel"),
]
for _file, who, candy in CANDY:
    pets.append({"id": f"{slug(who)}-{slug(candy)}", "kind": "candy", "base": who, "baseName": who, "animal": candy,
                 "name": f"{who} {candy}", "prompt": ""})
# Fruit hybrids: video game characters as fruit (shop Fruit egg, or as rare as candy hybrids in tier eggs). Art made by hand.
# In Pet Siege they're Farms: they don't attack, they grow cash. (file name the art came in, character, fruit)
FRUIT = [
 ("kirby", "Kirby", "Peach"), ("sonic", "Sonic", "Blueberry"), ("mario", "Mario", "Strawberry"), ("luigi", "Luigi", "Pear"),
 ("kunckles", "Knuckles", "Rambutan"), ("pikachu", "Pikachu", "Lemon"), ("sackboy", "Sackboy", "Kiwi"), ("pacman", "Pac-Man", "Orange"),
 ("bowser", "Bowser", "Durian"), ("repo", "REPO Bot", "Longan"), ("animalcrossing", "Animal Crossing Pup", "Watermelon"),
 ("steve", "Steve", "Apple"), ("peashooter", "Peashooter", "Green Grape"), ("starfruit", "Sunflower", "Starfruit"),
 ("redangrybird", "Red", "Pomegranate"), ("angrybirdpig", "Green Pig", "Lime"), ("creeper", "Creeper", "Soursop"),
 ("noobroblox", "Roblox Noob", "Papaya"), ("omnom", "Om Nom", "Gooseberry"), ("crossybird chicken", "Crossy Road Chicken", "Lychee"),
 ("foodfight", "Food Fight", "Tomato"), ("fallguys", "Fall Guy", "Kumquat"), ("triggerhappy", "Trigger Happy", "Chili Pepper"),
 ("chuck", "Chuck", "Pineapple"), ("huckleberry blue triple angry birds", "The Blues", "Huckleberry"), ("bomb", "Bomb", "Mangosteen"),
 ("peeley", "Peeley", "Banana"), ("bendy", "Bendy", "Black Sapote"), ("piggy", "Piggy", "Dragon Fruit"), ("gangbeast", "Gang Beast", "Plum"),
]
for _file, who, fruit in FRUIT:
    pets.append({"id": f"{slug(who)}-{slug(fruit)}", "kind": "fruit", "base": who, "baseName": who, "animal": fruit,
                 "name": f"{who} {fruit}", "prompt": ""})
# Horror plushies: horror characters as plush toys (shop Plush egg, or as rare as candy/fruit hybrids in tier eggs). Art made by hand.
# In Pet Siege they're Summoners: they don't attack, they send walkers out of the hut. (file name the art came in, character)
PLUSH = [
 ('alien', 'Alien'),
 ('bigfoot', 'Bigfoot'),
 ('bonnie', 'Bonnie'),
 ('chica', 'Chica'),
 ('chucky', 'Chucky'),
 ('chupacabra', 'Chupacabra'),
 ('cyclops', 'Cyclops'),
 ('cthulu', 'Cthulhu'),
 ('devil', 'Devil'),
 ('el silbon', 'El Silbon'),
 ('foxy', 'Foxy'),
 ('frank', 'Frankenstein'),
 ('freddy', 'Freddy'),
 ('gargoyle', 'Gargoyle'),
 ('ghostface', 'Ghostface'),
 ('goblin', 'Goblin'),
 ('grim reaper', 'Grim Reaper'),
 ('headlesshorseman', 'Headless Horseman'),
 ('it', 'Pennywise'),
 ('medusa', 'Medusa'),
 ('minotaur', 'Minotaur'),
 ('mummy', 'Mummy'),
 ('plaguedoctor', 'Plague Doctor'),
 ('scarecrow', 'Scarecrow'),
 ('siren', 'Siren Head'),
 ('slenderman', 'Slenderman'),
 ('troll', 'Troll'),
 ('vamp', 'Vampire'),
 ('werewolf', 'Werewolf'),
 ('zombie', 'Zombie'),
]
for _file, who in PLUSH:
    pets.append({"id": f"{slug(who)}-plush", "kind": "plush", "base": who, "baseName": who, "animal": "Plush",
                 "name": f"{who} Plush", "prompt": ""})
# Olympians: Greek gods and mythic figures as Plants vs. Zombies 2 style plants (shop Olympian egg, or as rare as
# candy/fruit hybrids and plushies in tier eggs). Art made by hand. (file name the art came in, plant, god)
OLYMPIAN = [
 ('bloomingheart-aphrodite', 'Blooming Heart', 'Aphrodite'),
 ('boomballoonflower-selene', 'Boom Balloon Flower', 'Selene'),
 ('cabbagepult-demeter', 'Cabbage-pult', 'Demeter'),
 ('caulipower-circe', 'Caulipower', 'Circe'),
 ('dandelion-artemis', 'Dandelion', 'Artemis'),
 ('doomshroom-thanatos', 'Doom-shroom', 'Thanatos'),
 ('goldbloom-nike', 'Gold Bloom', 'Nike'),
 ('goldleaf-midas', 'Gold Leaf', 'Midas'),
 ('grapeshot-dionysus', 'Grapeshot', 'Dionysus'),
 ('grimrose-hades', 'Grimrose', 'Hades'),
 ('helios-solartomato', 'Solar Tomato', 'Helios'),
 ('hocuscrocus-hecate', 'Hocus Crocus', 'Hecate'),
 ('hotdate-eros', 'Hot Date', 'Eros'),
 ('hypnoshroom-hypnos', 'Hypno-shroom', 'Hypnos'),
 ('iceberglettuce-poseidon', 'Iceberg Lettuce', 'Poseidon'),
 ('kiwibeast-ares', 'Kiwibeast', 'Ares'),
 ('lightningreed-zeus', 'Lightning Reed', 'Zeus'),
 ('magnetshroom-athena', 'Magnet-shroom', 'Athena'),
 ('magnifyinggrass-iris', 'Magnifying Grass', 'Iris'),
 ('moonflower-hera', 'Moonflower', 'Hera'),
 ('nightshade-nyx', 'Nightshade', 'Nyx'),
 ('powerliliy-gaia', 'Power Lily', 'Gaia'),
 ('primalsunflower-pan', 'Primal Sunflower', 'Pan'),
 ('rotobaga-icarus', 'Rotobaga', 'Icarus'),
 ('solarsage-hestia', 'Solar Sage', 'Hestia'),
 ('stallia-persephone', 'Stallia', 'Persephone'),
 ('sunshroom-apollo', 'Sun-shroom', 'Apollo'),
 ('threepeater-cerberus', 'Threepeater', 'Cerberus'),
 ('torchwood-hephaestus', 'Torchwood', 'Hephaestus'),
 ('tumbleweed-hermes', 'Tumbleweed', 'Hermes'),
]
for _file, plant, god in OLYMPIAN:
    pets.append({"id": slug(f"{plant} {god}"), "kind": "olympian", "base": god, "baseName": god, "animal": plant,
                 "name": f"{plant} {god}", "prompt": ""})
# The Seven Deadly Sins: the rarest pets (shop Sin egg, or a tiny chance in tier eggs). Art made by hand; the file
# names are the ids. (id, sin, animal)
SINS = [
 ('pride', 'Pride', 'Lion'), ('greed', 'Greed', 'Dragon'), ('lust', 'Lust', 'Fox'), ('envy', 'Envy', 'Serpent'),
 ('gluttony', 'Gluttony', 'Boar'), ('wrath', 'Wrath', 'Bull'), ('sloth', 'Sloth', 'Sloth'),
]
for pid, sin, animal in SINS:
    pets.append({"id": pid, "kind": "sin", "base": sin, "baseName": sin, "animal": animal, "name": sin, "prompt": ""})
# Space Titans: cosmic monsters, one per planet or space object. Art made by hand. id = titan-<name>
TITANS = ['Astronaut', 'Black Hole', 'Earth', 'Galaxy', 'Jupiter', 'Mars', 'Mercury', 'Moon', 'Neptune', 'Saturn', 'Solar Flare',
          'Star', 'Sun', 'Supernova', 'Uranus', 'Venus', 'White Hole']
for t in TITANS:
    pets.append({"id": f"titan-{slug(t)}", "kind": "titan", "base": t, "baseName": t, "animal": "Space Titan", "name": f"{t} Titan", "prompt": ""})
# Gem Fossils: a gem or precious metal x an extinct animal. Art made by hand. id = <gem>-<animal>
GEMS = [
 ('Amber', 'Sabertooth'), ('Amethyst', 'Spinosaurus'), ('Azurite', 'Brachiosaurus'), ('Diamond', 'Woolly Mammoth'), ('Opal', 'Dodo'),
 ('Fluorite', 'Golden Toad'), ('Garnet', 'Pyrenean Ibex'), ('Gold', 'Triceratops'), ('Topaz', 'Irish Elk'), ('Jade', 'Velociraptor'),
 ('Malachite', 'Sarcosuchus'), ('Marble', 'Dire Wolf'), ('Lapis', 'Meganeura'), ('Obsidian', 'T-Rex'), ('Peridot', 'Doedicurus'),
 ('Ruby', 'Pterodactyl'), ('Sapphire', 'Stegosaurus'), ('Silver', 'Moa'), ('Copper', 'Tasmanian Tiger'),
]
for g, a in GEMS:
    pets.append({"id": f"{slug(g)}-{slug(a)}", "kind": "gem", "base": g, "baseName": g, "animal": a, "name": f"{g} {a}", "prompt": ""})
# Disaster Jaegers: Pacific Rim style giant robots x natural disasters. Art made by hand. id = jaeger-<disaster>
JAEGERS = ['Avalanche', 'Blizzard', 'Cyclone', 'Drought', 'Earthquake', 'Flood', 'Hailstorm', 'Heatwave', 'Landslide', 'Sandstorm',
           'Thunderstorm', 'Tornado', 'Tsunami', 'Volcanic Eruption', 'Wildfire']
for d in JAEGERS:
    pets.append({"id": f"jaeger-{slug(d)}", "kind": "jaeger", "base": d, "baseName": d, "animal": "Jaeger", "name": f"{d} Jaeger", "prompt": ""})
# Living Toys (28): toys come to life. Alchemist Creations (23): creatures brewed in an alchemy lab. Prismatic Beasts (16):
# exotic creatures made of opal and crystal. Art made by hand; the file names are the ids. (id, name)
TOYS = [
 ('toy-parachute-trooper', 'Parachute Trooper'),
 ('toy-rubber-stamp', 'Rubber Stamp'),
 ('toy-bubble-wand', 'Bubble Wand'),
 ('toy-water-blaster', 'Water Blaster'),
 ('toy-fingertrap', 'Finger Trap'),
 ('toy-beadmaze', 'Bead Maze'),
 ('toy-windup-penguin', 'Wind-Up Penguin'),
 ('toy-nestingdoll', 'Nesting Doll'),
 ('toy-pogohopper', 'Pogo Hopper'),
 ('toy-barrelmonkey', 'Barrel Monkey'),
 ('toy-dominos', 'Dominoes'),
 ('toy-marbles', 'Marbles'),
 ('toy-ufo', 'Toy UFO'),
 ('toy-nutcracker', 'Nutcracker'),
 ('toy-chestmimic', 'Toy Chest Mimic'),
 ('toy-snowglobe', 'Snow Globe'),
 ('toy-clawmachine', 'Claw Machine'),
 ('toy-drawingboard', 'Drawing Board'),
 ('toy-submarine', 'Toy Submarine'),
 ('toy-jackinthebox', 'Jack-in-the-Box'),
 ('toy-pinwheel', 'Pinwheel'),
 ('toy-legos', 'Building Bricks'),
 ('toy-teddybear', 'Teddy Bear'),
 ('toy-rockinghorse', 'Rocking Horse'),
 ('toy-sockpuppet', 'Sock Puppet'),
 ('toy-yoyo', 'Yo-Yo'),
 ('toy-toysoldier', 'Toy Soldier'),
 ('toy-rubberduck', 'Rubber Duck'),
]
ALCHEMY = [
 ('alchemy-solvent', 'Solvent'),
 ('alchemy-salt', 'Salt'),
 ('alchemy-grimroire', 'Grimoire'),
 ('alchemy-sublimation', 'Sublimation'),
 ('alchemy-catalystmoth', 'Catalyst Moth'),
 ('alchemy-calcination', 'Calcination'),
 ('alchemy-athanor', 'Athanor'),
 ('alchemy-elixerangel', 'Elixir Angel'),
 ('alchemy-aetherwisp', 'Aether Wisp'),
 ('alchemy-alchemicalchimera', 'Alchemical Chimera'),
 ('alchemy-sulfursalamander', 'Sulfur Salamander'),
 ('alchemy-vaporphantom', 'Vapor Phantom'),
 ('alchemy-crystalexperiment', 'Crystal Experiment'),
 ('alchemy-mortarbrute', 'Mortar Brute'),
 ('alchemy-runeguardian', 'Rune Guardian'),
 ('alchemy-flaskmimic', 'Flask Mimic'),
 ('alchemy-powerbomber', 'Powder Bomber'),
 ('alchemy-automaton', 'Automaton'),
 ('alchemy-elixrserpent', 'Elixir Serpent'),
 ('alchemy-mushroombrewer', 'Mushroom Brewer'),
 ('alchemy-cauldronbeast', 'Cauldron Beast'),
 ('alchemy-golem', 'Ruby Golem'),
 ('alchemy-potionimp', 'Potion Imp'),
]
PRISMS = [
 ('prism-chimera', 'Prism Chimera'),
 ('prism-dragon', 'Prism Dragon'),
 ('prism-phoenix', 'Prism Phoenix'),
 ('prism-colossus', 'Prism Colossus'),
 ('prism-wispwing', 'Prism Wispwing'),
 ('prism-seraph', 'Prism Seraph'),
 ('prism-stalker', 'Prism Stalker'),
 ('prism-drifter', 'Prism Drifter'),
 ('prism-wyvern', 'Prism Wyvern'),
 ('prism-owl', 'Prism Owl'),
 ('prism-scorpion', 'Prism Scorpion'),
 ('prism-axolotyl', 'Prism Axolotl'),
 ('prism-scarab', 'Prism Scarab'),
 ('prism-mantis', 'Prism Mantis'),
 ('prism-wolf', 'Prism Wolf'),
 ('prism-opalback', 'Opalback'),
]
for kind, animal, L in (("toy", "Living Toy", TOYS), ("alchemy", "Alchemist Creation", ALCHEMY), ("prism", "Prismatic Beast", PRISMS)):
    for pid, name in L:
        pets.append({"id": pid, "kind": kind, "base": name, "baseName": name, "animal": animal, "name": name, "prompt": ""})
# Patients (28): Dr. Mutagen's numbered lab experiments, plus the doctor himself (ULTRA). Art made by hand. id = patient-<number>
PATIENTS = [
 ('000', 'Specimen Zero'),
 ('001', 'Brainling'),
 ('002', 'Tri-Eye'),
 ('003', 'Cyber Bunny'),
 ('004', 'Molten Goo'),
 ('005', 'Splice Twins'),
 ('006', 'Glass Bones'),
 ('007', 'Overgrowth'),
 ('008', 'Toxic Pup'),
 ('009', 'Patchwork Fox'),
 ('010', 'Crystal Creep'),
 ('011', 'Magnet Mutt'),
 ('012', 'Stretch'),
 ('013', 'Glitch Pup'),
 ('014', 'Gumball Frog'),
 ('015', 'Spiderbun'),
 ('016', 'Big Mouth'),
 ('017', 'Many-Arms'),
 ('018', 'Bubble Suit'),
 ('019', 'Jelly Bun'),
 ('020', 'Virus'),
 ('021', 'Bee Swarm'),
 ('022', 'Spore Shroom'),
 ('023', 'Grinner'),
 ('024', 'Regen Axolotl'),
 ('025', 'Bulk Bulldog'),
 ('999', 'Final Experiment'),
]
for num, name in PATIENTS:
    pets.append({"id": f"patient-{num}", "kind": "patient", "base": name, "baseName": name, "animal": f"Patient {num}", "name": name, "prompt": ""})
pets.append({"id": "patient-dr-mutagen", "kind": "patient", "ultra": True, "base": "Dr. Mutagen", "baseName": "Dr. Mutagen", "animal": "Mad Scientist", "name": "Dr. Mutagen", "prompt": ""})
ids = [p["id"] for p in pets]
assert len(ids) == len(set(ids)), "duplicate pet ids"

out = {"_help": "Fixed pet roster. Generated by engine/make_roster.py; edit that file, not this one. Art goes in docs/art/pets/<id>.png",
       "artists": artists, "pets": [{k: v for k, v in p.items() if k != "prompt"} for p in pets]}
with open(os.path.join(ROOT, "docs", "roster.json"), "w") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)

nb = sum(p["kind"] == "brawler" for p in pets); na = sum(p["kind"] == "artist" for p in pets); nk = sum(p["kind"] == "kaiju" for p in pets)
ne = sum(p["kind"] == "event" for p in pets); nc = sum(p["kind"] == "candy" for p in pets); nf = sum(p["kind"] == "fruit" for p in pets); npl = sum(p["kind"] == "plush" for p in pets); nol = sum(p["kind"] == "olympian" for p in pets)
nsn = sum(p["kind"] == "sin" for p in pets); nti = sum(p["kind"] == "titan" for p in pets); ngm = sum(p["kind"] == "gem" for p in pets); nja = sum(p["kind"] == "jaeger" for p in pets)
nty = sum(p["kind"] == "toy" for p in pets); nal = sum(p["kind"] == "alchemy" for p in pets); npr = sum(p["kind"] == "prism" for p in pets); npa = sum(p["kind"] == "patient" for p in pets)
md = [f"# Brawl Pets: image prompts\n",
      f"{len(pets)} pets ({nb} brawler hybrids, {na} artist pets, {nk} kaiju hybrids, {nc} candy hybrids, {nf} fruit hybrids, {npl} horror plushies, {nol} Olympians, {nti} Space Titans, {ngm} Gem Fossils, {nja} Disaster Jaegers, {nty} Living Toys, {nal} Alchemist Creations, {npr} Prismatic Beasts, {npa} Patients, {nsn} Deadly Sins, {ne} limited-time event pets) + 5 eggs.\n",
      "## How to use\n",
      "1. For every image, paste the **master style** first, then the pet's line.",
      "2. Ask for a **square PNG with a transparent background** (1024×1024 is perfect).",
      "3. Save it with the **exact filename** shown, into the folder shown:",
      "   - pets: `~/Developer/brawlpets/docs/art/pets/`",
      "   - eggs: `~/Developer/brawlpets/docs/art/eggs/`",
      "4. Run this after adding art. It shrinks the images and makes the small thumbnails the grids use (keeps the site fast on phones):",
      "   ```bash\n   bash ~/Developer/brawlpets/shrink-art.sh\n   ```",
      "5. Tell Claude the art is in; it shrinks, commits and pushes it. A pet only starts dropping once its art is in; until then it shows as a ??? silhouette in the Index.\n",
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
      "Each egg is a little collectible toy, like the Christmas egg: a glossy shell with a swirling pattern, plus real 3D "
      "decorations stuck onto it. The decorations get bigger and fancier with rarity, so you can tell the tier at a glance "
      "even when the egg is small.\n",
      "Paste the **egg style**, then the egg's line. For the best match, also attach `christmas.png` and add: "
      "*\"Match this egg's style, shape, gloss and level of detail. Use only its style, not its colors or Christmas decorations.\"*\n",
      "Egg style:\n", "```", EGG_STYLE, "```\n"]
for t, line in EGG_PROMPTS.items():
    md += [f"### `{t}.png`\n", "```", line, "```\n"]
md += ["Tips: if the decorations come out flat or printed on, say *\"make the decorations real 3D objects sitting on the shell, "
       "like the star and holly on the Christmas egg\"*. If the egg gets lost behind them, say *\"keep the egg shape clear and "
       "most of the shell visible\"*. Common should look nice but simple, and Legendary the most special.\n"]
md += ["", f"## Brawler pets ({nb})\n", "| File | Prompt |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['prompt']} |" for p in pets if p["kind"] == "brawler"]
md += ["", f"## Artist pets ({na}), add the artist line from above\n", "| File | Prompt |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['prompt']} |" for p in pets if p["kind"] == "artist"]
md += ["", f"## Kaiju hybrids ({nk}), add the kaiju line below\n",
       "Rarer than artist pets. Paste the **master style**, then this kaiju line, then the pet's prompt.\n",
       "```", KAIJU_NOTE, "```\n",
       "Tips: if the two halves don't both show, say *\"make the hero's hair, hat and outfit bigger and bolder\"*. "
       "If it looks too realistic or scary, say *\"cuter chibi, rounder, bigger eyes, like a vinyl toy\"*.\n"]
for p in pets:
    if p["kind"] == "kaiju":
        md += [f"### `{p['id']}.png`{' (special: ULTRA tag)' if p.get('ultra') else ''}\n", "```", p["prompt"], "```\n"]
md += ["", f"## Limited-time event pets ({ne})\n", "Art made separately; files listed so the names match.\n", "| File | Event |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['event'].title()} |" for p in pets if p["kind"] == "event"]
md += ["", f"## Candy hybrids ({nc})\n", "Art made by hand (\"make a ___ candy inspired by ___ hybrid\").\n", "| File | Character | Candy |", "|---|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} | {p['animal']} |" for p in pets if p["kind"] == "candy"]
md += ["", f"## Fruit hybrids ({nf})\n", "Art made by hand (video game character x fruit).\n", "| File | Character | Fruit |", "|---|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} | {p['animal']} |" for p in pets if p["kind"] == "fruit"]
md += ["", f"## Horror plushies ({npl})\n", "Art made by hand (horror character x plush toy).\n", "| File | Character |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} |" for p in pets if p["kind"] == "plush"]
md += ["", f"## Olympians ({nol})\n", "Art made by hand (Greek god x Plants vs. Zombies 2 style plant).\n", "| File | Plant | God |", "|---|---|---|"]
md += [f"| `{p['id']}.png` | {p['animal']} | {p['baseName']} |" for p in pets if p["kind"] == "olympian"]
md += ["", f"## Space Titans ({nti})\n", "Art made by hand (a planet or space object as a giant cosmic monster).\n", "| File | Titan |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} |" for p in pets if p["kind"] == "titan"]
md += ["", f"## Gem Fossils ({ngm})\n", "Art made by hand (a gem or precious metal x an extinct animal).\n", "| File | Gem | Animal |", "|---|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} | {p['animal']} |" for p in pets if p["kind"] == "gem"]
md += ["", f"## Disaster Jaegers ({nja})\n", "Art made by hand (a Pacific Rim style giant robot x a natural disaster).\n", "| File | Disaster |", "|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} |" for p in pets if p["kind"] == "jaeger"]
for kind, n, title_, how in (("toy", nty, "Living Toys", "a toy come to life"), ("alchemy", nal, "Alchemist Creations", "a creature brewed in an alchemy lab"), ("prism", npr, "Prismatic Beasts", "an exotic creature made of opal and crystal"), ("patient", npa, "Patients", "Dr. Mutagen's numbered lab experiments; Dr. Mutagen is ULTRA")):
    md += ["", f"## {title_} ({n})\n", f"Art made by hand ({how}).\n", "| File | Name |", "|---|---|"]
    md += [f"| `{p['id']}.png` | {p['name']} |" for p in pets if p["kind"] == kind]
md += ["", f"## Seven Deadly Sins ({nsn})\n", "Art made by hand. The rarest pets.\n", "| File | Sin | Animal |", "|---|---|---|"]
md += [f"| `{p['id']}.png` | {p['baseName']} | {p['animal']} |" for p in pets if p["kind"] == "sin"]
with open(os.path.join(ROOT, "PET_PROMPTS.md"), "w") as f:
    f.write("\n".join(md) + "\n")
print(f"{len(pets)} pets: {nb} brawler, {na} artist, {nk} kaiju, {nc} candy, {nf} fruit, {npl} plush, {nol} olympian, {nti} titan, {ngm} gem, {nja} jaeger, {nty} toy, {nal} alchemy, {npr} prism, {npa} patient, {nsn} sin, {ne} event")
