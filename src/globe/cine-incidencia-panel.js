/**
 * AETHER Globe · panel de incidencia del modo CINE (DOM).
 *
 * Escucha el contrato de cine.js: «cine:despegue» lo pliega (antes de que
 * la cámara se mueva) y «cine:llegada» lo abre 0,8 s después, junto al
 * marcador del suceso, con su línea guía con codo. Escribe el texto a
 * ~25 ms por carácter (2,5 s como mucho) con un cursor que parpadea; con
 * prefers-reduced-motion sale entero, sin escritura ni cursor. Una región
 * aria-live="polite" lleva el texto completo. Sigue al marcador mientras
 * la cámara deriva. El contenido y la colocación son de cine-incidencia.js.
 */
import { registerBeforeFrame, aPantalla, sinMovimiento, RISK_HEX } from './engine.js';
import { franjas } from './cine-plano.js';
import { ahoraCine } from './cine.js';
import { incidencia, textoPlano, ritmoEscritura, colocar, crearSecuencia } from './cine-incidencia.js';

const SVG = 'http://www.w3.org/2000/svg';
let panel = null, linea = null, vivo = null;
let actual = null;       // { suceso, lado }
let escritura = null;    // temporizador de la escritura
let escrito = false;     // el texto entero ya está en el panel

function montar() {
  if (panel) return;
  panel = document.createElement('section');
  panel.id = 'cine-incidencia';
  panel.setAttribute('aria-hidden', 'true');
  linea = document.createElementNS(SVG, 'svg');
  linea.id = 'cine-incidencia-linea';
  linea.setAttribute('aria-hidden', 'true');
  linea.appendChild(document.createElementNS(SVG, 'polyline'));
  vivo = document.createElement('div');
  vivo.id = 'cine-incidencia-vivo';
  vivo.className = 'solo-lectores';
  vivo.setAttribute('aria-live', 'polite');
  document.body.append(linea, panel, vivo);
}

function color(suceso) {
  const r = suceso && (suceso.rotulo || (suceso.marca && { color: suceso.marca.color }));
  if (r && r.color) return r.color;
  if (suceso && suceso.punto && suceso.punto.color) return suceso.punto.color;
  return RISK_HEX[suceso && suceso.severity] || '#00FFC8';
}

/** Rellena el panel; devuelve la lista de nodos de texto a escribir. */
function pintar(c, col) {
  panel.replaceChildren();
  panel.style.setProperty('--ci-color', col);
  const nodos = [];
  const fila = (cls, texto) => {
    const el = document.createElement('div');
    el.className = cls;
    const t = document.createTextNode('');
    el.appendChild(t);
    panel.appendChild(el);
    nodos.push({ t, texto });
    return el;
  };
  fila('ci-cab', c.cabecera);
  const filas = c.lineas.map(([k, v]) => [k, v, 'ci-linea']);
  // La antigüedad del suceso, aparte de los datos; en ámbar si pasa de 72 h.
  if (c.edad) filas.push(['ÚLTIMO DATO', c.edad.texto, 'ci-linea ci-edad' + (c.edad.viejo ? ' ci-viejo' : '')]);
  for (const [k, v, cls] of filas) {
    const el = document.createElement('div');
    el.className = cls;
    const kk = document.createElement('span'); kk.className = 'ci-k';
    const vv = document.createElement('span'); vv.className = 'ci-v';
    const tk = document.createTextNode(''), tv = document.createTextNode('');
    kk.appendChild(tk); vv.appendChild(tv);
    el.append(kk, vv);
    panel.appendChild(el);
    // Espacio duro: el de al lado del valor no se pierde en el flex.
    nodos.push({ t: tk, texto: k + ' ···\u00a0' }, { t: tv, texto: v });
  }
  if (c.resumen) fila('ci-resumen', c.resumen);
  fila('ci-pie', c.pie);
  if (c.aviso) fila('ci-pie ci-aviso', '▲ ' + c.aviso);
  return nodos;
}

