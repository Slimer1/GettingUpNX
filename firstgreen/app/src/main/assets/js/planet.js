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

  var VERT = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    'precision highp float;varying vec2 q;',
    'uniform sampler2D A,B;uniform vec2 rot;uniform vec3 L,rockA,rockB,seaC,leaf;',
    'uniform float heat,oxy,life,sea,time,rad;uniform vec4 taps[6];uniform float kinds[6];',
    'const float PI=3.14159265;',
    'vec3 toObj(vec3 n){float c=cos(rot.y),s=sin(rot.y);n=vec3(n.x,c*n.y+s*n.z,-s*n.y+c*n.z);c=cos(rot.x);s=sin(rot.x);return vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);}',
    'vec3 toView(vec3 n){float c=cos(rot.x),s=sin(rot.x);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);c=cos(rot.y);s=sin(rot.y);return vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);}',
    'vec2 uv(vec3 o){return vec2(atan(o.x,o.z)/(2.*PI)+.5,asin(clamp(o.y,-1.,1.))/PI+.5);}',
    'void main(){',
    ' vec2 p=q/rad;float r2=dot(p,p),r=sqrt(r2);',
    ' vec3 dust=mix(rockB,vec3(.62,.60,.58),.35);vec3 air=mix(dust,vec3(.36,.70,.98),smoothstep(.05,.7,oxy));',
    ' float thick=.10+.9*max(oxy,heat*.35);',
    ' float side=clamp(dot(normalize(vec3(p,.35)),L)*.9+.35,0.,1.);',
    ' float aa=fwidthish();',
    ' vec3 col=vec3(0.);float al=0.;',
    ' if(r<1.){',
    '  vec3 n=vec3(p,sqrt(1.-r2)),o=toObj(n);vec2 t=uv(o);',
    '  vec4 a=texture2D(A,t),b=texture2D(B,t);float h=a.r,grain=b.b-.5;',
    '  float lat=abs(o.y);',
    // slopes along east and north tilt the surface toward or away from the light
    '  vec3 e=normalize(vec3(o.z,0.,-o.x)+vec3(1e-4,0.,0.)),u=cross(o,e);',
    '  vec3 bump=normalize(o-(e*(b.r-.5)*2.+u*(b.g-.5)*2.)*1.1);vec3 bn=toView(bump);',
    '  float wetness=smoothstep(.34,.72,heat);',
    '  float level=sea*mix(.55,1.,wetness);',
    '  float isSea=1.-smoothstep(level-.006,level+.006,h);',
    '  float frost=1.-smoothstep(.0,.16,heat*1.12-lat*.52-(h-sea)*.45+(a.g-.5)*.22-.06);',
    '  vec3 land=mix(rockA,rockB,smoothstep(sea-.12,sea+.38,h)+grain*.25);',
    '  land=mix(land,land*vec3(1.12,1.,.86),heat*.5);',
    // life starts in the valleys near water and climbs outward
    '  float reach=life*1.45-(a.g*.62+(h-sea)*.85+lat*.18)+.02;',
    '  float g=smoothstep(0.,.09,reach)*step(.001,life);',
    '  vec3 deep=leaf*.52,young=mix(leaf,vec3(.70,.78,.28),.45);',
    '  vec3 green=mix(young,deep,smoothstep(.05,.45,reach)+grain*.5);',
    '  green=mix(green,vec3(.86,.62,.66),smoothstep(.72,.8,a.b)*smoothstep(.5,.75,life)*.55);',
    '  land=mix(land,green,g*(1.-smoothstep(.30,.42,h-sea)));',
    '  float shore=smoothstep(.03,.0,abs(h-level-.012))*wetness;land=mix(land,vec3(.86,.78,.58),shore*.55);',
    '  float depth=clamp((level-h)*5.,0.,1.);',
    '  vec3 water=mix(seaC*1.9+vec3(.02,.10,.08),seaC*.72,depth);',
    '  vec3 dry=mix(rockA*.62,rockA*.9,h/max(sea,.01))+grain*.05;',
    '  vec3 low=mix(dry,water,smoothstep(.24,.42,heat));',
    '  vec3 base=mix(land,low,isSea);',
    '  vec3 iceC=mix(vec3(.80,.87,.92),vec3(.60,.74,.84),isSea*.7+grain*.4);',
    '  float iceA=frost*mix(.82,.93,isSea)*(1.-g*.8);base=mix(base,iceC,iceA);',
    '  vec3 nn=normalize(mix(bn,n,isSea*smoothstep(.24,.42,heat)*(1.-frost)));',
    '  float nl=dot(n,L),day=smoothstep(-.18,.35,nl);',
    '  float lit=clamp(dot(nn,L)*.85+.25,0.,1.2)*day;',
    '  col=base*(lit*vec3(1.12,1.05,.95)+vec3(.045,.06,.10));',
    '  vec3 hv=normalize(L+vec3(0.,0.,1.));float sp=pow(max(dot(nn,hv),0.),70.)*isSea*smoothstep(.3,.45,heat)*(1.-frost);col+=vec3(1.,.93,.78)*sp*.75*day;',
    '  float cl=texture2D(A,t+vec2(time*.0016,0.)).b,cover=smoothstep(.15,.9,min(heat,oxy));',
    '  float c=smoothstep(.70-.17*cover,.88-.10*cover,cl)*cover*.88;',
    '  col=mix(col,vec3(.98,.98,.96)*(day*.95+.05),c);',
    '  for(int i=0;i<6;i++){float age=taps[i].w;if(age<1.){float d=acos(clamp(dot(o,taps[i].xyz),-1.,1.));',
    '   if(kinds[i]<.5){float s=.10+.34*age;col+=vec3(1.,.36,.08)*exp(-d*d/(s*s)*2.)*(1.-age)*1.1;}',
    '   else if(kinds[i]<1.5){float w=.62*sqrt(age);col+=vec3(.42,.80,1.)*(smoothstep(.10,0.,abs(d-w))+.35*smoothstep(w,0.,d))*(1.-age)*.8;}',
    '   else{float w=.4*sqrt(age);col+=vec3(.62,.86,.28)*smoothstep(.05,0.,abs(d-w))*(1.-age)*.8;}}}',
    '  float rim=pow(1.-n.z,2.6);col=mix(col,air*(day*1.05+.04),clamp(rim*thick*.95,0.,.9));',
    '  al=smoothstep(1.,1.-aa,r);col*=al;',
    ' }',
    ' if(r>1.-aa){float g=exp(-(max(r,1.)-1.)*mix(30.,11.,thick))*thick*side*.85*smoothstep(1./rad,1.02,r);float k=(1.-al);col+=air*g*k;al+=g*.75*k;}',
    ' gl_FragColor=vec4(col,al);}'
  ].join('\n').replace('fwidthish()', '2.5/(rad*size)').replace('uniform vec2 rot;', 'uniform vec2 rot;uniform float size;');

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
    'A B rot size L rockA rockB seaC leaf heat oxy life sea time rad taps kinds'.split(' ').forEach(function (k) { u[k] = gl.getUniformLocation(prog, k); });
    gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniform3fv(u.L, LIGHT);
    this.tex = [gl.createTexture(), gl.createTexture()];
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
    gl.uniform1f(u.heat, o.heat); gl.uniform1f(u.oxy, o.oxy); gl.uniform1f(u.life, o.life); gl.uniform1f(u.time, o.time); gl.uniform1f(u.rad, o.rad);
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
    this.look = planet.look;
    this.globe.use(planet.look, this.map);
    // Planting sites: scattered land, well spread out, each kept for one kind of plant.
    var r = Core.rng(planet.look.seed + 7), kinds = Object.keys(FLORA), n = 0;
    this.sites = [];
    for (var tries = 0; tries < 6000 && this.sites.length < 126; tries++) {
      var y = r() * 1.7 - .85, a = r() * TAU, q = Math.sqrt(1 - y * y), d = [Math.sin(a) * q, y, Math.cos(a) * q];
      if (this.map.height(d) < this.map.sea + .025) continue;
      if (this.sites.some(function (s) { return s.d[0] * d[0] + s.d[1] * d[1] + s.d[2] * d[2] > .985; })) continue;
      this.sites.push({ d: d, kind: kinds[n % kinds.length], rank: Math.floor(n / kinds.length), grow: 0, v: n, big: .8 + r() * .45 }); n++;
    }
    if (now) this.show = { heat: now.heat, oxy: now.oxy, life: now.life };
  };
  Scene.prototype.resize = function () {
    var w = this.box.clientWidth, h = this.box.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    this.w = w; this.h = h; this.dpr = dpr;
    var wide = window.innerWidth > window.innerHeight, top = wide ? 26 : this.top || 60;      // keep clear of the name and the hint
    this.R = Math.min(w * .42, (h - top - 34) / 2); this.D = this.R * 2 / Scene.RAD;
    this.cx = w / 2; this.cy = wide ? h * .49 : top + (h - top - 34) / 2;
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
    this.globe.draw({ heat: this.show.heat, oxy: this.show.oxy, life: this.show.life, yaw: this.yaw, pitch: this.pitch, time: this.time, rad: Scene.RAD, taps: this.taps });
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (!this.globe.ok) this.plainGlobe(g);
    var sats = this.satellites(s);
    sats.forEach(function (o) { if (o.z < 0) me.satellite(g, o); });
    this.drawFlora(g, dt, s);
    sats.forEach(function (o) { if (o.z >= 0) me.satellite(g, o); });
    g.textAlign = 'center'; g.font = '700 17px Gabarito, sans-serif';
    this.floats = this.floats.filter(function (f) {
      f.age += dt; if (f.age > .9) return false;
      g.globalAlpha = Math.min(1, (0.9 - f.age) * 3); g.lineWidth = 4; g.strokeStyle = 'rgba(12,24,30,.75)'; g.lineJoin = 'round';
      g.fillStyle = ['#FFC59B', '#BDE6FF', '#DDF2A0'][f.kind];
      var y = f.y - (me.calm ? 0 : f.age * 46); g.strokeText(f.text, f.x, y); g.fillText(f.text, f.x, y); g.globalAlpha = 1; return true;
    });
  };
  Scene.prototype.drawFlora = function (g, dt, s) {
    var me = this, R = this.R, list = [], lim = {};
    Core.PLANTS.forEach(function (p, i) { lim[p.id] = Math.min(18, Math.ceil(Math.pow(s.own.plant[i], .62) * 1.3)); });
    this.sites.forEach(function (t) {
      var want = t.rank < lim[t.kind] ? 1 : 0;
      t.grow += (want - t.grow) * Math.min(1, dt * 3.5);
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
    for (i = 0; i < m; i++) orbit(this.time * .22 + i * TAU / 5, .30, 1.2, 'mirror');
    for (i = 0; i < u; i++) orbit(-this.time * .12 + i * Math.PI + 1, -.42, 1.28, 'sun');
    return out.filter(function (o) { return o.z > 0 || Math.hypot(o.x - me.cx, o.y - me.cy) > me.R * .98; });
  };
  Scene.prototype.satellite = function (g, o) {
    var q = this.R * .06;
    g.save(); g.translate(o.x, o.y);
    if (o.type === 'sun') {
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
    this.pg.draw({ heat: v.heat, oxy: v.oxy, life: v.life, yaw: .6, pitch: .28, time: 0, rad: .86 });
    return (this.maps[key] = this.pc.toDataURL());
  };

  window.Scene = Scene;
})();
