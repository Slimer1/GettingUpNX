class_name BattleSim
extends RefCounted
## The whole battle, with no visuals and no player input. battle.gd only draws what happens here,
## so skipping runs these same steps faster and reaches the same outcome.

const DT := 1.0/15.0
const HX := 27.0; const HZ := 17.0
const FIELD := 130             # a full company of 90 plus every ally starts on the field; more would reinforce
const RESIST := {"cut":1.0,"pierce":.75,"blunt":.55,"fire":.5,"frost":.5,"storm":.25,"shadow":.6,"heal":0.0}

class U:
	var id := 0; var h: Hero; var side := 0; var ally := false
	var pos := Vector2(); var vel := Vector2(); var face := Vector2(1,0)
	var hp := 1.0; var maxhp := 1.0; var alive := true; var gone := false; var rout := false; var on := false
	var w: Dictionary; var dmg := 1.0; var ival := 1.0; var reach := 1.5; var spd := 4.0; var arm := 0.0; var block := 0.0; var soak := 0.0; var dodge := 0.0
	var heavy := false; var lvl := 1
	var cd := 0.0; var wind := -1.0; var target: U = null; var think := 0.0
	var slow := 0.0; var burn := 0.0; var burn_d := 0.0; var stun := 0.0; var burn_by: U = null
	var moving := false; var walked := 0.0; var pressed := 0; var kills := 0; var dealt := 0.0

var units: Array = []
var live := [[], []]           # on the field
var reserve := [[], []]
var start_n := [0, 0]
var bolts: Array = []          # {u, t, to, dur, hit, pos}
var ev: Array = []             # drained by the view; never read by the sim
var log_events := true
var t := 0.0; var over := false; var winner := -1; var end_t := -1.0
var rng := RandomNumberGenerator.new()
var practice := false
var tac := [0.0, 0.0]; var lead := [0.0, 0.0]; var fearless := [false, false]
var grid := {}
var hold := [false, false]

func setup(ours: Array, allies: Array, theirs: Array, sd: int, is_practice := false):
	rng.seed = sd; practice = is_practice
	for h in ours: _add(h, 0, false)
	for h in allies: _add(h, 0, true)
	for h in theirs: _add(h, 1, false)
	tac[0] = Game.best("tactics") if Game.me else 0.0; lead[0] = Game.best("leadership") if Game.me else 0.0
	for h: Hero in theirs: tac[1] = maxf(tac[1], h.sk("tactics") + h.level()*.4); lead[1] = maxf(lead[1], h.level()*.7)
	for s in 2: fearless[s] = not reserve[s].is_empty() and reserve[s].all(func(u): return u.h.fac == "hollow")
	for s in 2:
		start_n[s] = reserve[s].size()
		# shields and spears first, then everyone else, shooters last
		reserve[s].sort_custom(func(a, b): return _rank(a) < _rank(b))
		var shoot := 0
		for u in reserve[s]: if u.w.ranged: shoot += 1
		hold[s] = shoot > reserve[s].size()*.45
		var take := []
		# keep the mix when the field is full
		var melee: Array = reserve[s].filter(func(u): return not u.w.ranged); var rng_u: Array = reserve[s].filter(func(u): return u.w.ranged)
		var nr := mini(rng_u.size(), maxi(int(FIELD*float(rng_u.size())/maxf(1, reserve[s].size())), FIELD - melee.size()))
		take.append_array(melee.slice(0, FIELD - nr)); take.append_array(rng_u.slice(0, nr))
		for u in take: reserve[s].erase(u)
		_line(take, s)

func _rank(u: U) -> int: return 9 if u.w.ranged else 0 if u.block > 0 else 1 if u.w.skill == "polearm" else 2

