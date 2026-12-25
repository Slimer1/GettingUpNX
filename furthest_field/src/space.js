// Space: free flight in 3D between worlds. The autopilot does the long parts if you tap a world's name.
import * as THREE from 'three';
import { PLANETS, SHIPS } from './data.js';
import * as S from './state.js';
import * as M from './models.js';
import { Particles, makeSky, glowTex, clamp, lerp, smooth, tween, toScreen } from './common.js';
import { input } from './input.js';
import { ui } from './ui.js';
import { sfx, setMood } from './audio.js';
import { noise3 } from './planet.js';

const GAL = {
  sol: { sky: ['#04060f', '#070b1a'], neb: ['#1a2c5c', '#2c1a40'], sun: '#fff0cc', sunPos: [700, 500, 900], fold: [420, 380, -2500] },
  android: { sky: ['#0d0620', '#120828'], neb: ['#6a1a6e', '#0f5a66'], sun: '#ffb0e6', sunPos: [-900, 700, 500], fold: [0, 60, 420] },
};
const q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), c1 = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);

function globe(size, ground, seed, sea) {
  const g = new THREE.IcosahedronGeometry(size, 24), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(ground[0]), b = new THREE.Color(ground[1]);
  for (let i = 0; i < p.count; i += 3) {
    v1.set((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3).normalize();
    const n = noise3(v1.x * 2.4 + seed, v1.y * 2.4, v1.z * 2.4) * 0.65 + noise3(v1.x * 6, v1.y * 6 + seed, v1.z * 6) * 0.35;
    if (sea) c1.set(Math.abs(v1.y) > 0.88 ? '#f4fbff' : n > 0.52 ? (n > 0.62 ? '#b99b55' : '#6d9a44') : '#2f6fb5'); else c1.copy(a).lerp(b, smooth((n - 0.25) * 2));
    for (let j = 0; j < 3; j++) c.set([c1.r, c1.g, c1.b], (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return new THREE.Mesh(g, M.flatMat);
}

export class Space {
  constructor(G, { from, galaxy } = {}) {
    this.G = G; const s = G.s;
    this.gal = galaxy || (PLANETS[from] ? PLANETS[from].galaxy : 'sol'); const g = GAL[this.gal];
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.5, 9000); this.t = 0; this.auto = null; this.speed = 0;
    this.sky = makeSky(6000); const u = this.sky.material.uniforms; u.top.value.set(g.sky[0]); u.low.value.set(g.sky[1]); u.neb.value.set(g.neb[0]); u.neb2.value.set(g.neb[1]); u.stars.value = 1; this.scene.add(this.sky);
    const sun = new THREE.DirectionalLight(g.sun, 3); sun.position.set(...g.sunPos); this.scene.add(sun, new THREE.AmbientLight('#8a96c8', 0.55));
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: g.sun, depthWrite: false, blending: THREE.AdditiveBlending })); disc.position.set(...g.sunPos).multiplyScalar(4); disc.scale.setScalar(1500); this.scene.add(disc);
    this.places = [];
    const add = (id, name, pos, size, mesh) => { mesh.position.set(...pos); this.scene.add(mesh); this.places.push({ id, name, pos: mesh.position, size, mesh }); };
    if (this.gal === 'sol') add('earth', 'Earth', [0, 0, 0], 56, globe(56, [], 3, true));
    let n = 0;
    for (const [id, p] of Object.entries(PLANETS)) if (p.galaxy === this.gal && (!p.hidden || S.chartWhole(s))) {
      const m = globe(p.size, id === 'fallow' && s.finished ? ['#4f8f3c', '#e6c25e'] : p.ground, ++n * 7); add(id, p.name, p.pos, p.size, m);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: p.sky[1], opacity: 0.45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(p.size * 4.4); m.add(halo);
    }
    if (s.ship >= 3) {
      const r = new THREE.Group(); r.add(new M.Kit().ring(60, 3, '#6b4d8f', 0, 0, 0).ring(60, 1.4, '#ff7be0', 0, 0, 3, 0, 0, 0, true).ring(44, 1, '#8dffef', 0, 0, 0, 0, 0, 0, true).mesh(false)); add('fold', this.gal === 'sol' ? 'The Fold' : 'Fold to home', g.fold, 60, r);
    }
    // Asteroids worth stopping for
    this.rocks = []; const kinds = this.gal === 'sol' ? ['iron', 'quartz', 'titanium', 'ironBar'] : ['titanium', 'core', 'signal'], geos = Object.fromEntries(kinds.map((k) => [k, M.nodeGeo({ iron: '#c9a08c', quartz: '#f3e6f7', titanium: '#8fb4d9', ironBar: '#c7c3bf', core: '#ff9a5c', signal: '#6bffd0' }[k], false)]));
    const rr = S.rng(this.gal === 'sol' ? 11 : 12);
    for (let i = 0; i < 46; i++) { const k = kinds[(rr() * kinds.length) | 0], m = new THREE.Mesh(geos[k], M.flatMat); m.scale.setScalar(5 + rr() * 7); m.position.set((rr() - 0.5) * 1900, (rr() - 0.5) * 420, 150 - rr() * 1950); if (this.places.some((p) => p.pos.distanceTo(m.position) < p.size + 70)) continue; m.rotation.set(rr() * 6, rr() * 6, 0); this.scene.add(m); this.rocks.push({ m, k, hp: 1, r: m.scale.x }); }
    const dn = 260, dust = new Float32Array(dn * 3); for (let i = 0; i < dn * 3; i++) dust[i] = (Math.random() - 0.5) * 240; this.dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dust, 3)), new THREE.PointsMaterial({ color: '#cfe0ff', size: 0.5, transparent: true, opacity: 0.7 })); this.dust.frustumCulled = false; this.scene.add(this.dust);
    this.ship = new THREE.Group(); this.model = M.ship(s.ship); this.model.position.y = 0; this.tilt = new THREE.Group(); const lay = new THREE.Group(); lay.rotation.x = -Math.PI / 2; this.model.position.y = -2.6; lay.add(this.model); this.tilt.add(lay); this.ship.add(this.tilt); this.scene.add(this.ship);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe27a' })); this.beam.visible = false; this.scene.add(this.beam);
    this.fx = new Particles(this.scene);
    const at = this.places.find((p) => p.id === (galaxy ? 'fold' : from)) || this.places[0];
    // Leave pointing at the goal's likely next stop
    const goal = this.places.find((p) => p.id === { moon: 'mars', mars: 'earth', earth: s.total.helium ? 'mars' : 'moon' }[from]) || this.places.find((p) => p !== at);
    const dir = v1.copy(goal.pos).sub(at.pos).normalize(); this.ship.position.copy(at.pos).addScaledVector(dir, at.size + 30); this.ship.quaternion.setFromRotationMatrix(m1.lookAt(v2.set(0, 0, 0), dir, Y));
    G.onMark = (id) => { const p = this.places.find((x) => x.id === id); this.auto = this.auto === p ? null : p; };
    this.camP = null;
  }
  enter() { setMood(this.gal === 'android' ? 'android' : 'space'); this.G.s.place = 'space'; this.G.s.galaxy = this.gal; if (this.gal === 'android') { this.G.s.visitedAndroid = true; this.G.changed(); } ui.fade(0, '#000', 0.7); if (!this.G.s.flown) { this.G.s.flown = true; ui.toast('Tap a world to fly there, or steer with your left thumb.'); } }
  exit() { this.G.onMark = null; ui.marks([]); }
  near() { let best = null, bd = 1e9; for (const p of this.places) { const d = p.pos.distanceTo(this.ship.position) - p.size; if (d < bd) { bd = d; best = p; } } return [best, bd]; }
  async land(p) {
    this.G.cineOn(false); this.auto = null; sfx.rumble(1.4); const a = this.ship.position.clone();
    await tween(1.1, (k) => { this.ship.position.lerpVectors(a, p.pos, k * k * 0.5); if (k > 0.35 && !this.fading) { this.fading = true; ui.fade(1, '#fff', 0.55); } });
    this.G.cineOff(); if (p.id === 'earth') this.G.go('earth', { landed: true }); else this.G.go(p.id);
  }
  async warp(p) {
    this.G.cineOn(false); this.auto = null; sfx.warp(); const a = this.ship.position.clone();
    await tween(2.6, (k) => { this.ship.position.lerpVectors(a, p.pos, smooth(k)); this.cam.fov = 62 + 70 * k * k; this.warping = k; if (k > 0.72 && !this.fading) { this.fading = true; ui.fade(1, '#ffd6f6', 0.6); } });
    this.G.cineOff(); this.G.go('space', { galaxy: this.gal === 'sol' ? 'android' : 'sol' });
  }
  update(dt) {
    const s = this.G.s, sh = this.ship, cine = this.G.cine; this.t += dt;
    const [p, d] = this.near();
    let want = 42, tx = 0, ty = 0, laser = null;
    if (!cine) {
      tx = input.x; ty = input.y; if (Math.hypot(tx, ty) > 0.25) this.auto = null;
      const acts = [];
      if (d < 42) {
        const block = p.id === 'fold' || p.id === 'earth' ? null : S.landingBlock(s, p.id);
        acts.push({ id: 'land' + p.id + !!block, label: p.id === 'fold' ? 'Fold space' : p.id === 'earth' ? 'Go home' : block ? 'Too far' : `Land on ${p.name.replace('The ', 'the ')}`, run: () => { if (block) { sfx.no(); ui.toast(block, true); } else if (p.id === 'fold') this.warp(p); else this.land(p); } });
      }
      let rock = null, rd = 110; const f = v1.set(0, 0, -1).applyQuaternion(sh.quaternion);
      for (const r of this.rocks) { const l = v2.copy(r.m.position).sub(sh.position), len = l.length(); if (len < rd && l.dot(f) / len > 0.55) { rd = len; rock = r; } }
      if (rock) acts.push({ id: 'mine', label: 'Mine', slot: acts.length ? 'second' : 'primary', hold: true });
      acts.push({ id: 'boost', label: 'Boost', slot: acts.some((a) => (a.slot || 'primary') === 'primary') ? (rock && acts.length > 1 ? 'third' : 'second') : 'primary', hold: true });
      ui.actions(acts);
      const slot = (id) => { const a = acts.find((x) => x.id === id); return a && (input.held[a.slot] || (a.slot === 'primary' ? input.primary : a.slot === 'second' && input.second)); };
      if (input.primary && !this.was && acts[0].run && !input.held.primary) acts[0].run(); this.was = input.primary;
      if (slot('boost')) want = 170;
      if (slot('mine') && rock) { laser = rock; want = 12; }
      if (this.auto) {
        const ad = this.auto.pos.distanceTo(sh.position) - this.auto.size;
        q1.setFromRotationMatrix(m1.lookAt(sh.position, this.auto.pos, Y));
        // Steer round anything in the way
        for (const o of this.places) if (o !== this.auto) { const rel = v2.copy(o.pos).sub(sh.position), al = rel.dot(f); if (al > 0 && al < 260 && rel.addScaledVector(f, -al).length() < o.size + 24) { q1.setFromRotationMatrix(m1.lookAt(sh.position, v1.copy(this.auto.pos).addScaledVector(rel.normalize(), -(o.size + 90)), Y)); f.set(0, 0, -1).applyQuaternion(sh.quaternion); } }
        sh.quaternion.rotateTowards(q1, dt * 1.5); const aim = 1 - sh.quaternion.angleTo(q1); want = ad < 34 ? 0 : clamp(ad * 0.9, 24, 230) * clamp(aim + 0.2, 0.15, 1); if (ad < 34) this.auto = null;
      } else {
        sh.quaternion.multiply(q1.setFromAxisAngle(v1.set(0, 1, 0), -tx * dt * 1.25)).multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), ty * dt * 1.05));
        // Ease back to level so up stays up
        f.set(0, 0, -1).applyQuaternion(sh.quaternion); if (Math.abs(f.y) < 0.9 && Math.abs(tx) + Math.abs(ty) < 0.9) { q1.setFromRotationMatrix(m1.lookAt(v2.set(0, 0, 0), f, Y)); sh.quaternion.slerp(q1, dt * 0.9); }
        if (d < 34 && want < 100) want = 8;
      }
      this.speed = lerp(this.speed, want, 1 - Math.exp(-dt * 2.4));
      sh.position.addScaledVector(v1.set(0, 0, -1).applyQuaternion(sh.quaternion), this.speed * dt);
      if (p.id !== 'fold' && d < 14) sh.position.sub(p.pos).setLength(p.size + 14).add(p.pos);
      if (sh.position.length() > 3600) { this.auto = this.places[0]; ui.toast('Nothing out here. Turning back.'); }
      ui.marks(this.places.map((o) => ({ id: o.id, text: o.name, sub: `${Math.max(0, o.pos.distanceTo(sh.position) - o.size) | 0} km${o.id !== 'fold' && o.id !== 'earth' && S.landingBlock(s, o.id) ? ', too far' : ''}`, on: this.auto === o, ...toScreen(v1.copy(o.pos).addScaledVector(Y, o.size * 1.15), this.cam, 60) })));
      ui.bag(s, `${this.speed | 0} km/s`); ui.gauge(null);
    }
    if (laser) {
      const a = sh.position, b = laser.m.position; this.beam.visible = true; this.beam.position.copy(a).lerp(b, 0.5); this.beam.lookAt(b); this.beam.scale.z = a.distanceTo(b);
      laser.hp -= dt * (0.35 + S.pickPower(s) * 0.09); if (Math.random() < 0.3) { sfx.laser(); this.fx.burst(b, '#ffe27a', 2, { vel: 14, size: 1, g: 0 }); }
      if (laser.hp <= 0) { this.fx.burst(b, '#b0a8a0', 26, { vel: 20, size: 2.4, life: 1.2, g: 0 }); this.scene.remove(laser.m); this.rocks.splice(this.rocks.indexOf(laser), 1); const n = Math.round(laser.r); S.add(s, laser.k, n); ui.gained({ [laser.k]: n }); sfx.break(); sfx.ore(); this.G.changed(); }
    } else this.beam.visible = false;
    this.tilt.rotation.z = lerp(this.tilt.rotation.z, -tx * 0.6, dt * 4); this.tilt.rotation.x = lerp(this.tilt.rotation.x, ty * 0.25, dt * 4);
    this.model.userData.anim(this.t, clamp(this.speed / 110, 0.25, 1.6) + (this.warping || 0) * 3);
    for (const o of this.places) if (o.id !== 'fold') o.mesh.rotation.y += dt * 0.012; else o.mesh.children[0].rotation.z += dt * 0.3;
    for (const r of this.rocks) r.m.rotation.y += dt * 0.15;
    const a = this.dust.geometry.attributes.position; for (let i = 0; i < a.count; i++) for (const [ax, w] of [['X', sh.position.x], ['Y', sh.position.y], ['Z', sh.position.z]]) { const v = a['get' + ax](i); if (v - w > 120) a['set' + ax](i, v - 240); else if (v - w < -120) a['set' + ax](i, v + 240 * Math.ceil((w - v - 120) / 240)); } a.needsUpdate = true;
    const goal = v1.set(0, 4.6, 17 + this.speed * 0.02).applyQuaternion(sh.quaternion).add(sh.position); if (!this.camP) this.camP = goal.clone(); this.camP.lerp(goal, 1 - Math.exp(-dt * 9)); const far = this.camP.distanceTo(sh.position); if (far > 30) this.camP.sub(sh.position).setLength(30).add(sh.position);
    this.cam.position.copy(this.camP); this.cam.up.copy(v2.set(0, 1, 0).applyQuaternion(sh.quaternion)); this.cam.lookAt(v1.set(0, 2.2, -14).applyQuaternion(sh.quaternion).add(sh.position));
    if (!this.warping) this.cam.fov = lerp(this.cam.fov, 62 + this.speed * 0.06, dt * 3); this.cam.updateProjectionMatrix();
    this.sky.position.copy(this.cam.position); this.fx.update(dt, Y);
  }
}
