// What you hear without anybody doing anything: wind, water, birdsong, the town at work, and people passing the time of day.
import { G, FIRE, dims, isNight, has } from './sim.js';
import { BP } from './blueprints.js';
import { W, heightAt, JETTY, WATER, roadZ } from './world.js';
import { play, ambience } from './audio.js';
import { inCave } from './places.js';
import { chatter, passing } from './voices.js';
import { bubble, ui } from './ui.js';
import { clamp } from './util.js';

let pan = () => 0, slow = 0, birdT = 2, townT = 4, bellAt = -1, sung = 0, wood = 0, room = null, about = {}; const R = Math.random, one = l => l[R() * l.length | 0]; export const initLife = f => { pan = f; };
const inside = (b, x, z) => { const [w, d] = dims(b.type, b.r); return Math.abs(b.x - x) < w && Math.abs(b.z - z) < d; }, by = (o, me, r) => 1 / (1 + (Math.hypot(o.x - me.x, o.z - me.z) / r) ** 2);
export function underfoot(p) { // the sound of a footstep here
  if (inCave()) return 'stepstone'; if (p.x > JETTY.x0 && p.x < JETTY.x1 && p.z > JETTY.z0 && p.z < JETTY.z1) return 'stepwood'; for (const b of G.buildings) if (b.done && inside(b, p.x, p.z)) { const t = BP[b.type]; if (t.flat) { if (t.area) return b.type === 'boardwalk' ? 'stepwood' : 'stepstone'; continue; } if (!t.small && !['farm', 'orchard', 'quarry'].includes(t.as || b.type)) return t.ruin || ['chapel', 'hall', 'bathhouse'].includes(b.type) ? 'stepstone' : 'stepwood'; }
  if (heightAt(p.x, p.z) < WATER + 0.2) return 'stepwater'; return Math.hypot(p.x - 3, p.z) < 6 || p.x > 2 && Math.abs(p.z - roadZ(p.x)) < 2 ? 'stepdirt' : 'step';
}
// what a building sounds like as you go by, how loud, and when
const VOICES = { coop: ['hen', 0.9], windmill: ['mill', 0.9], smith: ['anvil', 0.55], tavern: ['mugs', 0.7], fishhut: ['plop', 0.4], pump: ['drip', 0.5], school: ['laugh', 0.25], well: ['drip', 0.4], pottery: ['put', 0.3], library: ['page', 0.4], market: ['coin', 0.25] };
export function stepLife(dt, me, eye) {
  if ((slow -= dt) < 0) { slow = 0.3; let n = 0; for (const t of W.trees) if (!t.state && Math.abs(t.x - me.x) < 15 && Math.abs(t.z - me.z) < 15) n++; wood = clamp(n / 14, 0, 1); room = G.buildings.find(b => b.done && !BP[b.type].small && !BP[b.type].flat && inside(b, me.x, me.z));
    const lake = clamp(1 - (Math.hypot((me.x + 62) / 1.15, me.z - 48) - 24) / 30, 0, 1), near = (t, r) => G.buildings.reduce((m, b) => b.done && b.type === t ? Math.max(m, by(b, me, r)) : m, 0), up = !isNight(); about = { lake, tavern: near('tavern', 9) };
    ambience({ cave: W.cave, high: clamp((eye.y - 6) / 20, 0, 1), wood: wood * (room ? 0.3 : 1), lake: lake * (room ? 0.3 : 1), fire: Math.max(by(FIRE, me, 3.2), near('kiln', 4) * 0.7, room && (BP[room.type].cap || BP[room.type].own) && room.lv > 2 ? 0.35 : 0), spray: near('fountain', 6), crowd: up && G.people.length > 3 ? Math.max(about.tavern * clamp((G.hour - 10) / 6, 0.2, 1), near('market', 9) * 0.7) : 0, night: isNight() ? 1 : clamp((G.hour - 18.5) / 2, 0, 1), room: room ? (BP[room.type].ruin || room.type === 'chapel' ? 1 : 0.4) : 0 });
  }
  if (W.cave > 0.3) { if ((birdT -= dt) < 0) { birdT = 5 + R() * 9; play('bat', 0.5, R() * 1.6 - 0.8); } return; } const side = () => R() * 1.7 - 0.85;
  if ((birdT -= dt) < 0) { const h = G.hour, dawn = h > 5.2 && h < 8.5; // each hour has its singers
    if (h > 21 || h < 5) { birdT = 4 + R() * 9; const s = R(); play(about.lake > 0.3 && s < 0.6 ? 'frog' : s < 0.8 ? 'owl' : s < 0.86 && !G.people.length ? 'wolf' : 'fox', 0.4 + R() * 0.4, side()); } else { birdT = (dawn ? 0.7 : 2) + R() * (dawn ? 2 : 6) * (1.4 - wood * 0.7); play(about.lake > 0.5 && R() < 0.3 ? one(['quack', 'frog', 'plop']) : one(wood > 0.35 ? ['bird', 'robin', 'tit', 'blackbird', 'cuckoo', 'pecker', 'dove', 'squirrel', 'robin'] : ['bird', 'sparrow', 'robin', 'blackbird', 'sparrow', 'crow', 'bee']), (0.35 + R() * 0.65) * (room ? 0.4 : 1), side()); } }
  { const h = Math.floor(G.hour); if (h !== bellAt) { if (bellAt >= 0) { if (h === 6 && has('coop')) play('rooster', 0.7, side()); const b = G.buildings.find(b => b.done && ['tower', 'chapel', 'abbey'].includes(b.type)); if (b && [7, 12, 18].includes(h)) for (let i = 0; i < 3; i++) setTimeout(() => play(b.type === 'tower' ? 'knell' : 'toll', 0.25 + by(b, me, 40) * 0.7, pan(b)), i * 1500); } bellAt = h; } }
  if ((townT -= dt) < 0) { townT = 1.2 + R() * 2.6; const l = G.buildings.filter(b => b.done && VOICES[b.type] && Math.hypot(b.x - me.x, b.z - me.z) < 32); if (l.length && (!isNight() || R() < 0.15)) { const b = one(l), [s, v] = VOICES[b.type]; if (s !== 'anvil' || G.people.length > 2) play(s, v * by(b, me, 9), pan(b)); }
    const home = isNight() && G.buildings.find(b => b.done && BP[b.type].cap && Math.hypot(b.x - me.x, b.z - me.z) < 9 && G.people.some(v => v.hidden && v.home === b.id)); if (home && R() < 0.5) play('snore', 0.7 * by(home, me, 4), pan(home));
    const v = one(G.people.filter(v => !v.hidden && Math.hypot(v.x - me.x, v.z - me.z) < 18)); if (v && R() < 0.3 && !(v.speak > performance.now())) play(v.mood > 70 ? one(['tune', 'tune', 'laugh']) : v.mood < 40 ? 'cough' : one(['tune', 'cough']), 0.7 * by(v, me, 5), pan(v)); }
  for (const v of G.people) { if (v.hidden) continue; const d = Math.hypot(v.x - me.x, v.z - me.z); if (d > 9) { v.trod = 0; continue; }
    if (v.anim === 'walk') { const s = Math.floor(v.phase / Math.PI); if (v.trod && s !== v.trod) play(underfoot(v), 0.55 / (1 + (d / 3.5) ** 2), pan(v)); v.trod = s; } // their footsteps
    if (d < 3.4 && !v.partner && !v.eating && G.time > (v.greet ??= G.time + R() * 4) && !ui.panel) { v.greet = G.time + 70 + R() * 90; const t = passing(v), n = 0.8 + t.length * 0.05; v.speak = performance.now() + n * 900; bubble(v, t, n + 0.6); chatter(v, t, 0.4, pan(v)); } } // a word as you go by
}
