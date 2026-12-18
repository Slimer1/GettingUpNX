// Ashland: drawing. Terrain is painted once into an offscreen canvas; buildings, people and effects every frame.
(() => {
  const A = ASH, T = A.T, B = A.B;
  const PX = 12; // terrain canvas pixels per tile

  const R = A.R = {
    cam: { x: 0, y: 0, z: 2 }, // z = screen px per tile / PX
    walkers: [], t: 0,
  };

  R.init = (canvas) => {
    R.cv = canvas; R.g = canvas.getContext("2d");
    R.resize();
  };
  R.resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = R.cv.getBoundingClientRect();
    R.dpr = dpr; R.W = r.width; R.H = r.height;
    R.cv.width = Math.round(r.width * dpr); R.cv.height = Math.round(r.height * dpr);
  };

  // ---------- terrain ----------
  const shade = (W) => {
    // hillshade from elevation, light from the north-west
    const { w, h, elev } = W, rel = (W.emax - W.emin) || 1;
    const k = Math.min(6, rel / W.tile) * 1.2 + 0.4;
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = (xx, yy) => elev[Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))] / 255;
      const dx = e(x + 1, y) - e(x - 1, y), dy = e(x, y + 1) - e(x, y - 1);
      out[y * w + x] = Math.max(-0.35, Math.min(0.35, (-dx - dy) * k * 2.2));
    }
    return out;
  };

  R.setWorld = (W) => {
    R.W0 = W;
    R.hs = shade(W);
    const c = document.createElement("canvas");
    c.width = W.w * PX; c.height = W.h * PX;
    R.terr = c; R.tg = c.getContext("2d");
    for (let i = 0; i < W.w * W.h; i++) paintTile(i);
    R.paintRad();
  };

  const H = (x, y, s) => { let h = (x * 73856093 ^ y * 19349663 ^ s * 83492791) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return (h ^ (h >>> 13)) / 4294967296 + 0.5 - Math.floor((h ^ (h >>> 13)) / 4294967296 + 0.5); };
  const rgb = (c, m = 1, add = 0) => `rgb(${Math.max(0, Math.min(255, c[0] * m + add)) | 0},${Math.max(0, Math.min(255, c[1] * m + add)) | 0},${Math.max(0, Math.min(255, c[2] * m + add)) | 0})`;

  function paintTile(i) {
    const W = R.W0, g = R.tg, x = i % W.w, y = (i / W.w) | 0, X = x * PX, Y = y * PX;
    const c = W.cover[i], t = A.TERRAIN[c], hs = R.hs[i];
    const n = H(x, y, 1), m = 1 + hs + (n - 0.5) * 0.08;
    g.fillStyle = rgb(t.col, m); g.fillRect(X, Y, PX, PX);
    if (c === T.WATER) {
      g.fillStyle = "rgba(120,160,110,0.18)";
      if (n > 0.6) g.fillRect(X + 2, Y + (n * 8 | 0), 6, 1);
      // shoreline foam
      const nb = (dx, dy) => { const xx = x + dx, yy = y + dy; return xx < 0 || yy < 0 || xx >= W.w || yy >= W.h || W.cover[yy * W.w + xx] === T.WATER; };
      g.fillStyle = "rgba(170,190,140,0.45)";
      if (!nb(0, -1)) g.fillRect(X, Y, PX, 1.5);
      if (!nb(0, 1)) g.fillRect(X, Y + PX - 1.5, PX, 1.5);
      if (!nb(-1, 0)) g.fillRect(X, Y, 1.5, PX);
      if (!nb(1, 0)) g.fillRect(X + PX - 1.5, Y, 1.5, PX);
    } else if (c === T.RUIN_L || c === T.RUIN_D) {
      const dense = c === T.RUIN_D, left = W.amt[i] / (dense ? 60 : 24);
      const k = Math.max(1, Math.round((dense ? 3 : 2) * Math.min(1.2, left + 0.2)));
      for (let j = 0; j < k; j++) {
        const a = H(x, y, 10 + j), b = H(x, y, 20 + j), s = 3 + H(x, y, 30 + j) * (dense ? 6 : 4);
        const bx = X + a * (PX - s), by = Y + b * (PX - s);
        g.fillStyle = rgb([70, 66, 62], m + H(x, y, 40 + j) * 0.4);
        g.fillRect(bx, by, s, s);
        g.fillStyle = "rgba(30,26,22,0.55)"; g.fillRect(bx + s * 0.25, by + s * 0.25, s * 0.5, s * 0.5);
        g.fillStyle = "rgba(255,240,210,0.12)"; g.fillRect(bx, by, s, 1);
      }
      if (H(x, y, 50) > 0.7) { g.fillStyle = "rgba(60,52,40,0.6)"; g.fillRect(X + H(x, y, 51) * 9, Y + H(x, y, 52) * 9, 2, 2); }
    } else if (c === T.FOREST || c === T.SCRUB) {
      const k = c === T.FOREST ? 2 + (W.amt[i] > 15) : 1;
      for (let j = 0; j < k; j++) {
        const tx = X + 2 + H(x, y, 60 + j) * (PX - 4), ty = Y + 3 + H(x, y, 70 + j) * (PX - 5);
        g.strokeStyle = c === T.FOREST ? "rgba(46,40,26,0.95)" : "rgba(70,64,40,0.9)"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(tx, ty + 4); g.lineTo(tx, ty - 2);
        g.moveTo(tx, ty); g.lineTo(tx - 2.5, ty - 2.5); g.moveTo(tx, ty - 1); g.lineTo(tx + 2.5, ty - 3.2); g.stroke();
        if (c === T.FOREST && H(x, y, 80 + j) > 0.5) { g.fillStyle = "rgba(96,110,52,0.7)"; g.beginPath(); g.arc(tx, ty - 2, 2.2, 0, 7); g.fill(); }
      }
    } else if (c === T.FARM) {
      g.fillStyle = "rgba(90,80,40,0.35)";
      for (let k = 1; k < PX; k += 3) g.fillRect(X, Y + k, PX, 1);
    } else if (c === T.MARSH) {
      g.fillStyle = "rgba(60,90,90,0.5)"; g.fillRect(X + n * 6, Y + H(x, y, 3) * 8, 4, 2);
      g.fillStyle = "rgba(110,120,60,0.8)"; g.fillRect(X + H(x, y, 4) * 10, Y + H(x, y, 5) * 8, 1, 3);
    } else if (c === T.DIRT || c === T.ROCK) {
      if (n > 0.75) { g.fillStyle = "rgba(60,48,30,0.3)"; g.fillRect(X + H(x, y, 6) * 10, Y + H(x, y, 7) * 10, 2, 1); }
    }
    // roads
    const rd = W.road[i];
    if (rd) {
      const nb = (dx, dy) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W.w && yy < W.h && W.road[yy * W.w + xx] > 0; };
      const wd = rd === 4 ? 6 : rd === 1 ? 3 : 5, o = (PX - wd) / 2;
      g.fillStyle = rd === 4 ? "#8b7d66" : rd === 3 ? "#5d5650" : "#4d4844";
      g.fillRect(X + o, Y + o, wd, wd);
      if (nb(1, 0)) g.fillRect(X + o, Y + o, PX - o, wd);
      if (nb(-1, 0)) g.fillRect(X, Y + o, o + wd, wd);
      if (nb(0, 1)) g.fillRect(X + o, Y + o, wd, PX - o);
      if (nb(0, -1)) g.fillRect(X + o, Y, wd, o + wd);
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
        if (nb(dx, dy) && !nb(dx, 0) && !nb(0, dy)) { g.save(); g.translate(X + PX / 2, Y + PX / 2); g.rotate(Math.atan2(dy, dx)); g.fillRect(0, -wd / 2, PX * 0.75, wd); g.restore(); }
      if (rd !== 4 && H(x, y, 90) > 0.6) { g.fillStyle = "rgba(20,18,16,0.5)"; g.fillRect(X + H(x, y, 91) * 8 + 2, Y + PX / 2 - 0.5, 3, 1); }
    }
  }

  // Radiation glow: low-res canvas scaled up smoothly
  R.paintRad = () => {
    const W = R.W0, c = R.radc || (R.radc = document.createElement("canvas"));
    c.width = W.w; c.height = W.h;
    const g = c.getContext("2d"), im = g.createImageData(W.w, W.h);
    for (let i = 0; i < W.w * W.h; i++) {
      const v = W.rad[i] / 255;
      im.data[i * 4] = 190; im.data[i * 4 + 1] = 230; im.data[i * 4 + 2] = 60; im.data[i * 4 + 3] = v > 0.12 ? Math.min(150, v * 190) : 0;
    }
    g.putImageData(im, 0, 0);
  };

  R.flushDirty = (G) => {
    if (G.dirty.length) {
      const seen = new Set();
      for (const i of G.dirty) for (const d of [0, 1, -1, R.W0.w, -R.W0.w]) { const j = i + d; if (j >= 0 && j < R.W0.cover.length && !seen.has(j)) { seen.add(j); paintTile(j); } }
      G.dirty.length = 0;
    }
    if (G.radDirty) { G.radDirty = false; R.paintRad(); }
  };

  // ---------- camera ----------
  R.scale = () => PX * R.cam.z;
  R.toTile = (sx, sy) => ({ x: (sx - R.W / 2) / R.scale() + R.cam.x, y: (sy - R.H / 2) / R.scale() + R.cam.y });
  R.toScreen = (tx, ty) => ({ x: (tx - R.cam.x) * R.scale() + R.W / 2, y: (ty - R.cam.y) * R.scale() + R.H / 2 });
  R.clampCam = () => {
    const W = R.W0; if (!W) return;
    R.cam.z = Math.max(Math.max(R.W, R.H) / (W.w * PX) * 0.9, Math.min(6, R.cam.z));
    R.cam.x = Math.max(0, Math.min(W.w, R.cam.x)); R.cam.y = Math.max(0, Math.min(W.h, R.cam.y));
  };

  // ---------- buildings ----------
  const P = { // palette
    metal: "#7d776c", metalD: "#4f4a42", rust: "#a4532a", rustL: "#c76d35", wood: "#7a5634", woodL: "#9b7146", canvas: "#b9a782",
    canvasD: "#8f7e5e", dark: "#2a2520", glass: "#8fb8a8", red: "#a8382e", olive: "#6c6e3c", conc: "#9d978a", concD: "#6e695f",
    light: "#ffd27a", green: "#88a650",
  };
  const box = (g, x, y, w, h, f, s = "rgba(0,0,0,0.45)") => { g.fillStyle = f; g.fillRect(x, y, w, h); g.strokeStyle = s; g.lineWidth = 0.06; g.strokeRect(x, y, w, h); };
  const poly = (g, pts, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 0.05; g.stroke(); };
  const circ = (g, x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const shadow = (g, s) => { g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(0.12, 0.14, s, s); };
  const stripes = (g, x, y, w, h, n, c) => { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(x + (i + 0.5) * w / n - 0.02, y, 0.04, h); };
  const night = () => R.dark > 0.35;
  const lamp = (g, x, y, r = 0.12) => { if (!night()) return; const gr = g.createRadialGradient(x, y, 0, x, y, r * 6); gr.addColorStop(0, "rgba(255,200,110,0.55)"); gr.addColorStop(1, "rgba(255,200,110,0)"); g.fillStyle = gr; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12); circ(g, x, y, r, P.light); };

  // Each draws in tile units, origin at the building's top-left.
  const DRAW = {
    hub(g, o, t) {
      shadow(g, 2);
      box(g, 0.1, 0.15, 0.8, 0.7, P.canvas); poly(g, [0.1, 0.15, 0.5, 0.0, 0.9, 0.15], P.canvasD);
      box(g, 1.1, 1.1, 0.8, 0.75, P.canvas); poly(g, [1.1, 1.1, 1.5, 0.95, 1.9, 1.1], P.canvasD);
      box(g, 1.15, 0.12, 0.7, 0.55, P.metal); stripes(g, 1.15, 0.12, 0.7, 0.55, 5, P.metalD);
      box(g, 0.15, 1.2, 0.45, 0.35, P.wood); box(g, 0.2, 1.6, 0.6, 0.25, P.woodL);
      // fire
      circ(g, 1, 1, 0.26, "#3a332b"); circ(g, 1, 1, 0.18, "#4e4338");
      const f = 0.1 + Math.sin(t * 9) * 0.02 + Math.sin(t * 13) * 0.015;
      circ(g, 1, 1, f + 0.08, "rgba(255,120,40,0.55)"); circ(g, 1, 0.98, f, "#ffb347"); circ(g, 1, 0.97, f * 0.5, "#fff1b0");
      lamp(g, 1, 1, 0.14);
      // smoke
      for (let k = 0; k < 3; k++) { const p = (t * 0.3 + k / 3) % 1; circ(g, 1 + Math.sin(p * 5 + k) * 0.15, 0.95 - p * 0.9, 0.06 + p * 0.12, `rgba(140,130,120,${0.35 * (1 - p)})`); }
    },
    tent(g) { shadow(g, 1); poly(g, [0.15, 0.85, 0.5, 0.15, 0.85, 0.85], P.canvas); poly(g, [0.5, 0.15, 0.85, 0.85, 0.5, 0.85], P.canvasD); poly(g, [0.42, 0.85, 0.5, 0.55, 0.58, 0.85], P.dark); },
    shack(g, o) { shadow(g, 1); box(g, 0.12, 0.18, 0.76, 0.68, P.metal); stripes(g, 0.12, 0.18, 0.76, 0.68, 6, P.metalD); box(g, 0.12, 0.18, 0.76, 0.16, P.rust); box(g, 0.42, 0.6, 0.16, 0.26, P.dark); if (o.id % 3 === 0) box(g, 0.6, 0.4, 0.2, 0.18, P.rustL); lamp(g, 0.3, 0.5, 0.06); },
    house(g) { shadow(g, 1); box(g, 0.1, 0.25, 0.8, 0.62, P.woodL); poly(g, [0.04, 0.32, 0.5, 0.06, 0.96, 0.32], P.red); box(g, 0.18, 0.45, 0.18, 0.16, P.glass); box(g, 0.62, 0.45, 0.18, 0.16, P.glass); box(g, 0.42, 0.62, 0.16, 0.25, P.dark); box(g, 0.7, 0.08, 0.08, 0.16, P.concD); lamp(g, 0.27, 0.53, 0.05); },
    flats(g) { shadow(g, 2); box(g, 0.1, 0.1, 1.8, 1.8, P.conc); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { box(g, 0.25 + x * 0.42, 0.25 + y * 0.42, 0.22, 0.2, (x + y) % 3 ? P.glass : P.dark); if ((x * 3 + y) % 4 === 0) lamp(g, 0.36 + x * 0.42, 0.35 + y * 0.42, 0.05); } box(g, 0.1, 0.1, 1.8, 0.12, P.concD); },
    tower(g) { shadow(g, 2); box(g, 0.05, 0.05, 1.9, 1.9, P.concD); box(g, 0.2, 0.2, 1.6, 1.6, P.conc); for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { box(g, 0.3 + x * 0.25, 0.3 + y * 0.25, 0.14, 0.13, (x * 7 + y * 3) % 5 ? P.glass : P.dark); if ((x + y * 5) % 7 === 0) lamp(g, 0.37 + x * 0.25, 0.36 + y * 0.25, 0.04); } box(g, 0.8, 0.8, 0.4, 0.4, P.metalD); circ(g, 1, 1, 0.12, P.red); },
    rain(g) { shadow(g, 1); poly(g, [0.1, 0.1, 0.9, 0.2, 0.8, 0.6, 0.2, 0.55], "#6f8a8c"); circ(g, 0.32, 0.72, 0.16, P.metal); circ(g, 0.32, 0.72, 0.11, "#4e7684"); circ(g, 0.7, 0.74, 0.14, P.rust); circ(g, 0.7, 0.74, 0.09, "#4e7684"); },
    pump(g, o, t) { shadow(g, 1); box(g, 0.15, 0.3, 0.7, 0.55, P.wood); box(g, 0.2, 0.15, 0.25, 0.35, P.metal); circ(g, 0.65, 0.5, 0.2, P.metalD); g.save(); g.translate(0.65, 0.5); g.rotate(t * 2 * (o.eff > 0)); box(g, -0.18, -0.03, 0.36, 0.06, P.rustL); box(g, -0.03, -0.18, 0.06, 0.36, P.rustL); g.restore(); circ(g, 0.32, 0.72, 0.08, "#4e7684"); },
    garden(g, o) { shadow(g, 2); box(g, 0.08, 0.08, 1.84, 1.84, "#5a4630"); for (let r = 0; r < 4; r++) { box(g, 0.18, 0.2 + r * 0.43, 1.64, 0.3, "#4a3a28"); for (let k = 0; k < 6; k++) circ(g, 0.3 + k * 0.28, 0.35 + r * 0.43, 0.09 + 0.03 * (o.eff > 0.5), (k + r) % 3 ? P.green : "#c9a24a"); } },
    farm(g, o) { shadow(g, 3); box(g, 0.05, 0.05, 2.9, 2.9, "#6b5532"); for (let r = 0; r < 9; r++) box(g, 0.12, 0.15 + r * 0.31, 2.76, 0.18, r % 2 ? "#8a9a48" : "#b4a24a"); box(g, 1.42, 0.05, 0.16, 2.9, "#4e7684"); box(g, 0.1, 0.1, 0.4, 0.35, P.red); },
    hunter(g) { shadow(g, 1); box(g, 0.15, 0.2, 0.7, 0.6, P.wood); poly(g, [0.1, 0.25, 0.5, 0.05, 0.9, 0.25], P.woodL); box(g, 0.2, 0.6, 0.15, 0.25, "#c8b9a0"); box(g, 0.62, 0.55, 0.22, 0.12, "#8a4b3a"); },
    purifier(g, o, t) { shadow(g, 1); box(g, 0.1, 0.1, 0.8, 0.8, P.conc); circ(g, 0.36, 0.4, 0.2, "#4e7684"); circ(g, 0.36, 0.4, 0.13, `rgba(120,200,220,${0.6 + 0.3 * Math.sin(t * 3)})`); box(g, 0.6, 0.2, 0.2, 0.6, P.metal); box(g, 0.2, 0.7, 0.6, 0.1, P.metalD); },
    hydro(g, o, t) { shadow(g, 2); box(g, 0.08, 0.08, 1.84, 1.84, P.metalD); box(g, 0.15, 0.15, 1.7, 1.7, "rgba(170,220,210,0.55)"); for (let r = 0; r < 5; r++) box(g, 0.25, 0.28 + r * 0.32, 1.5, 0.16, P.green); if (o.eff > 0) { g.fillStyle = "rgba(220,120,255,0.15)"; g.fillRect(0.15, 0.15, 1.7, 1.7); } },
    scav(g, o, t) { shadow(g, 1); box(g, 0.1, 0.45, 0.8, 0.45, P.metal); box(g, 0.15, 0.5, 0.3, 0.3, P.rust); box(g, 0.55, 0.55, 0.3, 0.25, P.metalD); box(g, 0.45, 0.05, 0.08, 0.5, P.rustL); g.strokeStyle = P.rustL; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0.49, 0.08); g.lineTo(0.88, 0.2 + Math.sin(t * 2) * 0.03 * (o.eff > 0)); g.stroke(); g.strokeStyle = P.dark; g.lineWidth = 0.02; g.beginPath(); g.moveTo(0.86, 0.2); g.lineTo(0.86, 0.38); g.stroke(); },
    lumber(g) { shadow(g, 1); box(g, 0.1, 0.1, 0.5, 0.5, P.wood); poly(g, [0.05, 0.15, 0.35, 0.0, 0.65, 0.15], P.woodL); for (let k = 0; k < 3; k++) { box(g, 0.35, 0.62 + k * 0.1, 0.55, 0.09, P.woodL); circ(g, 0.35, 0.665 + k * 0.1, 0.045, "#c9a77a"); } box(g, 0.68, 0.2, 0.06, 0.32, P.dark); },
    store(g) { shadow(g, 1); box(g, 0.1, 0.15, 0.8, 0.72, P.woodL); poly(g, [0.06, 0.2, 0.5, 0.05, 0.94, 0.2], P.wood); box(g, 0.32, 0.5, 0.36, 0.37, P.dark); box(g, 0.15, 0.55, 0.12, 0.12, P.canvas); box(g, 0.72, 0.6, 0.14, 0.14, P.rust); },
    depot(g) { shadow(g, 2); box(g, 0.08, 0.15, 1.84, 1.7, P.metal); stripes(g, 0.08, 0.15, 1.84, 1.7, 14, P.metalD); box(g, 0.08, 0.15, 1.84, 0.2, P.rust); box(g, 0.7, 1.15, 0.6, 0.7, P.dark); },
    generator(g, o, t) { shadow(g, 1); box(g, 0.12, 0.3, 0.76, 0.55, P.metalD); box(g, 0.2, 0.38, 0.3, 0.3, P.rust); box(g, 0.62, 0.05, 0.14, 0.45, P.dark); if (o.eff > 0) for (let k = 0; k < 3; k++) { const p = (t * 0.5 + k / 3) % 1; circ(g, 0.69 + p * 0.25, 0.02 - p * 0.5, 0.05 + p * 0.1, `rgba(60,55,50,${0.5 * (1 - p)})`); } lamp(g, 0.35, 0.53, 0.05); },
    workshop(g, o, t) { shadow(g, 2); box(g, 0.08, 0.2, 1.84, 1.6, P.conc); poly(g, [0.08, 0.2, 0.5, 0.05, 0.9, 0.2, 1.3, 0.05, 1.7, 0.2, 1.92, 0.2], P.concD); box(g, 0.3, 0.6, 0.6, 0.6, P.dark); box(g, 1.1, 0.6, 0.6, 0.5, P.rust); if (o.eff > 0 && Math.sin(t * 11) > 0.6) circ(g, 0.6, 0.9, 0.08, "#ffe9a0"); box(g, 0.2, 1.35, 1.5, 0.3, P.metal); },
    nursery(g) { shadow(g, 1); box(g, 0.1, 0.1, 0.8, 0.8, "#5a4630"); for (let k = 0; k < 9; k++) circ(g, 0.24 + (k % 3) * 0.26, 0.24 + ((k / 3) | 0) * 0.26, 0.08, P.green); },
    windmill(g, o, t) { shadow(g, 1); box(g, 0.42, 0.42, 0.16, 0.16, P.metal); g.save(); g.translate(0.5, 0.5); g.rotate(t * 3); for (let k = 0; k < 3; k++) { g.rotate(2.094); poly(g, [0, -0.04, 0.48, -0.02, 0.48, 0.03, 0, 0.04], "#d8d0c0"); } g.restore(); circ(g, 0.5, 0.5, 0.06, P.red); },
    reactor(g, o, t) { shadow(g, 3); box(g, 0.1, 0.1, 2.8, 2.8, P.concD); circ(g, 1.5, 1.5, 1.1, P.conc); circ(g, 1.5, 1.5, 0.75, "#3d4a48"); circ(g, 1.5, 1.5, 0.45 + 0.04 * Math.sin(t * 2), `rgba(120,230,255,${0.45 + 0.2 * Math.sin(t * 2)})`); box(g, 0.2, 0.2, 0.5, 0.5, P.rust); box(g, 2.3, 2.3, 0.5, 0.5, P.rust); },
    clinic(g) { shadow(g, 1); box(g, 0.1, 0.15, 0.8, 0.72, "#d6cfc0"); box(g, 0.4, 0.28, 0.2, 0.5, P.red); box(g, 0.25, 0.43, 0.5, 0.2, P.red); lamp(g, 0.5, 0.2, 0.05); },
    hospital(g) { shadow(g, 2); box(g, 0.08, 0.08, 1.84, 1.84, "#d6cfc0"); box(g, 0.08, 0.08, 1.84, 0.2, "#a49d8f"); box(g, 0.85, 0.5, 0.3, 1, P.red); box(g, 0.5, 0.85, 1, 0.3, P.red); for (let k = 0; k < 4; k++) { box(g, 0.2, 0.4 + k * 0.35, 0.2, 0.15, P.glass); box(g, 1.6, 0.4 + k * 0.35, 0.2, 0.15, P.glass); } },
    bar(g, o, t) { shadow(g, 1); box(g, 0.1, 0.2, 0.8, 0.68, P.wood); box(g, 0.1, 0.2, 0.8, 0.18, P.dark); g.fillStyle = `rgba(255,${120 + 60 * Math.sin(t * 4)},80,0.95)`; g.fillRect(0.2, 0.25, 0.6, 0.08); box(g, 0.4, 0.6, 0.2, 0.28, "#3a2a1a"); circ(g, 0.78, 0.75, 0.08, P.rust); lamp(g, 0.5, 0.3, 0.06); },
    market(g, o) { shadow(g, 2); for (let k = 0; k < 4; k++) { const x = (k % 2) * 0.95 + 0.1, y = ((k / 2) | 0) * 0.95 + 0.1; box(g, x, y + 0.3, 0.8, 0.45, P.wood); poly(g, [x - 0.03, y + 0.35, x + 0.4, y + 0.05, x + 0.83, y + 0.35], [P.red, "#c9a24a", "#5f7f80", P.olive][k]); stripes(g, x, y + 0.3, 0.8, 0.05, 4, P.canvas); } circ(g, 1, 1, 0.1, "#e0c060"); },
    school(g) { shadow(g, 2); box(g, 0.08, 0.3, 1.84, 1.5, "#b28a5c"); poly(g, [0.02, 0.36, 1, 0.02, 1.98, 0.36], P.red); box(g, 0.85, 1.25, 0.3, 0.55, P.dark); for (let k = 0; k < 4; k++) box(g, 0.2 + k * 0.45, 0.6, 0.25, 0.3, P.glass); box(g, 0.95, 0.06, 0.1, 0.22, "#e0c060"); },
    scrubber(g, o, t) { shadow(g, 1); box(g, 0.1, 0.1, 0.8, 0.8, P.metalD); circ(g, 0.5, 0.5, 0.32, P.metal); g.save(); g.translate(0.5, 0.5); g.rotate(t * 5 * (o.eff > 0)); for (let k = 0; k < 4; k++) { g.rotate(1.57); box(g, -0.04, 0, 0.08, 0.28, P.dark); } g.restore(); if (o.eff > 0) { g.strokeStyle = `rgba(200,240,90,${0.3 + 0.2 * Math.sin(t * 3)})`; g.lineWidth = 0.05; g.beginPath(); g.arc(0.5, 0.5, 0.42 + (t % 1) * 0.3, 0, 7); g.stroke(); } },
    capitol(g, o, t) { shadow(g, 3); box(g, 0.1, 0.4, 2.8, 2.4, "#ddd5c4"); box(g, 0.1, 2.5, 2.8, 0.3, "#b5ad9c"); for (let k = 0; k < 7; k++) box(g, 0.3 + k * 0.37, 1.5, 0.14, 1, "#f1ead9"); circ(g, 1.5, 1.05, 0.7, "#c8c0ae"); circ(g, 1.5, 1.0, 0.5, "#e8dcc0"); box(g, 1.46, 0.0, 0.08, 0.5, P.dark); poly(g, [1.54, 0.02, 1.95, 0.12 + Math.sin(t * 3) * 0.03, 1.54, 0.24], P.red); },
    watch(g, o, t) { shadow(g, 1); for (const [x, y] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) circ(g, x, y, 0.06, P.wood); box(g, 0.22, 0.22, 0.56, 0.56, P.woodL); poly(g, [0.15, 0.3, 0.5, 0.08, 0.85, 0.3, 0.85, 0.35, 0.15, 0.35], P.metal); lamp(g, 0.5, 0.5, 0.07); },
    wall(g, o) { const W = R.W0, G = A.G, at = (dx, dy) => { const b = A.bldAt(G, o.x + dx, o.y + dy); return b && b.k === "wall"; }; g.fillStyle = P.metalD; g.fillRect(0.3, 0.3, 0.4, 0.4); if (at(1, 0)) g.fillRect(0.5, 0.3, 0.5, 0.4); if (at(-1, 0)) g.fillRect(0, 0.3, 0.5, 0.4); if (at(0, 1)) g.fillRect(0.3, 0.5, 0.4, 0.5); if (at(0, -1)) g.fillRect(0.3, 0, 0.4, 0.5); g.fillStyle = P.rust; g.fillRect(0.38, 0.38, 0.24, 0.24); },
    barracks(g) { shadow(g, 2); box(g, 0.08, 0.2, 1.84, 1.6, P.olive); stripes(g, 0.08, 0.2, 1.84, 1.6, 10, "#55572f"); box(g, 0.08, 0.2, 1.84, 0.18, "#4b4d2a"); box(g, 0.8, 1.3, 0.4, 0.5, P.dark); circ(g, 1.6, 0.6, 0.15, P.red); },
    turret(g, o, t) { shadow(g, 1); circ(g, 0.5, 0.5, 0.36, P.concD); circ(g, 0.5, 0.5, 0.24, P.metal); g.save(); g.translate(0.5, 0.5); g.rotate(Math.sin(t * 0.7 + o.id) * 2); box(g, 0, -0.05, 0.45, 0.1, P.dark); g.restore(); },
  };

  const ICON = { food: "#c9a24a", water: "#5fa3b8", wood: "#9a7040", scrap: "#a8a39a", parts: "#d9682b", meds: "#d0504a", caps: "#e0c060" };

  R.drawBuilding = (g, o, t, alpha = 1) => {
    const b = B[o.k];
    g.save(); g.translate(o.x, o.y); g.globalAlpha = alpha;
    if (o.built < 1 && o.k !== "road" && o.k !== "clear") {
      // scaffold
      g.fillStyle = "rgba(40,32,24,0.5)"; g.fillRect(0.05, 0.05, o.s - 0.1, o.s - 0.1);
      g.save(); g.beginPath(); g.rect(0, o.s * (1 - o.built), o.s, o.s * o.built); g.clip(); (DRAW[o.k] || DRAW.store)(g, o, t); g.restore();
      g.strokeStyle = "#e0b060"; g.lineWidth = 0.05; g.setLineDash([0.12, 0.1]); g.strokeRect(0.05, 0.05, o.s - 0.1, o.s - 0.1); g.setLineDash([]);
      g.fillStyle = "#e0b060"; g.fillRect(0.1, o.s - 0.16, (o.s - 0.2) * o.built, 0.08);
    } else if (o.k === "clear") {
      g.strokeStyle = "#e0b060"; g.lineWidth = 0.06; g.setLineDash([0.1, 0.08]); g.strokeRect(0.1, 0.1, 0.8, 0.8); g.setLineDash([]);
      g.fillStyle = "#e0b060"; g.fillRect(0.15, 0.78, 0.7 * o.built, 0.07);
    } else if (o.k === "road") {
      g.fillStyle = "rgba(139,125,102,0.6)"; g.fillRect(0.2, 0.2, 0.6, 0.6);
    } else {
      (DRAW[o.k] || DRAW.store)(g, o, t);
      if (o.note && (b.jobs || b.power || b.mine) && (Math.floor(t * 2) % 2)) {
        circ(g, o.s - 0.15, 0.15, 0.13, "#d8452e"); g.fillStyle = "#fff"; g.fillRect(o.s - 0.165, 0.07, 0.03, 0.1); g.fillRect(o.s - 0.165, 0.2, 0.03, 0.03);
      }
    }
    g.restore();
  };

  // ---------- walkers (cosmetic settlers) ----------
  function updateWalkers(G, dt) {
    const homes = G.blds.filter(o => o.built >= 1 && (B[o.k].house));
    const works = G.blds.filter(o => o.built >= 1 && o.staff > 0);
    const builds = G.blds.filter(o => o.built < 1);
    const want = Math.min(80, Math.floor(G.pop * 0.6));
    while (R.walkers.length < want && homes.length) {
      const h = homes[Math.random() * homes.length | 0];
      const dest = builds.length && Math.random() < 0.5 ? builds[Math.random() * builds.length | 0] : works.length ? works[Math.random() * works.length | 0] : homes[Math.random() * homes.length | 0];
      R.walkers.push({ x: h.x + h.s / 2, y: h.y + h.s / 2, tx: dest.x + dest.s / 2 + (Math.random() - 0.5) * 0.6, ty: dest.y + dest.s / 2 + (Math.random() - 0.5) * 0.6, wait: 0, c: ["#d6c4a0", "#8a6a4a", "#b05a3a", "#6c7a5a"][Math.random() * 4 | 0], home: h, back: false });
    }
    if (R.walkers.length > want) R.walkers.length = want;
    const W = R.W0;
    for (const w of R.walkers) {
      if (w.wait > 0) { w.wait -= dt; continue; }
      const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy);
      const onRoad = W.road[(w.y | 0) * W.w + (w.x | 0)] > 0;
      const sp = (onRoad ? 2.4 : 1.4) * dt * G.speed;
      if (d < sp) {
        w.x = w.tx; w.y = w.ty; w.wait = 1 + Math.random() * 3;
        if (w.back) { const dest = works.length ? works[Math.random() * works.length | 0] : w.home; w.tx = dest.x + dest.s / 2; w.ty = dest.y + dest.s / 2; }
        else { w.tx = w.home.x + w.home.s / 2; w.ty = w.home.y + w.home.s / 2; }
        w.back = !w.back;
      } else { w.x += dx / d * sp; w.y += dy / d * sp; }
    }
  }

  // ---------- frame ----------
  R.frame = (G, ui, dt) => {
    const g = R.g, W = R.W0;
    R.t += dt;
    if (G) R.flushDirty(G);
    // daylight: day fraction 0..1, night around 0
    const tod = (G ? G.day % 1 : 0.5);
    R.dark = Math.max(0, Math.cos(tod * Math.PI * 2) * 0.55 + 0.05);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#15110d"; g.fillRect(0, 0, R.cv.width, R.cv.height);
    const s = R.scale() * R.dpr;
    g.setTransform(s, 0, 0, s, (R.W / 2 - R.cam.x * R.scale()) * R.dpr, (R.H / 2 - R.cam.y * R.scale()) * R.dpr);
    g.imageSmoothingEnabled = R.cam.z < 1;
    g.drawImage(R.terr, 0, 0, W.w, W.h);
    if (ui.showRad !== false) { g.imageSmoothingEnabled = true; g.globalAlpha = ui.radMode ? 1 : 0.6; g.drawImage(R.radc, 0, 0, W.w, W.h); g.globalAlpha = 1; }

    // visible bounds in tiles
    const a = R.toTile(0, 0), b = R.toTile(R.W, R.H);
    const vis = o => o.x + o.s >= a.x - 1 && o.x <= b.x + 1 && o.y + o.s >= a.y - 1 && o.y <= b.y + 1;

    if (G) {
      // land claim
      const r = A.TIERS[G.tier].radius, cx = G.hub.x + 1, cy = G.hub.y + 1;
      g.save(); g.beginPath(); g.rect(-50, -50, W.w + 100, W.h + 100); g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI * 2, true); g.fillStyle = "rgba(12,9,6,0.55)"; g.fill("evenodd"); g.restore();
      g.strokeStyle = "rgba(230,180,90,0.75)"; g.lineWidth = 2 / R.scale(); g.setLineDash([8 / R.scale(), 6 / R.scale()]);
      g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.setLineDash([]);
      // work radius of selected or placing building
      const sel = ui.sel, area = ui.place ? B[ui.place].area : sel && B[sel.k].area;
      if (area) {
        const o = ui.place ? { x: ui.hx, y: ui.hy, s: B[ui.place].size } : sel;
        if (o.x != null) { g.fillStyle = "rgba(240,200,120,0.12)"; g.strokeStyle = "rgba(240,200,120,0.6)"; g.lineWidth = 1.5 / R.scale(); g.beginPath(); g.arc(o.x + o.s / 2, o.y + o.s / 2, area, 0, 7); g.fill(); g.stroke(); }
      }
      updateWalkers(G, dt);
      for (const o of G.blds) if (vis(o)) R.drawBuilding(g, o, R.t);
      for (const w of R.walkers) { if (w.wait > 0 && Math.random() < 0.002) continue; circ(g, w.x, w.y + 0.03, 0.09, "rgba(0,0,0,0.35)"); circ(g, w.x, w.y, 0.08, w.c); }
      if (sel) { g.strokeStyle = "#f3d08a"; g.lineWidth = 2.5 / R.scale(); g.strokeRect(sel.x - 0.05, sel.y - 0.05, sel.s + 0.1, sel.s + 0.1); }
      // placement ghost
      if (ui.place && ui.hx != null) {
        const k = ui.place, bb = B[k];
        const tiles = ui.line || [{ x: ui.hx, y: ui.hy }];
        for (const p of tiles) {
          const why = A.canPlace(G, k, p.x, p.y);
          if (!bb.tool) R.drawBuilding(g, { k, x: p.x, y: p.y, s: bb.size, built: 1, id: 0 }, R.t, 0.6);
          g.fillStyle = why ? "rgba(220,60,40,0.35)" : "rgba(160,230,110,0.25)";
          g.fillRect(p.x, p.y, bb.size, bb.size);
          g.strokeStyle = why ? "#e0503a" : "#b6f07a"; g.lineWidth = 2 / R.scale(); g.strokeRect(p.x, p.y, bb.size, bb.size);
        }
      }
    } else if (ui.pick) {
      // choosing where to make camp
      const p = ui.pick;
      g.strokeStyle = "rgba(240,200,120,0.9)"; g.lineWidth = 2 / R.scale(); g.setLineDash([6 / R.scale(), 5 / R.scale()]);
      g.beginPath(); g.arc(p.x + 1, p.y + 1, A.TIERS[0].radius, 0, 7); g.stroke(); g.setLineDash([]);
      R.drawBuilding(g, { k: "hub", x: p.x, y: p.y, s: 2, built: 1, id: 0 }, R.t, 0.9);
    }

    // night and storm tint
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (R.dark > 0.02) { g.fillStyle = `rgba(14,18,40,${R.dark * 0.6})`; g.globalCompositeOperation = "multiply"; g.fillRect(0, 0, R.cv.width, R.cv.height); g.globalCompositeOperation = "source-over"; }
    if (G && G.day < G.ev.stormUntil) {
      g.fillStyle = `rgba(150,190,60,${0.16 + 0.05 * Math.sin(R.t * 3)})`; g.fillRect(0, 0, R.cv.width, R.cv.height);
      g.strokeStyle = "rgba(210,230,140,0.35)"; g.lineWidth = R.dpr;
      for (let k = 0; k < 60; k++) { const x = ((k * 97 + R.t * 400) % R.W) * R.dpr, y = ((k * 53 + R.t * 160 * (1 + k % 3)) % R.H) * R.dpr; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 14 * R.dpr, y + 5 * R.dpr); g.stroke(); }
    }
    // relight lamps on top of the night tint
    if (R.dark > 0.35 && G) {
      g.setTransform(s, 0, 0, s, (R.W / 2 - R.cam.x * R.scale()) * R.dpr, (R.H / 2 - R.cam.y * R.scale()) * R.dpr);
      g.globalCompositeOperation = "lighter";
      for (const o of G.blds) if (o.built >= 1 && vis(o) && (B[o.k].house || B[o.k].jobs) && o.k !== "wall") {
        const gx = o.x + o.s / 2, gy = o.y + o.s / 2, rr = 0.9 + o.s * 0.5;
        const gr = g.createRadialGradient(gx, gy, 0, gx, gy, rr); gr.addColorStop(0, `rgba(120,80,30,${0.5 * R.dark})`); gr.addColorStop(1, "rgba(120,80,30,0)");
        g.fillStyle = gr; g.fillRect(gx - rr, gy - rr, rr * 2, rr * 2);
      }
      g.globalCompositeOperation = "source-over";
    }
    // district labels
    g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    if (R.cam.z < 2.2 && W.places) {
      g.font = "600 13px 'Barlow Condensed', sans-serif"; g.textAlign = "center";
      for (const p of W.places) {
        const q = R.toScreen(p.x, p.y);
        if (q.x < -60 || q.y < -20 || q.x > R.W + 60 || q.y > R.H + 20) continue;
        const t = p.n.toUpperCase();
        g.fillStyle = "rgba(10,8,6,0.7)"; g.fillText(t, q.x + 1, q.y + 1);
        g.fillStyle = "rgba(240,225,190,0.85)"; g.fillText(t, q.x, q.y);
      }
    }
  };

  // Small minimap image of the whole world, for the start screen
  R.thumb = (W, size = 320) => {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"), hs = shade(W);
    const im = g.createImageData(W.w, W.h);
    for (let i = 0; i < W.w * W.h; i++) {
      const col = A.TERRAIN[W.cover[i]].col, m = 1 + hs[i];
      let r = col[0] * m, gg = col[1] * m, bb = col[2] * m;
      if (W.road[i]) { r = gg = bb = 60; }
      const rv = W.rad[i] / 255; if (rv > 0.12) { r = r * (1 - rv * 0.6) + 190 * rv * 0.6; gg = gg * (1 - rv * 0.6) + 230 * rv * 0.6; bb = bb * (1 - rv * 0.6) + 60 * rv * 0.6; }
      im.data.set([r, gg, bb, 255], i * 4);
    }
    const t = document.createElement("canvas"); t.width = W.w; t.height = W.h; t.getContext("2d").putImageData(im, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, size, size);
    return c;
  };
})();
