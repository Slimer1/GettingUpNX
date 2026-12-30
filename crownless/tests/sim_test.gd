extends Node
func fight(a: Array, b: Array, sd := 1) -> Array:
	var s := BattleSim.new(); s.setup(a, [], b, sd); if Game.me == null: s.tac[0] = s.tac[1]; s.lead[0] = s.lead[1]   # no heir here: give both sides the same command
	var t0 := Time.get_ticks_usec()
	while not s.over: s.step(); s.ev.clear()
	return [s.winner, s.t, (Time.get_ticks_usec()-t0)/1000.0, s.live[0].size()+s.reserve[0].size(), s.live[1].size()+s.reserve[1].size(), s]
func run(nm: String, fa: Callable, fb: Callable, n := 8):
	var w := 0; var tt := 0.0; var ms := 0.0; var la := 0.0; var lb := 0.0; var pa := 0.0; var pb := 0.0; var up := 0
	for i in n:
		var a: Array = fa.call(); var b: Array = fb.call()
		for h in a: pa += h.power()
		for h in b: pb += h.power()
		var r := fight(a, b, i); w += 1 if r[0] == 0 else 0; tt += r[1]; ms += r[2]; la += r[3]; lb += r[4]
		for h in a: for k in h.gains: up += h.gains[k]
	print("%-34s win %d/%d  %.0fs  cpu %.0fms  left %.1f v %.1f  power %.0f v %.0f  levels/soldier %.1f" % [nm, w, n, tt/n, ms/n, la/n, lb/n, pa/n, pb/n, float(up)/n/fa.call().size()])
func many(f, a, t, n) -> Array:
	var o := []
	for i in n: o.append(Db.make_unit(f, a, t))
	return o
func arch(f, a, t, n): return func(): return many(f, a, t, n)
func band(f, n, t): return func(): return Db.make_band(f, n, t)
func _ready():
	seed(3); Game.active = false
	var part := OS.get_cmdline_user_args()[0]
	if part == "a":
		run("vale10 v bandit10 t1", band("vale",10,1.0), band("bandit",10,1.0))
		run("vale8 t1 v crows7", band("vale",8,1.0), band("bandit",7,1.0))
		run("vale20 t2 v bandit20 t2", band("vale",20,2.0), band("bandit",20,2.0))
		run("10 t2 v 14 t1", band("vale",10,2.0), band("bandit",14,1.0))
	if part == "b":
		run("vale30 t3 v korr30 t3", band("vale",30,3.0), band("korr",30,3.0))
		run("sun30 v sylv30", band("sun",30,2.5), band("sylv",30,2.5))
		run("vale40 v hollow48 t2.8", band("vale",40,2.8), band("hollow",48,2.8), 4)
	if part == "d":
		run("korr v vale", band("korr",30,3.0), band("vale",30,3.0))
		run("vale v korr nofire", band("vale",30,3.0), func(): return many("korr","great",3,10)+many("korr","sword",3,10)+many("korr","xbow",3,5)+many("korr","spear",3,5))
		run("vale v bandit t3", band("vale",30,3.0), band("bandit",30,3.0))
		run("sun v korr", band("sun",30,3.0), band("korr",30,3.0))
	if part == "c":
		for a in ["sword","great","spear","xbow","rogue","fire","frost","storm"]: run("15 "+a+" v 15 sword t3", arch("vale",a,3,15), arch("vale","sword",3,15), 6)
		run("10sw+5heal v 15 sword", func(): return arch("vale","sword",3,11).call() + arch("vale","heal",3,4).call(), arch("vale","sword",3,15), 6)
	if part == "g":
		run("mirror 90", band("vale",90,2.5), band("vale",90,2.5), 14)
	if part == "h":
		run("hollow90 v vale90", band("hollow",90,3.0), band("vale",90,3.0), 6); run("korr90 v vale90", band("korr",90,3.0), band("vale",90,3.0), 6)
	if part == "f":
		run("vale90 v hollow90", band("vale",90,3.0), band("hollow",90,3.0), 16)
		run("vale90 v korr60", band("vale",90,2.8), band("korr",60,3.2), 6)
		run("vale55 v bandit42", band("vale",55,2.6), band("bandit",42,2.8), 6)
	if part.begins_with("m"): seed(77 + part.length()); run("mirror sword", arch("vale","sword",3,10), arch("vale","sword",3,10), 1000)
	if part == "r": for f in ["coll","drak","isen","mara","sylv"]: run(f + "30 v vale30", band(f,30,2.5), band("vale",30,2.5), 14)
	if part.begins_with("k"):   # the same army with captains and without: how much is fighting in formation worth?
		for f in [["vale","sun"],["korr","isen"],["coll","mara"],["sylv","drak"]][int(part[1])]:
			for n in ([12, 30, 60] if part.length() == 2 else [60]):
				var w := 0; var err := 0.0; var m := 0; var N := 60 if n < 60 else 24
				for i in N:
					var s := BattleSim.new(); var x := i % 2; s.log_events = false; s.setup(Db.make_band(f,n,2.5), [], Db.make_band(f,n,2.5), i); s.tac = [20.0,20.0]; s.lead = [20.0,20.0]; s.mob[1-x] = true
					var seen := false
					while not s.over:
						s.step()
						if not seen and s.squads[x][0].near < 4.0:
							seen = true; for u in s.squads[x][0].units: err += u.pos.distance_to(s.squads[x][0].spot(u)); m += 1
					w += 1 if s.winner == x else 0
				print("%s %d: formation beats mob, win %d/%d, out of place on contact %.2f m" % [f, n, w, N, err/maxf(1,m)])
	if part.begins_with("o"):   # does having more soldiers still tell?
		var c: Array = [["vale",90,2.8,"korr",60,3.2],["vale",55,2.6,"bandit",42,2.8],["vale",40,2.5,"vale",28,2.5],["vale",30,2.0,"bandit",24,2.0]][int(part[1])]
		run("%s%d v %s%d" % [c[0],c[1],c[3],c[4]], band(c[0],c[1],c[2]), band(c[3],c[4],c[5]), 24 if c[1] > 50 else 60)
	if part == "n": seed(78); run("mirror band", band("vale",14,2.0), band("vale",14,2.0), 400)
	if part == "e":
		for z in ["sword","great","spear"]: run("mirror "+z, arch("vale",z,3,12), arch("vale",z,3,12), 60)
		run("mirror band", band("vale",16,2.0), band("vale",16,2.0), 60)
	if part != "a": get_tree().quit(); return
	# skipping equals watching
	seed(9); var a := Db.make_band("vale",12,2); var b := Db.make_band("korr",12,2)
	var c := a.map(func(h): return h.copy()); var d := b.map(func(h): return h.copy())
	var x := fight(a,b,5); var s := BattleSim.new(); s.setup(c,[],d,5); s.tac[0] = s.tac[1]; s.lead[0] = s.lead[1]
	while not s.fast(20): pass
	assert(x[0] == s.winner and is_equal_approx(x[1], s.t)); print("deterministic: ", x[0] == s.winner and is_equal_approx(x[1], s.t))
	get_tree().quit()
