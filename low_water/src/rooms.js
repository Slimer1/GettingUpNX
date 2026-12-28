// What is in each room. Written as if you walk in from the south (+z) and north is -z; the world turns it.
import { Build, THREE } from './gfx.js';
import { ROOMS, STREETS, SURVEYORS, TALLIES, NAMED, SOL } from './data.js';

export const H = 4, HALF = 4.5;
const PI = Math.PI, DV = [[0, -1], [1, 0], [0, 1], [-1, 0]], RT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const FACE = [0, -PI / 2, PI, PI / 2];
const INK = 0x1d2d34, BRASS = 0xc09a4a, WOOD = 0x7b5638, DARK = 0x4a3427, IRON = 0x3d474b, PAPER = 0xe6e6dc, GLASS = 0x9fc4c0;
const at = (d, u, inset) => [DV[d][0] * (HALF - inset) + RT[d][0] * u, DV[d][1] * (HALF - inset) + RT[d][1] * u];

// a box standing against wall d, u metres to the right of its middle as you face it
function wbox(b, d, u, y, w, h, dep, col, o = {}) { const inset = (o.inset || 0) + dep / 2, [x, z] = at(d, u, inset), t = d % 2; return b.box(x, y, z, t ? dep : w, h, t ? w : dep, col, o); }
function wpic(b, d, u, y, w, h, fn, o = {}) { const [x, z] = at(d, u, o.inset ?? .06); return b.pic(x, y, z, w, h, FACE[d], fn, o); }
function framed(b, d, u, y, w, h, fn, col = DARK, o = {}) { wbox(b, d, u, y - h / 2 - .08, w + .16, h + .16, .05, col); return wpic(b, d, u, y, w, h, fn, { inset: .07, ...o }); }
function wact(b, d, u, y, inset, r, label, run, o) { const [x, z] = at(d, u, inset); return b.act(x, y, z, r, label, run, o); }

export const font = (s, it, w = 400) => `${it ? 'italic ' : ''}${w} ${s}px "Libre Caslon Text", Georgia, serif`;
function txt(x, s, cx, cy, size, o = {}) { x.font = font(size, o.it, o.w); x.fillStyle = o.c || '#1d2d34'; x.textAlign = o.al || 'center'; x.textBaseline = 'middle'; s.split('\n').forEach((l, i) => x.fillText(l, cx, cy + i * size * (o.lh || 1.25), o.max)); }
const paper = (x, w, h, c = '#e4e5da') => { x.fillStyle = c; x.fillRect(0, 0, w, h); };
const hex = c => '#' + c.toString(16).padStart(6, '0');

function shell(b, look, open, o = {}) {
  const [kind, fc] = look.floor, q = (x, z, w, d, c, l = .5) => { if (o.hole && Math.abs(x) < o.hole && Math.abs(z) < o.hole) return; b.box(x, -.1, z, w, .1, d, c, { jitter: .16, line: l }); };
  if (kind === 'board' && !o.hole) for (let i = 0; i < 18; i++) { const x = -4.25 + i * .5, s = [1.3, -2, .2, 2.4, -.9][i % 5]; q(x, (-4.5 + s) / 2, .5, s + 4.5, fc); q(x, (4.5 + s) / 2, .5, 4.5 - s, fc); }
  else for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) q(i - 4, j - 4, 1, 1, kind === 'check' && (i + j) % 2 ? 0x55676c : fc);
  if (!o.noCeil) { b.box(0, H, 0, 9.2, .1, 9.2, 0xd6d8cf, { line: 0 }); for (const x of [-2.6, 0, 2.6]) b.box(x, H - .2, 0, .22, .2, 9, look.dado, { line: .7 }); }
  for (let d = 0; d < 4; d++) {
    const kd = open[d], seg = (u0, u1) => { const w = u1 - u0, u = (u0 + u1) / 2, i = { inset: -.3 };
      wbox(b, d, u, 0, w, 1.1, .3, look.dado, { ...i, line: 0 }); wbox(b, d, u, 1.1, w, H - 1.1, .3, look.wall, { ...i, line: 0 });
      wbox(b, d, u, 1.08, w, .09, .05, look.dado, { line: .8 }); wbox(b, d, u, 0, w, .2, .04, look.dado, { line: .7 }); wbox(b, d, u, H - .32, w, .12, .06, look.dado, { line: .7 });
      const n = Math.floor(w / .95); for (let k = 0; k < n; k++) { const uu = u0 + (k + .5) * w / n; wbox(b, d, uu, .32, w / n - .26, .6, .02, look.dado, { line: .5, jitter: .05 }); }
      const [x0, z0] = at(d, u0, -.3), [x1, z1] = at(d, u1, 0); b.solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); };
    if (kd === 'none') continue;
    if (kd === 'wall') { seg(-HALF, HALF); continue; }
    const win = kd === 'window', hw = win ? 1.15 : .75, top = win ? 3 : 2.5;
    seg(-HALF, -hw); seg(hw, HALF);
    wbox(b, d, 0, top, hw * 2, H - top, .3, look.wall, { inset: -.3, line: 0 }); wbox(b, d, 0, H - .32, hw * 2, .12, .06, look.dado, { line: .7 });
    const trim = win ? 0xe2e4da : look.dado;
    wbox(b, d, -hw - .07, win ? .85 : 0, .14, top - (win ? .85 : 0) + .1, .08, trim); wbox(b, d, hw + .07, win ? .85 : 0, .14, top - (win ? .85 : 0) + .1, .08, trim); wbox(b, d, 0, top, hw * 2 + .4, .16, .1, trim);
    if (win) { wbox(b, d, 0, 0, hw * 2, .9, .3, look.dado, { inset: -.3, line: 0 }); wbox(b, d, 0, .84, hw * 2 + .4, .08, .22, trim);
      for (const u of [-.38, .38]) wbox(b, d, u, .9, .05, 2.1, .05, trim, { inset: -.15 }); for (const y of [1.6, 2.3]) wbox(b, d, 0, y, hw * 2, .05, .05, trim, { inset: -.15 });
      const [x0, z0] = at(d, -hw, -.3), [x1, z1] = at(d, hw, 0); b.solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  }
}

// ---- furniture
const chair = (b, x, z, ry = 0, c = WOOD, s = 1) => { const p = (px, y, pz, w, h, d) => { const cs = Math.cos(ry), sn = Math.sin(ry); b.box(x + (px * cs + pz * sn) * s, y * s, z + (-px * sn + pz * cs) * s, w * s, h * s, d * s, c, { ry, line: .8 }); };
  p(0, .44, 0, .44, .05, .44); for (const [i, j] of [[-.19, -.19], [.19, -.19], [-.19, .19], [.19, .19]]) p(i, 0, j, .05, .44, .05); p(-.19, .49, -.2, .05, .5, .04); p(.19, .49, -.2, .05, .5, .04); p(0, .82, -.2, .42, .16, .04); p(0, .6, -.2, .36, .08, .03); b.foot(x, z, .44 * s, .44 * s, ry, true, true); };
const table = (b, x, z, w, d, h = .78, c = WOOD) => { b.foot(x, z, w, d, 0, true, true); b.box(x, h - .06, z, w, .06, d, c); b.box(x, h - .18, z, w - .16, .12, d - .16, c, { line: .6 }); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(x + i * (w / 2 - .1), 0, z + j * (d / 2 - .1), .08, h - .06, .08, c, { line: .8 }); };
const BOOK = [0x7b3a30, 0x35566b, 0x4d6b4a, 0xa98842, 0x5b4a6a, 0xc7bfa4, 0x2f3f49, 0x9a5a3a];
const shelf = (b, d, u, w = 2.2, h = 2.9, c = DARK, fill = 'books') => { const [x, z] = at(d, u, .2), t = d % 2; b.foot(x, z, t ? .4 : w, t ? w : .4, 0, true, true);
  wbox(b, d, u, 0, w, h, .04, c, { line: .5 }); wbox(b, d, u - w / 2, 0, .06, h, .38, c); wbox(b, d, u + w / 2, 0, .06, h, .38, c); wbox(b, d, u, h, w + .16, .08, .44, c);
  const rows = Math.round(h / .55); for (let i = 0; i < rows; i++) { const y = i * h / rows + .06; wbox(b, d, u, y - .04, w, .04, .36, c, { line: .7 }); let p = -w / 2 + .1, k = i * 7 + Math.round(u * 3 + d * 5 + 20);
    while (p < w / 2 - .14) { k = (k * 73 + 41) % 997; if (fill === 'books') { const bw = .05 + (k % 5) * .014, bh = .27 + (k % 7) * .022; if (k % 11) wbox(b, d, u + p + bw / 2, y, bw, bh, .22, BOOK[k % 8], { inset: .08, line: .55, jitter: .2 }); p += bw + .004; }
      else { const r = .06 + k % 3 * .02, [bx, bz] = at(d, u + p + r, .22); if (k % 5) { b.cyl(bx, y, bz, r, .2 + k % 4 * .03, fill === 'ink' ? [0x24375c, 0x2f5a6b, 0x1f2b3d][k % 3] : [0x8a8468, 0x6f7f78, 0xa06a48][k % 3], { seg: 8, line: .6 }); b.cyl(bx, y + .2 + k % 4 * .03, bz, r * .4, .05, 0xb99b6a, { seg: 6, line: .4 }); } p += r * 2 + .05; } } } };
