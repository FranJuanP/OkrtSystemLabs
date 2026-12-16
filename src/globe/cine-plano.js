/**
 * AETHER Globe · dirección de plano del modo CINE, sin three.js ni DOM.
 *
 *   franjas      alto de las franjas negras para 2,39:1 (con mínimos y
 *                máximos para pantallas muy anchas o en vertical)
 *   encuadre     dónde poner la cámara para que el suceso caiga en un
 *                punto fuerte de los tercios del cuadro visible, con la
 *                distancia en 2,4–3,2 y una inclinación de 15–25°
 *   velocidadDeriva  órbita y dolly lentos durante el plano (3° en todo
 *                el plano), a velocidad constante: el vuelo al plano
 *                siguiente sale de ella sin parar (cine-vuelo.js)
 *
 * La cámara mira siempre al centro del globo (ver camara.js). Desplazar el
 * centro del plano un ángulo α respecto del suceso lo saca del centro de
 * la pantalla y lo deja visto en oblicuo; α es la inclinación del plano
 * (ángulo entre la vertical del suceso y el eje de la cámara). La vista
 * sobre el terreno suma además el ángulo con que la cámara ve ese punto
 * (unos 12° en los tercios): ver el informe.
 *
 * Lo prueba tests/unit/cine-plano.test.mjs.
 */

export const RAZON = 2.39;
export const Z_MIN = 2.4;
export const Z_MAX = 3.2;
export const INCLINACION_MIN = 15;
export const INCLINACION_MAX = 25;
export const DERIVA_GRADOS = 3;
export const DOLLY = 0.08;

const RAD = Math.PI / 180;

/**
 * Alto de cada franja en px. A 2,39:1 cuando cabe; en una ventana tan ancha
 * que no quedaría franja, un mínimo del 9 % (el rótulo tiene que caber);
 * en vertical, como mucho un 22 % por franja (el globo tiene que verse).
 */
export function franjas(ancho, alto) {
  const ideal = (alto - ancho / RAZON) / 2;
  return Math.round(Math.max(alto * 0.09, Math.min(alto * 0.22, ideal)));
}

/** Distancia en px del centro de la pantalla a la que se ve un punto a α rad del eje, con la cámara a z. */
export function pxDeAngulo(alfa, z, focalPx) {
  return focalPx * Math.sin(alfa) / (z - Math.cos(alfa));
}

/** El ángulo α (rad) que deja un punto a d px del centro, con la cámara a z. */
export function anguloDePx(d, z, focalPx) {
  const k = d / focalPx;
  // sin α + k cos α = k z  →  α = asin(k z / √(1 + k²)) − atan k
  return Math.asin(Math.min(1, (k * z) / Math.hypot(1, k))) - Math.atan(k);
}

/**
 * suceso    { lat, lng }
 * vista     { ancho, alto, fov (grados, vertical) }
 * lado      0 o 1: tercio izquierdo o derecho (se alterna por plano)
 * →         { lat, lng, z, inclinacion (grados), objetivo: {x, y} px }
 *
 * El suceso va al punto fuerte superior (izquierdo o derecho) del cuadro
 * visible entre franjas: el rótulo va abajo. Se busca la z de 2,4–3,2 que
 * da la inclinación más cercana a 20°.
 */
export function encuadre(suceso, { ancho, alto, fov }, lado = 0) {
  const f = franjas(ancho, alto);
  const h = alto - 2 * f;
  const objetivo = { x: ancho * (lado ? 2 / 3 : 1 / 3), y: f + h / 3 };
  const dx = objetivo.x - ancho / 2, dy = objetivo.y - alto / 2;
  const d = Math.hypot(dx, dy);
  const focal = (alto / 2) / Math.tan((fov * RAD) / 2);
  let mejor = null;
  for (let z = Z_MIN; z <= Z_MAX + 1e-9; z += 0.02) {
    const a = anguloDePx(d, z, focal) / RAD;
    const fuera = a < INCLINACION_MIN ? INCLINACION_MIN - a : a > INCLINACION_MAX ? a - INCLINACION_MAX : 0;
    const coste = fuera * 10 + Math.abs(a - 20);
    if (!mejor || coste < mejor.coste) mejor = { z, a, coste };
  }
  // El centro del plano se aparta del suceso en sentido contrario al
  // desplazamiento en pantalla: si el suceso va a la derecha, el centro
  // queda al oeste; si va arriba, al sur.
  const ux = dx / d, uy = dy / d;
  const lat = suceso.lat + mejor.a * uy;
  const coslat = Math.max(0.2, Math.cos(suceso.lat * RAD));
  const lng = suceso.lng - (mejor.a * ux) / coslat;
  return { lat: Math.max(-75, Math.min(75, lat)), lng, z: +mejor.z.toFixed(2), inclinacion: mejor.a, objetivo };
}

/**
 * Velocidad de la deriva de un plano de `duracion` ms: { rotY rad/ms, z
 * por ms }. En todo el plano suma DERIVA_GRADOS de órbita y DOLLY de
 * acercamiento; no se para antes del despegue.
 */
export function velocidadDeriva(duracion, sentido = 1) {
  const d = Math.max(1, duracion);
  return { rotY: sentido * DERIVA_GRADOS * RAD / d, z: -DOLLY / d };
}

/** Ángulo (grados) entre dos puntos {lat, lng}. */
export function anguloEntre(a, b) {
  const p1 = a.lat * RAD, p2 = b.lat * RAD, dl = (b.lng - a.lng) * RAD;
  const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}

