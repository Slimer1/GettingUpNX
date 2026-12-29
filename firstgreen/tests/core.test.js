// The rules: node --test tests/
const test = require('node:test'), assert = require('node:assert');
const C = require('../app/src/main/assets/js/core.js'), play = require('./pace.js');
const on = (planet, extra) => Object.assign(C.newGame(0), { planet }, extra);

test('taps add the chosen gas and find seeds', () => {
  const s = C.newGame(0); C.tap(s); assert.ok(s.heat > 0 && s.oxy === 0 && s.seeds > 0);
  s.tool = 'oxy'; C.tap(s); assert.ok(s.oxy > 0);
  s.tool = 'plant'; const h = s.heat, n = s.seeds; C.tap(s); assert.equal(s.heat, h); assert.ok(s.seeds - n > 1);
});
test('the first lichen is a few taps away', () => {
  const s = C.newGame(0); let n = 0;
  while (!C.buy(s, 'plant', 0, 1)) { C.tap(s); assert.ok(++n < 20); }
});
test('max buys all it can and never overspends', () => {
  for (const seeds of [0, 11, 12, 500, 98765, 1e12]) {
    const s = on(0, { seeds }), n = C.maxBuy(s, 'heat', 0);
    assert.ok(C.cost(s, 'heat', 0, n) <= seeds || n === 0); assert.ok(C.cost(s, 'heat', 0, n + 1) > seeds);
    if (n) { assert.ok(C.buy(s, 'heat', 0, n)); assert.ok(s.seeds >= 0); }
  }
  assert.equal(C.buy(on(0, { seeds: 5 }), 'heat', 0, 1), false);
});
test('machines need only seeds; plants need the right climate', () => {
  const s = on(0, { seeds: 1e9 });
  assert.equal(C.buy(s, 'heat', 5, 1), true); assert.equal(C.buy(s, 'oxy', 4, 1), true); assert.equal(C.buy(s, 'oxy', 17, 1), false); assert.equal(C.buy(s, 'plant', 3, 1), false);
});
test('life is held back by the lower gauge', () => {
  const t = C.planetAt(0).target, s = on(0, { heat: t, oxy: t * .01 }); s.own.plant[0] = 1;
  C.tick(s, 600); assert.ok(Math.abs(s.life - C.oxyPct(s)) < .01); assert.ok(!s.done);
});
test('balance pays, and the crystal world pays more', () => {
  const t = C.planetAt(0).target;
  assert.equal(C.balanceBonus(on(0, { heat: t, oxy: t })), 1.5); assert.equal(C.balanceBonus(on(0, { heat: t, oxy: 0 })), 1);
  assert.equal(C.balanceBonus(on(6, { heat: 1e11, oxy: 1e11 })), 3);
});
test('leaky worlds lose heat, finished ones do not', () => {
  const t = C.planetAt(2).target, s = on(2, { heat: t, oxy: t, life: .999 });
  s.own.plant[0] = 1; s.own.heat[5] = s.own.oxy[5] = 5;
  C.tick(s, .5); assert.ok(s.done); const h = s.heat; C.tick(s, 100); assert.equal(s.heat, h);
  const u = on(2, { heat: t }); C.tick(u, 100); assert.ok(u.heat < t * .7);
});
test('travel pays blooms once and starts clean', () => {
  const s = on(0, { done: true, seeds: 999 }); s.own.heat[0] = 9; s.perks.packet = 1;
  assert.ok(C.travel(s)); assert.equal(s.blooms, 3); assert.equal(s.planet, 1); assert.equal(s.own.heat[0], 0); assert.equal(s.seeds, 200);
  assert.equal(C.travel(s), false); assert.equal(s.blooms, 3);
});
test('saves come back the same; damaged ones do no harm', () => {
  const s = on(3, { seeds: 1234.5, blooms: 7 }); s.own.plant[2] = 31; s.perks.old = 2; C.tap(s);
  assert.deepEqual(C.load(C.save(s), 0), s);
  for (const bad of ['', '{', 'null', '[]', '{"v":0}']) assert.equal(C.load(bad, 0), null);
  const w = C.load('{"v":1,"seeds":"x","planet":-4,"own":{"heat":[null,-3]},"tool":"constructor","last":9e99}', 50);
  assert.equal(w.seeds, 0); assert.equal(w.planet, 0); assert.deepEqual(w.own.heat, C.HEAT.map(() => 0)); assert.equal(w.tool, 'heat'); assert.equal(w.last, 50);
});
test('time away counts, up to the limit, and clocks set back are harmless', () => {
  const s = on(0); s.own.plant[0] = 10; const a = C.offline(s, 3600e3); assert.equal(a.secs, 3600); assert.ok(a.seeds > 0);
  assert.equal(C.offline(s, 1000e6).secs, 4 * 3600);
  const n = s.seeds; assert.equal(C.offline(s, 5), null); assert.equal(s.seeds, n);
});
test('numbers read well', () => {
  assert.deepEqual([0, 9.96, 12.7, 999, 1000, 15300, 2.5e6, 9.999e8].map(C.fmt), ['0', '9.9', '12', '999', '1K', '15.3K', '2.5M', '999M']);
  assert.ok(!/NaN|undefined/.test(C.fmt(1e60)));
});
test('all eight worlds and the first uncharted ones can be finished', () => {
  const r = play(10, 2); assert.equal(r.length, 10);
  assert.ok(r.every(x => isFinite(x[1]))); assert.ok(r[0][1] < 480, 'first world under 8 minutes');
});
test('beginning again pays by worlds finished, wipes the run and keeps the tree', () => {
  assert.equal(C.starsFor(on(2)), 0); assert.equal(C.rebirth(on(2)), false);
  assert.deepEqual([on(2, { done: true }), on(3), on(4), on(8)].map(C.starsFor), [1, 1, 3, 21]);
  const s = on(5, { seeds: 9e9, blooms: 40, stars: 2, starsEver: 2, skills: { root: 1 }, perks: { old: 3 } }); s.own.plant[2] = 9;
  assert.ok(C.rebirth(s)); assert.deepEqual([s.planet, s.seeds, s.blooms, s.stars, s.starsEver, s.runs], [0, 0, 0, 8, 8, 1]);
  assert.deepEqual([s.perks, s.skills, s.own.plant[2]], [{}, { root: 1 }, 0]); assert.equal(C.rebirth(s), false);
  assert.deepEqual(C.load(C.save(s), 0), s);
});
test('the tree is climbed from the root and every branch can be reached', () => {
  const s = on(0, { stars: 99999 }); assert.equal(C.buySkill(s, 'h1'), false); assert.equal(C.buySkill(s, 'nope'), false);
  for (let go = true; go;) { go = false; for (const k of C.SKILLS) if (C.buySkill(s, k.id)) go = true; }
  assert.equal(Object.keys(s.skills).length, C.SKILLS.length); assert.equal(C.buySkill(s, 'root'), false);
  assert.equal(s.stars, 99999 - C.SKILLS.reduce((t, k) => t + k.cost, 0));
});
test('each skill does what it says', () => {
  const t = C.planetAt(2).target;
  const make = (...ids) => { const s = on(2, { heat: t / 2, oxy: t / 2, starsEver: 10 }); for (const k in s.own) s.own[k][0] = 20; ids.forEach(i => s.skills[i] = 1); return s; };
  const x = (id, f) => +(f(make(id)) / f(make())).toFixed(3), r = k => s => C.rates(s)[k];
  assert.equal(x('root', r('heat')), 1.5); assert.equal(x('h1', r('heat')), 2); assert.equal(x('o1', r('oxy')), 2); assert.equal(x('l1', r('seeds')), 2);
  assert.equal(x('h4', r('heat')), 2); assert.equal(x('o4', r('oxy')), 2); assert.equal(x('l4', r('seeds')), 2); assert.equal(x('h3', s => C.leak(s, 'heat')), .5);
  assert.equal(x('t1', s => C.tapPower(s).seeds), 3); assert.equal(x('t2', s => C.comet(s).seeds), 2); assert.equal(x('chord', C.balanceBonus), 1.5); assert.equal(x('t5', r('heat')), 1.5);
  assert.equal(x('l5', C.worldBonus), +(1.75 ** 2 / 1.6 ** 2).toFixed(3));
  assert.ok(C.needs(make('l2'), 3).o < C.needs(make(), 3).o);
  const s = make('h2', 'o2', 't3', 't4'); s.done = true; C.travel(s);
  assert.ok(Math.abs(C.heatPct(s) - .2) < 1e-9 && Math.abs(C.oxyPct(s) - .2) < 1e-9); assert.equal(s.perks.keeper, 1); assert.equal(s.blooms, 12);
});
test('saves from 0.1.0 still load', () => {
  const s = C.load('{"v":1,"planet":3,"seeds":50,"blooms":4,"perks":{"old":2},"own":{"heat":[5]},"last":1}', 9);
  assert.deepEqual([s.planet, s.blooms, s.perks.old, s.stars, s.skills], [3, 4, 2, 0, {}]);
});
test('there are three times the original 19 items, each dearer and stronger than the last', () => {
  const all = Object.values(C.SHOPS); assert.equal(all.flat().length, 57);
  for (const l of all) for (let i = 1; i < l.length; i++) { assert.ok(l[i].cost > l[i - 1].cost && l[i].rate > l[i - 1].rate, l[i].id); if (l[i].need) assert.ok(l[i].need > l[i - 1].need); }
  assert.equal(new Set(all.flat().map(x => x.id)).size, 57); assert.ok(all.flat().every(x => x.name && x.note));
});
test('the groundskeeper buys only what is ticked', () => {
  const make = f => { const t = C.planetAt(0).target, s = on(0, { seeds: 1e6, keeper: true, perks: { keeper: 1 }, heat: t * .3, oxy: t * .3 }); s.own.heat[0] = s.own.oxy[0] = 1; for (const k in s.skip) s.skip[k] = s.skip[k].map((_, i) => f(k, i) ? 0 : 1); for (let n = 0; n < 10; n++) C.tick(s, .5); return s; };
  const got = s => Object.keys(s.own).flatMap(k => s.own[k].map((n, i) => n > (k !== 'plant' && !i ? 1 : 0) ? k + i : '')).filter(Boolean);
  assert.deepEqual(got(make(() => false)), []);
  assert.deepEqual(got(make((k, i) => k === 'plant' && i === 1)), ['plant1']);
  assert.deepEqual(got(make((k, i) => k === 'heat' && i === 1)), ['heat1']);
  assert.deepEqual(got(make((k, i) => k === 'oxy' && i === 0)), ['oxy0']);
  const s = make(() => true); assert.ok(got(s).length > 3);
  const u = make((k, i) => k === 'plant' && i === 0); C.offline(u, 600e3); assert.deepEqual(got(u), ['plant0']);
  assert.deepEqual(C.load(C.save(u), 1e9).skip, u.skip); u.done = true; const k = C.save(u.skip); C.travel(u); assert.equal(C.save(u.skip), k);
});
test('an older save keeps its place on the gauges', () => {
  const s = C.load('{"v":1,"planet":3,"heat":4.5e7,"oxy":9e7,"keeper":true}', 0);
  assert.ok(Math.abs(C.heatPct(s) - Math.pow(.5, .4)) < 1e-9); assert.ok(Math.abs(C.oxyPct(s) - 1) < 1e-9); assert.ok(s.skip.heat.every(x => x === 0));
});
test('the star tree has 160 different skills, eight times the first one', () => {
  assert.equal(C.SKILLS.length, 160); assert.equal(new Set(C.SKILLS.map(k => k.id)).size, 160); assert.equal(new Set(C.SKILLS.map(k => k.name)).size, 160);
  assert.equal(new Set(C.SKILLS.map(k => k.col + ',' + k.row)).size, 160, 'no two share a place');
  for (const k of C.SKILLS) { assert.ok(k.cost >= 1 && k.note && k.from.every(f => C.skillById(f).row < k.row), k.id); }
  assert.deepEqual(new Set(C.SKILLS.flatMap(k => k.fx.one || [])), new Set(Object.values(C.SHOPS).flat().map(x => x.id)), 'a mastery for every item');
});
test('every single skill changes something', () => {
  const t = C.planetAt(7).target;      // Last Light leaks both ways
  const look = s => { const u = C.load(C.save(s), 0); u.done = true; const v = C.load(C.save(s), 0); v.oxy = v.heat = 0; C.tick(v, 1);
    const b = C.bloomsFor(s), st = C.starsFor(on(9, { skills: s.skills })); C.travel(u);
    return JSON.stringify([C.rates(s), C.leak(s, 'heat'), C.leak(s, 'oxy'), C.tapPower(s), C.cost(s, 'heat', 3, 9), C.cost(s, 'oxy', 3, 9), C.cost(s, 'plant', 3, 9), C.needs(s, 5), C.offlineCap(s), b, st, u.seeds, u.heat, u.oxy, u.perks, C.comet(C.load(C.save(s), 0)), C.gifts(s).life, C.gifts(s).window, C.gifts(s).cometRate]); };
  const make = id => { const s = on(7, { heat: t / 2, oxy: t / 2, starsEver: 10, runs: 2, skills: id ? { [id]: 1 } : {} }); for (const k in s.own) s.own[k] = s.own[k].map(() => 24); return s; };
  const base = look(make()); for (const k of C.SKILLS) assert.notEqual(look(make(k.id)), base, k.name);
});
test('trees from 0.2.0 keep their skills under the new names', () => {
  const s = C.load('{"v":1,"skills":{"root":1,"l4":1,"canopy":1,"deep":1,"chord":1,"toString":1}}', 0);
  assert.deepEqual(Object.keys(s.skills).sort(), ['chord', 'l4', 'l5', 'root', 't5']);
});
