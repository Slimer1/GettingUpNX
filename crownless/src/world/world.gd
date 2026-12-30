class_name World
extends Node3D
## The campaign map: terrain, settlements, warbands and travel.
signal arrived(town: String)
signal met(p: Party)
signal picked_party(p: Party)

const YAW := -.62
const HOUR_SEC := 3.0          # real seconds per campaign hour while marching
static var astar: AStarGrid2D

var wd: WorldData
var sky := Sky3.new(); var cam := Camera3D.new()
var focus := Vector3(); var dist := 30.0; var want_dist := 30.0; var follow := true
var town_nodes := {}; var town_labels := {}; var town_lights := []
var tokens := {}               # Party -> node
var hero_tok: Node3D
var path := PackedVector2Array(); var target_town := ""; var chase: Party = null
var moving := false; var waiting := false; var busy := false   # busy: a menu or battle owns the screen
var marker: Node3D; var trail: MultiMeshInstance3D
var snow: CPUParticles3D; var fog_mesh: MeshInstance3D
var town_view := ""
var touches := {}; var drag := 0.0; var press_pos := Vector2(); var pinch := 0.0; var pinched := false
var look_ahead := 0.0

# ------------------------------------------------------------ statics
static func grid() -> AStarGrid2D:
	if astar: return astar
	var w := Game.wd(); var N := WorldData.N
	astar = AStarGrid2D.new(); astar.region = Rect2i(0,0,N,N); astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	astar.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE; astar.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE; astar.update()
	for j in N:   # equal neighbours go in as one strip: far quicker than point by point
		var a := 0
		while a < N:
			var v := w.walk[j*N+a]; var b := a + 1
			while b < N and w.walk[j*N+b] == v: b += 1
			if v == 0: astar.fill_solid_region(Rect2i(a, j, b-a, 1))
			elif v > 1: astar.fill_weight_scale_region(Rect2i(a, j, b-a, 1), [0,1.0,1.35,1.9,2.4][v])
			a = b
	return astar
static func snap(p: Vector2) -> Vector2i:
	var g := grid(); var c := Vector2i(roundi(p.x), roundi(p.y)) + Vector2i(WorldData.HALF, WorldData.HALF)
	c = c.clamp(Vector2i.ZERO, Vector2i(WorldData.N-1, WorldData.N-1))
	if not g.is_point_solid(c): return c
	for r in range(1, 9):
		for dx in range(-r, r+1): for dy in range(-r, r+1):
			if maxi(absi(dx), absi(dy)) != r: continue
			var q := c + Vector2i(dx,dy)
			if g.is_in_boundsv(q) and not g.is_point_solid(q): return q
	return c
static func route(a: Vector2, b: Vector2) -> PackedVector2Array:
	var ids := grid().get_id_path(snap(a), snap(b)); var o := PackedVector2Array()
	for q in ids: o.append(Vector2(q) - Vector2(WorldData.HALF, WorldData.HALF))
	if o.size() > 2:
		for it in 2:
			var s := o.duplicate()
			for k in range(1, o.size()-1): s[k] = (o[k-1] + o[k]*2.0 + o[k+1])/4.0
			o = s
	return o
static func radius(t: String) -> float:
	var d: Dictionary = Db.TOWNS[t]; return 4.4 + d.get("size",1)*.75 if d.type == "city" else 3.4
static var gates := {}
static func gate(t: String) -> Vector2:
	if not gates.has(t): gates[t] = _gate(t)
	return gates[t]
static func _gate(t: String) -> Vector2:
	var c: Vector2 = Db.TOWNS[t].pos; var R := radius(t) + .8; var b := c + Vector2(0,R); var bd := 1e9
	for pl in Game.wd().road_lines:
		if pl[0].distance_to(c) > 1.5 and pl[-1].distance_to(c) > 1.5: continue
		for q in pl:
			var e: float = absf(q.distance_to(c) - R)
			if e < bd: bd = e; b = q
	return b

func ground(p: Vector2) -> Vector3:
	var y := wd.height(p.x, p.y)
	if y < .3: y = .52 if wd.walk_at(p.x, p.y) == 1 else maxf(y, .05)   # on a bridge
	return Vector3(p.x, y, p.y)

