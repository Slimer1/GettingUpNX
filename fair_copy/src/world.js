// The house and its grounds in 3D: one view per drawn room, passages between them, an outside wall to every edge square, and what you can bump into.
import { THREE, Build, roomUniforms, shared, skyDome, dispose } from './gfx.js';
import { buildRoom, openOf, buildRegister, buildVillage, buildTower, buildCrown, buildPen, buildEyrie, EYR, EY, buildPlot, buildGap, doorLeaf, FACE, HALF, TX, PEN_Y, ROAD } from './rooms.js';
import { buildBay, buildRoof, buildTurrets, buildLoft, buildCap, buildCourt, buildGrounds, lookOf, lie, keepIn, PLOT, GATEX, CUT, STATUES, WALLZ, POSTS, DRAWERS, TURRETS } from './outside.js';
import { itemBuild, TALL } from './items.js'; import { MOVES, DEEP, pieces } from './ways.js';
import { WELL } from './stairs.js'; import { UP, FL, BLOCK, STAIRS, isUp, rowOf, ROOMS, STREETS, START, TOWER, SOL, WEST, EAST, ROWS, HX, BACK, ITEMS } from './data.js';
import { doorsOf, inside, edge, isEdge, DC, DR } from './rules.js';

export const PITCH = 11, DEEP_X = 500;
const PI = Math.PI, turn = (x, z, k) => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x, z]; };
const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const place = (c, r) => [(c - START.c) * PITCH, isUp(r) ? FL : 0, -rowOf(r) * PITCH];
const LID = FL - .6; // things on the ground floor stop being in your way about here, and things upstairs start
const far = b => { b.far = 1; return b; };
const ease = t => t * t * (3 - 2 * t), daylight = u => { u.uAO.value = 0; u.uOn.value = 0; u.uDir.value = .8; u.uSun.value = 2.7; u.uFogFar.value = 430; return u; };

const TAKE = { ink: 'Take the ink', key: 'Take the key', coin: 'Take the coins', blot: 'Take the blotter', food: 'Eat it', meal: 'Sit down and eat it', card: 'Take the punch card', };
for (const t in ITEMS) TAKE[t] = 'Take ' + ITEMS[t][1].replace(/^a /, 'the ').replace(/^(garden|walking|lock|tracing)/, 'the $1');

