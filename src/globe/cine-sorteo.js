/**
 * AETHER Globe · selección de planos del modo CINE, sin three.js ni DOM.
 *
 * Reserva de candidatos (rehecha antes de cada plano con lo que haya en
 * ese momento): sucesos con coordenadas fiables y datos frescos de cada
 * fuente, en grupos —conflicto, seguridad, violencia sin atribuir, sismo,
 * ciber, incendio, natural y país— (ver cine.js, que la arma).
 *
 * Sorteo en dos pasos:
 *   1. Grupo: un mazo barajado con todos los grupos que tienen candidatos.
 *      Se reparte entero antes de rebarajar y nunca sale el mismo grupo dos
 *      planos seguidos (salvo que no haya otro).
 *   2. Suceso dentro del grupo: al azar, ponderado por gravedad (PESOS).
 *
 * Sin repetición: un suceso no vuelve hasta pasados VENTANA planos, o hasta
 * agotar la reserva si es más pequeña (ventana = reserva − 1). Se evita que
 * dos planos seguidos estén a menos de DISTANCIA_MIN_KM, para que el vuelo
 * enseñe el planeta. Si el grupo que toca no tiene ningún candidato que
 * cumpla las dos cosas, se prueba el siguiente del mazo; si ninguno, se
 * relaja primero la distancia y luego la ventana (el menos reciente).
 */

import { pesoActualidad } from './cine-actualidad.js';

export const GRUPOS = ['conflicto', 'seguridad', 'sinatribuir', 'sismo', 'ciber', 'incendio', 'natural', 'pais'];
export const PESOS = { CRITICAL: 4, HIGH: 2, MEDIUM: 1, LOW: 0.3 };
export const VENTANA = 12;
export const DISTANCIA_MIN_KM = 1500;
/** Duración de cada plano: entre 6 y 9 s, al azar. */
export const PLANO_MIN_MS = 6000;
export const PLANO_MAX_MS = 9000;
const RADIO_TIERRA_KM = 6371;
const SEV_ROTULO = { CRITICAL: 'CRÍTICO', HIGH: 'ALTO', MEDIUM: 'MEDIO', LOW: 'BAJO' };

