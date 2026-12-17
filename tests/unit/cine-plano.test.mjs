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

  it('pantalla ultra ancha: queda franja para el rótulo; vertical: franjas finas (8 %)', () => {
    expect(franjas(3440, 1000)).toBeGreaterThanOrEqual(90);
    expect(franjas(400, 900)).toBeLessThanOrEqual(0.08 * 900 + 1);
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

// ── Encuadre comprobado con la proyección real del globo ────────────────
import { matrizEuler } from '../../src/globe/cine-vuelo.js';
import { rotacionPara } from '../../src/globe/camara.js';
import { franjas as franjasR, DERIVA_GRADOS as DERIVA_R, DOLLY as DOLLY_R } from '../../src/globe/cine-plano.js';

const G = Math.PI / 180;
/** Como ll2v (engine.js): el punto del globo en coordenadas de modelo. */
function ll2v(lat, lng) {
  const phi = (90 - lat) * G, th = (lng + 180) * G;
  return [-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
}
/** Píxel en el que se ve (lat, lng) con la cámara en (rotX, rotY, z). */
function proyectar(p, { rotX, rotY, z }, { ancho, alto, fov }) {
  const m = matrizEuler(rotX, rotY), v = ll2v(p.lat, p.lng);
  const X = m[0] * v[0] + m[1] * v[1] + m[2] * v[2], Y = m[3] * v[0] + m[4] * v[1] + m[5] * v[2], Z = m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
  const focal = (alto / 2) / Math.tan(fov * G / 2);
  return { x: ancho / 2 + focal * X / (z - Z), y: alto / 2 - focal * Y / (z - Z), delante: Z > 1 / z };
}

describe('encuadre · con la proyección real', () => {
  const SUCESOS = [
    { nombre: 'Sídney', lat: -33.87, lng: 151.21 }, { nombre: 'Pekín', lat: 39.9, lng: 116.4 },
    { nombre: 'Reikiavik', lat: 64.1, lng: -21.9 }, { nombre: 'Ushuaia', lat: -54.8, lng: -68.3 },
    { nombre: 'Quito', lat: -0.2, lng: -78.5 }, { nombre: 'Anchorage', lat: 61.2, lng: -149.9 },
    { nombre: 'Suva', lat: -18.1, lng: 178.4 }, { nombre: 'Kamchatka', lat: 56, lng: 160 },
  ];
  const PANTALLAS = [{ ancho: 1440, alto: 900, fov: 42 }, { ancho: 1920, alto: 1080, fov: 42 }, { ancho: 1366, alto: 768, fov: 42 }, { ancho: 2560, alto: 1080, fov: 42 }, { ancho: 1024, alto: 768, fov: 42 }];

  it('la cámara de rotacionPara mira de frente al punto (comprobación de la proyección)', () => {
    const v = PANTALLAS[0];
    const c = proyectar({ lat: 30, lng: -45 }, { ...rotacionPara(30, -45), z: 2.6 }, v);
    expect(c.x).toBeCloseTo(720, 6);
    expect(c.y).toBeCloseTo(450, 6);
  });

  it('el suceso cae en el punto fuerte de los tercios (a menos de 2 px), también lejos del ecuador', () => {
    for (const v of PANTALLAS) for (const s of SUCESOS) for (const lado of [0, 1]) {
      const e = encuadre(s, v, lado);
      const p = proyectar(s, { ...rotacionPara(e.lat, e.lng), z: e.z }, v);
      expect(p.delante).toBe(true);
      expect(Math.hypot(p.x - e.objetivo.x, p.y - e.objetivo.y), `${s.nombre} ${v.ancho}x${v.alto} lado ${lado}`).toBeLessThan(2);
    }
  });

  it('nunca a menos de un 15 % de un borde del cuadro visible, en todo el plano (con la deriva)', () => {
    for (const v of PANTALLAS) for (const s of SUCESOS) for (const lado of [0, 1]) {
      const e = encuadre(s, v, lado);
      const f = franjasR(v.ancho, v.alto), h = v.alto - 2 * f;
      const sentido = lado ? -1 : 1;
      const base = { ...rotacionPara(e.lat, e.lng), z: e.z };
      // Inicio y final de la deriva (3° de órbita y dolly), y un poco más.
      for (const u of [0, 0.5, 1, 1.3]) {
        const cam = { rotX: base.rotX, rotY: base.rotY + sentido * DERIVA_R * G * u, z: base.z - DOLLY_R * u };
        const p = proyectar(s, cam, v);
        const etiqueta = `${s.nombre} ${v.ancho}x${v.alto} lado ${lado} u ${u}`;
        expect(p.x, etiqueta).toBeGreaterThanOrEqual(0.15 * v.ancho);
        expect(p.x, etiqueta).toBeLessThanOrEqual(0.85 * v.ancho);
        expect(p.y, etiqueta).toBeGreaterThanOrEqual(f + 0.15 * h);
        expect(p.y, etiqueta).toBeLessThanOrEqual(f + 0.85 * h);
      }
    }
  });
});
