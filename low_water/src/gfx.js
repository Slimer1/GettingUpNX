// Ink and wash. Every room is one lit mesh, one set of pen lines and one set of soft shadows,
// and all three "draw themselves" outward from the door you opened (uReveal).
import * as THREE from '../vendor/three.module.min.js';
export { THREE };

export const shared = {
  uTime: { value: 0 }, uWater: { value: -5 }, uFog: { value: new THREE.Color(0xd3e0df) }, uSun: { value: 1 },
  uRes: { value: new THREE.Vector2(1, 1) }, uFogFar: { value: 60 },
};
const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

export function roomUniforms(lamp = 0xffd9a0) {
  return { ...shared, uReveal: { value: 99 }, uOrigin: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3(0, 3.4, 0) },
    uLampCol: { value: new THREE.Color(lamp) }, uOn: { value: 1 }, uAO: { value: 1 }, uH: { value: 4 }, uDir: { value: 0 } };
}
const VERT = `
attribute float aE; varying vec3 vW,vN,vL,vC; varying float vE; varying vec2 vUv;
void main(){vL=position;vC=color;vE=aE;vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = `
uniform float uTime,uWater,uReveal,uOn,uAO,uH,uSun,uFogFar,uDir;uniform vec3 uFog,uOrigin,uLamp,uLampCol;
varying vec3 vW,vN,vL,vC;varying float vE;varying vec2 vUv;
#ifdef MAP
uniform sampler2D map;
#endif
${NOISE}
void main(){
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
 vec3 base=vC;
 #ifdef MAP
 vec4 tx=texture2D(map,vUv);if(tx.a<.05)discard;base=tx.rgb;
 #endif
 float n1=noise(vW*1.3),n2=noise(vW*6.),n3=noise(vW*38.);
 vec3 L=uLamp-vW;float d=length(L);L/=d;
 float dif=max(dot(N,L)*.72+.28,0.)/(1.+.028*d*d);
 float sky=.5+.5*N.y+.12*N.x-.08*N.z;
 float ao=1.;
 if(uAO>.5){vec3 p=abs(vL);vec3 e=vec3(4.5-p.x,0.,4.5-p.z);vec3 a=abs(N);
  ao*=mix(1.,smoothstep(-.5,1.3,e.x),(1.-a.x)*.42);ao*=mix(1.,smoothstep(-.5,1.3,e.z),(1.-a.z)*.42);
  ao*=mix(1.,smoothstep(-.6,.9,vL.y),(1.-a.y)*.4);ao*=mix(1.,smoothstep(-.8,1.2,uH-vL.y),(1.-a.y)*.35);}
 float lit=(dif*1.25*uOn+sky*.34*uSun*mix(.35,1.,uOn))*ao;
 lit+=uDir*max(dot(N,normalize(vec3(.45,.62,.55))),0.);
 float q=floor(lit*5.+n2*.55+n1*.35)/5.;lit=mix(lit,q,.42);
 vec3 warm=mix(vec3(.93,.97,1.),uLampCol,.55*uOn);
 vec3 col=base*mix(vec3(.25,.33,.4),warm*1.12,clamp(lit,0.,1.15));
 col*=.9+.13*n1+.09*n2;                         // the wash dries unevenly
 col+=base*vE*1.1;
 // wet
 float up=vW.y-uWater+(n2-.5)*.05;
 col*=mix(.62,1.,smoothstep(.0,.16,up));
 if(up<0.){float k=1.-exp(up*.9);col=mix(col*vec3(.45,.78,.8),vec3(.07,.2,.23),k);}
 // the wash runs outward from the door
 float D=distance(vW,uOrigin)+(n1-.5)*2.4+(n2-.5)*.7,Rr=uReveal*17.-3.;
 vec3 paper=vec3(.90,.915,.90)*(.9+.1*ao)*(.95+.05*N.y);
 float w=smoothstep(Rr+.12,Rr-.12,D);
 float ring=smoothstep(.75,0.,abs(D-Rr+.35))*step(uReveal,50.);
 col=mix(paper,col*(1.-.35*ring),w);
 col*=.965+.07*n3;
 float f=smoothstep(8.,uFogFar,distance(vW,cameraPosition));col=mix(col,uFog,f*f*.9);
 gl_FragColor=vec4(pow(col,vec3(.86)),1.);
}`;
const matCache = (u, map) => new THREE.ShaderMaterial({ uniforms: map ? { ...u, map: { value: map } } : u, defines: map ? { MAP: 1 } : {},
  vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: map ? -2 : 1 });

// Pen lines: screen-space quads, trimmed at the near plane, drawn from the door outward.
const lineMat = (u, w = 1.5, col = 0x16252c) => new THREE.ShaderMaterial({ uniforms: { ...u, uW: { value: w }, uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 a,b;attribute float t;uniform vec2 uRes;uniform float uW,uReveal;uniform vec3 uOrigin;varying float vA;varying vec3 vW;
  void main(){vec3 A=(modelMatrix*vec4(a,1.)).xyz,B=(modelMatrix*vec4(b,1.)).xyz;
   if(distance(A,uOrigin)>distance(B,uOrigin)){vec3 s=A;A=B;B=s;}
   float R=uReveal*26.-.5,dA=distance(A,uOrigin);float g=clamp((R-dA)/(distance(A,B)+.6),0.,1.);B=mix(A,B,g);
   vec4 p=viewMatrix*vec4(A,1.),q=viewMatrix*vec4(B,1.);float nz=-.06;
   if(p.z>nz&&q.z<nz)p=mix(p,q,(nz-p.z)/(q.z-p.z));else if(q.z>nz&&p.z<nz)q=mix(q,p,(nz-q.z)/(p.z-q.z));
   p.xyz*=.9975;q.xyz*=.9975;vec4 P=projectionMatrix*p,Q=projectionMatrix*q;vec2 dir=(Q.xy/Q.w-P.xy/P.w)*uRes;float l=length(dir);dir=l>1e-4?dir/l:vec2(1,0);
   vec4 o=position.y<.5?P:Q;float dist=position.y<.5?-p.z:-q.z;float th=uW*t*clamp(5./max(dist,.1),.45,1.7);
   vW=position.y<.5?A:B;vA=(g<=0.||(p.z>nz&&q.z>nz))?0.:clamp(14./max(dist,1.),.12,1.);
   o.xy+=vec2(-dir.y,dir.x)*position.x*th*2./uRes*o.w;o.z-=.00004*o.w;gl_Position=vA==0.?vec4(2,2,2,1):o;}`,
  fragmentShader: `uniform vec3 uCol;uniform float uWater;varying float vA;varying vec3 vW;${NOISE}
  void main(){float n=noise(vW*9.);float a=vA*(.5+.5*n);if(vW.y<uWater)a*=.35;gl_FragColor=vec4(uCol,a);}` });

