/**
 * AETHER Globe · formato de la vista y distancias de cámara por geometría,
 * sin three.js ni DOM.
 *
 * La distancia de la cámara sale del campo de visión real del viewport, no
 * de un valor fijo: con el vertical vfov y el aspecto, el horizontal es
 *   hfov = 2·atan(tan(vfov/2)·aspecto)
 * y manda el menor de los dos. Para que el planeta (radio 1) ocupe una
 * fracción f de ese ángulo, la cámara va a
 *   d = 1 / sin(f · fovMenor / 2).
 * f es fracción de ángulo; en píxeles el diámetro es
 *   tan(asin(1/d)) / tan(fovMenor/2)
 * del lado corto (fraccionEnPantalla), casi lo mismo con ángulos pequeños.
 *
 * Clases de vista, por medidas del viewport (nunca por user agent):
 *   escritorio  aspecto ≥ 1,3 y ancho ≥ 1024 px: TODO como antes (franjas a
 *               2,39:1, distancias de cine-plano.js, pico de 4,5, z 2,9)
 *   tableta     lado corto ≥ 600 px
 *   movil       el resto
 * Y además vertical (aspecto < 1) u horizontal.
 *
 * Lo prueba tests/unit/cine-formato.test.mjs.
 */

const RAD = Math.PI / 180;

/** Plano medio de CINE fuera del escritorio: fracción del ángulo menor. */
export const F_PLANO_MIN = 0.85;
export const F_PLANO_MAX = 1.0;
export const F_PLANO = 0.92;
/** Tope de acercamiento si no hay encuadre exacto (latitudes altas). */
export const F_PLANO_EXTREMO = 1.05;
/** Plano general en el pico de un vuelo a las antípodas. */
export const F_PICO = 0.6;
/** Vista normal: el planeta entero con un margen. */
export const F_INICIAL = 0.9;
/** Franjas en vertical: como mucho este tanto por uno de la altura, cada una. */
export const FRANJA_VERTICAL = 0.08;
/** Lo que hay hoy en escritorio (cine-vuelo.js y engine.js). */
export const Z_INICIAL_ESCRITORIO = 2.9;

/** Campo de visión horizontal (grados) con el vertical vfov y el aspecto. */
export function hfov(vfov, aspecto) {
  return 2 * Math.atan(Math.tan((vfov * RAD) / 2) * aspecto) / RAD;
}

/** El menor de los dos campos (grados). */
export function fovMenor(vfov, aspecto) {
  return Math.min(vfov, hfov(vfov, aspecto));
}

/** Distancia de la cámara para que el planeta ocupe la fracción f del campo menor. */
export function distanciaPara(f, vfov, aspecto) {
  return 1 / Math.sin((f * fovMenor(vfov, aspecto) * RAD) / 2);
}

/** Diámetro del planeta en pantalla, en fracción del lado corto, con la cámara a z. */
export function fraccionEnPantalla(z, vfov, aspecto) {
  return Math.tan(Math.asin(1 / Math.max(1.000001, z))) / Math.tan((fovMenor(vfov, aspecto) * RAD) / 2);
}

/** 'escritorio' | 'tableta' | 'movil', por las medidas del viewport. */
export function claseVista(ancho, alto) {
  const aspecto = ancho / alto;
  if (aspecto >= 1.3 && ancho >= 1024) return 'escritorio';
  if (Math.min(ancho, alto) >= 600) return 'tableta';
  return 'movil';
}

/**
 * Todo lo que depende del formato, en un sitio:
 * → { clase, escritorio, vertical, aspecto, panel ('lado' | 'vertical'), maxFilas,
 *     zPlano: { min, max, preferida, extremo } | null (escritorio: cine-plano.js),
 *     zPico | null (escritorio: ALTURA_ANTIPODAS de cine-vuelo.js) }
 */
export function formato(ancho, alto, vfov) {
  const aspecto = ancho / alto;
  const clase = claseVista(ancho, alto);
  const escritorio = clase === 'escritorio';
  const vertical = aspecto < 1;
  const d = (f) => distanciaPara(f, vfov, aspecto);
  return {
    clase, escritorio, vertical, aspecto,
    panel: vertical ? 'vertical' : 'lado',
    // Líneas del panel de incidencia: 6 en vertical, 5 en el teléfono en
    // horizontal (franjas bajas), sin tope en el resto.
    maxFilas: escritorio ? Infinity : vertical ? 6 : clase === 'movil' ? 5 : Infinity,
    zPlano: escritorio ? null : { min: d(F_PLANO_MAX), max: d(F_PLANO_MIN), preferida: d(F_PLANO), extremo: d(F_PLANO_EXTREMO) },
    zPico: escritorio ? null : d(F_PICO),
  };
}

/**
 * Distancia inicial de la vista normal. En escritorio, la de siempre (2,9).
 * Fuera, la de siempre si con ella el planeta entero cabe en lo que deja ver
 * la interfaz (`inferior` px tapados abajo por la hoja plegada, `superior`
 * arriba); si no, la que lo deja ocupando F_INICIAL de ese hueco.
 * El planeta sigue centrado en la pantalla: el hueco útil es simétrico.
 */
export function distanciaInicial({ ancho, alto, vfov, inferior = 0, superior = 0 }) {
  if (claseVista(ancho, alto) === 'escritorio') return Z_INICIAL_ESCRITORIO;
  const focal = (alto / 2) / Math.tan((vfov * RAD) / 2);
  const radioLibre = Math.max(40, Math.min(ancho / 2, alto / 2 - Math.max(inferior, superior)));
  const radioActual = focal * Math.tan(Math.asin(1 / Z_INICIAL_ESCRITORIO));
  if (radioActual <= radioLibre * 0.96) return Z_INICIAL_ESCRITORIO;
  return 1 / Math.sin(Math.atan((F_INICIAL * radioLibre) / focal));
}

/** Tope del zoom hacia fuera: el de siempre, o algo más que la distancia inicial. */
export function zoomMaximo(zInicial, zoomMaxBase) {
  return Math.max(zoomMaxBase, zInicial * 1.25);
}