# ------------------------------------------------------------ build
func _ready():
	wd = Game.wd(); add_child(sky); cam.fov = 34; cam.near = .5; cam.far = 260; add_child(cam)
	var tm := ShaderMaterial.new(); tm.shader = load("res://shaders/terrain.gdshader")
	tm.set_shader_parameter("roads", load("res://assets/roads.png")); tm.set_shader_parameter("land0", load("res://assets/splat0.png")); tm.set_shader_parameter("land1", load("res://assets/splat1.png")); tm.set_shader_parameter("noise", Props.noise())
	for c in wd.chunks:
		var m := MeshInstance3D.new(); m.mesh = c; m.material_override = tm; add_child(m)
	var w := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(2200,2200); w.mesh = pm
	var wm := ShaderMaterial.new(); wm.shader = load("res://shaders/water.gdshader"); wm.set_shader_parameter("noise", Props.noise()); wm.set_shader_parameter("height", wd.height_tex)
	w.material_override = wm; w.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(w)
	_marker(); _snow()
	hero_tok = _token(Game.me if Game.me else Db.make_unit("vale","sword",2), Game.banner, ""); hero_tok.scale *= 1.15; add_child(hero_tok)
	var l := OmniLight3D.new(); l.light_color = Color(1,.7,.4); l.omni_range = 7; l.position.y = 2.4; l.name = "torch"; l.light_energy = 0; hero_tok.add_child(l)
	focus = ground(Game.pos); apply_quality(); refresh(); _place_cam(1.0); _stream(true)

func apply_quality(): sky.quality(Game.settings.quality, 75.0 if Game.settings.quality < 2 else 110.0)

# Only the country around the camera exists: scenery squares, bridges and towns come and go as you travel.
var cells := {}
func _reach() -> float: return 78.0 + dist*.95
var last_c := Vector2(1e6,0)
func _stream(now := false):
	var c := Vector2(focus.x, focus.z); now = now or c.distance_to(last_c) > 30.0; last_c = c   # a jump, not a ride
	if not builds.is_empty() and not now: _build(1); return
	var R := _reach(); var best = null; var bd := 1e9
	var a := Vector2i(((c - Vector2.ONE*(R - WorldData.HALF))/47.0).floor()).clampi(0, WorldData.CELLS-1); var b := Vector2i(((c + Vector2.ONE*(R + WorldData.HALF))/47.0).floor()).clampi(0, WorldData.CELLS-1)
	for y in range(a.y, b.y+1): for x in range(a.x, b.x+1):
		var i := y*WorldData.CELLS + x
		if cells.has(i): continue
		var d := _to_cell(c, i)
		if d < R:
			if now: _cell(i)
			elif d < bd: bd = d; best = i
	for i in cells.keys(): if _to_cell(c, i) > R + 40.0: cells[i].queue_free(); cells.erase(i)
	for t in Db.TOWNS:
		var d: float = c.distance_to(Db.TOWNS[t].pos)
		if d < R + 8.0 and not town_nodes.has(t):
			if now: _town(t)
			elif d < bd: bd = d; best = t
		elif d > R + 50.0 and town_nodes.has(t) and t != town_view: town_nodes[t].queue_free(); town_nodes.erase(t); town_labels.erase(t)
	if best is int: _cell(best)
	elif best is String: _town(best, false)

func _to_cell(c: Vector2, i: int) -> float:
	var o := Vector2(i % WorldData.CELLS, i/WorldData.CELLS)*47.0 - Vector2.ONE*WorldData.HALF; return c.distance_to(c.clamp(o, o + Vector2(47,47)))
func _cell(k: int):
	var root := Node3D.new(); add_child(root); cells[k] = root; var rn := RandomNumberGenerator.new(); rn.seed = k
	for nm in wd.cells[k]:
		var a: PackedFloat32Array = wd.cells[k][nm]; var list := []; var what: String = nm.get_slice("|", 0)
		for i in range(0, a.size(), 5):
			list.append(Transform3D(Basis(Vector3.UP, a[i+3]).scaled(Vector3(a[i+4], a[i+4]*rn.randf_range(.9,1.15), a[i+4])), Vector3(a[i], a[i+1], a[i+2])))
		root.add_child(Props.many(what, list, nm.get_slice("|", 1), not what.begins_with("water")))
	for b in wd.bridges: if WorldData.cell(Vector2(b[0].x, b[0].z)) == k: _bridge(b[0], b[1], root)

