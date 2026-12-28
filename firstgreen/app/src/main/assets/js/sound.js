/* Small sounds made on the spot, so there are no audio files. */
(function () {
  'use strict';
  var ctx = null, out, hiss, last = 0, NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
  function ready() {
    if (!Sound.on) return false;
    if (!ctx) {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
      try { ctx = new A(); } catch (e) { return false; }
      out = ctx.createGain(); out.gain.value = .35; out.connect(ctx.destination);
      hiss = ctx.createBuffer(1, ctx.sampleRate * .4, ctx.sampleRate);
      var d = hiss.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return true;
  }
  function env(at, vol, len) { var g = ctx.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len); g.connect(out); return g; }
  function note(f, wait, vol, len, type) { var at = ctx.currentTime + wait, o = ctx.createOscillator(); o.type = type || 'triangle'; o.frequency.value = f; o.connect(env(at, vol, len)); o.start(at); o.stop(at + len + .05); return o; }
  function pick() { return NOTES[Math.floor(Math.random() * 5)]; }
  var Sound = window.Sound = {
    on: true,
    tap: function (kind) {
      if (!ready() || ctx.currentTime - last < .045) return; last = ctx.currentTime;
      if (kind === 0) { var o = note(pick() / 2, 0, .4, .22, 'sine'); o.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + .2); }
      else if (kind === 1) {
        var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 2.5;
        f.frequency.setValueAtTime(700, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + .2);
        s.connect(f); f.connect(env(ctx.currentTime, .35, .24)); s.start(); s.stop(ctx.currentTime + .3);
      } else note(pick() * 2, 0, .14, .12);
    },
    buy: function () { if (ready()) { var n = pick(); note(n, 0, .25, .25); note(n * 1.5, .07, .2, .3); } },
    milestone: function () { if (ready()) [0, 2, 3, 5].forEach(function (n, i) { note(NOTES[n], i * .08, .25, .4); }); },
    comet: function () { if (ready()) [7, 5, 6, 3].forEach(function (n, i) { note(NOTES[n] * 2, i * .06, .16, .35); }); },
    thrive: function () { if (ready()) [0, 2, 3, 5, 7].forEach(function (n, i) { note(NOTES[n] / 2, i * .16, .26, 2.2); note(NOTES[n], i * .16 + .02, .13, 2.4, 'sine'); }); },
    pause: function () { if (ctx) ctx.suspend().catch(function () {}); }
  };
})();
