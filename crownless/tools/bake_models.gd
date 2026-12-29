extends SceneTree
## Bakes the CC0 KayKit packs into compact game resources.
## Usage: xvfb-run godot --path crownless -s tools/bake_models.gd -- <folder with the three KayKit repos>
const NB := 23
const ANIMS := ["1H_Melee_Attack_Chop","1H_Melee_Attack_Slice_Diagonal","1H_Melee_Attack_Slice_Horizontal","1H_Melee_Attack_Stab",
"1H_Ranged_Shoot","2H_Melee_Attack_Chop","2H_Melee_Attack_Slice","2H_Melee_Attack_Spin","2H_Melee_Attack_Stab","2H_Melee_Idle",
"2H_Ranged_Aiming","2H_Ranged_Reload","2H_Ranged_Shoot","Block","Block_Hit","Blocking","Cheer","Death_A","Death_B","Dodge_Backward",
"Hit_A","Hit_B","Idle","Running_A","Running_B","Sit_Chair_Idle","Spellcast_Long","Spellcast_Raise","Spellcast_Shoot","Walking_A","Walking_B","Interact","Unarmed_Melee_Attack_Punch_A"]
const LOOPS := ["2H_Melee_Idle","2H_Ranged_Aiming","Blocking","Cheer","Idle","Running_A","Running_B","Sit_Chair_Idle","Walking_A","Walking_B"]
# atlas slot per source palette
const PAL := ["knight","barbarian","rogue","mage","skeleton","hex"]
# palette cell (col,row) -> tint class. 1 skin, 2 hair, 3 cloth, 4 metal, 5 leather, 6 glow
const CLS := {
 "knight": {"00":1,"10":2,"30":4,"40":4,"70":4,"01":3,"22":3,"21":4,"31":4,"71":4,"50":5,"60":5,"51":5,"61":5,"32":5},
 "barbarian": {"00":1,"10":2,"30":4,"40":4,"01":3,"11":3,"22":3,"31":4,"50":5,"60":5,"51":5,"61":5},
 "rogue": {"00":1,"10":2,"30":4,"40":4,"01":3,"11":3,"12":3,"21":4,"31":4,"41":4,"50":5,"60":5,"51":5,"61":5,"71":5,"22":6,"03":6},
 "mage": {"00":1,"10":2,"30":4,"40":4,"01":3,"11":3,"21":3,"71":3,"12":3,"22":3,"31":4,"41":4,"50":5,"60":5,"51":5,"62":6},
 "skeleton": {"30":4,"40":4,"31":4,"41":4,"71":3,"12":3,"22":3,"50":5,"60":5,"51":5,"61":5,"73":6},
 "hex": {}}
var lib: PartLib
var rest := []
var root3 := Node3D.new()

func _initialize():
	var src: String = OS.get_cmdline_user_args()[0]
	lib = load("res://src/part_lib.gd").new()
	root.add_child(root3)
	var adv := src + "/kaykit-character-pack-adventures-1.0/addons/kaykit_character_pack_adventures/"
	var ske := src + "/kaykit-character-pack-skeletons-1.0/addons/kaykit_character_pack_skeletons/"
	var hexp := src + "/kaykit-medieval-hexagon-pack-1.0/addons/kaykit_medieval_hexagon_pack/"
	atlas([adv+"Textures/knight_texture.png",adv+"Textures/barbarian_texture.png",adv+"Textures/rogue_texture.png",adv+"Textures/mage_texture.png",ske+"Textures/skeleton_texture.png",hexp+"Textures/hexagons_medieval.png"])
	for c in ["Knight","Barbarian","Rogue","Rogue_Hooded","Mage"]:
		character(adv+"Characters/gltf/%s.glb" % c, {"Rogue_Hooded":"rogue"}.get(c, c.to_lower()), c == "Knight")
	for c in ["Warrior","Mage","Rogue","Minion"]:
		character(ske+"Characters/gltf/Skeleton_%s.glb" % c, "skeleton", false)
	for d in [adv+"Assets/gltf/", ske+"Assets/gltf/"]:
		for f in DirAccess.get_files_at(d):
			if f.ends_with(".gltf"): weapon(d+f)
	extra_weapons()
	crown()
	walk(hexp+"Assets/gltf/")
	print("parts ", lib.parts.size(), " props ", lib.props.size())
	ResourceSaver.save(lib, "res://gen/models.res", ResourceSaver.FLAG_COMPRESS)
	quit()