func _bridge(a: Vector3, b: Vector3, into: Node3D):
	var n := Node3D.new(); var d := b - a; var L := d.length(); n.position = (a+b)*.5; n.position.y = .42; into.add_child(n)
	n.rotation.y = -atan2(d.z, d.x)
	var wood := StandardMaterial3D.new(); wood.albedo_color = Color(.50,.34,.22); var dk := StandardMaterial3D.new(); dk.albedo_color = Color(.34,.23,.16)
	var mm := func(sz: Vector3, p: Vector3, m): 
		var i := MeshInstance3D.new(); var bx := BoxMesh.new(); bx.size = sz; i.mesh = bx; i.position = p; i.material_override = m; n.add_child(i)
	var k := int(L/.32)
	for i in k: mm.call(Vector3(.27,.08,1.3), Vector3((i+.5)/k*L - L*.5, sin((i+.5)/k*PI)*.16, 0), wood)
	for s in [-1,1]:
		mm.call(Vector3(L,.07,.07), Vector3(0,.42,s*.62), dk)
		for i in 5: mm.call(Vector3(.1,1.5,.1), Vector3((i/4.0-.5)*L,-.28,s*.62), dk)

## Towns go up a few buildings a frame, so riding never stutters.
var builds := []
func _build(n: int):
	while n > 0 and not builds.is_empty():
		var b: Array = builds.pop_front(); n -= 1
		if not is_instance_valid(b[0]) or b[0].is_queued_for_deletion(): continue
		var m := MeshInstance3D.new(); m.mesh = Props.weld(b[1]); m.material_override = b[2]; b[0].add_child(m)
