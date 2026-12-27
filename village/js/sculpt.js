// Sculpts models: a shape is described as a solid (how far any point is from its surface), and a single continuous
// mesh is wrapped round it, so arms run into shoulders and roots into trunks with no seams.
import { T } from './gfx.js';
import { clamp, smooth, lerp, noise } from './util.js';

// ---------- solids: each takes x, y, z and says how far outside (+) or inside (-) that point is ----------
export const orb = (cx, cy, cz, a, b = a, c = a) => { const m = Math.min(a, b, c); return (x, y, z) => { x -= cx; y -= cy; z -= cz; if (a === m && b === m && c === m) return Math.hypot(x, y, z) - m; const k = Math.hypot(x / a, y / b, z / c), g = Math.hypot(x / a / a, y / b / b, z / c / c); return g < 1e-6 ? -m : k * (k - 1) / g; }; };
export const rod = (a, b, r0, r1 = r0) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; return (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; const t = clamp((x * d[0] + y * d[1] + z * d[2]) / l, 0, 1); return Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) - r0 - (r1 - r0) * t; }; };
export const slab = (cx, cy, cz, w, h, d, r = 0) => (x, y, z) => { x = Math.abs(x - cx) - w / 2 + r; y = Math.abs(y - cy) - h / 2 + r; z = Math.abs(z - cz) - d / 2 + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; };
const soft = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; }; // the smaller of the two, with the join smoothed over
export const blend = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = soft(d, fs[i](x, y, z), k); return d; };
export const carve = (k, f, ...gs) => (x, y, z) => { let d = f(x, y, z); for (const g of gs) d = -soft(-d, g(x, y, z), k); return d; };
export const only = (k, f, ...gs) => (x, y, z) => { let d = f(x, y, z); for (const g of gs) d = -soft(-d, -g(x, y, z), k); return d; }; // f inside every g
export const push = (f, g) => (x, y, z) => f(x, y, z) + g(x, y, z);

