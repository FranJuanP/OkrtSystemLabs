// Dibujos de "La cocina de la Abu", todos en canvas: la cocina (azulejos,
// ventana, horno, fregadero y mesa), el bol, la harina, los huevos, las
// magdalenas, la vajilla con sus siluetas, la esponja y los escurridores.

const OUT = '#5a4034';
const INK = '#3a2f45';

const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), rot, 0, Math.PI * 2); };
function fillStroke(g, fill, stroke = OUT, lw = 3) { g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } }
function rrect(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/* número pseudoaleatorio estable (para fideos y flores que no bailen) */
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------------- la cocina ---------------- */
/** Pared con azulejos, ventana con cortinas y la encimera de madera en `top`. */
export function kitchen(g, W, H, top, o = {}) {
  const wall = g.createLinearGradient(0, 0, 0, top);
  wall.addColorStop(0, '#ffeacc'); wall.addColorStop(1, '#ffdcb5');
  g.fillStyle = wall; g.fillRect(0, 0, W, top);
  // azulejos blancos y azul claro, a cuadros
  const th = Math.min(H * .26, top * .42), ts = Math.max(18, th / 4), y0 = top - th;
  for (let r = 0; r * ts < th; r++) for (let c = 0; c * ts < W; c++) {
    g.fillStyle = (r + c) % 2 ? '#d5ecf7' : '#fffaf2'; g.fillRect(c * ts, y0 + r * ts, ts, ts);
  }
  g.strokeStyle = 'rgba(120,150,170,.35)'; g.lineWidth = 1.5;
  for (let y = y0; y <= top; y += ts) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let x = 0; x <= W; x += ts) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, top); g.stroke(); }
  // ventana con cielo, sol, cortinas y una maceta
  if (o.window !== false) {
    const ww = Math.min(W * .24, 260), wh = Math.min(y0 - H * .08, ww * .8), wx = o.wx ?? W * .5 - ww / 2, wy = Math.max(10, y0 - wh - H * .05);
    if (wh > 40) {
      const sk = g.createLinearGradient(0, wy, 0, wy + wh); sk.addColorStop(0, '#8fd6ff'); sk.addColorStop(1, '#dff5ff');
      rrect(g, wx, wy, ww, wh, 8); g.fillStyle = sk; g.fill();
      ell(g, wx + ww * .72, wy + wh * .32, wh * .13, wh * .13); g.fillStyle = '#ffd84a'; g.fill();
      ell(g, wx + ww * .3, wy + wh * .3, ww * .12, wh * .08); g.fillStyle = '#fff'; g.fill();
      g.fillStyle = '#7fd36b'; g.beginPath(); g.ellipse(wx + ww * .5, wy + wh, ww * .6, wh * .28, 0, Math.PI, 0); g.fill();
      g.lineWidth = Math.max(5, ww * .035); g.strokeStyle = '#fff'; rrect(g, wx, wy, ww, wh, 8); g.stroke();
      g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh / 2); g.lineTo(wx + ww, wy + wh / 2); g.stroke();
      // cortinas rosas con lunares
      for (const d of [-1, 1]) {
        const cx = d < 0 ? wx - ww * .06 : wx + ww * 1.06;
        g.beginPath(); g.moveTo(cx - d * ww * .02, wy - 8); g.lineTo(cx + d * ww * .2, wy - 8);
        g.quadraticCurveTo(cx + d * ww * .02, wy + wh * .5, cx + d * ww * .14, wy + wh + 6); g.lineTo(cx - d * ww * .04, wy + wh + 6); g.closePath();
        fillStroke(g, '#ff9cc6', '#d1608f', 2.5);
        g.fillStyle = '#fff';
        for (let k = 0; k < 4; k++) { ell(g, cx + d * ww * (.03 + (k % 2) * .07), wy + wh * (.12 + k * .24), 3, 3); g.fill(); }
      }
      g.fillStyle = '#c96f3b'; g.fillRect(wx - 10, wy - 12, ww + 20, 7);
      // maceta con flores en el alféizar
      const px = wx + ww * .2, py = wy + wh;
      g.fillStyle = '#d9773a'; g.beginPath(); g.moveTo(px - 13, py - 16); g.lineTo(px + 13, py - 16); g.lineTo(px + 9, py); g.lineTo(px - 9, py); g.closePath(); g.fill();
      for (const [dx, col] of [[-7, '#ff6fb5'], [0, '#ffd21f'], [7, '#ff3b4e']]) { g.strokeStyle = '#2fa24a'; g.lineWidth = 2; g.beginPath(); g.moveTo(px + dx * .5, py - 16); g.lineTo(px + dx, py - 30); g.stroke(); ell(g, px + dx, py - 31, 4.5, 4.5); g.fillStyle = col; g.fill(); }
    }
  }
  // si sobra pared por arriba (en vertical): banderín, reloj y una balda con tarros
  const free = o.window === false ? y0 - 20 : Math.max(10, y0 - Math.min(y0 - H * .08, Math.min(W * .24, 260) * .8) - H * .05) - 20;
  if (o.decor !== false && free > 170) wallDecor(g, W, free);
  if (o.behind) o.behind();
  // encimera de madera y muebles
  g.fillStyle = '#f0b878'; g.fillRect(0, top, W, H - top);
  const dh = H - top - 18;
  if (dh > 30) {
    const dw = Math.max(90, Math.min(170, W / 6));
    for (let x = 10; x + dw - 10 < W; x += dw) {
      rrect(g, x, top + 18, dw - 14, dh - 8, 8); g.fillStyle = '#f6c690'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#c98a4d'; g.stroke();
      ell(g, x + dw / 2 - 7, top + 34, 5, 5); g.fillStyle = '#c98a4d'; g.fill();
    }
  }
  g.fillStyle = '#c98a4d'; g.fillRect(0, top, W, 16);
  g.fillStyle = '#e3a463'; g.fillRect(0, top, W, 6);
}

