shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
//VARIANT
#include "ports.gdshaderinc"
uniform float px = 1.; varying float fade; varying vec3 vW; varying vec3 ink;
void vertex() { // a pen line: a strip that always faces you, and that gets drawn from the end nearest the door
	vec3 A = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz, B = (MODEL_MATRIX * vec4(CUSTOM0.xyz, 1.)).xyz; float sd = sign(CUSTOM0.w), g = 1., wet = 0.;
	if (reveal < 50.) { float dA = distance(A, origin), dB = distance(B, origin); bool first = dA < dB || (dA == dB && A.x + A.y + A.z < B.x + B.y + B.z); vec3 S = first ? A : B, F = first ? B : A; float R = reveal * 26. - .5, l = distance(S, F), d = min(dA, dB); g = clamp((R - d) / (l + .6), 0., 1.); vec3 u = (F - S) / max(l, 1e-4); wet = clamp(1. - (R - d - l) * .16, 0., 1.); vec3 q = mix(S, F, g) + u * .16 * wet * step(.99, g), p = S - u * .08 * wet; A = first ? p : q; B = first ? q : p; }
	vW = A; vec4 a = VIEW_MATRIX * vec4(A, 1.), b = VIEW_MATRIX * vec4(B, 1.); float nz = -.06; vec4 p = a; if (a.z > nz && b.z < nz) p = mix(a, b, (nz - a.z) / (b.z - a.z)); else if (b.z > nz && a.z < nz) b = mix(b, a, (nz - b.z) / (a.z - b.z)); float gone = max(step(nz, a.z) * step(nz, b.z), step(g, 0.));
	p.xyz *= .9982; b.xyz *= .9982; vec4 P = PROJECTION_MATRIX * p, Q = PROJECTION_MATRIX * b; vec2 d = (Q.xy / Q.w - P.xy / P.w) * VIEWPORT_SIZE; float l = length(d); d = l > .0001 ? d / l : vec2(1., 0.);
	float dist = -p.z, w = abs(CUSTOM0.w) * px * clamp(5. / max(dist, .1), .4, 1.5) * (1. + wet * .5); P.xy += vec2(-d.y, d.x) * sd * w / VIEWPORT_SIZE * 2. * P.w; fade = clamp(12. / max(dist, 1.), .1, .85); ink = pow(COLOR.rgb, vec3(2.2)) * .8; POSITION = gone > .5 ? vec4(2., 2., 2., 1.) : P; }
void fragment() {
#ifdef PORTS
	if (shut_out(vW, CAMERA_POSITION_WORLD)) discard;
#endif
	ALBEDO = ink; ALPHA = fade; }
