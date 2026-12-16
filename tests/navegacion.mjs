/**
 * AETHER · los botones que llevan de una página a otra.
 *
 * Antes se llamaba `globo-boton.mjs` y solo cubría GLOBE. Lo cubre todo
 * porque los tres fallos que hemos tenido aquí eran el mismo fallo repartido:
 *
 *   1. `openAetherGlobe()` llamaba a `syncAetherGlobeBridge()` sin proteger.
 *      Si lanzaba, `window.open` no llegaba a ejecutarse.
 *   2. Los tres botones usaban `window.open(..., 'noopener')`, que devuelve
 *      `null` SIEMPRE: era imposible detectar una emergente bloqueada, y
 *      cuando el navegador la bloqueaba no ocurría nada ni se decía nada.
 *   3. GLOBE abría `aether-globe-v3.html?ctx=<marca>`. Con el service worker
 *      ya controlando, Workbox no encontraba esa URL en su precache, la
 *      navegación caía al respaldo y el respaldo servía `index.html`: en un
 *      iPhone, pulsar GLOBE llevaba a la portada.
 *
 * El tercero solo se ve en la SEGUNDA visita, con el worker controlando. Por
 * eso aquí todo se prueba dos veces, y en los dos motores: WebKit es el de
 * iPhone, que es donde apareció.
 *
 * Uso:
 *   node tests/navegacion.mjs --base http://localhost:8080/OkrtSystemLabs
 */
import { chromium, webkit, devices } from 'playwright';
import { readFileSync } from 'node:fs';
import { relojCine, usgsAlDia } from './reloj-cine.mjs';

