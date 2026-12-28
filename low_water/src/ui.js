// Sheets of paper over the view: letters, dials, the plan, the notebook.
import { ROOMS, STREETS, COLS, ROWS, DOCS, LOOSE, SURVEYORS, LAMP, NAMED } from './data.js';
import { doorsOf, DC, DR, RISE, inside } from './rules.js';
import { planOf } from './rooms.js';
export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const k in props) { if (k === 'on') for (const n in props.on) e.addEventListener(n, props.on[n]); else if (k in e && k !== 'list') e[k] = props[k]; else e.setAttribute(k, props[k]); } e.append(...kids.flat().filter(x => x != null)); return e; }

let closeCb = null, keyCb = null;
export const isOpen = () => !$('layer').hidden;
export function sheet(title, kids, o = {}) {
  const l = $('layer'); l.replaceChildren(el('section', { className: 'sheet' + (o.wide ? ' wide' : ''), role: 'dialog', ariaLabel: title }, title ? el('h2', { textContent: title }) : null, o.from ? el('p', { className: 'from', textContent: o.from }) : null, kids));
  l.hidden = false; l.scrollTop = 0; closeCb = o.onClose || null; keyCb = o.key || null; (l.querySelector('[data-first]') || l.querySelector('button'))?.focus({ preventScroll: true }); }
export function close() { if (!isOpen()) return; $('layer').hidden = true; $('layer').replaceChildren(); const c = closeCb; closeCb = null; keyCb = null; c?.(); }
export function key(e) { if (e.code === 'Escape') { close(); return; } keyCb?.(e); }
export const btn = (t, run, main) => el('button', { textContent: t, className: main ? 'main' : '', on: { click: run } });

export function say(t) { for (const p of [...$('says').children]) if (p.textContent === t) p.remove(); const p = el('p', { textContent: t }); $('says').append(p); while ($('says').children.length > 3) $('says').firstChild.remove(); setTimeout(() => p.remove(), 2600 + t.length * 45); }

// ---- plans
const rot = (x, z, k) => { for (let i = 0; i < k; i++) [x, z] = [-z, x]; return [x, z]; };
export function drawRoom(x, g, id, k, cx, cy, s, o = {}) { // s: pixels across the room
  const room = ROOMS[id], u = s / 9, ds = doorsOf(id, k), h = s / 2, col = room.street ? '#' + STREETS[room.street].door.toString(16).padStart(6, '0') : '#6b5a48';
  x.save(); x.translate(cx, cy); x.fillStyle = o.fill || '#fbfcf9'; x.fillRect(-h, -h, s, s); if (o.water) { x.fillStyle = 'rgba(93,155,163,.55)'; x.fillRect(-h, -h, s, s); }
  x.strokeStyle = o.faint || '#7d9499'; x.lineWidth = Math.max(.6, s / 130); x.beginPath(); if (s > 50) for (const [a, b, c, d] of planOf(id, g)) { const p = rot(a, b, k), q = rot(c, d, k); x.rect(Math.min(p[0], q[0]) * u, Math.min(p[1], q[1]) * u, Math.abs(p[0] - q[0]) * u, Math.abs(p[1] - q[1]) * u); } x.stroke();
  x.lineCap = 'butt'; for (let d = 0; d < 4; d++) { x.save(); x.rotate(d * Math.PI / 2); x.strokeStyle = o.ink || '#14313a'; x.lineWidth = Math.max(2, s / 26); x.beginPath(); if (ds.includes(d)) { x.moveTo(-h, -h); x.lineTo(-s * .12, -h); x.moveTo(s * .12, -h); x.lineTo(h, -h); } else { x.moveTo(-h, -h); x.lineTo(h, -h); } x.stroke(); if (ds.includes(d)) { x.strokeStyle = col; x.lineWidth = Math.max(1.5, s / 34); x.beginPath(); x.moveTo(-s * .12, -h); x.lineTo(-s * .12, -h - s * .1); x.stroke(); } x.restore(); }
  if (o.entry !== undefined) { x.rotate(o.entry * Math.PI / 2); x.fillStyle = '#a8246b'; x.beginPath(); x.moveTo(0, -h + s * .13); x.lineTo(-s * .05, -h + s * .03); x.lineTo(s * .05, -h + s * .03); x.fill(); }
  x.restore(); }
