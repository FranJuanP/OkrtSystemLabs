import { describe, it, expect } from 'vitest';
import { elegirEtiquetas, maxEtiquetas, prioridadEtiqueta } from '../../src/globe/etiquetas.js';

const et = (id, x, y, grav, tam = 50) => ({ id, x, y, w: 40, h: 10, prioridad: prioridadEtiqueta(grav, tam) });

describe('etiquetas del globo', () => {
  it('la gravedad manda sobre el tamaño', () => {
    expect(prioridadEtiqueta('CRITICAL', 0)).toBeGreaterThan(prioridadEtiqueta('HIGH', 100));
    expect(prioridadEtiqueta('HIGH', 80)).toBeGreaterThan(prioridadEtiqueta('HIGH', 20));
  });
  it('de dos que se solapan queda la más grave', () => {
    const v = elegirEtiquetas([et('bajo', 0, 0, 'LOW'), et('critico', 10, 2, 'CRITICAL')], { max: 10 });
    expect([...v]).toEqual(['critico']);
  });
  it('las que no se tocan se quedan todas', () => {
    const v = elegirEtiquetas([et('a', 0, 0, 'LOW'), et('b', 100, 0, 'LOW'), et('c', 0, 50, 'LOW')], { max: 10 });
    expect(v.size).toBe(3);
  });
  it('respeta el máximo, por prioridad', () => {
    const c = Array.from({ length: 30 }, (_, i) => et('p' + i, i * 60, 0, i < 5 ? 'CRITICAL' : 'LOW'));
    const v = elegirEtiquetas(c, { max: 5 });
    expect([...v].sort()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
  });
  it('histéresis: a igualdad, la que ya se veía no se cambia por la otra', () => {
    const a = et('a', 0, 0, 'HIGH', 50), b = et('b', 10, 0, 'HIGH', 52);
    expect([...elegirEtiquetas([a, b], { max: 10 })]).toEqual(['b']);
    expect([...elegirEtiquetas([a, b], { max: 10, previas: new Set(['a']) })]).toEqual(['a']);
  });
  it('la seleccionada o bajo el ratón se ve siempre, aunque choque o no quepa', () => {
    const v = elegirEtiquetas([et('c', 0, 0, 'CRITICAL'), et('raton', 5, 0, 'LOW')], { max: 1, fijas: new Set(['raton']) });
    expect(v.has('raton')).toBe(true);
  });
  it('menos etiquetas cuanto más lejos', () => {
    expect(maxEtiquetas(5)).toBeLessThan(maxEtiquetas(3));
    expect(maxEtiquetas(3)).toBeLessThan(maxEtiquetas(1.6));
  });
});