function escribir(nodos) {
  clearTimeout(escritura);
  escrito = false;
  const cursor = document.createElement('span');
  cursor.className = 'ci-cursor';
  cursor.textContent = '▌';
  if (sinMovimiento()) {
    for (const n of nodos) n.t.data = n.texto;
    escrito = true;
    return;
  }
  const total = nodos.reduce((s, n) => s + n.texto.length, 0);
  const paso = ritmoEscritura(total);
  let i = 0, j = 0;
  const t0 = performance.now();
  let escritos = 0;
  const tic = () => {
    // Por tiempo, no por tic: si el navegador va lento, no se alarga.
    const deben = Math.min(total, Math.floor((performance.now() - t0) / paso) + 1);
    while (escritos < deben && i < nodos.length) {
      const n = nodos[i];
      const falta = n.texto.length - j;
      const toma = Math.min(falta, deben - escritos);
      j += toma; escritos += toma;
      n.t.data = n.texto.slice(0, j);
      n.t.parentNode.appendChild(cursor);
      if (j >= n.texto.length) { i++; j = 0; }
    }
    if (i < nodos.length) escritura = setTimeout(tic, Math.max(16, paso));
    else { const ult = nodos[nodos.length - 1]; if (ult) ult.t.parentNode.appendChild(cursor); escrito = true; }
  };
  tic();
}

function vista() {
  return { ancho: innerWidth, alto: innerHeight, franja: franjas(innerWidth, innerHeight) };
}
function rectRotulo() {
  const r = document.getElementById('cine-rotulo');
  if (!r) return null;
  const q = r.getBoundingClientRect();
  return q.width && q.height ? { x: q.left, y: q.top, w: q.width, h: q.height } : null;
}

/** Coloca el panel y la línea junto al marcador del suceso actual. */
function situar() {
  if (!actual || !panel.classList.contains('abierto')) return;
  const m = aPantalla(actual.suceso.lat, actual.suceso.lng);
  if (!m) return;
  const tam = { w: panel.offsetWidth, h: panel.offsetHeight };
  if (!tam.w || !tam.h) return;
  const c = colocar({ marcador: m, tam, vista: vista(), rotulo: rectRotulo(), lado: actual.lado });
  actual.lado = c.lado;
  actual.marcador = m;
  panel.style.transform = `translate(${c.x}px, ${c.y}px)`;
  linea.firstChild.setAttribute('points', c.codo.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '));
}

function abrir(suceso) {
  if (!document.body.classList.contains('modo-cine') || !suceso) return;
  montar();
  const c = incidencia(suceso, { ahora: ahoraCine(), lectura: suceso.lectura });
  const col = color(suceso);
  const nodos = pintar(c, col);
  linea.style.setProperty('--ci-color', col);
  actual = { suceso, lado: null };
  panel.classList.add('abierto');
  linea.classList.add('abierto');
  panel.setAttribute('aria-hidden', 'false');
  vivo.textContent = textoPlano(c);
  // Con el texto completo dentro, para medir y colocar desde el principio.
  for (const n of nodos) n.t.data = n.texto;
  situar();
  for (const n of nodos) n.t.data = '';
  escribir(nodos);
}

function plegar() {
  clearTimeout(escritura);
  escrito = false;
  if (!panel) return;
  panel.classList.remove('abierto');
  linea.classList.remove('abierto');
  panel.setAttribute('aria-hidden', 'true');
  actual = null;
}

const secuencia = crearSecuencia({ abrir, plegar });
addEventListener('cine:despegue', (e) => secuencia.despegue(e.detail));
addEventListener('cine:llegada', (e) => secuencia.llegada(e.detail && e.detail.suceso));
addEventListener('cine:fin', () => secuencia.fin());
registerBeforeFrame(situar);

/** Diagnóstico (e2e): estado del panel y dónde está el marcador. */
export function estadoIncidencia() {
  return {
    abierto: !!(panel && panel.classList.contains('abierto')),
    escrito,
    pendiente: secuencia.pendiente,
    marcador: actual && actual.marcador ? { x: actual.marcador.x, y: actual.marcador.y } : null,
    id: actual && actual.suceso ? actual.suceso.id : null,
  };
}
window.__AETHER_INCIDENCIA__ = Object.freeze({ get estado() { return estadoIncidencia(); } });
