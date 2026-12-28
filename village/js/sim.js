// The rules: stock, buildings, days, people and their work. Knows nothing about keys or the camera.
import { SKILLS, JOB_SKILL, RENTS, levelAt, lvl, xpFor, carryScale, paceScale, rank } from './skills.js';
import { BP, TIERS, JOBS, indoor, stagesOf, maxLevel, grade, TINT } from './blueprints.js';
import { levelCoins } from './levels.js';
import { geoOf, GEO } from './shapes.js';
import { nav, initNav, buildNav, route, clear, valueAt } from './nav.js';
import { T, Pool, M, boxGeo, logGeo, mat4 } from './gfx.js';
import { W, heightAt, levelFor, clearGrass, drawTree, drawRock, drawBush, roadZ, WATER, JETTY, FAR } from './world.js';
import { clamp, rng } from './util.js';

export const RES = ['log', 'plank', 'stone', 'brick', 'food'];
export const PLURAL = { log: 'logs', plank: 'planks', stone: 'stone', brick: 'bricks', food: 'food', water: 'water' };
export const count = (r, n) => `${n} ${n === 1 ? r : PLURAL[r]}`;
export const CARRY = { log: 3, plank: 10, stone: 6, brick: 12, food: 10 };
export const BLOCK = { x: 9.7, z: -1.7 };
export const BENCH = { x: 3, z: 0 }, TENT = { x: -4, z: -3 }, FIRE = { x: -1.2, z: -1.5 };
export const PILES = { log: { x: 6.8, z: -1.4 }, plank: { x: 3.4, z: 3.4 }, stone: { x: 7.4, z: 3 }, brick: { x: 10.4, z: 2.2 }, food: { x: 0.4, z: 3.6 } };
export const G = { stock: {}, bench: 0, coins: 0, hour: 7.2, day: 1, tier: 0, buildings: [], people: [], items: [], cols: [], time: 0, stats: {}, found: {}, opened: {}, gems: {}, bag: { crystal: 0 }, sites: {}, quests: [], track: null, hungry: false, arrive: 14, cues: [], nextId: 1, player: { x: 0.5, z: 6.5 }, me: { xp: {} }, homeId: 0, rested: false, autoLet: -1, selfJobs: false, washed: false, last: null, food: {} };
const cue = (type, d = {}) => G.cues.push({ type, ...d }); // sounds, chips and messages for the front end
const say = (text, big) => cue('say', { text, big });
export { cue, say };
// ---------- skills ----------
export const limit = (r, who = G.me) => Math.round(CARRY[r] * carryScale(lvl(who, 'strength')));
export const learnRate = () => 1 + Math.max(best('mayor') * 0.1, has('mansion') ? 1 + best('mansion') * 0.02 : 0) + (has('library') ? 0.2 + grade(finest('library')) * 0.01 : 0) + abbeyHelp(); // the mayor's house: a tenth faster for every level; the mansion starts at double and ends at four times
export const manor = () => G.buildings.find(b => b.done && BP[b.type].own); // the player's own house, once there is one
export function gain(k, n) { // you, learning by doing
  const xp = G.me.xp, was = lvl(G.me, k), had = k === 'strength' ? limit('log') : 0; xp[k] = (xp[k] || 0) + n * (G.rested ? 1.25 : 1) * learnRate(); G.last = { k, t: G.time }; const l = lvl(G.me, k); if (l === was) return;
  cue('level'); say(`${SKILLS[k].name} ${l}${had && limit('log') > had ? `. You can now carry ${count('log', limit('log'))} or ${count('plank', limit('plank'))}` : k === 'building' && was < 40 && l >= 40 ? '. One blow now sets a piece' : ''}`);
}
const abbeyHelp = () => has('abbey') ? 0.1 + grade(finest('abbey')) * 0.01 : 0;
export const lessons = () => 1 + abbeyHelp() + (has('library') ? 0.2 + grade(finest('library')) * 0.01 : 0) + Math.min(1.5, G.people.reduce((n, v) => n + (v.job === 'teacher' && v.anim === 'teach' ? 0.5 * bonus(placeFor(v, 'school')) : 0), 0)); // how much faster everyone learns while school is in
function learn(v, k, n) { const was = rank(lvl(v, k)); v.xp[k] = (v.xp[k] || 0) + n * lessons(); const l = lvl(v, k), now = rank(l); if (now !== was && l >= (G.people.length < 12 ? 25 : 50) && JOB_SKILL[v.job] === k) say(`${v.name} is now ${/^[AE]/.test(now) ? 'an' : 'a'} ${now.toLowerCase()} ${JOBS[v.job].name.toLowerCase()}`); }
export const JOB_AT = { farmer: 'farm', brickmaker: 'kiln', trader: 'market', innkeeper: 'tavern', sawyer: 'sawmill', mason: 'quarry', watercarrier: 'pump', henkeeper: 'coop', weaver: 'loom', potter: 'pottery', healer: 'apothecary', baker: 'bakery', teacher: 'school', haulier: 'store' };
export const bonus = b => b ? 1 + grade(b) * 0.06 : 1; // a better workplace gets more done
export const cheer = v => 0.5 + v.mood / 100; // someone miserable works at half speed, someone delighted at half as fast again
export const workRate = v => Math.round(cheer(v) * (v.hungry ? 0.5 : 1) * 100);
export const rate = v => bonus(JOB_AT[v.job] && placeFor(v, JOB_AT[v.job])) * speed() * (v.hungry ? 0.5 : 1) * cheer(v) * (v.job ? 1 + (lvl(v, JOB_SKILL[v.job]) - 1) * 0.012 : 1);
const load_ = (v, r, n) => Math.round(n * carryScale(lvl(v, 'strength')));

export const pools = {};
export function initSim(scene) {
  for (const k of ['plank', 'shingle', 'stone', 'brick', 'tile', 'plaster', 'rock', 'soil', 'cloth', 'leaf', 'metal', 'water', 'glass', 'glow']) pools[k] = new Pool(scene, geoOf(k), M[k], { plank: 16000, shingle: 5000, stone: 14000, brick: 5000, tile: 3000, cloth: 3000, glass: 3000, leaf: 3000 }[k] || 1500);
  for (const k in GEO) pools[k] ??= new Pool(scene, GEO[k], M[k], ['books', 'flower', 'cyl', 'crop', 'wheat', 'pot', 'bush', 'ball'].includes(k) ? 3600 : 1800);
  pools.bark = new Pool(scene, logGeo, M.bark, 4000);
  for (const r of RES) G.stock[r] = 0; G.stock.water = 0;
}
// ---------- where things are kept ----------
// G.stock is all there is of everything. Each building's `hold` says how much of it lies there; the rest is in the yard at camp.
// Everywhere below, a place is a building, or null for the yard.
const YARD = 60, HOLDS = {};
const holdOf = (b, r) => (HOLDS[b.type] ??= Object.fromEntries((BP[b.type].hold || []).map(h => [h.r, h])))[r];
export const capAt = (b, r) => !b ? YARD : !b.done || r === 'water' || BP[b.type].only && !BP[b.type].only.includes(r) ? 0 : BP[b.type].store ? Math.round(BP[b.type].store * (1 + grade(b) * 0.25)) : holdOf(b, r) ? Math.round(holdOf(b, r).cap * (1 + grade(b) * 0.1)) : 0;
export const heldAt = (b, r) => { if (b) return b.hold?.[r] || 0; let n = G.stock[r]; for (const o of G.buildings) n -= o.hold?.[r] || 0; return Math.max(0, n); };
export const roomAt = (b, r) => Math.max(0, capAt(b, r) - heldAt(b, r));
const isInput = (b, r) => !!b && !!holdOf(b, r)?.in, keeps = r => G.buildings.filter(b => capAt(b, r) > 0), isStore = b => !!BP[b.type].store;
export const capacity = r => r === 'water' ? YARD + G.buildings.reduce((n, b) => n + (b.done ? BP[b.type].water ? Math.round(BP[b.type].water * (1 + grade(b) * 0.25)) : BP[b.type].store && !BP[b.type].as && !BP[b.type].only ? capAt(b, 'food') : 0 : 0), 0) : keeps(r).reduce((n, b) => n + capAt(b, r), YARD);
const put = (b, r, n) => { const k = Math.min(n, roomAt(b, r)); if (k > 0) { G.stock[r] += k; if (b) (b.hold ??= {})[r] = heldAt(b, r) + k; } return k; };
export const addStock = (r, n, kind, at) => { // to one place if there is room, and what will not fit there to the others
  if (r === 'water') { const k = Math.max(0, Math.min(n, capacity(r) - G.stock[r])); G.stock[r] += k; return n - k; } if (r === 'food') larder(); let left = n; const into = b => { if (left > 0) left -= put(b, r, left); };
  if (at) into(at); into(null); if (left > 0) for (const b of keeps(r).sort((a, b) => isStore(b) - isStore(a))) into(b); if (r === 'food') G.food[kind || 'berry'] += n - left; return left;
};
export const putAt = (b, r, n, kind) => { if (r === 'food') larder(); const k = put(b, r, n); if (r === 'food') G.food[kind || 'berry'] += k; return n - k; }; // to this place only; says what is left over
export const take = (r, n, at) => { // from one place, or from anywhere if none is named
  let got = 0; const from = b => { const k = Math.min(n - got, heldAt(b, r)); if (k <= 0) return; got += k; G.stock[r] -= k; if (b) b.hold[r] -= k; }; if (at !== undefined) from(at); else { from(null); for (const b of G.buildings.filter(b => b.hold?.[r]).sort((a, b) => isInput(a, r) - isInput(b, r))) from(b); } return got;
};
function trim() { // nothing can hold more than there is
  for (const r of RES) { let over = -G.stock[r]; for (const b of G.buildings) over += b.hold?.[r] || 0; for (const b of G.buildings) if (over > 0 && b.hold?.[r]) { const k = Math.min(over, b.hold[r]); b.hold[r] -= k; over -= k; } }
}
function spread() { for (const r of RES) for (const b of keeps(r)) if (isStore(b)) { const k = Math.min(heldAt(null, r) - YARD, roomAt(b, r)); if (k > 0) (b.hold ??= {})[r] = heldAt(b, r) + k; } } // the yard is too full: into the stores
export function access(b, r) { if (!b) return PILES[r]; const h = holdOf(b, r), [x, z] = h ? toWorld(b, h.x + (h.ax || 0), h.z + (h.az || 0)) : toWorld(b, 0, BP[b.type].d / 2 + 1.1); return { x, z }; } // where to stand to get at it
export const has = type => G.buildings.some(b => b.done && b.type === type);
export const best = type => G.buildings.reduce((n, b) => b.done && b.type === type ? Math.max(n, b.lv) : n, 0); // level of the best one, 0 if none
const finest = type => G.buildings.filter(b => b.done && b.type === type).sort((a, b) => b.lv - a.lv)[0];
export const charm = () => Math.min(10, G.buildings.reduce((n, b) => n + (b.done && BP[b.type].charm || 0), 0) * 0.5); // how handsome the streets are
const fine = type => G.buildings.reduce((n, b) => b.done && b.type === type ? Math.max(n, 1 + grade(b)) : n, 0); // the same, on the scale where timber and stone both end at 10
export const speed = () => (has('smith') ? 1.47 + best('smith') * 0.03 : 1);
export const FOODS = { berry: 'berries', veg: 'vegetables', grain: 'grain', fruit: 'apples', bread: 'bread', egg: 'eggs', fish: 'fish' };
export function larder() { // what the food is made up of; whatever was taken came from the kind there is most of
  const f = G.food; let n = 0; for (const k in FOODS) n += f[k] = Math.max(0, f[k] || 0);
  if (n < G.stock.food) f.berry += G.stock.food - n; for (; n > G.stock.food; n--) f[mostly()]--; return f;
}
const mostly = () => Object.keys(FOODS).reduce((a, b) => (G.food[b] || 0) > (G.food[a] || 0) ? b : a);
export const topFood = () => { larder(); return mostly(); };
export const isNight = () => G.hour >= 20.5 || G.hour < 6;
export const beds = () => G.buildings.reduce((n, b) => n + capOf(b), 0);
export const capOf = b => (!b.let ? 0 : b.done ? BP[b.type].cap || 0 : b.keep || 0);
export const tenants = b => G.people.filter(v => v.home === b.id);
export const rentOf = b => Math.round(((BP[b.type].rent || 0) + grade(b) * 0.5) * (1 + best('hall') * 0.03) * (has('castle') ? 1.1 : 1) * RENTS[b.rent ?? 2].k); // coins a day from each tenant without a job
export const owes = v => { const h = homeOf(v); return h && !v.job ? rentOf(h) : 0; }; // people who work for the village live rent-free
export function dropItem(r, x, z, rot = Math.random() * 6) { G.items.push({ r, x, z, rot, id: G.nextId++ }); }

