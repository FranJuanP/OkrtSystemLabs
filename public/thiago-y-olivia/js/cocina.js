// Mundo "La cocina de la Abu" (Olivia, 4 años): hacer magdalenas, poner la
// mesa y fregar los platos con la Abu. Todo guiado por voz, botones enormes,
// repetición a los 8 s sin tocar, nada que castigue y ningún texto
// imprescindible para jugar. El horno lo abre y lo cierra siempre la Abu.
import { T, testing, now as gnow, after, cancel, frame, cancelFrame, registerWorld, screen, load, save, celebrate, reduced, idle, sky, sparkles, star } from './nucleo.js';
import * as L from './cocina-logica.js';
import * as D from './cocina-dibujo.js';
import { rng } from './escuela-logica.js';
import * as Album from './album-datos.js';
import { drawSticker } from './album-pegatinas.js';

const MUSIC = 4; // pista de Olivia (legado-4) hasta que la cocina tenga la suya
const PAGE = 'cocina';
const APRON = '#ff5c9a'; // el delantalito de Olivia

let data = L.blank();
const read = () => { data = L.migrate(load(L.STORE_KEY, null)); return data; };
const write = () => save(L.STORE_KEY, data);

const CSS = `
#kitchen main{justify-content:flex-start;padding:0}
#kitchen>header button{min-height:64px;min-width:64px}
#kitchen .stage{position:relative;width:100%;height:calc(100vh - 96px);height:calc(100dvh - 96px);min-height:320px}
#kitchen .stage>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;border-radius:24px}
#kitchen .acts{display:grid;grid-template-columns:repeat(3,1fr);gap:clamp(10px,3vmin,28px);height:100%;align-content:center;padding:clamp(6px,2vmin,20px)}
#kitchen .acts button{background:#fff;border:0;border-radius:32px;padding:10px;box-shadow:0 10px 0 rgba(0,0,0,.18);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:64px;color:#1d2340}
#kitchen .acts button canvas{width:100%;max-width:300px;aspect-ratio:1;height:auto}
#kitchen .acts button span{font-size:clamp(18px,3.4vmin,30px)}
#kitchen .acts button.ok span::after{content:' ★';color:#ffb800}
@media (max-aspect-ratio:4/5){#kitchen .acts{grid-template-columns:1fr;grid-auto-rows:1fr}#kitchen .acts button{flex-direction:row}#kitchen .acts button canvas{max-width:none;width:auto;height:100%;max-height:26vh}}
#kitchen .win{position:absolute;inset:0;margin:auto;width:min(94%,640px);height:max-content;max-height:96%;overflow:auto;text-align:center;background:#fffaf0;color:#1d2340;border:6px solid #ff9cc6}
#kitchen .win canvas.pic{width:min(100%,480px);height:auto;aspect-ratio:2/1;display:block;margin:0 auto}
#kitchen .win .row{margin-top:8px}
#kitchen .win .row button{width:96px;height:96px;border-radius:50%;padding:0;border:0;box-shadow:0 6px 0 rgba(0,0,0,.2)}
#kitchen .win .row svg{width:54%;height:54%}
#kitchen .co-stk{display:block;margin:6px auto 0;width:96px;height:96px}
`;
const ICON = {
  play: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.8 L8.6 5 L3 8.2Z" fill="#fff"/></svg>',
  home: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.2 L9.4 5.2 H8 V8.8 H2 V5.2 H.6Z" fill="#fff"/></svg>',
};

let S, act = null, homeIdle = null, praiseN = 0, praisePrev = -1;
// Olivia tiene 4 años: aquí todo se dice en voz alta (consignas, colores y la Abu), como en la cuadra
const say = t => (T().speak || T().say)(t);
const rnd = rng();

/* ---------------- personas: las de los mundos de siempre ---------------- */
const person = (g, who, x, y, scale, o = {}) => T().drawKid?.(g, who, x, y, { scale, ...o });
const laAbu = (g, x, y, k, o = {}) => person(g, 'tomasa', x, y, k, o);
const olivia = (g, x, y, k, o = {}) => person(g, 'olivia', x, y, k, { apron: APRON, ...o });
const face = (g, who, x, y, size) => T().drawFace?.(g, who, x, y, size);

/* ---------------- sonidos ---------------- */
function ding() { T().tone(1568, .25, 'sine', .07); after(() => T().tone(2093, .4, 'sine', .06), 180); }
function pop() { T().tone(700 + Math.random() * 500, .05, 'sine', .03); }
function clink() { T().tone(2400, .06, 'triangle', .04); after(() => T().tone(3100, .08, 'triangle', .03), 60); }

/* ---------------- dibujos de las tarjetas ---------------- */
function paintAct(i, g, w = 300, h = 300) {
  if (i === 0) {
    D.kitchen(g, w, h, h * .62, { window: false });
    D.bowl(g, w * .4, h * .62 - 36, 150, { batter: 1, swirl: 1 });
    D.whisk(g, w * .7, h * .3, 90, .5);
    for (let k = 0; k < 3; k++) D.cupcake(g, w * (.22 + k * .3), h * .86, 70, { top: L.COLORS[k * 2].hex, seed: k + 3, paper: ['#ff9cc6', '#9fd8f5', '#ffe27a'][k] });
  } else if (i === 1) {
    sky(g, w, h, '#ffeacc', '#ffdcb5'); g.fillStyle = '#e8b27c'; g.fillRect(0, h * .55, w, h * .45);
    for (let k = 0; k < 2; k++) { D.chair(g, w * (.3 + k * .4), h * .4, 80); face(g, ['olivia', 'tomasa'][k], w * (.3 + k * .4), h * .4 - 46, 54); }
    D.table(g, w * .04, h * .4, w * .92, h * .42);
    for (let k = 0; k < 2; k++) { const x = w * (.3 + k * .4), y = h * .58; D.piece(g, 'plato', x, y, 74); D.piece(g, 'tenedor', x - 50, y, 48); D.piece(g, 'cuchara', x + 50, y, 48); }
  } else {
    D.kitchen(g, w, h, h * .55, { window: false });
    D.sink(g, w * .5, h * .58, w * .8, h * .34);
    D.washPlate(g, w * .46, h * .5, 62, '#ff3b4e', [{ u: .3, v: -.2, dirt: .8, size: .25 }]);
    D.sponge(g, w * .72, h * .36, 70, -.4);
    for (const [x, y, r] of [[.2, .3, 16], [.3, .18, 11], [.82, .62, 14], [.62, .22, 9]]) D.bubble(g, w * x, h * y, r);
  }
}

