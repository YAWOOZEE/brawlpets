# Brawl Pets: image prompts

472 pets (111 brawler hybrids, 62 artist pets, 16 kaiju hybrids, 30 candy hybrids, 30 fruit hybrids, 30 horror plushies, 30 Olympians, 17 Space Titans, 19 Gem Fossils, 15 Disaster Jaegers, 28 Living Toys, 23 Alchemist Creations, 16 Prismatic Beasts, 28 Patients, 7 Deadly Sins, 10 limited-time event pets) + 5 eggs.

## How to use

1. For every image, paste the **master style** first, then the pet's line.
2. Ask for a **square PNG with a transparent background** (1024×1024 is perfect).
3. Save it with the **exact filename** shown, into the folder shown:
   - pets: `~/Developer/brawlpets/docs/art/pets/`
   - eggs: `~/Developer/brawlpets/docs/art/eggs/`
4. Run this after adding art. It shrinks the images and makes the small thumbnails the grids use (keeps the site fast on phones):
   ```bash
   bash ~/Developer/brawlpets/shrink-art.sh
   ```
5. Tell Claude the art is in; it shrinks, commits and pushes it. A pet only starts dropping once its art is in; until then it shows as a ??? silhouette in the Index.

## Master style (use for every pet)

```
Cute chibi creature, a hybrid pet for a mobile collecting game. Polished stylized 3D render, like a high-end mobile pet game: soft rounded shapes, big glossy eyes, smooth clay-like materials with subtle subsurface glow, rich saturated colors. Soft studio lighting with a gentle rim light. Front 3/4 view, full body visible, standing, centered in a square frame with a little empty space around it. TRANSPARENT background, no ground, no shadow on the floor. No text, no words, no letters, no watermark (simple graphic symbols on clothing are fine).
```

Add this line for artist pets:

```
This pet is a cute chibi tribute to a rapper's signature style. Fans should recognize the artist from the HAIR, accessories, outfit, symbols and colors, so make those big, bold and exact, exaggerated like a toy. Keep the animal's own cute face and body; don't draw a realistic human face.
```

### Getting artist pets to look like the artist

- **Attach a reference.** This helps the most. Upload the artist's album cover or a photo along with the prompt, and add: *"Use this only for the hair, accessories, outfit and colors. Keep the animal's face."* If the tool refuses a photo of a real person, use an album cover instead.
- **Hair first.** Hair is what makes a pet read as the artist. If it comes out wrong, regenerate and say *"make the hair bigger and exactly as described"*.
- **One fix at a time.** If one detail is off, ask for just that change ("add the pink diamond on the forehead") instead of rewriting the prompt.
- **Keep the art style.** If a result drifts from the brawler pets' look, paste the master style again.

## Eggs

Each egg is a little collectible toy, like the Christmas egg: a glossy shell with a swirling pattern, plus real 3D decorations stuck onto it. The decorations get bigger and fancier with rarity, so you can tell the tier at a glance even when the egg is small.

Paste the **egg style**, then the egg's line. For the best match, also attach `christmas.png` and add: *"Match this egg's style, shape, gloss and level of detail. Use only its style, not its colors or Christmas decorations."*

Egg style:

```
A single cute collectible egg for a mobile pet game, like a glossy vinyl toy: polished stylized 3D render, rounded egg shape slightly wider at the bottom, glossy candy-like shell with a few soft round spots and a bold swirling stripe that wraps around it, real 3D decorations sitting on the shell, soft studio lighting with a bright highlight and a gentle rim light, rich saturated colors, slight three-quarter view, centered, fills most of the frame, TRANSPARENT background, no ground, no shadow, no text.
```

### `common.png`

```
Common egg: soft mint-green shell with a cream-white swirling stripe and pale green spots. A tiny green sprout with two round leaves on top, and a little cluster of white daisies with yellow centers on one side. Fresh, simple and friendly, with no glow.
```

### `rare.png`

```
Rare egg: sky-blue shell with a white swirling stripe and light-blue spots. A fluffy white cartoon cloud wraps around the top like a cap, with a pair of small white feathered wings on the sides. A tiny silver star twinkles on the cloud. Light, airy and a little shiny.
```

### `epic.png`

```
Epic egg: deep violet shell with a swirling stripe of glittering purple galaxy (tiny stars inside it) and lavender spots. A cluster of glowing pink-and-purple crystal shards grows from the top like a crown, a small crescent moon charm hangs on one side, and a few sparkles float around it. A soft purple glow.
```

### `mythic.png`

```
Mythic egg: dark crimson-red shell covered in small dragon scales, with a swirling stripe of glowing orange magma cracks. Two curved black-and-gold horns on top, a fiery red gem set in the front framed in gold, and small flickering flames licking up around the base. A warm red glow.
```

### `legendary.png`

```
Legendary egg: radiant polished-gold shell with a swirling stripe of white pearl and ornate gold filigree engraved on it. A jeweled golden crown on top set with a big diamond and rubies, small golden angel wings on the sides, and a ring of light rays and glittering sparkles behind it. The most magical egg: a bright golden glow.
```

### `artist.png`

```
Artist egg (egg shop): glossy purple-and-black shell with a swirling stripe of gold music notes and a few white star spots. A small golden microphone on top like a topper, a pair of chunky gold headphones wrapped around the egg, and a sparkly diamond chain hanging across the front. Stage-light purple glow.
```

### `kaiju.png`

```
Kaiju egg (egg shop): dark jungle-green shell with rough monster scales and a swirling stripe of glowing toxic-green energy cracks. A row of jagged spikes like a dinosaur's back running over the top, a big clawed footprint pressed into the front, and small rocks floating around it. A powerful green glow; the toughest-looking egg.
```

### `candy.png`

```
Candy egg (egg shop): glossy bubblegum-pink shell with a swirling candy-cane stripe of pink, white and mint green, and rainbow sprinkle spots. A swirly lollipop stuck in the top like a topper, a wrapped hard candy and a few gumdrops stuck to the sides, and a drizzle of melted chocolate dripping down from the top. Sweet pink glow.
```

### `olympian.png`

```
Olympian egg (egg shop): glossy white marble shell with a swirling stripe of polished gold Greek key pattern and soft gold-flecked spots. A golden laurel wreath crowning the top like a topper, a tiny white Greek temple column on one side wrapped in a flowering green vine with small leaves and a little sunflower, and a small golden lightning bolt charm hanging on the front. A heavenly warm gold-and-violet glow.
```

### `sin.png`

```
Sin egg (egg shop): glossy obsidian-black shell with a swirling stripe of molten crimson and deep violet, and seven small glowing gem spots in the sins' colors (purple, gold, pink, green, orange, red, blue). A pair of small curved demon horns on top, little bat wings on the sides, a thin golden halo tilted and cracked above it, and wisps of dark smoke curling around the base. An ominous crimson-and-violet glow; the rarest, most forbidden egg.
```

### `titan.png`

```
Titan egg (egg shop): glossy deep-space navy shell with a swirling stripe of glowing nebula (pink, purple and teal clouds full of tiny stars) and small twinkling star spots. A little ringed planet like Saturn tilted on top as a topper, a crescent moon and a tiny comet with a glowing tail orbiting around it on a thin golden ring, and a few floating star sparkles. A cosmic blue-and-purple glow; an egg that holds a whole galaxy.
```

### `gem.png`

```
Gem egg (egg shop): glossy stone-and-amber shell with a swirling stripe of shining gold, and spots that are small cut gems set into the shell (ruby red, sapphire blue, emerald green, amethyst purple). A cluster of big sparkling crystals (diamond, amethyst and topaz) growing from the top like a crown, a little fossil skull and an ammonite shell pressed into the front like a museum fossil, and a glittering amber droplet with a tiny insect inside hanging on one side. A rich gold-and-crystal glow.
```

### `jaeger.png`

```
Jaeger egg (egg shop): glossy gunmetal-steel shell made of bolted armor plates, with a swirling stripe of stormy energy split into four elements (crackling lightning blue, molten lava orange, icy white and churning sea teal) and glowing rivet spots. A chunky robot-helmet visor with two glowing eyes on top, a little spinning tornado and a tiny thundercloud hovering beside it, small cracks of glowing magma at the base, and a round glowing reactor core set in the front. An electric orange-and-blue storm glow; a battle-ready egg.
```

### `toy.png`

```
Toy egg (egg shop): glossy shell in bright primary toy colors, red, royal blue and sunny yellow, with a swirling stripe like a candy-striped spinning top and little round building-brick studs as spots. A tiny wind-up key sticking out of the back, a little red-and-white parachute floating on top as a topper, a small rubber duck and a spinning yo-yo sitting beside it, and a few scattered marbles and a jack-in-the-box spring peeking from a crack at the base. A warm, cheerful playroom glow; an egg straight out of a toy box.
```

### `alchemy.png`

```
Alchemy egg (egg shop): glossy brass-and-copper shell with a swirling stripe of glowing bubbling potion (violet and emerald green), etched with small golden alchemy circles and rune spots. A little bubbling glass flask with a cork on top as a topper, a curled copper pipe winding around one side, a tiny leather spellbook and a mortar and pestle at the base, and a few drifting purple sparkles and potion bubbles floating up. A mysterious violet-and-gold glow; an egg brewed in a wizard's laboratory.
```

### `prism.png`

```
Prism egg (egg shop): glossy shell made of faceted iridescent crystal that shimmers opal pink, lilac, mint and gold like a soap bubble, with a swirling stripe of rainbow light and small cut-gem spots. A pair of tiny crystal dragon wings on the sides, a little crystal horn and a crown of prism shards on top as a topper, and a soft rainbow light beam refracting out of it onto the ground. A dazzling pastel rainbow glow; the most beautiful, exotic egg.
```

### `patient.png`

```
Patient egg (egg shop): glossy hospital-white shell with a swirling stripe of mint-green and soft baby-blue like scrubs, and little red plus-sign spots. A crisp white bandage wrapped around the middle with a small pink heart plaster stuck on it, a tiny nurse cap on top as a topper, a little stethoscope draped around one side, an ID wristband with a heart tag, and a small cartoon thermometer poking out. A soft, clean minty glow; a funny get-well-soon egg.
```

### `christmas.png`

```
Christmas egg: candy-cane red shell with white and green swirling stripes and white spots. A little gold star on top, a sprig of holly with red berries on one side and a dusting of snow on the top (limited-time Christmas egg; already made).
```

Tips: if the decorations come out flat or printed on, say *"make the decorations real 3D objects sitting on the shell, like the star and holly on the Christmas egg"*. If the egg gets lost behind them, say *"keep the egg shape clear and most of the shell visible"*. Common should look nice but simple, and Legendary the most special.


## Brawler pets (111)

