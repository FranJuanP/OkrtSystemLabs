// Dibujos de "La cuadra de Abu", todos en canvas: Caballito (blanco, crin y
// cola con gris perla, hocico rosado, ojos grandes), Abu, la comida, el
// cubo, el cepillo, troncos, charcos, herraduras y la cuadra.

const LINE = '#aab1c2';      // contorno suave para que el blanco se vea en cualquier fondo
const PEARL = '#d6dbe6';     // gris perla de la crin y la cola
const WHITE = '#ffffff';
const MUZZLE = '#ffc4d0';
const INK = '#3a2f45';

const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
function fillStroke(g, fill, stroke = LINE, lw = 3) { g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } }
function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/* Medidas de Caballito en unidades (centro del cuerpo en 0,0, mira a la derecha). */
export const HORSE = {
  mouth: [135, -52],           // donde se suelta la comida
  box: [-125, -130, 165, 100], // x0, y0, x1, y1 (con cola, orejas y cascos)
  body: [-90, -115, 135, 45],  // zona que se cepilla: cuerpo, cuello y cabeza
};

function bow(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5;
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(d * 12, -8); g.lineTo(d * 12, 8); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(-2, 2); g.lineTo(-6, 14); g.lineTo(-1, 12); g.moveTo(2, 2); g.lineTo(6, 14); g.lineTo(1, 12); g.fill();
  ell(g, 0, 0, 4, 4); g.fill(); g.stroke();
  g.restore();
}

/* Ojo grande y amable (side: de perfil, con las pestañas hacia delante). */
function eye(g, t, happy, side) {
  if (happy) { g.beginPath(); g.arc(0, 2, 10, Math.PI * 1.1, Math.PI * 1.9); g.lineWidth = 4; g.strokeStyle = INK; g.stroke(); ell(g, side ? 6 : 0, 14, 7, 4); g.fillStyle = 'rgba(255,140,170,.45)'; g.fill(); return; }
  if ((t % 4.2) > 4.05) { g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke(); }
  else { ell(g, 0, 0, 10, 12); fillStroke(g, '#4a3326', INK, 2); ell(g, -3, -4, 4, 4.5); g.fillStyle = '#fff'; g.fill(); ell(g, 4, 4, 1.8, 1.8); g.fill(); }
  g.beginPath(); g.arc(0, -3, 13, Math.PI * (side ? 1.15 : 1.25), Math.PI * (side ? 1.75 : 1.75)); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); // pestañas
}
const FRONT = [112, -100]; // centro de la cabeza de frente
/* Cabeza de frente, mirando a quien mira (la foto con Abu). */
function headFront(g, t, o) {
  g.save(); g.translate(FRONT[0], FRONT[1]);
  for (const d of [-1, 1]) { g.save(); g.translate(d * 18, -36); g.rotate(d * .35); g.beginPath(); g.moveTo(-9, 10); g.lineTo(0, -17); g.lineTo(9, 10); g.closePath(); fillStroke(g, WHITE); g.beginPath(); g.moveTo(-4, 7); g.lineTo(0, -9); g.lineTo(4, 7); g.fillStyle = MUZZLE; g.fill(); g.restore(); }
  ell(g, 0, 0, 30, 40); fillStroke(g, WHITE);
  for (const [x, y, c] of [[-10, -35, PEARL], [3, -38, WHITE], [13, -33, PEARL]]) { ell(g, x, y, 10, 8, .3); fillStroke(g, c, LINE, 2); }
  ell(g, 0, 26, 25, 18); fillStroke(g, MUZZLE, '#e8a0b0');
  ell(g, -9, 24, 3.5, 4.5); g.fillStyle = '#c97d90'; g.fill(); ell(g, 9, 24, 3.5, 4.5); g.fill();
  g.beginPath(); g.arc(0, 30, 9, .25, Math.PI - .25); g.lineWidth = 2.5; g.strokeStyle = '#c97d90'; g.stroke();
  for (const d of [-1, 1]) { g.save(); g.translate(d * 14, -6); eye(g, t, o.happy, false); g.restore(); }
  if (o.rider) { // cabezada de frente: muserola, carrilleras y anillas del bocado
    g.lineWidth = 4; g.strokeStyle = '#7a4a2a';
    g.beginPath(); g.moveTo(-28, 12); g.quadraticCurveTo(0, 6, 28, 12); g.stroke();
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 27, 22); g.lineTo(d * 26, -28); g.stroke(); }
    ell(g, 27, 22, 5, 5); g.lineWidth = 3; g.strokeStyle = '#8a8f9e'; g.stroke();
  }
  g.restore();
}

