// Every model in the game, built from simple shapes with the colours baked in.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
export const glassMat = new THREE.MeshLambertMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.28, depthWrite: false });

const tmpC = new THREE.Color(), tmpE = new THREE.Euler();
// Collects shapes and joins them into one mesh, so a model costs one draw call.
export class Kit {
  constructor() { this.parts = []; this.glow = []; }
  put(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = false) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tmpE.set(rx, ry, rz)).setPosition(x, y, z));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    tmpC.set(color);
    for (let i = 0; i < n; i++) c.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    (glow ? this.glow : this.parts).push(g);
    return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.put(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(r1, r2, h, color, x, y, z, seg = 10, rx, ry, rz) { return this.put(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, ry, rz); }
  ball(r, color, x, y, z, d = 1, sx = 1, sy = 1, sz = 1) { return this.put(new THREE.IcosahedronGeometry(r, d).scale(sx, sy, sz), color, x, y, z); }
  ring(r, t, color, x, y, z, rx, ry, rz, glow) { return this.put(new THREE.TorusGeometry(r, t, 6, 20), color, x, y, z, rx, ry, rz, glow); }
  lit(geo, color, x, y, z, rx, ry, rz) { return this.put(geo, color, x, y, z, rx, ry, rz, true); }
  geo() { return mergeGeometries(this.parts); }
  mesh(shadow = true) {
    const g = new THREE.Group();
    if (this.parts.length) { const m = new THREE.Mesh(mergeGeometries(this.parts), flatMat); m.castShadow = m.receiveShadow = shadow; g.add(m); }
    if (this.glow.length) g.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat));
    return g;
  }
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);

