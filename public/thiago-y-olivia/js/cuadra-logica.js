// Lógica pura de "La cuadra de Abu" (Olivia, 4 años): rondas de cuidar a
// Caballito, recorrido del paseo, vestido guardado, colores dichos con su
// concordancia y pegatinas. Sin DOM: todo se prueba con vitest.
import { COLORS } from './escuela-logica.js';

export { COLORS };

export const STORE_KEY = 'tyoCuadra';
export const ACTIVITIES = [
  { id: 'cuidar', name: 'Cuidar a Caballito', intro: 'Vamos a cuidar a Caballito. Abu nos ayuda.' },
  { id: 'paseo', name: 'El paseo', intro: '¡Vamos de paseo con Caballito!' },
  { id: 'guapo', name: 'Poner guapo a Caballito', intro: 'Vamos a poner muy guapo a Caballito.' },
];

/* ---------- guardado ---------- */
export const blank = () => ({ v: 1, done: {}, levels: {}, outfit: { lazos: null, manta: null, silla: null } });
const colorIds = new Set(COLORS.map(c => c.id));
/** Vestido válido: cada parte es un color conocido o null. */
export function cleanOutfit(raw) {
  const o = { lazos: null, manta: null, silla: null };
  if (raw && typeof raw === 'object') for (const k of Object.keys(o)) if (colorIds.has(raw[k])) o[k] = raw[k];
  return o;
}
/** Convierte lo guardado a la versión actual; lo desconocido se descarta sin romper. */
export function migrate(raw) {
  const d = blank();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return d;
  for (const a of ACTIVITIES) if (raw.done?.[a.id]) d.done[a.id] = true;
  for (const l of LEVELS) if (raw.levels?.[l.id]) d.levels[l.id] = true;
  d.outfit = cleanOutfit(raw.outfit);
  return d;
}
export const hex = id => COLORS.find(c => c.id === id)?.hex ?? null;

/* ---------- 1. cuidar: 3 rondas de cepillar, comer y beber ---------- */
export const CARE_ROUNDS = 3;
export const FOODS = ['zanahoria', 'manzana', 'zanahoria'];
export function careSteps(round) {
  const food = FOODS[round % FOODS.length];
  return [
    { kind: 'cepillar', say: 'Pasa el dedo por Caballito para cepillarlo. ¡Que brille!' },
    { kind: 'comer', food, say: `Caballito tiene hambre. Lleva la ${food} a su boca.` },
    { kind: 'beber', say: 'Ahora tiene sed. Lleva el cubo de agua a su boca.' },
  ];
}
export const CARE_DONE = { cepillar: '¡Qué brillante está!', comer: '¡Ñam, ñam! ¡Qué rica!', beber: '¡Glu, glu! ¡Qué fresquita!' };

/** Cepillado: cuadrícula sobre el cuerpo; cada casilla nueva suma y frotar siempre suma un poco, así nunca se atasca. */
export function makeBrush(cols = 10, rows = 6, need = .6) {
  const cells = new Uint8Array(cols * rows);
  let fresh = 0, rub = 0;
  const api = {
    cols, rows,
    /** u, v en 0..1 dentro del cuerpo; dist = recorrido en px desde el último punto. Devuelve true si la casilla era nueva. */
    stroke(u, v, dist = 0) {
      if (u < 0 || u > 1 || v < 0 || v > 1) return false;
      rub += Math.min(dist, 80);
      const i = Math.min(rows - 1, Math.floor(v * rows)) * cols + Math.min(cols - 1, Math.floor(u * cols));
      if (cells[i]) return false;
      cells[i] = 1; fresh++;
      return true;
    },
    get progress() { return Math.min(1, fresh / (cols * rows * need) + rub / 9000); },
    get done() { return api.progress >= 1; },
  };
  return api;
}

/** ¿Lo ha soltado cerca de la boca? Generoso: radio grande para dedos pequeños. */
export const near = (x, y, tx, ty, r) => Math.hypot(x - tx, y - ty) <= r;

/* ---------- 2. el paseo ---------- */
export const LEVELS = [
  { id: 'prado', name: 'El prado', secs: 60, gap: [3.2, 4.6], kinds: ['tronco', 'charco'], sky: ['#9fe0ff', '#e9fbff'], ground: '#7fd36b' },
  { id: 'rio', name: 'El río', secs: 75, gap: [2.8, 4.0], kinds: ['tronco', 'charco', 'charco'], sky: ['#8fd0ff', '#dff4ff'], ground: '#6cc8a0' },
  { id: 'bosque', name: 'El bosque', secs: 90, gap: [2.5, 3.6], kinds: ['tronco', 'tronco', 'charco'], sky: ['#b8e6c8', '#f0fff2'], ground: '#5fae5a' },
];
export const SPEED = 1;      // unidades de recorrido por segundo a paso normal
export const JUMP = 1.1;     // segundos en el aire: margen amplio para una niña de 4 años
export const SLOW = .4;      // velocidad tras chocar
export const RECOVER = 1.4;  // segundos hasta volver a paso normal