const shadowMat = u => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  vertexShader: `attribute float s;varying float v;varying vec3 vW;void main(){v=s;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uReveal;uniform vec3 uOrigin;varying float v;varying vec3 vW;void main(){float r=smoothstep(uReveal*17.-3.,uReveal*17.-5.,distance(vW,uOrigin));gl_FragColor=vec4(.04,.1,.13,v*v*.5*r);}` });

const unit = {}; // cached shapes with their pen edges
function shape(k, make, thr = 28) {
  return unit[k] ||= (() => { let g = make(); const e = new THREE.EdgesGeometry(g, thr).attributes.position.array; if (g.index) g = g.toNonIndexed();
    return { p: g.attributes.position.array, n: g.attributes.normal.array, e }; })();
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Vector3(), NM = new THREE.Matrix3(), C = new THREE.Color();
let jit = 1; const jr = () => (jit = (jit * 16807) % 2147483647) / 2147483647;

export class Build {
  constructor() { this.P = []; this.N = []; this.K = []; this.X = []; this.A = []; this.B = []; this.W = []; this.SP = []; this.SA = []; this.solids = []; this.pics = []; this.acts = []; this.spots = []; this.plan = []; }
  // o: {ry,rx,rz, solid, glow, line, jitter, plan}
  add(sh, x, y, z, w, h, d, col, o = {}) {
    E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); M.compose(T.set(x, y, z), Q.setFromEuler(E), S.set(w, h, d)); NM.getNormalMatrix(M);
    C.setHex(col, ''); if (o.jitter) { const j = 1 + (jr() - .5) * o.jitter; C.multiplyScalar(j); }
    for (let i = 0; i < sh.p.length; i += 3) {
      V.fromArray(sh.p, i).applyMatrix4(M); this.P.push(V.x, V.y, V.z); V.fromArray(sh.n, i).applyMatrix3(NM).normalize(); this.N.push(V.x, V.y, V.z);
      this.K.push(C.r, C.g, C.b); this.X.push(o.glow || 0);
    }
    const lw = o.line ?? 1;
    if (lw) for (let i = 0; i < sh.e.length; i += 6) { V.fromArray(sh.e, i).applyMatrix4(M); this.A.push(V.x, V.y, V.z); V.fromArray(sh.e, i + 3).applyMatrix4(M); this.B.push(V.x, V.y, V.z); this.W.push(lw); }
    return this;
  }
  foot(x, z, w, d, ry = 0, solid, plan, sh = true) {
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    if (solid) this.solids.push([x - hw, z - hd, x + hw, z + hd]);
    if (plan) this.plan.push([x - hw, z - hd, x + hw, z + hd]);
    if (sh) { const o = .38, a = [[-hw * .8, -hd * .8], [hw * .8, -hd * .8], [hw * .8, hd * .8], [-hw * .8, hd * .8]], b = [[-hw - o, -hd - o], [hw + o, -hd - o], [hw + o, hd + o], [-hw - o, hd + o]];
      const v = (p, k) => { this.SP.push(x + p[0], .02, z + p[1]); this.SA.push(k); };
      v(a[0], 1); v(a[1], 1); v(a[2], 1); v(a[0], 1); v(a[2], 1); v(a[3], 1);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; v(a[i], 1); v(b[i], 0); v(b[j], 0); v(a[i], 1); v(b[j], 0); v(a[j], 1); } }
  }
  box(x, y, z, w, h, d, col, o = {}) { if (o.solid) this.foot(x, z, w, d, o.ry, true, true); return this.add(shape('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y + h / 2, z, w, h, d, col, o); }
  cyl(x, y, z, r, h, col, o = {}) { const t = o.top ?? 1, seg = o.seg || 14; if (o.solid) this.foot(x, z, r * 2, r * 2, 0, true, true);
    return this.add(shape(`cyl${t}/${seg}/${o.open ? 1 : 0}`, () => new THREE.CylinderGeometry(t, 1, 1, seg, 1, !!o.open), seg > 8 ? 40 : 28), x, y + (o.mid ? 0 : h / 2), z, r, h, r, col, o); }
  ball(x, y, z, r, col, o = {}) { return this.add(shape('ball', () => new THREE.IcosahedronGeometry(1, 2), 50), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), col, o); }
  half(x, y, z, r, col, o = {}) { return this.add(shape('half', () => new THREE.SphereGeometry(1, 14, 6, 0, 6.2832, 0, 1.5708), 50), x, y, z, r, r * (o.sy || 1), r, col, o); }
  prism(x, y, z, w, h, d, col, o = {}) { // a roof: ridge along z
    return this.add(shape('prism', () => { const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; }), x, y, z, w, h, d, col, o); }
  ring(x, y, z, r, t, col, o = {}) { return this.add(shape('ring' + (t / r).toFixed(2), () => new THREE.TorusGeometry(1, t / r, 6, 20), 70), x, y, z, r, r, r, col, o); }
  line(x1, y1, z1, x2, y2, z2, w = 1) { this.A.push(x1, y1, z1); this.B.push(x2, y2, z2); this.W.push(w); return this; }
  // a canvas painted by fn, hung with its face to +z then turned by ry
  pic(x, y, z, w, h, ry, fn, o = {}) { this.pics.push({ x, y, z, w, h, ry, rx: o.rx || 0, fn, ...o }); return this; }
  act(x, y, z, r, label, run, o = {}) { this.acts.push({ p: new THREE.Vector3(x, y, z), r, label, run, ...o }); return this; }
  spot(x, y, z) { this.spots.push([x, y, z]); return this; }

  mesh(u, o = {}) {
    const g = new THREE.Group(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    const b = new THREE.BufferGeometry(); b.setAttribute('position', f(this.P, 3)); b.setAttribute('normal', f(this.N, 3)); b.setAttribute('color', f(this.K, 3)); b.setAttribute('aE', f(this.X, 1)); b.setAttribute('uv', f(new Float32Array(this.P.length / 3 * 2), 2));
    g.add(new THREE.Mesh(b, matCache(u)));
    if (this.SP.length && o.shadow !== false) { const s = new THREE.BufferGeometry(); s.setAttribute('position', f(this.SP, 3)); s.setAttribute('s', f(this.SA, 1)); const m = new THREE.Mesh(s, shadowMat(u)); m.renderOrder = 1; g.add(m); }
    if (this.W.length) {
      const l = new THREE.InstancedBufferGeometry(); l.setAttribute('position', f([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); l.setIndex([0, 1, 2, 0, 2, 3]);
      const inst = (a, n) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);
      l.setAttribute('a', inst(this.A, 3)); l.setAttribute('b', inst(this.B, 3)); l.setAttribute('t', inst(this.W, 1)); l.instanceCount = this.W.length;
      const m = new THREE.Mesh(l, lineMat(u, o.lineW, o.lineCol)); m.material.side = THREE.DoubleSide; m.frustumCulled = false; m.renderOrder = 2; g.add(m);
    }
    for (const p of this.pics) { const m = picture(p, u); m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx, p.ry, 0, 'YXZ'); if (p.name) m.name = p.name; if (p.hidden) m.visible = false; g.add(m); }
    return g;
  }
}
function picture(p, u) {
  const c = document.createElement('canvas'), k = p.res || 220; c.width = Math.max(8, Math.round(p.w * k)); c.height = Math.max(8, Math.round(p.h * k));
  const x = c.getContext('2d'); x.scale(c.width / 100, c.width / 100); p.fn(x, 100, 100 * p.h / p.w);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true;
  const g = new THREE.PlaneGeometry(p.w, p.h), n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(p.glow || 0), 1));
  const m = matCache(p.flat ? { ...u, uAO: { value: 0 } } : { ...u, uAO: { value: 0 } }, t); return new THREE.Mesh(g, m);
}
export function dispose(o) { o.traverse(m => { m.geometry?.dispose(); if (m.material) { m.material.uniforms.map?.value.dispose(); m.material.dispose(); } }); }