const crate = (b, x, z, s = .7, ry = 0, y = 0) => { b.box(x, y, z, s, s * .85, s, 0x9b7a50, { ry, solid: !y, jitter: .1 }); b.box(x, y + s * .3, z, s + .03, .07, s + .03, 0x7d5f3c, { ry, line: .6 }); };
const barrel = (b, x, z, r = .32, h = .85, c = 0x80593a) => { b.cyl(x, 0, z, r, h, c, { solid: true }); b.cyl(x, h * .2, z, r + .02, .05, IRON, { line: .5 }); b.cyl(x, h * .72, z, r + .02, .05, IRON, { line: .5 }); };
const rug = (b, x, z, w, d, c, c2) => { b.box(x, .0, z, w, .018, d, c); b.box(x, .012, z, w - .3, .012, d - .3, c2, { line: .7 }); b.box(x, .016, z, w - .5, .012, d - .5, c, { line: .5 }); };
const candle = (b, x, y, z, lit = true, h = .16) => { b.cyl(x, y, z, .028, h, 0xe8e3cf, { seg: 7, line: .5 }); if (lit) b.ball(x, y + h + .04, z, .028, 0xffc868, { sy: 1.7, glow: 1.2, line: 0 }); };
const hang = (b, look, y = 2.85) => { b.cyl(0, y + .3, 0, .012, H - y - .3, IRON, { seg: 5, line: .5 }); b.cyl(0, y, 0, .24, .3, IRON, { top: .35, seg: 12 }); b.ball(0, y - .02, 0, .13, look.lamp, { glow: 1.1, line: 0 }); };
const fern = (b, x, z, s = 1, pot = 0xa75d41, y = 0) => { b.cyl(x, y, z, .17 * s, .3 * s, pot, { top: 1.3, solid: !y }); for (let i = 0; i < 11; i++) { const a = i * 2.4, t = .5 + (i % 3) * .28; b.box(x + Math.cos(a) * .22 * s, y + (.32 + i % 4 * .1) * s, z + Math.sin(a) * .22 * s, .7 * s, .02, .13 * s, [0x4c7a4e, 0x5f8d57, 0x3a6547][i % 3], { ry: -a, rz: t, line: .6 }); } };
const plate = (b, room, u = -1.45) => { if (!room.street) return; const s = STREETS[room.street]; // brass address plate beside the way in
  wbox(b, 2, u, 1.6, .62, .24, .02, BRASS); wpic(b, 2, u, 1.72, .56, .19, (x, w, h) => { x.fillStyle = '#b8954a'; x.fillRect(0, 0, w, h); txt(x, `${room.no} ${s.name}`, w / 2, h / 2 + 1, 14, { c: '#2c2110', max: 92 }); }, { inset: .035, res: 420 }); };
const sea = (x, w, h, y, c = '#2f5f68') => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c9d2cc'); g.addColorStop(1, '#e8dcc0'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = c; x.fillRect(0, y, w, h - y); x.strokeStyle = '#d6e4de'; x.lineWidth = .7; for (let i = 0; i < 9; i++) { const yy = y + 4 + i * i * .8 + i * 3; if (yy > h) break; x.beginPath(); for (let k = 0; k <= 20; k++) x.lineTo(k * 5, yy + Math.sin(k * 1.4 + i * 2) * .9); x.stroke(); } };
function boat(name, level) { return (x, w, h) => { const y = h * (1 - level); sea(x, w, h, y); // a marked post shows how high the water stands
  x.fillStyle = '#4a3427'; x.fillRect(12, h * .12, 4, h * .88); x.fillStyle = '#e8e8dc'; for (let i = 0; i < 6; i++) x.fillRect(12, h * (.16 + i * .14), 4, h * .05);
  x.fillStyle = 'rgba(47,95,104,.75)'; x.fillRect(10, y, 8, h - y);
  x.fillStyle = '#26343a'; x.beginPath(); x.moveTo(30, y - 9); x.lineTo(90, y - 9); x.lineTo(82, y + 6); x.lineTo(38, y + 6); x.fill(); x.fillRect(59, y - h * .1 - 24, 2, 28); x.fillStyle = '#a5472f'; x.beginPath(); x.moveTo(61, y - 12); x.lineTo(61, y - h * .1 - 24); x.lineTo(84, y - 13); x.fill(); x.fillStyle = '#e4e0cc'; x.beginPath(); x.moveTo(58, y - 12); x.lineTo(58, y - h * .1 - 20); x.lineTo(40, y - 13); x.fill();
  txt(x, name, 60, y - 2, 7, { c: '#e8e4d0', it: 1 }); }; }
const sub = (name, x, y, z, fn) => b => { const s = new Build(); fn(s); (b.subs ||= []).push({ name, x, y, z, build: s }); };
const note = (b, x, y, z, ry = 0) => b.box(x, y, z, .24, .008, .32, PAPER, { ry, line: .8 });
const tag = (s, x = 0, y = 0, z = 0) => { s.cyl(x, y, z, .09, .02, BRASS, { seg: 16, rx: PI / 2, mid: true, glow: .35, line: 1.2 }); s.ring(x, y + .11, z, .03, .008, BRASS, { glow: .3 }); };

