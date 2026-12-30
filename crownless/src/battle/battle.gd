class_name Battle
extends Node3D
## Draws a BattleSim. The player may move the camera, change speed, or skip. Nothing else.
signal finished(res: Dictionary)
var sim := BattleSim.new(); var sky := Sky3.new(); var cam := Camera3D.new(); var fx := Fx.new()
var A := {}                    # sim unit -> {n: Actor, p0, p1, lock, dead}
var acc := 0.0; var speed := 1.0; var intro := 2.6; var outro := -1.0; var skipping := false; var done := false
var noise_t := FastNoiseLite.new(); var region := "vale"; var kind := "field"; var names := ["",""]; var cols := [Color.BLUE, Color.RED]
var wide := 1.0; var base_yaw := 0.0; var focus := Vector3(); var dist := 27.0; var yaw := .0; var auto := true; var auto_t := 0.0; var shake := 0.0
var bolts: Array = []; var bars := MultiMesh.new(); var numbers: Array = []; var num_i := 0
var ui := CanvasLayer.new(); var hud := {}; var feed: VBoxContainer
var touches := {}; var pinch := 0.0; var watch = null; var drag := 0.0
var frame := 0; var last_sound := {}

## o: ours, allies, theirs, region, kind(field|yard|siege|home|barrow), names, cols, hour, practice
func setup(o: Dictionary):
	region = o.region; kind = o.get("kind","field"); names = o.names; cols = o.cols
	sim.setup(o.ours, o.get("allies",[]), o.theirs, o.get("seed", randi()), o.get("practice", false))
	add_child(sky); sky.at(o.get("hour", 11.0), -50.0); sky.quality(Game.settings.quality, 62.0); wide = 1.0 if sim.start_n[0] <= 50 else lerpf(1.28, 1.5, clampf((sim.start_n[0] - 50)/40.0, 0, 1)); sky.fog(52*wide, 130*wide)   # pull back so a big army fits
	cam.fov = 36; cam.near = .3; cam.far = 220; add_child(cam); add_child(fx)
	noise_t.seed = randi()%99; noise_t.frequency = .035
	_ground(); _scenery(); _bars()
	for u in sim.units: if u.on: _spawn(u)
	for i in 26: var l := Label3D.new(); l.font = UI.sans(true); l.font_size = 44; l.outline_size = 12; l.billboard = BaseMaterial3D.BILLBOARD_ENABLED; l.no_depth_test = true; l.pixel_size = .011; l.visible = false; add_child(l); numbers.append([l, 0.0])
	_hud(); Sfx.music("battle"); Sfx.ui("horn"); if not sim.practice: Voice.bark("b_form")
	base_yaw = {"siege":-1.0,"home":1.0,"barrow":-.3}.get(kind, 0.0); focus = Vector3(-7, 1, 0); dist = 17; yaw = base_yaw + .55; _cam(1)

func gy(x: float, z: float) -> float:
	var e := maxf(0, maxf(absf(z)-17.0, (absf(x)-30.0)*.8))
	return noise_t.get_noise_2d(x, z)*.9*(1.0 if kind != "yard" else .1) + e*e*.012 + maxf(0, noise_t.get_noise_2d(x*.6+60, z*.6))*e*.16

func _ground():
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES); var X := 64; var Z := 52
	for j in Z*2/2+1: for i in X+1:
		var x := (i-X/2)*2.0; var z := (j-Z/2)*2.0 - 8.0
		st.set_normal(Vector3(gy(x-.5,z)-gy(x+.5,z), 1, gy(x,z-.5)-gy(x,z+.5)).normalized()); st.add_vertex(Vector3(x, gy(x,z), z))
	for j in Z: for i in X:
		var k := j*(X+1)+i
		for q in [k,k+1,k+X+2,k,k+X+2,k+X+1]: st.add_index(q)
	var m := MeshInstance3D.new(); m.mesh = st.commit(); var tm := ShaderMaterial.new(); tm.shader = load("res://shaders/terrain.gdshader"); tm.set_shader_parameter("noise", Props.noise()); tm.set_shader_parameter("local", 1.0); tm.set_shader_parameter("detail", 1.9)
	tm.set_shader_parameter("mix0", {"sand":Vector3(.8,0,0),"moor":Vector3(0,.9,0),"snow":Vector3(0,0,.85),"ash":Vector3(0,0,.62)}.get(region, Vector3())); tm.set_shader_parameter("mix1", {"red":Vector3(.9,0,0),"slate":Vector3(0,.9,0),"fen":Vector3(0,0,.9),"ash":Vector3(0,.75,0)}.get(region, Vector3())); m.material_override = tm; m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(m)

