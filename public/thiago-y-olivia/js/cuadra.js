// Mundo "La cuadra de Abu" (Olivia, 4 años): cuidar a Caballito, el paseo y
// ponerlo guapo. Todo guiado por voz, botones enormes, repetición a los 8 s
// sin tocar, nada que castigue y ningún texto imprescindible para jugar.
import { T, testing, now as gnow, after, cancel, frame, cancelFrame, registerWorld, screen, load, save, celebrate, reduced, idle, sky, sparkles, star, shadowText } from './nucleo.js';
import * as L from './cuadra-logica.js';
import * as D from './cuadra-dibujo.js';
import { rng } from './escuela-logica.js';
import * as Album from './album-datos.js';
import { drawSticker } from './album-pegatinas.js';

const MUSIC = 3; // pista de Olivia (Palacio arcoíris) hasta que la cuadra tenga la suya
const PAGE = 'cuadra';

let data = L.blank();
const read = () => { data = L.migrate(load(L.STORE_KEY, null)); return data; };
const write = () => save(L.STORE_KEY, data);
const outfitHex = o => ({ lazos: L.hex(o.lazos), manta: L.hex(o.manta), silla: L.hex(o.silla) });

const CSS = `
#stable main{justify-content:flex-start;padding:0}
#stable>header button{min-height:64px;min-width:64px}
#stable .stage{position:relative;width:100%;height:calc(100vh - 96px);height:calc(100dvh - 96px);min-height:320px}
#stable .stage>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;border-radius:24px}
#stable .acts{display:grid;grid-template-columns:repeat(3,1fr);gap:clamp(10px,3vmin,28px);height:100%;align-content:center;padding:clamp(6px,2vmin,20px)}
#stable .acts button{background:#fff;border:0;border-radius:32px;padding:10px;box-shadow:0 10px 0 rgba(0,0,0,.18);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:64px;color:#1d2340}
#stable .acts button canvas{width:100%;max-width:300px;aspect-ratio:1;height:auto}
#stable .acts button span{font-size:clamp(18px,3.4vmin,30px)}
#stable .acts button.ok span::after{content:' ★';color:#ffb800}
@media (max-aspect-ratio:4/5){#stable .acts{grid-template-columns:1fr;grid-auto-rows:1fr}#stable .acts button{flex-direction:row}#stable .acts button canvas{max-width:none;width:auto;height:100%;max-height:26vh}}
#stable .jump{position:absolute;left:clamp(10px,2.5vmin,24px);bottom:clamp(10px,2.5vmin,24px);width:clamp(116px,22vmin,180px);height:clamp(116px,22vmin,180px);border-radius:50%;background:#ffb800;color:#1d2340;border:6px solid #fff;box-shadow:0 8px 0 rgba(0,0,0,.25);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;gap:0;font-size:clamp(18px,3.4vmin,28px)}
#stable .jump svg{width:48%;height:auto}
#stable .jump.hot{animation:cuPulse .45s infinite alternate}
@keyframes cuPulse{to{transform:scale(1.12);background:#ffe14d}}
#stable .win{position:absolute;inset:0;margin:auto;width:min(94%,640px);height:max-content;max-height:96%;overflow:auto;text-align:center;background:#fffaf0;color:#1d2340;border:6px solid #ffd23f}
#stable .win h2{color:#d1307a}
#stable .win canvas.pic{width:min(100%,480px);height:auto;aspect-ratio:2/1;display:block;margin:0 auto}
#stable .win .row{margin-top:8px}
#stable .win .row button{width:96px;height:96px;border-radius:50%;padding:0;border:0;box-shadow:0 6px 0 rgba(0,0,0,.2)}
#stable .win .row svg{width:54%;height:54%}
#stable .cu-stk{display:block;margin:6px auto 0;width:96px;height:96px}
@media (prefers-reduced-motion:reduce){#stable .jump.hot{animation:none;background:#ffe14d}}
`;
const ICON = {
  play: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.8 L8.6 5 L3 8.2Z" fill="#fff"/></svg>',
  home: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.2 L9.4 5.2 H8 V8.8 H2 V5.2 H.6Z" fill="#fff"/></svg>',
  jump: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .6 L9 5 H6.5 V9.4 H3.5 V5 H1Z" fill="#1d2340"/></svg>',
};

let S, act = null, homeIdle = null, praiseN = 0, praisePrev = -1;
// Olivia tiene 4 años: aquí todo se dice en voz alta (consignas, colores y Abu), aunque los demás mundos solo hablen al entrar
const say = t => (T().speak || T().say)(t);
const rnd = rng();
const faces = {};
function faceImg(k) {
  const src = T().FACES?.[k];
  if (!src) return null;
  if (!faces[k]) { faces[k] = new Image(); faces[k].src = src; }
  return faces[k];
}

/* ---------------- relincho sintetizado ---------------- */
function neigh() {
  try {
    const ac = T().AC(); if (!ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), gn = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(1180, t + .16);
    o.frequency.linearRampToValueAtTime(900, t + .6); o.frequency.exponentialRampToValueAtTime(360, t + 1.1);
    lfo.frequency.value = 17; lg.gain.setValueAtTime(25, t); lg.gain.linearRampToValueAtTime(95, t + 1);
    lfo.connect(lg); lg.connect(o.frequency);
    f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.1;
    gn.gain.setValueAtTime(.0001, t); gn.gain.exponentialRampToValueAtTime(.09, t + .06); gn.gain.setValueAtTime(.09, t + .75); gn.gain.exponentialRampToValueAtTime(.0001, t + 1.15);
    o.connect(f); f.connect(gn); gn.connect(ac.destination);
    o.start(t); lfo.start(t); o.stop(t + 1.2); lfo.stop(t + 1.2);
  } catch { /* sin audio */ }
}

