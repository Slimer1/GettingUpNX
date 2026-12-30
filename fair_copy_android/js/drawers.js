// Drawers that open. Certain rooms have a piece of furniture whose drawers really work: one holds something, the rest hold what drawers hold.
import { S, WOOD, BRASS } from '../../fair_copy/src/furniture.js'; import { DOCS, ROOMS } from '../../fair_copy/src/data.js'; import { World } from '../../fair_copy/src/world.js'; import * as U from '../../fair_copy/src/ui.js'; import * as A from '../../fair_copy/src/audio.js';
const NOTES = { // room: which piece, what it's called, what it says
  bedroom: ['dresser', 'Copy-book, a child’s', `HOUSES IN ONE LINE. By Edda.

It’s easy once you know. Go to each corner and count how many lines meet there. If it’s two or four you can go in and come out again. If it’s three you’ll get stuck in it, or you’ve got to have started there.

Our house has only two corners with three. So you start at one and you finish at the other. Papa says that’s cheating but it isn’t, it’s counting.`],
  breakfast: ['sideboard', 'Painter’s estimate', `FRONT DOORS, CARROW. One coat, best oil.

Market Street, four doors, blue.
Chapel Row, two doors, green.
Kiln Lane, three doors, red.
High Walk, three doors, white.

(In pencil) “Doors, or posts? You’ve written the same numbers for both.”
“It’s the same numbers, that’s the idea.   E. P.”`],
  dining: ['sideboard', 'Place cards, held with a pin', `Pell, number four. Next to number five, please, on the same side of the wall as they are at home.

They’ve had a door between them for thirty years. Put a room between them and nobody will say a word all evening. A kitchen likes to hear children through the wall.`],
  cardroom: ['sideboard', 'An I.O.U.', `Owed to the gentleman in the frame: SIX.

He doesn’t play cards, he doesn’t give change, and he won’t take five. He’s hung among all those other people looking surprised, and he’s the only one with his hand out.`],
  study: ['carddesk', 'Kadar’s blotter', `The writing is backwards. Held up to a mirror, it says:

“They keep asking me for a word. I tell them it’s four hills. I only ever wanted what each of them begins with.

“It’s not the order they stand in. It’s the order you’d climb them, if you were sensible and began with the smallest.”`],
  surveyor: ['desk', 'A form, returned', `GENERAL SURVEY, PERSONNEL. Name of officer responsible for Carrow, 1898.

The box has been cut out with a knife. The clerk has written beside it: “Why the mystery? He signs all his letters. The new surveyor will have had one before they were through the front door.”`],
  telegraph: ['desk', 'Pad of message forms', `The top sheet is blank, but somebody pressed hard on the one above.

“. . . CLOCK STOPPED WITH IT STOP . . .”

And under that, in the operator’s own hand: “Same minute, to the tick. The other half of this went to the Post Room and I don’t suppose anybody’s read it.”`],
  writing: ['desk', 'A draft, much crossed out', `Dear Miss Prowse,

I’m the third to be sent. I’m told the coach takes letters. I’m told a good many things. The Office answers by return and says nothing.

So I’m writing to you, at the house, though I’m sitting in it. If anybody knows what the rest of us did in place of filing, it will be you.

C. Sayre

(Along the bottom) “She wrote back. It was on the mat the next morning.”`],
  morning: ['desk', 'Sketch from the front court', `“Garret all wrong again. I keep putting it over the middle because that’s where one would put it.

“It’s to the RIGHT of the middle as you stand on the front court. And it’s further back than it looks. I had to walk right round to the side before I believed it.”`],
  gatehouse: ['desk', 'Gatekeeper’s night sheet', `CHIMNEYS. STONES. YEWS. BENCHES. In that order, or the latch sulks.

New man, please note. Out of doors only. I have had him in the hallways counting seats.

A chimney is one chimney, however many pots. And the yews are the clipped ones by the front, not every green thing you see.`],
  maproom: ['plandrawers', 'Back of sheet 117', `“Lent to J. Okafor. Came back with nothing on it.”

Then, in another pen: “It has got something on it. I left it by the lamp, and when I blew the lamp out I could see where he’d been drawing. He’s done a better one on a wall somewhere. He’d want a room with no windows.”`],
  drafting: ['plandrawers', 'Garden elevations, four sheets', `Four statues, one to each side of the house. In the drawings they’re all looking in at it.

A note is clipped to the last: “Not how I found them. Somebody has put their backs to the place. They’re on a pivot, so it can’t have been hard.”`],
  archive: ['filing', 'Shelving complaint', `To the Librarian.

You asked who has been at the gazetteers. Nobody has. One year is out of its place and it always has been. If you put it back where it belongs it won’t stay there.

I think it’s less a book than a handle.`],
  master: ['dresser', 'Letter, not sent', `“. . . and you can hear the bells from this bed. They always finish on the one they began on, the big one. In the middle it’s the small one and then the other.

“Ruth taught it to the children as a rhyme, but it’s only the day going by. Out in the morning, snow, church, and home.”`],
  records: ['filing', 'Dead letters, a list', `The Office: replies.
Mrs Pell, 4 Market Street: replies, though there’s no such street.
The coach: returned, no such route.
The keeper: replies, and the last man said hers was heavy, as if there was something in it besides paper.

One a day is all the box will take.`],
  bailiff: ['filing', 'Infestation, notice of', `“The tenant keeps forty-nine doves in a cote built to the exact plan of the house. I asked what for. The tenant says it’s so they know where they live.

“I counted up five rows and along six holes and there were two in there that would not shift. That’s under the garret, the tenant said, they’re the ones with something to look after.”`],
};
const FINDS = { banquet: ['sideboard', 'coin', 2, 'the coins', 'Two coins, in a napkin ring'], boudoir: ['dresser', 'key', 1, 'the key', 'A small key, under the drawer paper'], lodgelab: ['desk', 'ink', 1, 'the ink', 'A bottle of ink, nearly full'] };
const ODDS = ['Buttons. Every kind but a pair.', 'String, saved, in case.', 'A cork, a thimble and a dead moth.', 'Nothing. It’s been dusted, though.', 'Lavender, gone to powder.', 'Somebody’s spectacles. They make everything worse.', 'Pencils, all of them sharpened to about an inch.', 'Empty. It smells of peppermint.', 'Candle ends, sorted by size.', 'One glove.', 'Pen nibs. Hundreds of them.', 'A ruler with the first inch worn away.'];
for (const id in NOTES) DOCS['dr_' + id] = { title: NOTES[id][1], where: 'A drawer, ' + ROOMS[id].name, body: NOTES[id][2] };
export const DRAWERS = { NOTES, FINDS };
const hash = s => { let n = 11; for (let i = 0; i < s.length; i++) n = n * 31 + s.charCodeAt(i) | 0; return Math.abs(n); };
const game = () => window.fairCopy.g;
// across, up, out to the front of it, how wide and how high, colour, handle: a knob or a bar
const SLOTS = {
  dresser: [[-.3, .55, .53, .52, .2, WOOD], [.3, .55, .53, .52, .2, WOOD]],
  sideboard: [[-.45, .64, .5, .6, .17, WOOD], [.45, .64, .5, .6, .17, WOOD]],
  desk: [[-.5, .54, .79, .42, .15, WOOD], [.5, .54, .79, .42, .15, WOOD]],
  plandrawers: [[0, .72, .79, 1.5, .105, 0xa98a5c, 2], [0, .48, .79, 1.5, .105, 0xa98a5c, 2]],
  filing: [[-.54, .73, .63, .46, .31, 0x6d7b72, 1], [.54, .73, .63, .46, .31, 0x6d7b72, 1]],
};
SLOTS.carddesk = SLOTS.desk;
function drawer(b, X, id, i, [u, y, z, w, h, c, bar = 0], what) {
  const DEEP = Math.min(.42, z - .06), OUT = DEEP * .82, name = 'dr' + id + i, iron = c === 0x6d7b72, side = iron ? 0x4a5650 : 0xb79468, has = what?.[0], low = Math.min(h - .035, .13);
  b.sub(name, u, y, z, s => {
    s.box(0, 0, .014, w, h, .024, c, { jitter: .05 }); s.box(0, .012, -DEEP / 2, w - .05, .014, DEEP, side, { line: .5 }); for (const k of [-1, 1]) s.box(k * (w / 2 - .035), .026, -DEEP / 2, .018, low, DEEP, side, { line: .6 }); s.box(0, .026, -DEEP + .01, w - .09, low, .018, side, { line: .6 });
    if (bar) for (const k of bar === 2 ? [-.4, .4] : [0]) { s.box(k, h * .5, .042, .16, .025, .03, BRASS, { line: .5 }); } else s.ball(0, h * .5, .045, .026, BRASS, { line: .5 });
    if (has === 'doc') { letterIn(s, Math.min(.68, (DEEP - .06) / .36)); }
  });
  if (has && has !== 'doc') b.sub(name + 't', u, y, z, s => { const Z = -OUT * .55; if (has === 'coin') for (const [x, q, e] of [[-.05, 0, 0], [.04, .03, .4]]) s.cyl(x, .028, Z + q, .045, .014, 0xe0b04a, { seg: 12, line: .5 }); else if (has === 'key') { s.ring(-.06, .036, Z, .035, .009, BRASS, { rx: Math.PI / 2 }); s.box(.02, .03, Z, .12, .012, .014, BRASS, { line: .5 }); s.box(.065, .03, Z + .018, .014, .012, .03, BRASS, { line: .4 }); } else { s.cyl(0, .028, Z, .045, .06, 0x24375c, { seg: 10, line: .5 }); s.cyl(0, .088, Z, .02, .03, 0xb99b6a, { seg: 8, line: .5 }); } });
  const P = { name, OUT, id }, key = () => { const a = game().d.at; return `${id}:${name}:${a.c ?? ''},${a.r ?? ''}`; }, st = () => (game().d.drawers ||= {}), of = () => (st()[key()] || 0); // 0 shut, 1 open, 2 open and emptied, 3 shut and emptied
  const full = () => has && of() < 2 && !(has !== 'doc' && of() >= 2);
  (b.drawers ||= []).push(P); P.is = of;
  b.act(u, y + h * .6, z + .03, Math.min(.34, Math.max(w * .42, .2)), () => { const v = of(); return v === 0 || v === 3 ? 'Open the drawer' : v === 1 && has === 'doc' ? 'Read what’s in the drawer' : v === 1 && has ? 'Take ' + what[3] : 'Shut the drawer'; }, () => {
    const v = of(), k = key(), set = q => { st()[k] = q; save(); };
    if (v === 0 || v === 3) { set(v === 0 ? 1 : 2); A.play('drawer'); if (!has || v === 3) U.say(has ? 'Nothing else in it.' : ODDS[(hash(id) + i * 5) % ODDS.length]); return; }
    if (v === 1 && has === 'doc') { set(2); X.api.doc('dr_' + id); return; }
    if (v === 1 && has) { const g = game(); g.gain(has, what[2]); g.log.length = 0; set(2); A.play(has === 'coin' ? 'coin' : 'take'); U.hud(g); U.say(what[4] + '.'); return; }
    set(v === 1 ? 0 : 3); A.play('drawer'); }, { far: 2.7 });
}
const letterIn = (s, k) => { const Z = -.03 - .18 * k; s.box(0, .028, Z, .27 * k, .008, .36 * k, 0xf5f2e6, { line: .6 }); for (let i = 0; i < 4; i++) s.box(-.01, .037, Z - .1 * k + i * .055 * k, .19 * k, .002, .012, 0x55636a, { line: 0 }); s.box(.07 * k, .037, Z, .035, .006, .37 * k, 0xa8246b, { glow: .15, line: .4 }); };
const save = () => { try { localStorage.setItem('fair-copy-save-1', game().dump()); } catch {} };
for (const n of Object.keys(SLOTS)) { const was = S[n][3]; S[n][3] = (b, X) => { was(b, X); const id = X && X.R && X.R.id, q = NOTES[id] || FINDS[id]; if (!q || q[0] !== n || b.drawers) return; const L = SLOTS[n], at = hash(id) % L.length, what = NOTES[id] ? ['doc'] : [q[1], 0, q[2], q[3], q[4]]; L.forEach((s, i) => drawer(b, X, id, i, s, i === at ? what : null)); }; }
const view = World.prototype.view, frame = World.prototype.frame;
World.prototype.view = function (b, ...a) { const v = view.call(this, b, ...a); if (b.drawers) v.drawers = b.drawers; return v; };
World.prototype.frame = function (t, dt) { if (this.g && !this.titling) for (const v of this.near) if (v.drawers) for (const d of v.drawers) { const m = v.sub[d.name], u = v.sub[d.name + 't'], g = this.g, q = (g.d.drawers || {})[`${d.id}:${d.name}:${v.c ?? ''},${v.r ?? ''}`] || 0, to = q === 1 || q === 2 ? 1 : 0; if (d.t === undefined) { d.t = to; d.b = m.position.clone(); d.x = Math.sin(m.rotation.y); d.z = Math.cos(m.rotation.y); } d.t += Math.sign(to - d.t) * Math.min(Math.abs(to - d.t), dt * 2.6); const e = d.t * d.t * (3 - 2 * d.t) * d.OUT; for (const o of [m, u]) if (o) o.position.set(d.b.x + d.x * e, d.b.y, d.b.z + d.z * e); if (u) u.visible = q < 2; } return frame.call(this, t, dt); };