func _scenery():
	var r := RandomNumberGenerator.new(); r.seed = 8 if kind != "field" else randi(); var by := {}
	var add := func(n: String, x: float, z: float, s: float, rot := -1.0, sink := 0.0):
		if not by.has(n): by[n] = []
		by[n].append(Transform3D(Basis(Vector3.UP, r.randf()*TAU if rot < 0 else rot).scaled(Vector3.ONE*s), Vector3(x, gy(x,z)-sink, z)))
	var dens: float = {"vale":95,"wood":210,"sand":26,"red":110,"ash":60,"snow":95,"slate":60,"moor":80,"fen":125}[region]
	for i in int(dens):
		var x := r.randf_range(-58,58); var z := r.randf_range(-54,28)
		if absf(x) < 31 and z > -20 and z < 19: continue
		if z > 14 and absf(x) < 26 : continue
		add.call("tree_single_B" if r.randf() < .45 else "tree_single_A", x, z, r.randf_range(3.6,6.6))
	for i in 34: var z := r.randf_range(-40,22); add.call(["rock_single_A","rock_single_C","rock_single_E","rock_single_D"][i%4], r.randf_range(-45,45), z, r.randf_range(1.2,2.6) if absf(z) < 18 else r.randf_range(4,9))
	for i in 11: add.call(["mountain_A","mountain_B","mountain_C"][i%3], -60 + i*12 + r.randf()*5, -57 - r.randf()*7, r.randf_range(9,15), -1.0, 3.0)
	var cold := WorldData.cold(region)
	for n in by: add_child(Props.many(n, by[n], ("tree_snow" if cold else "tree_"+region if region in ["red","moor","slate","fen"] else "tree") if n.begins_with("tree") else "snow" if cold else region if region in ["red","slate"] else ""))
	var lord: String = Game.towns.get(Game.get_meta("siege_town",""),{}).get("fac","vale") if kind == "siege" else "vale"; var pal := Props.realm_pal(lord)
	var it := []
	var put := func(n: String, x: float, z: float, s: float, rot := 0.0): it.append([n, Transform3D(Basis(Vector3.UP, rot).scaled(Vector3.ONE*s), Vector3(x, gy(x,z)-.1, z))])
	match kind:
		"siege","home":
			var sx := 34.0 if kind == "siege" else -34.0; var ro := -PI/2 if kind == "siege" else PI/2
			for i in 9: put.call("wall_straight_gate" if i == 4 else "wall_straight", sx, (i-4)*9.6 - 6, 4.9, ro)
			for i in 5: put.call("tower_A_"+pal, sx, (i-2)*19.2 - 6 + (9.6 if i < 2 else -9.6 if i > 2 else 26), 4.4, ro)
			put.call("castle_"+pal, sx*1.55, -10, 9, ro)
			for i in 6: put.call(["home_A_","home_B_","church_"][i%3]+pal, sx*1.28, i*9 - 34, 4.2, ro)
		"yard":
			for i in 12: put.call("fence_wood_straight", -16.5 + i*3, -10.5, 2.6, PI/2); put.call("fence_wood_straight", -16.5 + i*3, 10.5, 2.6, PI/2)
			for i in 5: put.call(["barracks_blue","home_A_blue","blacksmith_blue","archeryrange_blue","tower_A_blue"][i], -20 + i*10, -19 - (i%2)*2, 5, PI*0)
			for i in 6: put.call(["target","weaponrack","barrel","crate_A_big","target","bucket_arrows"][i], -14 + i*5.4, -9.3, 2.6, 0.0)
		"barrow":
			for i in 9: put.call("tower_base_red", -26 + i*7.5, -22 - (i%3)*5, 2.6 + (i%3)*.7, i*1.1)
			for i in 3: put.call("destroyed", 36 + (i%2)*5, -14 + i*11, 8, i*1.0)
		_:
			for s in [-1,1]:
				for i in 4: put.call("tent", s*(32 + (i%2)*4), i*6.5 - 13, 4.0, PI/2*s)
				for i in 4: put.call(["barrel","crate_A_big","weaponrack","sack"][i], s*(29.5 + i%2), i*6 - 10, 3.0, i*1.3)
	if not it.is_empty(): var m := MeshInstance3D.new(); m.mesh = Props.weld(it); m.material_override = Props.realm_mat(lord, cold); add_child(m)
	for s in 2: for i in 2: var b := Props.banner(cols[s], 6.5, 2.4); var x: float = -24.0 if s == 0 else 24.0; var z := -7.0 + i*14; b.position = Vector3(x, gy(x,z), z); add_child(b)
	_grass(r)
	if cold:
		var w := World.new(); w._snow(); var sn := w.snow; w.remove_child(sn); w.free(); sn.position = Vector3(0,12,0); sn.emission_box_extents = Vector3(28,1,18); sn.amount = 380; sn.emitting = true; add_child(sn)

