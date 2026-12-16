/**
 * AETHER Globe · fuentes que el navegador consulta en vivo (capas
 * «Ciberamenazas» e «Incendios»).
 *
 * Partes puras: sin three ni DOM, para poder probarlas en las unitarias.
 * Las capas que las pintan están en capa-ciber.js y capa-incendios.js.
 *
 * Todas las fuentes son públicas, gratuitas, sin clave y con cabeceras de
 * CORS (comprobadas con Origin: https://franjuanp.github.io):
 *
 *   IODA     api.ioda.inetintel.cc.gatech.edu   refleja el origen
 *   KEV      raw.githubusercontent.com          *  (espejo oficial de CISA
 *                                                   en GitHub: el JSON de
 *                                                   cisa.gov no manda CORS)
 *   EPSS     api.first.org                      *
 *   WFIGS    services3.arcgis.com               *
 *
 * Descartada: RansomLook (/api/recent no manda Access-Control-Allow-Origin).
 *
 * Nada de esto pasa por un proxy ni por el service worker, que desde la
 * fase de CORS no intercepta peticiones a otros orígenes. La copia local
 * va en localStorage con su hora, y cada capa decide cuánto vale.
 */

export const URLS = {
  sismos: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson',
  ioda: 'https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events',
  kev: 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json',
  epss: 'https://api.first.org/data/v1/epss',
  wfigs: 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/'
    + 'WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query',
};

/** Páginas humanas a las que enlaza cada elemento. */
export const ENLACES = {
  iodaPais: (iso2) => 'https://ioda.inetintel.cc.gatech.edu/country/' + encodeURIComponent(String(iso2).toUpperCase()),
  kev: (cve) => 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=' + encodeURIComponent(cve),
  nvd: (cve) => 'https://nvd.nist.gov/vuln/detail/' + encodeURIComponent(cve),
  epss: (cve) => URLS.epss + '?cve=' + encodeURIComponent(cve),
  wfigs: 'https://data-nifc.opendata.arcgis.com/datasets/nifc::wfigs-current-interagency-fire-perimeters',
};

/** Cada cuánto se vuelve a preguntar a cada fuente. */
export const TTL = {
  sismos: 5 * 60000,
  ioda: 15 * 60000,
  kev: 60 * 60000,
  wfigs: 30 * 60000,
};

/** Una copia más vieja que esto ya no se enseña: la capa dice «sin datos». */
export const CADUCIDAD_COPIA = 24 * 3600000;

/**
 * GET de un JSON con tiempo límite. Lanza con un mensaje legible si la
 * fuente no responde, devuelve otro código o no manda JSON.
 *
 * IODA tardó más de 40 s en la primera prueba: sin aborto, la capa se
 * quedaría «cargando» para siempre.
 */