func _add(h: Hero, s: int, ally: bool):
	var u := U.new(); u.id = units.size(); u.h = h; u.side = s; u.ally = ally
	u.w = h.weapon(); u.maxhp = h.max_hp(); u.hp = u.maxhp if practice else clampf(h.hp, 1, u.maxhp)
	u.dmg = h.damage()*(.45 if practice else 1.0); u.ival = h.interval(); u.reach = u.w.reach + (0.0 if u.w.ranged else .5); u.spd = h.speed(); u.arm = h.armour()
	u.block = h.block_chance(); u.soak = Db.item(h.equip.off.id).soak if h.equip.has("off") else 0.0; u.dodge = h.dodge_chance(); u.lvl = h.level()
	var sp := h.armour_split(); u.heavy = sp[1] > sp[0]
	units.append(u); reserve[s].append(u)

func _line(list: Array, s: int):
	var dir := 1.0 if s == 0 else -1.0
	var front := list.filter(func(u): return not u.w.ranged); var back := list.filter(func(u): return u.w.ranged)
	var row := 0
	for grp in [front, back]:
		var i := 0; var per := clampi(int(sqrt(grp.size()*5.0)), 5, 15 if grp.size() <= 60 else 17)
		while i < grp.size():
			var n := mini(per, grp.size()-i)
			for k in n:
				var u: U = grp[i+k]
				u.pos = Vector2(-dir*(11.5 + row*1.7) + rng.randf_range(-.25,.25), (k - (n-1)*.5)*1.95 + rng.randf_range(-.2,.2))
				u.face = Vector2(dir, 0); u.on = true; u.cd = rng.randf()*.8; u.think = rng.randf()*.4; live[s].append(u)
			i += n; row += 1
		row += 1

func emit(a: Array): if log_events: ev.append(a)

func alive_n(s: int) -> int: return live[s].size() + reserve[s].size()

func step():
	t += DT
	if over: return
	grid.clear()
	for s in 2: for u in live[s]:
		var c := Vector2i((u.pos*.6).floor())
		if grid.has(c): grid[c].append(u)
		else: grid[c] = [u]
	for s in 2: for u in live[s]: u.pressed = 0
	for s in 2: for u in live[s]: if u.target and not u.w.ranged: u.target.pressed += 1
	var first := rng.randi() & 1   # neither side always acts first
	for k in 2:
		for u: U in live[(first + k) & 1].duplicate():
			if u.alive and not u.gone: _tick(u)
	for b in bolts.duplicate():
		b.t += DT
		if b.t >= b.dur: bolts.erase(b); _land(b)
	for s in 2:
		live[s] = live[s].filter(func(u): return u.alive and not u.gone)
		while live[s].size() < FIELD and not reserve[s].is_empty():
			var u: U = reserve[s].pop_front(); var dir := -1.0 if s == 0 else 1.0
			u.pos = Vector2(dir*(HX-1.0), rng.randf_range(-8,8)); u.face = Vector2(-dir,0); u.on = true; live[s].append(u); emit(["join", u])
	if live[0].is_empty() or live[1].is_empty() or t > 240.0:
		over = true; end_t = t
		if t > 240.0: winner = 0 if _force(0) >= _force(1) else 1
		else: winner = 0 if not live[0].is_empty() else 1
		emit(["end", winner])

func _force(s: int) -> float:
	var p := 0.0
	for u in live[s]: p += u.hp*(1 + u.lvl*.05)
	return p + reserve[s].size()*70.0

