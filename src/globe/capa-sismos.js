/**
 * AETHER Globe · capa «Sismos» (USGS, M4,5+ del último día).
 *
 * Capa propia, separada de EVENTOS: el navegador lee directamente el
 * GeoJSON público de USGS (4.5_day) y lo refresca cada 5 minutos. Cada
 * sismo es un círculo con ondas, en el color de la categoría SISMO; el
 * tamaño y el brillo del halo crecen con la magnitud. El nivel PAGER (el
 * impacto estimado) solo aparece en la ficha.
 *
 * Encendida por defecto, como estaban los sismos dentro de EVENTOS; se
 * apaga con su botón.
 */
import * as THREE from 'three';
import { ondaDeChoque } from './onda-choque.js';
import { globeGroup, ll2v, registerPickLayer, registerBeforeFrame, flyTo } from './engine.js';
import { AETHER_STORAGE } from '../core/storage.js';
import { URLS, TTL, pedirJSON, conCache, parsearSismos, escalaSismo } from './fuentes-vivas.js';
import { botonCapa, fichaFlotante, colocarFicha, datosFicha, enlace, haceCuanto, cadaTanto } from './capas-ui.js';
import { CATEGORIAS, distintivo } from './categorias.js';
import { geometria, geometriaOnda, materialHalo, orientacion } from './formas3d.js';
import { tituloSismo, datosSismo, lugarSismo } from './textos-capas.js';
import { gravedadSismo, fechaUTC, categoriaRotulo } from './cine-sorteo.js';

const CLAVE = 'aether_vivo_sismos_v1';
const RADIO = 1.022;
const COLOR = CATEGORIAS.sismo.color;

let activa = true;
let boton = null;
let lectura = null;
let sismos = [];
let marcas = null;
let halos = null;
let ondas = null;
let parar = null;
let cargando = false;

async function leer(forzar = false) {
  if (cargando) return;
  cargando = true;
  try {
    lectura = await conCache(AETHER_STORAGE, CLAVE, TTL.sismos, async () => {
      const json = await pedirJSON(URLS.sismos, { timeoutMs: 30000 });
      if (!json || !Array.isArray(json.features)) throw new Error('respuesta de USGS sin sismos');
      return parsearSismos(json);
    }, { forzar });
  } finally {
    cargando = false;
  }
  sismos = Array.isArray(lectura.datos) ? lectura.datos : [];
  construir();
  pintarBoton();
}

function pintarBoton() {
  if (!boton) return;
  let t = '◎ SISMOS';
  if (lectura && lectura.estado === 'sin-datos') t += ' · SIN DATOS';
  else if (lectura) t += ' · ' + sismos.length + (lectura.estado === 'copia' ? ' (copia)' : '');
  boton.textContent = t;
  boton.title = 'Terremotos de magnitud 4,5 o más en las últimas 24 h (USGS)'
    + (lectura && lectura.estado !== 'sin-datos' ? ' · lectura ' + haceCuanto(lectura.t) : '')
    + (lectura && lectura.error ? ' · la fuente ha fallado: ' + lectura.error : '');
}

/* ── Geometría ──────────────────────────────────────────────────────── */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
let poses = []; // [{pos, q, k}]

function quitar() {
  for (const o of [marcas, halos, ondas]) {
    if (!o) continue;
    globeGroup.remove(o);
    o.material.dispose(); // las geometrías son compartidas (formas3d.js)
  }
  marcas = halos = ondas = null;
}

function construir() {
  quitar();
  const n = sismos.length;
  if (!n) return;
  marcas = new THREE.InstancedMesh(geometria('ondas'), new THREE.MeshBasicMaterial({}), n);
  halos = new THREE.InstancedMesh(geometria('ondas', true), materialHalo(), n);
  // Jerarquía: los marcadores de esta capa (no las ondas, que lo conservan) no aportan al bloom (solo los
  // CRÍTICOS de países y eventos lo hacen); engine.js los oculta en el pase
  // de brillo.
  marcas.userData.sinBrillo = halos.userData.sinBrillo = true;
  ondas = new THREE.InstancedMesh(geometriaOnda(), new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
  }), n);
  const color = new THREE.Color();
  poses = sismos.map((sm, i) => {
    const pos = ll2v(sm.lat, sm.lng, RADIO);
    const q = orientacion(pos);
    const k = escalaSismo(sm.mag);
    _s.set(k, k, k);
    _m.compose(pos, q, _s);
    marcas.setMatrixAt(i, _m);
    halos.setMatrixAt(i, _m);
    ondas.setMatrixAt(i, _m);
    color.set(COLOR);
    marcas.setColorAt(i, color);
    ondas.setColorAt(i, color);
    // Halo: de 0,25 (M4,5) a 1 (M7+).
    color.multiplyScalar(Math.max(0.25, Math.min(1, 0.25 + (sm.mag - 4.5) * 0.3)));
    halos.setColorAt(i, color);
    return { pos, q, k, mag: Number.isFinite(sm.mag) ? sm.mag : 4.5 };
  });
  for (const im of [marcas, halos, ondas]) {
    im.userData.ocultarEnCine = true; // CINE: un único foco (engine.js)
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.matrixAutoUpdate = false;
    im.visible = activa;
    globeGroup.add(im);
  }
}

