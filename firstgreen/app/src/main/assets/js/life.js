/* What grows and stands on a world: small 3D models, planted in their thousands and lit like the ground they stand on. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;

  /* ---- model building: triangles of [x y z, normal, red green blue, glow], y up, about one unit tall ---- */
  function hex(c) { var n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function Model() { this.v = []; }
  Model.prototype.tri = function (a, b, c, na, nb, nc, col, glow) {
    var v = this.v; [[a, na], [b, nb], [c, nc]].forEach(function (p) { v.push(p[0][0], p[0][1], p[0][2], p[1][0], p[1][1], p[1][2], col[0], col[1], col[2], glow || 0); });
  };
  // a tapering tube; r1 of 0 makes a cone. dx, dz lean the top over
  Model.prototype.tube = function (x, y, z, r0, r1, h, seg, col, glow, dx, dz) {
    col = hex(col); dx = dx || 0; dz = dz || 0;
    var up = (r0 - r1) / Math.max(h, .001);
    for (var i = 0; i < seg; i++) {
      var a = i / seg * TAU, b = (i + 1) / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      var A = [x + ca * r0, y, z + sa * r0], B = [x + cb * r0, y, z + sb * r0], C = [x + dx + ca * r1, y + h, z + dz + sa * r1], D = [x + dx + cb * r1, y + h, z + dz + sb * r1];
      var na = [ca, up, sa], nb = [cb, up, sb];
      this.tri(A, C, B, na, na, nb, col, glow); if (r1 > 0) { this.tri(B, C, D, nb, na, nb, col, glow); this.tri(C, [x + dx, y + h, z + dz], D, [0, 1, 0], [0, 1, 0], [0, 1, 0], col, glow); }
    }
    return this;
  };
  // an egg shape; `from` above -1 cuts the bottom off
  Model.prototype.ball = function (x, y, z, rx, ry, rz, col, glow, seg, rows, from) {
    col = hex(col); seg = seg || 6; rows = rows || 3; from = from === undefined ? -1 : from;
    var self = this, lo = Math.asin(from);
    function p(i, j) { var a = (i + j * .5) / seg * TAU, t = lo + (Math.PI / 2 - lo) * j / rows, c = Math.cos(t); return [c * Math.cos(a), Math.sin(t), c * Math.sin(a)]; }
    function at(n) { return [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz]; }
    for (var j = 0; j < rows; j++) for (var i = 0; i < seg; i++) {
      var a = p(i, j), b = p(i + 1, j), c = p(i, j + 1), d = p(i + 1, j + 1);
      self.tri(at(a), at(c), at(b), a, c, b, col, glow); if (j < rows - 1) self.tri(at(b), at(c), at(d), b, c, d, col, glow);
    }
    return this;
  };
  Model.prototype.leaf = function (x, y, z, a, len, rise, wide, col) {     // a flat blade, seen from both sides
    col = hex(col); var c = Math.cos(a), s = Math.sin(a), n = [c * -.3, 1, s * -.3];
    var A = [x - s * wide * .3, y, z + c * wide * .3], B = [x + s * wide * .3, y, z - c * wide * .3], M = [x + c * len * .55 - s * wide, y + rise, z + s * len * .55 + c * wide], N = [x + c * len * .55 + s * wide, y + rise, z + s * len * .55 - c * wide], T = [x + c * len, y + rise * .3, z + s * len];
    this.tri(A, M, B, n, n, n, col); this.tri(B, M, N, n, n, n, col); this.tri(M, T, N, n, n, n, col); return this;
  };
  Model.prototype.box = function (x, y, z, w, h, d, col, glow) { return this.tube(x, y, z, Math.max(w, d) * .7, Math.max(w, d) * .7, h, 4, col, glow); };

  function M(f) { var m = new Model(); f(m); return m.v; }
  function around(n, f) { for (var i = 0; i < n; i++) f(i / n * TAU, i); }
  // size: share of the globe's radius. lat: where it likes to live, 0 equator to 1 pole. tall: how long a shadow it throws
  var PLANT = {
    lichen: { size: .032, lat: .2, tall: .1, make: function (m) { m.ball(-.3, 0, 0, .6, .16, .5, '#8E8238', 0, 6, 2, 0); m.ball(.4, 0, .2, .45, .13, .45, '#7C8444', 0, 6, 2, 0); m.ball(.1, 0, -.5, .35, .2, .3, '#A4954A', 0, 5, 2, 0); } },
    moss:   { size: .034, lat: .3, tall: .2, make: function (m) { m.ball(0, 0, 0, .7, .3, .6, '#3F6424', 0, 6, 2, 0); m.ball(.5, 0, .4, .45, .22, .45, '#557A2C', 0, 5, 2, 0); m.ball(-.5, 0, .3, .4, .24, .4, '#4A6F28', 0, 5, 2, 0); } },
    grass:  { size: .032, lat: .35, tall: .4, make: function (m) { around(8, function (a, i) { var r = .2 + (i % 3) * .2; m.tube(Math.cos(a * 1.7) * r, 0, Math.sin(a * 1.7) * r, .09, 0, .7 + (i % 3) * .2, 3, i % 2 ? '#7F9A3C' : '#94A84A', 0, Math.cos(a) * .25, Math.sin(a) * .25); }); } },
    fern:   { size: .035, lat: .2, tall: .4, make: function (m) { around(7, function (a, i) { m.leaf(0, .05, 0, a, .85, .5 + i % 2 * .15, .17, i % 2 ? '#2F6B33' : '#3D7C3A'); }); } },
    flower: { size: .033, lat: .4, tall: .3, make: function (m) { m.ball(0, 0, 0, .75, .25, .7, '#4C7A30', 0, 6, 2, 0); around(6, function (a, i) { m.ball(Math.cos(a) * .45, .3, Math.sin(a) * .45, .17, .13, .17, ['#E48BA6', '#EBC850', '#E6E2F2'][i % 3], 0, 4, 2); }); } },
    pine:   { size: .046, lat: .62, tall: 1, make: function (m) { m.tube(0, 0, 0, .07, .05, .3, 4, '#4E382A'); m.tube(0, .18, 0, .34, .06, .42, 7, '#1D4A2E'); m.tube(0, .45, 0, .26, .04, .36, 7, '#24573A'); m.tube(0, .7, 0, .17, 0, .4, 7, '#2E6644'); } },
    oak:    { size: .052, lat: .35, tall: 1, make: function (m) { m.tube(0, 0, 0, .11, .07, .45, 5, '#5A412F'); m.ball(0, .65, 0, .42, .3, .42, '#2C5F2A', 0, 7, 4); m.ball(.24, .78, .1, .26, .22, .26, '#3A7233', 0, 6, 3); m.ball(-.2, .82, -.12, .26, .2, .26, '#458039', 0, 6, 3); } },
    bamboo: { size: .044, lat: .15, tall: .8, make: function (m) { around(6, function (a, i) { var x = Math.cos(a) * .2, z = Math.sin(a) * .2, h = .8 + i % 3 * .15; m.tube(x, 0, z, .035, .03, h, 3, i % 2 ? '#8FA845' : '#7A973A', 0, x * .4, z * .4); m.ball(x * 1.4, h * .85, z * 1.4, .15, .16, .15, '#5B8A36', 0, 4, 2); }); } },
    toad:   { size: .028, lat: .45, tall: .6, make: function (m) { [[0, 0, 1], [.5, .3, .6], [-.4, .45, .5]].forEach(function (p) { var k = p[2]; m.tube(p[0], 0, p[1], .13 * k, .1 * k, .5 * k, 5, '#D9CDB4'); m.ball(p[0], .45 * k, p[1], .42 * k, .32 * k, .42 * k, '#A8392A', 0, 7, 2, 0); }); } },
    sunf:   { size: .032, lat: .3, tall: .7, make: function (m) { [[0, 0, 1], [.35, .2, .8], [-.3, .3, .85], [.05, -.4, .7]].forEach(function (p) { m.tube(p[0], 0, p[1], .03, .03, .8 * p[2], 3, '#4C7A33'); m.ball(p[0], .82 * p[2], p[1], .2, .07, .2, '#E3AE27', 0, 7, 2); m.ball(p[0], .86 * p[2], p[1], .09, .06, .09, '#4E301A', 0, 5, 2); }); } },
    willow: { size: .05, lat: .3, tall: 1, make: function (m) { m.tube(0, 0, 0, .1, .07, .55, 5, '#574334'); m.ball(0, .68, 0, .42, .28, .42, '#5F8541', 0, 7, 2, 0); m.tube(0, .22, 0, .48, .42, .47, 9, '#6E944A'); } },
    baobab: { size: .062, lat: .12, tall: 1, make: function (m) { m.tube(0, 0, 0, .25, .17, .6, 7, '#80624A'); around(5, function (a) { m.tube(Math.cos(a) * .1, .55, Math.sin(a) * .1, .05, .03, .25, 3, '#80624A', 0, Math.cos(a) * .25, Math.sin(a) * .25); m.ball(Math.cos(a) * .36, .84, Math.sin(a) * .36, .24, .1, .24, '#527A36', 0, 6, 2); }); } },
    cherry: { size: .046, lat: .42, tall: 1, make: function (m) { m.tube(0, 0, 0, .08, .05, .45, 5, '#4B332E'); m.ball(0, .66, 0, .4, .27, .4, '#D98AA6', 0, 7, 4); m.ball(.22, .78, .12, .24, .19, .24, '#EDB0C4', 0, 6, 3); m.ball(-.2, .76, -.14, .25, .19, .25, '#E59DB6', 0, 6, 3); } },
    lily:   { size: .032, lat: .1, tall: .3, make: function (m) { m.ball(0, 0, 0, .8, .08, .8, '#2C6A42', 0, 9, 2, 0); around(6, function (a) { m.leaf(0, .1, 0, a, .5, .38, .13, '#D79AC6'); }); m.ball(0, .2, 0, .1, .12, .1, '#F0D070', 0, 5, 2); } },
    redwood: { size: .082, lat: .55, tall: 1.1, make: function (m) { m.tube(0, 0, 0, .075, .045, .55, 5, '#6F3A29'); m.tube(0, .3, 0, .2, .05, .34, 7, '#1C4B2D'); m.tube(0, .52, 0, .16, .04, .3, 7, '#235636'); m.tube(0, .73, 0, .12, 0, .36, 7, '#2C6340'); } },
    glow:   { size: .034, lat: .5, tall: .6, make: function (m) { [[0, 0, 1], [.45, -.2, .65]].forEach(function (p) { var k = p[2]; m.tube(p[0], 0, p[1], .1 * k, .07 * k, .65 * k, 5, '#9FC9BE', .15); m.ball(p[0], .6 * k, p[1], .4 * k, .3 * k, .4 * k, '#2C9C8C', .9, 7, 2, 0); }); } },
    lantern: { size: .054, lat: .28, tall: 1, make: function (m) { m.tube(0, 0, 0, .09, .05, .6, 5, '#473830'); m.ball(0, .78, 0, .42, .2, .42, '#3B5F33', 0, 7, 3); around(5, function (a) { m.ball(Math.cos(a) * .36, .55, Math.sin(a) * .36, .08, .1, .08, '#FFB443', 1.3, 4, 2); }); } },
    palm:   { size: .056, lat: .08, tall: 1, make: function (m) { m.tube(0, 0, 0, .06, .05, .4, 4, '#7B6349', 0, .06, 0); m.tube(.06, .4, 0, .05, .035, .4, 4, '#7B6349', 0, .1, 0); around(8, function (a, i) { m.leaf(.16, .8, 0, a, .5, .1 + i % 2 * .08, .08, i % 2 ? '#35734A' : '#44875A'); }); } },
    crystal: { size: .042, lat: .7, tall: .8, make: function (m) { [[0, 0, 1, 0], [.2, .1, .7, .2], [-.2, .12, .75, -.2], [.05, -.22, .6, .05]].forEach(function (p, i) { m.tube(p[0], 0, p[1], .13, 0, p[2], 5, ['#BFE4EE', '#A9A3E0', '#93C7DE', '#CDBFF0'][i], .35, p[3], p[1]); }); } },
    orchid: { size: .032, lat: .22, tall: .5, make: function (m) { around(4, function (a, i) { var x = Math.cos(a) * .3, z = Math.sin(a) * .3; m.tube(0, 0, 0, .03, .02, .7, 3, '#47774C', 0, x, z); m.ball(x, .75, z, .17, .1, .17, i % 2 ? '#7E62CE' : '#A58AE6', .25, 5, 2); }); around(4, function (a) { m.leaf(0, .02, 0, a + .7, .5, .12, .1, '#34683F'); }); } },
    world:  { size: .15, lat: .25, tall: 1, most: 12, make: function (m) {
      m.tube(0, 0, 0, .15, .08, .55, 8, '#5F4734'); around(6, function (a) { m.tube(Math.cos(a) * .28, 0, Math.sin(a) * .28, .06, .03, .22, 4, '#5F4734', 0, -Math.cos(a) * .2, -Math.sin(a) * .2); m.ball(Math.cos(a) * .32, .68, Math.sin(a) * .32, .24, .15, .24, '#285E3C', 0, 7, 3); });
      m.ball(0, .8, 0, .36, .22, .36, '#33714A', 0, 8, 4); m.ball(.1, .95, .05, .2, .13, .2, '#4B8C58', 0, 7, 3); around(9, function (a, i) { m.ball(Math.cos(a) * .42, .6 + i % 3 * .1, Math.sin(a) * .42, .022, .022, .022, '#FFE08A', 2, 4, 2); }); } }
  };

  /* Machines. Colours differ, but they share a few honest shapes. */
  var STEEL = '#8C9296', DARK = '#4B5054';
  function works(wall, fire, chimneys) { return function (m) { m.box(0, 0, 0, .6, .34, .6, wall); m.box(-.42, 0, .2, .3, .22, .3, DARK); m.ball(.43, .15, 0, .07, .07, .07, fire, 1.6, 4, 2); m.ball(0, .15, .43, .07, .07, .07, fire, 1.6, 4, 2); for (var i = 0; i < chimneys; i++) { m.tube(-.2 + i * .22, .3, -.12, .075, .055, .55 + i % 2 * .12, 6, STEEL); m.ball(-.2 + i * .22, .88 + i % 2 * .12, -.12, .05, .05, .05, fire, 1.2, 4, 2); } }; }
  function domes(glass, light) { return function (m) { m.ball(0, 0, 0, .48, .42, .48, glass, .28, 8, 3, 0); m.ball(.56, 0, .3, .28, .25, .28, glass, .28, 7, 2, 0); m.ball(-.45, 0, .45, .24, .22, .24, glass, .28, 7, 2, 0); m.ball(0, .4, 0, .05, .05, .05, light, 1.8, 4, 2); }; }
  function mast(rod, orb, r) { return function (m) { around(3, function (a) { m.tube(Math.cos(a) * .24, 0, Math.sin(a) * .24, .035, .03, .8, 3, rod, 0, -Math.cos(a) * .2, -Math.sin(a) * .2); }); m.tube(0, .3, 0, .16, .16, .05, 6, DARK); m.ball(0, .92, 0, r || .13, r || .13, r || .13, orb, 1.5, 6, 3); }; }
  function pit(rim, melt, glow) { return function (m) { m.tube(0, 0, 0, .6, .42, .2, 9, rim); m.tube(0, .19, 0, .38, .38, .025, 9, melt, glow); }; }
  function rig(steel) { return function (m) { around(4, function (a) { m.tube(Math.cos(a) * .3, 0, Math.sin(a) * .3, .035, .02, .95, 3, steel, 0, -Math.cos(a) * .26, -Math.sin(a) * .26); }); m.box(0, 0, 0, .3, .16, .3, DARK); m.tube(0, .1, 0, .04, .04, .8, 4, STEEL); m.ball(0, .98, 0, .04, .04, .04, '#FF6A3A', 1.8, 4, 2); }; }
  function tanks(a, b) { return function (m) { [[-.25, -.1, a], [.25, -.1, b], [0, .32, a]].forEach(function (p) { m.tube(p[0], 0, p[1], .2, .2, .5, 8, p[2], .12); m.ball(p[0], .5, p[1], .2, .12, .2, STEEL, 0, 8, 2, 0); }); }; }
  var MACHINE = {
    soot: { size: .034, make: function (m) { m.ball(0, 0, 0, .8, .12, .7, '#26221F', 0, 7, 2, 0); m.ball(.5, 0, .5, .4, .1, .4, '#332D28', 0, 6, 2, 0); } },
    vent: { size: .05, make: function (m) { m.tube(0, 0, 0, .55, .16, .55, 8, '#4A3C36'); m.tube(0, .54, 0, .14, .14, .03, 7, '#FF6A22', 1.7); } },
    glass: { size: .052, make: domes('#A9C9C4', '#FFD27A') }, drill: { size: .066, make: rig('#A88442') }, magma: { size: .052, make: pit('#3E322E', '#FF5A1A', 1.6) },
    ash: { size: .058, make: works('#5E5650', '#FF9A4A', 2) }, bolt: { size: .07, make: mast('#7D8890', '#CFE2FF') }, hearth: { size: .062, make: works('#6F625C', '#FFC070', 3) },
    tide: { size: .06, make: tanks('#5D7F92', '#A35A3C') }, furnace: { size: .072, make: works('#59443C', '#FF7430', 3) }, river: { size: .062, make: pit('#4A3530', '#FF8AD0', 1.7) }, loom: { size: .074, make: mast('#B09150', '#FFE08A', .17) },
    ice: { size: .044, make: function (m) { m.box(0, 0, 0, .4, .25, .4, STEEL); m.tube(.3, 0, .3, .22, 0, .5, 5, '#CFE4EC', .1); m.tube(-.3, 0, .32, .17, 0, .38, 5, '#BFD9E6', .1); } },
    algae: { size: .05, make: tanks('#4F8F4A', '#6BAA52') }, kiln: { size: .05, make: function (m) { [[0, 0, .42], [.6, .3, .28]].forEach(function (p) { m.ball(p[0], 0, p[1], p[2], p[2] * 1.3, p[2], '#8D5A42', 0, 8, 3, 0); m.ball(p[0] + p[2] * .9, .08, p[1], .07, .08, .07, '#FF9C4A', 1.6, 4, 2); }); } },
    forge: { size: .062, make: works('#5F7480', '#A8E4FF', 3) }, sky: { size: .08, make: function (m) { m.tube(0, 0, 0, .24, .1, .8, 8, '#B7C2C6'); m.tube(0, .8, 0, .1, .22, .14, 8, '#D5DEE0'); m.ball(0, .95, 0, .12, .05, .12, '#9FE2FF', 1.4, 7, 2); } },
    kelp: { size: .05, make: function (m) { around(9, function (a, i) { var r = .15 + i % 3 * .15; m.tube(Math.cos(a) * r, 0, Math.sin(a) * r, .06, 0, .6 + i % 3 * .2, 3, i % 2 ? '#3E6B3A' : '#5B7A33', 0, Math.sin(a) * .15, 0); }); } },
    seeder: { size: .066, make: function (m) { m.tube(0, 0, 0, .1, .06, .65, 6, STEEL); m.tube(0, .62, 0, .06, .34, .18, 9, '#D9DFE0'); m.ball(0, .85, 0, .05, .05, .05, '#9FE2FF', 1.6, 4, 2); } },
    plankton: { size: .05, make: pit('#4E6B66', '#46D6B4', .7) }, breaker: { size: .066, make: rig('#A2553A') },
    tower: { size: .078, make: function (m) { m.tube(0, 0, 0, .045, .025, .78, 5, '#DDE3E4'); around(3, function (a) { m.tri([0, .74, .05], [Math.cos(a) * .38, .78 + Math.sin(a) * .38, .05], [Math.cos(a + .25) * .12, .78 + Math.sin(a + .25) * .12, .05], [0, .3, 1], [0, .3, 1], [0, .3, 1], hex('#F0F4F4')); }); m.ball(0, .78, .04, .05, .05, .05, '#DDE3E4', 0, 5, 2); } },
    ozone: { size: .07, make: mast('#7D8890', '#7FC4FF') }, splitter: { size: .062, make: tanks('#4D86A8', '#7FB2C8') }, hall: { size: .078, make: domes('#B8CFD6', '#9FE2FF') }, storm: { size: .08, make: mast('#5E6C78', '#B9A8FF', .18) }
  };
  // Things that orbit. n: most shown, r: distance, tilt: how the path leans, v: speed
  var ORBIT = {
    mirror: { n: 5, r: 1.2, tilt: .30, v: .11, size: .075, make: function (m) { m.ball(0, 0, 0, .5, .5, .1, '#E9D9A6', .5, 14, 5); m.ball(-.95, 0, 0, .42, .22, .03, '#2F5E8A', .1, 4, 2); m.ball(.95, 0, 0, .42, .22, .03, '#2F5E8A', .1, 4, 2); } },
    sun:    { n: 2, r: 1.3, tilt: -.42, v: -.07, size: .042, halo: [1, .62, .25, 7], make: function (m) { m.ball(0, 0, 0, 1, 1, 1, '#FFE9B0', 3, 10, 6); } },
    lens:   { n: 1, r: 1.26, tilt: .10, v: .09, size: .1, make: function (m) { m.ball(0, 0, 0, .7, .7, .08, '#BFE0EA', .4, 12, 4); m.ball(0, -.85, 0, .1, .16, .1, STEEL, 0, 5, 2); } },
    siphon: { n: 1, r: 1.34, tilt: .5, v: -.05, size: .06, halo: [1, .8, .45, 3], make: function (m) { m.tube(0, -.8, 0, .1, .5, 1.6, 8, '#C9A25A', .3); m.ball(0, .85, 0, .3, .3, .3, '#FFDF9A', 2, 7, 4); } },
    dwarf:  { n: 1, r: 1.4, tilt: -.2, v: .05, size: .03, halo: [.75, .85, 1, 9], make: function (m) { m.ball(0, 0, 0, 1, 1, 1, '#F2F7FF', 3, 10, 6); } },
    dawn:   { n: 1, r: 1.46, tilt: .38, v: -.03, size: .055, halo: [1, .55, .5, 8], make: function (m) { m.ball(0, 0, 0, 1, 1, 1, '#FFD0A8', 3, 10, 6); } },
    comet:  { n: 2, r: 1.24, tilt: -.6, v: .13, size: .04, halo: [.45, .75, 1, 4], make: function (m) { m.ball(0, 0, 0, .8, .65, .7, '#A9BCC6', .3, 6, 4); m.ball(1.3, 0, 0, .4, .25, .25, STEEL, 0, 6, 3); } },
    tap:    { n: 1, r: 1.42, tilt: -.34, v: .04, size: .062, make: function (m) { m.ball(0, 0, 0, 1, 1, 1, '#C4D8E2', .05, 12, 8); m.box(0, .95, 0, .2, .3, .2, STEEL); } },
    straw:  { n: 1, r: 1.32, tilt: .2, v: -.08, size: .075, make: function (m) { m.tube(-1, 0, 0, .06, .06, .05, 5, STEEL); m.ball(0, 0, 0, 1.2, .07, .07, '#C6B49A', .2, 6, 4); m.ball(0, 0, 0, .25, .25, .25, '#8FD6F0', .8, 7, 4); } },
    second: { n: 1, r: 1.5, tilt: -.1, v: .03, size: .07, halo: [.4, .7, 1, 5], make: function (m) { m.ball(0, 0, 0, .8, .8, .8, '#6FB6F2', 1, 10, 6); } }
  };

  /* ---- shaders. `COMMON` is shared with the ground, so clouds, dusk and haze agree everywhere ---- */
  var COMMON = `
uniform vec2 rot;uniform vec3 L,rockB;uniform float tc,o2,time,ringy;uniform sampler2D A,D;
const float PI=3.14159265;
vec3 toObj(vec3 n){float c=cos(rot.y),s=sin(rot.y);n=vec3(n.x,c*n.y+s*n.z,-s*n.y+c*n.z);c=cos(rot.x);s=sin(rot.x);return vec3(c*n.x-s*n.z,n.y,s*n.x+c*n.z);}
vec3 toView(vec3 n){float c=cos(rot.x),s=sin(rot.x);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);c=cos(rot.y);s=sin(rot.y);return vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);}
const vec3 RINGN=vec3(-.2869,.9275,.24);
float ringBand(float r){float k=(r-1.22)/.36;if(k<0.||k>1.)return 0.;float b=.62+.20*sin(k*23.)+.12*sin(k*57.+1.)+.06*sin(k*111.);return b*(1.-smoothstep(.0,.03,.05-abs(k-.62)))*smoothstep(0.,.05,k)*smoothstep(1.,.93,k);}
`;
  var SKY = `
vec2 uv(vec3 o){return vec2(atan(o.x,o.z)/(2.*PI)+.5,asin(clamp(o.y,-1.,1.))/PI+.5);}
float thickness(){return pow(clamp(o2/21.,0.,1.),.6);}
vec3 airColour(){return mix(mix(rockB,vec3(.86,.58,.36),.55),vec3(.34,.66,1.),smoothstep(2.,13.,o2));}
float dayAt(float nl,float thick){return smoothstep(mix(-.03,-.20,thick),mix(.14,.36,thick),nl);}
float coverAt(){return smoothstep(-24.,8.,tc)*smoothstep(1.,14.,o2);}
float ringShade(vec3 v){if(ringy<.5)return 1.;float t=-dot(RINGN,v)/dot(RINGN,L);return t<0.?1.:1.-.6*ringBand(length(v+t*L));}
`;
  var VERT = 'precision highp float;' + COMMON + `
attribute vec3 pos,nor,site;attribute vec4 col,inf;       // inf: size, turn, birth, tint
uniform vec4 frame;uniform float now,orbiting,calm;
varying vec3 V,N,G,C;varying float glow,cold,shade;varying vec2 skin;
void main(){
 skin=vec2(pos.x+pos.z*.6,pos.y+pos.z*.5)*.42+inf.w;vec3 P;C=col.rgb*(.80+.40*inf.w);glow=col.a;cold=0.;
 if(orbiting>.5){P=site+pos*inf.x;N=nor;G=normalize(site);}
 else{
  vec3 e=normalize(cross(vec3(0.,1.,.001),site)),f=cross(site,e);float c=cos(inf.y),s=sin(inf.y);vec3 x=e*c+f*s,z=f*c-e*s;
  float g=clamp((now-inf.z)/1.3,0.,1.);g=g*g*(3.-2.*g)*mix(.3,1.,smoothstep(-.35,.12,dot(toView(site),L)));      // keep the dark edge of the world smooth
  vec3 q=pos;q.x+=sin(time*1.7+inf.y*9.+site.x*20.)*.035*pos.y*pos.y*calm;
  P=site+(x*q.x+site*q.y+z*q.z)*inf.x*g;N=toView(x*nor.x+site*nor.y+z*nor.z);P=toView(P);G=toView(site);
  float local=tc+14.-50.*site.y*site.y;cold=smoothstep(2.,-12.,local)*clamp(nor.y*1.3+.1,0.,1.);
 }
 V=P;shade=clamp(pos.y*1.4+.35,.35,1.);
 gl_Position=vec4(P.xy*frame.xy+frame.zw,-P.z*.4,1.);}`;
  var FRAG = 'precision highp float;' + COMMON + SKY + `
varying vec3 V,N,G,C;varying float glow,cold,shade;varying vec2 skin;uniform float orbiting;
void main(){
 float r2=dot(V.xy,V.xy);if(V.z<0.&&r2<.997)discard;          // the globe itself hides whatever is behind it
 vec3 n=normalize(N);float nl=dot(G,L),thick=thickness();
 if(orbiting>.5){
  float along=dot(V,L),dark=along<0.?smoothstep(.96,1.04,length(V-L*along)):1.;
  vec3 c=C*(max(dot(n,L),0.)*1.15*dark+.05)+C*glow*.7;gl_FragColor=vec4(min(c,1.),1.);return;}
 float day=dayAt(nl,thick);
 float leafy=texture2D(D,skin).r;vec3 base=mix(C*(.50+leafy),vec3(.80,.86,.90),cold*smoothstep(.25,.6,leafy+cold*.3)*.9);
 float lit=(clamp(dot(n,L)*.75+.32,0.,1.1))*day*shade*ringShade(G);
 vec3 c=base*(lit*vec3(1.20,1.09,.95)+mix(vec3(.018,.022,.035),vec3(.04,.06,.11),thick))+C*glow*(1.05-.80*day);
 float cover=coverAt(),cut=.70-.17*cover;float cl=texture2D(A,uv(toObj(G))+vec2(time*.0016,0.)).b;
 c=mix(c,vec3(.92)*(day*.92+.04),smoothstep(cut+.02,cut+.20,cl)*cover*.88);
 float rim=pow(1.-clamp(G.z,0.,1.),2.4);c=mix(c,airColour()*(day*1.1+.03),clamp(rim*thick*.72,0.,.8));
 gl_FragColor=vec4(c,1.);}`;
  // a soft shadow stretched away from the sun, which also darkens the soil under a plant
  var SVERT = 'precision highp float;' + COMMON + `
attribute vec2 corner;attribute vec3 site;attribute vec4 inf;uniform vec4 frame;uniform float now,tall;varying vec2 k;varying vec3 G;
void main(){vec3 l=toObj(L);float nl=dot(l,site);vec3 t=normalize(l-site*nl+1e-4),w=cross(site,t);
 float g=clamp((now-inf.z)/1.3,0.,1.),run=tall*clamp(.55/max(nl,.2),0.,1.7);
 vec3 P=site+(-t*(run*.5+corner.x*(run*.5+.42))+w*corner.y*.44)*inf.x*g;P=toView(normalize(P));k=corner;G=toView(site);
 gl_Position=vec4(P.xy*frame.xy+frame.zw,-P.z*.4+.002,1.);}`;
  var SFRAG = 'precision highp float;' + COMMON + SKY + `
varying vec2 k;varying vec3 G;void main(){if(G.z<-.02)discard;float a=1.-smoothstep(.25,1.,length(k));gl_FragColor=vec4(0.,.01,.02,1.)*a*.55*dayAt(dot(G,L),thickness());}`;
  var RVERT = 'precision highp float;' + COMMON + `
attribute vec2 corner;uniform vec4 frame;varying vec3 V;varying vec2 k;
void main(){vec3 a=normalize(cross(vec3(0.,0.,1.),RINGN)),b=cross(RINGN,a);k=corner*1.6;V=a*k.x+b*k.y;gl_Position=vec4(V.xy*frame.xy+frame.zw,-V.z*.4,1.);}`;
  var RFRAG = 'precision highp float;' + COMMON + `
varying vec3 V;varying vec2 k;uniform vec3 ringC;void main(){if(V.z<0.&&dot(V.xy,V.xy)<.997)discard;float b=ringBand(length(k));if(b<=0.)discard;
 float along=dot(V,L),lit=along<0.?smoothstep(.95,1.05,length(V-L*along)):1.;gl_FragColor=vec4(ringC*(.10+.95*lit)*(.7+.5*b),1.)*b*.9;}`;
  var HVERT = 'precision highp float;attribute vec2 corner;uniform vec4 frame,where;varying vec2 k;void main(){k=corner;gl_Position=vec4((where.xy+corner*where.w)*frame.xy+frame.zw,0.,1.);}';
  var HFRAG = 'precision highp float;varying vec2 k;uniform vec3 tone;void main(){float r=length(k);gl_FragColor=vec4(tone*pow(max(1.-r,0.),2.6)*.85,0.);}';

  var KINDS = [];     // [shop, index, id, spec]
  ['plant', 'heat', 'oxy'].forEach(function (shop) {
    Core.SHOPS[shop].forEach(function (it, i) { var k = shop === 'plant' ? PLANT[it.id] : MACHINE[it.id]; if (k) KINDS.push({ shop: shop, i: i, id: it.id, spec: k }); });
  });
  var FLYERS = []; ['heat', 'oxy'].forEach(function (shop) { Core.SHOPS[shop].forEach(function (it, i) { if (ORBIT[it.id]) FLYERS.push({ shop: shop, i: i, spec: ORBIT[it.id], id: it.id }); }); });
  var MOON = { size: 1, make: function (m) { m.ball(0, 0, 0, 1, 1, 1, '#A8A096', 0, 22, 14); } };

  function Life(gl) {
    this.gl = gl; this.ext = gl.getExtension('ANGLE_instanced_arrays'); this.ok = !!this.ext;
    if (!this.ok) return;
    var p = this.p = { body: Life.program(gl, VERT, FRAG), shadow: Life.program(gl, SVERT, SFRAG), ring: Life.program(gl, RVERT, RFRAG), halo: Life.program(gl, HVERT, HFRAG) };
    this.ok = !!(p.body && p.shadow && p.ring && p.halo);
    this.mesh = {}; this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.inst = gl.createBuffer(); this.fly = gl.createBuffer(); this.dirty = true;
  }
  Life.COMMON = COMMON; Life.SKY = SKY; Life.KINDS = KINDS; Life.FLYERS = FLYERS;
  Life.program = function (gl, vs, fs) {
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); });
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    var u = {}, a = {}, i, n;
    for (i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { var q = gl.getActiveUniform(prog, i).name.replace('[0]', ''); u[q] = gl.getUniformLocation(prog, q); }
    for (i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES); i < n; i++) { var w = gl.getActiveAttrib(prog, i).name; a[w] = gl.getAttribLocation(prog, w); }
    return { prog: prog, u: u, a: a };
  };
  Life.prototype.model = function (id, spec) {
    var m = this.mesh[id]; if (m) return m;
    var gl = this.gl, v = M(spec.make); m = this.mesh[id] = { buf: gl.createBuffer(), n: v.length / 10 };
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); return m;
  };

  /* ---- where things grow ---- */
  function Garden(look, map) {
    var r = Core.rng(look.seed + 7), n = 9000, sites = [];
    for (var i = 0; i < n; i++) {
      var y = 1 - 2 * (i + .5) / n, a = i * 2.399963 + (r() - .5) * .35; y = Math.max(-.93, Math.min(.93, y + (r() - .5) * .016));
      var q = Math.sqrt(1 - y * y), d = [Math.sin(a) * q, y, Math.cos(a) * q], h = map.height(d) - map.sea;
      if (h < .014 || h > .40) continue;
      sites.push({ d: d, kind: -1, born: 0, turn: r() * TAU, big: .72 + r() * .56, tint: r(), luck: r() });
    }
    this.sites = sites; this.rand = r; this.order = []; this.key = ''; this.groups = []; this.live = 0; this.limit = 3000;
  }
  // Every kind keeps to a few groves. This ranks all sites by how well they suit it.
  Garden.prototype.rank = function (k) {
    if (this.order[k]) return this.order[k];
    var spec = KINDS[k].spec, plant = KINDS[k].shop === 'plant', lat = plant ? spec.lat : .3, sites = this.sites, r = Core.rng(k * 31 + sites.length), hearts = [], best, i, t;
    for (var c = 0; c < (plant ? 7 : 5); c++) {
      best = null;
      for (i = 0; i < 40; i++) { t = sites[Math.floor(r() * sites.length)]; var f = Math.abs(Math.abs(t.d[1]) - lat) + r() * .2; if (!best || f < best.f) best = { f: f, d: t.d }; }
      hearts.push(best.d);
    }
    var scored = sites.map(function (s, j) {
      var near = 9; hearts.forEach(function (h) { near = Math.min(near, 1 - (s.d[0] * h[0] + s.d[1] * h[1] + s.d[2] * h[2])); });
      return [Math.sqrt(near) * (plant ? 1 : 1.2) + Math.abs(Math.abs(s.d[1]) - lat) * .12 + r() * .20, j];
    });
    scored.sort(function (a, b) { return a[0] - b[0]; });
    return (this.order[k] = scored.map(function (x) { return x[1]; }));
  };
  Garden.prototype.sow = function (own, now) {
    var key = own.plant.join() + '|' + own.heat.join() + '|' + own.oxy.join(); if (key === this.key) return false;
    var first = this.key === ''; this.key = key;
    var sites = this.sites, want = KINDS.map(function (k) {
      var n = own[k.shop][k.i]; if (!n) return 0;
      return k.shop === 'plant' ? Math.min(k.spec.most || 420, Math.ceil((k.spec.most ? 1 : 16) * Math.pow(n, .7))) : Math.min(12, Math.ceil(Math.sqrt(n)));
    }), total = want.reduce(function (a, b) { return a + b; }, 0), fit = Math.min(1, Math.min(this.limit, sites.length * .9) / Math.max(1, total)), have = KINDS.map(function () { return 0; });
    want = want.map(function (n, i) { return n ? Math.max(1, KINDS[i].shop === 'plant' ? Math.floor(n * fit) : n) : 0; });
    sites.forEach(function (s) { if (s.kind < 0) return; if (have[s.kind] < want[s.kind]) have[s.kind]++; else s.kind = -1; });
    for (var k = 0; k < KINDS.length; k++) {
      if (have[k] >= want[k]) continue;
      var order = this.rank(k);
      for (var j = 0; j < order.length && have[k] < want[k]; j++) { var s = sites[order[j]]; if (s.kind >= 0) continue; s.kind = k; s.born = first ? now - 9 : now + s.luck * .5; have[k]++; }
    }
    return true;
  };
  Garden.prototype.pack = function () {
    var by = KINDS.map(function () { return []; }), out = [], groups = this.groups = [];
    this.sites.forEach(function (s) { if (s.kind >= 0) by[s.kind].push(s); });
    by.forEach(function (list, k) {
      if (!list.length) return;
      groups.push({ k: k, at: out.length / 7, n: list.length });
      list.forEach(function (s) { out.push(s.d[0], s.d[1], s.d[2], KINDS[k].spec.size * s.big, s.turn, s.born, s.tint); });
    });
    this.live = out.length / 7; return new Float32Array(out);
  };
  Life.Garden = Garden;

  Life.prototype.common = function (p, o) {
    var gl = this.gl, u = p.u; gl.useProgram(p.prog);
    if (u.A) gl.uniform1i(u.A, 0); if (u.D) gl.uniform1i(u.D, 2);
    if (u.rot) gl.uniform2f(u.rot, o.yaw, o.pitch); if (u.L) gl.uniform3fv(u.L, o.light); if (u.rockB) gl.uniform3fv(u.rockB, o.look.rockB);
    [['tc', o.tc], ['o2', o.o2], ['time', o.time], ['ringy', o.look.ring ? 1 : 0], ['now', o.now], ['calm', o.calm ? 0 : 1]].forEach(function (x) { if (u[x[0]]) gl.uniform1f(u[x[0]], x[1]); });
    gl.uniform4fv(u.frame, o.frame);
  };
  Life.prototype.attrs = function (p, on) {
    var gl = this.gl, ext = this.ext; Object.keys(p.a).forEach(function (n) { if (on) gl.enableVertexAttribArray(p.a[n]); else { ext.vertexAttribDivisorANGLE(p.a[n], 0); gl.disableVertexAttribArray(p.a[n]); } });
  };
  Life.prototype.instances = function (p, buf, at) {
    var gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.vertexAttribPointer(p.a.site, 3, gl.FLOAT, false, 28, at * 28); gl.vertexAttribPointer(p.a.inf, 4, gl.FLOAT, false, 28, at * 28 + 12);
    this.ext.vertexAttribDivisorANGLE(p.a.site, 1); this.ext.vertexAttribDivisorANGLE(p.a.inf, 1);
  };
  Life.prototype.shape = function (p, m) {
    var gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.vertexAttribPointer(p.a.pos, 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(p.a.nor, 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(p.a.col, 4, gl.FLOAT, false, 40, 24);
  };
  Life.prototype.corners = function (p) { var gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(p.a.corner, 2, gl.FLOAT, false, 0, 0); };
  function flyers(o, own) {
    var out = [], i, t = o.time;
    function put(id, spec, a, size) { var x = Math.cos(a) * spec.r, z = Math.sin(a) * spec.r; out.push({ id: id, spec: spec, p: [x, z * spec.tilt - x * .18, z * Math.sqrt(1 - spec.tilt * spec.tilt)], size: size || spec.size }); }
    for (i = 0; i < (o.look.moons || 0); i++) put('moon', { r: 1.36 + i * .12, tilt: .22 - i * .4, make: MOON.make }, t * (.05 + i * .03) + 2.4 + i * 2.6, i ? .055 : .10);
    FLYERS.forEach(function (f, k) { var n = Math.min(f.spec.n, own[f.shop][f.i]); for (var j = 0; j < n; j++) put(f.id, f.spec, t * f.spec.v * 2 + j * TAU / f.spec.n + k * 1.9); });
    return out;
  }
  Life.prototype.draw = function (o, garden, own) {
    if (!this.ok) return;
    var gl = this.gl, me = this, p = this.p, ext = this.ext;
    if (garden.sow(own, o.now) || this.dirty || this.of !== garden) { gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, garden.pack(), gl.DYNAMIC_DRAW); this.dirty = false; this.of = garden; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.common(p.shadow, o); this.attrs(p.shadow, true); this.corners(p.shadow);
    garden.groups.forEach(function (g) { var spec = KINDS[g.k].spec; gl.uniform1f(p.shadow.u.tall, spec.tall === undefined ? .9 : spec.tall); me.instances(p.shadow, me.inst, g.at); ext.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, g.n); });
    this.attrs(p.shadow, false);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.common(p.body, o); this.attrs(p.body, true); gl.uniform1f(p.body.u.orbiting, 0);
    garden.groups.forEach(function (g) { var m = me.model(KINDS[g.k].id, KINDS[g.k].spec); me.shape(p.body, m); me.instances(p.body, me.inst, g.at); ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, m.n, g.n); });
    var sky = flyers(o, own);
    if (sky.length) {
      var data = []; sky.forEach(function (f) { data.push(f.p[0], f.p[1], f.p[2], f.size, 0, 0, .5); });
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fly); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); gl.uniform1f(p.body.u.orbiting, 1);
      sky.forEach(function (f, i) { var m = me.model(f.id, f.spec); me.shape(p.body, m); me.instances(p.body, me.fly, i); ext.drawArraysInstancedANGLE(gl.TRIANGLES, 0, m.n, 1); });
    }
    this.attrs(p.body, false);
    gl.enable(gl.BLEND); gl.depthMask(false);
    if (o.look.ring) { this.common(p.ring, o); gl.uniform3fv(p.ring.u.ringC, o.look.ring); this.attrs(p.ring, true); this.corners(p.ring); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); this.attrs(p.ring, false); }
    gl.disable(gl.DEPTH_TEST); gl.useProgram(p.halo.prog); gl.uniform4fv(p.halo.u.frame, o.frame); this.attrs(p.halo, true); this.corners(p.halo);
    sky.forEach(function (f) {
      var h = f.spec.halo; if (!h || (f.p[2] < 0 && f.p[0] * f.p[0] + f.p[1] * f.p[1] < 1)) return;
      gl.uniform4f(p.halo.u.where, f.p[0], f.p[1], 0, f.size * h[3]); gl.uniform3f(p.halo.u.tone, h[0], h[1], h[2]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    this.attrs(p.halo, false); gl.depthMask(true); gl.disable(gl.BLEND);
  };
  window.Life = Life;
})();
