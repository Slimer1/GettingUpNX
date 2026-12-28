// The house and its grounds in 3D: one view per drawn room, passages between them, an outside wall to every edge square, and what you can bump into.
import { THREE, Build, roomUniforms, shared, skyDome, dispose } from './gfx.js';
import { buildRoom, openOf, buildRegister, buildVillage, buildTower, buildCrown, buildLamp, buildPlot, buildGap, doorLeaf, FACE, HALF, TX, LAMP_Y, ROAD } from './rooms.js';
import { buildBay, buildRoof, buildTurrets, buildGrounds, lookOf, lie, keepIn, PLOT, STATUES, WALLZ, POSTS, DRAWERS } from './outside.js';
import { ROOMS, STREETS, START, TOWER, SOL, COLS, ROWS } from './data.js';
import { doorsOf, inside, edge, isEdge, DC, DR } from './rules.js';

export const PITCH = 11, DEEP_X = 500;
const PI = Math.PI, turn = (x, z, k) => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x, z]; };
const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const place = (c, r) => [(c - START.c) * PITCH, 0, -r * PITCH];
const ease = t => t * t * (3 - 2 * t), daylight = u => { u.uAO.value = 0; u.uOn.value = 0; u.uDir.value = .8; u.uSun.value = 2.7; u.uFogFar.value = 430; return u; };

function itemBuild(t) {
  const s = new Build(), g = { glow: .3, line: 1.3 };
  if (t === 'ink') { s.cyl(0, 0, 0, .085, .15, 0x2b4a86, g); s.cyl(0, .15, 0, .04, .06, 0x2b4a86, { ...g, seg: 8 }); s.cyl(0, .2, 0, .05, .05, 0xb99b6a, { seg: 8 }); s.box(0, .04, .085, .1, .07, .008, 0xf0efe2, g); }
  if (t === 'key') { s.ring(-.1, .02, 0, .06, .015, 0xd0a850, { ...g, rx: PI / 2 }); s.box(.06, .008, 0, .22, .025, .025, 0xd0a850, g); s.box(.14, .008, .04, .03, .02, .07, 0xd0a850, g); s.box(.09, .008, .035, .025, .02, .05, 0xd0a850, g); }
  if (t === 'coin') for (const [x, z, n] of [[0, 0, 4], [.11, .04, 2], [.02, .12, 1]]) for (let i = 0; i < n; i++) s.cyl(x + (i % 2) * .01, i * .022, z, .055, .018, 0xe0b04a, { ...g, seg: 12 });
  if (t === 'blot') { s.box(0, 0, 0, .3, .02, .22, 0xe58f9a, g); s.box(.02, .02, .01, .28, .012, .2, 0xf2b0b6, { ...g, ry: .15 }); }
  if (t === 'food') { s.cyl(0, 0, 0, .15, .015, 0xe9ece6, { seg: 14 }); s.ball(-.04, .09, .02, .075, 0xb4472f, g); s.cyl(-.04, .15, .02, .008, .05, 0x4a3427, { seg: 5 }); s.prism(.07, .015, -.02, .11, .08, .12, 0xe6c46a, g); }
  if (t === 'meal') { s.cyl(0, 0, 0, .2, .02, 0xe9ece6, { seg: 16 }); s.cyl(0, .02, 0, .14, .07, 0xc9954f, { ...g, top: 1.1 }); s.cyl(0, .09, 0, .155, .02, 0xd9ab63, g); s.cyl(0, .11, 0, .03, .04, 0xe6c98f, { seg: 6 }); }
  if (t === 'oil') { s.cyl(0, 0, 0, .13, .28, 0xc89a3e, { ...g, top: .8 }); s.cyl(0, .28, 0, .035, .12, 0xc89a3e, { ...g, seg: 7 }); s.ring(0, .3, 0, .11, .012, 0x3d474b); }
  if (t === 'card') { s.box(0, 0, 0, .34, .008, .17, 0xeadfb4, g); for (let i = 0; i < 10; i++) s.box(-.13 + i * .029, .009, ((i * 7) % 5 - 2) * .025, .012, .002, .022, 0x26343a, { line: 0 }); s.box(-.15, .001, -.07, .05, .012, .05, 0xeadfb4, { ry: .78 }); }
  if (t === 'spade') { s.cyl(-.15, .03, 0, .022, .8, 0x9b7a50, { ...g, rz: PI / 2, mid: true, seg: 7 }); s.box(.38, .01, 0, .32, .03, .22, 0x7d8b90, g); s.box(-.56, .02, 0, .04, .03, .16, 0x9b7a50, g); }
  if (t === 'hammer') { s.cyl(-.1, .05, 0, .024, .8, 0x9b7a50, { ...g, rz: PI / 2, mid: true, seg: 7 }); s.box(.32, 0, 0, .16, .15, .34, 0x6d7a80, g); for (const z of [-.18, .18]) s.box(.32, -.005, z, .18, .16, .03, 0x93a0a3, g); }
  return s;
}
const TAKE = { ink: 'Take the ink', key: 'Take the key', coin: 'Take the coins', blot: 'Take the blotter', food: 'Eat it', meal: 'Sit down and eat it', oil: 'Take the lamp oil', card: 'Take the punch card', spade: 'Take the spade', hammer: 'Take the sledgehammer' };

