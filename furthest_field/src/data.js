// All the numbers and words of the game. Balance changes belong here.

// shape picks the icon: lump, bar, gem, wheat, drop, chip, cell, tile, coil
export const ITEMS = {
  wheat: { name: 'Wheat', color: '#f2c14e', shape: 'wheat' },
  stone: { name: 'Stone', color: '#a9a59b', shape: 'lump' },
  coal: { name: 'Coal', color: '#4a4a55', shape: 'lump' },
  copper: { name: 'Copper ore', color: '#e0814a', shape: 'lump' },
  iron: { name: 'Iron ore', color: '#c9a08c', shape: 'lump' },
  quartz: { name: 'Quartz', color: '#f3e6f7', shape: 'gem' },
  titanium: { name: 'Titanium ore', color: '#8fb4d9', shape: 'lump' },
  uranium: { name: 'Uranium', color: '#8dea54', shape: 'gem' },
  copperBar: { name: 'Copper bar', color: '#e8894f', shape: 'bar' },
  ironBar: { name: 'Iron bar', color: '#c7c3bf', shape: 'bar' },
  steel: { name: 'Steel', color: '#8ea3b0', shape: 'bar' },
  titaniumPlate: { name: 'Titanium plate', color: '#9cc4ec', shape: 'tile' },
  circuit: { name: 'Circuit', color: '#4fc487', shape: 'chip' },
  fuel: { name: 'Rocket fuel', color: '#ff7a59', shape: 'drop' },
  helium: { name: 'Helium-3', color: '#c9f0ff', shape: 'cell' },
  cinnabar: { name: 'Cinnabar', color: '#e8434f', shape: 'gem' },
  brimstone: { name: 'Brimstone', color: '#ffe14a', shape: 'gem' },
  ice: { name: 'Deep ice', color: '#8ce4ff', shape: 'gem' },
  ionCell: { name: 'Ion cell', color: '#7fd8ff', shape: 'cell' },
  processor: { name: 'Processor', color: '#c58bff', shape: 'chip' },
  heatTile: { name: 'Heat tile', color: '#ff9d3c', shape: 'tile' },
  warpCoil: { name: 'Warp coil', color: '#ff7be0', shape: 'coil' },
  core: { name: 'Scrap core', color: '#ff9a5c', shape: 'cell' },
  signal: { name: 'Signal crystal', color: '#6bffd0', shape: 'gem' },
};

// hp is seconds of digging at power 1; tier is the pick needed.
export const TILES = [
  null,
  { id: 'dirt', name: 'Dirt', hp: 0.32, tier: 0, color: '#8a5a3a' },
  { id: 'stone', name: 'Stone', hp: 0.8, tier: 0, color: '#8b8880', drop: 'stone', n: 1 },
  { id: 'deepstone', name: 'Deep stone', hp: 2.4, tier: 2, color: '#5d6478', drop: 'stone', n: 2 },
  { id: 'basalt', name: 'Basalt', hp: 4.5, tier: 3, color: '#46394f', drop: 'stone', n: 3 },
  { id: 'bedrock', name: 'Bedrock', hp: Infinity, tier: 99, color: '#26222e' },
  { id: 'coal', name: 'Coal', hp: 0.7, tier: 0, ore: true, drop: 'coal', n: 3 },
  { id: 'copper', name: 'Copper', hp: 0.9, tier: 0, ore: true, drop: 'copper', n: 3 },
  { id: 'iron', name: 'Iron', hp: 1.6, tier: 1, ore: true, drop: 'iron', n: 3 },
  { id: 'quartz', name: 'Quartz', hp: 2, tier: 1, ore: true, drop: 'quartz', n: 3 },
  { id: 'titanium', name: 'Titanium', hp: 3.4, tier: 2, ore: true, drop: 'titanium', n: 3 },
  { id: 'uranium', name: 'Uranium', hp: 6, tier: 3, ore: true, drop: 'uranium', n: 3 },
  { id: 'relic', name: 'Something odd', hp: 1.2, tier: 0, relic: true },
];
export const T = Object.fromEntries(TILES.map((t, i) => [t ? t.id : 'air', i]));

