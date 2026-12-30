shader_type spatial;
// Everything solid. The colour, and what a thing is made of, come with each corner; paper, grain, tile, brick, slate and the drawing-in are worked out here
render_mode cull_disabled, diffuse_lambert_wrap, specular_schlick_ggx;
//VARIANT
#include "ports.gdshaderinc"
uniform sampler2D noise_tex : repeat_enable, filter_linear_mipmap;
uniform float day = 0.; uniform float ao = 1.; uniform float room_h = 4.; uniform vec3 acc = vec3(.5); uniform vec3 amb = vec3(.3);
uniform int motif = 0; uniform float msize = 1.; uniform vec3 second = vec3(.5); uniform int frieze = 0; uniform int tiles = 0; uniform float gloss = 0.; uniform float seed = 0.;
varying vec3 vL; varying vec3 vN; varying flat vec2 mat; varying vec3 col; varying vec3 wN; varying vec3 vW;
void vertex() { NORMAL = normalize(CUSTOM1.xyz); vL = VERTEX; vN = NORMAL; vW = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz; wN = normalize((MODEL_MATRIX * vec4(NORMAL, 0.)).xyz); col = pow(CUSTOM0.rgb, vec3(2.2)); float a = floor(CUSTOM0.a * 255. + .5); mat = vec2(floor(a / 16.), mod(a, 16.) / 10.); 
	vec3 lamp = CAMERA_POSITION_WORLD - (MODEL_MATRIX * vec4(0., 0., 0., 1.)).xyz; if (ao > .5 && length(lamp.xz) < .02 && length(vL.xz) < .6 && vL.y > lamp.y - .1) VERTEX = vec3(0., room_h + 2., 0.); } // when it's the lamp that's looking (for its shadows), its own shade isn't in the way
