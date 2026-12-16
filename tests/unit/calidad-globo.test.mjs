/**
 * Niveles de calidad del globo (src/globe/calidad.js).
 */
import { describe, it, expect } from 'vitest';
import {
  elegirCalidad, ajustarCalidad, nivelInicial, mediana, esMovil, NIVELES_CALIDAD,
  DESCARTAR_PRIMEROS, VENTANAS_BAJAR, VENTANAS_SUBIR,
} from '../../src/globe/calidad.js';

const fotogramas = (ms, n = 180, primeros = []) => [...primeros, ...Array(n).fill(ms)];

describe('elegir el nivel con los fps de los primeros 3 s', () => {
  it('arranca en medio', () => expect(nivelInicial()).toBe('medio'));

  it('60 fps → alto, 40 → medio, 15 → bajo', () => {
    expect(elegirCalidad(fotogramas(16.7))).toBe('alto');
    expect(elegirCalidad(fotogramas(25))).toBe('medio');
    expect(elegirCalidad(fotogramas(66))).toBe('bajo');
  });

  it('en móvil el tope es medio', () => {
    expect(elegirCalidad(fotogramas(16.7), { movil: true })).toBe('medio');
    expect(elegirCalidad(fotogramas(66), { movil: true })).toBe('bajo');
  });

  it('los tirones del arranque (compilación de shaders) no cuentan', () => {
    const tirones = Array(DESCARTAR_PRIMEROS).fill(400);
    expect(elegirCalidad(fotogramas(16.7, 170, tirones))).toBe('alto');
  });

  it('usa la mediana: unos pocos fotogramas lentos no bajan el nivel', () => {
    const xs = fotogramas(16.7, 150);
    for (let i = 20; i < 60; i += 4) xs[i] = 120;
    expect(elegirCalidad(xs)).toBe('alto');
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 2, 3])).toBe(2.5);
  });

  it('sin datos, el de arranque', () => {
    expect(elegirCalidad([])).toBe('medio');
    expect(elegirCalidad([NaN, 0])).toBe('medio');
  });
});

describe('ajuste dinámico con histéresis', () => {
  it('baja tras varias ventanas lentas seguidas, no por una', () => {
    let e = { nivel: 'alto' };
    e = ajustarCalidad(e, 15);
    expect(e.nivel).toBe('alto');
    for (let i = 1; i < VENTANAS_BAJAR; i++) e = ajustarCalidad(e, 15);
    expect(e.nivel).toBe('medio');
  });

  it('una ventana normal en medio reinicia la cuenta', () => {
    let e = { nivel: 'alto' };
    e = ajustarCalidad(e, 15);
    e = ajustarCalidad(e, 40);
    e = ajustarCalidad(e, 15);
    expect(e.nivel).toBe('alto');
  });

  it('sube tras muchas ventanas rápidas, pero nunca a un nivel del que bajó', () => {
    let e = { nivel: 'medio' };
    for (let i = 0; i < VENTANAS_SUBIR; i++) e = ajustarCalidad(e, 60);
    expect(e.nivel).toBe('alto');
    for (let i = 0; i < VENTANAS_BAJAR; i++) e = ajustarCalidad(e, 10);
    expect(e.nivel).toBe('medio');
    for (let i = 0; i < VENTANAS_SUBIR * 3; i++) e = ajustarCalidad(e, 60);
    expect(e.nivel).toBe('medio');
  });

  it('en móvil no pasa de medio', () => {
    let e = { nivel: 'medio' };
    for (let i = 0; i < VENTANAS_SUBIR * 2; i++) e = ajustarCalidad(e, 60, { movil: true });
    expect(e.nivel).toBe('medio');
  });

  it('no baja de bajo', () => {
    let e = { nivel: 'bajo' };
    for (let i = 0; i < 10; i++) e = ajustarCalidad(e, 2);
    expect(e.nivel).toBe('bajo');
  });
});

describe('niveles', () => {
  it('bajo es el render directo de siempre: sin post-proceso ni grano', () => {
    expect(NIVELES_CALIDAD.bajo.post).toBe(false);
    expect(NIVELES_CALIDAD.bajo.grano).toBe(false);
    expect(NIVELES_CALIDAD.alto.densidadMax).toBeGreaterThan(NIVELES_CALIDAD.medio.densidadMax);
    expect(NIVELES_CALIDAD.alto.texturas).toBe('4k');
    expect(NIVELES_CALIDAD.medio.texturas).toBe('2k');
  });
  it('móvil por ancho o por puntero grueso', () => {
    expect(esMovil({ ancho: 390 })).toBe(true);
    expect(esMovil({ ancho: 1440, punteroGrueso: true })).toBe(true);
    expect(esMovil({ ancho: 1440 })).toBe(false);
  });
});
