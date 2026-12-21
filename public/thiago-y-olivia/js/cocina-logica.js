// Lógica pura de "La cocina de la Abu" (Olivia, 4 años): los pasos de las
// magdalenas, remover en círculos, la mesa con imán, fregar los platos y las
// pegatinas. Sin DOM: todo se prueba con vitest.
import { COLORS } from './escuela-logica.js';
import { colorWord } from './cuadra-logica.js';

export { COLORS, colorWord };

export const STORE_KEY = 'tyoCocina';
export const ACTIVITIES = [
  { id: 'magdalenas', name: 'Hacemos magdalenas', intro: '¡Vamos a hacer magdalenas! Yo te ayudo.' },
  { id: 'mesa', name: 'Ponemos la mesa', intro: 'Vamos a poner la mesa para comer todos juntos.' },
  { id: 'fregar', name: 'Fregamos los platos', intro: 'Ahora fregamos los platos. ¡Con muchas pompas!' },
];

/* ---------- guardado ---------- */
export const blank = () => ({ v: 1, done: {} });
/** Convierte lo guardado a la versión actual; lo desconocido se descarta sin romper. */
export function migrate(raw) {
  const d = blank();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return d;
  for (const a of ACTIVITIES) if (raw.done?.[a.id]) d.done[a.id] = true;
  return d;
}
export const hex = id => COLORS.find(c => c.id === id)?.hex ?? null;
export const near = (x, y, tx, ty, r) => Math.hypot(x - tx, y - ty) <= r;

/* ---------- 1. magdalenas ---------- */
export const EGGS = 3;
export const NUMBERS = ['¡Uno!', '¡Dos!', '¡Tres!'];
/** Lo que dice la voz al caer cada huevo en el bol (n = huevos ya echados, 1..EGGS). */
export const eggCount = n => NUMBERS[Math.max(0, Math.min(NUMBERS.length, n) - 1)];
export const BAKE_STEPS = [
  { kind: 'harina', say: 'Primero, la harina. Lleva la harina al bol.' },
  { kind: 'huevos', say: 'Ahora, los huevos. Lleva los tres huevos al bol, uno a uno. ¡Contamos juntas!' },
  { kind: 'remover', say: 'Remueve con el dedo haciendo círculos, así, dando vueltas.' },
  { kind: 'horno', say: '¡Cuidado, el horno quema! Esto lo hago yo.' },
  { kind: 'decorar', say: '¡Ya están! Vamos a ponerles fideos de colores. Toca un color.' },
];
export const BAKE_DONE = { harina: '¡Muy bien! La harina, dentro.', huevos: '¡Tres huevos!', remover: '¡Qué masa tan rica!' };
export const OVEN_MS = 5000; // espera corta, con el reloj del horno a la vista
export const OVEN_LINE = '¡Cuidado, el horno quema! Esto lo hago yo.';
export const ovenLeft = elapsed => Math.max(0, Math.min(1, 1 - elapsed / OVEN_MS));

/**
 * Remover: cuenta las vueltas que da el dedo alrededor del centro del bol.
 * Cualquier movimiento dentro del bol suma un poco, así nunca se atasca.
 * move(x, y) en coordenadas relativas al centro y normalizadas al radio.
 */
export function makeStir(turns = 3) {
  const need = turns * Math.PI * 2;
  let prev = null, total = 0, rub = 0, way = 0;
  const api = {
    get progress() { return Math.min(1, (total + rub * .5) / need); },
    get done() { return api.progress >= 1; },
    move(x, y) {
      const r = Math.hypot(x, y);
      if (r > 1.25) { prev = null; return 0; }
      const a = Math.atan2(y, x);
      let d = 0;
      if (prev) {
        let s = a - prev.a;
        if (s > Math.PI) s -= Math.PI * 2;
        if (s < -Math.PI) s += Math.PI * 2;
        if (r < .12 || prev.r < .12) s = 0; // en el centro el ángulo no dice nada
        // solo cuenta seguir girando hacia el mismo lado: ir y venir no es dar vueltas
        const w = Math.sign(s);
        if (w && w === way) { d = Math.min(Math.abs(s), .8); total += d; }
        if (w) way = w;
        rub += Math.min(Math.hypot(x - prev.x, y - prev.y), .5) * .4;
      }
      prev = { a, r, x, y };
      return d;
    },
    lift() { prev = null; way = 0; },
  };
  return api;
}

/** Decorar: 4 magdalenas; cada toque de color decora la que toca (la siguiente sin fideos). */
export const CUPCAKES = 4;
export const sprinkleSay = colorId => `¡Fideos ${colorWord(colorId, false, true)}!`;
export function nextBare(decor, from = 0) {
  for (let k = 0; k < decor.length; k++) { const i = (from + k) % decor.length; if (!decor[i]) return i; }
  return -1;
}

