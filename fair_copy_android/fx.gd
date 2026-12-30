class_name Fx extends Node3D
# What a room has besides its furniture: the lamp, firelight, sun through the windows, and whatever drifts in the air.
var lamp: OmniLight3D
var power := 0.0
var fires := []
var air := []
var meta: Dictionary
static var soft: Texture2D
static var flake: Texture2D
static var mats := {}
static func hex(s: String) -> Color:
	return Color.html(s)
static func textures() -> void:
	if soft:
		return
	var g := GradientTexture2D.new()
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(.5, .5)
	g.fill_to = Vector2(1, .5)
	g.width = 64
	g.height = 64
	var q := Gradient.new()
	q.set_color(0, Color.WHITE)
	q.set_color(1, Color(1, 1, 1, 0))
	q.add_point(.45, Color(1, 1, 1, .45))
	g.gradient = q
	soft = g
	var im := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for y in 32:
		for x in 32:
			var u := (x - 15.5) / 15.0
			var v := (y - 15.5) / 15.0
			im.set_pixel(x, y, Color(1, 1, 1, 1.0 if absf(v) < .62 * (1 - u * u) else 0.0) * (Color(.8, .8, .8, 1) if absf(v) < .07 else Color.WHITE))
	im.generate_mipmaps()
	flake = ImageTexture.create_from_image(im)
static func omni(c: Color, e: float, r: float, layer: int) -> OmniLight3D:
	var l := OmniLight3D.new()
	l.light_color = c
	l.light_energy = e
	l.omni_range = r
	l.omni_attenuation = .85
	l.light_cull_mask = layer
	l.shadow_bias = .12
	l.shadow_normal_bias = 2.5
	l.shadow_blur = 1.0
	return l
func dress(m: Dictionary, lampc: Color, lampy: float, layer: int, noise: Texture2D) -> void:
	textures()
	meta = m
	var L: Array = Looks.R.get(m.id, [0, 1.0, "", 0, 0, 0, "", "motes"])
	var tint := lampc if L[6] == "" else hex(L[6])
	if not m.open:
		power = 3.1 if m.tall < 5 else 4.6
		if m.id == "darkroom":
			power = 1.7
		if m.type == "grim":
			power *= .72
		lamp = omni(tint.lerp(Color(1, .86, .66), .25), power, 10.5 if m.tall < 5 else 13.0, layer)
		lamp.position.y = lampy - (.42 if m.tall < 5 else 1.5)
		add_child(lamp)
	var near := 0
	for g in m.glows: # firelight, table lamps
		var c := Color(g[3], g[4], g[5])
		if (Vector2(g[0], g[2]).length() < .9 and g[1] > 1.9) or near >= (2 if m.open else 3) or g[6] < 60:
			continue
		var hot: bool = c.r > c.b * 1.5
		var fire: bool = hot and g[1] < 1.5 and ("fireplace" in m.stuff or "forge" in m.stuff or "stove" in m.stuff or "bonfire" in m.stuff or "boiler" in m.stuff or "oven" in m.stuff or "kiln" in m.stuff or m.id == "hall")
		var l := omni(Color(1, .55, .2) if fire else c.lerp(Color(1, .8, .5), .4), 1.7 if fire else .7, 5.0 if fire else 3.2, layer)
		var out := Vector3(g[0], 0, g[2])
		l.position = Vector3(g[0], g[1] + .25, g[2]) - (out.normalized() * .55 if out.length() > 2 else Vector3.ZERO)
		add_child(l)
		near += 1
		if fire or m.type == "grim":
			fires.append([l, l.light_energy, randf() * 9])
		if fire:
			air.append(drift("sparks", l.position + Vector3(0, -.1, 0)))
	for o in m.outs: # sunlight falling in
		if o[0] not in ["window", "glass", "glassexit"] or m.open:
			continue
		var d := (int(o[1]) - int(m.k) + 4) % 4
		var h := Node3D.new()
		h.rotation.y = [0.0, -PI / 2, PI, PI / 2][d]
		add_child(h)
		var wide := 3.4 if "glass" in o[0] else 1.25
		var top := 3.0 if "glass" in o[0] else 2.55
		var bot := .35 if "glass" in o[0] else 1.15
		for i in 3:
			var x := (i - 1) * wide * .3
			h.add_child(sheet([Vector3(x - wide * .22, top, -4.4), Vector3(x + wide * .22, top, -4.4), Vector3(x + wide * .22 + .7, .03, -4.4 + top * .95), Vector3(x - wide * .22 + .7, .03, -4.4 + top * .95)], .10, 0, noise))
		h.add_child(sheet([Vector3(-wide / 2 + .5, .035, -4.4 + bot * .95), Vector3(wide / 2 + .5, .035, -4.4 + bot * .95), Vector3(wide / 2 + .8, .035, -4.2 + top * .95), Vector3(-wide / 2 + .8, .035, -4.2 + top * .95)], .30, 1, noise))
	if L[7] != "":
		air.append(drift(L[7], Vector3.ZERO))
