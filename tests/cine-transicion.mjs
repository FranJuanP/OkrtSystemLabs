/**
 * e2e · transición entre planos de CINE: vuelo de cámara, sin fundido.
 *
 *   - Durante el vuelo la imagen no se oscurece: en un salto corto (el
 *     mínimo de 1.500 km), la luminancia media del fotograma no baja más de
 *     un 15 % respecto al plano anterior. En los vuelos largos la cámara
 *     sube (hasta 4,5 a las antípodas) y el espacio negro que entra en el
 *     encuadre baja la media del fotograma sin oscurecer nada: ahí se mide
 *     el disco del planeta, que no puede quedar más de un 15 % por debajo
 *     del más oscuro de los dos planos (un fundido a negro lo hundiría).
 *   - No hay velo negro; el vuelo se ve (estado «volando»), el rótulo cambia
 *     a mitad de camino en fundido cruzado y el plano se asienta al llegar.
 *   - prefers-reduced-motion: salto directo, sin vuelo.
 *
 * Sol fijo (diagnóstico) para que la luz no cambie entre fotogramas.
 * Uso: node tests/cine-transicion.mjs --base http://localhost:8080/OkrtSystemLabs
 */
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { relojCine } from './reloj-cine.mjs';
import { capturaSiFalla } from './captura-fallo.mjs';

const sharp = createRequire(import.meta.url)('sharp');
const BASE = (process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
let fallos = 0;
const ok = (m) => console.log('   OK    ' + m);
const mal = (m) => { fallos++; console.log('   FALLO ' + m); };
const info = (m) => console.log('   INFO  ' + m);

async function abrir(b, opciones = {}) {
  const ctx = await b.newContext({ viewport: { width: 800, height: 450 }, ...opciones });
  await relojCine(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
  await p.route(/^https?:\/\/(?!localhost)/i, (r) => r.abort('connectionrefused'));
  await p.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  // Con la reserva ya cargada: sin sucesos, entrar() no hace nada (carrera
  // con la descarga de los datos de fixture).
  await p.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.cine.reserva.length > 0, null, { timeout: 60000 });
  await p.evaluate(() => window.__AETHER_GLOBE_DIAG__.fijarSol(1.25));
  await marcarZ(p);
  return { ctx, p };
}

/*
 * La distancia de la cámara, dentro de la propia captura. Leerla con un
 * evaluate antes de la captura no sirve en pleno vuelo: entre la lectura y
 * el fotograma que se captura la cámara se mueve (medido en local: hasta
 * 33 px de radio, y 52 px con capturas lentas como las de CI), el círculo
 * medido deja de ser el del disco y la luminancia baja sin que
 * nada se oscurezca (solo el centro, el océano de las antípodas; o un
 * anillo de espacio negro). Así que un requestAnimationFrame de la prueba,
 * registrado con el bucle del globo ya en marcha (corre detrás de él en
 * cada fotograma, con la cámara de lo que se acaba de pintar), escribe z en
 * un cuadrado de 4×4 px de la esquina: z·1024 en rojo y verde. Cuelga de
 * <html>: en CINE, globe.css deja a opacidad 0 los demás hijos de <body>.
 */
const MARCA = 4;
const marcarZ = (p) => p.evaluate((lado) => {
  const m = document.createElement('div');
  m.style.cssText = `position:fixed;left:0;top:0;width:${lado}px;height:${lado}px;z-index:2147483647;pointer-events:none`;
  document.documentElement.appendChild(m);
  const pintar = () => {
    const c = window.__AETHER_CINE__.plano;
    const v = c ? Math.round(c.z * 1024) : 0;
    m.style.background = `rgb(${v >> 8},${v & 255},0)`;
    requestAnimationFrame(pintar);
  };
  requestAnimationFrame(pintar);
}, MARCA);

/**
 * Luminancia media del fotograma y del disco del planeta (92 % de su radio
 * en pantalla, con la z del propio fotograma; ver marcarZ).
 */
async function luz(p) {
  const c = await p.evaluate(() => window.__AETHER_CINE__.plano);
  const { data, info: im } = await sharp(await p.screenshot({ type: 'png' })).raw().toBuffer({ resolveWithObject: true });
  const marca = (data[1 * im.width * im.channels + 1 * im.channels] * 256 + data[1 * im.width * im.channels + 1 * im.channels + 1]) / 1024;
  const z = marca > 1 ? marca : c.z;
  const W = im.width, H = im.height, r = 0.92 * (H / 2) * Math.tan(Math.asin(1 / z)) / Math.tan(c.fov * Math.PI / 360);
  let s = 0, sd = 0, nd = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < MARCA && y < MARCA) continue;
    const i = (y * W + x) * im.channels;
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    s += l;
    if (Math.hypot(x - W / 2, y - H / 2) < r) { sd += l; nd++; }
  }
  return { z, zAntes: c.z, cuadro: s / (W * H - MARCA * MARCA), disco: sd / Math.max(1, nd), volando: c.volando, titulo: await p.evaluate(() => [...document.querySelectorAll('#cine-rotulo .cr-capa:not(.sale) .cr-titulo')].map((e) => e.textContent).join('|')) };
}

const ir = (p, lat, lng, titulo) => p.evaluate(([lat, lng, titulo]) => window.__AETHER_CINE__.siguiente({ lat, lng, titulo, id: 'diag:' + titulo }), [lat, lng, titulo]);
const asentado = (p) => p.waitForFunction(() => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.asentado, null, { timeout: 30000 });

