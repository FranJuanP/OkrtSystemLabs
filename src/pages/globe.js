/**
 * Entrada de aether-globe-v3.html (T12)
 *
 * Una sola entrada de módulo en lugar de doce <script> sueltos. El HTML no
 * llama a nada: los botones de filtro de arco se enganchan aquí, que es lo
 * que hacía globe-module-hardening.js buscando `window.setArcFilter`.
 */
import '../core/fonts.js';
import '../styles/globe.css';
import '../core/frame-buster.js';
import '../core/domain-notice.js';
import '../core/storage.js';
import '../core/visibility.js';
import '../core/mobile-viewport-fix.js';
import '../core/pwa-register.js';
// En movil o en la app instalada esta pagina se abre en la MISMA ventana;
// sin esto no habria forma de volver al panel.
import '../core/volver.js';

import '../globe/engine.js';
import '../globe/touch.js';
import '../globe/functional-boost.js';
import '../globe/eventos-capa.js';
// Capas en vivo, apagadas hasta que se activan, y el modo de vista.
import '../globe/capa-sismos.js';
import '../globe/capa-ciber.js';
import '../globe/capa-incendios.js';
import '../globe/modo-vista.js';
// Intro y modo CINE.
import '../globe/cine.js';
// Panel de incidencia de CINE (escucha cine:despegue / cine:llegada).
import '../globe/cine-incidencia-panel.js';
// Paneles de escritorio sin solapes (columna izquierda y leyenda).
import '../globe/paneles.js';
// Pantalla estrecha: los paneles en una hoja inferior plegable.
import '../globe/hoja-movil.js';

/* Los botones de filtro de arco los engancha el propio motor
   (bindArcControlButtons). Aquí se enganchaban otra vez, así que cada
   clic en GLOBAL llamaba dos veces a toggleGlobalMode y el modo volvía a
   quedar como estaba. */
