// Motor de ajedrez puro (sin DOM): FEN, generador de jugadas legales completo
// (jaque, clavadas, enroque, al paso, coronación), jaque mate y ahogado.
// Casillas 0..63 con 0 = a8 y 63 = h1 (el mismo orden que el FEN).

export const FILES = 'abcdefgh';
export const sq = name => (8 - +name[1]) * 8 + FILES.indexOf(name[0]);
export const name = i => FILES[i & 7] + (8 - (i >> 3));
export const color = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
const other = c => (c === 'w' ? 'b' : 'w');
const fileOf = i => i & 7, rowOf = i => i >> 3;
const onBoard = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function parseFEN(fen) {
  const [rows, turn = 'w', castle = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
  const b = Array(64).fill(null);
  const rs = rows.split('/');
  if (rs.length !== 8) throw new Error('FEN con ' + rs.length + ' filas');
  rs.forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += +ch;
      else { if (!/[prnbqkPRNBQK]/.test(ch)) throw new Error('pieza ' + ch); b[r * 8 + f++] = ch; }
    }
    if (f !== 8) throw new Error('fila ' + (r + 1) + ' con ' + f + ' columnas');
  });
  if (!/^[wb]$/.test(turn)) throw new Error('turno ' + turn);
  return { b, turn, castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : sq(ep), half: +half, full: +full };
}

export function toFEN(p) {
  let s = '';
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let f = 0; f < 8; f++) {
      const x = p.b[r * 8 + f];
      if (!x) e++; else { if (e) s += e; e = 0; s += x; }
    }
    if (e) s += e;
    if (r < 7) s += '/';
  }
  return `${s} ${p.turn} ${p.castle || '-'} ${p.ep < 0 ? '-' : name(p.ep)} ${p.half} ${p.full}`;
}

const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** ¿Ataca el bando `by` la casilla i? */
export function attacked(b, i, by) {
  const r = rowOf(i), f = fileOf(i);
  const P = by === 'w' ? 'P' : 'p', N = by === 'w' ? 'N' : 'n', K = by === 'w' ? 'K' : 'k';
  const B = by === 'w' ? 'B' : 'b', R = by === 'w' ? 'R' : 'r', Q = by === 'w' ? 'Q' : 'q';
  // un peón blanco ataca hacia arriba (fila menor): está en la fila r+1
  const pr = by === 'w' ? r + 1 : r - 1;
  for (const df of [-1, 1]) if (onBoard(pr, f + df) && b[pr * 8 + f + df] === P) return true;
  for (const [dr, df] of KN) if (onBoard(r + dr, f + df) && b[(r + dr) * 8 + f + df] === N) return true;
  for (const [dr, df] of KG) if (onBoard(r + dr, f + df) && b[(r + dr) * 8 + f + df] === K) return true;
  for (const [dirs, a, c] of [[DIAG, B, Q], [ORTH, R, Q]]) {
    for (const [dr, df] of dirs) {
      let rr = r + dr, ff = f + df;
      while (onBoard(rr, ff)) {
        const x = b[rr * 8 + ff];
        if (x) { if (x === a || x === c) return true; break; }
        rr += dr; ff += df;
      }
    }
  }
  return false;
}

export const kingSquare = (b, c) => b.indexOf(c === 'w' ? 'K' : 'k');
export const inCheck = (p, c = p.turn) => { const k = kingSquare(p.b, c); return k >= 0 && attacked(p.b, k, other(c)); };

