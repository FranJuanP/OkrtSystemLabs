// Mundo "Escuela de Olivia" (4 años): colores, contar del 1 al 10 y primeras
// letras. Todo guiado por voz, botones enormes, repetición a los 8 s sin tocar
// y premio con animación. Ningún texto es imprescindible para jugar.
import { T, testing, now as gnow, after, cancel, frame, cancelFrame, registerWorld, screen, load, save, celebrate, reduced, idle, sky, sparkles, star, rr, shadowText } from './nucleo.js';
import * as L from './escuela-logica.js';

const KEY = 'tyoEscuela';
const blank = () => ({ v: 1, done: {} });
let data = blank();
const read = () => { const d = load(KEY, null); data = d && d.v === 1 ? { ...blank(), ...d } : blank(); };
const write = () => save(KEY, data);

const CSS = `
#school main{justify-content:flex-start;padding:0}
#school .stage{position:relative;width:100%;height:calc(100vh - 86px);height:calc(100dvh - 86px);min-height:320px}
#school .stage>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;border-radius:24px}
#school .acts{display:grid;grid-template-columns:repeat(3,1fr);gap:clamp(10px,3vmin,28px);height:100%;align-content:center;padding:clamp(6px,2vmin,20px)}
#school .acts button{background:#fff;border:0;border-radius:32px;padding:10px;box-shadow:0 10px 0 rgba(0,0,0,.18);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:0;color:#1d2340}
#school .acts button canvas{width:100%;max-width:300px;aspect-ratio:1;height:auto}
#school .acts button span{font-size:clamp(18px,3.4vmin,30px)}
#school .acts button.ok span::after{content:' ★';color:#ffb800}
@media (max-aspect-ratio:4/5){#school .acts{grid-template-columns:1fr;grid-auto-rows:1fr}#school .acts button{flex-direction:row}#school .acts button canvas{max-width:none;width:auto;height:100%;max-height:26vh}}
`;

let S, act = null;
const say = t => T().say(t);
const rnd = L.rng();

