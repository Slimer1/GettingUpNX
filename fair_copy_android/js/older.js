// The JavaScript engine on the phone is an older one than a browser's. The build rewrites newer syntax; these are the newer functions the game calls.
const add = (o, k, f) => { if (!o[k]) Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); }, TA = Object.getPrototypeOf(Uint8Array.prototype);
const at = function (i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }; for (const p of [Array.prototype, String.prototype, TA]) add(p, 'at', at);
add(Array.prototype, 'flat', function (d = 1) { return this.reduce((a, x) => { if (d > 0 && Array.isArray(x)) a.push(...x.flat(d - 1)); else a.push(x); return a; }, []); });
add(Array.prototype, 'flatMap', function (f, t) { return this.map(f, t).flat(); });
add(Array.prototype, 'findLast', function (f) { for (let i = this.length; i--;) if (f(this[i], i, this)) return this[i]; });
add(Array.prototype, 'findLastIndex', function (f) { for (let i = this.length; i--;) if (f(this[i], i, this)) return i; return -1; });
add(Array.prototype, 'toSorted', function (f) { return this.slice().sort(f); }); add(Array.prototype, 'toReversed', function () { return this.slice().reverse(); });
add(Object, 'fromEntries', l => { const o = {}; for (const [k, v] of l) o[k] = v; return o; }); add(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k));
add(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(typeof b === 'function' ? b(a) : b); });
add(String.prototype, 'matchAll', function (r) { const l = []; this.replace(r, (...m) => { const g = typeof m[m.length - 1] === 'object' ? m.pop() : undefined; const s = m.pop(), i = m.pop(); l.push(Object.assign(m, { index: i, input: s, groups: g })); return ''; }); return l; });
add(Promise, 'allSettled', l => Promise.all([...l].map(p => Promise.resolve(p).then(value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason })))));
add(globalThis, 'structuredClone', o => JSON.parse(JSON.stringify(o)));