/* ---------- 2. poner la mesa ---------- */
export const SEATS = [
  { who: 'tomasa', name: 'la Abu' },
  { who: 'abu', name: 'Abu' },
  { who: 'olivia', name: 'Olivia' },
  { who: 'thiago', name: 'Thiago' },
];
export const TABLEWARE = [
  { id: 'plato', one: 'el plato', many: 'los platos', say: 'Primero, los platos. Lleva cada plato a su sitio.' },
  { id: 'vaso', one: 'el vaso', many: 'los vasos', say: 'Ahora, los vasos.' },
  { id: 'tenedor', one: 'el tenedor', many: 'los tenedores', say: 'Ahora, los tenedores.' },
  { id: 'cuchara', one: 'la cuchara', many: 'las cucharas', say: 'Y ahora, las cucharas.' },
];
/** Los 16 huecos de la mesa: { seat, kind }. */
export const slots = () => SEATS.flatMap((s, seat) => TABLEWARE.map(t => ({ seat, kind: t.id, filled: false })));
/** Imán: el hueco libre de ese tipo más cercano a (x, y) dentro de `radius`, o -1. `pos(i)` da [x, y] del hueco i. */
export function snapTo(x, y, kind, list, pos, radius) {
  let best = -1, bd = radius;
  list.forEach((s, i) => {
    if (s.filled || s.kind !== kind) return;
    const [sx, sy] = pos(i), d = Math.hypot(x - sx, y - sy);
    if (d <= bd) { bd = d; best = i; }
  });
  return best;
}
/** El primer hueco libre de ese tipo (para cuando un toque basta, tras la pista). */
export const firstFree = (kind, list) => list.findIndex(s => !s.filled && s.kind === kind);
/** Lo que dice la voz al dejar una pieza: «¡El plato de Thiago!». */
export function placeSay(kind, seat) {
  const t = TABLEWARE.find(x => x.id === kind), name = SEATS[seat].name;
  const one = t.one[0].toUpperCase() + t.one.slice(1);
  return `¡${one} de ${name}!`;
}
export const SEATED = '¡La mesa está lista! Nos sentamos todos: la Abu, Abu, Olivia y Thiago.';

/* ---------- 3. fregar ---------- */
export const PLATES = 5;
export const RACKS = ['rojo', 'azul', 'amarillo'];
/** Colores de los 5 platos: los tres escurridores salen, y nunca dos seguidos iguales. */
export function plateColors(rnd = Math.random) {
  for (;;) {
    const out = [...RACKS];
    while (out.length < PLATES) out.push(RACKS[Math.floor(rnd() * RACKS.length)]);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    if (out.every((c, i) => i === 0 || c !== out[i - 1])) return out;
  }
}
/**
 * Manchas de un plato: posiciones (u, v en -1..1 dentro del plato) que se
 * van con el dedo. Frotar en cualquier sitio del plato limpia un poco todas,
 * así nunca se atasca.
 */
export function makeStains(n = 4, rnd = Math.random) {
  const stains = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rnd() * .8, r = .25 + rnd() * .4;
    stains.push({ u: Math.cos(a) * r, v: Math.sin(a) * r, dirt: 1, size: .22 + rnd() * .1 });
  }
  const api = {
    stains,
    /** El dedo pasa por (u, v) habiendo recorrido `dist` (en radios del plato). */
    rub(u, v, dist) {
      if (Math.hypot(u, v) > 1.1) return false;
      const d = Math.min(dist, .4);
      let hit = false;
      for (const s of stains) {
        const near = Math.hypot(u - s.u, v - s.v) < s.size + .18;
        if (near && s.dirt > 0) hit = true;
        s.dirt = Math.max(0, s.dirt - d * (near ? 1.1 : .08));
      }
      return hit;
    },
    get progress() { return 1 - stains.reduce((t, s) => t + s.dirt, 0) / stains.length; },
    get done() { return stains.every(s => s.dirt <= .05); },
  };
  return api;
}
export const RACK_SAY = c => `Al escurridor ${colorWord(c)}.`;
export const WASH_STEPS = {
  frotar: 'Frota el plato con la esponja hasta quitar las manchas.',
  aclarar: '¡Limpio! Ahora toca el grifo para aclararlo.',
  escurrir: c => `Lleva el plato al escurridor ${colorWord(c)}.`,
};

/* ---------- felicitaciones de la Abu (siempre en positivo, variadas) ---------- */
export const ABU_PRAISE = [
  '¡Qué bien me ayudas, Olivia!',
  '¡Muy bien, Olivia! Eres una cocinera estupenda.',
  '¡Bravo, Olivia! Qué bien lo hemos hecho juntas.',
  '¡Qué bien me ayudas, Olivia! Te doy un beso muy grande.',
  '¡Genial, Olivia! La Abu está muy contenta.',
];
/** Frase de la Abu para el panel n-ésimo: nunca la misma dos veces seguidas. */
export function abuPraise(n, prev = -1) {
  let i = ((n % ABU_PRAISE.length) + ABU_PRAISE.length) % ABU_PRAISE.length;
  if (i === prev) i = (i + 1) % ABU_PRAISE.length;
  return { i, text: ABU_PRAISE[i] };
}
export const CHEER = ['¡Muy bien!', '¡Bravo!', '¡Eso es!', '¡Genial!', '¡Qué bien!'];

/* ---------- pegatinas ---------- */
export const STICKER = { magdalenas: 'magdalena', mesa: 'plato', fregar: 'delantal' };
export const MID_STICKER = 'batidor'; // al terminar de remover la masa
export const ALL_STICKER = 'horno';   // la Abu con el horno: las tres actividades
/** Pegatinas al terminar una actividad, con `done` ya actualizado. */
export function awardsFor(id, done) {
  const out = [STICKER[id]];
  if (ACTIVITIES.every(a => done[a.id])) out.push(ALL_STICKER);
  return out;
}
