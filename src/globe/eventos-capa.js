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
 *
 * Jerarquía (jerarquia.js): el tamaño, el halo, el bloom y la opacidad
 * salen de la gravedad y del zoom; si dos eventos se solapan en pantalla,
 * el menos grave se reduce y se atenúa; con zoom lejano los cercanos van
 * en un único marcador con su número, en el color de su mayor gravedad,
 * que se abre al acercarse o al pulsarlo. Se pulsan por distancia en
 * pantalla: el área de toque no encoge con el marcador.
 */
import * as THREE from 'three';
import {
  globeGroup, ll2v, COUNTRIES_DEDUP, showPanel, registerPickLayer, flyTo,
  registerLabelPainter, estadoCamara, RISK_HEX, uniformesMarcadores, FOV_CAMARA, estadoCine,
} from './engine.js';
import {
  nivelDe, RANGO, escalaZoom, alfaBajo, resolverSolapes, agrupar, Z_AGRUPAR,
  gravedadDeRango, radioToque, conJerarquia, FOCO_CINE, RESTO_CINE,
} from './jerarquia.js';
import { INTERVALO_ETIQUETAS_MS } from './etiquetas.js';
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
import { esViejo } from './cine-actualidad.js';
/** Opacidad de un suceso de más de 72 h en la vista normal. */
const ATENUADO = 0.5;

/* ── Estado de la capa ──────────────────────────────────────────────── */
let puntos = [];          // [{ev, lat, lng, aproximado}]
let mallas = [];          // [{forma, marcas, halos, indices}] una por forma
let visible = true;
const RADIO = 1.032;

const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _w = new THREE.Vector3();

/* Por punto: posición local, orientación, escala de su gravedad y rango. */
let estado = [];
let solapes = new Map();      // índice de punto → PERDEDOR
let grupos = [];              // [{ids, pos, lat, lng, rango}]
let enGrupo = new Set();
let zActual = -1;
let ultimoCalculo = -1e9;
let versionCine = -1;
/** Radio del marcador de evento a escala 1 (formas3d: placas de 0,015–0,017). */
const RADIO_MARCA = 0.016;

function construir() {
  if (!puntos.length) return;
  const porForma = new Map();
  puntos.forEach((p, i) => {
    const forma = TIPOS[tipoDe(p.ev)].forma;
    if (!porForma.has(forma)) porForma.set(forma, []);
    porForma.get(forma).push(i);
  });
  const color = new THREE.Color();
  const matMarca = conJerarquia(new THREE.MeshBasicMaterial({}), uniformesMarcadores);
  const matHalo = conJerarquia(materialHalo(), uniformesMarcadores);
  estado = puntos.map((p) => {
    const sev = p.ev.severity;
    const pos = ll2v(p.lat, p.lng, RADIO);
    // Fecha del último dato (EONET y GDACS: su actualización): de más de
    // 72 h, en la vista normal, atenuado y sin halo.
    const t = new Date(p.ev.actualizado || p.ev.time).getTime();
    return { pos, q: orientacion(pos, new THREE.Quaternion()), base: ESCALA[sev] || 1, sev, rango: RANGO[sev] || RANGO.MEDIUM, t };
  });
  for (const [forma, indices] of porForma) {
    // Geometrías propias (las de formas3d se comparten con otras capas):
    // llevan los atributos por instancia de la jerarquía.
    const gm = geometria(forma).clone(), gh = geometria(forma, true).clone();
    for (const g of [gm, gh]) {
      g.setAttribute('aBrillo', new THREE.InstancedBufferAttribute(new Float32Array(indices.length), 1));
      g.setAttribute('aAlfa', new THREE.InstancedBufferAttribute(new Float32Array(indices.length).fill(1), 1));
    }
    const marcas = new THREE.InstancedMesh(gm, matMarca, indices.length);
    const halos = new THREE.InstancedMesh(gh, matHalo, indices.length);
    indices.forEach((ip, j) => {
      const p = puntos[ip];
      color.set(TIPOS[tipoDe(p.ev)].color);
      marcas.setColorAt(j, color);
      // Con mezcla aditiva, oscurecer el color es atenuar el halo: el de
      // su gravedad por el de la jerarquía (CRÍTICO moderado, ALTO tenue).
      color.multiplyScalar((GRAVEDAD[p.ev.severity] || GRAVEDAD.MEDIUM).halo * nivelDe(p.ev.severity).halo);
      halos.setColorAt(j, color);
    });
    for (const im of [marcas, halos]) {
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.matrixAutoUpdate = false;
      im.visible = visible;
      globeGroup.add(im);
    }
    mallas.push({ forma, marcas, halos, indices });
  }
  actualizar();
}