/* ---------------- menú ---------------- */
function home() {
  stopAct(); read();
  T().soundtrack.play(MUSIC);
  S.title('La cocina de la Abu'); S.extra(null);
  S.main.innerHTML = `<div class="stage"><div class="acts">${L.ACTIVITIES.map((a, i) => `<button data-a="${i}" class="${data.done[a.id] ? 'ok' : ''}" aria-label="${a.name}"><canvas width="300" height="300"></canvas><span>${a.name}</span></button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-a]').forEach(b => {
    const i = +b.dataset.a;
    paintAct(i, b.querySelector('canvas').getContext('2d'));
    b.onclick = () => { T().sfx.star(); start(i); };
  });
  say('¡Hola, Olivia! Soy la Abu. ¿Me ayudas en la cocina? Elige: hacer magdalenas, poner la mesa o fregar los platos.');
  homeIdle = idle(() => say('Toca las magdalenas para cocinar, la mesa para ponerla, o el fregadero para fregar los platos.'), 8000);
}

/* ---------------- actividad: base común ---------------- */
function stopAct() {
  homeIdle?.stop(); homeIdle = null;
  if (!act) return;
  cancelFrame(act.raf); act.idle.stop(); act.ro.disconnect();
  for (const t of act.timers) cancel(t);
  for (const k of act.pending || []) T().award('olivia', PAGE, k); // si sale antes de tiempo, la pegatina no se pierde
  act = null;
}
function stage(id) {
  stopAct(); read();
  S.extra('🏠', home);
  S.main.innerHTML = '<div class="stage"><canvas></canvas></div>';
  const cv = S.main.querySelector('canvas'), g = cv.getContext('2d');
  const a = act = { id, cv, g, t: 0, last: gnow(), fx: [], dpr: 1, locked: true, repeats: 0, W: 0, H: 0, prompt: '', timers: [] };
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); a.dpr = d; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); a.W = r.width; a.H = r.height; layout(a); };
  a.ro = new ResizeObserver(fit); a.ro.observe(cv);
  a.idle = idle(() => { if (a.locked || a.won) return; a.repeats++; a.hintT = gnow(); if (a.prompt) say(a.prompt); }, 8000);
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); a.idle.poke(); try { cv.setPointerCapture(e.pointerId); } catch { /* nada */ } down(a, ...pos(e)); });
  cv.addEventListener('pointermove', e => { if (a.pressed) { e.preventDefault(); move(a, ...pos(e)); } });
  const up = e => { if (a.pressed) { a.idle.poke(); release(a, ...pos(e)); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  fit();
  a.raf = frame(loop);
  return a;
}
const later = (a, fn, ms) => { const id = after(() => { if (act === a) fn(); }, ms); a.timers.push(id); return id; };
const prompt = (a, text) => { a.prompt = text; a.repeats = 0; a.hintT = 0; say(text); a.idle.poke(); };

function start(i) {
  const id = L.ACTIVITIES[i].id;
  S.title(L.ACTIVITIES[i].name);
  T().soundtrack.play(MUSIC);
  if (id === 'magdalenas') bake(); else if (id === 'mesa') setTable(); else wash();
}

/* ---------------- 1. magdalenas ---------------- */
function bake() {
  const a = stage('magdalenas');
  a.step = -1; a.flour = false; a.eggs = 0; a.stir = null; a.decor = Array(L.CUPCAKES).fill(null); a.cur = 0; a.swirl = 0;
  say(L.ACTIVITIES[0].intro);
  later(a, () => bakeNext(a), 2000);
}
function bakeNext(a) {
  a.step++;
  const st = L.BAKE_STEPS[a.step];
  a.kind = st.kind; a.item = null; a.locked = false;
  if (st.kind === 'harina') a.item = { kind: 'harina' };
  else if (st.kind === 'huevos') a.item = { kind: 'huevo' };
  else if (st.kind === 'remover') a.stir = L.makeStir(3);
  else if (st.kind === 'horno') return oven(a);
  else if (st.kind === 'decorar') a.cur = 0;
  layout(a);
  prompt(a, st.say);
}
/** Algo cae en el bol: la harina o un huevo. */
function intoBowl(a) {
  const it = a.item;
  it.drop = gnow(); it.fromX = it.x; it.fromY = it.y; a.locked = true;
  T().sfx.star(); burst(a, a.bowl[0], a.bowl[1] - a.bowlS * .25, it.kind === 'harina' ? '#ffffff' : '#ffd84a', 14);
  if (it.kind === 'harina') {
    later(a, () => { a.flour = true; say(L.BAKE_DONE.harina); }, 350);
    later(a, () => bakeNext(a), 2200);
    return;
  }
  later(a, () => {
    a.eggs++;
    say(L.eggCount(a.eggs));
    if (a.eggs >= L.EGGS) { later(a, () => say(L.BAKE_DONE.huevos), 900); later(a, () => bakeNext(a), 2600); }
    else { a.item = { kind: 'huevo' }; layout(a); a.locked = false; }
  }, 350);
}
function stirDone(a) {
  a.locked = true; a.stirring = false;
  burst(a, a.bowl[0], a.bowl[1] - a.bowlS * .2, '#ffd23f');
  say(L.BAKE_DONE.remover);
  T().award('olivia', PAGE, L.MID_STICKER);
  later(a, () => bakeNext(a), 2200);
}
/* el horno: lo abre y lo cierra siempre la Abu */
const OPEN = 700, MOVE = 600;
const OV = { t1: OPEN, t2: OPEN + MOVE, t3: 2 * OPEN + MOVE };
OV.t4 = OV.t3 + L.OVEN_MS; OV.t5 = OV.t4 + OPEN; OV.t6 = OV.t5 + MOVE; OV.t7 = OV.t6 + OPEN;
function oven(a) {
  a.locked = true; a.ov = { t0: gnow() };
  prompt(a, L.OVEN_LINE);
  a.prompt = '';
  for (let s = 0; s < L.OVEN_MS / 1000; s++) later(a, () => T().tone(900, .04, 'square', .025), OV.t3 + s * 1000);
  later(a, ding, OV.t4);
  later(a, () => say('¡Ya están! ¡Qué bien huelen!'), OV.t4 + 300);
  later(a, () => { a.ov = null; a.baked = true; bakeNext(a); }, OV.t7 + 300);
}
function ovenState(a, now) {
  if (!a.ov) return { open: 0, hot: 0, tray: a.baked ? 0 : -1, baked: a.baked ? 1 : 0, left: -1 };
  const t = now - a.ov.t0, c = (x, x0, x1) => Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
  const open = t < OV.t1 ? c(t, 0, OV.t1) : t < OV.t2 ? 1 : t < OV.t3 ? 1 - c(t, OV.t2, OV.t3) : t < OV.t4 ? 0 : t < OV.t5 ? c(t, OV.t4, OV.t5) : t < OV.t6 ? 1 : 1 - c(t, OV.t6, OV.t7);
  const tray = t < OV.t1 ? 0 : t < OV.t2 ? c(t, OV.t1, OV.t2) : t < OV.t5 ? 1 : 1 - c(t, OV.t5, OV.t6);
  const hot = t < OV.t3 ? 0 : t < OV.t4 ? Math.min(1, (t - OV.t3) / 400) : Math.max(0, 1 - (t - OV.t4) / 500);
  return { open, tray, hot, baked: c(t, OV.t3, OV.t4), left: t >= OV.t2 && t < OV.t4 + 400 ? L.ovenLeft(Math.max(0, t - OV.t3)) : -1, wave: t < OV.t3 || (t > OV.t4 && t < OV.t7) };
}
function decorate(a, colorId) {
  const i = a.cur < 0 ? L.nextBare(a.decor) : a.cur;
  if (i < 0) return false;
  a.decor[i] = colorId;
  T().sfx.star(); burst(a, a.cakes[i].x, a.cakes[i].y - a.cakes[i].s * .35, L.hex(colorId), 16);
  say(L.sprinkleSay(colorId));
  const next = L.nextBare(a.decor, i + 1);
  a.cur = next;
  if (next < 0) { a.locked = true; later(a, () => reward(a), 1600); }
  else a.idle.poke();
  return true;
}

/* ---------------- 2. poner la mesa ---------------- */
function setTable() {
  const a = stage('mesa');
  a.slots = L.slots(); a.kindI = 0; a.seated = 0; a.flying = [];
  say(L.ACTIVITIES[1].intro);
  later(a, () => tableNext(a), 2200);
}
function tableNext(a) {
  if (a.kindI >= L.TABLEWARE.length) return sitDown(a);
  a.locked = false;
  a.tray = Array.from({ length: L.SEATS.length }, (_, i) => ({ i, kind: L.TABLEWARE[a.kindI].id, x: 0, y: 0 }));
  layout(a);
  prompt(a, L.TABLEWARE[a.kindI].say);
}
function place(a, it, slot) {
  const s = a.slots[slot]; s.filled = true;
  a.tray = a.tray.filter(x => x !== it);
  const [x, y] = a.slotPos(slot);
  a.flying.push({ kind: it.kind, fromX: it.x, fromY: it.y, x, y, t0: gnow(), slot });
  clink();
  say(L.placeSay(it.kind, s.seat));
  if (!a.tray.length) { a.locked = true; a.kindI++; later(a, () => { say(L.CHEER[a.kindI % L.CHEER.length]); }, 1300); later(a, () => tableNext(a), 2400); }
}
function sitDown(a) {
  a.locked = true; a.sit = gnow();
  say(L.SEATED);
  later(a, () => reward(a), 4200);
}

/* ---------------- 3. fregar ---------------- */
function wash() {
  const a = stage('fregar');
  a.colors = L.plateColors(rnd); a.plateI = -1; a.racked = Object.fromEntries(L.RACKS.map(c => [c, 0]));
  say(L.ACTIVITIES[2].intro);
  later(a, () => washNext(a), 2200);
}
function washNext(a) {
  a.plateI++;
  if (a.plateI >= L.PLATES) return reward(a);
  a.kind = 'frotar'; a.stains = L.makeStains(4, rnd); a.plate = { x: 0, y: 0, home: true }; a.water = 0; a.shine = 0; a.locked = false;
  layout(a);
  prompt(a, a.plateI === 0 ? L.WASH_STEPS.frotar : 'Otro plato. ¡Frota, frota!');
}
function scrubDone(a) {
  a.locked = true; a.scrubbing = false; a.kind = 'aclarar';
  for (const st of a.stains.stains) st.dirt = 0;
  burst(a, a.plate.x, a.plate.y, '#bfe9ff');
  later(a, () => { a.locked = false; prompt(a, L.WASH_STEPS.aclarar); }, 900);
}
function rinse(a) {
  if (a.kind !== 'aclarar' || a.locked) return false;
  a.locked = true; a.water = gnow();
  for (let k = 0; k < 6; k++) later(a, () => T().tone(300 + Math.random() * 200, .08, 'sine', .02), k * 180);
  later(a, () => { a.shine = gnow(); say('¡Qué limpio y qué brillante!'); }, 1300);
  later(a, () => { a.kind = 'escurrir'; a.locked = false; prompt(a, L.WASH_STEPS.escurrir(a.colors[a.plateI])); }, 2600);
  return true;
}
function racked(a, color) {
  const p = a.plate;
  a.locked = true; p.drop = gnow(); p.fromX = p.x; p.fromY = p.y; p.to = a.racks.find(r => r.c === color);
  clink(); T().sfx.star();
  later(a, () => { a.racked[color]++; burst(a, p.to.x, p.to.y - p.to.h * .4, L.hex(color), 12); say(L.CHEER[a.plateI % L.CHEER.length]); }, 450);
  later(a, () => washNext(a), 1900);
}

/* ---------------- toques ---------------- */
function down(a, x, y) {
  a.pressed = true; a.px = x; a.py = y; a.moved = 0;
  if (a.locked) return;
  if (a.id === 'magdalenas') {
    if (a.item && !a.item.drop && Math.hypot(x - a.item.x, y - a.item.y) < a.itemS * .8) { a.drag = { dx: a.item.x - x, dy: a.item.y - y }; a.item.back = 0; }
    else if (a.kind === 'remover') { a.stirring = true; stirAt(a, x, y); }
    else if (a.kind === 'decorar') {
      const c = a.colorsBtn.find(b => Math.hypot(x - b.x, y - b.y) < b.r * 1.1);
      if (c) return decorate(a, c.id);
      const k = a.cakes.findIndex(b => Math.hypot(x - b.x, y - (b.y - b.s * .25)) < b.s * .6);
      if (k >= 0) { a.cur = k; T().sfx.star(); say('Ahora, esta. Toca un color.'); }
    }
  } else if (a.id === 'mesa') {
    const it = [...a.tray].reverse().find(t => Math.hypot(x - t.x, y - t.y) < a.grabR);
    if (it) { a.drag = { it, dx: it.x - x, dy: it.y - y }; it.back = 0; }
  } else if (a.id === 'fregar') {
    if (a.kind === 'frotar' && Math.hypot(x - a.plate.x, y - a.plate.y) < a.plateR * 1.15) { a.scrubbing = true; scrubAt(a, x, y, 0); }
    else if (a.kind === 'aclarar') { if (Math.hypot(x - a.tap[0], y - a.tap[1]) < a.tap[2] || a.repeats >= 1) rinse(a); }
    else if (a.kind === 'escurrir' && Math.hypot(x - a.plate.x, y - a.plate.y) < a.plateR * 1.1) { a.drag = { dx: a.plate.x - x, dy: a.plate.y - y }; a.plate.home = false; a.plate.back = 0; }
  }
}
function move(a, x, y) {
  const d = Math.hypot(x - a.px, y - a.py); a.moved += d; a.px = x; a.py = y;
  if (a.locked) return;
  if (a.stirring) stirAt(a, x, y);
  if (a.scrubbing) scrubAt(a, x, y, d);
  if (a.drag) {
    if (a.id === 'magdalenas') { a.item.x = x + a.drag.dx; a.item.y = y + a.drag.dy; }
    else if (a.id === 'mesa') { a.drag.it.x = x + a.drag.dx; a.drag.it.y = y + a.drag.dy; }
    else { a.plate.x = x + a.drag.dx; a.plate.y = y + a.drag.dy; }
  }
}
function release(a, x, y) {
  a.pressed = false; a.scrubbing = false;
  if (a.stirring) { a.stirring = false; a.stir?.lift(); }
  if (!a.drag) return;
  const drag = a.drag; a.drag = null;
  const tap = a.moved < 14 && a.repeats >= 1; // tras una pista, un toque basta
  if (a.id === 'magdalenas') {
    const it = a.item;
    if (L.near(it.x, it.y, a.bowl[0], a.bowl[1] - a.bowlS * .15, a.bowlS * .6 + 30)) intoBowl(a);
    else if (tap) { it.x = a.bowl[0]; it.y = a.bowl[1] - a.bowlS * .2; intoBowl(a); }
    else { it.back = gnow(); it.fromX = it.x; it.fromY = it.y; }
  } else if (a.id === 'mesa') {
    const it = drag.it;
    let slot = L.snapTo(it.x, it.y, it.kind, a.slots, a.slotPos, a.magnet);
    if (slot < 0 && tap) slot = L.firstFree(it.kind, a.slots);
    if (slot >= 0) place(a, it, slot);
    else { it.back = gnow(); it.fromX = it.x; it.fromY = it.y; }
  } else {
    const p = a.plate, want = a.colors[a.plateI];
    const r = a.racks.find(q => Math.abs(p.x - q.x) < q.w * .5 + 40 && p.y > q.y - q.h * 1.4 && p.y < q.y + q.h * .9);
    if (r && r.c === want) racked(a, want);
    else if (!r && tap) racked(a, want);
    else {
      p.back = gnow(); p.fromX = p.x; p.fromY = p.y;
      if (r) say(`Ese es el escurridor ${L.colorWord(r.c)}. Busca el ${L.colorWord(want)}.`);
    }
  }
}
function stirAt(a, x, y) {
  const [bx, by] = a.bowl, R = a.bowlS * .5;
  const d = a.stir.move((x - bx) / R, (y - (by - a.bowlS * .22)) / R);
  a.swirl += d;
  if (d > 0 && Math.random() < .3) T().tone(320 + a.stir.progress * 300, .05, 'sine', .02);
  if (a.stir.done) stirDone(a);
}
function scrubAt(a, x, y, d) {
  const u = (x - a.plate.x) / a.plateR, v = (y - a.plate.y) / a.plateR;
  const hit = a.stains.rub(u, v, d / a.plateR);
  if (d > 0 && (hit || Math.random() < .25)) { a.fx.push({ kind: 'bubble', x: x + (Math.random() - .5) * 40, y: y + (Math.random() - .5) * 30, vy: -30 - Math.random() * 40, life: 1.2, r: 6 + Math.random() * 12 }); if (Math.random() < .3) pop(); }
  if (a.stains.done) scrubDone(a);
}

/* ---------------- colocación ---------------- */
/** La Abu y Olivia, de pie y enteras delante de los muebles; la encimera, a su medida. */
function people(a) {
  const { W, H } = a, port = H > W;
  a.kS = port ? W * .18 / 52 : Math.min(H * .58 / 135, W * .14 / 52);
  a.feet = H - 10;
  a.top = port ? Math.min(H * .78, a.feet - 135 * a.kS * .72) : H * .62;
  // que las caras (la foto ocupa 62 de ancho por su escala) no se corten por los lados
  a.oliX = Math.max(W * (port ? .1 : .09), 31 * a.kS + 6); a.abuX = Math.min(W * (port ? .9 : .92), W - 31 * 1.22 * a.kS - 6);
}
function layout(a) {
  if (!a || !a.W) return;
  const { W, H } = a, port = H > W;
  if (a.id === 'magdalenas' || a.id === 'fregar') people(a);
  if (a.id === 'magdalenas') {
    a.bowlS = Math.min(W * (port ? .36 : .24), H * .3);
    a.bowl = [W * (port ? .52 : .45), a.top - a.bowlS * .275 + 4];
    a.itemS = Math.max(80, Math.min(W, H) * .18);
    a.home = [W * (port ? .28 : .25), a.top - a.itemS * .3];
    if (a.item && !a.drag && !a.item.drop) { a.item.x = a.home[0]; a.item.y = a.home[1] - (a.item.kind === 'huevo' ? a.itemS * .35 : 0); }
    a.ovenW = W * (port ? .34 : .2); a.ovenH = Math.min(H - a.top - 34, a.ovenW * .9);
    a.ovenX = W * (port ? .5 : .72) - a.ovenW / 2; a.ovenY = a.top + 22;
    const cs = Math.min(W * (port ? .13 : .12), H * .2), gap = cs * 1.22;
    a.cakes = Array.from({ length: L.CUPCAKES }, (_, k) => ({ x: W / 2 + (k - 1.5) * gap, y: a.top - cs * .32, s: cs }));
    // los colores, en dos filas entre la Abu y Olivia (4 abajo y 3 encima)
    const room = (a.abuX - a.oliX) - 60 * a.kS, rs = Math.max(34, Math.min(room / 9.8, W / 18.5, H * .072)), y1 = H - rs - 14, y2 = y1 - rs * 2.3;
    a.colorsBtn = L.COLORS.map((c, i) => { const row = i < 4 ? 0 : 1, j = row ? i - 4 : i, n = row ? 3 : 4; return { id: c.id, hex: c.hex, x: W / 2 + (j - (n - 1) / 2) * rs * 2.45, y: row ? y2 : y1, r: rs }; });
  } else if (a.id === 'mesa') {
    a.floor = H * (port ? .5 : .46);
    a.tableBox = [W * .04, H * (port ? .4 : .36), W * .92, H * (port ? .26 : .32)];
    const [tx, ty, tw, th] = a.tableBox, surf = th * .78;
    a.sw = Math.min(tw / 4 * .6, surf * 1.05);
    a.placeX = p => tx + tw * (p + .5) / 4;
    const py = ty + surf * .55, sw = a.sw;
    const off = { plato: [0, 0], vaso: [.62, -.5], tenedor: [-.64, 0], cuchara: [.64, .02] };
    a.slotPos = i => { const s = a.slots[i], [ox, oy] = off[s.kind]; return [a.placeX(s.seat) + ox * sw, py + oy * sw]; };
    a.pieceS = k => sw * (k === 'plato' ? 1 : k === 'vaso' ? .62 : .7);
    a.magnet = tw / 4 * .5;
    a.grabR = Math.max(48, sw * .55);
    a.kS = Math.min(ty * .9 / 114, tw / 4 * .95 / (62 * 1.3)); // sentados, sin que se pisen las caras
    const ry = ty + th + (H - ty - th) * .52, gap = Math.min(W / 5, Math.max(130, sw * 1.5));
    a.trayHome = it => { const n = a.tray.length, j = a.tray.indexOf(it); return [W / 2 + (j - (n - 1) / 2) * gap, ry]; };
    (a.tray || []).forEach(it => { if (!(a.drag && a.drag.it === it) && !it.back) [it.x, it.y] = a.trayHome(it); });
  } else if (a.id === 'fregar') {
    a.plateR = Math.min(W * (port ? .22 : .15), H * .19);
    a.sinkX = W * (port ? .5 : .4);
    a.home = [a.sinkX, a.top - a.plateR * .25];
    if (a.plate?.home) { a.plate.x = a.home[0]; a.plate.y = a.home[1]; }
    const reach = a.plateR * 1.1, fh = a.plateR * 1.3 + 46;
    a.faucet = { x: a.home[0] - reach, y: a.top, h: fh, reach };
    a.tap = [a.home[0] - reach * .5, a.top - fh + 10, Math.max(64, fh * .35)];
    // escurridores: sobre la encimera a la derecha; en vertical, en una balda de la pared
    const rw = port ? W * .24 : Math.min(W * .09, 150), rh = rw * .62;
    a.shelf = port ? H * .36 : 0;
    a.racks = L.RACKS.map((c, i) => port
      ? { c, x: W * (.2 + i * .3), y: a.shelf - rh * .45, w: rw, h: rh }
      : { c, x: W * (.56 + i * .1), y: a.top - rh * .45, w: rw, h: rh });
  }
}

/* ---------------- efectos ---------------- */
function burst(a, x, y, col, n = 22) {
  if (reduced()) return;
  for (let k = 0; k < n; k++) a.fx.push({ kind: 'bit', x, y, vx: (Math.random() - .5) * 600, vy: (Math.random() - .8) * 600, life: .9, col });
}
function shadow(g, x, y, rx) { g.fillStyle = 'rgba(80,40,10,.18)'; g.beginPath(); g.ellipse(x, y - 2, rx, rx * .16, 0, 0, 7); g.fill(); }
function hand(g, x, y, s) {
  g.save(); g.globalAlpha = .85; g.translate(x, y);
  g.fillStyle = '#fff'; g.strokeStyle = '#1d2340'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(0, s * .55, s * .5, s * .5, 0, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, 0, s * .17, s * .45, 0, 0, 7); g.fill(); g.stroke();
  g.restore();
}
function bar(g, W, p) {
  const bw = Math.min(W * .5, 420), bh = 26, x0 = (W - bw) / 2, y0 = 14;
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.roundRect(x0, y0, bw, bh, bh / 2); g.fill();
  const gr = g.createLinearGradient(x0, 0, x0 + bw, 0); gr.addColorStop(0, '#ffe27a'); gr.addColorStop(1, '#ff9cc6');
  g.fillStyle = gr; g.beginPath(); g.roundRect(x0, y0, Math.max(bh, bw * p), bh, bh / 2); g.fill();
  star(g, x0 - bh * .9, y0 + bh / 2, bh * .9, '#ffd23f', '#c47f00');
}
/* lo que lleva en la mano: harina o un huevo, con halo si ya hubo pista */
function item(g, a, it, now) {
  if (it.back) {
    const k = Math.min(1, (now - it.back) / 350);
    it.x = it.fromX + (a.home[0] - it.fromX) * k; it.y = it.fromY + (a.home[1] - (it.kind === 'huevo' ? a.itemS * .35 : 0) - it.fromY) * k;
    if (k >= 1) it.back = 0;
  }
  let s = a.itemS, al = 1;
  if (it.drop) { const k = Math.min(1, (now - it.drop) / 350); it.x = it.fromX + (a.bowl[0] - it.fromX) * k; it.y = it.fromY + (a.bowl[1] - a.bowlS * .25 - it.fromY) * k; s *= 1 - k * .6; al = 1 - k; }
  if (al <= .02) return;
  if (!a.locked && !a.drag && a.repeats >= 1) { g.fillStyle = 'rgba(255,230,80,.55)'; g.beginPath(); g.arc(it.x, it.y, s * .6 * (1 + Math.sin(a.t * 6) * .06), 0, 7); g.fill(); }
  g.globalAlpha = al;
  if (it.kind === 'harina') D.flour(g, it.x, it.y, s); else D.egg(g, it.x, it.y, s * .55);
  g.globalAlpha = 1;
}

/* ---------------- bucle ---------------- */
function loop(now) {
  const a = act; if (!a) return;
  const dt = Math.min(.05, (now - a.last) / 1000); a.last = now; a.t += dt;
  const { g, dpr, W, H } = a;
  if (!W) { a.raf = frame(loop); return; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const still = reduced(), hint = !a.locked && !a.won && a.repeats >= 1 && a.hintT;
  if (a.id === 'magdalenas') paintBake(a, g, W, H, now, still, hint);
  else if (a.id === 'mesa') paintTable(a, g, W, H, now, still, hint);
  else paintWash(a, g, W, H, now, still, hint);
  // partículas
  a.fx = a.fx.filter(p => (p.life -= dt) > 0);
  for (const p of a.fx) {
    if (p.kind === 'bit') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = p.life / .9; g.fillStyle = p.col; g.fillRect(p.x, p.y, 8, 8); }
    else if (p.kind === 'bubble') { p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.life); D.bubble(g, p.x, p.y, p.r); }
  }
  g.globalAlpha = 1;
  a.raf = frame(loop);
}

