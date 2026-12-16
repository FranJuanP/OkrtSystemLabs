/**
 * AETHER · paneles del globo sin solapes.
 *
 * En las resoluciones de portátil (y en ventanas estrechas, ver más abajo)
 * compara los rectángulos de todos los paneles visibles: ningún par se
 * interseca, con la leyenda plegada y abierta. La leyenda arranca plegada y
 * el globo queda libre en al menos el 50 % del ancho de la fila central.
 *
 * Uso: node tests/paneles.mjs --base http://localhost:8080/OkrtSystemLabs
 */
import { chromium } from 'playwright';
import { relojCine } from './reloj-cine.mjs';
import { capturaSiFalla } from './captura-fallo.mjs';

/**
 * Entra en CINE y espera a que lo esté de verdad: si no hay reserva,
 * entrar() no hace nada, y antes la prueba lo leía como «paneles a la vista».
 */
async function entrarEnCine(p) {
  await p.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.cine.reserva.length > 0, null, { timeout: 60000 });
  await p.evaluate(() => window.__AETHER_CINE__.entrar());
  await p.waitForFunction(() => window.__AETHER_CINE__.enCine() && document.body.classList.contains('modo-cine'), null, { timeout: 10000 });
}

const argOf = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = argOf('base', 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
let fallos = 0;
const ok = (m) => console.log(`   OK    ${m}`);
const mal = (m) => { fallos++; console.log(`   FALLO ${m}`); };

export const PANELES = ['#hdr > div:first-child', '#hdr .hdr-r', '#stats', '#leg', '#leg-eventos', '#hint', '#arc-controls',
  '#desktop-hotspots', '#globe-hotspots', '#capas-vivas', '#hoja-movil', '#aether-volver'];

/** Rectángulos visibles, pares que se cortan y ancho libre en la fila central. */
export function medir(SEL) {
  const vis = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false;
    }
    const q = el.getBoundingClientRect();
    return q.width > 1 && q.height > 1 && q.bottom > 0 && q.right > 0 && q.top < innerHeight && q.left < innerWidth;
  };
  const cajas = SEL.map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && vis(e))
    .map(([s, e]) => { const q = e.getBoundingClientRect(); return { s, x: q.left, y: q.top, r: q.right, b: q.bottom, e }; });
  const solapes = [];
  for (let i = 0; i < cajas.length; i++) {
    for (let j = i + 1; j < cajas.length; j++) {
      const a = cajas[i], c = cajas[j];
      if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
      const ix = Math.min(a.r, c.r) - Math.max(a.x, c.x), iy = Math.min(a.b, c.b) - Math.max(a.y, c.y);
      if (ix > 0.5 && iy > 0.5) solapes.push(`${a.s} × ${c.s} (${Math.round(ix)}×${Math.round(iy)})`);
    }
  }
  const yc = innerHeight / 2;
  const tapado = cajas.filter((c) => c.y <= yc && c.b >= yc).map((c) => [Math.max(0, c.x), Math.min(innerWidth, c.r)]).sort((a, b) => a[0] - b[0]);
  let libre = 0, x = 0;
  for (const [a, b] of tapado) { if (a > x) libre = Math.max(libre, a - x); x = Math.max(x, b); }
  libre = Math.max(libre, innerWidth - x);
  return { solapes, libre: libre / innerWidth, n: cajas.length };
}

const PORTATIL = [[1366, 768], [1280, 720], [1440, 900], [1536, 864]];
/** Pantalla estrecha: teléfonos (con el botón «← PANEL») y ventanas de 700 y 500 px. */
const ESTRECHAS = [[390, 844, true], [515, 987, true], [700, 800, false], [500, 800, false]];