function wallDecor(g, W, free) {
  // banderín de colores
  const cols = ['#ff6fb5', '#ffd21f', '#4fb3ff', '#2fc45a', '#ff8a1f'];
  g.strokeStyle = '#c98a4d'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(W / 2, 40, W, 14); g.stroke();
  for (let k = 0; k < 11; k++) { const u = (k + .5) / 11, x = u * W, y = 14 + 26 * 4 * u * (1 - u) * .5 + 2; g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y); g.lineTo(x, y + 26); g.closePath(); g.fillStyle = cols[k % cols.length]; g.fill(); }
  // reloj de pared (las diez y diez)
  const cr = Math.min(52, free * .16), cx = W * .78, cy = Math.max(60 + cr, free * .3);
  ell(g, cx, cy, cr, cr); fillStroke(g, '#fff', '#c96f3b', 6);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; ell(g, cx + Math.cos(a) * cr * .78, cy + Math.sin(a) * cr * .78, 2.2, 2.2); g.fillStyle = OUT; g.fill(); }
  g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = 4;
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - cr * .42, cy - cr * .26); g.moveTo(cx, cy); g.lineTo(cx + cr * .52, cy - cr * .34); g.stroke();
  // balda con tarros de colores y una planta
  const sy = Math.min(free - 10, cy + cr + free * .3), sx0 = W * .1, sx1 = W * .62;
  g.fillStyle = '#c98a4d'; g.fillRect(sx0, sy, sx1 - sx0, 12); g.fillStyle = '#e3a463'; g.fillRect(sx0, sy, sx1 - sx0, 4);
  const jw = Math.min(58, (sx1 - sx0) / 6);
  [['#ff6fb5', '#fff3d6'], ['#ffd21f', '#f6e0b8'], ['#4fb3ff', '#ffe7f0'], ['#2fc45a', '#fdf6e3']].forEach(([lid, fill], k) => {
    const x = sx0 + jw * .9 + k * jw * 1.3, h = jw * (1.1 + (k % 2) * .3);
    rrect(g, x - jw * .42, sy - h, jw * .84, h, jw * .18); fillStroke(g, 'rgba(220,240,255,.85)', OUT, 2.5);
    rrect(g, x - jw * .36, sy - h * .7, jw * .72, h * .66, jw * .12); g.fillStyle = fill; g.fill();
    rrect(g, x - jw * .46, sy - h - jw * .2, jw * .92, jw * .24, jw * .08); fillStroke(g, lid, OUT, 2);
  });
  const px = sx1 - jw * .7;
  g.fillStyle = '#d9773a'; g.beginPath(); g.moveTo(px - jw * .35, sy - jw * .55); g.lineTo(px + jw * .35, sy - jw * .55); g.lineTo(px + jw * .25, sy); g.lineTo(px - jw * .25, sy); g.closePath(); g.fill();
  for (const a of [-1, -.4, .3, .9]) { ell(g, px + Math.sin(a) * jw * .4, sy - jw * .85 + Math.abs(a) * jw * .15, jw * .14, jw * .32, a * .6); g.fillStyle = '#2fa24a'; g.fill(); }
}