| File | Prompt |
|---|---|
| `edgar-black-cat.png` | A black cat hybrid inspired by the Brawl Stars brawler Edgar: emo teen look: messy black hair swoop over one eye, long flowing pink-red scarf, black hoodie. |
| `hank-goldfish.png` | A goldfish hybrid inspired by the Brawl Stars brawler Hank: wears a round glass diving-helmet bubble full of water, orange-and-teal diving suit, chunky little metal boots. |
| `griff-raccoon.png` | A raccoon hybrid inspired by the Brawl Stars brawler Griff: greedy shopkeeper: little green bowler hat, green vest, grey mustache, gold coins spilling from its paws. |
| `surge-electric-eel.png` | A electric eel hybrid inspired by the Brawl Stars brawler Surge: head topped with a glowing blue soda-can dome, pink-and-blue robot armor pieces, crackling electric sparks. |
| `stu-cheetah.png` | A cheetah hybrid inspired by the Brawl Stars brawler Stu: stunt racer: red-and-white crash helmet with a dark visor, racing number decal, small rocket-wheel boosters with flame trails. |
| `mico-ring-tailed-lemur.png` | A ring-tailed lemur hybrid inspired by the Brawl Stars brawler Mico: rock-star monkey vibe: huge headphones, purple vest, holding a microphone, mischievous grin. |
| `gray-penguin.png` | A penguin hybrid inspired by the Brawl Stars brawler Gray: mime: white face paint, black beret, black-and-white striped shirt, red scarf, fancy walking cane. |
| `cosmo-owl.png` | A owl hybrid inspired by the Brawl Stars brawler Cosmo: stargazer robot: one big telescope eye lens glowing purple with tiny stars inside, sleek grey space-armor plates. |
| `mr-p-walrus.png` | A walrus hybrid inspired by the Brawl Stars brawler Mr. P: grumpy hotel bellhop: red bellhop cap with gold band, red jacket with gold buttons, carrying a small suitcase. |
| `doug-dachshund.png` | A dachshund hybrid inspired by the Brawl Stars brawler Doug: hot-dog themed: body tucked in a soft bun with a yellow mustard squiggle on top, tiny white chef apron. |
| `lou-polar-bear-cub.png` | A polar bear cub hybrid inspired by the Brawl Stars brawler Lou: snow-cone themed: a melting pink-and-blue snow cone on its head, icy sparkles, holding a little cone. |
| `squeak-axolotl.png` | A axolotl hybrid inspired by the Brawl Stars brawler Squeak: squishy light-blue goo-blob texture, sticky slime drips, holding a tiny round goo bomb. |
| `frank-grizzly-bear.png` | A grizzly bear hybrid inspired by the Brawl Stars brawler Frank: Frankenstein-style roadie: grey-green fur tint, flat-top black hair, metal neck bolts, giant toy hammer. |
| `bull-bison.png` | A bison hybrid inspired by the Brawl Stars brawler Bull: tough biker: black leather vest, short red mohawk, gold nose ring, chunky toy blaster. |
| `gale-snowy-owl.png` | A snowy owl hybrid inspired by the Brawl Stars brawler Gale: kindly old janitor: bushy grey mustache, blue beanie, red scarf, holding a snowflake-blowing fan machine. |
| `tick-armadillo.png` | A armadillo hybrid inspired by the Brawl Stars brawler Tick: little robot: head shaped like a round red-and-black mine with a fuse, one big glowing eye, tiny metal claws. |
| `chuck-ferret.png` | A ferret hybrid inspired by the Brawl Stars brawler Chuck: ghost train conductor: red conductor cap, see-through glowing blue ghost tail, holding a little railway signpost. |
| `willow-frog.png` | A frog hybrid inspired by the Brawl Stars brawler Willow: lake witch: green-and-purple witch hood, glowing yellow eyes, magic staff topped with a lily pad. |
| `colette-bunny.png` | A bunny hybrid inspired by the Brawl Stars brawler Colette: super-fan: pink hair in two buns, round glasses, oversized pink sweater, clutching a scrapbook. |
| `brock-otter.png` | A otter hybrid inspired by the Brawl Stars brawler Brock: cool beach vibe: black sunglasses, orange jacket, toy rocket launcher on its shoulder. |
| `najia-sphinx-cat.png` | A sphinx cat hybrid inspired by the Brawl Stars brawler Najia: Egyptian style: purple headscarf with a golden sphinx-cat headpiece and a green gem, gold jewelry. |
| `leon-chameleon.png` | A chameleon hybrid inspired by the Brawl Stars brawler Leon: green dinosaur hoodie with orange spikes, holding a swirly lollipop, half of its body shimmering invisible. |
| `lily-fennec-fox.png` | A fennec fox hybrid inspired by the Brawl Stars brawler Lily: thorny flower assassin: purple flower-petal hood, green vines, tiny thorn dagger. |
| `otis-octopus.png` | A octopus hybrid inspired by the Brawl Stars brawler Otis: sea-creature painter: glass dome helmet, purple and pink, holding a paintbrush, colorful paint splashes. |
| `crow-raven-chick.png` | A raven chick hybrid inspired by the Brawl Stars brawler Crow: assassin bird: black cape, spiky green crest, glowing toxic-green daggers. |
| `sirius-lion-cub.png` | A lion cub hybrid inspired by the Brawl Stars brawler Sirius: sun-themed: glowing golden sun-ray mane, bright yellow face, mischievous red eyes, blue tunic. |
| `tara-lynx.png` | A lynx hybrid inspired by the Brawl Stars brawler Tara: mystic: purple turban with a gold gem, black eye patch, tarot cards floating around. |
| `chester-lemur.png` | A lemur hybrid inspired by the Brawl Stars brawler Chester: jester: red-and-yellow jester hat with bells, playful grin, juggling colorful candies. |
| `penny-parrot.png` | A parrot hybrid inspired by the Brawl Stars brawler Penny: pirate: red bandana and pirate hat, little gold coin bag, tiny toy cannon. |
| `amber-red-panda.png` | A red panda hybrid inspired by the Brawl Stars brawler Amber: fire dancer: wild flame-red hair, holding a glowing torch, little fire sparks. |
| `glowy-anglerfish.png` | A anglerfish hybrid inspired by the Brawl Stars brawler Glowy: glowing plant monster: big pink plant-mouth hood, glowing yellow lantern orbs on stalks, tiny round goggles. |
| `belle-wolf.png` | A wolf hybrid inspired by the Brawl Stars brawler Belle: wild-west bounty hunter: brown cowboy hat, long ginger hair, sheriff star badge, toy rifle. |
| `colt-pony.png` | A pony hybrid inspired by the Brawl Stars brawler Colt: cowboy: red pompadour hair, blue jacket, twin toy revolvers. |
| `mortis-bat.png` | A bat hybrid inspired by the Brawl Stars brawler Mortis: vampire undertaker: tall black top hat, purple cape, little shovel. |
| `byron-tortoise.png` | A tortoise hybrid inspired by the Brawl Stars brawler Byron: old-fashioned snake-oil doctor: top hat, curled mustache, brown coat, glowing green potion syringe. |
| `eve-hen.png` | A hen hybrid inspired by the Brawl Stars brawler Eve: alien mom: green tint, two little antennae, pink outfit, sitting on a nest of glowing eggs. |
| `meeple-hamster.png` | A hamster hybrid inspired by the Brawl Stars brawler Meeple: board-game piece: white rounded meeple-shaped body, black hood, purple sign-shaped hat, pink foam finger. |
| `darryl-hermit-crab.png` | A hermit crab hybrid inspired by the Brawl Stars brawler Darryl: robot pirate: a wooden barrel as its shell, pirate captain hat, twin toy blasters. |
| `spike-hedgehog.png` | A hedgehog hybrid inspired by the Brawl Stars brawler Spike: cactus: green cactus-like spines, a pink flower on its head, big happy smile. |
| `trunk-anteater.png` | A anteater hybrid inspired by the Brawl Stars brawler Trunk: ant soldier: red-brown ant helmet with antennae, leaf shield. |
| `moe-mole.png` | A mole hybrid inspired by the Brawl Stars brawler Moe: miner rat: helmet with a drill on top, goggles, purple overalls. |
| `damian-cockatoo.png` | A cockatoo hybrid inspired by the Brawl Stars brawler Damian: glam-rock knight: silver knight helmet, black-and-white face paint stripes, red lightning collar, holding a microphone. |
| `sandy-sloth.png` | A sloth hybrid inspired by the Brawl Stars brawler Sandy: sleepy sandman: purple sleeping cap, starry pajama poncho, golden sand sparkles, eyes half closed. |
| `gus-puppy.png` | A puppy hybrid inspired by the Brawl Stars brawler Gus: friendly ghost kid: soft pale-blue ghostly glow, backward cap, holding a floating balloon. |
| `meg-pug.png` | A pug hybrid inspired by the Brawl Stars brawler Meg: pilot sitting in a chunky pink-and-blue robot mech suit, pink hair. |
| `shelly-shiba-inu.png` | A shiba inu hybrid inspired by the Brawl Stars brawler Shelly: purple bandana, ponytail, purple jacket, toy shotgun. |
| `el-primo-gorilla.png` | A gorilla hybrid inspired by the Brawl Stars brawler El Primo: luchador: blue-and-gold wrestling mask, red cape, shiny championship belt. |
| `poco-chihuahua.png` | A chihuahua hybrid inspired by the Brawl Stars brawler Poco: mariachi: giant sombrero, skull face paint, small guitar. |
| `nita-bear-cub.png` | A bear cub hybrid inspired by the Brawl Stars brawler Nita: young hunter: bear-skin hood with ears, red tunic, feather in its hair. |
| `fang-tiger.png` | A tiger hybrid inspired by the Brawl Stars brawler Fang: kung-fu star: spiky blond hair, red headband, black tracksuit with yellow stripe, flying sneaker kick pose. |
| `pam-hippo.png` | A hippo hybrid inspired by the Brawl Stars brawler Pam: scrap mechanic mom: curly purple hair, headband, tool belt, big toy scrap-gun. |
| `emz-skunk.png` | A skunk hybrid inspired by the Brawl Stars brawler Emz: influencer: purple side-swept hair, green-and-purple outfit, hairspray can. |
| `buzz-crocodile.png` | A crocodile hybrid inspired by the Brawl Stars brawler Buzz: lifeguard: orange dino hoodie, red lifebuoy ring around its waist, whistle. |
| `sprout-turtle.png` | A turtle hybrid inspired by the Brawl Stars brawler Sprout: garden robot: glass dome on its head with a little sprout inside, green-and-grey shell. |
| `piper-swan.png` | A swan hybrid inspired by the Brawl Stars brawler Piper: elegant lady: pastel pink parasol, sun hat with a bow, frilly dress. |
| `bea-bumblebee.png` | A bumblebee hybrid inspired by the Brawl Stars brawler Bea: beekeeper girl: yellow-black striped hoodie, antenna headband, honey jar. |
| `jessie-beaver.png` | A beaver hybrid inspired by the Brawl Stars brawler Jessie: young engineer: orange ponytail, goggles on forehead, blue overalls, big wrench. |
| `carl-badger.png` | A badger hybrid inspired by the Brawl Stars brawler Carl: geologist robot: mining helmet with a lamp, pickaxe. |
| `bibi-kitten.png` | A kitten hybrid inspired by the Brawl Stars brawler Bibi: baseball punk: pink-and-black outfit, backward cap, bubblegum bubble, baseball bat. |
| `max-hare.png` | A hare hybrid inspired by the Brawl Stars brawler Max: speedster: spiky yellow hair, red headband, energy-drink can, motion streaks. |
| `sam-rhino.png` | A rhino hybrid inspired by the Brawl Stars brawler Sam: street brawler: grey beanie, beard, giant orange knuckle busters. |
| `kenji-tanuki.png` | A tanuki hybrid inspired by the Brawl Stars brawler Kenji: sushi-chef samurai: red headband, white chef jacket, toy katana. |
| `mandy-flamingo.png` | A flamingo hybrid inspired by the Brawl Stars brawler Mandy: candy queen: candy crown, pink-and-red gown, swirl lollipop. |
| `cordelius-fawn.png` | A fawn hybrid inspired by the Brawl Stars brawler Cordelius: mushroom wizard: red mushroom cap with white spots, purple cloak. |
| `janet-hummingbird.png` | A hummingbird hybrid inspired by the Brawl Stars brawler Janet: pop star: pink pigtails, headphones, microphone, sparkly jacket. |
| `rico-pufferfish.png` | A pufferfish hybrid inspired by the Brawl Stars brawler Rico: bouncy robot: shiny blue metal body, pink lights, toy blaster. |
| `barley-beetle.png` | A beetle hybrid inspired by the Brawl Stars brawler Barley: robot bartender: tiny round head on a tall bucket body, a white bartender towel over one arm, juggling a glowing purple potion bottle. |
| `dynamike-mole-rat.png` | A mole rat hybrid inspired by the Brawl Stars brawler Dynamike: old gold miner: big white bushy beard, yellow mining helmet with a lit candle on top, holding a sparkling red stick of dynamite. |
| `bo-eagle.png` | A eagle hybrid inspired by the Brawl Stars brawler Bo: proud forest hunter: carved wooden eagle-feather mask, feathered headband, leather vest, holding a little bow and arrow. |
| `gene-seal.png` | A seal hybrid inspired by the Brawl Stars brawler Gene: magic lamp genie: floating on a swirl of purple smoke instead of a tail, curly black mustache, little golden lamp on its belly, glowing magic hand. |
| `rosa-koala.png` | A koala hybrid inspired by the Brawl Stars brawler Rosa: botanist boxer: wide-brimmed sun hat with a flower, overalls, chunky green leafy boxing gloves, tiny cactus sidekick. |
| `8-bit-crab.png` | A crab hybrid inspired by the Brawl Stars brawler 8-Bit: retro arcade-cabinet robot: body shaped like a red arcade machine, pixel face on a glowing screen, joystick on top, laser-blaster claws. |
| `jacky-groundhog.png` | A groundhog hybrid inspired by the Brawl Stars brawler Jacky: construction worker: yellow hard hat, ponytail, orange safety vest, hopping on a big rattling jackhammer. |
| `nani-jellyfish.png` | A jellyfish hybrid inspired by the Brawl Stars brawler Nani: tiny white robot with one huge round camera eye, a floating orb sidekick (Peep) beside it, glowing purple energy orbs. |
| `ruffs-corgi.png` | A corgi hybrid inspired by the Brawl Stars brawler Ruffs: space-army colonel: little green military beret with a star, epaulettes, monocle, laser pistol, proud salute. |
| `grom-bulldog.png` | A bulldog hybrid inspired by the Brawl Stars brawler Grom: tough guy: red hood pulled tight with angry eyebrows, big toothy grin, orange-and-yellow vest, blue chain, a blue walkie-talkie bomb. |
| `ash-possum.png` | A possum hybrid inspired by the Brawl Stars brawler Ash: grumpy trash-can robot: boxy blue robot body, little glasses, a cardboard box hat, a trash-lid shield with a castle sign, holding a mop like a broom-sword. |
| `lola-poodle.png` | A poodle hybrid inspired by the Brawl Stars brawler Lola: movie-star diva: big glamorous wavy hair, star-shaped sunglasses, red carpet gown, a tiny golden statuette trophy, an identical mini clone (Ego) behind her. |
| `bonnie-kangaroo.png` | A kangaroo hybrid inspired by the Brawl Stars brawler Bonnie: circus daredevil: pigtails, aviator cap and goggles, red-and-white stunt suit, riding a little circus cannon (Clyde). |
| `buster-basset-hound.png` | A basset hound hybrid inspired by the Brawl Stars brawler Buster: movie theater bouncer: blue usher uniform with gold buttons and a bow tie, slick pompadour, a glowing film-projector shield. |
| `r-t-meerkat.png` | A meerkat hybrid inspired by the Brawl Stars brawler R-T: robot detective: head is a retro orange computer monitor with a green screen showing big eyes, red buttons below, white body. |
| `maisie-squirrel.png` | A squirrel hybrid inspired by the Brawl Stars brawler Maisie: tough mechanic: big fluffy white curly hair with a yellow headband, purple tank top, light-blue pants, a huge red-and-yellow power-gauntlet cannon. |
| `pearl-mouse.png` | A mouse hybrid inspired by the Brawl Stars brawler Pearl: baking robot: round white oven body with gold dials and a little oven door, cherry-red mushroom chef hat, a fresh cookie and wavy heat lines. |
| `charlie-jumping-spider.png` | A jumping spider hybrid inspired by the Brawl Stars brawler Charlie: circus spider-woman: red-and-black ringmaster outfit, big curly hair, glossy black spider eyes, spinning a giant yo-yo on a silk thread. |
| `kit-calico-cat.png` | A calico cat hybrid inspired by the Brawl Stars brawler Kit: playful little cat brawler: tiny pink paws, a cardboard box it loves to hide in, a ball of yarn, ready to pounce onto a friend's head. |
| `larry-lawrie-ducklings.png` | A ducklings hybrid inspired by the Brawl Stars brawler Larry & Lawrie: a pair of matching robot traffic officers: white faces with black visor glasses, orange helmets with a red cap and a badge, orange whistle blasters. |
| `melodie-canary.png` | A canary hybrid inspired by the Brawl Stars brawler Melodie: K-pop idol: long pink hair with two cat-ear points, black-and-gold stage outfit, little purple music-note creatures floating around her. |
| `angelo-dragonfly.png` | A dragonfly hybrid inspired by the Brawl Stars brawler Angelo: mosquito archer: messy dark-green hair, long pink-red nose, thin antennae, see-through wings, rope belt, holding a bow. |
| `draco-bearded-dragon.png` | A bearded dragon hybrid inspired by the Brawl Stars brawler Draco: rock-star knight: silver horned knight helmet, black eye mask, red-and-black armor, playing a green dragon-shaped guitar. |
| `berry-llama.png` | A llama hybrid inspired by the Brawl Stars brawler Berry: ice-cream unicorn: lilac unicorn face with an ice-cream-cone horn, pink backwards cap over a pink mane, star on its cheek, purple shirt. |
| `clancy-lobster.png` | A lobster hybrid inspired by the Brawl Stars brawler Clancy: crab-army soldier: orange-red skin, flat brown hat, yellow goggles, huge grin, teal tank top, green gloves, a crab-claw paintball blaster. |
| `shade-bat.png` | A bat hybrid inspired by the Brawl Stars brawler Shade: ghost in a zipped-up hoodie: white-grey hoodie with a dark shadowy face inside, purple backwards cap with a yellow button, pink rectangle glasses, long floppy sleeves. |
| `juju-alligator.png` | A alligator hybrid inspired by the Brawl Stars brawler Juju: bayou voodoo girl: huge magenta-red hair, teal hat, teal outfit, a little green stitched voodoo doll (Gris-Gris) with X eyes. |
| `ollie-monkey.png` | A monkey hybrid inspired by the Brawl Stars brawler Ollie: hypnotist skater: green hair with a pink X bandage on top, purple-and-white jacket, a boombox on the hip, riding a skateboard. |
| `lumi-lamb.png` | A lamb hybrid inspired by the Brawl Stars brawler Lumi: heavy-metal drummer: spiky platinum-blonde hair, red-and-black face paint, armored chest plate with a dark cape, a spiked mace on a chain. |
| `finx-sphinx-cat.png` | A sphinx cat hybrid inspired by the Brawl Stars brawler Finx: pharaoh time wizard: a cardboard-box pharaoh headdress with one Egyptian eye and pointy purple ears, blue headphones, bandaged arms, a golden staff with a purple gem. |
| `jae-yong-golden-retriever.png` | A golden retriever hybrid inspired by the Brawl Stars brawler Jae-Yong: karaoke office worker: black hair, pink headband, orange-tinted sunglasses, giant grin, office shirt with a lanyard, holding a microphone. |
| `kaze-crane.png` | A crane hybrid inspired by the Brawl Stars brawler Kaze: geisha ninja: black hair in a bun with a hairpin, green hat, round red blush on the cheeks, red outfit with a white round crest, folding fan. |
| `alli-alligator-hatchling.png` | A alligator hatchling hybrid inspired by the Brawl Stars brawler Alli: swamp girl: pink snorkel mask with black flower lenses, pink snorkel tube, green skin, purple vest, cheeky smile. |
| `mina-fox.png` | A fox hybrid inspired by the Brawl Stars brawler Mina: street dancer: purple beanie with little ears and a yellow crown stripe, dark hair, yellow-green jacket, white pants, dance pose. |
| `ziggy-hawk.png` | A hawk hybrid inspired by the Brawl Stars brawler Ziggy: a hawk version of the brawler Ziggy, keeping his signature look, colors and props. |
| `pierce-water-dragon.png` | A water dragon hybrid inspired by the Brawl Stars brawler Pierce: beach superhero: purple skin, blue backwards helmet, magenta cape, green swim trunks, a big yellow water-blaster with an orange soda tank. |
| `gigi-magpie.png` | A magpie hybrid inspired by the Brawl Stars brawler Gigi: Brawl Stars brawler Gigi (attach her in-game picture as a reference: her outfit, hair and colors). |
| `starr-nova-unicorn-foal.png` | A unicorn foal hybrid inspired by the Brawl Stars brawler Starr Nova: space-knight idol: white-and-silver hood with a blue gem, pink heart visor glasses, long blonde twin tails, a big golden sword. |
| `bolt-rhino-beetle.png` | A rhino beetle hybrid inspired by the Brawl Stars brawler Bolt: chunky party robot: navy-and-purple armor, wide shoulders, yellow chest with a blue X emblem, a tiny party hat. |
| `nori-sea-otter.png` | A sea otter hybrid inspired by the Brawl Stars brawler Nori: sushi warrior: black hair in a top-knot bun, green seaweed-wrap outfit, a cheeky red salmon fish buddy, a bamboo pole. |
| `wendy-flying-squirrel.png` | A flying squirrel hybrid inspired by the Brawl Stars brawler Wendy: pilot girl: long teal hair, white aviator helmet with orange goggles, orange-and-white outfit, an orange-and-teal wind blaster. |
| `vince-moth.png` | A moth hybrid inspired by the Brawl Stars brawler Vince: sleepy shopkeeper: dark-green bob hair, droopy eyelids, cream blouse with a pink bow, a magenta box, a little green-and-purple moth wearing a teacup on her head. |
| `thunder-frogs-newts.png` | A newts hybrid inspired by the Brawl Stars brawler Thunder Frogs: a stack of three frogs: orange frog on top in a purple wizard hat with a gold emblem, pink frog in the middle, blue frog at the bottom. |
| `rey-black-panther.png` | A black panther hybrid inspired by the Brawl Stars brawler Rey: shadow king: dark purple armor with a spiky crown and pink gems, shadowy face with glowing white eyes, a royal scepter-cannon. |
| `ruby-cardinal.png` | A cardinal hybrid inspired by the Brawl Stars brawler Ruby: gem masquerade: ruby-red gem-shaped mask with white eyes, white dress with puffy cloud shoulders, yellow gloves, a little star. |

