/**
 * AETHER Globe · capa «Ciberamenazas».
 *
 *   IODA   caídas de conectividad a Internet por país en las últimas 24 h.
 *          El globo no tiene polígonos de países (solo la textura y un
 *          marcador por capital), así que cada país con caída se marca con
 *          un anillo alrededor de su marcador, del color de su gravedad.
 *          No es un relleno del país.
 *   KEV    vulnerabilidades que CISA ha añadido al catálogo de explotadas
 *          en los últimos 7 días, en el panel lateral, cada una con su
 *          probabilidad de explotación EPSS (FIRST).
 *
 * Empieza apagada y no pide nada hasta que se activa: así no se castiga a
 * las fuentes con cada visita ni pesa en la carga del globo. Mientras está
 * activa se refresca cada 15 min (IODA) y cada hora (KEV).
 *
 * Si una fuente falla, su parte dice «SIN DATOS» (o enseña la última copia
 * de menos de 24 h, marcada como tal) y lo demás sigue funcionando.
 */
import * as THREE from 'three';
import {
  globeGroup, ll2v, COUNTRIES_DEDUP, showPanel, registerPickLayer, registerBeforeFrame,
} from './engine.js';
import { AETHER_STORAGE } from '../core/storage.js';
import { cargarDatos } from '../core/datos.js';
import {
  URLS, ENLACES, TTL, NIVELES_IODA, pedirJSON, conCache, urlIODA, resumirIODA,
  kevRecientes, lotes, urlEPSS, fusionarEPSS,
} from './fuentes-vivas.js';
import {
  botonCapa, lineaEstado, enlace, fichaFlotante, colocarFicha, datosFicha,
  duracion, haceCuanto, cadaTanto, aislarDelGlobo,
} from './capas-ui.js';

const CLAVE_IODA = 'aether_vivo_ioda_v1';
const CLAVE_KEV = 'aether_vivo_kev_v1';
const RADIO = 1.012;

let activa = false;
let boton = null;
let panel = null;
let anillos = null;
let discos = null;        // zona de toque invisible: el anillo es fino y hueco
let puntos = [];          // [{p: resumen IODA, pais}]
let lecturaIODA = null;
let lecturaKEV = null;
let paradas = [];
let iso2a3 = null;
let cargandoIODA = false;
let cargandoKEV = false;

/* ── Datos ──────────────────────────────────────────────────────────── */

async function mapaIso() {
  if (iso2a3) return iso2a3;
  const m = new Map();
  try {
    const { datos } = await cargarDatos();
    for (const [iso3, p] of Object.entries(datos.paises || {})) {
      if (p && typeof p.iso2 === 'string') m.set(p.iso2.toUpperCase(), iso3);
    }
  } catch (_e) { /* sin tabla: los países se listan, pero no se sitúan */ }
  iso2a3 = m;
  return m;
}

async function leerIODA(forzar = false) {
  if (cargandoIODA) return;
  cargandoIODA = true;
  try {
    const tabla = await mapaIso();
    lecturaIODA = await conCache(AETHER_STORAGE, CLAVE_IODA, TTL.ioda, async () => {
      const ahora = Date.now();
      // /outages/events tardaba ~60 s en responder el 14 dic 2026 (/alerts
      // responde en ~12 s, pero trae casi solo BGP y no deja contar fuentes
      // concordantes). Con la copia de 15 min solo se espera la primera vez.
      const json = await pedirJSON(urlIODA(ahora), { timeoutMs: 120000 });
      if (!json || !Array.isArray(json.data)) throw new Error('respuesta de IODA sin datos');
      return resumirIODA(json, tabla, { ahora });
    }, { forzar });
  } finally {
    cargandoIODA = false;
  }
  construirAnillos();
  pintarPanel();
}

