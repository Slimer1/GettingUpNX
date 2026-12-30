shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, shadows_disabled;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform sampler2D height : filter_linear, repeat_disable;
uniform float map_half = 282.0;
varying vec3 wp;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void vertex() { wp = (MODEL_MATRIX*vec4(VERTEX,1.0)).xyz; }
void fragment() {
	float inside = step(max(abs(wp.x),abs(wp.z)), map_half);
	float h = mix(-3.0, texture(height, (wp.xz + map_half + .5)/(2.0*map_half + 1.0)).r, inside);
	float d = clamp(-h, 0.0, 3.0);
	vec2 u = wp.xz*.055;
	float a = texture(noise, u + TIME*vec2(.011,.006)).a; float b = texture(noise, u*1.7 - TIME*vec2(.008,.012)).a;
	float w = (a+b)*.5;
	vec3 c = mix(lin(vec3(.36,.74,.70)), lin(vec3(.10,.42,.58)), smoothstep(.1,1.1,d));
	c = mix(c, lin(vec3(.05,.22,.40)), smoothstep(1.0,3.0,d));
	c += (w-.5)*.10;
	float cold = smoothstep(-132.0,-172.0, wp.z); c = mix(c, c*vec3(.72,.86,1.05) + .03, cold);
	float band = sin(d*15.0 - TIME*1.3 + a*6.0);
	float foam = smoothstep(.62,.72, (1.0 - smoothstep(.0,.34,d))*.95 + band*.10*(1.0-smoothstep(.1,.5,d)) + (b-.5)*.30);
	float glint = smoothstep(.80,.84, w)*.45*smoothstep(.3,1.0,d);
	c = mix(c, vec3(.90,.96,.97), foam*.85 + glint*.55);
	ALBEDO = c; ROUGHNESS = mix(.16,.8,foam); SPECULAR = .55; METALLIC = 0.0;
	vec3 nn = normalize(vec3((a-.5)*.35, 1.0, (b-.5)*.35)); NORMAL = normalize((VIEW_MATRIX*vec4(nn,0.0)).xyz);
}
