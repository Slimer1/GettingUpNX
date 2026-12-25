// The rules of the game with no graphics in them, so they can be tested in Node.
import { ITEMS, MACHINES, RESEARCH, TOOLS, SHIPS, PLANETS, NPC, GOALS, TILES, T, LEVEL_SPEED, OUTPOST_COST, OUTPOST_MAX, OUTPOST_TIME, AIR } from './data.js';

export const W = 72, H = 112, CAP = 9999, SAVE_VERSION = 1;
export const OFFLINE_MAX = 8 * 3600;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeWorld(seed) {
  const r = rng(seed), g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = y + r() * 5 - 2.5;
    let t = T.dirt;
    if (y === 0) t = T.dirt;
    else if (j > 72) t = T.basalt;
    else if (j > 38) t = T.deepstone;
    else if (j > 22) t = r() < 0.92 ? T.stone : T.dirt;
    else if (j > 6) t = r() < 0.62 ? T.stone : T.dirt;
    else t = r() < 0.16 ? T.stone : T.dirt;
    if (y >= H - 3) t = T.bedrock;
    g[y * W + x] = t;
  }
  const blob = (t, cx, cy, n, ymin = 1) => {
    let x = cx, y = cy;
    for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
      if (x >= 0 && x < W && y >= ymin && y < H - 3 && g[y * W + x] !== t) { g[y * W + x] = t; i++; }
      if (r() < 0.6) x += r() < 0.5 ? 1 : -1; else y += r() < 0.5 ? 1 : -1;
      if (Math.abs(x - cx) > 4 || Math.abs(y - cy) > 3) { x = cx; y = cy; }
    }
  };
  const veins = (t, count, y0, y1, size) => {
    for (let i = 0; i < count; i++) blob(t, (r() * W) | 0, (y0 + r() * (y1 - y0)) | 0, size + ((r() * 3) | 0), y0);
  };
  for (let i = 0; i < 26; i++) blob(T.air, 3 + ((r() * (W - 6)) | 0), 14 + ((r() * (H - 24)) | 0), 9 + ((r() * 14) | 0), 10);
  veins(T.stone, 26, 1, 8, 4);
  veins(T.coal, 34, 2, 60, 5);
  veins(T.copper, 30, 2, 45, 5);
  veins(T.iron, 34, 9, 75, 5);
  veins(T.quartz, 24, 19, 85, 4);
  veins(T.titanium, 30, 40, 104, 4);
  veins(T.uranium, 20, 65, 107, 3);
  // The first few minutes must never depend on luck.
  for (const [t, x, y] of [[T.stone, 30, 3], [T.stone, 37, 2], [T.coal, 34, 3], [T.coal, 28, 5], [T.copper, 32, 6], [T.copper, 38, 5], [T.iron, 33, 11], [T.iron, 38, 13], [T.quartz, 31, 21], [T.quartz, 37, 24], [T.titanium, 34, 42], [T.titanium, 29, 47], [T.uranium, 33, 67], [T.uranium, 39, 71]]) blob(t, x, y, 6);
  const rows = [7, 16, 27, 39, 55, 74, 96];
  rows.forEach((y) => { g[y * W + 6 + ((r() * (W - 12)) | 0)] = T.relic; });
  return g;
}

const b64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function newState(seed = (Math.random() * 1e9) | 0) {
  return {
    v: SAVE_VERSION, seed, world: makeWorld(seed), dug: new Uint8Array(Math.ceil((W * H) / 8)),
    items: {}, total: {}, bag: {}, rp: 0, research: {},
    machines: [{ type: 'field', plot: 0, lvl: 1, recipe: 'wheat', t: 0, on: true, busy: false }],
    tools: { pick: 0, bag: 0, lamp: 0, boots: 0 },
    ship: 0, leftEarth: false, visitedAndroid: false, introSeen: false, finished: false,
    outposts: {}, npc: {}, relics: 0, goal: 0, place: 'earth', time: 0, saved: Date.now(),
    settings: { music: true, sound: true },
  };
}

export function serialize(s) {
  const { world, dug, ...rest } = s;
  return JSON.stringify({ ...rest, dug: b64(dug), saved: Date.now() });
}
export function deserialize(text) {
  const o = JSON.parse(text);
  if (!o || o.v !== SAVE_VERSION) throw new Error('unknown save');
  const s = { ...newState(o.seed), ...o, dug: unb64(o.dug) };
  for (let i = 0; i < W * H; i++) if (s.dug[i >> 3] & (1 << (i & 7))) s.world[i] = T.air;
  return s;
}

