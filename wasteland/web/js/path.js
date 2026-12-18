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
  A.route = (G, a, b) => {
    if (cacheVer !== G.roadVer) { cache = new Map(); cacheVer = G.roadVer; }
    const key = a.id + ">" + b.id;
    if (cache.has(key)) return cache.get(key);
    const W = G.world, w = W.w, h = W.h;
    const r = A.TIERS[G.tier].radius + 3, cx = G.hub.x + 1, cy = G.hub.y + 1;
    const x0 = Math.max(0, Math.floor(cx - r)), y0 = Math.max(0, Math.floor(cy - r)), x1 = Math.min(w - 1, Math.ceil(cx + r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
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
    const gs = new Map(), from = new Map(), open = new Heap();
    const start = sy * w + sx;
    gs.set(start, 0); open.push(hcost(sx, sy), start);
    let found = -1, steps = 0;
    while (open.size && steps++ < 12000) {
      const n = open.pop(), x = n % w, y = (n / w) | 0, g = gs.get(n);
      if (inB(x, y)) { found = n; break; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue;
        let c = cost(nx, ny);
        if (c === Infinity) continue;
        if (dx && dy) { if (cost(x + dx, y) === Infinity || cost(x, y + dy) === Infinity) continue; c *= 1.414; }
        // step cost is the average of the two tiles, so leaving a road costs something too
        const step = (c + cost(x, y)) / 2, ng = g + step, m = ny * w + nx;
        if (ng < (gs.get(m) ?? Infinity)) { gs.set(m, ng); from.set(m, n); open.push(ng + hcost(nx, ny), m); }
      }
    }
    let pts = null;
    if (found >= 0) {
      pts = [];
      for (let n = found; n !== undefined; n = from.get(n)) pts.push({ x: n % w + 0.5, y: ((n / w) | 0) + 0.5 });
      pts.reverse();
      pts.push({ x: tx, y: ty });
    }
    if (cache.size > 600) cache.clear();
    cache.set(key, pts);
    return pts;
  };
})();