// ---------- buildings ----------
const m1 = new T.Matrix4(), m2 = new T.Matrix4(), c1 = new T.Color();
const tints = [0xb5503c, 0x4f7a8c, 0x6b8e4e, 0xd9a441, 0x8a5a83, 0x3f6f6a, 0xc97b4a, 0xe8dcc0];
const wallTints = [0xffffff, 0xf2d8c4, 0xd8c8c0, 0xffe6cc, 0xe0b8a8, 0xf4ecdc];
export const dims = (type, r) => { const b = BP[type]; return r % 2 ? [b.d / 2, b.w / 2] : [b.w / 2, b.d / 2]; };
export const buildingMatrix = (b, out = m2) => mat4(out, b.x, b.y, b.z, 0, b.r * Math.PI / 2, 0, 1, 1, 1);
export function toLocal(b, x, z) { const dx = x - b.x, dz = z - b.z; return [[dx, dz], [-dz, dx], [-dx, -dz], [dz, -dx]][b.r % 4]; }
export function toWorld(b, x, z) { const [a, c] = [[x, z], [z, -x], [-x, -z], [-z, x]][b.r % 4]; return [b.x + a, b.z + c]; }
export function boxMatrix(b, q, loose, out) {
  const flat = BP[b.type].flat, m = mat4(m1, q[4], q[5] + (loose ? 0.05 : 0), q[6] + (loose ? 0.04 : 0), q[7], q[8], q[9] + (loose ? 0.045 : 0), q[1], q[2], q[3]);
  out.multiplyMatrices(buildingMatrix(b), m);
  if (flat) out.elements[13] = heightAt(out.elements[12], out.elements[14]) + q[5];
  return out;
}
export function boxColour(b, q, out = c1) {
  if (q[10] === TINT) return out.setHex(q[0] === 'brick' || q[0] === 'stone' || q[0] === 'plaster' ? wallTints[b.tint % wallTints.length] : tints[b.tint % tints.length]);
  if (q[10]) return out.setHex(q[10]);
  const k = 0.9 + ((q[4] * 37.7 + q[5] * 91.3 + q[6] * 17.1 + b.tint * 7) % 1 + 1) % 1 * 0.2; return out.setRGB(k, k, k);
}
const out4 = new T.Matrix4();
function showPiece(b, p, i, loose) { return p.pieces[i].b.map(q => [q[0], pools[q[0]].add(boxMatrix(b, q, loose, out4), boxColour(b, q))]); }
export function waterNear(x, z, far) { // the nearest spot deep enough for a pipe to draw from
  for (let d = 2; d <= far; d += 0.5) for (let i = 0; i < 32; i++) { const px = x + Math.sin(i * 0.19635) * d, pz = z + Math.cos(i * 0.19635) * d; if (heightAt(px, pz) < WATER - 0.3) return { x: px, z: pz, d }; } return null;
}
export const has2 = type => G.buildings.some(b => b.type === type); // built or marked out
export function placeProblem(type, x, z, r, self) {
  const [w, d] = dims(type, r), bp = BP[type], gap = bp.small ? 0 : 0.6;
  if (bp.own && has2(type)) return 'You already have one'; if (type === 'mayor' && has2('mansion')) return 'The mansion takes its place'; if (Math.hypot(x, z) > FAR) return 'Too far from camp';
  for (const [dx, dz] of [[-w, -d], [w, -d], [-w, d], [w, d]]) if (heightAt(x + dx, z + dz) < WATER + (bp.shore ? 0.25 : 0.5)) return bp.shore ? 'Stand it on dry land beside the water' : 'Too close to the water'; if (bp.shore && !waterNear(x, z, bp.shore)) return `Needs the lake within ${bp.shore} metres${bp.pipe ? ', for its pipe' : ''}`;
  for (const b of G.buildings) { if (b === self) continue; const [bw, bd] = dims(b.type, b.r), g = BP[b.type].small || bp.small ? bp.line && BP[b.type].line ? -Math.min(bp.d, BP[b.type].d) / 2 : 0 : gap; if (Math.abs(b.x - x) < w + bw + g - 0.05 && Math.abs(b.z - z) < d + bd + g - 0.05) return 'Something is already here'; }
  for (const k of W.keep) if (Math.abs(k.x - x) < w + k.w && Math.abs(k.z - z) < d + k.d) return `${k.name} stands here`;
  if (x + w > -6.4 && x - w < 11.8 && z + d > -5 && z - d < 5.2) return 'Leave room for the camp';
  for (const t of W.trees) if (t.state !== 2 && Math.abs(t.x - x) < w + 0.6 && Math.abs(t.z - z) < d + 0.6) return 'Fell the trees here first';
  for (const t of W.rocks) if (t.left > 0 && Math.abs(t.x - x) < w + 1 && Math.abs(t.z - z) < d + 1) return 'A boulder is in the way';
  if (!bp.small) { let lo = 99, hi = -99; for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) { const h = heightAt(x + a * w, z + c * d); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 3) return 'The ground is too steep'; }
  return '';
}
export function place(type, x, z, r, saved) {
  const bp = BP[type], [w, d] = dims(type, r), b = { id: G.nextId++, type, x, z, r, tint: Math.random() * 48 | 0, n: [], loose: 0, done: false, keep: 0, let: false, rent: 2, lv: 1, goal: 1, auto: false, ...saved, ids: [], cols: [], decks: [] };
  b.r = ((Math.round(b.r) % 4) + 4) % 4; refit(b, saved);
  G.nextId = Math.max(G.nextId, b.id + 1);
  settle(b, saved?.y);
  if (!saved && bp.coins) G.coins -= bp.coins;
  G.buildings.push(b); raise(b); return b;
}
// ---------- strips: roads, fences and hedges, stretched from one point to another ----------
export function anchorFor(type, x, z) { // line up with what is already there
  const bp = BP[type], near = G.buildings.filter(b => b.type === type && Math.hypot(b.x - x, b.z - z) < (bp.area ? 9 : 4)); let best = null, d = bp.area ? 1e9 : 1.2;
  if (bp.area) { for (const b of near) { const e = Math.hypot(b.x - x, b.z - z); if (e < d) { d = e; best = b; } } return best ? { x: best.x + Math.round((x - best.x) / bp.w) * bp.w, z: best.z + Math.round((z - best.z) / bp.d) * bp.d } : { x: Math.round(x), z: Math.round(z) }; }
  for (const b of near) for (const s of [-1, 1]) { const [ex, ez] = toWorld(b, s * bp.w / 2, 0), e = Math.hypot(ex - x, ez - z); if (e < d) { d = e; best = { x: ex, z: ez }; } } return best || { x: Math.round(x * 2) / 2, z: Math.round(z * 2) / 2 };
}
const MOST = 80; // tiles in one go
export function strip(type, a, x, z, r) { // every tile between the first corner and here
  const bp = BP[type], out = [], dx = x - a.x, dz = z - a.z, add = (x, z, r) => out.push({ x, z, r, bad: placeProblem(type, x, z, r) });
  if (bp.area) { let nx = Math.min(MOST - 1, Math.abs(Math.round(dx / bp.w))) + 1, nz = Math.min(MOST - 1, Math.abs(Math.round(dz / bp.d))) + 1; while (nx * nz > MOST) nx > nz ? nx-- : nz--; const sx = Math.sign(dx) || 1, sz = Math.sign(dz) || 1; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) add(a.x + sx * i * bp.w, a.z + sz * j * bp.d, 0); return { tiles: out, nx, nz }; }
  const along = Math.max(Math.abs(dx), Math.abs(dz)) < bp.w / 2 ? r % 2 : Math.abs(dz) > Math.abs(dx) ? 1 : 0, len = along ? dz : dx, n = Math.max(1, Math.min(MOST, Math.round(Math.abs(len) / bp.w))), s = Math.sign(len) || 1; for (let i = 0; i < n; i++) { const k = s * (i + 0.5) * bp.w; add(a.x + (along ? 0 : k), a.z + (along ? k : 0), along); } return { tiles: out, nx: n, nz: 1 };
}
export function layStrip(type, tiles) { const run = G.nextId; let n = 0; for (const t of tiles) if (!t.bad) { place(type, t.x, t.z, t.r).run = run; n++; } return n; }
export function pullStrip(b) { const all = b.run && !b.n.some(Boolean) ? G.buildings.filter(o => o.run === b.run && !o.done && !o.n.some(Boolean)) : [b]; for (const o of all) pullDown(o); return all.length; } // called off before any of it is laid: the whole strip goes
function settle(b, y) { // make the ground ready
  const { type, x, z } = b, [w, d] = dims(type, b.r); if (BP[type].small) { b.y = heightAt(x, z); clearGrass(x, z, w, d); } else b.y = levelFor(x, z, w, d, y ?? (BP[type].shore ? Math.max(WATER + 0.8, heightAt(x, z)) : undefined));
  for (const t of W.trees) if (t.state === 2 && Math.abs(t.x - x) < w + 1 && Math.abs(t.z - z) < d + 1) { t.gone = 1; drawTree(t); }
  for (const t of W.bushes) if (Math.abs(t.x - x) < w + 0.7 && Math.abs(t.z - z) < d + 0.7) { t.gone = 1; drawBush(t); }
}
function retype(b, type) { // the same building on a different plan, with as much of it done
  clearPieces(b); const n = b.n; b.type = type; b.n = []; eachPart(b, p => { b.n[p.i] = p.lv ? (p.lv <= b.lv ? p.pieces.length : 0) : b.done ? p.pieces.length : Math.min(n[p.i] || 0, p.pieces.length); }); settle(b, b.y); raise(b);
}
// Older saves have no levels and a different number of parts: make the counts fit today's blueprint.
function refit(b, saved) {
  if (!saved) return; const st = stagesOf(b.type), old = b.n || [], fresh = saved.lv === undefined; if (fresh) { b.lv = b.goal = 1 + 2 * (saved.furn || 0); delete b.furn; }
  if (!fresh && !saved.stale && old.length === st.nParts) return; delete b.stale; b.n = []; for (const s of st) for (const p of s.parts) b.n[p.i] = p.lv ? (p.lv <= b.lv ? p.pieces.length : 0) : b.done ? p.pieces.length : Math.min(old[p.i] || 0, p.pieces.length); if (b.loose && !b.n[b.loose - 1]) b.loose = 0;
}
export const isSite = b => !b.done || b.goal > b.lv; // something still to nail up here
const live = (b, p) => (p.lv || 1) <= b.goal && !(p.until <= b.goal);
function raise(b) { // show whatever has been built already
  const st = stagesOf(b.type); if (!b.n.length) b.n = Array(st.nParts).fill(0);
  changed(b); for (const s of st) for (const p of s.parts) { b.ids[p.i] = []; if (!live(b, p)) continue; for (let i = 0; i < b.n[p.i]; i++) b.ids[p.i][i] = showPiece(b, p, i, b.loose && b.loose === p.i + 1 && i === b.n[p.i] - 1); if (b.n[p.i] >= p.pieces.length * (BP[b.type].ruin ? 0.15 : 0.4) && b.n[p.i]) solid(b, p); }
}
// ---------- old places: a building that was here long before you, partly fallen. It joins the village once you decide to mend it ----------
export const ruins = [];
export function addRuin(type, x, z, r) {
  const st = stagesOf(type), b = { id: -1 - ruins.length, type, x, z, r, tint: 3, n: Array(st.nParts).fill(0), loose: 0, done: false, keep: 0, let: false, rent: 2, lv: 1, goal: 1, auto: false, ids: [], cols: [], decks: [] };
  for (const s of st) if (!s.lv) for (const p of s.parts) b.n[p.i] = Math.round((p.old || 0) * p.pieces.length); settle(b); raise(b); ruins.push(b); return b;
}
export const restoreCost = { beacon: { tier: 1, coins: 60 }, abbey: { tier: 2, coins: 120 }, castle: { tier: 3, coins: 300 } };
export const restoreProblem = b => { const c = restoreCost[b.type]; return G.tier < c.tier ? `Needs a ${TIERS[c.tier].name.toLowerCase()}` : G.coins < c.coins ? `Needs ${c.coins} coins` : ''; };
export function restore(b) { if (restoreProblem(b)) return false; G.coins -= restoreCost[b.type].coins; ruins.splice(ruins.indexOf(b), 1); b.id = G.nextId++; G.buildings.push(b); changed(b); say(`The ${BP[b.type].name.toLowerCase()} is marked out for mending`, true); return true; }
function solid(b, p) {
  if (b.cols.includes(p.i)) return; b.cols.push(p.i); b.decks.push(...p.deck);
  for (const [x0, x1, z0, z1, lo, hi] of p.col) { const a = toWorld(b, x0, z0), c = toWorld(b, x1, z1); G.cols.push({ b, x0: Math.min(a[0], c[0]), x1: Math.max(a[0], c[0]), z0: Math.min(a[1], c[1]), z1: Math.max(a[1], c[1]), ...(hi === undefined ? {} : { lo, hi, y0: b.y + lo, y1: b.y + hi }) }); }
}
export function currentStage(b) { // a piece that still needs nailing holds its stage open
  if (!isSite(b)) return null; const st = stagesOf(b.type), i = st.findIndex(g => b.loose ? g.parts.some(p => p.i === b.loose - 1) : g.parts.some(p => live(b, p) && b.n[p.i] < p.pieces.length)); return i < 0 ? null : { name: st[i].name, lv: st[i].lv, parts: st[i].parts.filter(p => live(b, p)), i, of: st.base };
}
export function openParts(b) { const s = currentStage(b); return s ? s.parts.filter(p => b.n[p.i] < p.pieces.length || b.loose === p.i + 1) : []; }
export function needs(b) { const c = {}; if (!isSite(b)) return c; for (const s of stagesOf(b.type)) for (const p of s.parts) if (live(b, p)) for (let i = b.n[p.i]; i < p.pieces.length; i++) c[p.pieces[i].r] = (c[p.pieces[i].r] || 0) + 1; return c; }
export function stageNeeds(b) { const c = {}, s = currentStage(b); if (s) for (const p of s.parts) for (let i = b.n[p.i]; i < p.pieces.length; i++) c[p.pieces[i].r] = (c[p.pieces[i].r] || 0) + 1; return c; }
export const usable = b => [...new Set(openParts(b).filter(p => b.n[p.i] < p.pieces.length).map(p => p.pieces[b.n[p.i]].r))]; // what can go on right now
export function piecePos(b, p, i) { const q = p.pieces[Math.min(i, p.pieces.length - 1)].b[0], [x, z] = toWorld(b, q[4], q[6]); return { x, y: b.y + q[5], z }; }
export function putPiece(b, p, loose) {
  const i = b.n[p.i]++; changed(b); b.ids[p.i][i] = showPiece(b, p, i, loose); b.loose = loose ? p.i + 1 : 0;
  if (b.n[p.i] >= p.pieces.length * (BP[b.type].ruin ? 0.15 : 0.4)) solid(b, p); if (!loose) checkDone(b);
}
export function nailPiece(b, p) { const i = b.n[p.i] - 1; b.ids[p.i][i].forEach(([m, id], k) => pools[m].set(id, boxMatrix(b, p.pieces[i].b[k], false, out4))); b.loose = 0; checkDone(b); }
function checkDone(b) {
  if (!isSite(b) || currentStage(b)) return;
  if (b.done) { b.lv = b.goal; cue('built', { x: b.x, y: b.y + 1.6, z: b.z }); say(`${BP[b.type].name} is now level ${b.lv}`, b.lv === maxLevel(b.type) || b.lv % 10 === 0); G.stats.levels = (G.stats.levels || 0) + 1; for (const v of tenants(b)) v.mood = Math.min(100, v.mood + 6); return; }
  b.done = true; b.keep = 0; const bp = BP[b.type]; cue('built', { x: b.x, y: b.y + 2, z: b.z });
  if (!bp.small) say(`${bp.name} finished`, true); if (bp.cap) { if (!b.let && G.autoLet >= 0) { b.let = true; b.rent = G.autoLet; } if (!b.let) say(manor() ? 'Go to its door to rent it out' : 'Go to its door to rent it out, or to live there yourself'); G.arrive = Math.min(G.arrive, 9); } if (bp.own) { const before = b.type === 'mansion' && G.buildings.find(h => h.type === 'mayor'); if (before) { pullDown(before); say('The mayor’s house has been taken down, and its materials are back in the piles.'); } const was = G.buildings.find(h => h.id === G.homeId); G.homeId = b.id; say(`This is your home now${before ? '' : ', and the tent is packed away'}. ${was ? `The ${BP[was.type].name.toLowerCase()} you lived in is free to rent out.` : 'Sleep here from now on.'}`); } if (b.type === 'smith') say('Everyone now works half as fast again');
  G.stats[b.type] = (G.stats[b.type] || 0) + 1;
}
function clearPieces(b) { changed(b); for (const p of b.ids) for (const q of p || []) for (const [m, id] of q) pools[m].remove(id); b.ids = []; b.cols = []; b.decks = []; G.cols = G.cols.filter(c => c.b !== b); }
export const levelProblem = b => !BP[b.type] || BP[b.type].small ? 'none' : !b.done ? 'Finish building it first' : b.goal > b.lv ? 'Work is under way' : b.lv >= maxLevel(b.type) ? 'As fine as it can be' : G.coins < levelCoins(b.type, b.lv + 1) ? `Needs ${levelCoins(b.type, b.lv + 1)} coins` : '';
const eachPart = (b, f) => { for (const s of stagesOf(b.type)) for (const p of s.parts) f(p); };
const hide = (b, p) => { changed(b); for (const q of b.ids[p.i] || []) for (const [m, id] of q) pools[m].remove(id); b.ids[p.i] = []; };
export function startLevel(b) { if (levelProblem(b)) return false; b.goal = b.lv + 1; G.coins -= levelCoins(b.type, b.goal); eachPart(b, p => { if (p.until === b.goal) hide(b, p); }); return true; } // the old cots go out before the beds come in
export function cancelLevel(b) {
  const g = b.goal; if (g <= b.lv) return; G.coins += levelCoins(b.type, g); eachPart(b, p => { if (p.lv === g) { for (let i = 0; i < b.n[p.i]; i++) addStock(p.pieces[i].r, 1); hide(b, p); b.n[p.i] = 0; } }); b.goal = b.lv; b.loose = 0; b.auto = false;
  eachPart(b, p => { if (p.until === g && live(b, p)) for (let i = 0; i < b.n[p.i]; i++) b.ids[p.i][i] = showPiece(b, p, i, false); }); for (const v of G.people) if (v.site === b) restart(v);
}
export function pullDown(b) {
  for (const s of stagesOf(b.type)) for (const p of s.parts) for (let i = 0; i < b.n[p.i]; i++) addStock(p.pieces[i].r, 1);
  if (!b.done && BP[b.type].coins) G.coins += BP[b.type].coins;
  if (G.homeId === b.id) G.homeId = 0; clearPieces(b); G.buildings.splice(G.buildings.indexOf(b), 1); spread(); for (const v of G.people) if (v.site === b) restart(v);
}
export const upTo = b => BP[b.type].up === 'townhouse' && placeProblem('townhouse', b.x, b.z, b.r, b) ? 'rowhouse' : BP[b.type].up; // no room for the wide house: build the narrow one
export function upgradeProblem(b) { const up = BP[b.type].up; if (!b.done || !up) return 'none'; if (b.goal > b.lv) return 'Finish the work inside first'; if (G.tier < BP[up].tier) return `Needs a ${TIERS[BP[up].tier].name.toLowerCase()}`; if (G.coins < (BP[up].coins || 0)) return `Needs ${BP[up].coins} coins`; return ''; }
export function letHome(b, on, rent = b.rent) { b.let = on; b.rent = rent; if (on) { if (G.homeId === b.id) G.homeId = 0; G.arrive = Math.min(G.arrive, 9); } }
export function upgrade(b) { const keep = BP[b.type].cap; for (const s of stagesOf(b.type)) for (const p of s.parts) if (!p.lv) for (let i = 0; i < b.n[p.i]; i += 2) addStock(p.pieces[i].r, 1); clearPieces(b); if (b.type === 'cabin') b.lv = b.goal = [1, 3, 5, 7, 10][b.lv - 1]; b.type = upTo(b); settle(b, b.y); G.coins -= BP[b.type].coins || 0; b.done = false; b.loose = 0; b.keep = keep; b.n = []; eachPart(b, p => { b.n[p.i] = p.lv && p.lv <= b.lv ? p.pieces.length : 0; }); raise(b); // the furniture moves into the new house
  say(`Half the old timber went back to the piles. The ${BP[b.type].name.toLowerCase()} is marked out.`); }

