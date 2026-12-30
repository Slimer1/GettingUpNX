extends Node3D
# Fair Copy on Godot. The game itself, its rules, rooms, puzzles and words, runs from data/game.js inside a JavaScript engine (addon/), and says what
# there is to see. This is everything about how it looks, sounds and is touched.
const SUN := 1 << 19
const ANN := 1 << 18
var js: Object
var nodes := {}
var tops := {}
var mats := {}
var kinds: PackedFloat32Array
var canvases := {}
var pictures := {}
var painting := []
var icons := {}
var noise: Texture2D
var store := {}
var cam := Camera3D.new()
var sun := DirectionalLight3D.new()
var env := Environment.new()
var sky := ShaderMaterial.new()
var lawn := Node3D.new()
var grassm := ShaderMaterial.new()
var zone := "title"
var day := Looks.DAYS[0]
var fill := Vector3(.27, .33, .42)
var ui: Ui
var page := Load.new()
var t := 0.0
var slow := 0.0
var quality := 1.0
var px := 1.0
var voices: Array[AudioStreamPlayer] = []
var wind := AudioStreamPlayer.new()
var vol := .7
var last_step := 0
var shaders := {}
var test: Node = null
var room := ""
var mouse_down := false

func _ready() -> void:
	get_tree().quit_on_go_back = false
	var ni: Image = load("res://noise.png").get_image()
	ni.generate_mipmaps()
	noise = ImageTexture.create_from_image(ni)
	if FileAccess.file_exists("user://save.json"):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("user://save.json"))
		if d is Dictionary:
			store = d
	add_child(cam)
	cam.near = .06
	cam.far = 900
	cam.rotation_order = EULER_ORDER_YXZ
	light()
	sounds()
	grass()
	ui = Ui.new()
	ui.main = self
	add_child(ui)
	page.main = self
	add_child(page)
	measure()
	get_window().size_changed.connect(measure)
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--test=") and ResourceLoader.exists("res://test/drive.gd"):
			test = load("res://test/drive.gd").new()
			test.main = self
			test.path = a.substr(7)
	page.start("boot")
	for i in 3: # so there's something to look at from the first moment
		await get_tree().process_frame
	js = ClassDB.instantiate("Js")
	if js == null or not js.start(FileAccess.get_file_as_string("res://data/game.js"), host):
		get_viewport().disable_3d = false
		page.hush()
		ui.fatal("The game couldn’t start on this phone.")
		return
	var v := get_viewport().get_visible_rect().size
	js.run("resize", [v.x, v.y])
	if test:
		add_child(test)

func measure() -> void:
	var w := DisplayServer.window_get_size()
	var lie := Vector2i(430, 860) if w.y > w.x else Vector2i(860, 430) # held upright, or on its side
	if get_window().content_scale_size != lie:
		get_window().content_scale_size = lie
	px = mini(w.x, w.y) / 900.0 * quality
	ui.turn()
	page.fit()
	for m in mats.values():
		m.line.set_shader_parameter("px", px * (.8 if m.day else 1.0))
	if js:
		var v := get_viewport().get_visible_rect().size
		js.run("resize", [v.x, v.y])

func shader(name: String, ports: bool) -> Shader:
	var k := name + str(ports)
	if not shaders.has(k):
		var s: Shader = load("res://shaders/%s.gdshader" % name)
		if ports:
			var q := Shader.new()
			q.code = s.code.replace("//VARIANT", "#define PORTS").replace("\"ports.gdshaderinc\"", "\"res://shaders/ports.gdshaderinc\"")
			s = q
		shaders[k] = s
	return shaders[k]

