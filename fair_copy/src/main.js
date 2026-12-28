// Ties it together: what happens when you touch something, and how a day begins and ends.
import { Game, DC, DR } from './rules.js';
import { ROOMS, SURVEYORS, TALLIES, DOCS, MAIL, ENDINGS, NAMED, THING, UPGRADES, effectText } from './data.js';
import { World, place, DEEP_X } from './world.js';
import { TX, PLOT, STATUES } from './rooms.js';
import { Player } from './player.js';
import * as U from './ui.js'; import * as A from './audio.js';
const { $, el, btn, say } = U;

const KEY = 'fair-copy-save-1', SET = 'fair-copy-settings', store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const cfg = { sens: 1, vol: .7, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...JSON.parse(store.get(SET) || '{}') };
const world = new World($('view')); let g, playing = false, busy = false, target = null;
const save = () => g && store.set(KEY, g.dump());
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ save: g ? g.dump() : null }));

const player = new Player(world, $('view'), {
  key(e) { if (U.isOpen()) { U.key(e); return; } if (!playing || busy) return;
    if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') use(); else if (e.code === 'KeyM' || e.code === 'Tab') open(() => U.map(g, mapAct)); else if (e.code === 'KeyN' || e.code === 'KeyJ') open(() => U.book(g)); else if (e.code === 'KeyP' || e.code === 'Escape') menu(); },
  use, unlocked() { if (!U.isOpen() && playing && !busy) menu(); },
  stick(m) { const s = $('stick'); s.hidden = !m; if (m) { s.style.left = m.x + 'px'; s.style.top = m.y + 'px'; s.firstElementChild.style.transform = `translate(${m.dx * 40}px,${m.dy * 40}px)`; } },
});
function use() { if (!playing || busy || U.isOpen()) return; target = world.pick(); if (target) target.src.run(); }
function open(fn) { player.on = false; player.free(); fn(); }
// after any sheet closes, hand the controls back
new MutationObserver(() => { if ($('layer').hidden && playing && !busy) { player.on = true; player.lock(); told(); save(); } }).observe($('layer'), { attributes: true, attributeFilter: ['hidden'] });
const doc = (id, extra) => { const fresh = g.read(id); A.play('paper'); open(() => U.doc(id, null, extra)); return fresh; };
const thing = (t, n) => t === 'ink' ? `${n} ink` : `${n} ${THING[t][n === 1 ? 0 : 1]}`;
function told(why) { // whatever has just been gained or lost, said once
  const by = {}; for (const [t, n] of g.log.splice(0)) by[t] = (by[t] || 0) + n; const up = Object.entries(by).filter(([, n]) => n > 0), dn = Object.entries(by).filter(([, n]) => n < 0);
  if (up.length || dn.length) say((why ? why + ': ' : '') + [...up.map(([t, n]) => '+' + thing(t, n)), ...dn.map(([t, n]) => '−' + thing(t, -n))].join(', ')); U.hud(g); }
const gain = id => { const s = SURVEYORS.find(x => x.id === id); g.log.length = 0; A.play('tally'); save(); open(() => U.sheet('A brass tally', [el('p', { className: 'doc', textContent: `Stamped ${s.name.toUpperCase()}, ${s.year}. On the back, scratched small:\n\n“${s.back}”` }), el('p', { textContent: 'With it, a phial of fast ink and a punch card. A room set in fast ink stays where it is for good. Punch cards go in a terminal.' }), el('p', { className: 'small', textContent: 'To set a room, stand in it and open the plan.' }), el('div', { className: 'row' }, btn('Pocket it', U.close, true))])); };

const api = {
  say: t => say(t), doc,
  take(cell, i) { const t = g.take(cell, i); A.play({ coin: 'coin', food: 'eat', meal: 'eat', card: 'print' }[t] || 'take'); told(); save(); const S = g.s, first = (k, m) => { if (t === k && !S['t_' + k]) { S['t_' + k] = 1; say(m); } }; first('oil', 'One flask is one try at the lamp.'); first('blot', 'A blotter swaps the rooms behind a door for different ones.'); first('card', 'Punch cards buy permanent improvements at a terminal.'); first('spade', 'There’s soft ground outside.'); first('coin', 'Some of the rooms are shops.'); },
  found(id) { if (g.tally(id)) gain(id); },
  doorLabel(c, r, d) { const x = g.door(c, r, d); if (x.type === 'exit') return x.open ? null : g.cell(c, r).id === 'hall' ? 'Open the front door' : 'Open the garden door'; if (x.type === 'blank') return x.locked ? (g.d.keys ? 'Unlock the door (1 key)' : 'Locked. You have no keys') : 'Open the door'; if (x.type === 'wall') return 'Try the door'; return x.open ? null : 'Open the door'; },
  door(c, r, d) { const x = g.door(c, r, d);
    if (x.type === 'wall') { A.play('no'); say(`Plaster. The ${ROOMS[g.cell(c + DC[d], r + DR[d]).id].name} has no door on this side.`); return; }
    if (x.type === 'link' || x.type === 'exit') { g.openLink(c, r, d); A.play('door'); world.refresh(); save(); return; }
    if (x.locked) { if (!g.unlock(c, r, d)) { A.play('no'); say('Locked, and you’re out of keys.'); return; } A.play('unlock'); told('Unlocked'); }
    A.play('paper'); open(() => U.draft(g, c, r, d, { blot() { A.play('paper'); U.hud(g); }, place(nc, nr) { const n = ROOMS[g.cell(nc, nr).id].name; A.play('door'); setTimeout(() => A.play('pen'), 250); world.addRoom(nc, nr, { d }); world.refresh(); told(n); save(); } })); },
  lodgeDoor() { g.d.open.lodge = 1; A.play('door'); save(); },
  behind: () => world.side(),
  bolt(id) { if (!world.side()) { A.play('no'); say('Bolted, on the other side.'); return; } g.s.gates[id] = 1; A.play('unlock'); say('The bolt slides back. It’ll stay that way.'); save(); },
  statue(i) { const done = g.turnStatue(i); A.play('stone'); if (done) { setTimeout(() => { A.play('tally'); say('All four are facing the house again. Something rattles out of the last plinth.'); told(); }, 1500); } save(); },
  dig(i) { if (!g.d.spade) { say('Soft, and turned over not long ago. You’d want a spade.'); return; } const t = g.dig(i); if (t) { A.play('dig'); setTimeout(() => { A.play('take'); told('Dug up'); }, 800); save(); } },
  apple(i) { if (g.pickApple(i)) { A.play('eat'); told('Windfall'); save(); } },
  dovecote() { A.play('doves'); open(() => U.dovecote(g, { feel(c, r) { A.play('doves'); return g.dove(c, r); }, found() { gain('lindqvist'); } })); },
  lodgeGate() { const D = [...'0123456789']; open(() => U.dials('The lodge gate', 'Four brass dials', ['First', 'Second', 'Third', 'Fourth'].map(n => [n, D, 0]), 'Try the latch', v => { if (g.gate(v.map(Number))) { A.play('unlock'); say('Nobody’s missing. The gate swings open, and it’ll be open tomorrow.'); told(); save(); } else { A.play('no'); say('The count’s off. The latch stays down.'); } })); },
  plot() { if (g.d.lodge) return; open(() => U.plot(g, id => { if (!g.drawLodge(id)) return; A.play('door'); setTimeout(() => A.play('pen'), 200); world.addLodge(true); world.refresh(); told(ROOMS[id].name); save(); })); },
  shop(id) { A.play('ting'); open(() => U.shop(g, id, t => { A.play('coin'); if (t === 'food' || t === 'meal') A.play('eat'); g.log.length = 0; U.hud(g); save(); })); },
  bell() { A.play('ting'); say('Ting. Nobody comes.'); }, tune() { A.play('tune'); },
  terminal() { A.play('print'); open(() => U.terminal(g, { begun() { A.play('print'); save(); }, done(id) { A.play('tally'); g.log.length = 0; U.hud(g); save(); say(UPGRADES.find(u => u[0] === id)[1] + ': installed.'); } })); },
  climb() { travel({ zone: 'lamp' }, () => player.put(TX[0] - 1.5, TX[1] + 2.4, -.55, -.05), () => { if (!g.s.sawLamp) { g.s.sawLamp = 1; title('The Lamp House', 'Glass all the way round. You can see the whole valley, and all of it’s empty.'); } }); },
  descend() { const [c, r] = [5, 4]; travel({ zone: 'house', c, r }, () => spawn()); },
  down() { if (!g.s.lit) { A.play('no'); say('Locked. There’s a draught under it, and it smells of coal smoke and baking.'); return; } travel({ zone: 'deep' }, () => player.put(DEEP_X - .3, 2.2, 0), () => { if (!g.s.docs.register) say('The stair goes on further than the house does.'); }); },
  up() { travel({ zone: 'house', c: 3, r: 0 }, () => player.put(-2.4, -1.6, -Math.PI / 2 - .6)); },
  post() { const id = g.d.post; if (!id) return; g.d.post = null; const m = world.here.sub.post; if (m) m.visible = false; A.play('paper'); g.read(id); open(() => U.doc(id, id === 're_keeper' ? () => { if (g.tally('sayre')) setTimeout(() => gain('sayre'), 60); } : null)); },
  mail() { if (g.d.used.mail) { say('One a day. That’s all the box will take.'); return; } open(() => U.sheet('Write a letter', [el('p', { textContent: 'There’s a card of addresses, and room for one letter a day.' }), el('ul', { className: 'list' }, MAIL.map(([id, who, what]) => el('li', {}, el('button', { on: { click: () => { g.mail(id); A.play('paper'); U.close(); say('Posted. Look on the mat in the Entrance Hall tomorrow.'); } } }, who, el('br'), el('small', { style: 'float:none', textContent: what }))))), el('div', { className: 'row', style: 'margin-top:14px' }, btn('Not today', U.close))])); },
  ring(n) { A.play(n); world.here['sw' + n] = world.now; if (g.ring(n)) { busy = true; setTimeout(() => { busy = false; say('Something drops out of the great bell.'); gain('abney'); }, 2600); } },
  wheels() { if (g.s.tallies.kadar) return; const L = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']; open(() => U.dials('The cabinet', 'Four letter wheels', ['First', 'Second', 'Third', 'Fourth'].map(n => [n, L, 0]), 'Try the handle', v => { if (g.cabinet(v.join(''))) { A.play('unlock'); gain('kadar'); } else { A.play('no'); say('It doesn’t give.'); } })); },
  clock() { const H = Array.from({ length: 12 }, (_, i) => String(i || 12)), M = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0')), [h, m] = g.d.hands || (g.s.tallies.pugh ? [4, 10] : [9, 30]); open(() => U.dials('The long-case clock', 'It isn’t going', [['Hour', H, h % 12], ['Minute', M, m / 5]], 'Let go of the hands', v => { g.d.hands = [+v[0], +v[1]]; if (g.setClock(+v[0], +v[1])) { A.play('little'); gain('pugh'); say('One tick. The case door swings open.'); } else { A.play('no'); say('It keeps its silence.'); } })); },
  dark() { const c = g.here; c.dark = !c.dark; world.dark(c.dark); A.play('unlock'); save(); },
  lamp() { if (g.s.lit) { say('Four, green, and fifteen seconds round. You could watch it all night.'); return; } if (!g.d.oil) { open(() => U.sheet('The lamp', [el('p', { textContent: 'The reservoir is dry. It takes one flask of lamp oil, and you’d have to bring one up with you. An Oil Store or an Ironmonger would be the place to look.' }), el('p', { textContent: 'There are three brass dials: flashes, colour, and seconds. None of them is labelled with the right answer.' }), el('div', { className: 'row' }, btn('Go and look', U.close, true))])); return; }
    open(() => U.dials('The lamp', `${g.d.oil} ${g.d.oil > 1 ? 'flasks' : 'flask'} of oil`, [['Flashes', ['1', '2', '3', '4', '5', '6'], 0], ['Colour', ['white', 'red', 'green', 'blue'], 0, 1], ['Seconds', ['5', '10', '12', '15', '20', '30'], 0]], 'Fill it and strike a light', v => { const q = g.light(+v[0], v[1], +v[2]); U.hud(g); if (q === 'wrong') { A.play('no'); say('It burns for a minute, smokes, and goes out. That isn’t Carrow’s light, and that was the flask.'); } else if (q === 'right') litScene(); }, 'A wrong setting wastes the flask.')); },
  register() { g.read('register'); const rows = SURVEYORS.map((s, i) => { const on = i ? g.s.tallies[s.id] : g.s.named; return el('li', { className: on ? 'in' : '' }, i ? (on ? s.name : '. . . . . .') : on ? 'H. Marl' : '(scratched out)', el('span', { textContent: `${s.year}${on ? ', on the hook' : ''}` })); });
    if (g.s.endings.letter) rows.push(el('li', { className: 'in' }, g.s.name || 'You', el('span', { textContent: '1931' })));
    const inp = el('input', { type: 'text', id: 'firstName', maxLength: 24, placeholder: 'Who was the first?', autocomplete: 'off', ariaLabel: 'The first surveyor’s name' }); const put = () => { if (!inp.value.trim()) return; if (g.nameFirst(inp.value)) { A.play('great'); U.close(); say('The ink takes. Behind you, something heavy shifts its weight.'); setTimeout(() => world.load(g, api), 50); } else { A.play('no'); inp.value = ''; inp.placeholder = 'The ink won’t take. Not that name'; } };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') put(); if (e.key === 'Escape') U.close(); });
    open(() => U.sheet('The register', [el('p', { className: 'doc', textContent: DOCS.register.body }), el('ul', { className: 'reg' }, rows), g.s.named ? null : el('div', { className: 'row', style: 'flex-wrap:nowrap;margin-bottom:14px' }, inp, btn('Write it', put)), el('div', { className: 'row' }, btn('Close the book', U.close, true))])); },
  greatDoor() { if (g.s.great) return; if (g.tryGreat()) { A.play('great_door'); world.openGreat(true); say('Eight names. The door knows who is asking.'); save(); } else { A.play('no'); const n = TALLIES.length - g.tallyCount; say(n ? `It doesn’t move. ${n === 1 ? 'One hook is' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n]} hooks are`} still empty.` : 'It moves an inch, and stops. The first line of the register is still blank.'); } },
  board() { g.read('board'); open(() => U.sheet(DOCS.board.title, [el('p', { className: 'doc', textContent: DOCS.board.body }), el('div', { className: 'row' }, btn('Letter in the streets', () => { U.close(); sign(); }, true), btn('Close the outline', () => { U.close(); ending('file'); }), btn('Leave it for now', U.close))])); },
  prowse() { if (!g.allDrawn) { const n = NAMED.filter(i => !g.s.drawn[i]).length; say(`Nobody answers. ${n === 1 ? 'One house' : n + ' houses'} along the road ${n === 1 ? 'is' : 'are'} still dark.`); A.play('knock'); return; } A.play('knock'); g.s.home = true; g.read('prowse'); setTimeout(() => ['great', 'little', 'middle', 'great'].forEach((b, i) => setTimeout(() => A.play(b), i * 1100)), 1500); open(() => U.doc('prowse')); },
};
const mapAct = { fix() { const n = ROOMS[g.here.id].name; if (g.fix()) { A.play('pen'); U.close(); say(`The ${n} is set. It’ll be here every morning.`); } }, endDay() { U.close(); endDay(false); } };

const wait = ms => new Promise(r => setTimeout(r, ms));
async function veil(kids = []) { $('veilText').replaceChildren(...kids); $('veil').classList.add('on'); await wait(650); }
const press = (t, main = true) => { let b; const p = new Promise(r => { b = btn(t, () => r(), main); }); return [b, p]; };
async function travel(at, put, then) { if (busy) return; busy = true; player.on = false; await veil(); const spent = g.tired; g.enter(at); if (spent && at.zone === 'house') { busy = false; endDay(true); return; } world.refresh(); put(); $('veil').classList.remove('on'); busy = false; player.on = true; told(); air(); save(); then?.(); }

let shown = 0;
const air = () => A.air({ out: 1, lamp: .8, road: .7 }[g.d.at.zone] || 0);
function title(a, b, ms = 3200) { const w = $('where'); w.replaceChildren(a, b ? el('small', { textContent: b }) : ''); w.classList.add('on'); clearTimeout(shown); shown = setTimeout(() => w.classList.remove('on'), ms); }
function arrive(at) { const spent = g.tired, ev = g.enter(at); world.refresh(); save(); air();
  if (at.zone === 'out') { if (!g.s.sawOut) { g.s.sawOut = 1; title('The grounds', 'Bigger than they looked from the road.', 4200); } told(); } else { const room = ROOMS[g.here.id]; title(room.name, ev.includes('new') && room.rar ? room.blurb : '', ev.includes('new') ? 3600 : 1800); told(room.name); }
  if (ev.includes('neighbours')) setTimeout(() => { if (g.s.tallies.vell) return; A.play('knock'); say('Three knocks on the wall. A voice says good evening, and another voice says good evening back.'); busy = true; player.on = false; setTimeout(() => { busy = false; if (g.tally('vell')) gain('vell'); }, 2400); }, 700);
  if (ev.includes('tired')) { if (spent) endDay(true); else say('That was your last step. Look round as long as you like, but the next doorway ends the day.'); } else if (g.d.steps <= 8 && !g.d.warned) { g.d.warned = 1; say('Your legs are going. A bed or a bite to eat would help.'); } }

async function endDay(tired) { if (busy) return; busy = true; player.on = false; player.free(); playing = false; A.play('dusk'); const d = g.d, cells = Object.values(d.grid), drawn = cells.length - 1 - g.s.fixed.length, top = Math.max(...Object.entries(d.grid).filter(([, x]) => x.seen).map(([k]) => +k.split(',')[1] + 1), 1);
  const [b, p] = press('Start the next day'); const line = g.s.lit ? 'The lamp goes on turning. The plan is blank again.' : g.s.mail ? 'The ink fades off the paper. Your letter goes out on the evening cart.' : ['The ink fades off the paper, room by room. You keep what you learned.', 'Walls go first, then doors, then the names of things. Your notebook keeps its ink.', 'By dark the house is white to the rafters.'][g.s.day % 3];
  await veil([el('h2', { textContent: tired ? 'Worn out' : 'An early night' }), el('p', { textContent: line }), el('dl', {}, el('div', {}, el('dd', { textContent: drawn }), el('dt', { textContent: 'rooms drawn' })), el('div', {}, el('dd', { textContent: top }), el('dt', { textContent: 'furthest row' })), el('div', {}, el('dd', { textContent: g.tallyCount || Object.keys(g.s.docs).length }), el('dt', { textContent: g.tallyCount ? 'tallies' : 'papers read' }))), b]); b.focus();
  g.newDay(); save(); await p; begin(); }
function begin() { U.hud.last = null; g.log.length = 0; world.load(g, api); spawn(); world.refresh();
  $('title').hidden = true; $('hud').hidden = false; $('veil').classList.remove('on'); playing = true; busy = false; player.on = true; U.hud(g); air();
  if (g.d.at.zone === 'out' && !g.d.crossed) { if (g.s.day === 1) title('Carrow House', 'Seven rooms across, six deep, and nothing in any of them.', 4600); else title(`Day ${g.s.day}`, '', 2200); if (g.d.post) setTimeout(() => say('There’s post on the mat inside.'), 1200); } }
function spawn() { const z = g.d.at.zone; if (z === 'out') { player.put(g.d.crossed ? 0 : 1.4, g.d.crossed ? 11 : 30.5, g.d.crossed ? 0 : .04, .06); return; } if (z === 'deep' || z === 'road') { g.d.at = { zone: 'deep' }; player.put(DEEP_X - .3, 2.2, 0); return; } if (z === 'lamp') { player.put(TX[0] - 1.5, TX[1] + 2.4, -.55); return; } if (z === 'lodge') { player.put(PLOT[0], PLOT[1] + 3.6, 0); return; }
  const v = world.here, D = [[0, -1], [1, 0], [0, 1], [-1, 0]], l = v.leaves.find(l => g.d.open[l.e]) || v.leaves[0], q = D[l.d]; player.put(v.pos[0] + q[0] * 3.6, v.pos[2] + q[1] * 3.6, Math.atan2(q[0], q[1])); }

async function litScene() { busy = true; player.on = false; player.free(); A.play('lamp'); save(); world.load(g, api); const E = ENDINGS.lamp; await wait(4200);
  const [b, p] = press('The end'); await veil([el('h2', { textContent: E[0] }), el('p', { textContent: E[1] }), el('p', { textContent: E[2] }), b]); b.focus(); await p; b.remove();
  $('veilText').replaceChildren(el('h2', { textContent: 'Fair Copy' }), el('p', { textContent: 'Survey complete in ' + (g.s.day === 1 ? 'one day' : g.s.day + ' days') + '.' })); await wait(2600); A.play('knock');
  const [b2, p2] = press('Look down into the valley'); $('veilText').append(el('p', { textContent: 'Somewhere below you, under the stairs in the Entrance Hall, a door has come unlocked.' })); await wait(2600); $('veilText').append(el('p', { textContent: 'You were sent to one house in an empty valley. So why can you smell other people’s suppers?' })); await wait(1800); $('veilText').append(b2); b2.focus(); await p2;
  g.gain('steps', 30); g.log.length = 0; busy = false; player.on = true; playing = true; $('veil').classList.remove('on'); world.refresh(); U.hud(g); save(); say('You could walk all night. +30 steps'); }
function sign() { const inp = el('input', { type: 'text', id: 'signName', maxLength: 28, placeholder: 'Your name', autocomplete: 'off', ariaLabel: 'Your name' }), go = () => { g.s.name = inp.value.trim() || 'A surveyor'; U.close(); ending('letter'); }; inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') go(); }); setTimeout(() => open(() => { U.sheet('The ninth line', [el('p', { textContent: 'You letter in four streets and twenty-four doors. Then you turn to the register, and it’s open at the next blank line.' }), inp, el('div', { className: 'row', style: 'margin-top:14px' }, btn('Sign it', go, true))]); inp.focus(); }), 30); }
async function ending(k) { await wait(40); busy = true; player.on = false; player.free(); g.s.endings[k] = g.s.day; A.play(k === 'file' ? 'dusk' : 'tally'); save(); const E = ENDINGS[k], [b, p] = press(k === 'file' ? 'Start the next day' : 'Walk back up the road');
  await veil([el('h2', { textContent: E[0] }), el('p', { textContent: E[1] }), el('p', { textContent: E[2] }), k === 'letter' && !g.s.home ? el('p', { textContent: g.allDrawn ? 'At the end of the road, somebody has put a light in the last window.' : 'A few of the windows are still dark. You know how to fix that.' }) : null, b].filter(Boolean)); b.focus(); await p;
  if (k === 'file') { g.newDay(); save(); begin(); } else { world.rebuildRoad(); world.refresh(); busy = false; player.on = true; $('veil').classList.remove('on'); U.hud(g); } }

const HOW = () => el('div', {}, el('p', { textContent: 'The house is seven rooms across and six deep, and every door in it opens on nothing until you choose what’s there. You’ll be dealt three rooms. Pick one, turn it to suit, and walk in. Somewhere on the roof is a lamp that needs lighting.' }), el('p', { textContent: 'You have 50 steps a day. Every doorway takes one, and nothing else does, so take your time over a puzzle. Beds and food give steps back. When they run out the day is over, the plan fades, and you start again with your notebook.' }),
  el('p', { textContent: 'Each room can be drawn once a day unless it says otherwise. Rooms with windows or a door to the grounds only fit along the outside walls. Ink pays for the better rooms, keys open locked doors, coins buy things in shops, and blotters swap the rooms you’re dealt. Puzzle answers never change, so write things down.' }),
  el('p', {}, el('b', { textContent: 'What can I read? ' }), 'Anything with a ', el('span', { textContent: 'magenta', style: 'color:var(--mag);font-weight:700' }), ' ribbon, seal or tab. Books and papers without one are only furniture.'),
  el('p', { className: 'small', textContent: player.touch ? 'Left thumb walks, right thumb looks. Tap to use whatever the dot is on.' : 'WASD to walk, mouse to look, click or E to use, Shift to hurry. M for the plan, N for the notebook, P for the menu. If the mouse isn’t captured, hold and drag to look.' }));
const good = s => s?.v === 2 && s.d?.grid && s.d.at && Object.values(s.d.grid).every(c => ROOMS[c.id]) && (!s.d.lodge || ROOMS[s.d.lodge.id]);
function menu() { const rng = (id, v, a, b, s, f) => { const i = el('input', { type: 'range', id, min: a, max: b, step: s }); i.value = v; i.addEventListener('input', () => { f(+i.value); store.set(SET, JSON.stringify(cfg)); }); return i; }, calm = el('input', { type: 'checkbox', id: 'calm', checked: cfg.calm }); calm.addEventListener('change', () => { cfg.calm = world.calm = calm.checked; store.set(SET, JSON.stringify(cfg)); });
  const code = el('textarea', { id: 'code', rows: 2, placeholder: 'Paste a save here to load it', ariaLabel: 'Save code' }); code.addEventListener('keydown', e => e.stopPropagation()); const msg = el('p', { className: 'small' });
  open(() => U.sheet('Menu', [HOW(), el('div', { className: 'set' }, el('label', { htmlFor: 'sens', textContent: 'Look speed' }), rng('sens', cfg.sens, .3, 2.5, .1, v => { cfg.sens = player.sens = v; }), el('label', { htmlFor: 'vol', textContent: 'Volume' }), rng('vol', cfg.vol, 0, 1, .05, v => { cfg.vol = v; A.volume(v); }), el('label', { htmlFor: 'calm', textContent: 'Less motion' }), calm), el('div', { className: 'row' }, btn(playing ? 'Back to the house' : 'Back', U.close, true)),
    g ? [el('h3', { textContent: 'Your save' }), el('p', { className: 'small', textContent: 'It’s kept in this browser. Copy the code to move it to another one.' }), code, el('div', { className: 'row', style: 'margin-top:8px' }, btn('Show my save code', () => { code.value = btoa(unescape(encodeURIComponent(g.dump()))); code.select(); navigator.clipboard?.writeText(code.value).then(() => { msg.textContent = 'Copied.'; }, () => { msg.textContent = 'Select it and copy it.'; }); }), btn('Load this code', () => { try { const s = JSON.parse(decodeURIComponent(escape(atob(code.value.trim())))); if (!good(s)) throw 0; g = new Game(s); save(); U.close(); begin(); } catch { msg.textContent = 'That isn’t a Fair Copy save.'; } }), wipeBtn()), msg] : null])); }
function wipeBtn() { let sure = false; const b = btn('Start over', () => { if (!sure) { sure = true; b.textContent = 'Erase everything? Press again'; return; } store.del(KEY); g = new Game(); save(); U.close(); begin(); }); return b; }

$('bMap').onclick = () => playing && !busy && open(() => U.map(g, mapAct)); $('bBook').onclick = () => playing && !busy && open(() => U.book(g)); $('bMenu').onclick = () => playing && !busy && menu();
$('how').onclick = () => open(() => U.sheet('How to play', [HOW(), el('div', { className: 'row' }, btn('Right', U.close, true))]));
$('go').onclick = async () => { A.start(); A.volume(cfg.vol); if (busy) return; busy = true; player.lock(); await veil(); begin(); };

addEventListener('resize', () => world.size()); world.size(); world.calm = cfg.calm; player.sens = cfg.sens;
let last = 0, slow = 0, T = 0;
function frame(ms) { const dt = Math.min(.05, (ms - last) / 1000 || .016), raw = ms - last; last = ms; T += dt;
  if (world.titling) { const c = world.cam, a = world.calm ? 0 : Math.sin(T * .1), tall = innerWidth < innerHeight; c.position.set((tall ? 12 : -10) + a * 4, tall ? 13 : 15, tall ? 58 : 46); c.lookAt((tall ? 14 : -4) + a * 2, tall ? 1 : -3, -8); }
  else if (g) { player.step(dt); if (playing && !busy && !U.isOpen()) { const at = world.where(player.x, player.z), now = g.d.at;
      if (at && at.zone !== 'lamp' && (at.zone !== now.zone || at.c !== now.c || at.r !== now.r)) { if (at.zone === 'deep' || at.zone === 'road') { g.d.at = at; world.refresh(); air(); if (at.zone === 'road' && !g.s.sawRoad) { g.s.sawRoad = 1; title('Carrow', 'Not on any map since 1898.', 5000); } } else arrive(at); } }
    target = !playing || busy || U.isOpen() ? null : world.pick(); const p = $('prompt'); if (target && p._t !== target.text) { p._t = target.text; p.replaceChildren(target.text, el('small', { textContent: player.touch ? 'tap' : 'E' })); } p.classList.toggle('on', !!target); $('dot').classList.toggle('on', !!target); }
  world.frame(T, dt);
  if (raw > 34 && raw < 400) slow++; else slow = Math.max(0, slow - .4); if (slow > 50 && world.ratio > .7) { world.ratio = Math.max(.7, world.ratio * .8); world.size(); slow = 0; } // keep it smooth on slow machines
  requestAnimationFrame(frame); }

async function boot(data) { try { await Promise.race([Promise.all(['16px "Libre Caslon Text"', 'italic 16px "Libre Caslon Text"', '16px "Libre Caslon Display"'].map(f => document.fonts.load(f))), wait(2500)]); } catch {}
  const s = data?.save || store.get(KEY); let was = null; try { was = s && JSON.parse(s); if (!good(was)) was = null; } catch {} g = new Game(was); world.title(g, api); $('go').textContent = was ? `Go back, day ${g.s.day}` : 'Go up to the house'; $('load').textContent = was ? (g.s.lit ? 'The lamp is lit.' : `${Object.keys(g.s.docs).length} papers in your notebook.`) : ''; requestAnimationFrame(frame); }
if (hot?.ready) hot.ready(d => boot(d)); else boot(hot?.data);
window.fairCopy = { get g() { return g; }, set g(v) { g = v; }, world, player, api, begin, Game, arrive, ui: U };
