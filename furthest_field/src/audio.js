// All sound is made here, note by note. There are no sound files.
let ctx, master, musicBus, sfxBus, noiseBuf, opts = { music: true, sound: true }, mood = 'none', timer, step = 0;
export function start() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
  musicBus = ctx.createGain(); sfxBus = ctx.createGain();
  const delay = ctx.createDelay(1), fb = ctx.createGain(); delay.delayTime.value = 0.36; fb.gain.value = 0.35;
  musicBus.connect(master); musicBus.connect(delay); delay.connect(fb); fb.connect(delay); fb.connect(master); sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setOptions(opts);
  timer = setInterval(beat, 240);
}
export function setOptions(o) { opts = o; if (!ctx) return; musicBus.gain.value = o.music ? 0.5 : 0; sfxBus.gain.value = o.sound ? 0.9 : 0; }
export function pause(v) { if (ctx) v ? ctx.suspend() : ctx.resume(); }
export function setMood(m) { mood = m; }

function tone(f, len, { type = 'sine', vol = 0.2, to = f, at = 0, bus = sfxBus, attack = 0.005 } = {}) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.02);
}
function noise(len, f, { vol = 0.3, to = f, q = 1, at = 0 } = {}) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b); b.connect(g); g.connect(sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + len);
}
export const sfx = {
  tap: () => tone(620, 0.05, { type: 'triangle', vol: 0.12 }),
  dig: () => { noise(0.07, 500 + Math.random() * 500, { vol: 0.28 }); tone(130, 0.05, { type: 'square', vol: 0.05, to: 80 }); },
  break: () => { noise(0.16, 700, { vol: 0.5, to: 180 }); },
  ore: () => { tone(880, 0.12, { type: 'triangle', vol: 0.16 }); tone(1320, 0.2, { type: 'triangle', vol: 0.14, at: 0.06 }); },
  no: () => { tone(180, 0.12, { type: 'square', vol: 0.07, to: 130 }); },
  bank: () => [523, 659, 784].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.15, at: i * 0.05 })),
  build: () => { noise(0.12, 300, { vol: 0.5 }); noise(0.12, 420, { vol: 0.5, at: 0.14 }); [392, 523, 784].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.14, at: 0.25 + i * 0.07 })); },
  learn: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.15, at: i * 0.08 })),
  laser: () => tone(1100 + Math.random() * 200, 0.09, { type: 'sawtooth', vol: 0.04, to: 500 }),
  hop: () => tone(260, 0.16, { type: 'sine', vol: 0.14, to: 520 }),
  hurt: () => { tone(300, 0.3, { type: 'sawtooth', vol: 0.12, to: 70 }); noise(0.2, 900, { vol: 0.3, to: 200 }); },
  rumble: (len = 4) => { noise(len, 90, { vol: 1.6, to: 260, q: 0.6 }); noise(len, 500, { vol: 0.4, to: 1500, q: 0.5 }); },
  warp: () => { tone(80, 3, { type: 'sawtooth', vol: 0.12, to: 1400 }); noise(3, 200, { vol: 0.5, to: 4000 }); },
  talk: (who) => { const b = who === 'Oolu' ? 520 : who === 'You' ? 190 : who ? 340 : 260; for (let i = 0; i < 4; i++) tone(b * (0.85 + Math.random() * 0.45), 0.07, { type: who === 'Tiller-9' ? 'square' : 'triangle', vol: 0.07, at: i * 0.075 }); },
};
const SCALES = {
  farm: { notes: [196, 220, 247, 294, 330, 392, 440, 494], bass: [98, 98, 131, 147], type: 'triangle', dens: 0.62, len: 0.5, every: 1 },
  under: { notes: [147, 175, 196, 220, 262], bass: [73, 73, 65, 65], type: 'sine', dens: 0.22, len: 1.6, every: 2 },
  space: { notes: [220, 262, 330, 392, 494, 523], bass: [55, 65, 82, 73], type: 'sine', dens: 0.26, len: 2.4, every: 2 },
  planet: { notes: [165, 196, 247, 294, 330, 370], bass: [82, 82, 73, 98], type: 'triangle', dens: 0.3, len: 1.3, every: 2 },
  android: { notes: [233, 277, 311, 349, 415, 466, 554], bass: [58, 69, 78, 58], type: 'square', dens: 0.55, len: 0.3, every: 1 },
};
let walk = 3;
function beat() {
  const m = SCALES[mood];
  if (!m || !opts.music || !ctx || ctx.state !== 'running') return;
  step++;
  if (step % 16 === 0) tone(m.bass[(step / 16) % 4 | 0], 3.6, { type: 'sine', vol: 0.22, bus: musicBus, attack: 0.4 });
  if (step % m.every === 0 && Math.random() < m.dens * (step % 4 ? 0.7 : 1.3)) {
    walk = Math.max(0, Math.min(m.notes.length - 1, walk + ((Math.random() * 5) | 0) - 2));
    tone(m.notes[walk], m.len, { type: m.type, vol: m.type === 'square' ? 0.03 : 0.1, bus: musicBus });
  }
}
