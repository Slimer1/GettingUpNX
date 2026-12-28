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
test('locked things cannot be bought', () => {
  const s = on(0, { seeds: 1e9 });
  assert.equal(C.buy(s, 'heat', 1, 1), false); assert.equal(C.buy(s, 'plant', 3, 1), false);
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
  assert.equal(w.seeds, 0); assert.equal(w.planet, 0); assert.deepEqual(w.own.heat, [0, 0, 0, 0, 0, 0]); assert.equal(w.tool, 'heat'); assert.equal(w.last, 50);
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
