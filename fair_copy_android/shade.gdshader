shader_type spatial;
render_mode unshaded, depth_draw_never, shadows_disabled, cull_disabled;
varying float s; void vertex() { s = CUSTOM0.x; VERTEX.y += .004; } void fragment() { ALBEDO = vec3(.02, .02, .03); ALPHA = s * s * .5; }
