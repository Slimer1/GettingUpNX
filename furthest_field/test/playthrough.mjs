// Plays the built game through its real controls: digs, banks, builds, flies, talks and finishes.
// Usage: node test/playthrough.mjs [phone|earth|space|end|chaos]   (no name runs them all at once)
import assert from 'node:assert/strict';
import { open } from './helper.mjs';
const keysFor = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', act: 'KeyE', hop: 'KeyF' };
async function game(opts) {
  const g = await open(opts), { page } = g;
  g.hold = (keys, sec) => page.evaluate(([c, sec]) => { for (const code of c) dispatchEvent(new KeyboardEvent('keydown', { code })); for (let t = 0; t < sec; t += 1 / 30) G.advance(1 / 30); for (const code of c) dispatchEvent(new KeyboardEvent('keyup', { code })); G.advance(1 / 30); }, [keys.split('+').map((k) => keysFor[k]), sec]);
  g.st = (f) => page.evaluate(f);
  // Runs time forward until a condition holds
  g.until = async (cond, what, max = 120) => { for (let i = 0; i < max; i++) { if (await page.evaluate(cond)) return; await page.evaluate(() => { document.getElementById('talk').classList.contains('on') && document.getElementById('talk').click(); for (let j = 0; j < 15; j++) G.advance(1 / 30); }); await page.waitForTimeout(25); } await page.screenshot({ path: '/tmp/fail.png' }); assert.fail('never happened: ' + what); };
  g.press = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(l) && x.offsetParent !== null); if (!b) throw new Error('no button ' + l + ' among ' + [...document.querySelectorAll('button')].filter((x) => x.offsetParent).map((x) => x.textContent)); b.click(); }, label);
  g.give = (o) => page.evaluate((o) => { for (const k in o) k === 'rp' ? (G.s.rp += o[k]) : GameRules.add(G.s, k, o[k]); G.changed(); }, o);
  g.end = async () => { assert.deepEqual(g.errors, []); await g.browser.close(); };
  return g;
}
const start = async (g) => { await g.press(await g.st(() => document.getElementById('play').textContent)); };
const rich = { stone: 900, coal: 900, copper: 500, iron: 500, quartz: 500, titanium: 500, copperBar: 500, ironBar: 500, steel: 500, titaniumPlate: 500, circuit: 500, fuel: 200, wheat: 500, rp: 9000 };

