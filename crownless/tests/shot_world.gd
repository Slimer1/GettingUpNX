extends Node
## Screenshots of the map: args out_prefix
func _ready():
	seed(2); var h := Db.make_unit("vale","sword",2); Game.new_game(h, Color(.16,.36,.78), "soldier"); Game.stage = "crows"; Game.check_story()
	var w := World.new(); add_child(w); var o: String = OS.get_cmdline_user_args()[0]
	var views := [["home",Vector2(-26,28),30.0,10.0],["wide",Vector2(2,8),82.0,14.0],["night",Vector2(2,14),28.0,22.0]]
	for t in ["goldhaven","eldergrove","karrgard","velisar","drakmoor","isenhall","maravane","barrow"]: views.append([t, (World.gate(t)+Vector2(3,6))/WorldData.K, 46.0, 11.0])
	for v in views:
		if OS.get_cmdline_user_args().size() > 1 and not v[0] in OS.get_cmdline_user_args(): continue
		Game.pos = Vector2(World.snap(v[1]*WorldData.K)) - Vector2.ONE*WorldData.HALF; Game.time = 24 + v[3]; w.want_dist = v[2]; w.dist = v[2]; w.refresh(); w.focus = w.ground(Game.pos); w._place_cam(1.0)
		for i in 5: await get_tree().process_frame
		get_viewport().get_texture().get_image().save_png("%s_%s.png" % [o, v[0]])
	if OS.get_cmdline_user_args().has("town") or OS.get_cmdline_user_args().size() == 1:
		Game.time = 34; w.town_view = "highcrown"; w.busy = true
		for i in 60: w._place_cam(.2)
		for i in 4: await get_tree().process_frame
		get_viewport().get_texture().get_image().save_png(o + "_town.png")
	get_tree().quit()