# ---- what the game says
func host(name: String, a: Array) -> Variant:
	match name:
		"get":
			return store.get(a[0])
		"set":
			store[a[0]] = a[1]
			keep()
		"del":
			store.erase(a[0])
			keep()
		"touch":
			return true
		"busy":
			page.step()
		"loading":
			page.start(a[0])
		"loaded":
			page.finish()
		"clip":
			DisplayServer.clipboard_set(a[0])
		"log":
			print(a[0])
		"kinds":
			kinds = a[0]
		"scene":
			var n := Node3D.new()
			add_child(n)
			nodes[int(a[0])] = n
		"node":
			var n := Node3D.new()
			nodes[int(a[1])].add_child(n)
			nodes[int(a[0])] = n
			var q: Node = nodes[int(a[1])]
			while q and q != self: # so that when it goes, everything on it goes
				if q.has_meta("tag"):
					q.set_meta("kids", q.get_meta("kids", []) + [int(a[0])])
				q = q.get_parent()
			if a[2] != "":
				n.set_meta("tag", a[2])
				tops[int(a[0])] = n
		"free":
			var n: Node3D = nodes.get(int(a[0]))
			if n:
				forget(n, int(a[0]))
		"mesh", "line", "shade", "pic":
			solid(name, a)
		"move":
			var f: PackedFloat32Array = a[0]
			for i in range(0, f.size(), 11):
				var n: Node3D = nodes.get(int(f[i]))
				if n:
					n.transform = Transform3D(Basis(Quaternion(f[i + 4], f[i + 5], f[i + 6], f[i + 7]).normalized()) * Basis.from_scale(Vector3(f[i + 8], f[i + 9], f[i + 10])), Vector3(f[i + 1], f[i + 2], f[i + 3]))
		"show":
			var f: PackedInt32Array = a[0]
			for i in range(0, f.size(), 2):
				var n: Node3D = nodes.get(f[i])
				if n:
					n.visible = f[i + 1] == 1
		"mat":
			tune(mat(int(a[0])), a[1])
		"unmat":
			mats.erase(int(a[0]))
		"room":
			var m := mat(int(a[0]))
			m.meta = JSON.parse_string(a[1])
			look(m)
		"ports":
			openings(mat(int(a[0])), a[1])
		"cam":
			cam.position = Vector3(a[0], a[1], a[2])
			cam.quaternion = Quaternion(a[3], a[4], a[5], a[6])
			cam.fov = a[7]
		"zone":
			enter(a[0], int(a[1]))
		"canvas":
			canvases[int(a[0])] = a[3]
		"ui":
			ui.show_part(a[0], JSON.parse_string(a[1]))
		"stick":
			ui.stick(Vector2(a[0], a[1]), Vector2(a[2], a[3]))
		"icon":
			icon_start(a[0])
		"iconmesh", "iconline":
			icon_part(name, a)
		"sound":
			sound(a[0], a[1])
		"volume":
			vol = a[0]
			AudioServer.set_bus_volume_db(0, linear_to_db(maxf(.0001, vol * 1.2)))
		"air":
			create_tween().tween_property(wind, "volume_db", linear_to_db(.03 + a[0] * .3), 1.2)
	return null

func keep() -> void: # written to one side and then swapped in, so a phone that dies halfway still has the old one
	var f := FileAccess.open("user://save.new", FileAccess.WRITE)
	if not f:
		return
	f.store_string(JSON.stringify(store))
	f.close()
	DirAccess.rename_absolute("user://save.new", "user://save.json")
func forget(n: Node3D, id: int) -> void:
	nodes.erase(id)
	tops.erase(id)
	for k in n.get_meta("kids", []):
		nodes.erase(k)
	n.queue_free()

func mat(id: int) -> Dictionary:
	if mats.has(id):
		return mats[id]
	var m := {"id": id, "all": [], "pics": [], "day": false, "v": PackedFloat32Array(), "meta": null, "fx": null, "top": null, "tag": "", "layer": SUN, "amb": Vector3.ONE * .3}
	for k in ["ink", "line", "shade"]:
		var s := ShaderMaterial.new()
		s.shader = shader(k, false)
		m[k] = s
		m.all.append(s)
	m.ink.set_shader_parameter("noise_tex", noise)
	m.line.render_priority = 2
	m.line.set_shader_parameter("px", px)
	m.shade.render_priority = 1
	mats[id] = m
	return m

