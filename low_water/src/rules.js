// The whole game with no graphics: grid, deck, tide, puzzles, saving. Runs in node for the tests.
import { COLS, ROWS, LAMP, START, ROOMS, NAMED, TALLIES, SOL } from './data.js';

export const DC = [0, 1, 0, -1], DR = [1, 0, -1, 0];
export const RISE = 1.2;          // each row of the house stands this much higher than the last
export const PER_DOOR = 0.2;      // how far the tide comes up per threshold
export const CHEST = 1.2;         // water this deep over the floor ends the day
export const LOWER = -5;          // floor of the rooms under the Landing
const key = (c, r) => c + ',' + r;
export const edge = (c, r, d) => d === 2 ? key(c, r - 1) + ',0' : d === 3 ? key(c - 1, r) + ',1' : key(c, r) + ',' + d;
export const inside = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
export const doorsOf = (id, k) => ROOMS[id].doors.map(d => (d + k) % 4);

function hash(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 4294967296; }

export class Game {
  constructor(saved) {
    this.s = saved || { v: 1, seed: Math.floor(Math.random() * 1e9), day: 0, lit: false, sea: false, home: false, named: false,
      tallies: {}, docs: {}, drawn: {}, fast: 0, fixed: [], mail: null, best: 0, endings: {}, name: '', d: null };
    if (!this.s.d) this.newDay();
  }
  get d() { return this.s.d; }
  rnd() { const d = this.d; d.rng = (d.rng + 0x6D2B79F5) | 0; let t = d.rng; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }

  newDay() {
    const s = this.s; s.day++;
    s.d = { rng: (s.seed + s.day * 7919) | 0, n: 0, drop: 0, grid: {}, open: {}, unlocked: {}, offers: {}, used: {}, blank: 0,
      ink: 3, keys: 1, blots: 1, oil: 0, at: { c: START.c, r: START.r, zone: 'house' }, news: [], crossed: 0 };
    const put = (c, r, id, k, fixed) => { this.d.grid[key(c, r)] = { id, k, fixed: !!fixed, items: [] }; };
    put(START.c, START.r, 'landing', 0); put(LAMP.c, LAMP.r, 'lamp', 0);
    for (const f of s.fixed) { put(f.c, f.r, f.id, f.k, true); this.stock(f.c, f.r); }
    if (s.mail && s.mail.day < s.day) { this.d.post = 're_' + s.mail.to; s.mail = null; }
  }
  cell(c, r) { return this.d.grid[key(c, r)]; }
  get here() { return this.cell(this.d.at.c, this.d.at.r); }

  // ---- tide
  get start() { return this.s.endings.letter ? -14 : this.s.lit ? -6 : -1.6; }
  get water() { return this.start + PER_DOOR * this.d.n - this.d.drop; }
  floor(at = this.d.at) { return at.zone === 'house' ? at.r * RISE : LOWER; }
  get depth() { return this.water - this.floor(); }
  get drowned() { return this.depth > CHEST; }

  // ---- doors
  lockedEdge(c, r, d) {
    const row = Math.max(r, r + DR[d]), e = edge(c, r, d);
    if (row < 2 || this.d.unlocked[e]) return false;
    return hash(`${this.s.seed}/${this.s.day}/${e}`) < 0.06 * row;
  }
  door(c, r, d) {
    const nc = c + DC[d], nr = r + DR[d], e = edge(c, r, d);
    if (!inside(nc, nr)) return { type: 'window' };
    const to = this.cell(nc, nr);
    if (to) {
      if (!doorsOf(to.id, to.k).includes((d + 2) % 4)) return { type: 'wall' };
      return { type: 'link', open: !!this.d.open[e], e, nc, nr };
    }
    return { type: 'blank', locked: this.lockedEdge(c, r, d), e, nc, nr };
  }
  unlock(c, r, d) { if (this.d.keys < 1) return false; this.d.keys--; this.d.unlocked[edge(c, r, d)] = 1; return true; }

