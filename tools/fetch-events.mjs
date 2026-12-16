/**
 * Descarga de eventos para Signal (T24).
 *
 * Escribe `data/events.json` con los eventos de las cuatro fuentes
 * normalizados. El trabajo `.github/workflows/eventos.yml` lo ejecuta cada
 * media hora.
 *
 * Para qué sirve, concretamente: hasta ahora, si una fuente no respondía
 * desde el navegador —porque estaba caída, porque bloqueaba la petición
 * desde el origen de la página, o porque el visitante tenía la red
 * filtrada—, Signal solo podía recurrir a la última lectura guardada en ESE
 * navegador. Quien entraba por primera vez con la fuente caída no veía nada.
 * Con este fichero hay una lectura reciente para todo el mundo, con su hora.
 *
 * La conversión de cada fuente NO está aquí: está en
 * `src/signal/normalizar.js`, que es el mismo módulo que usa la página. Si
 * viviera en dos sitios, los dos divergirían, y Signal acabaría mostrando
 * una cosa en vivo y otra de la copia.
 *
 * Cada 15 min lo lanza el despliegue, pero los eventos se renuevan como
 * mucho cada 30: si la copia publicada en la web tiene menos de 30 min, se
 * reutiliza tal cual y no se pide nada a las fuentes. GDELT es incremental
 * (tools/data/gdelt.mjs): solo se bajan las exportaciones de 15 min nuevas,
 * con una ventana móvil de 24 h guardada en .cache/gdelt (la caché de
 * GitHub Actions la conserva entre ejecuciones).
 *
 * Uso:
 *   node tools/fetch-events.mjs
 *   node tools/fetch-events.mjs --dry      no escribe, solo informa
 *   node tools/fetch-events.mjs --forzar   no reutiliza la copia publicada
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pedir, describirError, tipoDeError } from './data/http.mjs';
import { arrastrarFuente, ultimaBuenaDe, TTL_ARRASTRE_MS } from '../src/signal/estado-fuentes.js';
import {
  normalizarUSGS, normalizarEONET, normalizarGDELT, normalizarWHO, normalizarGDACS, fecharCambiosAlerta,
  CONSULTAS_GDELT, urlGDELT, urlGDACS, LIMITES_GDACS, URLS, FUENTES_PENDIENTES,
  fueraDuplicadosGeo, ATRIBUCION_GDACS,
} from '../src/signal/normalizar.js';
import { crearDiccionario, paisesDeEvento } from '../src/signal/paises.js';
import { normalizarSWPC } from '../src/signal/normalizar.js';
import { resumirPorPais, eventosDestacados, pasaCalidad } from '../src/signal/gdelt-geo.js';
import { parsearPolymarket, parsearManifold, mercadosPorPais } from '../src/signal/mercados.js';
import { descargarGdeltIncremental } from './data/gdelt.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(ROOT, 'data', 'events.json');
const enSeco = process.argv.includes('--dry');
const forzar = process.argv.includes('--forzar');
/** La web publicada, para reutilizar su copia si es reciente. */
const PUBLICADA = 'https://franjuanp.github.io/OkrtSystemLabs/data/events.json';
/** Una copia publicada más joven que esto se reutiliza. */
const REUTILIZAR_MS = 30 * 60000;
/** Caché de las exportaciones de GDELT (ventana móvil de 24 h). */
const CACHE_GDELT = path.join(ROOT, '.cache', 'gdelt');

/** La copia publicada, de la edad que sea, o null. */
async function copiaPublicada() {
  try {
    const j = await pedir(PUBLICADA + '?t=' + Date.now(), { timeoutMs: 20000, intentos: 2 });
    if (j && j.esquema === 1 && Array.isArray(j.eventos)) return j;
  } catch (_e) { /* sin copia */ }
  return null;
}

/** GDELT pide una consulta cada 5 s como mucho: se deja algo de margen. */
const ESPACIO_GDELT_MS = 6000;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cuántos eventos como mínimo para considerar la descarga aprovechable. */
const MINIMO = 10;

