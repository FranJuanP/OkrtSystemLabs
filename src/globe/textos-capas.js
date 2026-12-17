/**
 * AETHER Globe · textos de las fichas y paneles de las capas en vivo
 * (SISMOS, CIBER, INCENDIOS) y de la ficha de EVENTOS.
 *
 * Funciones puras, sin three ni DOM: las capas solo colocan lo que sale de
 * aquí, y las pruebas unitarias comprueban singulares, plurales, «Sin dato»
 * y el formato español de números y fechas.
 */
import { SIN_DATO, contar, decimal, entero, fechaCorta, textoTsunami } from '../core/textos.js';
import { formatearLugarUSGS } from '../core/lugares.js';
import { duracion } from './capas-ui.js';

/* ── SISMOS ─────────────────────────────────────────────────────────── */

/** «M4,5 · 28 km al SSO de Mendi, Papúa Nueva Guinea». */
export function tituloSismo(sm) {
  return `M${decimal(sm.mag, 1)} · ${formatearLugarUSGS(sm.lugar) || 'Lugar sin dato'}`;
}

/**
 * Lugar de un sismo para el rótulo de CINE: la región de USGS traducida
 * (lugares.js); sin ella, las coordenadas. Nunca el nombre de la fuente.
 */
export function lugarSismo(sm) {
  const l = formatearLugarUSGS(sm && sm.lugar);
  if (l) return l;
  if (!sm || !Number.isFinite(sm.lat) || !Number.isFinite(sm.lng)) return 'Lugar sin dato';
  const g = (v, pos, neg) => `${decimal(Math.abs(v), 1)}° ${v >= 0 ? pos : neg}`;
  return `${g(sm.lat, 'N', 'S')}, ${g(sm.lng, 'E', 'O')}`;
}

/** Cifras de la ficha de un sismo, con las mismas etiquetas que la capa EVENTOS. */
export function datosSismo(sm) {
  return [
    ['MAGNITUD', decimal(sm.mag, 1)],
    ['PROFUNDIDAD', sm.prof == null ? SIN_DATO : Math.round(sm.prof) + ' km'],
    ['PAGER', sm.pager || SIN_DATO],
    ['TSUNAMI', textoTsunami(sm.tsunami)],
  ];
}

/* ── INCENDIOS ──────────────────────────────────────────────────────── */

const ACRE_HA = 0.404686;

/** Superficie en hectáreas: «1.234 ha», «2,5 ha». */
export function hectareas(acres) {
  const ha = Number(acres) * ACRE_HA;
  if (!Number.isFinite(ha)) return SIN_DATO;
  return (ha < 10 ? decimal(ha, 1) : entero(ha)) + ' ha';
}

/** Estado del incendio para el chip de la ficha. */
export function estadoIncendio(f) {
  if (f.contencion == null) return 'CONTENCIÓN SIN DATO';
  return f.contencion === 100 ? 'CONTENIDO' : 'ACTIVO';
}

/** Cifras de la ficha de un incendio: hectáreas, y los acres que da NIFC. */
export function datosIncendio(f) {
  return [
    ['SUPERFICIE', hectareas(f.acres)],
    ['ACRES (NIFC)', entero(f.acres)],
    ['CONTENCIÓN', f.contencion == null ? SIN_DATO : decimal(f.contencion, Number.isInteger(f.contencion) ? 0 : 1) + ' %'],
    ['ID', f.id || SIN_DATO],
  ];
}

/** «NIFC · WFIGS · descubierto hace 3 d · perímetro actualizado hace 2 h». */
export function metaIncendio(f, hace) {
  return 'NIFC · WFIGS'
    + (f.descubierto ? ' · descubierto ' + hace(f.descubierto) : '')
    + (f.actualizado ? ' · perímetro actualizado ' + hace(f.actualizado) : '');
}

/* ── CIBER ──────────────────────────────────────────────────────────── */

/** «BGP −12 % · Sondeo activo −40 %», o «Sin dato». */
export function caidasIODA(caidas) {
  const pct = (x) => (x == null ? SIN_DATO : '−' + Math.round(x * 100) + ' %');
  return (caidas || []).map((c) => c.nombre + ' ' + pct(c.caida)).join(' · ') || SIN_DATO;
}

/** Cifras de la ficha de un país con caída de conectividad. */
export function datosCaidaIODA(p) {
  return [
    ['CAÍDA FRENTE A SU BASE', caidasIODA(p.caidas)],
    ['A LA VEZ', contar(p.aLaVez, 'fuente') + ' · ' + duracion(p.concurrente || 0)],
    ['DURACIÓN', duracion(p.duracion)],
    ['EVENTOS', entero(p.eventos)],
  ];
}

/** «3 países · publicado hace 5 min». */
export function lineaIODA(n, haceTexto) {
  return contar(n, 'país', 'países') + ' · publicado ' + haceTexto;
}

/** La nota de los países que IODA ve pero que no se marcan. */
export function notaIODA(r) {
  return `${contar(r.conEventos, 'país', 'países')} con algún evento en IODA; `
    + `de ellos, no se marcan ${r.unaFuente} con una sola fuente ni ${r.variasSinMarcar} con caída concordante pequeña.`;
}

/** Resumen de RansomLook cuando no hay reparto por país. */
export function notaRansom(d) {
  return `${contar(d.total, 'publicación reciente', 'publicaciones recientes')} de los grupos; `
    + `${d.ultimas24h} en las últimas 24 h. Sin reparto por país: la fuente no trae el país de la víctima.`;
}

/** «12 dic 2026 · Microsoft · Windows». */
export function metaKEV(k) {
  return [fechaCorta(k.fecha), k.proveedor, k.producto].filter(Boolean).join(' · ');
}

/* ── EVENTOS ────────────────────────────────────────────────────────── */

/**
 * Línea de fuente y hora de la ficha de un evento. Si no trae coordenadas
 * y se pinta en la capital, se dice; si la fuente solo da el país (GDELT
 * con ActionGeo_Type 1), también.
 */
export function metaEvento(fuente, haceTexto, { enCapital = false, aproximada = false } = {}) {
  let s = fuente + ' · ' + haceTexto;
  if (enCapital) s += ' · situado en la capital del país';
  else if (aproximada) s += ' · ubicación aproximada (solo se sabe el país)';
  return s;
}
