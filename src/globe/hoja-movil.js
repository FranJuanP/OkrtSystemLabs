/**
 * AETHER Globe · hoja inferior en pantalla estrecha (< 768 px).
 *
 * En un móvil los paneles tapaban el globo. Por debajo de 768 px el globo
 * ocupa la pantalla y los paneles pasan a una hoja inferior plegable con
 * pestañas: FILTROS (conexiones y capas en vivo), HOTSPOTS (prioritarios),
 * EVENTOS (recientes) y LEYENDA (categorías y nivel de riesgo). Plegada por
 * defecto: solo el asa y los contadores CRÍTICO / ALTO / MEDIO / BAJO.
 *
 * Los paneles no se copian: se mueven a la hoja y vuelven a su sitio (un
 * marcador en el DOM) al ensanchar la ventana, así siguen funcionando sus
 * módulos. En CINE la hoja se desvanece con el resto de la interfaz
 * (globe.css: todo hijo de <body> salvo el lienzo y el rótulo).
 */
import { aislarDelGlobo } from './capas-ui.js';

export const ANCHO_ESTRECHO = 767;
const CONSULTA = `(max-width: ${ANCHO_ESTRECHO}px)`;

/** Pestañas y lo que llevan, en orden. */
export const PESTANAS = [
  { id: 'filtros', nombre: 'FILTROS', piezas: ['#arc-controls', '#capas-vivas'] },
  { id: 'hotspots', nombre: 'HOTSPOTS', piezas: ['#desktop-hotspots'] },
  { id: 'eventos', nombre: 'EVENTOS', piezas: ['#globe-hotspots'] },
  { id: 'leyenda', nombre: 'LEYENDA', piezas: ['#leg', '#leg-eventos'] },
];

let hoja = null;
let activa = 'filtros';
/** pieza → marcador de su sitio original. */
const sitios = new Map();

function crear() {
  hoja = document.createElement('section');
  hoja.id = 'hoja-movil';
  hoja.className = 'plegada';
  hoja.setAttribute('aria-label', 'Paneles del globo');

  const asa = document.createElement('button');
  asa.type = 'button';
  asa.id = 'hoja-asa';
  asa.setAttribute('aria-expanded', 'false');
  asa.setAttribute('aria-controls', 'hoja-cuerpo');
  asa.setAttribute('aria-label', 'Mostrar paneles');
  const barra = document.createElement('span');
  barra.className = 'hoja-barra';
  barra.setAttribute('aria-hidden', 'true');
  const contadores = document.createElement('span');
  contadores.className = 'hoja-contadores';
  asa.append(barra, contadores);
  asa.addEventListener('click', () => plegar(!hoja.classList.contains('plegada')));

  const cuerpo = document.createElement('div');
  cuerpo.id = 'hoja-cuerpo';
  cuerpo.hidden = true;
  const lista = document.createElement('div');
  lista.className = 'hoja-pestanas';
  lista.setAttribute('role', 'tablist');
  lista.setAttribute('aria-label', 'Paneles');
  for (const p of PESTANAS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'hoja-t-' + p.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'hoja-p-' + p.id);
    b.textContent = p.nombre;
    b.addEventListener('click', () => elegir(p.id));
    lista.appendChild(b);
    const panel = document.createElement('div');
    panel.id = 'hoja-p-' + p.id;
    panel.className = 'hoja-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', b.id);
    cuerpo.appendChild(panel);
  }
  lista.addEventListener('keydown', (e) => {
    const i = PESTANAS.findIndex((p) => p.id === activa);
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const sig = PESTANAS[(i + d + PESTANAS.length) % PESTANAS.length];
    elegir(sig.id);
    document.getElementById('hoja-t-' + sig.id).focus();
  });
  cuerpo.prepend(lista);
  hoja.append(asa, cuerpo);
  // Tocar o desplazar dentro de la hoja no gira ni pulsa el globo.
  aislarDelGlobo(hoja);
  document.body.appendChild(hoja);
}

/** Pliega (true) o despliega (false). */
export function plegar(si) {
  if (!hoja) return;
  hoja.classList.toggle('plegada', si);
  const asa = document.getElementById('hoja-asa');
  asa.setAttribute('aria-expanded', String(!si));
  asa.setAttribute('aria-label', si ? 'Mostrar paneles' : 'Ocultar paneles');
  document.getElementById('hoja-cuerpo').hidden = si;
  if (!si) colocar();
}

function elegir(id) {
  activa = id;
  for (const p of PESTANAS) {
    const sel = p.id === id;
    const t = document.getElementById('hoja-t-' + p.id);
    t.setAttribute('aria-selected', String(sel));
    t.tabIndex = sel ? 0 : -1;
    document.getElementById('hoja-p-' + p.id).hidden = !sel;
  }
}

/** Mueve a la hoja las piezas que ya existen (algunas llegan más tarde). */
function colocar() {
  if (!hoja) return;
  for (const p of PESTANAS) {
    const panel = document.getElementById('hoja-p-' + p.id);
    for (const sel of p.piezas) {
      const el = document.querySelector(sel);
      if (!el || panel.contains(el)) continue;
      if (!sitios.has(el)) {
        const marca = document.createComment('sitio de ' + sel);
        el.parentNode.insertBefore(marca, el);
        sitios.set(el, marca);
      }
      panel.appendChild(el);
    }
  }
  // Los contadores van siempre a la vista, en el asa.
  const stats = document.getElementById('stats');
  const cont = hoja.querySelector('.hoja-contadores');
  if (stats && !cont.contains(stats)) {
    if (!sitios.has(stats)) {
      const marca = document.createComment('sitio de #stats');
      stats.parentNode.insertBefore(marca, stats);
      sitios.set(stats, marca);
    }
    cont.appendChild(stats);
  }
}

/** Devuelve cada pieza a su sitio. */
function devolver() {
  for (const [el, marca] of sitios) {
    if (marca.parentNode) marca.parentNode.insertBefore(el, marca);
    marca.remove();
  }
  sitios.clear();
}

/** Alto de la hoja plegada, para lo que se apoya encima (panel de CIBER). */
function medirAlto() {
  if (!hoja || hoja.hidden) return;
  const asa = document.getElementById('hoja-asa');
  document.documentElement.style.setProperty('--hoja-alto', Math.round(asa.getBoundingClientRect().height) + 'px');
}
addEventListener('resize', () => requestAnimationFrame(medirAlto));

function aplicar(estrecha) {
  document.body.classList.toggle('globo-estrecho', estrecha);
  if (estrecha) {
    if (!hoja) { crear(); elegir(activa); }
    hoja.hidden = false;
    colocar();
    requestAnimationFrame(medirAlto);
  } else if (hoja) {
    plegar(true);
    devolver();
    hoja.hidden = true;
  }
}

/** ¿Va en la hoja? (functional-boost.js decide dónde poner EVENTOS RECIENTES). */
export const enHoja = () => !!hoja && !hoja.hidden;

const mq = matchMedia(CONSULTA);
aplicar(mq.matches);
mq.addEventListener('change', (e) => aplicar(e.matches));
// Leyenda y eventos recientes se crean cuando llegan los datos.
let pendiente = false;
const obs = new MutationObserver(() => {
  if (!enHoja() || pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => { pendiente = false; colocar(); });
});
obs.observe(document.body, { childList: true, subtree: true });