async function main() {
  const ahora = Date.now();
  const momento = new Date(ahora).toISOString();
  console.log(`AETHER · eventos · ${momento}`);

  /* La copia publicada sirve para dos cosas: reutilizarla entera si tiene
     menos de 30 min, y, si no, sacar de ella la última descarga buena de
     cada fuente y sus eventos por si alguna falla ahora. */
  const previa = await copiaPublicada();
  if (!forzar) {
    const t = Date.parse(previa && previa.descargado);
    const copia = Number.isFinite(t) && Date.now() - t < REUTILIZAR_MS ? previa : null;
    if (copia) {
      console.log(`  la copia publicada es de ${copia.descargado} (menos de 30 min): se reutiliza sin pedir nada a las fuentes`);
      if (enSeco) return;
      fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
      fs.writeFileSync(SALIDA, JSON.stringify(copia, null, 1));
      return;
    }
  }

  const fuentes = {};
  const eventos = [];
  // Cuántos eventos de GDACS resultaron ser los mismos que ya traía USGS o
  // EONET; va al fichero para que se pueda auditar el cruce.
  let duplicadosGdacs = 0;

  /** Descarga una fuente y anota qué pasó, sin dejar que tumbe al resto. */
  async function intentar(id, etiqueta, fn) {
    try {
      const lista = await fn();
      fuentes[id] = { estado: 'ok', eventos: lista.length, etiqueta };
      for (const ev of lista) {
        // `time` llega como Date; en el fichero va como texto ISO.
        eventos.push(Object.assign({}, ev, { fuente: id, time: new Date(ev.time).toISOString() }));
      }
      console.log(`  ${id.padEnd(8)} ${String(lista.length).padStart(3)} eventos`);
    } catch (err) {
      const motivo = describirError(err);
      fuentes[id] = { estado: 'error', eventos: 0, etiqueta, error: motivo, tipo: tipoDeError(motivo) };
      console.log(`  ${id.padEnd(8)} FALLO · ${motivo}`);
    }
  }

  await intentar('usgs', 'USGS', async () =>
    normalizarUSGS(await pedir(URLS.usgs, { timeoutMs: 30000 }), ahora));

  await intentar('nasa', 'NASA EONET', async () =>
    normalizarEONET(await pedir(URLS.eonet, { timeoutMs: 30000 }), ahora));

  await intentar('who', 'OMS · Disease Outbreak News', async () =>
    normalizarWHO(await pedir(URLS.who, { timeoutMs: 30000 }), ahora));

  /* ReliefWeb no se descarga: su v1 devuelve 410 y la v2 exige un appname
     aprobado. Se anota en el fichero para que la pagina pueda decir por que
     esa fuente aparece en gris, en vez de dar a entender que fallo hoy. */
  fuentes.relief = {
    estado: 'pendiente',
    eventos: 0,
    etiqueta: 'ReliefWeb OCHA',
    motivo: FUENTES_PENDIENTES.relief.motivo,
    como_arreglarlo: FUENTES_PENDIENTES.relief.comoArreglarlo,
  };
  console.log('  relief   PENDIENTE · ' + FUENTES_PENDIENTES.relief.motivo);

  /* GDACS, que ocupa el hueco de ReliefWeb en la categoría HUMANITARIA.

     Se pide un nivel de alerta por petición porque la API filtra por uno
     solo y tapa a cien resultados; pedir los tres juntos devolvía cien
     verdes y una roja. Van de más grave a menos para que, si una falla, lo
     que se pierda sea lo menos importante. */
  await intentar('gdacs', ATRIBUCION_GDACS.nombre, async () => {
    /* Treinta dias. GDACS mantiene como «actual» lo que sigue activo, y sin
       ventana devuelve sequias que empezaron hace año y medio: verdaderas,
       pero no son una senal de ahora y el feed va ordenado por fecha. */
    const hoy = new Date(ahora);
    const desde = new Date(ahora - 30 * 86400000).toISOString().slice(0, 10);
    const hasta = hoy.toISOString().slice(0, 10);
    let out = [];
    const motivos = [];
    for (const [nivel, limite] of Object.entries(LIMITES_GDACS)) {
      try {
        const d = await pedir(urlGDACS(nivel, desde, hasta), { timeoutMs: 45000 });
        out = out.concat(normalizarGDACS(d, ahora, limite));
      } catch (err) {
        // El motivo se anota: sin él, el registro solo decía «han fallado».
        motivos.push(`${nivel}: ${describirError(err).replace(/^\S+ :: /, '')}`);
        console.log(`  gdacs    nivel ${nivel} falla · ${motivos[motivos.length - 1]}`);
      }
    }
    if (motivos.length === Object.keys(LIMITES_GDACS).length) {
      throw new Error('los tres niveles de alerta han fallado · ' + motivos.join(' · '));
    }
    /* El mismo terremoto llega por USGS y por GDACS con títulos distintos,
       así que la deduplicación por título del feed no lo ve. Aquí se compara
       por dónde y cuándo, y se conserva el de la fuente que lo mide: USGS da
       la magnitud y la profundidad, GDACS una estimación de impacto sacada
       de ellas. */
    const { conservados, duplicados } = fueraDuplicadosGeo(out, eventos);
    if (duplicados.length) {
      console.log(`  gdacs    ${duplicados.length} ya contados por otra fuente, fuera`);
      for (const d of duplicados.slice(0, 5)) {
        console.log(`             · ${d.title} (= ${d.duplicadoDe})`);
      }
    }
    duplicadosGdacs = duplicados.length;
    return conservados;
  });

  await intentar('gdelt', 'GDELT', async () => {
    /* GDELT contesta 429 si recibe más de una consulta cada 5 s, y antes
       se le pedían las tres seguidas, con reintentos a 1 y 4 s: es decir,
       justo lo que su límite prohíbe. Ahora van espaciadas 6 s, y el único
       reintento espera 8. Si aun así falla, se publica la última lectura
       buena (ver estado-fuentes.js) en vez de dejar la categoría vacía. */
    let out = [];
    const motivos = [];
    let respondieron = 0;
    for (let qi = 0; qi < CONSULTAS_GDELT.length; qi++) {
      if (qi > 0) await dormir(ESPACIO_GDELT_MS);
      try {
        const d = await pedir(urlGDELT(CONSULTAS_GDELT[qi].q), { timeoutMs: 30000, intentos: 2, esperaBaseMs: 8000 });
        respondieron++;
        const lista = normalizarGDELT(d, qi, ahora);
        if (!lista.length) console.log(`  gdelt    consulta ${qi + 1} sin artículos · ${JSON.stringify(d).slice(0, 120)}`);
        out = out.concat(lista);
      } catch (err) {
        motivos.push(`consulta ${qi + 1}: ${describirError(err).replace(/^\S+ :: /, '')}`);
        console.log(`  gdelt    ${motivos[motivos.length - 1]}`);
      }
    }
    // Que falle una de las tres consultas es admisible; las tres, no.
    if (!respondieron) throw new Error('las tres consultas han fallado · ' + motivos.join(' · '));
    /* Tres búsquedas amplias en las últimas 24 h siempre tienen artículos:
       que no vuelva ninguno es una respuesta rota, no un día tranquilo. Antes
       contaba como «ok, 0 eventos» y la categoría desaparecía sin aviso. */
    if (!out.length) throw new Error('las consultas respondieron sin artículos' + (motivos.length ? ' · ' + motivos.join(' · ') : ''));
    return out;
  });

  /* Clima espacial: las escalas NOAA activas ahora. Global, sin país. */
  await intentar('swpc', 'NOAA SWPC · clima espacial', async () =>
    normalizarSWPC(await pedir(URLS.swpc, { timeoutMs: 30000 }), ahora));

  /* GDELT 2.0, eventos geolocalizados: el resumen por país va aparte y
     los sucesos violentos más cubiertos entran como eventos con su país y
     sus coordenadas. Ver src/signal/gdelt-geo.js. */
  const dic = crearDiccionario(leerPaises());
  let conflicto = null;
  await intentar('gdeltgeo', 'GDELT · eventos geolocalizados', async () => {
    const r = await descargarGdeltIncremental(dic, { horas: HORAS_GDELT, dirCache: CACHE_GDELT });
    // Solo sucesos principales de su artículo y con dos fuentes o más
    // (ver pasaCalidad); el resumen por país cuenta lo mismo que se pinta.
    const buenas = r.filas.filter(pasaCalidad);
    console.log(`  gdeltgeo: ${r.nuevas} exportaciones nuevas, ${r.leidas - r.nuevas} de la caché, ${r.leidas} de ${r.pedidas}`);
    console.log(`  gdeltgeo calidad: ${buenas.length} de ${r.filasTotales} filas pasan (IsRootEvent=1, NumSources≥2)`);
    conflicto = {
      horas: HORAS_GDELT,
      exportaciones: r.leidas,
      desde: r.desde,
      hasta: r.hasta,
      aviso: 'Eventos codificados por GDELT a partir de prensa: miden cobertura mediática, no víctimas.',
      calidad: { filas: r.filasTotales, pasan: buenas.length, regla: 'IsRootEvent = 1 y NumSources ≥ 2' },
      paises: resumirPorPais(buenas),
    };
    return eventosDestacados(buenas);
  });

  /* Última descarga buena de cada fuente, y lo que se hace con las que
     han fallado ahora: si su última buena tiene menos de 6 h se vuelven a
     publicar sus eventos de la copia anterior, con su hora real; si no, se
     retiran, pero la fecha se queda para que la página diga desde cuándo. */
  for (const [id, f] of Object.entries(fuentes)) {
    if (f.estado === 'ok') { f.ultima_buena = momento; continue; }
    if (f.estado !== 'error') continue;
    const a = arrastrarFuente(previa, id, ahora);
    f.ultima_buena = a.ultima_buena;
    if (a.eventos.length) {
      f.arrastrados = a.eventos.length;
      eventos.push(...a.eventos);
    }
    if (id === 'gdeltgeo' && a.eventos.length && previa && previa.conflicto) conflicto = previa.conflicto;
    console.log(`  ${id.padEnd(8)} última buena ${a.ultima_buena || 'desconocida'}`
      + (a.eventos.length ? ` · se publican sus ${a.eventos.length} eventos de entonces` : ` · sin eventos que publicar (más de ${TTL_ARRASTRE_MS / 3600000} h o ninguno)`));
  }

  /* Mercados de predicción: no son eventos, van en su propia sección. */
  let mercados = null;
  try {
    const todos = [];
    let fallos = 0;
    for (const url of URLS_POLYMARKET) {
      try { todos.push(...parsearPolymarket(await pedir(url, { timeoutMs: 30000 }))); } catch (_e) { fallos++; }
    }
    for (const term of TERMINOS_MANIFOLD) {
      const url = 'https://api.manifold.markets/v0/search-markets?filter=open&contractType=BINARY&sort=liquidity&limit=100&term=' + encodeURIComponent(term);
      try { todos.push(...parsearManifold(await pedir(url, { timeoutMs: 30000 }))); } catch (_e) { fallos++; }
    }
    if (todos.length) {
      mercados = {
        descargado: momento,
        aviso: 'Precio de preguntas concretas en mercados de predicción. No es una medida del riesgo del país.',
        paises: mercadosPorPais(todos, dic),
      };
      fuentes.mercados = { estado: 'ok', eventos: 0, etiqueta: 'Polymarket · Manifold', mercados: todos.length, fallos, ultima_buena: momento };
    } else {
      fuentes.mercados = { estado: 'error', eventos: 0, etiqueta: 'Polymarket · Manifold', error: 'ninguna respuesta útil', ultima_buena: ultimaBuenaDe(previa, 'mercados') };
    }
    console.log(`  mercados ${String(todos.length).padStart(3)} preguntas, ${fallos} peticiones fallidas`);
  } catch (err) {
    fuentes.mercados = { estado: 'error', eventos: 0, etiqueta: 'Polymarket · Manifold', error: err.message, ultima_buena: ultimaBuenaDe(previa, 'mercados') };
  }

  // Mismo criterio de deduplicación que la página, para que la copia no
  // traiga repetidos que en vivo no se ven.
  const vistos = new Set();
  const unicos = eventos.filter((e) => {
    const clave = String(e.title).slice(0, 40).toLowerCase();
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
  unicos.sort((a, b) => new Date(b.time) - new Date(a.time));

  /* Fase eventos por país: cada evento lleva los ISO3 de los países que
     nombra, para que el globo y el panel puedan ponerlos junto a la
     puntuación del país sin repetir la búsqueda en el navegador. El criterio
     está en src/signal/paises.js; GDELT se queda sin país a propósito. */
  const conPais = asignarPaises(unicos);
  // Desde cuándo tiene cada aviso de GDACS su nivel (CINE: sequías solo si cambió).
  fecharCambiosAlerta(unicos, previa ? previa.eventos : [], ahora);
  console.log(`países: ${conPais} de ${unicos.length} eventos con país reconocido`);

  const caidas = Object.values(fuentes).filter((f) => f.estado !== 'ok').length;
  console.log(`total: ${unicos.length} eventos (${eventos.length - unicos.length} repetidos fuera), ${caidas} fuentes caídas`);

  // Si han caído todas, es mejor dejar el fichero anterior: será de hace una
  // hora, pero es una lectura real, y lo que escribiríamos ahora sería un
  // fichero vacío que la página mostraría como «no hay eventos».
  if (unicos.length < MINIMO) {
    console.error(`ABORTA: solo ${unicos.length} eventos, se esperaban al menos ${MINIMO}.`);
    console.error('No se escribe nada; el fichero anterior sigue siendo una lectura real.');
    process.exit(1);
  }

  if (fuentes.gdacs) {
    fuentes.gdacs.duplicados_fuera = duplicadosGdacs;
    fuentes.gdacs.atribucion = ATRIBUCION_GDACS;
  }

  const salida = {
    esquema: 1,
    descargado: momento,
    fuentes,
    eventos: unicos,
    conflicto,
    mercados,
  };

  if (enSeco) { console.log('--dry: no se escribe nada.'); return; }

  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 1));
  console.log(`escrito data/events.json (${Math.round(JSON.stringify(salida).length / 1024)} KB)`);
}

