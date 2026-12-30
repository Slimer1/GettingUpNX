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
	var sq: Sq = null; var loc := Vector2(); var row := 0; var free := false; var back := false; var td := 99.0; var run := 0.0; var raid := false
	var moving := false; var walked := 0.0; var pressed := 0; var kills := 0; var dealt := 0.0

## A body of soldiers that moves as one. Soldiers keep the place given to them until their captain lets them loose.
class Sq:
	var side := 0; var job := "line"   # line, shock, wing or shot
	var form := "line"                 # wall, hedge, line, wedge or loose
	var pos := Vector2(); var dir := Vector2(1,0); var units: Array = []
	var state := "form"; var since := 0.0; var pace := 2.5; var deep := 0.0; var wide := 0.0; var most := 14; var flank := 0.0
	var c := Vector2(); var near := 99.0; var count := 0
	func spot(u: U) -> Vector2: return pos + dir*u.loc.x + dir.orthogonal()*u.loc.y

var squads := [[], []]; var plan := ["", ""]; var order_t := 0.0; var mob := [false, false]   # mob: no captain, for tests
var menders := [0, 0]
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
		var take := []
		# keep the mix when the field is full
		var melee: Array = reserve[s].filter(func(u): return not u.w.ranged); var rng_u: Array = reserve[s].filter(func(u): return u.w.ranged)
		var nr := mini(rng_u.size(), maxi(int(FIELD*float(rng_u.size())/maxf(1, reserve[s].size())), FIELD - melee.size()))
		take.append_array(melee.slice(0, FIELD - nr)); take.append_array(rng_u.slice(0, nr))
		for u in take: reserve[s].erase(u)
		_muster(take, s)
	_plan()

func _rank(u: U) -> int: return 9 if u.w.ranged else 0 if u.block > 0 else 1 if u.w.skill == "polearm" else 2

func _add(h: Hero, s: int, ally: bool):
	var u := U.new(); u.id = units.size(); u.h = h; u.side = s; u.ally = ally
	u.w = h.weapon(); u.maxhp = h.max_hp(); u.hp = u.maxhp if practice else clampf(h.hp, 1, u.maxhp)
	u.dmg = h.damage()*(.45 if practice else 1.0); u.ival = h.interval(); u.reach = u.w.reach + (0.0 if u.w.ranged else .5); u.spd = h.speed(); u.arm = h.armour()
	u.block = h.block_chance(); u.soak = Db.item(h.equip.off.id).soak if h.equip.has("off") else 0.0; u.dodge = h.dodge_chance(); u.lvl = h.level()
	var sp := h.armour_split(); u.heavy = sp[1] > sp[0]
	units.append(u); reserve[s].append(u)

# ------------------------------------------------------------ formations
func _job(u: U) -> String: return "shot" if u.w.ranged else "line" if u.block > 0 or u.w.skill == "polearm" else "shock" if u.w.hands == 2 else "wing"

