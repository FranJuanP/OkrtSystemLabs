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
import { fileURLToPath } from 'node:url';
import { pedir } from './data/http.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICADA = 'https://franjuanp.github.io/OkrtSystemLabs/';
const FICHEROS = ['events.json', 'ioda.json', 'ransomware.json', 'ioda-historico.json'];
const MAXIMA_EDAD = 6 * 3600000;

/** El JSON sin sus marcas de hora de primer nivel, como texto comparable. */
export function sinMarcas(j) {
  if (!j || typeof j !== 'object') return JSON.stringify(j);
  const { descargado, ...resto } = j;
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

const motivos = [];
for (const f of FICHEROS) {
  const m = await cambia(f);
  console.log('  ' + (m || `${f}: igual que lo publicado`));
  if (m) motivos.push(m);
}
const resultado = motivos.length > 0;
console.log(resultado ? 'cambia=true: hay que desplegar' : 'cambia=false: nada nuevo, no se despliega');
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `cambia=${resultado}\n`);
