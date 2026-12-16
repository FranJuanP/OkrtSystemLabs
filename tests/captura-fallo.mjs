/**
 * Captura de pantalla al fallar, para el artefacto de CI (tests/shots/).
 * Uso: const antes = fallos; …; await capturaSiFalla(p, 'nombre', antes, fallos).
 */
import { mkdirSync } from 'node:fs';

const DIR = new URL('./shots/', import.meta.url);
export async function capturaSiFalla(page, nombre, antes, ahora) {
  if (!(ahora > antes) || !page || page.isClosed()) return;
  try {
    mkdirSync(DIR, { recursive: true });
    const f = new URL(nombre.replace(/[^\w.-]+/g, '_') + '.png', DIR);
    await page.screenshot({ path: f, timeout: 15000 });
    console.log('   (captura del fallo: tests/shots/' + f.pathname.split('/').pop() + ')');
  } catch (_e) { /* sin captura */ }
}
