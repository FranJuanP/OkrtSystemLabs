// Modelo puro del cubo de Rubik 3x3 (sin DOM). Cada pegatina tiene posición
// p (x, y, z en -1..1), normal n y color. Un giro rota 90° las pegatinas de
// una capa. Convenciones: x hacia la derecha (R), y hacia arriba (U), z hacia
// el frente (F). Colores del entrenador: blanco abajo y amarillo arriba (el
// método por capas empieza por la cara blanca), verde delante.

export const COLORS = { U: '#ffd500', D: '#ffffff', F: '#18b54a', B: '#1f6fe0', R: '#ff7a00', L: '#e8202e' };
export const FACE_NORMALS = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };

// eje, capa y sentido (ángulo en cuartos de vuelta, regla de la mano derecha)
export const MOVES = {
  R: ['x', 1, -1], L: ['x', -1, 1], U: ['y', 1, -1], D: ['y', -1, 1], F: ['z', 1, -1], B: ['z', -1, 1],
};
const AX = { x: 0, y: 1, z: 2 };

export function solved() {
  const s = [];
  for (const [f, n] of Object.entries(FACE_NORMALS)) {
    const k = n.findIndex(v => v !== 0), others = [0, 1, 2].filter(i => i !== k);
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
      const p = [0, 0, 0]; p[k] = n[k]; p[others[0]] = a; p[others[1]] = b;
      s.push({ p, n: n.slice(), c: f });
    }
  }
  return s;
}

function rot(v, axis, q) { // q cuartos de vuelta (enteros), exacto
  const [x, y, z] = v, t = ((q % 4) + 4) % 4;
  let r = [x, y, z];
  for (let i = 0; i < t; i++) {
    const [a, b, c] = r;
    r = axis === 'x' ? [a, -c, b] : axis === 'y' ? [c, b, -a] : [-b, a, c];
  }
  return r;
}
export const rotate = rot;

/** Rota un vector un ángulo continuo (para animar). */
export function rotateAngle(v, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), [x, y, z] = v;
  if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
  if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
}

/** "R", "R'", "R2" -> {face, axis, layer, q} */
export function moveInfo(m) {
  const face = m[0], [axis, layer, dir] = MOVES[face];
  const q = m.endsWith('2') ? 2 : m.endsWith("'") ? -1 : 1;
  return { face, axis, layer, q: dir * q, turns: q };
}

export function applyMove(state, m) {
  const { axis, layer, q } = moveInfo(m), k = AX[axis];
  return state.map(st => (st.p[k] === layer ? { p: rot(st.p, axis, q), n: rot(st.n, axis, q), c: st.c } : st));
}