export async function pedirJSON(url, { timeoutMs = 30000, fetchFn = globalThis.fetch } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const reloj = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const r = await fetchFn(url, {
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('sin respuesta en ' + Math.round(timeoutMs / 1000) + ' s');
    throw err;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

/**
 * Lee de la copia local si aún vale; si no, descarga y guarda.
 *
 * Nunca lanza. Devuelve:
 *   { estado: 'vivo',  datos, t }   recién descargado o copia dentro del TTL
 *   { estado: 'copia', datos, t, error }  la fuente falló, copia < 24 h
 *   { estado: 'sin-datos', datos: null, error }
 *
 * @param {{get:(k:string)=>any, set:(k:string,v:any)=>boolean}} almacen
 */
export async function conCache(almacen, clave, ttlMs, cargar, { ahora = Date.now(), forzar = false } = {}) {
  let copia = null;
  try { copia = almacen.get(clave, null); } catch (_e) { copia = null; }
  const valida = copia && typeof copia === 'object' && Number.isFinite(copia.t) && copia.datos != null;
  if (valida && !forzar && ahora - copia.t < ttlMs && copia.t <= ahora + 60000) {
    return { estado: 'vivo', datos: copia.datos, t: copia.t };
  }
  try {
    const datos = await cargar();
    try { almacen.set(clave, { t: ahora, datos }); } catch (_e) { /* sin espacio: se sigue sin copia */ }
    return { estado: 'vivo', datos, t: ahora };
  } catch (err) {
    const error = (err && err.message) || String(err);
    if (valida && ahora - copia.t < CADUCIDAD_COPIA) {
      return { estado: 'copia', datos: copia.datos, t: copia.t, error };
    }
    return { estado: 'sin-datos', datos: null, error };
  }
}

/* ── IODA ───────────────────────────────────────────────────────────── */

/** URL de los eventos de caída por país de las últimas `horas`. */
export function urlIODA(ahora = Date.now(), horas = 24) {
  const hasta = Math.floor(ahora / 1000);
  const desde = hasta - horas * 3600;
  return `${URLS.ioda}?from=${desde}&until=${hasta}&entityType=country&limit=1000`;
}

/** Nombre de cada fuente de medida de IODA, como la llama su panel. */
export const FUENTES_IODA = {
  bgp: 'BGP',
  'ping-slash24': 'Sondeo activo',
  'merit-nt': 'Telescopio',
  'ucsd-nt': 'Telescopio',
  gtr: 'Google',
  'gtr-norm': 'Google',
};

/**
 * Gravedad 1–3 y su etiqueta. Sin color propio: en el globo las caídas
 * van con la forma y el color de la categoría CIBER, y la gravedad con el
 * tamaño y el brillo del halo (categorias.js).
 */
export const NIVELES_IODA = {
  3: { nombre: 'GRAVE', escala: 1.8, halo: 1 },
  2: { nombre: 'MODERADA', escala: 1.35, halo: 0.6 },
  1: { nombre: 'LEVE', escala: 1, halo: 0.3 },
};

/** Fuentes cuya serie se compara con su línea base (las de los eventos). */
export const SERIES_IODA = { bgp: 'bgp', 'ping-slash24': 'ping-slash24', 'merit-nt': 'merit-nt', gtr: 'gtr-norm' };

/**
 * Caída de referencia de cada fuente: lo que en ella ya es claramente
 * anómalo. No son comparables en bruto: BGP es casi plano (en la semana de
 * calibración su percentil 5 coincidía con su mediana en todos los países),
 * así que perder un 5 % de prefijos es tanto como que el sondeo activo
 * pierda un 25 % de bloques, que oscila bastante más.
 */
export const REFERENCIA_IODA = { bgp: 0.05, 'ping-slash24': 0.25, 'merit-nt': 0.5, gtr: 0.5 };

/**
 * Umbrales de la caída concordante normalizada (ver gravedadIODA).
 * Calibrados el 14 dic 2026 con los países que IODA dio con dos fuentes a
 * la vez en los 7 días anteriores.
 */
export const UMBRALES_IODA = { grave: 2, moderada: 1, leve: 0.5 };

function cuantil(v, p) {
  const a = v.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.floor((a.length - 1) * p)];
}

/** Tramos [a, b] en que al menos dos fuentes distintas ven caída a la vez. */
export function tramosConcurrentes(intervalos) {
  const marcas = [...new Set(intervalos.flatMap(([a, b]) => [a, b]))].sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < marcas.length - 1; i++) {
    const a = marcas[i], b = marcas[i + 1], t = (a + b) / 2;
    const n = new Set(intervalos.filter(([x, y]) => x <= t && t <= y).map((iv) => iv[2])).size;
    if (n < 2) continue;
    const ult = out[out.length - 1];
    if (ult && ult[1] === a) ult[1] = b; else out.push([a, b]);
  }
  return out;
}

/**
 * Caída de una serie de IODA en unos tramos, respecto a su línea base.
 *
 *   línea base   mediana de la serie en los 7 días anteriores al inicio de
 *                la caída (o de lo que haya de esos 7 días)
 *   observado    percentil 10 de la serie dentro de los tramos: recoge el
 *                fondo de la caída sin depender de un solo dato suelto
 *   caída        1 − observado / base, entre 0 y 1
 *
 * @param {{from:number, step:number, values:(number|null)[]}} serie  segundos
 * @returns {number|null}  null si no hay datos para comparar
 */
export function caidaSerie(serie, tramos, inicio) {
  if (!serie || !Array.isArray(serie.values) || !(serie.step > 0) || !tramos.length) return null;
  const base = [], obs = [];
  serie.values.forEach((v, i) => {
    const t = serie.from + i * serie.step;
    if (t >= inicio - 7 * 86400 && t < inicio) base.push(v);
    if (tramos.some(([a, b]) => t >= a && t <= b)) obs.push(v);
  });
  const b = cuantil(base, 0.5), o = cuantil(obs, 0.1);
  if (b == null || o == null || b <= 0) return null;
  return Math.max(0, Math.min(1, 1 - o / b));
}

/**
 * Gravedad de la caída de un país, por dos cosas a la vez:
 *
 *   - cuántas fuentes de IODA coinciden en el tiempo: con una sola no se
 *     marca (BGP o el sondeo activo solos dan muchos falsos positivos);
 *   - cuánto cae cada una respecto a su línea base mientras coinciden,
 *     dividido por su caída de referencia (REFERENCIA_IODA). Se toma la
 *     caída CONCORDANTE: la segunda mayor, la que al menos dos fuentes
 *     confirman.
 *
 *   GRAVE      concordante ≥ 2 (p. ej. BGP −10 % y sondeo −50 %), o ≥ 1
 *              con 3 fuentes o más
 *   MODERADA   ≥ 1 (cada fuente cae al menos su referencia)
 *   LEVE       ≥ 0,5
 *   null       menos, o una sola fuente con datos: no se marca
 *
 * @param {Array<{fuente:string, caida:number|null}>} caidas  una por fuente que coincide
 * @param {number} aLaVez  fuentes que coinciden
 * @returns {{nivel: 1|2|3|null, concordante: number|null}}
 */
export function gravedadIODA(caidas, aLaVez) {
  const norm = caidas
    .filter((c) => c && c.caida != null && Number.isFinite(c.caida) && REFERENCIA_IODA[c.fuente])
    .map((c) => c.caida / REFERENCIA_IODA[c.fuente])
    .sort((x, y) => y - x);
  if (!(aLaVez >= 2) || norm.length < 2) return { nivel: null, concordante: null };
  const conc = norm[1];
  const U = UMBRALES_IODA;
  let nivel = null;
  if (conc >= U.grave || (conc >= U.moderada && aLaVez >= 3)) nivel = 3;
  else if (conc >= U.moderada) nivel = 2;
  else if (conc >= U.leve) nivel = 1;
  return { nivel, concordante: conc };
}

/** Segundos cubiertos por la unión de unos intervalos [inicio, fin]. */
export function union(intervalos) {
  const iv = intervalos.slice().sort((a, b) => a[0] - b[0]);
  let total = 0, ca = null, cb = null;
  for (const [a, b] of iv) {
    if (ca === null) { ca = a; cb = b; continue; }
    if (a > cb) { total += cb - ca; ca = a; cb = b; }
    else cb = Math.max(cb, b);
  }
  return ca === null ? 0 : total + cb - ca;
}

/**
 * Cuántas fuentes distintas ven la caída en el mismo instante, como
 * máximo. Basta mirar el inicio de cada intervalo: el máximo de solapes
 * siempre se alcanza en uno de ellos.
 *
 * @param {Array<[number, number, string]>} intervalos  [inicio, fin, fuente]
 */
export function fuentesALaVez(intervalos) {
  let max = 0;
  for (const [t] of intervalos) {
    const activas = new Set();
    for (const [a, b, f] of intervalos) if (a <= t && t <= b) activas.add(f);
    max = Math.max(max, activas.size);
  }
  return max;
}

/**
 * Resume por país los eventos de caída de IODA de la ventana pedida.
 *
 * Los `score` de IODA no son comparables entre fuentes, así que no se usan.
 * De los eventos salen solo los hechos: qué fuentes ven caída, cuántas a la
 * vez, cuándo y cuánto tiempo (la unión de los intervalos, no el tramo del
 * primero al último). La gravedad la pone evaluarIODA con las señales.
 *
 * @param {object} json      respuesta de /v2/outages/events
 * @param {Map<string,string>} iso2a3  ISO2 en mayúsculas → ISO3
 * @param {{ahora?: number}} [op]
 * @returns {Array<{iso2,iso3,nombre,fuentes:string[],aLaVez:number,eventos:number,
 *   inicio:number,duracion:number,abierta:boolean,url:string,
 *   intervalos:Array<[number,number,string]>}>}  inicio y duracion en ms;
 *   intervalos en segundos y con la fuente tal como la llama IODA
 */
export function resumirIODA(json, iso2a3, { ahora = Date.now() } = {}) {
  const lista = json && Array.isArray(json.data) ? json.data : [];
  const hasta = Number(json && json.requestParameters && json.requestParameters.until) || Math.floor(ahora / 1000);
  const porPais = new Map();
  for (const e of lista) {
    if (!e || typeof e.location !== 'string') continue;
    const m = /^country\/([A-Za-z]{2})$/.exec(e.location);
    if (!m) continue;
    const iso2 = m[1].toUpperCase();
    const inicio = Number(e.start), dur = Number(e.duration);
    if (!Number.isFinite(inicio) || !Number.isFinite(dur) || dur < 0) continue;
    let p = porPais.get(iso2);
    if (!p) {
      p = {
        iso2,
        iso3: iso2a3.get(iso2) || null,
        nombre: typeof e.location_name === 'string' ? e.location_name.slice(0, 80) : iso2,
        intervalos: [],
      };
      porPais.set(iso2, p);
    }
    p.intervalos.push([inicio, inicio + dur, String(e.datasource || '?').slice(0, 20)]);
  }
  const salida = [];
  for (const p of porPais.values()) {
    const inicio = Math.min(...p.intervalos.map((i) => i[0]));
    const fin = Math.max(...p.intervalos.map((i) => i[1]));
    // «A la vez» cuenta fuentes de medida distintas: los dos telescopios o
    // las dos series de Google son una sola.
    const conNombre = p.intervalos.map(([a, b, f]) => [a, b, FUENTES_IODA[f] || f]);
    salida.push({
      iso2: p.iso2,
      iso3: p.iso3,
      nombre: p.nombre,
      fuentes: [...new Set(conNombre.map((i) => i[2]))].sort(),
      aLaVez: fuentesALaVez(conNombre),
      eventos: p.intervalos.length,
      inicio: inicio * 1000,
      duracion: union(p.intervalos) * 1000,
      // «Abierta»: llega hasta el final de la ventana pedida (margen de 1 h).
      abierta: fin >= hasta - 3600,
      url: ENLACES.iodaPais(p.iso2),
      intervalos: p.intervalos,
    });
  }
  return salida.sort((a, b) => b.aLaVez - a.aLaVez || b.duracion - a.duracion);
}

/**
 * Gravedad de un país con caída, con sus señales: la caída de cada fuente
 * que coincide con otra, respecto a su línea base (caidaSerie), y el nivel
 * de gravedadIODA. Sin señales o con una sola fuente, nivel null.
 *
 * @param {ReturnType<typeof resumirIODA>[number]} r
 * @param {Array<{datasource:string, from:number, step:number, values:any[]}>|null} senales
 *   la lista de /v2/signals/raw/country/{CC} (data[0])
 */
export function evaluarIODA(r, senales) {
  const tramos = tramosConcurrentes(r.intervalos || []);
  const base = { iso2: r.iso2, iso3: r.iso3, nombre: r.nombre, fuentes: r.fuentes, aLaVez: r.aLaVez,
    eventos: r.eventos, inicio: r.inicio, duracion: r.duracion, abierta: r.abierta, url: r.url,
    concurrente: union(tramos) * 1000, caidas: [], concordante: null, nivel: null };
  if (r.aLaVez < 2 || !tramos.length || !Array.isArray(senales)) return base;
  const inicio = Math.min(...tramos.map((t) => t[0]));
  // Las fuentes con algún evento que pisa los tramos concurrentes.
  const fuentes = [...new Set((r.intervalos || [])
    .filter(([a, b]) => tramos.some(([x, y]) => a < y && b > x)).map((i) => i[2]))]
    .filter((f) => SERIES_IODA[f]);
  base.caidas = fuentes.map((f) => {
    const serie = senales.find((x) => x && x.datasource === SERIES_IODA[f]);
    const caida = caidaSerie(serie, tramos, inicio);
    return { fuente: f, nombre: FUENTES_IODA[f] || f, caida: caida == null ? null : Math.round(caida * 1000) / 1000 };
  });
  const g = gravedadIODA(base.caidas, r.aLaVez);
  base.nivel = g.nivel;
  base.concordante = g.concordante == null ? null : Math.round(g.concordante * 100) / 100;
  return base;
}

/* ── KEV + EPSS ─────────────────────────────────────────────────────── */

const RE_CVE = /^CVE-\d{4}-\d{4,}$/;

/**
 * Las vulnerabilidades que CISA ha añadido al catálogo KEV en los últimos
 * `dias`, de la más reciente a la más antigua. Solo los campos que se
 * pintan: el catálogo entero pesa casi 2 MB y no cabe en la copia local.
 */
export function kevRecientes(catalogo, { dias = 7, ahora = Date.now() } = {}) {
  const lista = catalogo && Array.isArray(catalogo.vulnerabilities) ? catalogo.vulnerabilities : [];
  // dateAdded es una fecha sin hora (AAAA-MM-DD): se compara por día UTC.
  const limite = new Date(ahora - dias * 86400000).toISOString().slice(0, 10);
  const salida = [];
  for (const v of lista) {
    if (!v || typeof v.cveID !== 'string' || !RE_CVE.test(v.cveID)) continue;
    const fecha = typeof v.dateAdded === 'string' ? v.dateAdded.slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < limite) continue;
    salida.push({
      cve: v.cveID,
      fecha,
      proveedor: String(v.vendorProject || '').slice(0, 60),
      producto: String(v.product || '').slice(0, 80),
      nombre: String(v.vulnerabilityName || '').slice(0, 160),
      ransomware: v.knownRansomwareCampaignUse === 'Known',
      limite: typeof v.dueDate === 'string' ? v.dueDate.slice(0, 10) : '',
      epss: null,
      percentil: null,
    });
  }
  return salida.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.cve < b.cve ? 1 : -1));
}

