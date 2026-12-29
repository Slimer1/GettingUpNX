shader_type canvas_item;
// Wide painted planks behind full-screen menus.
uniform vec2 px = vec2(1600.0, 900.0);
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*4375.5); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void fragment(){
	vec2 p = UV*px; float row = floor(p.y/112.0); float y = fract(p.y/112.0); float off = h(vec2(row,3.0))*620.0; float col = floor((p.x+off)/620.0); float x = fract((p.x+off)/620.0);
	float t = h(vec2(row,col)); vec3 c = mix(vec3(.36,.21,.135), vec3(.44,.265,.165), t);
	c *= .94 + .12*step(.5, n(vec2(p.x*.006 + t*40.0, p.y*.085 + 9.0*t)));      // broad flat grain
	c *= 1.0 + .16*smoothstep(.055,.03,y); c *= 1.0 - .45*smoothstep(.955,.975,y) ; c *= 1.0 - .4*step(x, .006);
	vec2 v = UV-.5; c *= 1.05 - dot(v,v)*.9; COLOR = vec4(c, 1.0);
}
