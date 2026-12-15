/**
 * AETHER Globe · leyenda plegable de categorías.
 *
 * Un <details> junto a la leyenda de riesgo: cada categoría con su forma y
 * su color (los mismos del marcador y de la ficha) y una nota de que la
 * gravedad va en el tamaño y el halo. Plegada por defecto en móvil.
 */
import { CATEGORIAS, iconoCategoria } from './categorias.js';

const ORDEN = ['conflicto', 'seguridad', 'sismo', 'incendio', 'ciber', 'sinatribuir', 'volcan', 'clima', 'salud', 'otro'];

export function montarLeyendaCategorias() {
  if (document.getElementById('leg-eventos')) return;
  const leg = document.getElementById('leg');
  const det = document.createElement('details');
  det.id = 'leg-eventos';
  det.open = !matchMedia('(max-width: 900px)').matches;
  for (const t of ['click', 'mousedown', 'touchstart', 'wheel']) det.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  const sum = document.createElement('summary');
  sum.textContent = '// LEYENDA';
  det.appendChild(sum);
  const fila = document.createElement('div');
  fila.className = 'leg-ev-fila';
  for (const k of ORDEN) {
    const c = CATEGORIAS[k];
    const s = document.createElement('span');
    s.className = 'leg-ev';
    // El color va en el icono; el texto, claro, para que se lea también el violeta.
    s.append(iconoCategoria(k, 11), ' ' + c.nombre);
    fila.appendChild(s);
  }
  det.appendChild(fila);
  const nota = document.createElement('div');
  nota.className = 'leg-ev-nota';
  nota.textContent = 'Tamaño y brillo del halo = gravedad. El color de los países es su riesgo.';
  det.appendChild(nota);
  if (leg && leg.parentNode) leg.parentNode.insertBefore(det, leg.nextSibling);
  else document.body.appendChild(det);
}