func _town(t: String, now := true):
	var d: Dictionary = Db.TOWNS[t]; var c: Vector2 = d.pos; var base := wd.height(c.x, c.y)
	if town_nodes.has(t): town_nodes[t].queue_free()
	var f: String = Game.towns[t].fac if Game.towns.has(t) else d.fac
	var pal := Props.realm_pal(f)
	var root := Node3D.new(); root.position = Vector3(c.x, base, c.y); add_child(root); town_nodes[t] = root
	var r := RandomNumberGenerator.new(); r.seed = hash(t); var it := []
	var g := gate(t) - c; var ga := atan2(g.y, g.x)
	var put := func(nm: String, ang: float, rad: float, s := 1.0, face := 0.0, jitter := 0.0):
		var p := Vector2.from_angle(ang)*rad; var y := wd.height(c.x+p.x, c.y+p.y) - base
		it.append([nm, Transform3D(Basis(Vector3.UP, -ang + PI/2.0 + face + r.randf_range(-jitter,jitter)).scaled(Vector3.ONE*s), Vector3(p.x, y, p.y))])
	if d.type == "city":
		var size: int = d.size; var R := 3.0 + size*.75
		put.call("castle_"+pal, ga + PI, R*.36, 1.35 + size*.13, PI)
		# curtain wall with towers, gate facing the road
		var sides := 5 + size; var seg := 2.0*R*tan(PI/sides); var ws := seg/2.0
		for i in sides:
			var a := ga + i*TAU/sides
			var p := Vector2.from_angle(a)*R; var b := Basis(Vector3.UP, -a + PI/2.0) * Basis.from_scale(Vector3(ws*1.04, .95, .95))
			it.append(["wall_straight_gate" if i == 0 else "wall_straight", Transform3D(b, Vector3(p.x, -.02, p.y))])
			put.call(("tower_B_" if i % 2 and size > 2 else "tower_A_")+pal, a + PI/sides, R/cos(PI/sides), .72)
		var ring := ["market_","tavern_","blacksmith_","church_","barracks_","home_A_","home_B_","well_","home_A_","archeryrange_","home_B_","home_A_"]
		var n := mini(ring.size(), 5 + size*2)
		for i in n:
			var a := ga + PI + (i - (n-1)*.5)/(n)*TAU*.86 + PI
			put.call(ring[i]+pal, a, R*(.66 if i % 2 else .56), .82, PI, .15)
		for i in 5 + size: put.call("home_B_"+pal if i % 2 else "home_A_"+pal, ga + .5 + i*TAU/(6.0+size), R + 1.7 + r.randf()*.5, .7, PI, .5)
		put.call("windmill_"+pal, ga + 1.1, R + 2.2, .85, .4)
		if d.fac in ["vale","sun","coll","mara"]: for i in 3: put.call("grain", ga - 1.2 - i*.5, R + 2.3, .8, r.randf())
	elif d.type == "village":
		put.call("tavern_"+pal, ga + 2.4, 1.1, .9, PI); put.call("well_"+pal, 0.0, 0.1, .8)
		for i in 7: put.call(["home_A_","home_B_","home_A_","lumbermill_","home_B_","home_A_","mine_"][i]+pal if i != 6 or f == "korr" else "home_B_"+pal, ga + .7 + i*(TAU-1.4)/6.0, 2.3 + r.randf()*.5, .78, PI, .4)
		put.call("windmill_"+pal, ga + 3.5, 3.6, .95, .3)
		for i in 4: put.call("grain", ga + 1.6 + i*.75, 4.1 + (i%2)*.5, .85, r.randf()*.4)
		for i in 5: put.call(["barrel","crate_A_big","sack","wheelbarrow","resource_lumber"][i], r.randf()*TAU, 1.2 + r.randf(), 1.0, r.randf()*3)
	else:
		for i in 9: put.call(["destroyed","rock_single_E","mountain_A","rock_single_C","destroyed","mountain_B","rock_single_E","rock_single_D","mountain_C"][i], i*TAU/9.0 + .3, 3.2 + r.randf()*.8, [1.0,3.0,.9][i%3], r.randf()*3)
		for i in 8: it.append(["tower_base_red", Transform3D(Basis(Vector3.UP, r.randf()*3).scaled(Vector3(.42, .7 + r.randf()*.7, .42)), Vector3(cos(i*TAU/8)*2.1, -.1, sin(i*TAU/8)*2.1))])
	var mt := Props.realm_mat(f, WorldData.cold(WorldData.region(c)))
	for i in range(0, it.size(), 9): builds.append([root, it.slice(i, i+9), mt])
	if now: _build(999)
	var l := OmniLight3D.new(); l.light_color = Color(1,.62,.3) if d.type != "ruin" else Color(.6,.25,1); l.omni_range = 9 if d.type == "city" else 6.5; l.position.y = 3.0; l.light_energy = 0; root.add_child(l); l.name = "L"
	if f != "hollow":
		var bn := Props.banner(Game.banner if f == "player" else Db.FACTIONS[f].color, 4.2 if d.type == "city" else 2.6, 1.3 if d.type == "city" else .9); var bp := Vector2.from_angle(ga + .35)*radius(t)
		bn.position = Vector3(bp.x, wd.height(c.x+bp.x, c.y+bp.y)-base, bp.y); root.add_child(bn)
	var lb := _label(d.name, 34 if d.type == "city" else 26); lb.position.y = 6.6 if d.type == "city" else 3.8; root.add_child(lb); town_labels[t] = lb; root.set_meta("fac", f)

func _label(txt: String, sz: int) -> Label3D:
	var l := Label3D.new(); l.text = txt; l.font = UI.serif(); l.font_size = sz; l.outline_size = 10; l.outline_modulate = Color(.05,.05,.08,.85); l.modulate = Color(.97,.93,.84)
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED; l.no_depth_test = true; l.fixed_size = true; l.pixel_size = .00075; l.render_priority = 5; l.outline_render_priority = 4; l.shaded = false
	return l

func _token(h: Hero, col: Color, txt: String) -> Node3D:
	var n := Node3D.new(); var a := Actor.new(h); a.scale = Vector3.ONE*.42; a.name = "actor"; n.add_child(a); a.play("Idle")
	var b := Props.banner(col, 1.75, .62); b.position = Vector3(-.36,0,-.25); n.add_child(b); b.name = "banner"
	if txt != "": var l := _label(txt, 24); l.position.y = 2.15; l.name = "label"; n.add_child(l)
	return n

