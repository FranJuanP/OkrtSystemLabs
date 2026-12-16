/**
 * AETHER Globe · capa de eventos (fase eventos en el globo).
 *
 * Pinta sobre el globo los eventos de las últimas 72 h de data/events.json
 * como rombos, con el color de su tipo (sismo, volcán, fuego, tormenta…) y
 * el tamaño de su severidad. Al pulsar uno se abre su ficha.
 *
 * Dónde va cada evento:
 *   con coordenadas (USGS, EONET, GDACS)   en su punto exacto, también en
 *                                           mitad del océano: es justo lo
 *                                           que la lista por país no enseña
 *   sin coordenadas pero con país (OMS)    junto a la capital del país
 *   ni lo uno ni lo otro (GDELT)           no se pinta
 *
 * Cada categoría tiene su color y su forma (categorias.js): conflicto
 * rombo, seguridad cuadrado, incendio triángulo… Una InstancedMesh por
 * forma para el marcador y otra para su halo (la misma forma, mayor): dos
 * llamadas de dibujado por forma, sea cual sea el número de eventos. La
 * gravedad va en el tamaño y en la intensidad del halo, no en el color.
 *
 * Los sismos no van aquí: tienen su propia capa (capa-sismos.js), con USGS
 * directo y refresco cada 5 minutos.
 */
import * as THREE from 'three';
import {
  globeGroup, ll2v, COUNTRIES_DEDUP, showPanel, registerPickLayer, flyTo,
} from './engine.js';
import { safeUrl } from '../core/escape.js';
import { TIPOS, ESCALA, SEV_ES, tipoDe, situarEventos } from './eventos-situar.js';
import { metaEvento } from './textos-capas.js';
import { SIN_DATO } from '../core/textos.js';
import { GRAVEDAD, distintivo } from './categorias.js';
import { geometria, materialHalo, orientacion } from './formas3d.js';
import { montarLeyendaCategorias } from './leyenda.js';
import { fuentesSinActualizar, textoSinActualizar } from '../signal/estado-fuentes.js';
import {
  cargarEventos, haceCuanto, etiquetaFuente, HORAS_POR_DEFECTO,
} from '../core/eventos-pais.js';

/* ── Estado de la capa ──────────────────────────────────────────────── */
let puntos = [];          // [{ev, lat, lng, aproximado}]
let mallas = [];          // [{forma, marcas, halos, indices}] una por forma
let visible = true;
const RADIO = 1.032;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

function construir() {
  if (!puntos.length) return;
  const porForma = new Map();
  puntos.forEach((p, i) => {
    const forma = TIPOS[tipoDe(p.ev)].forma;
    if (!porForma.has(forma)) porForma.set(forma, []);
    porForma.get(forma).push(i);
  });
  const color = new THREE.Color();
  const matMarca = new THREE.MeshBasicMaterial({});
  const matHalo = materialHalo();
  for (const [forma, indices] of porForma) {
    const marcas = new THREE.InstancedMesh(geometria(forma), matMarca, indices.length);
    const halos = new THREE.InstancedMesh(geometria(forma, true), matHalo, indices.length);
    indices.forEach((ip, j) => {
      const p = puntos[ip];
      const pos = ll2v(p.lat, p.lng, RADIO);
      orientacion(pos, _q);
      const k = ESCALA[p.ev.severity] || 1;
      _s.set(k, k, k);
      _m.compose(pos, _q, _s);
      marcas.setMatrixAt(j, _m);
      halos.setMatrixAt(j, _m);
      color.set(TIPOS[tipoDe(p.ev)].color);
      marcas.setColorAt(j, color);
      // Con mezcla aditiva, oscurecer el color es atenuar el halo.
      color.multiplyScalar((GRAVEDAD[p.ev.severity] || GRAVEDAD.MEDIUM).halo);
      halos.setColorAt(j, color);
    });
    for (const im of [marcas, halos]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.matrixAutoUpdate = false;
      im.visible = visible;
      globeGroup.add(im);
    }
    mallas.push({ forma, marcas, halos, indices });
  }
}

