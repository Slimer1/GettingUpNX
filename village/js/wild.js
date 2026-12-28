// Creatures that are simply there: flocks, ducks, deer, rabbits, foxes, squirrels, the village dog and cat, bats, butterflies and fireflies.
import { T, merge, quality, night } from './gfx.js';
import { sculpt, orb, rod, blend, push, lumps } from './sculpt.js';
import { heightAt, WATER, W, roadZ } from './world.js';
import { G, dims, floorAt, isNight, FIRE as fire0 } from './sim.js';
import { valueAt } from './nav.js';
import { P, at, kind, drawers, burst } from './scene.js';
import { play } from './audio.js';
import { inCave } from './places.js';
import { clamp, lerp, smooth, noise } from './util.js';

const R = Math.random, TAU = Math.PI * 2, S = [-1, 1];
// ---------- shapes ----------
// Each beast is a body and a head that can dip. `leg` is one leg, used by all of them. +z is forward.
const BEASTS = {
  deer: { hip: 0.74, legs: [0.1, 0.3, -0.33], thick: 1, neck: [0, 0.9, 0.36], graze: 1.75, c: 0xffffff, legc: 0xa87a4a, speed: 7.4, walk: 0.9, fear: 15, stride: 1.5,
    body: [blend(0.12, orb(0, 0.86, 0, 0.165, 0.185, 0.42), orb(0, 0.86, 0.26, 0.15, 0.2, 0.2), orb(0, 0.88, -0.3, 0.165, 0.18, 0.18), orb(0, 0.98, -0.5, 0.035, 0.07, 0.05), ...S.flatMap(s => [rod([s * 0.09, 0.82, 0.3], [s * 0.1, 0.68, 0.31], 0.07, 0.04), rod([s * 0.09, 0.84, -0.3], [s * 0.1, 0.68, -0.33], 0.09, 0.045)])), [-0.28, 0.6, -0.62], [0.28, 1.12, 0.52], 0.042],
    head: [blend(0.045, rod([0, -0.03, -0.04], [0, 0.36, 0.2], 0.105, 0.066), orb(0, 0.41, 0.25, 0.066, 0.075, 0.1), rod([0, 0.39, 0.3], [0, 0.345, 0.45], 0.05, 0.033), ...S.map(s => orb(s * 0.12, 0.49, 0.19, 0.055, 0.026, 0.03))), [-0.22, -0.16, -0.2], [0.22, 0.58, 0.52], 0.03],
    tint: (x, y, z) => z < -0.46 || y < 0.72 && Math.abs(x) < 0.1 ? [0.9, 0.84, 0.74] : [0.6 + noise(x * 9, z * 9) * 0.1, 0.41, 0.24], htint: (x, y, z) => z > 0.42 ? [0.16, 0.12, 0.1] : y < 0.32 && z > 0.12 ? [0.82, 0.74, 0.62] : [0.6, 0.42, 0.25], eye: [0.058, 0.43, 0.29, 0.018] },
  fox: { hip: 0.27, legs: [0.055, 0.17, -0.17], thick: 0.55, neck: [0, 0.36, 0.2], graze: 0.9, c: 0xffffff, legc: 0x33241c, speed: 6.4, walk: 1.2, fear: 12, stride: 0.8,
    body: [blend(0.05, orb(0, 0.34, 0, 0.08, 0.09, 0.24), orb(0, 0.34, 0.14, 0.08, 0.1, 0.1), orb(0, 0.34, -0.16, 0.08, 0.09, 0.1), rod([0, 0.36, -0.24], [0, 0.27, -0.44], 0.035, 0.075), rod([0, 0.27, -0.44], [0, 0.25, -0.62], 0.075, 0.025)), [-0.15, 0.14, -0.7], [0.15, 0.5, 0.28], 0.026],
    head: [blend(0.02, rod([0, -0.02, -0.03], [0, 0.07, 0.08], 0.07, 0.06), orb(0, 0.1, 0.12, 0.068, 0.058, 0.07), rod([0, 0.085, 0.17], [0, 0.07, 0.27], 0.036, 0.014), ...S.map(s => rod([s * 0.042, 0.14, 0.09], [s * 0.055, 0.21, 0.08], 0.026, 0.006))), [-0.12, -0.12, -0.14], [0.12, 0.24, 0.31], 0.016],
    tint: (x, y, z) => z < -0.55 || y < 0.28 && z > -0.1 ? [0.95, 0.9, 0.84] : [0.82, 0.37, 0.12], htint: (x, y, z) => z > 0.26 || y > 0.185 ? [0.12, 0.09, 0.08] : y < 0.075 ? [0.95, 0.9, 0.84] : [0.82, 0.38, 0.13], eye: [0.04, 0.115, 0.17, 0.011] },
  dog: { hip: 0.36, legs: [0.075, 0.2, -0.22], thick: 0.7, neck: [0, 0.5, 0.24], graze: 0.8, c: 0xffffff, legc: 0xe8dcc4, speed: 5.6, walk: 1.5, fear: 0, stride: 0.95,
    body: [blend(0.06, orb(0, 0.45, 0, 0.1, 0.11, 0.29), orb(0, 0.45, 0.17, 0.105, 0.125, 0.12), orb(0, 0.46, -0.2, 0.1, 0.11, 0.11)), [-0.2, 0.26, -0.4], [0.2, 0.64, 0.36], 0.03],
    head: [blend(0.025, rod([0, -0.03, -0.03], [0, 0.1, 0.09], 0.085, 0.07), orb(0, 0.15, 0.12, 0.08, 0.075, 0.085), rod([0, 0.12, 0.18], [0, 0.105, 0.29], 0.046, 0.034), ...S.map(s => orb(s * 0.09, 0.14, 0.09, 0.02, 0.07, 0.04))), [-0.15, -0.14, -0.15], [0.15, 0.27, 0.36], 0.018],
    tint: (x, y, z) => z > 0.16 || y < 0.37 ? [0.9, 0.85, 0.75] : [0.36, 0.23, 0.14], htint: (x, y, z) => z > 0.3 ? [0.1, 0.08, 0.08] : Math.abs(x) < 0.028 || z > 0.2 ? [0.92, 0.87, 0.78] : [0.36, 0.23, 0.14], eye: [0.043, 0.165, 0.185, 0.013] },
  cat: { hip: 0.18, legs: [0.045, 0.11, -0.12], thick: 0.42, neck: [0, 0.27, 0.13], graze: 0.7, c: 0xffffff, legc: 0xd88a3a, speed: 5, walk: 0.9, fear: 0, stride: 0.55,
    body: [blend(0.035, orb(0, 0.24, 0, 0.06, 0.068, 0.17), orb(0, 0.24, 0.09, 0.058, 0.07, 0.07), orb(0, 0.24, -0.1, 0.064, 0.07, 0.07)), [-0.11, 0.13, -0.24], [0.11, 0.35, 0.22], 0.02],
    head: [blend(0.014, rod([0, -0.02, -0.02], [0, 0.05, 0.05], 0.048, 0.045), orb(0, 0.08, 0.075, 0.06, 0.052, 0.054), orb(0, 0.062, 0.125, 0.026, 0.02, 0.02), ...S.map(s => rod([s * 0.036, 0.115, 0.07], [s * 0.043, 0.155, 0.068], 0.018, 0.005))), [-0.09, -0.09, -0.09], [0.09, 0.18, 0.17], 0.0125],
    tint: (x, y, z) => y < 0.2 ? [0.95, 0.9, 0.82] : Math.sin(z * 75) > 0.45 ? [0.62, 0.33, 0.12] : [0.86, 0.54, 0.24], htint: (x, y, z) => z > 0.115 ? [0.96, 0.92, 0.86] : Math.sin(x * 130) > 0.6 && y > 0.09 ? [0.62, 0.33, 0.12] : [0.86, 0.54, 0.24], eye: [0.027, 0.088, 0.121, 0.0095] },
  rabbit: { hip: 0, hop: 1, neck: [0, 0.15, 0.08], graze: 0.8, c: 0xffffff, speed: 6, walk: 1.2, fear: 9, stride: 0.6,
    body: [blend(0.03, orb(0, 0.12, -0.03, 0.075, 0.09, 0.11), orb(0, 0.12, 0.06, 0.055, 0.07, 0.07), orb(0, 0.14, -0.145, 0.03, 0.03, 0.026), ...S.flatMap(s => [orb(s * 0.055, 0.07, -0.05, 0.03, 0.05, 0.06), rod([s * 0.05, 0.02, -0.08], [s * 0.05, 0.018, 0.02], 0.02, 0.017), rod([s * 0.03, 0.08, 0.09], [s * 0.032, 0.015, 0.11], 0.02, 0.014)])), [-0.12, -0.01, -0.2], [0.12, 0.23, 0.15], 0.0175],
    head: [blend(0.012, orb(0, 0.05, 0.045, 0.043, 0.045, 0.058), ...S.map(s => rod([s * 0.02, 0.085, 0.02], [s * 0.032, 0.205, -0.025], 0.015, 0.011))), [-0.07, -0.02, -0.06], [0.07, 0.24, 0.12], 0.0125],
    tint: (x, y, z) => z < -0.14 ? [1, 0.98, 0.94] : [0.56, 0.45, 0.33], htint: (x, y) => y > 0.12 && Math.abs(x) < 0.03 ? [0.8, 0.6, 0.52] : [0.58, 0.47, 0.35], eye: [0.036, 0.062, 0.065, 0.0095] },
  squirrel: { hip: 0, hop: 1, neck: [0, 0.11, 0.05], graze: 0.6, c: 0xffffff, speed: 5.6, walk: 1.6, fear: 7, stride: 0.5,
    body: [blend(0.02, orb(0, 0.085, 0, 0.04, 0.055, 0.07), rod([0, 0.06, -0.07], [0, 0.15, -0.13], 0.02, 0.042), rod([0, 0.15, -0.13], [0, 0.24, -0.1], 0.042, 0.03), rod([0, 0.24, -0.1], [0, 0.25, -0.15], 0.03, 0.012), ...S.flatMap(s => [orb(s * 0.035, 0.045, -0.02, 0.018, 0.03, 0.036), rod([s * 0.022, 0.05, 0.05], [s * 0.024, 0.01, 0.06], 0.012, 0.009)])), [-0.08, -0.01, -0.2], [0.08, 0.3, 0.1], 0.0135],
    head: [blend(0.008, orb(0, 0.035, 0.03, 0.03, 0.029, 0.038), rod([0, 0.03, 0.055], [0, 0.026, 0.074], 0.014, 0.008), ...S.map(s => rod([s * 0.018, 0.058, 0.02], [s * 0.022, 0.085, 0.015], 0.008, 0.003))), [-0.045, -0.01, -0.03], [0.045, 0.1, 0.09], 0.0085],
    tint: (x, y, z) => y < 0.05 && z > 0 ? [0.95, 0.9, 0.82] : [0.66, 0.3, 0.13], htint: (x, y) => y < 0.022 ? [0.95, 0.9, 0.82] : [0.66, 0.31, 0.14], eye: [0.023, 0.043, 0.05, 0.007] },
  lamb: { hip: 0.26, legs: [0.075, 0.13, -0.14], thick: 0.62, neck: [0, 0.42, 0.17], graze: 1.1, c: 0xffffff, legc: 0x3a322c, speed: 4.4, walk: 1, fear: 0, stride: 0.75,
    body: [push(blend(0.06, orb(0, 0.38, 0, 0.14, 0.14, 0.22), orb(0, 0.4, 0.1, 0.12, 0.13, 0.12), orb(0, 0.42, -0.2, 0.04, 0.05, 0.05)), lumps(16, 0.055)), [-0.22, 0.18, -0.32], [0.22, 0.6, 0.3], 0.028],
    head: [blend(0.02, rod([0, -0.04, -0.02], [0, 0.06, 0.07], 0.07, 0.055), orb(0, 0.09, 0.11, 0.055, 0.058, 0.075), orb(0, 0.14, 0.06, 0.055, 0.04, 0.05), ...S.map(s => orb(s * 0.085, 0.1, 0.07, 0.04, 0.016, 0.022))), [-0.14, -0.12, -0.12], [0.14, 0.2, 0.21], 0.018],
    tint: () => [0.95, 0.92, 0.84], htint: (x, y, z) => y > 0.135 && z < 0.12 || z < 0.03 ? [0.95, 0.92, 0.84] : [0.25, 0.21, 0.19], eye: [0.046, 0.105, 0.15, 0.011] },
};
const both = f => (x, y, z) => { const c = f(x, y, z), k = 0.9 + noise(x * 40 + 9, z * 40 + y * 30) * 0.2; return c.map(q => q * k); };
function shapes(scene) {
  const f = quality.fine ? 1 : 1.5, mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), add = (k, g, tint, n) => kind(scene, k, merge([[g, both(tint)]]), mat, n);
  for (const [k, b] of Object.entries(BEASTS)) { add('b' + k, sculpt(b.body[0], b.body[1], b.body[2], b.body[3] * f), b.tint, 14); add('h' + k, sculpt(b.head[0], b.head[1], b.head[2], b.head[3] * f), b.htint, 14); }
  add('leg', sculpt(blend(0.02, rod([0, 0, 0], [0, -0.48, 0.025], 0.052, 0.03), rod([0, -0.48, 0.025], [0, -0.94, 0], 0.03, 0.022), orb(0, -0.97, 0.015, 0.034, 0.03, 0.045)), [-0.09, -1.02, -0.09], [0.09, 0.08, 0.09], 0.032 * f), (x, y) => y < -0.93 ? [0.25, 0.22, 0.2] : [1, 1, 1], 140);
  add('antler', sculpt(blend(0.008, ...S.flatMap(s => [rod([s * 0.03, 0, 0], [s * 0.15, 0.18, -0.07], 0.013, 0.01), rod([s * 0.15, 0.18, -0.07], [s * 0.13, 0.38, -0.02], 0.01, 0.005), rod([s * 0.1, 0.1, -0.04], [s * 0.1, 0.2, 0.07], 0.009, 0.004), rod([s * 0.15, 0.2, -0.07], [s * 0.21, 0.31, 0.02], 0.009, 0.004)])), [-0.25, -0.03, -0.12], [0.25, 0.42, 0.11], 0.0155 * f), () => [0.75, 0.66, 0.52], 6);
  // small birds: a body with head, tail and bill, and a wing that hinges at x = 0
  add('bird', sculpt(blend(0.012, orb(0, 0, 0, 0.032, 0.032, 0.055), orb(0, 0.03, 0.045, 0.024, 0.024, 0.025), rod([0, 0.026, 0.065], [0, 0.022, 0.088], 0.008, 0.002), rod([0, 0.004, -0.05], [0, 0.012, -0.12], 0.016, 0.012)), [-0.05, -0.05, -0.14], [0.05, 0.07, 0.1], 0.0105 * f), (x, y, z) => z > 0.07 ? [0.9, 0.62, 0.2] : y < -0.008 && z > -0.03 ? [1.25, 1.2, 1.1] : [0.8, 0.8, 0.8], 130);
  const w = new T.BufferGeometry(), v = [0, 0, 0.35, 0.55, 0.02, 0.42, 1, 0, 0.05, 0, 0, 0.35, 1, 0, 0.05, 0.55, 0, -0.32, 0, 0, 0.35, 0.55, 0, -0.32, 0, 0, -0.36]; w.setAttribute('position', new T.Float32BufferAttribute(v, 3)); w.computeVertexNormals(); kind(scene, 'wing', w, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }), 420);
  add('duck', sculpt(blend(0.025, orb(0, 0.05, 0, 0.085, 0.07, 0.15), rod([0, 0.08, -0.12], [0, 0.13, -0.19], 0.04, 0.012), rod([0, 0.08, 0.1], [0, 0.2, 0.14], 0.036, 0.03), orb(0, 0.225, 0.155, 0.036, 0.036, 0.042), rod([0, 0.215, 0.19], [0, 0.205, 0.235], 0.016, 0.014)), [-0.12, -0.05, -0.23], [0.12, 0.29, 0.27], 0.019 * f), (x, y, z) => z > 0.19 ? [0.95, 0.68, 0.2] : y > 0.175 && z > 0.08 ? [0.1, 0.38, 0.24] : y > 0.155 && z > 0.08 ? [1, 1, 1] : Math.abs(x) > 0.06 ? [0.62, 0.58, 0.52] : [0.48, 0.38, 0.3], 12);
}

