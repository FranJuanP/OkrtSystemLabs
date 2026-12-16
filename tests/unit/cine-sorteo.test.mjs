import { describe, it, expect } from 'vitest';
import {
  crearSorteo, conSemilla, distanciaKm, GRUPOS, PESOS, VENTANA, DISTANCIA_MIN_KM,
  PLANO_MIN_MS, PLANO_MAX_MS, gravedadSismo, gravedadIncendio, gravedadCiber, valido, elegirPonderado,
} from '../../src/globe/cine-sorteo.js';

/** Reserva de prueba: n candidatos por grupo, repartidos por el planeta. */
function reservaDe(n = 4, grupos = GRUPOS) {
  const out = [];
  let k = 0;
  for (const g of grupos) {
    for (let i = 0; i < n; i++, k++) {
      out.push({
        id: `${g}-${i}`, grupo: g, severity: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'][i % 4],
        // Espiral de Fibonacci: puntos bien separados entre sí.
        lat: Math.asin(1 - 2 * (k + 0.5) / 64) * 180 / Math.PI, lng: ((k * 137.508) % 360) - 180,
      });
    }
  }
  return out;
}
const sorteos = (s, n) => Array.from({ length: n }, () => s.siguiente());

describe('CINE · mazo de grupos', () => {
  it('en una vuelta del mazo salen todos los grupos con candidatos, una vez cada uno', () => {
    for (const semilla of [1, 2, 3, 42, 99]) {
      const s = crearSorteo({ azar: conSemilla(semilla) });
      s.fijarReserva(reservaDe());
      for (let vuelta = 0; vuelta < 5; vuelta++) {
        const grupos = sorteos(s, GRUPOS.length).map((c) => c.grupo);
        expect(new Set(grupos).size, `semilla ${semilla}, vuelta ${vuelta}`).toBe(GRUPOS.length);
      }
    }
  });

  it('solo entran los grupos que tienen candidatos', () => {
    const s = crearSorteo({ azar: conSemilla(7) });
    s.fijarReserva(reservaDe(4, ['sismo', 'pais', 'ciber']));
    expect(new Set(sorteos(s, 30).map((c) => c.grupo))).toEqual(new Set(['sismo', 'pais', 'ciber']));
  });

  it('nunca el mismo grupo dos planos seguidos, también al rebarajar', () => {
    for (const semilla of [1, 5, 11, 123]) {
      const s = crearSorteo({ azar: conSemilla(semilla) });
      s.fijarReserva(reservaDe(6));
      const gs = sorteos(s, 2000).map((c) => c.grupo);
      for (let i = 1; i < gs.length; i++) expect(gs[i], `plano ${i}`).not.toBe(gs[i - 1]);
    }
  });

  it('con dos grupos alterna; con uno solo, repite grupo', () => {
    const s = crearSorteo({ azar: conSemilla(3) });
    // Dos grupos de sucesos (los países tienen su propia regla: uno de cada seis).
    s.fijarReserva(reservaDe(6, ['sismo', 'ciber']));
    const gs = sorteos(s, 40).map((c) => c.grupo);
    for (let i = 1; i < gs.length; i++) expect(gs[i]).not.toBe(gs[i - 1]);
    const u = crearSorteo({ azar: conSemilla(3) });
    u.fijarReserva(reservaDe(6, ['sismo']));
    expect(sorteos(u, 10).every((c) => c.grupo === 'sismo')).toBe(true);
  });
});

describe('CINE · sin repetición y distancia', () => {
  it(`un suceso no vuelve antes de ${VENTANA} planos`, () => {
    const s = crearSorteo({ azar: conSemilla(17) });
    s.fijarReserva(reservaDe(4));
    const ids = sorteos(s, 3000).map((c) => c.id);
    const visto = new Map();
    ids.forEach((id, i) => {
      if (visto.has(id)) expect(i - visto.get(id), id).toBeGreaterThan(VENTANA);
      visto.set(id, i);
    });
  });

  it('con una reserva menor que la ventana, recorre toda la reserva antes de repetir', () => {
    const s = crearSorteo({ azar: conSemilla(23) });
    // Sin países (uno de cada seis planos como mucho: cine-actualidad.test.mjs).
    const r = reservaDe(1, ['sismo', 'conflicto', 'ciber', 'incendio', 'natural']); // 5 < 12
    s.fijarReserva(r);
    const ids = sorteos(s, 100).map((c) => c.id);
    for (let i = 0; i + r.length <= ids.length; i += r.length) {
      expect(new Set(ids.slice(i, i + r.length)).size).toBe(r.length);
    }
  });

  it(`dos planos seguidos, a ${DISTANCIA_MIN_KM} km o más, si hay con qué`, () => {
    const s = crearSorteo({ azar: conSemilla(31) });
    s.fijarReserva(reservaDe(4));
    const cs = sorteos(s, 2000);
    for (let i = 1; i < cs.length; i++) expect(distanciaKm(cs[i - 1], cs[i])).toBeGreaterThanOrEqual(DISTANCIA_MIN_KM);
  });

  it('si todo queda cerca, no se atasca: sigue sorteando', () => {
    const s = crearSorteo({ azar: conSemilla(5) });
    s.fijarReserva([
      { id: 'a', grupo: 'sismo', severity: 'HIGH', lat: 10, lng: 10 },
      { id: 'b', grupo: 'ciber', severity: 'HIGH', lat: 10.5, lng: 10.5 },
    ]);
    const ids = sorteos(s, 10).map((c) => c.id);
    expect(ids.every(Boolean)).toBe(true);
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
  });

  it('distancia de círculo máximo: Madrid–Nueva York unos 5.770 km', () => {
    expect(distanciaKm({ lat: 40.42, lng: -3.70 }, { lat: 40.71, lng: -74.01 })).toBeCloseTo(5765, -2);
  });
});

