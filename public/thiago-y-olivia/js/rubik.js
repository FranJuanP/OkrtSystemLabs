// Mundo "Entrenador del cubo" (Thiago): método por capas a partir de las dos
// primeras caras, con flechas sobre el cubo 3D, giros con botones o arrastrando,
// comprobación del resultado y modo libre con mezcla y pista.
import { T, testing, now as gnow, after, cancel, frame, cancelFrame, registerWorld, screen, load, save, celebrate, reduced, sky, sparkles, star } from './nucleo.js';
import * as C from './rubik-modelo.js';
import * as K from './rubik-capas.js';

const KEY = 'tyoRubik';
const blank = () => ({ v: 1, steps: {}, libre: 0 });
let data = blank();
const read = () => { const d = load(KEY, null); data = d && d.v === 1 ? { ...blank(), ...d } : blank(); };
const write = () => save(KEY, data);

export const STAGE_NAMES = ['las dos primeras caras', 'la segunda capa', 'la cruz amarilla', 'toda la cara amarilla', 'colocar las esquinas', 'colocar las aristas'];
export const BTN = [['R', 'Derecha ↑'], ["R'", 'Derecha ↓'], ['L', 'Izquierda ↓'], ["L'", 'Izquierda ↑'], ['U', 'Arriba ←'], ["U'", 'Arriba →'],
  ['D', 'Abajo →'], ["D'", 'Abajo ←'], ['F', 'Frente ↻'], ["F'", 'Frente ↺'], ['B', 'Atrás ↺'], ["B'", 'Atrás ↻']];
const CSS = `
#rubik .cube{position:relative;width:100%;max-width:min(66vh,560px);aspect-ratio:1;margin:0 auto}
#rubik .cube canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#rubik .moves{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:10px}
#rubik .moves button{min-height:54px;padding:4px 2px;font-size:clamp(13px,2vmin,17px);line-height:1.1}
#rubik .moves button b{display:block;font-size:clamp(17px,2.6vmin,22px)}
#rubik .moves button.want{background:#ffd23f;color:#1d2340;box-shadow:0 0 0 3px #fff,0 3px #8a6d00}
#rubik .alg{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
#rubik .alg i{font-style:normal;font-weight:800;padding:6px 10px;border-radius:10px;background:#263763;font-size:clamp(15px,2.4vmin,20px)}
#rubik .alg i.done{background:#1f6b5a;color:#b8ffe9}
#rubik .alg i.now{background:#ffd23f;color:#1d2340}
#rubik .steps{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr));gap:10px;margin-top:10px}
#rubik .steps button{text-align:left;min-height:96px;border-top:4px solid var(--tone)}
#rubik .steps button.ok{background:#1f6b5a}
#rubik .steps em{font-style:normal;display:block;color:#ffe89a;font-size:15px;margin-top:4px}
`;

/* ---------------- dibujo 3D (proyección propia sobre canvas 2D) ---------------- */
export const VIEW0 = { yaw: -0.62, pitch: 0.52 };
function project(v, view, cx, cy, f) {
  let [x, y, z] = v;
  const cy1 = Math.cos(view.yaw), sy1 = Math.sin(view.yaw);
  [x, z] = [x * cy1 + z * sy1, -x * sy1 + z * cy1];
  const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
  [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const k = f / (9 - z);
  return [cx + x * k, cy - y * k, z];
}
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const tangents = n => (n[0] ? [[0, 1, 0], [0, 0, 1]] : n[1] ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]);
const AXV = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, AXI = { x: 0, y: 1, z: 2 };