func _grass(r: RandomNumberGenerator):
	if Game.settings.quality == 0 or kind == "yard": return
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 5:
		var a := i*TAU/5 + .4; var d := Vector3(cos(a),0,sin(a)); var s := Vector3(-d.z,0,d.x)*.035
		for vv in [[d*.05-s,0.0],[d*.05+s,0.0],[d*.17+Vector3(0,.34+.1*(i%2),0),1.0]]: st.set_normal(Vector3.UP); st.set_uv(Vector2(0,vv[1])); st.add_vertex(vv[0])
	var sh := Shader.new(); sh.code = "shader_type spatial; render_mode cull_disabled, specular_disabled; varying vec3 c; varying float k;
void vertex(){ k=UV.y; c=INSTANCE_CUSTOM.rgb; vec3 o=MODEL_MATRIX[3].xyz; VERTEX.xz += k*vec2(.13,.07)*sin(TIME*2.2+o.x*.5+o.z*.3); NORMAL=vec3(0.0,1.0,0.0); }
void fragment(){ ALBEDO=pow(c,vec3(2.2))*(.55+.75*k); ROUGHNESS=1.0; NORMAL=normalize((VIEW_MATRIX*vec4(0.0,1.0,0.0,0.0)).xyz); }"
	var m := ShaderMaterial.new(); m.shader = sh; var n := 2600 if Game.settings.quality > 1 else 1500; if region in ["sand","ash","snow","slate"]: n /= 4
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_custom_data = true; mm.mesh = st.commit(); mm.instance_count = n
	var base: Color = {"vale":Color(.48,.62,.28),"wood":Color(.36,.54,.28),"sand":Color(.72,.66,.36),"red":Color(.72,.47,.24),"ash":Color(.62,.62,.58),"snow":Color(.66,.68,.62),"slate":Color(.38,.42,.32),"moor":Color(.62,.46,.66),"fen":Color(.36,.62,.50)}[region]
	for i in n:
		var x := r.randf_range(-36,36); var z := r.randf_range(-26,20)
		if noise_t.get_noise_2d(x*2.4, z*2.4) < -.08: x = r.randf_range(-36,36); z = r.randf_range(-26,-14)
		var s := r.randf_range(.8,1.9); mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, r.randf()*TAU).scaled(Vector3.ONE*s), Vector3(x, gy(x,z)-.02, z))); mm.set_instance_custom_data(i, base.lightened(r.randf()*.18).lerp(Color(.6,.6,.3), r.randf()*.25))
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(mi)

func _bars():
	var q := QuadMesh.new(); q.size = Vector2(1,.13); bars.transform_format = MultiMesh.TRANSFORM_3D; bars.use_custom_data = true; bars.mesh = q; bars.instance_count = 260; bars.visible_instance_count = 0; bars.custom_aabb = AABB(Vector3(-60,-5,-60),Vector3(120,40,120))
	var sh := Shader.new(); sh.code = "shader_type spatial; render_mode unshaded, shadows_disabled, depth_test_disabled; varying vec4 c; void vertex(){ c=INSTANCE_CUSTOM; MODELVIEW_MATRIX=VIEW_MATRIX*mat4(INV_VIEW_MATRIX[0],INV_VIEW_MATRIX[1],INV_VIEW_MATRIX[2],MODEL_MATRIX[3]); }
void fragment(){ float e=step(.05,UV.x)*step(UV.x,.95)*step(.2,UV.y)*step(UV.y,.8); float f=step((UV.x-.05)/.9,c.a); ALBEDO=mix(vec3(.02),mix(vec3(.05),pow(c.rgb,vec3(2.2)),f),e); ALPHA=.9; }"
	var m := ShaderMaterial.new(); m.shader = sh; m.render_priority = 3; var mi := MultiMeshInstance3D.new(); mi.multimesh = bars; mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; mi.custom_aabb = bars.custom_aabb; add_child(mi)

func _spawn(u):
	var n := Actor.new(u.h); add_child(n); n.ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL; A[u] = {"n":n,"p0":u.pos,"p1":u.pos,"lock":0.0,"dead":false,"adt":0.0,"t":0.0}
	n.position = Vector3(u.pos.x, gy(u.pos.x,u.pos.y), u.pos.y); n.rotation.y = atan2(u.face.x, u.face.y); n.play(Actor.idle_for(u.h)); n.ap.advance(randf()*2)

