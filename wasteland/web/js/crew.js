// Ashland: workers and haulers. Every worker in a working building is a person in the simulation.
//  - Each building keeps a small stock of what it needs (its input, e.g. scrap and wood at a workshop) and of what it
//    has made (its output, e.g. parts). It only works while its input has something in it and its output has room.
//  - Goods only move when someone carries them: inputs from a store to the building, outputs from the building to a
//    store. Haulers (from a hauling post) do nothing else; a building's own workers do it themselves when their
//    building runs dry or fills up.
//  - Gatherers (woodcutters, scavengers, hunters) take trees and ruins apart a piece at a time and carry the pieces
//    back to their hut.
// What you see is exactly what happens: each "+1" over a worker is one piece made, and each load on a head is the
// exact number of pieces being carried.
window.ASH = window.ASH || {};
(() => {
  const A = ASH, B = A.B, T = A.T;
  const STORED = ["food", "water", "wood", "scrap", "parts", "meds", "iso"];
  const SPEED = 740, ROAD_SPEED = 1380; // tiles a day, off and on roads and paths
  const LOAD = { mine: 3, roam: 2 }; // pieces a gatherer brings home in one trip
  const CARRY = 5, HAUL_CARRY = 8; // what a worker or a hauler (with a handcart) carries in one trip
  A.CARRY = CARRY; A.HAUL_CARRY = HAUL_CARRY;

  // How each kind of building's workers work. null: no workers in the simulation (guards, teachers and so on).
  A.crewMode = k => {
    const b = B[k]; if (!b || !b.jobs) return null;
    if (b.haul) return "haul";
    const makes = b.make && Object.keys(b.make).some(r => STORED.includes(r) || r === "research");
    const uses = b.use && Object.keys(b.use).some(r => STORED.includes(r));
    if (!makes && !uses) return null;
    return b.mine ? "mine" : b.wild ? "roam" : b.soil || k === "cellar" || k === "coop" || k === "hydro" ? "field" : "post";
  };
  // a building's own small stocks
  A.inCap = (k, r) => Math.max(4, Math.min(24, Math.ceil(((B[k].use || {})[r] || 0) * 1.5)));
  A.outCap = (k, r) => Math.max(6, Math.min(36, Math.ceil(((B[k].make || {})[r] || 0) * 1.2)));
  A.ins = k => B[k].jobs ? Object.keys(B[k].use || {}).filter(r => STORED.includes(r)) : [];
  A.outs = k => B[k].jobs ? Object.keys(B[k].make || {}).filter(r => STORED.includes(r)) : [];

  const idx = (G, x, y) => y * G.world.w + x;
  const tileObj = (x, y) => ({ x: Math.floor(x), y: Math.floor(y), s: 1, id: "t" + (Math.floor(y) * 10000 + Math.floor(x)) });
  const centre = o => ({ x: o.x + o.s / 2, y: o.y + o.s / 2 });
  const sumLoad = a => { let n = 0; for (const r in a.load) n += a.load[r]; return n; };
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  let routeBudget = 0;

  // Walk to an object (building or tile) by road where there is one; false if no route could be worked out this step
  function walkTo(G, a, to, at) {
    if (routeBudget-- <= 0) return false;
    const from = tileObj(a.x, a.y);
    let pts = A.route ? A.route(G, from, to) : null;
    const c = at || centre(to);
    // the route runs tile middle to tile middle: start from where they stand and end on the exact spot
    pts = pts && pts.length >= 2 ? pts.map(p => ({ x: p.x, y: p.y })) : [{ x: a.x, y: a.y }, { x: c.x, y: c.y }];
    pts[0] = { x: a.x, y: a.y }; pts[pts.length - 1] = { x: c.x, y: c.y };
    a.pts = pts; a.k = 0;
    return true;
  }
  function move(G, a, dt) {
    const W = G.world, ws = G.workSpeed || 1;
    let left = dt * ws;
    a.vx = a.vy = 0;
    while (left > 0 && a.pts) {
      const p = a.pts[a.k + 1];
      if (!p) { a.pts = null; break; }
      const ti = idx(G, Math.min(W.w - 1, Math.max(0, Math.floor(a.x))), Math.min(W.h - 1, Math.max(0, Math.floor(a.y))));
      const sp = W.road[ti] || G.occ[ti] ? ROAD_SPEED : SPEED;
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), can = sp * left;
      if (d > 1e-6) { a.vx = dx / d * sp * ws; a.vy = dy / d * sp * ws; a.dir = Math.atan2(dx, dy); }
      if (d <= can) { a.x = p.x; a.y = p.y; a.k++; left -= d / sp; }
      else { a.x += dx / d * can; a.y += dy / d * can; left = 0; }
    }
    return !a.pts; // arrived
  }

  // the nearest tile with trees or ruins left to work, within the building's reach
  function findTile(G, o, kinds) {
    const W = G.world, r = B[o.k].area, c = centre(o);
    let best = -1, bd = 1e9;
    for (let y = Math.max(0, Math.floor(c.y - r)); y <= Math.min(W.h - 1, Math.ceil(c.y + r)); y++)
      for (let x = Math.max(0, Math.floor(c.x - r)); x <= Math.min(W.w - 1, Math.ceil(c.x + r)); x++) {
        const i = idx(G, x, y); let d = (x + 0.5 - c.x) ** 2 + (y + 0.5 - c.y) ** 2;
        if (d > r * r || G.occ[i] || W.amt[i] === 0 || !kinds.includes(W.cover[i]) || !A.inLand(G, x, y)) continue;
        if (G.crew.some(b => b.tgt === i && b.o !== o)) d += 40; // spread out over the woods
        if (d < bd) { bd = d; best = i; }
      }
    return best;
  }
  const wildTile = (G, o) => {
    const W = G.world, r = B[o.k].area, c = centre(o);
    for (let n = 0; n < 40; n++) {
      const x = Math.floor(c.x + (Math.random() * 2 - 1) * r), y = Math.floor(c.y + (Math.random() * 2 - 1) * r);
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
      const cv = W.cover[idx(G, x, y)];
      if ((cv === T.FOREST || cv === T.SCRUB || cv === T.MARSH) && !G.occ[idx(G, x, y)]) return idx(G, x, y);
    }
    return -1;
  };
  // a spot to stand and work: in the beds of a field, or just outside the door of a workshop or pump
  const spot = (o, mode) => {
    const c = centre(o), a = Math.random() * 6.283;
    if (mode === "field") { const r = Math.random() * (o.s / 2 - 0.4); return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }; }
    const r = o.s / 2 + 0.35; return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
  };
  const door = o => { const c = centre(o); return { x: c.x, y: o.y + o.s + 0.3 }; };
  const nearestStore = (G, p) => {
    let best = null, bd = 1e9;
    for (const s of G.blds) if (s.built >= 1 && B[s.k].store) { const d = d2(centre(s), p); if (d < bd) { bd = d; best = s; } }
    return best;
  };
  const fx = (G, e) => { (G.fx ||= []).push(e); if (G.fx.length > 300) G.fx.splice(0, G.fx.length - 300); };
  const gain = (G, r, v) => { G.res[r] = r === "research" || r === "caps" ? (G.res[r] || 0) + v : Math.min(G.stats.cap, (G.res[r] || 0) + v); };
  const room = (o, r) => A.outCap(o.k, r) - ((o.out || {})[r] || 0);
  // Building sites: materials have to be carried to them, and they can only be built as far as what has arrived
  A.matFrac = o => {
    if (!o.need) return 1;
    let n = 0, g = 0;
    for (const r in o.need) { n += o.need[r]; g += Math.min(o.need[r], (o.got || {})[r] || 0); }
    return n ? g / n : 1;
  };
  const pri = o => o.pri ?? 1;
  const siteRest = (o, bk, r) => (o.need[r] || 0) - ((o.got || {})[r] || 0) - ((bk.inc.get(o) || {})[r] || 0);

  // put whatever someone carries straight into the stocks (sent home, or their building was pulled down)
  function dropAll(G, a, at) {
    const out = {};
    for (const r in a.load) if (a.load[r] > 0) { gain(G, r, a.load[r]); out[r] = a.load[r]; }
    a.load = {};
    if (Object.keys(out).length && at) { const c = centre(at); fx(G, { t: "drop", x: c.x, y: c.y, load: out }); }
  }

  // What is already on its way to or from each building: worked out fresh each step from what everyone is doing.
  function bookings(G) {
    const inc = new Map(), outg = new Map();
    for (const a of G.crew) if (a.job) book({ inc, outg }, a.job);
    return { inc, outg };
  }
  function book(bk, job) {
    const m = job.kind === "in" ? bk.inc : bk.outg;
    if (!m.has(job.o)) m.set(job.o, {});
    const e = m.get(job.o); e[job.r] = (e[job.r] || 0) + job.n;
  }
  // The most useful trip for someone: fill a building that is running low, or empty one that is filling up.
  // own: only this building (a building's own workers); otherwise any building (haulers).
  function pickJob(G, a, bk, own, cap) {
    let best = null, bs = 0;
    const list = own ? [own] : G.blds;
    for (const o of list) {
      if (!own && o.built < 1 && o.need) { // haulers bring materials to building sites too, most important first
        const near = 1 / (1 + Math.sqrt(d2(centre(o), a)) / 60);
        for (const r in o.need) {
          const rest = siteRest(o, bk, r);
          if (rest < 1 || (G.res[r] || 0) < 1) continue;
          const s = (0.8 + pri(o) * 0.45) * near;
          if (s > bs) { bs = s; best = { kind: "in", o, r, n: Math.min(cap, Math.ceil(rest), Math.floor(G.res[r])) }; }
        }
        continue;
      }
      if (o.built < 1 || !o.on || !B[o.k].jobs) continue;
      const near = own ? 1 : 1 / (1 + Math.sqrt(d2(centre(o), a)) / 60);
      for (const r of A.ins(o.k)) {
        const c = A.inCap(o.k, r), have = ((o.inv || {})[r] || 0) + ((bk.inc.get(o) || {})[r] || 0);
        const lowAt = own ? c * 0.34 : c * 0.75; // haulers keep buildings topped up; workers go only when it's nearly empty
        if (have >= lowAt || (G.res[r] || 0) < 1) continue;
        const s = (1.2 - have / c) * near;
        if (s > bs) { bs = s; best = { kind: "in", o, r, n: Math.min(cap, Math.floor(c - have), Math.floor(G.res[r])) }; }
      }
      for (const r of A.outs(o.k)) {
        const c = A.outCap(o.k, r), have = ((o.out || {})[r] || 0) - ((bk.outg.get(o) || {})[r] || 0);
        // a gatherer's hut is emptied before it is too full to take a load in; a workshop's when it's nearly full
        const fullAt = own ? c - (LOAD[A.crewMode(o.k)] || 1) - 1 : Math.min(c * 0.3, 3);
        if (have < Math.max(1, fullAt)) continue;
        const s = (have / c + 0.1) * near;
        if (s > bs) { bs = s; best = { kind: "out", o, r, n: Math.min(cap, Math.floor(have)) }; }
      }
    }
    return best && best.n >= 1 ? best : null;
  }
  // set off on a carrying trip
  function startJob(G, a, job, bk) {
    if (job.kind === "in") {
      const s = nearestStore(G, centre(job.o));
      if (!s) return false;
      job.store = s;
      if (!walkTo(G, a, s)) return false;
      a.st = "fetch";
    } else {
      if (!walkTo(G, a, job.o, door(job.o))) return false;
      a.st = "collect";
    }
    a.job = job; book(bk, job);
    return true;
  }

  // Keep the right number of workers for each building, then move them all on by dt days.
  // o.rate: the building's output per day at its current pace, set by A.step.
  A.crewStep = (G, dt) => {
    G.crew ||= [];
    routeBudget = 30;
    const by = new Map();
    for (const a of G.crew) { const key = a.role === "build" ? "build" : a.o; if (!by.has(key)) by.set(key, []); by.get(key).push(a); }
    const keep = [];
    for (const o of G.blds) {
      if (o.built < 1 || !A.crewMode(o.k)) continue;
      const list = by.get(o) || []; by.delete(o);
      const want = o.on ? o.staff || 0 : 0;
      while (list.length > want) { const a = list.pop(); dropAll(G, a, null); } // sent home: their load goes straight in
      while (list.length < want) { const c = door(o); list.push({ id: (G.crewId = (G.crewId || 0) + 1), o, x: c.x, y: c.y, st: "start", load: {}, prog: {}, tgt: -1, pts: null, dir: 0, vx: 0, vy: 0, job: null }); }
      keep.push(...list);
    }
    // builders: everyone without a job building, homed at the campfire or hall
    const seat = A.seat(G), bl = (by.get("build") || []); by.delete("build");
    const wantB = seat ? G.stats.builders || 0 : 0;
    while (bl.length > wantB) { const a = bl.pop(); dropAll(G, a, null); }
    while (bl.length < wantB) { const c = door(seat); bl.push({ id: (G.crewId = (G.crewId || 0) + 1), o: seat, role: "build", x: c.x + (Math.random() - 0.5) * 2, y: c.y, st: "start", load: {}, prog: {}, tgt: -1, pts: null, dir: 0, vx: 0, vy: 0, job: null, site: null }); }
    for (const a of bl) a.o = seat;
    keep.push(...bl);
    for (const [, list] of by) for (const a of list) dropAll(G, a, null); // their building was pulled down
    G.crew = keep;
    const bk = bookings(G);
    const alive = new Set(G.blds);

    const carp = (G.tech.includes("carpentry") ? 1.25 : 1) * (A.techFx ? A.techFx(G).g.build : 1);
    const onSite = new Map(); for (const a of G.crew) if (a.site) onSite.set(a.site, (onSite.get(a.site) || 0) + 1);
    for (const a of G.crew) {
      if (a.role === "build") { builder(G, a, dt, bk, alive, onSite, carp); continue; }
      const o = a.o, b = B[o.k], mode = A.crewMode(o.k), kinds = b.mine === "scrap" ? [T.RUIN_L, T.RUIN_D] : [T.FOREST, T.SCRUB];
      if (a.job && !alive.has(a.job.o)) { dropAll(G, a, null); a.job = null; a.pts = null; a.st = "start"; } // that building is gone
      if (a.job && a.job.store && !alive.has(a.job.store)) { a.job.store = nearestStore(G, a); if (!a.job.store) { dropAll(G, a, null); a.job = null; a.pts = null; a.st = "start"; } }
      a.busy = false;
      if (a.pts) { if (!move(G, a, dt)) continue; a.arrived = true; } else { a.vx = a.vy = 0; }
      if (a.arrived) {
        a.arrived = false;
        const j = a.job;
        if (a.st === "fetch") { // at the store: take what the building needs
          const n = Math.min(j.n, Math.floor(G.res[j.r] || 0));
          if (n < 1) { a.job = null; a.st = "start"; }
          else {
            G.res[j.r] -= n; a.load[j.r] = n; j.n = n;
            const c = centre(j.store); fx(G, { t: "take", x: c.x, y: c.y, load: { [j.r]: n } });
            a.st = walkTo(G, a, j.o, door(j.o)) ? "bring" : "bringWait";
          }
        } else if (a.st === "bring") { // at the building: put it in its input (or on the pile at a building site)
          const box = j.o.built < 1 && j.o.need ? (j.o.got ||= {}) : (j.o.inv ||= {});
          box[j.r] = (box[j.r] || 0) + (a.load[j.r] || 0);
          const c = centre(j.o); fx(G, { t: "drop", x: c.x, y: c.y, load: { [j.r]: a.load[j.r] || 0 }, into: true });
          a.load = {}; a.job = null; a.st = "start";
        } else if (a.st === "collect") { // at the building: take from its output
          j.o.out ||= {};
          const n = Math.min(j.n, Math.floor(j.o.out[j.r] || 0));
          if (n < 1) { a.job = null; a.st = "start"; }
          else {
            j.o.out[j.r] -= n; a.load[j.r] = n; j.n = n;
            const s = nearestStore(G, a);
            if (!s) { dropAll(G, a, j.o); a.job = null; a.st = "start"; }
            else { j.store = s; a.st = walkTo(G, a, s) ? "stow" : "stowWait"; }
          }
        } else if (a.st === "stow") { // at the store: put it away
          dropAll(G, a, j.store); a.job = null; a.st = "start";
        } else if (a.st === "home") { // a gatherer back at the hut with a load
          o.out ||= {};
          for (const r in a.load) o.out[r] = (o.out[r] || 0) + a.load[r];
          const c = centre(o); fx(G, { t: "drop", x: c.x, y: c.y, load: { ...a.load }, into: true });
          a.load = {}; a.st = "start";
        } else if (a.st === "go") a.st = mode === "haul" ? "wait" : "work";
      }
      // a route that couldn't be worked out last step: try again
      if (a.st === "bringWait") { if (walkTo(G, a, a.job.o, door(a.job.o))) a.st = "bring"; continue; }
      if (a.st === "stowWait") { if (walkTo(G, a, a.job.store)) a.st = "stow"; continue; }

      if (a.st === "start") {
        // a gatherer with something in hand takes it home first
        if ((mode === "mine" || mode === "roam") && sumLoad(a)) { if (walkTo(G, a, o, door(o))) a.st = "home"; continue; }
        // haulers: whatever trip is most needed anywhere
        if (mode === "haul") {
          const job = pickJob(G, a, bk, null, HAUL_CARRY);
          if (job) startJob(G, a, job, bk);
          else if (d2(a, centre(o)) > (o.s / 2 + 1.2) ** 2) { if (walkTo(G, a, o, spot(o, "post"))) a.st = "go"; }
          else a.st = "wait";
          continue;
        }
        // workers: keep their own building supplied and emptied
        const job = pickJob(G, a, bk, o, CARRY);
        if (job) { startJob(G, a, job, bk); continue; }
        // then go and work
        if (mode === "mine") {
          if (A.outs(o.k).some(r => room(o, r) < LOAD.mine)) { a.st = "wait"; o.note = "Hut is full: waiting for it to be carried away"; continue; }
          const t = findTile(G, o, kinds);
          o.dry = t < 0;
          if (t < 0) { a.tgt = -1; a.st = "wait"; continue; }
          a.tgt = t; const W = G.world, tx = t % W.w, ty = (t / W.w) | 0, ang = Math.random() * 6.283;
          if (walkTo(G, a, tileObj(tx, ty), { x: tx + 0.5 + Math.cos(ang) * 0.45, y: ty + 0.5 + Math.sin(ang) * 0.45 })) a.st = "go";
        } else if (mode === "roam") {
          if (A.outs(o.k).some(r => room(o, r) < LOAD.roam)) { a.st = "wait"; continue; }
          const t = wildTile(G, o); if (t < 0) { a.st = "wait"; continue; }
          a.tgt = t; const W = G.world;
          if (walkTo(G, a, tileObj(t % W.w, (t / W.w) | 0))) a.st = "go";
        } else {
          const p = spot(o, mode);
          a.pts = [{ x: a.x, y: a.y }, p]; a.k = 0; a.st = "go"; a.tgt = -1;
        }
        continue;
      }
      if (a.st === "wait") { if (Math.random() < dt * (mode === "haul" ? 80 : 20)) a.st = "start"; continue; } // look again shortly
      if (a.st !== "work") continue;

      // working: each worker makes their share of the building's output, a piece at a time
      const n = Math.max(1, o.staff || 1), toHut = mode === "mine" || mode === "roam";
      for (const [r, v] of Object.entries(o.rate || {})) {
        if (v <= 0) continue;
        if (r !== "research" && !toHut && room(o, r) < 1) continue;
        a.busy = true;
        a.prog[r] = (a.prog[r] || 0) + v / n * dt;
        while (a.prog[r] >= 1) {
          if (mode === "mine" && r === b.mine) { // a piece comes off the tree or out of the rubble
            const W = G.world;
            if (a.tgt < 0 || W.amt[a.tgt] === 0 || !kinds.includes(W.cover[a.tgt])) { a.prog[r] = Math.min(a.prog[r], 0.99); a.st = "start"; break; }
            A.takePiece(G, a.tgt);
          }
          a.prog[r] -= 1;
          const cx = a.x, cy = a.y;
          fx(G, { t: "piece", x: cx, y: cy, r, n: 1, id: a.id });
          if (r === "research") { gain(G, r, 1); continue; }
          if (toHut) a.load[r] = (a.load[r] || 0) + 1;
          else { o.out ||= {}; o.out[r] = (o.out[r] || 0) + 1; if (room(o, r) < 1) break; }
          if (mode === "mine" && b.mine === "scrap") { a.prog.wood = (a.prog.wood || 0) + 0.3; if (a.prog.wood >= 1) { a.prog.wood -= 1; a.load.wood = (a.load.wood || 0) + 1; fx(G, { t: "piece", x: cx, y: cy, r: "wood", n: 1, id: a.id }); } }
        }
      }
      if (a.st !== "work") continue;
      if (!Object.keys(o.rate || {}).length) a.busy = o.eff > 0; // a generator, saloon or barracks: busy while it runs
      if (toHut && sumLoad(a) >= LOAD[mode]) { a.st = "start"; continue; }
      // now and then look up from the work to see if the building needs anything carried
      if (Math.random() < dt * (mode === "field" ? 3 : 2)) a.st = "start";
    }
  };
  // A builder: pick the most important site that needs them, carry its materials there, then build it.
  function builder(G, a, dt, bk, alive, onSite, carp) {
    const leave = () => { if (a.site) onSite.set(a.site, (onSite.get(a.site) || 1) - 1); a.site = null; };
    if (a.job && !alive.has(a.job.o)) { dropAll(G, a, null); a.job = null; a.pts = null; a.st = "start"; }
    if (a.site && (!alive.has(a.site) || a.site.built >= 1)) { leave(); if (a.st === "go" || a.st === "build") { a.pts = null; a.st = "start"; } }
    a.busy = false;
    if (a.pts) { if (!move(G, a, dt)) return; a.arrived = true; } else { a.vx = a.vy = 0; }
    if (a.arrived) {
      a.arrived = false; const j = a.job;
      if (a.st === "fetch") {
        const n = Math.min(j.n, Math.floor(G.res[j.r] || 0));
        if (n < 1) { a.job = null; a.st = "start"; }
        else { G.res[j.r] -= n; a.load[j.r] = n; j.n = n; const c = centre(j.store); fx(G, { t: "take", x: c.x, y: c.y, load: { [j.r]: n } }); a.st = walkTo(G, a, j.o, door(j.o)) ? "bring" : "bringWait"; }
      } else if (a.st === "bring") {
        const box = j.o.built < 1 && j.o.need ? (j.o.got ||= {}) : (j.o.inv ||= {});
        box[j.r] = (box[j.r] || 0) + (a.load[j.r] || 0);
        const c = centre(j.o); fx(G, { t: "drop", x: c.x, y: c.y, load: { [j.r]: a.load[j.r] || 0 }, into: true });
        a.load = {}; a.job = null; a.st = "start";
      } else if (a.st === "go") a.st = "build";
      else if (a.st === "home") a.st = "wait";
    }
    if (a.st === "bringWait") { if (walkTo(G, a, a.job.o, door(a.job.o))) a.st = "bring"; return; }
    if (a.st === "wait") { if (Math.random() < dt * 60) a.st = "start"; return; }
    if (a.st === "build") {
      const o = a.site;
      if (!o) { a.st = "start"; return; }
      const cap = A.matFrac(o);
      if (o.built >= cap - 1e-4) { leave(); a.st = "start"; return; } // used up what has been brought: go and fetch more
      a.busy = true;
      o.built = Math.min(cap, o.built + (G.workSpeed || 1) * carp * dt / Math.max(0.05, o.work || B[o.k].build || 0.5));
      return;
    }
    if (a.st !== "start") return;
    if (sumLoad(a)) { dropAll(G, a, null); }
    // the most important site that has something for them to do; nearest first within the same priority
    let best = null, bs = -1e9, bestJob = null;
    for (const o of G.blds) {
      if (o.built >= 1) continue;
      const c = centre(o), sc = pri(o) * 1e5 - Math.sqrt(d2(c, a));
      if (sc <= bs) continue;
      let job = null;
      if (o.need) for (const r in o.need) {
        const rest = siteRest(o, bk, r);
        if (rest >= 1 && (G.res[r] || 0) >= 1) { job = { kind: "in", o, r, n: Math.min(CARRY, Math.ceil(rest), Math.floor(G.res[r])) }; break; }
      }
      const canWork = o.built < A.matFrac(o) - 1e-4 && (onSite.get(o) || 0) < Math.max(3, Math.ceil(o.s / 2));
      if (!job && !canWork) continue;
      best = o; bs = sc; bestJob = job;
    }
    if (!best) { a.st = "wait"; if (d2(a, door(a.o)) > 9 && Math.random() < 0.05) { walkTo(G, a, a.o, door(a.o)); a.st = "home"; } return; }
    if (bestJob) { startJob(G, a, bestJob, bk); return; }
    // walk to a spot on the edge of the site (on a tile being cleared: right next to it) and get to work
    const c = centre(best), ang = Math.random() * 6.283, r = best.k === "clear" || best.k === "road" ? 0.5 : best.s / 2 + 0.3;
    if (walkTo(G, a, best, { x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r })) { a.site = best; onSite.set(best, (onSite.get(best) || 0) + 1); a.st = "go"; }
  }

  // what is in people's hands, counted in with the stocks when saving
  A.crewLoads = G => { const out = {}; for (const a of G.crew || []) for (const r in a.load) out[r] = (out[r] || 0) + a.load[r]; return out; };
  // what a building held when it was pulled down goes back to the stores
  A.emptyBuilding = (G, o) => { for (const m of [o.inv, o.out]) for (const r in m || {}) if (m[r] > 0) gain(G, r, Math.floor(m[r])); o.inv = {}; o.out = {}; };
})();