/** Pinta el cubo. anim = {axis, layer, angle} gira una capa. Devuelve los polígonos de las pegatinas (para tocar). */
export function renderCube(g, w, h, state, view, anim, arrow) {
  const cx = w / 2, cy = h / 2, f = Math.min(w, h) * 1.6;
  const items = [];
  const quad = (pts3, fill, inset, stk) => {
    const P = pts3.map(p => project(p, view, cx, cy, f));
    items.push({ P, z: P.reduce((a, p) => a + p[2], 0) / 4, fill, inset, stk });
  };
  const moving = st => anim && st.p[AXI[anim.axis]] === anim.layer;
  for (const st of state) {
    let p = st.p, n = st.n;
    if (moving(st)) { p = C.rotateAngle(p, anim.axis, anim.angle); n = C.rotateAngle(n, anim.axis, anim.angle); }
    const c = add(p, n, .5), [u, v] = tangents(st.n).map(t => (moving(st) ? C.rotateAngle(t, anim.axis, anim.angle) : t));
    const nz = project(add(c, n, 1), view, 0, 0, 1)[2] - project(c, view, 0, 0, 1)[2];
    if (nz <= 0.001) continue; // cara de espaldas
    const corner = (a, b, s) => add(add(c, u, a * s), v, b * s);
    quad([corner(-1, -1, .5), corner(1, -1, .5), corner(1, 1, .5), corner(-1, 1, .5)], '#14151c', [corner(-1, -1, .43), corner(1, -1, .43), corner(1, 1, .43), corner(-1, 1, .43)].map(q => project(add(q, n, .01), view, cx, cy, f)), st);
    items.at(-1).fill2 = C.COLORS[st.c];
  }
  if (anim) { // planos negros del corte entre la capa que gira y el resto
    const a = AXV[anim.axis], k = anim.layer * 0.5;
    const [u, v] = tangents(a);
    for (const rotd of [0, 1]) {
      const pts = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(([s, t]) => {
        let q = add(add(a.map(x => x * k), u, s), v, t);
        return rotd ? C.rotateAngle(q, anim.axis, anim.angle) : q;
      });
      quad(pts, '#14151c');
    }
  }
  items.sort((a, b) => a.z - b.z);
  const poly = P => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  g.lineJoin = 'round';
  for (const it of items) {
    poly(it.P); g.fillStyle = it.fill; g.fill(); g.strokeStyle = '#14151c'; g.lineWidth = Math.max(1, w / 400); g.stroke();
    if (it.inset) { poly(it.inset); g.fillStyle = it.fill2; g.fill(); }
  }
  if (arrow) drawArrow(g, arrow, view, cx, cy, f);
  return items.filter(i => i.stk);
}