export const count = (s, k) => (k === 'rp' ? s.rp : s.items[k] || 0);
export function add(s, k, n) {
  if (k === 'rp') { s.rp += n; return; }
  s.items[k] = Math.min(CAP, (s.items[k] || 0) + n);
  s.total[k] = (s.total[k] || 0) + n;
}
export const canPay = (s, cost) => Object.entries(cost).every(([k, n]) => count(s, k) >= n);
export function pay(s, cost) {
  if (!canPay(s, cost)) return false;
  for (const k in cost) s.items[k] -= cost[k];
  return true;
}

// Digging and the bag
export const tileAt = (s, x, y) => (y < 0 ? T.air : x < 0 || x >= W || y >= H ? T.bedrock : s.world[y * W + x]);
export const pickPower = (s) => TOOLS.pick.levels[s.tools.pick].power;
export const canDig = (s, t) => t !== T.air && TILES[t].tier <= s.tools.pick;
export const bagCap = (s) => TOOLS.bag.levels[s.tools.bag].cap;
export const bagCount = (s) => Object.values(s.bag).reduce((a, b) => a + b, 0);
export function bagAdd(s, k, n) {
  const got = Math.min(n, bagCap(s) - bagCount(s));
  if (got > 0) s.bag[k] = (s.bag[k] || 0) + got;
  return Math.max(0, got);
}
export function emptyBag(s) {
  const out = s.bag;
  for (const k in out) add(s, k, out[k]);
  s.bag = {};
  return out;
}
export function dig(s, x, y) {
  const t = tileAt(s, x, y);
  if (!canDig(s, t)) return null;
  const i = y * W + x, def = TILES[t];
  s.world[i] = T.air;
  s.dug[i >> 3] |= 1 << (i & 7);
  if (def.relic) { const rp = 10 + s.relics * 15; s.rp += rp; return { relic: s.relics++, rp }; }
  return { item: def.drop, n: def.drop ? bagAdd(s, def.drop, def.n) : 0, want: def.n || 0 };
}

// Machines
export const plotCount = (s) => 8 + (s.research.land1 ? 3 : 0) + (s.research.land2 ? 3 : 0);
export const maxLevel = (s) => (s.research.overtime2 ? 5 : s.research.overtime1 ? 3 : 1);
export const unlocked = (s, d) => (!d.needs || !!s.research[d.needs]) && (!d.seen || (s.total[d.seen] || 0) > 0);
export const recipesOf = (s, type) => MACHINES[type].recipes.filter((r) => unlocked(s, r));
export const recipeOf = (m) => MACHINES[m.type].recipes.find((r) => r.id === m.recipe);
export const upgradeCost = (m) => Object.fromEntries(Object.entries(MACHINES[m.type].cost).map(([k, n]) => [k, Math.ceil(n * (1 + m.lvl))]));
export function buildMachine(s, type, plot) {
  if (!MACHINES[type] || !unlocked(s, MACHINES[type])) return false;
  if (plot < 0 || plot >= plotCount(s) || s.machines.some((m) => m.plot === plot)) return false;
  if (!pay(s, MACHINES[type].cost)) return false;
  s.machines.push({ type, plot, lvl: 1, recipe: recipesOf(s, type)[0].id, t: 0, on: true, busy: false, limit: startLimit(type) });
  return true;
}
export function upgradeMachine(s, m) {
  if (m.lvl >= maxLevel(s) || !pay(s, upgradeCost(m))) return false;
  m.lvl++;
  return true;
}
const refund = (s, cost, f) => { for (const k in cost) s.items[k] = Math.min(CAP, (s.items[k] || 0) + Math.floor(cost[k] * f)); };
export function setRecipe(s, m, id) {
  const r = recipesOf(s, m.type).find((x) => x.id === id);
  if (!r || m.recipe === id) return false;
  if (m.busy) refund(s, recipeOf(m).in, 1);
  Object.assign(m, { recipe: id, t: 0, busy: false });
  return true;
}
export function removeMachine(s, m) {
  if (m.busy) refund(s, recipeOf(m).in, 1);
  refund(s, MACHINES[m.type].cost, 1);
  s.machines.splice(s.machines.indexOf(m), 1);
}
// Makers stop once the barn holds this much, so steel cannot eat every iron bar. 0 is no limit.
export const LIMITS = [50, 100, 500, 0];
const startLimit = (type) => (['smelter', 'workshop', 'still'].includes(type) ? 100 : 0);
export function cycleLimit(m) { m.limit = LIMITS[(LIMITS.indexOf(m.limit || 0) + 1) % LIMITS.length]; }
// Why a machine is standing still, or null if it is running.
export function stalled(s, m) {
  if (!m.on) return 'off';
  if (m.busy) return null;
  const r = recipeOf(m);
  const short = Object.keys(r.in).find((k) => count(s, k) < r.in[k]);
  if (short) return short;
  return Object.keys(r.out).every((k) => k !== 'rp' && count(s, k) >= (m.limit || CAP)) ? 'full' : null;
}
export function tick(s, dt) {
  s.time += dt;
  for (const m of s.machines) {
    const r = recipeOf(m);
    let left = dt * LEVEL_SPEED[m.lvl];
    while (left > 0) {
      if (!m.busy) {
        if (stalled(s, m)) break;
        for (const k in r.in) s.items[k] -= r.in[k];
        m.busy = true;
      }
      if (!m.on) break;
      const step = Math.min(left, r.time - m.t);
      m.t += step; left -= step;
      if (m.t >= r.time - 1e-9) { m.t = 0; m.busy = false; for (const k in r.out) add(s, k, r.out[k]); }
    }
  }
  for (const id in s.outposts) {
    const o = s.outposts[id];
    o.t += (dt * o.n) / OUTPOST_TIME;
    const n = Math.floor(o.t);
    if (n) { o.t -= n; add(s, PLANETS[id].outpost, n); }
  }
}
// Runs the machines for the time the game was closed. Returns what was gained.
export function catchUp(s, now = Date.now()) {
  const secs = Math.max(0, Math.min(OFFLINE_MAX, (now - s.saved) / 1000));
  if (secs < 60) return null;
  const before = { ...s.items }, rp = s.rp;
  for (let t = 0; t < secs; t += 2) tick(s, Math.min(2, secs - t));
  const gain = {};
  for (const k in s.items) if (s.items[k] > (before[k] || 0)) gain[k] = s.items[k] - (before[k] || 0);
  if (s.rp > rp) gain.rp = s.rp - rp;
  return { secs, gain };
}

