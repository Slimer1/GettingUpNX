// Ashland: screens, HUD, input and the main loop.
{
  const A = ASH, B = A.B, R = A.R, T = A.T;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const SAVE = "ashland.save.v2", GR = A.GRID, TS = 1 / A.GRID, HS = () => B.hub.size;
  const ui = A.ui = { rot: 0, cat: "home", place: null, sel: null, hx: null, hy: null, line: null, showRad: true, radMode: 0 };
  let G = null, world = null, lastSave = 0;

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } },
    set(v) { try { localStorage.setItem(SAVE, JSON.stringify(v)); return true; } catch { return false; } },
  };

  // ---------- screens ----------
  const show = (id, on = true) => { $(id).hidden = !on; };
  const title = () => {
    G = null; world = null; ui.pick = null; ui.place = null; ui.sel = null;
    show("hud", false); show("pickBar", false); show("choose", false); show("country", false); show("title");
    $("btnContinue").hidden = !store.get();
    backdrop();
  };
  // Title backdrop: a slowly drifting random wasteland.
  function backdrop() {
    const w = A.buildWorld(A.randomMap(42));
    R.setWorld(w); world = w;
    R.cam.x = 80; R.cam.y = 80; R.cam.z = 1.1; R.cam.rot = 0.6; R.clampCam();
  }

  $("btnNew").onclick = () => { show("title", false); show("choose"); fillCountries(); fillMaps(); };
  $("btnContinue").onclick = async () => {
    const s = store.get(); if (!s) return;
    try { startGame(await A.deserialize(s)); } catch (e) { modal(`<h2>Could not load</h2><p>${esc(e.message)}</p><div class="row"><button data-close="modal">OK</button></div>`); }
  };
  $("btnHelp").onclick = () => help();
  document.addEventListener("click", e => { const c = e.target.closest("[data-close]"); if (c) { show(c.dataset.close, false); if (c.dataset.close === "choose") show("title"); } });

  let mapsFilled = false;
  async function fillMaps() {
    if (mapsFilled) return; mapsFilled = true;
    const list = $("mapList");
    const ids = [...A.PRESET_IDS, "random"];
    list.innerHTML = ids.map(id => `<button class="mapcard" data-map="${id}"><span class="ph"></span><div><b>${id === "random" ? "Random wasteland" : "…"}</b><span>${id === "random" ? "A made-up place, different every time." : "Loading map"}</span></div></button>`).join("");
    for (const btn of list.children) btn.onclick = () => chooseMap(btn.dataset.map);
    for (const id of ids) {
      const btn = list.querySelector(`[data-map="${id}"]`);
      try {
        const d = id === "random" ? A.randomMap(1234) : await A.loadPreset(id);
        const w = A.buildWorld(d);
        btn.querySelector(".ph").replaceWith(R.thumb(w, 240));
        if (id !== "random") { btn.querySelector("b").textContent = d.name; btn.querySelector("div span").textContent = d.blurb; }
      } catch { btn.querySelector("div span").textContent = "Map file missing"; }
    }
  }

  async function chooseMap(id) {
    let d = id === "random" ? A.randomMap((Math.random() * 1e9) | 0) : await A.loadPreset(id);
    ui.found = null;
    // a baked British city is a region of the country map, so it can grow into the regions around it
    if (d.lat && d.lat > 49.8 && d.lat < 58.8 && d.lon > -8.3 && d.lon < 2) {
      try { const C = await A.loadCountry("gb"), p = A.llToCell(C, d.lat, d.lon), rx = Math.floor(p.x / 4), ry = Math.floor(p.y / 4); d = { ...d, region: { c: "gb", rx, ry } }; ui.found = { nation: newNation("gb"), key: A.regionKey(rx, ry) }; } catch {}
    }
    beginPick(d);
  }

  function beginPick(d) {
    world = A.buildWorld(d);
    R.setWorld(world); R.walkers = [];
    show("choose", false); show("hud", false);
    ui.pick = bestSpot(world);
    R.cam.x = (ui.pick.x + HS() / 2) * TS; R.cam.y = (ui.pick.y + HS() / 2) * TS; R.cam.z = 1.2; R.clampCam();
    $("pickName").textContent = world.name;
    show("pickBar");
    pickInfo();
  }
  // Suggest a camp spot with water, wood and ruins nearby and little radiation
  function bestSpot(W) {
    let best = { x: W.w / 2 - HS() / 2, y: W.h / 2 - HS() / 2 }, bs = -1e9;
    for (let y = 15 * GR; y < W.h - 15 * GR; y += 3 * GR) for (let x = 15 * GR; x < W.w - 15 * GR; x += 3 * GR) {
      const s = scoreSpot(W, x, y); if (s > bs) { bs = s; best = { x, y }; }
    }
    return best;
  }
  function survey(W, x, y) {
    const r = A.TIERS[0].radius, hs = HS(), cx = x + hs / 2, cy = y + hs / 2, out = { water: 0, wood: 0, ruin: 0, farm: 0, rad: 0, n: 0, blocked: false };
    for (let yy = Math.floor(cy - r); yy <= cy + r; yy++) for (let xx = Math.floor(cx - r); xx <= cx + r; xx++) {
      if (xx < 0 || yy < 0 || xx >= W.w || yy >= W.h || (xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 > r * r) continue;
      const i = yy * W.w + xx, c = W.cover[i]; out.n++;
      if (c === T.WATER) out.water++; if (c === T.FOREST || c === T.SCRUB) out.wood++; if (c === T.RUIN_L || c === T.RUIN_D) out.ruin++; if (c === T.FARM) out.farm++;
      out.rad += W.rad[i];
    }
    for (let yy = y; yy < y + hs; yy++) for (let xx = x; xx < x + hs; xx++) if (W.cover[yy * W.w + xx] === T.WATER) out.blocked = true;
    out.rad /= Math.max(1, out.n);
    for (const k of ["water", "wood", "ruin", "farm"]) out[k] /= GR * GR; // in source-map tiles, so the thresholds below hold
    return out;
  }
  const scoreSpot = (W, x, y) => { const s = survey(W, x, y); if (s.blocked) return -1e9; return Math.min(s.water, 12) * 3 + Math.min(s.wood, 40) * 1.5 + Math.min(s.ruin, 60) + s.farm * 0.8 - s.rad * 2; };
  function pickInfo() {
    const s = survey(world, ui.pick.x, ui.pick.y);
    const rate = (v, lo, hi) => v >= hi ? "plenty" : v >= lo ? "some" : "none";
    $("pickInfo").textContent = s.blocked ? "You can't camp on water." :
      `Water: ${rate(s.water, 1, 8)} · Wood: ${rate(s.wood, 5, 30)} · Ruins: ${rate(s.ruin, 8, 50)} · Radiation: ${s.rad > 40 ? "high" : s.rad > 8 ? "low" : "none"}`;
    $("btnCamp").disabled = s.blocked;
  }
  $("btnPickBack").onclick = () => {
    show("pickBar", false); ui.pick = null;
    const f = ui.found; ui.found = null;
    if (f && f.from) { startGame(f.from); openCountry(f.C, "game"); return; } // changed their mind about a new settlement
    if (f && f.C) { openCountry(f.C, "start"); return; }
    show("choose");
  };
  $("btnCamp").onclick = async () => {
    const p = ui.pick; ui.pick = null; show("pickBar", false);
    const f = ui.found; ui.found = null;
    const g = A.newGame(world, Math.round(p.x), Math.round(p.y));
    if (f) {
      if (f.from) { // settlers leave the old region for the new one
        const o = f.from; o.pop -= FOUND.pop; for (const [r, n] of Object.entries(FOUND.res)) o.res[r] -= n;
        g.tech = [...o.tech]; g.res.caps = 50;
        A.say(o, `${FOUND.pop} settlers left for ${world.name}.`, "good");
        f.nation.regions[A.regionKey(o.world.region.rx, o.world.region.ry)] = summary(o);
        await regionStore.set(f.nation.id + ":" + A.regionKey(o.world.region.rx, o.world.region.ry), A.serialize(o));
      } else regionStore.clear(); // a new country: forget the regions of an old one
      g.nation = f.nation; f.nation.cur = f.key; f.nation.regions[f.key] = summary(g);
    }
    startGame(g);
    tip(f && f.from ? `Your settlers made camp in ${world.name}. Each region keeps its own stores; time stops in the regions you're not in.` : "Build a rain catcher, a scavenger post and a woodcutter first. Tents bring more people.");
  };

  // ---------- the country ----------
  const FOUND = { pop: 10, res: { wood: 60, scrap: 40, food: 40, water: 40 } };   // what a new settlement takes from the old one
  const MAX_REGIONS = [1, 1, 1, 2, 4, 99];                                          // regions a nation can hold, by its best tier
  const newNation = c => ({ c, id: Math.random().toString(36).slice(2, 9), cur: null, regions: {} });
  const resName = r => (A.RES.find(x => x.id === r)?.name || r).toLowerCase();
  const summary = g => ({ name: g.world.name, tier: g.tier, pop: g.pop, day: Math.floor(g.day) });
  // region saves are big, so they live in IndexedDB (localStorage holds only the region being played)
  const regionStore = (() => {
    let dbp = null;
    const db = () => dbp ||= new Promise((ok, fail) => { const r = indexedDB.open("ashland", 1); r.onupgradeneeded = () => r.result.createObjectStore("regions"); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
    const late = ms => new Promise((_, fail) => setTimeout(() => fail(new Error("storage timed out")), ms));
    const tx = (mode, f) => Promise.race([late(8000), db()]).then(d => new Promise((ok, fail) => { const t = d.transaction("regions", mode), q = f(t.objectStore("regions")); t.oncomplete = () => ok(q.result); t.onerror = () => fail(t.error); }));
    const LS = k => "ashland.r." + k;
    return {
      get: k => tx("readonly", st => st.get(k)).then(v => v ?? JSON.parse(localStorage.getItem(LS(k)) || "null")).catch(() => { try { return JSON.parse(localStorage.getItem(LS(k))); } catch { return null; } }),
      set: (k, v) => tx("readwrite", st => st.put(v, k)).then(() => true).catch(() => { try { localStorage.setItem(LS(k), JSON.stringify(v)); return true; } catch { return false; } }),
      clear: () => tx("readwrite", st => st.clear()).catch(() => {}),
    };
  })();

  let countriesFilled = false;
  function fillCountries() {
    if (countriesFilled) return; countriesFilled = true;
    const list = $("countryList");
    const cards = [["gb", "Great Britain", "Every region from Cornwall to Caithness, baked from real maps."], ["rand", "Random country", "A made-up island nation, different every time."]];
    list.innerHTML = cards.map(([id, n, b]) => `<button class="mapcard" data-country="${id}"><span class="ph"></span><div><b>${n}</b><span>${b}</span></div></button>`).join("");
    for (const btn of list.children) btn.onclick = async () => {
      const id = btn.dataset.country === "rand" ? "rand-" + ((Math.random() * 1e6) | 0) : btn.dataset.country;
      try { openCountry(await A.loadCountry(id), "start"); } catch (e) { toast(e.message, "warn"); }
    };
    (async () => {
      for (const [id] of cards) try {
        const C = await A.loadCountry(id === "rand" ? "rand-7" : id), c = countryImage(C), t = document.createElement("canvas");
        t.width = 240; t.height = 150; const g = t.getContext("2d"), k = Math.max(240 / C.w, 150 / C.h);
        g.drawImage(c, (240 - C.w * k) / 2, (150 - C.h * k) / 2, C.w * k, C.h * k);
        list.querySelector(`[data-country="${id}"] .ph`).replaceWith(t);
      } catch {}
    })();
  }

  // the overview drawn once: wasteland colours with hill shading
  function countryImage(C) {
    if (C._img) return C._img;
    const c = document.createElement("canvas"); c.width = C.w; c.height = C.h;
    const g = c.getContext("2d"), im = g.createImageData(C.w, C.h), d = im.data;
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (let y = 0; y < C.h; y++) for (let x = 0; x < C.w; x++) {
      const i = y * C.w + x, f = k => C[k][i] / 255, e = f("elev");
      let col = mix([150, 128, 88], [118, 104, 86], e);
      col = mix(col, [168, 150, 90], f("crop") * 0.8);
      col = mix(col, [84, 98, 60], f("tree"));
      col = mix(col, [96, 104, 84], f("wet") * 0.8);
      col = mix(col, [150, 146, 138], f("bare") * 0.6);
      col = mix(col, [92, 80, 74], f("built"));
      const ex = C.elev[Math.max(0, y - 1) * C.w + Math.max(0, x - 1)] / 255;
      const sh = 1 + Math.max(-0.25, Math.min(0.25, (e - ex) * 1.4));
      col = col.map(v => v * sh);
      col = mix(col, [38, 56, 66], Math.min(1, f("water") * 1.3));
      d.set([col[0], col[1], col[2], 255], i * 4);
    }
    g.putImageData(im, 0, 0);
    return (C._img = c);
  }

  const cs = { C: null, mode: "start", sel: null, z: 4, x: 0, y: 0 };
  function openCountry(C, mode) {
    Object.assign(cs, { C, mode, sel: null });
    show("choose", false); show("country");
    $("cTitle").textContent = C.name;
    const cvs = $("cMap"), r = cvs.getBoundingClientRect();
    const n = G && G.nation, cur = n && n.cur ? n.cur.split(",").map(Number) : null;
    if (cur) { cs.x = cur[0] * 4 + 2; cs.y = cur[1] * 4 + 2; cs.z = Math.max(5, r.height / 60); cs.sel = cur; }
    else { cs.x = C.w / 2; cs.y = C.h / 2; cs.z = Math.min(r.width / C.w, r.height / C.h) * 0.95; }
    drawCountry(); countryInfo();
  }
  const claimed = () => (G && G.nation && cs.mode === "game" ? G.nation.regions : {});
  const bestTier = () => Math.max(G ? G.tier : 0, ...Object.values(claimed()).map(r => r.tier));
  const touches = (rx, ry) => Object.keys(claimed()).some(k => { const [a, b] = k.split(",").map(Number); return Math.abs(a - rx) + Math.abs(b - ry) === 1; });
  function drawCountry() {
    const cvs = $("cMap"), C = cs.C; if (!C || $("country").hidden) return;
    const r = cvs.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    cvs.width = Math.round(r.width * dpr); cvs.height = Math.round(r.height * dpr);
    const g = cvs.getContext("2d"), z = cs.z;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#1d2a30"; g.fillRect(0, 0, r.width, r.height);
    const ox = r.width / 2 - cs.x * z, oy = r.height / 2 - cs.y * z;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(countryImage(C), ox, oy, C.w * z, C.h * z);
    const rz = z * 4;
    if (rz >= 10) { // the region grid
      g.strokeStyle = "rgba(255,240,210,0.13)"; g.lineWidth = 1; g.beginPath();
      for (let x = 0; x <= C.rw; x++) { g.moveTo(ox + x * rz, oy); g.lineTo(ox + x * rz, oy + C.h * z); }
      for (let y = 0; y <= C.rh; y++) { g.moveTo(ox, oy + y * rz); g.lineTo(ox + C.w * z, oy + y * rz); }
      g.stroke();
    }
    const box = (rx, ry, fill, stroke, w = 2, dash) => {
      g.setLineDash(dash || []);
      if (fill) { g.fillStyle = fill; g.fillRect(ox + rx * rz, oy + ry * rz, rz, rz); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.strokeRect(ox + rx * rz + w / 2, oy + ry * rz + w / 2, rz - w, rz - w); }
      g.setLineDash([]);
    };
    const cl = claimed(), canMore = cs.mode === "game" && Object.keys(cl).length < MAX_REGIONS[bestTier()];
    if (canMore) for (const k in cl) { const [a, b] = k.split(",").map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cl[A.regionKey(a + dx, b + dy)] && A.regionInfo(C, a + dx, b + dy).playable) box(a + dx, b + dy, null, "rgba(255,230,160,0.55)", 1.5, [4, 3]); }
    for (const k in cl) { const [a, b] = k.split(",").map(Number); box(a, b, "rgba(120,200,90,0.3)", k === G.nation.cur ? "#f0a040" : "#9be07a", 2); }
    if (cs.sel) box(cs.sel[0], cs.sel[1], null, "#fff", 2.5);
    // towns
    g.textAlign = "center"; g.font = "600 12px system-ui, sans-serif";
    for (const t of C.cities) {
      const x = ox + t.x * z, y = oy + t.y * z, show = z * (t.size + 1) >= 8 || t.size >= 5;
      if (x < -50 || y < -20 || x > r.width + 50 || y > r.height + 20) continue;
      g.fillStyle = "#2b211a"; g.beginPath(); g.arc(x, y, 1.5 + t.size * 0.7, 0, 7); g.fill();
      g.fillStyle = "#e8d6b0"; g.beginPath(); g.arc(x, y, 0.7 + t.size * 0.45, 0, 7); g.fill();
      if (show) { g.lineWidth = 3; g.strokeStyle = "rgba(20,14,10,0.8)"; g.strokeText(t.name, x, y - 6 - t.size); g.fillText(t.name, x, y - 6 - t.size); }
    }
    for (const k in cl) { // your settlements
      const [a, b] = k.split(",").map(Number), x = ox + (a + 0.5) * rz, y = oy + (b + 0.5) * rz + (rz > 40 ? rz * 0.3 : 12);
      if (rz < 44) continue;
      g.font = "700 12px system-ui, sans-serif"; g.lineWidth = 3; g.strokeStyle = "rgba(20,14,10,0.85)"; g.fillStyle = "#bdf59e";
      const s2 = `${A.TIERS[cl[k].tier].name} · ${cl[k].pop}`; g.strokeText(s2, x, y); g.fillText(s2, x, y);
    }
  }
  function countryInfo() {
    const el = $("cInfo"), C = cs.C;
    if (!cs.sel) { el.innerHTML = `<p>${esc(C.blurb)}</p><p>${cs.mode === "start" ? "Tap a region to see what's there, then start your camp." : "Tap a region. Dashed squares are regions your people can settle next."}</p>`; return; }
    const [rx, ry] = cs.sel, s2 = A.regionInfo(C, rx, ry), k = A.regionKey(rx, ry), cl = claimed();
    const pc = v => Math.round(v * 100) + "%";
    let html = `<b>${esc(s2.name)}</b><p>${s2.kind} · land ${pc(s2.land)} · ruins ${pc(s2.built)} · woods ${pc(s2.tree)} · farmland ${pc(s2.crop)} · about ${s2.metres} m up${s2.preset ? " · detailed city map" : ""}</p>`;
    let btns = "";
    if (cs.mode === "start") btns = s2.playable ? `<button class="primary" id="cGo">Start here</button>` : `<span class="msg">Too much sea to build on.</span>`;
    else if (cl[k]) {
      const r2 = cl[k];
      html += `<p>Your ${A.TIERS[r2.tier].name.toLowerCase()}: ${r2.pop} people, day ${r2.day + 1}.</p>`;
      btns = k === G.nation.cur ? `<span class="msg">You are here.</span>` : `<button class="primary" id="cGo">Go there</button>`;
    } else if (!s2.playable) btns = `<span class="msg">Too much sea to build on.</span>`;
    else if (!touches(rx, ry)) btns = `<span class="msg">Settle a region next to this one first.</span>`;
    else if (Object.keys(cl).length >= MAX_REGIONS[bestTier()]) {
      const nt = MAX_REGIONS.findIndex(m => m > Object.keys(cl).length);
      btns = `<span class="msg">Grow into a ${A.TIERS[nt].name.toLowerCase()} to settle more regions.</span>`;
    } else {
      const lack = G.pop - FOUND.pop < 5 ? "people" : Object.entries(FOUND.res).find(([r, n]) => (G.res[r] || 0) < n)?.[0];
      const cost = `${FOUND.pop} people, ` + Object.entries(FOUND.res).map(([r, n]) => `${n} ${resName(r) || r}`).join(", ");
      btns = `<button class="primary" id="cGo" ${lack ? "disabled" : ""}>Send settlers</button><span class="msg">${lack ? "Not enough " + (resName(lack) || lack) + " in " + esc(world.name) + ". " : ""}Costs ${cost} from ${esc(world.name)}.</span>`;
    }
    el.innerHTML = html + `<div class="row">${btns}</div>`;
    const go = $("cGo"); if (go) go.onclick = () => regionGo(rx, ry);
  }
  async function regionGo(rx, ry) {
    const C = cs.C, k = A.regionKey(rx, ry), cl = claimed();
    show("country", false);
    if (cs.mode === "start") { ui.found = { nation: newNation(C.id), key: k, C }; beginPick(await A.regionSource(C, rx, ry)); return; }
    const n = G.nation;
    n.regions[n.cur] = summary(G);
    await regionStore.set(n.id + ":" + n.cur, A.serialize(G));
    if (cl[k]) { // go to one of your other settlements
      const S = await regionStore.get(n.id + ":" + k);
      if (!S) { toast("That region's save is missing.", "warn"); openCountry(C, "game"); return; }
      const g = await A.deserialize(S), tech = new Set([...g.tech, ...G.tech]);
      g.tech = [...tech]; g.nation = n; n.cur = k;
      startGame(g); return;
    }
    ui.found = { nation: n, key: k, C, from: G };
    G = A.G = null; ui.place = null; ui.sel = null; $("info").hidden = true; // the old region waits while the camp spot is chosen
    beginPick(await A.regionSource(C, rx, ry));
  }
  // dragging, pinching and tapping the country map
  {
    const cvs = $("cMap"), pts = new Map(); let moved = 0, pinch = 0;
    const toCell = (e) => { const r = cvs.getBoundingClientRect(); return { x: cs.x + (e.clientX - r.left - r.width / 2) / cs.z, y: cs.y + (e.clientY - r.top - r.height / 2) / cs.z }; };
    const zoom = (f) => { cs.z = Math.max(1, Math.min(80, cs.z * f)); drawCountry(); };
    cvs.addEventListener("pointerdown", e => { cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
    cvs.addEventListener("pointermove", e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) { cs.x -= dx / cs.z; cs.y -= dy / cs.z; drawCountry(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(d / pinch); pinch = d; }
    });
    const up = e => {
      if (pts.size === 1 && moved < 8) { const c = toCell(e), rx = Math.floor(c.x / 4), ry = Math.floor(c.y / 4); if (rx >= 0 && ry >= 0 && rx < cs.C.rw && ry < cs.C.rh) { cs.sel = [rx, ry]; drawCountry(); countryInfo(); } }
      pts.delete(e.pointerId); pinch = 0;
    };
    cvs.addEventListener("pointerup", up); cvs.addEventListener("pointercancel", e => { pts.delete(e.pointerId); pinch = 0; });
    cvs.addEventListener("wheel", e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    $("cIn").onclick = () => zoom(1.5); $("cOut").onclick = () => zoom(1 / 1.5);
    $("cClose").onclick = () => { show("country", false); if (!G) show("choose"); };
    addEventListener("resize", drawCountry);
  }
  $("btnCountry").onclick = async () => { try { openCountry(await A.loadCountry(G.nation.c), "game"); } catch (e) { toast(e.message, "warn"); } };

  // Anywhere on Earth
  $("btnGeo").onclick = () => {
    const m = $("liveMsg");
    if (!navigator.geolocation) { m.textContent = "Location isn't available here. Type the numbers instead."; return; }
    m.textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition(p => { $("lat").value = p.coords.latitude.toFixed(4); $("lon").value = p.coords.longitude.toFixed(4); m.textContent = "Found you. Build this map when ready."; },
      () => { m.textContent = "Location was refused or isn't available here. Type the numbers instead."; }, { timeout: 15000 });
  };
  $("btnLive").onclick = async () => {
    const lat = parseFloat($("lat").value), lon = parseFloat($("lon").value), m = $("liveMsg");
    if (!(Math.abs(lat) <= 85) || !(Math.abs(lon) <= 180)) { m.textContent = "Enter a latitude (-85 to 85) and a longitude (-180 to 180)."; return; }
    $("btnLive").disabled = true;
    try { const d = await A.fetchLive(lat, lon, t => { m.textContent = t + "…"; }); m.textContent = ""; beginPick(d); }
    catch (e) { m.textContent = (e.message || "Failed") + (location.protocol.startsWith("http") ? " (in a web preview, live maps may be blocked; the Android app can fetch them)" : ""); }
    $("btnLive").disabled = false;
  };

  // ---------- game ----------
  function startGame(g) {
    G = A.G = g; world = g.world;
    R.setWorld(world); R.walkers = []; R.hidePick();
    const hc = A.hubC(G); R.cam.x = hc.x * TS; R.cam.y = hc.y * TS; R.cam.z = 2.6; R.clampCam();
    show("title", false); show("choose", false); show("hud");
    ui.cat = "home"; ui.place = null; ui.sel = null; $("info").hidden = true; placeBar();
    $("hName").textContent = world.name;
    $("btnCountry").hidden = !G.nation;
    buildCats(); buildCards(); setSpeed(G.speed || 1);
    A.onLog = l => toast(l.text, l.kind);
    save();
  }

  function save() {
    if (!G) return;
    if (G.nation && G.nation.cur) G.nation.regions[G.nation.cur] = summary(G);
    if (!store.set(A.serialize(G))) toast("Could not save in this browser.", "warn");
    lastSave = performance.now();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });

  // ---------- icons (24x24 SVG, drawn in the resource's colour) ----------
  const ICONS = {
    food: '<path d="M4 11c0-4 3.6-6 8-6s8 2 8 6c0 1.2-.8 1.8-1.6 2V18a1 1 0 0 1-1 1H6.6a1 1 0 0 1-1-1v-5C4.8 12.8 4 12.2 4 11z"/><path d="M9 8.5l1.2 2M12.5 8l1 2.2M16 8.6l.8 2" stroke="#1b1610" stroke-width="1.3" stroke-linecap="round" fill="none"/>',
    water: '<path d="M12 3c3 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.8 6-11z"/><path d="M9.2 14.5a3 3 0 0 0 2.4 2.7" stroke="#e8f6ff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".7"/>',
    wood: '<rect x="3" y="8" width="15" height="8" rx="1.5"/><ellipse cx="18" cy="12" rx="3.2" ry="4"/><ellipse cx="18" cy="12" rx="1.6" ry="2" fill="#1b1610" opacity=".35"/><path d="M6 10.5h7M8 13.5h7" stroke="#1b1610" stroke-width="1" opacity=".4"/>',
    scrap: '<path d="M3 17l3-8 5 2 2-5 6 3 2 8-6 2-5-1z"/><circle cx="9" cy="14" r="1.2" fill="#1b1610" opacity=".5"/><circle cx="15" cy="12" r="1.2" fill="#1b1610" opacity=".5"/>',
    parts: '<path d="M10.3 2.5h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8-2.6-.5v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8z"/><circle cx="12" cy="12" r="3.2" fill="#1b1610"/>',
    meds: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M9 6V4h6v2" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 9v7M8.5 12.5h7" stroke="#fff" stroke-width="2.4"/>',
    caps: '<path d="M12 2l1.6 1.8 2.3-.8.6 2.4 2.4.6-.8 2.3L20 10l-1.8 1.6.8 2.3-2.4.6-.6 2.4-2.3-.8L12 18l-1.6-1.8-2.3.8-.6-2.4-2.4-.6.8-2.3L4 10l1.8-1.6-.8-2.3 2.4-.6.6-2.4 2.3.8z" transform="translate(0 2)"/><circle cx="12" cy="12" r="4" fill="#1b1610" opacity=".3"/>',
    people: '<circle cx="9" cy="7.5" r="3.2"/><path d="M3 20c0-4 2.7-6.5 6-6.5s6 2.5 6 6.5z"/><circle cx="17" cy="8.5" r="2.6" opacity=".75"/><path d="M14.5 13.6c.8-.4 1.6-.6 2.5-.6 2.6 0 4.5 2.2 4.5 6h-5" opacity=".75"/>',
    jobless: '<circle cx="10" cy="7" r="3.3"/><path d="M4 21c0-4.4 2.7-7.2 6-7.2s6 2.8 6 7.2z"/><path d="M16.5 4.5a2.7 2.7 0 1 1 3.6 2.6c-.8.3-1.1.8-1.1 1.6v.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="19" cy="12" r="1.1"/>',
    happy: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.3" fill="#1b1610"/><circle cx="15" cy="10" r="1.3" fill="#1b1610"/><path d="M8 14c1.2 2 6.8 2 8 0" stroke="#1b1610" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
    sad: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.3" fill="#1b1610"/><circle cx="15" cy="10" r="1.3" fill="#1b1610"/><path d="M8 16.5c1.2-2 6.8-2 8 0" stroke="#1b1610" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
    sick: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10" stroke="#1b1610" stroke-width="3"/>',
    power: '<path d="M13.5 2L5 13.5h6L9.5 22 19 9.5h-6z"/>',
    defence: '<path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z"/><path d="M12 5v14" stroke="#1b1610" stroke-width="1.2" opacity=".4"/>',
    dirty: '<path d="M12 3c3 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.8 6-11z"/><circle cx="12" cy="14" r="1.4" fill="#1b1610"/><path d="M12 14l-2.6-3M12 14l2.6-3M12 14v3.6" stroke="#1b1610" stroke-width="1.4"/>',
    research: '<path d="M9 3h6v2h-1v4.6l5.4 8.6A2 2 0 0 1 17.7 21H6.3a2 2 0 0 1-1.7-2.8L10 9.6V5H9z"/><path d="M7.2 16h9.6" stroke="#1b1610" stroke-width="1.2" opacity=".45"/><circle cx="10.5" cy="18" r="1" fill="#1b1610" opacity=".5"/><circle cx="13.5" cy="17.5" r=".8" fill="#1b1610" opacity=".5"/>',
    build: '<path d="M13 3l6 6-2.2 2.2-2-2L8 16l-2-2 6.8-6.8-1.9-1.9z"/><path d="M7.5 15.5l-4 4 1.5 1.5 4-4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    job: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5.5h6V8" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3 13h18" stroke="#1b1610" stroke-width="1.2" opacity=".5"/>',
    iso: '<path d="M8 3h8v3l-1 1v12a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V7L8 6z"/><circle cx="12" cy="13" r="3.2" fill="#1b1610"/><path d="M12 13l-1.9-2.6M12 13l1.9-2.6M12 13v3" stroke="currentColor" stroke-width="1.3"/>',
    well: '<path d="M12 20.5l-1.3-1.2C5.6 14.7 3 12.3 3 8.9 3 6.1 5.1 4 7.8 4c1.6 0 3.1.7 4.2 1.9C13.1 4.7 14.6 4 16.2 4 18.9 4 21 6.1 21 8.9c0 3.4-2.6 5.8-7.7 10.4z"/><path d="M6 11h3l1.5-3 2 6 1.5-3h4" stroke="#1b1610" stroke-width="1.5" fill="none" stroke-linejoin="round"/>',
    storage: '<path d="M3 8l9-4 9 4v11H3z"/><rect x="7" y="11" width="10" height="8" fill="#1b1610" opacity=".35"/><path d="M7 13.5h10M7 16h10" stroke="#1b1610" stroke-width="1" opacity=".5"/>',
  };
  const icon = (k, col) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" style="color:${col}" fill="currentColor">${ICONS[k] || ""}</svg>`;
  const resCol = r => (A.RES.find(x => x.id === r) || {}).col || "#ccc";
  A.icon = icon;

  // ---------- HUD ----------
  const RES_SHOW = ["food", "water", "wood", "scrap", "parts", "meds", "iso", "caps", "research"];
  function hud() {
    const s = G.stats, r = s.rates || {};
    const day = Math.floor(G.day) + 1, mins = Math.floor((G.day % 1) * 1440), hr = Math.floor(mins / 60), mn = Math.floor(mins % 60 / 5) * 5;
    $("hTier").textContent = A.TIERS[G.tier].name + (G.day < G.ev.stormUntil ? " · rad storm" : "");
    $("hClock").innerHTML = `Day ${day}<br>${String(hr).padStart(2, "0")}:${String(mn).padStart(2, "0")}`;
    const chip = (col, v, sub, cls = "", lab = "", ic = "", key = "") => `<div class="chip ${cls}" title="${lab}"${key ? ` data-chip="${key}" role="button" tabindex="0"` : ""}>${icon(ic, col)}<span>${v}</span><small class="${sub.c || ""}">${sub.t}</small></div>`;
    const rate = v => ({ t: (v >= 0 ? "+" : "") + (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)) + "/d", c: v > 0.05 ? "up" : v < -0.05 ? "down" : "" });
    const w = A.workforce(G);
    let h = chip("#e8d8b0", `${G.pop}/${s.beds}`, { t: "people" }, "", "People / beds (tap for details)", "people", "pop");
    h += chip(w.jobless ? "#e8b64a" : "#9cc65a", w.jobless, { t: w.open > 0 ? `${w.open} jobs open` : w.jobless ? "no job" : "all working" }, w.idle > 0 && w.idle >= G.pop * 0.25 ? "warn" : "", "Settlers without a job (tap for details)", "jobless", "pop");
    h += chip(G.happy > 60 ? "#9cc65a" : G.happy > 35 ? "#e8b64a" : "#e0563e", Math.round(G.happy) + "%", { t: "happy" }, G.happy < 30 ? "alert" : "", "Happiness", G.happy >= 40 ? "happy" : "sad");
    const wl = G.well ?? 10;
    h += chip(wl >= 13 ? "#9cc65a" : wl >= 8 ? "#e8b64a" : "#e0563e", `${Math.round(wl)}/${A.WELL_MAX}`, { t: "wellbeing" }, wl < 6 ? "alert" : "", "Wellbeing: higher means faster work and longer lives (tap for details)", "well", "well");
    if (G.sick >= 1) h += chip("#e0605a", Math.round(G.sick), { t: "sick" }, G.sick > G.pop * 0.2 ? "alert" : "", "Sick", "sick");
    for (const k of RES_SHOW) {
      if (k === "research" && !G.res.research && !(s.rates || {}).research && !G.tech.length) continue;
      if (k === "iso" && !G.res.iso && !G.blds.some(o => B[o.k].scrub || o.k === "reactor")) continue;
      const v = G.res[k] || 0, low = (k === "food" || k === "water") && v < G.pop * 1.5;
      h += chip(resCol(k), Math.floor(v), k === "caps" ? { t: "caps" } : k === "research" ? { t: `+${(r.research || 0).toFixed(1)}/d`, c: r.research > 0 ? "up" : "" } : rate(r[k] || 0), low ? "alert" : "", A.RES.find(x => x.id === k).name, k);
    }
    h += chip("#f0d060", `${Math.round(s.power)}/${Math.round(s.powerUse)}`, { t: "power" }, s.powerUse > s.power + 0.5 ? "alert" : "", "Power made / used", "power");
    h += chip("#8aa0b0", Math.round(s.def), { t: "defence" }, s.def < A.raidStrength(G, G.ev.raid) ? "alert" : "", "Defence", "defence");
    h += chip(s.dirty > 0.05 ? "#9cb04a" : "#5fa3b8", (s.dirty > 0.05 ? Math.round(s.dirty * 100) + "%" : "clean"), { t: "dirty water" }, s.dirty > 0.4 ? "alert" : "", "Share of drinking water that is dirty", "dirty");
    h += chip("#b8a888", G.stats.cap, { t: "storage" }, "", "Storage per resource", "storage");
    if ($("hRes").dataset.h !== h) { $("hRes").innerHTML = h; $("hRes").dataset.h = h; }
    const need = A.tierNeeds(G), next = A.TIERS[G.tier + 1];
    const tb = $("btnTier");
    if (next && !G.won) { tb.hidden = false; tb.textContent = need.length ? `Next: ${next.name}` : `Become a ${next.name}!`; tb.classList.toggle("ready", !need.length); }
    else tb.hidden = !G.won ? true : false, tb.textContent = "Nation founded";
    $("btnTrade").hidden = !A.canTrade(G);
    $("btnTech").hidden = G.tier < 1 && !G.res.research;
    $("btnTech").classList.toggle("ready", A.TECH.some(t => !A.canResearch(G, t.id)));
    $("btnTrade").textContent = G.day < G.ev.caravanUntil ? "Caravan: trade" : "Market";
    $("btnRad").classList.toggle("on", !!ui.radMode);
    const RADN = ["Radiation", "Radiation: ground", "Radiation: air", "Radiation: water"];
    const wd = G.wind ? " · wind " + ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][Math.round(((G.wind.a % 6.283 + 6.283) % 6.283) / 0.7854) % 8] : "";
    const rt = RADN[ui.radMode || 0] + (ui.radMode === 2 ? wd : "");
    if ($("btnRad").textContent !== rt) $("btnRad").textContent = rt;
    // affordability on cards
    for (const c of $("cards").children) {
      const k = c.dataset.k, b = B[k];
      const poor = Object.entries(b.cost || {}).some(([r2, v]) => G.res[r2] < v);
      c.classList.toggle("poor", poor); c.classList.toggle("locked", b.tier > G.tier);
    }
    if (ui.sel) info();
  }

  // speed
  const setSpeed = v => { if (!G) return; G.speed = v; for (const b of document.querySelectorAll("[data-speed]")) b.classList.toggle("on", +b.dataset.speed === v); };
  for (const b of document.querySelectorAll("[data-speed]")) b.onclick = () => setSpeed(+b.dataset.speed);

  // build menu
  function buildCats() {
    $("cats").innerHTML = A.CATS.map(c => `<button role="tab" data-cat="${c.id}" class="${c.id === ui.cat ? "on" : ""}">${c.name}</button>`).join("");
    for (const b of $("cats").children) b.onclick = () => { ui.cat = b.dataset.cat; buildCats(); buildCards(); };
  }
  const costStr = c => Object.entries(c || {}).map(([r, v]) => `<span class="cost">${icon(r, resCol(r))}${v}</span>`).join(" ") || "free";
  const costText = b => costStr(b.cost);
  function buildCards() {
    const ks = A.ORDER.filter(k => B[k].cat === ui.cat);
    const TOOL = { road: "═", clear: "⛏", remove: "✕" };
    $("cards").innerHTML = ks.map(k => { const b = B[k]; return `<button class="card ${ui.place === k ? "on" : ""}" data-k="${k}">${TOOL[k] ? `<i class="tool ${k}">${TOOL[k]}</i>` : `<img alt="" src="${R.icon(k)}">`}<b>${b.name}</b><span>${b.tier > (G?.tier ?? 0) ? "Needs " + A.TIERS[b.tier].name : costText(b)}</span></button>`; }).join("");
    for (const c of $("cards").children) c.onclick = () => selectTool(c.dataset.k);
  }
  function selectTool(k) {
    const b = B[k];
    if (b.tier > G.tier) { toast(`${b.name} unlocks when you become a ${A.TIERS[b.tier].name}.`, "warn"); return; }
    ui.place = ui.place === k ? null : k; ui.sel = null; ui.line = null; ui.hx = null; ui.locked = false; $("info").hidden = true;
    if (ui.place) { ui.hx = Math.round(R.cam.x * GR - b.size / 2); ui.hy = Math.round(R.cam.y * GR - b.size / 2); }
    placeBar(); buildCards(); descCard();
  }
  // what a building does, before it is built: shown when it is picked in the build menu
  const resIcon = (r, v) => `${icon(r, resCol(r))}${v} ${(A.RES.find(x => x.id === r) || { name: r }).name.toLowerCase()}`;
  function facts(k) {
    const b = B[k], f = [];
    if (b.tool || b.line) return "";
    f.push(`Size ${b.size}×${b.size}`);
    if (b.jobs) f.push(`${b.jobs} worker${b.jobs > 1 ? "s" : ""}`);
    if (b.make) f.push("Makes " + Object.entries(b.make).map(([r, v]) => resIcon(r, k === "scrubber" ? "up to " + v : v)).join(", ") + " a day");
    if (b.use) f.push("Uses " + Object.entries(b.use).map(([r, v]) => resIcon(r, v)).join(", ") + " a day");
    if (A.ins(k).length) f.push("Holds " + A.ins(k).map(r => A.inCap(k, r) + " " + r).join(", ") + " to work with");
    if (A.outs(k).length) f.push("Holds " + A.outs(k).map(r => A.outCap(k, r) + " " + r).join(", ") + " until carried away");
    if (b.haul) f.push(`Each hauler carries ${A.HAUL_CARRY} at a time`);
    if (b.house) f.push(`${b.house} beds`);
    if (b.store) f.push(`+${b.store} storage`);
    if (b.power) f.push(b.power > 0 ? `Makes ${b.power} power` : `Needs ${-b.power} power`);
    if (b.def) f.push(`Defence ${b.def}`);
    if (b.joy) f.push(`+${b.joy} fun`);
    if (b.heal) f.push(`Treats ${b.heal} sick a day`);
    if (b.purify) f.push(`Cleans ${b.purify} water a day`);
    if (b.area) f.push(`Works ${b.area} tiles around it`);
    if (b.need === "shore") f.push("Must touch water");
    if (b.soil) f.push("Best on good soil");
    if (b.up) f.push(`Upgrades to ${B[b.up].name.toLowerCase()}`);
    return f.map(x => `<span>${x}</span>`).join("");
  }
  function descCard() {
    const el = $("bdesc"), k = ui.place;
    el.hidden = !k;
    if (!k) return;
    const b = B[k];
    if (el.dataset.k === k + ui.descShort) return;
    el.dataset.k = k + ui.descShort;
    el.innerHTML = `<b>${b.name}</b><p>${esc(b.desc || "")}</p><div class="facts">${facts(k)}</div>`;
    el.classList.toggle("short", !!ui.descShort);
  }
  $("bdesc").onclick = () => { ui.descShort = !ui.descShort; descCard(); };
  // Placing a building is two steps: tap to put the outline down, then drag it, nudge it with the arrows,
  // or tap somewhere else, and confirm with Build (or by tapping the outline again).
  const fine = () => ui.place && !B[ui.place].line;
  function placeBar() {
    descCard();
    const k = ui.place;
    $("placeBar").hidden = !k;
    if (!k) return;
    const b = B[k];
    $("nudge").hidden = !fine();
    let why = "";
    if (fine() && ui.hx != null) why = A.canPlace(G, k, ui.hx, ui.hy);
    const hint = b.rect ? "drag a box over ruins or trees" : b.line ? "drag over the map to paint it" : ui.locked ? "drag, nudge or turn ↻ it, then Build" : "tap where it should go";
    $("placeText").innerHTML = `<b>${b.name}</b> ${costText(b)}<br><small>${hint}</small>${why ? ` · <em>${esc(why)}</em>` : ""}`;
    $("btnPlaceBuild").disabled = !!why && !why.startsWith("Clear");
    $("btnPlaceBuild").textContent = why.startsWith("Clear") ? "Clear it" : "Build";
  }
  $("btnPlaceDone").onclick = () => { ui.place = null; ui.line = null; placeBar(); buildCards(); descCard(); };
  // screen directions to tile steps, for the current camera angle
  function screenStep(dir) {
    const rot = R.cam.rot, v = { u: [-Math.sin(rot), -Math.cos(rot)], d: [Math.sin(rot), Math.cos(rot)], r: [Math.cos(rot), -Math.sin(rot)], l: [-Math.cos(rot), Math.sin(rot)] }[dir];
    return Math.abs(v[0]) >= Math.abs(v[1]) ? [Math.sign(v[0]), 0] : [0, Math.sign(v[1])];
  }
  function nudge(dir) {
    if (!fine() || ui.hx == null) return;
    const [dx, dy] = screenStep(dir);
    ui.hx += dx; ui.hy += dy; ui.locked = true; placeBar();
  }
  for (const btn of document.querySelectorAll("[data-nudge]")) btn.onclick = () => nudge(btn.dataset.nudge);
  const turnGhost = (d = 1) => { if (!fine()) return; ui.rot = (ui.rot + d + 4) & 3; placeBar(); };
  $("btnPlaceTurn").onclick = () => turnGhost(1);
  $("btnPlaceBuild").onclick = () => buildHere();
  function buildHere() {
    if (!fine() || ui.hx == null) return;
    const k = ui.place, s = B[k].size, x = ui.hx, y = ui.hy;
    const why = A.build(G, k, x, y, ui.rot);
    if (why && why.startsWith("Clear")) {
      // mark the plot for clearing; the player builds once it's done
      let n = 0;
      for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) if (!A.build(G, "clear", xx, yy)) n++;
      toast(n ? `Marked ${n} tile${n > 1 ? "s" : ""} for clearing. Build the ${B[k].name.toLowerCase()} here once it's clear.` : why, "warn");
    } else if (why) toast(why, "warn");
    else { ui.locked = false; buildCards(); }
    placeBar();
  }
  const inGhost = t => fine() && ui.hx != null && t.x >= ui.hx - 0.75 && t.x < ui.hx + B[ui.place].size + 0.75 && t.y >= ui.hy - 0.75 && t.y < ui.hy + B[ui.place].size + 0.75;

  // info sheet for a building
  function info() {
    const o = ui.sel, el = $("info");
    if (!o || !G.blds.includes(o)) { el.hidden = true; ui.sel = null; return; }
    const b = B[o.k];
    const stat = (a, v) => `<div class="stat"><span>${a}</span><span>${v}</span></div>`;
    let h = `<h3>${b.name}</h3><p>${b.desc || ""}</p>`;
    const priRow = () => stat("Priority", `<span class="prio" role="group" aria-label="Priority">${["Low", "Normal", "High"].map((n, i) => `<button data-pri="${i}" class="${(o.pri ?? 1) === i ? "on" : ""}" aria-pressed="${(o.pri ?? 1) === i}">${n}</button>`).join("")}</span>`);
    if (o.built < 1) {
      const on = (G.crew || []).filter(a => a.site === o && a.st === "build").length, coming = (G.crew || []).filter(a => a.job && a.job.o === o).length;
      h += `<p>${o.upFrom ? "Upgrading from " + B[o.upFrom].name.toLowerCase() : "Being built"}</p><div class="bar1"><i style="width:${Math.round(o.built * 100)}%"></i></div>`;
      if (o.need && Object.keys(o.need).length) {
        h += stat("Materials on site", `<span class="stock">${Object.entries(o.need).map(([r, v]) => `<span>${icon(r, resCol(r))}${Math.floor(Math.min(v, (o.got || {})[r] || 0))} / ${v}</span>`).join("")}</span>`);
        const short = Object.entries(o.need).filter(([r, v]) => ((o.got || {})[r] || 0) < v && (G.res[r] || 0) < 1).map(([r]) => r);
        if (short.length) h += `<p class="note">Waiting: no ${short.join(" or ")} in the stores</p>`;
        else if (o.built >= A.matFrac(o) - 0.001) h += `<p class="note">Waiting for materials to be carried here</p>`;
      }
      h += stat("Builders here", on) + stat("People carrying for it", coming) + priRow();
    } else {
      if (b.jobs) h += priRow();
      if (o.note) h += `<p class="note">${esc(o.note)}</p>`;
      if (b.jobs) { const sl = o.slots ?? b.jobs; h += stat("Workers", `<span class="slots"><button id="iLess" aria-label="Fewer workers" ${sl <= 0 ? "disabled" : ""}>−</button>${o.staff} working · ${sl} wanted<button id="iMore" aria-label="More workers" ${sl >= b.jobs ? "disabled" : ""}>+</button></span>`); }
      const inv = A.ins(o.k), outs = A.outs(o.k);
      if (inv.length) h += stat("In stock to use", `<span class="stock">${inv.map(r => `<span>${icon(r, resCol(r))}${Math.floor((o.inv || {})[r] || 0)} / ${A.inCap(o.k, r)}</span>`).join("")}</span>`);
      if (outs.length) h += stat("Made, waiting", `<span class="stock">${outs.map(r => `<span>${icon(r, resCol(r))}${Math.floor((o.out || {})[r] || 0)} / ${A.outCap(o.k, r)}</span>`).join("")}</span>`);
      if (b.haul) { const busy = (G.crew || []).filter(a => a.o === o && a.job).length; h += stat("Haulers carrying", `${busy} of ${o.staff}`); }
      if (b.scrub) h += stat("Isotopes", o.radF > 0.05 ? `${(3 * (o.radF || 0)).toFixed(1)} a day from the radiation here` : `none: the ${b.scrub === "air" ? "air" : b.scrub === "water" ? "water" : "ground"} here is clean`);
      if (b.jobs || b.make) h += stat("Working at", Math.round(o.eff * 100) + "%");
      if (b.make) h += stat("Makes", Object.entries(b.make).map(([r, v]) => `${(v * o.eff).toFixed(1)} ${r}`).join(", ") + " a day");
      if (b.use) h += stat("Uses", Object.entries(b.use).map(([r, v]) => `${(v * o.eff).toFixed(1)} ${r}`).join(", ") + " a day");
      if (b.house) h += stat("Beds", b.house);
      if (b.store) h += stat("Storage", "+" + b.store);
      if (b.power) h += stat(b.power > 0 ? "Power made" : "Power used", Math.abs(b.power));
      if (b.def) h += stat("Defence", b.def);
      if (b.soil) { let f = 0; for (let y = o.y; y < o.y + o.s; y++) for (let x = o.x; x < o.x + o.s; x++) f += A.TERRAIN[world.cover[y * world.w + x]].fert; h += stat("Soil", Math.round(f / o.s / o.s * 100) + "%"); }
      if (b.mine) { let left = 0; const r = b.area, cx = o.x + o.s / 2, cy = o.y + o.s / 2; for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { if (x < 0 || y < 0 || x >= world.w || y >= world.h || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r) continue; const i = y * world.w + x, c = world.cover[i]; if (b.mine === "scrap" ? (c === T.RUIN_L || c === T.RUIN_D) : (c === T.FOREST || c === T.SCRUB)) left += world.amt[i]; } h += stat(b.mine === "scrap" ? "Scrap left nearby" : "Wood left nearby", left); }
      const lvl = v => v > 120 ? "deadly" : v > 60 ? "high" : v > 20 ? "low" : "none";
      const rad = world.rad[(o.y + (o.s >> 1)) * world.w + o.x + (o.s >> 1)], air = A.airAt(world, o.x + o.s / 2, o.y + o.s / 2);
      if (rad > 20 || air > 20 || o.waterRad > 20) h += stat("Radiation here", `ground ${lvl(rad)} · air ${lvl(air)}${o.waterRad != null ? " · water " + lvl(o.waterRad) : ""}`);
    }
    // upgrade offer
    const up = o.built >= 1 && b.up, nb = up && B[up];
    let same = [];
    if (up) {
      const why = A.canUpgrade(G, o);
      same = G.blds.filter(x => x !== o && x.k === o.k && x.built >= 1);
      const gains = [nb.house && `${b.house || 0} → ${nb.house} beds`, nb.store && `storage ${b.store || 0} → ${nb.store}`, nb.def && `defence ${b.def || 0} → ${nb.def}`, nb.joy && `+${nb.joy} happiness`].filter(Boolean).join(" · ");
      h += `<div class="upg"><div><b>Upgrade to ${nb.name}</b><small>${gains}</small><small>${costStr(A.upCost(o.k, up, G))}${why ? ` · <em>${esc(why)}</em>` : ""}</small></div>
        <button id="iUp" class="primary" ${why ? "disabled" : ""}>Upgrade</button>${same.length && !why ? `<button id="iUpAll">All ${same.length + 1}</button>` : ""}</div>`;
    }
    const seat = b.seat || (o.upFrom && B[o.upFrom].seat);
    h += `<div class="row">${!b.line ? `<button id="iTurn" aria-label="Turn the building">↻ Turn</button>` : ""}${!seat && o.built >= 1 && (b.jobs || b.power) ? `<button id="iToggle">${o.on ? "Pause" : "Resume"}</button>` : ""}${o.upFrom && o.built < 1 ? `<button id="iRemove">Cancel upgrade</button>` : !seat ? `<button id="iRemove">${o.built < 1 ? "Cancel" : "Demolish"}</button>` : ""}<button id="iClose">Close</button></div>`;
    if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
    el.hidden = false;
    const t = $("iToggle"); if (t) t.onclick = () => { o.on = !o.on; info(); };
    for (const pb of el.querySelectorAll("[data-pri]")) pb.onclick = () => { o.pri = +pb.dataset.pri; A.step(G, 0); info(); };
    const ls = $("iLess"); if (ls) ls.onclick = () => { o.slots = Math.max(0, (o.slots ?? b.jobs) - 1); A.step(G, 0); info(); };
    const mr = $("iMore"); if (mr) mr.onclick = () => { o.slots = Math.min(b.jobs, (o.slots ?? b.jobs) + 1); A.step(G, 0); info(); };
    const tu = $("iTurn"); if (tu) tu.onclick = () => A.turn(G, o, 1);
    const rm = $("iRemove"); if (rm) rm.onclick = () => { const was = o.upFrom && o.built < 1; A.demolish(G, o.x, o.y); if (was) return info(); ui.sel = null; el.hidden = true; };
    const ub = $("iUp"); if (ub) ub.onclick = () => { const why = A.upgrade(G, o); if (why) tip(why); else toast(`Builders are turning it into a ${B[o.k].name.toLowerCase()}.`); info(); };
    const ua = $("iUpAll"); if (ua) ua.onclick = () => {
      let n = 0; for (const x of [o, ...same]) if (!A.upgrade(G, x)) n++;
      toast(n ? `${n} upgrade${n > 1 ? "s" : ""} started.` : "Not enough resources.", n ? "" : "warn"); info();
    };
    $("iClose").onclick = () => { ui.sel = null; el.hidden = true; };
  }

  // tap the wellbeing chip: what people have and what they're missing
  const WELL_NAMES = { food: ["Well fed", 3, "food in the stores"], water: ["Enough to drink", 3, "water in the stores"], clean: ["Clean water", 2, "purifiers, wells, rain catchers"], beds: ["A bed each", 2, "homes"], homes: ["Good homes", 2, "houses, flats and towers"], fun: ["Fun", 3, "saloons, markets, halls"], health: ["Healthy", 2, "clean water, low radiation, a clinic"], care: ["Medical care", 1, "a staffed clinic or hospital, and meds"], air: ["Clean air and ground", 2, "rad scrubbers, building away from radiation"] };
  $("hRes").addEventListener("click", e => {
    if (!e.target.closest("[data-chip=well]") || !G) return;
    const P = G.wellParts || {};
    const rows = Object.entries(WELL_NAMES).map(([k, [name, max, how]]) => { const v = P[k] || 0; return `<div class="stat wellrow"><span>${name}<small style="display:block;color:var(--dim);font-size:13px">${how}</small></span><span>${v.toFixed(1)} / ${max}</span></div>`; }).join("");
    modal(`<header class="row"><h2>Wellbeing ${Math.round(G.well)} / ${A.WELL_MAX}</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header>
      <p>Each need your people have met adds to their wellbeing. Well people work and walk faster and live longer.</p>
      <div class="sheetlike"><div class="stat"><span>Working speed</span><span>${Math.round(A.workSpeed(G.well) * 100)}%</span></div><div class="stat"><span>Life expectancy</span><span>${Math.round(A.lifespan(G.well))} days</span></div><div class="stat"><span>Heading towards</span><span>${(G.wellTarget ?? G.well).toFixed(1)}</span></div></div>
      <div class="sheetlike">${rows}</div>
      <div class="row"><button data-close="modal">OK</button></div>`);
  });

  // tap the people or jobless chip: who is doing what
  $("hRes").addEventListener("click", e => {
    if (!e.target.closest("[data-chip=pop]") || !G) return;
    const w = A.workforce(G);
    const row = (ic, col, label, v) => `<div class="stat"><span>${icon(ic, col)} ${label}</span><span>${v}</span></div>`;
    modal(`<header class="row"><h2>Your people</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header>
      <div class="sheetlike">${row("people", "#e8d8b0", "Settlers", `${G.pop} (beds for ${G.stats.beds})`)}${row("parts", "#d9682b", "Working in buildings", w.working)}${row("build", "#c8b080", "Building and clearing", w.building)}${row("jobless", "#e8b64a", "Idle, nothing to do", w.idle)}${G.sick >= 1 ? row("sick", "#e0605a", "Too sick to work", Math.round(G.sick)) : ""}${row("job", w.open ? "#e0563e" : "#9cc65a", "Jobs left empty", w.open)}</div>
      <p>${w.open ? "Some buildings are short of workers. Food and water jobs are filled first; pause buildings you don't need, or build homes to bring in more people." : w.idle ? "Everyone who wants a job has one and nothing is being built. Build something new to put the idle settlers to work." : "Settlers without a job in a building work as builders."}</p>
      <div class="row"><button data-close="modal">OK</button></div>`);
  });

  // toasts
  let toastT = 0;
  function toast(text, kind = "") {
    const el = $("toast"); el.textContent = text; el.className = "toast show " + kind;
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), kind === "bad" || kind === "warn" ? 6000 : 4000);
  }
  const tip = t => toast(t, "warn");

  // modals
  function modal(html) { $("modalBody").innerHTML = html; show("modal"); }
  $("modal").addEventListener("click", e => { if (e.target.id === "modal") show("modal", false); });

  $("btnTier").onclick = () => {
    if (G.won) return victory();
    const need = A.tierNeeds(G), next = A.TIERS[G.tier + 1];
    if (!need.length && A.advance(G)) {
      R.clampCam(); buildCards();
      if (G.won) return victory();
      modal(`<h2>${esc(world.name)} is now a ${next.name}</h2><p>${next.blurb}</p><p>Your land now reaches ${next.radius} tiles from the fire, and new buildings are open to you.</p>${(() => { const st = A.seat(G), up = st && st.built >= 1 && B[st.k].up; return up && B[up].tier <= G.tier ? `<p>Your ${B[st.k].name} can now be upgraded to a <b>${B[up].name}</b>. Tap it to start.</p>` : ""; })()}<div class="row"><button class="primary" data-close="modal">Carry on</button></div>`);
      return;
    }
    modal(`<h2>The road to Nation</h2><div class="tiers">${A.TIERS.map((t, i) => `<div class="${i < G.tier ? "done" : i === G.tier ? "now" : ""}"><b>${t.name}</b><span>${i === 0 ? "start" : [t.pop + " people", t.happy && "happiness " + t.happy, t.power && t.power + " power", ...(t.needs || []).map(k => "a " + B[k].name)].filter(Boolean).join(", ")}</span></div>`).join("")}</div>
      <p>To become a ${next.name} you still need: <b>${need.map(esc).join(", ")}</b>.</p><div class="row"><button data-close="modal">OK</button></div>`);
  };
  function victory() {
    modal(`<h2>A nation rises from the ash</h2><p>${esc(world.name)} has a government, an army and a future. In ${Math.ceil(G.day)} days you turned a campfire into a nation of ${G.pop} people.</p><p>You can keep building as long as you like.</p><div class="row"><button class="primary" data-close="modal">Keep building</button></div>`);
  }

  $("btnTech").onclick = techDialog;
  function techDialog() {
    const labs = G.blds.filter(o => B[o.k].make?.research && o.built >= 1).length;
    const grp = ui.techGrp ||= "food";
    // a line of research shows only its next level; finished lines show once, ticked
    const shown = [];
    for (const t of A.TECH) {
      if (t.grp !== grp) continue;
      if (t.line) {
        const lvls = A.TECH.filter(x => x.line === t.line), done = lvls.filter(x => G.tech.includes(x.id)).length;
        if (t.lvl !== Math.min(done, lvls.length - 1)) continue;
        shown.push({ t, done, of: lvls.length });
      } else shown.push({ t });
    }
    const avail = g => A.TECH.filter(t => t.grp === g && !A.canResearch(G, t.id)).length;
    const tabs = A.TECH_GROUPS.map(g => { const n = avail(g.id); return `<button data-tg="${g.id}" class="${g.id === grp ? "primary" : ""}">${g.name}${n ? ` <small>${n}</small>` : ""}</button>`; }).join("");
    const rows = shown.map(({ t, done: dn, of }) => {
      const why = A.canResearch(G, t.id), done = why === "Done", locked = why && !done && why !== "Not enough research";
      const lvl = of ? `<small>Level ${Math.min(dn + (done ? 0 : 1), of)} of ${of}${dn ? ` · ${dn} done` : ""}</small>` : "";
      return `<div class="tech ${done ? "done" : locked ? "locked" : ""}"><div><b>${esc(t.name)}</b><small>${esc(t.desc)}</small>${lvl}${locked ? `<small><em>${esc(why)}</em></small>` : ""}</div>
        ${done ? "<span>✓</span>" : `<button data-tech="${t.id}" class="${why ? "" : "primary"}" ${why ? "disabled" : ""}>${icon("research", resCol("research"))} ${t.cost}</button>`}</div>`;
    }).join("");
    const doneN = G.tech.length;
    modal(`<header class="row"><h2>Research</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header>
      <p>You have <b>${icon("research", resCol("research"))} ${Math.floor(G.res.research || 0)}</b> research points${labs ? `, making ${(G.stats.rates.research || 0).toFixed(1)} a day` : ". Build an Archive (Services) to make some"}. ${doneN} of ${A.TECH.length} technologies known.</p>
      <div class="row wrap techtabs">${tabs}</div>
      <div class="techs">${rows}</div>`);
    for (const btn of document.querySelectorAll("[data-tg]")) btn.onclick = () => { ui.techGrp = btn.dataset.tg; techDialog(); };
    for (const btn of document.querySelectorAll("[data-tech]")) btn.onclick = () => { const why = A.research(G, btn.dataset.tech); if (why) toast(why, "warn"); else { toast(`Researched ${A.TECH.find(x => x.id === btn.dataset.tech).name}.`); techDialog(); } };
  }

  $("btnTrade").onclick = tradeDialog;
  function tradeDialog() {
    const market = G.blds.some(o => o.k === "market" && o.built >= 1);
    const rows = Object.keys(A.PRICE).map(r => `<span>${icon(r, resCol(r))} ${A.RES.find(x => x.id === r).name} <small>(${Math.floor(G.res[r])})</small></span>
      <button data-tr="${r}" data-q="10">Buy 10 · ${Math.ceil(A.PRICE[r] * 10 * (market ? 1 : 1.3))}c</button>
      <button data-tr="${r}" data-q="-10">Sell 10 · ${Math.floor(A.PRICE[r] * 10 * (market ? 0.6 : 0.45))}c</button><span></span>`).join("");
    modal(`<header class="row"><h2>${G.day < G.ev.caravanUntil && !market ? "Trade caravan" : "Market"}</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header><p>You have <b>${Math.floor(G.res.caps)}</b> caps.${market ? "" : " A market gives better prices."}</p><div class="trade">${rows}</div><p id="trMsg" class="msg"></p>`);
    for (const b of document.querySelectorAll("[data-tr]")) b.onclick = () => { const why = A.trade(G, b.dataset.tr, +b.dataset.q); if (why) $("trMsg").textContent = why; else tradeDialog(); };
  }

  $("btnRad").onclick = () => { ui.radMode = ((ui.radMode || 0) + 1) % 4; }; // off, ground, air, water

  $("btnMenu").onclick = () => {
    modal(`<header class="row"><h2>${esc(world.name)}</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header>
      <p>Day ${Math.floor(G.day) + 1} · ${A.TIERS[G.tier].name} · ${G.pop} people · ${G.deaths} lost</p>
      <div class="col"><button id="mSave">Save now</button><button id="mLog">Message log</button><button id="mHelp">How to play</button><button id="mGfx">Graphics: ${R.gfx === "high" ? "high (tap for low)" : "low (tap for high)"}</button><button id="mQuit">Save and quit to title</button><button id="mNew">Abandon and start again</button></div>`);
    $("mSave").onclick = () => { save(); toast("Saved.", "good"); show("modal", false); };
    $("mLog").onclick = () => modal(`<header class="row"><h2>Messages</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header><div class="log">${G.log.map(l => `<p class="${l.kind}"><small>Day ${Math.floor(l.d) + 1}</small>${esc(l.text)}</p>`).join("")}</div>`);
    $("mHelp").onclick = help;
    $("mGfx").onclick = () => { save(); R.setGfx(R.gfx === "high" ? "low" : "high"); };
    $("mQuit").onclick = () => { save(); show("modal", false); title(); };
    $("mNew").onclick = () => modal(`<h2>Abandon ${esc(world.name)}?</h2><p>Your saved game will be deleted.</p><div class="row"><button data-close="modal">Keep playing</button><button class="primary" id="mYes">Abandon</button></div>`) || ($("mYes").onclick = () => { try { localStorage.removeItem(SAVE); } catch {} show("modal", false); title(); });
  };

  function help() {
    modal(`<div class="help"><header class="row"><h2>How to play</h2><button class="x" data-close="modal" aria-label="Close">✕</button></header>
      <p>The bombs fell long ago. You lead a handful of survivors into the ruins of a real city. Grow from a <b>Camp</b> to a <b>Settlement</b>, <b>Village</b>, <b>Town</b>, <b>City</b> and finally a <b>Nation</b>.</p>
      <h3>Keep people alive</h3><p>Each settler eats and drinks a little every day. Rain catchers give clean water; pumps by rivers give a lot of dirty water that makes people sick until you build a purifier. Gardens grow food best on old farmland.</p>
      <h3>Gather</h3><p>Scavenger posts strip nearby ruins for scrap; woodcutters cut dead trees. Both run out, so move on or plant a tree nursery. Ruins, trees and scrub must be cleared before you can build on them: pick Tools, Clear land, and drag a box. Builders clear it and you keep the scrap and wood. Every building gets a paved plot and footpaths that join up with its neighbours and with roads, and settlers prefer to walk on roads and paths.</p>
      <h3>Workers</h3><p>Settlers fill jobs in buildings, food first. Anyone without a job builds. If nothing gets built, you need more people or fewer jobs: tap a building and use − and + to set how many work there, or pause it.</p>
      <h3>Building</h3><p>Placing a building doesn't spend anything yet: builders and haulers carry its materials from the stores to the site, and it can only be built as far as the materials that have arrived. You'll see the walls go up inside a timber frame, with the delivered materials piled at the corner. Tap a site to see what has arrived and set its priority: high-priority sites get builders and deliveries first. Workplaces have a priority too: high-priority jobs are filled first.</p>
            <h3>Carrying</h3><p>Nothing moves by itself. Each building holds a little of what it needs and of what it makes. Workers carry supplies from the stores to their building, and carry what they make back to the stores; a building whose stock runs dry or fills up stops. A hauling post's haulers do nothing but carry, for every building, so the others can keep working. Stores near busy buildings save a lot of walking.</p>
      <h3>Wellbeing</h3><p>Every need your people have met (food, water, clean water, beds, good homes, fun, health, care, clean air) adds to their wellbeing. High wellbeing means faster work and longer lives; tap the heart at the top to see what's missing.</p>
      <h3>Dangers</h3><p>Raiders attack every week or so: watchtowers, walls and militia keep them out. Rad storms cut water and make people sick. In a whole-country game, the Country button opens the map of the country. Once your settlement is a town you can send settlers (10 people and some stores) to a neighbouring region; a city can hold 4 regions and a nation any number, and becoming a nation needs 3. Each region has its own stores and time only passes in the one you're in; research is shared. Radiation comes in three kinds; the Radiation button switches between them. Ground radiation (yellow-green) stays where it is: don't live or farm on it. Air radiation (violet haze) rises off hot ground and blows in with storms; the wind carries it, it spreads and slowly fades. Water radiation soaks into rivers and lakes from hot banks and flows along them, spoiling fish and pump water. Soil leachers, air scrubbers and water decontaminators clean each kind, and pack what they remove into isotopes, fuel for the nuclear reactor.</p>
      <h3>Grow</h3><p>Free beds and happy people attract newcomers. When you have enough people, tap the orange button at the top to grow to the next tier. Your land grows with each tier.</p>
      <h3>Controls</h3><p>Drag to move the map, pinch or scroll to zoom, twist two fingers (or the ⟲ ⟳ buttons, or Q and E) to turn it. Tap a building to see what it's doing. Pick a building at the bottom, then tap the map to place it. Roads, walls and clearing are painted by dragging.</p></div>`);
  }

  // ---------- input ----------
  const cv = $("map");
  const ptrs = new Map();
  let drag = null, pinch = null;
  const tileAt = (e) => { const r = cv.getBoundingClientRect(); return R.toTile(e.clientX - r.left, e.clientY - r.top); };
  const fingers = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) }; };
  // tiles covered by a drag from a to b: a straight line, or a box for area tools
  function dragTiles(k, a, b) {
    const ax = Math.floor(a.x), ay = Math.floor(a.y), bx = Math.floor(b.x), by = Math.floor(b.y), out = [];
    if (B[k].rect) {
      const L = 10 * GR, x0 = Math.max(Math.min(ax, bx), ax - L), x1 = Math.min(Math.max(ax, bx), ax + L), y0 = Math.max(Math.min(ay, by), ay - L), y1 = Math.min(Math.max(ay, by), ay + L);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ x, y });
      return out;
    }
    if (Math.abs(bx - ax) >= Math.abs(by - ay)) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) out.push({ x, y: ay });
    else for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) out.push({ x: ax, y });
    return out.slice(0, 50 * GR);
  }
  cv.addEventListener("pointerdown", e => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { pinch = { ...fingers(), z: R.cam.z }; drag = null; ui.line = null; return; }
    const t = tileAt(e);
    drag = { sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t0: t };
    if (G && ui.place && B[ui.place].line) { drag.paint = true; ui.line = dragTiles(ui.place, t, t); ui.hx = Math.floor(t.x); ui.hy = Math.floor(t.y); }
    else if (G && ui.locked && inGhost(t)) { drag.ghost = true; drag.ox = t.x - ui.hx; drag.oy = t.y - ui.hy; }
  });
  cv.addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId)) {
      if (G && ui.place && !ui.locked && e.pointerType === "mouse") { const t = tileAt(e), s = B[ui.place].size; ui.hx = Math.floor(t.x - s / 2 + 0.5); ui.hy = Math.floor(t.y - s / 2 + 0.5); if (B[ui.place].line) ui.line = null; }
      return;
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) {
      const f = fingers();
      R.cam.z = pinch.z * f.d / pinch.d;
      R.panBy(f.cx - pinch.cx, f.cy - pinch.cy);
      let da = f.ang - pinch.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      R.cam.rot -= da;
      pinch.cx = f.cx; pinch.cy = f.cy; pinch.ang = f.ang;
      R.clampCam(); return;
    }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
    if (drag.paint) { const t = tileAt(e); ui.line = dragTiles(ui.place, drag.t0, t); ui.hx = Math.floor(t.x); ui.hy = Math.floor(t.y); return; }
    if (drag.ghost) { if (drag.moved) { const t = tileAt(e), nx = Math.floor(t.x - drag.ox + 0.5), ny = Math.floor(t.y - drag.oy + 0.5); if (nx !== ui.hx || ny !== ui.hy) { ui.hx = nx; ui.hy = ny; placeBar(); } } return; }
    if (drag.moved) { R.panBy(e.clientX - drag.lx, e.clientY - drag.ly); }
    drag.lx = e.clientX; drag.ly = e.clientY;
  });
  const up = e => {
    ptrs.delete(e.pointerId);
    if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    const d = drag; drag = null;
    if (d.paint) {
      let ok = 0, why = "";
      for (const p of ui.line || []) { const w = A.build(G, ui.place, p.x, p.y); if (w) why = w; else ok++; }
      if (!ok && why) toast(why, "warn");
      else if (ui.place === "clear" && ok) toast(`${ok} tile${ok > 1 ? "s" : ""} marked for clearing. Builders will salvage them.`);
      ui.line = null; return;
    }
    if (d.moved) return;
    tap(tileAt(e), d.ghost);
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", e => { ptrs.delete(e.pointerId); drag = null; pinch = null; ui.line = null; });
  cv.addEventListener("wheel", e => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), before = R.toWorld(e.clientX - r.left, e.clientY - r.top);
    R.cam.z *= Math.exp(-e.deltaY * 0.0015); R.clampCam();
    const after = R.toWorld(e.clientX - r.left, e.clientY - r.top);
    R.cam.x += before.x - after.x; R.cam.y += before.y - after.y; R.clampCam();
  }, { passive: false });
  let spin = 0;
  const turn = d => { spin += d; };
  for (const [id, d] of [["btnRotL", -Math.PI / 4], ["btnRotR", Math.PI / 4]]) $(id).onclick = () => turn(d);

  function tap(t, onGhost) {
    if (ui.pick) {
      const hs = HS(); ui.pick = { x: Math.max(1, Math.min(world.w - hs - 1, Math.round(t.x - hs / 2))), y: Math.max(1, Math.min(world.h - hs - 1, Math.round(t.y - hs / 2))) };
      pickInfo(); return;
    }
    if (!G) return;
    if (ui.place) {
      if (ui.locked && (onGhost || inGhost(t))) return buildHere(); // second tap on the outline confirms
      const s = B[ui.place].size;
      ui.hx = Math.floor(t.x - s / 2 + 0.5); ui.hy = Math.floor(t.y - s / 2 + 0.5); ui.locked = true;
      placeBar();
      return;
    }
    const o = A.bldAt(G, Math.floor(t.x), Math.floor(t.y));
    ui.sel = o && o.k !== "road" ? o : null;
    if (ui.sel) { $("info").dataset.h = ""; info(); }
    else {
      $("info").hidden = true;
      const x = Math.floor(t.x), y = Math.floor(t.y);
      if (x >= 0 && y >= 0 && x < world.w && y < world.h) {
        const i = y * world.w + x, c = world.cover[i], rad = world.rad[i];
        const what = A.TERRAIN[c].name + (A.amtAt(world, i) ? ` · ${A.amtAt(world, i)} ${c === T.RUIN_L || c === T.RUIN_D ? "scrap" : "wood"}` : "") + (rad > 20 ? ` · radiation ${rad > 120 ? "deadly" : rad > 60 ? "high" : "low"}` : "") + (world.road[i] && world.road[i] < 4 ? " · old road" : "");
        toast(what);
      }
    }
  }

  document.addEventListener("keydown", e => {
    if (!G || e.target.tagName === "INPUT") return;
    if (e.key === " ") { e.preventDefault(); setSpeed(G.speed ? 0 : 1); }
    if (e.key === "1") setSpeed(1); if (e.key === "2") setSpeed(3); if (e.key === "3") setSpeed(10);
    if (e.key === "q" || e.key === "Q") turn(-Math.PI / 4); if (e.key === "e" || e.key === "E") turn(Math.PI / 4);
    if ((e.key === "r" || e.key === "R") && ui.place) { turnGhost(e.shiftKey ? -1 : 1); return; }
    if ((e.key === "r" || e.key === "R") && ui.sel) { A.turn(G, ui.sel, e.shiftKey ? -1 : 1); return; }
    if (fine() && ui.hx != null) {
      const k = { ArrowLeft: "l", ArrowRight: "r", ArrowUp: "u", ArrowDown: "d" }[e.key];
      if (k) { e.preventDefault(); nudge(k); return; }
      if (e.key === "Enter") { e.preventDefault(); buildHere(); return; }
    }
    if (e.key === "Escape") { ui.place = null; ui.sel = null; ui.line = null; $("info").hidden = true; placeBar(); buildCards(); show("modal", false); }
  });
  window.addEventListener("resize", () => { R.resize(); R.clampCam(); });

  // ---------- loop ----------
  let last = performance.now(), hudT = 0, acc = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (G && G.speed > 0 && $("modal").hidden) {
      acc += dt * G.speed / A.DAY_SECONDS;
      while (acc > 0.002) { A.step(G, 0.002); acc -= 0.002; }
      G.lag = acc; // workers are drawn this far ahead of the last step
    } else acc = 0;
    if (!G && !ui.pick && world) R.cam.rot += dt * 0.05;
    if (spin) { const st = Math.sign(spin) * Math.min(Math.abs(spin), dt * 4); R.cam.rot += st; spin -= st; }
    if (world) R.frame(G, ui, G ? dt : dt * 0.3);
    if (G && (hudT += dt) > 0.25) { hudT = 0; hud(); }
    if (G && now - lastSave > 30000) save();
    requestAnimationFrame(loop);
  }

  // Hooks for the Android app: back button and going to the background
  A.onPause = () => save();
  A.onBack = () => {
    if (!$("modal").hidden) { show("modal", false); return true; }
    if (ui.place || ui.sel) { ui.place = null; ui.sel = null; ui.line = null; $("info").hidden = true; placeBar(); buildCards(); return true; }
    if (G) { $("btnMenu").click(); return true; }
    if (ui.pick) { $("btnPickBack").click(); return true; }
    if (!$("country").hidden) { $("cClose").click(); return true; }
    if (!$("choose").hidden) { show("choose", false); show("title"); return true; }
    return false;
  };

  R.init(cv, $("ov"));
  title();
  requestAnimationFrame(loop);
  // Keep the game across page reloads in hosted previews
  window.claude?.hot?.snapshot?.(() => (G ? A.serialize(G) : null));
}