function drawArrow(g, m, view, cx, cy, f) {
  const info = C.moveInfo(m), a = AXV[info.axis];
  // la cara (perpendicular al eje) que más mira hacia nosotros
  const cands = tangents(a).flatMap(t => [t, t.map(x => -x)]);
  let best = cands[0], bz = -9;
  for (const t of cands) { const z = project(t, view, 0, 0, 1)[2] - project([0, 0, 0], view, 0, 0, 1)[2]; if (z > bz) { bz = z; best = t; } }
  const start = add(a.map(x => x * info.layer), best, 1.72), sgn = Math.sign(info.q) * (Math.PI / 2);
  const pts = [];
  for (let i = 0; i <= 16; i++) pts.push(project(C.rotateAngle(start, info.axis, sgn * (-0.32 + 0.64 * i / 16)), view, cx, cy, f));
  const W = Math.max(6, f / 70);
  for (const [col, lw] of [['#1d2340', W + 6], ['#ffd23f', W]]) {
    g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  const [x1, y1] = pts.at(-1), [x0, y0] = pts.at(-3), ang = Math.atan2(y1 - y0, x1 - x0), L = W * 2.6;
  g.beginPath(); g.moveTo(x1 + Math.cos(ang) * L * .6, y1 + Math.sin(ang) * L * .6);
  g.lineTo(x1 + Math.cos(ang + 2.3) * L, y1 + Math.sin(ang + 2.3) * L); g.lineTo(x1 + Math.cos(ang - 2.3) * L, y1 + Math.sin(ang - 2.3) * L); g.closePath();
  g.fillStyle = '#ffd23f'; g.fill(); g.strokeStyle = '#1d2340'; g.lineWidth = 3; g.stroke();
}

/* ---------------- vista interactiva ---------------- */
let S, cube = null;
export function makeCube(host, onMove) {
  host.innerHTML = '<div class="cube"><canvas></canvas></div>';
  const cv = host.querySelector('canvas'), g = cv.getContext('2d');
  const K = { cv, g, state: C.solved(), view: { ...VIEW0 }, anim: null, queue: [], arrow: null, polys: [], drag: null, busy: false };
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); draw(); };
  K.ro = new ResizeObserver(fit); K.ro.observe(cv);
  function draw() {
    g.clearRect(0, 0, cv.width, cv.height);
    K.polys = renderCube(g, cv.width, cv.height, K.state, K.view, K.anim, K.anim ? null : K.arrow);
  }
  K.draw = draw;
  K.turn = m => new Promise(res => {
    const info = C.moveInfo(m), target = info.q * Math.PI / 2, t0 = gnow(), dur = reduced() ? 0 : 230 * Math.abs(info.q);
    T().tone(240 + Math.random() * 40, .05, 'triangle', .04);
    const step = now => {
      const t = dur ? Math.min(1, (now - t0) / dur) : 1, e = 1 - (1 - t) ** 3;
      K.anim = { axis: info.axis, layer: info.layer, angle: target * e };
      if (t >= 1) { K.anim = null; K.state = C.applyMove(K.state, m); draw(); res(); return; }
      draw(); frame(step);
    };
    frame(step);
  });
  // toques: arrastrar una pegatina gira su capa; arrastrar el fondo gira la vista
  const local = e => { const r = cv.getBoundingClientRect(), d = cv.width / r.width; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d]; };
  const inside = (P, [x, y]) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.setPointerCapture?.(e.pointerId);
    const pt = local(e);
    const hit = [...K.polys].reverse().find(it => inside(it.P, pt));
    K.drag = { start: pt, sticker: hit ? hit.stk : null, view: { ...K.view }, done: false };
  });
  cv.addEventListener('pointermove', e => {
    const d = K.drag; if (!d || d.done) return;
    const pt = local(e), dx = pt[0] - d.start[0], dy = pt[1] - d.start[1], far = Math.hypot(dx, dy) > cv.width * .045;
    if (!d.sticker) {
      K.view.yaw = d.view.yaw + dx / cv.width * 3; K.view.pitch = Math.max(-1.2, Math.min(1.2, d.view.pitch + dy / cv.height * 3));
      draw(); return;
    }
    if (!far || K.busy) return;
    d.done = true;
    const st = d.sticker, r = add(st.p, st.n, .5), f = Math.min(cv.width, cv.height) * 1.6;
    const P0 = project(r, K.view, 0, 0, f);
    let best = null;
    for (const t of tangents(st.n)) for (const sg of [1, -1]) {
      const axis = t[0] ? 'x' : t[1] ? 'y' : 'z', r2 = C.rotateAngle(r, axis, sg * .2), P1 = project(r2, K.view, 0, 0, f);
      const vx = P1[0] - P0[0], vy = P1[1] - P0[1], score = (vx * dx + vy * dy) / (Math.hypot(vx, vy) * Math.hypot(dx, dy) || 1);
      if (!best || score > best.score) best = { axis, sg, score, layer: st.p[AXI[axis]] };
    }
    if (!best || best.layer === 0) { T().say('Arrastra una fila o columna de fuera, no la del medio.'); return; }
    const face = Object.keys(C.MOVES).find(k => C.MOVES[k][0] === best.axis && C.MOVES[k][1] === best.layer);
    onMove(best.sg === C.MOVES[face][2] ? face : face + "'");
  });
  const up = () => { K.drag = null; };
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, up));
  K.dispose = () => K.ro.disconnect();
  frame(fit);
  return K;
}

/* ---------------- pantallas ---------------- */
const say = t => T().say(t);
let session = null;

