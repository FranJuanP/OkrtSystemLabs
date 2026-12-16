/**
 * AETHER Globe · puesta en escena: intro y modo CINE.
 *
 * INTRO (unos 4 s, una vez por sesión)
 *   La cámara llega desde el espacio y el sol sale por el limbo: el globo
 *   empieza lejos y a contraluz y se acerca mientras el sol gira hasta su
 *   sitio. Un clic, una tecla, la rueda o un toque la terminan al instante.
 *   Se marca en sessionStorage (dentro de try/catch: en modo privado puede
 *   fallar, y entonces la intro simplemente se repite).
 *
 * CINE
 *   Botón en las capas, o solo tras 60 s sin interacción. Recorre de 5 a 8
 *   sucesos, los más graves (cine-orden.js), con flyTo y planos de unos 7 s
 *   con una órbita lenta, y la ficha del suceso como rótulo inferior, con
 *   franjas de cine arriba y abajo. Cualquier interacción lo termina.
 *
 * Con prefers-reduced-motion: sin intro, sin CINE automático y sin
 * órbita; el botón sigue funcionando y los vuelos son saltos.
 */
import {
  registerOnStart, registerBeforeFrame, fijarCamara, fijarSolDesfase, estadoCamara,
  setAutoRotate, flyTo, cancelarVuelo, sinMovimiento, COUNTRIES_DEDUP, fijarReticula,
} from './engine.js';
import { botonCapa } from './capas-ui.js';
import { ordenarRecorrido, PLANO_MS } from './cine-orden.js';
import { sucesosParaCine, cabeceraEvento } from './eventos-capa.js';
import { NIVELES } from '../core/scoring.js';

const INTRO_MS = 4000;
const CLAVE_INTRO = 'aether.globo.intro';
const INACTIVIDAD_MS = 60000;
const ETIQUETA_NIVEL = new Map(NIVELES.map((n) => [n.clave, n.etiqueta]));

/* ── Intro ──────────────────────────────────────────────────────────── */

let intro = null; // { t0, desde, hasta }

function introVista() {
  try { return sessionStorage.getItem(CLAVE_INTRO) === '1'; } catch (_e) { return false; }
}
function marcarIntro() {
  try { sessionStorage.setItem(CLAVE_INTRO, '1'); } catch (_e) { /* sin almacenamiento: se repetirá */ }
}

const salida = (u) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;

function terminarIntro() {
  if (!intro) return;
  const { hasta } = intro;
  intro = null;
  fijarCamara(hasta);
  fijarSolDesfase(0);
  setAutoRotate(true);
  for (const ev of EVENTOS_INTERACCION) window.removeEventListener(ev, terminarIntro, true);
}

const EVENTOS_INTERACCION = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

registerOnStart(() => {
  if (sinMovimiento() || introVista()) return;
  marcarIntro();
  const c = estadoCamara();
  const hasta = { rotX: c.rotX, rotY: c.rotY, z: c.z };
  intro = { t0: performance.now(), hasta, desde: { rotX: c.rotX + 0.35, rotY: c.rotY - 1.1, z: 14 } };
  setAutoRotate(false);
  fijarCamara(intro.desde);
  fijarSolDesfase(-1.9);
  // En captura: el clic que la salta sigue llegando al globo.
  for (const ev of EVENTOS_INTERACCION) window.addEventListener(ev, terminarIntro, { capture: true, passive: true });
});

registerBeforeFrame(() => {
  if (!intro) return;
  const u = (performance.now() - intro.t0) / INTRO_MS;
  if (u >= 1) { terminarIntro(); return; }
  const e = salida(u);
  const { desde, hasta } = intro;
  fijarCamara({
    rotX: desde.rotX + (hasta.rotX - desde.rotX) * e,
    rotY: desde.rotY + (hasta.rotY - desde.rotY) * e,
    z: desde.z + (hasta.z - desde.z) * e,
  });
  // El sol, algo más lento que la cámara: sale por el limbo al final.
  fijarSolDesfase(-1.9 * (1 - salida(u * 0.85)));
});

/* ── CINE ───────────────────────────────────────────────────────────── */

let cine = null;        // { paradas, i, temporizador, auto, desde }
let boton = null;
let ultimaInteraccion = performance.now();
let ultimoPuntero = null;

