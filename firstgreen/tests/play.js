// Plays the real page in a browser: node tests/play.js (needs playwright)
const { chromium } = require('playwright'), assert = require('node:assert'), path = require('node:path');
const URL = 'file://' + path.resolve(__dirname, '../app/src/main/assets/index.html');
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await c.newPage(), errs = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const st = f => p.evaluate(f);
  await p.goto(URL);
  assert.equal(await p.textContent('#world'), 'Pell');
  for (let i = 0; i < 14; i++) await p.touchscreen.tap(195, 210);
  let s = await st(() => JSON.parse(Core.save(firstgreen.state)));
  assert.ok(s.stats.taps === 14 && s.heat > 0, 'one tap each: ' + s.stats.taps);
  await p.tap('#t-plant'); await p.tap('.row .buy');
  assert.equal(await st(() => firstgreen.state.own.plant[0]), 1);
  await p.tap('#t-oxy'); await p.touchscreen.tap(195, 210);
  assert.ok(await st(() => firstgreen.state.oxy > 0));
  await p.touchscreen.tap(8, 380); assert.equal(await st(() => firstgreen.state.stats.taps), 15, 'empty space does nothing');
  // hold repeats, drag turns
  await p.mouse.move(195, 210); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
  const held = await st(() => firstgreen.state.stats.taps); assert.ok(held >= 17, 'holding repeats: ' + held);
  const yaw = await st(() => firstgreen.scene.yaw);
  await p.mouse.down(); await p.mouse.move(300, 210, { steps: 5 }); await p.mouse.up();
  assert.ok(await st(() => firstgreen.scene.yaw) - yaw > .3);
  // comet
  await st(() => { firstgreen.comet(); document.getElementById('comet').style.cssText = 'animation:none;left:40%;top:40%'; });
  await p.tap('#comet'); assert.equal(await st(() => firstgreen.state.stats.comets), 1);
  // save survives a reload
  await p.reload(); assert.equal(await st(() => firstgreen.state.own.plant[0]), 1);
  // finish the world, travel, spend blooms, close with the Android back button
  await st(() => { const s = firstgreen.state, t = Core.planetAt(0).target; s.heat = s.oxy = t; s.life = .998; });
  await p.waitForSelector('#go'); await p.tap('#go');
  assert.equal(await p.textContent('#world'), 'Ochre'); assert.equal(await p.textContent('#sheet-title'), 'Upgrades');
  await p.tap('[data-perk=hands]'); assert.equal(await st(() => firstgreen.state.blooms), 1);
  assert.equal(await st(() => goBack()), true); assert.equal(await st(() => goBack()), false);
  for (const id of ['#b-worlds', '#b-set']) { await p.tap(id); await p.tap('#sheet-x'); }
  // begin again, then spend the starseeds
  await st(() => { const s = firstgreen.state; s.planet = 5; firstgreen.state = s; });
  await p.tap('#b-perks'); await p.tap('[data-page=tree]'); await p.tap('#again'); assert.equal(await st(() => firstgreen.state.planet), 5, 'one tap only asks'); await p.tap('#again');
  assert.equal(await p.textContent('#world'), 'Pell'); assert.equal(await st(() => firstgreen.state.stars), 6);
  await p.tap('#learn'); await p.tap('[data-skill=h1]'); await p.tap('#learn');
  assert.deepEqual(await st(() => Object.keys(firstgreen.state.skills)), ['root', 'h1']);
  assert.equal(await p.locator('.tree button').count(), 160);
  await p.tap('#zoom'); assert.ok(await st(() => document.querySelector('.wood').scrollWidth <= innerWidth), 'the whole tree fits across');
  await p.tap('#zoom'); await p.tap('#sheet-x');
  await st(() => { const s = firstgreen.state; s.planet = 1; s.own.plant[0] = 1; firstgreen.state = s; });
  // every item has a picture and a plant drawing; the groundskeeper takes orders per item
  assert.deepEqual(await st(() => Object.values(Core.SHOPS).flat().filter(x => !document.getElementById('i-' + x.id)).map(x => x.id)), []);
  await st(() => { const s = firstgreen.state; s.perks.keeper = 1; s.keeper = true; Object.keys(s.own).forEach(k => s.own[k] = s.own[k].map(() => 3)); s.seeds = 0; firstgreen.state = s; });
  await p.waitForTimeout(500);
  // all 57 items show up, on the ground or in orbit
  assert.deepEqual(await st(() => { const on = new Set(firstgreen.scene.garden.sites.filter(x => x.kind >= 0).map(x => Life.KINDS[x.kind].id).concat(Life.FLYERS.map(f => f.id))); return Object.values(Core.SHOPS).flat().map(x => x.id).filter(id => !on.has(id)); }), []);
  assert.equal(await st(() => firstgreen.scene.globe.life.ok), true);
  await p.tap('#t-heat'); await p.tap('[data-all="1"]'); assert.equal(await st(() => firstgreen.state.skip.heat.every(Boolean)), true);
  await p.tap('.row[data-i="2"] .auto'); assert.deepEqual(await st(() => [firstgreen.state.skip.heat[2], firstgreen.state.skip.heat[1], firstgreen.state.skip.plant[0]]), [0, 1, 0]);
  await st(() => { const s = firstgreen.state; s.perks = {}; s.keeper = false; Object.keys(s.own).forEach(k => s.own[k] = s.own[k].map(() => 0)); s.own.plant[0] = 1; firstgreen.state = s; });
  // away for two hours
  await st(() => { firstgreen.state.own.plant[0] = 5; saveNow(); const s = JSON.parse(localStorage['firstgreen.save']); s.last -= 7200e3; Core.save = () => JSON.stringify(s); });
  await p.reload(); await p.waitForSelector('#ok'); assert.match(await p.textContent('#sheet-body'), /2h 0m/); await p.tap('#ok');
  // start over needs two taps
  await p.tap('#b-set'); await p.tap('#wipe'); assert.equal(await st(() => firstgreen.state.planet), 1); await p.tap('#wipe'); assert.equal(await st(() => firstgreen.state.planet), 0);
  await p.evaluate(() => setInsets(40, 0, 24, 0)); await p.waitForTimeout(300);
  assert.deepEqual(errs, []);
  await b.close(); console.log('play: all good');
})().catch(e => { console.error(e); process.exit(1); });
