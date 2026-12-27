// Draws the things that move or change every frame: people, goods, piles, ghosts, chips, lights, and the camp.
import { T, M, Imm, boxGeo, logGeo, mat4, night } from './gfx.js';
import { GEO, geoOf } from './shapes.js';
import { has, campMoved, dims, G, PILES, BENCH, BLOCK, TENT, FIRE, pools, buildingMatrix, boxMatrix, openParts, floorAt } from './sim.js';
import { BP, stagesOf } from './blueprints.js';
import { heightAt, JETTY, WATER } from './world.js';
import { rng } from './util.js';

const im = {}, root = new T.Matrix4(), loc = new T.Matrix4(), out = new T.Matrix4(), col = new T.Color(), white = new T.Color(1, 1, 1);
let lights = [], fire, chips = [], tentMesh, tentUp = true, tentCol; const tentBits = [];
export function initScene(scene) {
  for (const [k, n] of Object.entries({ plank: 900, bark: 700, stone: 300, brick: 500, cloth: 200, metal: 160, leaf: 200 })) im[k] = new Imm(scene, k === 'bark' ? logGeo : k === 'stone' ? GEO.rock : boxGeo, k === 'stone' ? M.rock : M[k], n);
  for (const [k, n] of Object.entries({ basket: 90, axehead: 60 })) im[k] = new Imm(scene, GEO[k], M[k], n);
  im.limb = new Imm(scene, new T.CapsuleGeometry(0.5, 1, 3, 8), new T.MeshStandardMaterial({ roughness: 1 }), 900);
  im.ball = new Imm(scene, new T.SphereGeometry(0.5, 12, 9), new T.MeshStandardMaterial({ roughness: 0.9 }), 500);
  im.hat = new Imm(scene, new T.CylinderGeometry(0.28, 0.5, 1, 12), new T.MeshStandardMaterial({ roughness: 1 }), 400);
  im.chip = new Imm(scene, boxGeo, new T.MeshStandardMaterial({ roughness: 1 }), 260, false);
  im.flame = new Imm(scene, new T.ConeGeometry(0.5, 1, 7), new T.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 12, false);
  for (const k of ['bark', ...Object.keys(GEO)]) for (const [g, o, n] of [['ghost', 0.2, 160], ['next', 0.6, 40]]) im[g + k] = new Imm(scene, k === 'bark' ? logGeo : GEO[k], new T.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false }), n, false);
  im.ghost = new Imm(scene, boxGeo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false }), 900, false);
  im.next = new Imm(scene, boxGeo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 40, false);
  for (let i = 0; i < 5; i++) { const l = new T.PointLight(0xffa64d, 0, 17, 1.6); scene.add(l); lights.push(l); } fire = lights[0];
  camp(scene);
}
const fixed = (k, x, y, z, rx, ry, rz, sx, sy, sz, c = 0xffffff) => pools[k].add(mat4(out, x, y, z, rx, ry, rz, sx, sy, sz), col.setHex(c));
function camp(scene) {
  const y0 = (x, z) => heightAt(x, z), Q = Math.PI / 2; let { x, z } = BENCH, y = y0(x, z);
  fixed('plank', x, y + 0.92, z, 0, 0, 0, 2.3, 0.1, 0.85); fixed('plank', x, y + 0.35, z, 0, 0, 0, 1.9, 0.06, 0.6);
  for (const a of [-1, 1]) for (const b of [-1, 1]) fixed('plank', x + a * 0.95, y + 0.44, z + b * 0.32, 0, 0, Q, 0.92, 0.11, 0.11);
  fixed('barrel', x - 1.65, y + 0.4, z + 0.3, 0, 0, 0, 0.62, 0.8, 0.62, 0xb07a48); fixed('metal', x - 1.2, y + 0.98, z + 0.2, 0, 0, 0, 0.16, 0.24, 0.24); fixed('metal', x + 0.7, y + 0.99, z - 0.25, 0, 0.4, 0, 0.5, 0.03, 0.12); fixed('plank', x + 0.42, y + 1, z - 0.13, 0, 0.4, 0, 0.16, 0.05, 0.14, 0xb07040);
  G.cols.push({ x0: x - 1.1, x1: x + 1.1, z0: z - 0.4, z1: z + 0.4 });
  // chopping block and the fishing jetty
  y = y0(BLOCK.x, BLOCK.z); fixed('bark', BLOCK.x, y + 0.28, BLOCK.z, 0, 0, Q, 0.56, 0.6, 0.6); for (let i = 0; i < 7; i++) fixed('bark', BLOCK.x + 0.75 + (i % 3) * 0.2, y + 0.1 + (i / 3 | 0) * 0.18, BLOCK.z - 0.35, 0, Q, 0, 0.5, 0.18, 0.18, 0xe0c0a0);
  { const J = JETTY, n = 16, w = (J.x1 - J.x0) / n; for (let i = 0; i < n; i++) fixed('plank', J.x0 + (i + 0.5) * w, J.y - 0.05, 48.1, 0, Q, 0, 2.2, 0.08, w - 0.03, 0xd8ccb8); for (let i = 0; i < 4; i++) for (const s of [J.z0 + 0.12, J.z1 - 0.12]) fixed('bark', J.x0 + 0.4 + i * 2.1, J.y - 1, s, 0, 0, Q, 2.9, 0.18, 0.18); fixed('plank', J.x0 + 0.7, J.y + 0.18, J.z1 - 0.5, 0, 0.3, 0, 0.5, 0.36, 0.4, 0xb89a78); fixed('bark', J.x0 + 1.5, J.y + 0.9, J.z1 - 0.2, 0, 0, 1.25, 2.2, 0.04, 0.04); }
  // tent
  ({ x, z } = TENT); y = y0(x, z); const v = [], tri = (...p) => v.push(...p.flat()), w = 1.5, h = 2.1, d = 1.7, A = [-w, 0, d], B = [w, 0, d], C = [0, h, d + 0.25], D = [-w, 0, -d], E = [w, 0, -d], F = [0, h, -d];
  tri(A, C, F, A, F, D); tri(B, E, F, B, F, C); tri(D, F, E); tri(A, [-0.75, 0, d + 0.35], C); tri(B, C, [0.75, 0, d + 0.35]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); tentMesh = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xe9d9b4, side: T.DoubleSide, roughness: 1 })); tentMesh.position.set(x, y, z); tentMesh.castShadow = tentMesh.receiveShadow = true; scene.add(tentMesh);
  const bit = (...a) => { const id = fixed(...a); tentBits.push({ k: a[0], id, m: out.clone() }); };
  bit('bark', x, y + 1.08, z + d + 0.15, 0, 0, Q, 2.3, 0.08, 0.08); bit('bark', x, y + h, z, 0, Q, 0, 4.1, 0.08, 0.08); bit('cloth', x, y + 0.08, z - 0.1, 0, 0, 0, 0.9, 0.14, 2.1, 0x8a4b3c); bit('cushion', x, y + 0.22, z - 0.9, 0, 0, 0, 0.7, 0.2, 0.4);
  G.cols.push(tentCol = { x0: x - w, x1: x + w, z0: z - d, z1: z + d - 0.2 });
  ({ x, z } = FIRE); y = y0(x, z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; fixed('rock', x + Math.sin(a) * 0.6, y + 0.08, z + Math.cos(a) * 0.6, 0.2, a * 3, 0.1, 0.42, 0.3, 0.36, 0xc8c4ba); }
  for (let i = 0; i < 4; i++) fixed('bark', x, y + 0.16, z, 0, i * 0.8, 0.2, 0.9, 0.13, 0.13, 0x776655); fixed('bark', x + 0.3, y + 0.2, z + 1.7, 0, 0.1, 0, 1.7, 0.36, 0.36);
  for (const [r, p] of Object.entries(PILES)) { const y = y0(p.x, p.z); if (r === 'log') for (const a of [-1.25, 1.25]) fixed('bark', p.x + a, y + 0.6, p.z, 0, 0, Q, 1.5, 0.13, 0.13); else fixed('plank', p.x, y + 0.03, p.z, 0, 0, 0, r === 'plank' ? 2.3 : 1.7, 0.07, 1.3, 0xc8c0b0); }
}
const NONE = new T.Matrix4().makeScale(0, 0, 0);
function pitchTent(up) { // the tent is packed away while the mayor's house stands
  tentUp = tentMesh.visible = up; for (const b of tentBits) pools[b.k].set(b.id, up ? b.m : NONE); G.cols = G.cols.filter(c => c !== tentCol); if (up) G.cols.push(tentCol); campMoved();
}
export const P = (k, x, y, z, rx, ry, rz, sx, sy, sz, c) => { mat4(loc, x, y, z, rx, ry, rz, sx, sy, sz); im[k].push(out.multiplyMatrices(root, loc), c === undefined ? white : col.setHex(c)); };
export const at = (x, y, z, a) => mat4(root, x, y, z, 0, a, 0, 1, 1, 1);
const Q = Math.PI / 2;
export function goods(r, n, x = 0, y = 0, z = 0) { // an armful, relative to the last at()
  if (r === 'log') for (let i = 0; i < n; i++) { const l = i / 3 | 0, k = i % 3; P('bark', x + (k === 2 ? 0.13 : k * 0.26), y + l * 0.44 + (k === 2 ? 0.22 : 0), z, 0, Q, 0, 1.8, 0.25, 0.25); }
  else if (r === 'plank') for (let i = 0; i < n; i++) P('plank', x + (i % 2) * 0.24, y + (i >> 1) * 0.055, z, 0, Q, 0, 2, 0.045, 0.22);
  else if (r === 'stone') for (let i = 0; i < n; i++) P('stone', x + (i % 2) * 0.24, y + (i >> 2) * 0.2, z + ((i >> 1) % 2) * 0.26, 0, i * 1.4, 0, 0.3, 0.25, 0.3);
  else if (r === 'brick') for (let i = 0; i < n; i++) P('brick', x + (i % 2) * 0.24, y + (i >> 2) * 0.1, z + ((i >> 1) % 2) * 0.13, 0, 0, 0, 0.22, 0.09, 0.11);
  else { P('basket', x, y + 0.09, z, 0, 0, 0, 0.56, 0.26, 0.44, 0xc8a064); for (let i = 0; i < Math.min(n, 9); i++) P('ball', x - 0.16 + (i % 3) * 0.16, y + 0.2, z - 0.1 + (i / 3 | 0) * 0.1, 0, 0, 0, 0.13, 0.13, 0.13, 0xb8202c); }
}
function piles() {
  let p = PILES.log, y = heightAt(p.x, p.z), n = Math.min(G.stock.log, 36), row = 0, i = 0; while (i < n) { const w = 8 - row; for (let k = 0; k < w && i < n; k++, i++) { at(p.x - (w - 1) * 0.145 + k * 0.29, y + 0.15 + row * 0.25, p.z, 0); P('bark', 0, 0, 0, 0, Q, 0, 1.9, 0.28, 0.28); } row++; }
  p = PILES.plank; y = heightAt(p.x, p.z); n = Math.min(G.stock.plank, 100); for (i = 0; i < n; i++) { const l = i / 5 | 0; at(p.x + (l % 3 - 1) * 0.02, y + 0.09 + l * 0.056, p.z - 0.48 + (i % 5) * 0.24, 0); P('plank', 0, 0, 0, 0, 0, 0, 2.1, 0.048, 0.22); }
  p = PILES.stone; y = heightAt(p.x, p.z); n = Math.min(G.stock.stone, 48); for (i = 0; i < n; i++) { const l = i / 12 | 0; at(p.x - 0.55 + (i % 4) * 0.36, y + 0.2 + l * 0.26, p.z - 0.36 + ((i >> 2) % 3) * 0.36, 0); P('stone', 0, 0, 0, 0, i * 1.7, 0, 0.44, 0.34, 0.44); }
  p = PILES.brick; y = heightAt(p.x, p.z); n = Math.min(G.stock.brick, 200) / 2; for (i = 0; i < n; i++) { const l = i / 20 | 0; at(p.x - 0.5 + (i % 5) * 0.25, y + 0.12 + l * 0.12, p.z - 0.3 + ((i / 5 | 0) % 4) * 0.2, 0); P('brick', 0, 0, 0, 0, 0, 0, 0.24, 0.11, 0.18); }
  p = PILES.food; y = heightAt(p.x, p.z); n = Math.min(G.stock.food, 90); for (i = 0; i * 10 < n || i < 1; i++) { at(p.x - 0.5 + (i % 3) * 0.52, y + 0.1 + (i / 6 | 0) * 0.36, p.z - 0.22 + ((i / 3 | 0) % 2) * 0.46, 0); goods('food', Math.min(9, n - i * 10)); }
  y = heightAt(BENCH.x, BENCH.z); at(BENCH.x, y + 1.1, BENCH.z, 0); for (i = 0; i < Math.min(G.bench, 6); i++) P('bark', -0.05 + (i >> 1) * 0.02, i > 1 ? 0.1 + (i >> 1) * 0.12 : 0, i % 2 ? 0.16 : -0.12, 0, 0, 0, 1.7, 0.26, 0.26);
  for (const t of G.items) { at(t.x, floorAt(t.x, t.z) + 0.13, t.z, t.rot); goods(t.r, 1); }
}
const SKIN = [0xf0c8a4, 0xd9a47a, 0xa8714a, 0x7a4d32, 0xe8b890, 0x5e3b28], HAIR = [0x2a1c14, 0x5a3820, 0xa86a30, 0xd8b060, 0x8a8a88, 0x3a2a24, 0x9a4020], CLOTH = [0x4f6f8f, 0x8a4a3c, 0x5e7d4a, 0xb08a48, 0x6a5078, 0x3f6f6a, 0x9a6a50];
const JOBC = { woodcutter: 0xa83c30, sawyer: 0xc08a3c, builder: 0x3c6ea0, forager: 0x6a8a3c, farmer: 0x7a9a4a, mason: 0x77787c, brickmaker: 0xa85a3c, trader: 0x7a4a8a };
function person(v) {
  if (v.hidden) return; if (!v.look) { const r = rng(v.seed), p = a => a[r() * a.length | 0]; v.look = { skin: p(SKIN), hair: p(HAIR), cloth: p(CLOTH), legs: p([0x4a3c30, 0x3a4048, 0x5c4a34]), skirt: r() < 0.45, long: r() < 0.5, h: 0.92 + r() * 0.15 }; }
  const L = v.look, w = v.anim === 'walk' ? Math.sin(v.phase) : 0, t = v.t, k = v.anim; let la = -w * 0.6, ra = w * 0.6, lean = 0, bob = Math.abs(w) * 0.04;
  if (k === 'chop') { ra = la = -1.5 + Math.sin(t * 5.7) * 1; lean = 0.12; } else if (k === 'hammer') { ra = -1.5 + Math.sin(t * 12) * 0.6; la = -0.9; } else if (k === 'saw') { ra = la = -0.95 + Math.sin(t * 8) * 0.3; lean = 0.28; } else if (k === 'bend') { ra = la = -1; lean = 0.65; } else if (k === 'hoe') { ra = la = -0.9 + Math.sin(t * 4) * 0.35; lean = 0.3; } else if (k === 'eat') { ra = -1.95 + Math.sin(t * 5) * 0.28; la = -0.5; } else if (k === 'fish') { ra = la = -1.15 + Math.sin(t * 1.3) * 0.08; } else if (k === 'wave') { ra = Math.sin(t * 1.1) > 0.4 ? -2.6 + Math.sin(t * 9) * 0.25 : -0.3; } else if (!w) { la = Math.sin(t * 1.4) * 0.05; ra = -la; }
  if (v.carry) { ra = -1.25; la = v.carry.r === 'log' || v.carry.r === 'plank' ? la : -1.25; }
  mat4(root, v.x, floorAt(v.x, v.z) + bob, v.z, 0, v.ang, 0, L.h, L.h, L.h); const top = JOBC[v.job] || L.cloth, cz = Math.sin(lean), cy = Math.cos(lean);
  for (const [s, a] of [[-1, w * 0.62], [1, -w * 0.62]]) { P('limb', s * 0.11, 0.86 - Math.cos(a) * 0.4, -Math.sin(a) * 0.4, a, 0, 0, 0.19, 0.42, 0.2, L.legs); P('ball', s * 0.11, 0.9 - Math.cos(a) * 0.84, -Math.sin(a) * 0.8 + 0.05, a, 0, 0, 0.17, 0.13, 0.3, 0x2e221a); }
  const up = (x, y, z) => [x, 0.88 + y * cy - z * cz, z * cy + y * cz]; let [x, y, z] = up(0, 0.3, 0); P('limb', x, y, z, lean, 0, 0, 0.42, 0.37, 0.28, top); if (L.skirt) P('hat', 0, 0.68, 0, 0, 0, 0, 0.56, 0.52, 0.46, top); [x, y, z] = up(0, 0.05, 0); P('hat', x, y, z, lean, 0, 0, 0.45, 0.08, 0.34, 0x3a2a1c);
  for (const [s, a] of [[-1, la], [1, ra]]) { const [sx, sy, sz] = up(s * 0.27, 0.53, 0); P('limb', sx, sy - Math.cos(a) * 0.24, sz - Math.sin(a) * 0.24, a, 0, s * 0.08, 0.13, 0.27, 0.13, top); P('ball', sx, sy - Math.cos(a) * 0.53, sz - Math.sin(a) * 0.53, 0, 0, 0, 0.13, 0.14, 0.13, L.skin);
    if (s > 0 && v.eating) P('ball', sx - 0.02, sy - Math.cos(a) * 0.6, sz - Math.sin(a) * 0.6 + 0.03, 0, 0, 0, 0.13, 0.13, 0.13, 0xc8402c);
    if (s > 0 && ['chop', 'hammer', 'hoe'].includes(k)) { const hy = sy - Math.cos(a) * 0.53, hz = sz - Math.sin(a) * 0.53, l = k === 'hammer' ? 0.34 : 0.85, b = a + (k === 'hoe' ? 0.5 : -1.2) + (k === 'hoe' ? 0 : 0.2); P('plank', sx, hy - Math.cos(b) * l * 0.4, hz - Math.sin(b) * l * 0.4, b, 0, 0, 0.045, l, 0.045); if (k === 'chop' && v.job === 'woodcutter') P('axehead', sx, hy - Math.cos(b) * l * 0.85, hz - Math.sin(b) * l * 0.85, b, Q, 0, 0.28, 0.24, 0.07); else P('metal', sx, hy - Math.cos(b) * l * 0.85, hz - Math.sin(b) * l * 0.85, b, 0, 0, 0.06, 0.12, 0.26); } }
  [x, y, z] = up(0, 0.82, 0.02); P('ball', x, y, z, lean, 0, 0, 0.27, 0.32, 0.29, L.skin); P('ball', x, y - 0.01, z + 0.15, 0, 0, 0, 0.05, 0.06, 0.05, L.skin); for (const s of [-1, 1]) P('ball', x + s * 0.06, y + 0.03, z + 0.125, 0, 0, 0, 0.035, 0.045, 0.03, 0x1c1410);
  P('ball', x, y + 0.055, z - 0.035, lean, 0, 0, 0.3, 0.29, 0.29, L.hair); if (L.long) P('ball', x, y - 0.1, z - 0.1, lean, 0, 0, 0.27, 0.36, 0.16, L.hair);
  if (['farmer', 'forager', 'trader'].includes(v.job)) { P('hat', x, y + 0.13, z, lean, 0, 0, 0.62, 0.04, 0.62, 0xe0c070); P('hat', x, y + 0.21, z, lean, 0, 0, 0.32, 0.15, 0.32, 0xe0c070); } else if (v.job) P('ball', x, y + 0.11, z - 0.01, lean, 0, 0, 0.32, 0.23, 0.33, top);
  if (k === 'fish') { P('plank', 0.1, 1.55, 1.15, -0.55, 0, 0, 0.035, 0.035, 1.9); P('cloth', 0.1, 1.05, 1.98, 0, 0, 0, 0.012, 2, 0.012); }
  if (v.wish) { const b = 2.15 + Math.sin(t * 2.5) * 0.05; P('chip', 0, b + 0.2, 0, 0, t, 0, 0.09, 0.26, 0.09, 0xffc21a); P('chip', 0, b - 0.04, 0, 0, t, 0, 0.09, 0.09, 0.09, 0xffc21a); }
  if (v.carry) { if (v.carry.r === 'log' || v.carry.r === 'plank') goods(v.carry.r, v.carry.n, 0.2, 1.52, 0); else goods(v.carry.r, v.carry.n, -0.12, 1.02, 0.42); }
}
export function burst(x, y, z, n, c, sp = 2.4, size = 0.07) { for (let i = 0; i < n && chips.length < 250; i++) chips.push({ x, y, z, vx: (Math.random() - 0.5) * sp, vy: Math.random() * sp + 0.6, vz: (Math.random() - 0.5) * sp, t: 0.7 + Math.random() * 0.6, c: Array.isArray(c) ? c[i % c.length] : c, s: size * (0.5 + Math.random()), a: Math.random() * 6 }); }
const ghostOf = (g, k) => im[g + k] || im[g];
export function ghostSite(b, target) { // the pieces still to come in this stage
  const local = new T.Matrix4(); for (const p of openParts(b)) for (let i = b.n[p.i]; i < p.pieces.length; i++) { const next = i === b.n[p.i] && target === p && !b.loose; for (const q of p.pieces[i].b) ghostOf(next ? 'next' : 'ghost', q[0]).push(boxMatrix(b, q, false, local), col.setHex(next ? 0xffd54a : 0xfff6dc)); }
}
export function ghostBuilding(b, ok) { const local = new T.Matrix4(); for (const s of stagesOf(b.type)) for (const p of s.parts) for (const pc of p.pieces) for (const q of pc.b) ghostOf('ghost', q[0]).push(boxMatrix(b, q, false, local), col.setHex(ok ? 0x9fe8ff : 0xff5a3c)); }
export function drawScene(dt, time, eye) {
  if (tentUp === has('mayor')) pitchTent(!tentUp);
  piles(); for (const v of G.people) person(v);
  for (const c of chips) { c.t -= dt; c.vy -= 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += dt * 8; const g = heightAt(c.x, c.z) + 0.03; if (c.y < g) { c.y = g; c.vx = c.vz = c.vy = 0; } im.chip.push(mat4(out, c.x, c.y, c.z, c.a, c.a, 0, c.s, c.s * 0.4, c.s * 1.6), col.setHex(c.c)); } chips = chips.filter(c => c.t > 0);
  const fy = heightAt(FIRE.x, FIRE.z); for (let i = 0; i < 5; i++) { const f = 0.75 + Math.sin(time * (7 + i * 1.7) + i) * 0.25; im.flame.push(mat4(out, FIRE.x + Math.sin(i * 2.4) * 0.14, fy + 0.2 + f * 0.3, FIRE.z + Math.cos(i * 2.4) * 0.14, 0, i, Math.sin(time * 3 + i) * 0.1, 0.34, f * 0.75, 0.34), col.setHex([0xff7a1a, 0xffb52e, 0xff5a10][i % 3])); }
  fire.position.set(FIRE.x, fy + 0.9, FIRE.z); fire.intensity = (3 + night.value * 22) * (0.9 + Math.sin(time * 11) * 0.06 + Math.sin(time * 17) * 0.05);
  const L = night.value > 0.05 ? G.buildings.filter(b => b.done && (BP[b.type].light || BP[b.type].cap || BP[b.type].own)).map(b => ({ b, d: Math.hypot(b.x - eye.x, b.z - eye.z) - (BP[b.type].light ? 4 : 0) })).sort((a, b) => a.d - b.d) : [];
  for (let i = 1; i < lights.length; i++) { const e = L[i - 1]; lights[i].intensity = e ? night.value * 16 : 0; if (e) lights[i].position.set(e.b.x, e.b.y + (BP[e.b.type].light || 1.9), e.b.z); }
  // indoors, the better the building the brighter the room, by day as well
  const room = G.buildings.find(b => { if (!b.done || b.lv < 2 || !(BP[b.type].cap || ['tavern', 'store', 'smith', 'hall', 'mayor'].includes(b.type))) return false; const [w, d] = dims(b.type, b.r); return Math.abs(b.x - eye.x) < w && Math.abs(b.z - eye.z) < d; });
  if (room) { lights[1].position.set(room.x, room.y + 2.2, room.z); lights[1].intensity = Math.max(lights[1].intensity, 3 + room.lv * 1.5); }
  for (const k in im) im[k].end();
}
