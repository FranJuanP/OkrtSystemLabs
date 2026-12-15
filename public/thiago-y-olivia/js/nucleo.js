// Núcleo compartido de los mundos nuevos: registro, pantalla a pantalla completa,
// guardado seguro, celebraciones y utilidades de dibujo para las tarjetas.
// Todo lo del juego original se usa a través del puente window.TYO.

export const T = () => window.TYO;
export const reduced = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/* ---------- guardado (siempre con try/catch, como el resto del juego) ---------- */
export function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin espacio o modo privado */ }
}

/* ---------- registro de mundos ---------- */
export function registerWorld(w) {
  const B = T();
  if (!B) return;
  const i = B.worlds.findIndex(x => x.id === w.id);
  if (i >= 0) B.worlds[i] = w; else B.worlds.push(w);
  B.worlds.sort((a, b) => (a.order ?? 99) - (b.order ?? 99)); // orden fijo aunque los módulos carguen en otro orden
}

/* ---------- estilos de las pantallas nuevas (mismo aire que #isles) ---------- */
const CSS = `
.tyo{position:fixed;inset:0;z-index:60;color:#fff;background:#081632;display:flex;flex-direction:column;overflow:auto;touch-action:pan-y;
 padding:max(10px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));
 font-family:'Fredoka','Trebuchet MS',system-ui,sans-serif;--mint:#72f9d1;--acc:#72f9d1}
.tyo *{box-sizing:border-box}
.tyo canvas{position:static;inset:auto;display:block}
.tyo button{background:#263763;color:#fff;padding:11px 16px;border:1px solid #6b81b86b;border-radius:16px;font-weight:800;font-size:clamp(15px,2.2vmin,21px);box-shadow:0 3px #090f29;min-height:48px;touch-action:manipulation}
.tyo button:active{transform:translateY(2px);filter:brightness(1.2)}
.tyo button.cta{background:var(--acc);color:#082c3c}
.tyo button[disabled]{opacity:.45}
.tyo>header{display:flex;align-items:center;justify-content:space-between;gap:6px;max-width:1180px;width:100%;margin:0 auto 8px;flex:none}
.tyo>header b{font-size:clamp(13px,2.2vmin,20px);letter-spacing:1px;text-align:center;text-transform:uppercase}
.tyo>main{margin:auto;width:min(100%,1120px);padding:6px 0;flex:1;display:flex;flex-direction:column;justify-content:center}
.tyo .sheet{background:#0b1536f2;border:1px solid #7790db69;padding:clamp(12px,3vmin,28px);box-shadow:0 14px 36px #05082766;border-radius:24px}
.tyo h2{font-size:clamp(24px,5vmin,48px);line-height:1.08;margin:0 0 6px}
.tyo p{color:#d5e0ff;font-size:clamp(15px,2.5vmin,21px);line-height:1.4;margin:8px 0}
.tyo small{display:block;color:var(--acc);letter-spacing:1.5px;font-weight:800;margin:2px 0 10px;text-transform:uppercase}
.tyo .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:12px;margin-top:12px}
.tyo .grid button{text-align:left;min-height:120px;padding:14px;background:linear-gradient(145deg,#293b72,#0b1638);border-top:4px solid var(--tone,var(--acc));display:flex;flex-direction:column;gap:4px;justify-content:flex-start}
.tyo .grid button strong{font-size:clamp(18px,3vmin,26px)}
.tyo .grid button span{font-weight:600;color:#c8d4f5;font-size:clamp(13px,2vmin,17px)}
.tyo .grid button em{font-style:normal;color:var(--tone,var(--acc));margin-top:auto}
.tyo .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:center}
.tyo .duo{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px;align-items:center}
@media (max-aspect-ratio:4/5){.tyo .duo{grid-template-columns:1fr}}
.tyo .say{color:#ffe89a;min-height:2.6em}
.tyo-cele{position:fixed;inset:0;z-index:95;display:grid;place-items:center;pointer-events:none}
.tyo-cele canvas{position:absolute;inset:0;width:100%;height:100%}
.tyo-cele div{position:relative;background:#fff;color:#1d2340;border-radius:30px;padding:18px 30px;font-size:clamp(26px,6vmin,54px);font-weight:800;box-shadow:0 10px 0 rgba(0,0,0,.2);animation:pop .45s}
@media (prefers-reduced-motion:reduce){.tyo *{animation:none!important;transition:none!important}}
`;
let styled = false;
function style() {
  if (styled) return; styled = true;
  const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
}

/* ---------- pantalla a pantalla completa ----------
   screen({id,title,accent,bg,onExit,extra}) -> {root, main, head, show, hide, title(text)} */
