import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { loadProjectData } from './helpers.mjs';

// Los logotipos de las marcas (src/assets/marcas/, que lee src/lib/brand-logos.ts). Una marca sin su archivo no rompe la
// compilación (su celda muestra el nombre), así que una marca nueva entraría sin logotipo sin avisar: avisa esta prueba.
const folder = new URL('../src/assets/marcas/', import.meta.url);
const files = (await readdir(folder)).sort();
const { brands } = await loadProjectData();

test('cada marca tiene un logotipo, con su id por nombre, y no sobra ninguno', () => {
  assert.deepEqual(files.map(file => file.replace(/\.(svg|webp)$/, '')).sort(), brands.map(brand => brand.id).sort());
});

test('cada logotipo está listado con su origen en las licencias de terceros', async () => {
  const text = await readFile(new URL('../docs/licencias-de-terceros.md', import.meta.url), 'utf8');
  for (const file of files) assert.ok(text.includes(`\`${file}\``), file);
});

test('un logotipo es ligero, sin margen ni fondo propio, y nítido en una pantalla de densidad 2', async () => {
  for (const file of files) {
    const bytes = await readFile(new URL(file, folder));
    assert.ok(bytes.length <= 40_000, `${file} pesa ${bytes.length} bytes`);
    if (file.endsWith('.svg')) {
      const svg = bytes.toString();
      assert.match(svg, /^<svg [^>]*\bwidth="[\d.]+" height="[\d.]+" viewBox="[^"]+"/, `${file}: medidas y viewBox`);
      assert.doesNotMatch(svg, /<(?:script|image|foreignObject|style|text)\b|\bon\w+=|(?:href|src)=|https?:(?!\/\/www\.w3\.org\/)/i, file);
      continue;
    }
    const { width, height, hasAlpha } = await sharp(bytes).metadata();
    // El tope de la celda es de 136 px de ancho y 58 de alto (brand-logos.ts); al doble, 272 y 116.
    assert.ok(width >= 272 || height >= 116, `${file} mide ${width} × ${height}`);
    assert.ok(hasAlpha, `${file} debe tener el fondo transparente`);
    const { info } = await sharp(bytes).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    assert.ok(width - info.width <= 2 && height - info.height <= 2, `${file} tiene margen propio: ${width - info.width} × ${height - info.height}`);
  }
});
