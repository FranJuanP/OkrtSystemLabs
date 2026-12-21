// Pegatinas dibujadas con vectores: forma troquelada con borde blanco, fondo
// degradado, motivo y brillo. Todo en coordenadas -50..50 escaladas.
import { drawPiece } from './ajedrez-piezas.js';

const INK = '#2b2340';
function shapePath(g, shape, r) {
  g.beginPath();
  if (shape === 'star') {
    for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, k = i % 2 ? r * .82 : r; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  } else if (shape === 'heart') {
    g.moveTo(0, r * .95);
    g.bezierCurveTo(-r * 1.25, r * .15, -r * .75, -r * 1.05, 0, -r * .45);
    g.bezierCurveTo(r * .75, -r * 1.05, r * 1.25, r * .15, 0, r * .95);
  } else if (shape === 'shield') {
    g.moveTo(-r * .85, -r * .8); g.quadraticCurveTo(0, -r * 1.05, r * .85, -r * .8);
    g.lineTo(r * .85, -r * .1); g.quadraticCurveTo(r * .8, r * .7, 0, r); g.quadraticCurveTo(-r * .8, r * .7, -r * .85, -r * .1);
  } else if (shape === 'cloud') {
    for (const [x, y, k] of [[-.45, .1, .5], [0, -.25, .6], [.45, .1, .5], [0, .3, .55]]) { g.moveTo(x * r + k * r, y * r); g.arc(x * r, y * r, k * r, 0, Math.PI * 2); }
  } else g.arc(0, 0, r, 0, Math.PI * 2);
  g.closePath();
}

const c = (g, x, y, r, fill, stroke = INK, lw = 3) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } };
const poly = (g, pts, fill, stroke = INK, lw = 3) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke(); } };
const rect = (g, x, y, w, h, r, fill, stroke = INK) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 3; g.strokeStyle = stroke; g.stroke(); } };
const eyes = (g, x, y, d = 7, r = 3) => { c(g, x - d, y, r, INK, null); c(g, x + d, y, r, INK, null); };
const smile = (g, x, y, r = 6) => { g.beginPath(); g.arc(x, y, r, .2, Math.PI - .2); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); };
const star5 = (g, x, y, r, fill) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * .45 : r; p.push([x + Math.cos(a) * k, y + Math.sin(a) * k]); } poly(g, p, fill); };

