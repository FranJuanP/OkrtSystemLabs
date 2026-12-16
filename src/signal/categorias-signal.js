/**
 * AETHER Signal · color y nombre de cada categoría del feed.
 *
 * Los sucesos violentos de GDELT llevan la misma categoría por actores que
 * el globo (categoriaPorActores en gdelt-geo.js) y se ven con su mismo
 * color y su mismo nombre: CONFLICTO, SEGURIDAD y VIOLENCIA SIN ATRIBUIR
 * salen de src/globe/categorias.js, no de una copia.
 *
 * Módulo puro: lo usan el motor de Signal y las pruebas de paridad.
 */
import { CATEGORIAS } from '../globe/categorias.js';
import { catSignalDeEvento } from './gdelt-geo.js';

export const CAT_COLOR = {
  conflict: CATEGORIAS.conflicto.color,
  seguridad: CATEGORIAS.seguridad.color,
  sinatribuir: CATEGORIAS.sinatribuir.color,
  prensa: CATEGORIAS.prensa.color,
  geo: '#FF8030', eco: '#FFB020',
  seismic: '#60BFFF', climate: '#00FFC8', humanitarian: '#C060FF',
  health: '#FF60A0', tech: '#7A9CFF', other: '#888',
};

export const CAT_LABEL = {
  conflict: CATEGORIAS.conflicto.nombre,
  seguridad: CATEGORIAS.seguridad.nombre,
  sinatribuir: CATEGORIAS.sinatribuir.nombre,
  prensa: CATEGORIAS.prensa.nombre,
  geo: 'GEOPOLÍTICA', eco: 'ECONOMÍA',
  seismic: 'SISMOLOGÍA', climate: 'CLIMA', humanitarian: 'HUMANITARIA',
  health: 'SALUD', tech: 'ESPACIAL', other: CATEGORIAS.otro.nombre,
};

/** Las categorías con botón de filtro, en su orden. */
export const CATS_FILTRO = ['conflict', 'seguridad', 'sinatribuir', 'prensa', 'geo', 'eco', 'seismic', 'climate', 'humanitarian', 'health', 'tech'];

/** La categoría con que Signal muestra y filtra un evento. */
export function categoriaSignal(ev) {
  return catSignalDeEvento(ev) || 'other';
}
