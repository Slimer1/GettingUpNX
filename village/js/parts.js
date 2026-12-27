// The vocabulary buildings are written in. A box is
// [material, length, height, depth, x, y, z, rx, ry, rz, colour]. +z is the front.
export const Q = Math.PI / 2, TINT = 'tint', GOLD = 0xf2bd3c;
export const box = (m, w, h, d, x, y, z, o = {}) => [m, w, h, d, x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, o.c || 0];
export const post = (m, len, t, x, y, z, o = {}) => box(m, len, t, t, x, y + len / 2, z, { rz: Q, ...o });
export const pc = (r, ...b) => ({ r, b });
// col: what blocks the way, [x0, x1, z0, z1, from height, to height]; deck: what can be stood on above the ground floor, [x0, x1, z0, z1, height at z0, height at z1].
export const part = (pieces, col, deck) => ({ pieces, col: col || [], deck: deck || [] });
export const stage = (name, ...parts) => ({ name, parts });
