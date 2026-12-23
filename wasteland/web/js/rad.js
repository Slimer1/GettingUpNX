// Ashland: radiation in three layers.
//  - Ground: on land tiles (W.rad), from the blast craters. It stays put until a soil leacher digs it out.
//  - Water: in rivers and lakes (W.radW, one value per map cell of GRID x GRID tiles). It soaks in from hot ground
//    along the banks and spreads along connected water. A water decontaminator filters it out.
//  - Air: dust and fallout (W.radA, one value per map cell). Hot ground keeps lifting it; the wind carries it, it
//    spreads out and slowly dissipates. Rad storms blow a lot of it in. An air scrubber filters it.
// All three cleaning buildings pack what they remove into isotopes: fuel for the nuclear reactor.
window.ASH = window.ASH || {};
(() => {
  const A = ASH, T = A.T;
  const STEP = 0.02; // days between updates of air and water
  const AIR_LIFT = 0.09, AIR_DECAY = 0.55, AIR_SPREAD = 0.07, STORM_AIR = 60;
  const WATER_SOAK = 0.03, WATER_DECAY = 0.04, WATER_SPREAD = 0.18;

  // set up the water and air layers for a world (new or loaded without them)
  A.radInit = W => {
    const G3 = A.GRID, cw = Math.ceil(W.w / G3), ch = Math.ceil(W.h / G3), n = cw * ch;
    W.cw = cw; W.ch = ch;
    for (let i = 0; i < W.w * W.h; i++) if (W.cover[i] === T.WATER && W.rad[i] && !W.radW) W.rad[i] = 0; // the river's own glow moves to the water layer
    W.wet = new Uint8Array(n); // cells with water in them
    for (let i = 0; i < W.w * W.h; i++) if (W.cover[i] === T.WATER) { const x = i % W.w, y = (i / W.w) | 0; W.wet[((y / G3) | 0) * cw + ((x / G3) | 0)] = 1; }
    groundCells(W);
    if (!W.radW || W.radW.length !== n) {
      W.radW = new Float32Array(n);
      for (let c = 0; c < n; c++) if (W.wet[c]) W.radW[c] = 12 + bank(W, c) * 0.5;
      for (let k = 0; k < 40; k++) waterSpread(W, 1); // let it run along the rivers a while
    }
    if (!W.radA || W.radA.length !== n) {
      W.radA = new Float32Array(n);
      for (let c = 0; c < n; c++) W.radA[c] = W.gc[c] * AIR_LIFT / AIR_DECAY;
      for (let k = 0; k < 30; k++) airSpread(W, 1);
    }
    // water radiation used to live on the ground layer: water tiles carry none of their own now
    for (let i = 0; i < W.w * W.h; i++) if (W.cover[i] === T.WATER) W.rad[i] = 0;
  };
  // average ground radiation in each cell
  function groundCells(W) {
    const G3 = A.GRID, cw = W.cw, n = cw * W.ch;
    W.gc = W.gc && W.gc.length === n ? W.gc.fill(0) : new Float32Array(n);
    for (let i = 0; i < W.w * W.h; i++) if (W.rad[i]) { const x = i % W.w, y = (i / W.w) | 0; W.gc[((y / G3) | 0) * cw + ((x / G3) | 0)] += W.rad[i]; }
    for (let c = 0; c < n; c++) W.gc[c] /= G3 * G3;
    W.gcDirty = false;
  }
  // hot ground round a water cell: what soaks into it
  function bank(W, c) {
    const cw = W.cw, x = c % cw, y = (c / cw) | 0; let t = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < cw && yy < W.ch) t += W.gc[yy * cw + xx]; }
    return t / 9;
  }
  function airSpread(W, k) {
    const cw = W.cw, ch = W.ch, a = W.radA, b = (W._tmpA ||= new Float32Array(a.length));
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const c = y * cw + x, v = a[c];
      const l = x > 0 ? a[c - 1] : 0, r = x < cw - 1 ? a[c + 1] : 0, u = y > 0 ? a[c - cw] : 0, d = y < ch - 1 ? a[c + cw] : 0; // clean air beyond the edge
      b[c] = v + AIR_SPREAD * k * (l + r + u + d - 4 * v);
    }
    a.set(b);
  }
  function waterSpread(W, k) {
    const cw = W.cw, ch = W.ch, a = W.radW, b = (W._tmpW ||= new Float32Array(a.length)), wet = W.wet;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const c = y * cw + x; if (!wet[c]) { b[c] = 0; continue; }
      let s = 0, n = 0;
      if (x > 0 && wet[c - 1]) { s += a[c - 1]; n++; } if (x < cw - 1 && wet[c + 1]) { s += a[c + 1]; n++; }
      if (y > 0 && wet[c - cw]) { s += a[c - cw]; n++; } if (y < ch - 1 && wet[c + cw]) { s += a[c + cw]; n++; }
      b[c] = a[c] + WATER_SPREAD * k * (s - n * a[c]);
    }
    a.set(b);
  }
  // the wind carries the air along (each value is taken from upwind)
  function airDrift(W, ux, uy) {
    const cw = W.cw, ch = W.ch, a = W.radA, b = (W._tmpA ||= new Float32Array(a.length));
    const at = (x, y) => x < 0 || y < 0 || x >= cw || y >= ch ? 0 : a[y * cw + x];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const sx = x - ux, sy = y - uy, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      b[y * cw + x] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }
    a.set(b);
  }

  // Move air and water on by dt days.
  A.radStep = (G, dt) => {
    const W = G.world;
    if (!W.radA) A.radInit(W);
    G.radT = (G.radT || 0) + dt;
    if (G.radT < STEP) return;
    const t = G.radT; G.radT = 0;
    if (W.gcDirty || G.radDirty) groundCells(W);
    const storm = G.day < G.ev.stormUntil, n = W.cw * W.ch;
    // the wind turns slowly; storms blow harder
    G.wind ||= { a: Math.random() * 6.283, s: 12 };
    G.wind.a += (Math.sin(G.day * 0.7) * 0.4 + (Math.random() - 0.5) * 0.3) * t;
    G.wind.s = (storm ? 30 : 10) + Math.sin(G.day * 1.3) * 4; // cells a day
    const air = W.radA, wat = W.radW, keep = Math.exp(-AIR_DECAY * t), keepW = Math.exp(-WATER_DECAY * t);
    for (let c = 0; c < n; c++) {
      air[c] = air[c] * keep + W.gc[c] * AIR_LIFT * t + (storm ? STORM_AIR * t : 0);
      if (W.wet[c]) wat[c] = wat[c] * keepW + bank(W, c) * WATER_SOAK * t + (storm ? 4 * t : 0) + air[c] * 0.01 * t; // fallout lands on water too
    }
    airDrift(W, Math.cos(G.wind.a) * G.wind.s * t, Math.sin(G.wind.a) * G.wind.s * t);
    const k = t / STEP;
    airSpread(W, Math.min(2.5, k)); waterSpread(W, Math.min(2.5, k));
    for (let c = 0; c < n; c++) { if (air[c] > 255) air[c] = 255; if (wat[c] > 255) wat[c] = 255; }
    G.airVer = (G.airVer || 0) + 1;
  };

  // readings at a game tile (bilinear for air, so it looks smooth)
  A.airAt = (W, x, y) => {
    if (!W.radA) return 0;
    const G3 = A.GRID, sx = x / G3 - 0.5, sy = y / G3 - 0.5, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const at = (cx, cy) => W.radA[Math.min(W.ch - 1, Math.max(0, cy)) * W.cw + Math.min(W.cw - 1, Math.max(0, cx))];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  A.waterAt = (W, x, y) => W.radW ? W.radW[Math.min(W.ch - 1, Math.max(0, (y / A.GRID) | 0)) * W.cw + Math.min(W.cw - 1, Math.max(0, (x / A.GRID) | 0))] : 0;
  // the cells a building reaches, as [cell, weight]
  function cellsNear(W, o, r, wetOnly) {
    const G3 = A.GRID, cx = (o.x + o.s / 2) / G3, cy = (o.y + o.s / 2) / G3, rr = r / G3, out = [];
    for (let y = Math.max(0, Math.floor(cy - rr)); y <= Math.min(W.ch - 1, Math.floor(cy + rr)); y++)
      for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(W.cw - 1, Math.floor(cx + rr)); x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > rr * rr) continue;
        const c = y * W.cw + x; if (wetOnly && !W.wet[c]) continue;
        out.push(c);
      }
    return out;
  }
  // How much radiation of a kind is within a building's reach (average, 0 to 255)
  A.radLevel = (G, o, kind) => {
    const W = G.world, r = A.B[o.k].area || 6;
    if (!W.radA) A.radInit(W);
    if (kind === "ground") {
      let t = 0, n = 0;
      for (let y = o.y - r; y <= o.y + o.s + r; y += 2) for (let x = o.x - r; x <= o.x + o.s + r; x += 2) {
        if (x < 0 || y < 0 || x >= W.w || y >= W.h || W.cover[y * W.w + x] === T.WATER) continue;
        t += W.rad[y * W.w + x]; n++;
      }
      return n ? t / n : 0;
    }
    const cs = cellsNear(W, o, r, kind === "water"), a = kind === "air" ? W.radA : W.radW;
    let t = 0; for (const c of cs) t += a[c];
    return cs.length ? t / cs.length : 0;
  };
  // Clean some radiation of a kind out of a building's reach. amount: share of its full day's work.
  A.scrubArea = (G, o, kind, amount) => {
    const W = G.world, r = A.B[o.k].area || 6;
    if (kind === "ground") {
      for (let y = o.y - r; y <= o.y + o.s + r; y++) for (let x = o.x - r; x <= o.x + o.s + r; x++) {
        if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
        const i = y * W.w + x;
        if (W.rad[i] && Math.random() < amount * 3) { W.rad[i] = Math.max(0, W.rad[i] - 4); G.radDirty = true; W.gcDirty = true; }
      }
      return;
    }
    const cs = cellsNear(W, o, r, kind === "water"), a = kind === "air" ? W.radA : W.radW;
    const keep = Math.exp(-(kind === "air" ? 2.5 : 1.5) * amount);
    for (const c of cs) a[c] *= keep;
  };

  // for saving: air and water squeezed into bytes
  A.radPack = W => W.radA ? { a: A.b64(Uint8Array.from(W.radA, v => Math.round(Math.min(255, v)))), w: A.b64(Uint8Array.from(W.radW, v => Math.round(Math.min(255, v)))) } : null;
  A.radUnpack = (W, p) => { A.radInit(W); if (!p) return; const a = A.unb64(p.a), w = A.unb64(p.w); if (a.length === W.radA.length) W.radA.set(a); if (w.length === W.radW.length) W.radW.set(w); };
})();