/* Olivia montada: el mismo personaje que en los mundos de siempre (window.TYO.drawKid, pose 'ride'), con las riendas hasta el bocado */
const RIDER_SCALE = 1;
function rider(g, { seat, bit }) {
  const dk = T().drawKid;
  if (dk) dk(g, 'olivia', seat[0], seat[1], { pose: 'ride', scale: RIDER_SCALE, reins: bit });
}

/* ---------------- dibujos de las tarjetas ---------------- */
function paintAct(i, g, w = 300, h = 300) {
  sky(g, w, h, ['#ffe9c7', '#9fe0ff', '#ffe1f0'][i], ['#fff6e6', '#e9fbff', '#fff8e8'][i]);
  const out = outfitHex(data.outfit);
  if (i === 0) {
    g.fillStyle = '#f2d48a'; g.fillRect(0, h * .78, w, h * .22);
    D.drawHorse(g, w * .46, h * .5, .78, { t: 1, happy: true, outfit: out });
    D.brush(g, w * .22, h * .22, 70); D.carrot(g, w * .2, h * .84, 54); D.bucket(g, w * .82, h * .84, 50);
  } else if (i === 1) {
    D.cloud(g, w * .2, h * .18, 60); D.meadow(g, w, h, h * .78);
    D.log(g, w * .78, h * .82, 56); D.horseshoe(g, w * .78, h * .3, 40);
    D.drawHorse(g, w * .4, h * .5, .62, { t: 1, saddle: true, outfit: out, rider, gallop: 1 });
  } else {
    D.drawHorse(g, w * .46, h * .56, .78, { t: 1, outfit: { lazos: '#ff6fb5', manta: '#9b59ff', silla: '#ffd21f' } });
    L.COLORS.slice(0, 5).forEach((c, k) => { g.beginPath(); g.arc(w * (.14 + k * .18), h * .12, 17, 0, 7); g.fillStyle = c.hex; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); });
  }
}
function paintLevel(i, g, w = 300, h = 300) {
  const lv = L.LEVELS[i];
  sky(g, w, h, ...lv.sky);
  D.cloud(g, w * .75, h * .16, 70);
  if (i === 1) { g.fillStyle = '#4fb3ff'; g.fillRect(0, h * .58, w, h * .16); g.fillStyle = 'rgba(255,255,255,.6)'; for (let x = 10; x < w; x += 46) g.fillRect(x, h * .64, 22, 4); }
  if (i === 2) for (const x of [.12, .38, .88]) D.tree(g, w * x, h * .74, h * .5);
  D.meadow(g, w, h, h * .74, lv.ground, 5 + i);
  D.drawHorse(g, w * .42, h * .56, .5, { t: 1, saddle: true, outfit: outfitHex(data.outfit), rider, gallop: 1 });
  if (i === 0) D.log(g, w * .82, h * .8, 46); else D.puddle(g, w * .82, h * .84, 50);
  D.horseshoe(g, w * .82, h * .4, 34);
}

/* ---------------- menú ---------------- */
function home() {
  stopAct(); read();
  T().soundtrack.play(MUSIC);
  S.title('La cuadra de Abu'); S.extra(null);
  S.main.innerHTML = `<div class="stage"><div class="acts">${L.ACTIVITIES.map((a, i) => `<button data-a="${i}" class="${data.done[a.id] ? 'ok' : ''}" aria-label="${a.name}"><canvas width="300" height="300"></canvas><span>${a.name}</span></button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-a]').forEach(b => {
    const i = +b.dataset.a;
    paintAct(i, b.querySelector('canvas').getContext('2d'));
    b.onclick = () => { T().sfx.star(); start(i); };
  });
  say('¡Hola, Olivia! Soy Abu. Elige: cuidar a Caballito, ir de paseo o ponerlo guapo.');
  homeIdle = idle(() => say('Toca el cepillo para cuidarlo, el camino para el paseo, o los lazos para ponerlo guapo.'), 8000);
}

function rideMenu() {
  stopAct(); read();
  S.title('El paseo'); S.extra('🏠', home);
  S.main.innerHTML = `<div class="stage"><div class="acts">${L.LEVELS.map((l, i) => `<button data-l="${i}" class="${data.levels[l.id] ? 'ok' : ''}" aria-label="${l.name}"><canvas width="300" height="300"></canvas><span>${l.name}</span></button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-l]').forEach(b => {
    const i = +b.dataset.l;
    paintLevel(i, b.querySelector('canvas').getContext('2d'));
    b.onclick = () => { T().sfx.star(); ride(i); };
  });
  say('¿Por dónde paseamos? Elige el prado, el río o el bosque.');
  homeIdle = idle(() => say('Toca un camino: el prado, el río o el bosque.'), 8000);
}

/* ---------------- actividad: base común ---------------- */
function stopAct() {
  homeIdle?.stop(); homeIdle = null;
  if (!act) return;
  cancelFrame(act.raf); act.idle.stop(); act.ro.disconnect(); cancel(act.timer); cancel(act.timer2);
  for (const t of act.awards || []) cancel(t);
  for (const k of act.pending || []) T().award('olivia', PAGE, k); // si sale antes de tiempo, la pegatina no se pierde
  act = null;
}

