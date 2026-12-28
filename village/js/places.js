// The old places round the valley: three ruins to mend, singing stones, a great oak, a wreck, and three caves in the hills.
import { T, M, mat4, merge, quality } from './gfx.js';
import { W, heightAt, dig, clearTrees, greatTree, roadZ, WATER, EDGE } from './world.js';
import { BP } from './blueprints.js';
import { G, pools, dims, toWorld, addRuin, ruins, restore, say, gain, campMoved, floorAt } from './sim.js';
import { sculpt, orb, blend, carve, only, push, rod, lumps, slab } from './sculpt.js';
import { P, at, kind, drawers, lamp, burst } from './scene.js';
import { play } from './audio.js';
import { clamp, lerp, smooth, rng, noise, fbm } from './util.js';

const TAU = Math.PI * 2;
// what each one is called, how near you must be to have found it, what people say of it, and what it turns out to be
export const PLACES = {
  castle: { name: 'The broken castle', r: 34, rumour: 'Four towers in the woods, they say, and nobody living who saw them whole.', text: 'Half its walls are down, and trees grow in the hall. It could stand again.' },
  beacon: { name: 'The old watchtower', r: 18, rumour: 'There used to be a light out there that travellers steered by.', text: 'The stairs are gone, but the bottom floor is sound.' },
  abbey: { name: 'The fallen abbey', r: 22, rumour: 'My gran heard singing from that way, on still nights.', text: 'The roof has fallen in and swallows nest in the walls.' },
  circle: { name: 'The singing stones', r: 14, rumour: 'Seven stones, all in a ring. Touch one and it hums, they say.', text: 'Seven stones that each hold a note, round a low one that remembers the tune.' },
  oak: { name: 'The great oak', r: 16, rumour: 'There’s a tree out there older than the road.', text: 'Four people could not join hands round it. Something is tucked between the roots.' },
  wreck: { name: 'The wrecked boat', r: 13, rumour: 'Something’s lying on the far side of the lake. I took it for a whale.', text: 'She went down with her mast up. The lake gave her back.' },
  glimmer: { name: 'Glimmer Cave', r: 0, cave: 1, rumour: 'A shepherd saw blue light in the hillside, and wouldn’t go back for his hat.', text: 'Blue crystal grows out of the walls. Your pick will bring it down.' },
  mine: { name: 'The old mine', r: 0, cave: 1, rumour: 'Folk dug for amber in the hills once. They left in a hurry.', text: 'The props still hold, mostly. There is amber left in the rock.' },
  hollow: { name: 'The Hollow Hill', r: 0, cave: 1, rumour: 'There’s a king asleep under that hill. Or a badger. Accounts differ.', text: 'Somebody was laid to rest here, long ago, with green lights for company.' },
};
const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
export const bearing = (x, z) => DIRS[Math.round((Math.atan2(x, z) / TAU + 1) * 8) % 8];
export const pos = {}; // where each place is
const NOTE = { castle: 'Under the coins, a list: “Mend the west wall. Mend the west wall. MEND THE WEST WALL.”', beacon: 'A watchman’s log: “Nothing. Nothing. Fog. Nothing. A very fine sunrise.”', abbey: 'Pressed in the lid is one dried flower, still blue.', circle: 'The stones hum on for a while, as if pleased.', oak: 'A child’s treasure: six buttons, a feather and somebody’s savings.', wreck: 'The captain’s purse, and a drawing of a very cross duck.', glimmer: 'A shepherd’s hat sits on top. He was right not to come back for it.', mine: 'Scratched inside the lid: “Gone to be a baker.”', hollow: 'The king’s spare change. He does not seem to mind.' };
const COINS = { castle: 80, beacon: 40, abbey: 50, circle: 70, oak: 30, wreck: 45, glimmer: 80, mine: 100, hollow: 120 };
export const chests = [];
const chest = (id, x, z, a, y) => chests.push({ id, x, z, a, y: y ?? heightAt(x, z), lid: G.opened[id] ? 1 : 0 });

// ---------- finding room for them ----------
const SITES = { castle: [32, 28, [[129, 75], [89, -107], [150, 54], [74, -129]]], abbey: [19, 13, [[0, 150], [109, 130], [-51, 140]]], beacon: [9, 9, [[-122, 44], [-65, -112], [-150, 54]]], circle: [18, 18, [[54, -95], [102, -122], [-110, -70]]], oak: [11, 11, [[-72, -58], [-90, -70], [60, 90]]] };
function level(x, z, w, d) { let lo = 99, hi = -99; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const h = heightAt(x + i * w / 6, z + j * d / 6); lo = Math.min(lo, h); hi = Math.max(hi, h); } return lo < WATER + 0.7 ? 99 : hi - lo; }
function free(x, z, w, d, slope) {
  if (Math.hypot(x, z) + Math.max(w, d) / 2 > 192 || Math.hypot(x, z) < 45 || x > -w && Math.abs(z - roadZ(Math.max(0, x))) < d / 2 + 9 || level(x, z, w, d) > slope) return false;
  if (W.keep.some(k => Math.abs(k.x - x) < k.w + w / 2 + 8 && Math.abs(k.z - z) < k.d + d / 2 + 8)) return false; return !G.buildings.some(b => { const [bw, bd] = dims(b.type, b.r); return Math.abs(b.x - x) < bw + w / 2 + 3 && Math.abs(b.z - z) < bd + d / 2 + 3; });
}
function find(id) {
  const [w, d, tries] = SITES[id], face = (x, z) => Math.abs(x) > Math.abs(z) ? x > 0 ? 3 : 1 : z > 0 ? 2 : 0, fits = (x, z, s) => { const r = face(x, z), [a, b] = r % 2 ? [d, w] : [w, d]; return free(x, z, a, b, s) && [Math.round(x), Math.round(z), r]; };
  for (const [x, z] of tries) { const f = fits(x, z, 3.8); if (f) return f; } for (const s of [3.8, 6]) for (let r = 90; r <= 175; r += 9) for (let i = 0; i < 30; i++) { const a = i * 0.2094 + r, f = fits(Math.sin(a) * r, Math.cos(a) * r, s); if (f) return f; } return null;
}

