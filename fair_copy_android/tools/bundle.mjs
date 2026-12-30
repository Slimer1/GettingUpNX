// Gathers the browser game's own source, with the phone's stand-ins for the page, the pictures and the sound, into data/game.js.   node tools/bundle.mjs
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; const root = path.resolve(import.meta.dirname, '..'), { build } = createRequire(process.env.ESBUILD || import.meta.url)('esbuild');
const swap = { 'three.module.min.js': 'js/three.js', 'audio.js': 'js/audio.js' }, words = [['It’s kept in this browser. Copy the code to move it to another one.', 'It’s kept on this phone. Copy the code to move it to another one.']];
const helpers = ['lampT', 'vaseT', 'stack', 'top', 'midTop', 'jars', 'barrel', 'crate', 'plant', 'chairAt', 'bed', 'desk', 'tree', 'books', 'rack', 'portraitFn', 'mapFn', 'LAND', 'hill', 'frame', 'figure', 'chess'];
fs.mkdirSync(root + '/data', { recursive: true });
await build({ entryPoints: [root + '/js/entry.js'], bundle: true, format: 'iife', target: 'es2017', outfile: root + '/data/game.js', logLevel: 'warning', charset: 'utf8', plugins: [{ name: 'phone', setup(b) {
  b.onResolve({ filter: /(three\.module\.min|audio)\.js$/ }, a => a.importer.includes('/fair_copy/') ? { path: path.join(root, swap[path.basename(a.path)]) } : undefined);
  b.onLoad({ filter: /fair_copy\/src\/main\.js$/ }, a => { let s = fs.readFileSync(a.path, 'utf8'); for (const [p, q] of words) { if (!s.includes(p)) throw Error('gone: ' + p); s = s.replace(p, q); } return { contents: s, loader: 'js' }; });
  b.onLoad({ filter: /fair_copy\/src\/furniture\.js$/ }, a => { let s = fs.readFileSync(a.path, 'utf8'); for (const n of helpers) { const w = `const ${n} = `; if (s.includes(w)) s = s.replace(w, `let ${n} = `); else if (!s.includes(`function ${n}(`)) throw Error('gone: ' + n); } // js/props.js puts proper models in place of these
    s = s.replaceAll('LAND[n % 3]', 'LAND[n % LAND.length]');
    return { contents: s + `\nexport const hook = f => { ({ ${helpers.join(', ')} } = { ${helpers.join(', ')}, ...f({ ${helpers.join(', ')} }) }); };`, loader: 'js' }; });
  b.onLoad({ filter: /fair_copy\/src\/ways\.js$/ }, a => ({ contents: fs.readFileSync(a.path, 'utf8').replace('1.72, .335', '1.74, .217') + '\nexport const hookCase = f => { bookcase = f; };', loader: 'js' })); } }] }); // and the bookcases that move have to match the ones that don't
console.log('game.js', (fs.statSync(root + '/data/game.js').size / 1024 | 0) + ' KB');