function home() {
  session = null; read();
  T().soundtrack.play('rubik');
  S.title('Entrenador del cubo'); S.extra(null);
  const n = Object.keys(data.steps).length;
  S.main.innerHTML = `<div class="sheet"><small>Thiago · ${n} de ${C.STEPS.length} pasos · ${data.libre} cubos resueltos</small>
   <h2>El entrenador del cubo</h2><p>Ya sabes hacer las dos primeras caras. ¡Vamos a terminar el cubo por capas! Sigue las flechas amarillas.</p>
   <div class="steps">${C.STEPS.map((s, i) => `<button data-s="${i}" style="--tone:${['#18b54a', '#18b54a', '#ffd500', '#ffd500', '#ff7a00', '#1f6fe0'][i]}" class="${data.steps[s.id] ? 'ok' : ''}"><strong>${i + 1}. ${s.name}</strong><em>${data.steps[s.id] ? '★ Conseguido' : s.alg}</em></button>`).join('')}
   <button data-free style="--tone:#e8202e"><strong>Modo libre</strong><em>Mezcla el cubo y resuélvelo, con pista</em></button></div></div>`;
  S.main.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => guided(+b.dataset.s)));
  S.main.querySelector('[data-free]').onclick = freeMenu;
}

function layout(side) {
  S.main.innerHTML = `<div class="duo"><div data-c></div><div class="sheet">${side}<div class="moves">${BTN.map(([m, l]) => `<button data-m="${m}"><b>${m}</b>${l}</button>`).join('')}</div></div></div>`;
  cube?.dispose?.();
  cube = makeCube(S.main.querySelector('[data-c]'), m => session && session.onMove(m));
  S.main.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => session && session.onMove(b.dataset.m)));
  return cube;
}
const markWant = m => S.main.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('want', b.dataset.m === m));

function guided(i) {
  const step = C.STEPS[i];
  S.title(step.name); S.extra('Pasos', home);
  layout(`<small>Paso ${i + 1} de ${C.STEPS.length}</small><h2>${step.name}</h2><div class="alg" data-alg></div><p class="say" data-msg></p>
    <div class="row"><button data-again>Explícamelo</button><button data-reset>Empezar de nuevo</button><button data-view>Vista inicial</button></div>`);
  const seq = C.quarters(step.alg);
  const s = session = { kind: 'guided', i, step, seq, idx: 0, fails: 0 };
  cube.state = C.stepStart(step);
  const msg = t => { S.main.querySelector('[data-msg]').textContent = t; };
  const sync = () => {
    S.main.querySelector('[data-alg]').innerHTML = s.seq.map((m, k) => `<i class="${k < s.idx ? 'done' : k === s.idx ? 'now' : ''}">${m}</i>`).join('');
    const want = s.seq[s.idx];
    cube.arrow = want || null; markWant(want); cube.draw();
    if (want) msg(`Gira ${C.MOVE_TEXT[want]}.`);
  };
  sync();
  say(step.talk);
  S.main.querySelector('[data-again]').onclick = () => say(step.talk + ' Ahora: ' + C.MOVE_TEXT[s.seq[s.idx]] + '.');
  S.main.querySelector('[data-reset]').onclick = () => guided(i);
  S.main.querySelector('[data-view]').onclick = () => { cube.view = { ...VIEW0 }; cube.draw(); };
  s.onMove = async m => {
    if (session !== s || cube.busy || s.idx >= s.seq.length) return;
    const want = s.seq[s.idx];
    cube.busy = true;
    if (m === want || (m === C.invertMove(want) && s.seq[s.idx + 1] === want && s.seq[s.idx - 1] !== want)) {
      if (m !== want) s.seq[s.idx + 1] = m; // media vuelta hecha al revés: también vale
      await cube.turn(m); s.idx++;
      cube.busy = false;
      if (s.idx < s.seq.length) { sync(); if (s.idx % 3 === 0) say(['¡Muy bien!', '¡Eso es!', '¡Genial!'][s.idx % 3] + ' Ahora, ' + C.MOVE_TEXT[s.seq[s.idx]] + '.'); else say(C.MOVE_TEXT[s.seq[s.idx]]); }
      else finishStep(s);
    } else {
      s.fails++;
      msg('Ese giro no era. Lo deshago por ti: mira la flecha amarilla.');
      say('Uy, ese giro no era. Lo deshago por ti. Mira la flecha amarilla: ' + C.MOVE_TEXT[want] + '.');
      await cube.turn(m); await new Promise(r => after(r, 250)); await cube.turn(C.invertMove(m));
      cube.busy = false; sync();
    }
  };
}

