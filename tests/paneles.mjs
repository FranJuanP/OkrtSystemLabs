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

const argOf = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const BASE = argOf('base', 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
let fallos = 0;
const ok = (m) => console.log(`   OK    ${m}`);
const mal = (m) => { fallos++; console.log(`   FALLO ${m}`); };

export const PANELES = ['#hdr > div:first-child', '#hdr .hdr-r', '#stats', '#leg', '#leg-eventos', '#hint', '#arc-controls',
  '#desktop-hotspots', '#globe-hotspots', '#capas-vivas', '#hoja-movil'];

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

async function enTamano(b, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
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
    await p.evaluate(() => window.__AETHER_CINE__ && window.__AETHER_CINE__.entrar());
    await p.waitForTimeout(1500);
    // El logotipo pequeño sí se ve; del bloque de capas, ni su título ni el selector de CINE.
    const EN_CINE = PANELES.filter((s) => s !== '#hdr > div:first-child' && s !== '#capas-vivas')
      .concat(['#hdr .brand-sub', '#capas-vivas .arc-ctrl-label', '.cine-partido']);
    const enCine = await p.evaluate((SEL) => SEL.filter((s) => { const e = document.querySelector(s); if (!e) return false;
      let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o > 0.05; }), EN_CINE);
    if (!enCine.length) ok(`${w}×${h}: en CINE no se ve ningún panel`);
    else mal(`${w}×${h}: en CINE siguen a la vista ${enCine.join(', ')}`);
  } catch (e) {
    mal(`${w}×${h}: ${e.message.split('\n')[0]}`);
  } finally {
    await ctx.close();
  }
}

(async () => {
  console.log('\n===== PANELES DEL GLOBO SIN SOLAPES =====');
  const b = await chromium.launch();
  for (const [w, h] of PORTATIL) await enTamano(b, w, h);
  await b.close();
  console.log(`\n===== ${fallos === 0 ? 'SIN FALLOS' : fallos + ' FALLOS'} =====`);
  process.exit(fallos === 0 ? 0 : 1);
})();