export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; THREE.ColorManagement.enabled = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(72, 1, .05, 900); this.cam.rotation.order = 'YXZ';
    this.sky = skyDome(); this.scene.add(this.sky); this.empty(); this.ratio = Math.min(devicePixelRatio || 1, 2);
  }
  empty() { this.views = {}; this.pass = {}; this.bays = {}; this.near = []; for (const k of ONE) this[k] = null; }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 84 : 72; this.cam.updateProjectionMatrix(); this.r.getDrawingBufferSize(shared.uRes.value); shared.uRes.value.multiplyScalar(1 / this.ratio); }

  load(g, api) { this.g = g; this.api = api; this.clear();
    for (const k in g.d.grid) { const [c, r] = k.split(',').map(Number); this.addRoom(c, r); }
    this.exterior(); this.addLodge(); this.lamp = this.view(buildLamp({ g, api }), daylight(roomUniforms()), [TX[0], LAMP_Y, TX[1]]); this.lamp.u.uLampCol.value.set(0xa8ffc8); this.lamp.u.uLamp.value.set(TX[0], LAMP_Y + 2, TX[1]);
    this.addDeep(); this.warm(); this.refresh(); }
  warm() { // send everything to the graphics card now, so nothing is still arriving when you first look at it
    const was = [], rt = new THREE.WebGLRenderTarget(4, 4); this.scene.traverse(m => { was.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; }); this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); rt.dispose(); for (const [m, v, f] of was) { m.visible = v; m.frustumCulled = f; } }
  get all() { return [...Object.values(this.views), ...Object.values(this.views).flatMap(v => v.ann || []), ...Object.values(this.pass), ...Object.values(this.bays), ...ONE.map(k => this[k])].filter(Boolean); }
  drop(v) { if (v) { this.scene.remove(v.o); dispose(v.o); } }
  clear() { for (const v of this.all) this.drop(v); this.empty(); this.titling = false; }

  view(b, u, pos, k = 0, chunk) {
    const o = b.mesh(u, { chunk }); o.position.set(...pos); o.rotation.y = -k * PI / 2;
    const v = { o, u, b, k, pos, sub: {}, items: [], leaves: [], acts: [] };
    for (const s of b.subs || []) { const m = s.build.mesh(u, { shadow: false }); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry || 0; o.add(m); v.sub[s.name] = m; }
    v.solids = b.solids.map(([x0, z0, x1, z1]) => { const a = turn(x0, z0, k), c = turn(x1, z1, k); return [Math.min(a[0], c[0]) + pos[0], Math.min(a[1], c[1]) + pos[2], Math.max(a[0], c[0]) + pos[0], Math.max(a[1], c[1]) + pos[2]]; });
    o.updateMatrixWorld(true); v.acts = b.acts.map(a => ({ ...a, w: a.p.clone().applyMatrix4(o.matrixWorld) }));
    this.scene.add(o); return v;
  }
  dress(v, cell, room, x) { // lay out what's there to be picked up
    const b = v.b, u = v.u;
    const first = x ? cell.items.findIndex(i => i.x) : 0; cell.items.forEach((it, i) => { if (it.got || !!it.x !== !!x) return; const s = b.spots[(i - first) % Math.max(1, b.spots.length)] || [1.5, .02, 1.5], m = itemBuild(it.t).mesh(u, { shadow: false }); m.position.set(...s); m.rotation.y = i * 1.3; m.scale.setScalar(1.15); v.o.add(m); m.updateMatrixWorld(true);
      const w = new THREE.Vector3(0, .1, 0).applyMatrix4(m.matrixWorld), a = { w, r: .32, item: 1, label: () => TAKE[it.t], run: () => { v.o.remove(m); v.acts.splice(v.acts.indexOf(a), 1); this.api.take(cell, i); } }; v.acts.push(a); }); }
  leaf(v, d, w, e, col, label, run, exit) {
    const lm = doorLeaf(new Build(), col).mesh(v.u, { shadow: false }), rt = [[1, 0], [0, 1], [-1, 0], [0, -1]][d], pos = v.pos;
    lm.position.set(DV[d][0] * (HALF + .1) - rt[0] * .74, 0, DV[d][1] * (HALF + .1) - rt[1] * .74); lm.rotation.y = FACE[d]; v.o.add(lm);
    const p = new THREE.Vector3(DV[w][0] * (HALF + (exit ? .6 : 0)) + pos[0], 1.25, DV[w][1] * (HALF + (exit ? .6 : 0)) + pos[2]), q = [DV[w][0] * HALF + pos[0], DV[w][1] * HALF + pos[2]];
    v.leaves.push({ m: lm, d: w, e, base: FACE[d], t: this.g.d.open[e] ? 1 : 0, solid: [q[0] - (w % 2 ? .1 : .8), q[1] - (w % 2 ? .8 : .1), q[0] + (w % 2 ? .1 : .8), q[1] + (w % 2 ? .8 : .1)] });
    v.acts.push({ w: p, r: exit ? 1 : .75, door: w, exit, label, run }); }
  addRoom(c, r, from) {
    const g = this.g, cell = g.cell(c, r), room = ROOMS[cell.id], u = roomUniforms(room.lamp), pos = place(c, r);
    const arch = g.arch(c, r), open = openOf(room, cell.k, w => inside(c + DC[w], r + DR[w]), arch === null ? 'wall' : g.s.grown[cell.id] ? 'breach' : 'weak'), b = buildRoom({ g, api: this.api, cell }, open);
    const v = this.view(b, u, pos, cell.k); v.c = c; v.r = r; v.id = cell.id; v.outs = open.map((k, d) => [k, (d + cell.k) % 4]).filter(([k]) => !/wall|door|weak|breach/.test(k));
    const H = room.tall || 4; u.uH.value = H; u.uPat.value = room.open ? 0 : room.pat; u.uAcc.value.set(room.acc); u.uLamp.value.set(pos[0], H - 1.25, pos[2]);
    if (room.open) { u.uOn.value = .25; u.uDir.value = .62; u.uLamp.value.y = 6; } else if (v.outs.some(([k]) => /glass/.test(k))) { u.uDir.value = .22; u.uSun.value = 1.25; } else if (v.outs.some(([k]) => k === 'arch')) { u.uDir.value = .3; u.uSun.value = 1.4; } else if (v.outs.length) u.uDir.value = .08;
    if (cell.dark) u.uOn.value = .04;
    open.forEach((k, d) => { const w = (d + cell.k) % 4, e = edge(c, r, w);
      if (k === 'door') this.leaf(v, d, w, e, room.street ? STREETS[room.street].door : cell.id === 'stair' ? 0x5d6b70 : cell.id === 'hall' ? 0x5b3b2a : 0x8a6a48, () => this.api.doorLabel(c, r, w), () => this.api.door(c, r, w));
      else if (/exit/.test(k)) this.leaf(v, d, w, e, cell.id === 'hall' ? 0x3d5a50 : 0x4f6a66, () => this.api.doorLabel(c, r, w), () => this.api.door(c, r, w), 1); });
    this.dress(v, cell, room);
    if (c === SOL.buried.c && r === SOL.buried.r && !g.s.tallies.okafor) { const free = [[-1.9, 3.7], [1.9, 3.7], [-1.3, 2.6], [1.3, 2.6], [0, 1.4], [0, -1.6]].find(([x, z]) => !b.solids.some(s => x + .5 > s[0] && x - .5 < s[2] && z + .2 > s[1] && z - .2 < s[3])) || [0, 3];
      const m = new Build().box(0, 0, 0, .9, .035, .28, 0xa88a62, { ry: .12, line: 1.3 }).mesh(u, { shadow: false }); m.position.set(free[0], .02, free[1]); v.o.add(m); m.updateMatrixWorld(true);
      const a = { w: new THREE.Vector3().applyMatrix4(m.matrixWorld), r: .5, label: () => 'Lift the loose board', run: () => { m.position.x += .5; m.rotation.y = .6; v.acts.splice(v.acts.indexOf(a), 1); this.api.found('okafor'); } }; v.acts.push(a); }
    if (from) { u.uReveal.value = 0; v.t0 = this.now; const [dx, dz] = DV[(from.d + 2) % 4]; u.uOrigin.value.set(pos[0] + dx * 5.4, 1.1, pos[2] + dz * 5.4); }
    this.views[c + ',' + r] = v; if (arch !== null && g.s.grown[cell.id]) this.annex(v, cell, arch);
    for (let w = 0; w < 4; w++) this.link(c, r, w, from);
    if (this.roof) for (let w = 0; w < 4; w++) if (!inside(c + DC[w], r + DR[w])) this.bay(c, r, w);
    return v;
  }
  // The space behind a broken arch. It lies where the next room along would be, which is no trouble: from inside one you can't see the other.
  annex(v, cell, w) { const R = ROOMS[ROOMS[cell.id].annex], u = roomUniforms(R.lamp), pos = place(v.c + DC[w], v.r + DR[w]), a = this.view(buildRoom({ g: this.g, api: this.api, cell: { id: R.id, k: 0, items: [] } }, ['wall', 'wall', 'breach', 'wall']), u, pos, w), u2 = roomUniforms(); u.uPat.value = R.pat; u.uAcc.value.set(R.acc); u.uLamp.value.set(pos[0], 2.75, pos[2]); u2.uAO.value = 0; u2.uOn.value = .7; u2.uLamp.value.set((pos[0] + v.pos[0]) / 2, 2.4, (pos[2] + v.pos[2]) / 2);
    this.dress(a, cell, R, 1); v.ann = [a, this.view(buildGap(), u2, pos, w)]; v.arch = w; }
  smash(c, r) { const k = c + ',' + r, old = this.views[k], g = this.g, id = old.id;
    for (const q in this.views) { const v = this.views[q]; if (v.id !== id) continue; const at = v.leaves.map(l => l.t); this.drop(v); (v.ann || []).forEach(a => this.drop(a)); const n = this.addRoom(v.c, v.r); n.leaves.forEach((l, i) => { l.t = at[i]; }); }
    const v = this.views[k], w = v.arch, [dx, dz] = DV[w], X = v.pos[0] + dx * 4.4, Z = v.pos[2] + dz * 4.4; for (const a of v.ann) { a.u.uReveal.value = 0; a.t0 = this.now + .35; a.u.uOrigin.value.set(X, 1, Z); }
    this.debris = Array.from({ length: 30 }, (_, i) => { const m = new Build().box(0, -.1, 0, .4, .2, .2, 0xb5765a, { jitter: .18, line: .8 }).mesh(v.u, { shadow: false }), s = Math.random() * 2.4 - 1.2; m.position.set(X + dz * s, .2 + Math.random() * 2.3, Z + dx * s); this.scene.add(m); return { m, v: [-dx * (Math.random() * 2.6 - .6) + (Math.random() - .5), 1 + Math.random() * 2, -dz * (Math.random() * 2.6 - .6) + (Math.random() - .5)], r: Math.random() * 8 - 4 }; }); this.debrisT = 0; this.refresh(); }
  rubble(dt) { if (!this.debris) return; this.debrisT += dt; for (const b of this.debris) { b.v[1] -= 11 * dt; const p = b.m.position; p.x += b.v[0] * dt; p.y += b.v[1] * dt; p.z += b.v[2] * dt; b.m.rotation.x += b.r * dt; b.m.rotation.y += b.r * dt * .7; if (p.y < .1) { p.y = .1; b.v = [b.v[0] * .5, Math.abs(b.v[1]) > 1 ? -b.v[1] * .25 : 0, b.v[2] * .5]; b.r *= .4; if (this.debrisT > 1) b.m.scale.setScalar(Math.max(.01, 1.9 - this.debrisT)); } } if (this.debrisT > 1.95) { for (const b of this.debris) { this.scene.remove(b.m); dispose(b.m); } this.debris = null; } }
  link(c, r, w, from) { // the short passage between two rooms whose doors meet
    const nc = c + DC[w], nr = r + DR[w], e = edge(c, r, w), g = this.g; if (this.pass[e] || !inside(nc, nr)) return;
    const a = g.cell(c, r), b = g.cell(nc, nr); if (!b || !doorsOf(a.id, a.k).includes(w) || !doorsOf(b.id, b.k).includes((w + 2) % 4)) return;
    const north = w % 2 === 0, p0 = place(c, r), p1 = place(nc, nr), b1 = new Build(), W = 0xb9c0b6, D = 0x5c6f70;
    b1.at(0, 0, north ? PI / 2 : 0); b1.box(0, -.1, 0, 2.1, .1, 1.7, 0x9a8a70); for (const s of [-1, 1]) { b1.box(0, 0, s * .86, 2, 2.75, .12, W, { line: .5 }); b1.box(0, 1, s * .79, 2, .09, .04, D); } b1.box(0, 2.75, 0, 2, .08, 1.8, 0xc9ccc2, { line: 0 }); b1.home();
    const u = roomUniforms(); u.uAO.value = 0; const pos = [(p0[0] + p1[0]) / 2, 0, (p0[2] + p1[2]) / 2]; u.uLamp.value.set(pos[0], 2.6, pos[2]); u.uOn.value = .75;
    const v = this.view(b1, u, pos); v.solids = [-1, 1].map(s => north ? [pos[0] + s * .86 - .1, pos[2] - 1, pos[0] + s * .86 + .1, pos[2] + 1] : [pos[0] - 1, pos[2] + s * .86 - .1, pos[0] + 1, pos[2] + s * .86 + .1]);
    if (from) { u.uReveal.value = 0; v.t0 = this.now - .35; const [dx, dz] = DV[(from.d + 2) % 4]; const q = place(c, r); u.uOrigin.value.set(q[0] + dx * 6.3, 1.1, q[2] + dz * 6.3); }
    this.pass[e] = v;
  }

  // ---- outside
  bay(c, r, w) { const k = `${c},${r},${w}`, v = this.views[c + ',' + r], o = v?.outs.find(x => x[1] === w); this.drop(this.bays[k]); const kind = v?.id === 'hall' && w === 2 ? 'front' : !o ? 'blind' : /exit/.test(o[0]) ? 'exit' : o[0]; this.bays[k] = this.view(buildBay(kind, lookOf(c, r, w), v && ROOMS[v.id]), daylight(roomUniforms()), place(c, r), w); }
  exterior() { const g = this.g; for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) for (let w = 0; w < 4; w++) if (!inside(c + DC[w], r + DR[w])) this.bay(c, r, w);
    this.roof = this.view(buildRoof(), daylight(roomUniforms()), [0, 0, 0], 0, 40); this.turrets = this.view(buildTurrets(), daylight(roomUniforms()), [0, 0, 0], 0, 30); this.tower = this.view(buildTower(), daylight(roomUniforms()), [TX[0], 0, TX[1]]); this.crown = this.view(buildCrown(g.s.lit), daylight(roomUniforms()), [TX[0], 0, TX[1]]);
    this.grounds = this.view(buildGrounds({ g, api: this.api }), daylight(roomUniforms()), [0, 0, 0], 0, 44); for (const id of ['W', 'E']) this.gateTo(id, g.s.gates[id] ? 1 : 0); this.lodgeT = g.s.lodge ? 1 : 0; this.postT = POSTS.map(k => g.s.posts[k] ? 1 : 0); this.drawT = g.s.statues ? 1 : 0; }
  gateTo(id, t) { this['g' + id] = t; const m = this.grounds.sub['gate' + id]; if (m) m.rotation.y = t * 1.5; }
  addLodge(from) { this.drop(this.lodge); const g = this.g, l = g.d.lodge, pos = [PLOT[0], 0, PLOT[1]];
    if (!l) { this.lodge = this.view(buildPlot({ g, api: this.api }), daylight(roomUniforms()), pos); return; }
    const room = ROOMS[l.id], u = roomUniforms(room.lamp), open = ['wall', 'wall', 'exit', 'wall'], v = this.lodge = this.view(buildRoom({ g, api: this.api, cell: l }, open), u, pos); v.id = l.id; u.uPat.value = room.pat; u.uAcc.value.set(room.acc); u.uLamp.value.set(pos[0], 2.75, pos[2]); u.uFogFar.value = 300; u.uDir.value = .2;
    this.leaf(v, 2, 2, 'lodge', 0x4f6a66, () => g.d.open.lodge ? null : 'Open the door', () => this.api.lodgeDoor(), 1); this.dress(v, l, room);
    if (from) { u.uReveal.value = 0; v.t0 = this.now; v.dur = 3.6; v.span = 1.35; u.uOrigin.value.set(pos[0], 1, pos[2] + 7); } }
  get east() { return this.cam.position.x > 6.6; }
  side() { const z = this.cam.position.z, x = this.cam.position.x; return Math.abs(x) > 38 && z < WALLZ; } // on the garden side of the garden gates

  addDeep() { const u = roomUniforms(); this.deep = this.view(buildRegister({ g: this.g, api: this.api }), u, [DEEP_X, 0, 0]); u.uLamp.value.set(DEEP_X, 2.75, 0); if (this.g.s.great) { this.openGreat(); this.greatT = 1; } }
  openGreat(fresh) { if (this.road) return; const u = daylight(roomUniforms()); u.uFogFar.value = 260; this.road = this.view(buildVillage({ g: this.g, api: this.api }), u, [DEEP_X, 0, -4.75]); this.greatT = 0; if (fresh) { u.uReveal.value = 0; u.uOrigin.value.set(DEEP_X, 1, -3); this.road.t0 = this.now + .6; this.road.span = 4.6; this.road.dur = 9; } this.refresh(); }
  rebuildRoad() { if (this.road) { this.drop(this.road); this.road = null; const t = this.greatT; this.openGreat(); this.greatT = t; } }

  title(g, api) { this.g = g; this.api = api; this.clear(); this.titling = true; this.exterior(); this.addLodge(); for (const v of this.all) { v.u.uReveal.value = 0; v.u.uOrigin.value.set(-4, 1, 22); } this.t0 = undefined; this.near = this.all; }

  get here() { const a = this.g.d.at; return a.zone === 'house' ? this.views[a.c + ',' + a.r] : a.zone === 'deep' ? this.deep : a.zone === 'road' ? this.road : a.zone === 'lodge' ? this.lodge : a.zone === 'lamp' ? this.lamp : this.grounds; }
  // which rooms could be seen from here, through doors that stand open and out of windows
  refresh() {
    const g = this.g, at = g.d.at, on = new Set(), vis = new Set(), q = [], add = (c, r, n) => { const k = c + ',' + r; if (!vis.has(k)) { vis.add(k); q.push([c, r, n]); } }, out = () => { on.add(this.grounds); on.add(this.lodge); }; if (this.titling) return;
    const h0 = at.zone === 'house' && this.views[at.c + ',' + at.r], beyond = v => (v.c + DC[v.arch]) + ',' + (v.r + DR[v.arch]), cov = h0?.ann ? beyond(h0) : null; if (cov) vis.add(cov);
    const flood = () => { while (q.length) { const [c, r, n] = q.shift(), v = this.views[c + ',' + r]; if (!v) continue; on.add(v); if (n < 4) for (const l of v.leaves) { const p = this.pass[l.e]; if (!p || !g.d.open[l.e] || (c + DC[l.d]) + ',' + (r + DR[l.d]) === cov) continue; on.add(p); add(c + DC[l.d], r + DR[l.d], n + 1); } } };
    if (at.zone === 'house') { add(at.c, at.r, 0); flood(); // everything out of doors is standing ready before you reach the door, not after
      const h = this.here, rooms = [...on].filter(v => v.outs), sky = rooms.some(v => ROOMS[v.id].open), ready = v => v.outs.some(([k, w]) => v === h && v.id !== 'hall' || !/exit/.test(k) || g.d.open[edge(v.c, v.r, w)]), from = rooms.filter(ready);
      if (from.length) { out(); for (const v of [this.turrets, this.tower, this.crown]) on.add(v); if (!sky) on.add(this.roof); const sides = new Set(from.flatMap(v => v.outs.map(o => o[1]))); if (!ROOMS[h.id].open) for (const k in this.bays) if (sides.has(+k.slice(-1))) { on.add(this.bays[k]); }
        for (const v of Object.values(this.views)) if (v.outs.some(([, w]) => sides.has(w)) && !on.has(v)) { on.add(v); } }
      if (sky) { on.add(this.tower); on.add(this.crown); } }
    else if (at.zone === 'out' || at.zone === 'lodge') { out(); for (const v of [this.roof, this.turrets, this.tower, this.crown, ...Object.values(this.bays)]) on.add(v); for (const v of Object.values(this.views)) if (v.outs.length) add(v.c, v.r, 3); flood(); }
    else if (at.zone === 'lamp') { out(); for (const v of [this.lamp, this.roof, this.turrets, this.tower, ...Object.values(this.bays)]) on.add(v); }
    else { on.add(this.deep); if (this.road) on.add(this.road); }
    if (cov) on.delete(this.views[cov]); for (const v of [...on]) if (v.ann && (v === h0 || !on.has(this.views[beyond(v)]))) for (const a of v.ann) on.add(a);
    this.near = []; for (const v of this.all) { v.o.visible = on.has(v); if (on.has(v)) this.near.push(v); }
  }
  solids() { const out = [], z = this.g.d.at.zone, p = this.cam.position; if (z === 'lamp') return out;
    const close = v => Math.abs(v.pos[0] - p.x) < 14 && Math.abs(v.pos[2] - p.z) < 14;
    for (const v of this.near) { if (v === this.roof || v === this.turrets || v === this.tower || v === this.crown) continue; if (v !== this.road && v !== this.grounds && !close(v)) continue; for (const s of v.solids) if (s[0] < p.x + 3 && s[2] > p.x - 3 && s[1] < p.z + 3 && s[3] > p.z - 3) out.push(s); for (const l of v.leaves) if (!this.g.d.open[l.e]) out.push(l.solid); }
    if (z === 'deep' && !this.g.s.great) out.push([DEEP_X - 2.2, -4.9, DEEP_X + 2.2, -4.5]);
    if (z === 'out') { for (const [id, x] of [['W', -50], ['E', 50]]) if (!this.g.s.gates[id]) out.push([x - 1.2, WALLZ - .15, x + 1.2, WALLZ + .15]); if (!this.g.s.lodge) out.push([PLOT[0] - 1.1, PLOT[1] + 8.8, PLOT[0] + 1.1, PLOT[1] + 9.2]); }
    return out; }
  clamp(p) { const z = this.g?.d.at.zone; if (z === 'lamp') { let x = p.x - TX[0], y = p.z - TX[1], d = Math.hypot(x, y) || .01, k = Math.max(1.3, Math.min(3.2, d)) / d; p.x = TX[0] + x * k; p.z = TX[1] + y * k; } else if (z === 'road') p.z = Math.max(p.z, -4.75 - ROAD + 1); else if (z === 'out') keepIn(p, this.g.s.posts); }
  floorAt(x, z) { const at = this.g?.d.at.zone; return at === 'lamp' ? LAMP_Y : at === 'out' ? lie(x, z) : 0; }
  where(x, z) { // which place these feet are in, or null on a threshold
    if (x > DEEP_X / 2) return { zone: z < -4.9 ? 'road' : 'deep' }; if (this.g.d.at.zone === 'lamp') return { zone: 'lamp' };
    const now = this.g.d.at, h = now.zone === 'house' && this.views[now.c + ',' + now.r]; if (h?.ann) { const [dx, dz] = DV[h.arch], ax = x - h.pos[0], az = z - h.pos[2], on = ax * dx + az * dz; if (on > 4.35 && on < 15.7 && Math.abs(ax * dz - az * dx) < 4.6) return { zone: 'house', c: now.c, r: now.r }; } // still the same room, only more of it
    const c = Math.round(x / PITCH) + START.c, r = Math.round(-z / PITCH), [X, , Z] = place(c, r); if (inside(c, r)) return Math.abs(x - X) < 4.35 && Math.abs(z - Z) < 4.35 && this.g.cell(c, r) ? { zone: 'house', c, r } : z > 6 || z < -61 || Math.abs(x) > 39 ? { zone: 'out' } : null;
    const lx = Math.abs(x - PLOT[0]), lz = z - PLOT[1]; if (this.g.d.lodge && lx < 4.9 && Math.abs(lz) < 5) return lx < 4.35 && Math.abs(lz) < 4.35 ? { zone: 'lodge' } : null; return z > 6 || z < -61 || Math.abs(x) > 39 ? { zone: 'out' } : null; }

  pick() { // what the crosshair is on
    const o = this.cam.position, f = this._f ||= new THREE.Vector3(), t = this._t ||= new THREE.Vector3(), z = this.g.d.at.zone; this.cam.getWorldDirection(f); let best = null, bs = 9;
    const vs = z === 'out' ? [this.grounds, this.lodge, ...Object.values(this.views)] : z === 'deep' || z === 'road' ? [this.deep, this.road].filter(Boolean) : [this.here, ...(this.here.ann || [])];
    for (const v of vs) for (const a of v.acts) { if (z === 'out' && (v.c !== undefined || v === this.lodge && this.g.d.lodge) && !a.exit) continue; t.copy(a.w).sub(o); const along = t.dot(f), dist = t.length(); if (along < 0 || dist > (a.far || (a.exit ? 4 : 3.1))) continue; const perp = Math.sqrt(Math.max(0, dist * dist - along * along)); if (perp > a.r) continue;
      const s = perp / a.r + along * .12 - (a.item ? .5 : 0) + a.r * .25; if (s < bs) { const l = typeof a.label === 'function' ? a.label() : a.label; if (l) { bs = s; best = { ...a, text: l, src: a }; } } }
    return best;
  }

  frame(t, dt) {
    this.now = t; shared.uTime.value = t; const g = this.g; this.sky.position.copy(this.cam.position);
    if (this.titling) { this.t0 ??= t + .3; const k = Math.max(0, (t - this.t0) / 7.5), v = this.calm || k >= 1 ? 99 : k * .7 + k * k * k * 15; for (const x of this.near) x.u.uReveal.value = v; }
    else for (const v of this.near) if (v.u.uReveal.value < 50 && v.t0 !== undefined) { const k = (t - v.t0) / (v.dur || 2.8); v.u.uReveal.value = this.calm || k >= 1 ? 99 : Math.max(0, k) * (v.span || 1); }
    if (g && !this.titling && g.d.at.zone === 'out') { const p = this.cam.position, face = [p.z < -59, p.x > 37, p.z > 4, p.x < -37]; for (const k in this.bays) this.bays[k].o.visible = face[k.slice(-1)]; } // only the sides of the house you could see
    if (g && !this.titling) {
      for (const v of this.near) for (const l of v.leaves) { const to = g.d.open[l.e] ? 1 : 0; l.t += Math.sign(to - l.t) * Math.min(Math.abs(to - l.t), dt * 1.7); l.m.rotation.y = l.base + ease(l.t) * 1.62; }
      const v = this.here; if (v) { const s = v.sub;
        for (const n of ['great', 'little', 'middle']) if (s[n]) { const q = v['sw' + n]; s[n].rotation.x = q ? Math.sin((t - q) * 5) * .4 * Math.exp(-(t - q) * .7) : 0; }
        if (s.lens && g.s.lit) s.lens.rotation.y = t * .42; if (s.under) s.under.rotation.y = g.s.lit ? -.9 : 0;
        if (s.hands) { const [h, m] = g.d.hands || (g.s.tallies.pugh ? [4, 10] : [9, 30]); s.hands.rotation.set(0, s.minute.rotation.y, 0, 'YXZ'); s.hands.rotation.z = -((h % 12 + m / 60) / 12) * 2 * PI; s.minute.rotation.order = 'YXZ'; s.minute.rotation.z = -(m / 60) * 2 * PI; } }
      const p = t % 15, on = p < 6 && p % 1.5 < .7; if (g.s.lit) { const m = this.crown.u.uDir; m.value += ((on ? 1.5 : .8) - m.value) * Math.min(1, dt * 12); if (g.d.at.zone === 'lamp') this.lamp.u.uOn.value += ((on ? .9 : .1) - this.lamp.u.uOn.value) * Math.min(1, dt * 12); }
      if (this.near.includes(this.grounds)) { const s = this.grounds.sub; STATUES.forEach(([, , ry], i) => { const m = s['statue' + i], to = ry + g.s.faces[i] * PI / 2; m.rotation.y = m._t === undefined ? to : m.rotation.y; m._t = to; let d = (to - m.rotation.y) % (2 * PI); if (d < -.01) d += 2 * PI; m.rotation.y += Math.min(d, dt * 1.3); });
        for (const id of ['W', 'E']) if (g.s.gates[id] && this['g' + id] < 1) this.gateTo(id, Math.min(1, this['g' + id] + dt)); this.lodgeT = Math.min(1, this.lodgeT + (g.s.lodge ? dt * .6 : 0)); s.lodgegate.rotation.y = this.lodgeT * 1.7;
        POSTS.forEach((k, i) => { const m = s['post' + i]; m._y ??= m.position.y; if (g.s.posts[k]) this.postT[i] = Math.min(1, this.postT[i] + dt * .22); const q = this.postT[i]; m.position.y = m._y - ease(q) * (2.4 + i * .42) + (q > 0 && q < 1 ? Math.sin(t * 60) * .008 : 0); m.visible = q < 1; }); // stone goes down slowly
        if (g.s.statues) this.drawT = Math.min(1, this.drawT + dt * .45); STATUES.forEach((_, i) => { const on = g.s.statues && g.s.plinth === i, d = s['drawer' + i], p = s['prize' + i], q = on ? ease(this.drawT) * .62 : 0; for (const [m, k] of [[d, 0], [p, 1]]) { m._p ??= m.position.clone(); m.position.copy(m._p); m.position.x += Math.sin(DRAWERS[i]) * (q - k * .45); m.position.z += Math.cos(DRAWERS[i]) * (q - k * .45); } p.visible = on && !g.s.drawer && this.drawT > .2; });
        POSTS.forEach((k, i) => { const m = s['arm' + i]; m.scale.setScalar(g.d.street === k ? 1.12 : 1); });
        for (const k in s) if (/^(apple|mound)/.test(k)) s[k].visible = !(k[0] === 'a' ? g.d.picked : g.d.dug)[+k.slice(5)]; }
      if (this.road) { this.greatT = Math.min(1, this.greatT + dt * .22); const a = ease(this.greatT) * 1.75; if (this.deep.sub.greatL) { this.deep.sub.greatL.rotation.y = a; this.deep.sub.greatR.rotation.y = -a; } }
    }
    this.rubble(dt); this.r.render(this.scene, this.cam);
  }
  dark(on) { const v = this.here; v.u.uOn.value = on ? .04 : 1; v.o.traverse(m => { if (m.name === 'glow') m.visible = on; }); }
}
const ONE = ['roof', 'turrets', 'tower', 'crown', 'grounds', 'lodge', 'lamp', 'deep', 'road'];
