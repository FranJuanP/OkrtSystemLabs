/**
 * Texturas del globo en dos resoluciones y máscara de agua.
 *
 * Parte de las texturas NASA que ya están en assets/img (Blue Marble de día,
 * Black Marble de noche y la capa de nubes; dominio público, ver README) y
 * genera, sin red:
 *
 *   earth-day-2k.webp, earth-night-2k.webp   2048×1024, niveles medio y bajo
 *   earth-clouds-1k.webp                     1024×512, nivel bajo
 *   earth-water.webp                         2048×1024, gris: 255 mar, 0 tierra
 *
 * La máscara de agua se deduce del propio Blue Marble: un píxel es mar si el
 * azul supera al rojo y al verde en 10 o más y no es claro (hielo, nubes,
 * salinas). Se suaviza para que el brillo del sol no haga escalones en la
 * costa. Es aproximada en lagos muy oscuros (Michigan, Victoria), que quedan
 * como tierra: el reflejo especular ahí no se echa en falta.
 *
 * Uso: node tools/build-texturas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const IMG = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'img');
const p = (f) => path.join(IMG, f);

await sharp(p('earth-day.webp')).resize(2048, 1024, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 6 }).toFile(p('earth-day-2k.webp'));
await sharp(p('earth-night.webp')).resize(2048, 1024, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 6 }).toFile(p('earth-night-2k.webp'));
await sharp(p('earth-clouds.webp')).resize(1024, 512, { kernel: 'lanczos3' }).webp({ quality: 80, alphaQuality: 80, effort: 6 }).toFile(p('earth-clouds-1k.webp'));

const { data, info } = await sharp(p('earth-day.webp')).resize(2048, 1024).raw().toBuffer({ resolveWithObject: true });
const mask = Buffer.alloc(info.width * info.height);
for (let i = 0, j = 0; j < mask.length; i += info.channels, j++) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  mask[j] = (b - Math.max(r, g) >= 10 && lum < 140) ? 255 : 0;
}
await sharp(mask, { raw: { width: info.width, height: info.height, channels: 1 } })
  .blur(1.2).webp({ quality: 80, effort: 6 }).toFile(p('earth-water.webp'));

for (const f of ['earth-day-2k.webp', 'earth-night-2k.webp', 'earth-clouds-1k.webp', 'earth-water.webp']) {
  const m = await sharp(p(f)).metadata();
  console.log(f, `${m.width}×${m.height}`, `${Math.round(fs.statSync(p(f)).size / 1024)} KB`);
}
