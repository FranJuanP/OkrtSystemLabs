import { describe, it, expect } from 'vitest';
import * as E from '../../public/thiago-y-olivia/js/ajedrez-motor.js';
import { PUZZLES, LESSONS } from '../../public/thiago-y-olivia/js/ajedrez-datos.js';

describe('generador de jugadas (perft contra valores de referencia)', () => {
  const cases = [
    [E.START, [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]], // enroques, clavadas, al paso
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]], // al paso con clavada horizontal
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]], // coronaciones
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  for (const [fen, counts] of cases)
    it(fen, () => counts.forEach((n, d) => expect(E.perft(E.parseFEN(fen), d + 1)).toBe(n)));

  it('FEN ida y vuelta', () => {
    for (const [fen] of PUZZLES) expect(E.toFEN(E.parseFEN(fen))).toBe(fen);
  });
  it('mate del pastor reconocido', () => {
    const p = E.parseFEN('r1bqkbnr/pppp1Qpp/2n5/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4');
    expect(E.isCheckmate(p)).toBe(true);
    expect(E.isStalemate(E.parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toBe(true);
  });
});

describe('problemas de mate en 1', () => {
  it('hay al menos 30, de fáciles a difíciles', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(30);
    const lv = PUZZLES.map(p => p[1]);
    expect([...lv].sort((a, b) => a - b)).toEqual(lv);
    expect(new Set(PUZZLES.map(p => p[0])).size).toBe(PUZZLES.length);
  });
  PUZZLES.forEach(([fen], i) => it(`#${i + 1} ${fen}`, () => {
    const p = E.parseFEN(fen);
    expect(E.positionProblems(p)).toEqual([]);
    expect(p.turn).toBe('w');
    expect(E.isCheckmate(p)).toBe(false);
    expect(E.isStalemate(p)).toBe(false);
    expect(E.isCheckmate({ ...p, turn: 'b' })).toBe(false);
    const mates = E.matingMoves(p);
    expect(mates.length).toBeGreaterThanOrEqual(1);
    // la interfaz corona siempre a dama: tiene que haber un mate jugable así
    expect(mates.some(m => !m.promo || m.promo === 'Q')).toBe(true);
  }));
});

describe('lecciones', () => {
  it('seis piezas, con personaje', () => {
    expect(LESSONS.map(l => l.piece).sort().join('')).toBe('bknpqr');
    for (const l of LESSONS) expect(l.who).toBeTruthy();
  });
  LESSONS.forEach(l => it(`minirreto de ${l.who} en ${l.moves}`, () => {
    const stars = l.stars.map(E.sq);
    expect(E.minStarMoves(l.piece, E.sq(l.start), stars)).toBe(l.moves);
    expect(E.bestStarStep(l.piece, E.sq(l.start), stars)).toBeGreaterThanOrEqual(0);
  }));
  it('las estrellas cortan el paso a las piezas que se deslizan', () => {
    expect(E.pieceTargets('r', E.sq('a1'), [E.sq('a3')]).map(E.name).sort()).toEqual(['a2', 'a3', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1']);
    expect(E.pieceTargets('p', E.sq('e2'), [E.sq('d3')]).map(E.name).sort()).toEqual(['d3', 'e3', 'e4']);
  });
});
