/**
 * AETHER Globe · color y forma de cada categoría de suceso.
 *
 * Una sola tabla para el marcador 3D, su halo y el distintivo (icono SVG de
 * fichas, botones y leyenda): la misma categoría se ve igual en todas
 * partes.
 *
 * Reglas:
 *   - Los colores de categoría NO usan rojo, naranja, amarillo ni verde:
 *     esos son la escala de gravedad (riesgo de los países). La gravedad de
 *     un suceso va en el TAMAÑO del marcador y la INTENSIDAD de su halo.
 *   - Tampoco el turquesa #00FFC8, que es el BAJO de esa escala: los cinco
 *     colores quedan a ΔE00 ≥ 18 de los cuatro colores de riesgo.
 *   - Las cinco categorías principales se distinguen por color también con
 *     deuteranopía y protanopía (simulación de Machado 2009, severidad 1):
 *     separación mínima ΔE00 = 10,8 entre ellas en la peor de las tres
 *     visiones (conflicto/incendio con deuteranopía; los dos son rosados y
 *     se separan sobre todo por la luminosidad y por la forma), ≥ 30 contra
 *     los fondos oscuros (océano de día, cara nocturna y paneles) y ≥ 12
 *     contra los claros (tierra de día y nubes). Fuera de rojo,
 *     naranja, amarillo y verde solo quedan cian, azul, violeta y magenta,
 *     así que la FORMA es la que separa del todo: cada categoría tiene la
 *     suya.
 *   - Las secundarias (volcán, clima, salud, otros) van en un gris neutro
 *     oscuro (ΔE00 ≥ 21 frente a las cinco y ≥ 22 frente a los fondos; un
 *     gris medio se confundía con CONFLICTO con deuteranopía) y se
 *     distinguen entre sí por la forma.
 */

export const GRIS = '#585858';

export const CATEGORIAS = {
  conflicto: { nombre: 'CONFLICTO', color: '#D65CA3', forma: 'rombo' },
  seguridad: { nombre: 'SEGURIDAD', color: '#808AFF', forma: 'cuadrado' },
  sismo: { nombre: 'SISMO', color: '#80DFFF', forma: 'ondas' },
  incendio: { nombre: 'INCENDIO', color: '#F28CC8', forma: 'triangulo' },
  ciber: { nombre: 'CIBER', color: '#8C1AFF', forma: 'hexagono' },
  volcan: { nombre: 'VOLCÁN', color: GRIS, forma: 'triangulo-invertido' },
  clima: { nombre: 'CLIMA', color: GRIS, forma: 'circulo' },
  salud: { nombre: 'SALUD', color: GRIS, forma: 'cruz' },
  otro: { nombre: 'OTROS', color: GRIS, forma: 'punto' },
  // Violencia de GDELT sin actores que la atribuyan (ver gdelt-geo.js).
  sinatribuir: { nombre: 'VIOLENCIA SIN ATRIBUIR', color: GRIS, forma: 'aspa' },
  // Artículos de la búsqueda de GDELT: solo en Signal, el globo no los pinta
  // (no tienen lugar). Gris azulado claro, fuera de la escala de gravedad.
  prensa: { nombre: 'PRENSA', color: '#A0A8B8', forma: 'punto' },
};

/** Tipo de evento (eventos-situar.js) → categoría visual. */
export const CATEGORIA_DE_TIPO = {
  conflicto: 'conflicto', seguridad: 'seguridad', sismo: 'sismo', incendio: 'incendio',
  volcan: 'volcan', tormenta: 'clima', inundacion: 'clima', sequia: 'clima',
  salud: 'salud', otro: 'otro', sinatribuir: 'sinatribuir',
};

/**
 * Gravedad → tamaño del marcador e intensidad del halo (0–1). Con mezcla
 * aditiva, la intensidad multiplica el color del halo.
 */
export const GRAVEDAD = {
  LOW: { escala: 0.75, halo: 0.25 },
  MEDIUM: { escala: 1, halo: 0.45 },
  HIGH: { escala: 1.35, halo: 0.7 },
  CRITICAL: { escala: 1.8, halo: 1 },
};

/** Trazados SVG (viewBox 0 0 16 16) de cada forma. */
const TRAZOS = {
  rombo: '<path d="M8 1 L14 8 L8 15 L2 8 Z"/>',
  cuadrado: '<rect x="3" y="3" width="10" height="10"/>',
  ondas: '<circle cx="8" cy="8" r="2.6"/><circle cx="8" cy="8" r="5" fill="none" stroke-width="1.2"/><circle cx="8" cy="8" r="7.2" fill="none" stroke-width="0.9" opacity=".6"/>',
  triangulo: '<path d="M8 1.5 L14.5 14 L1.5 14 Z"/>',
  'triangulo-invertido': '<path d="M1.5 2 L14.5 2 L8 14.5 Z"/>',
  hexagono: '<path d="M8 1 L14.1 4.5 L14.1 11.5 L8 15 L1.9 11.5 L1.9 4.5 Z"/>',
  circulo: '<circle cx="8" cy="8" r="5.5"/>',
  cruz: '<path d="M6 1.5 H10 V6 H14.5 V10 H10 V14.5 H6 V10 H1.5 V6 H6 Z"/>',
  punto: '<circle cx="8" cy="8" r="3"/>',
  aspa: '<path d="M3.2 1.8 L8 6.6 L12.8 1.8 L14.2 3.2 L9.4 8 L14.2 12.8 L12.8 14.2 L8 9.4 L3.2 14.2 L1.8 12.8 L6.6 8 L1.8 3.2 Z"/>',
};

/**
 * Icono SVG de una categoría, como elemento del DOM. Se construye con
 * DOMParser sobre una cadena fija de este módulo: no entra texto externo.
 */
export function iconoCategoria(cat, tam = 12) {
  const c = CATEGORIAS[cat] || CATEGORIAS.otro;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${tam}" height="${tam}" fill="${c.color}" stroke="${c.color}" stroke-width="0" aria-hidden="true">${TRAZOS[c.forma]}</svg>`;
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const el = document.importNode(doc.documentElement, true);
  el.setAttribute('class', 'cat-icono');
  return el;
}

/** Distintivo «icono + NOMBRE» para fichas y leyendas. */
export function distintivo(cat, texto) {
  const c = CATEGORIAS[cat] || CATEGORIAS.otro;
  const s = document.createElement('span');
  s.className = 'evf-tipo';
  // Texto claro y borde e icono del color de la categoría: el violeta de
  // CIBER no se lee bien como texto sobre el fondo oscuro de la ficha.
  s.style.color = '#E6ECF5';
  s.style.borderColor = c.color;
  s.append(iconoCategoria(cat, 11), ' ' + (texto || c.nombre));
  return s;
}
