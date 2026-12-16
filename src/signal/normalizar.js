/**
 * Normalización de los eventos de las cuatro fuentes de Signal (T24).
 *
 * Estas funciones estaban dentro de los `fetch` del motor, mezcladas con el
 * estado de los puntos de fuente y el DOM. Se sacan por un motivo concreto:
 * desde T24 los mismos eventos los descarga también un trabajo automático
 * cada media hora (`tools/fetch-events.mjs`), para que la página tenga una
 * lectura reciente aunque una fuente esté caída o bloquee la petición desde
 * el navegador.
 *
 * Si la conversión viviera en dos sitios, los dos divergirían: un cambio en
 * el formato de GDELT se arreglaría en el navegador y no en el trabajo, o al
 * revés, y Signal mostraría una cosa en vivo y otra de la copia. Así que la
 * conversión es una sola, pura, sin red ni DOM, y la usan los dos.
 *
 * `ahora` se pasa como parámetro en vez de leer el reloj: el trabajo calcula
 * «hace cuánto» en el momento de la descarga, y la página lo recalcula al
 * mostrarlo. Además hace que las pruebas sean deterministas.
 */

/**
 * Severidad de un terremoto: por impacto cuando USGS lo ha estimado.
 *
 * La magnitud sola no dice cuánto daño hace un terremoto: un M6 en una
 * fosa oceánica y un M6 bajo una ciudad tienen la misma magnitud y nada
 * que ver. USGS publica para los sismos relevantes su alerta PAGER
 * (verde, amarilla, naranja, roja), que estima víctimas y pérdidas
 * económicas a partir de la población expuesta.
 *
 *   PAGER roja / naranja / amarilla   CRITICAL / HIGH / MEDIUM
 *   PAGER verde                       la de la magnitud, como mucho MEDIUM:
 *                                     USGS ha mirado y no espera daños graves
 *   sin PAGER                         la de la magnitud, como antes
 *
 * La marca `tsunami` de USGS no cuenta: vale 1 en cualquier sismo grande en
 * zona oceánica, haya o no tsunami, y no es un aviso. Se enseña en la
 * ficha como «POSIBLE», con su ayuda, pero no sube la gravedad.
 */
import { formatearLugarUSGS, lugarUSGSEnFrase, traducirPais, traducirPaisFinal } from '../core/lugares.js';
import { SIN_DATO, contar, decimal, entero, fechaCorta, textoTsunami, AYUDA_TSUNAMI } from '../core/textos.js';
import { catSignalDeEvento } from './gdelt-geo.js';

const ORDEN_SEV = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const SEV_PAGER = { red: 'CRITICAL', orange: 'HIGH', yellow: 'MEDIUM' };
export function severidadSismo(mag, alerta) {
  const m = Number(mag) || 0;
  const porMagnitud = m >= 7 ? 'CRITICAL' : m >= 6 ? 'HIGH' : m >= 5 ? 'MEDIUM' : 'LOW';
  const a = String(alerta || '').toLowerCase();
  let sev = porMagnitud;
  if (SEV_PAGER[a]) sev = SEV_PAGER[a];
  else if (a === 'green' && ORDEN_SEV.indexOf(porMagnitud) > 1) sev = 'MEDIUM';
  return sev;
}

/** Terremotos de USGS (GeoJSON del resumen semanal de magnitud ≥ 4,5). */
export function normalizarUSGS(d, ahora = Date.now()) {
  return (d.features || []).slice(0, 30).map((f) => {
    const p = f.properties || {};
    const mag = p.mag || 0;
    const sev = severidadSismo(mag, p.alert);
    const coords = (f.geometry && f.geometry.coordinates) || [];
    const prof = coords[2] || 0;
    const lugar = formatearLugarUSGS(p.place);
    const estado = p.status === 'reviewed' ? 'revisado' : p.status === 'automatic' ? 'automático' : (p.status || 'sin dato');
    return {
      id: 'usgs_' + f.id,
      source: 'USGS',
      cat: 'seismic',
      /* Las coordenadas y la familia de amenaza no se pintan: sirven para
         saber si otra fuente está contando el MISMO suceso. Ver
         `fueraDuplicadosGeo()`. */
      lat: coords[1] != null ? Number(coords[1]) : null,
      lng: coords[0] != null ? Number(coords[0]) : null,
      familia: 'sismo',
      // «M4.9 · 28 km al SSO de Mendi, Papúa Nueva Guinea». El texto de
      // USGS se guarda aparte: la asignación de país compara en inglés.
      title: `M${decimal(mag, 1)} · ${lugar || 'Lugar sin dato'}`,
      location: lugar || SIN_DATO,
      lugarOriginal: p.place || '',
      time: new Date(p.time),
      severity: sev,
      url: p.url,
      detail: `Terremoto de magnitud ${decimal(mag, 1)} registrado ${lugarUSGSEnFrase(lugar)}. Profundidad: ${decimal(prof, 1)} km. Estado en USGS: ${estado}.`,
      impacts: {
        'MAGNITUD': decimal(mag, 1),
        'PROFUNDIDAD': Math.round(prof) + ' km',
        // Sin PAGER no es «verde»: es que USGS no ha estimado el impacto.
        'PAGER': ({ green: 'VERDE', yellow: 'AMARILLA', orange: 'NARANJA', red: 'ROJA' })[String(p.alert || '').toLowerCase()] || SIN_DATO,
        'TSUNAMI': textoTsunami(p.tsunami),
      },
      ayuda: { 'TSUNAMI': AYUDA_TSUNAMI },
      isNew: (ahora - new Date(p.time).getTime()) < 3600000,
    };
  });
}

