extends SceneTree
## Bakes the continent. Usage: xvfb-run godot --path crownless -s tools/bake_world.gd
const HALF := 423
const N := 847
const K := 3.675           # the outline below is drawn at 1/K of the real size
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
	[Vector2(-70,-60),Vector2(-56,-42),Vector2(-52,-20),Vector2(-56,2),Vector2(-60,16)],
	[Vector2(-84,-30),Vector2(-72,-20),Vector2(-60,-8),Vector2(-55,0)],
	[Vector2(8,-18),Vector2(4,-2),Vector2(-8,8),Vector2(-18,12)],
	[Vector2(62,10),Vector2(56,24),Vector2(44,34),Vector2(33,36)],
	[Vector2(-60,68),Vector2(-46,60),Vector2(-32,56)],
	[Vector2(-64,18),Vector2(-78,30),Vector2(-108,36)],
	[Vector2(56,-68),Vector2(46,-56),Vector2(30,-48),Vector2(14,-52),Vector2(0,-60),Vector2(-6,-80),Vector2(-4,-112)],
	[Vector2(84,44),Vector2(80,56),Vector2(88,70),Vector2(110,82)]]
const LAKES := [[Vector2(-60,17), 7.0], [Vector2(56,-68), 4.5], [Vector2(84,44), 5.0]]
var n1 := FastNoiseLite.new(); var n2 := FastNoiseLite.new(); var n3 := FastNoiseLite.new()
var h := PackedFloat32Array(); var towns := {}; var hills := []; var ponds := []
var W = load("res://src/world/world_data.gd")

func sm(a, b, x) -> float: return smoothstep(a, b, x)
func dseg(p: Vector2, pts: Array) -> float:
	var d := 1e9
	for i in pts.size()-1: d = minf(d, p.distance_to(Geometry2D.get_closest_point_to_segment(p, pts[i], pts[i+1])))
	return d

func height(p: Vector2) -> float:
	var u := p/K
	var warp := Vector2(n1.get_noise_2d(u.x, u.y), n1.get_noise_2d(u.x+500, u.y-300)); var lw := Vector2(n1.get_noise_2d(p.x+900, p.y), n1.get_noise_2d(p.x, p.y-900))
	var q := u + warp*9.0 + lw*3.0
	var edge := 1.0 - pow(pow(absf(q.x)/107.0, 4) + pow(absf(q.y)/104.0, 4), .25) + n1.get_noise_2d(u.x*1.6+90, u.y*1.6)*.13
	# a deep southern bay and two inlets break up the outline
	edge = minf(edge, (q.distance_to(Vector2(4,106)) - 24.0)/90.0)
	edge = minf(edge, (q.distance_to(Vector2(112,-24)) - 14.0)/90.0)
	edge = minf(edge, (q.distance_to(Vector2(-104,-78)) - 26.0)/90.0)
	edge = minf(edge, (403.0 - maxf(absf(p.x), absf(p.y)) + lw.x*18.0)/200.0)
	edge += n1.get_noise_2d(p.x*1.4+300, p.y*1.4)*.035
	var land := sm(-.01, .028, edge)
	var inland := sm(.02, .10, edge)
	var y := lerpf(-3.0, .75, land) + inland*(.55 + n2.get_noise_2d(p.x, p.y)*1.5)
	if land > .9: y = maxf(y, .55)
	var rg := 1.0 - absf(n3.get_noise_2d(p.x, p.y)); rg = .35 + .8*rg*rg
	for r in RANGES:
		var d := dseg(q, r[0])*K; if d < 30.0: y += r[1] * exp(-pow(d/(r[2]*1.35), 2.0)) * rg * land
	var ql := p + lw*8.0
	for r in hills:
		if ql.distance_squared_to(r[0][1]) < 2500.0: y += r[1] * exp(-pow(dseg(ql, r[0])/r[2], 2.0)) * rg * land
	for l in LAKES: y = lerpf(y, -1.4, 1.0 - sm(l[1]*.75, l[1]*1.25, q.distance_to(l[0])*K/1.7))
	for l in ponds: y = lerpf(y, -1.4, 1.0 - sm(l[1]*.75, l[1]*1.25, ql.distance_to(l[0])))
	var wig := (p + lw*4.0 + Vector2(n2.get_noise_2d(p.x*1.3+70, p.y*1.3), n2.get_noise_2d(p.x*1.3, p.y*1.3-90))*9.0)/K
	for r in RIVERS: y = lerpf(y, minf(y, -1.0), 1.0 - sm(.5, 3.2, dseg(wig, r)*K))
	return y

