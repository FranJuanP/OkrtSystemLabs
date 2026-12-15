import { describe, it, expect } from 'vitest';
import * as P from '../../public/thiago-y-olivia/js/piano-musica.js';

describe('teclado', () => {
  it('octava y media: 11 blancas y 7 negras de Do4 a Fa5', () => {
    const { keys, whites } = P.keyboard();
    expect(whites).toBe(11);
    expect(keys.filter(k => k.black).length).toBe(7);
    expect(keys[0].n).toBe(60);
    expect(keys.at(-1).n).toBe(77);
  });
  it('nombres y frecuencias', () => {
    expect([60, 62, 64, 65, 67, 69, 71].map(P.noteName)).toEqual(['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']);
    expect(P.freq(69)).toBe(440);
    expect(P.freq(60)).toBeCloseTo(261.63, 1);
    expect(P.parseNotes('A#4:1 Bb4:1 -:2')).toEqual([[70, 1], [70, 1], [null, 2]]);
  });
});

describe('canciones', () => {
  it('al menos las seis pedidas', () => {
    const names = P.SONGS.map(s => s.name);
    for (const n of ['Estrellita', 'Himno de la alegría', 'Frère Jacques', 'Cumpleaños feliz', 'Debajo un botón', 'Los pollitos dicen'])
      expect(names).toContain(n);
  });
  P.SONGS.forEach(s => it(s.name, () => {
    for (const [n, b] of s.notes) {
      if (n !== null) { expect(n).toBeGreaterThanOrEqual(P.LOW); expect(n).toBeLessThanOrEqual(P.HIGH); }
      expect(b).toBeGreaterThan(0);
    }
    const beats = s.notes.reduce((a, [, b]) => a + b, 0);
    expect(beats % 1).toBe(0); // compases completos
    const tl = P.timeline(s, 2);
    expect(tl[0].t).toBe(2);
    for (let i = 1; i < tl.length; i++) expect(tl[i].t).toBeGreaterThan(tl[i - 1].t);
    expect(P.duration(s, 2)).toBeCloseTo(2 + beats * 60 / s.bpm, 6);
  }));
  it('melodías conocidas', () => {
    const first = id => P.SONGS.find(s => s.id === id).notes.slice(0, 7).map(x => P.noteName(x[0])).join(' ');
    expect(first('estrellita')).toBe('Do Do Sol Sol La La Sol');
    expect(first('alegria')).toBe('Mi Mi Fa Sol Sol Fa Mi');
    expect(first('boton')).toBe('Do Re Mi Fa Sol Sol Sol');
  });
});

describe('puntuación', () => {
  const notes = [{ n: 60, t: 1 }, { n: 62, t: 2 }, { n: 64, t: 3 }];
  it('perfecto, bien, fallo y estrellas', () => {
    const s = new P.Scorer(notes);
    expect(s.press(60, 1.05).hit).toBe('perfect');
    expect(s.press(60, 1.05)).toBe(null); // ya tocada
    expect(s.press(62, 2.2).hit).toBe('good');
    expect(s.press(65, 3)).toBe(null); // tecla equivocada: no resta
    expect(s.expire(3.4)).toBe(1);
    expect(s.done).toBe(true);
    expect(s.points).toBe(160);
    expect(s.stars()).toBe(2);
  });
  it('siempre una estrella si ha tocado algo', () => {
    const s = new P.Scorer(Array.from({ length: 10 }, (_, i) => ({ n: 60, t: i })));
    s.press(60, 0); s.expire(100);
    expect(s.stars()).toBe(1);
  });
});
