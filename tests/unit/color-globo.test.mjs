/**
 * Fase de imagen · la paleta de categorías sobrevive al post-proceso.
 *
 * La simulación de deuteranopía y protanopía (Machado 2009) y la ΔE00 están
 * en apoyo/color.mjs. Primero se calibra: con los colores tal cual tiene
 * que salir la cifra documentada en src/globe/categorias.js (ΔE00 mínimo
 * de 10,8 entre las cinco categorías principales, conflicto/incendio con
 * deuteranopía). Luego se comprueba lo que hace el globo:
 *
 *   - el bloom suma el mismo color difuminado: no cambia el tono;
 *   - la salida es sRGB sin tone mapping, así que el marcador conserva su
 *     hexadecimal; el AgX global, que se descartó, sí rompía la paleta.
 */
import { describe, it, expect } from 'vitest';
import { CATEGORIAS } from '../../src/globe/categorias.js';
import {
  AJUSTES_POR_DEFECTO, MASCARA_BRILLO, rodillaBrillo, mascaraBrillo, gradoCine,
} from '../../src/globe/postproceso.js';
import {
  hexARgb, aLineal, aSrgb, simular, linALab, de2000, tono, tonoOk, agx,
} from './apoyo/color.mjs';

const PRINCIPALES = ['conflicto', 'seguridad', 'sismo', 'incendio', 'ciber'];
const VISIONES = ['normal', 'deuteranopia', 'protanopia'];
const lineal = (k) => hexARgb(CATEGORIAS[k].color).map(aLineal);

/** Separación mínima entre las cinco con la transformación f (lineal → lineal en pantalla). */
function separacionMinima(f) {
  let min = Infinity;
  let par = '';
  for (const v of VISIONES) {
    for (let i = 0; i < PRINCIPALES.length; i++) {
      for (let j = i + 1; j < PRINCIPALES.length; j++) {
        const a = linALab(simular(f(lineal(PRINCIPALES[i])), v));
        const b = linALab(simular(f(lineal(PRINCIPALES[j])), v));
        const d = de2000(a, b);
        if (d < min) { min = d; par = `${PRINCIPALES[i]}/${PRINCIPALES[j]} ${v}`; }
      }
    }
  }
  return { min, par };
}

/** smoothstep de GLSL. */
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * Lo que hace el pase final de postproceso.js con un píxel cuyo pase de
 * brillo vale `fuente`: escena + bloom · fuerza · (1 − máscara), recortado.
 * En el centro de un marcador la fuente es el propio color; el bloom que
 * le llega es, como mucho, su mismo color (difuminado de sí mismo).
 */
const pixelFinal = (escena, fuente, bloom, fuerza, alfa = 0) => {
  const m = mascaraBrillo(fuente, alfa);
  // La rodilla del bloom (zonas densas) va antes de sumar.
  const b = rodillaBrillo(bloom, AJUSTES_POR_DEFECTO.bloomRodilla);
  return escena.map((x, i) => Math.min(1, x + b[i] * fuerza * (1 - m)));
};
const centroDeMarcador = (k) => (c) => pixelFinal(c, c, c, k);
/** Sin máscara (como estaba en la primera versión): lo que se descartó. */
const sinMascara = (k) => (c) => c.map((x) => Math.min(1, x * (1 + k)));

describe('Simulación de daltonismo: calibrada con la cifra documentada', () => {
  it('ΔE00 mínimo 10,8 (conflicto/incendio con deuteranopía) con los colores tal cual', () => {
    const { min, par } = separacionMinima((c) => c);
    expect(min).toBeCloseTo(10.8, 1);
    expect(par).toBe('conflicto/incendio deuteranopia');
  });

  it('sRGB ⇄ lineal ida y vuelta', () => {
    for (const x of [0, 0.002, 0.04, 0.2, 0.5, 0.99, 1]) expect(aSrgb(aLineal(x))).toBeCloseTo(x, 9);
  });
});