export function screen({ id, title, accent = '#72f9d1', bg, onExit, extra }) {
  style();
  let root = document.getElementById(id);
  if (!root) {
    root = document.createElement('section');
    root.id = id; root.className = 'tyo hide';
    root.innerHTML = '<header><button data-exit>‹ Mundos</button><b></b><span data-extra></span></header><main></main>';
    document.body.appendChild(root);
  }
  root.style.setProperty('--acc', accent);
  if (bg) root.style.background = bg;
  const main = root.querySelector('main'), head = root.querySelector('header b'), slot = root.querySelector('[data-extra]');
  head.textContent = title;
  const api = {
    root, main,
    show() { root.classList.remove('hide'); root.scrollTop = 0; },
    hide() { root.classList.add('hide'); },
    title(t) { head.textContent = t; },
    extra(label, fn) {
      slot.innerHTML = '';
      if (!label) return;
      const b = document.createElement('button'); b.textContent = label; b.onclick = fn; slot.appendChild(b);
    },
    exit() { try { onExit && onExit(); } catch { /* nada */ } root.classList.add('hide'); T().quiet(); T().showLevels(); },
  };
  root.querySelector('[data-exit]').onclick = () => api.exit();
  if (extra) api.extra(extra[0], extra[1]);
  return api;
}

export function html(el, s) { el.innerHTML = s; return el; }
export const $ = (root, sel) => root.querySelector(sel);
export const $$ = (root, sel) => [...root.querySelectorAll(sel)];

/* ---------- celebración: confeti + mensaje (respeta reduced motion) ---------- */
export function celebrate(text, ms = 2200) {
  style();
  document.querySelectorAll('.tyo-cele').forEach(e => e.remove());
  const box = document.createElement('div'); box.className = 'tyo-cele';
  box.innerHTML = '<canvas></canvas><div></div>';
  box.querySelector('div').textContent = text;
  document.body.appendChild(box);
  try { T().sfx.win(); } catch { /* sin audio */ }
  const cv = box.querySelector('canvas'), g = cv.getContext('2d');
  const W = cv.width = innerWidth, H = cv.height = innerHeight;
  const cols = ['#ffd23f', '#ff5c9a', '#72f9d1', '#7cc4ff', '#ff8a3d', '#b78cff'];
  const bits = reduced() ? [] : Array.from({ length: 90 }, () => ({
    x: W / 2, y: H * .45, vx: (Math.random() - .5) * 900, vy: -Math.random() * 800 - 200,
    r: Math.random() * 6, s: 6 + Math.random() * 8, c: cols[Math.random() * cols.length | 0], w: Math.random() * 10 }));
  let last = performance.now(), t0 = last;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H);
    for (const b of bits) {
      b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.w * dt;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore();
    }
    if (now - t0 < ms && box.isConnected) requestAnimationFrame(frame); else box.remove();
  }
  requestAnimationFrame(frame);
  return new Promise(r => setTimeout(r, ms));
}

/* ---------- temporizador de inactividad (para repetir la consigna) ---------- */
export function idle(fn, ms = 8000) {
  let t = 0, on = true;
  const arm = () => { clearTimeout(t); if (on) t = setTimeout(() => { if (on) { fn(); arm(); } }, ms); };
  arm();
  return { poke: arm, stop() { on = false; clearTimeout(t); } };
}

/* ---------- utilidades de dibujo para tarjetas (canvas 480x240) ---------- */
export function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function sky(g, w, h, a, b) {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
export function sparkles(g, w, h, n, seed = 7, color = '#fff') {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h * .7, k = 1 + r() * 2.5;
    g.globalAlpha = .4 + r() * .6;
    g.beginPath(); g.moveTo(x, y - k * 2); g.lineTo(x + k * .6, y - k * .6); g.lineTo(x + k * 2, y); g.lineTo(x + k * .6, y + k * .6);
    g.lineTo(x, y + k * 2); g.lineTo(x - k * .6, y + k * .6); g.lineTo(x - k * 2, y); g.lineTo(x - k * .6, y - k * .6); g.fill();
  }
  g.globalAlpha = 1;
}
export function star(g, x, y, r, color = '#ffd23f', stroke = '#b8860b') {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .45 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath(); g.fillStyle = color; g.fill();
  if (stroke) { g.lineWidth = Math.max(1, r / 8); g.strokeStyle = stroke; g.stroke(); }
}
export function shadowText(g, text, x, y, size, color = '#fff') {
  g.font = `800 ${size}px Fredoka, 'Trebuchet MS', system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillText(text, x, y + size * .08);
  g.fillStyle = color; g.fillText(text, x, y);
}

/* ---------- espera ---------- */
export const wait = ms => new Promise(r => setTimeout(r, ms));