func _tick(u: U):
	u.cd -= DT; u.think -= DT; u.slow -= DT; u.stun -= DT; u.moving = false
	if u.burn > 0:
		u.burn -= DT; _hurt(u, u.burn_d*DT, u.burn_by, "burn")
		if not u.alive: return
	if u.rout:
		var away := -1.0 if u.side == 0 else 1.0
		_move(u, Vector2(away, clampf(u.pos.y*.05, -.4, .4)).normalized(), 1.1)
		if absf(u.pos.x) > HX: u.gone = true; emit(["fled", u])
		return
	if u.stun > 0: return
	if u.wind >= 0:
		u.wind -= DT
		if u.target: u.face = u.face.slerp((u.target.pos - u.pos).normalized(), .3) if u.target.pos.distance_squared_to(u.pos) > .01 else u.face
		if u.wind < 0: _strike(u)
		return
	var foes: Array = live[1-u.side]
	if u.think <= 0 or u.target == null or not u.target.alive or u.target.gone:
		u.think = .45 + rng.randf()*.25; u.target = _heal_pick(u) if u.w.type == "heal" else _pick(u, foes)
	var tg := u.target
	if tg == null:
		if u.w.type == "heal": _follow(u)
		return
	var d := tg.pos - u.pos; var dist := d.length(); var dir := d/maxf(dist, .001)
	if u.w.ranged:
		var near := _nearest(u, foes)
		if near and u.w.type != "heal":
			var nd: float = near.pos.distance_to(u.pos)
			if nd < 3.6 and not near.w.ranged and u.cd > .25 and absf(u.pos.x) < HX - 3:   # give ground
				_move(u, (u.pos - near.pos).normalized(), .72); u.face = (near.pos - u.pos).normalized(); return
		if dist > u.reach*.92: _move(u, dir, .85 if t < 6 else 1.0); return
		u.face = dir
		if u.cd <= 0: _begin(u)
		return
	if dist <= u.reach:
		u.face = u.face.slerp(dir, .4)
		if u.cd <= 0: _begin(u)
		elif dist < u.reach*.6 and u.w.skill == "polearm": _move(u, -dir, .4); u.face = dir
		return
	# keep the line together until contact
	var pace := 1.0
	if dist > 6.5:
		pace = minf(1.0, 3.3/u.spd)
		if hold[u.side] and not hold[1-u.side] and t < 14: return
		var straight := Vector2(1 if u.side == 0 else -1, 0)
		dir = dir.lerp(straight, .45 + minf(.25, tac[u.side]*.004)).normalized()
	_move(u, dir, pace)

func _follow(u: U):
	var c := Vector2(); var n := 0
	for a: U in live[u.side]: if not a.w.ranged: c += a.pos; n += 1
	if n == 0: return
	c /= n; c.x -= 4.0*(1 if u.side == 0 else -1)
	if c.distance_to(u.pos) > 1.5: _move(u, (c - u.pos).normalized(), .8)

func _move(u: U, dir: Vector2, k: float):
	var sp := u.spd*k*(.5 if u.slow > 0 else 1.0)
	var push := Vector2(); var c := Vector2i((u.pos*.6).floor())
	for dx in range(-1,2): for dz in range(-1,2):
		var cell = grid.get(c + Vector2i(dx,dz))
		if cell == null: continue
		for o: U in cell:
			if o == u or not o.alive: continue
			var e := u.pos - o.pos; var l := e.length()
			if l < 1.6: push += (e/maxf(l,.05)) * (1.6-l)*1.8 + Vector2(-dir.y, dir.x)*(.35 if (u.id & 1) else -.35)*(1.6-l)
	var v := (dir + push).limit_length(1.15)*sp
	u.vel = u.vel.lerp(v, .4); u.pos += u.vel*DT; u.pos.y = clampf(u.pos.y, -HZ, HZ)
	if not u.rout: u.pos.x = clampf(u.pos.x, -HX+.5, HX-.5)
	if dir.length_squared() > .01: u.face = u.face.slerp(dir, .25)
	u.moving = true; u.walked += sp*DT

func _pick(u: U, foes: Array) -> U:
	var bestu: U = null; var bs := 1e9
	for f: U in foes:
		var s := u.pos.distance_squared_to(f.pos)
		if u.w.ranged: s = absf(sqrt(s) - 6.0)*4.0 + f.hp*.04
		else:
			if f.pressed >= 3 and f != u.target: s += 14.0*(f.pressed-2)
			if f == u.target: s *= .7
		if f.rout: s += 60.0
		if s < bs: bs = s; bestu = f
	return bestu
func _nearest(u: U, foes: Array) -> U:
	var b: U = null; var bs := 30.0
	for f: U in foes:
		var s := u.pos.distance_squared_to(f.pos)
		if s < bs and not f.rout: bs = s; b = f
	return b
