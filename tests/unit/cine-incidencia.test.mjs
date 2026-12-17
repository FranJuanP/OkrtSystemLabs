import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import {
  incidencia, textoPlano, ritmoEscritura, colocar, crearSecuencia, plural, duracion,
  RETRASO_APERTURA_MS, ESCRITURA_MAX_MS, MS_POR_CARACTER, LECTURA_VIEJA_MS,
} from '../../src/globe/cine-incidencia.js';
import { parsearSismos, parsearWFIGS } from '../../src/globe/fuentes-vivas.js';
import { calcular } from '../../src/core/scoring.js';
import { destacados } from '../../src/globe/datos-globo.js';

const leer = (r) => JSON.parse(readFileSync(new URL(r, import.meta.url), 'utf8'));
// Muestra fija de los JSON publicados (en CI no hay data/events.json ni
// data/ioda.json); en local, además, los ficheros completos.
const MUESTRA = leer('../fixtures/incidencia.json');
const hay = (r) => existsSync(new URL(r, import.meta.url));
const EVENTOS = [...MUESTRA.eventos, ...(hay('../../data/events.json') ? leer('../../data/events.json').eventos : [])];
const IODA = { paises: [...MUESTRA.ioda.paises, ...(hay('../../data/ioda.json') ? leer('../../data/ioda.json').paises : [])] };
const SISMOS = parsearSismos(leer('../fixtures/usgs.json'));
const AHORA = Date.parse('2026-12-15T00:00:00Z');

