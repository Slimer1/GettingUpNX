// The house in 3D: one view per drawn room, passages between them, doors, water, and what you can bump into.
import { THREE, Build, roomUniforms, shared, waterPlane, skyDome, dispose } from './gfx.js';
import { buildRoom, buildRegister, buildVillage, buildIsland, doorLeaf, FACE, HALF } from './rooms.js';
import { ROOMS, STREETS, START, SOL, COLS, ROWS } from './data.js';
import { RISE, LOWER, doorsOf, inside, edge, DC, DR } from './rules.js';

export const PITCH = 11, DEEP_X = 500;
const PI = Math.PI, turn = (x, z, k) => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x, z]; };
const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const place = (c, r) => [(c - START.c) * PITCH, r * RISE, -r * PITCH];
const ease = t => t * t * (3 - 2 * t);

function itemBuild(t) {
  const s = new Build(), g = { glow: .3, line: 1.3 };
  if (t === 'ink') { s.cyl(0, 0, 0, .085, .15, 0x2b4a86, g); s.cyl(0, .15, 0, .04, .06, 0x2b4a86, { ...g, seg: 8 }); s.cyl(0, .2, 0, .05, .05, 0xb99b6a, { seg: 8 }); s.box(0, .04, .085, .1, .07, .008, 0xf0efe2, g); }
  if (t === 'key') { s.ring(-.1, .02, 0, .06, .015, 0xd0a850, { ...g, rx: PI / 2 }); s.box(.06, .008, 0, .22, .025, .025, 0xd0a850, g); s.box(.14, .008, .04, .03, .02, .07, 0xd0a850, g); s.box(.09, .008, .035, .025, .02, .05, 0xd0a850, g); }
  if (t === 'blot') { s.box(0, 0, 0, .3, .02, .22, 0xe58f9a, g); s.box(.02, .02, .01, .28, .012, .2, 0xf2b0b6, { ...g, ry: .15 }); }
  if (t === 'oil') { s.cyl(0, 0, 0, .13, .28, 0xc89a3e, { ...g, top: .8 }); s.cyl(0, .28, 0, .035, .12, 0xc89a3e, { ...g, seg: 7 }); s.ring(0, .3, 0, .11, .012, 0x3d474b); }
  return s;
}

