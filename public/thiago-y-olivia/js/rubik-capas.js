// Pista del método por capas para cualquier cubo mezclado (lógica pura).
// Sigue los mismos pasos que el Entrenador (amarillo arriba, verde delante):
//   0 primera capa: cruz blanca y esquinas blancas
//   1 segunda capa: aristas del medio con los trucos de derecha e izquierda
//   2 cruz amarilla (F R U R' U' F'), 3 cara amarilla (Sune),
//   4 colocar esquinas, 5 colocar aristas.
// planFrom(state) devuelve el paso que toca y los giros (cuartos de vuelta)
// para avanzar una pieza o un truco; la pista enseña el primero.
import * as C from './rubik-modelo.js';

/* ---------- modelo rápido: cada pegatina es un número de casilla 0..53 ---------- */
const HOME = C.solved();
const keyOf = (p, n) => p.join(',') + '|' + n.join(',');
const SLOT = new Map(HOME.map((s, i) => [keyOf(s.p, s.n), i]));
const FACES = 'RLUDFB';
const SINGLE = [...FACES].flatMap(f => [f, f + "'", f + '2']);
const PERM = {};
for (const m of SINGLE) PERM[m] = Int8Array.from(C.applyMove(HOME, m), s => SLOT.get(keyOf(s.p, s.n)));
const permOf = alg => {
  const out = Int8Array.from(HOME, (_, i) => i);
  for (const m of C.parseAlg(alg)) for (let i = 0; i < 54; i++) out[i] = PERM[m][out[i]];
  return out;
};

/** Casilla de cada pegatina en un estado del modelo. */
export const slotsOf = state => Int8Array.from(state, s => SLOT.get(keyOf(s.p, s.n)));

// piezas: pegatinas que comparten posición en el cubo resuelto (sin centros)
const PIECES = [];
{
  const by = new Map();
  HOME.forEach((s, i) => { if (s.p.filter(v => v).length > 1) { const k = s.p.join(','); by.set(k, [...(by.get(k) || []), i]); } });
  for (const [k, ids] of by) { const p = k.split(',').map(Number); PIECES.push({ p, ids, corner: ids.length === 3 }); }
}
const piecesWhere = fn => PIECES.filter(fn);
const CROSS = piecesWhere(q => !q.corner && q.p[1] === -1);
const D_CORNERS = piecesWhere(q => q.corner && q.p[1] === -1);
const MIDDLE = piecesWhere(q => q.p[1] === 0);
const TOP_EDGES = piecesWhere(q => !q.corner && q.p[1] === 1);
const TOP_CORNERS = piecesWhere(q => q.corner && q.p[1] === 1);
const YELLOW = HOME.map((s, i) => [s, i]).filter(([s]) => s.n[1] === 1).map(([, i]) => i); // pegatinas amarillas (incluido el centro)
const U_SLOTS = new Set(YELLOW);
const home = (pos, q) => q.ids.every(i => pos[i] === i);

/* ---------- distancia mínima de una pieza sola a su sitio (cota para la búsqueda) ---------- */
const DIST = new Map();
for (const q of [...CROSS]) {
  const t = new Map([[q.ids[0], 0]]), queue = [q.ids[0]];
  while (queue.length) {
    const s = queue.shift();
    for (const m of SINGLE) { const n = PERM[m][s]; if (!t.has(n)) { t.set(n, t.get(s) + 1); queue.push(n); } }
  }
  DIST.set(q, t);
}

/* ---------- búsqueda en profundidad creciente ---------- */
// moves: [{name, perm}]; goal(pos) -> bool; h(pos) cota inferior (0 si no hay)
function search(start, moves, goal, maxDepth, h = () => 0) {
  const path = [];
  const dfs = (pos, depth, last) => {
    if (goal(pos)) return true;
    if (depth === 0 || h(pos) > depth) return false;
    for (const mv of moves) {
      if (last && mv.face && mv.face === last.face) continue;
      if (last && last.face && mv.face && OPP[mv.face] === last.face && mv.face < last.face) continue; // R L = L R: un solo orden
      const next = new Int8Array(54);
      for (let i = 0; i < 54; i++) next[i] = mv.perm[pos[i]];
      path.push(mv);
      if (dfs(next, depth - 1, mv)) return true;
      path.pop();
    }
    return false;
  };
  for (let d = 0; d <= maxDepth; d++) if (dfs(start, d, null)) return path.map(m => m.name);
  return null;
}
const OPP = { R: 'L', L: 'R', U: 'D', D: 'U', F: 'B', B: 'F' };
const singles = SINGLE.map(m => ({ name: m, perm: PERM[m], face: m[0] }));
const U_TURNS = ['U', "U'", 'U2'].map(m => ({ name: m, perm: PERM[m], face: 'U' }));
const macro = alg => ({ name: alg, perm: permOf(alg), face: null });

// mismo truco con otra cara delante (giro y del cubo entero)
const FRONT = { F: { F: 'F', R: 'R', B: 'B', L: 'L' }, R: { F: 'R', R: 'B', B: 'L', L: 'F' }, B: { F: 'B', R: 'L', B: 'F', L: 'R' }, L: { F: 'L', R: 'F', B: 'R', L: 'B' } };
const relabel = (alg, front) => alg.replace(/[FRBL]/g, f => FRONT[front][f]);
// cara de delante de cada hueco: la que tiene el hueco a su derecha
const SLOT_FRONT = p => (p[2] === 1 ? (p[0] === 1 ? 'F' : 'L') : p[0] === 1 ? 'R' : 'B');

