/* Joins the rules, the picture and the buttons. */
(function () {
  'use strict';
  var KEY = 'firstgreen.save', OPT = 'firstgreen.options', C = Core;
  function $(id) { return document.getElementById(id); }
  function icon(id) { return '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* no storage here: play on without saving */ } }
  function text(el, t) { if (el.textContent !== t) el.textContent = t; }

  var opt = { sound: true, buzz: true };
  try { var o = JSON.parse(read(OPT) || '{}'); if (o.sound === false) opt.sound = false; if (o.buzz === false) opt.buzz = false; } catch (e) { /* defaults */ }
  Sound.on = opt.sound;

  var saved = read(KEY), s = (saved && C.load(saved, Date.now())) || C.newGame(Date.now());
  if (saved && !C.load(saved, 0)) write(KEY + '.broken', saved);   // keep an unreadable save rather than lose it
  var fresh = !saved, amount = 1, wasDone = s.done, dragged = false;

  var TABS = [
    { id: 'heat', name: 'Heat', color: 'var(--heat)' }, { id: 'oxy', name: 'Oxygen', color: 'var(--oxy)' }, { id: 'plant', name: 'Life', color: 'var(--plant)' }
  ];
  var scene = new Scene({ globe: $('globe'), over: $('over'), stars: $('stars'), box: $('sky') });
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  scene.calm = calm.matches; if (calm.addEventListener) calm.addEventListener('change', function () { scene.calm = calm.matches; });

  function buzz(ms) { if (opt.buzz && navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) try { navigator.vibrate(ms); } catch (e) { /* not allowed here */ } }
  var toastTimer;
  function toast(t) { $('toast').textContent = t; $('toast').className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').className = ''; }, 2600); }
  function save() { s.last = Date.now(); write(KEY, C.save(s)); }
  window.saveNow = save;
  window.setInsets = function (t, r, b, l) { var d = document.documentElement.style; d.setProperty('--t', t + 'px'); d.setProperty('--r', r + 'px'); d.setProperty('--b', b + 'px'); d.setProperty('--l', l + 'px'); layout(); };

  /* ---- tabs and purse ---- */
  var places = {};     // how far down each shop the player was
  $('tabs').innerHTML = TABS.map(function (t) {
    return '<button role="tab" id="t-' + t.id + '" aria-controls="shop" style="--k:' + t.color + '"><span>' + t.name + '<small></small></span><strong></strong><i></i></button>';
  }).join('');
  TABS.forEach(function (t) { $('t-' + t.id).onclick = function () { places[s.tool] = $('shop').scrollTop; s.tool = t.id; rebuild(); $('shop').scrollTop = places[t.id] || 0; }; });
  $('amount').innerHTML = [1, 10, 'Max'].map(function (n) { return '<button data-n="' + n + '">' + (n === 'Max' ? n : '×' + n) + '</button>'; }).join('');
  $('amount').onclick = function (e) { var b = e.target.closest('button'); if (b) { amount = b.dataset.n === 'Max' ? 'Max' : +b.dataset.n; update(); } };
  $('keeper').onclick = function () { s.keeper = !s.keeper; toast(s.keeper ? 'The groundskeeper is buying what you ticked' : 'The groundskeeper is resting'); update(); };

  function deg(c) { return (c < -.5 ? '−' : '') + Math.abs(Math.round(c)) + ' °C'; }
  function pct(v) { return (v < 10 && v > 0 ? v.toFixed(1) : Math.floor(v + 1e-9)) + '%'; }
  function per(n) { return (n < 0 ? '−' : '+') + C.fmt(Math.abs(n)) + '/s'; }

  /* ---- shop ---- */
  var shape = '';
  function shapeNow() {   // the rows only need rebuilding when what is on offer changes
    return [s.planet, s.tool, s.done, C.perk(s, 'keeper')].concat(C.SHOPS[s.tool].map(function (_, i) { return +C.unlocked(s, s.tool, i); })).join();
  }
  function rebuild() {
    shape = shapeNow();
    var kind = s.tool, list = C.SHOPS[kind], html = '', shownLock = false;
    $('ground').dataset.tab = kind;
    TABS.forEach(function (t) { $('t-' + t.id).setAttribute('aria-selected', t.id === kind); });
    $('shop').className = s.done ? 'over' : '';
    var keeper = C.perk(s, 'keeper');
    if (s.done) html = finished();
    else if (keeper) html = '<div class="picks"><p></p><button data-all="0">All</button><button data-all="1">None</button></div>';
    if (!s.done) list.forEach(function (it, i) {
      if (C.unlocked(s, kind, i)) {
        html += '<div class="row" data-i="' + i + '">' + (keeper ? '<button class="ic auto" role="switch" aria-label="Let the groundskeeper buy ' + it.name + '">' + icon(it.id) + '<i>' + icon('check') + '</i></button>' : '<div class="ic">' + icon(it.id) + '</div>') + '<div><h3>' + it.name + ' <b></b></h3><p></p><div class="mile" title="Doubles every ' + C.milestoneAt(s, kind) + '"></div></div><button class="buy"></button></div>';
      } else if (!shownLock) {
        shownLock = true;
        var n = kind === 'plant' ? C.needs(s, i) : null;
        html += '<div class="row locked"><div class="ic">' + icon(it.id) + '</div><div><h3>' + it.name + '</h3><p>' +
          (n ? 'Grows at ' + deg(n.c) + ' with ' + n.o.toFixed(1) + '% oxygen' : 'Buy a ' + list[i - 1].name.toLowerCase() + ' first') + '</p></div></div>';
      }
    });
    $('shop').innerHTML = html;
    update();
  }
  function finished() {
    var p = C.planetAt(s.planet), n = C.planetAt(s.planet + 1);
    return '<div class="done"><h2>' + p.name + ' is thriving</h2><div class="gain">' + icon('bloom') + '+' + C.bloomsFor(s) + ' blooms, in ' + C.fmtTime(s.times[s.times.length - 1] || 0) + '</div>' +
      '<button class="go" id="go">Travel to ' + n.name + '</button>' +
      '<p><b>' + n.trait + '.</b> ' + n.about + '</p><p>Seeds and machines stay behind. Each thriving world makes everything on the next one 60% stronger, and blooms buy upgrades.</p>' +
      (C.starsFor(s) ? '<p><b>Or begin again.</b> Starting over from Pell now is worth ' + stars(C.starsFor(s)) + ' for the star tree.</p><button class="plain" id="see">Look at the star tree</button>' : '') + '</div>';
  }
  $('shop').onclick = function (e) {
    if (e.target.closest('#go')) { travel(); return; }
    if (e.target.closest('#see')) { open('tree'); return; }
    var all = e.target.closest('[data-all]'), one = e.target.closest('.auto');
    if (all || one) {
      if (all) s.skip[s.tool] = s.skip[s.tool].map(function () { return +all.dataset.all; });
      else { var j = +one.closest('.row').dataset.i; s.skip[s.tool][j] = 1 - s.skip[s.tool][j]; toast((s.skip[s.tool][j] ? 'You buy ' : 'Groundskeeper buys ') + C.SHOPS[s.tool][j].name.toLowerCase()); }
      if (all ? all.dataset.all === '0' : !s.skip[s.tool][j]) s.keeper = true;      // picking something puts them to work
      buzz(8); update(); save(); return;
    }
    var b = e.target.closest('.buy'); if (!b) return;
    var row = b.closest('.row'), i = +row.dataset.i, own = s.own[s.tool][i];
    var n = amount === 'Max' ? C.maxBuy(s, s.tool, i) : amount;
    if (!C.buy(s, s.tool, i, n)) return;
    var every = C.milestoneAt(s, s.tool), up = C.milestones(s.own[s.tool][i], every) > C.milestones(own, every);
    if (up) { Sound.milestone(); buzz(25); toast(C.SHOPS[s.tool][i].name + ' output doubled at ' + Math.floor(s.own[s.tool][i] / every) * every); }
    else { Sound.buy(); buzz(8); }
    row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop');
    refresh();
  };

  function update() {
    var r = C.rates(s), kind = s.tool, bal = C.balanced(s);
    var net = { heat: r.heat - C.leak(s, 'heat'), oxy: r.oxy - C.leak(s, 'oxy') };
    var h = C.heatPct(s), ox = C.oxyPct(s);
    var vals = { heat: [deg(C.celsius(s)), h >= 1 ? 'warm' : per(net.heat), h], oxy: [pct(C.oxygen(s)), ox >= 1 ? 'full' : per(net.oxy), ox], plant: [pct(s.life * 100), '', s.life] };
    TABS.forEach(function (t) {
      var el = $('t-' + t.id), v = vals[t.id];
      text(el.querySelector('strong'), v[0]); text(el.querySelector('small'), v[1]); el.querySelector('i').style.setProperty('--v', v[2].toFixed(4));
    });
    text($('seeds'), C.fmt(s.seeds));
    text($('rate'), per(r.seeds) + (bal ? ', balance ×' + C.balanceBonus(s) : ''));
    text($('blooms'), C.fmt(s.blooms));
    $('b-perks').classList.toggle('can', C.PERKS.some(function (p) { return C.perk(s, p.id) < p.max && C.perkCost(s, p.id) <= s.blooms; }) || C.SKILLS.some(function (k) { return C.canSkill(s, k.id); }));
    text($('climate'), C.climate(s));
    $('sky').style.setProperty('--dawn', s.life.toFixed(2));
    [].forEach.call($('amount').children, function (b) { b.setAttribute('aria-pressed', b.dataset.n === String(amount)); });
    $('keeper').hidden = !C.perk(s, 'keeper'); $('keeper').setAttribute('aria-pressed', s.keeper);
    text($('hint'), hint(h, ox, net, bal));
    if (s.done) return;
    var picks = $('shop').querySelector('.picks');
    if (picks) {
      var open = C.SHOPS[kind].filter(function (_, i) { return C.unlocked(s, kind, i); }).length, on = C.SHOPS[kind].filter(function (_, i) { return C.unlocked(s, kind, i) && !s.skip[kind][i]; }).length;
      text(picks.querySelector('p'), !s.keeper ? 'Groundskeeper is resting. Auto wakes them' : 'Groundskeeper buys ' + on + ' of ' + open + ' here. Tap a picture to change');
    }
    var mult = C.kindMult(s, kind) * (kind === 'plant' ? 1 + 3 * s.life : 1);
    [].forEach.call($('shop').querySelectorAll('.row[data-i]'), function (row) {
      var i = +row.dataset.i, it = C.SHOPS[kind][i], own = s.own[kind][i], n = amount === 'Max' ? Math.max(1, C.maxBuy(s, kind, i)) : amount, c = C.cost(s, kind, i, n), b = row.querySelector('.buy');
      text(row.querySelector('h3 b'), own ? String(own) : '');
      text(row.querySelector('p'), own ? per(it.rate * own * C.milestones(own, C.milestoneAt(s, kind)) * mult) + (kind === 'plant' ? ' seeds' : kind === 'heat' ? ' heat' : ' oxygen') : it.note);
      row.querySelector('.mile').style.setProperty('--v', own % C.milestoneAt(s, kind) / C.milestoneAt(s, kind));
      var label = C.fmt(c) + '|' + n; if (b.dataset.l !== label) { b.dataset.l = label; b.innerHTML = C.fmt(c) + '<small>' + (n > 1 ? 'buy ' + n : 'seeds') + '</small>'; b.setAttribute('aria-label', 'Buy ' + n + ' ' + it.name + ' for ' + C.fmt(c) + ' seeds'); }
      b.disabled = c > s.seeds;
      var au = row.querySelector('.auto'); if (au) { au.setAttribute('aria-checked', !s.skip[kind][i]); au.classList.toggle('rest', !s.keeper); }
    });
  }

  // One line that always says the next useful thing.
  function hint(h, ox, net, bal) {
    var p = C.planetAt(s.planet), plants = s.own.plant.some(Boolean);
    if (s.done) return p.name + ' can look after itself now';
    if (s.planet === 0 && s.stats.taps < 8) return 'Tap the planet to warm it';
    if (s.planet === 0 && !plants && s.own.heat[0] < 1 && s.seeds < 10) return 'Keep tapping. Every tap finds seeds';
    if (!plants) return s.tool === 'plant' ? 'Plant lichen to start earning seeds' : 'Open Life and plant some lichen';
    if (p.mods.leakH && net.heat < 0 && h < .99) return 'Losing heat. Build more heat machines';
    if (p.mods.leakO && net.oxy < 0 && ox < .99) return 'Losing oxygen. Build more oxygen machines';
    if (h - ox > .12) return 'Life is short of oxygen';
    if (ox - h > .12) return 'Life is short of heat';
    if (h >= 1 && ox >= 1) return 'Warm and breathable. Life is spreading';
    if (s.planet === 0 && bal && s.life < .5) return 'Heat and oxygen in balance: everything runs ×' + C.balanceBonus(s);
    return C.stage(s.life) + (dragged || s.stats.taps < 30 ? '' : '. Drag to look around');
  }

  function refresh() { if (shape !== shapeNow()) rebuild(); else update(); }

  function travel() {
    if (!C.travel(s)) return;
    wasDone = false; scene.setPlanet(C.planetAt(s.planet), { heat: 0, oxy: 0, life: 0 });
    names(); rebuild(); save();
    if (C.PERKS.some(function (p) { return C.perkCost(s, p.id) <= s.blooms && C.perk(s, p.id) < p.max; })) open('perks');
  }
  function layout() { scene.top = $('trait').getBoundingClientRect().bottom + 15; scene.resize(); }
  function stars(n) { return C.fmt(n) + (n === 1 ? ' starseed' : ' starseeds'); }
  function rebirth() {
    var n = C.starsFor(s); if (!C.rebirth(s)) return;
    wasDone = false; picked = 'root'; begin(); save(); Sound.thrive(); buzz([40, 60, 120]); open('tree'); toast('+' + stars(n));
  }
  function names() { var p = C.planetAt(s.planet); text($('world'), p.name); text($('trait'), p.trait); }

  /* ---- touching the planet: taps, holding, and dragging to turn it ---- */
  var over = $('over'), fingers = {};
  function strike(x, y) {
    var d = scene.pick(x, y); if (!d) return false;
    var kind = s.tool === 'heat' ? 0 : s.tool === 'oxy' ? 1 : 2, got = C.tap(s);
    scene.tapAt(d, x, y, kind, '+' + C.fmt(got.gas || got.seeds));
    Sound.tap(kind); buzz(6);
    return true;
  }
  function at(e) { var b = over.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  over.addEventListener('pointerdown', function (e) {
    var p = at(e), f = fingers[e.pointerId] = { x: p[0], y: p[1], x0: p[0], y0: p[1], drag: false };
    try { over.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ }
    if (strike(p[0], p[1])) f.timer = setInterval(function () { strike(f.x, f.y); }, 230);
    if (s.stats.taps < 12) refresh();
  });
  over.addEventListener('pointermove', function (e) {
    var f = fingers[e.pointerId]; if (!f) return;
    var p = at(e), dx = p[0] - f.x, dy = p[1] - f.y;
    if (!f.drag && Math.hypot(p[0] - f.x0, p[1] - f.y0) > 14) { f.drag = dragged = true; clearInterval(f.timer); }
    if (f.drag && Object.keys(fingers).length === 1) {
      scene.held = true; scene.yaw += dx / scene.R; scene.pitch = Math.max(-1, Math.min(1, scene.pitch + dy / scene.R));
      scene.spin = Math.max(-3, Math.min(3, dx / scene.R * 40));
    }
    f.x = p[0]; f.y = p[1];
  });
  function lift(e) { var f = fingers[e.pointerId]; if (f) { clearInterval(f.timer); delete fingers[e.pointerId]; } if (!Object.keys(fingers).length) scene.held = false; }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { over.addEventListener(n, lift); });
  over.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  over.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); strike(scene.cx, scene.cy); } });

  /* ---- comets ---- */
  var cometIn = 50 + Math.random() * 40;
  function comet() {
    var b = document.createElement('button'), life = setTimeout(gone, 11000); b.id = 'comet'; b.setAttribute('aria-label', 'Catch the comet');
    b.style.top = 14 + Math.random() * 40 + '%';
    b.innerHTML = '<svg viewBox="0 0 76 76"><path d="M2 60 52 24 58 36z" fill="#9BD7EE" opacity=".45"/><path d="M16 54 52 27 57 34z" fill="#E6F7FD" opacity=".7"/><circle cx="55" cy="29" r="9" fill="#F3FBFD"/><circle cx="58" cy="32" r="5" fill="#A9CBD8"/></svg>';
    function gone() { clearTimeout(life); b.remove(); }
    b.addEventListener('pointerdown', caught); b.addEventListener('click', caught);
    var once = false;
    function caught(e) {
      e.preventDefault(); if (once) return; once = true;
      var g = C.comet(s); gone(); Sound.comet(); buzz([15, 40, 15]);
      toast('Comet caught: +' + C.fmt(g.seeds) + ' seeds' + (g.gas ? ', +' + C.fmt(g.gas) + (g.kind === 'heat' ? ' heat' : ' oxygen') : '')); refresh();
    }
    $('sky').appendChild(b);
  }

  /* ---- sheets ---- */
  var picked = 'root';
  function pages(on) {
    return '<div class="pages" role="group">' + [['perks', 'bloom', C.fmt(s.blooms) + (s.blooms === 1 ? ' bloom' : ' blooms')], ['tree', 'star', stars(s.stars)]].map(function (p) {
      return '<button data-page="' + p[0] + '" aria-pressed="' + (p[0] === on) + '">' + icon(p[1]) + p[2] + '</button>';
    }).join('') + '</div>';
  }
  var far = false;     // the whole tree at once, or close up
  function spot(k) {
    var cx = far ? 40 : 98, cy = far ? 37 : 94, bend = Math.sin(k.row * .8 + k.col * 1.7) * cx * .13;
    return [(k.col + .5) * cx + (k.row ? bend : 0), (23 - k.row) * cy - (far ? 12 : 40)];
  }
  function treeSize() { return far ? [360, 23 * 37 + 14] : [882, 23 * 94 + 20]; }
  function tree() {
    var size = treeSize(), n = C.starsFor(s), left = C.REBIRTH_AT - s.planet - (s.done ? 1 : 0), have = Object.keys(s.skills).length;
    var limbs = '', nodes = '', r = spot(C.skillById('root'));
    C.SKILLS.forEach(function (k) {
      var b = spot(k), own = C.skill(s, k.id), twig = k.col % 2 === 0 && k.col !== 4, w = (twig ? 5 : 15 - k.row * .45) * (far ? .45 : 1);
      k.from.forEach(function (f) {
        var a = spot(C.skillById(f)), m = (a[1] + b[1]) / 2;
        limbs += '<path style="stroke-width:' + Math.max(1.5, w).toFixed(1) + '" class="' + (own ? 'lit ' + k.hue : C.skill(s, f) ? 'open' : '') + '" d="M' + a.map(Math.round).join(' ') + 'C' + [a[0], m, b[0], m, b[0], b[1]].map(Math.round).join(' ') + '"/>';
      });
      nodes += '<button data-skill="' + k.id + '" class="' + k.hue + (own ? ' own' : C.canSkill(s, k.id) ? ' can' : '') + '" aria-label="' + k.name + (own ? ', grown' : '') + '" aria-pressed="' + (k.id === picked) + '" style="left:' + Math.round(b[0]) + 'px;top:' + Math.round(b[1]) + 'px"><span>' + icon(k.icon) + '</span>' + (far ? '' : k.name) + '</button>';
    });
    return pages('tree') + '<div class="again">' + (n ? '<p>Go back to Pell and give up your seeds, blooms and bloom upgrades. The star tree stays.</p><button class="go" id="again">Begin again<br>+' + stars(n) + '</button>' :
        '<p><b>Begin again.</b> Finish ' + left + ' more ' + (left === 1 ? 'world' : 'worlds') + ' and you can restart from Pell for starseeds. The further you get, the more you earn.</p>') + '</div>' +
      '<div class="wood' + (far ? ' far' : '') + '"><div class="tree" style="width:' + size[0] + 'px;height:' + size[1] + 'px"><svg width="' + size[0] + '" height="' + size[1] + '" aria-hidden="true"><path style="stroke-width:' + (far ? 9 : 20) + '" class="' + (C.skill(s, 'root') ? 'lit star' : '') + '" d="M' + r[0] + ' ' + size[1] + 'V' + r[1] + '"/>' + limbs + '</svg>' + nodes + '</div></div>' +
      '<button id="zoom">' + (far ? 'Close up' : 'Whole tree') + '</button><span id="grown">' + have + ' of ' + C.SKILLS.length + ' grown</span>' +
      '<div class="pick">' + pickHtml() + '</div>';
  }
  function pickHtml() {
    var k = C.skillById(picked), own = C.skill(s, k.id);
    return '<div><h3>' + k.name + '</h3><p>' + k.note + '.' + (!own && !C.skillOpen(s, k.id) ? ' Needs ' + k.from.filter(function (f) { return !C.skill(s, f); }).map(function (f) { return C.skillById(f).name; }).join(' and ') + '.' : '') + '</p></div><button class="buy" id="learn"' + (C.canSkill(s, k.id) ? '' : ' disabled') + '>' + (own ? 'Grown' : C.fmt(k.cost) + '<small>' + (k.cost === 1 ? 'starseed' : 'starseeds') + '</small>') + '</button>';
  }
  function look(id) {       // bring a skill to the middle of the view
    var w = $('sheet-body').querySelector('.wood'), b = spot(C.skillById(id));
    w.scrollLeft = b[0] - w.clientWidth / 2; w.scrollTop = b[1] - w.clientHeight * (id === 'root' ? .8 : .5);
  }
  function nextSkill() {    // the cheapest one within reach, else the one last looked at
    var best = null; C.SKILLS.forEach(function (k) { if (C.canSkill(s, k.id) && (!best || k.cost < best.cost)) best = k; });
    return best ? best.id : picked;
  }
  function redraw() {
    var b = $('sheet-body'), y = b.scrollTop, w = b.querySelector('.wood'), at = w && [w.scrollLeft, w.scrollTop];
    b.innerHTML = SHEETS[sheet][1](); b.scrollTop = y;
    w = b.querySelector('.wood'); if (w && at) { w.scrollLeft = at[0]; w.scrollTop = at[1]; }
  }
  var sheet = '', back = null, SHEETS = {
    tree: ['Upgrades', tree],
    perks: ['Upgrades', function () {
      return pages('perks') + '<p>You have <b>' + C.fmt(s.blooms) + '</b>. Each world you finish gives more. These last until you begin again.</p>' + C.PERKS.map(function (p) {
        var l = C.perk(s, p.id), c = C.perkCost(s, p.id), full = l >= p.max;
        return '<div class="row"><div class="ic">' + icon({ hands: 'sun', kilns: 'kiln', lungs: 'forge', old: 'grass', roots: 'fern', packet: 'lichen', pitch: 'worlds', sleep: 'moss', keeper: 'flower' }[p.id]) + '</div><div><h3>' + p.name + (l && p.max > 1 ? ' <b>' + l + '</b>' : '') + '</h3><p>' + p.note + '</p></div>' +
          '<button class="buy" data-perk="' + p.id + '"' + (full || c > s.blooms ? ' disabled' : '') + '>' + (full ? (p.max > 1 ? 'Full' : 'Hired') : C.fmt(c) + '<small>' + (c === 1 ? 'bloom' : 'blooms') + '</small>') + '</button></div>';
      }).join('');
    }],
    worlds: ['Worlds', function () {
      var out = '<p>Everything runs ×' + C.fmt(C.worldBonus(s)) + ' thanks to ' + s.planet + (s.planet === 1 ? ' thriving world.' : ' thriving worlds.') + '</p>';
      for (var i = Math.max(0, s.planet - 11); i <= Math.max(s.planet + 1, C.PLANETS.length - 1); i++) {
        var p = C.planetAt(i), won = i < s.planet, now = i === s.planet, seen = i <= s.planet + 1;
        var img = !seen ? '' : now ? scene.portrait({ name: p.name + Math.round(s.life * 20) + Math.round(C.heatPct(s) * 20), look: p.look }, { heat: C.heatPct(s), oxy: C.oxyPct(s), life: s.life }) : scene.portrait(p, won ? { heat: 1, oxy: 1, life: 1 } : { heat: 0, oxy: 0, life: 0 });
        out += '<div class="world' + (now ? ' now' : '') + '">' + (img ? '<img alt="" src="' + img + '">' : '<div class="ph"></div>') + '<div><h3>' + (seen ? p.name : 'Uncharted') + '</h3><p>' +
          (won ? 'Thriving, in ' + C.fmtTime(s.times[i] || 0) : seen ? p.trait + '. ' + p.about : 'Too far to see from here') + '</p></div></div>';
      }
      return out;
    }],
    set: ['Settings', function () {
      function sw(k, n) { return '<button class="set" role="switch" data-opt="' + k + '" aria-checked="' + opt[k] + '">' + n + '<span class="sw"></span></button>'; }
      return sw('sound', 'Sound') + sw('buzz', 'Vibration') +
        '<ul class="how"><li><b>Heat and oxygen</b> decide how much life a world can hold. The lower of the two is the limit.</li><li><b>Balance:</b> keep both gauges close together and everything works harder.</li><li><b>Plants</b> earn seeds, more as life spreads. Seeds buy machines.</li><li><b>Every 25</b> of anything doubles its output.</li><li><b>The surface</b> follows the real readings. Ice breaks at the equator near −20 °C, seas open around 0 °C, and the sky turns blue as oxygen climbs.</li><li><b>Begin again</b> after three worlds to earn starseeds for the star tree.</li><li><b>The groundskeeper</b>, hired with blooms, buys whatever you tick. Tap an item\'s picture to tick it.</li><li><b>Hold</b> the planet to keep tapping, or drag to turn it.</li><li><b>Away:</b> worlds keep growing for up to ' + C.offlineCap(s) / 3600 + ' hours.</li></ul>' +
        '<button class="plain" id="wipe">Start over from Pell</button>';
    }],
    away: ['While you were away', function () { return ''; }]
  };
  function open(id, html) {
    if (!sheet) back = document.activeElement;
    $('sheet-body').scrollTop = 0;
    if (id === 'tree') picked = nextSkill();
    sheet = id; $('sheet-title').textContent = SHEETS[id][0]; $('sheet-body').innerHTML = html || SHEETS[id][1](); $('sheet').hidden = false; $('sheet-in').className = id === 'tree' ? 'tall' : ''; if (id === 'tree') look(picked); $('game').inert = true; $('sheet-x').focus({ preventScroll: true });
  }
  function close() { if (!sheet) return false; sheet = ''; $('sheet').hidden = true; $('game').inert = false; if (back && back.focus) back.focus({ preventScroll: true }); return true; }
  window.goBack = close;
  $('b-perks').onclick = function () { open('perks'); }; $('b-worlds').onclick = function () { open('worlds'); }; $('b-set').onclick = function () { open('set'); };
  $('sheet-x').onclick = close;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  $('sheet').onclick = function (e) {
    if (e.target === this) { close(); return; }
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.page) open(b.dataset.page);
    else if (b.dataset.skill) { 
      var was = $('sheet-body').querySelector('[aria-pressed=true][data-skill]'); if (was) was.setAttribute('aria-pressed', false);
      picked = b.dataset.skill; b.setAttribute('aria-pressed', true); $('sheet-body').querySelector('.pick').innerHTML = pickHtml();
    }
    else if (b.id === 'zoom') { far = !far; redraw(); look(picked); }
    else if (b.id === 'learn') { if (C.buySkill(s, picked)) { Sound.milestone(); buzz(25); redraw(); update(); save(); } }
    else if (b.id === 'again') {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure? Tap again'; return; }
      rebirth();
    }
    else if (b.dataset.perk) { if (C.buyPerk(s, b.dataset.perk)) { Sound.milestone(); buzz(15); redraw(); update(); save(); } }
    else if (b.dataset.opt) { var k = b.dataset.opt; opt[k] = !opt[k]; b.setAttribute('aria-checked', opt[k]); Sound.on = opt.sound; write(OPT, JSON.stringify(opt)); if (k === 'sound') Sound.buy(); else buzz(20); }
    else if (b.id === 'ok') close();
    else if (b.id === 'wipe') {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Erase everything? Tap again'; return; }
      s = C.newGame(Date.now()); wasDone = false; close(); begin(); save(); toast('A fresh start');
    }
  };

  /* ---- the clock ---- */
  function away() {
    var a = C.offline(s, Date.now()); refresh();
    if (a && a.secs > 120 && a.seeds > 0 && !sheet) open('away', '<div class="done"><p>' + C.fmtTime(a.gone) + ' passed' + (a.gone > a.secs + 1 ? ', and your world grew for ' + C.fmtTime(a.secs) + ' of it' : '') + '.</p><h2>+' + C.fmt(a.seeds) + ' seeds</h2>' + (a.life > .01 ? '<p>Life spread by ' + pct(a.life * 100) + '.</p>' : '') + '<button class="go" id="ok">Back to work</button></div>');
  }
  var prev = 0, sinceUi = 0, sinceSave = 0, sinceDraw = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(1, (t - prev) / 1000); prev = t;
    if (!(dt > 0) || document.hidden) return;
    C.tick(s, dt); sinceUi += dt; sinceSave += dt; sinceDraw += dt;
    if (sinceDraw > .03) { scene.frame(sinceDraw, s); scene.adapt(sinceDraw * 1000 - 12); sinceDraw = 0; }   // about 30 a second is plenty, and kind to batteries
    if (sinceUi > .12) {
      sinceUi = 0; refresh();
      if (s.done && !wasDone) { wasDone = true; Sound.thrive(); buzz([40, 60, 40, 60, 120]); $('shop').scrollTop = 0; save(); }
    }
    if (sinceSave > 10) { sinceSave = 0; save(); }
    if (!s.done && s.stats.taps > 40 && !sheet) { cometIn -= dt; if (cometIn < 0) { cometIn = (80 + Math.random() * 80) / (C.skill(s, 't2') ? 2 : 1); comet(); } }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { Object.keys(fingers).forEach(function (k) { clearInterval(fingers[k].timer); delete fingers[k]; }); scene.held = false; Sound.pause(); save(); }
    else { prev = performance.now(); away(); }
  });
  window.addEventListener('pagehide', save);

  function begin() { var p = C.planetAt(s.planet); scene.setPlanet(p, { heat: C.heatPct(s), oxy: C.oxyPct(s), life: s.life }); names(); rebuild(); }
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('sky')); else window.addEventListener('resize', layout);
  begin(); layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  if (!fresh) away();
  window.firstgreen = { get state() { return s; }, set state(v) { s = v; wasDone = v.done; begin(); }, scene: scene, comet: comet };   // for the tests
  requestAnimationFrame(function (t) { prev = t; loop(t); });
})();
