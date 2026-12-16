import { describe, it, expect } from 'vitest';
import {
  VENTANAS_H, MINIMO_RESERVA, fuenteDe, fechaActualidad, enVentana, pesoActualidad,
  reservaActual, antiguedad, esViejo,
} from '../../src/globe/cine-actualidad.js';
import { crearSorteo, conSemilla, PLANOS_POR_PAIS } from '../../src/globe/cine-sorteo.js';
import { fecharCambiosAlerta, normalizarEONET, normalizarGDACS } from '../../src/signal/normalizar.js';

const H = 3600e3;
const AHORA = Date.parse('2026-12-16T12:00:00Z');
const hace = (h) => AHORA - h * H;

// Candidatos con la forma de cada fuente.
const ev = (fuente, extra = {}, cand = {}) => ({
  id: extra.id || fuente + Math.random(), grupo: cand.grupo || 'natural', lat: 0, lng: 0, severity: 'HIGH',
  punto: { ev: { fuente, ...extra } }, ...cand,
});
const gdelt = (h, cand) => ev('gdeltgeo', { time: new Date(hace(h)).toISOString() }, { grupo: 'conflicto', ...cand });
const eonet = (h, hIni = h + 100) => ev('nasa', { time: new Date(hace(hIni)).toISOString(), actualizado: new Date(hace(h)).toISOString() });
const gdacs = (h, extra = {}) => ev('gdacs', { time: new Date(hace(500)).toISOString(), actualizado: new Date(hace(h)).toISOString(), ...extra });
const oms = (h) => ev('who', { time: new Date(hace(h)).toISOString() }, { grupo: 'salud' });
const sismo = (h) => ({ id: 's' + h, grupo: 'sismo', severity: 'HIGH', dato: { t: hace(h) } });
const nifc = (h, d = {}) => ({ id: 'f' + h, grupo: 'incendio', severity: 'HIGH', dato: { actualizado: hace(h), contencion: 20, apagado: null, ...d } });
const ioda = (dato, lecturaH = 0) => ({ id: 'i', grupo: 'ciber', severity: 'MEDIUM', dato, pais: { iso: 'TUN' }, lectura: { t: hace(lecturaH) } });

/** Justo dentro (ventana − 1 s) y justo fuera (ventana + 1 s). */
const dentroFuera = (h) => [h - 1 / 3600, h + 1 / 3600];

