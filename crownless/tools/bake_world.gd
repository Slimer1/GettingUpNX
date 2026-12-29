extends SceneTree
## Bakes the continent. Usage: xvfb-run godot --path crownless -s tools/bake_world.gd
const HALF := 115
const N := 231
const RANGES := [
	[[Vector2(-14,-46),Vector2(2,-40),Vector2(12,-30),Vector2(20,-25)], 7.5, 6.5],
	[[Vector2(36,-17),Vector2(46,-9),Vector2(60,-4),Vector2(78,-4),Vector2(104,-8)], 7.5, 6.5],
	[[Vector2(-90,-66),Vector2(-66,-78),Vector2(-34,-78),Vector2(-14,-68)], 7.0, 6.0],
	[[Vector2(20,-64),Vector2(44,-72),Vector2(74,-76),Vector2(98,-70)], 7.5, 6.5],
	[[Vector2(-104,-46),Vector2(-94,-14),Vector2(-98,24)], 6.0, 6.0],
	[[Vector2(-36,-4),Vector2(-30,8),Vector2(-40,14)], 4.0, 4.5],
	[[Vector2(88,-62),Vector2(92,-34)], 6.0, 6.0],
	[[Vector2(46,60),Vector2(50,76)], 3.0, 4.5],
	[[Vector2(-72,70),Vector2(-86,56)], 4.0, 5.0]]
const RIVERS := [
	[Vector2(-10,-30),Vector2(-15,-14),Vector2(-20,2),Vector2(-16,20),Vector2(-22,38),Vector2(-32,58),Vector2(-30,80),Vector2(-36,112)],
	[Vector2(36,-8),Vector2(29,8),Vector2(34,22),Vector2(31,44),Vector2(38,66),Vector2(32,112)],
	[Vector2(-70,-60),Vector2(-56,-42),Vector2(-52,-20),Vector2(-56,2),Vector2(-60,16)]]
const LAKES := [[Vector2(-60,17), 7.0], [Vector2(56,-68), 4.5], [Vector2(84,44), 5.0]]
const ROADS := [["highcrown","millbrook"],["millbrook","crossmere"],["highcrown","thornwick"],["thornwick","fenwick"],["thornwick","crossmere"],["fenwick","dunmarket"],["crossmere","dunmarket"],
	["dunmarket","goldhaven"],["dunmarket","saltmere"],["goldhaven","saltmere"],["crossmere","ironpass"],["ironpass","redhollow"],["redhollow","karrgard"],["crossmere","wyrmrest"],["wyrmrest","eldergrove"],
	["eldergrove","oakhollow"],["oakhollow","highcrown"],["wyrmrest","mosswatch"],["mosswatch","barrow"]]
var n1 := FastNoiseLite.new(); var n2 := FastNoiseLite.new(); var n3 := FastNoiseLite.new()
var h := PackedFloat32Array(); var towns := {}
var W = load("res://src/world/world_data.gd")

func sm(a, b, x) -> float: return smoothstep(a, b, x)
func dseg(p: Vector2, pts: Array) -> float:
	var d := 1e9
	for i in pts.size()-1: d = minf(d, p.distance_to(Geometry2D.get_closest_point_to_segment(p, pts[i], pts[i+1])))
	return d

func height(p: Vector2) -> float:
	var warp := Vector2(n1.get_noise_2d(p.x, p.y), n1.get_noise_2d(p.x+500, p.y-300))
	var q := p + warp*9.0
	var edge := 1.0 - pow(pow(absf(q.x)/107.0, 4) + pow(absf(q.y)/104.0, 4), .25) + n1.get_noise_2d(p.x*1.6+90, p.y*1.6)*.13
	# a deep southern bay and a northern inlet break up the outline
	edge = minf(edge, (q.distance_to(Vector2(4,106)) - 24.0)/90.0)
	edge = minf(edge, (q.distance_to(Vector2(112,-24)) - 14.0)/90.0)
	edge = minf(edge, (q.distance_to(Vector2(-104,-78)) - 26.0)/90.0)
	var land := sm(-.02, .06, edge)
	var inland := sm(.05, .25, edge)
	var y := lerpf(-3.0, .75, land) + inland*(.55 + n2.get_noise_2d(p.x, p.y)*1.5)
	if land > .9: y = maxf(y, .55)
	for r in RANGES:
		var d := dseg(q, r[0]); var rg := 1.0 - absf(n3.get_noise_2d(p.x, p.y))
		y += r[1] * exp(-pow(d/r[2], 2.0)) * (.35 + .8*rg*rg) * land
	for l in LAKES: y = lerpf(y, -1.4, 1.0 - sm(l[1]*.75, l[1]*1.25, q.distance_to(l[0])))
	for r in RIVERS: y = lerpf(y, minf(y, -1.0), 1.0 - sm(.5, 3.0, dseg(p + warp*4.0 + Vector2(n2.get_noise_2d(p.x*1.3+70, p.y*1.3), n2.get_noise_2d(p.x*1.3, p.y*1.3-90))*9.0, r)))
	return y