// ---------- moving about ----------
const beasts = [], flocks = [], sky = [], ducks = [], flutter = [], bats = []; let me = { x: 0, z: 0, y: 0 }, noiseAt = 0;
export const startle = () => { noiseAt = 3; }; // a loud noise: everything nearby takes off
const built = (x, z, m) => G.buildings.some(b => { const [w, d] = dims(b.type, b.r); return Math.abs(b.x - x) < w + m && Math.abs(b.z - z) < d + m; }) || W.keep.some(k => Math.abs(k.x - x) < k.w - 1 && Math.abs(k.z - z) < k.d - 1);
const ground = (x, z, m = 1) => heightAt(x, z) > WATER + 0.45 && Math.hypot(x, z) < 190 && !(valueAt(x, z) > 4) && !built(x, z, m);
function nearMe(lo, hi, ok) { for (let t = 0; t < 24; t++) { const a = R() * TAU, d = lo + R() * (hi - lo), x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; if (ok(x, z)) return [x, z]; } return null; }
const turnTo = (o, a, k) => { const d = Math.atan2(Math.sin(a - o.ang), Math.cos(a - o.ang)); o.ang += d * Math.min(1, k); return Math.abs(d); };
function beast(sort, x, z, more = {}) { const o = { sort, x, z, ang: R() * TAU, phase: R() * 6, t: R() * 4, s: 0.92 + R() * 0.16, dip: 0, sp: 0, to: null, mode: 'rest', ...more }; beasts.push(o); return o; }
const WILD = [['rabbit', 7, 22, 70], ['squirrel', 5, 14, 55], ['deer', 5, 45, 90], ['fox', 2, 40, 85]];
function roam(o, dt) { // rest and graze, stroll, or run from whoever comes too close
  const b = BEASTS[o.sort], d = Math.hypot(o.x - me.x, o.z - me.z); o.t -= dt; const scared = b.fear && (d < b.fear * (me.quiet ? 0.6 : 1) || noiseAt > 0 && d < 30);
  if (scared && o.mode !== 'flee') { o.mode = 'flee'; o.t = 2.5 + R() * 2; o.to = null; if (d < 25) play({ deer: 'snort', fox: 'fox', squirrel: 'squirrel', rabbit: 'rustle' }[o.sort], 0.7 / (1 + (d / 12) ** 2), panTo(o)); for (const q of beasts) if (q !== o && q.sort === o.sort && o.sort === 'deer' && Math.hypot(q.x - o.x, q.z - o.z) < 16) { q.mode = 'flee'; q.t = 3 + R() * 2; q.to = null; } }
  if (o.mode === 'flee') { const away = Math.atan2(o.x - me.x, o.z - me.z); if (scared) o.t = Math.max(o.t, 1.5); step(o, dt, away + Math.sin(o.phase * 0.3) * 0.5, b.speed); if (o.t < 0) { o.mode = 'rest'; o.t = 1 + R() * 3; } return; }
  if (o.mode === 'walk') { const dx = o.to[0] - o.x, dz = o.to[1] - o.z; if (Math.hypot(dx, dz) < 0.6 || o.t < 0) { o.mode = 'rest'; o.t = 2 + R() * 6; } else step(o, dt, Math.atan2(dx, dz), b.walk); return; }
  o.sp *= 1 - Math.min(1, dt * 6); if (o.t < 0) { const a = o.ang + (R() - 0.5) * 3, l = 3 + R() * 9; o.to = [o.x + Math.sin(a) * l, o.z + Math.cos(a) * l]; if (o.sort === 'deer' && R() < 0.6) { const h = beasts.find(q => q.sort === 'deer' && q !== o); if (h && Math.hypot(h.x - o.x, h.z - o.z) > 9) o.to = [h.x + R() * 6 - 3, h.z + R() * 6 - 3]; } o.mode = 'walk'; o.t = 9; } o.dip += (((Math.sin(o.phase + G.time * 0.5) > -0.35 ? 1 : 0) - o.dip)) * Math.min(1, dt * 2.5);
}
function step(o, dt, a, sp) { // along a heading, round whatever is in the way
  const ok = t => { const x = o.x + Math.sin(a + t) * 1.1, z = o.z + Math.cos(a + t) * 1.1; return heightAt(x, z) > WATER + 0.35 && Math.hypot(x, z) < 215 && valueAt(x, z) !== 255 && !(valueAt(x, z) > 5 && valueAt(o.x, o.z) <= 5) || Math.hypot(x, z) > 198 && Math.hypot(x, z) < 215; };
  let t = 0; for (const c of [0, 0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.8]) if (ok(c)) { t = c; break; } turnTo(o, a + t, dt * 7); o.sp += (sp - o.sp) * Math.min(1, dt * 4); const m = o.sp * dt; o.x += Math.sin(o.ang) * m; o.z += Math.cos(o.ang) * m; o.phase += m / BEASTS[o.sort].stride * TAU; o.dip *= 1 - Math.min(1, dt * 5);
}
export let panTo = () => 0; export const setPan = f => { panTo = f; };
// the village dog and cat: about the place once there are people to feed them
function pets(dt) {
  const n = G.people.length; for (const [sort, need] of [['dog', 2], ['cat', 4]]) {
    let o = beasts.find(b => b.pet && b.sort === sort); if (n < need) { if (o) beasts.splice(beasts.indexOf(o), 1); continue; } if (!o) o = beast(sort, 2 + R() * 4, 5 + R() * 2, { pet: 1 }); o.t -= dt; if (o.happy > 0) o.happy -= dt;
    if (o.x > 1e3 || Math.hypot(o.x, o.z) > 170) { o.x = 2; o.z = 5; } if (o.mode === 'sit') { o.sp = 0; if (sort === 'dog' && Math.hypot(me.x - o.x, me.z - o.z) < 6) turnTo(o, Math.atan2(me.x - o.x, me.z - o.z), dt * 3); if (o.t < 0) { o.mode = 'follow'; const l = G.people.filter(v => !v.hidden); o.who = sort === 'dog' && R() < 0.3 && Math.hypot(me.x, me.z) < 120 ? me : l[R() * l.length | 0]; o.t = 10 + R() * 14; } continue; }
    const w = isNight() ? { x: fire0.x + (sort === 'dog' ? 1.5 : -1.4), z: fire0.z + 1.6 } : o.who; if (!w || w.hidden) { o.mode = 'sit'; o.t = 3; continue; } const d = Math.hypot(w.x - o.x, w.z - o.z); if (d > 1.7) step(o, dt, Math.atan2(w.x - o.x, w.z - o.z), d > 7 ? 5 : 1.9); else { o.mode = 'sit'; o.t = 4 + R() * 8; } if (o.t < 0) { o.mode = 'sit'; o.t = 5 + R() * 10; } if (sort === 'dog' && R() < dt * 0.02) bark(o);
  }
}
const bark = o => { const d = Math.hypot(o.x - me.x, o.z - me.z); play(o.sort === 'cat' ? 'cat' : o.sort === 'lamb' ? 'lamb' : 'dog', 0.9 / (1 + (d / 12) ** 2), panTo(o)); };
export function pet(o) { o.happy = 3; o.mode = 'sit'; o.t = Math.max(o.t, 3); play(o.sort === 'cat' ? 'purr' : 'dog', 0.8); burst(o.x, floorAt(o.x, o.z) + 0.7, o.z, 5, 0xff7a9a, 0.8, 0.05); }
// strays: someone's animal, lost in the wild until you find it, and then at your heels
export function addStray(q) { return beasts.find(b => b.stray === q.id) || beast(q.sort, q.x, q.z, { stray: q.id, tame: !!q.tame, mode: 'rest' }); }
export function dropStray(id) { const i = beasts.findIndex(b => b.stray === id); if (i >= 0) beasts.splice(i, 1); }
export const strayAt = id => beasts.find(b => b.stray === id);
function follow(o, dt) { if (!o.tame) { o.dip = 0.3 + Math.sin(G.time) * 0.3; if (R() < dt * 0.16) bark(o); return; } const d = Math.hypot(me.x - o.x, me.z - o.z); if (d > 45) { o.x = me.x - Math.sin(me.yaw || 0) * -3; o.z = me.z + 3; } if (d > 2.4) step(o, dt, Math.atan2(me.x - o.x, me.z - o.z), d > 6 ? 6.6 : 3.6); else o.sp *= 0.8; if (R() < dt * 0.05) bark(o); }
export const creatures = () => beasts;

