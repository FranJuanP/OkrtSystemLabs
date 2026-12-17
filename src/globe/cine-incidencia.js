/**
 * AETHER Globe · panel de incidencia del modo CINE, sin three.js ni DOM.
 *
 *   incidencia(parada, ctx)  el contenido: cabecera, 6–9 líneas «CLAVE ···
 *                            valor» y una frase de resumen, con plantillas
 *                            en español por tipo de suceso y SOLO con datos
 *                            de la fuente (nada inventado, sin IA). Un campo
 *                            sin dato no sale: no hay líneas «Sin dato».
 *   colocar(...)             dónde va el panel: junto al marcador, del lado
 *                            con más sitio, dentro de la zona segura entre
 *                            franjas, sin tapar el marcador ni el rótulo, y
 *                            la línea guía con codo del marcador al panel.
 *   ritmoEscritura(n)        ms por carácter: 25, con todo el texto en 2,5 s
 *                            como mucho.
 *   crearSecuencia(...)      el contrato con la cámara: «cine:despegue»
 *                            pliega; «cine:llegada» abre 0,8 s después.
 *
 * Lo prueba tests/unit/cine-incidencia.test.mjs con JSON publicados reales.
 */
import { antiguedad, esViejo } from './cine-actualidad.js';
import { formatearLugarUSGS } from '../core/lugares.js';

export const RETRASO_APERTURA_MS = 800;
export const MS_POR_CARACTER = 25;
export const ESCRITURA_MAX_MS = 2500;

/** Las mismas palabras que el rótulo y la leyenda. */
const GRAVEDAD = { CRITICAL: 'CRÍTICO', HIGH: 'ALTO', MEDIUM: 'MEDIO', LOW: 'BAJO' };
/** Una lectura más vieja que esto no está al día: aviso en ámbar en el pie. */
export const LECTURA_VIEJA_MS = 6 * 3600 * 1000;
const CATEGORIA = {
  conflicto: 'CONFLICTO', seguridad: 'SEGURIDAD', sinatribuir: 'VIOLENCIA SIN ATRIBUIR', incendio: 'INCENDIO',
  natural: 'FENÓMENO NATURAL', sismo: 'SISMO', ciber: 'CIBER', pais: 'PAÍS CRÍTICO',
};

// ── Formato ────────────────────────────────────────────────────────────
const vacio = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v))
  || /^(sin dato|—|-|n\/d|undefined|null|nan)$/i.test(String(v).trim());
/** Número en español (coma decimal, punto de miles). */
export function num(n, dec = 0) {
  const x = Number(n);
  if (!Number.isFinite(x)) return '';
  return x.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: Math.abs(x) >= 10000 ? true : 'min2' });
}
/** «1 fuente», «3 fuentes». */
export function plural(n, uno, varios) {
  const x = Number(n);
  return `${num(x)} ${x === 1 ? uno : varios}`;
}
const fechaUTC = (t) => {
  const d = new Date(typeof t === 'number' ? t : String(t));
  if (!Number.isFinite(d.getTime())) return '';
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} · ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
};
const dominio = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_e) { return ''; } };
/** «6 d 4 h», «3 h 20 min», «45 min». */
export function duracion(ms) {
  const m = Math.round(Number(ms) / 60000);
  if (!Number.isFinite(m) || m <= 0) return '';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (d) return `${d} d${h ? ' ' + h + ' h' : ''}`;
  if (h) return `${h} h${mi ? ' ' + mi + ' min' : ''}`;
  return `${mi} min`;
}
const limpiar = (lineas) => lineas.filter(([k, v]) => k && !vacio(v)).map(([k, v]) => [k, String(v)]).slice(0, 9);

// ── Plantillas por tipo ────────────────────────────────────────────────

