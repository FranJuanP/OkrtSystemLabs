/**
 * Orden del recorrido del modo CINE (src/globe/cine-orden.js).
 */
import { describe, it, expect } from 'vitest';
import { ordenarRecorrido, PARADAS_MAX, PARADAS_MIN } from '../../src/globe/cine-orden.js';

const ev = (id, severity, time, lat, lng) => ({ id, severity, time, lat, lng });

describe('ordenarRecorrido', () => {
  it('primero la gravedad, luego lo más reciente, luego el identificador', () => {
    const r = ordenarRecorrido([
      ev('a', 'MEDIUM', '2026-12-15T10:00:00Z', 0, 0),
      ev('b', 'CRITICAL', '2026-12-14T10:00:00Z', 10, 10),
      ev('c', 'HIGH', '2026-12-15T09:00:00Z', 20, 20),
      ev('d', 'CRITICAL', '2026-12-15T08:00:00Z', 30, 30),
      ev('f', 'HIGH', '2026-12-15T09:00:00Z', 40, 40),
      ev('e', 'HIGH', '2026-12-15T09:00:00Z', 50, 50),
    ]);
    expect(r.map((p) => p.id)).toEqual(['d', 'b', 'c', 'e', 'f', 'a']);
  });

  it('como mucho 8 paradas, las más graves', () => {
    const xs = Array.from({ length: 20 }, (_, i) => ev('x' + i, i < 3 ? 'CRITICAL' : 'LOW', '2026-12-15T00:00:00Z', i * 8 - 80, i * 15 - 150));
    const r = ordenarRecorrido(xs);
    expect(r).toHaveLength(PARADAS_MAX);
    expect(r.slice(0, 3).every((p) => p.severity === 'CRITICAL')).toBe(true);
  });

  it('dos sucesos casi en el mismo sitio son un solo plano', () => {
    const r = ordenarRecorrido([
      ev('a', 'CRITICAL', '2026-12-15T10:00:00Z', 31.5, 34.4),
      ev('b', 'HIGH', '2026-12-15T10:00:00Z', 31.6, 34.5),
      ev('c', 'HIGH', '2026-12-15T10:00:00Z', 50, 30),
    ], []);
    expect(r.map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('con pocos sucesos completa hasta 5 con los países de más riesgo', () => {
    const paises = [
      { id: 'SOM', severity: 'CRITICAL', lat: 5, lng: 46 },
      { id: 'HTI', severity: 'CRITICAL', lat: 19, lng: -72 },
      { id: 'ESP', severity: 'LOW', lat: 40, lng: -4 },
      { id: 'UKR', severity: 'HIGH', lat: 49, lng: 32 },
      { id: 'SSD', severity: 'CRITICAL', lat: 7, lng: 30 },
    ];
    const r = ordenarRecorrido([ev('a', 'HIGH', '2026-12-15T10:00:00Z', -20, -60)], paises);
    expect(r).toHaveLength(PARADAS_MIN);
    expect(r[0].id).toBe('a');
    expect(r.slice(1).map((p) => p.id)).toEqual(['HTI', 'SOM', 'SSD', 'UKR']);
    expect(r.slice(1).every((p) => p.relleno)).toBe(true);
  });

  it('descarta lo que no tiene coordenadas y no se rompe sin datos', () => {
    expect(ordenarRecorrido(null, null)).toEqual([]);
    expect(ordenarRecorrido([{ id: 'x', severity: 'CRITICAL' }])).toEqual([]);
  });

  it('mismo resultado con los mismos datos en otro orden', () => {
    const xs = [ev('a', 'HIGH', '2026-12-15T10:00:00Z', 0, 0), ev('b', 'HIGH', '2026-12-15T10:00:00Z', 20, 20), ev('c', 'LOW', 0, 40, 40)];
    expect(ordenarRecorrido(xs).map((p) => p.id)).toEqual(ordenarRecorrido(xs.slice().reverse()).map((p) => p.id));
  });
});

import { ondaDeChoque } from '../../src/globe/onda-choque.js';

describe('onda de choque de los sismos', () => {
  it('más magnitud, más alcance y más duración', () => {
    expect(ondaDeChoque(7, 1).escala).toBeGreaterThan(ondaDeChoque(5, 1).escala);
    expect(ondaDeChoque(7, 0).periodoMs).toBeGreaterThan(ondaDeChoque(5, 0).periodoMs);
    expect(ondaDeChoque(4.5, 1).escala).toBeCloseTo(2.2, 9);
    expect(ondaDeChoque(4.5, 0).periodoMs).toBe(2000);
  });
  it('sale del marcador, frena y se apaga', () => {
    expect(ondaDeChoque(6, 0)).toMatchObject({ escala: 0.6, intensidad: 1 });
    expect(ondaDeChoque(6, 1).intensidad).toBe(0);
    const a = ondaDeChoque(6, 0.1).escala - ondaDeChoque(6, 0).escala;
    const b = ondaDeChoque(6, 1).escala - ondaDeChoque(6, 0.9).escala;
    expect(a).toBeGreaterThan(b);
  });
  it('magnitud sin dato o fuera de escala no rompe', () => {
    expect(ondaDeChoque(undefined, 0.5).escala).toBe(ondaDeChoque(4.5, 0.5).escala);
    expect(ondaDeChoque(12, 1).escala).toBe(ondaDeChoque(8, 1).escala);
  });
});
