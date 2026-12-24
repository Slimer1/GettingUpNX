// Loads the baked bodies, and moves soldiers: every bone is placed by hand each frame (gait, aim and two-bone IK), no clips.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { PI, sin, cos, min, max, abs } = Math, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

export async function loadBin(url, uvScale) {
  const buf = await (await fetch(url)).arrayBuffer(), h = new Uint32Array(buf, 0, 4), [n, ni, skinned, big] = h; let o = 16;
  const take = (T, len) => { const a = new T(buf, o, len); o += a.byteLength + 3 & ~3; return a; }, g = new THREE.BufferGeometry(), pos = take(Float32Array, n * 3), nor = take(Int8Array, n * 4), col = take(Uint8Array, n * 4);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (skinned) { g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4, true)); }
  g.setIndex(new THREE.BufferAttribute(take(big ? Uint32Array : Uint16Array, ni), 1));
  const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const nx = abs(nor[i * 4]), ny = abs(nor[i * 4 + 1]), nz = abs(nor[i * 4 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; uv[i * 2] = (nx > nz ? z : x) * uvScale; uv[i * 2 + 1] = (ny > nx && ny > nz ? z : y) * uvScale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (skinned) chunky(g); return g;
}
/** heroic proportions: large head, hands and boots on a narrower waist. widths change, bone lengths do not */
function chunky(g) {
  const p = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, o = V(), q = V(), c = V(), d = V(), end = [null, null, null, null, B.el, B.wr, null, B.el, B.wr, null, B.kn, B.an, null, B.kn, B.an, null], w = [.98, .95, 1.05, 1.20, 1.12, 1.24, 1.34, 1.12, 1.24, 1.34, 1.04, 1.20, 1.26, 1.04, 1.20, 1.26];
  for (let i = 0; i < p.count; i++) { o.fromBufferAttribute(p, i); q.set(0, 0, 0); for (let k = 0; k < 4; k++) { const b = I.getComponent(i, k), f = W.getComponent(i, k); if (!f) continue; const a = BIND[b], s = b < 10 && b > 3 && b < 7 || b > 9 && b < 13 ? -1 : 1; c.copy(a); if (end[b]) { d.copy(mir(end[b], s)).sub(a); const L = d.lengthSq(); c.addScaledVector(d, cl(o.clone().sub(a).dot(d) / L)); } else if (b === 12 || b === 15) c.y = 0; else if (b < 3) c.y = o.y; q.addScaledVector(d.copy(o).sub(c), f * (w[b] - 1)); } p.setXYZ(i, o.x + q.x, o.y + q.y, o.z + q.z); }
}
/** baked bodies keep roughness in the colour's alpha */
export function bodyMat(tex, extra) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: tex('cloth_n'), normalScale: new THREE.Vector2(.9, .9), roughness: 1, metalness: 0, ...extra }); m.defines = { ...m.defines, RIM: '1.6', NW: '(.26 * (1. - smoothstep(4., 13., vViewPosition.z)))' };
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '{ vec3 q = vColor.rgb * vColor.rgb; float l = dot(q, vec3(.3, .6, .1)); diffuseColor.rgb *= clamp(mix(vec3(l), q, 1.22), 0., 1.) * 2.5; } diffuseColor.a = 1.;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;'); }; return m;
}
const B = { hips: V(0, .98, 0), spine: V(0, 1.10, .005), chest: V(0, 1.28, .01), head: V(0, 1.53, 0), sh: V(.185, 1.445, .01), el: V(.315, 1.195, .015), wr: V(.43, .965, -.01), hip: V(.095, .945, 0), kn: V(.112, .515, -.012), an: V(.122, .095, .02) };
const mir = (v, s) => V(v.x * s, v.y, v.z), BIND = [B.hips, B.spine, B.chest, B.head, mir(B.sh, -1), mir(B.el, -1), mir(B.wr, -1), B.sh, B.el, B.wr, mir(B.hip, -1), mir(B.kn, -1), mir(B.an, -1), B.hip, B.kn, B.an];
const L1 = B.sh.distanceTo(B.el), L2 = B.el.distanceTo(B.wr), K1 = B.hip.distanceTo(B.kn), K2 = B.kn.distanceTo(B.an);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler();
const basis = (m, d, p) => { t1.copy(d).normalize(); t2.copy(p).addScaledVector(t1, -p.dot(t1)).normalize(); t3.crossVectors(t1, t2); return m.makeBasis(t1, t2, t3); };
function aimQ(q, bd, bp, d, p) { basis(m2, bd, bp).transpose(); basis(m1, d, p).multiply(m2); return q.setFromRotationMatrix(m1); }
const FW = V(0, 0, -1), DN = V(0, -1, 0), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V();
export class Soldier {
  constructor(kind, res, scene) { this.arms = kind === 'feral' ? 'claw' : ['settler', 'keeper', 'trader'].includes(kind) ? 'idle' : 'gun';
    this.kind = kind; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.bones = BIND.map((b, i) => { const o = new THREE.Bone(); o.position.copy(b); this.tilt.add(o); return o; });
    const inv = BIND.map(b => new THREE.Matrix4().makeTranslation(-b.x, -b.y, -b.z)), sk = new THREE.Skeleton(this.bones, inv);
    this.hi = new THREE.SkinnedMesh(res[kind], res.mat); this.lo = new THREE.SkinnedMesh(res[kind + '_lo'], res.mat); for (const m of [this.hi, this.lo]) { m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; this.tilt.add(m); }
    this.lo.castShadow = true; this.hi.castShadow = false; this.hi.receiveShadow = this.lo.receiveShadow = true;
    this.gun = new THREE.Mesh(res.gun, res.gunMat); this.gun.castShadow = true; this.root.add(this.gun); const s = kind === 'heavy' ? 1.1 : 1; this.root.scale.setScalar(s); scene.add(this.root);
    this.muzzle = V(); this.headPos = V(); this.reset();
  }
  reset() { this.phase = Math.random(); this.ready = 0; this.kick = 0; this.flinch = 0; this.dead = -1; this.crouch = 0; this.mv = V(); this.fall = 0; this.tilt.rotation.set(0, 0, 0); this.tilt.position.set(0, 0, 0); }
  lod(near) { this.hi.visible = near; this.lo.visible = true; this.lo.material = near ? Soldier.shadowOnly : this.hi.material; }
  limb(i, a, target, pole, l1, l2, bd1, bd2, bp) { // bones i, i+1 from a to target; returns the end
    const d = a1.copy(target).sub(a); let L = d.length(); const D = min(L, (l1 + l2) * .999); d.divideScalar(L || 1); const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), s = Math.sqrt(max(0, 1 - c * c));
    const p = a2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), mid = a3.copy(a).addScaledVector(d, l1 * c).addScaledVector(p, l1 * s), end = a4.copy(a).addScaledVector(d, D);
    const b1 = this.bones[i], b2 = this.bones[i + 1]; b1.position.copy(a); aimQ(b1.quaternion, bd1, bp, a5.copy(mid).sub(a), p); b2.position.copy(mid); aimQ(b2.quaternion, bd2, bp, a5.copy(end).sub(mid), p); return end;
  }
  /** vel: local velocity (x right, z back). pitch: aim up. want: 0 carried, 1 shouldered */
  update(dt, vel, pitch, want, crouch) {
    const b = this.bones, S = this; if (S.dead >= 0) S.dead += dt;
    S.ready += (want - S.ready) * min(1, dt * 7); S.kick *= Math.exp(-dt * 16); S.flinch *= Math.exp(-dt * 7); S.crouch += (crouch - S.crouch) * min(1, dt * 6); S.mv.lerp(vel, min(1, dt * 8));
    const D = S.dead >= 0 ? ease(cl(S.dead / .45)) : 0, sp = S.mv.length() * (1 - D), run = cl((sp - 2) / 2.5), stride = mix(.62, 1.5, cl(sp / 5)) * cl(sp / .6), cad = sp > .05 ? sp / max(.35, stride * 1.75) : 0; S.phase = (S.phase + cad * dt) % 1;
    const w = S.phase * PI * 2, cr = S.crouch * (1 - D), mvx = sp > .05 ? S.mv.x / sp : 0, mvz = sp > .05 ? S.mv.z / sp : -1;
    // body
    const hip = b[0].position.set(sin(w) * .018 * cl(sp), .965 - cr * .36 - run * .045 + abs(cos(w)) * .035 * cl(sp / 3) - D * .1, cr * .08); b[0].quaternion.setFromEuler(e1.set(-run * .12 - cr * .15 + D * .1 * S.fall, sin(w) * .10 * cl(sp / 3), sin(w) * .03 * cl(sp)));
    const lean = -((S.arms === 'claw' ? .30 : S.arms === 'idle' ? .02 : .07) + run * .24 + cr * .22) * (1 - D) + S.kick * .05 + S.flinch * .35, tw = (S.arms === 'gun' ? -.42 * S.ready - .15 : 0) * (1 - D) - sin(w) * .10 * run;
    const joint = (i, p, o, x, y, z) => { b[i].position.copy(BIND[i]).sub(BIND[p]).applyQuaternion(b[p].quaternion).add(b[p].position); b[i].quaternion.setFromEuler(e1.set(x, y, z, 'YXZ')); };
    joint(1, 0, 0, lean * .6 + pitch * .15, tw * .4, 0); joint(2, 1, 0, lean + pitch * .3 + D * S.fall * .25, tw, -.03 * S.ready); joint(3, 2, 0, pitch * .8 * (1 - D) - .03 + D * S.fall * .45, D * .7, -.10 * S.ready * (1 - D) + D * .2);
    // legs
    for (const s of [-1, 1]) {
      const i = s < 0 ? 10 : 13, f = (S.phase + (s < 0 ? 0 : .5)) % 1, st = .56; let along, lift = 0, toe = 0;
      if (f < st) along = mix(.5, -.5, f / st); else { const u = (f - st) / (1 - st); along = mix(-.5, .5, ease(u)); lift = sin(u * PI) * mix(.07, .24, run) * cl(sp); toe = -sin(u * PI) * .5 * run - (1 - u) * .5 * cl(sp / 2); }
      const h = V(s * .095, -.035, 0).applyQuaternion(b[0].quaternion).add(hip), idle = 1 - cl(sp), tg = V(s * (.125 + .03 * cr + D * .10) + mvx * along * stride * .55, .095 + lift, mvz * along * stride * .55 + idle * (s < 0 ? -.17 : .16) * (1 - D) - cr * (s < 0 ? .16 : -.24) - (D ? S.fall * D * (s < 0 ? .05 : .28) : 0));
      if (D) tg.y = mix(tg.y, .09 + (s > 0 ? .12 : 0), D);
      const e = S.limb(i, h, tg, a5.clone().set(s * .22, .08, -1), K1, K2, KD1[s], KD2[s], FW); b[i + 2].position.copy(e); b[i + 2].quaternion.setFromEuler(e1.set(toe + D * -.5, -s * .12, 0, 'YXZ'));
    }
    // rifle, then hands onto it
    const g = S.gun, r = S.ready, ch = b[2];
    if (S.dead < 0) {
      t1.set(mix(.13, .135, r), mix(1.17, 1.43, r), mix(-.27, -.36, r)).sub(BIND[2]).applyQuaternion(q1.setFromEuler(e1.set(lean * .8 + pitch * .5, tw * .25, 0))).add(ch.position); g.position.copy(t1); g.position.z += S.kick * .05;
      g.quaternion.setFromEuler(e1.set(mix(-.45, pitch, r) + S.kick * .06, mix(.75, .02, r), mix(-.2, 0, r), 'YXZ'));
    } else if (S.dead < 1.2 && S.arms === 'gun') { if (!S.gv) { S.gv = V((Math.random() - .5) * 1.2, .6, -.7); } S.gv.y -= 9 * dt; g.position.addScaledVector(S.gv, dt); g.rotateZ(dt * 3 * (g.position.y > .1 ? 1 : 0)); if (g.position.y < .03) { g.position.y = .03; S.gv.set(0, 0, 0); g.rotation.set(0, g.rotation.y, PI / 2); } }
    for (const s of [-1, 1]) {
      const i = s < 0 ? 4 : 7, sh = mir(B.sh, s).sub(BIND[2]).applyQuaternion(ch.quaternion).add(ch.position); let tg;
      if (S.arms !== 'gun' && S.dead < 0) { g.visible = false; const sw = sin(w + (s > 0 ? 0 : PI)) * cl(sp) * mix(.14, .32, run), hit = S.kick, br = sin((S.clk = (S.clk || 0) + dt * .5) * 2) * .012; if (S.arms === 'claw') tg = V(s * mix(.30, .15, r), mix(.95, 1.30, r) + sw * .3 * r - hit * .35 * (s > 0 ? 1 : .4), mix(-.16, -.46, r) + sw * .5 - hit * .16); else { const q = (S.talk || 0) * (s > 0 ? 1 : .55); tg = V(s * mix(.29, .20, q), mix(.93, 1.16 + sin(S.clk * 7 + s) * .06, q) + br, mix(-.05 + sw, -.33, q)); } }
      else if (S.dead < 0) { tg = (s > 0 ? V(.012, -.085, .067) : V(-.01, -.035, -.21)).applyQuaternion(g.quaternion).add(g.position); tg.add(t1.set(s * .018, -.015, .075).applyQuaternion(g.quaternion)); } else { const l = S.fall; tg = V(s * mix(.35, .62, D), mix(1.1, s > 0 ? 1.55 : 1.05, D), mix(-.3, .06 * l - .02, D)); }
      const e = S.limb(i, sh, tg, a5.clone().set(s * mix(.55, 1.1, D), -1 + D * .6, mix(.35, .1, D)), L1, L2, AD1[s], AD2[s], AP); b[i + 2].position.copy(e); const hb = b[i + 2].quaternion.copy(b[i + 1].quaternion);
      if (S.dead < 0 && s < 0 && S.arms === 'gun') hb.premultiply(q1.setFromAxisAngle(a5.set(1, 0, 0), .5));
    }
    if (S.dead >= 0) { const t = S.dead, a = t < .72 ? (t / .72) ** 2.1 : 1 - .035 * Math.exp(-(t - .72) * 9) * sin((t - .72) * 22), y = .16 * cl(t / .7); S.tilt.rotation.x = S.fall * a * PI * .5 * 1; S.tilt.position.y = y; }
  }
  die(fall) { this.dead = 0; this.fall = fall; this.gv = null; }
}
const dir = (a, b, s) => mir(b, s).sub(mir(a, s)).normalize(), both = (a, b) => ({ '-1': dir(a, b, -1), 1: dir(a, b, 1) }), KD1 = both(B.hip, B.kn), KD2 = both(B.kn, B.an), AD1 = both(B.sh, B.el), AD2 = both(B.el, B.wr), AP = V(0, 0, 1);
Soldier.shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
