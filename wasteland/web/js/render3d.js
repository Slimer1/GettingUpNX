// Ashland: 3D drawing with three.js. The ground is one textured height mesh; ruins and trees are instanced in chunks;
// buildings are instanced per type; settlers walk real routes along roads and paths.
(() => {
  const A = ASH, T = A.T, B = A.B, THREE = window.THREE;
  const PX = 12;           // ground texture pixels per tile
  const CHUNK = 120;       // game tiles per side of a ruins/trees chunk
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
    o: () => new THREE.TorusGeometry(0.4, 0.1, 8, 24).rotateX(Math.PI / 2).translate(0, 0.1, 0), // ring lying flat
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
  // small props shared by many models
  const crate = (b, x, z, sz = 0.16, y = 0, ry = 0, c = C.woodL) => b.push(["b", c, x, y, z, sz, sz, sz, ry], ["b", 0x5a4632, x, y + sz * 0.45, z, sz * 1.03, sz * 0.1, sz * 1.03, ry]);
  const barrel = (b, x, z, c = C.rust, y = 0, s = 0.14) => b.push(["c", c, x, y, z, s, s * 1.5, s], ["c", 0x3a332c, x, y + s * 0.4, z, s * 1.04, s * 0.07, s * 1.04], ["c", 0x3a332c, x, y + s * 1.05, z, s * 1.04, s * 0.07, s * 1.04]);
  const sandbag = (b, x, z, ry = 0, y = 0) => b.push(["b", 0xa89870, x, y, z, 0.16, 0.07, 0.09, ry]);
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
    // ---- food & water ----
    rain: () => { const b = []; // a tarp funnel on posts draining into a big barrel
      for (const [x, z] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) b.push(["b", C.wood, x, 0, z, 0.05, 0.8, 0.05]);
      for (const [x, z, w, d] of [[0.5, 0.12, 0.8, 0.04], [0.5, 0.88, 0.8, 0.04], [0.12, 0.5, 0.04, 0.8], [0.88, 0.5, 0.04, 0.8]]) b.push(["b", 0x5a4632, x, 0.76, z, w, 0.04, d]);
      b.push(["b", 0x5f7a78, 0.5, 0.63, 0.3, 0.8, 0.02, 0.44, 0, 0.55], ["b", 0x587270, 0.5, 0.63, 0.7, 0.8, 0.02, 0.44, 0, -0.55], ["b", 0x667e7a, 0.3, 0.635, 0.5, 0.44, 0.02, 0.8, 0, 0, -0.55], ["b", 0x5c7674, 0.7, 0.635, 0.5, 0.44, 0.02, 0.8, 0, 0, 0.55], ["c", 0x3a4a48, 0.5, 0.48, 0.5, 0.1, 0.06, 0.1], ["c", C.metalD, 0.5, 0.34, 0.5, 0.04, 0.14, 0.04]);
      barrel(b, 0.5, 0.5, 0x3f6f88, 0, 0.3); b.push(["c", C.wat, 0.5, 0.455, 0.5, 0.26, 0.01, 0.26]);
      barrel(b, 0.2, 0.82, C.rust, 0, 0.14); barrel(b, 0.82, 0.22, 0x6f7a70, 0, 0.13); b.push(["c", C.metal, 0.34, 0.12, 0.66, 0.025, 0.2, 0.025, 0, 0, Math.PI / 4]);
      return { body: b, glow: [] }; },
    pump: () => { const b = [["b", C.wood, 0.5, 0, 0.5, 0.86, 0.08, 0.86]]; // cast-iron hand pump filling a trough
      for (let k = 0; k < 5; k++) b.push(["b", 0x5a4632, 0.5, 0.08, 0.1 + k * 0.2, 0.86, 0.004, 0.02]);
      b.push(["c", 0x2f4a50, 0.45, 0.08, 0.42, 0.15, 0.44, 0.15], ["c", 0x223a40, 0.45, 0.08, 0.42, 0.2, 0.05, 0.2], ["c", 0x223a40, 0.45, 0.52, 0.42, 0.18, 0.04, 0.18], ["c", 0x223a40, 0.45, 0.4, 0.42, 0.045, 0.22, 0.045, 0, Math.PI / 2]);
      b.push(["b", C.woodL, 0.45, 0.08, 0.8, 0.56, 0.14, 0.2], ["b", C.wat, 0.45, 0.2, 0.8, 0.5, 0.01, 0.14], ["b", 0x5a4632, 0.45, 0.08, 0.8, 0.58, 0.02, 0.22]);
      b.push(["c", C.rust, 0.45, 0.12, 0.42, 0.07, 0.43, 0.07, 0, 0, Math.PI / 2], ["c", C.rust, 0.04, 0, 0.42, 0.08, 0.16, 0.08]);
      b.push(["c", 0x4e7684, 0.8, 0.08, 0.2, 0.22, 0.42, 0.22], ["c", 0x3a332c, 0.8, 0.2, 0.2, 0.23, 0.02, 0.23], ["c", 0x3a332c, 0.8, 0.4, 0.2, 0.23, 0.02, 0.23], ["b", C.metal, 0.83, 0.08, 0.72, 0.1, 0.12, 0.1]);
      return { body: b, glow: [], anim: [{ parts: [["b", 0x223a40, 0, 0, -0.16, 0.035, 0.035, 0.36], ["b", 0x223a40, 0, -0.18, 0.04, 0.02, 0.2, 0.02], ["c", 0x6b4a2a, 0, -0.02, -0.34, 0.05, 0.05, 0.05]], pivot: [0.45, 0.58, 0.42], axis: "x", speed: 3, rock: 0.35 }] }; },
    garden: () => { const b = [["b", C.soil, 1, 0, 1, 1.9, 0.04, 1.9]]; // scrap-sided raised beds, a scarecrow and a tyre planter
      const beds = [[0.5, 0.45, "cab"], [1.5, 0.45, "corn"], [0.5, 1.15, "tom"], [1.5, 1.15, "cab"]];
      for (const [x, z, kind] of beds) {
        b.push(["b", (x + z) % 1 ? C.rust : C.metal, x, 0.04, z, 0.8, 0.16, 0.44], ["b", 0x4a3a28, x, 0.2, z, 0.74, 0.01, 0.38]);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
          const px = x - 0.27 + i * 0.18, pz = z - 0.09 + j * 0.18;
          if (kind === "cab") b.push(["s", (i + j) % 2 ? 0x7a9a48 : 0x93b060, px, 0.19, pz, 0.15, 0.1, 0.15]);
          if (kind === "corn") b.push(["c", 0x8a9a40, px, 0.2, pz, 0.02, 0.34, 0.02], ["k", 0x9aaa50, px, 0.36, pz, 0.08, 0.18, 0.08], ["c", C.gold, px + 0.025, 0.36, pz, 0.03, 0.08, 0.03]);
          if (kind === "tom") b.push(["c", C.wood, px, 0.2, pz, 0.012, 0.3, 0.012], ["s", 0x6c8a40, px, 0.26, pz, 0.12, 0.16, 0.12], ["s", 0xc8402e, px + 0.04, 0.3, pz + 0.03, 0.04, 0.04, 0.04], ["s", 0xc8402e, px - 0.03, 0.36, pz, 0.035, 0.035, 0.035]);
        }
      }
      b.push(["c", 0x5a4632, 1.0, 0.04, 1.72, 0.03, 0.7, 0.03], ["b", 0x5a4632, 1.0, 0.52, 1.72, 0.44, 0.03, 0.03], ["b", 0x6a7a90, 1.0, 0.36, 1.72, 0.18, 0.2, 0.08], ["s", 0xc8b080, 1.0, 0.58, 1.72, 0.12, 0.13, 0.12], ["c", 0x6a5030, 1.0, 0.69, 1.72, 0.2, 0.015, 0.2], ["k", 0x6a5030, 1.0, 0.7, 1.72, 0.12, 0.1, 0.12]);
      b.push(["o", 0x1e1c1a, 0.25, 0.04, 1.75, 0.5, 0.5, 0.5], ["s", 0x7a9a48, 0.25, 0.08, 1.75, 0.18, 0.12, 0.18], ["c", 0x6f7a70, 1.75, 0.04, 1.75, 0.12, 0.12, 0.12], ["c", 0x6f7a70, 1.83, 0.1, 1.75, 0.02, 0.12, 0.02, 0, 0, -0.8], ["b", C.woodL, 1.6, 0.04, 1.85, 0.18, 0.12, 0.14]);
      return { body: b, glow: [] }; },
    fisher: () => { const b = [["b", C.wood, 0.5, 0, 0.62, 0.9, 0.05, 0.7]]; // a plank jetty hut with nets drying, a rowing boat and a smoking rack
      for (let k = 0; k < 6; k++) b.push(["b", k % 2 ? 0x7a5a3a : 0x8a6a44, 0.5, 0.05, 0.3 + k * 0.12, 0.9, 0.006, 0.1]);
      b.push(["b", 0x6a5a48, 0.32, 0.05, 0.62, 0.42, 0.3, 0.36], ["r", 0x4a5040, 0.32, 0.35, 0.62, 0.5, 0.16, 0.44], ["b", 0x2a2420, 0.32, 0.05, 0.805, 0.12, 0.2, 0.01]);
      b.push(["c", 0x5a4632, 0.72, 0.05, 0.42, 0.02, 0.4, 0.02], ["c", 0x5a4632, 0.72, 0.05, 0.82, 0.02, 0.4, 0.02], ["b", 0x5a4632, 0.72, 0.43, 0.62, 0.02, 0.02, 0.42], ["b", 0x9a9478, 0.72, 0.18, 0.62, 0.008, 0.25, 0.38, 0, 0.08]);
      for (let k = 0; k < 3; k++) b.push(["b", 0x8a9a90, 0.86, 0.3 - k * 0.03, 0.5 + k * 0.1, 0.02, 0.1, 0.035]);
      b.push(["c", 0x5a4632, 0.86, 0.05, 0.45, 0.015, 0.34, 0.015], ["c", 0x5a4632, 0.86, 0.05, 0.75, 0.015, 0.34, 0.015], ["b", 0x5a4632, 0.86, 0.38, 0.6, 0.015, 0.015, 0.32]);
      b.push(["q", 0x5a6a5a, 0.42, 0.02, 0.12, 0.6, 0.12, 0.2], ["b", 0x6a5434, 0.42, 0.06, 0.12, 0.08, 0.01, 0.18], ["c", C.woodL, 0.38, 0.08, 0.12, 0.01, 0.4, 0.01, 0, 0, 1.3]);
      b.push(["c", 0x3a3632, 0.1, 0.05, 0.88, 0.1, 0.12, 0.1], ["c", C.wood, 0.13, 0.05, 0.3, 0.012, 0.28, 0.012, 0, 0.6, 0.3]);
      return { body: b, glow: [["b", C.win, 0.42, 0.18, 0.805, 0.08, 0.08, 0.01]] }; },
    cellar: () => { const b = [["b", 0x5a4a38, 0.5, 0, 0.5, 0.92, 0.05, 0.92]]; // a turf-roofed cellar dug into a mound, logs of glowing mushrooms outside
      b.push(["h", 0x5a5a38, 0.48, -0.06, 0.42, 0.82, 0.5, 0.7], ["b", 0x6a6a6a, 0.48, 0.03, 0.78, 0.34, 0.26, 0.06], ["b", 0x2a2018, 0.48, 0.03, 0.81, 0.18, 0.2, 0.02], ["r", C.wood, 0.48, 0.29, 0.78, 0.38, 0.08, 0.1]);
      b.push(["c", C.metalD, 0.22, 0.2, 0.32, 0.04, 0.22, 0.04], ["c", C.metalD, 0.22, 0.42, 0.32, 0.06, 0.02, 0.06]);
      for (let k = 0; k < 3; k++) { const z = 0.88 - k * 0.0, x = 0.14 + k * 0.03; b.push(["c", 0x6a5034, x + (k ? 0.62 : 0), 0.05, 0.62 + k * 0.1, 0.07, 0.34, 0.07, 0, 0, Math.PI / 2]); }
      for (let k = 0; k < 7; k++) { const x = 0.72 + (k % 3) * 0.08, z = 0.6 + Math.floor(k / 3) * 0.1; b.push(["c", 0xd8d0b8, x, 0.08, z + 0.03, 0.012, 0.03, 0.012], ["h", k % 2 ? 0xc87a4a : 0xb8a080, x, 0.1, z + 0.03, 0.05, 0.03, 0.05]); }
      b.push(["b", C.woodL, 0.12, 0.05, 0.86, 0.14, 0.1, 0.12], ["c", 0x5a6a50, 0.85, 0.05, 0.15, 0.08, 0.12, 0.08]);
      return { body: b, glow: [["h", 0x9aff8a, 0.8, 0.12, 0.66, 0.05, 0.025, 0.05], ["h", 0x9aff8a, 0.88, 0.12, 0.76, 0.04, 0.02, 0.04], ["b", 0xffcf80, 0.48, 0.13, 0.815, 0.06, 0.06, 0.01]] }; },
    coop: () => { const b = [["b", 0x6a5a40, 0.5, 0, 0.5, 0.92, 0.04, 0.92]]; // a raised hen house with a ramp, a wire run and hens
      for (const [x, z] of [[0.15, 0.15], [0.55, 0.15], [0.15, 0.45], [0.55, 0.45]]) b.push(["b", C.wood, x, 0.04, z, 0.03, 0.18, 0.03]);
      b.push(["b", 0x9a7a54, 0.35, 0.2, 0.3, 0.46, 0.24, 0.36], ["r", 0x7a3a2a, 0.35, 0.44, 0.3, 0.52, 0.16, 0.42], ["b", 0x2a2018, 0.35, 0.24, 0.485, 0.1, 0.1, 0.01], ["b", C.woodL, 0.35, 0.05, 0.6, 0.1, 0.01, 0.26, 0, 0.6]);
      for (let k = 0; k < 5; k++) b.push(["c", 0x8a8a80, 0.1 + k * 0.2, 0.04, 0.92, 0.012, 0.22, 0.012], ["c", 0x8a8a80, 0.92, 0.04, 0.12 + k * 0.2, 0.012, 0.22, 0.012]);
      b.push(["b", 0xb0b0a8, 0.5, 0.04, 0.92, 0.84, 0.18, 0.004], ["b", 0xb0b0a8, 0.92, 0.04, 0.5, 0.004, 0.18, 0.84]);
      for (let k = 0; k < 5; k++) { const x = 0.25 + (k * 37 % 5) * 0.12, z = 0.66 + (k % 2) * 0.12, w = k % 3 ? 0xe8e0d0 : 0x9a6a40; b.push(["s", w, x, 0.04, z, 0.07, 0.06, 0.09], ["s", w, x, 0.08, z + 0.04, 0.04, 0.04, 0.04], ["b", 0xc8402e, x, 0.12, z + 0.05, 0.012, 0.015, 0.02]); }
      b.push(["c", C.metal, 0.82, 0.04, 0.3, 0.12, 0.05, 0.12], ["c", 0x5a4632, 0.82, 0.04, 0.12, 0.08, 0.14, 0.08]);
      return { body: b, glow: [] }; },
    orchard: () => { const b = [["b", 0x6a5a36, 1, 0, 1, 1.94, 0.04, 1.94]]; // rows of gnarled apple trees, ladders, baskets and a cider press shed
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        if (i === 2 && j === 2) continue;
        const x = 0.32 + i * 0.62, z = 0.32 + j * 0.6;
        b.push(["c", 0x5a4632, x, 0.04, z, 0.05, 0.28, 0.05], ["s", (i + j) % 2 ? 0x6e8040 : 0x7a8a48, x, 0.24, z, 0.42, 0.3, 0.42], ["s", 0x86904a, x + 0.06, 0.34, z - 0.04, 0.26, 0.2, 0.26]);
        for (let k = 0; k < 4; k++) b.push(["s", k % 2 ? 0xc84030 : 0xd8b040, x + Math.cos(k * 1.7) * 0.17, 0.3 + (k % 2) * 0.08, z + Math.sin(k * 1.7) * 0.17, 0.045, 0.045, 0.045]);
      }
      b.push(["b", 0x7a6044, 1.56, 0.04, 1.56, 0.46, 0.3, 0.38], ["r", 0x5a4a3a, 1.56, 0.34, 1.56, 0.52, 0.14, 0.44], ["b", 0x2a2018, 1.56, 0.04, 1.755, 0.14, 0.22, 0.01]);
      b.push(["c", 0x7a5a3a, 1.2, 0.04, 1.85, 0.1, 0.08, 0.1], ["s", 0xc84030, 1.2, 0.1, 1.85, 0.08, 0.04, 0.08], ["c", 0x7a5a3a, 0.62, 0.04, 0.95, 0.1, 0.08, 0.1], ["s", 0xd8b040, 0.62, 0.1, 0.95, 0.08, 0.04, 0.08]);
      b.push(["b", C.woodL, 0.94, 0.04, 0.62, 0.02, 0.4, 0.06, 0, 0.25], ["b", C.woodL, 0.94, 0.04, 0.7, 0.02, 0.4, 0.06, 0, 0.25]);
      return { body: b, glow: [] }; },
    hunter: () => { const b = [], cz = 0.4, W = 0.62; // log cabin with antlers over the door, a hide on a frame and a meat rack
      for (let k = 0; k < 4; k++) b.push(["c", k % 2 ? C.wood : 0x8a6238, 0.45 + W / 2, 0.05 + k * 0.1, cz + 0.25, 0.1, W, 0.1, 0, 0, Math.PI / 2], ["c", k % 2 ? 0x8a6238 : C.wood, 0.45 + W / 2, 0.05 + k * 0.1, cz - 0.25, 0.1, W, 0.1, 0, 0, Math.PI / 2]);
      b.push(["b", C.wood, 0.45, 0, cz, W - 0.04, 0.42, 0.46], ["r", 0x4a3c2a, 0.45, 0.42, cz, W + 0.16, 0.28, 0.66], ["b", 0x3a2e22, 0.45, 0, cz + 0.26, 0.15, 0.3, 0.02]);
      for (const sx of [-1, 1]) b.push(["c", 0xe0d8c0, 0.45 + sx * 0.03, 0.34, cz + 0.27, 0.015, 0.14, 0.015, 0, 0, -sx * 0.7], ["c", 0xe0d8c0, 0.45 + sx * 0.09, 0.4, cz + 0.27, 0.012, 0.08, 0.012, 0, 0, sx * 0.2], ["c", 0xe0d8c0, 0.45 + sx * 0.12, 0.36, cz + 0.27, 0.012, 0.07, 0.012, 0, 0, -sx * 0.6]);
      b.push(["s", 0xe8e0d0, 0.45, 0.31, cz + 0.275, 0.06, 0.05, 0.05]);
      b.push(["c", 0x5a4632, 0.86, 0, 0.42, 0.025, 0.5, 0.025], ["c", 0x5a4632, 0.86, 0, 0.78, 0.025, 0.5, 0.025], ["b", 0x5a4632, 0.86, 0.46, 0.6, 0.02, 0.02, 0.38], ["b", 0x5a4632, 0.86, 0.1, 0.6, 0.02, 0.02, 0.38], ["b", 0x8a5a3a, 0.86, 0.13, 0.6, 0.015, 0.3, 0.3, 0, 0.05]);
      b.push(["c", 0x5a4632, 0.15, 0, 0.88, 0.02, 0.4, 0.02], ["c", 0x5a4632, 0.55, 0, 0.88, 0.02, 0.4, 0.02], ["b", 0x5a4632, 0.35, 0.38, 0.88, 0.42, 0.02, 0.02]);
      for (let k = 0; k < 4; k++) b.push(["b", k % 2 ? 0x8a3a2a : 0x9a4a30, 0.21 + k * 0.09, 0.24, 0.88, 0.04, 0.14, 0.02]);
      b.push(["c", 0x6b4a2a, 0.12, 0, 0.12, 0.12, 0.1, 0.12]);
      return { body: b, glow: [["b", C.win, 0.25, 0.18, cz + 0.255, 0.1, 0.1, 0.01]] }; },
    purifier: () => { const b = [["b", C.conc, 0.5, 0, 0.5, 0.86, 0.06, 0.86]]; // raised clean-water tank, filter columns and a water-drop sign
      for (const [x, z] of [[0.2, 0.2], [0.5, 0.2], [0.2, 0.5], [0.5, 0.5]]) b.push(["b", C.metalD, x, 0.06, z, 0.04, 0.42, 0.04]);
      b.push(["c", 0xd8e0e0, 0.35, 0.48, 0.35, 0.42, 0.36, 0.42], ["h", 0xd8e0e0, 0.35, 0.84, 0.35, 0.42, 0.1, 0.42], ["c", 0x5a8aa0, 0.35, 0.62, 0.35, 0.43, 0.06, 0.43]);
      for (let k = 0; k < 3; k++) b.push(["c", 0x8ab0b8, 0.7 + (k % 2) * 0.12, 0.06, 0.48 + k * 0.14, 0.1, 0.42, 0.1], ["c", C.metalD, 0.7 + (k % 2) * 0.12, 0.48, 0.48 + k * 0.14, 0.11, 0.03, 0.11]);
      b.push(["c", C.metal, 0.35, 0.3, 0.5, 0.035, 0.36, 0.035, 0, Math.PI / 2], ["c", C.metal, 0.35, 0.3, 0.72, 0.035, 0.4, 0.035, 0, 0, -Math.PI / 2], ["b", C.metalD, 0.2, 0.06, 0.82, 0.24, 0.18, 0.16]);
      b.push(["c", C.metalD, 0.1, 0.06, 0.1, 0.02, 0.6, 0.02], ["s", 0x3a8ad0, 0.1, 0.56, 0.1, 0.14, 0.14, 0.14], ["k", 0x3a8ad0, 0.1, 0.62, 0.1, 0.1, 0.12, 0.1]);
      return { body: b, glow: [["b", C.cyan, 0.2, 0.15, 0.905, 0.14, 0.05, 0.01], ["c", C.cyan, 0.35, 0.94, 0.35, 0.06, 0.03, 0.06]] }; },
    farm: () => { const b = [["b", 0x6b5532, 1.5, 0, 1.5, 2.94, 0.04, 2.94]]; // crop fields, a red barn, a silo, an irrigation ditch and a tractor
      for (let r = 0; r < 7; r++) { b.push(["b", 0x5a4428, 0.6, 0.04, 0.3 + r * 0.38, 1.0, 0.05, 0.16]); for (let k = 0; k < 6; k++) b.push(["s", r % 2 ? 0x7a9a48 : 0x8aa850, 0.18 + k * 0.17, 0.06, 0.3 + r * 0.38, 0.14, 0.12, 0.14]); }
      for (let r = 0; r < 5; r++) b.push(["b", r % 2 ? 0xc8a848 : 0xb89a40, 1.65, 0.04, 1.35 + r * 0.32, 0.9, 0.2, 0.26]);
      b.push(["b", C.wat, 1.18, 0.02, 1.5, 0.12, 0.04, 2.8], ["b", 0x5a4428, 1.11, 0.02, 1.5, 0.02, 0.06, 2.8], ["b", 0x5a4428, 1.25, 0.02, 1.5, 0.02, 0.06, 2.8]);
      b.push(["b", 0xa23a2a, 2.35, 0.04, 0.6, 0.95, 0.5, 0.75], ["r", 0x5a3a30, 2.35, 0.54, 0.6, 1.0, 0.36, 0.8], ["b", 0xe0d8c8, 2.35, 0.04, 0.98, 0.36, 0.4, 0.02], ["b", 0xe0d8c8, 2.35, 0.24, 0.99, 0.48, 0.03, 0.01, 0, 0, 0.85], ["b", 0xe0d8c8, 2.35, 0.24, 0.99, 0.48, 0.03, 0.01, 0, 0, -0.85], ["b", 0xe0d8c8, 2.35, 0.55, 0.985, 0.14, 0.12, 0.02]);
      b.push(["c", 0xb0aa9c, 2.75, 0.04, 1.5, 0.42, 1.1, 0.42], ["h", 0x8a8a8a, 2.75, 1.14, 1.5, 0.42, 0.2, 0.42], ["c", 0x8e887c, 2.75, 0.35, 1.5, 0.43, 0.03, 0.43], ["c", 0x8e887c, 2.75, 0.7, 1.5, 0.43, 0.03, 0.43]);
      b.push(["b", 0x4a7a3a, 2.35, 0.1, 2.45, 0.3, 0.16, 0.2], ["b", 0x4a7a3a, 2.42, 0.26, 2.45, 0.14, 0.14, 0.18], ["c", 0x1e1c1a, 2.27, 0.12, 2.36, 0.2, 0.05, 0.2, 0, Math.PI / 2], ["c", 0x1e1c1a, 2.27, 0.12, 2.54, 0.2, 0.05, 0.2, 0, -Math.PI / 2], ["c", 0x1e1c1a, 2.47, 0.06, 2.36, 0.1, 0.04, 0.1, 0, Math.PI / 2], ["c", 0x1e1c1a, 2.47, 0.06, 2.54, 0.1, 0.04, 0.1, 0, -Math.PI / 2], ["c", C.dark, 2.44, 0.4, 2.42, 0.015, 0.1, 0.015]);
      for (let k = 0; k < 4; k++) b.push(["c", C.metal, 1.65, 0.04, 1.3 + k * 0.45, 0.015, 0.32, 0.015], ["k", C.metalD, 1.65, 0.36, 1.3 + k * 0.45, 0.05, 0.03, 0.05]);
      return { body: b, glow: [["b", C.win, 2.1, 0.3, 0.975, 0.1, 0.08, 0.01]] }; },
    hydro: () => { const b = [["b", C.concD, 1, 0, 1, 1.9, 0.08, 1.9], ["b", C.conc, 1, 0.08, 1, 1.86, 0.18, 1.86]]; // a glasshouse on a low wall, racks of plants under purple grow lights
      for (const x of [0.08, 0.5, 1.0, 1.5, 1.92]) for (const z of [0.08, 1.92]) b.push(["b", 0x3a3a3a, x, 0.26, z, 0.04, 0.6, 0.04]);
      for (const z of [0.08, 1.92]) b.push(["b", 0x9cc8c0, 1, 0.26, z, 1.84, 0.58, 0.015]);
      for (const x of [0.08, 1.92]) b.push(["b", 0x9cc8c0, x, 0.26, 1, 0.015, 0.58, 1.84]);
      b.push(["r", 0xa8d4cc, 1, 0.86, 1, 1.94, 0.5, 1.94], ["b", 0x3a3a3a, 1, 1.35, 1, 1.96, 0.03, 0.04]);
      for (const x of [0.4, 1.0, 1.6]) b.push(["r", 0x3a3a3a, x, 0.86, 1, 0.02, 0.5, 1.96]);
      b.push(["b", 0x3a3a3a, 1, 0.26, 1.93, 0.3, 0.5, 0.02], ["c", 0x4e7684, 1.75, 0.08, 1.75, 0.22, 0.5, 0.22]);
      const g = [];
      for (let k = 0; k < 4; k++) for (const y of [0.3, 0.55]) { b.push(["b", C.metalD, 1, y, 0.4 + k * 0.38, 1.4, 0.02, 0.22]); for (let i = 0; i < 6; i++) b.push(["s", (i + k) % 2 ? C.green : 0x6c9a40, 0.4 + i * 0.24, y + 0.02, 0.4 + k * 0.38, 0.14, 0.1, 0.14]); g.push(["b", C.purple, 1, y + 0.2, 0.4 + k * 0.38, 1.3, 0.015, 0.04]); }
      return { body: b, glow: g }; },
    // ---- industry ----
    scav: () => { const b = []; // a junkyard: a tin hut, heaps of salvage, a wrecked car and a jib crane
      b.push(["b", C.metal, 0.3, 0, 0.25, 0.46, 0.34, 0.4], ["b", C.rust, 0.3, 0.34, 0.25, 0.54, 0.03, 0.5, 0, -0.12], ["b", 0x3a2e22, 0.3, 0, 0.455, 0.14, 0.26, 0.02]);
      for (const [x, z, s, c] of [[0.72, 0.3, 0.32, 0x8a8378], [0.62, 0.55, 0.24, C.rust], [0.85, 0.55, 0.2, 0x6f6a60]]) b.push(["s", c, x, -0.04, z, s, s * 0.7, s]);
      for (let k = 0; k < 6; k++) b.push(["b", [C.rust, C.metal, 0x5f7060, C.rustL, 0x7a6a52, C.metalD][k], 0.6 + (k % 3) * 0.1, 0.12 + (k > 2) * 0.05, 0.3 + (k % 2) * 0.22, 0.12, 0.03, 0.08, k * 0.9, 0.3, k * 0.4]);
      b.push(["b", 0x8a4a30, 0.35, 0, 0.78, 0.5, 0.12, 0.24], ["b", 0x7a3a28, 0.32, 0.12, 0.78, 0.28, 0.1, 0.22], ["b", 0x1a2a2a, 0.32, 0.13, 0.891, 0.24, 0.07, 0.005]);
      for (const [x, z] of [[0.18, 0.67], [0.52, 0.67], [0.18, 0.89], [0.52, 0.89]]) b.push(["c", 0x1e1c1a, x, 0.06, z, 0.1, 0.04, 0.1, 0, Math.PI / 2]);
      b.push(["b", C.rustL, 0.9, 0, 0.9, 0.06, 1.0, 0.06], ["b", C.rustL, 0.72, 0.95, 0.9, 0.42, 0.05, 0.05], ["b", C.rustL, 0.84, 0.75, 0.9, 0.03, 0.3, 0.03, 0, 0, -0.8], ["c", C.dark, 0.54, 0.62, 0.9, 0.008, 0.34, 0.008], ["b", 0x3a332c, 0.54, 0.58, 0.9, 0.06, 0.05, 0.03]);
      b.push(["b", C.woodL, 0.12, 0.3, 0.47, 0.18, 0.08, 0.015]);
      return { body: b, glow: [] }; },
    lumber: () => { const b = []; // a cabin, a big log stack, a saw bench with a round blade and a chopping block
      b.push(["b", C.wood, 0.28, 0, 0.25, 0.44, 0.34, 0.4], ["r", 0x5a4a38, 0.28, 0.34, 0.25, 0.54, 0.22, 0.5], ["b", 0x3a2e22, 0.28, 0, 0.455, 0.13, 0.26, 0.02]);
      const L = 0.42, x0 = 0.55;
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) b.push(["c", (k + row) % 2 ? 0x8a6238 : 0x9b7146, x0 + L, 0.05 + row * 0.085, 0.14 + k * 0.09 + row * 0.045, 0.09, L, 0.09, 0, 0, Math.PI / 2], ["c", 0xc8a070, x0 + L + 0.002, 0.05 + row * 0.085, 0.14 + k * 0.09 + row * 0.045, 0.07, 0.004, 0.07, 0, 0, Math.PI / 2]);
      b.push(["b", 0x5a4632, 0.6, 0, 0.78, 0.04, 0.2, 0.04], ["b", 0x5a4632, 0.9, 0, 0.78, 0.04, 0.2, 0.04], ["b", C.woodL, 0.75, 0.2, 0.78, 0.4, 0.04, 0.2], ["c", 0xb0b0b0, 0.75, 0.24, 0.78, 0.2, 0.01, 0.2, 0, Math.PI / 2, 0], ["c", 0x9b7146, 0.95, 0.27, 0.86, 0.06, 0.38, 0.06, 0, 0, Math.PI / 2]);
      b.push(["c", 0x8a6238, 0.25, 0, 0.78, 0.16, 0.14, 0.16], ["c", 0xc8a070, 0.25, 0.14, 0.78, 0.15, 0.003, 0.15], ["c", 0x6b4a2a, 0.27, 0.14, 0.78, 0.015, 0.18, 0.015, 0, 0, -0.6], ["b", 0x9a9a9a, 0.37, 0.27, 0.78, 0.07, 0.05, 0.015, 0, 0, -0.6]);
      for (const [x, z] of [[0.1, 0.92], [0.45, 0.94]]) b.push(["c", 0x6b4a2a, x, 0, z, 0.1, 0.05, 0.1], ["c", 0xc8a070, x, 0.05, z, 0.09, 0.003, 0.09]);
      return { body: b, glow: [] }; },
    leacher: () => { const b = [], g = []; // a hopper and wash drum on a frame, a conveyor up from a dug pit, lead-lined drums and a hazard sign
      b.push(["b", 0x3a3026, 0.3, -0.02, 0.32, 0.42, 0.04, 0.42], ["j", 0x6a5a44, 0.3, -0.02, 0.32, 0.36, 0.1, 0.34]);
      for (const [x, z] of [[0.58, 0.42], [0.86, 0.42], [0.58, 0.7], [0.86, 0.7]]) b.push(["b", C.metalD, x, 0, z, 0.03, 0.42, 0.03]);
      b.push(["p", C.rust, 0.72, 0.3, 0.56, 0.34, 0.28, 0.34], ["b", C.rust, 0.72, 0.58, 0.56, 0.3, 0.06, 0.3], ["c", 0x7d776c, 0.72, 0.18, 0.56, 0.22, 0.34, 0.22, 0, 0, Math.PI / 2]);
      b.push(["b", 0x3a3632, 0.46, 0.08, 0.4, 0.5, 0.025, 0.08, 0.6, 0, 0.5], ["b", C.dark, 0.72, 0, 0.88, 0.3, 0.06, 0.1]);
      for (const [x, z] of [[0.14, 0.78], [0.26, 0.86], [0.12, 0.92]]) { b.push(["c", 0x4a5a3a, x, 0, z, 0.1, 0.15, 0.1], ["c", 0xb8e050, x, 0.15, z, 0.06, 0.01, 0.06]); }
      b.push(["c", 0x5a4632, 0.95, 0, 0.12, 0.02, 0.4, 0.02], ["b", C.gold, 0.95, 0.34, 0.12, 0.14, 0.14, 0.01, 0, 0, Math.PI / 4]);
      g.push(["s", 0xb8e050, 0.72, 0.6, 0.56, 0.05, 0.05, 0.05]);
      return { body: b, glow: g }; },
    wclean: () => { const b = [], g = []; // settling tanks and an ion filter column on the bank, a pipe out to the water and a jetty
      b.push(["b", C.concD, 0.5, 0, 0.5, 0.96, 0.05, 0.96]);
      for (const [x, z] of [[0.28, 0.3], [0.62, 0.3]]) b.push(["c", C.conc, x, 0.05, z, 0.3, 0.2, 0.3], ["c", 0x4e7684, x, 0.24, z, 0.26, 0.012, 0.26], ["o", 0x8a8478, x, 0.22, z, 0.32, 0.3, 0.32]);
      b.push(["c", 0x8a9498, 0.82, 0.05, 0.64, 0.12, 0.6, 0.12], ["k", 0x6a7478, 0.82, 0.65, 0.64, 0.13, 0.08, 0.13], ["b", C.metalD, 0.52, 0.05, 0.7, 0.36, 0.25, 0.22], ["b", C.dark, 0.52, 0.12, 0.815, 0.1, 0.12, 0.01]);
      b.push(["c", C.metal, 0.45, 0.12, 0.96, 0.04, 0.5, 0.04, 0, Math.PI / 2], ["b", C.wood, 0.15, 0.02, 0.9, 0.2, 0.03, 0.3]);
      b.push(["b", C.gold, 0.52, 0.2, 0.816, 0.08, 0.08, 0.01, 0, 0, Math.PI / 4]);
      g.push(["b", 0x8ff0a0, 0.82, 0.4, 0.705, 0.04, 0.12, 0.01], ["b", 0x8ff0a0, 0.45, 0.2, 0.816, 0.03, 0.03, 0.01]);
      return { body: b, glow: g, anim: [{ parts: [["b", C.metalD, -0.12, 0, -0.01, 0.24, 0.02, 0.02], ["b", C.metalD, -0.01, 0, -0.12, 0.02, 0.02, 0.24]], pivot: [0.28, 0.26, 0.3], axis: "y", speed: 1.2 }] }; },
    haul: () => { const b = []; // a carters' yard: an open lean-to over two handcarts, a stack of sacks, a yoke rack and a signpost
      b.push(["b", C.woodL, 0.5, 0, 0.2, 0.86, 0.42, 0.06], ["b", C.wood, 0.1, 0, 0.5, 0.05, 0.42, 0.6], ["b", C.wood, 0.9, 0, 0.5, 0.05, 0.42, 0.6]);
      for (const x of [0.1, 0.9]) b.push(["c", 0x5a4632, x, 0, 0.82, 0.025, 0.36, 0.025]);
      b.push(["r", 0x6a5a48, 0.5, 0.42, 0.5, 0.94, 0.16, 0.74]);
      for (const [x, z, ry] of [[0.32, 0.5, 0.1], [0.68, 0.56, -0.15]]) { // handcarts: a tray on two spoked wheels with long shafts
        b.push(["b", 0x8a6238, x, 0.1, z, 0.2, 0.06, 0.26, ry], ["b", 0x6b4a2a, x, 0.16, z - 0.13, 0.2, 0.05, 0.015, ry], ["b", 0x6b4a2a, x - 0.1, 0.16, z, 0.015, 0.05, 0.26, ry], ["b", 0x6b4a2a, x + 0.1, 0.16, z, 0.015, 0.05, 0.26, ry]);
        for (const dx of [-0.12, 0.12]) b.push(["c", 0x3a2e22, x + dx, 0.08, z, 0.08, 0.02, 0.08, 0, 0, Math.PI / 2]);
        for (const dx of [-0.06, 0.06]) b.push(["b", 0x6b4a2a, x + dx, 0.1, z + 0.24, 0.015, 0.015, 0.24, ry]);
      }
      b.push(["b", 0x9a7146, 0.32, 0.18, 0.5, 0.06, 0.05, 0.08], ["c", 0x7a8a8a, 0.68, 0.2, 0.56, 0.05, 0.08, 0.05]);
      for (const [x, z, y] of [[0.84, 0.88, 0], [0.92, 0.82, 0], [0.88, 0.85, 0.09]]) b.push(["s", C.canvas, x, y, z, 0.09, 0.08, 0.08]);
      crate(b, 0.18, 0.88, 0.12); crate(b, 0.18, 0.88, 0.1, 0.12); barrel(b, 0.84, 0.3, C.rust, 0, 0.11);
      b.push(["c", 0x5a4632, 0.5, 0, 0.94, 0.02, 0.48, 0.02], ["b", 0xd8c898, 0.5, 0.42, 0.94, 0.22, 0.08, 0.015], ["b", 0x7a3a2a, 0.5, 0.42, 0.95, 0.06, 0.04, 0.005]);
      return { body: b, glow: [] }; },
    store: () => { const b = []; // a timber shed with its doors open, crates, sacks and barrels
      b.push(["b", C.woodL, 0.5, 0, 0.42, 0.78, 0.48, 0.6], ["r", 0x5a4a38, 0.5, 0.48, 0.42, 0.88, 0.28, 0.7]);
      for (let k = 0; k < 6; k++) b.push(["b", 0x8a6238, 0.13 + k * 0.148, 0, 0.725, 0.012, 0.48, 0.012]);
      b.push(["b", 0x1e1a16, 0.5, 0, 0.723, 0.36, 0.38, 0.01], ["b", C.wood, 0.25, 0, 0.82, 0.02, 0.38, 0.18, 0.4], ["b", C.wood, 0.75, 0, 0.82, 0.02, 0.38, 0.18, -0.4]);
      crate(b, 0.42, 0.64, 0.14); crate(b, 0.56, 0.64, 0.14); crate(b, 0.49, 0.64, 0.12, 0.14);
      crate(b, 0.12, 0.9, 0.14, 0, 0.3); crate(b, 0.12, 0.9, 0.11, 0.14, 0.5);
      for (const [x, z] of [[0.86, 0.92], [0.7, 0.95]]) b.push(["s", C.canvas, x, 0, z, 0.14, 0.12, 0.12]);
      barrel(b, 0.9, 0.14, C.rust, 0, 0.13); barrel(b, 0.9, 0.3, 0x5f7060, 0, 0.12);
      b.push(["b", 0xd8c898, 0.5, 0.5, 0.735, 0.3, 0.08, 0.01]);
      return { body: b, glow: [] }; },
    generator: () => { const b = []; // a wood-fired boiler with a chimney, a flywheel and a power pole
      b.push(["b", C.brick, 0.42, 0, 0.45, 0.6, 0.16, 0.42], ["c", 0x3a3632, 0.72, 0.18, 0.45, 0.32, 0.58, 0.32, 0, 0, Math.PI / 2], ["c", 0x2a2622, 0.72, 0.18, 0.45, 0.34, 0.03, 0.34, 0, 0, Math.PI / 2], ["c", 0x2a2622, 0.42, 0.18, 0.45, 0.34, 0.03, 0.34, 0, 0, Math.PI / 2]);
      b.push(["b", 0x2a2622, 0.14, 0, 0.45, 0.12, 0.4, 0.4], ["c", 0x2a2622, 0.3, 0.3, 0.45, 0.12, 0.85, 0.12], ["c", 0x1e1c1a, 0.3, 1.13, 0.45, 0.15, 0.04, 0.15], ["c", C.metal, 0.6, 0.5, 0.45, 0.04, 0.1, 0.04]);
      for (let row = 0; row < 2; row++) for (let k = 0; k < 3; k++) b.push(["c", 0x8a6238, 0.62, 0.04 + row * 0.08, 0.78 + k * 0.07, 0.07, 0.3, 0.07, 0, 0, Math.PI / 2]);
      b.push(["c", 0x5a4632, 0.9, 0, 0.12, 0.03, 1.1, 0.03], ["b", 0x5a4632, 0.9, 1.02, 0.12, 0.26, 0.025, 0.025], ["s", 0x8ab0b8, 0.79, 1.04, 0.12, 0.03, 0.04, 0.03], ["s", 0x8ab0b8, 1.01, 1.04, 0.12, 0.03, 0.04, 0.03], ["c", C.dark, 0.79, 0.62, 0.12, 0.006, 0.45, 0.006, 0, 0.5, 0.6]);
      b.push(["b", C.gold, 0.14, 0.24, 0.652, 0.1, 0.1, 0.01, 0, 0, Math.PI / 4]);
      return { body: b, glow: [["b", 0xff7a30, 0.14, 0.06, 0.652, 0.08, 0.1, 0.01]],
        anim: [{ parts: [["c", 0x4a4642, 0, 0, 0, 0.36, 0.04, 0.36, 0, 0, Math.PI / 2], ["b", 0x2a2622, -0.03, 0, 0, 0.05, 0.34, 0.04]], pivot: [0.95, 0.32, 0.45], axis: "x", speed: 6 }] }; },
    workshop: () => { const b = [], g = []; // a sawtooth-roof works with a roll-up door, a big gear sign, an anvil and a hoist
      b.push(["b", C.conc, 1, 0, 0.9, 1.84, 0.7, 1.3]);
      for (let k = 0; k < 3; k++) { const x = 0.4 + k * 0.6; b.push(["r", 0x8e887c, x, 0.7, 0.9, 1.32, 0.3, 0.6, Math.PI / 2]); g.push(["b", C.win, x + 0.28, 0.85, 0.9, 0.02, 0.12, 1.2]); }
      b.push(["b", 0x2a2622, 0.65, 0, 1.555, 0.62, 0.55, 0.01]);
      for (let k = 0; k < 3; k++) b.push(["b", 0x6f6a60, 0.65, 0.47 + k * 0.025, 1.56, 0.62, 0.012, 0.012]);
      b.push(["b", C.woodL, 0.65, 0, 1.42, 0.44, 0.22, 0.16], ["b", C.metal, 0.58, 0.22, 1.42, 0.1, 0.06, 0.08], ["c", C.metalD, 0.75, 0.22, 1.42, 0.05, 0.08, 0.05]);
      b.push(["c", C.rustL, 1.45, 0.4, 1.565, 0.3, 0.03, 0.3, 0, Math.PI / 2], ["c", 0x3a3632, 1.45, 0.4, 1.597, 0.1, 0.01, 0.1, 0, Math.PI / 2]);
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; b.push(["b", C.rustL, 1.45 + Math.cos(a) * 0.17, 0.55 + Math.sin(a) * 0.17 - 0.03, 1.575, 0.06, 0.06, 0.03, 0, 0, -a]); }
      b.push(["b", 0x2a2826, 1.5, 0, 1.8, 0.1, 0.1, 0.08], ["b", 0x3a3836, 1.5, 0.1, 1.8, 0.2, 0.06, 0.08], ["k", 0x3a3836, 1.63, 0.11, 1.8, 0.05, 0.08, 0.05, 0, 0, Math.PI / 2]);
      b.push(["b", 0xd0a030, 0.2, 0.62, 1.7, 0.04, 0.04, 0.4], ["c", 0xd0a030, 0.2, 0, 1.88, 0.04, 0.64, 0.04], ["c", C.dark, 0.2, 0.3, 1.52, 0.006, 0.32, 0.006], ["b", C.metal, 0.2, 0.26, 1.52, 0.08, 0.06, 0.06]);
      crate(b, 1.0, 1.82, 0.14); crate(b, 1.14, 1.84, 0.12, 0, 0.4); barrel(b, 1.85, 1.75, C.rust, 0, 0.13);
      b.push(["c", C.dark, 1.6, 1.0, 0.4, 0.12, 0.5, 0.12]);
      g.push(["s", 0x9fdcff, 0.78, 0.25, 1.4, 0.04, 0.04, 0.04]);
      return { body: b, glow: g }; },
    nursery: () => { const b = [["b", C.soil, 0.5, 0, 0.5, 0.9, 0.04, 0.9]]; // rows of saplings in pots, a tiny glass frame and a water butt
      for (let k = 0; k < 9; k++) { const x = 0.18 + (k % 3) * 0.24, z = 0.4 + ((k / 3) | 0) * 0.22, s = 0.6 + (k % 4) * 0.15;
        b.push(["c", 0xa0583a, x, 0.04, z, 0.08, 0.07, 0.08], ["c", 0x5a4632, x, 0.1, z, 0.012, 0.12 * s, 0.012], ["k", (k % 2) ? 0x6c8a40 : 0x5a7a38, x, 0.1 + 0.06 * s, z, 0.1 * s, 0.2 * s, 0.1 * s]); }
      b.push(["b", 0x9cc8c0, 0.5, 0.04, 0.13, 0.7, 0.16, 0.16], ["r", 0xa8d4cc, 0.5, 0.2, 0.13, 0.72, 0.1, 0.18]);
      for (let k = 0; k < 4; k++) b.push(["s", 0x6c8a40, 0.25 + k * 0.17, 0.05, 0.13, 0.08, 0.07, 0.08]);
      b.push(["c", 0x4e7684, 0.88, 0.04, 0.88, 0.14, 0.22, 0.14], ["c", 0x6f7a70, 0.88, 0.04, 0.62, 0.08, 0.08, 0.08], ["c", 0x6f7a70, 0.93, 0.08, 0.62, 0.015, 0.08, 0.015, 0, 0, -0.9], ["b", C.woodL, 0.08, 0.04, 0.9, 0.04, 0.3, 0.04], ["b", 0xd8c898, 0.08, 0.3, 0.9, 0.14, 0.09, 0.015]);
      return { body: b, glow: [] }; },
    windmill: () => ({ body: [["c", C.conc, 0.5, 0, 0.5, 0.42, 0.08, 0.42], ["t", 0xe0dcd0, 0.5, 0.08, 0.5, 0.14, 1.85, 0.14], ["b", 0x4a4a4a, 0.5, 0.08, 0.57, 0.05, 0.1, 0.01], ["b", 0xe0dcd0, 0.5, 1.88, 0.47, 0.13, 0.13, 0.36], ["b", 0xc8c4b8, 0.5, 1.88, 0.33, 0.11, 0.11, 0.06]],
      glow: [["b", 0xff4030, 0.5, 2.02, 0.4, 0.04, 0.04, 0.04]],
      anim: [{ parts: [["s", 0xd0ccc0, 0, -0.06, 0.04, 0.1, 0.1, 0.12], ...[0, 1, 2].map(k => ["b", 0xf0ece0, 0, 0, 0, 0.05, 0.85, 0.015, 0, 0, k * 2.094])], pivot: [0.5, 1.945, 0.68], axis: "z", speed: 2.5 }] }),
    depot: () => { const b = [], g = []; // a corrugated warehouse with roll-up doors, a loading dock, a container and a forklift
      b.push(["b", 0x8e887c, 1, 0, 0.75, 1.86, 0.9, 1.2], ["r", 0x6f6a60, 1, 0.9, 0.75, 1.9, 0.22, 1.26]);
      for (let k = 0; k < 19; k++) b.push(["b", 0x7a756a, 0.1 + k * 0.1, 0, 1.355, 0.02, 0.9, 0.01], ["b", 0x7a756a, 0.1 + k * 0.1, 0, 0.145, 0.02, 0.9, 0.01]);
      b.push(["b", C.concD, 1, 0, 1.48, 1.6, 0.16, 0.24]);
      for (const x of [0.55, 1.45]) { b.push(["b", 0x9a9486, x, 0.16, 1.362, 0.56, 0.58, 0.01]); for (let k = 0; k < 7; k++) b.push(["b", 0x7a756a, x, 0.2 + k * 0.08, 1.368, 0.56, 0.012, 0.01]); g.push(["b", C.lamp, x, 0.82, 1.38, 0.1, 0.03, 0.03]); }
      b.push(["b", 0xb04a30, 0.75, 0, 1.82, 1.2, 0.34, 0.3]);
      for (let k = 0; k < 12; k++) b.push(["b", 0x8a3a24, 0.2 + k * 0.1, 0, 1.972, 0.02, 0.34, 0.01]);
      b.push(["b", 0xd0a030, 1.7, 0.06, 1.85, 0.18, 0.12, 0.26], ["b", 0x2a2826, 1.7, 0.18, 1.8, 0.12, 0.16, 0.012], ["b", 0x3a3836, 1.7, 0.06, 1.98, 0.02, 0.5, 0.02], ["b", 0x3a3836, 1.7, 0.04, 2.0, 0.14, 0.015, 0.12]);
      for (const [x, z] of [[1.62, 1.76], [1.78, 1.76], [1.62, 1.94], [1.78, 1.94]]) b.push(["c", 0x1e1c1a, x, 0.06, z, 0.08, 0.03, 0.08, 0, Math.PI / 2]);
      crate(b, 1.88, 1.25, 0.12); b.push(["b", C.woodL, 1.88, 0, 1.6, 0.2, 0.03, 0.2]);
      return { body: b, glow: g }; },
    reactor: () => { const b = [["b", C.concD, 1.5, 0, 1.5, 2.94, 0.15, 2.94]], g = []; // a domed fusion core with a glowing ring, a cooling tower, a turbine hall and pylons
      b.push(["c", C.conc, 1.05, 0.15, 1.15, 1.4, 0.6, 1.4], ["h", 0xd0ccc0, 1.05, 0.75, 1.15, 1.4, 1.1, 1.4], ["c", 0xb5ada0, 1.05, 0.72, 1.15, 1.45, 0.06, 1.45]);
      g.push(["o", C.cyan, 1.05, 0.85, 1.15, 2.0, 0.6, 2.0], ["b", C.cyan, 1.05, 0.35, 1.86, 0.3, 0.2, 0.02]);
      b.push(["t", 0xb5ada0, 2.3, 0.15, 2.25, 1.0, 1.55, 1.0], ["c", 0x8e887c, 2.3, 1.62, 2.25, 0.64, 0.06, 0.64]);
      b.push(["b", 0xa8a294, 2.3, 0.15, 0.6, 1.0, 0.55, 0.8], ["r", 0x8e887c, 2.3, 0.7, 0.6, 1.04, 0.2, 0.84]);
      for (let k = 0; k < 4; k++) g.push(["b", C.win, 1.95 + k * 0.23, 0.42, 1.005, 0.12, 0.14, 0.01]);
      b.push(["c", C.metal, 1.6, 0.4, 1.15, 0.08, 0.6, 0.08, 0, 0, -Math.PI / 2], ["c", C.metal, 1.75, 0.4, 0.95, 0.08, 0.4, 0.08, 0, -Math.PI / 2, 0]);
      for (const [x, z] of [[0.35, 2.55], [0.85, 2.55]]) { b.push(["b", C.metalD, x, 0.15, z, 0.3, 0.3, 0.24]); for (let k = 0; k < 4; k++) b.push(["b", 0x5a5650, x - 0.12 + k * 0.08, 0.15, z + 0.13, 0.02, 0.28, 0.02]); }
      for (const z of [0.3, 2.7]) b.push(["b", 0x6a6a6a, 2.85, 0.15, z, 0.04, 1.2, 0.04], ["b", 0x6a6a6a, 2.85, 1.2, z, 0.04, 0.04, 0.4], ["b", 0x6a6a6a, 2.85, 0.15, z, 0.03, 1.1, 0.03, 0, 0.3]);
      b.push(["c", 0xe8c030, 0.25, 0.4, 0.2, 0.24, 0.02, 0.24, 0, Math.PI / 2], ["c", C.metalD, 0.25, 0.15, 0.17, 0.02, 0.3, 0.02]);
      for (let k = 0; k < 3; k++) b.push(["b", 0x1e1c1a, 0.25 + Math.cos(k * 2.094 + 1.57) * 0.05, 0.52 + Math.sin(k * 2.094 + 1.57) * 0.05 - 0.04, 0.222, 0.06, 0.06, 0.005, 0, 0, k * 2.094]);
      return { body: b, glow: g }; },
    // ---- services ----
    clinic: () => { const b = [], g = []; // white clinic with a big red cross, a door canopy, a red-cross flag and a stretcher
      b.push(["b", 0x8a8378, 0.5, 0, 0.45, 0.86, 0.06, 0.72], ["b", 0xe8e4da, 0.5, 0.06, 0.42, 0.78, 0.5, 0.6], ["b", 0xc8c0b0, 0.5, 0.56, 0.42, 0.82, 0.05, 0.64]);
      b.push(["b", 0xc8302a, 0.5, 0.6, 0.42, 0.36, 0.02, 0.1], ["b", 0xc8302a, 0.5, 0.6, 0.42, 0.1, 0.02, 0.36]);
      b.push(["b", 0xc8302a, 0.3, 0.33, 0.725, 0.14, 0.04, 0.01], ["b", 0xc8302a, 0.3, 0.28, 0.725, 0.04, 0.14, 0.01], ["b", 0xffffff, 0.3, 0.26, 0.722, 0.18, 0.18, 0.005]);
      b.push(["b", 0x6a8a9a, 0.62, 0.06, 0.725, 0.2, 0.32, 0.01], ["b", 0xe0dcd0, 0.62, 0.4, 0.82, 0.32, 0.025, 0.2], ["c", C.metal, 0.48, 0.06, 0.9, 0.015, 0.34, 0.015], ["c", C.metal, 0.76, 0.06, 0.9, 0.015, 0.34, 0.015]);
      b.push(["c", C.metal, 0.1, 0.06, 0.9, 0.015, 0.8, 0.015], ["b", 0xffffff, 0.18, 0.7, 0.9, 0.16, 0.11, 0.008], ["b", 0xc8302a, 0.18, 0.74, 0.904, 0.1, 0.03, 0.006], ["b", 0xc8302a, 0.18, 0.72, 0.904, 0.03, 0.08, 0.006]);
      b.push(["b", 0x5f7a5a, 0.86, 0.06, 0.88, 0.04, 0.1, 0.24], ["b", 0xd8d0c0, 0.86, 0.12, 0.88, 0.1, 0.02, 0.22]);
      g.push(["b", C.win, 0.15, 0.3, 0.725, 0.1, 0.14, 0.01], ["b", C.win, 0.88, 0.3, 0.5, 0.01, 0.14, 0.2], ["b", 0x60ff90, 0.62, 0.43, 0.73, 0.08, 0.03, 0.01]);
      return { body: b, glow: g }; },
    bar: () => { const b = [], g = []; // a frontier saloon: tall false front with a sign, swing doors, a porch and a hitching rail
      b.push(["b", 0x7a5634, 0.5, 0, 0.4, 0.8, 0.5, 0.6], ["r", 0x4a3c2a, 0.5, 0.5, 0.4, 0.84, 0.18, 0.64]);
      b.push(["b", 0x8a6238, 0.5, 0, 0.72, 0.86, 0.82, 0.04], ["b", 0x6a4a2a, 0.5, 0.82, 0.72, 0.5, 0.08, 0.045], ["b", 0x5a3e24, 0.5, 0.8, 0.735, 0.9, 0.03, 0.03]);
      for (let k = 0; k < 6; k++) b.push(["b", 0x6a4a2a, 0.1 + k * 0.16, 0, 0.745, 0.01, 0.8, 0.008]);
      b.push(["b", 0x2a1e16, 0.5, 0, 0.744, 0.2, 0.32, 0.01], ["b", 0xa07848, 0.45, 0.08, 0.75, 0.09, 0.16, 0.015], ["b", 0xa07848, 0.55, 0.08, 0.75, 0.09, 0.16, 0.015]);
      b.push(["b", C.woodL, 0.5, 0, 0.87, 0.9, 0.04, 0.26], ["b", 0x5a3e24, 0.5, 0.42, 0.86, 0.9, 0.03, 0.26, 0, 0.1]);
      for (const x of [0.08, 0.36, 0.64, 0.92]) b.push(["c", 0x5a3e24, x, 0.04, 0.98, 0.025, 0.4, 0.025]);
      b.push(["b", 0x5a3e24, 0.5, 0.5, 0.74, 0.8, 0.02, 0.02], ["b", C.gold, 0.5, 0.58, 0.748, 0.6, 0.14, 0.012]);
      barrel(b, 0.08, 0.2, C.wood, 0, 0.14); barrel(b, 0.92, 0.2, C.wood, 0, 0.14);
      g.push(["b", C.pink, 0.5, 0.62, 0.756, 0.5, 0.06, 0.006], ["b", C.win, 0.25, 0.18, 0.746, 0.14, 0.16, 0.006], ["b", C.win, 0.75, 0.18, 0.746, 0.14, 0.16, 0.006], ["b", C.win, 0.25, 0.55, 0.746, 0.12, 0.14, 0.006], ["b", C.win, 0.75, 0.55, 0.746, 0.12, 0.14, 0.006]);
      return { body: b, glow: g }; },
    market: () => { const b = [["b", 0x7a6a52, 1, 0, 1, 1.9, 0.03, 1.9]], g = []; // stalls under striped awnings, crates of produce, lanterns on a line
      const stall = (x, z, c1, c2, goods) => {
        b.push(["b", C.wood, x, 0.03, z, 0.66, 0.26, 0.34], ["b", 0x5a4632, x, 0.29, z, 0.7, 0.02, 0.38]);
        for (const [dx, dz] of [[-0.33, -0.17], [0.33, -0.17], [-0.33, 0.25], [0.33, 0.25]]) b.push(["c", 0x5a4632, x + dx, 0.03, z + dz, 0.025, 0.6, 0.025]);
        for (let k = 0; k < 6; k++) b.push(["b", k % 2 ? c1 : c2, x - 0.31 + k * 0.124, 0.6, z + 0.04, 0.124, 0.02, 0.5, 0, 0.22]);
        for (let k = 0; k < 4; k++) b.push(["c", 0x8a6238, x - 0.22 + k * 0.15, 0.31, z + 0.05, 0.12, 0.05, 0.12], ["s", goods[k % goods.length], x - 0.22 + k * 0.15, 0.34, z + 0.05, 0.1, 0.06, 0.1]);
      };
      stall(0.5, 0.5, 0xc84030, 0xe8dcc0, [C.gold, 0xc84030]); stall(1.5, 0.5, 0x3a7a8a, 0xe8dcc0, [0x88a650, 0x7a9a48]);
      stall(0.5, 1.4, 0xd0a030, 0x6a4a2a, [0xc8a070, 0x8a3a2a]); stall(1.5, 1.4, 0x5a7a40, 0xe8dcc0, [0xa8a39a, C.rust]);
      b.push(["c", 0x5a4632, 1, 0.03, 0.95, 0.04, 0.9, 0.04]);
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.785; b.push(["c", 0x3a332c, 1 + Math.cos(a) * 0.32, 0.88, 0.95 + Math.sin(a) * 0.32, 0.006, 0.47, 0.006, 0, Math.sin(a) * 1.15, -Math.cos(a) * 1.15]); g.push(["s", C.lamp, 1 + Math.cos(a) * 0.2, 0.76, 0.95 + Math.sin(a) * 0.2, 0.05, 0.06, 0.05]); }
      crate(b, 1.05, 1.85, 0.12); crate(b, 0.1, 1.0, 0.12, 0, 0.3);
      return { body: b, glow: g }; },
    school: () => { const b = [], g = []; // red-brick schoolhouse with a bell tower, a flag and a playground
      b.push(["b", 0x8a8378, 0.85, 0, 0.7, 1.5, 0.06, 1.0], ["b", C.brick, 0.85, 0.06, 0.7, 1.4, 0.62, 0.9], ["r", 0x5a3a30, 0.85, 0.68, 0.7, 1.5, 0.42, 1.04]);
      for (const x of [0.35, 0.62, 1.08, 1.35]) { b.push(["b", 0xe0d8c8, x, 0.2, 1.155, 0.18, 0.32, 0.015]); g.push(["b", C.win, x, 0.23, 1.162, 0.13, 0.26, 0.006]); b.push(["b", 0xe0d8c8, x, 0.2, 0.245, 0.18, 0.32, 0.015]); g.push(["b", C.win, x, 0.23, 0.238, 0.13, 0.26, 0.006]); }
      b.push(["b", 0xe0d8c8, 0.85, 0.06, 1.158, 0.24, 0.42, 0.015], ["b", 0x5a3a2a, 0.85, 0.06, 1.165, 0.18, 0.38, 0.01], ["r", 0xe0d8c8, 0.85, 0.48, 1.16, 0.3, 0.1, 0.03]);
      b.push(["b", 0xe0d8c8, 0.85, 0.95, 0.7, 0.28, 0.08, 0.28]);
      for (const [x, z] of [[0.73, 0.58], [0.97, 0.58], [0.73, 0.82], [0.97, 0.82]]) b.push(["b", 0xe0d8c8, x, 1.03, z, 0.035, 0.24, 0.035]);
      b.push(["k", C.gold, 0.85, 1.25, 0.7, 0.13, 0.15, 0.13, 0, Math.PI], ["p", 0x5a3a30, 0.85, 1.27, 0.7, 0.4, 0.26, 0.4]);
      b.push(["c", C.metal, 0.12, 0, 1.85, 0.02, 1.2, 0.02], ["b", 0x3a5a9a, 0.22, 0.98, 1.85, 0.2, 0.13, 0.008], ["b", 0xe0d8c8, 0.22, 1.02, 1.855, 0.2, 0.03, 0.006]);
      b.push(["c", 0xc84030, 1.25, 0, 1.6, 0.025, 0.46, 0.025, 0, 0.25], ["c", 0xc84030, 1.25, 0, 1.84, 0.025, 0.46, 0.025, 0, -0.25], ["c", 0xc84030, 1.75, 0, 1.6, 0.025, 0.46, 0.025, 0, 0.25], ["c", 0xc84030, 1.75, 0, 1.84, 0.025, 0.46, 0.025, 0, -0.25], ["b", 0xc84030, 1.5, 0.44, 1.72, 0.54, 0.025, 0.025]);
      for (const x of [1.38, 1.62]) b.push(["c", C.dark, x, 0.14, 1.72, 0.004, 0.3, 0.004], ["b", 0x3a3632, x, 0.13, 1.72, 0.1, 0.015, 0.06]);
      b.push(["b", 0x3a7aa0, 0.6, 0, 1.68, 0.12, 0.02, 0.5, 0, 0.55], ["b", C.metal, 0.6, 0, 1.47, 0.12, 0.3, 0.02]);
      return { body: b, glow: g }; },
    scrubber: () => { const b = [["b", C.metalD, 0.5, 0, 0.5, 0.88, 0.1, 0.88]], g = []; // a fan-topped air scrubber stack, filter canisters, hazard stripes and a radiation sign
      for (let k = 0; k < 8; k++) b.push(["b", k % 2 ? 0x1e1c1a : 0xe8c030, 0.06 + k * 0.11, 0.1, 0.92, 0.11, 0.05, 0.02]);
      b.push(["c", C.metal, 0.5, 0.1, 0.45, 0.56, 0.42, 0.56], ["c", 0x8e887c, 0.5, 0.52, 0.45, 0.62, 0.06, 0.62], ["c", C.dark, 0.5, 0.58, 0.45, 0.54, 0.02, 0.54]);
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; b.push(["b", 0x6a6a60, 0.5 + Math.cos(a) * 0.285, 0.14, 0.45 + Math.sin(a) * 0.285, 0.03, 0.36, 0.03]); }
      for (const [x, z] of [[0.12, 0.15], [0.12, 0.38], [0.88, 0.15]]) b.push(["c", 0x7a8a70, x, 0.1, z, 0.14, 0.3, 0.14], ["c", 0x4a5a40, x, 0.4, z, 0.15, 0.03, 0.15]);
      b.push(["c", C.metalD, 0.85, 0.1, 0.78, 0.02, 0.4, 0.02], ["c", 0xe8c030, 0.85, 0.52, 0.775, 0.22, 0.02, 0.22, 0, Math.PI / 2], ["c", 0x1e1c1a, 0.85, 0.52, 0.797, 0.04, 0.005, 0.04, 0, Math.PI / 2]);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 1.571; b.push(["b", 0x1e1c1a, 0.85 + Math.cos(a) * 0.055, 0.5 + Math.sin(a) * 0.055, 0.797, 0.06, 0.05, 0.004, 0, 0, a - 1.571]); }
      g.push(["c", 0x8aff60, 0.5, 0.36, 0.45, 0.58, 0.03, 0.58]);
      return { body: b, glow: g, anim: [{ parts: [0, 1, 2, 3, 4, 5].map(k => ["b", 0x8a8a80, 0, 0, 0, 0.5, 0.02, 0.09, k * 0.524, 0.25]), pivot: [0.5, 0.6, 0.45], axis: "y", speed: 6 }] }; },
    hospital: () => { const b = [], g = []; // three storeys, a red cross, a rooftop helipad, an ambulance bay with an ambulance
      b.push(["b", C.concD, 1, 0, 1, 1.9, 0.08, 1.9], ["b", 0xe8e4da, 0.85, 0.08, 0.8, 1.5, 1.26, 1.2], ["b", 0xe0dcd0, 1.6, 0.08, 1.05, 0.5, 0.7, 0.9], ["b", 0xc8c0b0, 0.85, 1.34, 0.8, 1.56, 0.06, 1.26]);
      for (let f = 0; f < 3; f++) b.push(["b", 0xc8c0b0, 0.85, 0.08 + f * 0.42 + 0.4, 0.8, 1.52, 0.02, 1.22]);
      for (let f = 0; f < 3; f++) for (let k = 0; k < 5; k++) { const x = 0.25 + k * 0.3; if (f === 0 && k === 2) continue; g.push(["b", C.win, x, 0.22 + f * 0.42, 1.405, 0.18, 0.2, 0.006], ["b", C.win, x, 0.22 + f * 0.42, 0.195, 0.18, 0.2, 0.006]); }
      b.push(["b", 0xffffff, 0.85, 1.0, 1.41, 0.34, 0.34, 0.01], ["b", 0xc8302a, 0.85, 1.12, 1.415, 0.26, 0.09, 0.01], ["b", 0xc8302a, 0.85, 1.04, 1.415, 0.09, 0.26, 0.01]);
      b.push(["b", 0x6a8a9a, 0.85, 0.08, 1.405, 0.3, 0.32, 0.01], ["b", 0xe0dcd0, 0.85, 0.46, 1.6, 0.6, 0.04, 0.42], ["c", C.metal, 0.6, 0.08, 1.78, 0.02, 0.38, 0.02], ["c", C.metal, 1.1, 0.08, 1.78, 0.02, 0.38, 0.02]);
      b.push(["c", 0x3a3a3a, 0.85, 1.4, 0.8, 0.9, 0.02, 0.9], ["c", 0xe8c030, 0.85, 1.415, 0.8, 0.8, 0.005, 0.8], ["c", 0x3a3a3a, 0.85, 1.418, 0.8, 0.72, 0.005, 0.72]);
      b.push(["b", 0xffffff, 0.74, 1.425, 0.8, 0.04, 0.005, 0.28], ["b", 0xffffff, 0.96, 1.425, 0.8, 0.04, 0.005, 0.28], ["b", 0xffffff, 0.85, 1.425, 0.8, 0.2, 0.005, 0.04]);
      b.push(["b", 0xf0ece0, 1.55, 0.14, 1.78, 0.44, 0.24, 0.22], ["b", 0xf0ece0, 1.36, 0.14, 1.78, 0.1, 0.18, 0.2], ["b", 0x2a3a40, 1.33, 0.22, 1.78, 0.04, 0.08, 0.18], ["b", 0xc8302a, 1.55, 0.25, 1.78, 0.45, 0.04, 0.225], ["b", 0x3a6ad0, 1.55, 0.38, 1.78, 0.08, 0.03, 0.06]);
      for (const [x, z] of [[1.4, 1.67], [1.68, 1.67], [1.4, 1.89], [1.68, 1.89]]) b.push(["c", 0x1e1c1a, x, 0.14, z, 0.08, 0.03, 0.08, 0, Math.PI / 2]);
      g.push(["b", 0x60a0ff, 1.55, 0.41, 1.78, 0.06, 0.02, 0.04], ["b", C.win, 1.6, 0.3, 1.505, 0.3, 0.16, 0.006]);
      return { body: b, glow: g }; },
    capitol: () => { const b = [], g = [], st = 0xddd5c4, stL = 0xf1ead9, stD = 0xb5ad9c; // a domed seat of government with wings, a portico, wide steps and flags
      b.push(["b", stD, 1.5, 0, 1.5, 2.94, 0.12, 2.94], ["b", st, 1.5, 0.12, 1.35, 2.7, 0.12, 2.1]);
      for (let k = 0; k < 4; k++) b.push(["b", stL, 1.5, 0.12 + k * 0.03, 2.55 - k * 0.07, 1.2, 0.03, 0.12]);
      b.push(["b", st, 1.5, 0.24, 1.25, 1.3, 0.9, 1.3], ["b", stL, 1.5, 1.14, 1.25, 1.36, 0.07, 1.36]);
      for (const x of [0.45, 2.55]) { b.push(["b", st, x, 0.24, 1.3, 0.8, 0.7, 1.1], ["b", stL, x, 0.94, 1.3, 0.86, 0.06, 1.16]); for (let k = 0; k < 3; k++) for (let f = 0; f < 2; f++) g.push(["b", C.win, x - 0.25 + k * 0.25, 0.36 + f * 0.3, 1.855, 0.1, 0.2, 0.006]); }
      for (let k = 0; k < 6; k++) b.push(["c", stL, 1.0 + k * 0.2, 0.24, 2.12, 0.09, 0.85, 0.09]);
      b.push(["b", stL, 1.5, 1.09, 2.05, 1.28, 0.08, 0.32], ["r", st, 1.5, 1.17, 2.05, 0.32, 0.28, 1.28, Math.PI / 2], ["b", 0x4a3020, 1.5, 0.24, 1.905, 0.26, 0.5, 0.01]);
      b.push(["c", st, 1.5, 1.21, 1.25, 1.0, 0.4, 1.0], ["c", stL, 1.5, 1.6, 1.25, 1.06, 0.05, 1.06]);
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; b.push(["c", stL, 1.5 + Math.cos(a) * 0.5, 1.21, 1.25 + Math.sin(a) * 0.5, 0.05, 0.38, 0.05]); }
      b.push(["h", 0xe8dcc0, 1.5, 1.65, 1.25, 1.0, 0.8, 1.0], ["c", stL, 1.5, 2.04, 1.25, 0.18, 0.18, 0.18], ["h", 0xe8dcc0, 1.5, 2.22, 1.25, 0.2, 0.14, 0.2], ["c", C.dark, 1.5, 2.3, 1.25, 0.012, 0.35, 0.012], ["b", C.red, 1.6, 2.55, 1.25, 0.2, 0.11, 0.01]);
      for (const x of [0.15, 2.85]) b.push(["c", C.dark, x, 0.12, 2.6, 0.015, 0.9, 0.015], ["b", C.red, x + 0.1, 0.86, 2.6, 0.2, 0.12, 0.008], ["b", 0xe0d8c8, x + 0.1, 0.9, 2.605, 0.2, 0.03, 0.006]);
      for (let k = 0; k < 5; k++) g.push(["b", C.win, 1.1 + k * 0.2, 0.42, 1.905, 0.1, 0.32, 0.006]);
      g.push(["c", C.win, 1.5, 1.32, 1.25, 1.02, 0.1, 1.02]);
      return { body: b, glow: g }; },
    // ---- defence ----
    watch: () => { const b = []; // a braced timber tower with a ladder, a walled lookout, a searchlight and sandbags
      for (const [x, z] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) b.push(["b", C.wood, x, 0, z, 0.07, 1.25, 0.07]);
      for (const z of [0.18, 0.82]) for (const y of [0.15, 0.6]) b.push(["b", 0x6b4a2a, 0.5, y, z, 0.035, 0.66, 0.035, 0, 0, 0.75], ["b", 0x6b4a2a, 0.5, y, z, 0.035, 0.66, 0.035, 0, 0, -0.75]);
      b.push(["b", C.woodL, 0.5, 1.15, 0.5, 0.82, 0.05, 0.82]);
      for (const [x, z, w, d] of [[0.5, 0.1, 0.82, 0.03], [0.5, 0.9, 0.82, 0.03], [0.1, 0.5, 0.03, 0.82], [0.9, 0.5, 0.03, 0.82]]) b.push(["b", C.wood, x, 1.2, z, w, 0.2, d]);
      for (const [x, z] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) b.push(["b", C.wood, x, 1.2, z, 0.04, 0.32, 0.04]);
      b.push(["p", 0x5a5248, 0.5, 1.52, 0.5, 1.0, 0.3, 1.0]);
      b.push(["b", 0x6b4a2a, 0.42, 0, 0.9, 0.025, 1.2, 0.025, 0, -0.08], ["b", 0x6b4a2a, 0.58, 0, 0.9, 0.025, 1.2, 0.025, 0, -0.08]);
      for (let k = 0; k < 7; k++) b.push(["b", 0x6b4a2a, 0.5, 0.1 + k * 0.16, 0.9 - (0.1 + k * 0.16) * 0.08, 0.16, 0.02, 0.02]);
      b.push(["c", 0x3a3632, 0.78, 1.2, 0.78, 0.09, 0.12, 0.09, 0, 0.5]);
      for (let k = 0; k < 5; k++) sandbag(b, 0.1 + k * 0.17, 0.06, 0, 0), sandbag(b, 0.18 + k * 0.17, 0.06, 0, 0.07);
      return { body: b, glow: [["s", C.lamp, 0.8, 1.27, 0.83, 0.08, 0.08, 0.04]] }; },
    wall: () => ({ body: [["c", C.metalD, 0.5, 0, 0.5, 0.08, 0.6, 0.08], ["c", 0x8e887c, 0.5, 0.0, 0.5, 0.16, 0.06, 0.16], ...[0, 1, 2, 3].map(k => ["k", 0x8e887c, 0.5 + Math.cos(k * 1.57) * 0.03, 0.56, 0.5 + Math.sin(k * 1.57) * 0.03, 0.025, 0.12, 0.025, 0, Math.sin(k * 1.57) * 0.4, -Math.cos(k * 1.57) * 0.4])], glow: [] }),
    wallseg: () => ({ body: [["b", C.metal, 0.12, 0, 0, 0.26, 0.5, 0.05, 0, 0, 0.04], ["b", C.rust, 0.37, 0, 0.01, 0.26, 0.46, 0.05, 0, 0, -0.05], ["b", 0x6f6a60, 0.25, 0.3, -0.02, 0.2, 0.2, 0.05, 0, 0, 0.3],
      ...[0.05, 0.17, 0.29, 0.41].map(x => ["k", 0x8e887c, x, 0.46, 0, 0.025, 0.1, 0.025]), ["b", 0x5a4632, 0.25, 0.1, 0.035, 0.5, 0.03, 0.02], ["b", 0x5a4632, 0.25, 0.36, 0.035, 0.5, 0.03, 0.02]], glow: [] }),
    barracks: () => { const b = [], g = []; // an olive quonset barracks, a sandbag wall, a flag, training dummies and ammo crates
      b.push(["q", C.olive, 0.95, 0.1, 0.75, 1.6, 1.0, 1.0], ["b", C.oliveD, 0.95, 0, 0.75, 1.6, 0.1, 1.0], ["b", 0x5a5c30, 0.15, 0.1, 0.75, 0.02, 0.5, 0.9], ["b", 0x5a5c30, 1.75, 0.1, 0.75, 0.02, 0.5, 0.9]);
      for (let k = 0; k < 6; k++) b.push(["b", 0x4a4c28, 0.3 + k * 0.26, 0.1, 0.75, 0.015, 0.02, 1.02, 0, 0, 0]);
      b.push(["b", 0x2a2a20, 1.76, 0.1, 0.75, 0.01, 0.36, 0.22], ["b", 0x4a4c28, 1.83, 0.42, 0.75, 0.14, 0.02, 0.3]);
      for (let k = 0; k < 10; k++) sandbag(b, 0.15 + k * 0.17, 1.55, 0, 0), sandbag(b, 0.23 + (k % 9) * 0.17, 1.55, 0, 0.07);
      b.push(["c", C.dark, 1.85, 0, 1.85, 0.02, 1.2, 0.02], ["b", C.red, 1.72, 1.0, 1.85, 0.24, 0.15, 0.01], ["b", C.gold, 1.72, 1.04, 1.855, 0.08, 0.06, 0.006]);
      for (const x of [0.35, 0.75]) b.push(["c", 0x5a4632, x, 0, 1.85, 0.025, 0.42, 0.025], ["b", 0x5a4632, x, 0.32, 1.85, 0.2, 0.025, 0.025], ["c", 0xa89870, x, 0.18, 1.85, 0.12, 0.2, 0.1], ["s", 0xa89870, x, 0.4, 1.85, 0.08, 0.08, 0.08]);
      for (const [x, z] of [[1.25, 1.85], [1.38, 1.86]]) b.push(["b", 0x4a5030, x, 0, z, 0.12, 0.08, 0.08], ["b", 0x3a4020, x, 0.08, z, 0.12, 0.02, 0.08]);
      g.push(["b", C.win, 1.765, 0.3, 0.45, 0.01, 0.1, 0.12], ["b", C.win, 1.765, 0.3, 1.05, 0.01, 0.1, 0.12]);
      return { body: b, glow: g }; },
    turret: () => { const b = [["c", C.concD, 0.5, 0, 0.5, 0.78, 0.3, 0.78], ["c", C.conc, 0.5, 0.3, 0.5, 0.56, 0.06, 0.56]];
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; if (k === 3) continue; b.push(["b", 0xa89870, 0.5 + Math.cos(a) * 0.44, 0, 0.5 + Math.sin(a) * 0.44, 0.2, 0.09, 0.1, -a + 1.571], ["b", 0x988860, 0.5 + Math.cos(a + 0.26) * 0.44, 0.09, 0.5 + Math.sin(a + 0.26) * 0.44, 0.2, 0.08, 0.1, -a + 1.3]); }
      b.push(["b", 0x4a5030, 0.86, 0, 0.12, 0.14, 0.1, 0.1]);
      return { body: b, glow: [],
        anim: [{ parts: [["c", C.metalD, 0, 0, 0, 0.34, 0.12, 0.34], ["b", 0x4a4a48, 0, 0.12, 0, 0.3, 0.16, 0.26], ["b", 0x5a5a58, 0.16, 0.08, 0, 0.03, 0.26, 0.34], ["c", C.dark, 0.18, 0.2, -0.05, 0.03, 0.4, 0.03, 0, 0, -Math.PI / 2], ["c", C.dark, 0.18, 0.2, 0.05, 0.03, 0.4, 0.03, 0, 0, -Math.PI / 2], ["b", 0x4a5030, -0.1, 0.12, 0.17, 0.1, 0.08, 0.06]], pivot: [0.5, 0.36, 0.5], axis: "y", speed: 0.7, swing: true }] }; },
    scaffold: () => ({ body: [...[[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]].map(([x, z]) => ["b", 0xe0b060, x, 0, z, 0.04, 1, 0.04]), ...[0.33, 0.66, 0.98].flatMap(y => [["b", 0xc89a50, 0.5, y, 0.06, 0.9, 0.03, 0.03], ["b", 0xc89a50, 0.5, y, 0.94, 0.9, 0.03, 0.03], ["b", 0xc89a50, 0.06, y, 0.5, 0.03, 0.03, 0.9], ["b", 0xc89a50, 0.94, y, 0.5, 0.03, 0.03, 0.9]])], glow: [] }),
    found: () => ({ body: [["b", 0x6e695f, 0.5, 0, 0.5, 1, 1, 1]], glow: [] }),
  };
  // ---- buildings added in v0.16 ----
  const M2 = (() => {
    const hut = (b, x, z, w, d, h, wall, roof, rh = 0.24, ry = 0) => b.push(["b", wall, x, 0, z, w, h, d, ry], ["r", roof, x, h, z, w * 1.08, rh, d * 1.14, ry]);
    const door = (b, x, z, h = 0.2, w = 0.1, c = 0x2a2016) => b.push(["b", c, x, 0, z, w, h, 0.014]);
    const win = (g, x, y, z, w = 0.07, h = 0.07, c = C.win) => g.push(["b", c, x, y, z, w, h, 0.012]);
    const tank = (b, x, z, r, h, c, y = 0) => b.push(["c", c, x, y, z, r, h, r], ["c", 0x3a332c, x, y + h, z, r * 1.03, 0.02, r * 1.03]);
    const fence = (b, x0, z0, x1, z1, c = 0x5a4632, h = 0.12) => {
      for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
        const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 0.16)), ry = Math.atan2(-(bz - az), bx - ax);
        for (let i = 0; i < n; i++) b.push(["b", c, ax + (bx - ax) * i / n, 0, az + (bz - az) * i / n, 0.02, h, 0.02]);
        b.push(["b", c, (ax + bx) / 2, h * 0.7, (az + bz) / 2, L, 0.015, 0.012, ry]);
      }
    };
    const rows = (b, x0, z0, w, d, n, c, h = 0.06) => { for (let i = 0; i < n; i++) for (let j = 0; j < Math.round(w / 0.09); j++) b.push(["s", i % 2 ? c : 0x6a8a3a, x0 + j * 0.09 + 0.04, 0.01, z0 + (i + 0.5) * d / n, 0.07, h, 0.07]); };
    const chimney = (b, x, z, y, h = 0.2, c = 0x6e695f) => b.push(["b", c, x, y, z, 0.07, h, 0.07]);
    const ground = (b, u, c = 0x5a4a38) => b.push(["b", c, u / 2, 0, u / 2, u * 0.96, 0.02, u * 0.96]);
    return {
      trailer: () => { const b = [], g = []; b.push(["b", 0x6e695f, 0.3, 0, 0.5, 0.06, 0.06, 0.3], ["b", 0x6e695f, 0.7, 0, 0.5, 0.06, 0.06, 0.3]);
        b.push(["b", 0xd8d0b8, 0.5, 0.06, 0.5, 0.7, 0.3, 0.34], ["b", 0x9a8a6a, 0.5, 0.36, 0.5, 0.72, 0.04, 0.36], ["b", C.rust, 0.5, 0.18, 0.672, 0.7, 0.03, 0.01], ["c", 0x2a2520, 0.42, 0.04, 0.5, 0.1, 0.03, 0.1, 0, Math.PI / 2]);
        b.push(["b", 0x7a6a3a, 0.5, 0.34, 0.8, 0.5, 0.012, 0.26, 0, -0.25], ["c", C.metal, 0.28, 0, 0.92, 0.012, 0.3, 0.012], ["c", C.metal, 0.72, 0, 0.92, 0.012, 0.3, 0.012]); door(b, 0.68, 0.672, 0.26, 0.1); b.push(["b", 0x8a6a4a, 0.68, 0, 0.73, 0.14, 0.06, 0.1]);
        win(g, 0.35, 0.2, 0.674, 0.14, 0.08); return { body: b, glow: g }; },
      bunk: () => { const b = [], g = []; hut(b, 0.5, 0.5, 0.86, 0.5, 0.36, C.woodL, 0x5a4a38, 0.2); door(b, 0.5, 0.752, 0.24, 0.12);
        for (let k = 0; k < 4; k++) { win(g, 0.14 + k * 0.24 + (k > 1 ? 0.0 : 0), 0.18, 0.752, 0.08, 0.07); } chimney(b, 0.8, 0.5, 0.4, 0.2); b.push(["b", 0x8a6a4a, 0.2, 0, 0.88, 0.3, 0.06, 0.08]); return { body: b, glow: g }; },
      cabin: () => { const b = [], g = []; for (let k = 0; k < 6; k++) { b.push(["c", k % 2 ? 0x7a5634 : 0x8a6440, 0.5, 0.03 + k * 0.06, 0.5, 0.06, 0.62, 0.06, 0, 0, Math.PI / 2]); b.push(["c", k % 2 ? 0x8a6440 : 0x7a5634, 0.2, 0.03 + k * 0.06, 0.5, 0.06, 0.44, 0.06, 0, Math.PI / 2, Math.PI / 2]); }
        b.push(["b", 0x6a4a30, 0.5, 0, 0.5, 0.58, 0.36, 0.42], ["r", 0x4a3a2a, 0.5, 0.36, 0.5, 0.74, 0.24, 0.56], ["b", 0x8a8378, 0.82, 0, 0.5, 0.1, 0.66, 0.12], ["b", C.woodL, 0.5, 0, 0.8, 0.6, 0.04, 0.16], ["c", C.wood, 0.25, 0.04, 0.86, 0.025, 0.3, 0.025], ["c", C.wood, 0.75, 0.04, 0.86, 0.025, 0.3, 0.025], ["b", 0x4a3a2a, 0.5, 0.34, 0.82, 0.66, 0.02, 0.2, 0, -0.2]);
        door(b, 0.5, 0.712, 0.24, 0.1); win(g, 0.32, 0.17, 0.713); win(g, 0.68, 0.17, 0.713); return { body: b, glow: g }; },
      terrace: () => { const b = [], g = []; for (let k = 0; k < 4; k++) { const x = 0.26 + k * 0.49; b.push(["b", k % 2 ? C.brick : 0x8a4e34, x, 0, 1, 0.48, 0.9, 0.9], ["r", 0x4a4a50, x, 0.9, 1, 0.5, 0.3, 0.96], ["b", 0x6e695f, x + 0.14, 1.0, 1, 0.08, 0.26, 0.1]); door(b, x - 0.1, 1.452, 0.3, 0.12, [0x2a3a4a, 0x5a2a20, 0x2a2016, 0x3a4a2a][k]);
        win(g, x + 0.1, 0.2, 1.452, 0.12, 0.14); win(g, x - 0.1, 0.56, 1.452, 0.12, 0.14); win(g, x + 0.1, 0.56, 1.452, 0.12, 0.14); b.push(["b", 0x5a4a38, x, 0, 1.62, 0.44, 0.08, 0.02]); } return { body: b, glow: g }; },
      dome: () => { const b = [], g = []; ground(b, 2, 0x6e695f); b.push(["s", 0xd0ccc0, 1, -0.5, 1, 1.6, 1.8, 1.6]);
        for (let k = 0; k < 8; k++) b.push(["b", 0x8a8a80, 1 + Math.cos(k * 0.785) * 0.4, 0.05, 1 + Math.sin(k * 0.785) * 0.4, 0.02, 0.62, 0.02, -k * 0.785, 0, 0.6]);
        b.push(["b", 0xa8a294, 1, 0, 1.78, 0.3, 0.3, 0.2]); door(b, 1, 1.882, 0.26, 0.14); b.push(["b", 0x5a7a8a, 1.62, 0, 1.6, 0.16, 0.14, 0.16]);
        for (let k = 0; k < 6; k++) win(g, 1 + Math.cos(k * 1.05 + 0.3) * 0.78, 0.18, 1 + Math.sin(k * 1.05 + 0.3) * 0.78, 0.1, 0.06, 0xc8e8f0); return { body: b, glow: g }; },
      bunker: () => { const b = [], g = []; ground(b, 2, 0x4a4a38); b.push(["b", 0x5a6040, 1, 0, 1, 1.5, 0.22, 1.3], ["b", 0x4a5030, 1, 0.22, 1, 1.3, 0.08, 1.1]);
        b.push(["b", C.concD, 1, 0, 1.7, 0.5, 0.36, 0.34], ["b", 0x5a5a58, 1, 0, 1.872, 0.34, 0.3, 0.02], ["c", 0x9a9a90, 1, 0.13, 1.885, 0.14, 0.02, 0.14, 0, Math.PI / 2], ["b", C.gold, 1, 0.22, 1.89, 0.2, 0.02, 0.005]);
        for (const [x, z] of [[0.5, 0.6], [1.5, 0.6], [1.5, 1.3]]) b.push(["c", C.metal, x, 0.25, z, 0.08, 0.22, 0.08], ["k", C.metalD, x, 0.47, z, 0.14, 0.06, 0.14]);
        for (let k = 0; k < 5; k++) b.push(["b", 0xa89870, 0.4 + k * 0.3, 0, 1.92, 0.24, 0.1, 0.12]); g.push(["b", 0xff6040, 1.24, 0.3, 1.872, 0.04, 0.04, 0.01]); return { body: b, glow: g }; },
      manor: () => { const b = [], g = []; ground(b, 2, 0x5a6a3a); b.push(["b", 0xc8c0a8, 1, 0, 0.8, 1.4, 0.9, 0.8], ["r", 0x4a4a50, 1, 0.9, 0.8, 1.5, 0.36, 0.9], ["b", 0xc8c0a8, 1, 0, 1.25, 0.4, 0.9, 0.16], ["r", 0x4a4a50, 1, 0.9, 1.25, 0.16, 0.3, 0.42, Math.PI / 2]);
        chimney(b, 0.45, 0.8, 1.0, 0.36, C.brick); chimney(b, 1.55, 0.8, 1.0, 0.36, C.brick); door(b, 1, 1.332, 0.34, 0.16, 0x3a2a20);
        for (const x of [0.5, 0.75, 1.25, 1.5]) { win(g, x, 0.22, 1.202, 0.12, 0.18); win(g, x, 0.6, 1.202, 0.12, 0.18); }
        b.push(["b", 0x8a8378, 1, 0, 1.6, 0.2, 0.02, 0.5]); for (const x of [0.4, 1.6]) b.push(["s", 0x4a6a2a, x, 0, 1.65, 0.3, 0.3, 0.3]); fence(b, 0.06, 1.3, 1.94, 1.94, 0x3a3a38, 0.1); return { body: b, glow: g }; },

      trapper: () => { const b = [], g = []; hut(b, 0.4, 0.45, 0.46, 0.4, 0.3, 0x6a5030, 0x5a4a30, 0.2); door(b, 0.4, 0.652, 0.22, 0.1);
        for (let k = 0; k < 3; k++) b.push(["b", 0x9a7a5a, 0.78, 0.05 + k * 0.1, 0.25 + k * 0.15, 0.14, 0.08, 0.01]); b.push(["c", C.wood, 0.7, 0, 0.25, 0.02, 0.4, 0.02], ["c", C.wood, 0.86, 0, 0.55, 0.02, 0.4, 0.02]);
        for (const [x, z] of [[0.2, 0.85], [0.6, 0.86]]) b.push(["b", 0x6a6a68, x, 0, z, 0.16, 0.1, 0.1], ["b", 0x3a3a38, x, 0.1, z, 0.17, 0.01, 0.11]); return { body: b, glow: g }; },
      smokehouse: () => { const b = [], g = []; hut(b, 0.4, 0.45, 0.5, 0.5, 0.46, 0x6a6058, 0x3a332c, 0.22); door(b, 0.4, 0.702, 0.3, 0.12, 0x3a2a20); chimney(b, 0.52, 0.42, 0.5, 0.36, 0x5a5048);
        b.push(["b", C.wood, 0.82, 0, 0.6, 0.2, 0.04, 0.5]); for (let k = 0; k < 4; k++) b.push(["b", 0x8a5a3a, 0.82, 0.04, 0.4 + k * 0.12, 0.16, 0.12, 0.06]);
        b.push(["c", C.wood, 0.75, 0, 0.88, 0.02, 0.3, 0.02], ["c", C.wood, 0.9, 0, 0.88, 0.02, 0.3, 0.02], ["b", C.wood, 0.82, 0.28, 0.88, 0.2, 0.015, 0.015]); for (let k = 0; k < 3; k++) b.push(["b", 0xa86a3a, 0.76 + k * 0.06, 0.18, 0.88, 0.03, 0.1, 0.02]);
        return { body: b, glow: [["b", 0xff8030, 0.4, 0.04, 0.704, 0.08, 0.06, 0.01]] }; },
      piggery: () => { const b = [], g = []; ground(b, 2, 0x4a3a28); fence(b, 0.08, 0.08, 1.92, 1.92); hut(b, 0.45, 0.45, 0.6, 0.5, 0.3, C.woodL, C.rust, 0.18);
        b.push(["b", 0x6a6a68, 1.3, 0, 1.55, 0.5, 0.08, 0.14], ["b", 0x4e7684, 1.3, 0.06, 1.55, 0.44, 0.02, 0.1]);
        for (const [x, z, r] of [[1.0, 1.0, 0.3], [1.4, 0.8, 1.6], [0.7, 1.4, 2.6], [1.5, 1.2, 4]]) b.push(["s", 0xd09a8a, x, 0.02, z, 0.24, 0.14, 0.14, r], ["s", 0xc08a7a, x + Math.cos(r) * 0.12, 0.05, z - Math.sin(r) * 0.12, 0.1, 0.09, 0.09]);
        return { body: b, glow: g }; },
      goats: () => { const b = [], g = []; ground(b, 2, 0x6a7a40); fence(b, 0.06, 0.06, 1.94, 1.94, 0x6a5a40, 0.1); hut(b, 0.4, 0.35, 0.5, 0.36, 0.26, C.woodL, 0x5a4a38, 0.16);
        for (const [x, z, r, c] of [[1.0, 0.9, 0.5, 0xe0d8c8], [1.4, 1.3, 2, 0x8a6a4a], [0.7, 1.4, 3.6, 0xd0c8b0], [1.5, 0.6, 5, 0x5a4a3a], [1.1, 1.6, 1.2, 0xe0d8c8]]) {
          b.push(["b", c, x, 0.08, z, 0.18, 0.09, 0.08, r], ["b", c, x + Math.cos(r) * 0.11, 0.13, z - Math.sin(r) * 0.11, 0.07, 0.07, 0.06, r]);
          for (const [dx, dz] of [[0.06, 0.03], [-0.06, 0.03], [0.06, -0.03], [-0.06, -0.03]]) b.push(["b", 0x3a3026, x + Math.cos(r) * dx - Math.sin(r) * dz, 0, z - Math.sin(r) * dx - Math.cos(r) * dz, 0.015, 0.08, 0.015]); }
        b.push(["b", 0xc8a860, 1.6, 0, 0.3, 0.2, 0.14, 0.14]); return { body: b, glow: g }; },
      bees: () => { const b = [], g = []; ground(b, 1, 0x5a6a30); for (const [x, z] of [[0.25, 0.3], [0.5, 0.3], [0.75, 0.3], [0.3, 0.65], [0.6, 0.65]]) { b.push(["b", 0x5a4632, x, 0, z, 0.14, 0.05, 0.14], ["b", 0xe0d0a0, x, 0.05, z, 0.14, 0.08, 0.14], ["b", 0xd8c890, x, 0.13, z, 0.14, 0.08, 0.14], ["b", 0x8a8378, x, 0.21, z, 0.17, 0.025, 0.17]); }
        for (let k = 0; k < 14; k++) b.push(["s", [0xe0c040, 0xd06a8a, 0xe0e0e0][k % 3], 0.1 + (k * 0.37) % 0.8, 0, 0.85 + (k % 3) * 0.04, 0.05, 0.06, 0.05]);
        return { body: b, glow: g, anim: [{ parts: [0, 1, 2, 3].map(k => ["s", 0xe0b030, Math.cos(k * 1.57) * 0.12, 0, Math.sin(k * 1.57) * 0.12, 0.025, 0.02, 0.025]), pivot: [0.45, 0.32, 0.45], axis: "y", speed: 5 }] }; },
      greenhouse: () => { const b = [], g = []; ground(b, 2, 0x5a4a38); b.push(["b", 0x8a8a80, 1, 0, 1, 1.7, 0.12, 1.4]);
        for (let k = 0; k <= 6; k++) { const x = 0.17 + k * 0.277; b.push(["b", 0x6a6a68, x, 0.12, 0.3, 0.025, 0.4, 0.025], ["b", 0x6a6a68, x, 0.12, 1.7, 0.025, 0.4, 0.025], ["b", 0x6a6a68, x, 0.52, 1, 0.025, 0.02, 1.4]); }
        b.push(["b", 0xa8c8c0, 1, 0.12, 1, 1.66, 0.4, 1.36], ["r", 0xb8d8d0, 1, 0.52, 1, 1.72, 0.38, 1.44]); rows(b, 0.25, 0.4, 1.5, 1.2, 4, 0x8ab04a, 0.12);
        b.push(["b", 0x2a3a2a, 1, 0.12, 1.722, 0.2, 0.3, 0.01]); return { body: b, glow: g }; },
      paddy: () => { const b = [], g = []; for (let k = 0; k < 3; k++) { const z = 0.35 + k * 0.6; b.push(["b", 0x5a4a30, 1, 0, z, 1.86, 0.06 + k * 0.03, 0.54], ["b", 0x4e7684, 1, 0.06 + k * 0.03, z, 1.76, 0.01, 0.46]);
          for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) b.push(["b", 0x8ab84a, 0.18 + i * 0.11, 0.06 + k * 0.03, z - 0.17 + j * 0.11, 0.012, 0.09, 0.012, i]); }
        hut(b, 1.75, 1.75, 0.3, 0.26, 0.2, C.woodL, 0x8a7a50, 0.16); return { body: b, glow: g }; },
      fishfarm: () => { const b = [], g = []; for (const [x, z] of [[0.5, 0.5], [1.5, 0.5], [0.5, 1.5], [1.5, 1.5]]) { b.push(["c", 0x6a6a68, x, 0, z, 0.8, 0.1, 0.8], ["c", 0x3e6a74, x, 0.1, z, 0.72, 0.012, 0.72]); for (let k = 0; k < 3; k++) b.push(["s", 0xc0a060, x - 0.15 + k * 0.15, 0.1, z + (k - 1) * 0.1, 0.06, 0.02, 0.03]); }
        b.push(["b", C.woodL, 1, 0, 1, 0.16, 0.06, 1.8], ["b", C.woodL, 1, 0, 1, 1.8, 0.06, 0.16]); hut(b, 1, 1, 0.26, 0.26, 0.24, C.wood, C.rust, 0.14);
        return { body: b, glow: g, anim: [{ parts: [["b", 0x9a9a90, 0, 0, 0, 0.5, 0.02, 0.03], ["b", 0x9a9a90, 0, 0, 0, 0.03, 0.02, 0.5]], pivot: [1.5, 0.12, 1.5], axis: "y", speed: 1.5 }] }; },
      algae: () => { const b = [], g = []; ground(b, 2, 0x6e695f); for (let k = 0; k < 4; k++) { const x = 0.35 + (k % 2) * 0.8, z = 0.4 + Math.floor(k / 2) * 0.75; b.push(["c", 0xa8c8b0, x, 0, z, 0.5, 0.7, 0.5], ["c", 0x4a8a3a, x, 0.04, z, 0.46, 0.6, 0.46], ["c", C.metal, x, 0.7, z, 0.54, 0.04, 0.54], ["c", C.metal, x, 0.74, z, 0.04, 0.2, 0.04]); }
        b.push(["b", C.concD, 1.7, 0, 1.0, 0.4, 0.5, 1.2], ["b", C.metal, 1.2, 0.86, 0.8, 1.0, 0.03, 0.03], ["b", C.metal, 1.2, 0.86, 1.15, 1.0, 0.03, 0.03]);
        return { body: b, glow: [0, 1, 2, 3].map(k => ["c", 0x9aff6a, 0.35 + (k % 2) * 0.8, 0.66, 0.4 + Math.floor(k / 2) * 0.75, 0.3, 0.03, 0.3]) }; },
      cistern: () => { const b = [], g = []; tank(b, 0.5, 0.5, 0.7, 0.4, 0x7a7a70); b.push(["k", 0x5a5a58, 0.5, 0.42, 0.5, 0.76, 0.14, 0.76], ["c", C.metal, 0.82, 0, 0.5, 0.04, 0.5, 0.04], ["b", C.metal, 0.82, 0.48, 0.65, 0.04, 0.04, 0.3]);
        b.push(["c", C.metal, 0.3, 0.1, 0.86, 0.03, 0.12, 0.03, 0, Math.PI / 2], ["c", 0x3a5a64, 0.18, 0, 0.9, 0.1, 0.08, 0.1]); return { body: b, glow: g }; },
      still: () => { const b = [], g = []; ground(b, 1, 0x7a6a4a); for (const [x, z] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.72], [0.72, 0.72]]) { b.push(["b", 0x3a3a38, x, 0, z, 0.36, 0.06, 0.34], ["r", 0xc8e0e8, x, 0.06, z, 0.36, 0.1, 0.34]); }
        b.push(["c", 0x4e7684, 0.5, 0, 0.5, 0.12, 0.16, 0.12]); return { body: b, glow: g }; },
      boiler: () => { const b = [], g = []; b.push(["b", 0x6e695f, 0.4, 0, 0.5, 0.4, 0.14, 0.4], ["c", C.metalD, 0.4, 0.14, 0.5, 0.36, 0.3, 0.36], ["c", 0x3a332c, 0.4, 0.44, 0.5, 0.38, 0.03, 0.38]);
        tank(b, 0.8, 0.3, 0.2, 0.3, C.rust); tank(b, 0.8, 0.72, 0.2, 0.3, 0x4e7684); b.push(["c", C.metal, 0.6, 0.38, 0.4, 0.025, 0.24, 0.025, 0, 0, Math.PI / 2]); for (let k = 0; k < 4; k++) b.push(["c", C.wood, 0.15, 0.03 + k * 0.05, 0.85, 0.05, 0.24, 0.05, 0, Math.PI / 2, Math.PI / 2]);
        return { body: b, glow: [["b", 0xff8030, 0.4, 0.03, 0.701, 0.14, 0.08, 0.01]] }; },
      borehole: () => { const b = [], g = []; b.push(["b", C.concD, 0.5, 0, 0.5, 0.7, 0.06, 0.7]); for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.5, 0.72]]) b.push(["b", C.rust, x, 0.06, z, 0.035, 0.9, 0.035, 0, (0.5 - z) * 0.4, (x - 0.5) * 0.4]);
        b.push(["c", C.metal, 0.5, 0.06, 0.45, 0.1, 0.24, 0.1], ["b", 0x5a7a8a, 0.78, 0.06, 0.75, 0.2, 0.2, 0.16], ["c", C.metal, 0.6, 0.12, 0.6, 0.03, 0.3, 0.03, 0, 0.8]);
        return { body: b, glow: [], anim: [{ parts: [["b", 0x3a332c, 0, 0, 0, 0.36, 0.04, 0.05], ["c", 0x6a6a68, 0.17, -0.2, 0, 0.03, 0.2, 0.03]], pivot: [0.5, 0.75, 0.45], axis: "z", speed: 2.5, rock: 0.3 }] }; },

      lumberyard: () => { const b = [], g = []; ground(b, 2, 0x6a5030); hut(b, 0.55, 0.5, 0.9, 0.6, 0.4, C.woodL, C.rust, 0.18);
        for (let k = 0; k < 3; k++) for (let j = 0; j < 4 - k; j++) b.push(["c", 0x8a6440, 1.4, 0.06 + k * 0.11, 0.5 + j * 0.12 + k * 0.06, 0.11, 0.8, 0.11, 0, 0, Math.PI / 2]);
        for (let k = 0; k < 5; k++) b.push(["b", 0xc89a60, 0.5, 0.02 + k * 0.04, 1.45, 0.8, 0.035, 0.3]); b.push(["b", 0xd9682b, 1.5, 0, 1.5, 0.3, 0.2, 0.2], ["b", 0x3a3a38, 1.5, 0.2, 1.45, 0.06, 0.3, 0.04]);
        return { body: b, glow: g, anim: [{ parts: [["c", 0xb0b0b0, 0, -0.01, 0, 0.26, 0.02, 0.26]], pivot: [1.0, 0.3, 0.85], axis: "z", speed: 12 }] }; },
      salvage: () => { const b = [], g = []; ground(b, 2, 0x5a5048); for (let k = 0; k < 9; k++) b.push(["b", [C.rust, C.metal, 0x6a6a68][k % 3], 0.3 + (k * 0.47) % 1.4, 0, 0.3 + (k * 0.31) % 0.6, 0.2 + (k % 3) * 0.08, 0.1 + (k % 2) * 0.1, 0.16, k]);
        b.push(["b", 0xd0a030, 1.4, 0, 1.4, 0.4, 0.2, 0.3], ["b", 0x3a3a38, 1.4, 0.2, 1.35, 0.2, 0.16, 0.2], ["b", 0xd0a030, 1.2, 0.3, 1.2, 0.06, 0.06, 0.9, -0.785, 0.5]); b.push(["c", 0x2a2520, 1.25, 0, 1.25, 0.12, 0.08, 0.12, 0, Math.PI / 2]);
        hut(b, 0.4, 1.5, 0.5, 0.4, 0.3, C.metal, C.rust, 0.14); return { body: b, glow: g }; },
      sorter: () => { const b = [], g = []; for (let k = 0; k < 6; k++) b.push(["s", [0x7a7268, 0x8a6a4a, 0x6a6a68][k % 3], 0.2 + (k % 3) * 0.12, 0, 0.25 + Math.floor(k / 3) * 0.15, 0.22, 0.14, 0.2]);
        b.push(["b", 0x6a6a68, 0.6, 0, 0.6, 0.06, 0.3, 0.06], ["b", 0x6a6a68, 0.9, 0, 0.6, 0.06, 0.2, 0.06], ["b", 0x3a3a38, 0.75, 0.25, 0.6, 0.4, 0.03, 0.18, 0, 0, 0.3]);
        for (const [x, c] of [[0.3, C.metal], [0.55, C.rust], [0.8, 0x5a7a8a]]) b.push(["b", c, x, 0, 0.88, 0.2, 0.14, 0.14]); return { body: b, glow: g }; },
      smelter: () => { const b = [], g = []; ground(b, 2, 0x4a4038); b.push(["t", C.brick, 0.7, 0, 0.8, 0.7, 0.9, 0.7], ["c", 0x3a332c, 0.7, 0.9, 0.8, 0.5, 0.06, 0.5], ["c", C.brick, 0.7, 0.96, 0.8, 0.2, 0.5, 0.2]);
        hut(b, 1.45, 0.7, 0.6, 0.7, 0.36, C.metal, C.rust, 0.16); for (let k = 0; k < 4; k++) b.push(["b", 0x9a948a, 1.3 + (k % 2) * 0.2, 0.02 * k, 1.5, 0.18, 0.06, 0.1]);
        b.push(["b", 0x8a8a80, 0.7, 0, 1.4, 0.4, 0.06, 0.2]); return { body: b, glow: [["b", 0xff7020, 0.7, 0.15, 1.15, 0.2, 0.16, 0.02], ["c", 0xffa040, 0.7, 0.07, 1.4, 0.1, 0.02, 0.1]] }; },
      foundry: () => { const b = [], g = []; ground(b, 2, 0x5a5048); b.push(["b", C.concD, 0.9, 0, 0.9, 1.5, 0.7, 1.2], ["b", 0x5a5a58, 0.9, 0.7, 0.9, 1.56, 0.08, 1.26]);
        for (let k = 0; k < 3; k++) b.push(["c", 0x6a6058, 0.4 + k * 0.5, 0.78, 0.6, 0.14, 0.55, 0.14]); b.push(["b", 0x3a3a38, 0.9, 0, 1.51, 0.5, 0.45, 0.02], ["b", 0xd0a030, 1.0, 0.62, 1.2, 1.4, 0.05, 0.05]);
        for (let k = 0; k < 4; k++) b.push(["b", 0x8a8a80, 1.75, 0.06 * k, 0.4, 0.3, 0.05, 0.2]); return { body: b, glow: [["b", 0xff7020, 0.9, 0.05, 1.525, 0.4, 0.2, 0.01], ["b", 0xffb050, 0.5, 0.45, 1.505, 0.3, 0.06, 0.01]] }; },
      toolsmith: () => { const b = [], g = []; hut(b, 0.42, 0.42, 0.6, 0.5, 0.36, C.woodL, 0x5a4a38, 0.2); door(b, 0.42, 0.672, 0.24, 0.14);
        b.push(["b", 0x3a3a38, 0.75, 0, 0.82, 0.14, 0.12, 0.08], ["b", 0x4a4a48, 0.75, 0.12, 0.82, 0.2, 0.05, 0.08], ["b", C.brick, 0.22, 0, 0.86, 0.2, 0.18, 0.16]);
        for (let k = 0; k < 4; k++) b.push(["b", 0x8a8a80, 0.18 + k * 0.08, 0.2, 0.672, 0.02, 0.12, 0.01]); return { body: b, glow: [["b", 0xff8030, 0.22, 0.12, 0.941, 0.08, 0.04, 0.01]] }; },
      forester: () => { const b = [], g = []; hut(b, 0.35, 0.35, 0.44, 0.4, 0.3, 0x7a5634, 0x3a4a2a, 0.2); door(b, 0.35, 0.552, 0.22, 0.1);
        for (let k = 0; k < 8; k++) { const x = 0.15 + (k % 4) * 0.22, z = 0.72 + Math.floor(k / 4) * 0.16; b.push(["c", 0x5a4632, x, 0, z, 0.012, 0.06 + k * 0.01, 0.012], ["k", 0x4a6a2a, x, 0.04 + k * 0.01, z, 0.07, 0.1 + k * 0.01, 0.07]); }
        b.push(["c", 0x4e7684, 0.8, 0, 0.3, 0.12, 0.1, 0.12]); return { body: b, glow: g }; },
      silo: () => { const b = [], g = []; tank(b, 0.4, 0.45, 0.46, 1.1, 0xa8a294); b.push(["k", 0x8a8378, 0.4, 1.12, 0.45, 0.5, 0.18, 0.5]); for (let k = 0; k < 5; k++) b.push(["c", 0x8a8378, 0.4, 0.2 * k + 0.1, 0.45, 0.47, 0.012, 0.47]);
        b.push(["b", C.metal, 0.66, 0, 0.45, 0.02, 1.2, 0.06]); hut(b, 0.78, 0.8, 0.3, 0.26, 0.22, C.woodL, C.rust, 0.12); return { body: b, glow: g }; },
      vault: () => { const b = [], g = []; ground(b, 2, 0x5a5a48); b.push(["b", C.concD, 1, 0, 1, 1.6, 0.18, 1.6], ["b", 0x5a5a58, 1, 0, 1.82, 0.9, 0.5, 0.2], ["c", 0x9a9480, 1, 0.24, 1.925, 0.42, 0.03, 0.42, 0, Math.PI / 2], ["c", 0x6a6458, 1, 0.24, 1.94, 0.12, 0.02, 0.12, 0, Math.PI / 2]);
        for (const [x, z] of [[0.4, 0.4], [1.6, 0.4]]) b.push(["c", C.metal, x, 0.18, z, 0.16, 0.3, 0.16], ["c", C.metalD, x, 0.48, z, 0.2, 0.04, 0.2]); b.push(["b", 0xd0a030, 1, 0.5, 1.93, 0.9, 0.04, 0.005]);
        return { body: b, glow: [["b", 0x8ff0a0, 0.6, 0.3, 1.93, 0.05, 0.05, 0.01]] }; },
      charcoal: () => { const b = [], g = []; for (const [x, z] of [[0.28, 0.3], [0.65, 0.28]]) b.push(["s", 0x4a5a2a, x, -0.12, z, 0.34, 0.38, 0.34], ["c", 0x3a332c, x, 0.2, z, 0.05, 0.05, 0.05]);
        b.push(["b", C.metalD, 0.55, 0, 0.75, 0.5, 0.24, 0.24], ["c", C.rust, 0.4, 0.24, 0.75, 0.16, 0.12, 0.16, 0, 0, Math.PI / 2], ["c", 0x5a5048, 0.75, 0.24, 0.75, 0.06, 0.4, 0.06]);
        return { body: b, glow: [["b", 0xff8030, 0.55, 0.05, 0.871, 0.1, 0.08, 0.01]] }; },
      biogas: () => { const b = [], g = []; b.push(["s", 0x6a7a4a, 0.42, -0.2, 0.45, 0.66, 0.8, 0.66], ["c", 0x5a5a58, 0.42, 0, 0.45, 0.68, 0.06, 0.68], ["c", C.metal, 0.8, 0, 0.3, 0.025, 0.5, 0.025], ["b", C.metal, 0.62, 0.48, 0.3, 0.36, 0.025, 0.025]);
        b.push(["b", 0xd9682b, 0.8, 0, 0.78, 0.26, 0.2, 0.18], ["c", 0x3a3a38, 0.86, 0.2, 0.74, 0.03, 0.14, 0.03]); return { body: b, glow: [["c", 0x70c0ff, 0.8, 0.5, 0.3, 0.04, 0.05, 0.04]] }; },
      watermill: () => { const b = [], g = []; hut(b, 0.35, 0.5, 0.46, 0.5, 0.42, 0x8a8378, 0x5a4a38, 0.22); door(b, 0.35, 0.752, 0.24, 0.1); b.push(["c", C.metal, 0.62, 0.32, 0.5, 0.05, 0.12, 0.05, 0, 0, Math.PI / 2]);
        return { body: b, glow: [], anim: [{ parts: [["c", C.wood, 0.03, 0, 0, 0.6, 0.06, 0.6, 0, 0, Math.PI / 2], ["c", 0x4a3a2a, 0.05, 0, 0, 0.08, 0.1, 0.08, 0, 0, Math.PI / 2], ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => ["b", C.woodL, 0, Math.sin(k * 0.785) * 0.3 - 0.04, Math.cos(k * 0.785) * 0.3, 0.1, 0.08, 0.02, 0, -k * 0.785])], pivot: [0.8, 0.32, 0.5], axis: "x", speed: 1.4 }] }; },
      solar: () => { const b = [], g = []; ground(b, 2, 0x7a6a4a); for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const x = 0.3 + k * 0.47, z = 0.4 + r * 0.6; b.push(["c", C.metal, x, 0, z, 0.03, 0.18, 0.03], ["b", 0x2a3a5a, x, 0.16, z, 0.42, 0.02, 0.36, 0, -0.5], ["b", 0x8a8a80, x, 0.155, z, 0.44, 0.012, 0.38, 0, -0.5]); }
        b.push(["b", 0x6a6a68, 1.85, 0, 1.85, 0.16, 0.2, 0.12]); return { body: b, glow: g }; },
      geothermal: () => { const b = [], g = []; ground(b, 2, 0x6e695f); b.push(["b", C.concD, 0.6, 0, 0.6, 0.9, 0.6, 0.8], ["b", 0x5a5a58, 0.6, 0.6, 0.6, 0.94, 0.05, 0.84]);
        b.push(["t", 0xb0a898, 1.45, 0, 0.55, 0.7, 1.1, 0.7], ["t", 0xb0a898, 1.45, 0, 1.4, 0.6, 0.9, 0.6]); for (let k = 0; k < 3; k++) b.push(["c", 0xc0c0b0, 0.3 + k * 0.4, 0, 1.55, 0.08, 0.6, 0.08]);
        b.push(["b", C.metal, 0.75, 0.5, 1.55, 0.9, 0.04, 0.04], ["b", C.metal, 1.0, 0.4, 1.0, 0.04, 0.04, 0.9]); return { body: b, glow: [["b", C.win, 0.6, 0.3, 1.005, 0.5, 0.1, 0.01]] }; },
      centrifuge: () => { const b = [], g = []; b.push(["b", 0xd0ccc0, 0.45, 0, 0.45, 0.7, 0.45, 0.62], ["b", 0xa8a294, 0.45, 0.45, 0.45, 0.74, 0.04, 0.66], ["b", 0xe0c040, 0.45, 0.3, 0.762, 0.7, 0.04, 0.005]);
        for (let k = 0; k < 4; k++) b.push(["c", 0x9a9a90, 0.2 + k * 0.17, 0.49, 0.4, 0.08, 0.3, 0.08], ["c", 0x6a6a68, 0.2 + k * 0.17, 0.79, 0.4, 0.09, 0.02, 0.09]); tank(b, 0.85, 0.85, 0.16, 0.2, 0x4a5a3a);
        return { body: b, glow: [["b", 0xb8e050, 0.3, 0.2, 0.762, 0.12, 0.06, 0.006], ["c", 0xb8e050, 0.85, 0.2, 0.85, 0.1, 0.03, 0.1]] }; },
      electronics: () => { const b = [], g = []; hut(b, 0.45, 0.42, 0.66, 0.54, 0.38, 0x8a8a80, 0x5a5a58, 0.16); door(b, 0.3, 0.692, 0.24, 0.12);
        b.push(["c", C.metal, 0.75, 0.5, 0.35, 0.015, 0.4, 0.015], ["k", C.metal, 0.75, 0.9, 0.35, 0.05, 0.06, 0.05]); for (let k = 0; k < 3; k++) b.push(["b", [0x5a5a58, 0x3a3a38, 0x6a6a68][k], 0.2 + k * 0.25, 0, 0.88, 0.18, 0.12, 0.12]);
        return { body: b, glow: [["b", 0x70e0ff, 0.6, 0.18, 0.692, 0.14, 0.1, 0.01], ["b", 0x8ff0a0, 0.45, 0.13, 0.941, 0.08, 0.04, 0.01]] }; },

      library: () => { const b = [], g = []; ground(b, 2, 0x6e695f); b.push(["b", 0xc8c0a8, 1, 0, 0.9, 1.5, 0.8, 1.1], ["b", 0xa8a294, 1, 0.8, 0.9, 1.56, 0.06, 1.16], ["r", 0x5a5a58, 1, 0.86, 0.9, 1.5, 0.3, 1.1]);
        for (let k = 0; k < 4; k++) b.push(["c", 0xe0d8c8, 0.55 + k * 0.3, 0, 1.55, 0.08, 0.72, 0.08]); b.push(["b", 0xe0d8c8, 1, 0.72, 1.55, 1.1, 0.08, 0.16], ["b", 0x8a8378, 1, 0, 1.6, 1.2, 0.04, 0.3]); door(b, 1, 1.452, 0.36, 0.2, 0x3a2a20);
        for (const x of [0.45, 0.7, 1.3, 1.55]) win(g, x, 0.3, 1.452, 0.12, 0.26); return { body: b, glow: g }; },
      observatory: () => { const b = [], g = []; b.push(["c", 0xd0ccc0, 0.5, 0, 0.5, 0.7, 0.5, 0.7], ["c", 0xa8a294, 0.5, 0.5, 0.5, 0.74, 0.04, 0.74]); door(b, 0.5, 0.852, 0.24, 0.1);
        return { body: b, glow: [], anim: [{ parts: [["s", 0xc8c8c0, 0, -0.32, 0, 0.68, 0.68, 0.68], ["b", 0x3a3a38, 0, 0.0, 0.2, 0.1, 0.36, 0.2], ["c", 0x6a6a68, 0, 0.12, 0.16, 0.08, 0.4, 0.08, 0, -0.9]], pivot: [0.5, 0.54, 0.5], axis: "y", speed: 0.2 }] }; },
      university: () => { const b = [], g = []; ground(b, 3, 0x5a6a3a); b.push(["b", C.brick, 1.5, 0, 0.9, 2.4, 1.0, 1.0], ["r", 0x4a4a50, 1.5, 1.0, 0.9, 2.5, 0.36, 1.1], ["b", C.brick, 0.55, 0, 1.9, 0.8, 0.8, 1.0], ["b", C.brick, 2.45, 0, 1.9, 0.8, 0.8, 1.0], ["r", 0x4a4a50, 0.55, 0.8, 1.9, 0.9, 0.3, 1.1], ["r", 0x4a4a50, 2.45, 0.8, 1.9, 0.9, 0.3, 1.1]);
        b.push(["b", 0xc8c0a8, 1.5, 0, 0.9, 0.5, 1.6, 0.5], ["k", 0x4a4a50, 1.5, 1.6, 0.9, 0.6, 0.5, 0.6], ["c", 0xe0d8c8, 1.5, 1.2, 1.16, 0.22, 0.02, 0.22, 0, Math.PI / 2]); door(b, 1.5, 1.152, 0.4, 0.2, 0x3a2a20);
        for (let k = 0; k < 6; k++) { win(g, 0.45 + k * 0.42 - (k > 2 ? -0.0 : 0), 0.3, 1.402, 0.12, 0.2); win(g, 0.45 + k * 0.42, 0.68, 1.402, 0.12, 0.2); } b.push(["s", 0x4a6a2a, 1.5, 0, 2.2, 0.5, 0.4, 0.5]); return { body: b, glow: g }; },
      chapel: () => { const b = [], g = []; b.push(["b", 0xc8c0b0, 0.5, 0, 0.55, 0.42, 0.5, 0.66], ["r", 0x5a4a38, 0.5, 0.5, 0.55, 0.5, 0.3, 0.74, Math.PI / 2], ["b", 0xc8c0b0, 0.5, 0, 0.18, 0.22, 0.9, 0.22], ["k", 0x5a4a38, 0.5, 0.9, 0.18, 0.3, 0.3, 0.3], ["b", 0x3a3a38, 0.5, 1.2, 0.18, 0.02, 0.14, 0.02], ["b", 0x3a3a38, 0.5, 1.28, 0.18, 0.08, 0.02, 0.02]);
        door(b, 0.5, 0.882, 0.26, 0.12, 0x3a2a20); return { body: b, glow: [["b", 0xffc060, 0.5, 0.55, 0.06, 0.08, 0.12, 0.01], ["b", 0xe0a060, 0.29, 0.25, 0.55, 0.01, 0.16, 0.08], ["b", 0xe0a060, 0.71, 0.25, 0.55, 0.01, 0.16, 0.08]] }; },
      park: () => { const b = [], g = []; ground(b, 1, 0x5a7a3a); b.push(["b", 0x8a8378, 0.5, 0, 0.5, 0.14, 0.34, 0.08], ["b", 0x6e695f, 0.5, 0, 0.5, 0.26, 0.04, 0.16]);
        for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; b.push(["s", [0xe0c040, 0xd06a8a, 0xe0e0e0, 0xa070d0][k % 4], 0.5 + Math.cos(a) * 0.3, 0, 0.5 + Math.sin(a) * 0.3, 0.06, 0.07, 0.06]); }
        for (const [x, z] of [[0.12, 0.12], [0.88, 0.88]]) b.push(["c", 0x5a4632, x, 0, z, 0.03, 0.2, 0.03], ["s", 0x4a6a2a, x, 0.16, z, 0.2, 0.22, 0.2]); b.push(["b", C.wood, 0.5, 0.06, 0.88, 0.3, 0.03, 0.08]); return { body: b, glow: g }; },
      pit: () => { const b = [], g = []; ground(b, 2, 0x6a5038); b.push(["c", 0x4a3a28, 1, 0, 1, 1.2, 0.02, 1.2]); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; b.push(["b", [C.rust, C.metal, 0x6a6a68][k % 3], 1 + Math.cos(a) * 0.65, 0, 1 + Math.sin(a) * 0.65, 0.36, 0.22, 0.04, -a + Math.PI / 2]); }
        for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; b.push(["b", C.wood, 1 + Math.cos(a) * 0.86, 0, 1 + Math.sin(a) * 0.86, 0.3, 0.12 + (k % 2) * 0.1, 0.12, -a + Math.PI / 2]); }
        for (const [x, z] of [[0.3, 0.3], [1.7, 0.3], [0.3, 1.7], [1.7, 1.7]]) b.push(["c", C.wood, x, 0, z, 0.04, 0.6, 0.04]); return { body: b, glow: [[ "s", 0xffc060, 0.3, 0.6, 0.3, 0.06, 0.06, 0.06], ["s", 0xffc060, 1.7, 0.6, 1.7, 0.06, 0.06, 0.06]] }; },
      theatre: () => { const b = [], g = []; ground(b, 2, 0x6e695f); b.push(["b", 0x9a5a3c, 1, 0, 0.85, 1.6, 0.9, 1.2], ["b", 0xc8c0a8, 1, 0.9, 0.85, 1.66, 0.06, 1.26], ["r", 0x5a2a28, 1, 0.96, 0.85, 1.6, 0.3, 1.2]);
        b.push(["b", 0xc8c0a8, 1, 0, 1.55, 1.0, 0.55, 0.2], ["b", 0x2a2016, 1, 0, 1.652, 0.5, 0.36, 0.01], ["b", 0x6a2a28, 1, 0.55, 1.6, 1.1, 0.04, 0.3]);
        return { body: b, glow: [["b", 0xffe0a0, 1, 0.42, 1.655, 0.8, 0.1, 0.01], ...[0, 1, 2, 3, 4].map(k => ["s", 0xffd080, 0.55 + k * 0.22, 0.52, 1.7, 0.04, 0.04, 0.04])] }; },
      bath: () => { const b = [], g = []; ground(b, 2, 0x8a8378); hut(b, 0.6, 0.6, 1.0, 0.9, 0.5, 0xc8c0b0, 0x4a5a6a, 0.3); chimney(b, 0.9, 0.5, 0.6, 0.4, C.brick); door(b, 0.6, 1.052, 0.3, 0.16);
        b.push(["c", 0x8a8378, 1.4, 0, 1.4, 0.8, 0.1, 0.8], ["c", 0x6ab0c0, 1.4, 0.08, 1.4, 0.7, 0.01, 0.7]); return { body: b, glow: [["b", C.win, 0.35, 0.22, 1.052, 0.14, 0.12, 0.01], ["b", C.win, 0.85, 0.22, 1.052, 0.14, 0.12, 0.01]] }; },
      apothecary: () => { const b = [], g = []; hut(b, 0.42, 0.42, 0.56, 0.5, 0.4, 0x8a9a7a, 0x4a3a2a, 0.22); door(b, 0.42, 0.672, 0.26, 0.12, 0x3a4a2a);
        b.push(["b", C.wood, 0.42, 0.44, 0.69, 0.2, 0.08, 0.02]); rows(b, 0.12, 0.76, 0.76, 0.18, 2, 0x8aa05a, 0.08); for (let k = 0; k < 3; k++) b.push(["c", [0x5a8a5a, 0x8a5a8a, 0xa08a4a][k], 0.78, 0.03, 0.2 + k * 0.12, 0.06, 0.08, 0.06]);
        return { body: b, glow: [["b", C.win, 0.25, 0.2, 0.672, 0.1, 0.1, 0.01], ["b", 0x8ff0a0, 0.42, 0.46, 0.701, 0.06, 0.04, 0.01]] }; },
      radio: () => { const b = [], g = []; hut(b, 0.3, 0.6, 0.42, 0.4, 0.3, 0x8a8a80, 0x5a5a58, 0.12); door(b, 0.3, 0.802, 0.22, 0.1);
        for (let k = 0; k < 8; k++) b.push(["b", C.red, 0.72, k * 0.18, 0.35, 0.12 - k * 0.01, 0.02, 0.02], ["b", 0xd0ccc0, 0.72, k * 0.18 + 0.09, 0.35, 0.11 - k * 0.01, 0.02, 0.02]);
        for (const [dx, dz] of [[-0.06, -0.06], [0.06, -0.06], [0, 0.06]]) b.push(["b", 0x8a8a80, 0.72 + dx * (1), 0, 0.35 + dz, 0.015, 1.5, 0.015, 0, -dz * 0.3, dx * 0.3]);
        return { body: b, glow: [["s", 0xff4030, 0.72, 1.5, 0.35, 0.05, 0.05, 0.05], ["b", 0x70e0ff, 0.38, 0.14, 0.802, 0.08, 0.06, 0.01]] }; },
      inn: () => { const b = [], g = []; ground(b, 2, 0x6a5a40); b.push(["b", C.woodL, 0.9, 0, 0.8, 1.4, 0.45, 0.9], ["b", 0xc8c0a8, 0.9, 0.45, 0.8, 1.44, 0.4, 0.94], ["r", 0x5a4a38, 0.9, 0.85, 0.8, 1.56, 0.34, 1.06]);
        chimney(b, 1.4, 0.7, 0.9, 0.4, C.brick); door(b, 0.9, 1.252, 0.32, 0.16); b.push(["c", C.wood, 1.25, 0.3, 1.3, 0.015, 0.3, 0.015, 0, 0, Math.PI / 2], ["b", 0xc8a060, 1.38, 0.2, 1.3, 0.14, 0.1, 0.01]);
        b.push(["b", C.wood, 1.6, 0, 1.6, 0.4, 0.04, 0.2]); for (let k = 0; k < 2; k++) b.push(["b", 0x8a6a4a, 1.5 + k * 0.2, 0.12, 1.7, 0.06, 0.12, 0.3]);
        return { body: b, glow: [0.45, 0.7, 1.1, 1.35].flatMap(x => [["b", C.win, x, 0.18, 1.252, 0.12, 0.12, 0.01], ["b", C.win, x, 0.58, 1.272, 0.12, 0.12, 0.01]]) }; },
      tradepost: () => { const b = [], g = []; b.push(["b", C.woodL, 0.45, 0, 0.4, 0.6, 0.3, 0.42], ["b", 0x8a6440, 0.45, 0.3, 0.62, 0.66, 0.03, 0.06], ["b", 0x9a3a2a, 0.45, 0.5, 0.65, 0.7, 0.012, 0.3, 0, -0.25]);
        for (const x of [0.15, 0.75]) b.push(["c", C.wood, x, 0, 0.78, 0.025, 0.5, 0.025]); crate(b, 0.2, 0.85, 0.12); crate(b, 0.82, 0.25, 0.14); b.push(["c", 0x9a8a5a, 0.85, 0, 0.6, 0.1, 0.14, 0.1]);
        b.push(["b", 0x6a6a68, 0.45, 0.33, 0.55, 0.04, 0.1, 0.04], ["b", 0x6a6a68, 0.45, 0.43, 0.55, 0.2, 0.01, 0.01]); return { body: b, glow: g }; },

      sniper: () => { const b = [], g = []; for (const [x, z] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) b.push(["b", C.wood, x, 0, z, 0.05, 1.1, 0.05, 0, (0.5 - z) * 0.15, (x - 0.5) * 0.15]);
        b.push(["b", C.woodL, 0.5, 1.1, 0.5, 0.7, 0.04, 0.7]); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; b.push(["b", 0xa89870, 0.5 + Math.cos(a) * 0.28, 1.14, 0.5 + Math.sin(a) * 0.28, 0.2, 0.1, 0.12, -a + Math.PI / 2]); }
        b.push(["r", 0x5a5a40, 0.5, 1.4, 0.5, 0.74, 0.12, 0.74], ["c", C.wood, 0.5, 1.24, 0.5, 0.02, 0.16, 0.02]); for (let k = 0; k < 6; k++) b.push(["b", C.wood, 0.5, 0.15 + k * 0.17, 0.82, 0.2, 0.015, 0.015]); return { body: b, glow: g }; },
      pillbox: () => { const b = [], g = []; b.push(["c", C.concD, 0.5, 0, 0.5, 0.8, 0.36, 0.8], ["c", 0x8a8378, 0.5, 0.36, 0.5, 0.86, 0.08, 0.86]);
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; b.push(["b", 0x1e1a16, 0.5 + Math.cos(a) * 0.4, 0.22, 0.5 + Math.sin(a) * 0.4, 0.12, 0.04, 0.02, -a + Math.PI / 2]); }
        b.push(["c", 0x3a3a38, 0.5, 0.25, 0.92, 0.025, 0.2, 0.025, 0, Math.PI / 2]); for (let k = 0; k < 5; k++) b.push(["b", 0xa89870, 0.2 + k * 0.15, 0, 0.06, 0.14, 0.08, 0.08]); return { body: b, glow: g }; },
      gate: () => { const b = [], g = []; for (const x of [0.18, 0.82]) b.push(["b", 0x8a8378, x, 0, 0.5, 0.3, 0.9, 0.3], ["b", 0x6e695f, x, 0.9, 0.5, 0.36, 0.06, 0.36], ["r", 0x5a4a38, x, 0.96, 0.5, 0.36, 0.16, 0.36]);
        b.push(["b", C.wood, 0.5, 0.7, 0.5, 0.4, 0.08, 0.2]); for (let k = 0; k < 6; k++) b.push(["b", 0x3a3a38, 0.36 + k * 0.056, 0, 0.5, 0.02, 0.64, 0.02]); b.push(["b", 0x3a3a38, 0.5, 0.3, 0.5, 0.36, 0.02, 0.02]); return { body: b, glow: [["s", 0xffc060, 0.18, 0.75, 0.66, 0.04, 0.04, 0.04], ["s", 0xffc060, 0.82, 0.75, 0.66, 0.04, 0.04, 0.04]] }; },
      mortar: () => { const b = [], g = []; ground(b, 1, 0x5a4a38); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; b.push(["b", 0xa89870, 0.5 + Math.cos(a) * 0.36, 0, 0.5 + Math.sin(a) * 0.36, 0.2, 0.14, 0.1, -a + Math.PI / 2], ["b", 0x9a8a60, 0.5 + Math.cos(a) * 0.36, 0.14, 0.5 + Math.sin(a) * 0.36, 0.2, 0.08, 0.1, -a + Math.PI / 2 + 0.2]); }
        b.push(["b", 0x4a4a48, 0.5, 0, 0.5, 0.16, 0.03, 0.16], ["c", 0x4a5030, 0.5, 0.02, 0.5, 0.07, 0.36, 0.07, 0, -0.6], ["b", 0x3a3a38, 0.5, 0, 0.62, 0.02, 0.14, 0.02, 0, 0.4]); for (let k = 0; k < 4; k++) b.push(["c", 0x5a5a40, 0.2 + k * 0.05, 0, 0.2, 0.04, 0.12, 0.04]); return { body: b, glow: g }; },
      radar: () => { const b = [], g = []; ground(b, 2, 0x6e695f); b.push(["b", C.concD, 0.6, 0, 1.4, 0.8, 0.5, 0.6], ["b", 0x5a5a58, 0.6, 0.5, 1.4, 0.84, 0.04, 0.64], ["c", C.metal, 1.2, 0, 0.8, 0.3, 0.2, 0.3], ["t", 0x8a8a80, 1.2, 0.2, 0.8, 0.16, 0.6, 0.16]);
        return { body: b, glow: [["b", 0x70e0ff, 0.6, 0.25, 1.705, 0.3, 0.1, 0.01], ["s", 0xff4030, 1.2, 0.95, 0.8, 0.04, 0.04, 0.04]], anim: [{ parts: [["b", 0xd0ccc0, 0, 0.05, 0, 0.9, 0.3, 0.04, 0, 0.3], ["b", 0x6a6a68, 0, 0, -0.06, 0.08, 0.08, 0.12]], pivot: [1.2, 0.8, 0.8], axis: "y", speed: 1.2 }] }; },
    };
  })();
  Object.assign(MODELS, M2);
  // Height of a model, for scaffolds
  const HEIGHT = { leacher: 0.7, wclean: 0.75, haul: 0.6, fisher: 0.55, cellar: 0.5, coop: 0.6, orchard: 0.6, rain: 0.85, purifier: 1.0, hunter: 0.75, scrubber: 0.8, well: 0.95, condenser: 1.05, waterworks: 0.8, archive: 1.3, lab: 1.5, hub: 0.7, hall: 1.35, townhall: 2.15, cityhall: 2.4, tent: 0.55, shack: 0.8, house: 0.95, tower: 4.3, flats: 1.95, hospital: 1.5, capitol: 2.7, reactor: 2.1, windmill: 2.4, watch: 1.85, scav: 1.1, depot: 1.15, barracks: 1.2, school: 1.55, workshop: 1.1, generator: 1.2, farm: 1.35 };

  Object.assign(HEIGHT, { trailer: 0.5, bunk: 0.62, cabin: 0.66, terrace: 1.3, dome: 0.85, bunker: 0.6, manor: 1.3, trapper: 0.5, smokehouse: 0.8, piggery: 0.5, goats: 0.45, bees: 0.3,
    greenhouse: 0.9, paddy: 0.4, fishfarm: 0.4, algae: 1.0, cistern: 0.6, still: 0.2, boiler: 0.5, borehole: 1.0, lumberyard: 0.6, salvage: 0.6, sorter: 0.35, smelter: 1.5, foundry: 1.3,
    toolsmith: 0.6, forester: 0.5, silo: 1.3, vault: 0.6, charcoal: 0.7, biogas: 0.6, watermill: 0.7, solar: 0.4, geothermal: 1.1, centrifuge: 0.85, electronics: 0.95,
    library: 1.2, observatory: 0.9, university: 2.1, chapel: 1.3, park: 0.4, pit: 0.6, theatre: 1.3, bath: 1.0, apothecary: 0.65, radio: 1.55, inn: 1.3, tradepost: 0.55,
    sniper: 1.55, pillbox: 0.45, gate: 1.1, mortar: 0.4, radar: 1.0 });
  const geoms = {}; // key -> { body, glow, anim: [{geom, pivot, axis, speed}] }
  R.model = k => {
    if (geoms[k]) return geoms[k];
    const m = (MODELS[k] || MODELS.store)();
    return (geoms[k] = { body: merge(m.body), glow: merge(m.glow || []), anim: (m.anim || []).map(a => ({ ...a, geom: merge(a.parts) })) });
  };

  // A building half built: its own parts up to a height, walls cut off where the work has reached, roofs and
  // anything tilted only once they're below it, and a timber frame standing above the work.
  const CUTS = [0.05, 0.22, 0.42, 0.62, 0.8, 0.94];
  const stages = {};
  R.stageGeo = (k, n) => {
    const key = k + ":" + n;
    if (stages[key] !== undefined) return stages[key];
    const body = (MODELS[k] || MODELS.store)().body;
    let top = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of body) {
      const [t, , x, y, z, w, h, d, , rx = 0, rz = 0] = p;
      top = Math.max(top, y + (rx || rz ? Math.max(w, h, d) : h));
      if (y < 0.05 && (t === "b" || t === "c") && w > 0.15 && d > 0.15) { x0 = Math.min(x0, x - w / 2); x1 = Math.max(x1, x + w / 2); z0 = Math.min(z0, z - d / 2); z1 = Math.max(z1, z + d / 2); }
    }
    const cut = top * CUTS[n], out = [];
    for (const p of body) {
      const [t, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0] = p;
      const tilted = rx || rz, solid = (t === "b" || t === "c" || t === "t" || t === "q") && !tilted;
      if (y >= cut) continue;
      if (y + h <= cut && !(t === "r" && n < 5)) out.push(p); // a roof goes on last
      else if (solid && y + h > cut) {
        const hh = cut - y;
        if (t === "b" && w > 0.22 && d > 0.22) { // a big block is walls going up round an open floor
          const th = Math.min(0.045, w * 0.12, d * 0.12), cs = Math.cos(ry), sn = Math.sin(ry);
          const at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
          out.push(["b", 0x8a8478, x, y, z, w, 0.02, d, ry]);
          for (const [lx, lz, ww, dd] of [[0, d / 2 - th / 2, w, th], [0, -d / 2 + th / 2, w, th], [w / 2 - th / 2, 0, th, d], [-w / 2 + th / 2, 0, th, d]]) {
            const [px, pz] = at(lx, lz);
            out.push(["b", c, px, y, pz, ww, hh, dd, ry], ["b", 0xc8b89a, px, y + hh - 0.012, pz, ww * 1.001, 0.012, dd * 1.08, ry]); // fresh top course
          }
        } else out.push([t, c, x, y, z, w, hh, d, ry, rx, rz]);
      }
    }
    if (x0 < x1 && n < 5) { // the frame: corner posts a bit above the work, and a ring beam where it has reached
      const ph = Math.min(top, cut + top * 0.25), wood = 0xb08850;
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1]]) out.push(["b", wood, x, 0, z, 0.035, ph, 0.035]);
      for (const [x, z, w, d] of [[(x0 + x1) / 2, z0, x1 - x0, 0.03], [(x0 + x1) / 2, z1, x1 - x0, 0.03], [x0, (z0 + z1) / 2, 0.03, z1 - z0], [x1, (z0 + z1) / 2, 0.03, z1 - z0]]) out.push(["b", 0x9a7446, x, ph - 0.03, z, w, 0.03, d]);
    }
    return (stages[key] = merge(out));
  };
  const stageOf = b => b < 0.06 ? 0 : Math.min(5, 1 + Math.floor((b - 0.06) / 0.94 * 5));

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
  // World units are source-map tiles; the game grid is GR times finer (TS world units per game tile).
  // The ground mesh has a vertex at every game-tile corner.
  const GR = A.GRID, TS = 1 / A.GRID;
  const RPX = gfx === "high" ? 6 : 4; // road canvas pixels per game tile
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  // separable box blur, in place
  function blur(a, w, h, r, passes) {
    const t = new Float32Array(a.length);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) { let s = 0; const o = y * w;
        for (let x = -r; x <= r; x++) s += a[o + Math.max(0, Math.min(w - 1, x))];
        for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      for (let x = 0; x < w; x++) { let s = 0;
        for (let y = -r; y <= r; y++) s += t[Math.max(0, Math.min(h - 1, y)) * w + x];
        for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    }
    return a;
  }
  R.setWorld = W => {
    R.clearWorld();
    R.W0 = W;
    const { w, h } = W, N = w * h, isW = i => W.cover[i] === T.WATER;
    R.splat = !!R.renderer.capabilities.isWebGL2;
    // heights in world units: the real elevation, exaggerated, plus rolling hills that rise away from water
    const relief = Math.max(1, (W.emax - W.emin) / (W.tile || 50));
    const exag = Math.min(3, Math.max(0.8, 7 / relief));
    const bfs = (seed, pass) => { const d = new Float32Array(N).fill(1e9), q = new Int32Array(N); let qn = 0;
      for (let i = 0; i < N; i++) if (seed(i)) { d[i] = 0; q[qn++] = i; }
      for (let qi = 0; qi < qn; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (d[j] <= d[i] + 1 || !pass(j)) continue; d[j] = d[i] + 1; q[qn++] = j; } }
      return d; };
    const toWater = bfs(isW, () => true), toLand = bfs(i => !isW(i), isW);
    R.toWater = toWater;
    const fbm = (x, y) => { let v = 0, a = 1, f = 1 / 38, n = 0; for (let o = 0; o < 4; o++) { v += vn1(x, y, f, 600 + o) * a; n += a; a *= 0.45; f *= 2.1; } return v / n; };
    const th = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = i % w, y = (i / w) | 0, dry = toWater[i] > 1e8, dw = toWater[i] * TS;
      const land = Math.min(1, Math.max(0, (dw - 1) / 7)), lf = land * land * (3 - 2 * land);
      th[i] = W.elev[i] / 255 * relief * exag + Math.max(0, fbm(x * TS, y * TS) - 0.33) * 7 * (dry ? 1 : lf) + (dry ? 0 : Math.min(dw, 8) * 0.08);
    }
    blur(th, w, h, 3, 2);
    // drainage: which way each body of water runs, its outlet and its sources
    const dr = drainage(W, th, toWater); R.dr = dr;
    // the water surface on each water tile follows the land but never rises downstream; lakes and ponds are level
    const S = new Float32Array(N).fill(NaN), order = [];
    for (let i = 0; i < N; i++) if (isW(i)) order.push(i);
    order.sort((a, b) => dr.dist[a] - dr.dist[b]);
    const lowC = []; for (const i of order) { const c = dr.comp[i]; if (dr.still[c]) lowC[c] = Math.min(lowC[c] ?? 1e9, th[i]); }
    for (const i of order) {
      const c = dr.comp[i]; if (dr.still[c]) { S[i] = lowC[c]; continue; }
      const x = i % w, y = (i / w) | 0; let best = -1e9;
      for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (S[j] === S[j] && dr.comp[j] === c && dr.dist[j] < dr.dist[i]) best = Math.max(best, S[j]); }
      S[i] = best > -1e8 ? Math.min(best + 0.06 * TS, Math.max(best + 0.003 * TS, th[i])) : th[i];
    }
    // banks stand clear of the water next to them
    const sNear = new Float32Array(N).fill(NaN), q = [];
    for (const i of order) { sNear[i] = S[i]; q.push(i); }
    const BANK = 3 * GR;
    for (let qi = 0; qi < q.length; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0; if (toWater[i] >= BANK) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (sNear[j] === sNear[j]) continue; sNear[j] = sNear[i]; q.push(j); } }
    for (let i = 0; i < N; i++) if (!isW(i) && toWater[i] <= BANK && sNear[i] === sNear[i]) th[i] = Math.max(th[i], sNear[i] + 0.06 + 0.1 * (toWater[i] - 1) * TS);
    const bedDepth = i => 0.22 + 0.1 * Math.min(toLand[i] * TS, 4);
    R.th = th;
    // vertex grid (tile corners): water level where water touches, the bed below it, banks just under the surface at the shore,
    // and a little surface detail on dry ground
    const vw = w + 1, vh = h + 1, fy = new Float32Array(vw * vh), wl = new Float32Array(vw * vh).fill(NaN), fwet = new Uint8Array(vw * vh);
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      let s = 0, n = 0, ws = 0, wn = 0, bd = 0, near = 1e9;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const i = yy * w + xx; s += th[i]; n++; near = Math.min(near, toWater[i]); if (isW(i)) { ws += S[i]; wn++; bd += bedDepth(i); } } }
      const v = y * vw + x;
      if (wn) { wl[v] = ws / wn; fy[v] = wn === n ? wl[v] - bd / wn : Math.min(s / n, wl[v] - 0.04); fwet[v] = 1; }
      else fy[v] = s / n + (vn1(x * TS, y * TS, 1.6, 700) - 0.5) * 0.07 * Math.min(1, (near * TS - 1 / 3) / 2) + (vn1(x * TS, y * TS, 5, 701) - 0.5) * 0.025 * Math.min(1, near * TS);
    }
    R.fy = fy; R.wl = wl; R.fwet = fwet; R.fw = vw; R.fh = vh; R.flat = new Map(); R.roadNew = []; R.rset = null; R.pad = new Uint8Array(vw * vh);

    // ground mesh
    const tint = groundTint(W, fy);
    const pos = new Float32Array(vw * vh * 3), uv = new Float32Array(vw * vh * 2);
    for (let Y = 0; Y < vh; Y++) for (let X = 0; X < vw; X++) { const i = Y * vw + X; pos[i * 3] = X * TS; pos[i * 3 + 1] = fy[i]; pos[i * 3 + 2] = Y * TS; uv[i * 2] = X / w; uv[i * 2 + 1] = 1 - Y / h; }
    const idx = new Uint32Array(w * h * 6);
    for (let Y = 0, k = 0; Y < h; Y++) for (let X = 0; X < w; X++) { const a = Y * vw + X, b = a + 1, cc = a + vw, d = cc + 1; idx[k++] = a; idx[k++] = cc; idx[k++] = b; idx[k++] = b; idx[k++] = cc; idx[k++] = d; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();

    // ground surface: painted layers blended per tile (WebGL2), or a simple painted canvas
    const c = document.createElement("canvas");
    const px = R.splat ? RPX : 4;
    c.width = w * px; c.height = h * px; R.tg = c.getContext("2d"); R.tg.setTransform(px / PX, 0, 0, px / PX, 0, 0);
    if (R.splat) {
      const cov = new Uint8Array(N); cov.set(W.cover);
      R.coverTex = new THREE.DataTexture(cov, w, h, THREE.RedFormat, THREE.UnsignedByteType); R.coverTex.unpackAlignment = 1; R.coverTex.needsUpdate = true;
    }
    R.terr = c;
    // which old-road strokes touch each tile
    R.segAt = new Map();
    (W.roadSegs || []).forEach((sg, k) => {
      const n = Math.ceil(Math.hypot(sg[2] - sg[0], sg[3] - sg[1]) * 2) + 1;
      for (let j = 0; j <= n; j++) { const x = Math.floor(sg[0] + (sg[2] - sg[0]) * j / n), y = Math.floor(sg[1] + (sg[3] - sg[1]) * j / n);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const i = yy * w + xx; let l = R.segAt.get(i); if (!l) R.segAt.set(i, l = []); if (l[l.length - 1] !== k) l.push(k); } }
    });
    for (let i = 0; i < N; i++) paintTile(i, true);
    R.tex = new THREE.CanvasTexture(c);
    R.tex.colorSpace = THREE.SRGBColorSpace;
    R.tex.anisotropy = R.renderer.capabilities.getMaxAnisotropy();
    R.tex.magFilter = THREE.LinearFilter; R.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = R.splat ? A.TK.groundMaterial({ standard: gfx === "high", cover: R.coverTex, roads: R.tex, w, h, grid: GR, scale: 0.5 }) : new THREE.MeshLambertMaterial({ map: R.tex, vertexColors: true });
    R.ground = new THREE.Mesh(geo, mat);
    R.ground.receiveShadow = true;
    R.scene.add(R.ground);
    R.skirt = makeSkirt(W, fy, vw, vh, wl); R.scene.add(R.skirt);

    // overlay: radiation glow and the edge of your land
    R.ovc = document.createElement("canvas"); R.ovc.width = w * 2; R.ovc.height = h * 2;
    R.ovTex = new THREE.CanvasTexture(R.ovc); R.ovTex.colorSpace = THREE.SRGBColorSpace;
    R.overlay = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: R.ovTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
    R.overlay.renderOrder = 2;
    R.scene.add(R.overlay);
    R.ovKey = "";

    // water: simulated
    makeWater(W, th, S, dr, toWater, bedDepth);

    // ruins and trees in chunks
    R.chunks = []; R.chunkQ = new Set();
    for (let cy = 0; cy < Math.ceil(h / CHUNK); cy++) for (let cx = 0; cx < Math.ceil(w / CHUNK); cx++) R.chunks.push({ cx, cy, meshes: [] });
    for (const ch of R.chunks) buildChunk(ch);
    R.texDirty = false; R.texT = 0;
  };

  // Each body of water drains toward its lowest point on the map edge. Pieces split by bridges or diagonal gaps are joined
  // by growing the water mask before grouping. Returns the group of each tile, the distance to the outlet along
  // the water, which groups have no outlet (lakes), and the outlet and source tiles on the map edge.
  function drainage(W, th, toWater) {
    const w = W.w, h = W.h, N = w * h, isW = i => W.cover[i] === T.WATER;
    const wet = new Uint8Array(N); for (let i = 0; i < N; i++) wet[i] = toWater[i] <= 2 * GR ? 1 : 0;
    const comp = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e9), still = [], outlet = new Uint8Array(N), source = new Uint8Array(N);
    let nc = 0;
    for (let i0 = 0; i0 < N; i0++) {
      if (!isW(i0) || comp[i0] >= 0) continue;
      const tiles = [i0]; comp[i0] = nc;
      for (let qi = 0; qi < tiles.length; qi++) { const i = tiles[qi], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (wet[j] && comp[j] < 0) { comp[j] = nc; tiles.push(j); } } }
      const water = tiles.filter(isW);
      const border = water.filter(i => { const x = i % w, y = (i / w) | 0; return x === 0 || y === 0 || x === w - 1 || y === h - 1; });
      const pool = border.length ? border : water;
      let lowI = pool[0]; for (const i of pool) if (th[i] < th[lowI]) lowI = i;
      const lx = lowI % w, ly = (lowI / w) | 0;
      const seeds = pool.filter(i => Math.hypot(i % w - lx, ((i / w) | 0) - ly) < 10 * GR);
      const q = []; for (const i of seeds) { dist[i] = 0; q.push(i); if (border.length) outlet[i] = 1; }
      for (let qi = 0; qi < q.length; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx, nd = dist[i] + (dx && dy ? 1.414 : 1) * (isW(j) ? 1 : 3); if (comp[j] !== nc || dist[j] <= nd) continue; dist[j] = nd; q.push(j); } }
      if (!border.length) still[nc] = true;
      else {
        // sources: the water along the map edge away from the outlet, a band a few tiles deep so it can feed the river
        const D = 2 * GR, nearEdge = i => { const x = i % w, y = (i / w) | 0; return x < D || y < D || x >= w - D || y >= h - D; };
        let ns = 0; for (const i of water) if (!outlet[i] && dist[i] > 6 * GR && nearEdge(i)) { source[i] = 1; ns++; }
        // a river that rises inside the map: a spring at its far end
        if (!ns) { let far = 0; for (const i of water) far = Math.max(far, dist[i]); if (far > 8 * GR) for (const i of water) if (dist[i] >= far - 2 * GR) source[i] = 1; }
      }
      nc++;
    }
    return { comp, dist, still, outlet, source };
  }

  // Tint the ground by height (damp, darker hollows; pale dusty heights), slope, hill shading and closeness to water
  function groundTint(W, vy) {
    const vw = W.w + 1, vh = W.h + 1, n = vw * vh, col = new Float32Array(n * 3);
    let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { if (vy[i] < lo) lo = vy[i]; if (vy[i] > hi) hi = vy[i]; }
    const span = Math.max(0.5, hi - lo), V = (x, y) => vy[Math.max(0, Math.min(vh - 1, y)) * vw + Math.max(0, Math.min(vw - 1, x))];
    const stops = R.splat ? [[0, [0.74, 0.8, 0.74]], [0.3, [0.88, 0.92, 0.86]], [0.6, [1.0, 0.99, 0.95]], [1, [1.12, 1.07, 1.0]]]
      : [[0, [0.5, 0.6, 0.52]], [0.25, [0.72, 0.8, 0.68]], [0.5, [0.92, 0.92, 0.84]], [0.75, [1.08, 1.0, 0.88]], [1, [1.22, 1.14, 1.04]]];
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      const i = y * vw + x, t = (vy[i] - lo) / span;
      let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      let r = c0[0] + (c1[0] - c0[0]) * f, g = c0[1] + (c1[1] - c0[1]) * f, b = c0[2] + (c1[2] - c0[2]) * f;
      const D = 2 * GR, cv = Math.max(-0.1, Math.min(0.1, (vy[i] - (V(x + D, y) + V(x - D, y) + V(x, y + D) + V(x, y - D)) / 4) * 1.2)); r += cv; g += cv; b += cv;
      let nx = -(V(x + GR, y) - V(x - GR, y)) / 2, nz = -(V(x, y + GR) - V(x, y - GR)) / 2, ny = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const hs = Math.max(0.6, Math.min(1.25, 1 + (nx * -0.55 + ny * 0.7 + nz * -0.45 - 0.7) * (R.splat ? 2.4 : 3.2)));
      r *= hs; g *= hs; b *= hs;
      const tx = Math.min(W.w - 1, x), ty = Math.min(W.h - 1, y), dw = R.toWater[ty * W.w + tx] * TS;
      if (dw > 0 && dw < 3) { const d = (3 - dw) / 3 * 0.16; r -= d; g -= d * 0.8; b -= d * 0.9; }
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    return col;
  }

  // Earth walls round the edge of the map, so the land reads as a solid cut-away block
  function makeSkirt(W, fy, fw, fh, wl) {
    const pos = [], colr = [], idx = [], base = -3.2, Wx = W.w * TS, Wy = W.h * TS;
    const bands = [[0, 0x5a4632], [0.22, 0x6e5a40], [0.5, 0x8a7656], [1.0, 0x7a6a56], [1.15, 0x9a8a70], [1.8, 0x6a5e52], [2.4, 0x5a524a], [9, 0x48423c]];
    const cA = new THREE.Color(), water = new THREE.Color(0x35585a);
    const edge = (pts, out) => {
      const start = pos.length / 3, rows = bands.length + 1;
      for (const [x, z, v] of pts) {
        const top = fy[v], wv = wl[v], hasW = wv === wv && wv > top, wob = Math.sin(x * 0.9 + z * 0.7) * 0.06 + Math.sin(x * 0.31 - z * 0.23) * 0.12;
        const ys = [hasW ? wv : top, ...bands.slice(1).map(([d]) => Math.max(base, top - d + wob)), base];
        for (let r = 0; r < rows; r++) {
          pos.push(x, Math.min(ys[r], r ? ys[r - 1] : ys[r]), z);
          if (r === 0 && hasW) cA.copy(water); else cA.setHex(bands[Math.min(bands.length - 1, Math.max(0, r - 1))][1]);
          const sh = (r === 0 && hasW) ? 1 : 1.5 - r * 0.07; colr.push(cA.r * sh, cA.g * sh, cA.b * sh);
        }
      }
      for (let k = 0; k < pts.length - 1; k++) for (let r = 0; r < rows - 1; r++) {
        const a = start + k * rows + r, b = a + 1, c = a + rows, d = c + 1;
        if (out) idx.push(a, b, c, c, b, d); else idx.push(a, c, b, c, d, b);
      }
    };
    const Nn = [], Ss = [], E = [], Wt = [];
    for (let X = 0; X < fw; X++) { Nn.push([X * TS, 0, X]); Ss.push([X * TS, Wy, (fh - 1) * fw + X]); }
    for (let Y = 0; Y < fh; Y++) { Wt.push([0, Y * TS, Y * fw]); E.push([Wx, Y * TS, Y * fw + fw - 1]); }
    edge(Nn, true); edge(Ss, false); edge(Wt, false); edge(E, true);
    const u = pos.length / 3; pos.push(0, base, 0, Wx, base, 0, 0, base, Wy, Wx, base, Wy); for (let k = 0; k < 4; k++) colr.push(0.2, 0.18, 0.16); idx.push(u, u + 1, u + 2, u + 1, u + 3, u + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }

  // Simulated water. Cells near water take part; sources upstream and outlets on the map edge are held at their level.
  // The surface mesh has a vertex at each tile corner and is lifted to the simulated water height every tick.
  function makeWater(W, th, S, dr, toWater, bedDepth) {
    const w = W.w, h = W.h, N = w * h, isW = i => W.cover[i] === T.WATER;
    const b = new Float32Array(N), d = new Float32Array(N), fixed = new Float32Array(N).fill(NaN), act = new Uint8Array(N);
    let any = false;
    for (let i = 0; i < N; i++) {
      act[i] = toWater[i] <= 2 * GR ? 1 : 0;
      if (isW(i)) { any = true; b[i] = S[i] - bedDepth(i); d[i] = S[i] - b[i]; if (dr.outlet[i] || dr.source[i]) fixed[i] = S[i]; }
      else b[i] = th[i];
    }
    if (!any) return;
    const sim = new A.TK.WaterSim(w, h, b, d, fixed, act);
    sim.outlet = dr.outlet;
    for (let k = 0; k < 200; k++) sim.step(0.06);
    sim.d0 = Float32Array.from(sim.d);
    // mesh over the corners of active cells
    const vw = w + 1, vid = new Int32Array(vw * (h + 1)).fill(-1), cells = [], pos = [], idx = [];
    const vert = (x, y) => { const v = y * vw + x; if (vid[v] >= 0) return vid[v]; vid[v] = pos.length / 3; pos.push(x * TS, 0, y * TS);
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const xx = x + dx, yy = y + dy; cells.push(xx >= 0 && yy >= 0 && xx < w && yy < h && act[yy * w + xx] ? yy * w + xx : -1); }
      return vid[v]; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!act[y * w + x]) continue; const a = vert(x, y), bb = vert(x + 1, y), c = vert(x, y + 1), dd = vert(x + 1, y + 1); idx.push(a, c, bb, bb, c, dd); }
    const nv = pos.length / 3, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("flow", new THREE.Float32BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("wet", new THREE.Float32BufferAttribute(new Float32Array(nv * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(nv * 3).map((_, k) => k % 3 === 1 ? 1 : 0), 3));
    const mat = A.TK.waterMaterial();
    R.waterU = mat.userData.U;
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.renderOrder = 1; m.frustumCulled = false;
    R.water = m; R.scene.add(m);
    R.waterSim = sim; R.waterCells = Int32Array.from(cells); R.waterAcc = 0; R.sinkT = 0;
    updateWaterMesh();
  }
  function updateWaterMesh() {
    const sim = R.waterSim, cells = R.waterCells, g = R.water.geometry, P = g.attributes.position.array, F = g.attributes.flow.array, Wt = g.attributes.wet.array;
    const { b, d, vx, vy } = sim, nv = P.length / 3, SP = TS * 1.4 * 3;
    for (let v = 0; v < nv; v++) {
      let s = 0, n = 0, dep = 0, ux = 0, uy = 0, lo = 1e9;
      for (let k = 0; k < 4; k++) { const i = cells[v * 4 + k]; if (i < 0) continue; if (b[i] < lo) lo = b[i]; if (d[i] > 0.012) { s += b[i] + d[i]; dep += d[i]; ux += vx[i]; uy += vy[i]; n++; } }
      if (n) { P[v * 3 + 1] = s / n; dep /= n; ux /= n; uy /= n; } else { P[v * 3 + 1] = lo - 0.3; dep = 0; }
      const sp = Math.hypot(ux, uy);
      F[v * 3] = sp > 1e-4 ? ux / sp : 0; F[v * 3 + 1] = sp > 1e-4 ? uy / sp : 0; F[v * 3 + 2] = Math.min(0.95, Math.max(0.05, sp * SP));
      Wt[v * 2] = dep; Wt[v * 2 + 1] = Math.min(1, Math.max(0, (sp * SP / 1.4 - 1.2) * 0.4 + (dep < 0.08 && sp * SP > 0.28 ? 0.3 : 0)));
    }
    g.attributes.position.needsUpdate = true; g.attributes.flow.needsUpdate = true; g.attributes.wet.needsUpdate = true;
  }
  // Advance the water at a fixed rate; storms raise the rivers and rain on the land; working pumps draw water off
  R.stepWater = (dt, G) => {
    const sim = R.waterSim; if (!sim) return;
    const storm = G && G.ev && G.day < G.ev.stormUntil;
    sim.boost += ((storm ? 0.32 : 0) - sim.boost) * Math.min(1, dt * 0.08);
    sim.rain = storm ? 0.0006 : 0;
    if (G && (R.sinkT -= dt) <= 0) {
      R.sinkT = 2; sim.sinks = [];
      for (const o of G.blds) { const bd = B[o.k]; if (!bd || bd.need !== "shore" || o.built < 1) continue;
        const M = 2 * GR; let best = -1, bdist = 1e9; for (let y = o.y - M; y < o.y + o.s + M; y++) for (let x = o.x - M; x < o.x + o.s + M; x++) { if (x < 0 || y < 0 || x >= sim.w || y >= sim.h) continue; const i = y * sim.w + x; if (sim.d[i] > 0.1) { const dd = Math.hypot(x - o.x - o.s / 2, y - o.y - o.s / 2); if (dd < bdist) { bdist = dd; best = i; } } }
        if (best >= 0) sim.sinks.push({ i: best, rate: (bd.make && bd.make.water || 10) * 0.004 * GR }); }
    }
    R.waterAcc += Math.min(0.25, dt);
    let ticked = false;
    while (R.waterAcc >= 1 / 20) { R.waterAcc -= 1 / 20; sim.step(0.075); sim.step(0.075); ticked = true; }
    if (ticked) updateWaterMesh();
    if (R.waterU && R.scene.fog) R.waterU.uSky.value.copy(R.scene.fog.color);
  };

  R.clearWorld = () => {
    if (!R.scene) return;
    const kill = o => { if (!o) return; R.scene.remove(o); o.geometry?.dispose?.(); };
    if (R.ground) { kill(R.ground); R.ground.material.dispose(); R.tex.dispose(); }
    if (R.coverTex) { R.coverTex.dispose(); R.coverTex = null; }
    if (R.overlay) { R.scene.remove(R.overlay); R.overlay.material.dispose(); R.ovTex.dispose(); }
    if (R.water) { kill(R.water); R.water.material.dispose(); }
    if (R.skirt) { kill(R.skirt); R.skirt.material.dispose(); R.skirt = null; }
    R.waterSim = null;
    for (const ch of R.chunks || []) for (const m of ch.meshes) { R.scene.remove(m); m.dispose(); }
    for (const k in pools) { R.scene.remove(pools[k].mesh); pools[k].mesh.dispose(); delete pools[k]; }
    smoke.length = 0;
    for (const k of ["ghostGroup", "selBox", "ring", "walkMesh", "legMesh", "limbMesh", "armMesh", "partMesh", "foot", "smoke", "flame", "flame2"]) if (R[k]) { R.scene.remove(R[k]); R[k] = null; }
    for (const g of [R.toolMesh, R.carryMesh]) for (const k in g || {}) R.scene.remove(g[k]);
    R.toolMesh = R.carryMesh = null; R.parts = []; R.popups = []; R.drawList = null; R.crewVis.clear();
    R.walkers = [];
    R.water = R.ground = R.overlay = null;
  };

  // Level the ground under a building (and ease the ground round it), like digging a pad. Water edges and other pads are left alone.
  R.flat = new Map(); R.roadNew = [];
  R.flatten = (x, y, sz) => {
    const W = R.W0, fw = R.fw, fh = R.fh, fy = R.fy, wet = R.fwet, pad = R.pad, pos = R.ground.geometry.attributes.position;
    const X0 = x, Y0 = y, X1 = x + sz, Y1 = y + sz, ring = GR;
    let sum = 0, n = 0;
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { if (X >= fw || Y >= fh) continue; const v = Y * fw + X; if (wet[v]) continue; sum += fy[v]; n++; }
    if (!n) return;
    let avg = sum / n;
    // settle near the level of pads already dug close by, so a street of buildings forms gentle terraces
    let ps = 0, pn = 0;
    for (let Y = Y0 - 3; Y <= Y1 + 3; Y++) for (let X = X0 - 3; X <= X1 + 3; X++) { if (X < 0 || Y < 0 || X >= fw || Y >= fh) continue; const v = Y * fw + X; if (pad[v] && !(X >= X0 && X <= X1 && Y >= Y0 && Y <= Y1)) { ps += fy[v]; pn++; } }
    if (pn) { const pa = ps / pn; avg += Math.max(-0.25, Math.min(0.25, (pa - avg) * 0.6)); }
    for (let Y = Y0 - ring; Y <= Y1 + ring; Y++) for (let X = X0 - ring; X <= X1 + ring; X++) {
      if (X < 0 || Y < 0 || X >= fw || Y >= fh) continue; const v = Y * fw + X; if (wet[v]) continue;
      const inside = X >= X0 && X <= X1 && Y >= Y0 && Y <= Y1;
      if (!inside && pad[v]) continue;
      const dx = Math.max(X0 - X, 0, X - X1), dy = Math.max(Y0 - Y, 0, Y - Y1), t = Math.min(1, Math.hypot(dx, dy) / (ring + 0.5)), k = t * t * (3 - 2 * t);
      fy[v] = avg + (fy[v] - avg) * k; pos.setY(v, fy[v]);
      if (inside) pad[v] = 1;
      (R.flatChunks ||= new Set()).add(Math.floor(Math.min(W.w - 1, X) / CHUNK) + Math.floor(Math.min(W.h - 1, Y) / CHUNK) * Math.ceil(W.w / CHUNK));
    }
    pos.needsUpdate = true; R.groundDirty = true;
    R.settle(X0 - 5, Y0 - 5, X1 + 5, Y1 + 5);
  };
  // Even out the ground between pads and along roads and paths: the open ground near them relaxes into smooth ramps
  // (pads, water and the edge of the area stay put)
  R.settle = (x0, y0, x1, y1) => {
    const W = R.W0, fw = R.fw, fh = R.fh, fy = R.fy, wet = R.fwet, pad = R.pad, pos = R.ground.geometry.attributes.position;
    x0 = Math.max(1, x0); y0 = Math.max(1, y0); x1 = Math.min(fw - 2, x1); y1 = Math.min(fh - 2, y1);
    if (x1 < x0 || y1 < y0) return;
    const G = A.G && A.G.world === W ? A.G : null;
    const busy = (tx, ty) => { if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) return 0; const i = ty * W.w + tx; return W.road[i] >= 4 || (G && G.occ[i]) ? 1 : 0; };
    const mv = [];
    for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
      const v = Y * fw + X; if (pad[v] || wet[v]) continue;
      // near a pad, or a corner of a road or path tile
      let near = busy(X - 1, Y - 1) || busy(X, Y - 1) || busy(X - 1, Y) || busy(X, Y);
      if (!near) for (let yy = Y - 2; yy <= Y + 2 && !near; yy++) for (let xx = X - 2; xx <= X + 2; xx++) if (xx >= 0 && yy >= 0 && xx < fw && yy < fh && pad[yy * fw + xx]) { near = 1; break; }
      if (near) mv.push(v);
    }
    if (!mv.length) return;
    const nx = new Float32Array(mv.length);
    for (let it = 0; it < 30; it++) {
      for (let k = 0; k < mv.length; k++) { const v = mv[k]; nx[k] = (fy[v - 1] + fy[v + 1] + fy[v - fw] + fy[v + fw]) * 0.25; }
      for (let k = 0; k < mv.length; k++) fy[mv[k]] = fy[mv[k]] * 0.15 + nx[k] * 0.85;
    }
    for (const v of mv) { pos.setY(v, fy[v]); const X = v % fw, Y = (v / fw) | 0; (R.flatChunks ||= new Set()).add(Math.floor(Math.min(W.w - 1, X) / CHUNK) + Math.floor(Math.min(W.h - 1, Y) / CHUNK) * Math.ceil(W.w / CHUNK)); }
    pos.needsUpdate = true; R.groundDirty = true; R.settled = true;
  };
  function flattenNew(G) {
    let any = false;
    for (const o of G.blds) { const b = A.B[o.k]; if (!b || b.line || o.k === "road" || o.k === "clear") continue;
      const key = o.x + "," + o.y + "," + o.s; if (R.flat.get(o.id) === key) continue; // new, or grown by an upgrade
      R.flat.set(o.id, key); R.flatten(o.x, o.y, o.s); any = true; }
    if (!R.rset) { R.rset = new Uint8Array(G.world.w * G.world.h); for (let i = 0; i < R.rset.length; i++) if (G.world.road[i] >= 4) { R.rset[i] = 1; if (G.world.road[i] === 4) R.roadNew.push(i); } }
    if (R.roadNew && R.roadNew.length) { for (const i of R.roadNew) { const x = i % G.world.w, y = (i / G.world.w) | 0; R.settle(x - 2, y - 2, x + 3, y + 3); } R.roadNew.length = 0; any = true; }
    if (any) for (const o of G.blds) o.py = null;
    if (any || R.groundDirty) { R.ground.geometry.computeVertexNormals(); R.ground.geometry.computeBoundingSphere(); R.groundDirty = false; }
    if (any && R.flatChunks) { for (const c of R.flatChunks) if (R.chunks[c]) buildChunk(R.chunks[c]); R.flatChunks.clear(); }
  }

  // Ground height at a point (world units), bilinear over the vertex grid
  R.heightAt = (x, y) => {
    const W = R.W0; if (!W || !R.fy) return 0;
    const fw = R.fw, gx = Math.max(0, Math.min(W.w - 0.001, x * GR)), gy = Math.max(0, Math.min(W.h - 0.001, y * GR));
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fyy = gy - y0, v = R.fy;
    const a = v[y0 * fw + x0], b = v[y0 * fw + x0 + 1], c = v[(y0 + 1) * fw + x0], d = v[(y0 + 1) * fw + x0 + 1];
    return a + (b - a) * fx + (c - a) * fyy + (a - b - c + d) * fx * fyy;
  };

  // Base height for a building (x, y, s in game tiles): the highest point of its plot; lowest point for its foundation
  const plotY = (x, y, s) => {
    const fw = R.fw, fh = R.fh; let hi = -1e9, lo = 1e9;
    for (let Y = y; Y <= y + s; Y++) for (let X = x; X <= x + s; X++) { const v = R.fy[Math.max(0, Math.min(fh - 1, Y)) * fw + Math.max(0, Math.min(fw - 1, X))]; if (v > hi) hi = v; if (v < lo) lo = v; }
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
  function paintTile(i, first) {
    const W = R.W0, g = R.tg, x = i % W.w, y = (i / W.w) | 0, X = x * PX, Y = y * PX;
    const c = W.cover[i], n = H(x, y, 1);
    if (R.splat) { if (!first) g.clearRect(X, Y, PX, PX); if (c !== T.WATER) { paintPaved(W, g, i, x, y, X, Y, n); oldRoads(W, g, i, X, Y); } return; }
    // no WebGL2: a flat painted ground, lightly mottled
    const base = GROUND[c] || A.TERRAIN[c].col, v = vnoise(x * TS, y * TS);
    g.fillStyle = rgb(base, 0.94 + n * 0.1 + v * 0.08); g.fillRect(X, Y, PX, PX);
    if (c === T.WATER) return;
    paintPaved(W, g, i, x, y, X, Y, n);
    oldRoads(W, g, i, X, Y);
  }
  // The old roads are drawn as smooth strokes along their centre lines, clipped to this tile, wherever the ground is open
  // or the tile is old road itself (so repainting one tile repaints its part of the stroke)
  const ROADC = { 1: ["#5e5850", "#4a4642", 0.62], 2: ["#6a645a", "#3e3b38", 0.9], 3: ["#6a645a", "#3e3b38", 0.9] };
  function oldRoads(W, g, i, X, Y) {
    const l = R.segAt && R.segAt.get(i); if (!l) return;
    const rd = W.road[i], occ = A.G && A.G.world === W && A.G.occ[i];
    if (occ || rd === 4 || rd === 5 || (A.G && A.G.world === W && A.jobAt(A.G, i)) && rd) return;
    // only paint over open ground next to a live old road: a road that was pulled up leaves no trace
    if (!rd) { let near = false; const x = i % W.w, y = (i / W.w) | 0; for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W.w && yy < W.h && W.road[yy * W.w + xx] && W.road[yy * W.w + xx] < 4) { near = true; break; } } if (!near) return; }
    g.save(); g.beginPath(); g.rect(X, Y, PX, PX); g.clip();
    g.lineCap = "round"; g.lineJoin = "round";
    for (const pass of [0, 1, 2]) for (const k of l) {
      const sg = W.roadSegs[k], st = ROADC[sg[4]] || ROADC[1];
      if (pass === 2 && sg[4] < 2) continue;
      g.beginPath(); g.moveTo(sg[0] * PX, sg[1] * PX); g.lineTo(sg[2] * PX, sg[3] * PX);
      if (pass === 0) { g.strokeStyle = st[0]; g.lineWidth = PX * (st[2] + 0.22); g.stroke(); }
      else if (pass === 1) { g.strokeStyle = st[1]; g.lineWidth = PX * st[2]; g.stroke(); }
      else { g.strokeStyle = "rgba(220,190,90,0.6)"; g.lineWidth = 1.1; g.setLineDash([PX * 0.5, PX * 0.6]); g.lineDashOffset = 0; g.stroke(); g.setLineDash([]); }
    }
    g.restore();
  }
  function paintPaved(W, g, i, x, y, X, Y, n) {
    const own = paved(W, x, y);
    if (!own) return;
    const occ = own === 9, rd = W.road[i];
    const nb = (dx, dy) => paved(W, x + dx, y + dy) > 0;
    const K = 2; // kerb width, in PX units
    if (occ) {
      // building plot: paving slabs with a kerb where the plot meets open ground
      const id = A.G.occ[i], same = (dx, dy) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W.w && yy < W.h && A.G.occ[yy * W.w + xx] === id; };
      g.fillStyle = H(x, y, 7) > 0.5 ? "#7f7c73" : "#7a776e"; g.fillRect(X, Y, PX, PX);
      g.fillStyle = "rgba(60,54,46,0.35)"; g.fillRect(X, Y, PX, 1); g.fillRect(X, Y, 1, PX); g.fillRect(X + PX / 2, Y, 0.8, PX);
      g.fillStyle = "#4f4a42";
      if (!same(0, -1) && !nb(0, -1)) g.fillRect(X, Y, PX, K);
      if (!same(0, 1) && !nb(0, 1)) g.fillRect(X, Y + PX - K, PX, K);
      if (!same(-1, 0) && !nb(-1, 0)) g.fillRect(X, Y, K, PX);
      if (!same(1, 0) && !nb(1, 0)) g.fillRect(X + PX - K, Y, K, PX);
      return;
    }
    if (rd === 5) {
      // footpath: cobbles over the whole tile, with a kerb wherever it meets open ground, so paths and plots read as one paved yard
      g.fillStyle = "#918c80"; g.fillRect(X, Y, PX, PX);
      for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) { const v = H(x * 2 + bx, y * 2 + by, 230) - 0.5 + vnoise((x + bx / 2) * TS, (y + by / 2) * TS) * 0.6; g.fillStyle = shadeStyle(v * 0.2, -v * 0.3); g.fillRect(X + bx * 6, Y + by * 6, 6, 6); }
      g.fillStyle = "rgba(70,66,58,0.45)"; g.fillRect(X, Y + (y % 2 ? 0 : 6), PX, 1); g.fillRect(X + (x % 2 ? 0 : 6), Y, 1, PX);
      g.fillStyle = "#4f4a42";
      if (!nb(0, -1)) g.fillRect(X, Y, PX, K);
      if (!nb(0, 1)) g.fillRect(X, Y + PX - K, PX, K);
      if (!nb(-1, 0)) g.fillRect(X, Y, K, PX);
      if (!nb(1, 0)) g.fillRect(X + PX - K, Y, K, PX);
      return;
    }
    if (rd < 4 && R.segAt && R.segAt.has(i)) return;
    // roads fill their tile and join up with neighbours (roads, paths and plots); a kerb runs along open sides
    const style = rd === 4 ? { f: "#6f675b", e: "#958a76" } : rd === 1 ? { f: "#4a4642", e: "#5e5850" } : { f: "#3e3b38", e: "#6a645a" };
    const isRoad = (dx, dy) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W.w && yy < W.h && W.road[yy * W.w + xx] > 0 && W.road[yy * W.w + xx] !== 5; };
    g.fillStyle = style.f; g.fillRect(X, Y, PX, PX);
    if (H(x, y, 95) > 0.5) { g.fillStyle = "rgba(255,240,210,0.05)"; g.fillRect(X, Y, PX, PX); }
    g.fillStyle = style.e;
    if (!nb(0, -1)) g.fillRect(X, Y, PX, K);
    if (!nb(0, 1)) g.fillRect(X, Y + PX - K, PX, K);
    if (!nb(-1, 0)) g.fillRect(X, Y, K, PX);
    if (!nb(1, 0)) g.fillRect(X + PX - K, Y, K, PX);
    // a diagonal step: fill the corner towards the next road tile so the road doesn't pinch
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
      if (isRoad(dx, dy) && !isRoad(dx, 0) && !isRoad(0, dy)) {
        g.save(); g.translate(X + PX / 2, Y + PX / 2); g.rotate(Math.atan2(dy, dx)); g.fillStyle = style.f; g.fillRect(0, -PX * 0.4, PX * 0.72, PX * 0.8); g.restore();
      }
    if (rd === 2 || rd === 3) {
      // a worn centre line on the old highways, dashed every other tile
      const h2 = isRoad(1, 0) || isRoad(-1, 0), v2 = isRoad(0, 1) || isRoad(0, -1);
      g.fillStyle = "rgba(220,190,90,0.7)";
      if (h2 && !v2 && x % 2) g.fillRect(X, Y + PX / 2 - 0.6, PX, 1.2); else if (v2 && !h2 && y % 2) g.fillRect(X + PX / 2 - 0.6, Y, 1.2, PX);
    }
    if (rd < 4 && n > 0.7) { g.fillStyle = "rgba(20,18,16,0.5)"; g.fillRect(X + H(x, y, 91) * 7 + 2, Y + H(x, y, 92) * 7 + 2, 3, 1.5); }
  }

  // ---------- ruins and trees ----------
  // Every tile of ruins or trees holds something: one small thing on a tile (a junk heap, a car wreck, a lone tree), or a
  // big thing over 3 x 3 tiles (a ruined block, a stand of old trees). Models are built once and drawn instanced.
  const winTex = (() => { // facade texture: four floors of dark, broken windows; repeats up and along a wall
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
    // a plain patch (top left) for roofs, slabs and rubble
    g.fillStyle = "#b8b0a4"; g.fillRect(0, 0, 5, N);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const PLAIN = [0.012, 0.5]; // uv of the plain patch
  const FH = 0.11, FT = FH * 4; // floor height; one repeat of the facade texture

  // noisy blobs for leaves and rubble: an icosahedron pushed in and out (the same push for shared corners, so it stays closed)
  const blob = (detail, seed, amp) => () => {
    const g = new THREE.IcosahedronGeometry(0.5, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - amp / 2 + amp * H(Math.round(x * 97) + 500, Math.round(y * 89) * 7 + Math.round(z * 83), seed);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    return g.translate(0, 0.5, 0);
  };
  PRIM.n = blob(1, 11, 0.45); // leaves
  PRIM.m = blob(1, 23, 0.5);
  PRIM.j = blob(0, 31, 0.6); // lumps of rubble
  PRIM.u = () => new THREE.CylinderGeometry(0.3, 0.5, 1, 6).translate(0, 0.5, 0); // tapered trunk
  // low-poly versions for the thousands of one-tile things
  PRIM.N = blob(0, 11, 0.4); PRIM.M = blob(0, 23, 0.45);
  PRIM.U = () => new THREE.CylinderGeometry(0.3, 0.5, 1, 5, 1, true).translate(0, 0.5, 0);
  PRIM.C = () => new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true).translate(0, 0.5, 0);
  PRIM.K = () => new THREE.ConeGeometry(0.5, 1, 6, 1, true).translate(0, 0.5, 0);
  PRIM.W = () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2).translate(0, 0.5, 0);
  PRIM.w = () => new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2).translate(0, 0.5, 0); // wheel on its side

  // faces of a box, with facade uvs that tile the window texture by world size (y0 may be below ground)
  function facade(out, x0, y0, z0, x1, y1, z1, colr, top = true) {
    const P = out.p, N = out.n, U = out.u, Cc = out.c; col.set(colr);
    const quad = (a, b, c2, d, n, ua, ub) => {
      for (const [v, uv] of [[a, ua[0]], [b, ua[1]], [c2, ua[2]], [a, ua[0]], [c2, ua[2]], [d, ua[3]]]) {
        P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); U.push(uv[0], uv[1]);
        const sh = 0.92 + 0.08 * ((v[1] * 13.7 + v[0] * 7.1) % 1); Cc.push(col.r * sh, col.g * sh, col.b * sh);
      }
    };
    const f = (s, y) => [s / FT, y / FT];
    // +z, -z, +x, -x
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1)]);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [f(-x1, y0), f(-x0, y0), f(-x0, y1), f(-x1, y1)]);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [f(-z1, y0), f(-z0, y0), f(-z0, y1), f(-z1, y1)]);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [f(z0, y0), f(z1, y0), f(z1, y1), f(z0, y1)]);
    if (top) { col.set(0x77726a); quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [PLAIN, PLAIN, PLAIN, PLAIN]); }
  }
  // join facade faces and ordinary parts into one geometry; parts get the plain patch of the texture
  function build(fac, parts) {
    const gs = [];
    if (fac.p.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(fac.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(fac.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(fac.c, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(fac.u, 2)); gs.push(g); }
    if (parts.length) { const m = merge(parts), uv = m.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, PLAIN[0], PLAIN[1]); gs.push(m); }
    let n = 0; for (const g of gs) n += g.attributes.position.count;
    const out = new THREE.BufferGeometry();
    for (const [k, w] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]]) { const a = new Float32Array(n * w); let o = 0; for (const g of gs) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, w)); }
    out.computeBoundingSphere(); return out;
  }

  // A ruined block on a 3 x 3 plot (1 x 1 world unit, centred on 0, 0): four wings that broke off at different heights,
  // floor slabs hanging out of the breaks, a shopfront, roof clutter and heaps of rubble round the foot
  function ruinModel(seed, dense) {
    const r = k => H(seed, k, 4242), fac = { p: [], n: [], u: [], c: [] }, parts = [];
    const floors = dense ? 3 + Math.floor(r(1) * 7) : 1 + Math.floor(r(1) * 3);
    const w = (dense ? 0.62 : 0.5) + r(2) * 0.22, d = (dense ? 0.58 : 0.46) + r(3) * 0.24, x0 = -w / 2 + (r(4) - 0.5) * 0.08, z0 = -d / 2 + (r(5) - 0.5) * 0.08;
    const sx = x0 + w * (0.38 + r(6) * 0.24), sz = z0 + d * (0.38 + r(7) * 0.24);
    const brick = !dense || r(8) > 0.7, wallC = brick ? [0xa88878, 0x9a8072, 0xb09486][Math.floor(r(9) * 3)] : [0xc8c2b8, 0xb4aea4, 0xa49e96][Math.floor(r(9) * 3)];
    const quads = [[x0, z0, sx, sz], [sx, z0, x0 + w, sz], [x0, sz, sx, z0 + d], [sx, sz, x0 + w, z0 + d]];
    let tallest = 0, tq = 0;
    quads.forEach((q, j) => {
      const broken = r(10 + j) < (dense ? 0.72 : 0.55);
      const f = Math.max(1, floors - (broken ? 1 + Math.floor(r(20 + j) * floors * 0.7) : 0));
      const ht = f * FH + (broken ? r(30 + j) * FH * 0.6 : 0);
      facade(fac, q[0], -0.3, q[1], q[2], ht, q[3], wallC);
      if (ht > tallest) { tallest = ht; tq = j; }
      const cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2, qw = q[2] - q[0], qd = q[3] - q[1];
      if (broken) {
        // slabs and beams sticking out of the break, and a jagged stub of wall
        for (let k = 0; k < 2; k++) parts.push(["b", 0x8e877c, cx + (r(40 + j * 3 + k) - 0.5) * qw * 0.5, ht - FH * (0.15 + k), cz + (r(50 + j * 3 + k) - 0.5) * qd * 0.5, qw * (0.7 + r(60 + j) * 0.4), 0.018, qd * (0.5 + r(61 + j) * 0.4), r(62 + j), (r(63 + j) - 0.5) * 0.5, (r(64 + j) - 0.5) * 0.6]);
        parts.push(["b", brick ? 0x8a6a5a : 0x9a948a, q[0] + qw * 0.25, ht, cz, qw * 0.45, FH * (0.4 + r(70 + j) * 0.8), qd * 0.92]);
        parts.push(["b", 0x2a2622, cx, ht - FH * 0.9, q[3] + 0.003, qw * 0.8, FH * 0.85, 0.006]); // soot over the break
        for (let k = 0; k < 2; k++) parts.push(["b", 0x4a3a30, cx + (r(80 + j * 4 + k) - 0.5) * qw * 0.8, ht, cz + (r(90 + j * 4 + k) - 0.5) * qd * 0.8, 0.006, FH * (0.4 + r(100 + j * 4 + k)), 0.006, 0, (r(110 + k) - 0.5) * 0.8, (r(120 + k) - 0.5) * 0.8]);
      } else {
        // parapet round an intact roof
        if (j === tq || r(65 + j) > 0.5) parts.push(["b", 0x9a9388, cx, ht, q[1] + 0.006, qw, 0.025, 0.012], ["b", 0x9a9388, q[0] + 0.006, ht, cz, 0.012, 0.025, qd]);
      }
    });
    // shopfront: a dark band with a rusty awning frame along the front
    parts.push(["b", 0x2e2a26, x0 + w / 2, 0, z0 + d + 0.004, w * 0.96, FH * 0.75, 0.01], ["b", 0x5a4c40, x0 + w / 2, FH * 0.78, z0 + d + 0.03, w * 0.9, 0.012, 0.06, 0, 0.25]);
    if (!dense) { // a pitched roof, half fallen in
      const q = quads[tq], hh = tallest;
      parts.push(["r", 0x5a4038, (q[0] + q[2]) / 2, hh, (q[1] + q[3]) / 2, q[2] - q[0] + 0.03, 0.12 + r(130) * 0.06, q[3] - q[1] + 0.03, 0, 0, (r(131) - 0.5) * 0.3]);
    } else if (r(132) > 0.45) { // a water tank on legs on the tallest wing
      const q = quads[tq], cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2;
      for (const [a, b2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(["b", 0x3a332c, cx + a * 0.035, tallest, cz + b2 * 0.035, 0.008, 0.05, 0.008]);
      parts.push(["c", 0x6a5a48, cx, tallest + 0.05, cz, 0.1, 0.08, 0.1], ["k", 0x5a4a3a, cx, tallest + 0.13, cz, 0.11, 0.035, 0.11]);
    }
    // rubble heaps round the foot, and a fallen slab
    const nr = dense ? 4 + Math.floor(r(140) * 2) : 3 + Math.floor(r(140) * 2);
    for (let k = 0; k < nr; k++) {
      const a = r(150 + k) * 6.283, rr = 0.3 + r(160 + k) * 0.18, s = 0.1 + r(170 + k) * 0.16;
      parts.push(["j", [0x8a8378, 0x7a736a, 0x9a7a64, 0x6e675e][k % 4], Math.cos(a) * rr, -0.04, Math.sin(a) * rr, s * 1.3, s * 0.55, s, r(180 + k) * 6]);
    }
    parts.push(["b", 0x948d82, (r(190) - 0.5) * 0.5, 0.0, 0.42, 0.28, 0.02, 0.14, r(191) * 3, 0.2, 0.15]);
    return build(fac, parts);
  }

  // One-tile junk (1/3 x 1/3 world units, centred on 0, 0)
  const SMALL_SCRAP = [
    () => build({ p: [], n: [], u: [], c: [] }, [ // rubble heap with a slab and a pipe
      ["j", 0x8a8378, -0.04, -0.02, 0.02, 0.2, 0.09, 0.16, 0.4], ["j", 0x7a736a, 0.07, -0.02, -0.04, 0.14, 0.07, 0.12, 1.3],
      ["b", 0x948d82, 0.02, 0.04, 0.05, 0.16, 0.012, 0.09, 0.6, 0.3, 0.2], ["C", 0x7a5a44, -0.06, 0.03, -0.02, 0.016, 0.16, 0.016, 0.9, 0, 1.3]]),
    () => build({ p: [], n: [], u: [], c: [] }, [ // burnt-out car
      ["b", 0x6e5c4e, 0, 0.018, 0, 0.24, 0.05, 0.11], ["b", 0x5a4a40, -0.01, 0.068, 0, 0.12, 0.04, 0.1], ["b", 0x1e1c1a, 0.045, 0.07, 0, 0.005, 0.03, 0.09, 0, 0, -0.5],
      ["b", 0x222020, -0.08, 0, 0, 0.045, 0.04, 0.125], ["b", 0x222020, 0.08, 0, 0, 0.045, 0.04, 0.125]]),
    () => build({ p: [], n: [], u: [], c: [] }, [ // a stub of brick wall with a window hole
      ["b", 0x8a7466, -0.07, 0, 0, 0.08, 0.17, 0.035], ["b", 0x8a7466, 0.07, 0, 0, 0.08, 0.12, 0.035], ["b", 0x8a7466, 0, 0, 0, 0.06, 0.06, 0.035], ["b", 0x7a6a5e, 0, 0.13, 0, 0.22, 0.02, 0.04, 0, 0, 0.1],
      ["j", 0x8a8072, 0.02, -0.02, 0.06, 0.16, 0.06, 0.1]]),
    () => build({ p: [], n: [], u: [], c: [] }, [ // barrels, a crate and bent sheet metal
      ["C", 0x7a5a44, -0.06, 0, -0.03, 0.06, 0.09, 0.06], ["C", 0x5e6458, -0.01, 0, -0.07, 0.06, 0.09, 0.06], ["C", 0x7a5a44, 0.06, 0.03, 0.02, 0.06, 0.09, 0.06, 0, 1.5, 0.3],
      ["b", C.woodL, 0.03, 0, 0.07, 0.07, 0.06, 0.07, 0.4], ["b", 0x7d776c, -0.03, 0.02, 0.05, 0.14, 0.006, 0.1, 0.3, 0.4, 0.2]]),
  ];

  // Trees. Small ones fit one tile (1/3 world unit); a stand fills 3 x 3 tiles. Origin at the foot, centred.
  const LEAF = [0x5e6838, 0x6e7440, 0x7a7c44, 0x847c3c, 0x56603a];
  const pine = (x, z, s, k, out, lp) => {
    out.push([lp ? "U" : "u", 0x4a3a2a, x, 0, z, 0.03 * s, 0.34 * s, 0.03 * s]);
    for (let j = 0; j < (lp ? 3 : 4); j++) out.push([lp ? "K" : "k", [0x4a5634, 0x55603a, 0x4e5a36][(j + k) % 3], x + (H(k, j, 5) - 0.5) * 0.01 * s, (0.07 + j * 0.065) * s, z, (0.22 - j * 0.045) * s, (0.15 - j * 0.015) * s, (0.22 - j * 0.045) * s, H(k, j, 6) * 3]);
  };
  const leafy = (x, z, s, k, out, lp) => {
    out.push([lp ? "U" : "u", 0x5a4632, x, 0, z, 0.032 * s, 0.2 * s, 0.032 * s]);
    if (!lp) out.push(["c", 0x5a4632, x, 0.13 * s, z, 0.014 * s, 0.12 * s, 0.014 * s, 0, 0, 0.6], ["c", 0x5a4632, x, 0.13 * s, z, 0.012 * s, 0.11 * s, 0.012 * s, 0, 0.5, -0.5]);
    const nb = lp ? 3 : 4 + (k % 2);
    for (let j = 0; j < nb; j++) { const a = j / nb * 6.283 + k, rr = j ? 0.06 : 0; out.push([lp ? (j % 2 ? "N" : "M") : j % 2 ? "n" : "m", LEAF[(j + k) % 5], x + Math.cos(a) * rr * s, (0.17 + (j ? 0 : 0.05) + H(k, j, 8) * 0.03) * s, z + Math.sin(a) * rr * s, (0.13 + H(k, j, 9) * 0.05) * s, (0.11 + H(k, j, 10) * 0.04) * s, (0.13 + H(k, j, 11) * 0.05) * s, H(k, j, 12) * 6]); }
  };
  const dead = (x, z, s, k, out, lp) => {
    out.push([lp ? "U" : "u", 0x4a3c2e, x, 0, z, 0.03 * s, 0.32 * s, 0.03 * s, 0, 0.05, -0.04]);
    for (let j = 0; j < (lp ? 4 : 5); j++) { const a = j * 2.4 + k; out.push([lp ? "C" : "c", 0x4a3c2e, x, (0.12 + j * 0.04) * s, z, 0.01 * s, (0.1 - j * 0.01) * s, 0.01 * s, a, 0.7 + H(k, j, 3) * 0.4, 0]); }
  };
  const SMALL_TREE = [
    () => { const o = []; pine(0, 0, 1, 1, o, 1); return merge(o); },
    () => { const o = []; leafy(0, 0, 1, 2, o, 1); return merge(o); },
    () => { const o = []; dead(0, 0, 1, 3, o, 1); return merge(o); },
    () => { const o = []; pine(-0.04, 0.03, 0.8, 4, o, 1); leafy(0.06, -0.04, 0.6, 5, o, 1); return merge(o); },
  ];
  const BUSH = () => merge([["N", 0x6e7040, -0.03, 0, 0.01, 0.12, 0.08, 0.1, 0.3], ["M", 0x7a7a44, 0.04, 0, -0.02, 0.1, 0.07, 0.09, 1.1], ["K", 0xa89a68, 0.06, 0, 0.05, 0.02, 0.07, 0.02]]);
  const BIG_TREE = [
    () => { // a great old oak with a wide crown
      const o = [["u", 0x4a3a2a, 0, 0, 0, 0.11, 0.42, 0.11]];
      for (let j = 0; j < 3; j++) { const a = j * 2.1; o.push(["k", 0x4a3a2a, Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, 0.08, 0.12, 0.05, -a, 0, 0.5]); }
      for (let j = 0; j < 4; j++) { const a = j * 1.57 + 0.4; o.push(["c", 0x4a3a2a, 0, 0.3, 0, 0.035, 0.26, 0.035, -a, 0, 0.75]); }
      for (let j = 0; j < 7; j++) { const a = j * 2.4 * 1.4, rr = j ? 0.18 + H(j, 1, 3) * 0.12 : 0; o.push([j % 2 ? "n" : "m", LEAF[j % 5], Math.cos(a) * rr, 0.42 + (j ? H(j, 2, 3) * 0.12 : 0.18), Math.sin(a) * rr, 0.3 + H(j, 3, 3) * 0.1, 0.24 + H(j, 4, 3) * 0.08, 0.3 + H(j, 5, 3) * 0.1, a]); }
      return merge(o);
    },
    () => { const o = []; [[-0.22, -0.18, 1.9], [0.15, -0.25, 1.5], [0.25, 0.12, 2.1], [-0.12, 0.22, 1.6], [0.02, 0, 2.4], [-0.32, 0.05, 1.2]].forEach(([x, z, s], j) => pine(x, z, s, j, o, 1)); return merge(o); }, // a stand of pines
    () => { const o = []; dead(0, 0, 2.6, 7, o); leafy(-0.25, 0.2, 1.4, 8, o, 1); leafy(0.24, -0.18, 1.2, 9, o, 1); pine(0.25, 0.25, 1.3, 2, o, 1); dead(-0.22, -0.26, 1.5, 4, o, 1); return merge(o); }, // a dead giant among younger trees
  ];

  const DENSE_N = 4, LIGHT_N = 3;
  const ruinGeos = [...Array(DENSE_N)].map((_, k) => ruinModel(k * 31 + 7, true)).concat([...Array(LIGHT_N)].map((_, k) => ruinModel(k * 17 + 3, false)));
  const smallScrapGeos = SMALL_SCRAP.map(f => f()), smallTreeGeos = SMALL_TREE.map(f => f()), bushGeo = BUSH(), bigTreeGeos = BIG_TREE.map(f => f());
  const ruinMat = new THREE.MeshLambertMaterial({ map: winTex, vertexColors: true });
  // trees sway in the wind
  const windU = { uTime: { value: 0 } };
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  treeMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU.uTime;
    sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
      #else
        vec2 ip = vec2(0.0);
      #endif
      float sw = max(0.0, transformed.y - 0.06);
      transformed.x += sin(uTime * 1.7 + ip.x * 3.1 + ip.y * 1.3) * 0.05 * sw * sw * 6.0;
      transformed.z += sin(uTime * 1.3 + ip.y * 2.7) * 0.03 * sw * sw * 6.0;`);
  };
  const scrapMat = new THREE.MeshLambertMaterial({ map: winTex, vertexColors: true, flatShading: true });
  const rubbleGeo = new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x8a8274, flatShading: true });
  const tuftGeo = merge([0, 1, 2, 3, 4].map(k => ["k", 0xb0a070, Math.cos(k * 1.3) * 0.03, 0, Math.sin(k * 1.3) * 0.03, 0.025, 0.1 + (k % 3) * 0.03, 0.025, 0, Math.cos(k * 1.3) * 0.35, Math.sin(k * 1.3) * 0.35]));
  const tuftMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const AXY = new V3(0, 1, 0);

  function buildChunk(ch) {
    for (const m of ch.meshes) { R.scene.remove(m); m.dispose(); }
    ch.meshes = [];
    const W = R.W0, x0 = ch.cx * CHUNK, y0 = ch.cy * CHUNK, x1 = Math.min(W.w, x0 + CHUNK), y1 = Math.min(W.h, y0 + CHUNK);
    const lists = { ruin: ruinGeos.map(() => []), scrap: smallScrapGeos.map(() => []), tree: smallTreeGeos.map(() => []), bush: [], big: bigTreeGeos.map(() => []), rocks: [], tufts: [] };
    const m = new M4(), q = new Q(), e = new THREE.Euler(), v3 = new V3(), s3 = new V3();
    const G = A.G && A.G.world === W ? A.G : null;
    const hidden = i => G && (() => { const j = A.jobAt(G, i); return j && j.k === "clear" && j.built > 0.5; })();
    const low = R.gfx === "low";
    const put = (list, x, y, ry, sx, sy, sz, tilt = 0.04, sink = 0.02) => {
      e.set((H(x, y, 76) - 0.5) * tilt, ry, (H(x, y, 78) - 0.5) * tilt);
      m.compose(v3.set(x, R.heightAt(x, y) - sink, y), q.setFromEuler(e), s3.set(sx, sy, sz)); list.push(m.clone());
    };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W.w + x, c = W.cover[i];
      const ruin = c === T.RUIN_L || c === T.RUIN_D, wood = c === T.FOREST || c === T.SCRUB;
      if (ruin || wood) {
        if (W.big && W.big[i]) {
          const a = W.big[i] - 1; if (a !== i || hidden(i)) continue; // drawn once, from its corner tile
          const cx = (x + 1.5) * TS, cy = (y + 1.5) * TS, ry = Math.floor(H(x, y, 3) * 4) * Math.PI / 2 + (H(x, y, 4) - 0.5) * 0.2;
          const left = Math.min(1, W.amt[i] / (c === T.RUIN_D ? 85 : 65));
          if (ruin) { const v = c === T.RUIN_D ? Math.floor(H(x, y, 5) * DENSE_N) : DENSE_N + Math.floor(H(x, y, 5) * LIGHT_N), hs = (0.85 + H(x, y, 6) * 0.35) * (0.35 + 0.65 * left);
            put(lists.ruin[v], cx, cy, ry, 1, hs, 1, 0.02, 0.04); }
          else { const s = (0.85 + H(x, y, 6) * 0.3) * (0.5 + 0.5 * left); put(lists.big[Math.floor(H(x, y, 5) * bigTreeGeos.length)], cx, cy, H(x, y, 7) * 6.28, s, s, s); }
          continue;
        }
        if (hidden(i) || !W.amt[i]) continue;
        if (low && H(x, y, 9) < 0.4) continue;
        const px = (x + 0.5 + (H(x, y, 61) - 0.5) * 0.25) * TS, py = (y + 0.5 + (H(x, y, 71) - 0.5) * 0.25) * TS, ry = H(x, y, 77) * 6.28;
        if (ruin) {
          if (W.road[i]) { if (H(x, y, 8) < 0.25) put(lists.scrap[1], px, py, ry, 1, 1, 1); continue; } // a wreck left on the old road
          const v = H(x, y, 8), kind = v < 0.5 ? 0 : v < 0.62 ? 1 : v < 0.75 ? 2 : 3; // mostly heaps of rubble
          put(lists.scrap[kind], px, py, ry, 0.7 + H(x, y, 10) * 0.25, 0.65 + H(x, y, 11) * 0.4, 0.7 + H(x, y, 12) * 0.25);
        } else if (c === T.SCRUB) { const s = 0.8 + H(x, y, 75) * 0.5; put(lists.bush, px, py, ry, s, s * (0.8 + W.amt[i] * 0.15), s); }
        else { const s = 0.85 + H(x, y, 75) * 0.35; put(lists.tree[Math.floor(H(x, y, 8) * smallTreeGeos.length)], px, py, ry, s, s * (0.9 + H(x, y, 79) * 0.3), s, 0.2); }
      } else if ((c === T.DIRT || c === T.ROCK || c === T.FARM || c === T.MARSH) && !W.road[i] && !(G && G.occ[i])) {
        // loose stones and dead grass on open ground
        if (H(x, y, 500) < (c === T.ROCK ? 0.08 : 0.03)) { const px = (x + 0.2 + H(x, y, 501) * 0.6) * TS, py = (y + 0.2 + H(x, y, 502) * 0.6) * TS, s = 0.08 + H(x, y, 503) * (c === T.ROCK ? 0.25 : 0.12);
          e.set(0, H(x, y, 504) * 6, 0); m.compose(v3.set(px, R.heightAt(px, py) - 0.02, py), q.setFromEuler(e), s3.set(s * 1.3, s * 0.7, s)); lists.rocks.push(m.clone()); }
        if (c !== T.ROCK && H(x, y, 510) < (c === T.MARSH ? 0.34 : c === T.FARM ? 0.2 : 0.13)) {
          const px = (x + 0.15 + H(x, y, 520) * 0.7) * TS, py = (y + 0.15 + H(x, y, 530) * 0.7) * TS, s = 0.6 + H(x, y, 540) * 0.7;
          e.set(0, H(x, y, 550) * 6, 0); m.compose(v3.set(px, R.heightAt(px, py) - 0.01, py), q.setFromEuler(e), s3.set(s, s, s)); lists.tufts.push(m.clone());
        }
      }
    }
    const tint = new THREE.Color();
    const make = (geo, mat, list, colorFn, small) => {
      if (!list.length) return;
      if (small) { const key = list.map((mm, j) => [H(Math.round(mm.elements[12] * 300), Math.round(mm.elements[14] * 300), 17), j]).sort((a, b) => a[0] - b[0]); list = key.map(k => list[k[1]]); } // shuffled, so drawing the first part thins them evenly
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.userData.small = !!small; im.userData.total = list.length; if (small) im.castShadow = false;
      list.forEach((mm, j) => im.setMatrixAt(j, mm));
      if (colorFn) list.forEach((mm, j) => im.setColorAt(j, colorFn(j, mm)));
      if (!small) im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere?.();
      R.scene.add(im); ch.meshes.push(im);
    };
    const vary = (a, b) => (j, mm) => { const v = H(Math.round(mm.elements[12] * 50), Math.round(mm.elements[14] * 50), 3); return tint.setRGB(a + v * b, a + v * b * 0.95, a + v * b * 0.9); };
    lists.ruin.forEach((l, k) => make(ruinGeos[k], ruinMat, l, vary(0.72, 0.36)));
    lists.scrap.forEach((l, k) => make(smallScrapGeos[k], scrapMat, l, vary(0.75, 0.3), true));
    lists.tree.forEach((l, k) => make(smallTreeGeos[k], treeMat, l, vary(0.8, 0.35), true));
    lists.big.forEach((l, k) => make(bigTreeGeos[k], treeMat, l, vary(0.82, 0.3)));
    make(bushGeo, treeMat, lists.bush, vary(0.8, 0.35), true);
    make(rubbleGeo, rockMat, lists.rocks, null, true);
    make(tuftGeo, tuftMat, lists.tufts, j => tint.setRGB(0.55 + H(j, 5, 6) * 0.25, 0.5 + H(j, 7, 8) * 0.18, 0.3), true);
    ch.lod = null;
  }
  // Small things are only drawn near the camera; from far away the big ruins and trees carry the look
  function lod() {
    // zoomed out a little, only some of them are drawn
    const d = DIST(R.cam.z), cx = R.cam.x, cy = R.cam.y, CW = CHUNK * TS, reach = d < 32 ? d * 0.85 + 4 : -1, frac = Math.round(Math.min(1, Math.max(0.25, (R.cam.z - 2.2) / 2.5)) * 20) / 20;
    for (const ch of R.chunks || []) {
      const dx = Math.max(ch.cx * CW - cx, 0, cx - (ch.cx + 1) * CW), dy = Math.max(ch.cy * CW - cy, 0, cy - (ch.cy + 1) * CW), near = Math.hypot(dx, dy) < reach ? frac : 0;
      if (ch.lod === near) continue; ch.lod = near;
      for (const m of ch.meshes) if (m.userData.small) { m.visible = near > 0; m.count = Math.ceil(m.userData.total * near); }
    }
  }
  R.windU = windU;

  // Apply tile changes from the simulation: repaint the ground, rebuild touched chunks
  R.flushDirty = G => {
    const W = R.W0;
    if (G.dirty.length) {
      if (R.rset) for (const i of G.dirty) if (W.road[i] >= 4 && !R.rset[i]) { R.rset[i] = 1; R.roadNew.push(i); }
      if (R.coverTex) { const cd = R.coverTex.image.data; for (const i of G.dirty) if (i >= 0 && i < cd.length) cd[i] = W.cover[i]; R.coverTex.needsUpdate = true; }
      const seen = new Set(), chunks = new Set();
      for (const i of G.dirty) for (const d of [0, 1, -1, W.w, -W.w]) {
        const j = i + d; if (j < 0 || j >= W.cover.length || seen.has(j)) continue;
        seen.add(j); paintTile(j);
        chunks.add(Math.floor((j % W.w) / CHUNK) + Math.floor(((j / W.w) | 0) / CHUNK) * Math.ceil(W.w / CHUNK));
      }
      for (const c of chunks) (R.chunkQ ||= new Set()).add(c);
      G.dirty.length = 0;
      R.texDirty = true;
    }
    // rebuild changed chunks of trees and ruins one at a time, a few times a second, so clearing doesn't stutter
    if (R.chunkQ && R.chunkQ.size && R.t - (R.chunkT || 0) > 0.12) { const c = R.chunkQ.values().next().value; R.chunkQ.delete(c); if (R.chunks[c]) buildChunk(R.chunks[c]); R.chunkT = R.t; }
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
    const W = R.W0, live = radMode === 2 || radMode === 3;
    const key = (G ? G.tier + ":" + G.hub.x + "," + G.hub.y : "none") + "m" + (radMode || 0) + (R.radVer || 0) + (live && G ? ":" + Math.floor((G.airVer || 0) / 2) : "");
    if (key === R.ovKey) return;
    R.ovKey = key;
    const c = R.ovc, g = c.getContext("2d"), S = c.width / W.w;
    g.clearRect(0, 0, c.width, c.height);
    // radiation
    const rc = document.createElement("canvas"); rc.width = W.w; rc.height = W.h;
    const rg = rc.getContext("2d"), im = rg.createImageData(W.w, W.h);
    const strong = radMode === 1, faint = live ? 0.35 : 1;
    // ground: yellow-green on the land
    for (let i = 0; i < W.w * W.h; i++) { const v = W.rad[i] / 255; im.data[i * 4] = 180; im.data[i * 4 + 1] = 235; im.data[i * 4 + 2] = 50; im.data[i * 4 + 3] = v > 0.1 ? Math.min(strong ? 210 : 120, v * (strong ? 280 : 160)) * faint : 0; }
    // water: cyan-green on rivers and lakes
    if (radMode === 3 && W.radW) for (let i = 0; i < W.w * W.h; i++) {
      if (W.cover[i] !== A.T.WATER) continue;
      const v = Math.min(1, A.waterAt(W, i % W.w, (i / W.w) | 0) / 90);
      im.data[i * 4] = 60 + v * 140; im.data[i * 4 + 1] = 240; im.data[i * 4 + 2] = 160 - v * 60; im.data[i * 4 + 3] = 60 + v * 170;
    }
    rg.putImageData(im, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(rc, 0, 0, c.width, c.height);
    // air: a soft violet haze, one value per map cell, smoothed
    if (radMode === 2 && W.radA) {
      const ac = document.createElement("canvas"); ac.width = W.cw; ac.height = W.ch;
      const ag = ac.getContext("2d"), ai = ag.createImageData(W.cw, W.ch);
      for (let c2 = 0; c2 < W.cw * W.ch; c2++) { const v = Math.min(1, W.radA[c2] / 60); ai.data[c2 * 4] = 200; ai.data[c2 * 4 + 1] = 120 + v * 100; ai.data[c2 * 4 + 2] = 255 - v * 120; ai.data[c2 * 4 + 3] = v > 0.12 ? (v - 0.12) * 260 : 0; }
      ag.putImageData(ai, 0, 0);
      g.drawImage(ac, 0, 0, c.width, c.height);
      // which way the wind blows: a few arrows
      if (G && G.wind) {
        const ux = Math.cos(G.wind.a), uy = Math.sin(G.wind.a), L = c.width / 30;
        g.strokeStyle = "rgba(240,235,255,0.55)"; g.lineWidth = Math.max(1.5, c.width / 900);
        for (let yy = 1; yy < 6; yy++) for (let xx = 1; xx < 6; xx++) {
          const px = xx * c.width / 6, py = yy * c.height / 6;
          g.beginPath(); g.moveTo(px - ux * L, py - uy * L); g.lineTo(px + ux * L, py + uy * L);
          g.lineTo(px + ux * L * 0.4 - uy * L * 0.35, py + uy * L * 0.4 + ux * L * 0.35); g.moveTo(px + ux * L, py + uy * L); g.lineTo(px + ux * L * 0.4 + uy * L * 0.35, py + uy * L * 0.4 - ux * L * 0.35); g.stroke();
        }
      }
    }
    if (G) {
      const hc = A.hubC(G), r = A.TIERS[G.tier].radius, cx = hc.x * S, cy = hc.y * S;
      g.fillStyle = "rgba(14,10,6,0.5)";
      g.beginPath(); g.rect(0, 0, c.width, c.height); g.moveTo(cx + r * S, cy); g.arc(cx, cy, r * S, 0, Math.PI * 2, true); g.fill("evenodd");
      g.strokeStyle = "rgba(255,200,110,0.95)"; g.lineWidth = 1.6; g.setLineDash([6, 5]);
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
    R.cam.x = Math.max(0, Math.min(W.w * TS, R.cam.x)); R.cam.y = Math.max(0, Math.min(W.h * TS, R.cam.y));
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
  // screen point to world units, and to game tiles
  R.toTile = (sx, sy) => { const p = R.toWorld(sx, sy); return { x: p.x * GR, y: p.y * GR }; };
  R.toWorld = (sx, sy) => {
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
  // People: a jointed figure. The body (tinted per person) and the head are drawn whole; arms and legs swing from the
  // shoulders and hips. Sizes are for the whole figure before it is scaled by PS.
  const PS = 1, HIP = 0.15, SHO = 0.275, LEG = 0.15, ARM = 0.13;
  const walkGeo = merge([
    ["t", 0xffffff, 0, HIP - 0.005, 0, 0.13, 0.15, 0.09, 0, 0, Math.PI], // jacket, wider at the shoulders
    ["b", 0x3a3026, 0, HIP - 0.01, 0, 0.12, 0.025, 0.085], // belt
    ["b", 0xdcd6cc, 0, SHO - 0.04, 0.042, 0.05, 0.04, 0.01], // collar of a shirt
    ["b", 0x8a7a60, 0, HIP + 0.02, -0.06, 0.09, 0.11, 0.045], ["b", 0x6a5a44, 0, HIP + 0.13, -0.06, 0.1, 0.03, 0.05], // pack with a bedroll
  ]);
  const headGeo = merge([
    ["c", 0xc9a888, 0, SHO - 0.01, 0, 0.035, 0.03, 0.035], ["s", 0xd9b994, 0, SHO + 0.01, 0, 0.085, 0.095, 0.085], // neck and head
    ["b", 0x2a2420, -0.02, SHO + 0.055, 0.04, 0.012, 0.01, 0.005], ["b", 0x2a2420, 0.02, SHO + 0.055, 0.04, 0.012, 0.01, 0.005], // eyes
    ["c", 0x6a5640, 0, SHO + 0.085, 0, 0.13, 0.012, 0.13], ["c", 0x5a4a38, 0, SHO + 0.085, 0, 0.08, 0.045, 0.08], // hat
    ["b", 0x8a3a2a, 0, SHO - 0.02, 0.01, 0.07, 0.025, 0.07], // scarf
  ]);
  // limbs hang down from their joint at 0, 0, 0
  const legGeo = merge([["c", 0x4a4036, 0, -LEG, 0, 0.045, LEG, 0.045], ["b", 0x2a2420, 0, -LEG - 0.005, 0.012, 0.05, 0.03, 0.07]]);
  const armGeo = merge([["c", 0xffffff, 0, -ARM, 0, 0.036, ARM, 0.036], ["s", 0xd9b994, 0, -ARM - 0.02, 0, 0.034, 0.034, 0.034]]);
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
    rod: merge([["c", 0x8a6a40, 0, 0, 0, 0.012, 0.42, 0.012], ["c", 0xd0d0c0, 0, 0.42, 0, 0.002, 0.16, 0.002, 0, 0.5, 0]]),
  };
  const CARRY = {
    wood: merge([["c", 0x8a6238, 0, 0, 0, 0.05, 0.26, 0.05, 0, 0, Math.PI / 2], ["c", 0x9b7146, 0, 0.04, 0.03, 0.045, 0.22, 0.045, 0, 0, Math.PI / 2]]),
    scrap: merge([["b", 0x8a8378, 0, 0, 0, 0.12, 0.08, 0.1], ["b", 0xa4532a, 0.02, 0.07, 0, 0.06, 0.04, 0.08, 0.4]]),
    food: merge([["c", 0x9b7146, 0, 0, 0, 0.13, 0.07, 0.13], ["s", 0x88a650, -0.02, 0.05, 0, 0.06, 0.05, 0.06], ["s", 0xc9a24a, 0.03, 0.05, 0.02, 0.06, 0.05, 0.06]]),
    meat: merge([["b", 0x8a3a2a, 0, 0, 0, 0.16, 0.06, 0.07]]),
    water: merge([["c", 0x4e7684, 0, 0, 0, 0.08, 0.11, 0.08]]),
    iso: merge([["c", 0x4a5a3a, 0, 0, 0, 0.07, 0.12, 0.07], ["c", 0xb8e050, 0, 0.12, 0, 0.05, 0.015, 0.05], ["b", 0xe0c040, 0, 0.05, 0.072, 0.05, 0.04, 0.005]]),
    parts: merge([["b", 0x6a6a6a, 0, 0, 0, 0.1, 0.07, 0.08], ["c", 0xd9682b, 0.02, 0.07, 0, 0.04, 0.02, 0.04]]),
    meds: merge([["b", 0xe8e0d0, 0, 0, 0, 0.1, 0.07, 0.07], ["b", 0xc03a30, 0, 0.071, 0, 0.06, 0.005, 0.018], ["b", 0xc03a30, 0, 0.071, 0, 0.018, 0.005, 0.06]]),
    fish: merge([["c", 0x7a8a8a, 0, 0, 0, 0.03, 0.16, 0.05, 0, 0, Math.PI / 2], ["c", 0x8a9a90, 0, 0.03, 0.02, 0.03, 0.14, 0.05, 0, 0, Math.PI / 2]]),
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
    fisher: { mode: "post", tool: "rod", carry: "fish", res: ["food"] },
    cellar: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    coop: { mode: "field", tool: "hoe", carry: "food", res: ["food"] },
    orchard: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    garden: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    farm: { mode: "field", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 },
    nursery: { mode: "field", tool: "hoe", fx: 0x6b5532 },
    hydro: { mode: "field", tool: "wrench", carry: "food", res: ["food"] },
    pump: { mode: "post", tool: "wrench", carry: "water", res: ["water"] },
    well: { mode: "post", tool: "wrench", carry: "water", res: ["water"] }, waterworks: { mode: "post", tool: "wrench", carry: "water", res: ["water"] },
    archive: { mode: "post", tool: "hammer" }, lab: { mode: "post", tool: "wrench" },
    purifier: { mode: "post", tool: "wrench" },
    watch: { mode: "patrol", tool: "rifle" }, barracks: { mode: "patrol", tool: "rifle" },
    haul: { mode: "post", tool: null }, generator: { mode: "post", tool: "axe", fx: 0x8a6238 }, bar: { mode: "post", tool: null },
    scrubber: { mode: "post", tool: "wrench" }, reactor: { mode: "post", tool: "wrench" }, workshop: { mode: "post", tool: "hammer", fx: 0x9a948a },
    clinic: { mode: "post", tool: null }, hospital: { mode: "post", tool: null },
    leacher: { mode: "post", tool: "pick", fx: 0x6a5a44 }, wclean: { mode: "post", tool: "wrench" },
    lumberyard: { mode: "mine", tool: "axe", carry: "wood", res: ["wood"], fx: 0x8a6238 }, salvage: { mode: "mine", tool: "pick", carry: "scrap", res: ["scrap", "wood"], fx: 0x9a948a },
    trapper: { mode: "roam", tool: "rifle", carry: "meat", res: ["food"], wild: true }, fishfarm: { mode: "post", tool: "rod", carry: "fish", res: ["food"] },
    piggery: { mode: "post", tool: "hoe", carry: "meat", res: ["food"] }, goats: { mode: "field", tool: "hoe", carry: "food", res: ["food"] }, bees: { mode: "field", tool: "hoe", carry: "food", res: ["food"] },
    greenhouse: { mode: "post", tool: "hoe", carry: "food", res: ["food"], fx: 0x6b5532 }, paddy: { mode: "post", tool: "hoe", carry: "food", res: ["food"] },
    smokehouse: { mode: "post", tool: "axe", carry: "meat", res: ["food"] }, algae: { mode: "post", tool: "wrench", carry: "food", res: ["food"] }, borehole: { mode: "post", tool: "wrench", carry: "water", res: ["water"] },
    sorter: { mode: "post", tool: "pick", carry: "scrap", res: ["scrap"], fx: 0x9a948a }, smelter: { mode: "post", tool: "hammer", fx: 0x9a948a }, foundry: { mode: "post", tool: "hammer" },
    toolsmith: { mode: "post", tool: "hammer" }, forester: { mode: "post", tool: "hoe" }, charcoal: { mode: "post", tool: "axe", fx: 0x8a6238 }, biogas: { mode: "post", tool: "hoe" },
    library: { mode: "post", tool: null }, observatory: { mode: "post", tool: null }, university: { mode: "post", tool: null }, apothecary: { mode: "post", tool: "hoe" },
    sniper: { mode: "patrol", tool: "rifle" }, pillbox: { mode: "patrol", tool: "rifle" }, gate: { mode: "patrol", tool: "rifle" }, mortar: { mode: "patrol", tool: "rifle" },
  };
  const PER_BLD = 3, MAX_AGENTS = 140, MAX_DRAW = 420;
  // walkers live in world units; buildings and routes are in game tiles
  const tileObj = (x, y) => { const tx = Math.floor(x * GR), ty = Math.floor(y * GR); return { x: tx, y: ty, s: 1, id: "t" + (ty * 10000 + tx) }; };
  const tileAt = (tx, ty) => ({ x: Math.floor(tx), y: Math.floor(ty), s: 1, id: "t" + (Math.floor(ty) * 10000 + Math.floor(tx)) });
  const ctr = o => ({ x: (o.x + o.s / 2) * TS, y: (o.y + o.s / 2) * TS });
  const tc = t => (t + 0.5) * TS; // centre of a game tile, in world units
  let routeBudget = 0;
  function go(G, a, from, to) {
    // set a route; returns false if we're out of route budget this frame
    if (routeBudget-- <= 0) return false;
    const r = A.route(G, from, to);
    a.pts = r ? r.map(p => ({ x: p.x * TS, y: p.y * TS })) : [ctr(from), ctr(to)]; a.k = 0; a.walking = true;
    return true;
  }
  function pickNear(G, o, test, r) {
    const W = R.W0, cx = o.x + o.s / 2, cy = o.y + o.s / 2;
    for (let tries = 0; tries < 24; tries++) {
      const x = Math.floor(cx + (Math.random() * 2 - 1) * r), y = Math.floor(cy + (Math.random() * 2 - 1) * r);
      if (x < 0 || y < 0 || x >= W.w || y >= W.h || !A.inLand(G, x, y)) continue;
      if (test(y * W.w + x, x, y)) return tileAt(x, y);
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
    const nb = 0; // builders are real people now (crew.js); sites.length kept for reference
    for (let i = 0; i < nb && total < MAX_AGENTS; i++, total++) want.set("b" + i, { role: "build" });
    for (const o of G.blds) {
      if (o.built < 1 || !o.staff || total >= MAX_AGENTS || A.crewMode(o.k)) continue; // producers' workers are real (crew.js)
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
          const ti = Math.floor(a.y * GR) * W.w + Math.floor(a.x * GR), onRoad = W.road[ti] > 0 || G.occ[ti] > 0;
          const sp = (onRoad ? 1.6 : 0.85) * gdt * (a.carry ? 0.85 : 1);
          const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
          if (d <= sp) { a.x = p.x; a.y = p.y; a.k++; } else { a.x += dx / d * sp; a.y += dy / d * sp; a.dir = Math.atan2(dx, dy); }
          a.phase += Math.min(sp, d) * 40; // a stride for every so far walked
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
    const sc = ctr(s), sr = s.s * TS / 2;
    if (a.arrived || a.state === "go") { a.state = "work"; a.arrived = false; const ang = Math.random() * 6.28; a.wx = sc.x + Math.cos(ang) * (sr + 0.12); a.wy = sc.y + Math.sin(ang) * (sr + 0.12); a.x = a.wx; a.y = a.wy; }
    face(a, sc.x, sc.y);
    a.phase += 0; a.swing = 1;
    if (a.swingHit()) burst(sc.x + (Math.random() - 0.5) * sr, sc.y + (Math.random() - 0.5) * sr, R.heightAt(sc.x, sc.y), s.k === "clear" ? (a.tool === "axe" ? 0x8a6238 : 0x9a948a) : 0xffd070, 3);
  }

  function stepWorker(G, a, hub) {
    const o = a.bld, kind = KIND[o.k] || { mode: "post", tool: "wrench" }, W = R.W0;
    a.tool = kind.tool;
    if (!o.staff || o.eff <= 0) { // nothing to do: wait by the door
      if (a.state !== "idle") { a.state = "idle"; a.carry = null; const c = ctr(o); if (Math.hypot(a.x - c.x, a.y - c.y) > o.s * TS) { if (!go(G, a, tileObj(a.x, a.y), o)) a.state = "x"; } }
      return;
    }
    if (kind.mode === "mine" || kind.mode === "roam") {
      if (a.state === "start" || a.state === "idle" || a.state === "x") {
        // head out to the tile the building is working (or any wild tile for hunters)
        let tgt = null;
        if (kind.mode === "mine" && o.cur != null && W.amt[o.cur] > 0) tgt = tileAt(o.cur % W.w, o.cur / W.w);
        if (kind.mode === "roam") tgt = pickNear(G, o, i => [T.FOREST, T.SCRUB, T.MARSH].includes(W.cover[i]), B[o.k].area || 6 * GR);
        if (!tgt) { a.state = "idle"; return; }
        if (!go(G, a, o, tgt)) return;
        a.tgt = tgt; a.state = "out"; a.carry = null; return;
      }
      if (a.state === "out" && a.arrived) { a.arrived = false; a.state = "work"; a.t = kind.mode === "roam" ? 40 + Math.random() * 30 : 50 + Math.random() * 30; a.ox = (Math.random() - 0.5) * 0.35; a.oy = (Math.random() - 0.5) * 0.35; a.x = tc(a.tgt.x) + a.ox; a.y = tc(a.tgt.y) + a.oy; }
      if (a.state === "work") {
        const gx = tc(a.tgt.x), gz = tc(a.tgt.y);
        face(a, gx, gz);
        if (kind.mode === "mine") { a.swing = 1; if (a.swingHit()) burst(gx, gz, R.heightAt(gx, gz), kind.fx, 3); }
        else if (Math.random() < 0.01) { a.x = gx + (Math.random() - 0.5) * 0.8; a.y = gz + (Math.random() - 0.5) * 0.8; }
        if (a.t <= 0) { if (go(G, a, a.tgt, o)) { a.state = "home"; a.carry = kind.carry; } }
        return;
      }
      if (a.state === "home" && a.arrived) { a.arrived = false; const c = ctr(o); popup(c.x, c.y, o.made, kind.res); a.carry = null; a.state = "rest"; a.t = 4 + Math.random() * 6; return; }
      if (a.state === "rest" && a.t <= 0) a.state = "idle";
      return;
    }
    if (kind.mode === "patrol") {
      if (a.state === "start" || a.state === "idle" || (a.state === "watch" && a.t <= 0)) {
        const tgt = pickNear(G, o, i => !G.occ[i] && W.cover[i] !== T.WATER, 8 * GR);
        if (tgt && go(G, a, tileObj(a.x, a.y), tgt)) { a.state = "walk"; } return;
      }
      if (a.state === "walk" && a.arrived) { a.arrived = false; a.state = "watch"; a.t = 15 + Math.random() * 20; a.dir += Math.random() * 3; }
      return;
    }
    // field and post workers: work at spots on or beside the building, bring the harvest in now and then
    if (a.state === "start" || a.state === "idle" || (a.state === "work" && a.t <= 0)) {
      const c = ctr(o);
      if (a.state === "work" && kind.carry && Math.random() < 0.35) popup(c.x, c.y, o.made, kind.res);
      const r = kind.mode === "field" ? o.s * TS / 2 - 0.15 : o.s * TS / 2 + 0.2;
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

  // The real workers (crew.js) as figures: where they are, what they hold, what they're doing
  const CARRY_OF = { wood: "wood", scrap: "scrap", water: "water", parts: "parts", meds: "meds", food: "food", iso: "iso" };
  R.crewVis = new Map();
  function syncCrew(G, dt) {
    const seen = new Set(), out = [];
    const lag = Math.min(0.003, G.lag || 0); // days not yet simulated: walkers are drawn that far along
    for (const a of G.crew || []) {
      seen.add(a.id);
      let p = R.crewVis.get(a.id);
      if (!p) { p = { key: "k" + a.id, role: "crew", c: WCOL[a.id % WCOL.length], phase: Math.random() * 6, swingPh: Math.random() * 6, dir: a.dir || 0, swing: 0, swingHit: () => false }; R.crewVis.set(a.id, p); }
      const W = R.W0, bsite = a.role === "build" ? a.site : null;
      const clearing = bsite && bsite.k === "clear", ruin = clearing && (W.cover[bsite.y * W.w + bsite.x] === T.RUIN_L || W.cover[bsite.y * W.w + bsite.x] === T.RUIN_D);
      const kind = a.role === "build" ? { tool: clearing ? (ruin ? "pick" : "axe") : "hammer", fx: clearing ? (ruin ? 0x9a948a : 0x8a6238) : 0xc8a070 } : KIND[a.o.k] || { tool: "wrench" };
      const mode = a.role === "build" ? "mine" : A.crewMode(a.o.k);
      const nx = (a.x + a.vx * lag) * TS, ny = (a.y + a.vy * lag) * TS;
      if (p.x != null) p.phase += Math.min(0.3, Math.hypot(nx - p.x, ny - p.y)) * 40;
      p.x = nx; p.y = ny; p.walking = !!a.pts; p.state = a.st === "work" || a.st === "build" ? "work" : "walk";
      p.tool = kind.tool;
      // the main thing in the load decides what is drawn; the count is exact
      let best = null, n = 0; for (const r in a.load) { n += a.load[r]; if (!best || a.load[r] > a.load[best]) best = r; }
      // the load goes up on their head when they set off with it; while working it waits in a pile at their feet
      p.carry = n && a.pts ? (best === "food" && kind.carry ? kind.carry : CARRY_OF[best] || "scrap") : null; p.carryN = n;
      p.pile = !a.pts && n ? (best === "food" && kind.carry ? kind.carry : CARRY_OF[best] || "scrap") : null;
      p.swing = 0;
      if (p.walking) p.dir = a.dir;
      else if (a.st === "build" && bsite) {
        const c = ctr(bsite); p.dir = Math.atan2(c.x - p.x, c.y - p.y);
        if (a.busy) p.swing = clearing ? 1 : 0.8;
        if (p.swing && p.swingHit()) burst(p.x + Math.sin(p.dir) * 0.08, p.y + Math.cos(p.dir) * 0.08, R.heightAt(p.x, p.y), kind.fx, 2);
      } else if (a.st === "work") {
        if (mode === "mine" && a.tgt >= 0) { const tx = tc(a.tgt % W.w), ty = tc((a.tgt / W.w) | 0); p.dir = Math.atan2(tx - p.x, ty - p.y); }
        else if (mode === "post") { const c = ctr(a.o); p.dir = Math.atan2(c.x - p.x, c.y - p.y); }
        if (a.busy) p.swing = mode === "mine" ? 1 : mode === "field" ? 0.6 : mode === "post" ? 0.4 : 0;
        if (p.swing && kind.fx && p.swingHit()) burst(p.x + Math.sin(p.dir) * 0.08, p.y + Math.cos(p.dir) * 0.08, R.heightAt(p.x, p.y), kind.fx, mode === "mine" ? 3 : 2);
      }
      out.push(p);
    }
    for (const id of R.crewVis.keys()) if (!seen.has(id)) R.crewVis.delete(id);
    R.drawList = R.walkers.concat(out);
    // what they made and what they put away, exactly
    for (const e of G.fx || []) {
      if (e.t === "piece") { const r = A.RES.find(q => q.id === e.r); R.popups.push({ x: e.x * TS, y: e.y * TS, text: "+1", col: r ? r.col : "#f3e2a8", t: 0, small: true }); }
      else if (e.t === "take") { const parts = Object.entries(e.load).map(([r, v]) => `-${v} ${r}`); R.popups.push({ x: e.x * TS, y: e.y * TS, text: parts.join("  "), col: "#c8b890", t: 0, small: true }); }
      else if (e.t === "drop") { const parts = Object.entries(e.load).map(([r, v]) => `+${v} ${r}`); R.popups.push({ x: e.x * TS, y: e.y * TS, text: parts.join("  "), t: 0 }); }
    }
    if (G.fx) G.fx.length = 0;
    if (R.popups.length > 80) R.popups.splice(0, R.popups.length - 80);
  }
  function drawWalkers(dt) {
    const list = R.drawList || R.walkers, n = Math.min(MAX_DRAW, list.length);
    if (!R.walkMesh) {
      const mk = (geo, mat, cap, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.castShadow = shadow; m.frustumCulled = false; R.scene.add(m); return m; };
      R.walkMesh = mk(walkGeo, walkMat, MAX_DRAW); R.legMesh = mk(headGeo, toolMat, MAX_DRAW);
      R.limbMesh = mk(legGeo, toolMat, MAX_DRAW * 2); R.armMesh = mk(armGeo, walkMat, MAX_DRAW * 2);
      R.toolMesh = {}; for (const k in TOOLS) R.toolMesh[k] = mk(TOOLS[k], toolMat, MAX_DRAW);
      R.carryMesh = {}; for (const k in CARRY) R.carryMesh[k] = mk(CARRY[k], toolMat, MAX_DRAW * 4);
      R.partMesh = mk(partGeo, partMat, 260, false);
    }
    const m = new M4(), base = new M4(), j = new M4(), rx = new M4(), q = new Q(), up = new V3(0, 1, 0), tc = {}, cc = {}, sc = new V3(PS, PS, PS);
    for (const k in TOOLS) tc[k] = 0; for (const k in CARRY) cc[k] = 0;
    let k = 0, l = 0;
    const limb = (mesh, idx, x, y, ang, side) => { j.copy(base).multiply(m.makeTranslation(x, y, 0)).multiply(rx.makeRotationX(ang)); mesh.setMatrixAt(idx, j); if (side !== undefined && mesh === R.armMesh) mesh.setColorAt(idx, side); return j; };
    for (const a of list) {
      if (k >= n) break;
      if (!a.walking && (a.state === "rest" || a.state === "x")) continue; // indoors
      if (a.role === "commute" && a.state === "stay") continue;
      const gy = R.heightAt(a.x, a.y), wk = a.walking ? 1 : 0, ph = a.phase || 0;
      const bob = wk ? Math.abs(Math.cos(ph)) * 0.012 : Math.sin(R.t * 1.6 + a.x * 9) * 0.002;
      // pose: legs and arms swing opposite when walking; a worker's arms follow the tool; a load is held up overhead
      const step = wk ? Math.sin(ph) * 0.6 : 0;
      let armL = wk ? -step * 0.8 : Math.sin(R.t * 1.1 + a.y * 7) * 0.05, armR = wk ? step * 0.8 : -armL, lean = wk ? 0.08 : 0;
      const tool = a.carry ? null : a.tool;
      if (a.carry) { armL = armR = -2.75; lean = 0.03; }
      else if (a.swing && !wk) {
        const u = ((a.swingPh || 0) % (Math.PI * 2)) / (Math.PI * 2), raise = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3;
        armR = -0.35 - 2.5 * raise * a.swing; armL = tool === "wrench" || tool === "hammer" ? -0.4 : armR; lean = 0.12 * raise * a.swing;
      } else if (tool === "rifle" || tool === "rod") { armR = -0.9; armL = -0.6; }
      else if (tool && wk) armR = -0.5; // tool over the shoulder
      q.setFromAxisAngle(up, a.dir || 0);
      base.compose(new V3(a.x, gy + bob, a.y), q, sc);
      // body and head lean forward a little from the hips
      const body = new M4().copy(base).multiply(m.makeTranslation(0, HIP, 0)).multiply(rx.makeRotationX(lean)).multiply(new M4().makeTranslation(0, -HIP, 0));
      R.walkMesh.setMatrixAt(k, body); R.walkMesh.setColorAt(k, a.c); R.legMesh.setMatrixAt(k, body);
      limb(R.limbMesh, l, -0.032, HIP, step); limb(R.limbMesh, l + 1, 0.032, HIP, -step);
      const save = base.clone(); base.copy(body);
      limb(R.armMesh, l, -0.085, SHO - 0.02, armL, a.c);
      const hand = limb(R.armMesh, l + 1, 0.085, SHO - 0.02, armR, a.c).clone();
      base.copy(save); l += 2; k++;
      // tool in the right hand, at right angles to the arm (pointing ahead when the arm hangs down)
      if (tool && TOOLS[tool]) {
        hand.multiply(m.makeTranslation(0, -ARM - 0.015, 0)).multiply(rx.makeRotationX(tool === "rod" ? 2.2 : tool === "rifle" ? 1.2 : Math.PI / 2)).multiply(m.makeScale(0.67, 0.67, 0.67));
        R.toolMesh[tool].setMatrixAt(tc[tool]++, hand);
      }
      // the load, one piece on top of another: what they carry is what they made
      if (a.pile && CARRY[a.pile]) for (let c = 0; c < Math.min(4, a.carryN || 1); c++) {
        j.copy(base).multiply(m.makeTranslation(0.09 + (c % 2) * 0.05, 0.02 + Math.floor(c / 2) * 0.04, -0.06)).multiply(rx.makeRotationY(1.2 + c * 0.5)).multiply(m.makeScale(0.6, 0.6, 0.6));
        R.carryMesh[a.pile].setMatrixAt(cc[a.pile]++, j);
      }
      if (a.carry && CARRY[a.carry]) for (let c = 0; c < Math.min(4, a.carryN || 1); c++) {
        j.copy(body).multiply(m.makeTranslation((c % 2 - 0.5) * 0.02, SHO + 0.17 + c * 0.055, 0.02)).multiply(rx.makeRotationY(c * 0.7)).multiply(m.makeScale(0.7, 0.7, 0.7));
        R.carryMesh[a.carry].setMatrixAt(cc[a.carry]++, j);
      }
    }
    for (const mesh of [R.walkMesh, R.legMesh]) { mesh.count = k; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    for (const mesh of [R.limbMesh, R.armMesh]) { mesh.count = l; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    for (const t in tc) { R.toolMesh[t].count = tc[t]; R.toolMesh[t].instanceMatrix.needsUpdate = true; }
    for (const t in cc) { R.carryMesh[t].count = cc[t]; R.carryMesh[t].instanceMatrix.needsUpdate = true; }
    // flying chips, dust and sparks
    let pj = 0; const col2 = new THREE.Color();
    R.parts = R.parts.filter(p => (p.t += dt) < 0.7);
    for (const p of R.parts) {
      p.vy -= 5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = 1 - p.t / 0.7;
      m.compose(new V3(p.x, p.y, p.z), q.identity(), new V3(s, s, s));
      R.partMesh.setMatrixAt(pj, m); R.partMesh.setColorAt(pj, col2.set(p.c)); pj++;
    }
    R.partMesh.count = pj; R.partMesh.instanceMatrix.needsUpdate = true; if (R.partMesh.instanceColor) R.partMesh.instanceColor.needsUpdate = true;
  }
  // advance tool swings; a "hit" is the moment the tool comes down
  function swingAll(dt, G) {
    const list = R.drawList || R.walkers;
    if (!G.speed) { for (const a of list) a.swingHit = () => false; return; }
    for (const a of list) {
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
  const SMOKE = { house: [[0.72, 0.95, 0.36, 0.7]], shack: [[0.25, 0.8, 0.3, 0.6]], generator: [[0.3, 1.17, 0.45, 1.2]], workshop: [[1.6, 1.5, 0.4, 1]], reactor: [[2.3, 1.7, 2.25, 2.4]], hall: [[1.55, 0.25, 1.75, 0.7]] };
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
  // A building's model matrix: models are authored with their front facing +z; rot turns them in quarter turns about the plot centre
  // f scales a model authored for a footprint of b.u old tiles to the footprint it really has
  const bm = (out, x, y, s, rot, hi, sy = 1, f = 1) => out.makeTranslation(x + s / 2, hi, y + s / 2).multiply(R3.makeRotationY((rot || 0) * Math.PI / 2)).multiply(S3.makeScale(f, sy * f, f)).multiply(T3.makeTranslation(-s / f / 2, 0, -s / f / 2));
  const fOf = (k, s) => s * TS / ((B[k] && B[k].u) || 1);
  R.fOf = fOf;
  const R3 = new M4(), S3 = new M4(), T3 = new M4();
  // a point given in model space (px, pz), turned with the building, in world tiles
  // (o is in game tiles; px, pz and the result are in world units)
  const turnPt = (o, px, pz) => { const f = o.k ? fOf(o.k, o.s) : 1; px *= f; pz *= f; const S = o.s * TS, a = (o.rot || 0) * Math.PI / 2, dx = px - S / 2, dz = pz - S / 2, c = Math.cos(a), sn = Math.sin(a); return [o.x * TS + S / 2 + dx * c + dz * sn, o.y * TS + S / 2 - dx * sn + dz * c]; };
  R.turnPt = turnPt;
  // ---------- shore works: pipes, jetties and boats that reach from a building into the water ----------
  const SHORE = { pump: "pipe", waterworks: "pipe2", wclean: "outfall", fisher: "jetty" };
  const SG = {
    pipe: merge([["c", 0x8a4e2c, 0, 0, 0, 1, 1, 1]]),            // unit pipe along +y, 1 across
    flange: merge([["c", 0x3a332c, 0, -0.5, 0, 1, 1, 1]]),        // centred on its point
    pulse: merge([["c", 0x6f8c94, 0, -0.5, 0, 1, 1, 1]]),
    post: merge([["b", 0x4f3e2c, 0, 0, 0, 1, 1, 1]]),
    plank: merge([["b", C.woodL, 0, 0, 0, 1, 1, 1]]),
    cage: merge([["c", 0x2e2a25, 0, 0, 0, 1, 0.12, 1], ["c", 0x2e2a25, 0, 0.88, 0, 1, 0.12, 1], ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => ["b", 0x3a352e, Math.cos(k * 0.785) * 0.47, 0, Math.sin(k * 0.785) * 0.47, 0.1, 1, 0.1])]),
    buoy: merge([["s", 0xd9682b, 0, -0.45, 0, 1, 0.9, 1], ["c", C.white, 0, 0.05, 0, 0.92, 0.14, 0.92], ["c", 0x2a2520, 0, 0.3, 0, 0.12, 0.5, 0.12]]),
    ripple: new THREE.TorusGeometry(0.5, 0.035, 5, 28).rotateX(Math.PI / 2),
    drop: merge([["s", 0xa8d4de, 0, -0.5, 0, 1, 1, 1]]),
    boat: merge([["b", 0x5e4430, 0, 0, 0, 0.34, 0.035, 0.12], ["b", C.wood, 0, 0.02, 0.06, 0.34, 0.06, 0.016], ["b", C.wood, 0, 0.02, -0.06, 0.34, 0.06, 0.016],
      ["b", C.wood, 0.17, 0.02, 0, 0.016, 0.06, 0.12], ["r", C.wood, -0.2, 0.0, 0, 0.12, 0.08, 0.07, Math.PI / 2], ["b", C.woodL, 0.02, 0.05, 0, 0.05, 0.012, 0.12],
      ["c", 0x8a6a46, 0.04, 0.07, 0.07, 0.012, 0.28, 0.012, 0, 0.3, 1.3], ["c", 0x8a6a46, 0.04, 0.07, -0.07, 0.012, 0.28, 0.012, 0, -0.3, 1.3]]),
    line: merge([["c", 0xd8d0c0, 0, 0, 0, 1, 1, 1]]),
  };
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xd4e8ee, transparent: true, opacity: 0.5, depthWrite: false });
  const shoreCache = new WeakMap();
  const V = (x, y, z) => new V3(x, y, z), UPV = new V3(0, 1, 0), sq = new Q(), sv = new V3(), sm = new M4();
  // water surface over a game tile, from the corners the water touches
  const wlAt = (gx, gy) => { let s = 0, n = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = R.wl[Math.min(R.fh - 1, gy + dy) * R.fw + Math.min(R.fw - 1, gx + dx)]; if (v === v) { s += v; n++; } } return n ? s / n : R.heightAt((gx + 0.5) * TS, (gy + 0.5) * TS); };
  // the nearest water to a building (game tiles), preferring open water to a thin edge; skip: tiles to stay away from
  function findWater(o, skip) {
    const W = R.W0, cx = o.x + o.s / 2, cy = o.y + o.s / 2, isW = (x, y) => x >= 0 && y >= 0 && x < W.w && y < W.h && W.cover[y * W.w + x] === T.WATER;
    let best = null, bd = 1e9;
    for (let y = Math.floor(o.y - 7); y < o.y + o.s + 7; y++) for (let x = Math.floor(o.x - 7); x < o.x + o.s + 7; x++) {
      if (!isW(x, y) || (skip && Math.hypot(x - skip.x, y - skip.y) < 3.5)) continue;
      let wn = 0; for (const [dx, dy] of N8) if (isW(x + dx, y + dy)) wn++;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - wn * 0.22;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  }
  // a course from the building's edge to a water tile: points along the ground, the shore, then out over the water
  function course(o, wt, reach) {
    const cx = o.x + o.s / 2, cy = o.y + o.s / 2, W = R.W0;
    let dx = wt.x + 0.5 - cx, dy = wt.y + 0.5 - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const t0 = (o.s / 2) / Math.max(Math.abs(dx), Math.abs(dy)) - 0.05;
    const pts = []; let shore = -1;
    for (let t = t0; t < L + reach; t += 0.5) {
      const gx = cx + dx * t, gy = cy + dy * t, tx = Math.floor(gx), ty = Math.floor(gy);
      const wet = tx >= 0 && ty >= 0 && tx < W.w && ty < W.h && W.cover[ty * W.w + tx] === T.WATER;
      if (wet && shore < 0) shore = pts.length;
      if (!wet && shore >= 0 && t > L) break; // reached the far bank
      pts.push({ x: gx * TS, z: gy * TS, g: R.heightAt(gx * TS, gy * TS), wet, wl: wet ? wlAt(tx, ty) : null });
    }
    if (shore < 0) shore = pts.length - 1;
    return { pts, shore, dir: [dx, dy] };
  }
  function shoreInfo(o) {
    let c = shoreCache.get(o);
    if (c && c.py === o.py) return c;
    const kind = SHORE[o.k], wt = findWater(o);
    c = { py: o.py, kind, runs: [] };
    if (wt) {
      const hi = o.py.hi;
      const run = (wt2, reach, r, lift) => {
        const cs = course(o, wt2, reach); if (cs.pts.length < 2) return null;
        // the pipe rests on short supports a little above the ground, and runs level out over the water
        const bank = cs.pts[Math.max(0, cs.shore - 1)].g;
        const path = cs.pts.map((p, i) => V(p.x, i === 0 ? hi + lift : p.wet ? Math.max(bank, p.wl) + lift : p.g + lift, p.z));
        const end = cs.pts[cs.pts.length - 1];
        return { path, wl: end.wl ?? end.g, bed: end.g, r, dir: cs.dir, shore: cs.shore, pts: cs.pts };
      };
      if (kind === "pipe") c.runs.push(run(wt, 1.5, 0.028, 0.05));
      if (kind === "pipe2") { c.runs.push(run(wt, 2, 0.032, 0.06)); }
      if (kind === "outfall") { c.runs.push(run(wt, 1.5, 0.026, 0.06)); const w2 = findWater(o, wt); if (w2) { const r2 = run(w2, 0.6, 0.026, 0.09); if (r2) { r2.out = true; c.runs.push(r2); } } }
      if (kind === "jetty") c.runs.push(run(wt, 3, 0, 0.04));
      c.runs = c.runs.filter(Boolean);
    }
    shoreCache.set(o, c);
    return c;
  }
  const pipeSeg = (key, geo, a, b, r, mat = MAT.body) => { sv.subVectors(b, a); const len = sv.length(); if (len < 1e-4) return; sq.setFromUnitVectors(UPV, sv.normalize()); sm.compose(a, sq, V(r * 2, len, r * 2)); add(key, geo, mat, sm); };
  const put = (key, geo, p, sx, sy, sz, rot = 0, mat = MAT.body, tilt = 0) => { sq.setFromEuler(new THREE.Euler(tilt, rot, 0)); sm.compose(p, sq, V(sx, sy, sz)); add(key, geo, mat, sm, mat === MAT.body); };
  // a point a fraction u of the way along a path
  const along = (path, u) => { let tot = 0; const L = []; for (let i = 1; i < path.length; i++) { const d = path[i].distanceTo(path[i - 1]); L.push(d); tot += d; } let t = u * tot; for (let i = 0; i < L.length; i++) { if (t <= L[i]) return path[i].clone().lerp(path[i + 1], L[i] ? t / L[i] : 0); t -= L[i]; } return path[path.length - 1].clone(); };
  function drawShore(o) {
    const c = shoreInfo(o), on = o.eff > 0, t = R.t, sp = 0.6 + (o.eff || 0) * 0.9;
    for (const ru of c.runs) {
      const P = ru.path, n = P.length, last = P[n - 1];
      if (c.kind === "jetty") {
        // boards on posts from the hut out over the water, a boat tied at the end and a line in the water
        const [dx, dz] = ru.dir, px = -dz, pz = dx, deck = Math.max(...ru.pts.map(p => p.wet ? p.wl : p.g)) + 0.04;
        const a = V(P[0].x, deck, P[0].z), b = V(last.x, deck, last.z), len = a.distanceTo(b), yaw = Math.atan2(-dz, dx);
        for (let s = 0; s < len; s += 0.035) { const p = a.clone().lerp(b, s / len); put("jt.pl", SG.plank, p, 0.028, 0.012, 0.13, yaw + Math.PI / 2 + Math.PI / 2, MAT.body); }
        for (let s = 0.02; s < len; s += 0.14) for (const side of [-1, 1]) { const p = a.clone().lerp(b, s / len); const g = R.heightAt(p.x + px * side * 0.06, p.z + pz * side * 0.06); put("jt.po", SG.post, V(p.x + px * side * 0.065, g - 0.05, p.z + pz * side * 0.065), 0.018, deck - g + 0.07, 0.018); }
        const wl = ru.wl, bob = Math.sin(t * 1.3 + o.id) * 0.008;
        put("jt.boat", SG.boat, V(last.x + px * 0.13, wl - 0.012 + bob, last.z + pz * 0.13), 1, 1, 1, yaw + Math.sin(t * 0.7 + o.id) * 0.08, MAT.body, Math.sin(t * 1.1 + o.id) * 0.04);
        pipeSeg("jt.rope", SG.line, V(last.x + px * 0.05, deck, last.z + pz * 0.05), V(last.x + px * 0.1, wl + 0.03 + bob, last.z + pz * 0.1), 0.003);
        if (on) { // a float on the line, bobbing as the fish bite, with rings spreading round it
          const fp = V(last.x + dx * 0.2, wl + 0.004 + Math.max(0, Math.sin(t * 3 + o.id)) * -0.01, last.z + dz * 0.2);
          pipeSeg("jt.line", SG.line, V(last.x + dx * 0.04, deck + 0.22, last.z + dz * 0.04), fp, 0.002);
          put("jt.float", SG.buoy, fp, 0.025, 0.025, 0.025);
          for (let k = 0; k < 2; k++) { const u = (t * 0.5 + k / 2) % 1; put("rip", SG.ripple, V(fp.x, wl + 0.006, fp.z), 0.04 + u * 0.22, 1, 0.04 + u * 0.22, 0, rippleMat); }
        }
        continue;
      }
      // the pipe: lengths with flanges at the joints, supports to the ground or the river bed
      for (let i = 1; i < n; i++) pipeSeg(o.k + ".pipe", SG.pipe, P[i - 1], P[i], ru.r);
      for (let i = 1; i < n - 1; i += 2) put("pp.fl", SG.flange, P[i], ru.r * 2.7, ru.r * 1.1, ru.r * 2.7);
      for (let i = 1; i < n; i += 2) { const g = ru.pts[i].g; if (P[i].y - g > 0.015) put("pp.po", SG.post, V(P[i].x, g - 0.03, P[i].z), 0.016, P[i].y - g + 0.03 - ru.r, 0.016); }
      if (ru.out) {
        // the outfall: clean water pours from the pipe end back into the river
        const [dx, dz] = ru.dir, lip = V(last.x + dx * ru.r, last.y, last.z + dz * ru.r);
        put("pp.fl", SG.flange, last, ru.r * 2.7, ru.r * 1.1, ru.r * 2.7);
        if (on) {
          const fall = Math.max(0.03, lip.y - ru.wl);
          for (let k = 0; k < 9; k++) { const u = (t * 1.6 + k / 9) % 1, tt = u * Math.sqrt(fall / 2.2); put("pp.drop", SG.drop, V(lip.x + dx * tt * 0.3, lip.y - 2.2 * tt * tt * 0 - fall * u * u, lip.z + dz * tt * 0.3), 0.018, 0.03, 0.018); }
          const sp2 = V(lip.x + dx * 0.05, ru.wl + 0.005, lip.z + dz * 0.05);
          for (let k = 0; k < 3; k++) { const u = (t * 0.9 + k / 3) % 1; put("rip", SG.ripple, sp2, 0.05 + u * 0.3, 1, 0.05 + u * 0.3, 0, rippleMat); }
        }
        continue;
      }
      // the intake: the pipe turns down into the water to a strainer cage, marked by a buoy
      const deep = V(last.x, Math.max(ru.bed + 0.02, ru.wl - 0.14), last.z);
      pipeSeg(o.k + ".pipe", SG.pipe, last, deep, ru.r);
      put("pp.fl", SG.flange, last, ru.r * 2.7, ru.r * 1.1, ru.r * 2.7);
      put("pp.cage", SG.cage, V(deep.x, deep.y - ru.r * 2, deep.z), ru.r * 3.4, ru.r * 3.4, ru.r * 3.4);
      const [dx, dz] = ru.dir, bob = Math.sin(t * 1.7 + o.id) * 0.006;
      put("pp.buoy", SG.buoy, V(last.x + dx * 0.09, ru.wl + bob, last.z + dz * 0.09), 0.045, 0.045, 0.045, 0, MAT.body, Math.sin(t * 1.3 + o.id) * 0.15);
      if (on) {
        // water drawn up: bulges run along the pipe towards the building, rings gather round the intake
        const rev = [...P].reverse(); rev.unshift(deep);
        const np = Math.max(2, Math.round(n / 3));
        for (let k = 0; k < np; k++) { const u = (t * sp * 0.35 + k / np) % 1; put("pp.pulse", SG.pulse, along(rev, u), ru.r * 2.5, ru.r * 1.6, ru.r * 2.5); }
        for (let k = 0; k < 3; k++) { const u = 1 - (t * 0.7 * sp + k / 3) % 1; put("rip", SG.ripple, V(last.x, ru.wl + 0.006, last.z), 0.05 + u * 0.32, 1, 0.05 + u * 0.32, 0, rippleMat); }
      }
    }
  }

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
      const X = o.x * TS, Z = o.y * TS, S = o.s * TS, wall = o.k === "wall";
      const ft = oldStage && o.old ? o.old : o, MX = ft.x * TS, MZ = ft.y * TS, MS = ft.s * TS, f = MS / ((B[k] && B[k].u) || 1);
      tmp.compose(new V3(X, lo - 0.15, Z), tq.identity(), new V3(S, hi - lo + 0.17, S));
      add("found", R.model("found").body, MAT.body, tmp, false);
      tmp.compose(new V3(X + S / 2, hi + 0.012, Z + S / 2), tq.identity(), new V3(S + 0.3, 1, S + 0.3));
      if (!wall) add("ao", aoGeo, aoMat, tmp, false);
      const sy = built >= 1 || oldStage ? 1 : o.upFrom ? Math.max(0.04, (built - 0.5) * 2) : Math.max(0.04, built);
      if (wall) tmp.makeTranslation(X + S / 2, hi, Z + S / 2).multiply(S3.makeScale(0.7, sy, 0.7)).multiply(T3.makeTranslation(-0.5, 0, -0.5));
      else bm(tmp, MX, MZ, MS, o.rot, hi, 1, f);
      if (built >= 1 || oldStage || wall) add(k + ".b", mdl.body, MAT.body, tmp);
      else { const n = stageOf(o.upFrom ? (built - 0.5) * 2 : built); add(k + ".s" + n, R.stageGeo(k, n), MAT.body, tmp); } // half built, from the ground up
      // materials brought to the site and not yet used, in piles at its corner
      if (built < 1 && o.need && !wall) {
        let slot = 0;
        for (const r in o.need) {
          const left = ((o.got || {})[r] || 0) - built * o.need[r];
          const n = Math.min(6, Math.ceil(left / Math.max(1, o.need[r] / 6) - 0.01));
          for (let i = 0; i < n && CARRY[r]; i++, slot++) {
            const px = X + 0.12 + (slot % 4) * 0.11, pz = Z + S - 0.12 - Math.floor(slot / 4) * 0.12;
            tmp.compose(new V3(px, hi + 0.01 + (i % 2) * 0.03, pz), tq.setFromAxisAngle(AX.y, slot * 1.3), new V3(0.7, 0.7, 0.7));
            add("pile." + r, CARRY[r], toolMat, tmp, false);
          }
        }
      }
      if (oldStage) add(k + ".g", mdl.glow, MAT.glow, tmp, false);
      if (built >= 1) {
        for (const p of SMOKE[o.k] || []) if (B[o.k].house || o.eff > 0) { const [wx, wz] = turnPt(o, p[0], p[2]); smokeFrom(wx, hi + p[1] * f, wz, (p[3] || 1) * Math.sqrt(f), o.id); }
        add(o.k + ".g", mdl.glow, MAT.glow, tmp, false);
        if (SHORE[o.k] && R.wl) drawShore(o);
        mdl.anim.forEach((a, j) => {
          const on = o.eff > 0 || o.k === "windmill" || a.swing;
          const ang = a.swing ? Math.sin(R.t * a.speed + o.id) * 1.6 : a.rock ? (on ? Math.sin(R.t * a.speed + o.id) * a.rock : 0) : (on ? R.t * a.speed + o.id : o.id);
          const m = bm(new M4(), X, Z, S, o.rot, hi, 1, f).multiply(new M4().makeTranslation(a.pivot[0], a.pivot[1], a.pivot[2])).multiply(new M4().makeRotationAxis(AX[a.axis], ang));
          add(o.k + ".a" + j, a.geom, MAT.body, m);
        });
        if (o.k === "wall") for (const [dx, dy, r] of [[1, 0, 0], [0, 1, -Math.PI / 2], [-1, 0, Math.PI], [0, -1, Math.PI / 2]]) {
          const n = A.bldAt(G, o.x + dx, o.y + dy);
          if (n && n.k === "wall") { tmp.compose(new V3(X + S / 2, hi, Z + S / 2), tq.setFromAxisAngle(AX.y, r), new V3(S * 1.02, 0.8, 1)); add("wallseg", R.model("wallseg").body, MAT.body, tmp); }
        }
      } else {
        const ht = Math.max((HEIGHT[o.k] || 1) * fOf(o.k, o.s), o.upFrom && o.old ? (HEIGHT[o.upFrom] || 1) * fOf(o.upFrom, o.old.s) : 0);
        tmp.compose(new V3(X, hi, Z), tq.identity(), new V3(S, (wall ? 0.5 : ht) * Math.min(1, built + 0.35), S));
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
      const y = (hub.py || plotY(hub.x, hub.y, hub.s)).hi + fp[1] * fOf(hub.k, hub.s);
      const [fx, fz] = turnPt(hub, fp[0], fp[2]);
      if (!R.flame) {
        R.flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6).translate(0, 0.17, 0), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
        R.flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6).translate(0, 0.11, 0), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
        R.scene.add(R.flame, R.flame2);
      }
      const f = 1 + Math.sin(R.t * 11) * 0.12 + Math.sin(R.t * 17) * 0.08;
      R.flame.position.set(fx, y + 0.04, fz); R.flame.scale.set(fp[3], f * fp[3], fp[3]);
      R.flame2.position.copy(R.flame.position); R.flame2.scale.set(fp[3], f * 1.1 * fp[3], fp[3]);
      if (R.t % 0.25 < R.lastDt) smokeFrom(fx, y + 0.35 * fp[3], fz, 0.8, hub.id, true);
      R.fire.position.set(fx, y + 0.6, fz);
      R.fire.intensity = (0.6 + R.dark * 3) * f;
      R.flame.visible = R.flame2.visible = true;
    }
  }

  // ---------- placement ghost, selection, work radius ----------
  const footMat = new THREE.MeshBasicMaterial({ color: 0xb6f07a, transparent: true, opacity: 0.4, depthWrite: false, fog: false });
  const footBad = new THREE.MeshBasicMaterial({ color: 0xe0503a, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
  const footGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const arrowGeo = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0.28); sh.lineTo(0.22, 0); sh.lineTo(0.08, 0); sh.lineTo(0.08, -0.18); sh.lineTo(-0.08, -0.18); sh.lineTo(-0.08, 0); sh.lineTo(-0.22, 0); sh.closePath(); return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).rotateY(Math.PI); })();
  function drawPlacement(G, ui) {
    if (!R.foot) { R.foot = new THREE.Group(); R.scene.add(R.foot); }
    const grp = R.foot;
    while (grp.children.length) grp.remove(grp.children[0]);
    if (!ui.place || ui.hx == null) return;
    const k = ui.place, b = B[k], tiles = ui.line || [{ x: ui.hx, y: ui.hy }];
    for (const p of tiles.slice(0, 200)) {
      const why = A.canPlace(G, k, p.x, p.y), s = b.size, { hi } = plotY(p.x, p.y, s);
      const q = new THREE.Mesh(footGeo, why ? footBad : footMat); q.position.set(p.x * TS, hi + 0.04, p.y * TS); q.scale.set(s * TS, 1, s * TS); q.renderOrder = 3; grp.add(q);
      if (!b.tool && k !== "road" && k !== "wall" && tiles.length < 40) {
        const mdl = R.model(k);
        const g = new THREE.Mesh(mdl.body, MAT.ghost); g.matrixAutoUpdate = false; bm(g.matrix, p.x * TS, p.y * TS, s * TS, ui.rot, hi, 1, fOf(k, s)); grp.add(g);
        if (mdl.glow) { const gg = new THREE.Mesh(mdl.glow, MAT.ghostGlow); gg.matrixAutoUpdate = false; gg.matrix.copy(g.matrix); grp.add(gg); }
        mdl.anim.forEach(a => { const am = new THREE.Mesh(a.geom, MAT.ghost); am.matrixAutoUpdate = false; am.matrix.copy(g.matrix).multiply(new M4().makeTranslation(...a.pivot)); grp.add(am); });
        // an arrow on the ground shows which way the front faces
        const [ax, az] = turnPt({ x: p.x, y: p.y, s, rot: ui.rot }, s * TS / 2, s * TS + 0.35);
        const ar = new THREE.Mesh(arrowGeo, footMat); ar.position.set(ax, hi + 0.05, az); ar.rotation.y = (ui.rot || 0) * Math.PI / 2; ar.renderOrder = 3; grp.add(ar);
      }
    }
  }
  function drawSelection(G, ui) {
    const o = ui.sel;
    const area = ui.place ? B[ui.place].area : o && B[o.k].area;
    const ctr = ui.place ? (ui.hx != null ? { x: (ui.hx + B[ui.place].size / 2) * TS, y: (ui.hy + B[ui.place].size / 2) * TS } : null) : o ? { x: (o.x + o.s / 2) * TS, y: (o.y + o.s / 2) * TS } : null;
    const key = area && ctr ? area + ":" + ctr.x + ":" + ctr.y : "";
    if (key !== R.ringKey) {
      R.ringKey = key;
      if (R.ring) { R.scene.remove(R.ring); R.ring.geometry.dispose(); R.ring = null; }
      if (key) {
        const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, x = ctr.x + Math.cos(a) * area * TS, y = ctr.y + Math.sin(a) * area * TS; pts.push(new V3(x, R.heightAt(x, y) + 0.08, y)); }
        R.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf0c878, fog: false }));
        R.scene.add(R.ring);
      }
    }
    if (!R.selBox) { R.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)), new THREE.LineBasicMaterial({ color: 0xf3d08a, fog: false })); R.scene.add(R.selBox); }
    R.selBox.visible = !!o;
    if (o) { const { hi, lo } = o.py || plotY(o.x, o.y, o.s); R.selBox.position.set(o.x * TS - 0.05, lo - 0.1, o.y * TS - 0.05); R.selBox.scale.set(o.s * TS + 0.1, hi - lo + (o.k === "wall" ? 0.6 : (HEIGHT[o.k] || 1) * fOf(o.k, o.s)) + 0.2, o.s * TS + 0.1); }
  }

  // ---------- 2D overlay: labels and rain ----------
  function overlay2d(G) {
    const g = R.og, dpr = R.dpr, W = R.W0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, R.ov.width, R.ov.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (R.cam.z < 1.9 && W.places) {
      g.font = "600 14px 'Barlow Condensed', sans-serif"; g.textAlign = "center";
      for (const p of W.places) {
        const q = R.toScreen(p.x * TS, p.y * TS, 1.5);
        if (q.behind || q.x < -60 || q.y < -20 || q.x > R.W + 60 || q.y > R.H + 20) continue;
        const t = p.n.toUpperCase();
        g.fillStyle = "rgba(10,8,6,0.75)"; g.fillText(t, q.x + 1, q.y + 1);
        g.fillStyle = "rgba(245,230,195,0.92)"; g.fillText(t, q.x, q.y);
      }
    }
    if (G && R.popups.length) {
      g.font = "700 15px 'Barlow Condensed', sans-serif"; g.textAlign = "center";
      R.popups = R.popups.filter(p => (p.t += R.lastDt) < (p.small ? 1.4 : 2.6));
      const near = R.cam.z > 3;
      for (const p of R.popups) {
        if (p.small && !near) continue;
        const life = p.small ? 1.4 : 2.6, q = R.toScreen(p.x, p.y, p.small ? 0.3 + p.t * 0.35 : 1.2 + p.t * 0.5);
        if (q.behind) continue;
        g.font = p.small ? "700 12px 'Barlow Condensed', sans-serif" : "700 15px 'Barlow Condensed', sans-serif";
        g.globalAlpha = Math.min(1, (life - p.t) * 1.5);
        g.fillStyle = "rgba(10,8,6,0.8)"; g.fillText(p.text, q.x + 1, q.y + 1);
        g.fillStyle = p.col || "#f3e2a8"; g.fillText(p.text, q.x, q.y);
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
    R.t += dt; R.lastDt = dt; windU.uTime.value = R.t; lod();
    if (R.waterU) R.waterU.uTime.value = R.t % 1000;
    R.stepWater(dt, G);
    if (G) { clearJobs(G); R.flushDirty(G); if (G.radDirty) { G.radDirty = false; R.radVer = (R.radVer || 0) + 1; } }
    else if (R.texDirty) { R.tex.needsUpdate = true; R.texDirty = false; }
    R.paintOverlay(G, ui.radMode);
    placeCamera();
    lighting(G);
    if (G) {
      flattenNew(G); drawBuildings(G);
      updateWalkers(G, dt); syncCrew(G, dt); swingAll(dt, G); drawWalkers(G.speed ? dt : 0);
      drawPlacement(G, ui); drawSelection(G, ui);
    } else {
      for (const k in pools) pools[k].mesh.count = 0;
      if (R.walkMesh) { R.walkMesh.count = 0; R.legMesh.count = 0; R.limbMesh.count = 0; R.armMesh.count = 0; for (const k in R.toolMesh) R.toolMesh[k].count = 0; for (const k in R.carryMesh) R.carryMesh[k].count = 0; R.partMesh.count = 0; }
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
    const hs = B.hub.size, { hi } = plotY(p.x, p.y, hs);
    R.pickG.position.set(p.x * TS, hi, p.y * TS);
    const key = p.x + "," + p.y;
    if (R.pickKey !== key) {
      R.pickKey = key;
      const r = A.TIERS[0].radius, pts = [];
      for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, x = (p.x + hs / 2 + Math.cos(a) * r) * TS, y = (p.y + hs / 2 + Math.sin(a) * r) * TS; pts.push(new V3(x, R.heightAt(x, y) + 0.1, y)); }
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
    const s = b.u || b.size, ht = HEIGHT[k] || 1;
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
      const hs = Math.max(-0.35, Math.min(0.35, (-(e(x + GR, y) - e(x - GR, y)) - (e(x, y + GR) - e(x, y - GR))) * k * 2.2));
      const col = A.TERRAIN[W.cover[i]].col, m = 1 + hs;
      let r = col[0] * m, gg = col[1] * m, bb = col[2] * m;
      if (W.road[i]) r = gg = bb = 60;
      const rv = W.rad[i] / 255; if (rv > 0.12) { r = r * (1 - rv * 0.6) + 190 * rv * 0.6; gg = gg * (1 - rv * 0.6) + 230 * rv * 0.6; bb = bb * (1 - rv * 0.6) + 60 * rv * 0.6; }
      im.data.set([r, gg, bb, 255], i * 4);
    }
    const t = document.createElement("canvas"); t.width = w; t.height = h; t.getContext("2d").putImageData(im, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, size, size);
    return c;
  };
})();