// ---------- caves ----------
// Each runs into the hillside along its own bearing. A path is [how far from camp, how far to the side, half its width].
const CAVES = [
  { id: 'glimmer', deg: 288, gem: [0x5fc8ff, 0x8f8cff, 0x7fe8ff], glow: 0x58b8ff, rock: [0.36, 0.4, 0.5], paths: [[[214, 0, 2.6], [227, 0, 2.3], [235, 4, 2.1], [243, 3, 3.7], [250, -4, 2.2], [258, -10, 5.4]], [[243, 3, 2.6], [249, 11, 2], [254, 15, 3.3]]], chest: [254.5, 16.3] },
  { id: 'mine', deg: 48, gem: [0xffb030, 0xffc850, 0xff9420], glow: 0xffa040, rock: [0.48, 0.4, 0.31], paths: [[[214, 0, 2.6], [227, 0, 2.3], [238, -1, 2.2], [247, -7, 2.3], [256, -8, 4.8]], [[238, -1, 2.2], [245, 7, 2.1], [250, 14, 3.2]]], chest: [258.5, -10] },
  { id: 'hollow', deg: 168, gem: [0x62e88a, 0x9cf0a0, 0x50d8b0], glow: 0x60e090, rock: [0.37, 0.41, 0.36], paths: [[[214, 0, 2.5], [227, 0, 2.1], [238, 2, 2.1], [248, 1, 2.2], [256, 1, 6]]], chest: [260, 1] },
];
export const gems = [];
const out3 = new T.Matrix4(), c3 = new T.Color();
const local = (k, x, z) => [x * k.s + z * k.c, x * k.c - z * k.s], world = (k, u, v) => [u * k.s + v * k.c, u * k.c - v * k.s];
function near(k, u, v) { // how far outside the nearest passage (negative inside), and where its middle is
  let q = 99, au = 0, av = 0, ar = 0; for (const path of k.paths) for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], du = b[0] - a[0], dv = b[1] - a[1], t = clamp(((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv), 0, 1), r = lerp(a[2], b[2], t), x = a[0] + du * t, y = a[1] + dv * t, d = Math.hypot(u - x, v - y) - r; if (d < q) { q = d; au = x; av = y; ar = r; } } return [q, au, av, ar];
}
function hollowOut(scene, k) {
  const a = k.deg * Math.PI / 180; k.s = Math.sin(a); k.c = Math.cos(a); const mouth = world(k, 223, 0); k.floor = heightAt(...mouth); pos[k.id] = { x: world(k, 226, 0)[0], z: world(k, 226, 0)[1] };
  // the hill as it was, from above, so the rock can follow it
  const U0 = 210, V0 = -34, S = 1.5, nu = 50, nv = 46, nat = new Float32Array(nu * nv); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) nat[i * nv + j] = heightAt(...world(k, U0 + i * S, V0 + j * S));
  const hill = (u, v) => { const x = clamp((u - U0) / S, 0, nu - 1.01), y = clamp((v - V0) / S, 0, nv - 1.01), i = x | 0, j = y | 0, f = x - i, g = y - j, n = i * nv + j; return (nat[n] * (1 - g) + nat[n + 1] * g) * (1 - f) + (nat[n + nv] * (1 - g) + nat[n + nv + 1] * g) * f; };
  const xs = [], zs = []; for (const path of k.paths) for (const [u, v, r] of path) for (const [e, f] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) { const [x, z] = world(k, u + e * (r + 5), v + f * (r + 5)); xs.push(x); zs.push(z); }
  const old = W.stony; W.stony = (x, z) => { const [u, v] = local(k, x, z); if (u < 218 || u > 275 || Math.abs(v) > 30) return old?.(x, z) || 0; const [q] = near(k, u, v); return Math.max(old?.(x, z) || 0, (1 - smooth(0, 2.6, q)) * smooth(218, 225, u)); };
  dig(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z, h) => { const [u, v] = local(k, x, z), [q] = near(k, u, v), w = smooth(215, 222, u); return q < lerp(1.2, 2.9, smooth(226, 233, u)) ? lerp(h, k.floor + (noise(x * 0.5, z * 0.5) - 0.5) * 0.22, w) : h; });
  clearTrees((x, z) => { const [u, v] = local(k, x, z); return u > 205 && u < 275 && Math.abs(v) < 34 && near(k, u, v)[0] < (u < 226 ? 4 : 6.5); });
  // the rock: the hillside a little raised, with a crag round the mouth, and the passages cut out of it
  const mid = k.floor + 1.1, tube = (x, y, z) => { const [q, , , r] = near(k, z + 226, x), e = r > 3 ? 0.92 : 0.86; return Math.hypot(q + r, (y - mid) * e) - r; };
  const crag = orb(0, k.floor + 0.6, 5, 6.6, 6, 5.4), knobs = lumps(0.55, 1.5), rough = lumps(1.3, 0.55), top = (x, z) => hill(z + 226, x) + lerp(lerp(0.45, -1.5, smooth(5.8, 10, near(k, z + 226, x)[0])), -1.7, 1 - smooth(1, 6, z));
  const f = (x, y, z) => { const g = (y - top(x, z)) * 0.62, o = Math.min(g, crag(x, y, z)) + knobs(x, y, z) * 0.6 * (1 - smooth(7, 13, z)), t = tube(x, y, z), roof = Math.max(t - 1.5, 3.5 - z); return Math.max(Math.min(o, roof), -t - rough(x, y, z)); };
  let lo = 0, hi = 0, far = 0; for (const path of k.paths) for (const [u, v, r] of path) { lo = Math.min(lo, v - r - 8); hi = Math.max(hi, v + r + 8); far = Math.max(far, u - 226 + r + 7); } let tall = 0; for (const h of nat) tall = Math.max(tall, h);
  const g = sculpt(f, [lo, k.floor - 1.3, -2.5], [hi, Math.min(tall + 2, k.floor + 34), far], quality.fine ? 0.82 : 1.25), ps = g.attributes.position, ns = g.attributes.normal, cols = new Float32Array(ps.count * 3);
  for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), ny = ns.getY(i), inn = 1 - smooth(0.2, 1.3, tube(x, y, z)), n = noise(x * 1.7 + y, z * 1.7 + y * 0.6), turf = smooth(5, 12, z), grass = smooth(lerp(0.62, 0.3, turf), lerp(0.85, 0.72, turf), ny) * (1 - inn), n3 = fbm((x + 226 * k.s) * 0.05, z * 0.05), s = 0.72 + n * 0.45, r = k.rock; cols[i * 3] = lerp(lerp(0.42, r[0], inn) * s, 0.25 + n3 * 0.16, grass); cols[i * 3 + 1] = lerp(lerp(0.4, r[1], inn) * s, 0.42 + n3 * 0.1, grass); cols[i * 3 + 2] = lerp(lerp(0.36, r[2], inn) * s, 0.12 + n3 * 0.05, grass); }
  g.setAttribute('color', new T.BufferAttribute(cols, 3)); const m = new T.Mesh(g, rockMat ??= new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.position.set(226 * k.s, 0, 226 * k.c); m.rotation.y = a; m.castShadow = m.receiveShadow = true; scene.add(m); k.mesh = m;
  // crystals along the walls, and stone teeth above and below
  const r = rng(k.deg); let n = 0; for (const path of k.paths) { const [cu, cv, R] = path.at(-1), [pu, pv] = path.at(-2), back = Math.atan2(pv - cv, pu - cu); for (let i = 0; i < 3; i++) { const t = back + 1.1 + i * 2.05 + r() * 0.3, u = cu + Math.cos(t) * (R - 0.45), v = cv + Math.sin(t) * (R - 0.45); if (Math.hypot(u - k.chest[0], v - k.chest[1]) < 1.7) continue; const [x, z] = world(k, u, v), [mx, mz] = world(k, cu, cv); gems.push({ id: `${k.id}${n}`, k, x, z, y: k.floor + 0.1 + r() * 0.5, a: Math.atan2(mx - x, mz - z), hp: 3, c: k.gem[n % 3], s: 1 + r() * 0.5 }); n++; } } for (let t = 0; t < 200 && n < 13; t++) { const path = k.paths[r() * k.paths.length | 0], i = 2 + (r() * (path.length - 2) | 0), a = path[i - 1], b = path[i], e = r(), R = lerp(a[2], b[2], e), side = r() < 0.5 ? -1 : 1, du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), u = lerp(a[0], b[0], e) - dv / l * side * (R - 0.35), v = lerp(a[1], b[1], e) + du / l * side * (R - 0.35); if (u < 233 || near(k, u, v)[0] < -0.75 || k.chest && Math.hypot(u - k.chest[0], v - k.chest[1]) < 1.8) continue; const [x, z] = world(k, u, v); if (gems.some(g => Math.hypot(g.x - x, g.z - z) < 1.5)) continue;
    const [ax, az] = world(k, u + dv / l * side, v - du / l * side); gems.push({ id: `${k.id}${n}`, k, x, z, y: k.floor + 0.15 + r() * 0.7, a: Math.atan2(ax - x, az - z), hp: 3, c: k.gem[n % 3], s: 0.8 + r() * 0.5 }); n++; }
  for (let i = 0; i < 46; i++) { const path = k.paths[r() * k.paths.length | 0], j = 1 + (r() * (path.length - 1) | 0), a = path[j - 1], b = path[j], e = r(), R = lerp(a[2], b[2], e), off = (r() * 2 - 1) * R * 0.92, u = lerp(a[0], b[0], e) + (r() - 0.5), v = lerp(a[1], b[1], e) + off; if (u < 231) continue; const up = r() < 0.72, [q, , , rr] = near(k, u, v), d = q + rr; if (d > rr * 0.95 || !up && (Math.abs(q) > 0.9 || q > -0.1)) continue; const roofY = mid + Math.sqrt(Math.max(0.05, rr * rr - d * d)) / (rr > 3 ? 0.92 : 0.86), len = (up ? 0.35 + r() * 0.5 : 0.3 + r() * 0.4) * Math.min(2.2, rr * 0.55), [x, z] = world(k, u, v); teeth.push([x, up ? roofY - len / 2 + 0.3 : k.floor + len / 2 - 0.08, z, up ? Math.PI : 0, r() * 6, len * 0.26 + 0.09, len, k.rock]); }
  const [cx, cz] = world(k, ...k.chest), [bx, bz] = world(k, near(k, ...k.chest)[1] - 1, near(k, ...k.chest)[2]); chest(k.id, cx, cz, Math.atan2(bx - cx, bz - cz), k.floor);
}
let rockMat; const teeth = [];
export function caveAt(x, z) { for (const k of CAVES) { const [u, v] = local(k, x, z); if (u > 205 && u < 280 && Math.abs(v) < 36) return { k, u, v }; } return null; }
let within = null; // the cave you are in
export const inCave = () => within;
export function confine(o, was) { // keeps you inside the passages, and out of the solid rock; says whether you may be past the edge of the valley
  const h = caveAt(o.x, o.z); if (!h) { within = null; return false; } const { k, u, v } = h; let [q, au, av] = near(k, u, v), nu = u, nv = v;
  if (within === k) { if (u < 226) within = null; else for (let i = 0; i < 3 && q > -0.55; i++) { const l = Math.hypot(nu - au, nv - av) || 1, s = q + 0.56; nu -= (nu - au) / l * s; nv -= (nv - av) / l * s; [q, au, av] = near(k, nu, nv); } }
  else if (u > 226) { const w = local(k, was.x, was.z); if (q < 0.1 && w[0] < 227.5) { within = k; return confine(o, was); } const b = lerp(0.5, 6.2, smooth(226, 234, u)); if (q < b) { const l = Math.hypot(u - au, v - av) || 1; nu += (u - au) / l * (b - q); nv += (v - av) / l * (b - q); if (nu > u) { nu = Math.min(nu, 226 + (u - 226) * 0.98); } } }
  if (nu !== u || nv !== v) [o.x, o.z] = world(k, nu, nv); return within === k;
}
export function depth(x, z) { if (!within) return 0; return smooth(227, 239, local(within, x, z)[0]); }

