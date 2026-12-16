// Álbum de pegatinas (los dos niños): botón "Mi álbum" en la pantalla de
// mundos, páginas por mundo, contador X de Y, página final con todas,
// animación de pegatina nueva y sorpresa diaria por jugar.
import { T, testing, screen, load, save } from './nucleo.js';
import * as A from './album-datos.js';
import { drawSticker } from './album-pegatinas.js';

const read = () => A.migrate(load(A.STORE_KEY, null));
const write = d => save(A.STORE_KEY, d);

const CSS = `
#albumBtn{display:inline-flex;align-items:center;gap:10px;margin:0 auto 14px;background:#fff;color:#1d2340;border-radius:30px;padding:10px 22px 10px 12px;font-size:clamp(18px,2.6vw,24px);box-shadow:0 6px 0 rgba(0,0,0,.2);min-height:60px}
#albumBtn canvas{position:static;width:44px;height:44px}
#albumBtn:active{transform:translateY(4px)}
#album .bar{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
#album .meter{flex:1;min-width:160px;height:16px;border-radius:9px;background:#ffffff22;overflow:hidden}
#album .meter i{display:block;height:100%;background:linear-gradient(90deg,#ffd23f,#ff5c9a)}
#album .count{font-size:clamp(20px,3.4vmin,30px);font-weight:800;color:#ffd23f}
#album .nav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 0}
#album .nav button{min-width:64px;min-height:64px;font-size:28px;border-radius:50%}
#album .nav h2{text-align:center;flex:1}
#album .page{background:linear-gradient(#fffaf0,#fdf0dc);border-radius:22px;padding:clamp(10px,2.5vmin,24px);box-shadow:inset 0 0 0 6px #f3dfbd,0 12px 30px #0006;min-height:42vh}
#album .slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(110px,17vmin,170px),1fr));gap:clamp(8px,2vmin,18px)}
#album .slot{background:none;border:0;box-shadow:none;padding:4px;display:flex;flex-direction:column;align-items:center;gap:4px;color:#5a4630;min-height:0}
#album .slot canvas{width:100%;aspect-ratio:1;height:auto}
#album .slot span{font-size:clamp(12px,1.9vmin,16px);font-weight:800;text-align:center;line-height:1.15}
#album .slot.no span{opacity:.5}
#album .all{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(92px,13vmin,130px),1fr));gap:8px}
#album .all canvas{width:100%;aspect-ratio:1;height:auto}
#album .dots{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:10px}
#album .dots i{width:14px;height:14px;border-radius:50%;background:#ffffff40}
#album .dots i.on{background:#ffd23f}
.stk-card,.stk-toast{display:flex;align-items:center;gap:12px;background:#fff;color:#1d2340;border-radius:22px;padding:8px 18px 8px 10px;box-shadow:0 6px 0 rgba(0,0,0,.2);text-align:left;animation:stkIn .7s cubic-bezier(.2,1.4,.4,1) both}
.stk-card{margin:12px auto 4px;width:max-content;max-width:100%}
.stk-toast{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));z-index:200;pointer-events:none;max-width:min(420px,calc(100vw - 28px))}
.stk-card canvas,.stk-toast canvas{position:static;flex:none;width:84px;height:84px}
.stk-toast canvas{width:120px;height:120px}
.stk-card span,.stk-toast span{display:flex;flex-direction:column;gap:2px}
.stk-card small,.stk-toast small{color:#e11d74!important;letter-spacing:0!important;font-size:clamp(14px,2.2vmin,18px);font-weight:800}
.stk-card b,.stk-toast b{font-size:clamp(17px,2.8vmin,24px);color:#1d2340!important;background:none!important}
@keyframes stkIn{0%{transform:scale(.4) rotate(-12deg);opacity:0}60%{opacity:1}100%{transform:none}}
.stk-big{position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:#0009}
.stk-big canvas{position:static;width:min(70vmin,420px);height:min(70vmin,420px);animation:stkWob 1s ease}
@keyframes stkWob{0%{transform:scale(.6) rotate(-10deg)}50%{transform:scale(1.08) rotate(6deg)}100%{transform:none}}
@media (prefers-reduced-motion:reduce){.stk-card,.stk-toast,.stk-big canvas{animation:none}}
`;
let styled = false;
function style() { if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); } }

function paint(cv, st, size, opts) {
  const d = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = Math.round(size * d);
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  drawSticker(g, st, size / 2, size / 2, size * .86, opts);
}

/* ---------- habla cuando la voz esté libre (no corta las felicitaciones del mundo) ---------- */
function sayWhenFree(text, maxWait = 9000) {
  const t0 = Date.now();
  const tick = () => {
    let busy = false; try { busy = speechSynthesis.speaking; } catch { /* sin voz */ }
    if (!busy || Date.now() - t0 > maxWait) T().say(text); else setTimeout(tick, 400);
  };
  setTimeout(tick, 700);
}

