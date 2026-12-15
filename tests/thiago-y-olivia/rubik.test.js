import { describe, it, expect } from 'vitest';
import * as C from '../../public/thiago-y-olivia/js/rubik-modelo.js';

const S0 = C.solved();
const ALL = ['R', 'L', 'U', 'D', 'F', 'B'].flatMap(f => [f, f + "'", f + '2']);

describe('modelo del cubo', () => {
  it('54 pegatinas, 9 de cada color, resuelto', () => {
    expect(S0.length).toBe(54);
    for (const f of Object.keys(C.COLORS)) expect(S0.filter(s => s.c === f).length).toBe(9);
    expect(C.isSolved(S0)).toBe(true);
  });
  for (const m of ALL) it(`${m} y su inverso vuelven al inicio; cuatro cuartos son identidad`, () => {
    const a = C.applyMove(S0, m);
    expect(C.same(a, S0)).toBe(false);
    expect(C.same(C.applyMove(a, C.invertMove(m)), S0)).toBe(true);
    expect(C.same(C.applyAlg(S0, [m, m, m, m]), S0)).toBe(true);
  });
  it('sentidos estándar: R sube el frente, U lleva el frente a la izquierda, F lleva arriba a la derecha', () => {
    const r = C.applyMove(S0, 'R');
    expect(C.colorAt(r, [1, 1, 1], [0, 1, 0])).toBe('F');
    const u = C.applyMove(S0, 'U');
    expect(C.colorAt(u, [-1, 1, 1], [-1, 0, 0])).toBe('F');
    const f = C.applyMove(S0, 'F');
    expect(C.colorAt(f, [1, 1, 1], [1, 0, 0])).toBe('U');
  });
  it('periodos conocidos', () => {
    const sexy = C.parseAlg("R U R' U'");
    expect(C.same(C.applyAlg(S0, Array(6).fill(sexy).flat()), S0)).toBe(true);
    expect(C.same(C.applyAlg(S0, Array(5).fill(sexy).flat()), S0)).toBe(false);
    const sune = C.parseAlg("R U R' U R U2 R'");
    expect(C.same(C.applyAlg(S0, Array(6).fill(sune).flat()), S0)).toBe(true);
    expect(C.same(C.applyAlg(S0, Array(3).fill(sune).flat()), S0)).toBe(false);
  });
  it('cualquier mezcla y su inversa vuelven al inicio', () => {
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 50; i++) {
      const sc = C.scramble(25, rnd);
      expect(C.same(C.applyAlg(C.applyAlg(S0, sc), C.invertAlg(sc)), S0)).toBe(true);
      expect(C.same(C.applyAlg(S0, C.simplify([...sc, ...C.invertAlg(sc).slice(0, 10)])), C.applyAlg(S0, [...sc, ...C.invertAlg(sc).slice(0, 10)]))).toBe(true);
    }
    expect(C.simplify(['R', "R'", 'U', 'U', 'U'])).toEqual(["U'"]);
    expect(C.quarters("R2 U'")).toEqual(['R', 'R', "U'"]);
  });
});

describe('algoritmos del método por capas', () => {
  const lastLayerOnly = alg => {
    const s = C.applyAlg(S0, alg);
    return C.twoLayers(s) && !C.same(s, S0);
  };
  it('cruz, Sune, A-perm y U-perm solo tocan la última capa', () => {
    for (const a of ["F R U R' U' F'", "R U R' U R U2 R'", "R' F R' B2 R F' R' B2 R2", "R U' R U R U R U' R' U' R2"]) expect(lastLayerOnly(a)).toBe(true);
  });
  it('Sune orienta sin mover aristas de orientación; A-perm y U-perm conservan la cara amarilla', () => {
    expect(C.yellowCross(C.applyAlg(S0, "R U R' U R U2 R'"))).toBe(true);
    expect(C.yellowFace(C.applyAlg(S0, "R U R' U R U2 R'"))).toBe(false);
    expect(C.yellowFace(C.applyAlg(S0, "R' F R' B2 R F' R' B2 R2"))).toBe(true);
    expect(C.cornersPlaced(C.applyAlg(S0, "R' F R' B2 R F' R' B2 R2"))).toBe(false);
    expect(C.cornersPlaced(C.applyAlg(S0, "R U' R U R U R U' R' U' R2"))).toBe(true);
    expect(C.yellowCross(C.applyAlg(S0, "F R U R' U' F'"))).toBe(false);
  });
  it('las inserciones de la segunda capa conservan la primera', () => {
    for (const a of ["U R U' R' U' F' U F", "U' L' U L U F U' F'"]) {
      const s = C.applyAlg(S0, C.invertAlg(a));
      expect(C.firstLayer(s)).toBe(true);
      expect(C.twoLayers(s)).toBe(false);
    }
  });
  const prev = [C.firstLayer, C.firstLayer, C.twoLayers, C.yellowCross, C.yellowFace, C.cornersPlaced];
  C.STEPS.forEach((st, i) => it(`paso ${st.name}: solo falta ese paso y el algoritmo lo resuelve`, () => {
    const s = C.stepStart(st);
    expect(prev[i](s)).toBe(true);
    expect(st.check(s)).toBe(false);
    const end = C.applyAlg(s, C.quarters(st.alg));
    expect(st.check(end)).toBe(true);
    expect(C.nextStage(end)).toBeGreaterThan(C.nextStage(s));
  }));
  it('etapas', () => {
    expect(C.nextStage(S0)).toBe(6);
    expect(C.nextStage(C.applyMove(S0, 'D'))).toBe(0);
    expect(C.nextStage(C.applyMove(S0, 'U'))).toBe(5);
  });
});