const parts = {
  // The Android side: saves through the app, pausing, coming back later, the back button.
  async phone() {
    const g = await game({ native: true }); await g.st(() => { G.s.introSeen = true; }); await start(g);
    await g.st(() => { G.s.saved = Date.now() - 7200e3; gamePause(true); }); const w = await g.st(() => G.s.items.wheat || 0);
    await g.st(() => gamePause(false)); assert.ok(await g.st(() => G.s.items.wheat || 0) - w < 5, 'time already played is not paid twice');
    await g.st(() => { gamePause(true); G.s.saved -= 3600e3; gamePause(false); }); const gain = await g.st(() => G.s.items.wheat) - w; assert.ok(gain > 1400 && gain < 1500, `an hour away grows an hour of wheat, got ${gain}`);
    assert.ok(await g.st(() => JSON.parse(sessionStorage.getItem('app')).v === 1), 'saved through the app');
    await g.press('Farm'); assert.equal(await g.st(() => gameBack()), true); assert.equal(await g.st(() => gameBack()), false, 'back closes the panel, then leaves');
    await g.st(() => { dispatchEvent(new Event('blur')); }); await g.page.setViewportSize({ width: 390, height: 780 }); await g.run(0.5);
    await g.end();
  },
  async earth() {
    const g = await game(); await start(g);
    await g.until(() => G.s.introSeen && !G.cine, 'the intro ends');
    await g.hold('down', 9);
    let r = await g.st(() => ({ y: G.place.p.y, bag: GameRules.bagCount(G.s) })); assert.ok(r.y < -2, `dug down to ${r.y}`); assert.ok(r.bag > 0, 'bag has something');
    await g.hold('right', 3); await g.hold('left', 4); await g.hold('up', 8);
    // Left again to the shaft, up and out
    for (let i = 0; i < 14 && (await g.st(() => G.place.p.y)) < 0; i++) { await g.hold(i % 2 ? 'left+up' : 'right+up', 1); await g.hold('up', 1.5); }
    assert.equal(await g.st(() => G.place.p.y), 0, 'climbed out');
    await g.until(() => { const p = G.place.p; dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' })); if (Math.abs(p.x - 33.2) < 1.5) return true; dispatchEvent(new KeyboardEvent('keydown', { code: p.x > 33 ? 'ArrowLeft' : 'ArrowRight' })); return false; }, 'walks to the barn');
    assert.equal(await g.st(() => GameRules.bagCount(G.s)), 0, 'barn emptied the bag'); assert.ok(await g.st(() => Object.keys(G.s.items).length > 0));
    // Touch: build through the panel, then drag the joystick
    await g.give({ stone: 60, coal: 20 }); await g.page.tap('#menu button'); await g.page.waitForTimeout(400);
    await g.page.locator('[data-do="build"][data-a="smelter"]').tap(); assert.ok(await g.st(() => G.s.machines.some((m) => m.type === 'smelter')), 'smelter built by touch');
    await g.page.tap('#close'); await g.page.waitForTimeout(350);
    const x0 = await g.st(() => G.place.p.x), cdp = await g.page.context().newCDPSession(g.page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 150, 280); await touch('touchMove', 175, 280); await touch('touchMove', 210, 280); await g.run(1); await touch('touchEnd'); assert.ok(await g.st((x) => G.place.p.x) > x0 + 2, 'joystick walks');
    const x1 = await g.st(() => G.place.p.x); await g.run(1); assert.ok(Math.abs(await g.st(() => G.place.p.x) - x1) < 0.05, 'and stops on release');
    // Reload keeps everything
    const before = await g.st(() => { G.save(); return JSON.stringify([G.s.machines.length, G.s.items.stone, [...G.s.dug].filter(Boolean).length]); });
    await g.page.reload(); await g.page.waitForFunction(() => window.G?.place); assert.equal(await g.st(() => JSON.stringify([G.s.machines.length, G.s.items.stone, [...G.s.dug].filter(Boolean).length])), before, 'save survives a reload');
    await g.end();
  },
  async space() {
    const g = await game(); await g.st(() => { G.s.introSeen = true; }); await start(g); await g.give(rich);
    await g.st(() => { for (const r of ['drilling', 'steelmaking', 'wiring', 'distilling', 'titaniumwork', 'rocketry', 'outposts']) { if (!GameRules.doResearch(G.s, r)) throw new Error(r); } });
    await g.press('Farm'); await g.press('Ship'); await g.press('Build'); assert.equal(await g.st(() => G.s.ship), 1); await g.page.click('#close');
    await g.st(() => { G.place.p.x = 65; }); await g.hold('right', 0.1); await g.press('Lift off'); await g.until(() => G.s.place === 'space' && !G.cine, 'reaches space');
    await g.until(() => { if (!G.place.auto && G.place.near()[0].id !== 'moon') G.onMark('moon'); return G.place.near()[0].id === 'moon' && G.place.near()[1] < 40; }, 'flies to the Moon');
    await g.press('Land on'); await g.until(() => G.s.place === 'moon' && !G.cine, 'lands');
    // Walk to the nearest helium with the stick, as a person would: turn, then go
    const walk = async (what) => { for (let i = 0; i < 160; i++) { const r = await g.page.evaluate((what) => { const P = G.place, t = what === 'ship' ? P.home : what === 'npc' ? P.npcDir : [...P.nodes].filter((n) => n.grow >= 1).sort((a, b) => a.n.angleTo(P.pos) - b.n.angleTo(P.pos))[0].n; const d = t.angleTo(P.pos) * P.d.radius, f = t.dot(P.head), s = t.dot(P.head.clone().cross(P.pos)); return { d, f, s }; }, what); if (r.d < (what === 'ship' ? 5 : what === 'npc' ? 3.4 : 2.8)) return; await g.hold(Math.abs(r.s) > Math.abs(r.f) * 0.35 || r.f < 0 ? (r.s > 0 ? 'right' : 'left') + (r.f > 0 ? '+up' : '') : i % 23 > 19 ? 'up+left+hop' : 'up', 0.25); } assert.fail('could not walk to ' + what); };
    await walk('node'); await g.hold('act', 8); assert.ok(await g.st(() => GameRules.bagCount(G.s)) >= 4, 'mined on the Moon');
    await walk('ship'); await g.run(0.5); assert.equal(await g.st(() => GameRules.bagCount(G.s)), 0, 'ship took the bag'); await g.press('Outpost'); await g.press('Build'); await g.run(8); assert.equal(await g.st(() => G.s.outposts.moon.n), 1);
    // Air runs out: back at the ship, still alive
    await g.st(() => { G.place.pos.negate(); G.place.air = 1; }); await g.until(() => G.place.air > 90 && !G.cine && G.place.pos.y > 0.9, 'dragged back to the ship');
    await g.st(() => G.save()); await g.page.reload(); await g.page.waitForFunction(() => window.G?.place); await start(g); assert.equal(await g.st(() => G.s.place), 'moon', 'reload lands on the same world');
    await g.press('Take off'); await g.until(() => G.s.place === 'space' && !G.cine, 'leaves the Moon');
    await g.until(() => { if (!G.place.auto && G.place.near()[0].id !== 'earth') G.onMark('earth'); return G.place.near()[0].id === 'earth' && G.place.near()[1] < 40; }, 'flies home'); await g.press('Go home'); await g.until(() => G.s.place === 'earth' && !G.cine, 'home'); await g.hold('left', 1);
    await g.end();
  },
  async end() {
    const g = await game(); await g.st(() => { G.s.introSeen = true; G.s.ship = 3; G.s.leftEarth = true; G.s.tools.pick = 4; }); await start(g); await g.give({ ...rich, core: 1 });
    await g.st(() => G.go('space', { from: 'mars' })); await g.until(() => { if (!G.place.auto && G.place.near()[0].id !== 'fold') G.onMark('fold'); return G.place.near()[0].id === 'fold' && G.place.near()[1] < 40; }, 'flies to the Fold');
    await g.press('Fold space'); await g.until(() => G.place.gal === 'android' && !G.cine, 'crosses to the Android Galaxy'); assert.ok(await g.st(() => !G.place.places.some((p) => p.id === 'fallow')), 'Fallow is hidden until the chart is whole');
    for (const [id, w] of [['rustwold', { core: 40, steel: 20 }], ['chorus', { signal: 40, wheat: 100 }]]) {
      await g.st(`G.go('${id}')`); const near = () => g.st(() => { const P = G.place; P.pos.copy(P.npcDir).addScaledVector(P.home, 0.08).normalize(); P.drones.forEach((d) => { d.cool = 99; }); G.advance(1 / 30); G.advance(1 / 30); });
      await near(); await g.press('Talk'); await g.until(() => !G.cine, 'gibberish ends'); await g.st(() => { G.s.research.androidese = true; }); await near(); await g.press('Talk'); await g.until(() => !G.cine, 'asks'); await g.give(w); await near(); await g.press('Talk'); await g.until(() => !G.cine, 'thanks');
    }
    assert.ok(await g.st(() => GameRules.chartWhole(G.s))); await g.st(() => G.go('fallow')); await g.st(() => { const P = G.place; P.pos.copy(P.npcDir).addScaledVector(P.home, 0.12).normalize(); G.advance(1 / 30); G.advance(1 / 30); });
    await g.press('Talk'); await g.until(() => document.getElementById('dialog').classList.contains('on'), 'the ending plays'); await g.press('Keep farming'); await g.until(() => !G.cine, 'play goes on'); assert.ok(await g.st(() => G.s.finished)); await g.run(2);
    await g.end();
  },
  // Mashes the controls and checks the farmer never ends up inside rock or trapped.
  async chaos() {
    const g = await game(); await g.st(() => { G.s.introSeen = true; }); await start(g);
    const bad = await g.st(() => {
      const codes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], send = (t, code) => dispatchEvent(new KeyboardEvent(t, { code })); let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = [];
      const e = G.place, p = e.p, draw = e.drawTiles; e.drawTiles = () => {}; G.s.tools.pick = 3; G.s.tools.bag = 4;
      for (let round = 0; round < 500; round++) { const a = codes[(R() * 4) | 0], b = codes[(R() * 4) | 0]; send('keydown', a); if (R() < 0.5) send('keydown', b); const n = 5 + R() * 60; for (let i = 0; i < n; i++) { const y0 = p.y, x0 = p.x; e.t += 0; e.move && G.advance(1 / 30); if (Math.abs(p.x - x0) > 0.7 || Math.abs(p.y - y0) > 0.9) out.push(`jumped at ${x0},${y0} to ${p.x},${p.y}`); if (p.y < -0.05 && e.solid(p.x, p.y + 0.45)) out.push(`inside rock at ${p.x},${p.y}`); } send('keyup', a); send('keyup', b); if (round % 50 === 49) { send('keydown', 'ArrowUp'); let i = 0; while (p.y < -0.001 && i++ < 3000) G.advance(1 / 30); send('keyup', 'ArrowUp'); if (p.y < -0.001) out.push(`trapped at ${p.x},${p.y} bag ${GameRules.bagCount(G.s)}/${GameRules.bagCap(G.s)} above ${GameRules.tileAt(G.s, Math.floor(p.x), Math.floor(-p.y - 0.96))}`); } if (out.length > 5) break; }
      e.drawTiles = draw; return out;
    });
    assert.deepEqual(bad, []); await g.end();
  },
};
const only = process.argv[2] ? [process.argv[2]] : Object.keys(parts);
const res = await Promise.allSettled(only.map(async (n) => { const t = Date.now(); await parts[n](); return `${n} ok, ${((Date.now() - t) / 1000).toFixed(0)} s`; }));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? r.value : `${only[i]} FAILED: ${r.reason.stack.split('\n').slice(0, 9).join('\n')}`));
process.exit(res.some((r) => r.status === 'rejected') ? 1 : 0);
