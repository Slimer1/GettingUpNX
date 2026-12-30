extends Node
## Renders the interface icons from the game's own models. godot --path . tools/bake_ui3d.tscn
var vp := SubViewport.new(); var c := Camera3D.new(); var root: Node3D
func mat(col: Color, metal := 0.0) -> StandardMaterial3D: var m := StandardMaterial3D.new(); m.albedo_color = col; m.metallic = metal; m.roughness = .55; return m
func add(m: Mesh, t: Transform3D, mt = null): var i := MeshInstance3D.new(); i.mesh = m; i.transform = t; root.add_child(i); if mt: i.material_override = mt
func cyl(r0: float, r1: float, h: float, n := 14) -> CylinderMesh: var m := CylinderMesh.new(); m.bottom_radius = r0; m.top_radius = r1; m.height = h; m.radial_segments = n; m.rings = 0; return m
func T(p: Vector3, r := Vector3(), s := 1.0) -> Transform3D: return Transform3D(Basis.from_euler(r)*Basis.from_scale(Vector3.ONE*s), p)
func prop(n: String, t := Transform3D()): add(Db.lib.props[n], t, Props.mat(""))
func item(id: String, t := Transform3D()): add(Look.item_mesh(id), t)
func part(n: String, tint := {}): 
	var p: Dictionary = Db.lib.parts[n]; var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in p.i: st.set_normal(p.n[i]); st.add_vertex(p.v[i])
	add(st.commit(), Transform3D(), tint.m)
func ext(poly: PackedVector2Array, d: float, m: Material, t := Transform3D()): var g := CSGPolygon3D.new(); g.polygon = poly; g.depth = d; g.material = m; g.transform = t; root.add_child(g)
func bounds(n: Node, x: Transform3D, o: Array):
	for k in n.get_children():
		var kt: Transform3D = x * k.transform
		if k is MeshInstance3D: o.append(kt * k.mesh.get_aabb())
		elif k is CSGPolygon3D: o.append(kt * k.get_aabb())
func shoot(n: String, b: Callable, rot := Vector3(-.35,.6,0)):
	if root: root.free()
	root = Node3D.new(); vp.add_child(root); b.call()
	for i in 3: await get_tree().process_frame
	c.basis = Basis.from_euler(rot); var o := []; bounds(root, c.basis.inverse()*Basis(), o); var bb: AABB = o[0]; for a in o: bb = bb.merge(a)
	c.position = c.basis*(bb.get_center() + Vector3(0,0,bb.size.z*.5 + 10)); c.size = maxf(bb.size.x, bb.size.y)*1.04; c.far = 200
	for i in 3: await get_tree().process_frame
	var im := vp.get_texture().get_image(); im.resize(128,128,Image.INTERPOLATE_LANCZOS); im.save_png("res://assets/ui3d/%s.png" % n)
