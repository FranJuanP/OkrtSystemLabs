/**
 * AETHER Globe · maqueta de los paneles en escritorio, sin solapes.
 *
 * Columna izquierda, de arriba abajo: FILTRO DE CONEXIONES (#arc-controls),
 * HOTSPOTS PRIORITARIOS con EVENTOS RECIENTES a continuación en el mismo
 * panel (#desktop-hotspots, con desplazamiento interno si no cabe) y NIVEL
 * DE RIESGO (#leg) anclado abajo. Antes PRIORITARIOS tenía la parte de
 * arriba fija y crecía sin límite, así que en portátiles caía encima de
 * NIVEL DE RIESGO y de la leyenda.
 *
 * Si la altura no da para todo, se pliegan bloques (queda su título, que
 * se puede pulsar para desplegarlo) en este orden: eventos recientes, nivel
 * de riesgo y, el último, hotspots.
 *
 * La leyenda de categorías va abajo a la derecha, encima de las ayudas
 * (ARRASTRAR · SCROLL · CLICK): eso lo hace leyenda.js con el CSS.
 */
import { ESCRITORIO, ORDEN_PLIEGUE, pliegues } from './paneles-pliegue.js';

const MARGEN_ABAJO = 28;
const HUECO = 14;

const $ = (s) => document.querySelector(s);
/** Los que el usuario ha desplegado a mano no se vuelven a plegar solos. */
const aMano = new Set();

function titulo(bloque) {
  return bloque && bloque.querySelector(':scope > .dh-title, :scope > .gh-title, :scope > .lt');
}

/** Hace pulsable el título de cada bloque plegable. */
function prepararTitulo(sel) {
  const b = $(sel), t = titulo(b);
  if (!t || t.dataset.plegable) return;
  t.dataset.plegable = '1';
  t.setAttribute('role', 'button');
  t.tabIndex = 0;
  t.setAttribute('aria-expanded', 'true');
  const alternar = () => {
    const plegado = b.classList.contains('plegado');
    if (plegado) aMano.add(sel); else aMano.delete(sel);
    b.classList.toggle('plegado', !plegado);
    b.classList.toggle('desplegado-a-mano', plegado);
    t.setAttribute('aria-expanded', String(plegado));
    programar();
  };
  t.addEventListener('click', (e) => { e.stopPropagation(); alternar(); });
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(); } });
}

const mq = matchMedia(ESCRITORIO);

function limpiar() {
  for (const sel of ORDEN_PLIEGUE) $(sel)?.classList.remove('plegado');
  const dh = $('#desktop-hotspots');
  if (dh) { dh.style.top = ''; dh.style.maxHeight = ''; }
}

/** La leyenda, encima de las ayudas de abajo a la derecha (o en su sitio si no se ven). */
function situarLeyenda() {
  const hint = $('#hint');
  const visible = hint && hint.offsetParent !== null && getComputedStyle(hint).display !== 'none';
  const abajo = visible ? Math.round(innerHeight - hint.getBoundingClientRect().top) + 10 : MARGEN_ABAJO;
  document.documentElement.style.setProperty('--leyenda-abajo', abajo + 'px');
}

function maquetar() {
  situarLeyenda();
  const dh = $('#desktop-hotspots'), leg = $('#leg'), arc = $('#arc-controls');
  // Fuera de escritorio (o con la hoja de pantalla estrecha) manda el CSS.
  if (!mq.matches || !dh || !leg || !arc || document.body.classList.contains('globo-estrecho')) { limpiar(); return; }
  for (const sel of ORDEN_PLIEGUE) prepararTitulo(sel);
  const arriba = Math.round(arc.getBoundingClientRect().bottom) + HUECO;
  const disponible = innerHeight - MARGEN_ABAJO - arriba;

  // Alturas naturales de cada bloque, abierto y plegado.
  dh.style.maxHeight = '';
  const medir = (sel) => {
    const b = $(sel);
    if (!b || b.offsetParent === null && sel !== '#globe-hotspots') return null;
    const antes = b.classList.contains('plegado');
    b.classList.remove('plegado');
    const abierto = b.offsetHeight;
    b.classList.add('plegado');
    const plegado = b.offsetHeight;
    b.classList.toggle('plegado', antes);
    return { abierto, plegado };
  };
  const ev = medir('#globe-hotspots'), rg = medir('#leg');
  // Hotspots sin los eventos recientes (van dentro): lo suyo propio.
  for (const s of ORDEN_PLIEGUE) $(s)?.classList.remove('plegado');
  const dhAbierto = dh.offsetHeight - (ev ? ev.abierto : 0);
  dh.classList.add('plegado');
  const dhPlegado = dh.offsetHeight;
  dh.classList.remove('plegado');
  const altos = { '#desktop-hotspots': { abierto: dhAbierto, plegado: dhPlegado }, '#leg': rg || { abierto: 0, plegado: 0 } };
  if (ev && ev.abierto > 0) altos['#globe-hotspots'] = ev;
  const plegados = pliegues(altos, disponible - HUECO);
  for (const sel of ORDEN_PLIEGUE) {
    const b = $(sel); if (!b) continue;
    const p = plegados.has(sel) && !aMano.has(sel);
    b.classList.toggle('plegado', p);
    const t = titulo(b); if (t) t.setAttribute('aria-expanded', String(!p));
  }
  dh.style.top = arriba + 'px';
  // Lo que no quepa se desplaza dentro del panel; NIVEL DE RIESGO, debajo.
  dh.style.maxHeight = Math.max(60, disponible - HUECO - leg.offsetHeight) + 'px';
}

let pendiente = false;
function programar() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => { pendiente = false; maquetar(); });
}

addEventListener('resize', programar);
mq.addEventListener('change', programar);
// Las listas se rellenan cuando llegan los datos.
const obs = new MutationObserver(programar);
for (const id of ['desktop-hotspots', 'leg']) { const el = document.getElementById(id); if (el) obs.observe(el, { childList: true, subtree: true }); }
programar();
