shader_type spatial;
render_mode unshaded, depth_draw_never, shadows_disabled, cull_disabled;
//VARIANT
#include "ports.gdshaderinc"
varying float s; varying vec3 vW; void vertex() { s = CUSTOM0.x; VERTEX.y += .004; vW = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz; }
void fragment() {
#ifdef PORTS
	if (shut_out(vW, CAMERA_POSITION_WORLD)) discard;
#endif
	ALBEDO = vec3(.02, .02, .03); ALPHA = s * s * .5 * (reveal > 50. ? 1. : 1. - smoothstep(reveal * 17. - 5., reveal * 17. - 3., distance(vW, origin))); }