func solid(name: String, a: Array) -> void:
	var n: Node3D = nodes[int(a[0])]
	var m := mat(int(a[1]))
	var mi := MeshInstance3D.new()
	n.add_child(mi)
	if not m.top:
		adopt(m, n)
	mi.layers = m.layer
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	var am := ArrayMesh.new()
	match name:
		"mesh":
			if a[2].size() == 0:
				return
			var q: Array = js.pack(a[2], a[3], a[4], a[5], kinds)
			arr[Mesh.ARRAY_VERTEX] = js.v3(a[2])
			arr[Mesh.ARRAY_CUSTOM0] = q[0]
			arr[Mesh.ARRAY_CUSTOM1] = q[1]
			am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_RGBA8_SNORM << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT))
			mi.material_override = m.ink
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
		"line":
			var q: Array = js.lines(a[2], a[3], a[4], a[5], .3)
			if q[0].is_empty():
				return
			arr[Mesh.ARRAY_VERTEX] = q[0]
			arr[Mesh.ARRAY_CUSTOM0] = q[1]
			arr[Mesh.ARRAY_COLOR] = q[2]
			arr[Mesh.ARRAY_INDEX] = q[3]
			am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			mi.material_override = m.line
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		"shade":
			if a[2].size() == 0:
				return
			arr[Mesh.ARRAY_VERTEX] = js.v3(a[2])
			arr[Mesh.ARRAY_CUSTOM0] = a[3]
			am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_R_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			mi.material_override = m.shade
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		"pic":
			var q := QuadMesh.new()
			q.size = Vector2(a[3], a[4])
			mi.mesh = q
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var s := ShaderMaterial.new()
			s.shader = shader("pic", m.get("ported", false))
			s.set_shader_parameter("glow", a[5])
			s.set_shader_parameter("amb", m.amb)
			mi.material_override = s
			m.pics.append(s)
			m.all.append(s)
			if m.v.size():
				s.set_shader_parameter("reveal", m.v[0])
				s.set_shader_parameter("origin", Vector3(m.v[1], m.v[2], m.v[3]))
			hang(int(a[2]), s)
			return
	mi.mesh = am

func adopt(m: Dictionary, n: Node3D) -> void: # which part of the house this belongs to, and so which lights reach it
	var q := n
	while q and not q.has_meta("tag"):
		q = q.get_parent() as Node3D
	if not q:
		return
	m.top = q
	m.tag = q.get_meta("tag")
	var l := layer_of(m.tag)
	m.layer = l
	if m.meta:
		look(m)
	elif m.tag in ["deep"] and not m.fx:
		m.fx = OmniLight3D.new()
func bit(c: int, r: int) -> int:
	return 1 << (posmod(c, 3) + posmod(r % 20, 3) * 3 + (9 if r >= 20 else 0))
func layer_of(tag: String) -> int:
	var p := tag.split(":")
	match p[0]:
		"room":
			var c := p[1].split(",")
			return bit(int(c[0]), int(c[1]))
		"ann":
			return ANN
		"pass":
			var c := p[1].split(",")
			var d := int(c[2])
			return bit(int(c[0]), int(c[1])) | bit(int(c[0]) + (1 if d == 1 else 0), int(c[1]) + (1 if d == 0 else 0))
		"deep":
			return ANN
		"lodge":
			return ANN | SUN
	return SUN

func look(m: Dictionary) -> void: # paper, floor, light and air for a room
	if not m.top or not m.v.size() or (m.fx and is_instance_valid(m.fx)):
		return
	var q: Dictionary = m.meta
	var L: Array = Looks.R.get(q.id, [0, 1.0, "", 0, 0, 0, "", "motes"])
	var sunny: bool = q.open or q.has("lodge")
	for o in q.outs:
		if o[0] in ["window", "glass", "glassexit", "arch", "field"]:
			sunny = true
	if sunny:
		m.layer |= SUN
	relayer(m.top, m.layer)
	var k: ShaderMaterial = m.ink
	k.set_shader_parameter("motif", L[0])
	k.set_shader_parameter("msize", L[1])
	if L[2] != "":
		var c := Color.html(L[2]).srgb_to_linear()
		k.set_shader_parameter("second", Vector3(c.r, c.g, c.b))
	k.set_shader_parameter("frieze", L[3])
	k.set_shader_parameter("tiles", L[4])
	k.set_shader_parameter("gloss", L[5])
	k.set_shader_parameter("seed", float(hash(q.id) % 97) * .137)
	if q.floor in ["grass", "dirt", "mown", "gravel", "flag", "brick"] or q.open:
		k.set_shader_parameter("tiles", 0)
	var f := Fx.new()
	m.top.add_child(f)
	m.fx = f
	f.dress(q, Color(m.v[15], m.v[16], m.v[17]), m.v[13] - q.pos[1], m.layer & ~SUN if not q.open else m.layer, noise)
	tune(m, m.v)
	f.here(near(m))
