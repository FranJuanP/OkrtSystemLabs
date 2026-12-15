// Datos del mundo de ajedrez: lecciones (un personaje por pieza) y problemas
// de mate en 1 (siempre juegan blancas), ordenados de fáciles a difíciles.
// Los personajes son originales. tests/thiago-y-olivia/ajedrez.test.js
// comprueba que cada problema es legal, que nadie está ya en mate y que hay
// al menos una jugada de mate; y que cada minirreto se puede hacer en N.

export const LESSONS = [
  {
    piece: 'r', who: 'Tomasa la Torre', color: '#ff8a3d', demo: 'd4', start: 'a1', stars: ['a5', 'e5', 'e8'], moves: 3,
    talk: 'Hola, soy Tomasa la Torre. Voy recta como un tren: hacia delante, hacia atrás y hacia los lados, todas las casillas que quiera. Pero nunca salto por encima de nadie.',
    goal: 'Recoge las tres estrellas en tres movimientos.',
  },
  {
    piece: 'b', who: 'Alfi el Alfil', color: '#b78cff', demo: 'd4', start: 'c1', stars: ['e3', 'g5', 'd8'], moves: 3,
    talk: 'Soy Alfi el Alfil. Yo voy en diagonal, como por una rampa. Por eso siempre piso casillas del mismo color.',
    goal: 'Recoge las tres estrellas en tres movimientos.',
  },
  {
    piece: 'q', who: 'La Dama Dalia', color: '#ff5c9a', demo: 'd4', start: 'd1', stars: ['d4', 'g7', 'b7'], moves: 3,
    talk: 'Soy la Dama Dalia, la pieza más poderosa. Me muevo como la torre y como el alfil juntos: en línea recta y en diagonal.',
    goal: 'Recoge las tres estrellas en tres movimientos.',
  },
  {
    piece: 'k', who: 'El Rey Ramón', color: '#ffd23f', demo: 'd4', start: 'e1', stars: ['e3', 'f4', 'e5'], moves: 4,
    talk: 'Soy el Rey Ramón, el más importante del tablero. Camino despacito: solo una casilla, hacia donde yo quiera.',
    goal: 'Recoge las tres estrellas en cuatro movimientos.',
  },
  {
    piece: 'n', who: 'Saltarín el Caballo', color: '#72f9d1', demo: 'd4', start: 'b1', stars: ['c3', 'e4', 'f6'], moves: 3,
    talk: 'Soy Saltarín el Caballo. Salto en forma de ele: dos casillas rectas y una de lado. ¡Y soy el único que salta por encima de las demás piezas!',
    goal: 'Recoge las tres estrellas en tres saltos.',
  },
  {
    piece: 'p', who: 'Pepe el Peón', color: '#7cc4ff', demo: 'e2', start: 'e2', stars: ['d3', 'e5'], moves: 3,
    talk: 'Soy Pepe el Peón. Siempre camino hacia delante, de una en una, y en mi primer paso puedo avanzar dos. Para capturar me muevo en diagonal. ¡Y si llego al final, me convierto en dama!',
    goal: 'Captura las dos estrellas en tres movimientos. Recuerda: capturo en diagonal.',
  },
];

// [fen, nivel 1..3]
export const PUZZLES = [
  ['6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 1],
  ['3k4/8/3K4/8/8/8/8/7R w - - 0 1', 1],
  ['7k/8/6K1/8/8/8/8/3Q4 w - - 0 1', 1],
  ['6k1/8/6K1/8/8/8/8/Q7 w - - 0 1', 1],
  ['k7/8/1K6/8/8/8/7Q/8 w - - 0 1', 1],
  ['7k/1R6/8/8/8/8/8/R5K1 w - - 0 1', 1],
  ['k7/8/8/8/8/8/1R6/1R4K1 w - - 0 1', 1],
  ['6k1/Q7/8/8/8/8/8/1R4K1 w - - 0 1', 1],
  ['k1K5/8/8/8/8/8/8/1R6 w - - 0 1', 1],
  ['6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', 1],
  ['1k6/ppp5/8/8/8/8/8/4Q1K1 w - - 0 1', 1],
  ['6k1/6p1/6Kp/8/8/8/8/1R6 w - - 0 1', 1],
  ['6k1/6P1/5K2/8/8/8/8/7R w - - 0 1', 1],
  ['k7/2P5/1K6/8/8/8/8/8 w - - 0 1', 1],
  ['7k/5K1p/6P1/8/8/8/8/8 w - - 0 1', 2],
  ['6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', 2],
  ['7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', 2],
  ['8/4N1pk/8/8/8/8/K7/3R4 w - - 0 1', 2],
  ['6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1', 2],
  ['5rk1/5p1p/8/8/8/8/1B6/R6K w - - 0 1', 2],
  ['r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 2],
  ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 2],
  ['rnbqkbnr/ppppp2p/5p2/6p1/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq g6 0 3', 2],
  ['kr6/pp6/8/1N6/8/8/8/6K1 w - - 0 1', 2],
  ['2r3k1/5ppp/8/8/8/8/5PPP/2R1R1K1 w - - 0 1', 3],
  ['3rkr2/8/8/8/2Q5/8/8/4K3 w - - 0 1', 3],
  ['r1b2rk1/pppp1ppp/8/4p1N1/8/7Q/PPPP1PPP/R1B1K2R w KQ - 0 1', 3],
  ['4rkr1/4p1p1/8/8/8/8/8/4K2R w K - 0 1', 3],
  ['7k/6p1/8/8/8/7B/8/K6R w - - 0 1', 3],
  ['5bkr/6pp/8/3pP3/8/1B6/8/6K1 w - d6 0 1', 3],
  ['r2q1bnr/ppp1kBpp/2np4/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 1 7', 3],
  ['1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17', 3],
];

export const LEVEL_NAMES = ['', 'Fácil', 'Medio', 'Difícil'];

// Pegatinas del mundo: una por lección y una cada 8 problemas resueltos.
export const MATE_MILESTONES = [8, 16, 24, 32];