// ---------- trees, rocks, bushes ----------
export function hitTree(t, dir, power = 1) {
  if (t.state) return false; t.hp -= power; cue('chop', { x: t.x, y: t.y + 1, z: t.z });
  if (t.hp <= 0) { t.state = 1; t.dir = dir; t.fall = 0; t.v = 0.12; cue('creak', { x: t.x, y: t.y, z: t.z }); } return true;
}
export function hitRock(r, power = 1) { cue('clink', { x: r.x, y: heightAt(r.x, r.z) + 0.8, z: r.z }); if ((r.hp -= power) > 0) return 0; r.hp = 3; r.left -= 2; drawRock(r); return 2; }
function updateTrees(dt) {
  for (const t of W.trees) if (t.state === 1) {
    t.v += dt * 1.5 * Math.sin(t.fall + 0.12); t.fall += t.v * dt; drawTree(t);
    if (t.fall > 1.5) { t.state = 2; t.t = 260 + Math.random() * 200; t.fall = 0; drawTree(t); G.stats.felled = (G.stats.felled || 0) + 1; cue('thud', { x: t.x + Math.sin(t.dir) * 3, y: t.y + 0.4, z: t.z + Math.cos(t.dir) * 3 });
      for (let i = 0; i < 3; i++) if (!t.by) dropItem('log', t.x + Math.sin(t.dir) * (1.5 + i * 1.9), t.z + Math.cos(t.dir) * (1.5 + i * 1.9), t.dir + Math.PI / 2 + (Math.random() - 0.5) * 0.25); else t.by.got = 3; }
  } else if (t.state === 2 && !t.gone) { t.t -= dt; if (t.t < 0) { t.state = 3; t.t = 0.05; t.hp = 6; t.by = null; } }
  else if (t.state === 3) { const o = t.t; t.t += dt / 150; if (t.t >= 1) t.state = 0; if ((o * 60 | 0) !== (t.t * 60 | 0) || !t.state) drawTree(t); }
  for (const b of W.bushes) if (!b.full && !b.gone && (b.t -= dt) < 0) { b.full = 1; drawBush(b); }
}