/** Horno: open 0..1 (puerta bajada), hot enciende la luz de dentro, tray dibuja lo que hay dentro. */
export function oven(g, x, y, w, h, o = {}) {
  const open = o.open || 0, hot = o.hot || 0;
  rrect(g, x, y, w, h, 12); fillStroke(g, '#eef0f5');
  rrect(g, x + 6, y + 6, w - 12, h * .16, 6); g.fillStyle = '#d7dbe4'; g.fill();
  for (let k = 0; k < 3; k++) { ell(g, x + w * (.22 + k * .2), y + 6 + h * .08, h * .045, h * .045); fillStroke(g, '#fff', '#8a90a0', 2); }
  // luz: verde con el horno apagado, roja encendido
  ell(g, x + w * .86, y + 6 + h * .08, h * .035, h * .035); g.fillStyle = hot ? '#ff3b4e' : '#9be08a'; g.fill();
  const ix = x + w * .08, iy = y + h * .26, iw = w * .84, ih = h * .66;
  // el hueco de dentro
  rrect(g, ix, iy, iw, ih, 8); g.fillStyle = hot ? '#5a2a12' : '#3a3440'; g.fill();
  if (hot) { const gl = g.createRadialGradient(ix + iw / 2, iy + ih * .6, 4, ix + iw / 2, iy + ih * .6, iw * .6); gl.addColorStop(0, `rgba(255,170,60,${.85 * hot})`); gl.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gl; g.fillRect(ix, iy, iw, ih); }
  g.strokeStyle = '#9aa0ad'; g.lineWidth = 2; g.beginPath(); g.moveTo(ix + 6, iy + ih * .62); g.lineTo(ix + iw - 6, iy + ih * .62); g.stroke();
  if (o.tray) o.tray(ix + iw / 2, iy + ih * .62, iw * .8);
  // puerta: baja girando hacia quien mira
  const dh = ih * (1 - open * .92);
  const dy = iy + ih - dh;
  if (open < .98) {
    g.save();
    rrect(g, ix - 4, open ? iy + ih : dy, iw + 8, open ? Math.max(6, ih * open * .35) : dh, 8);
    if (open) { g.fillStyle = '#e2e6ee'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = OUT; g.stroke(); }
    else {
      g.fillStyle = 'rgba(40,40,60,.55)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#e2e6ee'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(ix + iw * .1, dy + 6); g.lineTo(ix + iw * .3, dy + 6); g.lineTo(ix + iw * .14, dy + dh - 6); g.lineTo(ix + iw * .02, dy + dh - 6); g.closePath(); g.fill();
    }
    g.restore();
  } else { rrect(g, ix - 4, iy + ih, iw + 8, ih * .32, 8); g.fillStyle = '#e2e6ee'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = OUT; g.stroke(); }
  // asa
  const hy = open ? iy + ih + Math.max(6, ih * open * .35) * .6 : dy - 8;
  g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = '#8a90a0'; g.beginPath(); g.moveTo(ix + iw * .2, hy); g.lineTo(ix + iw * .8, hy); g.stroke();
}

/** Reloj del horno: left 1..0 (lo que queda), como un quesito que se va vaciando. */
export function timer(g, x, y, r, left) {
  ell(g, x, y + 4, r, r); g.fillStyle = 'rgba(0,0,0,.15)'; g.fill();
  ell(g, x, y, r, r); fillStroke(g, '#fff', OUT, 4);
  if (left > 0) { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * .82, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); g.closePath(); g.fillStyle = '#ff8a1f'; g.fill(); }
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(x + Math.cos(a) * r * .86, y + Math.sin(a) * r * .86); g.lineTo(x + Math.cos(a) * r * .96, y + Math.sin(a) * r * .96); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke(); }
  ell(g, x, y, r * .1, r * .1); g.fillStyle = OUT; g.fill();
  g.fillStyle = OUT; g.fillRect(x - r * .18, y - r * 1.22, r * .36, r * .2);
}

