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
import {
  OPCIONES, alternar, leerURL, leerGuardada, cuentas, aplicar, CLAVE_ALMACEN,
} from './cine-filtro.js';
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

/* Selección de contenido (cine-filtro.js): null es TODO. La URL
   (?cine=sismos,incendios) manda sobre lo guardado. */
function seleccionInicial() {
  const url = leerURL(location.search);
  if (url !== undefined) return url;
  try { return leerGuardada(localStorage.getItem(CLAVE_ALMACEN)); } catch (_e) { return null; }
}
let seleccion = seleccionInicial();
function guardarSeleccion() {
  try {
    if (seleccion) localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(seleccion));
    else localStorage.removeItem(CLAVE_ALMACEN);
  } catch (_e) { /* sin almacenamiento: vale para esta visita */ }
}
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
function pintarRotulo(parada, aviso = null) {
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
  // La selección se ha quedado sin datos: se dice en el pie de este plano.
  if (aviso) { pie.textContent = aviso; pie.classList.add('cr-aviso'); }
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
  const filtro = aplicar(seleccion, reserva());
  let aviso = null;
  if (filtro.aviso) {
    // Lo elegido no tiene datos ahora: TODO, sin parar (lo guardado no cambia).
    aviso = filtro.aviso;
    seleccion = null;
    sorteo.reiniciarMazo();
    pintarMenu();
  }
  sorteo.fijarReserva(filtro.reserva);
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
    pintarRotulo(p, aviso);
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
  sorteo.fijarReserva(aplicar(seleccion, reserva()).reserva);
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
    if (e.target && e.target.closest && e.target.closest('#btn-cine, .cine-partido')) return;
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
  if (menuAbierto()) return;
  if (performance.now() - ultimaInteraccion >= INACTIVIDAD_MS) entrarCine({ auto: true });
}, 1000);

boton = botonCapa({
  id: 'btn-cine',
  texto: '▶ CINE',
  titulo: 'Modo CINE: recorrido por los sucesos más graves. Cualquier interacción lo detiene',
  orden: 10,
  alPulsar() { if (cine) salirCine(); else entrarCine(); },
});

/* ── Selector de contenido: botón partido con desplegable ──────────── */

let flecha = null;
let menu = null;
let refresco = null;

function menuAbierto() { return !!menu && !menu.hidden; }

function montarSelector() {
  if (!boton) return;
  const partido = document.createElement('span');
  partido.className = 'cine-partido';
  boton.replaceWith(partido);
  boton.classList.add('cine-principal');
  partido.dataset.orden = boton.dataset.orden;
  flecha = document.createElement('button');
  flecha.type = 'button';
  flecha.id = 'btn-cine-menu';
  flecha.className = 'arc-fbtn cv-btn cine-flecha';
  flecha.textContent = '▾';
  flecha.title = 'Qué enseña CINE';
  flecha.setAttribute('aria-label', 'Contenido de CINE');
  flecha.setAttribute('aria-haspopup', 'menu');
  flecha.setAttribute('aria-expanded', 'false');
  flecha.setAttribute('aria-controls', 'cine-menu');
  menu = document.createElement('div');
  menu.id = 'cine-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Contenido de CINE');
  menu.hidden = true;
  for (const o of OPCIONES) {
    const it = document.createElement('div');
    it.setAttribute('role', 'menuitemcheckbox');
    it.tabIndex = -1;
    it.dataset.clave = o.clave;
    it.className = 'cm-op';
    const casilla = document.createElement('span');
    casilla.className = 'cm-casilla';
    casilla.setAttribute('aria-hidden', 'true');
    const ico = document.createElement('span');
    ico.className = 'cm-ico';
    if (o.icono) ico.appendChild(iconoCategoria(o.icono, 10));
    else if (o.clave === 'pais') { ico.textContent = '●'; ico.style.color = RISK_HEX.CRITICAL; }
    else ico.textContent = '✦';
    const nom = document.createElement('span');
    nom.className = 'cm-nombre';
    nom.textContent = o.nombre;
    const num = document.createElement('span');
    num.className = 'cm-num';
    it.append(casilla, ico, nom, num);
    it.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); elegir(o.clave); });
    menu.appendChild(it);
  }
  partido.append(boton, flecha, menu);
  flecha.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (menuAbierto()) cerrarMenu(); else abrirMenu();
  });
  flecha.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrirMenu(e.key === 'ArrowUp' ? -1 : 0); }
  });
  menu.addEventListener('keydown', teclaMenu);
  document.addEventListener('pointerdown', (e) => { if (menuAbierto() && !partido.contains(e.target)) cerrarMenu(false); }, true);
  pintarMenu();
}