/**
 * Recorrido de un nivel: obstáculos y herraduras en posiciones de 0 a secs.
 * Nunca hay un obstáculo en los primeros 3 s ni en los 2 últimos; entre
 * obstáculo y obstáculo siempre cabe un salto y el aterrizaje.
 */
export function course(level, rnd) {
  const L = LEVELS[level], items = [];
  let x = 3 + rnd();
  while (x < L.secs - 2) {
    items.push({ kind: L.kinds[Math.floor(rnd() * L.kinds.length)], x });
    const gap = L.gap[0] + rnd() * (L.gap[1] - L.gap[0]);
    // herradura entre dos obstáculos: a ras de suelo o en alto (sobre un salto)
    const hx = x + gap / 2;
    if (hx < L.secs - 1) items.push({ kind: 'herradura', x: hx, high: rnd() < .4 });
    x += gap;
  }
  return { length: L.secs, items };
}
/** Altura del salto (0..1) a los t segundos de empezar; 0 en el suelo. */
export const jumpHeight = t => (t < 0 || t > JUMP ? 0 : 4 * (t / JUMP) * (1 - t / JUMP));
/** Velocidad tras un choque hace `ago` segundos: frena y se recupera sola. */
export const speedAfterHit = ago => (ago >= RECOVER ? SPEED : SLOW + (SPEED - SLOW) * Math.max(0, ago) / RECOVER);
/** Choca si el obstáculo está bajo Caballito y va casi a ras de suelo. */
export const collides = (dx, height) => Math.abs(dx) < .2 && height < .2;
/** Recoge la herradura si está cerca y a la altura adecuada (las altas, saltando). */
export const grabs = (dx, height, high) => Math.abs(dx) < .35 && (high ? height > .45 : height < .6);

/* ---------- 3. poner guapo: colores dichos con su concordancia ---------- */
export const PARTS = [
  { id: 'lazos', say: 'Elige el color de los lazos de la crin.', fem: false, plural: true, noun: 'Lazos' },
  { id: 'manta', say: 'Ahora, elige el color de la manta.', fem: true, plural: false, noun: 'Manta' },
  { id: 'silla', say: 'Y ahora, el color de la silla de montar.', fem: true, plural: false, noun: 'Silla' },
];
/** rojo → roja / rojos; azul → azules; naranja, rosa → naranjas, rosas (no cambian de género). */
export function colorWord(id, fem = false, plural = false) {
  let w = id;
  if (fem && w.endsWith('o')) w = w.slice(0, -1) + 'a';
  if (plural) w += /[aeiou]$/.test(w) ? 's' : 'es';
  return w;
}
export function colorSay(partId, colorId) {
  const p = PARTS.find(x => x.id === partId);
  return `¡${p.noun} ${colorWord(colorId, p.fem, p.plural)}!`;
}

/* ---------- felicitaciones de Abu (siempre en positivo, variadas) ---------- */
export const ABU_PRAISE = [
  '¡Muy bien, Olivia! Caballito está feliz.',
  '¡Bravo, Olivia! Caballito te quiere mucho.',
  '¡Qué bien lo has hecho, Olivia! Caballito está contentísimo.',
  '¡Genial, Olivia! Eres la mejor amiga de Caballito.',
  '¡Muy bien, Olivia! Abu está muy orgulloso de ti.',
];
/** Frase de Abu para el panel n-ésimo: nunca la misma dos veces seguidas. */
export function abuPraise(n, prev = -1) {
  let i = ((n % ABU_PRAISE.length) + ABU_PRAISE.length) % ABU_PRAISE.length;
  if (i === prev) i = (i + 1) % ABU_PRAISE.length;
  return { i, text: ABU_PRAISE[i] };
}
export const CHEER = ['¡Muy bien!', '¡Bravo!', '¡Eso es!', '¡Genial!', '¡Qué bien!'];

/* ---------- pegatinas ---------- */
export const STICKER = { cuidar: 'cepillo', paseo: 'herradura', guapo: 'lazo' };
export const MID_STICKER = 'zanahoria'; // al dar la primera zanahoria
export const ALL_STICKER = 'caballito'; // al completar las tres actividades
/** Pegatinas al terminar una actividad, con `done` ya actualizado. */
export function awardsFor(id, done) {
  const out = [STICKER[id]];
  if (ACTIVITIES.every(a => done[a.id])) out.push(ALL_STICKER);
  return out;
}
