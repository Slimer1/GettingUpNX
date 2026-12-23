// Ashland: the simulation. One game day = A.DAY_SECONDS real seconds at normal speed.
(() => {
  const A = ASH, T = A.T, B = A.B;
  const STORED = ["food", "water", "wood", "scrap", "parts", "meds", "iso"];
  const PRIO = { food: 0, ind: 1, serv: 2, def: 3, home: 4 };
  const PRICE = { food: 2, water: 2, wood: 2, scrap: 2, parts: 9, meds: 12 };
  A.PRICE = PRICE;

  A.newGame = (world, hx, hy) => {
    const G = {
      v: 1, world, hub: { x: hx, y: hy }, tier: 0, day: 0, speed: 1,
      res: { ...A.START }, pop: A.START_POP, sick: 0, happy: 60, deaths: 0,
      blds: [], nextId: 1, occ: new Int32Array(world.w * world.h),
      log: [], ev: { raid: 14 + Math.random() * 4, storm: 13 + Math.random() * 5, caravan: 6 + Math.random() * 3, wander: 4 + Math.random() * 4, stormUntil: 0, caravanUntil: 0, warned: 0 },
      frac: { arrive: 0, die: 0, sick: 0, leave: 0 },
      stats: { cap: 0, beds: 0, jobs: 0, workers: 0, builders: 0, power: 0, powerUse: 0, def: 0, clean: 0, drink: 0, rates: {} },
      won: false, dirty: [], tech: [], jobs: new Map(),
    };
    G.stats.cap = B.hub.store;
    G.roadVer = 1;
    // Your people clear a patch of ground around the fire before anything else
    const hs = B.hub.size, cr = hs / 2 + A.GRID * 1.3;
    for (let y = Math.floor(hy + hs / 2 - cr); y < hy + hs / 2 + cr; y++) for (let x = Math.floor(hx + hs / 2 - cr); x < hx + hs / 2 + cr; x++) {
      if (x < 0 || y < 0 || x >= world.w || y >= world.h || (x + 0.5 - hx - hs / 2) ** 2 + (y + 0.5 - hy - hs / 2) ** 2 > cr * cr) continue;
      const i = y * world.w + x;
      if (A.needsClear(world.cover[i])) A.clearCell(world, i);
    }
    place(G, "hub", hx, hy, true);
    A.say(G, `Your people make camp in the ruins of ${world.name.replace(/\.$/, "")}.`, "good");
    A.recount(G);
    return G;
  };

  A.say = (G, text, kind = "") => { G.log.unshift({ d: G.day, text, kind }); if (G.log.length > 60) G.log.length = 60; A.onLog?.(G.log[0]); };

  const idx = (G, x, y) => y * G.world.w + x;
  A.inLand = (G, x, y) => {
    const r = A.TIERS[G.tier].radius, c = A.hubC(G);
    return (x + 0.5 - c.x) ** 2 + (y + 0.5 - c.y) ** 2 <= r * r;
  };
  // the road or clearing job planned on a tile, if any
  A.jobAt = (G, i) => (G.jobs && G.jobs.get(i)) || null;
  const nearWater = (G, x, y, s) => {
    const W = G.world;
    for (let yy = y - 1; yy <= y + s; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
      if (xx < 0 || yy < 0 || xx >= W.w || yy >= W.h) continue;
      if (W.cover[idx(G, xx, yy)] === T.WATER) return true;
    }
    return false;
  };

  // Ruins, trees and scrub must be cleared before anything is built on them
  A.needsClear = c => c === T.RUIN_L || c === T.RUIN_D || c === T.FOREST || c === T.SCRUB;

  // Footpaths: free, cleared tiles next to a building get a path, so plots join up with each other and with roads
  const PATH = 5;
  function pathAround(G, x0, y0, s) {
    const W = G.world;
    for (let y = y0 - 1; y <= y0 + s; y++) for (let x = x0 - 1; x <= x0 + s; x++) {
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
      if (x >= x0 && x < x0 + s && y >= y0 && y < y0 + s) continue;
      const i = idx(G, x, y);
      if (G.occ[i] || W.road[i] || W.cover[i] === T.WATER || A.needsClear(W.cover[i]) || !A.inLand(G, x, y)) continue;
      if (A.jobAt(G, i)) continue;
      W.road[i] = PATH; G.dirty.push(i);
    }
    G.roadVer++;
  }
  const nextToBuilding = (G, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => {
    const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < G.world.w && yy < G.world.h && G.occ[idx(G, xx, yy)];
  });

  // Can building k go at x,y? Returns "" if yes, or the reason it can't.
  A.canPlace = (G, k, x, y) => {
    const b = B[k], s = b.size, W = G.world;
    if (b.tier > G.tier) return `Needs ${A.TIERS[b.tier].name}`;
    for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
      if (xx < 0 || yy < 0 || xx >= W.w || yy >= W.h) return "Off the map";
      if (!A.inLand(G, xx, yy)) return "Outside your land";
      const i = idx(G, xx, yy), c = W.cover[i];
      if (k === "remove") return G.occ[i] || W.road[i] >= 4 ? "" : "Nothing to pull down";
      if (G.occ[i]) return "Something is already here";
      if (k === "clear") {
        if (!A.needsClear(c)) return "Already clear";
        return A.jobAt(G, i) ? "Already being cleared" : "";
      }
      if (k === "road" && A.jobAt(G, i)) return "Already planned";
      if (c === T.WATER && !(k === "road" && W.road[i] === 3)) return "Can't build on water";
      if (A.needsClear(c)) return `Clear the ${c === T.FOREST ? "trees" : c === T.SCRUB ? "scrub" : "ruins"} first (Tools, Clear land)`;
      if (k === "road" && W.road[i] === 4) return "Already a road";
    }
    if (b.need === "shore" && !nearWater(G, x, y, s)) return "Must be next to water";
    for (const [r, v] of Object.entries(b.cost || {})) if (A.spare(G, r) < v) return (G.res[r] || 0) >= v ? `Not enough ${r}: other building sites are waiting for it` : `Not enough ${r}`;
    return "";
  };
  // Materials a building site still waits for (they stay in the stores until someone carries them over)
  A.owed = G => {
    const out = {};
    for (const o of G.blds) if (o.built < 1 && o.need) for (const r in o.need) out[r] = (out[r] || 0) + Math.max(0, o.need[r] - ((o.got || {})[r] || 0));
    for (const a of G.crew || []) if (a.job && a.job.o.built < 1 && a.job.o.need) for (const r in a.load) out[r] = (out[r] || 0) - a.load[r]; // already on the way
    return out;
  };
  A.spare = (G, r) => (G.res[r] || 0) - Math.max(0, A.owed(G)[r] || 0);
  const isSite = k => !B[k].line && !B[k].tool && k !== "road" && k !== "clear";

  const dropJob = (G, o) => { for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) if (G.jobs.get(idx(G, xx, yy)) === o) G.jobs.delete(idx(G, xx, yy)); };
  function place(G, k, x, y, done = false, rot = 0) {
    const b = B[k], W = G.world;
    let s = b.size;
    // clearing a tile of a big ruin or stand of trees clears the whole thing
    if (k === "clear" && W.big && W.big[idx(G, x, y)]) { const a = W.big[idx(G, x, y)] - 1; x = a % W.w; y = (a / W.w) | 0; s = 3; }
    const o = { id: G.nextId++, k, x, y, s, rot: b.line ? 0 : rot & 3, built: done ? 1 : 0, on: true, staff: 0, eff: 0, note: "", salv: { scrap: 0, wood: 0 }, work: b.build || 0.5 };
    for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
      const i = idx(G, xx, yy), c = W.cover[i];
      if (k === "clear") {
        if (c === T.RUIN_L || c === T.RUIN_D) o.salv.scrap += W.amt[i];
        if (c === T.FOREST || c === T.SCRUB) o.salv.wood += W.amt[i];
        o.work = 0.006 + (o.salv.scrap + o.salv.wood) / 300; // a big ruin takes far longer than a bush
      }
      if (k === "road" || k === "clear") G.jobs.set(i, o);
      if (k !== "road" && k !== "clear") { G.occ[i] = o.id; if (W.road[i] === PATH) W.road[i] = 0; G.dirty.push(i); }
    }
    G.blds.push(o);
    if (done) finish(G, o);
    if (k !== "road" && k !== "clear") pathAround(G, x, y, s);
    G.roadVer++;
    return o;
  }

  A.finishSite = (G, o) => { o.got = { ...(o.need || {}) }; finish(G, o); A.recount(G); };
  function finish(G, o) {
    const W = G.world, b = B[o.k];
    o.built = 1; delete o.need; delete o.got;
    for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) {
      const i = idx(G, xx, yy), c = W.cover[i];
      if (o.k === "clear" && A.needsClear(c)) {
        W.cover[i] = T.DIRT; W.amt[i] = 0; if (W.big) W.big[i] = 0; G.dirty.push(i);
        if (!W.road[i] && nextToBuilding(G, xx, yy)) W.road[i] = PATH;
        G.roadVer++;
      }
      if (o.k === "road") { W.road[i] = 4; G.dirty.push(i); G.roadVer++; }
    }
    if (o.salv.scrap || o.salv.wood) { gain(G, "scrap", Math.round(o.salv.scrap)); gain(G, "wood", Math.round(o.salv.wood)); }
    if (o.k === "road" || o.k === "clear") { G.blds.splice(G.blds.indexOf(o), 1); dropJob(G, o); return; }
    delete o.old;
    if (o.upFrom) { delete o.upFrom; A.say(G, b.seat ? `The ${b.name} is finished. Your people gather under its roof.` : `A ${b.name.toLowerCase()} is finished.`, "good"); }
    if (b.capitol && !G.won) A.say(G, "The Capitol is finished. Declare your nation!", "good");
  }

  const gain = (G, r, v) => { if (!v) return; G.res[r] = r === "caps" || r === "research" ? (G.res[r] || 0) + v : Math.min(G.stats.cap, G.res[r] + v); };

  A.build = (G, k, x, y, rot = 0) => {
    const why = A.canPlace(G, k, x, y);
    if (why) return why;
    if (k === "remove") { A.demolish(G, x, y); return ""; }
    // roads and walls are paid for at once; a building's materials are carried to its site by builders and haulers
    if (!isSite(k)) for (const [r, v] of Object.entries(B[k].cost || {})) G.res[r] -= v;
    const o = place(G, k, x, y, false, rot);
    if (isSite(k)) { o.need = { ...(B[k].cost || {}) }; o.got = {}; }
    A.recount(G);
    return "";
  };

  // ---- upgrades: a building turns into a better one on the same spot, spreading onto free ground if the new one is bigger
  // Where the bigger footprint can go: it must cover the old one; nearest to centred first. Returns {x, y} or a reason.
  A.growSpot = (G, o, to) => {
    const W = G.world, ns = B[to].size, d = ns - o.s;
    if (d <= 0) return { x: o.x, y: o.y };
    const c = [];
    for (let dy = -d; dy <= 0; dy++) for (let dx = -d; dx <= 0; dx++) c.push([dx, dy, (dx + d / 2) ** 2 + (dy + d / 2) ** 2]);
    c.sort((a, b) => a[2] - b[2]);
    let why = "No room to grow here";
    for (const [dx, dy] of c) {
      const x = o.x + dx, y = o.y + dy; let bad = "";
      for (let yy = y; yy < y + ns && !bad; yy++) for (let xx = x; xx < x + ns; xx++) {
        if (xx >= o.x && xx < o.x + o.s && yy >= o.y && yy < o.y + o.s) continue;
        if (xx < 0 || yy < 0 || xx >= W.w || yy >= W.h) { bad = "Off the map"; break; }
        const i = idx(G, xx, yy), cv = W.cover[i];
        if (!A.inLand(G, xx, yy)) { bad = "Outside your land"; break; }
        if (G.occ[i] || A.jobAt(G, i)) { bad = "No room to grow: something is in the way"; break; }
        if (cv === T.WATER) { bad = "No room to grow: water in the way"; break; }
        if (A.needsClear(cv)) { bad = "Clear the land around it first"; break; }
      }
      if (!bad) return { x, y };
      why = bad;
    }
    return why;
  };
  A.canUpgrade = (G, o) => {
    const to = B[o.k].up;
    if (!to) return "Can't be upgraded";
    if (o.built < 1) return "Still being built";
    if (B[to].tier > G.tier) return `Needs ${A.TIERS[B[to].tier].name}`;
    const sp = A.growSpot(G, o, to); if (typeof sp === "string") return sp;
    for (const [r, v] of Object.entries(A.upCost(o.k, to, G))) if (A.spare(G, r) < v) return `Not enough ${r}`;
    return "";
  };
  A.upgrade = (G, o) => {
    const why = A.canUpgrade(G, o);
    if (why) return why;
    const to = B[o.k].up;
    o.need = { ...A.upCost(o.k, to, G) }; o.got = {}; // the materials are carried over by builders
    const sp = A.growSpot(G, o, to), ns = B[to].size;
    o.old = { x: o.x, y: o.y, s: o.s };
    if (ns !== o.s) {
      for (let yy = sp.y; yy < sp.y + ns; yy++) for (let xx = sp.x; xx < sp.x + ns; xx++) { const i = idx(G, xx, yy); G.occ[i] = o.id; if (G.world.road[i] === PATH) G.world.road[i] = 0; G.dirty.push(i); }
      o.x = sp.x; o.y = sp.y; o.s = ns; o.py = null; o.grown = true;
      pathAround(G, o.x, o.y, o.s);
    }
    o.upFrom = o.k; o.k = to; o.built = 0; o.work = (B[to].build || 1) * 0.75;
    o.staff = 0; o.eff = 0; o.made = {}; o.cur = null; o.note = "";
    G.roadVer++;
    A.recount(G);
    return "";
  };
  // turn a building a quarter turn (it's only a look: footprints are square)
  A.turn = (G, o, d = 1) => { if (!o || B[o.k].line || o.k === "road" || o.k === "clear") return; o.rot = ((o.rot || 0) + d + 4) & 3; };
  A.seat = G => G.blds.find(o => B[o.k].seat || B[o.upFrom]?.seat);

  A.demolish = (G, x, y) => {
    const W = G.world, i = idx(G, x, y), id = G.occ[i];
    if (!id) {
      const job = A.jobAt(G, i);
      if (job) { G.blds.splice(G.blds.indexOf(job), 1); dropJob(G, job); return; }
      if (W.road[i] >= 4) { W.road[i] = 0; G.dirty.push(i); G.roadVer++; }
      return;
    }
    const o = G.blds.find(b => b.id === id);
    if (!o) return;
    if (o.upFrom && o.built < 1) { // cancel an upgrade: refund it and put the old building back
      if (o.need) { for (const [r, v] of Object.entries(o.got || {})) gain(G, r, v); } else for (const [r, v] of Object.entries(A.upCost(o.upFrom, o.k, G))) gain(G, r, v);
      delete o.need; delete o.got;
      o.k = o.upFrom; delete o.upFrom; o.built = 1; o.work = B[o.k].build || 0.5;
      if (o.old && o.old.s !== o.s) { // give back the ground it spread onto
        const ol = o.old;
        for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) if (!(xx >= ol.x && xx < ol.x + ol.s && yy >= ol.y && yy < ol.y + ol.s)) { const i = idx(G, xx, yy); G.occ[i] = 0; W.road[i] = PATH; G.dirty.push(i); }
        o.x = ol.x; o.y = ol.y; o.s = ol.s; o.py = null;
      }
      delete o.old;
      G.roadVer++; A.recount(G); return;
    }
    if (B[o.k].seat) return;
    const b = B[o.k];
    if (o.built < 1 && o.need) { for (const [r, v] of Object.entries(o.got || {})) gain(G, r, v); } // a site gives back what was brought to it
    else for (const [r, v] of Object.entries(b.cost || {})) gain(G, r, Math.floor(v * (o.built >= 1 ? 0.5 : 1)));
    for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) { G.occ[idx(G, xx, yy)] = 0; W.road[idx(G, xx, yy)] = PATH; G.dirty.push(idx(G, xx, yy)); }
    if (A.emptyBuilding) A.emptyBuilding(G, o); // what was in its own stock goes back to the stores
    G.blds.splice(G.blds.indexOf(o), 1);
    G.roadVer++;
    A.recount(G);
  };

  A.bldAt = (G, x, y) => {
    if (x < 0 || y < 0 || x >= G.world.w || y >= G.world.h) return null;
    const id = G.occ[idx(G, x, y)];
    return id ? G.blds.find(b => b.id === id) : A.jobAt(G, idx(G, x, y));
  };

  // Totals that only change when buildings change.
  A.recount = G => {
    const s = G.stats;
    s.cap = 0; s.beds = 0; s.comfort = 0;
    for (const o of G.blds) {
      if (o.built < 1 && !o.upFrom) continue;
      const b = B[o.built < 1 ? o.upFrom : o.k]; // a building being upgraded still houses and stores
      const tg = A.techFx ? A.techFx(G).g : { store: 1, beds: 1, comfort: 1 };
      s.cap += (b.store || 0) * (G.tech && G.tech.includes("shelving") ? 1.25 : 1) * tg.store;
      s.beds += Math.round((b.house || 0) * tg.beds);
      if (b.comfort) s.comfort += b.house * b.comfort * tg.comfort;
    }
  };

  // Average of a per-tile value over a building's footprint
  const footAvg = (G, o, f) => { let t = 0; for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) t += f(idx(G, xx, yy)); return t / (o.s * o.s); };

  // Take up to amount from tiles in a radius whose cover matches. Returns what was taken.
  function harvest(G, o, kinds, amount) {
    const W = G.world, r = B[o.k].area, cx = o.x + o.s / 2, cy = o.y + o.s / 2;
    if (o.cur != null && kinds.includes(W.cover[o.cur]) && W.amt[o.cur] > 0) return take(G, o.cur, amount);
    let best = -1, bd = 1e9;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(W.h - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W.w - 1, Math.ceil(cx + r)); x++) {
        const i = idx(G, x, y), d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2;
        if (d > r * r || G.occ[i] || W.amt[i] === 0 || !kinds.includes(W.cover[i]) || !A.inLand(G, x, y)) continue;
        if (d < bd) { bd = d; best = i; }
      }
    o.cur = best < 0 ? null : best;
    return best < 0 ? 0 : take(G, best, amount);
  }
  A.takePiece = (G, i) => take(G, i, 1);
  function take(G, i, amount) {
    const W = G.world;
    const t = Math.min(W.amt[i], amount), before = W.amt[i];
    W.amtF = W.amtF || new Float32Array(W.amt.length);
    W.amtF[i] += t;
    if (W.amtF[i] >= 1) { const whole = Math.floor(W.amtF[i]); W.amt[i] = Math.max(0, W.amt[i] - whole); W.amtF[i] -= whole; }
    if (W.amt[i] === 0) { for (const j of A.clearCell(W, i)) G.dirty.push(j); }
    else if (Math.floor(before / 6) !== Math.floor(W.amt[i] / 6)) G.dirty.push(i); // ruins and trees visibly shrink as they're worked
    return t;
  }

  // Advance the world by dt game days.
  A.step = (G, dt) => {
    const W = G.world, s = G.stats, res = G.res;
    G.day += dt;
    const storm = G.day < G.ev.stormUntil;
    const done = G.blds.filter(o => o.built >= 1);
    const pending = G.blds.filter(o => o.built < 1);

    // --- workers
    const able = Math.max(0, Math.floor(G.pop - G.sick));
    let free = able;
    s.builders = pending.length ? Math.min(free, Math.min(pending.length * 3, Math.max(1, Math.ceil(able * 0.3)))) : 0;
    free -= s.builders;
    s.jobs = 0;
    // jobs are filled by the player's priority first, then food and water before everything else
    const staffed = done.filter(o => B[o.k].jobs).sort((a, b) => (b.pri ?? 1) - (a.pri ?? 1) || (PRIO[B[a.k].cat] ?? 5) - (PRIO[B[b.k].cat] ?? 5));
    for (const o of staffed) {
      const j = Math.min(B[o.k].jobs, o.slots ?? B[o.k].jobs); s.jobs += o.on ? j : 0; // the player can set fewer workers
      o.staff = o.on ? Math.min(j, free) : 0; free -= o.staff;
    }
    s.workers = able - s.builders - free;
    if (free > 0 && pending.length) { s.builders += free; free = 0; }
    s.idle = free;

    // --- power
    let made = 0, use = 0;
    const TF = A.techFx(G), TG = TF.g;
    for (const o of done) {
      const b = B[o.k];
      if (!o.on || !b.power) continue;
      if (b.power < 0) use -= b.power * TG.drain;
      else {
        let f = b.jobs ? o.staff / b.jobs : 1;
        if (o.k === "windmill") f *= 0.7 + 0.3 * Math.sin(G.day * 1.7 + o.id);
        // fuel has to be carried in: it burns what is in the building, not what is in the stores
        for (const r of A.ins(o.k)) if (!((o.inv || {})[r] > 0)) f = 0;
        made += b.power * f * TF.of(o.k).power * (G.tech.includes("engines") ? 1.2 : 1) * (o.k === "reactor" && G.tech.includes("fusion") ? 1.5 : 1);
      }
    }
    s.power = made; s.powerUse = use;
    const pf = use > 0 ? Math.min(1, made / use) : 1;
    const has = id => G.tech.includes(id);

    // --- production
    const boost = 1 + done.reduce((t, o) => t + (B[o.k].boost && o.staff ? B[o.k].boost * o.staff / B[o.k].jobs : 0), 0) * (has("schooling") ? 2 : 1);
    // wellbeing sets how fast people work (and walk)
    G.well ??= 10;
    const mood = G.workSpeed = A.workSpeed(G.well);
    const rates = {}; for (const r of [...STORED, "caps", "research"]) rates[r] = 0;
    let purify = 0, rainClean = 0, healCap = 0, joy = 0, def = 0, pumpWater = 0;
    for (const o of done) {
      const b = B[o.k];
      o.note = "";
      if (!o.on) { o.eff = 0; o.note = "Paused"; continue; }
      let f = b.jobs ? o.staff / b.jobs : 1;
      if (b.jobs && !o.staff) o.note = "No workers";
      if (b.power < 0) { f *= pf; if (pf < 1) o.note = "Short of power"; }
      if (b.jobs) f *= mood * boost;
      if (b.soil) f *= footAvg(G, o, i => A.TERRAIN[W.cover[i]].fert * (1 - W.rad[i] / 400)) * (storm ? 0.6 : 1);
      if (o.k === "pump" || o.k === "rain" || o.k === "well") f *= storm ? (o.k === "rain" ? 0 : 0.5) : 1;
      if (b.ground) { const rad = footAvg(G, o, i => W.rad[i]); f *= Math.max(0, 1 - rad / 160); if (rad > 40) o.note = "Radiation is spoiling the water"; }
      // technologies
      if (b.mine && has("tools")) f *= 1.2;
      if (b.make?.food && has("crops")) f *= 1.2;
      if (b.make?.food && b.soil && has("irrigation")) f *= 1.15;
      if (b.trade && has("trade")) f *= 1.4;
      const tf = TF.of(o.k); f *= tf.make;
      if (b.wild) {
        let n = 0, tot = 0; const r = b.area, cx = o.x + o.s / 2, cy = o.y + o.s / 2;
        for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(W.h, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W.w, cx + r); x++) {
          tot++; const c = W.cover[idx(G, x, y)]; if (c === T.FOREST || c === T.SCRUB || c === T.MARSH) n++;
        }
        f *= Math.min(1, n / tot * 3);
        if (n === 0) o.note = "No wild land near";
      }
      // inputs
      if (b.scrub) { // isotopes come out of the radiation it cleans up: none where it's clean already
        if (o.radAt == null || G.day - o.radAt > 0.05) { o.radAt = G.day; o.radAvg = A.radLevel(G, o, b.scrub); }
        o.radF = Math.min(1, o.radAvg / ({ air: 25, water: 40, ground: 50 }[b.scrub] || 50));
        if (o.radF < 0.05) o.note = b.scrub === "air" ? "The air here is clean" : b.scrub === "water" ? "The water here is clean" : "No radiation in the ground nearby";
      }
      // drawing water from a river that carries radiation
      if (o.k === "pump" || o.k === "fisher" || o.k === "waterworks") {
        const wr = A.waterAt ? waterNear(G, o) : 0; o.waterRad = wr;
        if (o.k === "fisher") { f *= Math.max(0.2, 1 - wr / 160); if (wr > 40) o.note = "Radioactive water: the fish are dying"; }
        else if (wr > 40) o.note = "The water here is radioactive";
      }
      if (b.mine && o.dry) o.note = b.mine === "scrap" ? "No ruins left nearby" : "No trees left nearby";
      const useK = r => tf.use * (r === "water" && b.soil && has("irrigation") ? 0.5 : 1) * (r === "iso" && o.k === "reactor" && has("fusion") ? 0.5 : 1);
      // inputs come from the building's own stock, which workers and haulers fill from the stores
      const stock = b.jobs ? (o.inv ||= {}) : res;
      if (b.use) for (const [r, v] of Object.entries(b.use)) {
        const need = v * useK(r) * f * dt, have = stock[r] || 0;
        if (need > 0 && have < need) { f *= have / need; o.note = b.jobs ? `Waiting for ${r} to be brought` : `Out of ${r}`; }
      }
      if (b.use) for (const [r, v] of Object.entries(b.use)) { stock[r] = Math.max(0, (stock[r] || 0) - v * useK(r) * f * dt); rates[r] -= v * useK(r) * f; }
      if (b.jobs && A.outs(o.k).some(r => (o.out || {})[r] >= A.outCap(o.k, r))) o.note = "Output is full: waiting for it to be carried away";
      const crew = A.crewMode && A.crewMode(o.k);
      if (crew) {
        // workers make these goods piece by piece and carry them to a store (crew.js): here only the pace is set
        o.rate = {};
        for (const [r, v] of Object.entries(b.make || {})) { const k = r === "iso" ? (b.scrub ? o.radF || 0 : 1) * TG.iso : 1; o.rate[r] = v * f * k; rates[r] += v * f * k; }
        if (b.mine === "scrap") rates.wood += b.make.scrap * f * 0.3;
      } else if (b.mine) {
        const want = b.make[b.mine] * f * dt;
        const got = want > 0 ? harvest(G, o, b.mine === "scrap" ? [T.RUIN_L, T.RUIN_D] : [T.FOREST, T.SCRUB], want) : 0;
        if (want > 0 && got === 0) o.note = b.mine === "scrap" ? "No ruins left nearby" : "No trees left nearby";
        f = want > 0 ? f * got / want : 0;
        if (b.mine === "scrap" && got) { gain(G, "wood", got * 0.3); rates.wood += b.make.scrap * f * 0.3; o.made ||= {}; o.made.wood = (o.made.wood || 0) + got * 0.3; }
      }
      if (b.make && !crew) for (const [r, v] of Object.entries(b.make)) {
        gain(G, r, v * f * dt); rates[r] += v * f;
        // what this building made since its workers last "delivered" it (shown as +N when they bring it home)
        o.made ||= {}; o.made[r] = (o.made[r] || 0) + v * f * dt;
      }
      if (b.purify) purify += b.purify * f * (has("filters") ? 1.5 : 1) * TG.purify;
      if (b.clean) rainClean += b.make.water * f * (o.k === "waterworks" ? Math.max(0, 1 - (o.waterRad || 0) / 120) : 1); // filters can't keep up with hot water
      if (o.k === "pump") pumpWater += b.make.water * f;
      if (b.heal) healCap += b.heal * f * (has("medicine") ? 1.5 : 1) * TG.heal;
      if (b.joy) joy += b.joy * (b.jobs ? f : 1) * TG.joy;
      if (b.def) def += b.def * (b.jobs ? f : (b.power ? pf : 1) * tf.make) * (has("walls") ? 1.25 : 1) * TG.def * tf.def;
      if (b.trade) { const c = (2 + G.pop * 0.25) * f * TG.caps; gain(G, "caps", c * dt); rates.caps += c; }
      if (b.plant) plant(G, o, f * dt);
      if (b.scrub) A.scrubArea(G, o, b.scrub, f * dt * (has("decon") ? 3 : 1));
      o.eff = f;
    }
    if (A.crewStep) A.crewStep(G, dt);
    if (A.radStep) A.radStep(G, dt);
    def += G.pop * 0.2;
    s.def = def;

    // --- people eat and drink
    const pop = G.pop;
    const eat = pop * 0.8 * dt, drink = pop * 0.8 * dt;
    const hungry = res.food < eat, thirsty = res.water < drink;
    res.food = Math.max(0, res.food - eat); res.water = Math.max(0, res.water - drink);
    rates.food -= pop * 0.8; rates.water -= pop * 0.8;
    s.rates = rates;
    s.clean = rainClean + purify + (has("filters") ? pumpWater * 0.25 : 0); s.drink = pop * 0.8;
    const dirty = pop > 0 ? Math.max(0, Math.min(1, (s.drink - s.clean) / s.drink)) : 0;
    s.dirty = dirty;

    // radiation where people live and work
    let radSum = 0, radN = 0;
    // what people breathe and what they stand on, where they live and work
    for (const o of done) { const b = B[o.k]; const n = (b.house || 0) + (o.staff || 0); if (n) { radSum += (footAvg(G, o, i => W.rad[i]) * 0.6 + (A.airAt ? A.airAt(W, o.x + o.s / 2, o.y + o.s / 2) : 0)) * n; radN += n; } }
    const radX = radN ? radSum / radN / 255 : 0;
    s.rad = radX;

    // --- sickness, healing, death
    // drinking water from hot rivers (pumps and waterworks) makes people sick too
    let wrad = 0, wvol = 0; for (const o of done) if (o.waterRad != null && (o.k === "pump" || o.k === "waterworks")) { const v = (B[o.k].make.water || 0) * (o.eff || 0); wrad += o.waterRad * v; wvol += v; }
    s.waterRad = wvol ? wrad / wvol : 0;
    const sickRate = pop * (0.035 * dirty + 0.04 * Math.min(1, s.waterRad / 120) * Math.min(1, wvol / Math.max(1, s.drink)) * (1 - Math.min(1, purify / Math.max(1, wvol))) + 0.12 * radX * (has("decon") ? 0.5 : 1) + (storm ? 0.03 : 0)) * (has("medicine") ? 0.75 : 1);
    G.frac.sick += sickRate * TG.sick * dt;
    while (G.frac.sick >= 1 && G.sick < G.pop) { G.frac.sick -= 1; G.sick++; }
    if (G.sick > 0) {
      const heal = Math.min(G.sick, (1 + healCap) * dt, res.meds);
      res.meds -= heal; G.sick -= heal; rates.meds -= heal / dt;
      G.sick = Math.max(0, G.sick - G.sick * 0.12 * dt); // some get better alone
      G.frac.die += G.sick * (res.meds > 0 ? 0.005 : 0.025) * dt;
    }
    if (hungry) G.frac.die += pop * 0.06 * dt;
    if (thirsty) G.frac.die += pop * 0.1 * dt;
    while (G.frac.die >= 1 && G.pop > 0) {
      G.frac.die -= 1; G.pop--; G.deaths++; G.sick = Math.min(G.sick, G.pop);
      A.say(G, hungry ? "A settler starved." : thirsty ? "A settler died of thirst." : "A settler died of sickness.", "bad");
    }

    // --- happiness
    let target = 50;
    target += hungry ? -35 : 8;
    target += thirsty ? -40 : 8;
    target -= dirty * 22;
    target += pop ? Math.min(12, s.comfort / pop * 8) : 0;
    target += Math.min(25, joy / Math.sqrt(Math.max(1, pop)) * 3.5);
    const homeless = Math.max(0, pop - s.beds);
    target -= pop ? homeless / pop * 40 : 0;
    target -= pop ? G.sick / pop * 30 : 0;
    target -= radX * 30;
    target -= storm ? 6 : 0;
    G.happyTarget = Math.max(0, Math.min(100, target));
    G.happy += (G.happyTarget - G.happy) * Math.min(1, dt * 0.5);

    // --- wellbeing: a point score for each need that is met. Higher wellbeing: faster work and a longer life.
    const meds = done.some(o => B[o.k].heal && o.staff);
    const W8 = G.wellParts = {
      food: hungry ? 0 : Math.min(3, res.food / Math.max(1, pop) * 1.5),
      water: thirsty ? 0 : Math.min(3, res.water / Math.max(1, pop) * 1.5),
      clean: 2 * (1 - dirty),
      beds: pop ? 2 * Math.min(1, s.beds / pop) : 2,
      homes: pop ? Math.min(2, s.comfort / pop * 2) : 0,
      fun: Math.min(3, joy / Math.sqrt(Math.max(1, pop)) * 0.8),
      health: pop ? 2 * Math.max(0, 1 - G.sick / pop * 4) : 2,
      care: meds && res.meds >= 1 ? 1 : 0,
      air: 2 * Math.max(0, 1 - radX * 4),
    };
    let wt = 0; for (const k in W8) wt += W8[k];
    G.wellTarget = wt;
    G.well += (wt - G.well) * Math.min(1, dt * 0.6);
    // old age: people live longer when they live well
    G.frac.age = (G.frac.age || 0) + pop / (A.lifespan(G.well) + TG.life) * dt;
    while (G.frac.age >= 1 && G.pop > 0) {
      G.frac.age -= 1; G.pop--; G.deaths++; G.sick = Math.min(G.sick, G.pop);
      A.say(G, pick(OLD_AGE), "");
    }

    // --- people arrive and leave
    if (s.beds > pop && G.happy >= 35 && res.food > pop * 0.5 && res.water > pop * 0.5) {
      G.frac.arrive += (0.6 + pop * 0.035) * (G.happy / 60) * dt;
      while (G.frac.arrive >= 1 && s.beds > G.pop) { G.frac.arrive -= 1; G.pop++; if (Math.random() < 0.25) A.say(G, pick(ARRIVALS)); }
    } else G.frac.arrive = 0;
    if (G.happy < 22 && G.pop > 3) {
      G.frac.leave += G.pop * 0.04 * dt;
      while (G.frac.leave >= 1 && G.pop > 3) { G.frac.leave -= 1; G.pop--; A.say(G, "An unhappy settler left in the night.", "bad"); }
    }

    // --- construction
    // builders are people (crew.js): they carry materials to sites and build them; here sites that are done are finished
    for (const o of pending) if (o.built >= 0.999 && A.matFrac(o) >= 0.999) { finish(G, o); A.recount(G); }

    events(G, def);
  };

  function plant(G, o, amount) {
    const W = G.world;
    o.plantF = (o.plantF || 0) + amount * 0.8 * A.GRID * A.GRID;
    if (o.plantF < 1) return;
    o.plantF -= 1;
    const r = B[o.k].area;
    for (let tries = 0; tries < 30; tries++) {
      const x = Math.round(o.x + o.s / 2 + (Math.random() * 2 - 1) * r), y = Math.round(o.y + o.s / 2 + (Math.random() * 2 - 1) * r);
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
      const i = idx(G, x, y);
      if (G.occ[i] || W.road[i] || !(W.cover[i] === T.DIRT || W.cover[i] === T.SCRUB)) continue;
      if (W.cover[i] === T.SCRUB && W.amt[i] < 2) { W.amt[i] += 1; continue; }
      if (W.cover[i] === T.DIRT) { W.cover[i] = T.SCRUB; W.amt[i] = 1; G.dirty.push(i); return; }
      W.cover[i] = T.FOREST; W.amt[i] = 3; G.dirty.push(i); return;
    }
  }
  function scrubRad(G, o, amount) {
    const W = G.world, r = B[o.k].area;
    for (let y = o.y - r; y <= o.y + o.s + r; y++) for (let x = o.x - r; x <= o.x + o.s + r; x++) {
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
      const i = idx(G, x, y);
      if (W.rad[i] && Math.random() < amount * 3) { W.rad[i] = Math.max(0, W.rad[i] - 4); G.radDirty = true; }
    }
  }

  const pick = a => a[Math.floor(Math.random() * a.length)];
  const OLD_AGE = ["An old settler died peacefully in their sleep.", "The oldest of your people was buried at sundown.", "A grey-haired scavenger passed away, surrounded by friends.", "An elder died of old age. They remembered the world before."];
  // wellbeing (0 to 20 points) to work speed and life expectancy in days
  A.WELL_MAX = 20;
  A.workSpeed = w => 0.6 + Math.max(0, Math.min(20, w)) / 20 * 0.7;
  A.lifespan = w => 45 + Math.max(0, Math.min(20, w)) * 4;
  // radiation in the water next to a building that draws from it
  function waterNear(G, o) {
    const W = G.world; let t = 0, n = 0;
    for (let y = o.y - 2; y < o.y + o.s + 2; y++) for (let x = o.x - 2; x < o.x + o.s + 2; x++) {
      if (x < 0 || y < 0 || x >= W.w || y >= W.h || W.cover[y * W.w + x] !== T.WATER) continue;
      t += A.waterAt(W, x, y); n++;
    }
    return n ? t / n : 0;
  }
  function areaRad(G, o) {
    const W = G.world, r = B[o.k].area; let t = 0, n = 0;
    for (let y = o.y - r; y <= o.y + o.s + r; y += 3) for (let x = o.x - r; x <= o.x + o.s + r; x += 3) {
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
      t += W.rad[idx(G, x, y)]; n++;
    }
    return n ? t / n : 0;
  }
  const ARRIVALS = ["A scavenger with a dog asks to join you.", "A family walks in from the dust.", "A trader decides to stay.", "A former soldier offers their rifle.", "A wanderer trades their story for a bed.", "Twins arrive, sunburnt and hungry."];
  const RAIDERS = ["The Rust Jaws", "Bone Kings", "the Ash Riders", "a scrap gang", "the Glass Eyes", "Mother Teeth's crew"];

  function events(G, def) {
    const e = G.ev, d = G.day, res = G.res;
    if (d > e.raid) {
      const str = A.raidStrength(G, d);
      const who = pick(RAIDERS);
      if (def >= str) {
        const loot = Math.round(5 + str * 0.6);
        G.res.caps += loot;
        A.say(G, `Raiders! ${cap(who)} attacked and were driven off. You took ${loot} caps from the bodies.`, "good");
      } else {
        const lose = Math.min(0.35, 0.1 + (str - def) / str * 0.3);
        for (const r of ["food", "water", "scrap", "wood", "parts"]) res[r] = Math.floor(res[r] * (1 - lose));
        const killed = Math.min(G.pop - 1, Math.floor((str - def) / 12));
        G.pop -= Math.max(0, killed); G.deaths += Math.max(0, killed);
        A.say(G, `Raiders! ${cap(who)} broke through and stole ${Math.round(lose * 100)}% of your stores${killed > 0 ? `; ${killed} settler${killed > 1 ? "s" : ""} died` : ""}. Build watchtowers.`, "bad");
      }
      e.raid = d + 6 + Math.random() * 6;
      G.lastRaid = { d, str, def };
    } else if (d > e.raid - 1 && e.warned !== Math.floor(e.raid)) {
      e.warned = Math.floor(e.raid);
      A.say(G, `Scouts see raider dust on the horizon. Defence ${Math.round(def)}, they look about ${Math.round(A.raidStrength(G, e.raid))} strong.`, "warn");
    }
    if (d > e.storm) {
      const len = 1.5 + Math.random() * 1.5;
      e.stormUntil = d + len; e.storm = d + 10 + Math.random() * 8;
      A.say(G, "A rad storm rolls in. Water collection drops and people fall sick.", "bad");
    }
    if (d > e.caravan) {
      e.caravanUntil = d + 2; e.caravan = d + 7 + Math.random() * 6;
      A.say(G, "A trade caravan has arrived. Open Trade to buy and sell (2 days).", "good");
    }
    if (d > e.wander) {
      e.wander = d + 6 + Math.random() * 8;
      const n = 1 + Math.floor(Math.random() * 3);
      if (G.stats.beds - G.pop >= n && G.happy > 30) { G.pop += n; A.say(G, `${n === 1 ? "A wanderer" : n + " wanderers"} found your lights and joined you.`, "good"); }
    }
  }
  A.raidStrength = (G, d) => 3 + Math.max(0, d - 10) * 0.55 + G.pop * 0.22;
  const cap = s => s[0].toUpperCase() + s.slice(1);

  A.canTrade = G => G.day < G.ev.caravanUntil || G.blds.some(o => o.k === "market" && o.built >= 1);
  A.trade = (G, r, qty) => {
    const market = G.blds.some(o => o.k === "market" && o.built >= 1);
    const p = PRICE[r];
    if (qty > 0) { // buy
      const cost = Math.ceil(p * qty * (market ? 1 : 1.3) * (G.tech.includes("trade") ? 0.85 : 1));
      if (G.res.caps < cost) return "Not enough caps";
      if (G.res[r] + qty > G.stats.cap) return "No room to store it";
      G.res.caps -= cost; G.res[r] += qty;
    } else {
      const n = -qty;
      if (G.res[r] < n) return "You don't have that much";
      G.res[r] -= n; G.res.caps += Math.floor(p * n * (market ? 0.6 : 0.45) * (G.tech.includes("trade") ? 1.2 : 1));
    }
    return "";
  };

  // ---- research
  A.canResearch = (G, id) => {
    const t = A.TECH.find(x => x.id === id);
    if (!t) return "Unknown";
    if (G.tech.includes(id)) return "Done";
    if (t.tier > G.tier) return `Needs ${A.TIERS[t.tier].name}`;
    if (t.need && !G.tech.includes(t.need)) return `Needs ${A.TECH.find(x => x.id === t.need).name}`;
    if ((G.res.research || 0) < t.cost) return "Not enough research";
    return "";
  };
  A.research = (G, id) => {
    const why = A.canResearch(G, id);
    if (why) return why;
    const t = A.TECH.find(x => x.id === id);
    G.res.research -= t.cost; G.tech.push(id);
    A.say(G, `Your scholars worked out ${t.name}. ${t.desc}`, "good");
    A.recount(G);
    return "";
  };

  // Who is doing what. jobless = able settlers with no job in a building (they build, or sit idle)
  A.workforce = G => {
    const s = G.stats, able = Math.max(0, Math.floor(G.pop - G.sick)), working = s.workers || 0;
    return { able, working, building: s.builders || 0, idle: s.idle || 0, jobless: Math.max(0, able - working), open: Math.max(0, (s.jobs || 0) - working) };
  };

  // What's missing before the next tier. Empty list = ready.
  A.tierNeeds = G => {
    const t = A.TIERS[G.tier + 1];
    if (!t) return null;
    const out = [];
    if (G.pop < t.pop) out.push(`${t.pop} people (you have ${G.pop})`);
    if (t.happy && G.happy < t.happy) out.push(`happiness ${t.happy}+`);
    if (t.power && G.stats.power < t.power) out.push(`${t.power} power`);
    if (G.nation && G.tier + 1 === A.TIERS.length - 1) { const n = Object.keys(G.nation.regions).length; if (n < 3) out.push(`3 settled regions of the country (you have ${n})`); }
    for (const k of t.needs || []) if (!G.blds.some(o => o.k === k && o.built >= 1)) out.push(B[k].seat ? `a ${B[k].name} (tap your ${B[A.seat(G).upFrom || A.seat(G).k].name} and upgrade it)` : `a ${B[k].name}`);
    return out;
  };
  A.advance = G => {
    const n = A.tierNeeds(G);
    if (!n || n.length) return false;
    G.tier++;
    A.say(G, `${G.world.name} is now a ${A.TIERS[G.tier].name}! Your land has grown.`, "good");
    if (G.tier === A.TIERS.length - 1) G.won = true;
    return true;
  };

  // ---- save and load
  A.serialize = G => {
    const W = G.world;
    const preset = A.PRESET_IDS.includes(W.id);
    return {
      v: 3, grid: A.GRID, map: W.region ? { region: W.region } : preset ? { id: W.id } : W.src, nation: G.nation || null, cover: A.b64(A.rle(W.cover)), amt: A.b64(A.rle(W.amt)), road: A.b64(A.rle(W.road)), rad: A.b64(A.rle(W.rad)), radL: A.radPack ? A.radPack(W) : null, wind: G.wind,
      craters: W.craters, hub: G.hub, tier: G.tier, day: G.day, speed: G.speed, res: (() => { const r = { ...G.res }, l = A.crewLoads ? A.crewLoads(G) : {}; for (const k in l) r[k] = (r[k] || 0) + l[k]; return r; })(), pop: G.pop, sick: G.sick, happy: G.happy, well: G.well,
      deaths: G.deaths, blds: G.blds, nextId: G.nextId, tech: G.tech, log: G.log.slice(0, 20), ev: G.ev, frac: G.frac, won: G.won,
    };
  };
  A.deserialize = async S => {
    if ((S.v !== 2 && S.v !== 3) || S.grid !== A.GRID) throw new Error("This save was made by an older version of Ashland, before the finer map grid, and can't be opened. Start a new game.");
    const src = S.map.region ? await A.regionSource(await A.loadCountry(S.map.region.c), S.map.region.rx, S.map.region.ry) : S.map.id && A.PRESET_IDS.includes(S.map.id) ? await A.loadPreset(S.map.id) : S.map;
    const W = A.buildWorld(src), n = W.w * W.h;
    W.cover = A.unrle(A.unb64(S.cover), n); W.amt = A.unrle(A.unb64(S.amt), n); W.road = A.unrle(A.unb64(S.road), n); W.rad = A.unrle(A.unb64(S.rad), n); W.craters = S.craters || W.craters;
    W.radW = W.radA = null; if (A.radUnpack) A.radUnpack(W, S.radL);
    // big objects come from the map; ones already cleared are gone (saves from 0.9 kept every tile separate)
    if (S.v < 3) W.big.fill(0);
    else for (let i = 0; i < n; i++) if (W.big[i]) { const a = W.big[i] - 1; if (!A.needsClear(W.cover[a]) || !W.amt[a]) W.big[i] = 0; }
    const G = { ...A.newGame(W, S.hub.x, S.hub.y) };
    Object.assign(G, { tier: S.tier, day: S.day, speed: S.speed || 1, res: S.res, pop: S.pop, sick: S.sick, happy: S.happy, well: S.well ?? 10, deaths: S.deaths,
      blds: S.blds, nextId: S.nextId, tech: S.tech || [], log: S.log || [], ev: S.ev, frac: S.frac, won: S.won, occ: new Int32Array(W.w * W.h) });
    G.jobs = new Map();
    for (const o of G.blds) if (o.k !== "road" && o.k !== "clear")
      for (let yy = o.y; yy < o.y + o.s; yy++) for (let xx = o.x; xx < o.x + o.s; xx++) G.occ[yy * W.w + xx] = o.id;
    else for (let yy = o.y; yy < o.y + (o.s || 1); yy++) for (let xx = o.x; xx < o.x + (o.s || 1); xx++) G.jobs.set(yy * W.w + xx, o);
    G.res.research ||= 0; G.wind = S.wind; G.nation = S.nation || null;
    A.recount(G);
    return G;
  };
})();