## Artist pets (62), add the artist line from above

| File | Prompt |
|---|---|
| `sofaygo-cat.png` | A cat styled as a chibi tribute to rapper SoFaygo's signature look. Hair: chunky twisted locs dyed hot pink, tied up into a few spiky bunches on top of its head. Face: black wraparound sport sunglasses and a shiny silver grill. Outfit: white tank top under an oversized black leather jacket, a heavy iced-out silver Cuban link chain. Signature details: a small glowing orange-pink fire orb floating next to it. Colors: hot pink, black, silver. |
| `sofaygo-bunny.png` | A bunny styled as a chibi tribute to rapper SoFaygo's signature look. Hair: chunky twisted locs dyed hot pink, tied up into a few spiky bunches on top of its head. Face: black wraparound sport sunglasses and a shiny silver grill. Outfit: white tank top under an oversized black leather jacket, a heavy iced-out silver Cuban link chain. Signature details: a small glowing orange-pink fire orb floating next to it. Colors: hot pink, black, silver. |
| `ninevicious-wolf-pup.png` | A wolf pup styled as a chibi tribute to rapper Nine Vicious's signature look. Hair: long thin black braids hanging past its shoulders. Face: a small silver nose ring and a black-and-gold grill. Outfit: black leather jacket over a white graphic tank top, layered silver chains. Signature details: a red paisley bandana tied around its neck, posing with one paw making a hand sign. Colors: black, red, white. |
| `ninevicious-bat.png` | A bat styled as a chibi tribute to rapper Nine Vicious's signature look. Hair: long thin black braids hanging past its shoulders. Face: a small silver nose ring and a black-and-gold grill. Outfit: black leather jacket over a white graphic tank top, layered silver chains. Signature details: a red paisley bandana tied around its neck, posing with one paw making a hand sign. Colors: black, red, white. |
| `bleood-seal.png` | A seal styled as a chibi tribute to rapper Bleood's signature look. Hair: shoulder-length black dreads with dark blood-red tips, falling over its face. Face: eyes half hidden behind the dreads, a mysterious shadowy look. Outfit: all-black layered gothic streetwear, thin silver chains. Signature details: a draped hot-pink satin sash and both paws making hand signs. Colors: black, blood red, hot pink. |
| `bleood-raven.png` | A raven styled as a chibi tribute to rapper Bleood's signature look. Hair: shoulder-length black dreads with dark blood-red tips, falling over its face. Face: eyes half hidden behind the dreads, a mysterious shadowy look. Outfit: all-black layered gothic streetwear, thin silver chains. Signature details: a draped hot-pink satin sash and both paws making hand signs. Colors: black, blood red, hot pink. |
| `raininglol-frog.png` | A frog styled as a chibi tribute to rapper RainingLol's signature look. Hair: long black dreads. Face: big sad glossy eyes. Outfit: oversized dark charcoal hoodie. Signature details: hugging a creepy-cute white teddy bear with a wide toothy grin, a tiny grey rain cloud drizzling above its head. Colors: black, purple, white, rainy grey. |
| `raininglol-duckling.png` | A duckling styled as a chibi tribute to rapper RainingLol's signature look. Hair: long black dreads. Face: big sad glossy eyes. Outfit: oversized dark charcoal hoodie. Signature details: hugging a creepy-cute white teddy bear with a wide toothy grin, a tiny grey rain cloud drizzling above its head. Colors: black, purple, white, rainy grey. |
| `protect-hog.png` | A hog styled as a chibi tribute to rapper Protect's signature look. Hair: short black twists peeking out from under its hood. Face: calm, cool expression. Outfit: oversized royal-blue zip-up hoodie with the hood up, baggy dark jeans. Signature details: spinning a sparkly blue glitter basketball on one paw. Colors: royal blue, black. |
| `protect-armadillo.png` | An armadillo styled as a chibi tribute to rapper Protect's signature look. Hair: short black twists peeking out from under its hood. Face: calm, cool expression. Outfit: oversized royal-blue zip-up hoodie with the hood up, baggy dark jeans. Signature details: spinning a sparkly blue glitter basketball on one paw. Colors: royal blue, black. |
| `boolymon-monkey.png` | A monkey styled as a chibi tribute to rapper Boolymon's signature look. Hair: short messy black dreads. Face: a goofy wide-open grin with two big buck teeth. Outfit: plain baggy white tee. Signature details: rough black pencil-scribble doodle lines all over it like a hand-drawn sketch come to life, a cartoon green snake with dollar bills coiled around its shoulders. Colors: black-and-white scribbles with pops of yellow and green. |
| `boolymon-gecko.png` | A gecko styled as a chibi tribute to rapper Boolymon's signature look. Hair: short messy black dreads. Face: a goofy wide-open grin with two big buck teeth. Outfit: plain baggy white tee. Signature details: rough black pencil-scribble doodle lines all over it like a hand-drawn sketch come to life, a cartoon green snake with dollar bills coiled around its shoulders. Colors: black-and-white scribbles with pops of yellow and green. |
| `nettspend-arctic-fox.png` | An arctic fox styled as a chibi tribute to rapper Nettspend's signature look. Hair: shaggy messy platinum-blond hair with dark black roots and long bangs over its eyes. Face: sleepy half-closed eyes, pale. Outfit: grey zip hoodie, baggy jeans, a thin silver chain. Signature details: covered in chaotic colorful graffiti stickers with little red hearts, and a scribbly orange skeleton patch. Colors: platinum blond, black, neon graffiti colors. |
| `nettspend-lamb.png` | A lamb styled as a chibi tribute to rapper Nettspend's signature look. Hair: shaggy messy platinum-blond hair with dark black roots and long bangs over its eyes. Face: sleepy half-closed eyes, pale. Outfit: grey zip hoodie, baggy jeans, a thin silver chain. Signature details: covered in chaotic colorful graffiti stickers with little red hearts, and a scribbly orange skeleton patch. Colors: platinum blond, black, neon graffiti colors. |
| `osamason-raccoon.png` | A raccoon styled as a chibi tribute to rapper Osamason's signature look. Hair: long bleached-blonde dreads with dark roots, hanging over its face. Face: a chunky white puka-shell necklace. Outfit: oversized dark purple hoodie, camo cargo pants. Signature details: a small red triangle emblem on its chest, gothic rock-poster attitude. Colors: bleached blonde, purple, red, black. |
| `osamason-black-panther-cub.png` | A black panther cub styled as a chibi tribute to rapper Osamason's signature look. Hair: long bleached-blonde dreads with dark roots, hanging over its face. Face: a chunky white puka-shell necklace. Outfit: oversized dark purple hoodie, camo cargo pants. Signature details: a small red triangle emblem on its chest, gothic rock-poster attitude. Colors: bleached blonde, purple, red, black. |
| `destroylonely-black-cat.png` | A black cat styled as a chibi tribute to rapper Destroy Lonely's signature look. Hair: black braids pulled back tight into a braided crown with a long braided tail. Face: small black sunglasses, little face-tattoo marks in its fur, diamond stud earrings. Outfit: black leather jacket, black flared pants, silver rosary and cross chains. Signature details: an iced-out gothic cross pendant, moody dark-purple glow around it. Colors: black, dark purple, silver. |
| `destroylonely-crow.png` | A crow styled as a chibi tribute to rapper Destroy Lonely's signature look. Hair: black braids pulled back tight into a braided crown with a long braided tail. Face: small black sunglasses, little face-tattoo marks in its fur, diamond stud earrings. Outfit: black leather jacket, black flared pants, silver rosary and cross chains. Signature details: an iced-out gothic cross pendant, moody dark-purple glow around it. Colors: black, dark purple, silver. |
| `kencarson-doberman-puppy.png` | A doberman puppy styled as a chibi tribute to rapper Ken Carson's signature look. Hair: long dreads with bleached blonde ends. Face: cool unbothered stare. Outfit: a big fluffy white-and-tan fur stole over a white tee, black cargo pants, a silver cross chain. Signature details: arms crossed in an X pose, a shiny chrome tribal-heart symbol on its back. Colors: black, white, chrome. |
| `kencarson-porcupine.png` | A porcupine styled as a chibi tribute to rapper Ken Carson's signature look. Hair: long dreads with bleached blonde ends. Face: cool unbothered stare. Outfit: a big fluffy white-and-tan fur stole over a white tee, black cargo pants, a silver cross chain. Signature details: arms crossed in an X pose, a shiny chrome tribal-heart symbol on its back. Colors: black, white, chrome. |
| `1oneam-moth.png` | A moth styled as a chibi tribute to rapper 1oneam's signature look. Hair: long black dreads. Face: long glossy black claw rings on its fingers, held up near its face. Outfit: all-black fitted outfit, an iced-out silver chain. Signature details: moody black-and-white night-time city penthouse vibe. Colors: black, white, silver. |
| `1oneam-possum.png` | A possum styled as a chibi tribute to rapper 1oneam's signature look. Hair: long black dreads. Face: long glossy black claw rings on its fingers, held up near its face. Outfit: all-black fitted outfit, an iced-out silver chain. Signature details: moody black-and-white night-time city penthouse vibe. Colors: black, white, silver. |
| `glokk40spazz-hyena.png` | A hyena styled as a chibi tribute to rapper Glokk40Spazz's signature look. Hair: short black twists. Face: wild hyped-up grin. Outfit: white tee splattered with red paint, black jeans, a silver chain. Signature details: red paint splatters and scratchy red graffiti scribbles around it. Colors: black, white, blood red. |
| `glokk40spazz-tasmanian-devil.png` | A tasmanian devil styled as a chibi tribute to rapper Glokk40Spazz's signature look. Hair: short black twists. Face: wild hyped-up grin. Outfit: white tee splattered with red paint, black jeans, a silver chain. Signature details: red paint splatters and scratchy red graffiti scribbles around it. Colors: black, white, blood red. |
| `summrs-hedgehog.png` | A hedgehog styled as a chibi tribute to rapper Summrs's signature look. Hair: long straight black hair falling past its face, a black bandana tied across its forehead. Face: quiet moody look. Outfit: all black: black zip hoodie, black jeans, white sneakers. Signature details: a black raven feather tucked in the bandana, drawn with black-and-white sketchy manga-style shading. Colors: black, white, grey. |
| `summrs-capybara.png` | A capybara styled as a chibi tribute to rapper Summrs's signature look. Hair: long straight black hair falling past its face, a black bandana tied across its forehead. Face: quiet moody look. Outfit: all black: black zip hoodie, black jeans, white sneakers. Signature details: a black raven feather tucked in the bandana, drawn with black-and-white sketchy manga-style shading. Colors: black, white, grey. |
| `travisscott-jackrabbit.png` | A jackrabbit styled as a chibi tribute to rapper Travis Scott's signature look. Hair: long brown braids. Face: small gold grill. Outfit: earthy mocha-brown and olive streetwear, brown-and-white high-top sneakers. Signature details: small dark angel wings, a little cactus with a smiley face, and a tiny golden theme-park roller coaster. Colors: mocha brown, gold, desert tan. |
| `travisscott-camel.png` | A camel styled as a chibi tribute to rapper Travis Scott's signature look. Hair: long brown braids. Face: small gold grill. Outfit: earthy mocha-brown and olive streetwear, brown-and-white high-top sneakers. Signature details: small dark angel wings, a little cactus with a smiley face, and a tiny golden theme-park roller coaster. Colors: mocha brown, gold, desert tan. |
| `juicewrld-koala.png` | A koala styled as a chibi tribute to rapper Juice WRLD's signature look. Hair: short twisted dreads with bright-colored tips. Face: a black paisley bandana pulled down around its neck. Outfit: bright cartoon-print hoodie. Signature details: a cracked broken-heart patch, a 999 graphic, and a little purple butterfly. Colors: purple, electric blue, bright cartoon colors. |
| `juicewrld-dolphin.png` | A dolphin styled as a chibi tribute to rapper Juice WRLD's signature look. Hair: short twisted dreads with bright-colored tips. Face: a black paisley bandana pulled down around its neck. Outfit: bright cartoon-print hoodie. Signature details: a cracked broken-heart patch, a 999 graphic, and a little purple butterfly. Colors: purple, electric blue, bright cartoon colors. |
| `liltecca-puppy.png` | A puppy styled as a chibi tribute to rapper Lil Tecca's signature look. Hair: short black twists. Face: round clear glasses and a big friendly smile. Outfit: oversized glossy black leather puffer jacket over a white tank top, a studded belt, silver chains. Signature details: a pastel sunset sky with a tiny UFO, and a red heart with the Virgo zodiac sign on it. Colors: pastel pink, sky blue, black. |
| `liltecca-seahorse.png` | A seahorse styled as a chibi tribute to rapper Lil Tecca's signature look. Hair: short black twists. Face: round clear glasses and a big friendly smile. Outfit: oversized glossy black leather puffer jacket over a white tank top, a studded belt, silver chains. Signature details: a pastel sunset sky with a tiny UFO, and a red heart with the Virgo zodiac sign on it. Colors: pastel pink, sky blue, black. |
| `hollowtiphero-white-fox.png` | A white fox styled as a chibi tribute to rapper hollowtiphero's signature look. Hair: long black braids. Face: a cool anime-hero stare. Outfit: all-black outfit and chunky black boots, a silver pendant chain. Signature details: sitting on a tiny lime-green supercar toy. Colors: lime green, black. |
| `hollowtiphero-mouse.png` | A mouse styled as a chibi tribute to rapper hollowtiphero's signature look. Hair: long black braids. Face: a cool anime-hero stare. Outfit: all-black outfit and chunky black boots, a silver pendant chain. Signature details: sitting on a tiny lime-green supercar toy. Colors: lime green, black. |
| `prettifun-kitten.png` | A kitten styled as a chibi tribute to rapper Prettifun's signature look. Hair: neon pink twists. Face: big sparkly cartoon eyes. Outfit: loud neon outfit covered in rainbow pop-art patterns. Signature details: a pink heart-shaped camera lens, swirly pink-and-white candy spirals and a little green cartoon monster sidekick. Colors: neon pink, lime green, rainbow. |
| `prettifun-pink-axolotl.png` | A pink axolotl styled as a chibi tribute to rapper Prettifun's signature look. Hair: neon pink twists. Face: big sparkly cartoon eyes. Outfit: loud neon outfit covered in rainbow pop-art patterns. Signature details: a pink heart-shaped camera lens, swirly pink-and-white candy spirals and a little green cartoon monster sidekick. Colors: neon pink, lime green, rainbow. |
| `slayr-goat-kid.png` | A goat kid styled as a chibi tribute to rapper slayr's signature look. Hair: a red-and-black checkered durag-style cap over its head. Face: soft, sincere expression. Outfit: black fur-trimmed puffer jacket. Signature details: psychedelic rainbow mandala swirls and holographic paint splashes around it. Colors: red and black, plus rainbow. |
| `slayr-spider.png` | A spider styled as a chibi tribute to rapper slayr's signature look. Hair: a red-and-black checkered durag-style cap over its head. Face: soft, sincere expression. Outfit: black fur-trimmed puffer jacket. Signature details: psychedelic rainbow mandala swirls and holographic paint splashes around it. Colors: red and black, plus rainbow. |
| `offset-bulldog.png` | A bulldog styled as a chibi tribute to rapper Offset's signature look. Hair: long dreads. Face: black rectangular sunglasses, a black beret-style cap with gold embroidery. Outfit: denim jacket with a cream shearling collar, lots of iced-out chains. Signature details: a snarling rottweiler patch on the jacket and a fan of peacock feathers behind it. Colors: denim blue, black, gold. |
| `offset-peacock.png` | A peacock styled as a chibi tribute to rapper Offset's signature look. Hair: long dreads. Face: black rectangular sunglasses, a black beret-style cap with gold embroidery. Outfit: denim jacket with a cream shearling collar, lots of iced-out chains. Signature details: a snarling rottweiler patch on the jacket and a fan of peacock feathers behind it. Colors: denim blue, black, gold. |
| `gunna-green-tree-python.png` | A green tree python styled as a chibi tribute to rapper Gunna's signature look. Hair: long dreads pulled back. Face: small oval blue-tinted sunglasses. Outfit: sharp navy pinstripe suit with a tie. Signature details: a little crown of white flowers with a tiny skull, and a shiny silver mirror-chrome sheen on its scales. Colors: navy, silver, emerald green. |
| `gunna-iguana.png` | An iguana styled as a chibi tribute to rapper Gunna's signature look. Hair: long dreads pulled back. Face: small oval blue-tinted sunglasses. Outfit: sharp navy pinstripe suit with a tie. Signature details: a little crown of white flowers with a tiny skull, and a shiny silver mirror-chrome sheen on its scales. Colors: navy, silver, emerald green. |
| `apollored1-cardinal-bird.png` | A cardinal bird styled as a chibi tribute to rapper ApolloRed1's signature look. Hair: long black dreads under a red bandana tied over its head. Face: vampire fangs. Outfit: bare chest with a big iced-out chain and cross pendant, black pants. Signature details: a dark demon-heart symbol with a lit candle inside it. Colors: red, black. |
| `apollored1-red-fox.png` | A red fox styled as a chibi tribute to rapper ApolloRed1's signature look. Hair: long black dreads under a red bandana tied over its head. Face: vampire fangs. Outfit: bare chest with a big iced-out chain and cross pendant, black pants. Signature details: a dark demon-heart symbol with a lit candle inside it. Colors: red, black. |
| `carti-vampire-bat.png` | A vampire bat styled as a chibi tribute to rapper Playboi Carti's signature look. Hair: long thin black dreads. Face: a silver grill with little vampire fangs. Outfit: black leather punk outfit with spikes and safety pins. Signature details: a small bat-wing cape and red punk-zine style ink scribbles. Colors: red, black. |
| `carti-black-bunny.png` | A black bunny styled as a chibi tribute to rapper Playboi Carti's signature look. Hair: long thin black dreads. Face: a silver grill with little vampire fangs. Outfit: black leather punk outfit with spikes and safety pins. Signature details: a small bat-wing cape and red punk-zine style ink scribbles. Colors: red, black. |
| `tezzus-husky.png` | A husky styled as a chibi tribute to rapper Tezzus's signature look. Hair: short black twists. Face: big excited grin. Outfit: bright yellow puffer hoodie. Signature details: a slashed-zero Ø symbol, tiger-stripe graffiti and a little skull. Colors: bright yellow, black, red. |
| `tezzus-hamster.png` | A hamster styled as a chibi tribute to rapper Tezzus's signature look. Hair: short black twists. Face: big excited grin. Outfit: bright yellow puffer hoodie. Signature details: a slashed-zero Ø symbol, tiger-stripe graffiti and a little skull. Colors: bright yellow, black, red. |
| `pz-panda.png` | A panda styled as a chibi tribute to rapper PZ's signature look. Hair: big messy shaggy black curly hair. Face: moody stare. Outfit: black leather jacket over a black-and-white striped shirt, a leopard-print scarf. Signature details: looks like a grainy black-and-white photo come to life. Colors: black, white. |
| `pz-penguin.png` | A penguin styled as a chibi tribute to rapper PZ's signature look. Hair: big messy shaggy black curly hair. Face: moody stare. Outfit: black leather jacket over a black-and-white striped shirt, a leopard-print scarf. Signature details: looks like a grainy black-and-white photo come to life. Colors: black, white. |
| `diamond-arctic-hare.png` | An arctic hare styled as a chibi tribute to rapper diamond*'s signature look. Hair: short black dreads. Face: cool confident stare. Outfit: black suit jacket over a crisp white shirt. Signature details: a white sparkle asterisk star, a tiny gothic cathedral spire and tiger-stripe graffiti. Colors: black, white. |
| `diamond-snow-leopard.png` | A snow leopard styled as a chibi tribute to rapper diamond*'s signature look. Hair: short black dreads. Face: cool confident stare. Outfit: black suit jacket over a crisp white shirt. Signature details: a white sparkle asterisk star, a tiny gothic cathedral spire and tiger-stripe graffiti. Colors: black, white. |
| `xaviersobased-bumblebee.png` | A bumblebee styled as a chibi tribute to rapper xaviersobased's signature look. Hair: messy black curly hair. Face: laid-back half smile. Outfit: baggy grey hoodie, loose jeans. Signature details: a little red cartoon crab buddy riding on its shoulder, dark-blue New York night vibe. Colors: grey, navy, red. |
| `xaviersobased-duckling.png` | A duckling styled as a chibi tribute to rapper xaviersobased's signature look. Hair: messy black curly hair. Face: laid-back half smile. Outfit: baggy grey hoodie, loose jeans. Signature details: a little red cartoon crab buddy riding on its shoulder, dark-blue New York night vibe. Colors: grey, navy, red. |
| `uzi-alpaca.png` | An alpaca styled as a chibi tribute to rapper Lil Uzi Vert's signature look. Hair: long dreads with neon-green and purple tips. Face: a pink diamond set in the middle of its forehead. Outfit: punk rockstar outfit: black leather, chains, oversized. Signature details: purple-and-blue outer space around it with little planets, alien vibe. Colors: pink, purple, electric blue. |
| `uzi-cockatoo.png` | A cockatoo styled as a chibi tribute to rapper Lil Uzi Vert's signature look. Hair: long dreads with neon-green and purple tips. Face: a pink diamond set in the middle of its forehead. Outfit: punk rockstar outfit: black leather, chains, oversized. Signature details: purple-and-blue outer space around it with little planets, alien vibe. Colors: pink, purple, electric blue. |
| `youngthug-toad.png` | A toad styled as a chibi tribute to rapper Young Thug's signature look. Hair: long cornrow braids. Face: little face-tattoo marks in its skin. Outfit: a flowing light-blue ruffled dress, pearl necklaces. Signature details: dripping green slime and a small green snake. Colors: slime green, light blue, pearl. |
| `youngthug-caterpillar.png` | A caterpillar styled as a chibi tribute to rapper Young Thug's signature look. Hair: long cornrow braids. Face: little face-tattoo marks in its skin. Outfit: a flowing light-blue ruffled dress, pearl necklaces. Signature details: dripping green slime and a small green snake. Colors: slime green, light blue, pearl. |
| `trippieredd-ladybug.png` | A ladybug styled as a chibi tribute to rapper Trippie Redd's signature look. Hair: bright red dreads poking out from under a head wrap. Face: head wrapped in a black paisley bandana scarf that leaves only its eyes showing, a small cross marking between its eyes. Outfit: black streetwear. Signature details: a little winged pegasus emblem and a small white heart. Colors: black, red, white. |
| `trippieredd-fox-kit.png` | A fox kit styled as a chibi tribute to rapper Trippie Redd's signature look. Hair: bright red dreads poking out from under a head wrap. Face: head wrapped in a black paisley bandana scarf that leaves only its eyes showing, a small cross marking between its eyes. Outfit: black streetwear. Signature details: a little winged pegasus emblem and a small white heart. Colors: black, red, white. |
| `che-lion-cub.png` | A lion cub styled as a chibi tribute to rapper Che's signature look. Hair: long thick dark-brown dreads with lighter honey-brown ends, hanging down over its face. Face: head tilted down moodily, dark smudged eyes, a small silver nose stud. Outfit: black tee with a big silver face-pendant chain, a purple-and-white striped long-sleeve underneath, tattoo marks on its arms. Signature details: gothic metal-rock vibe: a chrome skull with dreads, a little bass speaker, and a black-and-white paisley bandana tied around one wrist. Colors: black, chrome silver, blood red. |
| `che-skunk.png` | A skunk styled as a chibi tribute to rapper Che's signature look. Hair: long thick dark-brown dreads with lighter honey-brown ends, hanging down over its face. Face: head tilted down moodily, dark smudged eyes, a small silver nose stud. Outfit: black tee with a big silver face-pendant chain, a purple-and-white striped long-sleeve underneath, tattoo marks on its arms. Signature details: gothic metal-rock vibe: a chrome skull with dreads, a little bass speaker, and a black-and-white paisley bandana tied around one wrist. Colors: black, chrome silver, blood red. |

