// The player: looking, walking, carrying, chopping, sawing and nailing. Runs the frame loop.
import { T, M, initMaterials, night, wind, boxGeo, logGeo, quality as Q0 } from './gfx.js';
import { GEO, initShapes } from './shapes.js';
import { SKILLS, GIGS, lvl, levelAt, carryScale, paceScale } from './skills.js';
import { W, JETTY, initWorld, heightAt, updateSky, nearWoods, setShadow, EDGE, WATER } from './world.js';
import { BP, stagesOf, costOf } from './blueprints.js';
import * as S from './sim.js';
import { handGeometry, sleeveGeometry } from './sculpt.js';
import { initScene, drawScene, burst, ghostSite, ghostBuilding, ghostStrip, ghostMarked } from './scene.js';
import { ui, initUi, hud, open, close, toast, keys, bubble } from './ui.js';
import { startAudio, setVolume, play, audio } from './audio.js';
import { initPlaces, stepPlaces, confine, inCave, targets, word, act as touch, hitGem, PLACES, pos, chests, gems, lost } from './places.js';
import { initWild, stepWild, setPan, creatures, pet, startle } from './wild.js';
import { initQuests, stepQuests, pickUp, meetStray, accept, finish } from './quests.js';
import { voice, chatter, speak, gossip } from './voices.js';
import { initLife, stepLife, underfoot } from './ambient.js';
import { clamp, lerp, smooth } from './util.js';

const { G, limit, PILES, BENCH, TENT, PLURAL, count } = S, KEY = 'first-timber-1', $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* same */ } } };
ui.touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; document.body.classList.toggle('touch', ui.touch);
const set0 = (() => { try { return JSON.parse(store.get(KEY + '-set')) || {}; } catch { return {}; } })(); ui.look = set0.look || 1; ui.vol = set0.vol ?? 0.7; ui.q = set0.q || (ui.touch ? 'low' : 'high'); ui.talk = voice.mode = set0.talk || 'spoken'; voice.vol = ui.vol; setVolume(ui.vol);

const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: ui.q === 'high', powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(72, 1, 0.05, 900); cam.rotation.order = 'YXZ'; scene.add(cam);
let scale = 1; function quality() { renderer.setPixelRatio(Math.min(devicePixelRatio, ui.q === 'high' ? 1.75 : 1.1) * scale); setShadow(ui.q === 'high' ? 2048 : 1024); resize(); }
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 84 : 72; cam.updateProjectionMatrix(); }
Q0.fine = ui.q !== 'low'; initMaterials(); initShapes(); initWorld(scene, ui.q === 'low'); S.initSim(scene); initScene(scene); initUi(); quality(); addEventListener('resize', resize);
let saved = null; try { const s = JSON.parse(store.get(KEY)); if (s?.v === 1) { S.load(s); saved = s; } } catch (e) { console.warn('Could not read the save', e); }
initPlaces(scene); initWild(scene, ui.q === 'low'); initQuests(); S.hooks.gossip = gossip;

// ---------- the player ----------
const P = { x: G.player.x, z: G.player.z, y: 0, vy: 0, yaw: G.player.yaw || 0, pitch: 0, carry: G.player.carry || null, bob: 0, air: false, vx: 0, vz: 0 }; P.y = S.floorAt(P.x, P.z);
const K = {}, input = { hit: false, use: false, usePress: false, mx: 0, mz: 0, run: false }; let playing = false, plan = null, swing = null, gig = null, sawT = 0, pullT = 0, tgt = {}, dark = 0, asleep = 0;
const eye = new T.Vector3(), dir = new T.Vector3(), V = new T.Vector3();
const tools = {}; { const hand = new T.Group(); cam.add(hand); tools.hand = hand;
  const plankM = new T.MeshStandardMaterial({ color: 0xa87444, roughness: 0.9 }), skin = new T.MeshStandardMaterial({ color: 0xd9a47a, roughness: 1 }), sleeve = new T.MeshStandardMaterial({ color: 0x4d6b3c, roughness: 1 });
  const Q90 = Math.PI / 2, toolM = { cyl: M.haft = new T.MeshStandardMaterial({ color: 0xa87444, roughness: 0.75 }) };
  const handG = handGeometry(0.0085), sleeveG = sleeveGeometry(0.018);
  const mk = (n, ...parts) => { const g = new T.Group(); for (const [m, sx, sy, sz, x, y, z, rx = 0, rz = 0] of parts) { const b = typeof m === 'string' ? new T.Mesh(GEO[m], toolM[m] || M[m]) : new T.Mesh(boxGeo, m); b.scale.set(sx, sy, sz); b.position.set(x, y, z); b.rotation.set(rx, 0, rz); if (m === 'axehead' || m === 'pickhead') b.rotation.y = -Q90; g.add(b); }
    g.add(new T.Mesh(sleeveG, sleeve), new T.Mesh(handG, skin)); g.scale.setScalar(0.72); g.visible = false; hand.add(g); tools[n] = g; };
  mk('axe', ['cyl', 0.04, 0.64, 0.052, 0, 0.12, 0], ['axehead', 0.24, 0.24, 0.05, 0, 0.38, -0.08]); mk('hammer', ['cyl', 0.036, 0.4, 0.042, 0, 0.05, 0], [M.metal, 0.05, 0.06, 0.1, 0, 0.26, 0], [M.metal, 0.075, 0.08, 0.06, 0, 0.26, -0.08], [M.metal, 0.03, 0.05, 0.09, 0, 0.27, 0.08, 0.2]);
  mk('pick', ['cyl', 0.04, 0.64, 0.05, 0, 0.12, 0], ['pickhead', 0.62, 0.15, 0.05, 0, 0.4, 0]); mk('saw', [plankM, 0.04, 0.13, 0.12, 0, -0.06, 0], [M.metal, 0.008, 0.12, 0.62, 0, -0.05, -0.36]);
  tools.load = new T.Group(); tools.load.scale.setScalar(0.62); cam.add(tools.load); }
