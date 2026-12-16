// Universo del cubo, "Cubo 3D": el examen final. Mismo cubo, colores y
// controles que el Entrenador (amarillo arriba, verde delante, botones con
// nombre y arrastre de pegatinas). Mezcla real de 20 a 25 giros, cronómetro,
// récord y medalla (oro sin pistas). La pista sigue el método por capas.
import { T, testing, load, save } from './nucleo.js';
import * as C from './rubik-modelo.js';
import * as K from './rubik-capas.js';
import { makeCube, BTN, VIEW0 } from './rubik.js';

const KEY = 'tyoCubo3D';
const CSS = `
#lab .cube{position:relative;width:100%;max-width:min(62vh,540px);aspect-ratio:1;margin:0 auto}
#lab .cube canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#lab .moves{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-top:10px}
#lab .moves button{min-height:54px;padding:4px 2px;font-size:clamp(13px,2vmin,17px);line-height:1.1}
#lab .moves button b{display:block;font-size:clamp(17px,2.6vmin,22px)}
#lab .moves button.want{background:#ffd23f;color:#1d2340;box-shadow:0 0 0 3px #fff,0 3px #8a6d00}
#lab .exam-clock{font:800 clamp(26px,5vmin,44px) system-ui;color:#ffec98;letter-spacing:1px}
`;
let styled = false;
const say = t => { try { T().say(t); } catch { /* sin voz */ } };

/**
 * Empieza el examen en host. opts: onHint() (cada pista), onDone({moves, secs, depth, hints, medal, best, isNew}).
 * Devuelve {stop(), key(e)}.
 */
export function start(host, { onHint, onDone } = {}) {
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const rec = load(KEY, null);
  const depth = K.SCRAMBLE_MIN + Math.floor(Math.random() * (K.SCRAMBLE_MAX - K.SCRAMBLE_MIN + 1));
  const mix = C.scramble(depth);
  host.innerHTML = `<div class="duo"><div data-c></div><div class="sheet"><small data-info></small><div class="exam-clock" data-clock>0:00</div>
    <p data-msg>Examen final: mezcla de ${depth} giros. Resuélvelo por capas, como en el Entrenador.</p>
    <div class="line"><button class="cta" data-hint>Pista</button><button data-view>Vista inicial</button><button data-new>Otra mezcla</button></div>
    <div class="moves">${BTN.map(([m, l]) => `<button data-m="${m}"><b>${m}</b>${l}</button>`).join('')}</div></div></div>`;
  const $ = s => host.querySelector(s);
  const s = { moves: 0, hints: 0, t0: performance.now(), done: false, plan: null };
  const cube = makeCube($('[data-c]'), m => onMove(m));
  cube.state = C.applyAlg(C.solved(), mix); cube.arrow = null; cube.draw();
  const info = () => { $('[data-info]').textContent = `Examen final · ${s.moves === 1 ? '1 giro' : s.moves + ' giros'} · ${s.hints === 1 ? '1 pista' : s.hints + ' pistas'} · ${rec && rec.best != null ? 'Récord ' + K.clockText(rec.best) : 'Aún sin récord'}${s.hints ? ' · sin oro' : ''}`; };
  const msg = t => { $('[data-msg]').textContent = t; };
  const mark = m => host.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('want', b.dataset.m === m));
  const secs = () => (performance.now() - s.t0) / 1000;
  const tick = setInterval(() => { if (!s.done && host.isConnected) $('[data-clock]').textContent = K.clockText(secs()); }, 250);
  info();
  say(`Examen final, Thiago. El cubo está mezclado con ${depth} giros. Si lo resuelves sin pistas, ganas el oro.`);

  async function onMove(m) {
    if (s.done || cube.busy) return;
    cube.busy = true; cube.arrow = null; mark(null);
    await cube.turn(m); cube.busy = false;
    s.moves++;
    if (s.plan && s.plan.moves[s.plan.i] === m) s.plan.i++; else s.plan = null;
    info();
    if (C.isSolved(cube.state)) finish();
  }
  function hint() {
    if (s.done || cube.busy) return;
    if (!s.plan || s.plan.i >= s.plan.moves.length) s.plan = { ...K.planFrom(cube.state), i: 0 };
    const m = s.plan.moves[s.plan.i];
    if (!m) return;
    s.hints++; onHint && onHint();
    cube.arrow = m; mark(m); cube.draw(); info();
    const t = `Ahora toca ${s.plan.part}. Gira ${C.MOVE_TEXT[m]}. Esta pista quita el oro.`;
    msg(t); say(t);
  }
  function finish() {
    s.done = true; clearInterval(tick);
    const time = Math.round(secs() * 10) / 10;
    const { record, isNew } = K.updateRecord(rec, time, s.hints);
    save(KEY, record);
    $('[data-clock]').textContent = K.clockText(time);
    onDone && onDone({ moves: s.moves, secs: time, depth, hints: s.hints, medal: K.medal(s.hints), best: record.best, isNew });
  }
  $('[data-hint]').onclick = hint;
  $('[data-view]').onclick = () => { cube.view = { ...VIEW0 }; cube.draw(); };
  $('[data-new]').onclick = () => { stop(); api.restart && api.restart(); };
  host.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => onMove(b.dataset.m)));
  function stop() { s.done = true; clearInterval(tick); cube.dispose?.(); }
  const api = {
    stop,
    restart: null,
    key(e) { // teclado: la letra gira la cara; con mayúsculas, al revés
      const f = e.key.toUpperCase();
      if ('RLUDFB'.includes(f) && f.length === 1 && !e.repeat) onMove(e.shiftKey ? f + "'" : f);
    },
  };
  if (testing()) {
    T().test = T().test || {};
    T().test.examen = {
      state: () => ({ solved: C.isSolved(cube.state), moves: s.moves, hints: s.hints, depth, done: s.done, stage: C.nextStage(cube.state) }),
      hint, plan: () => K.planFrom(cube.state),
      // resuelve siguiendo las pistas del método por capas, con los botones del juego
      solveByHints: async (max = 400) => { for (let n = 0; n < max && !s.done; n++) { hint(); const b = host.querySelector('[data-m].want'); if (!b) return false; b.click(); await new Promise(r => setTimeout(r, 0)); while (cube.busy) await new Promise(r => setTimeout(r, 20)); } return s.done; },
    };
  }
  return api;
}