export const LEVEL_SPEED = [0, 1, 1.6, 2.4, 3.6, 5];

// needs: the research that unlocks it. found: the ore must have been dug by hand once.
export const MACHINES = {
  field: {
    name: 'Wheat field', blurb: 'Grows wheat. You know how this one works.',
    cost: { stone: 8 },
    recipes: [{ id: 'wheat', in: {}, out: { wheat: 2 }, time: 5 }],
  },
  smelter: {
    name: 'Smelter', blurb: 'Melts ore and coal into bars.',
    cost: { stone: 20, coal: 6 },
    recipes: [
      { id: 'copperBar', in: { copper: 2, coal: 1 }, out: { copperBar: 1 }, time: 3 },
      { id: 'ironBar', in: { iron: 2, coal: 1 }, out: { ironBar: 1 }, time: 4 },
      { id: 'steel', in: { ironBar: 2, coal: 2 }, out: { steel: 1 }, time: 6, needs: 'steelmaking' },
      { id: 'titaniumPlate', in: { titanium: 2, coal: 3 }, out: { titaniumPlate: 1 }, time: 8, needs: 'titaniumwork' },
    ],
  },
  lab: {
    name: 'Potting-shed lab', blurb: 'Takes things apart to learn how they work.',
    cost: { stone: 15, copperBar: 8 },
    recipes: [
      { id: 'soil', name: 'Study the soil', in: { wheat: 3, stone: 2 }, out: { rp: 1 }, time: 4 },
      { id: 'metal', name: 'Study metals', in: { copperBar: 1, ironBar: 1 }, out: { rp: 4 }, time: 5 },
      { id: 'electric', name: 'Study electricity', in: { circuit: 1, quartz: 1 }, out: { rp: 10 }, time: 7, needs: 'wiring' },
      { id: 'moon', name: 'Study moon gas', in: { helium: 3 }, out: { rp: 16 }, time: 7, seen: 'helium' },
      { id: 'mars', name: 'Study Mars rock', in: { cinnabar: 3 }, out: { rp: 22 }, time: 7, seen: 'cinnabar' },
      { id: 'outer', name: 'Study fire and ice', in: { brimstone: 2, ice: 2 }, out: { rp: 45 }, time: 8, seen: 'ice' },
      { id: 'android', name: 'Study android cores', in: { core: 3 }, out: { rp: 80 }, time: 8, seen: 'core' },
    ],
  },
  drill: {
    name: 'Drill rig', blurb: 'Digs one kind of ore for you, day and night. You must dig that ore by hand once first.',
    cost: { ironBar: 10, copperBar: 5 }, needs: 'drilling',
    recipes: [
      { id: 'stone', in: {}, out: { stone: 1 }, time: 1.5 },
      { id: 'coal', in: {}, out: { coal: 1 }, time: 1.5, seen: 'coal' },
      { id: 'copper', in: {}, out: { copper: 1 }, time: 2, seen: 'copper' },
      { id: 'iron', in: {}, out: { iron: 1 }, time: 2, seen: 'iron' },
      { id: 'quartz', in: {}, out: { quartz: 1 }, time: 3.5, seen: 'quartz' },
      { id: 'titanium', in: {}, out: { titanium: 1 }, time: 5, seen: 'titanium' },
      { id: 'uranium', in: {}, out: { uranium: 1 }, time: 8, seen: 'uranium' },
    ],
  },
  workshop: {
    name: 'Workshop', blurb: 'Builds small, clever parts.',
    cost: { ironBar: 12, copperBar: 12, quartz: 4 }, needs: 'wiring',
    recipes: [
      { id: 'circuit', in: { copperBar: 2, quartz: 1 }, out: { circuit: 1 }, time: 5 },
      { id: 'ionCell', in: { circuit: 1, helium: 3 }, out: { ionCell: 1 }, time: 7, needs: 'iondrive' },
      { id: 'processor', in: { circuit: 2, cinnabar: 2 }, out: { processor: 1 }, time: 9, needs: 'processors' },
      { id: 'heatTile', in: { titaniumPlate: 1, brimstone: 2 }, out: { heatTile: 1 }, time: 7, needs: 'heatshield' },
      { id: 'warpCoil', in: { processor: 2, ice: 4, uranium: 2 }, out: { warpCoil: 1 }, time: 14, needs: 'warp' },
    ],
  },
  still: {
    name: 'Fuel still', blurb: 'Turns wheat into something that burns very hot.',
    cost: { copperBar: 15, steel: 4 }, needs: 'distilling',
    recipes: [{ id: 'fuel', in: { wheat: 3, coal: 1 }, out: { fuel: 1 }, time: 4 }],
  },
};