// ---------- the mesh ----------
export function sculpt(f, lo, hi, c) {
  lo = lo.map(v => v - c); hi = hi.map(v => v + c); // room all round, so that no side is left open
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / c) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i, cell = new Int32Array(V.length).fill(-1), pos = [], ix = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = f(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c);
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], edge = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], nor = [], e = c * 0.2;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corner.map(([a, b, d]) => V[at(i + a, j + b, k + d)]); let m = 0, x = 0, y = 0, z = 0; const neg = v.filter(q => q < 0).length; if (!neg || neg === 8) continue;
    for (const [a, b] of edge) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]), A = corner[a], B = corner[b]; x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; m++; }
    let p = [lo[0] + (i + x / m) * c, lo[1] + (j + y / m) * c, lo[2] + (k + z / m) * c], g;
    for (let s = 0; s < 2; s++) { g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]; const l = Math.hypot(...g) || 1; g = g.map(q => q / l); if (!s) { const d = clamp(f(...p) / Math.max(0.5, l / e / 2), -c * 0.5, c * 0.5); p = p.map((q, a) => q - g[a] * d); } } // settle on the true surface
    cell[at(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...g);
  }
  const quad = (a, b, d, q, flip) => { if (a < 0 || b < 0 || d < 0 || q < 0) return; flip ? ix.push(a, d, b, a, q, d) : ix.push(a, b, d, a, d, q); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[at(i, j, k)] < 0;
    if (a !== V[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !a);
    if (a !== V[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !a);
    if (a !== V[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !a);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}
export const lumps = (s, k) => (x, y, z) => (noise(x * s + z * 0.7 * s + 9, y * s + z * 0.8 * s + 4) - 0.5) * k; // unevenness for bark, leaves and stone

// ---------- a person ----------
// One body for everybody, standing with the arms a little out. Each point follows up to three bones; colours come from the
// wearer's palette. The bones: 0 hips, 1 chest, 2 head, then upper arm and forearm (left 3 4, right 5 6), thigh, shin, foot (left 7 8 9, right 10 11 12).
const S = [-1, 1], AR = s => { const l = Math.hypot(0.3, 0.95); return [s * 0.3 / l, -0.95 / l, 0]; };
export const REST = { shoulder: s => [s * 0.205, 1.375, 0], elbow: s => REST.shoulder(s).map((v, i) => v + AR(s)[i] * 0.27), wrist: s => REST.shoulder(s).map((v, i) => v + AR(s)[i] * 0.54), hip: s => [s * 0.095, 0.86, 0], knee: s => [s * 0.1, 0.44, 0], ankle: s => [s * 0.1, 0.02, 0], arm: AR };
const along = (p, d, u, b = 0, c = 0, s = 1) => { const q = [-s * -d[1], -s * -(-d[0]), 0]; const l = Math.hypot(q[0], q[1]) || 1; return [p[0] + d[0] * u + q[0] / l * b * 1, p[1] + d[1] * u + q[1] / l * b, p[2] + c]; }; // u down the arm, b towards the body, c forward
export const EYE = [0.044, 1.69, 0.0815], EYE_R = 0.0205;
export function bodyGeometry(fine, hc = 0.0095, q = fine ? 1 : 2.1) { // hc: how finely the head is cut; q: how coarsely the rest is
  const parts = [], add = (g, zone, weigh, { flag = 0, shade = () => 1 } = {}) => parts.push({ g, zone, weigh, flag, shade });
  const arm = (x, y) => { const s = x < 0 ? -1 : 1, d = AR(s), p = REST.shoulder(s), dx = x - p[0], dy = y - p[1], u = dx * d[0] + dy * d[1]; return { s, u, off: dx * dx + dy * dy - u * u }; };
  const trunk = (x, y) => { const t = smooth(1.12, 0.92, y), g = smooth(0.86, 0.72, y) * 0.8, r = smooth(-0.05, 0.05, x); return [[0, t * (1 - g)], [1, 1 - t], [7, t * g * (1 - r)], [10, t * g * r]]; };
  const wTunic = (x, y, z) => { const { s, u, off } = arm(x, y), d = Math.sqrt(Math.max(0, off) + z * z), a = smooth(-0.05, 0.07, u) * smooth(0.1, 0.07, d), f = smooth(0.225, 0.315, u), k = s < 0 ? 3 : 5; return [...trunk(x, y).map(([i, w]) => [i, w * (1 - a)]), [k, a * (1 - f)], [k + 1, a * f]]; };
  const wLegs = (x, y) => { const r = smooth(-0.025, 0.025, x), t = smooth(0.92, 0.78, y), s = smooth(0.5, 0.38, y), f = smooth(0.09, 0.02, y), l = [t * (1 - s), t * s * (1 - f), t * s * f]; return [[0, 1 - t], ...l.map((w, i) => [7 + i, w * (1 - r)]), ...l.map((w, i) => [10 + i, w * r])]; };
  const wArm = (x, y) => { const { s, u } = arm(x, y), f = smooth(0.225, 0.315, u), k = s < 0 ? 3 : 5; return [[k, 1 - f], [k + 1, f]]; };
  const wHead = (x, y) => { const h = smooth(1.45, 1.56, y); return [[1, 1 - h], [2, h]]; }, head = () => [[2, 1]];
  // a tunic with sleeves rolled to the elbow, gathered at the belt
  const cut = (s, u) => { const p = REST.shoulder(s), d = AR(s); return (x, y) => (x - p[0]) * d[0] + (y - p[1]) * d[1] - u; };
  const crease = (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 14) * 0.0035 * smooth(0.2, 0.0, Math.abs(y - 0.92)) + Math.sin(y * 46 + x * 21) * 0.0022 * smooth(0.13, 0.22, Math.abs(x));
  const tunic = push(blend(0.05, orb(0, 1.245, 0.005, 0.165, 0.185, 0.118), orb(0, 0.99, 0.005, 0.15, 0.17, 0.114), only(0.02, orb(0, 0.82, 0, 0.208, 0.2, 0.158), (x, y) => 0.765 - y), rod([-0.15, 1.372, -0.01], [0.15, 1.372, -0.01], 0.058), rod([0, 1.38, -0.01], [0, 1.462, -0.013], 0.064), ...S.map(s => blend(0.02, only(0.008, rod(REST.shoulder(s), REST.wrist(s), 0.062, 0.05), cut(s, 0.305)), only(0.008, rod(REST.shoulder(s), REST.wrist(s), 0.072, 0.058), cut(s, 0.31), (x, y) => -cut(s, 0.275)(x, y))))), crease);
  add(sculpt(tunic, [-0.42, 0.72, -0.2], [0.42, 1.54, 0.2], 0.026 * q), 1, wTunic, { shade: (x, y, z) => 0.86 + 0.14 * smooth(0.75, 1.15, y) - 0.12 * smooth(0.05, 0.0, Math.abs(y - 0.96)) });
  // trousers and boots
  const leg = s => blend(0.03, rod(REST.hip(s), REST.knee(s), 0.088, 0.064), rod(REST.knee(s), REST.ankle(s), 0.062, 0.05), orb(s * 0.1, 0.33, -0.012, 0.055, 0.1, 0.058));
  add(sculpt(push(blend(0.045, orb(0, 0.87, 0, 0.145, 0.115, 0.115), leg(-1), leg(1)), (x, y, z) => Math.sin(y * 60 + x * 9) * 0.0025 * smooth(0.14, 0.02, Math.abs(y - 0.46))), [-0.22, 0.06, -0.18], [0.22, 1.02, 0.18], 0.028 * q), 2, wLegs, { shade: (x, y, z) => 0.82 + 0.18 * smooth(0.1, 0.6, y) - 0.1 * smooth(0.05, 0.0, Math.abs(x)) });
  for (const s of S) { const x = s * 0.102; add(sculpt(only(0.012, blend(0.035, rod([x, 0.2, -0.004], [x, 0.03, -0.012], 0.064, 0.05), rod([x, -0.006, -0.035], [x + s * 0.008, -0.018, 0.115], 0.05, 0.046), only(0.006, rod([x, 0.3, 0], [x, 0.1, 0], 0.074), (a, y) => y - 0.235, (a, y) => 0.19 - y)), (a, y) => -0.06 - y, (a, y) => y - 0.235), [x - 0.1, -0.09, -0.12], [x + 0.1, 0.27, 0.2], 0.02 * q), 3, wLegs, { shade: (a, y) => y < -0.035 ? 0.55 : y > 0.18 ? 1.25 : 1 }); }
  // forearms and hands: a palm, four fingers curled round whatever they hold, and a thumb
  for (const s of S) { const d = AR(s), w = REST.wrist(s), P = (u, b, c) => along(w, d, u, b, c, s), hand = blend(0.014, orb(...P(0.048, 0.004, 0.0), 0.024, 0.048, 0.04), ...[0, 1, 2, 3].map(i => { const c = -0.032 + i * 0.0215, l = [0.9, 1, 1.03, 0.95][i]; return blend(0.006, rod(P(0.08, 0.004, c), P(0.08 + 0.036 * l, 0.022, c), 0.0125, 0.0115), rod(P(0.08 + 0.036 * l, 0.022, c), P(0.08 + 0.016 * l, 0.054, c), 0.0115, 0.0105)); }), blend(0.01, rod(P(0.022, 0.008, 0.028), P(0.055, 0.024, 0.05), 0.016, 0.0135), rod(P(0.055, 0.024, 0.05), P(0.08, 0.046, 0.044), 0.013, 0.011)));
    const f = blend(0.022, rod(REST.shoulder(s).map((v, i) => v + d[i] * 0.25), w, 0.045, 0.028), orb(...REST.shoulder(s).map((v, i) => v + d[i] * 0.35), 0.043, 0.075, 0.045), hand); const e = P(0.14, 0, 0), a = REST.elbow(s); add(sculpt(f, [Math.min(a[0], e[0]) - 0.085, e[1] - 0.05, -0.085], [Math.max(a[0], e[0]) + 0.085, a[1] + 0.1, 0.085], 0.0135 * q), 0, wArm); }
  // head and neck. This is the plain face; `Folk` below stretches it into a different one for each person.
  const face = carve(0.011, blend(0.034, orb(0, 1.737, -0.02, 0.112, 0.121, 0.134), orb(0, 1.668, 0.012, 0.092, 0.105, 0.094), rod([0, 1.36, -0.018], [0, 1.6, -0.012], 0.056, 0.05), orb(0, 1.562, 0.08, 0.032, 0.023, 0.025), orb(0, 1.608, 0.082, 0.04, 0.034, 0.034), orb(0, 1.585, 0.0865, 0.03, 0.021, 0.0235),
    ...S.flatMap(s => [rod([s * 0.063, 1.622, 0.002], [s * 0.026, 1.564, 0.066], 0.025, 0.025), orb(s * 0.056, 1.654, 0.057, 0.031, 0.03, 0.028), orb(s * 0.043, 1.625, 0.06, 0.038, 0.04, 0.034), rod([s * 0.016, 1.727, 0.0985], [s * 0.074, 1.724, 0.068], 0.0145, 0.013), orb(s * 0.047, 1.7125, 0.08, 0.029, 0.013, 0.0185)])), ...S.map(s => orb(s * EYE[0], EYE[1] + 0.001, 0.111, 0.0235, 0.0135, 0.0125)));
  const headF = blend(0.007, face, blend(0.012, rod([0, 1.716, 0.107], [0, 1.664, 0.129], 0.0095, 0.0125), orb(0, 1.656, 0.1325, 0.0145, 0.0125, 0.0135), ...S.map(s => orb(s * 0.0145, 1.652, 0.1235, 0.0095, 0.0088, 0.0125))),
    ...S.flatMap(s => [rod([s * 0.003, 1.6125, 0.1155], [s * 0.031, 1.6065, 0.0965], 0.0058, 0.0035), rod([0, 1.5985, 0.1145], [s * 0.027, 1.604, 0.098], 0.0064, 0.0035), carve(0.006, orb(s * 0.113, 1.676, -0.012, 0.016, 0.034, 0.024), orb(s * 0.128, 1.679, -0.003, 0.011, 0.021, 0.013))]));
  add(sculpt(headF, [-0.16, 1.38, -0.18], [0.16, 1.88, 0.17], hc), 0, wHead);
  // eyes: a ball, and two lids that turn about its middle, so that they close along the corners as real ones do
  for (const s of S) { const n = fine ? [20, 14] : [10, 8], at = g => g.translate(s * EYE[0], EYE[1], EYE[2]), lid = up => at(new T.SphereGeometry(EYE_R * 1.07, n[0], n[1], 0, Math.PI * 2, up ? 0 : Math.PI / 2, Math.PI / 2));
    add(at(new T.SphereGeometry(EYE_R, ...n)), 6, head, { flag: 6 }); const rim = (x, y) => Math.abs(y - EYE[1]) < 0.0008 ? 0.3 : 0.93; add(lid(true), 0, head, { flag: 4, shade: rim }); add(lid(false), 0, head, { flag: 5, shade: (x, y) => Math.abs(y - EYE[1]) < 0.0008 ? 0.8 : 1 }); }
  // hair. Flags: 10 and up are the crown, 20 the back, 30 beards, 40 a fringe; each person wears one of each kind or none
  const locks = (x, y, z) => Math.sin(Math.atan2(x, z + 0.02) * 17 + y * 30) * 0.0042 + Math.sin(x * 70 + y * 33) * 0.0018, streak = (x, y, z) => 0.9 - Math.sin(Math.atan2(x, z + 0.02) * 17 + y * 30) * 0.12, hq = 0.0205 * q;
  const crown = (k, more = []) => carve(0.034, blend(0.035, orb(0, 1.742, -0.024, 0.122 + k, 0.125 + k, 0.142 + k), orb(0, 1.66, -0.066, 0.106 + k, 0.115, 0.084 + k), ...S.map(s => rod([s * 0.112, 1.72, 0.012], [s * 0.111, 1.668, 0.018], 0.012, 0.007)), ...more), orb(0, 1.645, 0.14, 0.104, 0.135, 0.118), ...S.map(s => orb(s * 0.135, 1.675, -0.01, 0.03, 0.04, 0.032)), (x, y) => y - 1.545);
  const hair = (f, lo, hi, flag, w = head, shade = streak, c = hq) => add(sculpt(f, lo, hi, c), 4, w, { flag, shade }), L0 = [-0.19, 1.52, -0.22], H0 = [0.19, 1.95, 0.17];
  hair(push(crown(0.004), locks), L0, H0, 11); // close and neat
  hair(push(push(crown(0.016, [orb(0.04, 1.835, 0.06, 0.09, 0.042, 0.062), orb(-0.06, 1.825, 0.05, 0.06, 0.04, 0.055), orb(0.05, 1.86, -0.05, 0.08, 0.035, 0.08)]), lumps(17, 0.035)), locks), L0, H0, 12); // tousled
  hair(push(crown(0.034, [orb(0, 1.835, 0.05, 0.1, 0.055, 0.06)]), (x, y, z) => { const n = Math.sin(x * 88) * Math.sin(y * 88 + 1) * Math.sin(z * 88 + 2); return n * 0.011 + Math.sin(x * 47 + z * 31) * Math.sin(y * 51) * 0.006; }), L0, H0, 13, head, (x, y, z) => 0.86 - Math.sin(x * 88) * Math.sin(y * 88 + 1) * Math.sin(z * 88 + 2) * 0.35); // tight curls
  hair(push(only(0.012, crown(0.003), (x, y, z) => -Math.hypot(x / 0.1, (z - 0.03) / 0.155) * 0.1 + 0.1 - Math.max(0, 1.765 - y) * 3), locks), L0, H0, 14); // gone on top
  hair(push(crown(0.007, [rod([-0.075, 1.808, 0.075], [0.075, 1.838, 0.075], 0.026, 0.036), rod([-0.07, 1.84, 0.02], [0.07, 1.862, 0.0], 0.022, 0.026)]), (x, y, z) => Math.sin(z * 95 - x * 34 + y * 20) * 0.0045), L0, H0, 15, head, (x, y, z) => 0.9 - Math.sin(z * 95 - x * 34 + y * 20) * 0.12); // combed over from a side parting
  const wBack = (x, y) => { const h = smooth(1.38, 1.54, y); return [[1, 1 - h], [2, h]]; };
  hair(push(blend(0.045, orb(0, 1.64, -0.085, 0.116, 0.13, 0.072), orb(0, 1.48, -0.108, 0.105, 0.14, 0.046), ...S.map(s => rod([s * 0.112, 1.72, -0.02], [s * 0.116, 1.5, -0.045], 0.024, 0.018))), locks), [-0.19, 1.28, -0.22], [0.19, 1.82, 0.04], 21, wBack); // loose, over the shoulders
  hair(push(blend(0.02, orb(0, 1.73, -0.188, 0.052, 0.05, 0.044), orb(0, 1.72, -0.15, 0.04, 0.04, 0.03)), (x, y, z) => Math.sin(Math.atan2(y - 1.73, x) * 3 + Math.hypot(x, y - 1.73) * 190) * 0.0035), [-0.08, 1.65, -0.26], [0.08, 1.81, -0.1], 22, head, (x, y) => 0.88 + Math.sin(Math.atan2(y - 1.73, x) * 3 + Math.hypot(x, y - 1.73) * 190) * 0.12); // a bun
  hair(push(blend(0.02, orb(0, 1.76, -0.17, 0.028, 0.028, 0.03), rod([0, 1.76, -0.185], [0, 1.65, -0.215], 0.028, 0.036), rod([0, 1.65, -0.215], [0, 1.45, -0.175], 0.036, 0.012)), (x, y) => Math.sin(x * 150 + y * 25) * 0.003), [-0.07, 1.4, -0.28], [0.07, 1.82, -0.11], 23, wBack, (x, y) => 0.9 + Math.sin(x * 150 + y * 25) * 0.12); // a ponytail
  for (const s of S) hair(push(blend(0.02, orb(s * 0.09, 1.62, -0.07, 0.034, 0.05, 0.04), rod([s * 0.105, 1.61, -0.05], [s * 0.115, 1.45, 0.03], 0.023, 0.021), rod([s * 0.115, 1.45, 0.03], [s * 0.108, 1.31, 0.1], 0.021, 0.013)), (x, y) => Math.abs(Math.sin(y * 85 + x * 30)) * -0.006), [Math.min(s * 0.04, s * 0.16), 1.27, -0.13], [Math.max(s * 0.04, s * 0.16), 1.7, 0.14], 24, wBack, (x, y) => 0.75 + Math.abs(Math.sin(y * 85 + x * 30)) * 0.25); // two plaits
  hair(push(only(0.01, carve(0.006, orb(0, 1.745, -0.01, 0.125, 0.115, 0.14), orb(0, 1.735, -0.02, 0.112, 0.12, 0.131)), (x, y) => 1.744 + Math.abs(x) * 0.05 - y, (x, y, z) => 0.03 - z), (x, y) => Math.sin(x * 120 + y * 9) * 0.003), [-0.15, 1.72, 0], [0.15, 1.87, 0.16], 40, head, (x, y) => 0.9 + Math.sin(x * 120 + y * 9) * 0.12, 0.014 * q); // a fringe
  const chinHair = (x, y, z) => Math.sin(x * 130 + y * 24) * 0.0022, bs = (x, y) => 0.88 + Math.sin(x * 130 + y * 24) * 0.12, B0 = [-0.14, 1.42, -0.03], B1 = [0.14, 1.72, 0.17], mo = (r, d) => S.map(s => blend(0.004, rod([s * 0.004, 1.6245, 0.125], [s * 0.024, 1.6195, 0.115], r * 0.85, r * 0.85), rod([s * 0.024, 1.6195, 0.115], [s * (0.041 + d), 1.603 + d * 0.6, 0.0965], r * 0.9, r * 0.4))), gap = rod([-0.02, 1.6005, 0.13], [0.02, 1.6005, 0.13], 0.0105);
  const full = d => carve(0.006, blend(0.02, orb(0, 1.562, 0.074, 0.05, 0.034, 0.045), orb(0, 1.55 - d, 0.08, 0.036, 0.034 + d, 0.028), ...S.flatMap(s => [rod([s * 0.101, 1.665, 0.008], [s * 0.084, 1.606, 0.022], 0.009, 0.018), rod([s * 0.084, 1.606, 0.022], [s * 0.035, 1.565, 0.076], 0.02, 0.024)]), ...mo(0.0085, 0)), gap);
  const bc = 0.0115 * (fine ? 1 : q * 0.81); hair(push(full(0), chinHair), B0, B1, 31, head, bs, bc); hair(push(blend(0.004, ...mo(0.0095, 0.012)), chinHair), B0, B1, 32, head, bs, bc * 0.8);
  hair(push(carve(0.005, blend(0.008, orb(0, 1.558, 0.092, 0.024, 0.026, 0.02), ...mo(0.0065, 0), ...S.map(s => rod([s * 0.033, 1.606, 0.097], [s * 0.018, 1.565, 0.097], 0.0055, 0.008))), gap), chinHair), B0, B1, 33, head, bs, bc * 0.8); hair(push(full(0.055), chinHair), B0, B1, 34, head, bs, bc);
  // belt and buckle, and a full skirt that swings with the legs
  { const g = new T.LatheGeometry([[0.94, -0.024], [1, -0.02], [1, 0.02], [0.94, 0.024]].map(p => new T.Vector2(...p)), fine ? 26 : 12).scale(0.174, 1, 0.137).translate(0, 0.945, 0.004); add(g, 7, trunk); add(new T.TorusGeometry(0.021, 0.0055, 5, 8).scale(1.15, 0.95, 1).translate(0, 0.945, 0.144), 8, trunk); }
  { const n = fine ? 48 : 18, m = 7, pos = [], ix = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, u = j / m, r = lerp(0.158, 0.275, Math.pow(u, 0.62)) + Math.sin(a * 11) * 0.016 * u + Math.sin(a * 5 + 1) * 0.008 * u; pos.push(Math.cos(a) * r, 0.93 - u * 0.5, Math.sin(a) * r * 0.88); if (j && i) { const p = j * (n + 1) + i; ix.push(p, p - 1, p - n - 1, p - 1, p - n - 2, p - n - 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, 1, (x, y) => { const t = smooth(0.92, 0.55, y) * 0.85, r = smooth(-0.13, 0.13, x); return [[0, 1 - t], [7, t * (1 - r)], [10, t * r]]; }, { flag: 1, shade: (x, y, z) => 0.84 + Math.sin(Math.atan2(z / 0.88, x) * 11) * 0.1 * smooth(0.9, 0.5, y) }); }
  // one geometry out of all that
  const pos = [], nor = [], bi = [], bw = [], zn = [], ix = []; for (const { g, zone, weigh, flag, shade } of parts) {
    const o = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = weigh(x, y, z).filter(a => a[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((t, a) => t + a[1], 0); while (w.length < 4) w.push([0, 0]); pos.push(x, y, z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); bi.push(...w.map(a => a[0])); bw.push(...w.map(a => a[1] / s)); zn.push(zone, shade(x, y, z), flag); }
    if (g.index) for (const i of g.index.array) ix.push(o + i); else for (let i = 0; i < p.count; i++) ix.push(o + i); }
  const g = new T.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n)); A('position', pos, 3); A('normal', nor, 3); A('bi', bi, 4); A('bw', bw, 4); A('zn', zn, 3); g.setIndex(ix); return g;
}
// Draws everybody at once. Each person has a row in a small texture: 13 bones, 9 colours and what they wear.
const BONES = 13, COLS = 9, WIDE = BONES * 3 + COLS + 7;
// The last seven texels are the face. 0: skirt, crown, back, beard. 1: blink, smile, jaw, hat. 2: gaze across, gaze up, brow lift, brow tilt.
// 3 to 6: the sixteen measurements below, each around -1 to 1. 0's crown also carries the fringe (add 100), and 6.w the paint.
const FACE = `
vec4 f0,f1,f2,m0,m1,m2,m3;
void face(){f0=tb(${WIDE - 7});f1=tb(${WIDE - 6});f2=tb(${WIDE - 5});m0=tb(${WIDE - 4});m1=tb(${WIDE - 3});m2=tb(${WIDE - 2});m3=tb(${WIDE - 1});}
float bump(vec2 d){return exp(-dot(d,d));}
vec3 shape(vec3 p,int f){
 float s=p.x<0.?-1.:1.; vec3 c=vec3(s*${EYE[0]},${EYE[1]},${EYE[2]});
 if(f==4||f==5){ float a=f==4?mix(.35+.08*m2.w-.12*max(0.,-f2.w),-.13,f1.x):mix(-.25+.09*max(0.,f1.y),-.15,f1.x),C=cos(a),D=sin(a); vec3 q=p-c; p=c+vec3(q.x,q.y*C+q.z*D,q.z*C-q.y*D); }
 if(p.y<1.5)return p;
 if(f1.w>.5&&(f>9&&f<20||f==40)&&p.y>1.7){ vec3 h=vec3(0.,1.735,-.02),q=(p-h)/vec3(.138,.115,.15); float l=length(q); if(l>1.)p=h+(p-h)/l; }
 float ax=abs(p.x),fr=smoothstep(.02,.07,p.z),h=smoothstep(1.5,1.57,p.y); vec3 d=vec3(0.);
 vec2 e=vec2(ax-${EYE[0]},p.y-${EYE[1]}); float w=length(e)/.031; w=exp(-w*w*w*w)*fr;
 d.x+=s*w*(e.x*.14*m2.z+.0026*m2.y); d.y+=w*(e.y*.14*m2.z+e.x*.12*m3.x);
 w=bump(vec2(ax/.022,(p.y-1.658)/.022))*smoothstep(.098,.122,p.z); d.z+=w*(.0045+.0075*m1.x); d.x+=p.x*w*.32*m1.y; d.y+=w*.0045*m1.z;
 d.z+=bump(vec2(ax/.013,(p.y-1.688)/.014))*smoothstep(.09,.11,p.z)*(.0035*m1.w+.003*m1.x);
 float y=p.y-1.6055; w=bump(vec2(ax*ax/.0014,y/.017))*smoothstep(.06,.09,p.z); d.x+=p.x*w*.17*m2.x; d.y+=y*w*.5*m3.y; d.z+=w*.0035*m3.y;
 w=bump(vec2((ax-.031)/.014,y/.015))*fr; d.y+=w*.0085*f1.y; d.z-=w*.003*abs(f1.y); d.x+=s*w*.003*f1.y;
 w=bump(vec2((ax-.06)/.026,(p.y-1.645)/.027))*fr; d.x+=s*w*.006*m0.w; d.z+=w*.0045*m0.w; d.y+=w*.004*max(0.,f1.y);
 w=(1.-smoothstep(1.565,1.68,p.y)); d.x+=p.x*w*(.03+.11*m0.z); d.y-=w*.0105*m0.y; d.y-=(1.-smoothstep(1.598,1.612,p.y))*fr*.011*f1.z;
 w=bump(vec2(ax/.034,(p.y-1.56)/.026))*fr; d.z+=w*.008*m3.z; d.y-=w*.005*m3.z;
 d.x+=p.x*.075*m0.x; d.y+=smoothstep(1.73,1.86,p.y)*.013*m3.w;
 w=bump(vec2((ax-.045)/.035,(p.y-1.724)/.011))*fr; d.z+=w*.0055*m2.w; d.y+=w*(.005*f2.z+.1*f2.w*(.045-ax));
 return p+d*h;
}`;
const PAINT = `
if(vZ==6){ vec3 q=normalize(vec3(abs(vR.x)-${EYE[0]},vR.y-${EYE[1]},vR.z-${EYE[2]})),g=normalize(vec3(vF.x*(vR.x<0.?-1.:1.),vF.y,1.)); float r=distance(q,g),a=fwidth(r)+.015; vec3 w=vec3(.66,.62,.58)*(1.-.35*smoothstep(.1,.5,q.y)-.12*smoothstep(.3,.9,abs(q.x)));
 float ray=.8+.35*sin(atan(q.y-g.y,q.x-g.x)*19.); vec3 i=mix(vK,vec3(dot(vK,vec3(.33))),.3)*.85*mix(ray,1.5,smoothstep(.2,.4,r)*.4); i=mix(i,vK*.22,smoothstep(.36,.47,r)); i=mix(vec3(.006),i,smoothstep(.17-a,.17+a,r)); w=mix(i,w,smoothstep(.47-a,.47+a,r));
 w=mix(vec3(1.05),w,smoothstep(.05,.05+a+.03,distance(q.xy*vec2(vR.x<0.?-1.:1.,1.),g.xy*vec2(vR.x<0.?-1.:1.,1.)+vec2(.13,.17)))); diffuseColor.rgb=w; }
else if(vZ==4){ float k=sin(atan(vR.x,vR.z+.02)*95.+sin(vR.y*60.)*1.4+vR.y*14.)*.5+.5; diffuseColor.rgb*=.86+.24*k; }
else if(vZ==0&&vR.y>1.5&&vL<.5){ float x=abs(vR.x),y=vR.y,front=smoothstep(.03,.07,vR.z); vec3 k=vK;
 float near=1.-smoothstep(.0012,.004,fwidth(y)); // the finest detail fades out before it would shimmer
 float bl=vn(vR.xy*38.+vR.z*21.)-.5,fi=vn(vec2(vR.x+vR.z*.6,y)*420.)-.5,po=vn(vec2(vR.x+vR.z*.6,y)*1100.)-.5; k*=1.+bl*.09+(fi*.07+po*.09)*near; k.gb*=1.-bl*.05; // skin is never one flat colour
 float red=exp(-pow((x-.057)/.026,2.)-pow((y-1.645)/.021,2.))+.75*exp(-pow(x/.016,2.)-pow((y-1.655)/.013,2.))*step(.12,vR.z)+.35*exp(-pow(x/.02,2.)-pow((y-1.565)/.012,2.)); k*=mix(vec3(1.),vec3(1.09,.86,.83),red*front*.55);
 float ear=smoothstep(.1,.112,x)*smoothstep(.04,.0,abs(vR.z)); k*=mix(vec3(1.),vec3(1.06,.86,.82),ear*.6);
 k*=1.-.09*exp(-pow((x-.04)/.02,2.)-pow((y-1.668)/.006,2.))*front*(.4+vP.w); // under the eyes
 k*=1.-.1*exp(-pow((x-.013)/.005,2.))*smoothstep(1.66,1.67,y)*smoothstep(1.715,1.7,y)*front; // beside the nose
 float cx=(x-.044)/.027,cy=1.7125-.0075*cx*cx+.0015*vF.y; k*=1.-.26*smoothstep(.0016+fwidth(y),.0,abs(y-cy))*smoothstep(1.,.6,abs(cx))*front; // the fold above the eye
 float jaw=smoothstep(1.662,1.63,y+.35*max(0.,x-.05))*smoothstep(1.5,1.55,y)*smoothstep(-.01,.03,vR.z); k=mix(k,k*.5+vH*.25,jaw*vP.x*.38*(.8+fi*near*1.6));
 k=mix(k,k*.55+vH*.35,vP.z*smoothstep(1.735,1.775,y+max(0.,-vR.z)*.9)*.75);
 if(vP.y>0.){ vec2 u=vec2(vR.x,y)*260.,c=floor(u); float h=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5); vec2 o=fract(u)-.5-.25*vec2(sin(h*40.),cos(h*70.)); k=mix(k,k*vec3(.78,.62,.5),step(.55,h)*smoothstep(.34,.1,length(o))*vP.y*front*.8*exp(-pow((x-.035)/.045,2.)-pow((y-1.66)/.02,2.))); }
 float fold=abs(x-mix(.036,.02,clamp((y-1.605)/.045,0.,1.))); k*=1.-.15*vP.w*smoothstep(.007,.0,fold)*smoothstep(1.595,1.615,y)*smoothstep(1.655,1.635,y)*front;
 k*=1.-.09*vP.w*smoothstep(.3,1.,sin((y+x*x*1.5+bl*.004)*430.))*smoothstep(1.752,1.76,y)*smoothstep(1.8,1.785,y)*smoothstep(.07,.03,x)*front;
 k*=1.-.1*vP.w*vP.w*smoothstep(.2,1.,sin((y-1.69)/(x-.05)*7.))*smoothstep(.069,.074,x)*smoothstep(.09,.08,x)*smoothstep(.018,.008,abs(y-1.687))*front; // laughter lines
 k*=1.-.1*exp(-pow(x/.0028,2.))*smoothstep(1.617,1.622,y)*smoothstep(1.641,1.634,y)*step(.09,vR.z); // the groove under the nose
 float t=clamp(x/.0305,0.,1.),m=1.-t*t,ym=y-1.6055,aa=fwidth(y)*.7+.0009,up=.0092*m-.0016*exp(-x*x/.00001),lo=-.0108*m; float lip=smoothstep(up+aa,up-aa,ym)*smoothstep(lo-aa,lo+aa,ym)*step(x,.0305)*step(.07,vR.z); float crk=vn(vec2(vR.x*900.,y*120.))-.5; k=mix(k,k*mix(1.,vF.z,.6)*vec3(1.02,.74,.71)*(1.+crk*.16*near)*(1.+.12*exp(-pow((ym+.006)/.0025,2.))*m),lip*.72);
 k*=1.-.55*smoothstep(.0011+aa,.0,abs(ym+.0006*m))*smoothstep(.0325,.024,x)*step(.07,vR.z);
 k*=1.-.52*smoothstep(.0046,.0015,length(vec2((x-.0085)*.8,y-1.6465)))*step(.118,vR.z);
 float b=(x-.02)/.056,cb=clamp(b,0.,1.),by=1.7262+.0065*sin(cb*2.3); float th=vB*mix(1.1,.4,cb),hs=vn(vec2(x*620.-(y-by)*520.,(y-by)*160.)); float brow=smoothstep(th+.0022,th-.0016,abs(y-by)+(hs-.5)*.0016*near)*smoothstep(-.1,.14,b)*smoothstep(1.05,.75,b)*front; k=mix(k,mix(vK,vH,.78)*.72,brow*mix(.74,.5+.42*hs,near));
 diffuseColor.rgb=k; }`;
export class Folk {
  constructor(scene, geo, cap) {
    this.cap = cap; this.n = 0; this.d = new Float32Array(WIDE * 4 * cap); const tx = this.tx = new T.DataTexture(this.d, WIDE, cap, T.RGBAFormat, T.FloatType); tx.needsUpdate = true;
    const vary = 'float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}varying vec3 vK,vR;flat varying int vZ;flat varying vec3 vH;flat varying vec4 vF,vP;flat varying float vB,vL;';
    const head = `#include <common>
attribute vec4 bi,bw;attribute vec3 zn;uniform highp sampler2D uB;${vary}
vec4 tb(int i){return texelFetch(uB,ivec2(i,gl_InstanceID),0);}
mat4 bone(float i){int k=int(i+.5)*3;return transpose(mat4(tb(k),tb(k+1),tb(k+2),vec4(0.,0.,0.,1.)));}
mat4 skin(){return bone(bi.x)*bw.x+bone(bi.y)*bw.y+bone(bi.z)*bw.z+bone(bi.w)*bw.w;}${FACE}`;
    const normal = `#include <beginnormal_vertex>
face(); { int f=int(zn.z+.5); if(position.y>1.5){ vec3 t=normalize(abs(normal.y)<.9?cross(normal,vec3(0.,1.,0.)):cross(normal,vec3(1.,0.,0.))),b=cross(normal,t),o=shape(position,f); objectNormal=normalize(cross(shape(position+t*.0015,f)-o,shape(position+b*.0015,f)-o)); } } { int f=int(zn.z+.5); if(int(zn.x+.5)==0&&(f==0||f==4||f==5)){ vec3 q=(position-vec3(0.,1.68,-.03))/vec3(.0105,.021,.0165); objectNormal=normalize(mix(objectNormal,normalize(q),.46*smoothstep(1.55,1.6,position.y)*smoothstep(0.,.05,position.z)*smoothstep(.115,.095,abs(position.x)))); } } objectNormal=mat3(skin())*objectNormal;`;
    const body = `#include <begin_vertex>
{ face(); int f=int(zn.z+.5),z=int(zn.x+.5); vK=tb(${BONES * 3}+z).rgb*zn.y; vR=position; vZ=z; vL=f==4||f==5?1.:0.; vH=tb(${BONES * 3 + 4}).rgb; int paint=int(f0.w/10.+.01);
 vF=vec4(f2.x,f2.y,.72+.2*float((paint/8)%4),0.); vP=vec4(float(paint%4)/3.,float((paint/32)%2),f0.y<.5?1.:0.,float((paint/64)%4)/3.); vB=.0022+.0014*float((paint/256)%4);
 transformed=shape(transformed,f); transformed=(skin()*vec4(transformed,1.)).xyz; float cr=mod(f0.y,100.);
 bool on=f==1?f0.x>.5:f==40?f0.y>99.:f>=30?abs(mod(f0.w,10.)-float(f-30))<.5:f>=20?abs(f0.z-float(f-20))<.5:f>=10?abs(cr-float(f-10))<.5:true; if(!on)transformed=vec3(0.,1.,0.); }`;
    const fit = (m, key) => { m.onBeforeCompile = s => { s.uniforms.uB = { value: tx }; s.vertexShader = s.vertexShader.replace('#include <common>', head).replace('#include <beginnormal_vertex>', normal).replace('#include <begin_vertex>', body); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + vary).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vK;' + PAINT).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(vZ==0)reflectedLight.indirectDiffuse*=1.22;'); }; m.customProgramCacheKey = () => key; return m; };
    const m = this.m = new T.InstancedMesh(geo, fit(new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide }), 'folk'), cap); m.customDepthMaterial = fit(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide }), 'folkd');
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; scene.add(m);
  }
  push(root, bones, colours, flags) { // bones: 13 Matrix4; flags: 28 numbers, laid out as above
    if (this.n >= this.cap) return; const d = this.d; let o = this.n * WIDE * 4; this.m.setMatrixAt(this.n++, root);
    for (const { elements: e } of bones) for (let r = 0; r < 3; r++) { d[o++] = e[r]; d[o++] = e[4 + r]; d[o++] = e[8 + r]; d[o++] = e[12 + r]; }
    for (const c of colours) { d[o++] = c.r; d[o++] = c.g; d[o++] = c.b; d[o++] = 1; } for (const f of flags) d[o++] = f;
  }
  end() { this.m.count = this.n; if (this.n) { this.tx.needsUpdate = this.m.instanceMatrix.needsUpdate = true; } this.n = 0; }
}

