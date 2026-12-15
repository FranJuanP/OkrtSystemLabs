import { describe, it, expect } from 'vitest';
import * as L from '../../public/thiago-y-olivia/js/escuela-logica.js';

describe('escuela de Olivia', () => {
  it('colores: el objetivo está entre los globos, sin repetirse y con 3 a 5 globos', () => {
    const rnd = L.rng(1);
    let prev;
    for (let k = 0; k < 200; k++) {
      const r = k % L.COLOR_ROUNDS, round = L.colorRound(r, rnd, prev);
      expect(round.balloons).toContain(round.target);
      expect(new Set(round.balloons.map(b => b.id)).size).toBe(round.balloons.length);
      expect(round.balloons.length).toBeGreaterThanOrEqual(3);
      expect(round.balloons.length).toBeLessThanOrEqual(5);
      expect(round.target.id).not.toBe(prev);
      prev = round.target.id;
    }
  });
  it('contar: del 1 al 10, tres opciones distintas con la buena', () => {
    const rnd = L.rng(2), seen = new Set();
    for (let k = 0; k < 400; k++) {
      const r = L.countRound(k % 5, rnd);
      seen.add(r.n);
      expect(r.options).toContain(r.n);
      expect(new Set(r.options).size).toBe(3);
      for (const o of r.options) { expect(o).toBeGreaterThanOrEqual(1); expect(o).toBeLessThanOrEqual(10); }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(L.countAloud(3)).toBe('uno, dos, tres. ¡Tres gatitos!');
    expect(L.countAloud(1)).toBe('uno. ¡Un gatito!');
  });
  it('letras: primero vocales, luego O de Olivia y T de Thiago', () => {
    expect(L.LETTER_ROUNDS.slice(0, 5).map(r => r.letter).join('')).toBe('AEIOU');
    expect(L.LETTER_ROUNDS.slice(5).map(r => r.letter + r.word)).toEqual(['OOlivia', 'TThiago']);
    const rnd = L.rng(3);
    L.LETTER_ROUNDS.forEach((_, i) => {
      const r = L.letterRound(i, rnd);
      expect(r.options).toContain(r.letter);
      expect(new Set(r.options).size).toBe(3);
      expect(r.say).toContain(r.letter);
    });
  });
  it('los textos no usan rayas', () => {
    const txt = JSON.stringify([L.PRAISE, L.ACTIVITIES, L.LETTER_ROUNDS, L.retryColor('a', 'b'), L.retryLetter('a', 'b'), L.countAloud(10)]);
    expect(/[–—]/.test(txt)).toBe(false);
  });
});
