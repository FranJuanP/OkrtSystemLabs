// Mundo "Piano" (Trueno): teclado de octava y media, notas que caen y tres modos.
import { T, testing, now as gnow, after, cancel, frame, cancelFrame, registerWorld, screen, load, save, celebrate, reduced, sky, sparkles, star, rr } from './nucleo.js';
import * as P from './piano-musica.js';

const KEY = 'tyoPiano';
const blank = () => ({ v: 1, songs: {} }); // songs[id] = {learn:true, best:points, stars:n}
let data = blank();
const read = () => { const d = load(KEY, null); data = d && d.v === 1 ? { ...blank(), ...d } : blank(); };
const write = () => save(KEY, data);

const MODES = [
  { id: 'listen', name: 'Escuchar', icon: '👂', say: 'Escucha la canción y mira cómo caen las notas.' },
  { id: 'learn', name: 'Aprender', icon: '🎓', say: 'Las notas esperan a que toques la tecla que brilla. ¡Sin prisa!' },
  { id: 'play', name: 'Tocar', icon: '⭐', say: 'Toca cada nota cuando llegue a la línea. ¡A por las estrellas!' },
];
const CSS = `
#piano main{justify-content:flex-start}
#piano .stage{position:relative;width:100%;height:calc(100vh - 120px);height:calc(100dvh - 120px);min-height:300px}
#piano .stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;border-radius:18px}
#piano .songs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:10px;margin-top:10px}
#piano .songs button{min-height:86px;text-align:left;border-top:4px solid var(--tone);display:flex;flex-direction:column;gap:2px}
#piano .songs button.on{outline:3px solid #fff}
#piano .songs em{font-style:normal;color:#ffd23f}
#piano .modes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
#piano .modes button{min-height:96px;font-size:clamp(18px,3vmin,26px)}
#piano .modes b{display:block;font-size:34px}
#piano .hudp{position:absolute;top:10px;left:12px;right:12px;display:flex;justify-content:space-between;gap:8px;pointer-events:none;font-weight:800;font-size:clamp(16px,2.6vmin,24px);text-shadow:0 2px 0 #0008}
`;

/* ---------------- síntesis ---------------- */
let bus = null;
function out() {
  const ac = T().AC(); if (!ac) return null;
  if (!bus || bus.ctx !== ac) {
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    const g = ac.createGain(); g.gain.value = .55; g.connect(comp); comp.connect(ac.destination);
    bus = { ctx: ac, in: g };
  }
  return bus;
}
const voices = new Map();
function noteOn(n, vel = 1) {
  const b = out(); if (!b) return;
  noteOff(n, true);
  const ac = b.ctx, t = ac.currentTime, f = P.freq(n);
  const g = ac.createGain(), lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2.2), t + 1.2);
  // envolvente de piano: ataque rápido, caída exponencial, sin sostenido largo
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(.42 * vel, t + .006);
  g.gain.exponentialRampToValueAtTime(.16 * vel, t + .25);
  g.gain.exponentialRampToValueAtTime(.0008, t + 2.6);
  const oscs = [['triangle', 1, 0, .9], ['sine', 2, 3, .35], ['sine', 3, -2, .12], ['sine', 1, 0, .5]].map(([type, mul, det, v]) => {
    const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = f * mul; o.detune.value = det; og.gain.value = v;
    o.connect(og); og.connect(lp); o.start(t); o.stop(t + 2.7); return o;
  });
  // golpe del martillo
  const click = ac.createOscillator(), cg = ac.createGain(); click.type = 'square'; click.frequency.value = f * 4;
  cg.gain.setValueAtTime(.025 * vel, t); cg.gain.exponentialRampToValueAtTime(.0001, t + .03); click.connect(cg); cg.connect(lp); click.start(t); click.stop(t + .04);
  lp.connect(g); g.connect(b.in);
  voices.set(n, { g, oscs, t });
}
function noteOff(n, fast = false) {
  const v = voices.get(n); if (!v) return;
  voices.delete(n);
  const ac = bus.ctx, t = ac.currentTime;
  try {
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(Math.max(.0001, v.g.gain.value), t);
    v.g.gain.exponentialRampToValueAtTime(.0001, t + (fast ? .03 : .35));
    v.oscs.forEach(o => o.stop(t + (fast ? .05 : .4)));
  } catch { /* ya parado */ }
}

/* ---------------- estado ---------------- */
let S, songIdx = 0, run = null;