export const RESEARCH = {
  drilling: { name: 'Drill rigs', cost: 12, req: [], text: 'Build rigs that dig ore while you do something else.' },
  winch: { name: 'Winch home', cost: 15, req: [], text: 'A rope back to the barn from anywhere underground.' },
  steelmaking: { name: 'Steelmaking', cost: 30, req: ['drilling'], text: 'Smelters can make steel. Steel makes better picks.' },
  wiring: { name: 'Wiring', cost: 45, req: ['drilling'], text: 'Build a workshop and make circuits.' },
  land1: { name: 'Clear the west field', cost: 40, req: ['drilling'], text: 'Room for 3 more machines.' },
  overtime1: { name: 'Better bearings', cost: 60, req: ['steelmaking'], text: 'Machines can be upgraded to level 3.' },
  distilling: { name: 'Distilling', cost: 60, req: ['steelmaking'], text: 'Build a still and turn wheat into rocket fuel.' },
  titaniumwork: { name: 'Titanium work', cost: 100, req: ['steelmaking'], text: 'Smelters can make titanium plate.' },
  rocketry: { name: 'Rocketry', cost: 200, req: ['wiring', 'distilling', 'titaniumwork'], text: 'Turn the old grain silo into a ship.' },
  outposts: { name: 'Outposts', cost: 220, req: ['rocketry'], text: 'Leave miners on other worlds that send materials home.' },
  bigair: { name: 'Deep lungs', cost: 260, req: ['rocketry'], text: 'Twice the air in your suit.' },
  iondrive: { name: 'Ion drive', cost: 320, req: ['rocketry'], text: 'Make ion cells and build a ship for the outer moons.' },
  processors: { name: 'Processors', cost: 320, req: ['rocketry'], text: 'Workshops can make processors from cinnabar.' },
  land2: { name: 'Clear the east field', cost: 350, req: ['outposts'], text: 'Room for 3 more machines.' },
  thermal: { name: 'Thermal suit', cost: 420, req: ['iondrive'], text: 'Fire and frost no longer drain your air.' },
  overtime2: { name: 'Perfect bearings', cost: 500, req: ['overtime1', 'processors'], text: 'Machines can be upgraded to level 5.' },
  heatshield: { name: 'Heat shield', cost: 600, req: ['iondrive'], text: 'Workshops can make heat tiles from brimstone.' },
  warp: { name: 'Warp theory', cost: 1400, req: ['heatshield', 'processors'], text: 'Make warp coils and build a ship that folds space.' },
  androidese: { name: 'Speak Android', cost: 1200, req: ['warp'], seen: 'core', text: 'Understand what androids are saying. Study their cores.' },
};