export function farmer() {
  const g = new THREE.Group(), skin = '#d99a6c', shirt = '#d8483c', denim = '#3f6aa8', boot = '#5a3b28', straw = '#f0cf72';
  const body = new Kit().box(0.36, 0.3, 0.24, denim, 0, 0.42, 0).box(0.37, 0.16, 0.25, shirt, 0, 0.62, 0)
    .box(0.06, 0.18, 0.02, denim, -0.1, 0.62, 0.13).box(0.06, 0.18, 0.02, denim, 0.1, 0.62, 0.13).box(0.05, 0.05, 0.02, '#f2d15c', -0.1, 0.57, 0.145).box(0.05, 0.05, 0.02, '#f2d15c', 0.1, 0.57, 0.145).mesh();
  const head = new Kit().box(0.28, 0.24, 0.25, skin, 0, 0.12, 0).box(0.07, 0.07, 0.07, '#c98558', 0, 0.09, 0.15)
    .box(0.04, 0.05, 0.02, '#2a1c18', -0.07, 0.15, 0.13).box(0.04, 0.05, 0.02, '#2a1c18', 0.07, 0.15, 0.13)
    .cyl(0.36, 0.38, 0.035, straw, 0, 0.25, 0, 14).cyl(0.16, 0.2, 0.15, straw, 0, 0.33, 0, 12).cyl(0.205, 0.205, 0.05, '#d8483c', 0, 0.285, 0, 12).mesh();
  head.position.y = 0.7;
  const limb = (w, h, c1, c2, x, y) => { const p = new THREE.Group(); p.add(new Kit().box(w, h, w, c1, 0, -h / 2, 0).box(w * 1.08, h * 0.35, w * 1.25, c2, 0, -h * 0.9, w * 0.08).mesh()); p.position.set(x, y, 0); g.add(p); return p; };
  const legL = limb(0.14, 0.28, denim, boot, -0.1, 0.32), legR = limb(0.14, 0.28, denim, boot, 0.1, 0.32);
  const armL = limb(0.11, 0.3, shirt, skin, -0.24, 0.67), armR = limb(0.11, 0.3, shirt, skin, 0.24, 0.67);
  const tool = new THREE.Group(); tool.position.set(0, -0.3, 0.05); armR.add(tool);
  const pack = new Kit().box(0.3, 0.32, 0.16, '#8a5a34', 0, 0.55, -0.2).box(0.32, 0.06, 0.18, '#6b4225', 0, 0.66, -0.2).mesh();
  const lamp = new Kit().lit(ico(0.05), '#fff0b0', 0, 0.6, 0.16).mesh(false);
  const suit = new THREE.Group(); suit.visible = false;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), glassMat); dome.position.y = 0.92;
  suit.add(dome, new Kit().ring(0.27, 0.04, '#e6e9ee', 0, 0.69, 0, Math.PI / 2).cyl(0.08, 0.08, 0.36, '#e6e9ee', -0.09, 0.55, -0.32, 8).cyl(0.08, 0.08, 0.36, '#e6e9ee', 0.09, 0.55, -0.32, 8).mesh());
  g.add(body, head, pack, lamp, suit);
  const setTool = (tier, laser) => {
    tool.clear();
    const metal = ['#8d8d92', '#e8894f', '#9db3c0', '#9cc4ec', '#7fd8ff'][tier], k = new Kit();
    if (laser || tier >= 3) k.box(0.1, 0.12, 0.34, '#39424e', 0, 0, 0.16).cyl(0.01, 0.075, 0.2, metal, 0, 0, 0.42, 8, Math.PI / 2);
    else { k.cyl(0.022, 0.022, 0.62, '#9a6b3d', 0, 0, 0.18, 6, Math.PI / 2); if (tier) k.box(0.05, 0.42, 0.06, metal, 0, 0, 0.47).box(0.045, 0.1, 0.05, metal, 0, 0.22, 0.43, 0.6).box(0.045, 0.1, 0.05, metal, 0, -0.22, 0.43, -0.6); else k.box(0.16, 0.2, 0.03, metal, 0, -0.08, 0.48, 0.2); }
    tool.add(k.mesh());
  };
  setTool(0);
  let ph = 0;
  g.userData = {
    setTool, setSuit: (v) => { suit.visible = v; },
    // walk 0..1, act: swinging the tool, climb: hand over hand
    anim(dt, { walk = 0, act = false, climb = false, air = false, aim = 0 }) {
      ph += dt * (4 + 9 * walk);
      const s = Math.sin(ph) * walk;
      const e = Math.min(1, dt * 14), to = (o, v) => { o.rotation.x += (v - o.rotation.x) * e; };
      if (climb) { const c = Math.sin(ph * 0.9) * 0.7 * walk; to(armL, -2.5 + c); to(armR, -2.5 - c); to(legL, -0.5 - c); to(legR, -0.5 + c); }
      else { to(legL, air ? 0.4 : s * 0.9); to(legR, air ? -0.5 : -s * 0.9); to(armL, air ? -1.8 : -s * 0.8); if (!act) to(armR, air ? -1.6 : s * 0.8 - 0.2); }
      if (act) armR.rotation.x = -1.3 - aim + Math.sin(performance.now() / 55) * 0.55;
      body.position.y = Math.abs(Math.cos(ph)) * 0.03 * walk; head.position.y = 0.7 + body.position.y;
    },
  };
  return g;
}

export function oolu() {
  const g = new THREE.Group();
  const k = new Kit().ball(0.42, '#4fc9b0', 0, 0.55, 0, 2, 0.85, 1.15, 0.8).ball(0.36, '#6fe0c4', 0, 1.22, 0, 2, 1.1, 0.95, 0.95)
    .cyl(0.12, 0.16, 0.25, '#4fc9b0', 0, 0.95, 0, 8);
  for (const [x, y, r] of [[-0.17, 1.25, 0.1], [0.17, 1.25, 0.1], [0, 1.42, 0.075]]) k.ball(r, '#16232a', x, y, 0.29, 2).lit(ico(r * 0.3, 1), '#ffffff', x + 0.03, y + 0.04, 0.29 + r * 0.85);
  k.box(0.14, 0.025, 0.03, '#2b7f74', 0, 1.08, 0.33);
  for (const x of [-1, 1]) k.cyl(0.05, 0.04, 0.6, '#3bab97', x * 0.42, 0.6, 0.06, 6, 0.1, 0, x * 0.35).ball(0.075, '#6fe0c4', x * 0.53, 0.32, 0.08).ball(0.13, '#3bab97', x * 0.17, 0.07, 0.05, 1, 1, 0.6, 1.4);
  g.add(k.mesh());
  const sprout = new Kit().cyl(0.025, 0.035, 0.3, '#5fa83a', 0, 0.15, 0, 6).ball(0.17, '#8fd64a', 0.16, 0.32, 0, 1, 1.2, 0.25, 0.6).ball(0.17, '#74c23c', -0.16, 0.36, 0, 1, 1.2, 0.25, 0.6).mesh();
  sprout.position.y = 1.52; g.add(sprout);
  g.userData.anim = (t) => { sprout.rotation.z = Math.sin(t * 2) * 0.15; g.scale.y = 1 + Math.sin(t * 3) * 0.015; };
  return g;
}