export const parseAlg = s => s.trim().split(/\s+/).filter(Boolean).map(t => {
  if (!/^[RLUDFB](2|')?$/.test(t)) throw new Error('giro ' + t);
  return t;
});
export const invertMove = m => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : m + "'");
export const invertAlg = a => (typeof a === 'string' ? parseAlg(a) : a).slice().reverse().map(invertMove);
export const applyAlg = (state, a) => (typeof a === 'string' ? parseAlg(a) : a).reduce(applyMove, state);
/** "R2" -> ["R","R"]: el niño hace siempre cuartos de vuelta. */
export const quarters = a => (typeof a === 'string' ? parseAlg(a) : a).flatMap(m => (m.endsWith('2') ? [m[0], m[0]] : [m]));

const key = (p, n) => p.join(',') + '|' + n.join(',');
export function colorAt(state, p, n) {
  const k = key(p, n);
  return state.find(s => key(s.p, s.n) === k)?.c;
}
export function same(a, b) {
  const m = new Map(a.map(s => [key(s.p, s.n), s.c]));
  return b.every(s => m.get(key(s.p, s.n)) === s.c);
}

/* ---------- comprobaciones del método por capas (con los centros fijos) ---------- */
const center = (state, f) => colorAt(state, FACE_NORMALS[f], FACE_NORMALS[f]);
const stickersWhere = (state, fn) => state.filter(fn);
const isSide = n => n[1] === 0;
/** Todas las pegatinas que cumplen `pick` tienen el color del centro de su cara. */
function ok(state, pick) {
  const centers = {};
  for (const f of Object.keys(FACE_NORMALS)) centers[FACE_NORMALS[f].join(',')] = center(state, f);
  return stickersWhere(state, pick).every(s => s.c === centers[s.n.join(',')]);
}
export const whiteCross = s => ok(s, st => st.p[1] === -1 && (st.n[1] === -1 ? Math.abs(st.p[0]) + Math.abs(st.p[2]) <= 1 : Math.abs(st.p[0]) + Math.abs(st.p[2]) === 1));
export const firstLayer = s => ok(s, st => st.p[1] === -1);
export const twoLayers = s => ok(s, st => st.p[1] <= 0);
export const yellowCross = s => twoLayers(s) && ok(s, st => st.n[1] === 1 && Math.abs(st.p[0]) + Math.abs(st.p[2]) <= 1);
export const yellowFace = s => twoLayers(s) && ok(s, st => st.n[1] === 1);
export const cornersPlaced = s => yellowFace(s) && ok(s, st => st.p[1] === 1 && Math.abs(st.p[0]) === 1 && Math.abs(st.p[2]) === 1);
export const isSolved = s => ok(s, () => true);

/** Paso del método que le falta a un estado (para la pista del modo libre). */
export function nextStage(s) {
  if (!firstLayer(s)) return 0; // las dos primeras caras (lo que Thiago ya sabe)
  if (!twoLayers(s)) return 1;
  if (!yellowCross(s)) return 2;
  if (!yellowFace(s)) return 3;
  // la capa de arriba se puede girar sin estropear nada: se admite cualquier ajuste
  const aligned = ['', 'U', 'U2', "U'"].map(a => (a ? applyMove(s, a) : s));
  if (!aligned.some(cornersPlaced)) return 4;
  if (!isSolved(s)) return 5;
  return 6;
}

/* ---------- pasos del entrenador ----------
   prep: giros que, desde el cubo resuelto, desordenan solo lo que el paso
   todavía no cubre (la última capa); después se deshace el algoritmo para que
   al hacerlo bien se cumpla el objetivo del paso. */
export const STEPS = [
  {
    id: 'capa2d', name: 'Segunda capa (derecha)', alg: "U R U' R' U' F' U F", check: twoLayers, prep: "R U R' U R U2 R' U",
    talk: 'Segunda capa. La arista de arriba tiene que bajar a su hueco de la derecha. Primero la alejamos con arriba a la izquierda, luego hacemos el truco: derecha arriba, arriba, derecha abajo; y lo repetimos con el frente.',
  },
  {
    id: 'capa2i', name: 'Segunda capa (izquierda)', alg: "U' L' U L U F U' F'", check: twoLayers, prep: "F R U R' U' F' U2",
    talk: 'Ahora la arista va al hueco de la izquierda. Es el mismo truco, pero como en un espejo.',
  },
  {
    id: 'cruz', name: 'Cruz amarilla', alg: "F R U R' U' F'", check: yellowCross, prep: "R U R' U R U2 R' U2",
    talk: 'Cruz amarilla. Pon la línea amarilla tumbada y haz: frente, derecha, arriba, derecha al revés, arriba al revés y frente al revés.',
  },
  {
    id: 'esquinas', name: 'Orientar esquinas (Sune)', alg: "R U R' U R U2 R'", check: yellowFace, prep: "R' F R' B2 R F' R' B2 R2 U",
    talk: 'Toda la cara amarilla. Este truco se llama Sune: derecha, arriba, derecha al revés, arriba, derecha, arriba dos veces y derecha al revés.',
  },
  {
    id: 'permesq', name: 'Colocar esquinas', alg: "R' F R' B2 R F' R' B2 R2", check: cornersPlaced, prep: "R U' R U R U R U' R' U' R2",
    talk: 'Colocar las esquinas en su sitio. La esquina buena queda detrás a la derecha y las otras tres dan una vuelta.',
  },
  {
    id: 'permar', name: 'Colocar aristas', alg: "R U' R U R U R U' R' U' R2", check: isSolved, prep: '',
    talk: 'Último paso: colocar las aristas. La cara completa queda detrás y las otras tres aristas giran. ¡Y el cubo quedará resuelto!',
  },
];

/** Estado preparado de un paso: resuelto, desorden de la última capa y algoritmo deshecho. */
export function stepStart(step) {
  let s = solved();
  if (step.prep) s = applyAlg(s, step.prep);
  return applyAlg(s, invertAlg(step.alg));
}

/* ---------- textos para niños (vista con el verde delante y el amarillo arriba) ---------- */
export const MOVE_TEXT = {
  R: 'derecha hacia arriba', "R'": 'derecha hacia abajo',
  L: 'izquierda hacia abajo', "L'": 'izquierda hacia arriba',
  U: 'arriba hacia la izquierda', "U'": 'arriba hacia la derecha',
  D: 'abajo hacia la derecha', "D'": 'abajo hacia la izquierda',
  F: 'el frente como el reloj', "F'": 'el frente al revés del reloj',
  B: 'atrás al revés del reloj', "B'": 'atrás como el reloj',
};

/** Mezcla aleatoria sin giros que se anulen. */
export function scramble(n, rnd = Math.random) {
  const faces = 'RLUDFB', out = [];
  const axisOf = f => MOVES[f][0];
  while (out.length < n) {
    const f = faces[Math.floor(rnd() * 6)], prev = out.at(-1);
    if (prev && (prev[0] === f || (axisOf(prev[0]) === axisOf(f) && out.at(-2)?.[0] === f))) continue;
    out.push(f + ['', "'", '2'][Math.floor(rnd() * 3)]);
  }
  return out;
}

/** Simplifica una secuencia de cuartos de vuelta (R R' se anulan, R R R = R'). */
export function simplify(seq) {
  const out = [];
  for (const m of quarters(seq)) {
    const last = out.at(-1);
    if (last && last.f === m[0]) {
      last.q = (last.q + (m.endsWith("'") ? 3 : 1)) % 4;
      if (!last.q) out.pop();
    } else out.push({ f: m[0], q: m.endsWith("'") ? 3 : 1 });
  }
  return out.map(({ f, q }) => (q === 1 ? f : q === 2 ? f + '2' : f + "'"));
}