/* ---------------- dibujos ---------------- */
function balloon(g, x, y, r, col, wob = 0) {
  g.save();
  g.strokeStyle = 'rgba(60,60,80,.6)'; g.lineWidth = Math.max(1.5, r * .04);
  g.beginPath(); g.moveTo(x, y + r * 1.2);
  for (let k = 1; k <= 6; k++) g.lineTo(x + Math.sin(k * 1.3 + wob) * r * .12, y + r * 1.2 + k * r * .28);
  g.stroke();
  g.fillStyle = col;
  g.beginPath(); g.ellipse(x, y, r * .86, r, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(x - r * .14, y + r * 1.14); g.lineTo(x + r * .14, y + r * 1.14); g.lineTo(x, y + r * .96); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * .32, y - r * .4, r * .16, r * .28, -.5, 0, 7); g.fill();
  g.restore();
}
function cat(g, x, y, s, col, t = 0, happy = false) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  const dark = '#3a2a3a';
  g.lineWidth = 4; g.strokeStyle = dark; g.lineJoin = 'round';
  // cola
  g.beginPath(); g.moveTo(30, 20); g.quadraticCurveTo(70, 10 + Math.sin(t * 4) * 14, 55, -30); g.lineWidth = 12; g.strokeStyle = col; g.stroke();
  g.lineWidth = 4; g.strokeStyle = dark;
  // cuerpo y cabeza
  g.fillStyle = col;
  g.beginPath(); g.ellipse(5, 22, 38, 26, 0, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-42, -36); g.lineTo(-34, -72); g.lineTo(-12, -48); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-2, -48); g.lineTo(16, -72); g.lineTo(22, -34); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(-12, -26, 34, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#ffb3c7'; g.beginPath(); g.moveTo(-35, -52); g.lineTo(-32, -64); g.lineTo(-22, -50); g.fill();
  // cara
  g.fillStyle = dark;
  if (happy) { g.lineWidth = 4; g.beginPath(); g.arc(-25, -28, 6, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(1, -28, 6, Math.PI, 0); g.stroke(); }
  else { g.beginPath(); g.arc(-25, -30, 6, 0, 7); g.fill(); g.beginPath(); g.arc(1, -30, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-23, -32, 2, 0, 7); g.fill(); g.beginPath(); g.arc(3, -32, 2, 0, 7); g.fill(); }
  g.fillStyle = '#ff7aa2'; g.beginPath(); g.moveTo(-16, -20); g.lineTo(-8, -20); g.lineTo(-12, -15); g.closePath(); g.fill();
  g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.arc(-16, -14, 4, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(-8, -14, 4, 0, Math.PI); g.stroke();
  g.lineWidth = 2; for (const [a, b] of [[-30, -18], [-30, -12], [6, -18], [6, -12]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(a + (a < 0 ? -18 : 18), b - 3); g.stroke(); }
  g.restore();
}
const CAT_COLORS = ['#ffb066', '#c9c9d6', '#f6e3c4', '#8c8c99', '#ffd59a', '#e8a37a'];
function picture(g, pic, x, y, s) {
  g.save(); g.translate(x, y);
  const k = s / 100;
  g.scale(k, k); g.lineWidth = 4; g.strokeStyle = '#3a2a3a'; g.lineJoin = 'round';
  if (pic === 'arbol') {
    g.fillStyle = '#9b6a3f'; g.fillRect(-10, 0, 20, 45); g.strokeRect(-10, 0, 20, 45);
    g.fillStyle = '#3fbf5a'; for (const [a, b, r] of [[0, -20, 34], [-26, 0, 24], [26, 0, 24]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#ff4d5e'; for (const [a, b] of [[-12, -22], [14, -10], [-20, 6], [8, -34]]) { g.beginPath(); g.arc(a, b, 5, 0, 7); g.fill(); }
  } else if (pic === 'estrella') star(g, 0, 0, 46, '#ffd23f', '#c47f00');
  else if (pic === 'iglu') {
    g.fillStyle = '#eaf6ff'; g.beginPath(); g.arc(0, 20, 46, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
    g.lineWidth = 2; for (const yy of [6, -10]) { g.beginPath(); g.moveTo(-44, yy); g.lineTo(44, yy); g.stroke(); }
    g.fillStyle = '#2b3a67'; g.beginPath(); g.arc(0, 20, 16, Math.PI, 0); g.closePath(); g.fill();
  } else if (pic === 'oso') {
    g.fillStyle = '#b5784a'; for (const a of [-28, 28]) { g.beginPath(); g.arc(a, -28, 15, 0, 7); g.fill(); g.stroke(); }
    g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#f3d2a8'; g.beginPath(); g.ellipse(0, 14, 18, 14, 0, 0, 7); g.fill();
    g.fillStyle = '#3a2a3a'; g.beginPath(); g.arc(-14, -6, 5, 0, 7); g.arc(14, -6, 5, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 8, 7, 5, 0, 0, 7); g.fill();
  } else if (pic === 'uvas') {
    g.strokeStyle = '#3a2a3a'; g.fillStyle = '#9b59ff';
    for (const [a, b] of [[-20, -16], [0, -16], [20, -16], [-10, 2], [10, 2], [0, 20], [-20, 20], [20, 20], [-10, 38], [10, 38]].slice(0, 9)) { g.beginPath(); g.arc(a, b, 11, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#3fbf5a'; g.beginPath(); g.ellipse(14, -36, 14, 7, -.5, 0, 7); g.fill(); g.stroke();
  } else if (pic === 'olivia' || pic === 'thiago') {
    const im = faceImg(pic);
    g.beginPath(); g.arc(0, 0, 48, 0, 7); g.fillStyle = pic === 'olivia' ? '#ffd1e6' : '#ffe0e0'; g.fill();
    if (im.complete && im.naturalWidth) { g.save(); g.beginPath(); g.arc(0, 0, 46, 0, 7); g.clip(); g.drawImage(im, -46, -46, 92, 92); g.restore(); }
    g.lineWidth = 5; g.strokeStyle = pic === 'olivia' ? '#ff5c9a' : '#e11d2e'; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.stroke();
  }
  g.restore();
}
const faces = {};
function faceImg(k) { if (!faces[k]) { faces[k] = new Image(); faces[k].src = T().FACES[k]; } return faces[k]; }
const LETTER_COLORS = ['#ff4d5e', '#2f7bff', '#2fc45a', '#ff8a1f', '#9b59ff', '#ff6fb5'];

/* ---------------- menú ---------------- */
function home() {
  stopAct(); read();
  T().soundtrack.play('escuela');
  S.title('La escuela de Olivia'); S.extra(null);
  S.main.innerHTML = `<div class="stage"><div class="acts">${L.ACTIVITIES.map((a, i) => `<button data-a="${i}" class="${data.done[a.id] ? 'ok' : ''}" aria-label="${a.name}"><canvas width="300" height="300"></canvas><span>${a.name}</span></button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-a]').forEach(b => {
    const i = +b.dataset.a, g = b.querySelector('canvas').getContext('2d');
    if (i === 0) { balloon(g, 100, 110, 58, '#ff3b4e'); balloon(g, 200, 100, 58, '#2f7bff', 1); balloon(g, 150, 160, 52, '#ffd21f', 2); }
    if (i === 1) { cat(g, 110, 190, 95, '#ffb066', 0, true); cat(g, 215, 210, 70, '#c9c9d6'); shadowText(g, '1 2 3', 150, 46, 54, '#2f7bff'); }
    if (i === 2) { [['A', 70, 120, 0], ['E', 160, 90, 1], ['O', 230, 170, 4]].forEach(([l, x, y, c]) => { g.fillStyle = LETTER_COLORS[c]; rr(g, x - 48, y - 48, 96, 96, 20); g.fill(); shadowText(g, l, x, y + 4, 70); }); }
    b.onclick = () => { T().sfx.star(); start(i); };
  });
  say('¡Hola, Olivia! Elige un juego: los globos de colores, contar gatitos o las letras.');
  homeIdle?.stop(); homeIdle = idle(() => say('Toca los globos, los gatitos o las letras.'), 8000);
}
let homeIdle = null;

/* ---------------- actividad ---------------- */
function stopAct() {
  homeIdle?.stop(); homeIdle = null;
  if (!act) return;
  cancelFrame(act.raf); act.idle.stop(); act.ro.disconnect(); cancel(act.timer);
  act = null;
}

function start(i) {
  stopAct();
  const A = L.ACTIVITIES[i];
  S.title(A.name); S.extra('🏠 Juegos', home);
  S.main.innerHTML = '<div class="stage"><canvas></canvas></div>';
  const cv = S.main.querySelector('canvas'), g = cv.getContext('2d');
  const a = act = { i, id: A.id, cv, g, round: 0, objs: [], locked: false, t: 0, last: gnow(), repeats: 0, prev: null, fx: [], dpr: 1 };
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); a.dpr = d; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); a.W = r.width; a.H = r.height; layout(); };
  a.ro = new ResizeObserver(fit); a.ro.observe(cv);
  a.idle = idle(() => { a.repeats++; if (a.cur) say(a.cur.say); }, 8000);
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); a.idle.poke();
    if (a.locked) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = [...a.objs].reverse().find(o => o.tap && Math.hypot(x - o.x, y - o.y) < o.r);
    if (hit) tap(hit);
  });
  say(A.intro);
  a.timer = after(() => nextRound(), 1800);
  fit();
  a.raf = frame(loop);
}

