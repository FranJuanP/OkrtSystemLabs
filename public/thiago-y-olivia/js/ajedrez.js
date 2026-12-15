// Mundo "Ajedrez" (Thiago): lecciones con un personaje por pieza y problemas de mate en 1.
import { T, registerWorld, screen, load, save, celebrate, reduced, sky, sparkles, star, wait } from './nucleo.js';
import * as E from './ajedrez-motor.js';
import { LESSONS, PUZZLES, LEVEL_NAMES, MATE_MILESTONES } from './ajedrez-datos.js';
import { drawPiece } from './ajedrez-piezas.js';

const KEY = 'tyoAjedrez';
const blank = () => ({ v: 1, lessons: {}, mates: {} });
let data = blank();
const read = () => { const d = load(KEY, null); data = d && d.v === 1 ? { ...blank(), ...d } : blank(); };
const write = () => save(KEY, data);

const LIGHT = '#f4ead7', DARK = '#8f6bb8';
const CSS = `
#chess .board{position:relative;width:100%;max-width:min(78vh,640px);margin:0 auto;aspect-ratio:1}
#chess .board canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;border-radius:16px;box-shadow:0 10px 30px #0008}
#chess .cw{display:flex;align-items:center;gap:12px}
#chess .cw canvas{width:86px;height:86px;flex:none;background:radial-gradient(circle,#fff8 0,#fff0 70%);border-radius:50%}
#chess .count{font-size:clamp(20px,3.4vmin,30px);font-weight:800;color:#ffd23f}
#chess .nums{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:8px;margin-top:10px}
#chess .nums button{min-height:58px;padding:4px;font-size:20px;border-top:4px solid var(--tone)}
#chess .nums button.ok{background:#1f6b5a}
#chess .lessons{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-top:10px}
#chess .lessons button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;border-top:4px solid var(--tone)}
#chess .lessons canvas{width:72px;height:72px}
#chess .lessons button.ok{background:#1f6b5a}
@media (max-aspect-ratio:4/5){#chess .board{max-width:min(92vw,58vh)}}
`;

let S, board, mode = null; // mode: {kind:'lesson'|'puzzle', ...}