/** Ninguna línea con «undefined», «NaN», «null» o «Sin dato»; 5 a 9 líneas. */
function comprobar(c, minimo = 5) {
  const t = textoPlano(c);
  expect(t).not.toMatch(/undefined|NaN|\bnull\b|Sin dato|\[object/i);
  expect(c.lineas.length).toBeGreaterThanOrEqual(minimo);
  expect(c.lineas.length).toBeLessThanOrEqual(9);
  for (const [k, v] of c.lineas) { expect(k.trim()).not.toBe(''); expect(String(v).trim()).not.toBe(''); }
  expect(c.cabecera).toMatch(/^\/\/ INCIDENCIA · [A-ZÁÉÍÓÚÑ ]+ · (CRÍTICO|ALTO|MEDIO|BAJO)$/);
  expect(c.pie).toMatch(/^FUENTE · /);
  expect(c.resumen).toMatch(/\.$/);
  return t;
}
const suceso = (ev, grupo) => ({ id: ev.id, grupo, lat: ev.lat, lng: ev.lng, severity: ev.severity, punto: { ev }, lectura: { t: AHORA - 3600000 } });

describe('panel de incidencia · plantillas con datos publicados', () => {
  it('GDELT: CAMEO, fuentes, artículos, Goldstein teórica, precisión, lugar, hora y origen', () => {
    const gd = EVENTOS.filter((e) => e.fuente === 'gdeltgeo');
    expect(gd.length).toBeGreaterThanOrEqual(3);
    for (const ev of gd) {
      const c = incidencia(suceso(ev, 'seguridad'), { ahora: AHORA, lectura: { t: AHORA - 3600000 } });
      const t = comprobar(c, 6);
      expect(t).toMatch(/CAMEO ··· \d+ · /);
      expect(t).toMatch(/GOLDSTEIN \(TEÓRICA\)/);
      expect(t).toMatch(/ORIGEN ··· [a-z0-9.-]+\.[a-z]{2,}/);
      expect(c.pie).toBe('FUENTE · GDELT · lectura hace 1 h');
      // Plurales: «1 fuente», nunca «1 fuentes».
      expect(t).not.toMatch(/\b1 (fuentes|artículos)\b/);
    }
  });

  it('sismo (USGS): magnitud, profundidad, PAGER, tsunami con su ayuda, lugar, hora; sin «lo sentí» si no hay dato', () => {
    expect(SISMOS.length).toBeGreaterThan(0);
    for (const sm of SISMOS) {
      const c = incidencia({ id: 'sismo:' + sm.id, grupo: 'sismo', severity: 'HIGH', dato: sm }, { ahora: AHORA, lectura: { t: AHORA } });
      const t = comprobar(c, 5);
      expect(t).toMatch(/MAGNITUD ··· M\d+,\d/);
      if (sm.tsunami) expect(t).toMatch(/TSUNAMI ··· marca de zona oceánica \(no es un aviso\)/);
      if (sm.sentido == null) expect(t).not.toMatch(/LO SENTÍ/);
    }
    const c = incidencia({ grupo: 'sismo', severity: 'LOW', dato: { ...SISMOS[0], sentido: 1 } }, { ahora: AHORA });
    expect(textoPlano(c)).toMatch(/«LO SENTÍ» ··· 1 informe$/m);
    expect(textoPlano(incidencia({ grupo: 'sismo', severity: 'LOW', dato: { ...SISMOS[0], sentido: 12 } }, { ahora: AHORA }))).toMatch(/12 informes/);
  });

  it('CIBER (IODA): señales con su caída frente a la referencia, duración y fuentes a la vez', () => {
    for (const p of IODA.paises) {
      const c = incidencia({ grupo: 'ciber', severity: 'MEDIUM', dato: p, pais: { name: 'Túnez' } }, { ahora: AHORA });
      const t = comprobar(c, 5);
      expect(t).toMatch(/SEÑAL [A-ZÁÉÍÓÚ ]+ ··· −\d+ % frente a la referencia/);
      expect(t).toMatch(/FUENTES A LA VEZ ··· 2 de 2 fuentes/);
      expect(t).toMatch(/DURACIÓN ··· 6 d/);
    }
  });

  it('incendio (NIFC): hectáreas y acres, contención, causa si consta, inicio y actualización', () => {
    const geo = { features: [{ properties: { poly_IncidentName: 'Ridge', poly_GISAcres: 12400, attr_PercentContained: 35,
      attr_FireDiscoveryDateTime: AHORA - 5 * 864e5, poly_DateCurrent: AHORA - 36e5, attr_POOState: 'US-CA', attr_UniqueFireIdentifier: 'x1', attr_FireCause: 'Human' },
    geometry: { type: 'Polygon', coordinates: [[[-120, 38], [-120.1, 38], [-120.1, 38.1], [-120, 38]]] } }] };
    const [f] = parsearWFIGS(geo);
    const t = comprobar(incidencia({ grupo: 'incendio', severity: 'HIGH', dato: f }, { ahora: AHORA }), 6);
    // Cuatro cifras sin punto (RAE); cinco o más, con punto de miles.
    expect(t).toMatch(/SUPERFICIE ··· 5018 ha \(12\.400 acres\)/);
    expect(t).toMatch(/CONTENCIÓN ··· 35 %/);
    expect(t).toMatch(/CAUSA ··· humana/);
    // Sin causa ni contención: esas líneas no salen.
    const sin = incidencia({ grupo: 'incendio', severity: 'HIGH', dato: { ...f, causa: null, contencion: null } }, { ahora: AHORA });
    expect(textoPlano(sin)).not.toMatch(/CAUSA|CONTENCIÓN/);
  });

  it('EONET y GDACS: tipo, alerta, países, área afectada y fechas', () => {
    const nat = EVENTOS.filter((e) => e.fuente === 'nasa' || e.fuente === 'gdacs');
    expect(nat.some((e) => e.fuente === 'gdacs')).toBe(true);
    for (const ev of nat) {
      const t = comprobar(incidencia(suceso(ev, 'natural'), { ahora: AHORA }), 5);
      if (ev.fuente === 'gdacs') { expect(t).toMatch(/ALERTA ··· /); expect(t).toMatch(/PAÍSES ··· /); }
    }
    const seq = nat.find((e) => /km2/.test(e.detail || ''));
    if (seq) expect(textoPlano(incidencia(suceso(seq, 'natural'), { ahora: AHORA }))).toMatch(/ÁREA AFECTADA ··· [\d.]+ km²/);
  });

  it('país crítico: nivel, índice y los tres indicadores que más pesan con sus valores', () => {
    const datos = leer('../../data/latest.json');
    const calc = calcular(datos);
    const iso = Object.keys(calc.paises).find((k) => calc.paises[k].nivel && calc.paises[k].nivel.clave === 'CRITICAL');
    const p = calc.paises[iso];
    const c = { iso, name: p.nombre, nombreCompleto: p.nombre, risk: p.nivel.clave, score: p.score, puesto: p.puesto, deTotal: p.deTotal, confianza: p.confianza, destacados: destacados(p) };
    expect(c.destacados.length).toBe(3);
    const t = comprobar(incidencia({ grupo: 'pais', severity: 'CRITICAL', pais: c }, { ahora: AHORA }), 5);
    expect(t).toMatch(/NIVEL DE RIESGO ··· CRÍTICO/);
    // Nombre del globo: TAU’RI, con el apóstrofo U+2019; nunca AETHER.
    expect(t).toMatch(/ÍNDICE TAU\u2019RI ··· /);
    expect(t).not.toMatch(/AETHER/);
    for (const d of c.destacados) expect(t).toContain(String(d.etiqueta).toUpperCase() + ' ··· ');
  });

  it('pie: aviso en ámbar si la lectura no está al día; sin aviso si lo está', () => {
    const ev = EVENTOS.find((e) => e.fuente === 'gdeltgeo');
    expect(incidencia(suceso(ev, 'seguridad'), { ahora: AHORA, lectura: { t: AHORA - LECTURA_VIEJA_MS - 60000 } }).aviso).toMatch(/no está al día/);
    expect(incidencia(suceso(ev, 'seguridad'), { ahora: AHORA, lectura: { t: AHORA - 60000 } }).aviso).toBe('');
  });

  it('plurales y duraciones', () => {
    expect(plural(1, 'fuente', 'fuentes')).toBe('1 fuente');
    expect(plural(3, 'fuente', 'fuentes')).toBe('3 fuentes');
    expect(plural(12400, 'acre', 'acres')).toBe('12.400 acres');
    expect(duracion(519420000)).toBe('6 d 0 h'.replace(' 0 h', ''));
    expect(duracion(3 * 3600e3 + 20 * 60e3)).toBe('3 h 20 min');
    expect(duracion(NaN)).toBe('');
  });
});

describe('panel de incidencia · escritura', () => {
  it('25 ms por carácter, con todo el texto en 2,5 s como mucho', () => {
    expect(ritmoEscritura(40)).toBe(MS_POR_CARACTER);
    expect(ritmoEscritura(100)).toBe(25);
    expect(ritmoEscritura(400) * 400).toBeCloseTo(ESCRITURA_MAX_MS, 6);
    expect(ritmoEscritura(0)).toBe(25);
  });
});

describe('panel de incidencia · colocación', () => {
  const vistas = [{ ancho: 1440, alto: 900, franja: 148 }, { ancho: 1366, alto: 768, franja: 98 }, { ancho: 1920, alto: 1080, franja: 138 }, { ancho: 800, alto: 600, franja: 64 }];
  const corta = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it('dentro de la zona segura, sin tapar el marcador ni el rótulo, del lado con más sitio', () => {
    for (const v of vistas) {
      const tam = { w: Math.min(360, v.ancho - 32), h: 230 };
      const rotulo = { x: 100, y: v.alto - v.franja, w: v.ancho - 200, h: v.franja };
      for (const fx of [1 / 3, 2 / 3, 0.5, 0.2, 0.8]) for (const fy of [0.3, 0.5, 0.7]) {
        const m = { x: v.ancho * fx, y: v.franja + (v.alto - 2 * v.franja) * fy };
        const c = colocar({ marcador: m, tam, vista: v, rotulo });
        const r = { x: c.x, y: c.y, w: tam.w, h: tam.h };
        expect(c.seguro, JSON.stringify({ v, fx, fy })).toBe(true);
        expect(corta(r, { x: m.x - 22, y: m.y - 22, w: 44, h: 44 }), JSON.stringify({ v, fx, fy, c })).toBe(false);
        expect(corta(r, rotulo)).toBe(false);
        if (v.ancho >= 1366 && (fx <= 1 / 3 || fx >= 2 / 3)) expect(c.lado).toBe(fx < 0.5 ? 'der' : 'izq');
      }
    }
  });
  it('mantiene el lado del plano mientras deriva y la línea guía va del marcador al borde del panel', () => {
    const v = vistas[0], tam = { w: 360, h: 230 };
    const a = colocar({ marcador: { x: 480, y: 350 }, tam, vista: v });
    const b = colocar({ marcador: { x: 500, y: 352 }, tam, vista: v, lado: a.lado });
    expect(b.lado).toBe(a.lado);
    expect(b.x - a.x).toBeCloseTo(20, 0);
    const [ini, codo, fin] = a.codo;
    expect(Math.hypot(ini[0] - 480, ini[1] - 350)).toBeLessThan(15);
    expect(fin[0]).toBe(a.lado === 'der' ? a.x : a.x + 360);
    expect(codo[1]).toBe(fin[1]);
  });
});

describe('panel de incidencia · contrato con la cámara (temporizadores falsos)', () => {
  afterEach(() => vi.useRealTimers());
  it('se pliega con cine:despegue y se abre 0,8 s después de cine:llegada', () => {
    vi.useFakeTimers();
    const orden = [];
    const s = crearSecuencia({ abrir: (x) => orden.push('abre ' + x.id), plegar: () => orden.push('pliega') });
    s.despegue({});
    s.llegada({ id: 'A' });
    vi.advanceTimersByTime(RETRASO_APERTURA_MS - 1);
    expect(orden).toEqual(['pliega']);
    vi.advanceTimersByTime(1);
    expect(orden).toEqual(['pliega', 'abre A']);
    // Dos planos seguidos.
    s.despegue({});
    expect(orden.at(-1)).toBe('pliega');
    s.llegada({ id: 'B' });
    vi.advanceTimersByTime(RETRASO_APERTURA_MS);
    expect(orden).toEqual(['pliega', 'abre A', 'pliega', 'abre B']);
  });
  it('un despegue antes de abrir anula la apertura pendiente; cine:fin pliega', () => {
    vi.useFakeTimers();
    const orden = [];
    const s = crearSecuencia({ abrir: (x) => orden.push('abre ' + x.id), plegar: () => orden.push('pliega') });
    s.llegada({ id: 'A' });
    vi.advanceTimersByTime(500);
    s.despegue({});
    vi.advanceTimersByTime(2000);
    expect(orden).toEqual(['pliega']);
    expect(s.pendiente).toBe(false);
    s.llegada({ id: 'B' });
    s.fin();
    vi.advanceTimersByTime(2000);
    expect(orden).toEqual(['pliega', 'pliega']);
  });
});

// ── Vertical (móvil y tableta en vertical) ─────────────────────────────
import { filasPanel, MAX_FILAS_VERTICAL, ANCHO_VERTICAL } from '../../src/globe/cine-incidencia.js';

describe('panel de incidencia en vertical', () => {
  const cortaV = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const contenido = {
    cabecera: '// INCIDENCIA · SISMO · ALTO',
    lineas: [['MAGNITUD', '6,1'], ['PROFUNDIDAD', '10 km'], ['LUGAR', 'Japón'], ['HORA', '10:00 UTC'], ['TSUNAMI', 'no'], ['ALERTA', 'verde']],
    edad: { texto: 'hace 2 h · 14/12/2026 · 10:00 UTC', viejo: false },
    resumen: 'Un resumen largo.', pie: 'FUENTE · USGS', aviso: '',
  };
  it('6 filas como mucho; el aviso, si lo hay, no se pierde; sin recorte, todas', () => {
    expect(filasPanel(contenido, MAX_FILAS_VERTICAL)).toHaveLength(6);
    expect(filasPanel(contenido, MAX_FILAS_VERTICAL)[0].tipo).toBe('cab');
    const conAviso = filasPanel({ ...contenido, aviso: 'la fuente no está al día' }, MAX_FILAS_VERTICAL);
    expect(conAviso).toHaveLength(6);
    expect(conAviso[5].tipo).toBe('aviso');
    expect(filasPanel(contenido)).toHaveLength(1 + 6 + 1 + 2);
    expect(filasPanel({ ...contenido, lineas: [['A', 'b']], edad: null, resumen: '' }, 6).map((f) => f.tipo)).toEqual(['cab', 'dato', 'pie']);
  });
  it('encima o debajo del marcador, nunca a un lado, dentro de la pantalla y sin tapar nada', () => {
    const v = { ancho: 390, alto: 844, franja: 68 };
    const tam = { w: Math.round(390 * ANCHO_VERTICAL), h: 120 };
    const rotulo = { x: 0, y: 844 - 68, w: 390, h: 68 };
    for (const m of [{ x: 195, y: 280 }, { x: 195, y: 560 }, { x: 150, y: 300 }, { x: 240, y: 520 }]) {
      const c = colocar({ marcador: m, tam, vista: v, rotulo, modo: 'vertical' });
      const r = { x: c.x, y: c.y, w: tam.w, h: tam.h };
      expect(['debajo', 'encima']).toContain(c.lado);
      expect(c.tapa).toBe(false);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(390);
      expect(r.y).toBeGreaterThanOrEqual(68);
      expect(r.y + r.h).toBeLessThanOrEqual(844 - 68);
      expect(cortaV(r, { x: m.x - 22, y: m.y - 22, w: 44, h: 44 })).toBe(false);
      expect(c.lado === 'debajo' ? r.y > m.y : r.y + r.h < m.y).toBe(true);
    }
  });
  it('si no cabe ni encima ni debajo, hoja inferior sobre el rótulo', () => {
    const v = { ancho: 390, alto: 500, franja: 40 };
    const tam = { w: 359, h: 260 };
    const rotulo = { x: 0, y: 460, w: 390, h: 40 };
    const c = colocar({ marcador: { x: 195, y: 180 }, tam, vista: v, rotulo, modo: 'vertical' });
    expect(c.lado).toBe('hoja');
    expect(c.y + tam.h).toBeLessThanOrEqual(460);
    expect(Math.abs(c.x - (390 - 359) / 2)).toBeLessThanOrEqual(1);
  });
});

// ── Sismos: el lugar es la región de USGS traducida, nunca «USGS» ──────────
import { readFileSync } from 'node:fs';
import { lugarSismo } from '../../src/globe/textos-capas.js';
import { formatearLugarUSGS } from '../../src/core/lugares.js';

describe('sismos en CINE: lugar traducido (sismos reales del events.json publicado)', () => {
  const publicado = JSON.parse(readFileSync(new URL('../fixtures/events-cine.json', import.meta.url), 'utf8'));
  const reales = publicado.eventos.filter((e) => e.fuente === 'usgs' && e.lugarOriginal);
  it('hay sismos reales con lugar en la copia publicada', () => {
    expect(reales.length).toBeGreaterThan(5);
  });
  it('rótulo: la región traducida, no «USGS» ni el inglés', () => {
    for (const e of reales) {
      const l = lugarSismo({ lugar: e.lugarOriginal, lat: e.lat, lng: e.lng });
      expect(l).toBe(formatearLugarUSGS(e.lugarOriginal));
      expect(l).not.toMatch(/^USGS$/);
      expect(l).not.toMatch(/\bof\b|\bRidge\b|\bregion\b/);
    }
    expect(lugarSismo({ lugar: '103 km SE of Vilyuchinsk, Russia' })).toBe('103 km al SE de Vilyuchinsk, Rusia');
    expect(lugarSismo({ lugar: 'Mid-Indian Ridge' })).toBe('Dorsal Índica Central');
    // Sin lugar: las coordenadas.
    expect(lugarSismo({ lugar: '', lat: -28.74, lng: 74.15 })).toBe('28,7° S, 74,2° E');
  });
  it('panel: LUGAR traducido y dentro de las 6 líneas del vertical', () => {
    for (const e of reales.slice(0, 8)) {
      const mag = parseFloat(String(e.title).replace(/^M/, ''));
      const sm = { id: e.id, mag, prof: 10, lugar: e.lugarOriginal, t: Date.parse(e.time), lat: e.lat, lng: e.lng, revisado: true };
      const c = incidencia({ id: 'sismo:' + e.id, grupo: 'sismo', severity: 'LOW', dato: sm }, { ahora: Date.parse(e.time) + 3600e3 });
      const filas = filasPanel(c, MAX_FILAS_VERTICAL);
      const lugar = filas.find((f) => f.tipo === 'dato' && f.k === 'LUGAR');
      expect(lugar && lugar.v).toBe(formatearLugarUSGS(e.lugarOriginal));
    }
  });
});