function gdelt(ev) {
  const im = ev.impacts || {};
  const tipo = String(im.TIPO || '');
  const m = /^(.*?)\s*\(CAMEO\s+(\d+)\)\s*$/.exec(tipo);
  const desc = m ? m[1] : tipo;
  const fuentes = Number(im.FUENTES), art = Number(im['ARTÍCULOS']);
  const lineas = limpiar([
    ['CAMEO', m ? `${m[2]} · ${desc}` : desc],
    ['FUENTES', Number.isFinite(fuentes) ? num(fuentes) : ''],
    ['ARTÍCULOS', Number.isFinite(art) ? num(art) : ''],
    ['GOLDSTEIN (TEÓRICA)', im['Escala Goldstein (teórica)']],
    ['TONO MEDIO', im.TONO],
    ['PRECISIÓN', ev.ubicacionAproximada === true ? 'solo país: situado en la capital' : ev.ubicacionAproximada === false ? 'ciudad o región' : ''],
    ['LUGAR', ev.location],
    ['HORA', fechaUTC(ev.time)],
    ['ORIGEN', dominio(ev.url)],
  ]);
  const resumen = desc && Number.isFinite(art) && Number.isFinite(fuentes)
    ? `GDELT lo codifica como «${desc.toLowerCase()}» a partir de ${plural(art, 'artículo', 'artículos')} de ${plural(fuentes, 'fuente', 'fuentes')}: es cobertura de prensa, no un recuento.`
    : 'Suceso codificado por GDELT a partir de la cobertura de prensa.';
  return { fuente: 'GDELT', lineas, resumen };
}

function sismo(sm) {
  const lugar = formatearLugarUSGS(sm.lugar) || sm.lugar;
  const lineas = limpiar([
    ['MAGNITUD', Number.isFinite(sm.mag) ? 'M' + num(sm.mag, 1) : ''],
    // El lugar arriba: en vertical el panel lleva solo 6 líneas.
    ['LUGAR', lugar],
    ['PROFUNDIDAD', Number.isFinite(sm.prof) ? num(sm.prof, sm.prof < 10 ? 1 : 0) + ' km' : ''],
    ['PAGER', sm.pager ? 'alerta ' + sm.pager.toLowerCase() : ''],
    ['«LO SENTÍ»', Number.isFinite(sm.sentido) && sm.sentido > 0 ? plural(sm.sentido, 'informe', 'informes') : ''],
    ['TSUNAMI', sm.tsunami === true ? 'marca de zona oceánica (no es un aviso)' : sm.tsunami === false ? 'sin marca' : ''],
    ['HORA', fechaUTC(sm.t)],
    ['ESTADO', sm.revisado === true ? 'revisado por USGS' : sm.revisado === false ? 'automático, sin revisar' : ''],
  ]);
  const resumen = Number.isFinite(sm.mag)
    ? `USGS registra un sismo de magnitud ${num(sm.mag, 1)}${Number.isFinite(sm.prof) ? ' a ' + num(sm.prof, sm.prof < 10 ? 1 : 0) + ' km de profundidad' : ''}${lugar ? ' · ' + lugar : ''}.`
    : 'Sismo registrado por USGS.';
  return { fuente: 'USGS', lineas, resumen };
}

function incendio(f) {
  const ha = Number(f.acres) * 0.404686;
  const lineas = limpiar([
    ['INCENDIO', f.nombre],
    ['SUPERFICIE', Number.isFinite(ha) && f.acres > 0 ? `${num(ha, ha < 10 ? 1 : 0)} ha (${num(f.acres, f.acres < 10 ? 1 : 0)} acres)` : ''],
    ['CONTENCIÓN', Number.isFinite(f.contencion) ? num(f.contencion) + ' %' : ''],
    ['CAUSA', f.causa],
    ['ESTADO (EE. UU.)', f.estado],
    ['INICIO', fechaUTC(f.descubierto)],
    ['ACTUALIZADO', fechaUTC(f.actualizado)],
  ]);
  const resumen = `${f.nombre ? 'El incendio ' + f.nombre : 'El incendio'}${Number.isFinite(ha) && f.acres > 0 ? ' ocupa ' + num(ha, ha < 10 ? 1 : 0) + ' ha' : ''}${Number.isFinite(f.contencion) ? ', contenido al ' + num(f.contencion) + ' %' : ''}, según el perímetro de NIFC.`;
  return { fuente: 'NIFC', lineas, resumen };
}

