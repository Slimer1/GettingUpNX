// Walking and looking: pointer lock where the browser gives it, drag to look where it doesn't, thumbs on a phone.
import * as A from './audio.js';
const SPEED = 3; // times an ordinary walk
export class Player {
  constructor(world, canvas, h) {
    Object.assign(this, { w: world, canvas, h, x: 0, z: 3, y: 0, yaw: 0, pitch: 0, keys: {}, on: false, sens: 1, vx: 0, vz: 0, stride: 0, move: null, look: null });
    this.touch = matchMedia('(pointer: coarse)').matches;
    addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab') { if (this.on) e.preventDefault(); } if (!e.repeat) h.key(e); this.keys[e.code] = 1; });
    addEventListener('keyup', e => { this.keys[e.code] = 0; }); addEventListener('blur', () => { this.keys = {}; });
    canvas.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.drag(e)); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e, true));
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked && this.on) h.unlocked(); });
  }
  lock() { if (this.touch || this.noLock) return; try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(e => { if (/sandbox|support|NotSupported/i.test(e.name + e.message)) this.noLock = true; }); } catch { this.noLock = true; } }
  free() { if (document.pointerLockElement) document.exitPointerLock(); this.keys = {}; this.move = this.look = null; }
  down(e) { if (!this.on) return; A.start();
    if (e.pointerType === 'touch') { this.touch = true; if (e.clientX < innerWidth * .42 && !this.move) this.move = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now() }; else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, t: performance.now() }; this.h.stick(this.move); return; }
    if (this.locked) { this.h.use(); return; } this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, t: performance.now() }; }
  drag(e) { if (!this.on) return; if (this.locked) { this.turn(e.movementX, e.movementY, .0021); return; }
    if (this.move?.id === e.pointerId) { const m = this.move, k = 56; m.dx = Math.max(-1, Math.min(1, (e.clientX - m.x) / k)); m.dy = Math.max(-1, Math.min(1, (e.clientY - m.y) / k)); this.h.stick(m); }
    else if (this.look?.id === e.pointerId) { const l = this.look, dx = e.clientX - l.x, dy = e.clientY - l.y; l.d += Math.abs(dx) + Math.abs(dy); l.x = e.clientX; l.y = e.clientY; this.turn(dx, dy, e.pointerType === 'touch' ? .0052 : .0042); } }
  up(e, cancel) { if (this.move?.id === e.pointerId) { const m = this.move; this.move = null; this.h.stick(null); if (!cancel && Math.hypot(m.dx, m.dy) < .12 && performance.now() - m.t < 260) this.h.use(e); }
    else if (this.look?.id === e.pointerId) { const l = this.look; this.look = null; if (!cancel && this.on && l.d < 9 && performance.now() - l.t < 350) { if (e.pointerType !== 'touch' && !this.noLock && !this.locked) this.lock(); this.h.use(e); } } }
  turn(dx, dy, k) { if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; this.yaw -= dx * k * this.sens; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k * this.sens)); }
  put(x, z, yaw = 0, pitch = 0) { this.x = x; this.z = z; this.yaw = yaw; this.pitch = pitch; this.vx = this.vz = 0; this.y = this.w.floorAt(x, z, this.w.base); this.cam(); }
  step(dt) {
    const k = this.keys; let f = 0, s = 0;
    if (this.on) { f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); if (this.move) { f = -this.move.dy; s = this.move.dx; } const r = (k.ArrowRight || k.KeyL ? 1 : 0) - (k.ArrowLeft ? 1 : 0); this.yaw -= r * dt * 2; }
    const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
    const sp = (k.ShiftLeft || k.ShiftRight ? 5.8 : 3.8) * SPEED * (this.w.g?.d.at.zone === 'out' ? 1.45 : 1) * (this.w.g?.d.at.zone !== 'out' && !/pen|turret/.test(this.w.g?.d.at.zone) && Math.abs(this.y - this.w.base) > .02 ? .42 : 1), c = Math.cos(this.yaw), n = Math.sin(this.yaw);
    const tx = (s * c - f * n) * sp, tz = (-s * n - f * c) * sp, a = Math.min(1, dt * 11); this.vx += (tx - this.vx) * a; this.vz += (tz - this.vz) * a;
    const N = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vz) * dt / .12)), R = .3, walls = this.w.solids();
    for (let i = 0; i < N; i++) { this.x += this.vx * dt / N; this.z += this.vz * dt / N;
      const q = this.w.gap(this.x, this.z); if (q) { const on = this.vx * q.ax + this.vz * q.az, off = Math.abs(q.u) - (q.hw - .38), v = Math.hypot(this.vx, this.vz); if (off > 0 && Math.abs(q.u) < q.hw + .8 && v > .3 && (q.a > 4.4 || on > v * .35)) { const m = -Math.sign(q.u) * Math.min(off, v * dt / N * 1.4); this.x -= q.az * m; this.z += q.ax * m; } } // nobody walks into a door frame: you're steered through it
      for (let pass = 0; pass < 2; pass++) for (const [x0, z0, x1, z1, y0, y1] of walls) { if (this.y + 1.7 < y0 || this.y >= y1) continue; const px = Math.max(x0, Math.min(x1, this.x)), pz = Math.max(z0, Math.min(z1, this.z)), dx = this.x - px, dz = this.z - pz, d = Math.hypot(dx, dz);
        if (d >= R) continue; if (d > 1e-5) { this.x = px + dx / d * R; this.z = pz + dz / d * R; } else { const o = [[this.x - x0 + R, -1, 0], [x1 - this.x + R, 1, 0], [this.z - z0 + R, 0, -1], [z1 - this.z + R, 0, 1]].sort((a, b) => a[0] - b[0])[0]; this.x += o[1] * o[0]; this.z += o[2] * o[0]; } }
      this.w.guide(this); this.y = this.w.floorAt(this.x, this.z, this.y); }
    this.w.clamp(this); this.y = this.w.floorAt(this.x, this.z, this.y);
    const v = Math.hypot(this.vx, this.vz), b = Math.floor(this.stride); this.stride += v * dt * .62 / (1 + (SPEED - 1) * .6); if (Math.floor(this.stride) !== b && v > .5) A.play('step', this.w.g?.d.at.zone === 'out');
    this.bob = this.w.calm ? 0 : Math.sin(this.stride * Math.PI * 2) * .014 * Math.min(1, v / 3); this.cam();
  }
  cam() { const c = this.w.cam; c.position.set(this.x, this.y + 1.62 + (this.bob || 0), this.z); c.rotation.set(this.pitch, this.yaw, 0); }
}