float ln(float d, float w) { float f = max(fwidth(d), .002); return 1. - smoothstep(w - f, w + f, abs(d)); } // a line that stays clean however far off it is
float disc(vec2 p, float r) { return ln(max(length(p) - r, 0.), .001); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
vec2 paper(vec2 q) { // the wall-papers: x the main figure, y a second colour
	q *= msize; vec2 m = vec2(0.); vec2 g, c; float a, r;
	switch (motif) {
		case 1: a = abs(fract(q.x * 2.) - .5); m.x = 1. - smoothstep(.17, .2, a); m.y = ln(a - .27, .022); break; // stripes
		case 2: g = fract(vec2(q.x + q.y, q.x - q.y) * 1.25) - .5; m.x = max(ln(.5 - abs(g.x), .035), ln(.5 - abs(g.y), .035)); m.y = disc(g, .1); break; // trellis
		case 3: c = q * 2.2; c.x += .5 * mod(floor(c.y), 2.); g = fract(c) - .5; a = atan(g.y, g.x); m.x = 1. - smoothstep(-.02, .02, length(g) - .12 - .07 * cos(a * 5.)); m.y = ln(g.x + .08 * sin(g.y * 9.), .02) * step(g.y, -.1) + disc(g, .05); break; // sprigs
		case 6: c = q * vec2(1.25, .95); c.x += .5 * mod(floor(c.y), 2.); g = abs(fract(c) - .5); a = g.x * 1.25 + g.y; m.x = ln(a - .46, .016) + ln(length(g * vec2(1.6, 1.)) - .2, .022); m.y = 1. - smoothstep(.08, .1, a); break; // damask
		case 7: c = q * vec2(1.4, 2.2); c.x += .5 * mod(floor(c.y), 2.); g = vec2(fract(c.x) - .5, fract(c.y)); r = length(g * vec2(1., .8)); m.x = r < .52 ? ln(fract(r * 8.) - .5, .16) : 0.; m.y = ln(r - .5, .02) + disc(g, .1); break; // fans
		case 8: c = q * vec2(1.6, .9); a = .22 + .2 * cos(c.y * 6.283); g = vec2(fract(c.x) - .5, fract(c.y) - .5); m.x = ln(abs(g.x) - a, .028); r = length(g * vec2(2.2, 1.)); m.y = 1. - smoothstep(.13, .15, r + .04 * cos(atan(g.y, g.x) * 6.)); break; // ogee
		case 9: { c = q * 2.4; vec2 s = vec2(1., 1.732), A = mod(c, s) - s * .5, B = mod(c - s * .5, s) - s * .5; g = dot(A, A) < dot(B, B) ? A : B; a = max(abs(g.x), dot(abs(g), vec2(.5, .866))); m.x = ln(a - .47, .03); m.y = 1. - smoothstep(.13, .16, a); } break; // honeycomb
		case 10: c = q * vec2(2.4, 3.4); c.x += .5 * mod(floor(c.y), 2.); g = vec2(fract(c.x) - .5, fract(c.y)); r = length(g); m.x = ln(r - .5, .035); m.y = ln(r - .3, .025) * step(.05, g.y); break; // scallops
		case 11: a = abs(fract(q.x * 1.5) - .5) * 1.1 + q.y * 1.7; m.x = 1. - smoothstep(.2, .23, abs(fract(a) - .5)); m.y = ln(fract(a) - .05, .025); break; // chevrons
		case 12: c = q * 1.7; g = fract(c) - .5; { vec2 id = floor(c); g -= (vec2(h1(id), h1(id + 7.)) - .5) * .6; } a = atan(g.y, g.x); r = length(g); m.y = 1. - smoothstep(-.012, .012, r - .05 - .05 * pow(abs(cos(a * 2.5)), 5.)); m.x = disc(fract(c * 2.3 + .3) - .5, .03); break; // stars
		case 13: { c = q * 1.5; float s = sin(c.y * 3.1) * .22; g = vec2(fract(c.x) - .5 - s, c.y); m.y = ln(g.x, .022); float k = floor(g.y * 3.), sd = mod(k, 2.) * 2. - 1.; vec2 l = vec2((g.x * sd - .16) * 3.4, (fract(g.y * 3.) - .5 - g.x * sd * .9) * 2.2); m.x = 1. - smoothstep(.36, .4, length(l * vec2(.62, 1.))); m.x *= 1. - .7 * ln(l.y, .05); } break; // climbing leaves
		case 14: a = ln(fract(q.x * 1.3) - .5, .16) * .5 + ln(fract(q.y * 1.3) - .5, .16) * .5; m.x = a; m.y = max(ln(fract(q.x * 1.3) - .12, .018), ln(fract(q.y * 1.3) - .12, .018)); break; // tartan
		case 15: g = fract(vec2(q.x * .95, q.y * .62)); a = g.x + g.y * 1.; c = vec2(q.x * .95 + q.y * .62, q.x * .95 - q.y * .62); m.x = mod(floor(c.x) + floor(c.y), 2.); m.y = disc((fract(c) - .5), .02) + ln(.5 - abs(fract(c.x) - .5), .02) + ln(.5 - abs(fract(c.y) - .5), .02); break; // harlequin
		case 16: a = texture(noise_tex, q * .07 + seed).r * 9.; m.x = ln(fract(a) - .5, .045); m.y = ln(fract(a / 5.) - .5, .014); break; // contours, off a map
		case 17: { a = fract(q.y * 1.1) * 9.; m.x = a < 5. ? ln(fract(a) - .5, .06) : 0.; c = vec2(q.x * 2.2, floor(q.y * 1.1)); float n = floor(h1(vec2(floor(c.x), c.y)) * 5.); g = vec2((fract(c.x) - .5) * 1.8, (a - n - .5) * .55); m.y = disc(g * vec2(.8, 1.) , .2) + (g.y > 0. && g.y < 1.5 ? ln(g.x - .2, .03) : 0.); } break; // staves
		case 18: { c = q * 1.3; g = fract(c) - .5; vec2 id = floor(c); a = atan(g.y, g.x) + h1(id) * 6.; r = length(g); m.x = 1. - smoothstep(-.02, .02, r - .24 - .1 * abs(cos(a * 2.5))); m.y = disc(g, .09) + ln(r - .3 * (1. + .3 * cos(a * 2.5)), .012); } break; // big blooms
		case 19: a = fract(q.x * 3.); m.x = ln(a - .5, .05); m.y = ln(fract(q.y * .8 + floor(q.x * 3.) * .37) - .5, .02) * step(abs(a - .5), .3); break; // bamboo
		case 20: c = q * 1.6; g = abs(fract(c) - .5); m.x = ln(max(g.x, g.y) - .38, .03) + ln(max(g.x, g.y) - .2, .03); m.y = 1. - smoothstep(.07, .09, g.x + g.y); break; // boxes
	}
	return clamp(m, 0., 1.);
}
float border(vec2 q) { // a printed band under the cornice
	vec2 g = vec2(fract(q.x * 3.), q.y); if (frieze == 1) return max(ln(abs(g.y) - .42, .05), 1. - smoothstep(.2, .24, length((g - vec2(.5, 0.)) * vec2(1., 1.)))); if (frieze == 2) return max(ln(abs(g.y) - .42, .05), ln(g.y - (abs(g.x - .5) * 1.3 - .33), .07));
	if (frieze == 3) { vec2 k = abs(g - vec2(.5, 0.)); return max(ln(abs(g.y) - .42, .05), max(ln(max(k.x, k.y * 1.1) - .32, .05), ln(max(k.x, k.y) - .1, .04))); } return max(ln(abs(g.y) - .42, .05), ln(g.y - .24 * sin(g.x * 6.283), .06)); }
float tile_fig(vec2 g) { vec2 k = abs(g); float r = length(g), a = atan(g.y, g.x); switch (tiles) { // what's painted on each tile
	case 1: return max(ln(r - .46, .03), 1. - smoothstep(-.01, .01, r - .2 - .13 * abs(cos(a * 2.)))); case 2: return max(1. - smoothstep(.2, .22, k.x + k.y), ln(k.x + k.y - .5, .03)); case 3: return max(ln(length(k - .5) - .32, .045), 1. - smoothstep(.1, .12, r));
	case 4: return 1. - smoothstep(-.01, .01, r - .2 - .2 * pow(abs(cos(a * 4.)), 3.)); case 5: return max(ln(max(k.x, k.y) - .36, .03), ln(abs(k.x - k.y), .025) * step(max(k.x, k.y), .36)); case 6: return step(k.x + k.y, .5) * .8; } return 0.; }
void fragment() {
#ifdef PORTS
	if (shut_out(vW, CAMERA_POSITION_WORLD)) discard;
#endif
	vec3 n = normalize(vN), a = abs(n); vec2 uv = a.y > .6 ? vL.xz : a.x > a.z ? vL.zy : vL.xy; vec4 t = texture(noise_tex, uv * .19), f = texture(noise_tex, uv * .83 + .37);
	vec3 c = col; float rough = .86, metal = 0., bump = .25, h = f.b, far = length(VERTEX), ex = max(abs(vL.x), abs(vL.z)); bool inside = ao > .5, wall = inside && a.y < .3 && ex > 4.44 && ex < 4.6 && vL.y > 1.18 && vL.y < room_h - .33, done = false;
	if (wall && mat.y < .05) {
		done = true;
		if (motif == 4) { vec2 q = uv * vec2(1.6, 3.6); q.x += .5 * mod(floor(q.y), 2.); vec2 g = fract(q); float j = clamp(smoothstep(.05, .02, min(g.x, 1. - g.x)) + smoothstep(.09, .05, min(g.y, 1. - g.y)), 0., 1.); c *= (.78 + .42 * h1(floor(q))) * (1. - .5 * j); h = .5 * f.g + (1. - j) * .7; bump = 1.2; }
		else if (motif == 5) { float g = fract(uv.x * 2.4), j = smoothstep(.05, .02, min(g, 1. - g)); c *= (1. - .55 * j) * (.78 + .5 * texture(noise_tex, uv * vec2(1.1, .3) + floor(uv.x * 2.4) * .37).a); h = 1. - j; bump = .8; rough = .62; }
		else { float dado = smoothstep(1.2, 1.5, uv.y), bh = room_h - .62, fr = frieze > 0 ? border(vec2(uv.x, (uv.y - bh) * 3.4)) * step(abs(uv.y - bh), .15) : 0.; vec2 m = motif > 0 && uv.y < bh - .15 ? paper(uv) : vec2(0.); m *= .86 + .28 * f.g; // rubbed a little thin in places
			c *= .9 + .18 * t.r; c = mix(c, mix(c * .5, pow(acc, vec3(2.2)), .45), m.x * .62); c = mix(c, second, max(m.y * .72, fr * .8)); rough = mix(.9, .42, max(m.y, fr)); c *= mix(.93, 1., dado); h = m.x * .4 + f.b * .3; bump = .5; }
	}
	else if (inside && n.y > .9 && vL.y < .012 && mat.y < .05 && ex < 4.6) { // underfoot
		done = true; vec2 g = fract(vL.xz + .5) - .5;
		if (mat.x > 1.5 && mat.x < 2.5 || tiles == 9) { float s = texture(noise_tex, vL.zx * vec2(.32, 1.1) + floor(vL.x * 2.) * .37).a; c *= .6 + .66 * s; h = s; bump = .5; rough = mix(.5, .2, gloss) + .22 * s; if (gloss > .3) c = mix(c, c * .42, max(ln(ex - 3.95, .05), ln(ex - 4.12, .018))); }
		else { float v = texture(noise_tex, vL.xz * .33 + floor(vL.xz + .5) * .21).r, vein = ln(fract(v * 5.) - .5, .035); c *= .82 + .3 * t.g; c = mix(c, c * .72, vein * gloss); if (tiles > 0 && tiles < 9) c = mix(c, second, tile_fig(g) * .55); rough = mix(.72, .16, gloss) + .1 * f.g; h = f.g; bump = mix(.8, .1, gloss); }
	}
	if (done) { }
	else if (day > .5 && a.y < .35 && mat.x < .5 && ex > 5. && min(length(dFdx(vW)), .5) < .3) { // outside walls: brick if they're red, dressed stone if they're pale
		vec2 q = vec2(abs(wN.x) > abs(wN.z) ? vW.z : vW.x, vW.y); float d = smoothstep(46., 22., far); if (c.r > c.g * 1.55) { q *= vec2(2.1, 6.2); q.x += .5 * mod(floor(q.y), 2.); vec2 g = fract(q); float j = max(smoothstep(.06, .02, min(g.x, 1. - g.x)), smoothstep(.12, .05, min(g.y, 1. - g.y))); c *= mix(1., (.8 + .4 * h1(floor(q))) * (1. + .28 * j), d); h = 1. - j; bump = 1.1 * d; }
		else if (c.r > .3 && c.r > c.b * 1.12) { q *= vec2(.9, 1.9); q.x += .5 * mod(floor(q.y), 2.); vec2 g = fract(q); float j = max(smoothstep(.025, .008, min(g.x, 1. - g.x)), smoothstep(.045, .02, min(g.y, 1. - g.y))); c *= mix(1., (.93 + .14 * h1(floor(q))) * (1. - .22 * j), d); h = f.g * .5 + .5 - j; bump = .9 * d; } c *= .86 + .24 * t.r; c *= mix(.8, 1., smoothstep(-.2, 1.6, vW.y)); }
	else if (day > .5 && wN.y > .25 && wN.y < .93 && mat.x < .5 && vW.y > 4. && far < 90.) { // slates and tiles
		vec3 s = normalize(cross(wN, vec3(0., 1., 0.))), w = cross(wN, s); vec2 q = vec2(dot(vW, s) * 2.6, dot(vW, w) * 3.2); q.x += .5 * mod(floor(q.y), 2.); vec2 g = vec2(fract(q.x) - .5, fract(q.y)); float e = smoothstep(.42, .5, length(vec2(g.x, max(0., g.y - .5)))), d = smoothstep(70., 30., far); c *= mix(1., (.78 + .42 * h1(floor(q))) * (1. - .42 * e) * (.86 + .2 * g.y), d); h = 1. - e + g.y * .4; bump = 1.3 * d; rough = .55; }
	else if (day > .5 && wN.y > .6 && mat.x < .5 && c.g > c.r * 1.02 && c.g > c.b * 1.35) { c *= vec3(.52, .60, .42) * (.7 + .6 * t.r); rough = 1.; }
	else if (mat.x > .5 && mat.x < 1.5 && !(day < .5 && a.y > .9 && vL.y < .1)) { metal = .82; rough = .26 + .25 * t.g; c *= 1.2; }
	else if (mat.x > 1.5 && mat.x < 2.5) { float s = texture(noise_tex, uv * vec2(1.1, .32) + floor(uv.x * 2.) * .37).a; c *= .68 + .62 * s; h = s; bump = .55; rough = .4 + .25 * s; }
	else if (mat.x > 2.5 && mat.x < 3.5) { c *= .72 + .5 * f.g; c = mix(c, c * vec3(1.18, 1.1, .7), t.r * .5); h = f.g; bump = .9; rough = .8; }
	else if (mat.x > 3.5) { rough = .08; c = mix(c, vec3(.55, .72, .74), .3); metal = .25; }
	else { c *= .86 + .22 * t.r + .08 * f.b; if (vL.y < .1 && inside && n.y > .9) { float w = texture(noise_tex, vL.xz * 3.1).b; c *= .8 + .4 * w; h = w; bump = 1.4; } } // rugs have a pile
	// drawn in from the door you opened: bare paper, then the wash running over it
	float live = step(reveal, 50.), w = 1., glow = 0.; if (live > .5) { float n1 = mix(noise3(vW * .06), noise3(vW * 1.3), .8), n2 = noise3(vW * 6.), D = distance(vW, origin) + (n1 - .5) * 2.4 + (n2 - .5) * .7, R = reveal * 17. - 3., run = noise3(vec3(vW.x * 3., vW.y * .5, vW.z * 3.)) * (1. - abs(wN.y)) * 1.5;
		w = 1. - smoothstep(R + run - .12, R + run + .12, D); w = max(w, smoothstep(.79, .83, noise3(vW * 7.)) * (1. - smoothstep(.4, 3.2, D - R))); float ring = 1. - smoothstep(0., .75, abs(D - R + .35)); c = mix(vec3(.80, .79, .72) * (.93 + .1 * t.g), c * (1. - .45 * ring), w); rough = mix(.95, mix(rough, .15, ring), w); metal *= w; glow = 1. - w; }
	vec3 vn = normalize((VIEW_MATRIX * vec4(wN, 0.)).xyz); if (dot(vn, VIEW) < 0.) vn = -vn; vec3 up3 = (VIEW_MATRIX * vec4(0., 1., 0., 0.)).xyz; float upness = dot(vn, up3);
	vec3 dx = dFdx(VERTEX), dy = dFdy(VERTEX); float near = smoothstep(18., 4., far); vec3 r1 = cross(dy, vn), r2 = cross(vn, dx); float det = dot(dx, r1); vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); vn = normalize(abs(det) * vn - gr * .012 * bump * near * w);
	float o = 1.; if (inside) { vec3 e = vec3(4.5 - abs(vL.x), vL.y, 4.5 - abs(vL.z)); float u = room_h - vL.y; o *= mix(1., smoothstep(-.3, 1.1, e.x), (1. - a.x) * .55); o *= mix(1., smoothstep(-.3, 1.1, e.z), (1. - a.z) * .55); o *= mix(1., smoothstep(-.35, .8, e.y), (1. - a.y) * .5); o *= mix(1., smoothstep(-.5, 1.2, u), (1. - a.y) * .45); }
	// shaded with a pen: strokes on whatever's turned away from the light, crossed where it's darkest, the same width whether you're near or far
	{ vec3 to = inside ? normalize(vec3(0., room_h - .7, 0.) - vL) : normalize(vec3(.45, .75, .5)); float lit = inside ? dot(n, to) : dot(wN, to), dark = clamp(.5 - lit * 1.05, 0., 1.) + (1. - o) * .4; if (inside && (wall || ex > 4.42 && a.y < .3)) dark = (1. - o) * 1.25; if (n.y > .9) dark = (1. - o) * .9; if (n.y < -.9) dark = (1. - o) * 1.1 + (vL.y < room_h - .4 ? .35 : 0.); dark = clamp(dark, 0., 1.) * step(mat.y, .05) * (1. - .7 * metal);
		vec2 q = uv + (vec2(t.g, t.b) - .5) * .05; float px = max(length(fwidth(uv)), 1e-5), lv = log2(max(px * 330., .3)), l0 = floor(lv), mixl = smoothstep(.35, .65, lv - l0); float hs = 0.;
		for (int i = 0; i < 2; i++) { float sp = 21. / exp2(l0 + float(i)), u1 = (q.x + q.y) * sp, u2 = (q.x * .8 - q.y * 1.15) * sp, k1 = abs(fract(u1) - .5), k2 = abs(fract(u2) - .5), aw = max(px * sp * 1.1, .015), th = .07 * smoothstep(.18, .7, dark), th2 = .06 * smoothstep(.86, 1.1, dark), gap = smoothstep(.34, .4, texture(noise_tex, vec2((q.x - q.y) * .22, floor(u1) * .137)).g);
			float s1 = (1. - smoothstep(th, th + aw, k1)) * smoothstep(0., .02, th) * gap, s2 = (1. - smoothstep(th2, th2 + aw, k2)) * smoothstep(0., .02, th2); hs += max(s1, s2) * (i == 0 ? 1. - mixl : mixl); }
		c *= 1. - hs * .4 * w * smoothstep(45., 20., far); c *= .95 + .1 * f.b; float pool = texture(noise_tex, uv * .47 + .11).r; c *= mix(1., .86 + .28 * smoothstep(.3, .7, pool), .5 * w); } // and the wash has dried unevenly
	ALBEDO = c * mix(1., o, .5); ROUGHNESS = rough; METALLIC = metal; SPECULAR = .45; NORMAL = vn; EMISSION = c * (amb + glow * .25) * (.62 + .38 * upness) * o + c * mat.y * 2.2 * w;
}
