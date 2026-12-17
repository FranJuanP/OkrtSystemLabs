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

import { claseVista, formato, FRANJA_VERTICAL } from './cine-formato.js';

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
 * que no quedaría franja, un mínimo del 9 % (el rótulo tiene que caber).
 * En vertical (aspecto < 1, fuera del escritorio) no hay 2,39:1: franjas
 * finas del 8 % de la altura (cine-formato.js), con el rótulo dentro.
 */
export function franjas(ancho, alto) {
  if (ancho < alto && claseVista(ancho, alto) !== 'escritorio') return Math.round(alto * FRANJA_VERTICAL);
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

const normal = (x) => Math.atan2(Math.sin(x), Math.cos(x));
/** Punto a distancia angular α (rad) de p con rumbo θ (rad, desde el norte, al este). */
export function destino(p, rumbo, alfa) {
  const f1 = p.lat * RAD, l1 = p.lng * RAD;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(alfa) + Math.cos(f1) * Math.sin(alfa) * Math.cos(rumbo));
  const l2 = l1 + Math.atan2(Math.sin(rumbo) * Math.sin(alfa) * Math.cos(f1), Math.cos(alfa) - Math.sin(f1) * Math.sin(f2));
  return { lat: f2 / RAD, lng: normal(l2) / RAD };
}
/** Rumbo inicial (rad) de a hacia b. */
export function rumboHacia(a, b) {
  const f1 = a.lat * RAD, f2 = b.lat * RAD, dl = (b.lng - a.lng) * RAD;
  return Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl));
}
/**
 * El punto c a α de p desde el que p se ve con rumbo θ: se busca el rumbo ψ
 * de p hacia c (Newton con derivada numérica; parte del rumbo opuesto, que
 * en el ecuador ya es la solución).
 */
export function centroPara(p, rumbo, alfa) {
  const error = (psi) => normal(rumbo - rumboHacia(destino(p, psi, alfa), p));
  let psi = rumbo + Math.PI;
  for (let i = 0; i < 40; i++) {
    const e = error(psi);
    if (Math.abs(e) < 1e-12) break;
    const h = 1e-6;
    const de = normal(error(psi + h) - e) / h;
    const paso = Math.abs(de) > 1e-6 ? e / de : e;
    psi -= Math.max(-0.5, Math.min(0.5, paso));
  }
  return destino(p, psi, alfa);
}

/** Latitud máxima del centro del plano (rotX tope de camara.js con margen). */
const LAT_CENTRO_MAX = 75;
/** Distancia mínima de cámara a la que se puede bajar si a 2,4 no hay encuadre exacto. */
export const Z_MIN_EXTREMO = 1.8;

/**
 * Dónde se ve en pantalla `p` con la cámara mirando a `centro` desde z
 * (norte arriba): a la distancia angular δ y con el rumbo β de centro a p,
 * en pxDeAngulo(δ) del centro con dirección (sin β, −cos β). Null si cae
 * detrás del limbo.
 */
export function enPantalla(p, centro, z, { ancho, alto, fov }) {
  const f1 = centro.lat * RAD, f2 = p.lat * RAD, dl = (p.lng - centro.lng) * RAD;
  const cosd = Math.sin(f1) * Math.sin(f2) + Math.cos(f1) * Math.cos(f2) * Math.cos(dl);
  const delta = Math.acos(Math.max(-1, Math.min(1, cosd)));
  if (Math.cos(delta) <= 1 / z) return null;
  const focal = (alto / 2) / Math.tan((fov * RAD) / 2);
  const r = pxDeAngulo(delta, z, focal), b = rumboHacia(centro, p);
  return { x: ancho / 2 + r * Math.sin(b), y: alto / 2 - r * Math.cos(b) };
}

/**
 * suceso    { lat, lng }
 * vista     { ancho, alto, fov (grados, vertical) }
 * lado      0 o 1: tercio izquierdo o derecho (se alterna por plano)
 * →         { lat, lng, z, inclinacion (grados), objetivo: {x, y} px }
 *
 * El suceso va a un punto fuerte de los tercios del cuadro visible entre
 * franjas: el superior (izquierdo o derecho) siempre que se pueda, con la
 * distancia de 2,4–3,2 que da la inclinación más cercana a 20°. Cada
 * candidato se comprueba con la proyección exacta: lejos del ecuador (y
 * más en pantallas muy anchas, que piden más ángulo) puede no haber centro
 * que lo deje en su sitio; entonces se prueba el punto fuerte inferior del
 * mismo lado y, si hace falta, la cámara se acerca hasta Z_MIN_EXTREMO.
 */
export function encuadre(suceso, vista, lado = 0) {
  const form = formato(vista.ancho, vista.alto, vista.fov);
  return form.escritorio ? encuadreEscritorio(suceso, vista, lado) : encuadreAdaptado(suceso, vista, lado, form);
}

