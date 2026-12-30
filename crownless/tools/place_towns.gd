extends "res://tools/bake_world.gd"
## Finds a site for every place in tools/settlements.txt and rewrites MORE in src/settlements.gd. godot --headless --path . -s tools/place_towns.gd
## Run tools/bake_world.gd afterwards.
const LAND := {"vale":"vale","wood":"sylv","sand":"sun","red":"korr","ash":"hollow"}
func _initialize():
	base_height(); var r := RandomNumberGenerator.new(); r.seed = 12
	var spots := {}; var area := {}
	for j in range(30, N-30): for i in range(30, N-30):
		var p := Vector2(i-HALF, j-HALF); if h[j*N+i] < .1: continue
		var f: String = LAND[W.region(p)]; area[f] = area.get(f, 0) + 1
		if (i + j) % 3 or h[j*N+i] < .7 or h[j*N+i] > 2.3 or slope(i,j) > .28: continue
		var ok := true
		for k in 8: var q := p + Vector2.from_angle(k*TAU/8)*8.5; if raw(q) < .35 or raw(q) > 3.4: ok = false; break
		if ok: if not spots.has(f): spots[f] = []
		if ok: spots[f].append(p)
	print("land by realm ", area)
	var named: Dictionary = load("res://src/settlements.gd").NAMED; var used: Array = named.values().map(func(t): return t.pos)
	for t in named: var c: Vector2 = named[t].pos; print("%s height %.2f region %s" % [t, raw(c), W.region(c)])
	var by := {}; for l in FileAccess.get_file_as_string("res://tools/settlements.txt").strip_edges().split("\n"): var e := l.split("|"); if not by.has(e[0]): by[e[0]] = []
	for l in FileAccess.get_file_as_string("res://tools/settlements.txt").strip_edges().split("\n"): var e := l.split("|"); by[e[0]].append(e)
	var out := ""; var gaps := []
	for f in by:
		var sites := []
		for e in by[f]:   # each new place goes where it is furthest from all others
			var best := Vector2(); var bd := -1.0
			for p: Vector2 in spots[f]:
				var d := 1e9; for u: Vector2 in used: d = minf(d, u.distance_squared_to(p))
				if d > bd: bd = d; best = p
			used.append(best); sites.append(best); gaps.append(sqrt(bd))
		# shuffle, so cities and villages mix
		for i in range(sites.size()-1, 0, -1): var j := r.randi_range(0, i); var x = sites[i]; sites[i] = sites[j]; sites[j] = x
		for i in by[f].size():
			var e: PackedStringArray = by[f][i]; var id := e[2].to_lower().replace(" ", "_").replace("'", ""); var p: Vector2 = sites[i]
			var s := '	"%s": {"name":"%s","type":"%s","fac":"%s","pos":Vector2(%d,%d),' % [id, e[2], {"c":"city","v":"village","r":"ruin"}[e[1]], f, p.x, p.y]
			if e[1] == "c":
				var sz := r.randi_range(1,3); var sp: Array = {"vale":[["iron","leather"],["steel","iron"],["leather","studded"]],"sylv":[["fur","leather"],["leather","robe"],["studded","fur"]],"korr":[["iron","fur"],["steel","iron"],["black","fur"]],"sun":[["studded","robe"],["leather","studded"],["steel","studded"]]}[f]
				var gd := ["grain","ale","iron_ore","furs","salt","silk"]; var mk: String = {"vale":["grain","ale"],"sylv":["furs","ale"],"korr":["iron_ore","furs"],"sun":["salt","silk"]}[f][r.randi() % 2]; gd.erase(mk)
				s += '"lord":"","garr":%d,"size":%d,"spec":%s,"makes":"%s","wants":"%s",' % [16 + sz*6 + r.randi_range(0,4), sz, JSON.stringify(sp[r.randi() % sp.size()]), mk, gd[r.randi() % gd.size()]]
			out += s + '"desc":"%s"},\n' % e[3]
	var src := FileAccess.get_file_as_string("res://src/settlements.gd"); var a := src.find("const MORE := {"); var b := src.find("}\nstatic func all") if src.find("const MORE := {}") < 0 else src.find("}\nstatic func all")
	src = src.substr(0, a) + "const MORE := {\n" + out + src.substr(b); FileAccess.open("res://src/settlements.gd", FileAccess.WRITE).store_string(src)
	gaps.sort(); print("placed ", gaps.size(), " nearest-neighbour gap min %.1f median %.1f max %.1f" % [gaps[0], gaps[gaps.size()/2], gaps[-1]]); quit()
