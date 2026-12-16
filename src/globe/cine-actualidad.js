/**
 * AETHER Globe · actualidad de los sucesos de CINE (módulo puro).
 *
 * CINE solo enseña lo reciente. Cada candidato lleva `actualidad`: la fecha
 * (ms) del último dato o actualización real del suceso, no la de nuestra
 * descarga. Ventana de entrada por fuente:
 *   GDELT 24 h · sismos USGS 48 h · IODA 24 h · NIFC 48 h (perímetro
 *   actualizado y el incendio activo) · EONET 72 h (último punto) · GDACS
 *   72 h (actualización del episodio; las sequías, solo si su alerta ha
 *   cambiado en la ventana) · OMS 7 días. KEV no entra.
 * Si con la ventana normal quedan menos de MINIMO_RESERVA sucesos, se
 * amplía ×2 y luego ×4; lo que solo entra por la ampliación se marca
 * (`ampliado`) y su rótulo lo dice.
 * El peso del sorteo es el de gravedad por el de actualidad.
 * Los planos de país: solo si el país tiene algún suceso de menos de 72 h,
 * y como mucho uno de cada seis (cine-sorteo.js).
 */
const H = 3600 * 1000;

/** Ventana normal de cada fuente, en horas. */
export const VENTANAS_H = { gdelt: 24, sismo: 48, ioda: 24, nifc: 48, eonet: 72, gdacs: 72, oms: 168 };
/** Por debajo de esto, la reserva se amplía (×2 y luego ×4). */
export const MINIMO_RESERVA = 8;
export const AMPLIACIONES = [1, 2, 4];
/** Más viejo que esto: antigüedad en ámbar en CINE y atenuado en la vista normal. */
export const VIEJO_MS = 72 * H;
/** Un país entra en CINE si tiene algún suceso de menos de esto. */
export const PAIS_SUCESO_MS = 72 * H;

const ms = (v) => {
  if (v == null || v === '') return null;
  const t = typeof v === 'number' ? v : new Date(v).getTime();
  return Number.isFinite(t) && t > 0 ? t : null;
};

/** Fuente de un candidato de CINE, en las claves de VENTANAS_H (o null). */
export function fuenteDe(c) {
  if (!c) return null;
  if (c.grupo === 'pais') return null;
  if (c.grupo === 'sismo' && c.dato) return 'sismo';
  if (c.grupo === 'ciber' && c.dato) return 'ioda';
  if (c.grupo === 'incendio' && c.dato && !c.punto) return 'nifc';
  const ev = c.punto && c.punto.ev;
  const f = String((ev && ev.fuente) || '').toLowerCase();
  if (f === 'gdeltgeo' || f === 'gdelt') return 'gdelt';
  if (f === 'nasa') return 'eonet';
  if (f === 'gdacs') return 'gdacs';
  if (f === 'who') return 'oms';
  if (f === 'usgs') return 'sismo';
  return null; // KEV y lo desconocido: fuera
}

/**
 * Fecha (ms) del último dato real del suceso según su fuente, o null.
 * `lecturaT`: cuándo se leyó IODA (una caída abierta sigue viva entonces).
 */
export function fechaActualidad(c) {
  const f = fuenteDe(c);
  const ev = c && c.punto && c.punto.ev;
  const d = c && c.dato;
  switch (f) {
    case 'gdelt': case 'oms': return ms(ev.time);
    case 'eonet': case 'gdacs': return ms(ev.actualizado) ?? ms(ev.time);
    case 'sismo': return d ? ms(d.t) : ms(ev.time);
    case 'nifc': return ms(d.actualizado);
    case 'ioda': {
      const fin = d.abierta ? ms(c.lectura && c.lectura.t) : (ms(d.inicio) != null && Number.isFinite(d.duracion) ? d.inicio + d.duracion : null);
      return fin ?? ms(d.inicio);
    }
    default: return null;
  }
}

const esSequia = (ev) => ev && (ev.familia === 'sequia' || /^gdacs_DR_/.test(String(ev.id || '')));

/**
 * ¿Entra el candidato con la ventana de su fuente multiplicada por `factor`?
 * Los países no se miran aquí (ver paisesConSucesos).
 */
