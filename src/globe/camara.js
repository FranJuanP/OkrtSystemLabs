/**
 * AETHER Globe · matemática de la cámara, sin three.js ni DOM.
 *
 * La cámara del globo NO se mueve: está fija en +Z mirando al origen. Lo que
 * gira es el globo (globeGroup.rotation, orden XYZ) y lo que cambia es la
 * distancia (camera.position.z). Las etiquetas, el raycast, el táctil y el
 * sol del shader cuentan con eso, así que un «vuelo» es una trayectoria de
 * (rotX, rotY, z), no de la posición de la cámara.
 *
 * Con ll2v (engine.js), el punto (lat, lon) queda de frente a la cámara
 * cuando
 *   rotX = lat            (recortado a ±ROT_X_MAX, como el arrastre)
 *   rotY = −π/2 − lon
 * y al revés, la cámara mira al punto (lat = rotX, lon = −rotY − π/2).
 */

export const ZOOM_MIN = 1.55;
export const ZOOM_MAX = 6.0;
export const ROT_X_MAX = 1.35;
/** Duración de un vuelo: de 1,2 s (al lado) a 2,5 s (a las antípodas). */
export const VUELO_MIN_MS = 1200;
export const VUELO_MAX_MS = 2500;

const RAD = Math.PI / 180;
const recortar = (x, a, b) => Math.max(a, Math.min(b, x));

/** Cúbica de entrada y salida: arranca y llega suave, con la mitad rápida. */
export function easeInOutCubic(t) {
  const u = recortar(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2;
}

/** Ángulo de x llevado a (−π, π]. */
export function normalizarAngulo(x) {
  let a = x % (2 * Math.PI);
  if (a <= -Math.PI) a += 2 * Math.PI;
  else if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

/** El equivalente de `angulo` (módulo 2π) más cercano a `referencia`. */
export function desenrollar(angulo, referencia) {
  return referencia + normalizarAngulo(angulo - referencia);
}

/** Rotación del globo que deja (lat, lon) de frente a la cámara. */
export function rotacionPara(lat, lon) {
  return { rotX: recortar(lat * RAD, -ROT_X_MAX, ROT_X_MAX), rotY: -Math.PI / 2 - lon * RAD };
}

/** El punto (lat, lon en grados) al que mira la cámara con esa rotación. */
export function puntoMirado(rotX, rotY) {
  return { lat: rotX / RAD, lon: normalizarAngulo(-rotY - Math.PI / 2) / RAD };
}

const aVector = ({ lat, lon }) => {
  const f = lat * RAD, l = lon * RAD;
  return [Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)];
};
const deVector = ([x, y, z]) => ({ lat: Math.asin(recortar(z, -1, 1)) / RAD, lon: Math.atan2(y, x) / RAD });

/** Ángulo de círculo máximo entre dos puntos, en radianes (0 a π). */
export function anguloEntre(a, b) {
  const u = aVector(a), v = aVector(b);
  const d = recortar(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1);
  return Math.acos(d);
}

/** Duración del vuelo según la distancia angular. */
export function duracionVuelo(angulo) {
  const f = recortar(angulo / Math.PI, 0, 1);
  return VUELO_MIN_MS + (VUELO_MAX_MS - VUELO_MIN_MS) * f;
}

/** Punto a fracción `f` del arco de círculo máximo de a a b. */
export function puntoDelArco(a, b, f) {
  const om = anguloEntre(a, b);
  if (om < 1e-9) return { ...a };
  const u = aVector(a), v = aVector(b), s = Math.sin(om);
  const k1 = Math.sin((1 - f) * om) / s, k2 = Math.sin(f * om) / s;
  return deVector([0, 1, 2].map((i) => k1 * u[i] + k2 * v[i]));
}

/**
 * Prepara un vuelo desde el estado actual hasta (lat, lon) a la distancia z.
 *
 *   desde  { rotX, rotY, z }   estado del globo ahora
 *   hasta  { lat, lon, z }     destino; z se recorta a [ZOOM_MIN, zMax]
 *   zMax   tope de distancia (ZOOM_MAX, o más en pantallas estrechas)
 *
 * Devuelve { duracion (ms), angulo, en(u) } donde en(u), u de 0 a 1 en
 * tiempo lineal, da { rotX, rotY, z }. La posición sigue el círculo máximo
 * con easing cúbico; la distancia se aleja a mitad de camino tanto más
 * cuanto más largo es el salto, como un avión que sube para cruzar.
 */
export function crearVuelo(desde, hasta, zMax = ZOOM_MAX) {
  const origen = puntoMirado(desde.rotX, desde.rotY);
  const destino = { lat: hasta.lat, lon: hasta.lon };
  const angulo = anguloEntre(origen, destino);
  const duracion = duracionVuelo(angulo);
  const z0 = recortar(desde.z, ZOOM_MIN, zMax);
  const z1 = recortar(Number.isFinite(hasta.z) ? hasta.z : z0, ZOOM_MIN, zMax);
  const retroceso = Math.min(1.6, angulo * 0.55);
  const rotFinal = rotacionPara(destino.lat, destino.lon);
  const rotYFinal = desenrollar(rotFinal.rotY, desde.rotY);
  // El ángulo X del arranque se conserva aunque esté fuera de ±ROT_X_MAX
  // por redondeo: así u = 0 es exactamente el estado de partida.
  const en = (u) => {
    const e = easeInOutCubic(u);
    if (u <= 0) return { rotX: desde.rotX, rotY: desde.rotY, z: z0 };
    if (u >= 1) return { rotX: rotFinal.rotX, rotY: rotYFinal, z: z1 };
    const p = puntoDelArco(origen, destino, e);
    const r = rotacionPara(p.lat, p.lon);
    const ref = desde.rotY + (rotYFinal - desde.rotY) * e;
    const z = recortar(z0 + (z1 - z0) * e + retroceso * Math.sin(Math.PI * e), ZOOM_MIN, zMax);
    return { rotX: r.rotX, rotY: desenrollar(r.rotY, ref), z };
  };
  return { duracion, angulo, en };
}