// ---------- the stones, the oak and the wreck ----------
const stones = { at: null, list: [], tune: [], step: 0, queue: [], glow: Array(8).fill(0) }, bits = {}; // bits: rubble and ivy on a ruin, cleared when the work starts
const fix = (k, x, y, z, rx, ry, rz, sx, sy, sz, c = 0xffffff) => [k, pools[k].add(mat4(out3, x, y, z, rx, ry, rz, sx, sy, sz), c3.setHex(c))];
const block = (x, z, r, lo) => G.cols.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r });
function setStones([x, z]) {
  pos.circle = { x, z }; stones.at = { x, z, y: heightAt(x, z) }; for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + 0.3, sx = x + Math.sin(a) * 5.6, sz = z + Math.cos(a) * 5.6, y = heightAt(sx, sz), h = 3.2 - i * 0.22 + (i % 2) * 0.3; fix('rock', sx, y + h * 0.42, sz, (i % 3 - 1) * 0.05, a, (i % 2 - 0.5) * 0.09, 1.35, h, 0.85, 0xb4b0a4); stones.list.push({ x: sx, z: sz, y, h, a }); block(sx, sz, 0.55); }
  fix('rock', x, stones.at.y + 0.3, z, 0, 0.4, 0, 1.9, 0.9, 1.5, 0xb4b0a4); block(x, z, 0.7); const r = rng((G.nextId * 31 + G.day) | 0); for (let i = 0; i < 5; i++) { let n; do n = r() * 7 | 0; while (n === stones.tune[i - 1]); stones.tune.push(n); } if (G.opened.tune) showChest();
}
const showChest = () => { if (!chests.some(c => c.id === 'circle')) { const { x, z } = stones.at; chest('circle', x + 1.9, z + 1.3, 0.9); } };
const ring = i => { play('stone' + i, 0.9); stones.glow[i] = 1.2; const s = stones.list[i]; burst(s.x - Math.sin(s.a) * 0.6, s.y + 1.5, s.z - Math.cos(s.a) * 0.6, 5, 0x9fe0ff, 1.2, 0.05); };
function touchStone(i) {
  ring(i); if (G.opened.tune) return ''; if (!stones.heard) return 'It hums. The low stone in the middle seems to be waiting.'; if (i !== stones.tune[stones.step]) { stones.step = i === stones.tune[0] ? 1 : 0; if (!stones.step) { play('no', 0.7); return 'The hum dies away. Listen to the low stone again.'; } return ''; }
  if (++stones.step < 5) return ''; G.opened.tune = 1; stones.step = 0; stones.queue = [0, 1, 2, 3, 4, 5, 6].map(n => ({ n, t: 0.7 + n * 0.13 })); showChest(); play('find'); G.stats.tune = 1; return 'The ring sings back. Something has come up out of the grass.';
}
function setOak(scene, [x, z]) { pos.oak = { x, z }; greatTree(scene, x, z, 4.3); block(x, z, 1.3); const y = heightAt(x, z); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 3.6 + (i % 3) * 1.4; fix('ball', x + Math.sin(a) * d, heightAt(x + Math.sin(a) * d, z + Math.cos(a) * d) + 0.06, z + Math.cos(a) * d, 0, 0, 0, 0.16, 0.12, 0.16, [0xd84a34, 0xe8d8b0, 0xc88a50][i % 3]); } fix('bark', x + 5.4, y + 0.24, z + 1.2, 0, 0.9, 0, 2.2, 0.44, 0.44); chest('oak', x + 2.2, z + 1.5, 0.97); }
function setWreck(scene) {
  let x = -62, z = 48; const s = -0.93, c = 0.36; while (heightAt(x, z) < WATER + 0.25) { x += s * 0.5; z += c * 0.5; } pos.wreck = { x, z }; const y = heightAt(x, z);
  const hull = only(0.03, carve(0.03, orb(0, 1.1, 0, 1.35, 1.25, 3.5), orb(0, 1.25, 0, 1.2, 1.15, 3.3), orb(1.35, 0.7, 0.9, 0.7, 0.55, 0.75), orb(-1.2, 0.95, -1.5, 0.5, 0.6, 0.5)), slab(0, 0.45, 0, 4, 1.3, 9)), g = sculpt(push(hull, (x, y) => Math.sin(y * 26) * 0.012), [-1.5, -0.25, -3.6], [1.5, 1.2, 3.6], quality.fine ? 0.09 : 0.15);
  const m = new T.Mesh(merge([[g, (x, y, z) => { const k = 0.8 + noise(z * 3, y * 9) * 0.4; return [0.36 * k, 0.25 * k, 0.16 * k]; }]]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide })); m.position.set(x, y - 0.1, z); m.rotation.set(0.1, 0.7, 0.34, 'YXZ'); m.castShadow = m.receiveShadow = true; scene.add(m);
  fix('bark', x + 0.7, y + 1.5, z - 0.2, 0, 0.6, 1.1, 4.4, 0.15, 0.15, 0xa08a70); fix('cloth', x + 1.55, y + 1.6, z - 0.7, 0.4, 0.6, 0.5, 1.5, 1.1, 0.03, 0xe4dcc4); for (let i = 0; i < 5; i++) fix('plank', x + Math.sin(i * 2) * 2.6, heightAt(x + Math.sin(i * 2) * 2.6, z + Math.cos(i * 2) * 2.6) + 0.04, z + Math.cos(i * 2) * 2.6, 0.05, i, 0, 0.22, 0.05, 1.5, 0x9a8468); fix('barrel', x - 1.9, y + 0.3, z + 1.7, 1.4, 0.4, 0, 0.6, 0.8, 0.6, 0x9a7048);
  G.cols.push({ x0: x - 1.6, x1: x + 1.6, z0: z - 1.8, z1: z + 1.8 }); let cx = x, cz = z; while (heightAt(cx, cz) < WATER + 0.7) { cx += s * 0.4; cz += c * 0.4; } chest('wreck', cx + s * 2.4, cz + c * 2.4, Math.atan2(-s, -c));
}
function setRuin(type, [x, z, r]) {
  const [w, d] = dims(type, r); clearTrees((a, b) => Math.abs(a - x) < w + 3 && Math.abs(b - z) < d + 3); const b = addRuin(type, x, z, r); pos[type] = { x, z }; W.keep.push({ x, z, w: w + 1, d: d + 1, name: PLACES[type].name, type });
  const n = rng(x * 7 + z), l = bits[type] = []; const [bw, bd] = [BP[type].w / 2, BP[type].d / 2]; for (let i = 0; i < (type === 'castle' ? 46 : 18); i++) { const out = n() < 0.55, u = (n() * 2 - 1) * (bw + 1), v = out ? (n() < 0.5 ? -1 : 1) * (bd - 0.4 + n() * 1.8) : (n() * 2 - 1) * bd, [px, pz] = toWorld(b, u, v), s = 0.35 + n() * 0.75, y = heightAt(px, pz); if (Math.abs(u) < 2 && v > 0) continue; if (i % 3 === 2) l.push(fix('bush', px, y + 0.3 * s, pz, 0, n() * 6, 0, s * 1.5, s * 1.1, s * 1.5, [0x5f8a34, 0x4c7a30, 0x7a9a40][i % 9 / 3 | 0])); else l.push(fix(i % 3 ? 'rock' : 'stone', px, y + s * 0.2, pz, n(), n() * 6, n() * 0.5, s * 1.1, s * 0.75, s * 0.8, 0xd0cabc)); }
  const ivy = type === 'castle' ? [[-15.2, 1.5, -10], [-9, 2.2, -11.2], [12.6, 1.2, -11], [-12.9, 2.4, 3], [6.3, 2.5, -8.7]] : [[-bw + 0.2, 1.4, -bd + 1], [bw - 0.6, 1, -bd + 0.6]]; for (const [u, y, v] of ivy) for (let i = 0; i < 6; i++) { const [px, pz] = toWorld(b, u + (n() - 0.5) * 1.6, v + (n() - 0.5) * 0.6); l.push(fix('bush', px, b.y + y * (0.3 + n()), pz, 0, n() * 6, 0, 0.9, 0.8, 0.9, 0x4f7a2e)); }
  return b;
}
const CHEST_AT = { castle: [-4.2, -8], abbey: [6.2, -2.4], beacon: [-1.7, -1.6] };
export function mend(b) { if (!restore(b)) return false; for (const [k, i] of bits[b.type] || []) pools[k].remove(i); bits[b.type] = null; W.keep = W.keep.filter(k => k.type !== b.type); play('quest'); return true; }