// ---- the rooms. ctx: {g, api, cell, c, r}
const F = {
  landing(b, X) {
    const { g, api } = X;
    // the well in the floor, barred until the lamp is lit
    for (const [x, z, w, d] of [[0, -1.58, 3.3, .16], [0, 1.58, 3.3, .16], [-1.58, 0, .16, 3], [1.58, 0, .16, 3]]) b.box(x, 0, z, w, .1, d, 0x66777a);
    for (const [x, z, w, d] of [[0, -1.5, 3, .1], [0, 1.5, 3, .1], [-1.5, 0, .1, 3], [1.5, 0, .1, 3]]) b.box(x, -7, z, w, 7, d, 0x4d6468, { line: .6 });
    for (let i = 0; i < 15; i++) b.box(-1.5 + i * .19 + .1, -.35 - i * .34, -.95, .24, .1, 1, 0x7f908e, { line: .8 });
    if (!g.s.lit) { for (let i = 0; i < 11; i++) b.cyl(-1.35 + i * .27, .02, 0, .025, 3, IRON, { rx: PI / 2, mid: true, seg: 6 }); b.box(0, .0, 0, 3, .05, .09, IRON); }
    else { for (const [x, z, w, d] of [[0, 1.55, 3.2, .05], [1.55, 0, .05, 3.2], [0, -1.55, 3.2, .05]]) { b.box(x, .9, z, w, .05, d, BRASS); } for (const [x, z] of [[-1.55, -1.55], [1.55, -1.55], [1.55, 1.55], [-1.55, 1.55], [0, 1.55], [0, -1.55], [1.55, 0]]) b.box(x, 0, z, .06, .92, .06, IRON); }
    if (g.s.lit) b.solids.push([-1.5, -1.6, 1.6, 1.6]); // before that you can walk on the bars
    b.act(g.s.lit ? -1.3 : 0, g.s.lit ? .5 : .05, g.s.lit ? -.6 : 0, .75, () => g.s.lit ? (g.water - LOWERF > 1.1 ? 'The stair is under water' : 'Go down the stair') : 'Look down through the bars', () => api.down());
    wbox(b, 2, 2.9, 0, 1.6, .85, .5, WOOD, { solid: true }); { const [x, z] = at(2, 2.9, .28); note(b, x, .86, z, .2); b.cyl(x - .5, .85, z, .05, .1, 0x24375c, { seg: 8 }); b.act(x, .95, z, .4, 'Read the letter', () => api.doc('letter')); X.focus = [x, z]; }
    if (g.d.post) { sub('post', 0, 0, 0, s => note(s, -1.1, .03, 3.6, .5))(b); b.act(-1.1, .1, 3.6, .45, () => g.d.post ? 'Pick up the post' : null, () => api.post()); }
    wpic(b, 2, 1.2, 1.55, .5, .5, (x, w, h) => { x.strokeStyle = 'rgba(29,45,52,.8)'; x.lineWidth = 2; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(12 + i * 11, 30 + i % 2 * 4); x.lineTo(14 + i * 11, 66 - i % 3 * 5); x.stroke(); } }, { inset: .03 });
    wact(b, 2, 1.2, 1.55, .05, .3, 'Pencil marks by the door', () => api.doc('seven'));
    framed(b, 2, -2.7, 2.1, 1.9, 1.3, (x, w, h) => { sea(x, w, h, h * .62); x.fillStyle = '#2c3a3e'; x.beginPath(); x.moveTo(28, h * .66); x.lineTo(40, h * .4); x.lineTo(62, h * .38); x.lineTo(76, h * .66); x.fill(); x.fillRect(42, h * .25, 18, h * .15); x.fillRect(48, h * .1, 5, h * .16); x.fillStyle = '#79c08a'; x.fillRect(48, h * .1, 5, 4); txt(x, 'Carrow House, from the boat', 50, h - 5, 5.5, { it: 1, c: '#e8e8dc' }); });
    b.box(-3.9, 0, -3.8, .5, 1.7, .5, IRON, { solid: true }); b.cyl(-3.9, 1.7, -3.8, .3, .1, BRASS); for (let i = 0; i < 3; i++) b.box(-3.9 + (i - 1) * .12, .2, -3.5, .035, 1.5, .05, [0x35566b, 0x7b3a30, 0x2b2b2b][i], { rz: (i - 1) * .06 });
    fern(b, 3.8, -3.8, 1.2); b.spot(2.6, .9, 4);
  },
  passage(b, X) { rug(b, 0, 0, 1.3, 7, 0x7b4a3e, 0xb58f5a); const v = (X.c * 3 + X.r) % 3;
    wbox(b, 3, 0, 0, 1.6, .8, .42, WOOD, { solid: true }); wbox(b, 1, .5, 0, 1.2, .45, .45, WOOD, { solid: true });
    framed(b, 1, .4, 2.05, 1.7, 1.15, [boat('No name', .4), (x, w, h) => { sea(x, w, h, h * .7); x.strokeStyle = '#2f5f68'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(20 + i * 13, h * .4 + i % 2 * 6, 3, PI, 0); x.stroke(); } }, (x, w, h) => { paper(x, w, h, '#cfd6cb'); x.strokeStyle = '#33505a'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(52, h / 2, 6 + i * 5, 4 + i * 3.2, .3, 0, 7); x.stroke(); } txt(x, 'soundings in fathoms', 50, h - 5, 5, { it: 1 }); }][v]);
    if (v === 1) fern(b, 3.7, -3.6); else barrel(b, 3.8, -3.8); b.spot(-3.95, .86, .2).spot(3.9, .5, .5); },
  turning(b, X) { rug(b, 0, .4, 3.4, 3.4, 0x5b6f78, 0xb9ab86); b.cyl(-3.4, 0, -3.4, .42, .75, WOOD, { solid: true }); fern(b, -3.4, -3.4, .9, 0x47717a, .75); wbox(b, 0, 1, 0, 2.2, .5, .5, 0x4f6b78, { solid: true }); shelf(b, 3, 1.4, 1.7, 2.2);
    framed(b, 0, 1, 2.1, 1.2, 1.5, (x, w, h) => { paper(x, w, h, '#b9b59c'); x.fillStyle = '#2b3a40'; x.beginPath(); x.ellipse(50, h * .42, 15, 20, 0, 0, 7); x.fill(); x.fillRect(27, h * .6, 46, h * .4); x.fillStyle = '#c9c4ae'; x.fillRect(38, h * .3, 24, 20); txt(x, '?', 50, h * .38, 16); }); b.spot(1, .56, -4).spot(-2.6, .02, 3.6); },
  crossway(b) { b.cyl(0, .0, 0, 1.5, .02, 0x3f5f6c); b.cyl(0, .01, 0, 1.2, .02, 0xc9c6b2); for (let i = 0; i < 8; i++) b.box(Math.sin(i * PI / 4) * .55, .025, -Math.cos(i * PI / 4) * .55, .16, .012, i % 2 ? .7 : 1.05, i % 2 ? 0x8a9a96 : 0x9a4030, { ry: -i * PI / 4, line: .8 });
    shelf(b, 0, 0, 3.4, 2.7); for (const x of [-3.7, 3.7]) { b.cyl(x, 0, -3.7, .3, 1, 0xc8c8bc, { solid: true }); b.ball(x, 1.25, -3.7, .26, x < 0 ? 0x4d7f86 : 0xa75d41); } chair(b, 3.6, 3.5, 2.4); b.spot(-3.6, .02, 3.6).spot(3.6, .52, 3.5); },
  stairhead(b) { for (const [x, z] of [[-3.3, -3.3], [3.3, -3.3], [-3.3, 3.3], [3.3, 3.3]]) { b.box(x, 0, z, .7, .16, .7, 0x8b7f68, { solid: true }); b.cyl(x, .16, z, .25, H - .5, 0xcdbf9a, { top: .88 }); b.box(x, H - .34, z, .66, .16, .66, 0x8b7f68); }
    rug(b, 0, 0, 3, 3, 0x84553c, 0xcbb57d); b.spot(-3.9, .02, 2).spot(3.9, .02, -2); },

  boathouse(b, X) { b.foot(-2, -1.6, 1.6, 4, 0, true, true); // the skiff
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(-2 + s * (.28 + i * .11), .22 + i * .13, -1.6, .05, .16, 3.6 - (4 - i) * .18, i === 4 ? 0x3f6f96 : 0xd0c8ac, { rz: s * -.5 }); b.box(-2, .2, -1.6, .5, .05, 3, WOOD); for (const z of [-2.7, -1.5, -.4]) b.box(-2, .62, z, 1.35, .05, .26, WOOD); b.box(-2, .3, .18, 1, .5, .06, 0x3f6f96); b.box(-2, 0, -2.6, 1.2, .2, .15, DARK); b.box(-2, 0, -.6, 1.2, .2, .15, DARK);
    for (let i = 0; i < 3; i++) wbox(b, 0, 1.2 + i * .35, .1, .07, 3, .05, 0xb99b6a); for (let i = 0; i < 4; i++) b.ring(...(p => [p[0], 1.9, p[1]])(at(3, 1.2 - i * .7, .1)), .2, .045, [0xb4472f, 0xe4e4dc][i % 2], { ry: PI / 2 }); crate(b, 3.6, -3.6); crate(b, 3.5, -2.7, .5, .2); b.spot(-2, .7, -.4).spot(3.6, .62, -3.6); },
  post(b, X) { const { g, api } = X; b.foot(2.9, -.3, 1, 4.2, 0, true, true); b.box(2.9, 0, -.3, .9, 1, 4.2, WOOD); b.box(2.9, 1, -.3, 1.05, .06, 4.4, DARK); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { wbox(b, 1, -1.6 + j * .5, 1.35 + i * .4, .48, .38, .1, 0xa98a5c, { line: .7 }); if ((i * 7 + j * 3) % 4 === 0) wbox(b, 1, -1.6 + j * .5, 1.38 + i * .4, .3, .2, .14, PAPER, { line: .6 }); }
    note(b, 2.7, 1.07, -1.2, .3); b.act(2.7, 1.1, -1.2, .35, 'Read the telegram', () => api.doc('telegram')); b.box(2.85, 1.06, .7, .4, .34, .4, 0xb4472f); b.box(2.64, 1.25, .7, .02, .04, .26, INK); b.act(2.7, 1.25, .7, .4, () => g.d.used.mail ? 'Posted. It goes on the tide' : 'Write a letter', () => api.mail());
    wbox(b, 3, 0, 0, 2.2, .5, .5, WOOD, { solid: true }); framed(b, 3, 0, 2.1, 1.9, 1.2, (x, w, h) => { paper(x, w, h); txt(x, 'COLLECTIONS', 50, 12, 9); txt(x, 'Each evening, at high water.\nReplies on the Landing mat.\n\nFour addresses only.', 50, 28, 6.5, { it: 1 }); }); b.spot(3, 1.08, -2).spot(-3.9, .55, .4).spot(-3.9, .55, -.5); },
  workshop(b) { table(b, 0, -3.8, 5, 1, .9); b.box(-1.6, .9, -3.8, .3, .25, .3, IRON); b.box(-1.6, 1.1, -3.8, .6, .08, .14, IRON); wbox(b, 0, 0, 1.35, 4.4, 1.6, .05, 0xa98a5c); for (let i = 0; i < 9; i++) { const u = -1.9 + i * .48; wbox(b, 0, u, 1.6 + i % 3 * .15, .05, .6, .04, WOOD, { inset: .06 }); wbox(b, 0, u, 2.15 + i % 3 * .12, i % 2 ? .22 : .1, .14, .05, IRON, { inset: .06 }); }
    crate(b, 3.5, 3.4); crate(b, 3.5, 3.4, .5, .4, .6); b.foot(3.2, -.6, 1, 1.6, 0, true, true); for (const z of [-1.2, 0]) { b.box(3.2, 0, z, .8, .06, .1, WOOD); b.box(3, 0, z, .08, .9, .08, WOOD, { rz: -.25 }); b.box(3.4, 0, z, .08, .9, .08, WOOD, { rz: .25 }); } b.box(3.2, .88, -.6, .35, .06, 2.4, 0xc7a878); b.spot(.4, .92, -3.7).spot(1.1, .92, -3.8).spot(3.2, .96, -.4); },
  kitchen(b, X) { wbox(b, 0, -1, 0, 1.9, .95, .8, 0x2c3436, { solid: true }); wbox(b, 0, -1, .95, 2, .06, .85, IRON); wbox(b, 0, -1.4, .3, .6, .4, .03, 0x4a5558, { inset: .8 }); wbox(b, 0, -.6, .3, .6, .4, .03, 0x4a5558, { inset: .8 }); wbox(b, 0, -1.4, .36, .3, .06, .04, 0xff9a4a, { inset: .81, glow: 1, line: 0 }); wbox(b, 0, -1, 1.9, 2.2, .3, .8, 0xd9d6bd); wbox(b, 0, -1, 2.2, 1, 1.8, .5, 0xcfccb4);
    b.ball(-.6, 1.14, -4.05, .16, 0xa75d41, { sy: .85 }); b.cyl(-.6, 1.28, -4.05, .03, .06, INK, { seg: 6 }); wbox(b, 0, 2, 0, 2.6, .9, .7, 0x4d7f86, { solid: true }); wbox(b, 0, 2, .9, 2.7, .06, .75, 0xd9d6bd); for (let i = 0; i < 5; i++) { const [x, z] = at(0, 1 + i * .5, .14); b.cyl(x, 1.95, z, .15, .02, [0x3f6f96, 0xe4e4dc][i % 2], { rx: PI / 2, mid: true }); } wbox(b, 0, 2, 1.7, 2.6, .05, .2, WOOD);
    table(b, 2.2, 1.9, 1.7, 1.3); chair(b, 2.2, 3, PI); chair(b, 3.6, 1.9, -PI / 2); b.cyl(2.2, .78, 1.9, .1, .2, 0xe4e4dc); b.box(1.8, .78, 2.1, .34, .13, .2, 0xc18d4f, { ry: .3 }); barrel(b, -3.8, 3.7, .3, .7); b.spot(2.7, .8, 1.6).spot(2, .98, -4.1).spot(3, .98, -4.1); },
  nursery(b, X) { rug(b, 0, .6, 3, 3, 0xb9674f, 0xe0cf9c); wpic(b, 0, 0, 2.3, 4.6, 1.9, (x, w, h) => { paper(x, w, h, '#e3e6db'); x.strokeStyle = '#36576a'; x.strokeRect(1, 1, w - 2, h - 2); txt(x, 'Great bell for the boats gone out,\nLittle bell for the rain,\nMiddle bell for the minister’s shout,\nGreat bell, home again.', 50, 7, 4.5, { it: 1, c: '#36576a', lh: 1.6 }); x.strokeStyle = '#b9674f'; x.lineWidth = .7; for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(6 + i * 6.8, h - 3, 2.6, PI, 0); x.stroke(); } }, { res: 200 });
    wact(b, 0, 0, 2.2, .1, 1.1, 'Read the wall', () => X.api.doc('rhyme'), { far: 5 }); b.cyl(-2.6, 0, -2.7, .55, .45, 0xd7c08a, { solid: true }); chair(b, -3.5, -2.6, PI / 2, 0xb4472f, .65); chair(b, -2.3, -3.7, 0, 0x3f6f96, .65); chair(b, -1.7, -2.2, PI, 0xc8a23e, .65); for (let i = 0; i < 6; i++) b.box(2.4 + i % 3 * .24 - (i > 2 ? -.1 : 0), i > 2 ? .22 : 0, -2.9, .2, .2, .2, [0xb4472f, 0xe4e4dc, 0x3f6f96, 0xc8a23e][i % 4], { ry: i * .3 });
    b.foot(3.3, 3.2, 1.2, .5, 0, true, true); b.box(3.3, .5, 3.2, .8, .4, .25, 0xe4e4dc); b.box(3.8, .7, 3.2, .3, .45, .2, 0xe4e4dc, { rz: -.4 }); for (const x of [3, 3.6]) b.box(x, .08, 3.2, .06, .45, .2, 0xe4e4dc); for (const z of [3.05, 3.35]) b.box(3.3, 0, z, 1.3, .07, .06, 0xb4472f); wbox(b, 2, 1.05, .9, .1, 1.4, .03, 0xe8e6d6); b.spot(-2.6, .47, -2.7).spot(-3.6, .02, 3.6); },
  laundry(b, X) { for (const z of [-2.2, .2, 2.4]) { b.line(-4.4, 2.7, z, 4.4, 2.7, z, 1); for (const s of [-1, 1]) b.box(s * 2.9, 1.15, z, 1.9, 1.55, .025, [0xe9ece6, 0xc4d6d9, 0xdcd3bd][Math.abs(Math.round(z * 2 + s)) % 3], { ry: s * .04, line: .8 }); }
    b.act(1.98 + .1, 1.9, 2.4, .4, 'Read the pinned note', () => X.api.doc('laundry')); b.box(2.15, 1.8, 2.44, .22, .28, .01, 0xf1edc8); wbox(b, 1, -.9, 0, 1.6, .85, .7, 0xcfd8d6, { solid: true }); wbox(b, 1, -.9, .3, 1.3, .56, .5, 0x6c8f9b, { inset: .1 }); wbox(b, 1, 1.5, 0, .9, .95, .8, 0xa66a4a, { solid: true }); b.cyl(-3.8, 0, -.9, .38, .4, 0xb99b6a, { top: 1.2, solid: true }); b.ball(-3.8, .46, -.9, .36, 0xe9ece6, { sy: .5 }); b.spot(3.9, .98, 1.5).spot(-3.8, .02, 1.2); },

  chapel(b, X) { const { g, api } = X; for (const z of [-.6, .9, 2.4]) for (const s of [-1, 1]) { b.foot(s * 2.75, z, 2.7, .6, 0, true, true); b.box(s * 2.75, .4, z, 2.7, .06, .45, DARK); b.box(s * 2.75, 0, z + .24, 2.7, .95, .05, DARK); for (const e of [-1.3, 1.3]) b.box(s * 2.75 + e, 0, z, .07, .7, .5, DARK); }
    rug(b, 0, .4, 1.1, 7.6, 0x3d7a55, 0x5f9370); for (const s of [-1, 1]) { table(b, s * 2.9, -3.7, 2.2, .7, .95, 0x75796d); }
    const all = g.s.lit; for (let i = 0; i < 9; i++) { const lit = i === 0 ? g.s.named : i === 8 ? !!g.s.endings.letter : !!g.s.tallies[SURVEYORS[i].id], s = i < 4 ? -1 : 1, k = i < 4 ? i : i - 4; candle(b, s < 0 ? -3.7 + k * .5 : 2 + k * .42, .95, -3.7, lit, .34); }
    b.act(-2.9, 1.2, -3.7, .7, 'Nine candles', () => api.say(g.tallyCount ? `${g.tallyCount} burning. You didn’t light ${g.tallyCount === 1 ? 'it' : 'them'}.` : 'None of them lit. The wicks are black.')); 
    framed(b, 3, -.2, 2.2, 1.5, 1.5, (x, w, h) => { paper(x, w, h); ['Quay Street', 'Chapel Row', 'Net Lane', 'The Strand'].forEach((t, i) => { txt(x, t, 13 + i * 25, 10, 4.4); for (let j = 0; j < 7; j++) { x.fillStyle = '#5a6a6c'; x.fillRect(4 + i * 25, 20 + j * 10, 13 + (i * 7 + j * 5) % 6, 1.2); } }); }); wact(b, 3, -.2, 2.1, .1, .7, 'Read the pew list', () => api.doc('pews'));
    b.ring(0, 3.1, 0, .9, .03, BRASS, { rx: PI / 2 }); for (let i = 0; i < 8; i++) candle(b, Math.cos(i * PI / 4) * .9, 3.1, Math.sin(i * PI / 4) * .9, true, .12); b.spot(2.9, .97, -3.5).spot(-2.9, .47, 2.4).spot(2.9, .47, .9); },
  bells(b, X) { const { g, api } = X; b.box(0, 3, -2.2, 6, .3, .3, DARK); for (const x of [-3, 3]) { b.box(x, 0, -2.2, .3, 3, .3, DARK, { solid: true }); b.box(x - Math.sign(x) * .4, 2.3, -2.2, .12, 1, .12, DARK, { rz: Math.sign(x) * -.7 }); }
    [['little', 1.7, .28], ['great', -1.6, .62], ['middle', .25, .42]].forEach(([n, x, r]) => { sub(n, x, 3, -2.2, s => { s.cyl(0, -.3 - r * 1.5, 0, r, r * 1.5, BRASS, { top: .5, seg: 18, open: true }); s.half(0, -.3, 0, r * .5, BRASS); s.ring(0, -.3 - r * 1.5, 0, r, r * .06, BRASS, { rx: PI / 2 }); s.cyl(0, -.35 - r * 1.7, 0, r * .14, r * .5, IRON, { seg: 8 }); s.box(0, -.3, 0, .08, .3, .08, IRON); })(b);
      b.act(x, 3 - .3 - r * .9, -2.2, Math.max(.4, r), `Ring the ${n} bell`, () => api.ring(n), { far: 4 }); b.cyl(x, 0, -2.2, .012, 3 - r * 1.8 - .3, 0xc7b48a, { seg: 5, line: .5 }); });
    crate(b, 3.6, 2.8, .8); b.spot(3.6, .7, 2.8).spot(-3.7, .02, 3); wbox(b, 3, 0, 0, 2.4, .45, .45, DARK, { solid: true }); },
  library(b, X) { shelf(b, 0, -2.2, 4.2, 3.4); shelf(b, 0, 2.2, 4.2, 3.4); shelf(b, 1, -1.6, 2.8, 3.4); shelf(b, 1, 1.8, 2.8, 3.4); rug(b, 0, 0, 3.8, 3.2, 0x5c2f2a, 0xa98842); table(b, 1, -1.2, 2, 1.1); b.box(.8, .78, -1.2, .7, .06, .5, 0x35566b); b.box(.8, .84, -1.2, .66, .03, .46, PAPER); b.act(.8, .92, -1.2, .45, 'Read the open volume', () => X.api.doc('notices')); chair(b, 1, -.2, PI); b.cyl(1.7, .78, -1.4, .05, .3, BRASS, { seg: 8 }); b.half(1.7, 1.06, -1.4, .16, 0x3d7a55, { glow: .5 }); b.spot(1.5, .8, -.95).spot(-3.7, .02, 3.7); },
  study(b, X) { const { g, api } = X; rug(b, .4, .2, 3.6, 3, 0x4a3225, 0x7d9583); shelf(b, 3, 1.8, 3, 3.2); table(b, 0, -2.6, 2.2, 1, .8, DARK); chair(b, 0, -3.5, 0, DARK); note(b, .5, .8, -2.5, .2); b.cyl(-.8, .8, -2.7, .06, .32, BRASS, { seg: 8 }); b.half(-.8, 1.1, -2.7, .18, 0x3d7a55, { glow: .5 });
    wbox(b, 3, -1.8, 0, 1.4, 2, .6, 0x5b3d2c, { solid: true }); for (const u of [-2.13, -1.47]) wbox(b, 3, u, .15, .6, 1.7, .03, 0x74533a, { inset: .6 }); for (let i = 0; i < 4; i++) { const [x, z] = at(3, -2.03 + i * .155, .66); b.cyl(x, 1.2, z, .06, .1, BRASS, { rx: PI / 2, rz: PI / 2, mid: true, seg: 12 }); }
    wact(b, 3, -1.8, 1.2, .65, .45, () => g.s.tallies.kadar ? 'The cabinet, empty' : 'Turn the letter wheels', () => api.wheels()); b.act(.5, .9, -2.5, .35, 'Read the card', () => api.doc('cabinetnote')); framed(b, 0, 2.6, 2.2, 1.4, 1.1, (x, w, h) => { paper(x, w, h, '#cfd6cb'); txt(x, 'I. K.', 50, h / 2, 26, { it: 1 }); }); b.spot(.1, .82, -2.4).spot(3.7, .02, -3.6); },
  bedroom(b, X) { b.foot(-2.8, -3.1, 1.7, 2.4, 0, true, true); b.box(-2.8, .3, -3.05, 1.6, .16, 2.2, WOOD); b.box(-2.8, .46, -3.05, 1.5, .2, 2.1, 0xe6e6dc); b.box(-2.8, .56, -2.7, 1.62, .14, 1.45, 0x5f6f87); for (let i = 0; i < 12; i++) b.box(-3.35 + i % 4 * .37, .7, -3.15 + Math.floor(i / 4) * .45, .33, .012, .4, [0xb4472f, 0xe4e4dc, 0x3f6f96, 0x3d7a55][(i * 3 + Math.floor(i / 4)) % 4], { line: .6 }); b.box(-2.8, .66, -3.85, 1, .16, .4, 0xf0f0e8); b.box(-2.8, 0, -4.2, 1.7, 1.3, .08, WOOD); for (const x of [-3.5, -2.1]) b.box(x, 0, -2, .1, .7, .1, WOOD);
    framed(b, 0, -2.8, 2.25, 1.5, 1.35, (x, w, h) => { paper(x, w, h, '#ded8c2'); x.strokeStyle = '#3d7a55'; x.lineWidth = 2; x.setLineDash([2, 1.5]); x.strokeRect(4, 4, w - 8, h - 8); x.setLineDash([]); txt(x, 'ONE FOR THE QUAY\nONE FOR THE ROW\nONE FOR THE LANE\nONE FOR THE STRAND\nTHEN DARK, AND\nROUND AGAIN', 50, 18, 7.4, { c: '#7b3a30', lh: 1.55 }); });
    wact(b, 0, -2.8, 2.2, .1, .75, 'Read the sampler', () => X.api.doc('sampler')); wbox(b, 0, 1.4, 0, 1.3, .8, .6, WOOD, { solid: true }); b.box(1.4, .8, -4.15, .4, .05, .3, 0x35566b); b.act(1.4, .95, -4.15, .35, 'Read the log', () => X.api.doc('keeperlog')); wbox(b, 1, 0, 0, 1.7, 2.2, .65, 0x74533a, { solid: true }); for (const u of [-.42, .42]) wbox(b, 1, u, .15, .78, 1.9, .03, 0x8a6547, { inset: .65 }); rug(b, 0, .4, 2.4, 1.8, 0x5f6f87, 0xc9c0a4); chair(b, 3.6, 3.2, 2.2); b.spot(1.8, .82, -4).spot(3.6, .48, 3.2).spot(-2.8, .74, -2.3); },

  netloft(b) { for (const x of [-3.3, 3.3]) { for (let i = 0; i < 9; i++) { b.line(x, 3.3, -4 + i * .55, x, .7 + Math.sin(i) * .15, -4 + i * .55, .7); if (i < 8) for (let j = 0; j < 5; j++) b.line(x, 3.2 - j * .5, -4 + i * .55, x, 2.95 - j * .5, -3.45 + i * .55, .6), b.line(x, 2.95 - j * .5, -4 + i * .55, x, 3.2 - j * .5, -3.45 + i * .55, .6); } for (let i = 0; i < 6; i++) b.ball(x, .72, -4 + i * .9, .08, i % 2 ? 0xc18d4f : 0xb4472f); b.box(x, 3.3, -1.8, .1, .1, 5, WOOD); }
    wbox(b, 1, 1.6, 0, 1.5, .5, .8, 0x9b7a50, { solid: true }); crate(b, 3.6, 3.7, .7); barrel(b, -3.7, 3.7); barrel(b, -3, 3.9, .26, .6); b.spot(3.9, .53, 1.6).spot(3.6, .62, 3.7).spot(-3, .62, 3.9); },
  oil(b) { for (const [x, z] of [[-3.7, -3.7], [-2.9, -3.8], [-3.8, -2.9], [3.7, -3.7], [3.7, -2.9]]) barrel(b, x, z, .36, .95, 0x7a4a36); shelf(b, 0, .5, 3.2, 2.2, DARK, 'tins'); table(b, 3.4, 1, 1, 2); for (let i = 0; i < 3; i++) { b.cyl(3.3, .78, .4 + i * .5, .11, .26, BRASS, { top: .8 }); b.cyl(3.3, 1.04, .4 + i * .5, .03, .1, BRASS, { seg: 6 }); } b.spot(3.1, .8, 1.7).spot(-3.6, .02, 1); },
  inkstore(b) { shelf(b, 0, 0, 5, 3, 0x31405e, 'ink'); shelf(b, 3, 0, 4, 3, 0x31405e, 'ink'); table(b, 0, -1.4, 2.4, 1, .9, DARK); b.box(1.6, .0, -1.4, .3, .012, .4, 0x24375c, { line: 0 }); b.cyl(1.9, 0, -.8, .4, .012, 0x24375c, { line: 0 }); barrel(b, 3.7, -3.6, .4, 1, 0x31405e); b.spot(-.6, .92, -1.4).spot(0, .92, -1.3).spot(.6, .92, -1.4); },
  pump(b, X) { const { g, api } = X; b.box(0, 0, -2.6, 2.6, .3, 1.5, 0x5d6c68, { solid: true }); b.cyl(-.7, .3, -2.6, .4, 1.5, 0x3d7a6a); b.half(-.7, 1.8, -2.6, .4, 0x3d7a6a); b.cyl(.7, .3, -2.6, .3, 1.1, IRON); b.cyl(-.7, 2.1, -2.6, .1, 2, IRON); b.cyl(-.7, .9, -3.6, .12, 2, IRON, { rx: PI / 2, mid: true });
    sub('lever', .7, 1.4, -2.6, s => { s.box(0, 0, .5, .1, .1, 1.5, 0xb4472f, { rx: .35 }); s.cyl(0, .02, 0, .1, .3, BRASS, { rz: PI / 2, mid: true }); })(b); b.act(.7, 1.3, -1.7, .6, () => g.d.used.pump ? 'The pump has given all it has today' : 'Pull the lever', () => api.pump()); b.cyl(-.7, 1.3, -2.18, .22, .05, PAPER, { rx: PI / 2, mid: true }); for (const u of [-2.5, 2.5]) { const [x, z] = at(1, u, .35); b.cyl(x, 0, z, .12, 4, IRON); } crate(b, -3.6, -3.6); b.spot(-3.6, .62, -3.6).spot(3.4, .02, 0); },
  darkroom(b, X) { const { g, api, cell } = X; table(b, 0, -3.8, 4.4, .9, .9, DARK); for (let i = 0; i < 3; i++) { b.box(-1.4 + i * 1.1, .9, -3.8, .8, .1, .6, 0xe4e4dc); b.box(-1.4 + i * 1.1, .96, -3.8, .7, .05, .5, 0x5a2a2a, { line: .4 }); } b.line(-4.4, 2.5, -2.6, 4.4, 2.5, -2.6); for (let i = 0; i < 7; i++) b.box(-3.4 + i * 1.1, 2.1, -2.6, .34, .4, .01, i % 3 ? 0x8d8a80 : 0x4d4c48, { line: .7 });
    wpic(b, 3, 0, 1.95, 3.4, 2.9, (x, w, h) => { x.strokeStyle = '#b8ffd8'; x.lineWidth = .7; const s = 9.6, ox = 26, oy = 7; for (let i = 0; i <= 5; i++) { x.beginPath(); x.moveTo(ox + i * s, oy); x.lineTo(ox + i * s, oy + 7 * s); x.stroke(); } for (let i = 0; i <= 7; i++) { x.beginPath(); x.moveTo(ox, oy + i * s); x.lineTo(ox + 5 * s, oy + i * s); x.stroke(); }
      txt(x, 'Landing', ox + 2.5 * s, oy + 6.5 * s, 2.5, { c: '#b8ffd8' }); txt(x, '×', ox + (SOL.buried.c + .5) * s, oy + (6.5 - SOL.buried.r) * s + .5, 13, { c: '#e8fff4' }); txt(x, 'under the floor. any floor.  J. O.', 50, h - 6, 5, { c: '#b8ffd8', it: 1 }); }, { name: 'glow', hidden: !cell.dark, glow: 1.4, res: 200 });
    wact(b, 1, .6, 1.4, .1, .4, () => cell.dark ? 'Switch the lamp on' : 'Switch the lamp off', () => api.dark()); wbox(b, 1, .6, 1.3, .16, .24, .06, BRASS); wact(b, 3, 0, 1.9, .1, 1, () => cell.dark ? 'Read the glowing wall' : null, () => api.doc('glow'), { far: 5 }); b.spot(1.9, .92, -3.8).spot(3.6, .02, -2); },

  gallery(b, X) { [['Linnet', 3, -1.9, .5], ['Kittiwake', 3, 1.9, .16], ['Petrel', 1, -1.9, .66], ['Erne', 1, 1.9, .32]].forEach(([n, d, u, l]) => { framed(b, d, u, 2.1, 1.9, 1.8, boat(n, l), BRASS); wact(b, d, u, 2.05, .1, .85, `“${n}”`, () => X.api.say(`“${n}”. The water stands ${{ Kittiwake: 'right down at the foot of the post', Erne: 'a third of the way up the post', Linnet: 'half way up the post', Petrel: 'two thirds of the way up the post' }[n]}.`)); }); b.box(0, .0, 0, 0, 0, 0, 0, { line: 0 });
    for (const x of [-2, 2]) { b.foot(x, 0, .6, 2, 0, true, true); b.box(x, .38, 0, .6, .12, 2, 0xb05a45); for (const z of [-.8, .8]) b.box(x, 0, z, .5, .38, .08, DARK); } rug(b, 0, 0, 1.5, 7.4, 0x5c2f2a, 0x8a4a3e); b.spot(-2, .52, .5).spot(2, .52, -.4); },
  chart(b, X) { shelf(b, 3, 1.9, 3.4, 1.1, 0x3c5a72, 'tins'); table(b, -1.9, -.4, 2.2, 3.2, .95, DARK); b.box(-1.9, .95, -.4, 1.9, .015, 2.7, PAPER); b.pic(-1.9, .975, -.4, 1.8, 2.6, 0, (x, w, h) => { paper(x, w, h, '#dfe5dc'); x.strokeStyle = '#6d99a6'; x.lineWidth = .6; for (let i = 0; i < 10; i++) { x.beginPath(); x.ellipse(50, h * .42, 8 + i * 6, 6 + i * 7, .4, 0, 7); x.stroke(); } x.fillStyle = '#d9c68c'; x.beginPath(); x.ellipse(50, h * .42, 9, 7, .4, 0, 7); x.fill(); x.strokeStyle = '#a02868'; x.beginPath(); x.arc(50, h * .42, 4, 0, 7); x.stroke(); txt(x, 'Carrow Lt.', 66, h * .35, 5.5, { it: 1, c: '#a02868' }); txt(x, 'Fl(▒)▒▒ 15s 31m', 71, h * .39, 5, { it: 1, c: '#a02868' }); txt(x, 'CARROW STACK', 50, 12, 8); txt(x, 'surveyed again', 50, 21, 4.5, { it: 1 }); }, { rx: -PI / 2, res: 300, flat: 1 });
    b.act(-1.9, 1, -.4, .9, 'Study the chart', () => X.api.doc('chartnote')); [-3, 3].forEach((u, i) => framed(b, 0, u, 2.3, 1.6, 1.6, (x, w, h) => { paper(x, w, h, ['#cfdcd8', '#e0dac0'][i]); x.strokeStyle = '#2f5f68'; for (let k = 0; k < 9; k++) { x.strokeRect(20 + (k * 37 + i * 19) % 50, 14 + (k * 23 + i * 31) % 55, 12 + k % 3 * 5, 9 + k % 4 * 4); } txt(x, ['1904', '1922'][i], 50, h - 8, 7, { it: 1 }); }));
    wbox(b, 0, 3, 0, 1.6, .9, .7, 0x3c5a72, { solid: true }); for (let i = 0; i < 4; i++) wbox(b, 0, 3, .06 + i * .21, 1.4, .17, .03, 0xd3cfb6, { inset: .7 }); b.ball(3.5, .75, 3.4, .42, 0x5f8f9a); b.ring(3.5, .75, 3.4, .5, .02, BRASS, { rz: .4 }); b.cyl(3.5, 0, 3.4, .2, .3, WOOD, { solid: true }); b.spot(-1.2, .99, .8).spot(3, .92, -4); },
  clock(b, X) { const { g, api } = X; wbox(b, 1, 0, 0, 1.1, 2.3, .6, 0x5b3a28, { solid: true }); wbox(b, 1, 0, 2.3, 1.3, 1.2, .7, 0x6b4434); wbox(b, 1, 0, .5, .6, 1.5, .02, 0x2a2420, { inset: .6 }); b.cyl(3.88, .75, 0, .16, .03, BRASS, { rz: PI / 2, mid: true }); b.box(3.88, .8, 0, .02, 1.1, .03, BRASS); b.pic(3.78, 2.9, 0, .95, .95, -PI / 2, (x, w, h) => { x.fillStyle = '#efe9d4'; x.beginPath(); x.arc(50, 50, 48, 0, 7); x.fill(); x.lineWidth = 2; x.strokeStyle = '#3a2a1c'; x.stroke(); ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => txt(x, n, 50 + Math.sin(i * PI / 6) * 38, 51 - Math.cos(i * PI / 6) * 38, 10)); });
    sub('hands', 3.755, 2.9, 0, s => { s.box(0, -.02, 0, .01, .24, .04, INK); })(b); sub('minute', 3.74, 2.9, 0, s => s.box(0, -.02, 0, .01, .38, .025, INK))(b);
    b.act(3.8, 2.6, 0, .8, 'Turn the hands', () => api.clock(), { far: 3.6 }); wbox(b, 1, 0, .28, .7, .16, .02, BRASS, { inset: .6 }); b.act(3.85, .5, .0, .45, 'Read the engraving', () => api.doc('clocknote'));
    for (let i = 0; i < 5; i++) { const u = -3 + i * 1.5, r = .28 + i % 3 * .08, [x, z] = at(3, u, .08); b.cyl(x, 2 + i % 2 * .5, z, r, .08, [WOOD, BRASS, IRON][i % 3], { rz: PI / 2, mid: true, seg: 18 }); b.cyl(x + .05, 2 + i % 2 * .5, z, r * .85, .04, PAPER, { rz: PI / 2, mid: true, seg: 18 }); b.box(x + .08, 2 + i % 2 * .5, z, .01, r * .6, .02, INK, { rx: 2.2 }); b.box(x + .08, 2 + i % 2 * .5, z, .01, r * .45, .025, INK, { rx: -1.3 }); }
    wbox(b, 3, 0, 0, 4, .8, .5, WOOD, { solid: true }); rug(b, 0, 0, 1.4, 7, 0x6b4434, 0xbfa468); b.spot(-3.9, .82, 1).spot(-3.9, .82, -.8); },
  conservatory(b, X) { const { api } = X; for (const [x, z, s] of [[3.7, -3.6, 1.5], [3.6, -1.9, 1.1], [3.8, 1.9, 1.4], [3.6, 3.6, 1.2], [-3.7, -3.7, 1.4], [-3.6, 3.6, 1.2], [2.5, -3.8, .9]]) fern(b, x, z, s, [0xa75d41, 0x47717a][Math.round(s * 10) % 2]); table(b, 2.9, 0, 1, 1.8, .7, 0xe2e4da); b.box(2.9, .7, .2, .6, .25, .4, 0xa75d41); for (let i = 0; i < 6; i++) b.box(2.7 + i * .08, .95, .1 + i % 2 * .15, .02, .35, .02, 0x5f8d57, { rz: (i - 3) * .1 }); wbox(b, 1, 0, 1.3, 4.6, 2.1, .03, 0xd8e8e2, { glow: .35 }); for (let i = 0; i < 7; i++) wbox(b, 1, -2.25 + i * .75, 1.25, .07, 2.2, .07, 0xe2e4da); for (const y of [1.25, 2.3, 3.4]) wbox(b, 1, 0, y, 4.7, .07, .07, 0xe2e4da); b.spot(2.9, .72, -.6).spot(-3.6, .02, 0); },
  cistern(b, X) { const { api } = X; for (const [x, z, w, d] of [[0, -1.35, 3, .3], [0, 1.35, 3, .3], [-1.35, 0, .3, 2.4], [1.35, 0, .3, 2.4]]) b.box(x, 0, z, w, .5, d, 0x8fa3a5); b.foot(0, 0, 3, 3, 0, true, true, false); for (const [x, z, w, d] of [[0, -1.5, 3, .1], [0, 1.5, 3, .1], [-1.5, 0, .1, 3], [1.5, 0, .1, 3]]) b.box(x, -11, z, w, 11, d, 0x4d6468, { line: .5 }); for (let i = 1; i < 11; i++) for (const s of [-1, 1]) { b.line(-1.45, -i, s * 1.44, 1.45, -i, s * 1.44, .6); b.line(s * 1.44, -i, -1.45, s * 1.44, -i, 1.45, .6); }
    sub('bottle', .2, 0, .1, s => { s.cyl(0, 0, 0, .1, .3, 0x4f9a72, { rz: PI / 2 - .25, mid: true, glow: .25 }); s.cyl(-.2, .05, 0, .04, .12, 0x4f9a72, { rz: PI / 2 - .25, mid: true, seg: 8 }); s.cyl(-.27, .07, 0, .035, .05, 0xb99b6a, { rz: PI / 2 - .25, mid: true, seg: 8 }); })(b);
    b.act(0, .45, 1.35, .4, 'Read the kerb', () => api.doc('wellnote')); b.act(.1, .3, 0, .8, () => X.g.s.tallies.lindqvist ? null : X.g.bottleUp ? 'Reach for the bottle' : 'Look down the well', () => api.bottle()); for (const [x, z] of [[-3.7, -3.7], [3.7, -3.7]]) b.cyl(x, 0, z, .14, 4, IRON); wbox(b, 0, 0, 2.2, 7.4, .2, .2, IRON); wbox(b, 3, 0, 0, 2, .5, .5, 0x47717a, { solid: true }); b.spot(-3.9, .53, .3).spot(3.7, .02, -2.6); },
  lookout(b, X) { b.foot(0, -2.6, 1, 1, 0, true, true); for (let i = 0; i < 3; i++) b.box(Math.sin(i * 2.09) * .28, 0, -2.6 + Math.cos(i * 2.09) * .28, .06, 1.25, .06, WOOD, { rx: -Math.cos(i * 2.09) * .22, rz: Math.sin(i * 2.09) * .22 }); b.cyl(0, 1.4, -2.75, .11, 1.3, BRASS, { rx: PI / 2 - .12, mid: true, top: .75 }); b.cyl(0, 1.49, -2.05, .05, .2, BRASS, { rx: PI / 2 - .12, mid: true, seg: 10 }); wbox(b, 0, 0, 1, 5, 2.3, .04, 0xc3d8da, { glow: .3 }); for (let i = 0; i < 7; i++) wbox(b, 0, -2.5 + i * .833, .95, .08, 2.4, .08, 0xe2e4da); for (const y of [.95, 3.25]) wbox(b, 0, 0, y, 5.1, .08, .1, 0xe2e4da);
    b.act(0, 1.45, -2.4, .55, 'Look through the telescope', () => X.api.doc(X.g.s.lit ? 'scope2' : 'scope')); wbox(b, 3, 0, 0, 3, .5, .6, 0x5b7480, { solid: true }); chair(b, 3.2, -1, -.6); table(b, 3.4, 2, 1, 1.6); b.box(3.4, .78, 2, .5, .03, .7, PAPER, { ry: .2 }); b.spot(3.3, .8, 1.5).spot(-3.8, .53, 0); },
  model(b, X) { b.foot(-1, -1.4, 3.4, 3, 0, true, true); b.box(-1, 0, -1.4, 3.2, .7, 2.8, DARK); b.box(-1, .7, -1.4, 3.4, .06, 3, WOOD); b.box(-1, .76, -1.4, 3.3, .05, 2.9, 0x3f7f8c); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) if (Math.abs(i - 1.5) > .6 || Math.abs(j - 2.5) > 1) { b.prism(-2.2 + i * .8, .8, -2.5 + j * .44, .22, .05, .3, 0x35707c, { line: .45 }); } b.cyl(-1, .8, -1.4, .5, .34, 0x9a9480, { top: .7, seg: 9 }); b.box(-1, 1.14, -1.4, .44, .16, .34, 0xe4e0cc); b.prism(-1, 1.3, -1.4, .5, .12, .36, 0x5c4a44); b.cyl(-.9, 1.3, -1.4, .05, .26, 0xe4e0cc, { seg: 8 }); b.half(-.9, 1.56, -1.4, .055, 0x3d7a55, { glow: X.g.s.lit ? 1.4 : 0 });
    b.act(-1, .95, -1.4, 1, 'Look closely at the model', () => X.api.doc('modelnote')); shelf(b, 0, 3, 2.2, 2.4); wbox(b, 3, 2, 0, 2.4, .85, .5, 0x4b6258, { solid: true }); for (let i = 0; i < 4; i++) { const [x, z] = at(3, 1.2 + i * .5, .25); b.prism(x, .85, z, .24, .2, .3, 0xc9b58a); } b.spot(3.6, .02, 3.6).spot(-3.8, .02, -.2); },

  lamp(b, X) { const { g, api } = X; b.cyl(0, 0, 0, 1.25, .5, 0x4a5558, { seg: 20, solid: true }); b.cyl(0, .5, 0, .5, .5, BRASS); const col = g.s.lit ? 0x7fe0a0 : 0x9dbdb6, gl = g.s.lit ? .9 : .05;
    sub('lens', 0, 1, 0, s => { for (let i = 0; i < 9; i++) { const y = i * .22, r = .95 - Math.abs(i - 4) * .1; s.cyl(0, y, 0, r, .17, col, { seg: 16, glow: gl, line: .8, open: true }); } for (let i = 0; i < 4; i++) s.box(Math.cos(i * PI / 2) * 1, 0, Math.sin(i * PI / 2) * 1, .06, 2, .06, BRASS); s.cyl(0, 2, 0, .7, .12, BRASS, { top: .6 }); })(b); b.ball(0, 2, 0, .2, g.s.lit ? 0xd0ffe0 : 0x444c48, { glow: g.s.lit ? 2 : 0 });
    b.box(0, .5, 1.35, 1, .5, .5, IRON, { solid: false }); b.box(0, 0, 1.35, .9, .5, .4, IRON, { solid: true }); for (let i = 0; i < 3; i++) b.cyl(-.3 + i * .3, .78, 1.62, .1, .04, BRASS, { rx: PI / 2, mid: true }); b.act(0, .85, 1.6, .6, () => g.s.lit ? 'The lamp is lit' : 'Set the lamp', () => api.lamp());
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) wbox(b, 0, s * (.6 + i * 1.1), .7, .08, 2.8, .1, 0xc8c8bc); wbox(b, 0, 0, .9, 8.4, 2.5, .03, 0xb8ccd0, { glow: .3 }); for (const y of [.8, 3.4]) wbox(b, 0, 0, y, 8.6, .1, .12, 0xc8c8bc); for (const [x, z] of [[-3.8, -3.8], [3.8, -3.8]]) barrel(b, x, z, .3, .7); shelf(b, 2, -3, 1.6, 1.6, 0x7a3a2c, 'tins'); b.spot(3.8, .72, -3.8); },
};
const LOWERF = -5;

