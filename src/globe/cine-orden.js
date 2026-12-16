/**
 * AETHER Globe · orden del recorrido del modo CINE, sin three.js ni DOM.
 *
 * El recorrido visita los sucesos más graves: de 5 a 8 paradas. Primero la
 * gravedad, luego lo más reciente, y el identificador para que dos cargas
 * con los mismos datos den el mismo orden. Dos sucesos a menos de
 * SEPARACION_MIN_GRADOS se ven en el mismo plano, así que solo cuenta el
 * primero. Si no hay bastantes sucesos se completa con los países de mayor
 * riesgo, para que un día tranquilo el recorrido no se quede en dos planos.
 */
import { anguloEntre } from './camara.js';

export const PARADAS_MIN = 5;
export const PARADAS_MAX = 8;
export const SEPARACION_MIN_GRADOS = 4;
/** Duración de cada plano, entre 6 y 8 s. */
export const PLANO_MS = 7000;

const RANGO = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const rango = (s) => RANGO[String(s || '').toUpperCase()] || 0;
const tiempo = (t) => { const x = new Date(t).getTime(); return Number.isFinite(x) ? x : 0; };

/**
 * paradas   [{ id, lat, lng, severity, time, titulo, ... }]  sucesos
 * relleno   [{ id, lat, lng, severity, ... }]                países, por si faltan
 * Devuelve la lista de paradas en el orden en que se visitan.
 */
export function ordenarRecorrido(sucesos, relleno = [], { min = PARADAS_MIN, max = PARADAS_MAX } = {}) {
  const validos = (xs) => (Array.isArray(xs) ? xs : []).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const ordenar = (xs) => validos(xs).slice().sort((a, b) =>
    rango(b.severity) - rango(a.severity)
    || tiempo(b.time) - tiempo(a.time)
    || String(a.id).localeCompare(String(b.id)));
  const elegidas = [];
  const cabe = (p) => elegidas.every((q) =>
    anguloEntre({ lat: p.lat, lon: p.lng }, { lat: q.lat, lon: q.lng }) * 180 / Math.PI >= SEPARACION_MIN_GRADOS);
  for (const p of ordenar(sucesos)) {
    if (elegidas.length >= max) break;
    if (cabe(p)) elegidas.push(p);
  }
  if (elegidas.length < min) {
    for (const p of ordenar(relleno)) {
      if (elegidas.length >= min) break;
      if (cabe(p)) elegidas.push({ ...p, relleno: true });
    }
  }
  return elegidas;
}