async function leerKEV(forzar = false) {
  if (cargandoKEV) return;
  cargandoKEV = true;
  try {
    lecturaKEV = await conCache(AETHER_STORAGE, CLAVE_KEV, TTL.kev, async () => {
      const catalogo = await pedirJSON(URLS.kev, { timeoutMs: 45000 });
      if (!catalogo || !Array.isArray(catalogo.vulnerabilities)) throw new Error('catálogo KEV sin vulnerabilidades');
      const kev = kevRecientes(catalogo, { dias: 7 });
      // EPSS por lotes. Si falla, los KEV se enseñan igual, con EPSS «—».
      const respuestas = [];
      let errorEPSS = null;
      for (const l of lotes(kev.map((k) => k.cve), 50)) {
        try { respuestas.push(await pedirJSON(urlEPSS(l), { timeoutMs: 20000 })); }
        catch (err) { errorEPSS = err.message; }
      }
      return { items: fusionarEPSS(kev, respuestas), version: String(catalogo.catalogVersion || '').slice(0, 20), errorEPSS };
    }, { forzar });
  } finally {
    cargandoKEV = false;
  }
  pintarPanel();
}

/* ── Anillos sobre el globo ─────────────────────────────────────────── */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _Z = new THREE.Vector3(0, 0, 1);
const ESCALA = { 1: 1, 2: 1.3, 3: 1.7 };

function quitarAnillos() {
  for (const o of [anillos, discos]) {
    if (!o) continue;
    globeGroup.remove(o);
    o.geometry.dispose();
    o.material.dispose();
  }
  anillos = discos = null;
}

function construirAnillos() {
  quitarAnillos();
  const porIso = new Map(COUNTRIES_DEDUP.map((c) => [c.iso, c]));
  const lista = lecturaIODA && Array.isArray(lecturaIODA.datos) ? lecturaIODA.datos : [];
  puntos = lista.filter((p) => p.iso3 && porIso.has(p.iso3)).map((p) => ({ p, pais: porIso.get(p.iso3) }));
  if (boton) boton.textContent = '◉ CIBER' + (lecturaIODA && lecturaIODA.estado !== 'sin-datos' ? ' · ' + lista.length : '');
  if (!puntos.length) return;
  anillos = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.026, 0.036, 40),
    new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    puntos.length,
  );
  /* Zona de toque: un disco entero, algo mayor que el anillo, que no se
     dibuja nunca (three.js hace raycast aunque visible sea false). Cubre
     también el marcador: con la capa activa, pulsar un país con caída abre
     la ficha de la caída, que tiene su botón para ver el país. */
  discos = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.042, 16),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    puntos.length,
  );
  discos.visible = false;
  const color = new THREE.Color();
  puntos.forEach(({ p, pais }, i) => {
    const pos = ll2v(pais.lat, pais.lng, RADIO);
    _q.setFromUnitVectors(_Z, pos.clone().normalize());
    const k = ESCALA[p.nivel] || 1;
    _s.set(k, k, k);
    _m.compose(pos, _q, _s);
    anillos.setMatrixAt(i, _m);
    discos.setMatrixAt(i, _m);
    color.set(NIVELES_IODA[p.nivel].color);
    anillos.setColorAt(i, color);
  });
  anillos.instanceMatrix.needsUpdate = true;
  if (anillos.instanceColor) anillos.instanceColor.needsUpdate = true;
  anillos.matrixAutoUpdate = false;
  anillos.visible = activa;
  anillos.renderOrder = 3;
  discos.instanceMatrix.needsUpdate = true;
  discos.matrixAutoUpdate = false;
  globeGroup.add(anillos, discos);
}

/* ── Ficha de un país con caída ─────────────────────────────────────── */

function abrirFicha({ p, pais }, evento) {
  const el = fichaFlotante();
  const nivel = NIVELES_IODA[p.nivel];
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const chip = document.createElement('span');
  chip.className = 'evf-tipo';
  chip.style.color = '#00FFC8';
  chip.style.borderColor = '#00FFC8';
  chip.textContent = '◉ CAÍDA DE CONECTIVIDAD';
  const sev = document.createElement('span');
  sev.className = 'evf-sev';
  sev.style.color = nivel.color;
  sev.style.borderColor = nivel.color;
  sev.textContent = nivel.nombre;
  cab.append(chip, sev);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = pais ? pais.name : p.nombre;
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = 'IODA · Georgia Tech · empezó ' + haceCuanto(p.inicio) + (p.abierta ? ' · sigue abierta' : ' · cerrada');
  el.append(cab, titulo, meta, datosFicha([
    ['DURACIÓN', duracion(p.duracion)],
    ['FUENTES', p.fuentes.join(', ')],
    ['A LA VEZ', p.aLaVez + (p.aLaVez === 1 ? ' fuente' : ' fuentes')],
    ['EVENTOS', p.eventos],
  ]));
  const acciones = document.createElement('div');
  acciones.className = 'evf-acciones';
  if (pais) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'evf-btn';
    b.textContent = 'VER ' + pais.name.toUpperCase();
    b.addEventListener('click', () => { el.classList.remove('open'); showPanel(pais); });
    acciones.appendChild(b);
  }
  acciones.appendChild(enlace(p.url, 'IODA ↗', 'evf-btn'));
  el.appendChild(acciones);
  colocarFicha(el, evento);
}

