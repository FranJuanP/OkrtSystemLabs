/**
 * e2e · encuadre de CINE en móvil, tableta y escritorio (cine-formato.js).
 *
 * En 390×844, 430×932, 820×1180, 1180×820 y 1440×900, con los datos de
 * fixture (reloj-cine.mjs):
 *   - vista normal: el planeta entero a la vista (con la hoja plegada en
 *     pantalla estrecha); en escritorio, z 2,9 como antes;
 *   - plano medio de CINE: el diámetro del planeta en pantalla entre el 80 %
 *     y el 110 % del lado corto (fuera del escritorio; en escritorio, el
 *     encuadre es el de antes, foto en fixtures/camara-escritorio-e2e.json);
 *   - el marcador del suceso y el panel de incidencia, dentro de la pantalla
 *     y sin taparse, y el panel sin invadir las franjas; en vertical, el
 *     suceso en el centro horizontal y al 40–45 % de la altura, con un
 *     ángulo de visión de 25° o menos (390×844 y 430×932), y el panel
 *     debajo, de 92 % de ancho como mucho, 6 líneas y 12 px o más; en el
 *     teléfono en horizontal, 5 líneas como mucho;
 *   - el rótulo no se corta (en vertical, 2 líneas como mucho) y su pie
 *     empieza por la antigüedad, entera.
 * Y el giro de 390×844 a 844×390 durante un plano: sin salir de CINE, sin
 * cambiar de plano y con la cámara pasando por posiciones intermedias.
 * Uso: node tests/cine-movil.mjs --base http://localhost:8080/OkrtSystemLabs
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { relojCine } from './reloj-cine.mjs';
import { capturaSiFalla } from './captura-fallo.mjs';
import { PUNTOS, vigilarZ, planoEn } from './lib/camara-cine.mjs';

const BASE = (process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
const FOTO = JSON.parse(readFileSync(new URL('./fixtures/camara-escritorio-e2e.json', import.meta.url), 'utf8'));
let fallos = 0;
const ok = (m) => console.log('   OK    ' + m);
const mal = (m) => { fallos++; console.log('   FALLO ' + m); };
const corta = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const RAD = Math.PI / 180;
const fovMenor = (vfov, a) => Math.min(vfov, 2 * Math.atan(Math.tan((vfov * RAD) / 2) * a) / RAD);
/** Diámetro del planeta en pantalla, en fracción del lado corto. */
const fraccion = (z, vfov, a) => Math.tan(Math.asin(1 / z)) / Math.tan((fovMenor(vfov, a) * RAD) / 2);
const pct = (x) => (x * 100).toFixed(0) + ' %';

async function abrirPagina(b, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1024 });
  await relojCine(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_INCIDENCIA__ && window.__AETHER_GLOBE_DIAG__
    && window.__AETHER_GLOBE_DIAG__.fotogramas > 5
    && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => String(c.id).startsWith('gdeltgeo')), null, { timeout: 90000 });
  return { ctx, p, errores };
}

/** Espera al panel abierto, escrito y visible, y lo mide todo. */
async function medirPlano(p) {
  await p.waitForFunction(() => window.__AETHER_INCIDENCIA__.estado.abierto, null, { timeout: 8000 });
  await p.waitForFunction(() => { const e = window.__AETHER_INCIDENCIA__.estado; const el = document.getElementById('cine-incidencia'); return e.abierto && e.escrito && +getComputedStyle(el).opacity > 0.9; }, null, { timeout: 15000 });
  await p.waitForTimeout(150);
  return p.evaluate(() => {
    const rect = (el) => { const q = el.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; };
    const el = document.getElementById('cine-incidencia');
    const capa = document.querySelector('#cine-rotulo .cr-capa:not(.sale)');
    const hijos = capa ? [...capa.children].filter((x) => getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0) : [];
    const filas = [...el.children].filter((x) => x.getBoundingClientRect().height > 0);
    const tamanos = [...el.querySelectorAll('*')].filter((x) => x.childNodes.length && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))
      .map((x) => parseFloat(getComputedStyle(x).fontSize));
    const plano = window.__AETHER_CINE__.plano;
    return {
      ancho: innerWidth, alto: innerHeight,
      z: window.__AETHER_GLOBE_DIAG__.camara.z, fov: plano.fov, encuadre: plano.encuadre, formato: plano.formato,
      franja: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cine-franja')) || 0,
      estado: window.__AETHER_INCIDENCIA__.estado,
      panel: rect(el), filas: filas.length, tamanos,
      rotulo: rect(document.getElementById('cine-rotulo')),
      rotuloHijos: hijos.map((x) => ({ ...rect(x), clase: x.className })),
      pie: (() => {
        const pie = capa && capa.querySelector('.cr-pie:not(.cr-ampliado)');
        const edad = pie && pie.querySelector('.cr-edad');
        return pie ? { texto: pie.textContent, rect: rect(pie), edad: edad ? rect(edad) : null } : null;
      })(),
    };
  });
}