// ---------- people ----------
const NAMES = 'Ada Bram Cora Dell Edda Finn Greta Hob Isla Jory Kit Lena Milo Nell Otto Pia Quill Rosa Sten Tilda Ulric Vera Wren Yara Zeb Alma Bertil Clem Dora Emil Fern Gus Hazel Ivo Juno Karl Lotte Moss Nora Odd Petra Rolf Saga Tove Una Vidar Willa Yves Zita Arlo Birch Cleo Dag Elke Folke Gerda Hugo Ines Jens Kaja'.split(' ');
function talent() { const xp = {}, ks = Object.keys(SKILLS); for (let i = 0; i < 2; i++) xp[ks[Math.random() * ks.length | 0]] = xpFor(4 + Math.random() * Math.random() * 26); return xp; } // nobody arrives knowing nothing
export function addPerson(home, x, z, saved) {
  const used = new Set(G.people.map(p => p.name)), free = NAMES.filter(n => !used.has(n));
  const v = { id: G.nextId++, name: free.length ? free[Math.random() * free.length | 0] : `${NAMES[Math.random() * NAMES.length | 0]} ${'BCDFGHLMPRST'[Math.random() * 12 | 0]}.`, home: home.id, job: '', seed: Math.random() * 1e6 | 0, x, z, ang: 0, phase: 0, anim: 'idle', t: 0, carry: null, hidden: false, dt: 0, mood: 62, wish: null, chat: 0, bites: saved ? 1 : 2, xp: talent(), ...saved }; // they ate on the road
  G.nextId = Math.max(G.nextId, v.id + 1); v.gen = life(v, !saved); G.people.push(v); return v;
}
export function setJob(v, job) { v.off = !job; if (v.job === job) return; v.job = job; restart(v); if (job) G.stats.hired = (G.stats.hired || 0) + 1; }
// With the mayor's leave, people without a job take the most useful one that is open. `off` marks those you have told to have none.
export function letWork(on) { G.selfJobs = on; if (on) for (const v of G.people) v.off = false; }
function openJobs() { // every job there is room for, and how much the village needs one more pair of hands in it
  const N = G.people.length, n = {}; for (const v of G.people) n[v.job] = (n[v.job] || 0) + 1; const at = j => n[j] || 0, days = G.stock.food / (N * 3 || 1), sites = G.buildings.filter(isSite).length;
  const low = (r, want) => !spare(r) ? 0 : G.stock[r] < want / 3 ? 4 : G.stock[r] < want ? 2.6 : 0.8, feeding = ['farmer', 'henkeeper', 'forager', 'fisher', 'baker'].reduce((k, j) => k + at(j), 0), food = !spare('food') ? 0 : (days < 1.5 ? 6 : days < 4 ? 3 : 0.7) * (feeding > N / 5 ? 0.15 : 1), /* one in five can feed the rest */ first = (j, w) => at(j) ? w * 0.45 : w, want = 20 + N * 2;
  const need = { builder: sites > at('builder') ? 4 : at('builder') ? 0.2 : 2.5, woodcutter: low('log', want), sawyer: low('plank', want * 1.5), mason: G.tier > 1 ? low('stone', want) : 0, brickmaker: low('brick', want), farmer: food * 1.4, henkeeper: food * 1.3, forager: food * 0.9, fisher: food * (has('fishhut') ? 1.3 : 1), baker: G.food.grain > 6 ? food * 1.3 : 0,
    watercarrier: first('watercarrier', 3), healer: first('healer', 2.4), weaver: first('weaver', 2.4), innkeeper: first('innkeeper', 2), teacher: first('teacher', 2), potter: first('potter', 2), trader: first('trader', 2), haulier: G.buildings.length > 8 ? first('haulier', 2.2) : 0.5 };
  return Object.keys(JOBS).filter(j => at(j) < slots(j) && need[j] > 0).map(j => ({ j, w: need[j] / (1 + at(j) / (1 + N * 0.12)) ** 2 }));
}
function findWork() {
  const v = G.people.find(v => !v.job && !v.off && v.note === 'Looking for work'); if (!v || isNight()) return; const o = openJobs().map(o => ({ ...o, w: o.w * (1 + lvl(v, JOB_SKILL[o.j]) / 60) })).sort((a, b) => b.w - a.w)[0]; if (!o || o.w < 0.4) return;
  setJob(v, o.j); say(`${v.name} has found work as a ${JOBS[o.j].name.toLowerCase()}`);
}
function restart(v) { v.gen.return(); if (v.partner) { v.partner.partner = null; v.partner = null; } v.wantTalk = 0; if (v.carry) { addStock(v.carry.r, v.carry.n, v.carry.kind); v.carry = null; } v.site = v.haul = v.trip = v.beat = null; v.cart = false; v.hidden = false; v.gen = life(v); }
export const homeOf = v => G.buildings.find(b => b.id === v.home);
export function pushOut(o, r) {
  let hit = false;
  for (const c of G.cols) {
    if (c.y0 !== undefined && (o.y === undefined ? c.lo > 1.6 : o.y + 1.7 < c.y0 || o.y + 0.4 > c.y1)) continue; // on another floor
    const nx = clamp(o.x, c.x0, c.x1), nz = clamp(o.z, c.z0, c.z1), dx = o.x - nx, dz = o.z - nz, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; hit = true;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); o.x = nx + dx / d * r; o.z = nz + dz / d * r; }
    else { const e = [o.x - c.x0, c.x1 - o.x, o.z - c.z0, c.z1 - o.z], k = e.indexOf(Math.min(...e)); if (k === 0) o.x = c.x0 - r; else if (k === 1) o.x = c.x1 + r; else if (k === 2) o.z = c.z0 - r; else o.z = c.z1 + r; }
  } return hit;
}
export function floorAt(x, z, y) { // with y, the height of your feet, upper floors and stairs count as well
  if (x > JETTY.x0 && x < JETTY.x1 && z > JETTY.z0 && z < JETTY.z1) return JETTY.y;
  const h = heightAt(x, z); for (const b of G.buildings) { const bp = BP[b.type]; if (bp.small || !bp.cap && !bp.own && !indoor(b.type)) continue; const [w, d] = dims(b.type, b.r); if (Math.abs(x - b.x) < w && Math.abs(z - b.z) < d && b.n.some((n, i) => n && i > 5)) { let best = Math.max(h, b.y + 0.2); if (y !== undefined && b.decks.length) { const [u, v] = toLocal(b, x, z); for (const [x0, x1, z0, z1, a, c] of b.decks) if (u >= x0 && u <= x1 && v >= z0 && v <= z1) { const t = b.y + a + (c - a) * (v - z0) / (z1 - z0); if (t > best && t <= y + 0.55) best = t; } } return best; } } return h;
}
// ---------- finding the way ----------
let navDirty = true, navT = 0;
function changed(b) { if (b) b.nav = null; navDirty = true; }
export const campMoved = () => changed();
function footprint(b) { // everything in this building that stands between knee and head height
  if (b.nav) return b.nav; const out = []; if (!BP[b.type].flat) for (const s of stagesOf(b.type)) for (const p of s.parts) if (live(b, p)) for (let i = 0; i < b.n[p.i]; i++) for (const q of p.pieces[i].b) {
    if (['soil', 'crop', 'wheat', 'flower', 'crown'].includes(q[0])) continue; const e = boxMatrix(b, q, false, out4).elements, half = k => (Math.abs(e[k]) + Math.abs(e[4 + k]) + Math.abs(e[8 + k])) / 2, y = e[13] - b.y, h = half(1); if (y + h < 0.42 || y - h > 1.6) continue;
    const w = half(0) + 0.22, d = half(2) + 0.22; out.push([e[12] - w, e[12] + w, e[14] - d, e[14] + d]);
  } return b.nav = out;
}
export function refreshNav() {
  if (!nav.ver) initNav((x, z) => heightAt(x, z) > WATER + 0.3 || x > JETTY.x0 + 0.2 && x < JETTY.x1 + 1 && z > JETTY.z0 + 0.2 && z < JETTY.z1 - 0.2);
  const soft = [], hard = [], around = (o, r) => [o.x - r, o.x + r, o.z - r, o.z + r];
  for (const t of W.trees) if (!t.state) soft.push([around(t, 0.6), 6]); for (const t of W.rocks) if (t.left > 0) soft.push([around(t, 1), 8]);
  for (const b of G.buildings) if (!BP[b.type].small && b.n.some(Boolean)) { const [w, d] = dims(b.type, b.r); soft.push([[b.x - w, b.x + w, b.z - d, b.z + d], 4]); } // other people's houses are not a short cut
  for (const c of G.cols) if (!(c.lo > 1.6)) hard.push([c.x0 - 0.28, c.x1 + 0.28, c.z0 - 0.28, c.z1 + 0.28]); for (const b of G.buildings) for (const q of footprint(b)) hard.push(q);
  buildNav(soft, hard, 14, roadZ(14)); navDirty = false; navT = G.time;
}
function* walk(v, x, z, near = 0.6) {
  if (v.anim !== 'walk') v.pace = 0.25; let mx = v.x, mz = v.z, mt = 0, way = null, i = 0, ver = 0, stuck = 0, tries = 0, ghost = 0; v.anim = 'walk';
  while (Math.hypot(x - v.x, z - v.z) >= near) {
    if (!nav.ver) refreshNav();
    if (way && ver !== nav.ver) { ver = nav.ver; let ax = v.x, az = v.z; for (let k = i; k < way.pts.length; k++) { const [bx, bz] = way.pts[k]; if (!clear(ax, az, bx, bz, 254)) { way = null; break; } ax = bx; az = bz; } } // something was built across the way
    if (!way) { way = route(v.x, v.z, x, z); i = 0; ver = nav.ver; }
    const [tx, tz] = way.pts[i], last = i === way.pts.length - 1, dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz); if (d < (last ? 0.12 : 0.2)) { if (last) break; i++; continue; }
    if (last && d < 1) { let taken = false; others(o => { if (o !== v && o.anim !== 'walk' && Math.hypot(o.x - tx, o.z - tz) < 0.4 && Math.hypot(o.x - v.x, o.z - v.z) < 0.7) taken = true; }); if (taken) break; } // someone is standing there already, so beside them will do
    const a = d < 0.35 && !last ? Math.atan2(dx, dz) : sidestep(v, Math.atan2(dx, dz), tx, tz), sp = v.pace = (v.pace || 0) + (1 - (v.pace || 0)) * Math.min(1, v.dt * 7), s = Math.min(d, sp * (v.carry ? 2 : 2.6) * paceScale(lvl(v, 'athletics')) * (v.hungry ? 0.7 : 1) * (0.85 + 0.3 * v.mood / 100) * v.dt), ox = v.x, oz = v.z; v.x += Math.sin(a) * s; v.z += Math.cos(a) * s;
    if (ghost > 0) ghost -= v.dt; else if (!(way.out && valueAt(v.x, v.z) === 255)) pushOut(v, 0.28); // a walled-in villager may climb out
    if (Math.hypot(v.x - mx, v.z - mz) > 0.6) { mx = v.x; mz = v.z; mt = 0; } else if ((mt += v.dt) > 1) { v.squeeze = 1.5; mt = 0; } // dancing about in front of someone: just squeeze past
    if (Math.hypot(tx - v.x, tz - v.z) > d - s * 0.4) { if ((stuck += v.dt) > 0.6) { stuck = 0; way = null; v.squeeze = 1.5; if (++tries > 3) { ghost = 1; tries = 0; G.stats.ghosts = (G.stats.ghosts || 0) + 1; } } } else stuck = Math.max(0, stuck - v.dt * 0.5);
    let da = a - v.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); v.ang += da * Math.min(1, v.dt * 8); { const want = clamp(0.7 + 0.31 * s / (v.dt || 0.05), 0.7, 1.55); v.stride = (v.stride || want) + (want - (v.stride || want)) * Math.min(1, v.dt * 5); v.phase += s * 6.2832 / v.stride; } learn(v, 'athletics', s * 0.006); if (v.carry) learn(v, 'strength', s * 0.025); yield;
  } v.anim = 'idle';
}
// ---------- making way for each other ----------
const others = f => { for (const o of G.people) if (!o.hidden) f(o); if (G.playerAt) f(G.playerAt); };
function sidestep(v, a, x, z) { // the heading to take so as not to walk into anyone, given the heading you want
  if (v.squeeze > 0) return a; const fx = Math.sin(a), fz = Math.cos(a); let turn = 0, close = 1.7;
  others(o => { if (o === v) return; const dx = o.x - v.x, dz = o.z - v.z, on = dx * fx + dz * fz; if (on < 0.05 || on > close) return; const off = dx * fz - dz * fx; if (Math.abs(off) > 0.6 || Math.hypot(o.x - x, o.z - z) < 0.35 && on > 0.9) return;
    if (o.anim === 'walk' && Math.cos(o.ang - a) > 0.6 && on > 0.7) return; // walking the same way: just follow
    close = on; turn = (off > 0.12 ? -1 : 1) * (0.35 + 0.75 * (1 - on / 1.7)); }); // positive is to your left; head-on, everyone keeps to the same side
  if (!turn) return a; const ok = t => valueAt(v.x + Math.sin(a + t) * 0.55, v.z + Math.cos(a + t) * 0.55) !== 255; return ok(turn) ? a + turn : ok(-turn) ? a - turn : a;
}
function makeRoom(dt) { // nobody stands inside anybody else
  const list = G.people.filter(v => !v.hidden), R = 0.52; if (G.playerAt) list.push(G.playerAt);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; let dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > R || Math.abs(dz) > R) continue; let d = Math.hypot(dx, dz); if (d >= R) continue; if (d < 0.01) { dx = Math.sin(a.id); dz = Math.cos(a.id); d = 1; }
    const push = (R - Math.min(d, R)) * Math.min(1, dt * 7), wa = a === G.playerAt ? 0 : a.anim === 'walk' ? 1 : 0.35, wb = b === G.playerAt ? 0 : b.anim === 'walk' ? 1 : 0.35, w = wa + wb || 1;
    for (const [p, k] of [[a, -wa / w], [b, wb / w]]) { if (!k || p.squeeze > 0) continue; const x = p.x + dx / d * push * k, z = p.z + dz / d * push * k; if (valueAt(x, z) !== 255 || valueAt(p.x, p.z) === 255) { p.x = x; p.z = z; pushOut(p, 0.28); } }
  }
}
function* wait(v, sec, anim = 'idle', at) { v.anim = anim; if (at) v.ang = Math.atan2(at.x - v.x, at.z - v.z); for (let t = 0; t < sec; t += v.dt) yield; v.anim = 'idle'; }
function* toil(v, sec, anim, at, sound, beat = 0.9) { // work with a sound on every beat
  let n = 0; v.anim = anim; v.ang = Math.atan2(at.x - v.x, at.z - v.z); v.aimY = at.y === undefined ? null : at.y - floorAt(v.x, v.z); const sp = rate(v), sk = JOB_SKILL[v.job];
  for (let t = 0; t < sec; t += v.dt * sp) { v.beat = (t / beat + 0.4) % 1; v.work = t / sec; if (sk) learn(v, sk, v.dt * 0.2); if (t > (n + 0.6) * beat) { n++; cue(sound, { x: at.x, y: heightAt(at.x, at.z) + 1, z: at.z, far: 1 }); } yield; } v.anim = 'idle'; v.beat = null;
}
function spot(f) { let p = f(); const bad = p => { let b = valueAt(...p) > 0; others(o => { if (Math.hypot(o.x - p[0], o.z - p[1]) < 0.8) b = true; }); return b; }; for (let i = 0; i < 12 && bad(p); i++) p = f(); return p; } // somewhere clear to stand, if there is one
function* deliver(v, own) { // to your own workplace if it has room, or else to the nearest place that does
  for (let i = 0; v.carry && i < 5; i++) { const { r, n, kind } = v.carry, p = dropFor(v, r, own); if (!p) break; yield* walk(v, p.x, p.z, 1.3); yield* wait(v, 0.4, 'bend', p); const left = putAt(p.b, r, n, kind); v.carry = left ? { r, n: left, kind } : null; }
  if (v.carry) { addStock(v.carry.r, v.carry.n, v.carry.kind); v.carry = null; }
}
const closest = (v, list, r, far) => { let best = null, d = 1e9; for (const b of list) { const p = access(b, r), e = Math.hypot(p.x - v.x, p.z - v.z) + far(b); if (e < d) { d = e; best = { ...p, b }; } } return best; };
export const dropFor = (v, r, own) => own && roomAt(own, r) > 0 ? { ...access(own, r), b: own } : closest(v, [null, ...keeps(r).filter(b => isStore(b) || isInput(b, r))].filter(b => roomAt(b, r) > 0), r, () => 0);
export const sourceFor = (v, r, inputs = true) => closest(v, [null, ...G.buildings.filter(b => b.hold?.[r] && (inputs || !isInput(b, r)))].filter(b => heldAt(b, r) > 0), r, b => isInput(b, r) ? 200 : 0); // what a workshop is waiting to use is the last to go
function* fetchIn(v, b, r) { // bring in something to work with; false if there is none to be had
  const p = sourceFor(v, r, false); if (!p) return false; v.note = `Fetching ${PLURAL[r]}`; yield* walk(v, p.x, p.z, 1.3); const n = take(r, Math.min(load_(v, r, r === 'log' ? 6 : 8), Math.max(1, roomAt(b, r))), p.b); if (!n) return true;
  v.carry = { r, n }; yield* wait(v, 0.4, 'bend', p); yield* deliver(v, b); return true;
}
const nearest = (list, x, z, ok) => { let b = null, d = 1e9; for (const t of list) if (ok(t)) { const e = (t.x - x) ** 2 + (t.z - z) ** 2; if (e < d) { d = e; b = t; } } return b; };
const spare = (r, own) => { if (r === 'water') return G.stock.water < capacity(r) - 3; let n = roomAt(null, r) + (own ? roomAt(own, r) : 0); for (const b of G.buildings) if (b !== own && (isStore(b) || isInput(b, r))) n += roomAt(b, r); return n > 3; };
function* rest(v, why) { v.note = why; const a = Math.random() * 6.3, d = 3 + Math.random() * 4; yield* walk(v, 2 + Math.cos(a) * d, 1 + Math.sin(a) * d, 1.2); yield* wait(v, 2 + Math.random() * 3); }
export function workplaces(type) { return G.buildings.filter(b => b.done && (b.type === type || BP[b.type].as === type)); }
const seatsIn = b => BP[b.type].slots[1] + Math.floor(grade(b) / 3);
function seat(v, type) { // which building someone works at, and which place in it: the first place in each is filled before the second in any
  const w = workplaces(type); if (!w.length) return null; const n = w.map(seatsIn), all = n.reduce((a, b) => a + b, 0); let i = G.people.filter(p => p.job === v.job).indexOf(v) % all; for (let k = 0; ; k++) for (let j = 0; j < w.length; j++) if (k < n[j] && i-- <= 0) return { b: w[j], k };
}
const placeFor = (v, type) => seat(v, type)?.b || null;
export const slots = job => { const t = JOBS[job].at; return t ? workplaces(t).reduce((n, b) => n + seatsIn(b), 0) : 99; };