/* ── Panel lateral ──────────────────────────────────────────────────── */

function crearPanel() {
  panel = document.createElement('aside');
  panel.id = 'ciber-panel';
  panel.setAttribute('aria-label', 'Ciberamenazas');
  panel.hidden = true;
  aislarDelGlobo(panel);
  (document.getElementById('hud') || document.body).appendChild(panel);
}

function seccion(titulo) {
  const s = document.createElement('section');
  const t = document.createElement('div');
  t.className = 'cp-titulo';
  t.textContent = titulo;
  s.appendChild(t);
  return s;
}

function pct(x) {
  return (x * 100).toLocaleString('es-ES', { maximumFractionDigits: x < 0.1 ? 2 : 1 }) + ' %';
}

function pintarPanel() {
  if (!panel) return;
  panel.replaceChildren();
  const cab = document.createElement('div');
  cab.className = 'pm';
  cab.textContent = '// AETHER · CIBERAMENAZAS';
  panel.appendChild(cab);

  /* IODA */
  const s1 = seccion('CAÍDAS DE CONECTIVIDAD · 24 H');
  const lista = lecturaIODA && Array.isArray(lecturaIODA.datos) ? lecturaIODA.datos : [];
  s1.appendChild(lineaEstado('IODA', lecturaIODA, lecturaIODA && lecturaIODA.datos ? lista.length + ' países' : ''));
  if (!lecturaIODA) {
    const m = document.createElement('div');
    m.className = 'cp-nota';
    m.textContent = 'IODA puede tardar hasta un minuto en responder.';
    s1.appendChild(m);
  }
  if (lista.length) {
    const ul = document.createElement('ul');
    ul.className = 'cp-lista';
    const porIso = new Map(COUNTRIES_DEDUP.map((c) => [c.iso, c]));
    for (const p of lista.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'cp-ioda';
      const dot = document.createElement('i');
      dot.style.background = NIVELES_IODA[p.nivel].color;
      const pais = p.iso3 ? porIso.get(p.iso3) : null;
      const nom = enlace(p.url, pais ? pais.name : p.nombre, 'cp-nombre');
      const met = document.createElement('span');
      met.className = 'cp-meta';
      met.textContent = NIVELES_IODA[p.nivel].nombre + ' · ' + duracion(p.duracion) + ' de caída · ' + p.aLaVez + ' fte. a la vez';
      li.append(dot, nom, met);
      ul.appendChild(li);
    }
    s1.appendChild(ul);
    if (lista.length > 12) {
      const m = document.createElement('div');
      m.className = 'cp-nota';
      m.textContent = `y ${lista.length - 12} más; todas marcadas en el globo si su país tiene marcador.`;
      s1.appendChild(m);
    }
  } else if (lecturaIODA && lecturaIODA.estado !== 'sin-datos') {
    const m = document.createElement('div');
    m.className = 'cp-nota';
    m.textContent = 'Ninguna caída por país en las últimas 24 h.';
    s1.appendChild(m);
  }
  panel.appendChild(s1);

  /* KEV + EPSS */
  const s2 = seccion('KEV · EXPLOTADAS · 7 DÍAS');
  const datosKev = lecturaKEV && lecturaKEV.datos;
  const items = datosKev && Array.isArray(datosKev.items) ? datosKev.items : [];
  s2.appendChild(lineaEstado('CISA KEV', lecturaKEV, datosKev ? items.length + ' CVE' : ''));
  if (datosKev && datosKev.errorEPSS) {
    const m = document.createElement('div');
    m.className = 'cp-nota cv-sin';
    m.textContent = 'EPSS sin datos: ' + datosKev.errorEPSS;
    s2.appendChild(m);
  }
  if (items.length) {
    const ul = document.createElement('ul');
    ul.className = 'cp-lista';
    for (const k of items.slice(0, 40)) {
      const li = document.createElement('li');
      li.className = 'cp-kev';
      const fila = document.createElement('div');
      fila.className = 'cp-kev-cab';
      fila.appendChild(enlace(ENLACES.kev(k.cve), k.cve, 'cp-cve'));
      const epss = k.epss == null
        ? Object.assign(document.createElement('span'), { className: 'cp-epss cp-epss-nd', textContent: 'EPSS —', title: 'FIRST aún no ha puntuado este CVE' })
        : enlace(ENLACES.epss(k.cve), 'EPSS ' + pct(k.epss), 'cp-epss' + (k.epss >= 0.5 ? ' cp-epss-alto' : k.epss >= 0.1 ? ' cp-epss-medio' : ''));
      if (k.epss != null && k.percentil != null) epss.title = 'Probabilidad de explotación en 30 días · percentil ' + Math.round(k.percentil * 100);
      fila.appendChild(epss);
      if (k.ransomware) {
        const r = document.createElement('span');
        r.className = 'cp-ransom';
        r.textContent = 'RANSOMWARE';
        r.title = 'CISA: uso conocido en campañas de ransomware';
        fila.appendChild(r);
      }
      const prod = document.createElement('div');
      prod.className = 'cp-meta';
      prod.textContent = k.fecha + ' · ' + [k.proveedor, k.producto].filter(Boolean).join(' · ');
      const nom = document.createElement('div');
      nom.className = 'cp-kev-nombre';
      nom.textContent = k.nombre;
      li.append(fila, prod, nom);
      ul.appendChild(li);
    }
    s2.appendChild(ul);
  } else if (datosKev) {
    const m = document.createElement('div');
    m.className = 'cp-nota';
    m.textContent = 'CISA no ha añadido vulnerabilidades en los últimos 7 días.';
    s2.appendChild(m);
  }
  panel.appendChild(s2);

  const pie = document.createElement('div');
  pie.className = 'cp-pie';
  pie.append(
    'Fuentes: ',
    enlace('https://ioda.inetintel.cc.gatech.edu/', 'IODA', ''), ' · ',
    enlace('https://www.cisa.gov/known-exploited-vulnerabilities-catalog', 'CISA KEV', ''), ' · ',
    enlace('https://www.first.org/epss/', 'FIRST EPSS', ''),
    '. Víctimas de ransomware por país: sin fuente pública consultable desde el navegador.',
  );
  panel.appendChild(pie);
}

