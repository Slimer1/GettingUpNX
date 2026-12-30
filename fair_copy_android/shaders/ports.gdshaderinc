#ifdef PORTS
uniform vec4 port_p[3]; uniform vec4 port_d[3]; // openings: where, which way, and whether this shows only through it (1) or never through it (-1)
bool shut_out(vec3 w, vec3 c) { for (int i = 0; i < 3; i++) { float m = port_d[i].w; if (abs(m) < .5) continue; vec3 n = vec3(port_d[i].x, 0., port_d[i].y), d = w - c; float k = dot(d, n), t = dot(port_p[i].xyz - c, n) / (abs(k) < 1e-5 ? 1e-5 : k); vec3 q = c + d * t - port_p[i].xyz; bool thru = k > 0. && t > 0. && t < 1. && abs(q.z * n.x - q.x * n.z) < 1.3 && q.y > -.05 && q.y < 2.62; if (thru != (m > 0.)) return true; } return false; }
#endif
uniform float reveal = 99.; uniform vec3 origin = vec3(0.);
float hash3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