/** El encuadre de siempre (escritorio): sin cambios, lo vigila camara-escritorio.test.mjs. */
function encuadreEscritorio(suceso, vista, lado) {
  const { ancho, alto, fov } = vista;
  const f = franjas(ancho, alto);
  const h = alto - 2 * f;
  const focal = (alto / 2) / Math.tan((fov * RAD) / 2);
  let mejor = null;
  for (const fila of [1 / 3, 2 / 3]) {
    const objetivo = { x: ancho * (lado ? 2 / 3 : 1 / 3), y: f + h * fila };
    const dx = objetivo.x - ancho / 2, dy = objetivo.y - alto / 2;
    const d = Math.hypot(dx, dy);
    // Con el norte arriba, el rumbo θ sale a la pantalla como (sin θ, −cos θ).
    const rumbo = Math.atan2(dx, -dy);
    for (let z = Z_MIN_EXTREMO; z <= Z_MAX + 1e-9; z += 0.02) {
      const a = anguloDePx(d, z, focal) / RAD;
      if (!(a > 0)) continue;
      const centro = centroPara(suceso, rumbo, a * RAD);
      if (Math.abs(centro.lat) > LAT_CENTRO_MAX) continue;
      const en = enPantalla(suceso, centro, z, vista);
      if (!en) continue;
      const error = Math.hypot(en.x - objetivo.x, en.y - objetivo.y);
      const fuera = a < INCLINACION_MIN ? INCLINACION_MIN - a : a > INCLINACION_MAX ? a - INCLINACION_MAX : 0;
      const coste = (error > 1 ? 1000 + error * 10 : error) + fuera * 10 + Math.abs(a - 20)
        + (z < Z_MIN ? 40 + (Z_MIN - z) * 100 : 0) + (fila > 0.5 ? 60 : 0);
      if (!mejor || coste < mejor.coste) mejor = { coste, z, a, centro, objetivo };
    }
  }
  if (!mejor) {
    // Sin candidato (no debería pasar): de frente, como un vuelo normal.
    return { lat: Math.max(-LAT_CENTRO_MAX, Math.min(LAT_CENTRO_MAX, suceso.lat)), lng: suceso.lng, z: Z_MAX, inclinacion: 0, objetivo: { x: ancho / 2, y: alto / 2 } };
  }
  return { lat: mejor.centro.lat, lng: mejor.centro.lng, z: +mejor.z.toFixed(2), inclinacion: mejor.a, objetivo: mejor.objetivo };
}

/**
 * Altura del suceso en vertical, en fracción de la pantalla: algo por encima
 * del centro (del 40 al 45 %), con el panel debajo. Cerca del centro del
 * disco se ve de frente: ángulo de visión (inclinación más el ángulo con
 * que lo ve la cámara) por debajo de 25°. Si no hay encuadre exacto (lejos
 * del ecuador), en el centro y, si tampoco, algo por debajo.
 */
export const FILA_VERTICAL = 0.425;
export const FILAS_VERTICAL_RESERVA = [0.5, 0.56];

/**
 * Encuadre en móvil y tableta (cine-formato.js). La distancia sale de la
 * geometría: plano medio con el planeta en F_PLANO_MIN–F_PLANO_MAX del
 * campo menor (preferida F_PLANO), y si no hay encuadre exacto, hasta
 * F_PLANO_EXTREMO.
 *   horizontal  como en escritorio: punto fuerte de los tercios, el
 *               superior si se puede, inclinación cerca de 20°.
 *   vertical    en el centro horizontal y algo por encima del centro de
 *               la pantalla (FILA_VERTICAL), visto casi de frente
 *               (ángulo de visión < 25°), con el panel debajo.
 */
function encuadreAdaptado(suceso, vista, lado, form) {
  const { ancho, alto, fov } = vista;
  const f = franjas(ancho, alto);
  const h = alto - 2 * f;
  const focal = (alto / 2) / Math.tan((fov * RAD) / 2);
  const zp = form.zPlano;
  const objetivos = form.vertical
    ? [{ x: ancho / 2, y: alto * FILA_VERTICAL, pena: 0 }, ...FILAS_VERTICAL_RESERVA.map((k, i) => ({ x: ancho / 2, y: alto * k, pena: 60 * (i + 1) }))]
    : [{ x: ancho * (lado ? 2 / 3 : 1 / 3), y: f + h / 3, pena: 0 }, { x: ancho * (lado ? 2 / 3 : 1 / 3), y: f + (2 * h) / 3, pena: 60 }];
  const paso = (zp.max - zp.extremo) / 80;
  let mejor = null;
  for (const o of objetivos) {
    const objetivo = { x: o.x, y: o.y };
    const dx = objetivo.x - ancho / 2, dy = objetivo.y - alto / 2;
    const d = Math.hypot(dx, dy);
    const rumbo = Math.atan2(dx, -dy);
    for (let z = zp.extremo; z <= zp.max + 1e-9; z += paso) {
      const a = anguloDePx(d, z, focal) / RAD;
      if (!(a > 0)) continue;
      const centro = centroPara(suceso, rumbo, a * RAD);
      if (Math.abs(centro.lat) > LAT_CENTRO_MAX) continue;
      const en = enPantalla(suceso, centro, z, vista);
      if (!en) continue;
      const error = Math.hypot(en.x - objetivo.x, en.y - objetivo.y);
      const coste = (error > 1 ? 1000 + error * 10 : error)
        + (form.vertical ? 0 : Math.abs(a - 20))
        + (Math.abs(z - zp.preferida) / zp.preferida) * (form.vertical ? 100 : 20)
        + (z < zp.min ? 40 + ((zp.min - z) / zp.min) * 400 : 0) + o.pena;
      if (!mejor || coste < mejor.coste) mejor = { coste, z, a, centro, objetivo };
    }
  }
  if (!mejor) {
    return { lat: Math.max(-LAT_CENTRO_MAX, Math.min(LAT_CENTRO_MAX, suceso.lat)), lng: suceso.lng, z: +zp.preferida.toFixed(2), inclinacion: 0, objetivo: { x: ancho / 2, y: alto / 2 } };
  }
  return { lat: mejor.centro.lat, lng: mejor.centro.lng, z: +mejor.z.toFixed(2), inclinacion: mejor.a, objetivo: mejor.objetivo };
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

