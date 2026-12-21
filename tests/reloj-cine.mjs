/**
 * Reloj y datos fijos de las e2e de CINE.
 *
 * CINE solo enseña sucesos recientes (cine-actualidad.js). Con datos
 * reales, la reserva depende del día en que se corra; en CI, además, no hay
 * data/events.json ni data/ioda.json (no se versionan). Así que las e2e de
 * CINE sirven siempre los mismos datos (tests/fixtures/events-cine.json e
 * ioda-cine.json, copias de los publicados el 14 dic 2026), pero con todas
 * sus fechas desplazadas para que la descarga fuera hace una hora: el
 * «ahora» de CINE es el de la ejecución. Sirven también la fixture de USGS
 * con sus horas desplazadas a ese reloj y cortan el resto de la red.
 *
 * Por qué relativas a ahora y no fijas: la capa de eventos del globo
 * (eventos-capa.js) descarta, con la hora real, los sucesos de más de 72 h
 * antes de que CINE los vea. Con las fechas fijas del 14 dic, desde el
 * 17 dic a las 22:45 UTC no pasaba ninguno, la reserva de CINE quedaba vacía
 * y las e2e se quedaban esperando. Producción no cambia.
 */
import { readFileSync } from 'node:fs';

const fixture = (f) => readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
/**
 * Desplaza `delta` ms todas las fechas de una fixture: los textos ISO y los
 * números con pinta de fecha en ms (2017-2039). Conserva el orden y la
 * antigüedad relativa de cada suceso; duraciones e identificadores no cambian.
 */
export function desplazarFechas(v, delta) {
  if (Array.isArray(v)) return v.map((x) => desplazarFechas(x, delta));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, desplazarFechas(x, delta)]));
  if (typeof v === 'number' && v > 1.5e12 && v < 2.2e12) return v + delta;
  if (typeof v === 'string' && ISO.test(v)) { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t + delta).toISOString() : v; }
  return v;
}

const ORIGINAL = JSON.parse(fixture('events-cine.json'));
/** La fixture se descargó una hora antes de esta ejecución. */
const DELTA = Date.now() - 3600e3 - Date.parse(ORIGINAL.descargado);
const EVENTOS = JSON.stringify(desplazarFechas(ORIGINAL, DELTA));
const IODA = JSON.stringify(desplazarFechas(JSON.parse(fixture('ioda-cine.json')), DELTA));
export const AHORA_CINE = Date.parse(ORIGINAL.descargado) + DELTA + 3600e3;

/** La fixture de USGS con sus horas desplazadas al reloj de CINE (el sismo más nuevo, 2 h antes). */
export function usgsAlDia() {
  const g = JSON.parse(fixture('usgs.json'));
  const ts = g.features.map((f) => Number(f.properties && f.properties.time)).filter(Number.isFinite);
  const delta = AHORA_CINE - 2 * 3600e3 - Math.max(...ts);
  for (const f of g.features) if (f.properties && Number.isFinite(Number(f.properties.time))) f.properties.time = Number(f.properties.time) + delta;
  return JSON.stringify(g);
}

const json = (body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body });

/**
 * Fija el reloj de CINE y los datos en el contexto (antes de cargar la
 * página). `masMs` adelanta el reloj (p. ej. para probar la ampliación).
 */
export async function relojCine(ctx, masMs = 0) {
  await ctx.addInitScript((t) => { window.__AETHER_AHORA_CINE__ = t; }, AHORA_CINE + masMs);
  const usgs = usgsAlDia();
  await ctx.route(/^https?:\/\/(?!localhost)/i, (r) => (/earthquake\.usgs\.gov/i.test(r.request().url()) ? r.fulfill(json(usgs)) : r.abort('connectionrefused')));
  await ctx.route(/\/data\/events\.json/, (r) => r.fulfill(json(EVENTOS)));
  await ctx.route(/\/data\/ioda\.json/, (r) => r.fulfill(json(IODA)));
}