static func sheet(q: Array, power_: float, pool: float, noise: Texture2D) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in [0, 1, 2, 0, 2, 3]:
		st.set_uv([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)][i])
		st.add_vertex(q[i])
	var k := "s%f%f" % [power_, pool]
	if not mats.has(k):
		var s := ShaderMaterial.new()
		s.shader = load("res://shaders/shaft.gdshader")
		s.set_shader_parameter("power", power_)
		s.set_shader_parameter("pool", pool)
		s.set_shader_parameter("noise_tex", noise)
		mats[k] = s
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = mats[k]
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi
static func drift(kind: String, at: Vector3) -> CPUParticles3D:
	textures()
	var a: Array = Looks.AIR[kind]
	var p := CPUParticles3D.new()
	p.amount = a[0]
	p.lifetime = a[1]
	p.preprocess = a[1] * .8
	p.randomness = .4
	p.lifetime_randomness = .3
	p.position = at + Vector3(0, a[5] if at == Vector3.ZERO else 0.0, 0)
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = a[4] if at == Vector3.ZERO else Vector3(.3, .05, .1)
	p.direction = Vector3(1, .2, .4)
	p.spread = 180
	p.initial_velocity_min = a[6] * .3
	p.initial_velocity_max = a[6]
	p.gravity = Vector3.ZERO if absf(a[7]) > .2 else Vector3(0, a[7] * .1, 0)
	p.scale_amount_min = .6
	p.scale_amount_max = 1.4
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.local_coords = true
	if absf(a[7]) > .2:
		p.direction = Vector3(.3, signf(a[7]), .15)
		p.spread = 25
		p.initial_velocity_min = absf(a[7]) * .7
		p.initial_velocity_max = absf(a[7]) * 1.2
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0))
	g.set_color(1, Color(1, 1, 1, 0))
	g.add_point(.25, Color.WHITE)
	g.add_point(.75, Color.WHITE)
	p.color_ramp = g
	if a[8] == 1:
		p.particle_flag_rotate_y = true
		p.angle_min = -180
		p.angle_max = 180
		p.angular_velocity_min = -120
		p.angular_velocity_max = 120
	var q := QuadMesh.new()
	q.size = Vector2.ONE * a[2]
	p.mesh = q
	var key := "p" + kind
	if not mats.has(key):
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.albedo_color = hex(a[3])
		m.albedo_texture = flake if a[8] == 1 else soft
		m.billboard_mode = BaseMaterial3D.BILLBOARD_DISABLED if a[8] == 1 else BaseMaterial3D.BILLBOARD_PARTICLES
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		m.billboard_keep_scale = true
		if a[8] == 1:
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			m.alpha_scissor_threshold = .5
			m.emission_enabled = true
			m.emission = hex(a[3]) * .25
		else:
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.albedo_color.a = absf(a[9]) if a[9] < 0 else minf(1, .35 + a[9])
			if a[9] > 1:
				m.albedo_color = Color(m.albedo_color.r * a[9], m.albedo_color.g * a[9], m.albedo_color.b * a[9], 1)
				m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		if a[9] < 0:
			m.proximity_fade_enabled = false
			m.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_ALPHA
			m.distance_fade_min_distance = .6
			m.distance_fade_max_distance = 2.5
		mats[key] = m
	p.material_override = mats[key]
	p.visible = false
	p.emitting = false
	return p
func here(on: bool) -> void: # only the room you're in, and the ones beside it, have moving air
	for p in air:
		if not p.get_parent():
			add_child(p)
	for p in air:
		if p.visible != on:
			p.visible = on
			p.emitting = on
func burn(t: float) -> void:
	for f in fires:
		f[0].light_energy = f[1] * (.82 + .16 * sin(t * 9.1 + f[2]) + .13 * sin(t * 23.7 + f[2] * 2) + .08 * sin(t * 41 + f[2]))
