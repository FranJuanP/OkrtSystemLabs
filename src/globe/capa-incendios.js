/**
 * AETHER Globe · capa «Incendios» (NIFC · WFIGS, perímetros actuales).
 *
 * Los perímetros de incendio forestal en curso que publica el servicio
 * interagencias de EEUU (WFIGS Current Interagency Fire Perimeters). Cubre
 * solo EEUU; los incendios del resto del mundo siguen llegando por la capa
 * EVENTOS (NASA EONET), que no trae perímetros. Se comprobó que no hay
 * solape: EONET publica sobre todo quemas prescritas y WFIGS incendios.
 *
 * Cada incendio es un triángulo (la forma de la categoría INCENDIO, con su
 * color: categorias.js) en el centro de su perímetro, con tamaño por
 * superficie (escala logarítmica: va de 1 acre a cientos de miles). La
 * contención no cambia el color: un incendio activo tiene el halo a plena
 * intensidad y uno contenido, tenue. Los de más de 5.000 acres llevan
 * además el contorno, que se ve al acercar el globo.
 *
 * Apagada por defecto; al activarla descarga y se refresca cada 30 min.
 */
import * as THREE from 'three';
import { globeGroup, ll2v, registerPickLayer, flyTo } from './engine.js';
import { AETHER_STORAGE } from '../core/storage.js';
import { ENLACES, TTL, pedirJSON, conCache, urlWFIGS, parsearWFIGS } from './fuentes-vivas.js';
import {
  botonCapa, fichaFlotante, colocarFicha, datosFicha, enlace, haceCuanto, cadaTanto,
} from './capas-ui.js';
import { CATEGORIAS, distintivo } from './categorias.js';
import { geometria, materialHalo, orientacion } from './formas3d.js';
import { estadoIncendio, datosIncendio, metaIncendio } from './textos-capas.js';
import { gravedadIncendio, fechaUTC, categoriaRotulo } from './cine-sorteo.js';
import { esViejo } from './cine-actualidad.js';

const CLAVE = 'aether_vivo_wfigs_v1';
const RADIO = 1.02;
const COLOR = CATEGORIAS.incendio.color;
const HALO_ACTIVO = 0.85;
const HALO_CONTENIDO = 0.2;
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
  boton.title = 'Incendios forestales en curso en EE. UU. (NIFC · WFIGS)'
    + (lectura && lectura.estado !== 'sin-datos' ? ' · lectura ' + haceCuanto(lectura.t) : '')
    + (lectura && lectura.error ? ' · la fuente ha fallado: ' + lectura.error : '');
}

/* ── Geometría ──────────────────────────────────────────────────────── */

function quitar() {
  for (const o of [conos, halos, contornos]) {
    if (!o) continue;
    globeGroup.remove(o);
    if (o === contornos) o.geometry.dispose(); // las demás son compartidas (formas3d.js)
    o.material.dispose();
  }
  conos = halos = contornos = null;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

function escala(acres) {
  return Math.min(1.8, 0.6 + 0.25 * Math.log10(Math.max(1, acres)));
}

function construir() {
  quitar();
  const n = incendios.length;
  if (!n) return;
  conos = new THREE.InstancedMesh(geometria('triangulo'), new THREE.MeshBasicMaterial({}), n);
  halos = new THREE.InstancedMesh(geometria('triangulo', true), materialHalo(), n);
  // Jerarquía: los marcadores de esta capa no aportan al bloom (solo los
  // CRÍTICOS de países y eventos lo hacen); engine.js los oculta en el pase
  // de brillo.
  conos.userData.sinBrillo = halos.userData.sinBrillo = true;
  conos.userData.ocultarEnCine = halos.userData.ocultarEnCine = true; // CINE: un único foco
  const color = new THREE.Color();
  incendios.forEach((f, i) => {
    const pos = ll2v(f.lat, f.lng, RADIO);
    orientacion(pos, _q);
    const k = escala(f.acres);
    _s.set(k, k, k);
    _m.compose(pos, _q, _s);
    conos.setMatrixAt(i, _m);
    halos.setMatrixAt(i, _m);
    // Perímetro de más de 72 h: atenuado a la mitad (sobre el fondo oscuro,
    // como una opacidad del 50 %) y sin halo; el halo sigue para el clic.
    const viejo = esViejo(f.actualizado, Date.now());
    color.set(COLOR).multiplyScalar(viejo ? 0.5 : 1);
    conos.setColorAt(i, color);
    color.set(COLOR).multiplyScalar(viejo ? 0 : f.contencion === 100 ? HALO_CONTENIDO : HALO_ACTIVO);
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
    contornos = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: 0.6 }));
    contornos.visible = activa;
    contornos.userData.ocultarEnCine = true;
    globeGroup.add(contornos);
  }
}

/* ── Ficha ──────────────────────────────────────────────────────────── */

function abrirFicha(f, evento) {
  const el = fichaFlotante();
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const chip = distintivo('incendio', 'INCENDIO FORESTAL');
  const est = document.createElement('span');
  est.className = 'evf-sev';
  est.textContent = estadoIncendio(f);
  cab.append(chip, est);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = f.nombre + (f.estado ? ' · ' + f.estado : '');
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = metaIncendio(f, haceCuanto);
  el.append(cab, titulo, meta, datosFicha(datosIncendio(f)));
  const acciones = document.createElement('div');
  acciones.className = 'evf-acciones';
  acciones.appendChild(enlace(ENLACES.wfigs, 'FUENTE ↗', 'evf-btn'));
  el.appendChild(acciones);
  // El globo vuela hasta el punto y lo deja en el centro: la ficha va
  // junto al centro, no donde se pulsó.
  flyTo(f.lat, f.lng, 2.3);
  colocarFicha(el, null);
}

/* ── CINE ───────────────────────────────────────────────────────────── */

/** Incendios en curso para el sorteo de CINE: solo con lectura fresca y sin los contenidos. */
export function candidatosCine() {
  if (!lectura || lectura.estado !== 'vivo') return [];
  return incendios.filter((f) => f.contencion !== 100).map((f) => {
    const severity = gravedadIncendio(f);
    return {
      id: 'nifc:' + f.id, grupo: 'incendio', lat: f.lat, lng: f.lng, severity,
      dato: f, lectura: { t: lectura.t, aviso: '' },
      marca: { lat: f.lat, lng: f.lng, forma: CATEGORIAS.incendio.forma, color: COLOR },
      rotulo: { icono: 'incendio', categoria: categoriaRotulo('INCENDIO', severity), color: COLOR,
        titulo: f.nombre + (f.estado ? ' · ' + f.estado : ''), lugar: 'NIFC · ' + estadoIncendio(f).toLowerCase(),
        fecha: fechaUTC(f.actualizado || f.descubierto) },
    };
  });
}
/** Lee los datos aunque la capa esté apagada (sin pintarla): para CINE. */
export function precargarCine() { if (!lectura && !cargando) leer().catch(() => {}); }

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
  titulo: 'Incendios forestales en curso en EE. UU. (NIFC · WFIGS)',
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