## Sorts an army into squads and stands them on the field: the line in the middle, two-handers on its right,
## duelists out on the wings, crossbows and mages behind.
func _muster(list: Array, s: int):
	var by := {"line":[], "shock":[], "wing":[], "shot":[]}
	for u: U in list: by[_job(u)].append(u)
	var main := "line" if by.line.size() >= mini(4, by.shock.size()) else "shock"
	if by[main].is_empty(): main = "wing" if not by.wing.is_empty() else "shot"
	for j in ["line","shock","wing"]:
		if j != main and main != "shot" and (by[j].size() < 3 or by[main].size() < 4): by[main].append_array(by[j]); by[j] = []
	var dir := Vector2(1 if s == 0 else -1, 0); var side_w := 0.0
	for j in [main] + ["line","shock","wing","shot"].filter(func(x): return x != main):
		if by[j].is_empty(): continue
		var parts: Array = [by[j]]
		if j == "wing" and j != main and by[j].size() >= 6: parts = [by[j].filter(func(u): return by[j].find(u) % 2 == 0), by[j].filter(func(u): return by[j].find(u) % 2 == 1)]
		for k in parts.size():
			var q := Sq.new(); q.side = s; q.units = parts[k]; q.job = j if j != "wing" or j != main else "shock"; q.dir = dir; q.pace = 9.0; q.most = 12 if j == main and not (by.shock.is_empty() if main != "shock" else true) else 13 if j == main and not by.wing.is_empty() else 14
			var sh := 0; var sp := 0
			for u: U in q.units: u.sq = q; q.pace = minf(q.pace, u.spd); sh += 1 if u.block > 0 else 0; sp += 1 if u.w.skill == "polearm" else 0
			q.form = "loose" if q.job in ["shot","wing"] else "wedge" if q.job == "shock" else "wall" if sh >= q.units.size()*.35 else "hedge" if sp >= q.units.size()*.5 else "line"
			q.pace = clampf(q.pace*.85, 1.6, 3.3); _slots(q); var at := Vector2(-dir.x*(11.5 + q.deep*.5), 0)
			if j == main: side_w = q.wide*.5
			elif j == "shot": at.x = -dir.x*(11.5 + squads[s][0].deep + 3.0 + q.deep*.5)
			else:
				q.flank = 1.0 if j == "shock" or k == 1 else -1.0; var off := side_w + q.wide*.5 + 1.2
				if j == "wing" and k == 1: for o: Sq in squads[s]: if o.job == "shock" and o != squads[s][0]: off += o.wide + 1.0
				at.y = (dir.orthogonal()*q.flank).y*minf(off, HZ - .5 - q.wide*.4)
			q.pos = at; squads[s].append(q)
			for u: U in q.units:   # they arrive in rough order and dress their ranks
				u.pos = q.spot(u) + Vector2(rng.randf_range(-1.3,1.3), rng.randf_range(-1.3,1.3)); u.face = dir; u.on = true; u.cd = rng.randf()*.8; u.think = rng.randf()*.4; live[s].append(u)

## Gives everyone in the squad a place. The living step forward into gaps; within a rank nobody has to cross over.
func _slots(q: Sq):
	var l: Array = q.units.filter(func(u): return u.alive and not u.gone and not u.rout and not u.back); var n := l.size(); q.count = n
	if n == 0: return
	var pr := func(u: U) -> float:
		var k := 0.0
		if q.form in ["wall","line"]: k = 0.0 if u.block > 0 else 1.0 if u.w.skill == "polearm" else .6
		elif q.form == "hedge": k = 0.0 if u.w.skill == "polearm" else 1.0
		elif q.form == "wedge": k = -u.arm*.004
		elif q.job == "shot": k = 0.0 if not u.w.magic else 1.0 if u.w.type != "heal" else 2.0
		return k*1000.0 + u.row*10.0 + u.id*.001
	var key := {}
	for u in l: key[u] = pr.call(u)
	l.sort_custom(func(a, b): return key[a] < key[b])
	var gap := 1.75 if q.form != "loose" else 2.0; var per := clampi(ceili(sqrt(n*(4.5 if q.job != "wing" else 1.5))), mini(n, 5 if q.job != "wing" else 2), q.most); var i := 0; var row := 0; q.wide = 0
	if q.form in ["wall","line"]:   # one rank of shields, spears close behind to reach over them, then the rest
		var a := l.slice(0, per); var rest := l.slice(per); a.append_array(rest.filter(func(u): return u.w.skill == "polearm")); a.append_array(rest.filter(func(u): return u.w.skill != "polearm")); l = a
	var side := q.dir.orthogonal(); var rough := lerpf(.32, .04, clampf(tac[q.side]/45.0, 0, 1))
	while i < n:
		var m := mini(row*2 + 1 if q.form == "wedge" else per, n - i); var rank := l.slice(i, i + m)
		if q.units[0].on: rank.sort_custom(func(a, b): return a.pos.dot(side) < b.pos.dot(side))
		for k in m:
			var u: U = rank[k]; u.row = row
			u.loc = Vector2(-row*1.75, (k - (m-1)*.5)*gap + (gap*.5 if q.form == "loose" and row % 2 == 1 else 0.0)) + Vector2(sin(k*7.3 + row*2.1), cos(k*4.1 + row*3.7))*rough
		q.wide = maxf(q.wide, m*gap); i += m; row += 1
	q.deep = (row-1)*1.75
	for u in l: u.loc.x += q.deep*.5

## Each captain weighs both armies once: the side that shoots better stands its ground, a bigger or nimbler one goes round, the rest go straight in.
func _plan():
	var shot := [0.0, 0.0]; var men := [0, 0]
	for s in 2:
		for u: U in live[s]: men[s] += 1; if u.w.ranged and u.w.type != "heal": shot[s] += u.dmg/u.ival
	for s in 2:
		var o := 1 - s; var stand: bool = squads[s].size() > 0 and squads[s][0].job != "shot" and shot[s] > shot[o]*1.35 + 8.0
		var wings: bool = squads[s].any(func(q): return q.job == "wing")
		plan[s] = "hold" if stand else "surround" if wings else "charge" if squads[s].size() > 0 and squads[s][0].form == "wedge" else "advance"

