/**
 * Eventos geolocalizados de GDELT 2.0 (fase datos de OSIRIS).
 *
 * GDELT publica cada 15 minutos una exportación de eventos codificados con
 * CAMEO: quién hizo qué a quién y, lo que aquí importa, DÓNDE ocurrió
 * (ActionGeo). Es distinto de la búsqueda de noticias que usa Signal, cuyo
 * país es el del periódico. Aquí el país es el del suceso, así que sí se
 * puede asignar.
 *
 * QuadClass agrupa los códigos CAMEO en cuatro tipos:
 *   1 cooperación verbal   2 cooperación material
 *   3 conflicto verbal     4 conflicto material
 *
 * Lo que mide: cobertura mediática de sucesos, no víctimas. Un país con más
 * prensa genera más eventos por el mismo hecho. Sirve para ver dónde se
 * concentra el conflicto ahora y cómo cambia, no para compararlo con los
 * recuentos del UCDP.
 *
 * Módulo puro: lo usan tools/fetch-events.mjs y las pruebas unitarias.
 */
import { paisesEnTexto } from './paises.js';
import { RAICES, etiquetaCameo } from './cameo.js';
import { formatearLugarGdelt } from '../core/lugares.js';
import { contar, decimal } from '../core/textos.js';

/** Columnas de la exportación de 61 campos (GDELT 2.0). */
export const COL = {
  id: 0,
  a1Codigo: 5, a1Pais: 7, a1Tipo: 12,
  a2Codigo: 15, a2Pais: 17, a2Tipo: 22,
  esRaiz: 25, codigo: 26, rootCode: 28, quad: 29, goldstein: 30, menciones: 31, fuentes: 32,
  articulos: 33, tono: 34, geoTipo: 51, geoNombre: 52, geoPais: 53,
  lat: 56, lng: 57, fecha: 59, url: 60,
};

/** Raíces CAMEO en español (la tabla completa está en cameo.js). */
export const RAIZ_CAMEO = RAICES;

/** Las que se pintan en el globo: hechos violentos, no amenazas ni posturas. */
export const RAICES_VIOLENTAS = new Set(['18', '19', '20']);

/** «20261115123000» → ISO. */
function fechaGdelt(s) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(s || ''));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null;
}

/**
 * Convierte el CSV (tabulado) de una exportación en filas útiles.
 *
 * @param {string} csv
 * @param {Map<string,string>} dic  diccionario de países (paises.js)
 */
export function parsearExportacion(csv, dic) {
  const filas = [];
  for (const linea of String(csv || '').split('\n')) {
    if (!linea) continue;
    const c = linea.split('\t');
    if (c.length < 58) continue;
    const nombre = c[COL.geoNombre];
    if (!nombre) continue;
    // El país va al final del nombre: «Kharkiv, Kharkivs'ka Oblast', Ukraine».
    const partes = nombre.split(',');
    const paises = paisesEnTexto(partes[partes.length - 1], dic);
    if (!paises.length) continue;
    const quad = Number(c[COL.quad]) || 0;
    const lat = Number(c[COL.lat]);
    const lng = Number(c[COL.lng]);
    filas.push({
      id: c[COL.id],
      raiz: String(c[COL.rootCode] || '').padStart(2, '0'),
      codigo: String(c[COL.codigo] || '').trim(),
      esRaiz: c[COL.esRaiz] === '1',
      actor1: { codigo: c[COL.a1Codigo] || '', pais: c[COL.a1Pais] || '', tipo: c[COL.a1Tipo] || '' },
      actor2: { codigo: c[COL.a2Codigo] || '', pais: c[COL.a2Pais] || '', tipo: c[COL.a2Tipo] || '' },
      geoTipo: Number(c[COL.geoTipo]) || 0,
      quad,
      goldstein: Number(c[COL.goldstein]) || 0,
      articulos: Number(c[COL.articulos]) || 0,
      fuentes: Number(c[COL.fuentes]) || 0,
      lugar: nombre,
      pais: paises[0],
      lat: Number.isFinite(lat) && lat !== 0 ? lat : null,
      lng: Number.isFinite(lng) && lng !== 0 ? lng : null,
      fecha: fechaGdelt(c[COL.fecha]),
      url: c[COL.url] || '',
    });
  }
  return filas;
}