function home() {
  stop(); read();
  T().soundtrack.play('piano');
  S.title('Piano'); S.extra(null);
  S.main.innerHTML = `<div class="sheet"><small>Trueno · ${Object.keys(data.songs).length} de ${P.SONGS.length} canciones aprendidas</small>
   <h2>El piano mágico</h2><p>Elige una canción y después cómo quieres jugar.</p>
   <div class="songs">${P.SONGS.map((s, i) => {
    const r = data.songs[s.id];
    return `<button data-s="${i}" style="--tone:${P.noteColor(s.notes[0][0])}" class="${i === songIdx ? 'on' : ''}"><strong>${s.name}</strong><em>${r ? '★'.repeat(r.stars || 0) + '☆'.repeat(3 - (r.stars || 0)) : 'Nueva'}</em></button>`;
  }).join('')}</div>
   <div class="modes">${MODES.map((m, i) => `<button data-m="${i}" class="${i === 1 ? 'cta' : ''}"><b>${m.icon}</b>${m.name}</button>`).join('')}</div></div>`;
  S.main.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => {
    songIdx = +b.dataset.s; S.main.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b));
    T().say(P.SONGS[songIdx].name); preview(P.SONGS[songIdx]);
  }));
  S.main.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => start(songIdx, MODES[+b.dataset.m].id)));
}
function preview(song) { // las cuatro primeras notas
  let t = 0; song.notes.slice(0, 4).forEach(([n, b]) => { if (n) after(() => { noteOn(n, .7); after(() => noteOff(n), 250); }, t); t += b * 60000 / song.bpm * .8; });
}

function stop() {
  if (!run) return;
  cancelFrame(run.raf); run.ro.disconnect();
  for (const n of [...voices.keys()]) noteOff(n, true);
  run = null;
}

/* ---------------- partida ---------------- */
const LEAD = 2.6; // segundos que tarda una nota en caer
function start(i, mode) {
  stop();
  const song = P.SONGS[i], notes = P.timeline(song, LEAD), M = MODES.find(m => m.id === mode);
  T().soundtrack.pause(); // la música de fondo calla mientras se toca
  S.title(song.name + ' · ' + M.name); S.extra('Canciones', home);
  S.main.innerHTML = '<div class="stage"><canvas></canvas><div class="hudp"><span data-l></span><span data-r></span></div></div>';
  const cv = S.main.querySelector('canvas'), g = cv.getContext('2d');
  const kb = P.keyboard();
  const R = run = {
    song, mode, notes, cv, g, kb, time: 0, last: gnow(), held: new Map(), lit: new Map(), sparks: [], msg: '', msgT: 0,
    next: 0, scorer: mode === 'play' ? new P.Scorer(notes) : null, waiting: false, ended: false, speed: 1, auto: false, idle: 0,
  };
  const fit = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); R.dpr = dpr;
  };
  R.ro = new ResizeObserver(fit); R.ro.observe(cv); fit();
  // geometría
  R.geo = () => {
    const W = cv.width, H = cv.height, kh = Math.max(120 * R.dpr, Math.min(H * .36, 260 * R.dpr)), kw = W / kb.whites;
    return { W, H, kh, kw, hit: H - kh };
  };
  const keyAt = (x, y) => {
    const { kw, hit, H } = R.geo(), X = x * R.dpr, Y = y * R.dpr;
    if (Y < hit - 40 * R.dpr || Y > H) return null;
    if (Y < hit + (H - hit) * .6) for (const k of kb.keys) if (k.black && X >= k.x * kw && X <= (k.x + k.w) * kw) return k.n;
    for (const k of kb.keys) if (!k.black && X >= k.x * kw && X < (k.x + 1) * kw) return k.n;
    return null;
  };
  const rect = () => cv.getBoundingClientRect();
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.setPointerCapture?.(e.pointerId);
    const r = rect(), n = keyAt(e.clientX - r.left, e.clientY - r.top);
    if (n !== null) { R.held.set(e.pointerId, n); press(n); }
  });
  cv.addEventListener('pointermove', e => {
    if (!R.held.has(e.pointerId)) return;
    const r = rect(), n = keyAt(e.clientX - r.left, e.clientY - r.top), old = R.held.get(e.pointerId);
    if (n !== null && n !== old) { release(old); R.held.set(e.pointerId, n); press(n); }
  });
  const up = e => { const n = R.held.get(e.pointerId); if (n !== undefined) { R.held.delete(e.pointerId); release(n); } };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, up));
  T().say(M.say);
  R.raf = frame(loop);
}