describe('CINE · ventana de actualidad por fuente (en el límite)', () => {
  const casos = [
    ['GDELT 24 h', gdelt, VENTANAS_H.gdelt, 24],
    ['sismos USGS 48 h', sismo, VENTANAS_H.sismo, 48],
    ['NIFC 48 h', nifc, VENTANAS_H.nifc, 48],
    ['EONET 72 h (último punto)', eonet, VENTANAS_H.eonet, 72],
    ['GDACS 72 h (actualización del episodio)', gdacs, VENTANAS_H.gdacs, 72],
    ['OMS 7 días', oms, VENTANAS_H.oms, 168],
  ];
  for (const [nombre, hacer, v, esperado] of casos) {
    it(nombre, () => {
      expect(v).toBe(esperado);
      const [dentro, fuera] = dentroFuera(v);
      expect(enVentana(hacer(dentro), AHORA)).toBe(true);
      expect(enVentana(hacer(fuera), AHORA)).toBe(false);
      // Con la ampliación ×2 y ×4 entra lo que estaba fuera.
      expect(enVentana(hacer(fuera), AHORA, 2)).toBe(true);
      expect(enVentana(hacer(2 * v + 0.01), AHORA, 2)).toBe(false);
      expect(enVentana(hacer(2 * v + 0.01), AHORA, 4)).toBe(true);
    });
  }
  it('IODA 24 h: una caída abierta vale por la hora de la lectura; una cerrada, por su final', () => {
    expect(VENTANAS_H.ioda).toBe(24);
    const inicio = hace(200);
    expect(enVentana(ioda({ abierta: true, inicio }, 23.99), AHORA)).toBe(true);
    expect(enVentana(ioda({ abierta: true, inicio }, 24.01), AHORA)).toBe(false);
    const cerrada = (hFin) => ioda({ abierta: false, inicio, duracion: (200 - hFin) * H });
    expect(enVentana(cerrada(23.99), AHORA)).toBe(true);
    expect(enVentana(cerrada(24.01), AHORA)).toBe(false);
  });
  it('NIFC: activo; contenido al 100 % o apagado, fuera aunque sea reciente', () => {
    expect(enVentana(nifc(1), AHORA)).toBe(true);
    expect(enVentana(nifc(1, { contencion: 100 }), AHORA)).toBe(false);
    expect(enVentana(nifc(1, { apagado: hace(2) }), AHORA)).toBe(false);
    expect(enVentana(nifc(1, { contencion: null }), AHORA)).toBe(true);
  });
  it('EONET cuenta el último punto, no el primero', () => {
    expect(fechaActualidad(eonet(10, 400))).toBe(hace(10));
    expect(enVentana(eonet(10, 400), AHORA)).toBe(true);
    // Sin `actualizado` (datos de antes del cambio), su `time`.
    const viejo = ev('nasa', { time: new Date(hace(100)).toISOString() });
    expect(enVentana(viejo, AHORA)).toBe(false);
  });
  it('GDACS: sequías solo si su nivel de alerta ha cambiado en la ventana', () => {
    const seq = (hCambio) => gdacs(1, { familia: 'sequia', id: 'gdacs_DR_1_2', alertaDesde: hCambio == null ? null : new Date(hace(hCambio)).toISOString() });
    expect(enVentana(seq(71.99), AHORA)).toBe(true);
    expect(enVentana(seq(72.01), AHORA)).toBe(false);
    expect(enVentana(seq(null), AHORA)).toBe(false);
    // Otra clase de aviso, sin esa regla.
    expect(enVentana(gdacs(1, { familia: 'inundacion' }), AHORA)).toBe(true);
  });
  it('KEV y lo desconocido no entran', () => {
    expect(fuenteDe(ev('kev', { time: new Date(hace(1)).toISOString() }))).toBe(null);
    expect(enVentana(ev('kev', { time: new Date(hace(1)).toISOString() }), AHORA)).toBe(false);
  });
});

describe('CINE · ampliación escalonada de la reserva', () => {
  it(`con ${MINIMO_RESERVA} o más en la ventana normal no se amplía`, () => {
    const r = reservaActual(Array.from({ length: 8 }, (_, i) => gdelt(1 + i)), AHORA);
    expect(r.factor).toBe(1);
    expect(r.reserva.every((c) => !c.ampliado)).toBe(true);
  });
  it('con menos, ×2; si aún no llega, ×4; lo que entra por la ampliación va marcado', () => {
    const base = Array.from({ length: 5 }, (_, i) => gdelt(1 + i));
    const r2 = reservaActual([...base, gdelt(30), gdelt(40), gdelt(47)], AHORA);
    expect(r2.factor).toBe(2);
    expect(r2.reserva.filter((c) => c.ampliado).length).toBe(3);
    const r4 = reservaActual([...base, gdelt(30), gdelt(90)], AHORA);
    expect(r4.factor).toBe(4);
    expect(r4.reserva.length).toBe(7);
    expect(r4.reserva.find((c) => c.ampliado && Math.round((AHORA - c.actualidad) / H) === 90)).toBeTruthy();
    // Ni con ×4: lo que haya, sin pasar de ×4.
    const r5 = reservaActual([gdelt(1), gdelt(200)], AHORA);
    expect(r5.factor).toBe(4);
    expect(r5.reserva.length).toBe(1);
  });
});

