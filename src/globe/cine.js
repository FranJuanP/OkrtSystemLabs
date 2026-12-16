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
 *   Botón en las capas, o solo tras 60 s sin interacción. Recorrido sin
 *   fin hasta la primera interacción: cada plano (6–9 s, al azar) sale de
 *   un sorteo variado (cine-sorteo.js: mazo de grupos, peso por gravedad,
 *   sin repetir en 12 planos ni a menos de 1.500 km del anterior) sobre la
 *   reserva del momento: países CRÍTICOS y ALTOS, sucesos con coordenadas
 *   propias y las capas en vivo con datos frescos, aunque estén apagadas.
 *   Cada plano lo dirige cine-plano.js: franjas reales a 2,39:1, el suceso en un
 *   punto fuerte de los tercios con la cámara a 2,4–3,2 y en oblicuo,
 *   deriva lenta (órbita y dolly de 3°), fundido a negro entre planos
 *   lejanos y un único foco (engine.js, fijarCine). La interfaz se
 *   desvanece salvo el logotipo; el rótulo va en la franja inferior.
 *   Cualquier interacción lo termina.
 *
 * Con prefers-reduced-motion: sin intro, sin CINE automático y sin
 * órbita; el botón sigue funcionando y los vuelos son saltos.
 */
import {
  registerOnStart, registerBeforeFrame, fijarCamara, fijarSolDesfase, estadoCamara,
  setAutoRotate, flyTo, cancelarVuelo, sinMovimiento, COUNTRIES_DEDUP, fijarReticula,
  fijarCine, FOV_CAMARA, RISK_HEX,
} from './engine.js';
import { encuadre, deriva, conFundido, franjas } from './cine-plano.js';
import { botonCapa } from './capas-ui.js';
import { crearSorteo } from './cine-sorteo.js';
import { sucesosParaCine, rotuloEvento } from './eventos-capa.js';
import * as sismosVivos from './capa-sismos.js';
import * as incendiosVivos from './capa-incendios.js';
import * as ciberVivo from './capa-ciber.js';
import { iconoCategoria } from './categorias.js';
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

let cine = null;        // { i, temporizador, auto, desde, actual }
const sorteo = crearSorteo();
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

