import { describe, it, expect } from 'vitest';
import {
  hfov, fovMenor, distanciaPara, fraccionEnPantalla, claseVista, formato, distanciaInicial, zoomMaximo,
  F_PLANO_MIN, F_PLANO_MAX, F_PICO, Z_INICIAL_ESCRITORIO,
} from '../../src/globe/cine-formato.js';
import { encuadre, franjas, DOLLY, FILA_VERTICAL, FILAS_VERTICAL_RESERVA } from '../../src/globe/cine-plano.js';
import { crearVueloCine, ALTURA_ANTIPODAS } from '../../src/globe/cine-vuelo.js';
import { ZOOM_MAX } from '../../src/globe/camara.js';

const RAD = Math.PI / 180;
const VFOV = 42;
const ASPECTOS = [0.46, 0.56, 0.75, 1.33, 1.78, 2.2];

describe('CINE · distancia de cámara por geometría', () => {
  it('hfov = 2·atan(tan(vfov/2)·aspecto) y manda el menor', () => {
    for (const a of ASPECTOS) {
      const h = hfov(VFOV, a);
      expect(Math.tan((h * RAD) / 2)).toBeCloseTo(Math.tan((VFOV * RAD) / 2) * a, 12);
      expect(fovMenor(VFOV, a)).toBeCloseTo(a < 1 ? h : VFOV, 12);
    }
    expect(hfov(VFOV, 1)).toBeCloseTo(VFOV, 12);
  });

  it('d = 1 / sin(f·fovMenor/2): el planeta subtiende exactamente f del ángulo menor', () => {
    for (const a of ASPECTOS) for (const f of [0.6, 0.85, 0.92, 1, 1.1]) {
      const d = distanciaPara(f, VFOV, a);
      expect((2 * Math.asin(1 / d)) / RAD).toBeCloseTo(f * fovMenor(VFOV, a), 9);
    }
  });

  it('valores de referencia (vfov 42°)', () => {
    // Vertical de teléfono: hfov ≈ 20,0° y el plano medio a ~6; en horizontal, como en escritorio.
    expect(hfov(VFOV, 0.46)).toBeCloseTo(20.03, 1);
    expect(distanciaPara(1, VFOV, 0.46)).toBeCloseTo(5.75, 1);
    expect(distanciaPara(1, VFOV, 1.78)).toBeCloseTo(1 / Math.sin(21 * RAD), 9);
    expect(distanciaPara(1, VFOV, 1.33)).toBeCloseTo(distanciaPara(1, VFOV, 2.2), 12);
    // Más estrecho, más lejos.
    const ds = ASPECTOS.map((a) => distanciaPara(0.9, VFOV, a));
    for (let i = 1; i < ds.length; i++) expect(ds[i]).toBeLessThanOrEqual(ds[i - 1] + 1e-12);
  });

  it('el plano medio deja el diámetro entre el 80 % y el 110 % del lado corto, también con el dolly', () => {
    for (const a of ASPECTOS) {
      const lejos = distanciaPara(F_PLANO_MIN, VFOV, a), cerca = distanciaPara(F_PLANO_MAX, VFOV, a);
      expect(fraccionEnPantalla(lejos, VFOV, a), `aspecto ${a}`).toBeGreaterThanOrEqual(0.8);
      expect(fraccionEnPantalla(cerca - DOLLY, VFOV, a), `aspecto ${a}`).toBeLessThanOrEqual(1.1);
    }
  });

  it('plano general (f 0,6): el planeta entero, de sobra, en cualquier aspecto', () => {
    for (const a of ASPECTOS) {
      const z = distanciaPara(F_PICO, VFOV, a);
      expect(fraccionEnPantalla(z, VFOV, a)).toBeGreaterThan(0.55);
      expect(fraccionEnPantalla(z, VFOV, a)).toBeLessThan(0.65);
    }
  });
});