const CAT_EONET = {
  Wildfires: 'climate', Volcanoes: 'seismic', 'Severe Storms': 'climate',
  Floods: 'climate', Drought: 'climate', 'Sea and Lake Ice': 'climate',
  Earthquakes: 'seismic', 'Dust and Haze': 'climate',
};

/** Qué fenómeno es, para poder comparar un evento de EONET con uno de GDACS. */
const FAMILIA_EONET = {
  Wildfires: 'incendio', Volcanoes: 'volcan', 'Severe Storms': 'tormenta',
  Floods: 'inundacion', Drought: 'sequia', Earthquakes: 'sismo',
};

/** Las categorías de EONET, en español. */
export const CATEGORIAS_EONET_ES = {
  Wildfires: 'Incendios forestales', Volcanoes: 'Volcanes', 'Severe Storms': 'Tormentas fuertes',
  Floods: 'Inundaciones', Drought: 'Sequía', 'Sea and Lake Ice': 'Hielo marino y lacustre',
  Earthquakes: 'Terremotos', 'Dust and Haze': 'Polvo y calima', Landslides: 'Deslizamientos de tierra',
  Manmade: 'Origen humano', Snow: 'Nieve', 'Temperature Extremes': 'Temperaturas extremas',
  'Water Color': 'Color del agua',
};

/**
 * Prefijos de tipo de los títulos de EONET, por categoría: una tabla
 * cerrada. Solo se traduce el tipo; el nombre propio se queda como está
 * («Tropical Cyclone Yani» → «Ciclón tropical Yani»). Los más largos van
 * primero para que «Tropical Cyclone» no se lea como «Cyclone».
 */
export const PREFIJOS_EONET = {
  'Severe Storms': [
    ['Extratropical Cyclone', 'Ciclón extratropical'], ['Tropical Cyclone', 'Ciclón tropical'],
    ['Tropical Storm', 'Tormenta tropical'], ['Tropical Depression', 'Depresión tropical'],
    ['Super Typhoon', 'Supertifón'], ['Typhoon', 'Tifón'], ['Hurricane', 'Huracán'],
    ['Cyclone', 'Ciclón'], ['Severe Storm', 'Tormenta fuerte'],
  ],
  Wildfires: [['Prescribed Fire', 'Quema prescrita'], ['Wildfire', 'Incendio forestal']],
  Volcanoes: [['Volcano', 'Volcán']],
  Floods: [['Flooding', 'Inundaciones'], ['Floods', 'Inundaciones'], ['Flood', 'Inundación']],
  'Sea and Lake Ice': [['Iceberg', 'Iceberg'], ['Sea Ice', 'Hielo marino'], ['Lake Ice', 'Hielo lacustre']],
  Drought: [['Drought', 'Sequía']],
  'Dust and Haze': [['Dust Storm', 'Tormenta de polvo'], ['Dust and Haze', 'Polvo y calima'], ['Haze', 'Calima']],
  Landslides: [['Landslide', 'Deslizamiento de tierra']],
  Earthquakes: [['Earthquake', 'Terremoto']],
  Snow: [['Snowstorm', 'Tormenta de nieve'], ['Snow', 'Nieve']],
};

/**
 * El título de EONET con el tipo en español. Los volcanes llevan el tipo
 * detrás del nombre («Etna Volcano, Italy» → «Volcán Etna, Italy»). Si el
 * título no empieza por un tipo de la tabla de su categoría, se deja el
 * original.
 */
export function tituloEONET(titulo, categoria) {
  const t = String(titulo || '');
  const tabla = PREFIJOS_EONET[categoria] || [];
  if (categoria === 'Volcanoes') {
    const v = /^(.+?)\s+Volcano\b(.*)$/.exec(t);
    if (v) return traducirPaisFinal(`Volcán ${v[1]}${v[2]}`);
  }
  for (const [en, es] of tabla) {
    if (t.slice(0, en.length).toLowerCase() !== en.toLowerCase()) continue;
    const resto = t.slice(en.length);
    if (resto && !/^[\s,:–-]/.test(resto)) continue; // «Floodplain» no es «Flood»
    return traducirPaisFinal(es + resto.replace(/^\s+in\s+/i, ' en '));
  }
  return t;
}

/** «En seguimiento desde hoy», «desde hace 1 día», «desde hace 5 días». */
export function textoSeguimiento(dias) {
  return dias < 1 ? 'En seguimiento desde hoy.' : `En seguimiento desde hace ${contar(dias, 'día')}.`;
}