/**
 * Resumen por país: cuántos eventos de cada tipo y cuántos artículos.
 *
 * @param {ReturnType<typeof parsearExportacion>} filas
 * @returns {Record<string, {conflicto_material:number, conflicto_verbal:number,
 *   cooperacion:number, total:number, articulos_conflicto:number, goldstein_medio:number}>}
 */
export function resumirPorPais(filas) {
  const out = {};
  for (const f of filas) {
    const r = out[f.pais] || (out[f.pais] = {
      conflicto_material: 0, conflicto_verbal: 0, cooperacion: 0, total: 0,
      articulos_conflicto: 0, _g: 0,
    });
    r.total++;
    r._g += f.goldstein;
    if (f.quad === 4) { r.conflicto_material++; r.articulos_conflicto += f.articulos; }
    else if (f.quad === 3) { r.conflicto_verbal++; r.articulos_conflicto += f.articulos; }
    else if (f.quad === 1 || f.quad === 2) r.cooperacion++;
  }
  for (const r of Object.values(out)) {
    r.goldstein_medio = r.total ? Math.round((r._g / r.total) * 100) / 100 : 0;
    delete r._g;
  }
  return out;
}

/* ── Calidad, categoría y gravedad de los sucesos ───────────────────── */

/**
 * Calidad mínima de un suceso de GDELT para pintarse o contarse.
 *
 *   IsRootEvent = 1   el suceso es el principal de su artículo, no una
 *                     mención de pasada («... como el atentado de 2015»)
 *   NumSources ≥ 2    al menos dos medios distintos lo cuentan
 */
export function pasaCalidad(f) {
  return !!f && f.esRaiz === true && Number(f.fuentes) >= 2;
}

/** Tipos de actor CAMEO (Actor1Type1Code / Actor2Type1Code). */
export const TIPOS_SEGURIDAD = new Set(['COP', 'CRM', 'JUD']); // policía, delincuencia, justicia
export const TIPOS_ARMADOS = new Set(['MIL', 'REB', 'INS']);   // ejército, rebeldes, insurgentes

/** ¿El actor es un Estado? Su código es solo el país («RUS») o es su gobierno o su ejército. */
function esEstado(a) {
  if (!a || !a.pais) return false;
  return a.codigo === a.pais || a.tipo === 'GOV' || a.tipo === 'MIL';
}

/**
 * Categoría de un suceso por sus actores, no por su código CAMEO: un
 * «193 Enfrentamiento con armas ligeras» entre policía y atracadores en
 * Toronto no es un conflicto armado.
 *
 *   Conflicto   algún actor es MIL, REB o INS (ejército, rebeldes,
 *               insurgentes), aunque el otro sea policía, delincuencia o
 *               justicia; o es un Estado contra otro Estado (países
 *               distintos). Los actores armados mandan.
 *   Seguridad   algún actor es COP, CRM o JUD y ninguno es armado
 *   null        ninguno de los dos: no tiene categoría (civiles o actor sin
 *               tipo). Ver eventosDestacados: se pinta como «Violencia sin
 *               atribuir» solo con 3 fuentes o más.
 */
export function categoriaPorActores(a1, a2) {
  const t1 = String((a1 && a1.tipo) || '').toUpperCase();
  const t2 = String((a2 && a2.tipo) || '').toUpperCase();
  if (TIPOS_ARMADOS.has(t1) || TIPOS_ARMADOS.has(t2)) return 'conflicto';
  if (TIPOS_SEGURIDAD.has(t1) || TIPOS_SEGURIDAD.has(t2)) return 'seguridad';
  if (esEstado(a1) && esEstado(a2) && a1.pais !== a2.pais) return 'conflicto';
  return null;
}

/** Fuentes mínimas para pintar un suceso violento sin categoría por actores. */
export const FUENTES_SIN_ATRIBUIR = 3;

/**
 * Gravedad de un suceso agrupado.
 *
 *   CRÍTICO   categoría Conflicto, al menos 3 fuentes y Goldstein ≤ −9.
 *             Las tres a la vez: un tipo de evento extremo (Goldstein es
 *             el valor teórico del código CAMEO, no la intensidad del
 *             suceso), entre actores armados o Estados, y con varias
 *             fuentes que lo confirman.
 *   ALTO      al menos 3 fuentes y Goldstein ≤ −9 sin ser Conflicto, o
 *             20 artículos o más
 *   MEDIO     el resto
 */