// What a builder should do next, given what the others are already bringing: fill this stage's needs, then the next one's.
function task(v) {
  const sites = G.buildings.filter(isSite), crew = G.people.filter(p => p.job === 'builder' && !p.haul).length || 1, wait = new Set();
  for (const b of sites) if (b.loose && !G.people.some(o => o !== v && o.haul?.site === b && !o.haul.r)) return { site: b, r: null, n: 0 };
  const plans = sites.map(b => { // for each stage still to do, what nobody has set out with yet
    const coming = {}; for (const o of G.people) if (o !== v && o.haul?.site === b && o.haul.r) coming[o.haul.r] = (coming[o.haul.r] || 0) + (o.carry ? o.carry.n : o.haul.n);
    const list = []; for (const s of stagesOf(b.type)) { const c = {}; for (const p of s.parts) if (live(b, p)) for (let i = b.n[p.i]; i < p.pieces.length; i++) c[p.pieces[i].r] = (c[p.pieces[i].r] || 0) + 1; if (!Object.keys(c).length) continue;
      for (const r in c) { const k = Math.min(c[r], coming[r] || 0); c[r] -= k; if (k) coming[r] -= k; if (!c[r]) delete c[r]; } list.push(c); if (list.length > 3) break; } return { b, list, now: usable(b) };
  });
  for (let k = 0; k < 4; k++) for (const { b, list, now } of plans) {
    if (!list[k] || list.slice(0, k).some(c => Object.keys(c).length)) continue; let rs = Object.keys(list[k]); if (!k && rs.some(r => now.includes(r))) rs = rs.filter(r => now.includes(r)); // first what can go on right away
    for (const r of rs) if (G.stock[r] > 0) return { site: b, r, n: Math.min(limit(r, v), G.stock[r], list[k][r], Math.max(4, Math.ceil(list[k][r] / crew))) }; else wait.add(r);
  }
  return { site: null, wait: [...wait] };
}
// Walk up to a piece and stand within arm's reach of it, on the side that can be got at, clear of the others.
function* approach(v, at) {
  const score = (x, z) => { const d = Math.hypot(at.x - x, at.z - z) || 0.01, k = Math.max(0, d - 0.4) / d; return Math.abs(d - 0.85) * 2 + (clear(x, z, x + (at.x - x) * k, z + (at.z - z) * k, 254) ? 0 : 3); };
  const mates = G.people.filter(o => o !== v && !o.hidden && Math.hypot(o.x - at.x, o.z - at.z) < 6); let best = null, bs = 1e9;
  for (const r of [0.85, 1.25, 1.8, 2.5]) for (let i = 0; i < 12; i++) {
    const x = at.x + Math.sin(i * 0.5236) * r, z = at.z + Math.cos(i * 0.5236) * r; if (valueAt(x, z) === 255 || mates.some(o => Math.hypot(o.x - x, o.z - z) < 0.7 || o.to && Math.hypot(o.to[0] - x, o.to[1] - z) < 0.7)) continue;
    const s = score(x, z) + Math.hypot(x - v.x, z - v.z) * 0.4 + (clear(v.x, v.z, x, z, 254) ? 0 : 3); if (s < bs) { bs = s; best = [x, z]; }
  }
  v.to = best || [at.x, at.z]; if (!best) { if (Math.hypot(at.x - v.x, at.z - v.z) > 1.7) yield* walk(v, at.x, at.z, 0.6); } // boxed in: as near as anyone can get
  else if (Math.hypot(at.x - v.x, at.z - v.z) > 2.2 || bs + 2.2 < score(v.x, v.z)) yield* walk(v, best[0], best[1], 0.2);
}
function nextUse(b, r, v) { // where the site will next want this material
  for (const s of stagesOf(b.type)) { let at = null, d = 1e9; for (const p of s.parts) if (live(b, p)) for (let i = b.n[p.i]; i < p.pieces.length; i++) if (p.pieces[i].r === r) { const q = piecePos(b, p, i), e = Math.hypot(q.x - v.x, q.z - v.z); if (e < d) { d = e; at = q; } break; } if (at) return at; } return null;
}
export const placeName = b => b ? `the ${BP[b.type].name.toLowerCase()}` : 'camp';
function topFoodAt(n) { let k = 'berry', most = -1; const f = G.food; for (const q in FOODS) if ((f[q] || 0) > most) { most = f[q] || 0; k = q; } f[k] = Math.max(0, f[k] - n); larder(); return k; } // what goes on the cart is one kind of food
// What a haulier should move next: first what a workshop is short of, then what is piling up where it was made, then a crowded yard.
function errand(v, home) {
  const others = G.people.filter(o => o !== v && o.trip).map(o => o.trip), jobs = [], add = (from, to, r, worth) => { if (others.some(t => t.r === r && (t.from === from && (from || t.to === to) || t.to === to && isInput(to, r)))) return; const a = access(from, r), b = access(to, r); jobs.push({ from, to, r, worth: worth - (Math.hypot(a.x - v.x, a.z - v.z) + Math.hypot(a.x - b.x, a.z - b.z)) / 200 }); };
  for (const r of RES) {
    const stores = [home, ...G.buildings.filter(b => b.done && isStore(b) && b !== home)].filter(b => roomAt(b, r) > 3), store = stores[0], ins = G.buildings.filter(b => b.done && isInput(b, r));
    for (const b of ins) { const k = heldAt(b, r) / capAt(b, r); if (k > 0.5) continue; const p = closest(access(b, r), [null, ...G.buildings.filter(o => o.hold?.[r] && !isInput(o, r))].filter(o => heldAt(o, r) > 0), r, () => 0); if (p) add(p.b, b, r, 2 - k); }
    if (!store) continue; for (const b of G.buildings) if (b.done && holdOf(b, r) && !isInput(b, r)) { const n = heldAt(b, r), k = n / capAt(b, r); if (k > 0.35 && n > 3) add(b, store, r, 0.5 + k); }
    const y = heldAt(null, r); if (y > YARD / 2) add(null, store, r, y / YARD);
  }
  return jobs.sort((a, b) => b.worth - a.worth)[0] || null;
}
const WORK = {
  *woodcutter(v) {
    if (!spare('log')) return yield* rest(v, 'The log pile is full');
    const t = nearest(W.trees, 6, 0, t => t.state === 0 && !t.claim && Math.hypot(t.x, t.z) > 14); if (!t) return yield* rest(v, 'No grown trees left'); v.note = 'Felling trees';
    t.claim = v; try {
      const a = Math.atan2(v.x - t.x, v.z - t.z); yield* walk(v, t.x + Math.sin(a) * 0.9, t.z + Math.cos(a) * 0.9, 0.7); if (t.state) return;
      yield* toil(v, 7, 'chop', t, 'chop', 1.1); if (t.state) return; t.by = v; v.got = 0; t.hp = 0; hitTree(t, a + Math.PI);
      while (!v.got) { yield; if (t.state !== 1 && !v.got) return; } yield* walk(v, t.x + Math.sin(t.dir) * 2.5, t.z + Math.cos(t.dir) * 2.5, 0.8); yield* wait(v, 0.9, 'bend'); v.carry = { r: 'log', n: 3 };
    } finally { t.claim = null; t.by = null; } yield* deliver(v);
  },
  *sawyer(v) {
    const mill = placeFor(v, 'sawmill'); if (G.stock.log < 1 || !spare('plank', mill)) return yield* rest(v, G.stock.log < 1 ? 'Waiting for logs' : 'Nowhere left to put planks');
    if (mill && roomAt(mill, 'plank') < 5) { const p = access(mill, 'plank'); v.note = 'Clearing planks out of the mill'; yield* walk(v, p.x, p.z, 1.3); const n = take('plank', limit('plank', v), mill); if (n) { v.carry = { r: 'plank', n }; yield* wait(v, 0.4, 'bend', p); yield* deliver(v); } return; }
    if (mill && heldAt(mill, 'log') < 1) { if (!(yield* fetchIn(v, mill, 'log'))) yield* rest(v, 'Waiting for logs'); return; } v.note = 'Sawing planks'; const i = G.people.filter(p => p.job === 'sawyer').indexOf(v);
    // each has a log of their own: on the mill's bench, on the workbench, or on a sawhorse beside it
    const u = -1.8 + (i % 4) * 1.2, s = i % 2 ? 1 : -1, k = i % 8, [x, z] = mill ? toWorld(mill, u, s * 1.06) : k < 4 ? [BENCH.x + (k < 2 ? -0.55 : 0.55), BENCH.z + s * 0.92] : [1.5 + (k - 4) * 1.9, -4.1];
    const [lx, lz] = mill ? toWorld(mill, u, s * 0.3) : k < 4 ? [x, BENCH.z + s * 0.2] : [x, -3.35]; yield* walk(v, x, z, 0.15); if (!take('log', 1, mill || undefined)) return;
    v.log = { x: lx, z: lz, y: mill ? mill.y + 1.09 : k < 4 ? heightAt(BENCH.x, BENCH.z) + 1.1 : heightAt(lx, lz) + 0.8, horse: !mill && k > 3 }; try { yield* toil(v, mill ? 2.4 : 7, 'saw', { x: lx, z: lz }, 'saw', 0.8); } finally { v.log = null; }
    addStock('plank', 4 + (Math.random() * 100 < lvl(v, 'sawing') - 1 ? 1 : 0), undefined, mill);
  },
  *builder(v) {
    if (!G.buildings.some(isSite)) return yield* rest(v, 'Nothing marked out to build');
    const t = task(v); if (!t.site) return yield* rest(v, t.wait.length ? `Waiting for ${t.wait.map(k => PLURAL[k]).join(' and ')}` : 'Everything needed is on its way');
    const { site, r } = t; v.site = site; v.haul = t; v.note = `${r ? 'Bringing ' + PLURAL[r] + ' to' : 'Working on'} the ${BP[site.type].name.toLowerCase()}`; try {
      if (r) { const p = sourceFor(v, r); if (!p) return; yield* walk(v, p.x, p.z, 1.4); const n = take(r, t.n, p.b); if (!n) return; v.carry = { r, n }; yield* wait(v, 0.4, 'bend', p); }
      let idle = 0;
      while (isSite(site) && (v.carry || site.loose)) {
        const ps = openParts(site), busy = p => G.people.filter(o => o !== v && o.site === site && o.part === p.i).length, mine = p => Math.min(site.n[p.i] + (site.loose ? 0 : busy(p)), p.pieces.length - 1), far = p => { const q = piecePos(site, p, mine(p)); return Math.hypot(q.x - v.x, q.z - v.z); }, left = p => { let n = 0; for (let i = site.n[p.i]; p.pieces[i]?.r === v.carry?.r && i < p.pieces.length; i++) n++; return n - busy(p); };
        const fits = v.carry ? ps.filter(p => p.pieces[site.n[p.i]]?.r === v.carry.r) : [], free = fits.filter(p => left(p) > 0), p = site.loose ? ps.find(p => site.loose === p.i + 1) : (free.length ? free : fits).reduce((a, b) => a && far(a) <= far(b) ? a : b, null); // the nearest piece that nobody else is already hammering
        if (!p) { if ((idle += 0.5) > 25 || !needs(site)[v.carry.r]) break; v.note = 'Ready with the next materials'; const q = nextUse(site, v.carry.r, v); if (q && Math.hypot(q.x - v.x, q.z - v.z) > 2.2 && !v.to) yield* approach(v, q); yield* wait(v, 0.5); continue; } // waiting where it will be needed
        idle = 0; const at = piecePos(site, p, mine(p)); v.part = p.i; v.to = null; v.note = `Building the ${BP[site.type].name.toLowerCase()}`; yield* approach(v, at); if (!isSite(site)) break; yield* toil(v, 0.8, 'hammer', at, 'hammer', 0.4); v.part = -1; if (!isSite(site)) break;
        if (site.loose) { nailPiece(site, ps.find(p => site.loose === p.i + 1) || p); continue; }
        if (site.n[p.i] >= p.pieces.length || p.pieces[site.n[p.i]].r !== v.carry?.r) continue; putPiece(site, p, false); if (--v.carry.n < 1) v.carry = null;
      }
    } finally { v.site = v.haul = v.to = null; v.part = -1; } if (v.carry) yield* deliver(v); yield;
  },
  *forager(v) {
    if (!spare('food')) return yield* rest(v, 'The food store is full'); const b = nearest(W.bushes, v.x, v.z, b => b.full && !b.gone && !b.claim); if (!b) return yield* rest(v, 'Waiting for berries to ripen'); v.note = 'Picking berries'; b.claim = v;
    try { yield* walk(v, b.x, b.z, 0.9); if (!b.full) return; yield* wait(v, 3 / rate(v), 'bend', b); if (!b.full) return; pickBush(b); learn(v, 'farming', 1.5); v.carry = { r: 'food', n: 3 + Math.floor(lvl(v, 'farming') / 12), kind: 'berry' }; } finally { b.claim = null; } yield* deliver(v);
  },
  *farmer(v) {
    const f = placeFor(v, 'farm'); if (!f || !spare('food', f)) return yield* rest(v, f ? 'The food store is full' : 'No farm to work'); if (BP[f.type].grows) return yield* pickApples(v, f); v.note = 'Working the field';
    for (let i = 0; i < 4; i++) { const [x, z] = toWorld(f, (Math.random() - 0.5) * (BP[f.type].w - 2), BP[f.type].d / 2 - 1.6 - (Math.random() * Math.floor((BP[f.type].d - 1.8) / 1.2) | 0) * 1.2); yield* walk(v, x, z, 0.5); yield* wait(v, 3.5 / rate(v), 'hoe'); learn(v, 'farming', 0.7); } v.carry = { r: 'food', n: load_(v, 'food', f.wet > G.time ? 9 : 6), kind: Math.random() < (has('bakery') ? 0.35 : 0.5) ? 'veg' : 'grain' }; yield* deliver(v, f);
  },
  *mason(v) {
    const q = placeFor(v, 'quarry'); if (!spare('stone', q)) return yield* rest(v, 'The stone pile is full'); const r = q ? null : nearest(W.rocks, 0, 0, r => r.left > 0 && !r.claim); if (!q && !r) return yield* rest(v, 'No boulders left. Build a quarry'); v.note = 'Cutting stone';
    if (q) { const i = G.people.filter(p => p.job === 'mason').indexOf(v), [x, z] = toWorld(q, -3 + (i % 4) * 2, -0.2), [cx, cz] = toWorld(q, -3 + (i % 4) * 2, -2); yield* walk(v, x, z, 0.5); yield* toil(v, 6, 'chop', { x: cx, z: cz }, 'clink', 1.1); v.carry = { r: 'stone', n: load_(v, 'stone', 4) }; }
    else { r.claim = v; try { yield* walk(v, r.x, r.z, 1.6); yield* toil(v, 7, 'chop', r, 'clink', 1.1); if (r.left < 1) return; r.left -= 2; drawRock(r); v.carry = { r: 'stone', n: 2 }; } finally { r.claim = null; } } yield* deliver(v, q);
  },
  *brickmaker(v) {
    const k = placeFor(v, 'kiln'); if (!k || !spare('brick', k)) return yield* rest(v, k ? 'The brick pile is full' : 'No brickworks');
    for (const r of ['stone', 'log']) if (heldAt(k, r) < 1) { if (!(yield* fetchIn(v, k, r))) yield* rest(v, `Waiting for ${PLURAL[r]}`); return; } v.note = 'Firing bricks'; take('stone', 1, k); take('log', 1, k); const [x, z] = toWorld(k, 0.8 - Math.random() * 2, 2.6), [cx, cz] = toWorld(k, -1, 0); yield* walk(v, x, z, 0.6); yield* toil(v, 6, 'hoe', { x: cx, z: cz }, 'fire', 2); v.carry = { r: 'brick', n: load_(v, 'brick', 6) }; yield* deliver(v, k);
  },
  *haulier(v) {
    const home = placeFor(v, 'store'); if (!home) return yield* rest(v, 'No storehouse'); const t = errand(v, home); if (!t) { v.note = 'Everything is where it should be'; const p = access(home, 'food'); if (Math.hypot(p.x - v.x, p.z - v.z) > 5) yield* walk(v, p.x + Math.random() * 3 - 1.5, p.z + 0.8, 1); yield* wait(v, 2); return; }
    const { from, to, r } = t; v.trip = t; v.cart = true; try {
      let p = access(from, r); v.note = `Collecting ${PLURAL[r]} from ${placeName(from)}`; yield* walk(v, p.x, p.z, 1.4); yield* wait(v, 1.4 / rate(v), 'bend', p); const n = take(r, Math.min(limit(r, v) * 3, Math.max(1, roomAt(to, r))), from); if (!n) return; let kind; if (r === 'food') { kind = topFoodAt(n); }
      v.carry = { r, n, kind }; p = access(to, r); v.note = `Taking ${PLURAL[r]} to ${placeName(to)}`; yield* walk(v, p.x, p.z, 1.5); yield* wait(v, 1.2 / rate(v), 'bend', p); const left = putAt(to, r, n, kind); v.carry = left ? { r, n: left, kind } : null; learn(v, 'strength', 1.5); G.stats.hauled = (G.stats.hauled || 0) + n - left; if (left) yield* deliver(v);
    } finally { v.trip = null; v.cart = false; }
  },
  *trader(v) { const s = seat(v, 'market'), m = s?.b; if (!m) return yield* rest(v, 'No market'); v.note = 'Selling at the market'; const [px, pz] = BP[m.type].posts?.[0] || [-2.9 + (s.k % 3) * 2.9, -2.3], [x, z] = toWorld(m, px, pz), [cx, cz] = toWorld(m, px, pz + 2.3); if (Math.hypot(x - v.x, z - v.z) > 0.8) yield* walk(v, x, z, 0.5); yield* wait(v, 7 / rate(v), 'wave', { x: cx, z: cz }); learn(v, 'trading', 1.4); G.coins++; },
  *innkeeper(v) { const m = placeFor(v, 'tavern'); if (!m) return yield* rest(v, 'No tavern'); v.note = 'Behind the bar'; const i = G.people.filter(p => p.job === 'innkeeper').indexOf(v), [x, z] = toWorld(m, i % 2 ? 0.4 : 1.7, i % 2 ? -0.4 : -1.4), [cx, cz] = toWorld(m, -1, -1.2); if (Math.hypot(x - v.x, z - v.z) > 0.8) yield* walk(v, x, z, 0.4); yield* wait(v, 7 / rate(v), 'wave', { x: cx, z: cz }); learn(v, 'trading', 1.4); G.coins++; },
  *watercarrier(v) {
    const b = placeFor(v, 'pump'); if (!b) return yield* rest(v, 'No water pump'); const farm = workplaces('farm').filter(f => !(f.wet > G.time + 90) && !G.people.some(o => o !== v && o.job === 'watercarrier' && o.site === f)).sort((a, c) => (a.wet || 0) - (c.wet || 0))[0];
    if (!spare('water') && !farm) return yield* rest(v, 'Every barrel is full'); const [x, z] = toWorld(b, 1.32, -0.4), [cx, cz] = toWorld(b, 0, -0.4); v.note = 'Pumping water'; yield* walk(v, x, z, 0.15); yield* toil(v, 6, 'pump', { x: cx, z: cz }, 'pour', 1.4); addStock('water', load_(v, 'water', 6));
    if (!farm || G.stock.water < 3) return; take('water', 3, null); v.carry = { r: 'water', n: 3 }; v.site = farm; v.note = 'Taking water to the farm';
    try { const [fx, fz] = toWorld(farm, (Math.random() - 0.5) * 6, Math.random() < 0.5 ? -1.2 : 1.2); yield* walk(v, fx, fz, 0.8); v.note = 'Watering the crops'; yield* wait(v, 2, 'bend'); cue('splash', { x: fx, y: farm.y + 0.4, z: fz, far: 1 }); farm.wet = G.time + 300; v.carry = null; } finally { v.site = null; }
  },
  *henkeeper(v) {
    const c = placeFor(v, 'coop'); if (!c || !spare('food', c)) return yield* rest(v, c ? 'The food store is full' : 'No chicken coop'); v.note = 'Feeding the hens'; const at = (x, z) => toWorld(c, x, z);
    yield* walk(v, ...at(0, 2.2), 0.4); yield* walk(v, ...at(Math.random() * 2.4 - 1, 0.7 + Math.random()), 0.4); yield* wait(v, 4 / rate(v), 'scatter'); learn(v, 'farming', 1); v.note = 'Collecting eggs'; const n = Math.random() * 3 | 0, [ex, ez] = at(1 + n * 0.75, -2.45); yield* walk(v, ...at(1 + n * 0.75, -1.5), 0.3); yield* wait(v, 5 / rate(v), 'bend', { x: ex, z: ez }); learn(v, 'farming', 1.5);
    v.carry = { r: 'food', n: load_(v, 'food', 6), kind: 'egg' }; yield* walk(v, ...at(0, 2.2), 0.4); yield* deliver(v, c);
  },
  *weaver(v) { const m = placeFor(v, 'loom'); if (!m) return yield* rest(v, 'No weaver’s workshop'); const i = G.people.filter(p => p.job === 'weaver').indexOf(v) / workplaces('loom').length & 1, u = i ? 1.6 : -1.6, [x, z] = toWorld(m, u, -0.55), [cx, cz] = toWorld(m, u, -1.5); v.note = i ? 'Spinning yarn' : 'Weaving cloth'; if (Math.hypot(x - v.x, z - v.z) > 0.6) yield* walk(v, x, z, 0.25); yield* toil(v, 7, 'weave', { x: cx, z: cz }, 'thud', 1.4); learn(v, 'craft', 1.4); G.coins++; },
  *potter(v) { const m = placeFor(v, 'pottery'); if (!m) return yield* rest(v, 'No pottery'); const i = G.people.filter(p => p.job === 'potter').indexOf(v) / workplaces('pottery').length & 1, u = i ? 0.3 : -1.9, [x, z] = toWorld(m, u, -0.75), [cx, cz] = toWorld(m, u, -1.5); v.note = 'Throwing a pot'; if (Math.hypot(x - v.x, z - v.z) > 0.6) yield* walk(v, x, z, 0.25); yield* toil(v, 10, 'knead', { x: cx, z: cz }, 'rustle', 1.6); learn(v, 'craft', 1.8); G.coins += 2; },
  *healer(v) {
    const m = placeFor(v, 'apothecary'); if (!m) return yield* rest(v, 'No apothecary'); const [x, z] = toWorld(m, -1.2, -0.75), [cx, cz] = toWorld(m, -1.2, -1.6); v.note = 'Mixing medicine'; yield* walk(v, x, z, 0.25); yield* toil(v, 8, 'knead', { x: cx, z: cz }, 'rustle', 1.6); learn(v, 'craft', 1.6);
    const o = G.people.filter(o => o !== v && !o.hidden && G.time - (o.seen ?? -999) > 240).sort((a, b) => a.mood - b.mood)[0]; if (!o || o.mood > 85) return; o.seen = G.time; v.note = `Calling on ${o.name}`;
    for (let i = 0; i < 12 && Math.hypot(o.x - v.x, o.z - v.z) > 2.4; i++) { if (o.hidden || !G.people.includes(o)) return; const d = Math.hypot(o.x - v.x, o.z - v.z); yield* walk(v, o.x, o.z, Math.max(1.6, d - 12)); } // they keep moving, so look again every few steps
    if (Math.hypot(o.x - v.x, o.z - v.z) > 3.5) return; yield* wait(v, 3 / rate(v), 'wave', o); o.mood = Math.min(100, o.mood + 10 * bonus(m)); learn(v, 'craft', 2); G.stats.healed = (G.stats.healed || 0) + 1;
  },
  *baker(v) {
    const b = placeFor(v, 'bakery'); if (!b || !spare('food', b)) return yield* rest(v, b ? 'The food store is full' : 'No bakery'); larder(); if (G.food.grain < 2) return yield* rest(v, 'Waiting for grain from the farm');
    const p = sourceFor(v, 'food'); if (!p) return; v.note = 'Fetching grain'; yield* walk(v, p.x, p.z, 1.4); larder(); const n = Math.min(4, G.food.grain & ~1, heldAt(p.b, 'food') & ~1); if (n < 2) { yield* wait(v, 1); return; } take('food', n, p.b); G.food.grain -= n; v.carry = { r: 'food', n, kind: 'grain' }; yield* wait(v, 0.4, 'bend', p);
    const i = G.people.filter(p => p.job === 'baker').indexOf(v) / workplaces('bakery').length & 1, [x, z] = toWorld(b, -1.85 + i * 0.75, -0.7), [cx, cz] = toWorld(b, -1.85 + i * 0.75, -1.6), [ox, oz] = toWorld(b, 1.75 + i * 0.5, -0.6), [fx, fz] = toWorld(b, 2, -1.7);
    yield* walk(v, x, z, 0.25); v.carry = null; v.dough = n; v.note = 'Kneading dough'; try { yield* toil(v, 5, 'knead', { x: cx, z: cz }, 'rustle', 1.1); const wet = G.stock.water > 0; if (wet) G.stock.water--; v.note = 'Baking bread'; yield* walk(v, ox, oz, 0.25); yield* toil(v, 4, 'bake', { x: fx, z: fz }, 'fire', 2); v.dough = 0; v.carry = { r: 'food', n: Math.round(n * (wet ? 3 : 2.5) * (has('windmill') ? 1.33 + grade(finest('windmill')) * 0.03 : 1)), kind: 'bread' }; } finally { if (v.dough) { addStock('food', v.dough, 'grain'); v.dough = 0; } } yield* deliver(v, b);
  },
  *teacher(v) { const m = placeFor(v, 'school'); if (!m) return yield* rest(v, 'No schoolhouse'); const [x, z] = toWorld(m, Math.random() * 1.6 - 1, -2.35), [cx, cz] = toWorld(m, 0, 1); v.note = 'Teaching a class'; yield* walk(v, x, z, 0.3); yield* wait(v, 12, 'teach', { x: cx, z: cz }); learn(v, 'teaching', 2); },
  *fisher(v) {
    const hut = G.buildings.filter(b => b.done && b.type === 'fishhut').sort((a, b) => roomAt(b, 'food') - roomAt(a, 'food'))[0]; if (!spare('food', hut)) return yield* rest(v, 'The food store is full'); v.note = 'Fishing'; const i = G.people.filter(p => p.job === 'fisher').indexOf(v), z = i % 2 ? JETTY.z0 + 0.4 : JETTY.z1 - 0.4, x = JETTY.x0 + 0.8 + (i >> 1) % 3 * 1.6;
    yield* walk(v, JETTY.x1 + 1, 48, 0.8); yield* walk(v, x, z, 0.4); for (let k = 0; k < 4; k++) { yield* wait(v, 5 / rate(v), 'fish', { x, z: z + (i % 2 ? -3 : 3) }); learn(v, 'fishing', 1); cue('splash', { x, y: WATER, z: z + (i % 2 ? -2 : 2), far: 1 }); } v.carry = { r: 'food', n: load_(v, 'food', hut ? 13 + grade(hut) * 0.4 : 9), kind: 'fish' }; yield* walk(v, JETTY.x1 + 1, 48, 0.8); yield* deliver(v, hut);
  },
};
const doorOf = v => { const h = homeOf(v); if (!h) { const m = manor(); return m ? toWorld(m, 0, BP[m.type].d / 2 + 1.1) : [TENT.x, TENT.z + 3]; } const [, d] = [0, BP[h.type].d / 2]; return toWorld(h, 0, d + 1.1); };
// Three meals a day: breakfast, lunch and supper. Anyone hungry goes as soon as there is food.
const MEALS = [6.4, 12, 17.2], mealNow = v => { const h = G.hour - v.seed % 100 / 80; return G.day * 3 + (h >= MEALS[2] ? 2 : h >= MEALS[1] ? 1 : h >= MEALS[0] ? 0 : -1); };
const mealDue = v => G.stock.food > 0 && !(v.mealWait > G.time) && (v.hungry || (v.ate || 0) < mealNow(v));
const fed = (v, at) => { v.meal = topFood(); take('food', 1, at); larder(); v.ate = mealNow(v); v.bites = (v.bites || 0) + 1; v.hungry = false; G.hungry = G.people.some(p => p.hungry); };
function* pickApples(v, f) {
  v.note = 'Picking apples'; for (let i = 0; i < 4; i++) { const u = [-4.4, -1.5, 1.5, 4.4][Math.random() * 4 | 0], w = [-2.8, 0, 2.8][Math.random() * 3 | 0], s = Math.random() < 0.5 ? -1 : 1, [x, z] = toWorld(f, u + s * 0.9, w + 0.5), [tx, tz] = toWorld(f, u, w); yield* walk(v, x, z, 0.4); yield* wait(v, 3.5 / rate(v), 'pick', { x: tx, z: tz }); learn(v, 'farming', 0.7); }
  v.carry = { r: 'food', n: load_(v, 'food', f.wet > G.time ? 10 : 7), kind: 'fruit' }; yield* deliver(v, f);
}
function* meal(v) {
  v.note = 'Fetching something to eat'; const p = sourceFor(v, 'food'); if (!p) return; yield* walk(v, p.x, p.z, 1.3); if (G.stock.food < 1) { v.mealWait = G.time + 20; return; }
  yield* wait(v, 0.4, 'bend', p); if (heldAt(p.b, 'food') < 1) return; fed(v, p.b); v.note = `Eating ${FOODS[v.meal]}`; v.eating = true;
  try { const [x, z] = spot(() => { const a = Math.random() * 6.3, d = 2 + Math.random() * 2.5; return [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d]; }); yield* walk(v, x, z, 0.5); for (let i = 0; i < 5; i++) { yield* wait(v, 1.5, 'eat'); cue('rustle', { x: v.x, y: heightAt(v.x, v.z) + 1.4, z: v.z, far: 1 }); } G.stats.meals = (G.stats.meals || 0) + 1; } finally { v.eating = false; }
}
// ---------- stopping for a word ----------
export const hooks = { gossip: null }; // what two people say to each other: a list of [who, what]
function* natter(v) {
  v.nextTalk = G.time + 80 + Math.random() * 110; const near = o => o !== v && !o.hidden && !o.partner && Math.hypot(o.x - v.x, o.z - v.z) < 30, o = G.people.find(o => near(o) && o.wantTalk > G.time);
  if (!o) { // stand a while and see whether anyone comes by
    if (G.people.length < 2 || !G.people.some(near)) return; v.wantTalk = G.time + 7; v.note = 'Hoping for a chat'; while (v.wantTalk > G.time && !v.partner) yield* wait(v, 0.4); v.wantTalk = 0;
    if (!v.partner) { v.nextTalk = G.time + 12 + Math.random() * 22; return; } const p = v.partner, t = G.time; v.note = `Talking to ${p.name}`; while (v.partner === p && p.partner === v && G.time - t < 45) { if (Math.hypot(p.x - v.x, p.z - v.z) < 4) v.ang += Math.atan2(Math.sin(Math.atan2(p.x - v.x, p.z - v.z) - v.ang), Math.cos(Math.atan2(p.x - v.x, p.z - v.z) - v.ang)) * Math.min(1, v.dt * 6); if (!(v.wave > G.time)) v.anim = 'idle'; else v.anim = 'wave'; yield; }
    if (v.partner === p) v.partner = null; v.anim = 'idle'; return;
  }
  v.partner = o; o.partner = v; v.note = `Talking to ${o.name}`; try {
    yield* walk(v, o.x, o.z, 1.15); if (o.partner !== v || Math.hypot(o.x - v.x, o.z - v.z) > 3) return; const talk = hooks.gossip?.(v, o) || [];
    for (const [who, text] of talk) { if (o.partner !== v) return; const len = 0.9 + text.length * 0.052; who.wave = G.time + len * 0.8; who.speak = performance.now() + len * 800; cue('talk', { who, text, len, x: who.x, y: heightAt(who.x, who.z) + 1.6, z: who.z }); for (let t = 0; t < len; t += v.dt) { v.ang = Math.atan2(o.x - v.x, o.z - v.z); v.anim = v.wave > G.time ? 'wave' : 'idle'; yield; } }
    for (const q of [v, o]) q.mood = Math.min(100, q.mood + 2); G.stats.talks = (G.stats.talks || 0) + 1;
  } finally { if (o.partner === v) o.partner = null; v.partner = null; v.anim = 'idle'; }
}
function* life(v, fresh) {
  if (fresh) { v.note = 'Just arriving'; yield* walk(v, 14, roadZ(14), 1.5); const [x, z] = doorOf(v); yield* walk(v, x, z, 0.8); say(`${v.name} has moved in.${G.selfJobs ? '' : ' Go and offer them a job.'}`); cue('hello', { x: v.x, y: heightAt(v.x, v.z), z: v.z }); }
  while (true) {
    if (isNight()) { v.note = 'Asleep'; const [x, z] = doorOf(v); yield* walk(v, x, z, 0.6); const h = homeOf(v); if (h?.done) { yield* walk(v, ...toWorld(h, 0, 0.8), 0.4); v.hidden = isNight(); } while (isNight()) yield* wait(v, 0.5); v.hidden = false; yield* wait(v, Math.random() * 4); }
    else if (mealDue(v)) yield* meal(v);
    else if (!v.carry && G.time > (v.nextTalk ??= G.time + 12 + Math.random() * 60)) yield* natter(v);
    else if (v.job) yield* WORK[v.job](v);
    else { v.note = 'Looking for work'; const [x, z] = doorOf(v), a = Math.random() * 6.3; yield* walk(v, x + Math.cos(a) * 3, z + Math.sin(a) * 3, 0.6); yield* wait(v, 2 + Math.random() * 4); }
    yield;
  }
}
export function pickBush(b) { b.full = 0; b.t = 90 + Math.random() * 60; drawBush(b); cue('rustle', { x: b.x, y: 0.8, z: b.z }); }

