/**
 * Partes puras de la capa de eventos del globo (sin three ni DOM), para
 * poder probarlas en las unitarias. Ver src/globe/eventos-capa.js.
 */

import { CATEGORIAS, CATEGORIA_DE_TIPO, GRAVEDAD } from './categorias.js';

/**
 * Color, forma y nombre por tipo de evento. El color y la forma salen de la
 * categoría visual (categorias.js): igual en el marcador, el halo y el
 * distintivo de la ficha y la leyenda.
 */
const NOMBRES = {
  sismo: 'SISMO', volcan: 'VOLCÁN', incendio: 'INCENDIO', tormenta: 'TORMENTA',
  inundacion: 'INUNDACIÓN', sequia: 'SEQUÍA', salud: 'SALUD', conflicto: 'CONFLICTO',
  seguridad: 'SEGURIDAD', sinatribuir: 'VIOLENCIA SIN ATRIBUIR', otro: 'EVENTO',
};
export const TIPOS = Object.fromEntries(Object.entries(NOMBRES).map(([k, nombre]) => {
  const categoria = CATEGORIA_DE_TIPO[k] || 'otro';
  const c = CATEGORIAS[categoria];
  return [k, { nombre, categoria, color: c.color, forma: c.forma }];
}));

/** Tamaño del marcador por severidad. */
export const ESCALA = Object.fromEntries(Object.entries(GRAVEDAD).map(([k, v]) => [k, v.escala]));
export const SEV_ES = { CRITICAL: 'CRÍTICO', HIGH: 'ALTO', MEDIUM: 'MEDIO', LOW: 'BAJO' };

/** El tipo de un evento normalizado. */
export function tipoDe(ev) {
  if (ev.familia && TIPOS[ev.familia]) return ev.familia;
  if (ev.cat === 'health') return 'salud';
  if (ev.cat === 'seismic') return 'sismo';
  if (ev.cat === 'conflict') return 'conflicto';
  return 'otro';
}

/**
 * Dónde se pinta cada evento, o null si no se puede situar. Los que van a
 * la capital de su país se separan un poco en espiral para no taparse.
 *
 * @param {object[]} eventos  ya filtrados por ventana
 * @param {Map<string, {lat:number,lng:number}>} capitales  ISO3 → coordenadas
 */
export function situarEventos(eventos, capitales) {
  const porCapital = new Map();
  const salida = [];
  for (const ev of eventos) {
    if (Number.isFinite(ev.lat) && Number.isFinite(ev.lng)) {
      salida.push({ ev, lat: ev.lat, lng: ev.lng, aproximado: false });
      continue;
    }
    const iso = Array.isArray(ev.paises) ? ev.paises[0] : null;
    const cap = iso && capitales.get(iso);
    if (!cap) continue;
    const n = porCapital.get(iso) || 0;
    porCapital.set(iso, n + 1);
    const ang = n * 2.4, r = n ? 1.1 + n * 0.45 : 0;
    salida.push({ ev, lat: cap.lat + r * Math.sin(ang), lng: cap.lng + r * Math.cos(ang), aproximado: true });
  }
  return salida;
}