## Kaiju hybrids (16), add the kaiju line below

Rarer than artist pets. Paste the **master style**, then this kaiju line, then the pet's prompt.

```
This pet is a chibi FUSION of a giant movie-style monster and an anime-style pirate hero, collectible vinyl-figure quality. The body, silhouette, skin and scales come from the monster; the hair, face details, outfit, accessories and colors come from the hero, big and bold so both halves read at first glance. Keep it chibi and cute (big head, big glossy eyes, stubby limbs) but powerful and epic, with its power effect glowing around it. An original design. No text or letters anywhere, including on clothes.
```

Tips: if the two halves don't both show, say *"make the hero's hair, hat and outfit bigger and bolder"*. If it looks too realistic or scary, say *"cuter chibi, rounder, bigger eyes, like a vinyl toy"*.

### `whitebeard-godzilla.png`

```
A chibi fusion creature: half a giant prehistoric atomic sea-lizard monster, half a towering, legendary old pirate emperor. Monster body: charcoal-grey scaly lizard standing upright, a thick swinging tail, rows of jagged leaf-shaped back plates glowing icy blue-white. Hero style: an enormous white crescent-moon mustache curving up from its snout like two horns, a long white captain's coat draped over its shoulders like a cape with empty sleeves, a dark navy sash around its belly, a giant curved-blade polearm in one claw. Power effect: the air around its fist cracking like shattered glass, with white earthquake shockwave rings rippling out. Colors: charcoal grey, white, gold, icy blue.
```

