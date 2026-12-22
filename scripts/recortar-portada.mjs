// Recorta la fotografía de un producto para la lámina de equipo de la portada (HeroKit.astro): quita el fondo blanco de la
// foto de su ficha y guarda src/assets/portada/{producto}.webp con transparencia, ceñido a la pieza y de 760 px por el
// lado mayor. Se corre a mano al cambiar una pieza de src/data/portada.json; ninguna compilación lo llama.
//
// Uso:  node scripts/recortar-portada.mjs {producto} [--umbral=14] [--huecos=0] [--borde=1.6]
//   --umbral  cuánto puede alejarse del blanco puro un punto del fondo (0 a 255). Más alto si queda un halo; más bajo si
//             se come una orilla clara de la pieza.
//   --huecos  también quita las manchas blancas interiores de más de estos puntos (el hueco de una diadema o una correa).
//             0 no toca nada por dentro.
//   --borde   suavizado del contorno, en puntos.
// Las seis piezas de hoy salieron con los valores por omisión, salvo 3m-6200 y 3m-peltor-x4a, con --huecos=400.
// El resultado se mira sobre el azul de la marca antes de usarlo: solo sirve una foto con fondo blanco parejo.
import { mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const WORK = 1400;       // lado mayor al recortar: el contorno se decide con más puntos de los que se publican
const SIZE = 760;
const PRODUCT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const { positionals: [product = ''], values } = parseArgs({
  allowPositionals: true,
  options: { umbral: { type: 'string', default: '14' }, huecos: { type: 'string', default: '0' }, borde: { type: 'string', default: '1.6' } },
});
const [threshold, holes, edge] = [values.umbral, values.huecos, values.borde].map(Number);
if (!PRODUCT_ID.test(product) || ![threshold, holes, edge].every(Number.isFinite)) {
  console.error('Uso: node scripts/recortar-portada.mjs {producto} [--umbral=14] [--huecos=0] [--borde=1.6]');
  process.exit(1);
}
const photos = new URL('../src/assets/productos/', import.meta.url);
const folder = new URL('../src/assets/portada/', import.meta.url);
const photo = readdirSync(photos).find(name => name.slice(0, name.lastIndexOf('.')) === product);
if (!photo) {
  console.error(`No existe la foto de «${product}» en src/assets/productos/.`);
  process.exit(1);
}

const { data, info: { width, height } } = await sharp(fileURLToPath(new URL(photo, photos))).flatten({ background: '#fff' })
  .resize({ width: WORK, height: WORK, fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const count = width * height;
// Un desenfoque leve antes de comparar: el ruido de compresión del fondo no deja islas.
const soft = await sharp(data, { raw: { width, height, channels: 3 } }).blur(0.8).raw().toBuffer();
const isWhite = (/** @type {number} */ i) => 255 - Math.min(soft[i * 3], soft[i * 3 + 1], soft[i * 3 + 2]) <= threshold;

const background = new Uint8Array(count);
/** Marca la mancha blanca que toca `start` y devuelve sus puntos. @param {number[]} start @param {Uint8Array} mark */
function flood(start, mark) {
  const found = start.filter(i => !mark[i] && !background[i] && isWhite(i));
  for (const i of found) mark[i] = 1;
  for (let k = 0; k < found.length; k += 1) {
    const i = found[k];
    const x = i % width;
    for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
      if (next >= 0 && next < count && !mark[next] && !background[next] && isWhite(next)) { mark[next] = 1; found.push(next); }
    }
  }
  return found;
}
const frame = [
  ...Array.from({ length: width }, (_, x) => [x, count - width + x]).flat(),
  ...Array.from({ length: height }, (_, y) => [y * width, y * width + width - 1]).flat(),
];
flood(frame, background);
if (holes > 0) {
  const seen = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    if (seen[i] || background[i] || !isWhite(i)) continue;
    const patch = flood([i], seen);
    if (patch.length > holes) for (const point of patch) background[point] = 1;
  }
}

// El contorno: la máscara desenfocada y vuelta a cortar un poco hacia dentro, para no arrastrar el blanco de la orilla.
const mask = await sharp(Buffer.from(background.map(value => (value ? 0 : 255))), { raw: { width, height, channels: 1 } })
  .blur(edge).extractChannel(0).raw().toBuffer();
const cutout = Buffer.alloc(count * 4);
for (let i = 0; i < count; i += 1) {
  data.copy(cutout, i * 4, i * 3, i * 3 + 3);
  cutout[i * 4 + 3] = Math.max(0, Math.min(255, (mask[i] - 150) * 255 / 90));
}

mkdirSync(folder, { recursive: true });
const target = fileURLToPath(new URL(`${product}.webp`, folder));
const trimmed = await sharp(cutout, { raw: { width, height, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer();
const saved = await sharp(trimmed).resize({ width: SIZE, height: SIZE, fit: 'inside' }).webp({ quality: 86, alphaQuality: 92 }).toFile(target);
console.log(`src/assets/portada/${product}.webp: ${saved.width} × ${saved.height} px, ${(saved.size / 1024).toFixed(0)} KB`);