/** Los CVE en lotes, para no hacer una URL de EPSS kilométrica. */
export function lotes(lista, n = 50) {
  const salida = [];
  for (let i = 0; i < lista.length; i += n) salida.push(lista.slice(i, i + n));
  return salida;
}

export function urlEPSS(cves) {
  return URLS.epss + '?cve=' + cves.map(encodeURIComponent).join(',');
}

/**
 * Añade a cada KEV su probabilidad EPSS. Un CVE sin puntuación (EPSS tarda
 * en puntuar los recién publicados) se queda con `epss: null` y se pinta
 * como «—», no como 0.
 */
export function fusionarEPSS(kev, respuestas) {
  const mapa = new Map();
  for (const r of respuestas || []) {
    for (const d of (r && Array.isArray(r.data) ? r.data : [])) {
      const p = Number(d && d.epss), q = Number(d && d.percentile);
      if (d && typeof d.cve === 'string' && Number.isFinite(p) && p >= 0 && p <= 1) {
        mapa.set(d.cve.toUpperCase(), { epss: p, percentil: Number.isFinite(q) ? q : null });
      }
    }
  }
  return kev.map((k) => {
    const e = mapa.get(k.cve.toUpperCase());
    return e ? Object.assign({}, k, e) : k;
  });
}

/* ── WFIGS (perímetros de incendio actuales de EEUU) ────────────────── */