func relayer(n: Node, l: int) -> void:
	if n is VisualInstance3D and not n is Light3D:
		n.layers = l
	for c in n.get_children():
		relayer(c, l)

func tune(m: Dictionary, v: PackedFloat32Array) -> void: # reveal origin3 on dir ao h pat acc3 lamp3 lampcol3
	var first: bool = m.v.is_empty()
	m.v = v
	m.day = v[5] > .5
	var on := v[4]
	var rv := v[0]
	var warm := Color(v[15], v[16], v[17])
	m.amb = fill if m.day else (Vector3(.15, .135, .13) + Vector3(warm.r, warm.g, warm.b) * .085) * (.18 + .82 * minf(1, on)) + fill * minf(.6, v[5] * 1.5)
	if m.meta and m.meta.open:
		m.amb = fill * 1.05
	for s in m.all:
		s.set_shader_parameter("reveal", rv)
		s.set_shader_parameter("origin", Vector3(v[1], v[2], v[3]))
	for s in m.pics:
		s.set_shader_parameter("amb", m.amb)
	if m.tag == "grounds":
		grassm.set_shader_parameter("reveal", rv)
		grassm.set_shader_parameter("origin", Vector3(v[1], v[2], v[3]))
	m.ink.set_shader_parameter("amb", m.amb)
	m.ink.set_shader_parameter("day", 1.0 if m.day and v[6] < .5 else 0.0)
	m.ink.set_shader_parameter("ao", v[6])
	m.ink.set_shader_parameter("room_h", v[7])
	m.ink.set_shader_parameter("acc", Vector3(v[9], v[10], v[11]))
	if not m.meta:
		m.ink.set_shader_parameter("motif", int(v[8]))
	m.line.set_shader_parameter("px", px * (.8 if m.day else 1.0))
	if first and m.meta:
		look(m)
	if m.fx is Fx and m.fx.lamp:
		m.fx.lamp.light_energy = m.fx.power * on * clampf(rv * 1.3 - .1, .25, 1.0)
		m.fx.lamp.visible = on > .1 # the lamp comes up as the room is drawn
	elif m.fx is OmniLight3D and not m.fx.get_parent() and m.top:
		var l := Fx.omni(Color(1, .86, .62), 3.4, 12, ANN)
		l.position = Vector3(0, 2.6, 0)
		m.top.add_child(l)
		m.fx = l

func openings(m: Dictionary, p: Array) -> void:
	var on := not p.is_empty()
	if on != m.get("ported", false):
		m.ported = on
		m.ink.shader = shader("ink", on)
		m.line.shader = shader("line", on)
		m.shade.shader = shader("shade", on)
		for s in m.pics:
			s.shader = shader("pic", on)
	if on:
		var a := [Vector4.ZERO, Vector4.ZERO, Vector4.ZERO]
		var b := a.duplicate()
		for i in mini(3, p.size()):
			a[i] = Vector4(p[i][1], p[i][2], p[i][3], 0)
			b[i] = Vector4(p[i][4], p[i][5], 0, p[i][0])
		for s in m.all:
			s.set_shader_parameter("port_p", a)
			s.set_shader_parameter("port_d", b)

func near(m: Dictionary) -> bool:
	if zone == "out":
		return m.meta.open or m.meta.has("lodge")
	if zone.begins_with("room:"):
		var c := zone.substr(5).split(",")
		return absi(int(c[0]) - int(m.meta.get("c", 99))) + absi(int(c[1]) % 20 - int(m.meta.get("r", 99)) % 20) <= 1
	return zone == "lodge" and m.meta.has("lodge")
