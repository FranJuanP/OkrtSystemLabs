import { describe, it, expect } from 'vitest';
import * as K from '../../public/thiago-y-olivia/js/calculo.js';

const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const digits = n => String(n).length;
const parse = t => t.replace(/\./g, '');

describe('Cálculo extremo: niveles adaptativos', () => {
  it('arranca en el nivel 1, sube al acertar y baja al fallar, entre 0 y 3', () => {
    expect(K.START_LEVEL).toBe(1);
    expect(K.nextLevel(1, true)).toBe(2);
    expect(K.nextLevel(1, false)).toBe(0);
    expect(K.nextLevel(3, true)).toBe(3);
    expect(K.nextLevel(0, false)).toBe(0);
  });

  it('cada ronda de 8 mezcla los cuatro tipos, dos de cada, sin repetir seguidos', () => {
    const rnd = seeded(5);
    for (let r = 0; r < 200; r++) {
      const p = K.roundPlan(rnd);
      expect(p).toHaveLength(8);
      for (const k of K.KINDS) expect(p.filter(x => x === k)).toHaveLength(2);
      for (let i = 1; i < 8; i++) expect(p[i]).not.toBe(p[i - 1]);
    }
  });

  it('sumas y restas: 3, 4, 5 y 6 cifras según el nivel, con resultado correcto', () => {
    const rnd = seeded(9);
    for (let l = 0; l < 4; l++) for (let r = 0; r < 100; r++) {
      const [t, ans] = K.mathQuestion(l, 'suma', rnd);
      const [a, b] = parse(t).split(' + ').map(Number);
      expect([digits(a), digits(b)]).toEqual([l + 3, l + 3]);
      expect(a + b).toBe(ans);
      const [t2, ans2] = K.mathQuestion(l, 'resta', rnd);
      const [c, d] = parse(t2).split(' − ').map(Number);
      expect([digits(c), digits(d)]).toEqual([l + 3, l + 3]);
      expect(c - d).toBe(ans2);
      expect(ans2).toBeGreaterThan(0);
    }
  });

  it('productos: tablas, 2 × 1, 3 × 1 y 2 × 2 cifras', () => {
    const rnd = seeded(3);
    const want = [[1, 2], [2, 1], [3, 1], [2, 2]];
    for (let l = 0; l < 4; l++) for (let r = 0; r < 100; r++) {
      const [t, ans] = K.mathQuestion(l, 'producto', rnd);
      const [a, b] = parse(t).split(' × ').map(Number);
      expect(a * b).toBe(ans);
      if (l === 0) { expect(a).toBeGreaterThanOrEqual(2); expect(a).toBeLessThanOrEqual(10); expect(b).toBeLessThanOrEqual(10); }
      else expect([digits(a), digits(b)]).toEqual(want[l]);
    }
  });

  it('nivel 0: divisiones inversas de las tablas; niveles 1 a 3: raíces exactas hasta 100, 400 y 900', () => {
    const rnd = seeded(11);
    for (let r = 0; r < 100; r++) {
      const [t, ans] = K.mathQuestion(0, 'raiz', rnd);
      const [a, b] = t.split(' ÷ ').map(Number);
      expect(a / b).toBe(ans);
      expect(b).toBeLessThanOrEqual(10); expect(ans).toBeLessThanOrEqual(10);
    }
    const max = [0, 100, 400, 900];
    for (let l = 1; l < 4; l++) for (let r = 0; r < 100; r++) {
      const [t, ans] = K.mathQuestion(l, 'raiz', rnd);
      expect(t.startsWith('√')).toBe(true);
      const n = Number(t.slice(1));
      expect(ans * ans).toBe(n);
      expect(n).toBeLessThanOrEqual(max[l]);
    }
  });

  it('cada tipo trae una pista propia, sin rayas largas', () => {
    const rnd = seeded(2);
    for (let l = 0; l < 4; l++) for (const k of K.KINDS) {
      const [t, , hint] = K.mathQuestion(l, k, rnd);
      expect(hint.length).toBeGreaterThan(20);
      expect(t + hint).not.toMatch(/[—–]/);
    }
    expect(K.mathQuestion(2, 'raiz', rnd)[2]).toMatch(/multiplicado por sí mismo/);
    expect(K.mathQuestion(0, 'raiz', rnd)[2]).toMatch(/tabla/);
    expect(K.mathQuestion(3, 'producto', rnd)[2]).toMatch(/×/);
  });
});

