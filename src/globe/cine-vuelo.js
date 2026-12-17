/**
 * AETHER Globe · vuelo de cámara entre planos de CINE, sin three.js ni DOM.
 *
 * La cámara está fija en +Z mirando al origen y lo que gira es el globo
 * (camara.js). En el uso normal su orientación son dos ángulos de Euler
 * (rotX, rotY, orden XYZ), con el norte siempre arriba. Para el vuelo de
 * CINE eso no vale: un círculo máximo que pasa cerca de un polo hace girar
 * rotY media vuelta en un instante (el «gimbal flip»). Aquí la orientación
 * del vuelo es una matriz de rotación completa:
 *
 *   M(u) = Rz(giro(s) + alabeo(s)) · M0 · Rgc(s·ω)ᵀ · Ry(δ(u))
 *
 *   Rgc   lleva el punto mirado de inicio al de llegada por el círculo
 *         máximo (slerp de la dirección de cámara): el «arriba» viaja con
 *         él por transporte paralelo, sin depender de latitud ni longitud.
 *   giro  lo que le falta a ese «arriba» transportado para llegar con el
 *         norte arriba; se reparte a lo largo del vuelo, suave.
 *   alabeo ligero (≤ 4°) hacia el lado del recorrido, 0 al salir y al llegar.
 *   δ     la deriva de los planos (giro en rotY): sale con la velocidad de
 *         la deriva del plano que acaba y entra con la del siguiente
 *         (términos de Hermite, nulos en los extremos).
 *
 * La altura (distancia de la cámara) sube y baja en arco, con un pico
 * proporcional a la distancia angular: entre vecinos apenas sube; a las
 * antípodas llega a ALTURA_ANTIPODAS, con todo el planeta en el encuadre.
 * Fuera del escritorio el pico (opción `pico`) sale de la geometría de la
 * vista (cine-formato.js, F_PICO): en vertical el planeta entero cabe a lo ancho.
 *
 * u es el tiempo del vuelo (0..1) y s = suavizado(u) el avance por el arco
 * (quíntica: velocidad y aceleración nulas en los extremos, sin tirones).
 * Matrices 3×3 por filas en arrays de 9; v_mundo = M · v_modelo, como
 * Object3D.matrix de three.js con rotation.order 'XYZ'.
 */

export const VUELO_CINE_MIN_MS = 2500;
export const VUELO_CINE_MAX_MS = 4500;
/** Distancia de cámara en el pico de un vuelo a las antípodas (radio 1). */
export const ALTURA_ANTIPODAS = 4.5;
/** Alabeo máximo en curva, en radianes (4°). */
export const ALABEO_MAX = 4 * Math.PI / 180;

const recortar = (x, a, b) => Math.max(a, Math.min(b, x));