function ciber(p, pais) {
  const caidas = Array.isArray(p.caidas) ? p.caidas : [];
  const lineas = limpiar([
    ['PAÍS', (pais && pais.name) || p.nombre],
    ...caidas.slice(0, 4).map((c) => [`SEÑAL ${String(c.nombre || c.fuente || '').toUpperCase()}`,
      Number.isFinite(Number(c.caida)) ? `−${num(Number(c.caida) * 100)} % frente a la referencia` : '']),
    ['DURACIÓN', duracion(p.duracion)],
    ['FUENTES A LA VEZ', Number.isFinite(p.aLaVez) && Array.isArray(p.fuentes) ? `${num(p.aLaVez)} de ${plural(p.fuentes.length, 'fuente', 'fuentes')}` : ''],
    ['INICIO', fechaUTC(p.inicio)],
    ['ESTADO', p.abierta === true ? 'abierta' : p.abierta === false ? 'cerrada' : ''],
  ]);
  const n = Number(p.aLaVez);
  const resumen = `IODA ve caer la conectividad${pais && pais.name ? ' de ' + pais.name : ''}${Number.isFinite(n) ? ' en ' + plural(n, 'señal', 'señales') + ' a la vez' : ''}${p.duracion ? ' durante ' + duracion(p.duracion) : ''}.`;
  return { fuente: 'IODA', lineas, resumen };
}

/** EONET (NASA) y GDACS. Lo que GDACS da en su texto se lee de ahí, tal cual. */
function natural(ev) {
  const im = ev.impacts || {};
  const esGdacs = String(ev.fuente || '').toLowerCase() === 'gdacs';
  const det = String(ev.detail || '');
  const area = /in\s+([\d.,]+)\s*km2/i.exec(det);
  const pobl = /([\d.,]+)\s+(?:people|personas)\b/i.exec(det);
  const fechas = /from:\s*([^.]*?)\s+to:\s*([^.]*?)\s*\./i.exec(det);
  const lineas = limpiar([
    ['SUCESO', ev.title],
    ['TIPO', im.TIPO],
    ['ALERTA', esGdacs ? (im.ALERTA ? im.ALERTA.toLowerCase() : '') : ''],
    [esGdacs ? 'PAÍSES' : 'ESTADO', esGdacs ? im['PAÍS'] : (im.ESTADO ? im.ESTADO.toLowerCase() : '')],
    ['ÁREA AFECTADA', area ? num(Number(area[1].replace(/[.,]/g, ''))) + ' km²' : ''],
    ['POBLACIÓN', pobl ? num(Number(pobl[1].replace(/[.,]/g, ''))) + ' personas' : ''],
    ['FECHAS', fechas ? `${fechas[1]} – ${fechas[2]}` : ''],
    ['EN SEGUIMIENTO', !esGdacs && im['DURACIÓN'] ? String(im['DURACIÓN']).replace(/^(\d+)d$/, '$1 d') : ''],
    ['DESDE', fechaUTC(ev.time)],
  ]);
  const resumen = esGdacs
    ? `GDACS mantiene ${im.ALERTA ? 'una alerta ' + im.ALERTA.toLowerCase() : 'un aviso'} por ${String(im.TIPO || 'este suceso').toLowerCase()}${im['PAÍS'] ? ' en ' + im['PAÍS'] : ''}.`
    : `NASA EONET sigue este suceso${im.TIPO ? ' («' + im.TIPO + '»)' : ''} como activo.`;
  return { fuente: esGdacs ? 'GDACS' : 'NASA EONET', lineas, resumen };
}

/** Cualquier otra fuente de eventos: sus cifras tal cual. */
function generico(ev) {
  const im = ev.impacts && typeof ev.impacts === 'object' ? ev.impacts : {};
  const lineas = limpiar([
    ['SUCESO', ev.title],
    ...Object.entries(im).map(([k, v]) => [String(k).toUpperCase(), v]),
    ['LUGAR', ev.location],
    ['HORA', fechaUTC(ev.time)],
    ['ORIGEN', dominio(ev.url)],
  ]);
  return { fuente: String(ev.source || ev.fuente || 'fuente'), lineas, resumen: 'Datos tal como los publica la fuente.' };
}

function pais(c, recientes = [], ahora = Date.now()) {
  const ind = Array.isArray(c.destacados) ? c.destacados : [];
  // El riesgo y, además, sus sucesos más recientes (de menos de 72 h) con su antigüedad.
  const rec = (recientes || []).slice(0, 3).filter((x) => x && x.titulo && Number.isFinite(x.t));
  const lineas = limpiar([
    ['NIVEL DE RIESGO', GRAVEDAD[c.risk] || ''],
    ['ÍNDICE TAU’RI', Number.isFinite(c.score) ? num(c.score) + ' / 100' : ''],
    ['PUESTO', Number.isFinite(c.puesto) && Number.isFinite(c.deTotal) ? `${num(c.puesto)} de ${num(c.deTotal)}` : ''],
    ...ind.slice(0, 3).map((d) => [String(d.etiqueta || '').toUpperCase(),
      Number.isFinite(Number(d.value)) ? `${num(Number(d.value), Number.isFinite(d.decimales) ? d.decimales : 1)}${d.unit ? ' ' + d.unit : ''}${d.year ? ' (' + d.year + ')' : ''}` : '']),
    ...rec.map((x) => ['RECIENTE', `${antiguedad(x.t, ahora)} · ${x.titulo}`]),
  ]);
  const resumen = ind.length
    ? `Lo que más pesa en su índice: ${ind.slice(0, 3).map((d) => String(d.etiqueta || '').toLowerCase()).join(', ')}.`
    : 'Índice TAU’RI de riesgo país.';
  return { fuente: 'Índice TAU’RI', lineas, resumen };
}