/* ---------------- magdalenas ---------------- */
/** El bol: st = { flour, eggs, batter (0..1), swirl (radianes) }. */
export function bowl(g, x, y, s, st = {}) {
  const w = s, h = s * .5, rimY = y - h * .45;
  // lo de dentro, asomando por el borde
  ell(g, x, rimY, w * .46, h * .2); g.fillStyle = '#5f8fb0'; g.fill();
  if (st.batter > 0) {
    ell(g, x, rimY + 2, w * .43, h * .16); g.fillStyle = '#ffe08a'; g.fill();
    g.save(); g.translate(x, rimY + 2); g.scale(1, .36); g.rotate(st.swirl || 0);
    g.strokeStyle = 'rgba(214,150,40,.7)'; g.lineWidth = 3; g.beginPath();
    for (let a = 0; a < Math.PI * 5; a += .2) { const r = a / (Math.PI * 5) * w * .38; a ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(0, 0); }
    g.stroke(); g.restore();
  } else {
    if (st.flour) { g.beginPath(); g.ellipse(x - w * .06, rimY - h * .06, w * .26, h * .22, 0, Math.PI, 0); g.fillStyle = '#fffdf6'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#e6dcc8'; g.stroke(); }
    for (let k = 0; k < (st.eggs || 0); k++) {
      const ex = x + w * (.1 + k * .11), ey = rimY - h * .02 + (k % 2) * 4;
      ell(g, ex, ey, w * .07, h * .1); g.fillStyle = '#fffbe9'; g.fill(); ell(g, ex, ey, w * .035, h * .055); g.fillStyle = '#ffb81f'; g.fill();
    }
  }
  // el bol, azul con borde blanco
  g.beginPath(); g.moveTo(x - w * .5, rimY); g.quadraticCurveTo(x - w * .48, y + h * .55, x, y + h * .55); g.quadraticCurveTo(x + w * .48, y + h * .55, x + w * .5, rimY);
  g.ellipse(x, rimY, w * .5, h * .22, 0, 0, Math.PI, false); g.closePath();
  const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, '#5fb3e0'); gr.addColorStop(.35, '#9fd8f5'); gr.addColorStop(1, '#4a9fcf');
  fillStroke(g, gr);
  ell(g, x, rimY, w * .5, h * .22); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2; g.strokeStyle = OUT; g.stroke();
  // lunares blancos
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (const [u, v] of [[-.3, .1], [-.05, .3], [.22, .14], [.36, .32], [-.22, .36]]) { ell(g, x + u * w, y + v * h, w * .03, w * .03); g.fill(); }
}
/** Bolsa de harina (con una espiga dibujada; nada que leer). */
export function flour(g, x, y, s) {
  const w = s * .62, h = s * .8;
  g.beginPath(); g.moveTo(x - w / 2, y - h * .32); g.lineTo(x - w * .42, y + h / 2); g.lineTo(x + w * .42, y + h / 2); g.lineTo(x + w / 2, y - h * .32);
  g.lineTo(x + w * .36, y - h * .5); g.lineTo(x + w * .12, y - h * .38); g.lineTo(x - w * .1, y - h * .52); g.lineTo(x - w * .34, y - h * .38); g.closePath();
  fillStroke(g, '#f3e4c4');
  ell(g, x, y + h * .08, w * .3, w * .3); g.fillStyle = '#fff'; g.fill();
  g.strokeStyle = '#d99a2b'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y + h * .26); g.lineTo(x, y - h * .1); g.stroke();
  for (let k = 0; k < 3; k++) for (const d of [-1, 1]) { ell(g, x + d * w * .07, y - h * .06 + k * h * .09, w * .06, w * .035, d * .6); g.fillStyle = '#f2b33d'; g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.9)'; ell(g, x - w * .1, y - h * .44, w * .14, h * .05); g.fill();
}
export function egg(g, x, y, s) {
  g.beginPath(); g.moveTo(x, y - s * .5); g.bezierCurveTo(x + s * .42, y - s * .5, x + s * .4, y + s * .42, x, y + s * .42); g.bezierCurveTo(x - s * .4, y + s * .42, x - s * .42, y - s * .5, x, y - s * .5);
  fillStroke(g, '#fff4e0', '#b98a5a', 2.5);
  ell(g, x - s * .12, y - s * .18, s * .07, s * .12, -.3); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
}
/** Huevera de cartón con los huevos que quedan. */
export function carton(g, x, y, s, n) {
  rrect(g, x - s * .6, y - s * .14, s * 1.2, s * .34, 10); fillStroke(g, '#e8c9a0');
  for (let k = 0; k < 3; k++) { ell(g, x + (k - 1) * s * .38, y - s * .1, s * .16, s * .08); g.fillStyle = '#c9a274'; g.fill(); }
  for (let k = 0; k < n; k++) egg(g, x + (k - 1) * s * .38, y - s * .26, s * .4);
}
export function whisk(g, x, y, s, rot = -.5) {
  g.save(); g.translate(x, y); g.rotate(rot);
  rrect(g, -s * .07, s * .05, s * .14, s * .5, s * .06); fillStroke(g, '#ff6fb5');
  g.strokeStyle = '#9aa3b3'; g.lineWidth = Math.max(2, s * .03);
  for (const k of [-1, -.4, .4, 1]) { g.beginPath(); g.moveTo(0, s * .06); g.bezierCurveTo(k * s * .28, -s * .05, k * s * .22, -s * .45, 0, -s * .5); g.stroke(); }
  g.restore();
}
/** Una magdalena: baked 0..1 (de masa cruda a dorada) y fideos del color dado. */
export function cupcake(g, x, y, s, o = {}) {
  const w = s, h = s * .55, baked = o.baked ?? 1;
  // cápsula de papel a rayas
  g.beginPath(); g.moveTo(x - w * .42, y - h * .1); g.lineTo(x + w * .42, y - h * .1); g.lineTo(x + w * .32, y + h * .55); g.lineTo(x - w * .32, y + h * .55); g.closePath();
  fillStroke(g, o.paper || '#ff9cc6', OUT, 2.5);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1.5, w * .025);
  for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(x + k * w * .12, y - h * .08); g.lineTo(x + k * w * .09, y + h * .53); g.stroke(); }
  // la magdalena: de masa a dorada
  const mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * baked));
  const [r1, g1, b1] = mix([255, 228, 150], [232, 158, 72]), [r2, g2, b2] = mix([255, 240, 190], [246, 196, 110]);
  g.beginPath(); g.moveTo(x - w * .46, y - h * .08); g.bezierCurveTo(x - w * .5, y - h * (.6 + baked * .35), x + w * .5, y - h * (.6 + baked * .35), x + w * .46, y - h * .08); g.closePath();
  const gr = g.createLinearGradient(0, y - h, 0, y); gr.addColorStop(0, `rgb(${r2},${g2},${b2})`); gr.addColorStop(1, `rgb(${r1},${g1},${b1})`);
  fillStroke(g, gr, OUT, 2.5);
  // fideos de colores
  if (o.top) {
    const seed = o.seed || 1;
    for (let k = 0; k < 16; k++) {
      const u = hash(seed * 31 + k) - .5, v = hash(seed * 17 + k * 3);
      const px = x + u * w * .72, py = y - h * (.2 + v * (.42 + baked * .25) * (1 - Math.abs(u) * 1.2));
      g.save(); g.translate(px, py); g.rotate(hash(seed + k * 7) * Math.PI);
      rrect(g, -w * .05, -w * .016, w * .1, w * .032, w * .016); g.fillStyle = o.top; g.fill();
      g.restore();
    }
  }
  if (o.glow) { g.save(); g.globalAlpha = .35; ell(g, x, y - h * .3, w * .62, h * .9); g.fillStyle = '#fff6a8'; g.fill(); g.restore(); }
}
/** Bandeja del horno con 4 magdalenas. */
export function tray(g, x, y, w, cakes = 4, o = {}) {
  rrect(g, x - w / 2, y - w * .03, w, w * .07, 6); fillStroke(g, '#c7ccd6', '#7d8494', 2);
  const s = w / (cakes + .6);
  for (let k = 0; k < cakes; k++) cupcake(g, x + (k - (cakes - 1) / 2) * s * 1.05, y - s * .3, s * .9, { baked: o.baked ?? 1, top: o.tops?.[k], seed: k + 1, paper: ['#ff9cc6', '#9fd8f5', '#ffe27a', '#b8f0c8'][k % 4] });
}