func _ready():
	DirAccess.make_dir_recursive_absolute("res://assets/ui3d")
	vp.size = Vector2i(512,512); vp.transparent_bg = true; vp.own_world_3d = true; vp.msaa_3d = Viewport.MSAA_4X; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS; add_child(vp)
	for x in [[Vector3(-42,-30,0),1.5,Color(1,.95,.85)],[Vector3(-10,140,0),.6,Color(.7,.8,1)]]: var l := DirectionalLight3D.new(); l.rotation_degrees = x[0]; l.light_energy = x[1]; l.light_color = x[2]; vp.add_child(l)
	var we := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0,0,0,0); e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(.8,.82,.9); e.ambient_light_energy = .75; we.environment = e; vp.add_child(we)
	c.projection = Camera3D.PROJECTION_ORTHOGONAL; vp.add_child(c)
	var gold := mat(Color(1,.72,.16)); var gold2 := mat(Color(.93,.55,.08)); var wood := mat(Color(.50,.30,.18)); var paper := mat(Color(.97,.89,.70)); var red := mat(Color(.86,.14,.16)); var steel := mat(Color(.62,.68,.78))
	var coins := func():
		for i in 4: add(cyl(.5,.5,.15), T(Vector3(randf()*.06, i*.17, 0)), gold if i % 2 == 0 else gold2)
		for i in 2: add(cyl(.5,.5,.15), T(Vector3(.75, i*.17, .55)), gold if i else gold2)
	await shoot("two-coins", coins, Vector3(-.5,.4,0)); await shoot("coins", coins, Vector3(-.5,.4,0))
	await shoot("wheat", func():
		var burlap := mat(Color(.86,.66,.40)); add(cyl(.5,.62,.35,9), T(Vector3(0,.17,0)), burlap); add(cyl(.62,.56,.45,9), T(Vector3(0,.57,0)), burlap); add(cyl(.56,.2,.32,9), T(Vector3(0,.95,0)), burlap); add(cyl(.21,.21,.12,9), T(Vector3(0,1.13,0)), red); add(cyl(.2,.36,.24,9), T(Vector3(0,1.3,0)), burlap)
		var ear := SphereMesh.new(); ear.radius = .1; ear.height = .34; ear.radial_segments = 7; ear.rings = 4
		for i in 5: add(ear, T(Vector3((i-2)*.12, .5 + (.14 if i % 2 else 0.0), .62), Vector3(0,0,(2-i)*.35)), gold))
	await shoot("rally-the-troops", func(): item("iron_head"), Vector3(-.15,.5,0))
	var cr := func(): part("Crown", {"m":gold})
	await shoot("laurels", cr, Vector3(-.35,.3,0)); await shoot("crown", cr, Vector3(-.35,.3,0))
	var hp := PackedVector2Array(); for i in 28: var a := i*TAU/28; hp.append(Vector2(16*pow(sin(a),3), 13*cos(a) - 5*cos(2*a) - 2*cos(3*a) - cos(4*a))*.06)
	await shoot("hearts", func(): ext(hp, .5, red), Vector3(-.2,.35,0))
	await shoot("hourglass", func():
		for y in [-.75,.75]: add(cyl(.55,.55,.16,8), T(Vector3(0,y,0)), wood)
		add(cyl(.42,.07,.7,10), T(Vector3(0,-.33,0)), gold); add(cyl(.07,.42,.7,10), T(Vector3(0,.33,0)), mat(Color(.80,.93,1)))
		for i in 3: add(cyl(.06,.06,1.5,6), T(Vector3(cos(i*TAU/3)*.46,0,sin(i*TAU/3)*.46)), wood), Vector3(-.3,.3,0))
	await shoot("castle", func(): prop("castle_blue")); await shoot("market", func(): prop("market_blue")); await shoot("tavern", func(): prop("tavern_blue")); await shoot("church", func(): prop("church_blue")); await shoot("barracks3", func(): prop("barracks_blue"))
	await shoot("scroll-unfurled", func():
		add(cyl(.17,.17,1.5,10), T(Vector3(0,.8,0), Vector3(0,0,PI/2)), paper); add(cyl(.17,.17,1.5,10), T(Vector3(0,-.8,0), Vector3(0,0,PI/2)), paper)
		var bx := BoxMesh.new(); bx.size = Vector3(1.3,1.6,.08); add(bx, T(Vector3()), paper)
		for i in 4: var ln := BoxMesh.new(); ln.size = Vector3(.9 if i < 3 else .5,.09,.04); add(ln, T(Vector3(0 if i < 3 else -.2,.42-i*.27,.06)), wood)
		for y in [-.8,.8]: for x in [-.85,.85]: add(cyl(.10,.10,.2,8), T(Vector3(x,y,0), Vector3(0,0,PI/2)), wood), Vector3(-.15,.3,.12))
	await shoot("crossed-swords", func(): item("steelsword", T(Vector3(), Vector3(0,0,.75))); item("steelsword", T(Vector3(0,0,.2), Vector3(0,0,-.75))), Vector3())
	await shoot("campfire", func():
		for i in 4: add(cyl(.12,.12,1.3,7), T(Vector3(0,.12,0), Vector3(PI/2,i*PI/4,0)), wood)
		add(cyl(.42,0,1.2,7), T(Vector3(0,.8,0)), mat(Color(1,.42,.08))); add(cyl(.26,0,.8,7), T(Vector3(.1,.6,.25)), mat(Color(1,.80,.20))))
	var gear := PackedVector2Array(); for i in 32: var a := i*TAU/32; gear.append(Vector2(cos(a),sin(a))*(1.0 if i % 4 < 2 else .74))
	await shoot("cog", func(): ext(gear, .34, steel); add(cyl(.34,.34,.5,12), T(Vector3(0,0,-.17), Vector3(PI/2,0,0)), mat(Color(.25,.28,.35))), Vector3(-.25,.35,0))
	await shoot("position-marker", func(): add(cyl(0,.45,1.0,10), T(Vector3(0,.5,0)), red); var s := SphereMesh.new(); s.radius = .47; s.height = .94; s.radial_segments = 12; s.rings = 6; add(s, T(Vector3(0,1.05,0)), red); var s2 := SphereMesh.new(); s2.radius = .2; s2.height = .4; s2.radial_segments = 10; s2.rings = 5; add(s2, T(Vector3(0,1.12,.36)), paper), Vector3(-.1,0,0))
	await shoot("medical-pack", func():
		add(cyl(.42,.42,.8,8), T(Vector3(0,.4,0)), red); add(cyl(.42,.16,.25,8), T(Vector3(0,.92,0)), red); add(cyl(.16,.16,.3,8), T(Vector3(0,1.15,0)), paper); add(cyl(.2,.2,.14,8), T(Vector3(0,1.36,0)), wood))
	await shoot("map", func():
		for i in 3: var bx := BoxMesh.new(); bx.size = Vector3(.62,1.3,.06); add(bx, T(Vector3((i-1)*.58,0,0), Vector3(0,(-.42 if i % 2 else .42),0)), paper if i != 1 else mat(Color(.88,.78,.56)))
		for r in [-.7,.7]: var x := BoxMesh.new(); x.size = Vector3(.11,.42,.05); add(x, T(Vector3(.58,.22,.10), Vector3(0,.42,r)), red)
		for i in 4: var q := BoxMesh.new(); q.size = Vector3(.13,.06,.05); add(q, T(Vector3(-.72+i*.27,-.32+i*.09,.12), Vector3(0,.2,.4)), wood), Vector3(-.2,.15,0))
	await shoot("beer-stein", func(): prop("barrel"))
	await shoot("knob", func(): add(cyl(.5,.5,.2,8), T(Vector3(), Vector3(PI/2,0,0)), gold), Vector3(0,0,0))
	var k := Image.load_from_file("res://assets/ui3d/knob.png"); k.resize(40,40,Image.INTERPOLATE_LANCZOS); k.save_png("res://assets/ui3d/knob.png")
	get_tree().quit()
