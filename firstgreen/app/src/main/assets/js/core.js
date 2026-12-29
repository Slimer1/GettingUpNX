/* Firstgreen: the rules of the game. No drawing and no DOM in here, so the tests can play it. */
(function (root) {
  'use strict';

  var SAVE_VERSION = 2;
  var COST_GROWTH = 1.15;
  var MILESTONE = 25;            // every 25 of a thing doubles that thing
  var CURVE = 0.4;               // how raw heat/oxygen turns into gauge progress (early taps show)
  var CREEP = 1.25;              // endless worlds get harder faster and faster, so starseeds keep mattering
  var LIFE_RATE = 1 / 90;        // share of the globe life can claim each second
  var DECAY_RATE = 1 / 240;

  var HEAT = [
    { id: 'soot',   name: 'Soot scatter',  note: 'Dark dust on ice drinks sunlight', cost: 12,    rate: 1 },
    { id: 'vent',   name: 'Thermal vent',  note: 'Lets the core breathe out',        cost: 160,   rate: 7 },
    { id: 'glass',  name: 'Glasshouse',    note: 'Traps the day for the night',      cost: 2200,  rate: 48 },
    { id: 'mirror', name: 'Orbital mirror', note: 'A second, smaller sunrise',       cost: 3.2e4, rate: 340 },
    { id: 'drill',  name: 'Mantle drill',  note: 'Brings the deep heat up',          cost: 5e5,   rate: 2500 },
    { id: 'sun',    name: 'Pocket sun',    note: 'Handle with long tongs',           cost: 9e6,   rate: 2e4 }
  ];
  var OXY = [
    { id: 'ice',    name: 'Ice splitter',  note: 'Cracks water into breath',         cost: 12,    rate: 1 },
    { id: 'algae',  name: 'Algae vat',     note: 'Green soup, fresh air',            cost: 160,   rate: 7 },
    { id: 'kiln',   name: 'Rock kiln',     note: 'Bakes oxygen out of stone',        cost: 2200,  rate: 48 },
    { id: 'forge',  name: 'Air forge',     note: 'Weather, by the tonne',            cost: 3.2e4, rate: 340 },
    { id: 'comet',  name: 'Comet tug',     note: 'Tows ice in from the dark',        cost: 5e5,   rate: 2500 },
    { id: 'sky',    name: 'Sky engine',    note: 'Hums. Makes sky.',                 cost: 9e6,   rate: 2e4 }
  ];
  // need: how far BOTH gauges must be before this will grow
  var PLANTS = [
    { id: 'lichen', name: 'Lichen',        note: 'Asks for almost nothing',          cost: 10,    rate: 0.6,  need: 0 },
    { id: 'moss',   name: 'Moss',          note: 'Holds the first water',            cost: 130,   rate: 5,    need: 0.12 },
    { id: 'grass',  name: 'Meadow grass',  note: 'Stitches the soil together',       cost: 1900,  rate: 38,   need: 0.24 },
    { id: 'fern',   name: 'Fern',          note: 'Unrolls in the shade',             cost: 2.9e4, rate: 290,  need: 0.34 },
    { id: 'flower', name: 'Wildflowers',   note: 'Something hums back',              cost: 4.6e5, rate: 2300, need: 0.42 },
    { id: 'pine',   name: 'Pine',          note: 'Makes its own weather',            cost: 8e6,   rate: 1.9e4, need: 0.48 },
    { id: 'oak',    name: 'Skyroot',       note: 'Tall enough to see space',         cost: 1.5e8, rate: 1.6e5, need: 0.54 }
  ];
  // The grander things. Each costs 8 times the one before and does a bit over 4 times as much.
  function grander(list, up, more) {
    more.forEach(function (m) {
      var l = list[list.length - 1], n = { id: m[0], name: m[1], note: m[2], cost: +(l.cost * 8).toPrecision(2), rate: +(l.rate * up).toPrecision(2) };
      if (m[3]) n.need = m[3];
      list.push(n);
    });
  }
  grander(HEAT, 4.3, [
    ['magma',   'Magma pump',      'Lava on tap'],
    ['ash',     'Ash blanket',     'Tucks the whole world in'],
    ['lens',    'Sky lens',        'Focuses noon until it lasts all day'],
    ['bolt',    'Lightning farm',  'Harvest before standing under it'],
    ['hearth',  'Fusion hearth',   'Cosy, for several million degrees'],
    ['tide',    'Tide engine',     'Squeezes the planet until it glows'],
    ['furnace', 'Moon furnace',    'The moon was not using it'],
    ['river',   'Plasma river',    'Do not paddle'],
    ['siphon',  'Star siphon',     'Borrows a little from a neighbour'],
    ['loom',    'Solar loom',      'Weaves loose sunlight into weather'],
    ['dwarf',   'White dwarf',     'A whole star, folded small'],
    ['dawn',    'Dawn machine',    'It is always almost morning']
  ]);
  grander(OXY, 4.3, [
    ['kelp',    'Kelp forest',     'Sways, and breathes out'],
    ['seeder',  'Cloud seeder',    'Every shower leaves the air fresher'],
    ['plankton', 'Plankton bloom', 'Trillions of tiny helpers'],
    ['breaker', 'Rust breaker',    'Takes back what the iron stole'],
    ['tower',   'Wind tower',      'Stirs the sky to the very top'],
    ['ozone',   'Ozone weaver',    'Knits a roof out of air'],
    ['tap',     'Ice moon tap',    'One moon holds a lot of breath'],
    ['splitter', 'Ocean splitter', 'Plenty of sea to spare'],
    ['hall',    'Breath hall',     'Inhales rock, exhales spring'],
    ['storm',   'Storm engine',    'Bad weather, good air'],
    ['straw',   'Giant straw',     'Sips from the nearest gas giant'],
    ['second',  'Second sky',      'In case the first one wears out']
  ]);
  grander(PLANTS, 4.5, [
    ['bamboo',  'Bamboo',          'You can hear it growing', .57],
    ['toad',    'Toadstools',      'Always in a ring, never explained', .60],
    ['sunf',    'Sunflowers',      'They turn to watch you work', .63],
    ['willow',  'Willow',          'Combs the wind', .66],
    ['baobab',  'Baobab',          'Keeps a lake in its trunk', .69],
    ['cherry',  'Cherry blossom',  'Snow, but pink and warm', .71],
    ['lily',    'Giant lily',      'Big enough to nap on', .73],
    ['redwood', 'Redwood',         'Older than your save file', .75],
    ['glow',    'Glowcap',         'Night is no longer dark', .77],
    ['lantern', 'Lantern tree',    'Fruit that lights the way home', .79],
    ['palm',    'Cloud palm',      'Waters itself', .81],
    ['crystal', 'Crystal bloom',   'Rings when it rains', .83],
    ['orchid',  'Star orchid',     'Pollinated by moonlight', .85],
    ['world',   'World tree',      'Its roots meet on the far side', .87]
  ]);
  var SHOPS = { heat: HEAT, oxy: OXY, plant: PLANTS };

  // Mods multiply the matching number. leakH / leakO: share of the raw gauge lost each second.
  var PLANETS = [
    { name: 'Pell',       trait: 'Quiet rock',   about: 'Small, frozen and patient. A good place to learn.', cold: -58,  target: 2.5e4, blooms: 3, mods: {}, look: { rockA: [.42,.45,.52], rockB: [.70,.72,.76], sea: [.07,.27,.40], leaf: [.24,.50,.20], seed: 11 } },
    { name: 'Ochre',      trait: 'Rust drinks air', about: 'Iron dust soaks up oxygen. Oxygen machines run 40% slower.', cold: -71, target: 6e5, blooms: 5, mods: { oxy: .6 }, look: { rockA: [.50,.22,.12], rockB: [.80,.47,.27], sea: [.06,.33,.38], leaf: [.40,.52,.16], seed: 23, moons: 2 } },
    { name: 'Hollow',     trait: 'Far from the sun', about: 'It never stops cooling. Keep heat machines ahead of the loss.', cold: -142, target: 8.5e6, blooms: 8, mods: { leakH: .004 }, look: { rockA: [.20,.21,.32], rockB: [.47,.45,.60], sea: [.10,.18,.42], leaf: [.16,.50,.40], seed: 37 } },
    { name: 'Brine',      trait: 'Deep water',   about: 'Oceans swallow heat, so warming is half as fast. Plants earn double.', cold: -34, target: 2e8, blooms: 12, mods: { heat: .5, plant: 2 }, look: { rockA: [.30,.40,.38], rockB: [.72,.74,.60], sea: [.03,.36,.46], leaf: [.12,.52,.30], seed: 41, wet: .17, moons: 1 } },
    { name: 'Vesper',     trait: 'Thin grip',    about: 'Low gravity lets oxygen drift away. Keep making more.', cold: -88, target: 1.4e9, blooms: 18, mods: { leakO: .004 }, look: { rockA: [.44,.26,.36], rockB: [.86,.62,.58], sea: [.18,.24,.46], leaf: [.48,.44,.18], seed: 59, ring: [.92,.72,.62] } },
    { name: 'Cairn',      trait: 'Heavy world',  about: 'Everything costs twice as much to land. Your taps hit five times harder.', cold: -49, target: 2.2e10, blooms: 26, mods: { cost: 2, tap: 5 }, look: { rockA: [.23,.22,.20], rockB: [.55,.50,.42], sea: [.05,.25,.30], leaf: [.30,.44,.12], seed: 67, moons: 1 } },
    { name: 'Glasswing',  trait: 'Crystal choir', about: 'Balance rings through the crystal: the balance bonus is ×3 here.', cold: -103, target: 1.8e11, blooms: 38, mods: { harmony: 3, all: .7 }, look: { rockA: [.30,.46,.52], rockB: [.80,.88,.86], sea: [.10,.36,.52], leaf: [.18,.56,.42], seed: 73, ring: [.72,.90,.94] } },
    { name: 'Last Light', trait: 'Dying star',   about: 'Heat and oxygen both slip away. Everything you have learned.', cold: -196, target: 8e11, blooms: 55, mods: { leakH: .003, leakO: .003 }, look: { rockA: [.16,.13,.18], rockB: [.46,.32,.34], sea: [.09,.14,.32], leaf: [.46,.52,.24], seed: 89 } }
  ];

  var PERKS = [
    { id: 'hands',   name: 'Warm hands',    note: 'Taps are twice as strong',              cost: 2,  grow: 2,   max: 12 },
    { id: 'kilns',   name: 'Deep kilns',    note: 'Heat machines work 50% harder',         cost: 3,  grow: 1.7, max: 20 },
    { id: 'lungs',   name: 'Full lungs',    note: 'Oxygen machines work 50% harder',       cost: 3,  grow: 1.7, max: 20 },
    { id: 'old',     name: 'Old seed',      note: 'Plants earn 50% more',                  cost: 3,  grow: 1.7, max: 20 },
    { id: 'roots',   name: 'Quick roots',   note: 'Life spreads 40% faster',               cost: 2,  grow: 2,   max: 6 },
    { id: 'packet',  name: 'Seed packet',   note: 'Land on new worlds with more seeds',    cost: 2,  grow: 2,   max: 8 },
    { id: 'pitch',   name: 'Fine balance',  note: 'Balance is 3 points easier to hold',    cost: 4,  grow: 2,   max: 4 },
    { id: 'sleep',   name: 'Long sleep',    note: 'Worlds keep growing 4 hours longer while you are away', cost: 3, grow: 1.6, max: 5 },
    { id: 'keeper',  name: 'Groundskeeper', note: 'Buys things for you. Pick which ones in the shop', cost: 10, grow: 1, max: 1 }
  ];

  var StarTree = root.StarTree || require('./skills.js');
  var SKILLS = StarTree.build(SHOPS), SKILL = {};
  SKILLS.forEach(function (k) { SKILL[k.id] = k; });
  var REBIRTH_AT = 3;     // worlds to finish before beginning again is worth anything

  var STAGES = [
    [0, 'Barren'], [.02, 'First specks'], [.12, 'Taking hold'], [.3, 'Greening'],
    [.55, 'Lush'], [.8, 'Teeming'], [1, 'Thriving']
  ];

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Past the eight named worlds, the same index always charts the same world.
  function uncharted(i) {
    var r = rng(i * 7919 + 5), n = i - PLANETS.length;
    var A = ['Ash', 'Bel', 'Cor', 'Dun', 'El', 'Fen', 'Gal', 'Hal', 'Ir', 'Kes', 'Lor', 'Mar', 'Nim', 'Or', 'Quill', 'Sor', 'Tam', 'Um', 'Wren', 'Yar'];
    var B = ['a', 'ache', 'und', 'eth', 'ow', 'is', 'ora', 'umber', 'ick', 'en', 'ola', 'ist'];
    var kinds = [
      { trait: 'Rust drinks air', about: 'Oxygen machines run 40% slower.', mods: { oxy: .6 } },
      { trait: 'Far from the sun', about: 'It never stops cooling.', mods: { leakH: .003 } },
      { trait: 'Deep water', about: 'Warming is half as fast, but plants earn double.', mods: { heat: .5, plant: 2 } },
      { trait: 'Thin grip', about: 'Oxygen drifts away into space.', mods: { leakO: .003 } },
      { trait: 'Heavy world', about: 'Everything costs double. Taps hit five times harder.', mods: { cost: 2, tap: 5 } },
      { trait: 'Crystal choir', about: 'The balance bonus is ×3 here.', mods: { harmony: 3, all: .7 } }
    ];
    var k = kinds[Math.floor(r() * kinds.length)];
    function c(lo, hi) { return [lo + r() * (hi - lo), lo + r() * (hi - lo), lo + r() * (hi - lo)]; }
    var a = c(.15, .48);
    return {
      name: A[Math.floor(r() * A.length)] + B[Math.floor(r() * B.length)],
      trait: k.trait, about: k.about, mods: k.mods, cold: -Math.round(40 + r() * 170),
      target: 1.1e13 * Math.pow(3.8, n) * Math.pow(CREEP, n * n), blooms: Math.round(75 * Math.pow(1.35, n)),
      look: { rockA: a, rockB: a.map(function (v) { return Math.min(.9, v + .3); }), sea: [.04 + r() * .14, .18 + r() * .2, .34 + r() * .16], leaf: [.12 + r() * .36, .42 + r() * .14, .14 + r() * .26], seed: 100 + i * 13, ring: i % 3 === 1 ? [.6 + r() * .35, .6 + r() * .3, .6 + r() * .35] : null, moons: i % 3 === 1 ? 0 : i % 3 }
    };
  }
  function planetAt(i) { return PLANETS[i] || uncharted(i); }

  function zeros(n) { var a = []; while (n--) a.push(0); return a; }

  function newGame(now) {
    return {
      v: SAVE_VERSION, planet: 0, seeds: 0, heat: 0, oxy: 0, life: 0, done: false,
      own: { heat: zeros(HEAT.length), oxy: zeros(OXY.length), plant: zeros(PLANTS.length) },
      blooms: 0, perks: {}, stars: 0, starsEver: 0, runs: 0, skills: {}, tool: 'heat', keeper: false,
      skip: { heat: zeros(HEAT.length), oxy: zeros(OXY.length), plant: zeros(PLANTS.length) },   // 1: the groundskeeper leaves it alone
      stats: { taps: 0, seeds: 0, comets: 0, time: 0 }, worldTime: 0, times: [],
      last: now || 0
    };
  }

  function perk(s, id) { return s.perks[id] || 0; }
  function skill(s, id) { return s.skills[id] ? 1 : 0; }
  // Everything the star tree gives, added up once. Buying makes a new skills object, so this can be remembered.
  var known = new WeakMap(), LEAST = { everyHeat: 25, everyOxy: 25, everyPlant: 25 }, MOST = { startHeat: 0, startOxy: 0, world: 1.6, keeper: 0 };
  var SUM = { sleep: 0, window: 0, pack: 0, deep: 0, runs: 0, worlds: 0, broadHeat: 0, broadOxy: 0, broadPlant: 0 };
  var TIMES = { heat: 1, oxy: 1, plant: 1, all: 1, tap: 1, life: 1, blooms: 1, stars: 1, bal: 1, comet: 1, cometRate: 1, cheapHeat: 1, cheapOxy: 1, cheapPlant: 1, keepHeat: 1, keepOxy: 1, need: 1 };
  function gifts(s) {
    var g = known.get(s.skills); if (g) return g;
    g = Object.assign({ one: {} }, LEAST, MOST, SUM, TIMES);
    Object.keys(s.skills).forEach(function (id) {
      var fx = SKILL[id].fx;
      Object.keys(fx).forEach(function (k) {
        if (k === 'one') g.one[fx.one] = 4;
        else if (k in LEAST) g[k] = Math.min(g[k], fx[k]);
        else if (k in MOST) g[k] = Math.max(g[k], fx[k]);
        else if (k in SUM) g[k] += fx[k];
        else if (k in TIMES) g[k] *= fx[k];
        else throw new Error('Unknown effect ' + k);
      });
    });
    known.set(s.skills, g); return g;
  }
  var CAP = { heat: 'Heat', oxy: 'Oxy', plant: 'Plant' };
  function mod(s, id) { var m = planetAt(s.planet).mods[id]; return m === undefined ? 1 : m; }
  function gauge(raw, target) { return raw <= 0 ? 0 : raw >= target ? 1 : Math.pow(raw / target, CURVE); }
  function heatPct(s) { return gauge(s.heat, planetAt(s.planet).target); }
  function oxyPct(s) { return gauge(s.oxy, planetAt(s.planet).target); }
  function habitable(s) { return Math.min(heatPct(s), oxyPct(s)); }
  function balanceWindow(s) { return .1 + .03 * perk(s, 'pitch') + gifts(s).window; }
  function balanced(s) {
    var h = heatPct(s), o = oxyPct(s);
    return h > .02 && o > .02 && Math.abs(h - o) <= balanceWindow(s);
  }
  function balanceBonus(s) { return balanced(s) ? (planetAt(s.planet).mods.harmony || 1.5) * gifts(s).bal : 1; }
  // Every world left thriving helps the next one along.
  function worldBonus(s) { return Math.pow(gifts(s).world, s.planet); }
  function starBonus(s) { var g = gifts(s); return g.all * (1 + g.deep * Math.min(200, s.starsEver)) * (1 + g.runs * Math.min(50, s.runs)) * (1 + g.worlds * s.planet); }

  function milestoneAt(s, kind) { return gifts(s)['every' + CAP[kind]]; }
  function milestones(n, every) { return Math.pow(2, Math.floor(n / (every || MILESTONE))); }
  function sum(s, kind) {
    var list = SHOPS[kind], own = s.own[kind], every = milestoneAt(s, kind), one = gifts(s).one;
    var t = 0;
    for (var i = 0; i < list.length; i++) if (own[i]) t += list[i].rate * own[i] * milestones(own[i], every) * (one[list[i].id] || 1);
    return t;
  }
  function kindMult(s, kind) {
    var p = kind === 'heat' ? 'kilns' : kind === 'oxy' ? 'lungs' : 'old';
    var g = gifts(s), kinds = 0, broad = g['broad' + CAP[kind]];
    if (broad) s.own[kind].forEach(function (n) { if (n) kinds++; });
    return g[kind] * (1 + broad * kinds) * starBonus(s) * worldBonus(s) * balanceBonus(s) * mod(s, 'all') * mod(s, kind) * Math.pow(1.5, perk(s, p));
  }
  function rates(s) {
    return {
      heat: sum(s, 'heat') * kindMult(s, 'heat'),
      oxy: sum(s, 'oxy') * kindMult(s, 'oxy'),
      seeds: sum(s, 'plant') * kindMult(s, 'plant') * (1 + 3 * s.life)
    };
  }
  function leak(s, kind) {
    var p = planetAt(s.planet), l = kind === 'heat' ? p.mods.leakH : p.mods.leakO;
    return s.done ? 0 : (l || 0) * s[kind] * gifts(s)['keep' + CAP[kind]];
  }

  function tapPower(s) {
    var r = rates(s), base = Math.pow(2, perk(s, 'hands')) * mod(s, 'tap') * gifts(s).tap;
    if (s.tool === 'plant') return { gas: 0, seeds: base * (3 * worldBonus(s) + .05 * r.seeds) };
    return {
      gas: base * (3 * worldBonus(s) + .04 * r[s.tool]),
      seeds: base * (worldBonus(s) + .02 * r.seeds)
    };
  }

  function earn(s, n) { s.seeds += n; s.stats.seeds += n; }
  function add(s, kind, n) { s[kind] = Math.min(planetAt(s.planet).target, Math.max(0, s[kind] + n)); }

  function tap(s) {
    var p = tapPower(s);
    if (s.done) { p.gas = 0; }
    if (p.gas) add(s, s.tool, p.gas);
    earn(s, p.seeds);
    s.stats.taps++;
    return p;
  }

  function unitCost(s, kind, i, owned) { return SHOPS[kind][i].cost * mod(s, 'cost') * gifts(s)['cheap' + CAP[kind]] * Math.pow(COST_GROWTH, owned); }
  function cost(s, kind, i, n) {
    return Math.ceil(unitCost(s, kind, i, s.own[kind][i]) * (Math.pow(COST_GROWTH, n) - 1) / (COST_GROWTH - 1));
  }
  function maxBuy(s, kind, i) {
    var first = unitCost(s, kind, i, s.own[kind][i]);
    var n = Math.floor(Math.log(s.seeds * (COST_GROWTH - 1) / first + 1) / Math.log(COST_GROWTH) + 1e-9);
    n = Math.max(0, n);
    while (n > 0 && cost(s, kind, i, n) > s.seeds) n--;
    return n;
  }
  function needOf(s, i) { return PLANTS[i].need * gifts(s).need; }
  function unlocked(s, kind, i) {
    if (kind === 'plant') return s.own.plant[i] > 0 || habitable(s) >= needOf(s, i);
    return true;          // machines only ever need the seeds
  }
  function buy(s, kind, i, n) {
    if (n < 1 || !unlocked(s, kind, i)) return false;
    var c = cost(s, kind, i, n);
    if (c > s.seeds) return false;
    s.seeds -= c;
    s.own[kind][i] += n;
    return true;
  }

  // Seeds needed per unit of extra output: lower is a better buy. Used by the groundskeeper and the bot.
  // With `picked`, only things the player left to the groundskeeper count.
  function bestBuy(s, picked) {
    var h = heatPct(s), o = oxyPct(s), r = rates(s), best = null;
    function consider(kind) {
      var every = milestoneAt(s, kind), one = gifts(s).one;
      for (var i = 0; i < SHOPS[kind].length; i++) {
        if (!unlocked(s, kind, i) || (picked && s.skip[kind][i])) continue;
        var own = s.own[kind][i], c = cost(s, kind, i, 1);
        if (kind !== 'plant' && i && c > Math.max(s.seeds, r.seeds * 60)) continue;     // out of reach for now
        var gain = SHOPS[kind][i].rate * ((own + 1) * milestones(own + 1, every) - own * milestones(own, every)) * (one[SHOPS[kind][i].id] || 1);
        var v = c / gain;
        if (!best || v < best.v) best = { kind: kind, i: i, cost: c, v: v };
      }
    }
    consider('plant');
    // Plants pay for everything, so machines are bought when they are cheap next to income.
    var lag = h >= 1 && o >= 1 ? null : h >= 1 ? 'oxy' : o >= 1 ? 'heat' : h <= o ? 'heat' : 'oxy';
    if (lag) {
      var plant = best; best = null; consider(lag);
      // The gauge that lags comes first, but if nothing for it is picked the other one still gets built.
      if (!best && picked && (lag === 'heat' ? o : h) < 1) consider(lag === 'heat' ? 'oxy' : 'heat');
      if (plant && !(best && (best.cost < plant.cost * .8 || best.cost < r.seeds * 12))) best = plant;
    }
    return best;
  }

  function step(s, dt) {
    var r = rates(s);
    if (!s.done) {      // a thriving world holds its own air and warmth
      add(s, 'heat', (r.heat - leak(s, 'heat')) * dt);
      add(s, 'oxy', (r.oxy - leak(s, 'oxy')) * dt);
    }
    earn(s, r.seeds * dt);
    var cap = habitable(s), any = s.own.plant.some(function (n) { return n > 0; });
    if (!any) cap = Math.min(cap, .03);
    if (!s.done) {
      if (s.life < cap) s.life = Math.min(cap, s.life + LIFE_RATE * Math.pow(1.4, perk(s, 'roots')) * gifts(s).life * dt);
      else if (s.life > cap) s.life = Math.max(cap, s.life - DECAY_RATE * dt);
      if (s.life >= .9995) { var t = planetAt(s.planet).target; s.life = 1; s.heat = s.oxy = t; s.done = true; s.times.push(Math.round(s.worldTime)); }
      else s.worldTime += dt;
    }
    s.stats.time += dt;
  }

  function tick(s, dt) {
    while (dt > 0) { var d = Math.min(dt, .5); step(s, d); dt -= d; }
    if (s.keeper && perk(s, 'keeper')) {
      for (var k = 0; k < 5; k++) { var b = bestBuy(s, true); if (!b || b.cost > s.seeds || !buy(s, b.kind, b.i, 1)) break; }
    }
  }

  function offlineCap(s) { return (4 + 4 * perk(s, 'sleep') + gifts(s).sleep) * 3600; }
  function offline(s, now) {
    var gone = Math.max(0, (now - s.last) / 1000);
    s.last = now;
    if (!(gone >= 60)) { if (gone > 0) tick(s, gone); return null; }
    var secs = Math.min(gone, offlineCap(s)), before = { seeds: s.seeds, life: s.life, done: s.done };
    var steps = Math.min(4000, Math.ceil(secs)), d = secs / steps, keep = s.stats.time;
    for (var i = 0; i < steps; i++) {
      step(s, d);
      if (s.keeper && perk(s, 'keeper')) { var b = bestBuy(s, true); if (b) buy(s, b.kind, b.i, 1); }
    }
    s.stats.time = keep;
    return { secs: secs, gone: gone, seeds: s.seeds - before.seeds, life: s.life - before.life, finished: s.done && !before.done };
  }

  function comet(s) {
    var r = rates(s), kind = heatPct(s) <= oxyPct(s) ? 'heat' : 'oxy', t = planetAt(s.planet).target;
    var seeds = Math.max(25 * worldBonus(s), r.seeds * 45);
    var gas = s.done ? 0 : Math.min(t * .05, Math.max(60 * worldBonus(s), r[kind] * 45));
    seeds *= gifts(s).comet; gas *= gifts(s).comet;
    earn(s, seeds); add(s, kind, gas); s.stats.comets++;
    return { seeds: seeds, gas: gas, kind: kind };
  }

  function perkCost(s, id) {
    var p = PERKS.find(function (x) { return x.id === id; });
    return Math.ceil(p.cost * Math.pow(p.grow, perk(s, id)));
  }
  function buyPerk(s, id) {
    var p = PERKS.find(function (x) { return x.id === id; });
    if (!p || perk(s, id) >= p.max || perkCost(s, id) > s.blooms) return false;
    s.blooms -= perkCost(s, id);
    s.perks[id] = perk(s, id) + 1;
    if (id === 'keeper') s.keeper = true;
    return true;
  }

  function startSeeds(s) { var l = perk(s, 'packet') + gifts(s).pack; return l ? Math.round(40 * Math.pow(5, l)) : 0; }
  // Blooms are paid here, on leaving, so a finished world always waits for the player.
  function travel(s) {
    if (!s.done) return false;
    s.blooms += bloomsFor(s);
    s.planet++;
    land(s);
    return true;
  }
  function bloomsFor(s) { return Math.round(planetAt(s.planet).blooms * gifts(s).blooms); }
  function land(s) {
    var t = planetAt(s.planet).target, g = gifts(s);
    s.life = s.worldTime = 0;
    s.heat = t * Math.pow(g.startHeat, 1 / CURVE);
    s.oxy = t * Math.pow(g.startOxy, 1 / CURVE);
    if (g.keeper) s.perks.keeper = 1;
    s.done = false;
    s.own = { heat: zeros(HEAT.length), oxy: zeros(OXY.length), plant: zeros(PLANTS.length) };
    s.seeds = startSeeds(s);
    s.tool = 'heat';
  }

  // Beginning again: every world, seed and bloom goes; starseeds and the star tree stay.
  function worldsDone(s) { return s.planet + (s.done ? 1 : 0); }
  function starsFor(s) { var n = worldsDone(s); return n < REBIRTH_AT ? 0 : Math.floor((n - 1) * (n - 2) / 2 * gifts(s).stars + 1e-9); }
  function rebirth(s) {
    var n = starsFor(s);
    if (!n) return false;
    s.stars += n; s.starsEver += n; s.runs++;
    s.planet = 0; s.blooms = 0; s.perks = {}; s.times = [];
    land(s);
    return true;
  }
  function skillById(id) { return SKILL.hasOwnProperty(id) ? SKILL[id] : null; }
  function skillOpen(s, id) { return skillById(id).from.every(function (f) { return skill(s, f); }); }
  function canSkill(s, id) { var k = skillById(id); return !!k && !skill(s, id) && skillOpen(s, id) && s.stars >= k.cost; }
  function buySkill(s, id) {
    if (!canSkill(s, id)) return false;
    s.stars -= skillById(id).cost; s.skills = Object.assign({}, s.skills); s.skills[id] = 1;
    if (skillById(id).fx.keeper) { s.perks.keeper = 1; s.keeper = true; }
    return true;
  }

  function stage(life) { var n = STAGES[0][1]; STAGES.forEach(function (x) { if (life >= x[0]) n = x[1]; }); return n; }
  function celsius(s) { var p = planetAt(s.planet); return p.cold + (15 - p.cold) * heatPct(s); }
  function oxygen(s) { return 21 * oxyPct(s); }
  // What a plant asks for, in the units the gauges show.
  function needs(s, i) { var p = planetAt(s.planet), n = needOf(s, i); return { c: p.cold + (15 - p.cold) * n, o: 21 * n }; }

  // What standing on the surface would be like, from the real readings.
  function climate(s) {
    var c = celsius(s), o = oxygen(s);
    return (c < -90 ? 'Deep frozen' : c < -28 ? 'Frozen' : c < -8 ? 'Thawing' : c < 6 ? 'Chilly' : 'Mild') + ', ' +
      (o < .3 ? 'no air' : o < 6 ? 'thin air' : o < 15 ? 'hazy air' : 'clear air');
  }

  function save(s) { return JSON.stringify(s); }
  function num(x, d) { return typeof x === 'number' && isFinite(x) && x >= 0 ? x : d; }
  // World sizes before version 2, so an old save keeps its place on the gauges.
  function oldTarget(i) { return [2.2e4, 5e5, 7e6, 9e7, 1.2e9, 1.5e10, 1e11, 5e11][i] || 2.5e12 * Math.pow(6, i - 8); }
  function load(text, now) {
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return null; }
    if (!raw || typeof raw !== 'object' || !(raw.v >= 1)) return null;
    var s = newGame(now);
    ['planet', 'seeds', 'heat', 'oxy', 'life', 'blooms', 'stars', 'starsEver', 'runs', 'worldTime'].forEach(function (k) { s[k] = num(raw[k], s[k]); });
    s.planet = Math.floor(s.planet); s.life = Math.min(1, s.life);
    if (raw.v < 2) { var k = planetAt(s.planet).target / oldTarget(s.planet); s.heat *= k; s.oxy *= k; }
    s.done = !!raw.done; s.keeper = !!raw.keeper;
    s.tool = SHOPS.hasOwnProperty(raw.tool) ? raw.tool : 'heat';
    Object.keys(s.own).forEach(function (k) {
      s.own[k] = s.own[k].map(function (_, i) { return Math.floor(num(raw.own && raw.own[k] && raw.own[k][i], 0)); });
    });
    Object.keys(s.skip).forEach(function (k) { s.skip[k] = s.skip[k].map(function (_, i) { return raw.skip && raw.skip[k] && raw.skip[k][i] ? 1 : 0; }); });
    PERKS.forEach(function (p) { var n = num(raw.perks && raw.perks[p.id], 0); if (n) s.perks[p.id] = Math.min(p.max, Math.floor(n)); });
    Object.keys(raw.skills || {}).forEach(function (id) { id = StarTree.RENAMED[id] || id; if (skillById(id) && raw.skills) s.skills[id] = 1; });
    Object.keys(s.stats).forEach(function (k) { s.stats[k] = num(raw.stats && raw.stats[k], 0); });
    if (Array.isArray(raw.times)) s.times = raw.times.map(function (t) { return num(t, 0); });
    s.last = Math.min(num(raw.last, now), now);
    return s;
  }

  var UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmt(n) {
    if (n < 0) return '-' + fmt(-n);
    if (n < 10) return String(Math.floor(n * 10 + 1e-6) / 10);
    if (n < 1000) return String(Math.floor(n + 1e-6));
    var e = Math.floor(Math.log10(n) / 3 + 1e-9);
    if (e >= UNITS.length) return n.toExponential(2).replace('e+', 'e');
    var v = n / Math.pow(1000, e), d = v < 10 ? 100 : v < 100 ? 10 : 1;
    return (Math.floor(v * d + 1e-6) / d) + UNITS[e];
  }
  function fmtTime(t) {
    t = Math.round(t);
    if (t < 60) return t + 's';
    if (t < 3600) return Math.floor(t / 60) + 'm ' + (t % 60) + 's';
    return Math.floor(t / 3600) + 'h ' + Math.floor(t % 3600 / 60) + 'm';
  }

  var api = {
    HEAT: HEAT, OXY: OXY, PLANTS: PLANTS, SHOPS: SHOPS, PLANETS: PLANETS, PERKS: PERKS, SKILLS: SKILLS, REBIRTH_AT: REBIRTH_AT, skill: skill, skillById: skillById, gifts: gifts, skillOpen: skillOpen, canSkill: canSkill, buySkill: buySkill,
    starsFor: starsFor, rebirth: rebirth, bloomsFor: bloomsFor, milestoneAt: milestoneAt, climate: climate,
    rng: rng, planetAt: planetAt, newGame: newGame, perk: perk, heatPct: heatPct, oxyPct: oxyPct, habitable: habitable,
    balanced: balanced, balanceBonus: balanceBonus, worldBonus: worldBonus, rates: rates, leak: leak, tapPower: tapPower, tap: tap,
    milestones: milestones, cost: cost, maxBuy: maxBuy, unlocked: unlocked, buy: buy, bestBuy: bestBuy, tick: tick, offline: offline,
    offlineCap: offlineCap, comet: comet, perkCost: perkCost, buyPerk: buyPerk, travel: travel, stage: stage, kindMult: kindMult,
    celsius: celsius, oxygen: oxygen, needs: needs, save: save, load: load, fmt: fmt, fmtTime: fmtTime
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
