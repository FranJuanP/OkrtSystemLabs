/**
 * AETHER Globe · piezas de interfaz comunes a las capas en vivo
 * (Ciberamenazas, Incendios y el modo de vista).
 *
 * Los controles van en su propio bloque, arriba a la derecha (#capas-vivas),
 * y no en #arc-controls: una fila más allí empuja los filtros de arcos
 * encima del bloque PRIORITARIOS (ver eventos-capa.js).
 *
 * Todo texto que llega de una fuente se escribe con textContent y toda URL
 * pasa por safeUrl: aquí no se construye HTML con cadenas.
 */
import { safeUrl } from '../core/escape.js';

/**
 * El globo escucha el ratón y el táctil en `window` y solo ignora sus
 * propios paneles. Sin esto, un clic en un hueco de un panel nuestro
 * abriría el país que hay detrás, arrastrar giraría el globo y la rueda,
 * en vez de desplazar el panel, haría zoom.
 */
export function aislarDelGlobo(el) {
  for (const tipo of ['click', 'mousedown', 'wheel', 'touchstart', 'touchmove', 'touchend']) {
    el.addEventListener(tipo, (e) => e.stopPropagation(), { passive: true });
  }
}

/** El bloque de controles, creado la primera vez que se pide. */
export function hostCapas() {
  let el = document.getElementById('capas-vivas');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'capas-vivas';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Capas en vivo');
  const t = document.createElement('div');
  t.className = 'arc-ctrl-label';
  t.textContent = '// CAPAS EN VIVO';
  const fila = document.createElement('div');
  fila.className = 'cv-fila';
  el.append(t, fila);
  aislarDelGlobo(el);
  (document.getElementById('hud') || document.body).appendChild(el);
  return el;
}

/**
 * Un botón conmutable en el bloque de capas. `orden` fija la posición
 * aunque los módulos se carguen en otro orden.
 */
export function botonCapa({ id, texto, titulo, orden = 0, alPulsar }) {
  const fila = hostCapas().querySelector('.cv-fila');
  const b = document.createElement('button');
  b.id = id;
  b.type = 'button';
  b.className = 'arc-fbtn cv-btn';
  b.title = titulo;
  b.textContent = texto;
  b.dataset.orden = String(orden);
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); alPulsar(b); });
  const despues = [...fila.children].find((c) => Number(c.dataset.orden) > orden);
  fila.insertBefore(b, despues || null);
  return b;
}

/** «hace 5 min», «hace 3 h»… */
export function haceCuanto(t, ahora = Date.now()) {
  const s = Math.max(0, Math.round((ahora - t) / 1000));
  if (s < 90) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 90) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

/** Duración legible: «45 min», «7 h», «3 d». */
export function duracion(ms) {
  const m = Math.round(ms / 60000);
  if (m < 90) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} d`;
}

/**
 * Línea de estado de una fuente: «VIVO · hace 3 min», «COPIA · hace 2 h»
 * (la fuente falló y se enseña la última lectura) o «SIN DATOS».
 */
export function lineaEstado(nombre, lectura, detalle = '') {
  const d = document.createElement('div');
  d.className = 'cv-estado';
  const n = document.createElement('span');
  n.textContent = nombre;
  const e = document.createElement('b');
  if (!lectura) {
    e.textContent = 'CARGANDO…';
    e.className = 'cv-cargando';
  } else if (lectura.estado === 'sin-datos') {
    e.textContent = 'SIN DATOS';
    e.className = 'cv-sin';
    e.title = lectura.error || '';
  } else {
    e.textContent = (lectura.estado === 'copia' ? 'COPIA · ' : '') + haceCuanto(lectura.t) + (detalle ? ' · ' + detalle : '');
    e.className = lectura.estado === 'copia' ? 'cv-copia' : 'cv-vivo';
    if (lectura.error) e.title = 'Última lectura guardada; la fuente ha fallado: ' + lectura.error;
  }
  d.append(n, e);
  return d;
}

/** Enlace externo seguro, o un <span> si la URL no es https. */
export function enlace(url, texto, clase) {
  const u = safeUrl(url);
  const a = document.createElement(u ? 'a' : 'span');
  if (clase) a.className = clase;
  a.textContent = texto;
  if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  return a;
}

/**
 * La ficha flotante es la misma que la de la capa de eventos (#ev-ficha):
 * así nunca hay dos abiertas a la vez.
 */
export function fichaFlotante() {
  let el = document.getElementById('ev-ficha');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ev-ficha';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Detalle');
    document.body.appendChild(el);
  }
  if (!el.dataset.escCapas) {
    el.dataset.escCapas = '1';
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.classList.remove('open'); });
  }
  el.replaceChildren();
  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'evf-cerrar';
  cerrar.textContent = '✕';
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.addEventListener('click', () => el.classList.remove('open'));
  el.appendChild(cerrar);
  return el;
}

/** Abre la ficha junto al punto pulsado, sin salirse de la pantalla. */
export function colocarFicha(el, evento) {
  const x = evento && Number.isFinite(evento.clientX) ? evento.clientX : innerWidth / 2;
  const y = evento && Number.isFinite(evento.clientY) ? evento.clientY : innerHeight / 2;
  el.classList.add('open');
  const w = el.offsetWidth || 300, h = el.offsetHeight || 180;
  const izq = x + 16 + w > innerWidth - 12 ? x - w - 16 : x + 16;
  el.style.left = Math.max(12, Math.min(innerWidth - w - 12, izq)) + 'px';
  el.style.top = Math.max(12, Math.min(innerHeight - h - 12, y - h / 2)) + 'px';
}

/** Cuadrícula de cifras de la ficha (mismo estilo que la de eventos). */
export function datosFicha(pares) {
  const box = document.createElement('div');
  box.className = 'evf-datos';
  for (const [k, v] of pares) {
    const d = document.createElement('div');
    const kk = document.createElement('span'); kk.textContent = k;
    const vv = document.createElement('b'); vv.textContent = String(v);
    d.append(kk, vv);
    box.appendChild(d);
  }
  return box;
}

/**
 * Repite `fn` cada `ms` mientras la capa esté activa y la pestaña se vea.
 * Devuelve la función que lo para.
 */
export function cadaTanto(fn, ms) {
  const id = setInterval(() => { if (!document.hidden) fn(); }, ms);
  return () => clearInterval(id);
}