function nextRound() {
  const a = act; if (!a) return;
  a.repeats = 0; a.locked = false; a.fx = [];
  if (a.id === 'colores') { a.cur = L.colorRound(a.round, rnd, a.prev); a.prev = a.cur.target.id; }
  if (a.id === 'contar') { a.cur = L.countRound(a.round, rnd, a.prev); a.prev = a.cur.n; }
  if (a.id === 'letras') a.cur = L.letterRound(a.round, rnd);
  build(); say(a.cur.say); a.idle.poke();
}

function build() {
  const a = act, c = a.cur;
  a.objs = [];
  if (a.id === 'colores') c.balloons.forEach((b, k) => a.objs.push({ kind: 'balloon', col: b, tap: true, k, phase: rnd() * 6, rise: 0 }));
  if (a.id === 'contar') {
    for (let k = 0; k < c.n; k++) a.objs.push({ kind: 'cat', col: CAT_COLORS[k % CAT_COLORS.length], k, vx: (rnd() < .5 ? -1 : 1) * (20 + rnd() * 30), fx: rnd(), fy: rnd(), jump: 0 });
    c.options.forEach((n, k) => a.objs.push({ kind: 'num', n, k, tap: true }));
  }
  if (a.id === 'letras') c.options.forEach((l, k) => a.objs.push({ kind: 'letter', l, k, tap: true, col: LETTER_COLORS[(k + a.round) % LETTER_COLORS.length] }));
  layout();
}

