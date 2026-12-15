import { describe, it, expect } from 'vitest';
import * as C from '../../public/thiago-y-olivia/js/rubik-modelo.js';
import * as K from '../../public/thiago-y-olivia/js/rubik-capas.js';

const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;

describe('pista del método por capas', () => {
  it('resuelve mezclas reales de 20 a 25 giros siguiendo solo las pistas, sin retroceder de paso', () => {
    const rnd = seeded(21);
    for (let k = 0; k < 30; k++) {
      const mix = C.scramble(K.SCRAMBLE_MIN + (k % 6), rnd);
      let s = C.applyAlg(C.solved(), mix), guard = 0, stage = C.nextStage(s);
      while (!C.isSolved(s)) {
        const p = K.planFrom(s);
        expect(p.moves.length).toBeGreaterThan(0);
        expect(p.stage).toBe(C.nextStage(s));
        for (const m of p.moves) expect(m).toMatch(/^[RLUDFB]'?$/); // cuartos de vuelta, como los botones
        s = C.applyAlg(s, p.moves);
        expect(C.nextStage(s)).toBeGreaterThanOrEqual(stage);
        stage = C.nextStage(s);
        expect(++guard).toBeLessThan(40);
      }
    }
  });

  it('no deshace la mezcla: la pista sigue los pasos del Entrenador', () => {
    const mix = C.scramble(22, seeded(5));
    const s = C.applyAlg(C.solved(), mix);
    const p = K.planFrom(s);
    expect(p.stage).toBe(0);
    expect(p.part).toBe('la cruz blanca');
    const undo = C.quarters(C.invertAlg(mix));
    expect(p.moves).not.toEqual(undo.slice(0, p.moves.length));
  });

  it('última capa: usa los trucos del Entrenador', () => {
    const step = C.STEPS.find(x => x.id === 'cruz');
    const s = C.stepStart(step);
    const p = K.planFrom(s);
    expect(p.stage).toBe(2);
    expect(C.yellowCross(C.applyAlg(s, p.moves))).toBe(true);
  });

  it('cubo resuelto: no hay pista', () => {
    expect(K.planFrom(C.solved()).moves).toEqual([]);
  });
});

describe('examen final: tiempo, medalla y récord', () => {
  it('mezcla de 20 a 25 giros', () => {
    expect([K.SCRAMBLE_MIN, K.SCRAMBLE_MAX]).toEqual([20, 25]);
  });
  it('oro solo sin pistas', () => {
    expect(K.medal(0)).toBe('Oro');
    expect(K.medal(1)).toBe('Plata');
  });
  it('reloj en minutos y segundos', () => {
    expect(K.clockText(0)).toBe('0:00');
    expect(K.clockText(75.9)).toBe('1:15');
    expect(K.clockText(600)).toBe('10:00');
  });
  it('récord: guarda el mejor tiempo y si alguna vez fue oro', () => {
    let r = K.updateRecord(null, 300, 2);
    expect(r).toEqual({ record: { best: 300, gold: false, solves: 1 }, isNew: true });
    r = K.updateRecord(r.record, 400, 0);
    expect(r).toEqual({ record: { best: 300, gold: true, solves: 2 }, isNew: false });
    r = K.updateRecord(r.record, 250, 3);
    expect(r).toEqual({ record: { best: 250, gold: true, solves: 3 }, isNew: true });
  });
});