# ------------------------------------------------------------ frame
func _process(dt: float):
	if done: return
	dt = minf(dt, .08); frame += 1
	if skipping:
		if sim.fast(70): _finish()
		return
	var d := dt*speed
	if intro > 0:
		intro -= dt
		if intro <= 0:
			Sfx.play("shout", .9); if not sim.practice: Voice.bark(["b_wedge","b_charge","b_hold"].pick_random())
	elif not sim.over:
		acc += d
		while acc >= sim.DT:
			acc -= sim.DT
			for u in A: if u.alive: A[u].p0 = u.pos
			sim.step()
			for u in A: if u.alive: A[u].p1 = u.pos
			_events()
			if sim.over: break
	else:
		outro -= dt
		if outro <= 0: _finish(); return
	_actors(d); _bolts(d); fx.tick(d); _nums(d); _cam(dt); _hud_tick()

func _finish():
	done = true; Sfx.play("win" if sim.winner == 0 else "lose", 1.0); finished.emit(sim.result())

func _actors(d: float):
	var k := clampf(acc/sim.DT, 0, 1); var i := 0; var share := 1 if A.size() <= 44 else 2 if A.size() <= 100 else 3
	for u in A.keys():
		var a: Dictionary = A[u]; var n: Actor = a.n
		if a.dead:
			a.t += d
			if a.t < 1.8: n.ap.advance(d)
			elif a.t > 14 and A.size() > 60: n.position.y -= d*.25; if a.t > 18: n.queue_free(); A.erase(u)
			continue
		if u.gone: n.queue_free(); A.erase(u); continue
		var p: Vector2 = a.p0.lerp(a.p1, k); n.position = Vector3(p.x, gy(p.x,p.y), p.y)
		n.rotation.y = lerp_angle(n.rotation.y, atan2(u.face.x, u.face.y), minf(1, d*10))
		a.lock -= d
		if a.lock <= 0:
			var v: float = u.vel.length()
			if sim.over and sim.winner == u.side: n.play("Cheer")
			elif u.moving and v > .5: n.play("Running_A" if v > 2.7 else "Walking_A", clampf(v/(3.9 if v > 2.7 else 1.9), .6, 1.6))
			elif u.block > 0 and not u.w.ranged and (u.td < 4 or (not u.free and u.row == 0 and u.sq and u.sq.form == "wall" and u.td < 15)): n.play("Blocking")
			else: n.play(Actor.idle_for(u.h))
		# fewer animation updates per soldier when the field is crowded
		a.adt += d
		if (frame + u.id) % share == 0: n.ap.advance(a.adt); a.adt = 0
		if u.burn > 0 and randf() < d*9: fx.puff(n.position + Vector3(0,1,0), 1, Color(1,.45,.1)*1.6, .5, .5, 1.6, .5)
		if u.slow > 0 and randf() < d*4: fx.puff(n.position + Vector3(0,.8,0), 1, Color(.5,.85,1), .3, .5, .4, .7)
		if u.moving and u.vel.length() > 3 and randf() < d*1.6: fx.puff(n.position + Vector3(0,.1,0), 1, {"sand":Color(.8,.7,.5),"ash":Color(.92,.95,1)}.get(region, Color(.55,.48,.36)), .5, .4, .3, .8, false, 0.0)
		if i < 260 and (u.hp < u.maxhp*.995 or watch == u):
			bars.set_instance_transform(i, Transform3D(Basis(), n.position + Vector3(0,2.95,0))); var c: Color = Color(.42,.82,.40) if u.side == 0 and not u.ally else Color(.45,.70,.95) if u.side == 0 else Color(.90,.34,.28); c.a = u.hp/u.maxhp; bars.set_instance_custom_data(i, c); i += 1
	bars.visible_instance_count = i

func _snd(n: String, v := 1.0, gapms := 45):
	var t := Time.get_ticks_msec()
	if t - last_sound.get(n, 0) < gapms: return
	last_sound[n] = t; Sfx.play(n, v)

const ELEM := {"fire":Color(1.6,.62,.16),"frost":Color(.45,1.0,1.4),"storm":Color(.95,.75,1.7),"shadow":Color(.95,.3,1.5),"heal":Color(.55,1.3,.5)}
func head(u) -> Vector3: return Vector3(u.pos.x, gy(u.pos.x,u.pos.y)+1.25, u.pos.y)

