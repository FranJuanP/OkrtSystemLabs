import { describe, it, expect } from 'vitest';
import {
  OPCIONES, normalizar, alternar, leerURL, leerGuardada, aURL, cuentas, aplicar,
} from '../../src/globe/cine-filtro.js';
import { crearSorteo, conSemilla, distanciaKm, DISTANCIA_MIN_KM, GRUPOS } from '../../src/globe/cine-sorteo.js';

function reservaDe(n = 4, grupos = GRUPOS) {
  const out = [];
  let k = 0;
  for (const g of grupos) {
    for (let i = 0; i < n; i++, k++) {
      out.push({
        id: `${g}-${i}`, grupo: g, severity: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'][i % 4],
        lat: Math.asin(1 - 2 * (k + 0.5) / 64) * 180 / Math.PI, lng: ((k * 137.508) % 360) - 180,
      });
    }
  }
  return out;
}
/** Lo que hace cine.js antes de cada plano: reserva filtrada y sorteo. */
function planos(seleccion, reserva, n, semilla = 1) {
  const s = crearSorteo({ azar: conSemilla(semilla) });
  const out = [];
  for (let i = 0; i < n; i++) {
    s.fijarReserva(aplicar(seleccion, reserva).reserva);
    out.push(s.siguiente());
  }
  return out;
}

describe('CINE · opciones del selector', () => {
  it('nueve opciones, TODO la primera, una por grupo del sorteo', () => {
    expect(OPCIONES.map((o) => o.clave)).toEqual(['todo', 'conflicto', 'seguridad', 'sinatribuir', 'sismo', 'ciber', 'incendio', 'natural', 'pais']);
    expect(new Set(OPCIONES.slice(1).map((o) => o.grupo))).toEqual(new Set(GRUPOS));
  });

  it('TODO es excluyente: marcar otra la desmarca, desmarcarlas todas la vuelve a marcar', () => {
    let s = null;
    s = alternar(s, 'sismo');
    expect(s).toEqual(['sismo']);
    s = alternar(s, 'incendio');
    expect(s).toEqual(['sismo', 'incendio']);
    expect(alternar(s, 'todo')).toBe(null);
    s = alternar(s, 'sismo');
    s = alternar(s, 'incendio');
    expect(s).toBe(null);
  });

  it('normaliza: sin duplicados, solo grupos conocidos, en orden fijo', () => {
    expect(normalizar(['pais', 'sismo', 'sismo', 'kev'])).toEqual(['sismo', 'pais']);
    expect(normalizar([])).toBe(null);
    expect(normalizar('sismo')).toBe(null);
  });

  it('cuenta los candidatos frescos de cada opción', () => {
    const c = cuentas(reservaDe(3, ['sismo', 'pais']));
    expect(c.sismo).toBe(3);
    expect(c.incendio).toBe(0);
    expect(c.todo).toBe(6);
  });
});

