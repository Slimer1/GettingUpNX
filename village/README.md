# First Timber

A 3D first-person game about building a village. You start alone with a tent, an axe and a workbench. You fell trees,
saw the logs into planks and nail up the first cabin one piece at a time. Finished homes bring people, people take jobs,
and the camp grows: homestead, hamlet, village, town, city.

It runs in a web browser and has nothing to do with the Switch port in the rest of this repository.

You and every villager get better at whatever you do. You rent out the homes you build, set the rent, and improve every building level by level, from a shack with cots to
gilded halls: 5 levels for timber, 10 for stone, 20 for brick. Only people without a job pay rent, and everyone eats three times a day.
The mayor's house replaces your tent and makes you learn faster, and the mayor's mansion, with 100 levels, replaces the house. You
earn coins yourself with timing-based daily work: firewood, the forge, ale, a market stall, fishing and more.

Goods lie where they are made: each sawmill, quarry, farm, brickworks, coop and bakery keeps its own stock, and only the yard at camp
and the stores hold everything. Hauliers, who work from storehouses and warehouses, move goods between them by handcart. Happiness sets how
fast people work: half speed when miserable, half as fast again when delighted.

| Store | Room for each kind of goods | Hauliers |
| --- | --- | --- |
| Shed (timber) | 40 | none |
| Storehouse (timber) | 100 | 1 |
| Stone warehouse | 300 | 3 |
| Brick warehouse | 800 | 6 |

Three stores take only certain goods: the lumber yard (200 logs, 200 planks), the mason's yard (200 stone, 200 bricks) and the granary (250 food).

The build book has six tabs: homes, food and water, workshops, stores, town and streets. Roads, boardwalks, fences and hedges are
stretched: press once to start, look or walk to the size you want, and press again to lay up to 80 pieces.

In the mayor's house or mansion you can let people without a job find their own. They take what the village needs most and what they are best at.

Every trade has its own workplace. Besides the sawmill, quarry, farm, brickworks, market and tavern, these change the rest of the village:

| Workplace | Worker | What it does |
| --- | --- | --- |
| Chicken coop | Hen keeper | Brings in eggs |
| Water pump | Water carrier | Has to stand within 10 metres of the lake, and lays its own pipe. Watered farms give half as much again; people are happier with enough to drink (1 water each a day); bakers use it too |
| Weaver's workshop | Weaver | Earns coins and keeps everyone happier |
| Bakery | Baker | Turns 2 grain into 5 loaves, 6 with water |
| Schoolhouse | Teacher | Workers learn half as fast again while school is in |
| Orchard | Farmer | Brings in apples |
| Pottery | Potter | Earns coins |
| Apothecary | Healer | Calls on whoever is unhappiest, and keeps everyone happier |
| Fisher's hut | none | Within 14 metres of the lake. Every fisher lands nearly half as much again |
| Windmill | none | A third more bread from the same grain |
| Chapel | none | Everyone is happier |
| Bath house | none | Everyone is happier while there are 10 water a day for it |
| Library | none | You and everyone else learn a fifth faster |

People have voices, and each of the sixty has their own stories to tell. They stop to talk to each other, greet you as you pass, and ask favours: find a lost thing or a
stray animal, take a message, bring crystals, build something, or look for a place out in the valley. Favours pay coins and are kept in the journal (J).

There are nine places to find: three caves under the hills, a wreck, a great oak, a ring of singing stones, and three ruins you can restore.

| Ruin | Can be restored from | Coins | What it does |
| --- | --- | --- | --- |
| Watchtower | hamlet | 60 | New people arrive about twice as often |
| Abbey | village | 120 | Everyone is happier and learns a tenth faster |
| Castle | town | 300 | Everyone is happier, and homes earn a tenth more rent |

Benches, trees, gardens, fountains, lanterns and the founder's statue make everyone a little happier too.

## Running it

It needs a web server, because browsers don't load modules from `file://`:

```sh
cd village
python3 -m http.server 8000
```

Then open <http://localhost:8000>. There is no build step. three.js is included in `lib/` (MIT licence).

## Where things are

| File | What it holds |
|---|---|
| `js/blueprints.js` | Every building, piece by piece; the settlement sizes; the jobs. **Change costs, homes and unlocks here** |
| `js/sim.js` | The rules: stock, building, days, food, rent, villagers and their work, saving |
| `js/sculpt.js` | The sculpted models: people, trees, boulders, bushes, hens and your own hand, each shaped as one smooth surface; faces are one head stretched by sixteen measurements per person |
| `js/shapes.js` | Sacks, barrels, crops, flowers, jars, chairs, statues and other rounded shapes, and a hat for each job |
| `js/nav.js` | How villagers find their way round walls, furniture, fences and water |
| `js/levels.js` | What each building gains with each level, one line a level, the mansion's rooms, and what the levels cost |
| `js/parts.js` | The small set of helpers that buildings are written with |
| `js/skills.js` | Skills and what they give, daily work and its pay, rents |
| `js/main.js` | The player: moving, carrying, chopping, sawing, nailing, and all controls |
| `js/world.js` | The valley: ground, lake, trees, boulders, sky, day and night |
| `js/scene.js` | Drawing people, goods, piles, building outlines, chips and the camp |
| `js/ui.js` | The goal box, build book, people list and pause screen |
| `js/places.js` | The caves, ruins, wreck, oak and stones: where they are, what is in them, treasure and crystals |
| `js/quests.js` | The favours people ask, and following one to its end |
| `js/voices.js` | What everybody says and how they sound. **Change people's lines here** |
| `js/wild.js` | Birds, deer, rabbits, foxes, squirrels, dogs, cats, bats, butterflies and fireflies |
| `js/ambient.js` | Background sound: birdsong, footsteps, bells, the town at work |
| `js/gfx.js`, `js/audio.js` | Textures and sounds, all made in code |

Numbers worth knowing: a tree takes 6 hits and gives 3 logs, a log gives 4 planks (`act` in `main.js`), carrying limits
start at `CARRY` in `sim.js` and grow with strength, and the length of a day is in `step` in `sim.js`.