function layout() {
  const a = act; if (!a || !a.W) return;
  const { W, H } = a, port = H > W;
  const taps = a.objs.filter(o => o.tap), n = taps.length;
  if (a.id === 'colores') taps.forEach((o, k) => { o.bx = W * (k + .5) / n; o.by = H * (.42 + (k % 2) * .12); o.r = Math.min(W / n * .42, H * .2); });
  if (a.id === 'contar') {
    const size = Math.min(W / 4.2, H * .2);
    taps.forEach((o, k) => { o.x = W / 2 + (k - 1) * size * 1.25; o.y = H - size * .7; o.r = size * .55; });
    a.meadow = { x0: W * .06, x1: W * .94, y0: H * .2, y1: H - size * 1.55 };
    a.catSize = Math.max(44, Math.min(W / 7, (a.meadow.y1 - a.meadow.y0) / (port ? 3.2 : 2.2)));
    a.objs.filter(o => o.kind === 'cat').forEach(o => { o.x = a.meadow.x0 + o.fx * (a.meadow.x1 - a.meadow.x0); o.baseY = a.meadow.y0 + a.catSize * .9 + o.fy * Math.max(1, a.meadow.y1 - a.meadow.y0 - a.catSize * 1.2); });
  }
  if (a.id === 'letras') {
    const size = Math.min(W / 3.6, H * .3);
    taps.forEach((o, k) => { o.x = W / 2 + (k - 1) * size * 1.22; o.y = H * .7; o.r = size * .5; });
    a.picY = H * .25; a.picS = Math.min(H * .32, W * .3);
  }
}

async function tap(o) {
  const a = act, c = a.cur;
  if (o.kind === 'again') { T().sfx.star(); return start(a.i); }
  if (o.kind === 'home') { T().sfx.star(); return home(); }
  const right = (a.id === 'colores' && o.col === c.target) || (a.id === 'contar' && o.n === c.n) || (a.id === 'letras' && o.l === c.letter);
  if (!right) {
    o.wiggle = gnow();
    T().tone(300, .12, 'sine', .05);
    if (a.id === 'colores') say(L.retryColor(o.col.id, c.target.id));
    else if (a.id === 'letras') say(L.retryLetter(o.l, c.letter));
    else { // contar: los contamos juntas, sin castigo
      a.locked = true; say('Vamos a contarlos juntas.');
      await countCats(a, c.n, 900);
      if (act !== a) return;
      say(c.say); a.locked = false;
    }
    a.repeats = Math.max(a.repeats, 2); // a partir de aquí se ilumina la respuesta
    return;
  }
  a.locked = true;
  o.good = gnow();
  T().sfx.star();
  if (a.id === 'colores') { o.pop = gnow(); burst(a, o.x, o.y, o.col.hex); say(L.PRAISE[a.round % L.PRAISE.length] + ' ¡' + c.target.id[0].toUpperCase() + c.target.id.slice(1) + '!'); }
  if (a.id === 'contar') { await countCats(a, c.n, 650, true); if (act !== a) return; }
  if (a.id === 'letras') { burst(a, o.x, o.y, o.col); say(L.PRAISE[a.round % L.PRAISE.length] + ' La ' + c.letter + '.'); }
  a.round++;
  if (a.id === 'letras' && a.round === L.VOWELS_DONE) T().award('olivia', 'escuela', 'vocales');
  const total = a.id === 'colores' ? L.COLOR_ROUNDS : a.id === 'contar' ? L.COUNT_RANGES.length : L.LETTER_ROUNDS.length;
  a.timer = after(() => (a.round >= total ? reward() : nextRound()), 1700);
}