// ── Álgebra mínima de 3×3 ─────────────────────────────────────────────
export function mult(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  }
  return r;
}
export const traspuesta = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
const rx = (t) => { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const ry = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rz = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
/** Giro de ángulo t alrededor del eje unitario e (Rodrigues). */
function rodrigues([x, y, z], t) {
  const c = Math.cos(t), s = Math.sin(t), k = 1 - c;
  return [
    c + x * x * k, x * y * k - z * s, x * z * k + y * s,
    y * x * k + z * s, c + y * y * k, y * z * k - x * s,
    z * x * k - y * s, z * y * k + x * s, c + z * z * k,
  ];
}
const aplicar = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norma = (a) => Math.hypot(a[0], a[1], a[2]);
const unitario = (a) => { const n = norma(a); return [a[0] / n, a[1] / n, a[2] / n]; };

/** Orientación del globo para rotation (rotX, rotY, 0) en orden XYZ. */
export const matrizEuler = (rotX, rotY) => mult(rx(rotX), ry(rotY));
/** Punto del globo (modelo) que queda de frente a la cámara: Mᵀ·ẑ. */
export const mirado = (m) => [m[6], m[7], m[8]];
/** Dirección del globo (modelo) que se ve hacia arriba en pantalla: Mᵀ·ŷ. */
export const arribaPantalla = (m) => [m[3], m[4], m[5]];

/** Los (rotX, rotY) de Euler que miran al mismo punto (sin el giro). */
export function eulerMirando(m, rotYCerca = 0) {
  const d = mirado(m);
  const rotX = Math.asin(recortar(d[1], -1, 1));
  const y = Math.atan2(-d[0], d[2]);
  // El equivalente de y más cercano a rotYCerca (la deriva acumula vueltas).
  const dos = 2 * Math.PI;
  const rotY = rotYCerca + (((y - rotYCerca) % dos) + dos + Math.PI) % dos - Math.PI;
  return { rotX, rotY };
}

/** Ángulo de la rotación relativa entre dos orientaciones (radianes). */
export function anguloEntreOrientaciones(a, b) {
  const r = mult(b, traspuesta(a));
  return Math.acos(recortar((r[0] + r[4] + r[8] - 1) / 2, -1, 1));
}

// ── Tiempo y altura ───────────────────────────────────────────────────
/** Quíntica de entrada y salida (velocidad y aceleración nulas en 0 y 1). */
export function suavizado(u) {
  const t = recortar(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
/** Duración del vuelo según la distancia angular ω (radianes, 0..π). */
export function duracionVueloCine(omega) {
  return VUELO_CINE_MIN_MS + (VUELO_CINE_MAX_MS - VUELO_CINE_MIN_MS) * recortar(omega / Math.PI, 0, 1);
}
/** Lo que sube el arco sobre la recta entre z0 y z1 a mitad de vuelo. */
export function subidaArco(z0, z1, omega, pico = ALTURA_ANTIPODAS) {
  const medio = (z0 + z1) / 2;
  return Math.max(0, pico - medio) * recortar(omega / Math.PI, 0, 1);
}

// Bases de Hermite para las velocidades de los extremos (nulas en 0 y 1).
const h10 = (u) => u * u * u - 2 * u * u + u;
const h11 = (u) => u * u * u - u * u;

/**
 * Plan de vuelo de `ini` a `fin` ({ rotX, rotY, z }). velIni y velFin son
 * las velocidades de la deriva al salir y al llegar ({ rotY, z } por ms).
 * Devuelve { duracion, omega, subida, en(u) } y en(u) da { m, z, s, rotX,
 * rotY }: la matriz del globo, la distancia de la cámara, el avance por el
 * arco y los ángulos de Euler equivalentes (para quien lea rotX/rotY).
 */
export function crearVueloCine(ini, fin, { velIni = null, velFin = null, pico = ALTURA_ANTIPODAS } = {}) {
  const v0 = { rotY: (velIni && velIni.rotY) || 0, z: (velIni && velIni.z) || 0 };
  const v1 = { rotY: (velFin && velFin.rotY) || 0, z: (velFin && velFin.z) || 0 };
  const m0 = matrizEuler(ini.rotX, ini.rotY);
  const m1 = matrizEuler(fin.rotX, fin.rotY);
  const d0 = mirado(m0), d1 = mirado(m1);
  const omega = Math.acos(recortar(punto(d0, d1), -1, 1));
  // Eje del círculo máximo. Si los puntos coinciden no hay arco; si son
  // antípodas, cualquier círculo vale: se sale hacia arriba de la pantalla.
  let eje = cruz(d0, d1);
  if (norma(eje) < 1e-9) eje = cruz(d0, arribaPantalla(m0));
  eje = unitario(eje);
  const rgcFin = rodrigues(eje, omega);
  // Giro que le falta al «arriba» transportado para llegar con el norte arriba.
  const resto = mult(m1, mult(rgcFin, traspuesta(m0)));
  const giro = Math.atan2(resto[3], resto[0]);
  // Alabeo hacia el lado al que se sale en pantalla (componente horizontal
  // del recorrido), más leve en los saltos cortos.
  const salida = aplicar(m0, cruz(eje, d0));
  const lateral = Math.hypot(salida[0], salida[1]) > 1e-9 ? salida[0] / Math.hypot(salida[0], salida[1]) : 0;
  const alabeo = -ALABEO_MAX * lateral * recortar(omega / 0.6, 0, 1);
  const duracion = duracionVueloCine(omega);
  const subida = subidaArco(ini.z, fin.z, omega, Number.isFinite(pico) ? pico : ALTURA_ANTIPODAS);

  let rotYPrevia = ini.rotY;
  function en(uEntrada) {
    const u = recortar(uEntrada, 0, 1);
    const s = suavizado(u);
    const delta = duracion * (v0.rotY * h10(u) + v1.rotY * h11(u));
    const m = mult(rz(giro * s + alabeo * Math.sin(Math.PI * s)), mult(m0, mult(traspuesta(rodrigues(eje, s * omega)), ry(delta))));
    const z = ini.z + (fin.z - ini.z) * s + 4 * s * (1 - s) * subida + duracion * (v0.z * h10(u) + v1.z * h11(u));
    const e = u >= 1 ? { rotX: fin.rotX, rotY: fin.rotY } : eulerMirando(m, rotYPrevia);
    rotYPrevia = e.rotY;
    return { m, z, s, rotX: e.rotX, rotY: e.rotY };
  }
  return { duracion, omega, subida, giro, alabeo, en };
}
