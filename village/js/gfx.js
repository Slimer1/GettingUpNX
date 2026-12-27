// Textures drawn in code, materials, and pools that draw thousands of boxes in a few calls.
import * as T from '../lib/three.module.min.js';
import { rng, lerp } from './util.js';

function canvas(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, rng(size * 7 + draw.toString().length));
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const shade = (r, g, b, k) => `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`;
function speckle(g, s, r, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; const k = 1 + r() * 3; g.fillRect(r() * s, r() * s, k, k); } }
const wood = (R, G, B, dark) => (g, s, r) => {
  g.fillStyle = shade(R, G, B, 1); g.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) {
    const y = r() * s, a = r() * 6; g.strokeStyle = `rgba(${dark},${0.08 + r() * 0.22})`; g.lineWidth = 0.6 + r() * 2;
    g.beginPath(); for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x / s * Math.PI * 2 + a) * 3); g.stroke();
  }
  for (let i = 0; i < 4; i++) { const x = r() * s, y = r() * s; for (let k = 5; k > 0; k--) { g.strokeStyle = `rgba(${dark},.35)`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, k * 2.6, k * 1.3, 0, 0, 7); g.stroke(); } }
};
const courses = (R, G, B, rows, cols, gap, vary, mortar) => (g, s, r) => {
  g.fillStyle = mortar; g.fillRect(0, 0, s, s); const h = s / rows, w = s / cols;
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
    const x = (i + (j % 2) * 0.5) * w, k = 1 - vary / 2 + ((i + cols) % cols * 37 + j * 53) % 17 / 17 * vary;
    for (const o of [0, s]) { g.fillStyle = shade(R, G, B, k); g.beginPath(); g.roundRect(x + gap + o, j * h + gap, w - gap * 2, h - gap * 2, gap * 1.5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + gap * 2 + o, j * h + gap, w - gap * 4, 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + gap * 2 + o, (j + 1) * h - gap - 3, w - gap * 4, 3); }
  }
  speckle(g, s, r, 1500, 0.06);
};
const flat = (R, G, B, a) => (g, s, r) => { g.fillStyle = shade(R, G, B, 1); g.fillRect(0, 0, s, s); speckle(g, s, r, 3000, a); };

