/**
 * Iguala la música de los mundos nuevos con la de siempre.
 *
 *   node tests/thiago-y-olivia/ajustar-audio.mjs
 *
 * 1. Mide con ffmpeg (ebur128) la sonoridad integrada de las 7 pistas que van
 *    dentro de index.html y calcula su nivel efectivo: LUFS + 20·log10(nivel).
 * 2. Mide cada audio/<mundo>.mp3 que exista y calcula el nivel que le da ese
 *    mismo nivel efectivo.
 * 3. Escribe el resultado en FILE_LEVELS (index.html). Las pistas que no
 *    existen se quedan fuera: el mundo suena en silencio y no se pide nada.
 * Después hay que añadir los mp3 a FILES en sw.js y subir VERSION.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/thiago-y-olivia');
const NAMES = ['ajedrez', 'piano', 'rubik', 'escuela'];

function lufs(file) { // ffmpeg escribe el resumen por stderr
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...String(r.stderr).matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1);
  if (!m) throw new Error('sin medida para ' + file);
  return +m[1];
}

const htmlPath = path.join(DIR, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const tracks = JSON.parse('[' + html.match(/const tracks=\[(.*?)\], levels=/s)[1] + ']');
const levels = html.match(/levels=\[([\d.,]+)\]/)[1].split(",").map(Number);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tyo-audio-'));
const eff = tracks.map((b64, i) => {
  const f = path.join(tmp, `t${i}.mp3`); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  const L = lufs(f), e = L + 20 * Math.log10(levels[i]);
  console.log(`pista ${i}: ${L.toFixed(1)} LUFS, nivel ${levels[i]} -> ${e.toFixed(2)} efectivos`);
  return e;
});
const target = eff.reduce((a, b) => a + b, 0) / eff.length;
console.log(`referencia: ${target.toFixed(2)} LUFS efectivos`);

const out = {};
for (const n of NAMES) {
  const f = path.join(DIR, 'audio', n + '.mp3');
  if (!fs.existsSync(f)) { console.log(`${n}: no existe, el mundo irá en silencio`); continue; }
  const L = lufs(f), lv = +(10 ** ((target - L) / 20)).toFixed(3);
  out[n] = Math.min(1, lv);
  console.log(`${n}: ${L.toFixed(1)} LUFS -> nivel ${out[n]}`);
}
const decl = 'const FILE_LEVELS=' + JSON.stringify(out) + ',decoded={};';
const re = /const FILE_LEVELS=\{[^}]*\},decoded=\{\};/;
if (!re.test(html)) throw new Error('No encuentro FILE_LEVELS en index.html');
html = html.replace(re, decl);
fs.writeFileSync(htmlPath, html);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('FILE_LEVELS =', JSON.stringify(out));