async function vuelo(p, lat, lng, titulo) {
  const antes = await luz(p);
  await ir(p, lat, lng, titulo);
  /* Con un plano anterior, CINE pliega primero (PLIEGUE_MS) y despega
     después: hasta entonces `plano` es el anterior, ya asentado. El vuelo
     solo ha llegado cuando el asentado es el plano nuevo. */
  const id = 'diag:' + titulo;
  const serie = [];
  const t0 = Date.now();
  let capas = 0;
  for (;;) {
    serie.push(await luz(p));
    capas = Math.max(capas, await p.evaluate(() => document.querySelectorAll('#cine-rotulo .cr-capa').length));
    const e = await p.evaluate(() => window.__AETHER_CINE__.plano);
    if ((e.id === id && e.asentado) || Date.now() - t0 > 20000) break;
  }
  await p.waitForTimeout(400);
  const despues = await luz(p);
  return { antes, serie, despues, capas, velo: await p.evaluate(() => !!document.getElementById('cine-velo')) };
}

const pct = (a, b) => Math.round(100 * (1 - a / b));

const b = await chromium.launch();
try {
  console.log('--- transición entre planos de CINE (Chromium) ---');
  const { ctx, p } = await abrir(b);
  try {
    await p.evaluate(() => window.__AETHER_CINE__.entrar());
    await ir(p, 48.9, 2.3, 'Plano A');
    await asentado(p);
    await p.waitForTimeout(600);

    // Salto corto (~1.500 km): el criterio literal, media del fotograma.
    const corto = await vuelo(p, 41.4, 15.5, 'Plano B');
    const minCuadro = Math.min(...corto.serie.map((x) => x.cuadro));
    if (minCuadro >= 0.85 * corto.antes.cuadro) ok(`salto corto: la luminancia media del fotograma no baja más de un 15 % (mín. −${Math.max(0, pct(minCuadro, corto.antes.cuadro))} %, ${corto.serie.length} fotogramas)`);
    else mal(`salto corto: el fotograma se oscurece un ${pct(minCuadro, corto.antes.cuadro)} % respecto al plano anterior`);
    if (corto.serie.some((x) => x.volando)) ok('el cambio de plano es un vuelo de cámara (estado «volando»)');
    else mal('no se ha visto el vuelo entre planos');
    if (!corto.velo) ok('no hay velo negro entre planos'); else mal('sigue existiendo #cine-velo');
    if (corto.despues.titulo === 'Plano B' && corto.capas >= 1) ok(`el rótulo pasa al plano nuevo durante el vuelo (capas a la vez: ${corto.capas})`);
    else mal(`rótulo tras el vuelo: «${corto.despues.titulo}», capas ${corto.capas}`);
    const iMitad = corto.serie.findIndex((x) => x.titulo.includes('Plano B'));
    if (iMitad > 0) ok('el rótulo cambia a mitad de vuelo, no al despegar');
    else mal(`el rótulo cambia en el fotograma ${iMitad} del vuelo`);

    // Vuelos largos: el disco del planeta no se oscurece.
    for (const [lat, lng, t, nombre] of [[35.7, 139.7, 'Plano C', 'lejos (Tokio)'], [-35, -178, 'Plano D', 'casi antípodas']]) {
      const v = await vuelo(p, lat, lng, t);
      const ref = Math.min(v.antes.disco, v.despues.disco);
      const minDisco = Math.min(...v.serie.map((x) => x.disco));
      if (minDisco >= 0.85 * ref) ok(`vuelo ${nombre}: el planeta no se oscurece (disco mín. ${minDisco.toFixed(0)} frente a ${ref.toFixed(0)} del plano más oscuro)`);
      else mal(`vuelo ${nombre}: el disco del planeta baja a ${minDisco.toFixed(0)} (plano más oscuro ${ref.toFixed(0)})`);
      const minCuadroLargo = Math.min(...v.serie.map((x) => x.cuadro));
      info(`vuelo ${nombre}: media del fotograma −${Math.max(0, pct(minCuadroLargo, v.antes.cuadro))} % en el pico (entra espacio negro en el encuadre al subir)`);
    }
  } finally {
    await capturaSiFalla(p, 'cine-transicion', 0, fallos);
    await ctx.close();
  }

  // prefers-reduced-motion: salto directo, sin vuelo.
  const r = await abrir(b, { reducedMotion: 'reduce' });
  try {
    await r.p.evaluate(() => window.__AETHER_CINE__.entrar());
    await ir(r.p, 48.9, 2.3, 'Sin movimiento A');
    await r.p.waitForTimeout(300);
    await ir(r.p, 35.7, 139.7, 'Sin movimiento B');
    const e = await r.p.evaluate(() => window.__AETHER_CINE__.plano);
    await r.p.waitForTimeout(400);
    const t = await r.p.evaluate(() => [...document.querySelectorAll('#cine-rotulo .cr-capa:not(.sale) .cr-titulo')].map((x) => x.textContent).join('|'));
    if (e && e.asentado && !e.volando && t === 'Sin movimiento B') ok('prefers-reduced-motion: salto directo al plano, sin vuelo, y el rótulo cambia');
    else mal('prefers-reduced-motion: ' + JSON.stringify({ e, t }));
  } finally {
    await capturaSiFalla(r.p, 'cine-transicion-sin-movimiento', 0, fallos);
    await r.ctx.close();
  }
} catch (err) {
  mal(err.message.split('\n')[0]);
} finally {
  await b.close();
}
console.log(fallos ? `\n===== ${fallos} FALLOS =====` : '\n===== SIN FALLOS =====');
process.exit(fallos ? 1 : 0);