function canvas(w, h, cls) { const r = Math.min(2, devicePixelRatio || 1), c = el('canvas', { width: w * r, height: h * r, className: cls || '' }); const x = c.getContext('2d'); x.scale(r, r); return [c, x]; }
const T = (x, s, a, b, size, o = {}) => { x.font = `${o.it ? 'italic ' : ''}${size}px "Libre Caslon Text", Georgia, serif`; x.fillStyle = o.c || '#14313a'; x.textAlign = o.al || 'center'; x.textBaseline = 'middle'; x.fillText(s, a, b, o.max); };
export function mapCanvas(g, ghost) {
  const S = 62, W = COLS * S + 60, H = ROWS * S + 34, [c, x] = canvas(W, H, 'map'), P = (c, r) => [40 + (c + .5) * S, 14 + (ROWS - r - .5) * S];
  x.fillStyle = '#cfe0e0'; x.fillRect(0, 0, W, H); x.fillStyle = '#eef1ec'; x.fillRect(40, 14, COLS * S, ROWS * S);
  for (let r = 0; r < ROWS; r++) { const wet = g.water > r * RISE; if (wet) { x.fillStyle = '#8fbcc1'; x.fillRect(40, 14 + (ROWS - r - 1) * S, COLS * S, S); } T(x, String(r + 1), 22, P(0, r)[1], 14, { it: 1 }); }
  x.strokeStyle = '#a9bcbc'; x.lineWidth = .7; for (let i = 0; i <= COLS; i++) { x.beginPath(); x.moveTo(40 + i * S, 14); x.lineTo(40 + i * S, 14 + ROWS * S); x.stroke(); } for (let i = 0; i <= ROWS; i++) { x.beginPath(); x.moveTo(40, 14 + i * S); x.lineTo(40 + COLS * S, 14 + i * S); x.stroke(); }
  for (const k in g.d.grid) { const [cc, r] = k.split(',').map(Number), cell = g.d.grid[k], [a, b] = P(cc, r); drawRoom(x, g, cell.id, cell.k, a, b, 48, { water: g.water > r * RISE, fill: cell.fixed ? '#f6dcea' : undefined });
    const w = ROOMS[cell.id].name.replace('Keeper’s ', '').split(' '); w.forEach((t, i) => T(x, t, a, b + (i - (w.length - 1) / 2) * 11, 10.5, { max: 44 })); }
  if (ghost) { const [a, b] = P(ghost.c, ghost.r); x.globalAlpha = .95; if (ghost.id) drawRoom(x, g, ghost.id, ghost.k, a, b, 48, { ink: '#a8246b' }); else { x.fillStyle = '#a8246b'; x.fillRect(a - 6, b - 6, 12, 12); } x.globalAlpha = 1; }
  if (g.d.at.zone === 'house') { const [a, b] = P(g.d.at.c, g.d.at.r); x.strokeStyle = '#a8246b'; x.lineWidth = 2.5; x.beginPath(); x.arc(a, b, 27, 0, 7); x.stroke(); }
  return c; }