function countCats(a, n, step, final = false) {
  return new Promise(res => {
    const cats = a.objs.filter(o => o.kind === 'cat');
    let k = 0;
    const one = () => {
      if (act !== a) return res();
      if (k < n) { cats[k].jump = gnow(); cats[k].counted = true; T().tone(500 + k * 60, .1, 'triangle', .06); say(L.NUMBERS[k + 1]); k++; a.timer = after(one, step); }
      else { if (final) say(L.countAloud(n).split('. ')[1] + ' ' + L.PRAISE[a.round % L.PRAISE.length]); cats.forEach(c => (c.counted = false)); a.timer = after(res, final ? 600 : 300); }
    };
    one();
  });
}

function burst(a, x, y, col) {
  if (reduced()) return;
  for (let k = 0; k < 24; k++) a.fx.push({ x, y, vx: (Math.random() - .5) * 600, vy: (Math.random() - .7) * 600, life: .8, col });
}

function reward() {
  const a = act; if (!a) return;
  read();
  const first = !data.done[a.id];
  data.done[a.id] = true; write();
  T().award('olivia', 'escuela', a.id === 'letras' ? 'letras' : a.id);
  a.locked = true; a.objs = []; a.rewardT = gnow();
  celebrate('¡Bravo, Olivia!', 2600);
  say('¡Bravo, Olivia! ¡Lo has hecho genial!' + (first ? ' Tienes una pegatina nueva en tu álbum.' : ''));
  a.cur = null;
  a.idle.stop();
  a.timer = after(() => {
    if (act !== a) return;
    a.objs = [{ kind: 'again', tap: true, x: a.W * .38, y: a.H * .72, r: Math.min(a.W, a.H) * .12 }, { kind: 'home', tap: true, x: a.W * .62, y: a.H * .72, r: Math.min(a.W, a.H) * .12 }];
    a.locked = false;
    say('¿Otra vez? Toca la flecha verde. Para elegir otro juego, toca la casita.');
  }, 2800);
}