describe('Post-proceso del globo y paleta de categorías', () => {
  it('las cinco categorías son lo bastante brillantes para que la máscara las cubra entera', () => {
    for (const k of PRINCIPALES) expect(Math.max(...lineal(k)), k).toBeGreaterThan(MASCARA_BRILLO[1]);
  });

  it('en el marcador el bloom no suma nada: color exacto, mismo tono y misma separación', () => {
    for (const k of PRINCIPALES) {
      for (const fuerza of [0.25, AJUSTES_POR_DEFECTO.bloomFuerza, 1]) {
        const c = lineal(k);
        expect(centroDeMarcador(fuerza)(c), `${k} con bloom ${fuerza}`).toEqual(c);
      }
    }
    const { min } = separacionMinima(centroDeMarcador(1));
    expect(min).toBeCloseTo(10.8, 1);
  });

  it('el resplandor de alrededor es el mismo color atenuado: mismo tono en OKLab (≤ 1°)', () => {
    for (const k of PRINCIPALES) {
      const c = lineal(k);
      for (const fuerza of [0.25, AJUSTES_POR_DEFECTO.bloomFuerza, 1]) {
        for (const cobertura of [0.1, 0.4, 0.9]) {
          // Fuera del marcador: fondo negro, sin fuente, y bloom = color × cobertura.
          const halo = pixelFinal([0, 0, 0], [0, 0, 0], c.map((x) => x * cobertura), fuerza);
          const d = Math.abs(tonoOk(halo) - tonoOk(c));
          expect(Math.min(d, 360 - d), `${k}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('sumado encima del marcador, sin máscara, sí cambiaba el tono y juntaba categorías', () => {
    const d = Math.abs(tono(sinMascara(1)(lineal('conflicto'))) - tono(lineal('conflicto')));
    expect(d).toBeGreaterThan(5);
    expect(separacionMinima(sinMascara(0.25)).min).toBeLessThan(10);
  });

  it('el AgX global, descartado, sí juntaba categorías: por eso va solo en el planeta', () => {
    const { min, par } = separacionMinima((c) => agx(c, 1));
    expect(min).toBeLessThan(7);
    expect(par).toMatch(/deuteranopia/);
  });
});

describe('Jerarquía y CINE: la paleta se mantiene', () => {
  it('marcador sin bloom propio (no CRÍTICO) bajo el resplandor de un vecino: el alfa lo enmascara, color exacto', () => {
    for (const k of PRINCIPALES) {
      for (const vecino of PRINCIPALES) {
        const c = lineal(k);
        // Su fuente en el pase de brillo es negra (no aporta bloom) y alfa 1.
        const b = lineal(vecino).map((x) => x * 0.6);
        expect(pixelFinal(c, [0, 0, 0], b, 1, 1), `${k} junto a ${vecino}`).toEqual(c);
      }
    }
  });

  it('sin la máscara por alfa, el resplandor vecino sí juntaba categorías (por eso va)', () => {
    const b = rodillaBrillo(lineal('seguridad').map((x) => x * 0.3), AJUSTES_POR_DEFECTO.bloomRodilla);
    const { min } = separacionMinima((c) => c.map((x, i) => Math.min(1, x + b[i])));
    expect(min).toBeLessThan(10);
  });

  it('gradación de CINE: ΔE00 mínimo 10,8 con daltonismo', () => {
    const { min } = separacionMinima((c) => gradoCine(c.map(aSrgb)).map(aLineal));
    expect(min).toBeGreaterThanOrEqual(10.8 - 0.05);
  });

  it('gradación de CINE: el negro va a 0 y lo neutro tira levemente a frío, sin verde', () => {
    expect(gradoCine([0.01, 0.012, 0.011])).toEqual([0, 0, 0]);
    const [r, g, b] = gradoCine([0.4, 0.4, 0.4]);
    expect(b).toBeGreaterThan(r);
    expect(g).toBeLessThanOrEqual(0.4);
  });
});
