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
 *   deriva lenta (órbita y dolly de 3°) y un único foco (engine.js,
 *   fijarCine). Entre planos no hay fundido ni corte: un solo vuelo de
 *   cámara por el círculo máximo (cine-vuelo.js), que sale con la deriva
 *   del plano que acaba y entra con la del siguiente; a mitad de vuelo el
 *   rótulo cambia en fundido cruzado y en el último cuarto el foco pasa al
 *   suceso nuevo. El plano (6–9 s) se cuenta desde que llega el vuelo.
 *   La interfaz se desvanece salvo el logotipo; el rótulo va en la franja
 *   inferior. Cualquier interacción lo termina.
 *   Contrato con el panel de incidencia (cine-incidencia-panel.js): en
 *   window, «cine:despegue» (detail { desde, hacia }) al decidir el plano
 *   siguiente, y el vuelo sale PLIEGUE_MS después (el panel ya plegado);
 *   «cine:llegada» (detail { suceso }) al llegar; «cine:fin» al salir.
 *
 * Fuera del escritorio (cine-formato.js) la distancia sale de la geometría
 * de la vista; en vertical, franjas finas, rótulo compacto y el panel
 * encima o debajo del marcador. Al girar el dispositivo o redimensionar,
 * el plano en curso se reencuadra en REENCUADRE_MS sin corte (la deriva
 * sigue); un vuelo en curso llega a su destino y se reencuadra al llegar.
 *
 * Con prefers-reduced-motion: sin intro, sin CINE automático y sin
 * órbita; el botón sigue funcionando y los vuelos son saltos (en CINE,
 * con un fundido cruzado muy breve del rótulo, sin oscurecer la imagen).
 */
import {
  registerOnStart, registerBeforeFrame, fijarCamara, fijarSolDesfase, estadoCamara,
  setAutoRotate, cancelarVuelo, sinMovimiento, COUNTRIES_DEDUP, fijarReticula,
  fijarCine, FOV_CAMARA, RISK_HEX, volarCine,
} from './engine.js';
import { encuadre, velocidadDeriva, franjas } from './cine-plano.js';
import { rotacionPara, desenrollar, easeInOutCubic } from './camara.js';
import { formato } from './cine-formato.js';
import { botonCapa } from './capas-ui.js';
import { crearSorteo, fechaUTC } from './cine-sorteo.js';
import { reservaActual, antiguedad, esViejo } from './cine-actualidad.js';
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