func atlas(files: Array):
	var im := Image.create(512, 768, false, Image.FORMAT_RGB8)
	for i in 6:
		var t := Image.load_from_file(files[i]); t.convert(Image.FORMAT_RGB8); t.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		im.blit_rect(t, Rect2i(0,0,256,256), Vector2i((i%2)*256, (i/2)*256))
	im.save_png("res://assets/atlas.png")

func gltf(f: String) -> Node:
	var d := GLTFDocument.new(); var s := GLTFState.new()
	d.append_from_file(f, s)
	var n := d.generate_scene(s, 30.0, true, false)
	root3.add_child(n)
	return n

func pal_of(m: MeshInstance3D, s: int, dflt: String) -> String:
	var mt = m.mesh.surface_get_material(s)
	if mt and mt.resource_name:
		for p in PAL:
			if mt.resource_name.to_lower().begins_with(p): return p
	return dflt

func fresh() -> Dictionary:
	return {"v":PackedVector3Array(),"n":PackedVector3Array(),"uv":PackedVector2Array(),"b":PackedInt32Array(),"w":PackedFloat32Array(),"c":PackedByteArray(),"i":PackedInt32Array()}

func add_surf(o: Dictionary, m: MeshInstance3D, xf: Transform3D, pal: String, rigid := -1, bmap := []):
	for s in m.mesh.get_surface_count():
		var p := pal_of(m, s, pal)
		var a: Array = m.mesh.surface_get_arrays(s)
		var base: int = o.v.size()
		var pi := PAL.find(p)
		var glow: bool = m.mesh.surface_get_material(s) and m.mesh.surface_get_material(s).resource_name == "Glow"
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]; var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		var u: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
		var nb := xf.basis.inverse().transposed()
		for k in v.size():
			o.v.append(xf * v[k]); o.n.append((nb * n[k]).normalized())
			var q := Vector2(fposmod(u[k].x, 1.0), fposmod(u[k].y, 1.0))
			var cell := "%d%d" % [int(q.x*8), int(q.y*4)]
			o.c.append(6 if glow else int(CLS[p].get(cell, 0)))
			q = q.clamp(Vector2(.004,.004), Vector2(.996,.996))
			o.uv.append(Vector2((pi%2 + q.x)/2.0, (pi/2 + q.y)/3.0))
			if rigid >= 0:
				o.b.append_array([rigid,0,0,0]); o.w.append_array([1.0,0,0,0])
			elif rigid == -1:
				for j in 4:
					var bi: int = bmap[a[Mesh.ARRAY_BONES][k*4+j]]
					var w: float = a[Mesh.ARRAY_WEIGHTS][k*4+j]
					o.b.append(bi if bi < NB else 0); o.w.append(w)
					if bi >= NB and w > .01: push_warning("vertex on control bone")
		for ix in a[Mesh.ARRAY_INDEX]: o.i.append(base + ix)

func find_all(n: Node, cls: String, out := []) -> Array:
	if n.is_class(cls): out.append(n)
	for c in n.get_children(): find_all(c, cls, out)
	return out

func character(f: String, pal: String, primary: bool):
	var n := gltf(f)
	var sk: Skeleton3D = find_all(n, "Skeleton3D")[0]
	if primary:
		for i in NB: lib.bones.append([sk.get_bone_name(i), sk.get_bone_parent(i), sk.get_bone_rest(i)]); rest.append(sk.get_bone_global_rest(i))
		anims(find_all(n, "AnimationPlayer")[0], sk)
	for m: MeshInstance3D in find_all(n, "MeshInstance3D"):
		var o := fresh()
		if m.skin:
			var bmap := []
			for b in m.skin.get_bind_count():
				var bn := m.skin.get_bind_name(b)
				var bi := sk.find_bone(bn) if bn != &"" else m.skin.get_bind_bone(b)
				bmap.append(bi)
				if bi < NB and not (rest[bi] * m.skin.get_bind_pose(b)).is_equal_approx(Transform3D()):
					var e: Transform3D = rest[bi] * m.skin.get_bind_pose(b)
					if e.origin.length() > .002: print("bind differs ", m.name, " ", sk.get_bone_name(bi), " ", e.origin)
			add_surf(o, m, Transform3D(), pal, -1, bmap)
		else:
			var p = m.get_parent()
			while p and not p is BoneAttachment3D: p = p.get_parent()
			if p == null: continue
			if String(p.bone_name).begins_with("handslot"): continue
			var bi := sk.find_bone(p.bone_name)
			var rel := Transform3D(); var q: Node3D = m
			while q != p: rel = q.transform * rel; q = q.get_parent()
			add_surf(o, m, rest[bi] * rel, pal, bi)
		lib.parts[String(m.name)] = o
	n.free()

