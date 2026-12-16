/**
 * Nombres de lugar en español, para GDELT y USGS.
 *
 * Las fuentes dan los lugares en inglés y con repeticiones:
 *   GDELT  «Manchester, Manchester, United Kingdom»
 *   USGS   «28 km SSW of Mendi, Papua New Guinea»
 * y aquí se convierten en
 *   «Mánchester, Reino Unido»
 *   «28 km al SSO de Mendi, Papúa Nueva Guinea»
 *
 * El país se traduce con Intl.DisplayNames, que trae el navegador y Node:
 * no hace falta una tabla propia de 250 países. Las ciudades solo se
 * traducen cuando tienen un nombre español asentado (exónimo); el resto se
 * deja como lo da la fuente, que es lo correcto («Rotherham», «Mendi»).
 *
 * Módulo puro: lo usan tools/fetch-events.mjs, Signal y el globo.
 */

/* ── Países ─────────────────────────────────────────────────────────── */

let _es = null;
let _en = null;
let _inverso = null;

function displayNames(lang) {
  try { return new Intl.DisplayNames([lang], { type: 'region' }); } catch (_e) { return null; }
}

/** Clave de comparación: sin tildes, minúsculas, solo letras y cifras. */
function clave(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Nombres ingleses de las fuentes que Intl escribe de otra forma. */
const ALIAS_EN = {
  'turkey': 'TR', 'turkiye': 'TR', 'burma': 'MM', 'myanmar': 'MM',
  'democratic republic of the congo': 'CD', 'democratic republic of congo': 'CD', 'congo kinshasa': 'CD',
  'republic of the congo': 'CG', 'republic of congo': 'CG', 'congo brazzaville': 'CG', 'congo': 'CG',
  'ivory coast': 'CI', 'cote d ivoire': 'CI', 'czech republic': 'CZ', 'czechia': 'CZ',
  'east timor': 'TL', 'timor leste': 'TL', 'swaziland': 'SZ', 'eswatini': 'SZ',
  'macedonia': 'MK', 'north macedonia': 'MK', 'palestine': 'PS', 'west bank': 'PS', 'gaza strip': 'PS',
  'gaza': 'PS', 'occupied palestinian territory': 'PS', 'russian federation': 'RU',
  'south korea': 'KR', 'north korea': 'KP', 'republic of korea': 'KR', 'viet nam': 'VN', 'vietnam': 'VN',
  'syrian arab republic': 'SY', 'laos': 'LA', 'cape verde': 'CV', 'cabo verde': 'CV',
  'bahamas': 'BS', 'the bahamas': 'BS', 'gambia': 'GM', 'the gambia': 'GM', 'micronesia': 'FM',
  'usa': 'US', 'united states of america': 'US', 'uk': 'GB', 'great britain': 'GB',
  'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'northern ireland': 'GB',
  'fiji islands': 'FJ', 'kosovo': 'XK', 'hong kong': 'HK', 'macau': 'MO', 'macao': 'MO',
  'vatican city': 'VA', 'holy see': 'VA', 'brunei': 'BN', 'iran': 'IR', 'bolivia': 'BO',
  'venezuela': 'VE', 'tanzania': 'TZ', 'moldova': 'MD',
};

/** Nombre inglés de país → ISO2, o null. */
export function iso2DeNombreIngles(nombre) {
  const k = clave(nombre);
  if (!k) return null;
  if (ALIAS_EN[k]) return ALIAS_EN[k];
  if (!_inverso) {
    _inverso = new Map();
    _en = _en || displayNames('en');
    if (_en) {
      const A = 65;
      for (let i = 0; i < 26; i++) {
        for (let j = 0; j < 26; j++) {
          const cod = String.fromCharCode(A + i, A + j);
          let n = '';
          try { n = _en.of(cod) || ''; } catch (_e) { n = ''; }
          if (n && n !== cod && !_inverso.has(clave(n))) _inverso.set(clave(n), cod);
        }
      }
    }
  }
  return _inverso.get(k) || null;
}

/** Nombres españoles que Intl da en forma larga o con abreviatura. */
const PAIS_ES = {
  US: 'Estados Unidos', GB: 'Reino Unido', PS: 'Palestina', CD: 'RD del Congo', CG: 'Congo',
  KR: 'Corea del Sur', KP: 'Corea del Norte', MM: 'Myanmar', XK: 'Kosovo',
};

/** ISO2 → nombre del país en español, o null. */
export function nombrePaisES(iso2) {
  const c = String(iso2 || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return null;
  if (PAIS_ES[c]) return PAIS_ES[c];
  _es = _es || displayNames('es');
  if (!_es) return null;
  try {
    const n = _es.of(c);
    return n && n !== c ? n : null;
  } catch (_e) { return null; }
}

/** Un nombre de país en inglés, traducido; si no se reconoce, tal cual. */
export function traducirPais(nombre) {
  const iso2 = iso2DeNombreIngles(nombre);
  return (iso2 && nombrePaisES(iso2)) || nombre;
}

/* ── Ciudades y regiones ────────────────────────────────────────────── */

/** Exónimos: solo ciudades con nombre español asentado. */
export const EXONIMOS = {
  'manchester': 'Mánchester', 'london': 'Londres', 'edinburgh': 'Edimburgo', 'new york': 'Nueva York',
  'new york city': 'Nueva York', 'philadelphia': 'Filadelfia', 'new orleans': 'Nueva Orleans',
  'washington': 'Washington', 'moscow': 'Moscú', 'saint petersburg': 'San Petersburgo',
  'st petersburg': 'San Petersburgo', 'kyiv': 'Kiev', 'kiev': 'Kiev', 'kharkiv': 'Járkov',
  'odesa': 'Odesa', 'odessa': 'Odesa', 'lviv': 'Leópolis', 'dnipro': 'Dnipró', 'zaporizhzhia': 'Zaporiyia',
  'beijing': 'Pekín', 'shanghai': 'Shanghái', 'tokyo': 'Tokio', 'seoul': 'Seúl', 'taipei': 'Taipéi',
  'jakarta': 'Yakarta', 'new delhi': 'Nueva Delhi', 'delhi': 'Delhi', 'mumbai': 'Bombay',
  'jerusalem': 'Jerusalén', 'gaza city': 'Ciudad de Gaza', 'gaza': 'Gaza', 'west bank': 'Cisjordania',
  'tel aviv': 'Tel Aviv', 'cairo': 'El Cairo', 'tehran': 'Teherán', 'damascus': 'Damasco',
  'baghdad': 'Bagdad', 'riyadh': 'Riad', 'mecca': 'La Meca', 'sanaa': 'Saná', 'aden': 'Adén',
  'khartoum': 'Jartum', 'mogadishu': 'Mogadiscio', 'tripoli': 'Trípoli', 'tunis': 'Túnez',
  'algiers': 'Argel', 'addis ababa': 'Adís Abeba', 'cape town': 'Ciudad del Cabo',
  'johannesburg': 'Johannesburgo', 'port au prince': 'Puerto Príncipe', 'mexico city': 'Ciudad de México',
  'havana': 'La Habana', 'paris': 'París', 'berlin': 'Berlín', 'munich': 'Múnich', 'rome': 'Roma',
  'milan': 'Milán', 'naples': 'Nápoles', 'turin': 'Turín', 'florence': 'Florencia', 'venice': 'Venecia',
  'brussels': 'Bruselas', 'geneva': 'Ginebra', 'vienna': 'Viena', 'warsaw': 'Varsovia',
  'prague': 'Praga', 'athens': 'Atenas', 'istanbul': 'Estambul', 'lisbon': 'Lisboa',
  'copenhagen': 'Copenhague', 'stockholm': 'Estocolmo', 'belgrade': 'Belgrado', 'bucharest': 'Bucarest',
  'the hague': 'La Haya', 'cologne': 'Colonia', 'hamburg': 'Hamburgo', 'marseille': 'Marsella',
  'kabul': 'Kabul', 'karachi': 'Karachi', 'beirut': 'Beirut', 'amman': 'Amán', 'kuwait city': 'Kuwait',
  'singapore': 'Singapur', 'kuala lumpur': 'Kuala Lumpur', 'bangkok': 'Bangkok', 'manila': 'Manila',
  'hanoi': 'Hanói', 'pyongyang': 'Pionyang', 'kinshasa': 'Kinsasa', 'goma': 'Goma',
};

/** Estados de EEUU con nombre distinto en español. */
export const ESTADOS_ES = {
  'pennsylvania': 'Pensilvania', 'new mexico': 'Nuevo México', 'north carolina': 'Carolina del Norte',
  'south carolina': 'Carolina del Sur', 'north dakota': 'Dakota del Norte', 'south dakota': 'Dakota del Sur',
  'west virginia': 'Virginia Occidental', 'hawaii': 'Hawái', 'new jersey': 'Nueva Jersey',
  'new hampshire': 'Nuevo Hampshire', 'louisiana': 'Luisiana', 'missouri': 'Misuri',
  'mississippi': 'Misisipi', 'michigan': 'Míchigan', 'oregon': 'Oregón', 'new york': 'Nueva York',
  'district of columbia': 'Distrito de Columbia',
};

/**
 * GDELT pone en mayúscula la letra que sigue a una no ASCII: «NariñO»,
 * «MéXico». Se corrige sin tocar las mayúsculas legítimas de cada palabra.
 */
export function corregirMayusculas(s) {
  // Solo tras una minúscula no ASCII (ñ, é…): «ÉMILE» o «McDonald» no se tocan.
  return String(s || '').replace(/([^\x00-\x7F])([A-Z])/g, (m, a, b) => (
    a !== a.toUpperCase() && a === a.toLowerCase() ? a + b.toLowerCase() : m));
}

function parte(s, tabla) {
  const t = corregirMayusculas(String(s || '').trim());
  return (tabla && tabla[clave(t)]) || t;
}

/**
 * Lugar de GDELT en español, sin repeticiones.
 *
 * ActionGeo_Type: 1 país · 2 estado de EEUU · 3 ciudad de EEUU ·
 * 4 ciudad del mundo · 5 región del mundo. En las ciudades del mundo se
 * omite la región administrativa («Kharkivs'ka Oblast'»): «Járkov, Ucrania».
 */
export function formatearLugarGdelt(nombre, tipo) {
  const partes = String(nombre || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (!partes.length) return '';
  const pais = traducirPais(corregirMayusculas(partes[partes.length - 1]));
  if (partes.length === 1) return pais;
  const t = Number(tipo);
  let resto;
  if (t === 2) resto = [parte(partes[0], ESTADOS_ES)];
  else if (t === 3) resto = [parte(partes[0], EXONIMOS), partes.length > 2 ? parte(partes[1], ESTADOS_ES) : null];
  else if (t === 5) resto = [parte(partes[0], EXONIMOS)];
  else resto = [parte(partes[0], EXONIMOS)];
  const salida = [];
  for (const p of [...resto, pais]) {
    if (!p) continue;
    if (salida.some((q) => clave(q) === clave(p))) continue; // «Rotherham, Rotherham»
    salida.push(p);
  }
  return salida.join(', ');
}

/**
 * El lugar de USGS dentro de una frase: «a 28 km al SSO de Mendi…»,
 * «en la región de Fiyi», «en Mendi…».
 */
export function lugarUSGSEnFrase(lugar) {
  const s = String(lugar || '').trim();
  if (!s) return 'en un lugar sin dato';
  if (/^\d/.test(s)) return 'a ' + s;
  if (/^Región de /.test(s)) return 'en la r' + s.slice(1);
  return 'en ' + s;
}

/* ── USGS ───────────────────────────────────────────────────────────── */

/** Rumbos de la rosa de 16 puntos, en español (W → O). */
export const RUMBOS = {
  N: 'N', NNE: 'NNE', NE: 'NE', ENE: 'ENE', E: 'E', ESE: 'ESE', SE: 'SE', SSE: 'SSE',
  S: 'S', SSW: 'SSO', SW: 'SO', WSW: 'OSO', W: 'O', WNW: 'ONO', NW: 'NO', NNW: 'NNO',
};

/**
 * «28 km SSW of Mendi, Papua New Guinea» → «28 km al SSO de Mendi,
 * Papúa Nueva Guinea». Lo que no sigue ese patrón («Mariana Islands
 * region») conserva el texto y solo se traduce el país final si lo hay;
 * «Fiji region» → «Región de Fiyi».
 */
export function formatearLugarUSGS(place) {
  const s = String(place || '').trim();
  if (!s) return '';
  const m = /^(\d+(?:\.\d+)?)\s*km\s+([NSEW]{1,3})\s+of\s+(.+)$/i.exec(s);
  let cabeza = s;
  let sitio = s;
  if (m && RUMBOS[m[2].toUpperCase()]) {
    cabeza = `${m[1].replace('.', ',')} km al ${RUMBOS[m[2].toUpperCase()]} de `;
    sitio = m[3];
  } else {
    cabeza = '';
  }
  const partes = sitio.split(',').map((p) => p.trim());
  if (partes.length > 1) partes[partes.length - 1] = traducirPais(partes[partes.length - 1]);
  else if (!cabeza) {
    const r = /^(.+?)\s+region$/i.exec(partes[0]);
    const iso2 = r && iso2DeNombreIngles(r[1]);
    if (iso2) partes[0] = 'Región de ' + nombrePaisES(iso2);
    else partes[0] = traducirPais(partes[0]);
  }
  return cabeza + partes.join(', ');
}
