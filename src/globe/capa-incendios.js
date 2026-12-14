/**
 * AETHER Globe · capa «Incendios» (NIFC · WFIGS, perímetros actuales).
 *
 * Los perímetros de incendio forestal en curso que publica el servicio
 * interagencias de EEUU (WFIGS Current Interagency Fire Perimeters). Cubre
 * solo EEUU; los incendios del resto del mundo siguen llegando por la capa
 * EVENTOS (NASA EONET), que no trae perímetros. Se comprobó que no hay
 * solape: EONET publica sobre todo quemas prescritas y WFIGS incendios.
 *
 * Cada incendio es un cono de tres caras («▲») en el centro de su
 * perímetro, con tamaño por superficie (escala logarítmica: va de 1 acre a
 * cientos de miles) y color por contención. Los de más de 5.000 acres
 * llevan además el contorno, que se ve al acercar el globo.
 *
 * Apagada por defecto; al activarla descarga y se refresca cada 30 min.
 */
import * as THREE from 'three';
import { globeGroup, ll2v, registerPickLayer } from './engine.js';
import { AETHER_STORAGE } from '../core/storage.js';
import { ENLACES, TTL, pedirJSON, conCache, urlWFIGS, parsearWFIGS } from './fuentes-vivas.js';
import {
  botonCapa, fichaFlotante, colocarFicha, datosFicha, enlace, haceCuanto, cadaTanto,
} from './capas-ui.js';

const CLAVE = 'aether_vivo_wfigs_v1';
const RADIO = 1.02;
const COLOR_ACTIVO = '#FF5A1F';
const COLOR_CONTENIDO = '#B07A4A';
const MIN_CONTORNO = 5000;

let activa = false;
let boton = null;
let lectura = null;
let incendios = [];
let conos = null;
let halos = null;
let contornos = null;
let parar = null;
let cargando = false;

/* Solo se conservan los perímetros que se dibujan (los de más de 5.000
   acres): así la copia local pesa poco. */
function sinAnillos(lista) {
  return lista.map((f) => Object.assign({}, f, { anillos: f.acres >= MIN_CONTORNO ? f.anillos : [] }));
}

async function leer(forzar = false) {
  if (cargando) return;
  cargando = true;
  try {
    lectura = await conCache(AETHER_STORAGE, CLAVE, TTL.wfigs, async () => {
      const json = await pedirJSON(urlWFIGS(), { timeoutMs: 45000 });
      if (!json || !Array.isArray(json.features)) throw new Error('respuesta de WFIGS sin perímetros');
      return sinAnillos(parsearWFIGS(json));
    }, { forzar });
  } finally {
    cargando = false;
  }
  incendios = Array.isArray(lectura.datos) ? lectura.datos : [];
  construir();
  pintarBoton();
}

function pintarBoton() {
  if (!boton) return;
  let t = '▲ INCENDIOS';
  if (lectura && lectura.estado === 'sin-datos') t += ' · SIN DATOS';
  else if (lectura) t += ' · ' + incendios.length + (lectura.estado === 'copia' ? ' (copia)' : '');
  boton.textContent = t;
  boton.title = 'Incendios forestales en curso en EEUU (NIFC · WFIGS)'
    + (lectura && lectura.estado !== 'sin-datos' ? ' · lectura ' + haceCuanto(lectura.t) : '')
    + (lectura && lectura.error ? ' · la fuente ha fallado: ' + lectura.error : '');
}

/* ── Geometría ──────────────────────────────────────────────────────── */

function quitar() {
  for (const o of [conos, halos, contornos]) {
    if (!o) continue;
    globeGroup.remove(o);
    o.geometry.dispose();
    o.material.dispose();
  }
  conos = halos = contornos = null;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);

function escala(acres) {
  return Math.min(2.2, 0.7 + 0.3 * Math.log10(Math.max(1, acres)));
}

