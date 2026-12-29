// Ink and wash. Every room is one lit mesh, one set of pen lines and one set of soft shadows,
// and all three "draw themselves" outward from the door you opened (uReveal).
import * as THREE from '../vendor/three.module.min.js';
import { settle } from './flat.js';
export { THREE };

export const shared = {
  uTime: { value: 0 }, uFog: { value: new THREE.Color(0xdfe4dc) }, uSun: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) },
};
const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

export function roomUniforms(lamp = 0xffd9a0) {
  return { ...shared, uReveal: { value: 99 }, uOrigin: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3(0, 3.4, 0) },
    uLampCol: { value: new THREE.Color(lamp) }, uOn: { value: 1 }, uAO: { value: 1 }, uH: { value: 4 }, uDir: { value: 0 }, uFogFar: { value: 80 }, uPat: { value: 0 }, uAcc: { value: new THREE.Color(0) } };
}
const VERT = `
attribute float aE; varying vec3 vW,vN,vL,vC; varying float vE; varying vec2 vUv;
void main(){vL=position;vC=color;vE=aE;vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = `
uniform float uTime,uReveal,uOn,uAO,uH,uSun,uFogFar,uDir,uPat;uniform vec3 uAcc,uFog,uOrigin,uLamp,uLampCol;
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
 // printed wallpaper, on the flat of the walls only
 if(uPat>.5&&vL.y>1.18&&vL.y<uH-.33&&abs(N.y)<.3&&max(abs(vL.x),abs(vL.z))>4.44&&max(abs(vL.x),abs(vL.z))<4.6){
  vec2 q=vec2(abs(vN.x)>.5?vL.z:vL.x,vL.y);if(abs(vL.x)>4.44&&abs(vL.z)<4.44)q.x=vL.z;else if(abs(vL.z)>4.44&&abs(vL.x)<4.44)q.x=vL.x;float m=0.;
  if(uPat<1.5){float s=abs(fract(q.x*2.)-.5);m=smoothstep(.2,.17,s)*.55+smoothstep(.03,.015,abs(s-.27))*.8;}
  else if(uPat<2.5){vec2 g=fract(vec2(q.x+q.y,q.x-q.y)*1.25);m=smoothstep(.05,.02,min(min(g.x,1.-g.x),min(g.y,1.-g.y)))*.7+smoothstep(.12,.09,length(g-.5));}
  else if(uPat<3.5){vec2 c=q*2.2;c.x+=.5*mod(floor(c.y),2.);vec2 g=fract(c)-.5;float a=atan(g.y,g.x);m=smoothstep(.02,-.02,length(g)-.12-.07*cos(a*5.));m+=smoothstep(.025,.01,abs(g.x+.08*sin(g.y*9.)))*step(g.y,-.1)*.7;}
  else if(uPat<4.5){vec2 c=q*vec2(1.6,3.6);c.x+=.5*mod(floor(c.y),2.);vec2 g=fract(c);m=(smoothstep(.05,.02,min(g.x,1.-g.x))+smoothstep(.09,.05,min(g.y,1.-g.y)));base=mix(base,base*(.8+.35*hash(vec3(floor(c),1.))),.8);base=mix(base,vec3(.16,.2,.22),clamp(m,0.,1.)*.42);m=0.;}
  else if(uPat<5.5){float g=fract(q.x*2.4);base=mix(base,vec3(.16,.2,.22),smoothstep(.045,.02,min(g,1.-g))*.45);}
  else{vec2 c=q*vec2(1.25,.95);c.x+=.5*mod(floor(c.y),2.);vec2 g=abs(fract(c)-.5);float d=g.x*1.25+g.y;m=smoothstep(.025,.01,abs(d-.46))+smoothstep(.02,0.,abs(length(g*vec2(1.6,1.))-.2)-.018)+smoothstep(.1,.08,d);}
  base=mix(base,mix(base*.72,uAcc,.35),clamp(m,0.,1.)*.62);}
 float far=distance(vW,cameraPosition),fd=smoothstep(130.,45.,far);float n1=mix(noise(vW*.06),noise(vW*1.3),fd),n2=mix(.5,noise(vW*6.),fd),n3=mix(.5,noise(vW*38.),smoothstep(40.,12.,far));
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
 vec3 warm=mix(mix(vec3(.93,.97,1.),vec3(1.08,1.02,.92),min(uDir,1.)),uLampCol,.55*uOn);
 vec3 col=base*mix(vec3(.25,.33,.4),warm*1.12,clamp(lit,0.,1.15));
 col*=.9+.13*n1+.09*n2;                         // the wash dries unevenly
 col+=base*vE*1.1;
 // the wash runs outward from the door
 float D=distance(vW,uOrigin)+(n1-.5)*2.4+(n2-.5)*.7,Rr=uReveal*17.-3.;
 vec3 paper=vec3(.92,.925,.905)*(.88+.12*ao)*(.95+.05*N.y);paper=mix(paper,base,.05);
 float w=smoothstep(Rr+.12,Rr-.12,D);
 float live=step(uReveal,50.);float ring=smoothstep(.75,0.,abs(D-Rr+.35))*live;
 float run=noise(vec3(vW.x*3.,vW.y*.5,vW.z*3.));w=max(w,live*smoothstep(Rr+1.5*run*(1.-abs(N.y))+.1,Rr+1.5*run*(1.-abs(N.y))-.1,D)); // it runs down the walls
 float spl=live*smoothstep(.79,.83,noise(vW*7.))*smoothstep(3.2,.4,D-Rr);w=max(w,spl);                                         // and spatters ahead
 col=mix(paper,col*(1.-.35*ring),w);
 col*=.965+.07*n3;
 float f=smoothstep(8.,uFogFar,distance(vW,cameraPosition));col=mix(col,uFog,f*f*.9);
 gl_FragColor=vec4(pow(col,vec3(.86)),1.);
}`;
const matCache = (u, map) => new THREE.ShaderMaterial({ uniforms: map ? { ...u, map: { value: map } } : u, defines: map ? { MAP: 1 } : {},
  vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: map ? -2 : 1 }); // no slope in it: that lets the buried ends of things show through where they meet

// Pen lines: screen-space quads, trimmed at the near plane, drawn from the door outward.
const lineMat = (u, w = 1.5, col = 0x16252c) => new THREE.ShaderMaterial({ uniforms: { ...u, uW: { value: w }, uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 a,b,k;attribute float t;uniform vec2 uRes;uniform float uW,uReveal;uniform vec3 uOrigin;varying float vA;varying float vT;varying vec3 vW,vK;
  void main(){vK=k;vec3 A=(modelMatrix*vec4(a,1.)).xyz,B=(modelMatrix*vec4(b,1.)).xyz;
   if(distance(A,uOrigin)>distance(B,uOrigin)){vec3 s=A;A=B;B=s;}
   float R=uReveal*26.-.5,dA=distance(A,uOrigin);float g=clamp((R-dA)/(distance(A,B)+.6),0.,1.);vec3 u=normalize(B-A+vec3(1e-5));float live=step(uReveal,50.),wet=live*clamp(1.-(R-dA-distance(A,B))*.16,0.,1.);B=mix(A,B,g);B+=u*.16*wet*step(.99,g);A-=u*.08*wet;vT=live*step(.001,g)*step(g,.995);
   vec4 p=viewMatrix*vec4(A,1.),q=viewMatrix*vec4(B,1.);float nz=-.105;
   if(p.z>nz&&q.z<nz)p=mix(p,q,(nz-p.z)/(q.z-p.z));else if(q.z>nz&&p.z<nz)q=mix(q,p,(nz-q.z)/(p.z-q.z));
   p.xyz*=.9984;q.xyz*=.9984;vec4 P=projectionMatrix*p,Q=projectionMatrix*q;vec2 dir=(Q.xy/Q.w-P.xy/P.w)*uRes;float l=length(dir);dir=l>1e-4?dir/l:vec2(1,0);
   vec4 o=position.y<.5?P:Q;float dist=position.y<.5?-p.z:-q.z;float th=uW*t*clamp(5./max(dist,.1),.45,1.7)*(position.y>.5?1.+1.3*vT:1.);
   vW=position.y<.5?A:B;vA=(g<=0.||(p.z>nz&&q.z>nz))?0.:clamp(14./max(dist,1.),.12,1.);
   o.xy+=vec2(-dir.y,dir.x)*position.x*th*2./uRes*o.w;o.z-=.00004*o.w;gl_Position=vA==0.?vec4(2,2,2,1):o;}`,
  fragmentShader: `uniform vec3 uCol;varying float vA;varying vec3 vW,vK;${NOISE}
  void main(){float n=noise(vW*9.);float a=vA*(.5+.5*n);gl_FragColor=vec4(vK+uCol-vec3(.086,.145,.173),a);}` });