func _initialize():
	n1.seed = 11; n1.frequency = .014; n1.fractal_octaves = 4
	n2.seed = 5; n2.frequency = .035; n2.fractal_octaves = 3
	n3.seed = 21; n3.frequency = .06; n3.fractal_octaves = 3
	seed(77)
	towns = load("res://src/db.gd").TOWNS
	h.resize(N*N)
	for j in N: for i in N: h[j*N+i] = height(Vector2(i-HALF, j-HALF))
	for t in towns:
		var c: Vector2 = towns[t].pos; var r: float = {"city":5.0+towns[t].get("size",2)*.7,"village":4.2,"ruin":4.5}[towns[t].type]
		var lvl := maxf(.9, h[(int(c.y)+HALF)*N+int(c.x)+HALF]); lvl = minf(lvl, 2.6)
		for j in N: for i in N:
			var d := Vector2(i-HALF, j-HALF).distance_to(c)
			if d < r*2.0: h[j*N+i] = lerpf(h[j*N+i], lvl, 1.0 - sm(r, r*2.0, d))
	# roads
	var g := AStarGrid2D.new(); g.region = Rect2i(0,0,N,N); g.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES; g.update()
	for j in N: for i in N:
		var y := h[j*N+i]; var sl := slope(i, j)
		var edge := i < 6 or j < 6 or i > N-7 or j > N-7
		if y < -1.6 or edge: g.set_point_solid(Vector2i(i,j)); continue
		g.set_point_weight_scale(Vector2i(i,j), 1.0 + sl*sl*22.0 + (14.0 if y < .15 else 0.0) + maxf(0, y-2.4)*3.0 + maxf(0, .6-y)*2.0 + absf(n3.get_noise_2d(i*.8, j*.8))*2.5)
	var wd = W.new(); var lines := []; var onroad := {}
	for r in ROADS:
		var a := Vector2i(towns[r[0]].pos) + Vector2i(HALF,HALF); var b := Vector2i(towns[r[1]].pos) + Vector2i(HALF,HALF)
		var path := g.get_id_path(a, b)
		if path.is_empty(): print("NO ROAD ", r); continue
		var pl := PackedVector2Array()
		for q in path: pl.append(Vector2(q) - Vector2(HALF,HALF)); g.set_point_weight_scale(q, .55); onroad[q] = true
		for it in 3:
			var s := pl.duplicate()
			for k in range(1, pl.size()-1): s[k] = (pl[k-1] + pl[k]*2 + pl[k+1])/4.0
			pl = s
		lines.append(pl)
		# bridges over each wet stretch
		var st := -1
		for k in pl.size():
			var wet := raw(pl[k]) < .12
			if wet and st < 0: st = maxi(0, k-1)
			if not wet and st >= 0:
				var A := pl[st]; var B := pl[k]; var dup := false
				for br in wd.bridges:
					if Vector2(br[0].x,br[0].z).lerp(Vector2(br[1].x,br[1].z), .5).distance_to(A.lerp(B,.5)) < 3.0: dup = true
				if not dup: wd.bridges.append([Vector3(A.x, maxf(.35, raw(A)), A.y), Vector3(B.x, maxf(.35, raw(B)), B.y)])
				st = -1
	# ease the ground under roads
	var hh := h.duplicate()
	for q in onroad:
		if h[q.y*N+q.x] > .15:
			var s := 0.0; var c := 0
			for dy in range(-2,3): for dx in range(-2,3): s += maxf(.3, h[(q.y+dy)*N+q.x+dx]); c += 1
			hh[q.y*N+q.x] = lerpf(h[q.y*N+q.x], s/c, .8)
	h = hh
	wd.road_lines = lines
	# splat: r sand, g road, b snow/ash, a autumn-red
	var S := 1024; var im := Image.create(S, S, false, Image.FORMAT_RGBA8)
	var road := PackedFloat32Array(); road.resize(S*S); road.fill(9.0)
	var sc := float(S)/float(N-1)
	for pl in lines:
		for k in pl.size()-1:
			var a: Vector2 = (pl[k]+Vector2(HALF,HALF))*sc; var b: Vector2 = (pl[k+1]+Vector2(HALF,HALF))*sc
			for y in range(int(minf(a.y,b.y))-7, int(maxf(a.y,b.y))+8): for x in range(int(minf(a.x,b.x))-7, int(maxf(a.x,b.x))+8):
				if x < 0 or y < 0 or x >= S or y >= S: continue
				var p := Vector2(x,y); road[y*S+x] = minf(road[y*S+x], p.distance_to(Geometry2D.get_closest_point_to_segment(p,a,b))/sc)
	for y in S: for x in S:
		var p := Vector2(x,y)/sc - Vector2(HALF,HALF); var nn := n2.get_noise_2d(p.x*1.5, p.y*1.5); var y0 := raw(p)
		var sand := maxf(sm(30, 46, p.x + nn*12)*sm(0, 14, p.y + nn*10), 1.0 - sm(.35, .75, y0 + nn*.25))
		var snow := maxf(1.0 - sm(-68, -56, p.y + nn*16), sm(5.2, 6.6, y0 + nn*1.2))
		var red := sm(8, 24, p.x + nn*14) * (1.0 - sm(-12, 2, p.y + nn*12))
		var rd := 1.0 - sm(.30, .62, road[y*S+x] + n3.get_noise_2d(p.x*7, p.y*7)*.22)
		for t in towns:
			var d: float = p.distance_to(towns[t].pos) + nn*2.0
			var R: float = 3.2 if towns[t].type != "city" else 3.6 + towns[t].size*.8
			if d < R+1.5: rd = maxf(rd, (1.0 - sm(R-1.0, R+1.0, d))*.8)
		im.set_pixel(x, y, Color(sand, rd, snow, red))
	im.save_png("res://assets/splat.png")
	# walkability
	wd.walk.resize(N*N)
	for j in N: for i in N:
		var y := h[j*N+i]; var v := 2
		if y < .12 or i < 5 or j < 5 or i > N-6 or j > N-6: v = 0
		elif y > 4.4 or slope(i,j) > 1.15: v = 0
		elif y > 2.9: v = 4
		elif y > .3 and forest(Vector2(i-HALF,j-HALF)) > .30: v = 3
		if onroad.has(Vector2i(i,j)): v = 1
		wd.walk[j*N+i] = v
	for q in onroad:   # widen crossings so nobody snags
		for d in [Vector2i(1,0),Vector2i(-1,0),Vector2i(0,1),Vector2i(0,-1)]:
			var c: Vector2i = q+d
			if wd.walk[c.y*N+c.x] == 0 and h[q.y*N+q.x] > .12 and h[c.y*N+c.x] > .12: wd.walk[c.y*N+c.x] = 2
	for q in onroad:   # diagonal steps over water need their corners open too
		for d in [Vector2i(1,1),Vector2i(1,-1)]:
			if onroad.has(q+d):
				for c in [Vector2i(q.x+d.x,q.y), Vector2i(q.x,q.y+d.y)]: if wd.walk[c.y*N+c.x] == 0: wd.walk[c.y*N+c.x] = 1
	place(wd, road, S, sc)
	mesh(wd)
	wd.h = h
	var hi := Image.create_from_data(N, N, false, Image.FORMAT_RF, h.to_byte_array()); hi.convert(Image.FORMAT_RH)
	wd.height_tex = ImageTexture.create_from_image(hi)
	ResourceSaver.save(wd, "res://gen/world.res", ResourceSaver.FLAG_COMPRESS)
	print("bridges ", wd.bridges.size(), " roads ", lines.size())
	for k in wd.props: print(k, " ", wd.props[k].size()/5)
	quit()