describe('CINE · clases de vista (por medidas, no por user agent)', () => {
  it('escritorio, tableta y móvil', () => {
    expect(claseVista(1440, 900)).toBe('escritorio');
    expect(claseVista(1180, 820)).toBe('escritorio'); // aspecto 1,44 y 1180 px: regla de escritorio
    expect(claseVista(1024, 768)).toBe('escritorio');
    expect(claseVista(820, 1180)).toBe('tableta');
    expect(claseVista(1000, 800)).toBe('tableta');
    expect(claseVista(390, 844)).toBe('movil');
    expect(claseVista(844, 390)).toBe('movil');
    expect(claseVista(430, 932)).toBe('movil');
  });
  it('formato: en escritorio no hay distancias propias (las de siempre); fuera, sí', () => {
    expect(formato(1440, 900, VFOV).zPlano).toBe(null);
    expect(formato(1440, 900, VFOV).zPico).toBe(null);
    const m = formato(390, 844, VFOV);
    expect(m.vertical).toBe(true);
    expect(m.panel).toBe('vertical');
    expect(m.zPlano.min).toBeLessThan(m.zPlano.preferida);
    expect(m.zPlano.preferida).toBeLessThan(m.zPlano.max);
    expect(m.zPico).toBeGreaterThan(m.zPlano.max);
    expect(formato(1000, 800, VFOV).panel).toBe('lado');
    // Líneas del panel: 6 en vertical, 5 en el teléfono en horizontal, sin tope en tableta horizontal y escritorio.
    expect(m.maxFilas).toBe(6);
    expect(formato(820, 1180, VFOV).maxFilas).toBe(6);
    expect(formato(844, 390, VFOV).maxFilas).toBe(5);
    expect(formato(1000, 800, VFOV).maxFilas).toBe(Infinity);
    expect(formato(1440, 900, VFOV).maxFilas).toBe(Infinity);
  });
});

describe('CINE · franjas', () => {
  it('en vertical, finas: 8 % de la altura como mucho', () => {
    for (const [w, h] of [[390, 844], [430, 932], [820, 1180], [360, 780]]) {
      expect(franjas(w, h)).toBeLessThanOrEqual(0.08 * h + 0.5);
      expect(franjas(w, h)).toBeGreaterThan(0.05 * h);
    }
  });
  it('en horizontal fuera del escritorio, a 2,39:1 como siempre (tableta)', () => {
    const f = franjas(1000, 700);
    expect(1000 / (700 - 2 * f)).toBeCloseTo(2.39, 1);
  });
});

describe('CINE · vista normal', () => {
  it('en escritorio, 2,9 y el tope de zoom de siempre', () => {
    for (const [w, h] of [[1440, 900], [1920, 1080], [1180, 820], [1024, 768]]) {
      expect(distanciaInicial({ ancho: w, alto: h, vfov: VFOV, inferior: 0 })).toBe(Z_INICIAL_ESCRITORIO);
    }
    expect(zoomMaximo(Z_INICIAL_ESCRITORIO, ZOOM_MAX)).toBe(ZOOM_MAX);
  });
  it('en móvil, con la hoja plegada, el planeta entero a la vista', () => {
    for (const [w, h, inf] of [[390, 844, 100], [430, 932, 100], [360, 640, 96], [820, 1180, 0], [844, 390, 96]]) {
      const z = distanciaInicial({ ancho: w, alto: h, vfov: VFOV, inferior: inf });
      const focal = (h / 2) / Math.tan((VFOV * RAD) / 2);
      const radio = focal * Math.tan(Math.asin(1 / z));
      expect(radio, `${w}x${h}`).toBeLessThanOrEqual(w / 2);
      expect(h / 2 + radio, `${w}x${h}`).toBeLessThanOrEqual(h - inf);
      expect(zoomMaximo(z, ZOOM_MAX)).toBeGreaterThan(z);
    }
  });
});

