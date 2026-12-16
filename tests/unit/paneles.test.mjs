import { describe, it, expect } from 'vitest';
import { pliegues, ORDEN_PLIEGUE } from '../../src/globe/paneles-pliegue.js';

const ALTOS = {
  '#desktop-hotspots': { abierto: 320, plegado: 40 },
  '#globe-hotspots': { abierto: 120, plegado: 24 },
  '#leg': { abierto: 130, plegado: 20 },
};
const suma = (p) => Object.entries(ALTOS).reduce((s, [k, a]) => s + (p.has(k) ? a.plegado : a.abierto), 0);

describe('Columna izquierda: pliegue por altura', () => {
  it('si cabe todo, no se pliega nada', () => {
    expect(pliegues(ALTOS, 600).size).toBe(0);
  });
  it('orden: primero eventos recientes, luego nivel de riesgo y por último hotspots', () => {
    expect(ORDEN_PLIEGUE).toEqual(['#globe-hotspots', '#leg', '#desktop-hotspots']);
    expect([...pliegues(ALTOS, 500)]).toEqual(['#globe-hotspots']);
    expect([...pliegues(ALTOS, 400)]).toEqual(['#globe-hotspots', '#leg']);
    expect([...pliegues(ALTOS, 200)]).toEqual(['#globe-hotspots', '#leg', '#desktop-hotspots']);
  });
  it('pliega lo justo para caber', () => {
    for (const d of [100, 250, 364, 365, 470, 471, 570, 571]) {
      const p = pliegues(ALTOS, d);
      if (p.size < 3) expect(suma(p), `disponible ${d}`).toBeLessThanOrEqual(d);
      // Sin el último pliegue no cabía.
      if (p.size) {
        const menos = new Set([...p].slice(0, -1));
        expect(suma(menos)).toBeGreaterThan(d);
      }
    }
  });
  it('sin eventos recientes (aún sin datos), empieza por nivel de riesgo', () => {
    const { '#globe-hotspots': _x, ...sin } = ALTOS;
    expect([...pliegues(sin, 400)]).toEqual(['#leg']);
  });
});
