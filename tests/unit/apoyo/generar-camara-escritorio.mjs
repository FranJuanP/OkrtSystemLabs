/**
 * Genera tests/unit/apoyo/camara-escritorio.json: la cámara de CINE en
 * escritorio (encuadres, franjas y vuelos) tal como estaba antes del
 * encuadre adaptado a móvil y tableta. Lo compara camara-escritorio.test.mjs.
 * Solo se vuelve a generar si se cambia a propósito la cámara del escritorio.
 *   node tests/unit/apoyo/generar-camara-escritorio.mjs
 */
import { writeFileSync } from 'node:fs';
import { encuadre, franjas } from '../../../src/globe/cine-plano.js';
import { crearVueloCine } from '../../../src/globe/cine-vuelo.js';

export const VISTAS = [[1440, 900], [1920, 1080], [1366, 768], [2560, 1080], [1024, 768], [1180, 820], [1280, 720]];
export const SUCESOS = [];
for (let lat = -70; lat <= 70; lat += 20) for (let lng = -180; lng < 180; lng += 45) SUCESOS.push({ lat, lng: lng + 7 });
export const VUELOS = [
  [{ rotX: 0.3, rotY: -1.2, z: 2.8 }, { rotX: -0.5, rotY: 1.9, z: 2.5 }],
  [{ rotX: 0.1, rotY: 0, z: 3.0 }, { rotX: 0.15, rotY: -Math.PI, z: 3.1 }],
  [{ rotX: 1.0, rotY: 0.4, z: 2.4 }, { rotX: -1.1, rotY: 0.6, z: 2.9 }],
];
const r = (x) => +x.toFixed(9);

const salida = { franjas: {}, encuadres: [], vuelos: [] };
for (const [ancho, alto] of VISTAS) {
  salida.franjas[`${ancho}x${alto}`] = franjas(ancho, alto);
  for (const s of SUCESOS) for (const lado of [0, 1]) {
    const e = encuadre(s, { ancho, alto, fov: 42 }, lado);
    salida.encuadres.push({ vista: [ancho, alto], s, lado, e: { lat: r(e.lat), lng: r(e.lng), z: e.z, inclinacion: r(e.inclinacion), objetivo: { x: r(e.objetivo.x), y: r(e.objetivo.y) } } });
  }
}
for (const [ini, fin] of VUELOS) {
  const v = crearVueloCine(ini, fin, { velIni: { rotY: 1e-5, z: -1e-5 }, velFin: { rotY: -1e-5, z: -1e-5 } });
  salida.vuelos.push({ ini, fin, duracion: v.duracion, subida: r(v.subida), muestras: [0.25, 0.5, 0.75].map((u) => { const p = v.en(u); return { u, z: r(p.z), m: p.m.map(r) }; }) });
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  writeFileSync(new URL('./camara-escritorio.json', import.meta.url), JSON.stringify(salida));
  console.log(salida.encuadres.length, 'encuadres');
}