/* Onda de choque según la magnitud: llega más lejos y dura más cuanto
   mayor es el sismo (de 2 s y 2,2 veces el marcador en M4,5 a unos 4,5 s
   y 6 veces en M8), con el frente rápido al principio y frenando, y se
   apaga al expandirse. La intensidad va en el color de la instancia (la
   mezcla es aditiva): oscurecer es desvanecer, sin un material por sismo.
   Con prefers-reduced-motion se queda quieta en su tamaño medio. */
const _c = new THREE.Color();
const _base = new THREE.Color(COLOR);
registerBeforeFrame(() => {
  if (!ondas || !activa) return;
  const ahora = performance.now();
  const quieta = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (let i = 0; i < poses.length; i++) {
    const { periodoMs } = ondaDeChoque(poses[i].mag, 0);
    const f = quieta ? 0.35 : (ahora / periodoMs + i * 0.37) % 1;
    const o = ondaDeChoque(poses[i].mag, f);
    const k = poses[i].k * o.escala;
    _s.set(k, k, k);
    _m.compose(poses[i].pos, poses[i].q, _s);
    ondas.setMatrixAt(i, _m);
    ondas.setColorAt(i, _c.copy(_base).multiplyScalar(o.intensidad));
  }
  ondas.instanceMatrix.needsUpdate = true;
  if (ondas.instanceColor) ondas.instanceColor.needsUpdate = true;
  ondas.material.opacity = 0.75;
});

/* ── Ficha ──────────────────────────────────────────────────────────── */

function abrirFicha(sm, evento) {
  const el = fichaFlotante();
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const est = document.createElement('span');
  est.className = 'evf-sev';
  est.textContent = sm.revisado ? 'REVISADO' : 'AUTOMÁTICO';
  cab.append(distintivo('sismo', 'SISMO'), est);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = tituloSismo(sm);
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = 'USGS' + (sm.t ? ' · ' + haceCuanto(sm.t) : '');
  el.append(cab, titulo, meta, datosFicha(datosSismo(sm)));
  if (sm.url) {
    const acciones = document.createElement('div');
    acciones.className = 'evf-acciones';
    acciones.appendChild(enlace(sm.url, 'FUENTE ↗', 'evf-btn'));
    el.appendChild(acciones);
  }
  // El globo vuela hasta el punto y lo deja en el centro: la ficha va
  // junto al centro, no donde se pulsó.
  flyTo(sm.lat, sm.lng, 2.3);
  colocarFicha(el, null);
}

/* ── CINE ───────────────────────────────────────────────────────────── */

/** Sismos para el sorteo de CINE: solo con lectura fresca (no la copia de un fallo). */
export function candidatosCine() {
  if (!lectura || lectura.estado !== 'vivo') return [];
  // El feed (4.5_day) ya es de las últimas 24 h.
  return sismos.map((sm) => {
    const severity = gravedadSismo(sm);
    return {
      id: 'sismo:' + sm.id, grupo: 'sismo', lat: sm.lat, lng: sm.lng, severity,
      // Para el panel de incidencia: el registro de la fuente y su lectura.
      dato: sm, lectura: { t: lectura.t, aviso: '' },
      marca: { lat: sm.lat, lng: sm.lng, forma: CATEGORIAS.sismo.forma, color: COLOR },
      rotulo: { icono: 'sismo', categoria: categoriaRotulo('SISMO', severity), color: COLOR,
        titulo: tituloSismo(sm), lugar: lugarSismo(sm), fecha: fechaUTC(sm.t) },
    };
  });
}
/** Lee los datos aunque la capa esté apagada (sin pintarla): para CINE. */
export function precargarCine() { if (!lectura && !cargando) leer().catch(() => {}); }

/* ── Activar / desactivar ───────────────────────────────────────────── */

function arrancar() {
  if (parar) parar();
  leer();
  parar = cadaTanto(() => leer(true), TTL.sismos);
}

function conmutar(b) {
  activa = !activa;
  b.classList.toggle('active', activa);
  b.setAttribute('aria-pressed', String(activa));
  for (const o of [marcas, halos, ondas]) if (o) o.visible = activa;
  if (!activa) {
    if (parar) { parar(); parar = null; }
    document.getElementById('ev-ficha')?.classList.remove('open');
    return;
  }
  arrancar();
}

boton = botonCapa({
  id: 'btn-capa-sismos',
  texto: '◎ SISMOS',
  titulo: 'Terremotos de magnitud 4,5 o más en las últimas 24 h (USGS)',
  orden: 0,
  alPulsar: conmutar,
});
boton.classList.add('active');
boton.setAttribute('aria-pressed', 'true');
arrancar();

registerPickLayer({
  tocar(raycaster) {
    if (!activa || !halos) return null;
    const o = raycaster.ray.origin;
    const hit = raycaster.intersectObject(halos).find((h) => h.point.dot(o) > h.point.lengthSq());
    if (!hit || typeof hit.instanceId !== 'number') return null;
    return sismos[hit.instanceId] || null;
  },
  abrir(item, evento) {
    try { abrirFicha(item, evento); }
    catch (err) { console.warn('AETHER Globe: no se pudo abrir la ficha:', err); }
  },
});
