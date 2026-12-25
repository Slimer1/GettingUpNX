// Everything drawn over the 3D view: goal, buttons, the almanac panel, speech and markers.
import { ITEMS, MACHINES, RESEARCH, TOOLS, SHIPS, GOALS, PLANETS, OUTPOST_COST, OUTPOST_MAX, OUTPOST_TIME } from './data.js';
import * as S from './state.js';
import { input, release } from './input.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SHAPES = {
  lump: (c) => `<path fill="${c}" d="M4 14 7 6l7-3 6 5 1 8-6 5-8-1z"/><path fill="#fff" opacity=".35" d="m7 6 7-3 1 6-6 3z"/><path opacity=".25" d="m15 9 6 7-6 5-3-6z"/>`,
  bar: (c) => `<path fill="${c}" d="M2 17 6 8h13l3 9z"/><path fill="#fff" opacity=".4" d="M6 8h13l-2 3H7z"/><path opacity=".25" d="M2 17h20l-1 2H3z"/>`,
  gem: (c) => `<path fill="${c}" d="M12 2l6 6-2 12-4 2-4-2L6 8z"/><path fill="#fff" opacity=".45" d="M12 2l-1 18-3 0L6 8z"/>`,
  wheat: (c) => `<path stroke="#8f7a2a" stroke-width="2" d="M12 22V9"/><g fill="${c}"><ellipse cx="12" cy="5" rx="2.3" ry="4"/><ellipse cx="8" cy="9" rx="2.2" ry="4" transform="rotate(-30 8 9)"/><ellipse cx="16" cy="9" rx="2.2" ry="4" transform="rotate(30 16 9)"/><ellipse cx="8.5" cy="14" rx="2" ry="3.6" transform="rotate(-30 8 14)"/><ellipse cx="15.5" cy="14" rx="2" ry="3.6" transform="rotate(30 16 14)"/></g>`,
  drop: (c) => `<path fill="${c}" d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/><path fill="#fff" opacity=".45" d="M8 15c0 3 2 4 3 4-3 0-4-3-3-6z"/>`,
  chip: (c) => `<path stroke="#d9d9d9" stroke-width="1.6" d="M8 2v20M12 2v20M16 2v20M2 8h20M2 12h20M2 16h20"/><rect x="5" y="5" width="14" height="14" rx="2" fill="${c}"/><rect x="9" y="9" width="6" height="6" fill="#0006"/>`,
  cell: (c) => `<rect x="9" y="1" width="6" height="4" fill="#aab"/><rect x="6" y="4" width="12" height="18" rx="3" fill="${c}"/><rect x="8" y="7" width="3" height="12" fill="#fff" opacity=".5"/>`,
  tile: (c) => `<path fill="${c}" d="M3 8l9-5 9 5-9 5z"/><path fill="${c}" d="M3 8v7l9 6v-8z"/><path opacity=".3" d="M21 8v7l-9 6v-8z"/>`,
  coil: (c) => `<g fill="none" stroke="${c}" stroke-width="2.6"><ellipse cx="12" cy="6" rx="8" ry="3"/><ellipse cx="12" cy="12" rx="8" ry="3"/><ellipse cx="12" cy="18" rx="8" ry="3"/></g>`,
};
export const icon = (k) => k === 'rp'
  ? '<svg class="ic" viewBox="0 0 24 24"><path fill="#d6f7ff" d="M9 2h6v7l6 11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2L9 9z"/><path fill="#59c9e8" d="M7 14h10l4 6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>'
  : `<svg class="ic" viewBox="0 0 24 24">${SHAPES[ITEMS[k].shape](ITEMS[k].color)}</svg>`;