export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; THREE.ColorManagement.enabled = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(72, 1, .05, 900); this.cam.rotation.order = 'YXZ';
    this.water = waterPlane(); this.sky = skyDome(); this.scene.add(this.water, this.sky);
    this.views = {}; this.pass = {}; this.waterY = -3; this.ratio = Math.min(devicePixelRatio || 1, 2);
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 84 : 72; this.cam.updateProjectionMatrix(); this.r.getDrawingBufferSize(shared.uRes.value); shared.uRes.value.multiplyScalar(1 / this.ratio); }

  load(g, api) { this.g = g; this.api = api; this.clear();
    for (const k in g.d.grid) { const [c, r] = k.split(',').map(Number); this.addRoom(c, r); }
    this.addDeep(); this.waterY = g.water; this.refresh(true); }
  clear() { for (const v of [...Object.values(this.views), ...Object.values(this.pass), this.deep, this.road, this.island].filter(Boolean)) { this.scene.remove(v.o); dispose(v.o); } this.views = {}; this.pass = {}; this.deep = this.road = this.island = null; }

  view(b, u, pos, k = 0) {
    const o = b.mesh(u); o.position.set(...pos); o.rotation.y = -k * PI / 2;
    const v = { o, u, b, k, pos, sub: {}, items: [], leaves: [], acts: [] };
    for (const s of b.subs || []) { const m = s.build.mesh(u, { shadow: false }); m.position.set(s.x, s.y, s.z); o.add(m); v.sub[s.name] = m; }
    v.solids = b.solids.map(([x0, z0, x1, z1]) => { const a = turn(x0, z0, k), c = turn(x1, z1, k); return [Math.min(a[0], c[0]) + pos[0], Math.min(a[1], c[1]) + pos[2], Math.max(a[0], c[0]) + pos[0], Math.max(a[1], c[1]) + pos[2]]; });
    o.updateMatrixWorld(true); v.acts = b.acts.map(a => ({ ...a, w: a.p.clone().applyMatrix4(o.matrixWorld) }));
    this.scene.add(o); return v;
  }
  addRoom(c, r, from) {
    const g = this.g, cell = g.cell(c, r), room = ROOMS[cell.id], u = roomUniforms(room.lamp), pos = place(c, r);
    const open = [0, 1, 2, 3].map(d => { if (!room.doors.includes(d)) return 'wall'; const w = (d + cell.k) % 4; return inside(c + DC[w], r + DR[w]) ? 'door' : 'window'; });
    const b = buildRoom({ g, api: this.api, cell, c, r }, open);
    const v = this.view(b, u, pos, cell.k); v.c = c; v.r = r; v.id = cell.id;
    u.uLamp.value.set(pos[0], pos[1] + 2.75, pos[2]); if (cell.id === 'lamp') { u.uLamp.value.y = pos[1] + 2; if (g.s.lit) u.uLampCol.value.set(0xa8ffc8); }
    if (cell.dark) u.uOn.value = .04;
    for (const d of room.doors) { if (open[d] !== 'door') continue;
      const col = room.street ? STREETS[room.street].door : cell.id === 'lamp' ? 0x5d6b70 : 0x8a6a48;
      const lm = doorLeaf(new Build(), col).mesh(u, { shadow: false }), rt = [[1, 0], [0, 1], [-1, 0], [0, -1]][d];
      lm.position.set(DV[d][0] * (HALF + .1) - rt[0] * .74, 0, DV[d][1] * (HALF + .1) - rt[1] * .74); lm.rotation.y = FACE[d]; v.o.add(lm);
      const w = (d + cell.k) % 4, e = edge(c, r, w), p = new THREE.Vector3(DV[w][0] * HALF + pos[0], pos[1] + 1.25, DV[w][1] * HALF + pos[2]);
      const leaf = { m: lm, d: w, e, base: FACE[d], t: g.d.open[e] ? 1 : 0, solid: [p.x - (w % 2 ? .1 : .8), p.z - (w % 2 ? .8 : .1), p.x + (w % 2 ? .1 : .8), p.z + (w % 2 ? .8 : .1)] };
      v.leaves.push(leaf); v.acts.push({ w: p, r: .75, door: w, label: () => this.api.doorLabel(c, r, w), run: () => this.api.door(c, r, w) }); }
    cell.items.forEach((it, i) => { if (it.got) return; const s = b.spots[i] || [0, .02, 0], m = itemBuild(it.t).mesh(u, { shadow: false }); m.position.set(...s); m.rotation.y = i * 1.3 + c; v.o.add(m); m.updateMatrixWorld(true);
      const w = new THREE.Vector3(0, .1, 0).applyMatrix4(m.matrixWorld), a = { w, r: .32, item: 1, label: () => ({ ink: 'Take the ink', key: 'Take the key', blot: 'Take the blotting paper', oil: 'Take the lamp oil' })[it.t], run: () => { v.o.remove(m); v.acts.splice(v.acts.indexOf(a), 1); this.api.take(c, r, i); } }; v.acts.push(a); });
    if (c === SOL.buried.c && r === SOL.buried.r && !g.s.tallies.okafor) { const m = new Build().box(0, 0, 0, .9, .035, .28, 0xa88a62, { ry: .12, line: 1.3 }).mesh(u, { shadow: false }); m.position.set(-1.9, .01, 3.75); v.o.add(m); m.updateMatrixWorld(true);
      const a = { w: new THREE.Vector3().applyMatrix4(m.matrixWorld), r: .5, label: () => 'Lift the loose board', run: () => { m.position.x += .5; m.rotation.y = .6; v.acts.splice(v.acts.indexOf(a), 1); this.api.found('okafor'); } }; v.acts.push(a); }
    if (from) { u.uReveal.value = 0; v.t0 = this.now; const [dx, dz] = DV[(from.d + 2) % 4]; u.uOrigin.value.set(pos[0] + dx * 5.4, pos[1] + 1.1, pos[2] + dz * 5.4); }
    this.views[c + ',' + r] = v;
    for (let w = 0; w < 4; w++) this.link(c, r, w, from);
    return v;
  }
  link(c, r, w, from) { // the short passage between two rooms whose doors meet
    const nc = c + DC[w], nr = r + DR[w], e = edge(c, r, w), g = this.g; if (this.pass[e] || !inside(nc, nr)) return;
    const a = g.cell(c, r), b = g.cell(nc, nr); if (!b || !doorsOf(a.id, a.k).includes(w) || !doorsOf(b.id, b.k).includes((w + 2) % 4)) return;
    const north = w % 2 === 0, lo = Math.min(r, nr), p0 = place(c, r), p1 = place(nc, nr), b1 = new Build(), W = 0xb9c0b6, D = 0x5c6f70;
    const top = north ? 3.95 : 2.75;
    if (north) { for (let i = 0; i < 5; i++) b1.box(0, i ? 0 : -.1, .8 - i * .4, 1.7, i ? i * .24 : .1, .42, 0x9a8a70, { jitter: .06 }); b1.box(0, 1.1, -.95, 1.7, .1, .2, 0x9a8a70); b1.box(0, -.1, .97, 1.7, .1, .16, 0x9a8a70, { line: 0 }); } else b1.box(0, -.1, 0, 2.1, .1, 1.7, 0x9a8a70);
    for (const s of [-1, 1]) { if (north) { b1.box(s * .86, 0, 0, .12, top, 2, W, { line: .5 }); b1.box(s * .79, 1, 0, .04, .1, 1.98, D, { rx: .54, line: .8 }); } else { b1.box(0, 0, s * .86, 2, top, .12, W, { line: .5 }); b1.box(0, 1, s * .79, 2, .09, .04, D); } }
    b1.box(0, top, 0, north ? 1.8 : 2, .08, north ? 2 : 1.8, 0xc9ccc2, { line: 0 }); if (north) b1.box(0, 2.45, 1.0, 1.8, 1.6, .05, W, { line: 0 });
    const u = roomUniforms(); u.uAO.value = 0; const pos = [(p0[0] + p1[0]) / 2, lo * RISE, (p0[2] + p1[2]) / 2]; u.uLamp.value.set(pos[0], pos[1] + 2.6, pos[2]); u.uOn.value = .75;
    const v = this.view(b1, u, pos); v.solids = [-1, 1].map(s => north ? [pos[0] + s * .86 - .1, pos[2] - 1, pos[0] + s * .86 + .1, pos[2] + 1] : [pos[0] - 1, pos[2] + s * .86 - .1, pos[0] + 1, pos[2] + s * .86 + .1]);
    if (from) { u.uReveal.value = 0; v.t0 = this.now - .35; const [dx, dz] = DV[(from.d + 2) % 4]; const q = place(c, r); u.uOrigin.value.set(q[0] + dx * 6.3, q[1] + 1.1, q[2] + dz * 6.3); }
    this.pass[e] = v;
  }
  addDeep() {
    const mk = (b, z, f) => { const u = roomUniforms(); f(u); return this.view(b, u, [DEEP_X, LOWER, z]); };
    this.deep = mk(buildRegister({ g: this.g, api: this.api }), 0, u => u.uLamp.value.set(DEEP_X, LOWER + 2.75, 0));
    if (this.g.s.sea) { this.road = mk(buildVillage({ g: this.g, api: this.api }), -4.75, u => { u.uAO.value = 0; u.uOn.value = 0; u.uDir.value = .92; }); this.seaT = 1; }
  }
  openSea(fresh) { if (this.road) return; const u = roomUniforms(); u.uAO.value = 0; u.uOn.value = 0; u.uDir.value = .92; this.road = this.view(buildVillage({ g: this.g, api: this.api }), u, [DEEP_X, LOWER, -4.75]); this.seaT = 0; if (fresh) { u.uReveal.value = 0; u.uOrigin.value.set(DEEP_X, LOWER + 1, -3); this.road.t0 = this.now + .6; this.road.span = 4.6; this.road.dur = 9; } this.refresh(); }
  rebuildRoad() { if (this.road) { this.scene.remove(this.road.o); dispose(this.road.o); this.road = null; const t = this.seaT; this.openSea(); this.seaT = t; } }

  title() { this.clear(); const u = roomUniforms(); u.uAO.value = 0; u.uOn.value = 0; u.uDir.value = .85; u.uReveal.value = 0; u.uOrigin.value.set(-3, 2, 14); this.island = this.view(buildIsland(), u, [0, 0, 0]); this.island.slow = 1; this.waterY = 0; shared.uFogFar.value = 150; }

  get here() { const a = this.g.d.at; return a.zone === 'house' ? this.views[a.c + ',' + a.r] : a.zone === 'deep' ? this.deep : this.road; }
  // which rooms could be seen from here, through doors that stand open
  refresh() {
    const g = this.g, at = g.d.at, on = new Set(); this.near = [];
    if (at.zone === 'house') { const q = [[at.c, at.r, 0]], vis = new Set([at.c + ',' + at.r]);
      while (q.length) { const [c, r, n] = q.shift(); const v = this.views[c + ',' + r]; if (!v) continue; on.add(v); if (n < 4) for (const l of v.leaves) { const p = this.pass[l.e]; if (!p) continue; if (g.d.open[l.e]) { on.add(p); const nc = c + DC[l.d], nr = r + DR[l.d], k = nc + ',' + nr; if (!vis.has(k)) { vis.add(k); q.push([nc, nr, n + 1]); } } } } }
    else { on.add(this.deep); if (this.road) on.add(this.road); }
    for (const v of [...Object.values(this.views), ...Object.values(this.pass), this.deep, this.road]) if (v) { v.o.visible = on.has(v); if (on.has(v)) this.near.push(v); }
    shared.uFogFar.value = at.zone === 'house' ? 70 : 62;
  }
  solids() { const out = []; for (const v of this.near) { if (Math.abs(v.pos[0] - this.cam.position.x) > 14 && v !== this.road) continue; out.push(...v.solids); for (const l of v.leaves) if (!this.g.d.open[l.e]) out.push(l.solid); }
    if (this.g.d.at.zone !== 'house' && !this.g.s.sea) out.push([DEEP_X - 2.2, -4.9, DEEP_X + 2.2, -4.5]); return out; }
  floorAt(x, z) {
    if (x > DEEP_X / 2) return LOWER; const f = -z / PITCH, r = Math.max(0, Math.min(ROWS - 1, Math.round(f))), off = (f - r) * PITCH; // off > 0 is north of this room's middle
    const up = off > 4.7 ? (off - 4.7) / 1.6 : off < -4.7 ? (off + 4.7) / 1.6 : 0;
    const raw = r + up; return Math.max(0, Math.min(ROWS - 1, raw)) * RISE;
  }
  cellAt(x, z) { const c = Math.round(x / PITCH) + START.c, r = Math.round(-z / PITCH), [X, , Z] = place(c, r); return inside(c, r) && Math.abs(x - X) < 4.35 && Math.abs(z - Z) < 4.35 ? { c, r } : null; }

  pick() { // what the crosshair is on
    const o = this.cam.position, f = this._f ||= new THREE.Vector3(), t = this._t ||= new THREE.Vector3(); this.cam.getWorldDirection(f); let best = null, bs = 9;
    const vs = this.g.d.at.zone === 'house' ? [this.here] : [this.deep, this.road].filter(Boolean);
    for (const v of vs) for (const a of v.acts) { t.copy(a.w).sub(o); const along = t.dot(f), dist = t.length(); if (along < 0 || dist > (a.far || 3.1)) continue; const perp = Math.sqrt(Math.max(0, dist * dist - along * along)); if (perp > a.r) continue;
      const s = perp / a.r + along * .12 - (a.item ? .5 : 0) + a.r * .25; if (s < bs) { const l = typeof a.label === 'function' ? a.label() : a.label; if (l) { bs = s; best = { ...a, text: l, src: a }; } } }
    return best;
  }

  frame(t, dt) {
    this.now = t; shared.uTime.value = t; const g = this.g;
    if (!this.island && g) this.waterY += (g.water - this.waterY) * Math.min(1, dt * .9);
    shared.uWater.value = this.waterY; this.water.position.set(this.cam.position.x, this.waterY + Math.sin(t * .8) * .015, this.cam.position.z); this.sky.position.copy(this.cam.position);
    if (!this.island) for (const v of this.near || []) if (v.u.uReveal.value < 50 && v.t0 !== undefined) { const k = (t - v.t0) / (v.dur || 2.8); v.u.uReveal.value = this.calm || k >= 1 ? 99 : Math.max(0, k) * (v.span || 1); }
    if (this.island && this.island.t0 === undefined) this.island.t0 = t;
    if (this.island) { const k = Math.min(1, Math.max(0, (t - this.island.t0) / 4)); this.island.u.uReveal.value = this.calm || k >= 1 ? 99 : ease(k) * 3.6; this.near = []; }
    if (g && !this.island) {
      for (const v of this.near) for (const l of v.leaves) { const to = g.d.open[l.e] ? 1 : 0; l.t += Math.sign(to - l.t) * Math.min(Math.abs(to - l.t), dt * 1.7); l.m.rotation.y = l.base + ease(l.t) * 1.62; }
      const v = this.here; if (v) { const s = v.sub;
        if (s.bottle) { s.bottle.visible = !g.s.tallies.lindqvist; s.bottle.position.y = Math.max(-10.8, this.waterY - v.pos[1]) + Math.sin(t * 1.3) * .03; s.bottle.rotation.y = t * .2; }
        for (const n of ['great', 'little', 'middle']) if (s[n]) { const q = v['sw' + n]; s[n].rotation.x = q ? Math.sin((t - q) * 5) * .4 * Math.exp(-(t - q) * .7) : 0; }
        if (s.lever) s.lever.rotation.x += ((g.d.used.pump ? .8 : 0) - s.lever.rotation.x) * Math.min(1, dt * 3);
        if (s.lens && g.s.lit) s.lens.rotation.y = t * .42;
        if (s.hands) { const [h, m] = g.d.hands || (g.s.tallies.pugh ? [4, 10] : [9, 30]); s.hands.rotation.x = ((h % 12 + m / 60) / 12) * 2 * PI; s.minute.rotation.x = (m / 60) * 2 * PI; s.hands.scale.setScalar(1); }
        if (v.id === 'lamp' && g.s.lit) { const p = t % 15, on = p < 6 && p % 1.5 < .7; v.u.uOn.value += ((on ? 1.5 : .55) - v.u.uOn.value) * Math.min(1, dt * 12); } }
      if (this.road) { this.seaT = Math.min(1, this.seaT + dt * .22); const a = ease(this.seaT) * 1.75; if (this.deep.sub.seaL) { this.deep.sub.seaL.rotation.y = a; this.deep.sub.seaR.rotation.y = -a; } }
    }
    this.r.render(this.scene, this.cam);
  }
  dark(on) { const v = this.here; v.u.uOn.value = on ? .04 : 1; v.o.traverse(m => { if (m.name === 'glow') m.visible = on; }); }
}