function paintBake(a, g, W, H, now, still, hint) {
  const ov = ovenState(a, now), k = a.kS;
  D.kitchen(g, W, H, a.top);
  if (a.kind !== 'decorar') D.oven(g, a.ovenX, a.ovenY, a.ovenW, a.ovenH, {
    open: ov.open, hot: ov.hot,
    tray: ov.tray >= 1 ? (x, y, w) => D.tray(g, x, y, w, 4, { baked: ov.baked }) : null,
  });
  // Olivia con su delantal y la Abu, que abre el horno
  shadow(g, a.oliX, a.feet, 40 * k); shadow(g, a.abuX, a.feet, 48 * k);
  olivia(g, a.oliX, a.feet, k);
  laAbu(g, a.abuX, a.feet, k, { wave: !!ov.wave });
  // el bol y lo que entra en él
  if (a.kind !== 'horno' && a.kind !== 'decorar') {
    D.bowl(g, a.bowl[0], a.bowl[1], a.bowlS, { flour: a.flour, eggs: a.eggs, batter: a.kind === 'remover' ? Math.max(.2, a.stir?.progress || 0) : 0, swirl: a.swirl });
    if (a.kind === 'huevos') D.carton(g, a.home[0], a.home[1] + a.itemS * .2, a.itemS, Math.max(0, L.EGGS - a.eggs - (a.item && !a.item.drop ? 1 : 0)));
    if (a.item) item(g, a, a.item, now);
    if (a.kind === 'remover') {
      bar(g, W, a.stir.progress);
      if (a.stirring) D.whisk(g, a.px, a.py - 10, Math.max(70, a.bowlS * .45), .3 + Math.sin(a.t * 8) * .2);
      else if (!a.locked) D.whisk(g, a.bowl[0] + a.bowlS * .58, a.bowl[1] - a.bowlS * .35, Math.max(70, a.bowlS * .45), .6);
      if (hint) { const ph = ((now - a.hintT) % 1600) / 1600 * Math.PI * 2, R = a.bowlS * .42; hand(g, a.bowl[0] + Math.cos(ph) * R, a.bowl[1] - a.bowlS * .22 + Math.sin(ph) * R * .55, 44); }
    } else if (hint && a.item && !a.item.back && !a.drag) { const ph = ((now - a.hintT) % 1800) / 1800; hand(g, a.home[0] + (a.bowl[0] - a.home[0]) * ph, a.home[1] + (a.bowl[1] - a.bowlS * .2 - a.home[1]) * ph + 20, 44); }
  }
  // la bandeja: del bol al horno y del horno a la encimera
  if (a.kind === 'horno' && ov.tray < 1) {
    const tw = Math.min(a.bowlS * 1.1, a.ovenW * .8), inX = a.ovenX + a.ovenW / 2, inY = a.ovenY + a.ovenH * .26 + a.ovenH * .66 * .62;
    const p = Math.max(0, ov.tray), x = a.bowl[0] + (inX - a.bowl[0]) * p, y = a.top - 8 + (inY - (a.top - 8)) * p;
    D.tray(g, x, y, tw * (1 - p * .25), 4, { baked: ov.baked });
  }
  if (ov.left >= 0) D.timer(g, a.bowl[0], a.top - a.bowlS * .55, Math.max(46, Math.min(W, H) * .075), ov.left);
  if (a.kind === 'decorar') {
    g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.ellipse(W / 2, a.top + 6, a.cakes[0].s * 2.8, 14, 0, 0, 7); g.fill();
    a.cakes.forEach((c, i) => {
      if (i === a.cur && !a.locked) { g.fillStyle = 'rgba(255,230,80,.6)'; g.beginPath(); g.arc(c.x, c.y - c.s * .2, c.s * .62 * (still ? 1 : 1 + Math.sin(a.t * 6) * .05), 0, 7); g.fill(); }
      D.cupcake(g, c.x, c.y, c.s, { top: L.hex(a.decor[i]), seed: i + 1, paper: ['#ff9cc6', '#9fd8f5', '#ffe27a', '#b8f0c8'][i] });
    });
    for (const b of a.colorsBtn) {
      g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.arc(b.x, b.y + 5, b.r, 0, 7); g.fill();
      g.fillStyle = b.hex; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
      // fideos pintados dentro del botón
      g.fillStyle = 'rgba(255,255,255,.75)';
      for (let j = 0; j < 4; j++) { g.save(); g.translate(b.x + Math.cos(j * 1.7) * b.r * .4, b.y + Math.sin(j * 2.3) * b.r * .35); g.rotate(j); g.fillRect(-b.r * .18, -b.r * .05, b.r * .36, b.r * .1); g.restore(); }
    }
    if (hint) hand(g, a.colorsBtn[0].x + 10, a.colorsBtn[0].y + 14 + Math.sin(a.t * 6) * 8, 42);
  }
}

