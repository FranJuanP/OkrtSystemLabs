/**
 * e2e · imagen del globo en calidad alta.
 *
 *   - Sin costura en el Atlántico: captura centrada en lat 30, lon −45 con
 *     la unión de la textura de nubes justo ahí (giro de nubes fijado). En
 *     la franja central del disco, ninguna columna de píxeles tiene un
 *     salto de luminancia mayor que el de sus vecinas (más de 3 veces la
 *     mediana de las de alrededor y por encima de 1,5 niveles).
 *   - Lado nocturno: el océano es un azul negruzco muy tenue (luminancia
 *     y croma bajos), no un azul saturado.
 *
 * Retícula al nivel de CINE (0,04): sus líneas son interfaz, no imagen.
 * Uso: node tests/cine-imagen.mjs --base http://localhost:8080/OkrtSystemLabs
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

const RAD = Math.PI / 180;
/** Giro de las nubes que deja la unión de su textura en lon −45 (medido en las capturas). */
const NUBES_UNION_45O = 2.356;

async function vista(p, { sol, lat, lon, z = 2.2 }) {
  await p.evaluate(([s, lat, lon, z, nub]) => {
    const d = window.__AETHER_GLOBE_DIAG__;
    d.fijarSol(s); d.fijarNubes(nub); d.fijarReticula(0.04);
    d.fijarCamara({ rotX: lat * Math.PI / 180, rotY: -Math.PI / 2 - lon * Math.PI / 180, z });
  }, [sol, lat, lon, z, NUBES_UNION_45O]);
  // Por estado, no por tiempo: unos fotogramas pintados con la cámara ya
  // puesta (en CI, SwiftShader con dos núcleos va a pocos fps).
  const f0 = await p.evaluate(() => window.__AETHER_GLOBE_DIAG__.fotogramas);
  await p.waitForFunction((f) => window.__AETHER_GLOBE_DIAG__.fotogramas >= f + 4, f0, { timeout: 60000 });
  const { data, info } = await sharp(await p.screenshot({ type: 'png' })).raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height, C: info.channels };
}

const b = await chromium.launch();
try {
  console.log('--- imagen del globo en calidad alta (Chromium) ---');
  const ctx = await b.newContext({ viewport: { width: 960, height: 600 } });
  await relojCine(ctx);
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const p = await ctx.newPage();
  const antes = fallos;
  await p.route(/^https?:\/\/(?!localhost)/i, (r) => r.abort('connectionrefused'));
  await p.goto(`${BASE}/aether-globe-v3.html?calidad=alto`, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.calidad === 'alto', null, { timeout: 60000 });
  // Las texturas de alta llegan después del primer fotograma: se espera a
  // que estén todas puestas (no un tiempo fijo).
  await p.waitForFunction(() => window.__AETHER_GLOBE_DIAG__.texturasPendientes === 0 && window.__AETHER_GLOBE_DIAG__.fotogramas > 10, null, { timeout: 90000 });
  // Sin la interfaz encima del disco: solo cuenta la imagen.
  // (por CSSOM: la CSP no admite estilos en línea).
  await p.evaluate(() => { for (const e of document.querySelectorAll('body > *:not(#gl-canvas)')) e.style.setProperty('visibility', 'hidden', 'important'); });

  // 1. Costura: de día y con el terminador cerca.
  for (const sol of [1.57, 0.3]) {
    const { data, W, H, C } = await vista(p, { sol, lat: 30, lon: -45 });
    const y0 = Math.round(H * 0.3), y1 = Math.round(H * 0.7);
    const col = new Float64Array(W);
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let y = y0; y < y1; y++) { const i = (y * W + x) * C; s += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; }
      col[x] = s / (y1 - y0);
    }
    const salto = (x) => Math.abs(col[x] - col[x - 1]);
    const peores = [];
    for (let x = Math.round(W * 0.3); x < Math.round(W * 0.7); x++) {
      const vecinas = [];
      for (let k = 3; k <= 20; k++) { vecinas.push(salto(x - k), salto(x + k)); }
      vecinas.sort((a, c) => a - c);
      const mediana = vecinas[vecinas.length >> 1];
      if (salto(x) > Math.max(1.5, 3 * mediana)) peores.push(`x${x}: ${salto(x).toFixed(2)} (vecinas ${mediana.toFixed(2)})`);
    }
    if (!peores.length) ok(`sin costura en el Atlántico (lat 30, lon −45, sol ${sol}): ninguna columna salta más que sus vecinas`);
    else mal(`costura en el Atlántico (sol ${sol}): ${peores.slice(0, 4).join(' · ')}`);
  }

  // 2. Océano de noche: en pleno lado nocturno, el Pacífico central.
  {
    const { data, W, H, C } = await vista(p, { sol: -1.45, lat: 0, lon: -150 });
    let l = 0, sat = 0, n = 0, azul = 0;
    for (let y = Math.round(H * 0.4); y < Math.round(H * 0.6); y++) for (let x = Math.round(W * 0.4); x < Math.round(W * 0.6); x++) {
      const i = (y * W + x) * C, r = data[i], g = data[i + 1], bl = data[i + 2];
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
      // Croma absoluto (máx − mín): cerca del negro la saturación relativa no dice nada.
      l += 0.2126 * r + 0.7152 * g + 0.0722 * bl; sat += mx - mn; azul += bl - Math.max(r, g); n++;
    }
    l /= n; sat /= n; azul /= n;
    if (l < 10 && sat < 18) ok(`océano de noche negruzco y tenue (luminancia ${l.toFixed(1)}/255, croma ${sat.toFixed(1)}/255)`);
    else mal(`océano de noche demasiado claro o saturado (luminancia ${l.toFixed(1)}, croma ${sat.toFixed(1)})`);
    if (azul >= 0) ok(`el océano de noche tira a azul, no a gris ni a otro tono (azul − máx(rojo, verde) = ${azul.toFixed(1)})`);
    else mal(`el océano de noche no tira a azul (${azul.toFixed(1)})`);
  }
  await capturaSiFalla(p, 'cine-imagen', antes, fallos);
  await ctx.close();
} catch (err) {
  mal(err.message.split('\n')[0]);
} finally {
  await b.close();
}
console.log(fallos ? `\n===== ${fallos} FALLOS =====` : '\n===== SIN FALLOS =====');
process.exit(fallos ? 1 : 0);