/* ---------------- tablero ---------------- */
function makeBoard(host) {
  host.innerHTML = '<div class="board"><canvas></canvas></div>';
  const cv = host.querySelector('canvas'), g = cv.getContext('2d');
  const st = { cv, g, size: 0, sel: -1, targets: [], hint: -1, hintTo: -1, last: null, stars: [], pieces: null, anim: null, reveal: null, glow: -1, down: -1, onTap: null };
  const fit = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.width * dpr); st.size = cv.width; draw();
  };
  const ro = new ResizeObserver(fit); ro.observe(cv);
  st.dispose = () => ro.disconnect();
  const at = e => {
    const r = cv.getBoundingClientRect(), f = Math.floor((e.clientX - r.left) / r.width * 8), k = Math.floor((e.clientY - r.top) / r.height * 8);
    return f >= 0 && f < 8 && k >= 0 && k < 8 ? k * 8 + f : -1;
  };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); st.down = at(e); if (st.onTap) st.onTap(st.down, 'down'); });
  cv.addEventListener('pointerup', e => { const s = at(e); if (s >= 0 && s !== st.down && st.onTap) st.onTap(s, 'drop'); st.down = -1; });
  function loop() { draw(); if (st.anim || st.reveal) requestAnimationFrame(loop); }
  st.kick = () => requestAnimationFrame(loop);
  function draw() {
    const { g, size } = st; if (!size) return;
    const q = size / 8, now = performance.now();
    for (let i = 0; i < 64; i++) {
      const x = (i & 7) * q, y = (i >> 3) * q;
      g.fillStyle = ((i & 7) + (i >> 3)) % 2 ? DARK : LIGHT; g.fillRect(x, y, q, q);
    }
    if (st.last) for (const s of [st.last.from, st.last.to]) { g.fillStyle = 'rgba(255,210,63,.42)'; g.fillRect((s & 7) * q, (s >> 3) * q, q, q); }
    if (st.glow >= 0) {
      const x = (st.glow & 7) * q + q / 2, y = (st.glow >> 3) * q + q / 2, gr = g.createRadialGradient(x, y, 0, x, y, q * .7);
      gr.addColorStop(0, 'rgba(255,40,60,.9)'); gr.addColorStop(1, 'rgba(255,40,60,0)'); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    g.font = `700 ${q * .2}px system-ui`; g.textBaseline = 'top';
    for (let f = 0; f < 8; f++) { g.fillStyle = f % 2 ? LIGHT : DARK; g.fillText('abcdefgh'[f], f * q + q * .06, 7 * q + q * .76); }
    for (let r = 0; r < 8; r++) { g.fillStyle = r % 2 ? LIGHT : DARK; g.fillText(String(8 - r), q * .06, r * q + q * .05); }
    if (st.sel >= 0) { g.fillStyle = 'rgba(114,249,209,.55)'; g.fillRect((st.sel & 7) * q, (st.sel >> 3) * q, q, q); }
    const ring = (s, col) => { g.strokeStyle = col; g.lineWidth = q * .09; g.strokeRect((s & 7) * q + q * .06, (s >> 3) * q + q * .06, q * .88, q * .88); };
    if (st.hint >= 0) ring(st.hint, '#ffd23f');
    if (st.hintTo >= 0) ring(st.hintTo, '#ff5c9a');
    for (const s of st.stars) star(g, (s & 7) * q + q / 2, (s >> 3) * q + q / 2, q * .34, '#ffd23f', '#c47f00');
    let shown = st.targets;
    if (st.reveal) {
      const k = reduced() ? st.targets.length : Math.floor((now - st.reveal) / 110);
      shown = st.targets.slice(0, k);
      if (k >= st.targets.length) st.reveal = null;
    }
    for (const s of shown) {
      const occ = st.pieces && st.pieces[s];
      g.fillStyle = occ ? 'rgba(255,92,154,.5)' : 'rgba(29,35,64,.35)';
      g.beginPath(); g.arc((s & 7) * q + q / 2, (s >> 3) * q + q / 2, occ ? q * .44 : q * .16, 0, 7); g.fill();
    }
    if (st.pieces) for (let i = 0; i < 64; i++) {
      const p = st.pieces[i]; if (!p || (st.anim && i === st.anim.to)) continue;
      drawPiece(g, p.toLowerCase(), p === p.toUpperCase(), (i & 7) * q + q / 2, (i >> 3) * q + q / 2, q * .92, { face: st.faces && p === p.toUpperCase() });
    }
    if (st.anim) {
      const a = st.anim, t = reduced() ? 1 : Math.min(1, (now - a.t0) / a.dur), e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const fx = (a.from & 7) + ((a.to & 7) - (a.from & 7)) * e, fy = (a.from >> 3) + ((a.to >> 3) - (a.from >> 3)) * e;
      drawPiece(g, a.piece.toLowerCase(), a.piece === a.piece.toUpperCase(), fx * q + q / 2, fy * q + q / 2 - Math.sin(e * Math.PI) * q * .2, q * .92, { face: st.faces });
      if (t >= 1) { st.anim = null; a.done && a.done(); }
    }
  }
  st.draw = draw;
  st.animate = (from, to, piece) => new Promise(r => { st.anim = { from, to, piece, t0: performance.now(), dur: 260, done: r }; st.kick(); });
  requestAnimationFrame(fit);
  return st;
}

/* ---------------- pantallas ---------------- */
const say = t => T().say(t);

function home() {
  mode = null; read();
  S.title('Ajedrez'); S.extra(null);
  const solved = Object.keys(data.mates).length;
  S.main.innerHTML = `<div class="sheet"><small>Thiago · ${Object.keys(data.lessons).length} de 6 lecciones · ${solved} de ${PUZZLES.length} mates</small>
   <h2>El castillo del ajedrez</h2><p>Conoce a las piezas y aprende cómo se mueve cada una. Luego, ¡a dar jaque mate!</p>
   <div class="lessons">${LESSONS.map((l, i) => `<button data-l="${i}" style="--tone:${l.color}" class="${data.lessons[l.piece] ? 'ok' : ''}"><canvas width="144" height="144"></canvas><span>${l.who}</span>${data.lessons[l.piece] ? '<em>★</em>' : ''}</button>`).join('')}</div>
   <h2 style="margin-top:18px;font-size:clamp(20px,4vmin,34px)">Mate en 1</h2>
   <div class="nums">${PUZZLES.map((p, i) => `<button data-p="${i}" style="--tone:${['', '#72f9d1', '#ffd23f', '#ff5c9a'][p[1]]}" class="${data.mates[i] ? 'ok' : ''}" aria-label="Problema ${i + 1}">${data.mates[i] ? '✓' : i + 1}</button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-l]').forEach(b => {
    const l = LESSONS[+b.dataset.l], g = b.querySelector('canvas').getContext('2d');
    drawPiece(g, l.piece, true, 72, 70, 130, { face: true });
    b.onclick = () => lesson(+b.dataset.l);
  });
  S.main.querySelectorAll('[data-p]').forEach(b => (b.onclick = () => puzzle(+b.dataset.p)));
}

