// Every building is a list of stages; a stage has parts (one wall, one roof side);
// a part has pieces; one piece uses one log, plank, stone or brick, put on by hand.
// A box is [material, length, height, depth, x, y, z, rx, ry, rz, colour]. +z is the front.
import { Q, TINT, box, post, pc, part, stage } from './parts.js';
import { BLOCK_BEDS, bedPieces, cotPieces, levelStages, rowhouse, MANSION } from './levels.js';
export { TINT };

// One row of a wall with the door and window holes left out.
function segments(len, y, holes) {
  let s = [[-len / 2, len / 2]];
  for (const [a, b, y0, y1] of holes) {
    if (y < y0 || y > y1) continue;
    s = s.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([m, n]) => n - m > 0.02)));
  }
  return s;
}
function onSide(side, W, D, u, off = 0) { // u runs along the wall
  if (side === 'front') return { x: u, z: D / 2 + off, ry: 0 };
  if (side === 'back') return { x: -u, z: -D / 2 - off, ry: 0 };
  if (side === 'left') return { x: -W / 2 - off, z: u, ry: Q };
  return { x: W / 2 + off, z: -u, ry: Q };
}
const ROUGH = [0xb8a68c, 0x9c8f7c, 0xc8b08c, 0xa89880]; // old, mismatched boards
function wall(o, side, y0, h, holes, res, mat, thick, col) {
  const len = side === 'front' || side === 'back' ? o.w : o.d;
  const rows = Math.round(h / o.row), rh = h / rows, pieces = [];
  for (let i = 0; i < rows; i++) {
    const y = y0 + (i + 0.5) * rh;
    pieces.push(pc(res, ...segments(len, y - y0, holes).map(([a, b]) => {
      const p = onSide(side, o.w, o.d, (a + b) / 2);
      return box(mat, b - a + (mat === 'plank' ? 0.04 : thick), rh - (mat === 'plank' ? 0.015 : 0), thick, p.x, y, p.z, { ry: p.ry, rz: o.rough ? ((i * 7 + len * 3) % 5 - 2) * 0.004 : 0, c: o.wallTint ? TINT : o.rough ? ROUGH[(i * 3 + pieces.length + side.length) % 4] : 0 });
    })));
  }
  const cols = [];
  for (const [a, b] of segments(len, 1, holes.filter(k => k[2] < 0.1))) {
    const p = onSide(side, o.w, o.d, (a + b) / 2), L = (b - a) / 2, t = 0.14;
    cols.push([...(p.ry ? [p.x - t, p.x + t, p.z - L, p.z + L] : [p.x - L, p.x + L, p.z - t, p.z + t]), ...(col ? [] : [y0, y0 + h])]);
  }
  return part(pieces, cols);
}
function roof(w, d, y, rise, rows, res, mat, over = 0.45, z0 = 0) {
  const a = Math.atan2(rise, d / 2), slope = (d / 2) / Math.cos(a) + over, rl = slope / rows;
  return [1, -1].map(s => part(Array.from({ length: rows }, (_, i) => {
    const t = slope - (i + 0.5) * rl; // from the eave up to the ridge
    return pc(res, box(mat, w + over * 1.6, 0.07, rl + 0.09, 0, y + rise - Math.sin(a) * t + 0.09, z0 + s * Math.cos(a) * t, { rx: s * (a - 0.05) }), ...(i ? [] : [-1, 1].map(k => box('plank', 0.07, 0.22, slope + 0.06, k * (w / 2 + over * 0.8), y + rise - Math.sin(a) * slope / 2 + 0.05, z0 + s * Math.cos(a) * slope / 2, { rx: s * a }))));
  })));
}
function gables(o, y, rise, rows, res, mat) {
  return [-1, 1].map(s => part(Array.from({ length: rows }, (_, i) => {
    return pc(res, ...[0, 1, 2].map(k => { const t = i + (k + 0.5) / 3; return box(mat, o.d * (1 - (t + 0.1) / rows), rise / rows / 3 - (mat === 'plank' ? 0.008 : 0), o.thick || 0.09, s * o.w / 2, y + t * rise / rows, 0, { ry: Q, c: o.wallTint ? TINT : 0 }); }));
  })));
}
// The frame, sill and shutters stand proud of the wall, however thick it is.
function windowPiece(side, W, D, u, y, w, h, res = 'plank', thick = 0.09) {
  const at = (du, off = 0.02) => onSide(side, W, D, u + du, off + (off > 0.06 ? thick / 2 - 0.045 : 0)), c = at(0), b = [box('glass', w, h, 0.05, c.x, y, c.z, { ry: c.ry })];
  const f = at(0, 0.09);
  for (const s of [-1, 1]) {
    b.push(box('plank', w + 0.2, 0.1, 0.1, f.x, y + s * h / 2, f.z, { ry: f.ry }));
    const p = at(s * w / 2, 0.09); b.push(box('plank', h, 0.1, 0.1, p.x, y, p.z, { rz: Q, ry: p.ry }));
  }
  for (const s of [-1, 1]) { const p = at(s * (w / 2 + 0.3), 0.09); b.push(box('plank', 0.4, h + 0.06, 0.05, p.x, y, p.z, { ry: p.ry, c: TINT })); for (const k of [-0.28, 0.28]) { const e = at(s * (w / 2 + 0.3), 0.125); b.push(box('plank', 0.36, 0.08, 0.03, e.x, y + k * h, e.z, { ry: e.ry })); } }
  const sill = at(0, 0.14); b.push(box('plank', w + 0.3, 0.07, 0.22, sill.x, y - h / 2 - 0.06, sill.z, { ry: sill.ry }));
  b.push(box('plank', h, 0.04, 0.05, at(0, 0.06).x, y, at(0, 0.06).z, { rz: Q, ry: c.ry }));
  return pc(res, ...b);
}
const sacking = (side, W, D, u, y) => { const p = onSide(side, W, D, u, 0.02); return pc('plank', box('cloth', 1, 1.08, 0.03, p.x, y - 0.04, p.z, { ry: p.ry, rz: 0.04, c: 0xa38c60 }), box('cloth', 0.35, 0.4, 0.045, p.x, y - 0.2, p.z, { ry: p.ry, rz: -0.12, c: 0x7d6a48 })); };
const door = (x, z, w = 1.1, h = 2.05, y = 0.18) => part([
  pc('plank', box('plank', h, 0.1, 0.14, x - w / 2, y + h / 2, z + 0.06, { rz: Q }), box('plank', h, 0.1, 0.14, x + w / 2, y + h / 2, z + 0.06, { rz: Q }), box('plank', w + 0.2, 0.12, 0.14, x, y + h, z + 0.06)),
  pc('plank', box('plank', h - 0.05, 0.06, w - 0.06, x + w / 2 + 0.1, y + h / 2, z + w / 2 + 0.08, { rz: Q, c: TINT }), ...[0.35, 1.65].map(k => box('plank', 0.05, 0.14, w - 0.1, x + w / 2 + 0.06, y + k, z + w / 2 + 0.08)), box('ball', 0.09, 0.09, 0.09, x + w / 2 + 0.03, y + 1, z + w - 0.05, { c: 0x707880 })),
]);
const boards = (w, d, y, n, s) => part(Array.from({ length: n }, (_, i) => { const z = -d / 2 + (i + 0.5) * d / n, open = s && z > s.zb && z < s.zf, l = open ? s.x0 + w / 2 : w; return pc('plank', box('plank', l, 0.08, d / n - 0.015, (l - w) / 2, y, z)); }), [],
  s ? [[-w / 2, s.x0, -d / 2, d / 2], [s.x0, w / 2, s.zf, d / 2], [s.x0, w / 2, -d / 2, s.zb]].map(r => [...r, y + 0.02, y + 0.02]) : []);
