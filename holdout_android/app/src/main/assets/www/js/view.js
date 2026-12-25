// The weapon in your hands: hip, sights, sprint, recoil, reloads. Lives in its own scene in camera space.
import * as THREE from 'three';
import { makeGun } from './guns.js'; import { ELEM } from './makers.js';
const { PI, sin, cos, min, max, abs, exp } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bump = (a, b, x) => x < a || x > b ? 0 : sin((x - a) / (b - a) * PI);
class Spring { constructor(k, d) { this.k = k; this.d = d; this.x = this.v = 0; } step(dt) { const n = Math.ceil(dt / .006); dt /= n; for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.d * this.v) * dt; this.x += this.v * dt; } return this.x; } }
export class View {
  constructor(res) {
    this.res = res; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 1, .01, 6); this.rig = new THREE.Group(); this.scene.add(this.rig); this.guns = {};
    const h = g => { const m = new THREE.Mesh(g, res.handMat); return m; }; this.R = h(res.handR); this.L = h(res.handL); this.P = h(res.handP); this.rig.add(this.R, this.L, this.P);
    this.flash = new THREE.Group(); const fm = this.flashMat = new THREE.MeshBasicMaterial({ map: res.tex('flash.webp', 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(5, 4.2, 3.2), side: 2 });
    const q = (w, l, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), fm); m.rotation.set(rx, ry, 0); return m; }; this.flash.add(q(.22, .22, 0, 0)); const a = q(.13, .34, PI / 2, 0), b = q(.34, .13, 0, PI / 2); a.position.z = b.position.z = -.09; this.flash.add(a, b); this.flash.visible = false; this.rig.add(this.flash);
    this.light = new THREE.PointLight(0xffb060, 0, 2.5, 1.6); this.rig.add(this.light);
    this.sun = new THREE.DirectionalLight(0xffcf96, 3); this.scene.add(this.sun, this.sun.target);
    this.kz = new Spring(260, 24); this.kp = new Spring(210, 20); this.kr = new Spring(170, 17); this.ky = new Spring(170, 18); this.bolt = new Spring(900, 60); this.swx = new Spring(90, 14); this.swy = new Spring(90, 14); this.land = new Spring(150, 16);
    this.ads = 0; this.sprint = 0; this.bob = 0; this.raise = 1; this.flashT = 0; this.cycle = 0; this.t = 0; this.melee = 0; this.lob = 0;
  }
  /** w: the weapon itself, when it has a maker */
  equip(id, w) { if (this.cur) this.cur.root.visible = false; const k = id + '|' + (w?.mk || '') + '|' + (w?.el || ''), g = this.guns[k] ??= makeGun(id, this.res.mats, w?.mk, w?.el); delete this.guns[k]; this.guns[k] = g; for (const o of Object.keys(this.guns).slice(0, -9)) { const q = this.guns[o]; this.rig.remove(q.root); q.root.traverse(m => m.geometry?.dispose()); delete this.guns[o]; } this.flashMat.color.setRGB(...(w?.el ? ELEM[w.el].col.map(v => v * 1.3 + .6) : [5, 4.2, 3.2])); if (!g.root.parent) this.rig.add(g.root); g.root.visible = true; this.cur = g; this.id = id; this.raise = 1; this.cycle = 0; const p = g.info.pistol; this.P.visible = !!p; this.L.visible = !p; this.quiet(0); }
  quiet(on) { this.sup ??= (() => { const g = new THREE.LatheGeometry([[0, 0], [.014, 0], [.0165, .003], [.0165, .147], [.0145, .15], [.005, .15], [0, .14]].map(p => new THREE.Vector2(...p)), 22); g.rotateX(-PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: .6, roughness: .48 })); this.rig.add(m); return m; })(); this.sup.visible = this.muted = !!on; const i = this.cur.info; this.sup.position.set(0, i.muzzle[1], -i.muzzle[0] + .02); }
  fire(power) { this.shots = (this.shots || 0) + 1; const s = 1 - this.ads * .45; this.kz.v += power * 1.5 * s; this.kp.v += power * (this.cur.info.pistol ? 6.5 : 3.1) * s; this.kr.v += (Math.random() - .5) * power * 4 * s; this.ky.v += (Math.random() - .5) * power * 1.6 * s; this.bolt.x = 1; this.flashT = .045; this.flash.rotation.z = Math.random() * 6; const k = .75 + Math.random() * .5; this.flash.scale.set(k, k, k); if (this.id === 'shotgun' || this.id === 'sniper') this.cycle = 1; }
  /** o: {ads, sprint, speed, ground, dx, dy, reload (0..1 or -1), kind, crouch, shade} */
  update(dt, o) {
    const g = this.cur, i = g.info, P = g.parts, z = f => -f; this.t += dt; const rl = o.reload, bolt = this.bolt.step(dt);
    this.ads += (o.ads - this.ads) * (1 - exp(-dt * (i.pistol ? 17 : i.scope ? 10 : 13))); this.sprint += (o.sprint - this.sprint) * (1 - exp(-dt * 9)); this.raise = max(0, this.raise - dt * 2.6); this.cycle = max(0, this.cycle - dt / (this.id === 'sniper' ? 1.15 : .62)); this.melee = max(0, this.melee - dt * 2.4); this.lob = max(0, this.lob - dt * 1.5);
    const A = ss(0, 1, this.ads), S = this.sprint * (1 - A), sp = o.ground ? o.speed : 0; this.bob += dt * mix(7.2, 11.5, cl((sp - 3.6) / 2)) * cl(sp / 2); const bw = this.bob, ba = cl(sp / 4) * (1 - A * .86);
    this.swx.v += -o.dx * 2.2 * (1 - A * .7); this.swy.v += -o.dy * 2.2 * (1 - A * .7); const sx = cl(this.swx.step(dt), -.09, .09), sy = cl(this.swy.step(dt), -.09, .09), ld = this.land.step(dt);
    const hx = i.hip, ax = -.0, ay = -i.sight[1], az = -i.eye + i.sight[0], br = sin(this.t * 1.7) * .0022 * (1 - A * .75);
    const rg = this.rig; rg.position.set(mix(hx[0], ax, A) + cos(bw) * .0085 * ba * (1 + S), mix(hx[1], ay, A) + br - abs(sin(bw)) * .010 * ba * (1 + S) + ld * .02, mix(hx[2], az, A) + this.kz.step(dt) * .42);
    const kp = this.kp.step(dt), kr = this.kr.step(dt), ky = this.ky.step(dt), d = (1 - A);
    rg.rotation.set(kp * mix(.42, .13, A) + sy + sin(bw * 2) * .006 * ba, ky * mix(.5, .2, A) + sx + .035 * d + cos(bw) * .012 * ba, kr * .5 + sx * .9 - .03 * d * (1 - S), 'YXZ');
    rg.position.y -= kp * .012 * d; rg.position.x += sx * .06; rg.position.y -= sy * .05;
    if (i.pistol) { rg.position.y -= S * .06; rg.rotation.x += S * .35; } else { rg.position.x += S * -.035; rg.position.y -= S * .045; rg.rotation.x -= S * .20; rg.rotation.y += S * .72; rg.rotation.z += S * .22; }
    const rs = this.raise * this.raise; rg.position.y -= rs * .28; rg.rotation.x -= rs * .9; rg.rotation.y += rs * .4; const ml = bump(0, 1, this.melee); rg.rotation.y += ml * .9; rg.position.z -= ml * .16; rg.position.x -= ml * .12; rg.rotation.z += ml * .4; const lb = bump(0, 1, this.lob); rg.position.y -= lb * .06; rg.rotation.z -= lb * .3; rg.rotation.x += lb * .12;
    // --- left hand and moving parts
    const tilt = i.pistol ? -.24 : this.id === 'shotgun' ? -.12 : this.id === 'sniper' ? -.12 : -.27; this.R.position.set(0, i.gripR[1] + (i.pistol ? .026 : .044), z(i.gripR[0])); this.R.rotation.set(tilt, 0, 0);
    const L = i.pistol ? this.P : this.L; if (i.pistol) { L.position.copy(this.R.position); L.rotation.copy(this.R.rotation); } else { L.position.set(0, i.gripL[1], z(i.gripL[0])); L.rotation.set(0, 0, 0); }
    if (P.bolt) { P.bolt.position.z = max(0, bolt) * (this.id === 'ak' ? .055 : .048); P.bolt.rotation.z = 0; } if (P.slide) P.slide.position.z = (o.empty && rl < .78 ? 1 : max(0, bolt)) * .036; if (P.hammer) P.hammer.rotation.x = this.id === 'revolver' ? max(0, bolt) * .5 : 0; if (P.mag) { P.mag.position.set(0, 0, 0); P.mag.rotation.set(0, 0, 0); if (this.id === 'revolver') { const st = 2 * PI / (i.nc || 6), a = (this.shots || 0) * st - max(0, bolt) * st, y = i.ax ?? -.0045; P.mag.rotation.z = a; P.mag.position.set(sin(a) * y, y - cos(a) * y, 0); } P.mag.visible = true; } if (P.pump) P.pump.position.z = 0; if (P.charge) P.charge.position.z = 0;
    if (P.spin) { this.sv = mix(this.sv || 0, max(0, bolt) > .3 ? 26 : 0, 1 - exp(-dt * (bolt > .3 ? 30 : 1.8))); const a = this.sa = (this.sa || 0) + this.sv * dt, y = i.sy; P.spin.rotation.z = a; P.spin.position.set(sin(a) * y, y - cos(a) * y, 0); }
    if (g.cogs) { this.ca = (this.ca || 0) + dt * (.5 + 16 * max(0, bolt) + (rl >= 0 ? 3 : 0)); let k = 0; for (const [n, [f, y, t]] of Object.entries(g.cogs)) { const a = this.ca * 12 / t * (k++ & 1 ? -1 : 1), q = P[n], c = cos(a), s = sin(a); q.rotation.x = a; q.position.set(0, y - y * c - f * s, -f - y * s + f * c); } }
    if (g.glow && (g.mk === 'halcyon' || g.mk === 'lumen')) g.glow.color.copy(g.glow.userData.c).multiplyScalar(g.mk === 'lumen' ? .92 + .16 * sin(this.t * 2.4) + max(0, bolt) * .5 : .78 + .3 * max(0, sin(this.t * 2.1)) ** 3 + max(0, bolt) * .7); if (g.mk === 'halcyon' && P.mag) { const q = 1 + .025 * sin(this.t * 2.1) + max(0, bolt) * .05; P.mag.scale.set(q, 1, 1); }
    const cy = 1 - this.cycle; let pull = 0;
    if (this.cycle > 0 && this.id === 'shotgun') { pull = ss(.22, .45, cy) * (1 - ss(.55, .8, cy)); rg.rotation.x += bump(.15, .85, cy) * .05; rg.rotation.z -= bump(.15, .85, cy) * .07; }
    if (this.cycle > 0 && this.id === 'sniper') { const up = ss(.2, .32, cy) * (1 - ss(.72, .84, cy)), bk = ss(.32, .47, cy) * (1 - ss(.55, .72, cy)); P.bolt.rotation.z = up * 1.0; P.bolt.position.z = bk * .085; const h = ss(.05, .2, cy) * (1 - ss(.84, 1, cy)); this.R.position.x += h * .045; this.R.position.y += h * .065; this.R.position.z += h * (.0 + bk * .085); this.R.rotation.z = -h * .7; rg.rotation.z -= h * .10; rg.rotation.x += h * .03; } 
    if (rl >= 0) {
      const W = ss(0, .12, rl) * (1 - ss(.86, 1, rl));
      if (o.kind === 'shell') { // thumbing shells into the tube
        const e = o.shellT; rg.rotation.z += W * .55; rg.rotation.x += W * .16; rg.position.y += W * .03; const h = ss(0, .10, rl) * (1 - ss(.88, .96, rl)), c = .5 - .5 * cos(e * PI * 2); L.position.lerp(V(-.015, -.082 - c * .11, -.02 + c * .06), h); L.rotation.y += h * .5; L.rotation.x -= h * .3; pull = max(pull, bump(.9, 1, rl));
      } else {
        rg.rotation.z += W * (i.pistol ? .25 : .42); rg.rotation.x += W * (i.pistol ? .32 : .20); rg.rotation.y += W * .10; rg.position.y += W * (i.pistol ? .035 : .03); rg.position.x -= W * .03;
        const mg = i.magAt ? V(...i.magAt) : i.pistol ? V(-.012, -.115, .058) : this.id === 'ak' ? V(-.005, -.150, -.105) : this.id === 'sniper' ? V(0, -.095, -.07) : V(-.005, -.135, -.09), rv = this.id === 'revolver', off = i.magOff ? V(...i.magOff) : rv ? V(-.036, -.012, 0) : V(-.10, -.42, .10), out = ss(.17, .30, rl) * (1 - ss(.46, .62, rl)), toMag = ss(.04, .15, rl) * (1 - ss(.68, .78, rl)), dv = off.clone().multiplyScalar(out);
        P.mag.position.copy(dv); P.mag.rotation.set(rv ? 0 : out * -.5, 0, rv ? 0 : out * .5); P.mag.visible = rv || !(rl > .30 && rl < .44); rg.position.y += bump(.60, .68, rl) * .014; rg.rotation.x += bump(.60, .70, rl) * .06;
        L.position.lerp(mg.add(dv), toMag); L.rotation.x = mix(L.rotation.x, i.pistol ? .2 : -1.0, toMag); L.rotation.z = mix(L.rotation.z, i.pistol ? 0 : -.35, toMag);
        const ch = bump(.70, .92, rl); if (i.pistol) { L.position.y += ch * .055; L.position.z += ch * -.0 + bump(.76, .86, rl) * .03; if (rl > .74 && P.slide) P.slide.position.z = bump(.74, .86, rl) * .036; }
        else if (this.id === 'ak') { const h = ss(.70, .78, rl) * (1 - ss(.88, .97, rl)), bk = bump(.78, .88, rl); L.position.lerp(V(.012, .022, -.07 + bk * .07), h); L.rotation.z = mix(L.rotation.z, -.5, h); P.bolt.position.z = bk * .07; }
        else if (P.charge) { const h = ss(.70, .78, rl) * (1 - ss(.88, .97, rl)), bk = bump(.78, .88, rl); L.position.lerp(V(-.028, .000, .085 + bk * .05), h); P.charge.position.z = bk * .05; if (P.bolt) P.bolt.position.z = bk * .048; }
        else { const bk = bump(.76, .92, rl); if (this.id === 'sniper') P.bolt.rotation.z = min(1, bk * 2); P.bolt.position.z = max(0, bk - .4) * .13; }
      }
    }
    if (P.pump) { P.pump.position.z = pull * .085; if (rl < 0 || rl > .88) L.position.z += pull * .085; P.bolt.position.z = max(P.bolt.position.z, pull * .06); }
    if (lb > 0 && !i.pistol) { L.position.x -= lb * .2; L.position.y -= lb * .2; L.position.z += lb * .1; }
    // --- flash and light
    this.flashT -= dt; const on = this.flashT > 0; this.flash.visible = on && !this.muted; this.flash.position.set(0, i.muzzle[1], z(i.muzzle[0]) - .03); this.light.position.copy(this.flash.position); this.light.position.y += .05; this.light.position.z += .06; this.light.intensity = on && !this.muted ? 1.6 : 0;
    if (g.dot) g.dot.visible = A > .35; const hide = i.scope && A > .82; rg.visible = !hide; this.cam.fov = mix(52, i.scope ? 40 : 44, A);
  }
  aimPoint(name, out) { const i = this.cur.info, p = name === 'eject' ? [.019, i.eject?.[1] ?? 0, -(i.eject?.[0] ?? 0)] : [0, i.muzzle[1], -i.muzzle[0]]; return this.rig.localToWorld(out.set(...p)); }
}
