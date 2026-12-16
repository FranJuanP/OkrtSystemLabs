/**
 * Descarga con tiempo límite y reintentos (T21).
 *
 * El pipeline toca cinco servidores públicos, y dos de ellos (JRC y
 * Treasury) fallan de vez en cuando con un 5xx o se quedan colgados. Como el
 * trabajo corre sin nadie delante, cada petición tiene su propio límite de
 * tiempo y se reintenta con espera creciente; si al final no hay dato, el
 * indicador se queda sin valor y eso se refleja en el informe de la
 * ejecución en vez de romper el fichero entero.
 */

export const UA =
  'AETHER-data-pipeline/1.0 (+https://github.com/FranJuanP/OkrtSystemLabs)';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {string} url
 * @param {object} [opts]
 * @param {number} [opts.timeoutMs=30000]
 * @param {number} [opts.intentos=3]
 * @param {'json'|'text'|'buffer'} [opts.como='json']
 * @param {Record<string,string>} [opts.headers]
 * @param {number} [opts.esperaBaseMs=1000]  espera antes del reintento i:
 *   base·i² (1 s, 4 s). GDELT pide una consulta cada 5 s como mucho, así que
 *   sus llamadas la suben.
 * @param {(ms:number)=>Promise<void>} [opts.dormir]  para las pruebas
 * @param {typeof fetch} [opts.fetchImpl]  para las pruebas
 */
export async function pedir(url, opts = {}) {
  const {
    timeoutMs = 30000, intentos = 3, como = 'json', headers = {},
    esperaBaseMs = 1000, dormir = espera, fetchImpl = fetch,
  } = opts;
  let ultimoError;
  for (let i = 1; i <= intentos; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        signal: ac.signal,
        headers: { 'user-agent': UA, ...headers },
        redirect: 'follow',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      if (como === 'json') return await res.json();
      if (como === 'text') return await res.text();
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      ultimoError = err;
      // Espera creciente: 1 s, 4 s. No más, el trabajo semanal no tiene prisa
      // pero tampoco debe quedarse una hora reintentando un servidor caído.
      if (i < intentos) await dormir(esperaBaseMs * i * i);
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error(`${url} :: ${describirError(ultimoError)}`);
}

/**
 * El motivo de un fallo, legible: «HTTP 429 Too Many Requests», «tiempo
 * agotado», «fetch failed (ECONNRESET)». Node da «fetch failed» para
 * cualquier fallo de red y esconde el código en `cause`.
 */
export function describirError(err) {
  if (!err) return 'error desconocido';
  if (err.name === 'AbortError') return 'tiempo agotado';
  const causa = err.cause && (err.cause.code || err.cause.message);
  return causa ? `${err.message} (${causa})` : String(err.message || err);
}

/** Tipo de fallo para el registro: 'http', 'tiempo', 'red' o 'formato'. */
export function tipoDeError(mensaje) {
  const m = String(mensaje || '');
  if (/HTTP \d{3}/.test(m)) return 'http';
  if (/tiempo agotado|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|aborted/i.test(m)) return 'tiempo';
  if (/fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|socket/i.test(m)) return 'red';
  return 'formato';
}

/** Parte una lista en trozos de n elementos. */
export function trozos(lista, n) {
  const out = [];
  for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n));
  return out;
}