/* ── Ficha del evento ───────────────────────────────────────────────── */
function ficha() {
  let el = document.getElementById('ev-ficha');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ev-ficha';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Detalle del evento');
    document.body.appendChild(el);
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.classList.remove('open'); });
  }
  return el;
}

/** Distintivo, gravedad, título y línea de fuente de un evento: la ficha y el rótulo de CINE. */
export function cabeceraEvento(p) {
  const ev = p.ev;
  const tipo = TIPOS[tipoDe(ev)];
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const chip = distintivo(tipo.categoria, tipo.nombre);
  const sev = document.createElement('span');
  sev.className = 'evf-sev evf-sev-' + String(ev.severity || '').toLowerCase();
  sev.textContent = SEV_ES[ev.severity] || 'SIN DATO';
  cab.append(chip, sev);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = ev.title || 'Sin título';
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = metaEvento(etiquetaFuente(ev), haceCuanto(ev.time),
    { enCapital: p.aproximado, aproximada: ev.ubicacionAproximada });
  return { cab, titulo, meta };
}

/** Los eventos pintados, para el recorrido del modo CINE (cine-orden.js). */
export function sucesosParaCine() {
  return puntos.map((p, i) => ({
    id: p.ev.id || 'ev' + i, lat: p.lat, lng: p.lng, severity: p.ev.severity, time: p.ev.time, punto: p,
  }));
}

function abrirFicha(p, evento) {
  const ev = p.ev;
  const el = ficha();
  el.replaceChildren();

  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'evf-cerrar';
  cerrar.textContent = '✕';
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.addEventListener('click', () => el.classList.remove('open'));

  const { cab, titulo, meta } = cabeceraEvento(p);
  el.append(cerrar, cab, titulo, meta);

  // Las cifras que da la fuente (magnitud, PAGER, profundidad…).
  if (ev.impacts && typeof ev.impacts === 'object') {
    const datos = document.createElement('div');
    datos.className = 'evf-datos';
    for (const [k, v] of Object.entries(ev.impacts).slice(0, 4)) {
      if (k === 'PAGER' && (v === SIN_DATO || v === '—')) continue;
      const d = document.createElement('div');
      const kk = document.createElement('span'); kk.textContent = k;
      const ayuda = ev.ayuda && typeof ev.ayuda[k] === 'string' ? ev.ayuda[k] : '';
      if (ayuda) { kk.title = ayuda; kk.classList.add('evf-ayuda'); kk.tabIndex = 0; kk.setAttribute('aria-label', k + '. ' + ayuda); }
      const vv = document.createElement('b'); vv.textContent = String(v);
      d.append(kk, vv);
      datos.appendChild(d);
    }
    el.appendChild(datos);
  }

  const acciones = document.createElement('div');
  acciones.className = 'evf-acciones';
  const iso = Array.isArray(ev.paises) ? ev.paises[0] : null;
  const pais = iso ? COUNTRIES_DEDUP.find((c) => c.iso === iso) : null;
  if (pais) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'evf-btn';
    b.textContent = 'Ver ' + pais.name;
    b.addEventListener('click', () => { el.classList.remove('open'); showPanel(pais); });
    acciones.appendChild(b);
  }
  const url = safeUrl(ev.url);
  if (url) {
    const a = document.createElement('a');
    a.className = 'evf-btn';
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = 'FUENTE ↗';
    acciones.appendChild(a);
  }
  if (acciones.children.length) el.appendChild(acciones);

  // El globo vuela hasta el evento y lo deja en el centro de la pantalla,
  // así que la ficha se coloca junto al centro, no donde se pulsó.
  flyTo(p.lat, p.lng, 2.3);
  const x = innerWidth / 2;
  const y = innerHeight / 2;
  el.classList.add('open');
  const w = el.offsetWidth || 300, h = el.offsetHeight || 180;
  // A la derecha del punto; si no cabe, a la izquierda, para no taparlo.
  const izq = x + 16 + w > innerWidth - 12 ? x - w - 16 : x + 16;
  el.style.left = Math.max(12, Math.min(innerWidth - w - 12, izq)) + 'px';
  el.style.top = Math.max(12, Math.min(innerHeight - h - 12, y - h / 2)) + 'px';
}

