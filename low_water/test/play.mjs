// Plays the real page: walks, drafts by the keyboard, solves the lamp and all eight names, reaches both endings.
import assert from 'node:assert/strict'; import { open } from './shot.mjs'; import { spawn } from 'node:child_process';
// The two halves don't depend on each other, so they run side by side.
const [part, out] = process.argv.slice(2);
if (!part) { const codes = await Promise.all(['a', 'b'].map(x => new Promise(r => spawn(process.execPath, [process.argv[1], x], { stdio: 'inherit' }).on('exit', r)))); process.exit(codes.some(Boolean) ? 1 : 0); }
const { p, errs, done } = await open({ viewport: { width: 640, height: 420 } });
const L = (f, a) => p.evaluate(f, a), shot = async n => out && p.screenshot({ path: `${out}/${n}.png` }), txt = () => p.locator('#layer').innerText(), press = async n => { await p.getByRole('button', { name: n }).first().click(); await p.waitForTimeout(120); };
await p.waitForFunction(() => window.lowWater?.g); await p.click('#go'); await p.waitForFunction(() => window.lowWater.player.on);
await L(() => { const l = window.lowWater; l.g.s.seed = 11; l.g.s.day = 0; l.g.newDay(); l.world.ratio = .5; l.world.size(); l.begin(); });
let go, act, dial;
go = (id, c, r) => L(({ id, c, r }) => { const l = window.lowWater; l.g.d.grid[c + ',' + r] = { id, k: 0, items: [] }; l.world.load(l.g, l.api); l.g.d.at = { c, r, zone: 'house' }; l.g.d.n = 0; l.world.refresh(); l.player.put((c - 2) * 11 + (id === 'post' ? 0 : -2.2), -r * 11 + 3.3, -.5); }, { id, c, r });
act = re => L(re => { const l = window.lowWater, a = l.world.here.acts.find(a => new RegExp(re).test(typeof a.label === 'function' ? a.label() || '' : a.label)); if (!a) throw Error('no ' + re); a.run(); }, re);
dial = async (n, up) => { for (let i = 0; i < Math.abs(up); i++) await p.getByRole('button', { name: `${n} ${up > 0 ? 'up' : 'down'}` }).click(); };
if (part === 'a') { // walk to the north door with real keys, open it, draw a room, walk in
await L(() => window.lowWater.player.put(-2.4, -3.2, -.9)); await p.waitForTimeout(300); await L(() => { const q = window.lowWater.player; q.put(0, -3.0, 0); }); await p.waitForTimeout(300);
assert.match(await p.locator('#prompt').innerText(), /Open the door/); await p.keyboard.press('KeyE'); await p.waitForTimeout(300); assert.match(await txt(), /What’s behind/); await shot('draft');
const free = await L(async () => { const g = window.lowWater.g, { ROOMS } = await import('/src/data.js'); return g.offer(2, 0, 0).findIndex(o => !ROOMS[o.id].ink && ROOMS[o.id].doors.length > 1) + 1; });
await p.keyboard.press('Digit' + free); await p.keyboard.press('KeyR'); await press('Draw this room'); assert(await L(() => !!window.lowWater.g.cell(2, 1))); await p.waitForTimeout(700); await shot('drawing');
await p.keyboard.down('KeyW'); await p.waitForFunction(() => window.lowWater.g.d.at.r === 1, null, { timeout: 20000 }); await p.keyboard.up('KeyW'); assert(await L(() => window.lowWater.player.y > 1.1)); await p.waitForTimeout(1500); await shot('inside');
await p.keyboard.press('KeyM'); await p.waitForTimeout(150); await shot('plan'); await press('Back to the house'); await p.keyboard.press('KeyN'); await p.waitForTimeout(100); await press('Close');
// saving
assert(await L(() => JSON.parse(localStorage['low-water-save-1']).d.at.r === 1));
// set a room beside us, stand in it, and use its things the way the player does
await go('bells', 1, 1); for (const b of ['great', 'little', 'middle', 'great']) await act(b); await p.waitForTimeout(3000); assert.match(await txt(), /ABNEY/); await press('Pocket');
await go('clock', 1, 1); await act('Turn the hands'); await dial('Hour', -5); await dial('Minute', -4); await press('Let go'); assert.match(await txt(), /PUGH/); await press('Pocket');
await go('study', 1, 1); await act('letter wheels'); await dial('First', 10); await dial('Second', 4); await dial('Third', 11); await dial('Fourth', -11); await press('Try the handle'); assert.match(await txt(), /KADAR/); await press('Pocket');
await go('cistern', 1, 1); await act('Look down'); await L(() => { window.lowWater.g.d.n = 10; }); await act('Reach for'); await p.waitForTimeout(100); assert.match(await txt(), /LINDQVIST/); await press('Pocket');
await go('passage', 0, 3); await act('loose board'); assert.match(await txt(), /OKAFOR/); await press('Pocket');
await go('darkroom', 1, 1); await act('lamp off'); await act('glowing'); await press('Put it back');
await go('post', 1, 1); await act('Write a letter'); await press(/The keeper/);
await go('kitchen', 1, 1); await go('nursery', 2, 1); await L(() => { const l = window.lowWater; l.g.openLink(1, 1, 1); l.arrive({ c: 2, r: 1 }); }); await p.waitForTimeout(3800); assert.match(await txt(), /VELL/); await press('Pocket');
await L(() => { const g = window.lowWater.g; g.s.fast = 1; window.lowWater.arrive({ c: 2, r: 1 }); }); await p.keyboard.press('KeyM'); await press(/Set the Nursery/);
// drown, and find the reply in the morning
await L(() => { const l = window.lowWater; l.g.d.n = 60; l.arrive({ c: 2, r: 1 }); }); await p.waitForTimeout(900); await shot('drowned'); await press('Row out again'); await p.waitForFunction(() => window.lowWater.player.on);
assert(await L(() => window.lowWater.g.cell(2, 1)?.id === 'nursery')); await act('Pick up the post'); await press('Put it back'); await p.waitForTimeout(250); assert.match(await txt(), /SAYRE/); await press('Pocket');
} else {
await L(async () => { const { TALLIES } = await import('/src/data.js'); TALLIES.forEach(t => window.lowWater.g.tally(t)); });
// the lamp
await go('landing', 2, 0); await L(() => { const l = window.lowWater; l.g.d.oil = 2; l.g.d.at = { c: 2, r: 6, zone: 'house' }; l.world.refresh(); l.player.put(0, -62.5, 0, -.1); }); await p.waitForTimeout(400); await shot('lamp');
await act('Set the lamp'); await press('Fill it'); await act('Set the lamp'); await dial('Flashes', 3); await dial('Colour', 2); await dial('Seconds', 3); await press('Fill it'); await p.waitForTimeout(3000); await shot('lit'); await p.waitForTimeout(2200); await press('The end'); await p.getByRole('button', { name: 'Look out' }).click({ timeout: 12000 }); await p.waitForTimeout(600);
// down the stair, the register, the sea door
await L(() => { const l = window.lowWater; l.g.d.at = { c: 2, r: 0, zone: 'house' }; l.g.d.n = 0; l.world.refresh(); l.player.put(-3, 3, -.8, -.4); }); await p.waitForTimeout(300); await shot('stair'); await act('Go down'); await p.waitForFunction(() => window.lowWater.g.d.at.zone === 'deep' && window.lowWater.player.on); await p.waitForTimeout(500); await shot('register');
await act('Try the sea door'); assert(!await L(() => window.lowWater.g.s.sea)); await act('Open the register'); await p.fill('#firstName', 'Prowse'); await press('Write it'); assert(!await L(() => window.lowWater.g.s.named)); await p.fill('#firstName', 'Marl'); await press('Write it'); await p.waitForTimeout(300); await act('Try the sea door'); assert(await L(() => window.lowWater.g.s.sea)); await p.waitForTimeout(5000);
await L(() => window.lowWater.player.put(500, -3.4, 0)); await p.waitForTimeout(200); await shot('seadoor'); await p.keyboard.down('KeyW'); await p.waitForFunction(() => window.lowWater.g.d.at.zone === 'road', null, { timeout: 20000 }); await p.waitForTimeout(1500); await p.keyboard.up('KeyW'); await shot('road');
// both endings, and the last window
const road = re => L(re => { const l = window.lowWater, a = l.world.road.acts.find(a => new RegExp(re).test(typeof a.label === 'function' ? a.label() || '' : a.label)); a.run(); }, re);
await road('^Your chart'); await press('Letter in'); await p.fill('#signName', 'Tester'); await press('Sign it'); await p.waitForTimeout(900); await shot('end'); await press('Walk back'); await road('^Knock$'); assert(!await L(() => window.lowWater.g.s.home));
await L(async () => { const { NAMED } = await import('/src/data.js'), g = window.lowWater.g; NAMED.forEach(i => g.s.drawn[i] = 1); window.lowWater.world.rebuildRoad(); window.lowWater.world.refresh(); }); await L(() => window.lowWater.player.put(500, -60, 0)); await p.waitForTimeout(300); await shot('home'); await road('^Knock$'); await p.waitForTimeout(150); assert.match(await txt(), /curtains right/); await press('Put it back');
await road('^Your chart'); await press('Close the outline'); await p.waitForTimeout(900); await press('Row out again'); await p.waitForFunction(() => window.lowWater.player.on && window.lowWater.g.d.at.zone === 'house');
}
assert.deepEqual(errs, []); await done(); console.log(`playthrough ${part} ok`);
