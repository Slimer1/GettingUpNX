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
  // Rows are worked out in slices so a finer map can be made in the background. `like` is the coarse map it must agree with.
  function terrainJob(look, W, like) {
    var H = W / 2, n = noise3(look.seed), r = Core.rng(look.seed + 1), craters = [];
    for (var k = 0; k < 26; k++) {
      craters.push({ d: norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]), s: .05 + r() * r() * .2 });
    }
    var h = new Float32Array(W * H), a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
    var x, y, i, lo = 9, hi = -9;
    function row(y) {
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
        var chain = 1 - Math.abs(2 * fbm(n, sx * 2.3 + 70 + warp, sy * 2.3 + 70, sz * 2.3 + 70, 4) - 1) * 3.2;
        if (chain > 0) v += chain * chain * .13 * clamp((v - .44) * 6);
        h[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
        a[i * 4 + 1] = 255 * clamp((fbm(n, sx * 3.2 + 90, sy * 3.2 + 90, sz * 3.2 + 90, 4) - .22) / .56);
        a[i * 4 + 2] = 255 * clamp((fbm(n, sx * 2.4 + 140 + warp, sy * 4.6 + 140, sz * 2.4 + 140, 5) - .22) / .56);
        a[i * 4 + 3] = 255;
        var bed = Math.abs(fbm(n, sx * 3.1 + 200 + warp * .6, sy * 3.1 + 200, sz * 3.1 + 200, 5) - .5);
        b[i * 4 + 2] = 255 * clamp(1 - bed / .016);
        b[i * 4 + 3] = 255;
      }
    }
    function finish() {
    if (like) { lo = like.lo; hi = like.hi; }
    for (i = 0; i < h.length; i++) { h[i] = (h[i] - lo) / (hi - lo); a[i * 4] = 255 * clamp(h[i]); }
    var sorted = like ? null : Float32Array.from(h).sort(), sea = like ? like.sea : sorted[Math.floor(h.length * (.46 + (look.wet || 0)))];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      i = y * W + x;
      var e = h[y * W + (x + 1) % W] - h[y * W + (x + W - 1) % W], u = h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x];
      var g = W / 512 * 9;
      b[i * 4] = 255 * clamp(.5 + e * g / Math.max(.25, Math.sin((y + .5) / H * Math.PI)) * .5); b[i * 4 + 1] = 255 * clamp(.5 + u * g * .5);
    }
    return {
      W: W, H: H, a: a, b: b, sea: sea, lo: lo, hi: hi,
      height: function (d) {
        var X = Math.floor((Math.atan2(d[0], d[2]) / TAU + .5) * W) % W, Y = Math.min(H - 1, Math.floor((Math.asin(d[1]) / Math.PI + .5) * H));
        return h[Y * W + X];
      }
    };
    }
    var done = 0;
    return function (ms) {      // work for about this long; returns the map once it is ready
      var end = performance.now() + ms;
      while (done < H) { row(done++); if (performance.now() > end) return null; }
      return finish();
    };
  }
  function terrain(look, W) { return terrainJob(look, W)(1e9); }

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
` + Life.COMMON + Life.SKY + `
uniform sampler2D B;uniform float size;uniform vec3 rockA,seaC,leaf;
// tc: mean surface temperature in deg C. o2: oxygen in %. Everything below reads those, not the progress bars.
uniform float life,sea,rad;uniform vec4 taps[6];uniform float kinds[6];
// fine detail from three sides, so nothing stretches at the poles
vec4 fine(vec3 o,float k){vec3 w=pow(abs(o),vec3(4.));w/=w.x+w.y+w.z;return texture2D(D,o.yz*k)*w.x+texture2D(D,o.xz*k+.31)*w.y+texture2D(D,o.xy*k+.67)*w.z;}
void main(){
 vec2 p=q/rad;float r2=dot(p,p),r=sqrt(r2),aa=2.5/(rad*size);
 float thick=thickness();vec3 air=airColour();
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
  float river=smoothstep(.45,.75,b.b+d2*.12)*(1.-isSea)*(1.-smoothstep(.16,.30,up))*smoothstep(-10.,2.,local);   // streams run once the ground thaws
  float depth=clamp(-up*4.5,0.,1.);
  vec3 clean=mix(seaC*1.7+vec3(.03,.13,.11),seaC*.62,sqrt(depth));
  vec3 water=mix(mix(vec3(.24,.34,.20),vec3(.09,.15,.11),depth),clean,smoothstep(2.,14.,o2));   // iron-green until oxygen clears it
  float crack=1.-smoothstep(.0,.035,abs(f1.g-.5));
  vec3 pack=mix(iceC*vec3(.80,.90,.97),iceC*vec3(.50,.66,.80),crack*.7+depth*.25);
  land=mix(land,water*1.05,river*.85);
  vec3 base=mix(land,mix(pack,water,liquid),isSea);
  float wet=max(isSea*liquid,river*.6);
  float rough=(1.-wet)*mix(1.,.45,max(isSea,snow*.6));
  vec3 bump=normalize(o-(e*((b.r-.5)*1.5+(f2.b-.5)*.8+(f1.b-.5)*.5)+u*((b.g-.5)*1.5+(f2.a-.5)*.8+(f1.a-.5)*.5))*rough);
  vec3 nn=normalize(mix(toView(bump),n,wet*.96));
  // with no air the shadow line is hard; air softens it and lights the dusk
  float nl=dot(n,L),day=dayAt(nl,thick);
  float lit=clamp(dot(nn,L)*1.0+.14,0.,1.25)*day*ringShade(n);
  float drift=time*.0016;vec2 ct=t+vec2(drift,0.);
  float cover=coverAt(),cut=.70-.17*cover;
  float cl=texture2D(A,ct).b+d1*.22+d2*.10,c=smoothstep(cut,cut+.20,cl)*cover;
  float shade=smoothstep(cut,cut+.20,texture2D(A,ct+vec2(-.012,.012)).b+d1*.22)*cover;
  col=base*(lit*(1.-shade*.42)*vec3(1.16,1.07,.96)+mix(vec3(.018,.022,.035),vec3(.04,.06,.11),thick));
  vec3 hv=normalize(L+vec3(0.,0.,1.));float sp=pow(max(dot(nn,hv),0.),60.);
  col+=vec3(1.,.92,.76)*(sp*wet*.8+pow(max(dot(nn,hv),0.),24.)*(1.-wet)*max(snow,isSea)*.14)*day*(1.-c);
  float spark=smoothstep(.62,.80,f2.r)*g*(1.-isSea)*(1.-day)*smoothstep(.45,.9,life);col+=vec3(.30,.85,.62)*spark*.16*(1.-c);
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

  function Globe(canvas, small) {
    this.small = small;
    var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power' });
    this.canvas = canvas; this.gl = gl; this.u = {}; this.ok = false;
    if (gl) this.setup();
    var me = this;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); me.ok = false; });
    canvas.addEventListener('webglcontextrestored', function () { me.setup(); if (me.map) me.use(me.look, me.map); });
  }
  Globe.prototype.setup = function () {
    var gl = this.gl, prog = this.prog = gl.createProgram();
    this.life = this.small ? null : new Life(gl);
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.ok = false; return; }
    gl.useProgram(prog);
    this.tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.loc = gl.getAttribLocation(prog, 'p');
    var u = this.u = {};
    'A B D rot size L rockA rockB seaC leaf tc o2 life sea time rad taps kinds ringy'.split(' ').forEach(function (k) { u[k] = gl.getUniformLocation(prog, k); });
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
    var gl = this.gl, u = this.u; gl.useProgram(this.prog);
    [map.a, map.b].forEach(function (d, i) {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, map.W, map.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }, this);
    gl.uniform3fv(u.rockA, look.rockA); gl.uniform3fv(u.rockB, look.rockB); gl.uniform3fv(u.seaC, look.sea); gl.uniform3fv(u.leaf, look.leaf);
    gl.uniform1f(u.sea, map.sea); gl.uniform1f(u.ringy, look.ring && !this.small ? 1 : 0);
  };
  Globe.prototype.draw = function (o) {
    if (!this.ok) return;
    var gl = this.gl, u = this.u, c = this.canvas, t = new Float32Array(24), k = new Float32Array(6);
    gl.useProgram(this.prog); gl.bindBuffer(gl.ARRAY_BUFFER, this.tri); gl.enableVertexAttribArray(this.loc); gl.vertexAttribPointer(this.loc, 2, gl.FLOAT, false, 0, 0);
    var box = o.box || [0, 0, c.width];      // the square the globe fills, in pixels from the bottom left
    gl.viewport(box[0], box[1], box[2], box[2]);
    for (var i = 0; i < 6; i++) {
      var p = o.taps && o.taps[i];
      t[i * 4 + 3] = 2;
      if (p) { t.set(p.d, i * 4); t[i * 4 + 3] = p.age; k[i] = p.kind; }
    }
    gl.uniform4fv(u.taps, t); gl.uniform1fv(u.kinds, k);
    gl.uniform2f(u.rot, o.yaw, o.pitch); gl.uniform1f(u.size, box[2] / 2);
    gl.uniform1f(u.tc, o.tc); gl.uniform1f(u.o2, o.o2); gl.uniform1f(u.life, o.life); gl.uniform1f(u.time, o.time); gl.uniform1f(u.rad, o.rad);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(this.loc); gl.viewport(0, 0, c.width, c.height);
    if (this.life && o.garden) this.life.draw(o, o.garden, o.own);
  };

  function toObj(n, yaw, pitch) {
    var c = Math.cos(pitch), s = Math.sin(pitch), y = c * n[1] + s * n[2], z = -s * n[1] + c * n[2], x = n[0];
    c = Math.cos(yaw); s = Math.sin(yaw);
    return [c * x - s * z, y, s * x + c * z];
  }

  function Scene(els) {
    this.globe = new Globe(els.globe); this.over = els.over; this.g = els.over.getContext('2d');
    this.stars = els.stars; this.box = els.box;
    this.yaw = .6; this.pitch = .28; this.spin = .06; this.time = 0;
    this.taps = []; this.floats = []; this.now = 0; this.show = { heat: 0, oxy: 0, life: 0 };
    this.quality = 1; this.slow = 0; this.calm = false; this.maps = {};
  }
  Scene.RAD = .78;
  Scene.prototype.setPlanet = function (planet, now) {
    this.map = terrain(planet.look, 256); this.job = terrainJob(planet.look, 1024, this.map);
    this.look = planet.look; this.cold = planet.cold;
    this.globe.use(planet.look, this.map);
    this.garden = new Life.Garden(planet.look, this.map); if (this.crowd) this.garden.limit = this.crowd;
    if (now) this.show = { heat: now.heat, oxy: now.oxy, life: now.life };
  };
  Scene.prototype.resize = function () {
    var w = this.box.clientWidth, h = this.box.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    this.w = w; this.h = h; this.dpr = dpr;
    var wide = window.innerWidth > window.innerHeight, top = wide ? 26 : this.top || 60;      // keep clear of the name and the hint
    this.R = Math.min(w * .42, (h - top - 34) / 2); this.D = this.R * 2 / Scene.RAD;
    this.cx = w * (wide ? .55 : .5); this.cy = wide ? h * .49 : top + (h - top - 34) / 2;
    var c = this.globe.canvas, k = this.px = dpr * this.quality;
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.left = c.style.top = 0;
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
    this.now += dt;
    if (this.job) { var better = this.job(5); if (better) { this.job = null; this.globe.use(this.look, better); } }     // sharpen the ground when ready
    var R = this.R, w = this.w, h = this.h, D = this.D * this.px;
    this.globe.draw({ garden: this.garden, own: s.own, look: this.look, light: LIGHT, now: this.now, calm: this.calm, box: [this.cx * this.px - D / 2, (h - this.cy) * this.px - D / 2, D], frame: [2 * R / w, 2 * R / h, 2 * this.cx / w - 1, 1 - 2 * this.cy / h], tc: this.cold + (15 - this.cold) * this.show.heat, o2: 21 * this.show.oxy, life: this.show.life, yaw: this.yaw, pitch: this.pitch, time: this.time, rad: Scene.RAD, taps: this.taps });
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!this.globe.ok) this.plainGlobe(g);
    g.textAlign = 'center'; g.font = '700 17px Gabarito, sans-serif';
    this.floats = this.floats.filter(function (f) {
      f.age += dt; if (f.age > .9) return false;
      g.globalAlpha = Math.min(1, (0.9 - f.age) * 3); g.lineWidth = 4; g.strokeStyle = 'rgba(12,24,30,.75)'; g.lineJoin = 'round';
      g.fillStyle = ['#FFC59B', '#BDE6FF', '#DDF2A0'][f.kind];
      var y = f.y - (me.calm ? 0 : f.age * 46); g.strokeText(f.text, f.x, y); g.fillText(f.text, f.x, y); g.globalAlpha = 1; return true;
    });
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
    if (this.slow > 45 && this.quality > .5) { this.quality -= .2; this.slow = 0; this.crowd = (this.crowd || 3000) / 2; if (this.garden) { this.garden.limit = this.crowd; this.garden.key = '-'; } this.resize(); }
  };
  // Little portraits for the list of worlds.
  Scene.prototype.portrait = function (planet, v) {
    var c = this.pc, key = planet.name + (v.life >= 1 ? '+' : '-');
    if (this.maps[key]) return this.maps[key];
    if (!this.pg) { c = this.pc = document.createElement('canvas'); c.width = c.height = 160; this.pg = new Globe(c, true); }
    if (!this.pg.ok) return '';
    this.pg.use(planet.look, terrain(planet.look, 128));
    this.pg.draw({ tc: planet.cold + (15 - planet.cold) * v.heat, o2: 21 * v.oxy, life: v.life, yaw: .6, pitch: .28, time: 0, rad: .86 });
    return (this.maps[key] = this.pc.toDataURL());
  };

  window.Scene = Scene;
})();
