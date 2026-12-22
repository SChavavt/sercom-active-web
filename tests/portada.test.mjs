import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { loadProjectData, publicCatalog } from './helpers.mjs';

// Lo que la portada elige de los datos (src/data/portada.json, que lee src/lib/portada.ts). La página no imprime un
// producto elegido que ya no es público, así que un cambio del catálogo la dejaría incompleta sin avisar: avisa esta prueba.
const portada = JSON.parse(await readFile(new URL('../src/data/portada.json', import.meta.url), 'utf8'));
const { catalog } = await loadProjectData();
const byId = new Map(publicCatalog(catalog).approvedProducts.map(product => [product.id, product]));
const inCategory = (id, category) => byId.get(id)?.categoryIds.includes(category);
const kit = portada.equipo.map(({ categoria, producto }) => [categoria, producto]);

test('cada pieza de la lámina de equipo es un producto público de su categoría y tiene su recorte; no sobra ninguno', async () => {
  for (const [category, id] of kit) assert.ok(inCategory(id, category), `${id} en ${category}`);
  assert.equal(new Set(kit.map(([category]) => category)).size, kit.length);
  const cutouts = (await readdir(new URL('../src/assets/portada/', import.meta.url))).sort();
  assert.deepEqual(cutouts, kit.map(([, id]) => `${id}.webp`).sort());
  // Cada pieza tiene su lugar en la lámina: sin la regla de su categoría caería en la esquina.
  const css = await readFile(new URL('../src/styles/sections.css', import.meta.url), 'utf8');
  for (const [category] of kit) assert.ok(css.includes(`.kit__piece--${category} { --x:`), category);
});

test('los productos de la portada son ocho, públicos, con foto y sin repetir', () => {
  assert.equal(new Set(portada.productos).size, 8);
  for (const id of portada.productos) assert.ok(byId.get(id)?.image, id);
});

test('cada categoría tiene elegida la foto de un producto suyo', () => {
  assert.deepEqual(Object.keys(portada.categorias), catalog.categories.map(category => category.id));
  for (const [category, id] of Object.entries(portada.categorias)) assert.ok(inCategory(id, category) && byId.get(id).image, `${id} en ${category}`);
});
