extends Node3D
# Fair Copy on Godot. The house is read from data/, which tools/bake.mjs writes from the browser game.
const PITCH := 11.0; const FL := 7.0; const UP := 20
var info: Dictionary; var views: Array[Node3D] = []; var lamps := {}; var solids := []; var ramps := []; var land: PackedFloat32Array
var zone := "3,0"; var p := Vector3(0, 0, 2.6); var yaw := 0.0; var pitch := -0.02; var vel := Vector2.ZERO; var stride := 0.0; var t := 0.0
var cam := Camera3D.new(); var sun := DirectionalLight3D.new(); var env := Environment.new(); var noise: Texture2D
var move_id := -1; var move_from := Vector2.ZERO; var stick := Vector2.ZERO; var look_id := -1
var title := Label.new(); var fps := Label.new(); var pad := Control.new(); var shots := []; var inks: Array[ShaderMaterial] = []; var slow := 0.0; var quality := 1.0; var thumbs := false;

func _ready() -> void:
	var t0 := Time.get_ticks_msec(); var ni: Image = load("res://noise.png").get_image(); ni.generate_mipmaps(); noise = ImageTexture.create_from_image(ni); info = JSON.parse_string(FileAccess.get_file_as_string("res://data/house.json")); var f := FileAccess.open("res://data/house.bin", FileAccess.READ)
	for v in info.views: views.append(build(v, f))
	f.seek(info.land.at); land = f.get_buffer(int(info.land.nx * info.land.nz) * 4).to_float32_array(); grass(f); light(); hud()
	enter(zone); p.y = floor_at(p.x, p.z, 0); print("ready in ", Time.get_ticks_msec() - t0, " ms")
	for a in OS.get_cmdline_user_args(): if a.begins_with("--shots="): shots = JSON.parse_string(FileAccess.get_file_as_string(a.substr(8))); take()

func xf(m: Array) -> Transform3D: return Transform3D(Vector3(m[0], m[1], m[2]), Vector3(m[4], m[5], m[6]), Vector3(m[8], m[9], m[10]), Vector3(m[12], m[13], m[14]))
func buf(f: FileAccess, at: float, n: int) -> PackedByteArray: f.seek(int(at)); return f.get_buffer(n)

func v3(f: FileAccess, at: float, n: int) -> PackedVector3Array: # the engine's own way of writing one down, so nothing has to be copied point by point
	var h := PackedByteArray(); h.resize(8); h.encode_u32(0, TYPE_PACKED_VECTOR3_ARRAY); h.encode_u32(4, n); h.append_array(buf(f, at, n * 12)); return bytes_to_var(h)

