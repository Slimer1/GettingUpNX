// Opens the built game in Chromium at phone size, with helpers to step time faster than real time.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function open({ size = { width: 844, height: 390 }, save, native } = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.stack)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) errors.push(m.text()); });
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('furthest-field-save')) localStorage.setItem('furthest-field-save', s); }, save);
  if (native) await page.addInitScript(() => { window.Native = { load: () => sessionStorage.getItem('app'), save: (t) => sessionStorage.setItem('app', t) }; });
  await page.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname);
  await page.waitForFunction(() => window.G?.place);
  await page.evaluate(() => { G.fixedQuality = true; });
  const run = (sec, inp = {}) => page.evaluate(([sec, inp]) => { for (let t = 0; t < sec; t += 1 / 30) { window.__in = inp; G.advance(1 / 30); } window.__in = null; }, [sec, inp]);
  return { browser, page, errors, run };
}