export function saucer() {
  const g = new THREE.Group();
  const prof = [[0, -0.5], [1.1, -0.45], [2.6, 0], [2.7, 0.12], [1.5, 0.45], [0, 0.5]].map((p) => new THREE.Vector2(...p));
  const k = new Kit().put(new THREE.LatheGeometry(prof, 24), '#b9a4e8').ring(2.65, 0.09, '#ffe9a0', 0, 0.06, 0, Math.PI / 2, 0, 0, true);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.lit(ico(0.13), i % 2 ? '#7dffda' : '#ffd23f', Math.cos(a) * 1.8, -0.28, Math.sin(a) * 1.8); }
  g.add(k.mesh());
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 10, 0, 7, 0, Math.PI / 2), glassMat); dome.position.y = 0.42; g.add(dome);
  return g;
}

// The ship stands nose up (+y). It really is a grain silo, and grows a ring or two with each tier.
export function ship(tier) {
  const g = new THREE.Group(), k = new Kit(), pale = tier === 3 ? '#e9e2f7' : tier === 2 ? '#dfeef2' : '#cfd4d6', red = '#c93c34';
  for (let i = 0; i < 6; i++) k.cyl(1, 1, 0.5, i % 2 ? pale : '#b3babf', 0, 1.35 + i * 0.5, 0, 16).cyl(1.04, 1.04, 0.07, '#8b959b', 0, 1.1 + i * 0.5, 0, 16);
  k.cyl(0.12, 1.08, 1.3, red, 0, 4.75, 0, 16).ball(0.16, '#ffd23f', 0, 5.45, 0).box(0.7, 1.15, 0.1, '#7a4a2c', 0, 1.75, 0.98).box(0.08, 0.08, 0.06, '#ffd23f', 0.22, 1.75, 1.05)
    .ring(0.3, 0.07, '#7a4a2c', 0, 3.4, 1.0).lit(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 14), '#ffe9a0', 0, 3.4, 1, Math.PI / 2)
    .cyl(0.55, 0.85, 0.6, '#4a4f57', 0, 0.75, 0, 14);
  if (tier) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; k.box(0.12, 1.3, 1.1, red, Math.sin(a) * 1.3, 0.95, Math.cos(a) * 1.3, 0.35, a, 0).box(0.16, 0.12, 0.5, '#4a4f57', Math.sin(a) * 1.65, 0.12, Math.cos(a) * 1.65, 0, a, 0); }
  else k.box(0.12, 1.1, 0.12, '#7a5a3c', 0.7, 0.5, 0.7).box(0.12, 1.1, 0.12, '#7a5a3c', -0.7, 0.5, 0.7).box(0.12, 1.1, 0.12, '#7a5a3c', 0.7, 0.5, -0.7).box(0.12, 1.1, 0.12, '#7a5a3c', -0.7, 0.5, -0.7);
  g.add(k.mesh());
  const rings = [];
  if (tier >= 2) { const r = new Kit().ring(1.75, 0.13, '#56707f', 0, 0, 0, Math.PI / 2).ring(1.75, 0.07, '#7fd8ff', 0, 0.12, 0, Math.PI / 2, 0, 0, true).box(1.5, 0.1, 0.16, '#56707f', 1.1, 0, 0).box(1.5, 0.1, 0.16, '#56707f', -1.1, 0, 0).mesh(); r.position.y = 2.1; rings.push(r); g.add(r); }
  if (tier >= 3) { const r = new Kit().ring(2.7, 0.18, '#6b4d8f', 0, 0, 0, Math.PI / 2).ring(2.7, 0.09, '#ff7be0', 0, 0.16, 0, Math.PI / 2, 0, 0, true).box(0.16, 0.12, 5.2, '#6b4d8f', 0, 0, 0).mesh(); r.position.y = 3; rings.push(r); g.add(r); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3, 12, 1, true).rotateX(Math.PI).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: tier >= 3 ? '#ff9ae8' : tier === 2 ? '#9fe6ff' : '#ffc04a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  flame.position.y = 0.5; flame.visible = false; g.add(flame);
  g.userData = { flame, anim(t, burn) { rings.forEach((r, i) => { r.rotation.y = t * (i ? -0.9 : 0.6); }); flame.visible = burn > 0; flame.scale.set(1, burn * (0.85 + Math.sin(t * 47) * 0.15), 1); } };
  return g;
}

