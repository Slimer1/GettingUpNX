class_name Look
extends Object
## Builds a single skinned mesh for a Hero out of baked parts, recoloured per item.
## One mesh and one material per person keeps a hundred soldiers cheap on a phone.

static var cache := {}
static var mat: ShaderMaterial
static var skin_res: Skin
static var anims: AnimationLibrary
static var atlas: Texture2D

static func material() -> ShaderMaterial:
	if mat == null:
		atlas = load("res://assets/atlas.png")
		mat = ShaderMaterial.new(); mat.shader = load("res://shaders/char.gdshader"); mat.set_shader_parameter("atlas", atlas)
	return mat

static func bone(n: String) -> int:
	for i in Db.lib.bones.size():
		if Db.lib.bones[i][0] == n: return i
	return -1

static func skeleton() -> Skeleton3D:
	var s := Skeleton3D.new()
	for b in Db.lib.bones: s.add_bone(b[0])
	for i in Db.lib.bones.size():
		s.set_bone_parent(i, Db.lib.bones[i][1]); s.set_bone_rest(i, Db.lib.bones[i][2])
	s.reset_bone_poses()
	if skin_res == null: skin_res = s.create_skin_from_rest_transforms()
	return s

## [[part, bone or "", {class: Color}], ...]
static func recipe(h: Hero) -> Array:
	var o := []; var fc: Color = Db.FACTIONS[h.fac].color if h.fac != "player" else Game.banner
	var skin: Color = Db.SKIN[h.skin]; var hair: Color = Db.HAIR[h.hair]
	var linen := Color(.66,.58,.46)
	var base := {1:skin, 2:hair, 3:linen, 4:Db.M_IRON, 5:Color(.45,.30,.2)}
	var weap := func():
		for s in ["main","off"]:
			if not h.equip.has(s): continue
			var d := Db.item(h.equip[s].id)
			var c := {4:d.get("metal", Db.M_IRON), 3:fc, 5:Color(.42,.27,.18)}
			if d.get("magic", false):
				c[6] = d.glow; c["glow"] = d.glow
			if d.kind == "shield": c["paint"] = fc
			o.append([d.part, "handslot.r" if s == "main" else "handslot.l", c])
	if h.kind != "human":
		var K: String = {"minion":"Skeleton_Minion","rogue":"Skeleton_Rogue","warrior":"Skeleton_Warrior","mage":"Skeleton_Mage"}[h.kind]
		for p in Db.lib.parts:
			if p.begins_with(K + "_"): o.append([p, "", {6:Color(.72,.35,1.0), 3:fc}])
		weap.call()
		return o
	# head and helmet
	var helm = Db.item(h.equip.head.id) if h.equip.has("head") else null
	var hd := h.head
	if helm and helm.get("src","") == "Rogue": hd = "Rogue_Head_Hooded"
	o.append([hd, "", base.merged({3: helm.leather if helm and helm.src == "Rogue" and helm.mat == "cloth" else fc if helm else linen}, true)])
	if helm:
		var c := {4:helm.metal, 5:helm.leather, 3:fc, 2:helm.leather, 1:helm.leather}
		var part: String = helm.get("part", {"Knight":"Knight_Helmet","Barbarian":"Barbarian_Hat","Mage":"Mage_Hat"}.get(helm.src, ""))
		if part != "": o.append([part, "", c])
	if h.special == "king" or (h.special == "heir" and Game.flags.get("ending","") == "crowned" and helm == null): o.append(["Crown", "", {4:Db.M_GOLD, 3:Color(.8,.1,.15)}])
	for s in ["body","arms","legs"]:
		var src := "Rogue"; var c := base.duplicate()
		if h.equip.has(s):
			var d := Db.item(h.equip[s].id); src = d.src
			c.merge({4:d.metal, 5:d.leather, 3:(fc if d.mat != "cloth" else fc.lerp(linen, .7))}, true)
			if d.mat == "arch": c[3] = fc.darkened(.45)
		for p in {"body":["_Body"],"arms":["_ArmLeft","_ArmRight"],"legs":["_LegLeft","_LegRight"]}[s]: o.append([src + p, "", c])
	if h.equip.has("cape"): o.append([Db.item(h.equip.cape.id).part, "", {3:fc.darkened(.12),2:Color(.45,.36,.3),4:Db.M_GOLD,5:Color(.4,.3,.22)}])
	weap.call()
	return o