/** Eventos naturales abiertos de NASA EONET. */
export function normalizarEONET(d, ahora = Date.now()) {
  return (d.events || []).map((ev) => {
    const titulo = ev.categories && ev.categories[0] && ev.categories[0].title;
    const cat = CAT_EONET[titulo] || 'climate';
    const geo = ev.geometry && ev.geometry[0];
    // El último punto de la geometría: la fecha del último dato de EONET.
    const ultimo = ev.geometry && ev.geometry.length ? ev.geometry[ev.geometry.length - 1] : null;
    const tUltimo = ultimo ? new Date(ultimo.date) : null;
    const days = geo ? Math.round((ahora - new Date(geo.date).getTime()) / 86400000) : 0;
    const coords = (geo && geo.coordinates) || [];
    const tipo = CATEGORIAS_EONET_ES[titulo] || titulo || '';
    return {
      id: 'nasa_' + ev.id,
      source: 'NASA EONET',
      cat,
      // Un punto; los polígonos de EONET traen anillos y no se usan aquí.
      lat: geo && geo.type === 'Point' && coords[1] != null ? Number(coords[1]) : null,
      lng: geo && geo.type === 'Point' && coords[0] != null ? Number(coords[0]) : null,
      familia: FAMILIA_EONET[titulo] || 'otro',
      title: tituloEONET(ev.title, titulo),
      // El original, en inglés, para asignar el país (paises.js).
      tituloOriginal: ev.title,
      location: tipo || 'Evento natural',
      time: geo ? new Date(geo.date) : new Date(ahora),
      // Último dato (CINE solo enseña lo reciente; `time` es el primero).
      actualizado: tUltimo && Number.isFinite(tUltimo.getTime()) ? tUltimo : null,
      severity: days < 2 ? 'HIGH' : 'MEDIUM',
      url: (ev.sources && ev.sources[0] && ev.sources[0].url) || '',
      detail: `Evento natural activo, de tipo «${tipo || SIN_DATO}». ${ev.description || 'NASA EONET lo sigue mientras esté abierto.'} ${textoSeguimiento(days)}`,
      impacts: { 'DURACIÓN': contar(days, 'día'), 'ESTADO': 'ACTIVO', 'FUENTE': 'NASA', 'TIPO': tipo ? tipo.toUpperCase() : SIN_DATO },
      isNew: days < 1,
    };
  });
}

const CAT_RELIEF = {
  'Conflict': 'conflict', 'Epidemic': 'health', 'Drought': 'climate',
  'Flood': 'climate', 'Earthquake': 'seismic',
  'Cyclone / Typhoon / Hurricane': 'climate', 'Famine': 'humanitarian',
};

/* Informes humanitarios de ReliefWeb (OCHA).

   Hoy no la llama nadie: ver FUENTES_PENDIENTES. Se conserva, y con su
   prueba, porque es exactamente lo que habra que volver a enchufar en cuanto
   haya un appname aprobado; borrarla obligaria a reescribirla de memoria. */
export function normalizarReliefWeb(d, ahora = Date.now()) {
  return (d.data || []).map((item, i) => {
    const f = item.fields || {};
    const dtype = (f.disaster_type && f.disaster_type[0] && f.disaster_type[0].name) || '';
    const cat = CAT_RELIEF[dtype] || 'humanitarian';
    const country = (f.country && f.country[0] && f.country[0].name) || 'Global';
    const creado = (f.date && f.date.created) || null;
    return {
      id: 'relief_' + item.id,
      source: 'ReliefWeb OCHA',
      cat,
      title: f.title || 'Alerta humanitaria',
      location: country,
      time: new Date(creado || ahora),
      severity: i < 3 ? 'HIGH' : 'MEDIUM',
      url: f.url_alias ? 'https://reliefweb.int' + f.url_alias : 'https://reliefweb.int',
      detail: `Informe humanitario publicado por OCHA ReliefWeb. País afectado: ${country}. Tipo de emergencia: ${dtype || 'humanitaria'}. Acceder al informe completo para datos operacionales.`,
      impacts: {
        'PAÍS': country.slice(0, 12),
        'TIPO': (dtype || 'HUMANIT.').slice(0, 10),
        'ESTADO': 'ACTIVO',
        'FUENTE': 'OCHA',
      },
      isNew: (ahora - new Date(creado || 0).getTime()) < 86400000,
    };
  });
}

/** Las tres consultas que se le hacen a GDELT, con su categoría y gravedad. */
export const CONSULTAS_GDELT = [
  // Artículos de prensa, sin actores ni lugar: no son la categoría
  // Conflicto del globo (categoriaPorActores). Van a PRENSA.
  { q: 'conflict+war+military', cat: 'prensa', sev: 'HIGH' },
  { q: 'sanctions+geopolitical+crisis', cat: 'geo', sev: 'MEDIUM' },
  { q: 'economic+recession+market+crash', cat: 'eco', sev: 'MEDIUM' },
];

export const urlGDELT = (q) =>
  `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=artlist&maxrecords=8&format=json&timespan=1d`;