export function draft(g, c, r, d, done) {
  let sel = 0; const nc = c + DC[d], nr = r + DR[d], entry = (d + 2) % 4, root = el('div');
  const render = () => { const offers = g.offer(c, r, d); sel = Math.min(sel, offers.length - 1); const o = offers[sel], turns = g.turns(o.id, d);
    const cards = offers.map((o, i) => { const room = ROOMS[o.id], poor = room.ink > g.d.ink, [cv, x] = canvas(200, 200); x.fillStyle = '#cfe0e0'; x.fillRect(0, 0, 200, 200); drawRoom(x, g, o.id, o.k, 100, 100, 150, { entry });
      return el('button', { className: 'card' + (i === sel ? ' on' : '') + (poor ? ' poor' : ''), ariaPressed: String(i === sel), on: { click: () => { sel = i; render(); }, dblclick: () => place() } }, cv, el('b', { textContent: room.name }), el('span', { textContent: room.blurb }), el('em', { textContent: room.ink ? `${room.ink} ink${poor ? ', not enough' : ''}` : 'No ink' })); });
    const mapBox = el('div', {}, mapCanvas(g, { c: nc, r: nr, id: o.id, k: o.k }));
    root.replaceChildren(el('div', { className: 'draft' }, el('div', {}, el('div', { className: 'cards' }, cards), el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Draw this room', disabled: ROOMS[o.id].ink > g.d.ink, on: { click: place } }), el('button', { disabled: turns.length < 2, on: { click: spin } }, 'Turn it', el('kbd', { textContent: 'R' })), el('button', { disabled: !g.d.blots, on: { click: blot } }, `Blot all three (${g.d.blots})`, el('kbd', { textContent: 'B' })), btn('Not yet', close))), mapBox)); };
  const spin = () => { const o = g.offer(c, r, d)[sel], t = g.turns(o.id, d); o.k = t[(t.indexOf(o.k) + 1) % t.length]; render(); };
  const blot = () => { if (g.reblot(c, r, d)) { sel = 0; render(); done.blot?.(); } };
  const place = () => { const o = g.offer(c, r, d)[sel]; if (ROOMS[o.id].ink > g.d.ink) return; if (g.draw(c, r, d, o.id, o.k)) { const cb = done.place; close(); cb(nc, nr, d); } };
  render();
  sheet('What’s behind the door?', root, { wide: true, from: `Row ${nr + 1} of 7. You have ${g.d.ink} ink. The magenta mark is the way in.`, key: e => { if (/^Digit[123]$/.test(e.code)) { const i = +e.code[5] - 1; if (i < g.offer(c, r, d).length) { sel = i; render(); } } else if (e.code === 'KeyR') spin(); else if (e.code === 'KeyB') blot(); else if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') place(); } });
}

export function doc(id, onClose, extra) { const d = DOCS[id]; sheet(d.title, [el('p', { className: 'doc', textContent: d.body }), el('div', { className: 'row' }, extra, btn('Put it back', close, !extra))], { from: d.where, onClose }); }
export function dials(title, from, specs, doneText, done, note) { // specs: [label, values, start, word?]
  const st = specs.map(s => s[2]), outs = []; const boxes = specs.map(([label, vals, , word], i) => { const out = el('output', { textContent: vals[st[i]], className: word ? 'word' : '' }); outs.push(out); const go = n => { st[i] = (st[i] + n + vals.length) % vals.length; out.textContent = vals[st[i]]; };
    return el('div', { className: 'dial' }, el('button', { textContent: '▲', ariaLabel: `${label} up`, on: { click: () => go(1) } }), out, el('button', { textContent: '▼', ariaLabel: `${label} down`, on: { click: () => go(-1) } }), el('label', { textContent: label })); });
  sheet(title, [note ? el('p', { textContent: note }) : null, el('div', { className: 'dials' }, boxes), el('div', { className: 'row' }, btn(doneText, () => { const v = specs.map((s, i) => s[1][st[i]]); close(); done(v); }, true), btn('Leave it', close))], { from }); }

export function map(g, act) { const cell = g.d.at.zone === 'house' && g.here, can = cell && !cell.fixed && ROOMS[cell.id].weight;
  const known = NAMED.filter(id => g.s.drawn[id]).length;
  sheet('Today’s plan', el('div', { className: 'cols' }, el('div', {}, mapCanvas(g)), el('div', {}, el('p', { textContent: `Day ${g.s.day}. Blue rows are wet. The Lamp Room is on row seven, in the middle.` }), el('p', { textContent: `Different rooms drawn so far: ${known}${known > 17 ? ' of ' + NAMED.length : ''}.` }),
    g.s.fast || g.s.fixed.length ? [el('h3', { textContent: `Fast ink: ${g.s.fast}` }), el('p', { textContent: 'A room set in fast ink survives high water. It’ll be here, in the same place, every morning.' }), can && g.s.fast ? btn(`Set the ${ROOMS[cell.id].name} in fast ink`, () => { act.fix(); }) : null] : null,
    el('div', { className: 'row', style: 'margin-top:16px' }, btn('Back to the house', close, true), btn('Call it a day', act.endDay)))), { wide: true, key: e => { if (e.code === 'KeyM' || e.code === 'Tab') close(); } }); }
export function book(g, act, tab = 0) {
  const s = g.s, read = Object.keys(DOCS).filter(k => s.docs[k]), q = LOOSE.filter(l => l.when(s)), t = SURVEYORS.filter(x => s.tallies[x.id]); const names = ['Loose ends', `Papers (${read.length})`, `Tallies (${t.length})`];
  const body = [() => q.length ? el('ul', { className: 'list' }, [...q].sort((a, b) => !!a.done(s) - !!b.done(s)).map(l => el('li', { className: 'q' + (l.done(s) ? ' done' : ''), textContent: l.text }))) : el('p', { textContent: 'Nothing yet. There’s a letter on the Landing table, by the way you came in.' }),
    () => read.length ? el('ul', { className: 'list' }, read.map(k => el('li', {}, el('button', { on: { click: () => doc(k, () => book(g, act, 1)) } }, DOCS[k].title, el('small', { textContent: DOCS[k].where }))))) : el('p', { textContent: 'You haven’t read anything.' }),
    () => t.length ? el('ul', { className: 'list' }, t.map(x => el('li', { className: 'q' }, el('b', { textContent: `${x.name}, ${x.year}` }), el('br'), `“${x.back}”`))) : el('p', { textContent: 'No tallies. You don’t know what one is yet.' })][tab]();
  sheet('Notebook', [el('div', { className: 'tabs' }, names.map((n, i) => el('button', { textContent: n, className: i === tab ? 'on' : '', on: { click: () => book(g, act, i) } }))), body, el('div', { className: 'row', style: 'margin-top:20px' }, btn('Close', close, true))], { key: e => { if (e.code === 'KeyN' || e.code === 'KeyJ') close(); } }); }

export function hud(g, icons) {
  const d = g.d, bag = [['ink', 'Ink', d.ink], ['keys', 'Keys', d.keys], ['blots', 'Blots', d.blots]]; if (d.oil) bag.push(['oil', 'Oil', d.oil]); if (g.s.fast) bag.push(['fast', 'Fast', g.s.fast]);
  const old = hud.last || {}; $('bag').replaceChildren(...bag.map(([k, n, v]) => el('div', { className: old[k] !== undefined && old[k] !== v ? 'hit' : '' }, el('small', { textContent: n }), String(v)))); hud.last = Object.fromEntries(bag.map(([k, , v]) => [k, v]));
  const low = Math.max(-4, Math.min(-2, g.water - .4)), hi = ROWS * RISE, pc = y => (y - low) / (hi - low) * 100, t = $('tide');
  if (!t.firstChild) t.append(el('div', { className: 'w' })); t.firstChild.style.height = Math.max(2, pc(g.water)) + '%'; t.querySelectorAll('i').forEach(i => i.remove()); const me = d.at.zone === 'house' ? d.at.r : -1;
  for (let r = 0; r < ROWS; r++) { const i = el('i', { className: r === me ? 'me' : '', textContent: r === me ? 'You' : 'Row ' + (r + 1) }); i.style.top = 100 - pc((r + 1) * RISE) + '%'; t.append(i); } }