export function initPlaces(scene) { // after the save is in, so that nothing of yours is in the way
  const gem = []; for (const [x, z, h, w, l] of [[0, 0, 0.75, 0.15, 0], [0.16, 0.05, 0.5, 0.11, 0.35], [-0.15, 0.08, 0.55, 0.12, -0.4], [0.02, 0.17, 0.42, 0.1, 0.1]]) gem.push([new T.ConeGeometry(w * 0.7, h * 0.28, 6).translate(0, h * 0.94, 0).rotateZ(-l).translate(x, 0, z), (a, b, c) => { const k = 1.1 + Math.sin(a * 40 + c * 30) * 0.3; return [k, k, k]; }], [new T.CylinderGeometry(w * 0.7, w, h * 0.8, 6).translate(0, h * 0.4, 0).rotateZ(-l).translate(x, 0, z), (a, b, c) => { const k = 0.45 + b * 0.9 + Math.sin(a * 40 + c * 30) * 0.12; return [k, k, k]; }]);
  kind(scene, 'gem', merge(gem.map(([g, c]) => [g.toNonIndexed(), c])), new T.MeshBasicMaterial({ vertexColors: true }), 90, false); kind(scene, 'spark', new T.IcosahedronGeometry(0.5, 1), new T.MeshBasicMaterial(), 200, false); kind(scene, 'lid', new T.CylinderGeometry(0.5, 0.5, 1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), new T.MeshStandardMaterial({ map: M.plank.map, roughness: 0.9 }), 12);
  for (const k of CAVES) hollowOut(scene, k); { const g = new T.ConeGeometry(0.5, 1, 7, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (noise(p.getX(i) * 7 + 3, p.getY(i) * 5 + p.getZ(i) * 4) - 0.5) * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.9 }), teeth.length); teeth.forEach(([x, y, z, rx, ry, w, h, c], i) => { m.setMatrixAt(i, mat4(out3, x, y, z, rx, ry, 0, w, h, w)); m.setColorAt(i, c3.setRGB(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9)); }); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); }
  dressMine(CAVES[1]); dressHollow(CAVES[2]); setWreck(scene);
  for (const id of ['castle', 'abbey', 'beacon', 'circle', 'oak']) {
    const mine = BP[id] && G.buildings.find(b => b.type === id), s = mine ? [mine.x, mine.z, mine.r] : G.sites[id] || find(id); if (!s) continue; G.sites[id] = s; if (mine) { pos[id] = { x: s[0], z: s[1] }; } else if (BP[id]) setRuin(id, s); else { const w = SITES[id][0] / 2; clearTrees((x, z) => Math.hypot(x - s[0], z - s[1]) < w + 2); W.keep.push({ x: s[0], z: s[1], w, d: w, name: PLACES[id].name }); id === 'oak' ? setOak(scene, s) : setStones(s); }
    if (CHEST_AT[id]) { const b = mine || ruins.at(-1), [x, z] = toWorld(b, ...CHEST_AT[id]); chest(id, x, z, b.r * Math.PI / 2, b.y + (mine ? 0.2 : 0)); chests.at(-1).in = id; }
  } campMoved(); drawers.push(draw); { const h = caveAt(G.player.x, G.player.z); if (h && h.u > 226 && near(h.k, h.u, h.v)[0] < 0.1) { within = h.k; W.cave = depth(G.player.x, G.player.z); } }
}
function dressMine(k) { // props, a rail and a cart left where it stood
  const a = k.deg * Math.PI / 180; const go = (u, v, y, kindOf, ry, rz, sx, sy, sz, c) => { const [x, z] = world(k, u, v); fix(kindOf, x, k.floor + y, z, 0, a + ry, rz, sx, sy, sz, c); }, p = k.paths[0];
  for (const u of [229, 233.5, 238, 242.5, 247]) { let v = 0, r = 2.1; for (let i = 1; i < p.length; i++) if (u >= p[i - 1][0] && u <= p[i][0]) { const t = (u - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); v = lerp(p[i - 1][1], p[i][1], t); r = lerp(p[i - 1][2], p[i][2], t); } for (const s of [-1, 1]) go(u, v + s * (r - 0.35), 1.2, 'bark', 0, Math.PI / 2, 2.5, 0.22, 0.22, 0xa89078); go(u, v, 2.5, 'bark', 0, 0, r * 2, 0.24, 0.24, 0xa89078); if (u < 247) for (let i = 0; i < 5; i++) { go(u + i * 0.9, v + (u > 238 ? -i * 0.55 : 0), 0.05, 'plank', 0, 0, 1.1, 0.06, 0.2, 0x8a7458); } }
  go(253.6, -6, 0.62, 'crate', 0.4, 0, 1, 0.8, 1.4, 0x9a8a70); for (const [x, z] of [[-0.4, -0.45], [0.4, -0.45], [-0.4, 0.45], [0.4, 0.45]]) go(253.6 + z, -6 + x, 0.2, 'cyl', 0.4, Math.PI / 2, 0.36, 0.1, 0.36, 0x4a4f55); for (let i = 0; i < 6; i++) go(253.4 + (i % 3) * 0.3, -6.2 + (i % 2) * 0.4, 1.08, 'rock', i, 0.4, 0.4, 0.34, 0.4, i % 3 ? 0xb0a898 : 0xffc060);
  go(256, -11.2, 0.42, 'barrel', 0, 0, 0.6, 0.84, 0.6, 0x9a7048); go(255.2, -11.4, 0.42, 'barrel', 0, 0, 0.6, 0.84, 0.6, 0x9a7048); go(249.6, 12.6, 0.35, 'crate', 0.5, 0, 0.7, 0.7, 0.7, 0xb09068);
}
function dressHollow(k) { // a ring of pillars round a stone bed
  const a = k.deg * Math.PI / 180, go = (u, v, y, kindOf, ry, sx, sy, sz, c, rz = 0) => { const [x, z] = world(k, u, v); fix(kindOf, x, k.floor + y, z, 0, a + ry, rz, sx, sy, sz, c); }; for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + 0.39, u = 256 + Math.cos(t) * 4.4, v = 1 + Math.sin(t) * 4.4; go(u, v, 1.25, 'stone', t, 0.6, 2.5, 0.6, 0xc8d0c0); go(u, v, 2.6, 'stone', t, 0.85, 0.25, 0.85, 0xc8d0c0); }
  go(256.4, 1, 0.4, 'stone', 0, 1.5, 0.8, 2.6, 0xd0d8c8); go(256.4, 1, 0.86, 'stone', 0, 1.7, 0.14, 2.8, 0xe0e8d8); go(256.9, 1, 1.05, 'cyl', 0, 0.36, 0.05, 0.36, 0xd8a838); for (let i = 0; i < 6; i++) go(256.9 + Math.cos(i * 1.047) * 0.17, 1 + Math.sin(i * 1.047) * 0.17, 1.14, 'cap', 0, 0.07, 0.16, 0.07, 0xd8a838);
  const r = rng(5); for (let i = 0; i < 34; i++) { const t = r() * TAU, d = 4.6 + r() * 0.9, u = 256 + Math.cos(t) * d, v = 1 + Math.sin(t) * d; if (near(k, u, v)[0] > -0.15) continue; const [x, z] = world(k, u, v), h = 0.1 + r() * 0.22; caps.push([x, k.floor, z, h]); }
}
const caps = [];
export function spotIn(id) { // somewhere in a place that a lost thing could be
  const k = CAVES.find(k => k.id === id), r = Math.random; if (k) { const p = k.paths[r() * k.paths.length | 0], [u, v, w] = p.at(-1), [x, z] = world(k, u + (r() - 0.7) * w * 0.8, v + (r() - 0.5) * w); return { x, z, y: k.floor }; } const s = pos[id]; if (!s) return null;
  if (BP[id]) { const b = ruins.find(b => b.type === id) || G.buildings.find(b => b.type === id), c = { castle: [[6, 4], [-6, 5], [7.4, -1], [-7, 1]], abbey: [[-1.6, 0], [3, 2.4], [5, -1]], beacon: [[1.4, 1.2], [0.8, -1.4]] }[id], [x, z] = toWorld(b, ...c[r() * c.length | 0]); return { x, z }; }
  const a = r() * 6.3, d = { circle: 3.4, oak: 4, wreck: 0 }[id]; if (id === 'wreck') { const c = chests.find(c => c.id === 'wreck'); return { x: c.x + r() * 2 - 1, z: c.z + 1.6 }; } return { x: s.x + Math.sin(a) * d, z: s.z + Math.cos(a) * d };
}