const SMALL = [{ c: 0x9a7a58, s: 1, song: 'sparrow' }, { c: 0xb0562e, s: 1, song: 'robin' }, { c: 0x5f88b0, s: 0.92, song: 'tit' }, { c: 0x33302e, s: 1.35, song: 'blackbird' }, { c: 0xa8a4a8, s: 1.6, song: 'dove' }, { c: 0x26262a, s: 2.1, song: 'crow' }];
function settle(f, x, z) { f.x = x; f.z = z; f.mode = 'ground'; f.t = 8 + R() * 25; }
function flock() { const k = SMALL[R() * SMALL.length | 0], n = k.s > 1.5 ? 3 + R() * 3 | 0 : 4 + R() * 6 | 0; return { k, x: 0, z: 0, t: 0, mode: 'gone', birds: Array.from({ length: n }, () => ({ u: (R() - 0.5) * 4.5, w: (R() - 0.5) * 4.5, a: R() * TAU, p: R() * 9, d: R() * 0.35, h: 0 })) }; }
function flocking(f, dt) {
  const far = Math.hypot(f.x - me.x, f.z - me.z); if (f.mode === 'gone' || far > 95) { const p = nearMe(f.seen ? 45 : 14, 80, (x, z) => ground(x, z, 2)); f.seen = 1; if (p) settle(f, ...p); return; } f.t -= dt;
  if (f.mode === 'ground') { let up = far < 6.5 || f.t < 0 || noiseAt > 0 && far < 28; if (!up) for (const v of G.people) if (!v.hidden && Math.abs(v.x - f.x) < 3 && Math.abs(v.z - f.z) < 3) up = true; for (const b of beasts) if (b.sp > 1 && Math.abs(b.x - f.x) < 2.5 && Math.abs(b.z - f.z) < 2.5) up = true; if (up) { const p = nearMe(14, 60, (x, z) => ground(x, z, 2) && Math.hypot(x - f.x, z - f.z) > 16) || [f.x + 20, f.z + 10]; f.from = [f.x, f.z]; f.to = p; f.mode = 'fly'; f.t = 0; f.len = 2.2 + Math.hypot(p[0] - f.x, p[1] - f.z) / 10; f.top = 5 + R() * 9; if (far < 45) { play('flap', 0.8 / (1 + (far / 12) ** 2), panTo(f)); if (R() < 0.6) play(f.k.song, 0.7 / (1 + (far / 14) ** 2), panTo(f)); } } }
  else { f.t += dt * 2; if (f.t > f.len + 0.5) settle(f, ...f.to); else { const t = clamp(f.t / f.len, 0, 1); f.x = lerp(f.from[0], f.to[0], t); f.z = lerp(f.from[1], f.to[1], t); } }
}
let slow = 0;
export function stepWild(dt, who) {
  me = who; noiseAt = Math.max(0, noiseAt - dt * 6); const dark = isNight();
  if ((slow -= dt) < 0) { slow = 1; if (!inCave()) for (const [sort, n, lo, hi] of WILD) { const l = beasts.filter(b => b.sort === sort && !b.pet && !b.stray); for (const o of l) if (Math.hypot(o.x - me.x, o.z - me.z) > 130) beasts.splice(beasts.indexOf(o), 1); if (l.length < n) { const herd = sort === 'deer' && l[0], p = herd ? [l[0].x + R() * 8 - 4, l[0].z + R() * 8 - 4] : nearMe(lo, hi, (x, z) => ground(x, z, sort === 'deer' ? 16 : 5) && (sort !== 'deer' || Math.hypot(x, z) > 45) && Math.abs(z - roadZ(Math.max(0, x))) > 5); if (p && ground(...p, 3)) beast(sort, ...p, { stag: sort === 'deer' && l.length % 3 === 0 }); } } }
  for (const o of beasts) if (o.stray) follow(o, dt); else if (!o.pet) roam(o, dt); pets(dt); for (const f of flocks) flocking(f, dt);
  for (const d of ducks) { d.t -= dt; const c = Math.hypot(me.x - d.x, me.z - d.z) < 7; if (d.t < 0) { d.t = 3 + R() * 7; d.want = Math.atan2(-62 - d.x, 48 - d.z) + (Math.hypot(d.x + 62, d.z - 48) > 15 ? 0 : (R() - 0.5) * 5); d.go = R() < 0.7 ? 0.35 : 0; if (R() < 0.12) { const f = Math.hypot(me.x - d.x, me.z - d.z); play('quack', 0.8 / (1 + (f / 14) ** 2), panTo(d)); } } if (c) { d.want = Math.atan2(d.x - me.x, d.z - me.z); d.go = 1.2; d.t = 1.5; } turnTo(d, d.want, dt * 1.6); const x = d.x + Math.sin(d.ang) * d.go * dt, z = d.z + Math.cos(d.ang) * d.go * dt; if (heightAt(x, z) < WATER - 0.35) { d.x = x; d.z = z; } else d.want += 1.5 * dt; }
  for (const f of flutter) { f.t -= dt; if (Math.hypot(f.x - me.x, f.z - me.z) > 24) { const a = R() * TAU, d = 4 + R() * 18; f.x = me.x + Math.sin(a) * d; f.z = me.z + Math.cos(a) * d; } if (f.t < 0) { f.t = 0.6 + R() * 1.4; f.a += (R() - 0.5) * 3; } f.x += Math.sin(f.a) * dt * (dark ? 0.35 : 0.9); f.z += Math.cos(f.a) * dt * (dark ? 0.35 : 0.9); }
}
export function initWild(scene, low) {
  shapes(scene); for (let i = 0; i < (low ? 5 : 9); i++) flocks.push(flock()); for (let i = 0; i < 6; i++) sky.push({ r: 28 + R() * 50, h: 34 + R() * 26, a: R() * TAU, s: 0.05 + R() * 0.05, big: i < 2, x: (R() - 0.5) * 90, z: (R() - 0.5) * 90 });
  for (let i = 0; i < 6; i++) { const a = R() * TAU, r = R() * 13; ducks.push({ x: -62 + Math.sin(a) * r, z: 48 + Math.cos(a) * r, ang: a, want: a, go: 0.3, t: R() * 4, p: R() * 6 }); } for (let i = 0; i < (low ? 12 : 26); i++) flutter.push({ x: R() * 30, z: R() * 30, a: R() * TAU, t: 0, p: R() * 9, c: [0xf4e04a, 0xffffff, 0xf08a3c, 0x7ab0f0][i % 4] }); for (let i = 0; i < 9; i++) bats.push({ p: R() * 60, r: 1 + R() * 2.6, s: 0.8 + R() * 0.7 });
  drawers.push(draw);
}

