// Sculpts the soldiers and the first-person hands as signed distance fields and meshes them (surface nets).
// Usage: node bake_models.mjs <outdir> [name...]     Forward is -z, up is y, right is +x. Metres.
import fs from 'fs';
const out = process.argv[2], only = process.argv.slice(3);
const { hypot, sin, cos, min, max, abs, exp, sqrt } = Math, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vn = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), L = (a, b, t) => a + (b - a) * t, h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w); };
const fbm = (x, y, z) => .5 * vn(x, y, z) + .3 * vn(x * 2.1, y * 2.1, z * 2.1 + 7) + .2 * vn(x * 4.3, y * 4.3 + 3, z * 4.3);
// primitives
const cap = (a, b, r1, r2, o) => { const d = b.map((v, i) => v - a[i]), L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return { ...o, c: a.map((v, i) => (v + b[i]) / 2), R: sqrt(L) / 2 + max(r1, r2), f(x, y, z) { const px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * d[0] + py * d[1] + pz * d[2]) / L); return hypot(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - (r1 + (r2 - r1) * t); } }; };
const box = (c, h, r, o, rx = 0, ry = 0) => { const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry); return { ...o, c, R: hypot(...h), f(X, Y, Z) { let x = X - c[0], y = Y - c[1], z = Z - c[2]; [x, z] = [x * cy - z * sy, x * sy + z * cy]; [y, z] = [y * cx + z * sx, -y * sx + z * cx]; x = abs(x) - h[0] + r; y = abs(y) - h[1] + r; z = abs(z) - h[2] + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; } }; };
const ell = (c, h, o, cut) => ({ ...o, c, R: max(...h), f(X, Y, Z) { const x = X - c[0], y = Y - c[1], z = Z - c[2], k0 = hypot(x / h[0], y / h[1], z / h[2]), k1 = hypot(x / h[0] ** 2, y / h[1] ** 2, z / h[2] ** 2); let d = k1 ? k0 * (k0 - 1) / k1 : -min(...h); if (cut) d = max(d, cut(x, y, z)); return d; } });
// colours (linear-ish sRGB 0..1), camo picks from a palette by noise
const camo = (pal, s = 14) => (x, y, z) => { const n = fbm(x * s, y * s, z * s), m = fbm(x * s * 1.7 + 9, y * s * 1.7, z * s * 1.7); return m > .60 ? pal[2] : n > .54 ? pal[1] : m < .36 ? pal[3] : pal[0]; };
const flat = c => () => c;