/** Artículos de una consulta de GDELT. */
export function normalizarGDELT(d, indiceConsulta, ahora = Date.now()) {
  const { cat, sev } = CONSULTAS_GDELT[indiceConsulta];
  return (d.articles || []).map((art, i) => ({
    id: 'gdelt_' + indiceConsulta + '_' + i,
    source: 'GDELT',
    cat,
    title: art.title || 'Evento geopolítico detectado',
    location: art.sourcecountry || art.domain || 'Global',
    time: art.seendate
      ? new Date(art.seendate.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z'))
      : new Date(ahora),
    severity: i === 0 ? sev : 'MEDIUM',
    url: art.url || '',
    detail: `Evento detectado por sistema GDELT en tiempo real. Fuente: ${art.domain || 'múltiples medios'}. Tono analítico: ${art.tone ? parseFloat(art.tone).toFixed(2) : '—'}. Cobertura: ${art.sourcecountry || 'global'}.`,
    impacts: {
      'TONO': art.tone ? parseFloat(art.tone).toFixed(1) : '—',
      'FUENTE': (art.domain || '—').slice(0, 12),
      'PAÍS': (art.sourcecountry || 'GLOBAL').slice(0, 10),
      'GDELT': 'ACTIVO',
    },
    isNew: true,
  }));
}

/**
 * El lugar de un brote tal como lo escribe la OMS, tras el guion del
 * título: «Avian Influenza A(H5N1) - Cambodia», «MERS – Qatar», «Ebola
 * disease caused by Bundibugyo virus- Democratic Republic of the Congo».
 * Vacío si no hay o si no es un lugar («… Activities – 2026»).
 */
export function lugarOMSOriginal(titulo) {
  const partes = String(titulo || '').split(/\s*[–—]\s*|\s+-\s+|-\s+/);
  const t = partes.slice(1).join(' - ').trim();
  return /[A-Za-z]/.test(t) ? t : '';
}

const REGIONES_OMS = {
  african: 'África', americas: 'las Américas', 'eastern mediterranean': 'el Mediterráneo Oriental',
  european: 'Europa', 'south east asia': 'Asia Sudoriental', 'western pacific': 'el Pacífico Occidental',
};

/**
 * El lugar de un brote en español: «Camboya», «Varios países», «Región de
 * África de la OMS», o «Global» si el título no nombra ninguno.
 */
export function lugarOMS(titulo) {
  const t = lugarOMSOriginal(titulo);
  if (!t) return 'Global';
  if (/^multi[- ]?countr(y|ies)$/i.test(t)) return 'Varios países';
  const r = /^WHO\s+(.+?)\s+Region$/i.exec(t);
  const reg = r && REGIONES_OMS[r[1].toLowerCase().replace(/-/g, ' ')];
  if (reg) return `Región de ${reg} de la OMS`;
  return t.split(',').map((x) => traducirPais(x.trim())).join(', ');
}

/**
 * Brotes de la OMS (Disease Outbreak News).
 *
 * La categoría SALUD se quedó sin fuente cuando T1 borró los tres items de
 * la OMS escritos a mano -tenían marcas de tiempo sintéticas y pintaban su
 * punto en verde sin que hubiera ninguna petición detrás- y cuando ReliefWeb
 * cerró su API, que era la que alimentaba «Epidemic».
 *
 * Esta sí es la OMS de verdad: el mismo OData que usa su propia web, con el
 * título, la fecha de publicación real y el enlace al informe. Y responde
 * con `Access-Control-Allow-Origin: *`, así que la página puede consultarla
 * directamente; no hace falta pasar por el trabajo automático.
 */
export function normalizarWHO(d, ahora = Date.now()) {
  return (d.value || []).map((ev, i) => {
    const fecha = new Date(ev.PublicationDateAndTime || ev.PublicationDate || ahora);
    const dias = Math.max(0, Math.round((ahora - fecha.getTime()) / 86400000));
    // El resumen viene con HTML y con espacios finos; se limpia para la ficha.
    const resumen = String(ev.Summary || ev.Overview || '')
      .replace(/<[^>]+>/g, ' ')
      /* Las entidades HTML hay que decodificarlas, no solo quitar las
         etiquetas: el resumen de la OMS trae &nbsp; y &amp; literales y, sin
         esto, la ficha mostraba "WHO was informed&nbsp;of a cluster". */
      .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/[\u00a0\u202f\u2009]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      id: 'who_' + (ev.Id || ev.UrlName || i),
      source: 'OMS · Disease Outbreak News',
      cat: 'health',
      title: ev.Title || 'Brote notificado por la OMS',
      location: lugarOMS(ev.Title),
      lugarOriginal: lugarOMSOriginal(ev.Title),
      time: fecha,
      // Un brote notificado esta semana pesa más que uno de hace dos meses.
      severity: dias <= 7 ? 'HIGH' : dias <= 30 ? 'MEDIUM' : 'LOW',
      url: ev.UrlName
        ? 'https://www.who.int/emergencies/disease-outbreak-news/item/' + ev.UrlName
        : 'https://www.who.int/emergencies/disease-outbreak-news',
      detail: resumen || 'Informe de brote publicado por la OMS en Disease Outbreak News.',
      impacts: {
        'PUBLICADO': fechaCorta(fecha),
        'ANTIGÜEDAD': contar(dias, 'día'),
        'FUENTE': 'OMS',
        'TIPO': 'BROTE',
      },
      isNew: dias <= 2,
    };
  });
}