function finishStep(s) {
  cube.arrow = null; markWant(null); cube.draw();
  const ok = s.step.check(cube.state);
  const side = S.main.querySelector('.sheet');
  if (!ok) { say('Mmm, algo no ha salido. ¡Vamos a intentarlo otra vez!'); side.querySelector('[data-msg]').textContent = 'Algo no ha salido. Pulsa empezar de nuevo.'; return; }
  read();
  const first = !data.steps[s.step.id];
  data.steps[s.step.id] = true; write();
  T().award('thiago', 'rubik', s.step.id);
  const done = s.i === C.STEPS.length - 1;
  const t = done ? '¡Cubo resuelto, Thiago! Ya sabes todo el método por capas.' : `¡Conseguido! Ya está ${STAGE_NAMES[C.nextStage(cube.state) - 1] || 'el paso'}. Lo siguiente es ${STAGE_NAMES[C.nextStage(cube.state)]}.`;
  celebrate(done ? '¡Cubo resuelto!' : '¡Paso conseguido!');
  say(t + (first ? ' ¡Y una pegatina nueva!' : ''));
  side.querySelector('[data-msg]').textContent = t;
  side.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:8px"><button class="cta" data-next>${done ? 'Modo libre ▶' : 'Siguiente paso ▶'}</button><button data-again2>Repetir</button></div>`);
  side.querySelector('[data-next]').onclick = () => (done ? freeMenu() : guided(s.i + 1));
  side.querySelector('[data-again2]').onclick = () => guided(s.i);
}

function freeMenu() {
  session = null;
  S.title('Modo libre'); S.extra('Pasos', home);
  S.main.innerHTML = `<div class="sheet" style="max-width:720px;margin:auto"><small>Modo libre</small><h2>¿Cuánto lo mezclamos?</h2><p>Elige una mezcla. Si te atascas, pulsa la pista.</p>
    <div class="steps">${[[4, 'Suave'], [8, 'Mediana'], [15, 'Fuerte'], [25, 'Total']].map(([n, l], i) => `<button data-n="${n}" style="--tone:${['#18b54a', '#ffd500', '#ff7a00', '#e8202e'][i]}"><strong>${l}</strong><em>${n} giros</em></button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-n]').forEach(b => (b.onclick = () => free(+b.dataset.n)));
}