/** «14/12/2026 · 15:15 UTC», o '' sin fecha válida. */
export function fechaUTC(t) {
  const d = new Date(t);
  if (!Number.isFinite(d.getTime())) return '';
  const s = d.toISOString();
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} · ${s.slice(11, 16)} UTC`;
}
/** «SISMO · ALTO». */
export const categoriaRotulo = (nombre, sev) => nombre + (SEV_ROTULO[sev] ? ' · ' + SEV_ROTULO[sev] : '');

/** Distancia de círculo máximo entre dos {lat, lng}, en km. */
export function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Generador con semilla (mulberry32), para pruebas reproducibles. */
export function conSemilla(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const peso = (s) => PESOS[String(s || '').toUpperCase()] ?? PESOS.LOW;

/** Candidato válido: identificador, grupo conocido y coordenadas en rango. */
export function valido(c) {
  return !!c && c.id != null && GRUPOS.includes(c.grupo)
    && Number.isFinite(c.lat) && Number.isFinite(c.lng)
    && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180;
}

/* ── Gravedad de las capas en vivo (mismas cuatro que los sucesos) ──── */

/** Sismo: por PAGER si lo hay y, si no, por magnitud. */
export function gravedadSismo({ mag, pager }) {
  if (pager === 'ROJA' || mag >= 7) return 'CRITICAL';
  if (pager === 'NARANJA' || mag >= 6) return 'HIGH';
  if (pager === 'AMARILLA' || mag >= 5) return 'MEDIUM';
  return 'LOW';
}
/** Incendio (NIFC): por superficie; contenido del todo, BAJO. */
export function gravedadIncendio({ acres, contencion }) {
  if (contencion === 100) return 'LOW';
  if (acres >= 100000) return 'CRITICAL';
  if (acres >= 10000) return 'HIGH';
  if (acres >= 1000) return 'MEDIUM';
  return 'LOW';
}
/** Caída de conectividad (IODA): GRAVE, MODERADA, LEVE. */
export function gravedadCiber(nivel) {
  return { 3: 'CRITICAL', 2: 'HIGH', 1: 'MEDIUM' }[nivel] || 'LOW';
}

/** Elección ponderada por gravedad. */
/** Peso de un candidato: el de su gravedad por el de su actualidad (cine-actualidad.js). */
export function pesoCandidato(c, ahora) {
  const edad = Number.isFinite(c.actualidad) && Number.isFinite(ahora) ? ahora - c.actualidad : NaN;
  return peso(c.severity) * pesoActualidad(edad);
}

export function elegirPonderado(lista, azar, ahora = NaN) {
  let total = 0;
  for (const c of lista) total += pesoCandidato(c, ahora);
  let x = azar() * total;
  for (const c of lista) { x -= pesoCandidato(c, ahora); if (x < 0) return c; }
  return lista[lista.length - 1];
}

/** Planos de país: como mucho uno de cada PLANOS_POR_PAIS. */
export const PLANOS_POR_PAIS = 6;

function barajar(xs, azar) {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Un sorteo con su estado (mazo, historial, último plano).
 * @param {{azar?: () => number}} [op]
 */
export function crearSorteo({ azar = Math.random, ahora = Date.now } = {}) {
  let reserva = [];
  let grupos = [];      // grupos elegidos, el más reciente al final
  let mazo = [];
  let historial = [];   // ids, el más reciente al final
  let ultimo = null;    // el último candidato elegido
  let vueltas = 0;

  const gruposCon = () => GRUPOS.filter((g) => reserva.some((c) => c.grupo === g));

  function rebarajar() {
    const gs = gruposCon();
    mazo = barajar(gs, azar);
    // Nunca el mismo grupo dos veces seguidas, tampoco al cambiar de baraja.
    if (ultimo && mazo.length > 1 && mazo[0] === ultimo.grupo) {
      const j = 1 + Math.floor(azar() * (mazo.length - 1));
      [mazo[0], mazo[j]] = [mazo[j], mazo[0]];
    }
    vueltas += 1;
  }

  function siguiente() {
    if (!reserva.length) return null;
    const presentes = new Set(gruposCon());
    mazo = mazo.filter((g) => presentes.has(g));
    if (!mazo.length) rebarajar();
    const ventana = Math.min(VENTANA, reserva.length - 1);
    const recientes = new Set(ventana > 0 ? historial.slice(Math.max(0, historial.length - ventana)) : []);
    const lejos = (c) => !ultimo || distanciaKm(ultimo, c) >= DISTANCIA_MIN_KM;
    const libre = (c) => !recientes.has(c.id) && (!ultimo || c.id !== ultimo.id);
    // El grupo anterior solo si es el único que hay.
    // Un país como mucho cada PLANOS_POR_PAIS planos: ninguno en los cinco anteriores.
    const paisReciente = grupos.slice(-(PLANOS_POR_PAIS - 1)).includes('pais');
    const permitidoBase = (g) => !ultimo || g !== ultimo.grupo || presentes.size === 1;
    const soloPaises = presentes.size === 1 && presentes.has('pais');
    const permitido = (g) => permitidoBase(g) && (g !== 'pais' || !paisReciente || soloPaises);
    let orden = mazo.filter(permitido);
    // Solo quedaba en el mazo el grupo anterior (la reserva ha cambiado): baraja nueva.
    if (!orden.length) { rebarajar(); orden = mazo.filter(permitido); }
    // Solo queda repetir grupo: antes eso que un país en menos de seis planos.
    if (!orden.length) orden = mazo.filter((g) => g !== 'pais' || !paisReciente || soloPaises);
    if (!orden.length) orden = mazo.slice();

    let elegido = null, grupo = null;
    for (const filtro of [(c) => libre(c) && lejos(c), libre]) {
      for (const g of orden) {
        const cs = reserva.filter((c) => c.grupo === g && filtro(c));
        if (cs.length) { grupo = g; elegido = elegirPonderado(cs, azar, ahora()); break; }
      }
      if (elegido) break;
    }
    if (!elegido) {
      // Todo visto hace poco: el grupo que toca y, dentro, el menos reciente.
      grupo = orden[0] || mazo[0];
      const cs = reserva.filter((c) => c.grupo === grupo);
      const edad = (c) => { const i = historial.lastIndexOf(c.id); return i < 0 ? -1 : i; };
      elegido = cs.reduce((a, b) => (edad(b) < edad(a) ? b : a));
    }
    mazo.splice(mazo.indexOf(grupo), 1);
    historial.push(elegido.id);
    grupos.push(elegido.grupo);
    if (grupos.length > 50) grupos = grupos.slice(-PLANOS_POR_PAIS);
    if (historial.length > 200) historial = historial.slice(-100);
    ultimo = elegido;
    return elegido;
  }

  return {
    /** Sustituye la reserva (se llama antes de cada plano con los datos del momento). */
    fijarReserva(lista) { reserva = (Array.isArray(lista) ? lista : []).filter(valido); },
    siguiente,
    /** Baraja nueva en el plano siguiente (al cambiar la selección); el historial se conserva. */
    reiniciarMazo() { mazo = []; },
    /** Duración del plano, entre PLANO_MIN_MS y PLANO_MAX_MS. */
    duracion() { return PLANO_MIN_MS + azar() * (PLANO_MAX_MS - PLANO_MIN_MS); },
    get reserva() { return reserva; },
    get mazo() { return mazo.slice(); },
    get historial() { return historial.slice(); },
    get vueltas() { return vueltas; },
  };
}