export const TOOLS = {
  pick: {
    name: 'Pick', levels: [
      { name: 'Garden hoe', power: 1 },
      { name: 'Copper pick', power: 1.9, cost: { copperBar: 10 }, text: 'Digs iron and quartz.' },
      { name: 'Steel pick', power: 3.4, cost: { steel: 8, ironBar: 6 }, text: 'Digs deep stone and titanium.' },
      { name: 'Titanium drill', power: 6, cost: { titaniumPlate: 10, circuit: 8 }, text: 'Digs basalt and uranium.' },
      { name: 'Ion cutter', power: 12, cost: { ionCell: 10, processor: 6 }, text: 'Goes through everything, on every world.' },
    ],
  },
  bag: {
    name: 'Bag', levels: [
      { name: 'Seed sack', cap: 30 },
      { name: 'Leather pack', cap: 60, cost: { copperBar: 6, wheat: 30 }, text: 'Carries 60.' },
      { name: 'Steel-frame pack', cap: 120, cost: { steel: 6, wheat: 60 }, text: 'Carries 120.' },
      { name: 'Titanium hopper', cap: 220, cost: { titaniumPlate: 8, circuit: 4 }, text: 'Carries 220.' },
      { name: 'Folding pocket', cap: 500, cost: { processor: 8, heatTile: 6 }, text: 'Carries 500. Best not to look inside.' },
    ],
  },
  lamp: {
    name: 'Lamp', levels: [
      { name: 'Candle lantern', range: 7 },
      { name: 'Coal lamp', range: 11, cost: { copperBar: 5, coal: 20 }, text: 'Lights up more of the dark.' },
      { name: 'Quartz headlamp', range: 17, cost: { quartz: 12, circuit: 4 }, text: 'Lights up most of the dark.' },
    ],
  },
  boots: {
    name: 'Boots', levels: [
      { name: 'Muddy boots', speed: 1 },
      { name: 'Hobnail boots', speed: 1.3, cost: { ironBar: 10 }, text: 'Walk and climb faster.' },
      { name: 'Spring boots', speed: 1.65, cost: { steel: 12, circuit: 6 }, text: 'Walk and climb much faster.' },
    ],
  },
};

export const SHIPS = [
  null,
  { name: 'The Silo', needs: 'rocketry', cost: { steel: 30, titaniumPlate: 12, circuit: 16, fuel: 20 }, text: 'A grain silo with fins. Reaches the Moon and Mars.', fuel: 5 },
  { name: 'Second Crop', needs: 'iondrive', cost: { titaniumPlate: 30, ionCell: 20, steel: 40 }, text: 'Ion rings. Reaches Io and Europa.', fuel: 8 },
  { name: 'The Long Furrow', needs: 'warp', cost: { titaniumPlate: 50, heatTile: 25, warpCoil: 6, processor: 12 }, text: 'Folds space. Reaches the Android Galaxy.', fuel: 12 },
];

export const OUTPOST_COST = { ironBar: 20, steel: 8, circuit: 6 };
export const OUTPOST_MAX = 3;
export const OUTPOST_TIME = 3.5; // seconds for one item from one outpost
export const AIR = 100;

// pos is where it sits in its galaxy; size is how big it looks from space.
export const PLANETS = {
  moon: {
    name: 'The Moon', galaxy: 'sol', ship: 1, pos: [260, 40, -420], size: 34, radius: 30, bumps: 1.6,
    ground: ['#8f939e', '#c9ccd4'], sky: ['#05060f', '#12162b'], fog: '#0b0e1c', sun: '#ffffff', ambient: 0.55,
    nodes: { helium: 5, titanium: 2, stone: 1 }, outpost: 'helium', props: 'craters',
    text: 'Grey, quiet, and full of helium-3.',
  },
  mars: {
    name: 'Mars', galaxy: 'sol', ship: 1, pos: [-620, -30, -760], size: 48, radius: 36, bumps: 3,
    ground: ['#a8452c', '#e08a55'], sky: ['#c97f5a', '#f0c39a'], fog: '#d9966c', sun: '#ffe2c0', ambient: 0.9,
    nodes: { cinnabar: 5, iron: 3 }, outpost: 'cinnabar', props: 'mesas',
    text: 'Red dust and redder cinnabar.',
  },
  io: {
    name: 'Io', galaxy: 'sol', ship: 2, pos: [980, 120, -1500], size: 44, radius: 32, bumps: 2.6,
    ground: ['#5a3a1c', '#e8c23a'], sky: ['#2a0f1c', '#b84a1e'], fog: '#6b2a1c', sun: '#ffc890', ambient: 0.7,
    nodes: { brimstone: 5, uranium: 2 }, outpost: 'brimstone', props: 'vents', hazard: 'heat', vents: true,
    text: 'The ground is on fire. Keep off the vents.',
  },
  europa: {
    name: 'Europa', galaxy: 'sol', ship: 2, pos: [-1150, 220, -1750], size: 42, radius: 34, bumps: 1.8,
    ground: ['#5f9fc4', '#eefaff'], sky: ['#0a1c3a', '#5fa9cf'], fog: '#4c8fb5', sun: '#e6f6ff', ambient: 0.8,
    nodes: { ice: 5, quartz: 3 }, outpost: 'ice', props: 'spires', hazard: 'cold',
    text: 'An ocean under ice. Bring a warm suit.',
  },
  rustwold: {
    name: 'Rustwold', galaxy: 'android', ship: 3, pos: [380, 20, -640], size: 60, radius: 36, bumps: 1.4,
    ground: ['#6b4a3f', '#c98a5a'], sky: ['#1b2f3a', '#e0a070'], fog: '#8f7a68', sun: '#ffd9a8', ambient: 0.8,
    nodes: { core: 6, titanium: 2 }, outpost: 'core', props: 'gears', drones: 4,
    npc: 'tiller', text: 'Fields of broken machines, and one still ploughing.',
  },
  chorus: {
    name: 'Chorus', galaxy: 'android', ship: 3, pos: [-560, 160, -980], size: 56, radius: 34, bumps: 1,
    ground: ['#2b2a66', '#6a5bd0'], sky: ['#150a3a', '#ff7fc4'], fog: '#5a3a9a', sun: '#ffd0f0', ambient: 0.9,
    nodes: { signal: 6, quartz: 1 }, outpost: 'signal', props: 'towers', drones: 2,
    npc: 'cantor', text: 'A city of androids that never stops singing.',
  },
  fallow: {
    name: 'Fallow', galaxy: 'android', ship: 3, pos: [80, -120, -1900], size: 50, radius: 26, bumps: 1.2,
    ground: ['#6d6a72', '#a19da6'], sky: ['#23232f', '#8b8a9c'], fog: '#5d5c6b', sun: '#e8e8ff', ambient: 0.7,
    nodes: {}, props: 'dead', npc: 'oolu', hidden: true,
    text: 'Nothing has ever grown here.',
  },
};