function press(n) {
  const R = run; if (!R || R.ended) return;
  noteOn(n);
  R.lit.set(n, gnow()); R.idle = 0;
  if (R.mode === 'learn') {
    const x = R.notes[R.next];
    if (x && R.waiting) {
      if (x.n === n) { good(x, 'perfect'); R.next++; R.waiting = false; }
      else say1(`Busca el ${P.spokenName(x.n)}: es la tecla que brilla.`);
    }
  } else if (R.mode === 'play') {
    const hit = R.scorer.press(n, R.time);
    if (hit) good(hit, hit.hit);
  }
}
function release(n) { noteOff(n); }
function good(x, kind) {
  const R = run, { kw, hit } = R.geo(), k = R.kb.keys.find(k => k.n === x.n);
  R.msg = kind === 'perfect' ? '¡Perfecto!' : '¡Bien!'; R.msgT = gnow();
  if (!reduced()) for (let j = 0; j < 14; j++) R.sparks.push({ x: (k.x + k.w / 2) * kw, y: hit, vx: (Math.random() - .5) * 500 * R.dpr, vy: -Math.random() * 600 * R.dpr, life: .6, c: P.noteColor(x.n) });
  x.done = true;
}
let lastSay = 0;
function say1(t) { const now = gnow(); if (now - lastSay > 2500) { lastSay = now; T().say(t); } }

function loop(now) {
  const R = run; if (!R) return;
  const dt = Math.min(.05, (now - R.last) / 1000) * R.speed; R.last = now;
  const end = P.duration(R.song, LEAD) + .6;
  if (R.mode === 'learn') {
    const x = R.notes[R.next];
    if (x && R.time >= x.t) { R.time = x.t; if (!R.waiting) { R.waiting = true; R.idle = 0; } R.idle += dt; if (R.idle > 8) { R.idle = 0; say1(`Toca el ${P.spokenName(x.n)}.`); } }
    else R.time += dt;
    if (R.auto && R.waiting) press(x.n), after(() => release(x.n), 60);
    if (!x && R.time > (R.notes.at(-1).t + R.notes.at(-1).d + .4)) finish();
  } else {
    R.time += dt;
    if (R.mode === 'listen') while (R.next < R.notes.length && R.notes[R.next].t <= R.time) {
      const x = R.notes[R.next++]; noteOn(x.n, .9); R.lit.set(x.n, now); x.done = true;
      after(() => noteOff(x.n), Math.max(120, x.d * 1000 / R.speed * .9));
    }
    if (R.mode === 'play') {
      if (R.auto) for (const x of R.notes) if (!x.hit && R.time >= x.t) press(x.n), after(() => release(x.n), 60);
      R.scorer.expire(R.time);
    }
    if (R.time > end) finish();
  }
  if (!run) return;
  draw(now);
  R.raf = frame(loop);
}

