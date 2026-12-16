/**
 * AETHER Globe · onda de choque de un sismo, sin three.js ni DOM.
 *
 * mag   magnitud (M4,5 es el mínimo de la capa)
 * f     fase de 0 a 1 dentro de su ciclo
 * Devuelve { escala (veces el marcador), intensidad (0–1), periodoMs }.
 */
export function ondaDeChoque(mag, f) {
  const m = Math.max(0, Math.min(3.5, (Number.isFinite(mag) ? mag : 4.5) - 4.5));
  const alcance = 2.2 + m * 1.1;
  const u = Math.min(1, Math.max(0, f));
  const frente = 1 - (1 - u) ** 2.2;          // rápido al salir, frena al final
  return { escala: 0.6 + frente * (alcance - 0.6), intensidad: (1 - u) ** 1.6, periodoMs: 2000 + m * 700 };
}
