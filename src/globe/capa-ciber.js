/**
 * AETHER Globe · capa «Ciberamenazas».
 *
 *   IODA   caídas de conectividad a Internet por país en las últimas 24 h.
 *          Las descarga GitHub Actions cada 15 min (tools/fetch-ciber.mjs)
 *          y las publica en data/ioda.json, en el propio origen: el
 *          navegador no espera el minuto que tarda la API. Cada país con
 *          caída marcada lleva un hexágono (forma y color de CIBER) en su
 *          marcador; la gravedad va en el tamaño y el halo. Con una sola
 *          fuente de IODA no se marca.
 *   RANSOMWARE  recuento de publicaciones de víctimas (RansomLook, cada
 *          hora, data/ransomware.json). Por país solo si la fuente trae el
 *          país; hoy no lo trae.
 *   KEV    vulnerabilidades que CISA ha añadido al catálogo de explotadas
 *          en los últimos 7 días, en el panel lateral, cada una con su
 *          probabilidad de explotación EPSS (FIRST).
 *
 * Empieza apagada y no pide nada hasta que se activa. Mientras está activa
 * relee cada 15 min (IODA y ransomware) y cada hora (KEV).
 *
 * Si una fuente falla, su parte dice «SIN DATOS» (o enseña la última copia
 * de menos de 24 h, marcada como tal) y lo demás sigue funcionando.
 */
import * as THREE from 'three';
import {
  globeGroup, ll2v, COUNTRIES_DEDUP, showPanel, registerPickLayer, registerBeforeFrame,
} from './engine.js';
import { AETHER_STORAGE } from '../core/storage.js';
import {
  URLS, ENLACES, TTL, NIVELES_IODA, pedirJSON, conCache,
  kevRecientes, lotes, urlEPSS, fusionarEPSS,
} from './fuentes-vivas.js';
import { CATEGORIAS, distintivo } from './categorias.js';
import { geometria, materialHalo, orientacion } from './formas3d.js';
import { nombrePaisES } from '../core/lugares.js';
import { gravedadCiber, fechaUTC, categoriaRotulo } from './cine-sorteo.js';
import {
  botonCapa, lineaEstado, enlace, fichaFlotante, colocarFicha, datosFicha,
  haceCuanto, cadaTanto, aislarDelGlobo,
} from './capas-ui.js';
import {
  datosCaidaIODA, caidasIODA, lineaIODA, notaIODA, notaRansom, metaKEV,
} from './textos-capas.js';

const CLAVE_IODA = 'aether_vivo_ioda_v2';
const CLAVE_RANSOM = 'aether_vivo_ransom_v1';
const CLAVE_KEV = 'aether_vivo_kev_v1';
// Justo por encima del marcador del país y mayor que él, para rodearlo. Más
// alto se desplaza por paralaje hacia el país vecino cerca del borde.
const RADIO = 1.016;
const TAM = 2;
const COLOR = CATEGORIAS.ciber.color;

let activa = false;
let boton = null;
let panel = null;
let marcas = null;
let halos = null;
let puntos = [];          // [{p: país de data/ioda.json, pais}]
let lecturaIODA = null;
let lecturaRansom = null;
let lecturaKEV = null;
let paradas = [];
let cargandoIODA = false;
let cargandoRansom = false;
let cargandoKEV = false;

/* ── Datos ──────────────────────────────────────────────────────────── */

/** Un fichero de data/ publicado por el despliegue, en el propio origen. */
async function leerPropio(nombre) {
  const url = new URL('data/' + nombre, document.baseURI).href;
  const j = await pedirJSON(url, { timeoutMs: 20000 });
  if (!j || j.esquema !== 1 || !Number.isFinite(Date.parse(j.descargado))) throw new Error(nombre + ' no disponible');
  // Una copia de más de 24 h no vale como dato «vivo».
  if (Date.now() - Date.parse(j.descargado) > 24 * 3600000) throw new Error(nombre + ' caducado');
  return j;
}

async function leerIODA(forzar = false) {
  if (cargandoIODA) return;
  cargandoIODA = true;
  try {
    lecturaIODA = await conCache(AETHER_STORAGE, CLAVE_IODA, TTL.ioda, () => leerPropio('ioda.json'), { forzar });
  } finally {
    cargandoIODA = false;
  }
  construirMarcas();
  pintarPanel();
}

async function leerRansom(forzar = false) {
  if (cargandoRansom) return;
  cargandoRansom = true;
  try {
    lecturaRansom = await conCache(AETHER_STORAGE, CLAVE_RANSOM, TTL.ioda, () => leerPropio('ransomware.json'), { forzar });
  } finally {
    cargandoRansom = false;
  }
  pintarPanel();
}