### `luffy-king-kong.png`

```
A chibi fusion creature: half a giant island-king gorilla, half a cheerful rubber-limbed young pirate captain. Monster body: shaggy brown fur, a grey-black face, a broad chest and huge fists. Hero style: a straw hat with a red band, an open red sleeveless vest, blue denim shorts with rolled-up cuffs, straw sandals, a small scar under its left eye, a huge carefree grin. Power effect: one arm stretching super long like rubber into a giant punch, with a motion swirl behind it. Colors: straw yellow, red, denim blue, brown fur.
```

### `blackbeard-king-ghidorah.png`

```
A chibi fusion creature: half a three-headed golden space dragon, half a greedy, grinning pirate with a wild beard. Monster body: golden scaly body, two big golden wings, two tails and THREE dragon heads on long necks. Hero style: every head has a messy black curly beard and a wide gap-toothed grin; the middle head wears a black tricorn pirate hat, and a long black captain's coat with a red sash hangs over the body. Power effect: a swirling black-purple pool of darkness under its feet, golden lightning crackling between the three heads. Colors: gold, black, deep purple.
```

### `usopp-muto.png`

```
A chibi fusion creature: half a lanky winged insect-like monster, half a long-nosed sharpshooter pirate. Monster body: lanky bat-insect body, glossy black shell, angular folded wings and a glowing red chest. Hero style: a very long pointy nose forming its beak, curly black hair tied back under a bandana, sniper goggles with red lenses, brown overalls, holding a big slingshot. Power effect: a red electric pulse ring rippling outward, with a slingshot pellet mid-flight. Colors: glossy black, olive, brown, glowing red.
```