/* ---------------- bucle ---------------- */
function loop(now) {
  const a = act; if (!a) return;
  const dt = Math.min(.05, (now - a.last) / 1000); a.last = now; a.t += dt;
  const { g, dpr, W, H } = a;
  if (!W) { a.raf = frame(loop); return; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bgs = { colores: ['#8fd6ff', '#e6f7ff'], contar: ['#bdf0ff', '#f2fff0'], letras: ['#ffe1f0', '#fff8e8'] };
  sky(g, W, H, ...bgs[a.id]);
  if (a.id === 'contar') { g.fillStyle = '#8fe08a'; g.beginPath(); g.ellipse(W / 2, H * 1.02, W * .8, H * .62, 0, 0, 7); g.fill(); }
  const glow = a.repeats >= 2 && a.cur;
  const still = reduced();
  // Consignas visuales: la voz solo presenta el mundo al entrar.
  if (a.cur && !a.rewardT) {
    const fs = Math.min(26, W * .055, H * .05);
    if (a.id === 'colores') {
      shadowText(g, 'Busca este color', W / 2, H * .06, fs, '#253b66');
      g.beginPath(); g.arc(W / 2, H * .15, Math.min(W * .06, H * .045), 0, Math.PI * 2);
      g.fillStyle = a.cur.target.hex; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
    } else {
      shadowText(g, a.id === 'contar' ? '¿Cuántos gatitos hay?' : 'Busca la ' + a.cur.letter, W / 2, H * .06, fs, '#253b66');
    }
  }
  for (const o of a.objs) {
    const wig = o.wiggle && now - o.wiggle < 500 ? Math.sin((now - o.wiggle) / 30) * 8 : 0;
    if (o.kind === 'balloon') {
      if (o.pop) { const k = (now - o.pop) / 400; if (k > 1) continue; g.globalAlpha = 1 - k; }
      o.x = o.bx + (still ? 0 : Math.sin(a.t * 1.3 + o.phase) * 14) + wig;
      o.y = o.by + (still ? 0 : Math.sin(a.t * .9 + o.phase) * 18);
      if (glow && o.col === a.cur.target) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(o.x, o.y, o.r * (1.2 + Math.sin(a.t * 6) * .06), 0, 7); g.fill(); }
      balloon(g, o.x, o.y, o.r, o.col.hex, a.t * 2 + o.phase);
      g.globalAlpha = 1;
    } else if (o.kind === 'cat') {
      const m = a.meadow;
      if (!still) { o.x += o.vx * dt; if (o.x < m.x0 + a.catSize * .5 || o.x > m.x1 - a.catSize * .5) o.vx *= -1; o.x = Math.max(m.x0 + a.catSize * .5, Math.min(m.x1 - a.catSize * .5, o.x)); }
      const jy = o.jump && now - o.jump < 450 ? -Math.sin((now - o.jump) / 450 * Math.PI) * a.catSize * .5 : (still ? 0 : -Math.abs(Math.sin(a.t * 5 + o.fx * 9)) * a.catSize * .05);
      g.save(); g.translate(o.x, o.baseY + jy); if (o.vx < 0) g.scale(-1, 1);
      if (o.counted) { g.fillStyle = 'rgba(255,230,80,.7)'; g.beginPath(); g.arc(0, -a.catSize * .1, a.catSize * .75, 0, 7); g.fill(); }
      cat(g, 0, 0, a.catSize, o.col, a.t + o.fx * 5, !!o.counted);
      g.restore();
    } else if (o.kind === 'num' || o.kind === 'letter') {
      const hot = glow && ((o.kind === 'num' && o.n === a.cur.n) || (o.kind === 'letter' && o.l === a.cur.letter));
      const s = o.r * (o.good && now - o.good < 400 ? 1.15 : 1) * (hot ? 1 + Math.sin(a.t * 6) * .05 : 1);
      g.save(); g.translate(o.x + wig, o.y);
      if (hot) { g.fillStyle = 'rgba(255,220,60,.8)'; rr(g, -s * 1.12, -s * 1.12, s * 2.24, s * 2.24, s * .5); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,.18)'; rr(g, -s, -s + 8, s * 2, s * 2, s * .4); g.fill();
      g.fillStyle = o.kind === 'num' ? '#ffffff' : o.col; rr(g, -s, -s, s * 2, s * 2, s * .4); g.fill();
      if (o.kind === 'num') {
        shadowText(g, String(o.n), 0, -s * .22, s * .95, '#2f7bff');
        const cols = 5, dot = s * .12;
        for (let k = 0; k < o.n; k++) { g.fillStyle = '#ff8a1f'; g.beginPath(); g.arc(-s * .6 + (k % cols) * s * .3, s * .45 + Math.floor(k / cols) * s * .28, dot, 0, 7); g.fill(); }
      } else shadowText(g, o.l, 0, s * .06, s * 1.35);
      g.restore();
    } else if (o.kind === 'again' || o.kind === 'home') {
      g.save(); g.translate(o.x, o.y);
      g.fillStyle = o.kind === 'again' ? '#2fc45a' : '#ffb800'; g.beginPath(); g.arc(0, 0, o.r, 0, 7); g.fill();
      g.fillStyle = '#fff';
      if (o.kind === 'again') { g.beginPath(); g.moveTo(-o.r * .3, -o.r * .45); g.lineTo(o.r * .5, 0); g.lineTo(-o.r * .3, o.r * .45); g.closePath(); g.fill(); }
      else { g.beginPath(); g.moveTo(0, -o.r * .55); g.lineTo(o.r * .55, -o.r * .05); g.lineTo(-o.r * .55, -o.r * .05); g.closePath(); g.fill(); g.fillRect(-o.r * .38, -o.r * .08, o.r * .76, o.r * .55); g.fillStyle = '#ffb800'; g.fillRect(-o.r * .1, o.r * .15, o.r * .2, o.r * .32); }
      g.restore();
    }
  }
  if (a.id === 'letras' && a.cur) picture(g, a.cur.pic, W / 2, a.picY, a.picS);
  if (a.rewardT) {
    const k = Math.max(0.01, Math.min(1, (now - a.rewardT) / 700));
    star(g, W / 2, H * .34, Math.min(W, H) * .22 * (still ? 1 : k), '#ffd23f', '#c47f00');
    const im = faceImg('olivia');
    if (im.complete && im.naturalWidth) { const s = Math.min(W, H) * .16 * (still ? 1 : k); g.save(); g.beginPath(); g.arc(W / 2, H * .34, s, 0, 7); g.clip(); g.drawImage(im, W / 2 - s, H * .34 - s, s * 2, s * 2); g.restore(); }
  }
  a.fx = a.fx.filter(p => (p.life -= dt) > 0);
  for (const p of a.fx) { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = p.life / .8; g.fillStyle = p.col; g.fillRect(p.x, p.y, 8, 8); }
  g.globalAlpha = 1;
  a.raf = frame(loop);
}

