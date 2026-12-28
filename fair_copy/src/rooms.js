// Rooms, the house's outside, the grounds and the village. Written as if you walk in from the south (+z) and north is -z; the world turns it.
import { Build, THREE } from './gfx.js';
import { ROOMS, STREETS, SURVEYORS, NAMED, GROUNDS, TOWER, START } from './data.js';
import { S, furnish, openBook, letter, candle, plant, chairAt, tree, figure, txt, paper, INK, BRASS, WOOD, DARK, IRON, PAPER, STONE, LEAF, RIBBON, ART } from './furniture.js';
export const H = 4, HALF = 4.5;
const PI = Math.PI, DV = [[0, -1], [1, 0], [0, 1], [-1, 0]], RT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const FACE = [0, -PI / 2, PI, PI / 2];
const at = (d, u, inset) => [DV[d][0] * (HALF - inset) + RT[d][0] * u, DV[d][1] * (HALF - inset) + RT[d][1] * u];
function wbox(b, d, u, y, w, h, dep, col, o = {}) { const inset = (o.inset || 0) + dep / 2, [x, z] = at(d, u, inset), t = d % 2; return b.box(x, y, z, t ? dep : w, h, t ? w : dep, col, o); }
function wpic(b, d, u, y, w, h, fn, o = {}) { const [x, z] = at(d, u, o.inset ?? .06); return b.pic(x, y, z, w, h, FACE[d], fn, o); }
function framed(b, d, u, y, w, h, fn, col = DARK, o = {}) { wbox(b, d, u, y - h / 2 - .08, w + .16, h + .16, .05, col); return wpic(b, d, u, y, w, h, fn, { inset: .07, ...o }); }
function wact(b, d, u, y, inset, r, label, run, o) { const [x, z] = at(d, u, inset); return b.act(x, y, z, r, label, run, o); }

const sub = (name, x, y, z, fn) => b => b.sub(name, x, y, z, fn);
const crate = (b, x, z, s = .7, ry = 0) => { b.box(x, 0, z, s, s * .85, s, 0x9b7a50, { ry, solid: true, jitter: .1 }); b.box(x, s * .3, z, s + .03, .07, s + .03, 0x7d5f3c, { ry, line: .6 }); };
const TRIM = 0xe2e4da, GLASS = 0x9fc4c0;

function shell(b, look, open, H = 4, o = {}) {
  const [kind, fc] = look.floor, q = (x, z, w, d, c, l = .5, j = .16) => b.box(x, -.1, z, w, .1, d, c, { jitter: j, line: l });
  if (kind === 'board') for (let i = 0; i < 18; i++) { const x = -4.25 + i * .5, s = [1.3, -2, .2, 2.4, -.9][i % 5]; q(x, (-4.5 + s) / 2, .5, s + 4.5, fc); q(x, (4.5 + s) / 2, .5, 4.5 - s, fc); }
  else if (kind === 'grass') { q(0, 0, 9, 9, fc, 0, 0); for (let i = 0; i < 70; i++) { const x = (i * 37 % 89) / 10 - 4.4, z = (i * 53 % 87) / 10 - 4.3; for (const k of [-.04, .03]) b.line(x, 0, z, x + k, .1 + i % 3 * .03, z, .8); } for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { b.cyl(s * (i * 1.25 + .7), .0, 0, .36, .02, 0xb8b3a2, { seg: 7, ry: i }); b.cyl(0, .0, s * (i * 1.25 + .7), .36, .02, 0xb8b3a2, { seg: 7, ry: i }); } }
  else if (kind === 'marble') { for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) q(i - 4, j - 4, 1, 1, fc, .4, .05); for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) b.box(i - 4.5, 0, j - 4.5, .32, .006, .32, 0x2f3d42, { ry: PI / 4, line: .5 }); }
  else for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) q(i - 4, j - 4, 1, 1, kind === 'check' && (i + j) % 2 ? 0x55676c : fc);
  if (!o.sky) { b.box(0, H, 0, 9.2, .1, 9.2, 0xd6d8cf, { line: 0 }); const T = look.type, pale = 0xe6e4d6; if (H === 4) { if (/food|work|shop|grim|green/.test(T)) for (const x of [-2.6, 0, 2.6]) b.box(x, H - .22, 0, T === 'grim' ? .36 : .22, .22, 9, look.dado, { line: .7 }); else if (T === 'fine' || T === 'study') { for (const u of [-1.5, 1.5]) { b.box(u, H - .16, 0, .24, .16, 9, T === 'fine' ? pale : look.dado, { line: .7 }); b.box(0, H - .15, u, 9, .15, .24, T === 'fine' ? pale : look.dado, { line: .7 }); } }
    else if (T === 'hall') for (let i = 0; i < 5; i++) b.box(0, H - .14, -3.6 + i * 1.8, 9, .14, .2, pale, { line: .7 }); else { b.cyl(0, H - .05, 0, 1.1, .05, pale, { seg: 20 }); b.cyl(0, H - .09, 0, .6, .05, pale, { seg: 16, line: .7 }); for (const s of [-1, 1]) { b.box(s * 3.9, H - .04, 0, .08, .04, 7.8, pale); b.box(0, H - .04, s * 3.9, 7.8, .04, .08, pale); } } } }
  const lie = { inset: -1.2 };
  for (let d = 0; d < 4; d++) {
    const kd = open[d], seg = (u0, u1) => { const w = u1 - u0, u = (u0 + u1) / 2, i = { inset: -.3 };
      wbox(b, d, u, 0, w, 1.1, .3, look.dado, { ...i, line: 0 }); wbox(b, d, u, 1.1, w, H - 1.1, .3, look.wall, { ...i, line: 0 });
      wbox(b, d, u, 1.08, w, .09, .05, look.dado, { line: .8 }); wbox(b, d, u, 0, w, .2, .04, look.dado, { line: .7 }); if (o.sky) wbox(b, d, u, H, w + .1, .12, .42, 0xc9c5b4, { inset: -.36 }); else wbox(b, d, u, H - .32, w, .12, .06, look.dado, { line: .7 });
      const n = Math.floor(w / .95); if (!o.sky) for (let k = 0; k < n; k++) { const uu = u0 + (k + .5) * w / n; wbox(b, d, uu, .32, w / n - .26, .6, .02, look.dado, { line: .5, jitter: .05 }); } };
    const solid = (u0, u1, a = -.3, c = 0) => { const [x0, z0] = at(d, u0, a), [x1, z1] = at(d, u1, c); b.solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); };
    if (kd === 'none') continue;
    if (kd === 'wall') { seg(-HALF, HALF); solid(-HALF, HALF); continue; }
    const hole = (hw, lo, top, gl) => { // an opening, its frame, and the depth of the outer wall beyond it
      if (lo) wbox(b, d, 0, 0, hw * 2, lo, .3, look.dado, { inset: -.3, line: 0 }); wbox(b, d, 0, top, hw * 2, H - top, .3, look.wall, { inset: -.3, line: 0 }); if (!o.sky) wbox(b, d, 0, H - .32, hw * 2, .12, .06, look.dado, { line: .7 }); else wbox(b, d, 0, H, hw * 2, .12, .42, 0xc9c5b4, { inset: -.36 });
      const trim = lo || gl ? TRIM : look.dado; for (const s of [-1, 1]) wbox(b, d, s * (hw + .07), lo, .14, top - lo + .1, .08, trim); wbox(b, d, 0, top, hw * 2 + .4, .16, .1, trim); if (lo) wbox(b, d, 0, lo - .06, hw * 2 + .4, .08, .22, trim);
      if (kd !== 'door' && !o.free) { for (const s of [-1, 1]) wbox(b, d, s * (hw + .03), lo, .06, top - lo, .9, TRIM, { ...lie, line: .6 }); wbox(b, d, 0, top, hw * 2, .06, .9, TRIM, { ...lie, line: .6 }); wbox(b, d, 0, lo - .1, hw * 2, .1, .9, lo ? TRIM : 0xb0aa98, { ...lie, line: .6 }); }
      if (gl) { const n = Math.round(hw * 2 / .78); for (let i = 1; i < n; i++) wbox(b, d, -hw + i * hw * 2 / n, lo, .05, top - lo, .05, TRIM, { inset: -.15 }); for (const y of [.36, .72]) wbox(b, d, 0, lo + (top - lo) * y, hw * 2, .05, .05, TRIM, { inset: -.15 }); } };
    if (kd === 'door' || kd === 'exit' || kd === 'glassexit') { seg(-HALF, -.75); seg(.75, HALF); solid(-HALF, -.75); solid(.75, HALF); hole(.75, 0, 2.5); if (kd !== 'door' && !o.free) for (const s of [-1, 1]) solid(s > 0 ? .75 : -1, s > 0 ? 1 : -.75, -1.2, -.3); }
    else { const g = kd === 'glass', hw = g ? 3.6 : 1.15; seg(-HALF, -hw); seg(hw, HALF); solid(-HALF, HALF); hole(hw, g ? .4 : .9, g ? 3.35 : 3, true); } } }
