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
  // Height of a model, for scaffolds
  const HEIGHT = { rain: 0.85, purifier: 1.0, hunter: 0.75, scrubber: 0.8, well: 0.95, condenser: 1.05, waterworks: 0.8, archive: 1.3, lab: 1.5, hub: 0.7, hall: 1.35, townhall: 2.15, cityhall: 2.4, tent: 0.55, shack: 0.8, house: 0.95, tower: 4.3, flats: 1.95, hospital: 1.5, capitol: 2.7, reactor: 2.1, windmill: 2.4, watch: 1.85, scav: 1.1, depot: 1.15, barracks: 1.2, school: 1.55, workshop: 1.1, generator: 1.2, farm: 1.35 };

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
  const SUB = gfx === "high" ? 3 : 2;   // ground mesh vertices along each tile edge
  const RPX = gfx === "high" ? 16 : 12; // road canvas pixels per tile
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  R.setWorld = W => {
    R.clearWorld();
    R.W0 = W;
    const { w, h } = W, N = w * h, isW = i => W.cover[i] === T.WATER;
    R.splat = !!R.renderer.capabilities.isWebGL2;
    // heights in tile units: the real elevation, exaggerated, plus rolling hills that rise away from water
    const relief = Math.max(1, (W.emax - W.emin) / (W.tile || 50));
    const exag = Math.min(3, Math.max(0.8, 7 / relief));
    const bfs = (seed, pass) => { const d = new Float32Array(N).fill(1e9), q = [];
      for (let i = 0; i < N; i++) if (seed(i)) { d[i] = 0; q.push(i); }
      for (let qi = 0; qi < q.length; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (d[j] <= d[i] + 1 || !pass(j)) continue; d[j] = d[i] + 1; q.push(j); } }
      return d; };
    const toWater = bfs(isW, () => true), toLand = bfs(i => !isW(i), isW);
    R.toWater = toWater;
    const fbm = (x, y) => { let v = 0, a = 1, f = 1 / 38, n = 0; for (let o = 0; o < 4; o++) { v += vn1(x, y, f, 600 + o) * a; n += a; a *= 0.45; f *= 2.1; } return v / n; };
    let th = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = i % w, y = (i / w) | 0, dry = toWater[i] > 1e8;
      const land = Math.min(1, Math.max(0, (toWater[i] - 1) / 7)), lf = land * land * (3 - 2 * land);
      th[i] = W.elev[i] / 255 * relief * exag + Math.max(0, fbm(x, y) - 0.33) * 7 * (dry ? 1 : lf) + (dry ? 0 : Math.min(toWater[i], 8) * 0.08);
    }
    for (let pass = 0; pass < 2; pass++) {
      const o = new Float32Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += th[yy * w + xx]; n++; } }
        o[y * w + x] = s / n;
      }
      th = o;
    }
    // drainage: which way each body of water runs, its outlet and its sources
    const dr = drainage(W, th);
    // the water surface on each water tile follows the land but never rises downstream; lakes and ponds are level
    const S = new Float32Array(N).fill(NaN), order = [];
    for (let i = 0; i < N; i++) if (isW(i)) order.push(i);
    order.sort((a, b) => dr.dist[a] - dr.dist[b]);
    const lowC = []; for (const i of order) { const c = dr.comp[i]; if (dr.still[c]) lowC[c] = Math.min(lowC[c] ?? 1e9, th[i]); }
    for (const i of order) {
      const c = dr.comp[i]; if (dr.still[c]) { S[i] = lowC[c]; continue; }
      const x = i % w, y = (i / w) | 0; let best = -1e9;
      for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (S[j] === S[j] && dr.comp[j] === c && dr.dist[j] < dr.dist[i]) best = Math.max(best, S[j]); }
      S[i] = best > -1e8 ? Math.min(best + 0.06, Math.max(best + 0.003, th[i])) : th[i];
    }
    // banks stand clear of the water next to them
    const sNear = new Float32Array(N).fill(NaN), q = [];
    for (const i of order) { sNear[i] = S[i]; q.push(i); }
    for (let qi = 0; qi < q.length; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0; if (toWater[i] >= 3) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (sNear[j] === sNear[j]) continue; sNear[j] = sNear[i]; q.push(j); } }
    for (let i = 0; i < N; i++) if (!isW(i) && toWater[i] <= 3 && sNear[i] === sNear[i]) th[i] = Math.max(th[i], sNear[i] + 0.08 + 0.1 * (toWater[i] - 1));
    const bedDepth = i => 0.22 + 0.1 * Math.min(toLand[i], 4);
    R.th = th;
    // coarse vertex grid (tile corners): water level where water touches, the bed below it, banks just under the surface at the shore
    const vw = w + 1, vh = h + 1, vy = new Float32Array(vw * vh), wl = new Float32Array(vw * vh).fill(NaN);
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
      let s = 0, n = 0, ws = 0, wn = 0, bd = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const i = yy * w + xx; s += th[i]; n++; if (isW(i)) { ws += S[i]; wn++; bd += bedDepth(i); } } }
      const v = y * vw + x;
      if (wn) { wl[v] = ws / wn; vy[v] = wn === n ? wl[v] - bd / wn : Math.min(s / n, wl[v] - 0.04); }
      else vy[v] = s / n;
    }
    R.vy = vy; R.wl = wl; R.flat = new Set();

    // fine grid: smooth curves between the tile corners, with a little surface detail on dry ground
    const fw = w * SUB + 1, fh = h * SUB + 1, fy = new Float32Array(fw * fh), fwet = new Uint8Array(fw * fh);
    const V = (x, y) => vy[Math.max(0, Math.min(vh - 1, y)) * vw + Math.max(0, Math.min(vw - 1, x))];
    const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    for (let Y = 0; Y < fh; Y++) for (let X = 0; X < fw; X++) {
      const x0 = Math.min(w - 1, Math.floor(X / SUB)), y0 = Math.min(h - 1, Math.floor(Y / SUB)), tx = X / SUB - x0, ty = Y / SUB - y0;
      const rows = [-1, 0, 1, 2].map(k => cr(V(x0 - 1, y0 + k), V(x0, y0 + k), V(x0 + 1, y0 + k), V(x0 + 2, y0 + k), tx));
      let v = cr(rows[0], rows[1], rows[2], rows[3], ty);
      const c4 = [V(x0, y0), V(x0 + 1, y0), V(x0, y0 + 1), V(x0 + 1, y0 + 1)];
      v = Math.max(Math.min(...c4), Math.min(Math.max(...c4), v));
      const wet = [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]].some(([a, b]) => wl[b * vw + a] === wl[b * vw + a]);
      const ti = y0 * w + x0;
      if (!wet) v += (vn1(X / SUB, Y / SUB, 1.6, 700) - 0.5) * 0.07 * Math.min(1, (toWater[ti] - 1) / 2);
      fy[Y * fw + X] = v; fwet[Y * fw + X] = wet ? 1 : 0;
    }
    R.fy = fy; R.fwet = fwet; R.fw = fw; R.fh = fh;

    // ground mesh
    const tint = groundTint(W, vy);
    const pos = new Float32Array(fw * fh * 3), uv = new Float32Array(fw * fh * 2), col = new Float32Array(fw * fh * 3);
    for (let Y = 0; Y < fh; Y++) for (let X = 0; X < fw; X++) {
      const i = Y * fw + X, gx = X / SUB, gy = Y / SUB; pos[i * 3] = gx; pos[i * 3 + 1] = fy[i]; pos[i * 3 + 2] = gy; uv[i * 2] = gx / w; uv[i * 2 + 1] = 1 - gy / h;
      const x0 = Math.min(w - 1, Math.floor(gx)), y0 = Math.min(h - 1, Math.floor(gy)), tx = gx - x0, ty = gy - y0;
      for (let c = 0; c < 3; c++) { const a = tint[(y0 * vw + x0) * 3 + c], b = tint[(y0 * vw + x0 + 1) * 3 + c], cc = tint[((y0 + 1) * vw + x0) * 3 + c], d = tint[((y0 + 1) * vw + x0 + 1) * 3 + c]; col[i * 3 + c] = a + (b - a) * tx + (cc - a) * ty + (a - b - cc + d) * tx * ty; }
    }
    const idx = new Uint32Array((fw - 1) * (fh - 1) * 6);
    for (let Y = 0, k = 0; Y < fh - 1; Y++) for (let X = 0; X < fw - 1; X++) { const a = Y * fw + X, b = a + 1, cc = a + fw, d = cc + 1; idx.set([a, cc, b, b, cc, d], k); k += 6; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();

    // ground surface: painted layers blended per tile (WebGL2), or the old painted canvas
    const c = document.createElement("canvas");
    if (R.splat) {
      c.width = w * RPX; c.height = h * RPX; R.tg = c.getContext("2d"); R.tg.setTransform(RPX / PX, 0, 0, RPX / PX, 0, 0);
      const cov = new Uint8Array(N); cov.set(W.cover);
      R.coverTex = new THREE.DataTexture(cov, w, h, THREE.RedFormat, THREE.UnsignedByteType); R.coverTex.unpackAlignment = 1; R.coverTex.needsUpdate = true;
    } else { c.width = w * PX; c.height = h * PX; R.tg = c.getContext("2d"); }
    R.terr = c;
    for (let i = 0; i < N; i++) paintTile(i);
    R.tex = new THREE.CanvasTexture(c);
    R.tex.colorSpace = THREE.SRGBColorSpace;
    R.tex.anisotropy = R.renderer.capabilities.getMaxAnisotropy();
    R.tex.magFilter = THREE.LinearFilter; R.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = R.splat ? A.TK.groundMaterial({ standard: gfx === "high", cover: R.coverTex, roads: R.tex, w, h, scale: 0.5 }) : new THREE.MeshLambertMaterial({ map: R.tex, vertexColors: true });
    R.ground = new THREE.Mesh(geo, mat);
    R.ground.receiveShadow = true;
    R.scene.add(R.ground);
    R.skirt = makeSkirt(W, fy, fw, fh, wl); R.scene.add(R.skirt);

    // overlay: radiation glow and the edge of your land
    R.ovc = document.createElement("canvas"); R.ovc.width = w * 4; R.ovc.height = h * 4;
    R.ovTex = new THREE.CanvasTexture(R.ovc); R.ovTex.colorSpace = THREE.SRGBColorSpace;
    R.overlay = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: R.ovTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false }));
    R.overlay.renderOrder = 2;
    R.scene.add(R.overlay);
    R.ovKey = "";

    // water: simulated
    makeWater(W, th, S, dr, toWater, bedDepth);

    // ruins and trees in chunks
    R.chunks = [];
    for (let cy = 0; cy < Math.ceil(h / CHUNK); cy++) for (let cx = 0; cx < Math.ceil(w / CHUNK); cx++) R.chunks.push({ cx, cy, meshes: [] });
    for (const ch of R.chunks) buildChunk(ch);
    R.texDirty = false; R.texT = 0;
  };

  // Each body of water drains toward its lowest point on the map edge. Pieces split by bridges or diagonal gaps are joined
  // by growing the water mask two tiles before grouping. Returns the group of each tile, the distance to the outlet along
  // the water, which groups have no outlet (lakes), and the outlet and source tiles on the map edge.
  function drainage(W, th) {
    const w = W.w, h = W.h, N = w * h, isW = i => W.cover[i] === T.WATER;
    let wet = new Uint8Array(N); for (let i = 0; i < N; i++) wet[i] = isW(i) ? 1 : 0;
    for (let pass = 0; pass < 2; pass++) { const o = wet.slice();
      for (let i = 0; i < N; i++) { if (wet[i]) continue; const x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && wet[yy * w + xx]) { o[i] = 1; break; } } }
      wet = o; }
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
      const seeds = pool.filter(i => Math.hypot(i % w - lx, ((i / w) | 0) - ly) < 10);
      const q = []; for (const i of seeds) { dist[i] = 0; q.push(i); if (border.length) outlet[i] = 1; }
      for (let qi = 0; qi < q.length; qi++) { const i = q[qi], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of N8) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx, nd = dist[i] + (dx && dy ? 1.414 : 1) * (isW(j) ? 1 : 3); if (comp[j] !== nc || dist[j] <= nd) continue; dist[j] = nd; q.push(j); } }
      if (!border.length) still[nc] = true;
      else {
        let ns = 0; for (const i of border) if (!outlet[i] && dist[i] > 6) { source[i] = 1; ns++; }
        // a river that rises inside the map: a spring at its far end
        if (!ns) { let far = 0; for (const i of water) far = Math.max(far, dist[i]); if (far > 8) for (const i of water) if (dist[i] >= far - 2) source[i] = 1; }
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
      const cv = Math.max(-0.1, Math.min(0.1, (vy[i] - (V(x + 2, y) + V(x - 2, y) + V(x, y + 2) + V(x, y - 2)) / 4) * 1.2)); r += cv; g += cv; b += cv;
      let nx = -(V(x + 1, y) - V(x - 1, y)) / 2, nz = -(V(x, y + 1) - V(x, y - 1)) / 2, ny = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const hs = Math.max(0.6, Math.min(1.25, 1 + (nx * -0.55 + ny * 0.7 + nz * -0.45 - 0.7) * (R.splat ? 2.4 : 3.2)));
      r *= hs; g *= hs; b *= hs;
      const tx = Math.min(W.w - 1, x), ty = Math.min(W.h - 1, y), dw = R.toWater[ty * W.w + tx];
      if (dw > 0 && dw < 3) { const d = (3 - dw) / 3 * 0.16; r -= d; g -= d * 0.8; b -= d * 0.9; }
      col.set([r, g, b], i * 3);
    }
    return col;
  }

  // Earth walls round the edge of the map, so the land reads as a solid cut-away block
  function makeSkirt(W, fy, fw, fh, wl) {
    const vw = W.w + 1, pos = [], colr = [], idx = [], base = -3.2, sub = (fw - 1) / W.w;
    const bands = [[0, 0x5a4632], [0.22, 0x6e5a40], [0.5, 0x8a7656], [1.0, 0x7a6a56], [1.15, 0x9a8a70], [1.8, 0x6a5e52], [2.4, 0x5a524a], [9, 0x48423c]];
    const cA = new THREE.Color(), water = new THREE.Color(0x35585a);
    const edge = (pts, out) => {
      const start = pos.length / 3, rows = bands.length + 1;
      for (const [x, z, v, cv] of pts) {
        const top = fy[v], wv = wl[cv], hasW = wv === wv && wv > top, wob = Math.sin(x * 0.9 + z * 0.7) * 0.06 + Math.sin(x * 0.31 - z * 0.23) * 0.12;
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
    for (let X = 0; X < fw; X++) { const x = X / sub, cx = Math.round(x); Nn.push([x, 0, X, cx]); Ss.push([x, W.h, (fh - 1) * fw + X, W.h * vw + cx]); }
    for (let Y = 0; Y < fh; Y++) { const y = Y / sub, cy = Math.round(y); Wt.push([0, y, Y * fw, cy * vw]); E.push([W.w, y, Y * fw + fw - 1, cy * vw + W.w]); }
    edge(Nn, true); edge(Ss, false); edge(Wt, false); edge(E, true);
    const u = pos.length / 3; pos.push(0, base, 0, W.w, base, 0, 0, base, W.h, W.w, base, W.h); for (let k = 0; k < 4; k++) colr.push(0.2, 0.18, 0.16); idx.push(u, u + 1, u + 2, u + 1, u + 3, u + 2);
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
      act[i] = toWater[i] <= 3 ? 1 : 0;
      if (isW(i)) { any = true; b[i] = S[i] - bedDepth(i); d[i] = S[i] - b[i]; if (dr.outlet[i] || dr.source[i]) fixed[i] = S[i]; }
      else b[i] = th[i];
    }
    if (!any) return;
    const sim = new A.TK.WaterSim(w, h, b, d, fixed, act);
    sim.outlet = dr.outlet;
    for (let k = 0; k < 300; k++) sim.step(0.05);
    sim.d0 = Float32Array.from(sim.d);
    // mesh over the corners of active cells
    const vw = w + 1, vid = new Int32Array(vw * (h + 1)).fill(-1), cells = [], pos = [], idx = [];
    const vert = (x, y) => { const v = y * vw + x; if (vid[v] >= 0) return vid[v]; vid[v] = pos.length / 3; pos.push(x, 0, y);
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
    const { b, d, vx, vy } = sim, nv = P.length / 3;
    for (let v = 0; v < nv; v++) {
      let s = 0, n = 0, dep = 0, ux = 0, uy = 0, lo = 1e9;
      for (let k = 0; k < 4; k++) { const i = cells[v * 4 + k]; if (i < 0) continue; if (b[i] < lo) lo = b[i]; if (d[i] > 0.012) { s += b[i] + d[i]; dep += d[i]; ux += vx[i]; uy += vy[i]; n++; } }
      if (n) { P[v * 3 + 1] = s / n; dep /= n; ux /= n; uy /= n; } else { P[v * 3 + 1] = lo - 0.3; dep = 0; }
      const sp = Math.hypot(ux, uy);
      F[v * 3] = sp > 1e-4 ? ux / sp : 0; F[v * 3 + 1] = sp > 1e-4 ? uy / sp : 0; F[v * 3 + 2] = Math.min(0.95, Math.max(0.05, sp * 1.4));
      Wt[v * 2] = dep; Wt[v * 2 + 1] = Math.min(1, Math.max(0, (sp - 1.2) * 0.4 + (dep < 0.08 && sp > 0.2 ? 0.3 : 0)));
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
        let best = -1, bdist = 9; for (let y = o.y - 2; y < o.y + o.s + 2; y++) for (let x = o.x - 2; x < o.x + o.s + 2; x++) { if (x < 0 || y < 0 || x >= sim.w || y >= sim.h) continue; const i = y * sim.w + x; if (sim.d[i] > 0.1) { const dd = Math.hypot(x - o.x - o.s / 2, y - o.y - o.s / 2); if (dd < bdist) { bdist = dd; best = i; } } }
        if (best >= 0) sim.sinks.push({ i: best, rate: (bd.make && bd.make.water || 10) * 0.004 }); }
    }
    R.waterAcc += Math.min(0.25, dt);
    let ticked = false;
    while (R.waterAcc >= 1 / 30) { R.waterAcc -= 1 / 30; sim.step(0.05); sim.step(0.05); ticked = true; }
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
    for (const k of ["ghostGroup", "selBox", "ring", "walkMesh", "legMesh", "partMesh", "foot", "smoke", "flame", "flame2"]) if (R[k]) { R.scene.remove(R[k]); R[k] = null; }
    for (const g of [R.toolMesh, R.carryMesh]) for (const k in g || {}) R.scene.remove(g[k]);
    R.toolMesh = R.carryMesh = null; R.parts = []; R.popups = [];
    R.walkers = [];
    R.water = R.ground = R.overlay = null;
  };

  // Level the ground under a building (and ease the ground round it), like digging a pad. Water edges are left alone.
  R.flat = new Set();
  R.flatten = (x, y, sz) => {
    const W = R.W0, fw = R.fw, fh = R.fh, fy = R.fy, wet = R.fwet, pos = R.ground.geometry.attributes.position;
    const X0 = x * SUB, Y0 = y * SUB, X1 = (x + sz) * SUB, Y1 = (y + sz) * SUB, ring = Math.ceil(SUB * 1.5);
    let sum = 0, n = 0;
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { if (X >= fw || Y >= fh) continue; const v = Y * fw + X; if (wet[v]) continue; sum += fy[v]; n++; }
    if (!n) return;
    const avg = sum / n;
    for (let Y = Y0 - ring; Y <= Y1 + ring; Y++) for (let X = X0 - ring; X <= X1 + ring; X++) {
      if (X < 0 || Y < 0 || X >= fw || Y >= fh) continue; const v = Y * fw + X; if (wet[v]) continue;
      const dx = Math.max(X0 - X, 0, X - X1), dy = Math.max(Y0 - Y, 0, Y - Y1), t = Math.min(1, Math.hypot(dx, dy) / ring), k = t * t * (3 - 2 * t);
      fy[v] = avg + (fy[v] - avg) * k; pos.setY(v, fy[v]);
      (R.flatChunks ||= new Set()).add(Math.floor(Math.min(W.w - 1, X / SUB) / CHUNK) + Math.floor(Math.min(W.h - 1, Y / SUB) / CHUNK) * Math.ceil(W.w / CHUNK));
    }
    pos.needsUpdate = true; R.groundDirty = true;
  };
  function flattenNew(G) {
    let any = false;
    for (const o of G.blds) { const b = A.B[o.k]; if (!b || b.line || o.k === "road" || o.k === "clear" || R.flat.has(o.id)) continue; R.flat.add(o.id); R.flatten(o.x, o.y, o.s); any = true; }
    if (any) for (const o of G.blds) o.py = null;
    if (any || R.groundDirty) { R.ground.geometry.computeVertexNormals(); R.ground.geometry.computeBoundingSphere(); R.groundDirty = false; }
    if (any && R.flatChunks) { for (const c of R.flatChunks) if (R.chunks[c]) buildChunk(R.chunks[c]); R.flatChunks.clear(); }
  }

  // Ground height at a point (tile units), bilinear over the fine grid
  R.heightAt = (x, y) => {
    const W = R.W0; if (!W || !R.fy) return 0;
    const fw = R.fw, gx = Math.max(0, Math.min(W.w * SUB - 0.001, x * SUB)), gy = Math.max(0, Math.min(W.h * SUB - 0.001, y * SUB));
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fyy = gy - y0, v = R.fy;
    const a = v[y0 * fw + x0], b = v[y0 * fw + x0 + 1], c = v[(y0 + 1) * fw + x0], d = v[(y0 + 1) * fw + x0 + 1];
    return a + (b - a) * fx + (c - a) * fyy + (a - b - c + d) * fx * fyy;
  };

  // Base height for a building: the highest point of its plot; lowest point for its foundation
  const plotY = (x, y, s) => {
    const fw = R.fw, fh = R.fh; let hi = -1e9, lo = 1e9;
    for (let Y = y * SUB; Y <= (y + s) * SUB; Y++) for (let X = x * SUB; X <= (x + s) * SUB; X++) { const v = R.fy[Math.min(fh - 1, Y) * fw + Math.min(fw - 1, X)]; if (v > hi) hi = v; if (v < lo) lo = v; }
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
    if (R.splat) { g.clearRect(X, Y, PX, PX); if (c !== T.WATER) paintPaved(W, g, i, x, y, X, Y, n); return; }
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
    paintPaved(W, g, i, x, y, X, Y, n);
  }
  function paintPaved(W, g, i, x, y, X, Y, n) {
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
      if (R.coverTex) { const cd = R.coverTex.image.data; for (const i of G.dirty) if (i >= 0 && i < cd.length) cd[i] = W.cover[i]; R.coverTex.needsUpdate = true; }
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
  const bm = (out, x, y, s, rot, hi, sy = 1) => out.makeTranslation(x + s / 2, hi, y + s / 2).multiply(R3.makeRotationY((rot || 0) * Math.PI / 2)).multiply(S3.makeScale(1, sy, 1)).multiply(T3.makeTranslation(-s / 2, 0, -s / 2));
  const R3 = new M4(), S3 = new M4(), T3 = new M4();
  // a point given in model space (px, pz), turned with the building, in world tiles
  const turnPt = (o, px, pz) => { const a = (o.rot || 0) * Math.PI / 2, dx = px - o.s / 2, dz = pz - o.s / 2, c = Math.cos(a), sn = Math.sin(a); return [o.x + o.s / 2 + dx * c + dz * sn, o.y + o.s / 2 - dx * sn + dz * c]; };
  R.turnPt = turnPt;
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
      bm(tmp, o.x, o.y, o.s, o.rot, hi, sy);
      add(k + ".b", mdl.body, MAT.body, tmp);
      if (oldStage) add(k + ".g", mdl.glow, MAT.glow, tmp, false);
      if (built >= 1) {
        for (const p of SMOKE[o.k] || []) if (B[o.k].house || o.eff > 0) { const [wx, wz] = turnPt(o, p[0], p[2]); smokeFrom(wx, hi + p[1], wz, p[3] || 1, o.id); }
        add(o.k + ".g", mdl.glow, MAT.glow, tmp, false);
        mdl.anim.forEach((a, j) => {
          const on = o.eff > 0 || o.k === "windmill" || a.swing;
          const ang = a.swing ? Math.sin(R.t * a.speed + o.id) * 1.6 : a.rock ? (on ? Math.sin(R.t * a.speed + o.id) * a.rock : 0) : (on ? R.t * a.speed + o.id : o.id);
          const m = bm(new M4(), o.x, o.y, o.s, o.rot, hi).multiply(new M4().makeTranslation(a.pivot[0], a.pivot[1], a.pivot[2])).multiply(new M4().makeRotationAxis(AX[a.axis], ang));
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
      const q = new THREE.Mesh(footGeo, why ? footBad : footMat); q.position.set(p.x, hi + 0.04, p.y); q.scale.set(s, 1, s); q.renderOrder = 3; grp.add(q);
      if (!b.tool && k !== "road" && tiles.length < 40) {
        const mdl = R.model(k);
        const g = new THREE.Mesh(mdl.body, MAT.ghost); g.matrixAutoUpdate = false; bm(g.matrix, p.x, p.y, s, ui.rot, hi); grp.add(g);
        if (mdl.glow) { const gg = new THREE.Mesh(mdl.glow, MAT.ghostGlow); gg.matrixAutoUpdate = false; gg.matrix.copy(g.matrix); grp.add(gg); }
        mdl.anim.forEach(a => { const am = new THREE.Mesh(a.geom, MAT.ghost); am.matrixAutoUpdate = false; am.matrix.copy(g.matrix).multiply(new M4().makeTranslation(...a.pivot)); grp.add(am); });
        // an arrow on the ground shows which way the front faces
        const [ax, az] = turnPt({ x: p.x, y: p.y, s, rot: ui.rot }, s / 2, s + 0.35);
        const ar = new THREE.Mesh(arrowGeo, footMat); ar.position.set(ax, hi + 0.05, az); ar.rotation.y = (ui.rot || 0) * Math.PI / 2; ar.renderOrder = 3; grp.add(ar);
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
    if (R.waterU) R.waterU.uTime.value = R.t % 1000;
    R.stepWater(dt, G);
    if (G) { clearJobs(G); R.flushDirty(G); if (G.radDirty) { G.radDirty = false; R.radVer = (R.radVer || 0) + 1; } }
    else if (R.texDirty) { R.tex.needsUpdate = true; R.texDirty = false; }
    R.paintOverlay(G, ui.radMode);
    placeCamera();
    lighting(G);
    if (G) {
      flattenNew(G); drawBuildings(G);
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