/* ---------------- tarjeta ---------------- */
function paintCard(g, w, h) {
  sky(g, w, h, '#8fd6ff', '#fff3fb');
  sparkles(g, w, h, 20, 3, '#ffffff');
  g.fillStyle = '#8fe08a'; g.beginPath(); g.ellipse(w / 2, h * 1.05, w * .75, h * .35, 0, 0, 7); g.fill();
  balloon(g, 70, 70, 34, '#ff3b4e', 0); balloon(g, 120, 52, 30, '#2f7bff', 1); balloon(g, 400, 66, 34, '#ffd21f', 2); balloon(g, 440, 100, 26, '#9b59ff', 3);
  [['A', 190, 70, 0], ['E', 250, 52, 1], ['O', 310, 74, 4]].forEach(([l, x, y, c]) => { g.fillStyle = LETTER_COLORS[c]; rr(g, x - 26, y - 26, 52, 52, 12); g.fill(); shadowText(g, l, x, y + 2, 38); });
  cat(g, 170, 200, 70, '#ffb066', 0, true); cat(g, 300, 208, 60, '#c9c9d6', 1); cat(g, 400, 214, 48, '#f6e3c4', 2);
  shadowText(g, '1  2  3', 240, 140, 30, '#2f7bff');
}

/* ---------------- alta ---------------- */
function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'school', title: 'La escuela de Olivia', accent: '#ff5c9a', bg: 'linear-gradient(#ffd6ec,#c9ecff)', onExit: () => stopAct(), pause: {
      onResume() { if (act && act.cur && !act.locked) { say(act.cur.say); act.idle.poke(); } },
    } });
    S.root.style.color = '#1d2340';
  }
  S.show(); home();
}

registerWorld({ id: 'escuela', order: 4, kid: 'olivia', name: 'La escuela de Olivia', hint: 'Colores · Contar · Letras', paint: paintCard, launch });

if (testing()) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.escuela = {
    start,
    // toca la respuesta buena de la ronda actual
    answer: () => { const a = act; if (!a || a.locked || !a.cur) return false; const c = a.cur; const o = a.objs.find(o => o.tap && ((a.id === 'colores' && o.col === c.target) || (a.id === 'contar' && o.n === c.n) || (a.id === 'letras' && o.l === c.letter))); if (o) tap(o); return !!o; },
    wrong: () => { const a = act; if (!a || a.locked || !a.cur) return false; const c = a.cur; const o = a.objs.find(o => o.tap && !((a.id === 'colores' && o.col === c.target) || (a.id === 'contar' && o.n === c.n) || (a.id === 'letras' && o.l === c.letter))); if (o) tap(o); return !!o; },
    state: () => act && { id: act.id, round: act.round, locked: act.locked, reward: !!act.rewardT },
    data: () => (read(), data),
  };
}