function rotulo() {
  let el = document.getElementById('cine-rotulo');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cine-rotulo';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

function pintarRotulo(parada) {
  const el = rotulo();
  el.classList.remove('visible');
  el.replaceChildren();
  if (parada.punto) {
    const { cab, titulo, meta } = cabeceraEvento(parada.punto);
    el.append(cab, titulo, meta);
  } else {
    const cab = document.createElement('div');
    cab.className = 'evf-cab';
    const sev = document.createElement('span');
    sev.className = 'evf-sev evf-sev-' + String(parada.severity || '').toLowerCase();
    sev.textContent = 'RIESGO ' + (ETIQUETA_NIVEL.get(parada.severity) || parada.severity || '').toUpperCase();
    cab.append(sev);
    const titulo = document.createElement('div');
    titulo.className = 'evf-titulo';
    titulo.textContent = parada.titulo || parada.id;
    const meta = document.createElement('div');
    meta.className = 'evf-meta';
    meta.textContent = 'País de mayor riesgo · AETHER';
    el.append(cab, titulo, meta);
  }
  // Aparece cuando el vuelo ya va avanzado.
  setTimeout(() => { if (cine) el.classList.add('visible'); }, 700);
}

function paradas() {
  const relleno = COUNTRIES_DEDUP
    .filter((c) => c.risk === 'CRITICAL' || c.risk === 'HIGH')
    .map((c) => ({ id: c.iso, lat: c.lat, lng: c.lng, severity: c.risk, titulo: c.name, score: c.score }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  let sucesos = [];
  try { sucesos = sucesosParaCine(); } catch (_e) { sucesos = []; }
  return ordenarRecorrido(sucesos, relleno);
}

function siguiente() {
  if (!cine) return;
  const p = cine.paradas[cine.i % cine.paradas.length];
  cine.i += 1;
  pintarRotulo(p);
  flyTo(p.lat, p.lng, 2.25);
  cine.temporizador = setTimeout(siguiente, PLANO_MS);
}

export function entrarCine({ auto = false } = {}) {
  if (cine) return;
  const lista = paradas();
  if (!lista.length) return;
  document.getElementById('panel')?.classList.remove('open');
  document.getElementById('ev-ficha')?.classList.remove('open');
  cine = { paradas: lista, i: 0, temporizador: null, auto, desde: performance.now() };
  setAutoRotate(false);
  document.body.classList.add('modo-cine');
  fijarReticula(0.08); // en CINE la retícula casi no se ve
  if (boton) { boton.classList.add('active'); boton.setAttribute('aria-pressed', 'true'); boton.textContent = '■ CINE'; }
  ultimoPuntero = null;
  siguiente();
}

export function salirCine() {
  if (!cine) return;
  clearTimeout(cine.temporizador);
  cine = null;
  cancelarVuelo();
  setAutoRotate(true);
  document.body.classList.remove('modo-cine');
  fijarReticula(1);
  document.getElementById('cine-rotulo')?.classList.remove('visible');
  if (boton) { boton.classList.remove('active'); boton.setAttribute('aria-pressed', 'false'); boton.textContent = '▶ CINE'; }
}

export function enCine() { return !!cine; }

// Órbita lenta durante cada plano, cuando el vuelo ha terminado.
let ultimoFotograma = performance.now();
registerBeforeFrame(() => {
  const ahora = performance.now();
  const dt = Math.min(0.1, (ahora - ultimoFotograma) / 1000);
  ultimoFotograma = ahora;
  if (!cine || sinMovimiento() || estadoCamara().volando) return;
  fijarCamara({ rotY: estadoCamara().rotY + 0.035 * dt });
});

// Cualquier interacción saca de CINE (salvo en los primeros 400 ms, que
// es el propio clic del botón) y reinicia la cuenta de inactividad.
function interaccion(e) {
  if (e.type === 'mousemove' || e.type === 'pointermove') {
    const p = { x: e.clientX, y: e.clientY };
    const lejos = ultimoPuntero && Math.hypot(p.x - ultimoPuntero.x, p.y - ultimoPuntero.y) > 8;
    if (!ultimoPuntero) ultimoPuntero = p;
    if (!lejos) return;
    ultimoPuntero = p;
  }
  ultimaInteraccion = performance.now();
  if (cine && performance.now() - cine.desde > 400) {
    if (e.target && e.target.closest && e.target.closest('#btn-cine')) return;
    salirCine();
  }
}
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) {
  window.addEventListener(ev, interaccion, { capture: true, passive: true });
}

// CINE automático tras 60 s sin tocar nada, con la página a la vista y sin
// paneles abiertos.
setInterval(() => {
  if (cine || sinMovimiento() || document.hidden || intro) return;
  if (document.getElementById('panel')?.classList.contains('open')) return;
  if (document.getElementById('ev-ficha')?.classList.contains('open')) return;
  if (performance.now() - ultimaInteraccion >= INACTIVIDAD_MS) entrarCine({ auto: true });
}, 1000);

boton = botonCapa({
  id: 'btn-cine',
  texto: '▶ CINE',
  titulo: 'Modo CINE: recorrido por los sucesos más graves. Cualquier interacción lo detiene',
  orden: 10,
  alPulsar() { if (cine) salirCine(); else entrarCine(); },
});

window.__AETHER_CINE__ = Object.freeze({
  entrar: entrarCine, salir: salirCine, enCine,
  get paradas() { return cine ? cine.paradas.map((p) => p.id) : paradas().map((p) => p.id); },
});