export const night = { value: 0 }; // 0 by day, 1 at night: lights windows and lanterns
// Takes the hard edge off every box: the corners are pulled in by the same few centimetres whatever the box's size, and the light rolls round them.
const bevelCode = k => !quality.fine ? '#include <begin_vertex>' : `#include <begin_vertex>
{ mat4 bm=modelMatrix;
#ifdef USE_INSTANCING
bm=instanceMatrix;
#endif
vec3 bs=max(vec3(length(bm[0].xyz),length(bm[1].xyz),length(bm[2].xyz)),vec3(1e-4)); float bv=min(${k.toFixed(4)},.3*min(bs.x,min(bs.y,bs.z)));
transformed-=(1.-abs(normal))*sign(position)*bv/bs; }`;
export const quality = { fine: true };
function bevelMat(k, opts) { const m = new T.MeshStandardMaterial(opts); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', bevelCode(k)); }; m.customProgramCacheKey = () => 'b' + k; return m; }
function boxMat(map, K, opts = {}, offset = 1, bevel = 0.02, bump = 0) {
  const m = new T.MeshStandardMaterial({ map, roughness: 0.9, ...(bump && quality.fine ? { bumpMap: map, bumpScale: bump } : {}), ...opts });
  m.onBeforeCompile = s => {
    s.vertexShader = (bevel ? s.vertexShader.replace('#include <begin_vertex>', bevelCode(bevel)) : s.vertexShader).replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
{ vec3 sc=vec3(1.),of=vec3(0.);
#ifdef USE_INSTANCING
sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); of=instanceMatrix[3].xyz;
#endif
vec3 an=abs(normal); vec2 p=an.x>.5?position.zy*sc.zy:an.y>.5?position.xz*sc.xz:position.xy*sc.xy;
vMapUv=p*vec2(${K[0].toFixed(3)},${K[1].toFixed(3)})+${offset.toFixed(1)}*fract(vec2(of.x*1.7+of.y*3.1,of.z*2.3+of.y*5.7));
#ifdef USE_BUMPMAP
vBumpMapUv=vMapUv;
#endif
}
#endif`);
  };
  m.customProgramCacheKey = () => K.join() + offset + 'b' + bevel;
  return m;
}
function glowMat(base, emissive, k) {
  const m = new T.MeshStandardMaterial({ color: base, emissive, roughness: 0.25 });
  m.onBeforeCompile = s => { s.uniforms.uN = night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uN;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance*=${k};`); };
  m.customProgramCacheKey = () => 'g' + k; return m;
}
export const M = {};
export const boxGeo = (() => { // a box with a strip along every edge and a triangle on every corner; they have no width until bevelled
  const g = new T.BoxGeometry(1, 1, 1), p = g.attributes.position, n = g.attributes.normal, ix = [...g.index.array], at = {}, V = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)];
  for (let i = 0; i < 24; i++) (at[V(p, i).join()] ??= []).push(i);
  const face = (i, j) => V(n, i).join() === V(n, j).join(), add = (a, b, c) => { const [A, B, C] = [a, b, c].map(i => new T.Vector3(...V(p, i)).multiplyScalar(0.8).add(new T.Vector3(...V(n, i)).multiplyScalar(0.1))); const o = B.clone().sub(A).cross(C.clone().sub(A)).dot(A.clone().add(B).add(C)); ix.push(a, ...(o > 0 ? [b, c] : [c, b])); };
  const cs = Object.values(at); for (const c of cs) add(...c);
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { const A = V(p, cs[i][0]), B = V(p, cs[j][0]); if (A.filter((v, k) => v !== B[k]).length !== 1) continue; const s = cs[i].map(a => [a, cs[j].find(b => face(a, b))]).filter(q => q[1] !== undefined); add(s[0][0], s[0][1], s[1][0]); add(s[1][0], s[0][1], s[1][1]); }
  g.setIndex(ix); return g;
})();
export const logGeo = new T.CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2);
export function initMaterials() {
  if (!quality.fine) boxGeo.setDrawRange(0, 36); // phones get plain boxes: a quarter of the triangles
  const bark = canvas(128, (g, s, r) => { g.fillStyle = '#6d4c33'; g.fillRect(0, 0, s, s); for (let i = 0; i < 130; i++) { g.fillStyle = r() < 0.6 ? 'rgba(35,20,10,.4)' : 'rgba(190,150,110,.22)'; const y = r() * s; g.fillRect(r() * s, y, 2 + r() * 4, 12 + r() * 36); } });
  const rings = canvas(128, (g, s) => { g.fillStyle = '#d9b27c'; g.fillRect(0, 0, s, s); for (let k = 9; k > 0; k--) { g.strokeStyle = 'rgba(120,70,30,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(s / 2, s / 2, k * 6.4, 0, 7); g.stroke(); } });
  const endMat = new T.MeshStandardMaterial({ map: rings, roughness: 0.9 });
  M.bark = [new T.MeshStandardMaterial({ map: bark, roughness: 1 }), endMat, endMat];
  M.plank = boxMat(canvas(256, wood(206, 160, 102, '96,52,20')), [0.5, 1.6], {}, 1, 0.018, 1.2);
  M.shingle = boxMat(canvas(256, (g, s, r) => { wood(128, 92, 66, '40,20,10')(g, s, r); g.fillStyle = 'rgba(25,12,5,.6)'; for (let i = 0; i < 10; i++) g.fillRect(i * s / 10 + r() * 6, 0, 2.5, s); }), [0.35, 1], {}, 1, 0.025, 2.5);
  M.stone = boxMat(canvas(512, courses(186, 178, 162, 5, 4, 5, 0.34, '#8d8576')), [0.48, 0.48], {}, 0, 0.035, 3);
  M.brick = boxMat(canvas(512, courses(196, 104, 74, 8, 4, 3, 0.3, '#cdbfae')), [0.962, 0.962], {}, 0, 0.015, 2);
  M.tile = boxMat(canvas(256, courses(176, 82, 58, 4, 6, 2, 0.3, '#6a2c1e')), [0.7, 1.4], {}, 1, 0.03, 2.5);
  M.plaster = boxMat(canvas(128, flat(238, 226, 200, 0.05)), [0.5, 0.5]);
  M.rock = boxMat(canvas(128, flat(150, 146, 138, 0.14)), [0.4, 0.4], { flatShading: true }, 1, 0);
  M.soil = boxMat(canvas(128, flat(104, 72, 48, 0.12)), [0.5, 0.5], {}, 1, 0.12, 2);
  M.cloth = bevelMat(0.045, { color: 0xf3ead8, roughness: 1 });
  M.leaf = new T.MeshStandardMaterial({ roughness: 1, flatShading: true });
  M.metal = bevelMat(0.012, { color: 0x8b939c, roughness: 0.45, metalness: 0.1 });
  M.water = new T.MeshStandardMaterial({ color: 0x3b7f94, roughness: 0.15 });
  M.glass = glowMat(0x9cc4cf, 0xffb352, '(uN*1.5)'); M.glass.transparent = true; M.glass.opacity = 0.6;
  M.glow = glowMat(0xffdf9a, 0xffb04a, '(.35+uN*3.)');
}
export const groundTex = () => canvas(256, (g, s, r) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5200; i++) { const k = 175 + r() * 80 | 0; g.fillStyle = `rgba(${k},${k},${k - 14},.55)`; g.fillRect(r() * s, r() * s, 1 + r() * 2, 2 + r() * 5); } });

// Keeps every instance until it is removed: finished building pieces.
export class Pool {
  constructor(scene, geo, mat, cap) {
    this.m = new T.InstancedMesh(geo, mat, cap); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; this.free = []; this.cap = cap; scene.add(this.m);
    this.m.setColorAt(0, new T.Color(1, 1, 1));
  }
  add(mat, col) { const i = this.free.length ? this.free.pop() : this.m.count < this.cap ? this.m.count++ : -1; if (i < 0) return i; this.set(i, mat); this.m.setColorAt(i, col); this.m.instanceColor.needsUpdate = true; return i; }
  set(i, mat) { this.m.setMatrixAt(i, mat); this.m.instanceMatrix.needsUpdate = true; }
  remove(i) { if (i < 0) return; this.m.setMatrixAt(i, ZERO); this.m.instanceMatrix.needsUpdate = true; this.free.push(i); }
}
const ZERO = new T.Matrix4().makeScale(0, 0, 0);
// Filled again every frame: people, carried goods, piles, chips, ghosts.
export class Imm {
  constructor(scene, geo, mat, cap, shadow = true) { this.m = new T.InstancedMesh(geo, mat, cap); this.m.frustumCulled = false; this.m.castShadow = shadow; this.m.receiveShadow = shadow; this.cap = cap; this.n = 0; this.m.setColorAt(0, new T.Color(1, 1, 1)); this.m.count = 0; scene.add(this.m); }
  push(mat, col) { if (this.n >= this.cap) return; this.m.setMatrixAt(this.n, mat); this.m.setColorAt(this.n++, col); }
  end() { this.m.count = this.n; if (this.n) this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true; this.n = 0; }
}
const _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
export function mat4(out, x, y, z, rx, ry, rz, sx, sy, sz) { return out.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); }
export function merge(list) { // [geometry, colour(x,y,z)->[r,g,b]]
  const pos = [], nor = [], col = [];
  for (let [g, c] of list) {
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(...c(p[i], p[i + 1], p[i + 2])); }
  }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return o;
}
export const wind = { value: 0 };
export function swayMat(k, opts, lit) { // lit: blades of grass take their light from above on both faces
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...opts });
  m.onBeforeCompile = s => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{ float ph=instanceMatrix[3].x*.31+instanceMatrix[3].z*.27; float b=max(position.y,0.)*${k.toFixed(4)}; transformed.x+=sin(uT*1.3+ph)*b; transformed.z+=cos(uT*1.05+ph*1.7)*b; }
#endif`); if (lit) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);'); };
  m.customProgramCacheKey = () => 's' + k; return m;
}
export { T, lerp };