const CAMPOS_WFIGS = [
  'poly_IncidentName', 'poly_GISAcres', 'attr_IncidentSize', 'attr_PercentContained',
  'attr_FireDiscoveryDateTime', 'poly_DateCurrent', 'attr_POOState', 'attr_UniqueFireIdentifier',
  'attr_FireCause', 'attr_FireOutDateTime',
];
/** Causa de WFIGS en español; «Unknown» o vacía es que no consta. */
const CAUSA_ES = { human: 'humana', natural: 'natural', undetermined: 'sin determinar' };

export function urlWFIGS() {
  const q = new URLSearchParams({
    where: '1=1',
    outFields: CAMPOS_WFIGS.join(','),
    outSR: '4326',
    // Perímetro simplificado: a escala de globo un detalle de ~1 km no se ve.
    maxAllowableOffset: '0.01',
    geometryPrecision: '3',
    f: 'geojson',
  });
  return URLS.wfigs + '?' + q.toString();
}

/** Anillos exteriores de un Polygon o MultiPolygon de GeoJSON. */
function anillos(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) return geom.coordinates.slice(0, 1);
  if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
    return geom.coordinates.map((p) => (Array.isArray(p) ? p[0] : null)).filter(Boolean);
  }
  return [];
}

const ACRE_KM2 = 0.00404686;