export function buildRoom(X, open) {
  const room = ROOMS[X.cell.id], b = new Build();
  shell(b, room, open, { hole: ['landing', 'cistern'].includes(room.id) ? 1.5 : 0 });
  F[room.id](b, X);
  if (!['landing', 'cistern', 'lamp', 'chapel'].includes(room.id)) hang(b, room);
  if (room.id === 'landing') for (const s of [-1, 1]) { b.box(s * 4.3, 2.3, 2.6, .3, .06, .12, BRASS); b.ball(s * 4.1, 2.45, 2.6, .12, 0xffe0a8, { glow: 1.1, line: 0 }); }
  plate(b, room);
  for (const p of [[3.6, .02, 2.6], [-3.4, .02, 2.8], [2.8, .02, -2.4]]) b.spots.push(p);
  return b;
}

// just the outlines, for plans on cards and the map
const plans = {};
export function planOf(id, g) {
  return plans[id] ||= (() => { const b = new Build(); try { F[id](b, { g, api: {}, cell: {}, c: 0, r: 0 }); } catch (e) { console.warn(id, e); } return b.plan; })();
}

export function doorLeaf(b, col) { // hinge at x=0, leaf runs to +x
  b.box(.74, .02, 0, 1.46, 2.46, .07, col); for (const [y, h] of [[.25, .8], [1.3, .95]]) for (const x of [.42, 1.06]) for (const s of [-1, 1]) b.box(x, y, s * .035, .46, h, .02, col, { jitter: .08, line: .8 });
  for (const s of [-1, 1]) b.ball(1.34, 1.05, s * .08, .045, BRASS); return b;
}