export function gravedadSuceso({ categoria, fuentes, goldstein, articulos }) {
  const extremo = Number(fuentes) >= 3 && Number(goldstein) <= -9;
  if (categoria === 'conflicto' && extremo) return 'CRITICAL';
  if (extremo || Number(articulos) >= 20) return 'HIGH';
  return 'MEDIUM';
}

/** Qué significa la escala de Goldstein, para el tooltip de la ficha. */
export const AYUDA_GOLDSTEIN = 'Valor que la escala de Goldstein asigna al TIPO de evento CAMEO, de −10 (más conflictivo) a +10 (más cooperativo). Es el mismo para todos los sucesos de ese tipo: no mide la intensidad de este suceso concreto.';

const NOMBRE_CATEGORIA = { conflicto: 'Conflicto', seguridad: 'Seguridad', sinatribuir: 'Violencia sin atribuir' };

/**
 * La categoría de Signal (`cat`) de cada categoría por actores: la misma
 * que pinta el globo. Lo que no tiene categoría por actores no es
 * Conflicto (ver catSignalDeEvento).
 */
export const CAT_SIGNAL_DE_FAMILIA = { conflicto: 'conflict', seguridad: 'seguridad', sinatribuir: 'sinatribuir' };

/**
 * La categoría con que Signal muestra un evento. Los sucesos de GDELT
 * geolocalizados van por su categoría por actores (`familia`, que pone
 * eventosDestacados con categoriaPorActores); uno sin ella, que el globo no
 * pinta, va a «otros». Los artículos de la consulta de conflicto de la
 * búsqueda de GDELT, que tampoco se pintan, no son Conflicto: van a PRENSA.
 * Sirve también para los events.json anteriores, que los traían como
 * `conflict` o `geo`.
 */
export function catSignalDeEvento(ev) {
  if (!ev) return null;
  const fuente = String(ev.fuente || '').toLowerCase();
  if (fuente === 'gdeltgeo' || String(ev.id || '').startsWith('gdeltgeo_')) {
    return CAT_SIGNAL_DE_FAMILIA[ev.familia] || 'other';
  }
  if (String(ev.source || '').toUpperCase() === 'GDELT'
    && (ev.cat === 'conflict' || String(ev.id || '').startsWith('gdelt_0_'))) return 'prensa';
  return ev.cat || null;
}

/** Etiqueta del campo Goldstein en la ficha (y clave de su ayuda). */
export const CLAVE_GOLDSTEIN = 'ESCALA GOLDSTEIN (TEÓRICA)';

/**
 * El tipo de suceso para el título y la ficha. Si el código solo se conoce
 * por su raíz, la 19 se llama «Combate» en CAMEO: eso exagera un tiroteo
 * entre policía y atracadores o un suceso sin actores que lo atribuyan, así
 * que fuera de la categoría Conflicto se dice «Uso de la fuerza».
 */
export function tipoSuceso(codigo, raiz, categoria) {
  const t = etiquetaCameo(codigo) || RAICES[raiz] || 'Suceso';
  if (categoria !== 'conflicto' && t === RAICES['19']) return 'Uso de la fuerza';
  return t;
}

/**
 * El texto de la ficha de un suceso: categoría, cuántos artículos y
 * fuentes, si la ubicación es aproximada y la advertencia de que es
 * cobertura de prensa.
 */
export function detalleSuceso({ categoria, codigo, raiz, articulos, fuentes, aproximada }) {
  return `${NOMBRE_CATEGORIA[categoria] || 'Suceso'}: suceso codificado por GDELT (CAMEO ${codigo || raiz}) a partir de `
    + `${contar(articulos, 'artículo')} de ${contar(fuentes, 'fuente')}.`
    + (aproximada ? ' Ubicación aproximada: GDELT solo da el país.' : '')
    + ' Es cobertura mediática: no es un recuento de víctimas.';
}

