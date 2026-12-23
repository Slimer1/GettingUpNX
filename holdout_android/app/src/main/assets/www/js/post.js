// HDR frame, glow, sun shafts, film curve. Three small passes so a phone can keep up.
import * as THREE from 'three';
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Post {
  constructor(r, samples) {
    this.r = r; const T = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: true, samples }); this.b = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, T));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.q);
    const mk = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u; uniform sampler2D t; ' + f, uniforms: { t: { value: null }, ...u }, depthTest: false, depthWrite: false });
    this.bright = mk('uniform vec2 px; void main(){ vec3 c = min(texture2D(t, u + px).rgb, 12.) + min(texture2D(t, u - px).rgb, 12.) + min(texture2D(t, u + vec2(px.x, -px.y)).rgb, 12.) + min(texture2D(t, u + vec2(-px.x, px.y)).rgb, 12.); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.85, 2.2, l), 1.); }', { px: { value: new THREE.Vector2() } });
    this.blur = mk('uniform vec2 px; void main(){ vec3 c = texture2D(t, u).rgb * .227; c += (texture2D(t, u + px * 1.385).rgb + texture2D(t, u - px * 1.385).rgb) * .316; c += (texture2D(t, u + px * 3.23).rgb + texture2D(t, u - px * 3.23).rgb) * .0703; gl_FragColor = vec4(c, 1.); }', { px: { value: new THREE.Vector2() } });
    this.fin = mk(`uniform sampler2D b1, b2; uniform vec2 sun, px; uniform float shaft, time, hurt, low, asp, expo, shock; 
      vec3 aces(vec3 c){ c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * c, 0., 1.); }
      void main(){ vec2 c = u - .5; float e = dot(c, c); vec2 ca = c * (e * .006 + shock * .02); vec3 k; k.r = texture2D(t, u + ca).r; k.g = texture2D(t, u).g; k.b = texture2D(t, u - ca).b;
        vec3 n = texture2D(t, u + vec2(px.x, 0.)).rgb + texture2D(t, u - vec2(px.x, 0.)).rgb + texture2D(t, u + vec2(0., px.y)).rgb + texture2D(t, u - vec2(0., px.y)).rgb; k = max(k + clamp((k - n * .25) * .35, -.12, .12), 0.);
        k += texture2D(b1, u).rgb * .20 + texture2D(b2, u).rgb * .26;
        if (shaft > .01) { vec2 d = (sun - u) / 14.; vec2 p = u; vec3 s = vec3(0.); float w = 1.; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); p += d * j; for (int i = 0; i < 12; i++) { p += d; s += texture2D(b1, clamp(p, 0., 1.)).rgb * w; w *= .9; } k += s * .055 * shaft; }
        k = aces(k * expo); float l = dot(k, vec3(.3, .6, .1)); k = mix(vec3(l), k, 1.08 * (1. - low * .75)); k = mix(k * vec3(.93, 1.0, 1.07), k * vec3(1.05, 1.0, .93), smoothstep(.1, .75, l)); k = pow(k, vec3(1. / 2.2));
        k *= 1. - smoothstep(.12, .62, e * (asp > 1. ? 1. : 1.4)) * .55; k = mix(k, vec3(.42, .0, .0) * (.4 + l), smoothstep(.08, .46, e) * hurt); k += (fract(sin(dot(u + fract(time), vec2(12.9898, 78.233))) * 43758.5453) - .5) * .028; gl_FragColor = vec4(k, 1.); }`, { b1: { value: null }, b2: { value: null }, sun: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, shaft: { value: 0 }, time: { value: 0 }, hurt: { value: 0 }, low: { value: 0 }, asp: { value: 1 }, expo: { value: 1 }, shock: { value: 0 } });
  }
  size(w, h) { this.main.setSize(w, h); const a = Math.max(2, w >> 2), b = Math.max(2, h >> 2); this.b[0].setSize(a, b); this.b[1].setSize(a, b); this.b[2].setSize(a >> 1, b >> 1); this.b[3].setSize(a >> 1, b >> 1); this.bright.uniforms.px.value.set(1 / w, 1 / h); this.fin.uniforms.px.value.set(1 / w, 1 / h); this.fin.uniforms.asp.value = w / h; }
  pass(m, src, dst) { m.uniforms.t.value = src.texture; this.q.material = m; this.r.setRenderTarget(dst); this.r.render(this.sc, this.cam); }
  end() { const { b, blur } = this, p = blur.uniforms.px.value, go = (s, d, x, y) => { p.set(x / d.width, y / d.height); this.pass(blur, s, d); }; this.pass(this.bright, this.main, b[0]); go(b[0], b[1], 1, 0); go(b[1], b[0], 0, 1); go(b[0], b[2], 1.6, 0); go(b[2], b[3], 0, 1.6); go(b[3], b[2], 3, 0); go(b[2], b[3], 0, 3); const f = this.fin.uniforms; f.b1.value = b[0].texture; f.b2.value = b[3].texture; this.pass(this.fin, this.main, null); }
}