function paintTable(a, g, W, H, now, still, hint) {
  const [tx, ty, tw, th] = a.tableBox;
  // pared y suelo de baldosas
  const wall = g.createLinearGradient(0, 0, 0, a.floor); wall.addColorStop(0, '#ffeacc'); wall.addColorStop(1, '#ffdcb5');
  g.fillStyle = wall; g.fillRect(0, 0, W, a.floor);
  g.fillStyle = '#e8b27c'; g.fillRect(0, a.floor, W, H - a.floor);
  g.strokeStyle = 'rgba(160,100,50,.25)'; g.lineWidth = 2;
  for (let x = 0; x < W; x += 70) { g.beginPath(); g.moveTo(x, a.floor); g.lineTo(x + (x - W / 2) * .5, H); g.stroke(); }
  // cuadro con una magdalena colgado en la pared
  const fw = Math.min(W * .14, 150), fx = W * .5 - fw / 2, fy = Math.max(10, ty - fw * 1.55 - 40);
  if (fy + fw * .8 < ty - fw * .9) { g.fillStyle = '#fff8ec'; g.fillRect(fx, fy, fw, fw * .8); g.lineWidth = 6; g.strokeStyle = '#c98a4d'; g.strokeRect(fx, fy, fw, fw * .8); D.cupcake(g, fx + fw / 2, fy + fw * .5, fw * .45, { top: '#ff6fb5', seed: 9 }); }
  // sillas con la cara de cada uno, y los cuatro sentándose al final
  const cs = a.sw * 1.15;
  L.SEATS.forEach((s, p) => {
    const x = a.placeX(p);
    D.chair(g, x, ty + 12, cs);
    if (a.sit) {
      const k = Math.max(0, Math.min(1, (now - a.sit - p * 280) / 650)), e = 1 - (1 - k) ** 3;
      const adult = s.who === 'tomasa' || s.who === 'abu', s0 = adult ? (s.who === 'abu' ? 1.3 : 1.22) : 1;
      const feet = ty + 27 * s0 * a.kS * .85 + (1 - e) * 150 * a.kS;
      person(g, s.who, x, feet, a.kS, s.who === 'olivia' ? { apron: APRON } : {});
    } else face(g, s.who, x, ty + 12 - cs * .62, cs * .62);
  });
  D.table(g, tx, ty, tw, th);
  // siluetas y piezas ya puestas
  a.slots.forEach((s, i) => { const [x, y] = a.slotPos(i); if (!s.filled) D.piece(g, s.kind, x, y, a.pieceS(s.kind), { ghost: true }); });
  a.slots.forEach((s, i) => {
    if (!s.filled) return;
    const fl = a.flying.find(f => f.slot === i);
    let [x, y] = a.slotPos(i);
    if (fl) { const k = Math.min(1, (now - fl.t0) / 300); x = fl.fromX + (x - fl.fromX) * k; y = fl.fromY + (y - fl.fromY) * k; if (k >= 1) a.flying = a.flying.filter(f => f !== fl); }
    D.piece(g, s.kind, x, y, a.pieceS(s.kind), { rim: ['#ff9cc6', '#9fd8f5', '#ffe27a', '#b8f0c8'][s.seat] });
  });
  // la bandeja con las piezas que quedan
  if (a.tray?.length) {
    const it0 = a.tray[0], ps = a.pieceS(it0.kind) * 1.15;
    for (const it of a.tray) {
      if (!(a.drag && a.drag.it === it)) {
        const [hx, hy] = a.trayHome(it);
        if (it.back) { const k = Math.min(1, (now - it.back) / 350); it.x = it.fromX + (hx - it.fromX) * k; it.y = it.fromY + (hy - it.fromY) * k; if (k >= 1) it.back = 0; }
        else { it.x = hx; it.y = hy; }
      }
      if (!a.locked && !a.drag && a.repeats >= 1 && it === a.tray[0]) { g.fillStyle = 'rgba(255,230,80,.55)'; g.beginPath(); g.arc(it.x, it.y, a.grabR, 0, 7); g.fill(); }
      if (!(a.drag && a.drag.it === it)) D.piece(g, it.kind, it.x, it.y, ps);
    }
    if (a.drag) D.piece(g, a.drag.it.kind, a.drag.it.x, a.drag.it.y, ps);
    if (hint && !a.drag) {
      const it = a.tray[0], slot = L.firstFree(it.kind, a.slots);
      if (slot >= 0) { const [sx, sy] = a.slotPos(slot), ph = ((now - a.hintT) % 1800) / 1800; hand(g, it.x + (sx - it.x) * ph, it.y + (sy - it.y) * ph + 20, 44); }
    }
  }
}

