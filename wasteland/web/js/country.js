// Ashland: the country. A whole country is a grid of 8 km regions, each one a playable map. The country overview
// (maps/country_<id>.js, 2 km cells) says how built up, wooded, farmed, wet and high each part is; a region's
// detailed map is grown from it when first entered, the same every time and seamless with its neighbours.
// Regions holding a baked city (London, Manchester) use that city's detailed map instead.
window.ASH = window.ASH || {};
(() => {
  const A = ASH, T = A.T;
  A.COUNTRIES = {};
  A.COUNTRY_IDS = ["gb"];
  const PER = 4;          // overview cells per region side
  const N = 160;          // detail tiles per region side (50 m)
  const SUBN = N / PER;   // detail tiles per overview cell
  const LAYERS = ["elev", "built", "water", "tree", "crop", "wet", "bare"];
  // baked city maps and where they are
  const PRESET_AT = { london: [51.5072, -0.115], manchester: [53.4794, -2.2453], newyork: [40.755, -73.98], washington: [38.892, -77.03], boston: [42.355, -71.065], lasvegas: [36.15, -115.16] };

  A.registerCountry = d => {
    const n = d.w * d.h;
    for (const k of LAYERS) d[k] = typeof d[k] === "string" ? A.unrle(A.unb64(d[k]), n) : d[k] || new Uint8Array(n);
    d.rw = d.w / PER; d.rh = d.h / PER;
    A.COUNTRIES[d.id] = d;
    if (A._countryWait?.[d.id]) A._countryWait[d.id](d);
  };
  A.loadCountry = id => new Promise((ok, fail) => {
    if (A.COUNTRIES[id]) return ok(A.COUNTRIES[id]);
    if (id.startsWith("rand-")) { A.registerCountry(A.randomCountry(+id.slice(5))); return ok(A.COUNTRIES[id]); }
    (A._countryWait ||= {})[id] = ok;
    const s = document.createElement("script");
    s.src = "maps/country_" + id + ".js";
    s.onerror = () => fail(new Error("Could not load the country map"));
    document.head.appendChild(s);
  });

  // A made-up country: an island of hills, rivers, woods, farms and the ruins of its towns
  const SYL = ["ash", "bar", "cal", "dun", "el", "fen", "gar", "hol", "ir", "kel", "lan", "mor", "nor", "ock", "pen", "rath", "sal", "tor", "ul", "ver", "wen", "yar", "brae", "crag", "dal", "mire", "stead"];
  const END = ["ford", "ham", "ton", "by", "wick", "mouth", "field", "bury", "holm", "ley", "gate", "moor", "well", "haven", "stow"];
  const LANDS = ["Kelmark", "Ostrevia", "Duncarra", "Varnholm", "Elsmoor", "Brannock", "Tarrowmere", "Ulvany", "Corrath", "Fenwold"];
  A.randomCountry = seed => {
    const rnd = A.rng(seed), w = 112, h = 136, n = w * h;
    const L = {}; for (const k of LAYERS) L[k] = new Uint8Array(n);
    const ex = new Float32Array(n);
    const cx0 = w / 2 + (rnd() - 0.5) * 10, cy0 = h / 2 + (rnd() - 0.5) * 10;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dx = (x - cx0) / (w * 0.44), dy = (y - cy0) / (h * 0.44);
      const shape = A.noise(x / 26, y / 26, seed + 1, 4) * 0.75 + A.noise(x / 7, y / 7, seed + 2, 3) * 0.25;
      const land = shape + 0.55 - Math.hypot(dx, dy) * 0.85;
      ex[i] = land > 0.5 ? Math.pow(Math.min(1, (land - 0.5) * 2.2), 1.6) * (0.4 + A.noise(x / 18, y / 18, seed + 3, 4) * 1.1) : -1;
    }
    const towns = [], used = new Set();
    const name = () => { let s; do { s = SYL[(rnd() * SYL.length) | 0] + END[(rnd() * END.length) | 0]; } while (used.has(s)); used.add(s); return s[0].toUpperCase() + s.slice(1); };
    for (let t = 0, tries = 0; towns.length < 26 && tries < 4000; tries++) {
      const x = 4 + rnd() * (w - 8), y = 4 + rnd() * (h - 8), i = (y | 0) * w + (x | 0);
      if (ex[i] < 0.02 || ex[i] > 0.55 || towns.some(o => Math.hypot(o.x - x, o.y - y) < 9)) continue;
      const coast = [[-3, 0], [3, 0], [0, -3], [0, 3]].some(([a, b]) => (ex[((y + b) | 0) * w + ((x + a) | 0)] ?? -1) < 0);
      const size = towns.length === 0 ? 5 : towns.length < 4 ? 4 : towns.length < 9 ? 3 : towns.length < 17 ? 2 : 1;
      if (size >= 4 && !coast && rnd() < 0.6) continue;
      towns.push({ name: name(), x: +x.toFixed(2), y: +y.toFixed(2), size, lat: 0, lon: 0 });
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, e = ex[i];
      if (e < 0) { L.water[i] = 255; continue; }
      L.elev[i] = Math.round(Math.sqrt(Math.max(0, e)) * 255);
      let b = 0; for (const t of towns) { const d = Math.hypot(t.x - x, t.y - y) / (0.8 + t.size * 0.9); b = Math.max(b, Math.exp(-d * d)); }
      const river = Math.abs(A.noise(x / 30, y / 30, seed + 9, 3) - 0.5) < 0.012 && e < 0.4;
      const v = A.noise(x / 6, y / 6, seed + 5, 3), wv = A.noise(x / 9, y / 9, seed + 6, 2);
      L.water[i] = river ? 140 : 0;
      L.built[i] = Math.round(Math.min(1, b * 1.1) * 255);
      L.tree[i] = Math.round(Math.max(0, Math.min(1, (v - 0.45) * 2.2)) * (1 - b) * 255);
      L.crop[i] = Math.round(Math.max(0, Math.min(1, (0.55 - v) * 2.5)) * (e < 0.35 ? 1 : 0.3) * (1 - b) * 255);
      L.wet[i] = Math.round(Math.max(0, Math.min(1, (wv - 0.62) * 3)) * (e < 0.15 ? 1 : 0) * 255);
      L.bare[i] = Math.round(Math.max(0, Math.min(1, (e - 0.5) * 2)) * 255);
    }
    const kx = 111.32;
    const d = { id: "rand-" + seed, name: LANDS[seed % LANDS.length], blurb: "A country that exists on no map.", w, h, cellKm: 2, box: [0, -h * 2 / 111.32, w * 2 / kx, 0], kx, emax: 900, cities: towns };
    for (const t of towns) { const ll = A.cellToLL(d, t.x, t.y); t.lat = ll.lat; t.lon = ll.lon; }
    return Object.assign(d, L);
  };

  // overview cell coordinates <-> latitude and longitude
  A.cellToLL = (C, cx, cy) => ({ lat: C.box[3] - cy * C.cellKm / 111.32, lon: C.box[0] + cx * C.cellKm / C.kx });
  A.llToCell = (C, lat, lon) => ({ x: (lon - C.box[0]) * C.kx / C.cellKm, y: (C.box[3] - lat) * 111.32 / C.cellKm });
  // a layer at a point in overview cells, smoothly
  const layer = (C, k, x, y) => {
    const a = C[k], sx = x - 0.5, sy = y - 0.5, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const at = (cx, cy) => a[Math.min(C.h - 1, Math.max(0, cy)) * C.w + Math.min(C.w - 1, Math.max(0, cx))];
    return ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy) / 255;
  };
  A.countryLayer = layer;

  // What a region is like, for the country map
  A.regionInfo = (C, rx, ry) => {
    const s = { built: 0, water: 0, tree: 0, crop: 0, wet: 0, bare: 0, elev: 0 };
    for (let y = ry * PER; y < ry * PER + PER; y++) for (let x = rx * PER; x < rx * PER + PER; x++) for (const k in s) s[k] += C[k][y * C.w + x] / 255 / (PER * PER);
    const c = { x: rx * PER + PER / 2, y: ry * PER + PER / 2 }, ll = A.cellToLL(C, c.x, c.y);
    s.land = 1 - s.water;
    s.metres = Math.round(s.elev * s.elev * C.emax);
    // named after a city in it, or described with the nearest city
    let near = null, nd = 1e9, inside = null;
    for (const t of C.cities) {
      const d = Math.hypot(t.x - c.x, t.y - c.y) * C.cellKm;
      if (t.x >= rx * PER && t.x < rx * PER + PER && t.y >= ry * PER && t.y < ry * PER + PER && (!inside || t.size > inside.size)) inside = t;
      if (d < nd) { nd = d; near = t; }
    }
    const kind = s.land < 0.15 ? "Open sea" : s.land < 0.5 ? "Coast" : s.built > 0.3 ? "Ruined suburbs" : s.metres > 450 ? "Mountains" : s.metres > 250 ? "Moorland" : s.wet > 0.25 ? "Marshes" : s.tree > 0.35 ? "Woods" : s.crop > 0.4 ? "Farmland" : "Wilds";
    let name;
    if (inside) name = inside.name;
    else if (near && nd < 60) {
      const ang = Math.atan2(-(c.y - near.y), c.x - near.x), dir = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"][((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
      name = `${kind} ${dir} of ${near.name}`;
    } else name = kind;
    s.name = name; s.kind = kind; s.city = inside; s.lat = ll.lat; s.lon = ll.lon; s.km = Math.round(nd);
    s.preset = null;
    for (const [id, [la, lo]] of Object.entries(PRESET_AT)) { const p = A.llToCell(C, la, lo); if (p.x >= rx * PER && p.x < rx * PER + PER && p.y >= ry * PER && p.y < ry * PER + PER) s.preset = id; }
    s.playable = s.land >= 0.2;
    return s;
  };

  // Old highways between towns: each town joined to its two nearest bigger-or-equal neighbours. In overview cells.
  function highways(C) {
    if (C._hw) return C._hw;
    const out = [];
    for (const a of C.cities) {
      const nb = C.cities.filter(b => b !== a && b.size >= a.size).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)]).sort((p, q) => p[1] - q[1]).slice(0, 2);
      for (const [b, d] of nb) if (d < 70 && !out.some(e => (e[0] === b && e[1] === a))) out.push([a, b]);
    }
    return (C._hw = out);
  }

  // Grow a region's detailed map (a map record like a baked city's)
  A.regionMap = (C, rx, ry) => {
    const info = A.regionInfo(C, rx, ry), n = N * N, seed = 4242 + C.id.length * 77;
    const elevM = new Float32Array(n), cover = new Uint8Array(n), road = new Uint8Array(n);
    const ox = rx * PER, oy = ry * PER;
    // the street grid of a town: turned a little, the same angle across the whole country
    const ang = 0.35, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, gx = rx * N + x, gy = ry * N + y; // tile coordinates across the whole country
      const cx = ox + (x + 0.5) / SUBN, cy = oy + (y + 0.5) / SUBN;
      const L = k => layer(C, k, cx, cy);
      const n1 = A.noise(gx / 22, gy / 22, seed, 4), n2 = A.noise(gx / 9, gy / 9, seed + 3, 3), n3 = A.noise(gx / 60, gy / 60, seed + 7, 3);
      const e = L("elev"), m = e * e * C.emax;
      elevM[i] = m + (n1 - 0.5) * (8 + m * 0.08);
      const water = L("water") + (n1 - 0.5) * 0.45;
      // rivers and streams too narrow for the overview, winding through the low ground
      const river = Math.abs(A.noise(gx / 140, gy / 140, seed + 11, 4) - 0.5) < 0.007 + 0.006 * (1 - Math.min(1, m / 200)) && m < 320;
      const built = L("built") + (n2 - 0.5) * 0.35 + (n3 - 0.5) * 0.2;
      let c;
      if (water > 0.5 || river) c = T.WATER;
      else if (built > 0.62) c = T.RUIN_D;
      else if (built > 0.36) c = T.RUIN_L;
      else if (L("wet") + (n2 - 0.5) * 0.4 > 0.42) c = T.MARSH;
      else if (L("tree") + (n2 - 0.5) * 0.5 > 0.4) c = T.FOREST;
      else if (L("bare") + (m > 700 ? 0.3 : 0) + (n1 - 0.5) * 0.3 > 0.45) c = m > 1000 ? T.SNOW : T.ROCK;
      else if (L("crop") + (n3 - 0.5) * 0.4 > 0.42) c = T.FARM;
      else if (n2 > 0.55 || m > 300) c = T.SCRUB;
      else c = T.DIRT;
      cover[i] = c;
      // streets through the built-up parts
      if (L("built") > 0.18) {
        const u = gx * ca + gy * sa, v = -gx * sa + gy * ca;
        const main = Math.abs(((u + 1000) % 32) - 16) < 0.75 || Math.abs(((v + 1000) % 32) - 16) < 0.75;
        const side = L("built") > 0.3 && (Math.abs(((u + 1000) % 10) - 5) < 0.55 || Math.abs(((v + 1000) % 10) - 5) < 0.55);
        if (main || side) road[i] = c === T.WATER ? 3 : main ? 2 : 1;
      }
    }
    // the old highways
    for (const [a, b] of highways(C)) {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * SUBN * 1.5);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, wob = Math.sin(t * Math.PI) * (A.noise(a.x + b.x, t * 6, 5, 2) - 0.5) * 8;
        const px = a.x + (b.x - a.x) * t - (b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y) * wob * 0.2;
        const py = a.y + (b.y - a.y) * t + (b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y) * wob * 0.2;
        const x = Math.floor((px - ox) * SUBN), y = Math.floor((py - oy) * SUBN);
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const i = y * N + x; road[i] = cover[i] === T.WATER ? 3 : 2;
      }
    }
    let emin = Infinity, emax = -Infinity;
    for (const v of elevM) { emin = Math.min(emin, v); emax = Math.max(emax, v); }
    if (emax - emin < 20) emax = emin + 20;
    const elev = new Uint8Array(n);
    for (let i = 0; i < n; i++) elev[i] = Math.round((elevM[i] - emin) / (emax - emin) * 255);
    const places = [];
    for (const t of C.cities) { const x = (t.x - ox) * SUBN, y = (t.y - oy) * SUBN; if (x >= 0 && y >= 0 && x < N && y < N) places.push({ name: t.name, x, y }); }
    return { id: C.id + ":" + rx + "," + ry, name: info.name, blurb: `${info.kind}, ${C.name}.`, lat: info.lat, lon: info.lon, w: N, h: N, tile: 50,
      elev, cover, road, places, emin, emax, region: { c: C.id, rx, ry } };
  };
  // the map record for a region: a baked city if one is there, else grown from the overview
  A.regionSource = async (C, rx, ry) => {
    const info = A.regionInfo(C, rx, ry);
    if (info.preset) { const d = await A.loadPreset(info.preset); return { ...d, region: { c: C.id, rx, ry } }; }
    return A.regionMap(C, rx, ry);
  };
  A.regionKey = (rx, ry) => rx + "," + ry;
})();