// ---- under the Landing
export function buildRegister(X) {
  const { g, api } = X, b = new Build(), look = { wall: 0x6f8a8c, dado: 0x43595d, floor: ['tile', 0x5f7476], lamp: 0xffd9a0 };
  shell(b, look, ['none', 'wall', 'wall', 'wall']); hang(b, look);
  for (let i = 0; i < 12; i++) wbox(b, 2, -4 + i * .32 + .6, i * .3, .34, .12, 1.4, 0x7f908e, { line: .8 }); b.solids.push([-.2, 3, 4.5, 4.5]); wact(b, 2, -1.6, 1.2, 1.4, .9, 'Go back up', () => api.up());
  // the shelf and book
  b.box(-3, 0, -1, 1.3, 1, 2.2, 0x7f908e, { solid: true }); b.box(-3, 1, -1, .75, .06, 1, 0x5b3d2c); b.box(-3, 1.06, -1, .7, .03, .94, PAPER); b.act(-3, 1.15, -1, .6, 'Open the register', () => api.register());
  for (let i = 0; i < 8; i++) { const s = SURVEYORS[i], z = -3.2 + i * .62; b.box(-4.38, 1.9, z, .2, .04, .03, IRON); wpic(b, 3, -z, 2.35, .56, .2, (x, w, h) => { paper(x, w, h, '#cfd2c4'); txt(x, i ? String(s.year) : g.s.named ? 'Marl' : '▒▒▒▒', 50, h / 2 + 1, 20, { it: 1 }); }); if (g.s.tallies[s.id] || (!i && g.s.named)) sub('t' + i, -4.28, 1.76, z, t => { t.cyl(0, 0, 0, .1, .03, BRASS, { rz: PI / 2, mid: true, glow: .4 }); })(b); }
  // the sea door
  const wall = (x, w) => { b.box(x, 0, -4.65, w, 1.1, .3, look.dado, { line: 0 }); b.box(x, 1.1, -4.65, w, 2.9, .3, look.wall, { line: 0 }); b.solids.push([x - w / 2, -4.8, x + w / 2, -4.5]); };
  wall(-3.25, 2.5); wall(3.25, 2.5); b.box(0, 3.3, -4.65, 4, .7, .3, look.wall, { line: 0 }); for (const s of [-1, 1]) b.box(s * 2.08, 0, -4.5, .2, 3.4, .2, 0x8fa3a5); b.box(0, 3.3, -4.5, 4.4, .24, .2, 0x8fa3a5);
  for (const s of [-1, 1]) sub(s < 0 ? 'seaL' : 'seaR', s * 2, 0, -4.62, d => { for (let i = 0; i < 4; i++) d.box(-s * (.25 + i * .5), .02, 0, .49, 3.26, .14, 0x3d5f66, { jitter: .15 }); for (const y of [.5, 1.6, 2.7]) d.box(-s * 1, y, .08, 1.96, .14, .05, IRON); d.ring(-s * 1.75, 1.45, .12, .13, .025, BRASS); })(b);
  b.act(0, 1.4, -4.4, 1.2, () => g.s.sea ? null : 'Try the sea door', () => api.seaDoor());
  for (let i = 0; i < 5; i++) b.box(3.9, 0, -3 + i * .9, .5 + i % 2 * .3, .3 + i % 3 * .25, .6, 0x4d6468, { ry: i, jitter: .2 }); b.solids.push([3.3, -3.6, 4.5, 1.2]);
  return b;
}