func _events():
	for e in sim.ev:
		var u = e[1]; var a = A.get(u) if u is BattleSim.U else null
		match e[0]:
			"join": _spawn(u)
			"swing":
				if a == null: continue
				var s: String = u.w.skill; var an: String
				if s == "marksman": an = "2H_Ranged_Shoot"
				elif u.w.magic and u.w.ranged: an = "Spellcast_Raise" if u.w.type == "heal" else "Spellcast_Shoot"; _snd("cast", .5, 120)
				elif s == "twohand": an = ["2H_Melee_Attack_Chop","2H_Melee_Attack_Slice","2H_Melee_Attack_Spin"].pick_random()
				elif s == "polearm": an = "2H_Melee_Attack_Stab" if u.w.sweep < 2 else "2H_Melee_Attack_Slice"
				elif u.w.type == "pierce": an = "1H_Melee_Attack_Stab"
				else: an = ["1H_Melee_Attack_Chop","1H_Melee_Attack_Slice_Diagonal","1H_Melee_Attack_Slice_Horizontal"].pick_random()
				var L: float = a.n.ap.get_animation(an).length; var sp := clampf(L*.45/maxf(.1,e[2]), .9, 2.2); a.n.play(an, sp, true); a.lock = L/sp*.9
				if not u.w.ranged: _snd("swish%d" % (randi()%3), .45, 70)
			"shoot":
				var b: Dictionary = e[2]; _bolt(u, b)
			"hit":
				if a == null: continue
				var p := head(u); var ty: String = e[3]
				a.n.mi.set_instance_shader_parameter("flash", Color(1,.9,.8,.55)); a.fl = .1; get_tree().create_timer(.07).timeout.connect(func(): if is_instance_valid(a.n): a.n.mi.set_instance_shader_parameter("flash", Color(1,1,1,0)))
				if a.lock <= 0 and u.wind < 0 and e[2] > 6: a.n.play("Hit_A" if randf() < .5 else "Hit_B", 1.6, true); a.lock = .3
				if ELEM.has(ty): fx.puff(p, 5, ELEM[ty], .5, 2.2, 1.0, .5)
				else:
					fx.puff(p, 4, Color(.62,.10,.08) if u.h.kind == "human" else Color(.88,.85,.76), .22, 2.4, 1.6, .5, false, -9.0); fx.puff(p, 2, Color(1.3,1.1,.8), .35, .8, .2, .16)
					_snd(("clang%d" if u.heavy else "thud%d") % (randi()%3), .75)
				if e[4]: _num(p, str(int(e[2])), Color(1,.80,.32), 1.35); shake = maxf(shake, .12)
				elif e[2] > 9 and randf() < .4: _num(p, str(int(e[2])), Color(1,.95,.9) if u.side == 1 else Color(1,.6,.5), .85)
			"block":
				if a: a.n.play("Block_Hit", 1.4, true); a.lock = .35; fx.puff(head(u) + Vector3(u.face.x,0,u.face.y)*.5, 6, Color(1.6,1.2,.6), .16, 3, 1, .3); _snd("block", .7)
			"dodge": if a and a.lock <= 0: a.n.play("Dodge_Backward", 1.7, true); a.lock = .35
			"boom":
				var at := Vector3(e[1].x, gy(e[1].x,e[1].y)+.5, e[1].y); var c: Color = ELEM[e[2]]
				fx.puff(at, 24, c, e[3]*.55, e[3]*2.4, 2.2, .7); fx.puff(at, 8, Color(.25,.22,.22) if e[2] == "fire" else c, e[3]*.7, e[3], 1.2, 1.1, e[2] != "fire", .4); fx.flash(at + Vector3(0,1,0), c, 7); shake = maxf(shake, .2); _snd("boom" if e[2] == "fire" else "frost", .8)
			"arc": fx.arc(head(u), head(e[2]), ELEM.storm); fx.flash(head(e[2]), ELEM.storm, 4)
			"heal": if a: fx.puff(a.n.position + Vector3(0,.4,0), 8, ELEM.heal, .3, .7, 2.2, .9, true, 0.0); _snd("heal", .5, 250); if e[2] > 8: _num(head(u), "+%d" % int(e[2]), Color(.6,1,.55), .9)
			"die":
				if a == null: continue
				a.dead = true; a.t = 0.0; a.n.play("Death_A" if randf() < .5 else "Death_B", 1.2, true); a.n.shade(false); _snd("die", .7, 60)
				if u.h.kind != "human": fx.puff(head(u), 12, Color(.75,.35,1.4), .4, 1.4, 2.0, .9, true, 1.0)
				if u.side == 0 and not u.ally and not sim.practice: _say("%s has fallen" % u.h.name, UI.BAD)
				elif e[2] and e[2].side == 0 and not e[2].ally and u.lvl > 24: _say("%s fells %s" % [e[2].h.name, u.h.title], UI.GOLD)
				if watch == u: watch = null
			"rout": if u.side == 1 or not u.ally: _say("%s breaks and runs" % (u.h.name if u.side == 0 else "An enemy"), UI.DIM)
			"end": outro = 3.6; speed = 1.0; Sfx.play("shout", 1.0); _banner("Victory" if e[1] == 0 else "Defeat"); if not sim.practice: Voice.stop(); Voice.bark("b_win" if e[1] == 0 else "b_lose")
	sim.ev.clear()

