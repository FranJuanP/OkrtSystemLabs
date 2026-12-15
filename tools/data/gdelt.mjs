/**
 * Descarga de las exportaciones de eventos de GDELT 2.0 (fase datos de OSIRIS).
 *
 * lastupdate.txt dice cuál es la última exportación de 15 minutos; desde
 * ahí se piden hacia atrás las de las últimas `horas`. Cada una es un ZIP
 * con un solo CSV, que se abre con zlib sin librerías: la cabecera local
 * del ZIP da el método y el tamaño.
 *
 * La conversión de las filas está en src/signal/gdelt-geo.js, que es puro y
 * tiene pruebas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { pedir } from './http.mjs';
import { urlsHaciaAtras, parsearExportacion, pasaCalidad } from '../../src/signal/gdelt-geo.js';

export const LASTUPDATE = 'http://data.gdeltproject.org/gdeltv2/lastupdate.txt';

/** La primera entrada de un ZIP, descomprimida. */
export function abrirZip(buf) {
  if (!buf || buf.length < 30 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('no es un ZIP');
  const metodo = buf.readUInt16LE(8);
  const tam = buf.readUInt32LE(18);
  const inicio = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28);
  const fin = tam > 0 ? inicio + tam : buf.indexOf('PK\x01\x02', inicio, 'binary');
  const cuerpo = buf.subarray(inicio, fin > inicio ? fin : undefined);
  if (metodo === 8) return inflateRawSync(cuerpo);
  if (metodo === 0) return cuerpo;
  throw new Error('método de compresión ' + metodo);
}

/**
 * Filas de las últimas `horas`. Falla solo si no se ha podido leer ni la
 * mitad de las exportaciones: perder alguna suelta es normal (GDELT a veces
 * anuncia una un momento antes de publicarla).
 */
export async function descargarGdelt(dic, { horas = 24, simultaneas = 8 } = {}) {
  const txt = await pedir(LASTUPDATE, { como: 'text', timeoutMs: 20000 });
  const ultima = String(txt).split('\n').map((l) => l.trim().split(/\s+/).pop()).find((u) => u && u.endsWith('.export.CSV.zip'));
  if (!ultima) throw new Error('lastupdate.txt no lista ninguna exportación');
  const urls = urlsHaciaAtras(ultima, horas);
  const filas = [];
  let leidas = 0;
  for (let i = 0; i < urls.length; i += simultaneas) {
    const lote = urls.slice(i, i + simultaneas);
    const res = await Promise.allSettled(lote.map((u) => pedir(u, { como: 'buffer', timeoutMs: 30000, intentos: 2 })));
    for (const r of res) {
      if (r.status !== 'fulfilled') continue;
      try {
        filas.push(...parsearExportacion(abrirZip(r.value).toString('utf8'), dic));
        leidas++;
      } catch (_e) { /* una exportación rota no tumba el resto */ }
    }
  }
  if (leidas < urls.length / 2) throw new Error(`solo ${leidas} de ${urls.length} exportaciones`);
  return { filas, leidas, pedidas: urls.length, desde: urls[urls.length - 1], hasta: ultima };
}

/** Sello de 14 cifras de una exportación («20261215101500»). */
function sello(url) {
  const m = /(\d{14})\.export\.CSV\.zip$/.exec(url || '');
  return m ? m[1] : null;
}

/**
 * Como descargarGdelt, pero incremental: cada exportación de 15 min ya
 * leída se guarda en `dirCache` (un JSON por exportación con sus filas de
 * calidad y su total de filas) y no se vuelve a descargar. Solo se piden
 * las nuevas; las que salen de la ventana de `horas` se borran del
 * directorio, así que la ventana es móvil.
 *
 * Se guardan solo las filas que pasan pasaCalidad (≈ 1 %): es lo único que
 * se usa (resumen por país y sucesos destacados).
 *
 * @returns {{filas, leidas, nuevas, pedidas, filasTotales, desde, hasta}}
 *   `filas` ya filtradas por calidad; `filasTotales` las de las exportaciones
 */
export async function descargarGdeltIncremental(dic, { horas = 24, simultaneas = 8, dirCache } = {}) {
  if (!dirCache) throw new Error('falta dirCache');
  fs.mkdirSync(dirCache, { recursive: true });
  const txt = await pedir(LASTUPDATE, { como: 'text', timeoutMs: 20000 });
  const ultima = String(txt).split('\n').map((l) => l.trim().split(/\s+/).pop()).find((u) => u && u.endsWith('.export.CSV.zip'));
  if (!ultima) throw new Error('lastupdate.txt no lista ninguna exportación');
  const urls = urlsHaciaAtras(ultima, horas);
  const enVentana = new Set(urls.map(sello));
  // Ventana móvil: fuera lo que ya no está en las últimas `horas`.
  for (const f of fs.readdirSync(dirCache)) {
    const m = /^(\d{14})\.json$/.exec(f);
    if (f.endsWith('.json') && (!m || !enVentana.has(m[1]))) fs.rmSync(path.join(dirCache, f), { force: true });
  }
  const leer = (u) => {
    try { return JSON.parse(fs.readFileSync(path.join(dirCache, sello(u) + '.json'), 'utf8')); } catch (_e) { return null; }
  };
  const porSello = new Map();
  const faltan = [];
  for (const u of urls) {
    const c = leer(u);
    if (c && Array.isArray(c.filas) && Number.isFinite(c.total)) porSello.set(sello(u), c);
    else faltan.push(u);
  }
  let nuevas = 0;
  for (let i = 0; i < faltan.length; i += simultaneas) {
    const lote = faltan.slice(i, i + simultaneas);
    const res = await Promise.allSettled(lote.map((u) => pedir(u, { como: 'buffer', timeoutMs: 30000, intentos: 2 })));
    res.forEach((r, k) => {
      if (r.status !== 'fulfilled') return; // se reintentará en la siguiente pasada
      try {
        const todas = parsearExportacion(abrirZip(r.value).toString('utf8'), dic);
        const c = { sello: sello(lote[k]), total: todas.length, filas: todas.filter(pasaCalidad) };
        fs.writeFileSync(path.join(dirCache, c.sello + '.json'), JSON.stringify(c));
        porSello.set(c.sello, c);
        nuevas++;
      } catch (_e) { /* una exportación rota no tumba el resto */ }
    });
  }
  const leidas = porSello.size;
  if (leidas < urls.length / 2) throw new Error(`solo ${leidas} de ${urls.length} exportaciones`);
  const filas = [];
  let filasTotales = 0;
  for (const c of porSello.values()) { filas.push(...c.filas); filasTotales += c.total; }
  return { filas, leidas, nuevas, pedidas: urls.length, filasTotales, desde: urls[urls.length - 1], hasta: ultima };
}