let loadKey = '';
function drawLoad() { // what is under your left arm
  const c = P.carry, k = c ? c.r + c.n : ''; if (k === loadKey) return; loadKey = k; tools.load.clear(); if (!c) return; const add = (geo, m, s, p, ry = 0) => { const b = new T.Mesh(geo, m); b.scale.set(...s); b.position.set(...p); b.rotation.y = ry; tools.load.add(b); };
  for (let i = 0; i < Math.min(c.n, 16); i++) { // a big load is drawn no higher than you can see over
    if (c.r === 'log') { if (i < 6) add(logGeo, M.bark, [1.7, 0.2, 0.2], [(i % 3) * 0.2 + (i > 2 ? 0.1 : 0) - (c.n > 2 ? 0.1 : 0), i > 2 ? 0.17 : 0, 0], Math.PI / 2); } else if (c.r === 'plank') add(boxGeo, M.plank, [0.17, 0.032, 1.7], [(i % 2) * 0.18, (i >> 1) * 0.04, 0]);
    else if (c.r === 'stone') add(GEO.rock, M.rock, [0.16, 0.13, 0.16], [(i % 2) * 0.18, (i >> 2) * 0.15, -((i >> 1) % 2) * 0.18], i * 0.3); else if (c.r === 'brick') add(boxGeo, M.brick, [0.17, 0.07, 0.09], [(i % 2) * 0.18, (i >> 2) * 0.075, -((i >> 1) % 2) * 0.1]); else if (i < 9) { const fc = { berry: 0xb8202c, veg: [0xe08030, 0x6a9a3c][i % 2], grain: 0xd9a050, bread: 0xc88a48, fruit: 0xc8402c, egg: 0xf4e8d4, fish: 0x9ab4c0 }[c.kind || 'berry']; if (!i) { add(GEO.basket, M.basket, [0.4, 0.17, 0.34], [0.1, 0, 0]); tools.load.children.at(-1).material = new T.MeshStandardMaterial({ color: 0xc8a064, vertexColors: true, roughness: 1 }); } const b = new T.Mesh(new T.SphereGeometry(0.045, 8, 6), new T.MeshStandardMaterial({ color: fc, roughness: 0.4 })); b.position.set((i % 3) * 0.09, 0.08, -0.08 + (i / 3 | 0) * 0.08); tools.load.add(b); }
  }
}
// distance from a point to where you are looking, or -1 if out of reach
function aim(x, y, z, reach, wide) { V.set(x - eye.x, y - eye.y, z - eye.z); const d = V.length(); if (d > reach) return -1; const t = V.dot(dir); if (t < 0.05 && d > 1) return -1; const off = Math.sqrt(Math.max(0, d * d - t * t)); return off < wide ? off / wide + d * 0.12 : -1; }
function rayBox(b, p) { // look ray against a part's bounds, in the building's own space
  const [ox, oz] = S.toLocal(b, eye.x, eye.z), [ax, az] = S.toLocal(b, eye.x + dir.x, eye.z + dir.z), o = [ox, eye.y - b.y, oz], d = [ax - ox, dir.y, az - oz]; let t0 = 0, t1 = 7.5;
  for (let i = 0; i < 3; i++) { const q = d[i] || 1e-6; let a = (p.lo[i] - o[i]) / q, c = (p.hi[i] - o[i]) / q; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return -1; } return t0;
}
function findTargets() {
  const near = (x, z, r) => Math.abs(x - eye.x) < r && Math.abs(z - eye.z) < r; let hit = null, hs = 9, use = null, us = 9; const H = (s, o) => { if (s >= 0 && s < hs) { hs = s; hit = o; } }, U = (s, o) => { if (s >= 0 && s < us) { us = s; use = o; } };
  for (const t of W.trees) if (!t.state && near(t.x, t.z, 3.2)) { const y = clamp(eye.y + dir.y * 1.5, t.y + 0.2, t.y + 3.4); H(aim(t.x, y, t.z, 3.1, 0.75), { k: 'tree', t }); }
  for (const r of W.rocks) if (r.left > 0 && near(r.x, r.z, 4)) H(aim(r.x, heightAt(r.x, r.z) + 0.5, r.z, 3.6, 1.2), { k: 'rock', r });
  let site = null, sd = 1e9; for (const b of G.buildings) if (S.isSite(b)) { const [w, d] = S.dims(b.type, b.r), e = Math.hypot(Math.max(0, Math.abs(b.x - eye.x) - w), Math.max(0, Math.abs(b.z - eye.z) - d)); if (e < 5.5) { const c = e + Math.hypot(b.x - eye.x - dir.x * 3, b.z - eye.z - dir.z * 3) * 0.2; if (c < sd) { sd = c; site = b; } } }
  let part = null; if (site) { const ps = S.openParts(site), live = site.loose ? ps.filter(p => site.loose === p.i + 1) : ps; let best = 1e9;
    for (const p of live) { const t = rayBox(site, p), want = site.loose || p.pieces[site.n[p.i]]?.r === P.carry?.r ? 0 : 3; let s; if (t >= 0) s = t * 0.3 + want; else { const q = S.piecePos(site, p, site.n[p.i]); V.set(q.x - eye.x, q.y - eye.y, q.z - eye.z); const l = V.length(); s = 4 + Math.acos(clamp(V.dot(dir) / l, -1, 1)) * 4 + l * 0.1 + want; } if (s < best) { best = s; part = p; } }
    const [w, d] = S.dims(site.type, site.r), inside = Math.abs(eye.x - site.x) < w && Math.abs(eye.z - site.z) < d; if (part && (best < 7.5 + (inside ? 6 : 0)) && (!hit || hs > 0.9)) hit = { k: 'site', b: site, p: part }; }
  for (const t of G.items) if (near(t.x, t.z, 3)) U(aim(t.x, S.floorAt(t.x, t.z) + 0.15, t.z, 3, 0.9), { k: 'item', t });
  for (const b of W.bushes) if (b.full && !b.gone && near(b.x, b.z, 3)) U(aim(b.x, heightAt(b.x, b.z) + 0.4, b.z, 2.9, 0.8), { k: 'bush', b });
  for (const v of G.people) if (!v.hidden && near(v.x, v.z, 3.5)) U(aim(v.x, S.floorAt(v.x, v.z) + 1.2, v.z, 3.4, 0.7), { k: 'person', v });
  for (const [r, p] of Object.entries(PILES)) if (near(p.x, p.z, 3.6)) U(aim(p.x, heightAt(p.x, p.z) + 0.5, p.z, 3.5, 1.1), { k: 'pile', r });
  U(aim(BENCH.x, heightAt(BENCH.x, BENCH.z) + 0.95, BENCH.z, 3.1, 1.15), { k: 'bench' }); U(aim(TENT.x, heightAt(TENT.x, TENT.z) + 0.8, TENT.z + 0.8, S.manor() ? 0 : 4, 1.4), { k: 'tent' });
  targets(eye, aim, U, H); for (const o of creatures()) if ((o.pet || o.stray && !o.tame) && near(o.x, o.z, 3)) U(aim(o.x, S.floorAt(o.x, o.z) + 0.4, o.z, 3, 0.8), { k: 'pet', o });
  U(aim(S.BLOCK.x, heightAt(S.BLOCK.x, S.BLOCK.z) + 0.6, S.BLOCK.z, 2.9, 0.8), { k: 'gig', g: 'block' }); U(aim(JETTY.x0 + 0.8, JETTY.y + 0.6, 48.2, 3.8, 1.5), { k: 'gig', g: 'fish' });
  for (const b of G.buildings) if (b.done && (BP[b.type].cap || BP[b.type].own || BP[b.type].store || BP[b.type].hold || gigOf(b)) && near(b.x, b.z, 9 + BP[b.type].w / 2)) { if (BP[b.type].own) { const [u, w, h] = BP[b.type].bed, [bx, bz] = S.toWorld(b, u, w); U(aim(bx, b.y + h, bz, 3.4, 1.2), { k: 'home', b }); } const [x, z] = S.toWorld(b, 0, BP[b.type].front || BP[b.type].d / 2); const s = aim(x, b.y + 1.2, z, 3.6, 1.2); if (BP[b.type].cap || BP[b.type].own || BP[b.type].store || gigOf(b)) U(s < 0 ? -1 : s + 0.3, gigOf(b) ? { k: 'gig', g: gigOf(b), b } : { k: BP[b.type].store ? 'store' : 'home', b }); for (const h of BP[b.type].hold || []) { const [hx, hz] = S.toWorld(b, h.x, h.z); U(aim(hx, b.y + 0.5, hz, 3.2, 1), { k: 'hold', b, r: h.r }); } for (const [u, w, r] of BP[b.type].bays || []) if (S.heldAt(b, r)) { const [hx, hz] = S.toWorld(b, u, w); U(aim(hx, b.y + 0.7, hz, 3.2, 1), { k: 'hold', b, r }); } if (gigOf(b) && INSIDE[b.type] !== undefined) { const [ix, iz] = S.toWorld(b, INSIDE[b.type], -1.4), q = aim(ix, b.y + 1.2, iz, 3.4, 1.4); U(q, { k: 'gig', g: b.type, b }); } }
  let near1 = null, nd = 1e9;  const ax = eye.x + dir.x * 2.2, az = eye.z + dir.z * 2.2; for (const b of G.buildings) if (b.done && !BP[b.type].small) { const [w, d] = S.dims(b.type, b.r), inn = (x, z, m) => Math.abs(b.x - x) < w + m && Math.abs(b.z - z) < d + m; if (inn(eye.x, eye.z, 0) || inn(ax, az, 0.4)) { const e = Math.hypot(b.x - eye.x, b.z - eye.z); if (e < nd) { nd = e; near1 = b; } } }
  tgt = { hit, use, site, near: near1 };
}
const E = t => ui.touch ? `<kbd>Use</kbd> ${t}` : `<kbd>E</kbd> ${t}`, L = t => ui.touch ? `<kbd>Hit</kbd> ${t}` : `<kbd>Click</kbd> ${t}`;
const NEAR = ['pile', 'store', 'hold'], from = u => u.k === 'pile' ? null : u.b;
function elsewhere(r) { const b = G.buildings.filter(b => S.heldAt(b, r) > 0).sort((a, c) => S.heldAt(c, r) - S.heldAt(a, r))[0]; return b ? `. There ${S.heldAt(b, r) === 1 || r === 'stone' || r === 'food' ? 'is' : 'are'} ${count(r, S.heldAt(b, r))} at ${S.placeName(b)}` : ''; }
function wanted(at) { const s = G.buildings.filter(S.isSite).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); for (const b of s) { const r = S.usable(b).find(k => S.heldAt(at, k) > 0); if (r) return r; } return S.RES.find(r => r !== 'food' && S.heldAt(at, r) > 0) || (S.heldAt(at, 'food') ? 'food' : undefined); }
function stripText() { // how big it is so far, and what it will take
  const t = plan.tiles, ok = t.filter(q => !q.bad), bp = BP[plan.type], cost = Object.entries(costOf(plan.type)).map(([r, n]) => count(r, n * ok.length)).join(' and '), size = bp.area ? `${plan.nx * bp.w} by ${plan.nz * bp.d} m` : `${plan.nx * bp.w} m`, hit = ui.touch ? '<kbd>Hit</kbd>' : '<kbd>Click</kbd>', off = ui.touch ? '' : ' <kbd>B</kbd> Cancel';
  if (!plan.a) return ok.length ? `${hit} Start here${bp.line && !ui.touch ? ' <kbd>R</kbd> Turn' : ''}${off}` : `<em>${t[0].bad}</em>`;
  return `${ok.length ? `${hit} Lay it to here. ${size}, ${cost}` : `<em>${t[0].bad}</em>`}${ok.length && ok.length < t.length ? `<br><em>${t.length - ok.length} blocked, and left out</em>` : `<br>Look or walk to stretch it${ui.touch ? '' : '. <kbd>B</kbd> Start again'}`}`;
}
const bedtime = () => G.hour >= 19 || G.hour < 6;
function promptText() {
  if (gig) return '';
  if (plan?.tiles) return stripText(); if (plan) return plan.bad ? `<em>${plan.bad}</em>` : ui.touch ? '<kbd>Hit</kbd> Mark it out here' : '<kbd>Click</kbd> Mark it out here <kbd>R</kbd> Turn <kbd>B</kbd> Cancel';
  const u = tgt.use, h = tgt.hit, c = P.carry, out = [];
  if (u) {
    if (u.k === 'item') out.push(c && c.r !== u.t.r ? `Put down the ${PLURAL[c.r]} first` : c && c.n >= limit(c.r) ? 'Your arms are full' : E(`Pick up the ${u.t.r}`)); else if (u.k === 'bush') out.push(c && (c.r !== 'food' || c.n >= limit('food')) ? 'Your hands are full' : E('Pick the berries')); else if (u.k === 'person') out.push(E(u.v.wish ? (c?.r === u.v.wish.r && c.n >= u.v.wish.n ? `Give ${u.v.name} ${count(c.r, u.v.wish.n)}` : `Talk to ${u.v.name}, who wants ${count(u.v.wish.r, u.v.wish.n)}`) : u.v.done ? `Tell ${u.v.name} the news` : u.v.offer ? `${u.v.name} has something to ask you` : `Talk to ${u.v.name}`));
    else if (word(u)) out.push(E(word(u))); else if (u.k === 'pet') out.push(E(u.o.stray ? `Call the ${u.o.sort}` : `${u.o.sort === 'cat' ? 'Stroke' : 'Pat'} the ${u.o.sort}`));
    else if (NEAR.includes(u.k)) { const b = from(u), r = u.r || wanted(b); if (c) out.push(S.capAt(b, c.r) ? E(`Put down ${count(c.r, c.n)}`) : `${BP[b.type].name}: no place here for ${PLURAL[c.r]}`); else if (r && S.heldAt(b, r)) out.push(E(`Take ${PLURAL[r]}${b ? ` (${S.heldAt(b, r)} here)` : ''}`)); else out.push(u.k === 'store' ? 'Nothing stored here yet' : `${b ? `No ${PLURAL[u.r]} here yet` : `The ${u.r} pile is empty`}${elsewhere(u.r)}`); }
    else if (u.k === 'bench') { if (c?.r === 'log') out.push(E(`Put ${count('log', c.n)} on the bench`)); else if (G.bench || G.stock.log) out.push(E('Hold to saw planks')); else out.push('Bring logs here to saw into planks'); }
    else if (u.k === 'tent' && bedtime()) out.push(E('Sleep until morning')); else if (u.k === 'home') out.push(E(G.homeId === u.b.id ? (bedtime() ? 'Go home to bed' : 'Your home') : u.b.let ? 'See to this home' : 'Rent out this home')); else if (u.k === 'gig') { const bad = gigProblem(u.g); out.push(bad ? `${GIGS[u.g].name}: ${bad}` : E(GIGS[u.g].name)); }
  }
  if (h && !(h.b && !S.isSite(h.b))) { if (h.k === 'tree') out.push(L('Chop')); else if (h.k === 'rock') out.push(L('Break stone')); else if (h.k === 'gem') out.push(L('Break off the crystal')); else { const w = h.p.pieces[Math.min(h.b.n[h.p.i], h.p.pieces.length - 1)].r, g = S.currentStage(h.b); if (h.b.loose) out.push(L('Nail it down')); else if (c?.r === w) out.push(L(`${g.name}`)); else if (!(u && u.k !== 'home')) out.push(`${g.name}: bring ${PLURAL[w]} (${h.p.pieces.length - h.b.n[h.p.i]} for this part)`); } }
  if (tgt.near && out.length < 2 && u?.k !== 'home' && !tgt.site) out.push(ui.touch ? `${BP[tgt.near.type].name}, level ${tgt.near.lv}` : `<kbd>U</kbd> ${BP[tgt.near.type].name}, level ${tgt.near.lv}`);
  return out.slice(0, 2).join('<br>');
}
function giveCarry(r, n, kind) { kind = P.carry?.kind || kind; P.carry = { r, n: (P.carry?.n || 0) + n, ...(kind ? { kind } : {}) }; play('pick'); }
function putAway(b) { const c = P.carry, left = S.putAt(b, c.r, c.n, c.kind); if (left === c.n) { toast(b ? S.capAt(b, c.r) ? `No more room here for ${PLURAL[c.r]}` : `There is no place here for ${PLURAL[c.r]}` : `The ${c.r} pile is full. Storehouses and warehouses make more room.`); play('no'); return; } P.carry = left ? { ...c, n: left } : null; play('put'); }
function use() {
  if (plan) return; const u = tgt.use, c = P.carry; if (!u) return;
  if (u.k === 'item') { if (c && (c.r !== u.t.r || c.n >= limit(c.r))) return play('no'); G.items.splice(G.items.indexOf(u.t), 1); giveCarry(u.t.r, 1); }
  else if (u.k === 'bush') { if (c && (c.r !== 'food' || c.n >= limit('food'))) return play('no'); S.pickBush(u.b); giveCarry('food', Math.min(3 + Math.floor(lvl(G.me, 'farming') / 12), limit('food') - (c?.n || 0)), 'berry'); S.gain('farming', 2); } else if (u.k === 'person') { u.v.ang = Math.atan2(P.x - u.v.x, P.z - u.v.z); if (u.v.wish && c?.r === u.v.wish.r && c.n >= u.v.wish.n) handOver(u.v); else show('people', u.v.id); }
  else if (u.k === 'ruin') show('ruin', u.b); else if (u.k === 'lost') { pickUp(u.l); play('find', 0.7); } else if (u.k === 'pet') u.o.stray ? (meetStray(u.o), pet(u.o)) : pet(u.o); else if (word(u)) { const t = touch(u); if (t) toast(t); }
  else if (NEAR.includes(u.k)) { const b = from(u); if (c) return putAway(b); const r = u.r || wanted(b), kind = r === 'food' ? S.topFood() : undefined, n = r ? S.take(r, limit(r), b) : 0; if (!n) return play('no'); giveCarry(r, n, kind); }
  else if (u.k === 'bench' && c?.r === 'log') { G.bench += c.n; P.carry = null; play('put'); input.use = false; } else if (u.k === 'tent' && bedtime()) goSleep(false); else if (u.k === 'home') { if (G.homeId === u.b.id && bedtime()) goSleep(true); else show('home', u.b); } else if (u.k === 'gig') startGig(u.g, u.b);
}
function goSleep(home) { asleep = 1; G.bedAt = home; play('hello'); }
function handOver(v) { const w = v.wish, pay = S.grant(v, P.carry); if (!pay) return play('no'); P.carry = P.carry.n > w.n ? { ...P.carry, n: P.carry.n - w.n } : null; toast(`${v.name} pays you ${pay} coins for the ${PLURAL[w.r]}`); }
// ---------- paid work: stop the marker in the yellow ----------
const INSIDE = { smith: 2.2, tavern: -1, bakery: 2, loom: -1.6, school: 0, pottery: -1.9, apothecary: -1.2 }; // work that can also be started indoors, and how far along the back wall
const gigOf = b => { const g = GIGS[b.type] ? b.type : BP[b.type].as || b.type; return GIGS[g] ? g : ''; };
const gigProblem = g => { const d = GIGS[g]; for (const r in d.uses || {}) if (G.stock[r] < d.uses[r]) return `needs ${PLURAL[r]} in the pile`; return d.gives && G.stock[d.gives] >= S.capacity(d.gives) ? d.gives === 'water' ? 'every barrel is full' : `the ${d.gives} pile is full` : g === 'block' && !G.people.length ? 'nobody here to buy it yet' : ''; };
function aimGig() { const d = GIGS[gig.g], l = lvl(G.me, d.skill); gig.w = 0.15 + l * 0.0013; gig.z = d.fill ? 0.55 + Math.random() * (0.42 - gig.w) : 0.05 + Math.random() * (0.9 - gig.w); gig.t = 0; gig.v = (d.fill ? 0.62 : 0.85) + Math.min(gig.run, 12) * 0.05; gig.d = d.fill || Math.random() < 0.5 ? 0 : 1; }
function startGig(g, b) { const bad = gigProblem(g); if (bad) { toast(`${GIGS[g].name}: ${bad}`); return play('no'); } gig = { g, b, more: S.bonus(b), run: 0, sum: 0, got: 0, held: true, rest: 0, note: '', good: 0 }; aimGig(); play('put'); }
function stopGig() { if (!gig) return; const d = GIGS[gig.g]; if (gig.got) toast(`${d.name}: ${d.coins ? `${gig.got} coin${gig.got === 1 ? '' : 's'} earned` : `${count(d.gives, gig.got)} ${d.gives === 'water' ? 'in the barrels' : 'for the pile'}`}`); gig = null; input.hit = input.use = false; }
const gigPos = () => { if (GIGS[gig.g].fill) return Math.min(1, gig.t); const p = (gig.t + gig.d) % 2; return p < 1 ? p : 2 - p; };
function workGig(dt) {
  const d = GIGS[gig.g], down = input.hit || input.use || K.Space; input.usePress = false; if (gig.rest > 0) { gig.rest -= dt; if (gig.rest <= 0) { const bad = gigProblem(gig.g); if (bad) { toast(`${d.name}: ${bad}`); return stopGig(); } aimGig(); } gig.held = down; return; }
  gig.t += dt * gig.v; const p = gigPos(), late = d.fill && gig.t > 1;
  if (down && !gig.held || late) { const off = Math.abs(p - gig.z - gig.w / 2) / (gig.w / 2), hit = !late && off <= 1, best = hit && off < 0.36; gig.p = p; gig.rest = 0.42; gig.good = hit ? best ? 2 : 1 : -1; if (d.tool) swing = { t: 0, h: null, len: 0.45, done: false };
    if (hit) { gig.run++; const l = lvl(G.me, d.skill), n = (d.coins || d.n) * (best ? 1.5 : 1) * (1 + Math.min(gig.run, 12) * 0.08) * (1 + (l - 1) * 0.01) * gig.more; gig.sum += n; for (const r in d.uses || {}) S.take(r, d.uses[r]); const whole = Math.floor(gig.sum); gig.sum -= whole; gig.got += whole; if (d.coins) G.coins += whole; else S.addStock(d.gives, whole, d.kind || BP[gig.b?.type]?.grows || (Math.random() < 0.5 ? 'veg' : 'grain'), gig.b); S.gain(d.skill, best ? 2.4 : 1.6); play(d.sound); if (d.coins && whole && d.sound !== 'coin') play('coin', 0.5); burst(eye.x + dir.x * 1.6, eye.y + dir.y * 1.6 - 0.2, eye.z + dir.z * 1.6, best ? 10 : 5, { fish: 0x9fd4e0, pump: 0x9fd4e0, coop: 0xf4e8d4, loom: 0xc8402c, bakery: 0xe8c890, school: 0xf4f0e4, tavern: 0xf4e0a0, block: 0xe8c890, smith: 0xff9a30, kiln: 0xff9a30 }[gig.g] || 0xffd54a, 2.2, 0.05); }
    else { gig.run = 0; play('no'); } }
  gig.held = down;
}
function strike() { // the moment the tool lands
  const h = swing.h, face = Math.atan2(dir.x, dir.z); if (!h) return;
  if (h.k === 'gem') { hitGem(h.g, 1 + (lvl(G.me, 'mining') - 1) * 0.02); S.gain('mining', 1.5); } else if (h.k === 'tree') { S.hitTree(h.t, face, (has15() ? 1.5 : 1) * (1 + (lvl(G.me, 'woodcutting') - 1) * 0.02)); S.gain('woodcutting', 1); } else if (h.k === 'rock') { const n = S.hitRock(h.r, 1 + (lvl(G.me, 'mining') - 1) * 0.02); S.gain('mining', 1.5); for (let i = 0; i < n; i++) S.dropItem('stone', h.r.x - Math.sin(face) * 1.5 + (Math.random() - 0.5), h.r.z - Math.cos(face) * 1.5 + (Math.random() - 0.5)); }
  else if (h.k === 'site') { const { b, p } = h; if (!S.isSite(b) || !G.buildings.includes(b)) return; const q = S.piecePos(b, p, b.loose ? b.n[p.i] - 1 : b.n[p.i]);
    if (b.loose) { if (b.loose === p.i + 1) { S.gain('building', 0.5); S.nailPiece(b, p); S.cue('hammer', q); } } else if (p.pieces[b.n[p.i]] && P.carry?.r === p.pieces[b.n[p.i]].r) { const one = has15() || lvl(G.me, 'building') >= 40; S.gain('building', one ? 1.5 : 1); S.putPiece(b, p, !one); S.cue(one ? 'hammer' : 'put', q); if (--P.carry.n < 1) P.carry = null; } else play('no', 0.7); }
}
const has15 = () => S.has('smith');
function drop() { const c = P.carry; if (!c) return; for (let i = 0; i < c.n; i++) S.dropItem(c.r, P.x + dir.x * 1.6 + (i % 3 - 1) * 0.3, P.z + dir.z * 1.6 + (i / 3 | 0) * 0.3, P.yaw); P.carry = null; play('put'); }
function planSpot() { const type = plan.type, snap = BP[type].small && !BP[type].flat ? 0.5 : 1; let d = 3; while (d < 26 && eye.y + dir.y * d > heightAt(eye.x + dir.x * d, eye.z + dir.z * d)) d += 0.4; const [w, dd] = S.dims(type, plan.r); d = Math.max(d, BP[type].small ? 2 : Math.max(w, dd) + 3); const f = Math.hypot(dir.x, dir.z) || 1; plan.x = Math.round((eye.x + dir.x / f * d) / snap) * snap; plan.z = Math.round((eye.z + dir.z / f * d) / snap) * snap; plan.y = Math.max(-0.4, heightAt(plan.x, plan.z)); if (BP[type].area || BP[type].line) return stretch(eye.x + dir.x / f * d, eye.z + dir.z / f * d); plan.bad = S.placeProblem(type, plan.x, plan.z, plan.r) || ((BP[type].coins || 0) > G.coins ? 'Not enough coins' : ''); }
function stretch(x, z) { // a road, fence or hedge: from where it was started to where you are looking
  const p = plan, a = p.a || S.anchorFor(p.type, x, z), key = [a.x, a.z, Math.round(x), Math.round(z), p.a ? 1 : 0, p.r, G.buildings.length, clock | 0].join(); if (key === p.key) return; p.key = key;
  const s = S.strip(p.type, a, p.a ? x : a.x, p.a ? z : a.z, p.r); p.from = a; p.tiles = s.tiles; p.nx = s.nx; p.nz = s.nz; p.bad = s.tiles.some(t => !t.bad) ? '' : s.tiles[0].bad;
}
function placePlan() { if (plan.tiles) { if (plan.bad) return play('no'); if (!plan.a) { plan.a = plan.from; plan.key = ''; return play('put'); } const n = S.layStrip(plan.type, plan.tiles); play('put'); toast(n === 1 ? `${BP[plan.type].name} marked out` : `${BP[plan.type].name} marked out: ${plan.nx * BP[plan.type].w}${BP[plan.type].area ? ` by ${plan.nz * BP[plan.type].d}` : ''} metres`); plan.a = null; plan.key = ''; return; } if (plan.bad) { play('no'); return; } S.place(plan.type, plan.x, plan.z, plan.r); play('put'); toast(`${BP[plan.type].name} marked out`); if (!BP[plan.type].small) plan = null; }
const cancelPlan = all => { if (plan?.a && all !== true) { plan.a = null; plan.key = ''; return; } plan = null; $('planBtns').hidden = true; };

