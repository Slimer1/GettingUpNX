extends "res://tools/bake_world.gd"
## Finds a site for every place in tools/settlements.txt and rewrites src/settlements.gd. godot --headless --path . -s tools/place_towns.gd
## With "-- balance" it only prints the reach each land needs in WorldData.LANDS for the realms to be equal in area.
## Run tools/bake_world.gd afterwards.
const LAND := {"vale":"vale","wood":"sylv","sand":"sun","red":"korr","moor":"coll","slate":"drak","snow":"isen","fen":"mara","ash":"hollow"}
static var FACS: Dictionary = load("res://src/factions.gd").ALL
func balance():
	var pts := PackedVector2Array(); var w := []; var seeds := []; for l in W.LANDS: seeds.append(l[1]); w.append(l[2])
	for j in range(6, N-6, 6): for i in range(6, N-6, 6): if h[j*N+i] > .3: pts.append(W.wobble(Vector2(i-HALF, j-HALF)))
	var n := []
	for it in 70:
		n = [0,0,0,0,0,0,0,0,0]
		for p: Vector2 in pts:
			var a := 0; var da := 1e9
			for k in 9:
				var d: float = p.distance_squared_to(seeds[k]) - w[k]
				if d < da: da = d; a = k
			n[a] += 1
		for k in 9: w[k] += 500.0*((.42 if k == 3 else 1.0) - n[k]*8.42/pts.size())
	printerr(Time.get_ticks_msec(), " ", "points ", n); print(range(9).map(func(k): return [W.LANDS[k][0], snappedf(w[k] - w[0], 1.0)]))
func _initialize():
	base_height()
	if "balance" in OS.get_cmdline_user_args(): balance(); quit(); return
	var r := RandomNumberGenerator.new(); r.seed = 12; var spots := {}; var area := {}; var path := "res://src/settlements.gd"; var src := FileAccess.get_file_as_string(path)
	for f in LAND.values(): spots[f] = PackedVector2Array()
	for j in range(30, N-30, 2): for i in range(30, N-30, 2):
		if h[j*N+i] < .1: continue
		var p := Vector2(i-HALF, j-HALF); var f: String = LAND[W.region(p)]; area[f] = area.get(f, 0) + 4
		if h[j*N+i] < .7 or h[j*N+i] > 2.3 or slope(i,j) > .28: continue
		var ok := true
		for k in 8: var q := p + Vector2.from_angle(k*TAU/8)*8.5; if raw(q) < .35 or raw(q) > 3.4: ok = false; break
		if ok: spots[f].append(p)
	printerr(Time.get_ticks_msec(), " ", "land by realm ", area)
	# the places of the story: keep them, or move them to the nearest good ground of their own realm
	var named: Dictionary = load(path).NAMED; var used := []
	for t in named:
		var c: Vector2 = named[t].pos; var best := c; var bd := 1e9
		for p: Vector2 in spots[named[t].fac]: var d := p.distance_squared_to(c); if d < bd: bd = d; best = p
		if bd > 3.0:
			printerr(Time.get_ticks_msec(), " ", "moved %s from %s to %s" % [t, c, best]); var a := src.find('"%s": {' % t); var b := src.find('"pos":Vector2(', a); var e := src.find(")", b)
			src = src.substr(0, b) + '"pos":Vector2(%d,%d' % [best.x, best.y] + src.substr(e); c = best
		used.append(c)
	var by := {}; pass
	for l in FileAccess.get_file_as_string("res://tools/settlements.txt").strip_edges().split("\n"):
		var e := l.split("|"); var f: String = e[5] if e.size() > 5 else e[0]; if not by.has(f): by[f] = []
		by[f].append(e)
	# distance from every spot to the closest place so far
	var ids := spots.keys(); var gap := []
	for f in ids:
		var g := PackedFloat32Array(); g.resize(spots[f].size())
		for i in g.size():
			var d := 1e9
			for u: Vector2 in used: d = minf(d, u.distance_squared_to(spots[f][i]))
			g[i] = d
		gap.append(g)
	var out := ""; var gaps := []; var all_sites := {}
	for turn in 40: for f in by:   # realms take turns, so none is left the scraps along a border
		if turn >= by[f].size(): continue
		var b := 0; var g: PackedFloat32Array = gap[ids.find(f)]
		for i in g.size(): if g[i] > g[b]: b = i
		var best: Vector2 = spots[f][b]; if not all_sites.has(f): all_sites[f] = []
		all_sites[f].append(best); gaps.append(sqrt(g[b]))
		var near := func(k: int) -> PackedFloat32Array:
			var q: PackedFloat32Array = gap[k].duplicate(); var sp: PackedVector2Array = spots[ids[k]]
			for i in q.size(): q[i] = minf(q[i], best.distance_squared_to(sp[i]))
			return q
		gap = rows(ids.size(), near)
	for f in by:
		var sites: Array = all_sites[f]; var cap: int = by[f].find_custom(func(e): return e[1] == "C")
		for i in range(sites.size()-1, 0, -1): var j := r.randi_range(0, i); var x = sites[i]; sites[i] = sites[j]; sites[j] = x
		if cap >= 0:   # a capital sits nearest the middle of its realm
			var mid := Vector2(); for p: Vector2 in sites: mid += p/sites.size()
			var b := 0; for i in sites.size(): if sites[i].distance_to(mid) < sites[b].distance_to(mid): b = i
			var x = sites[cap]; sites[cap] = sites[b]; sites[b] = x
		# every realm has one city of size 4, three of 3, six of 2 and five of 1, counting those of the story
		var sizes := [4,3,3,3,2,2,2,2,2,2,1,1,1,1,1]; for t in named: if named[t].fac == f and named[t].type == "city": sizes.erase(int(named[t].size))
		if cap >= 0: sizes.erase(4)
		for i in range(sizes.size()-1, 0, -1): var j := r.randi_range(0, i); var x = sizes[i]; sizes[i] = sizes[j]; sizes[j] = x
		for i in by[f].size():
			var e: PackedStringArray = by[f][i]; var id := e[2].to_lower().replace(" ", "_").replace("'", ""); var p: Vector2 = sites[i]; var city := e[1] in ["c","C"]
			var s := '	"%s": {"name":"%s","type":"%s","fac":"%s","pos":Vector2(%d,%d),' % [id, e[2], "city" if city else {"v":"village","r":"ruin"}[e[1]], e[0], p.x, p.y]
			if city:
				var F: Dictionary = FACS[f]; var sp: Array = F.spec[r.randi() % F.spec.size()]; var gd := ["grain","ale","iron_ore","furs","salt","silk"]; var mk: String = F.makes[r.randi() % 2]; gd.erase(mk)
				s += '"lord":"%s","size":%d,"spec":%s,"makes":"%s","wants":"%s",' % [e[4] if e[1] == "C" else "", 4 if e[1] == "C" else sizes.pop_back(), JSON.stringify(sp), mk, gd[r.randi() % gd.size()]]
			out += s + '"desc":"%s"},\n' % e[3]
	var a := src.find("const MORE := {"); src = src.substr(0, a) + "const MORE := {\n" + out + src.substr(src.find("}\nstatic func all")); FileAccess.open(path, FileAccess.WRITE).store_string(src)
	gaps.sort(); print("placed ", gaps.size(), " gap when placed min %.1f median %.1f max %.1f" % [gaps[0], gaps[gaps.size()/2], gaps[-1]]); quit()