function layout(side) {
  S.main.innerHTML = `<div class="duo"><div data-b></div><div class="sheet">${side}</div></div>`;
  board?.dispose?.();
  board = makeBoard(S.main.querySelector('[data-b]'));
  return board;
}

/* ---- lección ---- */
function lesson(i) {
  const l = LESSONS[i];
  S.title('Lección: ' + l.who); S.extra('Lecciones', home);
  layout(`<div class="cw"><canvas width="172" height="172"></canvas><div><small>Lección ${i + 1} de 6</small><h2>${l.who}</h2></div></div>
    <p>${l.talk}</p><div class="row"><button data-again>Otra vez</button><button class="cta" data-go>¡A jugar!</button></div>`);
  const g = S.main.querySelector('.cw canvas').getContext('2d');
  drawPiece(g, l.piece, true, 86, 84, 150, { face: true });
  mode = { kind: 'demo', i };
  const demo = E.sq(l.demo);
  board.faces = true;
  board.pieces = Array(64).fill(null); board.pieces[demo] = l.piece.toUpperCase();
  const show = () => { board.targets = E.pieceTargets(l.piece, demo, []); board.reveal = performance.now(); board.kick(); say(l.talk); };
  show();
  S.main.querySelector('[data-again]').onclick = show;
  S.main.querySelector('[data-go]').onclick = () => challenge(i, false);
  board.onTap = () => show();
}

function challenge(i, guided) {
  const l = LESSONS[i];
  layout(`<div class="cw"><canvas width="172" height="172"></canvas><div><small>Minirreto</small><h2>${l.who}</h2></div></div>
    <p data-msg>${l.goal}</p><p class="count" data-count></p><div class="row"><button data-hint>Pista</button><button data-reset>Empezar de nuevo</button><button data-learn>Ver cómo se mueve</button></div>`);
  drawPiece(S.main.querySelector('.cw canvas').getContext('2d'), l.piece, true, 86, 84, 150, { face: true });
  const m = mode = { kind: 'lesson', i, at: E.sq(l.start), stars: l.stars.map(E.sq), used: 0, guided };
  board.faces = true;
  const msg = t => { S.main.querySelector('[data-msg]').textContent = t; say(t); };
  const sync = () => {
    board.pieces = Array(64).fill(null); board.pieces[m.at] = l.piece.toUpperCase();
    board.stars = m.stars; board.sel = -1; board.targets = [];
    board.hint = -1; board.hintTo = m.guided ? E.bestStarStep(l.piece, m.at, m.stars) : -1;
    S.main.querySelector('[data-count]').textContent = `Movimientos: ${m.used} de ${l.moves}`;
    board.draw();
  };
  sync(); say(l.goal);
  const select = () => { board.sel = m.at; board.targets = E.pieceTargets(l.piece, m.at, m.stars); board.draw(); };
  const go = async to => {
    const from = m.at; board.sel = -1; board.targets = []; board.hintTo = -1;
    await board.animate(from, to, l.piece.toUpperCase());
    m.at = to; m.used++;
    if (m.stars.includes(to)) { m.stars = m.stars.filter(s => s !== to); T().sfx.star(); } else T().tone(520, .08, 'triangle', .05);
    sync();
    if (!m.stars.length) return lessonDone(i);
    if (m.used >= l.moves) {
      msg('¡Casi lo tienes! Vamos a intentarlo otra vez. Te enseño el camino con una casilla rosa.');
      await wait(1600); challenge(i, true);
    } else if (E.minStarMoves(l.piece, m.at, m.stars) > l.moves - m.used) {
      msg('Buen movimiento. Hay un camino más corto: pulsa empezar de nuevo o pide una pista.');
    }
  };
  board.onTap = (s, how) => {
    if (mode !== m || board.anim) return;
    if (s === m.at) { if (how === 'down') select(); return; }
    if (board.sel === m.at && E.pieceTargets(l.piece, m.at, m.stars).includes(s)) go(s);
    else if (how === 'down') { select(); T().say('Toca una de las casillas con punto.'); }
  };
  S.main.querySelector('[data-hint]').onclick = () => {
    const best = E.minStarMoves(l.piece, m.at, m.stars) <= l.moves - m.used ? E.bestStarStep(l.piece, m.at, m.stars) : -1;
    if (best < 0) { msg('Empecemos de nuevo, esta vez te ayudo.'); challenge(i, true); return; }
    board.hintTo = best; board.draw(); say('Prueba a mover a la casilla rosa.');
  };
  S.main.querySelector('[data-reset]').onclick = () => challenge(i, m.guided);
  S.main.querySelector('[data-learn]').onclick = () => lesson(i);
  if (window.__TYO_TEST__) testHook.solveLesson = async () => {
    while (mode === m && m.stars.length) await go(E.bestStarStep(l.piece, m.at, m.stars));
  };
}