const hang = (b, look, H, y = H - 1.15) => { b.cyl(0, y + .3, 0, .012, H - y - .3, IRON, { seg: 5, line: .5 }); b.cyl(0, y, 0, .24, .3, IRON, { top: .35, seg: 12 }); b.ball(0, y - .02, 0, .13, look.lamp, { glow: 1.1, line: 0 }); };
const plate = (b, room, u = -1.45) => { const s = STREETS[room.street]; wbox(b, 2, u, 1.6, .62, .24, .02, BRASS); wpic(b, 2, u, 1.72, .56, .19, (x, w, h) => { x.fillStyle = '#b8954a'; x.fillRect(0, 0, w, h); txt(x, `${room.no} ${s.name}`, w / 2, h / 2 + 1, 14, { c: '#2c2110', max: 92 }); }, { inset: .035, res: 420 }); };

// ---- the Entrance Hall: double height, a gallery round three sides, a stair that climbs to it, a chandelier over the lot
const baluster = (b, x0, z0, x1, z1, y, n) => { const L = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0); b.box((x0 + x1) / 2, y + .88, (z0 + z1) / 2, L, .07, .1, DARK, { ry }); b.box((x0 + x1) / 2, y + .06, (z0 + z1) / 2, L, .05, .07, DARK, { ry, line: .7 }); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (i % 6 && i < n) { b.cyl(x, y + .1, z, .022, .78, 0xe9e4d2, { seg: 6, line: .6 }); b.ball(x, y + .42, z, .045, 0xe9e4d2, { line: .5 }); } else { b.box(x, y, z, .11, 1.02, .11, DARK); b.ball(x, y + 1.08, z, .07, BRASS, { line: .7 }); } } };
function hall(b, X) {
  const { g, api } = X, Y = 2.85, cream = 0xe6dfc8, put = (n, x, z, ry) => { b.at(x, z, ry); S[n][3](b, X); b.foot(0, S[n][1] / 2, S[n][0] * .92, S[n][1] * .92, 0, true, true); b.home(); };
  // gallery on the west, south and east, on slim columns
  for (const [x, z, w, d] of [[-3.9, 1.65, 1.2, 5.7], [3.9, 0, 1.2, 9], [0, 3.9, 6.6, 1.2]]) { b.box(x, Y - .2, z, w, .2, d, cream); b.box(x, Y - .3, z, w - .1, .1, d - .1, DARK, { line: .6 }); }
  baluster(b, -3.32, -1.2, -3.32, 3.32, Y, 24); baluster(b, 3.32, -4.45, 3.32, 3.32, Y, 42); baluster(b, -3.32, 3.32, 3.32, 3.32, Y, 36);
  for (const [x, z] of [[3.3, -1.3], [3.3, 1.3], [3.3, 3.3], [1.35, 3.3], [-1.35, 3.3], [-3.3, 3.3], [-3.3, 1.3]]) { b.box(x, 0, z, .36, .14, .36, STONE); b.cyl(x, .14, z, .13, Y - .52, cream, { top: .85, seg: 14 }); b.cyl(x, Y - .4, z, .17, .1, BRASS, { seg: 12, line: .7 }); b.foot(x, z, .36, .36, 0, true, true); }
  // the stair: up along the back wall, a turn on the half landing, up along the side wall
  const N = 8, step = (x, y, z, w, d, run) => { b.box(x, 0, z, w, y, d, cream, { line: .7 }); b.box(x, y, z, w + (run ? .05 : 0), .05, d + (run ? 0 : .05), DARK, { line: .7 }); b.box(x, y + .05, z, run ? w + .06 : w * .62, .015, run ? d * .62 : d + .06, 0x8d2f3a, { line: .4 }); };
  for (let i = 0; i < N; i++) step(-1.45 - i * .24, .18 * (i + 1) - .05, -3.9, .24, 1.2, 1); step(-3.9, 1.57, -3.9, 1.2, 1.2, 0); for (let i = 0; i < 7; i++) step(-3.9, 1.74 + i * .18, -3.15 + i * .29, 1.2, .29, 0);
  b.box(-1.28, 0, -3.34, .17, 1.15, .17, DARK); b.ball(-1.28, 1.28, -3.34, .14, BRASS); b.box(-3.3, 0, -3.3, .16, 2.7, .16, DARK); b.ball(-3.3, 2.8, -3.3, .12, BRASS);
  for (let i = 0; i < N; i++) { const x = -1.45 - i * .24, y = .18 * (i + 1); b.cyl(x, y, -3.34, .02, .82, 0xe9e4d2, { seg: 6, line: .6 }); } b.box(-2.3, 1.7, -3.34, 2.35, .07, .1, DARK, { rz: -.64 }); for (let i = 0; i < 7; i++) b.cyl(-3.32, 1.79 + i * .18, -3.15 + i * .29, .02, .82, 0xe9e4d2, { seg: 6, line: .6 }); b.box(-3.32, 3.12, -2.25, .1, .07, 2.4, DARK, { rx: -.555 });
  b.solids.push([-4.5, -4.5, -1.25, -3.25], [-4.5, -3.3, -3.25, -1.05]); b.plan.push([-4.5, -4.5, -1.3, -3.3], [-4.5, -3.3, -3.3, -1.1]); b.line(-1.3, .8, -3.3, -1.3, .72, -3.9, 2); b.line(-1.3, .72, -3.9, -1.3, .8, -4.45, 2); for (const z of [-3.95]) b.box(z, .25, -1.03, .8, 1.9, .03, 0xd8cfb4); b.box(-3.95, .4, -1.01, .56, 1.6, .03, cream, { line: .7 }); b.act(-1.6, .9, -3.7, .55, 'Look up the stairs', () => api.say('They go up to a gallery with three doors in it. The doors are painted on.'));
  // the little door under it
  b.box(-3.26, 0, -1.62, .06, 1.95, .86, DARK); b.sub('under', -3.22, .03, -2, s => { s.box(0, 0, .38, .05, 1.85, .76, 0x3d5a50); for (const y of [.2, 1]) s.box(.03, y, .38, .02, .65, .54, 0x3d5a50, { line: .7 }); s.ball(.07, .92, .68, .035, BRASS); }); b.act(-3.2, 1.1, -1.62, .5, () => g.s.lit ? 'Go down' : 'Try the door under the stairs', () => api.down());
  // chandelier
  b.cyl(0, 4.6, 0, .02, 1.2, BRASS, { seg: 6 }); b.ball(0, 4.55, 0, .14, BRASS); for (const [r, y, n] of [[1.05, 3.95, 12], [.58, 4.4, 6]]) { b.ring(0, y, 0, r, .025, BRASS, { rx: PI / 2 }); for (let i = 0; i < n; i++) { const a = i * 2 * PI / n, x = Math.cos(a) * r, z = Math.sin(a) * r; candle(b, x, y + .03, z, true, .14); b.cyl(x, y - .02, z, .05, .04, BRASS, { top: 1.3, seg: 8, line: .6 }); if (i % 2 === 0) b.line(x, y, z, 0, 5.2, 0, .8); b.ball(x, y - .11, z, .028, 0xe8f2f0, { sy: 1.8, glow: .4, line: .5 }); } }
  // furnishings
  b.at(0, 0); S.rug[3](b, { ...X, R: { ...X.R, acc: 0x8d2f3a, dado: 0xc9a24a } }); b.home(); put('fireplace', 2.2, -4.5, 0); b.at(2.2, -4.5); ART.portrait[1](2)(b); b.home();
  b.at(4.5, 2.6, -PI / 2); S.console[3](b, X); b.foot(0, .22, 1.35, .4, 0, true, true); frame2(b, .95, .8, 1.75); letter(b, .02, .85, .24, .25); b.act(.02, .92, .24, .5, 'Read the letter', () => api.doc('letter')); b.home();
  put('clock1', 4.5, -2.1, -PI / 2); put('armchair', 3.35, -2.3, -PI / 2 - .5); put('coats', -4.5, 2.1, PI / 2); put('umbrella', -4.5, 3.35, PI / 2); put('bench', -2.45, 4.5, PI); put('vase', 2.05, 4.5, PI); put('palm', 3.95, 4.5, PI);
  for (const z of [-.2, 1.9]) { b.at(-4.5, z, PI / 2, 2.75); ART[z < 0 ? 'landscape' : 'portrait'][1](z < 0 ? 0 : 3)(b); b.home(); b.at(4.5, -z, -PI / 2, 2.75); ART[z < 0 ? 'portrait' : 'landscape'][1](z < 0 ? 4 : 2)(b); b.home(); } for (const x of [-2.2, 0, 2.2]) { b.box(x, Y, 4.46, .95, 2, .05, DARK); b.box(x, Y + .1, 4.42, .75, 1.8, .03, 0x74533a); b.ball(x + .28, Y + .95, 4.38, .035, BRASS); }
  b.box(0, .0, 3.7, 1.3, .03, .75, 0x6a5a44); b.box(0, .02, 3.7, 1.1, .015, .56, 0x7b3a30, { line: .6 });
  if (g.d.post) b.sub('post', .25, .05, 3.65, s => { s.box(0, 0, 0, .34, .01, .23, 0xf5f2e6, { ry: .3 }); s.line(-.14, .013, -.12, .02, .013, .02, 1); s.line(.02, .013, .02, .18, .013, -.06, 1); s.cyl(.02, .01, .02, .04, .012, RIBBON, { seg: 10, glow: .2 }); }); b.act(.25, .1, 3.65, .5, () => g.d.post ? 'Pick up the post' : null, () => api.post());
  // the pencil note, on a card pinned beside the front door
  b.box(1.12, 1.45, 4.47, .26, .34, .015, 0xf5f2e6); for (let i = 0; i < 6; i++) b.box(1.12, 1.5 + i * .04, 4.458, .18, .006, .004, 0x55666b, { line: 0 }); b.box(1.12, 1.74, 4.455, .05, .05, .02, RIBBON, { glow: .2 }); b.act(1.12, 1.6, 4.4, .38, 'Read the pinned card', () => api.doc('seven')); }