// ---- Carrow: one road, four streets of doors, 24 households
export const ROAD = 62;
export function buildVillage(X) {
  const { g, api } = X, b = new Build(), st = Object.entries(STREETS);
  for (let z = 0; z < 31; z++) for (let x = 0; x < 6; x++) b.box(-3.75 + x * 1.5, -.1, -1 - z * 2, 1.5, .1, 2, 0x86918c, { jitter: .22, line: .45 });
  b.box(-12, -.3, -31, 15, .2, 70, 0x9a9678, { line: 0 }); b.box(12, -.3, -31, 15, .2, 70, 0x9a9678, { line: 0 });
  NAMED.forEach((id, i) => {
    const s = i % 2 ? 1 : -1, z = -3 - Math.floor(i / 2) * 4.7, room = ROOMS[id], lit = !!g.s.drawn[id], h = 3.2 + (i * 7 % 5) * .35, street = STREETS[room.street], x = s * 6.9, fx = s * 4.68, ry = -s * PI / 2;
    b.box(x, 0, z, 4.4, h, 4.4, [0xd5d6ca, 0xc3cbc8, 0xcfc4ac, 0xb7bfbb][i * 3 % 4], { solid: true, jitter: .08 }); b.prism(x, h, z, 4.9, 1.6, 4.5, [0x55656b, 0x6b5a50][i % 2]); b.box(x + s * .9, h + .5, z + 1, .6, 1.6, .6, 0x9a7a66); if (lit) b.ball(x + s * .9, h + 2.4, z + 1, .22, 0xdfe5e2, { line: .5, sx: 1.4 });
    b.box(fx, 0, z - .8, .12, 2.15, 1.02, street.door); b.box(fx - s * .02, 2.15, z - .8, .2, .12, 1.3, 0xe4e4dc); b.ball(fx - s * .1, 1, z - .45, .05, BRASS);
    for (const [wy, wz] of [[1, 1], [h - 1.15, -.8], [h - 1.15, 1]]) { b.box(fx + s * .03, wy, z + wz, .1, 1, .95, lit ? 0xffcf7a : 0x2a3a40, { glow: lit ? 1 : 0 }); b.box(fx - s * .03, wy + .48, z + wz, .06, .05, .95, 0xe4e4dc, { line: .6 }); b.box(fx - s * .03, wy, z + wz, .06, 1, .05, 0xe4e4dc, { line: .6 }); b.box(fx - s * .04, wy - .1, z + wz, .24, .08, 1.15, 0xe4e4dc); }
    b.pic(fx - s * .08, 2.45, z - .8, 1.1, .26, ry, (c, w, hh) => { c.fillStyle = '#223a42'; c.fillRect(0, 0, w, hh); txt(c, `${room.no} ${street.name}`, 50, hh / 2 + 1, 12, { c: '#e8e8dc' }); }, { flat: 1 });
    b.act(fx, 1.2, z - .8, .8, () => lit ? `Knock at ${room.no} ${street.name}` : `${room.no} ${street.name}, dark`, () => api.say(lit ? KNOCK[i % KNOCK.length].replace('%', room.name.toLowerCase().replace('keeper’s ', '')) : 'Nobody has drawn this one yet.'));
    if (i % 3 === 0) { b.cyl(s * 4, 0, z + 2.35, .07, 3, IRON, { solid: true }); b.ball(s * 4, 3.1, z + 2.35, .18, 0xc8ffd8, { glow: 1 }); } if (i % 4 === 1) crate(b, s * 4.2, z + 2.2, .6, .3); });
  // the far end: a wall of weed, a drawing board, and one more door
  const e = -ROAD + 1; b.box(0, 0, e - 2.2, 9.5, 3.9, 4, 0xe0dfd0, { solid: true }); b.prism(0, 3.9, e - 2.2, 10, 2, 4.4, 0x3d5a50); const home = g.allDrawn; b.box(0, 0, e - .18, 1.2, 2.3, .14, 0x3d7a55, home ? { glow: .15 } : {}); for (const x of [-2.6, 2.6]) { b.box(x, 1, e - .2, 1.4, 1.2, .1, home ? 0xffcf7a : 0x2a3a40, { glow: home ? 1.1 : 0 }); b.box(x, 1, e - .12, .05, 1.2, .05, 0xe4e4dc); b.box(x, 1.6, e - .12, 1.4, .05, .05, 0xe4e4dc); }
  b.act(0, 1.2, e, .9, 'Knock', () => api.prowse()); b.pic(0, 2.65, e - .1, 1.2, .3, 0, (c, w, h) => { c.fillStyle = '#223a42'; c.fillRect(0, 0, w, h); txt(c, 'E. Prowse', 50, h / 2 + 1, 14, { c: '#e8e8dc', it: 1 }); }, { flat: 1 });
  const bz = -ROAD + 8; b.foot(-1.8, bz, 1.6, .8, 0, true, true); for (const s of [-1, 1]) b.box(-1.8 + s * .6, 0, bz, .08, 1.5, .08, WOOD, { rx: .2 }); b.box(-1.8, 1.1, bz, 1.7, 1.2, .06, WOOD, { rx: -.35 }); b.pic(-1.8, 1.7, bz + .1, 1.5, 1.02, 0, (c, w, h) => { paper(c, w, h); c.strokeStyle = '#1d2d34'; for (let i = 0; i < 23; i++) if (g.s.drawn[NAMED[i]]) c.strokeRect(12 + i % 6 * 13, 12 + Math.floor(i / 6) * 12, 12, 11); }, { rx: -.35, flat: 1 }); b.act(-1.8, 1.6, bz, .9, 'Your chart', () => api.board());
  b.box(-4.75, 0, -31, .1, 0.01, 1, 0, { line: 0 }); b.solids.push([-5.4, -70, -4.6, 2], [4.6, -70, 5.4, 2]);
  b.box(0, 4.1, 5, 15, 7, 10, 0x6f776f); b.box(-7, -.2, 5, 5, 6, 10, 0x7c837a); b.box(7, -.2, 5, 5, 6, 10, 0x7c837a); b.box(1, 11, 5, 9, 4, 6, 0xd5d6ca); b.prism(1, 15, 5, 7, 2.2, 9.6, 0x55656b, { ry: PI / 2 }); b.cyl(-2.6, 11, 5, 1.2, 8, 0xe0e2d8); b.cyl(-2.6, 19, 5, 1, 1.4, 0x9ff0be, { glow: 1 }); b.half(-2.6, 20.4, 5, 1.2, 0x3d5a50);
  b.act(0, 1.2, 1.2, .01, null, () => {});
  return b;
}
const KNOCK = ['“It’s open. Mind the %, I’ve only just had it back.”', 'Somebody laughs. A chair scrapes. “Who’s that, then?”', '“Is that the surveyor? Come in, come in, you know where everything is.”', 'A child’s voice: “It’s the one who draws us!”', '“You hung my % the wrong way round on Tuesday. I rather liked it.”'];