/* ── Botón de capa en los controles ─────────────────────────────────── */
function montarBoton() {
  const host = document.getElementById('arc-controls');
  if (!host || document.getElementById('btn-capa-eventos')) return;
  const b = document.createElement('button');
  b.id = 'btn-capa-eventos';
  b.type = 'button';
  b.className = 'arc-fbtn active';
  b.title = 'Mostrar u ocultar los eventos de las últimas ' + HORAS_POR_DEFECTO + ' h (los sismos van en su propia capa)';
  const pintar = () => {
    b.classList.toggle('active', visible);
    b.textContent = '◆ EVENTOS · ' + puntos.length;
  };
  b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    visible = !visible;
    for (const m of mallas) { m.marcas.visible = visible; m.halos.visible = visible; }
    if (!visible) document.getElementById('ev-ficha')?.classList.remove('open');
    pintar();
  });
  // En la misma fila que GLOBAL y TODOS: una fila más empujaba los filtros
  // encima del bloque PRIORITARIOS.
  const modo = host.querySelector('.arc-mode-row');
  (modo || host).appendChild(b);
  pintar();
}

/* Las fuentes que fallaron en la última descarga lo dicen bajo la leyenda,
   «NASA EONET: sin actualizar desde 16/12 10:39 UTC», en vez de que su
   categoría desaparezca del globo sin explicación. */
function avisarFuentes(lectura) {
  const caidas = fuentesSinActualizar(lectura).filter((f) => f.id !== 'mercados');
  if (!caidas.length) return;
  const det = document.getElementById('leg-eventos');
  if (!det || document.getElementById('ev-fuentes-aviso')) return;
  const aviso = document.createElement('div');
  aviso.id = 'ev-fuentes-aviso';
  aviso.className = 'leg-ev-nota leg-ev-aviso';
  aviso.setAttribute('role', 'status');
  for (const f of caidas) {
    const linea = document.createElement('div');
    linea.textContent = textoSinActualizar(f) + (f.arrastrados ? ' (se muestran sus eventos de entonces)' : '');
    aviso.appendChild(linea);
  }
  det.appendChild(aviso);
}

async function iniciar() {
  const lectura = await cargarEventos();
  if (!lectura.ok) return;
  avisarFuentes(lectura);
  const ahora = Date.now();
  const limite = ahora - HORAS_POR_DEFECTO * 3600000;
  const recientes = lectura.eventos.filter((ev) => {
    if (tipoDe(ev) === 'sismo') return false; // capa SISMOS
    const t = new Date(ev.time).getTime();
    return Number.isFinite(t) && t >= limite && t <= ahora + 3600000;
  });
  const capitales = new Map(COUNTRIES_DEDUP.map((c) => [c.iso, { lat: c.lat, lng: c.lng }]));
  puntos = situarEventos(recientes, capitales);
  construir();
  montarBoton();

  registerPickLayer({
    tocar(raycaster) {
      if (!mallas.length || !visible) return null;
      // Los halos son más grandes y más fáciles de acertar con el dedo.
      // Solo la cara visible: el rayo también atraviesa el globo y tocaría
      // los eventos del otro lado. Un punto está de cara a la cámara si su
      // producto con el origen del rayo supera su radio al cuadrado.
      const o = raycaster.ray.origin;
      let mejor = null;
      for (const m of mallas) {
        const hit = raycaster.intersectObject(m.halos).find((h) => h.point.dot(o) > h.point.lengthSq());
        if (hit && typeof hit.instanceId === 'number' && (!mejor || hit.distance < mejor.d)) {
          mejor = { d: hit.distance, p: puntos[m.indices[hit.instanceId]] };
        }
      }
      return mejor ? mejor.p : null;
    },
    abrir: abrirFicha,
  });
}

montarLeyendaCategorias();
iniciar();
