shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
uniform vec3 tint = vec3(1., .9, .7); uniform float power = .1; uniform float pool = 0.; varying float d; uniform sampler2D noise_tex : repeat_enable;
void vertex() { d = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.)).z; }
void fragment() { vec2 e = smoothstep(vec2(0.), vec2(.28), UV) * smoothstep(vec2(0.), vec2(.28), 1. - UV); float a = pool > .5 ? e.x * e.y : e.x * (1. - UV.y) * (.6 + .6 * texture(noise_tex, vec2(UV.x * .35, UV.y * .1 + TIME * .006)).g); ALBEDO = tint * a * power * smoothstep(.2, 2., d); }
