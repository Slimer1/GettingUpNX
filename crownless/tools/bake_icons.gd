extends Node
## Renders a 3D icon for every item. xvfb-run godot --path crownless tools/bake_icons.tscn
func _ready():
	DirAccess.make_dir_recursive_absolute("res://assets/items")
	var vp := SubViewport.new(); vp.size = Vector2i(320,320); vp.transparent_bg = true; vp.own_world_3d = true; vp.msaa_3d = Viewport.MSAA_4X; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS; add_child(vp)
	var l := DirectionalLight3D.new(); l.rotation_degrees = Vector3(-35,-40,0); l.light_energy = 1.7; l.light_color = Color(1,.95,.85); vp.add_child(l)
	var l2 := DirectionalLight3D.new(); l2.rotation_degrees = Vector3(-15,130,0); l2.light_energy = .9; l2.light_color = Color(.6,.72,1); vp.add_child(l2)
	var we := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0,0,0,0); e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(.7,.75,.85); e.ambient_light_energy = .8; we.environment = e; vp.add_child(we)
	var c := Camera3D.new(); c.projection = Camera3D.PROJECTION_ORTHOGONAL; vp.add_child(c)
	var mi := MeshInstance3D.new(); vp.add_child(mi)
	for id in Db.items:
		var d: Dictionary = Db.items[id]; mi.mesh = Look.item_mesh(id); var bb := mi.mesh.get_aabb(); var ce := bb.get_center()
		var b := Basis()
		if d.slot == "main": b = Basis(Vector3(0,0,1), -.72) * Basis(Vector3.UP, .35) if d.skill != "marksman" else Basis(Vector3(0,0,1), .5) * Basis(Vector3(1,0,0), 1.2)
		elif d.slot == "off": b = Basis(Vector3.UP, .35)
		elif d.slot == "cape": b = Basis(Vector3.UP, PI + .5)
		else: b = Basis(Vector3(1,0,0), .18) * Basis(Vector3.UP, .5)
		mi.basis = b; mi.position = -(b*ce); var ext: AABB = Transform3D(b, Vector3()) * AABB(-bb.size*.5, bb.size)
		c.size = maxf(ext.size.x, ext.size.y)*(1.0 if d.slot == "main" else 1.08); c.position = Vector3(0,0,8)
		for i in 3: await get_tree().process_frame
		var im := vp.get_texture().get_image(); im.resize(160,160,Image.INTERPOLATE_LANCZOS); im.save_png("res://assets/items/%s.png" % id)
	get_tree().quit()