### `shanks-destroyah.png`

```
A chibi fusion creature: half a crimson winged demon monster, half a calm red-haired pirate emperor swordsman. Monster body: crimson armored demon with big red bat-like wings, a curved horn crest and sharp claws. Hero style: bright red hair, three claw-mark scars across its left eye, a long black cloak over its shoulders with the left sleeve hanging empty, an open white shirt, a curved saber in its right claw. Power effect: black-and-red lightning crackling around it like an aura of pure willpower. Colors: crimson, black, white.
```

### `buggy-mechagodzilla.png`

```
A chibi fusion creature: half a chrome robot dinosaur monster, half a flashy clown pirate captain. Monster body: shiny chrome robot reptile with metal plates, rivets and glowing yellow eyes; its head, hands and tail segments float separately, detached from the body. Hero style: a big round red clown nose on the robot snout, white clown face paint, wild blue hair poking out from a pirate captain's hat, a flowing cape. Power effect: small toy missiles and confetti popping out of the floating parts. Colors: chrome silver, red, blue, white.
```

### `robin-mothra.png`

```
A chibi fusion creature: half a giant sacred moth guardian, half a calm, elegant archaeologist woman. Monster body: soft fuzzy moth body with huge wings patterned in orange, gold, black and sky blue. Hero style: long straight black hair, sunglasses pushed up on the head, a gentle mysterious smile, a sleek purple outfit, a small ancient book. Power effect: extra graceful arms sprouting from the wings like blooming flowers, with pink petals floating around. Colors: orange, gold, black, purple.
```

### `ace-rodan.png`

```
A chibi fusion creature: half a giant fire pterosaur monster, half a freckled, fire-wielding pirate. Monster body: pterosaur with a pointed head crest and big wings glowing with molten lava cracks. Hero style: an orange cowboy hat with two little face buttons (one smiling, one sad), a necklace of big red beads, black wavy hair, freckles across its cheeks, black shorts and a bare chest. Power effect: wings and tail made of roaring flames, with a fist wrapped in fire. Colors: orange, red, black, fire.
```

### `zoro-gigan.png`

```
A chibi fusion creature: half a cyborg space monster with blade arms, half a green-haired three-sword samurai. Monster body: green-and-silver cyborg with a glowing red visor stripe across its eyes and a spinning-saw belly. Hero style: short green hair, three gold earrings on its left ear, a scar over its closed left eye, a green sash around its belly, and THREE katanas: two as its arm blades and one held in its mouth. Power effect: sharp green sword-slash wind arcs swirling around it. Colors: green, silver, red visor, gold.
```

### `sanji-scylla.png`

```
A chibi fusion creature: half a giant long-legged spider-squid monster, half a dapper blond chef who fights only with kicks. Monster body: armored spider-squid with a hard shell and long elegant legs. Hero style: blond hair covering one eye, a curly spiral eyebrow, a sharp black suit with a blue shirt and black tie, a tiny chef's ladle. Power effect: its long legs blazing red-hot with fire, mid-kick. Colors: black, gold blond, flame red.
```

### `nami-tiamat.png`