const frame2 = (b, w, h, y) => { b.box(0, y - h / 2, .03, w + .12, h + .12, .05, BRASS); b.box(0, y - h / 2 + .05, .06, w, h, .01, 0xc6d8da, { glow: .2 }); b.box(-.1, y - .15, .067, .03, .5, .002, 0xf0f6f5, { rz: -.6, line: 0, glow: .3 }); };

function windingStair(b, X) { // round and round a post, up through the ceiling
  b.cyl(0, 0, 0, .22, 7, STONE, { seg: 12 }); for (let i = 0; i < 38; i++) { const a = 1.2 + i * .33, y = .1 + i * .182; b.box(Math.cos(a) * .98, y, Math.sin(a) * .98, 1.55, .09, .46, 0xa9aca2, { ry: -a, jitter: .1 }); b.cyl(Math.cos(a) * 1.68, y + .09, Math.sin(a) * 1.68, .018, .85, IRON, { seg: 5, line: .6 }); const c = a + .33; b.line(Math.cos(a) * 1.68, y + .94, Math.sin(a) * 1.68, Math.cos(c) * 1.68, y + 1.12, Math.sin(c) * 1.68, 1.8); }
  b.foot(0, 0, 3, 3, 0, true, true); b.act(.55, 1, 1.2, 1.1, 'Climb the stair', () => X.api.climb(), { far: 4 }); b.act(-.6, 1, -.9, 1.1, 'Climb the stair', () => X.api.climb(), { far: 4 });
  for (const [x, z] of [[-3.4, -3.4], [3.4, -3.4]]) { b.cyl(x, 0, z, .35, .9, STONE, { seg: 10 }); candle(b, x, .9, z, true, .3); b.foot(x, z, .7, .7, 0, true, true); } for (let i = 0; i < 9; i++) b.box(-4.46, .4 + i * .7, -2 + i * .3, .05, .03, .4, IRON, { line: .6 });
  const n = SURVEYORS.slice(1); n.forEach((s, i) => { b.line(4.47, 1.25 + i * .12, -.6, 4.47, 1.25 + i * .12, -.35 + (s.name.length % 5) * .06, 1.4); }); b.act(4.4, 1.6, -.4, .6, 'Look at the scratches', () => X.api.say('Seven tally marks at shoulder height, each cut by a different hand.')); }