function paintWash(a, g, W, H, now, still, hint) {
  const k = a.kS, port = H > W;
  D.kitchen(g, W, H, a.top, { window: !port, decor: !port, wx: W * .4 - Math.min(W * .24, 260) / 2 });
  if (port) { g.fillStyle = '#c98a4d'; g.fillRect(W * .04, a.shelf, W * .92, 14); g.fillStyle = '#e3a463'; g.fillRect(W * .04, a.shelf, W * .92, 5); for (const x of [.1, .9]) { g.fillStyle = '#b8743b'; g.beginPath(); g.moveTo(W * x - 8, a.shelf + 14); g.lineTo(W * x + 8, a.shelf + 14); g.lineTo(W * x, a.shelf + 40); g.closePath(); g.fill(); } }
  shadow(g, a.oliX, a.feet, 40 * k); shadow(g, a.abuX, a.feet, 48 * k);
  olivia(g, a.oliX, a.feet, k); laAbu(g, a.abuX, a.feet, k);
  const sw = a.plateR * 2.6;
  D.sink(g, a.sinkX, a.top + 6, sw, Math.min(H - a.top - 14, sw * .42));
  // escurridores con su color y los platos que ya tienen
  for (const r of a.racks) D.rack(g, r.x, r.y, r.w, r.h, L.hex(r.c), a.racked[r.c]);
  const f = a.faucet, running = a.water && now - a.water < 1400 ? 1 : 0;
  D.faucet(g, f.x, f.y, f.h, f.reach, running, a.plate ? a.plate.y : a.top, a.t);
  if (a.kind === 'aclarar' && !a.locked) { g.save(); g.globalAlpha = .45 + .25 * Math.sin(a.t * 6); g.fillStyle = '#bfe9ff'; g.beginPath(); g.arc(a.tap[0], a.tap[1], a.tap[2] * .8, 0, 7); g.fill(); g.restore(); }
  // el plato
  const p = a.plate;
  if (p && a.plateI < L.PLATES) {
    if (p.back) { const kk = Math.min(1, (now - p.back) / 350); p.x = p.fromX + (a.home[0] - p.fromX) * kk; p.y = p.fromY + (a.home[1] - p.fromY) * kk; if (kk >= 1) { p.back = 0; p.home = true; } }
    let r = a.plateR, al = 1;
    if (a.drag) r *= .7;
    if (p.drop) { const kk = Math.min(1, (now - p.drop) / 450); p.x = p.fromX + (p.to.x - p.fromX) * kk; p.y = p.fromY + (p.to.y - p.to.h * .3 - p.fromY) * kk; r *= 1 - kk * .6; al = 1 - kk * .8; }
    g.globalAlpha = al;
    const shine = a.shine ? Math.max(0, 1 - (now - a.shine) / 1500) : 0;
    D.washPlate(g, p.x, p.y, r, L.hex(a.colors[a.plateI]), a.stains.stains, shine);
    g.globalAlpha = 1;
    if (a.kind === 'frotar') {
      bar(g, W, a.stains.progress);
      if (a.scrubbing) D.sponge(g, a.px, a.py, Math.max(70, a.plateR * .6), -.2 + Math.sin(a.t * 12) * .15);
      else if (!a.locked) D.sponge(g, a.home[0] + a.plateR * 1.25, a.home[1] - a.plateR * .3, Math.max(70, a.plateR * .6));
      if (hint) { const ph = ((now - a.hintT) % 1600) / 1600; hand(g, p.x - a.plateR * .5 + Math.sin(ph * Math.PI * 2) * a.plateR * .5, p.y + Math.cos(ph * Math.PI * 4) * a.plateR * .2, 44); }
    } else if (a.kind === 'aclarar' && hint) hand(g, a.tap[0] + 10, a.tap[1] + 14 + Math.sin(a.t * 6) * 8, 42);
    else if (a.kind === 'escurrir' && hint && !a.drag) {
      const to = a.racks.find(q => q.c === a.colors[a.plateI]), ph = ((now - a.hintT) % 1800) / 1800;
      hand(g, a.home[0] + (to.x - a.home[0]) * ph, a.home[1] + (to.y - a.home[1]) * ph, 44);
    }
  }
}

