extends Node
## App icon: the crowned head over a banner field.
func shoot(vp: SubViewport, path: String, size: int):
	for i in 4: await get_tree().process_frame
	var im := vp.get_texture().get_image(); im.resize(size,size,Image.INTERPOLATE_LANCZOS); im.save_png(path)
func _ready():
	var vp := SubViewport.new(); vp.size = Vector2i(1024,1024); vp.own_world_3d = true; vp.transparent_bg = true; vp.msaa_3d = Viewport.MSAA_8X; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS; add_child(vp)
	var g := Gradient.new(); g.set_color(0, Color(.23,.42,.78)); g.set_color(1, Color(.05,.08,.18)); var gt := GradientTexture2D.new(); gt.gradient = g; gt.fill = GradientTexture2D.FILL_RADIAL; gt.fill_from = Vector2(.5,.42); gt.fill_to = Vector2(1.05,1.05); gt.width = 1024; gt.height = 1024
	var cl := CanvasLayer.new(); cl.layer = -1; var tr := TextureRect.new(); tr.texture = gt; tr.size = Vector2(1024,1024); cl.add_child(tr)
	var h := Hero.new(); h.head = "Knight_Head"; h.hair = 1; h.special = "king"; h.fac = "player"; Game.banner = Color(.72,.13,.17); h.equip = {"body":{"id":"steel_body","q":2},"arms":{"id":"steel_arms","q":2},"cape":{"id":"cape","q":2}}
	var a := Actor.new(h); vp.add_child(a); a.play("Idle"); a.rotation.y = -.32
	var l := DirectionalLight3D.new(); l.rotation_degrees = Vector3(-32,-38,0); l.light_energy = 1.25; l.light_color = Color(1,.93,.8); vp.add_child(l)
	var l2 := DirectionalLight3D.new(); l2.rotation_degrees = Vector3(-8,150,0); l2.light_energy = 1.4; l2.light_color = Color(.55,.72,1); vp.add_child(l2)
	var we := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(0,0,0,0); e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(.6,.65,.8); e.ambient_light_energy = .7; we.environment = e; vp.add_child(we)
	var c := Camera3D.new(); c.fov = 24; vp.add_child(c); c.look_at_from_position(Vector3(0,1.9,6.9), Vector3(0,1.5,0))
	await shoot(vp, "res://assets/icon_fg.png", 432)
	c.look_at_from_position(Vector3(0,1.95,5.9), Vector3(0,1.68,0)); vp.add_child(cl); e.background_mode = Environment.BG_CANVAS; e.background_canvas_max_layer = -1
	await shoot(vp, "res://assets/icon.png", 512)
	var im := gt.get_image(); im.resize(432,432); im.save_png("res://assets/icon_bg.png"); get_tree().quit()
