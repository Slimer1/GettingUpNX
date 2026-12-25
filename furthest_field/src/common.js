// Shared pieces of the three worlds: sky, particles, textures, timed animation.
import * as THREE from 'three';
import { rng } from './state.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

// Timed animation that follows the game loop, so it pauses with the game.
const jobs = new Set();
export const tween = (sec, fn) => new Promise((done) => { jobs.add({ t: 0, sec, fn, done }); });
export const wait = (sec) => tween(sec, () => {});
export function runTweens(dt, skip) {
  for (const j of [...jobs]) { j.t = skip ? j.sec : Math.min(j.sec, j.t + dt); j.fn(j.t / j.sec); if (j.t >= j.sec) { jobs.delete(j); j.done(); } }
}

export function makeSky(radius) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, stars: { value: 0 }, neb: { value: new THREE.Color(0, 0, 0) }, neb2: { value: new THREE.Color(0, 0, 0) }, up: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low, neb, neb2, up; uniform float stars;
      float h(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ vec3 v = normalize(d); float k = smoothstep(-.12, .62, dot(v, up)); vec3 c = mix(low, top, k);
        if (stars > 0.) { vec3 q = v * 90.; vec3 id = floor(q); float r = h(id); vec3 o = fract(q) - .5; float s = step(.965, r) * smoothstep(.28, .02, length(o)) * (.4 + .6 * h(id + 7.)); c += s * stars * mix(vec3(.75,.85,1.), vec3(1.,.9,.7), h(id + 3.));
          float m = n(v * 2.5 + 4.) * .6 + n(v * 6.) * .3 + n(v * 13.) * .1; c += (neb * smoothstep(.45, .85, m) + neb2 * smoothstep(.5, .9, 1. - m + .1)) * stars; }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), C = new THREE.Color(), AX = new THREE.Vector3(1, 1, 0).normalize();
export class Particles {
  constructor(scene, max = 140) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), max);
    this.mesh.frustumCulled = false; this.list = []; this.max = max; this.up = null;
    this.mesh.count = 0; this.mesh.setColorAt(0, C.set('#fff')); scene.add(this.mesh);
  }
  // vel is spread, g is pull along -up, grow is size change a second
  burst(p, color, n, { vel = 3, size = 0.12, life = 0.6, g = 9, grow = 0, dir = null } = {}) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(vel * 2); if (dir) v.add(dir);
      this.list.push({ p: p.clone(), v, c: new THREE.Color(color), s: size * (0.6 + Math.random() * 0.8), l: life * (0.7 + Math.random() * 0.6), t: 0, g, grow, r: Math.random() * 6 });
    }
  }
  update(dt, up) {
    this.list = this.list.filter((q) => (q.t += dt) < q.l);
    this.list.forEach((q, i) => {
      q.v.addScaledVector(up, -q.g * dt); q.p.addScaledVector(q.v, dt); q.s += q.grow * dt;
      const k = Math.max(0.001, q.s * (1 - (q.t / q.l) ** 2));
      this.mesh.setMatrixAt(i, M.compose(q.p, Q.setFromAxisAngle(AX, q.r + q.t * 5), SC.set(k, k, k))); this.mesh.setColorAt(i, q.c);
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

export function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
export const rockTex = () => canvasTex(64, (g, n) => {
  const r = rng(5); g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) { const v = 175 + r() * 80; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(r() * n, r() * n, 2 + r() * 8, 2 + r() * 5, r() * 3, 0, 7); g.fill(); }
  g.strokeStyle = '#0003'; g.lineWidth = 3; g.strokeRect(0, 0, n, n); g.fillStyle = '#ffffff50'; g.fillRect(0, 0, n, 4);
});
export const crackTex = () => canvasTex(64, (g, n) => {
  const r = rng(9); g.strokeStyle = '#120c0a'; g.lineWidth = 2.5;
  for (let i = 0; i < 9; i++) { let x = n / 2, y = n / 2, a = (i / 9) * 6.28; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); } g.stroke(); }
});
export const glowTex = () => canvasTex(128, (g, n) => { const d = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); d.addColorStop(0, '#fff'); d.addColorStop(0.2, '#fffc'); d.addColorStop(0.5, '#fff3'); d.addColorStop(1, '#fff0'); g.fillStyle = d; g.fillRect(0, 0, n, n); });

// Works out where 3D points land on the screen, and pins the ones out of view to its edge.
export function toScreen(p, cam, pad = 46) {
  V.copy(p).project(cam);
  const behind = V.z > 1; let x = V.x, y = V.y;
  if (behind) { x = -x; y = -y; }
  const ex = 1 - (pad * 2) / innerWidth, ey = 1 - (pad * 2.6) / innerHeight;
  const off = behind || Math.abs(x) > ex || Math.abs(y) > ey;
  if (off) { const k = Math.max(Math.abs(x) / ex, Math.abs(y) / ey) || 1; if (behind || k > 1) { x /= k; y /= k; } }
  return { x: (x * 0.5 + 0.5) * innerWidth, y: (-y * 0.5 + 0.5) * innerHeight, off };
}
export function dispose(scene) {
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
}