func anims(ap: AnimationPlayer, sk: Skeleton3D):
	var al := AnimationLibrary.new()
	for a in ANIMS:
		if not ap.has_animation(a): print("missing anim ", a); continue
		var an: Animation = ap.get_animation(a).duplicate(true)
		for t in range(an.get_track_count()-1, -1, -1):
			var bn := String(an.track_get_path(t).get_concatenated_subnames())
			var bi := sk.find_bone(bn)
			if bi < 0 or bi >= NB or an.track_get_type(t) == Animation.TYPE_SCALE_3D: an.remove_track(t); continue
			an.track_set_path(t, NodePath(".:" + bn))
		an.loop_mode = Animation.LOOP_LINEAR if a in LOOPS else Animation.LOOP_NONE
		an.optimize(.002, .01)
		al.add_animation(a, an)
	ResourceSaver.save(al, "res://gen/anims.res", ResourceSaver.FLAG_COMPRESS)

func weapon(f: String):
	var n := gltf(f); var o := fresh()
	var pal := "skeleton" if f.get_file().begins_with("Skeleton") else "knight"
	for m in find_all(n, "MeshInstance3D"):
		var xf := Transform3D(); var q = m
		while q != n: xf = q.transform * xf; q = q.get_parent()
		add_surf(o, m, xf, pal, -2)
	var bb := AABB(o.v[0], Vector3())
	for v in o.v: bb = bb.expand(v)
	print(f.get_file().get_basename(), " ", bb)
	lib.parts["w_" + f.get_file().get_basename().to_lower()] = o
	n.free()

func prim(o: Dictionary, mesh: PrimitiveMesh, xf: Transform3D, uv: Vector2, cls: int):
	var a := mesh.get_mesh_arrays(); var base: int = o.v.size()
	var hi := -1e9; var lo := 1e9
	for v in a[0]: hi = maxf(hi, v.y); lo = minf(lo, v.y)
	for k in a[0].size():
		o.v.append(xf * a[0][k]); o.n.append((xf.basis.inverse().transposed() * a[1][k]).normalized()); o.c.append(cls)
		var t: float = 1.0 - (a[0][k].y - lo) / maxf(hi - lo, .001)
		o.uv.append(Vector2((uv.x + .4)/16.0, (uv.y + .1 + t*.75)/12.0))
	for ix in a[Mesh.ARRAY_INDEX]: o.i.append(base + ix)

func cyl(r0: float, r1: float, h: float, seg := 8) -> CylinderMesh:
	var c := CylinderMesh.new(); c.top_radius = r1; c.bottom_radius = r0; c.height = h; c.radial_segments = seg; c.rings = 1; return c