## Smaller hills and lakes scattered between the great ones, clear of the named towns.
func scatter_land(named: Array):
	var r := RandomNumberGenerator.new(); r.seed = 40
	var clear := func(p: Vector2, d: float, l: Array) -> bool: return l.all(func(q): return q.distance_to(p) > d)
	var used := []
	while hills.size() < 100:
		var c := Vector2(r.randf_range(-365,365), r.randf_range(-365,365)); if not clear.call(c, 24.0, named) or not clear.call(c, 44.0, used): continue
		var d := Vector2.from_angle(r.randf()*TAU)*r.randf_range(6,15); hills.append([[c-d, c, c+d.rotated(r.randf_range(-.7,.7))], r.randf_range(3.6,6.4), r.randf_range(3.6,5.6)]); used.append(c)
	while ponds.size() < 36:
		var c := Vector2(r.randf_range(-350,350), r.randf_range(-350,350)); if not clear.call(c, 26.0, named) or not clear.call(c, 24.0, used): continue
		ponds.append([c, r.randf_range(4.5,8.5)]); used.append(c)

## Runs f(row) for every row on all cores and returns what each row made.
func rows(n: int, f: Callable) -> Array:
	var o := []; o.resize(n); var g := WorkerThreadPool.add_group_task(func(j): o[j] = f.call(j), n, -1, true); WorkerThreadPool.wait_for_group_task_completion(g); return o
func base_height():
	n1.seed = 11; n1.frequency = .014; n1.fractal_octaves = 4
	n2.seed = 5; n2.frequency = .035; n2.fractal_octaves = 3
	n3.seed = 21; n3.frequency = .06; n3.fractal_octaves = 3
	scatter_land(load("res://src/settlements.gd").NAMED.values().map(func(t): return t.pos))
	var line := func(j: int) -> PackedFloat32Array:
		var o := PackedFloat32Array(); o.resize(N)
		for i in N: o[i] = height(Vector2(i-HALF, j-HALF))
		return o
	for r in rows(N, line): h.append_array(r)
var near_by := {}               # towns by 32-unit square
func towns_near(p: Vector2, d: float) -> Array:
	var o := []; var c := Vector2i((p/32.0).floor())
	for y in range(-1,2): for x in range(-1,2): for t in near_by.get(c + Vector2i(x,y), []): if absf(t.pos.x-p.x) < d and absf(t.pos.y-p.y) < d: o.append(t)
	return o
## Join each pair of towns that has no third town closer to both: a sparse web that still connects everything.
func road_pairs() -> Array:
	var o := []; var ids: Array = towns.keys()
	for i in ids.size(): for j in range(i+1, ids.size()):
		var a: Vector2 = towns[ids[i]].pos; var b: Vector2 = towns[ids[j]].pos; var d := a.distance_to(b); if d > 200.0: continue
		if ids.all(func(k): return k == ids[i] or k == ids[j] or maxf(a.distance_to(towns[k].pos), b.distance_to(towns[k].pos)) >= d): o.append([ids[i], ids[j], d])
	o.sort_custom(func(x, y): return x[2] < y[2]); return o