// Proyección real del globo (como ll2v de engine.js).
import { matrizEuler } from '../../src/globe/cine-vuelo.js';
import { rotacionPara } from '../../src/globe/camara.js';
function ll2v(lat, lng) {
  const phi = (90 - lat) * RAD, th = (lng + 180) * RAD;
  return [-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
}
function proyectar(p, { rotX, rotY, z }, { ancho, alto, fov }) {
  const m = matrizEuler(rotX, rotY), v = ll2v(p.lat, p.lng);
  const X = m[0] * v[0] + m[1] * v[1] + m[2] * v[2], Y = m[3] * v[0] + m[4] * v[1] + m[5] * v[2], Z = m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
  const focal = (alto / 2) / Math.tan((fov * RAD) / 2);
  return { x: ancho / 2 + (focal * X) / (z - Z), y: alto / 2 - (focal * Y) / (z - Z), delante: Z > 1 / z };
}

describe('CINE · encuadre en móvil y tableta', () => {
  const SUCESOS = [
    { lat: 18, lng: -72 }, { lat: 35.7, lng: 139.7 }, { lat: -33.9, lng: 18.4 }, { lat: -0.2, lng: -78.5 },
    { lat: 64.1, lng: -21.9 }, { lat: -54.8, lng: -68.3 }, { lat: 61.2, lng: -149.9 },
  ];
  const VERTICALES = [[390, 844], [430, 932], [820, 1180], [360, 780]];
  it('vertical: en el centro horizontal, algo por encima del centro de la pantalla y visto casi de frente', () => {
    for (const [ancho, alto] of VERTICALES) for (const s of SUCESOS) {
      const v = { ancho, alto, fov: VFOV };
      const e = encuadre(s, v, 0);
      const p = proyectar(s, { ...rotacionPara(e.lat, e.lng), z: e.z }, v);
      const et = `${ancho}x${alto} ${s.lat},${s.lng}`;
      expect(p.delante, et).toBe(true);
      expect(Math.hypot(p.x - e.objetivo.x, p.y - e.objetivo.y), et).toBeLessThan(2);
      expect(Math.abs(p.x - ancho / 2), et).toBeLessThan(2);
      // Lejos del ecuador puede tocar una fila de reserva (centro o algo por debajo).
      expect([0.425, ...FILAS_VERTICAL_RESERVA].some((k) => Math.abs(p.y - alto * k) < 2), et).toBe(true);
    }
  });
  it('vertical: en el sitio de siempre (42,5 %), ángulo de visión ≤ 25° en 390x844 y 430x932', () => {
    for (const [ancho, alto] of [[390, 844], [430, 932]]) for (const s of SUCESOS.slice(0, 4)) {
      const e = encuadre(s, { ancho, alto, fov: VFOV }, 0);
      expect(e.objetivo.y).toBeCloseTo(alto * FILA_VERTICAL, 6);
      const focal = (alto / 2) / Math.tan((VFOV * RAD) / 2);
      const vision = e.inclinacion + Math.atan(Math.abs(e.objetivo.y - alto / 2) / focal) / RAD;
      expect(vision, `${ancho}x${alto} ${s.lat},${s.lng}`).toBeLessThanOrEqual(25);
      // Y tras el dolly de todo el plano, igual.
      expect(vision).toBeGreaterThan(5);
    }
  });
  it('plano medio: diámetro entre el 80 % y el 110 % del lado corto (al llegar y tras el dolly)', () => {
    for (const [ancho, alto] of [...VERTICALES, [844, 390], [932, 430], [1000, 800]]) for (const s of SUCESOS.slice(0, 4)) {
      const e = encuadre(s, { ancho, alto, fov: VFOV }, 1);
      for (const z of [e.z, e.z - DOLLY]) {
        const fr = fraccionEnPantalla(z, VFOV, ancho / alto);
        expect(fr, `${ancho}x${alto} z ${z}`).toBeGreaterThanOrEqual(0.8);
        expect(fr, `${ancho}x${alto} z ${z}`).toBeLessThanOrEqual(1.1);
      }
    }
  });
  it('vuelo a las antípodas en vertical: en el pico, el planeta entero (plano general)', () => {
    const a = 390 / 844;
    const f = formato(390, 844, VFOV);
    const z0 = f.zPlano.preferida;
    const v = crearVueloCine({ rotX: 0, rotY: 0, z: z0 }, { rotX: 0, rotY: Math.PI, z: z0 }, { pico: f.zPico });
    expect(v.en(0.5).z).toBeCloseTo(f.zPico, 6);
    expect(fraccionEnPantalla(v.en(0.5).z, VFOV, a)).toBeCloseTo(0.6, 1);
    // Sin pico, el de siempre.
    const d = crearVueloCine({ rotX: 0, rotY: 0, z: 2.8 }, { rotX: 0, rotY: Math.PI, z: 2.8 });
    expect(d.en(0.5).z).toBeCloseTo(ALTURA_ANTIPODAS, 6);
  });
});