export const NPC = {
  tiller: {
    name: 'Tiller-9', wants: { core: 40, steel: 20 },
    unknown: ['Bzzt. Krrr-tok. Tik tik tik?', 'You cannot understand a word. Study scrap cores in your lab to learn how androids speak.'],
    ask: ['You speak! Badly, but you speak.', 'You want the leaf-headed one. Everyone here knows Oolu. Nobody visits.', 'My star chart is torn in two. I have half. Mend my plough and it is yours: 40 scrap cores, 20 steel.'],
    done: ['The plough turns! Three hundred years, and it turns.', 'Here is my half of the chart. Cantor on Chorus has the other. Bring a snack.'],
    after: ['Straight furrows, farmer.'],
  },
  cantor: {
    name: 'Cantor', wants: { signal: 40, wheat: 100 },
    unknown: ['Laaa. La-la. Laaaaaa?', 'It is singing at you. Study scrap cores in your lab to learn how androids speak.'],
    ask: ['A new voice! Flat, but new.', 'Our song has a gap in it where forty crystals should be. And we have read about bread.', 'Bring 40 signal crystals and 100 wheat, and I will sing you my half of the chart.'],
    done: ['So that is bread. We will write nine symphonies about it.', 'Listen closely. This is the way to Oolu.'],
    after: ['We are on the fourth symphony. It is mostly about crust.'],
  },
};

export const RELICS = [
  'A green pebble that hums when you hold it.',
  'A spoon, but for someone with six fingers.',
  'A leaf pressed in glass. The leaf is still growing.',
  'A tiny saucer hubcap. So Oolu has been here before.',
  'A note: "Soil excellent. Farmer stubborn. Promising."',
  'A note: "Mine will not grow. Theirs will not stop. Why?"',
  'A star map with one planet scribbled out, hard, many times.',
];

export const INTRO = [
  ['', 'It has been a long, dry summer.'],
  ['Oolu', 'Farmer. Do not be alarmed. Or be alarmed quickly, I am double parked.'],
  ['You', '...'],
  ['Oolu', 'I am Oolu. I have a reward for you. It is the best thing I own.'],
  ['Oolu', 'But I cannot simply hand it over. You must come and find me.'],
  ['You', 'Find you where?'],
  ['Oolu', 'The Android Galaxy. Go up, and keep going.'],
  ['You', 'I have a hoe.'],
  ['Oolu', 'Then start by digging.'],
];

