shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform float px = 1.0; varying float fade;
void vertex() { // a pen line: a strip that always faces you
	vec4 a = MODELVIEW_MATRIX * vec4(VERTEX, 1.), b = MODELVIEW_MATRIX * vec4(CUSTOM0.xyz, 1.); float nz = -.06; vec4 p = a; if (a.z > nz && b.z < nz) p = mix(a, b, (nz - a.z) / (b.z - a.z)); else if (b.z > nz && a.z < nz) b = mix(b, a, (nz - b.z) / (a.z - b.z)); float gone = step(nz, a.z) * step(nz, b.z);
	p.xyz *= .9982; b.xyz *= .9982; vec4 P = PROJECTION_MATRIX * p, Q = PROJECTION_MATRIX * b; vec2 d = (Q.xy / Q.w - P.xy / P.w) * VIEWPORT_SIZE; float l = length(d); d = l > .0001 ? d / l : vec2(1., 0.);
	float dist = -p.z, w = abs(CUSTOM0.w) * px * clamp(5. / max(dist, .1), .4, 1.5); P.xy += vec2(-d.y, d.x) * sign(CUSTOM0.w) * w / VIEWPORT_SIZE * 2. * P.w; fade = clamp(12. / max(dist, 1.), .1, .85) * (1. - gone); POSITION = gone > .5 ? vec4(2., 2., 2., 1.) : P; }
void fragment() { ALBEDO = vec3(.012, .02, .028); ALPHA = fade; }
