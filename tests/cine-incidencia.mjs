/**
 * e2e · panel de incidencia de CINE, con datos de fixture (USGS) y los
 * eventos publicados. Dos planos seguidos (un suceso de GDELT y un sismo):
 *   - tras la llegada, el panel existe, es visible, tiene al menos 5 líneas
 *     de datos sin «undefined» ni «NaN», queda en la zona segura entre
 *     franjas y no se corta con el rótulo ni con el marcador;
 *   - se pliega antes del siguiente despegue (cuando la cámara empieza a
 *     volar ya está plegado).
 * Uso: node tests/cine-incidencia.mjs --base http://localhost:8080/OkrtSystemLabs
 */
import { chromium } from 'playwright';
import { relojCine, usgsAlDia, AHORA_CINE } from './reloj-cine.mjs';
import { readFileSync } from 'node:fs';
import { formatearLugarUSGS } from '../src/core/lugares.js';
import { capturaSiFalla } from './captura-fallo.mjs';

const BASE = (process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8080/OkrtSystemLabs').replace(/\/$/, '');
let fallos = 0;
const ok = (m) => console.log('   OK    ' + m);
const mal = (m) => { fallos++; console.log('   FALLO ' + m); };
const corta = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const b = await chromium.launch();
try {
  console.log('--- panel de incidencia de CINE (Chromium) ---');
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const usgs = usgsAlDia();
  await relojCine(ctx);
  await ctx.route(/earthquake\.usgs\.gov/i, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: usgs }));
  await ctx.route(/^https?:\/\/(?!localhost)(?!earthquake\.usgs\.gov)/i, (r) => r.abort('connectionrefused'));
  const p = await ctx.newPage();
  let antes = fallos;
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_INCIDENCIA__ && window.__AETHER_GLOBE_DIAG__
    && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => c.grupo === 'sismo')
    && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => String(c.id).startsWith('gdeltgeo')), null, { timeout: 60000 });
  const ids = await p.evaluate(() => {
    const r = window.__AETHER_GLOBE_DIAG__.cine.reserva;
    return [r.find((c) => String(c.id).startsWith('gdeltgeo')).id, r.find((c) => c.grupo === 'sismo').id];
  });
  // Nombre TAU’RI: ningún texto visible del globo dice AETHER.
  const sinAether = await p.evaluate(() => !/AETHER/.test(document.body.innerText));
  if (sinAether) ok('globo: ningún texto visible dice «AETHER»'); else mal('globo: queda «AETHER» en el texto visible');
  await p.evaluate(() => window.__AETHER_CINE__.entrar());
  const marca = await p.evaluate(() => { const el = document.querySelector('#hdr .brand-cine'); return { t: el && el.textContent, ve: !!el && getComputedStyle(el).display !== 'none' }; });
  if (marca.ve && marca.t === 'TAU\u2019RI') ok('CINE: el logotipo pequeño dice «TAU’RI» (U+2019)'); else mal('CINE: logotipo ' + JSON.stringify(marca));

  for (let k = 0; k < ids.length; k++) {
    const id = ids[k];
    // Despegue: si el panel estaba abierto, cuando la cámara empieza a volar ya está plegado.
    await p.evaluate((i) => window.__AETHER_CINE__.siguiente(i), id);
    if (k > 0) {
      await p.waitForFunction(() => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.volando, null, { timeout: 20000, polling: 20 });
      const alVolar = await p.evaluate(() => ({ abierto: window.__AETHER_INCIDENCIA__.estado.abierto,
        opacidad: +getComputedStyle(document.getElementById('cine-incidencia')).opacity }));
      if (!alVolar.abierto && alVolar.opacidad < 0.1) ok(`plano ${k + 1}: el panel ya está plegado cuando la cámara despega (opacidad ${alVolar.opacidad.toFixed(2)})`);
      else mal(`plano ${k + 1}: al despegar el panel sigue abierto ${JSON.stringify(alVolar)}`);
    }
    await p.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, id, { timeout: 30000 });
    // 0,8 s de espera, la escritura (2,5 s como mucho) y el despliegue.
    await p.waitForFunction(() => window.__AETHER_INCIDENCIA__.estado.abierto, null, { timeout: 5000 });
    // Por estado: abierto, escrito entero y al final del fundido.
    await p.waitForFunction(() => { const e = window.__AETHER_INCIDENCIA__.estado; const el = document.getElementById('cine-incidencia'); return e.abierto && e.escrito && +getComputedStyle(el).opacity > 0.9; }, null, { timeout: 15000 });
    const e = await p.evaluate(() => {
      const el = document.getElementById('cine-incidencia');
      const q = el.getBoundingClientRect();
      const ro = document.getElementById('cine-rotulo').getBoundingClientRect();
      const capa = document.querySelector('#cine-rotulo .cr-capa:not(.sale)');
      const rc = capa ? capa.getBoundingClientRect() : ro;
      return {
        estado: window.__AETHER_INCIDENCIA__.estado,
        visible: getComputedStyle(el).display !== 'none' && +getComputedStyle(el).opacity > 0.9 && q.width > 0 && q.height > 0,
        rect: { x: q.left, y: q.top, w: q.width, h: q.height },
        rotulo: { x: rc.left, y: rc.top, w: rc.width, h: rc.height },
        lineas: [...el.querySelectorAll('.ci-linea')].map((x) => x.textContent),
        texto: el.textContent,
        cab: el.querySelector('.ci-cab') && el.querySelector('.ci-cab').textContent,
        franja: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cine-franja')) || 0,
        vivo: document.getElementById('cine-incidencia-vivo').textContent,
        edadRotulo: (document.querySelector('#cine-rotulo .cr-capa:not(.sale) .cr-edad') || {}).textContent || '',
        edadPanel: (el.querySelector('.ci-edad') || {}).textContent || '',
      };
    });
    const n = `plano ${k + 1} (${id})`;
    if (e.estado.abierto && e.estado.id === id && e.visible) ok(`${n}: tras la llegada el panel existe y se ve (${Math.round(e.rect.w)}×${Math.round(e.rect.h)} px)`);
    else mal(`${n}: panel no visible ${JSON.stringify({ estado: e.estado, visible: e.visible, rect: e.rect })}`);
    const completas = e.lineas.filter((l) => /···\s*\S/.test(l));
    if (completas.length >= 5 && !/undefined|NaN/.test(e.texto)) ok(`${n}: ${completas.length} líneas de datos, sin «undefined» ni «NaN» (${e.cab})`);
    else mal(`${n}: líneas ${completas.length}: ${JSON.stringify(e.lineas)}`);
    const m = e.estado.marcador;
    const caja = m ? { x: m.x - 22, y: m.y - 22, w: 44, h: 44 } : null;
    if (caja && !corta(e.rect, caja)) ok(`${n}: no tapa el marcador`); else mal(`${n}: tapa el marcador ${JSON.stringify({ m, rect: e.rect })}`);
    if (!corta(e.rect, e.rotulo)) ok(`${n}: no se corta con el rótulo`); else mal(`${n}: se corta con el rótulo`);
    if (e.rect.y >= e.franja && e.rect.y + e.rect.h <= 768 - e.franja && e.rect.x >= 0 && e.rect.x + e.rect.w <= 1366) ok(`${n}: dentro de la zona segura entre franjas`);
    else mal(`${n}: fuera de la zona segura ${JSON.stringify({ rect: e.rect, franja: e.franja })}`);
    const formato = /^hace \d+ (min|h|días?)$/;
    if (formato.test(e.edadRotulo) && /^ÚLTIMO DATO ···\s*hace \d+ (min|h|días?) · \d\d\/\d\d\/\d{4} · \d\d:\d\d UTC$/.test(e.edadPanel)) ok(`${n}: antigüedad en el rótulo («${e.edadRotulo}») y en el panel, con la fecha absoluta`);
    else mal(`${n}: antigüedad ${JSON.stringify({ r: e.edadRotulo, p: e.edadPanel })}`);
    if (e.vivo.includes(e.cab) && e.vivo.length > 40) ok(`${n}: la región aria-live lleva el texto completo`);
    else mal(`${n}: aria-live incompleto`);
  }
  // Plano de país: el rótulo dice «Índice TAU’RI».
  const iso = await p.evaluate(() => { const c = window.__AETHER_GLOBE_DIAG__.cine.reserva.find((x) => x.grupo === 'pais'); return c && c.id; });
  if (iso) {
    await p.evaluate((i) => window.__AETHER_CINE__.siguiente(i), iso);
    await p.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, iso, { timeout: 30000 });
    await p.waitForTimeout(400);
    const ro = await p.evaluate(() => document.querySelector('#cine-rotulo .cr-capa:not(.sale)').textContent);
    if (ro.includes('Índice TAU\u2019RI') && !/AETHER/.test(ro)) ok(`plano de país (${iso}): el rótulo dice «Índice TAU’RI»`);
    else mal('plano de país: rótulo ' + JSON.stringify(ro));
    if (/último suceso hace \d+ (min|h|días?)/.test(ro)) ok(`plano de país: el rótulo dice la antigüedad de su último suceso`);
    else mal('plano de país: sin antigüedad en el rótulo ' + JSON.stringify(ro));
    await p.waitForFunction(() => window.__AETHER_INCIDENCIA__.estado.abierto, null, { timeout: 5000 });
    // Por estado: abierto, escrito entero y al final del fundido.
    await p.waitForFunction(() => { const e = window.__AETHER_INCIDENCIA__.estado; const el = document.getElementById('cine-incidencia'); return e.abierto && e.escrito && +getComputedStyle(el).opacity > 0.9; }, null, { timeout: 15000 });
    const rec = await p.evaluate(() => [...document.querySelectorAll('#cine-incidencia .ci-linea')].map((x) => x.textContent).filter((t) => t.startsWith('RECIENTE')));
    if (rec.length >= 1 && rec.length <= 3 && rec.every((t) => /RECIENTE ···\s*hace \d+ (min|h|días?) · \S/.test(t))) ok(`plano de país: el panel muestra ${rec.length === 1 ? 'su suceso más reciente' : `sus ${rec.length} sucesos más recientes`} con su antigüedad`);
    else mal('plano de país: sucesos recientes ' + JSON.stringify(rec));
  } else mal('no hay planos de país en la reserva');
  if (!errores.length) ok('sin errores de página'); else mal('errores de página: ' + errores.join(' | '));
  await capturaSiFalla(p, 'incidencia-planos', antes, fallos);
  await ctx.close();

  // prefers-reduced-motion: el texto sale entero, sin cursor.
  const ctx2 = await b.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  await relojCine(ctx2);
  await ctx2.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  await ctx2.route(/^https?:\/\/(?!localhost)/i, (r) => r.abort('connectionrefused'));
  const q = await ctx2.newPage();
  antes = fallos;
  await q.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  await q.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => String(c.id).startsWith('gdeltgeo')), null, { timeout: 60000 });
  await q.evaluate(() => { window.__AETHER_CINE__.entrar(); window.__AETHER_CINE__.siguiente(window.__AETHER_GLOBE_DIAG__.cine.reserva.find((c) => String(c.id).startsWith('gdeltgeo')).id); });
  await q.waitForFunction(() => window.__AETHER_INCIDENCIA__.estado.abierto, null, { timeout: 10000 });
  await q.waitForTimeout(100);
  const r = await q.evaluate(() => {
    const el = document.getElementById('cine-incidencia');
    const c = el.querySelector('.ci-cursor');
    return { completo: el.textContent.includes('FUENTE ·'), cursor: !!(c && getComputedStyle(c).display !== 'none') };
  });
  if (r.completo && !r.cursor) ok('prefers-reduced-motion: el texto sale entero, sin escritura ni cursor');
  else mal('prefers-reduced-motion: ' + JSON.stringify(r));
  await capturaSiFalla(q, 'incidencia-sin-movimiento', antes, fallos);
  await ctx2.close();

  // Sin novedades recientes (reloj 80 h después de los datos): la reserva se
  // amplía, el rótulo lo dice y la antigüedad de más de 72 h sale en ámbar.
  const ctx3 = await b.newContext({ viewport: { width: 1366, height: 768 } });
  await relojCine(ctx3, 80 * 3600e3);
  await ctx3.route(/^https?:\/\/(?!localhost)/i, (r) => r.abort('connectionrefused'));
  const v = await ctx3.newPage();
  antes = fallos;
  await v.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  await v.waitForFunction(() => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__ && window.__AETHER_GLOBE_DIAG__.cine.reserva.some((c) => c.ampliado), null, { timeout: 60000 });
  const amp = await v.evaluate(() => {
    const d = window.__AETHER_GLOBE_DIAG__.cine;
    const viejo = d.reserva.filter((c) => c.ampliado && c.actualidad && d.ahora - c.actualidad > 72 * 3600e3).sort((a, b) => a.actualidad - b.actualidad)[0];
    return { ampliacion: d.ampliacion, id: viejo && viejo.id };
  });
  await v.evaluate((i) => { window.__AETHER_CINE__.entrar(); window.__AETHER_CINE__.siguiente(i); }, amp.id);
  await v.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, amp.id, { timeout: 30000 });
  await v.waitForTimeout(400);
  const ro = await v.evaluate(() => {
    const c = document.querySelector('#cine-rotulo .cr-capa:not(.sale)');
    const e = c.querySelector('.cr-edad');
    return { amp: (c.querySelector('.cr-ampliado') || {}).textContent || '', viejo: !!(e && e.classList.contains('cr-viejo')), color: e ? getComputedStyle(e).color : '' };
  });
  if (amp.ampliacion > 1 && /^sin novedades recientes; último dato hace \d+ (h|días?)$/.test(ro.amp)) ok(`sin novedades: reserva ampliada ×${amp.ampliacion} y el rótulo dice «${ro.amp}»`);
  else mal('ampliación: ' + JSON.stringify({ amp, ro }));
  if (ro.viejo && ro.color === 'rgb(255, 176, 32)') ok('más de 72 h: la antigüedad del rótulo sale en ámbar');
  else mal('ámbar: ' + JSON.stringify(ro));
  await capturaSiFalla(v, 'incidencia-ampliada', antes, fallos);
  await ctx3.close();

  // Sismos reales del events.json publicado (copia del 14 dic), servidos como
  // el feed de USGS: el rótulo y el panel dicen la región traducida, no «USGS».
  const publicado = JSON.parse(readFileSync(new URL('./fixtures/events-cine.json', import.meta.url), 'utf8'));
  const usgsPub = publicado.eventos.filter((e) => e.fuente === 'usgs' && e.lugarOriginal);
  const reales = [usgsPub.find((e) => /\bkm\b.*\bof\b/.test(e.lugarOriginal)), usgsPub.find((e) => /Ridge|region|of the/i.test(e.lugarOriginal) && !/\bkm\b/.test(e.lugarOriginal))].filter(Boolean);
  const feed = JSON.stringify({ type: 'FeatureCollection', metadata: { count: reales.length }, features: reales.map((e, i) => ({
    type: 'Feature', id: e.id.replace(/^usgs_/, ''),
    properties: { mag: parseFloat(String(e.title).replace(/^M/, '')), place: e.lugarOriginal, time: AHORA_CINE - (2 + i) * 3600e3, updated: AHORA_CINE - (2 + i) * 3600e3, url: e.url, status: 'reviewed', tsunami: 0 },
    geometry: { type: 'Point', coordinates: [e.lng, e.lat, 10] },
  })) });
  const ctx4 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await relojCine(ctx4);
  // Después de relojCine: la última ruta registrada manda.
  await ctx4.route(/earthquake\.usgs\.gov/i, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: feed }));
  await ctx4.addInitScript(() => { try { sessionStorage.setItem('aether.globo.intro', '1'); } catch (_e) { /* */ } });
  const s4 = await ctx4.newPage();
  antes = fallos;
  await s4.goto(`${BASE}/aether-globe-v3.html`, { waitUntil: 'load', timeout: 90000 });
  await s4.waitForFunction((n) => window.__AETHER_CINE__ && window.__AETHER_GLOBE_DIAG__
    && window.__AETHER_GLOBE_DIAG__.cine.reserva.filter((c) => c.grupo === 'sismo').length >= n, reales.length, { timeout: 60000 });
  await s4.evaluate(() => window.__AETHER_CINE__.entrar());
  for (const e of reales) {
    const id = 'sismo:' + e.id.replace(/^usgs_/, '');
    const esperado = formatearLugarUSGS(e.lugarOriginal);
    await s4.evaluate((i) => window.__AETHER_CINE__.siguiente(i), id);
    await s4.waitForFunction((i) => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.id === i && window.__AETHER_CINE__.plano.asentado, id, { timeout: 60000 });
    await s4.waitForFunction(() => { const e = window.__AETHER_INCIDENCIA__.estado; return e.abierto && e.escrito; }, null, { timeout: 15000 });
    const r = await s4.evaluate(() => ({
      pie: (document.querySelector('#cine-rotulo .cr-capa:not(.sale) .cr-pie') || {}).textContent || '',
      lugar: [...document.querySelectorAll('#cine-incidencia .ci-linea')].map((x) => x.textContent).find((t) => t.startsWith('LUGAR')) || '',
    }));
    const partes = r.pie.split(' · ');
    if (partes[1] === esperado) ok(`sismo real «${e.lugarOriginal}»: el rótulo dice «${r.pie}»`);
    else mal(`sismo real «${e.lugarOriginal}»: rótulo ${JSON.stringify(r.pie)} (se esperaba «${esperado}» tras la antigüedad)`);
    if (r.lugar.endsWith(esperado)) ok(`sismo real «${e.lugarOriginal}»: el panel dice «${r.lugar.replace(/\s+/g, ' ')}» (en 6 líneas)`);
    else mal(`sismo real «${e.lugarOriginal}»: panel ${JSON.stringify(r.lugar)}`);
  }
  await capturaSiFalla(s4, 'incidencia-sismo-real', antes, fallos);
  await ctx4.close();
} catch (err) {
  mal(err.message.split('\n')[0]);
} finally {
  await b.close();
}
console.log(fallos ? `\n===== ${fallos} FALLOS =====` : '\n===== SIN FALLOS =====');
process.exit(fallos ? 1 : 0);
