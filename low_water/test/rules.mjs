// Checks the rules, then plays a few thousand days with a simple bot to see how the odds feel.
import assert from 'node:assert/strict';
import { Game, doorsOf, inside, DC, DR } from '../src/rules.js';
import { ROOMS, NAMED, TALLIES, LAMP, SOL } from '../src/data.js';
const fresh = seed => { const g = new Game(); g.s.seed = seed; g.s.day = 0; g.newDay(); return g; };

{ // drawing, rotation, cost, persistence
  const g = fresh(1), o = g.offer(2, 0, 0); assert.equal(o.length, 3); assert.deepEqual(g.offer(2, 0, 0), o);
  assert(o.some(x => !ROOMS[x.id].ink && ROOMS[x.id].doors.length > 1));
  const pick = o.find(x => !ROOMS[x.id].ink); for (const k of g.turns(pick.id, 0)) assert(doorsOf(pick.id, k).includes(2));
  assert(g.draw(2, 0, 0, pick.id, pick.k)); assert.equal(g.door(2, 0, 0).type, 'link');
  g.enter({ c: 2, r: 1 }); g.s.fast = 1; assert(g.fix()); g.newDay(); assert.equal(g.cell(2, 1).id, pick.id);
  assert.equal(new Game(JSON.parse(g.dump())).dump(), g.dump());
}
{ // every puzzle, right and wrong
  const g = fresh(2);
  for (const b of ['little', ...SOL.bells.slice(0, 3)]) assert(!g.ring(b)); assert(g.ring('great'));
  assert(!g.setClock(4, 5)); assert(g.setClock(4, 10)); assert(!g.cabinet('LKPE')); assert(g.cabinet('kelp'));
  assert(g.mail('keeper')); assert(!g.mail('office')); assert(!g.d.post); g.newDay(); assert.equal(g.d.post, 're_keeper');
  assert.equal(g.light(4, 'green', 15), 'dry'); g.d.oil = 2; assert.equal(g.light(4, 'red', 15), 'wrong'); assert.equal(g.d.oil, 1); assert.equal(g.light(4, 'green', 15), 'right');
  g.d.grid['0,1'] = { id: 'kitchen', k: 0, items: [] }; g.d.grid['1,1'] = { id: 'nursery', k: 0, items: [] };
  assert(!g.enter({ c: 0, r: 1 }).includes('neighbours')); g.openLink(0, 1, 1); assert(g.enter({ c: 1, r: 1 }).includes('neighbours'));
  assert(!g.nameFirst('Prowse')); assert(!g.trySea()); assert(g.nameFirst('h. marl')); TALLIES.forEach(t => g.tally(t)); assert(g.trySea());
}
for (const s of ['lit']) { // days end by water even if you only pace the Landing
  const g = fresh(3); let n = 0; while (!g.enter({ c: 2, r: 0 }).includes('drowned')) n++; console.log('crossings before the Landing floods:', n);
}
let reach = 0, oil = 0, both = 0, N = 3000, rows = 0, cross = 0; const seen = {};
for (let i = 0; i < N; i++) {
  const g = fresh(i * 31 + 5); let at = { c: 2, r: 0 }, top = false;
  const walk = () => { // nearest room with an unopened door we can pay for, highest first
    const q = [[at, []]], vis = new Set([at.c + ',' + at.r]), out = [];
    while (q.length) { const [p, path] = q.shift(), cell = g.cell(p.c, p.r);
      for (const d of doorsOf(cell.id, cell.k)) { const x = g.door(p.c, p.r, d);
        if (x.type === 'blank' && (!x.locked || g.d.keys)) out.push({ p, d, path, score: x.nr * 2 - path.length - Math.abs(x.nc - 2) * .4 });
        if (x.type === 'link' && !vis.has(x.nc + ',' + x.nr)) { vis.add(x.nc + ',' + x.nr); q.push([{ c: x.nc, r: x.nr }, [...path, { c: x.nc, r: x.nr }]]); } } }
    if (vis.has(LAMP.c + ',' + LAMP.r)) top = true;
    return out.sort((a, b) => b.score - a.score)[0]; };
  let t, dead = false;
  while (!dead && (t = walk()) && !top) {
    for (const p of t.path) { g.openLink(at.c, at.r, [0,1,2,3].find(d => at.c + DC[d] === p.c && at.r + DR[d] === p.r)); at = p; if (g.enter(p).includes('drowned')) { dead = true; break; } }
    if (dead) break;
    if (g.door(at.c, at.r, t.d).locked) g.unlock(at.c, at.r, t.d);
    g.offer(at.c, at.r, t.d).forEach(x => seen[x.id] = 1);
    const o = g.offer(at.c, at.r, t.d).filter(x => ROOMS[x.id].ink <= g.d.ink);
    const v = x => ROOMS[x.id].doors.length + (['oil', 'boathouse'].includes(x.id) && !g.d.oil ? 2.5 : 0) + (ROOMS[x.id].gives?.length || 0) * .4 - ROOMS[x.id].ink * .5;
    const b = o.sort((a, c) => v(c) - v(a))[0]; assert(b, 'always an affordable room');
    assert(g.draw(at.c, at.r, t.d, b.id, b.k)); at = { c: at.c + DC[t.d], r: at.r + DR[t.d] }; assert(inside(at.c, at.r));
    if (g.enter(at).includes('drowned')) { dead = true; break; }
    g.here.items.forEach((_, j) => g.take(at.c, at.r, j));
  }
  reach += top; oil += !!g.d.oil; both += top && !!g.d.oil; rows += g.s.best; cross += g.d.n;
}
console.log(`bot over ${N} days: reaches Lamp Room ${(100 * reach / N).toFixed(0)}%, finds oil ${(100 * oil / N).toFixed(0)}%, both ${(100 * both / N).toFixed(0)}%, avg row ${(rows / N).toFixed(1)}, avg crossings ${(cross / N).toFixed(0)}`);
for (const id of NAMED) assert(seen[id], id + ' never dealt');
console.log('rules ok');