const num = (n) => (n >= 1000 ? (n / 1000).toFixed(n < 9950 ? 1 : 0) + 'k' : String(Math.floor(n)));
const costHtml = (s, c) => Object.entries(c).map(([k, n]) => `<span class="cost${S.count(s, k) < n ? ' short' : ''}" title="${S.nameOf(k)}">${icon(k)}${num(S.count(s, k))}/${n}</span>`).join('');
const flowHtml = (r) => `${Object.entries(r.in).map(([k, n]) => `${n} ${icon(k)}`).join(' + ') || 'Nothing'} <b>→</b> ${Object.entries(r.out).map(([k, n]) => `${n} ${icon(k)}`).join(' ')}`;

let G, tab = 'farm', open = false, openPlot = null, lastHtml = '', actSig = '', actList = [], clickPending = 0;
export const ui = {
  init(game) {
    G = game;
    document.querySelectorAll('#menu button').forEach((b) => b.addEventListener('click', () => { sfx.tap(); ui.panel(b.dataset.tab); }));
    document.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => { sfx.tap(); tab = b.dataset.tab; openPlot = null; lastHtml = ''; $('body').scrollTop = 0; drawPanel(true); }));
    $('close').addEventListener('click', () => { sfx.tap(); ui.closePanel(); });
    // Do not redraw under a finger that is already pressing something.
    $('body').addEventListener('pointerdown', () => { clickPending = performance.now(); });
    $('body').addEventListener('click', (e) => { clickPending = 0; const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do, b.dataset.a, b.dataset.b); });
    $('goal').addEventListener('click', () => $('goal').classList.toggle('small'));
    $('marks').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && G.onMark) { sfx.tap(); G.onMark(b.dataset.id); } });
  },
  get isOpen() { return open; },
  panel(t, plot = null) { if (G.cine) return; tab = t; openPlot = plot; open = true; lastHtml = ''; release(); $('panel').classList.add('on'); drawPanel(true); if (plot !== null) document.querySelector('.card.sel')?.scrollIntoView({ block: 'nearest' }); },
  closePanel() { open = false; $('panel').classList.remove('on'); },
  hud(on) { document.body.classList.toggle('cine', !on); if (!on) ui.closePanel(); },
  toast(html, bad) {
    const d = document.createElement('div'); d.className = bad ? 'bad' : ''; d.innerHTML = html; $('toasts').append(d);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
    setTimeout(() => d.remove(), 2600);
  },
  gained(list) { const t = Object.entries(list).filter(([, n]) => n > 0).map(([k, n]) => `+${num(n)} ${icon(k)}`).join(' '); if (t) ui.toast(t); },
  // list: { id, label, slot: 'primary' | 'second' | 'third', hold, run }
  actions(list) {
    actList = list;
    const sig = list.map((a) => a.id + a.label).join('|');
    if (sig === actSig) return;
    actSig = sig; input.held = {};
    $('acts').innerHTML = list.map((a, i) => `<button class="act ${a.slot || 'primary'}" data-i="${i}">${esc(a.label)}</button>`).join('');
    $('acts').querySelectorAll('button').forEach((b) => {
      const a = () => actList[b.dataset.i];
      if (a().hold) {
        b.addEventListener('pointerdown', (e) => { b.setPointerCapture?.(e.pointerId); input.held[a().slot || 'primary'] = true; });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { input.held[a()?.slot || 'primary'] = false; });
      } else b.addEventListener('click', () => { if (!G.cine) { sfx.tap(); a().run(); } });
    });
  },
  runAction(slot) { const a = actList.find((x) => (x.slot || 'primary') === slot && !x.hold); if (a && !open && !G.cine) a.run(); },
  // marks: { id, text, sub, x, y, off, on } in screen pixels
  marks(list) {
    const el = $('marks');
    while (el.children.length < list.length) { const b = document.createElement('button'); b.innerHTML = '<i></i><b></b><small></small>'; el.append(b); }
    while (el.children.length > list.length) el.lastChild.remove();
    // Slide labels apart so none cover each other
    const down = [...list].sort((a, b) => a.y - b.y);
    down.forEach((m, i) => { for (let j = 0; j < i; j++) if (Math.abs(m.x - down[j].x) < 92 && m.y - down[j].y < 48) m.y = down[j].y + 48; });
    list.forEach((m, i) => {
      const b = el.children[i], c = `${m.off ? 'off' : ''} ${m.on ? 'on' : ''}`;
      if (b.dataset.id !== m.id) b.dataset.id = m.id;
      if (b.className !== c) b.className = c;
      if (b.children[1].textContent !== m.text) b.children[1].textContent = m.text;
      if (b.children[2].textContent !== m.sub) b.children[2].textContent = m.sub;
      b.style.transform = `translate(${m.x | 0}px,${m.y | 0}px) translate(-50%,-50%)`;
    });
  },
  gauge(v, text) { $('air').style.display = v === null ? 'none' : ''; if (v !== null) { $('air').firstElementChild.style.width = v * 100 + '%'; $('air').classList.toggle('low', v < 0.25); $('air').lastElementChild.textContent = text; } },
  bag(s, extra) {
    const c = S.bagCount(s), cap = S.bagCap(s);
    set('bagn', `Bag ${c}/${cap}`); $('bag').classList.toggle('full', c >= cap); set('where', extra || '');
    set('rp', num(s.rp));
  },
  goal(s) { set('goaltext', GOALS[s.goal].text); },
  goalDone() { const g = $('goal'); g.classList.remove('small', 'pop'); void g.offsetWidth; g.classList.add('pop'); },
  badges(s) {
    const can = {
      research: Object.keys(RESEARCH).some((r) => S.researchOpen(s, r) && s.rp >= RESEARCH[r].cost),
      tools: Object.keys(TOOLS).some((t) => { const n = TOOLS[t].levels[s.tools[t] + 1]; return n && S.canPay(s, n.cost); }),
      ship: !!SHIPS[s.ship + 1] && S.unlocked(s, SHIPS[s.ship + 1]) && S.canPay(s, SHIPS[s.ship + 1].cost),
    };
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('dot', !!can[b.dataset.tab]));
  },
  // Speech. Resolves when the last line is tapped away, or at once if the scene is skipped.
  async say(lines) {
    for (const [who, text] of lines) {
      if (G.skip) break;
      const box = $('talk'); box.classList.add('on'); $('who').textContent = who; $('who').style.display = who ? '' : 'none'; $('line').textContent = '';
      sfx.talk(who);
      await new Promise((done) => {
        let n = 0, over = false;
        const t = setInterval(() => { n += 2; $('line').textContent = text.slice(0, n); if (n >= text.length) clearInterval(t); }, 28);
        const next = () => { if (n < text.length) { n = text.length; $('line').textContent = text; clearInterval(t); } else end(); };
        const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') next(); };
        const end = () => { if (over) return; over = true; clearInterval(t); box.removeEventListener('click', next); removeEventListener('keydown', key); G.onSkip = null; done(); };
        G.onSkip = end; box.addEventListener('click', next); addEventListener('keydown', key);
      });
    }
    $('talk').classList.remove('on');
  },
  fade(v, color = '#000', sec = 0.5) { const f = $('fade'); f.style.background = color; f.style.transition = `opacity ${sec}s`; void f.offsetWidth; f.style.opacity = v; f.style.pointerEvents = v ? 'auto' : 'none'; return new Promise((r) => setTimeout(r, sec * 1000)); },
  // buttons: [label, value]. Resolves with the value picked.
  ask(title, html, buttons) {
    return new Promise((done) => {
      release();
      const d = $('dialog'); d.innerHTML = `<div><h2>${title}</h2>${html}<p class="row">${buttons.map(([l], i) => `<button class="${i ? '' : 'go'}" data-i="${i}">${l}</button>`).join('')}</p></div>`; d.classList.add('on');
      d.onclick = (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; sfx.tap(); d.classList.remove('on'); done(buttons[b.dataset.i][1]); };
    });
  },
  tickPanel() { if (open && performance.now() - clickPending > 600) drawPanel(false); if (open) bars(); },
};
function set(id, t) { const e = $(id); if (e.textContent !== t) e.textContent = t; }
function bars() { document.querySelectorAll('.prog[data-plot]').forEach((e) => { const m = G.s.machines.find((x) => x.plot === +e.dataset.plot); if (m) e.firstElementChild.style.transform = `scaleX(${m.t / S.recipeOf(m).time})`; }); }
const btn = (label, d, a, b, on = true, cls = '') => `<button data-do="${d}" data-a="${a}" data-b="${b ?? ''}" class="${cls}${on ? '' : ' cant'}">${label}</button>`;

