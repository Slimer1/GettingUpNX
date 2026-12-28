// Every sound is made here; there are no sound files.
let ac, out, wind, vol = .7;
export function start() { if (ac) { ac.resume?.(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ac.createGain(); out.gain.value = vol; out.connect(ac.destination);
  const n = ac.createBufferSource(); n.buffer = noise(4); n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 1.5; wind = ac.createGain(); wind.gain.value = .02;
  const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = .07; lg.gain.value = .008; l.connect(lg).connect(wind.gain); l.start(); n.connect(f).connect(wind).connect(out); n.start(); }
export function volume(v) { vol = v; if (out) out.gain.value = v; }
export function air(k) { if (wind) wind.gain.setTargetAtTime(.012 + k * .05, ac.currentTime, .8); } // louder out of doors
const bufs = {};
function noise(s) { return bufs[s] ||= (() => { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .93 + (Math.random() * 2 - 1) * .07; d[i] = l * 5 + (Math.random() * 2 - 1) * .1; } return b; })(); }
function hiss(t, dur, freq, q, g, type = 'bandpass') { const n = ac.createBufferSource(); n.buffer = noise(4); const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const a = ac.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .012); a.gain.exponentialRampToValueAtTime(.0001, t + dur); n.connect(f).connect(a).connect(out); n.start(t, Math.random() * 3); n.stop(t + dur + .05); return f; }
function tone(t, freq, dur, g, type = 'sine') { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = freq; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(out); o.start(t); o.stop(t + dur + .05); return o; }
const bell = (t, f, g = .2, d = 4) => [[.5, .5], [1, 1], [1.19, .6], [1.5, .4], [2, .5], [2.74, .25], [3.76, .12]].forEach(([m, a]) => tone(t, f * m, d / Math.sqrt(m + .4), g * a * .5));
const S = {
  step: (t, grass) => grass ? hiss(t, .16, 2100 + Math.random() * 500, .6, .07) : (hiss(t, .09, 260 + Math.random() * 120, 1.2, .3), hiss(t, .03, 1800, 1, .04)),
  door: t => { hiss(t, .07, 700, 2, .5); const f = hiss(t + .08, .8, 380, 14, .5); f.frequency.linearRampToValueAtTime(620, t + .8); },
  pen: t => { for (let i = 0; i < 26; i++) hiss(t + i * .085 + Math.random() * .04, .05 + Math.random() * .07, 3200 + Math.random() * 2200, 1.4, .07); },
  paper: t => { hiss(t, .16, 3400, .6, .13); hiss(t + .07, .12, 2400, .6, .08); },
  take: t => { tone(t, 1244, .3, .06); tone(t + .07, 1661, .5, .06); },
  no: t => { hiss(t, .06, 420, 2, .6); hiss(t + .13, .06, 380, 2, .6); },
  unlock: t => { hiss(t, .04, 2600, 3, .3); hiss(t + .13, .06, 1300, 3, .45); },
  knock: t => [0, .2, .36].forEach(d => hiss(t + d, .09, 230, 2.4, 1.3)),
  great: t => bell(t, 146, .3, 6), middle: t => bell(t, 233, .24, 5), little: t => bell(t, 415, .18, 3.5),
  tally: t => { bell(t, 523, .1, 3); bell(t + .22, 659, .1, 3); bell(t + .44, 784, .12, 4); },
  dusk: t => { [392, 330, 294, 196].forEach((f, i) => tone(t + i * .34, f, 2.4, .07)); hiss(t, 1.8, 2600, .5, .05); },
  coin: t => { tone(t, 1976, .25, .05); tone(t + .05, 2637, .4, .05); }, eat: t => [0, .17, .33].forEach(d => hiss(t + d, .08, 1300, 1.6, .3)), dig: t => [0, .5].forEach(d => { hiss(t + d, .22, 700, .8, .5); hiss(t + d + .24, .3, 1500, .5, .16); }),
  smash: t => { hiss(t, .12, 160, 1, 1.6); hiss(t + .03, .5, 420, .6, .9); for (let i = 0; i < 11; i++) hiss(t + .18 + i * .07, .06, 500 + i * 73 % 600, 2.2, .45 - i * .03); },
  stone: t => { const f = hiss(t, 1.3, 170, 3, 1.3); f.frequency.linearRampToValueAtTime(240, t + 1.2); }, print: t => { for (let i = 0; i < 22; i++) hiss(t + i * .055, .03, 2900 + i % 3 * 400, 5, .28); tone(t + 1.3, 1175, .6, .06); }, ting: t => tone(t, 2093, 1.4, .09),
  tune: t => [392, 440, 494, 587, 494, 440, 392, 330, 294, 330, 392].forEach((f, i) => { tone(t + i * .3, f, 1.5, .09, 'triangle'); if (i % 4 === 0) tone(t + i * .3, f / 2, 2, .07); }), doves: t => [0, .5, .9].forEach(d => { const o = tone(t + d, 420, .38, .08); o.frequency.linearRampToValueAtTime(330, t + d + .34); }),
  engine: t => { hiss(t, 1.2, 1200, .5, .35); [196, 294, 392, 587].forEach((f, i) => tone(t + .5 + i * .5, f, 6 - i * .4, .1)); },
  great_door: t => { hiss(t, 4.5, 110, 1.2, 1.4); const f = hiss(t + .5, 5, 260, 9, .5); f.frequency.linearRampToValueAtTime(130, t + 4); bell(t + 3, 146, .2, 6); },
};
export function play(n, a) { if (ac && vol > 0) try { S[n]?.(ac.currentTime + .005, a); } catch {} }