// ---------- controls ----------
let locked = false, dragLook = false, drag = null; const canvas = $('view');
function lock() { if (ui.touch || dragLook) return; try { const p = canvas.requestPointerLock(); p?.catch?.(() => { if (!lock.ever) dragLook = true; }); } catch { dragLook = true; } }
document.addEventListener('pointerlockerror', () => { if (!lock.ever) dragLook = true; });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (locked) lock.ever = true; else { input.hit = input.use = false; if (playing && !ui.panel) open('pause'); } });
function show(name, data) { if (!playing) return; stopGig(); input.hit = input.use = input.usePress = false; for (const k in K) K[k] = false; cancelPlan(true); open(name, data); if (locked) document.exitPointerLock(); }
ui.onHand = v => { close(); handOver(v); }; ui.carry = () => P.carry; ui.onSleep = () => { close(); goSleep(true); };
ui.onClose = () => { if (playing) lock(); }; ui.onBuild = t => { plan = { type: t, r: ((Math.round(P.yaw / (Math.PI / 2)) % 4) + 4) % 4, /* never negative, however far you have turned */ n: [], tint: 0 }; $('planBtns').hidden = !ui.touch; };
ui.onSay = (v, t) => { bubble(v, t, 4); speak(v, t); };
ui.onSet = (k, v) => { ui[k] = v; if (k === 'vol') { setVolume(v); voice.vol = v; } if (k === 'talk') voice.mode = v; if (k === 'q') { scale = 1; quality(); } store.set(KEY + '-set', JSON.stringify({ look: ui.look, vol: ui.vol, q: ui.q, talk: ui.talk })); };
let wiped = false; const snapshot = () => { G.player = { x: +P.x.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(2), carry: P.carry }; return JSON.stringify(S.save()); }, keep = () => { if (playing && !wiped) store.set(KEY, snapshot()); };
ui.getSave = snapshot; ui.putSave = t => { const s = JSON.parse(t); if (s.v !== 1 || !Array.isArray(s.b) || !Array.isArray(s.p)) throw 0; wiped = true; store.set(KEY, JSON.stringify(s)); location.reload(); }; ui.newGame = () => { wiped = true; store.del(KEY); location.reload(); };
const look = (dx, dy, k = 0.0022) => { P.yaw -= dx * k * ui.look; P.pitch = clamp(P.pitch - dy * k * ui.look, -1.5, 1.5); };
addEventListener('mousemove', e => { if (!playing || ui.panel) return; if (locked) look(clamp(e.movementX, -180, 180), clamp(e.movementY, -180, 180)); else if (drag) { look(e.movementX, e.movementY, 0.004); drag.d += Math.abs(e.movementX) + Math.abs(e.movementY); if (drag.d > 8) input.hit = false; } });
canvas.addEventListener('mousedown', e => { if (!playing || ui.panel || ui.touch) return; if (!locked && !dragLook) return lock(); if (e.button === 2) return plan ? cancelPlan() : undefined; if (dragLook) drag = { d: 0 }; if (plan) { if (!dragLook) placePlan(); return; } input.hit = true; });
addEventListener('mouseup', () => { if (drag && plan && drag.d < 8) placePlan(); drag = null; input.hit = false; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (plan && !ui.panel) plan.r = (plan.r + (e.deltaY > 0 ? 1 : 3)) % 4; }, { passive: true });
addEventListener('keydown', e => {
  if (e.target.matches?.('textarea,input,select')) return; const c = e.code; if (ui.panel) { if (ui.panel === 'build' && (c === 'ArrowLeft' || c === 'ArrowRight')) { e.preventDefault(); ui.turnTab(c === 'ArrowRight' ? 1 : -1); return; } if (c === 'Escape' || (c === 'KeyB' && ui.panel === 'build') || (c === 'KeyP' && ui.panel === 'people') || (c === 'KeyK' && ui.panel === 'skills') || (c === 'KeyJ' && ui.panel === 'journal') || (c === 'KeyU' && ui.panel === 'home')) { e.preventDefault(); close(); } return; } if (!playing) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault(); if (e.repeat) return; K[c] = true; if (gig && ['KeyG', 'Escape', 'KeyB', 'KeyP', 'KeyK', 'KeyJ'].includes(c)) { stopGig(); if (c === 'KeyG' || c === 'Escape') return; }
  if (c === 'KeyE') { input.usePress = true; input.use = true; } if (c === 'KeyF') { if (plan) placePlan(); else input.hit = true; } if (c === 'KeyG') drop(); if (c === 'KeyR' && plan) plan.r = (plan.r + 1) % 4; if (c === 'KeyB') plan ? cancelPlan() : show('build'); if (c === 'KeyP' || c === 'Tab') show('people'); if (c === 'KeyU' && tgt.near) show('home', tgt.near); if (c === 'KeyK') show('skills'); if (c === 'KeyJ') show('journal'); if (c === 'Escape') plan ? cancelPlan() : show('pause');
});
addEventListener('keyup', e => { K[e.code] = false; if (e.code === 'KeyE') input.use = false; if (e.code === 'KeyF') input.hit = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; input.hit = input.use = false; });
// touch
const touches = {}; canvas.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) touches[t.identifier] = { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, move: t.clientX < innerWidth * 0.42 }; }, { passive: false });
canvas.addEventListener('touchmove', e => { e.preventDefault(); if (!playing || ui.panel) return; for (const t of e.changedTouches) { const o = touches[t.identifier]; if (!o) continue; if (o.move) { const dx = t.clientX - o.sx, dy = t.clientY - o.sy, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 55); input.mx = dx / l * k; input.mz = dy / l * k; input.run = l > 85; const s = $('stick'); s.hidden = false; s.style.transform = `translate(${o.sx - 55}px,${o.sy - 55}px)`; s.firstElementChild.style.transform = `translate(${dx / l * k * 38}px,${dy / l * k * 38}px)`; } else look(t.clientX - o.x, t.clientY - o.y, 0.0055); o.x = t.clientX; o.y = t.clientY; } }, { passive: false });
for (const n of ['touchend', 'touchcancel']) canvas.addEventListener(n, e => { for (const t of e.changedTouches) { if (touches[t.identifier]?.move) { input.mx = input.mz = 0; input.run = false; $('stick').hidden = true; } delete touches[t.identifier]; } });
const btn = (id, down, up) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (playing && !ui.panel) down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => up?.()); };
btn('bHit', () => plan ? placePlan() : (input.hit = true), () => { input.hit = false; }); btn('bUse', () => { input.usePress = input.use = true; }, () => { input.use = false; }); btn('bJump', () => { K.Space = true; }, () => { K.Space = false; }); btn('bDrop', drop); btn('bStop', stopGig); btn('bPull', () => { K.KeyX = true; }, () => { K.KeyX = false; }); btn('bTurn', () => { if (plan) plan.r = (plan.r + 1) % 4; }); btn('bCancel', () => cancelPlan());
$('bBuild').onclick = () => show('build'); $('bPeople').onclick = () => show('people'); $('bUp').onclick = () => { if (tgt.near) show('home', tgt.near); }; $('bJournal').onclick = () => show('journal'); $('bSkills').onclick = () => show('skills'); $('bPause').onclick = () => show('pause');
// controller
let padWas = []; function pad() {
  const g = [...(navigator.getGamepads?.() || [])].find(g => g?.mapping === 'standard'); if (!g) return null; const b = g.buttons.map(b => b.pressed), was = padWas, hit = i => b[i] && !was[i], end = i => !b[i] && was[i]; padWas = b; const dz = v => Math.abs(v) < 0.16 ? 0 : v;
  if (!playing) { if (hit(0) || hit(9)) start(); return null; }
  if (ui.panel) { if (ui.panel === 'build' && (hit(4) || hit(5))) return ui.turnTab(hit(5) ? 1 : -1), null; const f = [...$('panel').querySelectorAll('button:not([disabled]),select,input')], i = f.indexOf(document.activeElement), d = hit(13) || hit(15) ? 1 : hit(12) || hit(14) ? -1 : 0; if (d && f.length) f[(i + d + f.length) % f.length].focus(); if (hit(0)) { const a = document.activeElement; if (a?.tagName === 'SELECT') { do a.selectedIndex = (a.selectedIndex + 1) % a.options.length; while (a.selectedOptions[0].disabled); a.dispatchEvent(new Event('change', { bubbles: true })); } else if ($('panel').contains(a)) a.click(); } if (hit(1) || hit(9)) close(); return null; }
  look(dz(g.axes[2]) * 16, dz(g.axes[3]) * 12, 0.0026); if (hit(7) || hit(2)) plan ? placePlan() : (input.hit = true); if (end(7) || end(2)) input.hit = false; if (hit(0)) K.Space = true; if (end(0)) K.Space = false; if (hit(5)) { if (plan) plan.r = (plan.r + 1) % 4; else input.usePress = input.use = true; } if (end(5)) input.use = false; if (hit(1)) gig ? stopGig() : plan ? cancelPlan() : drop(); if (hit(12)) show('skills'); if (hit(4) && tgt.near) show('home', tgt.near); if (hit(13)) K.KeyX = true; if (end(13)) K.KeyX = false; if (hit(3)) show('build'); if (hit(8)) show('people'); if (hit(9)) show('pause'); return { x: dz(g.axes[0]), z: dz(g.axes[1]), run: b[10] || b[6] };
}
function start() { if (playing) return; playing = true; $('start').hidden = true; $('hud').hidden = false; startAudio(); lock(); if (!saved) toast('You have a tent, an axe and a workbench. Everything else, you build.'); }
$('startBtn').onclick = start; $('startKeys').innerHTML = keys(); if (saved) { $('startBtn').textContent = 'Carry on'; $('startInfo').textContent = `Day ${G.day}, ${G.people.length} ${G.people.length === 1 ? 'person' : 'people'}, ${G.buildings.length} building${G.buildings.length === 1 ? '' : 's'}`; }