// ---------- looking, using and striking ----------
export const lost = []; // things people have asked you to find: {q, x, z, y, c}
export function targets(eye, aim, U, H) {
  const by = (o, r) => Math.abs(o.x - eye.x) < r && Math.abs(o.z - eye.z) < r;
  for (const c of chests) if (!G.opened[c.id] && by(c, 3.4)) U(aim(c.x, c.y + 0.4, c.z, 3.3, 1), { k: 'chest', c }); for (const g of gems) if (!gone(g) && by(g, 3.4)) H(aim(g.x, g.y + 0.35, g.z, 3.3, 0.95), { k: 'gem', g });
  for (const l of lost) if (by(l, 3.4)) U(aim(l.x, (l.y ?? floorAt(l.x, l.z, eye.y)) + 0.3, l.z, 3.4, 1.1), { k: 'lost', l }); for (const b of ruins) { const [x, z] = toWorld(b, 3.2, BP[b.type].d / 2 + 1.6); U(aim(x, b.y + 1.1, z, 3.8, 1.2), { k: 'ruin', b }); }
  if (stones.at && by(stones.at, 9)) { U(aim(stones.at.x, stones.at.y + 0.6, stones.at.z, 3.2, 0.9), { k: 'tune' }); stones.list.forEach((s, i) => U(aim(s.x, s.y + 1.4, s.z, 3.3, 0.9), { k: 'stone', i })); }
}
export function word(u) { return u.k === 'chest' ? 'Open the chest' : u.k === 'lost' ? `Pick up ${u.l.name}` : u.k === 'ruin' ? `Read the sign at ${PLACES[u.b.type].name.toLowerCase()}` : u.k === 'tune' ? G.opened.tune ? 'Hear the tune again' : 'Listen to the low stone' : u.k === 'stone' ? 'Touch the stone' : ''; }
export function act(u) { // says something back if there is something to say
  if (u.k === 'chest') { const c = u.c, n = COINS[c.id]; G.opened[c.id] = 1; G.coins += n; G.stats.chests = (G.stats.chests || 0) + 1; play('chest'); burst(c.x, c.y + 0.7, c.z, 22, [0xffd54a, 0xfff0b0], 2.6, 0.05); say(`${n} coins`, true); return NOTE[c.id]; }
  if (u.k === 'tune') { stones.heard = true; stones.step = 0; stones.queue = stones.tune.map((n, i) => ({ n, t: 0.2 + i * 0.75 })); return G.opened.tune ? '' : 'Five notes. Watch which stones light up, then touch them in the same order.'; } if (u.k === 'stone') return stones.queue.length ? '' : touchStone(u.i);
}
const gone = g => G.gems[g.id] > G.day;
export function hitGem(g, power) { // three good blows bring one down, and it takes three days to grow back
  play('clink', 0.8); play('gem', 0.5); burst(g.x, g.y + 0.4, g.z, 6, [g.c, 0xffffff], 2, 0.05); if ((g.hp -= power) > 0) return; g.hp = 3; G.gems[g.id] = G.day + 3; G.bag.crystal++; G.stats.crystals = (G.stats.crystals || 0) + 1; play('gem', 1); burst(g.x, g.y + 0.4, g.z, 18, [g.c, 0xffffff], 3, 0.07); gain('mining', 4); say(G.stats.crystals === 1 ? 'A crystal. It goes in your pocket. The journal says what it is worth.' : `${G.bag.crystal} crystal${G.bag.crystal === 1 ? '' : 's'} in your pocket`);
}
export const CRYSTAL = 12; export function sellCrystals() { const n = G.bag.crystal; if (!n) return 0; G.bag.crystal = 0; G.coins += n * CRYSTAL; gain('trading', n); play('coin'); return n * CRYSTAL; }

