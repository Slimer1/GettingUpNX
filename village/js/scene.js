// Draws the things that move or change every frame: people, goods, piles, ghosts, chips, lights, and the camp.
import { T, M, Imm, boxGeo, logGeo, mat4, night, quality as Q0 } from './gfx.js';
import { GEO, HATS, geoOf } from './shapes.js';
import { capAt, heldAt, waterNear, manor, larder, toWorld, campMoved, dims, G, PILES, BENCH, BLOCK, TENT, FIRE, pools, buildingMatrix, boxMatrix, openParts, floorAt } from './sim.js';
import { BP, indoor, stagesOf, grade } from './blueprints.js';
import { heightAt, JETTY, WATER } from './world.js';
import { REST, Folk, bodyGeometry, henBody, henHead, henLegs, henComb } from './sculpt.js';
import { rng, clamp, lerp, smooth } from './util.js';

const im = {}, root = new T.Matrix4(), loc = new T.Matrix4(), out = new T.Matrix4(), col = new T.Color(), white = new T.Color(1, 1, 1);
export const drawers = [], im2 = im; // other files add their own things to draw here
export const kind = (scene, k, geo, mat, n, shadow = true) => { im[k] = new Imm(scene, geo, mat, n, shadow); };
export const lamp = (i, x, y, z, c, power) => { const l = lights[i]; l.color.setHex(c); l.position.set(x, y, z); l.intensity = power; };
let lights = [], fire, chips = [], tentMesh, tentUp = true, tentCol; const tentBits = [];
export function initScene(scene) {
  for (const [k, n] of Object.entries({ plank: 2600, bark: 1100, stone: 800, brick: 1600, cloth: 300, metal: 500, leaf: 200 })) im[k] = new Imm(scene, k === 'bark' ? logGeo : k === 'stone' ? GEO.rock : boxGeo, k === 'stone' ? M.rock : M[k], n);
  for (const [k, n] of Object.entries({ basket: 260, ring: 60, cyl: 260, axehead: 60, pickhead: 60, fish: 160, barrel: 30, sack: 90, crate: 90, crop: 120, wheat: 120 })) im[k] = new Imm(scene, GEO[k], M[k], n);
  for (const k in HATS) im['on' + k] = new Imm(scene, HATS[k], M.worn, 60);
  im.limb = new Imm(scene, new T.CapsuleGeometry(0.5, 1, 3, 8), new T.MeshStandardMaterial({ roughness: 1 }), 2600);
  im.ball = new Imm(scene, new T.SphereGeometry(0.5, 12, 9), new T.MeshStandardMaterial({ roughness: 0.9 }), 3200);
  im.hat = new Imm(scene, new T.CylinderGeometry(0.28, 0.5, 1, 12), new T.MeshStandardMaterial({ roughness: 1 }), 400);
  im.chip = new Imm(scene, boxGeo, new T.MeshStandardMaterial({ roughness: 1 }), 260, false);
  im.flame = new Imm(scene, new T.ConeGeometry(0.5, 1, 7), new T.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 12, false);
  for (const k of ['bark', ...Object.keys(GEO)]) for (const [g, o, n] of [['ghost', 0.2, 160], ['next', 0.6, 40]]) im[g + k] = new Imm(scene, k === 'bark' ? logGeo : GEO[k], new T.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false }), n, false);
  im.ghost = new Imm(scene, boxGeo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false }), 900, false);
  im.next = new Imm(scene, boxGeo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 130, false);
  for (let i = 0; i < 5; i++) { const l = new T.PointLight(0xffa64d, 0, 17, 1.6); scene.add(l); lights.push(l); } fire = lights[0];
  { const c = Q0.fine ? 1 : 1.6, m = new T.MeshStandardMaterial({ roughness: 0.95 }); for (const [k, g] of [['hen', henBody(0.021 * c)], ['henhead', henHead(0.015 * c)], ['henlegs', henLegs(0.008 * c)], ['hencomb', henComb(0.009 * c)]]) im[k] = new Imm(scene, g, m, 60); }
  folk = new Folk(scene, bodyGeometry(Q0.fine, Q0.fine ? 0.0098 : 0.0125), 90); folkFar = new Folk(scene, bodyGeometry(false, 0.02), 160); folkTiny = new Folk(scene, bodyGeometry(false, 0.034, 2.9), 160);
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
export function goods(r, n, x = 0, y = 0, z = 0, kind = 'berry') { // an armful, relative to the last at()
  if (r === 'log') for (let i = 0; i < n; i++) { const l = i / 3 | 0, k = i % 3; P('bark', x + (k === 2 ? 0.13 : k * 0.26), y + l * 0.44 + (k === 2 ? 0.22 : 0), z, 0, Q, 0, 1.8, 0.25, 0.25); }
  else if (r === 'plank') for (let i = 0; i < n; i++) P('plank', x + (i % 2) * 0.24, y + (i >> 1) * 0.055, z, 0, Q, 0, 2, 0.045, 0.22);
  else if (r === 'stone') for (let i = 0; i < n; i++) P('stone', x + (i % 2) * 0.24, y + (i >> 2) * 0.2, z + ((i >> 1) % 2) * 0.26, 0, i * 1.4, 0, 0.3, 0.25, 0.3);
  else if (r === 'brick') for (let i = 0; i < n; i++) P('brick', x + (i % 2) * 0.24, y + (i >> 2) * 0.1, z + ((i >> 1) % 2) * 0.13, 0, 0, 0, 0.22, 0.09, 0.11);
  else if (r === 'water') for (const s of [-1, 1]) { P('barrel', x + s * 0.32, y, z, 0, 0, 0, 0.28, 0.3, 0.28, 0xb07a48); P('cloth', x + s * 0.32, y + 0.12, z, 0, 0, 0, 0.17, 0.02, 0.17, 0x5aa8c8); }
  else { P('basket', x, y + 0.09, z, 0, 0, 0, 0.56, 0.26, 0.44, 0xc8a064); for (let i = 0; i < Math.min(n, 9); i++) morsel(kind, i, x - 0.16 + (i % 3) * 0.16, y + 0.2, z - 0.1 + (i / 3 | 0) * 0.1); }
}
function morsel(kind, i, x, y, z) { // one helping, as it lies in a basket or a hand
  if (kind === 'fish') P('fish', x, y + 0.02, z, 0, i * 0.7, 0.2, 0.3, 0.15, 0.1, [0xa8c0cc, 0x8aa4b4][i % 2]);
  else if (kind === 'fruit') P('ball', x, y + 0.01, z, 0, i, 0, 0.15, 0.14, 0.15, [0xc8402c, 0xa8b83c, 0xd86a3a][i % 3]);
  else if (kind === 'egg') P('ball', x, y, z, 0.3, i, 0, 0.1, 0.13, 0.1, [0xf4e8d4, 0xd8a878, 0xfaf4ea][i % 3]);
  else if (kind === 'bread') { P('ball', x, y + 0.02, z, 0, 0.5 + i * 0.4, 0, 0.27, 0.13, 0.14, [0xc07a38, 0xd0924a][i % 2]); P('chip', x, y + 0.085, z, 0, 0.5 + i * 0.4, 0, 0.12, 0.01, 0.02, 0xf0d8a0); }
  else if (kind === 'grain') P('ball', x, y + 0.01, z, 0, i, 0, 0.19, 0.11, 0.12, [0xc88a48, 0xd9a050][i % 2]);
  else if (kind === 'veg') { if (i % 3 === 1) P('ball', x, y + 0.02, z, 0, i, 0, 0.17, 0.15, 0.17, 0x7aa84a); else { P('hat', x, y + 0.02, z, 1.2, i * 1.1, 0, 0.09, 0.22, 0.09, 0xe07a28); } }
  else P('ball', x, y, z, 0, 0, 0, 0.13, 0.13, 0.13, 0xb8202c);
}
// What is in store, by kind: baskets of berries, crates of vegetables, sacks and loaves, and fish laid out in rows.
function pantry(x, y, z, a, room) { // room: how many containers fit
  const f = larder(), list = [], KINDS = ['berry', 'fruit', 'veg', 'grain', 'bread', 'egg', 'fish']; for (const k of KINDS) for (let n = Math.ceil(f[k]); n > 0; n -= 10) list.push([k, Math.min(n, 9)]);
  list.sort((a, b) => b[1] - a[1]); const shown = []; for (const k of KINDS) { const l = list.filter(e => e[0] === k), all = list.length; shown.push(...l.slice(0, all <= room ? l.length : Math.max(1, Math.round(l.length / all * room)))); }
  shown.slice(0, room).forEach(([k, n], i) => { const s = Math.sin(a), c = Math.cos(a), u = -0.56 + (i % 3) * 0.56, v = -0.27 + ((i / 3 | 0) % 2) * 0.52; at(x + u * c + v * s, y + (i / 6 | 0) * 0.4, z - u * s + v * c, a);
    if (k === 'veg') { P('crate', 0, 0.1, 0, 0, 0, 0, 0.5, 0.2, 0.42, 0xc89a62); P('crop', 0.1, 0.3, 0.05, 0, i, 0, 0.26, 0.2, 0.26, 0x5c9a3c); for (let j = 0; j < n; j++) morsel(k, j, -0.16 + (j % 3) * 0.16, 0.24, -0.1 + (j / 3 | 0) * 0.1); }
    else if (k === 'grain') { P('sack', -0.09, 0.19, -0.05, 0, i, 0, 0.32, 0.4, 0.3, 0xc4b084); if (n > 3) P('wheat', -0.09, 0.42, -0.05, 0, i, 0, 0.18, 0.26, 0.18, 0xe0bc58); for (let j = 0; j < Math.min(5, n >> 1); j++) morsel(k, j, 0.15 - (j % 2) * 0.05, 0.08 + (j >> 1) * 0.09, -0.1 + (j % 2) * 0.2); }
    else if (k === 'fish') { P('plank', 0, 0.06, 0, 0, 0, 0, 0.52, 0.08, 0.46, 0x9ab0b8); for (let j = 0; j < n; j++) P('fish', -0.02 + (j / 4 | 0) * 0.03, 0.13 + (j / 4 | 0) * 0.07, -0.16 + (j % 4) * 0.1, 1.4, 0, (j % 2) * 0.1, 0.42, 0.17, 0.12, [0xa8c0cc, 0x8aa4b4, 0xc0b0a0][j % 3]); }
    else goods('food', n, 0, 0, 0, k); });
}
const HEAP = { log: 36, plank: 100, stone: 48, brick: 200 };
function heap(r, n, x, y, z, a) { // a neat stack of one thing, on the ground at x, z
  if (r === 'food') { if (n >= 1) pantry(x, y + 0.08, z, a, clamp(Math.ceil(n / 5), 1, 12)); return; } n = Math.min(Math.ceil(n), HEAP[r]); at(x, y, z, a); let i = 0;
  if (r === 'log') for (let row = 0; i < n; row++) { const w = 8 - row; for (let k = 0; k < w && i < n; k++, i++) P('bark', -(w - 1) * 0.145 + k * 0.29, 0.15 + row * 0.25, 0, 0, Q, 0, 1.9, 0.28, 0.28); }
  else if (r === 'plank') for (; i < n; i++) { const l = i / 5 | 0; P('plank', (l % 3 - 1) * 0.02, 0.09 + l * 0.056, -0.48 + (i % 5) * 0.24, 0, 0, 0, 2.1, 0.048, 0.22); }
  else if (r === 'stone') for (; i < n; i++) P('stone', -0.55 + (i % 4) * 0.36, 0.2 + (i / 12 | 0) * 0.26, -0.36 + ((i >> 2) % 3) * 0.36, 0, i * 1.571, 0, 0.38, 0.3, 0.38);
  else for (n /= 2; i < n; i++) P('brick', -0.5 + (i % 5) * 0.25, 0.12 + (i / 20 | 0) * 0.12, -0.3 + ((i / 5 | 0) % 4) * 0.2, 0, 0, 0, 0.24, 0.11, 0.18);
}
function piles() {
  for (const r in PILES) { const p = PILES[r], y = heightAt(p.x, p.z), n = heldAt(null, r); if (r === 'food' && n < 1) { at(p.x, y + 0.1, p.z, 0); goods('food', 0); } else heap(r, n, p.x, y, p.z, 0); }
  for (const b of G.buildings) { // what each building has in it, if you are near enough to see
    if (!b.done || !b.hold) continue; const bp = BP[b.type], a = b.r * Q, d = Math.hypot(b.x - eyeAt.x, b.z - eyeAt.z); if (d > 55) continue;
    for (const h of bp.hold || []) if (b.hold[h.r]) { const [x, z] = toWorld(b, h.x, h.z); heap(h.r, b.hold[h.r], x, bp.flat || indoor(b.type) ? b.y + (indoor(b.type) ? 0.2 : 0) : Math.max(b.y, heightAt(x, z)), z, a + (h.a ? Q : 0)); }
    if (bp.bays && d < Math.max(bp.w, bp.d) / 2 + 9) for (const [u, w, r] of bp.bays) { const n = b.hold[r]; if (!n) continue; const same = bp.bays.filter(q => q[2] === r).length, full = (HEAP[r] || 60) * same, [x, z] = toWorld(b, u, w); heap(r, (capAt(b, r) <= full ? n : n / capAt(b, r) * full) / same, x, b.y + 0.2, z, a); }
  }
  let y, i;
  y = heightAt(BENCH.x, BENCH.z); at(BENCH.x, y + 1.1, BENCH.z, 0); for (i = 0; i < Math.min(G.bench, 6); i++) P('bark', -0.05 + (i >> 1) * 0.02, i > 1 ? 0.1 + (i >> 1) * 0.12 : 0, i % 2 ? 0.16 : -0.12, 0, 0, 0, 1.7, 0.26, 0.26);
  for (const t of G.items) { at(t.x, floorAt(t.x, t.z) + 0.13, t.z, t.rot); goods(t.r, 1); }
}
const SKIN = [0xe8bd9a, 0xdfae86, 0xd69f74, 0xcf9468, 0xb57c50, 0x96613c, 0x74482c, 0x583624, 0xebc3a6], HAIR = [0x17110e, 0x2b1b12, 0x4a2e1a, 0x6e4526, 0x9a6632, 0xcf9f52, 0xe6c882, 0x8f3a18, 0xb5552a], GREY = [0x8c8a86, 0xb9b5ae, 0xe4e0d8], IRIS = [0x3a2010, 0x55341a, 0x6b4a20, 0x5d6a34, 0x3f7a58, 0x3c78a8, 0x7fa4ba, 0x6d7a84], CLOTH = [0x4f6f8f, 0x8a4a3c, 0x5e7d4a, 0xb08a48, 0x6a5078, 0x3f6f6a, 0x9a6a50];
function features(v) { // everything about how one person looks, worked out from their own number so that it never changes
  const r = rng(v.seed), p = a => a[r() * a.length | 0], g = (k = 1) => clamp((r() + r() + r() - 1.5) * 1.35, -1.3, 1.3) * k, fem = r() < 0.5, tone = r() * SKIN.length | 0, dark = tone > 3 && tone < 8, old = r() < 0.2, some = q => r() < q;
  const L = { fem, old, skin: SKIN[tone], hair: old ? p(GREY) : p(dark ? HAIR.slice(0, 3) : HAIR), iris: p(dark ? IRIS.slice(0, 3) : IRIS), cloth: p(CLOTH), legs: p([0x4a3c30, 0x3a4048, 0x5c4a34]), skirt: fem && some(0.65), h: (fem ? 0.9 : 0.95) + r() * 0.13, w: 0.95 + r() * 0.13, own: col.setHSL(v.id * 0.618034 % 1, 0.8, [0.5, 0.36, 0.68][v.id % 3]).getHex() }; // `own` is a colour nobody else has
  L.crown = fem ? p(dark ? [1, 3, 3, 2] : [1, 1, 5, 2, 3]) : old && some(0.6) ? p([4, 4, 0]) : p(dark ? [1, 1, 3, 0, 2] : [1, 2, 5, 5, 2, 1, 4, 0]); L.back = fem ? (L.crown === 3 ? p([0, 0, 2]) : p([1, 1, 2, 3, 4, 0])) : L.crown === 1 && some(0.2) ? p([1, 3]) : 0; if ((L.crown === 1 || L.crown === 5) && some(fem ? 0.4 : 0.12)) L.crown += 100;
  L.beard = fem ? 0 : some(old ? 0.75 : 0.5) ? p(old ? [1, 2, 4, 4] : [1, 1, 2, 3, 3, 4]) : 0; const stubble = fem || L.beard === 1 || L.beard === 4 ? 0 : r() * 4 | 0, freckles = !dark && some(0.3) ? 1 : 0, lips = fem ? 1 + (r() * 3 | 0) : 1 + (r() * 2 | 0), age = old ? 3 : r() * 2.4 | 0, brow = fem ? r() * 2 | 0 : 1 + (r() * 3 | 0); L.beard += 10 * (stubble + 8 * lips + 32 * freckles + 64 * age + 256 * brow);
  const f = fem ? -0.4 : 0.3, wide = dark ? 0.45 : 0; // width, length, jaw, cheeks | nose length, width, tip, bump | mouth, eye spacing, eye size, brow ridge | eye tilt, lips, chin, forehead
  L.face = [g(1.1), g(1.1) + f * 0.4, g(1.1) + f, g(1.3), g(1.2) + f * 0.4, g(1.1) + wide, g(1.1) - f * 0.6, g(1.1) + f * 0.3, g(1.2), g(1.1), g(1) - f, g(0.9) + f * 1.2, g(1.2) - f * 0.6, g(1) + wide - f * 0.8, g(1.1) + f * 0.7, g(1.1)].map((n, i) => n * [0.85, 0.85, 0.7, 0.6, 0.75, 0.7, 0.75, 0.6, 0.8, 0.8, 0.7, 0.45, 0.75, 0.75, 0.65, 0.8][i]); // enough to tell people apart, without anyone looking like a caricature
  L.gait = { swing: 0.8 + r() * 0.5, bounce: 0.75 + r() * 0.6, sway: 0.7 + r() * (fem ? 1 : 0.7), lean: r() * 0.07, bend: r() * 0.08, wide: r() * 0.025, step: 0.94 + r() * 0.12, tilt: r() * 6 }; return L;
}
const JOBC = { woodcutter: 0xa83c30, sawyer: 0xc08a3c, builder: 0x3c6ea0, forager: 0x6a8a3c, farmer: 0x7a9a4a, mason: 0x77787c, brickmaker: 0xa85a3c, trader: 0x7a4a8a, innkeeper: 0x7a5a30, fisher: 0x3f6f8a, watercarrier: 0x3f8a9a, henkeeper: 0xc08a5a, weaver: 0x8c4a6a, baker: 0xe4dccb, teacher: 0x2c3444, potter: 0x4f7288, healer: 0x4a8a6a, haulier: 0xa8642c };
// ---------- people ----------
// Every villager has shoulders, elbows, wrists, waist, neck, hips, knees and ankles. A pose says where the hands and feet
// go and how the body leans; the elbows and knees are worked out from that, and one pose melts into the next.
// The numbers: lean, twist, sink (how far the hips drop), nod, look, sway, then left hand, right hand, left foot, right foot (x, y, z each).
const UP = new T.Vector3(0, 1, 0), dirV = new T.Vector3(), quat = new T.Quaternion(), sizeV = new T.Vector3(), midV = new T.Vector3();
function bone(k, a, b, w, d, c, more = 0) { // a limb from a to b
  dirV.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = dirV.length() || 1e-4; quat.setFromUnitVectors(UP, dirV.multiplyScalar(1 / l));
  loc.compose(midV.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), quat, sizeV.set(w, k === 'limb' ? l / 2 + w * 0.3 + more : l + more, d)); im[k].push(out.multiplyMatrices(root, loc), c === undefined ? white : col.setHex(c));
}
function joint(a, b, l1, l2, px, py, pz) { // the elbow or knee between a and b, bending towards (px, py, pz); b is pulled in if it is out of reach
  let x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], d = Math.hypot(x, y, z) || 1e-4; const most = (l1 + l2) * 0.995; if (d > most) { const k = most / d; x *= k; y *= k; z *= k; b[0] = a[0] + x; b[1] = a[1] + y; b[2] = a[2] + z; d = most; }
  x /= d; y /= d; z /= d; const u = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)), k = px * x + py * y + pz * z; px -= k * x; py -= k * y; pz -= k * z; const n = Math.hypot(px, py, pz) || 1;
  return [a[0] + x * u + px / n * h, a[1] + y * u + py / n * h, a[2] + z * u + pz / n * h];
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ease = t => t * t * (3 - 2 * t);
const blow = u => u < 0.12 ? 0 : u < 0.62 ? ease((u - 0.12) / 0.5) : u < 0.76 ? 1 : 1 - ((u - 0.76) / 0.24) ** 2; // 0 as the tool lands, 1 at the top of the swing
function pose(v, t, tool) {
  const k = v.anim, br = Math.sin(t * 1.7 + v.seed) * 0.012, p = [0.03, 0, -0.04, 0, Math.sin(t * 0.37 + v.seed) * 0.5 * smooth(0.2, 0.7, Math.sin(t * 0.23 + v.seed * 3)), Math.sin(t * 0.5 + v.seed) * 0.02, -0.3, 0.86 + br, 0.08, 0.3, 0.86 + br, 0.08, -0.12, 0, 0, 0.13, 0, 0.05, 0, 0, 0, 0, 0], hands = (a, b) => { p.splice(6, 6, ...a, ...b); }, feet = (a, b) => { p.splice(12, 6, ...a, ...b); };
  const h = clamp((v.aimY ?? 1.2) / v.look.h, 0.3, 1.75), beat = v.beat ?? t * 0.9 % 1, a = blow(beat);
  const both = (g, d, len, head, gap = 0.34) => { hands([g[0] + d[0] * 0.05, g[1] + d[1] * 0.05, g[2] + d[2] * 0.05], [g[0] + d[0] * gap, g[1] + d[1] * gap, g[2] + d[2] * gap]); Object.assign(tool, { from: g.map((q, i) => q - d[i] * 0.08), d, len, head }); };
  const unit = d => { const l = Math.hypot(...d); return d.map(q => q / l); };
  if (k === 'walk') {
    // w runs once round for every two steps; the left heel lands at 0. A foot rolls from heel to toe on the ground, then swings through.
    const w = v.phase, G = v.look.gait, len = (v.stride || 1.5) / v.look.h, D = 0.54, A = len * D, TAU = Math.PI * 2, wob = Math.sin(t * 0.9 + v.seed) * 0.5 + Math.sin(t * 0.53 + G.tilt) * 0.5;
    const foot = o => { const u = ((w + o) / TAU % 1 + 1) % 1; let z, y = 0, r; if (u < D) { const q = u / D; z = A * (0.43 - q); r = q < 0.16 ? -0.34 * (1 - ease(q / 0.16)) : q > 0.6 ? 0.82 * ease((q - 0.6) / 0.4) : 0; } else { const q = (u - D) / (1 - D), e = ease(q); z = A * (-0.57 + e + 0.05 * Math.sin(q * Math.PI)); y = 0.115 * Math.sin(Math.PI * Math.pow(q, 0.75)) * G.bounce; r = q < 0.25 ? 0.82 + q * 0.5 : 0.945 - 1.285 * ease((q - 0.25) / 0.75); }
      const c = Math.cos(r), s = Math.sin(r); return r > 0 ? [y + 0.06 * c + 0.11 * s - 0.06, z + 0.06 * s - 0.11 * c + 0.11, r] : [y + 0.06 * c - 0.05 * s - 0.06, z + 0.06 * s + 0.05 * c - 0.05, r]; }; // turning about the ball of the foot, or the heel
    const l = foot(0), r = foot(Math.PI), mid = Math.cos(w - 1.82), c = Math.cos(w), arm = Math.cos(w - 0.3), up = Math.cos(2 * (w - 1.9)), side = -0.09 - G.wide, load = v.carry ? 0.5 : 1;
    p[0] = 0.05 + G.lean + 0.018 * Math.cos(2 * w - 1.2); p[1] = -(0.17 * Math.cos(w - 0.12) + wob * 0.02) * G.swing * load; p[2] = 0.88 + Math.log(Math.exp(-0.914 * 120) + [l, r].reduce((q, f) => q + Math.exp(-120 * (f[0] + 0.1 + Math.sqrt(Math.max(0.2, 0.836 ** 2 - f[1] ** 2)))), 0)) / 120; /* the hips ride as high as both legs can reach, smoothly */ p[3] = -p[0] * 0.35 - 0.02 * up + wob * 0.03; p[4] = -p[1] * 0.75 + wob * 0.14 + clamp((v.turn || 0) * 0.16, -0.45, 0.45); p[5] = -mid * 0.026 * G.sway;
    p[18] = l[2]; p[19] = r[2]; p[20] = 0.15 * c; p[21] = -mid * 0.055 * G.sway; p[22] = mid * 0.04 * G.sway + clamp((v.turn || 0) * -0.03, -0.09, 0.09); feet([side + 0.02, l[0], l[1]], [-side - 0.02, r[0], r[1]]);
    const hand = (s, a) => { const q = 0.06 + a * (a > 0 ? 0.4 : 0.44) * G.swing, R = 0.57 - 0.06 * Math.max(0, a) - G.bend * 0.4; return [s * (0.27 - Math.max(0, a) * 0.045 + G.wide), 1.375 - p[2] - R * Math.cos(q), 0.03 + R * Math.sin(q) - s * p[1] * 0.2]; }; hands(hand(-1, -arm + wob * 0.08), hand(1, Math.cos(w - 0.42) - wob * 0.06)); // arms swing from the shoulder, against the legs
  } else if (k === 'chop' && v.job === 'woodcutter') { // from over the right shoulder, round and into the trunk
    const g = mix([-0.12, 1.02, 0.4], [0.14, 1.36, 0.12], a), d = unit(mix([-0.1, 0.06, 1], [0.5, 0.75, -0.5], a)); both(g, d, 0.86, 'axe', 0.18 + a * 0.24); p[0] = 0.2 - a * 0.14; p[1] = -0.35 + a * 0.85; p[2] = 0.1 - a * 0.05; p[4] = -p[1] * 0.7; feet([-0.2, 0, 0.2], [0.2, 0, -0.16]);
  } else if (k === 'chop') { // a pick, straight over the head
    const g = mix([0, 0.92, 0.36], [0.02, 1.62, 0.02], a), d = unit(mix([0, -0.25, 1], [0.05, 0.75, -0.65], a)); both(g, d, 0.86, 'pick'); p[0] = 0.5 - a * 0.58; p[2] = 0.16 - a * 0.12; p[3] = 0.1; feet([-0.2, 0, 0.22], [0.2, 0, -0.18]);
  } else if (k === 'hammer') {
    const low = smooth(0.75, 0.35, h), y = clamp(h, 0.42, 1.72), g = mix([0.1, y + 0.02, 0.36], [0.27, y + 0.3, 0.16], a), d = unit(mix([-0.1, 0.1, 1], [0.1, 0.9, -0.1], a)); p[0] = 0.14 + low * 0.35; p[1] = a * 0.3 - 0.1; p[2] = 0.04 + low * 0.42; p[3] = (1.3 - y) * 0.35; p[4] = 0;
    hands([-0.07, y - 0.02, 0.46], g); Object.assign(tool, { from: g.map((q, i) => q - d[i] * 0.06), d, len: 0.36, head: 'hammer', nail: 1 }); if (low > 0.5) feet([-0.16, 0, 0.26], [0.17, 0, -0.2]); else feet([-0.15, 0, 0.1], [0.16, 0, -0.08]);
  } else if (k === 'saw') { // long strokes across the log, the left hand holding it still
    const s = Math.sin((beat + 0.25) * 6.2832), y = v.log ? (v.log.y - floorAt(v.x, v.z)) / v.look.h : 1.1, far = v.log ? Math.hypot(v.log.x - v.x, v.log.z - v.z) / v.look.h : 0.7, cut = 0.17 - 0.19 * (v.work || 0);
    p[0] = 0.24 + s * 0.08; p[1] = -0.25 + s * 0.16; p[2] = 0.05; p[3] = 0.35; p[4] = 0.1; hands([-0.26, y + 0.13, far - 0.03], [0.09, y + cut + 0.03, far - 0.47 + s * 0.14]); tool.saw = [0.09, y + cut, far - 0.47 + s * 0.14]; tool.logAt = [0.09, y, far]; feet([-0.17, 0, 0.24], [0.17, 0, -0.24]);
  } else if (k === 'bend') { p[0] = 0.75; p[2] = 0.36; p[3] = 0.2; p[4] = 0; hands([-0.17, 0.3, 0.5], [0.17, 0.3 + Math.sin(t * 5) * 0.05, 0.52 + Math.cos(t * 5) * 0.04]); feet([-0.17, 0, 0.14], [0.17, 0, -0.16]);
  } else if (k === 'hoe') { const u = v.beat ?? t * 0.55 % 1, q = blow(u), g = mix([0.06, 1.12, 0.06], [0.1, 1.28, 0.04], q), d = unit(mix([-0.05, -0.8, 0.75], [-0.05, -0.05, 1], q)); both(g, d, 1.35, v.job === 'brickmaker' ? 'shovel' : 'hoe', 0.42); p[0] = 0.32 - q * 0.16; p[1] = 0.2; p[2] = 0.08; p[3] = 0.2; p[4] = -0.2; feet([-0.17, 0, 0.2], [0.17, 0, -0.18]);
  } else if (k === 'eat') { // sitting on the grass
    const u = t * 0.62 % 1, q = u < 0.3 ? ease(u / 0.3) : u < 0.55 ? 1 : u < 0.8 ? 1 - ease((u - 0.55) / 0.25) : 0; p[0] = 0.12; p[2] = 0.7; p[3] = 0.12 - q * 0.1; hands([-0.17, 0.56, 0.36], mix([0.16, 0.58, 0.38], [0.04, 0.9, 0.2], q)); feet([-0.2, 0, 0.52], [0.2, 0, 0.46]); tool.food = q;
  } else if (k === 'fish') { const q = Math.sin(t * 1.3) * 0.03; hands([-0.06, 1.0 + q, 0.34], [0.1, 1.1 + q, 0.44]); tool.rod = 1; p[4] *= 0.4; feet([-0.15, 0, 0.12], [0.16, 0, -0.08]); }
  else if (k === 'pump') { const y = (1.5 + 0.9 * Math.sin(pumpAng(beat))) / v.look.h, u = clamp((1.7 - y) * 1.6, 0, 1); hands([-0.07, y + 0.03, 0.4], [0.07, y + 0.03, 0.4]); p[0] = 0.05 + u * 0.38; p[2] = 0.02 + u * 0.12; p[4] = 0; feet([-0.16, 0, 0.12], [0.16, 0, -0.12]); }
  else if (k === 'knead') { const s = Math.sin(beat * 6.2832), y = 1.06 / v.look.h; hands([-0.1, y + 0.03 - s * 0.03, 0.42 + s * 0.07], [0.1, y + 0.03 + s * 0.03, 0.42 - s * 0.07]); p[0] = 0.32 + Math.abs(s) * 0.07; p[2] = 0.05; p[3] = 0.25; p[4] = 0; }
  else if (k === 'bake') { const s = Math.sin(beat * 6.2832) * 0.12; hands([-0.1, 1.0, 0.24 + s], [0.12, 1.06, 0.42 + s]); Object.assign(tool, { from: [-0.14, 0.96, 0.1 + s], d: unit([0.1, 0.13, 1]), len: 0.95, head: 'peel' }); p[0] = 0.14 + s * 0.6; p[4] = 0; feet([-0.15, 0, 0.16], [0.16, 0, -0.14]); }
  else if (k === 'pick') { const s = beat === undefined ? Math.sin(t * 2.4) : 0, y = 1.72 / v.look.h; hands([-0.16, y + s * 0.07, 0.42 + s * 0.05], [0.18, y - s * 0.07, 0.42 - s * 0.05]); p[0] = -0.04; p[3] = -0.3; p[4] = s * 0.1; }
  else if (k === 'weave') { const s = Math.sin(beat * 6.2832), y = 1.16 / v.look.h; hands([-0.2 + s * 0.1, y + Math.max(0, s) * 0.1, 0.4], [0.2 + s * 0.1, y + Math.max(0, -s) * 0.1, 0.4]); p[0] = 0.16; p[1] = s * 0.12; p[3] = 0.2; p[4] = -s * 0.15; }
  else if (k === 'scatter') { const u = t * 0.8 % 1, q = u < 0.5 ? ease(u * 2) : 1 - ease(u * 2 - 1); hands([-0.16, 0.98, 0.26], mix([-0.02, 0.98, 0.3], [0.5, 1.05, 0.4], q)); p[1] = 0.15 - q * 0.4; p[3] = 0.2; tool.seed = q; }
  else if (k === 'teach') { const g = Math.sin(t * 0.7 + v.seed), s = Math.sin(t * 1.9); hands([-0.17, 1.05 + s * 0.02, 0.32], mix([0.26, 1.05 + s * 0.06, 0.34], [0.4, 1.62, 0.24], smooth(0.1, 0.5, g))); p[1] = Math.sin(t * 0.5) * 0.14; p[4] = Math.sin(t * 0.8) * 0.35; tool.book = 1; }
  else if (k === 'wave') { const g = Math.sin(t * 0.9 + v.seed), up = smooth(0.35, 0.6, g), talk = Math.sin(t * 2.3); hands([-0.27 - 0.06 * talk, 1.02 + 0.05 * talk, 0.3], mix([0.27, 1.02 - 0.06 * talk, 0.3], [0.42 + Math.sin(t * 8) * 0.09, 1.78, 0.16], up)); p[1] = talk * 0.08; p[3] = Math.sin(t * 1.9) * 0.05; }
  if (v.cart && k !== 'eat') { hands([-0.27, 0.86, 0.36], [0.27, 0.86, 0.36]); p[0] = k === 'bend' ? 0.4 : 0.16; if (k === 'bend') p[2] = 0.08; p[1] *= 0.3; return p; }
  if (v.carry && k !== 'hammer') { if (v.carry.r === 'log' || v.carry.r === 'plank') { p.splice(9, 3, 0.3, 1.58, 0.16); p[5] -= 0.03; p[4] = -0.1; } else if (v.carry.r === 'water') { if (k !== 'bend') { const s = k === 'walk' ? Math.sin(v.phase) * 0.05 : 0; hands([-0.32, 0.68, 0.04 - s], [0.32, 0.68, 0.04 + s]); } } else { hands([-0.2, 1.02, 0.36], [0.2, 1.02, 0.36]); p[0] = -0.04; } }
  return p;
}
let folk, folkFar, folkTiny; const eyeAt = { x: 0, z: 0 }, eul = new T.Euler(), RIG = Array.from({ length: 13 }, () => new T.Matrix4()), vx = new T.Vector3(), vy = new T.Vector3(), vz = new T.Vector3();
function frame(m, a, b, pole, s) { // a bone from a to b that bends towards the pole; s says whether that side is the front or the back of the limb
  vy.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); vz.set(pole[0], pole[1], pole[2]); vz.addScaledVector(vy, -vz.dot(vy)).normalize().multiplyScalar(s); vx.crossVectors(vy, vz); return m.makeBasis(vx, vy, vz).setPosition(a[0], a[1], a[2]);
}
const OFF = (() => { // takes each part of the body from where it was sculpted to its own bone
  const o = [new T.Matrix4().makeTranslation(0, -0.88, 0), null, new T.Matrix4().makeTranslation(0, -1.68, -0.02)]; for (const [s, j, l] of [[-1, 3, 7], [1, 5, 10]]) {
    const back = [s * 0.707, 0, -0.707], { shoulder, elbow, wrist, hip, knee, ankle } = REST; for (const [i, a, b, p, d] of [[j, shoulder, elbow, back, -1], [j + 1, elbow, wrist, back, -1], [l, hip, knee, [0, 0, 1], 1], [l + 1, knee, ankle, [0, 0, 1], 1]]) o[i] = frame(new T.Matrix4(), a(s), b(s), p, d).invert(); o[l + 2] = new T.Matrix4().makeTranslation(...ankle(s).map(v => -v)); } return o;
})();
function person(v, dt) {
  if (v.hidden) return; v.look ??= features(v);
  { let d = v.ang - (v.wasAng ?? v.ang); d = Math.atan2(Math.sin(d), Math.cos(d)); v.wasAng = v.ang; if (dt > 0) v.turn = (v.turn || 0) + (clamp(d / dt, -4, 4) - (v.turn || 0)) * Math.min(1, dt * 7); }
  const L = v.look, t = v.t, k = v.anim, top = JOBC[v.job] || L.cloth, tool = {}; let p = pose(v, t, tool);
  const key = k + (v.carry ? v.carry.r : ''); if (v.poseKey !== key) { v.poseKey = key; v.poseFrom = v.poseNow; v.poseT = 0; } v.poseT += dt; const m = v.poseFrom ? ease(Math.min(1, v.poseT / 0.28)) : 1; if (m < 1) p = mix(v.poseFrom, p, m); v.poseNow = p; if (m < 0.8) tool.head = tool.saw = null;
  mat4(root, v.x, floorAt(v.x, v.z), v.z, 0, v.ang, 0, L.h * L.w, L.h, L.h * L.w);
  { const q = G.playerAt, dx = q ? q.x - v.x : 99, dz = q ? q.z - v.z : 99, d = Math.hypot(dx, dz); let to = 0; if (d < 4.5 && !tool.head && !v.partner && k !== 'eat') { const a = Math.atan2(dx, dz) - v.ang, w = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(w) < 1.7) { to = 1; v.heedAt = (v.heedAt || 0) + (clamp(w, -1.1, 1.1) - (v.heedAt || 0)) * Math.min(1, dt * 6); } } v.heed = (v.heed || 0) + (to - (v.heed || 0)) * Math.min(1, dt * 4); } // people look at you as you go by
  const [lean, twist, sink, nod, look, sway] = p, [pitchL, pitchR, pelvis, hipRoll, roll] = p.slice(18), cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pelvis), sp = Math.sin(pelvis), hipY = 0.88 - sink, cs = Math.cos(lean), sn = Math.sin(lean), ct = Math.cos(twist), st = Math.sin(twist), hx = sway, up = (x0, y0, z) => { const x = x0 * cr - y0 * sr, y = x0 * sr + y0 * cr, X = x * ct + z * st, Z = -x * st + z * ct; return [hx + X, hipY + y * cs - Z * sn, y * sn + Z * cs]; };
  // the skeleton, and the one skin that follows it
  RIG[0].makeRotationFromEuler(eul.set(lean * 0.3, k === 'walk' ? pelvis : twist * 0.3, hipRoll, 'XYZ')).setPosition(hx, hipY, 0).multiply(OFF[0]); RIG[1].makeRotationFromEuler(eul.set(lean, twist, roll, 'XYZ')).setPosition(hx, hipY, 0).multiply(OFF[0]);
  for (const [s, i, j] of [[-1, 12, 7], [1, 15, 10]]) {
    const hip = [hx + s * 0.095 * cp, hipY - 0.02 + s * 0.095 * hipRoll, -s * 0.095 * sp], ankle = [p[i], p[i + 1] + 0.08, p[i + 2]], pole = [s * (k === 'eat' ? 0.6 : 0.12), k === 'eat' ? 1 : 0, 1], knee = joint(hip, ankle, 0.42, 0.42, ...pole), toe = (s < 0 ? pitchL : pitchR) || clamp(p[i + 1] * 3.2, 0, 0.5);
    frame(RIG[j], hip, knee, pole, 1).multiply(OFF[j]); frame(RIG[j + 1], knee, ankle, pole, 1).multiply(OFF[j + 1]); RIG[j + 2].makeRotationX(toe).setPosition(ankle[0], ankle[1], ankle[2]).multiply(OFF[j + 2]);
  }
  for (const [s, i, j] of [[-1, 6, 3], [1, 9, 5]]) {
    const sh = up(s * 0.205, 0.495, 0), grip = [p[i], p[i + 1], p[i + 2]], pole = k === 'walk' && !v.carry ? [s * 0.3, -0.25, -1] : [s * 0.55, -0.8, -0.55], el = joint(sh, grip, 0.27, 0.325, ...pole); frame(RIG[j], sh, el, pole, -1).multiply(OFF[j]); frame(RIG[j + 1], el, grip, pole, -1).multiply(OFF[j + 1]);
  }
  // neck and head
  const hd = up(0, 0.8, 0.02), a = lean * 0.45 + nod, hy = look * (1 - (v.heed || 0)) + (v.heedAt || 0) * (v.heed || 0) + twist * 0.3, cy = Math.cos(hy), sy = Math.sin(hy), ca = Math.cos(a), sa = Math.sin(a), on = (x, y, z) => { const Y = y * ca - z * sa, Z = y * sa + z * ca; return [hd[0] + x * cy + Z * sy, hd[1] + Y, hd[2] - x * sy + Z * cy]; }; const mood = clamp((v.mood - 45) / 45, -1, 1), beat = t + v.seed % 97, b = beat * 0.29 % 1, blink = Math.max(b < 0.045 ? Math.sin(b / 0.045 * Math.PI) : 0, v.hungry ? 0.25 : 0), glance = Math.floor(beat * 0.7), rnd = q => Math.abs(Math.sin(glance * 12.99 + q) * 43758.5) % 1 - 0.5, talk = v.speak > performance.now() ? Math.max(0.12, 0.5 + 0.5 * Math.sin(performance.now() * 0.017) * Math.sin(performance.now() * 0.0071 + 1)) : k === 'teach' || k === 'wave' && !v.partner ? Math.max(0, Math.sin(t * 9) * Math.sin(t * 3.7 + 1)) : k === 'eat' ? 0.35 + 0.35 * Math.sin(t * 8) : 0;
  RIG[2].makeRotationFromEuler(eul.set(a, hy, 0, 'YXZ')).setPosition(...hd).multiply(OFF[2]); const pal = v.pal?.top === top ? v.pal : v.pal = Object.assign([L.skin, top, L.legs, 0x33251b, L.hair, 0xf2ede4, L.iris, 0x3a2a1c, 0xc8a040].map(c => new T.Color(c)), { top });
  { const far = Math.hypot(v.x - eyeAt.x, v.z - eyeAt.z); (far < 6 ? folk : far < 16 ? folkFar : folkTiny).push(root, RIG, pal, [L.skirt ? 1 : 0, L.crown, L.back, L.beard, blink, mood * 0.9 + (k === 'wave' ? 0.3 : 0), talk, HATS[v.job] ? 1 : 0, rnd(1) * 0.35, rnd(5) * 0.16 - 0.03, mood * 0.3, mood < 0 ? mood : 0, ...L.face]); }
  if (HATS[v.job]) P('on' + v.job, ...on(0, 0.004, -0.018), a, hy, 0, 1 + L.face[0] * 0.05, 1, 1, L.own);
  // what is in the hands
  if (tool.head) {
    const { from: f, d, len } = tool, e = f.map((q, i) => q + d[i] * len); bone('plank', f, e, 0.042, 0.042); dirV.set(...d); quat.setFromUnitVectors(UP, dirV); const put = (kind, y, x, q, w, h, dd, c) => { loc.compose(midV.set(f[0] + d[0] * y, f[1] + d[1] * y, f[2] + d[2] * y), quat, sizeV.set(1, 1, 1)); at2.multiplyMatrices(root, loc); mat4(loc, 0, 0, x, 0, q, 0, w, h, dd); im[kind].push(out.multiplyMatrices(at2, loc), c === undefined ? white : col.setHex(c)); };
    if (tool.head === 'axe') put('axehead', len - 0.06, -0.06, -Q, 0.26, 0.24, 0.06); else if (tool.head === 'pick') put('pickhead', len - 0.03, 0, Q, 0.62, 0.16, 0.05); else if (tool.head === 'hammer') put('metal', len - 0.02, 0, 0, 0.07, 0.08, 0.2); else if (tool.head === 'peel') { put('plank', len + 0.12, 0, 0, 0.3, 0.34, 0.03, 0xd0a068); put('ball', len + 0.12, 0, 0, 0.24, 0.28, 0.16, 0xd9a050); } else if (tool.head === 'shovel') put('metal', len + 0.1, 0, 0, 0.24, 0.3, 0.03); else put('metal', len - 0.02, 0.07, 0, 0.24, 0.03, 0.18);
    if (tool.nail) P('metal', -0.04, p[7] + 0.02, p[8] + 0.05, Q, 0, 0, 0.018, 0.12, 0.018);
  }
  if (tool.saw) { const [x, y, z] = tool.saw; P('plank', x, y + 0.03, z + 0.03, 0.15, 0, 0, 0.035, 0.17, 0.12, 0xb07040); P('metal', x, y + 0.01, z + 0.42, 0.02, 0, 0, 0.012, 0.11, 0.72); for (let i = 0; i < 9; i++) P('metal', x, y - 0.05, z + 0.11 + i * 0.077, 0.785, 0, 0, 0.01, 0.035, 0.035, 0xdfe6ea); }
  if (v.log && k === 'saw') { // the log, with the cut going down through it
    const g = v.log, u = 0.09 * L.h; at(g.x, g.y, g.z, v.ang); P('bark', u - 0.34, 0, 0, 0, 0, 0, 0.66, 0.26, 0.26); P('bark', u + 0.3, v.work > 0.93 ? -0.03 : 0, 0, 0, 0, v.work > 0.93 ? -0.06 : 0, 0.58, 0.26, 0.26); const left = 1 - (v.work || 0); if (left > 0.05) P('bark', u, -0.13 + 0.13 * left, 0, 0, 0, 0, 0.05, 0.26 * left, 0.2);
    P('chip', u, -0.125, 0.1, 0, 0, 0, 0.3 * (v.work || 0) + 0.05, 0.02, 0.26 * (v.work || 0) + 0.05, 0xe8c890); if (g.horse) for (const e of [-0.42, 0.42]) { for (const r of [-0.6, 0.6]) P('plank', u + e, -0.33, 0, r, 0, 0, 0.07, 0.98, 0.07); P('plank', u + e, -0.42, 0, 0, 0, 0, 0.05, 0.06, 0.42); } if (g.horse) P('plank', u, -0.42, 0, 0, 0, 0, 0.9, 0.05, 0.05);
    mat4(root, v.x, floorAt(v.x, v.z), v.z, 0, v.ang, 0, L.h * L.w, L.h, L.h * L.w);
  }
  if (tool.food !== undefined && v.meal && v.eating) { const x = p[9], y = p[10] + 0.06, z = p[11] + 0.05; if (v.meal === 'fish') P('fish', x, y, z, 0, 1.2, 0, 0.26, 0.13, 0.08, 0xc89060); else if (v.meal === 'egg') P('ball', x, y, z, 0, 0, 0, 0.09, 0.12, 0.09, 0xf4e8d4); else if (v.meal === 'grain' || v.meal === 'bread') P('ball', x, y, z, 0, 0.6, 0, 0.17, 0.1, 0.11, 0xc88a48); else if (v.meal === 'veg') P('hat', x, y, z, 2.2, 0, 0, 0.07, 0.22, 0.07, 0xe07a28); else P('ball', x, y, z, 0, 0, 0, 0.1, 0.1, 0.1, 0xc8402c); P('hat', -0.16, 0.6, 0.42, Math.PI, 0, 0, 0.3, 0.1, 0.3, 0xb98650); for (let i = 0; i < 3; i++) morsel(v.meal, i, -0.22 + i * 0.06, 0.64, 0.4 + (i % 2) * 0.05); }
  if (tool.book) { P('cloth', p[6] + 0.02, p[7] + 0.09, p[8] + 0.06, -0.9, 0, 0, 0.3, 0.2, 0.05, 0x8c2f2a); P('cloth', p[6] + 0.02, p[7] + 0.1, p[8] + 0.04, -0.9, 0, 0, 0.27, 0.18, 0.05, 0xf4f0e4); }
  if (tool.seed !== undefined) { P('basket', -0.16, 0.98, 0.3, 0, 0, 0, 0.3, 0.16, 0.24, 0xc8a064); if (tool.seed > 0.4) for (let i = 0; i < 6; i++) P('chip', 0.3 + (i % 3) * 0.12, 1.0 - tool.seed * 0.4 - i * 0.05, 0.5 + (i % 2) * 0.14, i, i, 0, 0.025, 0.025, 0.025, 0xe0bc58); }
  if (tool.rod) { bone('plank', [0.02, 0.98, 0.26], [0.16, 2.0, 1.9], 0.03, 0.03); P('cloth', 0.16, 1.0, 1.9, 0, 0, 0, 0.01, 2, 0.01); }
  if (v.done || v.offer) { const b = 2.2 + Math.sin(t * 2.2) * 0.05, c = v.done ? 0x59c25a : 0x4fb4ff; for (let i = 0; i < 3; i++) P('chip', Math.cos(t * 1.4 + i * 2.1) * 0.05, b + 0.08, Math.sin(t * 1.4 + i * 2.1) * 0.05, 0.6, t * 1.4 + i, 0.785, 0.15, 0.15, 0.05, c); } // something to ask you, or something to thank you for
  else if (v.wish) { const b = 2.15 + Math.sin(t * 2.5) * 0.05; P('chip', 0, b + 0.2, 0, 0, t, 0, 0.09, 0.26, 0.09, 0xffc21a); P('chip', 0, b - 0.04, 0, 0, t, 0, 0.09, 0.09, 0.09, 0xffc21a); }
  if (v.cart) { // a two-wheeled handcart, pushed by its shafts
    for (const e of [-1, 1]) { P('plank', e * 0.27, 0.8, 0.72, 0.16, Q, 0, 0.05, 0.05, 1.0, 0x9a6a40); P('plank', e * 0.27, 0.8, 0.72, 0, 0, 0, 0.055, 0.055, 0.9, 0x9a6a40); P('ring', e * 0.56, 0.36, 1.5, 0, 0, Q, 0.76, 0.9, 0.76, 0x6a4a30); P('cyl', e * 0.56, 0.36, 1.5, 0, 0, Q, 0.14, 0.12, 0.14, 0x4a3422); for (let i = 0; i < 4; i++) P('plank', e * 0.56, 0.36, 1.5, v.phase * 0.7 + i * 0.785, 0, 0, 0.035, 0.68, 0.045, 0x8a5e38); P('plank', e * 0.44, 0.88, 1.5, 0, 0, 0, 0.04, 0.2, 1.3, 0xb88a58); }
    for (let i = 0; i < 4; i++) P('plank', -0.33 + i * 0.22, 0.74, 1.5, 0, 0, 0, 0.21, 0.05, 1.3, 0xc89a64); P('plank', 0, 0.88, 2.13, 0, 0, 0, 0.88, 0.2, 0.04, 0xb88a58); P('plank', 0, 0.36, 1.5, 0, 0, 0, 1.12, 0.06, 0.06, 0x6a4a30); P('plank', 0, 0.55, 1.5, 0, 0, 0, 0.7, 0.34, 0.08, 0x8a5e38);
    if (v.carry) { const { r, n, kind } = v.carry; if (r === 'food') for (const w of [1.2, 1.75]) goods(r, n, 0, 0.78, w, kind); else if (r === 'log' || r === 'plank') goods(r, Math.min(n, 18), r === 'log' ? -0.26 : -0.12, r === 'log' ? 0.92 : 0.8, 1.5); else for (const w of [1.05, 1.45, 1.8]) for (const e of r === 'brick' ? [-0.34, 0.12] : [-0.16]) goods(r, Math.min(n, 8), e, r === 'brick' ? 0.82 : 0.9, w); }
  }
  else if (v.carry && k === 'hammer') { mat4(root, v.x, floorAt(v.x, v.z), v.z, 0, v.ang, 0); goods(v.carry.r, Math.min(v.carry.n, 16), -0.62, 0.08, -0.1, v.carry.kind); } // set down while they work
  else if (v.carry) { if (v.carry.r === 'log' || v.carry.r === 'plank') goods(v.carry.r, Math.min(v.carry.n, 16), 0.2, 1.56 - sink, 0); else if (v.carry.r === 'water') { const u = k === 'bend' ? 0.3 : 0.38; goods('water', 1, 0, u, k === 'bend' ? 0.5 : 0.04); if (k !== 'bend') for (const s of [-1, 1]) P('cloth', s * 0.32, 0.6, 0.04, 0, 0, 0, 0.015, 0.2, 0.015, 0xb09a70); } else goods(v.carry.r, Math.min(v.carry.n, 16), -0.12, 1.02 - sink, 0.42, v.carry.kind); }
}
const at2 = new T.Matrix4();
export function burst(x, y, z, n, c, sp = 2.4, size = 0.07) { for (let i = 0; i < n && chips.length < 250; i++) chips.push({ x, y, z, vx: (Math.random() - 0.5) * sp, vy: Math.random() * sp + 0.6, vz: (Math.random() - 0.5) * sp, t: 0.7 + Math.random() * 0.6, c: Array.isArray(c) ? c[i % c.length] : c, s: size * (0.5 + Math.random()), a: Math.random() * 6 }); }
const ghostOf = (g, k) => im[g + k] || im[g];
export function ghostSite(b, target) { // the pieces still to come in this stage
  const local = new T.Matrix4(); for (const p of openParts(b)) for (let i = b.n[p.i]; i < p.pieces.length; i++) { const next = i === b.n[p.i] && target === p && !b.loose; for (const q of p.pieces[i].b) ghostOf(next ? 'next' : 'ghost', q[0]).push(boxMatrix(b, q, false, local), col.setHex(next ? 0xffd54a : 0xfff6dc)); }
}
export function ghostBuilding(b, ok) { if (b.type === 'pump' && ok) pipe(b, 0x9fe8ff); const local = new T.Matrix4(); for (const s of stagesOf(b.type).slice(0, stagesOf(b.type).base)) for (const p of s.parts) for (const pc of p.pieces) for (const q of pc.b) ghostOf('ghost', q[0]).push(boxMatrix(b, q, false, local), col.setHex(ok ? 0x9fe8ff : 0xff5a3c)); }
export const ghostMarked = l => { for (const b of l) { const bp = BP[b.type], h = bp.flat ? 0.1 : 0.9; mat4(out, b.x, b.y + h / 2, b.z, 0, b.r * Q, 0, bp.w - 0.1, h, Math.max(0.1, bp.d - 0.1)); im.ghost.push(out, col.setHex(0xfff6dc)); } }; // a long strip still to do, shown simply
export function ghostStrip(type, tiles) { const bp = BP[type], h = bp.flat ? 0.12 : 1; for (const t of tiles) { mat4(out, t.x, heightAt(t.x, t.z) + h / 2, t.z, 0, t.r * Q, 0, bp.w - 0.08, h, Math.max(0.12, bp.d - 0.08)); im[bp.flat ? 'next' : 'ghost'].push(out, col.setHex(t.bad ? 0xff5a3c : 0x9fe8ff)); } }
// The moving parts of workplaces: pump handles, running water, windmill sails, and hens.
function pipe(b, ghost) { // from the pump, along the ground and down into the lake
  if (!b.pipe || b.pipeT !== `${b.x},${b.z}` || G.time > b.pipeAt + 10) { b.pipeT = `${b.x},${b.z}`; b.pipeAt = G.time; const [x, z] = toWorld(b, 0, -0.4), w = waterNear(b.x, b.z, BP.pump.shore + 3); b.pipe = []; if (w) { const n = Math.ceil(Math.hypot(w.x - x, w.z - z) / 0.7); for (let i = 0; i <= n; i++) { const px = lerp(x, w.x, i / n), pz = lerp(z, w.z, i / n); b.pipe.push([px, Math.max(heightAt(px, pz) + (i ? 0.13 : 0.3), WATER - 0.22), pz]); } } }
  const l = b.pipe, k = ghost ? 'ghost' : 'cyl', c = ghost || 0x4a6a5c; if (l.length < 2) return; at(0, 0, 0, 0); for (let i = 1; i < l.length; i++) bone(k, l[i - 1], l[i], 0.15, 0.15, c, 0.04); if (ghost) return;
  for (let i = 1; i < l.length; i += 3) bone('cyl', l[i], l[i].map((q, j) => q + (l[i - 1][j] - q) * 0.12), 0.23, 0.23, 0x33483f); const e = l[l.length - 1]; bone('cyl', [e[0], e[1] + 0.1, e[2]], [e[0], e[1] - 0.45, e[2]], 0.3, 0.3, 0x33483f); at(e[0], e[1] + 0.3, e[2], 0); P('barrel', 0.3, -0.12, 0, 0, 0, 0, 0.3, 0.34, 0.3, 0xc8502c);
}
const pumpAng = k => -0.12 + 0.42 * Math.cos(k * 6.2832);
function sails(b, time) { // four lattice sails, turning on the front of the cap
  const [x, z] = toWorld(b, 0, 2.62), r = time * 0.55 + b.id; mat4(root, x, b.y + 6.85, z, 0, b.r * Q, 0, 1, 1, 1); for (let i = 0; i < 4; i++) { const a = r + i * Q, s = Math.sin(a), c = Math.cos(a), put = (k, u, v, w, w1, h, c1) => P(k, -s * v + c * u, c * v + s * u, w, 0, 0, a, w1, h, 0.05, c1); put('plank', 0, 2.1, 0, 0.13, 4.3, 0x7a5030); put('cloth', 0.42, 2.5, -0.02, 0.76, 3.1, 0xf2ead6); for (let j = 0; j < 5; j++) put('plank', 0.42, 1 + j * 0.75, 0.02, 0.84, 0.05, 0x8a5a38); put('plank', 0.82, 2.5, 0.02, 0.05, 3.1, 0x8a5a38); }
}
function jets(b, time) { at(b.x, b.y, b.z, 0); for (let i = 0; i < 24; i++) { const a = i % 8 * Math.PI / 4, f = (time * 0.9 + i * 0.381) % 1, r = 0.12 + f * 0.95, y = 2.65 + f * 0.9 - f * f * 2.9; P('ball', Math.cos(a) * r, y, Math.sin(a) * r, 0, 0, 0, 0.07, 0.11, 0.07, 0xd4eef4); } }
function works(time, eye) {
  for (const b of G.buildings) {
    if (b.type === 'windmill' && b.done && Math.hypot(b.x - eye.x, b.z - eye.z) < 260) { sails(b, time); continue; } if (b.type === 'fountain' && b.done && Math.hypot(b.x - eye.x, b.z - eye.z) < 50) { jets(b, time); continue; }
    if (!b.done && b.type !== 'pump' || b.type !== 'pump' && b.type !== 'coop' || Math.hypot(b.x - eye.x, b.z - eye.z) > 90) continue; const a = b.r * Math.PI / 2, here = (u, w, y, ang = 0) => { const [x, z] = toWorld(b, u, w); at(x, b.y + y, z, a + ang); };
    if (b.type === 'pump') { if (!b.done) continue; pipe(b); let busy = G.hand?.b === b, r = busy ? pumpAng(G.hand.k / 2) : 0.28; const [hx, hz] = toWorld(b, 1.32, -0.4); for (const v of G.people) if (v.anim === 'pump' && Math.hypot(v.x - hx, v.z - hz) < 1) { busy = true; r = pumpAng(v.beat ?? 0); }
      here(0, -0.4, 1.5); P('metal', 0.45 * Math.cos(r), 0.45 * Math.sin(r), 0, 0, 0, r, 1, 0.05, 0.06, 0x3a4448); P('ball', 0.93 * Math.cos(r), 0.93 * Math.sin(r), 0, 0, 0, 0, 0.1, 0.1, 0.24, 0xb07040); if (busy) { P('cloth', 0, -0.8, 0.6, 0, 0, 0, 0.07, 0.42, 0.07, 0x7cc4dc); for (let i = 0; i < 3; i++) P('ball', Math.sin(time * 9 + i * 2) * 0.1, -0.97, 0.6 + Math.cos(time * 8 + i * 2) * 0.1, 0, 0, 0, 0.09, 0.04, 0.09, 0xd4eef4); } }
    else for (let i = 0, n = 5 + (grade(b) >> 1); i < n; i++) { // each hen walks from one spot to the next, then stops to peck
      const T = 3.4 + (i * 7 % 5) * 0.5, q = time / T + i * 0.37 + b.id, s = Math.floor(q), f = q - s, spot = k => { const h = Math.abs(Math.sin(k * 12.9898 + i * 78.233 + b.id) * 43758.5453) % 1, g = Math.abs(Math.sin(k * 39.346 + i * 11.135) * 24634.6345) % 1; return [-2.9 + h * 5.6, 0.15 + g * 2.4]; }, [x0, z0] = spot(s), [x1, z1] = spot(s + 1), k = smooth(0.35, 1, f), go = f > 0.37 && f < 0.98, ang = Math.atan2(x1 - x0, z1 - z0), peck = go ? 0 : Math.max(0, Math.sin(time * 5 + i * 2)), c = [0xf4efe2, 0xb8703c, 0x5a4438, 0xe0c090][(i + b.id) % 4], bob = go ? Math.sin(time * 14 + i) * 0.015 : 0;
      here(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, 0.05 + bob, ang); P('hen', 0, 0, 0, 0, 0, go ? Math.sin(time * 14 + i) * 0.05 : 0, 1.15, 1.15, 1.15, c); P('henlegs', 0, 0, 0, 0, 0, 0, 1.15, 1.15, 1.15, 0xe0a040); const hy = 0.47 - peck * 0.32, hz = 0.16 + peck * 0.13 + (go ? Math.sin(time * 14 + i) * 0.03 : 0), tip = peck * 1.25;
      P('henhead', 0, hy, hz, tip, 0, 0, 1.15, 1.15, 1.15, c); P('hencomb', 0, hy, hz, tip, 0, 0, 1.15, 1.15, 1.15, 0xc8302c); const on = (y, z) => [hy + y * Math.cos(tip) - z * Math.sin(tip), hz + y * Math.sin(tip) + z * Math.cos(tip)], [by, bz] = on(0.008, 0.075), [ey, ez] = on(0.026, 0.042); P('hat', 0, by, bz, Q + tip, 0, 0, 0.03, 0.045, 0.026, 0xe8a030); for (const s of [-1, 1]) P('ball', s * 0.036, ey, ez, 0, 0, 0, 0.013, 0.014, 0.014, 0x1a120c); }
  }
}
const JOBS_IN = ['bakery', 'loom', 'school', 'pottery', 'apothecary', 'library', 'chapel', 'bathhouse']; // people work in here all day, so there is always a light on
export function drawScene(dt, time, eye) {
  for (const l of lights) l.color.setHex(0xffa64d); if (tentUp === !!manor()) pitchTent(!tentUp);
  eyeAt.x = eye.x; eyeAt.z = eye.z; piles(); for (const v of G.people) person(v, dt); folk.end(); folkFar.end(); folkTiny.end(); works(time, eye);
  for (const c of chips) { c.t -= dt; c.vy -= 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += dt * 8; const g = heightAt(c.x, c.z) + 0.03; if (c.y < g) { c.y = g; c.vx = c.vz = c.vy = 0; } im.chip.push(mat4(out, c.x, c.y, c.z, c.a, c.a, 0, c.s, c.s * 0.4, c.s * 1.6), col.setHex(c.c)); } chips = chips.filter(c => c.t > 0);
  const fy = heightAt(FIRE.x, FIRE.z); for (let i = 0; i < 5; i++) { const f = 0.75 + Math.sin(time * (7 + i * 1.7) + i) * 0.25; im.flame.push(mat4(out, FIRE.x + Math.sin(i * 2.4) * 0.14, fy + 0.2 + f * 0.3, FIRE.z + Math.cos(i * 2.4) * 0.14, 0, i, Math.sin(time * 3 + i) * 0.1, 0.34, f * 0.75, 0.34), col.setHex([0xff7a1a, 0xffb52e, 0xff5a10][i % 3])); }
  fire.position.set(FIRE.x, fy + 0.9, FIRE.z); fire.intensity = (3 + night.value * 22) * (0.9 + Math.sin(time * 11) * 0.06 + Math.sin(time * 17) * 0.05);
  const L = night.value > 0.05 ? G.buildings.filter(b => b.done && (BP[b.type].light || BP[b.type].cap || BP[b.type].own)).map(b => ({ b, d: Math.hypot(b.x - eye.x, b.z - eye.z) - (BP[b.type].light ? 4 : 0) })).sort((a, b) => a.d - b.d) : [];
  for (let i = 1; i < lights.length; i++) { const e = L[i - 1]; lights[i].intensity = e ? night.value * 16 : 0; if (e) lights[i].position.set(e.b.x, e.b.y + (BP[e.b.type].light || 1.9), e.b.z); }
  // indoors, the better the building the brighter the room, by day as well
  const room = G.buildings.find(b => { if (!b.done || b.lv < 2 && !JOBS_IN.includes(b.type) && !BP[b.type].as || !(BP[b.type].cap || BP[b.type].own || indoor(b.type))) return false; const [w, d] = dims(b.type, b.r); return Math.abs(b.x - eye.x) < w && Math.abs(b.z - eye.z) < d; });
  if (room) { if (BP[room.type].own || room.type === 'townhouse' || room.type === 'hall' || BP[room.type].w > 11) lights[1].position.set(eye.x, eye.y + 0.7, eye.z); else lights[1].position.set(room.x, room.y + 2.2, room.z); lights[1].intensity = Math.max(lights[1].intensity, 3 + Math.min(10, grade(room)) * 1.5); }
  for (const f of drawers) f(dt, time, eye, room);
  for (const k in im) im[k].end();
}
