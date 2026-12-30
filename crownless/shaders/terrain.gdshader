shader_type spatial;
render_mode diffuse_burley, specular_disabled;
uniform sampler2D splat : filter_linear, repeat_disable;     // r sand, g path, b snow, a autumn
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform float map_half = 282.0;
uniform float local = 0.0;          // 1 on battlefields: use `mixv` in place of the splat map
uniform vec4 mixv = vec4(0.0);
uniform float detail = 1.0;
uniform float clouds = 1.0;
uniform float wet = 0.0;
varying vec3 wp; varying vec3 wn;
void vertex() { wp = (MODEL_MATRIX*vec4(VERTEX,1.0)).xyz; wn = normalize(mat3(MODEL_MATRIX)*NORMAL); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void fragment() {
	vec4 n1 = texture(noise, wp.xz*.021*detail);
	vec4 n2 = texture(noise, wp.xz*.13*detail + n1.rg*.08);
	vec4 s = mix(texture(splat, (wp.xz + map_half)/(2.0*map_half)), mixv, local);
	if (local > .5) { // a worn track wanders across the field
		float tr = abs(wp.z*.8 + sin(wp.x*.11)*3.2 + (n1.r-.5)*5.0 - 1.0);
		s.g = max(s.g, (1.0 - smoothstep(1.2, 3.0, tr + n2.g*1.2))*.75);
	}
	float a = smoothstep(.38,.62, n1.r + (n2.a-.5)*.35);
	float b = smoothstep(.55,.60, n2.r*.65 + n1.a*.35);
	vec3 grass = mix(lin(vec3(.42,.55,.27)), lin(vec3(.56,.64,.32)), a);
	grass = mix(grass, lin(vec3(.35,.49,.27)), b*.6);
	vec3 autumn = mix(lin(vec3(.62,.51,.31)), lin(vec3(.66,.42,.28)), a); autumn = mix(autumn, lin(vec3(.55,.50,.26)), b*.7);
	vec3 sand = mix(lin(vec3(.87,.78,.59)), lin(vec3(.79,.68,.49)), a); sand = mix(sand, lin(vec3(.70,.68,.38)), b*.45);
	vec3 snow = mix(lin(vec3(.88,.91,.96)), lin(vec3(.76,.81,.89)), a); snow = mix(snow, lin(vec3(.55,.56,.60)), b*.35);
	vec3 path = mix(lin(vec3(.70,.57,.41)), lin(vec3(.60,.47,.34)), n2.a);
	vec3 c = mix(grass, autumn, smoothstep(.25,.75, s.a + (n2.g-.5)*.4));
	c = mix(c, sand, smoothstep(.3,.7, s.r + (n2.g-.5)*.35));
	c = mix(c, snow, smoothstep(.35,.65, s.b + (n2.g-.5)*.4));
	c = mix(c, path, smoothstep(.35,.6, s.g + (n2.g-.5)*.25));
	// rock where it is steep, with facets cut from the triangle normals
	vec3 fn = normalize(cross(dFdy(wp), dFdx(wp))); fn *= sign(fn.y);
	float st = 1.0 - smoothstep(.70,.86, wn.y + (n2.r-.5)*.12);
	vec3 rock = mix(lin(vec3(.55,.53,.52)), lin(vec3(.40,.38,.40)), smoothstep(.4,.6,n2.b + (n1.r-.5)*.4));
	rock = mix(rock, lin(vec3(.62,.38,.30)), s.a*.75);
	c = mix(c, rock*(.8 + .35*fn.y), st);
	c *= .90 + .20*n2.g;                                        // grain
	c = mix(c, c*vec3(.62,.60,.62), (1.0 - smoothstep(.0,.35, wp.y))*(1.0-local)); // wet banks
	float cl = smoothstep(.45,.70, texture(noise, wp.xz*.0042 + TIME*vec2(.0016,.0010)).r);
	c *= 1.0 - .30*cl*clouds;
	ALBEDO = c; ROUGHNESS = .95;
	NORMAL = normalize(mix(NORMAL, (VIEW_MATRIX*vec4(fn,0.0)).xyz, st*.75));
}