func extra_weapons():
	var T := func(x,y,z, b := Basis()): return Transform3D(b, Vector3(x,y,z))
	var flat := Basis().scaled(Vector3(1,1,.35))
	# spear
	var o := fresh()
	prim(o, cyl(.035,.035,2.3), T.call(0,.45,0), Vector2(6,0), 5)
	prim(o, cyl(.075,.05,.14), T.call(0,1.6,0), Vector2(4,1), 4)
	prim(o, cyl(.12,0,.5,4), T.call(0,1.9,0,flat), Vector2(3,0), 4)
	prim(o, cyl(0,.12,.12,4), T.call(0,1.6,0,flat), Vector2(3,0), 4)
	lib.parts["w_spear"] = o
	# halberd
	o = fresh()
	prim(o, cyl(.04,.04,2.4), T.call(0,.45,0), Vector2(6,0), 5)
	prim(o, cyl(.1,0,.55,4), T.call(0,1.95,0,flat), Vector2(3,0), 4)
	var box := PrismMesh.new(); box.size = Vector3(.55,.42,.06)
	prim(o, box, T.call(.24,1.42,0,Basis(Vector3(0,0,1), PI/2)), Vector2(3,0), 4)
	prim(o, cyl(.09,0,.32,4), T.call(-.18,1.42,0,Basis(Vector3(0,0,1), PI/2) * flat), Vector2(3,0), 4)
	lib.parts["w_halberd"] = o
	# mace and maul
	for big in [false, true]:
		o = fresh(); var k := 1.5 if big else 1.0; var h := 1.7 if big else .8
		prim(o, cyl(.045,.045,h), T.call(0,h*.5-.2,0), Vector2(6,0), 5)
		var sp := SphereMesh.new(); sp.radius = .17*k; sp.height = .34*k; sp.radial_segments = 8; sp.rings = 4
		var top := h - .12
		prim(o, sp, T.call(0,top,0), Vector2(4,0), 4)
		for j in 6:
			var b := Basis(Vector3.UP, j*TAU/6.0) * Basis(Vector3(0,0,1), -PI/2)
			prim(o, cyl(.055*k,0,.16*k,5), Transform3D(b, Vector3(0,top,0) + b * Vector3(0,.2*k,0)), Vector2(3,0), 4)
		prim(o, cyl(.055*k,0,.18*k,5), T.call(0,top+.22*k,0), Vector2(3,0), 4)
		lib.parts["w_maul" if big else "w_mace"] = o

func crown():
	var o := fresh(); var hd: PackedVector3Array = lib.parts["Barbarian_Head"].v; var bb := AABB(hd[0], Vector3())
	for q in hd: bb = bb.expand(q)
	var c := bb.get_center(); var y := bb.end.y - bb.size.y*.20; var r := 0.0
	for q in hd: if absf(q.y - y) < .06: r = maxf(r, Vector2(q.x-c.x, q.z-c.z).length())
	r += .02; print("crown r ", r, " y ", y)
	var t := TorusMesh.new(); t.inner_radius = r - .05; t.outer_radius = r + .05; t.rings = 20; t.ring_segments = 6
	for k in 3: prim(o, t, Transform3D(Basis(), Vector3(c.x, y + k*.055, c.z)), Vector2(4,1), 4)
	for k in 8:
		var a := k*TAU/8; var p := Vector3(c.x + cos(a)*r, y, c.z + sin(a)*r)
		prim(o, cyl(.12,.0,.26,4), Transform3D(Basis(), p + Vector3(0,.24,0)), Vector2(4,1), 4)
		var s := SphereMesh.new(); s.radius = .045; s.height = .09; s.radial_segments = 6; s.rings = 3
		prim(o, s, Transform3D(Basis(), p + Vector3(0,.39,0)), Vector2(0,1), 3)
	var hb := -1
	for i in lib.bones.size(): if lib.bones[i][0] == "head": hb = i
	for q in o.v.size(): o.b.append_array([hb,0,0,0]); o.w.append_array([1.0,0,0,0])
	lib.parts["Crown"] = o

func walk(d: String):
	for s in DirAccess.get_directories_at(d): walk(d + s + "/")
	for f in DirAccess.get_files_at(d):
		if not f.ends_with(".gltf") or "tiles/" in d: continue
		var n := gltf(d + f); var o := fresh()
		for m in find_all(n, "MeshInstance3D"):
			var xf := Transform3D(); var q = m
			while q != n: xf = q.transform * xf; q = q.get_parent()
			add_surf(o, m, xf, "hex", -2)
		n.free()
		var a := []; a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = o.v; a[Mesh.ARRAY_NORMAL] = o.n; a[Mesh.ARRAY_TEX_UV] = o.uv; a[Mesh.ARRAY_INDEX] = o.i
		var am := ArrayMesh.new(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var nm := f.get_basename().trim_prefix("building_")
		lib.props[nm] = am
		if "nature" in d or "neutral" in d: print("prop ", nm, " ", am.get_aabb().size.snapped(Vector3.ONE*.01), " y0 ", snappedf(am.get_aabb().position.y,.01), " t", o.i.size()/3)
