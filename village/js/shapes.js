// Rounded and organic shapes: sacks, barrels, crops, flowers, jars, tools. Each fills a 1 x 1 x 1 cube, so it can be
// placed exactly like a box. White parts take the colour of the piece; parts made with a fixed colour keep their own.
import { T, M, boxGeo } from './gfx.js';
import { figure, boulder } from './sculpt.js';
import { rng } from './util.js';
const Q = Math.PI / 2, col = new T.Color(), V2 = (x, y) => new T.Vector2(x, y), V3 = (x, y, z) => new T.Vector3(x, y, z);
const box = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r1, r2, h, x = 0, y = 0, z = 0, n = 12) => new T.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
const ball = (r, x = 0, y = 0, z = 0, w = 12, h = 8) => new T.SphereGeometry(r, w, h).translate(x, y, z);
const lathe = (pts, n = 16) => new T.LatheGeometry(pts.map(p => V2(...p)), n);
const rough = (g, k, seed) => { const r = rng(seed), p = g.attributes.position, seen = {}; for (let i = 0; i < p.count; i++) { const o = seen[[p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join()] ??= [0, 0, 0].map(() => (r() - 0.5) * k); p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]); } const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
// parts: [geometry, colour or shading function or undefined for "take the piece's colour", is it fixed?]
function make(parts, fit = true) {
  const pos = [], nor = [], cs = [], fx = [];
  for (let [g, c = 1, fixed = typeof c === 'number' && c > 2] of parts) {
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { const k = typeof c === 'function' ? c(p[i], p[i + 1], p[i + 2]) : c; if (k > 2) col.setHex(k); else col.setRGB(k, k, k); pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); cs.push(col.r, col.g, col.b); fx.push(fixed ? 1 : 0); }
  }
  const o = new T.BufferGeometry(), A = (k, a, n) => o.setAttribute(k, new T.Float32BufferAttribute(a, n)); A('position', pos, 3); A('normal', nor, 3); A('color', cs, 3); A('keep', fx, 1);
  if (fit) { o.computeBoundingBox(); const b = o.boundingBox, s = b.getSize(V3()), c = b.getCenter(V3()); o.translate(-c.x, -c.y, -c.z).scale(1 / s.x, 1 / s.y, 1 / s.z); } return o;
}
function blade(len, w, bend, lift, turn, n = 4) { // a curved leaf growing outwards from the middle
  const v = [], P = i => { const t = i / n, a = lift * (1 - t * bend); return [Math.cos(a) * len * t, Math.sin(a) * len * t, w * Math.sin(Math.PI * (0.12 + t * 0.88)) * 0.5]; };
  for (let i = 0; i < n; i++) { const [a, b, c] = P(i), [d, e, f] = P(i + 1); v.push(a, b, -c, a, b, c, d, e, f, a, b, -c, d, e, f, d, e, -f, a, b, c, a, b, -c, d, e, f, d, e, f, a, b, -c, d, e, -f); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g.rotateY(turn);
}
const spin = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2, i));
const clump = (list, k, seed) => make(list.map(([x, y, z, r], i) => [rough(new T.IcosahedronGeometry(r, 1).translate(x, y, z), k, seed + i), (a, b) => 0.72 + Math.min(1, Math.max(0, (b + 0.5))) * 0.35]));
const cushion = (() => { const g = new T.SphereGeometry(0.5, 18, 12), p = g.attributes.position, f = v => Math.sign(v) * Math.pow(Math.abs(v) * 2, 0.42) / 2; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)), p.getY(i) * (1 - 0.0 * p.getX(i)), f(p.getZ(i))); g.computeVertexNormals(); return g; })();
const drape = (() => { const g = new T.PlaneGeometry(1, 1, 24, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * 0.4 * (0.75 - p.getY(i) * 0.4)); g.computeVertexNormals(); const b = g.clone().rotateY(Math.PI); return make([[g, x => 0.85 + Math.sin(x * 22) * 0.15], [b, x => 0.85 - Math.sin(x * 22) * 0.15]]); })();
const saw = (() => { const s = new T.Shape(), n = 20; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 0.75) / n * 6.2832; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.43, Math.sin(a) * 0.43); s.lineTo(Math.cos(b) * 0.5, Math.sin(b) * 0.5); } return make([[new T.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false }).translate(0, 0, -0.3), 0xc4ccd4], [cyl(0.09, 0.09, 1).rotateX(Q), 0x4c5258]]); })();
const plate = (pts, d, bev = 0) => { const s = new T.Shape(pts.map(p => V2(...p))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1 }).translate(0, 0, -d / 2); };
const wheel = make([[new T.TorusGeometry(0.44, 0.06, 6, 20).rotateY(Q), 0.8], [cyl(0.1, 0.1, 0.2).rotateZ(Q), 0.6], ...spin(4, a => [box(0.05, 0.86, 0.07).rotateX(a / 2), 1])]);
const BR = 0x7a5230, IRON = 0x707880;