export const ENDING = [
  ['Oolu', 'You came. With the hat and everything.'],
  ['You', 'You said there was a reward.'],
  ['Oolu', 'I am a farmer too. This is my land. Nothing has ever grown on it.'],
  ['Oolu', 'I watched ten thousand worlds. On yours, somebody grew wheat in a drought, out of pure spite.'],
  ['Oolu', 'So here it is. A world seed. The last one. I never knew how to plant it.'],
  ['You', 'You dig a hole.'],
];
export const ENDING2 = [
  ['Oolu', 'Oh.'],
  ['Oolu', 'Oh, look at it.'],
  ['You', 'It will want watering.'],
  ['Oolu', 'Half of it is yours. That was always the reward. Stay for the harvest?'],
];

const has = (s, k, n = 1) => (s.total[k] || 0) >= n;
const machine = (s, t) => s.machines.some((m) => m.type === t);
const done = (s, r) => !!s.research[r];
export const GOALS = [
  { text: 'Dig up 20 stone and 6 coal. Drag left thumb down to dig.', ok: (s) => (has(s, 'stone', 20) && has(s, 'coal', 6)) || machine(s, 'smelter') },
  { text: 'Walk to the red barn to empty your bag, then build a smelter under Farm.', ok: (s) => machine(s, 'smelter') },
  { text: 'Dig copper ore and bring it home. The smelter makes copper bars.', ok: (s) => has(s, 'copperBar', 8) },
  { text: 'Build a lab. It turns wheat and stone into research.', ok: (s) => machine(s, 'lab') },
  { text: 'Make a copper pick under Tools, so you can dig iron.', ok: (s) => s.tools.pick >= 1 },
  { text: 'Research drill rigs.', ok: (s) => done(s, 'drilling') },
  { text: 'Find iron about 10 m down. Set a smelter to iron bars.', ok: (s) => has(s, 'ironBar', 10) },
  { text: 'Build a drill rig and let it dig for you.', ok: (s) => machine(s, 'drill') },
  { text: 'Research steelmaking, then make a steel pick.', ok: (s) => s.tools.pick >= 2 },
  { text: 'Research wiring and build a workshop. Quartz is about 20 m down.', ok: (s) => has(s, 'circuit', 1) },
  { text: 'Dig titanium, about 40 m down.', ok: (s) => has(s, 'titanium', 1) },
  { text: 'Research distilling and titanium work, then make fuel and titanium plate.', ok: (s) => has(s, 'fuel', 1) && has(s, 'titaniumPlate', 1) },
  { text: 'Research rocketry.', ok: (s) => done(s, 'rocketry') },
  { text: 'Turn the grain silo into a ship, under Ship.', ok: (s) => s.ship >= 1 },
  { text: 'Walk to the silo, east of the farm, and leave Earth.', ok: (s) => s.leftEarth },
  { text: 'Land on the Moon and mine helium-3.', ok: (s) => has(s, 'helium', 1) },
  { text: 'Fly to Mars and mine cinnabar.', ok: (s) => has(s, 'cinnabar', 1) },
  { text: 'Research the ion drive and build Second Crop.', ok: (s) => s.ship >= 2 },
  { text: 'Mine brimstone on Io and deep ice on Europa.', ok: (s) => has(s, 'brimstone', 1) && has(s, 'ice', 1) },
  { text: 'Dig uranium, about 65 m under your farm. You need the titanium drill.', ok: (s) => has(s, 'uranium', 1) },
  { text: 'Research warp theory and build The Long Furrow.', ok: (s) => s.ship >= 3 },
  { text: 'Fly into the Fold and cross to the Android Galaxy.', ok: (s) => s.visitedAndroid },
  { text: 'Mine scrap cores on Rustwold. Study them to learn to speak Android.', ok: (s) => done(s, 'androidese') },
  { text: 'Help Tiller-9 on Rustwold and Cantor on Chorus for the star chart.', ok: (s) => s.npc.tiller === 2 && s.npc.cantor === 2 },
  { text: 'The chart is whole. Fly to Fallow and find Oolu.', ok: (s) => s.finished },
  { text: 'You found Oolu. The galaxy is yours to farm.', ok: () => false },
];
