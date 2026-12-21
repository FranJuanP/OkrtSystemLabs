import { describe, it, expect } from 'vitest';
import * as L from '../../public/thiago-y-olivia/js/cocina-logica.js';
import * as A from '../../public/thiago-y-olivia/js/album-datos.js';
import { rng } from '../../public/thiago-y-olivia/js/escuela-logica.js';

describe('la cocina de la Abu', () => {
  it('usa los colores de la escuela y los dice con su concordancia', () => {
    expect(L.COLORS.map(c => c.id)).toEqual(['rojo', 'azul', 'amarillo', 'verde', 'naranja', 'morado', 'rosa']);
    expect(L.sprinkleSay('rojo')).toBe('¡Fideos rojos!');
    expect(L.sprinkleSay('azul')).toBe('¡Fideos azules!');
    expect(L.sprinkleSay('rosa')).toBe('¡Fideos rosas!');
    for (const c of L.COLORS) expect(L.hex(c.id)).toBe(c.hex);
    expect(L.hex('gris')).toBeNull();
  });

  it('magdalenas: harina, tres huevos contados, remover, el horno de la Abu y decorar', () => {
    expect(L.BAKE_STEPS.map(s => s.kind)).toEqual(['harina', 'huevos', 'remover', 'horno', 'decorar']);
    expect([1, 2, 3].map(L.eggCount)).toEqual(['¡Uno!', '¡Dos!', '¡Tres!']);
    expect(L.EGGS).toBe(3);
    expect(L.OVEN_LINE).toBe('¡Cuidado, el horno quema! Esto lo hago yo.');
    expect(L.BAKE_STEPS.find(s => s.kind === 'horno').say).toBe(L.OVEN_LINE);
    for (const s of L.BAKE_STEPS) expect(s.say.length).toBeGreaterThan(10);
  });

  it('el reloj del horno es corto y va de lleno a vacío', () => {
    expect(L.OVEN_MS).toBeGreaterThanOrEqual(3000);
    expect(L.OVEN_MS).toBeLessThanOrEqual(8000);
    expect(L.ovenLeft(0)).toBe(1);
    expect(L.ovenLeft(L.OVEN_MS / 2)).toBeCloseTo(.5);
    expect(L.ovenLeft(L.OVEN_MS * 2)).toBe(0);
  });

  it('remover: tres vueltas en círculo llenan la barra, en los dos sentidos', () => {
    for (const dir of [1, -1]) {
      const s = L.makeStir(3);
      let n = 0;
      while (!s.done && n < 1000) { const a = dir * n * .3; s.move(Math.cos(a) * .7, Math.sin(a) * .7); n++; }
      expect(s.done).toBe(true);
      expect(n).toBeGreaterThan(40); // hace falta dar vueltas de verdad
      expect(n).toBeLessThan(80);
    }
  });

  it('remover: frotar sin dar vueltas también acaba (nunca se atasca), pero tarda más', () => {
    const s = L.makeStir(3);
    let n = 0;
    while (!s.done && n < 5000) { s.move(n % 2 ? .5 : -.5, .2); n++; }
    expect(s.done).toBe(true);
    expect(n).toBeGreaterThan(60);
    const out = L.makeStir(3); for (let k = 0; k < 200; k++) out.move(3, 3); // fuera del bol no cuenta
    expect(out.progress).toBe(0);
  });

  it('decorar: cada toque va a la siguiente magdalena sin fideos', () => {
    const d = Array(L.CUPCAKES).fill(null);
    expect(L.CUPCAKES).toBe(4);
    expect(L.nextBare(d)).toBe(0);
    d[0] = 'rojo'; expect(L.nextBare(d, 1)).toBe(1);
    d[2] = 'azul'; expect(L.nextBare(d, 2)).toBe(3);
    d[1] = d[3] = 'verde'; expect(L.nextBare(d)).toBe(-1);
    expect(L.nextBare([null, 'rojo', 'rojo', 'rojo'], 1)).toBe(0); // vuelve al principio
  });

  it('la mesa: cuatro sitios con sus caras y cuatro piezas cada uno', () => {
    expect(L.SEATS.map(s => s.who)).toEqual(['tomasa', 'abu', 'olivia', 'thiago']);
    expect(L.SEATS[0].name).toBe('la Abu');
    expect(L.TABLEWARE.map(t => t.id)).toEqual(['plato', 'vaso', 'tenedor', 'cuchara']);
    const sl = L.slots();
    expect(sl).toHaveLength(16);
    for (let seat = 0; seat < 4; seat++) expect(sl.filter(s => s.seat === seat).map(s => s.kind).sort()).toEqual(['cuchara', 'plato', 'tenedor', 'vaso']);
    expect(L.placeSay('plato', 3)).toBe('¡El plato de Thiago!');
    expect(L.placeSay('cuchara', 0)).toBe('¡La cuchara de la Abu!');
  });

  it('la mesa: el imán lleva la pieza al hueco libre de su tipo más cercano', () => {
    const sl = L.slots(), pos = i => [sl[i].seat * 100 + ['plato', 'vaso', 'tenedor', 'cuchara'].indexOf(sl[i].kind) * 20, 0];
    expect(L.snapTo(102, 5, 'plato', sl, pos, 40)).toBe(4); // el plato del sitio 1
    expect(L.snapTo(102, 5, 'vaso', sl, pos, 40)).toBe(5); // el vaso del sitio 1, a 20 px
    expect(L.snapTo(150, 0, 'plato', sl, pos, 40)).toBe(-1); // lejos de todos los platos (a 50 px de los dos más cercanos)
    sl[4].filled = true;
    expect(L.snapTo(102, 5, 'plato', sl, pos, 40)).toBe(-1); // ese ya está puesto
    expect(L.snapTo(102, 5, 'plato', sl, pos, 120)).toBe(8); // el libre más cercano (el del sitio 2), si está dentro del imán
    expect(L.firstFree('plato', sl)).toBe(0);
  });

  it('fregar: cinco platos con los tres escurridores y nunca dos seguidos del mismo color', () => {
    for (let seed = 1; seed < 200; seed++) {
      const c = L.plateColors(rng(seed));
      expect(c).toHaveLength(L.PLATES);
      for (const r of L.RACKS) expect(c).toContain(r);
      for (let i = 1; i < c.length; i++) expect(c[i]).not.toBe(c[i - 1]);
    }
    for (const r of L.RACKS) expect(L.hex(r)).toBeTruthy();
    expect(L.WASH_STEPS.escurrir('amarillo')).toBe('Lleva el plato al escurridor amarillo.');
  });

  it('fregar: frotar encima de las manchas las quita; frotar al lado también, más despacio', () => {
    const r = rng(7), st = L.makeStains(4, r);
    let n = 0;
    while (!st.done && n < 400) { const s = st.stains[n % 4]; st.rub(s.u + .05, s.v, .3); n++; }
    expect(st.done).toBe(true);
    expect(st.progress).toBeGreaterThan(.95);
    const far = L.makeStains(4, rng(9));
    let m = 0;
    while (!far.done && m < 5000) { far.rub(-.9, .1, .3); m++; } // siempre en el borde, lejos de las manchas
    expect(far.done).toBe(true);
    expect(m).toBeGreaterThan(n);
    const out = L.makeStains(4, rng(3)); out.rub(5, 5, .4); // fuera del plato no limpia
    expect(out.progress).toBe(0);
  });

  it('guardado: lo desconocido se descarta sin romper', () => {
    expect(L.migrate(null)).toEqual(L.blank());
    expect(L.migrate({ v: 2, done: { mesa: true } })).toEqual(L.blank());
    expect(L.migrate({ v: 1, done: { mesa: true, otra: true } })).toEqual({ v: 1, done: { mesa: true } });
  });

  it('la Abu felicita variando y siempre con «¡Qué bien me ayudas, Olivia!» entre sus frases', () => {
    expect(L.ABU_PRAISE).toContain('¡Qué bien me ayudas, Olivia!');
    let prev = -1;
    for (let n = 0; n < 20; n++) { const { i, text } = L.abuPraise(n, prev); expect(i).not.toBe(prev); expect(text).toBe(L.ABU_PRAISE[i]); prev = i; }
  });

  it('pegatinas: una por actividad, el batidor a mitad y la Abu con el horno al completar las tres', () => {
    expect(L.awardsFor('magdalenas', { magdalenas: true })).toEqual(['magdalena']);
    expect(L.awardsFor('fregar', { magdalenas: true, mesa: true, fregar: true })).toEqual(['delantal', 'horno']);
    const keys = [...Object.values(L.STICKER), L.MID_STICKER, L.ALL_STICKER];
    expect(new Set(keys).size).toBe(5);
    for (const k of keys) expect(A.find('olivia', 'cocina', k), k).toBeTruthy();
    expect(A.CATALOG.olivia.find(p => p.id === 'cocina').name).toBe('La cocina de la Abu');
  });
});
