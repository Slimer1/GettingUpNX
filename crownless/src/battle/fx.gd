class_name Fx
extends Node3D
## All battle particles in one draw call, plus bolts, arcs and bursts.
const MAX := 700
var mm := MultiMesh.new(); var P: Array = []
var arcs: Array = []; var arc_mi := MeshInstance3D.new(); var im := ImmediateMesh.new()
var lights: Array = []
func _ready():
	var q := QuadMesh.new(); q.size = Vector2.ONE
	mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = true; mm.mesh = q; mm.instance_count = MAX; mm.visible_instance_count = 0
	var sh := Shader.new(); sh.code = "shader_type spatial; render_mode unshaded, blend_premul_alpha, depth_draw_never, shadows_disabled, cull_disabled; varying vec4 c;
void vertex(){ c=COLOR; float s=length(MODEL_MATRIX[0].xyz); MODELVIEW_MATRIX = VIEW_MATRIX*mat4(INV_VIEW_MATRIX[0]*s,INV_VIEW_MATRIX[1]*s,INV_VIEW_MATRIX[2]*s,MODEL_MATRIX[3]); }
void fragment(){ float d=length(UV-.5)*2.0; float a=smoothstep(1.0,.25,d); a*=a; float solid=step(0.0,c.a); float al=abs(c.a); ALBEDO=c.rgb*a*al; ALPHA=a*al*solid; }"
	var m := ShaderMaterial.new(); m.shader = sh; var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = m; mi.custom_aabb = AABB(Vector3(-60,-5,-60), Vector3(120,40,120)); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(mi)
	mm.custom_aabb = mi.custom_aabb
	var am := StandardMaterial3D.new(); am.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; am.vertex_color_use_as_albedo = true; am.blend_mode = BaseMaterial3D.BLEND_MODE_ADD; am.cull_mode = BaseMaterial3D.CULL_DISABLED; am.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	arc_mi.mesh = im; arc_mi.material_override = am; arc_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(arc_mi)
	for i in 3:
		var l := OmniLight3D.new(); l.omni_range = 9; l.light_energy = 0; add_child(l); lights.append(l)
## glow=true adds light, false covers like smoke or dust
func puff(p: Vector3, n: int, col: Color, size := .4, spread := 1.5, up := 1.0, life := .6, glow := true, grav := -3.0):
	for i in n:
		if P.size() >= MAX: return
		var v := Vector3(randf_range(-1,1), randf_range(-.3,1), randf_range(-1,1))*spread; v.y += up
		P.append([p + v*.05, v, 0.0, life*randf_range(.6,1.2), size*randf_range(.6,1.3), col, glow, grav])
func flash(p: Vector3, col: Color, e := 5.0):
	var l: OmniLight3D = lights.pop_front(); lights.append(l); l.position = p; l.light_color = col; l.light_energy = e
func arc(a: Vector3, b: Vector3, col: Color): arcs.append([a, b, col, .22])
func tick(dt: float):
	for l in lights: l.light_energy = maxf(0, l.light_energy - dt*16)
	var i := 0
	while i < P.size():
		var q: Array = P[i]; q[2] += dt
		if q[2] >= q[3]: P[i] = P[-1]; P.pop_back(); continue
		q[1].y += q[7]*dt; q[0] += q[1]*dt; q[1] *= 1.0 - dt*1.8
		var k: float = q[2]/q[3]; var s: float = q[4]*(1.0 - k*.7 if q[6] else .6 + k*1.3); var c: Color = q[5]; c.a = (1.0-k)*(-1.0 if q[6] else .55)
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE*s), q[0])); mm.set_instance_color(i, c); i += 1
	mm.visible_instance_count = P.size()
	im.clear_surfaces()
	arcs = arcs.filter(func(x): x[3] -= dt; return x[3] > 0)
	if arcs.is_empty(): return
	im.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	var cam := get_viewport().get_camera_3d(); var vd := cam.global_basis.z
	for x in arcs:
		var a: Vector3 = x[0]; var b: Vector3 = x[1]; var pr := a; var n := 7
		for j in range(1, n+1):
			var q := a.lerp(b, float(j)/n) + (Vector3(randf_range(-1,1),randf_range(-1,1),randf_range(-1,1))*.32 if j < n else Vector3.ZERO)
			for w in [[.16, Color(x[2],.35)],[.05, Color(1,1,1,.95)]]:
				var o: Vector3 = (q-pr).cross(vd).normalized()*float(w[0]); im.surface_set_color(w[1])
				for vv in [pr-o, pr+o, q+o, pr-o, q+o, q-o]: im.surface_add_vertex(vv)
			pr = q
	im.surface_end()
