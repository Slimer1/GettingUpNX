// Two flat faces that lie in the same plane fight over which is in front, and flicker. This finds them and moves the smaller one out a hair.
const plane = (P, i) => { const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2]; const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z); return l < 1e-9 ? null : [x / l, y / l, z / l, l / 2]; };
export function faces(b) { // runs of triangles, laid down together, that share a plane
  if (b._f && b._n === b.P.length) return b._f; const { P, N, K, X } = b, out = []; let f = null;
  for (let i = 0; i < P.length; i += 9) { let q = plane(P, i); if (!q) { f = null; continue; } if (q[0] * N[i] + q[1] * N[i + 1] + q[2] * N[i + 2] < 0) q = [-q[0], -q[1], -q[2], q[3]]; const d = q[0] * P[i] + q[1] * P[i + 1] + q[2] * P[i + 2];
    if (f && q[0] * f.n[0] + q[1] * f.n[1] + q[2] * f.n[2] > .99999 && Math.abs(d - f.d) < 1e-5 && K[i] === K[f.i] && K[i + 1] === K[f.i + 1]) { f.c += 9; f.area += q[3]; }
    else out.push(f = { n: q, d, i, c: 9, area: q[3], P, col: [K[i], K[i + 1], K[i + 2], X[i / 3]] }); }
  b._f = out; b._n = P.length; return out; }
const key = (n, d, t) => (((Math.round(n[0] * 60 + .11) + 64) * 131 + Math.round(n[1] * 60 + .11) + 64) * 131 + Math.round(n[2] * 60 + .11) + 64) * 1048576 + Math.floor(d / t) % 524288;
function flatten(f) { // its corners in the plane, once
  if (f.q) return f.q; const n = f.n, a = Math.abs(n[1]) > .7 ? [1, 0, 0] : [0, 1, 0], k = a[0] * n[0] + a[1] * n[1] + a[2] * n[2], u = [a[0] - k * n[0], a[1] - k * n[1], a[2] - k * n[2]], l = Math.hypot(...u); u[0] /= l; u[1] /= l; u[2] /= l; const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const pts = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = f.i; i < f.i + f.c; i += 3) { const x = f.P[i] * u[0] + f.P[i + 1] * u[1] + f.P[i + 2] * u[2], y = f.P[i] * v[0] + f.P[i + 1] * v[1] + f.P[i + 2] * v[2]; pts.push(x, y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return f.q = { pts, x0, x1, y0, y1, u, v }; }
let E = .004; // how wide a sliver has to be to count
function apart(p, q) { // is there a line between two convex shapes?
  for (const s of [p, q]) for (let i = 0; i < s.length; i += 6) for (let j = 0; j < 3; j++) { const a = i + j * 2, c = i + (j + 1) % 3 * 2, nx = s[c + 1] - s[a + 1], ny = s[a] - s[c], l = Math.hypot(nx, ny); if (l < 1e-6) continue; let p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9; for (let k = 0; k < p.length; k += 2) { const t = (p[k] * nx + p[k + 1] * ny) / l; if (t < p0) p0 = t; if (t > p1) p1 = t; } for (let k = 0; k < q.length; k += 2) { const t = (q[k] * nx + q[k + 1] * ny) / l; if (t < q0) q0 = t; if (t > q1) q1 = t; } if (Math.min(p1, q1) - Math.max(p0, q0) < E) return true; }
  return false; }
export function overlap(f, g) { const a = flatten(f), b = flatten(g); if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) < E || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < E) return false; return !apart(a.pts, b.pts); }
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]) < .003;
export function settle(b, tol = .0012, lift = .002) {
  E = .002; const fs = faces(b).slice().sort((p, q) => q.area - p.area || p.i - q.i), bins = new Map(); let moved = 0;
  const hit = (f, d) => { for (let k = -1; k <= 1; k++) { const l = bins.get(key(f.n, d + k * tol, tol)); if (l) for (const g of l) if (g !== f && Math.abs(g.d - d) < tol && !same(f.col, g.col) && f.n[0] * g.n[0] + f.n[1] * g.n[1] + f.n[2] * g.n[2] > .9998 && overlap(f, g)) return g; } };
  for (const f of fs) { let d = f.d, g, n = 0; while (n++ < 8 && (g = hit(f, d))) d = g.d + lift; if (d !== f.d) { const m = d - f.d, P = b.P; for (let i = f.i; i < f.i + f.c; i += 3) { P[i] += f.n[0] * m; P[i + 1] += f.n[1] * m; P[i + 2] += f.n[2] * m; } f.d = d; f.q = null; moved++; } const k = key(f.n, d, tol); let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(f); }
  // pictures hang clear of whatever is behind them
  for (const p of b.pics) { const f = picFace(p); let d = f.d, g, n = 0; while (n++ < 8 && (g = hit(f, d))) d = g.d + lift; const m = d - f.d; if (m) { p.x += f.n[0] * m; p.y += f.n[1] * m; p.z += f.n[2] * m; moved++; } }
  return moved; }
export function picFace(p) { const c = Math.cos(p.ry), s = Math.sin(p.ry), rc = Math.cos(p.rx || 0), rs = Math.sin(p.rx || 0), at = (u, v) => { const y = v * rc, z = v * rs; return [p.x + u * c + z * s, p.y + y, p.z - u * s + z * c]; }, a = at(-p.w / 2, -p.h / 2), b = at(p.w / 2, -p.h / 2), d = at(p.w / 2, p.h / 2), e = at(-p.w / 2, p.h / 2), P = [...a, ...b, ...d, ...a, ...d, ...e], n = [rc * s, -rs, rc * c]; return { n, d: n[0] * a[0] + n[1] * a[1] + n[2] * a[2], i: 0, c: 18, area: p.w * p.h, P, col: [9, 9, 9, 9], pic: 1 }; }
export function clashes(list, tol) { // every pair still fighting: used by the tests
  E = .004; const bins = new Map(), out = []; list.forEach((f, i) => { f.o = i; }); for (const f of list) { const k = key(f.n, f.d, tol); let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(f); }
  for (const f of list) for (let k = -1; k <= 1; k++) { const l = bins.get(key(f.n, f.d + k * tol, tol)); if (l) for (const g of l) if ((g.area < f.area || g.area === f.area && g.o > f.o) && Math.abs(g.d - f.d) < tol && !same(f.col, g.col) && f.n[0] * g.n[0] + f.n[1] * g.n[1] + f.n[2] * g.n[2] > .9998 && overlap(f, g)) out.push([f, g]); }
  return out; }
