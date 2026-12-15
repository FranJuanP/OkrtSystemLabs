/**
 * Capas en vivo del globo: lectura de IODA, KEV, EPSS y WFIGS, y la copia
 * local con caducidad. Las respuestas son recortes con la forma real de
 * cada API (comprobada el 14 dic 2026).
 */
import { describe, it, expect } from 'vitest';
import {
  resumirIODA, kevRecientes, fusionarEPSS, lotes, urlEPSS, urlIODA, urlWFIGS,
  parsearWFIGS, conCache, pedirJSON, CADUCIDAD_COPIA, ENLACES,
  tramosConcurrentes, caidaSerie, gravedadIODA, evaluarIODA, resumirRansomLook,
  parsearSismos, escalaSismo, anotarHistoricoIODA,
} from '../../src/globe/fuentes-vivas.js';

const H = 3600;
const HASTA = 1797275075;
const tabla = new Map([['EG', 'EGY'], ['TN', 'TUN'], ['BW', 'BWA']]);

function ev(iso2, ds, inicio, dur) {
  return { location: 'country/' + iso2, location_name: 'País ' + iso2, datasource: ds, start: inicio, duration: dur, score: 1e5 };
}

describe('resumirIODA', () => {
  const json = {
    requestParameters: { until: String(HASTA) },
    data: [
      // Egipto: tres fuentes a la vez
      ev('EG', 'bgp', HASTA - 10 * H, 2 * H), ev('EG', 'ping-slash24', HASTA - 9 * H, 2 * H), ev('EG', 'merit-nt', HASTA - 9 * H, H),
      // Túnez: dos fuentes y sigue abierta
      ev('TN', 'bgp', HASTA - 3 * H, 3 * H), ev('TN', 'ping-slash24', HASTA - 2 * H, 2 * H),
      // Botsuana: una fuente, 8 h
      ev('BW', 'bgp', HASTA - 20 * H, 8 * H),
      // Sin ISO3 conocido y corta
      ev('PF', 'ping-slash24', HASTA - 5 * H, H),
      // Basura que no debe romper nada
      { location: 'region/123', start: 1, duration: 1 }, { location: 'country/XX', start: 'a', duration: 1 }, null,
    ],
  };
  const r = resumirIODA(json, tabla);
  const por = Object.fromEntries(r.map((p) => [p.iso2, p]));

  it('un registro por país, con su ISO3 si se conoce', () => {
    expect(r.map((p) => p.iso2).sort()).toEqual(['BW', 'EG', 'PF', 'TN']);
    expect(por.EG.iso3).toBe('EGY');
    expect(por.PF.iso3).toBeNull();
  });
  it('cuenta las fuentes que coinciden y si sigue abierta, sin usar el score', () => {
    expect(por.EG.aLaVez).toBe(3);
    expect(por.TN.aLaVez).toBe(2);
    expect(por.TN.abierta).toBe(true);
    expect(por.BW.aLaVez).toBe(1);
    expect(por.EG.fuentes).toEqual(['BGP', 'Sondeo activo', 'Telescopio']);
  });
  it('ordena por fuentes que coinciden y enlaza a la ficha del país en IODA', () => {
    expect(r[0].iso2).toBe('EG');
    expect(por.EG.url).toBe('https://ioda.inetintel.cc.gatech.edu/country/EG');
  });
  it('la duración es la unión de los cortes, no el tramo del primero al último', () => {
    const cortes = [0, 6, 12, 18].map((h) => ev('TD', 'bgp', HASTA - 24 * H + h * H, 600));
    const [td] = resumirIODA({ requestParameters: { until: String(HASTA) }, data: cortes }, tabla);
    expect(td.duracion).toBe(40 * 60 * 1000);
  });
  it('dos fuentes que no se solapan no cuentan como «a la vez»', () => {
    const datos = [ev('KM', 'bgp', HASTA - 20 * H, H), ev('KM', 'ping-slash24', HASTA - 10 * H, H)];
    const [km] = resumirIODA({ requestParameters: { until: String(HASTA) }, data: datos }, tabla);
    expect(km.fuentes).toEqual(['BGP', 'Sondeo activo']);
    expect(km.aLaVez).toBe(1);
  });
  it('una respuesta vacía o rota da lista vacía', () => {
    expect(resumirIODA(null, tabla)).toEqual([]);
    expect(resumirIODA({ data: 'x' }, tabla)).toEqual([]);
  });
  it('pide 24 h de eventos por país', () => {
    const u = new URL(urlIODA(HASTA * 1000));
    expect(u.searchParams.get('until')).toBe(String(HASTA));
    expect(Number(u.searchParams.get('until')) - Number(u.searchParams.get('from'))).toBe(24 * H);
    expect(u.searchParams.get('entityType')).toBe('country');
  });
});