// ---------- time ----------
export function moodTarget(v) { const h = homeOf(v); return 58 + (h ? (v.job ? 6 : RENTS[h.rent].mood) + grade(h) * 3.5 - (h.type === 'cabin' && h.lv < 2 ? 6 : 0) : -20) + (has('tavern') ? 9 + fine('tavern') : 0) + (has('well') ? 3 + best('well') : 0) + (G.drank ? 5 : 0) + (G.people.some(o => o.job === 'weaver') ? 4 + fine('loom') * 0.5 : 0) + best('tower') + (has('castle') ? 5 + fine('castle') * 0.5 : 0) + (has('abbey') ? 4 + fine('abbey') * 0.3 : 0) + (has('chapel') ? 4 + fine('chapel') * 0.4 : 0) + (G.washed ? 5 + fine('bathhouse') * 0.4 : 0) + (G.people.some(o => o.job === 'healer') ? 3 + fine('apothecary') * 0.4 : 0) + charm() - (v.hungry ? 40 : 0); }
function feelings(v) { v.mood += (Math.max(0, Math.min(100, moodTarget(v))) - v.mood) * 0.4; return v.mood > 36 || Math.random() > 0.2; }
function leave(v) { v.gen.return(); G.people.splice(G.people.indexOf(v), 1); }
const PRICE = { log: 1, plank: 0.6, stone: 1.2, brick: 1.2, food: 1 };
function wishes() { // a few people ask you for something each day
  for (const v of G.people) if (v.wish && G.day - v.wish.day > 2) v.wish = null;
  let open = G.people.filter(v => v.wish).length; const most = Math.min(6, 1 + (G.people.length / 5 | 0)), rs = ['food', 'plank', 'log', ...(G.tier > 1 ? ['stone'] : []), ...(has('kiln') ? ['brick'] : [])];
  for (const v of [...G.people].sort(() => Math.random() - 0.5)) { if (open >= most) break; if (v.wish) continue; const r = rs[Math.random() * rs.length | 0], n = Math.max(2, Math.round(CARRY[r] * (0.4 + Math.random() * 0.6))); v.wish = { r, n, pay: Math.round(4 + n * PRICE[r] * 1.6), day: G.day }; open++; }
}
export const wishPay = w => Math.round(w.pay * (1 + (lvl(G.me, 'trading') - 1) * 0.01));
export function grant(v, carry) { const w = v.wish; if (!w || carry?.r !== w.r || carry.n < w.n) return 0; const pay = wishPay(w); G.coins += pay; v.mood = Math.min(100, v.mood + 15); v.wish = null; G.stats.errands = (G.stats.errands || 0) + 1; gain('trading', 4); cue('coin'); return pay; }
export function chat(v) { if (v.chat === G.day) return false; v.chat = G.day; v.mood = Math.min(100, v.mood + 6); gain('trading', 1); return true; }
function dawn() {
  for (const v of [...G.people]) if (!feelings(v)) { say(`${v.name} was unhappy here and has left`); leave(v); }
  const n = G.people.length, was = G.hungry; let rent = 0;
  for (const v of G.people) { rent += owes(v); }
  for (let m = 1; m < 4; m++) for (const v of G.people) if (v.bites < m && G.stock.food > 0) fed(v); // whatever was missed is eaten late, first meals first
  for (const v of G.people) { v.hungry = n > 2 && v.bites < 2; v.bites = 0; v.ate = G.day * 3 + 2; } // the first two bring their own food
  if (has('pump')) { G.drank = n && G.stock.water >= n; G.stock.water = Math.max(0, G.stock.water - n); } else G.drank = false; // a drink for everyone
  G.washed = has('bathhouse') && G.stock.water >= 10; if (G.washed) G.stock.water -= 10;
  G.hungry = G.people.some(v => v.hungry); wishes(); G.day++; G.coins += rent; const starved = G.people.filter(v => v.hungry).length;
  if (n) say(G.hungry ? `Day ${G.day}. ${starved === 1 ? '1 person' : `${starved} people`} went hungry. They work slowly, and nobody new will come. Collect berries or build a farm.` : `Day ${G.day}. Everyone has eaten.${rent ? ` ${rent} coin${rent === 1 ? '' : 's'} of rent from people without a job.` : ''}${was ? ' Everyone is back to full strength.' : ''}`); else say(`Day ${G.day}`);
}
export function sleep() { if (G.hour > 12) { G.hour = 5.99; } else G.hour = 5.99; for (const v of G.people) if (!v.hidden) { const h = homeOf(v); if (h) { [v.x, v.z] = doorOf(v); restart(v); } } }
export function nextTier() { const t = TIERS[G.tier + 1]; if (!t) return null; return { ...t, missing: (t.needs || []).filter(n => !has(n)) }; }
const foodWanted = n => Math.min(n * 2, Math.floor(capacity('food') * 0.6)); // before anyone new will come
export function step(dt) {
  G.time += dt; trim(); const h = G.hour; G.hour += dt * (isNight() ? 0.05 : 0.0333); if (h < 6 && G.hour >= 6) dawn(); if (G.hour >= 24) G.hour -= 24;
  updateTrees(dt); if ((G.autoT = (G.autoT || 0) + dt) > 3) { G.autoT = 0; if (G.selfJobs) findWork(); if (G.buildings.filter(isSite).length < 4) { const b = G.buildings.filter(b => b.auto && b.done && !levelProblem(b)).sort((a, c) => a.lv - c.lv)[0]; if (b) startLevel(b); } }
  if (navDirty && G.time - navT > 1.5 || G.time - navT > 30) refreshNav(); // felled trees and mined boulders are picked up now and then
  for (const v of G.people) { v.dt = dt; v.t += dt; if (v.squeeze > 0) v.squeeze -= dt; v.gen.next(); } makeRoom(dt);
  const free = beds() - G.people.length;
  if (free > 0 && !isNight() && G.hour < 19 && !G.hungry) { G.arrive -= dt; if (G.arrive <= 0) {
    const n = Math.min(free, 1 + (G.tier > 2 ? 1 : 0) + (free / 5 | 0)), want = foodWanted(G.people.length + n), enough = G.people.length < 2 || G.stock.food >= want;
    if (enough) { for (let i = 0; i < n; i++) { const home = G.buildings.find(b => capOf(b) > G.people.filter(v => v.home === b.id).length); if (home) addPerson(home, 62 + i * 1.5, roadZ(62) + i % 2); } say(n > 1 ? `${n} people are coming up the road` : 'Someone is coming up the road'); cue('bell'); G.arrive = has('beacon') ? 15 - grade(finest('beacon')) * 0.5 : 28; }
    else { if (!G.foodWarn) say(`There are empty beds, but people want to see food first. Store at least ${want}.`); G.foodWarn = 1; G.arrive = 15; } } }
  if (G.stock.food > foodWanted(G.people.length + 3)) G.foodWarn = 0;
  const nt = nextTier(); if (nt && G.people.length >= nt.pop && !nt.missing.length) { G.tier++; cue('tier'); const un = Object.values(BP).filter(b => b.tier === G.tier).map(b => b.name.toLowerCase()); say(`Your ${TIERS[G.tier - 1].name.toLowerCase()} is now a ${nt.name.toLowerCase()}`, true); if (un.length) say(`New in the build book: ${un.slice(0, 5).join(', ')}${un.length > 5 ? ` and ${un.length - 5} more` : ''}`); }
}

