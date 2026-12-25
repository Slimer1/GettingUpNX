import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/data.js';
import * as S from '../src/state.js';

test('every id used in the data exists', () => {
  const item = (k) => assert.ok(k === 'rp' || D.ITEMS[k], `item ${k}`);
  const cost = (c) => Object.keys(c).forEach(item);
  const res = (r) => r && assert.ok(D.RESEARCH[r], `research ${r}`);
  for (const m of Object.values(D.MACHINES)) { cost(m.cost); res(m.needs); for (const r of m.recipes) { cost(r.in); cost(r.out); res(r.needs); if (r.seen) item(r.seen); } }
  for (const r of Object.values(D.RESEARCH)) r.req.forEach(res);
  for (const t of Object.values(D.TOOLS)) t.levels.slice(1).forEach((l) => cost(l.cost));
  for (const s of D.SHIPS.slice(1)) { cost(s.cost); res(s.needs); }
  for (const p of Object.values(D.PLANETS)) { cost(p.nodes); if (p.outpost) item(p.outpost); if (p.npc && p.npc !== 'oolu') cost(D.NPC[p.npc].wants); }
  cost(D.OUTPOST_COST);
});

test('every world has enough of each ore that the right pick can reach', () => {
  for (let seed = 1; seed < 60; seed++) {
    const g = S.makeWorld(seed), n = {};
    for (const t of g) n[t] = (n[t] || 0) + 1;
    for (const [k, min] of [['coal', 60], ['copper', 60], ['iron', 60], ['quartz', 40], ['titanium', 50], ['uranium', 25]]) assert.ok(n[D.T[k]] >= min, `seed ${seed}: ${k} ${n[D.T[k]]}`);
    let coal = 0, stone = 0, copper = 0;
    for (let y = 0; y < 9; y++) for (let x = 24; x < 44; x++) { const t = g[y * S.W + x]; if (t === D.T.coal) coal++; if (t === D.T.stone) stone++; if (t === D.T.copper) copper++; }
    assert.ok(coal * 3 >= 12 && stone >= 20 && copper * 3 >= 18, `seed ${seed} start: ${coal} ${stone} ${copper}`);
  }
});

test('saving and loading keeps everything', () => {
  const s = S.newState(7);
  S.dig(s, 30, 0); S.add(s, 'coal', 5); s.rp = 9;
  const t = S.deserialize(S.serialize(s));
  assert.equal(S.tileAt(t, 30, 0), D.T.air);
  assert.deepEqual(t.world, s.world);
  assert.equal(t.items.coal, 5); assert.equal(t.rp, 9);
  assert.throws(() => S.deserialize('{"v":99}'));
});

test('machines use what they need, stop when short, and big steps match small ones', () => {
  const mk = () => { const s = S.newState(1); s.machines = []; Object.assign(s.items, { stone: 20, coal: 16, copper: 10 }); assert.ok(S.buildMachine(s, 'smelter', 1)); return s; };
  const a = mk(), b = mk();
  S.tick(a, 60); for (let i = 0; i < 600; i++) S.tick(b, 0.1);
  assert.equal(a.items.copperBar, 5); assert.equal(b.items.copperBar, 5);
  assert.equal(a.items.copper, 0); assert.equal(S.stalled(a, a.machines[0]), 'copper');
});

test('a machine stops at its limit', () => {
  const s = S.newState(1); s.machines = []; Object.assign(s.items, { stone: 20, coal: 900, copper: 900 }); S.buildMachine(s, 'smelter', 1);
  S.tick(s, 5000); assert.equal(s.items.copperBar, 100); assert.equal(S.stalled(s, s.machines[0]), 'full');
  S.cycleLimit(s.machines[0]); S.tick(s, 50); assert.ok(s.items.copperBar > 100);
});