const xOf = (g, api, cell, R) => ({ g, api, cell, R, H: R.tall || 4 });
export function buildRoom(X, open) {
  const b = new Build(), R = ROOMS[X.cell.id], Z = xOf(X.g, X.api, X.cell, R), o = { sky: !!R.open, free: !!R.lodge }; shell(b, R, open, Z.H, o); if (R.street) plate(b, R);
  if (R.id === 'hall') hall(b, Z); else if (R.id === 'stair') windingStair(b, Z); else { if (!R.open && !/bells|ballroom/.test(R.stuff.join())) hang(b, R, 4); furnish(b, Z, open.map(k => k === 'glassexit' ? 'exit' : k)); }
  if (R.lodge) { b.prism(0, 4.1, 0, 10.4, 2.6, 10.4, 0x6a4a40); b.box(2.6, 5, -2, .9, 2.4, .9, 0x9a7a66); for (const s of [-1, 1]) { b.box(s * 2.9, 1.2, 4.83, 1.2, 1.5, .06, 0x2f474f); b.box(s * 2.9, 1.1, 4.86, 1.5, .1, .16, TRIM); b.box(s * 2.9, 1.2, 4.87, .05, 1.5, .03, TRIM); b.box(s * 2.9, 1.9, 4.87, 1.2, .05, .03, TRIM); } b.box(0, 2.6, 4.95, 2.2, .1, .5, WOOD); }
  b.missed = Z.missed; return b; }
export const openOf = (R, k = 0, seen = () => true) => [0, 1, 2, 3].map(d => { const o = R.out.filter(x => x.d === d).map(x => x.k); return R.doors.includes(d) ? (seen((d + k) % 4) ? 'door' : 'window') : o.includes('exit') ? (o.includes('glass') ? 'glassexit' : 'exit') : o[0] || 'wall'; });
const plans = {};
export function planOf(id, g) { return plans[id] ||= buildRoom({ g, api: {}, cell: { id, k: 0, items: [] } }, openOf(ROOMS[id])).plan.map(([a, b, c, d]) => [a, b, c, d].map(v => Math.max(-4.3, Math.min(4.3, v)))); }

export function doorLeaf(b, col) { // hinge at x=0, leaf runs to +x
  b.box(.74, .02, 0, 1.46, 2.46, .07, col); for (const [y, h] of [[.25, .8], [1.3, .95]]) for (const x of [.42, 1.06]) for (const s of [-1, 1]) b.box(x, y, s * .035, .46, h, .02, col, { jitter: .08, line: .8 });
  for (const s of [-1, 1]) b.ball(1.34, 1.05, s * .08, .045, BRASS); return b;
}

// ---- under the house
export function buildRegister(X) {
  const { g, api } = X, b = new Build(), look = { wall: 0x6f8a8c, dado: 0x43595d, floor: ['tile', 0x5f7476], lamp: 0xffd9a0 };
  shell(b, { ...look, pat: 0 }, ['none', 'wall', 'wall', 'wall'], 4); hang(b, look, 4);
  for (let i = 0; i < 12; i++) wbox(b, 2, -4 + i * .32 + .6, i * .3, .34, .12, 1.4, 0x7f908e, { line: .8 }); b.solids.push([-.2, 3, 4.5, 4.5]); wact(b, 2, -1.6, 1.2, 1.4, .9, 'Go back up', () => api.up());
  // the shelf and book
  b.box(-3, 0, -1, 1.3, 1, 2.2, 0x7f908e, { solid: true }); b.box(-3, 1, -1, .75, .06, 1, 0x5b3d2c); openBook(b, -3, 1.06, -1, PI / 2, 1.5); b.act(-3, 1.15, -1, .6, 'Open the register', () => api.register());
  for (let i = 0; i < 8; i++) { const s = SURVEYORS[i], z = -3.2 + i * .62; b.box(-4.38, 1.9, z, .2, .04, .03, IRON); wpic(b, 3, -z, 2.35, .56, .2, (x, w, h) => { paper(x, w, h, '#cfd2c4'); txt(x, i ? String(s.year) : g.s.named ? 'Marl' : '▒▒▒▒', 50, h / 2 + 1, 20, { it: 1 }); }); if (g.s.tallies[s.id] || (!i && g.s.named)) sub('t' + i, -4.28, 1.76, z, t => { t.cyl(0, 0, 0, .1, .03, BRASS, { rz: PI / 2, mid: true, glow: .4 }); })(b); }
  // the great door
  const wall = (x, w) => { b.box(x, 0, -4.65, w, 1.1, .3, look.dado, { line: 0 }); b.box(x, 1.1, -4.65, w, 2.9, .3, look.wall, { line: 0 }); b.solids.push([x - w / 2, -4.8, x + w / 2, -4.5]); };
  wall(-3.25, 2.5); wall(3.25, 2.5); b.box(0, 3.3, -4.65, 4, .7, .3, look.wall, { line: 0 }); for (const s of [-1, 1]) b.box(s * 2.08, 0, -4.5, .2, 3.4, .2, 0x8fa3a5); b.box(0, 3.3, -4.5, 4.4, .24, .2, 0x8fa3a5);
  for (const s of [-1, 1]) sub(s < 0 ? 'greatL' : 'greatR', s * 2, 0, -4.62, d => { for (let i = 0; i < 4; i++) d.box(-s * (.25 + i * .5), .02, 0, .49, 3.26, .14, 0x5b4634, { jitter: .15 }); for (const y of [.5, 1.6, 2.7]) d.box(-s * 1, y, .08, 1.96, .14, .05, IRON); d.ring(-s * 1.75, 1.45, .12, .13, .025, BRASS); })(b);
  b.act(0, 1.4, -4.4, 1.2, () => g.s.great ? null : 'Try the great door', () => api.greatDoor());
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
  // the far end: a wall, a drawing board, and one more door
  const e = -ROAD + 1; b.box(0, 0, e - 2.2, 9.5, 3.9, 4, 0xe0dfd0, { solid: true }); b.prism(0, 3.9, e - 2.2, 10, 2, 4.4, 0x3d5a50); const home = g.allDrawn; b.box(0, 0, e - .18, 1.2, 2.3, .14, 0x3d7a55, home ? { glow: .15 } : {}); for (const x of [-2.6, 2.6]) { b.box(x, 1, e - .2, 1.4, 1.2, .1, home ? 0xffcf7a : 0x2a3a40, { glow: home ? 1.1 : 0 }); b.box(x, 1, e - .12, .05, 1.2, .05, 0xe4e4dc); b.box(x, 1.6, e - .12, 1.4, .05, .05, 0xe4e4dc); }
  b.act(0, 1.2, e, .9, 'Knock', () => api.prowse()); b.pic(0, 2.65, e - .1, 1.2, .3, 0, (c, w, h) => { c.fillStyle = '#223a42'; c.fillRect(0, 0, w, h); txt(c, 'E. Prowse', 50, h / 2 + 1, 14, { c: '#e8e8dc', it: 1 }); }, { flat: 1 });
  const bz = -ROAD + 8; b.foot(-1.8, bz, 1.6, .8, 0, true, true); for (const s of [-1, 1]) b.box(-1.8 + s * .6, 0, bz, .08, 1.5, .08, WOOD, { rx: .2 }); b.box(-1.8, 1.1, bz, 1.7, 1.2, .06, WOOD, { rx: -.35 }); b.pic(-1.8, 1.7, bz + .1, 1.5, 1.02, 0, (c, w, h) => { paper(c, w, h); c.strokeStyle = '#1d2d34'; for (let i = 0; i < 23; i++) if (g.s.drawn[NAMED[i]]) c.strokeRect(12 + i % 6 * 13, 12 + Math.floor(i / 6) * 12, 12, 11); }, { rx: -.35, flat: 1 }); b.act(-1.8, 1.6, bz, .9, 'Look at the drawing board', () => api.board());
  b.box(-4.75, 0, -31, .1, 0.01, 1, 0, { line: 0 }); b.solids.push([-5.4, -70, -4.6, 2], [4.6, -70, 5.4, 2]);
  b.box(0, 4.1, 5.6, 16, 5, 10, 0xd9d3c0); b.hip(0, 9.1, 5.6, 17, 3, 11, 0x5c6468); for (const s of [-1, 1]) { b.box(s * 7.5, -.2, 5.6, 5, 5, 10, 0xb7b1a0); b.box(s * 4.84, -.2, .5, .6, 4.3, .3, 0xb7b1a0, { line: 0 }); } for (let i = 0; i < 5; i++) b.box(-6 + i * 3, 5.6, .58, 1.1, 2, .1, 0xffcf7a, { glow: .7 }); b.cyl(4, 11, 5.6, 1.3, 8, 0xd9d3c0); b.cyl(4, 19, 5.6, 1.7, 1.6, 0x9ff0be, { glow: 1, seg: 10 }); b.half(4, 20.6, 5.6, 1.9, 0x3d5a50);
  for (let i = 0; i < 9; i++) mountain(b, (i % 2 ? 1 : -1) * (75 + i * 9), -10 - i * 22, 40, 48 + i % 4 * 12, i); mountain(b, 10, -260, 90, 110, 3);
  return b;
}
const KNOCK = ['“It’s open. Mind the %, I’ve only just had it back.”', 'Somebody laughs. A chair scrapes. “Who’s that, then?”', '“Is that the surveyor? Come in, come in, you know where everything is.”', 'A child’s voice: “It’s the one who draws us!”', '“You hung my % the wrong way round on Tuesday. I rather liked it.”'];


