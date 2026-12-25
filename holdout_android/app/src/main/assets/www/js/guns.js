// Every gun is modelled here in metres. Side-view coordinates: f = forward along the bore, y = up from the bore, x = right.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from '../vendor/BufferGeometryUtils.js';
import { FINISH, ELEM } from './makers.js'; import { kit, ARMS } from './arsenal.js'; import { kit2 } from './kit2.js'; import { STEAM } from './steam.js'; import { BROOD } from './alien.js'; import { NEON } from './neon.js'; import { TUBES } from './launchers.js';
for (const [k, v] of Object.entries({ brannigan: STEAM, halcyon: BROOD, lumen: NEON })) ARMS[k] = v; for (const [k, f] of Object.entries(TUBES)) if (ARMS[k]) ARMS[k].launcher = f;

const { PI } = Math;
export const gunMats = tex => {
  const std = (map, o) => new THREE.MeshStandardMaterial({ map: tex(map, 1), normalMap: tex(map + '_n'), roughnessMap: tex(map + '_r'), vertexColors: true, defines: { STANDARD: '', RIM: '.9' }, ...o });
  return {
    metal: std('gun', { metalness: .82, roughness: .62, envMapIntensity: 1.25 }),
    steel: std('gun', { metalness: 1, roughness: .42, envMapIntensity: 1.3 }),
    poly: std('gun', { metalness: 0, roughness: 1, normalScale: new THREE.Vector2(1.1, 1.1) }),
    wood: std('walnut', { metalness: 0, roughness: .95 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x223344, metalness: .1, roughness: .04, transparent: true, opacity: .07, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }),
    dot: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, .5, .25), transparent: true, depthTest: false, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
};
// tints: [r,g,b] and how much an edge is worn to bare metal
const T = { blk: [[.052, .053, .057], .30], recv: [[.075, .076, .082], .36], dark: [[.02, .02, .022], .05], poly: [[.045, .046, .048], .07], tan: [[.36, .27, .175], .10],
  steel: [[.45, .45, .46], .4], bright: [[.68, .67, .65], .2], wood: [[.62, .66, .7], .12], brass: [[.85, .58, .22], .2], red: [[.24, .018, .014], .1], rub: [[.024, .024, .025], .03], park: [[.10, .10, .098], .34], olive: [[.15, .155, .10], .10] };

T.dial = [[.86, .80, .64], 0]; T.eyeb = [[.86, .78, .35], 0]; T.chk = [[.045, .048, .056], .05];
let CUR = null; const FACE = { recv: 1, park: 1, tan: 1, chk: 2 };
class B {
  constructor() { this.parts = {}; }
  put(part, mat, geo, tint, axis = 'x', uvs = 4) {
    let g = geo.index ? geo.toNonIndexed() : geo; g = toCreasedNormals(g, .62);
    if (CUR?.wide && axis === 'x' && mat !== 'glass') { const q = g.attributes.position; for (let i = 0; i < q.count; i++) q.setX(i, q.getX(i) * CUR.wide); }
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
    const [rgb, wear] = CUR?.t[tint] || T[tint]; if (CUR && mat === 'wood' && !CUR.wood) { mat = 'poly'; if (tint === 'wood') axis = 'x'; }
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i)), X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      const m = axis === 'x' ? nx : nz, bev = m > .2 && m < .93 ? 1 : 0, w = bev * Math.min(1, wear * 1.8 + .25) * (.55 + .45 * Math.sin(Z * 91 + Y * 57 + X * 200));
      for (let k = 0; k < 3; k++) c[i * 3 + k] = rgb[k] * (1 - w) + (tint === 'wood' ? 1.4 : rgb[k] * 1.5 + .16) * w;
      if (nx >= ny && nx >= nz) { uv[i * 2] = Z * uvs; uv[i * 2 + 1] = Y * uvs; } else if (ny >= nz) { uv[i * 2] = Z * uvs; uv[i * 2 + 1] = X * uvs; } else { uv[i * 2] = X * uvs; uv[i * 2 + 1] = Y * uvs; }
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', n); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (CUR) o.setAttribute('pt', new THREE.BufferAttribute(new Float32Array(p.count).fill(FACE[tint] || 0), 1));
    ((this.parts[part] ??= {})[mat] ??= []).push(o); return this;
  }
  static shape(pts) { // [a,b,r?] corners, rounded by r
    const s = new THREE.Shape(), n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = p[2] || 0;
      if (!r) return i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]);
      const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]), ra = Math.min(r, da * .49) / da, rb = Math.min(r, db * .49) / db;
      const x0 = p[0] + (a[0] - p[0]) * ra, y0 = p[1] + (a[1] - p[1]) * ra; i ? s.lineTo(x0, y0) : s.moveTo(x0, y0);
      s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb);
    }); s.closePath(); return s;
  }
  // side profile, w wide in x
  prof(part, mat, tint, pts, w, { x = 0, bevel = .0016, holes = [], seg = 1, curve = 5 } = {}) {
    const s = B.shape(pts); holes.forEach(h => s.holes.push(B.shape(h)));
    const b = Math.min(bevel, w * .45), g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: curve });
    g.translate(0, 0, -w / 2 + b); g.rotateY(PI / 2); g.translate(x, 0, 0); return this.put(part, mat, g, tint);
  }
  // cross-section (x,y) pushed along the bore
  xs(part, mat, tint, pts, f0, f1, { bevel = .0012, curve = 6 } = {}) {
    const g = new THREE.ExtrudeGeometry(B.shape(pts), { depth: f1 - f0 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve });
    g.translate(0, 0, -f1 + bevel); return this.put(part, mat, g, tint, 'z');
  }
  box(part, mat, tint, f0, f1, y0, y1, w, x = 0, bevel = .0008) { return this.prof(part, mat, tint, [[f0, y0], [f1, y0], [f1, y1], [f0, y1]], w, { x, bevel: Math.min(bevel, (y1 - y0) * .3, (f1 - f0) * .3) }); }
  // turned part: list of [f, r]
  lathe(part, mat, tint, pts, y = 0, x = 0, seg = 20) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(Math.max(p[1], 1e-5), p[0])), seg); g.rotateX(-PI / 2); g.translate(x, y, 0); return this.put(part, mat, g, tint, 'z'); }
  tube(part, mat, tint, f0, f1, r, y = 0, x = 0, seg = 18, c = .0008) { return this.lathe(part, mat, tint, [[f0, 0], [f0, r - c], [f0 + c, r], [f1 - c, r], [f1, r - c], [f1, 0]], y, x, seg); }
  ring(part, mat, tint, f0, f1, r, ri, y = 0, x = 0, seg = 28, c = .0008) { return this.lathe(part, mat, tint, [[f0, ri], [f0, r - c], [f0 + c, r], [f1 - c, r], [f1, r - c], [f1, ri], [f0, ri]], y, x, seg); }
  pin(part, mat, tint, f, y, r, w, x = 0, seg = 12) { const g = new THREE.CylinderGeometry(r, r, w, seg); g.rotateZ(PI / 2); g.translate(x, y, -f); return this.put(part, mat, g, tint); }
  post(part, mat, tint, f, x, y0, y1, r, seg = 12) { const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg); g.translate(x, (y0 + y1) / 2, -f); return this.put(part, mat, g, tint, 'z'); }
  screw(part, f, y, r, x) { this.pin(part, 'steel', 'steel', f, y, r, .0014, x, 14); return this.box(part, 'poly', 'dark', f - r * .75, f + r * .75, y - r * .13, y + r * .13, .0003, x + Math.sign(x) * .0007, 0); }
  rail(part, tint, f0, f1, y, w = .021) { // picatinny, base at y
    this.xs(part, 'metal', tint, [[-w * .36, y], [w * .36, y], [w * .36, y + .003], [-w * .36, y + .003]], f0, f1, { bevel: 0 });
    for (let f = f0; f < f1 - .004; f += .01) this.xs(part, 'metal', tint, [[-w * .36, y + .0025], [w * .36, y + .0025], [w * .5, y + .005], [w * .4, y + .0082], [-w * .4, y + .0082], [-w * .5, y + .005]], f, f + .0055, { bevel: .0004 });
    return this;
  }
  done(mats) {
    const root = new THREE.Group(), out = {}; let tris = 0;
    for (const [name, ms] of Object.entries(this.parts)) {
      const g = out[name] = new THREE.Group(); g.name = name;
      for (const [m, list] of Object.entries(ms)) { const geo = mergeGeometries(list); tris += geo.attributes.position.count / 3; const me = new THREE.Mesh(geo, mats[m]); if (m === 'glass') me.renderOrder = 5; g.add(me); }
      const l = Object.entries(ms).flatMap(([m, l]) => m === 'glass' || m === 'glow' ? [] : l); if (l.length) g.add(hull(l)); root.add(g);
    }
    root.userData.tris = tris; return { root, parts: out };
  }
}
const glass = (b, part, f, y, r) => { const g = new THREE.CircleGeometry(r, 28); g.translate(0, y, -f); b.put(part, 'glass', g, 'bright'); };
const dotMesh = (mats, r) => new THREE.Mesh(new THREE.CircleGeometry(r, 16), mats.dot);
function curvedMag(b, mat, tint, { f, y0, y1, d, w, bend, lean = 0, ribs = 5, n = 9 }) { // rear edge at f at the top, d deep, bends forward by bend
  const F = [], R = [], at = t => [f + lean * t + bend * t * t, y0 + (y1 - y0) * t];
  for (let i = 0; i <= n; i++) { const t = i / n, [a, y] = at(t), s = Math.atan2(lean + 2 * bend * t, y0 - y1); R.push([a, y]); F.push([a + d * Math.cos(s), y + d * Math.sin(s)]); }
  b.prof('mag', mat, tint, [...R, ...F.reverse()], w, { bevel: .0022, seg: 2 });
  for (let k = 0; k < ribs; k++) { // pressed ribs that follow the curve
    const u = .16 + .68 * k / Math.max(1, ribs - 1), A = [], C = [], hw = .0016;
    for (let i = 2; i < n; i++) { const t = i / n, [a, y] = at(t), s = Math.atan2(lean + 2 * bend * t, y0 - y1); A.push([a + (d * u - hw) * Math.cos(s), y + (d * u - hw) * Math.sin(s)]); C.push([a + (d * u + hw) * Math.cos(s), y + (d * u + hw) * Math.sin(s)]); }
    b.prof('mag', mat, tint, [...A, ...C.reverse()], w + .002, { bevel: .0009 });
  }
  const [a, y] = at(1), s = Math.atan2(lean + 2 * bend, y0 - y1), c = Math.cos(s), q = Math.sin(s);
  b.prof('mag', mat, tint, [[a - .003, y - .001], [a + (d + .004) * c, y + (d + .004) * q], [a + (d + .004) * c + .008 * q, y + (d + .004) * q - .008 * c], [a - .003 + .008 * q, y - .009 * c]], w + .005, { bevel: .0018 });
  // two rounds showing at the lips
  for (const k of [0, 1]) { b.tube('mag', 'steel', 'brass', f + .006, f + d * .62, .0052, y0 + .004 - k * .006, k ? -.004 : .004, 10); b.lathe('mag', 'steel', 'brass', [[f + d * .62, .0048], [f + d * .72, .0033], [f + d * .82, .0031], [f + d * .97, .0004]], y0 + .004 - k * .006, k ? -.004 : .004, 10); }
}
function trigger(b, f, y, x = 0) { b.prof('trigger', 'steel', 'recv', [[f + .001, y], [f + .008, y], [f + .0065, y - .010], [f + .009, y - .020, .003], [f + .006, y - .0215], [f + .0015, y - .012, .004]], .0062, { x, bevel: .0012 }); }
function guard(b, mat, tint, f0, f1, y0, y1, w = .012, th = .0028) { // an open U, so the bow is really empty
  b.prof('body', mat, tint, [[f0, y1], [f0 + .004, y0, .010], [f1 - .004, y0, .010], [f1, y1], [f1 - th, y1], [f1 - .004 - th, y0 + th, .008], [f0 + .004 + th, y0 + th, .008], [f0 + th, y1]], w, { bevel: .0007 });
}
function gripTex(b, mat, tint, f, y, w, rows, dir) { for (let i = 0; i < rows; i++) for (const s of [-1, 1]) b.prof('body', mat, tint, [[f + dir * i - .013, y - i * .0085], [f + dir * i + .010, y - i * .0085 + .002], [f + dir * i + .010, y - i * .0085 - .002], [f + dir * i - .013, y - i * .0085 - .004]], .0016, { x: s * w / 2, bevel: .0006 }); }

