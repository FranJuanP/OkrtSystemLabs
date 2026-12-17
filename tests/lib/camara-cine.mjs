/**
 * Medidas de la cámara de CINE en una página ya cargada (e2e de encuadre).
 * Las usan tests/cine-movil.mjs y la foto del escritorio que guarda.
 */
/** Puntos forzados para los planos (lejos entre sí: vuelos largos). */
export const PUNTOS = [
  { lat: 18, lng: -72, titulo: 'Puerto Príncipe' },
  { lat: 35.7, lng: 139.7, titulo: 'Tokio' },
  { lat: -33.9, lng: 18.4, titulo: 'Ciudad del Cabo' },
];

/** Empieza a apuntar el z máximo de la cámara en cada fotograma. */
export async function vigilarZ(p) {
  await p.evaluate(() => {
    const w = window;
    w.__zMax = 0; w.__zMuestras = [];
    const tic = () => {
      const c = w.__AETHER_GLOBE_DIAG__.camara;
      w.__zMax = Math.max(w.__zMax, c.z);
      w.__zMuestras.push({ t: performance.now(), z: c.z, rotX: c.rotX, rotY: c.rotY });
      if (w.__zMuestras.length > 4000) w.__zMuestras.shift();
      requestAnimationFrame(tic);
    };
    requestAnimationFrame(tic);
  });
}

/** Fuerza un plano en (lat, lng) y espera a que se asiente; devuelve el encuadre y el z máximo del vuelo. */
export async function planoEn(p, punto, timeout = 60000) {
  await p.evaluate(() => { window.__zMax = 0; });
  await p.evaluate((pt) => window.__AETHER_CINE__.siguiente(pt), punto);
  await p.waitForFunction(() => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.volando, null, { timeout: 20000, polling: 20 }).catch(() => {});
  await p.waitForFunction(() => window.__AETHER_CINE__.plano && window.__AETHER_CINE__.plano.asentado, null, { timeout });
  return p.evaluate(() => ({ encuadre: window.__AETHER_CINE__.plano.encuadre, zMaxVuelo: window.__zMax, z: window.__AETHER_CINE__.plano.z }));
}