function stage(id, extra = '') {
  stopAct(); read();
  S.extra('🏠', home);
  S.main.innerHTML = `<div class="stage"><canvas></canvas>${extra}</div>`;
  const cv = S.main.querySelector('canvas'), g = cv.getContext('2d');
  const a = act = { id, cv, g, t: 0, last: gnow(), fx: [], dpr: 1, locked: true, repeats: 0, W: 0, H: 0, prompt: '' };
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
const prompt = (a, text) => { a.prompt = text; a.repeats = 0; a.hintT = 0; say(text); a.idle.poke(); };

function start(i) {
  const id = L.ACTIVITIES[i].id;
  if (id === 'paseo') return rideMenu();
  S.title(L.ACTIVITIES[i].name);
  T().soundtrack.play(MUSIC);
  if (id === 'cuidar') care(); else dress();
}

/* ---------------- 1. cuidar ---------------- */
function care() {
  const a = stage('cuidar');
  a.round = 0; a.step = 0;
  say(L.ACTIVITIES[0].intro);
  a.timer = after(() => careStep(a), 2200);
}
function careStep(a) {
  if (act !== a) return;
  a.cur = L.careSteps(a.round)[a.step];
  a.item = null; a.brush = null; a.locked = false;
  if (a.cur.kind === 'cepillar') a.brush = L.makeBrush();
  else a.item = { kind: a.cur.kind === 'comer' ? a.cur.food : 'cubo' };
  layout(a);
  prompt(a, a.cur.say);
}
function careNext(a) {
  a.step++;
  if (a.step >= 3) { a.step = 0; a.round++; }
  if (a.round >= L.CARE_ROUNDS) return reward(a);
  if (a.step === 0) say(L.CHEER[a.round % L.CHEER.length] + ' Otra vez, que a Caballito le encanta.');
  a.timer = after(() => careStep(a), a.step === 0 ? 2400 : 300);
}
function happy(a, ms = 2000) { a.happyUntil = gnow() + ms; neigh(); hearts(a, a.mouth[0] - 40, a.mouth[1] - 60); }
function brushDone(a) {
  a.locked = true; a.brushing = false;
  happy(a); burst(a, a.hx, a.hy - 30 * a.k, '#ffd23f');
  say(L.CARE_DONE.cepillar);
  a.timer = after(() => careNext(a), 2200);
}
function eat(a) {
  a.locked = true; const it = a.item;
  it.eat = gnow(); it.fromX = it.x; it.fromY = it.y;
  a.chewUntil = gnow() + 1500;
  [0, 250, 500].forEach(ms => a.fx.push({ kind: 'crunch', at: gnow() + ms }));
  a.timer2 = after(() => { if (act !== a) return; happy(a); say(a.cur.kind === 'comer' ? L.CARE_DONE.comer : L.CARE_DONE.beber); }, 700);
  if (a.round === 0 && a.cur.food === 'zanahoria') T().award('olivia', PAGE, L.MID_STICKER);
  a.timer = after(() => careNext(a), 2800);
}

/* ---------------- 2. el paseo ---------------- */
function ride(level) {
  const lv = L.LEVELS[level];
  S.title(lv.name);
  T().soundtrack.play(MUSIC);
  const a = stage('paseo', `<button class="jump" aria-label="Salta">${ICON.jump}<span>¡SALTA!</span></button>`);
  a.level = level; a.course = L.course(level, rnd); a.pos = 0; a.jumpAt = -9; a.hitAt = -9; a.shoes = 0; a.hits = 0; a.cues = 0; a.go = false;
  a.jumpBtn = S.main.querySelector('.jump');
  a.jumpBtn.addEventListener('pointerdown', e => { e.preventDefault(); a.idle.poke(); jump(a); });
  a.prompt = 'Toca el botón amarillo o la pantalla para saltar los troncos y los charcos.';
  say(`¡Vamos al ${lv.name.slice(3)}! Para saltar, toca el botón amarillo o la pantalla.`);
  a.timer = after(() => { if (act !== a) return; a.go = true; a.locked = false; a.idle.poke(); }, 3200);
}
function jump(a) {
  if (!a.go || a.done || a.t - a.jumpAt < L.JUMP) return false;
  a.jumpAt = a.t; T().sfx.jump();
  return true;
}
function rideStep(a, dt) {
  if (!a.go || a.done) return;
  const sp = L.speedAfterHit(a.t - a.hitAt);
  a.pos += sp * dt;
  const h = L.jumpHeight(a.t - a.jumpAt);
  let hot = false;
  for (const it of a.course.items) {
    const dx = it.x - a.pos;
    if (it.kind === 'herradura') {
      if (!it.got && L.grabs(dx, h, it.high)) { it.got = a.t; a.shoes++; T().sfx.star(); burst(a, a.hx, a.gy - a.jumpPx * .6, '#ffd23f', 10); }
      continue;
    }
    if (!it.hit && dx > 0 && dx < 1.5) {
      hot = true;
      if (!it.cued && dx < 1.3) { it.cued = true; if (a.cues < 3 || a.t - a.hitAt < 8) { a.cues++; say('¡Salta!'); } }
    }
    if (!it.hit && L.collides(dx, h)) {
      it.hit = true; a.hitAt = a.t; a.hits++; T().sfx.bump();
      say(['¡Uy! No pasa nada, seguimos.', '¡Upa! Caballito sigue andando.', '¡Ay! Toca para saltar, Olivia.'][a.hits % 3]);
    }
  }
  a.jumpBtn?.classList.toggle('hot', hot);
  if (a.pos >= a.course.length) {
    a.done = true; a.jumpBtn?.classList.remove('hot');
    a.pos = a.course.length;
    reward(a);
  }
}

/* ---------------- 3. poner guapo ---------------- */
function dress() {
  const a = stage('guapo');
  a.outfit = { ...data.outfit }; a.part = 0; a.ready = false;
  say(L.ACTIVITIES[2].intro);
  a.timer = after(() => { if (act !== a) return; a.locked = false; prompt(a, L.PARTS[0].say); }, 2000);
}
function pick(a, colorId) {
  const p = L.PARTS[a.part];
  a.outfit[p.id] = colorId;
  T().sfx.star();
  const [x, y] = partSpot(a, p.id); burst(a, x, y, L.hex(colorId), 16);
  say(L.colorSay(p.id, colorId));
  cancel(a.timer);
  a.timer = after(() => {
    if (act !== a) return;
    const next = L.PARTS.findIndex((q, i) => i > a.part && !a.outfit[q.id]);
    const left = L.PARTS.findIndex(q => !a.outfit[q.id]);
    if (next >= 0 || left >= 0) { a.part = next >= 0 ? next : left; prompt(a, L.PARTS[a.part].say); }
    else if (!a.ready) { a.ready = true; happy(a); prompt(a, '¡Qué guapo está Caballito! Toca la cámara para hacerle una foto con Abu.'); }
  }, 1500);
}
function photo(a) {
  if (!a.ready || a.locked) return false;
  a.locked = true; a.flash = gnow();
  T().tone(1400, .08, 'square', .05); T().tone(700, .12, 'square', .04);
  read(); data.outfit = L.cleanOutfit(a.outfit); write();
  a.timer = after(() => reward(a), 700);
  return true;
}
function partSpot(a, id) {
  const { hx, hy, k } = a;
  if (id === 'lazos') return [hx + 80 * k, hy - 90 * k];
  if (id === 'manta') return [hx - 8 * k, hy - 10 * k];
  return [hx, hy - 50 * k];
}

/* ---------------- toques ---------------- */
function down(a, x, y) {
  a.pressed = true; a.px = x; a.py = y; a.moved = 0;
  if (a.locked) return;
  if (a.id === 'cuidar') {
    if (a.brush) { a.brushing = true; brushAt(a, x, y, 0); }
    else if (a.item && !a.item.eat && Math.hypot(x - a.item.x, y - a.item.y) < a.itemS * .8) { a.drag = { dx: a.item.x - x, dy: a.item.y - y }; a.item.back = 0; }
  } else if (a.id === 'paseo') jump(a);
  else if (a.id === 'guapo') {
    const hit = a.btns.find(b => Math.hypot(x - b.x, y - b.y) < b.r * 1.1);
    if (!hit) return;
    if (hit.kind === 'part') { a.part = hit.i; T().sfx.star(); prompt(a, L.PARTS[hit.i].say); }
    else if (hit.kind === 'color') pick(a, hit.id);
    else if (hit.kind === 'camera') photo(a);
  }
}
function move(a, x, y) {
  const d = Math.hypot(x - a.px, y - a.py); a.moved += d; a.px = x; a.py = y;
  if (a.locked) return;
  if (a.brushing) brushAt(a, x, y, d);
  if (a.drag) { a.item.x = x + a.drag.dx; a.item.y = y + a.drag.dy; }
}
function release(a, x, y) {
  a.pressed = false; a.brushing = false;
  if (a.drag) {
    const it = a.item; a.drag = null;
    if (L.near(it.x, it.y, a.mouth[0], a.mouth[1], a.mouthR)) eat(a);
    else if (a.moved < 14 && a.repeats >= 1) { it.fly = gnow(); it.fromX = it.x; it.fromY = it.y; } // tras una pista, un toque basta
    else { it.back = gnow(); it.fromX = it.x; it.fromY = it.y; }
  }
}
function brushAt(a, x, y, d) {
  const [x0, y0, x1, y1] = a.bodyBox;
  const u = (x - x0) / (x1 - x0), v = (y - y0) / (y1 - y0);
  if (u < 0 || u > 1 || v < 0 || v > 1) return;
  const fresh = a.brush.stroke(u, v, d);
  if (fresh || Math.random() < .35) a.fx.push({ kind: 'spark', x: x + (Math.random() - .5) * 30, y: y + (Math.random() - .5) * 30, life: .7, s: 6 + Math.random() * 8 });
  if (fresh) T().tone(1200 + a.brush.progress * 900, .05, 'sine', .03);
  if (a.brush.done) brushDone(a);
}

/* ---------------- colocación ---------------- */
function layout(a) {
  if (!a || !a.W) return;
  const { W, H } = a, port = H > W;
  const [bx0, by0, bx1, by1] = D.HORSE.box, bw = bx1 - bx0, bh = by1 - by0;
  if (a.id === 'cuidar') {
    a.k = Math.min(W * (port ? .82 : .58) / bw, H * .56 / bh);
    a.hx = W / 2 - (bx0 + bw / 2) * a.k; a.hy = H * .5 - (by0 + bh / 2) * a.k;
    a.itemS = Math.max(70, Math.min(W, H) * .2);
    a.home = port ? [W * .22, H - a.itemS * .7] : [W * .14, H - a.itemS * .75];
    if (a.item && !a.drag && !a.item.eat) { a.item.x = a.home[0]; a.item.y = a.home[1]; }
  } else if (a.id === 'paseo') {
    a.gy = H * .8; a.U = W / 5.5; a.hx = W * (port ? .42 : .36);
    a.k = Math.min(H * .42 / 250, W * .34 / bw);
    a.jumpPx = Math.min(H * .3, 260 * a.k); // en vertical no sale disparado hasta el cielo
  } else if (a.id === 'guapo') {
    const rs = Math.max(34, Math.min(W / 18.5, H * .072)), rp = Math.max(40, Math.min(W / 14, H * .085));
    const top = rp * 2 + 24, bottom = rs * 2 + 36;
    a.k = Math.min(W * (port ? .8 : .52) / bw, (H - top - bottom) * .92 / bh);
    a.hx = W / 2 - (bx0 + bw / 2) * a.k; a.hy = top + (H - top - bottom) / 2 - (by0 + bh / 2) * a.k;
    a.btns = [
      ...L.PARTS.map((p, i) => ({ kind: 'part', i, x: W / 2 + (i - 1) * rp * 2.6, y: rp + 12, r: rp })),
      ...L.COLORS.map((c, i) => ({ kind: 'color', id: c.id, hex: c.hex, x: W / 2 + (i - 3) * rs * 2.5, y: H - rs - 18, r: rs })),
      { kind: 'camera', x: W - rp * 1.3 - 10, y: port ? top + rp * 1.4 : H / 2, r: rp * 1.25 },
    ];
  }
  if (a.k) {
    a.mouth = [a.hx + D.HORSE.mouth[0] * a.k, a.hy + D.HORSE.mouth[1] * a.k];
    a.mouthR = Math.max(70, 75 * a.k);
    const [x0, y0, x1, y1] = D.HORSE.body;
    a.bodyBox = [a.hx + x0 * a.k, a.hy + y0 * a.k, a.hx + x1 * a.k, a.hy + y1 * a.k];
  }
}

/* ---------------- efectos ---------------- */
function burst(a, x, y, col, n = 22) {
  if (reduced()) return;
  for (let k = 0; k < n; k++) a.fx.push({ kind: 'bit', x, y, vx: (Math.random() - .5) * 600, vy: (Math.random() - .8) * 600, life: .9, col });
}
function hearts(a, x, y) {
  for (let k = 0; k < 5; k++) a.fx.push({ kind: 'heart', x: x + (Math.random() - .5) * 60, y, vy: -60 - Math.random() * 50, life: 1.6, s: 10 + Math.random() * 8 });
}
function heart(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y + s * .9); g.bezierCurveTo(x - s * 1.3, y, x - s * .6, y - s, x, y - s * .35); g.bezierCurveTo(x + s * .6, y - s, x + s * 1.3, y, x, y + s * .9); g.fillStyle = '#ff5c9a'; g.fill();
}
function hand(g, x, y, s) {
  g.save(); g.globalAlpha = .85; g.translate(x, y);
  g.fillStyle = '#fff'; g.strokeStyle = '#1d2340'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(0, s * .55, s * .5, s * .5, 0, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, 0, s * .17, s * .45, 0, 0, 7); g.fill(); g.stroke();
  g.restore();
}