test('nothing can be bought twice, for free or before it is unlocked', () => {
  const s = S.newState(1);
  assert.ok(!S.buildMachine(s, 'smelter', 1)); assert.ok(!S.buildShip(s)); assert.ok(!S.launch(s)); assert.ok(!S.doResearch(s, 'warp'));
  s.items.stone = 100; s.items.coal = 100;
  assert.ok(!S.buildMachine(s, 'smelter', 0), 'plot taken'); assert.ok(!S.buildMachine(s, 'smelter', 8), 'land locked');
  assert.ok(S.buildMachine(s, 'smelter', 1)); assert.equal(s.items.stone, 80);
  S.removeMachine(s, s.machines[1]); assert.equal(s.items.stone, 100);
});

test('the bag never overfills and nobody is stranded in space', () => {
  const s = S.newState(1);
  assert.equal(S.bagAdd(s, 'coal', 100), 30); assert.equal(S.bagAdd(s, 'coal', 1), 0);
  s.ship = 1; assert.ok(!S.launch(s), 'needs fuel');
  s.place = 'moon'; assert.ok(S.launch(s), 'always free to leave');
  assert.match(S.landingBlock(s, 'io'), /Second Crop/); assert.match(S.landingBlock(s, 'fallow'), /chart/);
});

test('time away is caught up, to a limit', () => {
  const s = S.newState(1); s.saved = 0;
  assert.equal(S.catchUp(s, 30e3), null);
  const r = S.catchUp(s, 1e12);
  assert.equal(r.secs, S.OFFLINE_MAX); assert.ok(r.gain.wheat > 1000);
});