// ---- the house from outside. One bay to a square of the plan, so they can be counted.
const PLASTER = 0xd9d3c0, QUOIN = 0xb7b1a0, TOP = 6.4;
export function buildBay(kind) { // as if it's the north side: the outer face is at z = -5.7
  const b = new Build(), w = (u, y, ww, h, c = PLASTER, o = {}) => b.box(u, y, -5.5, ww, h, .4, c, o), out = (u, y, ww, h, dep, c, o) => b.box(u, y, -5.7 - dep / 2, ww, h, dep, c, o), sol = (a, c) => b.solids.push([a, -5.75, c, -5.2]);
  const shutter = (u, y, ww, h) => { out(u, y, ww, h, .05, 0x4f6a66); for (const s of [-1, 1]) for (let i = 0; i < Math.floor(h / .3); i++) out(u + s * ww / 4, y + .1 + i * .3, ww / 2 - .14, .2, .07, 0x5f7a74, { line: .4 }); out(u, y - .12, ww + .3, .12, .2, QUOIN); out(u, y + h, ww + .3, .18, .12, QUOIN); };
  const sash = (u, y, ww, h) => { out(u, y, ww, h, .02, 0x2f474f); out(u, y - .1, ww + .24, .1, .16, QUOIN); out(u, y + h, ww + .24, .14, .1, QUOIN); out(u, y, .05, h, .05, TRIM); out(u, y + h / 2, ww, .05, .05, TRIM); };
  const hw = { blind: 0, window: 1.15, glass: 3.6, exit: .75, front: .75 }[kind], lo = { window: .9, glass: .4 }[kind] || 0, top = { window: 3, glass: 3.35 }[kind] || 2.5;
  if (!hw) { w(0, 0, 11, TOP, PLASTER, { line: 0 }); shutter(0, .9, 2.3, 2.1); sol(-5.7, 5.7); }
  else { const s = (11 - hw * 2) / 2; for (const k of [-1, 1]) w(k * (hw + s / 2), 0, s, TOP, PLASTER, { line: 0 }); w(0, top, hw * 2, TOP - top, PLASTER, { line: 0 }); if (lo) w(0, 0, hw * 2, lo, PLASTER, { line: 0 }); for (const k of [-1, 1]) out(k * (hw + .12), lo, .24, top - lo, .1, QUOIN); out(0, top, hw * 2 + .7, .24, .16, QUOIN); if (lo) out(0, lo - .12, hw * 2 + .5, .12, .22, QUOIN); if (lo) sol(-5.7, 5.7); else { sol(-5.7, -hw); sol(hw, 5.7); } }
  if (kind !== 'glass') for (const u of [-3.3, 3.3]) shutter(u, 1, 1.1, 1.9);
  for (const u of [-3.3, 0, 3.3]) sash(u, 4.25, 1.1, 1.35);
  if (!hw || lo) out(0, 0, 11, .5, .1, QUOIN); else for (const k of [-1, 1]) out(k * (5.5 + hw + .2) / 2, 0, 5.3 - hw, .5, .1, QUOIN);
  out(0, 3.75, 11, .12, .12, QUOIN); out(0, TOP - .3, 11.4, .3, .35, QUOIN); for (let i = 0; i < 14; i++) out(-5.1 + i * .785, TOP - .5, .22, .2, .22, QUOIN, { line: .6 }); for (const u of [-5.5, 5.5]) { out(u, 0, .7, TOP - .3, .16, 0xe4dfce); for (let i = 0; i < 9; i++) out(u, .05 + i * .68, .72, .02, .17, QUOIN, { line: .4 }); }
  if (kind === 'exit') { out(0, 0, 1.9, .06, .9, QUOIN); out(0, 2.85, 2, .1, .8, 0x55656b); for (const k of [-1, 1]) b.box(k * .9, 2.5, -6, .08, .35, .5, WOOD); }
  if (kind === 'front') { for (const u of [-2.1, 2.1]) for (const z of [-7.9, -6.1]) { b.box(u, 0, z, .7, .25, .7, QUOIN); b.cyl(u, .25, z, .27, 3.4, 0xe9e4d4, { top: .86, seg: 16 }); b.box(u, 3.65, z, .66, .2, .66, QUOIN); b.solids.push([u - .35, z - .35, u + .35, z + .35]); } b.box(0, 3.85, -6.9, 5.4, .5, 2.9, PLASTER); b.prism(0, 4.35, -6.9, 5.8, 1.35, 3, 0xcfc9b6); b.box(0, 0, -6.9, 5.4, .04, 2.8, 0xc4bfae); b.pic(0, 4.1, -8.37, 3.2, .36, PI, (x, ww, h) => { paper(x, ww, h, '#d9d3c0'); txt(x, 'C A R R O W   H O U S E', 50, h / 2 + .5, 6); }, { res: 180 }); for (const u of [-1.35, 1.35]) { b.cyl(u, 2.1, -5.95, .1, .3, 0xffd890, { seg: 6, glow: .9 }); b.cyl(u, 2.4, -5.95, .14, .12, IRON, { top: .2, seg: 6 }); } }
  return b; }