func title(s: int) -> String:
	if squads[s].is_empty(): return ""
	var q: Sq = squads[s][0]; var f: String = {"wall":"Shield wall","hedge":"Spear hedge","line":"Battle line","wedge":"Wedge","loose":"Loose order"}[q.form]
	if q.count < 3 or q.state == "loose": return "Fighting loose"
	return f + ", " + ({"hold":"standing firm","surround":"wings going round","charge":"charging","advance":"advancing"}[plan[s]] if q.state != "melee" else "engaged")

func _go(q: Sq, st: String): if q.state != st: q.state = st; q.since = t
func _loose(q: Sq): for u in q.units: u.free = true

## The captains think a few times a second: march, stand, close up, send the wings, or let everyone loose.
func _orders(dt: float):
	for s in 2:
		menders[s] = 0
		for u: U in live[s]: if u.w.type == "heal": menders[s] += 1
		for q: Sq in squads[s]:
			q.units = q.units.filter(func(u): return u.alive and not u.gone); var c := Vector2(); var near := 99.0; var n := 0
			for u: U in q.units:
				if u.rout or u.back: continue
				c += u.pos; n += 1; near = minf(near, u.td)
			if n != q.count and n > 0 and q.state != "loose": _slots(q)
			q.count = n; q.near = near
			if n > 0: q.c = c/n
	for s in 2: for q: Sq in squads[s]: if q.count > 0:
		if mob[s]: _loose(q); q.state = "loose"
		else: _order(q, dt)

func _order(q: Sq, dt: float):
	var s := q.side; var foe: Sq = null; var bd := 1e9
	for o: Sq in squads[1-s]:
		if o.count == 0: continue
		var d := o.c.distance_squared_to(q.c)*(1.6 if o.job == "shot" and q.job != "wing" else .25 if o.job == "shot" else 1.0)
		if d < bd: bd = d; foe = o
	if foe == null: _loose(q); return
	var main: Sq = squads[s][0]; var ts := t - q.since; var to := (foe.c - q.c).normalized()
	var err := 0.0
	for u: U in q.units: if not u.back: err += minf(4.0, u.pos.distance_to(q.spot(u)))
	err /= q.count
	if q.job == "shot":
		if q != main and main.count >= 3 and main.state != "loose":
			q.dir = main.dir; var want := main.pos - main.dir*(main.deep*.5 + 3.0 + q.deep*.5); q.pos = q.pos.move_toward(want, q.pace*1.15*dt)
		else:
			q.dir = q.dir.slerp(to, .2).normalized(); var r := 99.0
			for u: U in q.units: if u.w.type != "heal": r = minf(r, u.td - u.reach)
			if r > -1.0 and r < 90.0 and err < 2.5: q.pos += q.dir*q.pace*dt
		return
	var few: bool = q.count < 4 or live[1-s].size() < maxf(3.0, live[s].size()*.35)
	if q.state == "loose":
		# the fight here is won: gather and go again, if there is still an enemy worth forming up for
		if q.near > 7.0 and ts > 3.0 and not few and q.count >= 6 and foe.count >= 4:
			for u: U in q.units: u.free = false
			q.pos = q.c; q.dir = to; _slots(q); _go(q, "form")
		return
	if few and t > 4.0: _loose(q); _go(q, "loose"); return
	if q.job == "line" and q.state != "melee":   # a charge is coming in: the reserve turns to meet it
		for o: Sq in squads[1-s]: if o.job in ["shock","wing"] and o.state == "loose" and o.count > 0 and o.c.distance_to(q.c) < 15.0:
			for u: U in q.units: if u.row > 1: u.free = true
	match q.state:
		"form": if (err < .55 and ts > .8) or ts > 2.4: _go(q, "hold" if plan[s] == "hold" and t < 24.0 else "march")
		"hold":
			_turn(q, to, dt)
			if q.near < 3.4: _go(q, "melee")
			# nobody is coming, or the shooting is no longer worth waiting for
			elif t > 24.0 or (t > 9.0 and q.near > 13.0 and plan[1-s] == "hold") or menace(1-s) > menace(s)*1.1: _go(q, "march")
		"march":
			var k := 1.0
			if q.job == "wing":
				# round the side first, then in at whoever is standing behind their line
				var past := (foe.c - q.pos).dot(Vector2(1 if s == 0 else -1, 0)); var goal := Vector2(foe.c.x, signf(q.pos.y)*(HZ - 2.0)) if past > 4.0 else foe.c
				if t < 3.0 or (plan[s] == "hold" and main.state in ["form","hold"]): return
				to = (goal - q.pos).normalized(); k = 1.25; q.dir = q.dir.slerp(to, .35).normalized()
				if q.near < 4.0 or past < 4.0: _loose(q); _go(q, "loose"); return
			elif q.job == "shock":
				if q != main and main.count >= 4 and main.state in ["form","hold"] and q.near > 7.0: return   # wait for the line
				if q.near < 7.5: _loose(q); _go(q, "loose"); return              # and charge
				_turn(q, to, dt)
			else:
				_turn(q, to, dt)
				if q.near < 3.2: _go(q, "melee"); return
			if err < lerpf(1.5, .9, clampf(tac[s]/45.0, 0, 1)) or q.job == "wing": q.pos += q.dir*q.pace*k*dt
			elif err < 3.0: q.pos += q.dir*q.pace*k*.4*dt
		"melee":
			var hit := 0; var odds := clampf(float(live[1-s].size())/maxf(1, live[s].size()), .3, 1.0)   # the more we outnumber them, the sooner we lap round
			for u: U in q.units:
				if u.td < u.reach + .8: hit += 1
				elif u.back: pass
				# two ranks hold the front; everyone behind them sweeps round the ends at once, and so in time do those with nobody to fight
				elif ts > (.4 if u.row > 1 else 2.2 + u.row)*odds: u.free = true
				if u.free and u.td > 12.0 and ts < 8.0: u.free = false
			# lean on them while we have the numbers there
			q.pos = q.pos.lerp(q.c + q.dir*.5, .12); if hit > q.count*.3 and q.count > foe.count: q.pos += q.dir*.25*dt
			_turn(q, to, dt*.4)
			if ts > 11.0*odds: _loose(q); _go(q, "loose")
			elif q.near > 6.0 and ts > 2.0:
				for u: U in q.units: u.free = false
				q.pos = q.c; q.dir = to; _slots(q); _go(q, "form")