describe('CINE · peso por gravedad', () => {
  const sevs = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
  const total = sevs.reduce((a, k) => a + PESOS[k], 0);
  const comprobar = (cuenta, n, tol) => {
    for (const k of sevs) {
      const esperado = n * PESOS[k] / total;
      expect(Math.abs(cuenta[k] - esperado) / esperado, `${k}: ${cuenta[k]} frente a ${esperado.toFixed(0)}`).toBeLessThan(tol);
    }
  };

  it('elección ponderada: 10.000 sorteos siguen a los pesos 4 · 2 · 1 · 0,3 (±5 %)', () => {
    const azar = conSemilla(2026);
    const lista = sevs.map((s) => ({ severity: s }));
    const cuenta = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (let i = 0; i < 10000; i++) cuenta[elegirPonderado(lista, azar).severity]++;
    comprobar(cuenta, 10000, 0.05);
  });

  it('sorteo completo, 10.000 planos en un grupo grande: dentro de lo esperado (±10 %)', () => {
    // La ventana y la distancia apartan unos pocos candidatos en cada plano;
    // con 2.000 candidatos casi no mueven la proporción.
    const r = [];
    for (let i = 0; i < 2000; i++) {
      r.push({ id: 'x' + i, grupo: 'conflicto', severity: sevs[i % 4], lat: Math.asin(1 - 2 * (i + 0.5) / 2000) * 180 / Math.PI, lng: ((i * 137.508) % 360) - 180 });
    }
    const s = crearSorteo({ azar: conSemilla(2026) });
    s.fijarReserva(r);
    const cuenta = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (let i = 0; i < 10000; i++) cuenta[s.siguiente().severity]++;
    comprobar(cuenta, 10000, 0.1);
  }, 30000);
});

describe('CINE · reserva y duración', () => {
  it('descarta candidatos sin coordenadas fiables o de grupo desconocido', () => {
    expect(valido({ id: 1, grupo: 'sismo', lat: 10, lng: 20 })).toBe(true);
    expect(valido({ id: 1, grupo: 'sismo', lat: NaN, lng: 20 })).toBe(false);
    expect(valido({ id: 1, grupo: 'sismo', lat: 95, lng: 20 })).toBe(false);
    expect(valido({ id: 1, grupo: 'kev', lat: 10, lng: 20 })).toBe(false);
    const s = crearSorteo();
    s.fijarReserva([{ id: 'a', grupo: 'sismo', lat: null, lng: 3 }]);
    expect(s.siguiente()).toBe(null);
  });

  it('la reserva se puede rehacer a mitad de recorrido sin romper las reglas', () => {
    const s = crearSorteo({ azar: conSemilla(8) });
    s.fijarReserva(reservaDe(4));
    const gs = sorteos(s, 5).map((c) => c.grupo);
    const otros = ['sismo', 'natural', 'ciber'].filter((g) => g !== gs[4]).slice(0, 2);
    s.fijarReserva(reservaDe(4, [...otros, gs[4]]));
    const mas = sorteos(s, 20).map((c) => c.grupo);
    expect(mas[0]).not.toBe(gs[4]);
    for (let i = 1; i < mas.length; i++) expect(mas[i]).not.toBe(mas[i - 1]);
  });

  it('duración de cada plano entre 6 y 9 s', () => {
    const s = crearSorteo({ azar: conSemilla(4) });
    const ds = Array.from({ length: 1000 }, () => s.duracion());
    expect(Math.min(...ds)).toBeGreaterThanOrEqual(PLANO_MIN_MS);
    expect(Math.max(...ds)).toBeLessThanOrEqual(PLANO_MAX_MS);
    expect(Math.max(...ds) - Math.min(...ds)).toBeGreaterThan(2500);
  });

  it('gravedad de las capas en vivo', () => {
    expect(gravedadSismo({ mag: 7.1 })).toBe('CRITICAL');
    expect(gravedadSismo({ mag: 4.8, pager: 'NARANJA' })).toBe('HIGH');
    expect(gravedadSismo({ mag: 4.6 })).toBe('LOW');
    expect(gravedadIncendio({ acres: 150000, contencion: 20 })).toBe('CRITICAL');
    expect(gravedadIncendio({ acres: 150000, contencion: 100 })).toBe('LOW');
    expect(gravedadCiber(3)).toBe('CRITICAL');
    expect(gravedadCiber(1)).toBe('MEDIUM');
  });
});
