import { describe, it, expect } from 'vitest';
import {
  franjas, encuadre, deriva, conFundido, pxDeAngulo, anguloDePx, RAZON,
  Z_MIN, Z_MAX, INCLINACION_MIN, INCLINACION_MAX, DERIVA_GRADOS,
} from '../../src/globe/cine-plano.js';

const VISTAS = [
  { ancho: 1440, alto: 900, fov: 42 },
  { ancho: 1920, alto: 1080, fov: 42 },
  { ancho: 1280, alto: 720, fov: 42 },
  { ancho: 1366, alto: 768, fov: 42 },
];

describe('CINE · dirección de plano', () => {
  it('franjas a 2,39:1 en pantallas normales', () => {
    const f = franjas(1440, 900);
    expect((1440 / (900 - 2 * f))).toBeCloseTo(RAZON, 1);
  });

  it('pantalla ultra ancha: queda franja para el rótulo; vertical: el globo se ve', () => {
    expect(franjas(3440, 1000)).toBeGreaterThanOrEqual(90);
    expect(franjas(400, 900)).toBeLessThanOrEqual(0.22 * 900 + 1);
  });

  it('anguloDePx deshace pxDeAngulo', () => {
    for (const z of [2.4, 2.8, 3.2]) {
      const a = 0.35;
      expect(anguloDePx(pxDeAngulo(a, z, 1172), z, 1172)).toBeCloseTo(a, 6);
    }
  });

  it('distancia de 2,4 a 3,2 e inclinación de 15 a 25°', () => {
    for (const v of VISTAS) for (const lado of [0, 1]) {
      const e = encuadre({ lat: 18, lng: -72 }, v, lado);
      expect(e.z).toBeGreaterThanOrEqual(Z_MIN);
      expect(e.z).toBeLessThanOrEqual(Z_MAX);
      expect(e.inclinacion).toBeGreaterThanOrEqual(INCLINACION_MIN);
      expect(e.inclinacion).toBeLessThanOrEqual(INCLINACION_MAX);
    }
  });

  it('el suceso cae en un tercio: el centro del plano se aparta hacia el lado contrario', () => {
    const v = VISTAS[0];
    const izq = encuadre({ lat: 10, lng: 0 }, v, 0);
    const der = encuadre({ lat: 10, lng: 0 }, v, 1);
    expect(izq.objetivo.x).toBeCloseTo(480);
    expect(der.objetivo.x).toBeCloseTo(960);
    // Suceso a la izquierda → centro al este; a la derecha → al oeste.
    expect(izq.lng).toBeGreaterThan(0);
    expect(der.lng).toBeLessThan(0);
    // Suceso arriba → centro al sur.
    expect(izq.lat).toBeLessThan(10);
  });

  it('la deriva es de 2 a 4° por plano, con dolly hacia dentro', () => {
    const fin = deriva(1);
    const grados = fin.dRotY * 180 / Math.PI;
    expect(grados).toBeGreaterThanOrEqual(2);
    expect(grados).toBeLessThanOrEqual(4);
    expect(DERIVA_GRADOS).toBe(3);
    expect(fin.dZ).toBeLessThan(0);
    expect(deriva(0).dRotY).toBe(0);
    expect(deriva(2).dRotY).toBeCloseTo(fin.dRotY);
  });

  it('fundido solo entre planos lejanos', () => {
    expect(conFundido({ lat: 18, lng: -72 }, { lat: 15, lng: -61 })).toBe(false);
    expect(conFundido({ lat: 18, lng: -72 }, { lat: 15, lng: 40 })).toBe(true);
    expect(conFundido(null, { lat: 0, lng: 0 })).toBe(false);
  });
});
