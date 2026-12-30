shader_type spatial;
render_mode cull_disabled, diffuse_lambert_wrap, specular_disabled;
varying float v; varying vec3 c; uniform vec3 amb = vec3(.3); uniform float reveal = 99.; uniform vec3 origin = vec3(0.);
void vertex() { vec3 w = (MODEL_MATRIX * vec4(0., 0., 0., 1.)).xyz; v = UV.y; float g = sin(TIME * 1.4 + w.x * .35 + w.z * .22) * .06 + sin(TIME * 3.1 + w.x) * .02; VERTEX.x += g * v * v * 2.; NORMAL = vec3(0., 1., 0.); c = INSTANCE_CUSTOM.rgb; float d = distance(w, CAMERA_POSITION_WORLD); VERTEX *= smoothstep(34., 24., d) * smoothstep(0., 2.5, reveal * 17. - 3. - distance(w, origin)); }
void fragment() { ALBEDO = c * mix(.55, 1.25, min(v, 1.)) * (v > 1.2 ? 1.6 : 1.); ROUGHNESS = 1.; EMISSION = ALBEDO * amb * .8; NORMAL = normalize((VIEW_MATRIX * vec4(0., 1., 0., 0.)).xyz); }
