shader_type spatial;
// the solid parts of everything. Colour, and what it's made of, come with each corner; wallpaper, grain and unevenness are worked out here
render_mode cull_disabled, diffuse_lambert_wrap, specular_schlick_ggx;
uniform sampler2D noise_tex : repeat_enable, filter_linear_mipmap;
uniform float day = 0.0; uniform float ao = 1.0; uniform float room_h = 4.0; uniform float pat = 0.0; uniform vec3 acc = vec3(.5); uniform vec3 amb = vec3(.3);
varying vec3 vL; varying vec3 vN; varying flat vec2 mat; varying vec3 col; varying vec3 wN;
void vertex() {
	NORMAL = normalize(CUSTOM1.xyz); vL = VERTEX; vN = NORMAL; wN = normalize((MODEL_MATRIX * vec4(NORMAL, 0.)).xyz); col = pow(CUSTOM0.rgb, vec3(2.2)); float a = floor(CUSTOM0.a * 255. + .5); mat = vec2(floor(a / 16.), mod(a, 16.) / 10.);
}
float paper(vec2 q) { float m = 0.; // the printed papers from the walls of the first game
	if (pat < 1.5) { float s = abs(fract(q.x * 2.) - .5); m = smoothstep(.2, .17, s) * .55 + smoothstep(.03, .015, abs(s - .27)) * .8; }
	else if (pat < 2.5) { vec2 g = fract(vec2(q.x + q.y, q.x - q.y) * 1.25); m = smoothstep(.05, .02, min(min(g.x, 1. - g.x), min(g.y, 1. - g.y))) * .7 + smoothstep(.12, .09, length(g - .5)); }
	else if (pat < 3.5) { vec2 c = q * 2.2; c.x += .5 * mod(floor(c.y), 2.); vec2 g = fract(c) - .5; float a = atan(g.y, g.x); m = smoothstep(.02, -.02, length(g) - .12 - .07 * cos(a * 5.)); m += smoothstep(.025, .01, abs(g.x + .08 * sin(g.y * 9.))) * step(g.y, -.1) * .7; }
	else if (pat > 5.5) { vec2 c = q * vec2(1.25, .95); c.x += .5 * mod(floor(c.y), 2.); vec2 g = abs(fract(c) - .5); float d = g.x * 1.25 + g.y; m = smoothstep(.025, .01, abs(d - .46)) + smoothstep(.02, 0., abs(length(g * vec2(1.6, 1.)) - .2) - .018) + smoothstep(.1, .08, d); }
	return clamp(m, 0., 1.); }
void fragment() {
	vec3 n = normalize(vN), a = abs(n); vec2 uv = a.y > .6 ? vL.xz : a.x > a.z ? vL.zy : vL.xy; vec4 t = texture(noise_tex, uv * .19), f = texture(noise_tex, uv * .83 + .37);
	vec3 c = col; float rough = .86, metal = 0., bump = .25, h = f.b; bool wall = ao > .5 && a.y < .3 && max(abs(vL.x), abs(vL.z)) > 4.44 && max(abs(vL.x), abs(vL.z)) < 4.6 && vL.y > 1.18 && vL.y < room_h - .33;
	if (wall && pat > .5) {
		if (pat > 3.5 && pat < 4.5) { vec2 q = uv * vec2(1.6, 3.6); q.x += .5 * mod(floor(q.y), 2.); vec2 g = fract(q); float j = clamp(smoothstep(.05, .02, min(g.x, 1. - g.x)) + smoothstep(.09, .05, min(g.y, 1. - g.y)), 0., 1.); c *= (.82 + .34 * fract(sin(dot(floor(q), vec2(12.98, 78.2))) * 437.)) * (1. - .5 * j); h = .5 * f.g + (1. - j) * .7; bump = 1.2; }
		else if (pat > 4.5 && pat < 5.5) { float g = fract(uv.x * 2.4), j = smoothstep(.05, .02, min(g, 1. - g)); c *= 1. - .5 * j; h = 1. - j; bump = .8; rough = .7; }
		else { float m = paper(uv); c = mix(c, mix(c * .62, acc, .4), m * .62); rough = mix(.88, .5, m * .5); }
	}
	if (day > .5 && wN.y > .6 && mat.x < .5 && c.g > c.r * 1.02 && c.g > c.b * 1.35) { c *= vec3(.52, .60, .42) * (.75 + .5 * t.r); rough = 1.; }
	else if (mat.x > .5 && mat.x < 1.5 && !(day < .5 && a.y > .9 && vL.y < .1)) { metal = .82; rough = .3 + .25 * t.g; c *= 1.15; }
	else if (mat.x > 1.5 && mat.x < 2.5) { vec2 g = a.y > .6 ? uv : uv.xy; float s = texture(noise_tex, g * vec2(1.1, .32) + floor(uv.x * 2.) * .37).a; c *= .68 + .62 * s; h = s; bump = .55; rough = .42 + .25 * s; }
	else if (mat.x > 2.5) { c *= .72 + .5 * f.g; c = mix(c, c * vec3(1.18, 1.1, .7), t.r * .5); h = f.g; bump = .9; rough = .8; }
	else c *= .88 + .2 * t.r + .08 * f.b;
	// a little relief, from the same grain
	vec3 vn = normalize((VIEW_MATRIX * vec4(wN, 0.)).xyz); if (dot(vn, VIEW) < 0.) vn = -vn; vec3 dx = dFdx(VERTEX), dy = dFdy(VERTEX); float near = smoothstep(16., 3., length(VERTEX)); vec3 r1 = cross(dy, vn), r2 = cross(vn, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); vn = normalize(abs(det) * vn - gr * .012 * bump * near);
	float o = 1.; if (ao > .5) { vec3 e = vec3(4.5 - abs(vL.x), vL.y, 4.5 - abs(vL.z)), u = room_h - vec3(vL.y); o *= mix(1., smoothstep(-.3, 1.1, e.x), (1. - a.x) * .55); o *= mix(1., smoothstep(-.3, 1.1, e.z), (1. - a.z) * .55); o *= mix(1., smoothstep(-.35, .8, e.y), (1. - a.y) * .5); o *= mix(1., smoothstep(-.5, 1.2, u.x), (1. - a.y) * .45); }
	ALBEDO = c * mix(1., o, .5); ROUGHNESS = rough; METALLIC = metal; SPECULAR = .45; NORMAL = vn;
	float up = .62 + .38 * wN.y * sign(dot(normalize((VIEW_MATRIX * vec4(wN, 0.)).xyz), VIEW)); EMISSION = c * amb * up * o + c * mat.y * 2.2;
}