const G = {};
G.m4 = (b, m) => {
  // upper receiver, brass deflector, forward assist
  b.prof('body', 'metal', 'recv', [[-.078, -.019], [.125, -.019], [.125, .021, .004], [.118, .0245], [-.066, .0245], [-.078, .014, .004]], .036, { bevel: .005, seg: 2, holes: [] });
  b.rail('body', 'recv', -.07, .124, .0235);
  b.box('body', 'poly', 'dark', .004, .066, -.011, .0095, .0008, .0181); // ejection port
  b.box('bolt', 'steel', 'steel', .006, .064, -.0095, .008, .0012, .0184, .0004); b.box('bolt', 'steel', 'recv', .018, .021, -.0095, .008, .0014, .0186, 0);
  b.prof('body', 'metal', 'recv', [[.004, -.012], [.066, -.012], [.066, -.0265], [.004, -.0265]], .0016, { x: .0195, bevel: .0006 }); // open dust cover
  b.prof('body', 'metal', 'recv', [[-.016, -.006], [.001, -.010], [.001, .012], [-.004, .014]], .010, { x: .019, bevel: .003 });
  { const g = new THREE.CylinderGeometry(.0062, .0062, .02, 14); g.rotateX(PI / 2 + .3); g.rotateY(-.5); g.translate(.021, .003, .043); b.put('body', 'metal', g, 'recv'); }
  b.prof('charge', 'metal', 'recv', [[-.096, .013], [-.074, .013], [-.074, .021], [-.096, .021]], .034, { bevel: .0015 }); b.box('charge', 'metal', 'recv', -.096, -.084, .012, .0215, .046);
  // lower receiver with the magazine well
  b.prof('body', 'metal', 'recv', [[-.078, -.019], [.122, -.019], [.122, -.026, .004], [.114, -.072], [.047, -.068], [.046, -.047, .008], [-.03, -.046], [-.052, -.043], [-.078, -.034, .01]], .0305, { bevel: .003, seg: 2 });
  b.prof('body', 'metal', 'recv', [[.043, -.034], [.121, -.036], [.1155, -.076], [.0435, -.072]], .0345, { bevel: .0035 }); 
  b.lathe('body', 'metal', 'recv', [[-.092, .010], [-.090, .0185], [-.074, .0185], [-.072, .010]], -.004, 0, 22);
  trigger(b, -.006, -.043); guard(b, 'metal', 'recv', -.032, .046, -.077, -.044);
  for (const [f, y] of [[-.062, -.031], [.112, -.027]]) b.pin('body', 'steel', 'recv', f, y, .0042, .0335); for (const [f, y] of [[-.012, -.033], [-.028, -.030]]) b.pin('body', 'steel', 'steel', f, y, .002, .0318);
  b.prof('body', 'steel', 'recv', [[-.052, -.0265], [-.026, -.0245], [-.026, -.0285], [-.052, -.0325]], .0035, { x: -.0168 }); b.pin('body', 'steel', 'recv', -.05, -.0295, .0055, .034); // selector
  b.pin('body', 'steel', 'recv', .036, -.036, .0045, .005, .0165); b.prof('body', 'steel', 'recv', [[.036, -.028], [.044, -.028], [.044, -.052], [.034, -.052]], .003, { x: -.0172 });
  // grip and stock
  b.prof('body', 'poly', 'poly', [[-.078, -.040], [-.036, -.044], [-.040, -.056, .006], [-.052, -.088, .01], [-.062, -.142, .004], [-.103, -.136, .006], [-.092, -.088, .01], [-.078, -.054, .008]], .029, { bevel: .007, seg: 3 }); gripTex(b, 'poly', 'poly', -.068, -.072, .029, 7, -.0022);
  b.tube('body', 'metal', 'recv', -.262, -.074, .0148, -.004, 0, 22);
  b.prof('body', 'poly', 'poly', [[-.150, .015, .004], [-.292, .017, .006], [-.300, -.118, .008], [-.274, -.122, .006], [-.258, -.078, .02], [-.205, -.034, .02], [-.150, -.028, .004]], .034, { bevel: .006, seg: 3, holes: [[[-.236, -.037, .006], [-.276, -.040, .006], [-.281, -.092, .006], [-.266, -.066, .012]]] });
  for (const s of [-1, 1]) { b.box('body', 'poly', 'poly', -.285, -.155, -.004, .003, .003, s * .0172); b.screw('body', -.168, -.018, .003, s * .0172); }
  b.prof('body', 'poly', 'rub', [[-.292, .018, .004], [-.309, .015, .006], [-.314, -.118, .008], [-.300, -.121, .004]], .035, { bevel: .004, seg: 2 });
  // free-float handguard: slotted plates you can see through
  const F0 = .127, F1 = .372, slots = []; for (let i = 0; i < 5; i++) slots.push([[F0 + .017 + i * .046, -.0055, .0045], [F0 + .049 + i * .046, -.0055, .0045], [F0 + .049 + i * .046, .0045, .0045], [F0 + .017 + i * .046, .0045, .0045]]);
  for (const s of [-1, 1]) {
    b.prof('body', 'metal', 'recv', [[F0, -.0125], [F1, -.0125], [F1, .0125], [F0, .0125]], .003, { x: s * .0205, bevel: .0005, holes: slots });
    for (const v of [-1, 1]) b.xs('body', 'metal', 'recv', [[s * .022, v * .0125], [s * .019, v * .0125], [s * .0095, v * .0215], [s * .0115, v * .0238]], F0, F1, { bevel: .0004 });
  }
  b.xs('body', 'metal', 'recv', [[-.0115, -.0238], [.0115, -.0238], [.0095, -.0212], [-.0095, -.0212]], F0, F1); b.rail('body', 'recv', F0 + .002, F1 - .004, .0215); b.box('body', 'metal', 'recv', F0, F1, .0205, .0235, .02);
  b.ring('body', 'metal', 'recv', .121, .134, .0195, .008); for (const s of [-1, 1]) b.screw('body', .14, -.0, .0028, s * .0218);
  // barrel, gas block, birdcage
  b.lathe('body', 'steel', 'blk', [[.12, .0], [.12, .0105], [.30, .0105], [.303, .0078], [.43, .0076], [.43, .0092], [.436, .0092]], 0, 0, 20); b.box('body', 'metal', 'blk', .300, .325, -.011, .017, .019); b.tube('body', 'steel', 'steel', .12, .31, .0022, .0135);
  b.lathe('muzzle', 'steel', 'blk', [[.434, .008], [.434, .0108], [.446, .0108], [.448, .0098], [.45, .0108], [.483, .0108], [.486, .0095], [.486, .0055], [.47, .0045], [.47, 0]], 0, 0, 24);
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .5, g = new THREE.BoxGeometry(.0026, .0012, .024); g.translate(0, .0106, -.466); g.rotateZ(a); b.put('muzzle', 'poly', g, 'dark'); }
  curvedMag(b, 'metal', 'park', { f: .0495, y0: -.045, y1: -.196, d: .058, w: .0225, lean: .006, bend: .030, ribs: 3 });
  // folded irons
  b.box('body', 'metal', 'recv', .336, .362, .029, .037, .02); b.box('body', 'metal', 'recv', -.066, -.044, .031, .039, .02);
  // hand stop, side rail light
  b.prof('body', 'poly', 'poly', [[.232, -.0238], [.292, -.0238], [.288, -.032, .006], [.262, -.046, .008], [.246, -.046, .006]], .021, { bevel: .003, seg: 2 });
  b.tube('body', 'metal', 'recv', .30, .392, .0118, -.004, .036, 20); b.ring('body', 'metal', 'recv', .384, .408, .0142, .011, -.004, .036); glass(b, 'body', .404, -.004, .0110); b.lathe('body', 'steel', 'bright', [[.392, .002], [.403, .0108]], -.004); b.box('body', 'metal', 'recv', .325, .365, -.010, .004, .014, .026);
  // red-dot sight on a riser
  const Y = .0745; b.prof('body', 'metal', 'recv', [[.008, .030], [.062, .030], [.062, .040], [.054, .053], [.018, .053], [.008, .040]], .024, { bevel: .002 }); b.box('body', 'metal', 'recv', .016, .054, .030, .037, .034); b.pin('body', 'steel', 'steel', .026, .0335, .004, .038); b.pin('body', 'steel', 'steel', .045, .0335, .004, .038);
  b.ring('body', 'metal', 'recv', -.004, .076, .0202, .0172, Y, 0, 36, .0015); b.ring('body', 'metal', 'recv', -.006, .004, .0216, .0172, Y, 0, 36, .0012); b.ring('body', 'metal', 'recv', .068, .080, .0216, .0172, Y, 0, 36, .0012);
  { const g = new THREE.CylinderGeometry(.0085, .0085, .012, 18); g.rotateZ(PI / 2); g.translate(.0245, Y, -.034); b.put('body', 'metal', g, 'recv'); b.post('body', 'metal', 'recv', .034, 0, Y + .018, Y + .028, .0078, 18); b.box('body', 'metal', 'recv', .024, .044, .05, .062, .022); }
  glass(b, 'body', .072, Y, .0172); glass(b, 'body', .0, Y, .0172);
  return { muzzle: [.488, 0], sight: [.0, Y], eye: .125, eject: [.035, .0], gripR: [-.066, -.078], gripL: [.250, 0], dot: [.07, Y, .00062], hip: [.072, -.098, -.235] };
};
G.ak = (b, m) => {
  b.prof('body', 'metal', 'park', [[-.125, -.052], [.0, -.052], [.018, -.050], [.108, -.050], [.108, .004], [-.125, .004, .006]], .0335, { bevel: .0022 }); // stamped receiver
  b.xs('body', 'metal', 'park', [[-.0168, .0], [.0168, .0], [.0168, .012, .004], [.0125, .0245, .010], [-.0125, .0245, .010], [-.0168, .012, .004]], -.122, .070, { bevel: .003 }); // dust cover
  for (const f of [-.09, -.06, -.03, .0, .03]) b.xs('body', 'metal', 'park', [[-.0175, .003], [.0175, .003], [.0173, .0125, .004], [.013, .0256, .010], [-.013, .0256, .010], [-.0173, .0125, .004]], f, f + .006, { bevel: .002 });
  b.box('body', 'poly', 'dark', .006, .072, -.004, .010, .0012, .0170); b.box('bolt', 'steel', 'steel', .002, .078, -.0025, .0085, .003, .0168, .0006);
  { const g = new THREE.CylinderGeometry(.0042, .0052, .026, 12); g.rotateZ(PI / 2 - .25); g.translate(.030, .0055, -.072); b.put('bolt', 'steel', g, 'steel'); }
  b.prof('body', 'metal', 'park', [[-.098, -.012], [-.085, -.004], [.004, -.020], [.024, -.026], [.024, -.031], [.002, -.030], [-.085, -.020]], .0022, { x: .0182, bevel: .0008 }); b.pin('body', 'steel', 'park', -.088, -.012, .0055, .0385); // selector lever
  for (const [f, y] of [[-.113, -.012], [-.113, -.04], [.09, -.014], [.09, -.036], [.098, -.025], [-.022, -.036], [-.004, -.040]]) b.pin('body', 'steel', 'steel', f, y, .0028, .0350); 
  b.prof('body', 'metal', 'park', [[.036, -.022], [.060, -.022], [.060, -.034], [.036, -.034]], .0008, { x: .0172, bevel: .0003 });
  // sight block, gas tube, barrel, front sight
  b.prof('body', 'metal', 'park', [[.070, -.030], [.135, -.030], [.135, .012], [.128, .027], [.072, .027]], .030, { bevel: .003 }); b.prof('body', 'steel', 'blk', [[.076, .028], [.132, .031], [.079, .040], [.073, .038]], .013, { bevel: .001 });
  b.prof('body', 'steel', 'blk', [[.072, .032], [.077, .032], [.077, .0465], [.072, .0465]], .004, { x: -.0053, bevel: .0005 }); b.prof('body', 'steel', 'blk', [[.072, .032], [.077, .032], [.077, .0465], [.072, .0465]], .004, { x: .0053, bevel: .0005 }); b.box('body', 'steel', 'blk', .072, .077, .030, .0405, .013);
  b.lathe('body', 'steel', 'blk', [[.12, .0115], [.29, .0095], [.30, .0082], [.48, .0080]], 0, 0, 20); b.tube('body', 'metal', 'park', .13, .305, .0098, .0235);
  b.prof('body', 'metal', 'park', [[.292, -.012], [.325, -.012], [.325, .010], [.312, .034], [.292, .034]], .021, { bevel: .003 }); b.tube('body', 'steel', 'steel', .15, .47, .0024, -.0155);
  b.prof('body', 'metal', 'park', [[.418, -.013], [.446, -.013], [.446, .010], [.438, .032], [.424, .032], [.418, .010]], .020, { bevel: .003 }); b.post('body', 'steel', 'steel', .431, 0, .030, .0465, .0013);
  { const g = new THREE.TorusGeometry(.0098, .0019, 8, 26, PI * 1.55); g.rotateZ(PI * .725 + PI); g.translate(0, .0445, -.431); g.rotateX(0); b.put('body', 'metal', g, 'park', 'z'); }
  b.lathe('muzzle', 'steel', 'blk', [[.476, .0092], [.478, .0112], [.505, .0112], [.505, .006], [.49, .005], [.49, 0]], 0, 0, 22); b.prof('muzzle', 'steel', 'blk', [[.503, -.010], [.520, -.011], [.503, .002]], .019, { bevel: .003 });
  // walnut furniture
  b.xs('body', 'wood', 'wood', [[-.021, .004, .003], [-.0245, -.008, .008], [-.019, -.027, .012], [.019, -.027, .012], [.0245, -.008, .008], [.021, .004, .003]], .137, .268, { bevel: .003 });
  b.xs('body', 'wood', 'wood', [[-.017, .0095, .003], [.017, .0095, .003], [.0175, .024, .009], [.010, .036, .008], [-.010, .036, .008], [-.0175, .024, .009]], .138, .250, { bevel: .0025 });
  b.xs('body', 'metal', 'park', [[-.022, -.028, .010], [.022, -.028, .010], [.0235, .006, .004], [-.0235, .006, .004]], .266, .276);
  b.prof('body', 'wood', 'wood', [[-.122, -.004], [-.150, -.006, .02], [-.375, -.028, .006], [-.383, -.150, .006], [-.352, -.148, .01], [-.170, -.052, .04], [-.122, -.050]], .036, { bevel: .009, seg: 3 }); b.prof('body', 'steel', 'park', [[-.376, -.028], [-.384, -.029], [-.391, -.150], [-.382, -.151]], .035, { bevel: .003 });
  b.prof('body', 'wood', 'wood', [[-.082, -.050], [-.038, -.050], [-.046, -.072, .01], [-.060, -.138, .008], [-.099, -.130, .008], [-.086, -.080, .012]], .029, { bevel: .008, seg: 3 });
  trigger(b, -.014, -.048); guard(b, 'metal', 'park', -.040, .040, -.080, -.050, .011); b.prof('body', 'steel', 'park', [[.030, -.050], [.040, -.050], [.036, -.076], [.031, -.076]], .010);
  curvedMag(b, 'metal', 'park', { f: .040, y0: -.032, y1: -.212, d: .062, w: .0245, lean: .012, bend: .078, ribs: 3, n: 12 });
  b.box('body', 'metal', 'park', -.118, -.112, -.056, -.045, .012); 
  return { muzzle: [.522, 0], sight: [.074, .0485], eye: .245, eject: [.04, .003], gripR: [-.067, -.084], gripL: [.200, -.001], hip: [.074, -.095, -.235] };
};
G.shotgun = (b, m) => {
  b.prof('body', 'metal', 'blk', [[-.090, -.046, .006], [.115, -.046], [.115, .020, .004], [-.060, .020, .014], [-.090, .004, .012]], .034, { bevel: .006, seg: 3 });
  b.box('body', 'poly', 'dark', .012, .092, -.010, .010, .001, .0168); b.box('bolt', 'steel', 'steel', .014, .088, -.0085, .0085, .0012, .0174, .0004); b.prof('body', 'poly', 'dark', [[.02, -.047], [.10, -.047], [.10, -.0455], [.02, -.0455]], .020, { bevel: 0 });
  for (const [f, y] of [[-.030, -.036], [.03, -.036]]) b.pin('body', 'steel', 'steel', f, y, .003, .0348); b.rail('body', 'blk', -.07, .108, .0195);
  b.lathe('body', 'steel', 'blk', [[.11, 0], [.11, .0135], [.135, .0128], [.555, .0118], [.558, .0112], [.558, .0094], [.53, .009], [.53, 0]], 0, 0, 26); b.tube('body', 'steel', 'blk', .11, .505, .0125, -.029, 0, 24); b.lathe('body', 'metal', 'blk', [[.503, .0145], [.505, .0152], [.522, .0152], [.527, .011], [.527, 0]], -.029, 0, 24);
  b.prof('body', 'metal', 'blk', [[.478, -.044], [.494, -.044], [.494, .014], [.478, .014]], .020, { bevel: .004 }); b.pin('body', 'steel', 'steel', .486, -.0145, .0035, .030);
  // pump fore-end
  b.lathe('pump', 'poly', 'poly', [[.200, .0135], [.202, .0205], [.210, .0222], [.36, .0222], [.368, .0205], [.370, .0135]], -.028, 0, 26); for (let i = 0; i < 11; i++) b.ring('pump', 'poly', 'poly', .216 + i * .0125, .2225 + i * .0125, .0240, .02, -.028, 0, 26, .0012); for (const s of [-1, 1]) b.box('pump', 'steel', 'steel', .10, .205, -.032, -.026, .0025, s * .0135);
  // stock with pistol grip, side saddle of shells, ghost ring
  b.prof('body', 'poly', 'poly', [[-.086, .006], [-.125, -.004, .02], [-.350, -.012, .006], [-.358, -.138, .006], [-.325, -.136, .01], [-.190, -.062, .05], [-.128, -.060, .02], [-.122, -.128, .01], [-.088, -.132, .01], [-.072, -.062, .012], [-.060, -.046], [-.086, -.046]], .036, { bevel: .009, seg: 3 }); b.prof('body', 'poly', 'rub', [[-.350, -.012, .003], [-.370, -.014, .006], [-.378, -.138, .006], [-.357, -.140, .003]], .037, { bevel: .005, seg: 2 }); gripTex(b, 'poly', 'poly', -.098, -.070, .036, 6, -.0014);
  trigger(b, -.036, -.042); guard(b, 'poly', 'poly', -.066, .012, -.077, -.045, .013);
  b.box('body', 'poly', 'poly', -.055, .012, -.037, .012, .004, -.0195); for (let i = 0; i < 6; i++) { const f = -.050 + i * .0205 * .62; b.post('body', 'poly', 'red', -.048 + i * .0215, -.0262, -.026, .012, .0078, 12); b.post('body', 'steel', 'brass', -.048 + i * .0215, -.0262, -.036, -.024, .0081, 12); }
  b.box('body', 'poly', 'poly', -.060, .072, -.018, -.004, .013, -.026);
  b.ring('body', 'metal', 'blk', -.050, -.044, .0088, .0058, .0405, 0, 26); b.box('body', 'metal', 'blk', -.054, -.040, .026, .034, .018); b.prof('body', 'steel', 'blk', [[.525, .010], [.550, .010], [.548, .030], [.541, .0405], [.537, .0405], [.533, .024]], .0032, { bevel: .0006 }); b.pin('body', 'steel', 'red', .539, .0385, .0022, .0036);
  return { muzzle: [.560, 0], sight: [-.047, .0405], eye: .115, eject: [.05, 0], gripR: [-.094, -.085], gripL: [.285, -.026], hip: [.074, -.092, -.235] };
};
G.sniper = (b, m) => {
  b.lathe('body', 'metal', 'recv', [[-.105, 0], [-.105, .0165], [.115, .0175], [.120, .0165]], 0, 0, 26); b.rail('body', 'recv', -.095, .115, .0165, .021); b.box('body', 'metal', 'recv', -.095, .115, .008, .0185, .017); b.box('body', 'poly', 'dark', .0, .080, -.006, .010, .002, .0168);
  b.lathe('body', 'steel', 'blk', [[.115, .0165], [.15, .0160], [.19, .0128], [.62, .0106], [.62, .009], [.626, .009]], 0, 0, 24); for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(.0034, .0012, .30); g.translate(0, .0118, -.40); g.rotateZ(i * PI / 3); b.put('body', 'poly', g, 'dark'); }
  b.xs('muzzle', 'steel', 'blk', [[-.017, -.009, .003], [.017, -.009, .003], [.017, .009, .003], [-.017, .009, .003]], .622, .690, { bevel: .002 }); for (const f of [.634, .652, .670]) b.box('muzzle', 'poly', 'dark', f, f + .009, -.006, .006, .0352, 0, .0004); b.tube('muzzle', 'poly', 'dark', .689, .6905, .0055);
  // bolt
  b.lathe('bolt', 'steel', 'bright', [[-.150, 0], [-.150, .008], [-.146, .0115], [-.115, .0118], [-.112, .0088], [.0, .0088]], 0, 0, 20); { const g = new THREE.CylinderGeometry(.0042, .005, .052, 12); g.rotateZ(1.05); g.translate(.031, -.013, .092); b.put('bolt', 'steel', g, 'steel'); const s = new THREE.SphereGeometry(.0098, 16, 12); s.translate(.055, -.027, .092); b.put('bolt', 'poly', s, 'poly', 'z'); }
  // chassis stock
  b.prof('body', 'poly', 'tan', [[-.115, -.006], [.300, -.006], [.340, -.010, .006], [.336, -.036, .012], [.150, -.048, .02], [.122, -.055], [.030, -.057], [-.040, -.050], [-.115, -.044]], .044, { bevel: .007, seg: 3 });
  b.prof('body', 'poly', 'tan', [[-.110, -.006], [-.140, -.010, .012], [-.190, .012, .02], [-.345, .014, .008], [-.352, -.130, .010], [-.318, -.130, .010], [-.215, -.082, .03], [-.150, -.076, .02], [-.128, -.142, .010], [-.090, -.142, .012], [-.072, -.062, .014], [-.060, -.045]], .036, { bevel: .008, seg: 3, holes: [[[-.150, -.030, .014], [-.205, -.018, .010], [-.222, -.050, .014], [-.156, -.060, .010]]] });
  b.prof('body', 'poly', 'tan', [[-.200, .014], [-.325, .016], [-.320, .034, .008], [-.206, .032, .008]], .032, { bevel: .007, seg: 2 }); b.prof('body', 'poly', 'rub', [[-.350, .014, .003], [-.372, .012, .006], [-.380, -.128, .008], [-.355, -.131, .003]], .037, { bevel: .005, seg: 2 });
  for (const s of [-1, 1]) for (const f of [.16, .20, .24]) b.prof('body', 'poly', 'dark', [[f, -.018, .004], [f + .026, -.018, .004], [f + .026, -.029, .004], [f, -.029, .004]], .0008, { x: s * .0221, bevel: 0 }); for (const s of [-1, 1]) for (const [f, y] of [[-.05, -.025], [.10, -.028], [-.30, -.05]]) b.screw('body', f, y, .0038, s * (f < -.2 ? .0184 : .0224));
  trigger(b, -.040, -.047); guard(b, 'metal', 'recv', -.068, .022, -.082, -.050, .013);
  b.prof('mag', 'metal', 'recv', [[.026, -.040], [.112, -.040], [.114, -.108], [.024, -.104]], .026, { bevel: .003, seg: 2 }); for (const u of [.045, .07, .09]) b.box('mag', 'metal', 'recv', u, u + .004, -.100, -.06, .0275); b.prof('mag', 'poly', 'poly', [[.022, -.103], [.117, -.107], [.117, -.114], [.022, -.110]], .029);
  // folded bipod
  b.box('body', 'metal', 'recv', .296, .330, -.052, -.036, .034); for (const s of [-1, 1]) { b.tube('body', 'metal', 'recv', .325, .46, .0062, -.045, s * .019, 14); b.tube('body', 'steel', 'steel', .455, .52, .0043, -.045, s * .019, 12); b.lathe('body', 'poly', 'rub', [[.515, .003], [.518, .0075], [.535, .0075], [.538, .0]], -.045, s * .019, 14); }
  // scope
  const Y = .066; b.lathe('body', 'metal', 'blk', [[-.112, .0172], [-.112, .0205], [-.108, .0215], [-.075, .0215], [-.070, .0190], [-.045, .0165], [-.040, .0150], [.115, .0150], [.120, .0162], [.165, .0262], [.170, .0275], [.232, .0275], [.236, .0262], [.236, .0240]], Y, 0, 36); glass(b, 'body', -.110, Y, .0175); glass(b, 'body', .226, Y, .0245); { const g = new THREE.CircleGeometry(.0165, 24); g.rotateY(PI); g.translate(0, Y, .100); b.put('body', 'poly', g, 'dark'); const h = new THREE.CircleGeometry(.0245, 24); h.rotateY(PI); h.translate(0, Y, -.215); b.put('body', 'poly', h, 'dark'); }
  b.ring('body', 'metal', 'blk', -.066, -.052, .0208, .015, Y, 0, 30); for (let i = 0; i < 14; i++) { const g = new THREE.BoxGeometry(.0016, .0012, .012); g.translate(0, .0211, .059); g.rotateZ(i * PI / 7); g.translate(0, Y, 0); b.put('body', 'metal', g, 'blk'); }
  b.post('body', 'metal', 'blk', .03, 0, Y + .012, Y + .031, .0112, 22); b.post('body', 'metal', 'blk', .03, 0, Y + .018, Y + .028, .0122, 22); { const g = new THREE.CylinderGeometry(.0112, .0112, .030, 22); g.rotateZ(PI / 2); g.translate(.017, Y, -.03); b.put('body', 'metal', g, 'blk'); }
  for (const f of [-.035, .080]) { b.ring('body', 'metal', 'recv', f, f + .020, .0185, .0148, Y, 0, 28); b.box('body', 'metal', 'recv', f, f + .020, .024, Y - .013, .016); b.box('body', 'metal', 'recv', f, f + .020, .0225, .031, .030); for (const s of [-1, 1]) { b.box('body', 'metal', 'recv', f, f + .02, Y - .003, Y + .003, .007, s * .020); b.screw('body', f + .006, Y, .0018, s * .0238); b.screw('body', f + .014, Y, .0018, s * .0238); } }
  return { muzzle: [.692, 0], sight: [-.112, Y], eye: .09, eject: [.04, .006], gripR: [-.106, -.088], gripL: [.235, -.018], scope: 1, hip: [.076, -.112, -.24] };
};
G.pistol = (b, m) => {
  // slide with serrations and ejection port
  b.prof('slide', 'metal', 'blk', [[-.062, -.012], [.122, -.012], [.122, .006, .003], [.116, .0150, .003], [-.056, .0150, .003], [-.062, .010, .002]], .0262, { bevel: .0032, seg: 2 });
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) b.prof('slide', 'poly', 'dark', [[-.054 + i * .0042, -.0095], [-.0526 + i * .0042, -.0095], [-.0510 + i * .0042, .0098], [-.0524 + i * .0042, .0098]], .0005, { x: s * .0131, bevel: 0 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.prof('slide', 'poly', 'dark', [[.092 + i * .0042, -.0095], [.0934 + i * .0042, -.0095], [.0950 + i * .0042, .0075], [.0936 + i * .0042, .0075]], .0005, { x: s * .0131, bevel: 0 });
  b.box('slide', 'steel', 'steel', .012, .046, .0015, .0153, .0160, .0056, .0010); b.box('slide', 'poly', 'dark', .008, .012, .002, .0156, .0158, .0056, 0); b.box('slide', 'steel', 'recv', -.004, .008, .004, .0075, .0008, .0133, .0002);
  b.box('slide', 'steel', 'blk', -.054, -.044, .0145, .0215, .0055, -.0068); b.box('slide', 'steel', 'blk', -.054, -.044, .0145, .0215, .0055, .0068); b.box('slide', 'steel', 'blk', -.054, -.044, .0140, .0178, .0190); b.box('slide', 'steel', 'blk', .106, .115, .0140, .0215, .0036); b.pin('slide', 'steel', 'bright', .1055, .0195, .0001, .001);
  for (const x of [-.0068, .0068]) { const g = new THREE.CircleGeometry(.0013, 12); g.translate(x, .0190, .05415); b.put('slide', 'poly', g, 'bright', 'z'); } { const g = new THREE.CircleGeometry(.0013, 12); g.translate(0, .0190, -.10595); b.put('slide', 'poly', g, 'bright', 'z'); }
  b.lathe('body', 'steel', 'steel', [[.0, 0], [.0, .0070], [.1255, .0070], [.1265, .0062], [.1265, .0047], [.11, .0045], [.11, 0]], .001, 0, 20); b.tube('body', 'steel', 'recv', .10, .1235, .0040, -.0085, 0, 14);
  // frame, dust-cover rail, guard, grip
  b.prof('body', 'poly', 'poly', [[-.066, -.011], [.116, -.011], [.116, -.026, .003], [.036, -.027, .006], [-.020, -.032], [-.066, -.026]], .0248, { bevel: .0025, seg: 2 }); for (let i = 0; i < 3; i++) b.box('body', 'poly', 'poly', .058 + i * .015, .068 + i * .015, -.0295, -.0245, .021);
  b.prof('body', 'poly', 'poly', [[-.066, -.013], [-.078, -.017, .004], [-.066, -.030, .01], [-.074, -.060, .02], [-.090, -.122, .004], [-.046, -.128, .005], [-.032, -.075, .02], [-.024, -.036, .008], [-.020, -.024]], .0292, { bevel: .007, seg: 3 }); gripTex(b, 'poly', 'poly', -.050, -.050, .0292, 8, -.0020);
  trigger(b, .004, -.026); guard(b, 'poly', 'poly', -.026, .044, -.060, -.026, .0125, .0030);
  b.box('body', 'steel', 'recv', -.016, .010, -.0145, -.0110, .0022, -.0133); b.pin('body', 'steel', 'recv', -.012, -.0185, .0045, .0282); b.pin('body', 'steel', 'steel', .010, -.0215, .0016, .0256); b.pin('body', 'steel', 'steel', -.03, -.0205, .0016, .0256);
  b.prof('hammer', 'steel', 'recv', [[-.062, -.010], [-.068, .000], [-.076, .008], [-.071, .011], [-.060, .001]], .007, { bevel: .001 });
  b.prof('mag', 'metal', 'recv', [[-.062, -.026], [-.030, -.028], [-.050, -.128], [-.088, -.122]], .021, { bevel: .002 }); b.prof('mag', 'poly', 'poly', [[-.094, -.121], [-.043, -.128], [-.041, -.136, .002], [-.094, -.130, .002]], .030, { bevel: .003, seg: 2 }); b.tube('mag', 'steel', 'brass', -.058, -.036, .0048, -.022, 0, 12);
  return { muzzle: [.128, .001], sight: [-.05, .0210], eye: .30, eject: [.03, .012], gripR: [-.054, -.060], gripL: [-.054, -.066], pistol: 1, hip: [.062, -.072, -.37] };
};
G.smg = (b, m) => { // compact 9 mm, wire stock
  b.prof('body', 'metal', 'recv', [[-.10, -.024], [.150, -.024], [.150, .012, .005], [.140, .0225, .004], [-.092, .0225, .006], [-.10, .012]], .034, { bevel: .005, seg: 2 }); b.rail('body', 'recv', -.085, .135, .0215); b.box('body', 'poly', 'dark', .012, .058, -.008, .010, .001, .0170); b.box('bolt', 'steel', 'steel', .014, .056, -.0065, .0085, .0012, .0174, .0004); b.box('charge', 'steel', 'steel', .085, .097, .002, .010, .020, -.024, .002);
  b.prof('body', 'poly', 'poly', [[-.10, -.022], [.150, -.022], [.150, -.044, .008], [.112, -.050], [.108, -.092, .004], [.066, -.092, .004], [.062, -.048, .008], [-.030, -.048], [-.10, -.040, .01]], .032, { bevel: .005, seg: 2 }); b.prof('body', 'poly', 'poly', [[-.072, -.040], [-.030, -.044], [-.040, -.074, .02], [-.052, -.134, .006], [-.094, -.128, .008], [-.082, -.074, .02]], .030, { bevel: .007, seg: 3 }); gripTex(b, 'poly', 'poly', -.060, -.066, .030, 7, -.002);
  trigger(b, .0, -.042); guard(b, 'poly', 'poly', -.030, .062, -.082, -.044, .013); for (const [f, y] of [[-.085, -.030], [.135, -.030]]) b.pin('body', 'steel', 'steel', f, y, .003, .0335); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('body', 'poly', 'dark', .078 + i * .02, .090 + i * .02, -.036, -.030, .001, s * .0162);
  for (const s of [-1, 1]) { b.tube('body', 'steel', 'steel', -.290, -.095, .0042, .004, s * .0145, 12); b.post('body', 'steel', 'steel', -.288, s * .0145, -.095, .008, .0042, 10); } b.box('body', 'poly', 'rub', -.298, -.280, -.100, .012, .038, 0, .004); b.box('body', 'steel', 'steel', -.292, -.284, -.050, -.044, .029);
  b.lathe('body', 'steel', 'blk', [[.148, 0], [.148, .0125], [.165, .0125], [.168, .0085], [.232, .0085], [.232, .0045], [.22, 0]], 0, 0, 22); b.lathe('muzzle', 'steel', 'blk', [[.216, .0088], [.218, .0108], [.238, .0108], [.240, .006], [.23, 0]], 0, 0, 22); b.prof('body', 'poly', 'poly', [[.118, -.044], [.146, -.044], [.142, -.100, .008], [.124, -.100, .008]], .026, { bevel: .006, seg: 2 });
  b.prof('mag', 'metal', 'park', [[.070, -.050], [.104, -.050], [.112, -.215], [.078, -.219]], .020, { bevel: .002 }); b.prof('mag', 'poly', 'poly', [[.074, -.214], [.116, -.210], [.117, -.222], [.075, -.226]], .026, { bevel: .002 }); b.tube('mag', 'steel', 'brass', .074, .098, .0048, -.052, 0, 12);
  b.ring('body', 'metal', 'recv', -.070, -.062, .0110, .0062, .0445, 0, 24); b.box('body', 'metal', 'recv', -.074, -.056, .028, .036, .018); b.ring('body', 'metal', 'recv', .118, .124, .0120, .0098, .0445, 0, 24); b.box('body', 'metal', 'recv', .112, .130, .028, .035, .018); b.post('body', 'steel', 'steel', .121, 0, .034, .0445, .0011);
  return { muzzle: [.242, 0], sight: [-.066, .0445], eye: .13, eject: [.035, .0], gripR: [-.060, -.078], gripL: [.130, -.030], hip: [.070, -.090, -.245] };
};
G.revolver = (b, m) => { // .44, swing-out cylinder
  b.prof('body', 'steel', 'steel', [[-.056, -.030], [.018, -.034], [.018, .024], [-.036, .024, .008], [-.056, .004, .01]], .0215, { bevel: .004, seg: 2, holes: [[[-.0335, -.023], [.0135, -.023], [.0135, .0165], [-.0335, .0165]]] });
  b.prof('body', 'steel', 'steel', [[.016, -.022], [.168, -.012, .003], [.168, .020, .002], [.016, .0225]], .0145, { bevel: .003, seg: 2 }); b.lathe('body', 'steel', 'steel', [[.016, 0], [.016, .0112], [.170, .0104], [.172, .0095], [.172, .0056], [.15, 0]], .004, 0, 24); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box('body', 'poly', 'dark', .040 + i * .030, .060 + i * .030, .0165, .0195, .0006, s * .0073, 0);
  b.lathe('mag', 'steel', 'bright', [[-.032, 0], [-.032, .0215], [-.030, .0228], [.004, .0228], [.012, .0205], [.012, 0]], -.0045, 0, 30); for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 2, g = new THREE.CylinderGeometry(.0040, .0040, .026, 8); g.rotateX(PI / 2); g.translate(Math.cos(a + PI / 6) * .0232, -.0045 + Math.sin(a + PI / 6) * .0232, .0 - .002); b.put('mag', 'poly', g, 'dark', 'z'); const c = new THREE.CylinderGeometry(.0062, .0062, .0014, 12); c.rotateX(PI / 2); c.translate(Math.cos(a) * .0142, -.0045 + Math.sin(a) * .0142, .0325); b.put('mag', 'steel', c, 'brass', 'z'); }
  b.prof('body', 'wood', 'wood', [[-.044, -.022], [-.062, -.006, .010], [-.074, -.022, .014], [-.074, -.050, .02], [-.098, -.120, .008], [-.056, -.130, .010], [-.044, -.076, .02], [-.026, -.034, .008]], .030, { bevel: .009, seg: 3 }); for (const s of [-1, 1]) b.pin('body', 'steel', 'brass', -.066, -.070, .0042, .0008, s * .0152);
  trigger(b, -.006, -.029); guard(b, 'steel', 'steel', -.034, .030, -.060, -.028, .0100, .0030); b.prof('hammer', 'steel', 'steel', [[-.050, .004], [-.060, .018], [-.074, .024], [-.072, .030], [-.054, .027], [-.043, .012]], .0085, { bevel: .0015 }); b.box('body', 'steel', 'steel', -.050, -.036, -.008, .000, .003, -.0115);
  b.box('body', 'steel', 'blk', -.046, -.038, .023, .0310, .0050, -.0058); b.box('body', 'steel', 'blk', -.046, -.038, .023, .0310, .0050, .0058); b.box('body', 'steel', 'blk', -.046, -.038, .022, .0270, .0165); b.prof('body', 'steel', 'blk', [[.136, .019], [.166, .019], [.162, .0310], [.156, .0310]], .0034, { bevel: .0005 }); b.pin('body', 'steel', 'red', .1585, .0285, .0020, .0037);
  return { muzzle: [.174, .004], sight: [-.042, .0302], eye: .31, eject: [.0, .0], gripR: [-.058, -.066], gripL: [-.058, -.072], pistol: 1, hip: [.062, -.076, -.38] };
};
G.scrap = (b, m) => { // built in a shed: pipe, plank, hose clamps
  b.tube('body', 'metal', 'park', -.105, .150, .0185, 0, 0, 20); b.lathe('body', 'steel', 'steel', [[.145, 0], [.145, .0135], [.150, .0135], [.150, .0098], [.470, .0098], [.474, .0125], [.492, .0125], [.492, .006], [.48, 0]], 0, 0, 18); for (const f of [-.090, -.02, .108, .215, .300]) { const r = f > .16 ? .0118 : .0205; b.ring('body', 'steel', 'bright', f, f + .010, r, r - .004, 0, 0, 24); b.box('body', 'steel', 'bright', f - .001, f + .011, r - .002, r + .006, .012); b.screw('body', f + .005, r + .002, .0032, .0064); }
  b.box('body', 'poly', 'dark', .012, .076, -.006, .012, .002, .0180); b.box('bolt', 'steel', 'steel', .010, .080, -.0045, .0105, .0030, .0182, .0004); b.pin('charge', 'steel', 'steel', .070, .004, .0042, .034, .030); b.pin('charge', 'wood', 'wood', .070, .004, .0085, .018, .052);
  b.prof('body', 'wood', 'wood', [[-.375, -.140, .010], [-.385, -.030, .010], [-.180, -.012, .02], [.300, -.012], [.300, -.036, .006], [.110, -.044], [-.080, -.052, .02], [-.155, -.052, .03], [-.330, -.138, .02]], .034, { bevel: .006, seg: 2 }); b.prof('body', 'wood', 'wood', [[-.086, -.046], [-.044, -.046], [-.058, -.136, .010], [-.100, -.130, .010]], .030, { bevel: .008, seg: 2 }); for (const f of [-.300, -.240]) b.xs('body', 'poly', 'tan', [[-.020, f > -.27 ? -.092 : -.122, .004], [.020, f > -.27 ? -.092 : -.122, .004], [.020, -.012, .004], [-.020, -.012, .004]], f, f + .034, { bevel: .002 });
  trigger(b, -.014, -.044); guard(b, 'steel', 'steel', -.044, .034, -.076, -.044, .010); b.box('body', 'metal', 'park', .036, .100, -.062, -.036, .036);
  b.prof('mag', 'metal', 'olive', [[.042, -.045], [.094, -.045], [.098, -.150], [.046, -.150]], .024, { bevel: .002 }); for (const y of [-.085, -.115]) b.box('mag', 'metal', 'olive', .040, .100, y, y + .005, .0265); b.box('mag', 'poly', 'tan', .043, .098, -.152, -.140, .027);
  b.box('body', 'steel', 'steel', -.076, -.070, .016, .036, .006, -.0062); b.box('body', 'steel', 'steel', -.076, -.070, .016, .036, .006, .0062); b.box('body', 'steel', 'steel', -.076, -.070, .015, .028, .018); b.post('body', 'steel', 'steel', .462, 0, .008, .0345, .0016);
  return { muzzle: [.494, 0], sight: [-.073, .0338], eye: .15, eject: [.04, .003], gripR: [-.070, -.082], gripL: [.200, -.018], hip: [.074, -.096, -.235] };
};
/** each maker's finish is a pattern laid over the bare metal in the shader, in gun space */
const PAT = ['', 'float k = step(.5, fract((vP.z * .8 + vP.y) * 26.)) * step(.35, fract(vP.z * 5.3 + .2)); c = mix(pA, pB, k);', 'float k = mod(floor(vP.z * 95.) + floor(vP.y * 95.), 2.); c = mix(c, mix(pA, pB, k), step(-.0165, vP.y) * step(vP.y, .0045));',
  'vec2 q = vP.zy * vec2(26., 34.); float n = sin(q.x + sin(q.y * 1.7) * 1.3) + sin(q.y * 1.3 - q.x * .6 + 2.), m = sin(q.x * 1.9 - 1.) + sin(q.y * 2.3 + q.x); c = mix(mix(c, pA, step(.45, n)), pB, step(.9, m));', 'vec2 q = vP.zy * vec2(31., 47.); float n = sin(q.x * 1.3 + sin(q.y)) * sin(q.y * 1.1 + sin(q.x * 2.1)); c = mix(c, pA, smoothstep(.1, .5, n)); c = mix(c, pB, smoothstep(.35, .7, -n));',
  'vec2 q = vP.zy * 330.; float n = abs(sin(q.x + 2.2 * sin(q.y * .5)) + cos(q.y + 2.2 * cos(q.x * .45))); c *= mix(.42, 1., smoothstep(.05, .3, n));', 'c = mix(c, pA, step(.72, fract(vP.z * 9.)) ); c = mix(c, pB, step(.985, fract(sin(dot(floor(vP.zy * 420.), vec2(12.9, 78.2))) * 43758.5)));'];
