/**
 * Reloj de las e2e de CINE. CINE solo enseña sucesos recientes
 * (cine-actualidad.js); con los datos fijos de las pruebas, la reserva se
 * vaciaría con los días. Se fija el «ahora» de CINE a una hora después de
 * la descarga del events.json servido, y la fixture de USGS se desplaza
 * para que su sismo más nuevo sea de dos horas antes.
 */
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
export const AHORA_CINE = (() => {
  try {
    const d = JSON.parse(readFileSync(new URL('dist/data/events.json', raiz), 'utf8'));
    const t = Date.parse(d.descargado);
    if (Number.isFinite(t)) return t + 3600e3;
  } catch (_e) { /* sin build */ }
  return Date.now();
})();

/** Fija el reloj de CINE en el contexto (antes de cargar la página). */
export async function relojCine(ctx, masMs = 0) {
  await ctx.addInitScript((t) => { window.__AETHER_AHORA_CINE__ = t; }, AHORA_CINE + masMs);
}

/** La fixture de USGS con sus horas desplazadas al reloj de CINE. */
export function usgsAlDia() {
  const g = JSON.parse(readFileSync(new URL('tests/fixtures/usgs.json', raiz), 'utf8'));
  const ts = g.features.map((f) => Number(f.properties && f.properties.time)).filter(Number.isFinite);
  const delta = AHORA_CINE - 2 * 3600e3 - Math.max(...ts);
  for (const f of g.features) if (f.properties && Number.isFinite(Number(f.properties.time))) f.properties.time = Number(f.properties.time) + delta;
  return JSON.stringify(g);
}
