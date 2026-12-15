/**
 * Descarga de las capas de ciberamenazas del globo: IODA y RansomLook.
 *
 * Escribe dos ficheros estáticos que el globo lee de su propio origen, como
 * `data/events.json`:
 *
 *   data/ioda.json         caídas de Internet por país de las últimas 24 h,
 *                          con su gravedad (cada 15 min)
 *   data/ransomware.json   recuento de publicaciones de víctimas de los
 *                          grupos de ransomware (cada hora)
 *   data/ioda-historico.json  histórico diario de 30 días de los países con
 *                          dos fuentes de IODA a la vez, para recalibrar
 *                          los umbrales. Se conserva entre ejecuciones en
 *                          .cache/ (caché de Actions) y, si falta, se parte
 *                          de la copia publicada en la web.
 *
 * Sin claves: las dos API son públicas. Lo ejecuta el despliegue
 * (deploy-pages.yml), que se lanza cada 15 min (eventos.yml).
 *
 * Si una fuente falla, o si aún no toca descargarla (RansomLook va cada
 * hora), se vuelve a publicar la copia que ya estaba en la web, con su hora
 * original: así un fallo puntual no deja la capa vacía. Si tampoco hay
 * copia, el fichero no se escribe y el globo dice «SIN DATOS».
 *
 * Uso:
 *   node tools/fetch-ciber.mjs
 *   node tools/fetch-ciber.mjs --dry    no escribe, solo informa
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pedir } from './data/http.mjs';
import {
  urlIODA, resumirIODA, evaluarIODA, resumirRansomLook, NIVELES_IODA, anotarHistoricoIODA,
} from '../src/globe/fuentes-vivas.js';
import { iso2DeNombreIngles } from '../src/core/lugares.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const enSeco = process.argv.includes('--dry');
/** La web publicada, para recuperar la última copia buena. */
const PUBLICADA = 'https://franjuanp.github.io/OkrtSystemLabs/';
const API_IODA = 'https://api.ioda.inetintel.cc.gatech.edu/v2/signals/raw/country/';
const API_RANSOMLOOK = 'https://www.ransomlook.io/api/recent';
/** RansomLook se descarga como mucho una vez por hora (5 min de holgura). */
const CADA_RANSOMLOOK = 55 * 60000;
/** Una copia publicada de más de 24 h ya no se reutiliza. */
const CADUCIDAD = 24 * 3600000;
const CACHE_HISTORICO = path.join(ROOT, '.cache', 'ioda-historico.json');
/** Países evaluados en esta pasada (para el histórico). */
let evaluadosIODA = null;
let resumenIODA = null;

function escribir(nombre, datos) {
  const ruta = path.join(ROOT, 'data', nombre);
  if (enSeco) { console.log(`  (en seco) no se escribe ${nombre}`); return; }
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, JSON.stringify(datos) + '\n');
  console.log(`  escrito data/${nombre} (${fs.statSync(ruta).size} bytes)`);
}

async function copiaPublicada(nombre) {
  try {
    const j = await pedir(PUBLICADA + 'data/' + nombre + '?t=' + Date.now(), { timeoutMs: 20000, intentos: 2 });
    const t = Date.parse(j && j.descargado);
    if (!Number.isFinite(t) || Date.now() - t > CADUCIDAD) return null;
    return j;
  } catch (_e) {
    return null;
  }
}

/** ISO2 → ISO3 con la tabla de países del propio sitio. */
function tablaIso() {
  const m = new Map();
  try {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest.json'), 'utf8'));
    for (const [iso3, p] of Object.entries(d.paises || {})) if (p && p.iso2) m.set(String(p.iso2).toUpperCase(), iso3);
  } catch (_e) { /* sin tabla, los países van sin ISO3 */ }
  return m;
}

