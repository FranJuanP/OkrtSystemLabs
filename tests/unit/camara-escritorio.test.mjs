/**
 * Regresión: la cámara de CINE en escritorio (aspecto ≥ 1,3 y ancho ≥ 1024)
 * no cambia con el encuadre adaptado a móvil y tableta. Compara con la foto
 * tomada con el código anterior (apoyo/camara-escritorio.json, generada por
 * apoyo/generar-camara-escritorio.mjs antes del cambio).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { encuadre, franjas } from '../../src/globe/cine-plano.js';
import { crearVueloCine } from '../../src/globe/cine-vuelo.js';
import { distanciaInicial, formato } from '../../src/globe/cine-formato.js';

const foto = JSON.parse(readFileSync(new URL('./apoyo/camara-escritorio.json', import.meta.url), 'utf8'));

describe('CINE · cámara del escritorio, igual que antes', () => {
  it('franjas', () => {
    for (const [k, v] of Object.entries(foto.franjas)) {
      const [w, h] = k.split('x').map(Number);
      expect(franjas(w, h), k).toBe(v);
    }
  });
  it(`encuadres (${foto.encuadres.length}), al bit`, () => {
    for (const { vista: [ancho, alto], s, lado, e } of foto.encuadres) {
      const n = encuadre(s, { ancho, alto, fov: 42 }, lado);
      const et = `${ancho}x${alto} ${s.lat},${s.lng} lado ${lado}`;
      expect(n.z, et).toBe(e.z);
      expect(+n.lat.toFixed(9), et).toBe(e.lat);
      expect(+n.lng.toFixed(9), et).toBe(e.lng);
      expect(+n.inclinacion.toFixed(9), et).toBe(e.inclinacion);
      expect(+n.objetivo.x.toFixed(9), et).toBe(e.objetivo.x);
      expect(+n.objetivo.y.toFixed(9), et).toBe(e.objetivo.y);
    }
  });
  it('vuelos (con el pico de siempre: el de escritorio no se pasa)', () => {
    for (const { ini, fin, duracion, subida, muestras } of foto.vuelos) {
      const pico = formato(1440, 900, 42).zPico ?? undefined;
      const v = crearVueloCine(ini, fin, { velIni: { rotY: 1e-5, z: -1e-5 }, velFin: { rotY: -1e-5, z: -1e-5 }, pico });
      expect(v.duracion).toBe(duracion);
      expect(+v.subida.toFixed(9)).toBe(subida);
      for (const m of muestras) {
        const p = v.en(m.u);
        expect(+p.z.toFixed(9)).toBe(m.z);
        expect(p.m.map((x) => +x.toFixed(9))).toEqual(m.m);
      }
    }
  });
  it('distancia inicial de la vista normal: 2,9', () => {
    for (const k of Object.keys(foto.franjas)) {
      const [w, h] = k.split('x').map(Number);
      expect(distanciaInicial({ ancho: w, alto: h, vfov: 42, inferior: 0 })).toBe(2.9);
    }
  });
});