func _bolt(u, b: Dictionary):
	var from := head(u) + Vector3(u.face.x,.15,u.face.y)*.7; var to: Vector3
	if u.w.type == "storm": fx.arc(from, head(b.to), ELEM.storm); fx.flash(head(b.to), ELEM.storm, 5); _snd("storm", .7, 90); return
	var n: Node3D
	if u.w.magic:
		var m := MeshInstance3D.new(); var s := SphereMesh.new(); s.radius = .17; s.height = .34; s.radial_segments = 8; s.rings = 4; m.mesh = s; var sm := StandardMaterial3D.new(); sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; sm.albedo_color = ELEM[u.w.type].lerp(Color(1.6,1.6,1.6), .45); m.material_override = sm; n = m; _snd("fire" if u.w.type == "fire" else "frost" if u.w.type != "heal" else "heal", .4, 160)
	else:
		n = MeshInstance3D.new(); n.mesh = _arrow(); _snd("twang", .6)
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(n); n.position = from; bolts.append({"n":n,"from":from,"b":b,"t":0.0,"mag":u.w.magic,"ty":u.w.type})
static var arrow_mesh: ArrayMesh
static func _arrow() -> ArrayMesh:
	if arrow_mesh: return arrow_mesh
	var p: Dictionary = Db.lib.parts["w_arrow"]; var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in p.i: st.set_normal(p.n[i]); st.set_uv(p.uv[i]); st.set_color(Color(1,1,1,0)); st.add_vertex(p.v[i]*1.25)
	arrow_mesh = st.commit(); arrow_mesh.surface_set_material(0, Look.material()); return arrow_mesh
func _bolts(d: float):
	for q in bolts.duplicate():
		q.t += d; var k: float = q.t/maxf(.03, q.b.dur); var tg = q.b.to
		var to: Vector3 = head(tg) if q.b.hit else Vector3(q.b.at.x, gy(q.b.at.x,q.b.at.y), q.b.at.y)
		if k >= 1.0:
			bolts.erase(q)
			if q.b.hit or q.mag: q.n.queue_free()
			else: q.n.position = to; get_tree().create_timer(6).timeout.connect(q.n.queue_free)
			continue
		var p: Vector3 = q.from.lerp(to, k); p.y += sin(k*PI)*(q.from.distance_to(to)*(.05 if q.mag else .07)); var dir: Vector3 = p - q.n.position
		if not q.mag and dir.length() > .001: q.n.basis = Basis(Quaternion(Vector3.UP, dir.normalized()))
		q.n.position = p
		if q.mag: fx.puff(p, 2, ELEM[q.ty], .38, .3, .2, .35, true, 0.0)

func _num(p: Vector3, s: String, c: Color, sz: float):
	var n: Array = numbers[num_i]; num_i = (num_i+1) % numbers.size(); n[0].text = s; n[0].modulate = c; n[0].position = p + Vector3(randf_range(-.3,.3),1.2,0); n[0].scale = Vector3.ONE*sz; n[0].visible = true; n[1] = .9
func _nums(d: float):
	for n in numbers: if n[1] > 0: n[1] -= d; n[0].position.y += d*1.5; n[0].modulate.a = clampf(n[1]*2.5,0,1); n[0].outline_modulate.a = n[0].modulate.a; n[0].visible = n[1] > 0