/* ── GDACS ────────────────────────────────────────────────────────────────

   El hueco que deja ReliefWeb. La categoría HUMANITARIA se quedó vacía
   cuando ReliefWeb retiró su API v1, y GDACS cubre lo mismo sin pedir
   permiso: es el sistema con el que la ONU y la Comisión Europea deciden si
   un desastre necesita ayuda internacional.

   Se consulta **solo desde el proceso de eventos**, nunca desde el
   navegador. No es por CORS: es que su API devuelve hasta cien eventos por
   nivel de alerta y hay que pedirla tres veces, una por nivel. Hacer eso en
   cada visita sería cargar al visitante con tres peticiones para quedarse
   con veinticinco eventos que cambian cada media hora.

   Atribución, que va en el feed y en la metodología: GDACS es un marco de
   cooperación entre Naciones Unidas (OCHA y UNOSAT) y la Comisión Europea
   (JRC y ECHO). Su página de términos no exige una fórmula de crédito ni
   declara una licencia concreta, pero sí advierte de algo que hay que
   trasladar: las alertas de terremoto, tsunami y ciclón son **automáticas,
   calculadas por algoritmos y sin revisión humana** antes de publicarse.
   <https://www.gdacs.org/About/termofuse.aspx> */

export const ATRIBUCION_GDACS = {
  nombre: 'GDACS',
  largo: 'Global Disaster Alert and Coordination System',
  quien: 'Naciones Unidas (OCHA, UNOSAT) y Comisión Europea (JRC, ECHO)',
  url: 'https://www.gdacs.org/',
  terminos: 'https://www.gdacs.org/About/termofuse.aspx',
  aviso: 'Alertas automáticas calculadas por algoritmos, sin revisión humana previa.',
};

/** Tipos de evento que se piden, y cómo se llaman en español. */
const TIPOS_GDACS = {
  EQ: { nombre: 'Terremoto', familia: 'sismo' },
  TC: { nombre: 'Ciclón tropical', familia: 'tormenta' },
  FL: { nombre: 'Inundación', familia: 'inundacion' },
  VO: { nombre: 'Volcán', familia: 'volcan' },
  DR: { nombre: 'Sequía', familia: 'sequia' },
  WF: { nombre: 'Incendio forestal', familia: 'incendio' },
};

/**
 * Cuántos eventos se cogen de cada nivel de alerta.
 *
 * GDACS devuelve 18 rojas, 68 naranjas y cien verdes (su tope). Meterlas
 * todas ahogaría el feed: las demás fuentes juntas dan unas sesenta señales.
 * Se cogen las más recientes de cada nivel, con el reparto puesto en la
 * gravedad, que es lo que hace útil a GDACS.
 */
export const LIMITES_GDACS = { Red: 10, Orange: 10, Green: 5 };

/** La URL de un nivel de alerta. `desde`/`hasta` en YYYY-MM-DD. */
export const urlGDACS = (nivel, desde, hasta) =>
  'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH'
  + `?fromDate=${desde || ''}&toDate=${hasta || ''}`
  + `&alertlevel=${encodeURIComponent(nivel)}`
  + `&eventlist=${Object.keys(TIPOS_GDACS).join(';')}`;

/**
 * Las fechas de GDACS vienen SIN zona horaria («2026-10-09T17:56:06»).
 *
 * `new Date()` interpreta eso como hora LOCAL, así que el mismo evento salía
 * con una hora distinta según dónde corriese el proceso, y cerca de medianoche
 * con un día distinto. Su RSS publica los mismos instantes en GMT, así que son
 * UTC y se marcan como tal.
 */
function fechaGDACS(valor, porDefecto) {
  const t = String(valor || '').trim();
  if (!t) return new Date(porDefecto);
  const conZona = /(Z|[+-]\d{2}:?\d{2})$/i.test(t) ? t : t + 'Z';
  const d = new Date(conZona);
  return isNaN(d) ? new Date(porDefecto) : d;
}

const SEVERIDAD_GDACS = { Red: 'CRITICAL', Orange: 'HIGH', Green: 'LOW' };

/**
 * La descripción de un evento de GDACS, en español y a partir de sus
 * campos: tipo y nombre, países, la medida que da GDACS según su unidad
 * (magnitud y profundidad, viento máximo, superficie), la alerta y las
 * fechas. No se usa el texto de la fuente, que viene en inglés.
 *
 * @param {{tipo:string, nombre?:string, paises:string, nivel:string,
 *   severidad?:{severity?:number, severityunit?:string, severitytext?:string},
 *   desde?:Date, hasta?:Date}} e
 */
