// Checks the rules, then plays a few thousand days with a simple bot to see how the odds feel.
import assert from 'node:assert/strict';
import { Game, doorsOf, inside, DC, DR, isEdge } from '../src/rules.js';
import { ROOMS, DECK, LODGES, NAMED, TALLIES, SOL, TOWER, GROUNDS, SHOPS, THING, effectText } from '../src/data.js';
const fresh = (seed, day = 0) => { const g = new Game(); g.s.seed = seed; g.s.day = day; g.newDay(); return g; };
assert.equal(DECK.length, 150); assert.equal(new Set(DECK.map(r => r.name)).size, 150); assert.equal(new Set(DECK.map(r => r.id)).size, 150); assert.equal(NAMED.length, 23); assert.equal(LODGES.length, 8);
assert.deepEqual(SOL.gate, [GROUNDS.chimneys, GROUNDS.stones, GROUNDS.yews, GROUNDS.benches]);
for (const r of DECK) { assert(r.blurb && r.doors.includes(2), r.id); effectText(r); for (const i of r.items) assert(THING[i.t], r.id); if (r.shop) assert(SHOPS[r.shop], r.id); }
{ const g = fresh(1), o = g.offer(3, 0, 0); assert.equal(o.length, 3); assert.deepEqual(g.offer(3, 0, 0), o); assert(o.some(x => !ROOMS[x.id].ink && ROOMS[x.id].doors.length > 1));
  const x = o.find(x => !ROOMS[x.id].ink); assert(g.draw(3, 0, 0, x.id, x.k)); assert.equal(g.door(3, 0, 0).type, 'link'); const st = g.d.steps; g.enter({ c: 3, r: 1 }); if (!ROOMS[x.id].fx.length) assert.equal(g.d.steps, st - 1);
  g.s.fast = 1; assert(g.fix()); g.newDay(); assert.equal(g.cell(3, 1).id, x.id); assert.equal(new Game(JSON.parse(g.dump())).dump(), g.dump()); }
{ // the stair is dealt over one square only; edge rooms only at the edge, glass outward; one of each a day
  const g = fresh(4); g.d.grid['5,3'] = { id: 'crossway', k: 0, items: [] }; assert(g.offer(5, 3, 0).some(o => o.id === 'stair'));
  for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) for (let d = 0; d < 4; d++) { const pc = c - DC[d], pr = r - DR[d]; if (!inside(pc, pr)) continue; for (const o of g.deal(c, r, d)) { const R = ROOMS[o.id]; assert(o.k !== undefined, o.id); if (o.id === 'stair') assert(c === TOWER.c && r === TOWER.r); if (R.out.length) assert(isEdge(c, r)); for (const x of R.out) { const w = (x.d + o.k) % 4; assert(!inside(c + DC[w], r + DR[w])); } } }
  g.d.grid['0,0'] = { id: 'kitchen', k: 0, items: [] }; assert(!g.left('kitchen')); assert(g.left('bedroom')); g.d.grid['1,0'] = { id: 'hallway', k: 0, items: [] }; assert(g.left('hallway')); g.d.flags.mirror = 1; assert(g.left('kitchen')); delete g.d.flags.mirror;
  g.d.flags.copy = 1; g.d.grid['2,2'] = { id: 'study', k: 0, items: [] }; g.drawn(g.cell(2, 2)); assert(g.left('study')); g.d.grid['2,3'] = { id: 'study', k: 0, items: [] }; assert(!g.left('study')); }
{ const g = fresh(2); // every puzzle, right and wrong
  for (const b of ['little', ...SOL.bells.slice(0, 3)]) assert(!g.ring(b)); assert(g.ring('great')); assert(!g.setClock(4, 5)); assert(g.setClock(4, 10)); assert(!g.cabinet('NERW')); assert(g.cabinet('wren'));
  assert.equal(g.dove(3, 0), 'no'); assert.equal(g.dove(5, 4), 'found'); let ok; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) ok = g.turnStatue(i); assert(ok && g.s.statues);
  assert.equal(g.drawLodge('lodgeink'), false); assert(!g.gate([1, 2, 3, 4])); assert(g.gate([6, 7, 8, 5])); assert(g.drawLodge(g.lodgeOffer()[0].id)); assert(!g.drawLodge('lodgeink'));
  assert(g.mail('keeper')); assert(!g.mail('office')); g.s.cards = 6; const st = g.d.steps; assert(g.improve('boots')); assert.equal(g.d.steps, st + 6); assert(g.improve('sheet')); assert(g.begin(0)); assert(!g.begin(1)); g.newDay(); assert.equal(g.d.post, 're_keeper'); assert.equal(g.d.steps, 56); assert.equal(g.offer(3, 0, 0).length, 4);
  assert.equal(g.dig(0), null); g.gain('spade', 1); assert.equal(g.dig(1), 'card'); assert.equal(g.dig(1), null); g.d.coin = 3; assert(g.buy('general', 0)); assert(!g.buy('general', 0));
  assert.equal(g.light(4, 'green', 15), 'dry'); g.d.oil = 2; assert.equal(g.light(4, 'red', 15), 'wrong'); assert.equal(g.light(4, 'green', 15), 'right');
  g.d.grid['0,1'] = { id: 'kitchen', k: 0, items: [] }; g.d.grid['1,1'] = { id: 'nursery', k: 0, items: [] }; assert(!g.enter({ c: 0, r: 1 }).includes('neighbours')); g.openLink(0, 1, 1); assert(g.enter({ c: 1, r: 1 }).includes('neighbours'));
  assert(!g.nameFirst('Prowse')); assert(!g.tryGreat()); assert(g.nameFirst('h. marl')); TALLIES.forEach(t => g.tally(t)); assert(g.tryGreat()); g.d.steps = 1; assert(g.enter({ c: 0, r: 1 }).includes('tired')); }