function pseudo(p) {
  const { b, turn } = p, out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, piece: b[from], capture: b[to] || null, ...extra });
  for (let i = 0; i < 64; i++) {
    const x = b[i];
    if (!x || color(x) !== turn) continue;
    const r = rowOf(i), f = fileOf(i), t = x.toLowerCase();
    if (t === 'p') {
      const dir = turn === 'w' ? -1 : 1, startRow = turn === 'w' ? 6 : 1, lastRow = turn === 'w' ? 0 : 7;
      const push = (to, extra) => {
        if (rowOf(to) === lastRow) for (const q of 'qrbn') add(i, to, { ...extra, promo: turn === 'w' ? q.toUpperCase() : q });
        else add(i, to, extra);
      };
      const one = (r + dir) * 8 + f;
      if (onBoard(r + dir, f) && !b[one]) {
        push(one);
        const two = (r + 2 * dir) * 8 + f;
        if (r === startRow && !b[two]) add(i, two, { double: true });
      }
      for (const df of [-1, 1]) {
        if (!onBoard(r + dir, f + df)) continue;
        const to = (r + dir) * 8 + f + df;
        if (b[to] && color(b[to]) !== turn) push(to);
        else if (to === p.ep) add(i, to, { ep: true, capture: turn === 'w' ? 'p' : 'P' });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, df] of t === 'n' ? KN : KG) {
        if (!onBoard(r + dr, f + df)) continue;
        const to = (r + dr) * 8 + f + df;
        if (!b[to] || color(b[to]) !== turn) add(i, to);
      }
    } else {
      const dirs = t === 'b' ? DIAG : t === 'r' ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (onBoard(rr, ff)) {
          const to = rr * 8 + ff;
          if (b[to]) { if (color(b[to]) !== turn) add(i, to); break; }
          add(i, to);
          rr += dr; ff += df;
        }
      }
    }
  }
  // enroques: derechos, casillas libres, sin estar en jaque ni cruzar casillas atacadas
  const opp = other(turn);
  const tryCastle = (flag, k, rook, empty, safe, kTo) => {
    if (!p.castle.includes(flag) || b[k] !== (turn === 'w' ? 'K' : 'k') || b[rook] !== (turn === 'w' ? 'R' : 'r')) return;
    if (empty.some(s => b[s])) return;
    if ([k, ...safe].some(s => attacked(b, s, opp))) return;
    add(k, kTo, { castle: flag.toUpperCase() });
  };
  if (turn === 'w') {
    tryCastle('K', 60, 63, [61, 62], [61, 62], 62);
    tryCastle('Q', 60, 56, [57, 58, 59], [58, 59], 58);
  } else {
    tryCastle('k', 4, 7, [5, 6], [5, 6], 6);
    tryCastle('q', 4, 0, [1, 2, 3], [2, 3], 2);
  }
  return out;
}

export function makeMove(p, m) {
  const b = p.b.slice(), turn = p.turn;
  b[m.to] = m.promo || b[m.from];
  b[m.from] = null;
  if (m.ep) b[m.to + (turn === 'w' ? 8 : -8)] = null;
  if (m.castle) {
    const [rf, rt] = { K: [63, 61], Q: [56, 59] }[m.castle].map(s => (turn === 'w' ? s : s - 56));
    b[rt] = b[rf]; b[rf] = null;
  }
  let castle = p.castle;
  const drop = s => { castle = castle.replace(s, ''); };
  for (const s of [m.from, m.to]) {
    if (s === 60) { drop('K'); drop('Q'); }
    if (s === 4) { drop('k'); drop('q'); }
    if (s === 63) drop('K'); if (s === 56) drop('Q');
    if (s === 7) drop('k'); if (s === 0) drop('q');
  }
  const pawn = m.piece.toLowerCase() === 'p';
  return {
    b, turn: other(turn), castle,
    ep: m.double ? (m.from + m.to) / 2 : -1,
    half: pawn || m.capture ? 0 : p.half + 1,
    full: p.full + (turn === 'b' ? 1 : 0),
  };
}

export function legalMoves(p) {
  return pseudo(p).filter(m => !inCheck(makeMove(p, m), p.turn));
}

export const isCheckmate = p => inCheck(p) && legalMoves(p).length === 0;
export const isStalemate = p => !inCheck(p) && legalMoves(p).length === 0;

/** Jugadas que dan jaque mate inmediato. */
export const matingMoves = p => legalMoves(p).filter(m => isCheckmate(makeMove(p, m)));

