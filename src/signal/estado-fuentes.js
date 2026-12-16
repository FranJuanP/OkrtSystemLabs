/**
 * Estado de cada fuente en data/events.json: cuándo fue su última descarga
 * buena y qué hacer cuando la de ahora falla.
 *
 * Antes, una fuente que fallaba en una descarga desaparecía del fichero
 * hasta la siguiente buena: sus eventos se iban, la página no decía nada y
 * el globo se quedaba sin la categoría en silencio. Ahora:
 *
 *   - cada fuente lleva `ultima_buena`, la hora de su última descarga buena,
 *     que se conserva aunque falle varias veces seguidas;
 *   - si falla y la última buena tiene menos de `TTL_ARRASTRE_MS`, se
 *     vuelven a publicar sus eventos de la copia anterior, con su hora real,
 *     y la fuente queda en estado 'error' con `arrastrados`;
 *   - pasado ese plazo sus eventos se retiran, pero la fecha se queda, para
 *     que la página pueda decir «sin actualizar desde…».
 *
 * Es puro: lo usan tools/fetch-events.mjs, Signal y el globo, y las pruebas.
 */

/** Cuánto se siguen publicando los eventos de una fuente caída. */
export const TTL_ARRASTRE_MS = 6 * 3600000;

/**
 * Hora (ISO) de la última descarga buena de una fuente en una copia
 * anterior del fichero, o null. Las copias anteriores a este campo no lo
 * tienen: si la fuente estaba 'ok' en ellas, su última buena es la hora de
 * esa copia.
 */
export function ultimaBuenaDe(copia, id) {
  const f = copia && copia.fuentes && copia.fuentes[id];
  if (!f) return null;
  if (typeof f.ultima_buena === 'string' && Number.isFinite(Date.parse(f.ultima_buena))) return f.ultima_buena;
  if (f.estado === 'ok' && typeof copia.descargado === 'string' && Number.isFinite(Date.parse(copia.descargado))) {
    return copia.descargado;
  }
  return null;
}

/**
 * Qué hacer con una fuente que ha fallado en esta descarga.
 *
 * @param {object|null} copia  el events.json anterior (el publicado), o null
 * @param {string} id          la fuente
 * @param {number} ahora       ms
 * @param {number} [ttlMs]
 * @returns {{ultima_buena: string|null, eventos: object[]}}
 *   `eventos` son los de la copia anterior si siguen dentro del plazo.
 */
export function arrastrarFuente(copia, id, ahora, ttlMs = TTL_ARRASTRE_MS) {
  const ultima = ultimaBuenaDe(copia, id);
  if (!ultima) return { ultima_buena: null, eventos: [] };
  const edad = ahora - Date.parse(ultima);
  if (!(edad <= ttlMs)) return { ultima_buena: ultima, eventos: [] };
  const eventos = Array.isArray(copia.eventos) ? copia.eventos.filter((e) => e && e.fuente === id) : [];
  return { ultima_buena: ultima, eventos };
}

/**
 * Fuentes del fichero que han fallado en su última descarga, con desde
 * cuándo no se actualizan. Las pendientes de autorización (ReliefWeb) no
 * cuentan: no fallan, no se consultan.
 *
 * @returns {{id: string, etiqueta: string, desde: Date|null, arrastrados: number}[]}
 */
export function fuentesSinActualizar(fichero) {
  const fuentes = fichero && fichero.fuentes;
  if (!fuentes || typeof fuentes !== 'object') return [];
  const out = [];
  for (const [id, f] of Object.entries(fuentes)) {
    if (!f || f.estado !== 'error') continue;
    const t = Date.parse(f.ultima_buena);
    out.push({
      id,
      etiqueta: String(f.etiqueta || id),
      desde: Number.isFinite(t) ? new Date(t) : null,
      arrastrados: Number(f.arrastrados) || 0,
    });
  }
  return out;
}

/** «16/12 10:39 UTC». */
export function fechaHoraUTC(d) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return '—';
  const p = (v) => String(v).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

/** «NASA EONET: sin actualizar desde 16/12 10:39 UTC» o «… sin lecturas buenas recientes». */
export function textoSinActualizar(f) {
  return f.desde
    ? `${f.etiqueta}: sin actualizar desde ${fechaHoraUTC(f.desde)}`
    : `${f.etiqueta}: sin lecturas buenas recientes`;
}