func _marker():
	marker = Node3D.new(); add_child(marker); marker.visible = false
	var t := TorusMesh.new(); t.inner_radius = .42; t.outer_radius = .56; t.rings = 24; t.ring_segments = 6
	var m := MeshInstance3D.new(); m.mesh = t; m.scale.y = .3; m.name = "ring"; var sm := StandardMaterial3D.new(); sm.albedo_color = Color(1,.82,.4); sm.emission_enabled = true; sm.emission = Color(1,.7,.25); sm.emission_energy_multiplier = 1.4; m.material_override = sm; m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; marker.add_child(m)
	trail = MultiMeshInstance3D.new(); var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; var s := CylinderMesh.new(); s.height = .04; s.top_radius = .11; s.bottom_radius = .11; s.radial_segments = 8; mm.mesh = s; mm.instance_count = 420; mm.visible_instance_count = 0
	trail.multimesh = mm; trail.material_override = sm; trail.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(trail)

func _snow():
	snow = CPUParticles3D.new(); snow.amount = 220; snow.lifetime = 5.0; snow.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX; snow.emission_box_extents = Vector3(18,1,14)
	snow.direction = Vector3(.4,-1,.1); snow.spread = 12; snow.gravity = Vector3(.3,-.3,0); snow.initial_velocity_min = 1.6; snow.initial_velocity_max = 2.6; snow.local_coords = false
	var q := QuadMesh.new(); q.size = Vector2(.09,.09); var m := StandardMaterial3D.new(); m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED; m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.albedo_color = Color(1,1,1,.85); m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; q.material = m; snow.mesh = q; snow.emitting = false; add_child(snow)

## Rebuild anything that depends on campaign state.
func refresh():
	first_tokens = true
	if not Game.active: hero_tok.visible = false; return
	hero_tok.visible = true
	_tokens(); first_tokens = false
	hero_tok.get_node("actor").dress(Game.me)
	hero_tok.position = ground(Game.pos)
	for t in town_nodes.keys(): if Game.towns.has(t) and town_nodes[t].get_meta("fac") != Game.towns[t].fac: _town(t)

## Figures for the warbands you could see from here, and for the ones you are looking for.
func _shown(p: Party, slack := 0.0) -> bool:
	if p.pos.distance_to(Game.pos) < Game.sight() + slack: return true
	return (p.tag != "" or p.quest >= 0) and p.pos.distance_to(Vector2(focus.x, focus.z)) < _reach()
func _tokens():
	for p in tokens.keys():
		if not p in Game.parties or not _shown(p, 14.0): tokens[p].queue_free(); tokens.erase(p)
	for p: Party in Game.parties:
		if tokens.has(p) or not _shown(p, 4.0) or p.units.is_empty(): continue
		var top: Hero = p.units[0]
		for u: Hero in p.units: if u.level() > top.level() + 3: top = u
		var n := _token(top, Db.FACTIONS[p.fac].color if p.fac != "bandit" else Color(.18,.15,.14), str(p.units.size())); add_child(n); tokens[p] = n; n.position = ground(p.pos); n.visible = _shown(p)
		if not first_tokens: return   # one at a time while riding
var first_tokens := true; var tick := 0

# ------------------------------------------------------------ orders
func go_to(p: Vector2, town := "", who: Party = null):
	var q := gate(town) if town != "" else p
	if town != "" and Game.pos.distance_to(Db.TOWNS[town].pos) < radius(town) + 1.7: halt(); arrived.emit(town); return
	var again := who != null and chase == who
	path = route(Game.pos, q); target_town = town; chase = who; waiting = false
	if who and path.size() < 2 and Game.pos.distance_to(q) < 3.0: path = PackedVector2Array([Game.pos, q])
	if path.size() < 2: moving = false; Game.say("No way through on foot.", "boot-prints"); return
	path[0] = Game.pos; path.remove_at(0); moving = true; follow = follow or not again; marker.visible = true; marker.position = ground(path[-1]) + Vector3(0,.12,0); _draw_trail()
