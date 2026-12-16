/**
 * Paridad entre Signal y el globo en los sucesos de GDELT, gravedad de los
 * sismos sin la marca de tsunami, títulos de EONET y descripción de GDACS.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { eventosDestacados, categoriaPorActores, catSignalDeEvento } from '../../src/signal/gdelt-geo.js';
import { CAT_COLOR, CAT_LABEL, CATS_FILTRO, categoriaSignal } from '../../src/signal/categorias-signal.js';
import { CATEGORIAS } from '../../src/globe/categorias.js';
import { TIPOS, tipoDe } from '../../src/globe/eventos-situar.js';
import {
  severidadSismo, normalizarUSGS, normalizarEONET, normalizarGDACS, normalizarGDELT,
  tituloEONET, descripcionGDACS, rehidratar,
} from '../../src/signal/normalizar.js';
import { crearDiccionario, paisesDeEvento } from '../../src/signal/paises.js';
import { traducirPaisFinal } from '../../src/core/lugares.js';

const RAIZ = path.join(import.meta.dirname, '..', '..');
const dic = crearDiccionario(JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/latest.json'), 'utf8')).paises);
const actor = (tipo, pais = '') => ({ codigo: pais, pais, tipo });

function fila(id, a1, a2, fuentes = 3) {
  return {
    id, raiz: '19', codigo: '193', esRaiz: true, quad: 4, goldstein: -10, articulos: 5, fuentes,
    actor1: a1, actor2: a2, geoTipo: 4, lugar: 'Toronto, Ontario, Canada', pais: 'CAN',
    lat: 43.7 + Number(id) / 10, lng: -79.4, fecha: '2026-12-16T07:00:00Z', url: '',
  };
}

describe('Signal y el globo: sucesos de GDELT', () => {
  const filas = [
    fila('1', actor('MIL', 'RUS'), actor('', 'UKR')),     // Conflicto
    fila('2', actor('COP', 'CAN'), actor('CRM', 'CAN')),  // Seguridad
    fila('3', actor(''), actor('')),                       // sin atribuir (3 fuentes)
  ];
  const eventos = eventosDestacados(filas);

  it('la categoría sale de la misma función por actores', () => {
    expect(eventos.map((e) => e.familia)).toEqual(
      filas.map((f) => categoriaPorActores(f.actor1, f.actor2) || 'sinatribuir'));
  });

  it('mismo nombre y color en Signal que en el globo', () => {
    for (const ev of eventos) {
      const enGlobo = CATEGORIAS[TIPOS[tipoDe(ev)].categoria];
      const cat = categoriaSignal(ev);
      expect(CAT_LABEL[cat]).toBe(enGlobo.nombre);
      expect(CAT_COLOR[cat]).toBe(enGlobo.color);
      expect(ev.cat).toBe(cat);
    }
    expect(eventos.map(categoriaSignal)).toEqual(['conflict', 'seguridad', 'sinatribuir']);
  });

  it('un events.json anterior, con cat «conflict» en todo, se rotula igual', () => {
    for (const ev of eventos) {
      const viejo = { ...ev, cat: 'conflict' };
      expect(rehidratar(viejo, '2026-12-16T07:00:00Z').cat).toBe(categoriaSignal(ev));
    }
  });

  it('lo que el globo no pinta no va como Conflicto', () => {
    // Sin categoría por actores y con menos de 3 fuentes: el globo no lo pinta.
    expect(eventosDestacados([fila('4', actor(''), actor(''), 2)])).toEqual([]);
    expect(catSignalDeEvento({ fuente: 'gdeltgeo', cat: 'conflict' })).toBe('other');
    // Artículos de la búsqueda de GDELT: sin país, el globo no los pinta.
    const [art] = normalizarGDELT({ articles: [{ title: 'War', seendate: '20261017T120000Z' }] }, 0);
    expect(categoriaSignal(art)).toBe('prensa');
    expect(categoriaSignal({ source: 'GDELT', cat: 'conflict' })).toBe('prensa');
    // events.json del despliegue anterior: la consulta de conflicto iba a «geo».
    expect(categoriaSignal({ id: 'gdelt_0_3', source: 'GDELT', cat: 'geo' })).toBe('prensa');
    // Las otras consultas conservan la suya.
    expect(categoriaSignal({ id: 'gdelt_1_0', source: 'GDELT', cat: 'geo' })).toBe('geo');
    expect(categoriaSignal({ id: 'gdelt_2_0', source: 'GDELT', cat: 'eco' })).toBe('eco');
    // El resto de fuentes conserva su categoría.
    expect(categoriaSignal({ source: 'USGS', cat: 'seismic' })).toBe('seismic');
  });

  it('PRENSA: nombre y color de la fuente común, y el globo no la pinta', () => {
    expect(CAT_LABEL.prensa).toBe(CATEGORIAS.prensa.nombre);
    expect(CAT_COLOR.prensa).toBe(CATEGORIAS.prensa.color);
    expect(CATS_FILTRO).toContain('prensa');
    expect(Object.values(TIPOS).map((t) => t.categoria)).not.toContain('prensa');
    const [art] = normalizarGDELT({ articles: [{ title: 'War', seendate: '20261017T120000Z' }] }, 0);
    expect(art.paises).toBeUndefined();
    expect(paisesDeEvento(art, dic)).toEqual([]);
  });

  it('cada categoría con filtro tiene nombre y color, y el HTML de Signal usa los mismos', () => {
    const html = fs.readFileSync(path.join(RAIZ, 'aether-signal.html'), 'utf8');
    for (const cat of CATS_FILTRO) {
      expect(CAT_LABEL[cat]).toBeTruthy();
      const m = new RegExp(`data-cat="${cat}">\\s*<div class="cat-dot" style="background:(#[0-9A-Fa-f]{6})[^"]*"></div>\\s*<span>([^<]+)</span>`).exec(html);
      expect(m, cat).not.toBeNull();
      expect(m[1].toUpperCase()).toBe(CAT_COLOR[cat].toUpperCase());
      if (['conflict', 'seguridad', 'sinatribuir', 'prensa'].includes(cat)) expect(m[2]).toBe(CAT_LABEL[cat]);
      expect(html).toContain(`id="cnt-${cat}"`);
    }
  });
});

describe('Sismos: la marca de tsunami no sube la gravedad', () => {
  it('solo PAGER y magnitud, con los umbrales de siempre', () => {
    expect(severidadSismo(5.2, null, 1)).toBe('MEDIUM');
    expect(severidadSismo(4.6, null, true)).toBe('LOW');
    expect(severidadSismo(6.4, null)).toBe('HIGH');
    expect(severidadSismo(7.2, null)).toBe('CRITICAL');
    expect(severidadSismo(7.2, 'green')).toBe('MEDIUM');
    expect(severidadSismo(4.6, 'orange')).toBe('HIGH');
  });

  it('la ficha sigue diciendo POSIBLE con su ayuda', () => {
    const [ev] = normalizarUSGS({ features: [{ id: 'x', properties: { mag: 4.6, place: 'Fiji region', time: 0, tsunami: 1 }, geometry: { coordinates: [178, -18, 10] } }] });
    expect(ev.severity).toBe('LOW');
    expect(ev.impacts.TSUNAMI).toBe('POSIBLE');
    expect(ev.ayuda.TSUNAMI).toMatch(/no es un aviso/);
  });
});

describe('EONET: tipo del título en español', () => {
  it('traduce el prefijo y conserva el nombre propio', () => {
    expect(tituloEONET('Tropical Cyclone Yani', 'Severe Storms')).toBe('Ciclón tropical Yani');
    expect(tituloEONET('Typhoon Bualoi', 'Severe Storms')).toBe('Tifón Bualoi');
    expect(tituloEONET('Wildfire Bunker Fire, Lake, California', 'Wildfires')).toBe('Incendio forestal Bunker Fire, Lake, California');
    expect(tituloEONET('Wildfire in Hinds County, Mississippi', 'Wildfires')).toBe('Incendio forestal en Hinds County, Mississippi');
    expect(tituloEONET('Prescribed Fire RX-123', 'Wildfires')).toBe('Quema prescrita RX-123');
    expect(tituloEONET('Etna Volcano, Italy', 'Volcanoes')).toBe('Volcán Etna, Italia');
    expect(tituloEONET('Whakaari/White Island Volcano, New Zealand', 'Volcanoes')).toBe('Volcán Whakaari/White Island, Nueva Zelanda');
    expect(tituloEONET('Iceberg B52', 'Sea and Lake Ice')).toBe('Iceberg B52');
    expect(tituloEONET('Flood - Bihar, India', 'Floods')).toBe('Inundación - Bihar, India');
    expect(tituloEONET('Wildfire Hawk, Washoe, Nevada', 'Wildfires')).toBe('Incendio forestal Hawk, Washoe, Nevada');
    expect(tituloEONET('Krakatau Volcano, Indonesia', 'Volcanoes')).toBe('Volcán Krakatau, Indonesia');
    expect(tituloEONET('Sheveluch Volcano, Russia', 'Volcanoes')).toBe('Volcán Sheveluch, Rusia');
    expect(tituloEONET('Flood - Tamil Nadu, Sri Lanka', 'Floods')).toBe('Inundación - Tamil Nadu, Sri Lanka');
  });

  it('lo que no está en la tabla se deja como viene', () => {
    expect(tituloEONET('Something Else 12', 'Severe Storms')).toBe('Something Else 12');
    expect(tituloEONET('Wildfire Smoke', 'Severe Storms')).toBe('Wildfire Smoke');   // la tabla es por categoría
    expect(tituloEONET('Floodplain X', 'Floods')).toBe('Floodplain X');
    expect(tituloEONET('Anything', 'Categoría desconocida')).toBe('Anything');
    // Sin traducir el tipo, tampoco se toca el país.
    expect(tituloEONET('Something Else, Italy', 'Severe Storms')).toBe('Something Else, Italy');
  });

  it('el país se sigue asignando con el título original', () => {
    const [ev] = normalizarEONET({ events: [{ id: 'v', title: 'Etna Volcano, Italy', categories: [{ title: 'Volcanoes' }], geometry: [{ date: '2026-12-15T00:00:00Z', type: 'Point', coordinates: [15, 37.7] }] }] }, Date.UTC(2026, 11, 16));
    expect(ev.title).toBe('Volcán Etna, Italia');
    expect(ev.tituloOriginal).toBe('Etna Volcano, Italy');
    expect(paisesDeEvento({ ...ev, source: 'NASA EONET' }, dic)).toEqual(['ITA']);
  });
});

describe('País del final de los títulos', () => {
  it('se traduce si es un país, y el resto no se toca', () => {
    expect(traducirPaisFinal('Volcán Etna, Italy')).toBe('Volcán Etna, Italia');
    expect(traducirPaisFinal('Sequía Central America-2026, Mexico')).toBe('Sequía Central America-2026, México');
    expect(traducirPaisFinal('Incendio forestal X, Washoe, Nevada')).toBe('Incendio forestal X, Washoe, Nevada');
    expect(traducirPaisFinal('Ciclón tropical Yani')).toBe('Ciclón tropical Yani');
    expect(traducirPaisFinal('Algo, Atlantis')).toBe('Algo, Atlantis');
  });

  it('GDACS: el país del título en español, el nombre propio intacto, y el original para asignar', () => {
    const [ev] = normalizarGDACS({ features: [{ properties: { eventid: 9, eventtype: 'DR', alertlevel: 'Orange', eventname: 'Central America-2026', country: 'Mexico' }, geometry: { coordinates: [0, 0] } }] });
    expect(ev.title).toBe('Sequía Central America-2026 — México');
    expect(ev.lugarOriginal).toBe('Mexico');
    expect(paisesDeEvento(ev, dic)).toEqual(['MEX']);
  });
});

describe('GDACS: descripción en español a partir de los campos', () => {
  const evento = (props) => normalizarGDACS({ features: [{ properties: { eventid: 1, alertlevel: 'Orange', ...props }, geometry: { coordinates: [0, 0] } }] }, Date.UTC(2026, 11, 16))[0];

  it('terremoto: magnitud, profundidad, alerta y fecha', () => {
    const ev = evento({ eventtype: 'EQ', alertlevel: 'Red', country: 'Philippines', fromdate: '2026-12-15T05:00:00', todate: '2026-12-15T05:00:00', severitydata: { severity: 6.1, severityunit: 'M', severitytext: 'Magnitude 6.1M, Depth:10km' }, htmldescription: 'Green earthquake alert in Philippines' });
    expect(ev.detail).toBe('Terremoto de magnitud 6,1 en Filipinas. Profundidad: 10 km. Alerta roja de GDACS. Fecha: 15 dic 2026. Alerta automática, sin revisión humana previa.');
  });

  it('ciclón con nombre y viento; sequía con superficie y periodo', () => {
    const tc = evento({ eventtype: 'TC', eventname: 'MURASU-26', country: 'India', fromdate: '2026-11-01T00:00:00', todate: '2026-11-03T06:00:00', severitydata: { severity: 157.4064, severityunit: 'km/h', severitytext: 'Hurricane/Typhoon > 74 mph (maximum wind speed of 157 km/h)' } });
    expect(tc.detail).toBe('Ciclón tropical MURASU-26 en India. Viento máximo: 157 km/h. Alerta naranja de GDACS. Del 1 nov 2026 al 3 nov 2026. Alerta automática, sin revisión humana previa.');
    const dr = evento({ eventtype: 'DR', eventname: 'Central America-2026', country: 'Belize, Costa Rica, Cuba', fromdate: '2022-09-21T00:00:00', todate: '2026-12-14T00:00:00', severitydata: { severity: 1733804, severityunit: 'km2', severitytext: 'Medium impact for agricultural drought in 1733804 km2' } });
    expect(dr.detail).toBe('Sequía Central America-2026 en Belice y 2 más. Superficie afectada: 1.733.804 km². Alerta naranja de GDACS. Del 21 sept 2022 al 14 dic 2026. Alerta automática, sin revisión humana previa.');
  });

  it('no copia el texto en inglés de la fuente y aguanta campos ausentes', () => {
    const ev = evento({ eventtype: 'VO', alertlevel: 'Green', htmldescription: 'Green volcano alert', description: 'Some english text' });
    expect(ev.detail).not.toMatch(/alert in|english/i);
    expect(ev.detail).toMatch(/^Volcán\. Alerta verde de GDACS\. Fecha: \d+ \w+ \d{4}\. Alerta automática, sin revisión humana previa\.$/);
    expect(descripcionGDACS({ tipo: 'Incendio forestal', paises: 'Australia', nivel: 'Orange', severidad: { severity: 1200, severityunit: 'ha' } }))
      .toBe('Incendio forestal en Australia. Superficie quemada: 1200 ha. Alerta naranja de GDACS. Alerta automática, sin revisión humana previa.');
  });
});
