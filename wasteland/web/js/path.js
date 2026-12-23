// Ashland: walking routes. A* over tiles; roads and footpaths are cheap, rough ground is slow, water and buildings block.
(() => {
  const A = ASH, T = A.T;
  const ROAD_COST = 1, GROUND_COST = 2.8, RUBBLE_COST = 4;
  let cache = new Map(), cacheVer = -1;

  // Binary heap of [f, node]
  class Heap {
    constructor() { this.f = []; this.n = []; }
    get size() { return this.n.length; }
    push(f, n) {
      const F = this.f, N = this.n; let i = N.length; F.push(f); N.push(n);
      while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; F[i] = F[p]; N[i] = N[p]; i = p; }
      F[i] = f; N[i] = n;
    }
    pop() {
      const F = this.f, N = this.n, top = N[0], lf = F.pop(), ln = N.pop();
      if (N.length) {
        let i = 0; const len = N.length;
        for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && F[c + 1] < F[c]) c++; if (F[c] >= lf) break; F[i] = F[c]; N[i] = N[c]; i = c; }
        F[i] = lf; N[i] = ln;
      }
      return top;
    }
  }

  // Route from building a to building b, as a list of tile centres (x, y in tile units).
  // Typed arrays stamped per search, so a search over the fine grid doesn't allocate.
  let gArr = null, fromArr = null, stamp = null, curStamp = 0;
  A.route = (G, a, b) => {
    if (cacheVer !== G.roadVer) { cache = new Map(); cacheVer = G.roadVer; }
    const key = a.id + ">" + b.id;
    if (cache.has(key)) return cache.get(key);
    const W = G.world, w = W.w, h = W.h, N = w * h;
    if (!gArr || gArr.length !== N) { gArr = new Float32Array(N); fromArr = new Int32Array(N); stamp = new Uint32Array(N); curStamp = 0; }
    if (++curStamp > 4e9) { stamp.fill(0); curStamp = 1; }
    const c0 = A.hubC(G), r = A.TIERS[G.tier].radius + 3 * A.GRID, cx = c0.x, cy = c0.y;
    const x0 = Math.max(0, Math.floor(Math.min(cx - r, a.x, b.x))), y0 = Math.max(0, Math.floor(Math.min(cy - r, a.y, b.y)));
    const x1 = Math.min(w - 1, Math.ceil(Math.max(cx + r, a.x + a.s, b.x + b.s))), y1 = Math.min(h - 1, Math.ceil(Math.max(cy + r, a.y + a.s, b.y + b.s)));
    const inA = (x, y) => x >= a.x && x < a.x + a.s && y >= a.y && y < a.y + a.s;
    const inB = (x, y) => x >= b.x && x < b.x + b.s && y >= b.y && y < b.y + b.s;
    const cost = (x, y) => {
      const i = y * w + x;
      if (inA(x, y) || inB(x, y)) return ROAD_COST;
      if (G.occ[i]) return Infinity;
      const rd = W.road[i], c = W.cover[i];
      if (c === T.WATER) return rd === 3 ? ROAD_COST : Infinity;
      if (rd) return ROAD_COST;
      return A.needsClear(c) ? RUBBLE_COST : GROUND_COST;
    };
    const tx = b.x + b.s / 2, ty = b.y + b.s / 2;
    const hcost = (x, y) => Math.hypot(x + 0.5 - tx, y + 0.5 - ty) * ROAD_COST;
    const sx = Math.floor(a.x + a.s / 2 - 0.01), sy = Math.floor(a.y + a.s / 2 - 0.01);
    const open = new Heap(), st = curStamp;
    const start = sy * w + sx;
    gArr[start] = 0; fromArr[start] = -1; stamp[start] = st; open.push(hcost(sx, sy), start);
    let found = -1, steps = 0;
    while (open.size && steps++ < 60000) {
      const n = open.pop(), x = n % w, y = (n / w) | 0, g = gArr[n];
      if (inB(x, y)) { found = n; break; }
      const here = cost(x, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
        let c = cost(nx, ny);
        if (c === Infinity) continue;
        if (dx && dy) { if (cost(x + dx, y) === Infinity || cost(x, y + dy) === Infinity) continue; c *= 1.414; }
        // step cost is the average of the two tiles, so leaving a road costs something too
        const ng = g + (c + here * (dx && dy ? 1.414 : 1)) / 2, m = ny * w + nx;
        if (stamp[m] !== st || ng < gArr[m]) { stamp[m] = st; gArr[m] = ng; fromArr[m] = n; open.push(ng + hcost(nx, ny), m); }
      }
    }
    let pts = null;
    if (found >= 0) {
      pts = [];
      for (let n = found; n >= 0; n = fromArr[n]) pts.push({ x: n % w + 0.5, y: ((n / w) | 0) + 0.5 });
      pts.reverse();
      pts.push({ x: tx, y: ty });
      // drop the middle of straight runs: fewer points to walk
      if (pts.length > 3) { const out = [pts[0]]; for (let k = 1; k < pts.length - 1; k++) { const p = out[out.length - 1], q = pts[k], nx2 = pts[k + 1]; if (Math.abs((q.x - p.x) * (nx2.y - q.y) - (q.y - p.y) * (nx2.x - q.x)) > 1e-6) out.push(q); } out.push(pts[pts.length - 1]); pts = out; }
    }
    if (cache.size > 600) cache.clear();
    cache.set(key, pts);
    return pts;
  };
})();