/* ---------------- fondos ---------------- */
function stableBg(g, W, H) {
  sky(g, W, H, '#f6d6a8', '#fff1dc');
  g.strokeStyle = 'rgba(150,100,50,.18)'; g.lineWidth = 3;
  for (let y = H * .08; y < H * .8; y += H * .09) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = '#bfe9ff'; g.fillRect(W * .74, H * .1, W * .16, H * .2); g.lineWidth = 6; g.strokeStyle = '#a0683a'; g.strokeRect(W * .74, H * .1, W * .16, H * .2);
  g.beginPath(); g.moveTo(W * .82, H * .1); g.lineTo(W * .82, H * .3); g.moveTo(W * .74, H * .2); g.lineTo(W * .9, H * .2); g.stroke();
  g.fillStyle = '#f2d48a'; g.fillRect(0, H * .8, W, H * .2);
  g.strokeStyle = 'rgba(190,140,40,.5)'; g.lineWidth = 2;
  for (let x = 8; x < W; x += 18) { g.beginPath(); g.moveTo(x, H * .82 + (x * 7 % 13)); g.lineTo(x + 9, H * .8 + (x * 3 % 11)); g.stroke(); }
}
function rideBg(a, g, W, H) {
  const lv = L.LEVELS[a.level], p = a.pos;
  sky(g, W, H, ...lv.sky);
  for (let i = 0; i < 4; i++) { const x = ((i * W * .4 - p * a.U * .15) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .2; D.cloud(g, x, H * (.12 + (i % 2) * .08), Math.min(W, H) * .16); }
  g.fillStyle = 'rgba(120,200,120,.55)';
  for (let i = -1; i < 4; i++) { const x = i * W * .5 - (p * a.U * .3) % (W * .5); g.beginPath(); g.ellipse(x, a.gy, W * .32, H * .2, 0, Math.PI, 0); g.fill(); }
  if (a.level === 1) {
    g.fillStyle = '#4fb3ff'; g.fillRect(0, a.gy - H * .1, W, H * .1);
    g.fillStyle = 'rgba(255,255,255,.65)';
    for (let x = -(p * a.U * .6) % 60; x < W; x += 60) g.fillRect(x, a.gy - H * .06, 26, 4);
  }
  if (a.level === 2) for (let i = -1; i < 7; i++) { const x = i * W * .22 - (p * a.U * .55) % (W * .22); D.tree(g, x, a.gy + 4, H * .42); }
  D.meadow(g, W, H, a.gy, lv.ground, 9 + a.level);
}

/* ---------------- bucle ---------------- */
function loop(now) {
  const a = act; if (!a) return;
  const dt = Math.min(.05, (now - a.last) / 1000); a.last = now; a.t += dt;
  const { g, dpr, W, H } = a;
  if (!W) { a.raf = frame(loop); return; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const still = reduced();
  const isHappy = a.happyUntil > now || !!a.won;
  const out = outfitHex(a.outfit || data.outfit);
  if (a.id === 'cuidar') {
    stableBg(g, W, H);
    D.drawHorse(g, a.hx, a.hy, a.k, { t: still ? 0 : a.t, happy: isHappy, swish: isHappy ? 1 : 0, chew: a.chewUntil > now ? 1 : 0, outfit: out });
    if (a.brush) {
      const bw = Math.min(W * .5, 420), bh = Math.max(22, H * .045), x0 = (W - bw) / 2, y0 = 14;
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.roundRect(x0, y0, bw, bh, bh / 2); g.fill();
      const gr = g.createLinearGradient(x0, 0, x0 + bw, 0); gr.addColorStop(0, '#ffe27a'); gr.addColorStop(1, '#ff9cc6');
      g.fillStyle = gr; g.beginPath(); g.roundRect(x0, y0, Math.max(bh, bw * a.brush.progress), bh, bh / 2); g.fill();
      star(g, x0 - bh * .9, y0 + bh / 2, bh * .9, '#ffd23f', '#c47f00');
      if (a.brushing) D.brush(g, a.px, a.py + 10, Math.max(60, 70 * a.k), -.3);
      else if (!a.locked) {
        D.brush(g, a.home ? W - a.itemS * .8 : 0, H - a.itemS * .6, a.itemS * .9);
        if (a.repeats >= 1 && a.hintT) { const [x0b, y0b, x1b, y1b] = a.bodyBox, ph = ((now - a.hintT) % 1600) / 1600; hand(g, x0b + (x1b - x0b) * (.2 + .5 * Math.sin(ph * Math.PI)), y0b + (y1b - y0b) * .72, 46); }
      }
    }
    const it = a.item;
    if (it) {
      if (it.back || it.fly) {
        const k = Math.min(1, (now - (it.back || it.fly)) / (it.fly ? 700 : 350)), to = it.fly ? a.mouth : a.home;
        it.x = it.fromX + (to[0] - it.fromX) * k; it.y = it.fromY + (to[1] - it.fromY) * k;
        if (k >= 1) { if (it.fly) { it.fly = 0; eat(a); } else it.back = 0; }
      }
      let s = a.itemS, al = 1;
      if (it.eat) { const k = Math.min(1, (now - it.eat) / 600); it.x = it.fromX + (a.mouth[0] - it.fromX) * k; it.y = it.fromY + (a.mouth[1] - it.fromY) * k; s *= 1 - k * .8; al = 1 - k; }
      if (al > .02) {
        if (!a.locked && !a.drag && a.repeats >= 1) { g.fillStyle = 'rgba(255,230,80,.55)'; g.beginPath(); g.arc(it.x, it.y, s * .75 * (1 + Math.sin(a.t * 6) * .06), 0, 7); g.fill(); }
        g.globalAlpha = al;
        if (it.kind === 'zanahoria') D.carrot(g, it.x, it.y, s); else if (it.kind === 'manzana') D.apple(g, it.x, it.y, s * .85); else D.bucket(g, it.x, it.y, s * .85);
        g.globalAlpha = 1;
      }
      if (!a.locked && !a.drag && a.repeats >= 1 && a.hintT && !it.back) { const ph = ((now - a.hintT) % 1800) / 1800; hand(g, a.home[0] + (a.mouth[0] - a.home[0]) * ph, a.home[1] + (a.mouth[1] - a.home[1]) * ph + 20, 44); }
    }
  } else if (a.id === 'paseo') {
    rideStep(a, dt);
    rideBg(a, g, W, H);
    const h = L.jumpHeight(a.t - a.jumpAt), U = a.U, k = a.k;
    for (const it of a.course.items) {
      const sx = a.hx + (it.x - a.pos) * U;
      if (sx < -120 || sx > W + 120) continue;
      if (it.kind === 'tronco') D.log(g, sx, a.gy - 18 * k * 1.4, 115 * k * 1.1);
      else if (it.kind === 'charco') D.puddle(g, sx, a.gy + 4, 120 * k * 1.1, a.t);
      else if (!it.got || a.t - it.got < .4) {
        const y = it.high ? a.gy - a.jumpPx * .8 : a.gy - 40 * k;
        if (it.got) g.globalAlpha = Math.max(0, 1 - (a.t - it.got) / .4);
        D.horseshoe(g, sx, it.got ? y - (a.t - it.got) * 200 : y + (still ? 0 : Math.sin(a.t * 3 + it.x) * 5), Math.max(36, 80 * k), still ? 0 : Math.sin(a.t * 2 + it.x) * .6);
        g.globalAlpha = 1;
      }
    }
    const shake = a.t - a.hitAt < .4 && !still ? Math.sin(a.t * 60) * 5 : 0;
    const moving = a.go && !a.done && h === 0;
    D.drawHorse(g, a.hx + shake, a.gy - 96 * k - h * a.jumpPx, k, { t: still ? 0 : a.t, happy: isHappy, swish: a.done ? 1 : 0, saddle: true, outfit: out, rider, gallop: moving && !still ? L.speedAfterHit(a.t - a.hitAt) : 0 });
    if (a.t - a.hitAt < 1) for (let i = 0; i < 3; i++) star(g, a.hx + 110 * k + Math.cos(a.t * 6 + i * 2) * 30, a.gy - 190 * k + Math.sin(a.t * 6 + i * 2) * 12, 9, '#ffd23f', null);
    // camino recorrido: Caballito va hacia Abu (sin leer nada)
    const x0 = W * .22, x1 = W * .78, y = 34, p = a.pos / a.course.length;
    g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    g.strokeStyle = '#ffb800'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + (x1 - x0) * p, y); g.stroke();
    D.drawAbu(g, x1 + 18, y, 24, faceImg('abu'));
    const ol = faceImg('olivia'); // su cara recortada, sin círculo ni fondo, como en los mundos de siempre
    if (ol && ol.complete && ol.naturalWidth) g.drawImage(ol, x0 + (x1 - x0) * p - 22, y - 26, 44, 44);
    D.horseshoe(g, 34, 34, 44); shadowText(g, String(a.shoes), 76, 36, 30, '#ffffff');
  } else if (a.id === 'guapo') {
    sky(g, W, H, '#ffe1f0', '#fff8e8');
    for (let i = 0; i < 12; i++) { g.fillStyle = L.COLORS[i % L.COLORS.length].hex; const x = W * i / 11; g.beginPath(); g.moveTo(x - 14, 4); g.lineTo(x + 14, 4); g.lineTo(x, 28); g.closePath(); g.fill(); }
    g.fillStyle = '#f2d48a'; g.beginPath(); g.ellipse(a.hx + 20 * a.k, a.hy + 98 * a.k, 170 * a.k, 22 * a.k, 0, 0, 7); g.fill();
    D.drawHorse(g, a.hx, a.hy, a.k, { t: still ? 0 : a.t, happy: isHappy, swish: isHappy ? 1 : 0, outfit: out });
    for (const b of a.btns || []) {
      if (b.kind === 'camera' && !a.ready) continue;
      const sel = (b.kind === 'part' && b.i === a.part && !a.ready) || (b.kind === 'color' && a.outfit[L.PARTS[a.part].id] === b.id);
      const pulse = (b.kind === 'camera' || (b.kind === 'part' && sel)) && !still ? 1 + Math.sin(a.t * 6) * .06 : 1;
      if (sel) { g.fillStyle = 'rgba(255,210,63,.9)'; g.beginPath(); g.arc(b.x, b.y, b.r * 1.18 * pulse, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.arc(b.x, b.y + 5, b.r, 0, 7); g.fill();
      g.fillStyle = b.kind === 'color' ? b.hex : '#ffffff'; g.beginPath(); g.arc(b.x, b.y, b.r * pulse, 0, 7); g.fill();
      g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
      if (b.kind === 'part') {
        const col = L.hex(a.outfit[L.PARTS[b.i].id]) || undefined;
        if (b.i === 0) D.bowIcon(g, b.x, b.y, b.r * .9, col); else if (b.i === 1) D.blanketIcon(g, b.x, b.y, b.r * 1.3, col); else D.saddleIcon(g, b.x, b.y, b.r * 1.3, col);
        if (a.outfit[L.PARTS[b.i].id]) star(g, b.x + b.r * .75, b.y - b.r * .75, b.r * .28, '#ffd23f', '#c47f00');
      }
      if (b.kind === 'camera') D.camera(g, b.x, b.y, b.r * 1.3);
    }
    if (!a.locked && a.repeats >= 1 && a.hintT) {
      const target = a.ready ? a.btns.find(b => b.kind === 'camera') : a.btns.find(b => b.kind === 'color');
      if (target) hand(g, target.x + 10, target.y + 14 + Math.sin(a.t * 6) * 8, 42);
    }
    if (a.flash) { const k = (now - a.flash) / 500; if (k < 1) { g.fillStyle = `rgba(255,255,255,${1 - k})`; g.fillRect(0, 0, W, H); } }
  }
  // partículas
  a.fx = a.fx.filter(p => p.kind === 'crunch' ? !(p.at <= now && (T().tone(180 + Math.random() * 80, .06, 'square', .04), true)) : (p.life -= dt) > 0);
  for (const p of a.fx) {
    if (p.kind === 'bit') { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = p.life / .9; g.fillStyle = p.col; g.fillRect(p.x, p.y, 8, 8); }
    else if (p.kind === 'spark') { g.globalAlpha = p.life / .7; star(g, p.x, p.y, p.s * (1.4 - p.life), '#fff7a8', '#ffd23f'); }
    else if (p.kind === 'heart') { p.y += p.vy * dt; g.globalAlpha = Math.min(1, p.life); heart(g, p.x, p.y, p.s); }
  }
  g.globalAlpha = 1;
  a.raf = frame(loop);
}

/* ---------------- panel de victoria ---------------- */
function paintWin(cv, a) {
  const d = Math.min(2, devicePixelRatio || 1); cv.width = 480 * d; cv.height = 240 * d;
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const out = outfitHex(a.outfit || data.outfit), abu = faceImg('abu');
  const draw = () => {
    if (a.id === 'guapo') { // la foto: marco blanco, la cuadra detrás, Abu junto a Caballito
      g.fillStyle = '#fff'; g.fillRect(0, 0, 480, 240);
      sky(g, 460, 200, '#9fe0ff', '#e9fbff'); g.save(); g.translate(10, 10); sky(g, 460, 200, '#9fe0ff', '#e9fbff'); D.meadow(g, 460, 200, 150, '#7fd36b'); D.barn(g, 418, 138, 62); g.restore();
      g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeRect(5, 5, 470, 210);
      // los tres mirando al frente: Olivia montada en Caballito y Abu de pie a su lado
      g.save(); g.beginPath(); g.rect(10, 10, 460, 200); g.clip();
      D.drawHorse(g, 272, 142, .6, { t: 1, happy: true, front: true, outfit: out, rider });
      const dk = T().drawKid;
      if (dk) { g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(120, 204, 30, 6, 0, 0, 7); g.fill(); dk(g, 'abu', 120, 203, { scale: .9 }); }
      else D.drawAbu(g, 110, 110, 50, abu);
      g.restore();
      g.fillStyle = '#fff'; g.fillRect(0, 214, 480, 26);
      L.PARTS.forEach((p, i) => { g.beginPath(); g.arc(200 + i * 40, 227, 9, 0, 7); g.fillStyle = out[p.id] || '#ddd'; g.fill(); });
    } else {
      sky(g, 480, 240, '#ffe9c7', '#fff6e6'); sparkles(g, 480, 240, 14, 4, '#ffd23f');
      D.meadow(g, 480, 240, 200, '#9be08a');
      D.drawHorse(g, 270, 128, .64, { t: 1, happy: true, outfit: out, saddle: a.id === 'paseo' });
      D.drawAbu(g, 86, 104, 56, abu);
      if (a.id === 'paseo') { D.horseshoe(g, 420, 40, 40); shadowText(g, '× ' + a.shoes, 456, 42, 24, '#c47f00'); }
      else { D.carrot(g, 410, 200, 50); D.brush(g, 450, 40, 46); }
    }
  };
  draw();
  if (abu && !(abu.complete && abu.naturalWidth)) abu.addEventListener('load', draw, { once: true });
}

function reward(a) {
  if (act !== a || a.won) return;
  a.won = true; a.locked = true; a.idle.stop();
  S.main.querySelector('.jump')?.remove();
  read();
  data.done[a.id] = true;
  if (a.id === 'paseo') data.levels[L.LEVELS[a.level].id] = true;
  write();
  const keys = L.awardsFor(a.id, data.done);
  const album = Album.migrate(load(Album.STORE_KEY, null)), have = album.kids.olivia.have;
  const owned = keys.filter(k => have[Album.fullKey(PAGE, k)]);
  const { i, text } = L.abuPraise(praiseN++, praisePrev); praisePrev = i;
  celebrate('¡Muy bien, Olivia!', 2000);
  neigh();
  const box = document.createElement('div');
  box.className = 'sheet win';
  box.innerHTML = `<canvas class="pic" role="img" aria-label="Abu y Caballito"></canvas>
    <div class="row"><button data-again style="background:#2fc45a" aria-label="Otra vez">${ICON.play}</button><button data-home style="background:#ffb800" aria-label="Volver a la cuadra">${ICON.home}</button></div>`;
  S.main.querySelector('.stage').appendChild(box);
  paintWin(box.querySelector('canvas'), a);
  // pegatina que ya tenía: se enseña igual dentro del panel (la nueva la pone el álbum)
  if (owned.length === keys.length) {
    const st = Album.find('olivia', PAGE, keys[0]);
    const cv = document.createElement('canvas'); cv.className = 'cu-stk'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', st.name);
    const d = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = 96 * d;
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); drawSticker(g, st, 48, 48, 86);
    box.insertBefore(cv, box.querySelector('.row'));
  }
  box.querySelector('[data-again]').onclick = () => { T().sfx.star(); if (a.id === 'paseo') rideMenu(); else start(L.ACTIVITIES.findIndex(x => x.id === a.id)); };
  box.querySelector('[data-home]').onclick = () => { T().sfx.star(); home(); };
  say(text);
  a.pending = keys.filter(k => !owned.includes(k));
  a.awards = a.pending.map((k, j) => after(() => { a.pending = a.pending.filter(x => x !== k); T().award('olivia', PAGE, k); }, 300 + j * 4200));
  a.prompt = '¿Otra vez? Toca la flecha verde. Para volver a la cuadra, toca la casita.';
  a.timer = after(() => { if (act === a) say(a.prompt); }, 9000);
}

/* ---------------- tarjeta del menú (480x240) ---------------- */
function paintCard(g, w, h) {
  sky(g, w, h, '#9fe0ff', '#fff3fb');
  sparkles(g, w, h, 14, 5, '#ffffff');
  D.cloud(g, 90, 40, 70); D.cloud(g, 300, 30, 54);
  D.meadow(g, w, h, h * .7, '#7fd36b', 11);
  g.strokeStyle = '#a0683a'; g.lineWidth = 5;
  for (const y of [h * .66, h * .76]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w * .55, y); g.stroke(); }
  for (let x = 20; x < w * .55; x += 46) { g.beginPath(); g.moveTo(x, h * .6); g.lineTo(x, h * .82); g.stroke(); }
  D.barn(g, 410, 150, 110);
  D.drawHorse(g, 205, 145, .62, { t: 1, happy: true, outfit: outfitHex(load(L.STORE_KEY, null)?.outfit ? L.cleanOutfit(load(L.STORE_KEY, null).outfit) : {}) });
  D.drawAbu(g, 62, 128, 44, faceImg('abu'));
  D.horseshoe(g, 300, 210, 34); D.carrot(g, 340, 214, 36);
}

/* ---------------- alta ---------------- */
function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'stable', title: 'La cuadra de Abu', accent: '#ffb800', bg: 'linear-gradient(#ffe9c7,#c9ecff)', onExit: () => stopAct(), pause: {
      onResume() { if (act && !act.locked && !act.won && act.prompt) { say(act.prompt); act.idle.poke(); } },
    } });
    S.root.style.color = '#1d2340';
  }
  S.show(); home();
}

