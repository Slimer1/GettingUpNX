shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
// COLOR.a: 0 = palette as painted, .25 = tinted cloth/skin/hair, .5 = tinted metal, 1 = glowing
uniform sampler2D atlas : source_color, filter_linear;
instance uniform vec4 flash : source_color = vec4(1.0,1.0,1.0,0.0);
instance uniform float fade = 0.0;
varying float mask;
void vertex() { mask = COLOR.a; }
void fragment() {
	vec3 t = texture(atlas, UV).rgb;
	float l = dot(t, vec3(.33,.45,.22));
	vec3 c = t; float metal = 0.0; float rough = .78; vec3 em = vec3(0.0);
	if (mask > .75) { em = COLOR.rgb * (1.4 + .5*sin(TIME*3.1)) ; c = COLOR.rgb; }
	else if (mask > .4) { c = COLOR.rgb * (l*2.3 + .06); metal = .45; rough = .36; }
	else if (mask > .1) c = COLOR.rgb * (l*2.0 + .10);
	c = mix(c, flash.rgb, flash.a);
	float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.5);
	ALBEDO = c; METALLIC = metal; ROUGHNESS = rough; SPECULAR = .4;
	EMISSION = em + flash.rgb*flash.a*.7 + c*rim*.35;
	if (fade > 0.0) { // sink away in a dither
		float d = fract(52.9829189 * fract(dot(floor(FRAGCOORD.xy), vec2(.06711056,.00583715))));
		if (d < fade) discard;
	}
}