func enter(z: String, d: int) -> void:
	zone = z
	var w: Array = Looks.DAYS[(d - 1) % Looks.DAYS.size()]
	if w != day or fill == Vector3.ZERO:
		day = w
		weather()
	var out := z in ["title", "out", "pen", "turret", "road"]
	room = z.substr(5) if z.begins_with("room:") else ""
	var open := false
	for m in mats.values():
		if m.fx is Fx and is_instance_valid(m.fx):
			m.fx.here(near(m))
			if m.meta and m.tag == z and m.meta.open:
				open = true
	lawn.visible = z != "deep" and z != "road"
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY if out or open else Environment.REFLECTION_SOURCE_DISABLED
	create_tween().tween_property(env, "tonemap_exposure", .94 if out or open else 1.14, .5)
	env.fog_density = .0016 if z != "road" else .006

# ---- light and sky
func light() -> void:
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 70
	sun.shadow_bias = .06
	sun.shadow_normal_bias = 1.6
	sun.light_cull_mask = SUN
	add_child(sun)
	var s := Sky.new()
	sky.shader = load("res://shaders/sky.gdshader")
	sky.set_shader_parameter("noise_tex", noise)
	s.sky_material = sky
	s.radiance_size = Sky.RADIANCE_SIZE_128
	s.process_mode = Sky.PROCESS_MODE_QUALITY
	env.background_mode = Environment.BG_SKY
	env.sky = s
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.BLACK
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_white = 5.0
	env.glow_enabled = true
	env.glow_intensity = .55
	env.glow_bloom = .05
	env.glow_hdr_threshold = 1.05
	env.fog_enabled = true
	env.fog_density = .0016
	env.fog_sky_affect = 0
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.12
	env.adjustment_contrast = 1.04
	var w := WorldEnvironment.new()
	w.environment = env
	add_child(w)
	weather()
func weather() -> void: # a different sky each morning
	for i in 5:
		var c := Color.html(day[i])
		sky.set_shader_parameter(["low", "high", "lit", "dim", "sunc"][i], Vector3(c.r, c.g, c.b))
	sky.set_shader_parameter("cover", day[5])
	sun.rotation = Vector3(day[6], day[7], 0)
	sun.light_color = Color.html(day[4]).lerp(Color.WHITE, .25)
	sun.light_energy = day[8]
	fill = day[9]
	env.fog_light_color = Color.html(day[10])
	grassm.set_shader_parameter("amb", fill)
	for m in mats.values():
		if m.v.size() and (m.day or m.meta):
			tune(m, m.v)

func grass() -> void: # tufts over the lawns, in squares so that only the near ones are drawn
	add_child(lawn)
	var f := FileAccess.get_file_as_bytes("res://data/lawn.bin").to_float32_array()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 5:
		var a := i * 1.256
		var b := Vector3(cos(a), 0, sin(a))
		var s := Vector3(-b.z, 0, b.x) * .016
		var h := .13 + .045 * (i % 3)
		for q in [[b * .05 - s, 0], [b * .05 + s, 0], [b * .13 + Vector3(0, h, 0), 1]]:
			st.set_uv(Vector2(0, q[1]))
			st.add_vertex(q[0])
	var mesh := st.commit()
	st.clear()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 6:
		var a := i * 1.047
		var b := Vector3(cos(a), 0, sin(a)) * .035
		var c := Vector3(cos(a + 1.047), 0, sin(a + 1.047)) * .035
		for q in [[Vector3(0, .17, 0), 1.4], [b + Vector3(0, .19, 0), 1.4], [c + Vector3(0, .19, 0), 1.4]]:
			st.set_uv(Vector2(0, q[1]))
			st.add_vertex(q[0])
	var bloom := st.commit()
	grassm.shader = load("res://shaders/grass.gdshader")
	grassm.set_shader_parameter("amb", fill)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var cells := {}
	var buds := {}
	for i in range(0, f.size(), 3):
		var k := Vector2i(int(f[i]) / 20, int(f[i + 1]) / 20)
		if not cells.has(k):
			cells[k] = []
			buds[k] = []
		for j in 3:
			cells[k].append(Vector3(f[i] / 2 - 80 + rng.randf_range(-.25, .25), f[i + 2] - .02, f[i + 1] / 2 - 120 + rng.randf_range(-.25, .25)))
		if rng.randf() < .035 + .12 * maxf(0, sin(f[i] * .09) * sin(f[i + 1] * .07)):
			buds[k].append(cells[k][-1])
	for set_ in [[cells, mesh, 0], [buds, bloom, 1]]:
		for at in set_[0].values():
			if not at.is_empty():
				sow(set_, at, rng)