func halt(): moving = false; waiting = false; path.clear(); marker.visible = false; trail.multimesh.visible_instance_count = 0; chase = null; target_town = ""
func _draw_trail():
	var mm := trail.multimesh; var n := 0; var acc := 0.0; var last := Game.pos
	for q in path:
		acc += last.distance_to(q); last = q
		if acc > 1.1 and n < 420: acc = 0; var g := ground(q); mm.set_instance_transform(n, Transform3D(Basis(), g + Vector3(0,.1,0))); n += 1
	mm.visible_instance_count = n

# ------------------------------------------------------------ frame
func _process(dt: float):
	dt = minf(dt, .1); tick += 1
	if tick % 3 == 0: _stream()
	if tick % 12 == 0 and Game.active: _tokens()
	if not busy and (moving or waiting): _advance(dt*Game.settings.speed)
	var h := Game.hour(); sky.at(h)
	for t in town_nodes: 
		var l: OmniLight3D = town_nodes[t].get_node("L"); l.light_energy = sky.dark*(2.6 if Db.TOWNS[t].type != "ruin" else 3.5) + (1.2 if Db.TOWNS[t].type == "ruin" else 0.0); l.visible = l.light_energy > .02 and l.global_position.distance_to(focus) < 60
	hero_tok.get_node("torch").light_energy = sky.dark*1.6
	hero_tok.get_node("actor").play("Walking_A" if moving and not busy else "Idle", 1.5 if moving else 1.0)
	marker.get_node("ring").scale = Vector3(1,.3,1)*(1.0 + sin(Time.get_ticks_msec()*.005)*.12)
	var hd := focus.distance_to(Vector3(Game.pos.x,0,Game.pos.y))
	for p in tokens:
		var n: Node3D = tokens[p]; var d: float = p.pos.distance_to(Game.pos); var vis: bool = d < Game.sight() or p.tag != "" or p.quest >= 0
		n.visible = vis
		if vis:
			var a: Actor = n.get_node("actor"); var go: bool = (moving or waiting) and not busy and not p.path.is_empty(); a.play("Walking_A" if go else "Idle", 1.3 if go else 1.0)
			var l: Label3D = n.get_node("label"); l.text = str(p.units.size()) if p.tag == "" else "%s  %d" % [p.name, p.units.size()]
			l.modulate = Color(1,.62,.52) if Game.hostile(p.fac) else Color(.85,.95,.85)
			l.visible = dist < 62
	for t in town_labels: town_labels[t].visible = not busy
	snow.position = focus + Vector3(-2,9,0); snow.emitting = WorldData.cold(WorldData.region(Vector2(focus.x, focus.z)))
	if follow and town_view == "": var gp := ground(Game.pos); focus = gp if focus.distance_to(gp) > 90.0 else focus.lerp(gp, 1.0 - exp(-dt*4.0))
	_place_cam(1.0 - exp(-dt*5.0))

var cpitch := .92; var cyaw := YAW; var side := 0.0
func _place_cam(k: float):
	var tp := .92 + (want_dist-30.0)*.0035; var ty := YAW; var td := want_dist; var tf := focus; var ts := 0.0
	if town_view != "":
		var c: Vector2 = Db.TOWNS[town_view].pos; tf = Vector3(c.x, wd.height(c.x,c.y) + 1.4, c.y); td = 21.0 if Db.TOWNS[town_view].type == "city" else 16.0; tp = .50; ts = 1.0
		var g := gate(town_view) - c; ty = atan2(g.x, g.y) + .35 + sin(Time.get_ticks_msec()*.0001)*.16
		cyaw = lerp_angle(cyaw, ty, k*.6); focus = tf if focus.distance_to(tf) > 60.0 else focus.lerp(tf, k*.7)
	else: cyaw = lerp_angle(cyaw, ty, k)
	dist = lerpf(dist, td, k); cpitch = lerpf(cpitch, clampf(tp, .3, 1.2), k); side = lerpf(side, ts, k)
	var dir := Vector3(sin(cyaw)*cos(cpitch), sin(cpitch), cos(cyaw)*cos(cpitch))
	cam.position = focus + dir*dist; cam.look_at(focus)
	cam.h_offset = side*dist*.24     # leave the right of the screen for the town menu
	sky.fog(dist + 45.0, dist + 140.0)
	var hi: bool = Game.settings.quality > 1; sky.attrs.dof_blur_far_enabled = hi; sky.attrs.dof_blur_far_distance = dist*1.35; sky.attrs.dof_blur_far_transition = dist; sky.attrs.dof_blur_amount = .05

