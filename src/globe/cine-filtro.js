/**
 * AETHER Globe · selector de contenido del modo CINE, sin three.js ni DOM.
 *
 * Opciones de selección múltiple sobre los grupos del sorteo
 * (cine-sorteo.js). «TODO» es excluyente: marcar otra opción la desmarca y
 * desmarcarlas todas la vuelve a marcar. La selección se representa como
 * una lista de grupos, o null para TODO.
 *
 * Con TODO el sorteo es el de siempre. Con una sola categoría no hay mazo
 * (el mazo de un grupo es ese grupo) y la ventana de no repetición se
 * ajusta sola al tamaño de la reserva filtrada; la distancia mínima solo
 * se aplica si quedan candidatos que la cumplan (cine-sorteo.js). Con
 * varias, el mazo se arma solo con las elegidas.
 *
 * Se guarda en localStorage y se puede fijar por URL (?cine=sismos,incendios),
 * que tiene prioridad.
 */
import { GRUPOS } from './cine-sorteo.js';

/** Opciones del desplegable, en orden; `url` es la palabra de ?cine=. */
export const OPCIONES = [
  { clave: 'todo', grupo: null, nombre: 'TODO (ALEATORIO)', url: 'todo', icono: null },
  { clave: 'conflicto', grupo: 'conflicto', nombre: 'CONFLICTO', url: 'conflicto', icono: 'conflicto' },
  { clave: 'seguridad', grupo: 'seguridad', nombre: 'SEGURIDAD', url: 'seguridad', icono: 'seguridad' },
  { clave: 'sinatribuir', grupo: 'sinatribuir', nombre: 'VIOLENCIA SIN ATRIBUIR', url: 'sinatribuir', icono: 'sinatribuir' },
  { clave: 'sismo', grupo: 'sismo', nombre: 'SISMOS', url: 'sismos', icono: 'sismo' },
  { clave: 'ciber', grupo: 'ciber', nombre: 'CIBER', url: 'ciber', icono: 'ciber' },
  { clave: 'incendio', grupo: 'incendio', nombre: 'INCENDIOS', url: 'incendios', icono: 'incendio' },
  { clave: 'natural', grupo: 'natural', nombre: 'FENÓMENOS NATURALES', url: 'naturales', icono: 'volcan' },
  { clave: 'pais', grupo: 'pais', nombre: 'PAÍSES CRÍTICOS', url: 'paises', icono: null },
];
/** Otras formas aceptadas en la URL (singular, sin tilde, en inglés corto). */
const ALIAS = {
  sismo: 'sismo', sismos: 'sismo', terremotos: 'sismo',
  incendio: 'incendio', incendios: 'incendio', fuegos: 'incendio',
  natural: 'natural', naturales: 'natural', fenomenos: 'natural',
  pais: 'pais', paises: 'pais', criticos: 'pais',
  conflicto: 'conflicto', conflictos: 'conflicto',
  seguridad: 'seguridad',
  sinatribuir: 'sinatribuir', violencia: 'sinatribuir',
  ciber: 'ciber',
};
export const CLAVE_ALMACEN = 'aether.globo.cine.seleccion';

const nombreDe = (g) => (OPCIONES.find((o) => o.grupo === g) || { nombre: g }).nombre;

/** Lista de grupos válida y en orden, o null (TODO) si queda vacía. */
export function normalizar(sel) {
  if (!Array.isArray(sel)) return null;
  const set = new Set(sel.filter((g) => GRUPOS.includes(g)));
  const out = GRUPOS.filter((g) => set.has(g));
  return out.length ? out : null;
}

/**
 * Marca o desmarca una opción. TODO es excluyente: marcarla deja TODO;
 * marcar otra la quita; desmarcarlas todas vuelve a TODO.
 */
export function alternar(sel, clave) {
  if (clave === 'todo') return null;
  const op = OPCIONES.find((o) => o.clave === clave);
  if (!op) return normalizar(sel);
  const actual = new Set(sel || []);
  if (actual.has(op.grupo)) actual.delete(op.grupo); else actual.add(op.grupo);
  return normalizar([...actual]);
}

/**
 * ?cine= de la URL. Devuelve undefined si no está o no se entiende (manda lo
 * guardado), null para TODO o la lista de grupos.
 */
export function leerURL(search) {
  let v;
  try { v = new URLSearchParams(search || '').get('cine'); } catch (_e) { return undefined; }
  if (v == null) return undefined;
  const palabras = v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[,\s+]+/).filter(Boolean);
  if (palabras.includes('todo') || palabras.includes('todos')) return null;
  const grupos = palabras.map((p) => ALIAS[p]).filter(Boolean);
  return grupos.length ? normalizar(grupos) : undefined;
}

/** Lo guardado: lista o null; cualquier cosa rara, TODO. */
export function leerGuardada(texto) {
  if (!texto) return null;
  try { return normalizar(JSON.parse(texto)); } catch (_e) { return null; }
}

/** «?cine=sismos,incendios» de una selección, para compartir; '' con TODO. */
export function aURL(sel) {
  const s = normalizar(sel);
  return s ? s.map((g) => OPCIONES.find((o) => o.grupo === g).url).join(',') : '';
}

/** Candidatos frescos por grupo, para el número de cada opción. */
export function cuentas(reserva) {
  const c = Object.fromEntries(GRUPOS.map((g) => [g, 0]));
  for (const x of reserva || []) if (x && c[x.grupo] != null) c[x.grupo]++;
  c.todo = (reserva || []).length;
  return c;
}

/**
 * La reserva que entra en el sorteo según la selección. Si lo elegido no
 * tiene ningún candidato, TODO, con el aviso para el rótulo:
 * «Sin sucesos de INCENDIOS ahora; mostrando todo».
 * @returns {{reserva: object[], seleccion: string[]|null, aviso: string|null}}
 */
export function aplicar(seleccion, reserva) {
  const sel = normalizar(seleccion);
  const todo = Array.isArray(reserva) ? reserva : [];
  if (!sel) return { reserva: todo, seleccion: null, aviso: null };
  const dentro = todo.filter((c) => sel.includes(c.grupo));
  if (dentro.length) return { reserva: dentro, seleccion: sel, aviso: null };
  return {
    reserva: todo, seleccion: null,
    aviso: `Sin sucesos de ${sel.map(nombreDe).join(', ')} ahora; mostrando todo`,
  };
}
