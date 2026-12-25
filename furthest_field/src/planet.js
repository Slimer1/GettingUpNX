// Other worlds: small round planets you walk all the way round, in full 3D.
import * as THREE from 'three';
import { PLANETS, ITEMS, NPC, ENDING, ENDING2, OUTPOST_COST, OUTPOST_MAX } from './data.js';
import * as S from './state.js';
import * as M from './models.js';
import { Particles, makeSky, clamp, lerp, smooth, tween, wait, toScreen } from './common.js';
import { input } from './input.js';
import { ui, costHtml } from './ui.js';
import { sfx, setMood } from './audio.js';
import { TOOLS } from './data.js';

const hh = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = lerp;
  return L(L(L(hh(i, j, k), hh(i + 1, j, k), u), L(hh(i, j + 1, k), hh(i + 1, j + 1, k), u), v), L(L(hh(i, j, k + 1), hh(i + 1, j, k + 1), u), L(hh(i, j + 1, k + 1), hh(i + 1, j + 1, k + 1), u), v), w);
}
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), c1 = new THREE.Color(), c2 = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
const POLE = new THREE.Vector3(0, 1, 0), REGROW = 90, NODES = 46;

export class Planet {
  constructor(G, id) {
    this.G = G; this.id = id; const d = (this.d = PLANETS[id]), s = G.s; this.seed = id.length * 13 + id.charCodeAt(0);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(58, 1, 0.1, 900); this.scene.fog = new THREE.Fog(d.fog, 28, 95); this.t = 0;
    this.sky = makeSky(500); const u = this.sky.material.uniforms; u.top.value.set(d.sky[0]); u.low.value.set(d.sky[1]); u.stars.value = id === 'mars' ? 0.05 : 0.9; if (d.galaxy === 'android') { u.neb.value.set('#5a1a5e'); u.neb2.value.set('#0f4a56'); } this.scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight(c1.set(d.sky[1]).lerp(c2.set('#fff'), 0.6), c2.set(d.ground[0]), d.ambient * 1.9); this.sun = new THREE.DirectionalLight(d.sun, 2.4); this.sun.castShadow = true; Object.assign(this.sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.normalBias = 0.06; this.scene.add(this.hemi, this.sun, this.sun.target);
    const dir = (tilt, turn) => new THREE.Vector3(Math.sin(tilt) * Math.sin(turn), Math.cos(tilt), Math.sin(tilt) * Math.cos(turn));
    this.home = POLE.clone(); this.npcDir = d.npc ? dir(d.npc === 'oolu' ? 1.5 : 1.0, 2.6) : null;
    this.buildGround(); this.buildThings();
    this.ship = M.ship(s.ship); this.ship.scale.setScalar(0.9); this.put(this.ship, this.home, 0); this.scene.add(this.ship);
    this.man = M.farmer(); this.man.userData.setTool(s.tools.pick, true); this.man.userData.setSuit(true); this.scene.add(this.man);
    this.pos = dir(0.13, 2.4); this.head = new THREE.Vector3(0, 0, 1); this.head.copy(this.npcDir || dir(0.6, 2.4)).addScaledVector(this.pos, -this.pos.dot(this.npcDir || dir(0.6, 2.4))).normalize(); this.face = this.head.clone();
    this.alt = 0; this.vy = 0; this.pitch = 0.42; this.air = S.maxAir(s); this.target = null; this.drill = 0;
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe27a' })); this.beam.visible = false;
    this.aim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 6, 28), new THREE.MeshBasicMaterial({ color: '#ffcf33' })); this.aim.visible = false; this.scene.add(this.beam, this.aim);
    this.fx = new Particles(this.scene); this.syncOutposts();
    if (id === 'fallow' && s.finished) this.green(1);
  }
  height(n) {
    const d = this.d, h = (noise3(n.x * 2.2 + this.seed, n.y * 2.2, n.z * 2.2) - 0.5) * 2 + (noise3(n.x * 5, n.y * 5 + this.seed, n.z * 5) - 0.5) * 0.8;
    // Flat ground for the ship and for whoever lives here
    let flat = smooth((n.angleTo(this.home) - 0.12) / 0.2); if (this.npcDir) flat = Math.min(flat, smooth((n.angleTo(this.npcDir) - 0.08) / 0.2));
    return d.radius + h * d.bumps * flat;
  }
  put(o, n, sink = 0, turn = 0) { o.position.copy(n).multiplyScalar(this.height(n) - sink); o.quaternion.setFromUnitVectors(POLE, n).multiply(q2.setFromAxisAngle(POLE, turn)); }
  buildGround() {
    const g = new THREE.IcosahedronGeometry(1, 30), p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(this.d.ground[0]), b = new THREE.Color(this.d.ground[1]);
    for (let i = 0; i < p.count; i++) { v1.fromBufferAttribute(p, i).normalize(); v1.multiplyScalar(this.height(v1.clone())); p.setXYZ(i, v1.x, v1.y, v1.z); }
    for (let i = 0; i < p.count; i += 3) { v1.set(0, 0, 0); for (let j = 0; j < 3; j++) v1.add(v2.fromBufferAttribute(p, i + j)); v1.divideScalar(3); const h = (v1.length() - this.d.radius) / this.d.bumps; c1.copy(a).lerp(b, clamp(0.5 + h * 0.55 + (hh(i, 1, 2) - 0.5) * 0.22)); if (this.id === 'chorus' && hh(i, 5, 1) > 0.97) c1.set('#6bffd0'); for (let j = 0; j < 3; j++) c.set([c1.r, c1.g, c1.b], (i + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    this.ground = new THREE.Mesh(g, M.flatMat); this.ground.receiveShadow = true; this.scene.add(this.ground);
  }
  buildThings() {
    const d = this.d, r = S.rng(this.seed * 97), spots = [];
    const free = (n, gap) => n.angleTo(this.home) > 0.2 && (!this.npcDir || n.angleTo(this.npcDir) > 0.17) && spots.every((o) => o.angleTo(n) > gap);
    const pick = (gap) => { for (let i = 0; i < 60; i++) { const y = r() * 2 - 1, a = r() * 7, k = Math.sqrt(1 - y * y), n = new THREE.Vector3(k * Math.cos(a), y, k * Math.sin(a)); if (free(n, gap)) { spots.push(n); return n; } } return null; };
    // Scenery
    const pk = M.PROPS[d.props](new M.Kit()).mesh(); this.props = []; this.vents = [];
    const parts = pk.children.map((m) => { const im = new THREE.InstancedMesh(m.geometry, m.material, 60); im.count = 0; im.castShadow = m.castShadow; im.frustumCulled = false; this.scene.add(im); return im; });
    for (let i = 0; i < 44; i++) { const n = pick(0.12); if (!n) break; const sc = 0.7 + r() * 0.9; m1.compose(v1.copy(n).multiplyScalar(this.height(n) - 0.15), q1.setFromUnitVectors(POLE, n).multiply(q2.setFromAxisAngle(POLE, r() * 6)), v2.setScalar(sc)); for (const im of parts) { im.setMatrixAt(im.count++, m1); } this.props.push({ n, r: (0.8 * sc) / d.radius }); if (d.vents && i < 16) this.vents.push({ n, t: r() * 6 }); }
    this.propMeshes = parts;
    // Ore
    this.nodes = []; this.nodeMesh = {}; const bag = Object.entries(d.nodes).flatMap(([k, w]) => Array(w).fill(k));
    if (bag.length) {
      for (const k in d.nodes) { const im = new THREE.InstancedMesh(M.nodeGeo(ITEMS[k].color, ['gem', 'cell'].includes(ITEMS[k].shape)), M.flatMat, NODES); im.count = 0; im.castShadow = true; im.frustumCulled = false; this.nodeMesh[k] = im; this.scene.add(im); }
      for (let i = 0; i < NODES; i++) { const n = pick(0.11); if (!n) break; const k = bag[i % bag.length], im = this.nodeMesh[k]; this.nodes.push({ n, k, i: im.count++, turn: r() * 6, back: 0, grow: 1 }); }
      this.nodes.forEach((o) => this.drawNode(o));
    }
    this.drones = []; for (let i = 0; i < (d.drones || 0); i++) { const m = M.drone(); this.scene.add(m); const y = r() * 1.2 - 1, a = r() * 7, k = Math.sqrt(1 - y * y); this.drones.push({ m, n: new THREE.Vector3(k * Math.cos(a), y, k * Math.sin(a)), f: new THREE.Vector3(1, 0, 0), cool: 0 }); }
    if (d.npc) { this.npc = { tiller: M.tiller, cantor: M.cantor, oolu: M.oolu }[d.npc](); this.put(this.npc, this.npcDir, 0); this.scene.add(this.npc); if (d.npc === 'oolu') { this.sau = M.saucer(); const n = this.npcDir.clone().applyAxisAngle(v1.crossVectors(this.home, this.npcDir).normalize(), 0.3).applyAxisAngle(this.npcDir, 0.5); this.sauDir = n; this.put(this.sau, n, -0.6); this.sau.rotateX(0.12); this.scene.add(this.sau); this.crop = new THREE.Group(); this.scene.add(this.crop); } }
  }
  drawNode(o) { const sc = Math.max(0.001, o.grow); m1.compose(v1.copy(o.n).multiplyScalar(this.height(o.n) - 0.1), q1.setFromUnitVectors(POLE, o.n).multiply(q2.setFromAxisAngle(POLE, o.turn)), v2.set(sc, sc, sc)); this.nodeMesh[o.k].setMatrixAt(o.i, m1); this.nodeMesh[o.k].instanceMatrix.needsUpdate = true; }
  syncOutposts() {
    const n = this.G.s.outposts[this.id]?.n || 0; this.outs ||= [];
    while (this.outs.length < n) { const m = M.outpost(ITEMS[this.d.outpost].color), a = 1 + this.outs.length * 1.3 + 3; this.put(m, new THREE.Vector3(Math.sin(0.19) * Math.sin(a), Math.cos(0.19), Math.sin(0.19) * Math.cos(a)), 0); this.scene.add(m); this.outs.push(m); }
  }
  enter() { setMood(this.d.galaxy === 'android' ? 'android' : 'planet'); this.G.s.place = this.id; ui.fade(0, '#fff', 0.8); ui.toast(`${this.d.name}. ${this.d.text}`); if (this.d.hazard && !this.G.s.research.thermal) ui.toast(`The ${this.d.hazard} eats your air fast without a thermal suit.`, true); }
  exit() { ui.gauge(null); ui.marks([]); }
  async leave() {
    const G = this.G; S.emptyBag(G.s); S.launch(G.s); G.cineOn(false); this.man.visible = false; this.burn = 1; sfx.rumble(2.4); const from = this.ship.position.clone(), k0 = this.cam.position.clone(); this.free = { p: k0, l: from.clone() };
    await tween(2.2, (k) => { this.ship.position.copy(from).addScaledVector(this.home, 60 * k * k * k); this.free.l.copy(this.ship.position); });
    await ui.fade(1, '#000', 0.4); G.cineOff(); G.go('space', { from: this.id });
  }
  async outpost() {
    const s = this.G.s, n = s.outposts[this.id]?.n || 0, it = ITEMS[this.d.outpost].name.toLowerCase();
    if (await ui.ask('Leave a miner here?', `<p>It sends ${it} back to the barn for ever. You have ${n} of ${OUTPOST_MAX} here.</p><p class="row">${costHtml(s, OUTPOST_COST)}</p>`, [['Build', true], ['Not now', false]])) {
      if (S.buildOutpost(s, this.id)) { this.syncOutposts(); sfx.build(); this.G.changed(); } else { sfx.no(); ui.toast('You do not have enough yet.', true); }
    }
  }
  async talkTo() {
    const G = this.G, s = G.s, id = this.d.npc; G.cineOn(true); this.man.visible = true;
    if (id === 'oolu') { if (s.finished) await ui.say([['Oolu', 'The wheat is up to my eyes. All three of them.']]); else await this.ending(); G.cineOff(); return; }
    const r = S.talk(s, id); await ui.say(r.lines.map((l) => [l.startsWith('You cannot') || l.startsWith('It is singing') ? '' : NPC[id].name, l]));
    if (r.helped) { sfx.learn(); if (S.chartWhole(s)) ui.toast('The star chart is whole. A new world has appeared.'); }
    else if (s.npc[id] === 1) ui.toast(`${NPC[id].name} wants ${costHtml(s, NPC[id].wants)}`);
    G.cineOff(); G.changed();
  }
  green(k) {
    // Colour spreads out from where the seed went in
    if (!this.base) this.base = this.ground.geometry.attributes.color.array.slice();
    const p = this.ground.geometry.attributes.position, c = this.ground.geometry.attributes.color, pal = ['#5f9c3f', '#79b44a', '#d9b04a', '#4f8a3a'].map((x) => new THREE.Color(x));
    for (let i = 0; i < p.count; i += 3) { v1.fromBufferAttribute(p, i).normalize(); const a = v1.angleTo(this.npcDir) / Math.PI, m = smooth((k * 1.25 - a) / 0.12); if (m <= 0) continue; const tx = v2.crossVectors(this.npcDir, this.home).normalize(), turn = Math.atan2(v1.dot(tx), v1.dot(v3.crossVectors(tx, this.npcDir))), ring = Math.floor(a * 11), q = pal[hh(ring, Math.floor((turn / 6.2832 + 0.5) * (4 + ring)), 3) * 4 | 0]; for (let j = 0; j < 3; j++) for (let ch = 0; ch < 3; ch++) c.array[(i + j) * 3 + ch] = lerp(this.base[(i + j) * 3 + ch], [q.r, q.g, q.b][ch], m); }
    c.needsUpdate = true;
    const u = this.sky.material.uniforms; u.top.value.set(this.d.sky[0]).lerp(c1.set('#3f8fdc'), k); u.low.value.set(this.d.sky[1]).lerp(c1.set('#ffe6b0'), k); u.stars.value = 0.9 * (1 - k * 0.8); this.scene.fog.color.set(this.d.fog).lerp(c1.set('#d9e6c0'), k); this.hemi.intensity = lerp(1.3, 2.2, k); this.hemi.color.set('#fff');
    if (!this.crop.children.length) { const r = S.rng(3); for (let i = 0; i < 26; i++) { const w = i % 3 ? M.wheatPatch(36, 2.6, 2, 0.9) : M.tree(0.9).mesh(); const a = r() * 7, t = 0.16 + r() * 0.75, n = v1.copy(this.npcDir).applyAxisAngle(v2.set(this.npcDir.y, -this.npcDir.x, 0).normalize(), t).applyAxisAngle(this.npcDir, a).clone(); if (n.angleTo(this.sauDir) < 0.2 || n.angleTo(this.home) < 0.2) continue; this.put(w, n, 0.05, r() * 6); w.userData.a = t / Math.PI; this.crop.add(w); } }
    for (const w of this.crop.children) w.scale.setScalar(Math.max(0.001, smooth((k * 1.25 - w.userData.a) / 0.1)));
    for (const m of this.propMeshes) m.visible = k < 0.5;
  }
  async ending() {
    const G = this.G, n = this.npcDir, base = n.clone().multiplyScalar(this.height(n)), side = v1.copy(this.home).addScaledVector(n, -this.home.dot(n)).normalize().clone(), across = new THREE.Vector3().crossVectors(n, side);
    // Stand the two of them side by side with the hole between them and the camera
    this.pos.copy(n).addScaledVector(across, 0.075).normalize(); this.face.copy(across).negate(); this.npc.quaternion.setFromRotationMatrix(m1.makeBasis(v2.crossVectors(n, across), n, across));
    const f = (this.free = { p: this.cam.position.clone(), l: base.clone().addScaledVector(n, 1) }), p0 = f.p.clone(), at = (a, b, c) => base.clone().addScaledVector(side, a).addScaledVector(n, b).addScaledVector(across, c), p1 = at(6.5, 2.4, 1.6);
    await tween(1.4, (k) => f.p.lerpVectors(p0, p1, smooth(k)));
    await ui.say(ENDING);
    const seed = new M.Kit().lit(new THREE.IcosahedronGeometry(0.16, 1), '#ffe27a', 0, 0, 0).mesh(false); this.scene.add(seed); const li = new THREE.PointLight('#ffe27a', 12, 14, 1); this.scene.add(li);
    await tween(1.6, (k) => { seed.position.copy(at(0.7, 1.5 - 1.5 * smooth(k), 0.9)); li.position.copy(seed.position).addScaledVector(n, 0.5); }); sfx.dig(); this.fx.burst(seed.position, '#8d8a92', 14, { vel: 2 }); await wait(1.2);
    const sp = M.tree(1).mesh(); sp.position.copy(at(0.7, 0, 0.9)); sp.quaternion.setFromUnitVectors(POLE, n); this.scene.add(sp); sfx.learn(); this.scene.remove(seed);
    const p2 = at(15, 13, 4), l0 = f.l.clone(), l1 = at(-2, 0, 0);
    await tween(6, (k) => { sp.scale.setScalar(0.05 + smooth(k * 1.6) * 0.95); this.green(k); f.p.lerpVectors(p1, p2, smooth(k)); f.l.lerpVectors(l0, l1, smooth(k)); li.intensity = 12 * (1 - k); }); this.green(1);
    sfx.bank(); await ui.say(ENDING2); G.s.finished = true; G.s.rp += 1000; G.changed(); G.save();
    const m = Math.round(G.s.time / 60);
    await ui.ask('You found Oolu', `<p>A farmer with a hoe dug up a spaceship, crossed a galaxy and planted a world.</p><p>It took ${m > 90 ? (m / 60).toFixed(1) + ' hours' : m + ' minutes'}. Oolu hands you a bag of 1,000 research points and asks about crop rotation.</p>`, [['Keep farming', true]]);
    this.free = null;
  }
  hurt(n, push, why) { this.air -= n; sfx.hurt(); this.vy = 5; this.alt = Math.max(this.alt, 0.05); if (push) this.shove = push.clone().multiplyScalar(9); if (why) ui.toast(why, true); }
  async faint() {
    const G = this.G; G.cineOn(false); await ui.fade(1, '#000', 0.6); const b = G.s.bag; for (const k in b) b[k] = Math.floor(b[k] / 2);
    this.pos.set(Math.sin(0.13) * Math.sin(2.4), Math.cos(0.13), Math.sin(0.13) * Math.cos(2.4)); this.alt = this.vy = 0; this.shove = null; this.air = S.maxAir(G.s); await ui.fade(0, '#000', 0.6); G.cineOff(); ui.toast('You ran out of air. The ship dragged you back, but half your bag is gone.', true);
  }
  step(dt) {
    const s = this.G.s, d = this.d, P = this.pos, run = 7 * TOOLS.boots.levels[s.tools.boots].speed ** 0.7;
    this.head.applyAxisAngle(P, -input.lookX * 0.006); this.pitch = clamp(this.pitch + input.lookY * 0.004, 0.12, 1.15);
    const right = v3.crossVectors(this.head, P).normalize(), mv = v2.copy(this.head).multiplyScalar(input.y).addScaledVector(right, input.x), amt = Math.min(1, mv.length());
    // Turn the view gently towards where you walk, so one thumb is enough
    if (Math.abs(input.x) > 0.2 && !input.lookX) this.head.applyAxisAngle(P, -input.x * dt * 1.1);
    const go = new THREE.Vector3(); if (amt > 0.05) { go.copy(mv).normalize(); this.face.lerp(go, 1 - Math.exp(-dt * 12)); go.multiplyScalar(amt * run); }
    if (this.shove) { go.add(this.shove); this.shove.multiplyScalar(Math.exp(-dt * 5)); if (this.shove.length() < 0.4) this.shove = null; }
    const sp = go.length();
    if (sp > 0.01) {
      const ax = v1.crossVectors(P, go).normalize().clone(), an = (sp * dt) / d.radius, np = P.clone().applyAxisAngle(ax, an);
      for (const o of [...this.props, { n: this.home, r: 1.5 / d.radius }, ...(this.npcDir ? [{ n: this.npcDir, r: 0.9 / d.radius }] : [])]) { const g = np.angleTo(o.n); if (g < o.r) np.sub(o.n).setLength(o.r).add(o.n).normalize(); }
      q1.setFromUnitVectors(P, np); this.head.applyQuaternion(q1); this.face.applyQuaternion(q1); P.copy(np);
    }
    this.head.addScaledVector(P, -this.head.dot(P)).normalize(); this.face.addScaledVector(P, -this.face.dot(P)).normalize();
    if (input.second && this.alt <= 0 && !this.hopped) { this.vy = 7; this.alt = 0.01; sfx.hop(); } this.hopped = input.second;
    if (this.alt > 0) { this.vy -= 13 * dt; this.alt = Math.max(0, this.alt + this.vy * dt); if (!this.alt) this.vy = 0; }
    return amt;
  }
  update(dt) {
    const G = this.G, s = G.s, d = this.d, P = this.pos; this.t += dt; const t = this.t; let act = false, amt = 0;
    if (!G.cine) {
      amt = this.step(dt);
      const hd = P.angleTo(this.home) * d.radius, nd = this.npcDir ? P.angleTo(this.npcDir) * d.radius : 99, atShip = hd < 6.5;
      let tgt = null, best = 3.6; for (const o of this.nodes) if (o.grow >= 1) { const g = P.angleTo(o.n) * d.radius; if (g < best) { best = g; tgt = o; } }
      if (tgt !== this.target) { this.target = tgt; this.drill = 0; }
      const acts = [], hop = { id: 'hop', label: 'Hop', slot: 'second', hold: true };
      if (nd < 4) acts.push({ id: 'talk', label: 'Talk', run: () => this.talkTo() }, hop);
      else if (tgt) acts.push({ id: 'mine' + tgt.k, label: 'Mine', hold: true }, hop);
      else if (atShip) { acts.push({ id: 'leave', label: 'Take off', run: () => this.leave() }, hop); if (s.research.outposts && d.outpost && (s.outposts[this.id]?.n || 0) < OUTPOST_MAX) acts.push({ id: 'post', label: 'Outpost', slot: 'third', run: () => this.outpost() }); }
      else acts.push(hop);
      ui.actions(acts); if (input.primary && !this.was && acts[0].run && !input.held.primary) { this.was = true; acts[0].run(); return; } this.was = input.primary;
      if (tgt && input.primary && !acts[0].run) {
        if (S.bagCount(s) >= S.bagCap(s)) { if (!(this.warn > t)) { this.warn = t + 2.5; sfx.no(); ui.toast('Your bag is full. Take it back to the ship.', true); } }
        else {
          act = true; this.drill += (dt * S.pickPower(s)) / 5; const at = v1.copy(tgt.n).multiplyScalar(this.height(tgt.n) + 0.5).clone();
          this.face.lerp(v2.copy(tgt.n).sub(P).normalize(), dt * 12); if (Math.random() < dt * 14) { sfx.laser(); this.fx.burst(at, ITEMS[tgt.k].color, 2, { vel: 2, size: 0.12, g: 6 }); }
          if (this.drill >= 1) { this.drill = 0; const n = S.bagAdd(s, tgt.k, 4); ui.gained({ [tgt.k]: n }); sfx.break(); sfx.ore(); this.fx.burst(at, ITEMS[tgt.k].color, 14, { vel: 3.4, size: 0.2 }); tgt.grow = 0; tgt.back = REGROW; this.drawNode(tgt); G.changed(); }
        }
      }
      // Air
      if (atShip) { this.air = Math.min(S.maxAir(s), this.air + dt * 60); if (S.bagCount(s)) { const b = S.emptyBag(s); ui.gained(b); sfx.bank(); G.changed(); } } else if (this.id !== 'fallow') this.air -= dt * S.airDrain(s, this.id);
      for (const v of this.vents) { v.on = (t + v.t) % 6 < 1.6; if (v.on) { const g = P.angleTo(v.n) * d.radius; if (g < 3 && this.alt < 3 && !(this.burnt > t)) { this.burnt = t + 1.2; this.hurt(18, v2.copy(P).sub(v.n).normalize(), 'A vent blew under you.'); } } }
      for (const o of this.drones) this.fly(o, dt, atShip);
      if (this.air <= 0) { this.faint(); return; }
      ui.gauge(this.air / S.maxAir(s), `Air ${Math.ceil(this.air)}`); ui.bag(s, '');
      const marks = []; const up = (n, h) => v1.copy(n).multiplyScalar(d.radius + h); if (hd > 9) marks.push({ id: 'ship', text: 'Ship', sub: `${hd | 0} m`, ...toScreen(up(this.home, 6), this.cam, 60) }); if (nd < 90 && nd > 7) marks.push({ id: 'npc', text: d.npc === 'oolu' ? 'Oolu' : S.unlocked(s, { needs: 'androidese' }) ? NPC[d.npc].name : 'Android', sub: `${nd | 0} m`, on: true, ...toScreen(up(this.npcDir, 3.4), this.cam, 60) }); ui.marks(marks);
    } else ui.marks([]);
    for (const o of this.nodes) if (o.grow < 1) { o.back -= dt; if (o.back <= 0) { o.grow = Math.min(1, o.grow + dt); this.drawNode(o); } }
    for (const v of this.vents) if (v.on && Math.random() < 0.5) this.fx.burst(v1.copy(v.n).multiplyScalar(this.height(v.n) + 1), Math.random() < 0.5 ? '#ff8a2a' : '#ffe14a', 1, { vel: 0.8, size: 0.35, life: 0.9, g: 4, dir: v2.copy(v.n).multiplyScalar(9) });
    this.outs.forEach((o) => o.userData.anim(t)); this.npc?.userData.anim(t); this.ship.userData.anim(t, this.burn || 0);
    // Place the farmer
    const feet = v1.copy(P).multiplyScalar(this.height(P) + this.alt).clone(); this.man.position.copy(feet); this.man.quaternion.slerp(q1.setFromRotationMatrix(m1.makeBasis(v2.crossVectors(P, this.face).normalize(), P, this.face)), 1 - Math.exp(-dt * 16));
    this.man.userData.anim(dt, { walk: amt, act: false, air: this.alt > 0.1 });
    const tg = this.target && !G.cine; this.aim.visible = !!tg; if (tg) { this.put(this.aim, this.target.n, -0.15); this.aim.rotateX(Math.PI / 2); this.aim.scale.setScalar(1.05 + Math.sin(t * 6) * 0.05 - this.drill * 0.4); }
    this.beam.visible = act; if (act) { const a = feet.clone().addScaledVector(P, 0.6).addScaledVector(this.face, 0.5), b = v2.copy(this.target.n).multiplyScalar(this.height(this.target.n) + 0.6); this.beam.position.copy(a).lerp(b, 0.5); this.beam.up.copy(P); this.beam.lookAt(b); this.beam.scale.set(1 + Math.random(), 1 + Math.random(), a.distanceTo(b)); }
    // Camera sits behind and above, on the curve of the planet
    const cam = this.cam;
    if (this.free) { cam.position.lerp(this.free.p, 1); cam.up.lerp(this.d.npc === 'oolu' && G.cine && !this.burn ? this.npcDir : this.home, 0.2).normalize(); cam.lookAt(this.free.l); }
    else { const R = cam.aspect > 1 ? 8 : 11, goal = feet.clone().addScaledVector(P, 1.2 + Math.sin(this.pitch) * R).addScaledVector(this.head, -Math.cos(this.pitch) * R); const len = goal.length(), floor = this.height(v2.copy(goal).normalize()) + 0.8; if (len < floor) goal.setLength(floor); if (!this.camP) this.camP = goal.clone(); this.camP.lerp(goal, 1 - Math.exp(-dt * 10)); cam.position.copy(this.camP); cam.up.copy(P); cam.lookAt(v2.copy(feet).addScaledVector(P, 1.7)); }
    this.sun.target.position.copy(this.man.position); this.sun.position.copy(this.man.position).addScaledVector(P, 28).addScaledVector(v2.set(0.6, 0.2, 0.75), 18); this.hemi.position.copy(P);
    this.sky.position.copy(cam.position); this.sky.material.uniforms.up.value.copy(P); this.fx.update(dt, P);
  }
  // Rogue drones wander until they see you, then give chase. They cannot reach the ship.
  fly(o, dt, safe) {
    const P = this.pos, R = this.d.radius, g = o.n.angleTo(P) * R; o.cool -= dt; const chase = g < 11 && !safe && o.cool <= 0;
    if (chase) o.f.lerp(v1.copy(P).sub(o.n).normalize(), dt * 4); else if (Math.random() < dt * 0.5) o.f.applyAxisAngle(o.n, (Math.random() - 0.5) * 2);
    o.f.addScaledVector(o.n, -o.f.dot(o.n)).normalize(); o.n.applyAxisAngle(v1.crossVectors(o.n, o.f).normalize(), ((chase ? 5.4 : 2.4) * dt) / R);
    if (o.n.angleTo(this.home) * R < 11) { o.f.copy(o.n).sub(this.home); }
    if (g < 1.5 && this.alt < 1.7 && o.cool <= 0) { o.cool = 4; this.hurt(20, v2.copy(P).sub(o.n).normalize(), 'A rogue drone stung your suit. Hop over them.'); }
    o.m.position.copy(o.n).multiplyScalar(this.height(o.n) + 1.1 + Math.sin(this.t * 3) * 0.15); o.f.addScaledVector(o.n, -o.f.dot(o.n)).normalize(); o.m.quaternion.setFromRotationMatrix(m1.makeBasis(v1.crossVectors(o.n, o.f), o.n, o.f));
  }
}
