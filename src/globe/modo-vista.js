/**
 * AETHER Globe · modo de vista: NORMAL → FLIR → VISIÓN NOCTURNA.
 *
 * Desde el post-proceso de cine (postproceso.js) los dos modos son el
 * último paso de la cadena: se aplican sobre la imagen ya terminada, con el
 * bloom incluido, y en lugar del acabado de cine (grano, viñeta y
 * aberración), que en estos modos sobraría. Aquí solo queda el GLSL de cada
 * modo y el botón; el motor monta la cadena (también en el nivel de
 * calidad bajo, que no tiene post-proceso: entonces la escena se pinta en
 * un destino aparte solo para poder filtrarla).
 *
 *   FLIR       térmico «blanco caliente»: la luminancia se lleva a una
 *              paleta negro → violeta → rojo → ámbar → blanco, con grano y
 *              un poco de desenfoque de sensor.
 *   NOCTURNA   intensificador de imagen: verde fósforo, ganancia alta,
 *              grano, líneas de barrido y viñeta circular.
 *
 * Las etiquetas del canvas 2D no pasan por el shader; se tiñen con una
 * clase en <body> para que no desentonen.
 */
import { fijarVista } from './engine.js';
import { botonCapa } from './capas-ui.js';
import { GLSL_VISTA } from './vista-glsl.js';

export { GLSL_VISTA };

const MODOS = [
  { id: 'normal', texto: '◐ VISTA · NORMAL' },
  { id: 'flir', texto: '◐ VISTA · FLIR' },
  { id: 'nvg', texto: '◐ VISTA · NOCTURNA' },
];

let modo = 0;

function aplicar(b) {
  const m = MODOS[modo];
  b.textContent = m.texto;
  b.classList.toggle('active', m.id !== 'normal');
  b.setAttribute('aria-pressed', String(m.id !== 'normal'));
  document.body.classList.toggle('vista-flir', m.id === 'flir');
  document.body.classList.toggle('vista-nvg', m.id === 'nvg');
  fijarVista(m.id === 'flir' ? 1 : m.id === 'nvg' ? 2 : 0);
}

botonCapa({
  id: 'btn-modo-vista',
  texto: MODOS[0].texto,
  titulo: 'Modo de vista: normal, térmico FLIR o visión nocturna',
  orden: 9,
  alPulsar(b) { modo = (modo + 1) % MODOS.length; aplicar(b); },
});
