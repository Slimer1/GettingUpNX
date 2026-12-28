// The valley: ground, lake, trees, boulders, berry bushes, grass and sky.
import { T, merge, swayMat, groundTex, mat4, M } from './gfx.js';
import { pineGeometry, oakGeometry, boulderGeometry, bushGeometry } from './sculpt.js';
import { clamp, lerp, smooth, rng, noise, fbm } from './util.js';

export const SIZE = 560, CELL = 2, N = SIZE / CELL + 1, WATER = -1.3, EDGE = 236, FAR = 186; // FAR: how far from camp you may build
const H = new Float32Array(N * N);
export const roadZ = x => 5 + Math.sin(x * 0.045) * 9 * smooth(8, 40, x);
const lakeD = (x, z) => Math.hypot((x + 62) / 1.15, z - 48);
function shape(x, z) {
  const d = Math.hypot(x, z), road = x > 0 ? smooth(3, 22, Math.abs(z - roadZ(x))) : 1;
  let h = (fbm(x * 0.02 + 5, z * 0.02 + 5) * 11 - 4.6) * smooth(36, 85, d) * (0.25 + 0.75 * road) + (noise(x * 0.12, z * 0.12) - 0.5) * 0.35 * smooth(8, 22, d);
  h = Math.max(h, -0.5) + smooth(222, 276, d) * (14 + 26 * fbm(x * 0.03, z * 0.03)) * road;
  return lerp(h, -4.2, 1 - smooth(14, 30, lakeD(x, z)));
}
export const JETTY = { x0: 0, x1: 0, z0: 47, z1: 49.2, y: WATER + 0.75 }; // set once the lake is there
const ix = v => clamp(Math.round((v + SIZE / 2) / CELL), 0, N - 1);
export function heightAt(x, z) {
  const u = clamp((x + SIZE / 2) / CELL, 0, N - 1.001), v = clamp((z + SIZE / 2) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j;
  const a = H[j * N + i], b = H[(j + 1) * N + i], c = H[(j + 1) * N + i + 1], d = H[j * N + i + 1];
  return fx + fz <= 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}
export const W = { trees: [], rocks: [], bushes: [], keep: [], cave: 0, stony: null }; // keep: old places nobody may build on; cave: how deep underground you are, 0 to 1; stony: where the ground is bare rock
let ground, stumpM, rockM, bushM, berryM, sky, water; const grass = [];
const m4 = new T.Matrix4(), col = new T.Color();

export function initWorld(scene, low) {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2);
  { let x = -20; while (heightAt(x, 48) > WATER + 0.55) x -= 0.25; JETTY.x1 = x + 1; JETTY.x0 = x - 7; }
  const g = new T.PlaneGeometry(SIZE, SIZE, N - 1, N - 1).rotateX(-Math.PI / 2);
  g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(N * N * 3), 3));
  const tex = groundTex(); tex.repeat.set(SIZE / 3, SIZE / 3);
  ground = new T.Mesh(g, new T.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 1 })); ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground); paint(0, N - 1, 0, N - 1);
  water = new T.Mesh(new T.CircleGeometry(48, 40).rotateX(-Math.PI / 2), new T.MeshPhongMaterial({ color: 0x3f8ea0, specular: 0xffe9c0, shininess: 90, transparent: true, opacity: 0.82 }));
  water.position.set(-62, WATER, 48); water.material.onBeforeCompile = s => { s.uniforms.uT = waterT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uT;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(sin(vW.x*1.9+uT*1.4)*.07+sin(vW.z*3.3+vW.x*2.1-uT*2.)*.05,0.,cos(vW.z*2.3-uT*1.1)*.07+sin(vW.x*4.1+uT*1.7)*.04,0.)).xyz);'); }; scene.add(water);
  plant(scene, low); initSky(scene);
}
const waterT = { value: 0 };
const DIRT = new T.Color(0.5, 0.36, 0.2), CRAG = new T.Color(0.42, 0.4, 0.36), CAVE = new T.Color(0.3, 0.28, 0.26), hAt = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
function paint(i0, i1, j0, j1) { // shape and colour this patch of the ground from the height map
  const p = ground.geometry.attributes.position, c = ground.geometry.attributes.color, nm = ground.geometry.attributes.normal;
  for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) {
    const i = b * N + a, x = p.getX(i), z = p.getZ(i), h = H[i], dx = hAt(a - 1, b) - hAt(a + 1, b), dz = hAt(a, b - 1) - hAt(a, b + 1), l = Math.hypot(dx, dz, CELL * 2); p.setY(i, h); nm.setXYZ(i, dx / l, CELL * 2 / l, dz / l);
    const n = fbm(x * 0.05, z * 0.05), n2 = noise(x * 0.4, z * 0.4);
    col.setRGB(0.25 + n * 0.16, 0.42 + n * 0.1, 0.12 + n * 0.05);
    const dirt = Math.max(1 - smooth(2, 8.5, Math.hypot(x - 3, z) + n2 * 3), x > 2 ? 1 - smooth(0.8, 3, Math.abs(z - roadZ(x)) + n2) : 0, smooth(-0.55, -1.1, h));
    col.lerp(DIRT, dirt * 0.85); const sl = (Math.abs(dx) + Math.abs(dz)) / 2;
    col.lerp(CRAG, smooth(1.7, 3.4, sl)); const st = W.stony?.(x, z) || 0; if (st) col.lerp(CAVE, st); c.setXYZ(i, col.r, col.g, col.b);
  }
  p.needsUpdate = c.needsUpdate = nm.needsUpdate = true;
}
// Dig: `f` gives the new height of a point from its place and its old height, inside the square x0..x1, z0..z1.
export function dig(x0, x1, z0, z1, f) {
  const i0 = ix(x0), i1 = ix(x1), j0 = ix(z0), j1 = ix(z1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) H[j * N + i] = f(i * CELL - SIZE / 2, j * CELL - SIZE / 2, H[j * N + i]);
  paint(Math.max(0, i0 - 1), Math.min(N - 1, i1 + 1), Math.max(0, j0 - 1), Math.min(N - 1, j1 + 1));
}
export function clearTrees(ok) { for (const t of W.trees) if (!(t.state === 2 && t.gone) && ok(t.x, t.z)) { t.state = 2; t.gone = 1; t.fall = 0; drawTree(t); } for (const r of W.rocks) if (r.left > 0 && ok(r.x, r.z)) { r.left = 0; drawRock(r); } for (const b of W.bushes) if (!b.gone && ok(b.x, b.z)) { b.gone = 1; drawBush(b); } }
export function greatTree(scene, x, z, k) { // one enormous oak
  const m = new T.InstancedMesh(treeNear[1], swayMat(0.0045, { side: T.DoubleSide }, true), 1); m.setMatrixAt(0, mat4(m4, x, heightAt(x, z) - 0.2, z, 0, 0.6, 0, k, k * 0.92, k)); m.setColorAt(0, col.setRGB(1.05, 0.98, 0.9)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m;
}
// Level the ground under a building and clear the grass there. Returns the floor height.
export function levelFor(x, z, hw, hd, y) {
  y ??= Math.max(-0.4, heightAt(x, z)); const i0 = ix(x - hw - 5), i1 = ix(x + hw + 5), j0 = ix(z - hd - 5), j1 = ix(z + hd + 5);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = i * CELL - SIZE / 2, pz = j * CELL - SIZE / 2, d = Math.hypot(Math.max(0, Math.abs(px - x) - hw), Math.max(0, Math.abs(pz - z) - hd));
    H[j * N + i] = lerp(y, H[j * N + i], smooth(1.8, 5, d));
  }
  paint(Math.max(0, i0 - 1), Math.min(N - 1, i1 + 1), Math.max(0, j0 - 1), Math.min(N - 1, j1 + 1)); clearGrass(x, z, hw + 0.3, hd + 0.3, 5);
  for (const s of W.trees) if (Math.abs(s.x - x) < hw + 5 && Math.abs(s.z - z) < hd + 5) { s.y = heightAt(s.x, s.z); drawTree(s); }
  return y;
}
// Takes up the grass in the rectangle, and sets what grows within `edge` of it back on the ground.
export function clearGrass(x, z, hw, hd, edge = 0) {
  for (const t of grass) {
    if (Math.abs(t.x - x) > hw + edge + TILE / 2 || Math.abs(t.z - z) > hd + edge + TILE / 2) continue; let hit = 0;
    t.at.forEach((g, i) => { const dx = Math.abs(g[0] - x), dz = Math.abs(g[1] - z); if (!g[3] || dx > hw + edge || dz > hd + edge) return; if (dx < hw && dz < hd) g[3] = 0; t.m.setMatrixAt(i, mat4(m4, g[0], heightAt(g[0], g[1]), g[1], 0, g[2], 0, g[3], g[3], g[3])); hit = 1; });
    if (hit) t.m.instanceMatrix.needsUpdate = true;
  }
}
const TILE = 24, WOOD = 48; // grass and trees are drawn in squares, so what is behind you or far away costs nothing
function plant(scene, low) {
  const r = rng(20);
  const skip = n => { while (n--) r(); }; skip(846); // the first tree shapes used these throws, and older saves expect every tree where it was
  const spots = [];
  for (let t = 0; t < 9000 && spots.length < 560; t++) {
    const a = r() * 6.283, d = 17 + Math.sqrt(r()) * 113, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (lakeD(x, z) < 31 || (x > 0 && Math.abs(z - roadZ(x)) < 4.5) || r() > smooth(0.36, 0.62, fbm(x * 0.035 + 20, z * 0.035)) + (d > 95 ? 0.5 : 0.1)) continue;
    if (d < 40 && r() < 0.45 || spots.some(s => Math.hypot(s.x - x, s.z - z) < 2.6)) continue;
    spots.push({ x, z, y: heightAt(x, z), s: 0.8 + r() * 0.5, sp: fbm(x * 0.03 + 50, z * 0.03) > 0.47 ? 0 : 1, rot: r() * 6, hp: 6, state: 0, t: 0, fall: 0, dir: 0, tint: 0.8 + r() * 0.4, warm: r() });
  }
  // the outer valley: its own dice, and after the first 560, so older saves still find the same trees
  const r2 = rng(77), beyond = (list, n, tries, from, to, gap, make) => { for (let t = 0; t < tries && list.length < n; t++) { const a = r2() * 6.283, d = Math.sqrt(from * from + r2() * (to * to - from * from)), x = Math.cos(a) * d, z = Math.sin(a) * d; if (lakeD(x, z) < 32 || (x > 0 && Math.abs(z - roadZ(x)) < 5)) continue; const o = make(x, z, d); if (o && !gap.some(([l, g]) => l.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < g * g))) list.push(o); } };
  beyond(spots, 2050, 16000, 122, 252, [[spots, 2.6]], (x, z, d) => r2() > smooth(0.36, 0.62, fbm(x * 0.035 + 20, z * 0.035)) + (d > 205 ? 0.5 : 0.1) ? null : { x, z, y: heightAt(x, z), s: 0.8 + r2() * 0.6, sp: fbm(x * 0.03 + 50, z * 0.03) > 0.47 ? 0 : 1, rot: r2() * 6, hp: 6, state: 0, t: 0, fall: 0, dir: 0, tint: 0.8 + r2() * 0.4, warm: r2() });
  W.trees = spots; const woods = {}; for (const s of spots) (woods[[s.sp, Math.round(s.x / WOOD), Math.round(s.z / WOOD)]] ??= []).push(s);
  const treeG = low ? [pineGeometry(5, 7, 1), oakGeometry(0.75)] : [pineGeometry(8, 11, 3), oakGeometry(0.36)], treeMat = swayMat(0.0121, { side: T.DoubleSide }, true); treeFar = low ? treeG : [pineGeometry(5, 7, 1), oakGeometry(0.75)]; treeNear = treeG;
  for (const l of Object.values(woods)) { const m = new T.InstancedMesh(treeG[l[0].sp], treeMat, l.length); m.castShadow = m.receiveShadow = true; scene.add(m); l.forEach((s, k) => { s.m = m; s.k = k; }); }
  stumpM = new T.InstancedMesh(new T.CylinderGeometry(0.27, 0.36, 0.45, 9), [M.bark[0], M.bark[1], M.bark[1]], spots.length); stumpM.frustumCulled = false; stumpM.receiveShadow = true; scene.add(stumpM);
  spots.forEach((s, i) => { s.i = i; drawTree(s); s.m.setColorAt(s.k, col.setRGB(s.tint * (s.sp ? 1 + s.warm * 0.5 : 1), s.tint, s.tint)); }); for (const l of Object.values(woods)) { l[0].m.computeBoundingSphere(); l[0].m.boundingSphere.radius += 9; woodland.push({ m: l[0].m, sp: l[0].sp, c: l[0].m.boundingSphere.center }); } // room for falling trees
  skip(552);
  for (let t = 0; t < 900 && W.rocks.length < 30; t++) { const a = r() * 6.3, d = 20 + r() * 75, x = Math.cos(a) * d, z = Math.sin(a) * d; if (lakeD(x, z) < 33 || (x > 0 && Math.abs(z - roadZ(x)) < 5) || spots.some(s => Math.hypot(s.x - x, s.z - z) < 2.5) || W.rocks.some(s => Math.hypot(s.x - x, s.z - z) < 6)) continue; W.rocks.push({ x, z, s: 0.9 + r() * 0.8, rot: r() * 6, left: 14, hp: 3 }); }
  while (W.rocks.length < 30) W.rocks.push({ x: 0, z: 0, s: 1, rot: 0, left: 0, hp: 3 }); beyond(W.rocks, 80, 3000, 96, 200, [[spots, 2.5], [W.rocks, 6]], (x, z) => ({ x, z, s: 0.9 + r2() * 1.1, rot: r2() * 6, left: 14, hp: 3 }));
  rockM = new T.InstancedMesh(boulderGeometry(low ? 0.3 : 0.2), new T.MeshStandardMaterial({ color: 0xa5a198, roughness: 1, vertexColors: true }), W.rocks.length); skip(378);
  for (let t = 0; t < 900 && W.bushes.length < 34; t++) { const a = r() * 6.3, d = 15 + r() * 65, x = Math.cos(a) * d, z = Math.sin(a) * d; if (lakeD(x, z) < 33 || (x > 0 && Math.abs(z - roadZ(x)) < 4) || [...spots, ...W.rocks].some(s => Math.hypot(s.x - x, s.z - z) < 2)) continue; W.bushes.push({ x, z, s: 0.8 + r() * 0.4, rot: r() * 6, full: 1, t: 0 }); }
  while (W.bushes.length < 34) W.bushes.push({ x: 0, z: 0, s: 1, rot: 0, full: 0, t: 1e9, gone: 1 }); beyond(W.bushes, 90, 3000, 82, 195, [[spots, 2], [W.rocks, 2]], (x, z) => ({ x, z, s: 0.8 + r2() * 0.4, rot: r2() * 6, full: 1, t: 0 }));
  bushM = new T.InstancedMesh(bushGeometry(low ? 0.22 : 0.165), swayMat(0.0201, { side: T.DoubleSide }, true), W.bushes.length);
  const bs = []; for (let i = 0; i < 22; i++) { const a = r() * 6.3, e = r() * 1.2; bs.push([new T.IcosahedronGeometry(0.065, 0).translate(Math.cos(a) * Math.cos(e) * 0.66, 0.45 + Math.sin(e) * 0.55, Math.sin(a) * Math.cos(e) * 0.62), () => [0.75, 0.05, 0.08]]); }
  berryM = new T.InstancedMesh(merge(bs), swayMat(0.02, { roughness: 0.4 }), W.bushes.length);
  for (const m of [rockM, bushM, berryM]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  W.rocks.forEach((s, i) => { s.i = i; drawRock(s); }); W.bushes.forEach((s, i) => { s.i = i; drawBush(s); });
  // grass and flowers
  const v = [], c = [], nn = []; for (let i = 0; i < 6; i++) { const a = i * 1.1, x = Math.cos(a) * 0.13, z = Math.sin(a) * 0.13, w = 0.035, h = 0.26 + (i % 3) * 0.09; v.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x * 2.1, h, z * 2.1); c.push(0.55, 0.6, 0.5, 0.55, 0.6, 0.5, 1.15, 1.15, 1); nn.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(v, 3)); gg.setAttribute('color', new T.Float32BufferAttribute(c, 3)); gg.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
  const n = low ? 21000 : 72000, gm = swayMat(0.16, { side: T.DoubleSide }, true), tiles = {};
  for (let i = 0; i < n; i++) {
    const a = r2() * 6.283, d = 6 + Math.sqrt(r2()) * 184, x = Math.cos(a) * d, z = Math.sin(a) * d; if (heightAt(x, z) < WATER + 0.9 || (x > 2 && Math.abs(z - roadZ(x)) < 1.8) || Math.hypot(x - 3, z) < 7.5) continue;
    (tiles[[Math.round(x / TILE), Math.round(z / TILE)]] ??= []).push([x, z, r2() * 6, 0.7 + r2() * 0.9]);
  }
  for (const [key, at] of Object.entries(tiles)) {
    const [a, b] = key.split(',').map(Number), m = new T.InstancedMesh(gg, gm, at.length); m.receiveShadow = true;
    at.forEach(([x, z, ry, k], i) => { const f = r2(); m.setMatrixAt(i, mat4(m4, x, heightAt(x, z), z, 0, ry, 0, k, k, k)); m.setColorAt(i, f < 0.012 ? col.setRGB(1.2, 0.9, 0.2) : f < 0.022 ? col.setRGB(1.1, 1.1, 1.15) : col.setRGB(0.3 + r2() * 0.12, 0.46 + r2() * 0.12, 0.13)); });
    m.computeBoundingSphere(); m.boundingSphere.radius += 2; scene.add(m); grass.push({ x: a * TILE, z: b * TILE, at, m });
  }
}
let treeNear, treeFar; const woodland = [];
export function nearWoods(x, z) { for (const w of woodland) { const d = Math.hypot(Math.max(0, Math.abs(w.c.x - x) - WOOD / 2), Math.max(0, Math.abs(w.c.z - z) - WOOD / 2)), g = (d < 20 ? treeNear : treeFar)[w.sp]; if (w.m.geometry !== g) { const s = w.m.boundingSphere; w.m.geometry = g; w.m.boundingSphere = s; } } } // full detail only where you can see it
const q = new T.Quaternion(), q2 = new T.Quaternion(), ax = new T.Vector3(), UP = new T.Vector3(0, 1, 0), p3 = new T.Vector3(), s3 = new T.Vector3();
export function drawTree(t) {
  const k = t.state === 2 ? 0 : t.state === 3 ? t.s * clamp(t.t, 0.05, 1) : t.s;
  q.setFromAxisAngle(ax.set(Math.cos(t.dir), 0, -Math.sin(t.dir)), t.fall).multiply(q2.setFromAxisAngle(UP, t.rot));
  t.m.setMatrixAt(t.k, m4.compose(p3.set(t.x, t.y - 0.05, t.z), q, s3.set(k, k, k))); t.m.instanceMatrix.needsUpdate = true;
  const st = t.state === 1 || (t.state === 2 && !t.gone) ? 1 : 0; stumpM.setMatrixAt(t.i, mat4(m4, t.x, t.y + 0.15, t.z, 0, t.rot, 0, st, st, st)); stumpM.instanceMatrix.needsUpdate = true;
}
export function drawRock(s) { const k = s.left > 0 ? s.s * (0.45 + 0.55 * s.left / 14) : 0; rockM.setMatrixAt(s.i, mat4(m4, s.x, heightAt(s.x, s.z) + k * 0.25, s.z, 0, s.rot, 0, k * 1.2, k, k)); rockM.instanceMatrix.needsUpdate = true; }
export function drawBush(s) { const k = s.gone ? 0 : s.s; mat4(m4, s.x, heightAt(s.x, s.z), s.z, 0, s.rot, 0, k, k, k); bushM.setMatrixAt(s.i, m4); if (!s.full) m4.makeScale(0, 0, 0); berryM.setMatrixAt(s.i, m4); bushM.instanceMatrix.needsUpdate = berryM.instanceMatrix.needsUpdate = true; }