func build(v: Dictionary, f: FileAccess) -> Node3D:
	var o := Node3D.new(); add_child(o); var mat := ShaderMaterial.new(); mat.shader = preload("res://ink.gdshader"); mat.set_shader_parameter("noise_tex", noise); var amb := Vector3(.27, .33, .42) if v.day else Vector3(.24, .22, .22)
	for k in {"day": 1.0 if v.day else 0.0, "ao": v.ao, "room_h": v.h, "pat": v.pat, "acc": Vector3(v.acc[0], v.acc[1], v.acc[2]), "amb": amb}: mat.set_shader_parameter(k, {"day": 1.0 if v.day else 0.0, "ao": v.ao, "room_h": v.h, "pat": v.pat, "acc": Vector3(v.acc[0], v.acc[1], v.acc[2]), "amb": amb}[k])
	var ink := ShaderMaterial.new(); ink.shader = preload("res://line.gdshader"); ink.render_priority = 2; ink.set_shader_parameter("px", DisplayServer.window_get_size().y / 900.0 * (1.0 if not v.day else .8)); inks.append(ink)
	for m in v.m:
		var mi := MeshInstance3D.new(); var arr := []; arr.resize(Mesh.ARRAY_MAX); var am := ArrayMesh.new(); var n := int(m[1]); mi.transform = xf(m[4] if m[0] in ["shade", "pic"] else m[5]); o.add_child(mi)
		match m[0]:
			"mesh": arr[Mesh.ARRAY_VERTEX] = v3(f, m[2], n); arr[Mesh.ARRAY_CUSTOM1] = buf(f, m[3], n * 4); arr[Mesh.ARRAY_CUSTOM0] = buf(f, m[4], n * 4); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, (Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_RGBA8_SNORM << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT)); mi.material_override = mat; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
			"line": arr[Mesh.ARRAY_VERTEX] = v3(f, m[2], n); arr[Mesh.ARRAY_CUSTOM0] = buf(f, m[3], n * 16).to_float32_array(); arr[Mesh.ARRAY_INDEX] = buf(f, m[4], n * 6).to_int32_array(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT); mi.material_override = ink; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			"shade": arr[Mesh.ARRAY_VERTEX] = v3(f, m[2], n); arr[Mesh.ARRAY_CUSTOM0] = buf(f, m[3], n * 4).to_float32_array(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_R_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT); var s := ShaderMaterial.new(); s.shader = preload("res://shade.gdshader"); mi.material_override = s; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			"pic": pass
		mi.mesh = am
		if m[0] == "pic":
			var q := QuadMesh.new(); q.size = Vector2(m[2], m[3]); mi.mesh = q; mi.transform = xf(m[4]); var im := Image.new(); im.load_webp_from_buffer(FileAccess.get_file_as_bytes("res://data/p%d.pic" % n)); im.generate_mipmaps(); var s := ShaderMaterial.new(); s.shader = preload("res://pic.gdshader"); s.set_shader_parameter("tex", ImageTexture.create_from_image(im)); s.set_shader_parameter("amb", amb); s.set_shader_parameter("glow", m[5]); mi.material_override = s; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if v.room != null and v.c != null and not info.rooms["%d,%d" % [v.c, v.r]].open:
		var l := OmniLight3D.new(); l.position = Vector3(v.lamp[0], v.lamp[1] - (.42 if v.h < 5 else 1.5), v.lamp[2]); l.light_color = Color(v.lampCol[0], v.lampCol[1], v.lampCol[2]).lerp(Color(1, .86, .66), .5); l.light_energy = 3.1 if v.h < 5 else 4.6; l.omni_range = 10.5 if v.h < 5 else 13.0; l.omni_attenuation = .85; l.shadow_enabled = true; l.shadow_bias = .12; l.shadow_normal_bias = 2.5; l.shadow_blur = 1.0; o.add_child(l)
	for s in v.solids: solids.append(s)
	for s in v.doors: solids.append(s)
	for r in v.ramps: ramps.append(r)
	return o

func light() -> void:
	add_child(cam); cam.fov = 68; cam.near = .06; cam.far = 700; cam.rotation_order = EULER_ORDER_YXZ
	sun.rotation = Vector3(-.72, .74, 0); sun.light_color = Color(1, .92, .76); sun.light_energy = 1.75; sun.shadow_enabled = true; sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS; sun.directional_shadow_max_distance = 70; sun.shadow_bias = .06; sun.shadow_normal_bias = 1.6; sun.light_angular_distance = 0.0; add_child(sun)
	var s := Sky.new(); var sm := ShaderMaterial.new(); sm.shader = preload("res://sky.gdshader"); sm.set_shader_parameter("noise_tex", noise); s.sky_material = sm; s.radiance_size = Sky.RADIANCE_SIZE_128; s.process_mode = Sky.PROCESS_MODE_QUALITY
	env.background_mode = Environment.BG_SKY; env.sky = s; env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.ambient_light_color = Color.BLACK; env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY; env.tonemap_mode = Environment.TONE_MAPPER_ACES; env.tonemap_exposure = 1.0; env.tonemap_white = 5.0
	env.glow_enabled = true; env.glow_intensity = .5; env.glow_bloom = .04; env.glow_hdr_threshold = 1.1; env.fog_enabled = true; env.fog_light_color = Color(.72, .8, .8); env.fog_density = .0016; env.fog_sky_affect = 0; env.adjustment_enabled = true; env.adjustment_saturation = 1.12; env.adjustment_contrast = 1.04
	var w := WorldEnvironment.new(); w.environment = env; add_child(w)

