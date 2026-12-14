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

/** Gravedad 1–3, con su etiqueta y color. */
export const NIVELES_IODA = {
  3: { nombre: 'GRAVE', color: '#FF4060' },
  2: { nombre: 'MODERADA', color: '#FF8030' },
  1: { nombre: 'LEVE', color: '#FFD23D' },
};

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
 * Resume por país los eventos de caída de IODA.
 *
 * Los `score` de IODA no son comparables entre fuentes (con BGP rondan las
 * decenas de miles y con el sondeo activo los cientos de miles), así que la
 * gravedad no sale de ellos. Sale de dos cosas que sí lo son:
 *
 *   - cuántas fuentes independientes ven la caída en el mismo momento
 *     (BGP, sondeo activo, telescopio y Google cuentan una vez cada una);
 *   - cuánto tiempo hay caída: la unión de los intervalos, no el tramo
 *     del primero al último (cuatro cortes de 10 min repartidos en un día
 *     son 40 min de caída, no 24 h).
 *
 *   GRAVE      3 o más fuentes a la vez, o 2 a la vez y la caída sigue abierta
 *   MODERADA   2 fuentes a la vez, o 6 h o más de caída
 *   LEVE       el resto
 *
 * @param {object} json      respuesta de /v2/outages/events
 * @param {Map<string,string>} iso2a3  ISO2 en mayúsculas → ISO3
 * @param {{ahora?: number}} [op]
 * @returns {Array<{iso2,iso3,nombre,nivel,fuentes:string[],aLaVez:number,
 *   eventos:number,inicio:number,duracion:number,abierta:boolean,url:string}>}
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
    const fuente = FUENTES_IODA[e.datasource] || String(e.datasource || '?').slice(0, 20);
    p.intervalos.push([inicio, inicio + dur, fuente]);
  }
  const salida = [];
  for (const p of porPais.values()) {
    const inicio = Math.min(...p.intervalos.map((i) => i[0]));
    const fin = Math.max(...p.intervalos.map((i) => i[1]));
    const duracion = union(p.intervalos);
    // «Abierta»: llega hasta el final de la ventana pedida (margen de 1 h).
    const abierta = fin >= hasta - 3600;
    const aLaVez = fuentesALaVez(p.intervalos);
    let nivel = 1;
    if (aLaVez >= 3 || (aLaVez === 2 && abierta)) nivel = 3;
    else if (aLaVez === 2 || duracion >= 6 * 3600) nivel = 2;
    salida.push({
      iso2: p.iso2,
      iso3: p.iso3,
      nombre: p.nombre,
      nivel,
      fuentes: [...new Set(p.intervalos.map((i) => i[2]))].sort(),
      aLaVez,
      eventos: p.intervalos.length,
      inicio: inicio * 1000,
      duracion: duracion * 1000,
      abierta,
      url: ENLACES.iodaPais(p.iso2),
    });
  }
  return salida.sort((a, b) => b.nivel - a.nivel || b.duracion - a.duracion);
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
];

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
      actualizado: Number(p.poly_DateCurrent) || null,
      anillos: rings,
    });
  }
  return salida.sort((a, b) => b.acres - a.acres);
}