// ---------- saving ----------
export function save() {
  larder(); return { v: 1, rules: 2, drank: G.drank, food: G.food, stock: G.stock, bench: G.bench, coins: G.coins, hour: +G.hour.toFixed(2), day: G.day, tier: G.tier, hungry: G.hungry, stats: G.stats, player: G.player, me: G.me, homeId: G.homeId, rested: G.rested, autoLet: G.autoLet, selfJobs: G.selfJobs, washed: G.washed, found: G.found, opened: G.opened, gems: G.gems, bag: G.bag, sites: G.sites, quests: G.quests, track: G.track, items: G.items.map(i => [i.r, +i.x.toFixed(1), +i.z.toFixed(1), +i.rot.toFixed(1)]),
    b: G.buildings.map(({ id, type, x, y, z, r, tint, n, loose, done, keep, let: open, rent, lv, goal, auto, hold, run }) => ({ id, type, x, y, z, r, tint, n, loose, done, keep, let: open, rent, lv, goal, auto, hold, run })), p: G.people.map(({ id, name, home, job, seed, x, z, carry, mood, wish, chat, ate, bites, hungry, off, xp, offer, said, bond }) => ({ id, name, home, job, seed, x, z, carry, mood, wish, chat, ate, bites, hungry, offer: offer || undefined, said, bond, off: off || undefined, xp: Object.fromEntries(Object.entries(xp).map(([k, n]) => [k, +n.toFixed(1)])) })),
    trees: W.trees.filter(t => t.state).map(t => [t.i, t.state === 1 ? 2 : t.state, t.state === 1 ? 300 : +t.t.toFixed(2), t.gone || 0]), rocks: W.rocks.map(r => r.left), bushes: W.bushes.map(b => b.full) };
}
export function load(s) {
  Object.assign(G, { bench: s.bench, coins: s.coins, hour: s.hour, day: s.day, tier: s.tier, hungry: s.hungry, stats: s.stats, player: s.player, me: s.me || { xp: {} }, homeId: s.homeId || 0, food: s.food || {}, drank: !!s.drank, rested: !!s.rested, autoLet: s.autoLet ?? (s.me ? -1 : 2), selfJobs: !!s.selfJobs, washed: !!s.washed, found: s.found || {}, opened: s.opened || {}, gems: s.gems || {}, bag: s.bag || { crystal: 0 }, sites: s.sites || {}, quests: s.quests || [], track: s.track || null }); for (const r of [...RES, 'water']) G.stock[r] = s.stock[r] || 0;
  for (const [i, state, t, gone] of s.trees) { Object.assign(W.trees[i], { state, t, gone }); drawTree(W.trees[i]); } s.rocks.forEach((n, i) => { if (W.rocks[i]) { W.rocks[i].left = n; drawRock(W.rocks[i]); } }); s.bushes.forEach((f, i) => { if (W.bushes[i]) { W.bushes[i].full = f; W.bushes[i].t = 60; drawBush(W.bushes[i]); } });
  const grow = []; if (!(s.rules > 1)) for (const b of s.b) modernise(b, grow);
  for (const b of s.b) if (BP[b.type]) place(b.type, b.x, b.z, b.r, { ...b, let: b.let ?? !!BP[b.type].cap }); /* homes from before renting are let */ spread(); for (const p of s.p) { if (p.carry) { addStock(p.carry.r, p.carry.n, p.carry.kind); p.carry = null; } addPerson({ id: p.home }, p.x, p.z, p); } for (const [r, x, z, rot] of s.items) dropItem(r, x, z, rot);
  for (const id of grow) { const b = G.buildings.find(b => b.id === id); if (b && !placeProblem('townhouse', b.x, b.z, b.r, b)) retype(b, 'townhouse'); }
}
// Before the second rules every building had 10 levels, and brick houses were narrow.
function modernise(b, grow) {
  if (!BP[b.type]) return; b.stale = true; b.loose = 0; if (b.type === 'townhouse') { b.type = 'rowhouse'; grow.push(b.id); }
  if (b.lv === undefined) { if (maxLevel(b.type) === 5) b.furn = Math.min(1, b.furn || 0); return; }
  if (b.goal > b.lv) { G.coins += levelCoins('cottage', b.goal); b.goal = b.lv; } // work in hand is called off and paid back
  if (maxLevel(b.type) === 5) b.lv = b.goal = Math.min(5, 1 + Math.ceil((b.lv - 1) / 2)); else b.goal = b.lv = Math.min(b.lv, maxLevel(b.type));
}