/* ---------------- panel de victoria ---------------- */
function paintWin(cv, a) {
  const d = Math.min(2, devicePixelRatio || 1); cv.width = 480 * d; cv.height = 240 * d;
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const draw = () => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 480, 240);
    g.save(); g.beginPath(); g.rect(8, 8, 464, 224); g.clip(); g.translate(8, 8);
    const top = 160;
    D.kitchen(g, 464, 224, top, { window: false });
    if (a.id === 'magdalenas') a.decor.forEach((c, i) => D.cupcake(g, 232 + (i - 1.5) * 62, top - 18, 52, { top: L.hex(c), seed: i + 1, paper: ['#ff9cc6', '#9fd8f5', '#ffe27a', '#b8f0c8'][i] }));
    else if (a.id === 'mesa') {
      ['abu', 'thiago'].forEach((who, i) => face(g, who, 200 + i * 64, top - 74, 54)); // la Abu y Olivia ya están de cuerpo entero
      D.piece(g, 'plato', 232, top - 10, 84); D.piece(g, 'vaso', 290, top - 34, 46); D.piece(g, 'tenedor', 176, top - 10, 52); D.piece(g, 'cuchara', 288, top - 4, 50);
    } else {
      L.RACKS.forEach((c, i) => D.rack(g, 168 + i * 64, top - 12, 58, 36, L.hex(c), a.racked?.[c] || 2));
      for (const [x, y, r] of [[150, 60, 12], [330, 44, 9], [250, 30, 14], [300, 90, 8]]) D.bubble(g, x, y, r);
    }
    laAbu(g, 62, 220, 1.38); olivia(g, 404, 220, 1.38);
    g.restore();
    g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeRect(5, 5, 470, 230);
  };
  draw();
}

