shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D atlas : source_color, filter_linear;
uniform float wind = 0.0;
uniform vec3 tint : source_color = vec3(1.0);
uniform float snow = 0.0;
uniform float autumn = 0.0;
uniform vec3 leaf : source_color = vec3(1.0); uniform float leaf_k = 0.0;   // recolours foliage
uniform vec3 roof : source_color = vec3(1.0); uniform float roof_k = 0.0;   // recolours the blue building set to any banner
varying vec3 wpos; varying vec3 wn; varying vec3 inst;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	inst = INSTANCE_CUSTOM.rgb;
	if (wind > 0.0) {
		vec3 o = MODEL_MATRIX[3].xyz;
		float s = sin(TIME*1.4 + o.x*.35 + o.z*.27) + .5*sin(TIME*2.9 + o.x*.8);
		VERTEX.xz += wind * max(VERTEX.y, 0.0) * s * vec2(.9,.5);
	}
}
void fragment() {
	vec3 c = texture(atlas, UV).rgb * tint;
	if (wind > 0.0) { // foliage varies tree to tree, only where it is green
		float g = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
		c = mix(c, vec3(c.g*1.55, c.g*(.42 + inst.z*.45), c.g*.10), g*autumn);
		c = mix(c, leaf*(.45 + c.g*1.6)*(.8 + inst.z*.4), smoothstep(.0,.03, c.g - max(c.r, c.b))*leaf_k);
		c = mix(c, c*vec3(.75 + inst.x*.9, .85 + inst.y*.45, .7 + inst.z*.3), g);
	}
	if (roof_k > 0.0) {
		float bl = smoothstep(.10,.24, c.b - c.r);
		c = mix(c, roof*(.35 + 1.5*dot(c, vec3(.2,.4,.4))/.45), bl*roof_k);
	}
	float sn = snow * smoothstep(.35, .75, wn.y);
	c = mix(c, vec3(.86,.90,.96), sn);
	ALBEDO = c; ROUGHNESS = .85; SPECULAR = .25;
}
