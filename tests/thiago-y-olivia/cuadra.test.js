import { describe, it, expect } from 'vitest';
import * as L from '../../public/thiago-y-olivia/js/cuadra-logica.js';
import { COLORS, rng } from '../../public/thiago-y-olivia/js/escuela-logica.js';
import * as A from '../../public/thiago-y-olivia/js/album-datos.js';

describe('la cuadra de Abu', () => {
  it('usa los colores de la escuela', () => {
    expect(L.COLORS).toBe(COLORS);
    for (const c of COLORS) expect(L.hex(c.id)).toBe(c.hex);
    expect(L.hex('fucsia')).toBe(null);
  });

  it('cuidar: 3 rondas de cepillar, comer y beber, con zanahoria y manzana', () => {
    expect(L.CARE_ROUNDS).toBe(3);
    const foods = new Set();
    for (let r = 0; r < L.CARE_ROUNDS; r++) {
      const st = L.careSteps(r);
      expect(st.map(s => s.kind)).toEqual(['cepillar', 'comer', 'beber']);
      expect(st[1].say).toContain(st[1].food);
      foods.add(st[1].food);
    }
    expect(foods).toEqual(new Set(['zanahoria', 'manzana']));
    expect(L.careSteps(0)[1].food).toBe('zanahoria'); // la primera zanahoria da su pegatina
  });

  it('cepillar: llena la barra cubriendo el cuerpo y frotar siempre suma (nunca se atasca)', () => {
    const b = L.makeBrush(10, 6, .6);
    expect(b.progress).toBe(0);
    expect(b.stroke(1.2, .5, 50)).toBe(false); // fuera del caballo no cuenta
    expect(b.progress).toBe(0);
    let n = 0;
    for (let v = .05; v < 1 && !b.done; v += 1 / 6) for (let u = .05; u < 1 && !b.done; u += .1) { b.stroke(u, v, 0); n++; }
    expect(b.done).toBe(true);
    expect(n).toBeLessThanOrEqual(36); // 60 % de 60 casillas
    expect(b.progress).toBe(1);
    // frotando siempre en el mismo sitio también termina
    const c = L.makeBrush();
    let k = 0;
    while (!c.done && k < 1000) { c.stroke(.5, .5, 30); k++; }
    expect(c.done).toBe(true);
    expect(k).toBeLessThan(400);
    expect(c.stroke(.5, .5, 30)).toBe(false); // la casilla ya estaba
  });

  it('soltar cerca de la boca', () => {
    expect(L.near(100, 100, 130, 140, 60)).toBe(true);
    expect(L.near(100, 100, 200, 200, 60)).toBe(false);
  });

  it('paseo: 3 niveles de 60 a 90 s, prado, río y bosque', () => {
    expect(L.LEVELS.map(l => l.id)).toEqual(['prado', 'rio', 'bosque']);
    expect(L.LEVELS.map(l => l.secs)).toEqual([60, 75, 90]);
  });

  it('paseo: recorridos con troncos, charcos y herraduras, siempre saltables', () => {
    for (let lv = 0; lv < 3; lv++) for (let seed = 1; seed <= 200; seed++) {
      const c = L.course(lv, rng(seed));
      expect(c.length).toBe(L.LEVELS[lv].secs);
      const obs = c.items.filter(i => i.kind !== 'herradura');
      const shoes = c.items.filter(i => i.kind === 'herradura');
      expect(obs.length).toBeGreaterThan(8);
      expect(shoes.length).toBeGreaterThan(8);
      for (const o of obs) { expect(['tronco', 'charco']).toContain(o.kind); expect(o.x).toBeGreaterThanOrEqual(3); expect(o.x).toBeLessThan(c.length - 2); }
      for (let i = 1; i < obs.length; i++) expect(obs[i].x - obs[i - 1].x).toBeGreaterThan(L.JUMP * L.SPEED + .6);
      for (const s of shoes) expect(s.x).toBeLessThan(c.length);
    }
  });

  it('paseo: el salto despeja un obstáculo y chocar solo frena', () => {
    expect(L.jumpHeight(0)).toBe(0);
    expect(L.jumpHeight(L.JUMP / 2)).toBeCloseTo(1);
    expect(L.jumpHeight(L.JUMP + .1)).toBe(0);
    expect(L.collides(0, 0)).toBe(true);
    expect(L.collides(0, L.jumpHeight(L.JUMP / 2))).toBe(false);
    expect(L.collides(1, 0)).toBe(false);
    // saltando con el obstáculo entre 0,3 y 0,8 por delante no se choca: más de medio segundo de margen
    for (const ahead of [.3, .4, .5, .6, .7, .8]) {
      let hit = false;
      for (let t = 0; t < 2; t += .005) if (L.collides(ahead - t * L.SPEED, L.jumpHeight(t))) hit = true;
      expect(hit, `salto con el obstáculo a ${ahead}`).toBe(false);
    }
    expect(L.speedAfterHit(0)).toBe(L.SLOW);
    expect(L.speedAfterHit(L.RECOVER / 2)).toBeGreaterThan(L.SLOW);
    expect(L.speedAfterHit(L.RECOVER)).toBe(L.SPEED);
    expect(L.speedAfterHit(99)).toBe(L.SPEED);
    for (let t = 0; t < 3; t += .1) expect(L.speedAfterHit(t)).toBeGreaterThan(0); // nunca se para ni retrocede
  });

  it('paseo: herraduras a ras de suelo andando y las altas saltando', () => {
    expect(L.grabs(0, 0, false)).toBe(true);
    expect(L.grabs(0, 0, true)).toBe(false);
    expect(L.grabs(0, 1, true)).toBe(true);
    expect(L.grabs(1, 1, true)).toBe(false);
  });

  it('poner guapo: el color se dice con su concordancia', () => {
    expect(L.colorSay('lazos', 'rojo')).toBe('¡Lazos rojos!');
    expect(L.colorSay('lazos', 'azul')).toBe('¡Lazos azules!');
    expect(L.colorSay('lazos', 'rosa')).toBe('¡Lazos rosas!');
    expect(L.colorSay('lazos', 'verde')).toBe('¡Lazos verdes!');
    expect(L.colorSay('manta', 'amarillo')).toBe('¡Manta amarilla!');
    expect(L.colorSay('manta', 'azul')).toBe('¡Manta azul!');
    expect(L.colorSay('silla', 'morado')).toBe('¡Silla morada!');
    expect(L.colorSay('silla', 'naranja')).toBe('¡Silla naranja!');
    for (const p of L.PARTS) for (const c of COLORS) expect(L.colorSay(p.id, c.id)).toMatch(/^¡[A-Z][a-z]+ [a-z]+!$/);
  });

  it('vestido guardado: se limpia lo desconocido y sobrevive a datos rotos', () => {
    expect(L.cleanOutfit({ lazos: 'rojo', manta: 'fucsia', silla: 7, otro: 'azul' })).toEqual({ lazos: 'rojo', manta: null, silla: null });
    expect(L.cleanOutfit(null)).toEqual({ lazos: null, manta: null, silla: null });
    expect(L.migrate(null)).toEqual(L.blank());
    expect(L.migrate('basura')).toEqual(L.blank());
    expect(L.migrate({ v: 9, done: { cuidar: true } })).toEqual(L.blank());
    const d = L.migrate({ v: 1, done: { cuidar: true, raro: true }, levels: { rio: true, luna: true }, outfit: { lazos: 'rosa', manta: 'verde', silla: 'azul' } });
    expect(d.done).toEqual({ cuidar: true });
    expect(d.levels).toEqual({ rio: true });
    expect(d.outfit).toEqual({ lazos: 'rosa', manta: 'verde', silla: 'azul' });
  });

  it('Abu felicita con frases variadas y nunca repite la anterior', () => {
    expect(L.ABU_PRAISE).toContain('¡Muy bien, Olivia! Caballito está feliz.');
    let prev = -1;
    const seen = new Set();
    for (let n = 0; n < 50; n++) { const { i, text } = L.abuPraise(n, prev); expect(i).not.toBe(prev); expect(text).toContain('Olivia'); seen.add(text); prev = i; }
    expect(seen.size).toBe(L.ABU_PRAISE.length);
    expect(L.abuPraise(0, 0).i).toBe(1);
  });

  it('pegatinas: una por actividad y Caballito al completar las tres; todas en el álbum', () => {
    expect(L.awardsFor('cuidar', { cuidar: true })).toEqual(['cepillo']);
    expect(L.awardsFor('paseo', { cuidar: true, paseo: true })).toEqual(['herradura']);
    expect(L.awardsFor('guapo', { cuidar: true, paseo: true, guapo: true })).toEqual(['lazo', 'caballito']);
    const keys = [...Object.values(L.STICKER), L.MID_STICKER, L.ALL_STICKER];
    expect(new Set(keys).size).toBe(5);
    for (const k of keys) expect(A.find('olivia', 'cuadra', k), k).toBeTruthy();
    expect(A.CATALOG.olivia.find(p => p.id === 'cuadra').name).toBe('La cuadra de Abu');
  });
});
