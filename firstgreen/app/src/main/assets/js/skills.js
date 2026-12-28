/* The star tree: 160 skills, kept for good. Data only; core.js reads the effects.
   Effects ("fx"):
     heat oxy plant all tap life blooms stars bal comet cometRate   multiply that thing
     cheapHeat cheapOxy cheapPlant keepHeat keepOxy need            multiply too, but smaller is better
     sleep (hours) window pack deep runs worlds broadHeat broadOxy broadPlant    add up
     everyHeat everyOxy everyPlant    a doubling every so many; the smallest wins
     startHeat startOxy world         the largest wins
     one: item id                     that item works four times as hard                                    */
(function (root) {
  'use strict';
  // Columns, left to right: plant twigs, plants, heat twigs, heat, middle, oxygen, oxygen twigs, hands, hand twigs.
  var COST = [1, 1, 2, 4, 7, 12];
  function price(row, twig) { var c = row < 6 ? COST[row] : 12 * Math.pow(1.2, row - 5); return Math.max(1, Math.round(twig ? c * .6 : c)); }

  var list = [{ id: 'root', name: 'First light', note: 'Everything works 50% harder', cost: 1, col: 4, row: 0, from: [], hue: 'star', icon: 'star', fx: { all: 1.5 } }];
  function add(id, name, note, col, row, from, hue, icon, fx, cost) { list.push({ id: id, name: name, note: note, cost: cost, col: col, row: row, from: from, hue: hue, icon: icon, fx: fx }); }
  // A limb climbs from the root one skill at a time. Row 1 is the first entry.
  function limb(key, col, hue, rows) {
    rows.forEach(function (r, i) { add(key + (i + 1), r[0], r[1], col, i + 1, [i ? key + i : 'root'], hue, r[2], r[3], price(i + 1)); });
  }
  // Twigs grow beside a limb, each from the limb's skill one row below.
  function twigs(key, col, hue, rows) {
    rows.forEach(function (r, i) { add(r[4] || key + 'x' + (i + 2), r[0], r[1], col, i + 2, [key + (i + 1)], hue, r[2], r[3], price(i + 2, true)); });
  }
  function master(it) { return [it.name + ' mastery', it.name + ' works four times as hard', it.id, { one: it.id }, 'm-' + it.id]; }

  function build(shops) {
    limb('h', 3, 'heat', [
      ['Banked fires', 'Heat machines work twice as hard', 'vent', { heat: 2 }],
      ['Sun-warmed', 'New worlds start 20% of the way to warm', 'sun', { startHeat: .2 }],
      ['Slow cooling', 'Worlds lose heat half as fast', 'glass', { keepHeat: .5 }],
      ['Chain reaction', 'Heat machines double every 20, not every 25', 'drill', { everyHeat: 20 }],
      ['Hot springs', 'Heat machines work twice as hard', 'magma', { heat: 2 }],
      ['Thrifty embers', 'Heat machines cost 15% less', 'soot', { cheapHeat: .85 }],
      ['Warm welcome', 'New worlds start 35% of the way to warm', 'sun', { startHeat: .35 }],
      ['Many hearths', 'Heat gains 6% for each kind of heat machine you own', 'hearth', { broadHeat: .06 }],
      ['Core song', 'Heat machines work 2.5 times as hard', 'drill', { heat: 2.5 }],
      ['Thick blanket', 'Worlds lose heat half as fast again', 'ash', { keepHeat: .5 }],
      ['Quick kettles', 'Heat machines double every 17', 'vent', { everyHeat: 17 }],
      ['Bulk iron', 'Heat machines cost 25% less', 'loom', { cheapHeat: .75 }],
      ['Sunspots', 'Heat machines work three times as hard', 'dwarf', { heat: 3 }],
      ['Long summer', 'New worlds start halfway to warm', 'dawn', { startHeat: .5 }],
      ['Furnace choir', 'Heat gains 10% more for each kind of heat machine you own', 'furnace', { broadHeat: .1 }],
      ['Steady flame', 'Heat loss drops to a fifth of what is left', 'hearth', { keepHeat: .2 }],
      ['Runaway reaction', 'Heat machines double every 15', 'bolt', { everyHeat: 15 }],
      ['Star metal', 'Heat machines cost 40% less', 'siphon', { cheapHeat: .6 }],
      ['Second noon', 'Heat machines work four times as hard', 'lens', { heat: 4 }],
      ['Heart of a sun', 'Heat machines work six times as hard', 'dwarf', { heat: 6 }]
    ]);
    limb('o', 5, 'oxy', [
      ['Deep breath', 'Oxygen machines work twice as hard', 'forge', { oxy: 2 }],
      ['Bottled sky', 'New worlds start with 20% of their oxygen', 'algae', { startOxy: .2 }],
      ['Firm grip', 'Worlds lose oxygen half as fast', 'ice', { keepOxy: .5 }],
      ['Trade winds', 'Oxygen machines double every 20, not every 25', 'sky', { everyOxy: 20 }],
      ['Fresh breeze', 'Oxygen machines work twice as hard', 'tower', { oxy: 2 }],
      ['Spare parts', 'Oxygen machines cost 15% less', 'breaker', { cheapOxy: .85 }],
      ['Packed air', 'New worlds start with 35% of their oxygen', 'algae', { startOxy: .35 }],
      ['Many lungs', 'Oxygen gains 6% for each kind of oxygen machine you own', 'hall', { broadOxy: .06 }],
      ['Whale song', 'Oxygen machines work 2.5 times as hard', 'kelp', { oxy: 2.5 }],
      ['High roof', 'Worlds lose oxygen half as fast again', 'ozone', { keepOxy: .5 }],
      ['Quick gusts', 'Oxygen machines double every 17', 'storm', { everyOxy: 17 }],
      ['Bulk glass', 'Oxygen machines cost 25% less', 'splitter', { cheapOxy: .75 }],
      ['Jet stream', 'Oxygen machines work three times as hard', 'river', { oxy: 3 }],
      ['Ready-made sky', 'New worlds start with half of their oxygen', 'seeder', { startOxy: .5 }],
      ['Wind choir', 'Oxygen gains 10% more for each kind of oxygen machine you own', 'tower', { broadOxy: .1 }],
      ['Sealed sky', 'Oxygen loss drops to a fifth of what is left', 'ozone', { keepOxy: .2 }],
      ['Perfect storm', 'Oxygen machines double every 15', 'storm', { everyOxy: 15 }],
      ['Sky silk', 'Oxygen machines cost 40% less', 'loom', { cheapOxy: .6 }],
      ['Blue noon', 'Oxygen machines work four times as hard', 'second', { oxy: 4 }],
      ['Breath of a world', 'Oxygen machines work six times as hard', 'sky', { oxy: 6 }]
    ]);
    var P = shops.plant, n = P.length;
    limb('l', 1, 'plant', [
      ['Rich soil', 'Plants earn double', 'grass', { plant: 2 }],
      ['Hardy stock', 'Plants grow with 20% less heat and oxygen', 'lichen', { need: .8 }],
      ['Wild spread', 'Life spreads twice as fast', 'fern', { life: 2 }],
      ['Thick groves', 'Plants double every 20, not every 25', 'pine', { everyPlant: 20 }],
      ['Canopy', 'Each thriving world strengthens the next by 75%, not 60%', 'oak', { world: 1.75 }],
      ['Deep roots', 'Plants earn double', 'baobab', { plant: 2 }],
      ['Seed swap', 'Plants cost 15% less', 'sunf', { cheapPlant: .85 }],
      ['Meadow mix', 'Plants gain 5% for each kind of plant you own', 'flower', { broadPlant: .05 }],
      ['Frost-proof', 'Plants grow with another 20% less heat and oxygen', 'moss', { need: .8 }],
      ['Spring tide', 'Life spreads 50% faster', 'bamboo', { life: 1.5 }],
      ['Busy pollen', 'Plants earn 2.5 times as much', 'cherry', { plant: 2.5 }],
      ['Tight rings', 'Plants double every 17', 'redwood', { everyPlant: 17 }],
      ['Seed vault', 'Plants cost 25% less', 'lily', { cheapPlant: .75 }],
      ['Wild garden', 'Plants gain 8% more for each kind of plant you own', 'willow', { broadPlant: .08 }],
      ['Endless spring', 'Life spreads twice as fast', 'fern', { life: 2 }],
      ['Golden pollen', 'Plants earn three times as much', 'sunf', { plant: 3 }],
      master(P[n - 2]),
      ['Fairy rings', 'Plants double every 15', 'toad', { everyPlant: 15 }],
      ['Old growth', 'Plants earn five times as much', 'redwood', { plant: 5 }],
      master(P[n - 1])
    ]);
    limb('t', 7, 'hand', [
      ['Green thumb', 'Taps are three times as strong', 'hand', { tap: 3 }],
      ['Comet lure', 'Comets come twice as often and carry double', 'comet', { comet: 2, cometRate: 2 }],
      ['Old friend', 'The groundskeeper works for you from the start', 'flower', { keeper: 1 }],
      ['Full bouquet', 'Finished worlds give 50% more blooms', 'bloom', { blooms: 1.5 }],
      ['Deep time', 'Everything gains 5% for each starseed you have ever earned, up to 200', 'moss', { deep: .05 }],
      ['Firm hands', 'Taps are three times as strong', 'hand', { tap: 3 }],
      ['Long nap', 'Worlds grow 4 hours longer while you are away', 'furnace', { sleep: 4 }],
      ['Keen ear', 'Balance is 4 points easier to hold', 'worlds', { window: .04 }],
      ['Bright petals', 'Finished worlds give 50% more blooms', 'bloom', { blooms: 1.5 }],
      ['Star pockets', 'Beginning again gives 25% more starseeds', 'star', { stars: 1.25 }],
      ['Comet net', 'Comets carry double', 'comet', { comet: 2 }],
      ['Many lives', 'Everything gains 5% each time you begin again, up to 50 times', 'dawn', { runs: .05 }],
      ['Deep sleep', 'Worlds grow 8 hours longer while you are away', 'furnace', { sleep: 8 }],
      ['Giant\u2019s touch', 'Taps are five times as strong', 'hand', { tap: 5 }],
      ['Sweet harmony', 'The balance bonus is 30% bigger', 'worlds', { bal: 1.3 }],
      ['Overflowing vase', 'Finished worlds give twice the blooms', 'bloom', { blooms: 2 }],
      ['Star baskets', 'Beginning again gives 50% more starseeds', 'star', { stars: 1.5 }],
      ['Old roads', 'Everything gains 5% for each world finished since you began again', 'worlds', { worlds: .05 }],
      ['Comet season', 'Comets come 50% more often and carry double', 'comet', { cometRate: 1.5, comet: 2 }],
      ['Starfall', 'Beginning again gives twice the starseeds', 'star', { stars: 2 }]
    ]);
    twigs('h', 2, 'heat', shops.heat.map(master).concat([['Master stoker', 'Heat machines work three times as hard', 'dawn', { heat: 3 }]]));
    twigs('o', 6, 'oxy', shops.oxy.map(master).concat([['Master of winds', 'Oxygen machines work three times as hard', 'second', { oxy: 3 }]]));
    twigs('l', 0, 'plant', P.slice(0, n - 2).map(master));
    twigs('t', 8, 'hand', [
      ['Full pockets', 'Land on new worlds with 5 times the seeds', 'lichen', { pack: 1 }],
      ['Quick fingers', 'Taps are twice as strong', 'hand', { tap: 2 }],
      ['Good footing', 'Everything works 20% harder', 'star', { all: 1.2 }],
      ['Light sleeper', 'Worlds grow 2 hours longer while you are away', 'furnace', { sleep: 2 }],
      ['Packed lunch', 'Land on new worlds with 5 times the seeds', 'lichen', { pack: 1 }],
      ['Steady eye', 'Balance is 3 points easier to hold', 'worlds', { window: .03 }],
      ['Shared work', 'Everything works 30% harder', 'star', { all: 1.3 }],
      ['Garland', 'Finished worlds give 25% more blooms', 'bloom', { blooms: 1.25 }],
      ['Long tail', 'Comets carry 50% more', 'comet', { comet: 1.5 }],
      ['Kind words', 'Everything works 40% harder', 'star', { all: 1.4 }],
      ['Heavy satchel', 'Land on new worlds with 25 times the seeds', 'lichen', { pack: 2 }],
      ['Strong arms', 'Taps are three times as strong', 'hand', { tap: 3 }],
      ['Easy rhythm', 'Balance is 4 points easier to hold', 'worlds', { window: .04 }],
      ['Loud bell', 'The balance bonus is 20% bigger', 'worlds', { bal: 1.2 }],
      ['Good company', 'Everything works 60% harder', 'star', { all: 1.6 }],
      ['Night shift', 'Worlds grow 6 hours longer while you are away', 'furnace', { sleep: 6 }],
      ['Treasure chest', 'Land on new worlds with 125 times the seeds', 'lichen', { pack: 3 }],
      ['Team spirit', 'Everything works twice as hard', 'star', { all: 2 }],
      ['Thousand hands', 'Taps are ten times as strong', 'hand', { tap: 10 }]
    ]);
    add('chord', 'Perfect chord', 'The balance bonus is half as big again', 4, 5, ['h4', 'o4'], 'star', 'worlds', { bal: 1.5 }, 12);
    add('evergreen', 'Evergreen', 'Everything works three times as hard', 4, 21, ['h20', 'o20'], 'star', 'pine', { all: 3 }, 250);
    add('garden', 'World garden', 'Everything works five times as hard, and beginning again gives twice the starseeds', 4, 22, ['evergreen', 'l20', 't20'], 'star', 'world', { all: 5, stars: 2 }, 400);
    return list;
  }
  var RENAMED = { canopy: 'l5', deep: 't5' };      // ids in saves from 0.2.0
  var api = { build: build, RENAMED: RENAMED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarTree = api;
})(typeof window !== 'undefined' ? window : globalThis);