/* ---------------- la mesa ---------------- */
/** Mesa vista de frente, con mantel de cuadros. Devuelve el rectángulo del tablero. */
export function table(g, x, y, w, h) {
  // patas
  g.fillStyle = '#b8743b'; for (const u of [.06, .9]) g.fillRect(x + w * u, y + h * .7, w * .04, h * .9);
  // tablero en perspectiva
  g.beginPath(); g.moveTo(x + w * .04, y); g.lineTo(x + w * .96, y); g.lineTo(x + w, y + h * .78); g.lineTo(x, y + h * .78); g.closePath();
  g.fillStyle = '#fff'; g.fill();
  // cuadros vichy rosas
  g.save(); g.clip();
  g.fillStyle = 'rgba(255,111,181,.22)';
  const n = 14;
  for (let k = 0; k <= n; k++) { const u = k / n; g.beginPath(); g.moveTo(x + w * (.04 + .92 * u) - w * .02, y); g.lineTo(x + w * (.04 + .92 * u) + w * .02, y); g.lineTo(x + w * u + w * .025, y + h * .78); g.lineTo(x + w * u - w * .025, y + h * .78); g.closePath(); g.fill(); }
  for (let k = 0; k < 5; k++) g.fillRect(x, y + k * h * .78 / 5, w, h * .78 / 10);
  g.restore();
  g.lineWidth = 3; g.strokeStyle = '#d1608f'; g.beginPath(); g.moveTo(x + w * .04, y); g.lineTo(x + w * .96, y); g.lineTo(x + w, y + h * .78); g.lineTo(x, y + h * .78); g.closePath(); g.stroke();
  // faldón del mantel
  g.beginPath(); g.moveTo(x, y + h * .78); g.lineTo(x + w, y + h * .78); g.lineTo(x + w, y + h);
  for (let k = 0; k <= 12; k++) g.quadraticCurveTo(x + w - (k + .5) * w / 12, y + h * 1.06, x + w - (k + 1) * w / 12, y + h);
  g.closePath(); fillStroke(g, '#ffd1e3', '#d1608f', 2.5);
  return [x, y, w, h * .78];
}
/** Respaldo de silla (va detrás de la mesa). */
export function chair(g, x, y, s) {
  rrect(g, x - s * .42, y - s, s * .84, s, s * .2); fillStroke(g, '#e09a5a');
  rrect(g, x - s * .3, y - s * .84, s * .6, s * .5, s * .12); g.fillStyle = '#f6c690'; g.fill();
}
/** Pieza de la vajilla (o su silueta: ghost). kind: plato, vaso, tenedor, cuchara. */
export function piece(g, kind, x, y, s, o = {}) {
  const ghost = !!o.ghost;
  g.save();
  if (ghost) { g.setLineDash([6, 5]); g.globalAlpha = .9; }
  const paint = (fill, stroke = OUT, lw = 2.5) => { if (ghost) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#9a8a7a'; g.stroke(); } else fillStroke(g, fill, stroke, lw); };
  if (kind === 'plato') {
    ell(g, x, y, s * .5, s * .32); paint('#fff');
    if (!ghost) { ell(g, x, y, s * .32, s * .2); g.lineWidth = 2; g.strokeStyle = o.rim || '#9fd8f5'; g.stroke(); ell(g, x, y, s * .47, s * .29); g.lineWidth = 3; g.strokeStyle = o.rim || '#9fd8f5'; g.stroke(); }
  } else if (kind === 'vaso') {
    g.beginPath(); g.moveTo(x - s * .2, y - s * .34); g.lineTo(x + s * .2, y - s * .34); g.lineTo(x + s * .15, y + s * .3); g.lineTo(x - s * .15, y + s * .3); g.closePath();
    paint('rgba(200,235,255,.85)', '#5f8fb0');
    if (!ghost) { g.beginPath(); g.moveTo(x - s * .17, y - s * .05); g.lineTo(x + s * .17, y - s * .05); g.lineTo(x + s * .15, y + s * .28); g.lineTo(x - s * .15, y + s * .28); g.closePath(); g.fillStyle = 'rgba(90,170,255,.45)'; g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x - s * .12, y - s * .28, s * .05, s * .45); }
  } else if (kind === 'tenedor') {
    g.beginPath(); rrect(g, x - s * .05, y - s * .02, s * .1, s * .42, s * .05); paint('#c7ccd6', '#7d8494');
    g.beginPath(); g.moveTo(x - s * .12, y - s * .42); g.lineTo(x - s * .12, y - s * .14); g.quadraticCurveTo(x, y + s * .04, x + s * .12, y - s * .14); g.lineTo(x + s * .12, y - s * .42);
    g.lineTo(x + s * .07, y - s * .42); g.lineTo(x + s * .07, y - s * .18); g.lineTo(x + s * .025, y - s * .18); g.lineTo(x + s * .025, y - s * .42); g.lineTo(x - s * .025, y - s * .42); g.lineTo(x - s * .025, y - s * .18); g.lineTo(x - s * .07, y - s * .18); g.lineTo(x - s * .07, y - s * .42); g.closePath();
    paint('#c7ccd6', '#7d8494');
  } else if (kind === 'cuchara') {
    rrect(g, x - s * .05, y - s * .04, s * .1, s * .44, s * .05); paint('#c7ccd6', '#7d8494');
    ell(g, x, y - s * .24, s * .14, s * .2); paint('#d9dde5', '#7d8494');
    if (!ghost) { ell(g, x - s * .04, y - s * .3, s * .04, s * .07); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill(); }
  }
  g.restore();
}