export function waterPlane() {
  const g = new THREE.PlaneGeometry(900, 900, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uSun;uniform vec3 uFog;varying vec3 vW;${NOISE}
    void main(){vec2 p=vW.xz;float t=uTime;float d=distance(vW,cameraPosition);
     float n=noise(vec3(p*1.1+vec2(t*.12,-t*.07),t*.18))+.5*noise(vec3(p*2.7-vec2(t*.1,t*.16),t*.3));
     float band=smoothstep(.045,.0,abs(fract(n*2.2)-.5)-.0)*smoothstep(26.,4.,d);
     vec3 V=normalize(cameraPosition-vW);float fr=pow(1.-abs(V.y),3.);
     vec3 c=mix(vec3(.13,.36,.39),uFog*.95,fr*.75);c+=band*.24;c*=.92+.12*n;
     c=mix(c,uFog,smoothstep(40.,260.,d));gl_FragColor=vec4(c*mix(.7,1.,uSun),mix(.66,.97,max(fr,smoothstep(8.,30.,d))));}` }));
  m.renderOrder = 3; m.frustumCulled = false; return m;
}
export function skyDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({ uniforms: { ...shared, uTop: { value: new THREE.Color(0x8fbccb) } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 uFog,uTop;uniform float uTime;varying vec3 v;${NOISE}
    void main(){vec3 d=normalize(v);float n=noise(vec3(d.xz*3./(.25+max(d.y,0.)),uTime*.01))*.6+noise(vec3(d.xz*8./(.25+max(d.y,0.)),1.))*.4;
     vec3 c=mix(uFog,uTop,smoothstep(0.,.55,d.y));c=mix(c,vec3(.95,.96,.94),smoothstep(.5,.78,n)*smoothstep(.02,.25,d.y)*.55);gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -5; m.frustumCulled = false; return m;
}
