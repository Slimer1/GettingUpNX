shader_type spatial;
render_mode cull_disabled, specular_disabled;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
instance uniform vec4 col : source_color = vec4(1.0);
varying float cx;
void vertex() { float k = UV.x; cx = k; vec3 o = MODEL_MATRIX[3].xyz; VERTEX.z += sin(TIME*4.5 - k*4.5 + o.x*2.0)*.16*k; VERTEX.y += sin(TIME*3.1 - k*3.0)*.05*k; }
void fragment() {
	float notch = abs(UV.y-.5)*2.0; if (UV.x > .78 + .22*notch) discard;
	vec3 c = col.rgb; float edge = step(.86, notch) + step(UV.x,.05); c = mix(c, vec3(.92,.76,.38), clamp(edge,0.0,1.0)*.85);
	vec2 q = (UV - vec2(.40,.5))*vec2(1.5,1.0); float dm = abs(q.x)+abs(q.y); c = mix(c, vec3(.95,.92,.84), (1.0-step(.21,dm))*step(.12,dm)*.9);
	ALBEDO = c*(.82 + .3*sin(TIME*4.5 - UV.x*4.5 - 1.0)*UV.x + .1); ROUGHNESS = .9;
}
