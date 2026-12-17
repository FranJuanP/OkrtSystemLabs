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
 * En vertical (cine-formato.js) va compacto: 6 líneas como mucho (5 en el
 * teléfono en horizontal), a 12 px o más, encima o debajo del marcador (o como hoja inferior); al girar el
 * dispositivo se repinta entero en el modo nuevo, sin volver a escribirse.
 */
import { registerBeforeFrame, aPantalla, sinMovimiento, RISK_HEX, FOV_CAMARA } from './engine.js';
import { franjas } from './cine-plano.js';
import { formato } from './cine-formato.js';
import { ahoraCine } from './cine.js';
import {
  incidencia, textoPlano, ritmoEscritura, colocar, crearSecuencia, filasPanel,
} from './cine-incidencia.js';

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

/** 'lado' o 'vertical' y las líneas máximas, según la vista de ahora (cine-formato.js). */
function vistaPanel() {
  const f = formato(innerWidth, innerHeight, FOV_CAMARA);
  return { modo: f.panel, maxFilas: f.maxFilas, clave: f.panel + ':' + f.maxFilas };
}

/** Rellena el panel; devuelve la lista de nodos de texto a escribir. */
function pintar(c, col, vp) {
  panel.replaceChildren();
  panel.style.setProperty('--ci-color', col);
  panel.classList.toggle('ci-compacto', Number.isFinite(vp.maxFilas));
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
  const CLASE = { cab: 'ci-cab', resumen: 'ci-resumen', pie: 'ci-pie', aviso: 'ci-pie ci-aviso' };
  // La antigüedad del suceso va aparte de los datos (filasPanel); en ámbar si pasa de 72 h.
  for (const f of filasPanel(c, vp.maxFilas)) {
    if (f.tipo !== 'dato') { fila(CLASE[f.tipo], f.texto); continue; }
    const { k, v, cls } = f;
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
  // Al girar el dispositivo cambia el modo: se repinta entero (ya escrito).
  if (actual.clave !== vistaPanel().clave) { repintar(); return; }
  const tam = { w: panel.offsetWidth, h: panel.offsetHeight };
  if (!tam.w || !tam.h) return;
  const c = colocar({ marcador: m, tam, vista: vista(), rotulo: rectRotulo(), lado: actual.lado, modo: actual.modo });
  panel.classList.toggle('ci-hoja', c.lado === 'hoja');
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
  const vp = vistaPanel();
  const nodos = pintar(c, col, vp);
  linea.style.setProperty('--ci-color', col);
  actual = { suceso, lado: null, modo: vp.modo, clave: vp.clave, contenido: c, col };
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

/** Repinta el panel abierto en el modo de la vista de ahora, con el texto entero. */
function repintar() {
  if (!actual) return;
  clearTimeout(escritura);
  const vp = vistaPanel();
  actual.modo = vp.modo; actual.clave = vp.clave;
  actual.lado = null;
  for (const n of pintar(actual.contenido, actual.col, vp)) n.t.data = n.texto;
  escrito = true;
  situar();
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
    /** 'lado' | 'vertical', y dónde ha quedado ('der', 'izq', 'debajo', 'encima', 'hoja'). */
    modo: actual ? actual.modo : null,
    lado: actual ? actual.lado : null,
    id: actual && actual.suceso ? actual.suceso.id : null,
  };
}
window.__AETHER_INCIDENCIA__ = Object.freeze({ get estado() { return estadoIncidencia(); } });
