extends Node
func _ready():
	var ar := OS.get_cmdline_user_args(); seed(6); var h := Db.make_unit("vale","sword",3); Game.new_game(h, Color(.16,.36,.78), "soldier")
	var o: String = ar[0]; var reg: String = ar[1]; var kind: String = ar[2]; var f: String = ar[3]; var n := int(ar[4])
	var b := Battle.new(); add_child(b); var us := Db.make_band("vale", n, 2.6); for x in us: x.fac = "player"
	var t0 := Time.get_ticks_msec(); b.setup({"ours":us,"theirs":Db.make_band(f, n, 2.6),"region":reg,"kind":kind,"names":["Your company", Db.FACTIONS[f].name],"cols":[Game.banner, Db.FACTIONS[f].color],"hour":float(ar[5]),"seed":3,"practice":kind=="yard"})
	print("setup %d ms, ours %d theirs %d on field, waiting %d" % [Time.get_ticks_msec()-t0, b.sim.live[0].size(), b.sim.live[1].size(), b.sim.reserve[0].size() + b.sim.reserve[1].size()])
	var marks := [2.7, 9.0] if ar.size() < 7 else [float(ar[6].get_slice(",",0)), float(ar[6].get_slice(",",1))] if "," in ar[6] else [float(ar[6])]; var t := 0.0; var i := 0
	b.set_process(false)
	while i < marks.size():
		b._process(.0667); t += .0667
		if t >= marks[i]:
			if ar.size() > 7: b.cam.position = Vector3(0,46,.1); b.cam.look_at(Vector3(), Vector3(0,0,-1)); b.cam.fov = 46; b.sky.fog(200,400)
			for k in 2: await RenderingServer.frame_post_draw
			print("draws %d  tris %dk  actors %d" % [RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)/1000, b.A.size()])
			get_viewport().get_texture().get_image().save_png("%s_%d.png" % [o, i]); i += 1
	get_tree().quit()
