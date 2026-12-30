shader_type spatial;
render_mode cull_disabled;
//VARIANT
#include "ports.gdshaderinc"
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic; uniform vec3 amb = vec3(.3); uniform float glow = 0.; varying vec3 vW;
void vertex() { vW = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz; }
void fragment() {
#ifdef PORTS
	if (shut_out(vW, CAMERA_POSITION_WORLD)) discard;
#endif
	vec4 t = texture(tex, UV); if (t.a < .3) discard; float w = reveal > 50. ? 1. : 1. - smoothstep(-.2, .2, distance(vW, origin) - reveal * 17. + 3.); vec2 g = UV * vec2(textureSize(tex, 0)); float gr = fract(sin(dot(floor(g * .8), vec2(12.99, 78.23))) * 43758.5); vec3 c = mix(vec3(.80, .79, .72), t.rgb * (.95 + .08 * gr), w); ALBEDO = c; ROUGHNESS = .7; EMISSION = c * (amb + glow * w); }