// Research, tools, ships
export const researchOpen = (s, id) => !s.research[id] && RESEARCH[id].req.every((r) => s.research[r]) && unlocked(s, { seen: RESEARCH[id].seen });
export function doResearch(s, id) {
  if (!researchOpen(s, id) || s.rp < RESEARCH[id].cost) return false;
  s.rp -= RESEARCH[id].cost;
  s.research[id] = true;
  return true;
}
export function upgradeTool(s, id) {
  const next = TOOLS[id].levels[s.tools[id] + 1];
  if (!next || !pay(s, next.cost)) return false;
  s.tools[id]++;
  return true;
}
export function buildShip(s) {
  const next = SHIPS[s.ship + 1];
  if (!next || !unlocked(s, next) || !pay(s, next.cost)) return false;
  s.ship++;
  return true;
}
export const chartWhole = (s) => s.npc.tiller === 2 && s.npc.cantor === 2;
// null if you can land there, or the reason you cannot.
export function landingBlock(s, id) {
  const p = PLANETS[id];
  if (p.hidden && !chartWhole(s)) return 'You need the whole star chart to find it.';
  if (s.ship < p.ship) return `${SHIPS[s.ship].name} cannot reach it. You need ${SHIPS[p.ship].name}.`;
  return null;
}
// Leaving Earth burns fuel. Leaving anywhere else is free, so nobody can be stranded.
export function launch(s) {
  if (!s.ship) return false;
  if (s.place === 'earth' && !pay(s, { fuel: SHIPS[s.ship].fuel })) return false;
  if (s.place === 'earth') s.leftEarth = true;
  s.place = 'space';
  return true;
}
export function buildOutpost(s, id) {
  const o = s.outposts[id];
  if (!s.research.outposts || !PLANETS[id].outpost || (o && o.n >= OUTPOST_MAX) || !pay(s, OUTPOST_COST)) return false;
  s.outposts[id] = { n: (o ? o.n : 0) + 1, t: o ? o.t : 0 };
  return true;
}
export const maxAir = (s) => AIR * (s.research.bigair ? 2 : 1);
export const airDrain = (s, id) => (PLANETS[id].hazard && !s.research.thermal ? 3 : 0.9);
// npc: undefined not met, 1 asked, 2 helped
export function talk(s, id) {
  const n = NPC[id];
  if (!s.research.androidese) return { lines: n.unknown };
  if (s.npc[id] === 2) return { lines: n.after };
  if (s.npc[id] === 1 && pay(s, n.wants)) { s.npc[id] = 2; return { lines: n.done, helped: true }; }
  s.npc[id] = 1;
  return { lines: n.ask };
}
export function advanceGoal(s) {
  const from = s.goal;
  while (s.goal < GOALS.length - 1 && GOALS[s.goal].ok(s)) s.goal++;
  return s.goal !== from;
}
export const nameOf = (k) => (k === 'rp' ? 'Research' : ITEMS[k].name);
