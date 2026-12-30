// The whole game with no graphics: plan, deck, steps, effects, puzzles, improvements, saving. Runs in node for the tests.
import { UP, BLOCK, rowOf, isUp, under, LOOT, TOOLS, STAIRS, FIGURE, SKETCHES, WEST, COLS, ROWS, START, TOWER, ROOMS, DECK, LODGES, NAMED, TALLIES, SOL, SHOPS, UPGRADES, TRIGGERS, RESULTS, NEED, ANNEXED, ITEMS } from './data.js';
export const DC = [0, 1, 0, -1], DR = [1, 0, -1, 0];
const key = (c, r) => c + ',' + r;
export const edge = (c, r, d) => d === 2 ? key(c, r - 1) + ',0' : d === 3 ? key(c - 1, r) + ',1' : key(c, r) + ',' + d;
export const inside = (c, r) => isUp(r) ? under(c, r - UP) : c >= WEST && r >= 0 && c < WEST + COLS && r < ROWS;
export const doorsOf = (id, k) => ROOMS[id].doors.map(d => (d + k) % 4);
export const isEdge = (c, r) => isUp(r) ? c === BLOCK.c0 || c === BLOCK.c1 || r === UP + BLOCK.r0 || r === UP + BLOCK.r1 : c === WEST || r === 0 || c === WEST + COLS - 1 || r === ROWS - 1;
const HOLDS = Object.values(FIGURE).flat(), cut = ([x, y, X, Y]) => { const g = (a, b) => b ? g(b, a % b) : a, n = g(Math.abs(X - x), Math.abs(Y - y)), o = []; for (let i = 0; i < n; i++) { const p = [x + (X - x) * i / n, y + (Y - y) * i / n], q = [x + (X - x) * (i + 1) / n, y + (Y - y) * (i + 1) / n]; o.push([p, q].map(String).sort().join('/')); } return o; }; // a line, pin to pin
export const lines = path => path.slice(1).flatMap((p, i) => cut([...path[i], ...p]));
const HOUSE = new Set(HOLDS.flatMap(cut));
function hash(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
const WEIGHT = [0, 10, 5, 2, .8];

export class Game {
  constructor(saved) {
    this.s = saved || { v: 2, seed: Math.floor(Math.random() * 1e9), day: 0, pen: false, great: false, home: false, named: false, stair: false, lodge: false, statues: false,
      tallies: {}, docs: {}, drawn: {}, fast: 0, cards: 0, up: {}, once: {}, gates: {}, faces: [0, 0, 0, 0], results: 0, purse: 0, posts: {}, drawer: 0, crossed: 0, fixed: [], mail: null, best: 0, endings: {}, name: '', d: null };
    this.log = []; const s = this.s; s.posts ||= {}; s.flags ||= {}; s.grown ||= {}; if ('lit' in s) { s.pen = !!s.lit; delete s.lit; if (s.endings.lamp) { s.endings.pen = s.endings.lamp; delete s.endings.lamp; } if (s.d?.at?.zone === 'lamp') s.d.at = { zone: 'pen' }; } /* the room at the top used to hold a lamp */ if (s.d && !s.d.bag) Object.assign(s.d, { bag: ['spade', 'hammer'].filter(t => s.d[t]), far: 0, strides: 0, locks: 0 }); if (s.statues && s.plinth === undefined) { s.plinth = 0; s.paid = 1; } // older saves were given the cards on the spot
    if (!s.parted) { s.parted = 1; if (s.day > 1 || s.sawOut) s.gates = {}; } // the gardens used to join round the back: bolt the gates again, so each has to be reached
    if (!s.seven) { // the house has been seven by six, and then nine by ten with two ground-floor rows more to the north and south of the upstairs. Rooms set for good keep to their side of it, any that can't stand where they were give back their ink, and the day starts over
      const at = new Set([key(START.c, START.r)]), n = s.fixed.length;
      s.fixed = s.fixed.filter(f => { const R = ROOMS[f.id]; if (f.id === 'stair') Object.assign(f, TOWER); else if (!s.wide) { if (R.out.length && f.r === 5) f.r = ROWS - 1; } else if (isUp(f.r)) f.r -= 2; else { f.c = Math.max(0, Math.min(6, f.c)); f.r = f.r === 0 ? 0 : f.r === 9 ? ROWS - 1 : Math.max(1, Math.min(5, f.r - 2)); }
        const { c, r } = f, k = key(c, r), up = key(c, r + UP); if (!inside(c, r) || at.has(k) || R.open && under(c, r) || R.out.some(o => { const w = (o.d + f.k) % 4; return inside(c + DC[w], r + DR[w]); }) || STAIRS[f.id] && (!under(c, r) || at.has(up))) return false; at.add(k); if (STAIRS[f.id]) at.add(up); return true; });
      s.fast += n - s.fixed.length; s.best = Math.min(s.best, ROWS); s.wide = s.tall = s.seven = 1;
      if (s.d) { const { post, coin } = s.d; s.day--; this.newDay(); s.d.post ||= post; s.d.coin = Math.max(s.d.coin, coin); } }
    if (!s.d) this.newDay(); this.joinAll();
  }
  get d() { return this.s.d; }
  up(id) { return this.s.up[id] || 0; }
  rnd() { const d = this.d; d.rng = (d.rng + 0x6D2B79F5) | 0; let t = d.rng; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  newDay() {
    const s = this.s, kept = this.up('box') && s.d ? Math.min(6, s.d.coin) : 0; s.day++;
    s.d = { rng: (s.seed + s.day * 7919) | 0, grid: {}, open: {}, unlocked: {}, offers: {}, used: {}, flags: {}, sold: {}, dug: {}, picked: {}, back: {}, crossed: 0, doves: 3,
      steps: 70 + 6 * this.up('boots'), ink: 3 + this.up('well'), keys: 1 + this.up('ring'), coin: 3 * this.up('purse') + kept, blots: 1 + this.up('pad'), oil: 0, bag: [], far: 0, strides: 0, locks: 0, at: { zone: 'out' }, exp: null, lodge: null };
    this.d.grid[key(START.c, START.r)] = { id: 'hall', k: 0, items: [], seen: 1 };
    for (const f of s.fixed) { this.d.grid[key(f.c, f.r)] = { id: f.id, k: f.k, fixed: true, items: [] }; this.stock(this.cell(f.c, f.r)); for (const p of ROOMS[f.id].flags) if (p !== 'again') this.d.flags[p] = 1; this.raise(f.c, f.r); }
    this.joinAll();
    if (s.mail && s.mail.day < s.day) { this.d.post = 're_' + s.mail.to; s.mail = null; }
  }
  raise(c, r) { const x = this.cell(c, r); if (STAIRS[x.id]) this.d.grid[key(c, r + UP)] = { id: 'up_' + x.id, k: x.k, items: [] }; return !!STAIRS[x.id]; } // a staircase comes up somewhere
  get upstairs() { return Object.keys(this.d.grid).some(k => isUp(+k.split(',')[1])); }
  join(c, r) { // two rooms whose doors meet stand open to each other
    const a = this.cell(c, r); let n = 0; for (const w of doorsOf(a.id, a.k)) { const nc = c + DC[w], nr = r + DR[w], b = inside(nc, nr) && this.cell(nc, nr), e = edge(c, r, w); if (b && !this.d.open[e] && doorsOf(b.id, b.k).includes((w + 2) % 4)) { this.d.open[e] = 1; n++; } } return n; }
  joinAll() { for (const k in this.d.grid) this.join(...k.split(',').map(Number)); }
  cell(c, r) { return this.d.grid[key(c, r)]; }
  get here() { const a = this.d.at; return a.zone === 'house' ? this.cell(a.c, a.r) : a.zone === 'lodge' ? this.d.lodge : null; }
  get tired() { return this.d.steps <= 0; }
  count(type) { return Object.values(this.d.grid).filter(x => ROOMS[x.id].type === type && ROOMS[x.id].rar).length; }

  // ---- things
  has(t) { return this.d.bag.includes(t); }
  spend(t) { this.d.bag = this.d.bag.filter(x => x !== t); (this.d.spent ||= {})[t] = 1; }
  out(t) { return this.has(t) || this.d.spent?.[t] || [...Object.values(this.d.grid), this.d.lodge].some(c => c && c.items.some(i => i.t === t && !i.got)); } // already in your hands or lying about somewhere
  another(from = Object.keys(ITEMS)) { const l = from.filter(t => !this.out(t)); return l.length ? l[Math.floor(this.rnd() * l.length)] : null; }
  lay(cell, i) { let t = i.t; if (ITEMS[t] && this.out(t)) t = this.another(); cell.items.push(t ? { ...i, t } : { ...i, t: 'coin', n: 2 }); }
  pace() { if (this.has('shoes') && ++this.d.strides % 5 === 0) return; this.d.steps--; }
  fee(p) { return Math.max(1, p - (this.has('tag') ? 1 : 0)); }
  get deft() { return this.has('picks') && this.d.locks % 2 === 0; } // the next lock's free
  gain(t, n, why) { const d = this.d; let m = n; if (ITEMS[t]) { if (this.has(t)) return 0; d.bag.push(t); this.log.push([t, 1]); return 1; }
    if (t === 'coin' && n > 0 && d.flags.coins2 && why === 'pick') m = n * 2; if (t === 'coin' && why === 'pick' && this.has('glass')) m++;
    if (t === 'food') { t = 'steps'; m = n * (3 + this.up('lunch') + (d.flags.foodup ? 2 : 0) + (this.has('lunchbox') ? 2 : 0)); } else if (t === 'meal') { t = 'steps'; m = n * (5 + this.up('lunch') + (d.flags.foodup ? 2 : 0) + (this.has('lunchbox') ? 2 : 0)); }
    if (t === 'card') this.s.cards += m; else if (t === 'fast') this.s.fast += m; else { const k = { key: 'keys', blot: 'blots' }[t] || t; d[k] = Math.max(0, (d[k] || 0) + m); }
    if (m) this.log.push([t, m]); return m; }
  fire(trig) { const e = this.d.exp; if (!e || e.trig !== trig) return; e.n++; this.gain(...e.eff); this.s.results++; if (this.s.results % 6 === 0) this.gain('card', 1); }
  effects(cell, on) { for (const f of ROOMS[cell.id].fx) if (f.on === on) { const n = f.n * (f.per ? this.count(f.per) : 1); if (n) this.gain(f.t, n + (f.t === 'steps' && n > 0 && ROOMS[cell.id].type === 'bed' ? 3 * this.up('beds') : 0)); } }

  // ---- doors
  lockedEdge(c, r, d) {
    const row = rowOf(Math.max(r, r + DR[d])), e = edge(c, r, d); if (this.d.unlocked[e] || this.d.flags.nolocks || row < 1 || c === START.c && r === 0) return false;
    return hash(`${this.s.seed}/${this.s.day}/${e}`) < Math.min(.62, .08 * row) * (this.up('locks') ? .5 : 1) * (this.d.flags.oiled ? .5 : 1) * (this.d.flags.lockup ? 2 : 1);
  }
  outward(cell, d) { if (ROOMS[cell.id].open) return ROOMS[cell.id].out.length ? 'field' : 'pale'; const w = (d - cell.k + 4) % 4, a = ROOMS[cell.id].out.filter(x => x.d === w), o = a.find(x => /exit|arch/.test(x.k)) || a[0]; return o ? o.k : ROOMS[cell.id].doors.includes(w) ? 'window' : null; }
  yard(c, r, id, k) { // which part of the grounds a room would open on
    const R = ROOMS[id], ws = R.open && R.out.length ? [1, 3, 0, 2].filter(w => !inside(c + DC[w], r + DR[w])) : R.out.filter(x => /exit|arch/.test(x.k)).map(o => (o.d + k) % 4); if (!ws.length) return null; const w = ws[0]; return w === 2 ? 'front court' : w === 3 || w === 0 && c <= START.c ? 'west garden' : 'east garden'; }
  fresh(x, c, r, d) { return this.turns(x.id, c, r, d).some(k => { const y = this.yard(c, r, x.id, k); return y === 'west garden' && !this.s.gates.W || y === 'east garden' && !this.s.gates.E; }); } // a way into a garden you can't get to yet
  door(c, r, d) {
    const nc = c + DC[d], nr = r + DR[d], e = edge(c, r, d);
    if (!inside(nc, nr)) { const o = this.outward(this.cell(c, r), d); return { type: /exit|arch|field/.test(o) ? 'exit' : 'window', e, open: /arch|field/.test(o) || !!this.d.open[e] }; }
    const to = this.cell(nc, nr);
    if (to) return doorsOf(to.id, to.k).includes((d + 2) % 4) ? { type: 'link', open: !!this.d.open[e], e, nc, nr } : { type: 'wall', nc, nr };
    return { type: 'blank', locked: this.lockedEdge(c, r, d), e, nc, nr };
  }
  unlock(c, r, d) { const free = this.deft; if (!free && this.d.keys < 1) return false; if (!free) this.d.keys--; this.d.locks++; this.d.unlocked[edge(c, r, d)] = 1; this.fire('unlock'); return true; }
  openLink(c, r, d) { this.d.open[edge(c, r, d)] = 1; }

  // ---- drawing rooms
  left(id) { // one of each a day, unless a rule says otherwise
    const n = Object.values(this.d.grid).filter(x => x.id === id).length; return !n || ROOMS[id].flags.includes('again') || !!this.d.flags.mirror || n <= (this.d.back[id] || 0); }
  turns(id, c, r, d) { // turnings with a door on the wall you come in by, and every window and garden door on an outside wall
    const back = (d + 2) % 4, R = ROOMS[id]; return [0, 1, 2, 3].filter(k => doorsOf(id, k).includes(back) && R.out.every(o => { const w = (o.d + k) % 4; return !inside(c + DC[w], r + DR[w]); }) && (isUp(r) ? !R.low : !R.high && !(R.open && under(c, r))) && (!R.well || under(c, r) && !this.cell(c, r + UP) && key(c, r + UP) !== key(TOWER.c, TOWER.r) && STAIRS[id].some(x => { const w = (x + k) % 4; return inside(c + DC[w], r + UP + DR[w]); })) && (!R.annex || inside(c + DC[(R.grow + k) % 4], r + DR[(R.grow + k) % 4]))); }
  bestTurn(id, c, r, d) {
    const score = k => doorsOf(id, k).reduce((n, x) => { if (x === (d + 2) % 4) return n; const nc = c + DC[x], nr = r + DR[x]; if (!inside(nc, nr)) return n - .1; const t = this.cell(nc, nr);
      return n + (!t ? 1 + (x === 0 ? .4 : x === 2 ? -.3 : 0) : doorsOf(t.id, t.k).includes((x + 2) % 4) ? .8 : 0); }, 0);
    return this.turns(id, c, r, d).sort((a, b) => score(b) - score(a))[0]; }
  cost(id) { const R = ROOMS[id], f = this.d.flags; if (R.street && R.street === this.d.street || R.type === 'green' && f.greenfree || R.type === 'study' && f.studyfree) return 0; return R.ink ? Math.max(0, R.ink + (f.heavy ? 1 : 0) - (this.has('nib') ? 1 : 0)) : 0; }
  offer(c, r, d) { const e = edge(c, r, d); if (!this.d.offers[e]) { this.d.offers[e] = this.deal(c + DC[d], r + DR[d], d); if (this.has('tracing')) this.d.traced = (this.d.traced || 0) + 1; } return this.d.offers[e]; }
  deal(c, r, d, not = []) {
    const want = this.d.flags.narrow ? 2 : (this.up('sheet') ? 4 : 3) + (this.has('tracing') && (this.d.traced || 0) < 5 ? 1 : 0), row = rowOf(r), climb = !isUp(r) && !this.upstairs, late = x => x.open || x.out.length ? [.12, .3, .55, .8][this.s.day - (this.s.last?.[x.id] ?? -9)] ?? 1 : 1, got = [], onEdge = isEdge(c, r), tower = c === TOWER.c && r === TOWER.r;
    const pool = DECK.filter(x => !not.includes(x.id) && this.left(x.id) && this.turns(x.id, c, r, d).length);
    const w = x => WEIGHT[x.rar] * (x.rar > 2 ? 1 + row * .2 + (this.d.flags.rare ? 1.5 : 0) : x.rar === 2 && this.d.flags.rare ? 1.3 : 1) * (onEdge && x.out.length ? (x.leads ? .7 : 2.2) : 1) * (onEdge && this.fresh(x, c, r, d) ? 2 : 1) * (x.nook ? 7 : 1) * (!this.s.drawn[x.id] ? 1.35 : 1) * (x.street && !this.s.drawn[x.id] ? 1.7 : 1) * (x.street && x.street === this.d.street ? 4 : 1) * late(x) * (x.open && !this.s.drawn[x.id] ? 1.5 : 1) * (x.well ? climb ? 9 : .5 : 1) * (isUp(r) && x.type === 'bed' ? 1.8 : 1) * (SKETCHES[x.id] && !this.s.pen && !this.s.docs[SKETCHES[x.id]] ? 1.7 : 1);
    const pick = f => { const p = pool.filter(x => !got.includes(x.id) && f(x)); if (!p.length) return; let t = this.rnd() * p.reduce((n, x) => n + w(x), 0); for (const x of p) if ((t -= w(x)) <= 0) return got.push(x.id); got.push(p.at(-1).id); };
    if (tower && !not.includes('stair')) got.push('stair'); if (climb && under(c, r) && !not.length && this.rnd() < .6) pick(x => x.well);
    const kind = r < 2 || this.rnd() < .45 - .045 * row;               // low down there's always a free way onward; higher up, sometimes
    pick(x => !this.cost(x.id) && (!kind || x.doors.length > 1)); if (!kind) pick(x => x.doors.length === 1);
    if (this.d.flags.wide) pick(x => x.doors.length > 2);
    pick(x => x.type !== 'hall'); while (got.length < want) { const n = got.length; pick(() => true); if (got.length === n) break; }
    if (!got.length) got.push(this.turns('hallway', c, r, d).length ? 'hallway' : 'turning'); got.length = Math.min(got.length, want);
    for (let i = got.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [got[i], got[j]] = [got[j], got[i]]; }
    return got.map(id => ({ id, k: this.bestTurn(id, c, r, d) })); }
  get dab() { return this.has('sponge') && (this.d.dabs || 0) % 2 === 0; } // the next one's free
  reblot(c, r, d) { const free = this.dab; if (!free && this.d.blots < 1) return false; if (!free) this.d.blots--; this.d.dabs = (this.d.dabs || 0) + 1; const e = edge(c, r, d); this.d.offers[e] = this.deal(c + DC[d], r + DR[d], d, this.d.offers[e].map(o => o.id).filter(i => i !== 'stair')); return true; }
  draw(c, r, d, id, k) {
    const nc = c + DC[d], nr = r + DR[d], e = edge(c, r, d); if (this.cost(id) > this.d.ink || this.cell(nc, nr) || !this.turns(id, nc, nr, d).includes(k)) return false;
    this.d.ink -= this.cost(id); const cell = this.d.grid[key(nc, nr)] = { id, k, items: [] }; this.d.open[e] = 1; (this.s.last ||= {})[id] = this.s.day; this.join(nc, nr); if (this.raise(nc, nr)) this.join(nc, nr + UP); delete this.d.offers[e]; this.drawn(cell); return true; }
  drawn(cell) { const R = ROOMS[cell.id], f = this.d.flags; if (f.copy) { this.d.back[cell.id] = (this.d.back[cell.id] || 0) + 1; delete f.copy; }
    this.stock(cell); for (const p of R.flags) if (p !== 'again') f[p] = 1; this.effects(cell, 'd'); if (this.has('stamp') && R.doors.length === 1) this.gain('coin', 2); if (this.has('gloves') && (R.open || /green|light/.test(R.type))) this.gain('ink', 1); this.fire(R.type); this.sunk = this.sink(); }
  sink() { // a row of posts in the north wall goes down for good when as many rooms of its colour as it has posts stand in the house together
    const n = {}; for (const x of Object.values(this.d.grid)) { const s = ROOMS[x.id].street; if (s) n[s] = (n[s] || 0) + 1; } const now = Object.keys(n).filter(s => n[s] >= NEED[s] && !this.s.posts[s]); for (const s of now) this.s.posts[s] = 1; return now; }
  get postsDown() { return Object.keys(this.s.posts).length; }
  flag(i) { const s = this.s; if (s.flags[i]) return null; s.flags[i] = 1; this.gain('card', 1); if (Object.keys(s.flags).length < 4) return 'one'; this.gain('card', 3); this.gain('fast', 1); return 'all'; } // one on each turret, up for good
  sit(i) { if (this.d.sat?.[i]) return false; (this.d.sat ||= {})[i] = 1; this.gain('steps', 4); return true; }
  openDrawer() { if (!this.s.statues || this.s.drawer) return false; this.s.drawer = 1; if (!this.s.paid) this.gain('card', 3); return true; }
  chooseStreet(s) { if (this.d.street) return false; this.d.street = s; this.d.offers = {}; if (!this.s.crossed) { this.s.crossed = 1; this.gain('fast', 1); this.gain('card', 4); } return true; }
  stock(cell) { const R = ROOMS[cell.id]; cell.items = []; for (const i of R.items) if (i.t !== 'card' || !this.s.once[cell.id]) this.lay(cell, i); const p = !R.loot ? 0 : this.has('lantern') && /hall|grim/.test(R.type) ? 1 : R.loot * (this.has('horseshoe') ? 1.4 : 1); for (const q of [p, p * .35]) if (this.rnd() < q) this.find(cell, R); if (this.s.grown[cell.id]) this.stockAnnex(cell); }
  find(cell, R) { const W = LOOT[R.type] || LOOT.any; let x = this.rnd() * Object.values(W).reduce((a, b) => a + b, 0), t; for (const k in W) if ((x -= W[k]) <= 0) { t = k; break; }
    if (t === 'thing') t = (this.rnd() < (R.type === 'work' ? .75 : .4) && this.another(TOOLS)) || this.another() || 'coin'; cell.items.push({ t: t || 'coin', n: t === 'coin' ? 1 + Math.floor(this.rnd() * 3) + (R.rar > 2 ? 2 : 0) : 1 }); }
  stockAnnex(cell) { cell.items.push(...ROOMS[ROOMS[cell.id].annex].items.map(i => ({ ...i, x: 1 }))); }
  arch(c, r, cell = this.cell(c, r)) { // which way a room's bricked-up arch faces, if there's house behind it
    const R = ROOMS[cell.id]; if (!R.annex) return null; const w = (R.grow + cell.k) % 4; return inside(c + DC[w], r + DR[w]) ? w : null; }
  expand(c, r, solved) { // open what's behind a room, for good: with the right thing, or money, or having worked it out
    const cell = this.cell(c, r), R = ROOMS[cell.id]; if (this.s.grown[cell.id] || this.arch(c, r) === null || (R.need ? !this.has(R.need) : R.toll ? this.d.coin < R.toll : !solved)) return false; if (R.toll) this.d.coin -= R.toll; this.s.grown[cell.id] = 1; for (const x of Object.values(this.d.grid)) if (x.id === cell.id) this.stockAnnex(x); if (Object.keys(this.s.grown).length === ANNEXED.length) { this.gain('fast', 2); this.gain('card', 5); } return true; }
  take(cell, i) { const it = cell.items[i]; if (!it || it.got) return null; it.got = 1; if (it.t === 'card') this.s.once[cell.id] = 1; this.gain(it.t, it.n, 'pick'); if (it.t === 'coin') this.fire('coin'); return it.t; }

  // Crossing a threshold. Returns what happened, for the screen to show.
  enter(at) {
    const ev = [], d = this.d, was = d.at; d.at = { zone: 'house', ...at }; d.crossed++;
    if (d.at.zone === 'out') { this.pace(); this.fire('out'); }
    else if (d.at.zone === 'house' || d.at.zone === 'lodge') { const cell = this.here, R = ROOMS[cell.id];
      if (!(was.zone === 'out' && cell.id === 'hall' && !d.used.arrived) && !(R.type === 'hall' && d.flags.nohall) && !(was.zone === 'house' && at.r !== undefined && Math.abs(was.r - at.r) === UP)) this.pace(); if (rowOf(at.r) > d.far) { d.far = rowOf(at.r); if (this.has('tape')) this.gain('steps', 2); } d.used.arrived = 1;
      if (at.r !== undefined) this.s.best = Math.max(this.s.best, rowOf(at.r) + 1);
      if (!cell.seen) { cell.seen = 1; ev.push('new'); this.effects(cell, 'e'); if (R.rar) this.s.drawn[cell.id] = 1; if (cell.id === 'stair') this.s.stair = true; } this.effects(cell, 'v');
      if (!this.s.tallies.vell && this.neighbours()) ev.push('neighbours'); }
    else if (d.at.zone !== 'road') this.pace();
    d.steps = Math.max(0, d.steps); if (this.tired && this.has('flask')) { this.spend('flask'); d.steps = 8; ev.push('flask'); } if (this.tired) ev.push('tired'); return ev; }
  neighbours() { const { c, r, zone } = this.d.at, me = this.here, [a, b] = SOL.neighbours; if (zone !== 'house' || me.id !== a && me.id !== b) return false;
    return doorsOf(me.id, me.k).some(x => { const t = inside(c + DC[x], r + DR[x]) && this.cell(c + DC[x], r + DR[x]); return t && t.id === (me.id === a ? b : a) && this.d.open[edge(c, r, x)]; }); }

  // ---- shops, terminals, the lodge
  buy(shop, i) { const [t, n, p] = SHOPS[shop][i], k = shop + i; if (ITEMS[t] && this.has(t)) return false; if (this.d.coin < this.fee(p) || (this.d.sold[k] || 0) >= 3) return false; this.d.coin -= this.fee(p); this.d.sold[k] = (this.d.sold[k] || 0) + 1; this.gain(t, n); return true; }
  price(id) { const u = UPGRADES.find(x => x[0] === id); return u[3][this.up(id)]; }
  improve(id) { const p = this.price(id); if (!p || this.s.cards < p) return false; this.s.cards -= p; this.s.up[id] = this.up(id) + 1; if (id === 'phial') this.s.fast++; if (id === 'boots') this.d.steps += 6; if (id === 'well') this.d.ink++; if (id === 'ring') this.d.keys++; if (id === 'purse') this.d.coin += 3; if (id === 'pad') this.d.blots++; return true; }
  experiments() { const out = []; for (let i = 0; out.length < 3; i++) { const h = n => hash(`x${this.s.seed}/${this.s.day}/${i}/${n}`), t = TRIGGERS[Math.floor(h(1) * TRIGGERS.length)], e = RESULTS[Math.floor(h(2) * RESULTS.length)]; if (!out.some(o => o.trig === t[0]) && !(t[0] === 'coin' && e[0] === 'coin')) out.push({ trig: t[0], text: t[1], eff: e }); } return out; }
  begin(i) { if (this.d.exp) return false; const e = this.experiments()[i]; this.d.exp = { ...e, n: 0 }; return true; }
  gate(v) { if (v.join() !== SOL.gate.join()) return false; this.s.lodge = true; this.s.cards += 1; return true; }
  lodgeOffer() { return this.d.offers.lodge ||= (() => { const p = LODGES.map(x => x.id), o = []; while (o.length < 3) o.push(...p.splice(Math.floor(this.rnd() * p.length), 1)); return o.map(id => ({ id, k: 0 })); })(); }
  drawLodge(id) { if (!this.s.lodge || this.d.lodge) return false; this.d.lodge = { id, k: 0, items: [] }; this.drawn(this.d.lodge); return true; }

  // ---- puzzles
  read(id) { const fresh = !this.s.docs[id]; this.s.docs[id] = 1; return fresh; }
  tally(id) { if (this.s.tallies[id]) return false; this.s.tallies[id] = 1; this.s.fast++; this.s.cards++; return true; }
  get tallyCount() { return TALLIES.filter(t => this.s.tallies[t]).length; }
  ring(b) { const seq = this.d.rung = [...(this.d.rung || []), b].slice(-4); return seq.join() === SOL.bells.join() && this.tally('abney'); }
  setClock(h, m) { return h === SOL.clock.h && m === SOL.clock.m && this.tally('pugh'); }
  cabinet(w) { return w.toUpperCase() === SOL.cabinet && this.tally('kadar'); }
  dove(c, r) { if (this.d.doves < 1) return 'shy'; if (c === SOL.dove.c && r === SOL.dove.r) return this.tally('lindqvist') ? 'found' : 'empty'; this.d.doves--; return 'no'; }
  turnStatue(i) { this.s.statueSeen = 1; const f = this.s.faces; f[i] = (f[i] + 1) % 4; if (!this.s.statues && f.every(x => x === 2)) { this.s.statues = true; this.s.plinth = i; return true; } return false; } // 0: back to the house, 2: facing it
  pickApple(i) { if (this.d.picked[i]) return false; this.d.picked[i] = 1; this.gain('food', 1); return true; }
  dig(i) { if (!this.has('spade') || this.d.dug[i]) return null; this.d.dug[i] = 1; const first = !this.s.once['dig' + i]; this.s.once['dig' + i] = 1; const [t, n] = first && i % 2 ? ['card', 1] : [['coin', 4], ['key', 1], ['ink', 2], ['coin', 3], ['blot', 2]][i % 5]; this.gain(t, n); return t; }
  mail(to) { if (this.d.used.mail) return false; this.d.used.mail = 1; this.s.mail = { to, day: this.s.day }; return true; }
  trace(path) { // the house, shown to the pen in one line. Says how it went: right, or what's the matter with it
    if (this.s.pen) return 'right'; const l = lines(path), got = new Set(l); if (l.length !== got.size) return 'twice'; if (l.some(e => !HOUSE.has(e))) return 'extra'; if (got.size < HOUSE.size) return 'short'; this.s.pen = true; this.s.endings.pen = this.s.day; return 'right'; }
  nameFirst(t) { const w = t.toUpperCase().replace(/[^A-Z]/g, ''); if (w !== SOL.first && w !== 'H' + SOL.first) return false; this.s.named = true; return true; }
  tryGreat() { if (this.s.named && this.tallyCount === TALLIES.length) this.s.great = true; return this.s.great; }
  get allDrawn() { return NAMED.every(id => this.s.drawn[id]); }
  fix() { const { c, r, zone } = this.d.at, cell = this.here; if (zone !== 'house' || this.s.fast < 1 || cell.fixed || cell.id === 'hall' || ROOMS[cell.id].landing) return false; this.s.fast--; cell.fixed = true; this.s.fixed.push({ c, r, id: cell.id, k: cell.k }); return true; }
  dump() { return JSON.stringify(this.s); }
}