func sow(set_: Array, at: Array, rng: RandomNumberGenerator) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = set_[1]
	mm.instance_count = at.size()
	var mid: Vector3 = at[at.size() / 2]
	for i in at.size():
		var s := rng.randf_range(.7, 1.35)
		mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, rng.randf() * 6.28).scaled(Vector3(s, s, s)), at[i] - mid))
		mm.set_instance_custom_data(i, Color(.13, .25, .045).lerp(Color(.30, .36, .08), rng.randf()) if set_[2] == 0 else [Color(.85, .82, .7), Color(.8, .6, .1), Color(.5, .3, .65), Color(.8, .3, .35)][rng.randi() % 4])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.position = mid
	mi.material_override = grassm
	mi.layers = SUN
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 42
	lawn.add_child(mi)

# ---- pictures: drawn once off to one side, then hung
func hang(id: int, s: ShaderMaterial) -> void:
	if pictures.has(id):
		s.set_shader_parameter("tex", pictures[id][0])
		if pictures[id][1]:
			pictures[id][1].append(s)
			return
	var d: Array = JSON.parse_string(canvases[id])
	var v := SubViewport.new()
	var k := minf(1.0, 640.0 / maxf(d[0], d[1]))
	v.size = Vector2i(maxi(8, int(d[0] * k)), maxi(8, int(d[1] * k)))
	v.transparent_bg = true
	v.disable_3d = true
	v.msaa_2d = Viewport.MSAA_4X
	v.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(v)
	var p := Paint.new()
	p.size = v.size
	v.add_child(p)
	p.put(d)
	pictures[id] = [v.get_texture(), [s]]
	s.set_shader_parameter("tex", v.get_texture())
	painting.append([id, v, 0])
func paint_some() -> void:
	if DisplayServer.get_name() == "headless":
		painting.clear()
		return
	var busy := 0
	for q in painting.duplicate():
		if busy > 2:
			break
		busy += 1
		if q[2] == 0:
			q[1].render_target_update_mode = SubViewport.UPDATE_ONCE
			q[2] = 1
			continue
		q[2] += 1
		if q[2] < 4:
			continue
		var im: Image = q[1].get_texture().get_image()
		painting.erase(q)
		if im == null or im.is_empty():
			continue
		im.generate_mipmaps()
		var tx := ImageTexture.create_from_image(im)
		for s in pictures[q[0]][1]:
			s.set_shader_parameter("tex", tx)
		pictures[q[0]] = [tx, null]
		q[1].queue_free()
func icon_start(k: String) -> void:
	var v := SubViewport.new()
	v.own_world_3d = true
	v.size = Vector2i(160, 160)
	v.transparent_bg = true
	v.msaa_3d = Viewport.MSAA_4X
	v.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(v)
	var l := DirectionalLight3D.new()
	l.rotation = Vector3(-.8, .6, 0)
	l.light_energy = 1.5
	v.add_child(l)
	var c := Camera3D.new()
	c.fov = 24
	c.near = .05
	v.add_child(c)
	icons[k] = [v, c, AABB()]
	v.set_deferred("render_target_update_mode", SubViewport.UPDATE_ONCE) # again when it's all there: a loading page drawn meanwhile would have caught it half made
func icon_part(name: String, a: Array) -> void:
	var I: Array = icons[a[0]]
	var m := mat(-1)
	if not m.has("icon"):
		m.icon = 1
		m.ink.set_shader_parameter("ao", 0.0)
		m.ink.set_shader_parameter("amb", Vector3.ONE * .42)
		m.line.set_shader_parameter("px", .9)
	var keepn = nodes.get(-5)
	var h := Node3D.new()
	I[0].add_child(h)
	nodes[-5] = h
	m.top = h
	solid("mesh" if name == "iconmesh" else "line", [-5, -1] + a.slice(1))
	nodes[-5] = keepn
	relayer(h, 1)
	if name != "iconmesh":
		return
	var b := AABB()
	for c in h.get_children():
		b = c.mesh.get_aabb()
	I[2] = b if I[2].size == Vector3.ZERO else I[2].merge(b)
	b = I[2]
	var r := b.size.length() / 2
	var c := b.get_center()
	var flat := b.end.y < .3
	I[1].position = c + Vector3(r * .9, r * (4.4 if flat else 1.7), r * (2.6 if flat else 4.6))
	I[1].look_at_from_position(I[1].position, c)