const place = (c, r) => [(c - START.c) * 11, -r * 11];
export function buildRoof() { const b = new Build(), Z = -27.5, slate = 0x5c6468; b.hip(0, TOP, Z, 78.6, 3.5, 67.6, slate, { top: .8, line: 1.4 }); b.box(0, TOP + 3.5, Z, 62.9, .15, 54.1, 0x737b7c, { line: .8 });
  for (let i = 1; i < 9; i++) { const t = i / 9, x = 39.3 * (1 - .2 * t), z = 33.8 * (1 - .2 * t), y = TOP + 3.5 * t + .02; for (const s of [-1, 1]) { b.line(-x, y, Z + s * z, x, y, Z + s * z, .55); b.line(s * x, y, Z - z, s * x, y, Z + z, .55); } }
  [[-20, -6], [9, -6], [-28.5, -28], [28.5, -17], [-13, -49], [8, -49]].slice(0, GROUNDS.chimneys).forEach(([x, z], i) => { b.box(x, TOP + 3, z, 2.2, 4.6, 1.3, 0x9a6a54, { jitter: .1 }); b.box(x, TOP + 7.5, z, 2.5, .25, 1.6, 0xb58a72); for (let k = 0; k < 3; k++) b.cyl(x - .7 + k * .7, TOP + 7.75, z, .22, .7, 0xa75d41, { top: .8, seg: 9 }); if (i % 2) b.ball(x, TOP + 9.4, z, .4, 0xdfe5e2, { sx: 1.6, line: .5 }); }); return b; }
export const TX = place(TOWER.c, TOWER.r), LAMP_Y = 20;
export function buildTower() { const b = new Build(); b.cyl(0, 4, 0, 2.7, 15.2, 0xe4dfce, { top: .82, seg: 20 }); for (const y of [9.8, 13, 16.2]) b.cyl(0, y, 0, 2.62 - (y - 4) * .032, .22, QUOIN, { seg: 20 }); for (let i = 0; i < 4; i++) for (const y of [11, 14.2]) { const a = i * PI / 2 + y; b.box(Math.cos(a) * 2.36, y, Math.sin(a) * 2.36, .3, 1.3, .6, 0x2f474f, { ry: -a }); } for (let i = 0; i < 12; i++) { const a = i * PI / 6; b.box(Math.cos(a) * 2.75, 18.4, Math.sin(a) * 2.75, 1.1, .8, .22, QUOIN, { ry: -a, rz: .5, line: .7 }); } b.cyl(0, 19.2, 0, 4.2, .75, QUOIN, { seg: 20 }); return b; }
export function buildCrown(lit) { const b = new Build(), g = lit ? 0x9ff0be : 0x9db4b0; b.cyl(0, 19.95, 0, 3.7, .75, 0xe4dfce, { seg: 12 }); b.cyl(0, 20.7, 0, 3.55, 2.3, g, { seg: 12, glow: lit ? .8 : .05 }); b.ball(0, 21.7, 0, 1.2, lit ? 0xc8ffd8 : 0x6f8a88, { glow: lit ? 1.4 : 0 }); for (let i = 0; i < 12; i++) { const a = i * PI / 6 + .26; b.box(Math.cos(a) * 3.62, 20.7, Math.sin(a) * 3.62, .12, 2.3, .12, 0x3d5a50, { ry: -a }); b.cyl(Math.cos(a) * 4.1, 19.95, Math.sin(a) * 4.1, .035, .95, IRON, { seg: 5 }); const c = a + PI / 6; b.line(Math.cos(a) * 4.1, 20.9, Math.sin(a) * 4.1, Math.cos(c) * 4.1, 20.9, Math.sin(c) * 4.1, 1.5); } b.cyl(0, 23, 0, 4, .3, 0x3d5a50, { seg: 12 }); b.half(0, 23.3, 0, 3.7, 0x4d6e62, { sy: .75 }); b.ball(0, 26.3, 0, .35, BRASS); b.cyl(0, 26.5, 0, .05, 1.7, IRON, { seg: 5 }); b.box(.25, 27.6, 0, 1.1, .35, .04, BRASS); return b; }
export function buildLamp(X) { // glazed all the way round, with the lamp in the middle
  const { g, api } = X, b = new Build(), R = 3.75; b.cyl(0, -.1, 0, R, .1, 0x8c6b48, { seg: 24 }); for (let i = 0; i < 8; i++) b.line(0, .01, 0, Math.cos(i * PI / 4) * R, .01, Math.sin(i * PI / 4) * R, .6);
  for (let i = 0; i < 12; i++) { const a = i * PI / 6, m = a + PI / 12; b.box(Math.cos(m) * R, 0, Math.sin(m) * R, .14, .85, 1.98, 0x3d5a50, { ry: -m }); b.box(Math.cos(m) * R, .85, Math.sin(m) * R, .32, .06, 2, BRASS, { ry: -m, line: .8 }); b.box(Math.cos(a) * R, .85, Math.sin(a) * R, .13, 2.3, .13, 0x3d5a50, { ry: -a }); b.box(Math.cos(m) * R, 1.95, Math.sin(m) * R, .05, .05, 1.95, 0x3d5a50, { ry: -m }); b.box(Math.cos(m) * R, 3.1, Math.sin(m) * R, .25, .28, 2.05, 0x3d5a50, { ry: -m }); }
  b.cyl(0, 3.35, 0, 3.95, 1.5, 0x5d7a6e, { top: .15, seg: 12, open: true }); b.cyl(0, 0, 0, .85, .75, 0x4a5558, { seg: 12 }); b.cyl(0, .75, 0, .95, .08, BRASS, { seg: 16 }); b.cyl(0, 3, 0, .2, 1.4, BRASS, { seg: 10 }); const col = g.s.lit ? 0x8dffb8 : 0xa9c4c0;
  b.sub('lens', 0, 1.85, 0, s => { for (const [y, r] of [[-.95, .42], [-.7, .62], [-.4, .76], [0, .82], [.4, .76], [.7, .62], [.95, .42]]) { s.cyl(0, y - .11, 0, r, .2, col, { seg: 8, glow: g.s.lit ? .8 : .1 }); s.cyl(0, y + .09, 0, r + .02, .025, BRASS, { seg: 8, line: .6 }); } for (let i = 0; i < 4; i++) { const a = i * PI / 2; s.box(Math.cos(a) * .72, -1, Math.sin(a) * .72, .06, 2, .06, BRASS, { ry: -a }); s.ring(Math.cos(a + .78) * .72, 0, Math.sin(a + .78) * .72, .3, .02, BRASS, { ry: PI / 2 - a - .78 }); } });
  for (let i = 0; i < 3; i++) { const a = PI / 2 + (i - 1) * .42; b.cyl(Math.cos(a) * .88, .45, Math.sin(a) * .88, .11, .06, BRASS, { rx: PI / 2, ry: PI / 2 - a, mid: true }); } b.act(0, 1.1, .5, 1.1, () => g.s.lit ? 'Watch the lamp' : 'Set the lamp', () => api.lamp());
  const h = [-2.4, 1.9]; b.ring(h[0], .03, h[1], .62, .04, IRON, { rx: PI / 2 }); b.cyl(h[0], 0, h[1], .6, .02, 0x2a2624, { seg: 16 }); for (const s of [-.25, .25]) b.cyl(h[0] + s, 0, h[1] - .5, .025, 1, IRON, { seg: 6 }); b.act(h[0], .3, h[1], .8, 'Go back down', () => api.descend());
  b.box(2.3, 0, 1.6, .5, .5, .5, WOOD, { ry: .6 }); b.cyl(2.3, .5, 1.6, .16, .2, 0x47717a, { top: .8 }); b.box(-2.6, .0, -1.7, .7, .45, .45, 0x7b4a30, { ry: -.6 }); b.act(2.3, .7, 1.6, .5, 'Feel the kettle', () => api.say(g.s.lit ? 'Hot. Somebody’s been up.' : 'Warm. The lamp’s been out five days, and the kettle’s warm.')); return b; }