/**
 * Los sucesos violentos más cubiertos, como eventos para el globo y el
 * panel. Solo las raíces 18, 19 y 20 (agresión, combate, violencia masiva):
 * la 14 (protesta) y la 17 (coerción) no se pintan, aunque cuentan en el
 * resumen por país (resumirPorPais). Solo los que pasan la calidad
 * (pasaCalidad). Los que no tienen categoría por sus actores se pintan como
 * «Violencia sin atribuir» si tienen 3 fuentes o más, y nunca son CRÍTICO
 * (gravedadSuceso solo lo da a Conflicto). Se agrupan los que caen en el mismo sitio con la misma raíz
 * y categoría (la misma noticia codificada varias veces) y se queda el de
 * más artículos.
 *
 * @param {ReturnType<typeof parsearExportacion>} filas
 * @param {number} [max=40]
 */
export function eventosDestacados(filas, max = 40) {
  const grupos = new Map();
  for (const f of filas) {
    if (f.quad !== 4 || !RAICES_VIOLENTAS.has(f.raiz)) continue;
    if (f.lat == null || f.lng == null || !pasaCalidad(f)) continue;
    const categoria = categoriaPorActores(f.actor1, f.actor2)
      || (Number(f.fuentes) >= FUENTES_SIN_ATRIBUIR ? 'sinatribuir' : null);
    if (!categoria) continue;
    const clave = `${categoria}:${f.raiz}:${f.lat.toFixed(1)}:${f.lng.toFixed(1)}`;
    const g = grupos.get(clave);
    if (!g) grupos.set(clave, { ...f, categoria, total: f.articulos, maxFuentes: f.fuentes });
    else {
      g.total += f.articulos;
      g.maxFuentes = Math.max(g.maxFuentes, f.fuentes);
      if (f.articulos > g.articulos) Object.assign(g, { ...f, categoria, total: g.total, maxFuentes: g.maxFuentes });
    }
  }
  return Array.from(grupos.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, max)
    .map((g) => {
      const tipo = tipoSuceso(g.codigo, g.raiz, g.categoria);
      const lugar = formatearLugarGdelt(g.lugar, g.geoTipo) || g.lugar;
      // ActionGeo_Type 1: GDELT solo sabe el país; el punto es su centro.
      const aproximada = g.geoTipo === 1;
      return {
        id: 'gdeltgeo_' + g.id,
        source: 'GDELT · eventos',
        fuente: 'gdeltgeo',
        cat: CAT_SIGNAL_DE_FAMILIA[g.categoria],
        familia: g.categoria,
        lat: g.lat,
        lng: g.lng,
        ubicacionAproximada: aproximada,
        title: `${tipo} · ${lugar}`,
        location: lugar,
        time: g.fecha || new Date().toISOString(),
        severity: gravedadSuceso({ categoria: g.categoria, fuentes: g.maxFuentes, goldstein: g.goldstein, articulos: g.total }),
        url: g.url,
        paises: [g.pais],
        detail: detalleSuceso({
          categoria: g.categoria, codigo: g.codigo, raiz: g.raiz, articulos: g.total, fuentes: g.maxFuentes, aproximada,
        }),
        impacts: {
          'TIPO': tipo + (g.codigo ? ` (CAMEO ${g.codigo})` : ''),
          'FUENTES': String(g.maxFuentes),
          'ARTÍCULOS': String(g.total),
          [CLAVE_GOLDSTEIN]: decimal(g.goldstein, 1),
        },
        ayuda: { [CLAVE_GOLDSTEIN]: AYUDA_GOLDSTEIN },
      };
    });
}

/** Las URL de las exportaciones de las últimas `horas`, desde la última. */
export function urlsHaciaAtras(ultima, horas) {
  const m = /(\d{14})\.export\.CSV\.zip$/.exec(ultima || '');
  if (!m) return [];
  const s = m[1];
  const t0 = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12), +s.slice(12, 14));
  const p = (n) => String(n).padStart(2, '0');
  const out = [];
  for (let i = 0; i < Math.round(horas * 4); i++) {
    const d = new Date(t0 - i * 15 * 60000);
    const sello = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
    out.push(ultima.replace(/\d{14}\.export\.CSV\.zip$/, `${sello}.export.CSV.zip`));
  }
  return out;
}