async function lessonDone(i) {
  const l = LESSONS[i], first = !data.lessons[l.piece];
  data.lessons[l.piece] = true; write();
  T().award('thiago', 'ajedrez', 'leccion-' + l.piece);
  mode = { kind: 'done' };
  celebrate('¡Estrellas conseguidas!');
  say(`¡Muy bien, Thiago! Ya sabes mover ${l.piece === 'q' || l.piece === 'r' ? 'a la' : 'al'} ${E.PIECE_NAMES[l.piece]}.`);
  const side = S.main.querySelector('.sheet');
  side.insertAdjacentHTML('beforeend', `<p>${first ? '¡Has ganado una pegatina para tu álbum!' : '¡Otra vez perfecto!'}</p><div class="row"><button class="cta" data-next>${i < 5 ? 'Siguiente lección ▶' : 'Problemas de mate ▶'}</button><button data-menu>Menú</button></div>`);
  side.querySelector('[data-next]').onclick = () => (i < 5 ? lesson(i + 1) : puzzle(firstUnsolved()));
  side.querySelector('[data-menu]').onclick = home;
}

/* ---- problemas ---- */
const firstUnsolved = () => { const i = PUZZLES.findIndex((_, k) => !data.mates[k]); return i < 0 ? 0 : i; };

function puzzle(i) {
  read();
  const [fen, lv] = PUZZLES[i], pos = E.parseFEN(fen), mates = E.matingMoves(pos);
  S.title('Mate en 1'); S.extra('Problemas', home);
  layout(`<small>Problema ${i + 1} de ${PUZZLES.length} · ${LEVEL_NAMES[lv]}${data.mates[i] ? ' · ✓' : ''}</small><h2>¡Da jaque mate!</h2>
   <p data-msg>Juegan las blancas. Encuentra la jugada que deja al rey negro sin escapatoria.</p>
   <div class="row"><button data-hint>Pista</button><button data-prev ${i ? '' : 'disabled'}>◀</button><button data-next>${i < PUZZLES.length - 1 ? 'Siguiente ▶' : 'Menú'}</button></div>`);
  const m = mode = { kind: 'puzzle', i, pos, fails: 0, hints: 0, solved: false };
  board.faces = false;
  const msg = t => { S.main.querySelector('[data-msg]').textContent = t; say(t); };
  const sync = () => { board.pieces = m.pos.b; board.stars = []; board.draw(); };
  sync();
  say(i === 0 ? 'Juegan las blancas. Mueve una pieza para dar jaque mate: el rey negro no podrá escapar.' : 'Juegan las blancas. ¡Da jaque mate en una jugada!');
  const showHint = () => {
    const best = mates[0];
    m.hints++;
    board.hint = best.from;
    if (m.hints >= 2) board.hintTo = best.to;
    board.draw();
    msg(m.hints >= 2 ? `Lleva ${art(best.piece)} a la casilla rosa.` : `Pista: usa ${art(best.piece)} que brilla en amarillo.`);
  };
  const play = async mv => {
    board.sel = -1; board.targets = [];
    await board.animate(mv.from, mv.to, mv.promo || mv.piece);
    const next = E.makeMove(m.pos, mv);
    board.last = mv; board.pieces = next.b;
    if (E.isCheckmate(next)) {
      board.glow = E.kingSquare(next.b, 'b'); board.hint = board.hintTo = -1; board.draw();
      T().sfx.win();
      return puzzleDone(i);
    }
    m.fails++;
    T().tone(330, .14, 'triangle', .06);
    msg(E.inCheck(next) ? '¡Jaque! Muy bien pensado, pero el rey todavía puede escapar. Prueba otra jugada.' : 'Buena idea, pero así el rey no queda en jaque. ¡Prueba otra jugada!');
    board.draw();
    await wait(1500);
    if (mode !== m) return;
    board.last = null; sync();
    if (m.fails >= 2 && m.hints < 1) showHint();
  };
  board.onTap = (s, how) => {
    if (mode !== m || m.solved || board.anim) return;
    const own = m.pos.b[s] && E.color(m.pos.b[s]) === 'w';
    const legal = E.legalMoves(m.pos);
    if (board.sel >= 0) {
      const mv = legal.find(x => x.from === board.sel && x.to === s && (!x.promo || x.promo === 'Q'));
      if (mv) { play(mv); return; }
    }
    if (own && how === 'down') {
      board.sel = s; board.targets = legal.filter(x => x.from === s).map(x => x.to);
      if (!board.targets.length) T().say('Esa pieza no se puede mover ahora.');
      board.draw();
    } else if (how === 'down') { board.sel = -1; board.targets = []; board.draw(); }
  };
  S.main.querySelector('[data-hint]').onclick = showHint;
  S.main.querySelector('[data-prev]').onclick = () => i && puzzle(i - 1);
  S.main.querySelector('[data-next]').onclick = () => (i < PUZZLES.length - 1 ? puzzle(i + 1) : home());
  if (window.__TYO_TEST__) testHook.solvePuzzle = () => play(mates.find(x => !x.promo || x.promo === 'Q'));
}