/**
 * Caballito. o = { t (s), happy, swish (0..1 cola contenta), chew (0..1),
 * outfit: {lazos, manta, silla} en hex, saddle (silla por defecto), gallop (0..1 patas),
 * rider: (g, {seat, bit}) => pinta a quien monta, en unidades de Caballito (asiento y bocado para las riendas),
 * front: cabeza de frente, mirando a quien mira }
 */
export function drawHorse(g, x, y, k, o = {}) {
  const t = o.t || 0, out = o.outfit || {};
  g.save(); g.translate(x, y); g.scale(k, k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // cola: se mueve un poco siempre y mucho cuando está contento
  const sw = Math.sin(t * (o.swish ? 14 : 2.4)) * (6 + (o.swish || 0) * 22);
  g.save(); g.translate(-78, -18);
  for (const [col, lw] of [[LINE, 26], [PEARL, 22], [WHITE, 13]]) {
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-30, 0 + sw * .3, -42 + sw * .4, 40, -36 + sw, 82);
    g.strokeStyle = col; g.lineWidth = lw; g.stroke();
  }
  g.restore();
  // patas (las de atrás un poco más oscuras para dar volumen)
  const gal = o.gallop ?? 0;
  const legs = [[-58, PEARL, 0], [-34, WHITE, Math.PI], [36, PEARL, Math.PI / 2], [60, WHITE, Math.PI * 1.5]];
  for (const [lx, col, ph] of legs) {
    const a = Math.sin(t * 9 + ph) * .35 * gal;
    g.save(); g.translate(lx, 22); g.rotate(a);
    rrect(g, -8, 0, 16, 72, 7); fillStroke(g, col);
    rrect(g, -9, 62, 18, 12, 4); fillStroke(g, '#9a8f9e', '#6e6475');
    g.restore();
  }
  // cuerpo y cuello
  ell(g, 0, 0, 84, 46); fillStroke(g, WHITE);
  g.beginPath(); g.moveTo(40, -30); g.quadraticCurveTo(72, -70, 92, -104); g.lineTo(122, -86); g.quadraticCurveTo(96, -40, 78, 8); g.closePath(); fillStroke(g, WHITE);
  ell(g, 0, 0, 84, 46); g.fillStyle = WHITE; g.fill(); // tapa la costura del cuello
  ell(g, -10, 18, 60, 18); g.fillStyle = 'rgba(214,219,230,.45)'; g.fill(); // sombra de la tripa
  // manta
  if (out.manta) {
    g.save(); ell(g, 0, 0, 84, 46); g.clip();
    rrect(g, -50, -50, 86, 66, 14); fillStroke(g, out.manta, 'rgba(0,0,0,.2)');
    rrect(g, -44, -44, 74, 54, 10); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.75)'; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    g.restore();
  }
  // silla de montar
  const silla = out.silla || (o.saddle ? '#9b5a2a' : null);
  if (silla) {
    g.beginPath(); g.moveTo(-34, -40); g.quadraticCurveTo(-30, -60, -18, -54); g.quadraticCurveTo(0, -48, 18, -54); g.quadraticCurveTo(30, -60, 32, -40); g.quadraticCurveTo(0, -30, -34, -40); g.closePath();
    fillStroke(g, silla, 'rgba(0,0,0,.35)');
    if (!o.rider) { // sin jinete, el estribo cuelga; montada, va bajo el pie de Olivia
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 10); g.stroke();
      rrect(g, -7, 8, 14, 8, 3); fillStroke(g, '#c9c3b8', 'rgba(0,0,0,.35)', 2);
    }
  }
  if (!o.front) {
    // cabeza de perfil
    g.save(); g.translate(112, -84); g.rotate(-.55);
    ell(g, 0, 0, 24, 36); fillStroke(g, WHITE);
    // hocico rosado (se mueve al masticar)
    const ch = (o.chew || 0) * Math.abs(Math.sin(t * 16)) * 4;
    ell(g, 4, 30 + ch * .5, 21, 17 + ch * .3); fillStroke(g, MUZZLE, '#e8a0b0');
    ell(g, -3, 32, 3, 4); g.fillStyle = '#c97d90'; g.fill(); ell(g, 11, 32, 3, 4); g.fill();
    g.beginPath(); g.arc(4, 38 + ch, 7, .2, Math.PI - .2); g.lineWidth = 2.5; g.strokeStyle = '#c97d90'; g.stroke();
    g.restore();
    // ojo grande y amable
    g.save(); g.translate(108, -96);
    eye(g, t, o.happy, true);
    g.restore();
  }
  // crin: mechones blancos con gris perla a lo largo del cuello
  const mane = [[98, -118], [88, -102], [80, -86], [72, -70], [62, -54], [52, -40]];
  mane.forEach(([mx, my], i) => {
    if (o.front && i === 0) return; // de frente, ese mechón es el tupé
    const w = Math.sin(t * 3 + i) * 2;
    ell(g, mx - 4 + w, my, 13, 10, -.8); fillStroke(g, i % 2 ? PEARL : WHITE, LINE, 2);
  });
  if (!o.front) {
    // orejas, por delante de la crin para que se vean
    g.save(); g.translate(112, -84); g.rotate(-.55);
    for (const [ex, ey] of [[-10, -36], [8, -40]]) { g.beginPath(); g.moveTo(ex - 8, ey + 12); g.lineTo(ex, ey - 14); g.lineTo(ex + 8, ey + 12); g.closePath(); fillStroke(g, WHITE); g.beginPath(); g.moveTo(ex - 3, ey + 8); g.lineTo(ex, ey - 6); g.lineTo(ex + 3, ey + 8); g.fillStyle = MUZZLE; g.fill(); }
    g.restore();
  }
  if (out.lazos) for (const i of (o.front ? [1, 3, 4] : [0, 2, 4])) bow(g, mane[i][0] - 2, mane[i][1] - 4, 1, out.lazos);
  if (o.front) headFront(g, t, o);
  if (o.rider) {
    let bit;
    if (o.front) bit = [FRONT[0] - 27, FRONT[1] + 22]; // anilla del lado de Olivia
    else {
      // cabezada: muserola y carrillera hasta la anilla del bocado, donde llegan las riendas
      g.save(); g.translate(112, -84); g.rotate(-.55);
      g.lineWidth = 4; g.strokeStyle = '#7a4a2a';
      g.beginPath(); g.moveTo(-20, 18); g.lineTo(24, 16); g.stroke();
      g.beginPath(); g.moveTo(-15, 30); g.lineTo(-16, -26); g.stroke();
      g.restore();
      bit = [115, -51];
    }
    o.rider(g, { seat: [-2, -47], bit });
    ell(g, bit[0], bit[1], 5, 5); g.lineWidth = 3; g.strokeStyle = '#8a8f9e'; g.stroke();
  }
  g.restore();
}