describe('CINE · peso por actualidad', () => {
  it('tramos: < 6 h ×3, 6–24 h ×2, 24–72 h ×1, más ×0,5', () => {
    expect(pesoActualidad(5.99 * H)).toBe(3);
    expect(pesoActualidad(6 * H)).toBe(2);
    expect(pesoActualidad(23.99 * H)).toBe(2);
    expect(pesoActualidad(24 * H)).toBe(1);
    expect(pesoActualidad(71.99 * H)).toBe(1);
    expect(pesoActualidad(72 * H)).toBe(0.5);
  });
  it('10.000 sorteos con semilla: frecuencias según gravedad × actualidad', () => {
    // Un grupo solo, sin distancia ni ventana de repetición que estorben:
    // cada sorteo es una elección ponderada.
    const cands = [
      { id: 'a', grupo: 'conflicto', lat: 0, lng: 0, severity: 'HIGH', actualidad: hace(1) },   // 2 × 3 = 6
      { id: 'b', grupo: 'conflicto', lat: 0, lng: 60, severity: 'HIGH', actualidad: hace(12) }, // 2 × 2 = 4
      { id: 'c', grupo: 'conflicto', lat: 0, lng: 120, severity: 'HIGH', actualidad: hace(48) }, // 2 × 1 = 2
      { id: 'd', grupo: 'conflicto', lat: 0, lng: 180, severity: 'HIGH', actualidad: hace(100) }, // 2 × 0,5 = 1
    ];
    const total = 13, N = 10000;
    const cuenta = { a: 0, b: 0, c: 0, d: 0 };
    const azar = conSemilla(20261216);
    for (let i = 0; i < N; i++) {
      const s = crearSorteo({ azar, ahora: () => AHORA });
      s.fijarReserva(cands);
      cuenta[s.siguiente().id]++;
    }
    for (const [id, w] of [['a', 6], ['b', 4], ['c', 2], ['d', 1]]) {
      expect(Math.abs(cuenta[id] / N - w / total), `${id}: ${cuenta[id]}`).toBeLessThan(0.015);
    }
  });
});

describe('CINE · planos de país', () => {
  const pais = (iso) => ({ id: iso, grupo: 'pais', lat: 0, lng: 0, severity: 'CRITICAL', titulo: iso });
  it('un país sin ningún suceso en 72 h no entra; con alguno, entra con sus 2–3 más recientes', () => {
    const sucesos = [
      gdelt(2, { id: 'g1' }), ev('gdacs', { paises: ['SDN'], time: new Date(hace(500)).toISOString(), actualizado: new Date(hace(30)).toISOString(), title: 'Inundación' }),
      { ...gdelt(5), punto: { ev: { fuente: 'gdeltgeo', time: new Date(hace(5)).toISOString(), paises: ['SDN'], title: 'Ataque' } } },
      { ...gdelt(1), punto: { ev: { fuente: 'gdeltgeo', time: new Date(hace(1)).toISOString(), paises: ['SDN'], title: 'Choque' } } },
      { ...gdelt(70), punto: { ev: { fuente: 'gdeltgeo', time: new Date(hace(70)).toISOString(), paises: ['SDN'], title: 'Viejo' } } },
      { ...gdelt(80), punto: { ev: { fuente: 'gdeltgeo', time: new Date(hace(80)).toISOString(), paises: ['MLI'], title: 'Más viejo' } } },
    ];
    const r = reservaActual([...sucesos, pais('SDN'), pais('MLI'), pais('NOR')], AHORA);
    const sdn = r.reserva.find((c) => c.id === 'SDN');
    expect(sdn).toBeTruthy();
    expect(sdn.recientes.map((x) => x.titulo)).toEqual(['Choque', 'Ataque', 'Inundación']);
    expect(sdn.actualidad).toBe(hace(1));
    expect(r.reserva.find((c) => c.id === 'MLI')).toBeFalsy();
    expect(r.reserva.find((c) => c.id === 'NOR')).toBeFalsy();
  });
  it(`como mucho uno de cada ${PLANOS_POR_PAIS} planos (2.000 planos con semilla)`, () => {
    const grupos = ['conflicto', 'seguridad', 'natural', 'sismo', 'ciber', 'incendio'];
    const cands = [];
    for (let i = 0; i < 40; i++) {
      cands.push({ id: 'p' + i, grupo: 'pais', lat: (i * 37) % 160 - 80, lng: (i * 71) % 360 - 180, severity: 'CRITICAL', actualidad: hace(1) });
      cands.push({ id: 'e' + i, grupo: grupos[i % grupos.length], lat: (i * 53) % 160 - 80, lng: (i * 97) % 360 - 180, severity: 'LOW', actualidad: hace(60) });
    }
    const s = crearSorteo({ azar: conSemilla(7), ahora: () => AHORA });
    s.fijarReserva(cands);
    const seq = Array.from({ length: 2000 }, () => s.siguiente().grupo);
    for (let i = 0; i + PLANOS_POR_PAIS <= seq.length; i++) {
      expect(seq.slice(i, i + PLANOS_POR_PAIS).filter((g) => g === 'pais').length).toBeLessThanOrEqual(1);
    }
    // Y sí salen (no se quedan fuera del todo).
    expect(seq.filter((g) => g === 'pais').length).toBeGreaterThan(2000 / PLANOS_POR_PAIS * 0.8);
  });
});