export function descripcionGDACS({ tipo, nombre, paises, nivel, severidad, desde, hasta }) {
  const sv = severidad || {};
  const unidad = String(sv.severityunit || '').toLowerCase();
  const valor = Number(sv.severity);
  const texto = String(sv.severitytext || '');
  const frases = [];
  const mag = /Magnitude\s+([\d.]+)\s*M/i.exec(texto);
  const magnitud = unidad === 'm' && Number.isFinite(valor) && valor > 0 ? valor : mag ? Number(mag[1]) : null;
  let cabeza = tipo + (nombre ? ' ' + nombre : '');
  if (magnitud) cabeza += ` de magnitud ${decimal(magnitud, 1)}`;
  frases.push(cabeza + (paises && paises !== SIN_DATO ? ` en ${paises}` : '') + '.');
  const prof = /Depth:\s*([\d.]+)\s*km/i.exec(texto);
  if (prof) frases.push(`Profundidad: ${entero(Number(prof[1]))} km.`);
  if (Number.isFinite(valor) && valor > 0) {
    if (unidad === 'km/h') frases.push(`Viento máximo: ${entero(valor)} km/h.`);
    else if (unidad === 'km2') frases.push(`Superficie afectada: ${entero(valor)} km².`);
    else if (unidad === 'ha') frases.push(`Superficie quemada: ${entero(valor)} ha.`);
  }
  frases.push(`Alerta ${String(ALERTA_ES[nivel] || nivel).toLowerCase()} de GDACS.`);
  const d = desde && Number.isFinite(desde.getTime()) ? fechaCorta(desde) : null;
  const h = hasta && Number.isFinite(hasta.getTime()) ? fechaCorta(hasta) : null;
  if (d && h && d !== h) frases.push(`Del ${d} al ${h}.`);
  else if (d) frases.push(`Fecha: ${d}.`);
  frases.push('Alerta automática, sin revisión humana previa.');
  return frases.join(' ');
}
const ALERTA_ES = { Red: 'ROJA', Orange: 'NARANJA', Green: 'VERDE' };

/**
 * Convierte la respuesta de un nivel de alerta de GDACS.
 *
 * @param {object} d        el GeoJSON de la API
 * @param {number} ahora    para marcar lo que es reciente
 * @param {number} limite   cuántos conservar, los más recientes
 */
export function normalizarGDACS(d, ahora = Date.now(), limite = 25) {
  const rasgos = (d && d.features) || [];
  return rasgos
    .map((f) => {
      const p = (f && f.properties) || {};
      const tipo = TIPOS_GDACS[p.eventtype] || { nombre: 'Desastre', familia: 'otro' };
      const nivel = String(p.alertlevel || 'Green');
      const coords = (f.geometry && f.geometry.coordinates) || [];
      /* La fecha real del evento, no la de publicación: una sequía en curso
         empezó cuando empezó, y fecharla hoy la haría parecer una noticia. */
      const cuando = fechaGDACS(p.fromdate || p.datemodified, ahora);
      const sev = (p.severitydata && p.severitydata.severitytext) || '';

      const originales = String(p.country || (p.affectedcountries || []).map((c) => c.countryname).join(', ') || '')
        .split(',').map((x) => x.trim()).filter(Boolean);
      // En español para la ficha; el original, para asignar el país (paises.js).
      const paises = originales.map(traducirPais);
      const pais = paises.length ? paises.join(', ') : SIN_DATO;
      /* Una sequía afecta a treinta países y su lista entera no cabe en un
         título. Se nombra el primero y se dice cuántos más. */
      const paisCorto = !paises.length ? SIN_DATO
        : paises.length === 1 ? paises[0]
          : `${paises[0]} y ${paises.length - 1} más`;
      /* El título tiene que distinguir un evento de otro: dos volcanes
         filipinos el mismo día salían los dos como «Volcán — Philippines» y
         la deduplicación por título del feed se comía el segundo. GDACS da
         el nombre propio cuando lo hay (Kanlaon, Taal, CHAMPI-26) y, para
         los terremotos, la magnitud. */
      const mag = /Magnitude\s+([\d.]+)\s*M/i.exec(sev);
      const distintivo = p.eventname ? ` ${p.eventname}`
        : (mag && Number(mag[1]) > 0 ? ` M${decimal(mag[1], 1)}` : '');
      const enlace = (p.url && p.url.report)
        || `https://www.gdacs.org/report.aspx?eventtype=${p.eventtype}&eventid=${p.eventid}`;
      return {
        id: 'gdacs_' + p.eventtype + '_' + p.eventid + '_' + (p.episodeid || 0),
        source: 'GDACS',
        // Va a HUMANITARIA porque lo que mide GDACS no es el fenómeno sino
        // si hace falta ayuda internacional: su alerta es de impacto.
        cat: 'humanitarian',
        title: `${tipo.nombre}${distintivo} — ${paisCorto}`,
        location: pais,
        lugarOriginal: originales.join(', '),
        time: cuando,
        // Última actualización del episodio (CINE): `time` es su inicio.
        // Sin fecha válida, null (no «ahora»: lo haría parecer reciente).
        actualizado: p.datemodified && !isNaN(fechaGDACS(p.datemodified, NaN)) ? fechaGDACS(p.datemodified, NaN) : null,
        severity: SEVERIDAD_GDACS[nivel] || 'LOW',
        url: enlace,
        lat: coords[1] != null ? Number(coords[1]) : null,
        lng: coords[0] != null ? Number(coords[0]) : null,
        familia: tipo.familia,
        alerta: nivel,
        detail: descripcionGDACS({
          tipo: tipo.nombre,
          nombre: p.eventname || '',
          paises: paisCorto,
          nivel,
          severidad: p.severitydata,
          desde: cuando,
          hasta: p.todate ? fechaGDACS(p.todate, ahora) : null,
        }),
        impacts: {
          'ALERTA': ALERTA_ES[nivel] || nivel,
          'TIPO': tipo.nombre.toUpperCase(),
          'PAÍS': paisCorto.length > 18 ? paisCorto.slice(0, 17) + '…' : paisCorto,
          'FUENTE': 'GDACS',
        },
        isNew: (ahora - cuando.getTime()) < 86400000,
      };
    })
    .sort((a, b) => b.time - a.time)
    .slice(0, limite);
}