describe('CINE · el mazo según la selección', () => {
  it('con TODO, el sorteo es el mismo que sin selector', () => {
    const r = reservaDe();
    const sin = crearSorteo({ azar: conSemilla(9) });
    const ids = [];
    for (let i = 0; i < 50; i++) { sin.fijarReserva(r); ids.push(sin.siguiente().id); }
    expect(planos(null, r, 50, 9).map((c) => c.id)).toEqual(ids);
  });

  it('con varias, el mazo solo lleva las elegidas, todas en cada vuelta y sin repetir seguidas', () => {
    // Sin países: esos van como mucho uno de cada seis planos (cine-actualidad.test.mjs).
    const gs = planos(['sismo', 'incendio', 'ciber'], reservaDe(), 300).map((c) => c.grupo);
    expect(new Set(gs)).toEqual(new Set(['sismo', 'incendio', 'ciber']));
    for (let i = 0; i + 3 <= gs.length; i += 3) expect(new Set(gs.slice(i, i + 3)).size).toBe(3);
    for (let i = 1; i < gs.length; i++) expect(gs[i]).not.toBe(gs[i - 1]);
  });

  it('con una sola, todos los planos de esa categoría, ponderados y sin repetir hasta agotarla', () => {
    const r = reservaDe(5);
    const cs = planos(['sismo'], r, 50);
    expect(cs.every((c) => c.grupo === 'sismo')).toBe(true);
    // Ventana ajustada a la reserva filtrada (5 sismos): 4 planos.
    const ids = cs.map((c) => c.id);
    for (let i = 0; i + 5 <= ids.length; i += 5) expect(new Set(ids.slice(i, i + 5)).size).toBe(5);
  });

  it('con una sola, la distancia mínima solo si quedan candidatos que la cumplan', () => {
    // Tres sismos lejos entre sí: siempre a más de 1.500 km.
    const lejos = [
      { id: 'a', grupo: 'sismo', severity: 'HIGH', lat: 0, lng: 0 },
      { id: 'b', grupo: 'sismo', severity: 'HIGH', lat: 0, lng: 60 },
      { id: 'c', grupo: 'sismo', severity: 'HIGH', lat: 0, lng: 120 },
    ];
    const cs = planos(['sismo'], lejos, 30);
    for (let i = 1; i < cs.length; i++) expect(distanciaKm(cs[i - 1], cs[i])).toBeGreaterThanOrEqual(DISTANCIA_MIN_KM);
    // Dos casi juntos: no hay con qué cumplirla, pero el recorrido sigue.
    const cerca = [
      { id: 'a', grupo: 'sismo', severity: 'HIGH', lat: 0, lng: 0 },
      { id: 'b', grupo: 'sismo', severity: 'HIGH', lat: 0.5, lng: 0.5 },
    ];
    expect(planos(['sismo'], cerca, 6).map((c) => c.id).join('')).toMatch(/^(ab){3}$|^(ba){3}$/);
  });

  it('sin datos de lo elegido: pasa a TODO con el aviso del rótulo', () => {
    const r = reservaDe(3, ['sismo', 'pais']);
    const a = aplicar(['incendio'], r);
    expect(a.seleccion).toBe(null);
    expect(a.reserva).toBe(r);
    expect(a.aviso).toBe('Sin sucesos de INCENDIOS ahora; mostrando todo');
    expect(aplicar(['incendio', 'ciber'], r).aviso).toBe('Sin sucesos de CIBER, INCENDIOS ahora; mostrando todo');
    // Con datos de alguna de las elegidas, sin aviso y solo esas.
    const b = aplicar(['incendio', 'sismo'], r);
    expect(b.aviso).toBe(null);
    expect(b.reserva.every((c) => c.grupo === 'sismo')).toBe(true);
  });

  it('cambiar la selección a mitad de recorrido vale desde el plano siguiente', () => {
    const r = reservaDe();
    const s = crearSorteo({ azar: conSemilla(4) });
    for (let i = 0; i < 3; i++) { s.fijarReserva(aplicar(null, r).reserva); s.siguiente(); }
    s.fijarReserva(aplicar(['sismo'], r).reserva);
    expect(s.siguiente().grupo).toBe('sismo');
  });
});

describe('CINE · ?cine= y lo guardado', () => {
  it('lee ?cine=sismos,incendios con prioridad, con alias y sin tildes', () => {
    expect(leerURL('?cine=sismos,incendios')).toEqual(['sismo', 'incendio']);
    expect(leerURL('?calidad=alto&cine=Países,FENÓMENOS')).toEqual(['natural', 'pais']);
    expect(leerURL('?cine=violencia')).toEqual(['sinatribuir']);
    expect(leerURL('?cine=todo')).toBe(null);
    expect(leerURL('?cine=sismos,todo')).toBe(null);
  });

  it('sin ?cine= o con algo que no se entiende, undefined (manda lo guardado)', () => {
    expect(leerURL('')).toBe(undefined);
    expect(leerURL('?calidad=alto')).toBe(undefined);
    expect(leerURL('?cine=kev,xyz')).toBe(undefined);
  });

  it('lo guardado: lista válida o TODO', () => {
    expect(leerGuardada('["sismo","pais"]')).toEqual(['sismo', 'pais']);
    expect(leerGuardada('no es json')).toBe(null);
    expect(leerGuardada(null)).toBe(null);
    expect(leerGuardada('["kev"]')).toBe(null);
  });

  it('ida y vuelta por la URL', () => {
    for (const sel of [['sismo'], ['sismo', 'incendio'], ['natural', 'pais'], ['sinatribuir', 'ciber']]) {
      expect(leerURL('?cine=' + aURL(sel))).toEqual(normalizar(sel));
    }
    expect(aURL(null)).toBe('');
  });
});
