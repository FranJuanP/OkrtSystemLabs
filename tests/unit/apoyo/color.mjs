/**
 * Ciencia del color para las pruebas de la paleta del globo.
 *
 * - sRGB ⇄ lineal y CIEDE2000 (Sharma, Wu y Dalal 2005).
 * - Simulación de deuteranopía y protanopía de Machado, Oliveira y Fernandes
 *   (2009), severidad 1, aplicada en RGB lineal.
 * - AgX, Neutral y ACES copiados de three r186
 *   (ShaderChunk/tonemapping_pars_fragment.glsl.js), para saber qué le pasa
 *   a un color de categoría al atravesar el pase de salida del globo.
 *
 * No hay otra copia de la simulación en el repositorio: la de la paleta
 * (src/globe/categorias.js) se hizo fuera. Esta se calibra en la prueba
 * reproduciendo la cifra que documenta esa paleta (ΔE00 mínimo 10,8).
 */
export const hexARgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const aLineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const aSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const mul = (m, v) => m.map((f) => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]);
// three escribe las mat3 por columnas; aquí van ya por filas.
const tr = (m) => [0, 1, 2].map((i) => m.map((c) => c[i]));

export const MACHADO = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
/** Color lineal tal como lo vería esa visión (lineal, recortado a [0,1]). */
export const simular = (lin, vision) => mul(MACHADO[vision], lin).map((x) => Math.min(1, Math.max(0, x)));

export function linALab(lin) {
  const [r, g, b] = lin;
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

export function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const ap1 = a1 * (1 + G), ap2 = a2 * (1 + G);
  const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const h = (b, a) => { if (b === 0 && a === 0) return 0; const x = Math.atan2(b, a) / rad; return x < 0 ? x + 360 : x; };
  const hp1 = h(b1, ap1), hp2 = h(b2, ap2);
  const dL = L2 - L1, dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) { dh = hp2 - hp1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(dh * rad / 2);
  const Lm = (L1 + L2) / 2, Cpm = (Cp1 + Cp2) / 2;
  let hm = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) <= 180) hm /= 2;
    else hm = hp1 + hp2 < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad)
    + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const dTh = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const Sl = 1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2);
  const Sc = 1 + 0.045 * Cpm, Sh = 1 + 0.015 * Cpm * T;
  const Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

/** Tono (grados, 0-360) en CIELAB de un color lineal. */
export function tono(lin) { const [, a, b] = linALab(lin); const x = Math.atan2(b, a) * 180 / Math.PI; return x < 0 ? x + 360 : x; }

const SRGB_A_2020 = tr([[0.6274, 0.0691, 0.0164], [0.3293, 0.9195, 0.0880], [0.0433, 0.0113, 0.8956]]);
const DE_2020_A_SRGB = tr([[1.6605, -0.1246, -0.0182], [-0.5876, 1.1329, -0.1006], [-0.0728, -0.0083, 1.1187]]);
const AGX_IN = tr([[0.856627153315983, 0.137318972929847, 0.11189821299995], [0.0951212405381588, 0.761241990602591, 0.0767994186031903], [0.0482516061458583, 0.101439036467562, 0.811302368396859]]);
const AGX_OUT = tr([[1.1271005818144368, -0.1413297634984383, -0.14132976349843826], [-0.11060664309660323, 1.157823702216272, -0.11060664309660294], [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405]]);

export function agx(lin, exposicion = 1) {
  let c = lin.map((x) => x * exposicion);
  c = mul(AGX_IN, mul(SRGB_A_2020, c));
  c = c.map((x) => Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / (4.026069 + 12.47393))));
  c = c.map((x) => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; });
  c = mul(AGX_OUT, c).map((x) => Math.max(0, x) ** 2.2);
  return mul(DE_2020_A_SRGB, c).map((x) => Math.min(1, Math.max(0, x)));
}

export function neutral(lin, exposicion = 1) {
  let c = lin.map((x) => x * exposicion);
  const x = Math.min(...c);
  const off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c = c.map((v) => v - off);
  const pico = Math.max(...c);
  const ini = 0.76;
  if (pico < ini) return c;
  const d = 1 - ini;
  const nuevo = 1 - d * d / (pico + d - ini);
  c = c.map((v) => v * nuevo / pico);
  const g = 1 - 1 / (0.15 * (pico - nuevo) + 1);
  return c.map((v) => v + (nuevo - v) * g);
}

/** Tono en OKLab (Ottosson 2020), más uniforme que CIELAB en azules y violetas. */
export function tonoOk([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  const x = Math.atan2(bb, a) * 180 / Math.PI;
  return x < 0 ? x + 360 : x;
}