function draw(now) {
  const R = run, { g, kb } = R, { W, H, kh, kw, hit } = R.geo();
  sky(g, W, hit, '#120a35', '#2a1460');
  // carriles
  for (const k of kb.keys) if (!k.black) { g.fillStyle = k.x % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,0)'; g.fillRect(k.x * kw, 0, kw, hit); }
  const pps = hit / LEAD; // píxeles por segundo
  // notas que caen
  const nextX = R.mode === 'learn' ? R.notes[R.next] : null;
  for (const x of R.notes) {
    if (x.done && R.mode !== 'play') continue;
    if (R.mode === 'play' && (x.hit === 'perfect' || x.hit === 'good')) continue;
    const y1 = hit - (x.t - R.time) * pps, y0 = y1 - Math.max(18 * R.dpr, x.d * pps * .85);
    if (y1 < 0 || y0 > hit + 20) continue;
    const k = kb.keys.find(k => k.n === x.n), x0 = k.x * kw + 3, w = k.w * kw - 6;
    g.globalAlpha = x.hit === 'miss' ? .3 : 1;
    g.fillStyle = P.noteColor(x.n); rr(g, x0, y0, w, y1 - y0, Math.min(10 * R.dpr, w / 3)); g.fill();
    if (x === nextX) { g.lineWidth = 4 * R.dpr; g.strokeStyle = '#fff'; g.stroke(); }
    if (w > 26 * R.dpr && y1 - y0 > 22 * R.dpr) {
      g.fillStyle = '#1d2340'; g.font = `800 ${Math.min(w * .32, 18 * R.dpr)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillText(P.noteName(x.n), x0 + w / 2, y1 - 4 * R.dpr);
    }
    g.globalAlpha = 1;
  }
  // línea de golpeo
  g.fillStyle = '#ffd23f'; g.fillRect(0, hit - 3 * R.dpr, W, 4 * R.dpr);
  // teclado
  const glow = n => { const t = R.lit.get(n); return t && now - t < 260; };
  const want = nextX && R.waiting ? nextX.n : -1;
  for (const k of kb.keys) if (!k.black) {
    const x = k.x * kw, on = glow(k.n) || [...R.held.values()].includes(k.n), col = P.noteColor(k.n);
    g.fillStyle = on ? col : '#fbf7ee'; rr(g, x + 1.5, hit, kw - 3, kh - 2, 8 * R.dpr); g.fill();
    g.fillStyle = col; g.globalAlpha = on ? 1 : .85; rr(g, x + 6, H - kh * .3, kw - 12, kh * .22, 8 * R.dpr); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#1d2340'; g.font = `800 ${Math.min(kw * .3, 22 * R.dpr)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(P.noteName(k.n), x + kw / 2, H - kh * .19);
    if (k.n === want) { g.lineWidth = 6 * R.dpr; g.strokeStyle = (now / 300 | 0) % 2 && !reduced() ? '#ffd23f' : '#ff5c9a'; rr(g, x + 4, hit + 4, kw - 8, kh - 8, 8 * R.dpr); g.stroke(); }
  }
  for (const k of kb.keys) if (k.black) {
    const x = k.x * kw, on = glow(k.n) || [...R.held.values()].includes(k.n);
    g.fillStyle = on ? P.noteColor(k.n) : '#22263f'; rr(g, x, hit, k.w * kw, kh * .58, 6 * R.dpr); g.fill();
    if (k.n === want) { g.lineWidth = 5 * R.dpr; g.strokeStyle = '#ffd23f'; g.stroke(); }
  }
  // chispas
  const dt = 1 / 60;
  R.sparks = R.sparks.filter(s => (s.life -= dt) > 0);
  for (const s of R.sparks) { s.vy += 1400 * R.dpr * dt; s.x += s.vx * dt; s.y += s.vy * dt; g.globalAlpha = Math.max(0, s.life / .6); g.fillStyle = s.c; g.fillRect(s.x, s.y, 6 * R.dpr, 6 * R.dpr); }
  g.globalAlpha = 1;
  if (R.msg && now - R.msgT < 700) {
    g.font = `800 ${34 * R.dpr}px system-ui`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(R.msg, W / 2, hit * .3);
  }
  // marcador
  const L = S.main.querySelector('[data-l]'), Rr = S.main.querySelector('[data-r]');
  if (L) {
    const done = R.mode === 'play' ? R.scorer.hits : R.notes.filter(x => x.done).length;
    L.textContent = `🎵 ${done} de ${R.notes.length}`;
    Rr.textContent = R.mode === 'play' ? `⭐ ${R.scorer.points}` : R.mode === 'learn' ? 'Sin prisa' : 'Escuchando';
  }
}

function finish() {
  const R = run; if (!R || R.ended) return;
  R.ended = true;
  const s = R.song; read();
  const rec = data.songs[s.id] || {};
  let text, stars = 0;
  if (R.mode === 'listen') text = '¿Te ha gustado? Ahora pruébalo tú en el modo aprender.';
  else {
    stars = R.mode === 'play' ? Math.max(1, R.scorer.stars()) : 1;
    const first = !rec.learn && !rec.stars;
    if (R.mode === 'learn') rec.learn = true;
    else { rec.stars = Math.max(rec.stars || 0, stars); rec.best = Math.max(rec.best || 0, R.scorer.points); }
    data.songs[s.id] = rec; write();
    T().award('trueno', 'piano', s.id);
    text = R.mode === 'play'
      ? `¡Qué bien suena, Trueno! ${'★'.repeat(stars)} ${R.scorer.hits} de ${R.notes.length} notas.`
      : `¡Has tocado ${s.name} entera, Trueno!`;
    if (first) text += ' ¡Pegatina nueva para tu álbum!';
    celebrate(R.mode === 'play' ? '★'.repeat(stars) : '¡Bravo!');
  }
  stop();
  T().say(text.replace(/★/g, ''));
  S.main.innerHTML = `<div class="sheet" style="text-align:center;max-width:640px;margin:auto"><small>${s.name}</small><h2>${R.mode === 'listen' ? '¡Fin de la canción!' : '¡Canción completada!'}</h2><p>${text}</p>
    <div class="row"><button class="cta" data-a>${R.mode === 'play' ? 'Otra vez' : R.mode === 'learn' ? 'Ahora a tocar ▶' : 'Aprender ▶'}</button><button data-b>Canciones</button></div></div>`;
  S.main.querySelector('[data-a]').onclick = () => start(songIdx, R.mode === 'listen' ? 'learn' : 'play');
  S.main.querySelector('[data-b]').onclick = home;
  T().soundtrack.play('piano');
}

/* ---------------- tarjeta ---------------- */
function paintCard(g, w, h) {
  sky(g, w, h, '#1a0b45', '#4a1d8a');
  sparkles(g, w, h, 34, 5);
  const kb = P.keyboard(), kw = w / kb.whites, top = 150;
  // notas cayendo
  [[0, 40, 50], [2, 70, 40], [4, 20, 60], [7, 90, 36], [9, 50, 44], [5, 0, 40], [11, 100, 30]].forEach(([pc, y, hh], i) => {
    const n = 60 + pc, k = kb.keys.find(k => k.n === n);
    g.fillStyle = P.noteColor(n); rr(g, k.x * kw + 4, y, kw - 8, hh, 8); g.fill();
  });
  g.fillStyle = '#ffd23f'; g.fillRect(0, top - 4, w, 4);
  for (const k of kb.keys) if (!k.black) {
    g.fillStyle = '#fbf7ee'; rr(g, k.x * kw + 1, top, kw - 2, h - top + 10, 6); g.fill();
    g.fillStyle = P.noteColor(k.n); rr(g, k.x * kw + 5, h - 26, kw - 10, 16, 5); g.fill();
  }
  for (const k of kb.keys) if (k.black) { g.fillStyle = '#22263f'; rr(g, k.x * kw, top, k.w * kw, 52, 4); g.fill(); }
  // notas musicales
  g.fillStyle = '#fff';
  for (const [x, y, s] of [[380, 50, 1], [420, 90, .7], [60, 100, .8]]) {
    g.beginPath(); g.ellipse(x, y, 9 * s, 7 * s, -.4, 0, 7); g.fill(); g.fillRect(x + 7 * s, y - 30 * s, 3 * s, 30 * s);
    g.beginPath(); g.moveTo(x + 10 * s, y - 30 * s); g.quadraticCurveTo(x + 24 * s, y - 22 * s, x + 18 * s, y - 10 * s); g.lineWidth = 3 * s; g.strokeStyle = '#fff'; g.stroke();
  }
  star(g, 300, 40, 14);
}

function launch() {
  if (!S) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    S = screen({ id: 'piano', title: 'Piano', accent: '#38b6ff', bg: 'radial-gradient(circle at 70% 0,#3b1a7a,#0d0828 70%)', onExit: () => stop(), pause: {
      onPause() { for (const n of [...voices.keys()]) noteOff(n, true); if (run) run.held.clear(); },
      onResume: () => !run, // mientras suena una canción, la música de fondo sigue callada
    } });
    addEventListener('keydown', e => {
      if (!run || e.repeat) return;
      const map = 'asdfghjklñ'.indexOf(e.key.toLowerCase());
      if (map >= 0) { const n = P.keyboard().keys.filter(k => !k.black)[map]?.n; if (n) press(n), after(() => noteOff(n), 200); }
    });
  }
  S.show(); home();
  T().say('¡Bienvenido al piano mágico, Trueno! Elige una canción.');
}

registerWorld({ id: 'piano', order: 2, kid: 'trueno', name: 'Piano mágico', hint: '6 canciones · Escuchar, aprender y tocar', paint: paintCard, launch });

if (testing()) {
  window.TYO.test = window.TYO.test || {};
  window.TYO.test.piano = {
    start: (i, mode) => { songIdx = i; start(i, mode); },
    auto: (speed = 6) => { if (run) { run.auto = true; run.speed = speed; } },
    press, state: () => run && { mode: run.mode, time: run.time, next: run.next, waiting: run.waiting, ended: run.ended },
    data: () => (read(), data),
  };
}
