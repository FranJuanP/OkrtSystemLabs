import { describe, it, expect } from 'vitest';
import * as A from '../../public/thiago-y-olivia/js/album-datos.js';
import { MOTIFS } from '../../public/thiago-y-olivia/js/album-pegatinas.js';
import { LESSONS, MATE_MILESTONES } from '../../public/thiago-y-olivia/js/ajedrez-datos.js';
import { SONGS } from '../../public/thiago-y-olivia/js/piano-musica.js';
import { STEPS } from '../../public/thiago-y-olivia/js/rubik-modelo.js';

// Lo que conceden los ganchos del juego y de cada mundo nuevo (page, key)
const AWARDS = {
  thiago: [
    ...[0, 1, 2].flatMap(s => [['0', 'copa' + s], ['0', '3d' + s], ['1', 'reto' + s], ['2', 'prueba' + s]]),
    ...LESSONS.map(l => ['ajedrez', 'leccion-' + l.piece]), ...MATE_MILESTONES.map(n => ['ajedrez', 'mates-' + n]),
    ...SONGS.map(s => ['piano', s.id]), ...STEPS.map(s => ['rubik', s.id]), ['rubik', 'libre'],
  ],
  olivia: [
    ...[3, 4, 5].flatMap(w => [0, 1, 2].map(s => [String(w), 'nivel' + s])),
    ...['colores', 'contar', 'vocales', 'letras'].map(k => ['escuela', k]),
    ...['zanahoria', 'cepillo', 'herradura', 'lazo', 'caballito'].map(k => ['cuadra', k]),
    ...['batidor', 'magdalena', 'plato', 'delantal', 'horno'].map(k => ['cocina', k]),
  ],
};

describe('catálogo', () => {
  for (const kid of ['thiago', 'olivia']) {
    it(`${kid}: cada premio del juego tiene su pegatina y no sobra ninguna`, () => {
      for (const [p, k] of AWARDS[kid]) expect(A.find(kid, p, k), `${p}:${k}`).toBeTruthy();
      const expected = new Set(AWARDS[kid].map(([p, k]) => A.fullKey(p, k)));
      const extra = A.allStickers(kid).filter(s => s.page !== 'sorpresa' && !expected.has(s.id)).map(s => s.id);
      expect(extra).toEqual([]);
    });
    it(`${kid}: ids únicos, motivos dibujables, nombres sin rayas`, () => {
      const all = A.allStickers(kid);
      expect(new Set(all.map(s => s.id)).size).toBe(all.length);
      for (const s of all) {
        expect(MOTIFS[s.motif], s.motif).toBeTypeOf('function');
        expect(/[–—]/.test(s.name)).toBe(false);
        expect(s.bg).toHaveLength(2);
      }
      expect(all.filter(s => s.page === 'sorpresa').length).toBe(12);
    });
  }
  it('pegatinas variadas: muchos motivos y todas las formas', () => {
    const all = [...A.allStickers('thiago'), ...A.allStickers('olivia')];
    expect(new Set(all.map(s => s.motif)).size).toBeGreaterThanOrEqual(40);
    expect(new Set(all.map(s => s.shape))).toEqual(new Set(['circle', 'star', 'heart', 'hex', 'cloud', 'shield']));
  });
});

describe('datos con versión', () => {
  it('concede una vez, no muta la entrada, cuenta X de Y', () => {
    const d0 = A.empty();
    const r1 = A.award(d0, 'thiago', 'piano', 'estrellita', 5);
    expect(r1.isNew).toBe(true);
    expect(d0.kids.thiago.have).toEqual({});
    const r2 = A.award(r1.data, 'thiago', 'piano', 'estrellita');
    expect(r2.isNew).toBe(false);
    expect(A.award(r1.data, 'thiago', 'piano', 'no-existe').sticker).toBe(null);
    const c = A.counts(r1.data, 'thiago');
    expect(c.have).toBe(1);
    expect(c.total).toBe(A.total('thiago'));
    expect(c.pages.find(p => p.id === 'piano')).toMatchObject({ have: 1, total: 6 });
  });
  it('números de mundo y textos dan la misma pegatina', () => {
    expect(A.find('olivia', 3, 'nivel0').id).toBe('3:nivel0');
  });
  it('sorpresa diaria: una al día, distinta cada vez, hasta agotarlas', () => {
    let d = A.empty(), got = new Set();
    for (let day = 1; day <= 14; day++) {
      const r = A.daily(d, 'olivia', `2026-12-${String(day).padStart(2, '0')}`, () => .5);
      if (day <= 12) { expect(r.isNew).toBe(true); got.add(r.sticker.id); } else expect(r.sticker).toBe(null);
      expect(A.daily(r.data, 'olivia', `2026-12-${String(day).padStart(2, '0')}`).sticker).toBe(null);
      d = r.data;
    }
    expect(got.size).toBe(12);
    expect(A.today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('migración: v0, v1, basura y versiones futuras', () => {
    expect(A.migrate(null)).toEqual(A.empty());
    expect(A.migrate('x')).toEqual(A.empty());
    const v0 = A.migrate({ thiago: ['0:copa0'], olivia: ['escuela:colores'] });
    expect(v0.v).toBe(1);
    expect(Object.keys(v0.kids.thiago.have)).toEqual(['0:copa0']);
    const v1 = A.migrate({ v: 1, kids: { thiago: { have: { 'piano:boton': 3 }, daily: '2026-12-01' } } });
    expect(v1.kids.thiago.daily).toBe('2026-12-01');
    expect(v1.kids.olivia.have).toEqual({});
    expect(A.migrate({ v: 99, kids: 'raro' })).toEqual(A.empty());
  });
});
