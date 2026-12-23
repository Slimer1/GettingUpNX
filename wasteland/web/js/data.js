// Ashland: game data tables. Everything balance-related lives here.
window.ASH = window.ASH || {};
(() => {
  const A = ASH;
  A.VERSION = "0.16.0";

  // Terrain codes, shared with tools/bake_map.py
  A.T = { DIRT: 0, SCRUB: 1, FOREST: 2, FARM: 3, WATER: 4, MARSH: 5, RUIN_L: 6, RUIN_D: 7, ROCK: 8, SNOW: 9 };
  A.TERRAIN = [
    { name: "Wasteland", col: [138, 118, 84], fert: 0.7 },
    { name: "Scrubland", col: [118, 112, 70], fert: 0.85, wood: 6 },
    { name: "Dead forest", col: [82, 84, 52], fert: 0.6, wood: 30 },
    { name: "Old farmland", col: [150, 132, 70], fert: 1.4 },
    { name: "Toxic water", col: [52, 82, 78], fert: 0 },
    { name: "Marsh", col: [76, 92, 66], fert: 0.5 },
    { name: "Ruins", col: [112, 104, 96], fert: 0.3, scrap: 24 },
    { name: "Dense ruins", col: [86, 80, 76], fert: 0.2, scrap: 60 },
    { name: "Bare rock", col: [150, 140, 126], fert: 0.2 },
    { name: "Snow", col: [214, 214, 206], fert: 0 },
  ];

  A.RES = [
    { id: "food", name: "Food", col: "#c9a24a" },
    { id: "water", name: "Water", col: "#5fa3b8" },
    { id: "wood", name: "Wood", col: "#9a7040" },
    { id: "scrap", name: "Scrap", col: "#a8a39a" },
    { id: "parts", name: "Parts", col: "#d9682b" },
    { id: "meds", name: "Meds", col: "#d0504a" },
    { id: "iso", name: "Isotopes", col: "#a6e04a" },
    { id: "caps", name: "Caps", col: "#e0c060" },
    { id: "research", name: "Research", col: "#8fd0e0" },
  ];

  // Settlement tiers. pop = population needed; radius = claimed land in tiles.
  A.TIERS = [
    { name: "Camp", pop: 0, radius: 9, blurb: "A fire, a few tents and the will to live." },
    { name: "Settlement", pop: 12, radius: 15, blurb: "Shacks, a generator and clean water." },
    { name: "Village", pop: 35, radius: 24, happy: 50, needs: ["hall"], blurb: "Houses, a market and a reason to stay." },
    { name: "Town", pop: 90, radius: 34, needs: ["clinic", "market"], blurb: "Workshops, schools and walls." },
    { name: "City", pop: 220, radius: 48, power: 50, needs: ["townhall"], blurb: "Towers rise from the rubble." },
    { name: "Nation", pop: 500, radius: 80, needs: ["capitol"], blurb: "The wasteland has a government again." },
  ];

  // Building table.
  // size: footprint in tiles; cost: resources; build: work-days to build with one builder
  // jobs: workers at full staff; make/use: per day at full staff
  // power: + makes, - uses; house: beds; store: storage added; tier: needed tier
  // need: placement rule; area: work radius
  A.CATS = [
    { id: "home", name: "Homes" },
    { id: "food", name: "Food & water" },
    { id: "ind", name: "Industry" },
    { id: "serv", name: "Services" },
    { id: "def", name: "Defence" },
    { id: "tool", name: "Tools" },
  ];
  A.B = {
    // The seat of your people. It is never built from the menu: the Campfire is upgraded in place, stage by stage.
    hub: { name: "Campfire", cat: "none", seat: true, up: "hall", size: 2, house: 6, store: 120, jobs: 0, desc: "The heart of your people. Stores goods and shelters the first settlers." },
    hall: { name: "Meeting hall", cat: "none", seat: true, up: "townhall", size: 2, cost: { wood: 30, scrap: 20 }, build: 3, house: 10, store: 260, joy: 3, def: 3, tier: 1, desc: "A timber longhouse round the old fire. Holds more goods and settles arguments." },
    townhall: { name: "Town hall", cat: "none", seat: true, up: "cityhall", size: 2, cost: { wood: 40, scrap: 70, parts: 20 }, build: 6, house: 16, store: 460, joy: 6, def: 8, tier: 3, desc: "Brick, a clock tower and a council. People feel governed again." },
    cityhall: { name: "City hall", cat: "none", seat: true, size: 2, cost: { scrap: 150, parts: 70, caps: 150 }, build: 10, house: 24, store: 800, joy: 10, def: 15, power: -4, tier: 4, desc: "Stone columns and electric lights. The pride of the city." },
    tent: { name: "Tent", cat: "home", up: "shack", size: 1, cost: { wood: 4 }, build: 0.4, house: 2, tier: 0, desc: "Two bedrolls under patched canvas. Upgrade it to a shack later." },
    shack: { name: "Shack", cat: "home", up: "house", size: 1, cost: { wood: 6, scrap: 6 }, build: 1, house: 4, tier: 1, desc: "Sheet metal walls, a door that almost shuts. Upgrades to a house." },
    house: { name: "House", cat: "home", size: 1, cost: { wood: 10, scrap: 8, parts: 2 }, build: 2, house: 7, tier: 2, comfort: 1, desc: "A real roof. Settlers are happier here." },
    flats: { name: "Block of flats", cat: "home", up: "tower", size: 2, cost: { wood: 20, scrap: 40, parts: 12 }, build: 6, house: 28, tier: 3, comfort: 1, power: -2, desc: "Rebuilt from an old block. Needs a little power. Upgrades to a tower block." },
    tower: { name: "Tower block", cat: "home", size: 2, cost: { scrap: 90, parts: 40 }, build: 12, house: 70, tier: 4, comfort: 2, power: -6, desc: "Housing for a city. Lifts and lights need power." },

    rain: { name: "Rain catcher", cat: "food", size: 1, cost: { wood: 4, scrap: 2 }, build: 0.5, jobs: 0, make: { water: 5 }, clean: true, tier: 0, desc: "Tarps and barrels. Clean water, a little at a time. Dries up in dust storms." },
    pump: { name: "Water pump", cat: "food", size: 1, cost: { wood: 6, scrap: 8 }, build: 1, jobs: 1, make: { water: 14 }, need: "shore", tier: 0, desc: "Pulls water from a river or lake. It is dirty until purified. Place next to water." },
    garden: { name: "Scrap garden", cat: "food", size: 2, cost: { wood: 8 }, build: 1, jobs: 2, make: { food: 11 }, use: { water: 1.5 }, soil: true, tier: 0, desc: "Mutant gourds in raised beds. Grows best on old farmland, badly on rubble." },
    fisher: { name: "Fishing hut", cat: "food", size: 1, cost: { wood: 6, scrap: 2 }, build: 0.6, jobs: 2, make: { food: 7 }, need: "shore", tier: 0, desc: "Nets, rods and a smoking rack on the bank. Catches three-eyed carp. Place next to water." },
    hunter: { name: "Hunter's lodge", cat: "food", size: 1, cost: { wood: 8, scrap: 4 }, build: 1, jobs: 2, make: { food: 6 }, area: 7, wild: true, tier: 0, desc: "Hunts mole-rats and wild hogs in forest and scrub nearby." },
    cellar: { name: "Mushroom cellar", cat: "food", size: 1, cost: { wood: 10, scrap: 6 }, build: 1, jobs: 2, make: { food: 10 }, use: { water: 1 }, tier: 1, desc: "Glowing caps grown on rotten logs in a dug-out cellar. Works on any ground." },
    coop: { name: "Hen coop", cat: "food", size: 1, cost: { wood: 12, scrap: 4 }, build: 1, jobs: 1, make: { food: 8 }, use: { water: 1 }, tier: 1, desc: "Scrawny two-headed hens in a wire run. Eggs every morning." },
    well: { name: "Dug well", cat: "food", size: 1, cost: { wood: 8, scrap: 4 }, build: 0.8, jobs: 1, make: { water: 8 }, clean: true, ground: true, tier: 0, desc: "A shaft down to the water table, with a bucket and windlass. Clean water, but radiation in the ground spoils it." },
    condenser: { name: "Moisture condenser", cat: "food", size: 1, cost: { scrap: 24, parts: 8 }, build: 2, jobs: 0, make: { water: 12 }, power: -3, clean: true, tier: 2, desc: "Pulls clean water out of the air, day and night, even in storms. Needs power." },
    purifier: { name: "Water purifier", cat: "food", size: 1, cost: { scrap: 20, parts: 4 }, build: 2, jobs: 1, power: -4, purify: 40, tier: 1, desc: "Makes up to 40 water a day safe to drink." },
    farm: { name: "Irrigated farm", cat: "food", size: 3, cost: { wood: 20, scrap: 10, parts: 4 }, build: 3, jobs: 4, make: { food: 36 }, use: { water: 6 }, soil: true, tier: 2, desc: "Big fields with ditches. Best on old farmland." },
    orchard: { name: "Orchard", cat: "food", size: 2, cost: { wood: 24, scrap: 8, parts: 2 }, build: 3, jobs: 3, make: { food: 24 }, use: { water: 3 }, soil: true, tier: 2, desc: "Rows of hardy apple trees grafted from survivors. Best on old farmland." },
    waterworks: { name: "Waterworks", cat: "food", size: 2, cost: { scrap: 60, parts: 24, wood: 20 }, build: 6, jobs: 3, make: { water: 60 }, power: -10, clean: true, need: "shore", tier: 3, desc: "Settling tanks, sand filters and pumps. Lots of clean water from a river or lake. Place next to water." },
    hydro: { name: "Hydroponics", cat: "food", size: 2, cost: { scrap: 40, parts: 16 }, build: 5, jobs: 3, make: { food: 38 }, use: { water: 5 }, power: -8, tier: 3, desc: "Grows food anywhere, under lamps." },

    scav: { name: "Scavenger post", cat: "ind", size: 1, cost: { wood: 6 }, build: 0.6, jobs: 2, make: { scrap: 8 }, area: 6, mine: "scrap", tier: 0, desc: "Strips ruins nearby for scrap, and some old timber. Ruins run out." },
    lumber: { name: "Woodcutter", cat: "ind", size: 1, cost: { scrap: 4 }, build: 0.6, jobs: 2, make: { wood: 8 }, area: 6, mine: "wood", tier: 0, desc: "Cuts dead trees nearby. Trees run out unless planted." },
    haul: { name: "Hauling post", cat: "ind", size: 1, cost: { wood: 10, scrap: 4 }, build: 0.8, jobs: 4, haul: true, tier: 0, desc: "Handcarts and strong backs. Its haulers do nothing but carry: supplies from the stores to the buildings that need them, and what buildings make back to the stores. Set how many work here." },
    store: { name: "Storage shed", cat: "ind", size: 1, cost: { wood: 10, scrap: 4 }, build: 0.8, store: 150, tier: 0, desc: "More room for every resource." },
    generator: { name: "Wood generator", cat: "ind", size: 1, cost: { scrap: 14, wood: 6 }, build: 1.5, jobs: 1, use: { wood: 3 }, power: 12, tier: 1, desc: "Burns wood for power." },
    workshop: { name: "Workshop", cat: "ind", size: 2, cost: { wood: 16, scrap: 16 }, build: 2, jobs: 2, make: { parts: 4 }, use: { scrap: 6, wood: 2 }, tier: 1, desc: "Turns scrap and wood into parts for better buildings." },
    nursery: { name: "Tree nursery", cat: "ind", size: 1, cost: { wood: 6, scrap: 6 }, build: 1, jobs: 1, area: 5, plant: true, use: { water: 1 }, tier: 1, desc: "Plants saplings on bare ground nearby." },
    windmill: { name: "Wind turbine", cat: "ind", size: 1, cost: { scrap: 24, parts: 8 }, build: 2, jobs: 0, power: 9, tier: 2, desc: "Free power, as long as the wind blows." },
    depot: { name: "Warehouse", cat: "ind", size: 2, cost: { wood: 30, scrap: 30, parts: 6 }, build: 3, store: 600, tier: 2, desc: "A big store for a growing town." },
    reactor: { name: "Nuclear reactor", cat: "ind", size: 3, cost: { scrap: 200, parts: 120 }, build: 20, jobs: 6, power: 120, use: { iso: 2 }, tier: 4, desc: "An old-world fission pile, rebuilt. Burns isotopes from air scrubbers, soil leachers and water decontaminators for a huge amount of power." },

    archive: { name: "Archive", cat: "serv", size: 1, cost: { wood: 12, scrap: 10 }, build: 1.5, jobs: 1, make: { research: 1.5 }, tier: 1, desc: "Old books, maps and dead terminals dug from the ruins. Makes research points." },
    lab: { name: "Research lab", cat: "serv", size: 2, cost: { scrap: 50, parts: 20 }, build: 5, jobs: 3, make: { research: 7 }, use: { parts: 0.5 }, power: -6, tier: 3, desc: "Scientists, a working computer and a radio dish. Makes a lot of research." },
    clinic: { name: "Clinic", cat: "serv", size: 1, cost: { wood: 10, scrap: 16, parts: 4 }, build: 2, jobs: 2, make: { meds: 3 }, power: -3, heal: 6, tier: 1, desc: "Makes meds and treats the sick." },
    bar: { name: "Saloon", cat: "serv", size: 1, cost: { wood: 14, scrap: 8 }, build: 1.5, jobs: 1, use: { food: 2 }, joy: 8, tier: 1, desc: "Moonshine and music. Settlers are happier." },
    market: { name: "Market", cat: "serv", size: 2, cost: { wood: 20, scrap: 12 }, build: 2, jobs: 2, trade: true, joy: 4, tier: 2, desc: "Makes caps from trade, and lets you buy and sell." },
    school: { name: "School", cat: "serv", size: 2, cost: { wood: 24, scrap: 20, parts: 10 }, build: 4, jobs: 2, boost: 0.08, joy: 3, tier: 3, desc: "Every job is done 8% better." },
    scrubber: { name: "Air scrubber", cat: "serv", size: 1, cost: { scrap: 40, parts: 20 }, build: 4, jobs: 1, power: -8, area: 9, scrub: "air", make: { iso: 3 }, tier: 3, desc: "Big fans pull radioactive dust out of the air around it. The wind blows fallout in from hot ground and storms, so put it downwind of trouble or by your homes. What it filters out is packed into isotopes, fuel for a nuclear reactor." },
    leacher: { name: "Soil leacher", cat: "serv", size: 1, cost: { scrap: 36, parts: 16, wood: 10 }, build: 4, jobs: 2, power: -6, area: 6, scrub: "ground", make: { iso: 3 }, tier: 3, desc: "Digs up hot soil, washes the radiation out of it and puts it back clean. Slowly cleans the ground nearby, so you can build and farm there. Makes isotopes, fuel for a nuclear reactor." },
    wclean: { name: "Water decontaminator", cat: "serv", size: 1, cost: { scrap: 36, parts: 18 }, build: 4, jobs: 2, power: -6, area: 9, scrub: "water", make: { iso: 3 }, need: "shore", tier: 3, desc: "Settling tanks and ion filters on the bank. Cleans the radiation out of the river or lake nearby, which spreads along the water. Clean rivers mean healthy fish and safe pumps. Makes isotopes, fuel for a nuclear reactor. Place next to water." },
    hospital: { name: "Hospital", cat: "serv", size: 2, cost: { scrap: 60, parts: 30 }, build: 8, jobs: 4, make: { meds: 8 }, power: -10, heal: 20, joy: 4, tier: 4, desc: "Cures the sick and keeps the city healthy." },
    capitol: { name: "Capitol", cat: "serv", size: 3, cost: { scrap: 400, parts: 200, wood: 200, caps: 500 }, build: 30, jobs: 10, joy: 15, tier: 4, capitol: true, desc: "Seat of a new nation. Build it to win." },

    watch: { name: "Watchtower", cat: "def", up: "turret", size: 1, cost: { wood: 10, scrap: 4 }, build: 1, jobs: 1, def: 8, tier: 0, desc: "A lookout with a rifle. Defends against raiders." },
    wall: { name: "Wall", cat: "def", size: 1, cost: { scrap: 3 }, build: 0.2, def: 0.6, line: true, tier: 1, desc: "Scrap barricade. Drag to build a line." },
    barracks: { name: "Militia barracks", cat: "def", size: 2, cost: { wood: 30, scrap: 40, parts: 10 }, build: 5, jobs: 6, def: 45, use: { food: 3 }, tier: 3, desc: "Trained guards for a town." },
    turret: { name: "Turret", cat: "def", size: 1, cost: { scrap: 30, parts: 20 }, build: 3, def: 25, power: -3, tier: 4, desc: "An automatic gun. Needs power." },

    road: { name: "Road", cat: "tool", size: 1, cost: { scrap: 1 }, build: 0.05, line: true, tier: 0, desc: "Settlers walk faster on roads. Drag to build." },
    clear: { name: "Clear land", cat: "tool", size: 1, cost: {}, build: 0.3, line: true, rect: true, tool: true, tier: 0, desc: "Ruins, trees and scrub must be cleared before you build. Drag a box; builders salvage it and you keep the scrap and wood." },
    remove: { name: "Demolish", cat: "tool", size: 1, cost: {}, tool: true, line: true, tier: 0, desc: "Pull down a building. You get half its cost back." },
  };

  // More buildings (v0.16). Same fields as above; footprints are in SIZE below.
  Object.assign(A.B, {
    trailer: { name: "Trailer home", cat: "home", size: 1, cost: { scrap: 10 }, build: 0.6, house: 3, tier: 0, desc: "An old caravan up on blocks, with a tarp awning. Quick to set up." },
    bunk: { name: "Bunkhouse", cat: "home", size: 1, cost: { wood: 14, scrap: 6 }, build: 1.2, house: 8, tier: 1, desc: "Rows of bunks in a long plank shed. Lots of beds, little comfort." },
    cabin: { name: "Log cabin", cat: "home", size: 1, cost: { wood: 18 }, build: 1.5, house: 5, comfort: 1, tier: 1, desc: "Round logs, a stone chimney and a porch. Cosy." },
    terrace: { name: "Terrace row", cat: "home", size: 2, cost: { wood: 24, scrap: 24, parts: 6 }, build: 4, house: 18, comfort: 1, tier: 3, desc: "A row of old brick houses patched back together." },
    dome: { name: "Geodesic dome", cat: "home", size: 2, cost: { scrap: 50, parts: 25 }, build: 6, house: 22, comfort: 2, power: -2, tier: 4, desc: "Light, warm and sealed against the dust. Needs a little power." },
    bunker: { name: "Fallout bunker", cat: "home", size: 2, cost: { scrap: 70, parts: 30 }, build: 8, house: 30, comfort: 1, def: 5, power: -3, tier: 4, desc: "An old shelter dug out and aired. Many beds underground, and safe from raiders." },
    manor: { name: "Manor house", cat: "home", size: 2, cost: { wood: 40, scrap: 30, parts: 15 }, build: 7, house: 14, comfort: 3, joy: 2, tier: 4, desc: "A grand old house with a garden. The best homes in the wasteland." },

    trapper: { name: "Trapper's hut", cat: "food", size: 1, cost: { wood: 6 }, build: 0.6, jobs: 1, make: { food: 4 }, area: 6, wild: true, tier: 0, desc: "Snares and cages set in the scrub. Catches small game in wild land nearby." },
    smokehouse: { name: "Smokehouse", cat: "food", size: 1, cost: { wood: 12, scrap: 4 }, build: 1, jobs: 2, make: { food: 9 }, use: { wood: 1.5 }, tier: 1, desc: "Smokes meat and fish over a slow wood fire, so less goes bad. Burns wood." },
    piggery: { name: "Pig pen", cat: "food", size: 2, cost: { wood: 16, scrap: 6 }, build: 1.5, jobs: 2, make: { food: 12 }, use: { water: 2 }, tier: 1, desc: "Hairy hogs that eat anything. Needs water." },
    goats: { name: "Goat pasture", cat: "food", size: 2, cost: { wood: 14, scrap: 4 }, build: 1.2, jobs: 2, make: { food: 10 }, use: { water: 1 }, soil: true, tier: 1, desc: "Goats graze the rough grass for milk and cheese. Best on grassland and old farms." },
    bees: { name: "Bee hives", cat: "food", size: 1, cost: { wood: 10 }, build: 0.8, jobs: 1, make: { food: 5 }, joy: 1, soil: true, tier: 1, desc: "Hardy bees and their honey. Best near flowers on old farmland." },
    greenhouse: { name: "Greenhouse", cat: "food", size: 2, cost: { wood: 20, scrap: 20, parts: 4 }, build: 3, jobs: 2, make: { food: 18 }, use: { water: 2.5 }, tier: 2, desc: "Salvaged glass over raised beds. Grows food on any ground." },
    paddy: { name: "Marsh paddy", cat: "food", size: 2, cost: { wood: 16, scrap: 6 }, build: 2, jobs: 3, make: { food: 20 }, use: { water: 1 }, need: "shore", tier: 2, desc: "Flooded terraces of rice and cress at the water's edge. Place next to water." },
    fishfarm: { name: "Fish farm", cat: "food", size: 2, cost: { wood: 20, scrap: 16 }, build: 2.5, jobs: 2, make: { food: 16 }, need: "shore", tier: 2, desc: "Pens of carp fed on scraps, fenced off from the river. Place next to water." },
    algae: { name: "Algae vats", cat: "food", size: 2, cost: { scrap: 30, parts: 12 }, build: 4, jobs: 2, make: { food: 16 }, use: { water: 3 }, power: -4, tier: 3, desc: "Green slurry under lights, pressed into cakes. Not tasty, but a lot of food." },
    cistern: { name: "Cistern", cat: "food", size: 1, cost: { wood: 8, scrap: 10 }, build: 1, jobs: 0, make: { water: 6 }, clean: true, tier: 1, desc: "A big covered tank that catches the runoff from roofs. Clean water. Dries up in dust storms." },
    still: { name: "Solar still", cat: "food", size: 1, cost: { scrap: 16, parts: 4 }, build: 1.5, jobs: 0, make: { water: 7 }, clean: true, tier: 2, desc: "Sun-heated trays that sweat out clean water from damp ground." },
    boiler: { name: "Boiling vat", cat: "food", size: 1, cost: { wood: 8, scrap: 8 }, build: 1, jobs: 1, use: { wood: 2 }, purify: 25, tier: 1, desc: "Boils dirty water over a fire, making up to 25 water a day safe to drink. Burns wood." },
    borehole: { name: "Deep borehole", cat: "food", size: 1, cost: { scrap: 30, parts: 12 }, build: 3, jobs: 2, make: { water: 26 }, clean: true, ground: true, power: -4, tier: 3, desc: "A drilled shaft and electric pump deep into clean water. Radiation in the ground spoils it." },

    lumberyard: { name: "Lumber yard", cat: "ind", size: 2, cost: { wood: 10, scrap: 20, parts: 4 }, build: 2.5, jobs: 3, make: { wood: 14 }, area: 7, mine: "wood", tier: 2, desc: "Crosscut saws and a log loader. Fells trees nearby faster than a woodcutter." },
    salvage: { name: "Salvage yard", cat: "ind", size: 2, cost: { wood: 16, scrap: 10, parts: 4 }, build: 2.5, jobs: 3, make: { scrap: 14 }, area: 8, mine: "scrap", tier: 2, desc: "Cranes and cutting torches strip the ruins nearby, and some old timber." },
    sorter: { name: "Junk sorter", cat: "ind", size: 1, cost: { wood: 10, scrap: 6 }, build: 1, jobs: 2, make: { scrap: 5, parts: 0.5 }, tier: 1, desc: "Sifts old rubbish heaps for metal and the odd working part. Works anywhere." },
    smelter: { name: "Smelter", cat: "ind", size: 2, cost: { wood: 14, scrap: 24 }, build: 2.5, jobs: 3, make: { parts: 6 }, use: { scrap: 8, wood: 3 }, tier: 2, desc: "A brick furnace that melts scrap into new metal for parts. Burns wood." },
    foundry: { name: "Foundry", cat: "ind", size: 2, cost: { scrap: 50, parts: 16 }, build: 5, jobs: 4, make: { parts: 10 }, use: { scrap: 12 }, power: -8, tier: 3, desc: "An electric arc furnace and casting floor. Lots of parts. Needs power." },
    toolsmith: { name: "Toolsmith", cat: "ind", size: 1, cost: { wood: 12, scrap: 14, parts: 4 }, build: 2, jobs: 2, use: { parts: 0.5, scrap: 1 }, boost: 0.05, tier: 2, desc: "Keeps everyone's tools sharp. Every job is done 5% better." },
    forester: { name: "Forester's lodge", cat: "ind", size: 1, cost: { wood: 12, scrap: 6 }, build: 1.2, jobs: 2, area: 7, plant: true, use: { water: 1 }, tier: 2, desc: "Two foresters plant and tend saplings on bare ground nearby." },
    silo: { name: "Grain silo", cat: "ind", size: 1, cost: { wood: 16, scrap: 12 }, build: 1.5, store: 220, tier: 1, desc: "A tall metal bin. More room for every resource." },
    vault: { name: "Old-world vault", cat: "ind", size: 2, cost: { scrap: 120, parts: 50 }, build: 10, store: 1200, power: -3, tier: 4, desc: "A sealed underground store. Huge room for every resource." },
    charcoal: { name: "Charcoal burner", cat: "ind", size: 1, cost: { wood: 10, scrap: 10 }, build: 1.2, jobs: 1, use: { wood: 2.5 }, power: 10, tier: 1, desc: "Turfed kilns make charcoal that drives a steam engine. Burns wood for power." },
    biogas: { name: "Biogas digester", cat: "ind", size: 1, cost: { scrap: 24, parts: 8 }, build: 2.5, jobs: 1, use: { food: 3 }, power: 18, tier: 2, desc: "Rotting scraps in a sealed tank give gas for an engine. Burns food for power." },
    watermill: { name: "Water wheel", cat: "ind", size: 1, cost: { wood: 24, scrap: 12, parts: 6 }, build: 3, jobs: 0, power: 14, need: "shore", tier: 2, desc: "A paddle wheel turned by the current drives a dynamo. Free power. Place next to water." },
    solar: { name: "Solar array", cat: "ind", size: 2, cost: { scrap: 30, parts: 14 }, build: 3, jobs: 0, power: 7, tier: 3, desc: "Rows of salvaged panels. Free power, though not much." },
    geothermal: { name: "Geothermal plant", cat: "ind", size: 2, cost: { scrap: 160, parts: 80 }, build: 16, jobs: 3, power: 40, tier: 4, desc: "Drills deep into hot rock and drives turbines with the steam. A lot of clean power." },
    centrifuge: { name: "Isotope centrifuge", cat: "ind", size: 1, cost: { scrap: 60, parts: 40 }, build: 6, jobs: 2, use: { scrap: 10 }, make: { iso: 1.5 }, power: -12, tier: 4, desc: "Spins trace isotopes out of irradiated scrap, to fuel a reactor without cleaning up." },
    electronics: { name: "Electronics bench", cat: "ind", size: 1, cost: { scrap: 20, parts: 10 }, build: 2, jobs: 2, use: { parts: 1.5 }, make: { research: 2 }, power: -2, tier: 3, desc: "Takes old machines apart to learn how they worked. Uses parts, makes research." },

    library: { name: "Library", cat: "serv", size: 2, cost: { wood: 24, scrap: 16 }, build: 3, jobs: 2, make: { research: 3 }, joy: 2, tier: 2, desc: "Shelves of rescued books and a reading room. Makes research, and people like it." },
    observatory: { name: "Observatory", cat: "serv", size: 1, cost: { scrap: 40, parts: 20 }, build: 4, jobs: 2, make: { research: 5 }, power: -3, tier: 3, desc: "A telescope under a dome, and a radio listening to the sky. Makes research." },
    university: { name: "University", cat: "serv", size: 3, cost: { wood: 60, scrap: 120, parts: 60 }, build: 14, jobs: 6, make: { research: 14 }, use: { parts: 1 }, power: -8, boost: 0.04, tier: 4, desc: "Lecture halls and workshops. A lot of research, and every job is done 4% better." },
    chapel: { name: "Chapel", cat: "serv", size: 1, cost: { wood: 16, scrap: 6 }, build: 1.5, jobs: 1, joy: 6, tier: 1, desc: "A quiet place with candles and a cracked bell. Settlers are happier." },
    park: { name: "Memorial garden", cat: "serv", size: 1, cost: { wood: 10 }, build: 0.8, jobs: 0, joy: 3, tier: 1, desc: "Flowers and a stone for those who were lost. Settlers are a little happier." },
    pit: { name: "Fight pit", cat: "serv", size: 2, cost: { wood: 20, scrap: 20 }, build: 2, jobs: 2, joy: 10, tier: 2, desc: "Boxing, wrestling and loud betting in a scrap ring. Settlers are much happier." },
    theatre: { name: "Theatre", cat: "serv", size: 2, cost: { wood: 30, scrap: 30, parts: 10 }, build: 5, jobs: 3, joy: 12, power: -2, tier: 3, desc: "Plays, music and the odd film on a sheet. Settlers are much happier." },
    bath: { name: "Bathhouse", cat: "serv", size: 2, cost: { wood: 20, scrap: 16 }, build: 2.5, jobs: 2, use: { water: 4, wood: 1 }, joy: 5, heal: 3, tier: 2, desc: "Hot baths and steam. Keeps people clean, happy and a little healthier. Uses water and wood." },
    apothecary: { name: "Apothecary", cat: "serv", size: 1, cost: { wood: 12, scrap: 8 }, build: 1.5, jobs: 1, make: { meds: 2 }, use: { food: 1 }, tier: 1, desc: "Herbal remedies brewed from roots and fungi. Makes meds." },
    radio: { name: "Radio station", cat: "serv", size: 1, cost: { scrap: 30, parts: 16 }, build: 3, jobs: 2, joy: 6, boost: 0.03, power: -4, tier: 3, desc: "Music, news and work songs on the air. Settlers are happier and every job is done 3% better." },
    inn: { name: "Traveller's inn", cat: "serv", size: 2, cost: { wood: 24, scrap: 12 }, build: 2.5, jobs: 2, trade: true, joy: 3, house: 4, tier: 2, desc: "Beds and stew for caravans. Makes caps from travellers." },
    tradepost: { name: "Trading post", cat: "serv", size: 1, cost: { wood: 12, scrap: 6 }, build: 1, jobs: 1, trade: true, tier: 1, desc: "A counter and a scale by the road. Makes caps from passing traders." },

    sniper: { name: "Sniper nest", cat: "def", size: 1, cost: { wood: 10, scrap: 8 }, build: 1, jobs: 1, def: 12, tier: 1, desc: "A sandbagged perch with a long rifle and a good view." },
    pillbox: { name: "Pillbox", cat: "def", size: 1, cost: { scrap: 30, parts: 6 }, build: 2.5, jobs: 2, def: 18, tier: 2, desc: "A concrete gun post with slits on every side." },
    gate: { name: "Gatehouse", cat: "def", size: 1, cost: { wood: 16, scrap: 20 }, build: 2, jobs: 1, def: 14, tier: 2, desc: "Twin towers and a barred gate to check who comes in." },
    mortar: { name: "Mortar pit", cat: "def", size: 1, cost: { scrap: 40, parts: 20 }, build: 3, jobs: 3, def: 35, use: { parts: 0.5 }, tier: 3, desc: "Shells lobbed at raiders before they reach the walls. Uses parts." },
    radar: { name: "Radar station", cat: "def", size: 2, cost: { scrap: 60, parts: 40 }, build: 6, jobs: 1, def: 20, boost: 0.02, power: -6, tier: 4, desc: "A turning dish sees raiders coming far off. Needs power." },
  });

  // Technologies bought with research points. tier = settlement tier needed; need = tech needed first
  A.TECH = [
    { id: "tools", name: "Better tools", cost: 15, tier: 0, desc: "Scavengers and woodcutters gather 20% more." },
    { id: "crops", name: "Crop rotation", cost: 20, tier: 1, desc: "Gardens, farms and hunters make 20% more food." },
    { id: "filters", name: "Charcoal filters", cost: 25, tier: 1, desc: "Purifiers clean 50% more water, and a quarter of pump water is safe to drink." },
    { id: "carpentry", name: "Carpentry", cost: 25, tier: 1, desc: "Builders work 25% faster." },
    { id: "medicine", name: "Field medicine", cost: 30, tier: 1, desc: "Clinics heal 50% more and settlers fall sick 25% less." },
    { id: "shelving", name: "Shelving", cost: 30, tier: 2, desc: "Every store holds 25% more." },
    { id: "walls", name: "Fortification", cost: 40, tier: 2, desc: "All defence is 25% stronger." },
    { id: "engines", name: "Engine tuning", cost: 45, tier: 2, need: "tools", desc: "Generators, turbines and reactors make 20% more power." },
    { id: "trade", name: "Trade routes", cost: 50, tier: 2, desc: "Markets make 40% more caps and you get better prices." },
    { id: "irrigation", name: "Drip irrigation", cost: 60, tier: 3, need: "crops", desc: "Farms and gardens use half as much water, and make 15% more food." },
    { id: "schooling", name: "Literacy", cost: 70, tier: 3, desc: "Schools give twice the bonus." },
    { id: "decon", name: "Decontamination", cost: 90, tier: 3, need: "medicine", desc: "Air scrubbers, soil leachers and water decontaminators work three times as fast, and radiation makes people sick half as often." },
    { id: "prefab", name: "Prefab housing", cost: 100, tier: 4, need: "carpentry", desc: "Upgrades cost 30% less." },
    { id: "fusion", name: "Cold fusion", cost: 160, tier: 4, need: "engines", desc: "Reactors burn half the isotopes and make 50% more power." },
  ];

  // Upgrading pays the new building's price less half of what the old one cost
  A.upCost = (from, to, G) => {
    const out = {}, fc = A.B[from].cost || {}, k = G && G.tech && G.tech.includes("prefab") ? 0.7 : 1;
    for (const [r, v] of Object.entries(A.B[to].cost || {})) { const c = Math.ceil(Math.max(0, v - Math.floor((fc[r] || 0) * 0.5)) * k); if (c) out[r] = c; }
    return out;
  };

  // Which buildings appear in which order in each category
  A.ORDER = Object.keys(A.B).filter(k => A.B[k] && A.B[k].cat !== "none").map((k, i) => [k, i]).sort((a, b) => (A.B[a[0]].tier || 0) - (A.B[b[0]].tier || 0) || a[1] - b[1]).map(p => p[0]);

  // The map grid: each tile of the source maps is split into GRID x GRID game tiles. Footprints, work areas and land
  // radii above are written in source-map tiles and scaled here, so a 1-tile shack covers 3 x 3 game tiles.
  A.GRID = 3;
  // Footprints in game tiles. Models are drawn to fit them (b.u is the size a model is authored at).
  const SIZE = {
    hub: 6, hall: 6, townhall: 6, cityhall: 6,
    tent: 1, shack: 2, house: 3, flats: 4, tower: 4,
    rain: 2, pump: 2, fisher: 2, garden: 4, hunter: 3, cellar: 3, coop: 3, well: 1, condenser: 2, purifier: 3, farm: 8, orchard: 6, waterworks: 5, hydro: 5,
    scav: 3, lumber: 3, haul: 3, store: 3, generator: 3, workshop: 4, nursery: 3, windmill: 2, depot: 5, reactor: 8,
    archive: 3, lab: 5, clinic: 3, bar: 3, market: 5, school: 5, scrubber: 2, leacher: 3, wclean: 3, hospital: 6, capitol: 9,
    watch: 2, turret: 2, barracks: 5,
    trailer: 2, bunk: 3, cabin: 3, terrace: 4, dome: 4, bunker: 5, manor: 5,
    trapper: 2, smokehouse: 3, piggery: 4, goats: 6, bees: 3, greenhouse: 5, paddy: 5, fishfarm: 4, algae: 4, cistern: 3, still: 3, boiler: 3, borehole: 3,
    lumberyard: 4, salvage: 5, sorter: 3, smelter: 4, foundry: 5, toolsmith: 3, forester: 3, silo: 3, vault: 6, charcoal: 3, biogas: 3, watermill: 3, solar: 4, geothermal: 6, centrifuge: 3, electronics: 3,
    library: 4, observatory: 3, university: 7, chapel: 3, park: 3, pit: 5, theatre: 5, bath: 4, apothecary: 3, radio: 3, inn: 4, tradepost: 3,
    sniper: 2, pillbox: 3, gate: 3, mortar: 3, radar: 4,
  };
  for (const [k, b] of Object.entries(A.B)) { b.u = b.size; if (!b.line) b.size = SIZE[k] || b.size * A.GRID; if (b.area) b.area *= A.GRID; }
  for (const t of A.TIERS) t.radius *= A.GRID;
  // line tools are painted one fine tile at a time
  Object.assign(A.B.road, { cost: { scrap: 0.4 }, build: 0.02 });
  Object.assign(A.B.wall, { cost: { scrap: 1 }, build: 0.07, def: 0.2 });
  A.hubC = G => ({ x: G.hub.x + A.B.hub.size / 2, y: G.hub.y + A.B.hub.size / 2 });

  A.DAY_SECONDS = 288; // real seconds per game day at 1x: one real second is five game minutes
  A.START = { food: 40, water: 40, wood: 40, scrap: 30, parts: 0, meds: 4, caps: 50, research: 0 };
  A.START_POP = 5;
})();