registerWorld({ id: 'cuadra', order: 5, kid: 'olivia', name: 'La cuadra de Abu', hint: 'Cuidar · Pasear · Poner guapo', paint: paintCard, launch });

if (testing()) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.cuadra = {
    start, ride, home,
    state: () => act && {
      id: act.id, round: act.round, step: act.step, kind: act.cur?.kind, locked: act.locked, reward: !!act.won,
      progress: act.brush?.progress ?? null, pos: act.pos, length: act.course?.length, shoes: act.shoes, hits: act.hits, go: act.go,
      part: act.part, ready: act.ready, outfit: act.outfit,
      geo: act.k ? { body: act.bodyBox, mouth: act.mouth, item: act.item && [act.item.x, act.item.y] } : null,
    },
    /** completa el paso actual como lo haría Olivia */
    solve() {
      const a = act; if (!a || a.locked || a.won) return false;
      if (a.id === 'cuidar') { if (a.brush) { while (!a.brush.done) a.brush.stroke(Math.random(), Math.random(), 80); brushDone(a); } else eat(a); return true; }
      if (a.id === 'paseo') { a.pos = a.course.length - .01; return true; }
      if (a.id === 'guapo') { if (a.ready) return photo(a); pick(a, L.COLORS[(a.part * 2) % L.COLORS.length].id); return true; }
      return false;
    },
    jump: () => act && jump(act),
    data: () => read(),
  };
}