async function ioda() {
  const ahora = Date.now();
  const json = await pedir(urlIODA(ahora), { timeoutMs: 180000, intentos: 2 });
  if (!json || !Array.isArray(json.data)) throw new Error('respuesta de IODA sin datos');
  const resumen = resumirIODA(json, tablaIso(), { ahora });
  const paises = [];
  let sinSenal = 0;
  for (const r of resumen) {
    let senales = null;
    if (r.aLaVez >= 2) {
      // Señales desde 8 días antes de la caída: 7 de línea base y margen.
      const desde = Math.floor(Math.min(...r.intervalos.map((i) => i[0])) - 8 * 86400);
      const hasta = Math.floor(ahora / 1000);
      try {
        const s = await pedir(`${API_IODA}${encodeURIComponent(r.iso2)}?from=${desde}&until=${hasta}`, { timeoutMs: 90000, intentos: 2 });
        senales = s && Array.isArray(s.data) && Array.isArray(s.data[0]) ? s.data[0] : null;
      } catch (err) {
        console.warn(`  IODA señales ${r.iso2}: ${err.message}`);
      }
      if (!senales) sinSenal++;
    }
    paises.push(evaluarIODA(r, senales));
  }
  const marcados = paises.filter((p) => p.nivel).sort((a, b) => b.nivel - a.nivel || (b.concordante || 0) - (a.concordante || 0));
  const porNivel = Object.fromEntries(Object.entries(NIVELES_IODA).map(([k, v]) => [v.nombre, marcados.filter((p) => p.nivel === Number(k)).length]));
  const resumenTexto = {
    conEventos: paises.length,
    unaFuente: paises.filter((p) => p.aLaVez < 2).length,
    variasSinMarcar: paises.filter((p) => p.aLaVez >= 2 && !p.nivel).length,
    sinSenal,
    porNivel,
  };
  console.log('  IODA', JSON.stringify(resumenTexto));
  evaluadosIODA = paises.filter((p) => p.aLaVez >= 2);
  resumenIODA = resumenTexto;
  for (const p of paises.filter((x) => x.aLaVez >= 2)) {
    console.log(`    ${p.iso2} a la vez ${p.aLaVez} · ${p.caidas.map((c) => c.fuente + ' ' + (c.caida == null ? '?' : Math.round(c.caida * 100) + '%')).join(', ')} → ${p.nivel ? NIVELES_IODA[p.nivel].nombre : 'sin marcar'}`);
  }
  return {
    esquema: 1,
    descargado: new Date(ahora).toISOString(),
    ventanaHoras: 24,
    resumen: resumenTexto,
    paises: marcados,
  };
}

async function ransomlook(previa) {
  const tPrevia = previa ? Date.parse(previa.descargado) : NaN;
  if (Number.isFinite(tPrevia) && Date.now() - tPrevia < CADA_RANSOMLOOK) {
    console.log('  RansomLook: la copia publicada tiene menos de una hora; se reutiliza');
    return previa;
  }
  const lista = await pedir(API_RANSOMLOOK, { timeoutMs: 60000, intentos: 2 });
  if (!Array.isArray(lista)) throw new Error('respuesta de RansomLook sin lista');
  const r = resumirRansomLook(lista, { aIso2: iso2DeNombreIngles });
  console.log(`  RansomLook: ${r.total} publicaciones, ${r.ultimas24h} en 24 h, campo de país: ${r.campoPais || 'ninguno'}`);
  return { esquema: 1, descargado: new Date().toISOString(), ...r };
}

async function paso(nombre, fichero, fn) {
  const previa = await copiaPublicada(fichero);
  try {
    escribir(fichero, await fn(previa));
  } catch (err) {
    console.warn(`  ${nombre} ha fallado: ${err.message}`);
    if (previa) {
      console.log(`  ${nombre}: se vuelve a publicar la copia de ${previa.descargado}`);
      escribir(fichero, previa);
    } else {
      console.log(`  ${nombre}: sin copia; el globo dirá SIN DATOS`);
    }
  }
}

console.log(`AETHER · ciber · ${new Date().toISOString()}`);
await paso('IODA', 'ioda.json', () => ioda());
await paso('RansomLook', 'ransomware.json', (previa) => ransomlook(previa));
await historico();

/** Histórico diario de IODA: caché local, o la copia publicada, o vacío. */
async function historico() {
  let previo = null;
  try { previo = JSON.parse(fs.readFileSync(CACHE_HISTORICO, 'utf8')); } catch (_e) { /* sin caché */ }
  if (!previo) {
    try {
      previo = await pedir(PUBLICADA + 'data/ioda-historico.json?t=' + Date.now(), { timeoutMs: 20000, intentos: 3 });
      console.log('  histórico IODA: sin caché, se parte de la copia publicada');
    } catch (_e) {
      console.log('  histórico IODA: sin caché ni copia publicada, empieza hoy');
    }
  }
  if (!previo || !previo.dias) previo = null;
  const nuevo = evaluadosIODA ? anotarHistoricoIODA(previo, evaluadosIODA, resumenIODA) : previo;
  if (!nuevo) return;
  console.log(`  histórico IODA: ${Object.keys(nuevo.dias).length} días`);
  if (enSeco) return;
  fs.mkdirSync(path.dirname(CACHE_HISTORICO), { recursive: true });
  fs.writeFileSync(CACHE_HISTORICO, JSON.stringify(nuevo));
  escribir('ioda-historico.json', nuevo);
}