function construir() {
  quitar();
  const n = incendios.length;
  if (!n) return;
  const geo = new THREE.ConeGeometry(0.011, 0.03, 3);
  geo.translate(0, 0.015, 0); // la base sobre la superficie
  conos = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({}), n);
  halos = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.024, 8, 6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    n,
  );
  const color = new THREE.Color();
  incendios.forEach((f, i) => {
    const pos = ll2v(f.lat, f.lng, RADIO);
    _q.setFromUnitVectors(_Y, pos.clone().normalize());
    const k = escala(f.acres);
    _s.set(k, k, k);
    _m.compose(pos, _q, _s);
    conos.setMatrixAt(i, _m);
    halos.setMatrixAt(i, _m);
    color.set(f.contencion === 100 ? COLOR_CONTENIDO : COLOR_ACTIVO);
    conos.setColorAt(i, color);
    halos.setColorAt(i, color);
  });
  for (const im of [conos, halos]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.matrixAutoUpdate = false;
    im.visible = activa;
    globeGroup.add(im);
  }

  // Contornos de los grandes, todos en una sola geometría de segmentos.
  const v = [];
  for (const f of incendios) {
    for (const anillo of f.anillos || []) {
      for (let i = 0; i < anillo.length; i++) {
        const a = anillo[i], b = anillo[(i + 1) % anillo.length];
        const pa = ll2v(a[1], a[0], 1.004), pb = ll2v(b[1], b[0], 1.004);
        v.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
      }
    }
  }
  if (v.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    contornos = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: COLOR_ACTIVO, transparent: true, opacity: 0.85 }));
    contornos.visible = activa;
    globeGroup.add(contornos);
  }
}

/* ── Ficha ──────────────────────────────────────────────────────────── */

function abrirFicha(f, evento) {
  const el = fichaFlotante();
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const chip = document.createElement('span');
  chip.className = 'evf-tipo';
  const col = f.contencion === 100 ? COLOR_CONTENIDO : COLOR_ACTIVO;
  chip.style.color = col;
  chip.style.borderColor = col;
  chip.textContent = '▲ INCENDIO FORESTAL';
  const est = document.createElement('span');
  est.className = 'evf-sev';
  est.textContent = f.contencion == null ? 'CONTENCIÓN —' : f.contencion === 100 ? 'CONTENIDO' : 'ACTIVO';
  cab.append(chip, est);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = f.nombre + (f.estado ? ' · ' + f.estado : '');
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = 'NIFC · WFIGS'
    + (f.descubierto ? ' · descubierto ' + haceCuanto(f.descubierto) : '')
    + (f.actualizado ? ' · perímetro ' + haceCuanto(f.actualizado) : '');
  el.append(cab, titulo, meta, datosFicha([
    ['SUPERFICIE', Math.round(f.acres).toLocaleString('es-ES') + ' acres'],
    ['KM²', f.km2.toLocaleString('es-ES', { maximumFractionDigits: f.km2 < 10 ? 1 : 0 })],
    ['CONTENCIÓN', f.contencion == null ? '—' : f.contencion + ' %'],
    ['ID', f.id],
  ]));
  const acciones = document.createElement('div');
  acciones.className = 'evf-acciones';
  acciones.appendChild(enlace(ENLACES.wfigs, 'FUENTE ↗', 'evf-btn'));
  el.appendChild(acciones);
  colocarFicha(el, evento);
}

/* ── Activar / desactivar ───────────────────────────────────────────── */

function conmutar(b) {
  activa = !activa;
  b.classList.toggle('active', activa);
  b.setAttribute('aria-pressed', String(activa));
  for (const o of [conos, halos, contornos]) if (o) o.visible = activa;
  if (parar) { parar(); parar = null; }
  if (!activa) { document.getElementById('ev-ficha')?.classList.remove('open'); return; }
  leer();
  parar = cadaTanto(() => leer(true), TTL.wfigs);
}

boton = botonCapa({
  id: 'btn-capa-incendios',
  texto: '▲ INCENDIOS',
  titulo: 'Incendios forestales en curso en EEUU (NIFC · WFIGS)',
  orden: 2,
  alPulsar: conmutar,
});

registerPickLayer({
  tocar(raycaster) {
    if (!activa || !halos) return null;
    const o = raycaster.ray.origin;
    const hit = raycaster.intersectObject(halos).find((h) => h.point.dot(o) > h.point.lengthSq());
    if (!hit || typeof hit.instanceId !== 'number') return null;
    return incendios[hit.instanceId] || null;
  },
  // El motor no protege esta llamada: una ficha rota no debe romper el clic.
  abrir(item, evento) {
    try { abrirFicha(item, evento); }
    catch (err) { console.warn('AETHER Globe: no se pudo abrir la ficha:', err); }
  },
});
