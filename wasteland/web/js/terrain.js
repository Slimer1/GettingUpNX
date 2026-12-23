// Ashland terrain kit: hand-painted ground textures, the ground shader and the water simulation.
(function () {
  "use strict";
  const A = window.ASH, THREE = window.THREE;
  const K = A.TK = {};

  // ---------- helpers ----------
  const hash = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // tileable fractal noise over an N x N image, 0..1
  function fbm(N, base, oct, seed, gain = 0.5) {
    const out = new Float32Array(N * N);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const P = base << o, cell = N / P;
      for (let y = 0; y < N; y++) {
        const gy = y / cell, Y = Math.floor(gy), fy = gy - Y, sy = fy * fy * (3 - 2 * fy), Y0 = Y % P, Y1 = (Y + 1) % P;
        for (let x = 0; x < N; x++) {
          const gx = x / cell, X = Math.floor(gx), fx = gx - X, sx = fx * fx * (3 - 2 * fx), X0 = X % P, X1 = (X + 1) % P;
          const a = hash(X0, Y0, seed + o), b = hash(X1, Y0, seed + o), c = hash(X0, Y1, seed + o), d = hash(X1, Y1, seed + o);
          out[y * N + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amp;
        }
      }
      tot += amp; amp *= gain;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const gray = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

  // A painter draws onto a colour canvas and a height canvas together; every shape wraps round the edges so the result tiles.
  function painter(N, seed) {
    const mk = () => { const c = document.createElement("canvas"); c.width = c.height = N; return c; };
    const cc = mk(), hc = mk(), g = cc.getContext("2d"), hg = hc.getContext("2d");
    let k = 0; const rnd = () => hash(k++, 17, seed);
    const wrap = (x, y, r, fn) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const X = x + ox, Y = y + oy; if (X + r < 0 || Y + r < 0 || X - r > N || Y - r > N) continue; fn(X, Y); } };
    const poly = (ctx, X, Y, pts) => { ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(X + px, Y + py) : ctx.moveTo(X + px, Y + py)); ctx.closePath(); ctx.fill(); };
    const P = {
      N, g, hg, rnd,
      // the base: two colours mixed by soft noise, with a speckle; height from the same noise
      base(c1, c2, scale = 4, contrast = 1.6, speck = 10, hs = 1) {
        const n = fbm(N, scale, 5, seed + 1), m = fbm(N, scale * 4, 3, seed + 2);
        const im = g.createImageData(N, N), ih = hg.createImageData(N, N);
        for (let i = 0; i < N * N; i++) {
          const t = Math.max(0, Math.min(1, (n[i] - 0.5) * contrast + 0.5)), c = mixc(c1, c2, t), s = (hash(i, 3, seed) - 0.5) * speck + (m[i] - 0.5) * speck * 1.5;
          im.data[i * 4] = c[0] + s; im.data[i * 4 + 1] = c[1] + s; im.data[i * 4 + 2] = c[2] + s * 0.8; im.data[i * 4 + 3] = 255;
          const hv = (0.35 + (n[i] - 0.5) * 0.5 * hs + (m[i] - 0.5) * 0.25 * hs) * 255;
          ih.data[i * 4] = ih.data[i * 4 + 1] = ih.data[i * 4 + 2] = hv; ih.data[i * 4 + 3] = 255;
        }
        g.putImageData(im, 0, 0); hg.putImageData(ih, 0, 0);
        return P;
      },
      // soft blotches of colour (painted look)
      blotches(n, cols, rmin, rmax, alpha = 0.18, hv = null) {
        for (let i = 0; i < n; i++) { const x = rnd() * N, y = rnd() * N, r = rmin + rnd() * (rmax - rmin), c = cols[(rnd() * cols.length) | 0];
          wrap(x, y, r, (X, Y) => { const gr = g.createRadialGradient(X, Y, 0, X, Y, r); gr.addColorStop(0, css(c, alpha)); gr.addColorStop(1, css(c, 0)); g.fillStyle = gr; g.fillRect(X - r, Y - r, r * 2, r * 2);
            if (hv !== null) { const hgr = hg.createRadialGradient(X, Y, 0, X, Y, r); hgr.addColorStop(0, gray(hv, alpha * 1.5)); hgr.addColorStop(1, gray(hv, 0)); hg.fillStyle = hgr; hg.fillRect(X - r, Y - r, r * 2, r * 2); } }); }
        return P;
      },
      // stones: faceted polygons with a lit top edge and a shadow, the same chunky style as the models
      stones(n, cols, rmin, rmax, flat = 1, hv = 230) {
        for (let i = 0; i < n; i++) {
          const x = rnd() * N, y = rnd() * N, r = rmin + rnd() * (rmax - rmin), c = cols[(rnd() * cols.length) | 0], m = 5 + ((rnd() * 3) | 0), rot = rnd() * 6.28;
          const pts = []; for (let j = 0; j < m; j++) { const a = rot + j / m * 6.283, rr = r * (0.7 + rnd() * 0.45); pts.push([Math.cos(a) * rr, Math.sin(a) * rr * flat]); }
          wrap(x, y, r * 1.6, (X, Y) => {
            g.fillStyle = "rgba(20,16,12,0.35)"; poly(g, X + r * 0.25, Y + r * 0.3, pts);
            g.fillStyle = css(c); poly(g, X, Y, pts);
            g.fillStyle = css(mixc(c, [255, 245, 225], 0.28)); poly(g, X - r * 0.12, Y - r * 0.14, pts.map(([px, py]) => [px * 0.62, py * 0.62]));
            hg.fillStyle = gray(hv * 0.75); poly(hg, X, Y, pts); hg.fillStyle = gray(hv); poly(hg, X - r * 0.1, Y - r * 0.1, pts.map(([px, py]) => [px * 0.6, py * 0.6]));
          });
        }
        return P;
      },
      // cracks: dark wandering lines pressed into the ground
      cracks(n, col, len, width = 1.2, alpha = 0.55) {
        for (let i = 0; i < n; i++) {
          let x = rnd() * N, y = rnd() * N, a = rnd() * 6.28; const pts = [[0, 0]]; let px = 0, py = 0;
          for (let s = 0; s < len; s++) { a += (rnd() - 0.5) * 1.1; px += Math.cos(a) * 4; py += Math.sin(a) * 4; pts.push([px, py]); if (rnd() < 0.12) { const b = a + (rnd() > 0.5 ? 1 : -1) * 1.2; pts.push([px + Math.cos(b) * 7, py + Math.sin(b) * 7], [px, py]); } }
          wrap(x, y, len * 4, (X, Y) => {
            for (const [ctx, st, w] of [[g, css(col, alpha), width], [hg, gray(20, 0.8), width * 1.4]]) { ctx.strokeStyle = st; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.beginPath(); pts.forEach(([qx, qy], j) => j ? ctx.lineTo(X + qx, Y + qy) : ctx.moveTo(X + qx, Y + qy)); ctx.stroke(); }
          });
        }
        return P;
      },
      // grass tufts seen from above: a burst of short tapered blades
      tufts(n, cols, size, hv = 200, alpha = 0.9) {
        for (let i = 0; i < n; i++) {
          const x = rnd() * N, y = rnd() * N, s = size * (0.6 + rnd() * 0.7), blades = 5 + ((rnd() * 6) | 0), c = cols[(rnd() * cols.length) | 0];
          const bl = []; for (let j = 0; j < blades; j++) { const a = rnd() * 6.283, l = s * (0.5 + rnd() * 0.6); bl.push([a, l]); }
          wrap(x, y, s * 1.2, (X, Y) => {
            g.fillStyle = "rgba(25,20,10,0.25)"; g.beginPath(); g.arc(X + s * 0.15, Y + s * 0.2, s * 0.45, 0, 6.283); g.fill();
            for (const [a, l] of bl) { const dx = Math.cos(a), dy = Math.sin(a), w = s * 0.11;
              const tri = [[-dy * w, dx * w], [dy * w, -dx * w], [dx * l, dy * l]];
              g.fillStyle = css(mixc(c, [240, 230, 170], hash(i, a * 100, seed) * 0.35), alpha); poly(g, X, Y, tri);
              hg.fillStyle = gray(hv, 0.8); poly(hg, X, Y, tri); }
          });
        }
        return P;
      },
      // leaves / litter: small rotated ellipses
      leaves(n, cols, size, hv = 150) {
        for (let i = 0; i < n; i++) { const x = rnd() * N, y = rnd() * N, s = size * (0.6 + rnd() * 0.8), a = rnd() * 3.14, c = cols[(rnd() * cols.length) | 0];
          wrap(x, y, s, (X, Y) => { g.fillStyle = css(c, 0.9); g.beginPath(); g.ellipse(X, Y, s, s * 0.45, a, 0, 6.283); g.fill(); hg.fillStyle = gray(hv, 0.7); hg.beginPath(); hg.ellipse(X, Y, s, s * 0.45, a, 0, 6.283); hg.fill(); }); }
        return P;
      },
      // puddles: dark wet patches with a lighter rim
      puddles(n, col, rmin, rmax) {
        for (let i = 0; i < n; i++) { const x = rnd() * N, y = rnd() * N, r = rmin + rnd() * (rmax - rmin), m = 9, pts = [];
          for (let j = 0; j < m; j++) { const a = j / m * 6.283, rr = r * (0.7 + rnd() * 0.5); pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.75]); }
          wrap(x, y, r * 1.5, (X, Y) => { g.fillStyle = "rgba(200,200,170,0.25)"; poly(g, X, Y, pts.map(([a, b]) => [a * 1.15, b * 1.15])); g.fillStyle = css(col, 0.9); poly(g, X, Y, pts); g.fillStyle = "rgba(190,210,200,0.18)"; poly(g, X - r * 0.2, Y - r * 0.25, pts.map(([a, b]) => [a * 0.4, b * 0.3])); hg.fillStyle = gray(25); poly(hg, X, Y, pts); }); }
        return P;
      },
      // straight bands (farm furrows, rock strata): period must divide N to tile
      bands(period, col, alpha, width, hv, wobble = 0) {
        for (let y = 0; y < N; y += period) {
          g.fillStyle = css(col, alpha); hg.fillStyle = gray(hv, 0.6);
          for (let x = 0; x < N; x += 4) { const o = wobble ? Math.sin((x / N) * 6.283 * 3 + y) * wobble + Math.sin((x / N) * 6.283 * 7 + y * 0.3) * wobble * 0.4 : 0; g.fillRect(x, y + o, 4, width); hg.fillRect(x, y + o, 4, width); }
        }
        return P;
      },
      // the finished layer: rgb colour with the height in alpha
      pixels() { const c = g.getImageData(0, 0, N, N).data, h = hg.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) c[i * 4 + 3] = h[i * 4]; return c; },
    };
    return P;
  }

  // One painted layer per kind of ground, in the order of A.T, plus "grit" for roads and yards.
  const LAYERS = [
    (P, N) => P.base([150, 124, 86], [124, 100, 70], 4, 1.8, 12).blotches(30, [[170, 140, 96], [96, 78, 56]], N * 0.04, N * 0.12, 0.25, 120)
      .cracks(26, [60, 44, 30], 18, 1.4).stones(140, [[132, 120, 104], [108, 96, 84], [150, 136, 112]], N * 0.006, N * 0.016, 0.8).stones(18, [[120, 110, 96]], N * 0.02, N * 0.035, 0.75),              // dirt
    (P, N) => P.base([132, 120, 72], [104, 96, 58], 4, 1.6, 12).blotches(30, [[150, 140, 80], [84, 80, 48]], N * 0.05, N * 0.12, 0.25, 140)
      .tufts(260, [[150, 140, 70], [128, 124, 60], [170, 150, 84]], N * 0.028).stones(50, [[124, 114, 98]], N * 0.006, N * 0.012),                                                                         // scrub
    (P, N) => P.base([80, 72, 46], [60, 54, 36], 4, 1.8, 10).blotches(30, [[100, 86, 50], [48, 44, 30]], N * 0.05, N * 0.12, 0.3, 110)
      .leaves(900, [[120, 86, 44], [96, 70, 40], [140, 104, 52], [84, 80, 44]], N * 0.009).tufts(70, [[92, 98, 50], [110, 108, 58]], N * 0.03).leaves(60, [[70, 54, 36]], N * 0.025, 210),                  // forest floor
    (P, N) => P.base([146, 120, 72], [124, 100, 62], 3, 1.4, 10).bands(N / 16, [96, 74, 44], 0.55, N / 40, 40, 1.5).bands(N / 16, [176, 150, 96], 0.3, N / 80, 200, 1.5)
      .tufts(120, [[150, 150, 70], [168, 150, 80]], N * 0.02, 210, 0.75),                                                                                                                                       // old farmland
    (P, N) => P.base([86, 80, 62], [62, 60, 50], 4, 1.6, 8).blotches(40, [[100, 92, 70], [50, 54, 48]], N * 0.05, N * 0.14, 0.35, 90).bands(N / 32, [70, 66, 52], 0.25, 2, 60, 3)
      .stones(120, [[110, 104, 92], [92, 88, 80]], N * 0.006, N * 0.014),                                                                                                                                       // river mud
    (P, N) => P.base([88, 96, 62], [66, 76, 54], 4, 1.8, 10).puddles(24, [52, 70, 64], N * 0.03, N * 0.07).tufts(260, [[104, 120, 60], [86, 108, 56], [126, 126, 66]], N * 0.035, 220),                // marsh
    (P, N) => P.base([118, 110, 100], [96, 90, 84], 4, 1.6, 14).blotches(20, [[80, 76, 72], [140, 130, 116]], N * 0.04, N * 0.12, 0.3, 120).cracks(20, [44, 40, 36], 16, 1.6)
      .stones(220, [[150, 144, 134], [128, 122, 114], [146, 84, 64], [112, 106, 98]], N * 0.006, N * 0.022, 0.7).tufts(30, [[110, 110, 60]], N * 0.02),                                                       // ruins: rubble
    (P, N) => P.base([96, 90, 84], [74, 70, 66], 4, 1.6, 14).blotches(20, [[56, 52, 48]], N * 0.05, N * 0.12, 0.35, 90).cracks(24, [36, 32, 30], 16, 1.8)
      .stones(300, [[132, 126, 118], [112, 106, 100], [128, 74, 58], [96, 92, 86]], N * 0.008, N * 0.03, 0.7),                                                                                                  // dense ruins
    (P, N) => P.base([156, 144, 128], [126, 116, 104], 3, 2, 14).bands(N / 16, [110, 98, 86], 0.4, N / 60, 60, 4).bands(N / 16, [180, 168, 150], 0.25, N / 100, 220, 4).cracks(30, [70, 62, 54], 14, 1.6)
      .stones(60, [[150, 140, 124], [130, 120, 108]], N * 0.01, N * 0.03, 0.8),                                                                                                                                 // bare rock
    (P, N) => P.base([226, 228, 222], [196, 202, 206], 4, 1.4, 6).blotches(30, [[180, 190, 204]], N * 0.04, N * 0.1, 0.3, 140).stones(30, [[140, 132, 120]], N * 0.006, N * 0.012),                    // snow
    (P, N) => P.base([136, 136, 136], [116, 116, 116], 8, 1.4, 26).stones(300, [[150, 150, 150], [104, 104, 104]], N * 0.004, N * 0.009, 0.8).cracks(20, [70, 70, 70], 12, 1.2, 0.5),                // grit
  ];
  K.GRIT = 10;
  K.layerSize = N => N;
  let layerCache = null;
  K.layers = N => {
    if (layerCache && layerCache.N === N) return layerCache.tex;
    const data = new Uint8Array(N * N * 4 * LAYERS.length);
    LAYERS.forEach((fn, i) => data.set(fn(painter(N, 1000 + i * 77), N).pixels(), i * N * N * 4));
    const t = new THREE.DataArrayTexture(data, N, N, LAYERS.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = 4; t.needsUpdate = true;
    layerCache = { N, tex: t };
    return t;
  };
  // small tileable noise for breaking up edges and repetition (4 independent channels)
  let noiseTex = null;
  K.noise = () => {
    if (noiseTex) return noiseTex;
    const N = 128, ch = [fbm(N, 4, 4, 51), fbm(N, 4, 4, 52), fbm(N, 2, 4, 53), fbm(N, 4, 4, 54)], d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.max(0, Math.min(255, (ch[c][i] - 0.5) * 2.2 * 255 + 128));
    noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
    return noiseTex;
  };
  K.paintPreview = N => LAYERS.map((fn, i) => { const p = painter(N, 1000 + i * 77); fn(p, N); return p.g.canvas.toDataURL(); });

  // ---------- the ground shader ----------
  // Each tile's kind of ground picks a painted layer; neighbouring layers blend through a noisy, height-aware edge.
  // Steep slopes turn to rock, roads and yards come from the painted road canvas, and the layer heights give the surface bumps.
  K.groundMaterial = ({ standard, cover, roads, w, h, grid = 1, scale }) => {
    const M = standard ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
    const U = { uLayers: { value: K.layers(standard ? 512 : 256) }, uCover: { value: cover }, uRoads: { value: roads }, uNoise: { value: K.noise() }, uMap: { value: new THREE.Vector2(w, h) }, uGrid: { value: grid }, uScale: { value: scale }, uBump: { value: standard ? 1.0 : 0.7 }, uTexN: { value: standard ? 512 : 256 } };
    M.userData.U = U;
    M.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vWN;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform highp sampler2DArray uLayers; uniform sampler2D uCover; uniform sampler2D uRoads; uniform sampler2D uNoise; uniform vec2 uMap; uniform float uGrid; uniform float uScale; uniform float uBump; uniform float uTexN;
varying vec3 vW; varying vec3 vWN;
float covAt(vec2 c) { ivec2 q = ivec2(clamp(c, vec2(0.0), uMap - 1.0)); return floor(texelFetch(uCover, q, 0).r * 255.0 + 0.5); }
vec3 pnArb(vec3 sp, vec3 sn, vec2 dH, float fd) { vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1) * fd; vec3 gr = sign(det) * (dH.x * r1 + dH.y * r2); return normalize(abs(det) * sn - gr); }`)
        .replace("#include <map_fragment>", `#include <map_fragment>
vec2 P = vW.xz;
vec4 nzA = texture2D(uNoise, P * 0.17);
vec4 nzB = texture2D(uNoise, P * 0.019 + vec2(0.37, 0.71));
vec2 Q = P * uGrid + (nzA.rg - 0.5) * 0.7 - 0.5;
vec2 ci = floor(Q), cf = fract(Q);
float l00 = covAt(ci), l10 = covAt(ci + vec2(1.0, 0.0)), l01 = covAt(ci + vec2(0.0, 1.0)), l11 = covAt(ci + vec2(1.0, 1.0));
vec2 tuv = P * uScale;
vec4 s00 = texture(uLayers, vec3(tuv, l00));
vec4 s10 = l10 == l00 ? s00 : texture(uLayers, vec3(tuv, l10));
vec4 s01 = l01 == l00 ? s00 : (l01 == l10 ? s10 : texture(uLayers, vec3(tuv, l01)));
vec4 s11 = l11 == l00 ? s00 : (l11 == l10 ? s10 : (l11 == l01 ? s01 : texture(uLayers, vec3(tuv, l11))));
vec4 bw0 = vec4((1.0 - cf.x) * (1.0 - cf.y), cf.x * (1.0 - cf.y), (1.0 - cf.x) * cf.y, cf.x * cf.y);
vec4 hh = vec4(s00.a, s10.a, s01.a, s11.a) * 0.55 + bw0;
float hm = max(max(hh.x, hh.y), max(hh.z, hh.w)) - 0.16;
vec4 bw = max(hh - hm, 0.0); bw /= (bw.x + bw.y + bw.z + bw.w);
vec4 gC = s00 * bw.x + s10 * bw.y + s01 * bw.z + s11 * bw.w;
float lm = bw.x >= max(bw.y, max(bw.z, bw.w)) ? l00 : (bw.y >= max(bw.z, bw.w) ? l10 : (bw.z >= bw.w ? l01 : l11));
vec4 gL = texture(uLayers, vec3(P * uScale * 0.31 + vec2(0.21, 0.63), lm));
gC.rgb = mix(gC.rgb, gL.rgb, 0.4 * smoothstep(0.25, 0.75, nzB.a));
gC.rgb *= 0.84 + nzB.b * 0.32;
float rk = smoothstep(0.9, 0.66, vWN.y);
if (rk > 0.001) { vec4 rr = texture(uLayers, vec3(vec2(P.x + P.y, vW.y * 2.2) * uScale * 1.2, 8.0)); gC = mix(gC, rr, rk); }
vec4 rd = texture2D(uRoads, vec2(P.x * uGrid / uMap.x, 1.0 - P.y * uGrid / uMap.y));
if (rd.a > 0.004) { float gr = texture(uLayers, vec3(tuv * 2.7, ${K.GRIT}.0)).r; gC.rgb = mix(gC.rgb, rd.rgb * (0.74 + gr * 0.52), rd.a); gC.a = mix(gC.a, 0.3 + gr * 0.35, rd.a); }
float gH = gC.a;
diffuseColor.rgb *= gC.rgb;`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
float tpp = length(fwidth(P * uScale)) * uTexN;
float bf = uBump * (1.0 - smoothstep(0.35, 1.1, tpp));
if (bf > 0.001) normal = pnArb(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)) * bf, faceDirection);`);
    };
    return M;
  };

  // ---------- water: a shallow-water simulation ----------
  // The "virtual pipes" model: every cell holds a depth of water and pushes it through four pipes to its neighbours,
  // driven by the difference in water height. Sources upstream are held at their level, outlets at theirs, so rivers run
  // between them; hollows fill, rain raises the level and the water spills where the banks are low.
  class WaterSim {
    constructor(w, h, b, d, fixed, active) {
      this.w = w; this.h = h; this.b = b; this.d = d; this.fixed = fixed;
      const n = w * h;
      this.fL = new Float32Array(n); this.fR = new Float32Array(n); this.fU = new Float32Array(n); this.fD = new Float32Array(n);
      this.vx = new Float32Array(n); this.vy = new Float32Array(n);
      this.act = Uint8Array.from(active); this.list = []; this.fixList = [];
      for (let i = 0; i < n; i++) { if (active[i]) this.list.push(i); if (fixed[i] === fixed[i]) this.fixList.push(i); }
      this.list = Int32Array.from(this.list);
      this.boost = 0; this.rain = 0; this.sinks = [];
    }
    step(dt) {
      const { w, h, b, d, fL, fR, fU, fD, act, list } = this, g = 9.8, damp = 0.985, n = w * h;
      for (let k = 0; k < list.length; k++) {
        const i = list[k], x = i % w, Hi = b[i] + d[i];
        let r = 0, l = 0, u = 0, dn = 0;
        if (x + 1 < w && act[i + 1]) r = Math.max(0, fR[i] * damp + dt * g * (Hi - b[i + 1] - d[i + 1]));
        if (x > 0 && act[i - 1]) l = Math.max(0, fL[i] * damp + dt * g * (Hi - b[i - 1] - d[i - 1]));
        if (i >= w && act[i - w]) u = Math.max(0, fU[i] * damp + dt * g * (Hi - b[i - w] - d[i - w]));
        if (i + w < n && act[i + w]) dn = Math.max(0, fD[i] * damp + dt * g * (Hi - b[i + w] - d[i + w]));
        const out = (r + l + u + dn) * dt;
        if (out > d[i]) { const s = out > 0 ? d[i] / out : 0; r *= s; l *= s; u *= s; dn *= s; }
        fR[i] = r; fL[i] = l; fU[i] = u; fD[i] = dn;
      }
      for (let k = 0; k < list.length; k++) {
        const i = list[k], x = i % w;
        const inR = x > 0 ? fR[i - 1] : 0, inL = x + 1 < w ? fL[i + 1] : 0, inD = i >= w ? fD[i - w] : 0, inU = i + w < n ? fU[i + w] : 0;
        const dv = (inR + inL + inD + inU - fR[i] - fL[i] - fU[i] - fD[i]) * dt;
        const nd = Math.max(0, d[i] + dv + this.rain * dt);
        const dm = Math.max(0.04, (d[i] + nd) * 0.5);
        this.vx[i] = ((inR - fL[i]) + (fR[i] - inL)) * 0.5 / dm;
        this.vy[i] = ((inD - fU[i]) + (fD[i] - inU)) * 0.5 / dm;
        d[i] = nd > 0.002 || this.rain ? nd : Math.max(0, nd - 0.0005);
      }
      for (const i of this.fixList) { const t = this.fixed[i] + this.boost * (this.outlet && this.outlet[i] ? 0.35 : 1); d[i] = Math.max(0, t - b[i]); }
      for (const s of this.sinks) d[s.i] = Math.max(0, d[s.i] - s.rate * dt);
      // floodwater soaks away and lakes settle back, slowly; rivers and lakes that run low are topped up by groundwater
      const d0 = this.d0; if (d0) for (let k = 0; k < list.length; k++) { const i = list[k], ex = d[i] - d0[i]; if (ex > 0) d[i] -= ex * 0.02 * dt + (d0[i] < 0.01 ? 0.003 * dt : 0); else if (d0[i] > 0.03) d[i] -= ex * 0.04 * dt; if (d[i] < 0) d[i] = 0; }
    }
  }
  K.WaterSim = WaterSim;

  // The water surface: flowing ripples and foam that follow the simulated current, deeper water darker,
  // shallow edges clear enough to see the bed, a sky sheen at low angles.
  K.waterMaterial = () => {
    const mat = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x7a8070, shininess: 80, transparent: true, opacity: 1 });
    const U = { uTime: { value: 0 }, uSky: { value: new THREE.Color(0xc9a77a) } };
    mat.userData.U = U;
    mat.extensions = { derivatives: true };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 flow; attribute vec2 wet; varying vec3 vFlow; varying vec2 vWet; varying vec2 vWp; uniform float uTime;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = flow; vWet = wet; vWp = position.xz;\ntransformed.y += (sin(position.x * 2.1 + uTime * 1.6) + sin(position.z * 2.6 - uTime * 1.2)) * 0.008 * smoothstep(0.05, 0.4, wet.x);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vFlow; varying vec2 vWet; varying vec2 vWp; uniform float uTime; uniform vec3 uSky;