/**
 * El contenido del panel para una parada de CINE.
 * ctx: { ahora, lectura: { t, aviso } } (la lectura de la fuente).
 */
export function incidencia(parada, ctx = {}) {
  const ahora = ctx.ahora || Date.now();
  let r;
  const ev = parada && parada.punto && parada.punto.ev;
  if (ev) {
    const f = String(ev.fuente || '').toLowerCase();
    if (f === 'gdeltgeo') r = gdelt(ev);
    else if (f === 'nasa' || f === 'gdacs') r = natural(ev);
    else r = generico(ev);
  } else if (parada && parada.grupo === 'sismo' && parada.dato) r = sismo(parada.dato);
  else if (parada && parada.grupo === 'incendio' && parada.dato) r = incendio(parada.dato);
  else if (parada && parada.grupo === 'ciber' && parada.dato) r = ciber(parada.dato, parada.pais);
  else if (parada && parada.grupo === 'pais' && parada.pais) r = pais(parada.pais, parada.recientes, ahora);
  else r = { fuente: 'TAU’RI', lineas: [], resumen: '' };
  const lectura = ctx.lectura || {};
  const cuando = lectura.t ? antiguedad(lectura.t, ahora) : '';
  // Antigüedad del suceso (su último dato): relativa y absoluta; en ámbar si pasa de 72 h.
  const t = parada && parada.actualidad;
  const edad = Number.isFinite(t) && parada.grupo !== 'pais'
    ? { texto: `${antiguedad(t, ahora)} · ${fechaUTC(t)}`, viejo: esViejo(t, ahora) } : null;
  const vieja = lectura.t && ahora - new Date(lectura.t).getTime() > LECTURA_VIEJA_MS;
  return {
    cabecera: `// INCIDENCIA · ${CATEGORIA[parada && parada.grupo] || 'SUCESO'} · ${GRAVEDAD[parada && parada.severity] || 'SIN NIVEL'}`,
    lineas: r.lineas,
    edad,
    resumen: r.resumen,
    pie: `FUENTE · ${r.fuente}${cuando ? ' · lectura ' + cuando : ''}`,
    aviso: lectura.aviso ? String(lectura.aviso) : vieja ? `la fuente no está al día (última lectura ${cuando})` : '',
  };
}

/** El texto entero, en el orden en que se escribe (y para aria-live). */
export function textoPlano(c) {
  return [c.cabecera, ...c.lineas.map(([k, v]) => `${k} ··· ${v}`), c.edad ? `ÚLTIMO DATO ··· ${c.edad.texto}` : '', c.resumen, c.pie, c.aviso].filter(Boolean).join('\n');
}

/**
 * Las filas del panel en orden: cabecera, datos, antigüedad, resumen, pie
 * y aviso. Con `max` (en vertical, 6), solo las primeras `max`, con el
 * aviso por delante del resumen y del pie (es lo que no se puede perder).
 * → [{ tipo: 'cab' | 'dato' | 'resumen' | 'pie' | 'aviso', texto?, k?, v?, cls? }]
 */
export const MAX_FILAS_VERTICAL = 6;
export function filasPanel(c, max = Infinity) {
  const filas = [{ tipo: 'cab', texto: c.cabecera }];
  for (const [k, v] of c.lineas) filas.push({ tipo: 'dato', k, v, cls: 'ci-linea' });
  if (c.edad) filas.push({ tipo: 'dato', k: 'ÚLTIMO DATO', v: c.edad.texto, cls: 'ci-linea ci-edad' + (c.edad.viejo ? ' ci-viejo' : '') });
  const cola = [];
  if (c.resumen) cola.push({ tipo: 'resumen', texto: c.resumen });
  cola.push({ tipo: 'pie', texto: c.pie });
  if (c.aviso) cola.push({ tipo: 'aviso', texto: '▲ ' + c.aviso });
  if (!Number.isFinite(max)) return filas.concat(cola);
  // Recortado: el aviso, si lo hay, entra seguro (en lugar del último dato).
  const aviso = cola.find((f) => f.tipo === 'aviso');
  const resto = filas.concat(cola.filter((f) => f !== aviso));
  return aviso ? resto.slice(0, max - 1).concat(aviso) : resto.slice(0, max);
}

