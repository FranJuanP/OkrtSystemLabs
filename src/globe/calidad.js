/**
 * AETHER Globe · niveles de calidad, sin three.js ni DOM.
 *
 * Tres niveles. El de arranque es «medio» (también en móvil); a los 3 s se
 * elige con los fps medidos y luego se ajusta solo si el rendimiento cae o
 * sobra de forma sostenida.
 *
 *   alto    post-proceso completo (HDR, bloom, grano, viñeta, aberración),
 *           multimuestreo, texturas 4k, atmósfera de 10 muestras
 *   medio   post-proceso con bloom, sin multimuestreo ni aberración,
 *           texturas 2k, atmósfera de 6 muestras, densidad ≤ 1,25
 *   bajo    sin post-proceso (render directo, como antes), texturas 2k,
 *           nubes 1k, atmósfera de 3 muestras y 1 paso de luz, densidad 1
 *
 * El tone mapping no depende del nivel: va dentro de los shaders del
 * planeta, la atmósfera y las nubes, así que los tres se ven iguales salvo
 * el brillo de las luces y el acabado de cine.
 */

export const NIVELES_CALIDAD = {
  alto: { post: true, bloom: true, msaa: 4, densidadMax: 1.75, texturas: '4k', nubes: 'hd', atmosfera: 10, pasosLuz: 4, grano: true, aberracion: true, vineta: true },
  medio: { post: true, bloom: true, msaa: 0, densidadMax: 1.25, texturas: '2k', nubes: 'hd', atmosfera: 6, pasosLuz: 3, grano: true, aberracion: false, vineta: true },
  bajo: { post: false, bloom: false, msaa: 0, densidadMax: 1, texturas: '2k', nubes: '1k', atmosfera: 3, pasosLuz: 1, grano: false, aberracion: false, vineta: false },
};
export const ORDEN_CALIDAD = ['bajo', 'medio', 'alto'];

/** Por encima de esto, alto; por encima de FPS_MEDIO, medio; si no, bajo. */
export const FPS_ALTO = 50;
export const FPS_MEDIO = 28;
/** Ventanas seguidas por debajo de FPS_BAJAR para bajar un nivel. */
export const FPS_BAJAR = 24;
export const VENTANAS_BAJAR = 2;
/** Ventanas seguidas por encima de FPS_SUBIR para subir un nivel. */
export const FPS_SUBIR = 57;
export const VENTANAS_SUBIR = 5;
/** Fotogramas del principio que no cuentan (compilación de shaders, subida de texturas). */
export const DESCARTAR_PRIMEROS = 10;

/** Mediana de una lista de números (no la modifica). */
export function mediana(xs) {
  const v = xs.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Nivel de arranque, antes de medir nada. */
export function nivelInicial() {
  return 'medio';
}

/**
 * Nivel a partir de las duraciones de fotograma (ms) de los primeros 3 s.
 *
 * Se descartan los primeros fotogramas y se usa la mediana, no la media:
 * un tirón de compilación de shaders no debe mandar el globo a «bajo».
 * En móvil el tope es «medio» (batería y calor), aunque mida más.
 */
export function elegirCalidad(duracionesMs, { movil = false } = {}) {
  const utiles = duracionesMs.slice(DESCARTAR_PRIMEROS);
  const med = mediana(utiles.length >= 5 ? utiles : duracionesMs);
  if (!Number.isFinite(med) || med <= 0) return nivelInicial();
  const fps = 1000 / med;
  const nivel = fps >= FPS_ALTO ? 'alto' : fps >= FPS_MEDIO ? 'medio' : 'bajo';
  return movil && nivel === 'alto' ? 'medio' : nivel;
}

/**
 * Ajuste dinámico, una llamada por ventana de medida (unos 2 s).
 *
 *   estado { nivel, lentas, rapidas, techo }
 *   fps    fps medidos en la ventana
 *
 * Baja un nivel tras VENTANAS_BAJAR ventanas seguidas lentas, y desde ese
 * momento ese nivel pasa a ser el techo: no se vuelve a subir a él, para
 * no oscilar entre dos niveles. Sube tras VENTANAS_SUBIR ventanas rápidas,
 * sin pasar del techo ni, en móvil, de «medio». Devuelve el estado nuevo.
 */
export function ajustarCalidad(estado, fps, { movil = false } = {}) {
  const e = { lentas: 0, rapidas: 0, techo: 'alto', ...estado };
  if (!Number.isFinite(fps)) return e;
  const i = ORDEN_CALIDAD.indexOf(e.nivel);
  const techo = Math.min(ORDEN_CALIDAD.indexOf(e.techo), movil ? 1 : 2);
  if (fps < FPS_BAJAR) {
    e.lentas += 1; e.rapidas = 0;
    if (e.lentas >= VENTANAS_BAJAR && i > 0) {
      return { nivel: ORDEN_CALIDAD[i - 1], lentas: 0, rapidas: 0, techo: ORDEN_CALIDAD[i - 1] };
    }
  } else if (fps >= FPS_SUBIR) {
    e.rapidas += 1; e.lentas = 0;
    if (e.rapidas >= VENTANAS_SUBIR && i < techo) {
      return { ...e, nivel: ORDEN_CALIDAD[i + 1], lentas: 0, rapidas: 0 };
    }
  } else {
    e.lentas = 0; e.rapidas = 0;
  }
  return e;
}

/** ¿Es un dispositivo móvil? Con el ancho y el puntero, no con el user agent. */
export function esMovil({ ancho = 1920, punteroGrueso = false } = {}) {
  return punteroGrueso || ancho < 760;
}
