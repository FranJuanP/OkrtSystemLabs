/**
 * Prueba de navegador del juego de Thiago y Olivia (Playwright).
 *
 *   node tests/thiago-y-olivia/e2e.mjs [--shots DIR] [--base URL] [--solo legado]
 *
 * Sirve public/ con un servidor estático propio (o usa --base para la web
 * publicada) y recorre, en tamaño iPad (1180x820) y Android (1280x800), en
 * horizontal y vertical: splash, inicio, los 6 mundos de siempre, cada mundo
 * nuevo con un reto completado (hook de prueba) y su pegatina en el álbum.
 * Después, con ?test=1, supera niveles reales de los mundos de siempre y
 * comprueba su pegatina (legado-e2e.mjs). Al final, sin conexión: recarga y comprueba que el juego arranca.
 * Falla si hay cualquier error de consola o de página.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = arg('--shots');
const SOLO = arg('--solo');
let BASE = arg('--base');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.mp3': 'audio/mpeg' };
let server;
if (!BASE) {
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  BASE = `http://localhost:${server.address().port}/thiago-y-olivia/`;
}

const SIZES = [['ipad-h', 1180, 820], ['ipad-v', 820, 1180], ['android-h', 1280, 800], ['android-v', 800, 1280]];
const fails = [];
const ok = (cond, msg) => { if (!cond) { fails.push(msg); console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };

const visible = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hide') && getComputedStyle(e).display !== 'none'; }, sel);

const jsClick = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
export { jsClick };
async function boot(page) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('okrtTap')?.style.opacity === '1', null, { timeout: 15000 });
  await page.click('#okrtSplash');
  await page.waitForFunction(() => !document.getElementById('okrtSplash'));
}
async function pickKid(page, kid) {
  if (!(await visible(page, '#scrTitle'))) await page.evaluate(() => document.getElementById('lvBack').click());
  await page.click(`.kid[data-kid="${kid}"]`);
  await page.waitForSelector('#scrLevels:not(.hide)');
}
async function card(page, n) {
  const cards = page.locator('#lvList .lv');
  await cards.nth(n).scrollIntoViewIfNeeded();
  await cards.nth(n).click();
  await page.waitForTimeout(400);
}

async function legacy(page) {
  await pickKid(page, 'thiago');
  ok((await page.locator('#lvList .lv').count()) >= 3, 'Thiago ve al menos 3 mundos');
  await card(page, 0); ok(await visible(page, '#arena'), 'Copa Thiago 3D abre');
  await jsClick(page, '#mBack'); await page.waitForSelector('#scrLevels:not(.hide)');
  await card(page, 1); ok(await visible(page, '#isles'), 'Universo del cubo abre');
  await jsClick(page, '#isleExit'); await page.waitForSelector('#scrLevels:not(.hide)');
  await card(page, 2); ok(await visible(page, '#tem'), 'Templo del dragón abre');
  await jsClick(page, '#leaveT'); await page.waitForSelector('#scrLevels:not(.hide)');
  await pickKid(page, 'olivia');
  for (let i = 0; i < 3; i++) {
    await card(page, i); ok(await visible(page, '#hud'), `Mundo ${i + 1} de Olivia abre`);
    await jsClick(page, '#pause'); await jsClick(page, '#pMenu'); await page.waitForSelector('#scrLevels:not(.hide)');
  }
}

// Mundos nuevos: cada módulo se da de alta aquí al añadirse (fase a fase).
export const NEW_WORLDS = [];
try { const m = await import('./mundos-e2e.mjs'); NEW_WORLDS.push(...m.default); } catch { /* aún no hay */ }

const browser = await chromium.launch();
for (const [name, w, h] of SIZES) {
  if (SOLO && SOLO !== 'legado' && !name.startsWith(SOLO)) continue;
  console.log(`\n== ${name} (${w}x${h})`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* nada */ } window.__TYO_TEST__ = true; });
  await boot(page);
  ok(await visible(page, '#scrTitle'), 'pantalla de inicio');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-inicio.png`) });
  await legacy(page);
  if (SOLO !== 'legado') for (const wld of NEW_WORLDS) await wld.run(page, { ok, pickKid, visible, shots: SHOTS, name });
  ok(errors.length === 0, 'sin errores de consola' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await ctx.close();
}

// Pegatinas de los mundos de siempre superando niveles reales (?test=1)
{
  const { legado } = await import('./legado-e2e.mjs');
  for (const size of SIZES) {
    if (SOLO ? (SOLO !== 'album' && !size[0].startsWith(SOLO)) : !['ipad-h', 'android-v'].includes(size[0])) continue;
    console.log(`\n== mundos de siempre con ?test=1 (${size[0]})`);
    await legado(browser, { base: BASE, ok, shots: SHOTS, size });
  }
}

// Sin conexión tras la primera carga (registro del SW a mano: en http://localhost
// el juego no lo registra porque exige https).
{
  console.log('\n== sin conexión');
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => (await caches.keys()).some(k => k.startsWith('thiago-olivia-')), null, { timeout: 30000 });
  const missing = await page.evaluate(async () => {
    const src = await (await fetch('sw.js')).text();
    const files = [...src.match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    const c = await caches.open((await caches.keys()).find(k => k.startsWith('thiago-olivia-')));
    const out = [];
    for (const f of files) if (!(await c.match(f, { ignoreSearch: true }))) out.push(f);
    return out;
  });
  ok(missing.length === 0, 'todo FILES en caché' + (missing.length ? ': ' + missing.join(', ') : ''));
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('okrtTap')?.style.opacity === '1', null, { timeout: 15000 });
  await page.click('#okrtSplash');
  await page.click('.kid[data-kid="thiago"]');
  await page.waitForSelector('#scrLevels:not(.hide)');
  const n = await page.locator('#lvList .lv').count();
  ok(n === 3 + NEW_WORLDS.filter(x => x.kid === 'thiago').length, `sin conexión: ${n} mundos de Thiago`);
  ok(errors.length === 0, 'sin conexión: sin errores de página');
  await ctx.close();
}

await browser.close();
server?.close();
console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTodo en verde');
process.exit(fails.length ? 1 : 0);