function drawPanel(force) {
  const s = G.s, html = { barn, farm, research, tools, ship, menu }[tab](s);
  document.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.classList.toggle('sel', b.dataset.tab === tab));
  if (!force && html === lastHtml) return;
  lastHtml = html; $('body').innerHTML = html; bars();
}
function barn(s) {
  const ks = Object.keys(ITEMS).filter((k) => s.total[k]);
  const rate = {};
  for (const m of s.machines) if (!S.stalled(s, m)) { const r = S.recipeOf(m); for (const k in r.out) rate[k] = (rate[k] || 0) + (r.out[k] / r.time) * [0, 1, 1.6, 2.4, 3.6, 5][m.lvl] * 60; }
  for (const p in s.outposts) { const k = PLANETS[p].outpost; rate[k] = (rate[k] || 0) + (s.outposts[p].n / OUTPOST_TIME) * 60; }
  return `<h2>Barn</h2>${ks.length ? '' : '<p>Empty, apart from the spiders. Dig something up and carry it to the barn.</p>'}<div class="grid">${ks.map((k) => `<div class="item">${icon(k)}<b>${num(S.count(s, k))}</b><span>${ITEMS[k].name}</span><small>${rate[k] ? `${rate[k].toFixed(rate[k] < 10 ? 1 : 0)} made a minute` : '&nbsp;'}</small></div>`).join('')}</div>`;
}
const statusText = (s, m) => { const w = S.stalled(s, m); return w === null ? 'Running' : w === 'off' ? 'Switched off' : w === 'full' ? 'Enough in the barn' : `Needs ${S.nameOf(w).toLowerCase()}`; };
function farm(s) {
  const total = S.plotCount(s), used = new Set(s.machines.map((m) => m.plot));
  const list = [...s.machines].sort((a, b) => a.plot - b.plot);
  const cards = list.map((m) => {
    const r = S.recipeOf(m), sel = openPlot === m.plot, d = MACHINES[m.type], w = S.stalled(s, m);
    const head = `<button class="head" data-do="open" data-a="${m.plot}">${icon(Object.keys(r.out)[0])}<b>${d.name} <small>level ${m.lvl}</small></b><span class="${w && w !== 'full' ? 'warn' : ''}">${statusText(s, m)}</span></button><div class="prog" data-plot="${m.plot}"><i></i></div>`;
    if (!sel) return `<div class="card">${head}</div>`;
    const rs = S.recipesOf(s, m.type), up = m.lvl < S.maxLevel(s);
    return `<div class="card sel">${head}<p>${d.blurb}</p>${rs.length > 1 ? `<div class="pick">${rs.map((x) => btn(`${icon(Object.keys(x.out)[0] === 'rp' ? Object.keys(x.in)[0] : x.id)}<span>${x.name || S.nameOf(x.id)}</span>`, 'recipe', m.plot, x.id, true, x.id === m.recipe ? 'sel' : '')).join('')}</div>` : ''}
      <p class="flow">${flowHtml(r)} <small>every ${(r.time / [0, 1, 1.6, 2.4, 3.6, 5][m.lvl]).toFixed(1)} s</small></p>
      <p class="row">${up ? btn(`Upgrade to level ${m.lvl + 1}`, 'up', m.plot, '', S.canPay(s, S.upgradeCost(m)), 'go') + costHtml(s, S.upgradeCost(m)) : `<small>${m.lvl >= 5 ? 'Top level.' : 'Research better bearings to upgrade.'}</small>`}</p>
      <p class="row">${btn(m.on ? 'Switch off' : 'Switch on', 'toggle', m.plot)}${['smelter', 'workshop', 'still'].includes(m.type) ? btn(m.limit ? `Stops at ${m.limit}` : 'Never stops', 'limit', m.plot) : ''}${btn('Take down', 'remove', m.plot)}</p></div>`;
  }).join('');
  const free = []; for (let i = 0; i < total; i++) if (!used.has(i)) free.push(i);
  const plot = free.includes(openPlot) ? openPlot : free[0];
  const build = free.length ? Object.entries(MACHINES).filter(([, d]) => S.unlocked(s, d)).map(([id, d]) => `<div class="card"><p><b>${d.name}</b><br>${d.blurb}</p><p class="row">${btn('Build', 'build', id, plot, S.canPay(s, d.cost), 'go')}${costHtml(s, d.cost)}</p></div>`).join('') : '<p>Every plot is full. Research more land, or take something down. You get the materials back.</p>';
  const b = `<h2>Build <small>${free.length} of ${total} plots free</small></h2>${build}`;
  return free.includes(openPlot) ? b + `<h2>Machines</h2>${cards}` : `<h2>Machines</h2>${cards}${b}`;
}
function research(s) {
  const all = Object.entries(RESEARCH), openR = all.filter(([id]) => S.researchOpen(s, id)), got = all.filter(([id]) => s.research[id]);
  const next = all.filter(([id]) => !s.research[id] && !S.researchOpen(s, id));
  return `<h2>Research <small>${icon('rp')} ${num(s.rp)} points</small></h2>${Object.keys(s.research).length || s.rp ? '' : '<p>Build a potting-shed lab to earn research points.</p>'}
    ${openR.map(([id, r]) => `<div class="card"><p><b>${r.name}</b><br>${r.text}</p><p class="row">${btn('Research', 'research', id, '', s.rp >= r.cost, 'go')}<span class="cost${s.rp < r.cost ? ' short' : ''}">${icon('rp')}${num(s.rp)}/${r.cost}</span></p></div>`).join('')}
    ${next.length ? `<h2>Later</h2>${next.map(([, r]) => `<p class="later"><b>${r.name}</b> after ${r.req.filter((q) => !s.research[q]).map((q) => RESEARCH[q].name.toLowerCase()).join(' and ') || 'you find a scrap core'}</p>`).join('')}` : ''}
    ${got.length ? `<h2>Known</h2><p>${got.map(([, r]) => r.name).join(', ')}</p>` : ''}`;
}
function tools(s) {
  return `<h2>Tools</h2>${Object.entries(TOOLS).map(([id, t]) => {
    const now = t.levels[s.tools[id]], n = t.levels[s.tools[id] + 1];
    return `<div class="card"><p><b>${t.name}: ${now.name}</b></p>${n ? `<p>Next: ${n.name}. ${n.text}</p><p class="row">${btn('Make it', 'tool', id, '', S.canPay(s, n.cost), 'go')}${costHtml(s, n.cost)}</p>` : '<p>The best there is.</p>'}</div>`;
  }).join('')}`;
}
function ship(s) {
  const n = SHIPS[s.ship + 1];
  return `<h2>Ship</h2>${s.ship ? `<div class="card"><p><b>${SHIPS[s.ship].name}</b><br>${SHIPS[s.ship].text} Uses ${SHIPS[s.ship].fuel} fuel to leave Earth. You have ${num(S.count(s, 'fuel'))}.</p></div>` : '<p>There is an old grain silo at the east end of the farm. It is roughly ship-shaped.</p>'}
    ${n ? `<div class="card"><p><b>${n.name}</b><br>${n.text}</p><p class="row">${S.unlocked(s, n) ? btn('Build', 'ship', '', '', S.canPay(s, n.cost), 'go') : `<small>Research ${RESEARCH[n.needs].name.toLowerCase()} first.</small>`}${costHtml(s, n.cost)}</p></div>` : ''}
    ${Object.keys(s.outposts).length ? `<h2>Outposts</h2>${Object.entries(s.outposts).map(([p, o]) => `<p>${PLANETS[p].name}: ${o.n} of ${OUTPOST_MAX}, sending ${icon(PLANETS[p].outpost)} ${ITEMS[PLANETS[p].outpost].name.toLowerCase()}</p>`).join('')}` : ''}
    ${s.leftEarth ? `<h2>Worlds</h2>${Object.entries(PLANETS).filter(([, p]) => (p.galaxy === 'sol' || s.visitedAndroid) && (!p.hidden || S.chartWhole(s))).map(([id, p]) => `<p><b>${p.name}</b>. ${p.text} ${Object.keys(p.nodes).map(icon).join(' ')}${S.landingBlock(s, id) ? ` <small>Needs ${SHIPS[p.ship].name}.</small>` : ''}</p>`).join('')}` : ''}`;
}
function menu(s) {
  return `<h2>Settings</h2><p class="row">${btn(`Music: ${s.settings.music ? 'on' : 'off'}`, 'set', 'music')}${btn(`Sound: ${s.settings.sound ? 'on' : 'off'}`, 'set', 'sound')}</p>
    <h2>How to play</h2><p>Drag your left thumb to walk. On Earth, push into the ground to dig and push up to climb. Drag on the right to look around once you are in space.</p><p>Tap a machine on the farm to open it. Machines keep working while the game is closed, for up to 8 hours.</p>
    <h2>Saved game</h2><p>The game saves by itself.</p><p class="row">${btn('Start again', 'reset', '')}</p><p><small>Furthest Field 0.1. Fonts: Alfa Slab One and Barlow, SIL Open Font License. Drawn with three.js, MIT License.</small></p>`;
}
async function act(d, a, b) {
  const s = G.s, m = s.machines.find((x) => x.plot === +a);
  let ok = true, snd = 'build';
  if (d === 'open') { openPlot = openPlot === +a ? null : +a; snd = 'tap'; }
  else if (d === 'recipe') { S.setRecipe(s, m, b); snd = 'tap'; }
  else if (d === 'up') ok = S.upgradeMachine(s, m);
  else if (d === 'toggle') { m.on = !m.on; snd = 'tap'; }
  else if (d === 'limit') { S.cycleLimit(m); snd = 'tap'; }
  else if (d === 'remove') { S.removeMachine(s, m); openPlot = null; }
  else if (d === 'build') { ok = S.buildMachine(s, a, +b); if (ok) openPlot = +b; }
  else if (d === 'research') { ok = S.doResearch(s, a); snd = 'learn'; if (ok) ui.toast(`Learned: ${RESEARCH[a].name}`); }
  else if (d === 'tool') { ok = S.upgradeTool(s, a); if (ok) ui.toast(`Made: ${TOOLS[a].levels[s.tools[a]].name}`); }
  else if (d === 'ship') { ok = S.buildShip(s); if (ok) { ui.toast(`Built: ${SHIPS[s.ship].name}`); G.place.shipChanged?.(); } }
  else if (d === 'set') { s.settings[a] = !s.settings[a]; G.applySettings(); snd = 'tap'; }
  else if (d === 'reset') { snd = 'tap'; if (await ui.ask('Start again?', '<p>This wipes your farm, your ship and everything you have found.</p>', [['Keep playing', false], ['Wipe and restart', true]])) return G.reset(); }
  if (ok) { sfx[snd](); G.changed(); } else { sfx.no(); ui.toast('You do not have enough yet.', true); }
  lastHtml = ''; drawPanel(true);
}
export { OUTPOST_COST, costHtml };
