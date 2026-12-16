import { describe, it, expect } from 'vitest';
import {
  franjas, encuadre, velocidadDeriva, pxDeAngulo, anguloDePx, RAZON,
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

  it('la deriva suma 3° y un dolly hacia dentro en todo el plano, a velocidad constante', () => {
    for (const ms of [6000, 9000]) {
      const v = velocidadDeriva(ms, 1);
      expect(v.rotY * ms * 180 / Math.PI).toBeCloseTo(DERIVA_GRADOS, 9);
      expect(v.z).toBeLessThan(0);
      expect(velocidadDeriva(ms, -1).rotY).toBeCloseTo(-v.rotY, 15);
    }
    expect(DERIVA_GRADOS).toBe(3);
    // Un plano más largo deriva más despacio (el mismo recorrido).
    expect(velocidadDeriva(9000).rotY).toBeLessThan(velocidadDeriva(6000).rotY);
    expect(Number.isFinite(velocidadDeriva(0).rotY)).toBe(true);
  });
});