/* ---------- pegatina nueva ----------
   Nunca tapa un panel ni un juego: si hay un panel de victoria a la vista, la
   pegatina entra en él como una tarjeta más; si no, espera en cola hasta que
   se vuelva a la pantalla de mundos y allí sale en una esquina, sin tapar títulos. */
const shown = el => !!el && el.getClientRects().length > 0;
const $ = s => document.querySelector(s);
// paneles de victoria, de los mundos de siempre y de los nuevos
function victoryPanel() {
  const redo = $('#lab #redo');
  const list = [$('#scrDone .box'), $('#brief article'), redo && redo.closest('.sheet'), $('#veilT #txtT'),
    ...document.querySelectorAll('.tyo:not(.hide) main .sheet')];
  return list.find(shown) || null;
}
// tranquilo: pantalla de mundos o de inicio, sin ningún juego, panel ni pausa encima
const BUSY = ['.tyo:not(.hide)', '#arena', '#tem', '#lab', '#scrDone', '#scrPause', '#okrtSplash', '.stk-big'];
const calm = () => (shown($('#scrLevels')) || shown($('#scrTitle'))) && !BUSY.some(s => [...document.querySelectorAll(s)].some(shown));

function card(cls, st, label, size) {
  style();
  const box = document.createElement('div'); box.className = cls;
  box.setAttribute('role', 'status');
  box.innerHTML = '<canvas></canvas><span><small></small><b></b></span>';
  box.querySelector('small').textContent = label;
  box.querySelector('b').textContent = st.name;
  paint(box.querySelector('canvas'), st, size);
  return box;
}
function chime() {
  try { [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => T().tone(f, .18, 'triangle', .07), i * 90)); } catch { /* sin audio */ }
}
// dentro del panel: se queda mientras el panel esté a la vista
function intoPanel(host, st, label) {
  host.querySelectorAll('.stk-card').forEach(e => e.remove());
  const c = card('stk-card', st, label, 84);
  // antes de los botones del panel, para que se vea sin tapar nada
  const row = [...host.children].find(e => e.matches('button,.row,.line') || e.querySelector('button'));
  if (row) host.insertBefore(c, row); else host.appendChild(c);
  chime();
  const watch = setInterval(() => { if (!c.isConnected || !shown(host)) { clearInterval(watch); c.remove(); } }, 500);
}
const queue = [];
let showing = false, waitTimer = 0;
function pump() {
  clearTimeout(waitTimer);
  if (showing || !queue.length) return;
  if (!calm()) { waitTimer = setTimeout(pump, 500); return; }
  const { st, label, speech } = queue.shift();
  showing = true;
  const c = card('stk-toast', st, label, 120);
  document.body.appendChild(c);
  chime();
  if (speech) sayWhenFree(speech, 6000);
  setTimeout(() => { c.remove(); showing = false; setTimeout(pump, 300); }, 3200);
}
// el panel de victoria suele salir justo después de dar la pegatina: se espera un poco
function deliver(st, label, speech) {
  const t0 = Date.now();
  const look = () => {
    const host = victoryPanel();
    if (host) { intoPanel(host, st, label); if (speech) sayWhenFree(speech); return; }
    if (Date.now() - t0 < 2500 && !calm()) { setTimeout(look, 150); return; }
    queue.push({ st, label, speech }); pump();
  };
  setTimeout(look, 60);
}

/* ---------- API para el juego y los mundos ---------- */
function award(kid, page, key) {
  if (kid !== 'thiago' && kid !== 'olivia') return false;
  const r = A.award(read(), kid, page, key);
  if (!r.isNew) return false;
  write(r.data);
  deliver(r.sticker, '¡Pegatina nueva!', `¡Pegatina nueva para tu álbum: ${r.sticker.name}!`);
  refreshButton(kid);
  return true;
}
function daily(kid, day = A.today()) {
  const r = A.daily(read(), kid, day);
  write(r.data);
  if (r.isNew) {
    queue.push({ st: r.sticker, label: 'Sorpresa del día por jugar', speech: `¡Sorpresa! Hoy te regalo una pegatina: ${r.sticker.name}. Búscala en tu álbum.` });
    pump();
    refreshButton(kid);
  }
  return r.isNew ? r.sticker : null;
}

/* ---------- botón en la pantalla de mundos ---------- */
function refreshButton(kid) {
  const b = document.getElementById('albumBtn'); if (!b) return;
  const c = A.counts(read(), kid);
  b.querySelector('span').textContent = `Mi álbum · ${c.have} de ${c.total}`;
}
function levelsHook(kid) {
  style();
  let b = document.getElementById('albumBtn');
  if (!b) {
    b = document.createElement('button'); b.id = 'albumBtn';
    b.innerHTML = '<canvas width="88" height="88"></canvas><span></span>';
    const list = document.getElementById('lvList');
    list.parentNode.insertBefore(b, list);
    b.onclick = () => { T().sfx.star(); open(T().kid); };
  }
  const g = b.querySelector('canvas').getContext('2d'); g.clearRect(0, 0, 88, 88);
  drawSticker(g, { shape: 'star', bg: ['#ffe27a', '#ff8a1f'], motif: kid === 'olivia' ? 'heart' : 'star' }, 44, 44, 80);
  refreshButton(kid);
  setTimeout(() => daily(kid), 900);
}