func _initialize():
	base_height(); seed(77)
	towns = load("res://src/settlements.gd").all()
	for t in towns: var q := Vector2i((towns[t].pos/32.0).floor()); if not near_by.has(q): near_by[q] = []
	for t in towns: near_by[Vector2i((towns[t].pos/32.0).floor())].append(towns[t])
	for t in towns:
		var c: Vector2 = towns[t].pos; var r: float = {"city":5.0+towns[t].get("size",2)*.7,"village":4.2,"ruin":4.5}[towns[t].type]
		var lvl := maxf(.9, h[(int(c.y)+HALF)*N+int(c.x)+HALF]); lvl = minf(lvl, 2.6)
		for j in range(maxi(0,int(c.y)+HALF-20), mini(N,int(c.y)+HALF+21)): for i in range(maxi(0,int(c.x)+HALF-20), mini(N,int(c.x)+HALF+21)):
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
	for r in road_pairs():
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
	# roads in one sharp channel; the lands themselves in two softer pictures
	var S := 3072
	var road := PackedFloat32Array(); road.resize(S*S); road.fill(9.0)
	var sc := float(S)/float(N-1)
	for pl in lines:
		for k in pl.size()-1:
			var a: Vector2 = (pl[k]+Vector2(HALF,HALF))*sc; var b: Vector2 = (pl[k+1]+Vector2(HALF,HALF))*sc
			for y in range(int(minf(a.y,b.y))-7, int(maxf(a.y,b.y))+8): for x in range(int(minf(a.x,b.x))-7, int(maxf(a.x,b.x))+8):
				if x < 0 or y < 0 or x >= S or y >= S: continue
				var p := Vector2(x,y); road[y*S+x] = minf(road[y*S+x], p.distance_to(Geometry2D.get_closest_point_to_segment(p,a,b))/sc)
	var line := func(y: int) -> PackedByteArray:
		var buf := PackedByteArray(); buf.resize(S); var near := []
		for x in S:
			if x % 64 == 0: near = towns_near(Vector2(x+32,y)/sc - Vector2(HALF,HALF), 24.0)
			buf[x] = _road(Vector2(x,y)/sc - Vector2(HALF,HALF), road[y*S+x], near)
		return buf
	var rb := PackedByteArray(); for q in rows(S, line): rb.append_array(q)
	Image.create_from_data(S, S, false, Image.FORMAT_L8, rb).save_png("res://assets/roads.png")
	var L := 1024; var land := func(y: int) -> PackedByteArray:
		var buf := PackedByteArray(); buf.resize(L*6)
		for x in L: _lands(Vector2(x+.5,y+.5)/L*(N-1.0) - Vector2(HALF,HALF), buf, x*6)
		return buf
	var lb := PackedByteArray(); for q in rows(L, land): lb.append_array(q)
	for k in 2:
		var one := PackedByteArray(); one.resize(L*L*3)
		for i in L*L: for c in 3: one[i*3+c] = lb[i*6+k*3+c]
		Image.create_from_data(L, L, false, Image.FORMAT_RGB8, one).save_png("res://assets/splat%d.png" % k)
	print("painted ", Time.get_ticks_msec())
	paint_map(lb, L, rb, S)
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
	# whatever cannot be walked to from Highcrown is closed, so nothing ever spawns or strands there
	var home := Vector2i(wd.road_lines[0][0].round()) + Vector2i(HALF,HALF); var seen := PackedByteArray(); seen.resize(N*N); var st := [home]; seen[home.y*N+home.x] = 1; var open := 0
	while st:
		var q: Vector2i = st.pop_back(); open += 1
		for d in [1,-1,N,-N]:
			var k2: int = q.y*N+q.x+d; if wd.walk[k2] and not seen[k2]: seen[k2] = 1; st.append(Vector2i(k2 % N, k2/N))
	var shut := 0
	for k in N*N: if wd.walk[k] and not seen[k]: wd.walk[k] = 0; shut += 1
	print("walkable ", open, " closed pockets ", shut)
	place(wd, road, S, sc)
	mesh(wd)
	wd.h = h
	var hi := Image.create_from_data(N, N, false, Image.FORMAT_RF, h.to_byte_array()); hi.convert(Image.FORMAT_RH)
	wd.height_tex = ImageTexture.create_from_image(hi)
	ResourceSaver.save(wd, "res://gen/world.res", ResourceSaver.FLAG_COMPRESS)
	print("bridges ", wd.bridges.size(), " roads ", lines.size())
	var tot := {}; for c in wd.cells: for k in c: tot[k] = tot.get(k, 0) + c[k].size()/5
	print(tot)
	quit()

func _road(p: Vector2, d0: float, near: Array) -> int:
	if d0 > 1.0 and near.is_empty(): return 0
	var rd := 1.0 - sm(.30, .62, d0 + n3.get_noise_2d(p.x*7, p.y*7)*.22); var nn := n2.get_noise_2d(p.x*1.5, p.y*1.5)
	for t in near:
		var d: float = p.distance_to(t.pos) + nn*2.0
		var R: float = 3.2 if t.type != "city" else 3.6 + t.size*.8
		if d < R+1.5: rd = maxf(rd, (1.0 - sm(R-1.0, R+1.0, d))*.8)
	return int(clampf(rd,0,1)*255)
