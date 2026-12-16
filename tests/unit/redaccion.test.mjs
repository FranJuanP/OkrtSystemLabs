/**
 * Redacción de las tarjetas y paneles del globo: singular y plural con
 * contadores, «Sin dato», ubicación aproximada, números y fechas en formato
 * español y etiquetas iguales para lo mismo en capas distintas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  SIN_DATO, contar, decimal, entero, fechaCorta, textoTsunami,
} from '../../src/core/textos.js';
import { lugarUSGSEnFrase, formatearLugarUSGS } from '../../src/core/lugares.js';
import {
  tipoSuceso, detalleSuceso, eventosDestacados, CLAVE_GOLDSTEIN,
} from '../../src/signal/gdelt-geo.js';
import {
  textoConflicto, cabeceraEventosPais, pieLecturaPais, haceCuanto,
} from '../../src/core/eventos-pais.js';
import {
  tituloSismo, datosSismo, hectareas, estadoIncendio, datosIncendio, metaIncendio,
  caidasIODA, datosCaidaIODA, lineaIODA, notaIODA, notaRansom, metaKEV, metaEvento,
} from '../../src/globe/textos-capas.js';
import {
  normalizarUSGS, normalizarEONET, normalizarWHO, normalizarGDACS, textoSeguimiento, lugarOMS,
} from '../../src/signal/normalizar.js';
import { crearDiccionario, paisesDeEvento } from '../../src/signal/paises.js';
import { CATEGORIAS } from '../../src/globe/categorias.js';
import { haceCuanto as capasHaceCuanto } from '../../src/globe/capas-ui.js';
import { TIPOS } from '../../src/globe/eventos-situar.js';

const dato = (pares, k) => (pares.find((p) => p[0] === k) || [])[1];
const RAIZ = path.join(import.meta.dirname, '..', '..');
const dic = crearDiccionario(JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/latest.json'), 'utf8')).paises);

describe('piezas comunes', () => {
  it('singular y plural con contadores', () => {
    expect(contar(1, 'fuente')).toBe('1 fuente');
    expect(contar(3, 'fuente')).toBe('3 fuentes');
    expect(contar(0, 'fuente')).toBe('0 fuentes');
    expect(contar(1, 'país', 'países')).toBe('1 país');
    expect(contar(2, 'país', 'países')).toBe('2 países');
    expect(contar(12345, 'evento')).toBe('12.345 eventos');
    expect(contar(undefined, 'evento')).toBe(SIN_DATO);
  });

  it('decimales con coma y miles con punto', () => {
    expect(decimal(4.5)).toBe('4,5');
    expect(decimal(6)).toBe('6,0');
    expect(decimal(-7.25, 1)).toMatch(/^-7,[23]$/);
    expect(entero(12345)).toBe('12.345');
    expect(decimal('x')).toBe(SIN_DATO);
  });

  it('fechas cortas en español', () => {
    expect(fechaCorta('2026-12-03')).toBe('3 dic 2026');
    expect(fechaCorta('2026-09-15')).toBe('15 sept 2026');
    expect(fechaCorta(new Date('2026-01-31T23:00:00Z'))).toBe('31 ene 2026');
    expect(fechaCorta('')).toBe(SIN_DATO);
    expect(fechaCorta(null)).toBe(SIN_DATO);
    expect(fechaCorta('basura')).toBe(SIN_DATO);
  });

  it('la marca de tsunami de USGS no es un aviso', () => {
    expect(textoTsunami(1)).toBe('POSIBLE');
    expect(textoTsunami(true)).toBe('POSIBLE');
    expect(textoTsunami(0)).toBe('NO');
  });
});

describe('lugares de USGS', () => {
  it('decimales con coma en la distancia', () => {
    expect(formatearLugarUSGS('12.5 km SSW of Mendi, Papua New Guinea')).toBe('12,5 km al SSO de Mendi, Papúa Nueva Guinea');
  });

  it('zonas oceánicas sin país, como las da el resumen de USGS', () => {
    expect(formatearLugarUSGS('South Sandwich Islands region')).toBe('Región de las islas Sandwich del Sur');
    expect(formatearLugarUSGS('Mariana Islands region')).toBe('Región de las islas Marianas');
    expect(formatearLugarUSGS('east of the Kuril Islands')).toBe('Al este de las islas Kuriles');
    expect(formatearLugarUSGS('Mid-Indian Ridge')).toBe('Dorsal Índica Central');
    expect(formatearLugarUSGS('off the coast of Chile')).toBe('Frente a la costa de Chile');
    // Lo que no se reconoce se queda como lo da la fuente.
    expect(formatearLugarUSGS('Somewhere Unknown region')).toBe('Somewhere Unknown region');
  });

  it('el lugar dentro de una frase', () => {
    expect(lugarUSGSEnFrase('28 km al SSO de Mendi')).toBe('a 28 km al SSO de Mendi');
    expect(lugarUSGSEnFrase('Región de Fiyi')).toBe('en la región de Fiyi');
    expect(lugarUSGSEnFrase('Mendi, Papúa Nueva Guinea')).toBe('en Mendi, Papúa Nueva Guinea');
    expect(lugarUSGSEnFrase('')).toBe('en un lugar sin dato');
    expect(lugarUSGSEnFrase('Al este de las islas Kuriles')).toBe('al este de las islas Kuriles');
    expect(lugarUSGSEnFrase('Frente a la costa de Chile')).toBe('frente a la costa de Chile');
    expect(lugarUSGSEnFrase('Dorsal Índica Central')).toBe('en la Dorsal Índica Central');
  });
});

describe('GDELT · sucesos', () => {
  it('no llama «Combate» a lo que no es Conflicto por sus actores', () => {
    expect(tipoSuceso('19', '19', 'conflicto')).toBe('Combate');
    expect(tipoSuceso('19', '19', 'seguridad')).toBe('Uso de la fuerza');
    expect(tipoSuceso('199', '19', 'sinatribuir')).toBe('Uso de la fuerza');
    // El código preciso se respeta: es la traducción de CAMEO.
    expect(tipoSuceso('193', '19', 'seguridad')).toBe('Enfrentamiento con armas ligeras');
    expect(tipoSuceso('', '', 'seguridad')).toBe('Suceso');
  });

  it('singular y plural de artículos y fuentes', () => {
    const uno = detalleSuceso({ categoria: 'seguridad', codigo: '193', raiz: '19', articulos: 1, fuentes: 2 });
    expect(uno).toContain('a partir de 1 artículo de 2 fuentes.');
    const varios = detalleSuceso({ categoria: 'conflicto', codigo: '', raiz: '19', articulos: 12, fuentes: 3 });
    expect(varios).toMatch(/^Conflicto: suceso codificado por GDELT \(CAMEO 19\) a partir de 12 artículos de 3 fuentes\./);
    expect(varios).not.toContain('Ubicación aproximada');
  });

  it('dice cuándo la ubicación es aproximada', () => {
    const d = detalleSuceso({ categoria: 'sinatribuir', codigo: '190', raiz: '19', articulos: 4, fuentes: 3, aproximada: true });
    expect(d).toMatch(/^Violencia sin atribuir: /);
    expect(d).toContain(' Ubicación aproximada: GDELT solo da el país.');
  });

  it('la ayuda de la escala Goldstein va en la misma etiqueta que el dato', () => {
    const fila = {
      id: '1', raiz: '19', codigo: '190', esRaiz: true, quad: 4, goldstein: -10, articulos: 1, fuentes: 3,
      actor1: { codigo: '', pais: '', tipo: '' }, actor2: { codigo: '', pais: '', tipo: '' },
      geoTipo: 1, lugar: 'Sudan', pais: 'SDN', lat: 15, lng: 30, fecha: '2026-12-16T07:00:00Z', url: '',
    };
    const [ev] = eventosDestacados([fila]);
    expect(Object.keys(ev.ayuda)).toEqual([CLAVE_GOLDSTEIN]);
    expect(ev.impacts[CLAVE_GOLDSTEIN]).toBe('-10,0');
    expect(CLAVE_GOLDSTEIN).toBe(CLAVE_GOLDSTEIN.toUpperCase());
    expect(ev.title).toBe('Uso de fuerza convencional · Sudán');
    expect(ev.detail).toContain('1 artículo de 3 fuentes');
    expect(ev.ubicacionAproximada).toBe(true);
  });
});

describe('panel por país', () => {
  const conflicto = { horas: 24, paises: { SDN: { conflicto_material: 1, conflicto_verbal: 0, cooperacion: 5 } } };

  it('singular en el resumen de GDELT y de dónde salen sus clases', () => {
    const t = textoConflicto(conflicto, 'SDN');
    expect(t).toBe('GDELT 24 h, con 2 fuentes o más: 1 suceso de conflicto material, 0 de conflicto verbal y 5 de cooperación (clases de GDELT)');
    expect(textoConflicto(conflicto, 'ESP')).toBe('');
  });

  it('cabecera con singular y plural', () => {
    expect(cabeceraEventosPais(1, 1, 72)).toBe('1 EVENTO EN 72 H · 1 CATEGORÍA');
    expect(cabeceraEventosPais(5, 2, 72)).toBe('5 EVENTOS EN 72 H · 2 CATEGORÍAS');
  });

  it('pie con fecha española y sin fecha inválida', () => {
    expect(pieLecturaPais(new Date(2026, 11, 16, 8, 41))).toBe('Lectura del 16 dic 2026, 08:41 · GDELT mide cobertura de prensa, no víctimas');
    expect(pieLecturaPais('no es una fecha')).toBe('');
  });

  it('no dice «hace 0 min» y corta igual que las capas en vivo', () => {
    const ahora = Date.UTC(2026, 11, 16, 10);
    expect(haceCuanto(ahora - 20000, ahora)).toBe('hace un momento');
    expect(haceCuanto(ahora - 5 * 60000, ahora)).toBe('hace 5 min');
    expect(haceCuanto(ahora - 70 * 60000, ahora)).toBe('hace 70 min');
    expect(haceCuanto(ahora - 30 * 3600000, ahora)).toBe('hace 30 h');
    expect(haceCuanto(ahora - 40 * 3600000, ahora)).toBe('hace 2 d');
    expect(capasHaceCuanto).toBe(haceCuanto);
  });
});

describe('SISMOS', () => {
  const sm = { mag: 4.5, lugar: 'Fiji region', prof: null, pager: null, tsunami: true };

  it('título y cifras en formato español', () => {
    expect(tituloSismo(sm)).toBe('M4,5 · Región de Fiyi');
    expect(tituloSismo({ mag: 6, lugar: '' })).toBe('M6,0 · Lugar sin dato');
    expect(dato(datosSismo(sm), 'MAGNITUD')).toBe('4,5');
  });

  it('«Sin dato» y tsunami posible, no aviso', () => {
    const d = datosSismo(sm);
    expect(dato(d, 'PROFUNDIDAD')).toBe(SIN_DATO);
    expect(dato(d, 'PAGER')).toBe(SIN_DATO);
    expect(dato(d, 'TSUNAMI')).toBe('POSIBLE');
    expect(dato(datosSismo({ ...sm, prof: 10.4, tsunami: false }), 'PROFUNDIDAD')).toBe('10 km');
  });

  it('las mismas etiquetas que el sismo de la capa EVENTOS', () => {
    const [ev] = normalizarUSGS({ features: [{ id: 'x', properties: { mag: 4.5, place: 'Fiji region', time: 0, tsunami: 1 }, geometry: { coordinates: [178, -18, 600] } }] });
    expect(Object.keys(ev.impacts)).toEqual(datosSismo(sm).map((p) => p[0]));
    expect(ev.impacts.TSUNAMI).toBe('POSIBLE');
    expect(ev.ayuda.TSUNAMI).toMatch(/no es un aviso/);
    expect(ev.detail).toContain('registrado en la región de Fiyi. Profundidad: 600,0 km. Estado en USGS: sin dato.');
  });
});

describe('INCENDIOS', () => {
  it('hectáreas como unidad principal', () => {
    expect(hectareas(1)).toBe('0,4 ha');
    expect(hectareas(10000)).toBe('4047 ha');
    expect(hectareas(100000)).toBe('40.469 ha');
  });

  it('contención con y sin dato', () => {
    expect(estadoIncendio({ contencion: null })).toBe('CONTENCIÓN SIN DATO');
    expect(estadoIncendio({ contencion: 100 })).toBe('CONTENIDO');
    expect(estadoIncendio({ contencion: 40 })).toBe('ACTIVO');
    expect(dato(datosIncendio({ acres: 5000, contencion: null, id: '' }), 'CONTENCIÓN')).toBe(SIN_DATO);
    expect(dato(datosIncendio({ acres: 5000, contencion: 37.5, id: 'a' }), 'CONTENCIÓN')).toBe('37,5 %');
    expect(dato(datosIncendio({ acres: 5000, contencion: 40, id: 'a' }), 'CONTENCIÓN')).toBe('40 %');
    expect(dato(datosIncendio({ acres: 5000, contencion: 40, id: '' }), 'ID')).toBe(SIN_DATO);
  });

  it('meta con lo que haya', () => {
    const hace = () => 'hace 2 h';
    expect(metaIncendio({}, hace)).toBe('NIFC · WFIGS');
    expect(metaIncendio({ descubierto: 1, actualizado: 2 }, hace)).toBe('NIFC · WFIGS · descubierto hace 2 h · perímetro actualizado hace 2 h');
  });
});

describe('CIBER', () => {
  it('caídas con y sin dato', () => {
    expect(caidasIODA([{ nombre: 'BGP', caida: 0.12 }, { nombre: 'Sondeo activo', caida: null }])).toBe('BGP −12 % · Sondeo activo Sin dato');
    expect(caidasIODA([])).toBe(SIN_DATO);
  });

  it('plural de fuentes y países', () => {
    const d = datosCaidaIODA({ caidas: [], aLaVez: 2, concurrente: 3 * 3600000, duracion: 3600000, eventos: 1 });
    expect(dato(d, 'A LA VEZ')).toBe('2 fuentes · 3 h');
    expect(lineaIODA(1, 'hace 5 min')).toBe('1 país · publicado hace 5 min');
    expect(lineaIODA(3, 'hace 5 min')).toBe('3 países · publicado hace 5 min');
    expect(notaIODA({ conEventos: 1, unaFuente: 1, variasSinMarcar: 0 }))
      .toBe('1 país con algún evento en IODA; de ellos, no se marcan 1 con una sola fuente ni 0 con caída concordante pequeña.');
  });

  it('RansomLook en singular y plural', () => {
    expect(notaRansom({ total: 1, ultimas24h: 1 })).toMatch(/^1 publicación reciente de los grupos; 1 en las últimas 24 h\./);
    expect(notaRansom({ total: 100, ultimas24h: 7 })).toMatch(/^100 publicaciones recientes de los grupos/);
  });

  it('fecha de KEV en español', () => {
    expect(metaKEV({ fecha: '2026-12-12', proveedor: 'Microsoft', producto: 'Windows' })).toBe('12 dic 2026 · Microsoft · Windows');
    expect(metaKEV({ fecha: '2026-12-12', proveedor: '', producto: 'X' })).toBe('12 dic 2026 · X');
  });
});

describe('EVENTOS', () => {
  it('ubicación aproximada y situado en la capital', () => {
    expect(metaEvento('USGS', 'hace 3 h')).toBe('USGS · hace 3 h');
    expect(metaEvento('GDELT', 'hace 3 h', { aproximada: true })).toBe('GDELT · hace 3 h · ubicación aproximada (solo se sabe el país)');
    expect(metaEvento('OMS', 'hace 3 h', { enCapital: true, aproximada: true })).toBe('OMS · hace 3 h · situado en la capital del país');
  });

  it('EONET en español, con singular de días', () => {
    const ahora = Date.UTC(2026, 11, 16, 12);
    const [ev] = normalizarEONET({ events: [{ id: 'e1', title: 'Wildfire in Hinds County, Mississippi', categories: [{ title: 'Wildfires' }], geometry: [{ date: new Date(ahora - 86400000).toISOString(), type: 'Point', coordinates: [-90, 32] }] }] }, ahora);
    expect(ev.location).toBe('Incendios forestales');
    expect(ev.impacts.TIPO).toBe('INCENDIOS FORESTALES');
    expect(ev.impacts['DURACIÓN']).toBe('1 día');
    expect(ev.detail).toContain('«Incendios forestales»');
    expect(ev.detail).toContain('En seguimiento desde hace 1 día.');
    expect(textoSeguimiento(0)).toBe('En seguimiento desde hoy.');
    expect(textoSeguimiento(4)).toBe('En seguimiento desde hace 4 días.');
  });

  it('OMS: fecha española, país traducido y el original para asignarlo', () => {
    const ahora = Date.UTC(2026, 11, 16, 12);
    const [ev] = normalizarWHO({ value: [{ Id: 1, Title: 'Avian Influenza A(H5N1) - Cambodia', PublicationDate: '2026-12-15T10:00:00Z' }] }, ahora);
    expect(ev.location).toBe('Camboya');
    expect(ev.lugarOriginal).toBe('Cambodia');
    expect(ev.impacts.PUBLICADO).toBe('15 dic 2026');
    expect(ev.impacts['ANTIGÜEDAD']).toBe('1 día');
    expect(paisesDeEvento(ev, dic)).toEqual(['KHM']);
    expect(lugarOMS('Mpox - Multi-country')).toBe('Varios países');
    expect(lugarOMS('Sin guion')).toBe('Global');
  });

  it('OMS: títulos reales con guion largo, sin espacio o sin lugar', () => {
    expect(lugarOMS('Middle East respiratory syndrome (MERS) – Qatar')).toBe('Catar');
    expect(lugarOMS('Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo')).toBe('RD del Congo');
    expect(lugarOMS('Pneumonia of undetermined etiology - the Russian Federation')).toBe('Rusia');
    expect(lugarOMS('Middle East respiratory syndrome coronavirus - Kingdom of Saudi Arabia')).toBe('Arabia Saudí');
    expect(lugarOMS('Yellow fever - WHO African Region')).toBe('Región de África de la OMS');
    expect(lugarOMS('WHO’s Global Public Health Intelligence Activities – 2026')).toBe('Global');
    expect(lugarOMS('Circulating vaccine-derived poliovirus type 1 – Syrian Arab Republic')).toBe('Siria');
    for (const [titulo, iso] of [
      ['Middle East respiratory syndrome (MERS) – Qatar', 'QAT'],
      ['Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo', 'COD'],
      ['Pneumonia of undetermined etiology - the Russian Federation', 'RUS'],
      ['Circulating vaccine-derived poliovirus type 1 – Syrian Arab Republic', 'SYR'],
    ]) {
      const [ev] = normalizarWHO({ value: [{ Id: 1, Title: titulo, PublicationDate: '2026-12-01T00:00:00Z' }] });
      expect(paisesDeEvento(ev, dic)).toEqual([iso]);
    }
  });

  it('GDACS: magnitud con coma y alerta en minúscula dentro de la frase', () => {
    const [ev] = normalizarGDACS({ features: [{ properties: { eventtype: 'EQ', eventid: 1, alertlevel: 'Red', country: 'Philippines', severitydata: { severitytext: 'Magnitude 6.1M, Depth:10km' } }, geometry: { coordinates: [125, 10] } }] });
    expect(ev.title).toBe('Terremoto M6,1 — Filipinas');
    expect(ev.detail).toContain(' Alerta roja de GDACS');
    expect(ev.impacts['ALERTA']).toBe('ROJA');
    expect(paisesDeEvento(ev, dic)).toEqual(['PHL']);
  });

  it('la leyenda y la ficha llaman igual a cada categoría', () => {
    for (const t of Object.values(TIPOS)) {
      // Los subtipos de clima (tormenta, inundación, sequía) tienen nombre propio.
      if (t.categoria === 'clima') continue;
      expect(t.nombre).toBe(CATEGORIAS[t.categoria].nombre);
    }
  });
});