```
A chibi fusion creature: half a giant sea-serpent dragon, half an orange-haired, weather-controlling navigator. Monster body: long serpent dragon with shimmering teal-blue scales and a fin-sail running down its back. Hero style: long orange hair, a small tangerine-and-pinwheel tattoo on its shoulder, a blue-and-white striped top, a segmented weather staff held in its tail, a rolled-up sea map. Power effect: a tiny fluffy thundercloud with lightning bolts beside it, storm swirls around its tail. Colors: orange, teal, sea blue, gold.
```

### `chopper-behemoth.png`

```
A chibi fusion creature: half a giant shaggy mammoth-ape monster, half a tiny, adorable reindeer doctor. Monster body: huge fluffy furry mammoth-ape with two big curved tusks. Hero style: a pink top hat with a white X cross on it, a little blue nose, small antlers, a blue doctor's backpack. Power effect: a tiny glowing yellow candy-like pill in its paw, with little medical crosses sparkling around. Colors: brown fur, pink, blue.
```

### `brook-skullcrawler.png`

```
A chibi fusion creature: half a skull-faced lizard monster, half a gentlemanly skeleton musician. Monster body: pale skeletal lizard with a skull face, two long arms and a long snake-like tail. Hero style: a huge round black afro, a black top hat, a black tailcoat suit with a white cravat, holding a violin and a thin cane sword. Power effect: ghostly blue soul flames flickering around it, with floating music notes. Colors: bone white, black, ghostly blue.
```

### `jinbe-shimo.png`

```
A chibi fusion creature: half a giant horned frost titan, half a wise whale-shark fishman martial artist. Monster body: huge horned frost beast with icy blue-white fur, crystal-ice horns and frosty breath. Hero style: a whale-shark face: blue skin with white spots, two little white tusks, long black hair tied back, a traditional kimono with a wave pattern and a tied sash. Power effect: swirling water martial-arts strikes around its fists, freezing into sparkling ice shards. Colors: ice cyan, navy blue, white, orange.
```

### `garp-titan-x.png`

```
A chibi fusion creature: half a hulking armored monster, half a tough old navy hero with a legendary fist. Monster body: hulking armored beast with heavy dark steel-grey plates and a thick armored tail. Hero style: a silly dog-head hat, grey hair and a short beard, a scar over its left eye, a white navy admiral coat with gold epaulettes and blue trim. Power effect: a fist glowing with swirling galaxy energy and a cannonball held like a baseball, ready to throw. Colors: white, navy blue, steel grey, gold.
```

### `gear-5-luffy-spacegodzilla.png` (special: ULTRA tag)

```
A chibi fusion creature: half a cosmic crystal monster from outer space, half a joyful sun-god pirate in his glowing awakened form. Monster body: upright reptile with huge glowing crystal spires growing from its shoulders, scales full of a starry galaxy, crystals floating around it. Hero style: everything glowing white (white hair, white body, white clothes), fluffy white cloud wisps wrapping its neck and wrists like a scarf, a straw hat with a red band hanging behind it, and a wild cartoony laugh with wide bouncy eyes. Power effect: a radiant sun halo behind it, rubbery cartoon bounce lines and the crystals glowing gold; the most epic and detailed pet of all. Colors: glowing white, sun gold, cosmic purple, crystal pink and blue.
```


## Limited-time event pets (10)

Art made separately; files listed so the names match.

| File | Event |
|---|---|
| `yeti-kevin.png` | Christmas |
| `ebenezer-ghost.png` | Christmas |
| `snowboarder-skeleton.png` | Christmas |
| `fall-guys-narwhal.png` | Christmas |
| `krampus-among-us.png` | Christmas |
| `jolene-reindeer.png` | Christmas |
| `blue-reindeer.png` | Christmas |
| `among-us-santa.png` | Christmas |
| `minion-snowman.png` | Christmas |
| `sour-patch-kid-skier.png` | Christmas |

## Candy hybrids (30)

Art made by hand ("make a ___ candy inspired by ___ hybrid").

| File | Character | Candy |
|---|---|---|
| `baymax-mochi.png` | Baymax | Mochi |
| `big-nate-jawbreaker.png` | Big Nate | Jawbreaker |
| `charlie-brown-candy-stick.png` | Charlie Brown | Candy Stick |
| `rico-chocolate-truffle.png` | Rico | Chocolate Truffle |
| `skipper-peppermint.png` | Skipper | Peppermint |
| `private-cookies-and-cream.png` | Private | Cookies and Cream |
| `kowalski-licorice-allsort.png` | Kowalski | Licorice Allsort |
| `dog-man-chocolate-bar.png` | Dog Man | Chocolate Bar |
| `donatello-grape-taffy.png` | Donatello | Grape Taffy |
| `leonardo-rock-candy.png` | Leonardo | Rock Candy |
| `raphael-cherry-gummy.png` | Raphael | Cherry Gummy |
| `michelangelo-lollipop.png` | Michelangelo | Lollipop |
| `donald-duck-lemon-drop.png` | Donald Duck | Lemon Drop |
| `dumbo-cotton-candy.png` | Dumbo | Cotton Candy |
| `greg-heffley-gummy-bear.png` | Greg Heffley | Gummy Bear |
| `rodrick-licorice.png` | Rodrick | Licorice |
| `rowley-marshmallow.png` | Rowley | Marshmallow |
| `manny-candy-buttons.png` | Manny | Candy Buttons |
| `lightning-mcqueen-cinnamon-candy.png` | Lightning McQueen | Cinnamon Candy |
| `mickey-mouse-chocolate.png` | Mickey Mouse | Chocolate |
| `mike-wazowski-gumball.png` | Mike Wazowski | Gumball |
| `sully-cotton-candy.png` | Sully | Cotton Candy |
| `nemo-gummy.png` | Nemo | Gummy |
| `remy-cheese-fudge.png` | Remy | Cheese Fudge |
| `simba-honey-candy.png` | Simba | Honey Candy |
| `snoopy-marshmallow.png` | Snoopy | Marshmallow |
| `woodstock-candy-corn.png` | Woodstock | Candy Corn |
| `captain-underpants-ice-cream-sandwich.png` | Captain Underpants | Ice Cream Sandwich |
| `wall-e-butterscotch.png` | WALL-E | Butterscotch |
| `woody-caramel.png` | Woody | Caramel |

## Fruit hybrids (30)

Art made by hand (video game character x fruit).

| File | Character | Fruit |
|---|---|---|
| `kirby-peach.png` | Kirby | Peach |
| `sonic-blueberry.png` | Sonic | Blueberry |
| `mario-strawberry.png` | Mario | Strawberry |
| `luigi-pear.png` | Luigi | Pear |
| `knuckles-rambutan.png` | Knuckles | Rambutan |
| `pikachu-lemon.png` | Pikachu | Lemon |
| `sackboy-kiwi.png` | Sackboy | Kiwi |
| `pac-man-orange.png` | Pac-Man | Orange |
| `bowser-durian.png` | Bowser | Durian |
| `repo-bot-longan.png` | REPO Bot | Longan |
| `animal-crossing-pup-watermelon.png` | Animal Crossing Pup | Watermelon |
| `steve-apple.png` | Steve | Apple |
| `peashooter-green-grape.png` | Peashooter | Green Grape |
| `sunflower-starfruit.png` | Sunflower | Starfruit |
| `red-pomegranate.png` | Red | Pomegranate |
| `green-pig-lime.png` | Green Pig | Lime |
| `creeper-soursop.png` | Creeper | Soursop |
| `roblox-noob-papaya.png` | Roblox Noob | Papaya |
| `om-nom-gooseberry.png` | Om Nom | Gooseberry |
| `crossy-road-chicken-lychee.png` | Crossy Road Chicken | Lychee |
| `food-fight-tomato.png` | Food Fight | Tomato |
| `fall-guy-kumquat.png` | Fall Guy | Kumquat |
| `trigger-happy-chili-pepper.png` | Trigger Happy | Chili Pepper |
| `chuck-pineapple.png` | Chuck | Pineapple |
| `the-blues-huckleberry.png` | The Blues | Huckleberry |
| `bomb-mangosteen.png` | Bomb | Mangosteen |
| `peeley-banana.png` | Peeley | Banana |
| `bendy-black-sapote.png` | Bendy | Black Sapote |
| `piggy-dragon-fruit.png` | Piggy | Dragon Fruit |
| `gang-beast-plum.png` | Gang Beast | Plum |

## Horror plushies (30)

Art made by hand (horror character x plush toy).

| File | Character |
|---|---|
| `alien-plush.png` | Alien |
| `bigfoot-plush.png` | Bigfoot |
| `bonnie-plush.png` | Bonnie |
| `chica-plush.png` | Chica |
| `chucky-plush.png` | Chucky |
| `chupacabra-plush.png` | Chupacabra |
| `cyclops-plush.png` | Cyclops |
| `cthulhu-plush.png` | Cthulhu |
| `devil-plush.png` | Devil |
| `el-silbon-plush.png` | El Silbon |
| `foxy-plush.png` | Foxy |
| `frankenstein-plush.png` | Frankenstein |
| `freddy-plush.png` | Freddy |
| `gargoyle-plush.png` | Gargoyle |
| `ghostface-plush.png` | Ghostface |
| `goblin-plush.png` | Goblin |
| `grim-reaper-plush.png` | Grim Reaper |
| `headless-horseman-plush.png` | Headless Horseman |
| `pennywise-plush.png` | Pennywise |
| `medusa-plush.png` | Medusa |
| `minotaur-plush.png` | Minotaur |
| `mummy-plush.png` | Mummy |
| `plague-doctor-plush.png` | Plague Doctor |
| `scarecrow-plush.png` | Scarecrow |
| `siren-head-plush.png` | Siren Head |
| `slenderman-plush.png` | Slenderman |
| `troll-plush.png` | Troll |
| `vampire-plush.png` | Vampire |
| `werewolf-plush.png` | Werewolf |
| `zombie-plush.png` | Zombie |

## Olympians (30)

Art made by hand (Greek god x Plants vs. Zombies 2 style plant).