const wheatGeo = (n, w, d, h) => {
  const k = new Kit();
  for (let i = 0; i < n; i++) { const x = (i % 9) / 8 * w - w / 2 + (Math.random() - 0.5) * 0.12, z = Math.floor(i / 9) * (d / Math.ceil(n / 9)) - d / 2 + (Math.random() - 0.5) * 0.1, y = h * (0.8 + Math.random() * 0.3); k.box(0.03, y, 0.03, '#c79a35', x, y / 2, z).box(0.085, y * 0.32, 0.085, '#f2c14e', x, y, z, 0.1, Math.random() * 3, 0.1); }
  return k;
};
export const wheatPatch = (n = 45, w = 2.6, d = 1.6, h = 0.75) => wheatGeo(n, w, d, h).mesh();

// Each machine: a group with anim(t, running)
export const machineModels = {
  field() {
    const g = new THREE.Group(), k = new Kit();
    for (let i = 0; i < 5; i++) k.box(3, 0.12, 0.26, i % 2 ? '#6b432b' : '#5a3824', 0, 0.05, -0.8 + i * 0.4);
    k.box(0.08, 0.7, 0.08, '#8a6238', -1.5, 0.35, 1).box(0.08, 0.7, 0.08, '#8a6238', 1.5, 0.35, 1);
    const w = wheatPatch(); g.add(k.mesh(), w);
    g.userData.anim = (t, on, m) => { w.scale.y = 0.35 + 0.65 * (m ? m.t / 5 : 1); w.rotation.z = Math.sin(t * 1.3) * 0.03; };
    return g;
  },
  smelter() {
    const g = new THREE.Group(), k = new Kit();
    for (let y = 0; y < 5; y++) k.box(2.1 - y * 0.12, 0.32, 1.7 - y * 0.1, y % 2 ? '#a8503a' : '#944231', 0, 0.16 + y * 0.32, 0);
    k.cyl(0.24, 0.32, 1.5, '#7c3a2c', 0.45, 2.2, -0.2, 8).cyl(0.31, 0.31, 0.15, '#5a2a20', 0.45, 2.95, -0.2, 8).box(0.95, 0.75, 0.1, '#3a2a28', -0.2, 0.55, 0.85).box(0.7, 0.18, 0.5, '#6b6f78', -0.2, 0.12, 1.1);
    const fire = new Kit().lit(box(0.7, 0.5, 0.06), '#ff8a2a', -0.2, 0.52, 0.9).lit(box(0.4, 0.3, 0.06), '#ffe27a', -0.2, 0.45, 0.92).mesh(false);
    g.add(k.mesh(), fire); g.userData.smoke = [0.45, 3.1, -0.2];
    g.userData.anim = (t, on) => { fire.visible = on; fire.scale.y = 0.92 + Math.sin(t * 13) * 0.08; };
    return g;
  },
  lab() {
    const g = new THREE.Group(), k = new Kit();
    k.box(2.3, 0.55, 1.7, '#7a9a86', 0, 0.28, 0).box(2.4, 0.1, 1.8, '#f0ead8', 0, 0.58, 0);
    for (const x of [-1.1, 0, 1.1]) k.box(0.07, 1.1, 0.07, '#f0ead8', x, 1.1, 0.8).box(0.07, 1.1, 0.07, '#f0ead8', x, 1.1, -0.8).box(0.07, 0.07, 1.05, '#f0ead8', x, 1.95, 0.42, 0.75).box(0.07, 0.07, 1.05, '#f0ead8', x, 1.95, -0.42, -0.75);
    k.box(2.3, 0.08, 0.08, '#f0ead8', 0, 2.28, 0).ball(0.22, '#6fbf4a', -0.6, 0.85, 0.2).cyl(0.14, 0.1, 0.18, '#c9683f', -0.6, 0.68, 0.2, 8);
    const flask = new Kit().lit(ico(0.2, 1), '#7dffb0', 0.3, 0.88, 0.2).lit(ico(0.14, 1), '#ff8ad6', 0.72, 0.8, 0.3).mesh(false);
    const scope = new Kit().cyl(0.09, 0.13, 0.9, '#c99a3c', 0, 0.2, 0, 8, 0, 0, -0.9).mesh(); scope.position.set(0.7, 2.4, 0);
    const glass = new THREE.Mesh(box(2.2, 1.1, 1.6), glassMat); glass.position.y = 1.15;
    g.add(k.mesh(), flask, scope, glass);
    g.userData.anim = (t, on) => { flask.position.y = on ? Math.abs(Math.sin(t * 5)) * 0.07 : 0; if (on) scope.rotation.y = Math.sin(t * 0.5); };
    return g;
  },
  drill() {
    const g = new THREE.Group(), k = new Kit();
    for (const [x, z] of [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]]) k.box(0.12, 3.1, 0.12, '#d9a62e', x * 0.6, 1.5, z * 0.6, z * 0.28, 0, x * 0.2);
    for (const y of [0.8, 1.7, 2.5]) { const w = 1.75 - y * 0.42; k.box(w, 0.08, 0.08, '#b5861f', 0, y, w * 0.38).box(w, 0.08, 0.08, '#b5861f', 0, y, -w * 0.38); }
    k.box(0.6, 0.35, 0.6, '#4a4f57', 0, 3.05, 0).box(0.9, 0.7, 0.6, '#4d7a5c', 1.25, 0.35, -0.3).cyl(0.07, 0.07, 0.5, '#33383e', 1.5, 0.9, -0.3, 6).box(1.2, 0.12, 1.1, '#6b5040', 0, 0.06, 0);
    const rod = new Kit().cyl(0.1, 0.1, 2.1, '#9aa7b0', 0, 1.2, 0, 8).cyl(0.26, 0.02, 0.5, '#7b8790', 0, 0.2, 0, 8).box(0.36, 0.2, 0.36, '#c93c34', 0, 2, 0).mesh();
    g.add(k.mesh(), rod); g.userData.smoke = [1.5, 1.2, -0.3];
    g.userData.anim = (t, on) => { if (on) { rod.rotation.y = t * 9; rod.position.y = Math.sin(t * 3) * 0.3; } };
    return g;
  },
  workshop() {
    const g = new THREE.Group(), k = new Kit();
    k.box(2.6, 0.12, 1.8, '#6b5040', 0, 0.06, 0).box(2.4, 1.6, 0.1, '#4f7f9a', 0, 0.85, -0.8).box(0.1, 1.6, 1.5, '#446f87', -1.15, 0.85, -0.05).box(0.1, 1.6, 1.5, '#446f87', 1.15, 0.85, -0.05)
      .box(2.8, 0.1, 1.3, '#d9dde0', 0, 1.85, 0.25, 0.25).box(2.8, 0.1, 0.9, '#c4c9cd', 0, 1.85, -0.72, -0.4).box(1.5, 0.1, 0.6, '#a87a4a', 0, 0.75, 0.3).box(0.1, 0.65, 0.1, '#8a6238', -0.65, 0.4, 0.3).box(0.1, 0.65, 0.1, '#8a6238', 0.65, 0.4, 0.3).box(0.3, 0.14, 0.24, '#4fc487', -0.4, 0.87, 0.3);
    const arm = new THREE.Group(); arm.position.set(0.5, 0.8, 0.3); arm.add(new Kit().box(0.12, 0.6, 0.12, '#ff9d3c', 0, 0.3, 0).box(0.7, 0.1, 0.1, '#ff9d3c', -0.3, 0.6, 0).box(0.06, 0.25, 0.06, '#4a4f57', -0.62, 0.48, 0).mesh());
    const spark = new Kit().lit(ico(0.1), '#d6fbff', -0.35, 0.98, 0.3).mesh(false);
    g.add(k.mesh(), arm, spark);
    g.userData.anim = (t, on) => { if (on) arm.rotation.y = Math.sin(t * 2.2) * 0.5; spark.visible = on && Math.sin(t * 31) > 0.3 && Math.sin(t * 2.2) < 0; };
    return g;
  },
  still() {
    const g = new THREE.Group(), k = new Kit(), cu = '#d9793f';
    k.box(2.6, 0.14, 1.5, '#5d5f66', 0, 0.07, 0).cyl(0.62, 0.7, 1.1, cu, -0.6, 0.75, 0, 14).put(new THREE.SphereGeometry(0.62, 14, 8, 0, 7, 0, Math.PI / 2), '#e8894f', -0.6, 1.3, 0).cyl(0.08, 0.14, 0.7, cu, -0.6, 2.1, 0, 8).cyl(0.07, 0.07, 1.45, cu, 0.1, 2.35, 0, 8, 0, 0, Math.PI / 2 - 0.2).cyl(0.4, 0.4, 1.3, '#b0bac2', 0.8, 0.8, 0, 12).ring(0.42, 0.05, cu, 0.8, 0.5, 0, Math.PI / 2).ring(0.42, 0.05, cu, 0.8, 0.8, 0, Math.PI / 2).ring(0.42, 0.05, cu, 0.8, 1.1, 0, Math.PI / 2);
    const fire = new Kit().lit(box(0.6, 0.16, 0.05), '#ff7a3a', -0.6, 0.22, 0.7).mesh(false);
    g.add(k.mesh(), fire); g.userData.smoke = [0.8, 1.6, 0];
    g.userData.anim = (t, on) => { fire.visible = on; g.scale.y = on ? 1 + Math.sin(t * 9) * 0.012 : 1; };
    return g;
  },
};

