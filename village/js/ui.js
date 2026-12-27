// Everything drawn as page text: heads-up display, build book, people list, pause and start screens.
import { BP, TIERS, JOBS, costOf, levelCost, stagesOf } from './blueprints.js';
import { LEVEL_COINS } from './levels.js';
import { SKILLS, JOB_SKILL, RENTS, lvl, levelAt, rank, moodWord } from './skills.js';
import { homeOf, tenants, rentOf, letHome, startLevel, levelProblem, JOB_AT, bonus, isSite, upgrade, upgradeProblem, wishPay, chat, limit, has, moodTarget, G, RES, PLURAL, count, capacity, beds, nextTier, currentStage, needs, setJob, slots, PILES, BENCH, isNight } from './sim.js';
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
  const own = G.buildings.find(b => b.done && BP[b.type].cap && !b.let && b.id !== G.homeId); if (own && !G.buildings.some(b => b.let)) return { head: 'Rent out the cabin', text: `Go to its door, press ${k ? 'Use' : 'E'} and set the rent. Low rent makes happy people, who work harder.`, at: on(own) };
  if (!G.people.length) return { head: 'Wait for company', text: 'A finished cabin brings people up the road. Collect berries for them while you wait.' };
  if (!st.hired) { const v = G.people[0]; return { head: `Offer ${v.name} a job`, text: `Talk to them, or open the people list${k ? '' : ' with P'}.`, at: v.hidden ? null : on(v) }; }
  const up = G.buildings.find(b => b.done && isSite(b)), poor = G.buildings.find(b => b.done && b.type === 'cabin' && b.lv < 2);
  if (up && !s) return { head: `${BP[up.type].name}: ${currentStage(up)?.name.toLowerCase() || ''}`, text: `Bring ${Object.entries(needs(up)).map(([r, m]) => count(r, m)).join(' and ')} and nail it up inside, or leave it to a builder.`, at: on(up) };
  if (poor && !st.levels) return { head: 'Swap the cots for real beds', text: `The first cabin is a shack. Go to its door, press ${k ? 'Use' : 'E'} and start level 2. Every building has 10 levels.`, at: on(poor) };
  const n = nextTier(); if (!n) return st.tower ? { head: 'A city from a single tent', text: 'The clock tower stands. Keep building as long as you like.' } : { head: 'Raise the grand clock tower', text: 'Your city’s last great work.' };
  const want = []; if (G.people.length < n.pop) want.push(`${G.people.length} of ${n.pop} people`); for (const m of n.missing) want.push(`a ${BP[m].name.toLowerCase()}`);
  return { head: `Grow into a ${n.name.toLowerCase()}`, text: `${G.people.length < n.pop ? 'Needs' : 'Still needs'} ${want.join(', ')}.${G.people.length >= beds() ? ' Every bed is taken, so build another home.' : ''}`, at: s ? on(s) : null };
}
export function hud(P, carry, prompt, bar, cam, V, gig) {
  const h = G.hour | 0, m = ((G.hour % 1) * 6 | 0) * 10;
  set($('place'), `<b>${TIERS[G.tier].name}</b><span>Day ${G.day}, ${h}:${String(m).padStart(2, '0')}</span><span>${G.people.length} ${G.people.length === 1 ? 'person' : 'people'}, ${beds()} beds</span>`);
  set($('stock'), RES.filter(r => G.stock[r] || r === 'log' || r === 'plank' || (r === 'food' && G.stats.cabin) || (r === 'stone' && G.tier > 1) || (r === 'brick' && G.tier > 2)).map(r => `<span class="${r === 'food' && G.hungry ? 'low' : ''}"><i class="${r}"></i>${G.stock[r]}<small>${PLURAL[r]}</small></span>`).join('') + (G.coins || G.tier ? `<span><i class="coin"></i>${G.coins}<small>coins</small></span>` : ''));
  const g = goal(P, carry); set($('goal'), `<b>${esc(g.head)}</b><p>${esc(g.text)}</p>`);
  set($('prompt'), prompt || ''); $('bar').style.opacity = bar > 0 ? 1 : 0; $('bar').firstElementChild.style.width = bar * 100 + '%';
  set($('carry'), carry ? `Carrying ${count(carry.r, carry.n)}${ui.touch ? '' : ' <small>G to put down</small>'}` : ''); $('carry').hidden = !carry; $('bDrop').hidden = !carry;
  const x = $('xp'), l = G.last; x.style.opacity = l && G.time - l.t < 3 && !gig ? 1 : 0; if (l) { const q = levelAt(G.me.xp[l.k]); set(x, `<span>${SKILLS[l.k].name} ${Math.floor(q)}</span><i style="width:${Math.round(q % 1 * 100)}%"></i>`); }
  $('gig').hidden = !gig; $('bStop').hidden = !gig; if (gig) { const d = gig.d, s = levelAt(G.me.xp[d.skill]); set($('gigHead'), `<b>${d.name}</b><span>${gig.got} ${d.coins ? 'coins' : PLURAL[d.gives]}</span>`); $('zone').style.left = gig.z * 100 + '%'; $('zone').style.width = gig.w * 100 + '%'; $('needle').style.left = gig.x * 100 + '%'; $('gigBar').className = gig.rest > 0 ? ['bad', '', 'good', 'best'][gig.good + 1] : d.fill ? 'fill' : ''; $('gigBar').style.setProperty('--x', gig.x * 100 + '%'); set($('gigNote'), gig.rest > 0 ? (gig.good < 0 ? 'Missed' : gig.good > 1 ? 'Perfect' : 'Good') + (gig.run > 1 ? `, ${gig.run} in a row` : '') : `${ui.touch ? '<kbd>Hit</kbd>' : '<kbd>Click</kbd>'} ${d.act} in the yellow${ui.touch ? '' : '. Walk away to stop'}`); set($('gigSkill'), `${SKILLS[d.skill].name} ${Math.floor(s)}`); }
  const mk = $('mark'); let show = false; if (g.at && !ui.panel) { const d = Math.hypot(g.at.x - P.x, g.at.z - P.z); V.set(g.at.x, g.at.y, g.at.z).project(cam); if (V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.9 && d > 4) { show = true; mk.style.transform = `translate(${(V.x + 1) / 2 * innerWidth}px,${(1 - V.y) / 2 * innerHeight}px)`; set(mk, `<span>${Math.round(d)} m</span>`); } } mk.hidden = !show;
}
const costText = c => Object.entries(c).map(([r, n]) => `<span class="${''}"><i class="${r}"></i>${count(r, n)}</span>`).join('');
export function open(name, data) {
  ui.panel = name; const el = $('panel'); el.hidden = false; document.body.classList.add('paused');
  if (name === 'build') el.innerHTML = `<header><h2>Build book</h2><button data-x>Close</button></header><div class="list">${Object.entries(BP).filter(([, b]) => b.tier <= G.tier + 1).map(([k, b]) => { const lock = b.tier > G.tier, poor = (b.coins || 0) > G.coins; return `<button class="card" data-b="${k}" ${lock || poor ? 'disabled' : ''}><b>${b.name}</b><p>${b.text}</p><div class="cost">${costText(costOf(k))}${b.coins ? `<span class="${poor ? 'low' : ''}"><i class="coin"></i>${b.coins} coins</span>` : ''}</div>${lock ? `<em>Comes when you are a ${TIERS[b.tier].name.toLowerCase()}</em>` : ''}</button>`; }).join('')}</div>`;
  if (name === 'people') people(data); if (name === 'home') home(data); if (name === 'skills') skills();
  if (name === 'pause') el.innerHTML = `<header><h2>Paused</h2><button data-x>Back to work</button></header><div class="two"><div><h3>Controls</h3>${keys()}</div><div><h3>Settings</h3>
<label>Look speed<input id="setLook" type="range" min="0.3" max="2.5" step="0.1" value="${ui.look}"></label><label>Volume<input id="setVol" type="range" min="0" max="1" step="0.05" value="${ui.vol}"></label>
<label>Picture<select id="setQ"><option value="high" ${ui.q === 'high' ? 'selected' : ''}>Full detail</option><option value="low" ${ui.q === 'low' ? 'selected' : ''}>Faster</option></select></label>
<h3>Your village</h3><p>It saves by itself in this browser. To move it to another device, copy the save and paste it there.</p><textarea id="saveText" rows="2" placeholder="Paste a save here" aria-label="Save text"></textarea><p class="row"><button id="saveCopy">Copy save</button><button id="saveLoad">Load pasted save</button><button id="saveNew" class="red">Start over</button></p></div></div>`;
  el.scrollTop = 0; el.querySelector(name === 'build' ? '.card:not([disabled])' : 'button')?.focus({ preventScroll: true });
}
export const keys = () => ui.touch ? '<dl><dt>Left side</dt><dd>Drag to walk</dd><dt>Right side</dt><dd>Drag to look</dd><dt>Hit</dt><dd>Chop, mine, hammer. Hold to keep going</dd><dt>Use</dt><dd>Pick up, put down, talk. Hold to saw</dd><dt>Undo</dt><dd>Hold to pull down an unfinished building</dd></dl>' : '<dl><dt>W A S D</dt><dd>Walk, with Shift to run and Space to jump</dd><dt>Mouse button or F</dt><dd>Chop, mine, hammer. Hold to keep going</dd><dt>E</dt><dd>Pick up, put down, talk. Hold to saw</dd><dt>G</dt><dd>Drop what you carry</dd><dt>B</dt><dd>Build book. R turns a building</dd><dt>U</dt><dd>Improve the building you are at</dd><dt>P and K</dt><dd>People, and your skills</dd><dt>Hold X</dt><dd>Pull down, or call off work</dd><dt>Esc</dt><dd>Pause</dd></dl><p>A game controller works too: right trigger hits, right bumper uses, Y builds.</p>';
const meter = q => `<div class="meter"><i style="width:${Math.round(q % 1 * 100)}%"></i></div>`;
function skills() { $('panel').innerHTML = `<header><h2>Your skills</h2><button data-x>Close</button></header><p class="say">You get better at whatever you do, up to 100.${G.rested ? ' You slept well at home, so you learn a quarter faster today.' : ''} Right now you can carry ${['log', 'plank', 'stone'].map(r => count(r, limit(r))).join(', ').replace(/, ([^,]*)$/, ' or $1')}.</p><div class="list">${Object.entries(SKILLS).map(([k, s]) => { const q = levelAt(G.me.xp[k]), l = Math.floor(q); return `<div class="man skill"><b>${s.name}<span>${l}</span></b>${meter(q)}<small>${l > 1 ? s.gives(l) + '.' : ''} ${s.how}</small></div>`; }).join('')}</div>`; }
let house = null;
const gives = t => BP[t].cap ? 'Each level makes tenants happier and is worth more rent.' : Object.values(JOB_AT).includes(t) ? 'Each level makes all work here 6% faster, yours too.' + (BP[t].slots && !['sawmill', 'quarry'].includes(t) ? ' Levels 4, 7 and 10 make room for one more worker.' : '') : { store: 'Each level holds 25 more of everything.', well: 'Each level makes everyone a little happier.', smith: 'Each level makes every worker 3% faster.', hall: 'Each level raises the rent from every home by 3%.', tower: 'Each level makes everyone a little prouder and happier.' }[t] || '';
function home(b) {
  house = b; const bp = BP[b.type], t = tenants(b), mine = G.homeId === b.id, up = bp.up, bad = upgradeProblem(b), lp = levelProblem(b), next = b.lv < 10 ? b.lv + 1 : 0, lc = next ? [...Object.entries(levelCost(b.type, next)).map(([r, n]) => count(r, n)), ...(LEVEL_COINS[next] ? [`${LEVEL_COINS[next]} coins`] : [])].join(', ') : '', steps = stagesOf(b.type).filter(s => s.lv);
  $('panel').innerHTML = `<header><h2>${mine ? 'Your home' : bp.name}</h2><button data-x>Close</button></header><p class="say">${!bp.cap ? bp.text : mine ? 'Sleep here and you learn a quarter faster the next day.' : !b.done ? 'Still being rebuilt.' : t.length ? `${t.map(v => `${esc(v.name)} (${moodWord(v.mood).toLowerCase()})`).join(', ')}. ${t.length} of ${bp.cap} beds taken, ${rentOf(b) * t.length} coins a day.` : b.let ? 'Up for rent. Someone will come up the road.' : 'Empty. Rent it out, or keep it for yourself.'}</p>
<h3>Level ${b.lv} of 10</h3><ol class="levels">${steps.map(s => `<li class="${s.lv <= b.lv ? 'has' : s.lv === b.lv + 1 ? 'next' : ''}" title="Level ${s.lv}"></li>`).join('')}</ol>
<p class="row">${next ? `<button data-level ${lp ? 'disabled' : ''}>${b.goal > b.lv ? `Under way: ${steps[next - 2].name.toLowerCase()}` : `Level ${next}: ${steps[next - 2].name.toLowerCase()} (${lc})${lp ? `. ${lp}` : ''}`}</button>` : 'Finished. There is nothing finer in the valley.'}${up && b.done ? `<button data-up ${bad ? 'disabled' : ''}>Rebuild as a ${BP[up].name.toLowerCase()}${bad ? `: ${bad.toLowerCase()}` : BP[up].coins ? ` for ${BP[up].coins} coins` : ''}</button>` : ''}</p>
<p>${gives(b.type)} You pay the coins now, then you or a builder nail the pieces up.${up ? ' A rebuilt home keeps its level and furniture.' : ''}</p>${next ? `<label class="tick"><input type="checkbox" id="autoUp" ${b.auto ? 'checked' : ''}> Let builders carry on through the levels as coins allow</label>` : ''}
${mine || !bp.cap ? '' : `<h3>Rent for each person</h3><div class="jobs rent">${RENTS.map((r, i) => `<button data-rent="${i}" class="${b.let && b.rent === i ? 'on' : ''}"><b>${r.name}, ${rentOf({ ...b, rent: i })} a day</b><small>${['They love you for it', 'Pleased tenants', 'Nobody minds', 'Unhappy tenants work slowly and may leave'][i]}</small></button>`).join('')}</div><label class="tick"><input type="checkbox" id="autoLet" ${G.autoLet >= 0 ? 'checked' : ''}> Rent out every new home at this rate</label>`}
<p class="row">${bp.cap && !mine && !t.length && b.done ? '<button data-mine>Live here yourself</button>' : ''}${bp.cap && b.let ? '<button data-unlet>Take no new tenants</button>' : ''}${mine ? '<button data-unlet>Move out</button>' : ''}</p>`;
}
let only = null;
function people(id) {
  only = id || null; const list = only ? G.people.filter(v => v.id === only) : G.people, n = {}; for (const v of G.people) n[v.job] = (n[v.job] || 0) + 1; const v0 = list[0];
  $('panel').innerHTML = `<header><h2>${only && v0 ? esc(v0.name) : 'People'}</h2><button data-x>Close</button></header>${only && v0 ? `<p class="say">“${v0.job ? 'Happy with my work. Would you rather have me on something else?' : 'I’m good with my hands and I could use the work. What do you need?'}”</p>` : `<p class="say">${G.people.length ? 'Happy people work faster. Low rent, good furniture, a tavern and a kind word all help.' : 'Nobody lives here yet. Finish a cabin and someone will come.'}</p>`}
<div class="list ppl">${list.map(v => `<div class="man" data-id="${v.id}"><b>${esc(v.name)}</b><small>${esc(v.note || '')}${v.wish ? `. Wants ${count(v.wish.r, v.wish.n)}` : ''}</small><small>${moodWord(v.mood)}. ${best(v)}</small>${only ? talk(v) + jobs(v, n) : `<select aria-label="Job for ${esc(v.name)}"><option value="">No job</option>${Object.entries(JOBS).map(([k, j]) => `<option value="${k}" ${v.job === k ? 'selected' : ''} ${v.job !== k && (n[k] || 0) >= slots(k) ? 'disabled' : ''}>${j.name}${n[k] ? ` (${n[k]})` : ''}</option>`).join('')}</select>`}</div>`).join('')}</div>`;
}
const best = v => { const k = JOB_SKILL[v.job]; if (k && !only) return `${SKILLS[k].name} ${lvl(v, k)}, ${rank(lvl(v, k)).toLowerCase()}`; const s = Object.keys(SKILLS).map(k => [k, lvl(v, k)]).filter(a => a[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, only ? 5 : 2); return s.length ? `Best at ${s.map(([k, l]) => `${SKILLS[k].name.toLowerCase()} ${l}`).join(', ')}` : 'New to everything'; };
function talk(v) { const w = v.wish, c = ui.carry(), h = homeOf(v); return `${w ? `<p class="wish">“Could you bring me ${count(w.r, w.n)}? I’ll pay ${wishPay(w)} coins.”</p>` : ''}<p class="row"><button data-chat ${v.chat === G.day ? 'disabled' : ''}>${v.chat === G.day ? 'You chatted today' : 'Have a chat'}</button>${w ? `<button data-hand ${c?.r === w.r && c.n >= w.n ? '' : 'disabled'}>Hand over ${count(w.r, w.n)}</button>` : ''}</p><small>${h ? `Pays ${rentOf(h)} coins a day in rent. ` : ''}${moodTarget(v) < 35 ? 'Life here is wearing them down.' : ''}</small>`; }
const jobs = (v, n) => `<div class="jobs">${Object.entries(JOBS).map(([k, j]) => { const full = v.job !== k && (n[k] || 0) >= slots(k); return `<button data-job="${k}" class="${v.job === k ? 'on' : ''}" ${full ? 'disabled' : ''}><b>${j.name}</b><small>Level ${lvl(v, JOB_SKILL[k])}. ${full ? (slots(k) ? 'Every place is taken' : `Needs a ${BP[j.at].name.toLowerCase()}`) : j.text}</small></button>`; }).join('')}</div>`;
export function close() { if (!ui.panel) return; ui.panel = ''; $('panel').hidden = true; document.body.classList.remove('paused'); document.activeElement?.blur(); ui.onClose(); }
export function initUi() {
  const el = $('panel'); el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) return close(); if (b.dataset.b) { const t = b.dataset.b; close(); return ui.onBuild(t); }
    const v0 = G.people.find(p => p.id === only), d = b.dataset;
    if (d.chat !== undefined && v0) { chat(v0); toast(`${v0.name} enjoyed that`); return people(only); } if (d.hand !== undefined && v0) return ui.onHand(v0);
    if (house && ui.panel === 'home') { const h = house; if (d.rent) { const i = +d.rent, fresh = !h.let; letHome(h, true, i); if (G.autoLet >= 0) G.autoLet = i; if (fresh) toast(`${BP[h.type].name} is up for rent`); return home(h); } if (d.level !== undefined) { if (startLevel(h)) toast('Marked out. Look for the outlines inside.'); return close(); } if (d.up !== undefined) { upgrade(h); return close(); } if (d.mine !== undefined) { letHome(h, false); G.homeId = h.id; toast('This is your home now'); return home(h); } if (d.unlet !== undefined) { letHome(h, false); if (G.homeId === h.id) G.homeId = 0; return home(h); } }
    if (b.dataset.job) { const v = G.people.find(p => p.id === only); if (v) { setJob(v, b.dataset.job); toast(`${v.name} now works as a ${JOBS[v.job].name.toLowerCase()}`); } return close(); }
    if (b.id === 'saveCopy') { const t = $('saveText'); t.value = ui.getSave(); t.select(); navigator.clipboard?.writeText(t.value).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select the text and copy it'; }); }
    if (b.id === 'saveLoad') { try { ui.putSave($('saveText').value); } catch { b.textContent = 'That is not a First Timber save'; } }
    if (b.id === 'saveNew') { if (b.dataset.sure) ui.newGame(); else { b.dataset.sure = 1; b.textContent = 'Lose this village? Press again'; } }
  });
  el.addEventListener('change', e => { const m = e.target.closest('.man'); if (m && e.target.tagName === 'SELECT') { const v = G.people.find(p => p.id === +m.dataset.id); if (v) setJob(v, e.target.value); const y = el.scrollTop; people(); el.scrollTop = y; el.querySelector(`[data-id="${v?.id}"] select`)?.focus({ preventScroll: true }); } if (e.target.id === 'autoUp') house.auto = e.target.checked; if (e.target.id === 'autoLet') G.autoLet = e.target.checked ? house.rent : -1; if (e.target.id === 'setQ') ui.onSet('q', e.target.value); });
  el.addEventListener('input', e => { if (e.target.id === 'setLook') ui.onSet('look', +e.target.value); if (e.target.id === 'setVol') ui.onSet('vol', +e.target.value); });
}