// ---------- as time goes by ----------
let dripT = 2;
export function stepPlaces(dt, me) { // me: where you are
  const want = depth(me.x, me.z); W.cave += (want - W.cave) * Math.min(1, dt * 4); if (W.cave < 0.002 && !want) W.cave = 0;
  for (const id in pos) if (!G.found[id]) { const p = PLACES[id]; if (p.cave ? within?.id === id && want > 0.02 : Math.hypot(me.x - pos[id].x, me.z - pos[id].z) < p.r) { G.found[id] = G.day; play('find'); say(p.name, true); say(p.text); gain('athletics', 6); } }
  for (const q of stones.queue) if ((q.t -= dt) <= 0) ring(q.n); stones.queue = stones.queue.filter(q => q.t > 0); stones.glow = stones.glow.map(v => Math.max(0, v - dt));
  for (const c of chests) if (G.opened[c.id] && c.lid < 1) c.lid = Math.min(1, c.lid + dt * 1.6);
  if (within && (dripT -= dt) < 0) { dripT = 0.7 + Math.random() * 3.5; play('drip', 0.3 + Math.random() * 0.5, Math.random() * 1.6 - 0.8); if (Math.random() < 0.05) play('moan', 0.5); if (Math.random() < 0.08) play('rubble', 0.25, Math.random() - 0.5); }
}
function draw(dt, time, eye) {
  const close = (o, r) => Math.abs(o.x - eye.x) < r && Math.abs(o.z - eye.z) < r;
  for (const c of chests) { if (!close(c, 60) || c.in && G.opened[c.id] && G.buildings.some(b => b.type === c.in)) continue; at(c.x, c.y, c.z, c.a); P('plank', 0, 0.24, 0, 0, 0, 0, 0.86, 0.46, 0.52, 0xa06a3c); for (const s of [-0.3, 0.3]) P('metal', s, 0.25, 0, 0, 0, 0, 0.07, 0.49, 0.55, 0x6a6250); P('metal', 0, 0.4, 0.27, 0, 0, 0, 0.13, 0.15, 0.03, 0xe0b040); const k = c.lid * c.lid * (3 - 2 * c.lid), y = 0.47 + Math.sin(k * 1.9) * 0.05; P('lid', 0, y + k * 0.18, -0.26 * k - 0.0, -k * 1.7 - Math.PI / 2 * 0 , 0, 0, 0.88, 0.5, 0.54, 0xa06a3c); if (c.lid > 0.5) for (let i = 0; i < 5; i++) P('ball', -0.24 + i * 0.12, 0.46, (i % 2) * 0.12 - 0.05, 0, 0, 0, 0.12, 0.05, 0.12, 0xf0c040); }
  for (const g of gems) if (!gone(g) && close(g, 70)) { at(g.x, g.y - 0.1, g.z, g.a); const s = g.s * (0.75 + g.hp * 0.12); for (const [x, y, k, t] of [[0, 0, 1, 0.35], [0.3, 0.05, 0.62, 0.6], [-0.26, 0.2, 0.55, 0.9]]) P('gem', x * s, y, -0.15, t, x * 3, -x, k * s, k * s * 1.1, k * s, g.c); }
  for (const [x, y, z, h] of caps) if (close({ x, z }, 50)) { at(x, y, z, h * 40); P('spark', 0, h, 0, 0, 0, 0, h * 0.8, h * 0.45, h * 0.8, 0x7af0a0); P('limb', 0, h * 0.45, 0, 0, 0, 0, h * 0.16, h * 0.45, h * 0.16, 0xd8e8d0); }
  if (stones.at && close(stones.at, 60)) { stones.list.forEach((s, i) => { const g = stones.glow[i]; at(s.x, s.y, s.z, s.a + Math.PI); const k = 0.16 + g * 0.35; for (let j = 0; j < 3; j++) P(g ? 'spark' : 'chip', 0, s.h * 0.36 + j * 0.24, 0.46, 0, 0, 0.785 + j, 0.09 + g * 0.05, 0.09 + g * 0.05, 0.05, g ? 0xa8ecff : 0x6a7c88); }); const s = stones.at; at(s.x, s.y, s.z, 0.4); const g = Math.max(...stones.glow); P(g ? 'spark' : 'chip', 0, 0.76, 0, 0, time * (g ? 2 : 0), 0, 0.2, 0.05, 0.2, g ? 0xa8ecff : 0x6a7c88); }
  for (const b of ruins) if (close(b, 90)) { const [x, z] = toWorld(b, 3.2, BP[b.type].d / 2 + 1.6); at(x, heightAt(x, z), z, b.r * Math.PI / 2); P('bark', 0, 0.75, 0, 0, 0, Math.PI / 2, 1.5, 0.11, 0.11); P('plank', 0, 1.25, 0.07, 0, 0, -0.04, 1.05, 0.52, 0.05, 0xd8a868); for (let i = 0; i < 3; i++) P('plank', -0.05 + i * 0.03, 1.38 - i * 0.13, 0.1, 0, 0, -0.04, 0.7 - i * 0.12, 0.035, 0.02, 0x4a3422); }
  for (const l of lost) if (close(l, 60)) { const y = l.y ?? floorAt(l.x, l.z, eye.y); at(l.x, y + 0.24 + Math.sin(time * 2) * 0.05, l.z, time); P(l.shape || 'sack', 0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.3, l.c); for (let i = 0; i < 3; i++) P('spark', Math.sin(time * 1.6 + i * 2.1) * 0.32, 0.1 + ((time * 0.4 + i / 3) % 1) * 0.6, Math.cos(time * 1.6 + i * 2.1) * 0.32, 0, 0, 0, 0.035, 0.035, 0.035, 0xffe48a); }
  if (W.cave > 0.01) { const k = within || CAVES.reduce((a, b) => Math.hypot(pos[a.id].x - eye.x, pos[a.id].z - eye.z) < Math.hypot(pos[b.id].x - eye.x, pos[b.id].z - eye.z) ? a : b), near4 = gems.filter(g => g.k === k && !gone(g)).sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z)); lamp(0, eye.x, eye.y + 0.25, eye.z, 0xffc080, W.cave * (9 + Math.sin(time * 9) * 0.5)); for (let i = 1; i < 5; i++) { const g = near4[(i - 1) * 2]; if (g) lamp(i, g.x + Math.sin(g.a) * 0.7, g.y + 0.9, g.z + Math.cos(g.a) * 0.7, k.glow, W.cave * (8 + Math.sin(time * 1.3 + i) * 1.5)); else if (k.id === 'hollow') { const [x, z] = world(k, 256, 1); lamp(i, x, k.floor + 2.6, z, k.glow, i === 1 ? W.cave * 9 : 0); } } }
}