/* ── Activar / desactivar ───────────────────────────────────────────── */

function conmutar(b) {
  activa = !activa;
  b.classList.toggle('active', activa);
  b.setAttribute('aria-pressed', String(activa));
  panel.hidden = !activa;
  if (anillos) anillos.visible = activa;
  paradas.forEach((f) => f());
  paradas = [];
  if (!activa) {
    document.getElementById('ev-ficha')?.classList.remove('open');
    return;
  }
  pintarPanel();
  leerIODA();
  leerKEV();
  paradas.push(cadaTanto(() => leerIODA(true), TTL.ioda));
  paradas.push(cadaTanto(() => leerKEV(true), TTL.kev));
}

function iniciar() {
  crearPanel();
  boton = botonCapa({
    id: 'btn-capa-ciber',
    texto: '◉ CIBER',
    titulo: 'Ciberamenazas: caídas de Internet por país (IODA) y vulnerabilidades explotadas de la última semana (CISA KEV con EPSS)',
    orden: 1,
    alPulsar: conmutar,
  });

  // Latido suave de los anillos; nada que hacer con la capa apagada.
  registerBeforeFrame(() => {
    if (!activa || !anillos) return;
    anillos.material.opacity = 0.6 + 0.3 * Math.sin(performance.now() / 420);
  });

  registerPickLayer({
    tocar(raycaster) {
      if (!activa || !discos) return null;
      const o = raycaster.ray.origin;
      const hit = raycaster.intersectObject(discos).find((h) => h.point.dot(o) > h.point.lengthSq());
      if (!hit || typeof hit.instanceId !== 'number') return null;
      return puntos[hit.instanceId] || null;
    },
    // El motor no protege esta llamada: una ficha rota no debe romper el clic.
    abrir(item, evento) {
      try { abrirFicha(item, evento); }
      catch (err) { console.warn('AETHER Globe: no se pudo abrir la ficha:', err); }
    },
  });
}

iniciar();