async function estrecha(b, w, h, movil) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...(movil ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  await relojCine(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
  const n = `${w}×${h}${movil ? ' móvil' : ''}`;
  const antes = fallos;
  try {
    await p.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
    await p.waitForFunction(() => document.getElementById('hoja-movil') && document.querySelector('#hoja-movil #stats'), null, { timeout: 60000 });
    await p.waitForTimeout(1500);
    const e = await p.evaluate(() => {
      const hoja = document.getElementById('hoja-movil').getBoundingClientRect();
      const lienzo = document.getElementById('gl-canvas').getBoundingClientRect();
      const visible = Math.max(0, Math.min(lienzo.bottom, hoja.top) - Math.max(0, lienzo.top));
      return { plegada: document.getElementById('hoja-movil').classList.contains('plegada'), alto: visible / innerHeight,
        contadores: [...document.querySelectorAll('#hoja-asa #stats .sv')].map((x) => x.textContent.trim()).filter(Boolean).length,
        leyendaPlegada: !document.getElementById('leg-eventos') || !document.getElementById('leg-eventos').open };
    });
    if (e.plegada && e.contadores === 4) ok(`${n}: la hoja arranca plegada, con el asa y los 4 contadores`);
    else mal(`${n}: hoja ${e.plegada ? 'plegada' : 'abierta'} con ${e.contadores} contadores`);
    if (e.alto >= 0.6) ok(`${n}: el globo ocupa el ${Math.round(e.alto * 100)} % de la altura con la hoja plegada`);
    else mal(`${n}: el globo solo ocupa el ${Math.round(e.alto * 100)} % de la altura`);
    if (e.leyendaPlegada) ok(`${n}: la leyenda arranca plegada`); else mal(`${n}: la leyenda arranca abierta`);
    const m = await p.evaluate(medir, PANELES);
    if (m.solapes.length) mal(`${n} (hoja plegada): paneles que se cortan: ${m.solapes.join(' | ')}`);
    else ok(`${n} (hoja plegada): ${m.n} paneles, ningún par se corta`);
    // Abierta, en cada pestaña: nada de lo de dentro se corta con lo de fuera ni entre sí.
    await p.click('#hoja-asa');
    for (const id of ['filtros', 'hotspots', 'eventos', 'leyenda']) {
      await p.click('#hoja-t-' + id);
      await p.waitForTimeout(200);
      const r = await p.evaluate((SEL) => {
        const panel = document.querySelector('#hoja-movil .hoja-panel:not([hidden])');
        const hijos = [...panel.querySelectorAll(':scope > *, :scope .arc-fbtn, :scope .cv-btn, :scope .dh-item, :scope .gh-item')]
          .filter((x) => x.offsetParent).map((x) => ({ x, q: x.getBoundingClientRect() }));
        const cortes = [];
        for (let i = 0; i < hijos.length; i++) for (let j = i + 1; j < hijos.length; j++) {
          const a = hijos[i], c = hijos[j];
          if (a.x.contains(c.x) || c.x.contains(a.x)) continue;
          const ix = Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left), iy = Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top);
          if (ix > 0.5 && iy > 0.5) cortes.push((a.x.id || a.x.className) + ' × ' + (c.x.id || c.x.className));
        }
        const fuera = SEL.filter((s) => { const el = document.querySelector(s); return el && !document.getElementById('hoja-movil').contains(el) && el.offsetParent; })
          .filter((s) => { const a = document.querySelector(s).getBoundingClientRect(), h = document.getElementById('hoja-movil').getBoundingClientRect();
            return Math.min(a.bottom, h.bottom) - Math.max(a.top, h.top) > 0.5 && Math.min(a.right, h.right) - Math.max(a.left, h.left) > 0.5; });
        const tactiles = [...document.querySelectorAll('#hoja-movil button, #hoja-movil summary, #hoja-movil [role="button"]')]
          .filter((x) => x.offsetParent).filter((x) => { const q = x.getBoundingClientRect(); return q.height < 44 || q.width < 44; })
          .map((x) => x.id || x.className || x.tagName);
        return { cortes, fuera, tactiles };
      }, PANELES);
      if (r.cortes.length || r.fuera.length) mal(`${n} · ${id}: se cortan ${[...r.cortes, ...r.fuera.map((f) => 'hoja × ' + f)].join(' | ')}`);
      else ok(`${n} · ${id}: sin solapes dentro ni fuera de la hoja`);
      if (r.tactiles.length) mal(`${n} · ${id}: áreas táctiles de menos de 44 px: ${r.tactiles.join(', ')}`);
      else ok(`${n} · ${id}: áreas táctiles de 44 px o más`);
    }
    await p.click('#hoja-asa');
    // En CINE la hoja se oculta con el resto del HUD.
    await entrarEnCine(p);
    // Por estado: hasta que acabe el fundido (0,6 s; en CI puede tardar más).
    await p.waitForFunction(() => +getComputedStyle(document.getElementById('hoja-movil')).opacity < 0.05, null, { timeout: 10000 }).catch(() => {});
    const o = await p.evaluate(() => +getComputedStyle(document.getElementById('hoja-movil')).opacity);
    if (o < 0.05) ok(`${n}: en CINE la hoja se oculta`); else mal(`${n}: en CINE la hoja sigue a la vista (${o})`);
  } catch (err) {
    mal(`${n}: ${err.message.split('\n')[0]}`);
  } finally {
    await capturaSiFalla(p, `paneles-${w}x${h}${movil ? '-movil' : ''}`, antes, fallos);
    await ctx.close();
  }
}