describe('KEV y EPSS', () => {
  const ahora = Date.parse('2026-12-14T19:00:00Z');
  const catalogo = {
    vulnerabilities: [
      { cveID: 'CVE-2026-0342', dateAdded: '2026-12-10', vendorProject: 'Acme', product: 'Router', vulnerabilityName: 'Acme Router RCE', knownRansomwareCampaignUse: 'Known', dueDate: '2026-12-31' },
      { cveID: 'CVE-2026-1111', dateAdded: '2026-12-07', vendorProject: 'B', product: 'C', vulnerabilityName: 'D', knownRansomwareCampaignUse: 'Unknown' },
      { cveID: 'CVE-2021-44228', dateAdded: '2021-12-10', vendorProject: 'Apache', product: 'Log4j' },
      { cveID: '<img src=x onerror=alert(1)>', dateAdded: '2026-12-12' },
      { cveID: 'CVE-2026-2222', dateAdded: 'ayer' },
    ],
  };
  const kev = kevRecientes(catalogo, { dias: 7, ahora });

  it('solo los añadidos en los últimos 7 días, del más reciente al más antiguo', () => {
    expect(kev.map((k) => k.cve)).toEqual(['CVE-2026-0342', 'CVE-2026-1111']);
    expect(kev[0].ransomware).toBe(true);
    expect(kev[1].ransomware).toBe(false);
  });
  it('descarta identificadores que no son CVE', () => {
    expect(kev.some((k) => k.cve.includes('<'))).toBe(false);
  });
  it('añade EPSS donde lo hay y deja null donde no', () => {
    const r = fusionarEPSS(kev, [{ data: [{ cve: 'CVE-2026-0342', epss: '0.912', percentile: '0.99' }, { cve: 'CVE-2026-1111', epss: 'NaN' }] }]);
    expect(r[0].epss).toBeCloseTo(0.912);
    expect(r[0].percentil).toBeCloseTo(0.99);
    expect(r[1].epss).toBeNull();
    expect(fusionarEPSS(kev, [null])[0].epss).toBeNull();
  });
  it('lotes y URL de EPSS', () => {
    expect(lotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(urlEPSS(['CVE-1', 'CVE-2'])).toBe('https://api.first.org/data/v1/epss?cve=CVE-1,CVE-2');
    expect(ENLACES.kev('CVE-2026-0342')).toMatch(/^https:\/\/www\.cisa\.gov\//);
  });
});

describe('parsearWFIGS', () => {
  const gj = {
    features: [
      { properties: { poly_IncidentName: 'Pequeño', poly_GISAcres: 10, attr_PercentContained: 100, attr_POOState: 'US-OR', attr_UniqueFireIdentifier: 'A' },
        geometry: { type: 'Polygon', coordinates: [[[-120, 44], [-120.1, 44], [-120.1, 44.1], [-120, 44]]] } },
      { properties: { poly_IncidentName: 'Grande', poly_GISAcres: 50000, attr_PercentContained: null },
        geometry: { type: 'MultiPolygon', coordinates: [[[[-105, 38], [-105.2, 38], [-105.2, 38.2], [-105, 38]]], [[[-105.5, 38], [-105.6, 38], [-105.6, 38.1]]]] } },
      { properties: { poly_IncidentName: 'Sin geometría' }, geometry: null },
      { properties: { poly_IncidentName: 'Coordenadas imposibles' }, geometry: { type: 'Polygon', coordinates: [[[999, 999], [1, 1]]] } },
    ],
  };
  const r = parsearWFIGS(gj);
  it('un incendio por perímetro válido, del mayor al menor', () => {
    expect(r.map((f) => f.nombre)).toEqual(['Grande', 'Pequeño']);
  });
  it('centro, superficie, contención y estado', () => {
    const p = r[1];
    expect(p.lat).toBeCloseTo(44.025, 2);
    expect(p.lng).toBeCloseTo(-120.05, 2);
    expect(p.estado).toBe('OR');
    expect(p.contencion).toBe(100);
    expect(r[0].contencion).toBeNull();
    expect(r[0].km2).toBeCloseTo(202.3, 0);
    expect(r[0].anillos.length).toBe(2);
  });
  it('pide GeoJSON en WGS84', () => {
    const u = new URL(urlWFIGS());
    expect(u.searchParams.get('f')).toBe('geojson');
    expect(u.searchParams.get('outSR')).toBe('4326');
  });
});

describe('conCache', () => {
  function almacen(inicial) {
    const m = new Map(inicial ? [['k', inicial]] : []);
    return { get: (k, f) => (m.has(k) ? m.get(k) : f), set: (k, v) => { m.set(k, v); return true; }, m };
  }
  const ahora = 1_800_000_000_000;

  it('usa la copia si está dentro del TTL, sin pedir nada', async () => {
    let pedidas = 0;
    const r = await conCache(almacen({ t: ahora - 1000, datos: [1] }), 'k', 60000, async () => { pedidas++; return [2]; }, { ahora });
    expect(r).toMatchObject({ estado: 'vivo', datos: [1] });
    expect(pedidas).toBe(0);
  });
  it('descarga y guarda si la copia ha caducado', async () => {
    const a = almacen({ t: ahora - 120000, datos: [1] });
    const r = await conCache(a, 'k', 60000, async () => [2], { ahora });
    expect(r).toMatchObject({ estado: 'vivo', datos: [2], t: ahora });
    expect(a.m.get('k')).toEqual({ t: ahora, datos: [2] });
  });
  it('si la fuente falla, enseña la copia de menos de 24 h marcada como copia', async () => {
    const r = await conCache(almacen({ t: ahora - 3600000, datos: [1] }), 'k', 60000, async () => { throw new Error('HTTP 503'); }, { ahora });
    expect(r).toMatchObject({ estado: 'copia', datos: [1], error: 'HTTP 503' });
  });
  it('si la fuente falla y no hay copia reciente: sin datos, sin lanzar', async () => {
    const r = await conCache(almacen({ t: ahora - CADUCIDAD_COPIA - 1, datos: [1] }), 'k', 60000, async () => { throw new Error('x'); }, { ahora });
    expect(r).toMatchObject({ estado: 'sin-datos', datos: null });
    const r2 = await conCache(almacen(), 'k', 60000, async () => { throw new Error('x'); }, { ahora });
    expect(r2.estado).toBe('sin-datos');
  });
});

describe('pedirJSON', () => {
  it('lanza con el código HTTP', async () => {
    const f = async () => ({ ok: false, status: 429 });
    await expect(pedirJSON('https://x', { fetchFn: f })).rejects.toThrow('HTTP 429');
  });
  it('aborta si la fuente no responde a tiempo', async () => {
    const f = (_u, { signal }) => new Promise((_res, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' }))));
    await expect(pedirJSON('https://x', { fetchFn: f, timeoutMs: 20 })).rejects.toThrow('sin respuesta');
  });
});

describe('gravedad IODA', () => {
  it('con una sola fuente no se marca, caiga lo que caiga', () => {
    expect(gravedadIODA([{ fuente: 'ping-slash24', caida: 0.9 }], 1).nivel).toBeNull();
    expect(gravedadIODA([{ fuente: 'ping-slash24', caida: 0.9 }, { fuente: 'bgp', caida: 0.9 }], 1).nivel).toBeNull();
    // Dos fuentes, pero solo una con serie que comparar
    expect(gravedadIODA([{ fuente: 'ping-slash24', caida: 0.9 }, { fuente: 'bgp', caida: null }], 2).nivel).toBeNull();
  });
  it('usa la segunda mayor caída normalizada: la que confirman dos fuentes', () => {
    // Paraguay, 14 dic 2026: sondeo −81 %, BGP −70 % → GRAVE
    expect(gravedadIODA([{ fuente: 'ping-slash24', caida: 0.81 }, { fuente: 'bgp', caida: 0.70 }], 2).nivel).toBe(3);
    // Túnez: sondeo −37 %, BGP −3,4 % → concordante 0,68 → LEVE
    const tn = gravedadIODA([{ fuente: 'ping-slash24', caida: 0.37 }, { fuente: 'bgp', caida: 0.034 }], 2);
    expect(tn.nivel).toBe(1);
    expect(tn.concordante).toBeCloseTo(0.68, 2);
    // Mauritania: sondeo −34 %, BGP 0 % → sin marcar
    expect(gravedadIODA([{ fuente: 'ping-slash24', caida: 0.34 }, { fuente: 'bgp', caida: 0 }], 2).nivel).toBeNull();
    // Cada fuente cae su referencia → MODERADA; con tres fuentes, GRAVE
    const ref = [{ fuente: 'ping-slash24', caida: 0.25 }, { fuente: 'bgp', caida: 0.05 }];
    expect(gravedadIODA(ref, 2).nivel).toBe(2);
    expect(gravedadIODA(ref, 3).nivel).toBe(3);
  });
  it('tramos concurrentes: solo donde coinciden dos fuentes distintas', () => {
    expect(tramosConcurrentes([[0, 10, 'bgp'], [5, 20, 'ping-slash24'], [30, 40, 'bgp']])).toEqual([[5, 10]]);
    expect(tramosConcurrentes([[0, 10, 'bgp'], [5, 20, 'bgp']])).toEqual([]);
  });
  it('caída de una serie frente a su mediana de los 7 días anteriores', () => {
    const valores = [];
    for (let i = 0; i < 100; i++) valores.push(i < 90 ? 100 : 40);
    const serie = { from: 0, step: 3600, values: valores };
    expect(caidaSerie(serie, [[90 * 3600, 99 * 3600]], 90 * 3600)).toBeCloseTo(0.6, 5);
    expect(caidaSerie(serie, [], 0)).toBeNull();
    expect(caidaSerie({ from: 0, step: 3600, values: [null, null] }, [[0, 3600]], 0)).toBeNull();
  });
  it('evaluarIODA junta eventos y señales; sin señales, sin nivel', () => {
    const datos = [ev('TN', 'bgp', 200 * H, 10 * H), ev('TN', 'ping-slash24', 200 * H, 10 * H)];
    const [r] = resumirIODA({ requestParameters: { until: String(210 * H) }, data: datos }, tabla);
    const plana = (k) => ({ from: 0, step: H, values: Array.from({ length: 211 }, (_, i) => (i >= 200 ? k : 100)) });
    const senales = [{ datasource: 'bgp', ...plana(80) }, { datasource: 'ping-slash24', ...plana(30) }];
    const e = evaluarIODA(r, senales);
    expect(e.nivel).toBe(3); // BGP −20 % = 4 referencias; sondeo −70 % = 2,8
    expect(e.caidas.map((c) => c.fuente).sort()).toEqual(['bgp', 'ping-slash24']);
    expect(e.intervalos).toBeUndefined();
    expect(evaluarIODA(r, null).nivel).toBeNull();
  });
});

describe('RansomLook', () => {
  const ahora = Date.parse('2026-12-14T21:00:00Z');
  const lista = [
    { group_name: 'qilin', discovered: '2026-12-14 20:00:00.1', post_title: 'Víctima A', description: 'datos' },
    { group_name: 'qilin', discovered: '2026-12-12 10:00:00', post_title: 'Víctima B' },
    { group_name: 'akira', discovered: '2026-12-14 08:00:00' },
  ];
  it('sin campo de país no reparte por país ni publica nombres', () => {
    const r = resumirRansomLook(lista, { ahora });
    expect(r).toMatchObject({ total: 3, ultimas24h: 2, campoPais: null, conPais: 0, porPais: {} });
    expect(r.grupos[0]).toEqual({ grupo: 'qilin', n: 2 });
    expect(JSON.stringify(r)).not.toMatch(/Víctima|datos/);
  });
  it('si la fuente trae el país, cuenta por país', () => {
    const r = resumirRansomLook([{ country: 'ES' }, { country: 'Spain' }, { country: 'zz-no' }], { ahora, aIso2: (n) => (n === 'Spain' ? 'ES' : null) });
    expect(r.campoPais).toBe('country');
    expect(r.porPais).toEqual({ ES: 2 });
  });
  it('lista rota: ceros', () => {
    expect(resumirRansomLook(null).total).toBe(0);
  });
});

describe('sismos USGS', () => {
  it('lee el GeoJSON, ordena por magnitud y escala el tamaño', () => {
    const s = parsearSismos({ features: [
      { id: 'a', properties: { mag: 4.6, place: '10 km N of X, Chile', time: 1, alert: null }, geometry: { coordinates: [-70, -30, 10] } },
      { id: 'b', properties: { mag: 6.1, place: 'Y', time: 2, alert: 'yellow', status: 'reviewed' }, geometry: { coordinates: [140, 35, 30] } },
      { id: 'c', properties: { mag: null }, geometry: { coordinates: [0, 0, 0] } },
    ] });
    expect(s.map((x) => x.id)).toEqual(['b', 'a']);
    expect(s[0]).toMatchObject({ pager: 'AMARILLA', revisado: true, prof: 30 });
    expect(s[1].pager).toBeNull();
    expect(escalaSismo(4.5)).toBeCloseTo(0.8);
    expect(escalaSismo(9)).toBe(2);
  });
});

describe('histórico diario de IODA', () => {
  const dia = (d) => Date.parse(d + 'T12:00:00Z');
  const tn = (concordante) => ({ iso2: 'TN', aLaVez: 2, nivel: concordante >= 0.5 ? 1 : null, concordante, caidas: [{ fuente: 'bgp', caida: 0.03, nombre: 'BGP' }], concurrente: 1, duracion: 2 });
  it('guarda por día y país la lectura de mayor caída concordante', () => {
    let h = anotarHistoricoIODA(null, [tn(0.4)], { conEventos: 70, unaFuente: 68 }, { ahora: dia('2026-12-15') });
    h = anotarHistoricoIODA(h, [tn(0.7)], { conEventos: 76, unaFuente: 74 }, { ahora: dia('2026-12-15') });
    h = anotarHistoricoIODA(h, [tn(0.5)], { conEventos: 60, unaFuente: 59 }, { ahora: dia('2026-12-15') });
    expect(h.dias['2026-12-15'].paises.TN.concordante).toBe(0.7);
    expect(h.dias['2026-12-15'].maxConEventos).toBe(76);
    expect(h.dias['2026-12-15'].paises.TN.caidas[0]).toEqual({ fuente: 'bgp', caida: 0.03 });
    expect(h.umbrales).toEqual({ grave: 2, moderada: 1, leve: 0.5 });
  });
  it('rota: solo los últimos 30 días; los países de una fuente no entran', () => {
    let h = null;
    for (let i = 0; i < 40; i++) h = anotarHistoricoIODA(h, [tn(0.6), { iso2: 'EG', aLaVez: 1 }], {}, { ahora: dia('2026-11-01') + i * 86400000 });
    const dias = Object.keys(h.dias);
    expect(dias).toHaveLength(30);
    expect(dias[0]).toBe('2026-11-11');
    expect(dias[29]).toBe('2026-12-10');
    expect(h.dias['2026-12-10'].paises.EG).toBeUndefined();
  });
  it('con los mismos datos el fichero no cambia', () => {
    const a = anotarHistoricoIODA(null, [tn(0.6)], { conEventos: 1, unaFuente: 1 }, { ahora: dia('2026-12-15') });
    const b = anotarHistoricoIODA(a, [tn(0.6)], { conEventos: 1, unaFuente: 1 }, { ahora: dia('2026-12-15') + 3600000 });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});