/** Comprobación de legalidad de una posición (la usada para los problemas). */
export function positionProblems(p) {
  const errs = [];
  const count = ch => p.b.filter(x => x === ch).length;
  if (count('K') !== 1 || count('k') !== 1) errs.push('debe haber un rey de cada color');
  for (let f = 0; f < 8; f++) if (/[pP]/.test(p.b[f] || '') || /[pP]/.test(p.b[56 + f] || '')) errs.push('peón en la primera u octava fila');
  for (const c of ['w', 'b']) {
    const up = c === 'w' ? s => s.toUpperCase() : s => s;
    if (count(up('p')) > 8) errs.push('más de 8 peones');
    const extra = ['q', 'r', 'b', 'n'].reduce((a, t) => a + Math.max(0, count(up(t)) - (t === 'q' ? 1 : 2)), 0);
    if (count(up('p')) + extra > 8) errs.push('demasiadas piezas coronadas');
    if (p.b.filter(x => color(x) === c).length > 16) errs.push('más de 16 piezas');
  }
  if (count('K') === 1 && count('k') === 1) {
    const k1 = kingSquare(p.b, 'w'), k2 = kingSquare(p.b, 'b');
    if (Math.abs(rowOf(k1) - rowOf(k2)) <= 1 && Math.abs(fileOf(k1) - fileOf(k2)) <= 1) errs.push('reyes pegados');
    if (inCheck(p, other(p.turn))) errs.push('el bando que no juega está en jaque');
  }
  for (const ch of p.castle) {
    const ok = { K: p.b[60] === 'K' && p.b[63] === 'R', Q: p.b[60] === 'K' && p.b[56] === 'R', k: p.b[4] === 'k' && p.b[7] === 'r', q: p.b[4] === 'k' && p.b[0] === 'r' }[ch];
    if (!ok) errs.push('derecho de enroque imposible: ' + ch);
  }
  if (p.ep >= 0) {
    const pawnRow = p.turn === 'w' ? 3 : 4, epRow = p.turn === 'w' ? 2 : 5;
    const pusher = p.turn === 'w' ? 'p' : 'P';
    if (rowOf(p.ep) !== epRow || p.b[p.ep] || p.b[pawnRow * 8 + fileOf(p.ep)] !== pusher) errs.push('casilla al paso imposible');
  }
  return errs;
}

export function perft(p, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const m of legalMoves(p)) n += depth === 1 ? 1 : perft(makeMove(p, m), depth - 1);
  return n;
}

/** Texto de una jugada para niños: "Dama de d1 a h5". */
export const PIECE_NAMES = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };
export const sayMove = m => {
  if (m.castle) return m.castle === 'K' ? 'enroque corto' : 'enroque largo';
  const n = PIECE_NAMES[m.piece.toLowerCase()];
  return `${n} de ${name(m.from)} a ${name(m.to)}`;
};

/* ---------- lecciones: una pieza sola en un tablero con estrellas ----------
   Las estrellas se capturan al caer en ellas y, como en el ajedrez, cortan el
   paso: una pieza que se desliza no puede saltar por encima de una estrella. */
export function pieceTargets(type, from, stars) {
  const r = rowOf(from), f = fileOf(from), out = [];
  const has = s => stars.includes(s);
  if (type === 'p') {
    if (onBoard(r - 1, f) && !has(from - 8)) {
      out.push(from - 8);
      if (r === 6 && !has(from - 16)) out.push(from - 16);
    }
    for (const df of [-1, 1]) if (onBoard(r - 1, f + df) && has(from - 8 + df)) out.push(from - 8 + df);
    return out;
  }
  if (type === 'n' || type === 'k') {
    for (const [dr, df] of type === 'n' ? KN : KG) if (onBoard(r + dr, f + df)) out.push((r + dr) * 8 + f + df);
    return out;
  }
  const dirs = type === 'b' ? DIAG : type === 'r' ? ORTH : [...DIAG, ...ORTH];
  for (const [dr, df] of dirs) {
    let rr = r + dr, ff = f + df;
    while (onBoard(rr, ff)) { const s = rr * 8 + ff; out.push(s); if (has(s)) break; rr += dr; ff += df; }
  }
  return out;
}

/** Mínimo de movimientos para recoger todas las estrellas (BFS); -1 si no se puede. */
export function minStarMoves(type, from, stars) {
  const full = (1 << stars.length) - 1;
  const seen = new Set([from + ':0']);
  let frontier = [[from, 0]], d = 0;
  while (frontier.length && d < 40) {
    const next = [];
    for (const [s, mask] of frontier) {
      if (mask === full) return d;
      const left = stars.filter((_, i) => !(mask & (1 << i)));
      for (const t of pieceTargets(type, s, left)) {
        const k = stars.indexOf(t), nm = k >= 0 ? mask | (1 << k) : mask, key = t + ':' + nm;
        if (!seen.has(key)) { seen.add(key); next.push([t, nm]); }
      }
    }
    frontier = next; d++;
  }
  return -1;
}

/** Siguiente paso de una solución óptima (para la pista). */
export function bestStarStep(type, from, stars) {
  const target = minStarMoves(type, from, stars);
  if (target <= 0) return -1;
  for (const t of pieceTargets(type, from, stars)) {
    const rest = stars.filter(s => s !== t);
    const d = rest.length ? minStarMoves(type, t, rest) : 0;
    if (d >= 0 && d === target - 1) return t;
  }
  return -1;
}