func _advance(dt: float):
	var hrs := dt/HOUR_SEC; Game.pass_hours(hrs)
	if moving:
		if chase:
			if not chase in Game.parties: halt()
			else:
				look_ahead -= dt
				if look_ahead <= 0 or path.is_empty(): look_ahead = .4; var c := chase; go_to(c.pos, "", c)
		var step := Game.march_speed()*1.5*hrs*_terrain_k(Game.pos)
		while step > 0 and not path.is_empty():
			var d := Game.pos.distance_to(path[0])
			if d <= step: Game.pos = path[0]; path.remove_at(0); step -= d
			else: _face(hero_tok, path[0] - Game.pos, dt); Game.pos = Game.pos.move_toward(path[0], step); step = 0
		hero_tok.position = ground(Game.pos); Game.ambush_check()
		if randf() < dt*3: _draw_trail()
		Game.me.train("agility", dt*.01); 
		if target_town != "" and Game.pos.distance_to(Db.TOWNS[target_town].pos) < radius(target_town) + 1.3: var t := target_town; halt(); arrived.emit(t); return
		if path.is_empty() and moving and chase == null: halt()
	for p: Party in Game.parties.filter(func(q): return q == chase or q.pos.distance_squared_to(Game.pos) < 3600.0):   # beyond sight the world holds still
		if p in Game.parties: _think(p, dt, hrs)
		if busy: return

func _terrain_k(p: Vector2) -> float: return [.9,1.25,1.0,.74,.62][wd.walk_at(p.x, p.y)]
func _face(n: Node3D, d: Vector2, dt: float):
	if d.length_squared() > .0001: var a: Node3D = n.get_node("actor"); a.rotation.y = lerp_angle(a.rotation.y, atan2(d.x, d.y), minf(1, dt*8))

func _think(p: Party, dt: float, hrs: float):
	var d := p.pos.distance_to(Game.pos)
	p.think -= hrs; p.cool -= hrs
	if d < 1.25 and (chase == p or (p.cool <= 0 and Game.foe(p))):
		p.cool = 5.0; halt(); met.emit(p); return
	if p.mode == "camp": return
	if p.think <= 0:
		p.think = randf_range(.5, 1.0); var mine := Game.army_power(); var his := p.power()
		if p.mode == "hunt":
			if p.cool <= 0: p.path = route(p.pos, Game.pos)
		elif Game.hostile(p.fac) and d < 13 and p.cool <= 0 and _near_town(Game.pos) == "":
			if his > mine*.85: p.path = route(p.pos, Game.pos); p.mode = "chase"
			elif his < mine*.6 and d < 9: p.path = route(p.pos, p.pos + (p.pos - Game.pos).normalized()*12); p.mode = "flee"
		elif p.mode in ["chase","flee"]: p.mode = "roam"; p.path.clear()
		if p.mode == "roam":
			if p.path.is_empty() and randf() < .4:
				var c: Vector2 = Db.TOWNS[p.home].pos if p.home != "" else p.pos
				if p.fac == "hollow": c = p.goal
				p.path = route(p.pos, Game.open_spot(c, 4, 24 if p.home != "" else 16))
			for o: Party in Game.parties:   # patrols hunt outlaws and the dead
				if o != p and p.home != "" and o.fac in ["bandit","hollow"] and o.tag == "" and o.quest < 0 and o.pos.distance_to(p.pos) < 7:
					p.path = route(p.pos, o.pos)
					if o.pos.distance_to(p.pos) < 1.4: _clash(p, o)
					break
	var step := p.speed*1.5*hrs*_terrain_k(p.pos)*(.6 if p.mode == "roam" else .84 if p.mode == "flee" else 1.0)
	var n: Node3D = tokens.get(p)
	while step > 0 and not p.path.is_empty():
		var e := p.pos.distance_to(p.path[0])
		if e <= step: p.pos = p.path[0]; p.path.remove_at(0); step -= e
		else:
			if n: _face(n, p.path[0] - p.pos, dt)
			p.pos = p.pos.move_toward(p.path[0], step); step = 0
	if n: n.position = ground(p.pos)