/**
 * Desde cuándo tiene cada evento de GDACS su nivel de alerta actual
 * (`alertaDesde`, ISO), comparando con la copia publicada anterior: CINE
 * solo enseña una sequía si su alerta ha cambiado hace poco. El mismo
 * evento es el mismo tipo e id de GDACS, aunque cambie el episodio.
 *   - alerta distinta de la anterior: cambió ahora;
 *   - la misma: se conserva la fecha anterior (null si no se sabía);
 *   - evento nuevo en la lista: su inicio (`time`).
 * @param {object[]} eventos  los de esta descarga (se modifican)
 * @param {object[]} previos  los de la copia publicada (o [])
 */
export function fecharCambiosAlerta(eventos, previos, ahora = Date.now()) {
  const clave = (e) => String(e.id || '').replace(/_\d+$/, '');
  const antes = new Map();
  for (const e of previos || []) if (e && e.fuente === 'gdacs') antes.set(clave(e), e);
  for (const e of eventos) {
    if (e.fuente !== 'gdacs') continue;
    const p = antes.get(clave(e));
    if (!p) e.alertaDesde = new Date(e.time).toISOString();
    else if (p.alerta !== e.alerta) e.alertaDesde = new Date(ahora).toISOString();
    else e.alertaDesde = p.alertaDesde || null;
  }
  return eventos;
}

/* ── Duplicados entre fuentes ──────────────────────────────────────────── */

/** Distancia en kilómetros entre dos puntos (fórmula del haversine). */
function kmEntre(aLat, aLng, bLat, bLng) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Margen para considerar que dos fuentes hablan del mismo suceso. */
export const MARGEN_DUPLICADO = { km: 150, horas: 24 };

/**
 * Quita de `nuevos` los que ya cuenta otra fuente.
 *
 * El mismo terremoto llega por USGS y por GDACS, y la misma erupción por
 * EONET y por GDACS, con títulos distintos: la deduplicación por título que
 * hace el feed no los ve. Aquí se comparan por **dónde y cuándo**, que es lo
 * que de verdad los identifica, exigiendo además que sean el mismo tipo de
 * fenómeno para no fundir un terremoto con un incendio cercano del mismo día.
 *
 * Se conserva el de la otra fuente y se descarta el nuevo: USGS da la
 * magnitud y la profundidad medidas, y GDACS una estimación de impacto
 * calculada a partir de ellas.
 *
 * @param {object[]} nuevos   candidatos (GDACS)
 * @param {object[]} previos  lo que ya hay (USGS, EONET…)
 * @returns {{conservados: object[], duplicados: object[]}}
 */
export function fueraDuplicadosGeo(nuevos, previos, margen = MARGEN_DUPLICADO) {
  const conGeo = (previos || []).filter((e) => e && e.lat != null && e.lng != null);
  const ms = margen.horas * 3600000;
  const conservados = [];
  const duplicados = [];
  for (const ev of nuevos || []) {
    if (ev.lat == null || ev.lng == null) { conservados.push(ev); continue; }
    const gemelo = conGeo.find((o) =>
      o.familia === ev.familia
      && Math.abs(new Date(o.time).getTime() - new Date(ev.time).getTime()) <= ms
      && kmEntre(o.lat, o.lng, ev.lat, ev.lng) <= margen.km);
    if (gemelo) duplicados.push({ ...ev, duplicadoDe: gemelo.id });
    else conservados.push(ev);
  }
  return { conservados, duplicados };
}

/** URLs de las fuentes, en un solo sitio para que el trabajo y la página coincidan. */
/* ── NOAA SWPC · clima espacial ───────────────────────────────────────

   Las escalas de la NOAA para el tiempo espacial, que publica el Space
   Weather Prediction Center sin clave:
     G  tormenta geomagnética (redes eléctricas, satélites, GPS)
     S  tormenta de radiación solar (satélites, vuelos polares)
     R  apagón de radio (comunicaciones HF, navegación)
   Cada una va de 0 a 5. Se convierte en evento solo lo que está activo
   ahora (nivel 1 o más). Es global: no tiene país ni coordenadas. */
