shader_type canvas_item;
// The loading page: the plan of the house, inked in room by room as the work gets done
uniform float done = 0.; uniform float seed = 1.; uniform vec2 size = vec2(860., 430.);
varying vec2 at;
void vertex() { at = VERTEX; }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed * 3.7) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
void fragment() {
	bool tall = size.y > size.x; float s = tall ? min(size.x * .84, size.y * .46) : size.y * .74; vec2 c = tall ? vec2(size.x * .5, size.y * .36) : vec2(size.x * .27, size.y * .5);
	vec3 ink = vec3(.078, .19, .227), col = vec3(.933, .945, .925) * (.975 + .035 * n2(at * .7)); vec2 g = (at - c) / s * 7. + 3.5 + (vec2(n2(at * .06), n2(at * .06 + 9.)) - .5) * .05, id = floor(g), f = fract(g); float px = 7. / s;
	vec2 e = abs(g - 3.5); float faint = max(1. - smoothstep(px * .4, px * 1.2, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))), 0.) * step(max(e.x, e.y), 3.5 + px); col = mix(col, ink, faint * .13); // ruled in pencil first
	if (max(e.x, e.y) < 3.5) { // from the middle of the bottom, outward
		float order = (abs(id.x - 3.) * .75 + (6. - id.y)) / 8.25 * .86 + h(id + 3.) * .14, k = clamp((done * 1.1 - order) * 9., 0., 1.); float pick = floor(h(id) * 6.); vec3 wash = pick < 1. ? vec3(.86, .52, .42) : pick < 2. ? vec3(.56, .70, .56) : pick < 3. ? vec3(.90, .77, .48) : pick < 4. ? vec3(.52, .68, .74) : pick < 5. ? vec3(.80, .69, .58) : vec3(.72, .60, .70);
		vec2 q = f - .5; float w = smoothstep(.5, 1., k) * smoothstep(-.02, .02, smoothstep(.5, 1., k) * .95 - length(q + vec2(0., -.4)) + (n2(at * .09) - .5) * .3); col = mix(col, wash * (.93 + .1 * n2(at * .5)), w * .85 * step(max(abs(q.x), abs(q.y)), .47));
		float r = .455, d = 9., L = clamp(k * 1.9, 0., 1.) * 4.; vec2 a[5] = {vec2(-r, r), vec2(-r, -r), vec2(r, -r), vec2(r, r), vec2(-r, r)}; for (int i = 0; i < 4; i++) { float t = clamp(L - float(i), 0., 1.); if (t > 0.) d = min(d, seg(q, a[i], mix(a[i], a[i + 1], t))); }
		float door = id.y > 5.5 && id.x == 3. || h(id + 11.) > .3 ? step(abs(q.x), .13) * step(.3, q.y) : 0.; col = mix(col, ink, (1. - smoothstep(px * .9, px * 1.9, d)) * (1. - door)); }
	COLOR = vec4(col, COLOR.a);
}