const shadowMat = u => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4,
  vertexShader: `attribute float s;varying float v;varying vec3 vW;void main(){v=s;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uReveal;uniform vec3 uOrigin;varying float v;varying vec3 vW;void main(){float r=smoothstep(uReveal*17.-3.,uReveal*17.-5.,distance(vW,uOrigin));gl_FragColor=vec4(.04,.1,.13,v*v*.5*r);}` });

const unit = {}; // cached shapes with their pen edges
function shape(k, make, thr = 28) {
  return unit[k] ||= (() => { let g = make(); const e = new THREE.EdgesGeometry(g, thr).attributes.position.array; if (g.index) g = g.toNonIndexed();
    return { p: g.attributes.position.array, n: g.attributes.normal.array, e, k }; })();
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Vector3(), NM = new THREE.Matrix3(), C = new THREE.Color();
let jit = 1; const jr = () => (jit = (jit * 16807) % 2147483647) / 2147483647;

export class Build {
  constructor() { this.P = []; this.N = []; this.K = []; this.X = []; this.A = []; this.B = []; this.W = []; this.LC = []; this.SP = []; this.SA = []; this.solids = []; this.pics = []; this.acts = []; this.spots = []; this.plan = []; this.T = null; this.ry = 0; }
  at(x, z, ry = 0, y = 0) { this.T = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); this.ry = ry; return this; } // everything after this is placed from here
  home() { this.T = null; this.ry = 0; return this; }
  p3(x, y, z) { V.set(x, y, z); return this.T ? V.applyMatrix4(this.T) : V; }
  // o: {ry,rx,rz, solid, glow, line, jitter, plan}
  add(sh, x, y, z, w, h, d, col, o = {}) {
    E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); M.compose(T.set(x, y, z), Q.setFromEuler(E), S.set(w, h, d)); if (this.T) M.premultiply(this.T); NM.getNormalMatrix(M); if (Build.track) (this.prims ||= []).push([sh.k, M.clone().invert().elements]);
    C.setHex(col, ''); if (o.jitter) { const j = 1 + (jr() - .5) * o.jitter; C.multiplyScalar(j); }
    for (let i = 0; i < sh.p.length; i += 3) {
      V.fromArray(sh.p, i).applyMatrix4(M); this.P.push(V.x, V.y, V.z); V.fromArray(sh.n, i).applyMatrix3(NM).normalize(); this.N.push(V.x, V.y, V.z);
      this.K.push(C.r, C.g, C.b); this.X.push(o.glow || 0);
    }
    // fine things are drawn with a finer pen, in a darker shade of themselves, or they'd be nothing but outline
    const r2 = sh.k[0] === 'b' && sh.k.slice(0, 3) !== 'box' || /^(cyl|half)/.test(sh.k) ? 2 : 1, da = w * r2, db = sh.k === 'ball' || sh.k === 'blob' ? h * 2 : h, dc = d * r2, mid = sh.k.startsWith('ring') ? w * parseFloat(sh.k.slice(4)) * 2.4 : Math.max(Math.min(da, db), Math.min(Math.max(da, db), dc)), fine = Math.max(0, Math.min(1, (.17 - mid) / .11)), ink = [.086 + (C.r * .4 - .086) * fine, .145 + (C.g * .4 - .145) * fine, .173 + (C.b * .4 - .173) * fine], lw = (o.line ?? 1) * (1 - .5 * fine) * Math.max(.5, Math.min(1, Math.min(da, db, dc) / .045));
    if (lw) for (let i = 0; i < sh.e.length; i += 6) { V.fromArray(sh.e, i).applyMatrix4(M); this.A.push(V.x, V.y, V.z); V.fromArray(sh.e, i + 3).applyMatrix4(M); this.B.push(V.x, V.y, V.z); this.W.push(lw); this.LC.push(...ink); }
    return this;
  }
  foot(x, z, w, d, ry = 0, solid, plan, sh = true) {
    ry += this.ry; if (this.T) { this.p3(x, 0, z); x = V.x; z = V.z; } const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    if (solid) this.solids.push([x - hw, z - hd, x + hw, z + hd]);
    if (plan) this.plan.push([x - hw, z - hd, x + hw, z + hd]);
    if (sh) { const o = .38, a = [[-hw * .8, -hd * .8], [hw * .8, -hd * .8], [hw * .8, hd * .8], [-hw * .8, hd * .8]], b = [[-hw - o, -hd - o], [hw + o, -hd - o], [hw + o, hd + o], [-hw - o, hd + o]];
      const v = (p, k) => { this.SP.push(x + p[0], .02, z + p[1]); this.SA.push(k); };
      v(a[0], 1); v(a[1], 1); v(a[2], 1); v(a[0], 1); v(a[2], 1); v(a[3], 1);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; v(a[i], 1); v(b[i], 0); v(b[j], 0); v(a[i], 1); v(b[j], 0); v(a[j], 1); } }
  }
  box(x, y, z, w, h, d, col, o = {}) { if (o.solid) this.foot(x, z, w, d, o.ry, true, true); return this.add(o.bare ? shape('box' + o.bare, () => { const g = new THREE.BoxGeometry(1, 1, 1), i = [...g.index.array]; g.setIndex(i.filter((_, k) => !o.bare.includes('xyz'[k / 12 | 0]))); return g; }) : shape('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y + h / 2, z, w, h, d, col, o); } // bare: without the faces along these axes, for a piece let into a wall
  cyl(x, y, z, r, h, col, o = {}) { const t = o.top ?? 1, seg = o.seg || 14; if (o.solid) this.foot(x, z, r * 2, r * 2, 0, true, true);
    return this.add(shape(`cyl${t}/${seg}/${o.open ? 1 : 0}`, () => new THREE.CylinderGeometry(t, 1, 1, seg, 1, !!o.open), seg > 8 ? 40 : 28), x, y + (o.mid ? 0 : h / 2), z, r, h, r, col, o); }
  ball(x, y, z, r, col, o = {}) { return this.add(shape('ball', () => new THREE.IcosahedronGeometry(1, 2), 50), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), col, o); }
  blob(x, y, z, r, col, o = {}) { return this.add(shape('blob', () => new THREE.IcosahedronGeometry(1, 1), 60), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), col, o); } // a rougher ball, for leaves and rocks
  pin(x, z) { (this.pins ||= []).push([this.P.length, this.A.length, this.SP.length, this.solids.length, this.pics.length, this.acts.length, this.subs?.length || 0, x === undefined ? null : [x, z]]); return this; } // from here on is one thing, standing at x, z, and moves as one
  warp(f) { // carry everything built so far to where f says: things pinned to a spot go with it, and the rest follows point by point
    const L = [[0, 0, 0, 0, 0, 0, 0, null], ...this.pins || []]; this.pin(); L.push(this.pins.at(-1));
    for (let n = 0; n + 1 < L.length; n++) { const p = L[n][7], o = p && f(...p), g = p ? (x, z) => [x + o[0] - p[0], z + o[1] - p[1]] : f, to = (l, a, w) => { for (let i = L[n][w]; i < L[n + 1][w]; i++) l(a[i]); };
      for (const [a, w] of [[this.P, 0], [this.A, 1], [this.B, 1], [this.SP, 2]]) for (let i = L[n][w]; i < L[n + 1][w]; i += 3) [a[i], a[i + 2]] = g(a[i], a[i + 2]);
      to(s => { [s[0], s[1]] = g(s[0], s[1]); [s[2], s[3]] = g(s[2], s[3]); }, this.solids, 3); to(q => { [q.x, q.z] = g(q.x, q.z); }, this.pics, 4); to(a => { [a.p.x, a.p.z] = g(a.p.x, a.p.z); }, this.acts, 5); to(q => { [q.x, q.z] = g(q.x, q.z); }, this.subs || [], 6); } return this; }
  ramp(x0, z0, x1, z1, y0, y1, along = 'x') { (this.ramps ||= []).push([[x0, y0, z0], [x1, along === 'x' ? y1 : y0, z0], [x0, along === 'x' ? y0 : y1, z1]].map(p => { this.p3(...p); return [V.x, V.y, V.z]; })); return this; } // a slope you can walk on: y0 at the first corner's side, y1 at the other
  lift(f) { // set everything built so far on ground that rolls
    for (const a of [this.P, this.A, this.B, this.SP]) for (let i = 0; i < a.length; i += 3) a[i + 1] += f(a[i], a[i + 2]);
    for (const p of [...this.pics, ...this.subs || []]) p.y += f(p.x, p.z); for (const a of this.acts) a.p.y += f(a.p.x, a.p.z); return this; }
  half(x, y, z, r, col, o = {}) { return this.add(shape('half', () => new THREE.SphereGeometry(1, 14, 6, 0, 6.2832, 0, 1.5708), 50), x, y, z, r, r * (o.sy || 1), r, col, o); }
  coffin(x, y, z, w, h, d, col, o = {}) { // six-sided: narrow at the head, widest at the shoulder, tapering to the foot
    return this.add(shape('coffin', () => { const q = new THREE.Shape(); [[-.3, .5], [.3, .5], [.5, .22], [.27, -.5], [-.27, -.5], [-.5, .22]].forEach(([u, v], i) => i ? q.lineTo(u, v) : q.moveTo(u, v)); return new THREE.ExtrudeGeometry(q, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5).rotateX(-Math.PI / 2); }), x, y + h / 2, z, w, h, d, col, o); }
  prism(x, y, z, w, h, d, col, o = {}) { // a roof: ridge along z
    return this.add(shape('prism', () => { const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; }), x, y, z, w, h, d, col, o); }
  hip(x, y, z, w, h, d, col, o = {}) { const t = o.top ?? .5; return this.add(shape('hip' + t, () => { const g = new THREE.CylinderGeometry(t * .7071, .7071, 1, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, .5, 0); return g; }), x, y, z, w, h, d, col, o); }
  peak(x, y, z, r, h, seed, rock, snow) { // a mountain: a cone pushed about, with snow above a ragged line
    const n = 15, m = 6, f = i => { const v = Math.sin((i + seed * 7.3) * 12.9898) * 43758.5453; return v - Math.floor(v); }, P = [], c1 = new THREE.Color(rock), c2 = new THREE.Color(snow);
    for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const t = j / m, a = (i + (f(i * 3 + j) - .5) * .5) / n * 6.2832, spur = 1 + (i % 3 === 0 ? .26 : -.1) * Math.sin(t * 3.1) + (f(i + j * 17) - .5) * .22, R = r * Math.pow(1 - t, .82) * spur; P.push([x + Math.cos(a) * R, y + h * Math.pow(t, 1.12) * (j === m ? 1 : 1 + (f(i * 5 + j * 11) - .5) * .16), z + Math.sin(a) * R]); }
    const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3(), nn = new THREE.Vector3(), tri = (A, B, D) => { a3.fromArray(P[A]); b3.fromArray(P[B]); c3.fromArray(P[D]); nn.crossVectors(b3.clone().sub(a3), c3.clone().sub(a3)).normalize(); if (nn.y < 0) nn.negate(); const top = (a3.y + b3.y + c3.y) / 3 - y > h * (.5 + f(A + B) * .16), c = top ? c2 : c1, k = .93 + f(A * 3 + D) * .12; for (const v of [a3, b3, c3]) { this.P.push(v.x, v.y, v.z); this.N.push(nn.x, nn.y, nn.z); this.K.push(c.r * k, c.g * k, c.b * k); this.X.push(0); } };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const p = j * n + i, q = j * n + (i + 1) % n; tri(p, q, p + n); if (j < m - 1) tri(q, q + n, p + n); if (i % 3 === 0) { this.A.push(...P[p]); this.B.push(...P[p + n]); this.W.push(1.2); this.LC.push(.086, .145, .173); } }
    return this; }
  ring(x, y, z, r, t, col, o = {}) { return this.add(shape('ring' + (t / r).toFixed(2), () => new THREE.TorusGeometry(1, t / r, 6, 20), 70), x, y, z, r, r, r, col, o); }
  line(x1, y1, z1, x2, y2, z2, w = 1) { this.p3(x1, y1, z1); this.A.push(V.x, V.y, V.z); this.p3(x2, y2, z2); this.B.push(V.x, V.y, V.z); this.W.push(w); this.LC.push(.086, .145, .173); return this; }
  // a canvas painted by fn, hung with its face to +z then turned by ry
  pic(x, y, z, w, h, ry, fn, o = {}) { this.p3(x, y, z); x = V.x; y = V.y; z = V.z; ry += this.ry; this.pics.push({ x, y, z, w, h, ry, rx: o.rx || 0, fn, ...o }); return this; }
  act(x, y, z, r, label, run, o = {}) { this.acts.push({ p: this.p3(x, y, z).clone(), r, label, run, ...o }); return this; }
  spot(x, y, z) { this.p3(x, y, z); this.spots.push([V.x, V.y, V.z]); return this; }
  sub(name, x, y, z, fn) { const s = new Build(); fn(s); this.p3(x, y, z); (this.subs ||= []).push({ name, x: V.x, y: V.y, z: V.z, ry: this.ry, build: s }); return this; }

  settle(far = this.far) { if (!this.set) { this.set = 1; far ? settle(this, .009, .014) : settle(this, .0013, .003); } return this; } // things seen from across the garden need more room between them
  mesh(u, o = {}) { if (o.chunk) this.far = 1; this.settle(); // o.chunk: metres across a tile, so that whatever is behind you isn't drawn
    const g = new THREE.Group(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), q = o.chunk, key = (x, z) => { if (!q) return ''; const far = Math.abs(x) > 106 || Math.abs(z + 49) > 127, w = far ? q * 5 : q; return (far ? 'f' : '') + Math.floor(x / w) + ',' + Math.floor(z / w); }, tiles = new Map(), tile = k => { let t = tiles.get(k); if (!t) tiles.set(k, t = { T: [], L: [] }); return t; };
    if (q) { const P = this.P; for (let i = 0; i < P.length; i += 9) tile(key((P[i] + P[i + 3] + P[i + 6]) / 3, (P[i + 2] + P[i + 5] + P[i + 8]) / 3)).T.push(i / 9); for (let i = 0; i < this.W.length; i++) tile(key((this.A[i * 3] + this.B[i * 3]) / 2, (this.A[i * 3 + 2] + this.B[i * 3 + 2]) / 2)).L.push(i); } else tile('');
    const part = (a, l, n) => { if (!q) return new Float32Array(a); const r = new Float32Array(l.length * n); for (let i = 0; i < l.length; i++) for (let j = 0; j < n; j++) r[i * n + j] = a[l[i] * n + j]; return r; }, mat = matCache(u), lm = this.W.length ? lineMat(u, o.lineW, o.lineCol) : null; if (lm) lm.side = THREE.DoubleSide;
    for (const { T, L } of tiles.values()) {
      if (q ? T.length : this.P.length) { const b = new THREE.BufferGeometry(), at = (n, a, k) => b.setAttribute(n, new THREE.BufferAttribute(part(a, T, k * 3), k)); at('position', this.P, 3); at('normal', this.N, 3); at('color', this.K, 3); at('aE', this.X, 1); b.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.attributes.position.count * 2), 2)); g.add(new THREE.Mesh(b, mat)); }
      if (q ? L.length : this.W.length) { const l = new THREE.InstancedBufferGeometry(); l.setAttribute('position', f([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); l.setIndex([0, 1, 2, 0, 2, 3]);
        const a = part(this.A, L, 3), c = part(this.B, L, 3), inst = (a, n) => new THREE.InstancedBufferAttribute(a, n); l.setAttribute('a', inst(a, 3)); l.setAttribute('b', inst(c, 3)); l.setAttribute('t', inst(part(this.W, L, 1), 1)); l.setAttribute('k', inst(part(this.LC, L, 3), 3)); l.instanceCount = a.length / 3;
        const box = new THREE.Box3().setFromArray(a).union(new THREE.Box3().setFromArray(c)); l.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); l.boundingSphere.radius += .6; l.boundingBox = box; const m = new THREE.Mesh(l, lm); m.renderOrder = 2; g.add(m); } }
    if (this.SP.length && o.shadow !== false) { const s = new THREE.BufferGeometry(); s.setAttribute('position', f(this.SP, 3)); s.setAttribute('s', f(this.SA, 1)); const m = new THREE.Mesh(s, shadowMat(u)); m.renderOrder = 1; g.add(m); }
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

export function skyDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({ uniforms: { ...shared, uTop: { value: new THREE.Color(0x86b4c9) } }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 uFog,uTop;uniform float uTime;varying vec3 v;${NOISE}
    void main(){vec3 d=normalize(v);float n=noise(vec3(d.xz*3./(.25+max(d.y,0.)),uTime*.01))*.6+noise(vec3(d.xz*8./(.25+max(d.y,0.)),1.))*.4;
     vec3 c=mix(uFog,uTop,smoothstep(0.,.55,d.y));c=mix(c,vec3(.95,.96,.94),smoothstep(.5,.78,n)*smoothstep(.02,.25,d.y)*.55);gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -5; m.frustumCulled = false; return m;
}

