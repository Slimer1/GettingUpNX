// The sound of a wooden drawer: a rumble along the runners, then a knock when it stops
import fs from 'node:fs'; import path from 'node:path';
const sr = 32000, n = sr * .62 | 0, h = Buffer.alloc(44), d = Buffer.alloc(n * 2); let seed = 7, lo = 0, mid = 0; const r = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
for (let i = 0; i < n; i++) { const t = i / sr, w = r(); lo += (w - lo) * .045; mid += (w - mid) * .2; const run = t < .36 ? Math.sin(Math.PI * Math.min(1, t / .36)) ** .6 * (.75 + .25 * Math.sin(t * 190)) : 0, k = t - .35, knock = k > 0 ? Math.exp(-k * 34) * (Math.sin(k * 880) * .5 + Math.sin(k * 1430) * .25 + mid * .7) : 0; d.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (lo * 1.5 + (mid - lo) * .28) * run * .55 + knock * .55)) * 32000), i * 2); }
h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
fs.writeFileSync(path.resolve(import.meta.dirname, '../sound/drawer.wav'), Buffer.concat([h, d]));
