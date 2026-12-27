// Finding a way round: a half-metre grid of what can be walked on, and A* over it.
// 0 is open ground, 1 to 254 is ground people would rather avoid, 255 is blocked.
const HALF = 100, C = 0.5, N = HALF * 2 / C + 1, WALL = 255, R2 = Math.SQRT2;
const base = new Uint8Array(N * N), grid = new Uint8Array(N * N), open = new Uint8Array(N * N), stack = new Int32Array(N * N);
const cost = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Int32Array(N * N), shut = new Int32Array(N * N);
export const nav = { ver: 0 };
const cell = v => Math.max(0, Math.min(N - 1, Math.round((v + HALF) / C))), at = (x, z) => cell(z) * N + cell(x), X = i => (i % N) * C - HALF, Z = i => (i / N | 0) * C - HALF;
export const valueAt = (x, z) => open[at(x, z)] ? grid[at(x, z)] : WALL;

export function initNav(walkable) { for (let i = 0; i < N * N; i++) { const e = i % N, f = i / N | 0; base[i] = e && f && e < N - 1 && f < N - 1 && walkable(X(i), Z(i)) ? 0 : WALL; } }
function fill([x0, x1, z0, z1], v) {
  const a = Math.max(0, Math.ceil((x0 + HALF) / C)), b = Math.min(N - 1, Math.floor((x1 + HALF) / C)), c = Math.max(0, Math.ceil((z0 + HALF) / C)), d = Math.min(N - 1, Math.floor((z1 + HALF) / C));
  for (let j = c; j <= d; j++) for (let i = a, k = j * N + a; i <= b; i++, k++) if (grid[k] < v) grid[k] = v;
}
// soft: [rect, cost] to avoid; hard: rects nobody can walk through; (x, z) is somewhere in the open.
export function buildNav(soft, hard, x, z) {
  grid.set(base); for (const [r, v] of soft) fill(r, v); for (const r of hard) fill(r, WALL);
  open.fill(0); let n = 0; const s = nearestCell(x, z, i => grid[i] !== WALL); if (s >= 0) { stack[n++] = s; open[s] = 1; }
  while (n) { const i = stack[--n]; for (let k = 0; k < 4; k++) { const j = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? N : -N); if (!open[j] && grid[j] !== WALL) { open[j] = 1; stack[n++] = j; } } }
  nav.ver++;
}
function nearestCell(x, z, ok, reach = 16) {
  const a = cell(x), b = cell(z); if (ok(b * N + a)) return b * N + a; let best = -1, bd = 1e9;
  for (let r = 1; r <= reach && r * C - C < bd; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) {
    const p = a + i, q = b + j; if (p < 0 || q < 0 || p >= N || q >= N) continue; const k = q * N + p; if (!ok(k)) continue; const d = Math.hypot(X(k) - x, Z(k) - z); if (d < bd) { bd = d; best = k; }
  } return best;
}
export function clear(x0, z0, x1, z1, most = 0) { // a straight line over nothing worse than `most`
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.15); for (let i = 1; i <= n; i++) { const k = at(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (!open[k] || grid[k] > most) return false; } return true;
}
const hk = new Float32Array(N * N * 4), hv = new Int32Array(N * N * 4); let hn = 0, run = 0;
function push(k, v) { if (hn >= hv.length) return; let i = hn++; while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }
function pop() { const r = hv[0], k = hk[--hn], v = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; return r; }
// The points to walk through, ending as near to (x1, z1) as anyone can stand. `out` is set when the way leads out of a sealed place.
export function route(x0, z0, x1, z1) {
  const free = i => open[i] === 1, g = nearestCell(x1, z1, free); if (g < 0) return { pts: [[x1, z1]], out: true };
  const end = free(at(x1, z1)) ? [x1, z1] : [X(g), Z(g)]; if (free(at(x0, z0)) && clear(x0, z0, ...end)) return { pts: [end], out: false };
  let s = nearestCell(x0, z0, free, 3); const out = s < 0; if (out) s = at(x0, z0); if (s === g) return { pts: [end], out };
  run++; hn = 0; cost[s] = 0; from[s] = -1; seen[s] = run; push(0, s); const gx = g % N, gz = g / N | 0; let done = false;
  while (hn) {
    const i = pop(); if (i === g) { done = true; break; } if (shut[i] === run) continue; shut[i] = run; const cx = i % N, cz = i / N | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const p = cx + dx, q = cz + dz; if (p < 0 || q < 0 || p >= N || q >= N) continue; const j = q * N + p; if (shut[j] === run) continue;
      if (!out && (!open[j] || dx && dz && (!open[i + dx] || !open[i + dz * N]))) continue; // no squeezing past corners
      const c = cost[i] + (dx && dz ? R2 : 1) * (1 + (grid[j] === WALL ? 40 : grid[j])); if (seen[j] === run && cost[j] <= c) continue;
      seen[j] = run; cost[j] = c; from[j] = i; const a = Math.abs(p - gx), b = Math.abs(q - gz); push(c + Math.max(a, b) + (R2 - 1) * Math.min(a, b), j);
    }
  }
  if (!done) return { pts: [end], out: true };
  const cells = []; for (let i = g; i >= 0; i = from[i]) cells.push(i); cells.reverse(); const pts = []; if (out) return { pts: [...cells.map(i => [X(i), Z(i)]), end], out };
  // pull the string tight: skip points that can be cut across without walking on anything worse
  for (let i = 0; i < cells.length - 1;) { let j = i + 1, most = Math.max(grid[cells[i]], grid[cells[j]]); while (j + 1 < cells.length) { const m = Math.max(most, grid[cells[j + 1]]); if (!clear(X(cells[i]), Z(cells[i]), X(cells[j + 1]), Z(cells[j + 1]), m)) break; most = m; j++; } pts.push([X(cells[j]), Z(cells[j])]); i = j; }
  pts[pts.length - 1] = end; if (Math.hypot(X(s) - x0, Z(s) - z0) > 0.4) pts.unshift([X(s), Z(s)]); return { pts, out };
}