function reward(a) {
  if (act !== a || a.won) return;
  a.won = true; a.locked = true; a.idle.stop();
  read();
  data.done[a.id] = true;
  write();
  const keys = L.awardsFor(a.id, data.done);
  const album = Album.migrate(load(Album.STORE_KEY, null)), have = album.kids.olivia.have;
  const owned = keys.filter(k => have[Album.fullKey(PAGE, k)]);
  const { i, text } = L.abuPraise(praiseN++, praisePrev); praisePrev = i;
  celebrate('¡Qué bien me ayudas!', 2000);
  const box = document.createElement('div');
  box.className = 'sheet win';
  box.innerHTML = `<canvas class="pic" role="img" aria-label="La Abu y Olivia en la cocina"></canvas>
    <div class="row"><button data-again style="background:#2fc45a" aria-label="Otra vez">${ICON.play}</button><button data-home style="background:#ffb800" aria-label="Volver a la cocina">${ICON.home}</button></div>`;
  S.main.querySelector('.stage').appendChild(box);
  paintWin(box.querySelector('canvas'), a);
  // pegatina que ya tenía: se enseña igual dentro del panel (la nueva la pone el álbum)
  if (owned.length === keys.length) {
    const st = Album.find('olivia', PAGE, keys[0]);
    const cv = document.createElement('canvas'); cv.className = 'co-stk'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', st.name);
    const d = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = 96 * d;
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); drawSticker(g, st, 48, 48, 86);
    box.insertBefore(cv, box.querySelector('.row'));
  }
  box.querySelector('[data-again]').onclick = () => { T().sfx.star(); start(L.ACTIVITIES.findIndex(x => x.id === a.id)); };
  box.querySelector('[data-home]').onclick = () => { T().sfx.star(); home(); };
  say(text);
  a.pending = keys.filter(k => !owned.includes(k));
  a.pending.forEach((k, j) => a.timers.push(after(() => { a.pending = a.pending.filter(x => x !== k); T().award('olivia', PAGE, k); }, 300 + j * 4200)));
  a.prompt = '¿Otra vez? Toca la flecha verde. Para volver a la cocina, toca la casita.';
  later(a, () => say(a.prompt), 9000);
}