/* Abu: la foto si está, y si no, un abuelito dibujado (pelo blanco, bigote y gafas). */
export function drawAbu(g, x, y, r, img) {
  g.save();
  ell(g, x, y, r, r); g.fillStyle = '#e8f3ff'; g.fill();
  if (img && img.complete && img.naturalWidth) {
    g.save(); ell(g, x, y, r * .96, r * .96); g.clip(); g.drawImage(img, x - r, y - r, r * 2, r * 2); g.restore();
  } else {
    const k = r / 50; g.translate(x, y); g.scale(k, k);
    ell(g, -36, -2, 14, 22); fillStroke(g, '#f2f2f2', '#c9c9c9', 2); ell(g, 36, -2, 14, 22); fillStroke(g, '#f2f2f2', '#c9c9c9', 2);
    ell(g, 0, 2, 34, 40); fillStroke(g, '#f3c9a4', '#c8936c', 2);
    ell(g, -18, 6, 10, 9); g.lineWidth = 3; g.strokeStyle = '#5a4a40'; g.stroke(); ell(g, 18, 6, 10, 9); g.stroke();
    g.beginPath(); g.moveTo(-8, 6); g.lineTo(8, 6); g.stroke();
    ell(g, -18, 6, 3, 3); g.fillStyle = INK; g.fill(); ell(g, 18, 6, 3, 3); g.fill();
    ell(g, -10, 26, 14, 7, .2); g.fillStyle = '#f4f4f4'; g.fill(); ell(g, 10, 26, 14, 7, -.2); g.fill();
    g.beginPath(); g.arc(0, 30, 9, .3, Math.PI - .3); g.lineWidth = 3; g.strokeStyle = '#a0522d'; g.stroke();
    ell(g, 0, 18, 6, 5); g.fillStyle = '#e8a988'; g.fill();
  }
  g.restore();
  g.save(); ell(g, x, y, r, r); g.lineWidth = Math.max(3, r * .08); g.strokeStyle = '#ffb800'; g.stroke(); g.restore();
}