| File | Plant | God |
|---|---|---|
| `blooming-heart-aphrodite.png` | Blooming Heart | Aphrodite |
| `boom-balloon-flower-selene.png` | Boom Balloon Flower | Selene |
| `cabbage-pult-demeter.png` | Cabbage-pult | Demeter |
| `caulipower-circe.png` | Caulipower | Circe |
| `dandelion-artemis.png` | Dandelion | Artemis |
| `doom-shroom-thanatos.png` | Doom-shroom | Thanatos |
| `gold-bloom-nike.png` | Gold Bloom | Nike |
| `gold-leaf-midas.png` | Gold Leaf | Midas |
| `grapeshot-dionysus.png` | Grapeshot | Dionysus |
| `grimrose-hades.png` | Grimrose | Hades |
| `solar-tomato-helios.png` | Solar Tomato | Helios |
| `hocus-crocus-hecate.png` | Hocus Crocus | Hecate |
| `hot-date-eros.png` | Hot Date | Eros |
| `hypno-shroom-hypnos.png` | Hypno-shroom | Hypnos |
| `iceberg-lettuce-poseidon.png` | Iceberg Lettuce | Poseidon |
| `kiwibeast-ares.png` | Kiwibeast | Ares |
| `lightning-reed-zeus.png` | Lightning Reed | Zeus |
| `magnet-shroom-athena.png` | Magnet-shroom | Athena |
| `magnifying-grass-iris.png` | Magnifying Grass | Iris |
| `moonflower-hera.png` | Moonflower | Hera |
| `nightshade-nyx.png` | Nightshade | Nyx |
| `power-lily-gaia.png` | Power Lily | Gaia |
| `primal-sunflower-pan.png` | Primal Sunflower | Pan |
| `rotobaga-icarus.png` | Rotobaga | Icarus |
| `solar-sage-hestia.png` | Solar Sage | Hestia |
| `stallia-persephone.png` | Stallia | Persephone |
| `sun-shroom-apollo.png` | Sun-shroom | Apollo |
| `threepeater-cerberus.png` | Threepeater | Cerberus |
| `torchwood-hephaestus.png` | Torchwood | Hephaestus |
| `tumbleweed-hermes.png` | Tumbleweed | Hermes |

## Space Titans (17)

Art made by hand (a planet or space object as a giant cosmic monster).

| File | Titan |
|---|---|
| `titan-astronaut.png` | Astronaut |
| `titan-black-hole.png` | Black Hole |
| `titan-earth.png` | Earth |
| `titan-galaxy.png` | Galaxy |
| `titan-jupiter.png` | Jupiter |
| `titan-mars.png` | Mars |
| `titan-mercury.png` | Mercury |
| `titan-moon.png` | Moon |
| `titan-neptune.png` | Neptune |
| `titan-saturn.png` | Saturn |
| `titan-solar-flare.png` | Solar Flare |
| `titan-star.png` | Star |
| `titan-sun.png` | Sun |
| `titan-supernova.png` | Supernova |
| `titan-uranus.png` | Uranus |
| `titan-venus.png` | Venus |
| `titan-white-hole.png` | White Hole |

## Gem Fossils (19)

Art made by hand (a gem or precious metal x an extinct animal).

| File | Gem | Animal |
|---|---|---|
| `amber-sabertooth.png` | Amber | Sabertooth |
| `amethyst-spinosaurus.png` | Amethyst | Spinosaurus |
| `azurite-brachiosaurus.png` | Azurite | Brachiosaurus |
| `diamond-woolly-mammoth.png` | Diamond | Woolly Mammoth |
| `opal-dodo.png` | Opal | Dodo |
| `fluorite-golden-toad.png` | Fluorite | Golden Toad |
| `garnet-pyrenean-ibex.png` | Garnet | Pyrenean Ibex |
| `gold-triceratops.png` | Gold | Triceratops |
| `topaz-irish-elk.png` | Topaz | Irish Elk |
| `jade-velociraptor.png` | Jade | Velociraptor |
| `malachite-sarcosuchus.png` | Malachite | Sarcosuchus |
| `marble-dire-wolf.png` | Marble | Dire Wolf |
| `lapis-meganeura.png` | Lapis | Meganeura |
| `obsidian-t-rex.png` | Obsidian | T-Rex |
| `peridot-doedicurus.png` | Peridot | Doedicurus |
| `ruby-pterodactyl.png` | Ruby | Pterodactyl |
| `sapphire-stegosaurus.png` | Sapphire | Stegosaurus |
| `silver-moa.png` | Silver | Moa |
| `copper-tasmanian-tiger.png` | Copper | Tasmanian Tiger |

## Disaster Jaegers (15)

Art made by hand (a Pacific Rim style giant robot x a natural disaster).

| File | Disaster |
|---|---|
| `jaeger-avalanche.png` | Avalanche |
| `jaeger-blizzard.png` | Blizzard |
| `jaeger-cyclone.png` | Cyclone |
| `jaeger-drought.png` | Drought |
| `jaeger-earthquake.png` | Earthquake |
| `jaeger-flood.png` | Flood |
| `jaeger-hailstorm.png` | Hailstorm |
| `jaeger-heatwave.png` | Heatwave |
| `jaeger-landslide.png` | Landslide |
| `jaeger-sandstorm.png` | Sandstorm |
| `jaeger-thunderstorm.png` | Thunderstorm |
| `jaeger-tornado.png` | Tornado |
| `jaeger-tsunami.png` | Tsunami |
| `jaeger-volcanic-eruption.png` | Volcanic Eruption |
| `jaeger-wildfire.png` | Wildfire |

## Living Toys (28)

Art made by hand (a toy come to life).

| File | Name |
|---|---|
| `toy-parachute-trooper.png` | Parachute Trooper |
| `toy-rubber-stamp.png` | Rubber Stamp |
| `toy-bubble-wand.png` | Bubble Wand |
| `toy-water-blaster.png` | Water Blaster |
| `toy-fingertrap.png` | Finger Trap |
| `toy-beadmaze.png` | Bead Maze |
| `toy-windup-penguin.png` | Wind-Up Penguin |
| `toy-nestingdoll.png` | Nesting Doll |
| `toy-pogohopper.png` | Pogo Hopper |
| `toy-barrelmonkey.png` | Barrel Monkey |
| `toy-dominos.png` | Dominoes |
| `toy-marbles.png` | Marbles |
| `toy-ufo.png` | Toy UFO |
| `toy-nutcracker.png` | Nutcracker |
| `toy-chestmimic.png` | Toy Chest Mimic |
| `toy-snowglobe.png` | Snow Globe |
| `toy-clawmachine.png` | Claw Machine |
| `toy-drawingboard.png` | Drawing Board |
| `toy-submarine.png` | Toy Submarine |
| `toy-jackinthebox.png` | Jack-in-the-Box |
| `toy-pinwheel.png` | Pinwheel |
| `toy-legos.png` | Building Bricks |
| `toy-teddybear.png` | Teddy Bear |
| `toy-rockinghorse.png` | Rocking Horse |
| `toy-sockpuppet.png` | Sock Puppet |
| `toy-yoyo.png` | Yo-Yo |
| `toy-toysoldier.png` | Toy Soldier |
| `toy-rubberduck.png` | Rubber Duck |

## Alchemist Creations (23)

Art made by hand (a creature brewed in an alchemy lab).

| File | Name |
|---|---|
| `alchemy-solvent.png` | Solvent |
| `alchemy-salt.png` | Salt |
| `alchemy-grimroire.png` | Grimoire |
| `alchemy-sublimation.png` | Sublimation |
| `alchemy-catalystmoth.png` | Catalyst Moth |
| `alchemy-calcination.png` | Calcination |
| `alchemy-athanor.png` | Athanor |
| `alchemy-elixerangel.png` | Elixir Angel |
| `alchemy-aetherwisp.png` | Aether Wisp |
| `alchemy-alchemicalchimera.png` | Alchemical Chimera |
| `alchemy-sulfursalamander.png` | Sulfur Salamander |
| `alchemy-vaporphantom.png` | Vapor Phantom |
| `alchemy-crystalexperiment.png` | Crystal Experiment |
| `alchemy-mortarbrute.png` | Mortar Brute |
| `alchemy-runeguardian.png` | Rune Guardian |
| `alchemy-flaskmimic.png` | Flask Mimic |
| `alchemy-powerbomber.png` | Powder Bomber |
| `alchemy-automaton.png` | Automaton |
| `alchemy-elixrserpent.png` | Elixir Serpent |
| `alchemy-mushroombrewer.png` | Mushroom Brewer |
| `alchemy-cauldronbeast.png` | Cauldron Beast |
| `alchemy-golem.png` | Ruby Golem |
| `alchemy-potionimp.png` | Potion Imp |

## Prismatic Beasts (16)

Art made by hand (an exotic creature made of opal and crystal).

| File | Name |
|---|---|
| `prism-chimera.png` | Prism Chimera |
| `prism-dragon.png` | Prism Dragon |
| `prism-phoenix.png` | Prism Phoenix |
| `prism-colossus.png` | Prism Colossus |
| `prism-wispwing.png` | Prism Wispwing |
| `prism-seraph.png` | Prism Seraph |
| `prism-stalker.png` | Prism Stalker |
| `prism-drifter.png` | Prism Drifter |
| `prism-wyvern.png` | Prism Wyvern |
| `prism-owl.png` | Prism Owl |
| `prism-scorpion.png` | Prism Scorpion |
| `prism-axolotyl.png` | Prism Axolotl |
| `prism-scarab.png` | Prism Scarab |
| `prism-mantis.png` | Prism Mantis |
| `prism-wolf.png` | Prism Wolf |
| `prism-opalback.png` | Opalback |

## Patients (28)

Art made by hand (Dr. Mutagen's numbered lab experiments; Dr. Mutagen is ULTRA).

| File | Name |
|---|---|
| `patient-000.png` | Specimen Zero |
| `patient-001.png` | Brainling |
| `patient-002.png` | Tri-Eye |
| `patient-003.png` | Cyber Bunny |
| `patient-004.png` | Molten Goo |
| `patient-005.png` | Splice Twins |
| `patient-006.png` | Glass Bones |
| `patient-007.png` | Overgrowth |
| `patient-008.png` | Toxic Pup |
| `patient-009.png` | Patchwork Fox |
| `patient-010.png` | Crystal Creep |
| `patient-011.png` | Magnet Mutt |
| `patient-012.png` | Stretch |
| `patient-013.png` | Glitch Pup |
| `patient-014.png` | Gumball Frog |
| `patient-015.png` | Spiderbun |
| `patient-016.png` | Big Mouth |
| `patient-017.png` | Many-Arms |
| `patient-018.png` | Bubble Suit |
| `patient-019.png` | Jelly Bun |
| `patient-020.png` | Virus |
| `patient-021.png` | Bee Swarm |
| `patient-022.png` | Spore Shroom |
| `patient-023.png` | Grinner |
| `patient-024.png` | Regen Axolotl |
| `patient-025.png` | Bulk Bulldog |
| `patient-999.png` | Final Experiment |
| `patient-dr-mutagen.png` | Dr. Mutagen |

## Seven Deadly Sins (7)

Art made by hand. The rarest pets.

| File | Sin | Animal |
|---|---|---|
| `pride.png` | Pride | Lion |
| `greed.png` | Greed | Dragon |
| `lust.png` | Lust | Fox |
| `envy.png` | Envy | Serpent |
| `gluttony.png` | Gluttony | Boar |
| `wrath.png` | Wrath | Bull |
| `sloth.png` | Sloth | Sloth |
