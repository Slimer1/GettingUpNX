// Ashland: workers. Every worker in a production building is a person in the simulation: they walk to where the
// work is, make goods one piece at a time (a tree felled log by log, a bed of beans picked basket by basket), carry
// what they made to the nearest store and only then is it added to your stocks. What you see them do is exactly what
// gets made: each "+1" over a worker is one piece in their load, and each "+N" at a store is what was put away.
window.ASH = window.ASH || {};
(() => {
  const A = ASH, B = A.B, T = A.T;
  const STORED = ["food", "water", "wood", "scrap", "parts", "meds"];
  const SPEED = 740, ROAD_SPEED = 1380; // tiles a day, off and on roads and paths
  const LOAD = { mine: 3, roam: 2, field: 4, post: 4 }; // pieces carried in one trip

  // Which buildings have workers who make things, and how they work
  A.crewMode = k => {
    const b = B[k]; if (!b || !b.jobs || !b.make) return null;
    if (!Object.keys(b.make).some(r => STORED.includes(r) || r === "research")) return null;
    return b.mine ? "mine" : b.wild ? "roam" : b.soil || k === "cellar" || k === "coop" || k === "hydro" ? "field" : "post";
  };

  const idx = (G, x, y) => y * G.world.w + x;
  const tileObj = (x, y) => ({ x: Math.floor(x), y: Math.floor(y), s: 1, id: "t" + (Math.floor(y) * 10000 + Math.floor(x)) });
  const centre = o => ({ x: o.x + o.s / 2, y: o.y + o.s / 2 });
  const sumLoad = a => { let n = 0; for (const r in a.load) n += a.load[r]; return n; };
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
    const W = G.world;
    let left = dt;
    a.vx = a.vy = 0;
    while (left > 0 && a.pts) {
      const p = a.pts[a.k + 1];
      if (!p) { a.pts = null; break; }
      const ti = idx(G, Math.min(W.w - 1, Math.max(0, Math.floor(a.x))), Math.min(W.h - 1, Math.max(0, Math.floor(a.y))));
      const sp = W.road[ti] || G.occ[ti] ? ROAD_SPEED : SPEED;
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), can = sp * left;
      if (d > 1e-6) { a.vx = dx / d * sp; a.vy = dy / d * sp; a.dir = Math.atan2(dx, dy); }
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
  const nearestStore = (G, a) => {
    let best = null, bd = 1e9;
    for (const s of G.blds) if (s.built >= 1 && B[s.k].store) { const c = centre(s), d = (c.x - a.x) ** 2 + (c.y - a.y) ** 2; if (d < bd) { bd = d; best = s; } }
    return best;
  };
  const fx = (G, e) => { (G.fx ||= []).push(e); if (G.fx.length > 300) G.fx.splice(0, G.fx.length - 300); };
  const gain = (G, r, v) => { G.res[r] = r === "research" || r === "caps" ? (G.res[r] || 0) + v : Math.min(G.stats.cap, (G.res[r] || 0) + v); };

  function deliver(G, a, store) {
    const out = {};
    for (const r in a.load) if (a.load[r] > 0) { gain(G, r, a.load[r]); out[r] = a.load[r]; }
    a.load = {};
    if (Object.keys(out).length) { const c = centre(store || a.o); fx(G, { t: "drop", x: c.x, y: c.y, load: out }); }
  }

  // Keep the right number of workers for each building, then move them all on by dt days.
  // rate: the building's output per day (what the old flat production would have been), set by A.step.
  A.crewStep = (G, dt) => {
    G.crew ||= [];
    routeBudget = 24;
    const by = new Map();
    for (const a of G.crew) { if (!by.has(a.o)) by.set(a.o, []); by.get(a.o).push(a); }
    const keep = [];
    for (const o of G.blds) {
      if (o.built < 1 || !A.crewMode(o.k)) continue;
      const list = by.get(o) || []; by.delete(o);
      const want = o.on ? o.staff || 0 : 0;
      while (list.length > want) { const a = list.pop(); deliver(G, a, null); } // sent home: their load goes straight in
      while (list.length < want) { const c = centre(o); list.push({ id: (G.crewId = (G.crewId || 0) + 1), o, x: c.x, y: c.y, st: "start", load: {}, prog: {}, tgt: -1, pts: null, dir: 0, vx: 0, vy: 0 }); }
      keep.push(...list);
    }
    for (const [, list] of by) for (const a of list) deliver(G, a, null); // their building was pulled down
    G.crew = keep;

    for (const a of G.crew) {
      const o = a.o, b = B[o.k], mode = A.crewMode(o.k), kinds = b.mine === "scrap" ? [T.RUIN_L, T.RUIN_D] : [T.FOREST, T.SCRUB];
      if (a.pts) { if (!move(G, a, dt)) continue; a.arrived = true; } else { a.vx = a.vy = 0; }
      // reached somewhere
      if (a.st === "haul" && a.arrived) { a.arrived = false; deliver(G, a, a.store); a.st = "start"; }
      if (a.st === "go" && a.arrived) { a.arrived = false; a.st = "work"; }
      if (a.st === "start") {
        // decide where to work next
        if (mode === "mine") {
          const t = findTile(G, o, kinds);
          if (t < 0) { a.tgt = -1; o.note = b.mine === "scrap" ? "No ruins left nearby" : "No trees left nearby"; if (sumLoad(a)) startHaul(G, a); continue; }
          a.tgt = t; const W = G.world, tx = t % W.w, ty = (t / W.w) | 0, ang = Math.random() * 6.283;
          if (walkTo(G, a, tileObj(tx, ty), { x: tx + 0.5 + Math.cos(ang) * 0.45, y: ty + 0.5 + Math.sin(ang) * 0.45 })) a.st = "go";
        } else if (mode === "roam") {
          const t = wildTile(G, o); if (t < 0) continue;
          a.tgt = t; const W = G.world;
          if (walkTo(G, a, tileObj(t % W.w, (t / W.w) | 0))) a.st = "go";
        } else {
          const p = spot(o, mode);
          if (a.x === centre(o).x && a.y === centre(o).y) { a.x = p.x; a.y = p.y; a.st = "work"; } // first day: start on the spot
          else { a.pts = [{ x: a.x, y: a.y }, p]; a.k = 0; a.st = "go"; }
          a.tgt = -1;
        }
        continue;
      }
      if (a.st !== "work") continue;
      // working: each worker makes their share of the building's output
      const n = Math.max(1, o.staff || 1);
      a.busy = false;
      for (const [r, v] of Object.entries(o.rate || {})) {
        if (v <= 0) continue;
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
          if (r === "research") { gain(G, r, 1); fx(G, { t: "piece", x: cx, y: cy, r, n: 1, id: a.id }); continue; }
          a.load[r] = (a.load[r] || 0) + 1;
          fx(G, { t: "piece", x: cx, y: cy, r, n: 1, id: a.id });
          if (mode === "mine" && b.mine === "scrap") { a.prog.wood = (a.prog.wood || 0) + 0.3; if (a.prog.wood >= 1) { a.prog.wood -= 1; a.load.wood = (a.load.wood || 0) + 1; fx(G, { t: "piece", x: cx, y: cy, r: "wood", n: 1, id: a.id }); } }
        }
      }
      if (a.st !== "work") continue;
      if (sumLoad(a) >= LOAD[mode]) startHaul(G, a);
      else if (mode === "field" && a.busy && Math.random() < dt * 3) a.st = "start"; // move along the beds now and then
    }
  };
  function startHaul(G, a) {
    const s = nearestStore(G, a);
    if (!s) { deliver(G, a, null); a.st = "start"; return; }
    if (walkTo(G, a, s)) { a.st = "haul"; a.store = s; }
  }
  // what workers are carrying, counted in with the stocks when saving
  A.crewLoads = G => { const out = {}; for (const a of G.crew || []) for (const r in a.load) out[r] = (out[r] || 0) + a.load[r]; return out; };
})();
