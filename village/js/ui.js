// Everything drawn as page text: heads-up display, build book, people list, pause and start screens.
import { BP, TIERS, JOBS, costOf } from './blueprints.js';
import { G, RES, PLURAL, count, capacity, beds, nextTier, currentStage, needs, setJob, slots, PILES, BENCH, isNight } from './sim.js';
import { W, heightAt } from './world.js';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), set = (el, v) => { if (el._v !== v) { el._v = v; el.innerHTML = v; } };
export const ui = { panel: '', touch: false, onBuild() {}, onClose() {}, onStart() {} };
const toasts = [];
export function toast(text, big) {
  if (toasts.some(t => t.text === text)) return; const el = document.createElement('p'); el.textContent = text; if (big) el.className = 'big'; $('toasts').append(el); const t = { text, el }; toasts.push(t);
  if (toasts.length > 4) drop(toasts[0]); setTimeout(() => drop(t), big ? 6000 : 5000 + text.length * 40);
}
function drop(t) { const i = toasts.indexOf(t); if (i < 0) return; toasts.splice(i, 1); t.el.classList.add('out'); setTimeout(() => t.el.remove(), 400); }
const site = () => G.buildings.find(b => !b.done && !BP[b.type].small) || G.buildings.find(b => !b.done);
const on = p => p && { x: p.x, y: heightAt(p.x, p.z) + 1.6, z: p.z };
const treeNear = P => { let b, d = 1e9; for (const t of W.trees) if (!t.state) { const e = Math.hypot(t.x - P.x, t.z - P.z); if (e < d) { d = e; b = t; } } return on(b); };
export function goal(P, carry) { // what to do next, and where
  const c = carry ? carry.r : '', st = G.stats, s = site(), home = G.buildings.some(b => b.done && BP[b.type].cap), k = ui.touch;
  if (!home) {
    if (s) {
      const g = currentStage(s), n = needs(s), sn = {}; for (const p of g.parts) for (let i = s.n[p.i]; i < p.pieces.length; i++) sn[p.pieces[i].r] = (sn[p.pieces[i].r] || 0) + 1;
      const want = Object.keys(sn)[0], head = `${g.name} (step ${g.i + 1} of ${g.of})`, left = Object.entries(n).map(([r, m]) => count(r, m)).join(' and ');
      if (s.loose) return { head, text: 'Hit the loose piece once more to nail it down.', at: on(s) };
      if (c === want) return { head, text: `Look at a yellow outline and hit it to put a ${want} there. Hit again to nail it.`, at: on(s) };
      if (G.stock[want] > 0) return { head, text: `Take ${PLURAL[want]} from the pile. The cabin still needs ${left}.`, at: on(PILES[want]) };
      if (want === 'plank' && (c === 'log' || G.bench)) return { head, text: 'Saw your logs into planks at the workbench.', at: on(BENCH) };
      if (G.items.length) return { head, text: want === 'plank' ? 'Carry logs to the workbench to saw into planks.' : 'Pick up the fallen logs.', at: on(G.items[0]) };
      return { head, text: `Fell more trees. The cabin still needs ${left}.`, at: treeNear(P) };
    }
    if (!st.felled) return { head: 'Fell a tree', text: `Walk up to a tree and ${k ? 'hold Hit' : 'hold the mouse button'} to swing your axe.`, at: treeNear(P) };
    if (!st.sawn) return c === 'log' || G.bench ? { head: 'Saw your first planks', text: `At the workbench, ${k ? 'press Use to load the logs, then hold it' : 'press E to load the logs, then hold E'} to saw.`, at: on(BENCH) } : { head: 'Pick up the logs', text: 'You can carry three at a time.', at: on(G.items[0]) || treeNear(P) };
    return { head: 'Mark out your first cabin', text: `Open the build book${k ? '' : ' with B'} and choose the plank cabin. Pick a flat, clear spot near camp.` };
  }
  if (!G.people.length && isNight()) return { head: 'Get some sleep', text: 'People only travel by day. Sleep in your tent until morning.', at: on({ x: -4, z: -2 }) };
  if (!G.people.length) return { head: 'Wait for company', text: 'A finished cabin brings people up the road. Collect berries for them while you wait.' };
  if (!st.hired) { const v = G.people[0]; return { head: `Offer ${v.name} a job`, text: `Talk to them, or open the people list${k ? '' : ' with P'}.`, at: v.hidden ? null : on(v) }; }
  const n = nextTier(); if (!n) return st.tower ? { head: 'A city from a single tent', text: 'The clock tower stands. Keep building as long as you like.' } : { head: 'Raise the grand clock tower', text: 'Your city’s last great work.' };
  const want = []; if (G.people.length < n.pop) want.push(`${G.people.length} of ${n.pop} people`); for (const m of n.missing) want.push(`a ${BP[m].name.toLowerCase()}`);
  return { head: `Grow into a ${n.name.toLowerCase()}`, text: `${G.people.length < n.pop ? 'Needs' : 'Still needs'} ${want.join(', ')}.${G.people.length >= beds() ? ' Every bed is taken, so build another home.' : ''}`, at: s ? on(s) : null };
}
export function hud(P, carry, prompt, bar, cam, V) {
  const h = G.hour | 0, m = ((G.hour % 1) * 6 | 0) * 10;
  set($('place'), `<b>${TIERS[G.tier].name}</b><span>Day ${G.day}, ${h}:${String(m).padStart(2, '0')}</span><span>${G.people.length} ${G.people.length === 1 ? 'person' : 'people'}, ${beds()} beds</span>`);
  set($('stock'), RES.filter(r => G.stock[r] || r === 'log' || r === 'plank' || (r === 'food' && G.stats.cabin) || (r === 'stone' && G.tier > 1) || (r === 'brick' && G.tier > 2)).map(r => `<span class="${r === 'food' && G.hungry ? 'low' : ''}"><i class="${r}"></i>${G.stock[r]}<small>${PLURAL[r]}</small></span>`).join('') + (G.coins || G.tier ? `<span><i class="coin"></i>${G.coins}<small>coins</small></span>` : ''));
  const g = goal(P, carry); set($('goal'), `<b>${esc(g.head)}</b><p>${esc(g.text)}</p>`);
  set($('prompt'), prompt || ''); $('bar').style.opacity = bar > 0 ? 1 : 0; $('bar').firstElementChild.style.width = bar * 100 + '%';
  set($('carry'), carry ? `Carrying ${count(carry.r, carry.n)}${ui.touch ? '' : ' <small>G to put down</small>'}` : ''); $('carry').hidden = !carry; $('bDrop').hidden = !carry;
  const mk = $('mark'); let show = false; if (g.at && !ui.panel) { const d = Math.hypot(g.at.x - P.x, g.at.z - P.z); V.set(g.at.x, g.at.y, g.at.z).project(cam); if (V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.9 && d > 4) { show = true; mk.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px)`; set(mk, `<span>${Math.round(d)} m</span>`); } } mk.hidden = !show;
}
const costText = c => Object.entries(c).map(([r, n]) => `<span class="${''}"><i class="${r}"></i>${count(r, n)}</span>`).join('');
export function open(name, data) {
  ui.panel = name; const el = $('panel'); el.hidden = false; document.body.classList.add('paused');
  if (name === 'build') el.innerHTML = `<header><h2>Build book</h2><button data-x>Close</button></header><div class="list">${Object.entries(BP).filter(([, b]) => b.tier <= G.tier + 1).map(([k, b]) => { const lock = b.tier > G.tier, poor = (b.coins || 0) > G.coins; return `<button class="card" data-b="${k}" ${lock || poor ? 'disabled' : ''}><b>${b.name}</b><p>${b.text}</p><div class="cost">${costText(costOf(k))}${b.coins ? `<span class="${poor ? 'low' : ''}"><i class="coin"></i>${b.coins} coins</span>` : ''}</div>${lock ? `<em>Comes when you are a ${TIERS[b.tier].name.toLowerCase()}</em>` : ''}</button>`; }).join('')}</div>`;
  if (name === 'people') people(data);
  if (name === 'pause') el.innerHTML = `<header><h2>Paused</h2><button data-x>Back to work</button></header><div class="two"><div><h3>Controls</h3>${keys()}</div><div><h3>Settings</h3>
<label>Look speed<input id="setLook" type="range" min="0.3" max="2.5" step="0.1" value="${ui.look}"></label><label>Volume<input id="setVol" type="range" min="0" max="1" step="0.05" value="${ui.vol}"></label>
<label>Picture<select id="setQ"><option value="high" ${ui.q === 'high' ? 'selected' : ''}>Full detail</option><option value="low" ${ui.q === 'low' ? 'selected' : ''}>Faster</option></select></label>
<h3>Your village</h3><p>It saves by itself in this browser. To move it to another device, copy the save and paste it there.</p><textarea id="saveText" rows="2" placeholder="Paste a save here" aria-label="Save text"></textarea><p class="row"><button id="saveCopy">Copy save</button><button id="saveLoad">Load pasted save</button><button id="saveNew" class="red">Start over</button></p></div></div>`;
  el.scrollTop = 0; el.querySelector(name === 'build' ? '.card:not([disabled])' : 'button')?.focus({ preventScroll: true });
}
export const keys = () => ui.touch ? '<dl><dt>Left side</dt><dd>Drag to walk</dd><dt>Right side</dt><dd>Drag to look</dd><dt>Hit</dt><dd>Chop, mine, hammer. Hold to keep going</dd><dt>Use</dt><dd>Pick up, put down, talk. Hold to saw</dd><dt>Undo</dt><dd>Hold to pull down an unfinished building</dd></dl>' : '<dl><dt>W A S D</dt><dd>Walk, with Shift to run and Space to jump</dd><dt>Mouse button or F</dt><dd>Chop, mine, hammer. Hold to keep going</dd><dt>E</dt><dd>Pick up, put down, talk. Hold to saw</dd><dt>G</dt><dd>Drop what you carry</dd><dt>B</dt><dd>Build book. R turns a building</dd><dt>P</dt><dd>People and their jobs</dd><dt>Hold X</dt><dd>Pull down what you are looking at</dd><dt>Esc</dt><dd>Pause</dd></dl><p>A game controller works too: right trigger hits, right bumper uses, Y builds.</p>';
let only = null;
function people(id) {
  only = id || null; const list = only ? G.people.filter(v => v.id === only) : G.people, n = {}; for (const v of G.people) n[v.job] = (n[v.job] || 0) + 1; const v0 = list[0];
  $('panel').innerHTML = `<header><h2>${only && v0 ? esc(v0.name) : 'People'}</h2><button data-x>Close</button></header>${only && v0 ? `<p class="say">“${v0.job ? 'Happy with my work. Would you rather have me on something else?' : 'I’m good with my hands and I could use the work. What do you need?'}”</p>` : `<p class="say">${G.people.length ? 'They work for their keep: a bed and one food each per day.' : 'Nobody lives here yet. Finish a cabin and someone will come.'}</p>`}
<div class="list ppl">${list.map(v => `<div class="man" data-id="${v.id}"><b>${esc(v.name)}</b><small>${esc(v.note || '')}</small>${only ? jobs(v, n) : `<select aria-label="Job for ${esc(v.name)}"><option value="">No job</option>${Object.entries(JOBS).map(([k, j]) => `<option value="${k}" ${v.job === k ? 'selected' : ''} ${v.job !== k && (n[k] || 0) >= slots(k) ? 'disabled' : ''}>${j.name}${n[k] ? ` (${n[k]})` : ''}</option>`).join('')}</select>`}</div>`).join('')}</div>`;
}
const jobs = (v, n) => `<div class="jobs">${Object.entries(JOBS).map(([k, j]) => { const full = v.job !== k && (n[k] || 0) >= slots(k); return `<button data-job="${k}" class="${v.job === k ? 'on' : ''}" ${full ? 'disabled' : ''}><b>${j.name}</b><small>${full ? (slots(k) ? 'Every place is taken' : `Needs a ${BP[j.at].name.toLowerCase()}`) : j.text}</small></button>`; }).join('')}</div>`;
export function close() { if (!ui.panel) return; ui.panel = ''; $('panel').hidden = true; document.body.classList.remove('paused'); document.activeElement?.blur(); ui.onClose(); }
export function initUi() {
  const el = $('panel'); el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) return close(); if (b.dataset.b) { const t = b.dataset.b; close(); return ui.onBuild(t); }
    if (b.dataset.job) { const v = G.people.find(p => p.id === only); if (v) { setJob(v, b.dataset.job); toast(`${v.name} now works as a ${JOBS[v.job].name.toLowerCase()}`); } return close(); }
    if (b.id === 'saveCopy') { const t = $('saveText'); t.value = ui.getSave(); t.select(); navigator.clipboard?.writeText(t.value).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select the text and copy it'; }); }
    if (b.id === 'saveLoad') { try { ui.putSave($('saveText').value); } catch { b.textContent = 'That is not a First Timber save'; } }
    if (b.id === 'saveNew') { if (b.dataset.sure) ui.newGame(); else { b.dataset.sure = 1; b.textContent = 'Lose this village? Press again'; } }
  });
  el.addEventListener('change', e => { const m = e.target.closest('.man'); if (m && e.target.tagName === 'SELECT') { const v = G.people.find(p => p.id === +m.dataset.id); if (v) setJob(v, e.target.value); const y = el.scrollTop; people(); el.scrollTop = y; el.querySelector(`[data-id="${v?.id}"] select`)?.focus({ preventScroll: true }); } if (e.target.id === 'setQ') ui.onSet('q', e.target.value); });
  el.addEventListener('input', e => { if (e.target.id === 'setLook') ui.onSet('look', +e.target.value); if (e.target.id === 'setVol') ui.onSet('vol', +e.target.value); });
}