// ── Escritura ──────────────────────────────────────────────────────────
/** ms por carácter: 25, o menos si el texto no cabría en 2,5 s. */
export function ritmoEscritura(caracteres) {
  const n = Math.max(1, Number(caracteres) || 1);
  return Math.min(MS_POR_CARACTER, ESCRITURA_MAX_MS / n);
}

// ── Colocación ─────────────────────────────────────────────────────────
const corta = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * marcador { x, y } px · tam { w, h } del panel · vista { ancho, alto, franja }
 * rotulo { x, y, w, h } o null · lado 'der' | 'izq' para mantenerlo en el plano.
 * → { x, y, lado, codo: [[x, y] ×3], seguro: bool }
 */
export const MARGEN = 16;
export const HUECO = 64;
export const RADIO_MARCADOR = 22;
export function colocar({ marcador, tam, vista, rotulo = null, lado = null, modo = 'lado' }) {
  if (modo === 'vertical') return colocarVertical({ marcador, tam, vista, rotulo, lado });
  const zona = { x0: MARGEN, x1: vista.ancho - MARGEN, y0: vista.franja + MARGEN, y1: vista.alto - vista.franja - MARGEN };
  const caja = { x: marcador.x - RADIO_MARCADOR, y: marcador.y - RADIO_MARCADOR, w: 2 * RADIO_MARCADOR, h: 2 * RADIO_MARCADOR };
  const preferido = lado || (zona.x1 - marcador.x >= marcador.x - zona.x0 ? 'der' : 'izq');
  const probar = (l, dy = 0) => {
    let x = l === 'der' ? marcador.x + HUECO : marcador.x - HUECO - tam.w;
    let y = marcador.y - tam.h * 0.35 + dy;
    x = Math.max(zona.x0, Math.min(zona.x1 - tam.w, x));
    y = Math.max(zona.y0, Math.min(zona.y1 - tam.h, y));
    const r = { x, y, w: tam.w, h: tam.h };
    return { r, l, bien: !corta(r, caja) && !(rotulo && corta(r, rotulo)) };
  };
  let elegido = null;
  for (const l of [preferido, preferido === 'der' ? 'izq' : 'der']) {
    const c = probar(l);
    if (c.bien) { elegido = c; break; }
  }
  // Sin sitio a los lados (pantalla estrecha): encima o debajo del marcador.
  if (!elegido) {
    for (const dy of [-(tam.h * 0.65 + RADIO_MARCADOR + 12), tam.h * 0.35 + RADIO_MARCADOR + 12]) {
      const c = probar(preferido, dy);
      if (c.bien) { elegido = c; break; }
    }
  }
  if (!elegido) elegido = probar(preferido);
  const { r, l } = elegido;
  // Línea guía: del borde del marcador, en diagonal 45° hasta un codo, y en
  // horizontal hasta el borde del panel.
  const dir = r.x + r.w / 2 >= marcador.x ? 1 : -1;
  const yPanel = Math.max(r.y + 14, Math.min(r.y + r.h - 14, marcador.y - 18));
  const borde = dir > 0 ? r.x : r.x + r.w;
  const dy = yPanel - marcador.y;
  const sube = Math.min(Math.abs(dy), Math.max(0, Math.abs(borde - marcador.x) - 24));
  const codo = [marcador.x + dir * sube, marcador.y + Math.sign(dy) * sube];
  return {
    x: Math.round(r.x), y: Math.round(r.y), lado: l,
    codo: [[marcador.x + dir * 8, marcador.y + Math.sign(dy) * 8], codo, [borde, codo[1]]],
    seguro: r.x >= zona.x0 && r.x + r.w <= zona.x1 && r.y >= zona.y0 && r.y + r.h <= zona.y1,
    tapa: corta(r, caja) || !!(rotulo && corta(r, rotulo)),
  };
}