static func mesh(h: Hero) -> ArrayMesh:
	var r := recipe(h); var key := var_to_str(r).md5_text()
	if cache.has(key): return cache[key]
	if cache.size() > 260: cache.clear()
	var v := PackedVector3Array(); var n := PackedVector3Array(); var uv := PackedVector2Array(); var col := PackedColorArray()
	var b := PackedInt32Array(); var w := PackedFloat32Array(); var ix := PackedInt32Array()
	for e in r:
		if not Db.lib.parts.has(e[0]): push_warning("no part " + e[0]); continue
		var p: Dictionary = Db.lib.parts[e[0]]; var off := v.size(); var cnt: int = p.v.size()
		if e[1] == "": v.append_array(p.v); n.append_array(p.n); b.append_array(p.b); w.append_array(p.w)
		else:
			var bi := bone(e[1]); var x := Transform3D(); var q := bi
			while q >= 0: x = Db.lib.bones[q][2] * x; q = Db.lib.bones[q][1]
			v.append_array(x * p.v); n.append_array(Transform3D(x.basis, Vector3()) * p.n)
			var bb := PackedInt32Array(); bb.resize(cnt*4); var ww := PackedFloat32Array(); ww.resize(cnt*4)
			for i in cnt: bb[i*4] = bi; ww[i*4] = 1.0
			b.append_array(bb); w.append_array(ww)
		uv.append_array(p.uv)
		var lut := []; lut.resize(8)
		for c in 8:
			var k := Color(1,1,1,0)
			if e[2].has(c): k = e[2][c].srgb_to_linear(); k.a = .5 if c == 4 else 1.0 if c == 6 else .25
			lut[c] = k
		# enchanted blades: the metal itself glows a little
		if e[2].has("glow") and not e[0] in ["w_staff","w_wand","w_skeleton_staff"]: lut[4] = e[2].glow.lerp(Color.WHITE, .12).srgb_to_linear()*.6; lut[4].a = 1.0
		var cc := PackedColorArray(); cc.resize(cnt); var pc: PackedByteArray = p.c
		for i in cnt: cc[i] = lut[pc[i]]
		if e[0] == "w_wand" or e[0] == "w_skeleton_staff":   # light the tip
			var g: Color = e[2].get("glow", Color.WHITE).srgb_to_linear(); g.a = 1.0
			for i in cnt:
				if p.v[i].y > (.52 if e[0] == "w_wand" else .98): cc[i] = g
		col.append_array(cc)
		var pi: PackedInt32Array = p.i; var io := PackedInt32Array(); io.resize(pi.size())
		for i in pi.size(): io[i] = pi[i] + off
		ix.append_array(io)
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_COLOR] = col
	a[Mesh.ARRAY_BONES] = b; a[Mesh.ARRAY_WEIGHTS] = w; a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); m.surface_set_material(0, material())
	m.custom_aabb = AABB(Vector3(-2,-.5,-2), Vector3(4,4.5,4))
	cache[key] = m
	return m

## Static mesh of one item, for shop and inventory icons.
static func item_mesh(id: String) -> ArrayMesh:
	var d := Db.item(id); var h := Hero.new(); h.fac = "player"
	h.equip[d.slot] = {"id":id,"q":1}
	var names := []
	if d.slot in ["main","off"]: names = [d.part]
	elif d.slot == "cape": names = [d.part]
	elif d.slot == "head": names = [d.get("part", {"Knight":"Knight_Helmet","Barbarian":"Barbarian_Hat","Mage":"Mage_Hat","Rogue":"Rogue_Head_Hooded"}.get(d.src,""))]
	elif d.slot == "body": names = [d.src + "_Body"]
	elif d.slot == "arms": names = [d.src + "_ArmLeft", d.src + "_ArmRight"]
	else: names = [d.src + "_LegLeft", d.src + "_LegRight"]
	var st := SurfaceTool.new(); st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for e in recipe(h):
		if not e[0] in names: continue
		var p: Dictionary = Db.lib.parts[e[0]]
		for i in p.i:
			var c: int = p.c[i]; var k := Color(1,1,1,0)
			if e[2].has(c): k = e[2][c].srgb_to_linear(); k.a = .5 if c == 4 else 1.0 if c == 6 else .25
			if c == 4 and e[2].has("glow"): k = e[2].glow.lerp(Color.WHITE, .12).srgb_to_linear()*.6; k.a = 1.0
			if (e[0] == "w_wand" and p.v[i].y > .52) or (e[0] == "w_skeleton_staff" and p.v[i].y > .98): k = e[2].glow.srgb_to_linear(); k.a = 1.0
			if d.slot == "head" and names[0] == "Rogue_Head_Hooded" and c in [1,2]: continue
			st.set_normal(p.n[i]); st.set_uv(p.uv[i]); st.set_color(k); st.add_vertex(p.v[i])
	var m := st.commit(); m.surface_set_material(0, material())
	return m