/** Horas de exportaciones de GDELT que se leen en cada despliegue. */
const HORAS_GDELT = 24;

/** Mercados de Polymarket: los eventos abiertos de geopolítica y de política mundial. */
const URLS_POLYMARKET = [
  'https://gamma-api.polymarket.com/events?closed=false&active=true&limit=200&tag_slug=geopolitics',
  'https://gamma-api.polymarket.com/events?closed=false&active=true&limit=200&tag_slug=world',
];
/** Búsquedas en Manifold: los temas que AETHER mide. */
const TERMINOS_MANIFOLD = ['war', 'ceasefire', 'invasion', 'coup', 'sanctions', 'election', 'famine', 'pandemic'];

/** Los países de latest.json, o vacío si no está. */
function leerPaises() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'latest.json'), 'utf8')).paises || {};
  } catch (err) {
    console.log('  sin data/latest.json: los eventos van sin país · ' + err.message);
    return {};
  }
}

/** Añade `paises` a cada evento que no lo traiga ya y devuelve cuántos tienen alguno. */
function asignarPaises(eventos) {
  const dic = crearDiccionario(leerPaises());
  let n = 0;
  for (const ev of eventos) {
    // GDELT geolocalizado ya trae el país del suceso.
    if (!Array.isArray(ev.paises)) ev.paises = paisesDeEvento(ev, dic);
    if (ev.paises.length) n++;
  }
  return n;
}

main().catch((err) => {
  console.error('la descarga de eventos ha fallado:', err && err.stack ? err.stack : err);
  process.exit(1);
});