/** En vertical, ancho máximo del panel (fracción de la pantalla) y hueco con el marcador. */
export const ANCHO_VERTICAL = 0.92;
export const HUECO_VERTICAL = 12;
/**
 * En vertical (cine-formato.js): encima o debajo del marcador, nunca a un
 * lado, centrado con él en lo que deja la pantalla. Primero debajo (o donde
 * ya estaba, para no saltar con la deriva). Si en ninguno
 * cabe entre franjas sin tapar el marcador ni el rótulo, hoja inferior: a
 * todo lo ancho permitido, justo encima del rótulo.
 * → { x, y, lado: 'debajo' | 'encima' | 'hoja', codo, seguro, tapa }
 */
function colocarVertical({ marcador, tam, vista, rotulo, lado }) {
  const zona = { y0: vista.franja + 4, y1: vista.alto - vista.franja - 4 };
  const margenX = vista.ancho * (1 - ANCHO_VERTICAL) / 2;
  const caja = { x: marcador.x - RADIO_MARCADOR, y: marcador.y - RADIO_MARCADOR, w: 2 * RADIO_MARCADOR, h: 2 * RADIO_MARCADOR };
  const x = Math.max(Math.min(margenX, (vista.ancho - tam.w) / 2), Math.min(vista.ancho - tam.w - margenX, marcador.x - tam.w / 2));
  const rect = (y) => ({ x, y, w: tam.w, h: tam.h });
  const cabe = (r) => r.y >= zona.y0 && r.y + r.h <= zona.y1 && !corta(r, caja) && !(rotulo && corta(r, rotulo));
  const debajo = rect(marcador.y + RADIO_MARCADOR + HUECO_VERTICAL);
  const encima = rect(marcador.y - RADIO_MARCADOR - HUECO_VERTICAL - tam.h);
  const sitioDebajo = zona.y1 - marcador.y, sitioEncima = marcador.y - zona.y0;
  // Debajo siempre que quepa (el suceso va algo por encima del centro).
  let orden = sitioDebajo > 0 ? ['debajo', 'encima'] : ['encima', 'debajo'];
  if (lado === 'encima' || lado === 'debajo') orden = [lado, ...orden.filter((l) => l !== lado)];
  let r = null, l = null;
  for (const o of orden) {
    const c = o === 'debajo' ? debajo : encima;
    if (cabe(c)) { r = c; l = o; break; }
  }
  if (!r) {
    // Hoja inferior sobre el rótulo.
    const techoRotulo = rotulo ? Math.min(rotulo.y, vista.alto - vista.franja) : vista.alto - vista.franja;
    r = { x: Math.round((vista.ancho - tam.w) / 2), y: techoRotulo - tam.h - 6, w: tam.w, h: tam.h };
    l = 'hoja';
  }
  // Línea guía vertical: del borde del marcador al borde del panel que le mira.
  const arriba = r.y + r.h / 2 < marcador.y;
  const borde = arriba ? r.y + r.h : r.y;
  const s = arriba ? -1 : 1;
  const xPanel = Math.max(r.x + 8, Math.min(r.x + r.w - 8, marcador.x));
  return {
    x: Math.round(r.x), y: Math.round(r.y), lado: l,
    codo: [[marcador.x, marcador.y + s * 8], [marcador.x, borde - s * Math.min(10, Math.abs(borde - marcador.y) / 2)], [xPanel, borde]],
    seguro: r.x >= 0 && r.x + r.w <= vista.ancho && r.y >= zona.y0 - 4 && r.y + r.h <= vista.alto - vista.franja,
    tapa: corta(r, caja) || !!(rotulo && corta(r, rotulo)),
  };
}

// ── Secuencia (contrato con la cámara) ─────────────────────────────────
/**
 * despegue() pliega al momento y anula una apertura pendiente; llegada(s)
 * abre 0,8 s después (si no ha despegado otro vuelo entre medias).
 */
export function crearSecuencia({ abrir, plegar, retraso = RETRASO_APERTURA_MS, reloj = globalThis } = {}) {
  let pendiente = null;
  const anular = () => { if (pendiente !== null) { reloj.clearTimeout(pendiente); pendiente = null; } };
  return {
    despegue(info) { anular(); plegar(info); },
    llegada(suceso) {
      anular();
      pendiente = reloj.setTimeout(() => { pendiente = null; abrir(suceso); }, retraso);
    },
    fin() { anular(); plegar(null); },
    get pendiente() { return pendiente !== null; },
  };
}