// ---------- every frame ----------
function movePlayer(dt, gp) {
  let mx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + input.mx + (gp?.x || 0), mz = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0) + input.mz + (gp?.z || 0); const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  const heavy = P.carry && (P.carry.r === 'log' || P.carry.r === 'stone') ? Math.min(1, 0.86 + lvl(G.me, 'strength') * 0.002) : 1, sp = (K.ShiftLeft || K.ShiftRight || input.run || gp?.run ? 7 : 4.3) * heavy * paceScale(lvl(G.me, 'athletics')), s = Math.sin(P.yaw), c = Math.cos(P.yaw), k = 1 - Math.exp(-dt * 12);
  P.vx = lerp(P.vx, (mx * c + mz * s) * sp, k); P.vz = lerp(P.vz, (mz * c - mx * s) * sp, k); const o = { x: P.x + P.vx * dt, z: P.z + P.vz * dt, y: P.y }; S.pushOut(o, 0.32);
  for (const t of W.trees) if (t.state === 0 || t.state === 1) { const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz), r = 0.6 * t.s; if (d < r && d > 0.001) { o.x = t.x + dx / d * r; o.z = t.z + dz / d * r; } } for (const t of W.rocks) if (t.left > 0) { const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz), r = t.s * (0.45 + 0.55 * t.left / 14) + 0.25; if (d < r && d > 0.001) { o.x = t.x + dx / d * r; o.z = t.z + dz / d * r; } }
  const deep = confine(o, P), e = Math.hypot(o.x, o.z); if (!deep && e > EDGE) { o.x *= EDGE / e; o.z *= EDGE / e; } if (S.floorAt(o.x, o.z) < WATER - 0.7 && heightAt(o.x, o.z) < heightAt(P.x, P.z)) { o.x = P.x; o.z = P.z; }
  const moved = Math.hypot(o.x - P.x, o.z - P.z); P.x = o.x; P.z = o.z; if (moved > 0.001) { const run = Math.hypot(P.vx, P.vz) > 5.2; S.gain('athletics', moved * (run ? 0.05 : 0.012)); if (P.carry) S.gain('strength', moved * 0.13 * Math.min(1, P.carry.n / limit(P.carry.r)) * ({ log: 1, stone: 1, brick: 0.9, plank: 0.8 }[P.carry.r] || 0.4)); }
  const g = S.floorAt(P.x, P.z, P.y); if (!P.air && K.Space) { P.vy = 4.8; P.air = true; play('jump'); } if (P.air) { P.vy -= 13 * dt; P.y += P.vy * dt; if (P.y <= g) { P.y = g; P.air = false; play(underfoot(P), 1.6); } } else P.y = lerp(P.y, g, 1 - Math.exp(-dt * 18));
  if (!P.air && moved > 0.004) { const b = P.bob; P.bob += moved * 1.9; if (Math.floor(b / Math.PI) !== Math.floor(P.bob / Math.PI)) play(underfoot(P)); }
}
function act(dt) {
  if (gig) workGig(dt); G.hand = gig?.g === 'pump' && gig.b ? { b: gig.b, k: gig.rest > 0 ? 0 : gigPos() } : null;
  if (input.usePress) { input.usePress = false; use(); } const u = tgt.use; let bar = 0;
  const sawing = !gig && (input.use || input.hit && !tgt.hit) && u?.k === 'bench' && P.carry?.r !== 'log' && (G.bench || G.stock.log);
  if (sawing) { const b = sawT; sawT += dt * (has15() ? 1.5 : 1) * (1 + (lvl(G.me, 'sawing') - 1) * 0.015) / 2.8; bar = Math.min(1, sawT); if (Math.floor(b * 6) !== Math.floor(sawT * 6)) S.cue('saw', { x: BENCH.x, y: heightAt(BENCH.x, BENCH.z) + 1.05, z: BENCH.z }); if (sawT >= 1) { sawT = 0; if (S.roomAt(null, 'plank') < 4 && G.stock.plank + 4 > S.capacity('plank')) { toast('The plank pile is full'); input.use = input.hit = false; } else { if (G.bench) G.bench--; else S.take('log', 1); { const five = Math.random() * 100 < lvl(G.me, 'sawing') - 1; S.addStock('plank', five ? 5 : 4); S.gain('sawing', 2.5); } G.stats.sawn = (G.stats.sawn || 0) + 1; play('put'); } } } else sawT = Math.max(0, sawT - dt);
  const s = tgt.site || (u?.k === 'home' ? u.b : null) || (K.KeyX ? G.buildings.find(b => { const [w, d] = S.dims(b.type, b.r), x = eye.x + dir.x * 2.5, z = eye.z + dir.z * 2.5; return Math.abs(b.x - x) < w + 0.3 && Math.abs(b.z - z) < d + 0.3; }) : null);
  if (K.KeyX && s && !plan && BP[s.type].ruin && !(s.done && S.isSite(s))) { if (!pullT) toast('This was here long before you. It stays.'); pullT = 0.01; }
  else if (K.KeyX && s && !plan && s.done && S.isSite(s)) { pullT += dt / 1.2; bar = Math.min(1, pullT); if (pullT >= 1) { pullT = 0; K.KeyX = false; S.cancelLevel(s); toast('Work called off. The materials and coins are back.'); } }
  else if (K.KeyX && s && !plan) { if (G.people.some(v => v.home === s.id)) { if (!pullT) toast('People live here'); pullT = 0.01; } else { pullT += dt / 1.6; bar = Math.min(1, pullT); if (pullT >= 1) { pullT = 0; K.KeyX = false; const k = S.pullStrip(s); toast(k > 1 ? `Called off, all ${k} pieces of it.` : 'Pulled down. The materials are back in the piles.'); play('thud', 0.7); } } } else pullT = 0;
  if (!swing && input.hit && !plan && !sawing && !gig) swing = { t: 0, h: tgt.hit, len: tgt.hit?.k === 'site' ? 0.36 : 0.62, done: false }, play('whoosh', 0.6);
  if (swing) { swing.t += dt * (has15() ? 1.35 : 1) * (1 + (swing.h?.k === 'site' ? lvl(G.me, 'building') - 1 : 0) * 0.01) / swing.len; if (!swing.done && swing.t > 0.45) { swing.done = true; strike(); } if (swing.t >= 1) swing = null; }
  const h = swing?.h || tgt.hit, name = gig ? GIGS[gig.g].tool : sawing ? 'saw' : h?.k === 'site' ? 'hammer' : h?.k === 'rock' || h?.k === 'gem' || !h && inCave() ? 'pick' : 'axe'; for (const n of ['axe', 'hammer', 'pick', 'saw']) tools[n].visible = n === name;
  const t = swing ? swing.t : 0, a = t < 0.45 ? Math.sin(t / 0.45 * Math.PI * 0.5) : 1 - smooth(0.45, 1, t), back = t && t < 0.25 ? Math.sin(t / 0.25 * Math.PI) * 0.35 : 0, bx = Math.sin(P.bob) * 0.012, by = -Math.abs(Math.cos(P.bob)) * 0.014, nar = cam.aspect < 1 ? 0.6 : 1;
  if (sawing) { tools.hand.position.set(0.2 * nar, -0.3, -0.5 + Math.sin(sawT * Math.PI * 12) * 0.13); tools.hand.rotation.set(-0.35, 0.12, 0); } else { tools.hand.position.set((0.34 - a * 0.16) * nar + bx, -0.33 + by + back * 0.3 - a * 0.02, -0.62 - a * 0.2); tools.hand.rotation.set(-0.15 + back - a * 1.15, 0.15 + a * 0.35, a * (name === 'axe' ? 0.55 : 0.1)); }
  drawLoad(); tools.load.position.set(-0.5 * nar + bx, -0.4 + by, -0.62); tools.load.rotation.set(0.1, 0.12, 0); return bar;
}
const FX = { chop: [7, [0xe8c890, 0x7a5232]], hammer: [2, 0xe8c890], saw: [5, 0xf0d8a4], clink: [5, 0xb0aca4], thud: [26, [0x6a5638, 0x4a6a2c]], built: [40, [0xffd54a, 0xf4f0e0, 0x7ab8d0]], rustle: [5, 0x4a7a2c] };
function cues() { for (const c of G.cues) { if (c.type === 'say') { toast(c.text, c.big); continue; } if (c.type === 'talk') { const d = Math.hypot(c.x - eye.x, c.z - eye.z); if (d < 26 && !ui.panel) { chatter(c.who, c.text, 0.42 / (1 + (d / 5) ** 2), panOf(c)); if (d < 11) bubble(c.who, c.text, c.len); } continue; } if (c.type === 'thud') startle(); const d = c.x === undefined ? 0 : Math.hypot(c.x - eye.x, c.z - eye.z), v = c.type === 'tier' || c.type === 'built' ? 1 : (c.far ? 0.55 : 1) / (1 + (d / 9) ** 2); play(c.type, v, c.x === undefined || !c.far && d < 4 ? 0 : panOf(c)); const f = FX[c.type]; if (f && d < 45) burst(c.x, c.y, c.z, c.far ? f[0] >> 1 : f[0], f[1], c.type === 'thud' ? 5 : c.type === 'built' ? 7 : 2.4, c.type === 'thud' ? 0.16 : 0.06); } G.cues.length = 0; }
const panOf = o => { const dx = o.x - eye.x, dz = o.z - eye.z, d = Math.hypot(dx, dz); return d < 0.8 ? 0 : (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d * 0.75; }; setPan(panOf); initLife(panOf);
let last = 0, saveT = 0, fpsN = 0, fpsT = 0, clock = 0;
function frame(ms) {
  requestAnimationFrame(frame); const raw = Math.min(0.25, (ms - last) / 1000 || 0), dt = Math.min(0.05, raw); last = ms;
  try { tick(dt); } catch (e) { console.error(e); if (!frame.told) { frame.told = true; toast(`Something went wrong, but your village is safe: ${e.message}`); } } // one bad moment must not stop the game
  fpsN++; fpsT += raw; if (fpsT > 3) { const f = fpsN / fpsT; fpsN = fpsT = 0; if (!document.hidden && f < 32 && scale > 0.55) { scale *= 0.82; renderer.setPixelRatio(Math.min(devicePixelRatio, ui.q === 'high' ? 1.75 : 1.1) * scale); resize(); } }
  renderer.render(scene, cam);
}
function tick(dt) {
  (G.playerAt ??= { id: 0, anim: 'idle' }).x = P.x; G.playerAt.z = P.z; if (!playing) G.playerAt.x = 1e4;
  clock += dt; wind.value = clock; const gp = pad(); let bar = 0;
  if (playing && !ui.panel) {
    if (asleep) { asleep += dt; dark = asleep < 2 ? Math.min(1, asleep - 1) : Math.max(0, 3.4 - asleep); if (asleep >= 2 && !G.slept) { G.slept = 1; S.sleep(); G.rested = !!G.bedAt; if (G.rested) toast('A good night in your own bed. You learn a quarter faster today.'); } if (asleep > 3.4) { asleep = 0; dark = 0; G.slept = 0; keep(); } $('fade').style.opacity = dark; } else { const mv = K.KeyW || K.KeyA || K.KeyS || K.KeyD || K.ArrowUp || K.ArrowDown || K.ArrowLeft || K.ArrowRight || Math.hypot(input.mx, input.mz) > 0.5 || Math.hypot(gp?.x || 0, gp?.z || 0) > 0.5; if (gig && mv) stopGig(); if (!gig) movePlayer(dt, gp); } S.step(dt); stepPlaces(dt, P); stepQuests(dt, P); stepLife(dt, P, eye);
  } else if (!playing) { const a = clock * 0.04 + 0.6; P.sx = 3 + Math.sin(a) * 15; P.sz = Math.cos(a) * 15; }
  if (playing) { cam.position.set(P.x, P.y + 1.65 + Math.sin(P.bob * 2) * 0.02, P.z); cam.rotation.set(P.pitch, P.yaw, 0); } else { cam.position.set(P.sx, Math.max(heightAt(P.sx, P.sz), 0) + 3.2, P.sz); cam.lookAt(1, cam.aspect < 1 ? -7 : 2.6, 0); } cam.updateMatrixWorld(); eye.copy(cam.position); cam.getWorldDirection(dir);
  tools.hand.visible = tools.load.visible = playing;
  if (playing) { findTargets(); if (plan) planSpot(); if (!ui.panel && !asleep) bar = act(dt); cues(); if (plan?.tiles) ghostStrip(plan.type, plan.tiles); else if (plan) ghostBuilding(plan, !plan.bad); else if (tgt.site) ghostSite(tgt.site, tgt.hit?.k === 'site' ? tgt.hit.p : null); const marked = []; for (const b of G.buildings) if (!b.done && b !== tgt.site && Math.hypot(b.x - eye.x, b.z - eye.z) < 40 && !b.n.some(Boolean)) BP[b.type].area || BP[b.type].line ? marked.push(b) : ghostSite(b, null); if (marked.length) ghostMarked(marked); hud(P, P.carry, ui.panel ? '' : promptText(), bar, cam, V, gig && { ...gig, x: gig.rest > 0 ? gig.p : gigPos(), d: GIGS[gig.g] }); $('bUp').hidden = !tgt.near || !!gig || !!plan; $('bPull').hidden = !!P.carry || !!plan || !tgt.site;
    if ((saveT += dt) > 12) { saveT = 0; keep(); } }
  if (!ui.panel) stepWild(dt, playing ? P : { x: P.sx, z: P.sz, y: 0, quiet: true });
  night.value = updateSky(G.hour, eye, clock); nearWoods(eye.x, eye.z); drawScene(dt, clock, eye);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); }); addEventListener('pagehide', keep);
window.game = { get gig() { return gig; }, startGig, stopGig, gigPos, places: { PLACES, pos, chests, gems, lost, inCave, touch, stepPlaces }, quests: { accept, finish, stepQuests }, voice, audio, creatures, G, P, S, W, input, K, ui, tick, show, close, start, look, get tgt() { return tgt; }, get plan() { return plan; }, placePlan, render: () => renderer.render(scene, cam), info: renderer.info };
$('loading').remove(); requestAnimationFrame(frame);