const sunDir = new T.Vector3(), skyU = { sun: { value: sunDir }, top: { value: new T.Color() }, hor: { value: new T.Color() }, nt: { value: 0 }, uT: { value: 0 } };
let sun, hemi, fog;
function initSky(scene) {
  sky = new T.Mesh(new T.SphereGeometry(600, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun,top,hor;uniform float nt,uT;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=max(dot(v,sun),0.);
c+=vec3(1.,.75,.45)*(pow(s,900.)*4.+pow(s,24.)*.28)*(1.-nt);float m=max(dot(v,-sun),0.);c+=vec3(.8,.88,1.)*(smoothstep(.9993,.9996,m)+pow(m,300.)*.2)*nt;
vec2 p=v.xz/(y+.14)*1.3+uT*.006;float k=n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*9.)*.08;k=smoothstep(.5,.78,k)*smoothstep(.02,.2,y);c=mix(c,mix(hor*1.12+.1,vec3(.07,.09,.15),nt),k*.85);
vec2 g=floor(v.xz/(v.y+1.2)*170.);c+=step(.9965,h(g))*nt*(1.-k)*smoothstep(.02,.3,y)*h(g+3.);gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  sun = new T.DirectionalLight(0xffffff, 3); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 }); sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0004; scene.add(sun, sun.target);
  hemi = new T.HemisphereLight(0xffffff, 0x7a6a45, 1); scene.add(hemi); fog = scene.fog = new T.Fog(0xffffff, 55, 400);
}
export function setShadow(size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
const DEEP = new T.Color(0.05, 0.055, 0.075), C = (r, g, b) => new T.Color(r, g, b), dayT = C(0.13, 0.34, 0.72), dayH = C(0.62, 0.76, 0.86), duskT = C(0.16, 0.2, 0.42), duskH = C(1, 0.56, 0.3), nT = C(0.008, 0.014, 0.045), nH = C(0.035, 0.055, 0.12);
export function updateSky(hour, eye, time) {
  const a = (hour - 6) / 12 * Math.PI; sunDir.set(Math.cos(a) * 0.85, Math.sin(a), 0.42).normalize();
  const up = sunDir.y, day = smooth(-0.02, 0.35, up), nt = smooth(0.02, -0.2, up);
  skyU.top.value.copy(duskT).lerp(dayT, day).lerp(nT, nt); skyU.hor.value.copy(duskH).lerp(dayH, day).lerp(nH, nt); skyU.nt.value = nt; skyU.uT.value = time; waterT.value = time;
  for (const t of grass) t.m.visible = Math.hypot(t.x - eye.x, t.z - eye.z) < 88; sky.position.copy(eye); fog.color.copy(skyU.hor.value);
  const moon = up < -0.04, dir = moon ? sunDir.clone().negate() : sunDir;
  sun.color.copy(moon ? C(0.5, 0.65, 1) : C(1, 0.62, 0.34).lerp(C(1, 0.94, 0.82), day)); sun.intensity = moon ? 0.75 * smooth(-0.04, -0.25, up) : 3.6 * smooth(-0.04, 0.2, up);
  const g = 4; sun.target.position.set(Math.round(eye.x / g) * g, eye.y - 1.6, Math.round(eye.z / g) * g); sun.position.copy(sun.target.position).addScaledVector(dir, 90);
  hemi.color.copy(skyU.hor.value).lerp(skyU.top.value, 0.35); hemi.intensity = lerp(1.9, 3.6, nt);
  const k = W.cave; if (k > 0) { sun.intensity *= 1 - k; hemi.intensity = lerp(hemi.intensity, 0.62, k); hemi.color.lerp(DEEP, k); fog.color.lerp(DEEP, k * 0.97); fog.near = lerp(55, 7, k); fog.far = lerp(400, 62, k); } else { fog.near = 55; fog.far = 400; } return nt;
}