/* ---------- pantalla del álbum ---------- */
let S, page = 0;
function open(kid) {
  style();
  if (!S) S = screen({ id: 'album', title: 'Mi álbum', accent: '#ffd23f', bg: 'radial-gradient(circle at 50% 0,#6b3fa0,#1c0f3a 75%)' });
  T().enter();
  T().soundtrack.play(6);
  S.title('Álbum de ' + (kid === 'olivia' ? 'Olivia' : 'Thiago'));
  S.show();
  page = 0;
  render(kid);
  const c = A.counts(read(), kid);
  T().say(`Tu álbum, ${kid === 'olivia' ? 'Olivia' : 'Thiago'}. Tienes ${c.have} de ${c.total} pegatinas.`);
}

function render(kid) {
  const d = read(), have = d.kids[kid].have, cat = A.CATALOG[kid], c = A.counts(d, kid);
  const last = cat.length; // la última página es "todas"
  page = Math.max(0, Math.min(last, page));
  const pct = Math.round(c.have / c.total * 100);
  const head = `<div class="bar"><span class="count">${c.have} de ${c.total}</span><span class="meter"><i style="width:${pct}%"></i></span></div>`;
  let body;
  if (page < last) {
    const p = cat[page], pc = c.pages[page];
    body = `<div class="nav"><button data-prev aria-label="Página anterior">◀</button><h2>${p.name}<br><small style="margin:0">${pc.have} de ${pc.total}</small></h2><button data-next aria-label="Página siguiente">▶</button></div>
      <div class="page"><div class="slots">${p.stickers.map((st, i) => { const own = have[A.fullKey(p.id, st.key)]; return `<button class="slot ${own ? '' : 'no'}" data-i="${i}" aria-label="${own ? st.name : 'Pegatina por conseguir'}"><canvas></canvas><span>${own ? st.name : '?'}</span></button>`; }).join('')}</div></div>`;
  } else {
    const mine = A.allStickers(kid).filter(st => have[st.id]);
    body = `<div class="nav"><button data-prev aria-label="Página anterior">◀</button><h2>¡Todas mis pegatinas!<br><small style="margin:0">${c.have} de ${c.total}</small></h2><button data-next disabled aria-label="Última página">▶</button></div>
      <div class="page">${mine.length ? `<div class="all">${mine.map((_, i) => `<canvas data-a="${i}"></canvas>`).join('')}</div>` : '<p style="color:#5a4630;text-align:center">Juega en los mundos para ganar tus primeras pegatinas.</p>'}</div>`;
    S.main.innerHTML = head + body + dots(last);
    S.main.querySelectorAll('[data-a]').forEach((cv, i) => paint(cv, mine[i], 130, { rot: ((i * 37) % 21 - 10) / 60 }));
    wire(kid, last);
    if (c.have === c.total) T().say('¡Has completado el álbum entero! ¡Eres increíble!');
    return;
  }
  S.main.innerHTML = head + body + dots(last);
  const p = cat[page];
  S.main.querySelectorAll('.slot').forEach(b => {
    const st = p.stickers[+b.dataset.i], own = have[A.fullKey(p.id, st.key)];
    paint(b.querySelector('canvas'), st, 170, { locked: !own });
    b.onclick = () => {
      if (!own) { T().say('Esta pegatina todavía es un secreto. ¡Sigue jugando para conseguirla!'); return; }
      big(st);
    };
  });
  wire(kid, last);
}
const dots = last => `<div class="dots">${Array.from({ length: last + 1 }, (_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('')}</div>`;
function wire(kid, last) {
  const prev = S.main.querySelector('[data-prev]'), next = S.main.querySelector('[data-next]');
  prev.disabled = page === 0;
  prev.onclick = () => { page--; T().tone(600, .06, 'triangle', .05); render(kid); };
  next.onclick = () => { if (page < last) { page++; T().tone(700, .06, 'triangle', .05); render(kid); } };
  if (page < last) T().say(A.CATALOG[kid][page].name);
}
function big(st) {
  const box = document.createElement('div'); box.className = 'stk-big'; box.innerHTML = '<canvas></canvas>';
  paint(box.querySelector('canvas'), st, 420);
  document.body.appendChild(box);
  T().say(st.name); T().sfx.star();
  box.onclick = () => box.remove();
}

/* ---------- alta ---------- */
const B = T();
if (B) {
  B.album = { award, daily, open, data: read };
  B.levelsHooks.push(levelsHook);
  if (testing()) {
    B.test = B.test || {};
    B.test.album = { open, page: n => { page = n; render(T().kid); }, data: read, daily, award, counts: kid => A.counts(read(), kid) };
  }
}
