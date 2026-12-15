// Operaciones de cálculo de los mundos de Thiago (lógica pura, sin DOM).
//  - Universo del cubo, "Cálculo extremo": 4 niveles adaptativos y rondas de 8
//    que mezclan sumas, restas, productos y divisiones o raíces.
//  - Templo del dragón, prueba 2: a × b + c con tres respuestas verosímiles.

const pick = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
export const fmt = v => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/* ---------------- Cálculo extremo ---------------- */
export const LEVELS = 4;
export const START_LEVEL = 1;
export const KINDS = ['suma', 'resta', 'producto', 'raiz']; // en el nivel 0, "raiz" es la división inversa de las tablas
const DIGITS = [3, 4, 5, 6];
const ROOT_RANGE = [null, [2, 10], [8, 20], [12, 30]]; // raíces exactas hasta 100, 400 y 900

/** Nivel siguiente: sube al acertar y baja al fallar, entre 0 y 3. */
export const nextLevel = (level, right) => Math.max(0, Math.min(LEVELS - 1, level + (right ? 1 : -1)));

/** Orden de una ronda de 8: cada tipo dos veces, mezclados y sin repetir seguidos. */
export function roundPlan(rnd = Math.random) {
  for (;;) {
    const p = [...KINDS, ...KINDS];
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    if (p.every((k, i) => !i || p[i - 1] !== k)) return p;
  }
}

const nDigits = (rnd, d) => pick(rnd, 10 ** (d - 1), 10 ** d - 1);

/** Pregunta: [texto, respuesta, pista, tipo]. */
export function mathQuestion(level, kind, rnd = Math.random) {
  const l = Math.max(0, Math.min(LEVELS - 1, level));
  if (kind === 'suma' || kind === 'resta') {
    const d = DIGITS[l];
    let a = nDigits(rnd, d), b = nDigits(rnd, d);
    if (kind === 'suma') {
      return [fmt(a) + ' + ' + fmt(b), a + b, 'Suma por columnas desde las unidades. Si una columna pasa de 9, te llevas una a la siguiente.', kind];
    }
    if (a < b) [a, b] = [b, a];
    if (a === b) a += 1;
    return [fmt(a) + ' − ' + fmt(b), a - b, 'Resta por columnas desde las unidades. Si arriba hay menos, pide una prestada a la cifra de al lado.', kind];
  }
  if (kind === 'producto') {
    if (l === 0) {
      const a = pick(rnd, 2, 10), b = pick(rnd, 2, 10);
      return [a + ' × ' + b, a * b, 'Es la tabla del ' + b + ': cuenta de ' + b + ' en ' + b + ', ' + a + ' veces.', kind];
    }
    if (l === 3) {
      const a = pick(rnd, 11, 99), b = pick(rnd, 11, 99), t = b - (b % 10), u = b % 10;
      const hint = u ? 'Parte el ' + b + ' en ' + t + ' y ' + u + ': haz ' + a + ' × ' + t + ' y ' + a + ' × ' + u + ', y suma los dos.' : 'Haz ' + a + ' × ' + t / 10 + ' y añade un cero al final.';
      return [a + ' × ' + b, a * b, hint, kind];
    }
    const a = l === 1 ? pick(rnd, 12, 99) : pick(rnd, 102, 999), b = pick(rnd, 3, 9);
    const parts = String(a).split('').map((c, i, s) => +c * 10 ** (s.length - 1 - i)).filter(Boolean);
    return [fmt(a) + ' × ' + b, a * b, 'Parte el ' + a + ' en ' + parts.join(' + ') + ': multiplica cada parte por ' + b + ' y suma los resultados.', kind];
  }
  // raíz (o división inversa de las tablas en el nivel 0)
  if (l === 0) {
    const a = pick(rnd, 2, 10), b = pick(rnd, 2, 10);
    return [a * b + ' ÷ ' + b, a, '¿Qué número por ' + b + ' da ' + a * b + '? Piensa en la tabla del ' + b + '.', kind];
  }
  const [lo, hi] = ROOT_RANGE[l], r = pick(rnd, lo, hi), n = r * r;
  const low = Math.max(1, Math.floor(r / 5) * 5 === r ? r - 5 : Math.floor(r / 5) * 5), high = low + 5;
  return ['√' + n, r, 'Busca un número que multiplicado por sí mismo dé ' + n + '. Está entre ' + low + ' y ' + high + ': ' + low + ' × ' + low + ' = ' + low * low + ' y ' + high + ' × ' + high + ' = ' + high * high + '.', kind];
}

/* ---------------- Templo del dragón, prueba 2 ---------------- */
/**
 * Operación n (desde 1) con win aciertos. Cada tercera es una raíz exacta.
 * Devuelve {q, answer, ans: [3 respuestas de menor a mayor], a: carril correcto (-1, 0, 1)}.
 */
export function dragonQuestion(win, n, rnd = Math.random, goal = 15) {
  const f = Math.max(0, Math.min(1, win / goal));
  const maxF = 10 + Math.round(2 * f), maxC = 50 + Math.round(150 * f);
  const c = pick(rnd, Math.max(1, Math.round(maxC * .3)), maxC);
  let q, answer, near;
  if (n % 3 === 0) {
    const r = pick(rnd, 4, maxF);
    q = '√' + r * r + ' + ' + c; answer = r + c;
    near = [answer + 1, answer - 1, answer + 10, answer - 10, answer + 2]; // raíz uno arriba o abajo, o un despiste con las decenas
  } else {
    const a = pick(rnd, 2, maxF), b = pick(rnd, 2, maxF);
    q = a + ' × ' + b + ' + ' + c; answer = a * b + c;
    near = [answer + a, answer - a, answer + b, answer - b, answer + 10, answer - 10, answer + 1, answer - 1]; // una vez de más o de menos, o la llevada
  }
  const pool = [...new Set(near)].filter(v => v > 0 && v !== answer);
  const wrong = [];
  while (wrong.length < 2) { const v = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; wrong.push(v); }
  const ans = [answer, ...wrong].sort((x, y) => x - y);
  return { q, answer, ans, a: ans.indexOf(answer) - 1 };
}
