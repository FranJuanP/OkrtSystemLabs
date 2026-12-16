/**
 * Piezas de redacción comunes a las capas del globo, Signal y el
 * descargador de eventos: contadores con singular y plural, decimales y
 * fechas en formato español y el texto de un dato ausente.
 *
 * Módulo puro (sin DOM): lo usan tools/fetch-events.mjs, el navegador y
 * las pruebas unitarias.
 *
 * Convenciones de las fichas y paneles:
 *   - etiquetas de campo, chips y cabeceras en MAYÚSCULAS;
 *   - valores categóricos en mayúsculas (ACTIVO, ROJA, NO);
 *   - un dato ausente es «Sin dato» (un campo) o «SIN DATOS» (una fuente
 *     entera que no ha respondido).
 */

/** Un campo sin valor. */
export const SIN_DATO = 'Sin dato';

/** Entero con el separador de miles español: 12345 → «12.345». */
export function entero(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return SIN_DATO;
  // es-ES no agrupa los números de cuatro cifras («1234»), como pide la RAE.
  return v.toLocaleString('es-ES');
}

/** Número con coma decimal y `d` decimales fijos: 4.5 → «4,5». */
export function decimal(x, d = 1) {
  const v = Number(x);
  if (!Number.isFinite(v)) return SIN_DATO;
  return v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/**
 * «1 fuente», «3 fuentes», «0 fuentes». Si no se da el plural, es el
 * singular con -s: vale para «fuente» o «evento», no para «país».
 */
export function contar(n, singular, plural = singular + 's') {
  const v = Number(n);
  if (!Number.isFinite(v)) return SIN_DATO;
  return `${entero(v)} ${v === 1 ? singular : plural}`;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/**
 * Fecha corta en español: «2026-12-03» → «3 dic 2026». Acepta una cadena
 * AAAA-MM-DD (que se lee tal cual, sin zona horaria), un Date o
 * milisegundos; estos dos, en UTC salvo que se pida la hora local.
 */
export function fechaCorta(f, { local = false } = {}) {
  let a, m, d;
  const s = typeof f === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(f) : null;
  if (s) { a = +s[1]; m = +s[2] - 1; d = +s[3]; }
  else {
    const t = f instanceof Date ? f.getTime() : typeof f === 'string' ? Date.parse(f) : Number(f);
    if (f == null || f === '' || !Number.isFinite(t)) return SIN_DATO;
    const x = new Date(t);
    if (local) { a = x.getFullYear(); m = x.getMonth(); d = x.getDate(); }
    else { a = x.getUTCFullYear(); m = x.getUTCMonth(); d = x.getUTCDate(); }
  }
  if (!(m >= 0 && m < 12) || !(d >= 1 && d <= 31)) return SIN_DATO;
  return `${d} ${MESES[m]} ${a}`;
}

/**
 * La marca `tsunami` de USGS no es un aviso: vale 1 en los sismos grandes
 * en zona oceánica, haya o no tsunami. Llamarla «AVISO» o «SÍ» exageraba.
 */
export function textoTsunami(marca) {
  return marca === 1 || marca === true ? 'POSIBLE' : 'NO';
}

export const AYUDA_TSUNAMI = 'USGS marca así los sismos grandes en zona oceánica; no es un aviso de tsunami. Los avisos los dan los centros de alerta de tsunamis.';