export class World {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }); this.r.outputColorSpace = THREE.LinearSRGBColorSpace; THREE.ColorManagement.enabled = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(72, 1, .1, 900); this.cam.rotation.order = 'YXZ';
    this.sky = skyDome(); this.scene.add(this.sky); this.empty(); this.ratio = Math.min(devicePixelRatio || 1, 2);
  }
  empty() { this.views = {}; this.pass = {}; this.bays = {}; this.courts = {}; this.near = []; for (const k of ONE) this[k] = null; }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 84 : 72; this.cam.updateProjectionMatrix(); this.r.getDrawingBufferSize(shared.uRes.value); shared.uRes.value.multiplyScalar(1 / this.ratio); }

  load(g, api) { this.g = g; this.api = api; this.clear();
    for (const k in g.d.grid) { const [c, r] = k.split(',').map(Number); this.addRoom(c, r); }
    this.exterior(); this.addLodge(); this.addPen(); if (g.d.at.zone === 'turret') this.addEyrie(g.d.at.i);
    this.addDeep(); this.warm(); this.refresh(); }
  warm() { // send everything to the graphics card now, so nothing is still arriving when you first look at it
    const was = [], rt = new THREE.WebGLRenderTarget(4, 4); this.scene.traverse(m => { was.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; }); this.r.setRenderTarget(rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); rt.dispose(); for (const [m, v, f] of was) { m.visible = v; m.frustumCulled = f; } }
  get all() { return [...Object.values(this.views), ...Object.values(this.views).flatMap(v => v.ann || []), ...Object.values(this.pass), ...Object.values(this.bays), ...Object.values(this.courts), ...ONE.map(k => this[k])].filter(Boolean); }
  drop(v) { if (v) { this.scene.remove(v.o); dispose(v.o); } }
  clear() { for (const v of this.all) this.drop(v); this.empty(); this.titling = false; }

  view(b, u, pos, k = 0, chunk, lid = 99) { const F = pos[1], base = F === FL ? LID : -9;
    const o = b.mesh(u, { chunk }); o.position.set(...pos); o.rotation.y = -k * PI / 2;
    const v = { o, u, b, k, pos, sub: {}, items: [], leaves: [], acts: [] };
    for (const s of b.subs || []) { s.build.far = b.far; const m = s.build.mesh(u, { shadow: false }); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry || 0; o.add(m); v.sub[s.name] = m; }
    v.solids = b.solids.map(([x0, z0, x1, z1, y0, y1]) => { const a = turn(x0, z0, k), c = turn(x1, z1, k); return [Math.min(a[0], c[0]) + pos[0], Math.min(a[1], c[1]) + pos[2], Math.max(a[0], c[0]) + pos[0], Math.max(a[1], c[1]) + pos[2], y0 === undefined ? base : y0 + F, y1 === undefined ? lid : y1 + F]; });
    v.ramps = (b.ramps || []).map(q => q.map(([x, y, z]) => { const a = turn(x, z, k); return [a[0] + pos[0], y + F, a[1] + pos[2]]; }));
    o.updateMatrixWorld(true); v.acts = b.acts.map(a => ({ ...a, w: a.p.clone().applyMatrix4(o.matrixWorld) }));
    this.scene.add(o); return v;
  }
  dress(v, cell, room, x) { // lay out what's there to be picked up
    const b = v.b, u = v.u;
    const used = new Set(), free = ok => b.spots.findIndex((s, j) => !used.has(j) && ok(s)); cell.items.forEach((it, i) => { if (!!it.x !== !!x) return; let j = TALL[it.t] ? free(s => s[1] < .1) : -1; if (j < 0) j = free(() => 1); if (j < 0) j = i % Math.max(1, b.spots.length); used.add(j); if (it.got) return; const s = b.spots[j] || [1.5, .02, 1.5], m = itemBuild(it.t).mesh(u, { shadow: false }); m.position.set(...s); m.rotation.y = TALL[it.t] ? Math.atan2(-s[0], -s[2]) + .35 : i * 1.3; m.rotation.x = TALL[it.t] ? -.07 : 0; m.scale.setScalar(ITEMS[it.t] ? 1.12 : 1.3); v.o.add(m); m.updateMatrixWorld(true);
      const w = new THREE.Vector3(0, TALL[it.t] ? .4 : .1, 0).applyMatrix4(m.matrixWorld), a = { w, r: TALL[it.t] ? .45 : .34, item: 1, coin: it.t === 'coin', label: () => TAKE[it.t], run: () => { v.o.remove(m); v.acts.splice(v.acts.indexOf(a), 1); this.api.take(cell, i); } }; v.acts.push(a); }); }
  leaf(v, d, w, e, col, label, run, exit) {
    const lm = doorLeaf(new Build(), col).mesh(v.u, { shadow: false }), rt = [[1, 0], [0, 1], [-1, 0], [0, -1]][d], pos = v.pos;
    lm.position.set(DV[d][0] * (HALF + .1) - rt[0] * .74, 0, DV[d][1] * (HALF + .1) - rt[1] * .74); lm.rotation.y = FACE[d]; v.o.add(lm);
    const p = new THREE.Vector3(DV[w][0] * (HALF + (exit ? .6 : 0)) + pos[0], 1.25 + pos[1], DV[w][1] * (HALF + (exit ? .6 : 0)) + pos[2]), q = [DV[w][0] * HALF + pos[0], DV[w][1] * HALF + pos[2]];
    v.leaves.push({ m: lm, d: w, e, base: FACE[d], t: this.g.d.open[e] ? 1 : 0, solid: [q[0] - (w % 2 ? .1 : .8), q[1] - (w % 2 ? .8 : .1), q[0] + (w % 2 ? .1 : .8), q[1] + (w % 2 ? .8 : .1), pos[1] ? LID : -9, pos[1] ? 99 : LID] });
    v.acts.push({ w: p, r: exit ? 1 : .75, door: w, exit, label, run }); }
  addRoom(c, r, from) {
    const g = this.g, cell = g.cell(c, r), room = ROOMS[cell.id], u = roomUniforms(room.lamp), pos = place(c, r);
    const arch = g.arch(c, r), open = openOf(room, cell.k, w => { const n = g.cell(c + DC[w], r + DR[w]); return !inside(c + DC[w], r + DR[w]) ? false : n && !doorsOf(n.id, n.k).includes((w + 2) % 4) ? 'shut' : true; }, arch === null ? 'wall' : g.s.grown[cell.id] ? 'breach' : 'weak'), b = buildRoom({ g, api: this.api, cell }, open);
    const v = this.view(b, u, pos, cell.k, undefined, pos[1] ? 99 : LID); v.c = c; v.r = r; v.id = cell.id; v.outs = open.map((k, d) => [k, (d + cell.k) % 4]).filter(([k]) => !/wall|door|weak|breach|niche/.test(k));
    const H = room.tall || 4; u.uH.value = H; u.uPat.value = room.open ? 0 : room.pat; u.uAcc.value.set(room.acc); u.uLamp.value.set(pos[0], pos[1] + (room.well ? 3.9 : H - 1.25), pos[2]);
    if (room.open) { u.uOn.value = .25; u.uDir.value = .62; u.uLamp.value.y = 6; } else if (v.outs.some(([k]) => /glass/.test(k))) { u.uDir.value = .22; u.uSun.value = 1.25; } else if (v.outs.some(([k]) => k === 'arch')) { u.uDir.value = .3; u.uSun.value = 1.4; } else if (v.outs.length) u.uDir.value = .08;
    if (cell.dark) u.uOn.value = .04;
    open.forEach((k, d) => { const w = (d + cell.k) % 4, e = edge(c, r, w);
      if (k === 'door') this.leaf(v, d, w, e, room.street ? STREETS[room.street].door : cell.id === 'stair' ? 0x5d6b70 : cell.id === 'hall' ? 0x5b3b2a : 0x8a6a48, () => this.api.doorLabel(c, r, w), () => this.api.door(c, r, w));
      else if (/exit/.test(k)) this.leaf(v, d, w, e, cell.id === 'hall' ? 0x3d5a50 : 0x4f6a66, () => this.api.doorLabel(c, r, w), () => this.api.door(c, r, w), 1); });
    this.dress(v, cell, room);
    if (c === SOL.buried.c && r === SOL.buried.r && !g.s.tallies.okafor) { const free = [[-1.9, 3.7], [1.9, 3.7], [-1.3, 2.6], [1.3, 2.6], [0, 1.4], [0, -1.6]].find(([x, z]) => !b.solids.some(s => x + .5 > s[0] && x - .5 < s[2] && z + .2 > s[1] && z - .2 < s[3])) || [0, 3];
      const m = new Build().box(0, 0, 0, .9, .035, .28, 0xa88a62, { ry: .12, line: 1.3 }).mesh(u, { shadow: false }); m.position.set(free[0], .02, free[1]); v.o.add(m); m.updateMatrixWorld(true);
      const a = { w: new THREE.Vector3().applyMatrix4(m.matrixWorld), r: .5, label: () => 'Lift the loose board', run: () => { m.position.x += .5; m.rotation.y = .6; v.acts.splice(v.acts.indexOf(a), 1); this.api.found('okafor'); } }; v.acts.push(a); }
    if (from) { u.uReveal.value = 0; v.t0 = this.now; const [dx, dz] = DV[(from.d + 2) % 4]; u.uOrigin.value.set(pos[0] + dx * 5.4, room.landing && !isUp(from.r ?? r) ? 1.1 : pos[1] + 1.1, pos[2] + dz * 5.4); }
    this.views[c + ',' + r] = v; if (arch !== null && g.s.grown[cell.id]) this.annex(v, cell, arch);
    for (let w = 0; w < 4; w++) this.link(c, r, w, from);
    if (this.roof) { for (let w = 0; w < 4; w++) if (!inside(c + DC[w], r + DR[w])) this.bay(c, r, w); if (room.open && !this.courts[c + ',' + r]) { this.roofs(); if (from) { const q = this.courts[c + ',' + r]; q.u.uReveal.value = 0; q.u.uOrigin.value.copy(u.uOrigin.value); q.t0 = v.t0; } } }
    if (from) for (let w = 0; w < 4; w++) { const X = g.cell(c + DC[w], r + DR[w]), back = (w + 2) % 4; if (X && doorsOf(X.id, X.k).includes(back) && !doorsOf(cell.id, cell.k).includes(w)) this.redo(c + DC[w], r + DR[w]); } // its door this way leads nowhere now
    return v;
  }
  redo(c, r) { const v = this.views[c + ',' + r], at = v.leaves.map(l => [l.e, l.t]); this.drop(v); (v.ann || []).forEach(a => this.drop(a)); const n = this.addRoom(c, r); for (const l of n.leaves) { const q = at.find(x => x[0] === l.e); if (q) l.t = q[1]; } n.u.uReveal.value = 99; return n; }
  roofs() { // the roof, less the squares that are gardens, and what stands round each of those
    const open = new Set(Object.values(this.views).filter(v => ROOMS[v.id].open).map(v => v.c + ',' + v.r)); for (const v of [this.roof, this.turrets, ...Object.values(this.courts)]) this.drop(v); this.courts = {};
    this.roof = this.view(buildRoof(open), daylight(roomUniforms()), [0, 0, 0], 0, 40); this.turrets = this.view(buildTurrets(open, this.g.s.flags, this.g.d.at.zone === 'turret' ? this.g.d.at.i : -1), daylight(roomUniforms()), [0, 0, 0], 0, 30); this.turrets.o.position.set(0, -.1, -.022); this.turrets.o.scale.set(1.0028, 1, 1.0028);
    for (const k of open) { const [c, r] = k.split(',').map(Number); this.courts[k] = this.view(far(buildCourt(c, r, open)), daylight(roomUniforms()), place(c, r)); } }
  // The space behind a broken arch. It lies where the next room along would be, which is no trouble: from inside one you can't see the other.
  annex(v, cell, w) { const F = v.pos[1]; const R = ROOMS[ROOMS[cell.id].annex], u = roomUniforms(R.lamp), pos = place(v.c + DC[w], v.r + DR[w]), a = this.view(buildRoom({ g: this.g, api: this.api, cell: { id: R.id, k: 0, items: [] } }, ['wall', 'wall', 'breach', 'wall']), u, pos, w), u2 = roomUniforms(); u.uPat.value = R.pat; u.uAcc.value.set(R.acc); u.uLamp.value.set(pos[0], F + 2.75, pos[2]); u2.uAO.value = 0; u2.uOn.value = .7; u2.uLamp.value.set((pos[0] + v.pos[0]) / 2, F + 2.4, (pos[2] + v.pos[2]) / 2);
    this.dress(a, cell, R, 1); v.ann = [a, this.view(buildGap(R.way, ROOMS[cell.id]), u2, pos, w)]; v.arch = w;
    const d = ROOMS[cell.id].grow, m = v.mask = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilZPass: THREE.ReplaceStencilOp, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(1.);}' })); m.position.set(DV[d][0] * 4.79, 1.3, DV[d][1] * 4.79); m.rotation.y = FACE[d]; m.renderOrder = 3; v.o.add(m); }
  // From any other room, what's behind an opening is drawn only where the opening is, and whatever really stands on that square is drawn only where it isn't
  through(v, bit, not) { if (v.sten === (bit << 8 | not)) return; v.sten = bit << 8 | not; v.o.traverse(m => { if (!m.material || m === v.mask) return; m._o ??= m.renderOrder; m.renderOrder = m._o + (bit || not ? 4 : 0); const q = m.material; q.stencilWrite = !!(bit || not); q.stencilWriteMask = 0; q.stencilFunc = THREE.EqualStencilFunc; q.stencilRef = bit; q.stencilFuncMask = bit || not; }); }
  reveal(c, r) { const k = c + ',' + r, old = this.views[k], g = this.g, id = old.id;
    for (const q in this.views) { const v = this.views[q]; if (v.id !== id) continue; const at = v.leaves.map(l => l.t); this.drop(v); (v.ann || []).forEach(a => this.drop(a)); const n = this.addRoom(v.c, v.r); n.leaves.forEach((l, i) => { l.t = at[i]; }); }
    const v = this.views[k], w = v.arch, [dx, dz] = DV[w], fall = MOVES[ROOMS[id].way] === 'fall', X = v.pos[0] + dx * 4.4, Z = v.pos[2] + dz * 4.4; for (const a of v.ann) { a.u.uReveal.value = 0; a.t0 = this.now + (fall ? .35 : .5); a.u.uOrigin.value.set(X, v.pos[1] + 1, Z); } this.debrisY = v.pos[1];
    if (!fall) { v.ft = 0; this.refresh(); return; } const [[w0, h0, d0, col, leaf], N] = pieces(ROOMS[id].way);
    this.debris = Array.from({ length: N }, () => { const m = (leaf ? new Build().blob(0, 0, 0, w0, col, { sy: .5, jitter: .3, line: .8 }) : new Build().box(0, -h0 / 2, 0, w0, h0, d0, col, { jitter: .18, line: .8 })).mesh(v.u, { shadow: false }), s = Math.random() * 2.4 - 1.2; m.position.set(X + dz * s, v.pos[1] + .2 + Math.random() * 2.3, Z + dx * s); this.scene.add(m); return { m, v: [-dx * (Math.random() * 2.6 - .6) + (Math.random() - .5), 1 + Math.random() * 2, -dz * (Math.random() * 2.6 - .6) + (Math.random() - .5)], r: Math.random() * 8 - 4 }; }); this.debrisT = 0; this.refresh(); }
  rubble(dt) { if (!this.debris) return; this.debrisT += dt; for (const b of this.debris) { b.v[1] -= 11 * dt; const p = b.m.position; p.x += b.v[0] * dt; p.y += b.v[1] * dt; p.z += b.v[2] * dt; b.m.rotation.x += b.r * dt; b.m.rotation.y += b.r * dt * .7; if (p.y < this.debrisY + .1) { p.y = this.debrisY + .1; b.v = [b.v[0] * .5, Math.abs(b.v[1]) > 1 ? -b.v[1] * .25 : 0, b.v[2] * .5]; b.r *= .4; if (this.debrisT > 1) b.m.scale.setScalar(Math.max(.01, 1.9 - this.debrisT)); } } if (this.debrisT > 1.95) { for (const b of this.debris) { this.scene.remove(b.m); dispose(b.m); } this.debris = null; } }
  link(c, r, w, from) { // the short passage between two rooms whose doors meet
    const nc = c + DC[w], nr = r + DR[w], e = edge(c, r, w), g = this.g; if (this.pass[e] || !inside(nc, nr)) return;
    const a = g.cell(c, r), b = g.cell(nc, nr); if (!b || !doorsOf(a.id, a.k).includes(w) || !doorsOf(b.id, b.k).includes((w + 2) % 4)) return;
    const north = w % 2 === 0, p0 = place(c, r), p1 = place(nc, nr), b1 = new Build(), W = 0xb9c0b6, D = 0x5c6f70;
    b1.at(0, 0, north ? PI / 2 : 0); b1.box(0, -.1, 0, 1.998, .1, 1.7, 0x9a8a70); for (const s of [-1, 1]) { b1.box(0, 0, s * .86, 1.4, 2.75, .12, W, { line: .5 }); b1.box(0, 1, s * .79, 1.4, .09, .04, D); } b1.box(0, 2.75, 0, 1.4, .08, 1.8, 0xc9ccc2, { line: 0 }); // it stops inside the walls at both ends, and never comes flush with either room b1.home();
    const u = roomUniforms(); u.uAO.value = 0; const pos = [(p0[0] + p1[0]) / 2, p0[1], (p0[2] + p1[2]) / 2]; u.uLamp.value.set(pos[0], pos[1] + 2.6, pos[2]); u.uOn.value = .75;
    const v = this.view(b1, u, pos); const Y = pos[1] ? [LID, 99] : [-9, LID]; v.solids = [-1, 1].map(s => north ? [pos[0] + s * .86 - .1, pos[2] - 1, pos[0] + s * .86 + .1, pos[2] + 1, ...Y] : [pos[0] - 1, pos[2] + s * .86 - .1, pos[0] + 1, pos[2] + s * .86 + .1, ...Y]);
    if (from) { u.uReveal.value = 0; v.t0 = this.now - .35; const [dx, dz] = DV[(from.d + 2) % 4]; const q = place(c, r); u.uOrigin.value.set(q[0] + dx * 6.3, q[1] + 1.1, q[2] + dz * 6.3); }
    this.pass[e] = v;
  }

  // ---- outside
  bay(c, r, w) { const k = `${c},${r},${w}`, v = this.views[c + ',' + r], o = v?.outs.find(x => x[1] === w); this.drop(this.bays[k]); const kind = v?.id === 'hall' && w === 2 ? 'front' : !o ? 'blind' : /exit/.test(o[0]) ? 'exit' : o[0]; this.bays[k] = this.view(far(isUp(r) ? buildLoft(kind, lookOf(c, rowOf(r), w), v && ROOMS[v.id]) : buildBay(kind, lookOf(c, r, w), v && ROOMS[v.id])), daylight(roomUniforms()), place(c, r).map((x, i) => x + (w % 2 * .052 + (c + r & 1) * .0305) * [DV[w][0], -1, DV[w][1]][i] + (c + r & 1) * .011 * [DV[w][1], 0, DV[w][0]][i]), w); } // each stands a finger’s width off its neighbours, so that where two walls meet neither lies in the other
  exterior() { const g = this.g; this.cap = this.view(far(buildCap()), daylight(roomUniforms()), [0, 0, 0], 0, 40); for (let c = WEST; c <= EAST; c++) for (let r = 0; r < UP + ROWS; r++) for (let w = 0; w < 4; w++) if (inside(c, r) && !inside(c + DC[w], r + DR[w])) this.bay(c, r, w);
    this.roofs(); this.tower = this.view(far(buildTower()), daylight(roomUniforms()), [TX[0], 0, TX[1]]); this.crown = this.view(far(buildCrown(g.s.pen)), daylight(roomUniforms()), [TX[0], 0, TX[1]]);
    this.grounds = this.view(buildGrounds({ g, api: this.api }), daylight(roomUniforms()), [0, 0, 0], 0, 44); for (const id of ['W', 'E']) this.gateTo(id, g.s.gates[id] ? 1 : 0); this.lodgeT = g.s.lodge ? 1 : 0; this.postT = POSTS.map(k => g.s.posts[k] ? 1 : 0); this.drawT = g.s.statues ? 1 : 0; }
  gateTo(id, t) { this['g' + id] = t; const m = this.grounds.sub['gate' + id]; if (m) m.rotation.y = t * 1.5; }
  addLodge(from) { this.drop(this.lodge); const g = this.g, l = g.d.lodge, pos = [PLOT[0], 0, PLOT[1]];
    if (!l) { this.lodge = this.view(far(buildPlot({ g, api: this.api })), daylight(roomUniforms()), pos); return; }
    const room = ROOMS[l.id], u = roomUniforms(room.lamp), open = ['wall', 'wall', 'exit', 'wall'], v = this.lodge = this.view(buildRoom({ g, api: this.api, cell: l }, open), u, pos); v.id = l.id; u.uPat.value = room.pat; u.uAcc.value.set(room.acc); u.uLamp.value.set(pos[0], 2.75, pos[2]); u.uFogFar.value = 300; u.uDir.value = .2;
    this.leaf(v, 2, 2, 'lodge', 0x4f6a66, () => g.d.open.lodge ? null : 'Open the door', () => this.api.lodgeDoor(), 1); this.dress(v, l, room);
    if (from) { u.uReveal.value = 0; v.t0 = this.now; v.dur = 3.6; v.span = 1.35; u.uOrigin.value.set(pos[0], 1, pos[2] + 7); } }
  get east() { return this.cam.position.x > CUT; }
  side() { const z = this.cam.position.z, x = this.cam.position.x; return Math.abs(x) > HX - .5 && z < WALLZ; } // on the garden side of the garden gates

  addEyrie(i) { this.drop(this.eyrie); const [x, z] = TURRETS[i], v = this.eyrie = this.view(buildEyrie({ g: this.g, api: this.api }, i, Math.atan2(BACK / 2 - z > 0 ? 1 : -1, -Math.sign(x))), roomUniforms(), [x, EY, z]), u = v.u; u.uAO.value = 0; u.uOn.value = 1; u.uDir.value = .3; u.uSun.value = 1.5; u.uH.value = 40; u.uFogFar.value = 430; u.uLamp.value.set(x, EY + 3.4, z); v.o.visible = false; } // the room up in one turret, and only while you're in it
  addPen() { this.drop(this.pen); const v = this.pen = this.view(buildPen({ g: this.g, api: this.api }), roomUniforms(), [TX[0], PEN_Y, TX[1]]), u = v.u; u.uAO.value = 0; u.uOn.value = .5; u.uDir.value = .3; u.uSun.value = 1.5; u.uH.value = 40; u.uFogFar.value = 430; u.uLamp.value.set(TX[0], PEN_Y + 3.6, TX[1]); } // built fresh each time you go up, because the table shows today’s house
  addDeep() { const u = roomUniforms(); this.deep = this.view(buildRegister({ g: this.g, api: this.api }), u, [DEEP_X, 0, 0]); u.uLamp.value.set(DEEP_X, 2.75, 0); if (this.g.s.great) { this.openGreat(); this.greatT = 1; } }
  openGreat(fresh) { if (this.road) return; const u = daylight(roomUniforms()); u.uFogFar.value = 260; this.road = this.view(far(buildVillage({ g: this.g, api: this.api })), u, [DEEP_X, 0, -4.75]); this.greatT = 0; if (fresh) { u.uReveal.value = 0; u.uOrigin.value.set(DEEP_X, 1, -3); this.road.t0 = this.now + .6; this.road.span = 4.6; this.road.dur = 9; } this.refresh(); }
  rebuildRoad() { if (this.road) { this.drop(this.road); this.road = null; const t = this.greatT; this.openGreat(); this.greatT = t; } }

  title(g, api) { this.g = g; this.api = api; this.clear(); this.titling = true; this.exterior(); this.addLodge(); for (const v of this.all) { v.u.uReveal.value = 0; v.u.uOrigin.value.set(-4, 1, 22); } this.t0 = undefined; this.near = this.all; }

  other(v) { return v && STAIRS[v.id] ? this.views[v.c + ',' + (v.r + UP)] : v && ROOMS[v.id]?.landing ? this.views[v.c + ',' + (v.r - UP)] : null; } // the far end of a staircase
  get base() { const a = this.g?.d.at; return a?.zone === 'house' && isUp(a.r) ? FL : 0; } // the height of the floor you're on
  get here() { const a = this.g.d.at; return a.zone === 'house' ? this.views[a.c + ',' + a.r] : a.zone === 'deep' ? this.deep : a.zone === 'road' ? this.road : a.zone === 'lodge' ? this.lodge : a.zone === 'pen' ? this.pen : a.zone === 'turret' ? this.eyrie : this.grounds; }
  // which rooms could be seen from here, through doors that stand open and out of windows
  refresh() {
    const g = this.g, at = g.d.at, on = new Set(), vis = new Set(), q = [], add = (c, r, n) => { const k = c + ',' + r; if (!vis.has(k)) { vis.add(k); q.push([c, r, n]); } }, out = () => { on.add(this.grounds); on.add(this.lodge); }; if (this.titling) return;
    const h0 = at.zone === 'house' && this.views[at.c + ',' + at.r], beyond = v => (v.c + DC[v.arch]) + ',' + (v.r + DR[v.arch]), cov = h0?.ann ? beyond(h0) : null; if (cov) vis.add(cov);
    const flood = () => { while (q.length) { const [c, r, n] = q.shift(), v = this.views[c + ',' + r]; if (!v) continue; on.add(v); if (n < 3) for (const l of v.leaves) { const p = this.pass[l.e]; if (!p || !g.d.open[l.e] || (c + DC[l.d]) + ',' + (r + DR[l.d]) === cov) continue; on.add(p); add(c + DC[l.d], r + DR[l.d], n + 1); } const o = this.other(v); if (o && n < 4) add(o.c, o.r, n + 1); } };
    if (at.zone === 'house') { add(at.c, at.r, 0); flood(); // everything out of doors is standing ready before you reach the door, not after
      const h = this.here, rooms = [...on].filter(v => v.outs), sky = rooms.some(v => ROOMS[v.id].open), ready = v => v.outs.some(([k, w]) => v === h && v.id !== 'hall' || !/exit/.test(k) || g.d.open[edge(v.c, v.r, w)]), from = rooms.filter(ready);
      if (from.length) { out(); for (const v of [this.turrets, this.tower, this.crown, this.cap]) on.add(v); on.add(this.roof); const sides = new Set(from.flatMap(v => v.outs.map(o => o[1]))); for (const k in this.bays) if (sides.has(+k.slice(-1))) on.add(this.bays[k]);
        for (const v of Object.values(this.views)) if (v.outs.some(([, w]) => sides.has(w)) && !on.has(v)) { on.add(v); } }
      if (sky) for (const v of [this.tower, this.crown, this.cap, this.roof, this.turrets, ...Object.entries(this.bays).filter(([k]) => isUp(+k.split(',')[1])).map(e => e[1])]) on.add(v); }
    else if (at.zone === 'out' || at.zone === 'lodge') { out(); for (const v of [this.roof, this.cap, this.turrets, this.tower, this.crown, ...Object.values(this.bays)]) on.add(v); for (const v of Object.values(this.views)) if (v.outs.length) add(v.c, v.r, 3); flood(); }
    else if (at.zone === 'pen' || at.zone === 'turret') { out(); if (at.zone !== 'pen') on.add(this.crown); for (const v of [at.zone === 'pen' ? this.pen : this.eyrie, this.roof, this.cap, this.turrets, this.tower, ...Object.values(this.bays), ...Object.values(this.views).filter(v => ROOMS[v.id].open)]) on.add(v); }
    else { on.add(this.deep); if (this.road) on.add(this.road); }
    if (at.zone === 'house') { // and the three rooms on in every direction, whether or not the doors between are open yet, so nothing has to turn up when one is
      let l = [[at.c, at.r]]; const seen = new Set([at.c + ',' + at.r, cov]); for (let n = 0; n < 3; n++) { const nx = []; for (const [c, r] of l) for (let w = 0; w < 4; w++) { const p = this.pass[edge(c, r, w)], k = (c + DC[w]) + ',' + (r + DR[w]); if (!p || k === cov) continue; on.add(p); if (seen.has(k)) continue; seen.add(k); if (this.views[k]) { on.add(this.views[k]); nx.push([c + DC[w], r + DR[w]]); } } for (const [c, r] of l) { const o = this.other(this.views[c + ',' + r]), k = o && o.c + ',' + o.r; if (o && !seen.has(k)) { seen.add(k); on.add(o); nx.push([o.c, o.r]); } } l = nx; } }
    if (cov) on.delete(this.views[cov]); let bit = 1; const not = new Map(); for (const v of [...on]) if (v.ann) { const B = this.views[beyond(v)], own = v === h0; v.mask.visible = !own; if (own) { for (const a of v.ann) { on.add(a); this.through(a, 0, 0); } continue; } if (bit > 128) continue;
      for (const a of v.ann) { on.add(a); this.through(a, bit, 0); } v.mask.material.stencilRef = v.mask.material.stencilWriteMask = bit; if (B) not.set(B, (not.get(B) || 0) | bit); bit <<= 1; }
    for (const v of Object.values(this.views)) this.through(v, 0, not.get(v) || 0); for (const v of on) if (v.c !== undefined && ROOMS[v.id].open && this.courts[v.c + ',' + v.r]) on.add(this.courts[v.c + ',' + v.r]);
    this.near = []; for (const v of this.all) { v.o.visible = on.has(v); if (on.has(v)) this.near.push(v); }
  }
  solids() { const out = [], z = this.g.d.at.zone, p = this.cam.position; if (z === 'pen') return this.pen.solids; if (z === 'turret') return this.eyrie.solids;
    const close = v => Math.abs(v.pos[0] - p.x) < 14 && Math.abs(v.pos[2] - p.z) < 14;
    const mine = z === 'house' && this.here?.ann || [], hid = new Set(Object.values(this.views).flatMap(v => v.ann || []).filter(a => !mine.includes(a))); // the space behind somebody else's arch lies over an ordinary room: it can be seen from there, but it isn't in anyone's way
    for (const v of this.near) { if (hid.has(v)) continue; if (v === this.roof || v === this.cap || v === this.tower || v === this.crown) continue; if (v !== this.road && v !== this.grounds && v !== this.turrets && !close(v)) continue; for (const s of v.solids) if (s[0] < p.x + 3 && s[2] > p.x - 3 && s[1] < p.z + 3 && s[3] > p.z - 3) out.push(s); for (const l of v.leaves) if (!this.g.d.open[l.e]) out.push(l.solid); }
    if (z === 'deep' && !this.g.s.great) out.push([DEEP_X - 2.2, -4.9, DEEP_X + 2.2, -4.5, -9, 99]);
    if (z === 'out') { for (const [id, x] of [['W', -GATEX], ['E', GATEX]]) if (!this.g.s.gates[id]) out.push([x - 1.2, WALLZ - .15, x + 1.2, WALLZ + .15, -9, 99]); if (!this.g.s.lodge) out.push([PLOT[0] - 1.1, PLOT[1] + 8.8, PLOT[0] + 1.1, PLOT[1] + 9.2, -9, 99]); }
    return out; }
  clamp(p) { const z = this.g?.d.at.zone; if (z === 'turret') { const [x, , y] = this.eyrie.pos, dx = p.x - x, dz = p.z - y, d = Math.hypot(dx, dz), m = EYR - .4; if (d > m) { p.x = x + dx / d * m; p.z = y + dz / d * m; } } else if (z === 'pen') { p.x = Math.max(TX[0] - 4.1, Math.min(TX[0] + 4.1, p.x)); p.z = Math.max(TX[1] - 4.1, Math.min(TX[1] + 4.1, p.z)); } else if (z === 'road') p.z = Math.max(p.z, -4.75 - ROAD + 1); else if (z === 'out') keepIn(p, this.g.s.posts); }
  floorAt(x, z, y = 0) { const at = this.g?.d.at.zone; if (at === 'pen') return PEN_Y; if (at === 'turret') return EY; if (at === 'out') return lie(x, z); const v = this.here, o = this.other(v); let f = v?.pos[1] || 0; if (!v) return f; if (o) { const lo = isUp(v.r) ? o : v, [a, c] = turn(x - lo.pos[0], z - lo.pos[2], (4 - lo.k) % 4), h = WELL[lo.id].hole; f = y > FL - .45 && !(a > h[0] && a < h[2] && c > h[1] && c < h[3]) ? FL : 0; } // the highest thing underfoot that's no more than a step up from here
    for (const [p, q, r] of o ? [...v.ramps, ...o.ramps] : v.ramps) { const ux = q[0] - p[0], uz = q[2] - p[2], vx = r[0] - p[0], vz = r[2] - p[2], s = ((x - p[0]) * ux + (z - p[2]) * uz) / (ux * ux + uz * uz), t = ((x - p[0]) * vx + (z - p[2]) * vz) / (vx * vx + vz * vz); if (s < 0 || s > 1 || t < 0 || t > 1) continue; const h = p[1] + s * (q[1] - p[1]) + t * (r[1] - p[1]); if (h <= y + .45) f = Math.max(f, h); }
    if (v.b.helix) f = Math.max(f, v.pos[1] + (this.wind(x, z, y - v.pos[1], v) || 0)); return f; }
  wind(x, z, y, v) { // the winding stair: how high the tread is here, or null if there's none you could step on
    const { a0, da, dy } = v.b.helix, dx = x - v.pos[0], dz = z - v.pos[2]; if (Math.hypot(dx, dz) > 1.78) return 0; const a = ((Math.atan2(dz, dx) - v.k * PI / 2 - a0 + .16) % (2 * PI) + 4 * PI) % (2 * PI); let best = null; for (let n = 0; n < 2; n++) { const h = .14 + (a + n * 2 * PI) / da * dy; if (h <= y + .45 && h >= y - .6) best = h; } return best === null && a > 2 * PI - .6 && y < .6 ? 0 : best; }
  guide(p) { // keeps you on the winding stair, or off it, wherever it isn't the bottom step
    const v = this.here; if (!v?.b.helix || this.g.d.at.zone !== 'house') return; const dx = p.x - v.pos[0], dz = p.z - v.pos[2], r = Math.hypot(dx, dz) || .01, set = q => { p.x = v.pos[0] + dx / r * q; p.z = v.pos[2] + dz / r * q; }; const y = p.y - v.pos[1]; if (y > .5) set(Math.max(.6, Math.min(1.4, r))); else if (r < 2.08 && r > 1.4 && y < .05 && this.wind(v.pos[0] + dx / r * 1.6, v.pos[2] + dz / r * 1.6, 0, v) === null) set(2.08); }
  atTop(p) { const v = this.here, z = this.g.d.at.zone; return z === 'house' && v?.b.helix && p.y - v.pos[1] > v.b.helix.top ? 'climb' : z === 'deep' && p.y > this.deep.b.rise ? 'up' : null; } // as far as a stair goes before it's somewhere else
  gap(x, z) { // the open doorway you're at, if you're at one: how far through it, how far off its middle, and how wide it is
    const zone = this.g?.d.at.zone, g = this.g; if (zone !== 'house' && zone !== 'out') return null; const c = Math.round(x / PITCH) + START.c, r = Math.round(-z / PITCH) + (this.base ? UP : 0), v = this.views[c + ',' + r], h = zone === 'house' && this.here; if (!v || h?.ann && c === h.c + DC[h.arch] && r === h.r + DR[h.arch]) return null; const dx = x - v.pos[0], dz = z - v.pos[2];
    for (let w = 0; w < 4; w++) { const [ax, az] = DV[w], a = dx * ax + dz * az, u = dz * ax - dx * az; if (a < 3.3 || Math.abs(u) > 2.2) continue; const l = v.leaves.find(l => l.d === w), o = v.outs.find(o => o[1] === w), hw = l ? g.d.open[l.e] ? .75 : 0 : o?.[0] === 'arch' || v.arch === w && g.s.grown[v.id] ? 1.3 : 0; if (hw) return { a, u, hw, ax, az }; } return null; }
  where(x, z, y = this.base) { // which place these feet are in, or null on a threshold
    if (x > DEEP_X / 2) return { zone: z < -4.9 ? 'road' : 'deep' }; if (/pen|turret/.test(this.g.d.at.zone)) return { ...this.g.d.at };
    const now = this.g.d.at, h = now.zone === 'house' && this.views[now.c + ',' + now.r]; if (h?.ann) { const [dx, dz] = DV[h.arch], ax = x - h.pos[0], az = z - h.pos[2], on = ax * dx + az * dz; if (on > 4.35 && on < 15.7 && Math.abs(ax * dz - az * dx) < 4.6) return { zone: 'house', c: now.c, r: now.r }; } // still the same room, only more of it
    const o = this.other(h); if (o && (isUp(now.r) ? y < FL - 2.4 : y > FL - 1.4)) return { zone: 'house', c: o.c, r: o.r }; // up a floor, or down one
    const c = Math.round(x / PITCH) + START.c, r = Math.round(-z / PITCH) + (this.base ? UP : 0), [X, , Z] = place(c, r); if (this.base && !inside(c, r)) return null; if (inside(c, r)) return Math.abs(x - X) < 4.35 && Math.abs(z - Z) < 4.35 && this.g.cell(c, r) ? { zone: 'house', c, r } : z > 6 || z < BACK - .5 || Math.abs(x) > HX + .5 ? { zone: 'out' } : null;
    const lx = Math.abs(x - PLOT[0]), lz = z - PLOT[1]; if (this.g.d.lodge && lx < 4.9 && Math.abs(lz) < 5) return lx < 4.35 && Math.abs(lz) < 4.35 ? { zone: 'lodge' } : null; return z > 6 || z < BACK - .5 || Math.abs(x) > HX + .5 ? { zone: 'out' } : null; }

  pick() { // what the crosshair is on
    const o = this.cam.position, f = this._f ||= new THREE.Vector3(), t = this._t ||= new THREE.Vector3(), z = this.g.d.at.zone; this.cam.getWorldDirection(f); let best = null, bs = 9;
    const vs = z === 'out' ? [this.grounds, this.lodge, ...Object.values(this.views)] : z === 'deep' || z === 'road' ? [this.deep, this.road].filter(Boolean) : [this.here, ...(this.here.ann || [])];
    for (const v of vs) for (const a of v.acts) { if (z === 'out' && (v.c !== undefined || v === this.lodge && this.g.d.lodge) && !a.exit) continue; t.copy(a.w).sub(o); const along = t.dot(f), dist = t.length(); if (along < 0 || dist > (a.far || (a.exit ? 4 : 3.1))) continue; const perp = Math.sqrt(Math.max(0, dist * dist - along * along)); if (perp > a.r) continue;
      const s = perp / a.r + along * .12 - (a.item ? .5 : 0) + a.r * .25; if (s < bs) { const l = typeof a.label === 'function' ? a.label() : a.label; if (l) { bs = s; best = { ...a, text: l, src: a }; } } }
    return best;
  }

  turn(t) { const a = (t - (this.penT || 0)) * .3; return [a, 0, Math.floor(a / (PI / 2))]; } // slowly round and round, never lifting
  drawPen(s, t) { const [a, up, k] = this.turn(t); s.pen.rotation.y = -a; s.pen._y = (s.pen._y || 0) + (up * .13 - (s.pen._y || 0)) * .2; s.pen.position.y = s.pen._y; s.cog1.rotation.y = -a * 2; s.cog2.rotation.y = a * 3; if (k !== this.stroke) this.api.scratch?.(); this.stroke = k;
    if (s.streets) { const q = this.penT ? Math.max(.001, Math.min(1, (t - this.penT - 5) / 2.5)) : 1; s.streets.visible = q > .01; s.streets.scale.y = ease(q); } }

  frame(t, dt) {
    this.now = t; shared.uTime.value = t; const g = this.g; this.sky.position.copy(this.cam.position);
    if (this.titling) { this.t0 ??= t + .3; const k = Math.max(0, (t - this.t0) / 7.5), v = this.calm || k >= 1 ? 99 : k * .7 + k * k * k * 15; for (const x of this.near) x.u.uReveal.value = v; }
    else for (const v of this.near) if (v.u.uReveal.value < 50 && v.t0 !== undefined) { const k = (t - v.t0) / (v.dur || 2.8); v.u.uReveal.value = this.calm || k >= 1 ? 99 : Math.max(0, k) * (v.span || 1); }
    if (g && !this.titling && g.d.at.zone === 'out') { const p = this.cam.position, face = [p.z < BACK + 1.5, p.x > HX - 1.5, p.z > 4, p.x < 1.5 - HX]; for (const k in this.bays) this.bays[k].o.visible = face[k.slice(-1)]; } // only the sides of the house you could see
    if (g && !this.titling) {
      for (const v of this.near) for (const l of v.leaves) { const to = g.d.open[l.e] ? 1 : 0; l.t += Math.sign(to - l.t) * Math.min(Math.abs(to - l.t), dt * 1.7); l.m.rotation.y = l.base + ease(l.t) * 1.62; }
      const v = this.here; if (v) { const s = v.sub;
        for (const n of ['great', 'little', 'middle']) if (s[n]) { const q = v['sw' + n]; s[n].rotation.x = q ? Math.sin((t - q) * 5) * .4 * Math.exp(-(t - q) * .7) : 0; }
        if (s.pen && g.s.pen) this.drawPen(s, t); if (s.under) s.under.rotation.y = g.s.pen ? -.9 : 0;
        if (s.hands) { const [h, m] = g.d.hands || (g.s.tallies.pugh ? [4, 10] : [9, 30]); s.hands.rotation.set(0, s.minute.rotation.y, 0, 'YXZ'); s.hands.rotation.z = -((h % 12 + m / 60) / 12) * 2 * PI; s.minute.rotation.order = 'YXZ'; s.minute.rotation.z = -(m / 60) * 2 * PI; } }
      if (g.s.pen && this.crown.sub.vane) this.crown.sub.vane.rotation.y = -this.turn(t)[0];
      if (this.near.includes(this.grounds)) { const s = this.grounds.sub; STATUES.forEach(([, , ry], i) => { const m = s['statue' + i], to = ry + g.s.faces[i] * PI / 2; m.rotation.y = m._t === undefined ? to : m.rotation.y; m._t = to; let d = (to - m.rotation.y) % (2 * PI); if (d < -.01) d += 2 * PI; m.rotation.y += Math.min(d, dt * 1.3); });
        for (const id of ['W', 'E']) if (g.s.gates[id] && this['g' + id] < 1) this.gateTo(id, Math.min(1, this['g' + id] + dt)); this.lodgeT = Math.min(1, this.lodgeT + (g.s.lodge ? dt * .6 : 0)); s.lodgegate.rotation.y = this.lodgeT * 1.7;
        POSTS.forEach((k, i) => { const m = s['post' + i]; m._y ??= m.position.y; if (g.s.posts[k]) this.postT[i] = Math.min(1, this.postT[i] + dt * .22); const q = this.postT[i]; m.position.y = m._y - ease(q) * (2.4 + i * .42) + (q > 0 && q < 1 ? Math.sin(t * 60) * .008 : 0); m.visible = q < 1; }); // stone goes down slowly
        if (g.s.statues) this.drawT = Math.min(1, this.drawT + dt * .45); STATUES.forEach((_, i) => { const on = g.s.statues && g.s.plinth === i, d = s['drawer' + i], p = s['prize' + i], q = on ? ease(this.drawT) * .62 : 0; for (const [m, k] of [[d, 0], [p, 1]]) { m._p ??= m.position.clone(); m.position.copy(m._p); m.position.x += Math.sin(DRAWERS[i]) * (q - k * .45); m.position.z += Math.cos(DRAWERS[i]) * (q - k * .45); } p.visible = on && !g.s.drawer && this.drawT > .2; });
        POSTS.forEach((k, i) => { const m = s['arm' + i]; m.scale.setScalar(g.d.street === k ? 1.12 : 1); });
        for (const k in s) if (/^(apple|mound)/.test(k)) s[k].visible = !(k[0] === 'a' ? g.d.picked : g.d.dug)[+k.slice(5)]; }
      if (this.road) { this.greatT = Math.min(1, this.greatT + dt * .22); const a = ease(this.greatT) * 1.75; if (this.deep.sub.greatL) { this.deep.sub.greatL.rotation.y = a; this.deep.sub.greatR.rotation.y = -a; } }
    }
    for (const v of this.near) if (v.sub.front && v.fd !== 1) { // fronts that slide, sink or roll up. One opened on an earlier day starts out open
      v.ft = Math.min(1, (v.ft ?? 1) + dt * .5); v.fd = v.ft; const m = v.sub.front, q = ease(v.ft), k = MOVES[ROOMS[v.id].way]; m._b ??= [m.rotation.y, m.position.y, m.position.x, m.position.z]; if (v.ft < 1) v.fd = -1;
      if (k === 'slide') { const a = Math.min(1, v.ft / .35), z = Math.max(0, (v.ft - .35) / .65), d = DEEP[ROOMS[v.id].way] + .32, [bx, bz] = [Math.cos(m._b[0]), Math.sin(m._b[0])]; m.position.x = m._b[2] - ease(a) * d * bz + ease(z) * 2.75 * bx; m.position.z = m._b[3] - ease(a) * d * bx - ease(z) * 2.75 * bz; m.visible = v.ft < 1; } else if (k === 'sink') { m.position.y = m._b[1] - q * 2.75; m.visible = v.ft < 1; } else m.scale.y = 1 - q * .93; }
    for (const v of this.near) if (v.sub.cursor) v.sub.cursor.visible = t % 1.06 < .53;
    this.rubble(dt); this.r.render(this.scene, this.cam);
  }
  icon(t) { // a picture of a thing, for your pockets
    if ((this.icons ||= {})[t]) return this.icons[t]; const n = 192, s = new THREE.Scene(), u = roomUniforms(), m = itemBuild(t).mesh(u, { shadow: false }), cam = new THREE.PerspectiveCamera(24, 1, .1, 20), rt = new THREE.WebGLRenderTarget(n, n, { samples: 4 }), box = new THREE.Box3(), res = shared.uRes.value.clone();
    m.traverse(x => { if (x.isMesh && !x.geometry.isInstancedBufferGeometry) box.expandByObject(x); }); const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2, flat = box.max.y < .3; cam.position.set(c.x + r * .9, c.y + r * (flat ? 4.4 : 1.7), c.z + r * (flat ? 2.6 : 4.6)); cam.lookAt(c); cam.updateMatrixWorld();
    u.uAO.value = 0; u.uH.value = 40; u.uLamp.value.set(c.x + 1, c.y + 2, c.z + 1.6); s.add(m); shared.uRes.value.set(n, n); const col = this.r.getClearColor(new THREE.Color()), al = this.r.getClearAlpha(); this.r.setClearColor(0, 0); this.r.setRenderTarget(rt); this.r.clear(); this.r.render(s, cam);
    const px = new Uint8Array(n * n * 4); this.r.readRenderTargetPixels(rt, 0, 0, n, n, px); this.r.setRenderTarget(null); this.r.setClearColor(col, al); shared.uRes.value.copy(res); dispose(m); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'), im = x.createImageData(n, n); for (let y = 0; y < n; y++) im.data.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4); x.putImageData(im, 0, 0); return this.icons[t] = cv.toDataURL(); }
  dark(on) { const v = this.here; v.u.uOn.value = on ? .04 : 1; v.o.traverse(m => { if (m.name === 'glow') m.visible = on; }); }
}
const ONE = ['roof', 'cap', 'turrets', 'tower', 'crown', 'grounds', 'lodge', 'pen', 'eyrie', 'deep', 'road'];
