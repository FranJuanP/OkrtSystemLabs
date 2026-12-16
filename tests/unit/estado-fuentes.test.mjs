import { describe, it, expect } from 'vitest';
import {
  ultimaBuenaDe, arrastrarFuente, fuentesSinActualizar, textoSinActualizar, fechaHoraUTC, TTL_ARRASTRE_MS,
} from '../../src/signal/estado-fuentes.js';
import { pedir, describirError, tipoDeError } from '../../tools/data/http.mjs';
import { sinMarcas } from '../../tools/datos-cambiados.mjs';

const H = 3600000;
const T0 = Date.parse('2026-12-16T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString();

function copia({ descargado = iso(T0), fuentes, eventos = [] }) {
  return { esquema: 1, descargado, fuentes, eventos };
}
const evNasa = [{ id: 'n1', fuente: 'nasa', title: 'Volcán', time: iso(T0 - H) }, { id: 'n2', fuente: 'nasa', title: 'Incendio', time: iso(T0 - 2 * H) }];
const evUsgs = [{ id: 'u1', fuente: 'usgs', title: 'Sismo', time: iso(T0 - H) }];

describe('última descarga buena por fuente', () => {
  it('una fuente ok en una copia sin el campo toma la hora de esa copia', () => {
    expect(ultimaBuenaDe(copia({ fuentes: { nasa: { estado: 'ok' } } }), 'nasa')).toBe(iso(T0));
  });
  it('una fuente caída en una copia sin el campo no tiene última buena', () => {
    expect(ultimaBuenaDe(copia({ fuentes: { nasa: { estado: 'error' } } }), 'nasa')).toBeNull();
    expect(ultimaBuenaDe(null, 'nasa')).toBeNull();
  });
  it('si falla, se vuelven a publicar solo sus eventos de la copia anterior', () => {
    const prev = copia({ fuentes: { nasa: { estado: 'ok', ultima_buena: iso(T0) } }, eventos: [...evNasa, ...evUsgs] });
    const a = arrastrarFuente(prev, 'nasa', T0 + H);
    expect(a.ultima_buena).toBe(iso(T0));
    expect(a.eventos.map((e) => e.id)).toEqual(['n1', 'n2']);
    // Con su hora real, sin tocar.
    expect(a.eventos[0].time).toBe(evNasa[0].time);
  });
  it('si falla dos veces seguidas, la fecha no se mueve', () => {
    const prev1 = copia({ fuentes: { nasa: { estado: 'ok', ultima_buena: iso(T0) } }, eventos: evNasa });
    const a1 = arrastrarFuente(prev1, 'nasa', T0 + H);
    const prev2 = copia({ descargado: iso(T0 + H), fuentes: { nasa: { estado: 'error', ultima_buena: a1.ultima_buena } }, eventos: a1.eventos });
    const a2 = arrastrarFuente(prev2, 'nasa', T0 + 2 * H);
    expect(a2.ultima_buena).toBe(iso(T0));
    expect(a2.eventos).toHaveLength(2);
  });
  it('pasado el plazo se retiran los eventos pero se conserva la fecha', () => {
    const prev = copia({ fuentes: { nasa: { estado: 'error', ultima_buena: iso(T0) } }, eventos: evNasa });
    const a = arrastrarFuente(prev, 'nasa', T0 + TTL_ARRASTRE_MS + 1);
    expect(a).toEqual({ ultima_buena: iso(T0), eventos: [] });
  });
  it('sin copia anterior no hay nada que publicar', () => {
    expect(arrastrarFuente(null, 'nasa', T0)).toEqual({ ultima_buena: null, eventos: [] });
  });
});

describe('aviso «sin actualizar desde…»', () => {
  const fichero = copia({
    fuentes: {
      usgs: { estado: 'ok', etiqueta: 'USGS', ultima_buena: iso(T0) },
      nasa: { estado: 'error', etiqueta: 'NASA EONET', ultima_buena: '2026-12-16T10:39:00.000Z', arrastrados: 2 },
      gdelt: { estado: 'error', etiqueta: 'GDELT' },
      relief: { estado: 'pendiente', etiqueta: 'ReliefWeb OCHA' },
    },
  });
  it('lista solo las caídas, no las pendientes de autorización', () => {
    expect(fuentesSinActualizar(fichero).map((f) => f.id)).toEqual(['nasa', 'gdelt']);
    expect(fuentesSinActualizar({})).toEqual([]);
  });
  it('dice desde cuándo, en UTC, o que no hay lectura buena', () => {
    const [nasa, gdelt] = fuentesSinActualizar(fichero);
    expect(textoSinActualizar(nasa)).toBe('NASA EONET: sin actualizar desde 16/12 10:39 UTC');
    expect(nasa.arrastrados).toBe(2);
    expect(textoSinActualizar(gdelt)).toBe('GDELT: sin lecturas buenas recientes');
    expect(fechaHoraUTC(new Date('x'))).toBe('—');
  });
});

describe('reintentos y motivos de fallo', () => {
  it('los reintentos esperan base·i² y el motivo lleva el código HTTP', async () => {
    const esperas = [];
    let llamadas = 0;
    const fetchImpl = async () => { llamadas++; return { ok: false, status: 429, statusText: 'Too Many Requests' }; };
    await expect(pedir('https://x.test/a', { intentos: 3, esperaBaseMs: 8000, dormir: async (ms) => { esperas.push(ms); }, fetchImpl }))
      .rejects.toThrow('HTTP 429 Too Many Requests');
    expect(llamadas).toBe(3);
    expect(esperas).toEqual([8000, 32000]);
  });
  it('a la segunda va bien', async () => {
    let n = 0;
    const fetchImpl = async () => (++n === 1 ? { ok: false, status: 503, statusText: 'x' } : { ok: true, json: async () => ({ v: 1 }) });
    expect(await pedir('https://x.test/b', { dormir: async () => {}, fetchImpl })).toEqual({ v: 1 });
  });
  it('clasifica el tipo de fallo', () => {
    const red = new TypeError('fetch failed'); red.cause = { code: 'ECONNRESET' };
    expect(describirError(red)).toBe('fetch failed (ECONNRESET)');
    expect(tipoDeError('u :: fetch failed (ECONNRESET)')).toBe('red');
    expect(tipoDeError('u :: HTTP 429 Too Many Requests')).toBe('http');
    expect(tipoDeError('u :: tiempo agotado')).toBe('tiempo');
    expect(tipoDeError('Unexpected token < in JSON')).toBe('formato');
    const ab = new Error('This operation was aborted'); ab.name = 'AbortError';
    expect(describirError(ab)).toBe('tiempo agotado');
  });
});

describe('¿han cambiado los datos?', () => {
  it('la hora de la última buena no cuenta como cambio; el estado sí', () => {
    const a = copia({ fuentes: { nasa: { estado: 'ok', ultima_buena: iso(T0) } } });
    const b = copia({ descargado: iso(T0 + H), fuentes: { nasa: { estado: 'ok', ultima_buena: iso(T0 + H) } } });
    const c = copia({ fuentes: { nasa: { estado: 'error', ultima_buena: iso(T0) } } });
    expect(sinMarcas(a)).toBe(sinMarcas(b));
    expect(sinMarcas(a)).not.toBe(sinMarcas(c));
  });
});