// ---------- the living world ----------
const solid = (list, dress) => { const pos = [], nor = [], col = [], ix = []; for (const [g, c] of list) { const o = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(...c(p.getX(i), p.getY(i), p.getZ(i), n.getY(i))); } if (g.index) for (const i of g.index.array) ix.push(o + i); else for (let i = 0; i < p.count; i++) ix.push(o + i); } const g = new T.BufferGeometry(), A = (k, a) => g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); A('position', pos); A('normal', nor); A('color', col); g.setIndex(ix); return g; };
const bark = (r, g, b) => (x, y, z) => { const k = 0.8 + 0.35 * noise(Math.atan2(z, x) * 7 + 20, y * 1.1) + (y < 0.4 ? -0.12 : 0); return [r * k, g * k, b * k]; };
// Covers a surface in leaves: small folded blades that stand off it at every angle.
function leaves(g, size, per, seed, colour) {
  const p = g.attributes.position, n = g.attributes.normal, r = (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), pos = [], nor = [], col = [], a = new T.Vector3(), b = new T.Vector3(), N = new T.Vector3(), o = new T.Vector3();
  for (let i = 0; i < p.count; i++) for (let k = 0; k < per; k++) {
    N.fromBufferAttribute(n, i); a.set(r() - 0.5, r() - 0.7, r() - 0.5).addScaledVector(N, 0.25).normalize(); b.crossVectors(a, N).normalize(); const l = size * (0.7 + r() * 0.7), w = l * 0.42; o.fromBufferAttribute(p, i).addScaledVector(N, size * (r() * 0.5 - 0.05)); o.x += (r() - 0.5) * size; o.y += (r() - 0.5) * size; o.z += (r() - 0.5) * size;
    const tip = [o.x + a.x * l, o.y + a.y * l, o.z + a.z * l], m = s => [o.x + a.x * l * 0.45 + b.x * w * s + N.x * w * 0.35, o.y + a.y * l * 0.45 + b.y * w * s + N.y * w * 0.35, o.z + a.z * l * 0.45 + b.z * w * s + N.z * w * 0.35], c = colour(o.x, o.y, o.z, N.y, r());
    pos.push(o.x, o.y, o.z, ...m(1), ...tip, o.x, o.y, o.z, ...tip, ...m(-1)); for (let q = 0; q < 6; q++) { const s = q === 1 ? 0.35 : q === 5 ? -0.35 : 0, v = [N.x + b.x * s, N.y + b.y * s + 0.15, N.z + b.z * s], L = Math.hypot(...v); nor.push(v[0] / L, v[1] / L, v[2] / L); const t = q === 2 || q === 4 ? 1.18 : 0.94; col.push(c[0] * t, c[1] * t, c[2] * t); }
  }
  const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); let i = 0; return [out, () => col.slice(i++ * 3, i * 3)];
}
export function oakGeometry(c) {
  const roots = Array.from({ length: 5 }, (_, i) => { const a = i * 1.257 + 0.3; return rod([Math.sin(a) * 0.12, 0.42, Math.cos(a) * 0.12], [Math.sin(a) * 0.52, -0.08, Math.cos(a) * 0.52], 0.13, 0.05); });
  const wood = push(blend(0.18, rod([0, -0.1, 0], [0.05, 1.7, 0.03], 0.27, 0.2), rod([0.05, 1.7, 0.03], [-0.04, 3.4, 0], 0.2, 0.14), ...roots, rod([0.05, 2, 0], [1.05, 3.7, 0.4], 0.12, 0.06), rod([0, 2.3, 0], [-0.95, 3.8, 0.5], 0.115, 0.055), rod([0, 2.5, 0], [0.15, 3.7, -1.05], 0.105, 0.055)), (x, y, z) => Math.sin(Math.atan2(z, x) * 9 + y * 1.5) * 0.013);
  const puffs = [[0, 5, 0, 1.55], [1.25, 4.35, 0.45, 1.12], [-1.2, 4.45, 0.6, 1.15], [0.15, 4.2, -1.3, 1.15], [0.1, 6.1, 0.2, 1.05], [0.9, 5.5, -0.7, 0.9], [-0.95, 5.4, -0.7, 0.95], [0.3, 4.4, 1.35, 0.95]].map(([x, y, z, r]) => orb(x, y, z, r, r * 0.88, r)), crown = push(blend(0.4, ...puffs), lumps(1.7, 0.7)), tone = (y, up, q) => { const k = 0.66 + 0.34 * smooth(3.2, 6.6, y) + 0.12 * up + q; return [0.27 * k, 0.43 * k, 0.085 * k]; }, body = sculpt(crown, [-2.8, 2.7, -2.9], [2.9, 7.5, 2.8], c);
  return solid([[sculpt(wood, [-1.3, 0, -1.3], [1.3, 4, 1.1], c * 0.42), bark(0.3, 0.215, 0.14)], [body, (x, y, z, up) => tone(y, up, c < 0.6 ? -0.24 : (noise(x * 3 + z, y * 3 + z) - 0.5) * 0.3)], ...(c < 0.6 ? [leaves(body, 0.34, 2, 7, (x, y, z, up, q) => tone(y, up, q * 0.34 - 0.14))] : [])]);
}
export function pineGeometry(tiers, boughs, steps) { // rings of drooping boughs, each bough ribbed and ragged at the tip
  const cones = [], list = [[new T.CylinderGeometry(0.07, 0.3, 7.6, 9, 3).translate(0, 3.6, 0), bark(0.2, 0.125, 0.075)]];
  for (let t = 0; t < tiers; t++) { const u = t / (tiers - 1), y = 1.75 + u * 5.6, R = lerp(2.15, 0.5, Math.pow(u, 0.85)), H = lerp(1.35, 1.25, u), n = Math.max(5, Math.round(boughs * (1 - u * 0.45))), m = n * 4, pos = [], ix = [], col = [];
    for (let j = 0; j <= steps; j++) for (let i = 0; i <= m; i++) { const a = i / m * Math.PI * 2 + t * 0.9, ph = (i % 4) / 4 * Math.PI * 2, k = j / steps, id = Math.floor((i % m) / 4), long = 0.86 + noise(id * 3.1 + t * 7, t * 2.3) * 0.32, lobe = 0.5 + 0.5 * Math.cos(ph), r = R * k * (1 - (1 - lobe) * 0.42 * k) * lerp(1, long, k); pos.push(Math.cos(a) * r, y + H * (1 - k) * (1 - 0.25 * k) - lobe * -0.1 * k - 0.32 * k * k * (0.5 + 0.5 * lobe), Math.sin(a) * r); const q = 0.45 + 0.55 * k + lobe * 0.18 * k; col.push(0.15 * q + 0.035 * k, 0.36 * q + u * 0.03, 0.135 * q); if (i && j) { const p = j * (m + 1) + i; ix.push(p, p - m - 1, p - 1, p - 1, p - m - 1, p - m - 2); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); { const N = g.attributes.normal; for (let j = 0; j <= steps; j++) { const a = j * (m + 1), b = a + m, v = [0, 1, 2].map(q => (N.array[a * 3 + q] + N.array[b * 3 + q]) / 2); N.setXYZ(a, ...v); N.setXYZ(b, ...v); } } let i = 0; list.push([g, () => col.slice(i++ * 3, i * 3)]); }
  return solid(list);
}
export function boulderGeometry(c) { // split from the hill: flat faces, worn edges, a few cracks
  const cuts = [[0.3, 0.9, 0.1, 0.62], [-0.75, 0.45, 0.4, 0.7], [0.8, 0.3, -0.35, 0.74], [0.1, 0.25, 0.95, 0.76], [-0.35, 0.3, -0.88, 0.72], [0.62, 0.55, 0.6, 0.74], [-0.9, -0.1, -0.35, 0.82], [0.55, 0.75, -0.6, 0.72]].map(([a, b, d, r]) => { const l = Math.hypot(a, b, d); return (x, y, z) => (x * a + y * b + z * d) / l - r; });
  return solid([[sculpt(push(push(only(0.07, orb(0, 0, 0, 1.05, 0.95, 1), ...cuts), lumps(2.2, 0.16)), lumps(8, 0.05)), [-1.25, -1.1, -1.25], [1.25, 1.1, 1.25], c), (x, y, z, up) => { const k = 0.78 + 0.22 * smooth(-0.6, 0.6, y) + (noise(x * 3 + z * 2, y * 3 + z * 2.4) - 0.5) * 0.3, moss = smooth(0.62, 0.95, up) * smooth(0.45, 0.65, noise(x * 2.2 + 3, z * 2.2)); return [lerp(k, 0.55, moss), lerp(k, 0.72, moss), lerp(k * 0.97, 0.34, moss)]; }]]);
}
export function bushGeometry(c) {
  const tone = (y, up, q) => { const k = 0.62 + 0.42 * smooth(0, 0.9, y) + up * 0.12 + q; return [0.17 * k, 0.38 * k, 0.09 * k]; }, body = sculpt(push(blend(0.16, orb(0, 0.42, 0, 0.6, 0.5, 0.58), orb(0.46, 0.32, 0.2, 0.42, 0.38, 0.4), orb(-0.4, 0.32, -0.2, 0.46, 0.4, 0.44), orb(-0.1, 0.3, 0.42, 0.36, 0.33, 0.34)), lumps(4.5, 0.2)), [-1.05, -0.12, -0.9], [1.05, 1.1, 0.95], c);
  return solid([[body, (x, y, z, up) => tone(y, up, -0.22)], leaves(body, 0.14, 1, 3, (x, y, z, up, q) => tone(y, up, q * 0.4 - 0.18))]);
}
export const boulder = c => sculpt(push(only(0.08, slab(0, 0, 0, 0.92, 0.94, 0.92, 0.12), orb(0, 0, 0, 0.6)), lumps(3.1, 0.12)), [-0.62, -0.62, -0.62], [0.62, 0.62, 0.62], c);
export const henBody = c => sculpt(push(blend(0.05, orb(0, 0.23, 0, 0.1, 0.105, 0.155), orb(0, 0.25, 0.08, 0.075, 0.09, 0.08), orb(0, 0.33, -0.15, 0.028, 0.1, 0.045), orb(0, 0.3, -0.1, 0.05, 0.08, 0.06), ...S.map(s => orb(s * 0.088, 0.235, -0.025, 0.026, 0.065, 0.11)), ...S.map(s => rod([s * 0.045, 0.16, 0], [s * 0.05, 0.1, 0.005], 0.035, 0.016))), (x, y, z) => Math.sin(z * 70 + y * 40) * 0.003 * smooth(0.06, -0.05, z)), [-0.15, 0.05, -0.25], [0.15, 0.46, 0.2], c);
export const henHead = c => sculpt(blend(0.03, rod([0, -0.13, -0.05], [0, 0, 0], 0.052, 0.036), orb(0, 0.012, 0.012, 0.04, 0.042, 0.048)), [-0.08, -0.2, -0.13], [0.08, 0.08, 0.08], c);
export const henLegs = c => sculpt(blend(0.012, ...S.flatMap(s => [rod([s * 0.05, 0.12, 0.005], [s * 0.05, 0.012, 0.01], 0.008), ...[-0.5, 0, 0.5].map(a => rod([s * 0.05, 0.012, 0.01], [s * 0.05 + Math.sin(a) * 0.045, 0.006, 0.012 + Math.cos(a) * 0.045], 0.007, 0.005))])), [-0.13, -0.01, -0.03], [0.13, 0.14, 0.08], c);
export const henComb = c => sculpt(blend(0.01, ...[0, 1, 2].map(i => rod([0, 0.045, 0.03 - i * 0.022], [0, 0.068 + (i === 1 ? 0.008 : 0), 0.032 - i * 0.026], 0.011, 0.008)), orb(0, -0.035, 0.048, 0.009, 0.02, 0.012)), [-0.03, -0.07, -0.05], [0.03, 0.1, 0.08], c);
export function figure(c) { // a robed figure with a staff, for the statues
  const robe = push(blend(0.06, rod([0, 0.02, 0], [0, 0.95, 0], 0.27, 0.14), orb(0, 1.2, 0, 0.17, 0.2, 0.12), rod([-0.15, 1.36, 0], [0.15, 1.36, 0], 0.062), rod([-0.2, 1.35, 0], [-0.26, 1.08, 0.08], 0.066, 0.075), rod([-0.26, 1.08, 0.08], [-0.24, 1.14, 0.26], 0.062, 0.07), rod([0.2, 1.35, 0], [0.24, 1.08, 0.06], 0.066, 0.075), rod([0.24, 1.08, 0.06], [0.06, 1.05, 0.2], 0.062, 0.066)), (x, y, z) => Math.sin(Math.atan2(z, x) * 11 + Math.sin(y * 4)) * 0.014 * smooth(1.05, 0.5, y)), head = carve(0.015, blend(0.04, orb(0, 1.7, 0, 0.105, 0.13, 0.12), orb(0, 1.63, 0.03, 0.08, 0.09, 0.08), rod([0, 1.4, -0.01], [0, 1.6, 0], 0.052), rod([0, 1.68, 0.115], [0, 1.64, 0.14], 0.01, 0.015)), ...S.map(s => orb(s * 0.042, 1.685, 0.125, 0.024, 0.016, 0.018)));
  return sculpt(blend(0.02, only(0.01, robe, (x, y) => -y), head, push(orb(0, 1.72, -0.03, 0.125, 0.135, 0.125), (x, y, z) => Math.sin(Math.atan2(x, z) * 12) * 0.006 + (z > 0.05 && y < 1.76 ? 0.1 : 0)), orb(-0.24, 1.17, 0.31, 0.035, 0.045, 0.04), orb(0.03, 1.06, 0.24, 0.04, 0.035, 0.035), rod([-0.24, 0.02, 0.32], [-0.24, 1.85, 0.32], 0.017), orb(-0.24, 1.88, 0.32, 0.045)), [-0.42, -0.05, -0.34], [0.42, 1.98, 0.42], c);
}
export function handGeometry(c) { // your own hand round a handle that stands along y, with the wrist running back towards you
  const f = blend(0.014, orb(0.03, -0.09, 0.02, 0.03, 0.052, 0.044), ...[0, 1, 2, 3].map(i => { const y = -0.044 - i * 0.03, r = [0.0165, 0.0175, 0.017, 0.0145][i]; return blend(0.006, rod([0.034, y, -0.008], [0.012, y - 0.002, -0.046], r, r * 0.95), rod([0.012, y - 0.002, -0.046], [-0.03, y - 0.003, -0.034], r * 0.95, r * 0.88)); }), blend(0.012, rod([0.012, -0.07, 0.05], [-0.026, -0.05, 0.03], 0.022, 0.0175), rod([-0.026, -0.05, 0.03], [-0.04, -0.036, -0.008], 0.0175, 0.014)), rod([0.03, -0.11, 0.045], [0.03, -0.19, 0.15], 0.034, 0.036)); return sculpt(f, [-0.08, -0.24, -0.08], [0.09, 0.01, 0.2], c);
}
export const sleeveGeometry = c => sculpt(push(blend(0.02, rod([0.03, -0.175, 0.125], [0.02, -0.33, 0.44], 0.05, 0.066), only(0.008, rod([0.035, -0.15, 0.08], [0.02, -0.33, 0.44], 0.058, 0.072), (x, y, z) => z - 0.165, (x, y, z) => 0.125 - z)), (x, y, z) => Math.sin(z * 60 + x * 30) * 0.0025), [-0.07, -0.42, 0.06], [0.12, -0.08, 0.52], c);
