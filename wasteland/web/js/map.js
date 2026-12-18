// Ashland: maps. Baked real places, live real places (online) and random wastelands.
(() => {
  const A = ASH, T = A.T;
  A.MAPS = {};
  A.PRESET_IDS = ["london", "manchester", "newyork", "washington", "boston", "lasvegas"];

  A.registerMap = d => { A.MAPS[d.id] = d; if (A._mapWaiters?.[d.id]) A._mapWaiters[d.id](d); };

  // Load maps/<id>.js with a script tag, which works from file:// in the Android app too.
  A.loadPreset = id => new Promise((ok, fail) => {
    if (A.MAPS[id]) return ok(A.MAPS[id]);
    (A._mapWaiters ||= {})[id] = ok;
    const s = document.createElement("script");
    s.src = "maps/" + id + ".js";
    s.onerror = () => fail(new Error("Could not load map " + id));
    document.head.appendChild(s);
  });

  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const b64 = a => { let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
  A.b64 = b64; A.unb64 = unb64;

  // Small seeded random
  A.rng = seed => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  A.noise = (x, y, s, oct = 4) => { let t = 0, amp = 1, f = 1, n = 0; for (let i = 0; i < oct; i++) { t += smooth(x * f, y * f, s + i * 17) * amp; n += amp; amp *= 0.5; f *= 2; } return t / n; };

  // Turn a raw map record into the live grid the game uses.
  A.buildWorld = (d, seed = 7) => {
    const w = d.w, h = d.h, n = w * h;
    const elev = d.elev instanceof Uint8Array ? d.elev : unb64(d.elev);
    const cover = d.cover instanceof Uint8Array ? new Uint8Array(d.cover) : unb64(d.cover);
    const road = d.road instanceof Uint8Array ? new Uint8Array(d.road) : unb64(d.road);
    const amt = new Uint8Array(n);   // scrap or wood left on the tile
    const rad = new Uint8Array(n);   // radiation 0..255
    const rnd = A.rng(seed + (d.id || "").length * 101);
    for (let i = 0; i < n; i++) {
      const t = A.TERRAIN[cover[i]];
      amt[i] = Math.round((t.scrap || t.wood || 0) * (0.6 + rnd() * 0.8));
    }
    // Blast sites: a few hot craters on the densest ruins, plus a glow on marshes.
    const dense = [];
    for (let i = 0; i < n; i++) if (cover[i] === T.RUIN_D || cover[i] === T.RUIN_L) dense.push(i);
    const craters = [];
    const want = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < want * 20 && craters.length < want; k++) {
      const pool = dense.length ? dense : [Math.floor(rnd() * n)];
      const i = pool[Math.floor(rnd() * pool.length)];
      const x = i % w, y = (i / w) | 0;
      if (x < 12 || y < 12 || x > w - 12 || y > h - 12) continue;
      if (craters.some(c => Math.hypot(c.x - x, c.y - y) < 40)) continue;
      craters.push({ x, y, r: 6 + rnd() * 8 });
    }
    for (const c of craters) {
      const R = c.r * 2.2;
      for (let y = Math.max(0, Math.floor(c.y - R)); y <= Math.min(h - 1, c.y + R); y++)
        for (let x = Math.max(0, Math.floor(c.x - R)); x <= Math.min(w - 1, c.x + R); x++) {
          const dd = Math.hypot(x - c.x, y - c.y) / R;
          if (dd >= 1) continue;
          const i = y * w + x, v = Math.round(255 * (1 - dd) ** 1.6 * (0.8 + A.noise(x / 4, y / 4, 3, 2) * 0.4));
          rad[i] = Math.min(255, Math.max(rad[i], v));
          if (dd < 0.28 && cover[i] !== T.WATER) { cover[i] = T.ROCK; amt[i] = 0; road[i] = 0; }
        }
    }
    for (let i = 0; i < n; i++) {
      if (cover[i] === T.MARSH) rad[i] = Math.max(rad[i], 50);
      if (cover[i] === T.WATER) rad[i] = Math.max(rad[i], 30);
    }
    return { id: d.id, name: d.name, blurb: d.blurb, lat: d.lat, lon: d.lon, tile: d.tile || 50, w, h, elev, cover, road, amt, rad,
      places: d.places || [], craters, emin: d.emin, emax: d.emax, src: d };
  };

  // Random wasteland, for play with no real place.
  A.randomMap = seed => {
    const w = 160, h = 160, n = w * h;
    const elev = new Uint8Array(n), cover = new Uint8Array(n), road = new Uint8Array(n);
    const rx = A.rng(seed)();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const e = A.noise(x / 40, y / 40, seed, 5);
      elev[i] = Math.round(e * 255);
      const river = Math.abs(A.noise(x / 60 + 9, y / 60, seed + 5, 3) - 0.5);
      const city = A.noise(x / 30, y / 30, seed + 11, 3) + (1 - Math.hypot(x - 80, y - 80) / 113) * 0.35;
      const veg = A.noise(x / 14, y / 14, seed + 23, 3);
      let c = T.DIRT;
      if (river < 0.018 || e < 0.28) c = T.WATER;
      else if (e < 0.31) c = T.MARSH;
      else if (city > 0.78) c = T.RUIN_D;
      else if (city > 0.62) c = T.RUIN_L;
      else if (e > 0.72) c = T.ROCK;
      else if (veg > 0.62) c = T.FOREST;
      else if (veg < 0.33) c = T.FARM;
      else if (veg > 0.52) c = T.SCRUB;
      cover[i] = c;
    }
    // a few straight old highways
    const r = A.rng(seed + 99);
    for (let k = 0; k < 4; k++) {
      let x = r() * w, y = 0, dx = (r() - 0.5) * 0.6, dy = 1;
      if (k % 2) { y = r() * h; x = 0; dx = 1; dy = (r() - 0.5) * 0.6; }
      while (x >= 0 && y >= 0 && x < w && y < h) {
        const i = (y | 0) * w + (x | 0);
        road[i] = cover[i] === T.WATER ? 3 : 2;
        x += dx; y += dy;
      }
    }
    return { id: "random-" + seed, name: "The Ashlands", blurb: "A wasteland that exists on no map.", w, h, tile: 50,
      elev: b64(elev), cover: b64(cover), road: b64(road), places: [], emin: 0, emax: 300 };
  };

  // ---- Any place on Earth: elevation from Terrain Tiles + land use from OpenStreetMap (Overpass).
  // Needs internet; works in the Android app, not inside a sandboxed web preview.
  A.fetchLive = async (lat, lon, report = () => {}) => {
    const N = 160, TILE = 50, half = N * TILE / 2;
    const dlat = half / 111320, dlon = half / (111320 * Math.cos(lat * Math.PI / 180));
    const W = lon - dlon, E = lon + dlon, S = lat - dlat, Nn = lat + dlat;
    const z = 13, n2 = 2 ** z;
    const tx = (lo) => (lo + 180) / 360 * n2;
    const ty = (la) => (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n2;
    report("Reading the lie of the land");
    const tiles = {};
    const jobs = [];
    for (let x = Math.floor(tx(W)); x <= Math.floor(tx(E)); x++)
      for (let y = Math.floor(ty(Nn)); y <= Math.floor(ty(S)); y++)
        jobs.push(new Promise((ok, fail) => {
          const img = new Image(); img.crossOrigin = "anonymous";
          img.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"); g.drawImage(img, 0, 0); tiles[x + "," + y] = g.getImageData(0, 0, 256, 256).data; ok(); };
          img.onerror = () => fail(new Error("No elevation data (offline?)"));
          img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
        }));
    await Promise.all(jobs);
    const elevM = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const la = Nn - (j + 0.5) / N * (Nn - S), lo = W + (i + 0.5) / N * (E - W);
      const fx = tx(lo), fy = ty(la), t = tiles[Math.floor(fx) + "," + Math.floor(fy)];
      const px = Math.min(255, (fx % 1) * 256 | 0), py = Math.min(255, (fy % 1) * 256 | 0), o = (py * 256 + px) * 4;
      elevM[j * N + i] = t[o] * 256 + t[o + 1] + t[o + 2] / 256 - 32768;
    }
    report("Asking OpenStreetMap what used to be here");
    const bb = `${S},${W},${Nn},${E}`;
    const q = `[out:json][timeout:60];(
      way["landuse"](${bb});relation["landuse"](${bb});
      way["natural"~"water|wood|scrub|wetland|bare_rock|heath|grassland|beach|glacier"](${bb});
      relation["natural"~"water|wood|wetland"](${bb});
      way["leisure"~"park|garden|golf_course|nature_reserve"](${bb});
      way["waterway"~"river|canal|riverbank"](${bb});
      way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](${bb});
    );out geom qt;`;
    const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: "data=" + encodeURIComponent(q),
      headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    if (!res.ok) throw new Error("OpenStreetMap is busy (" + res.status + "). Try again in a minute.");
    const osm = await res.json();
    report("Drawing the ruins");
    const cover = new Uint8Array(N * N).fill(255), road = new Uint8Array(N * N);
    const P = (p) => [(p.lon - W) / (E - W) * N, (Nn - p.lat) / (Nn - S) * N];
    const fill = (rings, code, prio) => {
      // even-odd fill of tile centres
      const polys = rings.map(r => r.map(P));
      let minY = N, maxY = 0;
      for (const r of polys) for (const [, y] of r) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      for (let j = Math.max(0, Math.floor(minY)); j <= Math.min(N - 1, Math.ceil(maxY)); j++) {
        const yc = j + 0.5, xs = [];
        for (const r of polys) for (let k = 0, m = r.length - 1; k < r.length; m = k++) {
          const [x1, y1] = r[k], [x2, y2] = r[m];
          if ((y1 > yc) !== (y2 > yc)) xs.push(x1 + (yc - y1) / (y2 - y1) * (x2 - x1));
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2)
          for (let i = Math.max(0, Math.ceil(xs[k] - 0.5)); i <= Math.min(N - 1, Math.floor(xs[k + 1] - 0.5)); i++) {
            const o = j * N + i;
            if (cover[o] === 255 || PRIO[cover[o]] <= prio) cover[o] = code;
          }
      }
    };
    const PRIO = { [T.WATER]: 9, [T.MARSH]: 7, [T.FOREST]: 5, [T.SCRUB]: 4, [T.FARM]: 4, [T.RUIN_D]: 3, [T.RUIN_L]: 2, [T.ROCK]: 6, [T.SNOW]: 8, [T.DIRT]: 1 };
    const line = (pts, v, width) => {
      const q2 = pts.map(P);
      for (let k = 1; k < q2.length; k++) {
        const [ax, ay] = q2[k - 1], [bx, by] = q2[k], st = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2) + 1;
        for (let s = 0; s <= st; s++) {
          const x = ax + (bx - ax) * s / st, y = ay + (by - ay) * s / st;
          for (let dy = -width; dy <= width; dy++) for (let dx = -width; dx <= width; dx++) {
            const xi = Math.floor(x + dx * 0.7), yi = Math.floor(y + dy * 0.7);
            if (xi >= 0 && yi >= 0 && xi < N && yi < N) v(yi * N + xi);
          }
        }
      }
    };
    const codeFor = t => {
      const lu = t.landuse, na = t.natural, le = t.leisure;
      if (na === "water" || lu === "reservoir" || lu === "basin" || t.waterway === "riverbank") return T.WATER;
      if (na === "wetland") return T.MARSH;
      if (na === "wood" || lu === "forest") return T.FOREST;
      if (na === "scrub" || na === "heath" || le === "park" || le === "garden" || le === "nature_reserve" || lu === "grass" || lu === "recreation_ground" || lu === "cemetery") return T.SCRUB;
      if (lu === "farmland" || lu === "meadow" || lu === "orchard" || lu === "vineyard" || lu === "allotments" || na === "grassland" || le === "golf_course") return T.FARM;
      if (lu === "industrial" || lu === "commercial" || lu === "retail" || lu === "railway") return T.RUIN_D;
      if (lu === "residential" || lu === "construction" || lu === "brownfield") return T.RUIN_L;
      if (na === "bare_rock" || lu === "quarry" || na === "beach") return T.ROCK;
      if (na === "glacier") return T.SNOW;
      return -1;
    };
    for (const el of osm.elements) {
      const t = el.tags || {};
      if (t.highway) { if (el.geometry) line(el.geometry, o => { const v = /motorway|trunk|primary|secondary/.test(t.highway) ? 2 : 1; if (road[o] < v) road[o] = v; }, 0); continue; }
      if (t.waterway === "river" || t.waterway === "canal") { if (el.geometry) line(el.geometry, o => { cover[o] = T.WATER; }, t.waterway === "river" ? 1 : 0); continue; }
      const c = codeFor(t);
      if (c < 0) continue;
      if (el.type === "way" && el.geometry) fill([el.geometry], c, PRIO[c]);
      else if (el.type === "relation" && el.members) fill(el.members.filter(m => m.geometry && m.role !== "inner").map(m => m.geometry), c, PRIO[c]);
    }
    let emin = Infinity, emax = -Infinity;
    for (const e of elevM) { emin = Math.min(emin, e); emax = Math.max(emax, e); }
    const elev = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      elev[i] = Math.max(0, Math.min(255, (elevM[i] - emin) / Math.max(1, emax - emin) * 255));
      if (cover[i] === 255) cover[i] = elevM[i] <= 0 ? T.WATER : (A.noise(i % N / 6, i / N / 6, 4, 2) > 0.55 ? T.SCRUB : T.DIRT);
      if (cover[i] === T.WATER && road[i]) road[i] = road[i] === 2 ? 3 : 0;
    }
    const id = "live-" + lat.toFixed(4) + "," + lon.toFixed(4);
    return { id, name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, blurb: "A real place, as it might look after the bombs.", lat, lon, tile: TILE, w: N, h: N,
      emin, emax, elev: b64(elev), cover: b64(cover), road: b64(road), places: [] };
  };
})();