func grass(f: FileAccess) -> void: # tufts over the lawns, in squares so that only the near ones are drawn
	var nx := int(info.grass.nx); var nz := int(info.grass.nz); var g := buf(f, info.grass.at, nx * nz); var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 5: var a := i * 1.256; var b := Vector3(cos(a), 0, sin(a)); var s := Vector3(-b.z, 0, b.x) * .016; var h := .15 + .05 * (i % 3); for q in [[b * .05 - s, 0], [b * .05 + s, 0], [b * .13 + Vector3(0, h, 0), 1]]: st.set_uv(Vector2(0, q[1])); st.add_vertex(q[0])
	var mesh := st.commit(); var mat := ShaderMaterial.new(); mat.shader = preload("res://grass.gdshader"); mat.set_shader_parameter("amb", Vector3(.27, .33, .42)); var rng := RandomNumberGenerator.new(); rng.seed = 5; var S := 20
	for cz in range(0, nz, S): for cx in range(0, nx, S):
		var at := []; for j in range(cz, mini(nz, cz + S)): for i in range(cx, mini(nx, cx + S)):
			if g[j * nx + i] == 0 or (absf(i / 2.0 - 80) < 39.2 and j / 2.0 - 120 < 5.8 and j / 2.0 - 120 > -72): continue
			for k in 3: var x := i / 2.0 - 80 + rng.randf_range(-.25, .25); var z := j / 2.0 - 120 + rng.randf_range(-.25, .25); at.append(Vector3(x, lie(x, z) - .02, z))
		if at.is_empty(): continue
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = mesh; mm.instance_count = at.size(); var mid: Vector3 = at[at.size() / 2]
		for i in at.size(): var s := rng.randf_range(.7, 1.35); mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, rng.randf() * 6.28).scaled(Vector3(s, s, s)), at[i] - mid)); mm.set_instance_custom_data(i, Color(.13, .25, .045).lerp(Color(.30, .36, .08), rng.randf()))
		var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.position = mid; mi.material_override = mat; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; mi.visibility_range_end = 42; views[0].get_parent().add_child(mi); mi.add_to_group("grass")

func hud() -> void:
	var c := CanvasLayer.new(); add_child(c); title.add_theme_font_size_override("font_size", 34); title.add_theme_color_override("font_outline_color", Color(.05, .1, .12)); title.add_theme_constant_override("outline_size", 10); title.set_anchors_preset(Control.PRESET_CENTER_TOP); title.grow_horizontal = Control.GROW_DIRECTION_BOTH; title.position.y = 26; c.add_child(title)
	var tip := Label.new(); tip.text = "Left thumb walks.  Right thumb looks."; tip.add_theme_font_size_override("font_size", 24); tip.add_theme_color_override("font_outline_color", Color(.05, .1, .12)); tip.add_theme_constant_override("outline_size", 8); tip.set_anchors_preset(Control.PRESET_CENTER_BOTTOM); tip.grow_horizontal = Control.GROW_DIRECTION_BOTH; tip.position.y -= 70; c.add_child(tip); create_tween().tween_property(tip, "modulate:a", 0.0, 1.5).set_delay(6)
	fps.position = Vector2(20, 14); fps.add_theme_font_size_override("font_size", 18); fps.modulate.a = .7; c.add_child(fps); pad.set_anchors_preset(Control.PRESET_FULL_RECT); pad.mouse_filter = Control.MOUSE_FILTER_IGNORE; c.add_child(pad)
	pad.draw.connect(func(): if move_id >= 0: pad.draw_arc(move_from, 74, 0, TAU, 48, Color(1, 1, 1, .4), 4, true); pad.draw_circle(move_from + stick * 74, 32, Color(1, 1, 1, .45)))

func enter(z: String) -> void: # what you can see from here, as the first game worked it out
	zone = z; var on := {}; for i in info.zones[z]: on[int(i)] = 1
	for i in views.size(): views[i].visible = on.has(i)
	title.text = "The Grounds" if z == "out" else info.rooms[z].name; title.modulate.a = 1; t = 0
	env.tonemap_exposure = .92 if z == "out" or info.rooms[z].open else 1.12

func lie(x: float, z: float) -> float:
	var nx := int(info.land.nx); var u := clampf(x - info.land.x, 0, nx - 1.001); var v := clampf(z - info.land.z, 0, info.land.nz - 1.001); var i := int(u); var j := int(v); u -= i; v -= j; return lerpf(lerpf(land[j * nx + i], land[j * nx + i + 1], u), lerpf(land[(j + 1) * nx + i], land[(j + 1) * nx + i + 1], u), v)

