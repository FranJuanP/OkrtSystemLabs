/**
 * Fase de cámara · vuelos del globo (src/globe/camara.js).
 */
import { describe, it, expect } from 'vitest';
import {
  easeInOutCubic, rotacionPara, puntoMirado, anguloEntre, duracionVuelo, crearVuelo,
  desenrollar, puntoDelArco, ZOOM_MIN, ZOOM_MAX, ROT_X_MAX, VUELO_MIN_MS, VUELO_MAX_MS,
} from '../../src/globe/camara.js';

const RAD = Math.PI / 180;
/** ll2v de engine.js, sin three. */
const ll2v = (lat, lng) => {
  const phi = (90 - lat) * RAD, th = (lng + 180) * RAD;
  return [-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
};
/** Euler XYZ de three: v' = Rx · Ry · v. */
const girar = ([x, y, z], rx, ry) => {
  const x1 = x * Math.cos(ry) + z * Math.sin(ry), z1 = -x * Math.sin(ry) + z * Math.cos(ry);
  return [x1, y * Math.cos(rx) - z1 * Math.sin(rx), y * Math.sin(rx) + z1 * Math.cos(rx)];
};

describe('easeInOutCubic', () => {
  it('va de 0 a 1, simétrica, con la mitad en 0,5', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 12);
    for (const t of [0.1, 0.25, 0.4]) expect(easeInOutCubic(t) + easeInOutCubic(1 - t)).toBeCloseTo(1, 12);
  });
  it('arranca y llega suave (cúbica) y es monótona', () => {
    expect(easeInOutCubic(0.1)).toBeCloseTo(0.004, 6);
    expect(1 - easeInOutCubic(0.9)).toBeCloseTo(0.004, 6);
    let prev = -1;
    for (let i = 0; i <= 100; i++) { const e = easeInOutCubic(i / 100); expect(e).toBeGreaterThanOrEqual(prev); prev = e; }
  });
  it('recorta fuera de [0, 1]', () => {
    expect(easeInOutCubic(-2)).toBe(0);
    expect(easeInOutCubic(3)).toBe(1);
  });
});

describe('rotación que pone un punto de frente', () => {
  it('con la rotación de rotacionPara, ll2v(lat, lon) queda en +Z (hacia la cámara)', () => {
    for (const [lat, lon] of [[0, 0], [40.4, -3.7], [-33.9, 151.2], [64, -150], [-60, 20], [10, 179.9]]) {
      const { rotX, rotY } = rotacionPara(lat, lon);
      const [x, y, z] = girar(ll2v(lat, lon), rotX, rotY);
      expect(x).toBeCloseTo(0, 9);
      expect(y).toBeCloseTo(0, 9);
      expect(z).toBeCloseTo(1, 9);
    }
  });
  it('puntoMirado es la inversa', () => {
    const { rotX, rotY } = rotacionPara(35.7, 139.7);
    const p = puntoMirado(rotX, rotY);
    expect(p.lat).toBeCloseTo(35.7, 9);
    expect(p.lon).toBeCloseTo(139.7, 9);
  });
  it('la latitud se recorta como el arrastre (±1,35 rad)', () => {
    expect(rotacionPara(89, 0).rotX).toBe(ROT_X_MAX);
    expect(rotacionPara(-89, 0).rotX).toBe(-ROT_X_MAX);
  });
  it('desenrollar elige la vuelta más cercana', () => {
    expect(desenrollar(0.1, 4 * Math.PI)).toBeCloseTo(4 * Math.PI + 0.1, 12);
    expect(desenrollar(Math.PI - 0.1, -Math.PI + 0.05)).toBeCloseTo(-Math.PI - 0.1, 12);
  });
});

describe('duración', () => {
  it('de 1,2 s al lado a 2,5 s a las antípodas, creciente', () => {
    expect(duracionVuelo(0)).toBe(VUELO_MIN_MS);
    expect(duracionVuelo(Math.PI)).toBe(VUELO_MAX_MS);
    expect(duracionVuelo(Math.PI / 2)).toBeCloseTo(1850, 6);
    expect(duracionVuelo(10)).toBe(VUELO_MAX_MS);
  });
});

describe('trayectoria del vuelo', () => {
  const desde = { ...rotacionPara(40.4, -3.7), z: 2.9 };   // Madrid
  const hasta = { lat: 35.7, lon: 139.7, z: 2.4 };        // Tokio

  it('empieza exactamente donde está el globo y acaba de frente al destino', () => {
    const v = crearVuelo(desde, hasta);
    const a = v.en(0), b = v.en(1);
    expect(a.rotX).toBe(desde.rotX); expect(a.rotY).toBe(desde.rotY); expect(a.z).toBe(2.9);
    const p = puntoMirado(b.rotX, b.rotY);
    expect(p.lat).toBeCloseTo(35.7, 6);
    expect(p.lon).toBeCloseTo(139.7, 6);
    expect(b.z).toBe(2.4);
  });

  it('sigue el círculo máximo: cada punto intermedio está sobre el arco', () => {
    const v = crearVuelo(desde, hasta);
    const total = anguloEntre({ lat: 40.4, lon: -3.7 }, { lat: 35.7, lon: 139.7 });
    for (const u of [0.2, 0.5, 0.8]) {
      const s = v.en(u);
      const p = puntoMirado(s.rotX, s.rotY);
      const a = anguloEntre({ lat: 40.4, lon: -3.7 }, p);
      const b = anguloEntre(p, { lat: 35.7, lon: 139.7 });
      expect(a + b).toBeCloseTo(total, 6);
      expect(a / total).toBeCloseTo(easeInOutCubic(u), 6);
    }
  });

  it('se aleja a mitad de camino, más cuanto más largo, sin salir del rango de zoom', () => {
    const largo = crearVuelo(desde, hasta);
    const corto = crearVuelo(desde, { lat: 48.9, lon: 2.35, z: 2.4 }); // París
    const zMedioLargo = largo.en(0.5).z, zMedioCorto = corto.en(0.5).z;
    expect(zMedioLargo).toBeGreaterThan(2.9);
    expect(zMedioLargo - 2.65).toBeGreaterThan(zMedioCorto - 2.65);
    for (let i = 0; i <= 50; i++) {
      const z = largo.en(i / 50).z;
      expect(z).toBeGreaterThanOrEqual(ZOOM_MIN);
      expect(z).toBeLessThanOrEqual(ZOOM_MAX);
    }
  });

  it('no da saltos de giro: rotY cambia poco de un paso al siguiente', () => {
    const v = crearVuelo({ ...rotacionPara(10, 170), z: 3 }, { lat: -10, lon: -170, z: 3 });
    let prev = v.en(0).rotY;
    for (let i = 1; i <= 200; i++) {
      const r = v.en(i / 200).rotY;
      expect(Math.abs(r - prev)).toBeLessThan(0.05);
      prev = r;
    }
  });

  it('su duración depende de la distancia angular', () => {
    expect(crearVuelo(desde, hasta).duracion).toBeGreaterThan(crearVuelo(desde, { lat: 48.9, lon: 2.35 }).duracion);
  });

  it('puntoDelArco: extremos y punto medio del ecuador', () => {
    const m = puntoDelArco({ lat: 0, lon: 0 }, { lat: 0, lon: 90 }, 0.5);
    expect(m.lat).toBeCloseTo(0, 9);
    expect(m.lon).toBeCloseTo(45, 9);
  });
});
