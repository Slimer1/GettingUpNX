// Every sound is made in code. Nothing to download.
let ctx, out, noiseBuf, vol = 0.7;
export function startAudio() {
  if (ctx) { ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ctx = new A(); out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const w = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); w.buffer = noiseBuf; w.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0.035; l.frequency.value = 0.09; lg.gain.value = 0.018; l.connect(lg).connect(g.gain); w.connect(f).connect(g).connect(out); w.start(); l.start();
}
export function setVolume(v) { vol = v; if (out) out.gain.value = v; }
function hiss(freq, q, dur, gain, type = 'bandpass', at = 0) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at; s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); }
function tone(freq, to, dur, gain, type = 'sine', at = 0) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
const S = {
  chop: v => { tone(190, 70, 0.14, 0.5 * v); hiss(1500, 1.2, 0.09, 0.6 * v); }, creak: v => { for (let i = 0; i < 9; i++) tone(120 + Math.random() * 90, 80, 0.08, 0.12 * v, 'sawtooth', i * 0.13 + Math.random() * 0.05); hiss(700, 0.6, 1.6, 0.22 * v, 'lowpass', 0.5); },
  thud: v => { tone(85, 32, 0.5, 0.9 * v); hiss(300, 0.5, 0.6, 0.7 * v, 'lowpass'); }, hammer: v => { tone(520 + Math.random() * 60, 250, 0.07, 0.35 * v, 'triangle'); hiss(2600, 2, 0.05, 0.45 * v); }, put: v => { tone(210, 110, 0.1, 0.4 * v); hiss(900, 1, 0.07, 0.4 * v); },
  saw: v => { hiss(2300 + Math.random() * 500, 1.6, 0.26, 0.3 * v); hiss(1500, 2, 0.2, 0.2 * v, 'bandpass', 0.24); }, clink: v => { tone(1900 + Math.random() * 300, 1500, 0.16, 0.18 * v, 'triangle'); hiss(3400, 2, 0.06, 0.4 * v); }, rustle: v => hiss(3200, 0.7, 0.22, 0.2 * v), fire: v => hiss(500, 0.5, 0.7, 0.2 * v, 'lowpass'),
  step: v => hiss(520 + Math.random() * 200, 0.8, 0.07, 0.13 * v), pick: v => tone(300, 430, 0.08, 0.2 * v, 'triangle'), no: v => tone(170, 130, 0.14, 0.2 * v, 'triangle'), hello: v => [523, 659].forEach((f, i) => tone(f, f, 0.3, 0.14 * v, 'sine', i * 0.12)), bell: v => [660, 660].forEach((f, i) => tone(f, f * 0.995, 0.9, 0.12 * v, 'sine', i * 0.35)),
  coin: v => { tone(1320, 1320, 0.09, 0.14 * v, 'triangle'); tone(1760, 1760, 0.28, 0.14 * v, 'triangle', 0.07); }, level: v => [523, 784, 1047].forEach((f, i) => tone(f, f, 0.35, 0.13 * v, 'triangle', i * 0.08)), pour: v => { hiss(1100, 1.5, 0.5, 0.25 * v); tone(260, 520, 0.4, 0.06 * v); }, splash: v => { hiss(900, 0.7, 0.35, 0.3 * v); hiss(2600, 1, 0.2, 0.15 * v, 'bandpass', 0.08); },
  built: v => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.55, 0.18 * v, 'triangle', i * 0.11)), tier: v => [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, f, 1.1, 0.17 * v, 'triangle', i * 0.13)),
  bird: v => { const b = 2200 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 3; i++) tone(b * (1 + Math.random() * 0.2), b * 0.85, 0.09, 0.03 * v, 'sine', i * 0.14); }, owl: v => [0, 0.45, 0.62].forEach(t => tone(390, 360, 0.24, 0.05 * v, 'sine', t)),
};
export function play(name, v = 1) { if (ctx && ctx.state === 'running' && v > 0.02 && S[name]) S[name](v); }
