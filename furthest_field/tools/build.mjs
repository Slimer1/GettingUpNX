// Joins the source, three.js and the fonts into one HTML file, and puts it in the Android app.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname, at = (p) => root + p;
const out = await build({ entryPoints: [at('src/main.js')], bundle: true, minify: true, write: false, format: 'iife', target: ['chrome80'], legalComments: 'inline' });
const font = (name, pkg, file, weight) => `@font-face{font-family:${name};font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(at(`node_modules/@fontsource/${pkg}/files/${file}.woff2`)).toString('base64')}) format("woff2")}`;
const css = font('Slab', 'alfa-slab-one', 'alfa-slab-one-latin-400-normal', 400) + font('Barlow', 'barlow-semi-condensed', 'barlow-semi-condensed-latin-500-normal', 500) + font('Barlow', 'barlow-semi-condensed', 'barlow-semi-condensed-latin-700-normal', 700);
const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = readFileSync(at('src/index.html'), 'utf8').replace('/*FONTS*/', () => css).replace('/*GAME*/', () => js);
for (const d of ['dist', 'android/app/src/main/assets']) { mkdirSync(at(d), { recursive: true }); writeFileSync(at(d + '/index.html'), html); }
console.log(`Built ${(html.length / 1024).toFixed(0)} KB`);