/* ---------- pasos ---------- */
function crossPlan(pos) {
  const done = CROSS.filter(q => home(pos, q)), todo = CROSS.filter(q => !home(pos, q));
  const h = p => { let m = 0; for (const q of CROSS) if (done.includes(q) || q === h.q) m = Math.max(m, DIST.get(q).get(p[q.ids[0]])); return m; };
  for (let d = 1; d <= 9; d++) for (const q of todo) {
    h.q = q;
    const keep = [...done, q];
    const r = search(pos, singles, p => keep.every(k => home(p, k)), d, h);
    if (r) return r;
  }
  return null;
}

function cornerPlan(pos) {
  const keep = [...CROSS, ...D_CORNERS.filter(q => home(pos, q))];
  const todo = D_CORNERS.filter(q => !home(pos, q));
  // primero las que ya están arriba
  todo.sort((a, b) => (HOME[pos[a.ids[0]]].p[1] === 1 ? 0 : 1) - (HOME[pos[b.ids[0]]].p[1] === 1 ? 0 : 1));
  const q = todo[0];
  let pre = [], cur = pos;
  const at = HOME[cur[q.ids[0]]].p;
  if (at[1] === -1) { // está abajo en otro hueco o girada: se saca con el truco de su hueco
    const alg = relabel("R U R'", SLOT_FRONT(at));
    pre = C.parseAlg(alg); cur = apply(cur, alg);
  }
  const f = SLOT_FRONT(q.p);
  const moves = [...U_TURNS, ...["R U R'", "R U' R'", "F' U' F", "F' U F", "R U2 R'", "F' U2 F"].map(a => macro(relabel(a, f)))];
  const r = search(cur, moves, p => home(p, q) && keep.every(k => home(p, k)), 6);
  return r && [...pre, ...r.flatMap(a => C.parseAlg(a))];
}

const RIGHT = "U R U' R' U' F' U F", LEFT = "U' L' U L U F U' F'";
function middlePlan(pos) {
  const keep = [...CROSS, ...D_CORNERS, ...MIDDLE.filter(q => home(pos, q))];
  const todo = MIDDLE.filter(q => !home(pos, q));
  todo.sort((a, b) => (HOME[pos[a.ids[0]]].p[1] === 1 ? 0 : 1) - (HOME[pos[b.ids[0]]].p[1] === 1 ? 0 : 1));
  const q = todo[0];
  let pre = [], cur = pos;
  const at = HOME[cur[q.ids[0]]].p;
  if (at[1] === 0) { const alg = relabel(RIGHT, SLOT_FRONT(at)); pre = C.parseAlg(alg); cur = apply(cur, alg); }
  const moves = [...U_TURNS, ...'FRBL'.split('').flatMap(f => [macro(relabel(RIGHT, f)), macro(relabel(LEFT, f))])];
  const r = search(cur, moves, p => home(p, q) && keep.every(k => home(p, k)), 4);
  return r && [...pre, ...r.flatMap(a => C.parseAlg(a))];
}

const yellowUp = (p, list) => list.every(q => q.ids.some(i => YELLOW.includes(i) && U_SLOTS.has(p[i])));
const lastLayer = (pos, alg, goal, depth) => {
  const r = search(pos, [...U_TURNS, macro(alg)], goal, depth);
  return r && r.flatMap(a => C.parseAlg(a));
};

function apply(pos, alg) {
  const perm = permOf(alg), out = new Int8Array(54);
  for (let i = 0; i < 54; i++) out[i] = perm[pos[i]];
  return out;
}

/** Paso que toca (como C.nextStage) y giros en cuartos de vuelta para avanzar. */
export function planFrom(state) {
  const pos = slotsOf(state), stage = C.nextStage(state);
  let alg = null, part = PARTS[stage];
  if (stage === 0) {
    const cross = CROSS.every(q => home(pos, q));
    part = cross ? 'las esquinas blancas' : 'la cruz blanca';
    alg = cross ? cornerPlan(pos) : crossPlan(pos);
  }
  else if (stage === 1) alg = middlePlan(pos);
  else if (stage === 2) alg = lastLayer(pos, "F R U R' U' F'", p => yellowUp(p, TOP_EDGES), 6);
  else if (stage === 3) alg = lastLayer(pos, "R U R' U R U2 R'", p => yellowUp(p, [...TOP_EDGES, ...TOP_CORNERS]), 8);
  else if (stage === 4) alg = lastLayer(pos, "R' F R' B2 R F' R' B2 R2", p => TOP_CORNERS.every(q => home(p, q)), 5);
  else if (stage === 5) alg = lastLayer(pos, "R U' R U R U R U' R' U' R2", p => PIECES.every(q => home(p, q)), 6);
  return { stage, part, moves: alg ? C.quarters(alg) : [] };
}
const PARTS = ['la primera capa', 'la segunda capa', 'la cruz amarilla', 'toda la cara amarilla', 'colocar las esquinas', 'colocar las aristas'];

/* ---------- examen final: tiempo, medalla y récord ---------- */
export const SCRAMBLE_MIN = 20, SCRAMBLE_MAX = 25;
/** Medalla del examen: oro sin pistas; cada pista lo quita. */
export const medal = hints => (hints ? 'Plata' : 'Oro');
/** 75 -> "1:15" */
export const clockText = secs => { const t = Math.max(0, Math.floor(secs)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
/** Récord nuevo: el mejor tiempo y la mejor medalla por separado. */
export function updateRecord(prev, secs, hints) {
  const r = { best: null, gold: false, solves: 0, ...(prev || {}) };
  const isNew = r.best === null || secs < r.best;
  return { record: { best: isNew ? secs : r.best, gold: r.gold || !hints, solves: r.solves + 1 }, isNew };
}