export const MOTIFS = {
  ball(g) { c(g, 0, 0, 28, '#fff'); poly(g, [[0, -10], [10, -3], [6, 9], [-6, 9], [-10, -3]], INK, null); for (const a of [0, 1, 2, 3, 4]) { const t = -Math.PI / 2 + a * 1.2566; poly(g, [[Math.cos(t) * 22, Math.sin(t) * 22], [Math.cos(t + .3) * 28, Math.sin(t + .3) * 28], [Math.cos(t - .3) * 28, Math.sin(t - .3) * 28]], INK, null); } c(g, 0, 0, 28, null); },
  boot(g) { poly(g, [[-18, -28], [2, -28], [4, 2], [26, 8], [28, 22], [-20, 22]], '#ff4d5e'); g.fillStyle = INK; for (const x of [-14, -2, 10, 22]) g.fillRect(x, 22, 4, 6); c(g, 30, -14, 9, '#fff'); },
  trophy(g) { poly(g, [[-20, -28], [20, -28], [16, 2], [6, 10], [6, 20], [16, 28], [-16, 28], [-6, 20], [-6, 10], [-16, 2]], '#ffd23f'); g.lineWidth = 4; g.strokeStyle = INK; g.beginPath(); g.arc(-22, -14, 9, Math.PI / 2, Math.PI * 1.5); g.stroke(); g.beginPath(); g.arc(22, -14, 9, -Math.PI / 2, Math.PI / 2); g.stroke(); star5(g, 0, -12, 8, '#fff'); },
  cone(g) { poly(g, [[0, -32], [18, 24], [-18, 24]], '#ff8a1f'); poly(g, [[-9, -4], [9, -4], [12, 8], [-12, 8]], '#fff', null); rect(g, -26, 22, 52, 8, 3, '#ff8a1f'); },
  target(g) { c(g, 0, 0, 30, '#fff'); c(g, 0, 0, 21, '#ff4d5e'); c(g, 0, 0, 12, '#fff'); c(g, 0, 0, 5, '#ff4d5e'); g.lineWidth = 4; g.strokeStyle = INK; g.beginPath(); g.moveTo(4, -4); g.lineTo(30, -30); g.stroke(); poly(g, [[30, -30], [22, -32], [32, -22]], '#ffd23f'); },
  medal(g) { poly(g, [[-16, -34], [-4, -34], [6, -6], [-6, -6]], '#2f7bff'); poly(g, [[16, -34], [4, -34], [-6, -6], [6, -6]], '#ff4d5e'); c(g, 0, 10, 20, '#ffd23f'); star5(g, 0, 10, 10, '#fff'); },
  plus(g) { rect(g, -30, -30, 60, 60, 12, '#fff'); g.fillStyle = INK; g.font = '800 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', -10, -8); g.fillText('×', 12, 12); },
  magnifier(g) { c(g, -6, -6, 20, '#d9f4ff'); g.lineWidth = 8; g.strokeStyle = INK; g.beginPath(); g.moveTo(8, 8); g.lineTo(28, 28); g.stroke(); g.fillStyle = INK; g.font = '800 22px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', -6, -5); },
  cube(g) { poly(g, [[0, -30], [28, -16], [0, -2], [-28, -16]], '#ffd500'); poly(g, [[-28, -16], [0, -2], [0, 32], [-28, 18]], '#18b54a'); poly(g, [[28, -16], [0, -2], [0, 32], [28, 18]], '#ff7a00'); g.lineWidth = 2; g.strokeStyle = INK; for (const k of [1, 2]) { g.beginPath(); g.moveTo(-28 + k * 28 / 3, -16 + k * 14 / 3); g.lineTo(-28 + k * 28 / 3, 18 + k * 14 / 3); g.stroke(); g.beginPath(); g.moveTo(28 - k * 28 / 3, -16 + k * 14 / 3); g.lineTo(28 - k * 28 / 3, 18 + k * 14 / 3); g.stroke(); g.beginPath(); g.moveTo(-28, -16 + k * 34 / 3); g.lineTo(0, -2 + k * 34 / 3); g.lineTo(28, -16 + k * 34 / 3); g.stroke(); } },
  sun(g) { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; poly(g, [[Math.cos(a - .15) * 22, Math.sin(a - .15) * 22], [Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a + .15) * 22, Math.sin(a + .15) * 22]], '#ffb800', null); } c(g, 0, 0, 22, '#ffd23f'); eyes(g, 0, -3); smile(g, 0, 4); },
  gem(g) { poly(g, [[-26, -10], [-14, -26], [14, -26], [26, -10], [0, 30]], '#3ddc84'); g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); g.moveTo(-26, -10); g.lineTo(26, -10); g.moveTo(-8, -26); g.lineTo(-12, -10); g.lineTo(0, 30); g.lineTo(12, -10); g.lineTo(8, -26); g.stroke(); },
  flame(g) { poly(g, [[0, -34], [14, -12], [24, 4], [20, 22], [0, 32], [-20, 22], [-24, 2], [-12, -6], [-6, -20]], '#ff7a00'); poly(g, [[0, -8], [10, 8], [8, 22], [0, 26], [-8, 22], [-10, 10]], '#ffd23f', null); },
  crown(g) { poly(g, [[-30, 20], [-30, -16], [-15, 0], [0, -26], [15, 0], [30, -16], [30, 20]], '#ffd23f'); for (const [x, col] of [[-15, '#ff4d5e'], [0, '#2f7bff'], [15, '#3ddc84']]) c(g, x, 10, 5, col, null); },
  star(g) { star5(g, 0, 2, 32, '#ffd23f'); eyes(g, 0, 0, 7, 3); smile(g, 0, 6, 5); },
  note(g) { g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.moveTo(-8, 18); g.lineTo(-8, -26); g.lineTo(22, -32); g.lineTo(22, 12); g.stroke(); c(g, -16, 18, 10, '#fff'); c(g, 14, 12, 10, '#fff'); },
  bell(g) { poly(g, [[0, -30], [16, -18], [20, 10], [28, 20], [-28, 20], [-20, 10], [-16, -18]], '#ffd23f'); c(g, 0, 26, 7, '#ff8a1f'); },
  cake(g) { rect(g, -26, -4, 52, 30, 6, '#ffd9e8'); rect(g, -26, -4, 52, 10, 5, '#ff6fb5'); for (const x of [-12, 0, 12]) { rect(g, x - 3, -24, 6, 20, 2, '#7cc4ff'); poly(g, [[x, -34], [x + 4, -26], [x - 4, -26]], '#ffd23f', null); } },
  mouse(g) { c(g, -18, -14, 12, '#c9c9d6'); c(g, 18, -14, 12, '#c9c9d6'); c(g, 0, 4, 24, '#c9c9d6'); eyes(g, 0, 0, 9, 3); c(g, 0, 10, 4, '#ff7aa2', null); rect(g, -10, -42, 20, 14, 7, '#ff4d5e'); },
  chick(g) { c(g, 0, 6, 26, '#ffe34f'); c(g, 0, -18, 16, '#ffe34f'); eyes(g, 0, -20, 6, 2.5); poly(g, [[-5, -14], [5, -14], [0, -6]], '#ff8a1f'); poly(g, [[16, 6], [30, 0], [22, 14]], '#ffd21f'); },
  cross(g) { rect(g, -30, -30, 60, 60, 8, '#3a3f66'); for (const [x, y] of [[0, -20], [-20, 0], [0, 0], [20, 0], [0, 20]]) rect(g, x - 9, y - 9, 18, 18, 3, '#ffd500', null); },
  swirl(g) { c(g, 0, 0, 30, '#fff'); g.lineWidth = 6; g.strokeStyle = '#ff7a00'; g.beginPath(); for (let t = 0; t < 14; t += .2) g.lineTo(Math.cos(t) * t * 2, Math.sin(t) * t * 2); g.stroke(); },
  corners(g) { rect(g, -30, -30, 60, 60, 8, '#3a3f66'); for (const [x, y] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) rect(g, x - 9, y - 9, 18, 18, 3, '#ffd500', null); g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, 0, 14, 0, 4.7); g.stroke(); },
  stopwatch(g) { rect(g, -6, -38, 12, 8, 3, '#ff4d5e'); c(g, 0, 4, 30, '#fff'); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = 2.5; g.strokeStyle = INK; g.beginPath(); g.moveTo(Math.cos(a) * 22, 4 + Math.sin(a) * 22); g.lineTo(Math.cos(a) * 26, 4 + Math.sin(a) * 26); g.stroke(); } g.lineWidth = 4; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -14); g.moveTo(0, 4); g.lineTo(12, 10); g.stroke(); c(g, 0, 4, 3, INK, null); },
  rocket(g) { poly(g, [[0, -36], [14, -14], [14, 18], [-14, 18], [-14, -14]], '#e8eef8'); poly(g, [[-14, 6], [-26, 22], [-14, 18]], '#ff4d5e'); poly(g, [[14, 6], [26, 22], [14, 18]], '#ff4d5e'); c(g, 0, -6, 7, '#7cc4ff'); poly(g, [[-8, 18], [8, 18], [0, 34]], '#ffb800', null); },
  flower(g) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c(g, Math.cos(a) * 18, Math.sin(a) * 18, 12, '#fff'); } c(g, 0, 0, 12, '#ffd23f'); eyes(g, 0, -2, 4, 2); },
  rainbow(g) { for (const [r, col] of [[32, '#ff4d5e'], [26, '#ff9a3d'], [20, '#ffd23f'], [14, '#3ddc84'], [8, '#2f7bff']]) { g.beginPath(); g.arc(0, 14, r, Math.PI, 0); g.lineWidth = 6.5; g.strokeStyle = col; g.stroke(); } c(g, -30, 18, 9, '#fff', null); c(g, 30, 18, 9, '#fff', null); },
  bulb(g) { c(g, 0, -8, 22, '#fff07a'); rect(g, -10, 12, 20, 16, 4, '#9aa3b8'); g.lineWidth = 3; g.strokeStyle = INK; for (const a of [-2.4, -1.57, -.7]) { g.beginPath(); g.moveTo(Math.cos(a) * 28, -8 + Math.sin(a) * 28); g.lineTo(Math.cos(a) * 36, -8 + Math.sin(a) * 36); g.stroke(); } eyes(g, 0, -10, 6, 2.5); smile(g, 0, -4, 4); },
  mic(g) { rect(g, -12, -32, 24, 34, 12, '#d2d6e4'); g.lineWidth = 2; g.strokeStyle = INK; for (const y of [-22, -14, -6]) { g.beginPath(); g.moveTo(-10, y); g.lineTo(10, y); g.stroke(); } rect(g, -4, 2, 8, 26, 3, '#ff6fb5'); star5(g, 22, -24, 8, '#ffd23f'); },
  house(g) { poly(g, [[-26, -2], [0, -28], [26, -2]], '#ff4d5e'); rect(g, -20, -4, 40, 32, 3, '#fff3d6'); rect(g, -6, 10, 12, 18, 3, '#9b6a3f'); c(g, 0, -10, 5, '#7cc4ff'); },
  cat(g) { poly(g, [[-26, -10], [-20, -34], [-6, -20]], '#ffb066'); poly(g, [[26, -10], [20, -34], [6, -20]], '#ffb066'); c(g, 0, 2, 26, '#ffb066'); eyes(g, 0, -2, 9, 3.5); c(g, 0, 8, 3, '#ff7aa2', null); g.lineWidth = 2; g.strokeStyle = INK; for (const s of [-1, 1]) for (const dy of [6, 12]) { g.beginPath(); g.moveTo(s * 10, dy + 2); g.lineTo(s * 30, dy); g.stroke(); } },
  paw(g) { c(g, 0, 12, 16, '#ff9cc6'); for (const [x, y] of [[-18, -8], [-6, -20], [8, -20], [20, -8]]) c(g, x, y, 8, '#ff9cc6'); },
  balloon(g) { for (const [x, y, col] of [[-12, -6, '#ff3b4e'], [12, -10, '#2f7bff'], [0, 4, '#ffd21f']]) { g.beginPath(); g.ellipse(x, y, 14, 17, 0, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.moveTo(x, y + 17); g.lineTo(0, 34); g.stroke(); } },
  blocks(g) { for (const [l, x, y, col] of [['A', -16, -12, '#ff4d5e'], ['E', 16, -12, '#2f7bff'], ['I', 0, 16, '#3ddc84']]) { rect(g, x - 14, y - 14, 28, 28, 6, col); g.fillStyle = '#fff'; g.font = '800 20px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, x, y + 1); } },
  letterO(g) { g.lineWidth = 12; g.strokeStyle = '#ff5c9a'; g.beginPath(); g.ellipse(0, 0, 20, 26, 0, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.ellipse(0, 0, 26, 32, 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(0, 0, 14, 20, 0, 0, 7); g.stroke(); star5(g, 24, -26, 8, '#ffd23f'); },
  planet(g) { c(g, 0, 0, 20, '#b78cff'); g.lineWidth = 5; g.strokeStyle = '#ffd23f'; g.beginPath(); g.ellipse(0, 0, 34, 10, -.3, 0, 7); g.stroke(); c(g, -6, -6, 4, '#d2b8ff', null); },
  bolt(g) { poly(g, [[6, -34], [-18, 4], [-2, 4], [-8, 34], [18, -6], [2, -6]], '#ffd23f'); },
  dino(g) { poly(g, [[-30, 20], [-20, -4], [0, -8], [10, -26], [26, -24], [28, -14], [16, -10], [16, 20], [8, 20], [6, 8], [-10, 8], [-12, 20]], '#3ddc84'); c(g, 18, -20, 2.5, INK, null); for (const x of [-18, -8, 2]) poly(g, [[x, -6], [x + 5, -14], [x + 10, -7]], '#ffd23f'); },
  robot(g) { rect(g, -22, -24, 44, 34, 8, '#c9d3ea'); c(g, -9, -8, 6, '#7cf9ff'); c(g, 9, -8, 6, '#7cf9ff'); rect(g, -10, 2, 20, 4, 2, INK, null); rect(g, -16, 12, 32, 20, 5, '#9aa3b8'); g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, -34); g.stroke(); c(g, 0, -36, 4, '#ff4d5e'); },
  fish(g) { g.beginPath(); g.ellipse(-4, 0, 24, 16, 0, 0, 7); g.fillStyle = '#ff8a1f'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); poly(g, [[18, 0], [32, -14], [32, 14]], '#ff8a1f'); g.fillStyle = '#fff'; g.fillRect(-12, -15, 6, 30); c(g, -16, -4, 3, INK, null); },
  icecream(g) { poly(g, [[-14, 0], [14, 0], [0, 34]], '#e0a060'); c(g, 0, -10, 16, '#ff9cc6'); c(g, -8, -20, 10, '#fff3d6'); c(g, 4, -26, 4, '#ff4d5e'); },
  moon(g) { g.beginPath(); g.arc(0, 0, 28, 0.6, Math.PI * 2 - 0.6); g.arc(14, 0, 22, Math.PI * 2 - 1.2, 1.2, true); g.closePath(); g.fillStyle = '#fff07a'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); c(g, -10, -4, 3, INK, null); },
  kite(g) { poly(g, [[0, -32], [20, -6], [0, 18], [-20, -6]], '#ff4d5e'); g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); g.moveTo(0, -32); g.lineTo(0, 18); g.moveTo(-20, -6); g.lineTo(20, -6); g.moveTo(0, 18); g.quadraticCurveTo(10, 28, 0, 36); g.stroke(); },
  shark(g) { poly(g, [[-32, 6], [-10, -6], [-2, -26], [6, -8], [30, 0], [10, 12], [-32, 10]], '#7c9bc4'); c(g, 18, -1, 2.5, INK, null); poly(g, [[8, 6], [20, 6], [14, 9]], '#fff', null); },
  volcano(g) { poly(g, [[-32, 28], [-10, -14], [10, -14], [32, 28]], '#9b6a3f'); poly(g, [[-10, -14], [10, -14], [6, -4], [-6, -4]], '#ff4d5e'); for (const [x, y] of [[-6, -26], [6, -30], [0, -36]]) c(g, x, y, 5, '#ff8a1f', null); },
  butterfly(g) { for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 14, -10, 14, 16, s * .4, 0, 7); g.fillStyle = '#b78cff'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.ellipse(s * 12, 14, 10, 12, -s * .4, 0, 7); g.fillStyle = '#ff9cc6'; g.fill(); g.stroke(); } rect(g, -4, -20, 8, 42, 4, INK, null); },
  unicorn(g) { c(g, 0, 6, 24, '#fff'); poly(g, [[-4, -16], [4, -16], [0, -38]], '#ffd23f'); poly(g, [[-20, -8], [-12, -26], [-6, -12]], '#fff'); for (const [x, y, col] of [[18, -8, '#ff9cc6'], [22, 4, '#b78cff'], [20, 16, '#7cc4ff']]) c(g, x, y, 7, col, null); eyes(g, -4, 4, 7, 2.5); c(g, -4, 14, 3, '#ff9cc6', null); },
  heart(g) { g.save(); g.scale(.62, .62); shapePath(g, 'heart', 46); g.restore(); g.fillStyle = '#ff4d6d'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); eyes(g, 0, -4, 7, 3); smile(g, 0, 2, 5); },
  strawberry(g) { poly(g, [[-22, -10], [22, -10], [14, 14], [0, 30], [-14, 14]], '#ff4d5e'); poly(g, [[-14, -10], [-6, -24], [0, -14], [6, -24], [14, -10]], '#3ddc84'); g.fillStyle = '#fff3a0'; for (const [x, y] of [[-10, 0], [6, -2], [-2, 10], [10, 10], [0, 20]]) g.fillRect(x, y, 3, 4); },
  shell(g) { g.beginPath(); g.moveTo(0, 26); g.arc(0, 4, 28, Math.PI, 0); g.closePath(); g.fillStyle = '#ffc4a8'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); for (const a of [-2.6, -2.1, -1.57, -1.05, -.55]) { g.beginPath(); g.moveTo(0, 26); g.lineTo(Math.cos(a) * 28, 4 + Math.sin(a) * 28); g.stroke(); } },
  carrot(g) { for (const a of [-.45, 0, .45]) { g.save(); g.translate(-12, -18); g.rotate(a - .7); g.beginPath(); g.ellipse(0, -14, 6, 15, 0, 0, 7); g.fillStyle = '#3ddc84'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.restore(); } poly(g, [[-22, -16], [-6, -26], [26, 30]], '#ff8a1f'); g.lineWidth = 2.5; g.strokeStyle = INK; for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(-10 + k * 9, -10 + k * 12); g.lineTo(-4 + k * 9, -13 + k * 12); g.stroke(); } },
  brush(g) { rect(g, -30, -22, 60, 24, 10, '#c98a4b'); c(g, 0, -10, 6, '#e0aa70', null); g.fillStyle = INK; for (let x = -24; x <= 24; x += 8) g.fillRect(x - 2, 2, 4, 14); for (const [x, y, r] of [[-26, 24, 6], [4, 28, 5], [28, 20, 7]]) star5(g, x, y, r, '#fff7a8'); },
  horseshoe(g) { g.lineCap = 'butt'; g.beginPath(); g.arc(0, 4, 24, -Math.PI * .15, Math.PI * 1.15); g.lineWidth = 18; g.strokeStyle = INK; g.stroke(); g.lineWidth = 12; g.strokeStyle = '#ffd23f'; g.stroke(); g.fillStyle = INK; for (let i = 0; i < 6; i++) { const a = Math.PI * (-.05 + i * .22); c(g, Math.cos(a) * 24, 4 + Math.sin(a) * 24, 2, INK, null); } star5(g, 0, -4, 8, '#fff'); },
  ribbon(g) { for (const d of [-1, 1]) poly(g, [[0, -6], [d * 28, -22], [d * 28, 10]], '#ff6fb5'); poly(g, [[-4, 0], [-14, 30], [-4, 24]], '#ff6fb5'); poly(g, [[4, 0], [14, 30], [4, 24]], '#ff6fb5'); c(g, 0, -6, 8, '#ff9cc6'); },
  cupcake(g) { poly(g, [[-22, 0], [22, 0], [16, 30], [-16, 30]], '#ff9cc6'); g.lineWidth = 2.5; g.strokeStyle = '#fff'; for (const x of [-10, 0, 10]) { g.beginPath(); g.moveTo(x, 3); g.lineTo(x * .8, 27); g.stroke(); } g.beginPath(); g.moveTo(-26, 2); g.bezierCurveTo(-30, -34, 30, -34, 26, 2); g.closePath(); g.fillStyle = '#f2b061'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); for (const [x, y, a, col] of [[-12, -10, .5, '#ff3b4e'], [0, -18, -.4, '#2f7bff'], [11, -9, .9, '#2fc45a'], [-3, -6, 1.6, '#ffd21f'], [7, -20, .2, '#9b59ff']]) { g.save(); g.translate(x, y); g.rotate(a); rect(g, -5, -1.6, 10, 3.2, 1.6, col, null); g.restore(); } c(g, 0, -27, 5, '#ff3b4e'); },
  whisk(g) { g.save(); g.rotate(-.5); rect(g, -5, 6, 10, 30, 5, '#ff6fb5'); g.lineWidth = 3.5; g.strokeStyle = '#7d8494'; for (const k of [-1, -.4, .4, 1]) { g.beginPath(); g.moveTo(0, 7); g.bezierCurveTo(k * 22, -2, k * 18, -32, 0, -36); g.stroke(); } g.restore(); },
  plate(g) { c(g, 0, 4, 30, '#fff'); c(g, 0, 4, 20, null, '#9fd8f5', 3); rect(g, -40, -14, 7, 36, 3.5, '#c7ccd6'); rect(g, 33, -14, 7, 36, 3.5, '#c7ccd6'); for (const x of [-40, -37.5, -35]) { g.fillStyle = '#c7ccd6'; g.fillRect(x, -26, 2, 12); } c(g, 36.5, -20, 6, '#d9dde5'); c(g, -7, 0, 3, INK, null); c(g, 7, 0, 3, INK, null); smile(g, 0, 6, 6); },
  apron(g) { poly(g, [[-13, -28], [13, -28], [13, -8], [24, 30], [-24, 30], [-13, -8]], '#fff'); g.lineWidth = 4; g.strokeStyle = '#ff5c9a'; g.beginPath(); g.moveTo(-13, -28); g.quadraticCurveTo(0, -46, 13, -28); g.stroke(); g.beginPath(); g.moveTo(-17, -6); g.lineTo(17, -6); g.stroke(); for (const [x, y, col] of [[-6, -18, '#ff5c7a'], [6, 8, '#6fa8ff'], [-10, 16, '#ffc531'], [10, 22, '#ff5c7a'], [0, -2, '#ffc531']]) { for (let k = 0; k < 5; k++) { const a = k * 1.2566; c(g, x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.4, col, null); } c(g, x, y, 1.6, '#fff4b0', null); } },
  oven(g) { rect(g, -30, -12, 46, 42, 6, '#eef0f5'); rect(g, -25, -2, 36, 26, 4, '#ffb04a'); c(g, -18, -7, 2.5, '#8a90a0', null); c(g, -10, -7, 2.5, '#8a90a0', null); c(g, 10, -7, 2.5, '#ff3b4e', null); g.lineWidth = 2; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(-20, 8); g.lineTo(6, 8); g.stroke(); for (const x of [-15, -3]) { g.beginPath(); g.moveTo(x - 5, 14); g.bezierCurveTo(x - 6, 6, x + 6, 6, x + 5, 14); g.closePath(); g.fillStyle = '#c98a3d'; g.fill(); } c(g, 26, -18, 14, '#ecebf2'); c(g, 26, -34, 6, '#ecebf2'); c(g, 26, -14, 11, '#f3cdb2'); g.lineWidth = 2; g.strokeStyle = INK; for (const d of [-1, 1]) { g.beginPath(); g.arc(26 + d * 4.5, -16, 2.2, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } g.beginPath(); g.arc(26, -10, 3.5, .2, Math.PI - .2); g.stroke(); c(g, 15, -10, 2, '#fffaf0', '#c9c2b8', 1); c(g, 37, -10, 2, '#fffaf0', '#c9c2b8', 1); },
  horse(g) { for (const [x, y] of [[-4, -36], [8, -34]]) poly(g, [[x - 7, y + 12], [x, y - 8], [x + 7, y + 12]], '#fff'); g.beginPath(); g.ellipse(4, -4, 22, 30, -.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.ellipse(18, 20, 17, 13, -.5, 0, 7); g.fillStyle = '#ffc4d0'; g.fill(); g.stroke(); c(g, 14, 22, 2.5, INK, null); c(g, 23, 17, 2.5, INK, null); for (const [x, y, col] of [[-20, -28, '#d6dbe6'], [-24, -12, '#fff'], [-26, 4, '#d6dbe6'], [-24, 20, '#fff']]) c(g, x, y, 9, col, INK, 2.5); c(g, 0, -10, 6, '#4a3326'); c(g, -2, -12, 2, '#fff', null); },
  starfish(g) { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 14 : 32; p.push([Math.cos(a) * k, Math.sin(a) * k + 2]); } poly(g, p, '#ff9a3d'); eyes(g, 0, 0, 6, 2.5); smile(g, 0, 5, 4); },
};
for (const t of 'rbqknp') MOTIFS['piece-' + t] = g => drawPiece(g, t, true, 0, 0, 78, { face: true });