export function barn() {
  const k = new Kit(), red = '#b8352e', w = '#f3ead8';
  k.box(4.2, 2.6, 3.4, red, 0, 1.3, 0);
  for (let i = -4; i <= 4; i++) k.box(0.04, 2.5, 0.02, '#9c2b26', i * 0.48, 1.3, 1.71);
  const sh = new THREE.Shape([[-2.1, 0], [2.1, 0], [1.5, 1.1], [0, 1.8], [-1.5, 1.1]].map((p) => new THREE.Vector2(...p)));
  k.put(new THREE.ExtrudeGeometry(sh, { depth: 3.4, bevelEnabled: false }), red, 0, 2.6, -1.7);
  for (const s of [-1, 1]) k.box(1.4, 0.12, 3.8, '#59616b', s * 1.88, 3.12, 0, 0, 0, s * -1.07).box(1.75, 0.12, 3.8, '#6b747f', s * 0.78, 4.1, 0, 0, 0, s * -0.43);
  k.box(1.7, 1.9, 0.08, w, 0, 0.95, 1.72).box(1.5, 1.75, 0.1, '#8f2620', 0, 0.9, 1.74).box(0.1, 2.25, 0.05, w, 0, 0.9, 1.8, 0, 0, 0.72).box(0.1, 2.25, 0.05, w, 0, 0.9, 1.8, 0, 0, -0.72).box(0.9, 0.8, 0.08, w, 0, 3.3, 1.72).box(0.7, 0.6, 0.1, '#3a2320', 0, 3.3, 1.74);
  return k.mesh();
}
export function farmhouse() {
  const k = new Kit();
  const gable = new THREE.Shape([[-1.5, 0], [1.5, 0], [0, 1.2]].map((p) => new THREE.Vector2(...p)));
  k.box(3, 1.9, 2.4, '#f0e6cd', 0, 0.95, 0).put(new THREE.ExtrudeGeometry(gable, { depth: 2.4, bevelEnabled: false }), '#e6dabd', 0, 1.9, -1.2);
  for (const s of [-1, 1]) k.box(2.25, 0.12, 2.9, '#4d6f8f', s * 0.86, 2.5, 0, 0, 0, s * -0.675);
  k
    .box(0.6, 1.2, 0.08, '#4d8a5c', 0, 0.6, 1.22).box(0.35, 1.1, 0.35, '#a8503a', 0.9, 3.1, -0.3).box(3.2, 0.1, 0.9, '#a87a4a', 0, 0.05, 1.6)
    .lit(box(0.5, 0.5, 0.06), '#ffe2a0', -0.9, 1.1, 1.2).lit(box(0.5, 0.5, 0.06), '#ffe2a0', 0.9, 1.1, 1.2);
  return k.mesh();
}
export function tree(s = 1) {
  const c = ['#5c8f3c', '#6fa544', '#4d8038'];
  return new Kit().cyl(0.12 * s, 0.2 * s, 1.4 * s, '#6b4a30', 0, 0.7 * s, 0, 6).ball(0.8 * s, c[0], 0, 1.9 * s, 0).ball(0.6 * s, c[1], 0.5 * s, 1.6 * s, 0.2 * s).ball(0.55 * s, c[2], -0.5 * s, 1.7 * s, 0.1 * s);
}