function mesh(name, prims, { lo, hi, res, wrinkle = .0, ao = [.012, .03, .06], bones = null, smooth = .012, add = null, ret = 0 }) {
  const nx = Math.ceil((hi[0] - lo[0]) / res) + 1, ny = Math.ceil((hi[1] - lo[1]) / res) + 1, nz = Math.ceil((hi[2] - lo[2]) / res) + 1;
  const order = prims, sd = (x, y, z) => { let d = 9; for (const p of order) { const q = hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R * 1.02; if (q > d + .06 && q > .06) continue; let e = p.f(x, y, z); if (p.w) e += p.w * wrinkle * (sin(y * 95 + 9 * vn(x * 16, y * 13, z * 16)) * vn(x * 9, y * 9, z * 9 + 5)); const k = p.k ?? smooth; if (k > 0) { const h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * .25; } else d = min(d, e); } return d; };
  const G = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
  // coarse skip: blocks of 4 far from the surface stay at a constant
  for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) {
    const d0 = sd(lo[0] + (i + 1.5) * res, lo[1] + (j + 1.5) * res, lo[2] + (k + 1.5) * res), far = abs(d0) > res * 4.2 + .012;
    for (let c = k; c < min(k + 4, nz); c++) for (let b = j; b < min(j + 4, ny); b++) for (let a = i; a < min(i + 4, nx); a++) G[I(a, b, c)] = far ? d0 : sd(lo[0] + a * res, lo[1] + b * res, lo[2] + c * res);
  }
  const id = new Int32Array(G.length).fill(-1), P = [], F = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0; const v = []; let m = 0; for (let q = 0; q < 8; q++) { const g = G[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; v.push(g); if (g < 0) m |= 1 << q; } if (!m || m === 255) continue;
    for (const [a, b] of [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]]) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, t); sy += mix(a >> 1 & 1, b >> 1 & 1, t); sz += mix(a >> 2, b >> 2, t); n++; }
    id[I(i, j, k)] = P.length; P.push([lo[0] + (i + sx / n) * res, lo[1] + (j + sy / n) * res, lo[2] + (k + sz / n) * res]);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = G[I(i, j, k)] < 0; const quad = (p, q, r, s, f) => { p = id[p]; q = id[q]; r = id[r]; s = id[s]; if (min(p, q, r, s) < 0) return; f ? F.push(p, q, r, p, r, s) : F.push(p, r, q, p, s, r); };
    if (a !== G[I(i + 1, j, k)] < 0) quad(I(i, j - 1, k - 1), I(i, j, k - 1), I(i, j, k), I(i, j - 1, k), a);
    if (a !== G[I(i, j + 1, k)] < 0) quad(I(i - 1, j, k - 1), I(i - 1, j, k), I(i, j, k), I(i, j, k - 1), a);
    if (a !== G[I(i, j, k + 1)] < 0) quad(I(i - 1, j - 1, k), I(i, j - 1, k), I(i, j, k), I(i - 1, j, k), a); }
  const N = P.length, pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), colr = new Uint8Array(N * 4), si = new Uint8Array(N * 4), sw = new Uint8Array(N * 4), e = res * .5;
  P.forEach((p, i) => {
    let [x, y, z] = p, g = [sd(x + e, y, z) - sd(x - e, y, z), sd(x, y + e, z) - sd(x, y - e, z), sd(x, y, z + e) - sd(x, y, z - e)], L = hypot(...g) || 1; g = g.map(v => v / L);
    const d = sd(x, y, z); if (abs(d) < res) { x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; } pos.set([x, y, z], i * 3); nor.set(g.map(v => Math.round(v * 127)), i * 4);
    let o = 1; ao.forEach((h, q) => { o -= max(0, h - sd(x + g[0] * h, y + g[1] * h, z + g[2] * h)) / h * [.38, .34, .3][q]; }); o = cl(o, .12);
    let best = 9, bp = null; const bw = {}; for (const q of order) { const v = q.f(x, y, z) - (q.over || 0); if (v < best) { best = v; bp = q; } if (bones) bw[q.b] = min(bw[q.b] ?? 9, q.f(x, y, z)); }
    let c = bp.col(x, y, z); const grime = .82 + .3 * fbm(x * 30, y * 30, z * 30) - .25 * (bp.dust || 0) * exp(-max(0, y) / .25);
    colr.set([...c.map(v => Math.round(cl(v * grime * (.25 + .75 * o)) * 255)), Math.round((bp.rough ?? .9) * 255)], i * 4);
    if (bones) { const m = min(...Object.values(bw)); let W = Object.entries(bw).map(([b, v]) => [+b, exp(-(v - m) / .016)]).filter(w => w[1] > .02).sort((a, b) => b[1] - a[1]).slice(0, 4); if (bp.solid) W = [[bp.b, 1]]; const S = W.reduce((s, w) => s + w[1], 0); let left = 255; W.forEach((w, q) => { const u = q === W.length - 1 ? left : Math.round(w[1] / S * 255); left -= u; si[i * 4 + q] = w[0]; sw[i * 4 + q] = u; }); }
  });
  const M = { pos, nor, colr, si, sw, F }; return ret ? M : write(name, add ? [M, add] : [M], bones);
}
function write(name, Ms, bones) { // several meshes into one file
  const N = Ms.reduce((n, m) => n + m.pos.length / 3, 0), F = [], cat = k => Buffer.concat(Ms.map(m => Buffer.from(m[k].buffer))); let o = 0; for (const m of Ms) { for (const f of m.F) F.push(f + o); o += m.pos.length / 3; }
  const idx = N > 65535 ? new Uint32Array(F) : new Uint16Array(F), parts = [...['pos', 'nor', 'colr', ...(bones ? ['si', 'sw'] : [])].map(cat), Buffer.from(idx.buffer)].map(b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]));
  const head = Buffer.alloc(16); head.writeUInt32LE(N, 0); head.writeUInt32LE(F.length, 4); head.writeUInt32LE(bones ? 1 : 0, 8); head.writeUInt32LE(N > 65535 ? 1 : 0, 12);
  fs.writeFileSync(`${out}/${name}.bin`, Buffer.concat([head, ...parts])); console.log(name, N, 'verts', F.length / 3, 'tris');
}

