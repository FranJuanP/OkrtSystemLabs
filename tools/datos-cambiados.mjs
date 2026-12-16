/**
 * ¿Han cambiado los datos respecto a lo publicado?
 *
 * El despliegue programado (cada 15 min, eventos.yml) solo tiene sentido
 * si algún fichero de datos es distinto del que ya está en la web. Este
 * script compara cada uno con su copia publicada, sin contar las marcas de
 * hora (`descargado`), y escribe `cambia=true|false` en $GITHUB_OUTPUT.
 *
 * Despliega igualmente (cambia=true) si:
 *   - un fichero no se puede comparar (falta aquí o en la web, o no es JSON);
 *   - la copia publicada tiene más de 6 h: las capas la dan por caducada a
 *     las 24 h y conviene que la hora de publicación no envejezca tanto.
 *
 * Uso: node tools/datos-cambiados.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pedir } from './data/http.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICADA = 'https://franjuanp.github.io/OkrtSystemLabs/';
const FICHEROS = ['events.json', 'ioda.json', 'ransomware.json', 'ioda-historico.json'];
const MAXIMA_EDAD = 6 * 3600000;

/**
 * El JSON sin sus marcas de hora, como texto comparable: `descargado` y la
 * `ultima_buena` de cada fuente, que en una fuente que responde cambia en
 * cada descarga. El ESTADO de la fuente sí cuenta: si una cae o vuelve, hay
 * que desplegar para que la página lo diga.
 */
export function sinMarcas(j) {
  if (!j || typeof j !== 'object') return JSON.stringify(j);
  const { descargado, ...resto } = j;
  if (resto.fuentes && typeof resto.fuentes === 'object') {
    resto.fuentes = Object.fromEntries(Object.entries(resto.fuentes).map(([id, f]) => {
      if (!f || typeof f !== 'object') return [id, f];
      const { ultima_buena, ...sinFecha } = f;
      return [id, sinFecha];
    }));
  }
  return JSON.stringify(resto);
}

async function cambia(nombre) {
  let local;
  try { local = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', nombre), 'utf8')); } catch (_e) { return `${nombre}: no hay copia local`; }
  let publicado;
  try { publicado = await pedir(PUBLICADA + 'data/' + nombre + '?t=' + Date.now(), { timeoutMs: 20000, intentos: 2 }); } catch (e) { return `${nombre}: sin copia publicada (${e.message})`; }
  const t = Date.parse(publicado && publicado.descargado);
  if (Number.isFinite(t) && Date.now() - t > MAXIMA_EDAD) return `${nombre}: la copia publicada tiene más de 6 h`;
  if (sinMarcas(local) !== sinMarcas(publicado)) return `${nombre}: ha cambiado`;
  return null;
}

async function main() {
  const motivos = [];
  for (const f of FICHEROS) {
    const m = await cambia(f);
    console.log('  ' + (m || `${f}: igual que lo publicado`));
    if (m) motivos.push(m);
  }
  const resultado = motivos.length > 0;
  console.log(resultado ? 'cambia=true: hay que desplegar' : 'cambia=false: nada nuevo, no se despliega');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `cambia=${resultado}\n`);
}

// Solo al ejecutarlo; importado (pruebas) no pide nada a la red.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