# ------------------------------------------------------------ camera
func _cam(dt: float):
	if intro > 0 and auto:
		var k := 1.0 - intro/2.6; k = k*k*(3-2*k); focus = Vector3(-10,1,0).lerp(Vector3(0,.6,(wide-1.0)*7.0), k); dist = lerpf(15, 31*wide, k); yaw = base_yaw + lerpf(.75, 0, k)
	elif watch and A.has(watch): focus = focus.lerp(A[watch].n.position + Vector3(0,1,0), minf(1, dt*5)); 
	elif auto:
		auto_t += dt; var c := Vector2(); var w := 0.0; var sp := 0.0
		for s in 2: for u in sim.live[s]:
			var q := 1.0 if u.target and u.target.pos.distance_to(u.pos) < 5 else .22
			c += u.pos*q; w += q
		if w > 0:
			c /= w
			for s in 2: for u in sim.live[s]: sp += u.pos.distance_to(c)
			sp /= maxf(1, sim.live[0].size()+sim.live[1].size()); focus = focus.lerp(Vector3(c.x,.8,c.y), 1.0-exp(-dt*1.3)); dist = lerpf(dist, clampf((11.5 + sp*1.75)*wide, 15, 32*wide) if not sim.over else 15.0, 1.0-exp(-dt*.8)); yaw = lerpf(yaw, base_yaw + sin(auto_t*.13)*.4, 1.0-exp(-dt))
	var pitch := .27 + dist*.0058; shake = maxf(0, shake - dt*.6)
	var o := Vector3(sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch))
	cam.position = focus + o*dist + Vector3(randf()-.5, randf()-.5, 0)*shake; cam.look_at(focus + Vector3(0,.4 + dist*.05,0))
	var hi: bool = Game.settings.quality > 1; sky.attrs.dof_blur_far_enabled = hi; sky.attrs.dof_blur_far_distance = dist*1.5; sky.attrs.dof_blur_far_transition = 26; sky.attrs.dof_blur_amount = .06

func _unhandled_input(e: InputEvent):
	if done or skipping: return
	if e is InputEventScreenTouch:
		if e.pressed:
			touches[e.index] = e.position; drag = 0
			if touches.size() == 2: pinch = _span()
		elif touches.has(e.index):
			touches.erase(e.index)
			if touches.is_empty() and drag < 14: _pick(e.position)
	elif e is InputEventScreenDrag and touches.has(e.index):
		touches[e.index] = e.position; drag += e.relative.length()
		if drag < 14: return
		intro = minf(intro, .01); auto = false; watch = null if touches.size() == 1 else watch
		if touches.size() == 1:
			var k := dist*.00085; var r := Vector3(cos(yaw),0,-sin(yaw)); var f := Vector3(sin(yaw),0,cos(yaw)); focus -= r*e.relative.x*k + f*e.relative.y*k*1.3; focus.x = clampf(focus.x,-28,28); focus.z = clampf(focus.z,-18,18)
		else:
			yaw -= e.relative.x*.003; var s := _span(); if pinch > 1: dist = clampf(dist*pinch/s, 8, 38*wide)
			pinch = s
		hud.auto.visible = true
	elif e is InputEventMouseButton and e.pressed and e.button_index in [4,5]: auto = false; hud.auto.visible = true; dist = clampf(dist*(.9 if e.button_index == 4 else 1.1), 8, 38*wide)
func _span() -> float: var v := touches.values(); return maxf(1, v[0].distance_to(v[1]))
func _pick(p: Vector2):
	var b = null; var bd := 80.0
	for u in A:
		if A[u].dead: continue
		var d := cam.unproject_position(A[u].n.position + Vector3(0,1.2,0)).distance_to(p)
		if d < bd: bd = d; b = u
	watch = b; auto = false if b else auto; hud.auto.visible = not auto