/** Tamaño y opacidad de cada evento según gravedad, zoom, solapes y grupos. */
function actualizar() {
  const z = estadoCamara().z;
  zActual = z;
  const ahora = Date.now();
  const kz = escalaZoom(z), bajo = alfaBajo(z);
  // CINE: un único foco (el suceso del plano); el resto, punto mínimo.
  const cine = estadoCine();
  versionCine = cine.version;
  // Con la capa apagada, CINE enseña su foco igual, pero no el resto.
  const soloFoco = cine.activo && !visible;
  const verMallas = visible || (cine.activo && !!cine.evento);
  for (const m of mallas) {
    m.marcas.visible = m.halos.visible = verMallas;
    const aM = m.marcas.geometry.attributes, aH = m.halos.geometry.attributes;
    m.indices.forEach((ip, j) => {
      const e = estado[ip];
      const nv = cine.activo ? (cine.evento === puntos[ip] ? FOCO_CINE : RESTO_CINE) : nivelDe(e.sev);
      const sol = cine.activo ? null : solapes.get(ip);
      const viejo = !cine.activo && esViejo(e.t, ahora);
      const a = (enGrupo.has(ip) && !cine.activo) || (soloFoco && nv !== FOCO_CINE) ? 0 : nv.alfa * (e.sev === 'LOW' && !cine.activo ? bajo : 1) * (sol ? sol.alfa : 1) * (viejo ? ATENUADO : 1);
      const k = a > 0.01 ? e.base * nv.escala * kz * (sol ? sol.escala : 1) : 0;
      _s.set(k, k, k);
      m.marcas.setMatrixAt(j, _m.compose(e.pos, e.q, _s));
      const kh = nv.halo > 0 && !viejo ? k : 0;
      _s.set(kh, kh, kh);
      m.halos.setMatrixAt(j, _m.compose(e.pos, e.q, _s));
      aM.aAlfa.array[j] = aH.aAlfa.array[j] = a;
      aM.aBrillo.array[j] = aH.aBrillo.array[j] = nv.bloom;
    });
    for (const im of [m.marcas, m.halos]) {
      im.instanceMatrix.needsUpdate = true;
      im.geometry.attributes.aAlfa.needsUpdate = true;
      im.geometry.attributes.aBrillo.needsUpdate = true;
    }
  }
}

/** Solapes y grupos en pantalla (cada INTERVALO_ETIQUETAS_MS). */
function recalcular(w2s) {
  const z = estadoCamara().z, kz = escalaZoom(z), bajo = alfaBajo(z);
  const pxPorUnidad = innerHeight / (2 * Math.max(0.05, z - 1) * Math.tan(FOV_CAMARA * Math.PI / 360));
  const enPantalla = [];
  estado.forEach((e, ip) => {
    if (e.sev === 'LOW' && bajo <= 0) return;
    const sc = w2s(e.pos); if (!sc) return;
    const nv = nivelDe(e.sev);
    const r = RADIO_MARCA * e.base * nv.escala * kz * (nv.halo > 0 ? 1.4 : 1) * pxPorUnidad;
    enPantalla.push({ id: ip, x: sc.x, y: sc.y, r, rango: e.rango });
  });
  grupos = [];
  enGrupo = new Set();
  if (z >= Z_AGRUPAR) {
    for (const g of agrupar(enPantalla)) {
      const pos = new THREE.Vector3();
      let lat = 0, lng = 0;
      for (const ip of g.ids) { pos.add(estado[ip].pos); lat += puntos[ip].lat; lng += puntos[ip].lng; enGrupo.add(ip); }
      pos.normalize().multiplyScalar(RADIO);
      grupos.push({ ids: g.ids, rango: g.rango, pos, lat: lat / g.ids.length, lng: lng / g.ids.length });
    }
  }
  solapes = resolverSolapes(enPantalla.filter((it) => !enGrupo.has(it.id)));
  actualizar();
}