/* ---------------- fregar ---------------- */
/** Fregadero visto de frente sobre la encimera, con espuma. */
export function sink(g, x, y, w, h) {
  rrect(g, x - w / 2, y, w, h, 18); fillStroke(g, '#c9d1dd', '#7d8494', 3);
  rrect(g, x - w / 2 + 10, y + 10, w - 20, h - 20, 14); g.fillStyle = '#9fb4c8'; g.fill();
  g.fillStyle = 'rgba(255,255,255,.92)';
  for (let k = 0; k < 9; k++) { ell(g, x - w * .4 + k * w * .1, y + 14 + (k % 3) * 5, w * .06, h * .12); g.fill(); }
}
/** Grifo con la base en (x, y) sobre la encimera, de alto h y con el caño a `reach` a la derecha; running dibuja el chorro hasta `to` (y). */
export function faucet(g, x, y, h, reach, running = 0, to = y, t = 0) {
  const th = Math.max(10, Math.min(18, h * .08)), sx = x + reach, sy = y - h + th;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h + th * 2.5); g.quadraticCurveTo(x, y - h, x + th * 2.5, y - h); g.lineTo(sx - th, y - h); g.quadraticCurveTo(sx, y - h, sx, sy); };
  path(); g.lineWidth = th + 5; g.strokeStyle = OUT; g.stroke();
  path(); g.lineWidth = th; g.strokeStyle = '#c9d1dd'; g.stroke();
  g.beginPath(); g.moveTo(x - th * .2, y - 4); g.lineTo(x - th * .2, y - h + th * 2.5); g.lineWidth = th * .3; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
  rrect(g, x - th * 1.4, y - th * .9, th * 2.8, th * 1.1, th * .4); fillStroke(g, '#9aa3b3', OUT, 2.5);
  // mando azul
  ell(g, x - th * 2.2, y - h * .45, th * 1.1, th * .7); fillStroke(g, '#4fb3ff', OUT, 2.5);
  g.beginPath(); g.moveTo(x - th * 1.1, y - h * .45); g.lineTo(x - th * .4, y - h * .45); g.lineWidth = th * .5; g.strokeStyle = '#9aa3b3'; g.stroke();
  if (running > 0 && to > sy) {
    g.save(); g.globalAlpha = Math.min(1, running);
    const gr = g.createLinearGradient(sx - th * .6, 0, sx + th * .6, 0); gr.addColorStop(0, 'rgba(120,200,255,.85)'); gr.addColorStop(1, 'rgba(210,242,255,.85)');
    g.fillStyle = gr; g.fillRect(sx - th * .55, sy, th * 1.1, to - sy);
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let k = 0; k < 4; k++) { const yy = sy + ((t * 320 + k * 41) % Math.max(10, to - sy)); g.fillRect(sx - th * .15, yy, th * .3, th * .9); }
    for (let k = 0; k < 6; k++) { ell(g, sx + Math.cos(t * 7 + k) * th * 2, to - Math.abs(Math.sin(t * 9 + k * 2)) * th * 1.6, th * .3, th * .3); g.fill(); }
    g.restore();
  }
}
/** Esponja amarilla con verde. */
export function sponge(g, x, y, s, rot = -.2) {
  g.save(); g.translate(x, y); g.rotate(rot);
  rrect(g, -s * .5, -s * .3, s, s * .38, s * .1); fillStroke(g, '#ffe14d');
  rrect(g, -s * .5, s * .04, s, s * .2, s * .08); fillStroke(g, '#2fc45a');
  g.fillStyle = 'rgba(200,150,0,.35)'; for (let k = 0; k < 6; k++) { ell(g, -s * .35 + k * s * .14, -s * .12 + (k % 2) * s * .1, s * .03, s * .03); g.fill(); }
  g.restore();
}
/** Plato para fregar (visto desde arriba): manchas que se van con dirt, borde del color de su escurridor. */
export function washPlate(g, x, y, r, rim, stains = [], shine = 0) {
  ell(g, x, y + r * .06, r, r); g.fillStyle = 'rgba(0,0,0,.15)'; g.fill();
  ell(g, x, y, r, r); fillStroke(g, '#fff', OUT, 3);
  ell(g, x, y, r * .86, r * .86); g.lineWidth = r * .12; g.strokeStyle = rim; g.stroke();
  ell(g, x, y, r * .62, r * .62); g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.08)'; g.stroke();
  for (const s of stains) {
    if (s.dirt <= .02) continue;
    g.save(); g.globalAlpha = Math.min(1, s.dirt * 1.1);
    for (let k = 0; k < 4; k++) { ell(g, x + (s.u + (k - 1.5) * .06) * r, y + (s.v + (k % 2 ? .05 : -.04)) * r, s.size * r * (.6 + k * .1), s.size * r * (.45 + (k % 2) * .12)); g.fillStyle = k % 2 ? '#a56a2e' : '#c4873f'; g.fill(); }
    g.restore();
  }
  if (shine > 0) { g.save(); g.globalAlpha = shine; g.strokeStyle = '#fff'; g.lineWidth = r * .08; g.beginPath(); g.arc(x, y, r * .7, -2.4, -1.6); g.stroke(); g.restore(); }
}
/** Escurridor del color dado, con los platos que ya tiene. */
export function rack(g, x, y, w, h, col, n = 0) {
  for (let k = 0; k < n; k++) { const px = x - w * .3 + k * w * .2; ell(g, px, y - h * .2, w * .1, h * .55); fillStroke(g, '#fff', OUT, 2); ell(g, px, y - h * .2, w * .07, h * .45); g.lineWidth = 3; g.strokeStyle = col; g.stroke(); }
  rrect(g, x - w / 2, y, w, h * .45, h * .12); fillStroke(g, col, OUT, 3);
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3;
  for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x - w / 2 + k * w / 6, y - h * .25); g.lineTo(x - w / 2 + k * w / 6, y + h * .05); g.stroke(); }
  g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(x - w / 2 + 6, y - h * .25); g.lineTo(x + w / 2 - 6, y - h * .25); g.stroke();
}
export function bubble(g, x, y, r) {
  ell(g, x, y, r, r); g.fillStyle = 'rgba(220,240,255,.45)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke();
  ell(g, x - r * .35, y - r * .35, r * .22, r * .16); g.fillStyle = '#fff'; g.fill();
}

/* ---------------- iconos de las tarjetas ---------------- */
export function apron(g, x, y, s, col = '#ff6fb5') {
  g.beginPath(); g.moveTo(x - s * .22, y - s * .42); g.lineTo(x + s * .22, y - s * .42); g.lineTo(x + s * .22, y - s * .12); g.lineTo(x + s * .4, y + s * .42); g.lineTo(x - s * .4, y + s * .42); g.lineTo(x - s * .22, y - s * .12); g.closePath();
  fillStroke(g, '#fff');
  g.fillStyle = col; for (let k = 0; k < 7; k++) { ell(g, x + (hash(k) - .5) * s * .6, y - s * .3 + hash(k + 9) * s * .66, s * .04, s * .04); g.fill(); }
  g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(x - s * .22, y - s * .42); g.quadraticCurveTo(x, y - s * .7, x + s * .22, y - s * .42); g.stroke();
}