/**
 * Un incendio por perímetro, con su centro (media de los vértices del
 * anillo mayor), su superficie y su contención. Los anillos se devuelven
 * aparte para dibujar el contorno cuando el incendio es lo bastante grande.
 */
export function parsearWFIGS(geojson) {
  const fs = geojson && Array.isArray(geojson.features) ? geojson.features : [];
  const salida = [];
  for (const f of fs) {
    const p = (f && f.properties) || {};
    const rings = anillos(f && f.geometry)
      .map((r) => r.filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])
        && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90))
      .filter((r) => r.length >= 3);
    if (!rings.length) continue;
    const mayor = rings.reduce((a, b) => (b.length > a.length ? b : a));
    let sx = 0, sy = 0;
    for (const c of mayor) { sx += c[0]; sy += c[1]; }
    const acres = Number(p.poly_GISAcres) || Number(p.attr_IncidentSize) || 0;
    // Number(null) es 0: una contención desconocida no es «0 %».
    const cont = p.attr_PercentContained == null || p.attr_PercentContained === '' ? NaN : Number(p.attr_PercentContained);
    salida.push({
      id: String(p.attr_UniqueFireIdentifier || p.poly_IncidentName || salida.length).slice(0, 60),
      nombre: String(p.poly_IncidentName || 'Sin nombre').slice(0, 80),
      estado: String(p.attr_POOState || '').replace(/^US-/, '').slice(0, 4),
      lat: sy / mayor.length,
      lng: sx / mayor.length,
      acres,
      km2: acres * ACRE_KM2,
      contencion: Number.isFinite(cont) ? Math.max(0, Math.min(100, cont)) : null,
      descubierto: Number(p.attr_FireDiscoveryDateTime) || null,
      causa: CAUSA_ES[String(p.attr_FireCause || '').trim().toLowerCase()] || null,
      actualizado: Number(p.poly_DateCurrent) || null,
      // Fecha en que se dio por apagado (null mientras sigue activo).
      apagado: Number(p.attr_FireOutDateTime) || null,
      anillos: rings,
    });
  }
  return salida.sort((a, b) => b.acres - a.acres);
}