func floor_at(x: float, z: float, y: float) -> float: # the highest thing underfoot that's no more than a step up
	if zone == "out": return lie(x, z)
	var c := int(zone.split(",")[0]); var r := int(zone.split(",")[1]); var f := FL if r >= UP else 0.0; var me: Dictionary = info.rooms[zone]
	if me.well != "":
		var h: Array = info.wells[me.well]; var a := Vector2(x - (c - 3) * PITCH, z + (r % UP) * PITCH); for i in (4 - int(me.k)) % 4: a = Vector2(-a.y, a.x)
		f = FL if y > FL - .45 and not (a.x > h[0] and a.x < h[2] and a.y > h[1] and a.y < h[3]) else 0.0
	for q in ramps:
		var o := Vector2(q[0][0], q[0][2]); var u := Vector2(q[1][0], q[1][2]) - o; var v := Vector2(q[2][0], q[2][2]) - o; var d := Vector2(x, z) - o; var s := d.dot(u) / u.length_squared(); var w := d.dot(v) / v.length_squared()
		if s < 0 or s > 1 or w < 0 or w > 1: continue
		var hh: float = q[0][1] + s * (q[1][1] - q[0][1]) + w * (q[2][1] - q[0][1]); if hh <= y + .45: f = maxf(f, hh)
	return f

func where() -> String:
	var up := zone != "out" and int(zone.split(",")[1]) >= UP
	if zone != "out" and info.rooms[zone].well != "":
		var a := zone.split(",")
		if up and p.y < FL - 2.4: return "%s,%d" % [a[0], int(a[1]) - UP]
		if not up and p.y > FL - 1.4: return "%s,%d" % [a[0], int(a[1]) + UP]
	var c := roundi(p.x / PITCH) + 3; var r := roundi(-p.z / PITCH); var k := "%d,%d" % [c, r + (UP if up else 0)]
	if info.rooms.has(k) and absf(p.x - (c - 3) * PITCH) < 4.35 and absf(p.z + r * PITCH) < 4.35: return k
	if not up and (p.z > 6 or p.z < -72 or absf(p.x) > 39): return "out"
	return zone

func _physics_process(dt: float) -> void:
	if not shots.is_empty() and not thumbs: return
	var i := stick; i += Vector2(float(Input.is_key_pressed(KEY_D)) - float(Input.is_key_pressed(KEY_A)), float(Input.is_key_pressed(KEY_S)) - float(Input.is_key_pressed(KEY_W))); i = i.limit_length(1); go(i, dt)

func go(i: Vector2, dt: float) -> void:
	var stairs := zone != "out" and absf(p.y - roundf(p.y / FL) * FL) > .02; var want := i.rotated(-yaw) * 5.6 * (1.35 if zone == "out" else 1.0) * (.55 if stairs else 1.0); vel = vel.lerp(want, minf(1, dt * 11)); var n := maxi(1, ceili(vel.length() * dt / .1)); var near := solids.filter(func(s): return s[0] < p.x + 2 and s[2] > p.x - 2 and s[1] < p.z + 2 and s[3] > p.z - 2)
	for k in n:
		p.x += vel.x * dt / n; p.z += vel.y * dt / n
		for pass_ in 2: for s in near:
			if p.y + 1.7 < s[4] or p.y >= s[5]: continue
			var q := Vector2(clampf(p.x, s[0], s[2]), clampf(p.z, s[1], s[3])); var d := Vector2(p.x, p.z) - q; var l := d.length(); if l >= .3: continue
			if l > .00001: q += d / l * .3; p.x = q.x; p.z = q.y
			else: var e: Array = [[p.x - s[0], Vector2(s[0] - .3, p.z)], [s[2] - p.x, Vector2(s[2] + .3, p.z)], [p.z - s[1], Vector2(p.x, s[1] - .3)], [s[3] - p.z, Vector2(p.x, s[3] + .3)]]; e.sort_custom(func(a, b): return a[0] < b[0]); p.x = e[0][1].x; p.z = e[0][1].y
		p.x = clampf(p.x, -62, 62); p.z = clampf(p.z, -95, 40); p.y = floor_at(p.x, p.z, p.y); var z := where(); if z != zone: enter(z); p.y = floor_at(p.x, p.z, p.y)
	stride += vel.length() * dt * .45