// Android folk
export function tiller() {
  const g = new THREE.Group(), k = new Kit(), rust = '#b5673a';
  k.box(0.9, 0.8, 0.7, rust, 0, 1.3, 0).box(0.6, 0.45, 0.5, '#d98a4f', 0, 1.98, 0).lit(box(0.16, 0.12, 0.05), '#8dffef', -0.14, 2.02, 0.26).lit(box(0.16, 0.12, 0.05), '#8dffef', 0.14, 2.02, 0.26).cyl(0.02, 0.02, 0.4, '#4a4f57', 0.2, 2.4, 0, 5).lit(ico(0.06), '#ff5a4a', 0.2, 2.62, 0)
    .box(0.18, 0.9, 0.18, '#7d4a2c', -0.6, 1.1, 0.15, -0.4).box(0.18, 0.9, 0.18, '#7d4a2c', 0.6, 1.1, 0.15, -0.4).cyl(0.55, 0.55, 0.3, '#3d3f47', -0.35, 0.55, 0, 12, 0, 0, Math.PI / 2).cyl(0.55, 0.55, 0.3, '#3d3f47', 0.35, 0.55, 0, 12, 0, 0, Math.PI / 2)
    .box(1.6, 0.14, 0.14, '#8a6238', 0, 0.75, 0.8).box(0.1, 0.6, 0.3, '#c4c9cd', -0.5, 0.35, 0.9, 0.5).box(0.1, 0.6, 0.3, '#c4c9cd', 0.5, 0.35, 0.9, 0.5);
  g.add(k.mesh()); g.userData.anim = (t) => { g.children[0].rotation.y = Math.sin(t * 0.6) * 0.25; };
  return g;
}
export function cantor() {
  const g = new THREE.Group(), k = new Kit();
  k.cyl(0.15, 0.6, 1.5, '#e9e2f7', 0, 0.8, 0, 12).ball(0.34, '#fff6ff', 0, 1.85, 0, 2).ring(0.55, 0.05, '#ffd23f', 0, 2.05, 0, Math.PI / 2 - 0.2).lit(new THREE.TorusGeometry(0.12, 0.03, 6, 12), '#ff5fc0', 0, 1.78, 0.32).lit(ico(0.05, 1), '#6bffd0', -0.13, 1.95, 0.3).lit(ico(0.05, 1), '#6bffd0', 0.13, 1.95, 0.3);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cyl(0.05, 0.05, 0.9 + i * 0.3, '#c9a8f0', s * (0.45 + i * 0.16), 1.2, -0.25, 6);
  g.add(k.mesh()); g.userData.anim = (t) => { g.children[0].position.y = 0.15 + Math.sin(t * 2) * 0.12; };
  return g;
}
export function drone() {
  const g = new Kit().ball(0.5, '#5d3a3a', 0, 0, 0, 1).ring(0.72, 0.08, '#8a5a4a', 0, 0, 0, Math.PI / 2).lit(ico(0.2, 1), '#ff4a3a', 0, 0, 0.4).box(0.08, 0.5, 0.08, '#8a5a4a', 0, 0.6, 0).mesh();
  return g;
}
export function outpost(color) {
  const g = new THREE.Group();
  g.add(new Kit().cyl(0.9, 1.1, 0.35, '#e6e9ee', 0, 0.18, 0, 8).box(0.14, 1.9, 0.14, '#c93c34', -0.5, 1, 0, 0, 0, -0.35).box(0.14, 1.9, 0.14, '#c93c34', 0.5, 1, 0, 0, 0, 0.35).box(0.5, 0.35, 0.5, '#c93c34', 0, 1.95, 0).lit(ico(0.16), color, 0, 2.3, 0).mesh());
  const rod = new Kit().cyl(0.12, 0.12, 1.4, '#9aa7b0', 0, 0.9, 0, 6).mesh(); g.add(rod);
  g.userData.anim = (t) => { rod.rotation.y = t * 7; rod.position.y = Math.sin(t * 2.5) * 0.25; };
  return g;
}

