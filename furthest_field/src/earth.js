// Earth: a 3D world seen and played strictly from the side, until the ship leaves.
import * as THREE from 'three';
import { TILES, T, ITEMS, MACHINES, SHIPS, INTRO, RELICS, TOOLS, PLANETS } from './data.js';
import * as S from './state.js';
import * as M from './models.js';
import { Particles, makeSky, rockTex, crackTex, glowTex, canvasTex, clamp, lerp, smooth, tween, wait, toScreen } from './common.js';
import { input } from './input.js';
import { ui, icon } from './ui.js';
import { sfx, setMood } from './audio.js';

const BARN = 33.2, SILO = 66;
export const PLOTS = []; for (let i = 0; i < 7; i++) { PLOTS.push(38.4 + i * 3.6, 28 - i * 3.6); }
PLOTS.length = 14;
const VX = 40, VY = 26, HALF = 0.28, TALL = 0.86;
const o3 = new THREE.Object3D(), col = new THREE.Color(), col2 = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), ray = new THREE.Raycaster();
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
// Time of day: sky top, sky low, sunlight, sun strength, ambient strength, stars
const DAY = [
  [0, '#5b8fc9', '#ffd9a0', '#ffe0b0', 1.9, 1.3, 0], [0.12, '#4b9be0', '#cfe9f2', '#fff3d8', 2.5, 1.5, 0], [0.5, '#4b9be0', '#d8ecec', '#fff3d8', 2.5, 1.5, 0],
  [0.64, '#4a5fa8', '#ff9e62', '#ffb070', 2, 1.15, 0.1], [0.74, '#1c2350', '#7a4a7c', '#a9a0e0', 0.9, 0.95, 0.7], [0.9, '#141a40', '#3b3f78', '#9db0ff', 0.85, 0.9, 1], [1, '#5b8fc9', '#ffd9a0', '#ffe0b0', 1.9, 1.3, 0],
].map((k) => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), ...k.slice(4)]);