/* ---------------- tarjeta del menú (480x240) ---------------- */
function paintCard(g, w, h) {
  const top = h * .68;
  D.kitchen(g, w, h, top, { wx: w * .5 - 52 });
  sparkles(g, w, h * .5, 10, 4, '#ffffff');
  D.tray(g, w * .5, top - 6, 190, 4, { tops: ['#ff3b4e', '#2f7bff', '#ffd21f', '#2fc45a'] });
  D.whisk(g, w * .66, top - 70, 56, .7);
  laAbu(g, 70, h - 4, 1.5); olivia(g, 410, h - 4, 1.5);
}

/* ---------------- alta ---------------- */
function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'kitchen', title: 'La cocina de la Abu', accent: '#ff9cc6', bg: 'linear-gradient(#ffeacc,#ffd9e8)', onExit: () => stopAct(), pause: {
      onResume() { if (act && !act.locked && !act.won && act.prompt) { say(act.prompt); act.idle.poke(); } },
    } });
    S.root.style.color = '#1d2340';
  }
  S.show(); home();
}

registerWorld({ id: 'cocina', order: 6, kid: 'olivia', name: 'La cocina de la Abu', hint: 'Magdalenas · La mesa · Fregar', paint: paintCard, launch });

if (testing()) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.cocina = {
    start, home,
    state: () => act && {
      id: act.id, kind: act.kind, step: act.step, locked: act.locked, reward: !!act.won,
      flour: act.flour, eggs: act.eggs, stir: act.stir?.progress ?? null, decor: act.decor, cur: act.cur, oven: !!act.ov, ovenT: act.ov ? gnow() - act.ov.t0 : null, baked: !!act.baked,
      table: act.slots ? act.slots.filter(s => s.filled).length : null, tray: act.tray?.length ?? null, seated: !!act.sit,
      plate: act.plateI, scrub: act.stains?.progress ?? null, racked: act.racked,
      geo: act.W ? {
        bowl: act.bowl && [act.bowl[0], act.bowl[1] - act.bowlS * .22, act.bowlS * .5], item: act.item && [act.item.x, act.item.y],
        colors: act.colorsBtn?.map(b => [b.x, b.y]), cakes: act.cakes?.map(c => [c.x, c.y]),
        trayItem: act.tray?.[0] && [act.tray[0].x, act.tray[0].y], slot: act.tray?.[0] && act.slotPos(L.firstFree(act.tray[0].kind, act.slots)),
        plate: act.plate && [act.plate.x, act.plate.y, act.plateR], tap: act.tap, rack: act.racks && act.colors && (r => [r.x, r.y])(act.racks.find(r => r.c === act.colors[act.plateI]) || act.racks[0]),
      } : null,
    },
    /** completa el paso actual como lo haría Olivia */
    solve() {
      const a = act; if (!a || a.won) return false;
      if (a.id === 'magdalenas') {
        if (a.ov) { a.ov.t0 = gnow() - OV.t7; for (const t of a.timers) cancel(t); a.timers = []; a.ov = null; a.baked = true; bakeNext(a); return true; }
        if (a.locked) return false;
        if (a.kind === 'harina' || a.kind === 'huevos') { a.item.x = a.bowl[0]; a.item.y = a.bowl[1] - a.bowlS * .2; intoBowl(a); return true; }
        if (a.kind === 'remover') { for (let k = 0; k < 400 && !a.stir.done; k++) a.stir.move(Math.cos(k * .5), Math.sin(k * .5)); stirDone(a); return true; }
        if (a.kind === 'decorar') return decorate(a, L.COLORS[(L.nextBare(a.decor) * 2) % L.COLORS.length].id);
      }
      if (a.locked) return false;
      if (a.id === 'mesa') { const it = a.tray[0]; place(a, it, L.firstFree(it.kind, a.slots)); return true; }
      if (a.id === 'fregar') {
        if (a.kind === 'frotar') { for (const s of a.stains.stains) s.dirt = 0; scrubDone(a); return true; }
        if (a.kind === 'aclarar') return rinse(a);
        if (a.kind === 'escurrir') { racked(a, a.colors[a.plateI]); return true; }
      }
      return false;
    },
    data: () => read(),
  };
}
