extends Node3D
func _ready():
	var we := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_COLOR; e.background_color = Color(.55,.65,.72)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(.65,.72,.85); e.ambient_light_energy = .7; e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; e.glow_enabled = true
	we.environment = e; add_child(we)
	var l := DirectionalLight3D.new(); l.rotation_degrees = Vector3(-50,-40,0); l.shadow_enabled = true; l.light_energy = 1.4; l.light_color = Color(1,.94,.82); add_child(l)
	var g := MeshInstance3D.new(); var pm := PlaneMesh.new(); pm.size = Vector2(60,60); g.mesh = pm; var sm := StandardMaterial3D.new(); sm.albedo_color = Color(.42,.52,.3); g.material_override = sm; add_child(g)
	seed(4); var row := 0
	for f in ["vale","sun","sylv","korr","hollow"]:
		var i := 0
		for a in ["sword","great","spear","xbow","rogue","fire","storm","heal"]:
			var h := Db.make_unit(f, a, 1 + (i*3+row)%5); var ac := Actor.new(h); add_child(ac)
			ac.position = Vector3(i*2.6-9, 0, row*-3.0); ac.play(["Idle","2H_Melee_Idle","2H_Melee_Attack_Stab","2H_Ranged_Aiming","Running_A","Spellcast_Raise","Spellcast_Shoot","Walking_A"][i]); i += 1
		row += 1
	var c := Camera3D.new(); c.fov = 36; add_child(c); c.position = Vector3(0,9.5,14.5); c.look_at(Vector3(0,.6,-5))
	await get_tree().create_timer(1.0).timeout
	get_viewport().get_texture().get_image().save_png(OS.get_cmdline_user_args()[0]); get_tree().quit()