const opcionesMenu = () => (menu ? [...menu.querySelectorAll('[role="menuitemcheckbox"]')] : []);

function pintarMenu() {
  if (!menu) return;
  const n = cuentas(reserva());
  for (const it of opcionesMenu()) {
    const o = OPCIONES.find((x) => x.clave === it.dataset.clave);
    const marcada = o.clave === 'todo' ? !seleccion : !!seleccion && seleccion.includes(o.grupo);
    const cuantos = n[o.clave === 'todo' ? 'todo' : o.grupo] || 0;
    const sin = cuantos === 0 && !marcada;
    it.setAttribute('aria-checked', String(marcada));
    it.setAttribute('aria-disabled', String(sin));
    it.classList.toggle('cm-sin', sin);
    it.querySelector('.cm-num').textContent = cuantos ? String(cuantos) : 'sin datos';
  }
  if (flecha) flecha.classList.toggle('filtrado', !!seleccion);
}

function abrirMenu(foco = 0) {
  if (!menu) return;
  precargar();
  pintarMenu();
  menu.hidden = false;
  flecha.setAttribute('aria-expanded', 'true');
  clearInterval(refresco);
  refresco = setInterval(pintarMenu, 2000); // las capas apagadas llegan al rato
  const ops = opcionesMenu().filter((x) => x.getAttribute('aria-disabled') !== 'true');
  (foco < 0 ? ops[ops.length - 1] : ops[0])?.focus();
}

function cerrarMenu(volverFoco = true) {
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  clearInterval(refresco);
  flecha.setAttribute('aria-expanded', 'false');
  if (volverFoco) flecha.focus();
}

function elegir(clave) {
  const it = menu && menu.querySelector(`[data-clave="${clave}"]`);
  if (it && it.getAttribute('aria-disabled') === 'true') return;
  seleccion = alternar(seleccion, clave);
  guardarSeleccion();
  // Desde el plano siguiente: el actual no se corta; el mazo se rehace.
  sorteo.reiniciarMazo();
  pintarMenu();
}

function teclaMenu(e) {
  const ops = opcionesMenu();
  const i = ops.indexOf(document.activeElement);
  const mover = (d) => {
    for (let k = 1; k <= ops.length; k++) {
      const j = (i + d * k + ops.length * 2) % ops.length;
      if (ops[j].getAttribute('aria-disabled') !== 'true') { ops[j].focus(); return; }
    }
  };
  if (e.key === 'ArrowDown') { e.preventDefault(); mover(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
  else if (e.key === 'Home') { e.preventDefault(); ops.find((x) => x.getAttribute('aria-disabled') !== 'true')?.focus(); }
  else if (e.key === 'End') { e.preventDefault(); [...ops].reverse().find((x) => x.getAttribute('aria-disabled') !== 'true')?.focus(); }
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (i >= 0) elegir(ops[i].dataset.clave); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarMenu(); }
  else if (e.key === 'Tab') { cerrarMenu(false); }
}

montarSelector();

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
    seleccion: seleccion ? seleccion.slice() : null,
    historial: sorteo.historial,
  };
}
if (window.__AETHER_GLOBE_DIAG__) {
  Object.defineProperty(window.__AETHER_GLOBE_DIAG__, 'cine', { get: diagCine, configurable: true, enumerable: true });
}