# ------------------------------------------------------------ hud
func _hud():
	add_child(ui); var root := UI.full(Control.new()); root.theme = UI.theme(); root.mouse_filter = Control.MOUSE_FILTER_IGNORE; ui.add_child(root); UI.safe(root); hud.root = root
	var top := UI.h([], 18); top.set_anchors_preset(Control.PRESET_TOP_WIDE); top.offset_left = 40; top.offset_right = -40; top.offset_top = 22; top.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(top)
	for s in 2:
		var n := UI.shadowed(UI.label(names[s], 27, UI.TEXT, "serif")); var c := UI.shadowed(UI.label("", 27, UI.TEXT, "bold")); var br: ProgressBar = UI.bar(1.0, cols[s].lightened(.12) if cols[s].s > .5 or s == 0 else Color(.80,.24,.18), 24); br.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if s == 0: br.fill_mode = ProgressBar.FILL_END_TO_BEGIN
		hud["n%d" % s] = c; hud["b%d" % s] = br
		var line := UI.h([n, UI.fill(), c] if s == 0 else [c, UI.fill(), n]); var fm := UI.shadowed(UI.label("", 21, UI.TEXT)); fm.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT if s == 0 else HORIZONTAL_ALIGNMENT_RIGHT; hud["f%d" % s] = fm; var col: Control = UI.grow(UI.v([line, br, fm], 4)); fm.mouse_filter = Control.MOUSE_FILTER_IGNORE; col.mouse_filter = Control.MOUSE_FILTER_IGNORE; line.mouse_filter = Control.MOUSE_FILTER_IGNORE; top.add_child(col)
		if s == 0: top.add_child(UI.icon("crossed-swords", 78))
	feed = UI.v([], 2); feed.set_anchors_preset(Control.PRESET_BOTTOM_LEFT); feed.offset_left = 40; feed.offset_bottom = -34; feed.grow_vertical = Control.GROW_DIRECTION_BEGIN; feed.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(feed)
	hud.auto = UI.button("Follow the fight", func(): auto = true; watch = null; hud.auto.visible = false, "eye-target"); hud.auto.visible = false
	hud.sp = UI.button("1×", func(): speed = {1.0:2.0,2.0:4.0,4.0:1.0}[speed]; hud.sp.text = "%d×" % int(speed), "fast-forward-button")
	hud.skip = UI.button("Skip to the end", _skip, "hourglass", true)
	var row := UI.h([hud.auto, hud.sp, hud.skip], 14); row.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT); row.offset_right = -40; row.offset_bottom = -30; row.grow_horizontal = Control.GROW_DIRECTION_BEGIN; row.grow_vertical = Control.GROW_DIRECTION_BEGIN; root.add_child(row)
	hud.watch = UI.shadowed(UI.label("", 24)); hud.watch.set_anchors_preset(Control.PRESET_CENTER_BOTTOM); hud.watch.offset_bottom = -110; hud.watch.grow_horizontal = Control.GROW_DIRECTION_BOTH; hud.watch.grow_vertical = Control.GROW_DIRECTION_BEGIN; hud.watch.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; root.add_child(hud.watch)
	if sim.practice:
		var tl := UI.para("", 27); tl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; var tp := UI.panel(tl, 16, "plate"); tp.set_anchors_preset(Control.PRESET_CENTER_TOP); tp.custom_minimum_size.x = 860; tp.offset_top = 96; tp.grow_horizontal = Control.GROW_DIRECTION_BOTH; tp.mouse_filter = Control.MOUSE_FILTER_IGNORE; root.add_child(tp); hud.tip = tl; hud.tipbox = tp
const TIPS := [[0.0,"You give no orders here. What your soldiers do was decided by how you armed and trained them."],[6.0,"Shields and spears form the line, two-handers a wedge beside it, duelists the wings. Crossbows and mages stand behind."],[13.0,"Every blow teaches. Swinging a sword raises One-Handed, being hit raises Toughness, blocking raises Shield."],[20.0,"Drag to look around, pinch to zoom, tap a soldier to follow them. Use 2x and 4x to hurry things along."],[27.0,"Skip jumps straight to the end. The outcome is the same whether you watch or not."],[36.0,""]]
var tip_t := 0.0
func _hud_tick():
	if hud.has("tip"):
		tip_t += get_process_delta_time()
		for t in TIPS: if tip_t >= t[0]: hud.tip.text = t[1]
		hud.tipbox.visible = hud.tip.text != "" and not sim.over
	for s in 2: hud["f%d" % s].text = "" if sim.over else sim.title(s)
	for s in 2: var n := sim.alive_n(s); hud["n%d" % s].text = "%d / %d" % [n, sim.start_n[s]]; hud["b%d" % s].value = lerpf(hud["b%d" % s].value, float(n)/maxf(1, sim.start_n[s]), .15)
	if watch and A.has(watch): hud.watch.text = "%s, %s\nLevel %d   %d / %d health   %d felled" % [watch.h.name, watch.h.title, watch.lvl, int(watch.hp), int(watch.maxhp), watch.kills]
	else: hud.watch.text = ""
func _say(t: String, c: Color):
	var l := UI.shadowed(UI.label(t, 24, c, "bold")); feed.add_child(l)
	if feed.get_child_count() > 5: feed.get_child(0).free()
	var tw := l.create_tween(); tw.tween_interval(5); tw.tween_property(l, "modulate:a", 0.0, .8); tw.tween_callback(l.queue_free)
func _banner(t: String):
	var l := UI.shadowed(UI.label(t, 120, UI.GOLD if t == "Victory" else UI.BAD, "serif")); l.set_anchors_preset(Control.PRESET_CENTER); l.grow_horizontal = Control.GROW_DIRECTION_BOTH; l.grow_vertical = Control.GROW_DIRECTION_BOTH; hud.root.add_child(l); l.modulate.a = 0; l.create_tween().tween_property(l, "modulate:a", 1.0, .6)
func _skip():
	skipping = true; hud.skip.disabled = true; _say("The dust settles...", UI.GOLD)