const art = p => ({ p: 'el peón', n: 'el caballo', b: 'el alfil', r: 'la torre', q: 'la dama', k: 'el rey' })[p.toLowerCase()];

function puzzleDone(i) {
  mode.solved = true;
  const before = Object.keys(data.mates).length;
  data.mates[i] = true; write();
  const now = Object.keys(data.mates).length;
  for (const n of MATE_MILESTONES) if (before < n && now >= n) T().award('thiago', 'ajedrez', 'mates-' + n);
  const msgs = ['¡Jaque mate! ¡Eres un campeón, Thiago!', '¡Jaque mate! ¡Qué buena jugada!', '¡Jaque mate! El rey negro no puede escapar.'];
  celebrate('¡Jaque mate!');
  const t = msgs[i % 3];
  S.main.querySelector('[data-msg]').textContent = t + ` Llevas ${now} de ${PUZZLES.length}.`;
  say(t);
  const nx = S.main.querySelector('[data-next]'); nx.classList.add('cta');
}

/* ---------------- tarjeta del mundo (480x240) ---------------- */
function paintCard(g, w, h) {
  sky(g, w, h, '#2a1a5e', '#6a3fb0');
  sparkles(g, w, h, 40, 11);
  // tablero en perspectiva
  const top = 128, bot = h, cx = w / 2;
  for (let r = 0; r < 6; r++) {
    const y0 = top + (bot - top) * (r / 6) ** 1.25, y1 = top + (bot - top) * ((r + 1) / 6) ** 1.25;
    const s0 = .45 + .55 * (r / 6), s1 = .45 + .55 * ((r + 1) / 6);
    for (let f = 0; f < 10; f++) {
      const xa = (f - 5) / 5, xb = (f - 4) / 5;
      g.beginPath();
      g.moveTo(cx + xa * w * .6 * s0, y0); g.lineTo(cx + xb * w * .6 * s0, y0);
      g.lineTo(cx + xb * w * .6 * s1, y1); g.lineTo(cx + xa * w * .6 * s1, y1); g.closePath();
      g.fillStyle = (r + f) % 2 ? DARK : LIGHT; g.fill();
    }
  }
  const fade = g.createLinearGradient(0, top, 0, top + 30); fade.addColorStop(0, '#6a3fb0'); fade.addColorStop(1, 'rgba(106,63,176,0)');
  g.fillStyle = fade; g.fillRect(0, top, w, 30);
  drawPiece(g, 'r', true, 70, 150, 92, { face: true });
  drawPiece(g, 'k', true, 190, 128, 150, { face: true });
  drawPiece(g, 'q', true, 300, 132, 140, { face: true });
  drawPiece(g, 'n', true, 410, 152, 96, { face: true });
  drawPiece(g, 'p', false, 250, 205, 60);
  drawPiece(g, 'b', false, 130, 212, 62);
  star(g, 360, 44, 18); star(g, 110, 40, 12); star(g, 430, 80, 10);
}

/* ---------------- alta del mundo ---------------- */
const testHook = {};
function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'chess', title: 'Ajedrez', accent: '#ffd23f', bg: 'radial-gradient(circle at 20% 0,#4b2a8a,#140c36 70%)', onExit: () => { mode = null; } });
  }
  T().soundtrack.play('ajedrez');
  S.show(); home();
  say('¡Bienvenido al castillo del ajedrez, Thiago! Empieza por las lecciones o resuelve un problema de jaque mate.');
}

registerWorld({ id: 'ajedrez', order: 1, kid: 'thiago', name: 'Castillo del ajedrez', hint: 'Lecciones · Mate en 1', paint: paintCard, launch });

if (window.__TYO_TEST__) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.ajedrez = { lesson: i => challenge(i, false), puzzle, hook: testHook, data: () => (read(), data) };
}