/** Opción de las pruebas automáticas (window.__AETHER_PRUEBAS__); por defecto, no bajo webdriver. */
function enPruebas(clave) {
  const op = window.__AETHER_PRUEBAS__ && window.__AETHER_PRUEBAS__[clave];
  return typeof op === 'boolean' ? op : !navigator.webdriver;
}
registerOnStart(() => {
  // Bajo webdriver, sin intro (una prueba que la quiera: { intro: true }).
  if (sinMovimiento() || introVista() || !enPruebas('intro')) return;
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
/**
 * Reloj de la actualidad de CINE. En las e2e se fija con
 * window.__AETHER_AHORA_CINE__ (ms) para que los datos de fixture no
 * caduquen con los días; en la web, la hora real.
 */
export function ahoraCine() {
  const t = typeof window !== 'undefined' && window.__AETHER_AHORA_CINE__;
  return Number.isFinite(t) ? t : Date.now();
}
const sorteo = crearSorteo({ ahora: ahoraCine });
/** Ampliación de la ventana de actualidad de la última reserva (1, 2 o 4). */
let ampliacion = 1;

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

/** La vista de ahora, para el encuadre. */
const vistaActual = () => ({ ancho: innerWidth, alto: innerHeight, fov: FOV_CAMARA });

/**
 * Alto de las franjas en --cine-franja (2,39:1, o finas en vertical) y el
 * formato en el body: cine-vertical, cine-compacto (rótulo en 2 líneas) y
 * cine-<escritorio|tableta|movil>.
 */
function ajustarFranjas() {
  document.documentElement.style.setProperty('--cine-franja', franjas(innerWidth, innerHeight) + 'px');
  const f = formato(innerWidth, innerHeight, FOV_CAMARA);
  const b = document.body;
  if (!b) return;
  b.classList.toggle('cine-vertical', f.vertical && !f.escritorio);
  // Rótulo en 2 líneas: en vertical y donde la franja no da para 3 (< 64 px).
  b.classList.toggle('cine-compacto', !f.escritorio && (f.vertical || franjas(innerWidth, innerHeight) < 64));
  for (const c of ['escritorio', 'tableta', 'movil']) b.classList.toggle('cine-' + c, f.clase === c);
}
ajustarFranjas();
window.addEventListener('resize', () => { ajustarFranjas(); reencuadrar(); });

/**
 * Rótulo de tercio inferior: categoría pequeña, título grande, lugar y
 * fecha. Cada rótulo es una capa nueva que entra en fundido cruzado sobre
 * la anterior (solo el texto: la imagen no se toca).
 */
function pintarRotulo(parada, aviso = null) {
  const el = rotulo();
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
      fecha: 'Índice TAU’RI',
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
  // Antigüedad delante, en todos los formatos: «hace 1 h · Lugar · fecha»
  // (si no cabe, la elipsis corta el final, nunca la antigüedad); en ámbar
  // si pasa de 72 h (solo por la ampliación de la ventana).
  const ahora = ahoraCine();
  const t = parada.actualidad;
  const partes = [];
  if (parada.grupo === 'pais') partes.push(r.lugar, r.fecha);
  else partes.push(r.lugar);
  if (Number.isFinite(t)) {
    const edad = document.createElement('span');
    edad.className = 'cr-edad' + (esViejo(t, ahora) ? ' cr-viejo' : '');
    edad.textContent = (parada.grupo === 'pais' ? 'último suceso ' : '') + antiguedad(t, ahora);
    pie.append(edad, [...partes, fechaUTC(t)].filter(Boolean).map((x) => ' · ' + x).join(''));
  } else {
    if (parada.grupo !== 'pais' && r.fecha) partes.push(r.fecha);
    pie.append(partes.filter(Boolean).join(' · '));
  }
  // La selección se ha quedado sin datos: se dice en el pie de este plano.
  if (aviso) { pie.textContent = aviso; pie.classList.add('cr-aviso'); }
  const capa = document.createElement('div');
  capa.className = 'cr-capa';
  capa.append(cat, tit, pie);
  // Solo entra por la ampliación de la ventana: se dice.
  if (parada.ampliado && Number.isFinite(t)) {
    const amp = document.createElement('div');
    amp.className = 'cr-pie cr-aviso cr-ampliado';
    amp.textContent = 'sin novedades recientes; último dato ' + antiguedad(t, ahora);
    capa.append(amp);
  }
  for (const vieja of el.querySelectorAll('.cr-capa:not(.sale)')) {
    vieja.classList.add('sale');
    vieja.setAttribute('aria-hidden', 'true');
    setTimeout(() => vieja.remove(), 700);
  }
  el.prepend(capa);
  el.classList.add('visible');
  // Al fotograma siguiente, para que la transición de opacidad arranque.
  requestAnimationFrame(() => requestAnimationFrame(() => capa.classList.add('entra')));
}

/** Tiempo entre «cine:despegue» y el vuelo: lo que tarda el panel en plegarse. */
export const PLIEGUE_MS = 600;
/** Avisa a quien escuche (el panel de incidencia): cine:despegue, cine:llegada, cine:fin. */
function avisar(nombre, detail) {
  try { window.dispatchEvent(new CustomEvent(nombre, { detail })); } catch (_e) { /* sin eventos */ }
}

/**
 * La reserva del momento: países CRÍTICOS y ALTOS, sucesos situados y las
 * capas en vivo con datos frescos. Se rehace antes de cada plano, así que
 * recoge cada actualización de datos. Una fuente que falle no tumba el resto.
 */
function reserva() {
  const r = reservaActual(candidatos(), ahoraCine());
  ampliacion = r.factor;
  return r.reserva;
}
/** Todos los candidatos, antes de la actualidad (países incluidos). */
function candidatos() {
  const out = COUNTRIES_DEDUP
    .filter((c) => c.risk === 'CRITICAL' || c.risk === 'HIGH')
    .map((c) => ({ id: c.iso, grupo: 'pais', lat: c.lat, lng: c.lng, severity: c.risk, titulo: c.name, pais: c, lectura: { t: null, aviso: '' } }));
  for (const f of [sucesosParaCine, sismosVivos.candidatosCine, incendiosVivos.candidatosCine, ciberVivo.candidatosCine]) {
    try { out.push(...f()); } catch (_e) { /* esa fuente, fuera de este plano */ }
  }
  return out;
}
/** Las capas apagadas no han descargado nada: que lo hagan (sin pintarse). */
function precargar() {
  for (const m of [sismosVivos, incendiosVivos, ciberVivo]) { try { m.precargarCine(); } catch (_e) { /* sin datos */ } }
}

/**
 * El plano en curso: { parada, base: {rotY, z} cuando acaba el vuelo, t0,
 * sentido, vel (deriva por ms), duracion }.
 */
let plano = null;

/** `forzada`: solo para el diagnóstico (e2e), un plano dado en lugar del sorteo. */
function siguiente(forzada = null) {
  if (!cine) return;
  clearTimeout(cine.temporizador);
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
  const p = forzada || sorteo.siguiente();
  if (!p) { salirCine(); return; }
  const duracion = sorteo.duracion();
  const lado = cine.i % 2;
  cine.i += 1;
  cine.actual = p;
  const enc = encuadre(p, vistaActual(), lado);
  const sentido = lado ? -1 : 1;
  // El vuelo sale con la deriva del plano que acaba (si ya derivaba).
  const anterior = plano;
  const velIni = anterior && anterior.base ? anterior.vel : null;
  const nuevo = { parada: p, base: null, t0: 0, sentido, lado, encuadre: enc, duracion, vel: velocidadDeriva(duracion, sentido), vista: claveVista() };
  // Lo que se pliega antes de despegar (el panel de incidencia), y el vuelo
  // cuando ya está plegado; mientras, el plano anterior sigue con su deriva.
  avisar('cine:despegue', { desde: anterior ? anterior.parada : null, hacia: p });
  const hitos = { rotulo: false, foco: false };
  const enfocar = () => fijarCine(true, { iso: p.grupo === 'pais' ? p.id : null, evento: p.punto || null, marca: p.marca || null });
  const despegar = () => {
    // Si la vista ha cambiado mientras se plegaba el panel, el encuadre de la nueva.
    if (nuevo.vista !== claveVista()) { nuevo.encuadre = encuadre(p, vistaActual(), lado); nuevo.vista = claveVista(); }
    const destino = nuevo.encuadre;
    plano = nuevo; volarCine({ ...rotacionPara(destino.lat, destino.lng), z: destino.z }, {
    velIni,
    velFin: sinMovimiento() ? null : nuevo.vel,
    alProgreso(u) {
      if (!cine || plano !== nuevo) return;
      // A mitad de vuelo, el rótulo en fundido cruzado; en el último cuarto, el foco.
      if (!hitos.rotulo && u >= 0.5) { hitos.rotulo = true; pintarRotulo(p, aviso); }
      if (!hitos.foco && u >= 0.75) { hitos.foco = true; enfocar(); }
    },
    alTerminar() {
      if (!cine || plano !== nuevo) return;
      // Base de la deriva: donde deja el vuelo la cámara; el plano se cuenta desde aquí.
      const c = estadoCamara();
      nuevo.base = { rotX: c.rotX, rotY: c.rotY, z: c.z };
      nuevo.t0 = performance.now();
      // La vista ha cambiado durante el vuelo: se reencuadra desde aquí.
      if (nuevo.vista !== claveVista()) reencuadrar();
      avisar('cine:llegada', { suceso: p });
      clearTimeout(cine.temporizador);
      cine.temporizador = setTimeout(() => siguiente(), duracion);
    },
  }); };
  clearTimeout(cine.despegue);
  cine.pendiente = nuevo;
  // Sin plano anterior no hay nada que plegar; con prefers-reduced-motion el
  // panel se pliega sin animación y el salto es directo.
  if (!anterior || sinMovimiento()) despegar();
  else cine.despegue = setTimeout(() => { if (cine && cine.pendiente === nuevo) despegar(); }, PLIEGUE_MS);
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
  clearTimeout(cine.despegue);
  cine = null;
  avisar('cine:fin', null);
  cancelarVuelo();
  plano = null;
  fijarCine(false);
  setAutoRotate(true);
  document.body.classList.remove('modo-cine');
  fijarReticula(1);
  const r = document.getElementById('cine-rotulo');
  if (r) { r.classList.remove('visible'); r.replaceChildren(); }
  if (boton) { boton.classList.remove('active'); boton.setAttribute('aria-pressed', 'false'); boton.textContent = '▶ CINE'; }
}

export function enCine() { return !!cine; }

/** Tamaño de la vista para la que se encuadró un plano. */
function claveVista() { return innerWidth + 'x' + innerHeight; }

/** Tiempo del reencuadre al girar el dispositivo o redimensionar. */
export const REENCUADRE_MS = 900;

/**
 * La vista ha cambiado (giro o redimensionado): el plano en curso pasa al
 * encuadre de la vista nueva sin corte. La base de la deriva salta al
 * encuadre nuevo y la diferencia con donde está la cámara ahora se
 * deshace en REENCUADRE_MS (cúbica), con la deriva siguiendo debajo.
 * Durante el vuelo no se toca nada: al llegar se llama otra vez.
 */
function reencuadrar() {
  if (!cine || !plano) return;
  if (plano.vista === claveVista()) return;
  if (!plano.base || estadoCamara().volando) return;
  const enc = encuadre(plano.parada, vistaActual(), plano.lado);
  plano.encuadre = enc;
  plano.vista = claveVista();
  const c = estadoCamara();
  const r = rotacionPara(enc.lat, enc.lng);
  const ahora = performance.now();
  const t = ahora - plano.t0;
  const derivaRotY = sinMovimiento() ? 0 : plano.vel.rotY * t, derivaZ = sinMovimiento() ? 0 : plano.vel.z * t;
  const rotY = desenrollar(r.rotY + derivaRotY, c.rotY);
  plano.base = { rotX: r.rotX, rotY: rotY - derivaRotY, z: enc.z - derivaZ };
  if (sinMovimiento()) { fijarCamara({ rotX: r.rotX, rotY, z: enc.z }); plano.ajuste = null; return; }
  plano.ajuste = { t0: ahora, rotX: c.rotX - r.rotX, rotY: c.rotY - rotY, z: c.z - enc.z };
}

// Deriva lenta durante cada plano, cuando el vuelo ha terminado: órbita
// y dolly de unos 3° en lo que queda de plano (cine-plano.js), más lo que
// quede del reencuadre si la vista ha cambiado.
registerBeforeFrame(() => {
  if (!cine || !plano || !plano.base || sinMovimiento() || estadoCamara().volando) return;
  // Velocidad constante hasta el despegue: el vuelo sale de ella sin parar.
  const ahora = performance.now();
  const t = ahora - plano.t0;
  const cam = { rotX: plano.base.rotX, rotY: plano.base.rotY + plano.vel.rotY * t, z: plano.base.z + plano.vel.z * t };
  const a = plano.ajuste;
  if (a) {
    const u = (ahora - a.t0) / REENCUADRE_MS;
    if (u >= 1) plano.ajuste = null;
    else {
      const k = 1 - easeInOutCubic(u);
      cam.rotX += a.rotX * k; cam.rotY += a.rotY * k; cam.z += a.z * k;
    }
  }
  fijarCamara(cam);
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
// En las pruebas automáticas (navigator.webdriver) no arranca solo: una
// suite larga en CI pasaba de 60 s sin tocar la página y CINE se metía en
// medio de lo que se medía. Una prueba que lo quiera, con
// window.__AETHER_PRUEBAS__ = { cineAutomatico: true }.
const cineAutomatico = () => enPruebas('cineAutomatico');
setInterval(() => {
  if (cine || sinMovimiento() || document.hidden || intro || !cineAutomatico()) return;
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
  // forzada: el id de un candidato de la reserva, o un punto { lat, lng, titulo }.
  siguiente(forzada) {
    if (!cine) return;
    if (typeof forzada === 'string') {
      // Primero en la reserva (con su actualidad); si no, entre todos (e2e de imagen).
      const c = reserva().find((x) => x.id === forzada) || candidatos().find((x) => x.id === forzada) || null;
      siguiente(c);
      return;
    }
    siguiente(forzada && Number.isFinite(forzada.lat) ? { grupo: 'pais', id: 'diag', titulo: 'Diagnóstico', severity: 'HIGH', ...forzada } : null);
  },
  /** Diagnóstico: el plano en curso, para saber cuándo está asentado. */
  get plano() {
    if (!cine || !plano) return null;
    return {
      id: plano.parada.id, encuadre: plano.encuadre, asentado: !!plano.base, volando: estadoCamara().volando,
      reencuadrando: !!plano.ajuste, formato: formato(innerWidth, innerHeight, FOV_CAMARA).clase,
      // Distancia y campo de la cámara: el disco del planeta en pantalla (e2e de luminancia).
      z: estadoCamara().z, fov: FOV_CAMARA,
      rotulo: !!document.querySelector('#cine-rotulo.visible'),
      foco: plano.parada.punto ? { lat: plano.parada.lat, lng: plano.parada.lng } : { lat: plano.parada.lat, lng: plano.parada.lng },
    };
  },
});

/** Diagnóstico: el plano actual y la reserva, en __AETHER_GLOBE_DIAG__.cine. */
function diagCine() {
  const corto = (c) => ({ id: c.id, grupo: c.grupo, severity: c.severity, lat: c.lat, lng: c.lng, actualidad: c.actualidad ?? null, ampliado: !!c.ampliado });
  return {
    activo: !!cine,
    plano: cine && plano ? { ...corto(plano.parada), duracion: Math.round(plano.duracion), asentado: !!plano.base } : null,
    reserva: (cine ? sorteo.reserva : reserva()).map(corto),
    mazo: sorteo.mazo,
    seleccion: seleccion ? seleccion.slice() : null,
    /** Ventana de actualidad de la reserva: ×1, ×2 o ×4 (cine-actualidad.js). */
    ampliacion,
    ahora: ahoraCine(),
    historial: sorteo.historial,
  };
}
if (window.__AETHER_GLOBE_DIAG__) {
  Object.defineProperty(window.__AETHER_GLOBE_DIAG__, 'cine', { get: diagCine, configurable: true, enumerable: true });
}