const N = 900, seen = {}, tot = { stair: 0, oil: 0, both: 0, rooms: 0, out: 0, tired: 0 };
for (let i = 0; i < N; i++) { const g = fresh(i * 31 + 5); g.s.day = 1; let at = { c: 3, r: 0 }, dead = false, out = false; g.enter(at); const want = i % 2 ? 'knows' : 'wanders';
  while (!dead) { const q = [[at, []]], vis = new Set([at.c + ',' + at.r]), opts = [];
    while (q.length) { const [p, path] = q.shift(), cell = g.cell(p.c, p.r); for (const d of doorsOf(cell.id, cell.k)) { const x = g.door(p.c, p.r, d); if (x.type === 'blank' && (!x.locked || g.d.keys)) opts.push({ p, d, path, score: -(Math.abs(x.nc - TOWER.c) + Math.abs(x.nr - TOWER.r)) * 2 - path.length }); if (x.type === 'link' && !vis.has(x.nc + ',' + x.nr)) { vis.add(x.nc + ',' + x.nr); q.push([{ c: x.nc, r: x.nr }, [...path, { c: x.nc, r: x.nr }]]); } } }
    const t = opts.sort((a, b) => b.score - a.score)[0]; if (!t) break; const go = p => { const ev = g.enter(p); at = p; g.here.items.forEach((_, j) => g.take(g.here, j)); if (ev.includes('tired')) dead = true; if (g.here.id !== 'hall' && ROOMS[g.here.id].out.some(o => o.k === 'exit')) out = true; };
    for (const p of t.path) { go(p); if (dead) break; } if (dead) break; if (g.door(at.c, at.r, t.d).locked) g.unlock(at.c, at.r, t.d); const all = g.offer(at.c, at.r, t.d); all.forEach(x => seen[x.id] = 1); const o = all.filter(x => g.cost(x.id) <= g.d.ink);
    const v = x => x.id === 'stair' ? 99 : doorsOf(x.id, x.k).filter(d => { const nc = at.c + DC[t.d] + DC[d], nr = at.r + DR[t.d] + DR[d]; return inside(nc, nr) && !g.cell(nc, nr); }).length * 2 + (!g.d.oil && ROOMS[x.id].items.some(i => i.t === 'oil') ? 4 : 0) + ROOMS[x.id].items.length * .4 - g.cost(x.id);
    const b = o.sort((a, c) => v(c) - v(a))[0]; assert(b, 'always an affordable room'); assert(g.draw(at.c, at.r, t.d, b.id, b.k)); go({ c: at.c + DC[t.d], r: at.r + DR[t.d] }); }
  const s = !!g.s.stair; tot.stair += s; tot.oil += !!g.d.oil; tot.both += s && !!g.d.oil; tot.rooms += Object.keys(g.d.grid).length; tot.out += out; tot.tired += dead; }
const pc = x => (100 * x / N).toFixed(0) + '%'; console.log(`bot that knows where the stair is, ${N} days: finds it ${pc(tot.stair)}, finds oil ${pc(tot.oil)}, both ${pc(tot.both)}, gets outside by another door ${pc(tot.out)}, ends out of steps ${pc(tot.tired)}, rooms a day ${(tot.rooms / N).toFixed(0)}`);
const never = DECK.filter(r => !seen[r.id]).map(r => r.id); assert(!never.length, 'never dealt: ' + never); console.log('rules ok');
