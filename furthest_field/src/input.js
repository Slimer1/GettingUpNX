// Left half of the screen: a joystick that appears under the thumb. Right half: drag to look, tap to touch things.
// Keyboard works too: arrows or WASD, Space, E, F.
const keys = new Set();
export const input = { x: 0, y: 0, lookX: 0, lookY: 0, taps: [], held: {}, frozen: false, pointerDown: 0 };
let stick = null, look = null, base, knob;

export function initInput(canvas) {
  base = document.getElementById('stick'); knob = base.firstElementChild;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, t: performance.now(), moved: 0 };
    if (!stick && e.clientX < innerWidth * 0.5) stick = p; else if (!look) look = p;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (stick && e.pointerId === stick.id) {
      stick.moved = Math.max(stick.moved, Math.hypot(e.clientX - stick.x, e.clientY - stick.y));
      if (stick.moved > 8) {
        const R = 52; let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy);
        if (l > R) { stick.x += (dx / l) * (l - R); stick.y += (dy / l) * (l - R); dx *= R / l; dy *= R / l; }
        stick.vx = dx / R; stick.vy = -dy / R;
        base.style.cssText = `display:block;left:${stick.x}px;top:${stick.y}px`;
        knob.style.transform = `translate(${dx}px,${dy}px)`;
      }
    } else if (look && e.pointerId === look.id) {
      look.moved += Math.abs(e.clientX - look.px) + Math.abs(e.clientY - look.py);
      if (look.moved > 8) { input.lookX += e.clientX - look.px; input.lookY += e.clientY - look.py; }
      look.px = e.clientX; look.py = e.clientY;
    }
  });
  const up = (e) => {
    const p = stick && e.pointerId === stick.id ? stick : look && e.pointerId === look.id ? look : null;
    if (!p) return;
    if (e.type === 'pointerup' && p.moved <= 8 && performance.now() - p.t < 400) input.taps.push([e.clientX, e.clientY]);
    if (p === stick) { stick = null; base.style.display = 'none'; } else look = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  addEventListener('keydown', (e) => { keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', release);
  addEventListener('contextmenu', (e) => e.preventDefault());
}
export function release() { keys.clear(); stick = look = null; input.held = {}; if (base) base.style.display = 'none'; }
export function pollInput() {
  const k = (...c) => c.some((x) => keys.has(x));
  let x = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), y = (k('ArrowUp', 'KeyW') ? 1 : 0) - (k('ArrowDown', 'KeyS') ? 1 : 0);
  if (stick && stick.vx !== undefined) { x = stick.vx; y = stick.vy; if (Math.hypot(x, y) < 0.18) x = y = 0; }
  if (input.frozen) x = y = 0;
  input.x = x; input.y = y;
  input.primary = !input.frozen && (k('Space', 'KeyE') || !!input.held.primary);
  input.second = !input.frozen && (k('KeyF', 'ShiftLeft') || !!input.held.second);
}
export function endInput() { input.lookX = input.lookY = 0; input.taps.length = 0; }
