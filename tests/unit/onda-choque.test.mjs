/**
 * Onda de choque de los sismos (src/globe/onda-choque.js).
 */
import { describe, it, expect } from 'vitest';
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