// ---------- soldiers. Bones: 0 hips 1 spine 2 chest 3 head 4 armL 5 foreL 6 handL 7 armR 8 foreR 9 handR 10 thighL 11 shinL 12 footL 13 thighR 14 shinR 15 footR
export const J = { hips: [0, .98, 0], spine: [0, 1.10, .005], chest: [0, 1.28, .01], head: [0, 1.53, 0], sh: [.185, 1.445, .01], el: [.315, 1.195, .015], wr: [.43, .965, -.01], hip: [.095, .945, 0], kn: [.112, .515, -.012], an: [.122, .095, .02] };
function soldier(kind) {
  const P = {
    grunt: { cam: [[.36, .31, .22], [.25, .21, .14], [.46, .40, .29], [.17, .15, .11]], vest: [.20, .19, .14], helm: [.27, .24, .17], glove: [.10, .09, .08], boot: [.17, .12, .08], mask: [.12, .11, .10] },
    rusher: { cam: [[.20, .20, .21], [.14, .14, .15], [.27, .27, .28], [.10, .10, .11]], vest: [.11, .11, .11], helm: [.10, .10, .11], glove: [.07, .07, .07], boot: [.07, .065, .06], mask: [.35, .08, .06] },
    heavy: { cam: [[.17, .20, .14], [.12, .14, .09], [.25, .26, .18], [.09, .10, .07]], vest: [.115, .13, .09], helm: [.13, .145, .10], glove: [.08, .08, .07], boot: [.09, .08, .06], mask: [.07, .07, .07] } }[kind];
  const fat = kind === 'heavy' ? 1 : 0, C = camo(P.cam), cloth = { col: C, w: 1, rough: .95 }, V = { col: (x, y, z) => { const w = (abs((y * 40) % 1) < .28) ? .86 : 1; return P.vest.map(v => v * w); }, rough: .88 }, H = { col: flat(P.helm), rough: .7 }, dark = flat([.05, .05, .052]), S = [], add = p => S.push(p);
  // torso
  add(ell([0, .965, .008], [.158, .115, .118], { ...cloth, b: 0 })); add(box([0, 1.13, .01], [.142, .13, .098], .07, { ...cloth, b: 1, k: .05 })); add(box([0, 1.34, .012], [.175, .14, .108], .085, { ...cloth, b: 2, k: .05 })); add(cap([-.13, 1.44, .012], [.13, 1.44, .012], .062, .062, { ...cloth, b: 2, k: .05 })); add(cap([0, 1.44, .012], [0, 1.56, -.008], .062, .055, { col: flat(P.mask), b: 2, k: .03, rough: .95 }));
  for (const s of [-1, 1]) {
    const L = s < 0, a = L ? 4 : 7, t = L ? 10 : 13, m = v => [v[0] * s, v[1], v[2]];
    add(cap(m(J.sh), m(J.el), .064, .049, { ...cloth, b: a, k: .035 })); add(cap(m(J.el), m([.418, .99, -.008]), .049, .037, { ...cloth, b: a + 1, k: .03 })); add(cap(m([.405, 1.015, -.006]), m([.418, .988, -.008]), .041, .041, { ...cloth, b: a + 1, k: .004 }));
    add(box(m([.332, 1.19, .045]), [.036, .045, .022], .02, { col: dark, b: a + 1, k: .004, rough: .6, solid: 1 })); // elbow pad
    add(ell(m([.452, .915, -.012]), [.030, .052, .040], { col: flat(P.glove), b: a + 2, k: .02 })); add(cap(m([.455, .885, -.03]), m([.44, .845, -.045]), .021, .016, { col: flat(P.glove), b: a + 2, k: .016 })); add(cap(m([.455, .88, .005]), m([.442, .842, -.005]), .021, .015, { col: flat(P.glove), b: a + 2, k: .016 })); add(cap(m([.43, .92, -.045]), m([.41, .878, -.066]), .015, .011, { col: flat(P.glove), b: a + 2, k: .014 }));
    // legs: baggy trousers bloused over the boot
    add(cap(m(J.hip), m(J.kn), .098, .066, { ...cloth, b: t, k: .045 })); add(cap(m([.112, .53, -.008]), m([.119, .24, .016]), .067, .062, { ...cloth, b: t + 1, k: .035 })); add(ell(m([.119, .235, .016]), [.066, .045, .069], { ...cloth, b: t + 1, k: .02 })); add(box(m([.176, .74, .0]), [.026, .075, .055], .018, { ...cloth, b: t, k: .008 }));
    add(box(m([.113, .505, -.066]), [.05, .066, .024], .023, { col: dark, b: t + 1, k: .003, rough: .55, solid: 1 })); add(cap(m([.12, .22, .02]), m([.122, .08, .025]), .048, .046, { col: flat(P.boot), b: t + 1, k: .01, dust: 1, rough: .75 }));
    add(cap(m([.122, .058, .045]), m([.127, .046, -.125]), .046, .041, { col: flat(P.boot), b: t + 2, k: .03, dust: 1, rough: .75 })); add(box(m([.124, .014, -.045]), [.047, .015, .133], .012, { col: dark, b: t + 2, k: .004, dust: 1, over: .002 }));
    // webbing over the shoulders, ear cups, knee straps
    add(box(m([.112, 1.488, .01]), [.032, .022, .10], .014, { ...V, b: 2, k: .006, solid: 1 })); add(box(m([.103, 1.625, .012]), [.022, .042, .034], .017, { col: dark, b: 3, k: .004, rough: .6, solid: 1 }));
    if (fat) { add(ell(m([.225, 1.445, .01]), [.085, .092, .092], { ...V, b: a, k: .006 }, (x, y) => -y - .055)); add(box(m([.13, .74, -.075]), [.075, .13, .03], .025, { ...V, b: t, k: .005, solid: 1 })); add(box(m([.117, .35, -.05]), [.055, .12, .03], .025, { ...V, b: t + 1, k: .005, solid: 1 })); }
  }
  add(box([0, 1.035, .005], [.166, .025, .128], .022, { col: flat(P.vest.map(v => v * .7)), b: 0, k: .004, solid: 1 }));
  // plate carrier with pouches, admin panel, radio, pack
  const vt = .022 + fat * .022; add(box([0, 1.31, -.098 - fat * .012], [.142, .158, vt + .006], .02, { ...V, b: 2, k: .005, solid: 1 })); add(box([0, 1.31, .122], [.142, .165, vt + .004], .02, { ...V, b: 2, k: .005, solid: 1 })); add(box([0, 1.24, .012], [.186, .07, .10], .03, { ...V, b: 2, k: .006, solid: 1 }));
  for (const x of [-.09, -.03, .03, .09]) add(box([x, 1.205, -.15 - fat * .03], [.0265, .068, .021], .008, { ...V, b: 2, k: .002, solid: 1 })); for (const x of [-.09, -.03, .03, .09]) add(box([x, 1.255, -.155 - fat * .03], [.0275, .02, .022], .006, { col: flat(P.vest.map(v => v * .75)), b: 2, k: 0, solid: 1 }));
  add(box([-.045, 1.40, -.135 - fat * .03], [.058, .032, .014], .008, { ...V, b: 2, k: .002, solid: 1 })); add(box([.095, 1.395, -.14 - fat * .02], [.024, .05, .018], .008, { col: dark, b: 2, k: .002, solid: 1 })); add(cap([.112, 1.42, -.14], [.118, 1.56, -.10], .0055, .0045, { col: dark, b: 2, k: 0, solid: 1 }));
  if (kind !== 'rusher') { add(box([0, 1.33, .205], [.125, .145, .062], .035, { ...V, b: 2, k: .006, solid: 1 })); add(box([0, 1.29, .275], [.085, .075, .022], .016, { ...V, b: 2, k: .003, solid: 1 })); }
  add(box([.19, .93, -.01], [.022, .062, .045], .014, { col: dark, b: 0, k: .003, solid: 1 })); add(box([-.182, 1.0, .03], [.026, .055, .05], .014, { ...V, b: 0, k: .003, solid: 1 }));
  // head: balaclava, goggles, helmet with rail and night-vision mount
  add(ell([0, 1.635, -.012], [.079, .112, .096], { col: flat(P.mask), b: 3, k: .03, rough: .95 })); add(cap([0, 1.572, -.066], [0, 1.592, -.080], .036, .03, { col: flat(P.mask), b: 3, k: .03 })); add(cap([-.0, 1.632, -.102], [0, 1.612, -.114], .011, .013, { col: flat(P.mask), b: 3, k: .02 }));
  add(box([0, 1.658, -.09], [.069, .029, .024], .018, { col: dark, b: 3, k: .004, rough: .4, solid: 1 })); add(box([0, 1.658, -.107], [.059, .021, .012], .011, { col: () => [.16, .09, .035], b: 3, k: 0, rough: .08, solid: 1, over: .003 }));
  if (fat) { add(box([0, 1.628, -.125], [.082, .075, .012], .011, { col: flat([.09, .10, .075]), b: 3, k: .002, rough: .35, solid: 1 }, -.12)); }
  add(ell([0, 1.678, .004], [.112, .118, .136], { ...H, b: 3, k: .002, solid: 1 }, (x, y, z) => -(y + .008 + (z > .02 ? .035 * cl((z - .02) / .05) : 0)))); add(box([0, 1.735, -.127], [.021, .023, .012], .005, { col: dark, b: 3, k: .003, solid: 1 }));
  for (const s of [-1, 1]) add(box([s * .110, 1.690, .01], [.006, .010, .055], .004, { col: dark, b: 3, k: .002, solid: 1 })); if (kind === 'grunt') add(box([0, 1.72, .128], [.035, .022, .014], .008, { ...V, b: 3, k: .002, solid: 1 }));
  const o = { lo: [-.52, -.02, -.24], hi: [.52, 1.84, .34], wrinkle: .0085, bones: 1, smooth: .02 };
  mesh(kind, S, { ...o, res: .0165 }); mesh(kind + '_lo', S, { ...o, res: .031 });
}
// ---------- people of the open world: no plate carriers, faces kept behind scarves, masks and goggles
function person(kind) {
  const P = { settler: { cam: [[.42, .33, .24], [.36, .28, .20], [.46, .37, .28], [.30, .23, .17]], leg: [[.24, .26, .30], [.20, .22, .26], [.28, .30, .34], [.17, .18, .21]], skin: [.56, .40, .30], boot: [.20, .14, .09] },
    keeper: { cam: [[.27, .28, .22], [.23, .24, .19], [.31, .32, .26], [.18, .19, .15]], leg: [[.30, .24, .18], [.26, .21, .16], [.34, .28, .21], [.22, .17, .13]], skin: [.60, .42, .32], boot: [.17, .11, .07] },
    trader: { cam: [[.30, .16, .12], [.26, .14, .10], [.34, .19, .14], [.20, .10, .08]], leg: [[.20, .18, .15], [.17, .15, .12], [.24, .21, .18], [.13, .12, .10]], skin: [.50, .36, .27], boot: [.12, .09, .07] },
    raider: { cam: [[.17, .15, .13], [.13, .115, .10], [.22, .19, .16], [.09, .08, .075]], leg: [[.27, .23, .17], [.22, .18, .13], [.33, .28, .20], [.15, .12, .09]], skin: [.55, .39, .30], boot: [.10, .08, .065] },
    feral: { cam: [[.47, .37, .31], [.40, .28, .24], [.52, .44, .37], [.33, .18, .15]], leg: [[.26, .24, .21], [.20, .18, .15], [.31, .29, .25], [.14, .12, .10]], skin: [.47, .37, .31], boot: [.42, .32, .27] } }[kind];
  const F = kind === 'feral', T = kind === 'trader', Q = kind === 'raider', SK = camo(P.cam, 22), S = [], add = p => S.push(p), top = { col: camo(P.cam, F ? 20 : 11), w: F ? .25 : 1, rough: F ? .7 : .95 }, leg = { col: camo(P.leg, 11), w: 1.2, rough: .95 }, skin = { col: F ? SK : flat(P.skin), rough: .62 }, dark = flat([.06, .055, .05]), strap = { col: flat([.20, .13, .08]), rough: .7 }, th = F ? .74 : 1;
  add(ell([0, .965, .008], [.152 * th + .01, .11, .112], { ...leg, b: 0 })); add(box([0, 1.13, .01], [.138 * th, .13, .092 * th], .07, { ...top, b: 1, k: .05 })); add(box([0, 1.34, .012], [.168 * (F ? .9 : 1), .14, .102 * th], .08, { ...top, b: 2, k: .05 })); add(cap([-.13, 1.44, .012], [.13, 1.44, .012], .058 * th, .058 * th, { ...top, b: 2, k: .05 })); add(cap([0, 1.44, .012], [0, 1.56, -.008], F ? .043 : .056, F ? .042 : .052, { ...skin, b: 2, k: .03 }));
  if (F) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) add(cap([s * .03, 1.39 - i * .042, -.088], [s * .125, 1.375 - i * .045, -.045], .0085, .0065, { ...skin, b: 2, k: .016 }));
  for (const s of [-1, 1]) { const a = s < 0 ? 4 : 7, t = s < 0 ? 10 : 13, m = v => [v[0] * s, v[1], v[2]], bare = Q || F, sl = bare ? { ...skin } : top;
    add(cap(m(J.sh), m(J.el), F ? .046 : .062, F ? .033 : .048, { ...(Q ? skin : sl), b: a, k: .035 })); add(cap(m(J.el), m([.418, .99, -.008]), F ? .036 : .046, F ? .024 : .036, { ...sl, b: a + 1, k: .03 })); if (Q) { add(cap(m([.37, 1.09, .004]), m([.415, .995, -.007]), .042, .041, { ...strap, b: a + 1, k: .004 })); if (s > 0) { add(ell(m([.215, 1.45, .01]), [.085, .082, .09], { col: () => [.30, .27, .24], b: a, k: .004, rough: .45 }, (x, y) => -y - .045)); add(cap(m([.24, 1.50, .01]), m([.27, 1.58, .01]), .012, .002, { col: flat([.35, .33, .3]), b: a, k: .004, rough: .4 })); } }
    const hc = F ? skin : { col: T || Q ? dark : flat([.30, .21, .13]) }; add(ell(m([.452, .915, -.012]), F ? [.024, .05, .034] : [.029, .05, .038], { ...hc, b: a + 2, k: .02 })); for (const [z, l] of [[-.034, .85], [-.012, .838], [.010, .85]]) add(cap(m([.455, .885, z]), m([.444, l - (F ? .045 : 0), z - .012]), F ? .011 : .016, F ? .004 : .012, { ...hc, b: a + 2, k: .012 }));
    add(cap(m(J.hip), m(J.kn), F ? .074 : .094, F ? .048 : .064, { ...leg, b: t, k: .045 })); add(cap(m([.112, .53, -.008]), m([.119, F ? .30 : .2, .016]), F ? .05 : .064, F ? .053 : .058, { ...leg, b: t + 1, k: .035 })); add(cap(m([.12, .3, .02]), m([.122, .08, .025]), F ? .036 : .047, F ? .033 : .045, { ...(F ? skin : { col: flat(P.boot) }), b: t + 1, k: .01, dust: 1, rough: .75 })); add(cap(m([.122, F ? .045 : .058, .045]), m([.127, F ? .032 : .046, -.125]), F ? .036 : .045, F ? .026 : .040, { ...(F ? skin : { col: flat(P.boot) }), b: t + 2, k: .03, dust: 1, rough: .75 })); if (!F) add(box(m([.124, .014, -.045]), [.046, .015, .13], .012, { col: dark, b: t + 2, k: .004, dust: 1, over: .002 }));
    if (T) { add(cap(m([.11, .93, .012]), m([.135, .56, .014]), .118, .128, { ...top, b: t, k: .05 })); } if (Q) add(box(m([.113, .505, -.058]), [.05, .066, .022], .02, { ...strap, b: t + 1, k: .004, solid: 1 })); if (kind === 'settler') add(box(m([.10, 1.05, -.098]), [.05, .05, .018], .012, { ...top, b: 1, k: .006 })); }
  if (!F) { add(box([0, 1.02, .005], [.155, .022, .118], .02, { ...strap, b: 0, k: .004, solid: 1 })); add(box([0, 1.02, -.118], [.026, .02, .006], .005, { col: flat([.5, .42, .25]), b: 0, k: 0, rough: .3, solid: 1 })); }
  if (kind === 'settler') { add(cap([-.05, 1.09, .01], [.05, 1.09, .01], .142, .142, { ...top, b: 1, k: .05 })); add(box([.0, 1.33, .165], [.13, .17, .075], .05, { col: camo([[.23, .24, .17], [.19, .2, .14], [.27, .28, .2], [.15, .15, .11]]), b: 2, k: .006, w: 1 })); add(cap([-.12, 1.515, .19], [.12, 1.515, .19], .05, .05, { col: flat([.42, .36, .28]), b: 2, k: .004, w: 1 })); for (const s of [-1, 1]) add(box([s * .105, 1.36, -.012], [.022, .15, .108], .012, { ...strap, b: 2, k: .003, solid: 1 })); }
  if (Q) { for (const v of [0, .05]) add(cap([-.15, 1.46 - v, -.075], [.14, 1.08 - v, -.098], .017, .017, { ...strap, b: 2, k: .004, solid: 1 })); for (let i = 0; i < 8; i++) add(cap([-.13 + i * .035, 1.425 - i * .046, -.105], [-.115 + i * .035, 1.45 - i * .046, -.105], .0085, .0085, { col: flat([.62, .45, .2]), b: 2, k: 0, rough: .35, solid: 1 })); }
  if (T) { add(box([0, 1.30, -.09], [.02, .20, .02], .012, { ...strap, b: 2, k: .006 })); add(box([-.2, .95, -.02], [.03, .07, .06], .018, { ...strap, b: 0, k: .003, solid: 1 })); }
  // heads
  add(ell([0, 1.635, -.010], F ? [.073, .110, .092] : [.077, .110, .094], { ...skin, b: 3, k: .03 })); add(cap([0, 1.575, -.058], [0, 1.588, -.078], .036, .028, { ...skin, b: 3, k: .03 })); add(cap([0, 1.65, -.10], [0, 1.618, -.112], F ? .007 : .010, F ? .008 : .014, { ...skin, b: 3, k: .018 })); for (const s of [-1, 1]) add(ell([s * .078, 1.635, .0], [.010, .026, .018], { ...skin, b: 3, k: .01 }));
  if (F) { for (const s of [-1, 1]) add(ell([s * .030, 1.652, -.0925], [.017, .012, .013], { col: () => [.03, .015, .012], b: 3, k: 0, rough: .2, over: .004 })); add(ell([0, 1.584, -.100], [.026, .016, .014], { col: () => [.10, .02, .018], b: 3, k: .004, rough: .3, over: .004 })); for (let i = 0; i < 9; i++) { const a = i * .7 + .4; add(cap([.055 * sin(a), 1.72, .02 + .055 * cos(a)], [.09 * sin(a), 1.60 + .03 * sin(i * 3), .05 + .075 * cos(a)], .010, .004, { col: flat([.16, .13, .11]), b: 3, k: .008 })); } }
  const town = !F && !Q, K = kind === 'keeper'; if (town) { // open faces: eyes, brows, lips, then hair and hats
    const hair = K ? [.20, .11, .06] : T ? [.40, .37, .33] : [.12, .08, .055], hc = { col: (x, y, z) => { const n = .75 + .5 * vn(x * 160, y * 22, z * 160); return hair.map(v => v * n); }, b: 3, rough: .7 }, lash = { col: flat(P.skin.map(v => v * .45)), b: 3, k: .002, rough: .6 };
    for (const s of [-1, 1]) { add(ell([s * .031, 1.652, -.0855], [.0150, .0085, .0115], { col: (x, y) => hypot(x - s * .031, y - 1.652) < .0062 ? [.10, .07, .05] : [.80, .77, .72], b: 3, k: 0, rough: .15, over: .002, solid: 1 })); add(cap([s * .017, 1.6605, -.0905], [s * .046, 1.6595, -.0815], .0042, .0038, lash)); add(cap([s * .014, 1.675, -.0945], [s * .047, 1.677, -.080], K ? .0036 : .0052, .003, { ...hc, k: .003 })); add(ell([s * .043, 1.615, -.062], [.024, .022, .022], { ...skin, b: 3, k: .02 })); }
    add(cap([-.017, 1.590, -.0985], [.017, 1.590, -.0985], .0062, .0062, { col: flat(K ? [.55, .25, .22] : P.skin.map((v, i) => v * [.86, .66, .64][i])), b: 3, k: .003, rough: .5 }));
    add(ell([0, 1.655, .010], [.087, K ? .108 : .102, .098], { ...hc, k: .004 }, (x, y, z) => -(y - min(.05, max(K ? -.085 : -.045, .046 - 1.25 * (z + .078)))) * .6));
    if (K) { add(ell([0, 1.685, .125], [.040, .038, .036], { ...hc, k: .012 })); add(cap([-.05, 1.49, .0], [.05, 1.49, .0], .066, .066, { ...top, b: 2, k: .02 })); }
    if (T) { for (const s of [-1, 1]) add(cap([s * .006, 1.606, -.106], [s * .040, 1.588, -.086], .0095, .005, { ...hc, k: .004 })); add(ell([0, 1.556, -.070], [.046, .042, .036], { ...hc, k: .012 })); add(ell([0, 1.722, .0], [.205, .014, .215], { ...strap, b: 3, k: .004, solid: 1 })); add(ell([0, 1.755, .002], [.094, .075, .110], { ...strap, b: 3, k: .015, solid: 1 })); add(ell([0, 1.732, .002], [.0985, .014, .115], { col: dark, b: 3, k: .002, solid: 1, over: .001 })); }
    if (kind === 'settler') { add(cap([-.045, 1.50, .0], [.045, 1.50, .0], .070, .070, { col: camo([[.45, .14, .10], [.39, .12, .09], [.50, .18, .13], [.33, .09, .07]], 18), b: 2, k: .01, w: 1.2 })); add(ell([0, 1.565, -.062], [.047, .036, .038], { ...hc, k: .012 })); add(ell([0, 1.690, .004], [.093, .096, .108], { col: flat([.24, .27, .30]), b: 3, k: .003, w: .5 }, (x, y) => -(y - .006))); add(cap([-.052, 1.700, -.016], [.052, 1.700, -.016], .046, .046, { col: flat([.20, .23, .26]), b: 3, k: .008 }, )); S.pop(); } }
  if (Q) { add(ell([0, 1.628, -.026], [.080, .102, .092], { col: (x, y, z) => { const e = hypot((abs(x) - .031) / .017, (y - 1.655) / .012); if (e < 1) return [.03, .03, .03]; if (y < 1.605 && abs((x * 60) % 1) < .35 && abs(x) < .04) return [.05, .05, .05]; return x > .02 && y > 1.61 ? [.42, .09, .06] : [.62, .58, .50]; }, b: 3, k: .003, rough: .4, solid: 1, over: .001 }, (x, y, z) => z + .012)); for (let i = 0; i < 9; i++) { const a = -.95 + i * .24; add(cap([0, 1.635 + .10 * cos(a), .0 + .085 * sin(a)], [0, 1.635 + .185 * cos(a), .012 + .15 * sin(a)], .015, .007, { col: flat([.36, .10, .07]), b: 3, k: .012 })); } }
  const o = { lo: [-.52, -.02, -.26], hi: [.52, 1.92, .34], wrinkle: .0085, bones: 1, smooth: .02 }; if (town) mesh(kind, S.filter(p => p.b !== 3), { ...o, res: .0155, add: mesh('', S.filter(p => p.b === 3), { ...o, lo: [-.23, 1.47, -.24], hi: [.23, 1.87, .24], res: T ? .0066 : .0056, ret: 1, ao: [.006, .014, .03] }) }); else mesh(kind, S, { ...o, res: .0155 }); mesh(kind + '_lo', S, { ...o, res: .03 });
}
// ---------- first-person arms
const GL = [.21, .20, .165], GD = [.075, .073, .07], SL = camo([[.27, .26, .19], [.19, .18, .125], [.36, .33, .25], [.12, .115, .085]], 24);
const glove = { col: flat(GL), rough: .9 }, pad = { col: flat(GD), rough: .55 }, slv = { col: SL, rough: .95, w: 1 };
const chain = (S, pts, r0, r1, o) => { for (let i = 0; i + 1 < pts.length; i++) { const t = i / (pts.length - 1), u = (i + 1) / (pts.length - 1); S.push(cap(pts[i], pts[i + 1], mix(r0, r1, t), mix(r0, r1, u), { ...glove, k: i ? .005 : .012, ...o })); } };
function arm(S, wr, el) { // wrist to elbow, cuff and rolled fabric
  const q = t => wr.map((v, i) => mix(v, el[i], t)); S.push(cap(q(-.02), q(.2), .0265, .031, { ...glove, k: .03 })); S.push(cap(q(.10), q(.145), .0345, .0350, { ...pad, k: .003 })); S.push(cap(q(.2), q(1), .040, .058, { ...slv, k: .004 })); S.push(cap(q(.19), q(.215), .0425, .0435, { ...slv, k: .008 }));
}
const knuckle = (S, p, r = .0105) => S.push(ell(p, [r, r * .8, r], { ...pad, k: .003, over: .001 }));
function hand(name) {
  const S = [];
  if (name === 'handR') { // fist on a pistol grip: grip axis is y, at the origin; finger on the trigger at (0,.02,-.062)
    S.push(box([.029, -.018, .010], [.0125, .040, .030], .012, glove)); S.push(cap([.022, .008, .030], [.002, .004, .037], .016, .014, { ...glove, k: .016 })); S.push(cap([.026, -.05, .02], [.012, -.052, .034], .014, .013, { ...glove, k: .016 }));
    [[-.010, 0], [-.030, .0005], [-.049, .003]].forEach(([y, d], i) => { const r = .0103 - i * .0006; chain(S, [[.031, y, -.012], [.026 - d, y - .002, -.036 + d], [.002, y - .003, -.043 + d], [-.021, y - .001, -.035 + d], [-.0255, y, -.012]], r, r - .0012, {}); knuckle(S, [.036, y, -.022]); });
    chain(S, [[.031, .012, -.012], [.030, .018, -.042], [.020, .021, -.064], [.004, .020, -.070]], .0102, .0085, {}); knuckle(S, [.038, .015, -.024]); chain(S, [[.010, .006, .036], [-.014, .012, .030], [-.0275, .016, .008], [-.0285, .017, -.016]], .0142, .0100, {});
    S.push(box([.041, -.016, .006], [.0035, .028, .020], .003, { ...pad, k: .003 })); arm(S, [.030, -.040, .048], [.085, -.165, .325]);
    mesh(name, S, { lo: [-.05, -.24, -.095], hi: [.16, .05, .41], res: .0043, wrinkle: .012, ao: [.004, .010, .022], smooth: .008 });
  } else if (name === 'handL') { // palm under a handguard whose axis is z, about 22 mm in radius
    S.push(box([-.006, -.0355, .006], [.026, .0125, .042], .012, glove)); S.push(cap([-.02, -.036, .03], [-.03, -.026, .02], .015, .014, { ...glove, k: .016 }));
    [-.034, -.0125, .009, .029].forEach((z, i) => { const r = .0102 - (i === 3 ? .001 : 0), d = i === 3 ? .002 : 0; chain(S, [[.014, -.039, z], [.031 - d, -.026, z - .003], [.0365 - d, -.004, z - .005], [.032 - d, .016, z - .005], [.026, .0225, z - .004]], r, r - .0018, {}); knuckle(S, [.030, -.0385, z - .002], .0100); });
    chain(S, [[-.022, -.036, .024], [-.034, -.020, .004], [-.0365, .000, -.016], [-.0335, .013, -.028]], .0142, .0098, {}); S.push(box([.0, -.0485, .002], [.020, .0035, .028], .003, { ...pad, k: .003 })); arm(S, [-.016, -.049, .058], [-.120, -.190, .315]);
    mesh(name, S, { lo: [-.21, -.27, -.065], hi: [.06, .05, .40], res: .0043, wrinkle: .012, ao: [.004, .010, .022], smooth: .008 });
  } else { // left hand wrapped round the right one on a pistol
    S.push(box([-.037, -.020, .012], [.0115, .038, .028], .011, glove)); [-.004, -.024, -.043, -.060].forEach((y, i) => { const r = .0102 - i * .0005; chain(S, [[-.040, y, -.010], [-.037, y - .003, -.038], [-.012, y - .005, -.060], [.018, y - .005, -.058], [.037, y - .003, -.044]], r, r - .0014, {}); knuckle(S, [-.045, y, -.024]); });
    chain(S, [[-.036, .006, .028], [-.040, .020, .006], [-.034, .026, -.022], [-.030, .027, -.040]], .0142, .0098, {}); arm(S, [-.044, -.040, .046], [-.170, -.165, .285]);
    mesh(name, S, { lo: [-.26, -.24, -.08], hi: [.06, .05, .37], res: .0043, wrinkle: .012, ao: [.004, .010, .022], smooth: .008 });
  }
}
for (const n of ['handR', 'handL', 'handP']) if (!only.length || only.includes(n)) hand(n);
for (const n of ['grunt', 'rusher', 'heavy']) if (!only.length || only.includes(n)) soldier(n);
for (const n of ['settler', 'keeper', 'trader', 'raider', 'feral']) if (!only.length || only.includes(n)) person(n);