// Ore lumps for planets: a small cluster in the item's colour, as one geometry
export function nodeGeo(color, gem) {
  const k = new Kit(), dark = new THREE.Color(color).multiplyScalar(0.7), light = new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.35);
  if (gem) for (const [x, z, h, a, c] of [[0, 0, 1.5, 0, color], [0.35, 0.1, 1, 0.45, light], [-0.32, 0.2, 0.9, -0.5, dark], [0.05, -0.35, 0.8, 0.1, light], [-0.1, 0.4, 0.6, -0.15, dark]]) k.put(new THREE.ConeGeometry(0.22, h * 0.45, 5), c, x + a * -h * 0.62, h * 0.72, z, 0, 0, -a).cyl(0.22, 0.16, h * 0.55, c, x + a * -h * 0.15, h * 0.26, z, 5, 0, 0, -a);
  else { k.ball(0.62, '#77716c', 0, 0.25, 0, 0, 1.1, 0.8, 1); for (const [x, y, z, r] of [[0.35, 0.5, 0.25, 0.26], [-0.3, 0.55, 0.2, 0.3], [0, 0.72, -0.15, 0.3], [0.1, 0.3, 0.5, 0.25], [-0.45, 0.25, -0.2, 0.24]]) k.ball(r, r > 0.27 ? color : light, x, y, z, 0); }
  return k.geo();
}
export const PROPS = {
  craters: (k) => k.ball(0.9, '#a3a7b2', 0, 0.2, 0, 0, 1, 0.7, 1.1).ball(0.4, '#8a8e99', 0.9, 0.1, 0.3, 0),
  mesas: (k) => k.cyl(0.7, 1.1, 1.3, '#a8452c', 0, 0.6, 0, 7).cyl(0.8, 0.7, 0.6, '#c9683f', 0, 1.5, 0, 7).cyl(0.65, 0.8, 0.4, '#e08a55', 0, 1.95, 0, 7),
  vents: (k) => k.cyl(0.35, 1.1, 1.1, '#3a2320', 0, 0.5, 0, 7).lit(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 7), '#ff7a2a', 0, 1.05, 0),
  spires: (k) => k.put(new THREE.ConeGeometry(0.6, 3.2, 5), '#c9f0ff', 0, 1.5, 0, 0, 0, 0.1).put(new THREE.ConeGeometry(0.4, 1.9, 5), '#9fdcf5', 0.6, 0.9, 0.2, 0, 0, -0.25),
  gears: (k) => { k.cyl(1.1, 1.1, 0.3, '#8a5a3a', 0, 0.75, 0, 12, 1.2); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.box(0.34, 0.3, 0.34, '#a8713f', Math.cos(a) * 1.2, 0.75 + Math.sin(a) * 1.2 * Math.sin(1.2) * -1, Math.sin(a) * 1.2 * Math.cos(1.2), 1.2, 0, 0); } return k.box(0.3, 1.6, 0.3, '#5d5f66', 0.9, 0.5, -0.7, 0.4, 0, 0.3); },
  towers: (k) => k.box(0.9, 3.6, 0.9, '#3d3a8f', 0, 1.8, 0).box(0.6, 5, 0.6, '#5a4fc0', 0.6, 2.4, 0.3).box(0.5, 2.4, 0.7, '#7d5fd6', -0.6, 1.2, 0.2).lit(box(0.92, 0.1, 0.92), '#ff7fc4', 0, 2.8, 0).lit(box(0.62, 0.1, 0.62), '#6bffd0', 0.6, 4.2, 0.3).lit(box(0.62, 0.1, 0.62), '#6bffd0', 0.6, 3.4, 0.3),
  dead: (k) => k.cyl(0.05, 0.13, 1.3, '#4f4a50', 0, 0.6, 0, 5, 0, 0, 0.1).cyl(0.03, 0.06, 0.8, '#4f4a50', 0.25, 1.2, 0, 5, 0, 0, -0.8).cyl(0.03, 0.05, 0.6, '#4f4a50', -0.3, 1.25, 0, 5, 0, 0, 0.9),
};
