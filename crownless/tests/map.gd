extends Node
## Every settlement must be reachable from Highcrown; reports isolated walkable pockets.
func _ready():
	var wd: WorldData = Game.wd(); World.grid(); var a := World.gate("highcrown"); var bad := 0
	for t in Db.TOWNS: if t != "highcrown":
		var r := World.route(a, World.gate(t)); if r.size() < 2: bad += 1; print("UNREACHABLE ", t, " gate ", World.gate(t))
	# flood fill
	var seen := {}; var H := int(WorldData.HALF); var comps := []
	for y in range(-H, H+1): for x in range(-H, H+1):
		var c := Vector2i(x,y)
		if seen.has(c) or wd.walk_at(x,y) == 0: continue
		var st := [c]; seen[c] = true; var n := 0
		while st:
			var q: Vector2i = st.pop_back(); n += 1
			for d in [Vector2i(1,0),Vector2i(-1,0),Vector2i(0,1),Vector2i(0,-1)]:
				var e: Vector2i = q+d
				if absi(e.x) > H or absi(e.y) > H or seen.has(e) or wd.walk_at(e.x,e.y) == 0: continue
				seen[e] = true; st.append(e)
		comps.append([n, c])
	comps.sort_custom(func(p,q): return p[0] > q[0]); print("walk regions ", comps.size(), " largest ", comps.slice(0,8)); print("goldhaven from stuck point: ", World.route(Vector2(-1.585,32.41), World.gate("goldhaven")).size(), " snap ", World.snap(Vector2(-1.585,32.41))); print("bad ", bad); get_tree().quit()
