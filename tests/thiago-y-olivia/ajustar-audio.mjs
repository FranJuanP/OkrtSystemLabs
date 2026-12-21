/**
 * Iguala el volumen de toda la música del juego.
 *
 *   node tests/thiago-y-olivia/ajustar-audio.mjs
 *
 * 1. Mide con ffmpeg (ebur128) la sonoridad integrada de las 7 pistas de los
 *    mundos de siempre (audio/legado-0..6.mp3) y calcula su nivel efectivo con
 *    los niveles que tenían a mano: LUFS + 20·log10(nivel). La media es la
 *    referencia.
 * 2. Mide cada audio/<pista>.mp3 (legado y mundos nuevos) y calcula el nivel
 *    que le da ese nivel efectivo.
 * 3. Escribe el resultado en FILE_LEVELS (index.html). Las pistas que no
 *    existen se quedan fuera: el mundo suena en silencio y no se pide nada.
 * Después hay que añadir los mp3 a FILES en sw.js y subir VERSION.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/thiago-y-olivia');
const NAMES = ['ajedrez', 'piano', 'rubik', 'escuela', 'cuadra', 'cocina'];

function lufs(file) { // ffmpeg escribe el resumen por stderr
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...String(r.stderr).matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1);
  if (!m) throw new Error('sin medida para ' + file);
  return +m[1];
}

const htmlPath = path.join(DIR, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
// niveles ajustados a oído cuando las pistas iban dentro de index.html
const REF_LEVELS = [.318, .345, .318, .333, .333, .325, .31];
const LEGADO = REF_LEVELS.map((_, i) => 'legado-' + i);
const file = n => path.join(DIR, 'audio', n + '.mp3');
const eff = LEGADO.map((n, i) => {
  const L = lufs(file(n)), e = L + 20 * Math.log10(REF_LEVELS[i]);
  console.log(`${n}: ${L.toFixed(1)} LUFS, nivel ${REF_LEVELS[i]} -> ${e.toFixed(2)} efectivos`);
  return e;
});
const target = eff.reduce((a, b) => a + b, 0) / eff.length;
console.log(`referencia: ${target.toFixed(2)} LUFS efectivos`);

const out = {};
for (const n of [...LEGADO, ...NAMES]) {
  if (!fs.existsSync(file(n))) { console.log(`${n}: no existe, irá en silencio`); continue; }
  const L = lufs(file(n)), lv = +(10 ** ((target - L) / 20)).toFixed(3);
  out[n] = Math.min(1, lv);
  console.log(`${n}: ${L.toFixed(1)} LUFS -> nivel ${out[n]}`);
}
const decl = 'const FILE_LEVELS=' + JSON.stringify(out) + ',decoded={};';
const re = /const FILE_LEVELS=\{[^}]*\},decoded=\{\};/;
if (!re.test(html)) throw new Error('No encuentro FILE_LEVELS en index.html');
html = html.replace(re, decl);
fs.writeFileSync(htmlPath, html);
console.log('FILE_LEVELS =', JSON.stringify(out));
