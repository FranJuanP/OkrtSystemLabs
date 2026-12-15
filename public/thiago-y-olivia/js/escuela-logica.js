// Lógica pura de la Escuela de Olivia (4 años): rondas de colores, contar y
// letras. Todo se dice por voz; los textos de aquí son lo que se pronuncia.

export const COLORS = [
  { id: 'rojo', hex: '#ff3b4e' }, { id: 'azul', hex: '#2f7bff' }, { id: 'amarillo', hex: '#ffd21f' },
  { id: 'verde', hex: '#2fc45a' }, { id: 'naranja', hex: '#ff8a1f' }, { id: 'morado', hex: '#9b59ff' }, { id: 'rosa', hex: '#ff6fb5' },
];

export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(arr, rnd) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- colores ---------- */
export const COLOR_ROUNDS = 5;
/** Ronda r (0..4): 3 globos al principio y hasta 5 al final; nunca repite el objetivo anterior. */
export function colorRound(r, rnd, prev) {
  const n = Math.min(5, 3 + Math.floor(r / 2));
  const pool = COLORS.filter(c => c.id !== prev);
  const target = pool[Math.floor(rnd() * pool.length)];
  const others = shuffle(COLORS.filter(c => c.id !== target.id), rnd).slice(0, n - 1);
  return { target, balloons: shuffle([target, ...others], rnd), say: `Toca el globo ${target.id}.` };
}

/* ---------- contar ---------- */
export const COUNT_RANGES = [[1, 3], [2, 5], [3, 7], [4, 9], [6, 10]];
export const NUMBERS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
export function countRound(r, rnd, prev) {
  const [lo, hi] = COUNT_RANGES[Math.min(r, COUNT_RANGES.length - 1)];
  let n;
  do n = lo + Math.floor(rnd() * (hi - lo + 1)); while (n === prev && hi > lo);
  const opts = new Set([n]);
  while (opts.size < 3) {
    const d = n + (rnd() < .5 ? -1 : 1) * (1 + Math.floor(rnd() * 2));
    if (d >= 1 && d <= 10) opts.add(d);
  }
  return { n, options: [...opts].sort((a, b) => a - b), say: '¿Cuántos gatitos hay?' };
}
/** Lo que se dice al contar en voz alta: "uno, dos, tres. ¡Tres gatitos!" */
export function countAloud(n) {
  const list = NUMBERS.slice(1, n + 1).join(', ');
  if (n === 1) return 'uno. ¡Un gatito!';
  return `${list}. ¡${NUMBERS[n][0].toUpperCase() + NUMBERS[n].slice(1)} gatitos!`;
}

/* ---------- letras: primero las vocales, luego la O de Olivia y la T de Thiago ---------- */
export const LETTER_ROUNDS = [
  { letter: 'A', word: 'árbol', pic: 'arbol', from: 'AEIOU' },
  { letter: 'E', word: 'estrella', pic: 'estrella', from: 'AEIOU' },
  { letter: 'I', word: 'iglú', pic: 'iglu', from: 'AEIOU' },
  { letter: 'O', word: 'oso', pic: 'oso', from: 'AEIOU' },
  { letter: 'U', word: 'uvas', pic: 'uvas', from: 'AEIOU' },
  { letter: 'O', word: 'Olivia', pic: 'olivia', from: 'OTAE' },
  { letter: 'T', word: 'Thiago', pic: 'thiago', from: 'TOIU' },
];
export const VOWELS_DONE = 5; // tras la quinta ronda se gana la pegatina de las vocales
export function letterRound(r, rnd) {
  const L = LETTER_ROUNDS[r];
  const others = shuffle([...L.from].filter(x => x !== L.letter), rnd).slice(0, 2);
  const say = L.pic === 'olivia' ? 'Olivia empieza por O. ¿Dónde está la O?'
    : L.pic === 'thiago' ? 'Thiago empieza por T. ¿Dónde está la T?'
      : `${L.letter} de ${L.word}. ¿Dónde está la ${L.letter}?`;
  return { ...L, options: shuffle([L.letter, ...others], rnd), say };
}

/* ---------- frases (siempre en positivo) ---------- */
export const PRAISE = ['¡Muy bien, Olivia!', '¡Bravo!', '¡Lo has encontrado!', '¡Qué lista eres!', '¡Genial, Olivia!'];
export const retryColor = (picked, target) => `Ese es el ${picked}. ¡Busca el ${target}!`;
export const retryLetter = (picked, target) => `Esa es la ${picked}. ¡Busca la ${target}!`;
export const ACTIVITIES = [
  { id: 'colores', name: 'Los colores', intro: 'Vamos a jugar con los globos de colores.' },
  { id: 'contar', name: 'Contar gatitos', intro: 'Vamos a contar gatitos del uno al diez.' },
  { id: 'letras', name: 'Las letras', intro: 'Vamos a aprender las letras.' },
];
