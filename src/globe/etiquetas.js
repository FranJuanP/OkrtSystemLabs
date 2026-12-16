/**
 * AETHER Globe · qué etiquetas se ven.
 *
 * Antes se pintaban las 217 etiquetas de país a la vez, encima unas de
 * otras: en Europa o el Caribe eran una mancha ilegible. Ahora:
 *
 *   - solo se ve un máximo según el zoom (maxEtiquetas);
 *   - se eligen por prioridad, gravedad primero y luego tamaño, y una que
 *     se solape en pantalla con otra ya elegida se oculta;
 *   - las que ya estaban visibles llevan un pequeño plus (histéresis), para
 *     que no parpadeen al mover la cámara;
 *   - el cálculo se repite como mucho cada INTERVALO_ETIQUETAS_MS.
 *
 * Es puro: lo usa engine.js y lo prueban tests/unit/etiquetas-globo.test.mjs.
 */

export const INTERVALO_ETIQUETAS_MS = 150;

const RANGO = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

/** Prioridad: la gravedad manda; el tamaño (0..100) desempata. */
export function prioridadEtiqueta(gravedad, tamano = 0) {
  const t = Math.max(0, Math.min(100, Number(tamano) || 0));
  return (RANGO[gravedad] || 0) * 1000 + t;
}

/** Cuántas etiquetas caben según la distancia de la cámara (z). */
export function maxEtiquetas(z) {
  if (!(z > 0)) return 12;
  if (z >= 4.2) return 10;
  if (z >= 3.2) return 18;
  if (z >= 2.5) return 28;
  if (z >= 2.0) return 40;
  return 55;
}

const PLUS_VISIBLE = 150;

/**
 * candidatos  [{id, x, y, w, h, prioridad}]: rectángulo de la etiqueta en px
 * opciones    {max, previas: Set de ids visibles antes, margen px, fijas: Set de ids que se ven siempre}
 * →           Set de ids visibles
 */
export function elegirEtiquetas(candidatos, { max = 20, previas = null, margen = 3, fijas = null } = {}) {
  const orden = candidatos
    .map((c) => ({ c, p: c.prioridad + (fijas && fijas.has(c.id) ? 1e6 : 0) + (previas && previas.has(c.id) ? PLUS_VISIBLE : 0) }))
    .sort((a, b) => b.p - a.p || String(a.c.id).localeCompare(String(b.c.id)));
  const elegidas = [];
  const out = new Set();
  for (const { c } of orden) {
    const obligada = fijas && fijas.has(c.id);
    if (!obligada && out.size >= max) break;
    const choca = elegidas.some((e) => !(c.x + c.w + margen <= e.x || e.x + e.w + margen <= c.x
      || c.y + c.h + margen <= e.y || e.y + e.h + margen <= c.y));
    if (choca && !obligada) continue;
    elegidas.push(c);
    out.add(c.id);
  }
  return out;
}