PAT[7] = 'vec2 q = vP.zy * 46. + vec2(0., 7.3), i = floor(q), f = fract(q) - .5; float h = fract(sin(dot(i, vec2(12.9, 78.2))) * 43758.5), d = h < .24 ? abs(f.y) : h < .40 ? abs(f.x) : h < .52 ? abs(f.x - f.y) * .7 : h < .60 ? abs(length(f) - .14) : 1.; float k = 1. - smoothstep(.035, .075, d); c = mix(c, c * .8, 1. - smoothstep(.05, .13, d)); gI = k * .55;';
PAT[8] = 'float q = abs(dot(normalize(vNormal), normalize(vViewPosition))); c = mix(pB, c, smoothstep(.18, .62, q)); c = mix(c, pA, smoothstep(.80, .99, q) * .55); vec2 u = vP.zy * 74.; u.x += step(1., mod(u.y, 2.)) * .5; vec2 w = fract(u) - vec2(.5, .15); c *= mix(1., .62, smoothstep(.40, .52, length(w * vec2(1., .85))));';
PAT[9] = 'vec2 g = vP.zy * vec2(17., 23.); g.x += sin(floor(g.y) * 3.7) * 1.3; vec2 i = floor(g), f = fract(g); float h = fract(sin(dot(i, vec2(41.3, 17.1))) * 9173.7); c = h < .30 ? pA : h < .52 ? pB : h < .68 ? vec3(.50, .47, .40) : h < .78 ? vec3(.42, .05, .03) : c; c *= .78 + .3 * fract(h * 7.); vec2 e = min(f, 1. - f) / vec2(17., 23.); c *= mix(.35, 1., smoothstep(.0008, .0016, min(e.x, e.y))); vec2 r = abs(f - .5) - vec2(.36, .33); c = mix(c, vec3(.55), 1. - smoothstep(.0011, .0017, length(r / vec2(17., 23.)))); float n = sin(vP.z * 160. + sin(vP.y * 210.)) * sin(vP.y * 170. + vP.z * 60.); c = mix(c, vec3(.20, .075, .03), smoothstep(.35, .8, n));';
PAT[10] = 'vec2 i = floor(vP.zy * 150.); float n = sin(i.x * .23 + sin(i.y * .31) * 1.7) + sin(i.y * .37 - i.x * .11 + 2.), m = sin(i.x * .33 - 1.) + sin(i.y * .29 + i.x * .13), j = fract(sin(dot(i, vec2(12.9, 78.2))) * 43758.5) * .7; c = mix(mix(c, pA, step(.55, n + j)), pB, step(1.15, m + j));';
PAT[11] = 'c = mix(c, pA, step(.5, fract((vP.z - vP.y * .6) * 7.))); vec2 b = vec2(vP.z * 260., vP.y); float t = step(-.012, b.y) * step(b.y, .012) * step(.80, fract(vP.z * 4.6 + .1)); c = mix(c, vec3(.8), t); c = mix(c, vec3(.02), t * step(.45, fract(sin(floor(b.x) * 7.7) * 91.3)) * step(-.008, b.y));';
const NEONC = { fire: [1.9, .42, .03], shock: [.08, .62, 1.9], acid: [.36, 1.75, .06] };
const CHK = 'vec2 q = vP.zy * 300.; vec2 d = abs(fract(vec2(q.x + q.y, q.x - q.y) * .5) - .5); c *= mix(.45, 1.9, smoothstep(.06, .40, min(d.x, d.y)));';
function matsFor(mats, mk, el) {
  const F = FINISH[mk], C = mats.by ??= {}, gc = new THREE.Color(...(el ? NEONC[el] : F.glowc || [1.5, 1.4, 1.1])), key = F.pat === 7 ? mk + el : mk;
  const m = C[key] ??= (() => { const o = { ...mats }; for (const k of ['metal', 'steel', 'poly', 'wood']) { const s = o[k] = mats[k].clone(); Object.assign(s, F.mat?.[k]); if (!F.pat) continue; s.onBeforeCompile = q => { q.uniforms.pA = { value: new THREE.Color(...F.a) }; q.uniforms.pB = { value: new THREE.Color(...F.b) }; q.uniforms.pG = { value: gc }; q.vertexShader = 'attribute float pt; varying vec3 vP; varying float vPt;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vPt = pt;'); q.fragmentShader = 'uniform vec3 pA, pB, pG; varying vec3 vP; varying float vPt; float gI = 0.;\n' + q.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (vPt > .5) { vec3 c = vColor.rgb; if (vPt > 1.5) { ' + CHK + ' } else { ' + PAT[F.pat] + ' } diffuseColor.rgb *= c / max(vColor.rgb, vec3(.004)); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pG * gI;'); }; s.customProgramCacheKey = () => 'mk' + F.pat; } return o; })();
  const g = C['g' + mk + el] ??= new THREE.MeshBasicMaterial({ color: gc }); g.userData.c ??= gc.clone(); return { ...m, glow: g };
}
const INK = new THREE.MeshBasicMaterial({ color: 0x050407, side: THREE.BackSide });
/** an ink line round every separate piece: the same shape a hair larger, seen from the inside */
function hull(list, w = .00085) {
  let n = 0; for (const g of list) n += g.attributes.position.count; const out = new Float32Array(n * 3); let o = 0;
  for (const g of list) {
    const p = g.attributes.position, N = g.attributes.normal, at = new Map(), id = new Int32Array(p.count), S = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 2e4) * 73856093 ^ Math.round(y * 2e4) * 19349663 ^ Math.round(z * 2e4) * 83492791; let q = at.get(k); if (q === undefined) { at.set(k, q = S.length); S.push([0, 0, 0]); } id[i] = q; const a = S[q], u = N.getX(i), v = N.getY(i), t = N.getZ(i); if (a[0] * u + a[1] * v + a[2] * t < .97 * Math.hypot(...a) || !a[0] && !a[1] && !a[2]) { a[0] += u; a[1] += v; a[2] += t; } }
    for (const a of S) { const l = Math.hypot(...a) || 1; a[0] /= l; a[1] /= l; a[2] /= l; }
    for (let i = 0; i < p.count; i++) { const a = S[id[i]]; out[o++] = p.getX(i) + a[0] * w; out[o++] = p.getY(i) + a[1] * w; out[o++] = p.getZ(i) + a[2] * w; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); return new THREE.Mesh(g, INK);
}
kit(B); kit2(B);
/** mk: one of the makers, el: element of a Lumen or a lucky find */
export function makeGun(id, src, mk, el) {
  const F = FINISH[mk], b = new B(); CUR = F || null; b.at = 'body'; let info, g, mats = src; try { info = (ARMS[mk]?.[id] || G[id] || TUBES.calder)(b, src); if (F) mats = matsFor(src, mk, el); else if (el) mats = { ...src, glow: matsFor(src, 'lumen', el).glow }; if (el && mk !== 'lumen') b.ring('body', 'glow', 'bright', info.muzzle[0] - .034, info.muzzle[0] - .030, info.pistol ? .0135 : .0165, .006, info.muzzle[1], 0, 22); g = b.done(mats); } finally { CUR = null; }
  for (const k of ['mag', 'bolt']) if (!g.parts[k]) g.root.add(g.parts[k] = new THREE.Group());
  if (F && !info.pistol) { const q = new THREE.Box3().setFromObject(g.parts.mag); if (info.magAt) info.magOff = [-.16, .26, .08]; else if (!q.isEmpty()) { const m = q.getCenter(new THREE.Vector3()), side = q.max.x - q.min.x > q.max.y - q.min.y; info.magAt = side ? [q.min.x + .03, -.03, m.z] : [-.005, Math.min(-.08, q.min.y + .05), m.z]; if (side) info.magOff = [-.40, -.14, .08]; } }
  g.cogs = b.cogs; g.glow = mats.glow;
  if (info.dot) { const d = dotMesh(mats, info.dot[2]); d.position.set(0, info.dot[1], -info.dot[0]); d.renderOrder = 9; d.visible = false; g.root.add(d); g.dot = d; }
  return Object.assign(g, { info, mk });
}
/** somebody else's gun: the real model with its moving parts welded on, one mesh, shared by everyone who carries the same kind */
const HELD = new Map();
export function gunFor(res, w) {
  const key = w.base + '|' + (w.mk || '') + '|' + (w.el || ''); let t = HELD.get(key); if (t) { HELD.delete(key); HELD.set(key, t); return t; }
  const g = makeGun(w.base, res.mats, w.mk, w.el), by = new Map(); g.root.updateMatrixWorld(true); if (g.dot) g.root.remove(g.dot);
  g.root.traverse(o => { if (!o.isMesh || !o.visible || o.material.side === THREE.BackSide) return; const G = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); G.applyMatrix4(o.matrixWorld); G.clearGroups?.(); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(G); });
  const mats = [], geos = []; for (const [m, l] of by) { const keep = Object.keys(l[0].attributes).filter(a => l.every(x => x.attributes[a])); for (const x of l) for (const a of Object.keys(x.attributes)) if (!keep.includes(a)) x.deleteAttribute(a); geos.push(mergeGeometries(l)); mats.push(m); }
  const mesh = new THREE.Group(); geos.forEach((G, i) => { const m = new THREE.Mesh(G, mats[i]); mesh.add(m); }); g.root.traverse(o => o.geometry?.dispose());
  t = { mesh, info: g.info, use: 0 }; HELD.set(key, t); if (HELD.size > 18) for (const [k, o] of HELD) if (!o.use && o !== t) { o.mesh.traverse(m => m.geometry?.dispose()); HELD.delete(k); break; } return t;
}
/** one merged, cheap mesh for soldiers and the floor: drops the smallest details */
export function gunGeoLow() {
  const b = new B(); const P = 'body', M = 'metal';
  b.prof(P, M, 'park', [[-.12, -.05], [.108, -.05], [.108, .02], [-.12, .02]], .033, { bevel: .004 }); b.box(P, M, 'park', .07, .135, -.03, .028, .03); b.tube(P, M, 'blk', .12, .515, .009, 0, 0, 8); b.tube(P, M, 'park', .13, .30, .0098, .0235, 0, 8);
  b.box(P, M, 'park', .295, .32, -.012, .034, .02); b.prof(P, M, 'park', [[.42, -.012], [.445, -.012], [.436, .05], [.428, .05]], .012); b.prof(P, M, 'blk', [[.075, .028], [.13, .03], [.077, .044]], .012);
  const W = [.75, .42, .2]; T.woodv = [[.17, .085, .04], .1];
  b.xs(P, M, 'woodv', [[-.024, .004], [-.024, -.022], [.024, -.022], [.024, .004]], .137, .27, { bevel: .005 }); b.box(P, M, 'woodv', .138, .25, .012, .035, .032, 0, .005); b.prof(P, M, 'woodv', [[-.12, 0], [-.375, -.026], [-.385, -.15], [-.35, -.148], [-.17, -.052], [-.12, -.05]], .036, { bevel: .007 }); b.prof(P, M, 'woodv', [[-.082, -.05], [-.038, -.05], [-.060, -.138], [-.099, -.13]], .028, { bevel: .006 });
  b.prof(P, M, 'park', [[.04, -.04], [.10, -.04], [.118, -.11], [.158, -.185], [.108, -.215], [.062, -.13]], .025, { bevel: .003 }); guard(b, M, 'park', -.04, .04, -.08, -.05);
  return mergeGeometries(b.parts.body.metal);
}