export function carrot(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.rotate(-.6); g.lineJoin = 'round';
  for (const a of [-.5, 0, .5]) { g.save(); g.rotate(a); ell(g, 0, -48, 7, 18); fillStroke(g, '#3fbf5a', '#24803a', 3); g.restore(); }
  g.beginPath(); g.moveTo(-16, -34); g.quadraticCurveTo(0, -42, 16, -34); g.lineTo(2, 46); g.quadraticCurveTo(0, 50, -2, 46); g.closePath(); fillStroke(g, '#ff8a1f', '#c45a00', 3);
  g.lineWidth = 2.5; g.strokeStyle = '#c45a00'; for (const yy of [-14, 4, 22]) { g.beginPath(); g.moveTo(-10 + yy * .1, yy); g.lineTo(-2, yy + 3); g.stroke(); }
  g.restore();
}
export function apple(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.beginPath(); g.moveTo(0, -24); g.bezierCurveTo(30, -46, 56, -10, 38, 22); g.bezierCurveTo(26, 46, 8, 44, 0, 38); g.bezierCurveTo(-8, 44, -26, 46, -38, 22); g.bezierCurveTo(-56, -10, -30, -46, 0, -24); g.closePath();
  fillStroke(g, '#ff3b4e', '#b3122a', 3);
  g.lineWidth = 5; g.strokeStyle = '#7a4a2a'; g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(2, -38, 8, -44); g.stroke();
  ell(g, 18, -38, 12, 6, -.5); fillStroke(g, '#3fbf5a', '#24803a', 2);
  ell(g, -18, -8, 7, 12, .4); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
  g.restore();
}
export function bucket(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.lineWidth = 5; g.strokeStyle = '#6c7a90'; g.beginPath(); g.arc(0, -22, 40, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  g.beginPath(); g.moveTo(-42, -22); g.lineTo(42, -22); g.lineTo(32, 42); g.lineTo(-32, 42); g.closePath(); fillStroke(g, '#8fb4d9', '#4d6c8f', 3);
  ell(g, 0, -22, 42, 10); fillStroke(g, '#4fb3ff', '#4d6c8f', 3);
  ell(g, -12, -24, 12, 3); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#4d6c8f'; for (const yy of [0, 22]) { g.beginPath(); g.moveTo(-38 + yy * .2, yy); g.lineTo(38 - yy * .2, yy); g.stroke(); }
  g.restore();
}
export function brush(g, x, y, s, rot = -.4) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.rotate(rot);
  rrect(g, -40, -14, 80, 28, 12); fillStroke(g, '#c98a4b', '#7a4a2a', 3);
  ell(g, 0, 0, 10, 6); g.fillStyle = '#e0aa70'; g.fill();
  g.fillStyle = '#5a4a3a'; for (let i = -34; i <= 34; i += 7) g.fillRect(i - 2, 14, 4, 14);
  g.restore();
}
export function log(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  rrect(g, -50, -24, 100, 48, 22); fillStroke(g, '#9b6a3f', '#5e3a1e', 4);
  g.lineWidth = 3; g.strokeStyle = '#7a4f2c'; for (const yy of [-8, 8]) { g.beginPath(); g.moveTo(-30, yy); g.lineTo(26, yy); g.stroke(); }
  ell(g, 40, 0, 16, 23); fillStroke(g, '#e0b47c', '#5e3a1e', 4);
  ell(g, 40, 0, 9, 13); g.lineWidth = 2.5; g.strokeStyle = '#b07a44'; g.stroke(); ell(g, 40, 0, 3, 5); g.stroke();
  ell(g, -18, -26, 8, 5, .4); fillStroke(g, '#3fbf5a', '#24803a', 2);
  g.restore();
}
export function puddle(g, x, y, s, t = 0) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  ell(g, 0, 0, 60, 16); fillStroke(g, '#5fb8ff', '#2f7bd6', 3);
  ell(g, -18, -4, 16, 4); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
  const r = 10 + (t * 20 % 30); ell(g, 18, 2, r, r * .25); g.lineWidth = 2; g.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - r / 40)})`; g.stroke();
  g.restore();
}
export function horseshoe(g, x, y, s, spin = 0) {
  g.save(); g.translate(x, y); g.scale(s / 100 * Math.cos(spin), s / 100);
  g.lineCap = 'butt';
  g.beginPath(); g.arc(0, 4, 30, -Math.PI * .15, Math.PI * 1.15); g.lineWidth = 20; g.strokeStyle = '#8a5a00'; g.stroke();
  g.lineWidth = 14; g.strokeStyle = '#ffd23f'; g.stroke();
  g.fillStyle = '#8a5a00'; for (let i = 0; i < 6; i++) { const a = Math.PI * (-.05 + i * .22); ell(g, Math.cos(a) * 30, 4 + Math.sin(a) * 30, 2.5, 2.5); g.fill(); }
  g.restore();
}
export function barn(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-60, -20); g.lineTo(0, -66); g.lineTo(60, -20); g.closePath(); fillStroke(g, '#b3262e', '#6e1418', 3);
  rrect(g, -52, -24, 104, 74, 4); fillStroke(g, '#e0434b', '#6e1418', 3);
  rrect(g, -22, 4, 44, 46, 2); fillStroke(g, '#fff6e6', '#6e1418', 3);
  g.lineWidth = 4; g.strokeStyle = '#b3262e'; g.beginPath(); g.moveTo(-20, 6); g.lineTo(20, 48); g.moveTo(20, 6); g.lineTo(-20, 48); g.stroke();
  ell(g, 0, -30, 11, 11); fillStroke(g, '#fff6e6', '#6e1418', 3);
  g.restore();
}
export function bowIcon(g, x, y, s, col = '#ff6fb5') { bow(g, x, y, s / 30, col); }
export function blanketIcon(g, x, y, s, col = '#2f7bff') {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  rrect(g, -40, -30, 80, 60, 14); fillStroke(g, col, 'rgba(0,0,0,.3)');
  rrect(g, -32, -22, 64, 44, 10); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.8)'; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
  g.restore();
}
export function saddleIcon(g, x, y, s, col = '#9b5a2a') {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.beginPath(); g.moveTo(-44, 4); g.quadraticCurveTo(-40, -30, -20, -20); g.quadraticCurveTo(0, -12, 20, -20); g.quadraticCurveTo(40, -30, 44, 4); g.quadraticCurveTo(0, 20, -44, 4); g.closePath(); fillStroke(g, col, 'rgba(0,0,0,.35)');
  g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, 34); g.stroke(); rrect(g, -9, 32, 18, 10, 3); fillStroke(g, '#c9c3b8', 'rgba(0,0,0,.35)', 2);
  g.restore();
}
export function camera(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  rrect(g, -44, -26, 88, 60, 12); fillStroke(g, '#3a3f66', '#1d2340');
  rrect(g, -16, -38, 32, 14, 4); fillStroke(g, '#3a3f66', '#1d2340');
  ell(g, 0, 4, 22, 22); fillStroke(g, '#9fd4ff', '#1d2340', 5); ell(g, -6, -2, 6, 6); g.fillStyle = '#fff'; g.fill();
  ell(g, 32, -16, 5, 5); g.fillStyle = '#ffd23f'; g.fill();
  g.restore();
}
/* hierba y flores del prado (para fondos y tarjetas) */
export function meadow(g, w, h, top, col = '#7fd36b', seed = 3) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, top);
  for (let x = 0; x <= w; x += w / 8) g.quadraticCurveTo(x + w / 16, top - h * .03, x + w / 8, top);
  g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) { const fx = r() * w, fy = top + 6 + r() * (h - top) * .6; g.fillStyle = ['#ffffff', '#ffd23f', '#ff9cc6'][i % 3]; ell(g, fx, fy, 3.5, 3.5); g.fill(); }
}
export function cloud(g, x, y, s) {
  g.fillStyle = 'rgba(255,255,255,.92)';
  for (const [a, b, r] of [[-.5, 0, .32], [0, -.18, .42], [.5, 0, .32], [0, .08, .36]]) { ell(g, x + a * s, y + b * s, r * s, r * s); g.fill(); }
}
export function tree(g, x, y, s) {
  g.fillStyle = '#7a4f2c'; g.fillRect(x - s * .08, y - s * .5, s * .16, s * .5);
  g.fillStyle = '#2f9a4a'; for (const [a, b, r] of [[0, -.75, .34], [-.24, -.55, .26], [.24, -.55, .26]]) { ell(g, x + a * s, y + b * s, r * s, r * s); g.fill(); }
}