func raw(p: Vector2) -> float:
	var fx := clampf(p.x+HALF, 0, N-1.01); var fz := clampf(p.y+HALF, 0, N-1.01); var i := int(fx); var j := int(fz); fx -= i; fz -= j; var k := j*N+i
	return lerpf(lerpf(h[k],h[k+1],fx), lerpf(h[k+N],h[k+N+1],fx), fz)
func slope(i: int, j: int) -> float:
	i = clampi(i,1,N-2); j = clampi(j,1,N-2)
	return Vector2(h[j*N+i+1]-h[j*N+i-1], h[(j+1)*N+i]-h[(j-1)*N+i]).length()*.5
func forest(p: Vector2) -> float:
	var f := n1.get_noise_2d(p.x*2.6+40, p.y*2.6-70) + n2.get_noise_2d(p.x*1.7, p.y*1.7+200)*.5
	if W.region(p) == "wood": f += .34
	if W.region(p) == "sand": f -= .5
	if W.region(p) == "ash": f -= .1
	if W.region(p) == "red": f += .05
	return f

func place(wd, road: PackedFloat32Array, S: int, sc: float):
	var add := func(nm: String, p: Vector2, s: float, sink := 0.0):
		if not wd.props.has(nm): wd.props[nm] = PackedFloat32Array()
		wd.props[nm].append_array([p.x, raw(p) - sink, p.y, randf()*TAU, s])
	var clear := func(p: Vector2, r: float) -> bool:
		for t in towns:
			var R: float = 6.5 + towns[t].get("size",1)*.7 if towns[t].type == "city" else 5.2
			if p.distance_to(towns[t].pos) < R + r: return false
		var x := clampi(int((p.x+HALF)*sc),0,S-1); var y := clampi(int((p.y+HALF)*sc),0,S-1)
		return road[y*S+x] > r + .35 if road[y*S+x] < 8 else true
	for k in 52000:
		var p := Vector2(randf_range(-108,108), randf_range(-108,108)); var y := raw(p)
		if y < .45 or y > 4.6: continue
		var f := forest(p) + randf_range(-.08,.08)
		var sl := slope(int(p.x)+HALF, int(p.y)+HALF)
		if sl > 1.0 or not clear.call(p, .55): continue
		var reg: String = W.region(p)
		if f > .26:
			var nm: String = ["tree_single_A","tree_single_A","tree_single_B"].pick_random() if reg != "red" else "tree_single_B"
			if reg == "ash": nm = ["tree_single_A","tree_single_A_cut"].pick_random()
			add.call(nm, p, randf_range(.85,1.5), 0.0)
		elif randf() < .035: add.call(["rock_single_A","rock_single_B","rock_single_C","rock_single_D","rock_single_E"].pick_random(), p, randf_range(1.0,2.6))
		elif randf() < .012 and reg != "sand": add.call("tree_single_B" if randf() < .7 else "tree_single_A", p, randf_range(1.0,1.6))
		elif randf() < .012 and reg == "sand": add.call("tree_single_B", p, randf_range(.7,1.0))
	# carved peaks along the ranges
	for r in RANGES:
		for i in r[0].size()-1:
			var a: Vector2 = r[0][i]; var b: Vector2 = r[0][i+1]
			for k in int(a.distance_to(b)/2.6):
				var p := a.lerp(b, randf()) + Vector2(randfn(0,1.9), randfn(0,1.9))
				if raw(p) < 2.6 or not clear.call(p, 2.6): continue
				add.call(["mountain_A","mountain_B","mountain_C"].pick_random(), p, randf_range(1.5,3.0), .9)
	# reeds
	for k in 5000:
		var p := Vector2(randf_range(-100,100), randf_range(-100,100)); var y := raw(p)
		if y > -.05 and y < .22 and p.y > -55: add.call(["waterplant_A","waterplant_B","waterplant_C"].pick_random(), p, randf_range(1.4,2.2))
		elif y < -.2 and y > -.9 and p.x < 40 and p.length() < 95 and randf() < .16: add.call("waterlily_B", p, 2.2); wd.props["waterlily_B"][-4] = .03

