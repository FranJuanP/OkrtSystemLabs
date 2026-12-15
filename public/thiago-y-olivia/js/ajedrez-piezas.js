// Piezas de ajedrez dibujadas con vectores (sin fuentes: los símbolos Unicode
// cambian mucho entre iPad y Android). drawPiece(g, 'q', true, cx, cy, size).
// Con face=true la pieza lleva ojos y sonrisa (los personajes de las lecciones).

const PAL = {
  w: { fill: '#fffaf0', shade: '#e8dcc4', line: '#2b2340' },
  b: { fill: '#3a3f66', shade: '#262a4a', line: '#0e1024' },
};

function path(g, pts, s, x, y) {
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(x + px * s, y + py * s) : g.moveTo(x + px * s, y + py * s)));
  g.closePath();
}

export function drawPiece(g, type, white, cx, cy, size, opts = {}) {
  const c = opts.tint ? { fill: opts.tint, shade: opts.shade || opts.tint, line: '#2b2340' } : PAL[white ? 'w' : 'b'];
  const s = size, x = cx, y = cy + s * 0.42; // y = base de la pieza
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = Math.max(1.5, s * 0.045);
  g.strokeStyle = c.line;
  const grad = g.createLinearGradient(x - s * .35, 0, x + s * .35, 0);
  grad.addColorStop(0, c.fill); grad.addColorStop(1, c.shade);
  g.fillStyle = grad;
  const fs = () => { g.fill(); g.stroke(); };
  // peana común
  const base = (w = .62) => {
    g.beginPath(); g.ellipse(x, y - s * .05, s * w / 2, s * .085, 0, 0, Math.PI * 2); fs();
    path(g, [[-w / 2 + .04, -.06], [w / 2 - .04, -.06], [w / 2 - .1, -.16], [-w / 2 + .1, -.16]], s, x, y); fs();
  };
  let faceY = -.42;
  switch (type) {
    case 'p':
      base(.56);
      path(g, [[-.14, -.16], [.14, -.16], [.08, -.42], [-.08, -.42]], s, x, y); fs();
      g.beginPath(); g.ellipse(x, y - s * .44, s * .17, s * .05, 0, 0, Math.PI * 2); fs();
      g.beginPath(); g.arc(x, y - s * .6, s * .15, 0, Math.PI * 2); fs();
      faceY = -.6; break;
    case 'r':
      base(.64);
      path(g, [[-.2, -.16], [.2, -.16], [.17, -.58], [-.17, -.58]], s, x, y); fs();
      path(g, [[-.25, -.58], [.25, -.58], [.25, -.78], [.15, -.78], [.15, -.7], [.05, -.7], [.05, -.78], [-.05, -.78], [-.05, -.7], [-.15, -.7], [-.15, -.78], [-.25, -.78]], s, x, y); fs();
      faceY = -.42; break;
    case 'b':
      base(.6);
      path(g, [[-.12, -.16], [.12, -.16], [.08, -.36], [-.08, -.36]], s, x, y); fs();
      g.beginPath(); g.ellipse(x, y - s * .55, s * .17, s * .23, 0, 0, Math.PI * 2); fs();
      g.beginPath(); g.moveTo(x + s * .02, y - s * .7); g.lineTo(x + s * .1, y - s * .56); g.stroke();
      g.beginPath(); g.arc(x, y - s * .82, s * .055, 0, Math.PI * 2); fs();
      faceY = -.52; break;
    case 'n':
      base(.62);
      path(g, [[-.2, -.16], [.22, -.16], [.2, -.42], [.12, -.6], [.02, -.8], [-.08, -.78], [-.06, -.7], [-.26, -.56], [-.32, -.44], [-.26, -.38], [-.12, -.44], [-.04, -.46], [-.2, -.24]], s, x, y); fs();
      g.beginPath(); g.moveTo(x + s * .02, y - s * .78); g.quadraticCurveTo(x + s * .26, y - s * .62, x + s * .2, y - s * .3); g.stroke();
      g.fillStyle = c.line; g.beginPath(); g.arc(x - s * .1, y - s * .6, s * .035, 0, 7); g.fill();
      g.beginPath(); g.arc(x - s * .27, y - s * .47, s * .02, 0, 7); g.fill();
      faceY = null; break;
    case 'q':
      base(.66);
      path(g, [[-.18, -.16], [.18, -.16], [.27, -.66], [.14, -.5], [.07, -.72], [0, -.52], [-.07, -.72], [-.14, -.5], [-.27, -.66]], s, x, y); fs();
      for (const px of [-.27, -.07, .07, .27]) { g.beginPath(); g.arc(x + px * s, y - s * (Math.abs(px) > .2 ? .7 : .76), s * .045, 0, 7); g.fillStyle = '#ffd23f'; g.fill(); g.stroke(); }
      g.beginPath(); g.ellipse(x, y - s * .2, s * .2, s * .04, 0, 0, Math.PI * 2); g.fillStyle = grad; fs();
      faceY = -.38; break;
    case 'k':
      base(.66);
      path(g, [[-.18, -.16], [.18, -.16], [.22, -.62], [-.22, -.62]], s, x, y); fs();
      g.beginPath(); g.ellipse(x, y - s * .63, s * .24, s * .06, 0, 0, Math.PI * 2); fs();
      path(g, [[-.035, -.68], [.035, -.68], [.035, -.76], [.09, -.76], [.09, -.82], [.035, -.82], [.035, -.9], [-.035, -.9], [-.035, -.82], [-.09, -.82], [-.09, -.76], [-.035, -.76]], s, x, y);
      g.fillStyle = '#ffd23f'; fs();
      faceY = -.42; break;
  }
  if (opts.face && faceY !== null) {
    g.fillStyle = '#1d2340';
    for (const dx of [-.07, .07]) { g.beginPath(); g.arc(x + dx * s, y + faceY * s, s * .032, 0, 7); g.fill(); }
    g.fillStyle = '#fff';
    for (const dx of [-.06, .08]) { g.beginPath(); g.arc(x + dx * s, y + (faceY - .012) * s, s * .011, 0, 7); g.fill(); }
    g.strokeStyle = '#1d2340'; g.lineWidth = Math.max(1, s * .022);
    g.beginPath(); g.arc(x, y + (faceY + .04) * s, s * .055, .2, Math.PI - .2); g.stroke();
    g.fillStyle = 'rgba(255,110,140,.45)';
    for (const dx of [-.12, .12]) { g.beginPath(); g.arc(x + dx * s, y + (faceY + .045) * s, s * .03, 0, 7); g.fill(); }
  }
  g.restore();
}