// A plain player: digs by hand for what is short, buys the next thing on the list, waits otherwise.
test('a player can finish, and it takes a sensible time', () => {
  const s = S.newState(3);
  let t = 0; const marks = {};
  const wait = (sec) => { S.tick(s, sec); t += sec; S.advanceGoal(s); assert.ok(t < 12 * 3600, `stuck at goal ${s.goal}: ${D.GOALS[s.goal].text} ${JSON.stringify(s.items)} rp ${s.rp}`); };
  // Hand mining: one trip brings back most of a bag.
  const tierOf = { iron: 1, quartz: 1, titanium: 2, uranium: 3 }, depth = { stone: 3, coal: 5, copper: 6, iron: 13, quartz: 24, titanium: 45, uranium: 70 };
  const home = { helium: ['moon', 1], cinnabar: ['mars', 1], brimstone: ['io', 2], ice: ['europa', 2], core: ['rustwold', 3], signal: ['chorus', 3] };
  const make = (type, id) => {
    let m = s.machines.find((x) => x.type === type && x.recipe === id) || s.machines.find((x) => x.type === type && x.type !== 'lab' && x.free);
    if (m) return S.setRecipe(s, m, id);
    const used = new Set(s.machines.map((x) => x.plot)); let plot = 0; while (used.has(plot)) plot++;
    if (plot >= S.plotCount(s)) { const v = s.machines.find((x) => x.type === type && x.type !== 'field') || s.machines.find((x) => x.type === 'drill'); if (v.type !== type) { S.removeMachine(s, v); return make(type, id); } return S.setRecipe(s, v, id); }
    need(D.MACHINES[type].cost); if (!S.buildMachine(s, type, plot)) assert.fail(`build ${type}`);
    S.setRecipe(s, s.machines.at(-1), id);
  };
  const source = {}; for (const [ty, m] of Object.entries(D.MACHINES)) if (ty !== 'drill') for (const r of m.recipes) for (const k in r.out) if (k !== 'rp') source[k] = [ty, r];
  const gather = (k) => {
    if (home[k]) {
      const [p, ship] = home[k]; assert.ok(s.ship >= ship, `${k} wanted before ship ${ship}`);
      need({ fuel: D.SHIPS[s.ship].fuel }); s.place = 'earth'; assert.ok(S.launch(s));
      if (p === 'rustwold') s.visitedAndroid = true;
      wait(180); S.add(s, k, Math.min(S.bagCap(s), 60)); s.place = 'earth';
      if (s.research.outposts && S.canPay(s, D.OUTPOST_COST)) S.buildOutpost(s, p);
    } else {
      assert.ok(s.tools.pick >= (tierOf[k] || 0), `${k} wanted before pick`);
      const n = Math.floor(S.bagCap(s) * 0.7); wait(20 + depth[k] * 2 + n * 1.2); S.add(s, k, n);
      if (s.research.drilling && !['stone'].includes(k) && !s.machines.some((m) => m.recipe === k) && S.canPay(s, D.MACHINES.drill.cost)) { const u = new Set(s.machines.map((x) => x.plot)); let q = 0; while (u.has(q)) q++; if (q < S.plotCount(s) - 3 && S.buildMachine(s, 'drill', q)) S.setRecipe(s, s.machines.at(-1), k); }
    }
  };
  let deep = 0;
  function need(cost) {
    assert.ok(++deep < 40, 'circular need');
    for (let g = 0; !S.canPay(s, cost); g++) {
      const k = Object.keys(cost).find((x) => S.count(s, x) < cost[x]);
      if (!source[k]) { gather(k); continue; }
      const [ty, r] = source[k]; assert.ok(S.unlocked(s, r), `${k} is not unlocked yet`);
      if (!s.machines.some((m) => m.type === ty && m.recipe === r.id)) make(ty, r.id);
      if (Object.keys(r.in).some((i) => S.count(s, i) < r.in[i] * 3)) need(Object.fromEntries(Object.entries(r.in).map(([i, n]) => [i, n * 5])));
      for (const m of s.machines) if (['smelter', 'workshop', 'still'].includes(m.type)) m.on = m.recipe === r.id;
      wait(5);
    }
    deep--;
  }
  const study = (id) => {
    if (!s.research.rocketry && s.research.wiring && s.total.quartz) make('lab', 'electric'); else if (s.total.core) make('lab', 'android'); else if (s.total.ice && s.total.brimstone) make('lab', 'outer'); else if (s.total.cinnabar) make('lab', 'mars'); else if (s.total.helium) make('lab', 'moon'); else if (s.total.ironBar) make('lab', 'metal'); else make('lab', 'soil');
    for (const l of s.machines.filter((x) => x.type === 'lab')) l.on = true;
    while (s.rp < D.RESEARCH[id].cost) { const lab = s.machines.find((x) => x.type === 'lab'); const r = S.recipeOf(lab); if (S.stalled(s, lab)) need(Object.fromEntries(Object.entries(r.in).map(([i, n]) => [i, n * 6]))); wait(5); }
    for (const l of s.machines.filter((x) => x.type === 'lab')) l.on = false;
    assert.ok(S.doResearch(s, id), id); marks[id] = Math.round(t / 60);
    if (S.maxLevel(s) > 1) for (const m of s.machines) if (m.type !== 'field') S.upgradeMachine(s, m);
  };
  const tool = (id) => { need(D.TOOLS[id].levels[s.tools[id] + 1].cost); assert.ok(S.upgradeTool(s, id)); };
  const ship = () => { need(D.SHIPS[s.ship + 1].cost); assert.ok(S.buildShip(s)); marks['ship' + s.ship] = Math.round(t / 60); };
  make('smelter', 'copperBar'); make('lab', 'soil'); tool('bag'); tool('pick'); study('drilling'); make('smelter', 'ironBar'); make('field', 'wheat');
  study('steelmaking'); tool('pick'); tool('bag'); study('land1'); study('wiring'); study('titaniumwork'); study('distilling'); study('overtime1'); study('rocketry'); ship();
  gather('helium'); study('outposts'); gather('cinnabar'); study('iondrive'); study('processors'); study('land2'); ship();
  tool('pick'); gather('brimstone'); gather('ice'); study('heatshield'); study('warp'); ship();
  gather('core'); study('androidese');
  for (const n of ['tiller', 'cantor']) { S.talk(s, n); need(D.NPC[n].wants); assert.ok(S.talk(s, n).helped); }
  assert.equal(S.landingBlock(s, 'fallow'), null);
  s.finished = true; S.advanceGoal(s);
  assert.equal(s.goal, D.GOALS.length - 1, D.GOALS[s.goal].text);
  console.log('minutes at each step', marks, 'finished', Math.round(t / 60));
  assert.ok(t > 3600 && t < 6 * 3600);
});