func mesh(wd):
	var C := 23
	for cj in 10: for ci in 10:
		var v := PackedVector3Array(); var n := PackedVector3Array(); var ix := PackedInt32Array()
		var top := -9.0
		for j in C+1: for i in C+1:
			var x := mini(ci*C+i, N-1); var z := mini(cj*C+j, N-1)
			var y := h[z*N+x]; top = maxf(top, y)
			v.append(Vector3(x-HALF, y, z-HALF))
			var xa := maxi(x-1,0); var xb := mini(x+1,N-1); var za := maxi(z-1,0); var zb := mini(z+1,N-1)
			n.append(Vector3(h[z*N+xa]-h[z*N+xb], 2.0, h[za*N+x]-h[zb*N+x]).normalized())
		if top < -1.5: continue
		for j in C: for i in C:
			var k := j*(C+1)+i
			if absf(v[k].y - v[k+C+2].y) < absf(v[k+1].y - v[k+C+1].y): ix.append_array([k,k+1,k+C+2,k,k+C+2,k+C+1])
			else: ix.append_array([k,k+1,k+C+1,k+1,k+C+2,k+C+1])
		var a := []; a.resize(Mesh.ARRAY_MAX); a[0] = v; a[1] = n; a[Mesh.ARRAY_INDEX] = ix
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); wd.chunks.append(m)
