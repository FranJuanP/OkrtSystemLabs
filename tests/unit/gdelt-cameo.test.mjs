/**
 * GDELT: taxonomía CAMEO completa, categoría por actores, calidad mínima
 * y regla de gravedad.
 */
import { describe, it, expect } from 'vitest';
import { CODIGOS, RAICES, etiquetaCameo, raizCameo, familiaCameo } from '../../src/signal/cameo.js';
import { categoriaPorActores, pasaCalidad, gravedadSuceso, AYUDA_GOLDSTEIN } from '../../src/signal/gdelt-geo.js';

describe('CAMEO en español', () => {
  it('los ejemplos de referencia', () => {
    expect(etiquetaCameo('173')).toBe('Detención');
    expect(etiquetaCameo('1711')).toBe('Confiscación de bienes');
    expect(etiquetaCameo('190')).toBe('Uso de fuerza convencional');
    expect(etiquetaCameo('193')).toBe('Enfrentamiento con armas ligeras');
    expect(familiaCameo('183')).toBe('Agresión');
    expect(familiaCameo('202')).toBe('Violencia masiva');
    expect(familiaCameo('1411')).toBe('Protesta');
  });
  it('cubre las 20 raíces y todas sus bases x0', () => {
    expect(Object.keys(RAICES)).toHaveLength(20);
    for (const r of Object.keys(RAICES)) expect(CODIGOS[r + '0'], r + '0').toBeTruthy();
  });
  it('cada subcódigo de 4 cifras tiene su base de 3', () => {
    for (const c of Object.keys(CODIGOS)) {
      if (c.length === 4) expect(CODIGOS[c.slice(0, 3)], c).toBeTruthy();
      expect(RAICES[c.slice(0, 2)], c).toBeTruthy();
    }
  });
  it('si no conoce el código, sube a la base y a la raíz; si no es un código, null', () => {
    expect(etiquetaCameo('1939')).toBe('Enfrentamiento con armas ligeras');
    expect(etiquetaCameo('199')).toBe('Combate');
    expect(etiquetaCameo('19')).toBe('Combate');
    expect(etiquetaCameo('')).toBeNull();
    expect(etiquetaCameo('x19')).toBeNull();
    expect(etiquetaCameo('99')).toBeNull();
    expect(raizCameo('0211')).toBe('02');
  });
  it('ninguna etiqueta queda en inglés', () => {
    const ingles = /\b(the|of|and|attack|fight|use|assault|protest|demand)\b/i;
    for (const [c, t] of Object.entries(CODIGOS)) expect(ingles.test(t), c + ' ' + t).toBe(false);
  });
});

describe('categoría por actores', () => {
  const a = (tipo, pais = '', codigo = '') => ({ tipo, pais, codigo });
  it('policía, delincuencia o justicia sin actores armados: Seguridad', () => {
    expect(categoriaPorActores(a('COP'), a(''))).toBe('seguridad');
    expect(categoriaPorActores(a(''), a('CRM'))).toBe('seguridad');
    expect(categoriaPorActores(a('JUD'), a('EDU'))).toBe('seguridad');
  });
  it('con un actor armado es Conflicto aunque haya policía, delincuencia o justicia', () => {
    expect(categoriaPorActores(a('COP'), a('REB'))).toBe('conflicto');
    expect(categoriaPorActores(a('MIL'), a('CRM'))).toBe('conflicto');
    expect(categoriaPorActores(a('JUD'), a('INS'))).toBe('conflicto');
  });
  it('ejército, rebeldes o insurgentes: Conflicto', () => {
    expect(categoriaPorActores(a('MIL'), a(''))).toBe('conflicto');
    expect(categoriaPorActores(a(''), a('REB'))).toBe('conflicto');
    expect(categoriaPorActores(a('INS'), a('CVL'))).toBe('conflicto');
  });
  it('Estado contra Estado: Conflicto; el mismo Estado o civiles: nada', () => {
    expect(categoriaPorActores(a('', 'RUS', 'RUS'), a('GOV', 'UKR', 'UKRGOV'))).toBe('conflicto');
    expect(categoriaPorActores(a('GOV', 'IRN', 'IRNGOV'), a('GOV', 'IRN', 'IRNGOV'))).toBeNull();
    expect(categoriaPorActores(a('', 'USA', 'USA'), a('', ''))).toBeNull();
    expect(categoriaPorActores(a('CVL'), a('EDU'))).toBeNull();
    expect(categoriaPorActores(a(''), a(''))).toBeNull();
  });
});

describe('calidad y gravedad', () => {
  it('descarta lo que no es el suceso principal o tiene una sola fuente', () => {
    expect(pasaCalidad({ esRaiz: true, fuentes: 2 })).toBe(true);
    expect(pasaCalidad({ esRaiz: false, fuentes: 9 })).toBe(false);
    expect(pasaCalidad({ esRaiz: true, fuentes: 1 })).toBe(false);
    expect(pasaCalidad(null)).toBe(false);
  });
  it('CRÍTICO exige Conflicto, 3 fuentes y Goldstein ≤ −9, las tres', () => {
    expect(gravedadSuceso({ categoria: 'conflicto', fuentes: 3, goldstein: -9, articulos: 1 })).toBe('CRITICAL');
    expect(gravedadSuceso({ categoria: 'seguridad', fuentes: 9, goldstein: -10, articulos: 1 })).toBe('HIGH');
    expect(gravedadSuceso({ categoria: 'conflicto', fuentes: 2, goldstein: -10, articulos: 1 })).toBe('MEDIUM');
    expect(gravedadSuceso({ categoria: 'conflicto', fuentes: 5, goldstein: -8, articulos: 1 })).toBe('MEDIUM');
    expect(gravedadSuceso({ categoria: 'conflicto', fuentes: 2, goldstein: -8, articulos: 25 })).toBe('HIGH');
  });
  it('el tooltip de Goldstein dice que es el valor del tipo, no la intensidad', () => {
    expect(AYUDA_GOLDSTEIN).toMatch(/TIPO de evento/);
    expect(AYUDA_GOLDSTEIN).toMatch(/no mide la intensidad/);
  });
});
