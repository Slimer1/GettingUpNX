class_name Props
extends Object
## Shared scenery materials and helpers.
static var mats := {}
static func noise() -> Texture2D: return load("res://assets/noise.png")
static func mat(kind := "") -> ShaderMaterial:
	if mats.has(kind): return mats[kind]
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/prop.gdshader"); m.set_shader_parameter("atlas", load("res://assets/atlas.png"))
	if kind == "tree": m.set_shader_parameter("wind", .045)
	if kind == "tree_snow": m.set_shader_parameter("wind", .03); m.set_shader_parameter("snow", .85)
	if kind == "snow": m.set_shader_parameter("snow", .9)
	if kind == "red": m.set_shader_parameter("tint", Color(1.0,.80,.70))
	if kind == "tree_red": m.set_shader_parameter("wind", .045); m.set_shader_parameter("autumn", .9)
	mats[kind] = m; return m
static func mesh(n: String) -> ArrayMesh: return Db.lib.props[n]
static func one(n: String, p: Vector3, rot := 0.0, s := 1.0, kind := "") -> MeshInstance3D:
	var m := MeshInstance3D.new(); m.mesh = mesh(n); m.material_override = mat(kind); m.position = p; m.rotation.y = rot; m.scale = Vector3.ONE*s; return m
## items: [Transform3D]; scattered copies in one draw call
static func many(n: String, list: Array, kind := "", shadow := true) -> MultiMeshInstance3D:
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = mesh(n); mm.instance_count = list.size()
	for i in list.size(): mm.set_instance_transform(i, list[i]); mm.set_instance_custom_data(i, Color(randf(), randf(), randf()))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = mat(kind)
	if not shadow: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi
## Weld many props into one mesh. items: [name, Transform3D]
static func weld(items: Array) -> ArrayMesh:
	var v := PackedVector3Array(); var n := PackedVector3Array(); var u := PackedVector2Array(); var ix := PackedInt32Array()
	for e in items:
		var a := mesh(e[0]).surface_get_arrays(0); var x: Transform3D = e[1]; var o := v.size()
		v.append_array(x * (a[0] as PackedVector3Array)); n.append_array(Transform3D(x.basis.orthonormalized(), Vector3()) * (a[1] as PackedVector3Array)); u.append_array(a[Mesh.ARRAY_TEX_UV])
		for i in a[Mesh.ARRAY_INDEX]: ix.append(i + o)
	var r := []; r.resize(Mesh.ARRAY_MAX); r[0] = v; r[1] = n; r[Mesh.ARRAY_TEX_UV] = u; r[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, r); return m
static var bmat: ShaderMaterial
static func banner(c: Color, h := 2.4, w := 1.0) -> Node3D:
	if bmat == null: bmat = ShaderMaterial.new(); bmat.shader = load("res://shaders/banner.gdshader")
	var n := Node3D.new(); var pole := MeshInstance3D.new(); var cm := CylinderMesh.new(); cm.height = h; cm.top_radius = .035*w; cm.bottom_radius = .045*w; cm.radial_segments = 6
	pole.mesh = cm; pole.position.y = h*.5; var pm := StandardMaterial3D.new(); pm.albedo_color = Color(.36,.24,.16); pole.material_override = pm; n.add_child(pole)
	var q := PlaneMesh.new(); q.orientation = PlaneMesh.FACE_Z; q.size = Vector2(1.15,.78)*w; q.subdivide_width = 8; q.center_offset = Vector3(.58*w,0,0)
	var f := MeshInstance3D.new(); f.mesh = q; f.material_override = bmat; f.position.y = h - .45*w; f.set_instance_shader_parameter("col", c); f.name = "cloth"; n.add_child(f)
	return n