func menace(s: int) -> float:
	var d := 0.0
	for u: U in live[s]: if u.w.ranged and u.w.type != "heal": d += u.dmg/u.ival
	return d
func _turn(q: Sq, to: Vector2, dt: float): q.dir = q.dir.rotated(clampf(q.dir.angle_to(to), -.35*dt, .35*dt))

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
	order_t -= DT
	if order_t <= 0: order_t += DT*3; _orders(DT*3)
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
			u.pos = Vector2(dir*(HX-1.0), rng.randf_range(-8,8)); u.face = Vector2(-dir,0); u.on = true; u.free = true; live[s].append(u); emit(["join", u])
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
		_mind(u)
	var tg := u.target
	if tg == null: u.td = 99.0; _keep(u); return
	var d := tg.pos - u.pos; var dist := d.length(); var dir := d/maxf(dist, .001); u.td = dist
	if u.w.ranged:
		var near := _nearest(u, foes)
		if near and u.w.type != "heal":
			var nd: float = near.pos.distance_to(u.pos)
			if nd < 3.6 and not near.w.ranged and u.cd > .25 and absf(u.pos.x) < HX - 3:   # give ground
				_move(u, (u.pos - near.pos).normalized(), .72); u.face = (near.pos - u.pos).normalized(); return
		if dist > u.reach*.95:
			if u.w.type == "heal" or u.sq == null: _move(u, dir, .85)
			else: _keep(u)
			return
		if u.sq and u.cd > .3 and u.pos.distance_to(u.sq.spot(u)) > 2.5: _keep(u); return   # close up between shots
		u.face = dir
		if u.cd <= 0: _begin(u)
		return
	if u.back:   # hurt: out of the press and over to the healers
		if u.hp > u.maxhp*.62 or menders[u.side] == 0 or dist < u.reach*.8: u.back = false
		else: _retire(u); return
	if dist <= u.reach:
		u.face = u.face.slerp(dir, .4)
		if u.cd <= 0: _begin(u)
		elif dist < u.reach*.6 and u.w.skill == "polearm": _move(u, -dir, .4); u.face = dir
		return
	# in the ranks, only step out for an enemy who comes within a pace or two
	if not u.free and u.sq and not (dist < u.reach + 1.7 and tg.pos.distance_to(u.sq.spot(u)) < u.reach + 2.2): _keep(u); return
	_move(u, dir, 1.0)