/* ── Sismos (USGS M4.5+ del último día) ────────────────────────────── */

const PAGER_ES = { green: 'VERDE', yellow: 'AMARILLA', orange: 'NARANJA', red: 'ROJA' };

/**
 * Los sismos del GeoJSON de USGS, con lo que necesitan la capa y su ficha.
 * El lugar se guarda en inglés (`lugar`): se traduce al mostrarlo.
 */
export function parsearSismos(geojson) {
  const out = [];
  for (const f of (geojson && geojson.features) || []) {
    const p = f.properties || {};
    const c = (f.geometry && f.geometry.coordinates) || [];
    // Number(null) es 0: un dato ausente no puede pasar por un M0 en el Ecuador.
    if (p.mag == null || c[0] == null || c[1] == null) continue;
    const mag = Number(p.mag);
    const lat = Number(c[1]), lng = Number(c[0]);
    if (!Number.isFinite(mag) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({
      id: String(f.id || ''),
      mag,
      lat,
      lng,
      prof: c[2] != null && Number.isFinite(Number(c[2])) ? Number(c[2]) : null,
      lugar: String(p.place || ''),
      t: Number(p.time) || null,
      pager: PAGER_ES[String(p.alert || '').toLowerCase()] || null,
      // Informes «Did You Feel It?» («lo sentí»); null si USGS no da el dato.
      sentido: p.felt != null && Number.isFinite(Number(p.felt)) ? Number(p.felt) : null,
      tsunami: p.tsunami === 1,
      revisado: p.status === 'reviewed',
      url: typeof p.url === 'string' ? p.url : null,
    });
  }
  return out.sort((a, b) => b.mag - a.mag);
}

/** Tamaño del marcador por magnitud: M4,5 → 0,8 · M6 → 1,4 · M7,5+ → 2,0. */
export function escalaSismo(mag) {
  return Math.max(0.8, Math.min(2, 0.8 + (Number(mag) - 4.5) * 0.4));
}

/* ── RansomLook (publicaciones recientes de los grupos) ─────────────── */

/** Campos con el país de la víctima, si la fuente llega a traerlos. */
const CAMPOS_PAIS = ['country', 'country_code', 'victim_country', 'countrycode'];

/**
 * Recuento de publicaciones de víctimas de ransomware de /api/recent.
 *
 * Solo recuentos: nunca nombres de víctimas, descripciones ni enlaces (son
 * datos robados o de terceros). El reparto por país solo se hace si la
 * fuente trae un campo de país; a 14 dic 2026 no lo trae ninguno de sus
 * campos (description, discovered, group_name, link, magnet, misp_uuid,
 * post_title, private, screen), así que `porPais` sale vacío y `campoPais`
 * null.
 *
 * @param {any[]} lista
 * @param {(nombre:string)=>string|null} [aIso2]  país (código o nombre) → ISO2
 */
export function resumirRansomLook(lista, { ahora = Date.now(), aIso2 = null } = {}) {
  const items = Array.isArray(lista) ? lista.filter((x) => x && typeof x === 'object') : [];
  const campoPais = CAMPOS_PAIS.find((c) => items.some((x) => typeof x[c] === 'string' && x[c].trim())) || null;
  const porPais = {};
  const porGrupo = {};
  let ultimas24h = 0, conPais = 0;
  let desde = null, hasta = null;
  for (const x of items) {
    const t = Date.parse(String(x.discovered || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(x.discovered || '')) ? '' : 'Z'));
    if (Number.isFinite(t)) {
      if (ahora - t <= 86400000) ultimas24h++;
      desde = desde == null ? t : Math.min(desde, t);
      hasta = hasta == null ? t : Math.max(hasta, t);
    }
    const g = typeof x.group_name === 'string' ? x.group_name.trim().slice(0, 40) : '';
    if (g) porGrupo[g] = (porGrupo[g] || 0) + 1;
    if (campoPais) {
      const bruto = String(x[campoPais] || '').trim();
      const iso2 = /^[A-Za-z]{2}$/.test(bruto) ? bruto.toUpperCase() : (aIso2 ? aIso2(bruto) : null);
      if (iso2) { porPais[iso2] = (porPais[iso2] || 0) + 1; conPais++; }
    }
  }
  const grupos = Object.entries(porGrupo).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([grupo, n]) => ({ grupo, n }));
  return { total: items.length, ultimas24h, desde, hasta, grupos, campoPais, conPais, porPais };
}

