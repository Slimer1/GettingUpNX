// Every sound is made here; there are no sound files.
let ac, out, seaG, vol = .7;
export function start() { if (ac) { ac.resume?.(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
  const n = ac.createBufferSource(); n.buffer = noise(4); n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; seaG = ac.createGain(); seaG.gain.value = .05;
  const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = .11; lg.gain.value = .022; l.connect(lg).connect(seaG.gain); l.start(); n.connect(f).connect(seaG).connect(out); n.start(); }
export function volume(v) { vol = v; if (out) out.gain.value = v; }
export function sea(k) { if (seaG) seaG.gain.setTargetAtTime(.03 + k * .1, ac.currentTime, .8); }
const bufs = {};
function noise(s) { return bufs[s] ||= (() => { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .93 + (Math.random() * 2 - 1) * .07; d[i] = l * 5 + (Math.random() * 2 - 1) * .1; } return b; })(); }
function hiss(t, dur, freq, q, g, type = 'bandpass') { const n = ac.createBufferSource(); n.buffer = noise(4); const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .012); a.gain.exponentialRampToValueAtTime(.0001, t + dur); n.connect(f).connect(a).connect(out); n.start(t, Math.random() * 3); n.stop(t + dur + .05); return f; }
function tone(t, freq, dur, g, type = 'sine') { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = freq; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(out); o.start(t); o.stop(t + dur + .05); return o; }
const bell = (t, f, g = .2, d = 4) => [[.5, .5], [1, 1], [1.19, .6], [1.5, .4], [2, .5], [2.74, .25], [3.76, .12]].forEach(([m, a]) => tone(t, f * m, d / Math.sqrt(m + .4), g * a * .5));
const S = {
  step: (t, wet) => wet ? hiss(t, .3, 900, .7, .22) : (hiss(t, .09, 260 + Math.random() * 120, 1.2, .3), hiss(t, .03, 1800, 1, .04)),
  door: t => { hiss(t, .07, 700, 2, .5); const f = hiss(t + .08, .8, 380, 14, .5); f.frequency.linearRampToValueAtTime(620, t + .8); },
  pen: t => { for (let i = 0; i < 26; i++) hiss(t + i * .085 + Math.random() * .04, .05 + Math.random() * .07, 3200 + Math.random() * 2200, 1.4, .07); },
  paper: t => { hiss(t, .16, 3400, .6, .13); hiss(t + .07, .12, 2400, .6, .08); },
  take: t => { tone(t, 1244, .3, .06); tone(t + .07, 1661, .5, .06); },
  no: t => { hiss(t, .06, 420, 2, .6); hiss(t + .13, .06, 380, 2, .6); },
  unlock: t => { hiss(t, .04, 2600, 3, .3); hiss(t + .13, .06, 1300, 3, .45); },
  knock: t => [0, .2, .36].forEach(d => hiss(t + d, .09, 230, 2.4, 1.3)),
  great: t => bell(t, 146, .3, 6), middle: t => bell(t, 233, .24, 5), little: t => bell(t, 415, .18, 3.5),
  tally: t => { bell(t, 523, .1, 3); bell(t + .22, 659, .1, 3); bell(t + .44, 784, .12, 4); },
  water: t => { const f = hiss(t, 2.6, 300, .8, .5, 'lowpass'); f.frequency.linearRampToValueAtTime(900, t + 1.6); },
  pump: t => { for (let i = 0; i < 4; i++) { hiss(t + i * .5, .4, 160, 1.5, 1); hiss(t + i * .5 + .22, .35, 700, .8, .3); } },
  lamp: t => { hiss(t, 1.2, 1200, .5, .35); [196, 294, 392, 587].forEach((f, i) => tone(t + .5 + i * .5, f, 6 - i * .4, .1)); },
  sea: t => { hiss(t, 4.5, 110, 1.2, 1.4); const f = hiss(t + .5, 5, 260, 9, .5); f.frequency.linearRampToValueAtTime(130, t + 4); bell(t + 3, 146, .2, 6); },
};
export function play(n, a) { if (ac && vol > 0) try { S[n]?.(ac.currentTime + .005, a); } catch {} }