// ---------- drawing ----------
const BIRD = (x, y, z, a, s, c, flap, spread, tip = 0) => { at(x, y, z, a); P('bird', 0, 0, 0, tip, 0, 0, s, s, s, c); if (spread > 0.05) for (const e of S) P('wing', e * 0.02 * s, 0.012 * s, 0, 0, 0, e * flap, e * 0.16 * s * spread, 0.16 * s, 0.13 * s, c); else for (const e of S) P('limb', e * 0.027 * s, 0.004 * s, -0.018 * s, 1.45, 0, 0, 0.014 * s, 0.05 * s, 0.034 * s, c); };
function drawBeast(o, time) {
  const b = BEASTS[o.sort], y = floorAt(o.x, o.z), run = o.sp > b.walk * 1.6, moving = o.sp > 0.15, hop = b.hop && moving ? Math.abs(Math.sin(o.phase / 2)) * (run ? 0.2 : 0.09) : 0, sit = o.mode === 'sit' && (o.sort === 'dog' || o.sort === 'cat') ? 1 : 0, bob = !b.hop && moving ? Math.abs(Math.sin(o.phase)) * (run ? 0.07 : 0.018) * b.hip : 0; o.sat = (o.sat || 0) + (sit - (o.sat || 0)) * 0.12; const q = o.sat, tip = b.hop ? (moving ? Math.cos(o.phase / 2 * 2) * 0.22 : 0) : run ? Math.sin(o.phase) * 0.1 : -q * 0.62;
  at(o.x, y + hop + bob, o.z, o.ang); const s = o.s, drop = -q * 0.09 * (o.sort === 'cat' ? 0.55 : 1), cs = Math.cos(tip), sn = Math.sin(tip), pv = b.hip || 0.08, on = (yy, zz) => [pv + (yy - pv) * cs - zz * sn + drop, (yy - pv) * sn + zz * cs]; P('b' + o.sort, 0, (pv - pv * cs + drop) * s, -pv * sn * s, tip, 0, 0, s, s, s, b.c);
  const [ny, nz] = on(b.neck[1], b.neck[2]), dip = o.dip * b.graze * (o.mode === 'rest' ? 1 : 0.2), look = o.mode === 'rest' && o.dip < 0.4 ? Math.sin(time * 0.7 + o.s * 90) * 0.5 : 0; P('h' + o.sort, 0, ny * s, nz * s, dip + tip * 0.3 + (moving ? Math.sin(o.phase) * 0.05 : 0), look, 0, s, s, s, b.c); const cd = Math.cos(dip + tip * 0.3), sd = Math.sin(dip + tip * 0.3), cl = Math.cos(look), sl = Math.sin(look), hp = (x, yy, zz) => { const Y = yy * cd - zz * sd, Z = yy * sd + zz * cd; return [(x * cl + Z * sl) * s, (ny + Y) * s, (nz - x * sl + Z * cl) * s]; };
  { const [ex, ey, ez, er] = b.eye; for (const e of S) { const [x, yy, z] = hp(e * ex, ey, ez); P('ball', x, yy, z, 0, 0, 0, er * 2 * s, er * 2 * s, er * 2 * s, 0x14100c); } } if (o.stag) { const [x, yy, z] = hp(0, 0.47, 0.22); P('antler', x, yy, z, dip, look, 0, s, s, s); }
  if (b.hip) for (const [i, [e, f]] of [[-1, 1], [1, 1], [-1, 0], [1, 0]].entries()) { const [x, z0, z1] = b.legs, z = f ? z0 : z1, off = run ? (f ? 0 : Math.PI * 0.8) + e * 0.25 : (e > 0 ? 0 : Math.PI) + (f ? 0 : Math.PI / 2), w = moving ? Math.sin(o.phase + off) * (run ? 0.75 : 0.42) : 0, [ly, lz] = on(b.hip, z), len = b.hip * (f ? 1 : 1 - q * 0.45), lx = f ? w - 0 : w + q * -1.1; P('leg', x * e * s, ly * s, lz * s, lx, 0, 0, b.thick * s, len * s * (moving ? 0.97 : 1), b.thick * s, b.legc); }
  if (o.sort === 'dog' || o.sort === 'cat') { const wag = Math.sin(time * (o.happy > 0 ? 18 : o.sort === 'dog' ? 9 : 1.6)) * (o.sort === 'dog' ? 0.6 : 0.3), [ty, tz] = on(o.sort === 'dog' ? 0.52 : 0.28, o.sort === 'dog' ? -0.28 : -0.17), l = o.sort === 'dog' ? 0.24 : 0.26; P('limb', Math.sin(wag) * l * 0.35 * s, (ty + l * 0.32) * s, (tz - l * 0.25) * s, -0.6, 0, -wag, 0.035 * s, l * 0.5 * s, 0.035 * s, o.sort === 'dog' ? 0x5a3a24 : 0xc87c34); }
}
function draw(dt, time, eye) {
  const dark = night.value, cave = W.cave > 0.6; if (cave) { const k = inCave(); if (k) for (const b of bats) { const t = time * b.s + b.p, u = Math.sin(t * 0.61) * 6 + Math.sin(t * 1.7) * 1.2, v = Math.sin(t * 0.83 + 1) * 4, x = eye.x + u, z = eye.z + v; if (Math.hypot(u, v) > 1.4) BIRD(x, Math.min(k.floor + 3, k.floor + 2.35 + Math.sin(t * 3.1) * 0.35), z, Math.atan2(Math.cos(t * 0.61) * 3.7, -Math.cos(t * 0.83 + 1) * -3.3), 1.5, 0x3a2e34, Math.sin(time * 22 + b.p) * 0.9, 1.25); } return; }
  for (const o of beasts) { const d = Math.hypot(o.x - eye.x, o.z - eye.z); if (d < (o.sort === 'deer' ? 120 : 60)) drawBeast(o, time); }
  if (dark < 0.75) for (const f of flocks) {
    if (f.mode === 'gone' || Math.hypot(f.x - eye.x, f.z - eye.z) > 85) continue; const s = f.k.s;
    for (const b of f.birds) { if (f.mode === 'ground') { const T0 = 1.3 + b.d * 3, q = time / T0 + b.p, n = Math.floor(q), g = q - n, spot = i => [b.u + Math.sin(i * 12.99 + b.p) * 0.7, b.w + Math.cos(i * 7.7 + b.p) * 0.7], [x0, z0] = spot(n), [x1, z1] = spot(n + 1), k = clamp((g - 0.8) / 0.2, 0, 1), x = f.x + lerp(x0, x1, k), z = f.z + lerp(z0, z1, k), hop = Math.sin(k * Math.PI) * 0.07, peck = k ? 0 : Math.max(0, Math.sin(q * 26 + b.p)) * (Math.sin(n * 3 + b.p) > 0 ? 1 : 0), y = Math.max(WATER, heightAt(x, z)) + 0.05 * s + hop; b.y = y; b.x = x; b.z = z; BIRD(x, y, z, Math.atan2(x1 - x0, z1 - z0), s, f.k.c, 0, 0, peck * 0.9); }
      else { const t = clamp((f.t - b.d * 1.4) / f.len, 0, 1), e = smooth(0, 1, t) * 0.4 + t * 0.6, w = Math.sin(t * Math.PI), x = lerp(f.from[0] + b.u, f.to[0] + b.u, e) + Math.sin(time * 1.3 + b.p) * w * 1.3, z = lerp(f.from[1] + b.w, f.to[1] + b.w, e) + Math.cos(time * 1.1 + b.p) * w * 1.3, y0 = heightAt(f.from[0], f.from[1]), y1 = heightAt(f.to[0], f.to[1]), y = Math.max(lerp(y0, y1, e) + w * (f.top + b.d * 5) + 0.05 * s, Math.max(WATER, heightAt(x, z)) + 0.05 * s); BIRD(x, y, z, Math.atan2(f.to[0] - f.from[0], f.to[1] - f.from[1]), s, f.k.c, Math.sin(time * (26 / Math.sqrt(s)) + b.p) * 0.95, t > 0 && t < 1 ? 1 : 0, t < 0.4 ? -0.4 : t > 0.8 ? 0.25 : 0); } }
  }
  if (dark < 0.6) { for (const h of sky) { const a = h.a + time * h.s, x = h.x + Math.cos(a) * h.r, z = h.z + Math.sin(a) * h.r; BIRD(x, h.h + Math.sin(time * 0.3 + h.a) * 3, z, -a, h.big ? 8 : 5, h.big ? 0x5a4634 : 0xe8e8ea, 0.12 + Math.max(0, Math.sin(time * 0.5 + h.a * 3)) * Math.sin(time * 7) * 0.4, 1.35); } const t = time % 150; if (t < 60) for (let i = 0; i < 9; i++) { const k = (i + 1) >> 1, e = i % 2 ? 1 : -1; BIRD(-170 + t * 6 - k * 2.4, 46 + Math.sin(time + i) * 0.4, 40 + e * k * 2 - t * 1.2, 1.77, 5.5, 0x5a5450, Math.sin(time * 6 - k * 0.7) * 0.55, 1.3); } }
  for (const d of ducks) if (Math.hypot(d.x - eye.x, d.z - eye.z) < 90) { at(d.x, WATER + 0.01 + Math.sin(time * 1.7 + d.p) * 0.012, d.z, d.ang); P('duck', 0, 0, 0, Math.sin(time * 1.3 + d.p) * 0.03 + (Math.sin(time * 0.21 + d.p * 3) > 0.93 && !d.go ? 1.3 : 0), 0, 0, 1.25, 1.25, 1.25); }
  { const day = dark < 0.2 && G.hour > 7 && G.hour < 18.5; if (day || dark > 0.55) for (const f of flutter) { const y = heightAt(f.x, f.z); if (y < WATER + 0.3 || built(f.x, f.z, 0)) continue; if (day) { const s = 0.5 + (f.p % 1) * 0.4; at(f.x, y + 0.7 + Math.sin(time * 2.2 + f.p) * 0.35 + Math.sin(time * 5 + f.p * 2) * 0.08, f.z, f.a); for (const e of S) { P('wing', 0, 0, 0, 0, 0, e * (0.3 + Math.abs(Math.sin(time * 11 + f.p)) * 1.1), e * 0.09 * s, 0.1, 0.13 * s, f.c); } P('limb', 0, 0, 0, Math.PI / 2, 0, 0, 0.008, 0.03, 0.008, 0x2a2018); } else { const g = Math.max(0, Math.sin(time * 1.6 + f.p * 3)); if (g > 0.15) { at(f.x, y + 0.6 + Math.sin(time * 0.9 + f.p) * 0.4, f.z, 0); P('spark', 0, 0, 0, 0, 0, 0, 0.045 * g, 0.045 * g, 0.045 * g, 0xd8ff6a); } } } }
}
