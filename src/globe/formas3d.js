/**
 * AETHER Globe · geometrías 3D de cada forma de categoría (categorias.js).
 *
 * Son placas finas tendidas en el plano tangente al globo (el eje Y apunta
 * hacia fuera): vistas desde la cámara se leen como su forma plana, la
 * misma del icono de la ficha y la leyenda. Un prisma de tres lados es un
 * triángulo; de cuatro, un rombo (o un cuadrado, girado 45°); de seis, un
 * hexágono. El halo usa la MISMA forma, mayor y translúcida.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ALTO = 0.005; // grosor de la placa
const cache = new Map();

const _n = new THREE.Vector3();
const _e = new THREE.Vector3();
const _sur = new THREE.Vector3();
const _base = new THREE.Matrix4();
const _NORTE = new THREE.Vector3(0, 1, 0); // en ll2v el eje Y es el norte

/**
 * Orientación de un marcador en `pos`: su eje Y hacia fuera del globo y su
 * eje Z hacia el sur, así que la «parte de arriba» de cada forma apunta
 * siempre al norte. Sin esto el giro alrededor de la normal cambia con el
 * punto, y un triángulo puede verse como el invertido, o un cuadrado como
 * un rombo.
 */
export function orientacion(pos, q = new THREE.Quaternion()) {
  _n.copy(pos).normalize();
  _e.crossVectors(_NORTE, _n);
  if (_e.lengthSq() < 1e-10) _e.set(1, 0, 0); // en los polos el este no está definido
  _e.normalize();
  _sur.crossVectors(_e, _n);
  _base.makeBasis(_e, _n, _sur);
  return q.setFromRotationMatrix(_base);
}

/**
 * Prisma regular de `lados` lados, girado `giro` radianes sobre su eje. Con
 * giro 0 el primer vértice queda en +Z, que orientacion() lleva al sur.
 */
function placa(radio, lados, giro = 0) {
  const g = new THREE.CylinderGeometry(radio, radio, ALTO, lados);
  g.rotateY(giro);
  g.translate(0, ALTO / 2, 0);
  return g;
}

function crear(forma) {
  switch (forma) {
    case 'rombo': {
      const g = placa(0.017, 4, 0);
      g.scale(0.62, 1, 1.3); // rombo alto y estrecho: no se confunde con el cuadrado
      return g;
    }
    case 'cuadrado':
      return placa(0.0155, 4, Math.PI / 4);
    case 'triangulo':
      return placa(0.016, 3, Math.PI);
    case 'triangulo-invertido':
      return placa(0.016, 3, 0);
    case 'hexagono':
      return placa(0.015, 6, 0);
    case 'cruz': {
      const a = new THREE.BoxGeometry(0.026, ALTO, 0.009);
      const b = new THREE.BoxGeometry(0.009, ALTO, 0.026);
      const g = mergeGeometries([a, b]);
      a.dispose(); b.dispose();
      g.translate(0, ALTO / 2, 0);
      return g;
    }
    case 'aspa': {
      const a = new THREE.BoxGeometry(0.028, ALTO, 0.008);
      const b = new THREE.BoxGeometry(0.008, ALTO, 0.028);
      const g = mergeGeometries([a, b]);
      a.dispose(); b.dispose();
      g.rotateY(Math.PI / 4); // la cruz girada 45°: una X
      g.translate(0, ALTO / 2, 0);
      return g;
    }
    case 'ondas':
    case 'circulo':
      return placa(0.011, 24, 0);
    case 'punto':
    default:
      return placa(0.007, 12, 0);
  }
}

/**
 * Geometría compartida de una forma (no se libera: se reutiliza). Con
 * `halo`, la misma forma 1,8 veces mayor.
 */
export function geometria(forma, halo = false) {
  const k = forma + (halo ? ':halo' : '');
  if (!cache.has(k)) {
    const g = crear(forma);
    if (halo) g.scale(1.8, 1, 1.8);
    cache.set(k, g);
  }
  return cache.get(k);
}

/** Material del halo: la intensidad va en el color de cada instancia. */
export function materialHalo() {
  return new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}

/** Anillo plano (para las ondas de los sismos), en el plano tangente. */
export function geometriaOnda() {
  if (!cache.has('onda')) {
    const g = new THREE.RingGeometry(0.02, 0.024, 40);
    g.rotateX(-Math.PI / 2); // de XY a XZ: perpendicular al eje Y, que mira hacia fuera
    cache.set('onda', g);
  }
  return cache.get('onda');
}