## Hold your place in the squad.
func _keep(u: U):
	if u.sq == null: return
	var e := u.sq.spot(u) - u.pos; var l := e.length(); u.run = 0.0
	if l > .3: _move(u, e/l, clampf(l*.75, .3, 1.0))
	else: u.vel = Vector2()
	if l < 2.2: u.face = u.face.slerp(u.sq.dir, .35) if u.face.dot(u.sq.dir) > -.98 else u.sq.dir

func _retire(u: U):
	var back := Vector2(-1 if u.side == 0 else 1, 0); var at := u.pos + back*3.0
	for q: Sq in squads[u.side]: if q.job == "shot" and q.count > 0: at = q.c + back*1.5
	if u.pos.distance_to(at) > 1.2: _move(u, (at - u.pos).normalized(), .95)
	else: u.face = -back

func _mind(u: U):
	u.raid = false
	if u.w.ranged: return
	for q: Sq in squads[1-u.side]: if q.job == "shot" and q.count > 0 and q.c.distance_squared_to(u.pos) < 30.0: u.raid = true
	if not u.back and menders[u.side] > 0 and u.hp < u.maxhp*.3 and u.pressed <= 1 and live[u.side].size() >= 8 and live[u.side].size() > live[1-u.side].size()*.6 and rng.randf() < .35: u.back = true; u.wind = -1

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
	u.moving = true; u.walked += sp*DT; u.run = u.run + sp*DT if k > .9 else 0.0

func _pick(u: U, foes: Array) -> U:
	var bestu: U = null; var bs := 1e9
	for f: U in foes:
		var s := u.pos.distance_squared_to(f.pos)
		if u.w.ranged:
			var far := sqrt(s); s = absf(far - 6.0)*4.0 + f.hp*.04 + (30.0 if far > u.reach else 0.0)
			if f.block > 0 and not u.w.magic and f.face.dot(u.pos - f.pos) > 0: s += 9.0      # do not waste bolts on shields
			if f.w.ranged: s -= 7.0
			if f.raid: s -= 12.0
			if u.w.aoe > 0 and far <= u.reach + 1.0: s -= 3.0*mini(6, _crowd(f))                # burst where they stand thickest
			if f == u.target: s -= 5.0
		else:
			if f.pressed >= 3 and f != u.target: s += 14.0*(f.pressed-2)
			if f == u.target: s *= .7
			if u.free:
				if f.raid and s < 200.0: s *= .45                                                    # someone is among our shooters
				if u.sq and u.sq.job == "wing" and f.w.ranged: s *= .3
				if f.hp < f.maxhp*.35: s *= .8
		if f.rout: s += 60.0
		if s < bs: bs = s; bestu = f
	return bestu
func _crowd(f: U) -> int:
	var c := Vector2i((f.pos*.6).floor()); var n := 0
	for dx in range(-1,2): for dz in range(-1,2): for o: U in grid.get(c + Vector2i(dx,dz), []): if o.side == f.side: n += 1
	return n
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
	if not mag:
		if facing < -.25: dm *= 1.25                                              # from behind
		if not w.ranged:
			var set_spear: bool = v.w.skill == "polearm" and not v.moving and facing > .3
			if u.run > 4.0 and not set_spear: dm *= 1.32 if u.sq and u.sq.form == "wedge" and not mob[u.side] else 1.15                              # a charge, unless it meets a braced spear
			elif w.skill == "polearm" and v.run > 3.0 and not u.moving: dm *= 1.4
			u.run = 0.0
	var guard := v.block
	if v.block > 0 and not v.free and v.sq and v.sq.form == "wall" and v.sq.count >= 4 and v.pos.distance_squared_to(v.sq.spot(v)) < 2.5: guard = minf(.85, guard + (.08 if not w.ranged else .18) + minf(.1, tac[v.side]*.002))
	if t < 14: dm *= 1.0 + tac[u.side]*.0022
	if v.block > 0 and facing > .1 and v.stun <= 0 and rng.randf() < guard*(.55 if mag else 1.0):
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