// ---- the grounds
export const GX = 66, GN = -88, GS = 34, WALLZ = 5.5, NORTHZ = -60.5, PLOT = [-54, -31];
export const YEWS = [[-5, 12], [-5, 17], [-5, 22], [-5, 27], [5, 12], [5, 17], [5, 22], [5, 27]], BENCHES = [[14, 13, PI], [-25, 31, PI], [-63.5, -9, PI / 2], [-22, -85.5, 0], [63.5, -47, -PI / 2]], STATUES = [[-15, 19, 0], [-44, -10, -PI / 2], [17, -72, PI], [49, -27, PI / 2]];
export const MOUNDS = [[26, 25], [-31, 15], [-61, -52], [-34, -82], [30, -70], [43, -55], [60, -21]], APPLES = [[46, -5], [54, -12], [61, -3]];
function mountain(b, x, z, r, h, i) { b.peak(x, -5, z, r, h, i + 1, [0x7f8f88, 0x8b9a8c, 0x75877f][i % 3], 0xf4f4ee); }
const pine = (b, x, z, s) => { b.cyl(x, 0, z, .22 * s, 1.2 * s, 0x5b4634, { seg: 5, line: .5 }); for (let i = 0; i < 3; i++) b.cyl(x, (.9 + i * 1.35) * s, z, (1.55 - i * .42) * s, 2 * s, [0x35543f, 0x3f6148, 0x2f4c3c][i], { top: .06, seg: 7, line: .7 }); };
const wallrun = (b, x0, z0, x1, z1, h = 1.7) => { const w = Math.abs(x1 - x0) || .5, d = Math.abs(z1 - z0) || .5, x = (x0 + x1) / 2, z = (z0 + z1) / 2, n = Math.max(1, Math.round(Math.max(w, d) / 6)); for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5; b.box(x + (w > d ? t * w : 0), 0, z + (w > d ? 0 : t * d), w > d ? w / n : .5, h, w > d ? .5 : d / n, 0xa9a596, { jitter: .14, line: .7 }); } b.box(x, h, z, w > d ? w : .7, .14, w > d ? .7 : d, 0xc1bcaa); b.solids.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); };
export function buildGrounds(X) {
  const { g, api } = X, b = new Build(), lawn = 0x8fa66e, gravel = 0xcfc6ab; b.box(0, -.3, -27, 700, .26, 700, 0x93a478, { line: 0 }); b.box(0, -.06, -27, 132, .03, 122, lawn, { line: 0 });
  for (const [x, z, w, d] of [[0, 21, 4, 26], [0, 9.6, 80, 2.4], [-50, 0, 2.4, 16], [50, 0, 2.4, 16], [-42.5, -30, 2.4, 60], [42.5, -30, 2.4, 60], [0, -65, 104, 2.4], [-54, -21, 2.4, 6], [-48, -18.6, 13, 2]]) b.box(x, -.04, z, w, .03, d, gravel, { line: .7 });
  for (let i = 0; i < 700; i++) { const f = n => { const v = Math.sin(i * n) * 43758.5453; return v - Math.floor(v); }, x = f(12.9898) * 131 - 65.5, z = 33 - f(78.233) * 120; if (Math.abs(x) < 39.5 && z < 6 && z > -61.5) continue; for (const k of [-.06, .05]) b.line(x, -.03, z, x + k, .13 + i % 3 * .05, z, .8); if (i % 9 === 0) b.ball(x + .2, .1, z, .05, [0xe9e4d2, 0xe0b04a, 0xb06a8a][i % 3], { line: .4 }); }
  // walls and ways through
  wallrun(b, -GX, GN, -GX, GS); wallrun(b, GX, GN, GX, GS); wallrun(b, -GX, GN, GX, GN); wallrun(b, -GX, GS, -2, GS); wallrun(b, 2, GS, GX, GS); b.solids.push([-2, GS - .2, 2, GS + .4]);
  for (const s of [-1, 1]) { wallrun(b, s * 38.7, WALLZ, s * 48.8, WALLZ, 2.5); wallrun(b, s * 51.2, WALLZ, s * GX, WALLZ, 2.5); b.box(s * 50, 2.5, WALLZ, 3, .3, .6, 0xc1bcaa); for (const k of [-1.3, 1.3]) b.box(s * 50 + k, 0, WALLZ, .4, 2.6, .7, 0xc1bcaa);
    wallrun(b, s * 38.7, NORTHZ, s * 47.6, NORTHZ, 2.5); wallrun(b, s * 52.4, NORTHZ, s * GX, NORTHZ, 2.5); for (let i = 0; i < 9; i++) { const a = PI * i / 8; b.ball(s * 50 + Math.cos(a) * 2.4, 2 + Math.sin(a) * 1.6, NORTHZ, .5, LEAF[i % 4], { line: .6 }); }
    const id = s < 0 ? 'W' : 'E'; b.sub('gate' + id, s * 50 - 1.1, 0, WALLZ, q => { for (let i = 0; i < 5; i++) q.box(.24 + i * .43, .1, 0, .41, 2.2, .07, 0x4f6a5a, { jitter: .1 }); for (const y of [.4, 1.8]) q.box(1.1, y, .05, 2.1, .14, .04, IRON); q.box(1.8, 1.1, -.07, .5, .07, .06, IRON); });
    b.act(s * 50, 1.2, WALLZ, .9, () => g.s.gates[id] ? null : api.behind() ? 'Draw the bolt' : 'Try the garden gate', () => api.bolt(id)); }
  // front gate
  for (const s of [-1, 1]) { b.box(s * 2.4, 0, GS, .9, 3, .9, 0xc1bcaa); b.box(s * 2.4, 3, GS, 1.1, .2, 1.1, QUOIN); b.ball(s * 2.4, 3.5, GS, .32, QUOIN); for (let i = 0; i < 7; i++) b.cyl(s * (.2 + i * .28), .1, GS, .03, 2 + i * .1, IRON, { seg: 5 }); for (const y of [.3, 1.6]) b.box(s * 1, y, GS, 1.95, .06, .06, IRON); } b.act(0, 1.2, GS, 1.6, 'Look down the road', () => api.say('Nine miles of pass, and then a railway halt. You walked it yesterday. You’d rather not again.'));
  // court
  YEWS.forEach(([x, z]) => { b.cyl(x, 0, z, 1, 2.9, 0x3a5d44, { top: .12, seg: 10, line: .8 }); b.ball(x, 3.1, z, .32, 0x3a5d44, { line: .8 }); b.foot(x, z, 1.7, 1.7, 0, true); });
  BENCHES.forEach(([x, z, ry]) => { b.at(x, z, ry); b.box(0, .42, 0, 1.9, .07, .5, WOOD); b.box(0, .55, -.24, 1.9, .5, .06, WOOD); for (const s of [-.85, .85]) { b.box(s, 0, 0, .08, .75, .48, STONE); } b.foot(0, 0, 1.9, .6, 0, true); b.home(); });
  STATUES.forEach(([x, z, ry], i) => { b.box(x, 0, z, 1.5, .5, 1.5, STONE); b.box(x, .5, z, 1.2, .5, 1.2, QUOIN); b.foot(x, z, 1.5, 1.5, 0, true); b.sub('statue' + i, x, 1, z, s => figure(s, 0, 0, 1.15)); b.act(x, 1.5, z, 1, 'Push the statue round', () => api.statue(i)); });
  b.box(-41, 0, 11.5, .9, .14, .7, 0x9aa294, { ry: .3 }); b.box(-40.6, .02, 11.95, .2, .01, .14, 0xf5f2e6, { ry: .5 }); b.cyl(-40.55, .03, 11.98, .03, .01, RIBBON, { seg: 8, glow: .3 }); b.act(-41, .15, 11.6, .7, 'Look under the flat stone', () => api.doc('fieldnote'));
  // seven stones to the north
  for (let i = 0; i < GROUNDS.stones; i++) { const a = i * 2 * PI / GROUNDS.stones; b.at(-4 + Math.cos(a) * 5, -76 + Math.sin(a) * 5, -a); b.box(0, -.1, 0, .6, 2.1 + i % 3 * .4, 1.15, 0x8f9488, { jitter: .15, rz: (i % 2 - .5) * .1 }); b.foot(0, 0, .7, 1.2, 0, true); b.home(); }
  // dovecote and orchard to the east
  const [dx, dz] = [54, -42]; b.cyl(dx, 0, dz, 2.6, 5, 0xe4dfce, { seg: 16 }); b.cyl(dx, 5, dz, 3.1, 2.4, 0x7b4a3c, { top: .08, seg: 16 }); b.cyl(dx, 7.2, dz, .4, .7, 0xe4dfce, { seg: 8 }); b.foot(dx, dz, 4.8, 4.8, 0, true); b.pic(dx - 2.62, 1.9, dz, 2.5, 2.1, -PI / 2, (x, w, h) => { paper(x, w, h, '#e4dfce'); for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) { x.fillStyle = '#26343a'; x.beginPath(); x.arc(11 + i * 13, 9 + j * 13, 4.2, 0, 7); x.fill(); x.fillStyle = '#9c8a6c'; x.fillRect(6 + i * 13, 13 + j * 13, 10, 1.4); } }, { res: 160 });
  for (let i = 0; i < 9; i++) { const a = i * 1.9, r = i % 3 ? 3 : 1.5, y = i % 3 ? 5.05 : 6.4; b.ball(dx + Math.cos(a) * r, y, dz + Math.sin(a) * r, .16, 0xf4f4ee, { sx: 1.5, line: .6 }); b.ball(dx + Math.cos(a) * r + .2, y + .16, dz + Math.sin(a) * r, .08, 0xf4f4ee, { line: .5 }); } b.act(dx - 2.6, 1.8, dz, 1.3, 'Feel in the pigeonholes', () => api.dovecote());
  for (const [x, z] of [[46, -5], [54, -4], [61, -3], [47, -13], [54, -12], [61, -14]]) tree(b, x, z, 1.35, 0xb4472f); APPLES.forEach(([x, z], i) => { b.sub('apple' + i, x + .9, 0, z + 1, s => { for (const [u, v] of [[0, 0], [.2, .1], [.05, .25]]) s.ball(u, .1, v, .09, 0xb4472f); }); b.act(x + 1, .1, z + 1.1, .5, () => g.d.picked[i] ? null : 'Eat a windfall', () => api.apple(i)); });
  MOUNDS.forEach(([x, z], i) => { b.sub('mound' + i, x, 0, z, s => { s.ball(0, -.05, 0, .75, 0x6a5238, { sy: .35 }); s.ball(.3, 0, .2, .3, 0x5a452f, { sy: .5 }); s.box(-.5, 0, -.4, .05, .7, .05, WOOD); }); b.act(x, .2, z, .8, () => g.d.dug[i] ? null : g.d.spade ? 'Dig here' : 'Prod the soft ground', () => api.dig(i)); });
  // the west plot
  const [px, pz] = PLOT; wallrun(b, px - 9, pz - 7, px - 9, pz + 9, 1.9); wallrun(b, px + 8, pz - 7, px + 8, pz + 9, 1.9); wallrun(b, px - 9, pz - 7, px + 8, pz - 7, 1.9); wallrun(b, px - 9, pz + 9, px - 1, pz + 9, 1.9); wallrun(b, px + 1, pz + 9, px + 8, pz + 9, 1.9); for (const s of [-1, 1]) { b.box(px + s * 1.2, 0, pz + 9, .5, 2.7, .7, QUOIN); b.ball(px + s * 1.2, 2.9, pz + 9, .25, QUOIN); }
  b.sub('lodgegate', px - .95, 0, pz + 9, q => { for (let i = 0; i < 7; i++) q.cyl(.1 + i * .29, .05, 0, .028, 2.1 + (3 - Math.abs(i - 3)) * .1, IRON, { seg: 5 }); for (const y of [.25, 1.1, 1.95]) q.box(.95, y, 0, 1.9, .07, .06, IRON); q.box(.95, .85, .06, .7, .5, .08, BRASS); for (let i = 0; i < 4; i++) q.cyl(.7 + i * .17, 1.1, .11, .06, .05, PAPER, { rx: PI / 2, mid: true, seg: 10 }); });
  b.act(px, 1.1, pz + 9, .8, () => g.s.lodge ? null : 'Turn the four dials', () => api.lodgeGate()); b.box(px + 1.2, 1.25, pz + 9.37, .42, .5, .02, BRASS); b.box(px + 1.36, 1.1, pz + 9.39, .04, .2, .01, RIBBON, { glow: .2 }); b.act(px + 1.25, 1.5, pz + 9.4, .4, 'Read the plate', () => api.doc('gatenote'));
  // the valley
  for (let i = 0; i < 74; i++) { const a = i * 2.399, r = 84 + (i * 37 % 60), x = Math.cos(a) * r * 1.05, z = -27 + Math.sin(a) * r; if (Math.abs(x) < 69 && z < 38 && z > -92 || Math.abs(x) < 7 && z > 0) continue; pine(b, x, z, 1.5 + i % 4 * .5); }
  for (let i = 0; i < 17; i++) { const a = i / 17 * 2 * PI + .2, r = 230 + (i * 53 % 60); if (Math.abs(Math.cos(a)) < .2 && Math.sin(a) > 0) continue; mountain(b, Math.cos(a) * r, -27 + Math.sin(a) * r, 58 + i * 17 % 30, 62 + (i * 29 % 48), i); }
  for (let i = 0; i < 16; i++) b.box(Math.sin(i * .5) * 5, -.03, 38 + i * 9, 3.4, .03, 9.2, gravel, { ry: Math.cos(i * .5) * .28, line: .6 });
  return b; }
export function buildPlot(X) { const b = new Build(); for (let i = 0; i < 10; i++) for (const [x, z] of [[-4.5 + i, -4.5], [-4.5 + i, 4.5], [-4.5, -4.5 + i], [4.5, -4.5 + i]]) b.box(x, 0, z, .5, .05, .08, 0xf4f4ee, { line: .6, ry: Math.abs(x) === 4.5 && Math.abs(z) < 4.5 ? PI / 2 : 0 }); for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(s * 4.5, 0, k * 4.5, .08, .7, .08, WOOD);
  for (const s of [-.45, .45]) b.box(s, 0, 5.6, .07, 1.2, .07, WOOD); b.box(0, 1, 5.6, 1.3, .9, .05, WOOD, { rx: -.4 }); b.box(0, 1.08, 5.64, 1.05, .7, .02, 0xf5f2e6, { rx: -.4 }); b.foot(0, 5.6, 1.2, .5, 0, true); b.act(0, 1.4, 5.7, .8, 'Draw something here', () => X.api.plot()); return b; }
