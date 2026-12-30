shader_type spatial;
render_mode cull_disabled;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic; uniform vec3 amb = vec3(.3); uniform float glow = 0.0;
void fragment() { vec4 t = texture(tex, UV); if (t.a < .3) discard; ALBEDO = t.rgb; ROUGHNESS = .8; EMISSION = t.rgb * (amb + glow); }