/* ── Histórico diario de IODA (para recalibrar los umbrales) ───────── */

export const DIAS_HISTORICO_IODA = 30;

/**
 * Añade una lectura de IODA (la salida de evaluarIODA para cada país con
 * dos fuentes o más) al histórico diario y quita los días de más de 30.
 *
 * Por día y país se guarda la lectura de mayor caída concordante, con sus
 * caídas por fuente: es lo que hace falta para recalibrar. No se guarda
 * cuántas lecturas hubo, para que el fichero no cambie si los datos no
 * cambian.
 *
 * @param {{dias?: Record<string, any>}|null} historico
 * @param {Array} evaluados   países con aLaVez ≥ 2 (marcados o no)
 * @param {{conEventos:number, unaFuente:number}} resumen
 */
export function anotarHistoricoIODA(historico, evaluados, resumen, { ahora = Date.now() } = {}) {
  const dias = { ...((historico && historico.dias) || {}) };
  const dia = new Date(ahora).toISOString().slice(0, 10);
  const hoy = dias[dia] ? { ...dias[dia], paises: { ...dias[dia].paises } } : { paises: {} };
  hoy.maxConEventos = Math.max(hoy.maxConEventos || 0, (resumen && resumen.conEventos) || 0);
  hoy.maxUnaFuente = Math.max(hoy.maxUnaFuente || 0, (resumen && resumen.unaFuente) || 0);
  for (const p of evaluados || []) {
    if (!p || !p.iso2 || !(p.aLaVez >= 2)) continue;
    const previo = hoy.paises[p.iso2];
    if (previo && (previo.concordante ?? -1) >= (p.concordante ?? -1)) continue;
    hoy.paises[p.iso2] = {
      aLaVez: p.aLaVez, nivel: p.nivel, concordante: p.concordante,
      caidas: (p.caidas || []).map((c) => ({ fuente: c.fuente, caida: c.caida })),
      concurrente: p.concurrente, duracion: p.duracion,
    };
  }
  dias[dia] = hoy;
  // Rotación: solo los últimos 30 días (las claves son fechas ISO, ordenables).
  const limite = new Date(ahora - (DIAS_HISTORICO_IODA - 1) * 86400000).toISOString().slice(0, 10);
  for (const d of Object.keys(dias)) if (d < limite) delete dias[d];
  return {
    esquema: 1,
    umbrales: UMBRALES_IODA,
    referencia: REFERENCIA_IODA,
    dias: Object.fromEntries(Object.keys(dias).sort().map((d) => [d, dias[d]])),
  };
}