## sand, moor, snow, red, slate, fen
const LOOK := {"vale":{},"wood":{},"sand":{0:1.0},"moor":{1:1.0},"snow":{2:1.0},"red":{3:1.0},"slate":{4:1.0},"fen":{5:1.0},"ash":{2:.62,4:.75}}
func _lands(p: Vector2, buf: PackedByteArray, at: int):
	var l: Array = W.lands(p + Vector2(n2.get_noise_2d(p.x*1.5, p.y*1.5), n2.get_noise_2d(p.x*1.5+300, p.y*1.5))*16.0); var w := .5 + .5*sm(0, 4.5, l[2])
	var v := [0.0,0.0,0.0,0.0,0.0,0.0]
	for c in LOOK[l[0]]: v[c] += LOOK[l[0]][c]*w
	for c in LOOK[l[1]]: v[c] += LOOK[l[1]][c]*(1.0-w)
	for c in 6: buf[at+c] = int(clampf(v[c],0,1)*255)

## The parchment map screen's picture.
const INKS := [Color(.90,.79,.52),Color(.71,.58,.76),Color(.92,.94,.96),Color(.82,.56,.36),Color(.47,.47,.50),Color(.47,.73,.62)]
func paint_map(lb: PackedByteArray, L: int, rb: PackedByteArray, S: int):
	var M := 2048; var line := func(y: int) -> PackedByteArray:
		var o := PackedByteArray(); o.resize(M*3)
		for x in M:
			var p := Vector2(x+.5, y+.5)/M*(N-1.0) - Vector2(HALF,HALF); var v := raw(p); var c: Color
			var k := (int((y+.5)/M*L)*L + int((x+.5)/M*L))*6
			if v < .08:
				c = Color(.36,.62,.66).lerp(Color(.22,.45,.55), sm(.1,2.4,-v)); if fposmod(v*2.2, 1.0) < .12 and v < -.3 and v > -2.7: c = c.lightened(.14)
			else:
				c = Color(.71,.76,.44); var white := maxf(lb[k+2]/255.0, sm(5.2,6.6,v))
				for i in 6: c = c.lerp(INKS[i], lb[k+i]/255.0 if i != 2 else white)
				if v < .5: c = c.lerp(INKS[0], .6*(1.0-white))
				if v > .45 and v < 4.4 and forest(p) > .26: c = c.lerp((Color(.55,.66,.66) if white > .5 else Color(.46,.36,.55) if lb[k+1] > 128 else Color(.28,.31,.32) if lb[k+4] > 128 else Color(.25,.54,.47) if lb[k+5] > 128 else Color(.35,.55,.32)), .55 + .25*n3.get_noise_2d(p.x*6, p.y*6))
				var sh := clampf((raw(p+Vector2(.7,.7)) - raw(p-Vector2(.7,.7)))*.30, -.32, .32); c = c.lightened(-sh) if sh < 0 else c.darkened(sh)
				if v > 3.6: c = c.lerp(Color(.62,.55,.50), .45)
				if v < .30: c = c.darkened(.28)
				if rb[int((y+.5)/M*S)*S + int((x+.5)/M*S)] > 90: c = c.lerp(Color(.56,.36,.22) if lb[k+4] < 128 or white > .4 else Color(.80,.66,.48), .75)
			o[x*3] = int(clampf(c.r,0,1)*255); o[x*3+1] = int(clampf(c.g,0,1)*255); o[x*3+2] = int(clampf(c.b,0,1)*255)
		return o
	var b := PackedByteArray(); for q in rows(M, line): b.append_array(q)
	Image.create_from_data(M, M, false, Image.FORMAT_RGB8, b).save_png("res://assets/map.png")

func raw(p: Vector2) -> float:
	var fx := clampf(p.x+HALF, 0, N-1.01); var fz := clampf(p.y+HALF, 0, N-1.01); var i := int(fx); var j := int(fz); fx -= i; fz -= j; var k := j*N+i
	return lerpf(lerpf(h[k],h[k+1],fx), lerpf(h[k+N],h[k+N+1],fx), fz)
func slope(i: int, j: int) -> float:
	i = clampi(i,1,N-2); j = clampi(j,1,N-2)
	return Vector2(h[j*N+i+1]-h[j*N+i-1], h[(j+1)*N+i]-h[(j-1)*N+i]).length()*.5
