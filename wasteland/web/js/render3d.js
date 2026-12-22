// Ashland: 3D drawing with three.js. The ground is one textured height mesh; ruins and trees are instanced in chunks;
// buildings are instanced per type; settlers walk real routes along roads and paths.
(() => {
  const A = ASH, T = A.T, B = A.B, THREE = window.THREE;
  const PX = 12;           // ground texture pixels per tile
  const CHUNK = 32;        // tiles per side of a ruins/trees chunk
  const V3 = THREE.Vector3, M4 = THREE.Matrix4, Q = THREE.Quaternion;

  const R = A.R = { cam: { x: 80, y: 80, z: 1.6, rot: 0.6 }, t: 0, walkers: [], dark: 0 };
  const gfx = (() => { try { return localStorage.getItem("ashland.gfx") || "high"; } catch { return "high"; } })();
  R.gfx = gfx;
  R.setGfx = v => { try { localStorage.setItem("ashland.gfx", v); } catch {} location.reload(); };

  // ---------- setup ----------
  R.init = (canvas, overlay) => {
    R.cv = canvas; R.ov = overlay; R.og = overlay.getContext("2d");
    const r = R.renderer = new THREE.WebGLRenderer({ canvas, antialias: gfx === "high", powerPreference: "high-performance" });
    r.setPixelRatio(Math.min(gfx === "high" ? 2 : 1, window.devicePixelRatio || 1));
    r.shadowMap.enabled = gfx === "high";
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    R.scene = new THREE.Scene();
    R.camera = new THREE.PerspectiveCamera(38, 1, 0.3, 600);
    R.hemi = new THREE.HemisphereLight(0xdfe0d8, 0x5a4632, 1.0);
    R.sun = new THREE.DirectionalLight(0xffe2b0, 2.0);
    R.sun.castShadow = gfx === "high";
    R.sun.shadow.mapSize.set(2048, 2048);
    R.sun.shadow.bias = -0.0006; R.sun.shadow.normalBias = 0.03;
    R.scene.add(R.hemi, R.sun, R.sun.target);
    R.fire = new THREE.PointLight(0xff8a30, 0, 9, 1.6);
    R.scene.add(R.fire);
    R.scene.fog = new THREE.Fog(0xc9a77a, 60, 260);
    R.resize();
  };
  R.resize = () => {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    R.W = w; R.H = h;
    R.renderer.setSize(w, h, false);
    R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
    R.ov.width = w * dpr; R.ov.height = h * dpr; R.dpr = dpr;
  };

  // ---------- shared materials ----------
  // Weathering: every face of every building gets dirt streaks, stains and a darker, dusty base
  const grime = (() => {
    const N = 128, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    const im = g.createImageData(N, N), d = im.data;
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, f) => { const X = Math.floor(x * f), Y = Math.floor(y * f), fx = x * f - X, fy = y * f - Y, m = f, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = hash(X % m, Y % m), b = hash((X + 1) % m, Y % m), cc = hash(X % m, (Y + 1) % m), dd = hash((X + 1) % m, (Y + 1) % m); return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + dd) * sx * sy; };
    const streak = []; for (let x = 0; x < N; x++) streak.push(hash(x, 999) > 0.82 ? 0.5 + hash(x, 7) * 0.5 : 0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N; // v = 0 is the top of the face (canvas y down; texture flipped so v=1 is up)
      let k = 0.93 + (vn(u, v, 4) - 0.5) * 0.12 + (vn(u, v, 16) - 0.5) * 0.08 + (hash(x, y) - 0.5) * 0.06;
      k -= streak[x] * 0.14 * Math.max(0, 1 - v * 1.4) * (0.6 + 0.4 * vn(u, v, 32)); // rain streaks running down from the top
      k -= Math.max(0, v - 0.72) / 0.28 * 0.2 * (0.7 + 0.3 * vn(u, v, 12)); // dust and splash at the base
      const t = Math.max(0, Math.min(1, k)) * 255;
      d[(y * N + x) * 4] = t; d[(y * N + x) * 4 + 1] = t * 0.985; d[(y * N + x) * 4 + 2] = t * 0.96; d[(y * N + x) * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping; return tx;
  })();
  const Body = gfx === "high" ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
  const bodyOpts = gfx === "high" ? { vertexColors: true, map: grime, roughness: 0.86, metalness: 0.04 } : { vertexColors: true, map: grime };
  const MAT = {
    body: new Body(bodyOpts),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    ghost: new THREE.MeshLambertMaterial({ vertexColors: true, map: grime, transparent: true, opacity: 0.55, depthWrite: false }),
    ghostGlow: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }),
  };

  // ---------- geometry helpers ----------
  const col = new THREE.Color();
  function prism() { // triangular prism, ridge along x, base 1x1 at y=0, height 1
    const g = new THREE.BufferGeometry();
    const v = [-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5, -.5, 1, 0, .5, 1, 0];
    const f = [0, 4, 1, 1, 4, 5, 3, 2, 4, 2, 5, 4, 0, 3, 4, 1, 5, 2, 0, 1, 2, 0, 2, 3];
    const p = [], uv = []; for (const i of f) { p.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); uv.push(v[i * 3] + 0.5 + v[i * 3 + 2] * 0.5, v[i * 3 + 1]); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  const PRIM = {
    b: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    c: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
    t: () => new THREE.CylinderGeometry(0.32, 0.5, 1, 10).translate(0, 0.5, 0), // tapered (cooling tower)
    k: () => new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0),
    p: () => new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    r: prism,
    s: () => new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
    h: () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), // dome
    q: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0), // half pipe along x
  };
  const primCache = {};
  // part: [type, colour, x, y, z, w, h, d, ry, rx, rz]; x,z = centre; y = bottom
  function partGeom(p) {
    const [t, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0] = p;
    const g = (primCache[t] ||= PRIM[t]()).clone();
    const g2 = g.index ? g.toNonIndexed() : g;
    const m = new M4().compose(new V3(x, y, z), new Q().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(w, h, d));
    if (t === "q") m.multiply(new M4().makeTranslation(0, 0, 0));
    g2.applyMatrix4(m);
    const n = g2.attributes.position.count, cols = new Float32Array(n * 3);
    col.set(c);
    for (let i = 0; i < n; i++) { const shade = 1 - ((i * 7919) % 13) / 140; cols[i * 3] = col.r * shade; cols[i * 3 + 1] = col.g * shade; cols[i * 3 + 2] = col.b * shade; }
    g2.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    if (!g2.attributes.uv) g2.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    return g2;
  }
  function merge(parts) {
    if (!parts.length) return null;
    const gs = parts.map(partGeom);
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); cl.set(g.attributes.color.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; g.dispose(); }
    const m = new THREE.BufferGeometry();
    m.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    m.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    m.setAttribute("color", new THREE.BufferAttribute(cl, 3));
    m.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    m.computeBoundingSphere();
    return m;
  }

  // ---------- building models ----------
  const C = { metal: 0x7d776c, metalD: 0x4f4a42, rust: 0xa4532a, rustL: 0xc76d35, wood: 0x7a5634, woodL: 0x9b7146, canvas: 0xc4b28a, canvasD: 0x968460,
    dark: 0x2a2520, red: 0xa8382e, olive: 0x6c6e3c, oliveD: 0x55572f, conc: 0xa39d90, concD: 0x6e695f, green: 0x88a650, gold: 0xc9a24a, wat: 0x4e7684, white: 0xd9d2c3,
    brick: 0x9a5a3c, soil: 0x5a4630, glass: 0x8fb8a8, win: 0xffcf80, cyan: 0x8ff0ff, pink: 0xff7aa0, lamp: 0xffe0a0, purple: 0xd890ff };
  // windows around a box: floors x per side
  function windows(out, cx, cz, w, d, y0, floors, fh, per, colr = C.win) {
    for (let f = 0; f < floors; f++) for (let k = 0; k < per; k++) {
      const u = (k + 0.5) / per - 0.5, y = y0 + f * fh + fh * 0.3, ww = w / per * 0.45, wd = d / per * 0.45, hh = fh * 0.42;
      if ((f * 3 + k * 7) % 5 === 4) continue; // some windows are boarded up
      out.push(["b", colr, cx + u * w, y, cz + d / 2 + 0.005, ww, hh, 0.02]);
      out.push(["b", colr, cx + u * w, y, cz - d / 2 - 0.005, ww, hh, 0.02]);
      out.push(["b", colr, cx + w / 2 + 0.005, y, cz + u * d, 0.02, hh, wd]);
      out.push(["b", colr, cx - w / 2 - 0.005, y, cz + u * d, 0.02, hh, wd]);
    }
  }
  // Each returns { body: [...parts], glow: [...parts], anim: [{ parts, pivot, axis, speed }] }
  const MODELS = {
    // ---- the seat of your people, stage by stage ----
    hub: () => { // Campfire: stone ring, log benches, two tents and a tarp lean-to
      const b = [["c", 0x3a332c, 1, 0, 1, 0.42, 0.03, 0.42]], g = [];
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; b.push(["s", k % 2 ? 0x8a8378 : 0x6e695f, 1 + Math.cos(a) * 0.2, -0.02, 1 + Math.sin(a) * 0.2, 0.09, 0.07, 0.09]); }
      b.push(["c", C.wood, 1, 0.03, 1, 0.035, 0.36, 0.035, 0.6, 0, 1.2], ["c", C.woodL, 1, 0.03, 1, 0.035, 0.36, 0.035, -0.9, 0, 1.25], ["c", 0x4a3c2a, 1, 0.03, 1, 0.03, 0.32, 0.03, 2.2, 0, 1.2]);
      // cooking tripod and pot
      for (let k = 0; k < 3; k++) { const a = k * 2.094; b.push(["c", 0x5a4632, 1 + Math.cos(a) * 0.17, 0, 1 + Math.sin(a) * 0.17, 0.018, 0.5, 0.018, 0, -Math.sin(a) * 0.3, Math.cos(a) * 0.3]); }
      b.push(["c", 0x2a2826, 1, 0.24, 1, 0.12, 0.08, 0.12]);
      // log benches
      b.push(["c", C.wood, 1.31, 0.06, 1.48, 0.11, 0.62, 0.11, 0, 0, Math.PI / 2], ["c", 0x8a6238, 0.52, 0.06, 0.725, 0.11, 0.55, 0.11, Math.PI / 2, 0, Math.PI / 2], ["b", C.woodL, 1.5, 0, 1.38, 0.3, 0.12, 0.14, 0.5]);
      // tents
      b.push(["r", C.canvas, 0.42, 0, 0.4, 0.66, 0.46, 0.56, 0.25], ["r", 0x8a7a58, 0.42, 0.02, 0.4, 0.68, 0.04, 0.6, 0.25], ["b", 0xa89870, 0.36, 0.3, 0.34, 0.16, 0.12, 0.01, 0.25, 0.7]);
      b.push(["r", 0x8f8a68, 1.55, 0, 0.42, 0.6, 0.42, 0.52, -0.3], ["c", C.wood, 1.84, 0, 0.32, 0.025, 0.5, 0.025]);
      // tarp lean-to with crates
      b.push(["c", C.wood, 1.25, 0, 1.75, 0.04, 0.55, 0.04], ["c", C.wood, 1.85, 0, 1.75, 0.04, 0.55, 0.04], ["b", 0x5f7060, 1.55, 0.5, 1.62, 0.72, 0.02, 0.48, 0, 0.35],
        ["b", C.woodL, 1.4, 0, 1.85, 0.22, 0.2, 0.2], ["b", C.wood, 1.65, 0, 1.86, 0.2, 0.16, 0.18, 0.3], ["b", C.woodL, 1.45, 0.2, 1.86, 0.16, 0.14, 0.16, 0.2], ["c", C.rust, 1.85, 0, 1.4, 0.18, 0.3, 0.18], ["c", 0x4f6a72, 0.35, 0, 1.6, 0.18, 0.3, 0.18], ["c", C.rustL, 0.55, 0, 1.75, 0.16, 0.26, 0.16]);
      g.push(["s", 0xff9a40, 1, 0.02, 1, 0.22, 0.06, 0.22]);
      return { body: b, glow: g };
    },
    hall: () => { // Meeting hall: log longhouse with a steep roof, porch, banner and fire pit
      const b = [], g = [], W = 1.6, D = 1.0, cz = 0.8;
      b.push(["b", 0x6e695f, 1, 0, cz, W + 0.08, 0.08, D + 0.08]);
      for (let k = 0; k < 6; k++) b.push(["c", k % 2 ? C.wood : 0x8a6238, 1 + W / 2, 0.08 + k * 0.1 + 0.05, cz + D / 2 - 0.02, 0.1, W, 0.1, 0, 0, Math.PI / 2], ["c", k % 2 ? 0x8a6238 : C.wood, 1 + W / 2, 0.08 + k * 0.1 + 0.05, cz - D / 2 + 0.02, 0.1, W, 0.1, 0, 0, Math.PI / 2]);
      b.push(["b", C.wood, 1, 0.08, cz, W - 0.04, 0.6, D - 0.06]);
      b.push(["r", 0x5a4a38, 1, 0.68, cz, W + 0.22, 0.62, D + 0.24], ["r", 0x3e342a, 1, 1.29, cz, W + 0.24, 0.03, 0.1]);
      for (const x of [0.2 - 0.04, 1.84]) b.push(["r", C.woodL, x, 0.68, cz, 0.02, 0.56, D - 0.04]);
      for (const x of [0.12, 1.88]) for (const z of [cz - D / 2, cz + D / 2]) b.push(["c", 0x5a4632, x, 0, z, 0.08, 0.72, 0.08]);
      // porch
      b.push(["b", C.woodL, 1, 0, cz + D / 2 + 0.17, 0.8, 0.06, 0.32], ["c", C.wood, 0.66, 0.06, cz + D / 2 + 0.3, 0.04, 0.42, 0.04], ["c", C.wood, 1.34, 0.06, cz + D / 2 + 0.3, 0.04, 0.42, 0.04], ["b", 0x5a4a38, 1, 0.48, cz + D / 2 + 0.2, 0.86, 0.03, 0.38, 0, 0.25]);
      b.push(["b", C.dark, 1, 0.08, cz + D / 2 + 0.03, 0.26, 0.4, 0.02], ["b", 0x5a4632, 1, 0.08, cz + D / 2 + 0.035, 0.32, 0.44, 0.015]);
      for (const x of [0.45, 1.55]) { b.push(["b", 0x4a3c2a, x, 0.26, cz + D / 2 + 0.04, 0.22, 0.2, 0.015]); g.push(["b", C.win, x, 0.28, cz + D / 2 + 0.045, 0.16, 0.14, 0.015]); }
      // banner, brazier, stores
      b.push(["c", 0x4a3c2a, 0.18, 0, 1.78, 0.03, 1.3, 0.03], ["b", C.red, 0.31, 0.9, 1.78, 0.24, 0.34, 0.01], ["b", C.gold, 0.31, 1.0, 1.785, 0.08, 0.08, 0.01]);
      b.push(["c", 0x3a332c, 1.55, 0, 1.75, 0.26, 0.14, 0.26], ["c", 0x2a2826, 1.55, 0.14, 1.75, 0.3, 0.04, 0.3]);
      b.push(["b", C.woodL, 1.85, 0, 1.5, 0.18, 0.16, 0.18], ["c", C.rust, 0.5, 0, 1.75, 0.16, 0.24, 0.16], ["c", 0x8a6238, 1.9, 0.02, 0.2, 0.08, 0.3, 0.08, 0, Math.PI / 2], ["c", 0x9b7146, 1.9, 0.1, 0.2, 0.08, 0.3, 0.08, 0, Math.PI / 2]);
      g.push(["s", 0xff9a40, 1.55, 0.15, 1.75, 0.2, 0.06, 0.2]);
      return { body: b, glow: g };
    },
    townhall: () => { // Town hall: two storeys of brick, a clock tower and a columned door
      const b = [], g = [], W = 1.7, D = 1.15, cz = 0.85, H = 0.9;
      b.push(["b", C.concD, 1, 0, cz, W + 0.1, 0.1, D + 0.1], ["b", C.brick, 1, 0.1, cz, W, H, D], ["b", 0xc8c0b0, 1, 0.1 + H * 0.5 - 0.02, cz, W + 0.03, 0.04, D + 0.03], ["b", 0xc8c0b0, 1, 0.1 + H, cz, W + 0.08, 0.06, D + 0.08]);
      b.push(["p", 0x4a4a50, 1, 0.16 + H, cz, W * 1.05, 0.42, D * 1.08]);
      for (const x of [0.15 + 0.03, 1.82]) for (const z of [cz - D / 2 - 0.01, cz + D / 2 + 0.01]) b.push(["b", 0xc8c0b0, x, 0.1, z, 0.06, H, 0.04]);
      for (let f = 0; f < 2; f++) for (const x of [0.3, 0.55, 1.45, 1.7]) {
        const y = 0.2 + f * H * 0.5, z = cz + D / 2;
        b.push(["b", 0xe0d8c8, x, y - 0.03, z + 0.01, 0.17, 0.28, 0.02], ["b", 0xc8c0b0, x, y - 0.05, z + 0.025, 0.2, 0.025, 0.04]);
        g.push(["b", C.win, x, y, z + 0.022, 0.12, 0.22, 0.01]);
        b.push(["b", 0xe0d8c8, x, y - 0.03, cz - D / 2 - 0.01, 0.17, 0.28, 0.02]); g.push(["b", C.win, x, y, cz - D / 2 - 0.022, 0.12, 0.22, 0.01]);
      }
      // portico
      b.push(["b", 0xc8c0b0, 1, 0, cz + D / 2 + 0.2, 0.7, 0.05, 0.4], ["b", 0xb8b0a0, 1, 0, cz + D / 2 + 0.43, 0.7, 0.025, 0.08]);
      for (const x of [0.72, 0.9, 1.1, 1.28]) b.push(["c", 0xe8e0d0, x, 0.05, cz + D / 2 + 0.32, 0.06, 0.5, 0.06]);
      b.push(["b", 0xe0d8c8, 1, 0.55, cz + D / 2 + 0.2, 0.72, 0.06, 0.42], ["r", 0xd8d0c0, 1, 0.61, cz + D / 2 + 0.22, 0.4, 0.16, 0.72, Math.PI / 2], ["b", 0x3a2a20, 1, 0.1, cz + D / 2 + 0.01, 0.24, 0.4, 0.02]);
      // clock tower
      const tz = cz - 0.05;
      b.push(["b", C.brick, 1, 0.1 + H, tz, 0.42, 0.85, 0.42], ["b", 0xc8c0b0, 1, 0.95 + H, tz, 0.48, 0.05, 0.48], ["b", 0xd8d0c0, 1, 1.0 + H, tz, 0.36, 0.3, 0.36]);
      for (const [x, z] of [[0.83, tz - 0.17], [1.17, tz - 0.17], [0.83, tz + 0.17], [1.17, tz + 0.17]]) b.push(["b", 0xc8c0b0, x, 1.0 + H, z, 0.04, 0.3, 0.04]);
      b.push(["p", 0x3e5a54, 1, 1.3 + H, tz, 0.5, 0.5, 0.5], ["c", C.dark, 1, 1.78 + H, tz, 0.015, 0.25, 0.015], ["b", C.red, 1.07, 1.92 + H, tz, 0.12, 0.08, 0.01]);
      for (const [x, z, ry] of [[1, tz + 0.215, 0], [1, tz - 0.215, 0], [1.215, tz, Math.PI / 2], [0.785, tz, Math.PI / 2]]) { b.push(["c", 0xf0ead8, x, 0.56 + H, z, 0.24, 0.015, 0.24, 0, ry ? 0 : Math.PI / 2, ry ? Math.PI / 2 : 0]); b.push(["b", C.dark, x, 0.62 + H, z, 0.012, 0.09, 0.02, ry]); }
      for (const [x, z] of [[0.62, 1.88], [1.38, 1.88]]) { b.push(["c", C.dark, x, 0, z, 0.03, 0.6, 0.03]); g.push(["s", C.lamp, x, 0.58, z, 0.08, 0.08, 0.08]); }
      return { body: b, glow: g };
    },
    cityhall: () => { // City hall: stone podium, portico of columns, pediment and a dome
      const b = [], g = [], st = 0xd8d0be, stL = 0xe8e0d0, stD = 0xb5ad9c;
      b.push(["b", stD, 1, 0, 1, 1.94, 0.1, 1.94], ["b", st, 1, 0.1, 0.95, 1.8, 0.08, 1.6]);
      for (let k = 0; k < 3; k++) b.push(["b", stL, 1, 0.1 + k * 0.03, 1.77 + 0.06 - k * 0.06, 1.1, 0.03, 0.1]);
      b.push(["b", st, 1, 0.18, 0.8, 1.7, 0.95, 1.1], ["b", stL, 1, 1.13, 0.8, 1.76, 0.07, 1.16], ["b", stD, 1, 0.18, 0.8, 1.74, 0.08, 1.14]);
      for (let f = 0; f < 2; f++) for (const x of [0.25, 0.45, 1.55, 1.75]) { const y = 0.32 + f * 0.42; b.push(["b", stL, x, y - 0.03, 1.36, 0.14, 0.27, 0.02]); g.push(["b", C.win, x, y, 1.37, 0.1, 0.22, 0.01]); g.push(["b", C.win, x, y, 0.24, 0.1, 0.22, 0.01]); }
      for (let k = 0; k < 6; k++) { const x = 0.6 + k * 0.16; b.push(["c", stL, x, 0.18, 1.55, 0.08, 0.9, 0.08], ["b", st, x, 0.18, 1.55, 0.1, 0.04, 0.1], ["b", st, x, 1.04, 1.55, 0.1, 0.05, 0.1]); }
      b.push(["b", stL, 1, 1.08, 1.5, 1.0, 0.08, 0.36], ["r", st, 1, 1.16, 1.5, 0.36, 0.24, 1.0, Math.PI / 2], ["b", 0x4a3020, 1, 0.18, 1.36, 0.22, 0.45, 0.02]);
      // drum and dome
      b.push(["c", st, 1, 1.2, 0.75, 0.75, 0.32, 0.75], ["c", stL, 1, 1.5, 0.75, 0.8, 0.04, 0.8]);
      for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; b.push(["c", stL, 1 + Math.cos(a) * 0.38, 1.2, 0.75 + Math.sin(a) * 0.38, 0.04, 0.3, 0.04]); }
      b.push(["h", 0x5f8a7c, 1, 1.54, 0.75, 0.74, 0.55, 0.74], ["c", stL, 1, 1.81, 0.75, 0.14, 0.12, 0.14], ["k", 0x5f8a7c, 1, 1.93, 0.75, 0.16, 0.16, 0.16], ["c", C.dark, 1, 2.09, 0.75, 0.012, 0.3, 0.012], ["b", C.red, 1.08, 2.28, 0.75, 0.14, 0.09, 0.01]);
      g.push(["c", C.win, 1, 1.3, 0.75, 0.78, 0.08, 0.78]);
      for (const [x, z] of [[0.3, 1.88], [1.7, 1.88]]) { b.push(["c", C.dark, x, 0.1, z, 0.03, 0.55, 0.03], ["b", C.dark, x, 0.6, z, 0.12, 0.02, 0.02]); g.push(["s", C.lamp, x - 0.06, 0.55, z, 0.06, 0.06, 0.06], ["s", C.lamp, x + 0.06, 0.55, z, 0.06, 0.06, 0.06]); }
      return { body: b, glow: g };
    },

    // ---- homes ----
    tent: () => ({ body: [["r", C.canvas, 0.45, 0, 0.5, 0.72, 0.46, 0.62], ["r", 0x8a7a58, 0.45, 0, 0.5, 0.74, 0.04, 0.66], ["b", 0xa89870, 0.32, 0.26, 0.38, 0.18, 0.13, 0.012, 0, 0.72],
      ["r", C.dark, 0.815, 0, 0.5, 0.02, 0.32, 0.26], ["c", C.wood, 0.83, 0, 0.5, 0.022, 0.56, 0.022], ["c", C.wood, 0.08, 0, 0.5, 0.022, 0.52, 0.022],
      ["b", 0xb8b0a0, 0.98, 0, 0.5, 0.02, 0.03, 0.02], ["c", 0xc8b898, 0.98, 0, 0.5, 0.007, 0.58, 0.007, 0, 0, 0.26],
      ["b", C.woodL, 0.82, 0, 0.16, 0.16, 0.13, 0.13, 0.4], ["c", 0x5f7060, 0.8, 0.05, 0.9, 0.1, 0.22, 0.1, 0, 0, Math.PI / 2], ["c", C.rust, 0.14, 0, 0.88, 0.09, 0.14, 0.09],
      ["c", 0x3a332c, 0.88, 0, 0.88, 0.14, 0.02, 0.14], ["c", C.wood, 0.88, 0.02, 0.88, 0.02, 0.12, 0.02, 0.5, 0, 1.4]], glow: [] }),
    shack: () => { const b = [], g = [];
      // corrugated sheet walls: panels of slightly different metal, some rusted
      const cols = [C.metal, 0x8a8274, C.rust, 0x6f6a60, C.metal, 0x958a7a];
      for (let k = 0; k < 4; k++) b.push(["b", cols[k], 0.17 + k * 0.17, 0, 0.8, 0.17, 0.48 - k * 0.02, 0.02], ["b", cols[k + 2], 0.17 + k * 0.17, 0, 0.2, 0.17, 0.44 + k * 0.01, 0.02]);
      b.push(["b", 0x6f6a60, 0.5, 0, 0.5, 0.7, 0.44, 0.58], ["b", cols[1], 0.855, 0, 0.5, 0.02, 0.46, 0.6], ["b", C.rust, 0.145, 0, 0.5, 0.02, 0.42, 0.6]);
      for (let k = 0; k < 6; k++) b.push(["b", k % 3 ? 0x8a8274 : C.rustL, 0.5, 0.435 + k * 0.016, 0.14 + k * 0.125, 0.86, 0.025, 0.13, 0, -0.12]);
      b.push(["b", 0x5a5248, 0.5, 0.44, 0.5, 0.06, 0.05, 0.64]);
      b.push(["b", 0x5a4632, 0.34, 0, 0.815, 0.2, 0.36, 0.02], ["b", 0x3a2e22, 0.34, 0, 0.822, 0.16, 0.33, 0.012], ["b", 0xb0a890, 0.4, 0.17, 0.83, 0.02, 0.02, 0.02]);
      b.push(["b", 0x4a3c2a, 0.68, 0.18, 0.815, 0.2, 0.17, 0.02], ["b", C.wood, 0.68, 0.16, 0.83, 0.22, 0.02, 0.03]); g.push(["b", C.win, 0.68, 0.2, 0.823, 0.15, 0.12, 0.01]);
      b.push(["c", C.metalD, 0.25, 0.4, 0.3, 0.05, 0.36, 0.05], ["k", C.metalD, 0.25, 0.76, 0.3, 0.09, 0.05, 0.09]);
      b.push(["c", C.rust, 0.92, 0, 0.82, 0.14, 0.22, 0.14], ["b", 0x8a6238, 0.92, 0, 0.3, 0.12, 0.08, 0.36], ["b", 0x9b7146, 0.92, 0.08, 0.3, 0.11, 0.07, 0.34], ["b", 0x7a6a52, 0.08, 0, 0.5, 0.1, 0.03, 0.5]);
      return { body: b, glow: g }; },
    house: () => { const b = [], g = [], fz = 0.78, bz = 0.22;
      b.push(["b", 0x8a8378, 0.5, 0, 0.5, 0.76, 0.06, 0.6], ["b", 0xb8a888, 0.5, 0.06, 0.5, 0.72, 0.42, 0.56]);
      for (let k = 0; k < 5; k++) b.push(["b", 0x9e9076, 0.5, 0.1 + k * 0.08, 0.5, 0.725, 0.008, 0.565]); // clapboard lines
      for (const x of [0.14, 0.86]) for (const z of [bz, fz]) b.push(["b", 0xe0d8c8, x, 0.06, z, 0.03, 0.42, 0.03]);
      b.push(["r", 0x7a3a2e, 0.5, 0.48, 0.5, 0.86, 0.3, 0.72], ["r", 0x5a2a22, 0.5, 0.77, 0.5, 0.88, 0.02, 0.08], ["r", 0xe0d8c8, 0.075, 0.48, 0.5, 0.01, 0.28, 0.6], ["r", 0xe0d8c8, 0.925, 0.48, 0.5, 0.01, 0.28, 0.6]);
      b.push(["b", C.brick, 0.72, 0.5, 0.36, 0.1, 0.4, 0.1], ["b", 0x6e4a3a, 0.72, 0.9, 0.36, 0.12, 0.03, 0.12]);
      // porch
      b.push(["b", C.woodL, 0.5, 0, 0.87, 0.6, 0.05, 0.18], ["b", 0x8a6238, 0.5, 0, 0.98, 0.3, 0.025, 0.05], ["c", 0xe0d8c8, 0.24, 0.05, 0.94, 0.025, 0.28, 0.025], ["c", 0xe0d8c8, 0.76, 0.05, 0.94, 0.025, 0.28, 0.025], ["b", 0x5a2a22, 0.5, 0.33, 0.88, 0.64, 0.025, 0.22, 0, 0.2]);
      b.push(["b", 0xe0d8c8, 0.5, 0.06, fz + 0.01, 0.17, 0.3, 0.02], ["b", 0x5a3a2a, 0.5, 0.06, fz + 0.016, 0.13, 0.27, 0.012]);
      for (const x of [0.25, 0.75]) { b.push(["b", 0xe0d8c8, x, 0.17, fz + 0.01, 0.15, 0.16, 0.02], ["b", 0x4a5a48, x - 0.1, 0.17, fz + 0.012, 0.04, 0.16, 0.012], ["b", 0x4a5a48, x + 0.1, 0.17, fz + 0.012, 0.04, 0.16, 0.012]); g.push(["b", C.win, x, 0.185, fz + 0.02, 0.11, 0.12, 0.01]); }
      for (const z of [0.4, 0.62]) { b.push(["b", 0xe0d8c8, 0.865, 0.17, z, 0.02, 0.16, 0.13]); g.push(["b", C.win, 0.875, 0.185, z, 0.01, 0.12, 0.09]); }
      b.push(["b", 0x5a4632, 0.05, 0, 0.95, 0.03, 0.14, 0.03], ["b", 0x5a4632, 0.95, 0, 0.95, 0.03, 0.14, 0.03], ["b", 0x7a5a3a, 0.14, 0.09, 0.97, 0.18, 0.02, 0.01], ["b", 0x7a5a3a, 0.86, 0.09, 0.97, 0.18, 0.02, 0.01]);
      b.push(["c", 0x5a6a50, 0.1, 0, 0.12, 0.14, 0.12, 0.14], ["s", 0x6c7a40, 0.9, 0, 0.12, 0.16, 0.12, 0.16]);
      return { body: b, glow: g }; },
    flats: () => { const b = [], g = [], W = 1.6, F = 4, fh = 0.4;
      b.push(["b", C.concD, 1, 0, 1, 1.7, 0.12, 1.7], ["b", 0xa8a294, 1, 0.12, 1, W, F * fh, W], ["b", 0x8e887c, 1, 0.12, 1, W + 0.01, 0.36, W + 0.01]);
      for (let f = 1; f < F; f++) b.push(["b", 0x8e887c, 1, 0.12 + f * fh - 0.02, 1, W + 0.03, 0.03, W + 0.03]);
      b.push(["b", C.concD, 1, 0.12 + F * fh, 1, W + 0.06, 0.1, W + 0.06], ["b", 0x8e887c, 1, 0.12 + F * fh, 1, W - 0.1, 0.05, W - 0.1]);
      // windows with frames on all sides, balconies on the front
      for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
        const u = 0.2 + k * 0.4 + 0.2 - 0.2, y = 0.12 + f * fh + 0.1, x = 0.4 + k * 0.4;
        if (f === 0 && (k === 1 || k === 2)) continue;
        const lit = (f * 3 + k * 7) % 5 !== 4;
        for (const [px, pz, rx] of [[x, 1.81, 0], [x, 0.19, 0], [1.81, x, 1], [0.19, x, 1]]) {
          const fw = rx ? [0.025, 0.24, 0.2] : [0.2, 0.24, 0.025];
          b.push(["b", 0x5a5650, px, y - 0.01, pz, ...fw]);
          if (lit) g.push(["b", C.win, px + (rx ? (px > 1 ? 0.008 : -0.008) : 0), y + 0.01, pz + (rx ? 0 : (pz > 1 ? 0.008 : -0.008)), rx ? 0.01 : 0.14, 0.18, rx ? 0.14 : 0.01]);
          else b.push(["b", 0x6a5a40, px + (rx ? (px > 1 ? 0.01 : -0.01) : 0), y + 0.01, pz + (rx ? 0 : (pz > 1 ? 0.01 : -0.01)), rx ? 0.01 : 0.16, 0.2, rx ? 0.16 : 0.01]);
        }
        if (f > 0 && k % 2 === 0) { b.push(["b", 0x8e887c, x + 0.2, y - 0.12, 1.92, 0.62, 0.03, 0.22], ["b", 0x4a4640, x + 0.2, y - 0.09, 2.02, 0.62, 0.14, 0.015], ["b", 0x4a4640, x - 0.1, y - 0.09, 1.92, 0.015, 0.14, 0.2], ["b", 0x4a4640, x + 0.5, y - 0.09, 1.92, 0.015, 0.14, 0.2]); if ((f + k) % 3 === 0) b.push(["b", C.red, x + 0.1, y - 0.06, 2.0, 0.1, 0.12, 0.01], ["b", 0xd9d2c3, x + 0.25, y - 0.05, 2.0, 0.1, 0.1, 0.01]); }
      }
      b.push(["b", 0x3a3a3a, 1, 0.12, 1.81, 0.36, 0.34, 0.02], ["b", C.concD, 1, 0.47, 1.9, 0.6, 0.04, 0.24], ["c", C.dark, 0.75, 0.12, 2.0, 0.02, 0.35, 0.02], ["c", C.dark, 1.25, 0.12, 2.0, 0.02, 0.35, 0.02]);
      g.push(["b", C.lamp, 1, 0.44, 1.83, 0.14, 0.03, 0.03]);
      const top = 0.22 + F * fh;
      b.push(["c", C.rust, 0.5, top, 0.6, 0.3, 0.3, 0.3], ["b", C.metalD, 0.5, top, 0.6, 0.34, 0.03, 0.34], ["b", 0x7d776c, 1.4, top, 1.3, 0.2, 0.12, 0.14], ["b", 0x7d776c, 1.4, top, 1.0, 0.2, 0.12, 0.14], ["h", 0xd0c8b8, 1.5, top + 0.02, 0.5, 0.18, 0.08, 0.18, 0, 0.6], ["b", C.metalD, 1.05, top, 0.4, 0.28, 0.2, 0.24]);
      b.push(["c", 0x4f4a42, 0.22, 0.12, 1.86, 0.08, 0.14, 0.08], ["c", 0x4f6a50, 1.85, 0.12, 1.85, 0.12, 0.18, 0.12]);
      return { body: b, glow: g }; },
    tower: () => { const b = [], g = [], W = 1.5, F = 9, fh = 0.38, y0 = 0.22;
      b.push(["b", C.concD, 1, 0, 1, 1.8, 0.1, 1.8], ["b", 0x8e887c, 1, 0.1, 1, 1.6, 0.12, 1.6], ["b", 0xb0aa9c, 1, y0, 1, W, F * fh, W]);
      for (const [x, z] of [[1 - W / 2, 1 - W / 2], [1 + W / 2, 1 - W / 2], [1 - W / 2, 1 + W / 2], [1 + W / 2, 1 + W / 2]]) b.push(["b", 0x8e887c, x, y0, z, 0.1, F * fh, 0.1]);
      b.push(["b", 0x8e887c, 1, y0, 1 + W / 2 + 0.02, 0.24, F * fh, 0.04], ["b", 0x8e887c, 1, y0, 1 - W / 2 - 0.02, 0.24, F * fh, 0.04]);
      for (let f = 0; f < F; f++) {
        b.push(["b", 0x9a9486, 1, y0 + f * fh, 1, W + 0.02, 0.03, W + 0.02]);
        for (let k = 0; k < 4; k++) {
          if (k === 1 || k === 2) { if (f === 0) continue; }
          const x = 0.43 + k * 0.38 + (k > 1 ? 0.0 : 0), y = y0 + f * fh + 0.1, lit = (f * 5 + k * 3) % 7 !== 3;
          for (const [px, pz, side] of [[x, 1 + W / 2, 0], [x, 1 - W / 2, 0], [1 + W / 2, x, 1], [1 - W / 2, x, 1]]) {
            const off = side ? (px > 1 ? 0.012 : -0.012) : (pz > 1 ? 0.012 : -0.012);
            b.push(["b", 0x55524c, px, y - 0.01, pz, side ? 0.02 : 0.24, 0.22, side ? 0.24 : 0.02]);
            (lit ? g : b).push(["b", lit ? C.win : 0x3a3a40, px + (side ? off : 0), y, pz + (side ? 0 : off), side ? 0.01 : 0.19, 0.18, side ? 0.19 : 0.01]);
          }
        }
        if (f > 0 && f % 2 === 1) for (const x of [0.43, 1.57]) b.push(["b", 0x9a9486, x, y0 + f * fh - 0.01, 1.83, 0.34, 0.03, 0.16], ["b", 0x4a4640, x, y0 + f * fh + 0.02, 1.9, 0.34, 0.12, 0.012]);
      }
      const top = y0 + F * fh;
      b.push(["b", 0x8e887c, 1, top, 1, W + 0.08, 0.1, W + 0.08], ["b", 0x9a9486, 1, top + 0.1, 1, 0.5, 0.36, 0.4], ["b", C.metalD, 1, top + 0.46, 1, 0.56, 0.04, 0.46], ["c", C.rust, 0.5, top + 0.1, 1.4, 0.32, 0.32, 0.32], ["c", C.metal, 1.45, top + 0.1, 1.45, 0.03, 0.85, 0.03], ["c", C.metal, 1.45, top + 0.5, 1.45, 0.2, 0.012, 0.012, 0, 0, Math.PI / 2], ["h", 0xd0c8b8, 0.5, top + 0.1, 0.55, 0.22, 0.1, 0.22, 0, 0.6]);
      b.push(["b", 0x3a3a3a, 1, 0.22, 1.76, 0.34, 0.32, 0.02], ["b", C.concD, 1, 0.56, 1.88, 0.6, 0.04, 0.3]);
      g.push(["b", 0xff4030, 1.45, top + 0.96, 1.45, 0.06, 0.06, 0.06], ["b", C.lamp, 1, 0.53, 1.78, 0.14, 0.03, 0.03]);
      return { body: b, glow: g }; },
    rain: () => ({ body: [["c", C.wood, 0.15, 0, 0.15, 0.04, 0.55, 0.04], ["c", C.wood, 0.85, 0, 0.15, 0.04, 0.45, 0.04], ["c", C.wood, 0.15, 0, 0.85, 0.04, 0.4, 0.04], ["c", C.wood, 0.85, 0, 0.85, 0.04, 0.3, 0.04],
      ["b", 0x6f8a8c, 0.5, 0.42, 0.5, 0.85, 0.03, 0.85, 0, 0.12, 0.1], ["c", C.metal, 0.3, 0, 0.7, 0.28, 0.32, 0.28], ["c", C.rust, 0.68, 0, 0.72, 0.24, 0.28, 0.24], ["c", C.wat, 0.3, 0.32, 0.7, 0.22, 0.01, 0.22]], glow: [] }),
    well: () => { const b = [["c", 0x8a8378, 0.5, 0, 0.5, 0.5, 0.26, 0.5], ["c", 0x6e695f, 0.5, 0.24, 0.5, 0.54, 0.04, 0.54], ["c", 0x1a2a2a, 0.5, 0.26, 0.5, 0.38, 0.01, 0.38]];
      for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; b.push(["b", k % 2 ? 0x9a9284 : 0x7a7368, 0.5 + Math.cos(a) * 0.24, 0.02 + (k % 3) * 0.07, 0.5 + Math.sin(a) * 0.24, 0.12, 0.06, 0.06, -a]); }
      b.push(["b", C.wood, 0.22, 0.26, 0.5, 0.05, 0.5, 0.05], ["b", C.wood, 0.78, 0.26, 0.5, 0.05, 0.5, 0.05], ["c", 0x8a6238, 0.84, 0.62, 0.5, 0.06, 0.68, 0.06, 0, 0, Math.PI / 2],
        ["r", 0x5a4a38, 0.5, 0.74, 0.5, 0.72, 0.22, 0.56], ["c", 0x9b9b9b, 0.5, 0.42, 0.5, 0.004, 0.2, 0.004], ["c", 0x6b4a2a, 0.5, 0.36, 0.5, 0.09, 0.08, 0.09], ["c", 0x4f6a72, 0.12, 0, 0.84, 0.12, 0.2, 0.12], ["b", C.woodL, 0.86, 0, 0.18, 0.18, 0.1, 0.14]);
      return { body: b, glow: [] }; },
    condenser: () => { const b = [["b", C.conc, 0.5, 0, 0.5, 0.82, 0.08, 0.82], ["b", 0x8a8e90, 0.5, 0.08, 0.5, 0.56, 0.5, 0.56]];
      for (let k = 0; k < 7; k++) b.push(["b", 0xb0b4b4, 0.5, 0.14 + k * 0.06, 0.5, 0.62, 0.012, 0.62]);
      b.push(["h", 0xc8ccc8, 0.5, 0.58, 0.5, 0.5, 0.3, 0.5], ["c", C.metalD, 0.5, 0.84, 0.5, 0.06, 0.16, 0.06], ["c", 0x4e7684, 0.16, 0.08, 0.84, 0.16, 0.26, 0.16], ["c", C.metal, 0.3, 0.12, 0.8, 0.03, 0.2, 0.03, 0, 0, Math.PI / 2], ["c", 0x4e7684, 0.84, 0.08, 0.84, 0.16, 0.22, 0.16]);
      return { body: b, glow: [["b", C.cyan, 0.5, 0.3, 0.785, 0.12, 0.05, 0.01], ["s", 0x60ff90, 0.5, 0.99, 0.5, 0.05, 0.05, 0.05]] }; },
    waterworks: () => { const b = [["b", C.concD, 1, 0, 1, 1.94, 0.06, 1.94]];
      for (const [x, z] of [[0.5, 0.5], [0.5, 1.15]]) b.push(["c", C.conc, x, 0.06, z, 0.75, 0.22, 0.6], ["c", 0x4a6a64, x, 0.27, z, 0.68, 0.01, 0.54], ["c", C.concD, x, 0.27, z, 0.08, 0.04, 0.08]);
      b.push(["b", 0xa8a294, 1.45, 0.06, 0.6, 0.8, 0.6, 0.9], ["b", 0x8e887c, 1.45, 0.66, 0.6, 0.86, 0.05, 0.96], ["b", 0x3a3a3a, 1.45, 0.06, 1.06, 0.2, 0.3, 0.02],
        ["c", 0x4e7684, 1.35, 0.06, 1.55, 0.3, 0.55, 0.3], ["h", 0x4e7684, 1.35, 0.61, 1.55, 0.3, 0.12, 0.3], ["c", 0x4e7684, 1.75, 0.06, 1.6, 0.26, 0.48, 0.26], ["h", 0x4e7684, 1.75, 0.54, 1.6, 0.26, 0.1, 0.26],
        ["c", C.metal, 0.9, 0.2, 0.5, 0.05, 0.6, 0.05, 0, 0, -Math.PI / 2], ["c", C.metal, 0.9, 0.2, 1.15, 0.05, 0.6, 0.05, 0, 0, -Math.PI / 2], ["c", C.rust, 1.0, 0.14, 1.85, 0.07, 0.9, 0.07, 0, 0, Math.PI / 2], ["c", C.metalD, 1.6, 0.66, 0.4, 0.06, 0.3, 0.06]);
      return { body: b, glow: [["b", C.win, 1.2, 0.35, 1.055, 0.16, 0.12, 0.01], ["b", C.win, 1.7, 0.35, 1.055, 0.16, 0.12, 0.01], ["b", C.cyan, 1.45, 0.4, 0.145, 0.3, 0.06, 0.01]] }; },
    archive: () => { const b = [["b", 0x8a8378, 0.5, 0, 0.5, 0.82, 0.06, 0.72], ["b", C.brick, 0.5, 0.06, 0.45, 0.72, 0.52, 0.58], ["b", 0xc8c0b0, 0.5, 0.58, 0.45, 0.78, 0.05, 0.64], ["r", 0x4a4a50, 0.5, 0.63, 0.45, 0.8, 0.22, 0.64],
      ["b", 0xe0d8c8, 0.5, 0.06, 0.745, 0.2, 0.36, 0.02], ["b", 0x3a2a20, 0.5, 0.06, 0.752, 0.15, 0.33, 0.012], ["b", 0xe0d8c8, 0.5, 0.45, 0.76, 0.42, 0.08, 0.02], ["b", C.wood, 0.16, 0, 0.88, 0.2, 0.16, 0.12], ["b", 0x8a6a4a, 0.14, 0.16, 0.88, 0.14, 0.05, 0.1], ["b", 0x5a6a80, 0.17, 0.21, 0.88, 0.12, 0.04, 0.09],
      ["c", C.metal, 0.75, 0.85, 0.3, 0.015, 0.45, 0.015], ["b", C.metal, 0.75, 1.15, 0.3, 0.22, 0.015, 0.015]];
      return { body: b, glow: [["b", C.win, 0.25, 0.2, 0.745, 0.14, 0.18, 0.01], ["b", C.win, 0.75, 0.2, 0.745, 0.14, 0.18, 0.01], ["b", 0x8ff0a0, 0.25, 0.22, 0.75, 0.06, 0.05, 0.01]] }; },
    lab: () => { const b = [["b", C.concD, 1, 0, 1, 1.9, 0.08, 1.9], ["b", 0xd0ccc0, 0.8, 0.08, 0.9, 1.3, 0.7, 1.2], ["b", 0xa8a294, 0.8, 0.78, 0.9, 1.36, 0.06, 1.26], ["b", 0x5a7a8a, 0.8, 0.08, 1.505, 1.3, 0.12, 0.02],
      ["b", 0xd0ccc0, 1.55, 0.08, 0.6, 0.6, 0.45, 0.7], ["b", 0xa8a294, 1.55, 0.53, 0.6, 0.64, 0.05, 0.74], ["b", 0x3a3a3a, 0.8, 0.08, 1.51, 0.26, 0.34, 0.02], ["b", C.concD, 0.8, 0.42, 1.62, 0.5, 0.03, 0.24],
      ["c", C.metal, 1.6, 0.08, 1.5, 0.05, 0.75, 0.05], ["h", 0xe8e4d8, 1.6, 0.92, 1.5, 0.55, 0.2, 0.55, 0, -0.7], ["c", C.metalD, 1.6, 0.8, 1.5, 0.12, 0.1, 0.12], ["c", C.metal, 1.6, 0.98, 1.38, 0.015, 0.2, 0.015, 0, -0.7],
      ["b", C.metalD, 0.5, 0.84, 0.6, 0.3, 0.16, 0.24], ["c", C.metal, 1.1, 0.84, 0.5, 0.012, 0.6, 0.012]];
      const g = [["s", 0xff4030, 1.1, 1.43, 0.5, 0.05, 0.05, 0.05]];
      for (const x of [0.35, 0.65, 0.95, 1.25]) g.push(["b", C.win, x, 0.36, 1.505, 0.18, 0.24, 0.01], ["b", C.win, x, 0.36, 0.295, 0.18, 0.24, 0.01]);
      return { body: b, glow: g }; },
    pump: () => ({ body: [["b", C.wood, 0.5, 0, 0.5, 0.8, 0.12, 0.8], ["b", C.metal, 0.32, 0.12, 0.4, 0.3, 0.45, 0.3], ["c", C.rust, 0.3, 0.12, 0.8, 0.08, 0.08, 0.5, 0, Math.PI / 2], ["b", C.metalD, 0.7, 0.12, 0.5, 0.06, 0.4, 0.06]], glow: [],
      anim: [{ parts: [["c", C.rustL, 0, -0.03, 0, 0.5, 0.06, 0.5, 0, 0, Math.PI / 2], ["b", C.metalD, 0, -0.25, 0, 0.04, 0.5, 0.05]], pivot: [0.76, 0.5, 0.5], axis: "x", speed: 2 }] }),
    garden: () => { const b = [["b", C.soil, 1, 0, 1, 1.85, 0.05, 1.85]]; for (let r = 0; r < 4; r++) { b.push(["b", 0x4a3a28, 1, 0.05, 0.3 + r * 0.46, 1.6, 0.12, 0.3]); for (let k = 0; k < 6; k++) b.push(["s", (k + r) % 3 ? C.green : C.gold, 0.32 + k * 0.27, 0.12, 0.3 + r * 0.46, 0.2, 0.18, 0.2]); } b.push(["b", C.wood, 1.85, 0, 1.85, 0.25, 0.3, 0.25]); return { body: b, glow: [] }; },
    farm: () => { const b = [["b", 0x6b5532, 1.5, 0, 1.5, 2.9, 0.04, 2.9]]; for (let r = 0; r < 8; r++) b.push(["b", r % 2 ? 0x8a9a48 : 0xb4a24a, r < 4 ? 0.7 : 2.3, 0.04, 0.3 + (r % 4) * 0.62 + 0.3, 1.3, 0.14, 0.4]); b.push(["b", C.wat, 1.5, 0.02, 1.6, 0.14, 0.05, 2.6], ["b", C.red, 0.4, 0, 0.35, 0.6, 0.45, 0.5], ["r", C.dark, 0.4, 0.45, 0.35, 0.66, 0.25, 0.56], ["c", C.metal, 2.7, 0, 0.3, 0.3, 0.9, 0.3], ["k", C.rust, 2.7, 0.9, 0.3, 0.34, 0.2, 0.34]); return { body: b, glow: [] }; },
    hunter: () => ({ body: [["b", C.wood, 0.5, 0, 0.45, 0.66, 0.4, 0.55], ["r", C.woodL, 0.5, 0.4, 0.45, 0.76, 0.28, 0.65], ["b", C.wood, 0.2, 0, 0.85, 0.04, 0.4, 0.04], ["b", C.wood, 0.8, 0, 0.85, 0.04, 0.4, 0.04], ["b", C.wood, 0.5, 0.38, 0.85, 0.64, 0.03, 0.03], ["b", 0x8a4b3a, 0.4, 0.2, 0.85, 0.1, 0.18, 0.06], ["b", 0x8a4b3a, 0.6, 0.2, 0.85, 0.1, 0.18, 0.06]], glow: [["b", C.win, 0.5, 0.18, 0.725, 0.14, 0.12, 0.02]] }),
    purifier: () => ({ body: [["b", C.conc, 0.5, 0, 0.5, 0.82, 0.35, 0.82], ["c", C.metal, 0.33, 0.35, 0.36, 0.4, 0.45, 0.4], ["c", C.metalD, 0.72, 0.35, 0.68, 0.22, 0.3, 0.22], ["c", C.rust, 0.5, 0.35, 0.75, 0.06, 0.06, 0.5, 0, 0, Math.PI / 2]], glow: [["c", C.cyan, 0.33, 0.8, 0.36, 0.34, 0.02, 0.34]] }),
    hydro: () => { const b = [["b", C.metalD, 1, 0, 1, 1.86, 0.15, 1.86]]; for (const x of [0.12, 1.88]) for (const z of [0.12, 1.88]) b.push(["b", C.metalD, x, 0, z, 0.06, 0.8, 0.06]); b.push(["r", 0x9ccbc0, 1, 0.8, 1, 1.86, 0.45, 1.86]); const g = []; for (let r = 0; r < 5; r++) { b.push(["b", C.green, 1, 0.15, 0.3 + r * 0.35, 1.6, 0.18, 0.16]); g.push(["b", C.purple, 1, 0.7, 0.3 + r * 0.35, 1.5, 0.03, 0.05]); } return { body: b, glow: g }; },
    scav: () => ({ body: [["b", C.metal, 0.35, 0, 0.6, 0.55, 0.35, 0.6], ["b", C.rust, 0.35, 0.35, 0.6, 0.62, 0.04, 0.66, 0, 0, 0.1], ["k", C.metalD, 0.78, 0, 0.8, 0.35, 0.22, 0.35], ["k", C.rust, 0.72, 0, 0.45, 0.25, 0.16, 0.25],
      ["b", C.rustL, 0.2, 0, 0.2, 0.08, 1.1, 0.08], ["b", C.rustL, 0.5, 1.02, 0.2, 0.7, 0.06, 0.06, 0, 0, -0.15], ["c", C.dark, 0.82, 0.55, 0.2, 0.015, 0.45, 0.015]], glow: [] }),
    lumber: () => ({ body: [["b", C.wood, 0.35, 0, 0.35, 0.5, 0.38, 0.5], ["r", C.woodL, 0.35, 0.38, 0.35, 0.6, 0.24, 0.6], ...[0, 1, 2].map(k => ["c", 0x9b7146, 0.6, 0.06 + (k % 2) * 0.1, 0.65 + k * 0.1, 0.12, 0.6, 0.12, 0, 0, Math.PI / 2]), ["c", C.metal, 0.82, 0.05, 0.25, 0.22, 0.02, 0.22, 0, Math.PI / 2]], glow: [] }),
    store: () => ({ body: [["b", C.woodL, 0.5, 0, 0.5, 0.78, 0.48, 0.66], ["r", C.wood, 0.5, 0.48, 0.5, 0.86, 0.26, 0.76], ["b", C.dark, 0.5, 0, 0.835, 0.34, 0.36, 0.02], ["b", C.canvas, 0.15, 0, 0.92, 0.16, 0.14, 0.14], ["c", C.rust, 0.88, 0, 0.9, 0.14, 0.2, 0.14]], glow: [] }),
    depot: () => ({ body: [["q", C.metal, 1, 0.25, 1, 1.86, 1.5, 1.7], ["b", C.metal, 1, 0, 1, 1.86, 0.25, 1.7], ["b", C.dark, 1, 0, 1.86, 0.7, 0.75, 0.02], ["b", C.rust, 0.25, 0, 1.92, 0.3, 0.3, 0.12]], glow: [] }),
    generator: () => ({ body: [["b", C.metalD, 0.48, 0, 0.55, 0.7, 0.45, 0.6], ["b", C.rust, 0.25, 0.45, 0.55, 0.25, 0.08, 0.4], ["c", C.dark, 0.75, 0, 0.3, 0.16, 1.1, 0.16], ["b", C.wood, 0.25, 0, 0.12, 0.4, 0.15, 0.16]], glow: [["b", 0xff7030, 0.3, 0.1, 0.855, 0.2, 0.15, 0.02]] }),
    workshop: () => ({ body: [["b", C.conc, 1, 0, 1, 1.84, 0.7, 1.5], ["r", C.concD, 1, 0.7, 0.62, 1.84, 0.35, 0.74], ["r", C.concD, 1, 0.7, 1.38, 1.84, 0.35, 0.74], ["b", C.dark, 0.6, 0, 1.755, 0.55, 0.55, 0.02], ["b", C.metal, 1.5, 0, 1.85, 0.5, 0.2, 0.25], ["c", C.dark, 1.6, 0.7, 0.4, 0.14, 0.6, 0.14]],
      glow: [["b", C.win, 1.3, 0.35, 1.755, 0.25, 0.18, 0.02], ["b", C.win, 1.65, 0.35, 1.755, 0.25, 0.18, 0.02], ["b", C.win, 0.4, 0.35, 0.245, 0.3, 0.18, 0.02], ["b", C.win, 1.4, 0.35, 0.245, 0.3, 0.18, 0.02]] }),
    nursery: () => ({ body: [["b", C.soil, 0.5, 0, 0.5, 0.86, 0.06, 0.86], ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => ["k", C.green, 0.22 + (k % 3) * 0.28, 0.06, 0.22 + ((k / 3) | 0) * 0.28, 0.14, 0.22 + (k % 2) * 0.08, 0.14]), ["c", C.wat, 0.88, 0, 0.12, 0.14, 0.2, 0.14]], glow: [] }),
    windmill: () => ({ body: [["c", 0xd8d0c0, 0.5, 0, 0.5, 0.12, 1.7, 0.12], ["b", 0xd8d0c0, 0.5, 1.65, 0.45, 0.14, 0.14, 0.3], ["b", C.conc, 0.5, 0, 0.5, 0.36, 0.08, 0.36]], glow: [["b", 0xff4030, 0.5, 1.8, 0.45, 0.04, 0.04, 0.04]],
      anim: [{ parts: [0, 1, 2].map(k => ["b", 0xeae2d2, 0, 0, 0, 0.06, 0.62, 0.02, 0, 0, k * 2.094]), pivot: [0.5, 1.72, 0.62], axis: "z", speed: 3 }] }),
    reactor: () => ({ body: [["b", C.concD, 1.5, 0, 1.5, 2.9, 0.2, 2.9], ["c", C.conc, 1.1, 0.2, 1.2, 1.5, 0.7, 1.5], ["h", C.conc, 1.1, 0.9, 1.2, 1.5, 1.2, 1.5], ["t", 0xb5ada0, 2.3, 0.2, 2.2, 1.0, 1.6, 1.0], ["b", C.rust, 2.4, 0.2, 0.5, 0.6, 0.5, 0.6], ["c", C.metalD, 0.4, 0.2, 2.5, 0.3, 0.8, 0.3]],
      glow: [["c", C.cyan, 2.3, 1.79, 2.2, 0.62, 0.02, 0.62], ["b", C.cyan, 1.1, 0.4, 1.96, 0.3, 0.2, 0.02]] }),
    clinic: () => ({ body: [["b", C.white, 0.5, 0, 0.5, 0.8, 0.5, 0.7], ["b", C.concD, 0.5, 0.5, 0.5, 0.84, 0.04, 0.74], ["b", C.red, 0.5, 0.54, 0.5, 0.42, 0.02, 0.12], ["b", C.red, 0.5, 0.54, 0.5, 0.12, 0.02, 0.42], ["b", C.dark, 0.5, 0, 0.855, 0.18, 0.3, 0.02]],
      glow: [["b", C.win, 0.22, 0.24, 0.855, 0.14, 0.12, 0.02], ["b", C.win, 0.78, 0.24, 0.855, 0.14, 0.12, 0.02]] }),
    bar: () => ({ body: [["b", C.wood, 0.5, 0, 0.45, 0.8, 0.5, 0.62], ["b", C.dark, 0.5, 0.5, 0.45, 0.86, 0.05, 0.68], ["b", C.woodL, 0.5, 0, 0.85, 0.8, 0.05, 0.2], ["c", C.wood, 0.14, 0, 0.92, 0.04, 0.4, 0.04], ["c", C.wood, 0.86, 0, 0.92, 0.04, 0.4, 0.04], ["c", C.rust, 0.85, 0, 0.12, 0.16, 0.22, 0.16]],
      glow: [["b", C.pink, 0.5, 0.52, 0.77, 0.6, 0.12, 0.03], ["b", C.win, 0.3, 0.18, 0.765, 0.2, 0.14, 0.02]] }),
    market: () => { const b = [["b", 0x7a6a52, 1, 0, 1, 1.86, 0.03, 1.86]]; [[0.5, 0.5, C.red], [1.5, 0.5, C.gold], [0.5, 1.5, 0x5f7f80], [1.5, 1.5, C.olive]].forEach(([x, z, c]) => { b.push(["b", C.wood, x, 0, z, 0.7, 0.3, 0.4], ["c", C.wood, x - 0.35, 0, z - 0.2, 0.04, 0.55, 0.04], ["c", C.wood, x + 0.35, 0, z - 0.2, 0.04, 0.55, 0.04], ["r", c, x, 0.55, z, 0.85, 0.18, 0.6], ["s", C.gold, x - 0.15, 0.3, z, 0.12, 0.1, 0.12], ["b", C.canvas, x + 0.15, 0.3, z, 0.15, 0.1, 0.12]); }); return { body: b, glow: [["b", C.lamp, 1, 0.6, 1, 0.08, 0.08, 0.08]] }; },
    school: () => ({ body: [["b", C.brick, 1, 0, 1, 1.8, 0.75, 1.3], ["r", C.red, 1, 0.75, 1, 1.9, 0.45, 1.42], ["b", C.brick, 1, 0.75, 1, 0.3, 0.55, 0.3], ["p", C.red, 1, 1.3, 1, 0.42, 0.3, 0.42], ["b", C.dark, 1, 0, 1.655, 0.3, 0.45, 0.02], ["b", 0x6b5532, 1, 0, 1.85, 1.8, 0.02, 0.3]],
      glow: [0.35, 0.65, 1.35, 1.65].flatMap(x => [["b", C.win, x, 0.3, 1.655, 0.18, 0.2, 0.02], ["b", C.win, x, 0.3, 0.345, 0.18, 0.2, 0.02]]) }),
    scrubber: () => ({ body: [["b", C.metalD, 0.5, 0, 0.5, 0.86, 0.25, 0.86], ["c", C.metal, 0.5, 0.25, 0.5, 0.7, 0.3, 0.7], ["c", C.dark, 0.5, 0.55, 0.5, 0.6, 0.02, 0.6]], glow: [["c", C.green, 0.5, 0.25, 0.5, 0.74, 0.04, 0.74]],
      anim: [{ parts: [0, 1, 2, 3].map(k => ["b", C.rustL, 0, 0, 0, 0.55, 0.03, 0.1, k * 0.785]), pivot: [0.5, 0.58, 0.5], axis: "y", speed: 6 }] }),
    hospital: () => { const g = []; windows(g, 1, 1, 1.7, 1.5, 0, 3, 0.42, 5); return { body: [["b", C.white, 1, 0, 1, 1.7, 1.27, 1.5], ["b", C.concD, 1, 1.27, 1, 1.74, 0.05, 1.54], ["b", C.red, 1, 1.32, 1, 0.8, 0.02, 0.24], ["b", C.red, 1, 1.32, 1, 0.24, 0.02, 0.8], ["b", C.dark, 1, 0, 1.755, 0.4, 0.35, 0.02], ["b", C.concD, 1, 0, 1.9, 0.9, 0.3, 0.15]], glow: g }; },
    capitol: () => { const b = [["b", 0xb5ad9c, 1.5, 0, 1.5, 2.9, 0.15, 2.9], ["b", 0xcfc7b5, 1.5, 0.15, 1.5, 2.6, 0.15, 2.4], ["b", 0xddd5c4, 1.5, 0.3, 1.3, 2.4, 0.8, 1.6], ["b", 0xddd5c4, 1.5, 1.1, 1.3, 2.5, 0.1, 1.7]];
      for (let k = 0; k < 8; k++) b.push(["c", 0xf1ead9, 0.45 + k * 0.3, 0.3, 2.2, 0.1, 0.8, 0.1]);
      b.push(["b", 0xddd5c4, 1.5, 1.1, 2.2, 2.5, 0.1, 0.3], ["r", 0xcfc7b5, 1.5, 1.2, 2.2, 2.5, 0.3, 0.3], ["c", 0xddd5c4, 1.5, 1.2, 1.3, 0.9, 0.4, 0.9], ["h", 0xe8dcc0, 1.5, 1.6, 1.3, 0.9, 0.6, 0.9], ["c", C.dark, 1.5, 2.05, 1.3, 0.03, 0.6, 0.03], ["b", C.red, 1.66, 2.4, 1.3, 0.3, 0.18, 0.02]);
      const g = []; for (let k = 0; k < 7; k++) g.push(["b", C.win, 0.6 + k * 0.3, 0.6, 2.105, 0.14, 0.3, 0.02]); return { body: b, glow: g }; },
    watch: () => ({ body: [...[[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([x, z]) => ["c", C.wood, x, 0, z, 0.06, 1.1, 0.06]), ["b", C.woodL, 0.5, 0.95, 0.5, 0.7, 0.05, 0.7], ["b", C.wood, 0.5, 1.0, 0.85, 0.7, 0.18, 0.03], ["b", C.wood, 0.5, 1.0, 0.15, 0.7, 0.18, 0.03], ["p", C.metal, 0.5, 1.3, 0.5, 0.8, 0.3, 0.8], ["c", C.wood, 0.2, 1.0, 0.2, 0.04, 0.3, 0.04], ["c", C.wood, 0.8, 1.0, 0.8, 0.04, 0.3, 0.04], ["c", C.wood, 0.2, 1.0, 0.8, 0.04, 0.3, 0.04], ["c", C.wood, 0.8, 1.0, 0.2, 0.04, 0.3, 0.04]],
      glow: [["s", C.lamp, 0.5, 1.05, 0.5, 0.1, 0.1, 0.1]] }),
    wall: () => ({ body: [["b", C.metalD, 0.5, 0, 0.5, 0.26, 0.55, 0.26], ["b", C.rust, 0.5, 0.55, 0.5, 0.3, 0.05, 0.3]], glow: [] }),
    wallseg: () => ({ body: [["b", C.metal, 0.25, 0, 0, 0.5, 0.45, 0.14], ["b", C.rust, 0.25, 0.12, 0, 0.42, 0.12, 0.16], ["b", C.metalD, 0.25, 0.45, 0, 0.5, 0.04, 0.16]], glow: [] }),
    barracks: () => ({ body: [["q", C.olive, 1, 0.1, 0.9, 1.8, 1.1, 1.2], ["b", C.oliveD, 1, 0, 0.9, 1.8, 0.1, 1.2], ["b", C.dark, 1, 0, 1.505, 0.4, 0.45, 0.02], ...[0.3, 0.6, 1.4, 1.7].map(x => ["b", 0xb4a072, x, 0, 1.75, 0.28, 0.16, 0.18]), ["c", C.dark, 1.8, 0, 1.8, 0.03, 1.1, 0.03], ["b", C.red, 1.66, 0.9, 1.8, 0.26, 0.16, 0.02]], glow: [["b", C.win, 0.5, 0.3, 1.505, 0.2, 0.14, 0.02], ["b", C.win, 1.5, 0.3, 1.505, 0.2, 0.14, 0.02]] }),
    turret: () => ({ body: [["c", C.concD, 0.5, 0, 0.5, 0.75, 0.3, 0.75], ["c", C.conc, 0.5, 0.3, 0.5, 0.5, 0.06, 0.5]], glow: [],
      anim: [{ parts: [["b", C.metalD, 0, 0, 0, 0.36, 0.22, 0.36], ["b", C.dark, 0.3, 0.08, 0, 0.45, 0.06, 0.06]], pivot: [0.5, 0.36, 0.5], axis: "y", speed: 0.7, swing: true }] }),
    scaffold: () => ({ body: [...[[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]].map(([x, z]) => ["b", 0xe0b060, x, 0, z, 0.04, 1, 0.04]), ...[0.33, 0.66, 0.98].flatMap(y => [["b", 0xc89a50, 0.5, y, 0.06, 0.9, 0.03, 0.03], ["b", 0xc89a50, 0.5, y, 0.94, 0.9, 0.03, 0.03], ["b", 0xc89a50, 0.06, y, 0.5, 0.03, 0.03, 0.9], ["b", 0xc89a50, 0.94, y, 0.5, 0.03, 0.03, 0.9]])], glow: [] }),
    found: () => ({ body: [["b", 0x6e695f, 0.5, 0, 0.5, 1, 1, 1]], glow: [] }),
  };
  // Height of a model, for scaffolds
  const HEIGHT = { well: 0.95, condenser: 1.05, waterworks: 0.8, archive: 1.3, lab: 1.5, hub: 0.7, hall: 1.35, townhall: 2.15, cityhall: 2.4, tent: 0.55, shack: 0.8, house: 0.95, tower: 4.3, flats: 1.95, hospital: 1.4, capitol: 2.4, reactor: 2.1, windmill: 2, watch: 1.6, scav: 1.1, depot: 1.75, barracks: 1.2, school: 1.4, workshop: 1.1, generator: 1.1, farm: 1.1 };

  const geoms = {}; // key -> { body, glow, anim: [{geom, pivot, axis, speed}] }
  R.model = k => {
    if (geoms[k]) return geoms[k];
    const m = (MODELS[k] || MODELS.store)();
    return (geoms[k] = { body: merge(m.body), glow: merge(m.glow || []), anim: (m.anim || []).map(a => ({ ...a, geom: merge(a.parts) })) });
  };

  // Instanced pools, one per (model, part) key
  const pools = {};
  function pool(key, geom, mat, shadow = true) {
    let p = pools[key];
    if (!p || p.cap < p.need) {
      const cap = Math.max(16, (p?.need || 0) * 2);
      if (p) { R.scene.remove(p.mesh); p.mesh.dispose(); }
      const mesh = new THREE.InstancedMesh(geom, mat, cap);
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      R.scene.add(mesh);
      p = pools[key] = { mesh, cap, need: p?.need || 0, n: 0 };
    }
    return p;
  }
  const add = (key, geom, mat, m, shadow) => {
    if (!geom) return;
    const p = pools[key] || pool(key, geom, mat, shadow);
    if (p.n >= p.cap) { p.need = p.cap + 1; return; }
    p.mesh.setMatrixAt(p.n++, m);
  };

  // ---------- world ----------
  R.setWorld = W => {
    R.clearWorld();
    R.W0 = W;
    const { w, h } = W;
    // heights in tile units, exaggerated so hills read but stay playable
    const relief = Math.max(1, (W.emax - W.emin) / (W.tile || 50));
    const exag = Math.min(3, Math.max(0.6, 6 / relief));
    let th = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) th[i] = W.elev[i] / 255 * relief * exag;
    for (let pass = 0; pass < 2; pass++) {
      const o = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += th[yy * w + xx]; n++; } }
        o[y * w + x] = s / n;
      }
      th = o;
    }
    R.th = th;
    const vw = w + 1, vh = h + 1, vy = new Float32Array(vw * vh);
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      let s = 0, n = 0, wet = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += th[yy * w + xx]; n++; if (W.cover[yy * w + xx] === T.WATER) wet++; } }
      vy[y * vw + x] = s / n - (wet === n ? 0.4 : wet ? 0.18 : 0);
    }
    R.vy = vy;

    // ground texture
    const c = document.createElement("canvas"); c.width = w * PX; c.height = h * PX;
    R.terr = c; R.tg = c.getContext("2d");
    for (let i = 0; i < w * h; i++) paintTile(i);
    R.tex = new THREE.CanvasTexture(c);
    R.tex.colorSpace = THREE.SRGBColorSpace;
    R.tex.anisotropy = R.renderer.capabilities.getMaxAnisotropy();
    R.tex.magFilter = THREE.LinearFilter; R.tex.minFilter = THREE.LinearMipmapLinearFilter;

    // ground mesh
    const pos = new Float32Array(vw * vh * 3), uv = new Float32Array(vw * vh * 2);
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) { const i = y * vw + x; pos.set([x, vy[i], y], i * 3); uv.set([x / w, 1 - y / h], i * 2); }
    const idx = new Uint32Array(w * h * 6);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = y * vw + x, b = a + 1, cc = a + vw, d = cc + 1; idx.set([a, cc, b, b, cc, d], k); k += 6; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
    R.ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: R.tex }));
    R.ground.receiveShadow = true;
    R.scene.add(R.ground);

    // overlay: radiation glow and the edge of your land
    R.ovc = document.createElement("canvas"); R.ovc.width = w * 4; R.ovc.height = h * 4;
    R.ovTex = new THREE.CanvasTexture(R.ovc); R.ovTex.colorSpace = THREE.SRGBColorSpace;
    R.overlay = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: R.ovTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
    R.overlay.renderOrder = 2;
    R.scene.add(R.overlay);
    R.ovKey = "";

    // water surface
    const wp = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (W.cover[y * w + x] !== T.WATER) continue;
      const lv = th[y * w + x] - 0.12;
      wp.push(x, lv, y, x, lv, y + 1, x + 1, lv, y, x + 1, lv, y, x, lv, y + 1, x + 1, lv, y + 1);
    }
    if (wp.length) {
      const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3)); wg.computeVertexNormals();
      R.water = new THREE.Mesh(wg, new THREE.MeshPhongMaterial({ color: 0x3f5f55, specular: 0x8a9a70, shininess: 60, transparent: true, opacity: 0.86 }));
      R.water.receiveShadow = true;
      R.scene.add(R.water);
    }

    // ruins and trees in chunks
    R.chunks = [];
    for (let cy = 0; cy < Math.ceil(h / CHUNK); cy++) for (let cx = 0; cx < Math.ceil(w / CHUNK); cx++) R.chunks.push({ cx, cy, meshes: [] });
    for (const ch of R.chunks) buildChunk(ch);
    R.texDirty = false; R.texT = 0;
  };

  R.clearWorld = () => {
    if (!R.scene) return;
    const kill = o => { if (!o) return; R.scene.remove(o); o.geometry?.dispose?.(); };
    if (R.ground) { kill(R.ground); R.ground.material.dispose(); R.tex.dispose(); }
    if (R.overlay) { R.scene.remove(R.overlay); R.overlay.material.dispose(); R.ovTex.dispose(); }
    if (R.water) kill(R.water);
    for (const ch of R.chunks || []) for (const m of ch.meshes) { R.scene.remove(m); m.dispose(); }
    for (const k in pools) { R.scene.remove(pools[k].mesh); pools[k].mesh.dispose(); delete pools[k]; }
    smoke.length = 0;
    for (const k of ["ghostGroup", "selBox", "ring", "walkMesh", "legMesh", "partMesh", "foot", "smoke", "flame", "flame2"]) if (R[k]) { R.scene.remove(R[k]); R[k] = null; }
    for (const g of [R.toolMesh, R.carryMesh]) for (const k in g || {}) R.scene.remove(g[k]);
    R.toolMesh = R.carryMesh = null; R.parts = []; R.popups = [];
    R.walkers = [];
    R.water = R.ground = R.overlay = null;
  };

  // Ground height at a point (tile units), bilinear over the vertex grid
  R.heightAt = (x, y) => {
    const W = R.W0; if (!W) return 0;
    const vw = W.w + 1;
    x = Math.max(0, Math.min(W.w - 0.001, x)); y = Math.max(0, Math.min(W.h - 0.001, y));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, v = R.vy;
    const a = v[y0 * vw + x0], b = v[y0 * vw + x0 + 1], c = v[(y0 + 1) * vw + x0], d = v[(y0 + 1) * vw + x0 + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  // Base height for a building: the highest corner of its plot; lowest corner for its foundation
  const plotY = (x, y, s) => {
    const vw = R.W0.w + 1; let hi = -1e9, lo = 1e9;
    for (let yy = y; yy <= y + s; yy++) for (let xx = x; xx <= x + s; xx++) { const v = R.vy[Math.min(R.W0.h, yy) * vw + Math.min(R.W0.w, xx)]; if (v > hi) hi = v; if (v < lo) lo = v; }
    return { hi, lo };
  };

  // ---------- ground painting ----------
  const H = (x, y, s) => { let h = (x * 73856093 ^ y * 19349663 ^ s * 83492791) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  // smooth value noise in tile units (two octaves), -1..1
  const vn1 = (x, y, f, s) => { x *= f; y *= f; const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = H(X, Y, s), b = H(X + 1, Y, s), c = H(X, Y + 1, s), d = H(X + 1, Y + 1, s); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  const vnoise = (x, y) => (vn1(x, y, 0.12, 401) - 0.5) * 1.3 + (vn1(x, y, 0.45, 402) - 0.5) * 0.7;
  const EDGE = {}, SHADE = [];
  for (let k = 0; k <= 20; k++) SHADE.push(`rgba(255,240,210,${k / 100})`, `rgba(30,22,12,${k / 100})`);
  const shadeStyle = (lt, dk) => lt > 0 ? SHADE[Math.min(20, Math.round(lt * 100)) * 2] : SHADE[Math.min(20, Math.round(dk * 100)) * 2 + 1];
  const rgb = (c, m = 1) => `rgb(${Math.max(0, Math.min(255, c[0] * m)) | 0},${Math.max(0, Math.min(255, c[1] * m)) | 0},${Math.max(0, Math.min(255, c[2] * m)) | 0})`;
  const GROUND = { [T.RUIN_L]: [104, 98, 90], [T.RUIN_D]: [92, 87, 82], [T.FOREST]: [84, 78, 50], [T.SCRUB]: [118, 108, 68] };
  const paved = (W, x, y) => {
    if (x < 0 || y < 0 || x >= W.w || y >= W.h) return 0;
    const i = y * W.w + x;
    if (W.road[i]) return W.road[i];
    return A.G && A.G.world === W && A.G.occ[i] ? 9 : 0;
  };
  function paintTile(i) {
    const W = R.W0, g = R.tg, x = i % W.w, y = (i / W.w) | 0, X = x * PX, Y = y * PX;
    const c = W.cover[i], t = A.TERRAIN[c], n = H(x, y, 1);
    const base = GROUND[c] || t.col;
    g.fillStyle = rgb(base, 0.96 + n * 0.08); g.fillRect(X, Y, PX, PX);
    // soft edges: neighbouring ground bleeds a ragged strip into this tile
    if (c !== T.WATER) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W.w || yy >= W.h) continue;
      const c2 = W.cover[yy * W.w + xx]; if (c2 === c || c2 === T.WATER) continue;
      g.fillStyle = EDGE[c2] ||= rgb(GROUND[c2] || A.TERRAIN[c2].col, 1).replace("rgb", "rgba").replace(")", ",0.4)");
      for (let k = 0; k < 4; k++) {
        const len = PX / 4, d = 1.5 + H(x * 2 + dx, y * 2 + dy, 300 + k) * 3.5;
        if (dx > 0) g.fillRect(X + PX - d, Y + k * len, d, len); else if (dx < 0) g.fillRect(X, Y + k * len, d, len);
        else if (dy > 0) g.fillRect(X + k * len, Y + PX - d, len, d); else g.fillRect(X + k * len, Y, len, d);
      }
    }
    // large, smooth light and dark patches that run across tiles, so the ground doesn't look like a grid
    if (c !== T.WATER) for (let by = 0; by < 3; by++) for (let bx = 0; bx < 3; bx++) {
      const v = vnoise(x + (bx + 0.5) / 3, y + (by + 0.5) / 3);
      g.fillStyle = shadeStyle(v * 0.16, -v * 0.22);
      g.fillRect(X + bx * 4, Y + by * 4, 4, 4);
    }
    // ground detail
    for (let k = 0; k < 4; k++) {
      const a = H(x, y, 10 + k), b = H(x, y, 20 + k);
      if (c === T.WATER) { g.fillStyle = "rgba(30,50,46,0.5)"; }
      else if (c === T.RUIN_L || c === T.RUIN_D) g.fillStyle = k % 2 ? "rgba(60,54,48,0.7)" : "rgba(150,140,128,0.5)";
      else if (c === T.FOREST || c === T.SCRUB) g.fillStyle = k % 2 ? "rgba(60,52,30,0.6)" : "rgba(130,120,70,0.5)";
      else if (c === T.FARM) g.fillStyle = "rgba(100,90,40,0.45)";
      else if (c === T.MARSH) g.fillStyle = k % 2 ? "rgba(60,90,90,0.55)" : "rgba(110,120,60,0.6)";
      else g.fillStyle = k % 2 ? "rgba(70,56,36,0.3)" : "rgba(170,150,110,0.25)";
      g.fillRect(X + a * (PX - 3), Y + b * (PX - 3), 2 + (k & 1), 2);
    }
    if (c === T.FARM) { g.fillStyle = "rgba(80,70,34,0.35)"; for (let k = 1; k < PX; k += 3) g.fillRect(X, Y + k, PX, 1); }
    if (c === T.WATER) return;

    const own = paved(W, x, y);
    if (!own) return;
    const occ = own === 9, rd = W.road[i];
    const nb = (dx, dy) => paved(W, x + dx, y + dy) > 0;
    if (occ) {
      // building plot: paving slabs with a kerb where the plot meets open ground
      const id = A.G.occ[i], same = (dx, dy) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W.w && yy < W.h && A.G.occ[yy * W.w + xx] === id; };
      g.fillStyle = "#7f7c73"; g.fillRect(X, Y, PX, PX);
      g.fillStyle = "rgba(60,54,46,0.3)"; for (let k = 0; k < PX; k += 6) { g.fillRect(X + k, Y, 1, PX); g.fillRect(X, Y + k, PX, 1); }
      g.fillStyle = "#4f4a42";
      if (!same(0, -1) && !nb(0, -1)) g.fillRect(X, Y, PX, 1.5);
      if (!same(0, 1) && !nb(0, 1)) g.fillRect(X, Y + PX - 1.5, PX, 1.5);
      if (!same(-1, 0) && !nb(-1, 0)) g.fillRect(X, Y, 1.5, PX);
      if (!same(1, 0) && !nb(1, 0)) g.fillRect(X + PX - 1.5, Y, 1.5, PX);
      return;
    }
    if (rd === 5) {
      // footpath: the whole tile is cobbled, with a kerb wherever it meets open ground, so paths and plots read as one paved yard
      g.fillStyle = "#918c80"; g.fillRect(X, Y, PX, PX);
      for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) { const v = H(x * 4 + bx, y * 4 + by, 230) - 0.5 + vnoise(x + bx / 4, y + by / 4) * 0.6; g.fillStyle = shadeStyle(v * 0.2, -v * 0.3); g.fillRect(X + bx * 3, Y + by * 3, 3, 3); }
      g.fillStyle = "rgba(70,66,58,0.45)";
      for (let k = 0; k < PX; k += 3) g.fillRect(X, Y + k, PX, 0.7);
      for (let r = 0; r < 4; r++) for (let k = (r % 2) * 2; k < PX; k += 4) g.fillRect(X + k, Y + r * 3, 0.7, 3);
      for (let k = 0; k < 3; k++) { g.fillStyle = "rgba(60,56,48,0.5)"; g.fillRect(X + H(x, y, 200 + k) * (PX - 3), Y + H(x, y, 210 + k) * (PX - 2), 2, 2); }
      g.fillStyle = "#4f4a42";
      if (!nb(0, -1)) g.fillRect(X, Y, PX, 1.5);
      if (!nb(0, 1)) g.fillRect(X, Y + PX - 1.5, PX, 1.5);
      if (!nb(-1, 0)) g.fillRect(X, Y, 1.5, PX);
      if (!nb(1, 0)) g.fillRect(X + PX - 1.5, Y, 1.5, PX);
      return;
    }
    // roads join up with neighbours (roads, paths and plots)
    const style = rd === 5 ? { w: 6, f: "#a39883", e: "#7d7462" } : rd === 4 ? { w: 8, f: "#6f675b", e: "#958a76" } : rd === 1 ? { w: 6, f: "#4a4642", e: "#5e5850" } : { w: 10, f: "#3e3b38", e: "#6a645a" };
    const wd = style.w, o = (PX - wd) / 2;
    const arm = (dx, dy, f, ww) => {
      const oo = (PX - ww) / 2;
      if (dx > 0) g.fillRect(X + oo, Y + oo, PX - oo, ww);
      if (dx < 0) g.fillRect(X, Y + oo, oo + ww, ww);
      if (dy > 0) g.fillRect(X + oo, Y + oo, ww, PX - oo);
      if (dy < 0) g.fillRect(X + oo, Y, ww, oo + ww);
    };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => nb(dx, dy));
    g.fillStyle = style.e; g.fillRect(X + o - 1, Y + o - 1, wd + 2, wd + 2);
    for (const [dx, dy] of dirs) { g.fillStyle = style.e; arm(dx, dy, 0, wd + 2); }
    g.fillStyle = style.f; g.fillRect(X + o, Y + o, wd, wd);
    for (const [dx, dy] of dirs) arm(dx, dy, 0, wd);
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
      if (nb(dx, dy) && !nb(dx, 0) && !nb(0, dy)) { g.save(); g.translate(X + PX / 2, Y + PX / 2); g.rotate(Math.atan2(dy, dx)); g.fillStyle = style.f; g.fillRect(0, -wd / 2, PX * 0.75, wd); g.restore(); }
    if ((rd === 2 || rd === 3) && dirs.length <= 2) {
      g.fillStyle = "rgba(220,190,90,0.75)";
      const horiz = dirs.some(([dx]) => dx);
      if (horiz) g.fillRect(X + 2, Y + PX / 2 - 0.5, 4, 1); else g.fillRect(X + PX / 2 - 0.5, Y + 2, 1, 4);
    }
    if (rd < 4 && n > 0.55) { g.fillStyle = "rgba(20,18,16,0.55)"; g.fillRect(X + H(x, y, 91) * 7 + 2, Y + H(x, y, 92) * 7 + 2, 3, 1); g.fillRect(X + H(x, y, 93) * 7 + 2, Y + H(x, y, 94) * 7 + 2, 1, 2); }
  }

  // ---------- ruins and trees ----------
  const ruinGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const winTex = (() => { // facade texture: rows of dark, broken windows
    const N = 128, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    g.fillStyle = "#b8b0a4"; g.fillRect(0, 0, N, N);
    for (let k = 0; k < 900; k++) { const v = H(k, 1, 7); g.fillStyle = v > 0.5 ? `rgba(255,250,240,${(v - 0.5) * 0.25})` : `rgba(40,34,28,${v * 0.3})`; g.fillRect(H(k, 2, 7) * N, H(k, 3, 7) * N, 1 + H(k, 4, 7) * 4, 1 + H(k, 5, 7) * 3); }
    for (let y = 0; y < 4; y++) {
      g.fillStyle = "rgba(60,54,46,0.35)"; g.fillRect(0, y * 32 + 28, N, 3); // floor slabs
      for (let x = 0; x < 4; x++) {
        const X = 7 + x * 32, Y = 7 + y * 32, gone = (x * 5 + y * 3) % 7 === 0;
        g.fillStyle = "#8a8378"; g.fillRect(X - 2, Y - 2, 21, 22);
        g.fillStyle = gone ? "#6b645a" : "#1f1d1b"; g.fillRect(X, Y, 17, 18);
        if (!gone && (x + y) % 3 === 1) { g.fillStyle = "#3a3632"; g.fillRect(X + 8, Y, 1.5, 18); g.fillRect(X, Y + 9, 17, 1.5); }
        g.fillStyle = "rgba(30,26,22,0.35)"; g.fillRect(X - 1, Y + 20, 19, 6); // streaks under the sills
      }
    }
    g.fillStyle = "rgba(0,0,0,0.2)"; g.fillRect(0, N - 8, N, 8);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const ruinMat = new THREE.MeshLambertMaterial({ map: winTex });
  const rubbleGeo = new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0);
  const rubbleMat = new THREE.MeshLambertMaterial({ color: 0x8a8278, flatShading: true });
  const trunkGeo = (() => { const a = new THREE.CylinderGeometry(0.02, 0.045, 1, 5).translate(0, 0.5, 0); return a; })();
  const branchGeo = (() => { const parts = [["c", 0x4a3c2a, 0, 0.45, 0, 0.025, 0.4, 0.025, 0, 0, 0.8], ["c", 0x4a3c2a, 0, 0.6, 0, 0.02, 0.3, 0.02, 1.4, 0, -0.7], ["c", 0x4a3c2a, 0, 0.7, 0, 0.018, 0.25, 0.018, 2.6, 0.6, 0.5]]; return merge(parts); })();
  const crownGeo = new THREE.IcosahedronGeometry(0.28, 0).translate(0, 0.75, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3c2a });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x8a8274, flatShading: true });
  const tuftGeo = merge([0, 1, 2, 3, 4].map(k => ["k", 0xb0a070, Math.cos(k * 1.3) * 0.03, 0, Math.sin(k * 1.3) * 0.03, 0.025, 0.1 + (k % 3) * 0.03, 0.025, 0, Math.cos(k * 1.3) * 0.35, Math.sin(k * 1.3) * 0.35]));
  const tuftMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x6e7440, flatShading: true });
  const branchMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  function buildChunk(ch) {
    for (const m of ch.meshes) { R.scene.remove(m); m.dispose(); }
    ch.meshes = [];
    const W = R.W0, x0 = ch.cx * CHUNK, y0 = ch.cy * CHUNK, x1 = Math.min(W.w, x0 + CHUNK), y1 = Math.min(W.h, y0 + CHUNK);
    const ruins = [], rubble = [], trees = [], crowns = [], rocks = [], tufts = [];
    const m = new M4(), q = new Q(), e = new THREE.Euler();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W.w + x, c = W.cover[i];
      if (A.G && A.G.world === W && A.G.blds.some(o => o.k === "clear" && o.x === x && o.y === y && o.built > 0.5)) continue;
      if (c === T.RUIN_L || c === T.RUIN_D) {
        const dense = c === T.RUIN_D, left = Math.min(1, W.amt[i] / (dense ? 60 : 24)), k = dense ? 2 + (H(x, y, 3) > 0.5) : 1 + (H(x, y, 3) > 0.6);
        const gy = R.heightAt(x + 0.5, y + 0.5);
        for (let j = 0; j < k; j++) {
          const sz = 0.3 + H(x, y, 30 + j) * (dense ? 0.38 : 0.3), ht = (dense ? 0.5 + H(x, y, 40 + j) ** 2 * 3.2 : 0.25 + H(x, y, 40 + j) * 0.8) * (0.35 + 0.65 * left);
          const px = x + 0.5 + (H(x, y, 10 + j) - 0.5) * (1 - sz), py = y + 0.5 + (H(x, y, 20 + j) - 0.5) * (1 - sz);
          e.set(0, (H(x, y, 50 + j) - 0.5) * 0.4, (H(x, y, 60 + j) - 0.5) * 0.08);
          m.compose(new V3(px, gy - 0.05, py), q.setFromEuler(e), new V3(sz, ht, sz * (0.8 + H(x, y, 70 + j) * 0.4)));
          ruins.push(m.clone(), H(x, y, 80 + j));
        }
        m.compose(new V3(x + 0.5 + (H(x, y, 5) - 0.5) * 0.4, gy - 0.05, y + 0.5 + (H(x, y, 6) - 0.5) * 0.4), q.identity(), new V3(0.5, 0.12 + 0.12 * left, 0.5));
        rubble.push(m.clone());
      } else if ((c === T.DIRT || c === T.ROCK || c === T.FARM || c === T.MARSH) && !W.road[i] && !(A.G && A.G.world === W && A.G.occ[i])) {
        // loose stones, junk and dead grass on open ground
        const r = H(x, y, 500);
        if (r > (c === T.ROCK ? 0.35 : 0.72)) { const px = x + 0.2 + H(x, y, 501) * 0.6, py = y + 0.2 + H(x, y, 502) * 0.6, s = 0.08 + H(x, y, 503) * (c === T.ROCK ? 0.25 : 0.12);
          e.set(0, H(x, y, 504) * 6, 0); m.compose(new V3(px, R.heightAt(px, py) - 0.02, py), q.setFromEuler(e), new V3(s * 1.3, s * 0.7, s)); rocks.push(m.clone()); }
        if (c !== T.ROCK) for (let j = 0; j < 3; j++) if (H(x, y, 510 + j) > (c === T.MARSH ? 0.3 : c === T.FARM ? 0.45 : 0.6)) {
          const px = x + 0.1 + H(x, y, 520 + j) * 0.8, py = y + 0.1 + H(x, y, 530 + j) * 0.8, s = 0.6 + H(x, y, 540 + j) * 0.7;
          e.set(0, H(x, y, 550 + j) * 6, 0); m.compose(new V3(px, R.heightAt(px, py) - 0.01, py), q.setFromEuler(e), new V3(s, s, s)); tufts.push(m.clone());
        }
      } else if (c === T.FOREST || c === T.SCRUB) {
        const k = c === T.FOREST ? 2 + (W.amt[i] > 15) : 1;
        for (let j = 0; j < k; j++) {
          const px = x + 0.2 + H(x, y, 60 + j) * 0.6, py = y + 0.2 + H(x, y, 70 + j) * 0.6, gy = R.heightAt(px, py);
          const s = c === T.FOREST ? 0.65 + H(x, y, 75 + j) * 0.5 : 0.3 + H(x, y, 75 + j) * 0.2;
          e.set((H(x, y, 76 + j) - 0.5) * 0.25, H(x, y, 77 + j) * 6, (H(x, y, 78 + j) - 0.5) * 0.25);
          m.compose(new V3(px, gy - 0.02, py), q.setFromEuler(e), new V3(s, s, s));
          trees.push(m.clone());
          if (H(x, y, 80 + j) > (c === T.FOREST ? 0.45 : 0.2)) crowns.push(m.clone());
        }
      }
    }
    const make = (geo, mat, list, colorFn) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, j) => im.setMatrixAt(j, mm));
      if (colorFn) { list.forEach((mm, j) => im.setColorAt(j, colorFn(j))); }
      im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere?.();
      R.scene.add(im); ch.meshes.push(im);
    };
    const rm = [], rc = [];
    for (let j = 0; j < ruins.length; j += 2) { rm.push(ruins[j]); rc.push(ruins[j + 1]); }
    const tint = new THREE.Color();
    make(ruinGeo, ruinMat, rm, j => { const v = rc[j]; return v > 0.85 ? tint.setRGB(0.62, 0.42, 0.34) : tint.setRGB(0.55 + v * 0.3, 0.53 + v * 0.28, 0.5 + v * 0.26); });
    make(rubbleGeo, rubbleMat, rubble);
    make(rubbleGeo, rockMat, rocks);
    make(tuftGeo, tuftMat, tufts, j => tint.setRGB(0.55 + H(j, 5, 6) * 0.25, 0.5 + H(j, 7, 8) * 0.18, 0.3));
    make(trunkGeo, trunkMat, trees);
    make(branchGeo, branchMat, trees);
    make(crownGeo, crownMat, crowns, j => tint.setRGB(0.42 + H(j, 1, 2) * 0.2, 0.45 + H(j, 3, 4) * 0.12, 0.25));
  }

  // Apply tile changes from the simulation: repaint the ground, rebuild touched chunks
  R.flushDirty = G => {
    const W = R.W0;
    if (G.dirty.length) {
      const seen = new Set(), chunks = new Set();
      for (const i of G.dirty) for (const d of [0, 1, -1, W.w, -W.w]) {
        const j = i + d; if (j < 0 || j >= W.cover.length || seen.has(j)) continue;
        seen.add(j); paintTile(j);
        chunks.add(Math.floor((j % W.w) / CHUNK) + Math.floor(((j / W.w) | 0) / CHUNK) * Math.ceil(W.w / CHUNK));
      }
      for (const c of chunks) buildChunk(R.chunks[c]);
      G.dirty.length = 0;
      R.texDirty = true;
    }
    if (R.texDirty && R.t - R.texT > 0.3) { R.tex.needsUpdate = true; R.texDirty = false; R.texT = R.t; }
  };
  // A clearing job hides the tile's ruins/trees once half done; rebuild those chunks when jobs change
  let lastClearSig = "";
  function clearJobs(G) {
    const sig = G.blds.filter(o => o.k === "clear" && o.built > 0.5).map(o => o.x + "," + o.y).join(";");
    if (sig === lastClearSig) return;
    lastClearSig = sig;
    for (const p of sig.split(";")) if (p) { const [x, y] = p.split(",").map(Number); G.dirty.push(y * R.W0.w + x); }
  }

  // ---------- overlay (radiation + land edge) ----------
  R.paintOverlay = (G, radMode) => {
    const W = R.W0, key = (G ? G.tier + ":" + G.hub.x + "," + G.hub.y : "none") + (radMode ? "R" : "") + (R.radVer || 0);
    if (key === R.ovKey) return;
    R.ovKey = key;
    const c = R.ovc, g = c.getContext("2d"), S = 4;
    g.clearRect(0, 0, c.width, c.height);
    // radiation
    const rc = document.createElement("canvas"); rc.width = W.w; rc.height = W.h;
    const rg = rc.getContext("2d"), im = rg.createImageData(W.w, W.h);
    for (let i = 0; i < W.w * W.h; i++) { const v = W.rad[i] / 255; im.data[i * 4] = 180; im.data[i * 4 + 1] = 235; im.data[i * 4 + 2] = 50; im.data[i * 4 + 3] = v > 0.1 ? Math.min(radMode ? 210 : 120, v * (radMode ? 280 : 160)) : 0; }
    rg.putImageData(im, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(rc, 0, 0, c.width, c.height);
    if (G) {
      const r = A.TIERS[G.tier].radius, cx = (G.hub.x + 1) * S, cy = (G.hub.y + 1) * S;
      g.fillStyle = "rgba(14,10,6,0.5)";
      g.beginPath(); g.rect(0, 0, c.width, c.height); g.moveTo(cx + r * S, cy); g.arc(cx, cy, r * S, 0, Math.PI * 2, true); g.fill("evenodd");
      g.strokeStyle = "rgba(255,200,110,0.95)"; g.lineWidth = 2.5; g.setLineDash([10, 7]);
      g.beginPath(); g.arc(cx, cy, r * S, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    R.ovTex.needsUpdate = true;
  };

  // ---------- camera ----------
  const DIST = z => 70 / z;
  const PITCH = z => 1.08 - Math.min(1, Math.max(0, (z - 0.6) / 6)) * 0.45;
  R.clampCam = () => {
    const W = R.W0; if (!W) return;
    R.cam.z = Math.max(0.55, Math.min(12, R.cam.z));
    R.cam.x = Math.max(0, Math.min(W.w, R.cam.x)); R.cam.y = Math.max(0, Math.min(W.h, R.cam.y));
  };
  let camY = 0;
  function placeCamera() {
    const { x, y, z, rot } = R.cam, d = DIST(z), p = PITCH(z);
    camY += (R.heightAt(x, y) - camY) * 0.15;
    R.camera.position.set(x + Math.sin(rot) * Math.cos(p) * d, camY + Math.sin(p) * d, y + Math.cos(rot) * Math.cos(p) * d);
    R.camera.lookAt(x, camY, y);
    R.camera.updateMatrixWorld();
  }
  R.panBy = (dx, dy) => {
    const d = DIST(R.cam.z), k = 2 * d * Math.tan(R.camera.fov * Math.PI / 360) / R.H, rot = R.cam.rot, p = PITCH(R.cam.z);
    R.cam.x -= (Math.cos(rot) * dx + Math.sin(rot) * dy / Math.sin(p)) * k;
    R.cam.y -= (-Math.sin(rot) * dx + Math.cos(rot) * dy / Math.sin(p)) * k;
    R.clampCam();
  };
  const ray = new THREE.Raycaster();
  R.toTile = (sx, sy) => {
    placeCamera();
    ray.setFromCamera(new THREE.Vector2(sx / R.W * 2 - 1, -(sy / R.H) * 2 + 1), R.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let h = R.heightAt(R.cam.x, R.cam.y), px = R.cam.x, pz = R.cam.y;
    for (let k = 0; k < 8; k++) { const t = (h - o.y) / d.y; px = o.x + d.x * t; pz = o.z + d.z * t; h = R.heightAt(px, pz); }
    return { x: px, y: pz };
  };
  R.toScreen = (tx, ty, lift = 0) => {
    const v = new V3(tx, R.heightAt(tx, ty) + lift, ty).project(R.camera);
    return { x: (v.x + 1) / 2 * R.W, y: (1 - v.y) / 2 * R.H, behind: v.z > 1 };
  };

  // ---------- light and weather ----------
  const SKY_DAY = new THREE.Color(0xcfb48a), SKY_DUSK = new THREE.Color(0xb86a3c), SKY_NIGHT = new THREE.Color(0x10131f), SKY_STORM = new THREE.Color(0x8fa060);
  function lighting(G) {
    const tod = G ? G.day % 1 : 0.42, a = (tod - 0.25) * Math.PI * 2, elev = Math.sin(a);
    const day = Math.max(0, Math.min(1, elev * 2.2 + 0.25));
    R.dark = 1 - day;
    const sky = SKY_NIGHT.clone().lerp(SKY_DUSK, Math.min(1, day * 2)).lerp(SKY_DAY, Math.max(0, day * 2 - 1));
    const storm = G && G.day < G.ev.stormUntil;
    if (storm) sky.lerp(SKY_STORM, 0.55);
    R.scene.background = sky; R.scene.fog.color.copy(sky);
    const d = DIST(R.cam.z);
    R.scene.fog.near = d * (storm ? 0.5 : 0.9); R.scene.fog.far = d * (storm ? 2 : 3.2) + 40;
    const sunDir = elev > -0.05 ? new V3(Math.cos(a), Math.max(0.12, elev), 0.45).normalize() : new V3(-0.4, 0.8, 0.5).normalize();
    R.sun.position.set(R.cam.x + sunDir.x * 60, camY + sunDir.y * 60, R.cam.y + sunDir.z * 60);
    R.sun.target.position.set(R.cam.x, camY, R.cam.y);
    R.sun.intensity = elev > -0.05 ? 0.4 + day * 1.6 : 0.55;
    R.sun.color.set(elev > -0.05 ? (day > 0.6 ? 0xffe6bc : 0xff9a5a) : 0x8090c0);
    R.hemi.intensity = 0.7 + day * 0.45;
    R.hemi.color.set(day > 0.3 ? 0xeadcc0 : 0x5a6a9a);
    const sc = R.sun.shadow.camera, ext = Math.min(70, d * 0.9);
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix();
    const glow = 0.45 + R.dark * 0.75;
    MAT.glow.color.setRGB(glow, glow, glow);
  }

  // ---------- settlers at work ----------
  // Every visible person has a job: workers walk out to the tree or ruin their building is working, chop or dig,
  // and carry the load home; builders go from site to site; farmers tend their beds; guards patrol; the rest commute.
  // The goods they "deliver" are what the simulation really produced since the last delivery.
  const walkGeo = merge([["c", 0xffffff, 0, 0.1, 0, 0.15, 0.2, 0.13], ["c", 0xffffff, -0.085, 0.13, 0, 0.04, 0.15, 0.04], ["c", 0xffffff, 0.085, 0.13, 0, 0.04, 0.15, 0.04]]);
  const legGeo = merge([["c", 0x3e352a, -0.035, 0, 0, 0.05, 0.12, 0.05], ["c", 0x3e352a, 0.035, 0, 0, 0.05, 0.12, 0.05], ["s", 0xd9b994, 0, 0.29, 0, 0.13, 0.13, 0.13], ["c", 0x5a4a38, 0, 0.36, 0, 0.15, 0.03, 0.15]]);
  const walkMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const WCOL = [0xd6c4a0, 0x8a6a4a, 0xb05a3a, 0x6c7a5a, 0x5a6a80, 0x9a8a70].map(c => new THREE.Color(c));
  // tools are drawn pointing up from the hand (pivot at 0,0,0)
  const TOOLS = {
    axe: merge([["c", 0x6b4a2a, 0, 0, 0, 0.02, 0.22, 0.02], ["b", 0x9a9a9a, 0.03, 0.17, 0, 0.06, 0.05, 0.015]]),
    pick: merge([["c", 0x6b4a2a, 0, 0, 0, 0.02, 0.22, 0.02], ["b", 0x8a8a8a, 0, 0.2, 0, 0.14, 0.025, 0.02]]),
    hammer: merge([["c", 0x6b4a2a, 0, 0, 0, 0.018, 0.16, 0.018], ["b", 0x777777, 0, 0.15, 0, 0.07, 0.035, 0.035]]),
    hoe: merge([["c", 0x6b4a2a, 0, 0, 0, 0.018, 0.26, 0.018], ["b", 0x888888, 0.025, 0.25, 0, 0.06, 0.015, 0.03]]),
    rifle: merge([["b", 0x3a2e22, 0, 0, 0, 0.025, 0.24, 0.03], ["b", 0x555555, 0, 0.18, 0, 0.015, 0.12, 0.015]]),
    wrench: merge([["b", 0x8a8a8a, 0, 0, 0, 0.02, 0.14, 0.02], ["b", 0x8a8a8a, 0, 0.13, 0, 0.05, 0.03, 0.02]]),
  };
  const CARRY = {
    wood: merge([["c", 0x8a6238, 0, 0, 0, 0.05, 0.26, 0.05, 0, 0, Math.PI / 2], ["c", 0x9b7146, 0, 0.04, 0.03, 0.045, 0.22, 0.045, 0, 0, Math.PI / 2]]),
    scrap: merge([["b", 0x8a8378, 0, 0, 0, 0.12, 0.08, 0.1], ["b", 0xa4532a, 0.02, 0.07, 0, 0.06, 0.04, 0.08, 0.4]]),
    food: merge([["c", 0x9b7146, 0, 0, 0, 0.13, 0.07, 0.13], ["s", 0x88a650, -0.02, 0.05, 0, 0.06, 0.05, 0.06], ["s", 0xc9a24a, 0.03, 0.05, 0.02, 0.06, 0.05, 0.06]]),
    meat: merge([["b", 0x8a3a2a, 0, 0, 0, 0.16, 0.06, 0.07]]),
    water: merge([["c", 0x4e7684, 0, 0, 0, 0.08, 0.11, 0.08]]),
  };
  for (const k in TOOLS) TOOLS[k].scale(1.5, 1.5, 1.5);
  for (const k in CARRY) CARRY[k].scale(1.4, 1.4, 1.4);
  const toolMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const partGeo = new THREE.BoxGeometry(0.035, 0.035, 0.035);
  const partMat = new THREE.MeshBasicMaterial({ vertexColors: false });
  const KIND = {
    scav: { mode: "mine", tool: "pick", carry: "scrap", res: ["scrap", "wood"], fx: 0x9a948a },
    lumber: { mode: "mine", tool: "axe", carry: "wood", res: ["wood"], fx: 0x8a6238 },
    hunter: { mode: "roam", tool: "rifle", carry: "meat", res: ["food"], wild: true },
    garden: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    farm: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    nursery: { mode: "field", tool: "hoe", fx: 0x6b5532 },
    hydro: { mode: "field", tool: "wrench", carry: "food", res: ["food"] },
    pump: { mode: "post", tool: "wrench", carry: "water", res: ["water"] },
    well: { mode: "post", tool: "wrench", carry: "water", res: ["water"] }, waterworks: { mode: "post", tool: "wrench", carry: "water", res: ["water"] },
    archive: { mode: "post", tool: "hammer" }, lab: { mode: "post", tool: "wrench" },
    purifier: { mode: "post", tool: "wrench" },
    watch: { mode: "patrol", tool: "rifle" }, barracks: { mode: "patrol", tool: "rifle" },
  };
  const PER_BLD = 3, MAX_AGENTS = 140;
  const tileObj = (x, y) => ({ x: Math.floor(x), y: Math.floor(y), s: 1, id: "t" + (Math.floor(y) * 1000 + Math.floor(x)) });
  const ctr = o => ({ x: o.x + o.s / 2, y: o.y + o.s / 2 });
  let routeBudget = 0;
  function go(G, a, from, to) {
    // set a route; returns false if we're out of route budget this frame
    if (routeBudget-- <= 0) return false;
    const pts = A.route(G, from, to) || [ctr(from), ctr(to)];
    a.pts = pts; a.k = 0; a.walking = true;
    return true;
  }
  function pickNear(G, o, test, r) {
    const W = R.W0, cx = o.x + o.s / 2, cy = o.y + o.s / 2;
    for (let tries = 0; tries < 24; tries++) {
      const x = Math.floor(cx + (Math.random() * 2 - 1) * r), y = Math.floor(cy + (Math.random() * 2 - 1) * r);
      if (x < 0 || y < 0 || x >= W.w || y >= W.h || !A.inLand(G, x, y)) continue;
      if (test(y * W.w + x, x, y)) return tileObj(x, y);
    }
    return null;
  }
  R.popups = [];
  const popup = (x, y, made, list) => {
    if (!made) return;
    const parts = [];
    for (const r of list) { const v = Math.floor(made[r] || 0); if (v > 0) { parts.push(`+${v} ${r}`); made[r] -= v; } }
    if (parts.length) R.popups.push({ x, y, text: parts.join("  "), t: 0 });
  };
  R.parts = [];
  const burst = (x, y, h, color, n = 4) => { for (let i = 0; i < n && R.parts.length < 260; i++) R.parts.push({ x, y: h + 0.15, z: y, vx: (Math.random() - 0.5) * 1.4, vy: 0.8 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.4, t: 0, c: color }); };

  function updateWalkers(G, dt) {
    const W = R.W0, gdt = dt * G.speed;
    routeBudget = 10;
    const homes = G.blds.filter(o => o.built >= 1 && B[o.k].house);
    if (!homes.length) { R.walkers = []; return; }
    const hub = A.seat(G) || homes[0];
    // who should be out and about
    const want = new Map();
    let total = 0;
    const sites = G.blds.filter(o => o.built < 1);
    const nb = Math.min(sites.length * 3, G.stats.builders || 0, 30);
    for (let i = 0; i < nb && total < MAX_AGENTS; i++, total++) want.set("b" + i, { role: "build" });
    for (const o of G.blds) {
      if (o.built < 1 || !o.staff || total >= MAX_AGENTS) continue;
      for (let i = 0; i < Math.min(o.staff, PER_BLD) && total < MAX_AGENTS; i++, total++) want.set("w" + o.id + ":" + i, { role: "work", bld: o });
    }
    const idle = Math.min(12, Math.max(0, Math.floor((G.stats.idle || 0) + G.pop * 0.05)));
    for (let i = 0; i < idle && total < MAX_AGENTS; i++, total++) want.set("c" + i, { role: "commute" });
    const have = new Map(R.walkers.map(a => [a.key, a]));
    R.walkers = R.walkers.filter(a => want.has(a.key) && (!a.bld || G.blds.includes(a.bld)));
    for (const [key, spec] of want) {
      if (have.has(key) && R.walkers.includes(have.get(key))) continue;
      const home = homes[(key.length * 7 + key.charCodeAt(key.length - 1) * 13) % homes.length];
      const start = spec.bld || home;
      const c = ctr(start);
      R.walkers.push({ key, ...spec, home, x: c.x, y: c.y, pts: null, k: 0, state: "start", t: Math.random() * 2, c: WCOL[(key.charCodeAt(1) + key.length) % WCOL.length], phase: Math.random() * 6, dir: 0, swing: 0, swingHit: () => false });
    }

    for (const a of R.walkers) {
      a.swing = 0;
      // walking
      if (a.walking) {
        const p = a.pts[a.k + 1];
        if (!p) { a.walking = false; a.arrived = true; }
        else {
          const ti = (a.y | 0) * W.w + (a.x | 0), onRoad = W.road[ti] > 0 || G.occ[ti] > 0;
          const sp = (onRoad ? 2.4 : 1.25) * gdt * (a.carry ? 0.85 : 1);
          const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
          if (d <= sp) { a.x = p.x; a.y = p.y; a.k++; } else { a.x += dx / d * sp; a.y += dy / d * sp; a.dir = Math.atan2(dx, dy); }
          a.phase += gdt * 10;
          continue;
        }
      }
      a.t -= gdt;
      if (a.role === "build") stepBuilder(G, a, sites, hub);
      else if (a.role === "work") stepWorker(G, a, hub);
      else stepCommuter(G, a, homes, hub);
    }
  }
  const at = (a, t) => { a.arrived = false; return t; };
  function face(a, x, y) { a.dir = Math.atan2(x - a.x, y - a.y); }

  function stepBuilder(G, a, sites, hub) {
    const s = a.site && G.blds.includes(a.site) && a.site.built < 1 ? a.site : null;
    if (!s) {
      if (!sites.length) return;
      const best = sites[Math.min(sites.length - 1, Math.floor(+a.key.slice(1) / 3))];
      a.site = best; a.state = "go";
      if (!go(G, a, tileObj(a.x, a.y), best)) a.site = null;
      a.tool = best && best.k === "clear" ? (A.needsClear(R.W0.cover[best.y * R.W0.w + best.x]) && R.W0.cover[best.y * R.W0.w + best.x] !== T.RUIN_L && R.W0.cover[best.y * R.W0.w + best.x] !== T.RUIN_D ? "axe" : "pick") : "hammer";
      return;
    }
    // at the site: work round its edge
    if (a.arrived || a.state === "go") { a.state = "work"; a.arrived = false; const ang = Math.random() * 6.28; a.wx = s.x + s.s / 2 + Math.cos(ang) * (s.s / 2 + 0.15); a.wy = s.y + s.s / 2 + Math.sin(ang) * (s.s / 2 + 0.15); a.x = a.wx; a.y = a.wy; }
    face(a, s.x + s.s / 2, s.y + s.s / 2);
    a.phase += 0; a.swing = 1;
    if (a.swingHit()) burst(s.x + s.s / 2 + (Math.random() - 0.5) * 0.3, s.y + s.s / 2 + (Math.random() - 0.5) * 0.3, R.heightAt(s.x + 0.5, s.y + 0.5), s.k === "clear" ? (a.tool === "axe" ? 0x8a6238 : 0x9a948a) : 0xffd070, 3);
  }

  function stepWorker(G, a, hub) {
    const o = a.bld, kind = KIND[o.k] || { mode: "post", tool: "wrench" }, W = R.W0;
    a.tool = kind.tool;
    if (!o.staff || o.eff <= 0) { // nothing to do: wait by the door
      if (a.state !== "idle") { a.state = "idle"; a.carry = null; const c = ctr(o); if (Math.hypot(a.x - c.x, a.y - c.y) > o.s) { if (!go(G, a, tileObj(a.x, a.y), o)) a.state = "x"; } }
      return;
    }
    if (kind.mode === "mine" || kind.mode === "roam") {
      if (a.state === "start" || a.state === "idle" || a.state === "x") {
        // head out to the tile the building is working (or any wild tile for hunters)
        let tgt = null;
        if (kind.mode === "mine" && o.cur != null && W.amt[o.cur] > 0) tgt = tileObj(o.cur % W.w, o.cur / W.w);
        if (kind.mode === "roam") tgt = pickNear(G, o, i => [T.FOREST, T.SCRUB, T.MARSH].includes(W.cover[i]), B[o.k].area || 6);
        if (!tgt) { a.state = "idle"; return; }
        if (!go(G, a, o, tgt)) return;
        a.tgt = tgt; a.state = "out"; a.carry = null; return;
      }
      if (a.state === "out" && a.arrived) { a.arrived = false; a.state = "work"; a.t = kind.mode === "roam" ? 40 + Math.random() * 30 : 50 + Math.random() * 30; a.ox = (Math.random() - 0.5) * 0.5; a.oy = (Math.random() - 0.5) * 0.5; a.x = a.tgt.x + 0.5 + a.ox; a.y = a.tgt.y + 0.5 + a.oy; }
      if (a.state === "work") {
        face(a, a.tgt.x + 0.5, a.tgt.y + 0.5);
        if (kind.mode === "mine") { a.swing = 1; if (a.swingHit()) burst(a.tgt.x + 0.5, a.tgt.y + 0.5, R.heightAt(a.tgt.x + 0.5, a.tgt.y + 0.5), kind.fx, 3); }
        else if (Math.random() < 0.01) { a.x = a.tgt.x + 0.5 + (Math.random() - 0.5) * 0.8; a.y = a.tgt.y + 0.5 + (Math.random() - 0.5) * 0.8; }
        if (a.t <= 0) { if (go(G, a, a.tgt, o)) { a.state = "home"; a.carry = kind.carry; } }
        return;
      }
      if (a.state === "home" && a.arrived) { a.arrived = false; const c = ctr(o); popup(c.x, c.y, o.made, kind.res); a.carry = null; a.state = "rest"; a.t = 4 + Math.random() * 6; return; }
      if (a.state === "rest" && a.t <= 0) a.state = "idle";
      return;
    }
    if (kind.mode === "patrol") {
      if (a.state === "start" || a.state === "idle" || (a.state === "watch" && a.t <= 0)) {
        const tgt = pickNear(G, o, i => !G.occ[i] && W.cover[i] !== T.WATER, 8);
        if (tgt && go(G, a, tileObj(a.x, a.y), tgt)) { a.state = "walk"; } return;
      }
      if (a.state === "walk" && a.arrived) { a.arrived = false; a.state = "watch"; a.t = 15 + Math.random() * 20; a.dir += Math.random() * 3; }
      return;
    }
    // field and post workers: work at spots on or beside the building, bring the harvest in now and then
    if (a.state === "start" || a.state === "idle" || (a.state === "work" && a.t <= 0)) {
      const c = ctr(o);
      if (a.state === "work" && kind.carry && Math.random() < 0.35) popup(c.x, c.y, o.made, kind.res);
      const r = kind.mode === "field" ? o.s / 2 - 0.15 : o.s / 2 + 0.2;
      const ang = Math.random() * 6.28, rr = kind.mode === "field" ? Math.random() * r : r, nx = c.x + Math.cos(ang) * rr, ny = c.y + Math.sin(ang) * rr;
      if (a.state === "start") { a.x = nx; a.y = ny; }
      else { a.pts = [{ x: a.x, y: a.y }, { x: nx, y: ny }]; a.k = 0; a.walking = true; } // stroll to the next bed or valve
      a.state = "work"; a.t = 12 + Math.random() * 18;
      if (kind.mode === "post") a.faceTo = c; else a.faceTo = null;
    }
    if (a.state === "work") { a.arrived = false; if (a.faceTo) face(a, a.faceTo.x, a.faceTo.y); a.swing = kind.mode === "field" ? 0.6 : 0.4; if (kind.fx && a.swingHit()) burst(a.x + Math.sin(a.dir) * 0.15, a.y + Math.cos(a.dir) * 0.15, R.heightAt(a.x, a.y), kind.fx, 2); }
  }

  function stepCommuter(G, a, homes, hub) {
    if (a.state === "start" || (a.state === "stay" && a.t <= 0)) {
      const spots = G.blds.filter(o => o.built >= 1 && (B[o.k].seat || o.k === "bar" || o.k === "market" || o.k === "store" || B[o.k].house));
      const to = spots[Math.random() * spots.length | 0];
      if (to && go(G, a, tileObj(a.x, a.y), to)) a.state = "walk";
      return;
    }
    if (a.state === "walk" && a.arrived) { a.arrived = false; a.state = "stay"; a.t = 10 + Math.random() * 25; }
  }

  function drawWalkers(dt) {
    const n = Math.min(MAX_AGENTS, R.walkers.length);
    if (!R.walkMesh) {
      R.walkMesh = new THREE.InstancedMesh(walkGeo, walkMat, MAX_AGENTS); R.walkMesh.castShadow = true; R.walkMesh.frustumCulled = false;
      R.legMesh = new THREE.InstancedMesh(legGeo, toolMat, MAX_AGENTS); R.legMesh.castShadow = true; R.legMesh.frustumCulled = false; R.scene.add(R.legMesh);
      R.toolMesh = {}; for (const k in TOOLS) { const m = new THREE.InstancedMesh(TOOLS[k], toolMat, MAX_AGENTS); m.frustumCulled = false; m.castShadow = true; R.toolMesh[k] = m; R.scene.add(m); }
      R.carryMesh = {}; for (const k in CARRY) { const m = new THREE.InstancedMesh(CARRY[k], toolMat, MAX_AGENTS); m.frustumCulled = false; m.castShadow = true; R.carryMesh[k] = m; R.scene.add(m); }
      R.partMesh = new THREE.InstancedMesh(partGeo, partMat, 260); R.partMesh.frustumCulled = false; R.scene.add(R.partMesh);
      R.scene.add(R.walkMesh);
    }
    const m = new M4(), q = new Q(), up = new V3(0, 1, 0), tc = {}, cc = {};
    for (const k in TOOLS) tc[k] = 0; for (const k in CARRY) cc[k] = 0;
    let k = 0;
    for (const a of R.walkers) {
      if (k >= n) break;
      if (!a.walking && (a.state === "rest" || a.state === "x")) continue; // indoors
      if (a.role === "commute" && a.state === "stay") continue;
      const gy = R.heightAt(a.x, a.y), bob = a.walking ? Math.abs(Math.sin(a.phase)) * 0.03 : 0;
      q.setFromAxisAngle(up, a.dir || 0);
      m.compose(new V3(a.x, gy + bob, a.y), q, new V3(1, 1, 1));
      R.walkMesh.setMatrixAt(k, m); R.walkMesh.setColorAt(k, a.c); R.legMesh.setMatrixAt(k, m); k++;
      // tool in hand: swings while working, held upright on the shoulder while walking
      const tool = a.carry ? null : a.tool;
      if (tool && TOOLS[tool]) {
        const sw = a.swing ? Math.max(0, Math.sin(a.swingPh || 0)) * 1.8 * a.swing : 0.3;
        const hand = new M4().compose(new V3(a.x + Math.sin(a.dir) * 0.08 + Math.cos(a.dir) * 0.09, gy + 0.18 + bob, a.y + Math.cos(a.dir) * 0.08 - Math.sin(a.dir) * 0.09), q, new V3(1, 1, 1));
        hand.multiply(new M4().makeRotationX(sw - 0.2));
        R.toolMesh[tool].setMatrixAt(tc[tool]++, hand);
      }
      if (a.carry && CARRY[a.carry]) {
        m.compose(new V3(a.x, gy + 0.46 + bob, a.y), q, new V3(1, 1, 1));
        R.carryMesh[a.carry].setMatrixAt(cc[a.carry]++, m);
      }
    }
    R.walkMesh.count = k; R.walkMesh.instanceMatrix.needsUpdate = true; R.legMesh.count = k; R.legMesh.instanceMatrix.needsUpdate = true; if (R.walkMesh.instanceColor) R.walkMesh.instanceColor.needsUpdate = true;
    for (const t in tc) { R.toolMesh[t].count = tc[t]; R.toolMesh[t].instanceMatrix.needsUpdate = true; }
    for (const t in cc) { R.carryMesh[t].count = cc[t]; R.carryMesh[t].instanceMatrix.needsUpdate = true; }
    // flying chips, dust and sparks
    let j = 0; const col2 = new THREE.Color();
    R.parts = R.parts.filter(p => (p.t += dt) < 0.7);
    for (const p of R.parts) {
      p.vy -= 5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = 1 - p.t / 0.7;
      m.compose(new V3(p.x, p.y, p.z), q.identity(), new V3(s, s, s));
      R.partMesh.setMatrixAt(j, m); R.partMesh.setColorAt(j, col2.set(p.c)); j++;
    }
    R.partMesh.count = j; R.partMesh.instanceMatrix.needsUpdate = true; if (R.partMesh.instanceColor) R.partMesh.instanceColor.needsUpdate = true;
  }
  // advance tool swings; a "hit" is the moment the tool comes down
  function swingAll(dt, G) {
    if (!G.speed) { for (const a of R.walkers) a.swingHit = () => false; return; }
    for (const a of R.walkers) {
      const before = a.swingPh || 0;
      a.swingPh = before + (a.swing ? dt * (5 + Math.min(G.speed, 4)) : 0);
      const hit = a.swing && Math.floor(before / (Math.PI * 2)) !== Math.floor(a.swingPh / (Math.PI * 2));
      a.swingHit = () => hit;
    }
  }

  // ---------- contact shadows and smoke ----------
  const aoGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const aoMat = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 8, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.55, "rgba(0,0,0,0.38)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  })();
  // where chimneys and fires are: [x, y, z, size]
  const SMOKE = { house: [[0.72, 0.95, 0.36, 0.7]], shack: [[0.25, 0.8, 0.3, 0.6]], generator: [[0.75, 1.12, 0.3, 1.2]], workshop: [[1.6, 1.32, 0.4, 1]], reactor: [[2.3, 1.85, 2.2, 2.2]], hall: [[1.55, 0.25, 1.75, 0.7]], bar: [[0.85, 0.25, 0.12, 0.6]] };
  const FIRE = { hub: [1, 0.02, 1, 1], hall: [1.55, 0.17, 1.75, 0.45] };
  const smokeTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const SMAX = 400, smoke = [];
  function smokeFrom(x, y, z, size, id, force) {
    if (smoke.length >= SMAX) return;
    if (!force && Math.random() > R.lastDt * 1.3 * (A.G?.speed ? 1 : 0)) return; // about two puffs a second per chimney
    smoke.push({ x, y, z, s: size, t: 0, life: 3 + Math.random() * 2, vx: 0.08 + Math.random() * 0.06, vz: 0.04 * (Math.random() - 0.5) });
  }
  function drawSmoke() {
    if (!R.smoke) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SMAX * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(SMAX * 3), 3));
      R.smoke = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, map: smokeTex, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true, opacity: 0.55 }));
      R.smoke.frustumCulled = false; R.scene.add(R.smoke);
    }
    const dt = R.lastDt, pos = R.smoke.geometry.attributes.position, colA = R.smoke.geometry.attributes.color;
    let n = 0;
    for (let i = smoke.length - 1; i >= 0; i--) { const p = smoke[i]; p.t += dt; if (p.t > p.life) smoke.splice(i, 1); }
    const lit = 0.8 - R.dark * 0.55, sky = R.scene.background || new THREE.Color(0.8, 0.7, 0.55);
    for (const p of smoke) {
      const k = p.t / p.life;
      pos.setXYZ(n, p.x + p.vx * p.t * p.s, p.y + p.t * 0.28 * p.s, p.z + p.vz * p.t);
      const f = Math.min(1, k * k * 1.3); // old puffs melt into the sky
      colA.setXYZ(n, lit * 0.78 * (1 - f) + sky.r * f, lit * 0.75 * (1 - f) + sky.g * f, lit * 0.72 * (1 - f) + sky.b * f); n++;
    }
    R.smoke.geometry.setDrawRange(0, n); pos.needsUpdate = true; colA.needsUpdate = true;
  }

  // ---------- buildings ----------
  const tmp = new M4(), tq = new Q(), AX = { x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
  function drawBuildings(G) {
    for (const k in pools) pools[k].n = 0;
    const W = R.W0;
    for (const o of G.blds) {
      if (o.k === "road" || o.k === "clear") continue;
      const { hi, lo } = o.py || (o.py = plotY(o.x, o.y, o.s));
      const built = Math.min(1, o.built);
      // an upgrade keeps the old building standing for the first half of the work, then the new one rises
      const oldStage = o.upFrom && built < 0.5, k = oldStage ? o.upFrom : o.k;
      const mdl = R.model(k);
      // foundation, and a soft contact shadow round the base
      tmp.compose(new V3(o.x, lo - 0.15, o.y), tq.identity(), new V3(o.s, hi - lo + 0.17, o.s));
      add("found", R.model("found").body, MAT.body, tmp, false);
      tmp.compose(new V3(o.x + o.s / 2, hi + 0.012, o.y + o.s / 2), tq.identity(), new V3(o.s + 0.5, 1, o.s + 0.5));
      add("ao", aoGeo, aoMat, tmp, false);
      const sy = built >= 1 || oldStage ? 1 : o.upFrom ? Math.max(0.04, (built - 0.5) * 2) : Math.max(0.04, built);
      tmp.compose(new V3(o.x, hi, o.y), tq.identity(), new V3(1, sy, 1));
      add(k + ".b", mdl.body, MAT.body, tmp);
      if (oldStage) add(k + ".g", mdl.glow, MAT.glow, tmp, false);
      if (built >= 1) {
        for (const p of SMOKE[o.k] || []) if (B[o.k].house || o.eff > 0) smokeFrom(o.x + p[0], hi + p[1], o.y + p[2], p[3] || 1, o.id);
        add(o.k + ".g", mdl.glow, MAT.glow, tmp, false);
        mdl.anim.forEach((a, j) => {
          const on = o.eff > 0 || o.k === "windmill" || a.swing;
          const ang = a.swing ? Math.sin(R.t * a.speed + o.id) * 1.6 : (on ? R.t * a.speed + o.id : o.id);
          const m = new M4().makeTranslation(o.x + a.pivot[0], hi + a.pivot[1], o.y + a.pivot[2]).multiply(new M4().makeRotationAxis(AX[a.axis], ang));
          add(o.k + ".a" + j, a.geom, MAT.body, m);
        });
        if (o.k === "wall") for (const [dx, dy, r] of [[1, 0, 0], [0, 1, -Math.PI / 2], [-1, 0, Math.PI], [0, -1, Math.PI / 2]]) {
          const n = A.bldAt(G, o.x + dx, o.y + dy);
          if (n && n.k === "wall") { tmp.compose(new V3(o.x + 0.5, hi, o.y + 0.5), tq.setFromAxisAngle(AX.y, r), new V3(1, 1, 1)); add("wallseg", R.model("wallseg").body, MAT.body, tmp); }
        }
      } else {
        const ht = Math.max(HEIGHT[o.k] || 1, o.upFrom ? HEIGHT[o.upFrom] || 1 : 0);
        tmp.compose(new V3(o.x, hi, o.y), tq.identity(), new V3(o.s, ht * Math.min(1, built + 0.35), o.s));
        add("scaffold", R.model("scaffold").body, MAT.body, tmp, false);
      }
    }
    for (const k in pools) { const p = pools[k]; p.mesh.count = p.n; p.mesh.instanceMatrix.needsUpdate = true; if (p.need > p.cap) pool(k, p.mesh.geometry, p.mesh.material, p.mesh.castShadow); }
    drawSmoke();
    // the fire at the seat: an open campfire, then a brazier outside the meeting hall
    const hub = G.blds.find(o => FIRE[o.k] && (o.built >= 1 || (o.upFrom && o.built < 0.5)));
    const fp = hub && FIRE[hub.built >= 1 ? hub.k : hub.upFrom];
    if (R.flame) R.flame.visible = R.flame2.visible = !!fp;
    if (!fp) R.fire.intensity = 0;
    if (fp) {
      const y = (hub.py || plotY(hub.x, hub.y, 2)).hi + fp[1];
      if (!R.flame) {
        R.flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6).translate(0, 0.17, 0), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
        R.flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6).translate(0, 0.11, 0), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
        R.scene.add(R.flame, R.flame2);
      }
      const f = 1 + Math.sin(R.t * 11) * 0.12 + Math.sin(R.t * 17) * 0.08;
      R.flame.position.set(hub.x + fp[0], y + 0.04, hub.y + fp[2]); R.flame.scale.set(fp[3], f * fp[3], fp[3]);
      R.flame2.position.copy(R.flame.position); R.flame2.scale.set(fp[3], f * 1.1 * fp[3], fp[3]);
      if (R.t % 0.25 < R.lastDt) smokeFrom(hub.x + fp[0], y + 0.35 * fp[3], hub.y + fp[2], 0.8, hub.id, true);
      R.fire.position.set(hub.x + fp[0], y + 0.6, hub.y + fp[2]);
      R.fire.intensity = (0.6 + R.dark * 3) * f;
      R.flame.visible = R.flame2.visible = true;
    }
  }

  // ---------- placement ghost, selection, work radius ----------
  const footMat = new THREE.MeshBasicMaterial({ color: 0xb6f07a, transparent: true, opacity: 0.4, depthWrite: false, fog: false });
  const footBad = new THREE.MeshBasicMaterial({ color: 0xe0503a, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
  const footGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  function drawPlacement(G, ui) {
    if (!R.foot) { R.foot = new THREE.Group(); R.scene.add(R.foot); }
    const grp = R.foot;
    while (grp.children.length) grp.remove(grp.children[0]);
    if (!ui.place || ui.hx == null) return;
    const k = ui.place, b = B[k], tiles = ui.line || [{ x: ui.hx, y: ui.hy }];
    for (const p of tiles.slice(0, 200)) {
      const why = A.canPlace(G, k, p.x, p.y), s = b.size, { hi } = plotY(p.x, p.y, s);
      const q = new THREE.Mesh(footGeo, why ? footBad : footMat); q.position.set(p.x, hi + 0.04, p.y); q.scale.set(s, 1, s); q.renderOrder = 3; grp.add(q);
      if (!b.tool && k !== "road" && tiles.length < 40) {
        const mdl = R.model(k);
        const g = new THREE.Mesh(mdl.body, MAT.ghost); g.position.set(p.x, hi, p.y); grp.add(g);
        if (mdl.glow) { const gg = new THREE.Mesh(mdl.glow, MAT.ghostGlow); gg.position.copy(g.position); grp.add(gg); }
      }
    }
  }
  function drawSelection(G, ui) {
    const o = ui.sel;
    const area = ui.place ? B[ui.place].area : o && B[o.k].area;
    const ctr = ui.place ? (ui.hx != null ? { x: ui.hx + B[ui.place].size / 2, y: ui.hy + B[ui.place].size / 2 } : null) : o ? { x: o.x + o.s / 2, y: o.y + o.s / 2 } : null;
    const key = area && ctr ? area + ":" + ctr.x + ":" + ctr.y : "";
    if (key !== R.ringKey) {
      R.ringKey = key;
      if (R.ring) { R.scene.remove(R.ring); R.ring.geometry.dispose(); R.ring = null; }
      if (key) {
        const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, x = ctr.x + Math.cos(a) * area, y = ctr.y + Math.sin(a) * area; pts.push(new V3(x, R.heightAt(x, y) + 0.08, y)); }
        R.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf0c878, fog: false }));
        R.scene.add(R.ring);
      }
    }
    if (!R.selBox) { R.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)), new THREE.LineBasicMaterial({ color: 0xf3d08a, fog: false })); R.scene.add(R.selBox); }
    R.selBox.visible = !!o;
    if (o) { const { hi, lo } = o.py || plotY(o.x, o.y, o.s); R.selBox.position.set(o.x - 0.05, lo - 0.1, o.y - 0.05); R.selBox.scale.set(o.s + 0.1, hi - lo + (HEIGHT[o.k] || 1) + 0.2, o.s + 0.1); }
  }

  // ---------- 2D overlay: labels and rain ----------
  function overlay2d(G) {
    const g = R.og, dpr = R.dpr, W = R.W0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, R.ov.width, R.ov.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (R.cam.z < 1.9 && W.places) {
      g.font = "600 14px 'Barlow Condensed', sans-serif"; g.textAlign = "center";
      for (const p of W.places) {
        const q = R.toScreen(p.x, p.y, 1.5);
        if (q.behind || q.x < -60 || q.y < -20 || q.x > R.W + 60 || q.y > R.H + 20) continue;
        const t = p.n.toUpperCase();
        g.fillStyle = "rgba(10,8,6,0.75)"; g.fillText(t, q.x + 1, q.y + 1);
        g.fillStyle = "rgba(245,230,195,0.92)"; g.fillText(t, q.x, q.y);
      }
    }
    if (G && R.popups.length) {
      g.font = "700 15px 'Barlow Condensed', sans-serif"; g.textAlign = "center";
      R.popups = R.popups.filter(p => (p.t += R.lastDt) < 2.6);
      for (const p of R.popups) {
        const q = R.toScreen(p.x, p.y, 1.2 + p.t * 0.5);
        if (q.behind) continue;
        g.globalAlpha = Math.min(1, (2.6 - p.t) * 1.5);
        g.fillStyle = "rgba(10,8,6,0.8)"; g.fillText(p.text, q.x + 1, q.y + 1);
        g.fillStyle = "#f3e2a8"; g.fillText(p.text, q.x, q.y);
      }
      g.globalAlpha = 1;
    }
    if (G && G.day < G.ev.stormUntil) {
      g.strokeStyle = "rgba(210,230,140,0.4)"; g.lineWidth = 1;
      for (let k = 0; k < 70; k++) { const x = (k * 97 + R.t * 420) % R.W, y = (k * 53 + R.t * 170 * (1 + k % 3)) % R.H; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 14, y + 5); g.stroke(); }
    }
  }

  // ---------- frame ----------
  R.frame = (G, ui, dt) => {
    if (!R.W0) return;
    R.t += dt; R.lastDt = dt;
    if (G) { clearJobs(G); R.flushDirty(G); if (G.radDirty) { G.radDirty = false; R.radVer = (R.radVer || 0) + 1; } }
    else if (R.texDirty) { R.tex.needsUpdate = true; R.texDirty = false; }
    R.paintOverlay(G, ui.radMode);
    placeCamera();
    lighting(G);
    if (G) {
      drawBuildings(G);
      swingAll(dt, G); updateWalkers(G, dt); drawWalkers(G.speed ? dt : 0);
      drawPlacement(G, ui); drawSelection(G, ui);
    } else {
      for (const k in pools) pools[k].mesh.count = 0;
      if (R.walkMesh) { R.walkMesh.count = 0; R.legMesh.count = 0; for (const k in R.toolMesh) R.toolMesh[k].count = 0; for (const k in R.carryMesh) R.carryMesh[k].count = 0; R.partMesh.count = 0; }
      if (R.flame) R.flame.visible = R.flame2.visible = false;
      if (R.smoke) R.smoke.geometry.setDrawRange(0, 0);
      R.fire.intensity = 0;
      if (R.selBox) R.selBox.visible = false;
      if (R.foot) while (R.foot.children.length) R.foot.remove(R.foot.children[0]);
      if (ui.pick) drawPick(ui.pick);
      else if (R.pickG) R.pickG.visible = false;
    }
    if (G && R.pickG) R.pickG.visible = false;
    R.renderer.render(R.scene, R.camera);
    overlay2d(G);
  };
  function drawPick(p) {
    if (!R.pickG) {
      R.pickG = new THREE.Group();
      const m = R.model("hub");
      R.pickG.add(new THREE.Mesh(m.body, MAT.body), new THREE.Mesh(m.glow, MAT.glow));
      R.pickRing = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf0c878, fog: false }));
      R.scene.add(R.pickG, R.pickRing);
    }
    R.pickG.visible = true;
    const { hi } = plotY(p.x, p.y, 2);
    R.pickG.position.set(p.x, hi, p.y);
    const key = p.x + "," + p.y;
    if (R.pickKey !== key) {
      R.pickKey = key;
      const r = A.TIERS[0].radius, pts = [];
      for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, x = p.x + 1 + Math.cos(a) * r, y = p.y + 1 + Math.sin(a) * r; pts.push(new V3(x, R.heightAt(x, y) + 0.1, y)); }
      R.pickRing.geometry.dispose(); R.pickRing.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
    R.pickRing.visible = true;
  }
  R.hidePick = () => { if (R.pickG) { R.pickG.visible = false; R.pickRing.visible = false; } };

  // ---------- building icons for the build menu ----------
  const icons = {};
  R.icon = k => {
    if (icons[k]) return icons[k];
    if (!R.iconR) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      R.iconR = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); R.iconR.toneMapping = THREE.ACESFilmicToneMapping; R.iconR.toneMappingExposure = 1.3;
      R.iconS = new THREE.Scene();
      R.iconS.add(new THREE.HemisphereLight(0xf0e4c8, 0x4a3c2c, 1.1));
      const s = new THREE.DirectionalLight(0xffe2b0, 1.6); s.position.set(3, 5, 4); R.iconS.add(s);
      R.iconC = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    }
    const b = B[k], m = R.model(k), g = new THREE.Group();
    g.add(new THREE.Mesh(m.body, MAT.body)); if (m.glow) g.add(new THREE.Mesh(m.glow, MAT.glow));
    m.anim.forEach(a => { const am = new THREE.Mesh(a.geom, MAT.body); am.position.set(...a.pivot); g.add(am); });
    const s = b.size, ht = HEIGHT[k] || 1;
    R.iconS.add(g);
    const d = Math.max(s, ht) * 2.6 + 0.6;
    R.iconC.position.set(s / 2 + d * 0.55, ht * 0.45 + d * 0.6, s / 2 + d * 0.75); R.iconC.lookAt(s / 2, ht * 0.38, s / 2);
    MAT.glow.color.setRGB(0.8, 0.8, 0.8);
    R.iconR.render(R.iconS, R.iconC);
    R.iconS.remove(g);
    return (icons[k] = R.iconR.domElement.toDataURL());
  };

  // ---------- flat map preview for the map chooser ----------
  R.thumb = (W, size = 320) => {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"), { w, h, elev } = W, rel = (W.emax - W.emin) || 1, k = Math.min(6, rel / (W.tile || 50)) * 1.2 + 0.4;
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, e = (xx, yy) => elev[Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))] / 255;
      const hs = Math.max(-0.35, Math.min(0.35, (-(e(x + 1, y) - e(x - 1, y)) - (e(x, y + 1) - e(x, y - 1))) * k * 2.2));
      const col = A.TERRAIN[W.cover[i]].col, m = 1 + hs;
      let r = col[0] * m, gg = col[1] * m, bb = col[2] * m;
      if (W.road[i]) r = gg = bb = 60;
      const rv = W.rad[i] / 255; if (rv > 0.12) { r = r * (1 - rv * 0.6) + 190 * rv * 0.6; gg = gg * (1 - rv * 0.6) + 230 * rv * 0.6; bb = bb * (1 - rv * 0.6) + 60 * rv * 0.6; }
      im.data.set([r, gg, bb, 255], i * 4);
    }
    const t = document.createElement("canvas"); t.width = w; t.height = h; t.getContext("2d").putImageData(im, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, size, size);
    return c;
  };
})();