export const GEO = {
  ball: make([[ball(0.5, 0, 0, 0, 16, 12)]]), cyl: make([[cyl(0.5, 0.5, 1, 0, 0, 0, 18)]]), cone: make([[cyl(0.3, 0.5, 1, 0, 0, 0, 16)]]), cushion: make([[cushion]]), drape, saw, wheel,
  ring: make([[new T.TorusGeometry(0.46, 0.04, 6, 28).rotateX(Q)]], false),
  sack: make([[lathe([[0, 0], [0.36, 0], [0.46, 0.08], [0.5, 0.28], [0.46, 0.52], [0.33, 0.7], [0.15, 0.8], [0.13, 0.84], [0.22, 0.97], [0.18, 1], [0, 0.94]]), (x, y) => 0.8 + y * 0.2], [new T.TorusGeometry(0.14, 0.03, 5, 14).rotateX(Q).translate(0, 0.82, 0), 0x6a4a2c]]),
  barrel: make([[lathe([[0, 0], [0.4, 0], [0.46, 0.2], [0.5, 0.5], [0.46, 0.8], [0.4, 1], [0.36, 1], [0.36, 0.95], [0, 0.95]], 18), (x, y, z) => 0.82 + (Math.round(Math.atan2(z, x) * 2.86) % 2 ? 0.16 : 0)], ...[[0.12, 0.452], [0.32, 0.49], [0.68, 0.49], [0.88, 0.452]].map(([y, r]) => [lathe([[r - 0.02, y - 0.035], [r + 0.014, y - 0.035], [r + 0.014, y + 0.035], [r - 0.02, y + 0.035]], 18), IRON])]),
  pot: make([[lathe([[0, 0], [0.26, 0], [0.42, 0.18], [0.5, 0.42], [0.42, 0.68], [0.26, 0.84], [0.24, 0.9], [0.34, 1], [0.28, 1], [0.18, 0.9], [0, 0.86]]), (x, y) => y > 0.5 && y < 0.6 ? 0.65 : 0.95]]),
  bottle: make([[lathe([[0, 0], [0.42, 0], [0.5, 0.05], [0.5, 0.52], [0.4, 0.62], [0.17, 0.7], [0.16, 0.9], [0.22, 0.91], [0.22, 0.96], [0, 0.96]], 12)], [cyl(0.13, 0.13, 0.08, 0, 0.98), 0xc8a070]]),
  mug: make([[lathe([[0, 0], [0.38, 0], [0.4, 1], [0.32, 1], [0.32, 0.85], [0, 0.85]], 12)], [new T.TorusGeometry(0.22, 0.055, 5, 10).translate(0.48, 0.5, 0), 0.8]]),
  books: make([0.86, 1, 0.78, 0.94, 0.7].flatMap((h, i) => { const x = -0.4 + i * 0.2, c = [1, 0.6, 1.4, 0.8, 1.15][i]; return [[box(0.17, h, 0.9, x, h / 2, 0), c], [box(0.13, 0.03, 0.84, x, h + 0.005, -0.02), 0xf0e6cc], [box(0.174, 0.022, 0.905, x, h * 0.78, 0), 0xe0b848], [box(0.174, 0.022, 0.905, x, h * 0.2, 0), 0xe0b848]]; })),
  stool: make([[lathe([[0, 0.86], [0.46, 0.86], [0.5, 0.9], [0.5, 0.96], [0.46, 1], [0, 1]], 18)], ...spin(3, a => [cyl(0.055, 0.04, 0.9, 0, 0.43, 0, 7).rotateZ(-0.2).translate(0.27, 0, 0).rotateY(a), 0.75]), [new T.TorusGeometry(0.33, 0.025, 5, 16).rotateX(Q).translate(0, 0.35, 0), 0.7]]),
  chair: make([[box(0.9, 0.06, 0.9, 0, 0.44, 0)], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [cyl(0.05, 0.04, 0.44, a * 0.38, 0.22, b * 0.38, 7), 0.7]), ...[-0.38, 0.38].map(x => [cyl(0.045, 0.05, 0.56, x, 0.72, -0.4, 7), 0.7]), ...[0.62, 0.78, 0.94].map(y => [box(0.8, 0.09, 0.05, 0, y, -0.4)]), [cushion.clone().scale(0.8, 0.1, 0.8).translate(0, 0.5, 0.02), 0xa83428]]),
  basket: make([[lathe([[0, 0], [0.34, 0], [0.42, 0.3], [0.5, 0.92], [0.5, 1], [0.44, 1], [0.38, 0.6], [0, 0.55]], 18), (x, y, z) => 0.75 + (Math.round(Math.atan2(z, x) * 5.7) + Math.round(y * 8)) % 2 * 0.22]]),
  fruit: make([[0, 0.55, 0], [0.24, 0.3, 0.1], [-0.24, 0.3, 0.12], [0.02, 0.3, -0.24], [0.05, 0.3, 0.28], [-0.2, 0.32, -0.16], [0.22, 0.32, -0.16]].flatMap(([x, y, z], i) => [[ball(0.17, x, y, z, 10, 7), 0.85 + (i % 3) * 0.12], [cyl(0.012, 0.012, 0.06, x, y + 0.18, z, 4), 0x4a3820]])),
  crop: make([...spin(7, (a, i) => [blade(0.55, 0.32, 0.55, 0.75 + (i % 2) * 0.35, a), (x, y) => 0.7 + y]), ...spin(5, a => [blade(0.4, 0.24, 0.2, 1.25, a + 0.5), (x, y) => 0.85 + y])]),
  wheat: make(spin(9, (a, i) => { const r = 0.1 + (i % 3) * 0.12, h = 0.75 + (i * 5 % 4) * 0.07, l = 0.15 + (i % 3) * 0.06; const t = g => g.rotateZ(-l).translate(r, 0, 0).rotateY(a); return [[t(cyl(0.012, 0.018, h, 0, h / 2, 0, 4)), 0.8], [t(new T.SphereGeometry(0.055, 6, 6).scale(1, 2.6, 1).translate(0, h, 0)), 1.15], [t(blade(0.4, 0.05, 0.5, 1.1, 0).translate(0, 0.05, 0)), 0.7]]; }).flat()),
  flower: make([[cyl(0.03, 0.04, 0.75, 0, 0.37, 0, 5), 0x4f7f30], [blade(0.4, 0.16, 0.5, 0.9, 0.4), 0x5c8a34], [blade(0.4, 0.16, 0.5, 0.8, 3.4), 0x5c8a34], ...spin(7, a => [new T.SphereGeometry(0.16, 7, 5).scale(1.15, 0.35, 0.7).translate(0.2, 0, 0).rotateZ(0.35).rotateY(a).translate(0, 0.77, 0)]), [ball(0.1, 0, 0.8, 0, 8, 6), 0xf0c030]]),
  bush: clump([[0, 0.05, 0, 0.42], [0.26, -0.1, 0.1, 0.3], [-0.26, -0.08, -0.1, 0.32], [0.05, -0.12, -0.28, 0.28], [-0.04, -0.12, 0.28, 0.28]], 0.1, 3),
  crown: clump([[0, 0.2, 0, 0.4], [0.28, 0, 0.14, 0.32], [-0.28, -0.02, 0.12, 0.33], [0.06, -0.05, -0.3, 0.33], [0, 0.02, 0.3, 0.28], [-0.1, 0.42, -0.05, 0.26]], 0.12, 9),
  statue: make([[figure(0.05)]]),
  anvil: make([[plate([[-0.3, 0], [0.3, 0], [0.26, 0.16], [0.12, 0.26], [0.12, 0.5], [0.3, 0.62], [0.34, 0.8], [0.34, 1], [-0.2, 1], [-0.62, 0.92], [-0.24, 0.66], [-0.12, 0.5], [-0.12, 0.26], [-0.26, 0.16]], 0.5, 0.03), 0x687078]]),
  axehead: make([[plate([[-0.12, -0.16], [0.14, -0.13], [0.14, 0.13], [-0.12, 0.16], [-0.38, 0.38], [-0.5, 0.2], [-0.54, 0], [-0.5, -0.2], [-0.38, -0.38]], 0.12, 0.02), x => x < -0.36 ? 0xdfe6ea : 0x646c74, true]]),
  pickhead: make([[new T.TorusGeometry(0.62, 0.05, 6, 16, 1.5).rotateZ(Q - 0.75).scale(1, 1, 1.2), x => Math.abs(x) > 0.34 ? 0xd4dade : 0x646c74, true]]),
  fish: make([[ball(0.5, 0, 0, 0, 16, 10).scale(0.8, 0.42, 0.24)], [plate([[-0.3, 0], [-0.62, 0.3], [-0.54, 0], [-0.62, -0.3]], 0.05)], [plate([[-0.1, 0.16], [0.12, 0.34], [0.2, 0.14]], 0.04)], [ball(0.03, 0.27, 0.05, 0.1), 0x2a2018], [ball(0.03, 0.27, 0.05, -0.1), 0x2a2018]]),
  crate: make([[box(0.92, 0.92, 0.92), 0.9], ...[-1, 1].flatMap(a => [-1, 1].flatMap(b => [[box(1, 0.13, 0.05, 0, a * 0.435, b * 0.475), 1.05], [box(0.05, 0.13, 1, a * 0, 0, 0).translate(a * 0.475, b * 0.435, 0), 1.05], [box(0.13, 0.76, 0.05, a * 0.435, 0, b * 0.475), 1.05], [box(0.05, 0.76, 0.13, a * 0.475, 0, b * 0.435), 1.05]])), ...[-1, 1].flatMap(b => [[box(0.12, 1.02, 0.03).rotateZ(0.8).translate(0, 0, b * 0.468), 1]])], false),
  bulb: make([[lathe([[0, 0], [0.42, 0], [0.5, 0.06], [0.5, 0.94], [0.42, 1], [0, 1]], 12)]]), flame: make([[-0.24, 0.7, 0.05], [0.02, 1, 0], [0.26, 0.6, -0.05], [-0.06, 0.55, 0.2], [0.12, 0.5, 0.2]].map(([x, h, z]) => [lathe([[0, 0], [0.12, 0.08 * h], [0.17, 0.25 * h], [0.13, 0.5 * h], [0.05, 0.8 * h], [0, h]], 10).translate(x, 0, z)])),
  cap: make([[lathe([[0, 1], [0.07, 0.96], [0.07, 0.8], [0.2, 0.68], [0.38, 0.4], [0.5, 0.1], [0.5, 0], [0, 0]], 14)]]),
  rock: make([[boulder(0.15), (x, y, z) => 0.27 + 0.08 * (y + 0.5) + 0.04 * Math.sin(x * 9 + z * 7) * Math.sin(y * 11 + z * 4)]]), // a hewn stone
};
// One hat for each job, worn on a head whose middle is at 0, facing +z. The parts left white take the wearer's own colour.
const dome = (r, h, y, k = 0.5) => [[r + 0.005, y - 0.02], [r, y], ...[0.35, 0.6, 0.8, 0.94, 1].map(t => [r * Math.pow(1 - t * t, k), y + h * t])], band = (r, y, h) => cyl(r, r + 0.004, h, 0, y, 0, 20);
const quill = (x, y, z, len, tilt) => ball(0.5, 0, 0, 0, 8, 6).scale(0.02, len, 0.075).rotateX(tilt).translate(x, y, z);
export const HATS = {
  woodcutter: make([[lathe(dome(0.172, 0.2, 0.1), 20), 0xa83c30], [new T.TorusGeometry(0.17, 0.032, 8, 20).rotateX(Q).translate(0, 0.09, 0), 0x7c2a22], [rough(new T.IcosahedronGeometry(0.062, 1), 0.02, 3).translate(0, 0.32, 0)]], false), // knitted, with a bobble
  sawyer: make([[ball(0.5, 0, 0, 0, 18, 10).scale(0.42, 0.13, 0.42).translate(0, 0.17, -0.015), 0xb0823c], [cyl(0.13, 0.13, 0.02, 0, 0, 0, 16).scale(1, 1, 0.9).rotateX(0.18).translate(0, 0.115, 0.155), 0x7c5a28], [band(0.166, 0.115, 0.05)], [ball(0.024, 0, 0.237, -0.015)], [cyl(0.011, 0.011, 0.17, 0, 0, 0, 6).rotateX(Q + 0.2).translate(0.168, 0.06, 0.03), 0xe8c040]], false), // a flat cap, and a pencil behind the ear
  builder: make([[lathe(dome(0.186, 0.17, 0.095), 20), 0xf2b824], [cyl(0.225, 0.23, 0.018, 0, 0.088, 0.018, 22), 0xe0a418], [box(0.045, 0.03, 0.3, 0, 0.262, 0), 0xe0a418], [band(0.19, 0.125, 0.035)]], false), // a hard hat
  forager: make([[lathe([[0.16, 0.08], [0.27, 0.06], [0.275, 0.075], [0.172, 0.105], [0.14, 0.2], [0.07, 0.33], [0, 0.4]], 18), 0x55803a], [band(0.166, 0.125, 0.035), 0x3a2a1c], [quill(0.165, 0.25, -0.04, 0.32, -0.45)]], false), // a pointed felt hat with a feather
  farmer: make([[lathe([[0.16, 0.085], [0.3, 0.07], [0.39, 0.095], [0.392, 0.105], [0.3, 0.088], [0.17, 0.11], [0.16, 0.2], [0.13, 0.245], [0, 0.255]], 24), 0xe0c070], [band(0.172, 0.13, 0.05)]], false), // wide straw
  mason: make([[lathe(dome(0.17, 0.125, 0.09), 18), 0xe6dcc4], [band(0.174, 0.095, 0.06)], [ball(0.032, 0, 0.09, -0.185)], ...[-1, 1].map(k => [box(0.05, 0.17, 0.014).rotateX(0.35).rotateZ(k * 0.35).translate(k * 0.045, 0.01, -0.215)])], false), // a knotted headscarf
  brickmaker: make([[cyl(0.125, 0.168, 0.2, 0, 0.185, 0, 20), 0xb0502c], [cyl(0.006, 0.006, 0.15, 0, 0, 0, 5).rotateZ(Q).translate(0.07, 0.29, 0), 0x2a1c14], [cyl(0.012, 0.03, 0.13, 0.148, 0.23, 0, 8)], [ball(0.02, 0.146, 0.295, 0)]], false), // a fez with a tassel
  trader: make([[lathe([[0.16, 0.09], [0.26, 0.085], [0.275, 0.1], [0.268, 0.108], [0.168, 0.105], [0.155, 0.24], [0.172, 0.37], [0.165, 0.38], [0, 0.38]], 22), 0x5c3470], [band(0.166, 0.138, 0.06)]], false), // a tall hat
  innkeeper: make([[band(0.17, 0.12, 0.08)], [clump([[0, 0.24, 0, 0.13], ...spin(6, a => [Math.cos(a) * 0.11, 0.22, Math.sin(a) * 0.11, 0.095])], 0.01, 9).scale(0.44, 0.24, 0.44).translate(0, 0.25, 0), 0xf4efe4]], false), // a cook's puffed cap
  watercarrier: make([[lathe([[0.1, 0.13], [0.31, 0.05], [0.312, 0.062], [0.16, 0.16], [0, 0.29]], 20), 0xc8b078], [cyl(0.172, 0.215, 0.035, 0, 0.13, 0, 20)]], false), // a rain hat of woven straw
  henkeeper: make([[lathe(dome(0.178, 0.17, 0.02), 18).translate(0, 0.06, -0.03), 0xf0e4d0], [new T.TorusGeometry(0.178, 0.03, 6, 20).rotateX(Q - 0.5).translate(0, 0.075, 0.005)], [ball(0.05, 0, 0.0, -0.2)]], false), // a frilled bonnet
  haulier: make([[cyl(0.176, 0.168, 0.13, 0, 0.155, 0, 20), 0x3a3f4c], [cyl(0.18, 0.176, 0.012, 0, 0.222, 0, 20)], [band(0.171, 0.11, 0.035)], [cyl(0.13, 0.13, 0.016, 0, 0, 0, 16).scale(1, 1, 0.75).rotateX(0.3).translate(0, 0.09, 0.165), 0x20242e], [ball(0.022, 0, 0.165, 0.175), 0xe8c040]], false), // a porter's cap with a badge
  weaver: make([[ball(0.5, 0, 0, 0, 18, 10).scale(0.46, 0.15, 0.46).rotateZ(0.22).translate(0.045, 0.19, -0.02), 0x8c2f5a], [band(0.166, 0.105, 0.04)], [ball(0.028, 0.03, 0.275, -0.02)]], false), // a big soft beret
  baker: make([[band(0.17, 0.11, 0.06)], [lathe([[0.168, 0.13], [0.165, 0.27], [0.2, 0.36], [0.17, 0.42], [0, 0.43]], 14), 0xfaf6ec]], false), // a tall white hat
  potter: make([[lathe(dome(0.172, 0.15, 0.08), 18), 0xd8c4a0], ...[0, 1, 2].map(i => [new T.TorusGeometry(0.165 - i * 0.022, 0.034, 7, 22).rotateX(Q + (i % 2 ? 0.16 : -0.16)).translate(0, 0.1 + i * 0.047, 0), [0x3f6f8a, 0xe4d6b8, 0x3f6f8a][i]]), [ball(0.036, 0.05, 0.15, 0.165), 0xc8603c]], false), // a wound turban
  healer: make([[lathe(dome(0.176, 0.14, 0.05), 18).translate(0, 0.03, -0.02), 0xf6f4ec], [band(0.18, 0.105, 0.07), 0xf6f4ec], ...[-1, 1].map(k => [box(0.17, 0.012, 0.2).rotateZ(k * 0.5).translate(k * 0.225, 0.17, -0.02), 0xf6f4ec]), [box(0.075, 0.024, 0.02, 0, 0.145, 0.182), 0x3f8a5a], [box(0.024, 0.075, 0.02, 0, 0.145, 0.182), 0x3f8a5a]], false), // a white winged cap
  teacher: make([[lathe(dome(0.17, 0.12, 0.09), 18), 0x1f2430], [box(0.44, 0.025, 0.44).rotateY(0.785).translate(0, 0.225, 0), 0x1f2430], [cyl(0.008, 0.008, 0.2, 0, 0, 0, 5).rotateX(Q).translate(0.02, 0.245, 0.1)], [cyl(0.01, 0.026, 0.12, 0.02, 0.18, 0.2, 7)]], false), // a mortarboard
  fisher: make([[lathe(dome(0.176, 0.16, 0.095), 20), 0x2c5f78], [cyl(0.185, 0.27, 0.05, 0, 0, 0, 22).scale(0.95, 1, 1.25).rotateX(-0.13).translate(0, 0.082, -0.05), 0x24506a], [band(0.181, 0.13, 0.03)]], false), // a sou'wester, long at the back
};
export const geoOf = k => GEO[k] || boxGeo;
export function initShapes() {
  const mk = o => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...o }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float keep;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.xyz=mix(vColor.xyz,color.xyz,keep);'); }; m.customProgramCacheKey = () => 'shape'; return m; };
  const soft = mk({}), steel = mk({ roughness: 0.4, metalness: 0.1 }), glazed = mk({ roughness: 0.35 }), leafy = mk({ side: T.DoubleSide, roughness: 1 });
  M.worn = mk({ side: T.DoubleSide }); for (const k in GEO) M[k] ??= ['saw', 'anvil', 'axehead', 'pickhead', 'cap', 'fish', 'ring'].includes(k) ? steel : ['pot', 'bottle', 'fruit', 'statue'].includes(k) ? glazed : ['crop', 'wheat', 'flower', 'drape'].includes(k) ? leafy : k === 'bulb' || k === 'flame' ? M.glow : soft;
}
