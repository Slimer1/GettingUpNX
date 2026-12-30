// three.js for its sums and its scene graph; the drawing itself is Godot's.
export * from '../../fair_copy/vendor/three.module.min.js';
export const out = { render: null };
export class WebGLRenderer { setPixelRatio() {} setSize() {} setRenderTarget(t) { this.t = t; } clear() {} getDrawingBufferSize(v) { return v.set(innerWidth, innerHeight); } render(s, c) { if (!this.t) out.render?.(s, c); } getClearColor(c) { return c; } getClearAlpha() { return 1; } setClearColor() {} }