function paisesIODA() {
  const d = lecturaIODA && lecturaIODA.datos;
  return d && Array.isArray(d.paises) ? d.paises.filter((p) => p && NIVELES_IODA[p.nivel]) : [];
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

/* ── Hexágonos sobre el globo ───────────────────────────────────────── */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

function quitarMarcas() {
  for (const o of [marcas, halos]) {
    if (!o) continue;
    globeGroup.remove(o);
    o.material.dispose(); // geometrías compartidas (formas3d.js)
  }
  marcas = halos = null;
}

function construirMarcas() {
  quitarMarcas();
  const porIso = new Map(COUNTRIES_DEDUP.map((c) => [c.iso, c]));
  const lista = paisesIODA();
  puntos = lista.filter((p) => p.iso3 && porIso.has(p.iso3)).map((p) => ({ p, pais: porIso.get(p.iso3) }));
  if (boton) boton.textContent = '⬡ CIBER' + (lecturaIODA && lecturaIODA.estado === 'sin-datos' ? ' · SIN DATOS' : lecturaIODA ? ' · ' + lista.length : '');
  if (!puntos.length) return;
  marcas = new THREE.InstancedMesh(geometria('hexagono'), new THREE.MeshBasicMaterial({}), puntos.length);
  halos = new THREE.InstancedMesh(geometria('hexagono', true), materialHalo(), puntos.length);
  // Jerarquía: los marcadores de esta capa no aportan al bloom (solo los
  // CRÍTICOS de países y eventos lo hacen); engine.js los oculta en el pase
  // de brillo.
  marcas.userData.sinBrillo = halos.userData.sinBrillo = true;
  marcas.userData.ocultarEnCine = halos.userData.ocultarEnCine = true; // CINE: un único foco
  const color = new THREE.Color();
  puntos.forEach(({ p, pais }, i) => {
    const pos = ll2v(pais.lat, pais.lng, RADIO);
    orientacion(pos, _q);
    const n = NIVELES_IODA[p.nivel];
    _s.set(n.escala * TAM, n.escala * TAM, n.escala * TAM);
    _m.compose(pos, _q, _s);
    marcas.setMatrixAt(i, _m);
    halos.setMatrixAt(i, _m);
    color.set(COLOR);
    marcas.setColorAt(i, color);
    color.multiplyScalar(n.halo);
    halos.setColorAt(i, color);
  });
  for (const im of [marcas, halos]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.matrixAutoUpdate = false;
    im.visible = activa;
    im.renderOrder = 3;
    globeGroup.add(im);
  }
}


/* ── Ficha de un país con caída ─────────────────────────────────────── */

function abrirFicha({ p, pais }, evento) {
  const el = fichaFlotante();
  const nivel = NIVELES_IODA[p.nivel];
  const cab = document.createElement('div');
  cab.className = 'evf-cab';
  const chip = distintivo('ciber', 'CAÍDA DE CONECTIVIDAD');
  const sev = document.createElement('span');
  sev.className = 'evf-sev';
  sev.textContent = nivel.nombre;
  cab.append(chip, sev);
  const titulo = document.createElement('div');
  titulo.className = 'evf-titulo';
  titulo.textContent = pais ? pais.name : (nombrePaisES(p.iso2) || p.nombre);
  const meta = document.createElement('div');
  meta.className = 'evf-meta';
  meta.textContent = 'IODA · Georgia Tech · empezó ' + haceCuanto(p.inicio) + (p.abierta ? ' · sigue abierta' : ' · cerrada');
  el.append(cab, titulo, meta, datosFicha(datosCaidaIODA(p)));
  const acciones = document.createElement('div');
  acciones.className = 'evf-acciones';
  if (pais) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'evf-btn';
    b.textContent = 'Ver ' + pais.name;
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

function pctEPSS(x) {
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
  const lista = paisesIODA();
  const datosIODA = lecturaIODA && lecturaIODA.datos;
  s1.appendChild(lineaEstado('IODA', lecturaIODA, datosIODA ? lineaIODA(lista.length, haceCuanto(Date.parse(datosIODA.descargado))) : ''));
  if (lista.length) {
    const ul = document.createElement('ul');
    ul.className = 'cp-lista';
    const porIso = new Map(COUNTRIES_DEDUP.map((c) => [c.iso, c]));
    for (const p of lista.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'cp-ioda';
      const dot = document.createElement('i');
      dot.style.background = COLOR;
      dot.style.opacity = String(0.35 + 0.65 * NIVELES_IODA[p.nivel].halo);
      const pais = p.iso3 ? porIso.get(p.iso3) : null;
      const nom = enlace(p.url, pais ? pais.name : (nombrePaisES(p.iso2) || p.nombre), 'cp-nombre');
      const met = document.createElement('span');
      met.className = 'cp-meta';
      met.textContent = NIVELES_IODA[p.nivel].nombre + ' · ' + caidasIODA(p.caidas);
      li.append(dot, nom, met);
      ul.appendChild(li);
    }
    s1.appendChild(ul);
  } else if (datosIODA) {
    const m = document.createElement('div');
    m.className = 'cp-nota';
    m.textContent = 'Ningún país con caída confirmada por dos fuentes de IODA a la vez.';
    s1.appendChild(m);
  }
  if (datosIODA && datosIODA.resumen) {
    const r = datosIODA.resumen;
    const m = document.createElement('div');
    m.className = 'cp-nota';
    m.textContent = notaIODA(r);
    s1.appendChild(m);
  }
  panel.appendChild(s1);

  /* Ransomware */
  const sR = seccion('RANSOMWARE · PUBLICACIONES DE VÍCTIMAS');
  const dR = lecturaRansom && lecturaRansom.datos;
  sR.appendChild(lineaEstado('RansomLook', lecturaRansom, dR ? dR.ultimas24h + ' en 24 h · publicado ' + haceCuanto(Date.parse(dR.descargado)) : ''));
  if (dR) {
    const paises = Object.entries(dR.porPais || {}).sort((a, b) => b[1] - a[1]);
    const m = document.createElement('div');
    m.className = 'cp-nota';
    if (paises.length) {
      m.textContent = 'Por país: ' + paises.slice(0, 10).map(([c, n]) => (nombrePaisES(c) || c) + ' ' + n).join(' · ');
    } else {
      m.textContent = notaRansom(dR);
    }
    sR.appendChild(m);
    if (Array.isArray(dR.grupos) && dR.grupos.length) {
      const g = document.createElement('div');
      g.className = 'cp-meta';
      g.textContent = 'Grupos más activos: ' + dR.grupos.slice(0, 5).map((x) => x.grupo + ' ' + x.n).join(' · ');
      sR.appendChild(g);
    }
  }
  panel.appendChild(sR);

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
        : enlace(ENLACES.epss(k.cve), 'EPSS ' + pctEPSS(k.epss), 'cp-epss' + (k.epss >= 0.5 ? ' cp-epss-alto' : k.epss >= 0.1 ? ' cp-epss-medio' : ''));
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
      prod.textContent = metaKEV(k);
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
    enlace('https://www.ransomlook.io/', 'RansomLook', ''), ' · ',
    enlace('https://www.cisa.gov/known-exploited-vulnerabilities-catalog', 'CISA KEV', ''), ' · ',
    enlace('https://www.first.org/epss/', 'FIRST EPSS', ''),
    '. IODA y RansomLook los descarga el despliegue y se leen del propio sitio.',
  );
  panel.appendChild(pie);
}

/* ── Activar / desactivar ───────────────────────────────────────────── */

/* ── CINE ───────────────────────────────────────────────────────────── */

/** Caídas de conectividad por país (IODA) para CINE: solo con lectura fresca. KEV no entra: no tiene lugar. */
export function candidatosCine() {
  if (!lecturaIODA || lecturaIODA.estado !== 'vivo') return [];
  const t = lecturaIODA.datos && lecturaIODA.datos.descargado;
  return puntos.map(({ p, pais }) => {
    const severity = gravedadCiber(p.nivel);
    return {
      id: 'ioda:' + pais.iso, grupo: 'ciber', lat: pais.lat, lng: pais.lng, severity,
      dato: p, pais, lectura: { t: t || lecturaIODA.t, aviso: '' },
      marca: { lat: pais.lat, lng: pais.lng, forma: CATEGORIAS.ciber.forma, color: COLOR },
      rotulo: { icono: 'ciber', categoria: categoriaRotulo('CIBER', severity), color: COLOR,
        titulo: 'Caída de conectividad ' + NIVELES_IODA[p.nivel].nombre.toLowerCase() + ' · ' + pais.name,
        lugar: 'IODA', fecha: fechaUTC(t) },
    };
  });
}
/** Lee IODA aunque la capa esté apagada (sin pintarla): para CINE. */
export function precargarCine() { if (!lecturaIODA && !cargandoIODA) leerIODA().catch(() => {}); }

function conmutar(b) {
  activa = !activa;
  b.classList.toggle('active', activa);
  b.setAttribute('aria-pressed', String(activa));
  panel.hidden = !activa;
  for (const o of [marcas, halos]) if (o) o.visible = activa;
  paradas.forEach((f) => f());
  paradas = [];
  if (!activa) {
    document.getElementById('ev-ficha')?.classList.remove('open');
    return;
  }
  pintarPanel();
  leerIODA();
  leerRansom();
  leerKEV();
  paradas.push(cadaTanto(() => leerIODA(true), TTL.ioda));
  paradas.push(cadaTanto(() => leerRansom(true), TTL.ioda));
  paradas.push(cadaTanto(() => leerKEV(true), TTL.kev));
}

function iniciar() {
  crearPanel();
  boton = botonCapa({
    id: 'btn-capa-ciber',
    texto: '⬡ CIBER',
    titulo: 'Ciberamenazas: caídas de Internet por país (IODA), publicaciones de ransomware (RansomLook) y vulnerabilidades explotadas de la última semana (CISA KEV con EPSS)',
    orden: 1,
    alPulsar: conmutar,
  });

  // Latido suave del halo; nada que hacer con la capa apagada.
  registerBeforeFrame(() => {
    if (!activa || !halos) return;
    halos.material.opacity = 0.4 + 0.25 * Math.sin(performance.now() / 420);
  });

  registerPickLayer({
    tocar(raycaster) {
      if (!activa || !halos) return null;
      const o = raycaster.ray.origin;
      const hit = raycaster.intersectObject(halos).find((h) => h.point.dot(o) > h.point.lengthSq());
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