/** Velo negro para el fundido entre planos lejanos (debajo de las franjas). */
function velo() {
  let el = document.getElementById('cine-velo');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cine-velo';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

/** Alto de las franjas (2,39:1) en --cine-franja. */
function ajustarFranjas() {
  document.documentElement.style.setProperty('--cine-franja', franjas(innerWidth, innerHeight) + 'px');
}
ajustarFranjas();
window.addEventListener('resize', ajustarFranjas);

/** Rótulo de tercio inferior: categoría pequeña, título grande, lugar y fecha. */
function pintarRotulo(parada) {
  const el = rotulo();
  el.classList.remove('visible');
  let r;
  if (parada.punto) {
    r = rotuloEvento(parada.punto);
  } else if (parada.rotulo) {
    r = parada.rotulo;
  } else {
    r = {
      categoria: 'RIESGO ' + (ETIQUETA_NIVEL.get(parada.severity) || parada.severity || '').toUpperCase(),
      color: RISK_HEX[parada.severity] || '#00ffc8',
      titulo: parada.titulo || parada.id,
      lugar: 'Riesgo país',
      fecha: 'Índice AETHER',
    };
  }
  const cat = document.createElement('div');
  cat.className = 'cr-cat';
  // El icono de la leyenda (forma y color de la categoría) y el tipo.
  if (r.icono) cat.append(iconoCategoria(r.icono, 11), ' ');
  cat.append(r.categoria);
  cat.style.color = r.color;
  const tit = document.createElement('div');
  tit.className = 'cr-titulo';
  tit.textContent = r.titulo;
  const pie = document.createElement('div');
  pie.className = 'cr-pie';
  pie.textContent = [r.lugar, r.fecha].filter(Boolean).join(' · ');
  el.replaceChildren(cat, tit, pie);
}

/**
 * La reserva del momento: países CRÍTICOS y ALTOS, sucesos situados y las
 * capas en vivo con datos frescos. Se rehace antes de cada plano, así que
 * recoge cada actualización de datos. Una fuente que falle no tumba el resto.
 */
function reserva() {
  const out = COUNTRIES_DEDUP
    .filter((c) => c.risk === 'CRITICAL' || c.risk === 'HIGH')
    .map((c) => ({ id: c.iso, grupo: 'pais', lat: c.lat, lng: c.lng, severity: c.risk, titulo: c.name }));
  for (const f of [sucesosParaCine, sismosVivos.candidatosCine, incendiosVivos.candidatosCine, ciberVivo.candidatosCine]) {
    try { out.push(...f()); } catch (_e) { /* esa fuente, fuera de este plano */ }
  }
  return out;
}
/** Las capas apagadas no han descargado nada: que lo hagan (sin pintarse). */
function precargar() {
  for (const m of [sismosVivos, incendiosVivos, ciberVivo]) { try { m.precargarCine(); } catch (_e) { /* sin datos */ } }
}

/** El plano en curso: { parada, base: {rotY, z} cuando acaba el vuelo, t0, sentido }. */
let plano = null;

function siguiente() {
  if (!cine) return;
  clearTimeout(cine.temporizador);
  const anterior = cine.actual || null;
  sorteo.fijarReserva(reserva());
  const p = sorteo.siguiente();
  if (!p) { salirCine(); return; }
  const duracion = sorteo.duracion();
  const lado = cine.i % 2;
  cine.i += 1;
  cine.actual = p;
  const enc = encuadre(p, { ancho: innerWidth, alto: innerHeight, fov: FOV_CAMARA }, lado);
  plano = { parada: p, base: null, t0: 0, sentido: lado ? -1 : 1, encuadre: enc, duracion };
  rotulo().classList.remove('visible');
  const volar = () => {
    if (!cine) return;
    fijarCine(true, { iso: p.grupo === 'pais' ? p.id : null, evento: p.punto || null, marca: p.marca || null });
    pintarRotulo(p);
    flyTo(enc.lat, enc.lng, enc.z, {
      alTerminar() {
        // Base de la deriva: donde ha dejado el vuelo la cámara.
        if (plano && plano.parada === p) { const c = estadoCamara(); plano.base = { rotY: c.rotY, z: c.z }; plano.t0 = performance.now(); }
        velo().classList.remove('visible');
        if (cine) setTimeout(() => { if (cine) rotulo().classList.add('visible'); }, 250);
      },
    });
  };
  if (conFundido(anterior, p) && !sinMovimiento()) {
    // Planos lejanos: fundido a negro, salto cerca del destino y vuelo corto.
    velo().classList.add('visible');
    setTimeout(() => {
      if (!cine) return;
      fijarCamara({ rotX: Math.max(-1.35, Math.min(1.35, enc.lat * Math.PI / 180)), rotY: -Math.PI / 2 - (enc.lng + 12) * Math.PI / 180, z: enc.z + 0.3 });
      volar();
    }, 420);
  } else {
    volar();
  }
  cine.temporizador = setTimeout(siguiente, duracion);
}

export function entrarCine({ auto = false } = {}) {
  if (cine) return;
  precargar();
  sorteo.fijarReserva(reserva());
  if (!sorteo.reserva.length) return;
  document.getElementById('panel')?.classList.remove('open');
  document.getElementById('ev-ficha')?.classList.remove('open');
  cine = { i: 0, temporizador: null, auto, desde: performance.now(), actual: null };
  setAutoRotate(false);
  ajustarFranjas();
  document.body.classList.add('modo-cine');
  fijarReticula(0.04); // en CINE la retícula casi no se ve
  if (boton) { boton.classList.add('active'); boton.setAttribute('aria-pressed', 'true'); boton.textContent = '■ CINE'; }
  ultimoPuntero = null;
  siguiente();
}

export function salirCine() {
  if (!cine) return;
  clearTimeout(cine.temporizador);
  cine = null;
  cancelarVuelo();
  plano = null;
  fijarCine(false);
  setAutoRotate(true);
  document.body.classList.remove('modo-cine');
  fijarReticula(1);
  document.getElementById('cine-rotulo')?.classList.remove('visible');
  document.getElementById('cine-velo')?.classList.remove('visible');
  if (boton) { boton.classList.remove('active'); boton.setAttribute('aria-pressed', 'false'); boton.textContent = '▶ CINE'; }
}

export function enCine() { return !!cine; }

// Deriva lenta durante cada plano, cuando el vuelo ha terminado: órbita
// y dolly de unos 3° en lo que queda de plano (cine-plano.js).
registerBeforeFrame(() => {
  if (!cine || !plano || !plano.base || sinMovimiento() || estadoCamara().volando) return;
  const ahora = performance.now();
  const d = deriva((ahora - plano.t0) / (plano.duracion * 0.7), plano.sentido);
  fijarCamara({ rotY: plano.base.rotY + d.dRotY, z: plano.base.z + d.dZ });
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
  /** Diagnóstico (capturas): salta al plano siguiente. */
  siguiente() { if (cine) siguiente(); },
  /** Diagnóstico: el plano en curso, para saber cuándo está asentado. */
  get plano() {
    if (!cine || !plano) return null;
    return {
      id: plano.parada.id, encuadre: plano.encuadre, asentado: !!plano.base,
      rotulo: !!document.querySelector('#cine-rotulo.visible'),
      foco: plano.parada.punto ? { lat: plano.parada.lat, lng: plano.parada.lng } : { lat: plano.parada.lat, lng: plano.parada.lng },
    };
  },
});

/** Diagnóstico: el plano actual y la reserva, en __AETHER_GLOBE_DIAG__.cine. */
function diagCine() {
  const corto = (c) => ({ id: c.id, grupo: c.grupo, severity: c.severity, lat: c.lat, lng: c.lng });
  return {
    activo: !!cine,
    plano: cine && plano ? { ...corto(plano.parada), duracion: Math.round(plano.duracion), asentado: !!plano.base } : null,
    reserva: (cine ? sorteo.reserva : reserva()).map(corto),
    mazo: sorteo.mazo,
    historial: sorteo.historial,
  };
}
if (window.__AETHER_GLOBE_DIAG__) {
  Object.defineProperty(window.__AETHER_GLOBE_DIAG__, 'cine', { get: diagCine, configurable: true, enumerable: true });
}