describe('Templo del dragón, prueba 2', () => {
  it('a × b + c con factores de 2 a 10 y c hasta 50 al empezar', () => {
    const rnd = seeded(4);
    for (let n = 1; n < 200; n++) {
      if (n % 3 === 0) continue;
      const o = K.dragonQuestion(0, n, rnd, 7);
      const [, a, b, c] = o.q.match(/^(\d+) × (\d+) \+ (\d+)$/).map(Number);
      expect(a).toBeGreaterThanOrEqual(2); expect(a).toBeLessThanOrEqual(10);
      expect(b).toBeGreaterThanOrEqual(2); expect(b).toBeLessThanOrEqual(10);
      expect(c).toBeLessThanOrEqual(50);
      expect(o.answer).toBe(a * b + c);
    }
  });

  it('crece con los aciertos: c hasta 200 y factores hasta 12', () => {
    const rnd = seeded(8);
    let maxF = 0, maxC = 0;
    for (let n = 1; n < 400; n++) {
      if (n % 3 === 0) continue;
      const [, a, b, c] = K.dragonQuestion(7, n, rnd, 7).q.match(/^(\d+) × (\d+) \+ (\d+)$/).map(Number);
      maxF = Math.max(maxF, a, b); maxC = Math.max(maxC, c);
    }
    expect(maxF).toBe(12);
    expect(maxC).toBeGreaterThan(150);
    expect(maxC).toBeLessThanOrEqual(200);
  });

  it('cada tercera operación es una raíz exacta más un número', () => {
    const rnd = seeded(6);
    for (const n of [3, 6, 9, 12]) {
      const o = K.dragonQuestion(5, n, rnd, 7);
      const [, sq, c] = o.q.match(/^√(\d+) \+ (\d+)$/).map(Number);
      expect(Number.isInteger(Math.sqrt(sq))).toBe(true);
      expect(o.answer).toBe(Math.sqrt(sq) + c);
    }
  });

  it('10.000 preguntas: carril correcto repartido (28 a 38 % en cada posición) y ninguna opción consecutiva', () => {
    const rnd = seeded(12), lanes = { '-1': 0, 0: 0, 1: 0 };
    let close = 0;
    const N = 10000;
    for (let n = 1; n <= N; n++) {
      const o = K.dragonQuestion(n % 8, n, rnd, 7);
      expect(new Set(o.ans).size).toBe(3);
      expect([...o.ans].sort((x, y) => x - y)).toEqual(o.ans);
      expect(o.ans[o.a + 1]).toBe(o.answer);
      expect(o.ans.every(v => v > 0)).toBe(true);
      if (o.ans[1] - o.ans[0] < K.MIN_GAP || o.ans[2] - o.ans[1] < K.MIN_GAP) close++;
      lanes[o.a]++;
    }
    expect(close).toBe(0);
    for (const k of ['-1', '0', '1']) {
      expect(lanes[k] / N).toBeGreaterThanOrEqual(0.28);
      expect(lanes[k] / N).toBeLessThanOrEqual(0.38);
    }
  });

  it('los errores son los típicos: un factor de más o de menos, despiste de decenas, raíz uno arriba o abajo', () => {
    const rnd = seeded(13);
    for (let n = 1; n <= 2000; n++) {
      const o = K.dragonQuestion(n % 8, n, rnd, 7);
      const wrong = o.ans.filter(v => v !== o.answer);
      const m = o.q.match(/^(\d+) × (\d+) \+ (\d+)$/);
      const ok = m ? [+m[1], +m[2], 10, +m[1] + 10, +m[2] + 10] : [10, 9, 11, 20]; // raíz ±1 va con el despiste de decenas (±9, ±11)
      for (const v of wrong) expect(ok).toContain(Math.abs(v - o.answer));
      expect(o.errors.length).toBe(2);
      for (const t of o.errors) expect(m ? ['factor', 'decenas', 'factor-decenas'] : ['decenas', 'raiz-decenas']).toContain(t);
    }
  });
});
