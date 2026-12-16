/**
 * AETHER Globe · qué bloques de la columna izquierda se pliegan (sin DOM).
 * Ver paneles.js.
 */
export const ESCRITORIO = '(min-width: 1025px) and (hover: hover) and (pointer: fine)';
/** Orden en que se pliegan los bloques cuando no cabe todo. */
export const ORDEN_PLIEGUE = ['#globe-hotspots', '#leg', '#desktop-hotspots'];

/**
 * Qué bloques plegar (lógica pura, para las pruebas): con las alturas
 * naturales abiertas y plegadas de cada bloque, pliega en ORDEN_PLIEGUE
 * hasta que quepa. Devuelve el conjunto de bloques plegados.
 * @param {Record<string, {abierto:number, plegado:number}>} altos
 */
export function pliegues(altos, disponible) {
  const plegados = new Set();
  const total = () => Object.entries(altos).reduce((s, [k, a]) => s + (plegados.has(k) ? a.plegado : a.abierto), 0);
  for (const k of ORDEN_PLIEGUE) {
    if (total() <= disponible) break;
    if (altos[k]) plegados.add(k);
  }
  return plegados;
}