func forest(p: Vector2) -> float:
	var f := n1.get_noise_2d(p.x*2.6+40, p.y*2.6-70) + n2.get_noise_2d(p.x*1.7, p.y*1.7+200)*.5
	# sample a jittered point, so one land's woods thin into the next
	var g: String = W.region(p + Vector2(n3.get_noise_2d(p.x*2.2, p.y*2.2), n3.get_noise_2d(p.x*2.2+99, p.y*2.2))*42.0)
	f += {"wood":.34,"sand":-.5,"ash":-.16,"red":.05,"vale":0.0,"snow":.02,"slate":-.10,"moor":-.08,"fen":.10}[g]
	return f

func place(wd, road: PackedFloat32Array, S: int, sc: float):
	wd.cells.clear(); for i in W.CELLS*W.CELLS: wd.cells.append({})
	var add := func(nm: String, p: Vector2, s: float, sink := 0.0):
		var c: Dictionary = wd.cells[W.cell(p)]; var g: String = W.region(p); var cold: bool = W.cold(g) or raw(p) > 5.0; var tree := nm.begins_with("tree")
		nm += "|" + (("tree_snow" if cold else "tree_"+g if g in ["red","moor","slate","fen"] else "tree") if tree else "snow" if cold else g if g in ["red","slate"] else "")
		if not c.has(nm): c[nm] = PackedFloat32Array()
		c[nm].append_array([p.x, raw(p) - sink, p.y, randf()*TAU, s])
	var clear := func(p: Vector2, r: float) -> bool:
		for t in towns_near(p, 14.0):
			var R: float = 6.5 + t.get("size",1)*.7 if t.type == "city" else 5.2
			if p.distance_to(t.pos) < R + r: return false
		var x := clampi(int((p.x+HALF)*sc),0,S-1); var y := clampi(int((p.y+HALF)*sc),0,S-1)
		return road[y*S+x] > r + .35 if road[y*S+x] < 8 else true
	for k in 702000:
		var p := Vector2(randf_range(-HALF+6,HALF-6), randf_range(-HALF+6,HALF-6)); var y := raw(p)
		if y < .45 or y > 4.6: continue
		var f := forest(p) + randf_range(-.08,.08)
		var sl := slope(int(p.x)+HALF, int(p.y)+HALF)
		if sl > 1.0 or not clear.call(p, .55): continue
		var reg: String = W.region(p)
		if f > .26:
			var nm: String = ["tree_single_A","tree_single_A","tree_single_B"].pick_random() if reg != "red" else "tree_single_B"
			if reg == "ash" or reg == "slate": nm = ["tree_single_A","tree_single_A_cut"].pick_random()
			add.call(nm, p, randf_range(.85,1.5), 0.0)
		elif randf() < .035: add.call(["rock_single_A","rock_single_B","rock_single_C","rock_single_D","rock_single_E"].pick_random(), p, randf_range(1.0,2.6))
		elif randf() < .012 and reg != "sand": add.call("tree_single_B" if randf() < .7 else "tree_single_A", p, randf_range(1.0,1.6))
		elif randf() < .012 and reg == "sand": add.call("tree_single_B", p, randf_range(.7,1.0))
	# carved peaks along the ranges
	for r in RANGES.map(func(r): return [r[0].map(func(v): return v*K)]) + hills:
		for i in r[0].size()-1:
			var a: Vector2 = r[0][i]; var b: Vector2 = r[0][i+1]
			for k in int(a.distance_to(b)/2.4):
				var p := a.lerp(b, randf()) + Vector2(randfn(0,3.2), randfn(0,3.2))
				if raw(p) < 2.6 or not clear.call(p, 2.6): continue
				add.call(["mountain_A","mountain_B","mountain_C"].pick_random(), p, randf_range(1.5,3.0), .9)
	# reeds
	for k in 74000:
		var p := Vector2(randf_range(-380,380), randf_range(-380,380)); var y := raw(p)
		if y > -.05 and y < .22 and not W.cold(W.region(p)): add.call(["waterplant_A","waterplant_B","waterplant_C"].pick_random(), p, randf_range(1.4,2.2))
		elif y < -.2 and y > -.9 and randf() < (.30 if W.region(p) == "fen" else .08) and W.region(p) in ["vale","wood","fen","moor"]: add.call("waterlily_B", p, 2.2); wd.cells[W.cell(p)]["waterlily_B|"][-4] = .03

func mesh(wd):
	var C := 47
	for cj in W.CELLS: for ci in W.CELLS:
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
