/**
 * Lugares de USGS en events.json (capa EVENTOS), con los lugares reales de
 * dos copias publicadas (14 y 17 dic 2026):
 *   - normalizarUSGS traduce `location` y el título con lugares.js y guarda
 *     el original en inglés en `lugarOriginal` (como GDACS y OMS);
 *   - ninguno queda en inglés (zonas, regiones, dorsales, listas);
 *   - la asignación de país sigue leyendo el original: los eventos sin país
 *     por fuente son los mismos que en la copia publicada.
 */
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { normalizarUSGS } from '../../src/signal/normalizar.js';
import { formatearLugarUSGS } from '../../src/core/lugares.js';
import { crearDiccionario, paisesDeEvento } from '../../src/signal/paises.js';

const leer = (r) => JSON.parse(fs.readFileSync(new URL(r, import.meta.url), 'utf8'));
const PUB17 = leer('../fixtures/events-publicado-lugares.json');
const PUB14 = leer('../fixtures/events-cine.json');
const dic = crearDiccionario(leer('../../data/latest.json').paises);
const LUGARES = [...new Set([...PUB17.eventos, ...PUB14.eventos].filter((e) => e.fuente === 'usgs').map((e) => e.lugarOriginal))];

/** Un feature de USGS con ese lugar, como lo da el feed. */
const feature = (place, i) => ({ id: 'x' + i, properties: { mag: 5, place, time: 1765000000000 + i, status: 'reviewed', url: 'https://earthquake.usgs.gov/x' + i }, geometry: { coordinates: [0, 0, 10] } });

describe('USGS en events.json: location traducido, original en lugarOriginal', () => {
  it(`hay lugares reales en las copias publicadas (${LUGARES.length})`, () => {
    expect(LUGARES.length).toBeGreaterThan(40);
  });
  it('normalizarUSGS: location y título en español; el inglés, en lugarOriginal', () => {
    const evs = normalizarUSGS({ features: LUGARES.map(feature) });
    expect(evs).toHaveLength(Math.min(30, LUGARES.length));
    evs.forEach((ev, i) => {
      expect(ev.lugarOriginal).toBe(LUGARES[i]);
      expect(ev.location).toBe(formatearLugarUSGS(LUGARES[i]));
      expect(ev.title).toBe('M5,0 · ' + formatearLugarUSGS(LUGARES[i]));
    });
  });
  it('ningún lugar real queda en inglés', () => {
    for (const l of LUGARES) {
      const t = formatearLugarUSGS(l);
      expect(t, l).not.toMatch(/\b(of|the|region|Islands?|Ridge|Rise|Sea|south|north|east|west)\b/);
    }
  });
  it('los que se quedaban en inglés en la copia del 17 dic', () => {
    expect(formatearLugarUSGS('south of Africa')).toBe('Al sur de África');
    expect(formatearLugarUSGS('Rat Islands, Aleutian Islands, Alaska')).toBe('Islas Rat, islas Aleutianas, Alaska');
    expect(formatearLugarUSGS('Bonin Islands, Japan region')).toBe('Islas Bonin, región de Japón');
    expect(formatearLugarUSGS('Kermadec Islands, New Zealand')).toBe('Islas Kermadec, Nueva Zelanda');
    // Tras la distancia, la población se queda como está.
    expect(formatearLugarUSGS('167 km SSE of King Cove, Alaska')).toBe('167 km al SSE de King Cove, Alaska');
  });
  it('los eventos sin país por fuente no cambian respecto a la copia publicada', () => {
    const sinPais = (evs) => {
      const n = {};
      for (const e of evs) if (!e.paises.length) n[e.fuente] = (n[e.fuente] || 0) + 1;
      return n;
    };
    // Con location traducida de nuevo (USGS) y la asignación del pipeline. El
    // GDELT geolocalizado trae su país de la fuente: se conserva.
    const ahora = PUB17.eventos.map((e) => {
      const ev = { ...e };
      if (e.fuente === 'usgs') ev.location = formatearLugarUSGS(e.lugarOriginal);
      return { ...ev, paises: e.fuente === 'gdeltgeo' ? e.paises : paisesDeEvento({ ...ev, paises: undefined }, dic) };
    });
    expect(sinPais(ahora)).toEqual(sinPais(PUB17.eventos));
    // Y evento a evento en USGS: el mismo país.
    for (let i = 0; i < ahora.length; i++) if (ahora[i].fuente === 'usgs') expect(ahora[i].paises, ahora[i].lugarOriginal).toEqual(PUB17.eventos[i].paises);
  });
});