/** Dibuja la pegatina centrada en (cx, cy). size = diámetro aproximado. */
export function drawSticker(g, st, cx, cy, size, opts = {}) {
  const r = size / 2;
  g.save(); g.translate(cx, cy);
  if (opts.rot) g.rotate(opts.rot);
  if (opts.locked) {
    shapePath(g, st.shape, r * .92); g.fillStyle = opts.dark ? 'rgba(255,255,255,.14)' : 'rgba(110,80,40,.10)'; g.fill();
    g.setLineDash([6, 6]); g.lineWidth = 3; g.strokeStyle = opts.dark ? 'rgba(255,255,255,.45)' : 'rgba(110,80,40,.4)'; g.stroke(); g.setLineDash([]);
    g.fillStyle = opts.dark ? 'rgba(255,255,255,.55)' : 'rgba(110,80,40,.45)'; g.font = `800 ${r * .7}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, r * .04);
    g.restore(); return;
  }
  // sombra y borde blanco troquelado
  g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = r * .14; g.shadowOffsetY = r * .06;
  shapePath(g, st.shape, r); g.fillStyle = '#fff'; g.fill(); g.restore();
  shapePath(g, st.shape, r * .86);
  const gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
  gr.addColorStop(0, st.bg[0]); gr.addColorStop(1, st.bg[1]);
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  // motivo
  g.save(); g.scale(r / 50 * .82, r / 50 * .82); g.lineJoin = 'round'; g.lineCap = 'round';
  try { (MOTIFS[st.motif] || MOTIFS.star)(g); } catch { /* motivo roto: se queda el fondo */ }
  g.restore();
  // brillo
  g.globalAlpha = .28; g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(-r * .3, -r * .45, r * .45, r * .2, -.5, 0, 7); g.fill();
  g.restore();
  g.restore();
}