func _process(dt: float) -> void:
	t += dt; title.modulate.a = clampf(3.2 - t, 0, 1); fps.text = "%d fps" % Engine.get_frames_per_second(); cam.position = cam.position.lerp(p + Vector3(0, 1.62 + sin(stride * TAU) * .014 * minf(1, vel.length() / 3), 0), 1.0 if not shots.is_empty() else minf(1, dt * 24)); cam.rotation = Vector3(pitch, yaw, 0); pad.queue_redraw()
	if shots.is_empty() and t > 1.5: # on a slower phone, draw it a little softer rather than let it stutter
		slow = maxf(0, slow + (dt if dt > 1 / 42.0 else -dt * .5))
		if slow > 1.5 and quality > .55:
			slow = 0; quality -= .15; get_viewport().scaling_3d_scale = quality
			for m in inks: m.set_shader_parameter("px", float(m.get_shader_parameter("px")) * quality / (quality + .15))

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			if e.position.x < get_viewport().get_visible_rect().size.x * .45 and move_id < 0:
				move_id = e.index; move_from = e.position; stick = Vector2.ZERO
			elif look_id < 0:
				look_id = e.index
		elif e.index == move_id:
			move_id = -1; stick = Vector2.ZERO
		elif e.index == look_id:
			look_id = -1
	elif e is InputEventScreenDrag:
		if e.index == move_id: stick = ((e.position - move_from) / 74).limit_length(1)
		elif e.index == look_id: yaw -= e.relative.x * .0052; pitch = clampf(pitch - e.relative.y * .0052, -1.4, 1.4)

func take() -> void: # pictures for checking:  godot -- --shots=list.json
	await get_tree().process_frame; await get_tree().process_frame
	for s in shots:
		if s.has("thumbs"): # one thumb pushes forward while the other turns
			thumbs = true; enter("out"); p = Vector3(0, 0, 14); yaw = 0; var from := p; var T := get_viewport().get_final_transform()
			for e in [[0, Vector2(200, 500)], [1, Vector2(1000, 400)]]: var a := InputEventScreenTouch.new(); a.index = e[0]; a.position = T * e[1]; a.pressed = true; Input.parse_input_event(a)
			var b := InputEventScreenDrag.new(); b.index = 0; b.position = T * Vector2(200, 400); Input.parse_input_event(b); Input.flush_buffered_events()
			for k in 60: await get_tree().physics_frame
			print("pushed forward: ", from, " to ", p); var c := InputEventScreenDrag.new(); c.index = 1; c.position = T * Vector2(1100, 400); c.relative = T.basis_xform(Vector2(100, 0)); Input.parse_input_event(c); Input.flush_buffered_events(); await get_tree().physics_frame; await get_tree().physics_frame; print("turned to ", yaw)
			for i in 2: var a := InputEventScreenTouch.new(); a.index = i; a.pressed = false; Input.parse_input_event(a)
			Input.flush_buffered_events()
			for k in 40: await get_tree().physics_frame
			var q := p; for k in 20: await get_tree().physics_frame
			print("let go: still moving ", q.distance_to(p), ", stick ", stick); thumbs = false; continue
		if s.has("walk"): var z0: String = s.zone; enter(z0); p = Vector3(s.at[0], 0 if int(s.get("y", 0)) == 0 else FL, s.at[1]); p.y = floor_at(p.x, p.z, p.y); vel = Vector2.ZERO
		if s.has("walk"):
			for w in s.walk:
				var d := Vector2.INF
				for k in 500:
					d = Vector2(w[0] - p.x, w[1] - p.z)
					if d.length() < .25: break
					yaw = atan2(-d.x, -d.y); go(Vector2(0, -1), 1.0 / 60)
				if d.length() >= .25: print("stuck on the way to ", w)
			print("walked to ", zone, " ", p); continue
		enter(s.zone); p = Vector3(s.at[0], s.get("y", 0.0), s.at[1]); if not s.has("fly"): p.y = floor_at(p.x, p.z, p.y)
		yaw = s.at[2]; pitch = s.at[3]; t = 9; for k in 6: await get_tree().process_frame
		await RenderingServer.frame_post_draw; get_viewport().get_texture().get_image().save_png(s.file)
	get_tree().quit()