describe('CINE · antigüedad visible', () => {
  it('un solo formato: min, h y días', () => {
    expect(antiguedad(hace(0.2), AHORA)).toBe('hace 12 min');
    expect(antiguedad(hace(3), AHORA)).toBe('hace 3 h');
    expect(antiguedad(hace(47.9), AHORA)).toBe('hace 47 h');
    expect(antiguedad(hace(48), AHORA)).toBe('hace 2 días');
    expect(antiguedad(hace(24 * 30), AHORA)).toBe('hace 30 días');
    expect(antiguedad(null, AHORA)).toBe('');
  });
  it('viejo: más de 72 h', () => {
    expect(esViejo(hace(71.99), AHORA)).toBe(false);
    expect(esViejo(hace(72.01), AHORA)).toBe(true);
    expect(esViejo(null, AHORA)).toBe(false);
  });
});

describe('fuentes · fechas de actualización (normalizar.js)', () => {
  it('EONET: actualizado es el último punto de la geometría', () => {
    const [e] = normalizarEONET({ events: [{ id: 'X', title: 'Fire', categories: [{ title: 'Wildfires' }],
      geometry: [{ date: '2026-12-01T00:00:00Z', type: 'Point', coordinates: [1, 2] }, { date: '2026-12-15T06:00:00Z', type: 'Point', coordinates: [1.1, 2.1] }] }] }, AHORA);
    expect(new Date(e.time).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(new Date(e.actualizado).toISOString()).toBe('2026-12-15T06:00:00.000Z');
  });
  it('GDACS: actualizado es datemodified; sin él, null (no «ahora»)', () => {
    const f = (props) => ({ features: [{ properties: { eventtype: 'FL', eventid: 1, episodeid: 2, alertlevel: 'Orange', fromdate: '2026-11-01T00:00:00', ...props }, geometry: { coordinates: [1, 2] } }] });
    expect(new Date(normalizarGDACS(f({ datemodified: '2026-12-15T10:00:00' }), AHORA)[0].actualizado).toISOString()).toBe('2026-12-15T10:00:00.000Z');
    expect(normalizarGDACS(f({}), AHORA)[0].actualizado).toBe(null);
  });
  it('GDACS: desde cuándo tiene su alerta (cambio frente a la copia anterior)', () => {
    const e = (alerta, ep, extra = {}) => ({ id: `gdacs_DR_9_${ep}`, fuente: 'gdacs', alerta, time: '2026-05-01T00:00:00.000Z', ...extra });
    const ahora = AHORA;
    // Cambió de nivel (y de episodio): ahora.
    expect(fecharCambiosAlerta([e('Red', 3)], [e('Orange', 2, { alertaDesde: '2026-06-01T00:00:00.000Z' })], ahora)[0].alertaDesde).toBe(new Date(ahora).toISOString());
    // El mismo nivel: se conserva.
    expect(fecharCambiosAlerta([e('Orange', 3)], [e('Orange', 2, { alertaDesde: '2026-06-01T00:00:00.000Z' })], ahora)[0].alertaDesde).toBe('2026-06-01T00:00:00.000Z');
    // Sin dato anterior de cuándo: null (no entra en CINE).
    expect(fecharCambiosAlerta([e('Orange', 3)], [e('Orange', 2)], ahora)[0].alertaDesde).toBe(null);
    // Nuevo en la lista: su inicio.
    expect(fecharCambiosAlerta([e('Orange', 3)], [], ahora)[0].alertaDesde).toBe('2026-05-01T00:00:00.000Z');
  });
});
