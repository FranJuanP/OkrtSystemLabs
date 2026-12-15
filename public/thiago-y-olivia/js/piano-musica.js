// Lógica pura del piano: teclado, nombres de notas, canciones, línea de tiempo
// y puntuación. Sin DOM ni audio, para poder probarla con vitest.

export const LOW = 60, HIGH = 77; // Do4 .. Fa5: una octava y media (11 teclas blancas, 7 negras)
const NAMES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
const SPOKEN = ['do', 'do sostenido', 're', 're sostenido', 'mi', 'fa', 'fa sostenido', 'sol', 'sol sostenido', 'la', 'si bemol', 'si'];
export const isBlack = n => [1, 3, 6, 8, 10].includes(((n % 12) + 12) % 12);
export const noteName = n => NAMES[n % 12];
export const spokenName = n => SPOKEN[n % 12];
export const freq = n => 440 * 2 ** ((n - 69) / 12);
// colores por nota (Do rojo, Re naranja, Mi amarillo, Fa verde, Sol azul, La añil, Si violeta)
export const COLORS = { 0: '#ff4d5e', 2: '#ff9a3d', 4: '#ffd23f', 5: '#4fd17a', 7: '#38b6ff', 9: '#5b6cff', 11: '#b56bff' };
export const noteColor = n => COLORS[n % 12] || COLORS[(n - 1) % 12] || '#999';

/** Teclas del teclado con su posición en unidades de tecla blanca. */
export function keyboard(low = LOW, high = HIGH) {
  const keys = []; let w = 0;
  for (let n = low; n <= high; n++) {
    if (isBlack(n)) keys.push({ n, black: true, x: w - 0.32, w: 0.64 });
    else keys.push({ n, black: false, x: w++, w: 1 });
  }
  return { keys, whites: w };
}

// Notación compacta: "C4:1 D4:.5 -:1" (nota:pulsos; "-" es silencio). Sostenidos con #.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function parseNotes(s) {
  return s.trim().split(/\s+/).map(tok => {
    const [p, d] = tok.split(':');
    if (p === '-') return [null, +d];
    const m = p.match(/^([A-G])(#|b)?(\d)$/);
    if (!m) throw new Error('nota ' + tok);
    return [12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), +d];
  });
}

// Canciones de dominio público (melodías tradicionales). Las de "Debajo un botón"
// y "Los pollitos dicen" se han tomado de los MIDI de Mama Lisa's World; la de los
// pollitos está transportada de La a Do para no usar teclas negras.
export const SONGS = [
  {
    id: 'estrellita', name: 'Estrellita', bpm: 96, notes: parseNotes(`
      C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2
      G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2
      C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2`),
  },
  {
    id: 'alegria', name: 'Himno de la alegría', bpm: 104, notes: parseNotes(`
      E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:.5 D4:2
      E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:.5 C4:2`),
  },
  {
    id: 'jacques', name: 'Frère Jacques', bpm: 100, notes: parseNotes(`
      G4:1 A4:1 B4:1 G4:1 G4:1 A4:1 B4:1 G4:1 B4:1 C5:1 D5:2 B4:1 C5:1 D5:2
      D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1
      G4:1 D4:1 G4:2 G4:1 D4:1 G4:2`),
  },
  {
    id: 'cumple', name: 'Cumpleaños feliz', bpm: 96, notes: parseNotes(`
      C4:.75 C4:.25 D4:1 C4:1 F4:1 E4:2 C4:.75 C4:.25 D4:1 C4:1 G4:1 F4:2
      C4:.75 C4:.25 C5:1 A4:1 F4:1 E4:1 D4:2 A#4:.75 A#4:.25 A4:1 F4:1 G4:1 F4:2`),
  },
  {
    id: 'boton', name: 'Debajo un botón', bpm: 100, notes: parseNotes(`
      C4:.75 D4:.25 E4:.5 F4:.5 G4:.5 G4:.5 G4:1 A4:.75 B4:.25 C5:.5 A4:.5 G4:.5 G4:.5 G4:1
      F4:.75 G4:.25 A4:.5 F4:.5 E4:.5 E4:.5 E4:1 D4:.75 E4:.25 F4:.5 D4:.5 C4:.5 C4:.5 C4:1`),
  },
  {
    id: 'pollitos', name: 'Los pollitos dicen', bpm: 112, notes: parseNotes(`
      C5:.5 G4:.5 C5:.5 D5:.5 E5:1 E5:1 D5:.5 F5:.5 E5:.5 D5:.5 C5:1 C5:1
      C5:.5 B4:.5 A4:.5 G4:.5 D5:1 D5:1 G4:.5 G4:.5 A4:.5 B4:.5 C5:1 C5:1`),
  },
];

/** Línea de tiempo en segundos: [{i, n, t, d}] (sin silencios). */
export function timeline(song, lead = 0) {
  const spb = 60 / song.bpm, out = [];
  let t = lead;
  song.notes.forEach(([n, beats]) => {
    if (n !== null) out.push({ i: out.length, n, t, d: beats * spb });
    t += beats * spb;
  });
  return out;
}
export const duration = (song, lead = 0) => lead + song.notes.reduce((a, [, b]) => a + b, 0) * 60 / song.bpm;

/** Puntuación del modo "tocar". Ventanas: perfecto ±0,12 s, bien ±0,25 s. */
export const WINDOWS = { perfect: 0.12, good: 0.25 };
export class Scorer {
  constructor(notes) { this.notes = notes.map(x => ({ ...x, hit: null })); this.points = 0; this.combo = 0; this.best = 0; }
  press(n, now) {
    let pick = null, gap = Infinity;
    for (const x of this.notes) {
      if (x.hit || x.n !== n) continue;
      const dt = Math.abs(now - x.t);
      if (dt <= WINDOWS.good && dt < gap) { pick = x; gap = dt; }
    }
    if (!pick) return null;
    pick.hit = gap <= WINDOWS.perfect ? 'perfect' : 'good';
    this.combo++; this.best = Math.max(this.best, this.combo);
    this.points += pick.hit === 'perfect' ? 100 : 60;
    return pick;
  }
  /** Marca como pasadas las notas que ya no se pueden tocar. */
  expire(now) {
    let missed = 0;
    for (const x of this.notes) if (!x.hit && now - x.t > WINDOWS.good) { x.hit = 'miss'; missed++; this.combo = 0; }
    return missed;
  }
  get done() { return this.notes.every(x => x.hit); }
  get hits() { return this.notes.filter(x => x.hit === 'perfect' || x.hit === 'good').length; }
  /** 0 a 3 estrellas: siempre al menos una si ha tocado algo. */
  stars() {
    const r = this.hits / this.notes.length;
    return r >= 0.9 ? 3 : r >= 0.6 ? 2 : this.hits > 0 ? 1 : 0;
  }
}