  // ---- drawing rooms
  left(id) { return ROOMS[id].copies - Object.values(this.d.grid).filter(x => x.id === id).length; }
  turns(id, d) { // rotations that put a door on the wall you come in by
    const back = (d + 2) % 4; return [0, 1, 2, 3].filter(k => doorsOf(id, k).includes(back));
  }
  bestTurn(id, c, r, d) { // most ways onward, leaning north
    const score = k => doorsOf(id, k).reduce((n, x) => { if (x === (d + 2) % 4) return n; const nc = c + DC[x], nr = r + DR[x];
      if (!inside(nc, nr)) return n - .1; const t = this.cell(nc, nr);
      return n + (!t ? 1 + (x === 0 ? .5 : x === 2 ? -.3 : 0) : doorsOf(t.id, t.k).includes((x + 2) % 4) ? .8 : 0); }, 0);
    return this.turns(id, d).sort((a, b) => score(b) - score(a))[0];
  }
  offer(c, r, d) {
    const nc = c + DC[d], nr = r + DR[d], e = edge(c, r, d);
    return this.d.offers[e] ||= this.deal(nc, nr, d);
  }
  deal(c, r, d, not = []) {
    const pool = Object.values(ROOMS).filter(x => x.weight && r >= x.minRow && this.left(x.id) > 0 && !not.includes(x.id));
    const pick = f => {
      const p = pool.filter(x => !got.includes(x.id) && f(x)); if (!p.length) return;
      const w = x => x.weight * (x.id === 'oil' && !this.s.lit && !this.d.oil ? 1.6 : 1) * (x.street && !this.s.drawn[x.id] ? 1.5 : 1);
      let t = this.rnd() * p.reduce((n, x) => n + w(x), 0);
      for (const x of p) if ((t -= w(x)) <= 0) return got.push(x.id);
      got.push(p.at(-1).id);
    };
    const got = [];
    pick(x => !x.ink && x.doors.length > 1);     // always one free way onward
    pick(x => x.street); pick(() => true);
    while (got.length < 3) { const n = got.length; pick(() => true); if (got.length === n) break; }
    if (!got.length) got.push('passage');
    for (let i = got.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [got[i], got[j]] = [got[j], got[i]]; }
    return got.map(id => ({ id, k: this.bestTurn(id, c, r, d) }));
  }
  reblot(c, r, d) {
    if (this.d.blots < 1) return false; this.d.blots--;
    const e = edge(c, r, d), old = this.d.offers[e].map(o => o.id);
    this.d.offers[e] = this.deal(c + DC[d], r + DR[d], d, old); return true;
  }
  draw(c, r, d, id, k) {
    const room = ROOMS[id], nc = c + DC[d], nr = r + DR[d];
    if (room.ink > this.d.ink || this.cell(nc, nr) || !this.turns(id, d).includes(k)) return false;
    this.d.ink -= room.ink;
    this.d.grid[key(nc, nr)] = { id, k, items: [] }; this.d.open[edge(c, r, d)] = 1;
    delete this.d.offers[edge(c, r, d)];
    this.stock(nc, nr);
    return true;
  }
  stock(c, r) {
    const cell = this.cell(c, r), items = (ROOMS[cell.id].gives || []).slice();
    if (items.length < 3) { const x = this.rnd(); if (x < .24) items.push('ink'); else if (x < .38) items.push('key'); else if (x < .46) items.push('blot'); }
    cell.items = items.map(t => ({ t }));
  }
  take(c, r, i) {
    const it = this.cell(c, r).items[i]; if (!it || it.got) return null; it.got = 1;
    if (it.t === 'ink') this.d.ink++; else if (it.t === 'key') this.d.keys++; else if (it.t === 'blot') this.d.blots++; else this.d.oil++;
    return it.t;
  }
  openLink(c, r, d) { this.d.open[edge(c, r, d)] = 1; }

  // Crossing a threshold. Returns what happened, for the screen to show.
  enter(at) {
    const ev = [], d = this.d; d.at = { zone: 'house', ...at }; d.n++; d.crossed++;
    if (d.at.zone === 'house') {
      const cell = this.here; this.s.best = Math.max(this.s.best, at.r + 1);
      if (!cell.seen) { cell.seen = 1; ev.push('new'); if (ROOMS[cell.id].street && !this.s.drawn[cell.id]) { this.s.drawn[cell.id] = 1; } }
      if (!this.s.tallies.vell && this.neighbours()) ev.push('neighbours');
    }
    if (this.drowned) ev.push('drowned');
    return ev;
  }
  neighbours() { // number four beside number five, with an open door between
    const { c, r } = this.d.at, me = this.here, [a, b] = SOL.neighbours;
    if (me.id !== a && me.id !== b) return false;
    return doorsOf(me.id, me.k).some(x => { const t = inside(c + DC[x], r + DR[x]) && this.cell(c + DC[x], r + DR[x]);
      return t && t.id === (me.id === a ? b : a) && this.d.open[edge(c, r, x)]; });
  }

  // ---- puzzles
  read(id) { const fresh = !this.s.docs[id]; this.s.docs[id] = 1; return fresh; }
  tally(id) { if (this.s.tallies[id]) return false; this.s.tallies[id] = 1; this.s.fast++; return true; }
  get tallyCount() { return TALLIES.filter(t => this.s.tallies[t]).length; }
  ring(b) { const seq = this.d.rung = [...(this.d.rung || []), b].slice(-4); return seq.join() === SOL.bells.join() && this.tally('abney'); }
  setClock(h, m) { return h === SOL.clock.h && m === SOL.clock.m && this.tally('pugh'); }
  cabinet(w) { return w.toUpperCase() === SOL.cabinet && this.tally('kadar'); }
  get bottleUp() { return this.here?.id === 'cistern' && this.depth > -.9; }
  get buriedHere() { return this.d.at.zone === 'house' && this.d.at.c === SOL.buried.c && this.d.at.r === SOL.buried.r; }
  mail(to) { if (this.d.used.mail) return false; this.d.used.mail = 1; this.s.mail = { to, day: this.s.day }; return true; }
  pump() { if (this.d.used.pump) return false; this.d.used.pump = 1; this.d.drop += 1.6; return true; }
  light(f, col, p) { // a wrong character burns the flask
    if (this.s.lit) return 'lit'; if (this.d.oil < 1) return 'dry'; this.d.oil--;
    const L = SOL.lamp; if (f !== L.flashes || col !== L.colour || p !== L.period) return 'wrong';
    this.s.lit = true; this.s.endings.lamp = this.s.day; return 'right';
  }
  nameFirst(t) { const w = t.toUpperCase().replace(/[^A-Z]/g, ''); if (w !== SOL.first && w !== 'H' + SOL.first) return false; this.s.named = true; return true; }
  trySea() { if (this.s.named && this.tallyCount === TALLIES.length) this.s.sea = true; return this.s.sea; }
  get allDrawn() { return NAMED.every(id => this.s.drawn[id]); }
  fix() { // fast ink: this room survives high water
    const { c, r, zone } = this.d.at, cell = this.here;
    if (zone !== 'house' || this.s.fast < 1 || cell.fixed || !ROOMS[cell.id].weight) return false;
    this.s.fast--; cell.fixed = true; this.s.fixed.push({ c, r, id: cell.id, k: cell.k }); return true;
  }
  dump() { return JSON.stringify(this.s); }
}