/** Líneas distintas que ocupan unas cajas (por su franja vertical). */
function lineas(cajas) {
  const filas = [];
  for (const c of [...cajas].sort((a, b) => a.y - b.y)) {
    const f = filas.find((r) => c.y < r.y + r.h - 2 && r.y < c.y + c.h - 2);
    if (f) { f.y = Math.min(f.y, c.y); f.h = Math.max(f.y + f.h, c.y + c.h) - f.y; } else filas.push({ y: c.y, h: c.h });
  }
  return filas.length;
}

function comprobarPlano(n, m, { escritorio }) {
  const W = m.ancho, H = m.alto, vertical = W < H && !escritorio;
  const fr = fraccion(m.z, m.fov, W / H);
  const pr = m.panel;
  // Líneas del panel (cine-formato.js): 6 en vertical, 5 en el teléfono en horizontal.
  const maxFilas = escritorio ? Infinity : vertical ? 6 : Math.min(W, H) < 600 ? 5 : Infinity;
  // El rango del 80 al 110 % es de móvil y tableta; el escritorio, como estaba (foto de antes).
  if (!escritorio) {
    if (fr >= 0.8 && fr <= 1.1) ok(`${n}: diámetro del planeta ${pct(fr)} del lado corto (z ${m.z.toFixed(2)})`);
    else mal(`${n}: diámetro del planeta ${pct(fr)} del lado corto (z ${m.z.toFixed(2)})`);
    if (pr.y >= m.franja - 0.5 && pr.y + pr.h <= H - m.franja + 0.5) ok(`${n}: el panel no invade las franjas`);
    else mal(`${n}: el panel invade las franjas ${JSON.stringify({ pr, franja: m.franja })}`);
    if (Number.isFinite(maxFilas) && m.filas > maxFilas) mal(`${n}: panel de ${m.filas} líneas (máximo ${maxFilas})`);
    else if (Number.isFinite(maxFilas)) ok(`${n}: panel de ${m.filas} líneas (máximo ${maxFilas})`);
  }
  // Rótulo: la antigüedad delante, entera.
  const pie = m.pie;
  if (pie && /^(último suceso )?hace \d+ (min|h|días?) · /.test(pie.texto) && pie.edad && pie.edad.x + pie.edad.w <= Math.min(pie.rect.x + pie.rect.w, W) + 0.5)
    ok(`${n}: el pie empieza por la antigüedad, entera («${pie.texto.slice(0, 40)}…»)`);
  else mal(`${n}: pie del rótulo ${JSON.stringify(pie)}`);
  const mk = m.estado.marcador;
  const caja = mk ? { x: mk.x - 22, y: mk.y - 22, w: 44, h: 44 } : null;
  if (mk && mk.x >= 0 && mk.x <= W && mk.y >= m.franja && mk.y <= H - m.franja) ok(`${n}: marcador dentro del cuadro (${Math.round(mk.x)}, ${Math.round(mk.y)})`);
  else mal(`${n}: marcador fuera ${JSON.stringify(mk)}`);
  if (pr.x >= 0 && pr.x + pr.w <= W + 0.5 && pr.y >= 0 && pr.y + pr.h <= H + 0.5) ok(`${n}: panel dentro de la pantalla (${Math.round(pr.w)}×${Math.round(pr.h)} px, ${m.estado.lado})`);
  else mal(`${n}: panel fuera de la pantalla ${JSON.stringify(pr)}`);
  if (caja && !corta(pr, caja)) ok(`${n}: el panel no tapa el marcador`); else mal(`${n}: el panel tapa el marcador ${JSON.stringify({ mk, pr })}`);
  if (!corta(pr, m.rotulo)) ok(`${n}: el panel no se corta con el rótulo`); else mal(`${n}: el panel se corta con el rótulo`);
  // Rótulo: dentro de la pantalla y de su franja, sin desbordar.
  const ro = m.rotulo;
  const dentro = ro.x >= 0 && ro.x + ro.w <= W + 0.5 && ro.y >= 0 && ro.y + ro.h <= H + 0.5
    && m.rotuloHijos.every((c) => c.x >= ro.x - 0.5 && c.x + c.w <= ro.x + ro.w + 0.5 && c.y >= ro.y - 0.5 && c.y + c.h <= ro.y + ro.h + 0.5);
  if (dentro && m.rotuloHijos.length) ok(`${n}: el rótulo no se corta (franja de ${Math.round(m.franja)} px)`);
  else mal(`${n}: el rótulo se corta ${JSON.stringify({ ro, hijos: m.rotuloHijos })}`);
  if (!escritorio && (vertical || m.franja < 64)) {
    const nl = lineas(m.rotuloHijos);
    if (nl <= 2) ok(`${n}: rótulo en ${nl} líneas`); else mal(`${n}: rótulo en ${nl} líneas`);
  }
  if (vertical) {
    if (m.franja <= 0.08 * H + 0.5) ok(`${n}: franjas finas (${Math.round(m.franja)} px, ${pct(m.franja / H)})`); else mal(`${n}: franja de ${m.franja} px`);
    const centroX = mk && mk.x > W / 3 && mk.x < (2 * W) / 3;
    const altura = mk ? mk.y / H : NaN;
    if (centroX && altura >= 0.4 && altura <= 0.45) ok(`${n}: el suceso en el centro horizontal y al ${(altura * 100).toFixed(1)} % de la altura`);
    else mal(`${n}: el suceso fuera de sitio ${JSON.stringify({ mk, altura })}`);
    // Ángulo de visión: el de la normal del suceso con la línea hacia la cámara
    // (α en el centro del globo más β en la cámara), con su posición real.
    const focal = (H / 2) / Math.tan((m.fov * RAD) / 2);
    const d = Math.hypot(mk.x - W / 2, mk.y - H / 2), k = d / focal;
    const alfa = Math.asin(Math.min(1, (k * m.z) / Math.hypot(1, k))) - Math.atan(k);
    const vision = (alfa + Math.atan(k)) / RAD;
    if (W === 390 || W === 430) {
      if (vision <= 25) ok(`${n}: ángulo de visión del suceso ${vision.toFixed(1)}° (≤ 25°)`); else mal(`${n}: ángulo de visión ${vision.toFixed(1)}°`);
    } else console.log(`   INFO  ${n}: ángulo de visión ${vision.toFixed(1)}°`);
    if (pr.w <= 0.92 * W + 1) ok(`${n}: panel de ${pct(pr.w / W)} del ancho`); else mal(`${n}: panel de ${pct(pr.w / W)} del ancho`);
    if (m.estado.lado === 'debajo' && m.estado.modo === 'vertical') ok(`${n}: panel debajo del marcador`);
    else mal(`${n}: panel en ${m.estado.lado} (${m.estado.modo})`);
    if (m.filas <= 6 && m.tamanos.length && Math.min(...m.tamanos) >= 12) ok(`${n}: ${m.filas} líneas, tipografía de ${Math.min(...m.tamanos)} px o más`);
    else mal(`${n}: ${m.filas} líneas, tamaños ${JSON.stringify([...new Set(m.tamanos)])}`);
  }
}