// ---- the island from the boat, for the title
export function buildIsland() {
  const b = new Build(), W = [0xd5d6ca, 0xc3cbc8, 0xcfc4ac];
  for (const [x, y, z, r, h, t, seg, ry] of [[0, -4, 0, 17, 8.4, .86, 9, .2], [-3, 3.6, .3, 13, 3.6, .92, 8, .5], [4, 6.4, -1.4, 9.5, 3.8, .88, 7, .1], [3.4, 9, -2.4, 7.4, 4, .9, 7, .9], [-15, -3, 3, 5, 6, .7, 6, .4], [17, -4, 2, 5, 7.4, .65, 6, 1], [12, -4, 6, 5, 6.4, .7, 5, 0]]) b.cyl(x, y, z, r, h, 0x9aa294, { top: t, seg, ry, jitter: .12 });
  // the house climbs the rock, a terrace to a row
  [[-9, 7, 4.5, 6, 3.4, 5], [-4, 7, 4.2, 5, 4.4, 5], [1, 7, 4, 5, 5.2, 5.4], [6.4, 10, 2, 6, 3.4, 5], [1.4, 12.2, 0, 6, 3.4, 5.6], [-4.4, 11.4, .6, 5.6, 3, 5], [4.6, 13.4, -1.6, 7, 4, 6], [-1, 15.6, -1.4, 5, 3.4, 5]].forEach(([x, y, z, w, h, d], i) => {
    b.box(x, y, z, w, h, d, W[i % 3], { jitter: .08 }); b.prism(x, y + h, z, w + .5, 1.7, d + .5, i % 2 ? 0x55656b : 0x6b5046); const n = Math.floor(w / 1.5); for (let k = 0; k < n; k++) { const wx = x - w / 2 + (k + .5) * w / n; b.box(wx, y + h - 1.9, z + d / 2 + .02, .7, 1.1, .08, 0x2f474f); b.box(wx, y + h - 1.4, z + d / 2 + .07, .7, .06, .04, 0xe4e4dc, { line: .5 }); } if (i % 2) b.box(x + w * .3, y + h + .6, z, .7, 1.9, .7, 0x9a6a54); });
  b.cyl(1.6, 17, -2.6, 1.6, 7.6, 0xe2e3da, { top: .82, seg: 18 }); b.cyl(1.6, 24.6, -2.6, 1.7, .3, 0x4a5558, { seg: 18 }); b.cyl(1.6, 24.9, -2.6, 1.05, 1.9, 0x8fa9a6, { seg: 12 }); for (let i = 0; i < 8; i++) b.cyl(1.6 + Math.cos(i * PI / 4) * 1.5, 24.9, -2.6 + Math.sin(i * PI / 4) * 1.5, .04, .8, IRON, { seg: 5, line: .5 }); b.half(1.6, 26.8, -2.6, 1.25, 0x3d5a50); b.cyl(1.6, 27.9, -2.6, .05, 1.2, IRON, { seg: 5 });
  for (let i = 0; i < 16; i++) b.box(-2 + i * .1, .2 + i * .43, 16.4 - i * .72, 1.9, .22, .5, 0xa3aaa2, { ry: .05 }); b.box(-2.2, .1, 19, 2.2, .25, 6, WOOD); for (const [x, z] of [[-3.2, 17], [-1.2, 17], [-3.2, 21.6], [-1.2, 21.6]]) b.cyl(x, -2, z, .12, 3.2, DARK, { seg: 7 });
  for (let i = 0; i < 9; i++) { const a = i * 1.7; b.cyl(Math.cos(a) * (20 + i % 3 * 3), -2, Math.sin(a) * 15 + 1, 1.4 + i % 3 * .5, 2.6 + i % 2, 0x8b9488, { top: .5, seg: 5, ry: a, jitter: .15 }); }
  return b;
}