const argOf = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const BASE = argOf('base', 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

let fallos = 0;
const ok = (m) => console.log(`   OK    ${m}`);
const mal = (m) => { fallos++; console.log(`   FALLO ${m}`); };

/** Las páginas que publica el sitio, con un trozo de su <title>. */
const PAGINAS = [
  ['index.html', 'Global Intelligence System'],
  ['aether-globe-v3.html', 'Global Intelligence Globe'],
  ['aether-signal.html', 'AETHER SIGNAL'],
  ['aether-vector.html', 'AETHER VECTOR'],
  ['metodologia.html', 'Metodología'],
];

/**
 * Deja la página con el service worker YA controlando.
 *
 * Se espera a `serviceWorker.ready` y luego al controlador, en vez de dormir
 * un rato fijo: contra GitHub Pages la instalación tarda bastante más que
 * contra localhost, y una espera a ojo daba falsos fallos.
 */
async function conWorkerControlando(page) {
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load', timeout: 90000 });
  // La registra `pwa-register.js` en el evento `load`.
  await page.evaluate(() => navigator.serviceWorker.ready).catch(() => {});
  await esperar(1500);
  await page.reload({ waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null,
    { timeout: 30000 }).catch(() => {});
  await esperar(2500);
  return page.evaluate(() => !!navigator.serviceWorker.controller);
}

/** Entra al panel desde la portada. */
async function entrarAlPanel(page) {
  await page.evaluate(() => document.querySelector('.nav-cta[data-launch-aether]')?.click());
  await esperar(2500);
}

/**
 * Cada página se sirve a sí misma, con y sin parámetros.
 *
 * El `?ctx=` no era el problema de fondo: el problema era que CUALQUIER
 * parámetro rompía la correspondencia con el precache. Se comprueban los tres
 * que el sitio usa de verdad —`ctx`, y `source`/`icon` del manifiesto— porque
 * el `start_url` de la app instalada lleva los dos últimos.
 */
async function paginasConParametros(page, etiqueta) {
  for (const [pagina, trozo] of PAGINAS) {
    for (const query of ['', '?ctx=' + Date.now(), '?source=pwa&icon=okrtv2']) {
      /* NAVEGANDO, no con `fetch`. Es la diferencia que ocultó el fallo
         durante una versión entera: `NavigationRoute` solo mira peticiones
         con `mode: 'navigate'`, así que un `fetch` de la misma URL devolvía
         la página correcta mientras la navegación servía la portada. */
      await page.goto(`${BASE}/${pagina}${query}`, { waitUntil: 'load', timeout: 60000 });
      await esperar(1200);
      const titulo = await page.title();
      if (titulo.includes(trozo)) continue;
      mal(`${etiqueta}: navegar a ${pagina}${query} muestra «${titulo}» (esperaba «${trozo}»)`);
      return;
    }
  }
  ok(`${etiqueta}: las ${PAGINAS.length} páginas se sirven a sí mismas navegando, con y sin parámetros`);
}

/**
 * La tarjeta de acceso al globo: existe, dice lo que debe y no desborda.
 *
 * Sustituyó al mapa coroplético de D3, que llevaba vacío desde que el panel
 * pasó a módulos ES. Las cifras salen de data/latest.json, igual que el
 * ranking, así que si se separan es que algo dejó de leer la misma fuente.
 */
async function tarjetaDelGlobo(page, etiqueta) {
  const t = await page.evaluate(() => {
    const el = document.querySelector('.globo-tarjeta');
    if (!el) return null;
    const caja = el.getBoundingClientRect();
    const n = [...el.querySelectorAll('.gt-n')].map((x) => x.textContent.trim());
    return {
      tag: el.tagName,
      href: el.getAttribute('href'),
      accion: el.getAttribute('data-action'),
      aria: el.getAttribute('aria-label') || '',
      titulo: (el.querySelector('.gt-titulo') || {}).textContent || '',
      boton: ((el.querySelector('.gt-boton') || {}).textContent || '').trim(),
      niveles: n,
      fecha: (document.getElementById('gt-fecha') || {}).textContent || '',
      ancho: Math.round(caja.width),
      desborda: document.documentElement.scrollWidth > window.innerWidth + 1,
      imagen: !!el.querySelector('img.gt-fondo'),
    };
  });

  if (!t) { mal(`${etiqueta}: no existe la tarjeta del globo`); return; }
  if (!/GLOBO DE RIESGO 3D/.test(t.titulo)) mal(`${etiqueta}: título «${t.titulo}»`);
  else if (t.accion !== 'open-globe') mal(`${etiqueta}: data-action «${t.accion}»`);
  else if (t.tag !== 'A' || !t.href) mal(`${etiqueta}: no es un enlace (${t.tag})`);
  else if (!t.aria) mal(`${etiqueta}: sin aria-label`);
  else if (!t.imagen) mal(`${etiqueta}: sin la captura de fondo`);
  else if (!/ABRIR GLOBE 3D/.test(t.boton)) mal(`${etiqueta}: botón «${t.boton}»`);
  else if (t.niveles.length !== 4 || t.niveles.some((x) => !/^\d+$/.test(x))) {
    mal(`${etiqueta}: el reparto por niveles no llegó (${t.niveles.join('/')})`);
  } else if (!/\d{4}/.test(t.fecha)) {
    mal(`${etiqueta}: sin fecha de los datos («${t.fecha}»)`);
  } else if (t.desborda) {
    mal(`${etiqueta}: la página desborda a lo ancho con la tarjeta`);
  } else {
    ok(`${etiqueta}: la tarjeta dice ${t.niveles.join('/')} y ${t.fecha.replace('DATOS: ', '')}`);
  }

  /* Con el teclado. Es un <a href>, asi que basta con que pueda recibir el
     foco: Enter sobre un enlace enfocado lo activa de forma nativa. */
  const conTeclado = await page.evaluate(() => {
    const el = document.querySelector('.globo-tarjeta');
    if (!el) return { ok: false, motivo: 'no existe' };
    el.focus();
    return { ok: document.activeElement === el, motivo: (document.activeElement || {}).tagName };
  });
  if (!conTeclado.ok) mal(`${etiqueta}: la tarjeta no recibe el foco (${conTeclado.motivo})`);
  else ok(`${etiqueta}: la tarjeta recibe el foco del teclado`);
}

/** Pulsa un botón del panel y dice a dónde se llega. */
async function pulsar(ctx, page, accion) {
  const antes = ctx.pages().length;
  const urlAntes = page.url();
  const boton = await page.$(`[data-action="${accion}"]`);
  if (!boton) return { error: 'no existe el botón' };
  await boton.click().catch(() => {});
  await esperar(6500);
  const pags = ctx.pages();
  const nueva = pags.length > antes ? pags[pags.length - 1] : null;
  const destino = nueva || (page.url() !== urlAntes ? page : null);
  if (!destino) return { error: 'no abre nada' };
  await destino.waitForLoadState('load').catch(() => {});
  await esperar(2500);
  return { nueva: !!nueva, url: destino.url(), titulo: await destino.title(), pagina: destino };
}

const BOTONES = [
  ['open-globe', 'aether-globe-v3.html', 'Global Intelligence Globe'],
  ['open-signal', 'aether-signal.html', 'AETHER SIGNAL'],
  ['open-vector', 'aether-vector.html', 'AETHER VECTOR'],
];

/** Escritorio: pestaña nueva, sin botón de volver. */
async function enEscritorio(motor, nombre) {
  const b = await motor.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const controlando = await conWorkerControlando(page);
  console.log(`\n--- ${nombre} · escritorio · service worker ${controlando ? 'CONTROLANDO' : 'sin controlar'} ---`);
  if (!controlando) mal(`${nombre}: el service worker no llegó a controlar la página`);
  await paginasConParametros(page, nombre);
  // Las comprobaciones anteriores han navegado; se vuelve al panel.
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load', timeout: 60000 });
  await esperar(3500);
  await entrarAlPanel(page);
  await tarjetaDelGlobo(page, `${nombre} · escritorio`);

  for (const [accion, archivo, trozo] of BOTONES) {
    const r = await pulsar(ctx, page, accion);
    if (r.error) { mal(`${nombre} · ${accion}: ${r.error}`); continue; }
    if (!r.titulo.includes(trozo)) {
      mal(`${nombre} · ${accion}: lleva a «${r.titulo}» · ${r.url.replace(BASE, '')}`);
    } else if (!r.nueva) {
      mal(`${nombre} · ${accion}: en escritorio debería abrir una pestaña nueva`);
    } else if (r.url.includes('?')) {
      mal(`${nombre} · ${accion}: la URL lleva parámetros (${r.url.replace(BASE, '')})`);
    } else {
      const volver = await r.pagina.$('#aether-volver');
      if (volver) mal(`${nombre} · ${accion}: botón de volver en escritorio, donde sobra`);
      else ok(`${nombre} · ${accion}: pestaña nueva con ${archivo}, sin parámetros`);
    }
    if (r.pagina && r.nueva) await r.pagina.close();
  }
  await b.close();
}

/** Móvil: misma ventana, con botón de volver que lleva al PANEL. */
async function enMovil(motor, nombre) {
  const b = await motor.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const controlando = await conWorkerControlando(page);
  console.log(`\n--- ${nombre} · iPhone · service worker ${controlando ? 'CONTROLANDO' : 'sin controlar'} ---`);
  if (!controlando) mal(`${nombre} iPhone: el service worker no llegó a controlar la página`);
  await entrarAlPanel(page);
  await tarjetaDelGlobo(page, `${nombre} iPhone`);

  for (const [accion, , trozo] of BOTONES) {
    const r = await pulsar(ctx, page, accion);
    if (r.error) { mal(`${nombre} iPhone · ${accion}: ${r.error}`); continue; }
    if (!r.titulo.includes(trozo)) {
      mal(`${nombre} iPhone · ${accion}: lleva a «${r.titulo}» · ${r.url.replace(BASE, '')}`);
      continue;
    }
    if (r.nueva) {
      mal(`${nombre} iPhone · ${accion}: abre pestaña nueva, que en un teléfono no se ve`);
      await r.pagina.close();
      continue;
    }
    const volver = await page.$('#aether-volver');
    if (!volver) { mal(`${nombre} iPhone · ${accion}: sin botón para volver al panel`); continue; }
    await volver.click();
    await esperar(4000);
    /* Tiene que volver AL PANEL, no a la portada: `launchAether()` no deja
       entrada en el historial, así que volver aterrizaba en la animación de
       entrada y había que pulsar otra vez. */
    const enPanel = await page.evaluate(() => {
      const landing = document.getElementById('page-landing');
      const app = document.getElementById('page-aether');
      const oculto = !landing || landing.classList.contains('hidden') || landing.style.display === 'none';
      return oculto && !!app && app.classList.contains('active');
    });
    if (enPanel) ok(`${nombre} iPhone · ${accion}: misma ventana, y «volver» deja el panel abierto`);
    else mal(`${nombre} iPhone · ${accion}: «volver» aterriza en la portada, no en el panel`);
    await esperar(1200);
  }
  await b.close();
}

/** Los fallos inyectados: el botón tiene que abrir el globo igual. */
async function pesePorMedio(motor, nombre, roto, esperaPestana) {
  const b = await motor.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  if (roto) await ctx.addInitScript(roto);
  await page.goto(`${BASE}/index.html`, { waitUntil: 'load', timeout: 60000 });
  await esperar(2500);
  await entrarAlPanel(page);
  const r = await pulsar(ctx, page, 'open-globe');
  if (r.error) mal(`${nombre}: ${r.error}`);
  else if (!/Globe/i.test(r.titulo)) mal(`${nombre}: lleva a «${r.titulo}»`);
  else if (esperaPestana && !r.nueva) mal(`${nombre}: debería abrir pestaña nueva`);
  else if (!esperaPestana && r.nueva) mal(`${nombre}: con la emergente bloqueada no puede abrir pestaña`);
  else ok(`${nombre}: el globo se abre ${r.nueva ? 'en una pestaña nueva' : 'en la misma ventana'}`);
  await b.close();
}

/**
 * Selector de contenido de CINE: abrir el desplegable no corta CINE, elegir
 * SISMOS hace que el plano siguiente sea un sismo; teclado, foco y ?cine=.
 * USGS sale de la fixture para no depender de la red.
 */
async function selectorCine() {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const usgs = usgsAlDia();
  await relojCine(ctx);
  await ctx.route(/earthquake\.usgs\.gov/i, (r) => r.fulfill({ status: 200, contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' }, body: usgs }));
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  try {
    await page.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__
      && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => c.grupo === 'sismo'), null, { timeout: 60000 });
    const roles = await page.evaluate(() => {
      const f = document.getElementById('btn-cine-menu');
      const items = [...document.querySelectorAll('#cine-menu [role="menuitemcheckbox"]')];
      return { haspopup: f && f.getAttribute('aria-haspopup'), menu: document.getElementById('cine-menu')?.getAttribute('role'),
        n: items.length, todo: items[0] && items[0].getAttribute('aria-checked') };
    });
    if (roles.haspopup === 'menu' && roles.menu === 'menu' && roles.n === 9 && roles.todo === 'true') ok('CINE · selector: botón partido, menú con 9 casillas y TODO marcado');
    else mal('CINE · selector: roles o casillas inesperados ' + JSON.stringify(roles));

    await page.evaluate(() => window.__AETHER_CINE__.entrar());
    await page.waitForFunction(() => window.__AETHER_GLOBE_DIAG__.cine.plano, null, { timeout: 20000 });
    await page.click('#btn-cine-menu');
    await page.click('#cine-menu [data-clave="sismo"]');
    // La cuenta, después de elegir: con la máquina cargada, el plano natural
    // pudo cambiar entre medias con la selección de antes.
    const primero = await page.evaluate(() => window.__AETHER_GLOBE_DIAG__.cine.historial.length);
    const tras = await page.evaluate(() => ({ cine: window.__AETHER_CINE__.enCine(),
      sel: window.__AETHER_GLOBE_DIAG__.cine.seleccion,
      todo: document.querySelector('#cine-menu [data-clave="todo"]').getAttribute('aria-checked') }));
    if (tras.cine && JSON.stringify(tras.sel) === '["sismo"]' && tras.todo === 'false') ok('CINE · abrir el desplegable y elegir SISMOS no corta CINE y desmarca TODO');
    else mal('CINE · tras elegir SISMOS: ' + JSON.stringify(tras));
    // El plano siguiente (6–9 s), sin forzarlo.
    await page.waitForFunction((n) => window.__AETHER_GLOBE_DIAG__.cine.historial.length > n, primero, { timeout: 15000 });
    // El sorteo elige al despegar; el plano pasa a ser el nuevo cuando el
    // panel de incidencia ya se ha plegado (0,6 s después).
    await page.waitForFunction(() => { const d = window.__AETHER_GLOBE_DIAG__.cine; return d.plano && d.plano.id === d.historial.at(-1); }, null, { timeout: 5000 });
    const sig = await page.evaluate(() => window.__AETHER_GLOBE_DIAG__.cine.plano);
    if (sig && sig.grupo === 'sismo') ok(`CINE · el plano siguiente es un sismo (${sig.id})`);
    else mal('CINE · el plano siguiente no es un sismo: ' + JSON.stringify(sig));

    // Teclado: Esc cierra y devuelve el foco a la flecha; flechas y espacio.
    await page.keyboard.press('Escape');
    const foco = await page.evaluate(() => ({ abierto: !document.getElementById('cine-menu').hidden, id: document.activeElement && document.activeElement.id, cine: window.__AETHER_CINE__.enCine() }));
    if (!foco.abierto && foco.id === 'btn-cine-menu' && foco.cine) ok('CINE · Esc cierra el desplegable, el foco vuelve al botón y CINE sigue');
    else mal('CINE · Esc: ' + JSON.stringify(foco));
    await page.evaluate(() => window.__AETHER_CINE__.salir());
    await page.focus('#btn-cine-menu');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space'); // TODO: vuelve a TODO
    const teclado = await page.evaluate(() => ({ sel: window.__AETHER_GLOBE_DIAG__.cine.seleccion, foco: document.activeElement && document.activeElement.dataset.clave }));
    if (teclado.sel === null && teclado.foco === 'todo') ok('CINE · con el teclado: flecha abajo abre en TODO y espacio la marca');
    else mal('CINE · teclado: ' + JSON.stringify(teclado));
    await page.keyboard.press('Escape');

    // ?cine= manda sobre lo guardado.
    await page.evaluate(() => localStorage.setItem('aether.globo.cine.seleccion', '["pais"]'));
    await page.goto(`${BASE}/aether-globe-v3.html?cine=sismos,incendios`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.cine, null, { timeout: 60000 });
    const url = await page.evaluate(() => window.__AETHER_GLOBE_DIAG__.cine.seleccion);
    if (JSON.stringify(url) === '["sismo","incendio"]') ok('CINE · ?cine=sismos,incendios fija la selección por encima de lo guardado');
    else mal('CINE · ?cine=: ' + JSON.stringify(url));
    if (errores.length) mal('CINE · errores en la página: ' + errores.join(' | '));
  } catch (e) {
    mal('CINE · selector: ' + e.message.split('\n')[0]);
  } finally {
    await b.close();
  }
}

(async () => {
  console.log('\n===== NAVEGACIÓN ENTRE PÁGINAS =====');
  console.log(`base: ${BASE}`);

  for (const [motor, nombre] of [[chromium, 'Chromium'], [webkit, 'WebKit']]) {
    await enEscritorio(motor, nombre);
    await enMovil(motor, nombre);
  }

  console.log('\n--- con un fallo por medio (Chromium) ---');
  await pesePorMedio(chromium, 'syncAetherGlobeBridge lanza', () => {
    Object.defineProperty(window, 'syncAetherGlobeBridge', {
      configurable: true,
      get() { return function () { throw new TypeError('simulado: el puente falla'); }; },
      set() {},
    });
  }, true);
  await pesePorMedio(chromium, 'computeRegionProfile lanza', () => {
    Object.defineProperty(window, 'computeRegionProfile', {
      configurable: true,
      get() { return function () { throw new TypeError('simulado: perfil roto'); }; },
      set() {},
    });
  }, true);
  await pesePorMedio(chromium, 'localStorage bloqueado', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('simulado: almacenamiento bloqueado', 'SecurityError'); },
    });
  }, true);
  await pesePorMedio(chromium, 'ventana emergente bloqueada', () => {
    window.open = function () { return null; };
  }, false);

  console.log('\n--- selector de contenido de CINE (Chromium) ---');
  await selectorCine();

  console.log(`\n===== ${fallos === 0 ? 'SIN FALLOS' : fallos + ' FALLOS'} =====`);
  process.exit(fallos === 0 ? 0 : 1);
})();