func _heal_pick(u: U) -> U:
	var b: U = null; var bs := .88
	for a: U in live[u.side]:
		var r := a.hp/a.maxhp + (a.pos.distance_to(u.pos)*.008)
		if r < bs: bs = r; b = a
	return b

func _begin(u: U):
	u.cd = u.ival*(rng.randf_range(.92,1.1))*(1.6 if u.slow > 0 else 1.0)
	u.wind = minf(.42, u.ival*.34) if not u.w.ranged else .45
	emit(["swing", u, u.wind])

func _strike(u: U):
	var tg := u.target
	if tg == null or not tg.alive or tg.gone: return
	if u.w.ranged:
		var dist := u.pos.distance_to(tg.pos); var hit := true
		if not u.w.magic: hit = rng.randf() < clampf(.62 + u.h.sk("marksman")*.0045 - dist*.011, .25, .98)
		var b := {"u":u,"to":tg,"t":0.0,"dur":dist/(26.0 if not u.w.magic else 17.0) + .02,"hit":hit,"at":tg.pos + (Vector2.ZERO if hit else Vector2(rng.randf_range(-1.6,1.6), rng.randf_range(-1.6,1.6)))}
		if u.w.type == "storm": b.dur = .06
		bolts.append(b); emit(["shoot", u, b])
		return
	if u.pos.distance_to(tg.pos) > u.reach + .9: return
	var n := 0
	_blow(u, tg, u.dmg)
	if u.w.sweep > 1:
		for f: U in live[1-u.side]:
			if f == tg or n >= u.w.sweep-1: continue
			if f.pos.distance_to(u.pos) < u.reach + .3 and u.face.dot((f.pos-u.pos).normalized()) > .2: _blow(u, f, u.dmg*.5); n += 1

func _land(b: Dictionary):
	var u: U = b.u; var tg: U = b.to; var w := u.w
	if w.type == "heal":
		if not tg.alive: return
		_mend(u, tg, u.dmg)
		if w.aoe > 0:
			for a: U in live[u.side]: if a != tg and a.pos.distance_to(tg.pos) < w.aoe: _mend(u, a, u.dmg*.5)
		return
	if w.aoe > 0:
		var at: Vector2 = tg.pos if tg.alive else b.at
		emit(["boom", at, w.type, w.aoe])
		var left := 4   # a burst catches at most five
		for f: U in live[1-u.side].duplicate():
			var d := f.pos.distance_to(at)
			if d < w.aoe + .4 and (f == tg or left > 0):
				if f != tg: left -= 1
				_blow(u, f, u.dmg*(1.0 if f == tg else .4*(1.0 - .4*d/w.aoe)))
		return
	if not b.hit or not tg.alive or tg.gone: emit(["miss", b.at]); return
	_blow(u, tg, u.dmg)
	if w.chain > 0: _chain(u, tg, w.chain)

func _chain(u: U, from: U, n: int):
	var hit := [from]; var cur := from; var dm := u.dmg
	for i in n:
		var nx: U = null; var bd := 20.0
		for f: U in live[1-u.side]:
			if f in hit or not f.alive: continue
			var d := f.pos.distance_squared_to(cur.pos)
			if d < bd: bd = d; nx = f
		if nx == null: return
		dm *= .6; emit(["arc", cur, nx]); _blow(u, nx, dm); hit.append(nx); cur = nx

func _mend(u: U, a: U, amt: float):
	var g := minf(amt*rng.randf_range(.9,1.1), a.maxhp - a.hp)
	if g <= 0: return
	a.hp += g; emit(["heal", a, g]); u.h.train("restoration", .5 + g*.035)

func _xp(u: U, o: U) -> float: return clampf((o.lvl + 10.0)/(u.lvl + 10.0), .3, 2.0)

