/**
 * Reloj y datos fijos de las e2e de CINE.
 *
 * CINE solo enseña sucesos recientes (cine-actualidad.js). Con datos
 * reales, la reserva depende del día en que se corra; en CI, además, no hay
 * data/events.json ni data/ioda.json (no se versionan). Así que las e2e de
 * CINE sirven siempre los mismos datos (tests/fixtures/events-cine.json e
 * ioda-cine.json, copias de los publicados el 14 dic 2026), fijan el
 * «ahora» de CINE a una hora después de su descarga, sirven la fixture de
 * USGS con sus horas desplazadas a ese reloj y cortan el resto de la red.
 */
import { readFileSync } from 'node:fs';

const fixture = (f) => readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8');
const EVENTOS = fixture('events-cine.json');
const IODA = fixture('ioda-cine.json');
export const AHORA_CINE = Date.parse(JSON.parse(EVENTOS).descargado) + 3600e3;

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