float wh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
float wpat(vec2 p, vec2 d) { vec2 q = p * 6.0; vec2 e = d * 0.6; return (wn(q) + wn(q + e) + wn(q + 2.0 * e)) * 0.2 + (wn(q * 2.7 + 7.1) + wn(q * 2.7 + 7.1 + e * 2.0)) * 0.2; }
float wfield(vec2 p, vec2 d, float sp, float ph0, float ph1, float bl) { vec2 f = d * sp * 2.4; return mix(wpat(p - f * ph0, d), wpat(p - f * ph1 + 0.37, d), bl); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
vec2 wd = normalize(vFlow.xy + vec2(1e-4)); float wsp = vFlow.z; float wt = uTime * 0.45;
float ph0 = fract(wt), ph1 = fract(wt + 0.5), wbl = abs(1.0 - 2.0 * ph0);
float wfade = 1.0 - smoothstep(0.03, 0.11, length(fwidth(vWp)));
float wv = mix(0.5, wfield(vWp, wd, wsp, ph0, ph1, wbl), wfade);
vec2 dpx = dFdx(vWp), dpy = dFdy(vWp); float dvx = dFdx(wv), dvy = dFdy(wv), wdet = dpx.x * dpy.y - dpx.y * dpy.x;
vec2 wg = abs(wdet) > 1e-9 ? vec2(dvx * dpy.y - dvy * dpx.y, dpx.x * dvy - dpy.x * dvx) / wdet : vec2(0.0);
wg = clamp(wg, -3.0, 3.0);
float dep = vWet.x, shal = 1.0 - smoothstep(0.0, 0.45, dep);
vec3 wDeep = vec3(0.02, 0.045, 0.05), wShal = vec3(0.1, 0.12, 0.075);
diffuseColor.rgb = mix(wDeep, wShal, shal) * (0.9 + wv * 0.18);
float foam = smoothstep(0.66, 0.86, wv) * clamp(wsp * 0.7 + vWet.y, 0.0, 1.0) * (0.35 + shal * 0.8) + smoothstep(0.75, 1.0, shal) * smoothstep(0.55, 0.8, wn(vWp * 7.0 + wd * uTime * 0.6)) * 0.35 * wfade;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.48, 0.42), clamp(foam, 0.0, 0.75));
diffuseColor.a = mix(0.97, 0.5, shal * shal) * smoothstep(0.0, 0.025, dep);`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
normal = normalize((viewMatrix * vec4(normalize(vec3(-wg.x * 0.03, 1.0, -wg.y * 0.03)), 0.0)).xyz);`)
        .replace("#include <tonemapping_fragment>", `float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky * 0.55, fres * 0.6);
#include <tonemapping_fragment>`);
    };
    return mat;
  };
})();