export function enVentana(c, ahora, factor = 1) {
  const f = fuenteDe(c);
  if (!f) return false;
  const vent = VENTANAS_H[f] * factor * H;
  const t = fechaActualidad(c);
  if (t == null || ahora - t > vent) return false;
  if (f === 'nifc') {
    const d = c.dato;
    if (d.apagado || d.contencion === 100) return false;
  }
  if (f === 'gdacs' && esSequia(c.punto.ev)) {
    const cambio = ms(c.punto.ev.alertaDesde);
    if (cambio == null || ahora - cambio > vent) return false;
  }
  return true;
}

/** Peso por actualidad: < 6 h ×3, 6–24 h ×2, 24–72 h ×1 y más ×0,5. */
export function pesoActualidad(edadMs) {
  if (!Number.isFinite(edadMs)) return 1;
  if (edadMs < 6 * H) return 3;
  if (edadMs < 24 * H) return 2;
  if (edadMs < 72 * H) return 1;
  return 0.5;
}

/** ISO3 de los países de un suceso (para los planos de país). */
export function paisesDe(c) {
  const ev = c && c.punto && c.punto.ev;
  if (ev && Array.isArray(ev.paises)) return ev.paises;
  if (c && c.pais && c.pais.iso) return [c.pais.iso];
  if (c && c.grupo === 'incendio' && c.dato) return ['USA'];
  return [];
}

/**
 * La reserva de CINE con la actualidad aplicada.
 * @param {object[]} candidatos  sucesos y países, sin filtrar
 * @returns {{ reserva: object[], factor: number, sucesos: number }}
 *   Cada suceso sale con `actualidad` (ms) y `ampliado` (solo entra por la
 *   ampliación); cada país, con `recientes` (sus 3 sucesos más nuevos de
 *   menos de 72 h) y `actualidad` (el más nuevo). Un país sin ninguno, fuera.
 */
export function reservaActual(candidatos, ahora) {
  const sucesos = [], paises = [];
  for (const c of candidatos || []) (c && c.grupo === 'pais' ? paises : sucesos).push(c);
  const fechados = sucesos.map((c) => ({ c, t: fechaActualidad(c) }));
  let factor = AMPLIACIONES[0], dentro = [];
  for (const k of AMPLIACIONES) {
    factor = k;
    dentro = fechados.filter(({ c }) => enVentana(c, ahora, k));
    if (dentro.length >= MINIMO_RESERVA) break;
  }
  const out = dentro.map(({ c, t }) => ({ ...c, actualidad: t, ampliado: !enVentana(c, ahora, 1) }));
  // Países: con algún suceso (de cualquier fuente con fecha) de menos de 72 h.
  const porPais = new Map();
  for (const { c, t } of fechados) {
    if (t == null || ahora - t > PAIS_SUCESO_MS || !fuenteDe(c)) continue;
    for (const iso of paisesDe(c)) {
      if (!porPais.has(iso)) porPais.set(iso, []);
      porPais.get(iso).push({ c, t });
    }
  }
  for (const p of paises) {
    const lista = (porPais.get(p.id) || []).sort((a, b) => b.t - a.t);
    if (!lista.length) continue;
    out.push({
      ...p, actualidad: lista[0].t, ampliado: false,
      recientes: lista.slice(0, 3).map(({ c, t }) => ({ titulo: tituloDe(c), t })),
    });
  }
  return { reserva: out, factor, sucesos: dentro.length };
}

function tituloDe(c) {
  const r = c.rotulo;
  if (r && r.titulo) return r.titulo;
  const ev = c.punto && c.punto.ev;
  return (ev && ev.title) || c.titulo || c.id;
}

/** Antigüedad con un solo formato: «hace 12 min», «hace 3 h», «hace 2 días». */
export function antiguedad(t, ahora) {
  const x = ms(t);
  if (x == null) return '';
  const min = Math.max(0, Math.floor((ahora - x) / 60000));
  if (min < 1) return 'hace menos de 1 min';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

/** ¿Más viejo que 72 h? (ámbar en CINE; atenuado en la vista normal). */
export const esViejo = (t, ahora) => { const x = ms(t); return x != null && ahora - x > VIEJO_MS; };