function free(n) {
  S.title('Modo libre'); S.extra('Pasos', home);
  layout(`<small>Modo libre · mezcla de ${n}</small><h2>¡A resolverlo!</h2><p class="say" data-msg>Gira el cubo con los botones o arrastrando las pegatinas.</p>
    <div class="row"><button class="cta" data-hint>Pista</button><button data-new>Otra mezcla</button><button data-view>Vista inicial</button></div>`);
  const sc = C.scramble(n);
  const s = session = { kind: 'free', n, hist: [...sc], moves: 0, hints: 0, plan: null };
  cube.state = C.applyAlg(C.solved(), sc); cube.arrow = null; cube.draw();
  say('Cubo mezclado. ¡A resolverlo! Si te atascas, pulsa la pista.');
  const msg = t => { S.main.querySelector('[data-msg]').textContent = t; };
  S.main.querySelector('[data-new]').onclick = () => free(n);
  S.main.querySelector('[data-view]').onclick = () => { cube.view = { ...VIEW0 }; cube.draw(); };
  // pista del método por capas (la misma del Cubo 3D del Universo): se sigue el plan mientras el niño lo haga
  S.main.querySelector('[data-hint]').onclick = () => {
    if (cube.busy) return;
    if (!s.plan || s.plan.i >= s.plan.moves.length) s.plan = { ...K.planFrom(cube.state), i: 0 };
    const m = s.plan.moves[s.plan.i];
    if (!m) return;
    s.hints++;
    cube.arrow = m; markWant(m); cube.draw();
    const t = `Ahora toca ${s.plan.part}. Una pista: gira ${C.MOVE_TEXT[m]}.`;
    msg(t); say(t);
  };
  s.onMove = async m => {
    if (session !== s || cube.busy) return;
    cube.busy = true; cube.arrow = null; markWant(null);
    await cube.turn(m); cube.busy = false;
    s.hist.push(m); s.moves++;
    if (s.plan && s.plan.moves[s.plan.i] === m) s.plan.i++; else s.plan = null;
    if (C.isSolved(cube.state)) {
      read(); data.libre++; write();
      T().award('thiago', 'rubik', 'libre');
      celebrate('¡Cubo resuelto!');
      const t = `¡Increíble, Thiago! Cubo resuelto en ${s.moves} giros${s.hints ? ' con ' + s.hints + ' pistas' : ' y sin pistas'}.`;
      msg(t); say(t);
      session = null;
    }
  };
  if (testing()) testHook.hint = () => S.main.querySelector('[data-hint]').click();
  if (testing()) testHook.solveFree = async () => { for (const m of C.invertAlg(C.simplify(s.hist)).flatMap(x => C.quarters([x]))) await s.onMove(m); };
}

/* ---------------- tarjeta ---------------- */
function paintCard(g, w, h) {
  sky(g, w, h, '#06324a', '#0c6b7a');
  sparkles(g, w, h, 30, 9);
  // anillos
  g.strokeStyle = 'rgba(114,249,209,.35)'; g.lineWidth = 3;
  for (const r of [70, 100]) { g.beginPath(); g.ellipse(w / 2, h / 2 + 10, r * 1.9, r * .55, -.12, 0, 7); g.stroke(); }
  const state = C.applyAlg(C.solved(), "R U R' F");
  g.save(); g.translate(w / 2 - 130, h / 2 - 130); renderCube(g, 260, 260, state, { yaw: -0.65, pitch: 0.5 }, null, 'R'); g.restore();
  // cubitos flotando
  g.save(); g.translate(38, 30); renderCube(g, 80, 80, C.applyAlg(C.solved(), 'U F'), { yaw: 0.4, pitch: 0.6 }); g.restore();
  g.save(); g.translate(370, 130); renderCube(g, 86, 86, C.applyAlg(C.solved(), "R' D"), { yaw: -1.1, pitch: -0.4 }); g.restore();
  star(g, 420, 46, 14); star(g, 72, 186, 10);
}

/* ---------------- alta ---------------- */
const testHook = {};
function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'rubik', title: 'Entrenador del cubo', accent: '#ffd500', bg: 'radial-gradient(circle at 30% 0,#0d5a6e,#061a2e 70%)', onExit: () => { session = null; }, pause: {} });
  }
  S.show(); home();
  say('¡Hola, Thiago! Ya sabes hacer las dos primeras caras. Vamos a aprender a terminar el cubo.');
}

registerWorld({ id: 'rubik', order: 3, kid: 'thiago', name: 'Entrenador del cubo', hint: 'Método por capas · Modo libre', paint: paintCard, launch });

if (testing()) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.rubik = {
    step: guided, free,
    solveStep: async () => { const s = session; while (session === s && s.idx < s.seq.length) await s.onMove(s.seq[s.idx]); },
    wrong: () => session && session.onMove("D'"),
    hook: testHook, solved: () => cube && C.isSolved(cube.state), data: () => (read(), data),
  };
}
