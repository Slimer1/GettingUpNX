/* Draws a world: a shaded globe in WebGL, and the plants, mirrors and sparks above it in 2D. */
(function () {
  'use strict';
  var TAU = Math.PI * 2, LIGHT = norm([-.55, .55, .63]);
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* ---- terrain: worked out once per world, so the picture and the plants agree on where land is ---- */
  function noise3(seed) {
    var r = Core.rng(seed), p = new Uint8Array(512), v = new Float32Array(256), i, j, t;
    for (i = 0; i < 256; i++) { p[i] = i; v[i] = r(); }
    for (i = 255; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = p[i]; p[i] = p[j]; p[j] = t; }
    for (i = 0; i < 256; i++) p[i + 256] = p[i];
    return function (x, y, z) {
      var X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      var a = x - X, b = y - Y, c = z - Z;
      X &= 255; Y &= 255; Z &= 255;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
      function h(i, j, k) { return v[p[p[(X + i) & 255] + ((Y + j) & 255)] ^ ((Z + k) & 255)]; }
      return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), a), mix(h(0, 1, 0), h(1, 1, 0), a), b),
                 mix(mix(h(0, 0, 1), h(1, 0, 1), a), mix(h(0, 1, 1), h(1, 1, 1), a), b), c);
    };
  }
  function fbm(n, x, y, z, oct) {
    var s = 0, a = .5, t = 0;
    for (var i = 0; i < oct; i++) { s += a * n(x, y, z); t += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 5; z = z * 2.03 + 31; }
    return s / t;
  }
  function terrain(look, W) {
    var H = W / 2, n = noise3(look.seed), r = Core.rng(look.seed + 1), craters = [];
    for (var k = 0; k < 26; k++) {
      craters.push({ d: norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]), s: .05 + r() * r() * .2 });
    }
    var h = new Float32Array(W * H), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
    var x, y, i, lo = 9, hi = -9;
    for (y = 0; y < H; y++) {
      var la = (y + .5) / H * Math.PI - Math.PI / 2, cl = Math.cos(la), sy = Math.sin(la);
      for (x = 0; x < W; x++) {
        var lo2 = (x + .5) / W * TAU - Math.PI, sx = Math.sin(lo2) * cl, sz = Math.cos(lo2) * cl;
        i = y * W + x;
        var warp = n(sx * 2 + 9, sy * 2 + 9, sz * 2 + 9) * .9;
        var v = fbm(n, sx * 1.7 + 40 + warp, sy * 1.7 + 40, sz * 1.7 + 40 + warp, 6);
        for (k = 0; k < craters.length; k++) {
          var c = craters[k], dot = sx * c.d[0] + sy * c.d[1] + sz * c.d[2];
          if (dot > 1 - c.s * c.s) {
            var q = Math.sqrt(2 * (1 - dot)) / c.s;       // 0 in the middle, 1.41 at the edge
            v += q < 1 ? -.07 * (1 - q * q) + .03 * q * q : .03 * (1.41 - q) / .41;
          }
        }
        h[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
        a[i * 4 + 1] = 255 * clamp((fbm(n, sx * 3.2 + 90, sy * 3.2 + 90, sz * 3.2 + 90, 4) - .22) / .56);
        a[i * 4 + 2] = 255 * clamp((fbm(n, sx * 2.4 + 140 + warp, sy * 4.6 + 140, sz * 2.4 + 140, 5) - .22) / .56);
        a[i * 4 + 3] = 255;
        b[i * 4 + 2] = 255 * n(sx * 28 + 60, sy * 28 + 60, sz * 28 + 60);
        b[i * 4 + 3] = 255;
      }
    }
    for (i = 0; i < h.length; i++) { h[i] = (h[i] - lo) / (hi - lo); a[i * 4] = 255 * h[i]; }
    var sorted = Float32Array.from(h).sort(), sea = sorted[Math.floor(h.length * (.46 + (look.wet || 0)))];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x;
      var e = h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W], u = h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x];
      var g = W / 512 * 9;
      b[i * 4] = 255 * clamp(.5 + e * g / Math.max(.25, Math.sin((y + .5) / H * Math.PI)) * .5); b[i * 4 + 1] = 255 * clamp(.5 + u * g * .5);
    }
    return {
      W: W, H: H, a: a, b: b, sea: sea,
      height: function (d) {
        var X = Math.floor((Math.atan2(d[0], d[2]) / TAU + .5) * W) % W, Y = Math.min(H - 1, Math.floor((Math.asin(d[1]) / Math.PI + .5) * H));
        return h[Y * W + X];
      }
    };
  }

  /* ---- a small repeating texture of fine grain, shared by every world: height, cracks, slope across, slope up ---- */
  var tileData = null;
  function tile() {
    if (tileData) return tileData;
    var N = 256, r = Core.rng(77), h = new Float32Array(N * N), c = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
    function layer(into, cells, amp) {
      var v = [], k; for (k = 0; k < cells * cells; k++) v.push(r());
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var fx = x * cells / N, fy = y * cells / N, X = Math.floor(fx), Y = Math.floor(fy), a = fx - X, b = fy - Y, X1 = (X + 1) % cells, Y1 = (Y + 1) % cells;
        a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        into[y * N + x] += amp * mix(mix(v[Y * cells + X], v[Y * cells + X1], a), mix(v[Y1 * cells + X], v[Y1 * cells + X1], a), b);
      }
    }
    [[5, .40], [10, .26], [21, .17], [43, .11], [86, .06]].forEach(function (l) { layer(h, l[0], l[1]); });
    [[6, .6], [13, .3], [27, .1]].forEach(function (l) { layer(c, l[0], l[1]); });
    function at(x, y) { return h[((y + N) % N) * N + (x + N) % N]; }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var i = (y * N + x) * 4;
      out[i] = 255 * clamp((at(x, y) - .5) * 1.5 + .5); out[i + 1] = 255 * c[y * N + x];
      out[i + 2] = 255 * clamp(.5 + (at(x + 1, y) - at(x - 1, y)) * 5); out[i + 3] = 255 * clamp(.5 + (at(x, y + 1) - at(x, y - 1)) * 5);
    }
    return (tileData = out);
  }

  var VERT = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  var FRAG = `precision highp float;varying vec2 q;
uniform sampler2D A,B,D;uniform vec2 rot;uniform float size;uniform vec3 L,rockA,rockB,seaC,leaf;
// tc: mean surface temperature in deg C. o2: oxygen in %. Everything below reads those, not the progress bars.
uniform float tc,o2,life,sea,time,rad;uniform vec4 taps[6];uniform float kinds[6];
const float PI=3.14159265;
vec3 toObj(vec3 n){float c=cos(rot.y),s=sin(rot.y);n=vec3(n.x,c*n.y+s*n.z,-s*n.y+c*n.z);c=cos(rot.x);s=sin(rot.x);return vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);}
vec3 toView(vec3 n){float c=cos(rot.x),s=sin(rot.x);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);c=cos(rot.y);s=sin(rot.y);return vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);}
vec2 uv(vec3 o){return vec2(atan(o.x,o.z)/(2.*PI)+.5,asin(clamp(o.y,-1.,1.))/PI+.5);}
// fine detail from three sides, so nothing stretches at the poles
vec4 fine(vec3 o,float k){vec3 w=pow(abs(o),vec3(4.));w/=w.x+w.y+w.z;return texture2D(D,o.yz*k)*w.x+texture2D(D,o.xz*k+.31)*w.y+texture2D(D,o.xy*k+.67)*w.z;}
void main(){
 vec2 p=q/rad;float r2=dot(p,p),r=sqrt(r2),aa=2.5/(rad*size);
 float thick=pow(clamp(o2/21.,0.,1.),.6);
 vec3 haze=mix(rockB,vec3(.86,.58,.36),.55);vec3 air=mix(haze,vec3(.34,.66,1.),smoothstep(2.,13.,o2));
 vec3 col=vec3(0.);float al=0.;
 if(r<1.){
  vec3 n=vec3(p,sqrt(1.-r2)),o=toObj(n);vec2 t=uv(o);
  vec4 a=texture2D(A,t),b=texture2D(B,t),f1=fine(o,.9),f2=fine(o,3.1);
  float d1=f1.r-.5,d2=f2.r-.5,lat=abs(o.y),h=a.r+d1*.05+d2*.02,up=h-sea;
  vec3 e=normalize(vec3(o.z,0.,-o.x)+vec3(1e-4,0.,0.)),u=cross(o,e);
  float isSea=1.-smoothstep(-.004,.004,up);
  // the equator runs warmer than the mean and the poles and peaks far colder
  float local=tc+14.-50.*lat*lat-max(up,0.)*32.+(a.g-.5)*14.+d1*10.;
  float liquid=smoothstep(-5.,1.,local+d2*8.);
  float warm=smoothstep(-14.,9.,local);
  vec3 land=mix(rockA,rockB,smoothstep(-.10,.40,up+d1*.22));
  land*=1.+d1*.55+d2*.5;
  // dry belts between the wet tropics and the mild middle
  float arid=smoothstep(.12,.30,lat)*(1.-smoothstep(.42,.60,lat))*smoothstep(.48,.66,a.b+d1*.3);
  land=mix(land,vec3(.80,.64,.40)*(1.+d2*.4),arid*warm*.6);
  float reach=life*1.75-(a.g*.55+max(up,0.)*.8+lat*.34+arid*.30)+.02+d1*.25+d2*.12;
  float g=smoothstep(0.,.10,reach)*step(.001,life)*smoothstep(-40.,-16.,local);
  vec3 tundra=mix(vec3(.46,.36,.17),vec3(.44,.46,.24),smoothstep(-.2,.3,d1+d2));
  vec3 lush=mix(mix(leaf,vec3(.66,.74,.28),.40),leaf*.50,smoothstep(.04,.45,reach+d1*.5));
  lush=mix(lush,vec3(.86,.62,.66),smoothstep(.72,.8,a.b+d2*.2)*smoothstep(.5,.75,life)*.5);
  vec3 green=mix(tundra,lush,warm)*(1.+d2*.7);
  land=mix(land,green,g*(1.-smoothstep(.44,.60,up)));
  land=mix(land,vec3(.88,.80,.60),smoothstep(.028,.004,up)*liquid*.6);
  // snow lies thick in deep cold, then thins and breaks up as the air warms
  float snow=smoothstep(.10,.42,clamp(-local/42.,0.,1.2)+(a.g-.5)*.5+d1*.6+d2*.3-.04)*(1.-smoothstep(-6.,3.,local));
  vec3 iceC=mix(vec3(.74,.81,.86),vec3(.50,.62,.84),smoothstep(-50.,-190.,tc))*(1.+d1*.22+d2*.20);
  land=mix(land,iceC,snow*.95*(1.-g*.65));
  float depth=clamp(-up*4.5,0.,1.);
  vec3 clean=mix(seaC*1.7+vec3(.03,.13,.11),seaC*.62,sqrt(depth));
  vec3 water=mix(mix(vec3(.24,.34,.20),vec3(.09,.15,.11),depth),clean,smoothstep(2.,14.,o2));   // iron-green until oxygen clears it
  float crack=1.-smoothstep(.0,.035,abs(f1.g-.5));
  vec3 pack=mix(iceC*vec3(.80,.90,.97),iceC*vec3(.50,.66,.80),crack*.7+depth*.25);
  vec3 base=mix(land,mix(pack,water,liquid),isSea);
  float wet=isSea*liquid;
  float rough=(1.-wet)*mix(1.,.45,max(isSea,snow*.6));
  vec3 bump=normalize(o-(e*((b.r-.5)*1.5+(f2.b-.5)*.8+(f1.b-.5)*.5)+u*((b.g-.5)*1.5+(f2.a-.5)*.8+(f1.a-.5)*.5))*rough);
  vec3 nn=normalize(mix(toView(bump),n,wet*.96));
  // with no air the shadow line is hard; air softens it and lights the dusk
  float nl=dot(n,L),day=smoothstep(mix(-.03,-.20,thick),mix(.14,.36,thick),nl);
  float lit=clamp(dot(nn,L)*1.0+.14,0.,1.25)*day;
  float drift=time*.0016;vec2 ct=t+vec2(drift,0.);
  float cover=smoothstep(-24.,8.,tc)*smoothstep(1.,14.,o2),cut=.70-.17*cover;
  float cl=texture2D(A,ct).b+d1*.22+d2*.10,c=smoothstep(cut,cut+.20,cl)*cover;
  float shade=smoothstep(cut,cut+.20,texture2D(A,ct+vec2(-.012,.012)).b+d1*.22)*cover;
  col=base*(lit*(1.-shade*.42)*vec3(1.16,1.07,.96)+mix(vec3(.018,.022,.035),vec3(.04,.06,.11),thick));
  vec3 hv=normalize(L+vec3(0.,0.,1.));float sp=pow(max(dot(nn,hv),0.),60.);
  col+=vec3(1.,.92,.76)*(sp*wet*.8+pow(max(dot(nn,hv),0.),24.)*(1.-wet)*max(snow,isSea)*.14)*day*(1.-c);
  float spark=smoothstep(.62,.80,f2.r)*g*(1.-isSea)*(1.-day)*smoothstep(.45,.9,life);col+=vec3(.30,.85,.62)*spark*.30*(1.-c);
  float puff=.80+.35*smoothstep(cut,cut+.35,cl);col=mix(col,vec3(.92,.92,.91)*puff*(day*.92+.04),c*.92);
  col+=vec3(.95,.36,.10)*exp(-nl*nl*38.)*thick*.16*(.4+dot(base,vec3(.33))+c*.7);
  for(int i=0;i<6;i++){float age=taps[i].w;if(age<1.){float d=acos(clamp(dot(o,taps[i].xyz),-1.,1.));
   if(kinds[i]<.5){float s=.10+.34*age;col+=vec3(1.,.36,.08)*exp(-d*d/(s*s)*2.)*(1.-age)*1.1;}
   else if(kinds[i]<1.5){float w=.62*sqrt(age);col+=vec3(.42,.80,1.)*(smoothstep(.10,0.,abs(d-w))+.35*smoothstep(w,0.,d))*(1.-age)*.8;}
   else{float w=.4*sqrt(age);col+=vec3(.62,.86,.28)*smoothstep(.05,0.,abs(d-w))*(1.-age)*.8;}}}
  float rim=pow(1.-n.z,2.4);col=mix(col,air*(day*1.1+.03),clamp(rim*thick,0.,.92));
  col=mix(col,1.-exp(-col*2.0),smoothstep(.45,1.1,max(col.r,max(col.g,col.b))));   // keep highlights from blowing out
  al=smoothstep(1.,1.-aa,r);col*=al;
 }
 if(r>1.-aa){float side=clamp(dot(normalize(vec3(p,.35)),L)*.9+.35,0.,1.);float g=exp(-(max(r,1.)-1.)*mix(34.,11.,thick))*thick*side*.9*smoothstep(1./rad,1.02,r);float k=1.-al;col+=air*g*k;al+=g*.75*k;}
 gl_FragColor=vec4(col,al);}`;

  function Globe(canvas) {
    var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    this.canvas = canvas; this.gl = gl; this.u = {}; this.ok = false;
    if (gl) this.setup();
    var me = this;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); me.ok = false; });
    canvas.addEventListener('webglcontextrestored', function () { me.setup(); if (me.map) me.use(me.look, me.map); });
  }
  Globe.prototype.setup = function () {
    var gl = this.gl, prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.ok = false; return; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var u = this.u = {};
    'A B D rot size L rockA rockB seaC leaf tc o2 life sea time rad taps kinds'.split(' ').forEach(function (k) { u[k] = gl.getUniformLocation(prog, k); });
    gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniform1i(u.D, 2); gl.uniform3fv(u.L, LIGHT);
    this.tex = [gl.createTexture(), gl.createTexture()];
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, tile());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.ok = true;
  };
  Globe.prototype.use = function (look, map) {
    this.look = look; this.map = map;
    if (!this.ok) return;
    var gl = this.gl, u = this.u;
    [map.a, map.b].forEach(function (d, i) {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, map.W, map.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }, this);
    gl.uniform3fv(u.rockA, look.rockA); gl.uniform3fv(u.rockB, look.rockB); gl.uniform3fv(u.seaC, look.sea); gl.uniform3fv(u.leaf, look.leaf);
    gl.uniform1f(u.sea, map.sea);
  };
  Globe.prototype.draw = function (o) {
    if (!this.ok) return;
    var gl = this.gl, u = this.u, c = this.canvas, t = new Float32Array(24), k = new Float32Array(6);
    gl.viewport(0, 0, c.width, c.height);
    for (var i = 0; i < 6; i++) {
      var p = o.taps && o.taps[i];
      t[i * 4 + 3] = 2;
      if (p) { t.set(p.d, i * 4); t[i * 4 + 3] = p.age; k[i] = p.kind; }
    }
    gl.uniform4fv(u.taps, t); gl.uniform1fv(u.kinds, k);
    gl.uniform2f(u.rot, o.yaw, o.pitch); gl.uniform1f(u.size, c.width / 2);
    gl.uniform1f(u.tc, o.tc); gl.uniform1f(u.o2, o.o2); gl.uniform1f(u.life, o.life); gl.uniform1f(u.time, o.time); gl.uniform1f(u.rad, o.rad);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  function toView(d, yaw, pitch) {
    var c = Math.cos(yaw), s = Math.sin(yaw), x = c * d[0] + s * d[2], z = -s * d[0] + c * d[2], y = d[1];
    c = Math.cos(pitch); s = Math.sin(pitch);
    return [x, c * y - s * z, s * y + c * z];
  }
  function toObj(n, yaw, pitch) {
    var c = Math.cos(pitch), s = Math.sin(pitch), y = c * n[1] + s * n[2], z = -s * n[1] + c * n[2], x = n[0];
    c = Math.cos(yaw); s = Math.sin(yaw);
    return [c * x - s * z, y, s * x + c * z];
  }

  /* ---- plants: drawn standing on (0,0), growing toward -y, about one unit tall ---- */
  function blob(g, x, y, rx, ry, col) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }
  function stroke(g, w, col, f) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); f(); g.stroke(); }
  var FLORA = {
    lichen: { size: .055, draw: function (g) { blob(g, -.45, -.05, .42, .34, '#C9B24A'); blob(g, .4, -.1, .4, .36, '#A9BF5C'); blob(g, 0, -.45, .36, .34, '#E0CE74'); blob(g, .05, .2, .3, .26, '#B5A03E'); } },
    moss:   { size: .065, draw: function (g) { blob(g, 0, -.05, .85, .4, '#4F7F2C'); blob(g, -.3, -.25, .4, .28, '#6FA23A'); blob(g, .32, -.2, .32, .22, '#86B94A'); } },
    grass:  { size: .085, draw: function (g) { [[-.45, -.75], [-.2, -1], [.08, -1.05], [.36, -.8], [.55, -.5]].forEach(function (p, i) { stroke(g, .13, i % 2 ? '#8DBB3F' : '#A9CC55', function () { g.moveTo(p[0] * .25, 0); g.quadraticCurveTo(p[0] * .3, p[1] * .6, p[0], p[1]); }); }); } },
    fern:   { size: .1, draw: function (g) {
      [-1, -.45, .45, 1].forEach(function (k) {
        stroke(g, .09, '#2F7A3C', function () { g.moveTo(0, 0); g.quadraticCurveTo(k * .3, -1, k * .8, -.75 + Math.abs(k) * .25); });
        for (var i = 1; i < 6; i++) { var t = i / 6, u = 1 - t, ey = -.75 + Math.abs(k) * .25, x = 2 * u * t * k * .3 + t * t * k * .8, y = -2 * u * t + t * t * ey; blob(g, x, y, .15 * (1.2 - t), .07, '#4FA355'); }
      });
    } },
    flower: { size: .1, draw: function (g, v) {
      var c = ['#F2A0B5', '#F6D860', '#EDEBFA'][v % 3];
      [[-.35, -.65], [.05, -1], [.42, -.6]].forEach(function (p) {
        stroke(g, .07, '#5B9A3B', function () { g.moveTo(0, 0); g.quadraticCurveTo(p[0] * .2, p[1] * .6, p[0], p[1]); });
        for (var i = 0; i < 5; i++) blob(g, p[0] + Math.cos(i * TAU / 5) * .14, p[1] + Math.sin(i * TAU / 5) * .14, .11, .11, c);
        blob(g, p[0], p[1], .08, .08, '#B5651D');
      });
    } },
    pine:   { size: .15, draw: function (g) {
      stroke(g, .12, '#5B4030', function () { g.moveTo(0, 0); g.lineTo(0, -.4); });
      [[.42, -.2, -.65], [.34, -.45, -.88], [.24, -.7, -1.15]].forEach(function (t) {
        g.fillStyle = '#1F5E3A'; g.beginPath(); g.moveTo(-t[0], t[1]); g.quadraticCurveTo(0, t[1] + .12, t[0], t[1]); g.lineTo(0, t[2]); g.fill();
        g.fillStyle = '#35804C'; g.beginPath(); g.moveTo(-t[0], t[1]); g.quadraticCurveTo(-t[0] * .4, t[1] + .1, -.02, t[1]); g.lineTo(0, t[2]); g.fill();
      });
    } },
    oak:    { size: .24, draw: function (g) {
      g.fillStyle = '#6B4A35'; g.beginPath(); g.moveTo(-.16, 0); g.quadraticCurveTo(-.05, -.3, -.07, -.7); g.lineTo(.07, -.7); g.quadraticCurveTo(.05, -.3, .16, 0); g.fill();
      blob(g, 0, -.78, .5, .26, '#2C6B33'); blob(g, -.24, -.88, .3, .22, '#4B9440'); blob(g, .2, -.95, .3, .22, '#3C8239'); blob(g, -.06, -1.06, .26, .17, '#7DBB4E');
    } }
  };
  // Later plants: a trunk of width w and height t, then blobs of leaf as [x, y, rx, ry, colour].
  function tree(size, trunk, w, t, leaves) {
    return { size: size, draw: function (g) {
      g.fillStyle = trunk; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * .45, -t * .5, -w * .5, -t); g.lineTo(w * .5, -t); g.quadraticCurveTo(w * .45, -t * .5, w, 0); g.fill();
      leaves.forEach(function (l) { blob(g, l[0], l[1], l[2], l[3], l[4]); });
    } };
  }
  function petals(g, x, y, n, far, rx, ry, col) { for (var i = 0; i < n; i++) { g.save(); g.translate(x, y); g.rotate(i * TAU / n); blob(g, 0, -far, rx, ry, col); g.restore(); } }
  Object.assign(FLORA, {
    bamboo: { size: .15, draw: function (g) { [[-.25, -.8], [0, -1.1], [.24, -.9]].forEach(function (p, i) {
      stroke(g, .1, i % 2 ? '#A8C94E' : '#86AC3C', function () { g.moveTo(p[0], 0); g.lineTo(p[0] * 1.2, p[1]); });
      for (var k = 1; k < 4; k++) blob(g, p[0] * 1.2 + (k % 2 ? .14 : -.14), p[1] * k / 3.2, .14, .045, '#5E9A38'); }); } },
    toad: tree(.1, '#EFE6D2', .14, .5, [[0, -.6, .5, .26, '#C8432F'], [-.2, -.66, .09, .06, '#FFF1E0'], [.12, -.72, .08, .05, '#FFF1E0'], [.28, -.56, .06, .04, '#FFF1E0'], [-.62, -.16, .2, .12, '#C8432F']]),
    sunf: { size: .14, draw: function (g) { [[-.3, -.75], [.25, -1]].forEach(function (p) {
      stroke(g, .07, '#4E8C35', function () { g.moveTo(0, 0); g.quadraticCurveTo(p[0], -.3, p[0], p[1]); }); petals(g, p[0], p[1], 10, .2, .07, .13, '#F7C52F'); blob(g, p[0], p[1], .15, .15, '#6A3E1C'); }); } },
    willow: { size: .2, draw: function (g) { stroke(g, .16, '#6A5140', function () { g.moveTo(0, 0); g.lineTo(0, -.7); }); blob(g, 0, -.85, .42, .24, '#6E9C48');
      for (var i = -4; i < 5; i++) stroke(g, .08, i % 2 ? '#8DB95B' : '#5D8C3E', function () { g.moveTo(i * .08, -.95); g.quadraticCurveTo(i * .15, -.7, i * .135, -.18 - Math.abs(i % 3) * .06); }); } },
    baobab: tree(.21, '#9A7355', .24, .72, [[-.1, -.45, .13, .3, '#B58B69'], [0, -.8, .52, .13, '#5A8E3A'], [-.36, -.9, .24, .13, '#76A848'], [.34, -.92, .26, .13, '#6A9F42'], [0, -.98, .24, .11, '#8BBB57']]),
    cherry: tree(.2, '#5C3D37', .1, .6, [[0, -.75, .46, .28, '#E88FAE'], [-.26, -.86, .25, .2, '#F7B9CC'], [.22, -.92, .26, .2, '#F4A9C0'], [0, -1.05, .2, .13, '#FFD9E3'], [.5, -.12, .06, .04, '#F7B9CC'], [-.45, -.08, .06, .04, '#F7B9CC']]),
    lily: { size: .15, draw: function (g) { blob(g, 0, -.08, .75, .24, '#2F7D4A'); blob(g, -.1, -.13, .55, .15, '#4FA262'); g.save(); g.translate(.05, -.2);
      [-1, 1, -.5, .5, 0].forEach(function (k) { g.save(); g.rotate(k * .8); blob(g, 0, -.32, .14, .32, k ? (Math.abs(k) === 1 ? '#D98BC2' : '#F0B4DC') : '#FFE3F5'); g.restore(); }); g.restore(); } },
    redwood: tree(.3, '#8C4630', .1, 1, [[0, -.5, .28, .12, '#1F5A35'], [0, -.66, .25, .12, '#2B6E40'], [0, -.82, .21, .12, '#1F5A35'], [0, -.97, .16, .12, '#35804C'], [0, -1.12, .09, .12, '#4A9A5C']]),
    glow: tree(.14, '#CFEFE6', .1, .62, [[0, -.6, .8, .55, 'rgba(90,240,210,.16)'], [0, -.68, .42, .24, '#2FB7A2'], [0, -.74, .3, .14, '#7DF0D8'], [.42, -.26, .17, .1, '#2FB7A2']]),
    lantern: { size: .23, draw: function (g) { stroke(g, .1, '#54423A', function () { g.moveTo(-.1, 0); g.quadraticCurveTo(-.15, -.9, .45, -.85); g.moveTo(-.1, -.5); g.quadraticCurveTo(-.3, -.8, -.5, -.75); }); blob(g, 0, -.98, .45, .13, '#476F3A');
      [[-.48, -.55], [.12, -.62], [.45, -.6]].forEach(function (p) { blob(g, p[0], p[1], .22, .22, 'rgba(255,190,80,.28)'); blob(g, p[0], p[1], .11, .14, '#FFC24D'); blob(g, p[0], p[1], .05, .07, '#FFF3C9'); }); } },
    palm: { size: .24, draw: function (g) { stroke(g, .11, '#8D7355', function () { g.moveTo(0, 0); g.quadraticCurveTo(.02, -.5, .12, -.85); });
      [-1.5, -.9, -.2, .5, 1.2].forEach(function (a) { g.save(); g.translate(.12, -.86); g.rotate(a); blob(g, 0, -.26, .08, .3, a < 0 ? '#3E9A6B' : '#5FBF87'); g.restore(); }); blob(g, .02, -.5, .3, .08, 'rgba(255,255,255,.75)'); blob(g, .16, -.55, .16, .08, 'rgba(255,255,255,.75)'); } },
    crystal: { size: .17, draw: function (g) { [[-.5, -.6, '#8FD3E8'], [.5, -.62, '#B8A2F0'], [-.22, -.95, '#C8F1FA'], [.24, -.9, '#9DB6F5'], [0, -1.15, '#EAFBFF']].forEach(function (p) {
      g.fillStyle = p[2]; g.beginPath(); g.moveTo(0, 0); g.lineTo(p[0] - .13, p[1] * .7); g.lineTo(p[0], p[1]); g.lineTo(p[0] + .13, p[1] * .7); g.fill(); }); } },
    orchid: { size: .17, draw: function (g) { stroke(g, .07, '#4F8A56', function () { g.moveTo(0, 0); g.quadraticCurveTo(-.3, -.6, .12, -.95); }); blob(g, -.2, -.08, .3, .08, '#3C7A48');
      [[.12, -.95, 1], [-.14, -.55, .7]].forEach(function (p) { petals(g, p[0], p[1], 5, .17 * p[2], .1 * p[2], .17 * p[2], '#8C6BE8'); petals(g, p[0], p[1], 5, .1 * p[2], .05 * p[2], .1 * p[2], '#D9C8FF'); blob(g, p[0], p[1], .06, .06, '#FFE27A'); }); } },
    world: tree(.42, '#7A5A42', .2, .75, [[0, -.8, .6, .26, '#1F6B46'], [-.36, -.85, .3, .22, '#2F8A56'], [.34, -.88, .32, .22, '#2A7D4E'], [-.1, -1.02, .36, .22, '#49A866'], [.16, -1.12, .24, .15, '#7FCB7E'], [-.3, -.95, .04, .04, '#FFE99A'], [.3, -.8, .04, .04, '#FFE99A'], [.02, -.86, .04, .04, '#FFE99A'], [.12, -1.08, .04, .04, '#FFE99A']])
  });

  function Scene(els) {
    this.globe = new Globe(els.globe); this.over = els.over; this.g = els.over.getContext('2d');
    this.stars = els.stars; this.box = els.box;
    this.yaw = .6; this.pitch = .28; this.spin = .06; this.time = 0;
    this.taps = []; this.floats = []; this.sites = []; this.show = { heat: 0, oxy: 0, life: 0 };
    this.quality = 1; this.slow = 0; this.calm = false; this.maps = {};
  }
  Scene.RAD = .78;
  Scene.prototype.setPlanet = function (planet, now) {
    this.map = terrain(planet.look, 512);
    this.look = planet.look; this.cold = planet.cold;
    this.globe.use(planet.look, this.map);
    // Planting sites: scattered land, well spread out, each kept for one kind of plant.
    var r = Core.rng(planet.look.seed + 7);
    this.sites = [];
    for (var tries = 0; tries < 6000 && this.sites.length < 126; tries++) {
      var y = r() * 1.7 - .85, a = r() * TAU, q = Math.sqrt(1 - y * y), d = [Math.sin(a) * q, y, Math.cos(a) * q];
      if (this.map.height(d) < this.map.sea + .025) continue;
      if (this.sites.some(function (s) { return s.d[0] * d[0] + s.d[1] * d[1] + s.d[2] * d[2] > .985; })) continue;
      this.sites.push({ d: d, grow: 0, big: .8 + r() * .45, warm: Math.abs(y) + r() * .22 });
    }
    // The first of each kind goes nearest the equator, where the ground thaws first.
    this.sites.sort(function (a, b) { return a.warm - b.warm; });
    this.sites.forEach(function (s, i) { s.v = i; s.kind = ''; });
    this.garden = '';
    if (now) this.show = { heat: now.heat, oxy: now.oxy, life: now.life };
  };
  Scene.prototype.resize = function () {
    var w = this.box.clientWidth, h = this.box.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    this.w = w; this.h = h; this.dpr = dpr;
    var wide = window.innerWidth > window.innerHeight, top = wide ? 26 : this.top || 60;      // keep clear of the name and the hint
    this.R = Math.min(w * .42, (h - top - 34) / 2); this.D = this.R * 2 / Scene.RAD;
    this.cx = w * (wide ? .55 : .5); this.cy = wide ? h * .49 : top + (h - top - 34) / 2;
    var c = this.globe.canvas, px = Math.round(this.D * dpr * this.quality);
    c.width = c.height = px;
    c.style.width = c.style.height = this.D + 'px'; c.style.left = this.cx - this.D / 2 + 'px'; c.style.top = this.cy - this.D / 2 + 'px';
    this.over.width = Math.round(w * dpr); this.over.height = Math.round(h * dpr);
    var s = this.stars, g = s.getContext('2d'), r = Core.rng(5), i;
    s.width = Math.round(w * dpr); s.height = Math.round(h * dpr); g.scale(dpr, dpr);
    for (i = 0; i < w * h / 1500; i++) { g.globalAlpha = .2 + r() * .7; g.fillStyle = r() < .2 ? '#FFD9B0' : '#E6F1F4'; var q = r(); g.beginPath(); g.arc(r() * w, r() * h, .4 + q * q * q * 1.3, 0, TAU); g.fill(); }
  };
  // Where on the ground a touch landed, or null for empty space.
  Scene.prototype.pick = function (x, y) {
    var a = (x - this.cx) / this.R, b = -(y - this.cy) / this.R, r = Math.hypot(a, b);
    if (r > 1.18) return null;
    if (r > .97) { a *= .97 / r; b *= .97 / r; }
    return toObj([a, b, Math.sqrt(1 - a * a - b * b)], this.yaw, this.pitch);
  };
  Scene.prototype.tapAt = function (d, x, y, kind, text) {
    this.taps.unshift({ d: d, age: 0, kind: kind }); this.taps.length = Math.min(6, this.taps.length);
    this.floats.push({ x: x + (Math.random() - .5) * 24, y: y - 18, age: 0, text: text, kind: kind });
    if (this.floats.length > 14) this.floats.shift();
  };
  Scene.prototype.frame = function (dt, s) {
    if (!this.w || !this.map) return;
    var me = this, g = this.g, now = { heat: Core.heatPct(s), oxy: Core.oxyPct(s), life: s.life }, k = 1 - Math.exp(-dt * 3);
    ['heat', 'oxy', 'life'].forEach(function (n) { me.show[n] += (now[n] - me.show[n]) * k; });
    if (!this.calm) { this.time += dt; if (!this.held) this.yaw += this.spin * dt; this.spin += (.06 - this.spin) * Math.min(1, dt * 1.5); }
    this.taps.forEach(function (t) { t.age += dt / 1.1; }); this.taps = this.taps.filter(function (t) { return t.age < 1; });
    this.globe.draw({ tc: this.cold + (15 - this.cold) * this.show.heat, o2: 21 * this.show.oxy, life: this.show.life, yaw: this.yaw, pitch: this.pitch, time: this.time, rad: Scene.RAD, taps: this.taps });
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!this.globe.ok) this.plainGlobe(g);
    this.ring(g, false);
    var sats = this.satellites(s);
    sats.forEach(function (o) { if (o.z < 0) me.satellite(g, o); });
    this.drawFlora(g, dt, s);
    sats.forEach(function (o) { if (o.z >= 0) me.satellite(g, o); });
    this.ring(g, true);
    g.textAlign = 'center'; g.font = '700 17px Gabarito, sans-serif';
    this.floats = this.floats.filter(function (f) {
      f.age += dt; if (f.age > .9) return false;
      g.globalAlpha = Math.min(1, (0.9 - f.age) * 3); g.lineWidth = 4; g.strokeStyle = 'rgba(12,24,30,.75)'; g.lineJoin = 'round';
      g.fillStyle = ['#FFC59B', '#BDE6FF', '#DDF2A0'][f.kind];
      var y = f.y - (me.calm ? 0 : f.age * 46); g.strokeText(f.text, f.x, y); g.fillText(f.text, f.x, y); g.globalAlpha = 1; return true;
    });
  };
  // Shares the planting sites between the plants owned. A plant keeps its spot until something needs the room.
  Scene.prototype.sow = function (own) {
    var key = own.join(); if (key === this.garden) return; this.garden = key;
    var sites = this.sites, want = {}, have = {}, total = 0, fit;
    Core.PLANTS.forEach(function (p, i) { var n = Math.min(18, Math.ceil(Math.pow(own[i], .62) * 1.3)); if (n) { want[p.id] = n; total += n; } });
    fit = Math.min(1, sites.length / Math.max(1, total));
    Object.keys(want).forEach(function (k) { want[k] = Math.max(1, Math.floor(want[k] * fit)); have[k] = 0; });
    sites.forEach(function (t) { if (!t.kind) return; if (want[t.kind] > have[t.kind]) have[t.kind]++; else t.kind = ''; });
    var free = sites.filter(function (t) { return !t.kind; }), left = true;
    while (free.length && left) {       // one of each in turn, so no kind takes all the warm ground
      left = false;
      Object.keys(want).forEach(function (k) { if (have[k] < want[k] && free.length) { var t = free.shift(); t.kind = k; t.grow = 0; have[k]++; left = true; } });
    }
  };
  Scene.prototype.drawFlora = function (g, dt, s) {
    var me = this, R = this.R, list = [];
    this.sow(s.own.plant);
    this.sites.forEach(function (t) {
      if (!t.kind) return;
      t.grow += (1 - t.grow) * Math.min(1, dt * 3.5);
      if (t.grow < .02) return;
      var v = toView(t.d, me.yaw, me.pitch); if (v[2] > -.12) list.push([v, t]);
    });
    list.sort(function (a, b) { return a[0][2] - b[0][2]; });
    list.forEach(function (x) {
      var v = x[0], t = x[1], f = FLORA[t.kind], l = Math.hypot(v[0], v[1]), size = f.size * R * t.big * t.grow;
      var light = v[0] * LIGHT[0] + v[1] * LIGHT[1] + v[2] * LIGHT[2];
      g.save(); g.translate(me.cx + v[0] * R * .995, me.cy - v[1] * R * .995);
      g.globalAlpha = clamp((v[2] + .12) / .17) * mix(.28, 1, clamp((light + .3) / .5));   // fade with the night
      g.rotate(Math.atan2(v[0] * l, v[1] * l + .22 * (1 - l)));
      g.scale(size, size * mix(.6, 1, l));
      f.draw(g, t.v);
      g.restore();
    });
  };
  Scene.prototype.satellites = function (s) {
    var out = [], m = Math.min(5, s.own.heat[3]), u = Math.min(2, s.own.heat[5]), i;
    var me = this;
    function orbit(a, tilt, r, type) { var x = Math.cos(a) * r, z = Math.sin(a) * r; out.push({ type: type, x: me.cx + x * me.R, y: me.cy - z * tilt * me.R + x * .18 * me.R, z: z }); }
    for (i = 0; i < (this.look.moons || 0); i++) orbit(this.time * (.05 + i * .03) + 2.4 + i * 2.6, .22 - i * .4, 1.34 + i * .1, 'moon' + i);
    for (i = 0; i < m; i++) orbit(this.time * .22 + i * TAU / 5, .30, 1.2, 'mirror');
    for (i = 0; i < u; i++) orbit(-this.time * .12 + i * Math.PI + 1, -.42, 1.28, 'sun');
    return out.filter(function (o) { return o.z > 0 || Math.hypot(o.x - me.cx, o.y - me.cy) > me.R * .98; });
  };
  Scene.prototype.ring = function (g, front) {
    var c = this.look.ring; if (!c) return;
    var R = this.R, r = Core.rng(this.look.seed + 3), i;
    g.save(); g.translate(this.cx, this.cy);
    if (!front) { g.beginPath(); g.rect(-this.w, -this.h, this.w * 2, this.h * 2); g.arc(0, 0, R * .995, 0, TAU, true); g.clip('evenodd'); }
    g.rotate(-.30);
    for (i = 0; i < 26; i++) {
      var k = 1.22 + i * .0135, m = .72 + r() * .4;
      if (i === 15 || i === 16) { r(); continue; }      // a gap, as Saturn has
      g.strokeStyle = 'rgba(' + c.map(function (v) { return Math.round(255 * Math.min(1, v * m)); }) + ',' + (.18 + r() * .55).toFixed(2) + ')';
      g.lineWidth = R * .0145; g.beginPath();
      if (front) g.ellipse(0, 0, k * R, k * R * .24, 0, 0, Math.PI); else g.ellipse(0, 0, k * R, k * R * .24, 0, Math.PI, TAU);
      g.stroke();
    }
    g.restore();
  };
  Scene.prototype.satellite = function (g, o) {
    var q = this.R * .06;
    g.save(); g.translate(o.x, o.y);
    if (o.type.slice(0, 4) === 'moon') {
      var mr = this.R * (o.type === 'moon0' ? .105 : .065), mg = g.createRadialGradient(-mr * .45, -mr * .45, mr * .1, 0, 0, mr);
      mg.addColorStop(0, '#E9E4D8'); mg.addColorStop(.55, '#A79F93'); mg.addColorStop(1, '#2A2B30');
      blob(g, 0, 0, mr, mr, mg); [[-.35, -.1, .2], [.12, -.42, .14], [.05, .3, .17]].forEach(function (c) { blob(g, c[0] * mr, c[1] * mr, c[2] * mr, c[2] * mr, 'rgba(60,55,52,.35)'); });
    } else if (o.type === 'sun') {
      var gr = g.createRadialGradient(0, 0, q * .3, 0, 0, q * 2.8); gr.addColorStop(0, 'rgba(255,214,130,.9)'); gr.addColorStop(.35, 'rgba(255,150,60,.45)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, q * 2.8, 0, TAU); g.fill(); blob(g, 0, 0, q * .8, q * .8, '#FFF0C4');
    } else {
      g.rotate(-.5); g.fillStyle = '#3F78A8'; g.fillRect(-q * 1.5, -q * .28, q * 3, q * .56); g.fillStyle = '#8DB9D6'; g.fillRect(-q * 1.5, -q * .28, q * 3, q * .16); blob(g, 0, 0, q * .66, q * .66, '#C9862E'); blob(g, -q * .06, -q * .06, q * .52, q * .52, '#FFE7AE');
    }
    g.restore();
  };
  // Phones without WebGL still get a world, just a plainer one.
  Scene.prototype.plainGlobe = function (g) {
    var s = this.show, R = this.R, gr = g.createRadialGradient(this.cx - R * .4, this.cy - R * .4, R * .1, this.cx, this.cy, R);
    function c(a, b, t, m) { return 'rgb(' + a.map(function (v, i) { return Math.round(255 * mix(v, b[i], t) * m); }) + ')'; }
    var base = this.look.rockB.map(function (v, i) { return mix(v, [.8, .87, .92][i], 1 - s.heat); });
    gr.addColorStop(0, c(base, this.look.leaf, s.life, 1.1)); gr.addColorStop(1, c(base, this.look.leaf, s.life, .3));
    blob(g, this.cx, this.cy, R, R, gr);
  };
  Scene.prototype.adapt = function (ms) {   // drop the globe's resolution if frames run long
    this.slow = ms > 30 ? this.slow + 1 : Math.max(0, this.slow - .5);
    if (this.slow > 45 && this.quality > .5) { this.quality -= .2; this.slow = 0; this.resize(); }
  };
  // Little portraits for the list of worlds.
  Scene.prototype.portrait = function (planet, v) {
    var c = this.pc, key = planet.name + (v.life >= 1 ? '+' : '-');
    if (this.maps[key]) return this.maps[key];
    if (!this.pg) { c = this.pc = document.createElement('canvas'); c.width = c.height = 160; this.pg = new Globe(c); }
    if (!this.pg.ok) return '';
    this.pg.use(planet.look, terrain(planet.look, 128));
    this.pg.draw({ tc: planet.cold + (15 - planet.cold) * v.heat, o2: 21 * v.oxy, life: v.life, yaw: .6, pitch: .28, time: 0, rad: .86 });
    return (this.maps[key] = this.pc.toDataURL());
  };

  window.Scene = Scene;
})();
