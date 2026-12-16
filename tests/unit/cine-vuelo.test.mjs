import { describe, it, expect } from 'vitest';
import {
  crearVueloCine, matrizEuler, mirado, mult, traspuesta, anguloEntreOrientaciones, suavizado,
  duracionVueloCine, VUELO_CINE_MIN_MS, VUELO_CINE_MAX_MS, ALTURA_ANTIPODAS, ALABEO_MAX,
} from '../../src/globe/cine-vuelo.js';
import { rotacionPara } from '../../src/globe/camara.js';

const RAD = Math.PI / 180;
const pos = (lat, lon, z = 2.4) => ({ ...rotacionPara(lat, lon), z });
const dif = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
const ry = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };

describe('vuelo de CINE · trayectoria', () => {
  it('sale exactamente del plano anterior y llega exactamente al siguiente', () => {
    for (const [a, b] of [[pos(40, -3), pos(35, 139)], [pos(-33.9, 151.2), pos(39.9, 116.4)], [pos(10, 10), pos(-10, -170)]]) {
      const v = crearVueloCine(a, b);
      expect(dif(v.en(0).m, matrizEuler(a.rotX, a.rotY))).toBeLessThan(1e-9);
      expect(dif(v.en(1).m, matrizEuler(b.rotX, b.rotY))).toBeLessThan(1e-6); // menos de un microrradián (acos)
      expect(v.en(0).z).toBeCloseTo(a.z, 9);
      expect(v.en(1).z).toBeCloseTo(b.z, 9);
    }
  });

  it('el punto mirado recorre el círculo máximo entre los dos sucesos', () => {
    const a = pos(48.9, 2.3), b = pos(40.7, -74);
    const v = crearVueloCine(a, b);
    const d0 = mirado(matrizEuler(a.rotX, a.rotY)), d1 = mirado(matrizEuler(b.rotX, b.rotY));
    const n = [d0[1] * d1[2] - d0[2] * d1[1], d0[2] * d1[0] - d0[0] * d1[2], d0[0] * d1[1] - d0[1] * d1[0]];
    for (let i = 1; i < 20; i++) {
      const d = mirado(v.en(i / 20).m);
      // En el plano del círculo máximo: perpendicular a su eje.
      expect(Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2])).toBeLessThan(1e-9);
    }
  });

  it('continuidad de velocidad: sale con la deriva del plano anterior y entra con la del siguiente', () => {
    const a = pos(20, 30, 2.3), b = pos(-5, 80, 2.6);
    const velIni = { rotY: 3 * RAD / 7000, z: -0.08 / 7000 }, velFin = { rotY: -3 * RAD / 8000, z: -0.08 / 8000 };
    const v = crearVueloCine(a, b, { velIni, velFin });
    const T = v.duracion, h = 1e-5, dt = h * T;
    // Despegue: lo que se mueve en dt es lo que movería la deriva sola.
    const derivaIni = mult(matrizEuler(a.rotX, a.rotY), ry(velIni.rotY * dt));
    expect(anguloEntreOrientaciones(v.en(h).m, derivaIni) / dt).toBeLessThan(1e-3 * Math.abs(velIni.rotY));
    expect((v.en(h).z - v.en(0).z) / dt).toBeCloseTo(velIni.z, 9);
    // Llegada: igual con la deriva del plano siguiente.
    const derivaFin = mult(matrizEuler(b.rotX, b.rotY), ry(-velFin.rotY * dt));
    expect(anguloEntreOrientaciones(v.en(1 - h).m, derivaFin) / dt).toBeLessThan(1e-3 * Math.abs(velFin.rotY));
    expect((v.en(1).z - v.en(1 - h).z) / dt).toBeCloseTo(velFin.z, 9);
    // Sin la deriva, sale y llega parado (quíntica).
    const quieto = crearVueloCine(a, b);
    expect(anguloEntreOrientaciones(quieto.en(0).m, quieto.en(h).m) / dt).toBeLessThan(1e-7);
    expect(suavizado(1e-4)).toBeLessThan(1e-10);
  });

  it('la velocidad no da saltos en todo el recorrido (posición y velocidad continuas)', () => {
    const v = crearVueloCine(pos(51.5, -0.1), pos(-33.9, 151.2), { velIni: { rotY: 1e-5, z: -1e-5 }, velFin: { rotY: -1e-5, z: -1e-5 } });
    const N = 600;
    const vel = [];
    let prev = v.en(0);
    for (let i = 1; i <= N; i++) {
      const e = v.en(i / N);
      vel.push(anguloEntreOrientaciones(prev.m, e.m) * N / v.duracion);
      prev = e;
    }
    const max = Math.max(...vel);
    for (let i = 1; i < vel.length; i++) expect(Math.abs(vel[i] - vel[i - 1])).toBeLessThan(max * 0.05);
  });

  it('la altura máxima crece con la distancia: cerca apenas sube; en las antípodas llega a ~4,5', () => {
    const pico = (v) => { let m = -Infinity; for (let i = 0; i <= 200; i++) m = Math.max(m, v.en(i / 200).z); return m; };
    const cerca = crearVueloCine(pos(40, 0), pos(40, 18)); // ~1.500 km
    const media = crearVueloCine(pos(40, 0), pos(0, 90));
    const antipodas = crearVueloCine(pos(30, 0), pos(-30, 180));
    expect(pico(cerca) - 2.4).toBeLessThan(0.25);
    expect(pico(cerca) - 2.4).toBeGreaterThan(0);
    expect(pico(media)).toBeGreaterThan(pico(cerca));
    expect(pico(antipodas)).toBeGreaterThan(pico(media));
    expect(pico(antipodas)).toBeCloseTo(ALTURA_ANTIPODAS, 1);
    // Sube al principio y baja al final: un solo máximo.
    const zs = Array.from({ length: 101 }, (_, i) => antipodas.en(i / 100).z);
    const imax = zs.indexOf(Math.max(...zs));
    for (let i = 1; i <= imax; i++) expect(zs[i]).toBeGreaterThanOrEqual(zs[i - 1] - 1e-12);
    for (let i = imax + 1; i < zs.length; i++) expect(zs[i]).toBeLessThanOrEqual(zs[i - 1] + 1e-12);
  });

  it('el «arriba» no da saltos al cruzar cerca de un polo (sin gimbal flip)', () => {
    // Por encima del polo norte: de 74° N 0° a 74° N 175° E.
    for (const [a, b] of [[pos(74, 0), pos(74, 175)], [pos(-70, -60), pos(-72, 110)], [pos(60, 10), pos(-60, -170)]]) {
      const v = crearVueloCine(a, b);
      const N = 400;
      const pasos = [];
      let prev = v.en(0).m;
      for (let i = 1; i <= N; i++) { const m = v.en(i / N).m; pasos.push(anguloEntreOrientaciones(prev, m)); prev = m; }
      // Paso máximo entre fotogramas: del orden del medio, nunca un tirón.
      const medio = pasos.reduce((x, y) => x + y, 0) / N;
      expect(Math.max(...pasos)).toBeLessThan(medio * 2.2);
      // El arriba de pantalla, en el mundo, gira menos de 2° entre muestras.
      expect(Math.max(...pasos) / RAD).toBeLessThan(2);
    }
  });

  it('el alabeo es ligero (≤ 4°) y nulo al salir y al llegar', () => {
    const v = crearVueloCine(pos(0, 0), pos(0, 120));
    expect(Math.abs(v.alabeo)).toBeLessThanOrEqual(ALABEO_MAX + 1e-12);
    expect(Math.abs(v.alabeo)).toBeGreaterThan(2 * RAD);
    expect(ALABEO_MAX / RAD).toBeGreaterThanOrEqual(3);
    expect(ALABEO_MAX / RAD).toBeLessThanOrEqual(5);
    // Vuelo al este en el ecuador: el giro residual es nulo; lo que se ve girar a mitad es el alabeo.
    expect(Math.abs(v.giro)).toBeLessThan(1e-9);
  });

  it('la duración va de 2,5 a 4,5 s según la distancia', () => {
    expect(duracionVueloCine(0)).toBe(VUELO_CINE_MIN_MS);
    expect(duracionVueloCine(Math.PI)).toBe(VUELO_CINE_MAX_MS);
    expect(VUELO_CINE_MIN_MS).toBe(2500);
    expect(VUELO_CINE_MAX_MS).toBe(4500);
    let antes = 0;
    for (const [a, b] of [[pos(40, 0), pos(40, 18)], [pos(40, 0), pos(0, 90)], [pos(30, 0), pos(-30, 180)]]) {
      const d = crearVueloCine(a, b).duracion;
      expect(d).toBeGreaterThanOrEqual(2500);
      expect(d).toBeLessThanOrEqual(4500);
      expect(d).toBeGreaterThan(antes);
      antes = d;
    }
  });

  it('ángulos degenerados: el mismo punto y las antípodas exactas, sin NaN', () => {
    const mismo = crearVueloCine(pos(10, 20), pos(10, 20));
    const anti = crearVueloCine(pos(0, 0), pos(0, 180));
    for (const v of [mismo, anti]) {
      for (let i = 0; i <= 50; i++) {
        const e = v.en(i / 50);
        expect(e.m.every(Number.isFinite)).toBe(true);
        expect(Number.isFinite(e.z) && Number.isFinite(e.rotX) && Number.isFinite(e.rotY)).toBe(true);
      }
    }
    expect(mismo.omega).toBeLessThan(1e-6);
    expect(anti.omega).toBeCloseTo(Math.PI, 6);
    expect(dif(anti.en(1).m, matrizEuler(0, rotacionPara(0, 180).rotY))).toBeLessThan(1e-6);
  });

  it('los ángulos de Euler equivalentes miran al mismo punto y no saltan de vuelta', () => {
    const v = crearVueloCine(pos(10, -170), pos(20, 170));
    let prev = v.en(0).rotY;
    for (let i = 1; i <= 100; i++) {
      const e = v.en(i / 100);
      expect(dif(mirado(matrizEuler(e.rotX, e.rotY)), mirado(e.m))).toBeLessThan(1e-9);
      if (i < 100) expect(Math.abs(e.rotY - prev)).toBeLessThan(0.2);
      prev = e.rotY;
    }
    expect(traspuesta(traspuesta([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