func icon(src: String) -> Texture2D:
	var k := src.trim_prefix("icon:")
	return icons[k][0].get_texture() if icons.has(k) else null

# ---- sound
func sounds() -> void:
	for i in 12:
		var p := AudioStreamPlayer.new()
		add_child(p)
		voices.append(p)
	var d := PackedByteArray()
	d.resize(16000 * 6 * 2)
	var l := 0.0
	var m := 0.0
	for i in 96000:
		l = l * .985 + (randf() * 2 - 1) * .03
		m = m * .9 + l * .1
		var e := minf(1, minf(i, 96000 - i) / 8000.0)
		d.encode_s16(i * 2, int(clampf(m * (.7 + .3 * sin(i / 96000.0 * TAU * 2)) * lerpf(.7, 1.0, e), -1, 1) * 30000))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = 16000
	w.data = d
	w.loop_mode = AudioStreamWAV.LOOP_FORWARD
	w.loop_end = 96000
	wind.stream = w
	wind.volume_db = -30
	add_child(wind)
func sound(n: String, a: float) -> void:
	if n == "start":
		if not wind.playing:
			wind.play()
	if n == "start":
		return
	if n == "step":
		last_step = (last_step + 1 + randi() % 2) % 4
		n = ("grass%d" if a > 0 else "step%d") % last_step
	var s: AudioStream = load("res://sound/%s.wav" % n) if ResourceLoader.exists("res://sound/%s.wav" % n) else null
	if not s:
		return
	for p in voices:
		if not p.playing:
			p.stream = s
			p.pitch_scale = randf_range(.95, 1.05) if n[-1].is_valid_int() else 1.0
			p.play()
			return

# ---- every frame, and every touch
func _process(dt: float) -> void:
	if not js:
		return
	t += dt
	js.run("tick", [])
	if not painting.is_empty():
		paint_some()
	var p := cam.position
	for m in mats.values():
		if m.fx is Fx and is_instance_valid(m.fx):
			m.fx.burn(t) if not m.fx.fires.is_empty() else null
			if m.fx.lamp:
				m.fx.lamp.shadow_enabled = m.fx.global_position.distance_to(p) < 13.0 and m.meta.id != "kilnroom" # (the kiln stands right under its lamp)
	if not test and t > 6: # on a slower phone, draw it a little softer rather than let it stutter
		slow = maxf(0, slow + (dt if dt > 1 / 38.0 and dt < .3 else -dt * .5))
		if slow > 2 and quality > .55:
			slow = 0
			quality -= .12
			get_viewport().scaling_3d_scale = quality
			measure()
func _unhandled_input(e: InputEvent) -> void:
	if not js:
		return
	if e is InputEventScreenTouch:
		js.run("touch", ["down" if e.pressed else "up", e.index, e.position.x, e.position.y])
	elif e is InputEventScreenDrag:
		js.run("touch", ["move", e.index, e.position.x, e.position.y])
	elif e is InputEventKey:
		var k := OS.get_keycode_string(e.physical_keycode)
		var c: String = {"Space": "Space", "Escape": "Escape", "Enter": "Enter", "Up": "ArrowUp", "Down": "ArrowDown", "Left": "ArrowLeft", "Right": "ArrowRight", "Shift": "ShiftLeft", "Tab": "Tab"}.get(k, "Key" + k if k.length() == 1 and not k.is_valid_int() else "Digit" + k)
		js.run("keyDown", [c, e.echo]) if e.pressed else js.run("keyUp", [c])
func _notification(w: int) -> void:
	if w == NOTIFICATION_WM_GO_BACK_REQUEST and js:
		js.run("keyDown", ["Escape", false])
		js.run("keyUp", ["Escape"])
	if w == NOTIFICATION_APPLICATION_PAUSED:
		for i in 10:
			if js:
				js.run("touch", ["up", i, 0, 0])