export const ESCALAS_SWPC = {
  G: { nombre: 'Tormenta geomagnética', efecto: 'redes eléctricas, satélites y GPS' },
  S: { nombre: 'Tormenta de radiación solar', efecto: 'satélites y vuelos polares' },
  R: { nombre: 'Apagón de radio', efecto: 'comunicaciones de alta frecuencia y navegación' },
};
const NIVEL_SWPC = ['', 'menor', 'moderada', 'fuerte', 'severa', 'extrema'];

export function normalizarSWPC(d, ahora = Date.now()) {
  const actual = d && (d['0'] || d[0]);
  if (!actual) return [];
  const fecha = actual.DateStamp && actual.TimeStamp
    ? new Date(`${actual.DateStamp}T${actual.TimeStamp}Z`)
    : new Date(ahora);
  const out = [];
  for (const [clave, meta] of Object.entries(ESCALAS_SWPC)) {
    const nivel = Number(actual[clave] && actual[clave].Scale) || 0;
    if (nivel < 1) continue;
    out.push({
      id: `swpc_${clave}${nivel}_${actual.DateStamp || ''}`,
      source: 'NOAA SWPC',
      cat: 'tech',
      familia: 'espacial',
      title: `${meta.nombre} ${clave}${nivel} (${NIVEL_SWPC[nivel] || ''})`,
      location: 'Global',
      time: isNaN(fecha.getTime()) ? new Date(ahora) : fecha,
      severity: nivel >= 4 ? 'CRITICAL' : nivel === 3 ? 'HIGH' : nivel === 2 ? 'MEDIUM' : 'LOW',
      url: 'https://www.swpc.noaa.gov/noaa-scales-explanation',
      detail: `Escala NOAA ${clave}${nivel} activa. Afecta sobre todo a ${meta.efecto}.`,
      impacts: { 'ESCALA': `${clave}${nivel}`, 'NIVEL': (NIVEL_SWPC[nivel] || '').toUpperCase(), 'ALCANCE': 'GLOBAL', 'FUENTE': 'NOAA' },
      isNew: true,
    });
  }
  return out;
}

export const URLS = {
  usgs: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
  swpc: 'https://services.swpc.noaa.gov/products/noaa-scales.json',
  eonet: 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=25&days=14',
  /* OData de la propia web de la OMS. Se piden los campos que se usan y los
     20 más recientes; sin `$select` la respuesta pasa de 270 KB. */
  who: 'https://www.who.int/api/news/diseaseoutbreaknews'
     + '?%24orderby=PublicationDateAndTime%20desc&%24top=20'
     + '&%24select=Id,Title,PublicationDateAndTime,UrlName,Summary&%24format=json',
  /* ReliefWeb no tiene URL aqui a proposito.

     La v1 devuelve 410 Gone y la v2 responde 403 a cualquier appname que
     ReliefWeb no haya aprobado. Mientras no haya uno aprobado no se le llama
     ni desde la pagina ni desde el trabajo automatico, y no tenerla escrita
     es la forma mas simple de que no se cuele otra vez. Cuando se consiga el
     appname, se añade aqui y se vuelve a enchufar en las dos partes. */
};

/**
 * Las señales guardadas en data/events.json vuelven con `time` como texto.
 * Esto las devuelve a la forma que espera la interfaz, marcadas como lectura
 * del servidor para que la página pueda decir de cuándo son.
 */
export function rehidratar(evento, momento) {
  return Object.assign({}, evento, {
    // Los events.json anteriores rotulaban Conflicto todo GDELT.
    cat: catSignalDeEvento(evento) || evento.cat,
    time: new Date(evento.time),
    isNew: false,
    stale: true,
    fetchedAt: momento ? new Date(momento) : null,
  });
}

/**
 * Fuentes que no están caídas, sino cerradas a la espera de un permiso.
 *
 * La diferencia importa para lo que se le dice al visitante: «sin conexión»
 * invita a volver a intentarlo, y aquí no hay nada que intentar hasta que
 * alguien pida el permiso.
 *
 * ReliefWeb apareció al montar el trabajo automático: su API v1, que es la
 * que esta página consultaba, devuelve 410 Gone con el mensaje «The API
 * version 'v1' has been decommissioned», y la v2 contesta 403 a cualquier
 * `appname` que no haya aprobado ReliefWeb previamente.
 *
 * No se le llama desde ningún sitio. Esta tabla existe para que la interfaz
 * pueda decir por qué, y para que el trabajo automático la salte sin tener
 * que repetir el motivo.
 */
export const FUENTES_PENDIENTES = {
  relief: {
    motivo: 'ReliefWeb retiró la API v1 (410 Gone) y la v2 exige un «appname» aprobado por ellos.',
    comoArreglarlo: 'Solicitar un appname en https://apidoc.reliefweb.int/, añadir URLS.reliefweb y volver a enchufarla en el motor y en tools/fetch-events.mjs.',
  },
};