const VISTAS = [[390, 844], [430, 932], [820, 1180], [1180, 820], [1440, 900]];

const b = await chromium.launch();
try {
  console.log('--- encuadre de CINE en móvil, tableta y escritorio (Chromium) ---');
  for (const [w, h] of VISTAS) {
    const clave = `${w}x${h}`;
    const foto = FOTO[clave];
    const escritorio = !!foto;
    const { ctx, p, errores } = await abrirPagina(b, w, h);
    const antes = fallos;
    // Vista normal.
    const vn = await p.evaluate(() => {
      const d = window.__AETHER_GLOBE_DIAG__;
      const hoja = document.getElementById('hoja-movil');
      const q = hoja && !hoja.hidden ? hoja.getBoundingClientRect() : null;
      return { z: d.camara.z, zInicial: d.zInicial, fov: d.camera.fov, hoja: q && q.height ? { top: q.top, plegada: hoja.classList.contains('plegada') } : null };
    });
    if (escritorio) {
      if (vn.z === foto.zInicial) ok(`${clave}: vista normal a z ${vn.z} (como antes)`); else mal(`${clave}: vista normal a z ${vn.z}, antes ${foto.zInicial}`);
    } else {
      const focal = (h / 2) / Math.tan((vn.fov * RAD) / 2);
      const r = focal * Math.tan(Math.asin(1 / vn.z));
      const suelo = vn.hoja ? vn.hoja.top : h;
      if (r <= w / 2 && h / 2 + r <= suelo && h / 2 - r >= 0) ok(`${clave}: vista normal con el planeta entero (z ${vn.z.toFixed(2)}, ${Math.round(2 * r)} px${vn.hoja ? `, hoja ${vn.hoja.plegada ? 'plegada' : 'abierta'} desde y ${Math.round(suelo)}` : ''})`);
      else mal(`${clave}: vista normal sin el planeta entero ${JSON.stringify({ z: vn.z, r, suelo })}`);
    }
    await vigilarZ(p);
    await p.evaluate(() => window.__AETHER_CINE__.entrar());
    if (escritorio) {
      const franja = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cine-franja')));
      if (franja === foto.franja) ok(`${clave}: franjas de ${franja} px, como antes`); else mal(`${clave}: franjas de ${franja} px, antes ${foto.franja}`);
      for (let i = 0; i < PUNTOS.length; i++) {
        const r = await planoEn(p, PUNTOS[i]);
        const e = r.encuadre, f = foto.planos[i].encuadre;
        const igual = e.z === f.z && Math.abs(e.lat - f.lat) < 1e-9 && Math.abs(e.lng - f.lng) < 1e-9 && e.objetivo.x === f.objetivo.x && e.objetivo.y === f.objetivo.y;
        if (igual) ok(`${clave}: plano en ${PUNTOS[i].titulo} con el encuadre de antes (z ${e.z})`); else mal(`${clave}: encuadre distinto en ${PUNTOS[i].titulo} ${JSON.stringify({ ahora: e, antes: f })}`);
        if (r.zMaxVuelo <= 4.5 + 1e-6) ok(`${clave}: pico del vuelo ${r.zMaxVuelo.toFixed(2)} (tope de siempre, 4,5)`); else mal(`${clave}: pico del vuelo ${r.zMaxVuelo}`);
      }
    }
    // Plano medio con panel: un suceso de GDELT y un sismo de la reserva.
    const ids = await p.evaluate(() => {
      const r = window.__AETHER_GLOBE_DIAG__.cine.reserva;
      return [r.find((c) => String(c.id).startsWith('gdeltgeo')), r.find((c) => c.grupo === 'sismo')].filter(Boolean).map((c) => c.id);
    });
    for (const id of ids) {
      await p.evaluate((i) => window.__AETHER_CINE__.siguiente(i), id);
      await p.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, id, { timeout: 60000 });
      const m = await medirPlano(p);
      comprobarPlano(`${clave} · ${id.slice(0, 22)}`, m, { escritorio });
    }
    if (!escritorio) {
      // Vuelo largo: en el pico, el plano general (f 0,6) con el planeta entero.
      const r = await planoEn(p, PUNTOS[1]);
      await planoEn(p, PUNTOS[2]);
      const pico = await p.evaluate(() => window.__zMax);
      const fr = fraccion(pico, 42, w / h);
      if (fr <= 0.75) ok(`${clave}: en el pico del vuelo el planeta entero (${pct(fr)} del lado corto, z ${pico.toFixed(2)})`);
      else mal(`${clave}: pico del vuelo con el planeta al ${pct(fr)} (z ${pico.toFixed(2)}; plano z ${r.z.toFixed(2)})`);
    }
    if (!errores.length) ok(`${clave}: sin errores de página`); else mal(`${clave}: errores de página: ${errores.join(' | ')}`);
    await capturaSiFalla(p, `cine-movil-${clave}`, antes, fallos);
    await ctx.close();
  }

  // Giro de 390×844 a 844×390 durante un plano.
  {
    const { ctx, p, errores } = await abrirPagina(b, 390, 844);
    const antes = fallos;
    await vigilarZ(p);
    await p.evaluate(() => window.__AETHER_CINE__.entrar());
    const id = await p.evaluate(() => window.__AETHER_GLOBE_DIAG__.cine.reserva.find((c) => String(c.id).startsWith('gdeltgeo')).id);
    await p.evaluate((i) => window.__AETHER_CINE__.siguiente(i), id);
    await p.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, id, { timeout: 60000 });
    await p.waitForFunction(() => window.__AETHER_INCIDENCIA__.estado.abierto, null, { timeout: 8000 });
    const z0 = await p.evaluate(() => window.__AETHER_GLOBE_DIAG__.camara.z);
    await p.evaluate(() => {
      window.__giro = { t0: performance.now(), rotulo: true, cine: true, ids: new Set() };
      const tic = () => {
        const g = window.__giro;
        if (!g) return;
        g.rotulo = g.rotulo && !!document.querySelector('#cine-rotulo.visible');
        g.cine = g.cine && window.__AETHER_CINE__.enCine();
        if (window.__AETHER_CINE__.plano) g.ids.add(window.__AETHER_CINE__.plano.id);
        requestAnimationFrame(tic);
      };
      requestAnimationFrame(tic);
    });
    const tGiro = await p.evaluate(() => performance.now());
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForFunction(() => !window.__AETHER_CINE__.plano.reencuadrando && window.__AETHER_CINE__.plano.encuadre, null, { timeout: 20000 });
    await p.waitForTimeout(300);
    const g = await p.evaluate(() => ({ rotulo: window.__giro.rotulo, cine: window.__giro.cine, ids: [...window.__giro.ids] }));
    const muestras = await p.evaluate((t) => window.__zMuestras.filter((s) => s.t >= t), tGiro);
    const z1 = muestras[muestras.length - 1].z;
    const lo = Math.min(z0, z1), hi = Math.max(z0, z1), margen = 0.05 * (hi - lo);
    const intermedias = muestras.filter((s) => s.z > lo + margen && s.z < hi - margen).length;
    const fuera = muestras.filter((s) => s.z < lo - 0.15 || s.z > hi + 0.15).length;
    // Sin salto: entre dos muestras, la cámara no avanza más de lo que deja
    // la cúbica del reencuadre (velocidad máxima 1,5 veces la media en 900 ms),
    // con margen; un corte haría el cambio entero de golpe. La muestra se toma
    // en un requestAnimationFrame propio, que puede leer la cámara del
    // fotograma anterior: el tiempo que cuenta es el de dos intervalos.
    const total = hi - lo;
    const saltos = [];
    for (let i = 1; i < muestras.length; i++) {
      const dt = muestras[i].t - muestras[Math.max(0, i - 2)].t, dz = Math.abs(muestras[i].z - muestras[i - 1].z);
      if (dz > total * Math.min(1, (1.5 * 1.4 * dt) / 900) + 0.03) saltos.push({ dt: Math.round(dt), dz: +dz.toFixed(2) });
    }
    const fr = fraccion(z1, 42, 844 / 390);
    if (g.cine && g.ids.length === 1 && g.ids[0] === id) ok(`giro 390×844 → 844×390: sigue en CINE y en el mismo plano`);
    else mal(`giro: ${JSON.stringify(g)}`);
    if (g.rotulo) ok('giro: el rótulo no desaparece en ningún fotograma'); else mal('giro: el rótulo desaparece');
    if (intermedias >= 1 && !fuera && !saltos.length) ok(`giro: la cámara pasa de z ${z0.toFixed(2)} a ${z1.toFixed(2)} sin salto (${intermedias} fotogramas intermedios de ${muestras.length})`);
    else mal(`giro: salto de cámara ${JSON.stringify({ z0, z1, intermedias, fuera, saltos, n: muestras.length })}`);
    if (fr >= 0.8 && fr <= 1.1) ok(`giro: plano en horizontal con el planeta al ${pct(fr)} del lado corto`); else mal(`giro: planeta al ${pct(fr)} tras girar`);
    const m = await medirPlano(p);
    comprobarPlano('giro · tras girar', m, { escritorio: false });
    if (!errores.length) ok('giro: sin errores de página'); else mal('giro: errores de página: ' + errores.join(' | '));
    await capturaSiFalla(p, 'cine-movil-giro', antes, fallos);
    await ctx.close();
  }
} catch (err) {
  mal(err.message.split('\n')[0]);
} finally {
  await b.close();
}
console.log(fallos ? `\n===== ${fallos} FALLOS =====` : '\n===== SIN FALLOS =====');
process.exit(fallos ? 1 : 0);