// Where a straight flight goes: up the right-hand wall, from zf near the front to zb at the back.
const flight = o => { const x1 = o.w / 2 - (o.thick || 0.09) / 2 - 0.05, zb = -o.d / 2 + (o.d > 6 ? 1.4 : 0.95) + (o.sw ? 0.2 : 0); return { x0: x1 - (o.sw || 1.1), x1, zb, zf: zb + o.h * (o.d > 6 ? 1.2 : 1.04) }; };
function stairs(o, f, s) { // from floor f - 1 up to floor f
  const y = 0.2 + (f - 1) * o.h, n = 11, w = s.x1 - s.x0, run = s.zf - s.zb, cx = (s.x0 + s.x1) / 2, a = Math.atan2(o.h, run), len = Math.hypot(o.h, run), top = f === o.floors - 1, up = y + o.h;
  const step = i => [box('plank', w, 0.07, run / n + 0.05, cx, y + (i + 1) * o.h / n - 0.035, s.zf - (i + 0.5) * run / n), box('plank', w, o.h / n, 0.03, cx, y + (i + 0.5) * o.h / n, s.zf - i * run / n, { c: 0xc8a888 })];
  const pieces = [pc('plank', ...[s.x0, s.x1].map(x => box('plank', 0.07, 0.28, len * 0.9, x, y + o.h * 0.53, (s.zb + s.zf) / 2 - run * 0.05, { rx: a, c: 0xa87848 })))]; for (let i = 0; i < n - 1; i += 2) pieces.push(pc('plank', ...step(i), ...(i + 1 < n - 1 ? step(i + 1) : [])));
  const turn = (x, z, h, y0) => box('cyl', 0.05, h, 0.05, x, y0 + h / 2, z, { c: 0xb98650 });
  pieces.push(pc('plank', box('plank', 0.08, 0.07, len, s.x0, y + o.h / 2 + 0.92, (s.zb + s.zf) / 2, { rx: a, c: 0xa87848 }), ...[1, 3, 5, 7, 9].map(i => turn(s.x0, s.zf - i * run / n, 0.95, y + i * o.h / n))));
  pieces.push(pc('plank', box('plank', 0.08, 0.07, run, s.x0, up + 0.95, (s.zb + s.zf) / 2, { c: 0xa87848 }), ...Array.from({ length: 9 }, (_, i) => turn(s.x0, s.zb + (i + 0.5) * run / 9, 0.95, up)), ...(top ? [box('plank', w, 0.07, 0.08, cx, up + 0.95, s.zf, { c: 0xa87848 }), ...[0.2, 0.5, 0.8].map(k => turn(s.x0 + w * k, s.zf, 0.95, up))] : [])));
  const cols = [[s.x0 - 0.06, s.x0 + 0.02, s.zb, s.zf, up, up + 1], ...(top ? [[s.x0, s.x1, s.zf - 0.05, s.zf + 0.05, up, up + 1]] : [])];
  if (f === 1) for (let i = 2; i < 8; i++) cols.push([s.x0, s.x1, s.zf - (i + 1) * run / 8, s.zf - i * run / 8, 0, y + i * o.h / 8 - 0.45]); // no walking about underneath
  return part(pieces, cols, [[s.x0, o.w / 2, s.zb, s.zf, up, y]]);
}
const flue = (o, x, top) => part(Array.from({ length: 6 }, (_, i) => pc(o.chimney, box(o.chimney, 0.85, top / 6 + 0.01, 0.7, x, (i + 0.5) * top / 6, -o.d / 2 - 0.32))), [[x - 0.43, x + 0.43, -o.d / 2 - 0.67, -o.d / 2]]); // straight behind the hearth

function house(o) {
  const { w, d, h, floors = 1, doorW = 1.1 } = o, st = [], th = o.thick || 0.09, base = 0.18;
  if (o.foundation) {
    const f = []; for (const s of [-1, 1]) f.push(
      part([pc('stone', box('stone', w / 2 + 0.2, 0.34, 0.45, -w / 4, 0.05, s * d / 2)), pc('stone', box('stone', w / 2 + 0.2, 0.34, 0.45, w / 4, 0.05, s * d / 2))]),
      part([pc('stone', box('stone', d / 2, 0.34, 0.45, s * w / 2, 0.05, -d / 4, { ry: Q })), pc('stone', box('stone', d / 2, 0.34, 0.45, s * w / 2, 0.05, d / 4, { ry: Q }))]));
    st.push(stage('Lay the foundation', ...f));
  } else st.push(stage('Raise the log frame',
    part([pc('log', box('bark', w + 0.5, 0.26, 0.26, 0, 0.08, d / 2)), pc('log', box('bark', w + 0.5, 0.26, 0.26, 0, 0.08, -d / 2))]),
    part([pc('log', box('bark', d + 0.5, 0.26, 0.26, -w / 2, 0.08, 0, { ry: Q })), pc('log', box('bark', d + 0.5, 0.26, 0.26, w / 2, 0.08, 0, { ry: Q }))]),
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, b]) => part([pc('log', post('bark', h + 0.2, 0.27, a * w / 2, 0, b * d / 2))]))));
  const wins = [];
  for (let f = 0; f < floors; f++) {
    const y = base + f * h, holes = { front: [], back: [], left: [], right: [] };
    const s = f && flight(o); st.push(stage(f ? `Lay floor ${f + 1} and the stairs` : 'Lay the floor', boards(w - 0.1, d - 0.1, y - 0.02, o.fb || 10, s), ...(f ? [stairs(o, f, s)] : [])));
    if (!f) holes.front.push([-doorW / 2, doorW / 2, 0, 2.05]);
    for (const [side, us] of Object.entries(o.windows)) for (const u of us) {
      if (!f && side === 'front' && Math.abs(u) < doorW) continue;
      holes[side].push([u - 0.45, u + 0.45, 0.85, 1.85]);
      wins.push(o.rough ? sacking(side, w, d, u, y + 1.35) : windowPiece(side, w, d, u, y + 1.35, 0.9, 1, 'plank', th));
    }
    const upper = f && o.upper;
    st.push(stage(floors > 1 ? `Build the walls, floor ${f + 1}` : 'Board up the walls', ...['front', 'back', 'left', 'right'].map(s =>
      wall(o, s, y, h, holes[s], upper ? o.upper[0] : o.res, upper ? o.upper[1] : o.mat, th, !f))));
    if (o.rooms) st.push(stage(`Divide the rooms, floor ${f + 1}`, part(o.rooms.flatMap(x => [-1, 1].map(k => pc('plank', box('plaster', d / 2 - 1.3, h - 0.1, 0.12, x, y + h / 2, k * (d / 4 + 0.65), { ry: Q }), ...(k > 0 ? [box('plaster', 2.6, h - 2.4, 0.12, x, y + 2.35 + (h - 2.4) / 2, 0, { ry: Q })] : []), box('plank', 2.3, 0.12, 0.2, x, y + 1.15, k * 1.3, { rz: Q })))), o.rooms.flatMap(x => [-1, 1].map(k => [x - 0.1, x + 0.1, Math.min(k * 1.3, k * d / 2), Math.max(k * 1.3, k * d / 2), y, y + h])))));
    if (o.cornice && f) st[st.length - 1].parts.push(part([pc('stone', box('plaster', w + 0.4, 0.14, 0.35, 0, y, d / 2 + 0.05), box('plaster', w + 0.4, 0.14, 0.35, 0, y, -d / 2 - 0.05))]));
  }
  const top = base + floors * h;
  st.push(stage('Close the gable ends', ...gables(o, top, o.rise, o.gr || 5, o.gres || o.res, o.gmat || o.mat)));
  st.push(stage('Put on the roof', part([pc('log', box('bark', w + 0.6, 0.2, 0.2, 0, top + o.rise - 0.06, 0))]), ...roof(w, d, top, o.rise, o.rr || 8, o.rres || 'plank', o.rmat || 'shingle')));
  const fin = [door(0, d / 2, doorW)];
  if (wins.length) { const p = part(wins); if (o.rough) p.until = 3; fin.push(p); } // glass replaces the sacking at level 3
  if (o.chimney) for (const x of o.flues || [0]) fin.push(flue(o, x, top + o.rise + 0.7));
  st.push(stage(o.rough ? 'Hang the door, and sacking for windows' : wins.length ? 'Hang the door and windows' : 'Hang the door', ...fin));
  if (o.beds) st.push(stage(o.rough ? 'Put up the cots' : 'Make the beds', ...(o.bedAt || Array.from({ length: o.beds }, (_, i) => [i % 2 ? w / 2 - 1.3 : -w / 2 + 1.3, -d / 2 + 0.75])).map(at => { const p = part(o.rough ? cotPieces(...at) : bedPieces(...at)); if (o.rough) p.until = 2; return p; })));
  if (o.extra) st.push(o.extra);
  return st;
}
const awning = (x, z) => [
  part([-1, 1].flatMap(a => [-1, 1].map(b => pc('plank', post('plank', b > 0 ? 2.1 : 2.6, 0.1, x + a * 1.2, 0, z + b * 0.8))))),
  part([pc('plank', box('plank', 2.5, 0.07, 1, x, 0.95, z + 0.3), box('plank', 2.5, 0.8, 0.06, x, 0.5, z + 0.8)),
    pc('plank', ...[0, 1, 2, 3, 4].map(i => box('cloth', 0.54, 0.05, 2.1, x - 1.08 + i * 0.54, 2.38, z + 0.05, { rx: 0.29, c: i % 2 ? 0 : TINT }))),
    pc('plank', ...[0, 1, 2, 3, 4, 5].map(i => box('fruit', 0.36, 0.24, 0.36, x - 0.95 + i * 0.38, 1.1, z + 0.3, { ry: i, c: [0xc8402c, 0xe0a030, 0x7aac40][i % 3] })))], [[x - 1.25, x + 1.25, z - 0.2, z + 0.85]]),
];
const crops = (w = 9, rows = 6, z0 = -3) => Array.from({ length: rows }, (_, i) => part([
  pc('plank', box('soil', w, 0.22, 0.8, 0, 0.06, z0 + i * 1.2), ...Array.from({ length: Math.floor(w / 0.82) + (w === 9 ? 1 : 0) }, (_, k) => i % 2 ? box('wheat', 0.62, 0.8 + (k * 7 % 5) * 0.05, 0.62, -w / 2 + 0.4 + k * 0.82, 0.54, z0 + i * 1.2, { ry: k * 1.3, c: 0xe0bc58 }) : box('crop', 0.68, 0.42 + (k * 7 % 5) * 0.03, 0.68, -w / 2 + 0.4 + k * 0.82, 0.36, z0 + i * 1.2, { ry: k * 1.3, c: 0x74a83e })))]));
