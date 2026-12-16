import { describe, it, expect } from 'vitest';
import {
  NIVELES, escalaZoom, Z_REF, CRECER_MAX, alfaBajo, Z_BAJO_VER, Z_BAJO_OCULTO,
  resolverSolapes, PERDEDOR, agrupar, gravedadDeRango, radioToque, RANGO,
} from '../../src/globe/jerarquia.js';
import { ZOOM_MIN, ZOOM_MAX } from '../../src/globe/camara.js';

/** Tamaño aparente relativo al de referencia, a la distancia z. */
const aparente = (z) => (escalaZoom(z) / (z - 1)) / (escalaZoom(Z_REF) / (Z_REF - 1));

describe('jerarquía de marcadores', () => {
  it('los tamaños siguen el encargo: CRÍTICO −30 %, ALTO −50 %, MEDIO y BAJO menores', () => {
    expect(NIVELES.CRITICAL.escala).toBeCloseTo(0.7);
    expect(NIVELES.HIGH.escala).toBeCloseTo(0.5);
    expect(NIVELES.MEDIUM.escala).toBeLessThan(NIVELES.HIGH.escala);
    expect(NIVELES.LOW.escala).toBeLessThan(NIVELES.MEDIUM.escala);
    expect(NIVELES.LOW.alfa).toBeLessThan(1);
  });

  it('halo y bloom: bloom solo en CRÍTICO y a la mitad; sin halo en MEDIO ni BAJO', () => {
    expect(NIVELES.CRITICAL.bloom).toBe(0.5);
    for (const g of ['HIGH', 'MEDIUM', 'LOW']) expect(NIVELES[g].bloom).toBe(0);
    expect(NIVELES.HIGH.halo).toBeGreaterThan(0);
    expect(NIVELES.HIGH.halo).toBeLessThan(NIVELES.CRITICAL.halo);
    expect(NIVELES.MEDIUM.halo).toBe(0);
    expect(NIVELES.LOW.halo).toBe(0);
  });

  it('escalaZoom: 1 en el zoom de referencia', () => {
    expect(escalaZoom(Z_REF)).toBeCloseTo(1);
  });

  it('al alejarse encogen en pantalla; al acercarse crecen poco y con tope', () => {
    expect(aparente(ZOOM_MAX)).toBeLessThan(0.75);
    expect(aparente(4.6)).toBeLessThan(aparente(3.6));
    expect(aparente(2.2)).toBeGreaterThan(1);
    for (let z = ZOOM_MIN; z <= ZOOM_MAX; z += 0.05) expect(aparente(z)).toBeLessThanOrEqual(CRECER_MAX + 1e-9);
    // Monótona: cuanto más cerca, nunca más pequeño en pantalla.
    for (let z = ZOOM_MIN; z < ZOOM_MAX; z += 0.05) expect(aparente(z)).toBeGreaterThanOrEqual(aparente(z + 0.05) - 1e-9);
  });

  it('los BAJOS se ven en todo el rango de zoom (medido) y se apagan más allá', () => {
    for (let z = ZOOM_MIN; z <= ZOOM_MAX; z += 0.1) expect(alfaBajo(z)).toBe(1);
    expect(alfaBajo(Z_BAJO_VER)).toBe(1);
    expect(alfaBajo(Z_BAJO_OCULTO)).toBe(0);
    const m = alfaBajo((Z_BAJO_VER + Z_BAJO_OCULTO) / 2);
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThan(1);
  });

  it('en un solape pierde el de menor gravedad, sea cual sea el orden', () => {
    const a = { id: 'a', x: 100, y: 100, r: 6, rango: RANGO.LOW };
    const b = { id: 'b', x: 104, y: 100, r: 6, rango: RANGO.CRITICAL };
    for (const lista of [[a, b], [b, a]]) {
      const r = resolverSolapes(lista);
      expect(r.get('a')).toBe(PERDEDOR);
      expect(r.has('b')).toBe(false);
    }
  });

  it('sin solape no se toca nada', () => {
    const r = resolverSolapes([
      { id: 'a', x: 0, y: 0, r: 5, rango: 1 }, { id: 'b', x: 30, y: 0, r: 5, rango: 1 },
    ]);
    expect(r.size).toBe(0);
  });

  it('agrupar: junta los cercanos, con la mayor gravedad, y deja sueltos los lejanos', () => {
    const g = agrupar([
      { id: 1, x: 0, y: 0, rango: 2 }, { id: 2, x: 10, y: 5, rango: 4 }, { id: 3, x: 15, y: 0, rango: 1 },
      { id: 4, x: 300, y: 300, rango: 3 },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].ids.sort()).toEqual([1, 2, 3]);
    expect(g[0].rango).toBe(4);
    expect(gravedadDeRango(g[0].rango)).toBe('CRITICAL');
  });

  it('el radio de toque no depende del tamaño del marcador y crece con la distancia', () => {
    const cerca = radioToque(1, 42, 900), lejos = radioToque(3, 42, 900);
    expect(lejos).toBeCloseTo(cerca * 3);
    // 12 px en una ventana de 900 px a distancia 1 con 42°: 12 · 0,7677 / 900.
    expect(cerca).toBeCloseTo(12 * 2 * Math.tan(21 * Math.PI / 180) / 900, 6);
  });
});