export class Earth {
  constructor(G) {
    this.G = G; const s = G.s;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
    this.scene.fog = new THREE.Fog('#cfe9f2', 60, 330);
    this.p = { x: BARN + 1.5, y: 0, vy: 0, face: 1, ground: true };
    this.look = new THREE.Vector3(this.p.x, 1.5, 0); this.free = null; this.day = 0.1; this.sky2 = 0;
    this.digAt = null; this.digT = 0; this.warn = 0; this.t = 0; this.sig = '';
    this.sky = makeSky(600); this.scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight('#dfeeff', '#8a7350', 1.4); this.sun = new THREE.DirectionalLight('#fff', 2.4);
    this.sun.castShadow = true; Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 18, bottom: -8, near: 1, far: 90 }); this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.normalBias = 0.05;
    this.lamp = new THREE.PointLight('#ffd9a0', 0, 12, 1.1);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.lamp);
    this.buildLand(); this.buildFarm();
    this.man = M.farmer(); this.man.scale.setScalar(0.86); this.man.userData.setTool(s.tools.pick); this.scene.add(this.man);
    this.fx = new Particles(this.scene);
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.03, 1.03, 2.03), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false })); this.crack.visible = false; this.scene.add(this.crack);
  }
  buildLand() {
    const sc = this.scene, tex = rockTex(), lam = (o) => new THREE.MeshLambertMaterial(o);
    const n = VX * VY;
    this.blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 2), lam({ map: tex }), n);
    const lump = new M.Kit(), r = S.rng(4);
    for (let i = 0; i < 7; i++) lump.ball(0.12 + r() * 0.09, i % 3 ? '#ffffff' : '#d5d5d5', (r() - 0.5) * 0.68, (r() - 0.5) * 0.68, 1, 0);
    this.ores = new THREE.InstancedMesh(lump.geo(), M.flatMat, n);
    this.grass = new THREE.InstancedMesh(new THREE.BoxGeometry(1.001, 0.16, 2.06), lam({ color: '#ffffff' }), VX + 60);
    this.planks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.1, 1.7), lam({ color: '#a87a4a' }), VX);
    for (const m of [this.blocks, this.ores, this.grass, this.planks]) { m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, col.set('#fff')); sc.add(m); }
    // The wall behind the tunnels: one sheet, coloured by depth
    const g = new THREE.PlaneGeometry(160, S.H + 20, 1, (S.H + 20) / 2), pos = g.attributes.position, c = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const d = (S.H + 20) / 2 - pos.getY(i); this.strata(d, col).multiplyScalar(0.42); c.set([col.r, col.g, col.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const wt = rockTex(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(160, S.H + 20);
    const wall = new THREE.Mesh(g, lam({ map: wt, vertexColors: true })); wall.position.set(S.W / 2, -(S.H + 20) / 2, -0.98); sc.add(wall);
    // The farm behind it, and hills beyond
    const land = new THREE.Mesh(new THREE.PlaneGeometry(1400, 420).rotateX(-Math.PI / 2), lam({ color: '#86a84a' })); land.position.set(S.W / 2, -0.01, -211); land.receiveShadow = true; sc.add(land);
    this.front = new THREE.Mesh(new THREE.PlaneGeometry(1400, 420).rotateX(-Math.PI / 2), lam({ color: '#86a84a' })); this.front.position.set(S.W / 2, 0.03, 209); this.front.visible = false; sc.add(this.front);
    const near = new THREE.Mesh(new THREE.PlaneGeometry(200, 7).rotateX(-Math.PI / 2), lam({ color: '#a89055' })); near.position.set(S.W / 2, 0, -4.4); near.receiveShadow = true; sc.add(near);
    const quilt = ['#d9b04a', '#e6c25e', '#9dbb52', '#7d9f45', '#c79a3d', '#b7c763'];
    const patch = new M.Kit(), rr = S.rng(21);
    for (let i = 0; i < 90; i++) { const w = 14 + rr() * 22, d = 8 + rr() * 16, x = -150 + rr() * 370, z = -20 - rr() * 150; patch.box(w, 0.05, d, quilt[(rr() * 6) | 0], x, 0.02 + i * 0.002, z).box(w, 0.05, d, quilt[(rr() * 6) | 0], x, 0.02 + i * 0.002, -z * 0.95); }
    this.quilt = patch.mesh(false); sc.add(this.quilt);
    const tr = new M.Kit(); for (let i = 0; i < 26; i++) { const g1 = M.tree(0.8 + rr() * 0.8).geo(); const kx = -20 + rr() * 115, kz = -11 - rr() * 26; g1.translate(kx, 0, kz); tr.parts.push(g1); } sc.add(tr.mesh(false));
    for (const [z, h, c1, sd] of [[-95, 15, '#6f9a58', 3], [-150, 28, '#6d95a0', 8], [-230, 48, '#8fb0c9', 13]]) {
      const pts = [new THREE.Vector2(-420, -5)]; for (let x = -420; x <= 500; x += 14) pts.push(new THREE.Vector2(x, h * (0.45 + 0.3 * Math.sin(x * 0.021 + sd) + 0.25 * Math.sin(x * 0.047 + sd * 3)))); pts.push(new THREE.Vector2(500, -5));
      const hill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.MeshLambertMaterial({ color: c1 })); hill.position.z = z; sc.add(hill);
    }
    // Wheat along the back of the yard, swaying as one
    this.wheat = M.wheatPatch(220, 26, 3.4, 0.9); this.wheat.position.set(18, 0, -9); const w2 = this.wheat.clone(); w2.position.set(49, 0, -9); this.wheat2 = w2; sc.add(this.wheat, w2);
    this.clouds = []; for (let i = 0; i < 7; i++) { const k = new M.Kit(); for (let j = 0; j < 5; j++) k.ball(3 + rr() * 3, '#ffffff', (j - 2) * 4.4, rr() * 2, rr() * 3, 1, 1.3, 0.6, 1); const c1 = k.mesh(false); c1.children[0].material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8aa0b0', emissiveIntensity: 0.5 }); c1.position.set(-90 + i * 42, 34 + rr() * 22, -120 - rr() * 40); this.clouds.push(c1); sc.add(c1); }
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#fff2c0', fog: false, transparent: true, depthWrite: false })); this.sunDisc.scale.setScalar(90); sc.add(this.sunDisc);
  }
  strata(d, c) {
    const k = [[0, '#8f5d3b'], [6, '#855a3f'], [22, '#7c7871'], [36, '#74726f'], [40, '#5b647a'], [70, '#545a78'], [75, '#4a3b55'], [112, '#3a2f49']];
    let i = 0; while (i < k.length - 2 && d > k[i + 1][0]) i++;
    return c.set(k[i][1]).lerp(col2.set(k[i + 1][1]), clamp((d - k[i][0]) / (k[i + 1][0] - k[i][0])));
  }
  buildFarm() {
    const sc = this.scene;
    const b = M.barn(); b.position.set(BARN, 0, -4.4); const h = M.farmhouse(); h.position.set(S.W - 21, 0, -14); h.scale.setScalar(1.5); sc.add(b, h);
    // A fence line gives the yard some depth
    const f = new M.Kit(); for (let i = 0; i < 40; i++) f.box(0.14, 0.9, 0.14, '#c9b28a', -4 + i * 2, 0.45, -7); f.box(80, 0.1, 0.06, '#c9b28a', 35, 0.72, -7).box(80, 0.1, 0.06, '#c9b28a', 35, 0.4, -7); sc.add(f.mesh());
    this.pad = new THREE.Group(); this.pad.position.set(SILO, 0, -4.2); sc.add(this.pad); this.shipChanged();
    this.farm = new THREE.Group(); sc.add(this.farm); this.machines = [];
    this.icons = {};
  }
  shipChanged() { this.pad.clear(); this.ship = M.ship(this.G.s.ship); this.pad.add(new M.Kit().cyl(2.6, 2.8, 0.2, '#8d8f94', 0, 0.05, 0, 20).mesh(), this.ship); this.ship.position.y = 0.1; }
  bubble(k) {
    if (!this.icons[k]) {
      const t = canvasTex(96, (g, n) => { g.fillStyle = '#f1f8ec'; g.beginPath(); g.arc(n / 2, 40, 36, 0, 7); g.fill(); g.beginPath(); g.moveTo(36, 72); g.lineTo(60, 72); g.lineTo(48, 92); g.fill(); });
      if (k === 'plus') { const g = t.image.getContext('2d'); g.fillStyle = '#1f5941'; g.fillRect(43, 20, 10, 40); g.fillRect(28, 35, 40, 10); }
      else { const im = new Image(); im.onload = () => { t.image.getContext('2d').drawImage(im, 22, 14, 52, 52); t.needsUpdate = true; }; im.src = 'data:image/svg+xml,' + encodeURIComponent(icon(k).replace('<svg class="ic"', '<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52"')); }
      this.icons[k] = new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false });
    }
    return this.icons[k];
  }
  syncFarm() {
    const s = this.G.s, sig = S.plotCount(s) + s.machines.map((m) => m.type + m.plot).join();
    if (sig === this.sig) return;
    this.sig = sig; this.farm.clear(); this.machines = [];
    for (let i = 0; i < S.plotCount(s); i++) {
      const m = s.machines.find((x) => x.plot === i), g = m ? M.machineModels[m.type]() : new M.Kit().box(3, 0.06, 1.8, '#94794a', 0, 0.03, 0).mesh();
      g.position.set(PLOTS[i], 0, -3.6);
      const b = new THREE.Sprite(this.bubble('plus')); b.scale.setScalar(0.95); b.position.set(PLOTS[i], m ? 3.1 : 1.1, -3); b.visible = !m;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 2.4)); hit.position.set(PLOTS[i], 1.6, -3.4); hit.visible = false; hit.userData.plot = i;
      this.farm.add(g, b, hit); this.machines.push({ m, g, b, hit, smoke: 0 });
    }
  }
  drawTiles() {
    const s = this.G.s, x0 = Math.floor(this.look.x) - VX / 2, y0 = Math.max(0, Math.floor(-this.look.y) - VY / 2);
    if (x0 === this.x0 && y0 === this.y0 && !this.dirty) return;
    this.x0 = x0; this.y0 = y0; this.dirty = false;
    let nb = 0, no = 0, ng = 0, np = 0;
    o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1);
    for (let y = y0; y < y0 + VY; y++) for (let x = x0; x < x0 + VX; x++) {
      const inside = x >= 0 && x < S.W, t = S.tileAt(s, x, y);
      if (t === T.air) { if (y === 0) { o3.position.set(x + 0.5, -0.05, 0); o3.updateMatrix(); this.planks.setMatrixAt(np++, o3.matrix); } continue; }
      const d = TILES[t], h = hash(x, y);
      o3.position.set(x + 0.5, -y - 0.5, 0); o3.rotation.z = ((h * 4) | 0) * Math.PI / 2; o3.updateMatrix(); this.blocks.setMatrixAt(nb, o3.matrix); o3.rotation.z = 0;
      if (d.ore || d.relic || !inside) this.strata(y, col); else { col.set(d.color); if (y < 90) col.lerp(this.strata(y, col2.clone()), 0.3); }
      col.multiplyScalar(0.82 + h * 0.3); if (t === T.bedrock && inside) col.set('#221e2c');
      this.blocks.setColorAt(nb++, col);
      if ((d.ore || d.relic) && inside) { o3.position.z = 0; o3.rotation.z = ((h * 4) | 0) * Math.PI / 2; o3.updateMatrix(); this.ores.setMatrixAt(no, o3.matrix); o3.rotation.z = 0; this.ores.setColorAt(no++, d.relic ? col.setRGB(0.4, 3, 2.4) : col.set(ITEMS[d.drop].color).multiplyScalar(d.drop === 'coal' ? 0.45 : 1.25)); }
      if (y === 0) { o3.position.set(x + 0.5, -0.06, 0); o3.updateMatrix(); this.grass.setMatrixAt(ng, o3.matrix); this.grass.setColorAt(ng++, col.set('#86a84a').multiplyScalar(0.92 + h * 0.2)); }
    }
    for (const [m, n] of [[this.blocks, nb], [this.ores, no], [this.grass, ng], [this.planks, np]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  enter() { setMood('farm'); this.G.s.place = 'earth'; }

  solid(x, y) { return S.tileAt(this.G.s, Math.floor(x), Math.floor(-y)) !== T.air; }
  move(dt) {
    const s = this.G.s, p = this.p, boots = TOOLS.boots.levels[s.tools.boots].speed, ax = input.x, ay = input.y, under = p.y < -0.04;
    let digging = null;
    const climb = ay > 0.4 && under;
    p.x += ax * 4.4 * boots * dt;
    if (Math.abs(ax) > 0.15) p.face = Math.sign(ax);
    // Walls
    if (under) for (const sgn of [-1, 1]) {
      const ex = p.x + sgn * HALF;
      const foot = this.solid(ex, p.y + 0.06), head = this.solid(ex, p.y + TALL - 0.04);
      if (!foot && !head) continue;
      p.x = sgn > 0 ? Math.floor(ex) - HALF - 0.001 : Math.floor(ex) + 1 + HALF + 0.001;
      if (Math.sign(ax) === sgn && Math.abs(ax) > 0.4 && Math.abs(ax) >= Math.abs(ay)) {
        const mid = this.solid(ex, p.y + TALL / 2);
        if (mid) digging = [Math.floor(ex), Math.floor(-(p.y + TALL / 2))];
        else p.y += (foot ? 1 : -1) * 2.5 * dt; // line up with the gap
      }
    }
    p.x = clamp(p.x, 0.5, S.W - 0.5);
    // Up and down
    if (climb) { p.vy = 3.6 * boots; } else p.vy = Math.max(-12, p.vy - 24 * dt);
    let ny = p.y + p.vy * dt; p.ground = false;
    const l = p.x - HALF * 0.85, r = p.x + HALF * 0.85;
    if (p.vy > 0 && under) {
      if (this.solid(l, ny + TALL) || this.solid(r, ny + TALL)) {
        ny = -Math.floor(-(ny + TALL)) - 1 - TALL - 0.001; p.vy = 0; if (ny < p.y - 0.3) ny = p.y;
        const c = Math.floor(p.x), row = Math.floor(-(ny + TALL + 0.1));
        if (this.solid(p.x, ny + TALL + 0.1) && Math.abs(ay) > Math.abs(ax)) { if (row >= 0) digging = [c, row]; } else if (Math.abs(ay) > Math.abs(ax)) p.x += (c + 0.5 - p.x) * Math.min(1, dt * 8);
      }
      if (ny >= 0) { ny = 0; p.vy = 0; p.ground = true; }
    } else {
      const plank = p.y >= -0.001 && ny <= 0 && !(ay < -0.6 && !this.solid(p.x, -0.5));
      if (plank) { ny = 0; p.vy = 0; p.ground = true; }
      else if (this.solid(l, ny) || this.solid(r, ny)) { const top = -Math.floor(-ny + 1e-6); ny = Math.min(p.y, top); if (this.solid(l, ny + 0.02) || this.solid(r, ny + 0.02)) ny = p.y; p.vy = 0; p.ground = true; }
    }
    p.y = ny;
    if (p.ground && ay < -0.55 && Math.abs(ay) > Math.abs(ax)) {
      const c = Math.floor(p.x);
      p.x += (c + 0.5 - p.x) * Math.min(1, dt * 10);
      if (this.solid(p.x, p.y - 0.3)) digging = [c, Math.floor(-(p.y - 0.3))];
    }
    this.dig(digging, dt);
    const mv = Math.min(1, climb ? 1 : Math.abs(ax));
    this.man.position.set(p.x, p.y, 0.25);
    const face = climb && !digging ? Math.PI : p.face * Math.PI * 0.42; this.man.rotation.y += (face - this.man.rotation.y) * Math.min(1, dt * 12);
    this.man.userData.anim(dt, { walk: mv, act: !!digging, climb: climb && !digging, air: !p.ground && !climb, aim: digging ? (digging[1] < -(p.y + 0.9) ? 0.9 : digging[1] > -p.y - 0.2 ? -0.8 : 0) : 0 });
  }
  dig(at, dt) {
    const s = this.G.s; this.warn -= dt;
    if (!at) { this.crack.visible = false; this.digAt = null; return; }
    const key = at.join(), t = S.tileAt(s, ...at), d = TILES[t];
    if (key !== this.digAt) { this.digAt = key; this.digT = 0; this.tickT = 0; }
    const c = new THREE.Vector3(at[0] + 0.5, -at[1] - 0.5, 0.95);
    const say = (m) => { if (this.warn <= 0) { this.warn = 2.6; sfx.no(); ui.toast(m, true); } };
    if (!S.canDig(s, t)) { this.crack.visible = false; return say(d.tier > 9 ? 'Bedrock. Nothing gets through that.' : `${d.name} is too hard. You need a ${TOOLS.pick.levels[d.tier].name.toLowerCase()}.`); }
    // Upwards is always allowed, or a full bag could bury you
    if (d.ore && S.bagCount(s) >= S.bagCap(s) && at[1] >= Math.floor(-(this.p.y + TALL / 2))) { this.crack.visible = false; return say('Your bag is full. Carry it up to the barn.'); }
    this.digT += (dt * S.pickPower(s)) / d.hp; this.tickT -= dt;
    this.crack.visible = true; this.crack.position.set(c.x, c.y, 0); this.crack.material.opacity = clamp(this.digT * 1.1);
    const shade = d.ore ? ITEMS[d.drop].color : d.relic ? '#6bffd0' : d.color;
    if (this.tickT <= 0) { this.tickT = 0.17; sfx.dig(); this.fx.burst(c, shade, 3, { size: 0.09, vel: 2 }); }
    if (this.digT < 1) return;
    const got = S.dig(s, ...at); this.dirty = true; this.digAt = null; this.crack.visible = false;
    sfx.break(); this.fx.burst(c, shade, 9, { size: 0.15, vel: 2.6 });
    if (got.relic !== undefined) { sfx.learn(); ui.toast(`${RELICS[got.relic % RELICS.length]} +${got.rp} ${icon('rp')}`); }
    else if (got.n && got.item !== 'stone') { sfx.ore(); ui.toast(`+${got.n} ${icon(got.item)}`); }
    this.G.changed();
  }
  unload() {
    const s = this.G.s;
    if (!S.bagCount(s)) return;
    ui.gained(S.emptyBag(s)); sfx.bank(); this.G.changed();
  }
  async winch() {
    this.G.cineOn(false); sfx.hop();
    await ui.fade(1, '#000', 0.25); Object.assign(this.p, { x: BARN, y: 0, vy: 0 }); this.look.set(BARN, 1.5, 0); await ui.fade(0, '#000', 0.25);
    this.G.cineOff();
  }
  actions() {
    const s = this.G.s, p = this.p, out = [];
    if (p.y < -1.5) { if (s.research.winch) out.push({ id: 'winch', label: 'Winch home', run: () => this.winch() }); return out; }
    if (Math.abs(p.x - SILO) < 3.4) {
      if (!s.ship) out.push({ id: 'silo', label: 'Old silo', run: () => ui.panel('ship') });
      else out.push({ id: 'fly', label: 'Lift off', run: () => this.board() }, { id: 'shipinfo', slot: 'second', label: 'Ship', run: () => ui.panel('ship') });
      return out;
    }
    if (Math.abs(p.x - BARN) < 2.4) { out.push({ id: 'barn', label: 'Barn', run: () => ui.panel('barn') }); return out; }
    const i = PLOTS.slice(0, S.plotCount(s)).findIndex((x) => Math.abs(x - p.x) < 1.8);
    if (i >= 0) { const m = s.machines.find((q) => q.plot === i); out.push({ id: 'plot' + i, label: m ? MACHINES[m.type].name : 'Build here', run: () => ui.panel('farm', i) }); }
    return out;
  }
  async board() {
    const s = this.G.s, need = SHIPS[s.ship].fuel, first = !s.leftEarth;
    if (S.count(s, 'fuel') < need) { sfx.no(); return ui.toast(`You need ${need} ${icon('fuel')} to lift off. You have ${S.count(s, 'fuel')}.`, true); }
    S.emptyBag(s); S.launch(s); this.G.changed();
    await this.launchScene(first); this.G.go('space', { from: 'earth' });
  }
  // The moment the game stops being flat: the camera leaves the side view and swings round the ship.
  async launchScene(first) {
    const G = this.G; G.cineOn(true); this.man.visible = false; this.front.visible = true;
    const base = this.pad.position, f = (this.free = { p: this.cam.position.clone(), l: this.look.clone() }), p0 = f.p.clone(), l0 = f.l.clone();
    await tween(1.6, (k) => { k = smooth(k); f.p.lerpVectors(p0, new THREE.Vector3(SILO, 3, 19), k); f.l.lerpVectors(l0, new THREE.Vector3(SILO, 3, -4), k); });
    if (first) await ui.say([['You', 'Somebody will have to feed the chickens.']]);
    sfx.rumble(7); this.burn = 1;
    await tween(1.6, (k) => { this.shake = k * 0.12; });
    await tween(6.2, (k) => {
      const h = 170 * k * k * k + 6 * k, a = smooth(clamp((k - 0.12) / 0.7)) * 2.5, up = smooth(clamp((k - 0.2) / 0.6));
      this.ship.position.y = 0.1 + h; this.shake = 0.12 * (1 - k);
      const R = 21 - 8 * up, high = smooth((k - 0.62) / 0.38); f.l.set(SILO, h + 3 + high * 2.5, base.z);
      f.p.set(SILO + Math.sin(a) * R, h + 3 + up * 11 - high * 17, base.z + Math.cos(a) * R); this.sky2 = smooth((k - 0.45) / 0.55);
    });
    this.shake = 0;
    await ui.fade(1, '#050818', 0.6); G.cineOff();
  }
  async intro() {
    const G = this.G; G.cineOn(true); this.day = 0.84; this.p.x = BARN + 5; this.look.set(BARN + 6, 2.2, 0); this.man.position.set(this.p.x, 0, 0.25); this.man.rotation.y = 0.5; this.man.userData.setTool(0);
    const f = (this.free = { p: new THREE.Vector3(BARN + 6, 3, 17), l: new THREE.Vector3(BARN + 6, 2.2, 0) });
    const sau = M.saucer(), al = M.oolu(), beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 5.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#9fffe0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const li = new THREE.PointLight('#8dffe0', 0, 30, 1); sau.scale.setScalar(1.1); al.scale.setScalar(0.95); al.visible = false; sau.position.set(60, 40, -30); this.scene.add(sau, al, beam, li);
    const X = BARN + 8.6; al.position.set(X, 0, 0.2); al.rotation.y = -0.7; beam.position.set(X, 2.6, 0); li.position.set(X, 4, 3);
    this.extra = (t) => { sau.rotation.y = t * 1.5; al.userData.anim(t); };
    await ui.fade(0, '#000', 1.2); await wait(0.6);
    await ui.say(INTRO.slice(0, 1));
    sfx.warp();
    await tween(2.6, (k) => { k = smooth(k); sau.position.set(lerp(60, X, k), lerp(40, 5.6, k) + Math.sin(k * 9) * (1 - k) * 2, lerp(-30, 0, k)); li.intensity = k * 40; });
    await tween(0.8, (k) => { beam.material.opacity = k * 0.35; }); al.visible = true;
    await tween(1.4, (k) => { al.position.y = lerp(4.4, 0, smooth(k)); this.man.rotation.y = lerp(0.5, 1.2, k); });
    await tween(0.7, (k) => { f.p.z = lerp(17, 11.5, smooth(k)); f.p.y = lerp(3, 2.1, smooth(k)); f.l.y = lerp(2.2, 1.4, smooth(k)); f.p.x = f.l.x = lerp(BARN + 6, BARN + 6.8, smooth(k)); beam.material.opacity = 0.35 * (1 - k); });
    await ui.say(INTRO.slice(1));
    await tween(0.6, (k) => { beam.material.opacity = k * 0.35; }); await tween(1, (k) => { al.position.y = 4.6 * smooth(k); f.p.z = lerp(11.5, 17, smooth(k)); }); al.visible = false; beam.visible = false; sfx.warp();
    await tween(1.8, (k) => { const q = k * k * k; sau.position.set(X + q * 40, 5.6 + q * 70, -q * 60); li.intensity = 40 * (1 - k); });
    this.scene.remove(sau, al, beam, li); this.extra = null;
    await tween(2.2, (k) => { this.day = (0.84 + 0.22 * smooth(k)) % 1; });
    this.free = null; G.s.introSeen = true; G.cineOff(); G.changed();
  }
  update(dt) {
    const s = this.G.s, p = this.p; this.t += dt; const t = this.t;
    if (!this.G.cine) this.day = (this.day + dt / 420) % 1;
    this.syncFarm();
    if (!this.G.cine) {
      if (this.tool !== s.tools.pick) { this.tool = s.tools.pick; this.man.userData.setTool(this.tool); }
      for (let left = dt; left > 0; left -= 1 / 60) this.move(Math.min(left, 1 / 60));
      if (p.y > -0.5 && Math.abs(p.x - BARN) < 2.2) this.unload();
      const acts = this.actions(); ui.actions(acts); if (input.primary && !this.was) acts[0]?.run(); this.was = input.primary;
      for (const [x, y] of input.taps) {
        ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.cam);
        const hit = p.y > -6 && ray.intersectObjects(this.machines.map((m) => m.hit))[0]; if (hit) { sfx.tap(); ui.panel('farm', hit.object.userData.plot); }
      }
      const d = Math.max(0, Math.round(-p.y)); ui.bag(s, d ? `${d} m down` : ''); ui.gauge(null);
      const far = []; if (p.y > -3) { if (Math.abs(p.x - BARN) > 13) far.push(['barn', 'Barn', BARN]); if (s.ship || s.research.rocketry) if (Math.abs(p.x - SILO) > 13) far.push(['silo', s.ship ? SHIPS[s.ship].name : 'Silo', SILO]); }
      ui.marks(far.map(([id, text, x]) => ({ id, text, sub: `${Math.abs(x - p.x) | 0} m`, ...toScreen(new THREE.Vector3(x, 2.5, 0), this.cam, 60), on: false })));
    } else { this.man.userData.anim(dt, {}); ui.marks([]); }
    for (const q of this.machines) {
      if (!q.m) { q.b.visible = !this.G.cine; q.b.position.y = 1.15 + Math.sin(t * 2 + q.g.position.x) * 0.08; continue; }
      const why = S.stalled(s, q.m), on = why === null; q.g.userData.anim(t, on, q.m);
      const short = why && why !== 'full' && why !== 'off'; q.b.visible = !!short; if (short) q.b.material = this.bubble(why);
      const sm = q.g.userData.smoke; if (on && sm && p.y > -8 && (q.smoke -= dt) < 0) { q.smoke = 0.28; this.fx.burst(new THREE.Vector3(...sm).add(q.g.position), '#c9ccd0', 1, { vel: 0.15, size: 0.22, life: 1.7, g: -0.5, grow: 0.25, dir: new THREE.Vector3(0.3, 0.8, 0) }); }
    }
    this.extra?.(t); this.ship.userData.anim(t, this.burn || 0);
    if (this.burn) for (let i = 0; i < 2; i++) this.fx.burst(this.ship.position.clone().add(this.pad.position).add(new THREE.Vector3(0, 0.3, 0)), i ? '#ffb040' : '#d8d8dc', 1, { vel: 1.6, size: 0.4, life: 1, g: 2, grow: 0.5, dir: new THREE.Vector3(0, -5, 0) });
    this.wheat.rotation.z = this.wheat2.rotation.z = Math.sin(t * 1.1) * 0.012;
    for (const c of this.clouds) { c.position.x += dt * 0.7; if (c.position.x > 210) c.position.x = -120; }
    this.light(p); this.fx.update(dt, UP);
    // Camera: always square-on to the farm, unless a scene has taken it
    const cam = this.cam, wide = cam.aspect > 1 ? 1 : 1.5;
    if (this.free) { cam.position.copy(this.free.p); cam.lookAt(this.free.l); }
    else {
      const k = 1 - Math.exp(-dt * 7), deep = clamp(-p.y / 5); this.look.x += (clamp(p.x + p.face * 0.8, 9, S.W - 7) - this.look.x) * k; this.look.y += (p.y + lerp(1.9, 0.4, deep) - this.look.y) * k;
      cam.position.set(this.look.x, this.look.y + lerp(1.3, 2.2, deep), lerp(15.5, 13.5, deep) * wide); cam.lookAt(this.look);
    }
    if (this.shake) { cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; }
    this.sky.position.copy(cam.position);
    this.drawTiles();
  }
  light(p) {
    let i = 0; while (i < DAY.length - 2 && this.day > DAY[i + 1][0]) i++;
    const a = DAY[i], b = DAY[i + 1], k = clamp((this.day - a[0]) / (b[0] - a[0])), u = this.sky.material.uniforms, sp = this.sky2;
    const deep = clamp((-p.y - 0.5) / 11), y = this.free ? this.free.l : this.look;
    u.top.value.lerpColors(a[1], b[1], k).lerp(col.set('#03040c'), sp); u.low.value.lerpColors(a[2], b[2], k).lerp(col.set('#2a5a9a'), sp * 0.85); u.stars.value = Math.max(lerp(a[6], b[6], k), sp);
    this.farm.children.forEach((o) => { if (o.isSprite && !this.G.playing) o.visible = false; });
    this.scene.fog.color.copy(u.low.value); this.scene.fog.near = 60 + sp * 120; this.scene.fog.far = 330 + sp * 300;
    this.sun.color.lerpColors(a[3], b[3], k); this.sun.intensity = lerp(a[4], b[4], k) * (1 - deep); this.hemi.intensity = lerp(a[5], b[5], k) * lerp(1, 0.13, deep);
    const ang = lerp(-0.7, 0.75, clamp(this.day / 0.7)), night = this.day > 0.7; this.sun.position.set(y.x + Math.sin(night ? -0.5 : ang) * 30, y.y + 26, 24); this.sun.target.position.set(y.x, y.y, -2);
    this.sunDisc.position.set(this.cam.position.x + Math.sin(ang) * 230, 20 + Math.cos(ang * 1.7) * 95, -330); this.sunDisc.material.opacity = night ? 0 : 1 - sp; this.sunDisc.material.color.copy(this.sun.color);
    const r = TOOLS.lamp.levels[this.G.s.tools.lamp].range; this.lamp.position.set(p.x, p.y + 0.8, 2.6); this.lamp.distance = r + 4; this.lamp.intensity = r * 2.6 * Math.max(deep, night && p.y > -1 ? 0.18 : 0);
    if (!this.G.cine) setMood(p.y < -7 ? 'under' : 'farm');
  }
}