func _blow(u: U, v: U, raw: float):
	if not v.alive: return
	var w := u.w; var mag: bool = w.magic and w.ranged; var x := _xp(u, v); var y := _xp(v, u)
	var facing := v.face.dot((u.pos - v.pos).normalized())
	if not mag:
		if v.stun <= 0 and rng.randf() < v.dodge*(1.0 if facing > -.2 else .3)*(.6 if w.ranged else 1.0):
			emit(["dodge", v]); v.h.train("evasion", 1.5*y); u.h.train(w.skill, .3*x); return
	var crit := rng.randf() < .05 + u.h.sk(w.skill)*.0008 + (u.h.sk("evasion")*.004 if u.block <= 0 and not w.ranged else 0.0)
	var dm := raw*rng.randf_range(.86,1.14)*(1.65 if crit else 1.0)
	if t < 14: dm *= 1.0 + tac[u.side]*.0022
	if v.block > 0 and facing > .1 and v.stun <= 0 and rng.randf() < v.block*(.55 if mag else 1.0):
		dm *= 1.0 - v.soak; emit(["block", v, u]); v.h.train("shield", 1.5*y)
	var soft: float = RESIST[w.type]
	dm *= 70.0/(70.0 + v.arm*soft)
	u.h.train(w.skill, (1.15 if not w.ranged else 1.6)*x)
	if not w.ranged: u.h.train("strength", .55*x)
	v.h.train("toughness", .18 + dm*.028*y); v.h.train("heavy" if v.heavy else "light", (.25 + dm*.02)*y)
	if u.walked > 6: u.h.train("agility", .25 + u.walked*.035); u.walked = 0
	if w.burn: v.burn = 3.0; v.burn_d = w.burn*.5*u.h.weapon_mult()*(.45 if practice else 1.0)*70.0/(70.0 + v.arm*.5); v.burn_by = u
	if w.slow > 0: v.slow = w.slow
	if (w.type == "blunt" and rng.randf() < .16) or (crit and not w.ranged): v.stun = .5; v.wind = -1
	if w.drain > 0: u.hp = minf(u.maxhp, u.hp + dm*w.drain)
	if not w.ranged and w.chain > 0 and rng.randf() < .4: _chain(u, v, w.chain)
	u.dealt += dm
	emit(["hit", v, dm, w.type, crit, u])
	_hurt(v, dm, u, w.type)

func _hurt(v: U, dm: float, by: U, _type: String):
	v.hp -= dm
	if v.hp > 0:
		_nerve(v); return
	v.hp = 0; v.alive = false; v.wind = -1
	if by: by.kills += 1; by.h.kills += (0 if practice else 1)
	emit(["die", v, by])

func _nerve(v: U):
	if fearless[v.side] or practice or v.rout or v.h.special != "": return
	var mine := float(alive_n(v.side)); var theirs := float(alive_n(1-v.side))
	if mine < start_n[v.side]*.38 and mine < theirs*.55 and v.hp < v.maxhp*.55:
		if rng.randf() < .3 - lead[v.side]*.0025: v.rout = true; emit(["rout", v])

func result() -> Dictionary:
	var fallen := []; var dead_e := []; var enemy := []; var top: U = null; var pw := 0.0
	for u: U in units:
		if u.side == 0 and not u.ally:
			pw += u.h.power()
			if not practice:
				u.h.hp = maxf(u.hp, 1.0)
				if not u.alive: fallen.append(u.h)
			if top == null or u.kills*100 + u.dealt > top.kills*100 + top.dealt: top = u
		if u.side == 1:
			enemy.append(u.h)
			if not u.alive: dead_e.append(u.h)
	return {"won":winner == 0,"fallen":fallen,"enemy":enemy,"dead_enemy":dead_e,"our_power":pw,"top":[top.h, top.kills, int(top.dealt)] if top else [],"time":t}

## Finish as fast as possible. Returns true once over; call per frame with a time budget.
func fast(ms: int) -> bool:
	log_events = false; ev.clear(); var t0 := Time.get_ticks_msec()
	while not over and Time.get_ticks_msec() - t0 < ms: step()
	return over