const ring = (n, r, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2, r));

const HOUSE = { w: 6, d: 5 };
const brickHouse = (w, d, windows) => house({ w, d, h: 2.6, row: 0.52, thick: 0.26, floors: 3, res: 'brick', mat: 'brick', wallTint: 1, rise: w > 6 ? 2.4 : 2, foundation: 1, fb: 7, rres: 'brick', rmat: 'tile', chimney: 'brick', cornice: 1, windows, beds: 1, bedAt: rowhouse(w, d).beds });
export const BP = {
  cabin: { name: 'Plank cabin', text: 'A draughty shack: crooked boards, sacking windows and two cots. Home for 2.', tier: 0, w: 6, d: 5, cap: 2, rent: 2, up: 'cottage',
    make: () => house({ ...HOUSE, h: 2.4, row: 0.3, res: 'plank', mat: 'plank', rough: 1, rise: 1.7, windows: { left: [0], right: [0] }, beds: 2 }) },
  farm: { name: 'Farm plot', text: 'Work for 2 farmers, who grow steady food.', tier: 1, w: 10, d: 8, slots: ['farmer', 2], hold: [{ r: 'food', cap: 40, x: 2.6, z: 4.5, az: 0.9 }],
    make: () => [stage('Fence the field', ...[-1, 1].map(s => part([0, 1].map(k => pc('log', ...[0, 1, 2].map(i => post('bark', 1, 0.14, -5 + (i + k * 3) * 2, 0, s * 4)), box('bark', s > 0 ? 4 : 5, 0.1, 0.1, s > 0 ? -3 + k * 6 : -2.5 + k * 5, 0.75, s * 4)))))), stage('Dig and plant the rows', ...crops())] },
  bigfarm: { name: 'Great field', text: 'A broad field for 5 farmers, with room to keep 80 food.', tier: 3, w: 16, d: 11, as: 'farm', coins: 15, slots: ['farmer', 5], hold: [{ r: 'food', cap: 80, x: 2.6, z: 6, az: 0.9 }],
    make: () => [stage('Fence the field', ...[-1, 1].map(s => part([-6, -2.4, 2.4, 6].map(x => pc('log', ...[-1.7, 0, 1.7].map(u => post('bark', 1, 0.14, x + u, 0, s * 5.5)), ...[0.4, 0.78].map(y => box('bark', 3.5, 0.09, 0.09, x, y, s * 5.5)))))), ...[-1, 1].map(s => part([-3.6, 0, 3.6].map(z => pc('log', ...[-1.7, 0, 1.7].map(u => post('bark', 1, 0.14, s * 8, 0, z + u)), ...[0.4, 0.78].map(y => box('bark', 3.6, 0.09, 0.09, s * 8, y, z, { ry: Q }))))))), stage('Dig and plant the rows', ...crops(14.8, 8, -4.2))] },
  shed: { name: 'Shed', text: 'A small store that fits anywhere. Room for 40 more of everything.', tier: 1, w: 4, d: 3, store: 40, bays: [[-0.5, -0.6, 'plank']],
    make: () => house({ w: 4, d: 3, h: 2.3, row: 0.33, res: 'plank', mat: 'plank', rise: 1.2, windows: {}, doorW: 1.6, fb: 6, rr: 5 }) },
  store: { name: 'Storehouse', text: 'Room for 100 more of everything. Work for a haulier, who collects goods from around the village.', tier: 1, w: 7, d: 5, store: 100, slots: ['haulier', 1], bays: [[1.55, 0.35, 'food'], [-2.1, -1.6, 'plank']],
    make: () => house({ w: 7, d: 5, h: 2.7, row: 0.34, res: 'plank', mat: 'plank', rise: 2.1, windows: {}, doorW: 1.8,
      extra: stage('Stack the crates', part([-0.35, 0.95, 2.25].map(x => pc('plank', box('crate', 1, 0.9, 1, x, 0.65, -1.6, { c: 0xc89a62 }), box('crate', 0.8, 0.7, 0.8, x + 0.1, 1.45, -1.6, { ry: x * 0.1, c: 0xb8864e }))))) }) },
  well: { name: 'Well', text: 'Clean water. A hamlet needs one to become a village.', tier: 2, w: 3, d: 3,
    make: () => [stage('Lay the stone ring', ...[0.15, 0.45, 0.75].map(y => part(ring(6, 0.95, (a, r) => pc('stone', box('stone', 1.12, 0.31, 0.3, Math.sin(a) * r, y, Math.cos(a) * r, { ry: a }))), [[-1.1, 1.1, -1.1, 1.1]]))),
      stage('Roof the well', part([pc('log', post('bark', 2.5, 0.15, -1.1, 0, 0)), pc('log', post('bark', 2.5, 0.15, 1.1, 0, 0), box('bark', 2.4, 0.16, 0.16, 0, 1.75, 0), box('water', 1.6, 0.04, 1.6, 0, 0.5, 0))]), ...roof(2.4, 2, 2.3, 0.8, 3, 'plank', 'shingle', 0.2))] },
  pump: { name: 'Water pump', text: 'Stands by the lake with a pipe running into the water. Work for a water carrier. Watered farms give half as much again, and everyone is happier with enough to drink.', tier: 2, w: 4, d: 4, coins: 10, shore: 10, slots: ['watercarrier', 1],
    make: () => [stage('Lay the stone base', part([0, 1, 2, 3].map(j => pc('stone', ...[0, 1, 2, 3].map(i => box('stone', 0.86, 0.14, 0.86, -1.35 + i * 0.9, 0.05, -1.35 + j * 0.9, { c: [0xd8d2c4, 0xc4beb2, 0xe6dfcf][(i * 2 + j) % 3] })))))),
      stage('Set up the pump', part([pc('stone', box('stone', 0.75, 0.3, 0.75, 0, 0.25, -0.4)), pc('stone', box('cyl', 0.34, 1.15, 0.34, 0, 0.95, -0.4, { c: 0x4a6a5c }), box('cyl', 0.44, 0.08, 0.44, 0, 0.44, -0.4, { c: 0x3a5448 }), box('cyl', 0.44, 0.08, 0.44, 0, 1.5, -0.4, { c: 0x3a5448 }), box('ball', 0.34, 0.3, 0.34, 0, 1.56, -0.4, { c: 0x4a6a5c })), pc('stone', box('cyl', 0.13, 0.5, 0.13, 0, 1.12, -0.06, { rx: Q - 0.2, c: 0x4a6a5c }), box('cyl', 0.12, 0.2, 0.12, 0, 0.98, 0.2, { c: 0x4a6a5c }))], [[-0.35, 0.35, -0.75, -0.05]]),
        part([pc('plank', box('plank', 1.5, 0.46, 0.08, 0, 0.35, 0.02), box('plank', 1.5, 0.46, 0.08, 0, 0.35, 0.72)), pc('plank', box('plank', 0.7, 0.46, 0.08, -0.72, 0.35, 0.37, { ry: Q }), box('plank', 0.7, 0.46, 0.08, 0.72, 0.35, 0.37, { ry: Q }), box('water', 1.4, 0.05, 0.64, 0, 0.5, 0.37))], [[-0.76, 0.76, 0, 0.75]])),
      stage('Put a roof over it', part([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => pc('log', post('bark', 2.5, 0.16, a * 1.65, 0, b * 1.5))), [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * 1.65 - 0.1, a * 1.65 + 0.1, b * 1.5 - 0.1, b * 1.5 + 0.1])), ...roof(3.4, 3.1, 2.45, 0.9, 4, 'plank', 'shingle', 0.2))] },
  tank: { name: 'Water tower', text: 'A great barrel on legs. Holds 150 more water.', tier: 2, w: 4, d: 4, water: 150,
    make: () => [stage('Raise the legs', part([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => pc('log', post('bark', 3, 0.24, a * 1.25, 0, b * 1.25))), [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * 1.25 - 0.13, a * 1.25 + 0.13, b * 1.25 - 0.13, b * 1.25 + 0.13])), part([...[-1, 1].map(s => pc('log', box('bark', 3.4, 0.11, 0.11, 0, 1.5, s * 1.25, { rz: 0.72 }), box('bark', 3.4, 0.11, 0.11, 0, 1.5, s * 1.25, { rz: -0.72 }))), ...[-1, 1].map(s => pc('log', box('bark', 3.4, 0.11, 0.11, s * 1.25, 1.5, 0, { ry: Q, rx: 0, rz: 0.72 }), box('bark', 3.4, 0.11, 0.11, s * 1.25, 1.5, 0, { ry: Q, rz: -0.72 })))])),
      stage('Lay the platform', part([0, 1, 2, 3].map(i => pc('plank', box('plank', 3.3, 0.1, 0.8, 0, 3.05, -1.23 + i * 0.82))))),
      stage('Build the great barrel', part([0, 1].map(j => ring(12, 1.35, (a, r) => box('plank', 0.76, 1.15, 0.1, Math.sin(a) * r, 3.68 + j * 1.13, Math.cos(a) * r, { ry: a, c: [0xd8b088, 0xc89a70, 0xe0c0a0][Math.round(a * 1.91) % 3] }))).flatMap(l => [0, 3, 6, 9].map(k => pc('plank', ...l.slice(k, k + 3))))), part([pc('stone', ...[3.45, 4.25, 5.05].map(y => box('ring', 3.02, 1.3, 3.02, 0, y, 0, { c: 0x707880 }))), pc('plank', box('water', 2.3, 0.05, 2.3, 0, 5.05, 0))])),
      stage('Put on the lid and a ladder', part([pc('plank', box('cone', 3.3, 0.9, 3.3, 0, 5.75, 0, { c: 0x8a6248 })), pc('plank', ...[-0.22, 0.22].map(x => box('plank', 3.3, 0.07, 0.07, x, 1.6, 1.62, { rz: Q, ry: 0 })), ...Array.from({ length: 8 }, (_, i) => box('plank', 0.44, 0.05, 0.05, 0, 0.35 + i * 0.36, 1.62))), pc('stone', box('cyl', 0.12, 1.3, 0.12, -0.9, 2.45, 0.6, { c: 0x4a6a5c }), box('cyl', 0.2, 0.07, 0.2, -0.9, 1.8, 0.6, { c: 0x3a5448 }))]))] },
  coop: { name: 'Chicken coop', text: 'A yard of hens. Work for a hen keeper, who brings in eggs.', tier: 1, w: 7, d: 6, slots: ['henkeeper', 1], hold: [{ r: 'food', cap: 30, x: -2.2, z: 2.1 }],
    make: () => [stage('Fence the yard', ...[[0, -2.9, 7, 0], [-3.4, 0, 5.8, 1], [3.4, 0, 5.8, 1], [-2.2, 2.9, 2.5, 0], [2.2, 2.9, 2.5, 0]].map(([x, z, l, s]) => part([pc('log', ...[-1, 0, 1].map(k => post('bark', 0.95, 0.12, x + (s ? 0 : k * l / 2), 0, z + (s ? k * l / 2 : 0))), ...[0.35, 0.75].map(y => box('bark', l, 0.07, 0.07, x, y, z, { ry: s ? Q : 0 })))])), part([pc('plank', box('soil', 6.7, 0.06, 5.7, 0, 0.02, 0))])),
      stage('Build the henhouse', part([pc('log', ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => post('bark', 0.55, 0.14, -1.7 + a * 1, 0, -1.6 + b * 0.65))), pc('plank', box('plank', 2.4, 0.08, 1.7, -1.7, 0.58, -1.6)), pc('plank', box('plank', 2.3, 1.1, 0.07, -1.7, 1.15, -2.4)), ...[-1, 1].map(k => pc('plank', box('plank', 1.6, 1.1, 0.07, -1.7 + k * 1.12, 1.15, -1.6, { ry: Q }))), pc('plank', box('plank', 0.8, 1.1, 0.07, -2.45, 1.15, -0.8), box('plank', 0.8, 1.1, 0.07, -0.95, 1.15, -0.8), box('plank', 0.8, 0.45, 0.07, -1.7, 1.48, -0.8, { c: TINT }))], [[-2.95, -0.45, -2.5, -0.7]]),
        part([1, -1].map(k => pc('plank', box('shingle', 2.7, 0.07, 1.15, -1.7, 1.95, -1.6 + k * 0.48, { rx: k * 0.5 })))), part([pc('plank', box('plank', 0.55, 0.05, 1.15, -1.7, 0.3, -0.25, { rx: 0.5 }), ...[0, 1, 2, 3].map(i => box('plank', 0.55, 0.04, 0.04, -1.7, 0.5 - i * 0.13, -0.6 + i * 0.24, { c: 0x8a5a38 })))])),
      stage('Put up the nest boxes', part([pc('plank', ...[0, 1, 2].flatMap(i => [box('crate', 0.6, 0.5, 0.5, 1 + i * 0.75, 0.32, -2.45, { c: 0xc89a62 }), box('wheat', 0.44, 0.14, 0.38, 1 + i * 0.75, 0.6, -2.4, { ry: i, c: 0xe0c468 })])), pc('plank', ...[0, 1, 2, 3, 4].map(i => box('ball', 0.11, 0.14, 0.11, 0.92 + (i % 3) * 0.75 + (i > 2 ? 0.16 : 0), 0.68, -2.36, { c: [0xf4e8d4, 0xd8a878][i % 2] })))], [[0.7, 2.8, -2.75, -2.15]]))] },
  loom: { name: 'Weaver’s workshop', text: 'Work for 2 weavers, who sell cloth for coins and keep everyone in warm clothes, so everyone is happier.', tier: 2, w: 7, d: 5, coins: 10, slots: ['weaver', 2],
    make: () => house({ w: 7, d: 5, h: 2.6, row: 0.33, res: 'plank', mat: 'plank', rise: 2, windows: { front: [-2.3, 2.3], left: [0], right: [0] }, doorW: 1.3,
      extra: stage('Set up the loom and the wheel', part([pc('log', ...[-1, 1].flatMap(a => [-1, 1].map(b => post('bark', b < 0 ? 1.8 : 0.95, 0.11, -1.6 + a * 0.75, 0.2, -1.5 + b * 0.4)))), pc('log', box('bark', 1.6, 0.13, 0.13, -1.6, 1.95, -1.9), box('bark', 1.6, 0.13, 0.13, -1.6, 1.1, -1.1), ...[-1, 1].map(a => box('bark', 0.85, 0.08, 0.08, -1.6 + a * 0.75, 1.12, -1.5, { ry: Q }))), pc('plank', box('cloth', 1.3, 1.15, 0.02, -1.6, 1.5, -1.52, { rx: -0.75, c: 0xf4f0e4 }), box('cloth', 1.3, 0.5, 0.03, -1.6, 1.24, -1.24, { rx: -0.75, c: TINT }))], [[-2.45, -0.75, -2, -1]]),
        part([pc('plank', box('wheel', 0.1, 1.1, 1.1, 1.6, 0.95, -1.7, { ry: Q, c: 0xb98650 }), box('plank', 1.5, 0.08, 0.36, 1.7, 0.5, -1.5), ...[1.1, 2.3].map(x => box('cyl', 0.07, 0.5, 0.07, x, 0.3, -1.5, { c: 0x8a5a38 })), ...[0, 1, 2].map(i => box('ball', 0.26, 0.24, 0.26, 2.05 + (i % 2) * 0.24, 0.66 + (i >> 1) * 0.2, -1.5, { c: [0xf4f0e4, 0xc8402c, 0x4f7a8c][i] })))], [[0.9, 2.45, -1.95, -1.25]])) }) },
  sawmill: { name: 'Sawmill', text: 'Sawyers cut planks three times faster here.', tier: 2, w: 8, d: 5, slots: ['sawyer', 4], hold: [{ r: 'plank', cap: 60, x: 3.2, z: 0, a: 1, ax: 1.2 }, { r: 'log', cap: 24, x: -3.3, z: 0, in: 1, ax: -1.2 }],
    make: () => [stage('Set the posts', part([-1, 0, 1].flatMap(a => [-1, 1].map(b => pc('log', post('bark', 2.9, 0.26, a * 3.7, 0, b * 2.2)))))),
      stage('Put on the roof', part([pc('log', box('bark', 8, 0.22, 0.22, 0, 2.85, 2.2)), pc('log', box('bark', 8, 0.22, 0.22, 0, 2.85, -2.2))]), ...roof(8, 4.6, 2.85, 1.6, 7, 'plank', 'shingle')),
      stage('Fit the saw bench', part([pc('plank', box('plank', 5, 0.12, 1.1, 0, 0.9, 0)), pc('plank', ...[-2, 0, 2].map(x => box('plank', 0.8, 0.1, 0.9, x, 0.45, 0, { rz: Q }))), pc('stone', box('saw', 1.2, 1.2, 0.04, 0.4, 1.05, 0)), pc('log', box('bark', 2.4, 0.36, 0.36, -1.4, 1.14, 0))], [[-2.5, 2.5, -0.55, 0.55]]))] },
  tavern: { name: 'Tavern', text: 'Ale and company. Everyone is happier, and you can earn coins behind the bar.', tier: 2, w: 8, d: 6, slots: ['innkeeper', 2],
    make: () => house({ w: 8, d: 6, h: 2.7, row: 0.34, res: 'plank', mat: 'plank', rise: 2.3, windows: { front: [-2.6, 2.6], left: [0], right: [0] }, doorW: 1.4, chimney: 'stone', flues: [2.7],
      extra: stage('Fit out the bar', part([pc('plank', box('plank', 4.4, 1, 0.12, -1, 0.7, -1.1), box('plank', 4.6, 0.09, 0.7, -1, 1.24, -1.2)), pc('log', ...[-2.6, -1.6, -0.6, 0.4].map(x => box('barrel', 0.74, 0.85, 0.74, x, 0.6, -2.4, { rx: Q, c: 0xb07a48 })))], [[-3.2, 1.2, -1.5, -0.95]]),
        part([pc('plank', ...[-2.4, 2.4].flatMap(x => [box('plank', 1.3, 0.08, 0.9, x, 0.95, 1.4), box('plank', 0.7, 0.14, 0.14, x, 0.58, 1.4, { rz: Q }), box('plank', 1.2, 0.07, 0.3, x, 0.6, 2.2), box('plank', 1.2, 0.07, 0.3, x, 0.6, 0.6)])), pc('plank', box('plank', 1.1, 0.09, 0.09, -1.4, 2.6, 3.5, { ry: Q }), box('plank', 0.9, 0.6, 0.06, -1.4, 2.2, 3.6, { ry: Q, c: TINT }), box('glow', 0.2, 0.28, 0.2, 1.5, 2.3, 3.2))])) }) },
  longhouse: { name: 'Longhouse', text: 'One long timber hall with a row of beds. Home for 6.', tier: 2, w: 12, d: 5, cap: 6, rent: 2,
    make: () => house({ w: 12, d: 5, h: 2.5, row: 0.35, res: 'plank', mat: 'plank', wallTint: 1, rise: 2.1, windows: { front: [-2.7, 2.7], left: [0], right: [0] }, doorW: 1.4, beds: 1, bedAt: [[-4.6, -1.75], [-1.9, -1.75], [1.9, -1.75], [4.6, -1.75], [-4.6, 1.75], [4.6, 1.75]] }) },
  stall: { name: 'Market stall', text: 'One stall on its own, for one trader. Fits in any corner.', tier: 2, w: 3, d: 3, as: 'market', slots: ['trader', 1], posts: [[0, -0.75]],
    make: () => [stage('Set up the stall', ...awning(0, 0))] },
  quarry: { name: 'Quarry', text: 'A stone face that never runs out. Work for 4 masons.', tier: 2, w: 9, d: 8, slots: ['mason', 4], hold: [{ r: 'stone', cap: 60, x: 3.4, z: 2.7 }],
    make: () => [stage('Open up the rock', part([0, 1, 2, 3].map(i => pc('plank', box('rock', 2.4, 1.6 + (i % 2) * 0.9, 2, -3.2 + i * 2.15, 0.7, -2.8, { ry: i * 0.2 - 0.3 }), box('rock', 1.8, 0.9, 1.3, -3 + i * 2, 0.3, -1.3, { ry: i })))), part([pc('plank', box('soil', 8.4, 0.08, 6, 0, 0.03, 0.6))])),
      stage('Raise the crane', part([pc('log', post('bark', 4.4, 0.28, 2.6, 0, 1)), pc('log', box('bark', 4.6, 0.2, 0.2, 1.1, 4, 1, { rz: -0.35 })), pc('plank', box('metal', 2.4, 0.04, 0.04, -0.9, 3.5, 1, { rz: Q }), box('stone', 0.8, 0.6, 0.7, -0.9, 2.1, 1))]))] },
  cottage: { name: 'Stone cottage', text: 'Warm stone walls and a chimney. Home for 4.', tier: 2, w: 6, d: 5, cap: 4, rent: 4, up: 'townhouse',
    make: () => house({ ...HOUSE, h: 2.5, row: 0.42, thick: 0.24, res: 'stone', mat: 'stone', gres: 'plank', gmat: 'plaster', wallTint: 0, rise: 2.4, foundation: 1, chimney: 'stone', windows: { front: [-2, 2], back: [-1.5, 1.5], left: [0], right: [1.2] }, beds: 2 }) },
  mayor: { name: 'Mayor’s house', text: 'Your own front door. It takes the place of the tent, and you learn faster with every level. Nobody else can live here.', tier: 2, w: 8, d: 8, coins: 30, own: 1, bed: [-2.7, -2.25, 0.8],
    make: () => { const s = house({ w: 8, d: 6, h: 2.8, row: 0.47, thick: 0.24, res: 'stone', mat: 'stone', gres: 'plank', gmat: 'plaster', rise: 2.5, foundation: 1, chimney: 'stone', flues: [0.7], doorW: 1.4, windows: { front: [-2.6, 2.6], back: [0.9, -2.6], left: [0], right: [0] }, beds: 1 });
      s.push(stage('Set the doorstep and the crest', part([pc('stone', box('stone', 2.4, 0.2, 0.9, 0, 0.08, 3.5))]), part([pc('plank', box('plaster', 2.2, 0.16, 0.3, 0, 2.42, 3.2), box('cyl', 0.6, 0.08, 0.6, 0, 2.76, 3.2, { rx: Q, c: TINT }), box('ball', 0.26, 0.26, 0.12, 0, 2.76, 3.25, { c: 0xf2bd3c }))]))); return s; } },
  lamp: { name: 'Street lantern', text: 'Lights the streets after dark.', tier: 2, w: 1, d: 1, small: 1, light: 2.6,
    make: () => [stage('Set the post', part([pc('log', post('bark', 2.5, 0.13, 0, 0, 0)), pc('plank', box('bulb', 0.28, 0.38, 0.28, 0, 2.7, 0), box('cap', 0.48, 0.22, 0.48, 0, 2.98, 0, { c: 0x707880 }), box('cyl', 0.3, 0.05, 0.3, 0, 2.5, 0, { c: 0x707880 }), box('cone', 0.34, 0.22, 0.34, 0, 0.1, 0, { c: 0x8a5a38 }))], [[-0.1, 0.1, -0.1, 0.1]]))] },
  path: { name: 'Cobbled path', text: 'One 3 m square of street. Stays in hand so you can lay a whole road.', tier: 2, w: 3, d: 3, small: 1, flat: 1,
    make: () => [stage('Lay the cobbles', part([0, 1].map(k => pc('stone', ...Array.from({ length: 8 }, (_, i) => { const n = i * 2 + k, a = n % 4, b = n >> 2; return box('stone', 0.72, 0.16, 0.72, -1.125 + a * 0.75, 0.02, -1.125 + b * 0.75, { c: [0xd8d2c4, 0xc4beb2, 0xe6dfcf][(n * 7) % 3] }); })))))] },
  market: { name: 'Market', text: 'Traders bring in coins. A village needs one to become a town.', tier: 3, w: 9, d: 7, slots: ['trader', 4],
    make: () => [stage('Set up the stalls', ...[[-2.9, -1.6], [0, -1.6], [2.9, -1.6]].flatMap(([x, z]) => awning(x, z))), stage('Pave the square', ...[0, 1].map(j => part([0, 1, 2].map(i => pc('stone', box('stone', 2.9, 0.12, 1.7, -2.95 + i * 2.95, 0.04, 0.9 + j * 1.75))))))] },
  smith: { name: 'Blacksmith', text: 'Better tools: you and every worker go half as fast again.', tier: 3, w: 7, d: 5, coins: 20,
    make: () => house({ w: 7, d: 5, h: 2.6, row: 0.43, thick: 0.24, res: 'stone', mat: 'stone', gres: 'plank', gmat: 'plank', rise: 1.9, foundation: 1, chimney: 'stone', flues: [2.2], windows: { left: [0], back: [1.5] }, doorW: 1.8,
      extra: stage('Set the forge', part([pc('stone', box('stone', 1.6, 0.9, 1.2, 2.2, 0.6, -1.5), box('glow', 1.1, 0.1, 0.7, 2.2, 1.08, -1.5, { c: 0xff6a20 }), box('flame', 0.9, 0.5, 0.6, 2.2, 1.3, -1.5, { c: 0xff7a28 })), pc('log', box('bark', 0.6, 0.5, 0.5, 0, 0.45, -0.8, { rz: Q }), box('anvil', 0.95, 0.42, 0.32, 0, 0.94, -0.8))])) }) },
  warehouse: { name: 'Stone warehouse', text: 'A broad stone hall with a bay for everything. Room for 300 more of each, and work for 3 hauliers.', tier: 3, w: 12, d: 8, coins: 20, as: 'store', store: 300, slots: ['haulier', 3], bays: [[-4.4, -2.4, 'log'], [-1.5, -2.6, 'plank'], [1.5, -2.6, 'stone'], [4.4, -2.6, 'brick'], [-4.5, 1.2, 'food'], [4.5, 1.2, 'plank'], [4.5, -0.6, 'stone'], [-4.5, 2.4, 'food']],
    make: () => { const s = house({ w: 12, d: 8, h: 3.4, row: 0.57, thick: 0.28, res: 'stone', mat: 'stone', gres: 'plank', gmat: 'plank', gr: 6, rise: 2.9, rr: 9, foundation: 1, windows: { front: [-4, 4], left: [0], right: [0] }, doorW: 2.6 });
      s.push(stage('Fit the hoist and the loading step', part([pc('log', box('bark', 1.8, 0.2, 0.2, 0, 5.1, 4.5, { ry: Q }), box('bark', 1.1, 0.12, 0.12, 0, 4.8, 4.3, { ry: Q, rz: 0.7 })), pc('stone', box('metal', 1.4, 0.03, 0.03, 0, 4.35, 5.25, { rz: Q }), box('ring', 0.24, 0.6, 0.24, 0, 3.6, 5.25, { rx: Q, c: 0x707880 }), box('stone', 3.2, 0.2, 0.9, 0, 0.06, 4.6))]))); return s; } },
  kiln: { name: 'Brickworks', text: 'Fires stone and logs into bricks. Work for 4.', tier: 3, w: 7, d: 6, coins: 10, slots: ['brickmaker', 4], hold: [{ r: 'brick', cap: 60, x: 2.6, z: 2 }, { r: 'stone', cap: 24, x: -2.8, z: 2.2, in: 1 }, { r: 'log', cap: 24, x: 2.3, z: -2, in: 1 }],
    make: () => [stage('Build the kiln', ...[0, 1, 2, 3].map(j => part(ring(6, 1.75 - j * 0.32, (a, r) => pc('stone', box('brick', r * 1.17, 0.7, 0.5, -1 + Math.sin(a) * r, 0.35 + j * 0.68, -0.4 + Math.cos(a) * r, { ry: a }))), j ? [] : [[-2.9, 0.9, -2.3, 1.5]]))),
      stage('Raise the chimney', part([0, 1, 2, 3].map(i => pc('stone', box('brick', 0.8 - i * 0.06, 0.9, 0.8 - i * 0.06, -1, 3 + i * 0.88, -0.4)))), part([pc('plank', box('brick', 1.6, 0.8, 0.9, 2.5, 0.4, 0)), pc('plank', box('brick', 1.2, 0.6, 0.8, 2.5, 1.1, 0))], [[1.7, 3.3, -0.5, 0.5]]))] },
  bakery: { name: 'Bakery', text: 'Work for 2 bakers, who turn 2 grain into 5 loaves, or 6 with a little water. Farms bring in the grain.', tier: 3, w: 7, d: 5, coins: 20, slots: ['baker', 2], hold: [{ r: 'food', cap: 50, x: -1.9, z: 1.75 }],
    make: () => house({ w: 7, d: 5, h: 2.6, row: 0.43, thick: 0.24, res: 'stone', mat: 'stone', gres: 'plank', gmat: 'plaster', rise: 2.1, foundation: 1, chimney: 'stone', flues: [2], windows: { front: [-2.3, 2.3], left: [0] }, doorW: 1.3,
      extra: stage('Build the oven', part([pc('stone', box('brick', 1.7, 0.9, 1.2, 2, 0.65, -1.7)), pc('stone', box('ball', 1.7, 1.5, 1.25, 2, 1.15, -1.7, { c: 0xc88a68 }), box('ball', 0.74, 0.6, 0.3, 2, 1.32, -1.15, { c: 0x2a1c14 }), box('flame', 0.46, 0.34, 0.2, 2, 1.28, -1.02, { c: 0xff7a28 }))], [[1.1, 2.9, -2.35, -1.05]]),
        part([pc('plank', box('plank', 2, 0.1, 0.9, -1.5, 1, -1.6), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box('cyl', 0.09, 0.8, 0.09, -1.5 + a * 0.88, 0.6, -1.6 + b * 0.35, { c: 0xb98650 }))), pc('plank', box('ball', 0.46, 0.22, 0.36, -1.7, 1.12, -1.45, { c: 0xf0e2c0 }), box('basket', 0.55, 0.26, 0.42, -0.85, 1.18, -1.7, { c: 0xc8a064 }), ...[0, 1, 2].map(i => box('ball', 0.3, 0.17, 0.17, -0.98 + i * 0.13, 1.32, -1.7, { ry: 1.2 + i * 0.3, c: 0xc88a48 })))], [[-2.55, -0.45, -2.1, -1.1]])) }) },
  school: { name: 'Schoolhouse', text: 'Work for a teacher. While they are at work, everyone gets better at their job half as fast again.', tier: 4, w: 9, d: 7, coins: 40, slots: ['teacher', 1],
    make: () => { const s = house({ w: 9, d: 7, h: 2.9, row: 0.48, thick: 0.24, res: 'stone', mat: 'stone', gres: 'brick', gmat: 'brick', rise: 2.5, foundation: 1, windows: { front: [-3, 3], left: [-1.6, 1.6], right: [-1.6, 1.6] }, doorW: 1.4,
      extra: stage('Furnish the classroom', part([pc('plank', box('plank', 3.4, 1.4, 0.06, 0, 1.85, -3.24, { c: 0x2c4438 }), ...[-1, 1].map(k => box('plank', 3.5, 0.09, 0.1, 0, 1.85 + k * 0.72, -3.22)), box('cloth', 1.1, 0.05, 0.02, -0.8, 2.15, -3.19, { c: 0xf4f0e4 }), box('cloth', 0.7, 0.05, 0.02, -1, 1.9, -3.19, { c: 0xf4f0e4 }), box('ring', 0.5, 0.3, 0.5, 0.9, 1.9, -3.18, { rx: Q, c: 0xf4f0e4 })), pc('plank', box('plank', 1.4, 0.08, 0.6, 2.4, 0.95, -2.5, { c: 0x8a5a38 }), box('plank', 0.08, 0.7, 0.5, 1.8, 0.56, -2.5, { c: 0x8a5a38 }), box('plank', 0.08, 0.7, 0.5, 3, 0.56, -2.5, { c: 0x8a5a38 }), box('books', 0.4, 0.28, 0.2, 2.7, 1.13, -2.5, { c: 0xc8402c }), box('fruit', 0.16, 0.16, 0.16, 2.1, 1.07, -2.4, { c: 0xc8402c }))], [[1.7, 3.1, -2.8, -2.2]]),
        ...[-0.4, 1].map(z => part([-1, 1].map(k => pc('plank', box('plank', 2, 0.07, 0.42, k * 2.4, 0.86, z, { c: 0xc09060 }), ...[-0.85, 0.85].map(u => box('plank', 0.07, 0.64, 0.38, k * 2.4 + u, 0.52, z)), box('plank', 2, 0.07, 0.3, k * 2.4, 0.6, z + 0.55), ...[-0.8, 0.8].map(u => box('plank', 0.07, 0.38, 0.26, k * 2.4 + u, 0.4, z + 0.55)))), [-1, 1].map(k => [k * 2.4 - 1, k * 2.4 + 1, z - 0.2, z + 0.7])))) });
      s.push(stage('Hang the school bell', part([pc('log', ...[-0.4, 0.4].map(x => post('bark', 1.2, 0.12, x, 5.45, 0)), box('bark', 1, 0.12, 0.12, 0, 6.6, 0)), pc('stone', box('cap', 0.5, 0.55, 0.5, 0, 6.25, 0, { c: 0xf2bd3c }), box('ball', 0.12, 0.12, 0.12, 0, 5.96, 0, { c: 0x707880 }))]))); return s; } },
  depot: { name: 'Brick warehouse', text: 'The biggest store there is. Room for 800 more of each, and work for 6 hauliers.', tier: 4, w: 16, d: 10, coins: 60, as: 'store', store: 800, slots: ['haulier', 6], bays: [[-6.3, -3.3, 'log'], [-3.6, -3.3, 'log'], [-0.6, -3.6, 'plank'], [2.2, -3.6, 'plank'], [4.8, -3.7, 'stone'], [6.8, -3.7, 'stone'], [-6.6, -0.6, 'brick'], [-6.6, 1.4, 'brick'], [6.4, -0.6, 'plank'], [6.4, 1.3, 'food'], [6.4, 2.7, 'food'], [-6.5, 3.2, 'food']],
    make: () => { const s = house({ w: 16, d: 10, h: 4, row: 0.57, thick: 0.3, res: 'brick', mat: 'brick', gres: 'brick', gmat: 'brick', wallTint: 1, gr: 7, rise: 3.2, rr: 10, rres: 'brick', rmat: 'tile', foundation: 1, fb: 11, windows: { front: [-5.6, -3.4, 3.4, 5.6], back: [-5, 0, 5], left: [-2, 2], right: [-2, 2] }, doorW: 3 });
      s.push(stage('Raise the pillars and the loading dock', part([-1, 1].map(k => pc('log', post('bark', 4, 0.3, k * 2.6, 0.2, -1), box('bark', 1.6, 0.16, 0.16, k * 2.6, 3.7, -1, { rz: k * 0.7 }))), [-1, 1].map(k => [k * 2.6 - 0.16, k * 2.6 + 0.16, -1.16, -0.84])), part([pc('stone', box('stone', 4.4, 0.2, 1, 0, 0.06, 5.7)), pc('stone', box('plaster', 4, 0.3, 0.3, 0, 2.6, 5.2), box('plaster', 0.5, 0.5, 0.34, 0, 2.72, 5.22, { c: 0xf2bd3c })), pc('log', box('bark', 2, 0.22, 0.22, 0, 5.9, 5.5, { ry: Q })), pc('stone', box('metal', 1.8, 0.03, 0.03, 0, 5, 6.35, { rz: Q }), box('ring', 0.26, 0.6, 0.26, 0, 4.05, 6.35, { rx: Q, c: 0x707880 }))]))); return s; } },
  block: { name: 'Apartment block', text: 'A whole street under one roof: three wide floors of brick. Home for 20.', tier: 5, w: 13, d: 8, cap: 20, rent: 7, coins: 60,
    make: () => house({ w: 13, d: 8, h: 2.6, row: 0.52, thick: 0.26, floors: 3, res: 'brick', mat: 'brick', wallTint: 1, rise: 2.8, rr: 9, gr: 6, foundation: 1, fb: 9, rres: 'brick', rmat: 'tile', chimney: 'brick', flues: [-3.2, 1.6], cornice: 1, doorW: 1.6, windows: { front: [-5, -2.7, 0, 2.7, 5], back: [5, 0.8, -4], left: [-1.6, 1.6], right: [0.4] }, beds: 1, bedAt: BLOCK_BEDS }) },
  townhouse: { name: 'Brick townhouse', text: 'Three broad floors of brick with stairs between them. Home for 12, and it makes a street feel like a city.', tier: 4, w: 9, d: 7, cap: 12, rent: 7, coins: 20,
    make: () => brickHouse(9, 7, { front: [-3, 0, 3], back: [-2.6, 2.6], left: [-1.2, 1.2], right: [0.4] }) },
  rowhouse: { name: 'Narrow brick house', text: 'The slim version, for streets with no room to spread.', tier: 4, w: 6, d: 5, cap: 10, rent: 6, coins: 20, hidden: 1,
    make: () => brickHouse(6, 5, { front: [-2, 0, 2], back: [-1.6, 1.6], left: [0], right: [0] }) },
  mansion: { name: 'Mayor’s mansion', text: 'Three floors of brick behind six white columns, with nine rooms and 100 levels. It takes the place of the mayor’s house and teaches you far faster.', tier: 4, w: 18, d: 15, coins: 250, own: 1, bed: [MANSION.bed[0], MANSION.bed[1], 3.9], front: 5.6,
    make: () => { const o = { w: 16, d: 11, h: 3.2, row: 0.53, thick: 0.28, floors: 3, res: 'brick', mat: 'brick', gres: 'brick', gmat: 'brick', rise: 3.2, gr: 6, rr: 9, foundation: 1, fb: 11, rres: 'brick', rmat: 'tile', chimney: 'brick', flues: MANSION.flues, cornice: 1, doorW: 1.7, sw: 1.5, rooms: MANSION.walls,
        windows: { front: [-6.6, -4.2, -1.9, 0, 1.9, 4.2, 6.6], back: [7, 3.7, 1.75, -1.75, -4.3, -7], left: [-3.2, 0, 3.2], right: [-3.2, 0, 3.2] }, beds: 1, bedAt: [MANSION.bed] }, s = house(o), xs = [-5, -3, -1.3, 1.3, 3, 5];
      s.push(stage('Raise the grand portico', part([0, 1, 2].flatMap(i => [-1, 1].map(k => pc('stone', box('stone', 5.8, 0.2, 0.62, k * 2.9, 0.08, 5.85 + i * 0.6))))),
        part(xs.map(x => pc('stone', box('cyl', 0.46, 6.2, 0.46, x, 3.3, 7, { c: 0xf0ebe0 }), box('plaster', 0.66, 0.2, 0.66, x, 0.28, 7), box('plaster', 0.7, 0.24, 0.7, x, 6.44, 7))), xs.map(x => [x - 0.25, x + 0.25, 6.75, 7.25])),
        part([pc('stone', box('plaster', 11.4, 0.5, 2, 0, 6.8, 6.45)), pc('stone', box('plaster', 11.7, 0.14, 2.2, 0, 7.1, 6.45)), ...[0, 1, 2, 3].map(i => pc('stone', box('plaster', 10.6 - i * 2.7, 0.42, 0.5, 0, 7.38 + i * 0.42, 7.05))), pc('plank', box('cyl', 1, 0.1, 1, 0, 7.75, 7.34, { rx: Q, c: TINT }), box('ball', 0.4, 0.4, 0.14, 0, 7.75, 7.4, { c: 0xf2bd3c }))]))); return s; } },
  hall: { name: 'Town hall', text: 'The seat of the council. A town needs one to become a city.', tier: 4, w: 13, d: 9, coins: 120,
    make: () => { const s = house({ w: 13, d: 8, h: 3.2, row: 0.53, thick: 0.3, floors: 2, res: 'stone', mat: 'stone', upper: ['brick', 'plaster'], gres: 'brick', gmat: 'plaster', rise: 2.8, gr: 6, foundation: 1, rres: 'brick', rmat: 'tile', chimney: 'stone', flues: [-2], doorW: 1.6, windows: { front: [-5, -2.7, 0, 2.7, 5], back: [-4, 0, 4], left: [-2, 2], right: [2] } });
      s.push(stage('Raise the columns', part([-3, -1.4, 1.4, 3].map(x => pc('stone', post('plaster', 3.3, 0.45, x, 0, 5.1))), [-3, -1.4, 1.4, 3].map(x => [x - 0.25, x + 0.25, 4.85, 5.35])), part([pc('stone', box('plaster', 7.2, 0.35, 1.7, 0, 3.45, 4.7)), pc('plank', box('plank', 3, 0.12, 0.12, 0, 4.9, 5.2, { rz: Q }), box('cloth', 1.5, 0.9, 0.04, 0.8, 5.9, 5.2, { c: TINT }))]))); return s; } },
  tower: { name: 'Grand clock tower', text: 'The city’s crowning work, seen from the whole valley.', tier: 5, w: 6, d: 6, coins: 300,
    make: () => [...[0, 1, 2, 3, 4].map(f => stage(`Raise the tower, level ${f + 1}`, ...['front', 'back', 'left', 'right'].map(s => wall({ w: 5 - f * 0.12, d: 5 - f * 0.12, row: 0.6 }, s, f * 3.6, 3.6, f && f < 4 ? [[-0.5, 0.5, 1, 2.6]] : [], f % 2 ? 'brick' : 'stone', f % 2 ? 'brick' : 'stone', 0.4, !f)), part([pc('stone', box('plaster', 5.7, 0.3, 5.7, 0, f * 3.6 + 3.6, 0))]))),
      stage('Fit the clock', ...['front', 'back', 'left', 'right'].map(s => { const c = onSide(s, 4.6, 4.6, 0, 0.26), e = onSide(s, 4.6, 4.6, 0, 0.36); return part([pc('plank', box('glow', 2.4, 2.4, 0.1, c.x, 16.2, c.z, { ry: c.ry, c: 0xfff2cc }), box('metal', 0.9, 0.12, 0.06, e.x, 16.6, e.z, { ry: e.ry, rz: Q }), box('metal', 0.7, 0.12, 0.06, e.x, 16.2, e.z, { ry: e.ry }))]); })),
      stage('Top out the spire', part([0, 1, 2, 3, 4, 5, 6].map(i => pc('brick', box('tile', 5 - i * 0.7, 0.9, 5 - i * 0.7, 0, 18.7 + i * 0.85, 0)))), part([pc('log', box('metal', 2.6, 0.12, 0.12, 0, 25.6, 0, { rz: Q }))]))] },
};
const cache = {};
export function stagesOf(type) {
  if (!cache[type]) {
    const s = BP[type].make(); s.base = s.length; s.max = 1; let n = 0; s.push(...levelStages(type, type === 'cabin' ? ['left', 'right'].map(k => windowPiece(k, 6, 5, 0, 1.53, 0.9, 1)) : []));
    for (const g of s) { if (g.lv) s.max = g.lv; for (const p of g.parts) { p.i = n++; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const q of p.pieces) for (const b of q.b) { // rough bounds, for aiming
        const upright = Math.abs(b[9]) > 1, side = Math.abs(b[8]) > 1, x = upright ? b[2] : side ? b[3] : b[1], y = upright ? b[1] : b[2], z = side && !upright ? b[1] : b[3];
        [x, y, z].forEach((v, k) => { lo[k] = Math.min(lo[k], b[4 + k] - v / 2); hi[k] = Math.max(hi[k], b[4 + k] + v / 2); });
      } p.lo = lo.map(v => v - 0.08); p.hi = hi.map(v => v + 0.08); } }
    s.nParts = n; cache[type] = s;
  }
  return cache[type];
}
export function costOf(type) {
  const c = {}; for (const s of stagesOf(type).slice(0, stagesOf(type).base)) for (const p of s.parts) for (const q of p.pieces) c[q.r] = (c[q.r] || 0) + 1; return c;
}
export function levelCost(type, lv) { const c = {}; for (const q of stagesOf(type).find(s => s.lv === lv)?.parts[0].pieces || []) c[q.r] = (c[q.r] || 0) + 1; return c; }
const IN = {}; export const indoor = type => IN[type] ??= stagesOf(type).some(s => s.name === 'Lay the floor'); // somewhere with a floor to stand on
export const maxLevel = type => stagesOf(type).max; // timber buildings have 5 levels, stone 10, brick 20, and the mansion 100
const TIMBER = [0, 2, 4, 6, 9]; // a timber level is worth about two of stone
export const grade = b => maxLevel(b.type) === 5 ? TIMBER[b.lv - 1] : maxLevel(b.type) === 20 ? (b.lv - 1) * 0.7 : b.lv - 1; // how far along a building is, for what it gives: 0 to 9, and 13 for brick
export const TIERS = [
  { name: 'Camp' }, { name: 'Homestead', pop: 1 }, { name: 'Hamlet', pop: 4 },
  { name: 'Village', pop: 10, needs: ['well', 'farm'] }, { name: 'Town', pop: 24, needs: ['market'] }, { name: 'City', pop: 50, needs: ['hall'] },
];
export const JOBS = {
  woodcutter: { name: 'Woodcutter', text: 'Fells trees, brings in logs' }, sawyer: { name: 'Sawyer', text: 'Saws logs into planks' },
  builder: { name: 'Builder', text: 'Works on anything you mark out' }, forager: { name: 'Forager', text: 'Picks berries for food' },
  farmer: { name: 'Farmer', text: 'Grows food', at: 'farm' }, mason: { name: 'Mason', text: 'Brings in stone' },
  brickmaker: { name: 'Brickmaker', text: 'Fires bricks', at: 'kiln' }, trader: { name: 'Trader', text: 'Earns coins', at: 'market' },
  innkeeper: { name: 'Innkeeper', text: 'Earns coins', at: 'tavern' }, fisher: { name: 'Fisher', text: 'Catches fish for food' },
  watercarrier: { name: 'Water carrier', text: 'Pumps water and waters the farms', at: 'pump' }, henkeeper: { name: 'Hen keeper', text: 'Feeds the hens, brings in eggs', at: 'coop' },
  haulier: { name: 'Haulier', text: 'Moves goods to the stores by handcart', at: 'store' },
  weaver: { name: 'Weaver', text: 'Earns coins, keeps everyone warm', at: 'loom' }, baker: { name: 'Baker', text: 'Bakes grain into more food', at: 'bakery' }, teacher: { name: 'Teacher', text: 'Helps everyone learn faster', at: 'school' },
};
