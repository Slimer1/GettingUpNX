class_name Sky3
extends Node3D
## Sun, moon, fog and tone. One place decides how the hour looks.
var sun := DirectionalLight3D.new(); var we := WorldEnvironment.new(); var env := Environment.new()
var attrs := CameraAttributesPractical.new()
# hour, sun colour, energy, ambient, ambient energy, fog, pitch
const KEYS := [
	[0.0, Color(.50,.62,1.0), .75, Color(.30,.38,.62), .75, Color(.10,.14,.24), 52.0],
	[4.8, Color(.50,.62,1.0), .50, Color(.32,.38,.60), .75, Color(.13,.16,.26), 40.0],
	[6.2, Color(1.0,.62,.38), .95, Color(.58,.52,.62), .75, Color(.72,.56,.52), 14.0],
	[8.5, Color(1.0,.88,.70), 1.45, Color(.62,.70,.84), .72, Color(.72,.78,.84), 34.0],
	[13.0, Color(1.0,.95,.86), 1.65, Color(.64,.74,.90), .72, Color(.70,.80,.90), 56.0],
	[17.0, Color(1.0,.84,.60), 1.55, Color(.64,.68,.80), .72, Color(.80,.76,.72), 36.0],
	[19.2, Color(1.0,.52,.28), 1.10, Color(.56,.46,.60), .75, Color(.74,.46,.40), 13.0],
	[20.8, Color(.52,.58,.95), .50, Color(.34,.36,.60), .78, Color(.18,.18,.32), 34.0],
	[24.0, Color(.50,.62,1.0), .75, Color(.30,.38,.62), .75, Color(.10,.14,.24), 52.0]]
var dark := 0.0
func _init():
	sun.shadow_enabled = true; sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.shadow_blur = 1.2; sun.shadow_bias = .06; sun.shadow_normal_bias = 1.2; add_child(sun)
	env.background_mode = Environment.BG_COLOR; env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_ACES; env.tonemap_exposure = 1.12; env.tonemap_white = 5.0
	env.fog_enabled = true; env.fog_mode = Environment.FOG_MODE_DEPTH; env.fog_density = 1.0; env.fog_sky_affect = 0.0
	env.glow_enabled = true; env.glow_intensity = .55; env.glow_bloom = .04; env.glow_hdr_threshold = 1.05; env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.adjustment_enabled = true; env.adjustment_saturation = 1.0; env.adjustment_contrast = 1.05
	we.environment = env; we.camera_attributes = attrs; add_child(we)
func fog(a: float, b: float): env.fog_depth_begin = a; env.fog_depth_end = b; env.fog_depth_curve = 1.3
func at(h: float, yaw := -38.0):
	h = fposmod(h, 24.0); var i := 0
	while i < KEYS.size()-2 and KEYS[i+1][0] <= h: i += 1
	var a: Array = KEYS[i]; var b: Array = KEYS[i+1]; var k: float = (h - a[0])/(b[0]-a[0])
	sun.light_color = a[1].lerp(b[1], k); sun.light_energy = lerpf(a[2], b[2], k); env.ambient_light_color = a[3].lerp(b[3], k); env.ambient_light_energy = lerpf(a[4], b[4], k)
	var f: Color = a[5].lerp(b[5], k); env.fog_light_color = f; env.background_color = f
	sun.rotation_degrees = Vector3(-lerpf(a[6], b[6], k), yaw + (h-12.0)*2.5, 0)
	dark = 1.0 - smoothstep(5.2, 7.0, h) if h < 12 else smoothstep(18.6, 20.6, h)
func quality(q: int, shadow_dist: float):
	sun.directional_shadow_max_distance = shadow_dist; env.glow_enabled = q > 0
	sun.shadow_enabled = true; sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if q == 0 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