async function enTamano(b, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await relojCine(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
  const antes = fallos;
  try {
    await p.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
    await p.waitForFunction(() => document.getElementById('leg-eventos') && document.querySelector('#desktopHotspotsList > *'), null, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const plegada = await p.evaluate(() => { const l = document.getElementById('leg-eventos'); return l ? !l.open : null; });
    if (plegada === true) ok(`${w}×${h}: la leyenda arranca plegada`);
    else mal(`${w}×${h}: la leyenda no arranca plegada (${plegada})`);
    for (const abierta of [false, true]) {
      if (abierta) await p.evaluate(() => { document.getElementById('leg-eventos').open = true; });
      await p.waitForTimeout(300);
      const m = await p.evaluate(medir, PANELES);
      const como = abierta ? 'leyenda abierta' : 'leyenda plegada';
      if (m.solapes.length) mal(`${w}×${h} (${como}): paneles que se cortan: ${m.solapes.join(' | ')}`);
      else ok(`${w}×${h} (${como}): ${m.n} paneles, ningún par se corta`);
      if (m.libre >= 0.5) ok(`${w}×${h} (${como}): globo libre en el ${Math.round(m.libre * 100)} % del ancho`);
      else mal(`${w}×${h} (${como}): globo libre solo en el ${Math.round(m.libre * 100)} % del ancho`);
    }
    // En CINE no queda ningún panel.
    await entrarEnCine(p);
    // El logotipo pequeño sí se ve; del bloque de capas, ni su título ni el selector de CINE.
    const EN_CINE = PANELES.filter((s) => s !== '#hdr > div:first-child' && s !== '#capas-vivas')
      .concat(['#hdr .brand-sub', '#capas-vivas .arc-ctrl-label', '.cine-partido']);
    const aLaVista = (SEL) => SEL.filter((s) => { const e = document.querySelector(s); if (!e) return false;
      let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o > 0.05; });
    // Por estado: hasta que acabe el fundido de 0,6 s (en CI, con SwiftShader, tarda más).
    const ocultos = (SEL) => SEL.every((s) => { const e = document.querySelector(s); if (!e) return true;
      let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o <= 0.05; });
    await p.waitForFunction(ocultos, EN_CINE, { timeout: 10000, polling: 100 }).then(() => {}, () => {});
    const enCine = await p.evaluate(aLaVista, EN_CINE);
    if (!enCine.length) ok(`${w}×${h}: en CINE no se ve ningún panel`);
    else mal(`${w}×${h}: en CINE siguen a la vista ${enCine.join(', ')}`);
  } catch (e) {
    mal(`${w}×${h}: ${e.message.split('\n')[0]}`);
  } finally {
    await capturaSiFalla(p, `paneles-${w}x${h}`, antes, fallos);
    await ctx.close();
  }
}

(async () => {
  console.log('\n===== PANELES DEL GLOBO SIN SOLAPES =====');
  const b = await chromium.launch();
  for (const [w, h] of PORTATIL) await enTamano(b, w, h);
  for (const [w, h, movil] of ESTRECHAS) await estrecha(b, w, h, movil);
  await b.close();
  console.log(`\n===== ${fallos === 0 ? 'SIN FALLOS' : fallos + ' FALLOS'} =====`);
  process.exit(fallos === 0 ? 0 : 1);
})();