func _near_town(p: Vector2) -> String:
	for t in Db.TOWNS: if p.distance_to(Db.TOWNS[t].pos) < radius(t) + 1.5 and Db.TOWNS[t].type != "ruin" and not Game.hostile(Game.towns[t].fac): return t
	return ""

func _clash(a: Party, b: Party):
	var pa := a.power()*randf_range(.7,1.3); var pb := b.power()*randf_range(.7,1.3); var win := a if pa > pb else b; var lose := b if win == a else a
	var k := clampf(minf(pa,pb)/maxf(pa,pb)*.6, .05, .6)
	for i in int(win.units.size()*k): if win.units.size() > 3: win.units.pop_back()
	Game.parties.erase(lose)

# ------------------------------------------------------------ touch
func _unhandled_input(e: InputEvent):
	if busy: touches.clear(); return
	if e is InputEventScreenTouch:
		if e.pressed:
			touches[e.index] = e.position; drag = 0.0; press_pos = e.position
			if touches.size() == 2: pinched = true; pinch = _span()
		elif touches.has(e.index):   # a lift whose press landed on a button is not ours
			touches.erase(e.index)
			if touches.is_empty():
				if not pinched and drag < 16.0: _tap(e.position)
				pinched = false
	elif e is InputEventScreenDrag:
		if not touches.has(e.index): return
		touches[e.index] = e.position; drag += e.relative.length()
		if touches.size() == 1 and not pinched and drag > 16.0:
			follow = false; var k := dist*tan(deg_to_rad(cam.fov*.5))*2.0/get_viewport().get_visible_rect().size.y
			var r := Vector3(cos(cyaw),0,-sin(cyaw)); var f := Vector3(sin(cyaw),0,cos(cyaw))
			focus -= r*e.relative.x*k + f*e.relative.y*k*1.25; focus.x = clampf(focus.x,-405,405); focus.z = clampf(focus.z,-405,405); focus.y = lerpf(focus.y, maxf(0, wd.height(focus.x,focus.z)), .3)
		elif touches.size() == 2:
			var s := _span()
			if pinch > 1: zoom(pinch/s)
			pinch = s
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: zoom(.9)
		if e.button_index == MOUSE_BUTTON_WHEEL_DOWN: zoom(1.1)
func _span() -> float: var v := touches.values(); return maxf(1, v[0].distance_to(v[1])) if v.size() > 1 else 1.0
func zoom(k: float): want_dist = clampf(want_dist*k, 13, 82)

func pick(sp: Vector2) -> Vector3:
	var o := cam.project_ray_origin(sp); var d := cam.project_ray_normal(sp); var t := 0.0
	for i in 400:
		var p := o + d*t; var y := maxf(0, wd.height(p.x, p.z))
		if p.y <= y + .02: return p
		t += maxf(.05, (p.y - y)*.45)
	return o + d*t

func _tap(sp: Vector2):
	var bestp: Party = null; var bd := 62.0
	for p in tokens:
		if not tokens[p].visible: continue
		var s := cam.unproject_position(tokens[p].position + Vector3(0,.6,0)).distance_to(sp)
		if s < bd: bd = s; bestp = p
	if bestp: Sfx.ui("tap"); picked_party.emit(bestp); return
	var g := pick(sp); var q := Vector2(g.x, g.z)
	for t in town_nodes:
		var c: Vector2 = Db.TOWNS[t].pos; var lb := cam.unproject_position(town_labels[t].global_position)
		if q.distance_to(c) < radius(t) + 1.0 or lb.distance_to(sp) < 52: Sfx.ui("tap"); go_to(c, t); return
	if wd.height(q.x, q.y) < .05: Game.say("You will need a road, not a boat.", "boot-prints"); return
	Sfx.ui("tap"); go_to(q)