/** Los grupos: un círculo con el número, en el color de su mayor gravedad. */
function pintarGrupos(ctx, w2s) {
  if (!mallas.length) return;
  const ahora = performance.now();
  if (ahora - ultimoCalculo >= INTERVALO_ETIQUETAS_MS) { ultimoCalculo = ahora; recalcular(w2s); }
  else if (Math.abs(estadoCamara().z - zActual) > 0.002 || estadoCine().version !== versionCine) actualizar();
  if (!visible || !grupos.length || estadoCine().activo) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px "Space Mono",monospace';
  for (const g of grupos) {
    const sc = w2s(g.pos); if (!sc) continue;
    const col = RISK_HEX[gravedadDeRango(g.rango)];
    const r = g.ids.length > 9 ? 9 : 7.5;
    ctx.globalAlpha = Math.min(1, (sc.f - 0.1) / 0.35);
    ctx.beginPath(); ctx.arc(sc.x, sc.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4,10,16,0.78)'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillText(String(g.ids.length), sc.x, sc.y + 0.5);
  }
  ctx.restore();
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

/** Rótulo de CINE de un suceso: categoría, título, lugar y fecha (UTC). */
export function rotuloEvento(p) {
  const ev = p.ev;
  const tipo = TIPOS[tipoDe(ev)];
  const t = new Date(ev.time);
  const fecha = Number.isFinite(t.getTime())
    ? t.toISOString().slice(8, 10) + '/' + t.toISOString().slice(5, 7) + '/' + t.toISOString().slice(0, 4) + ' · ' + t.toISOString().slice(11, 16) + ' UTC'
    : '';
  return {
    icono: tipo.categoria,
    categoria: (tipo.nombre || '') + (SEV_ES[ev.severity] ? ' · ' + SEV_ES[ev.severity] : ''),
    color: tipo.color,
    titulo: ev.title || 'Sin título',
    lugar: ev.location || '',
    fecha,
  };
}
/** Grupo del sorteo de CINE de cada categoría (cine-sorteo.js); las demás no entran. */
const GRUPO_CINE = {
  conflicto: 'conflicto', seguridad: 'seguridad', sinatribuir: 'sinatribuir',
  incendio: 'incendio', volcan: 'natural', clima: 'natural',
};
/** Fuentes cuya última descarga falló: sus sucesos no son frescos. */
let fuentesCaidas = new Set();
/** Lectura de events.json para el pie del panel de incidencia: { t, aviso }. */
let lecturaEv = { t: null, aviso: '' };

/**
 * Los sucesos para el sorteo de CINE: solo los de coordenadas propias (no
 * los situados junto a la capital) y de fuentes al día, con su grupo.
 */
export function sucesosParaCine() {
  const out = [];
  puntos.forEach((p, i) => {
    const tipo = TIPOS[tipoDe(p.ev)];
    const grupo = GRUPO_CINE[tipo.categoria];
    if (!grupo || p.aproximado || p.ev.ubicacionAproximada) return;
    if (fuentesCaidas.has(etiquetaFuente(p.ev)) || fuentesCaidas.has(p.ev.source)) return;
    out.push({
      id: p.ev.id || 'ev' + i, grupo, lat: p.lat, lng: p.lng, severity: p.ev.severity, time: p.ev.time, punto: p,
      lectura: lecturaEv,
    });
  });
  return out;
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
    // Los grupos se pintan en el lienzo de etiquetas: pintarGrupos mira visible.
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
  // Con la leyenda plegada el aviso no se ve: un indicador ámbar junto a la pestaña.
  const sum = det.querySelector('summary');
  if (sum && !sum.querySelector('.leg-ev-indicador')) {
    const ind = document.createElement('span');
    ind.className = 'leg-ev-indicador';
    ind.textContent = '▲';
    const texto = caidas.map(textoSinActualizar).join(' · ');
    ind.title = texto;
    ind.setAttribute('role', 'img');
    ind.setAttribute('aria-label', 'Aviso: ' + texto);
    sum.appendChild(ind);
  }
}

async function iniciar() {
  const lectura = await cargarEventos();
  if (!lectura.ok) return;
  avisarFuentes(lectura);
  fuentesCaidas = new Set(fuentesSinActualizar(lectura).flatMap((f) => [f.id, f.etiqueta]));
  lecturaEv = { t: lectura.descargado ? lectura.descargado.getTime() : null, aviso: '' };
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

  registerLabelPainter(pintarGrupos);
  registerPickLayer({
    tocar(raycaster) {
      if (!mallas.length || !visible) return null;
      // Por distancia del rayo a cada evento, con un radio de toque fijo en
      // píxeles: los puntos pequeños se aciertan igual que los grandes. Solo
      // la cara visible: un punto está de cara a la cámara si su producto
      // con el origen del rayo supera su radio al cuadrado.
      const ray = raycaster.ray, o = ray.origin;
      let mejor = null;
      const probar = (local, item, holgura) => {
        _w.copy(local).applyMatrix4(globeGroup.matrixWorld);
        if (_w.dot(o) <= _w.lengthSq()) return;
        const tol = radioToque(_w.distanceTo(o), FOV_CAMARA, innerHeight) * holgura;
        const r = ray.distanceToPoint(_w) / tol;
        if (r < 1 && (!mejor || r < mejor.r)) mejor = { r, item };
      };
      for (const g of grupos) probar(g.pos, { grupo: g }, 1.4);
      if (mejor) return mejor.item;
      estado.forEach((e, ip) => { if (!enGrupo.has(ip)) probar(e.pos, puntos[ip], 1); });
      return mejor ? mejor.item : null;
    },
    abrir(item, evento) {
      // Un grupo se abre acercándose a él: por debajo de Z_AGRUPAR se separa.
      if (item && item.grupo) { flyTo(item.grupo.lat, item.grupo.lng, Math.min(estadoCamara().z, Z_AGRUPAR - 0.8)); return; }
      abrirFicha(item, evento);
    },
  });
}

montarLeyendaCategorias();
iniciar();
