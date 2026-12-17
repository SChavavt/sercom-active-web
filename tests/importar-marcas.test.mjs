import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateModule } from '../scripts/importar/ajustes.mjs';
import { MODULES_DIRECTORY } from '../scripts/importar/orden.mjs';
import { transformRows } from '../scripts/importar/transformar.mjs';
import { readJson } from './helpers.mjs';

// Los módulos de las marcas (scripts/importar/marcas/): cada uno es de una marca de brands.json y su configuración
// pasa la revisión estricta, con las categorías del catálogo; y lo que cada uno decide, con filas sintéticas.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');

test('cada módulo de marca es de una marca de brands.json y su configuración no tiene errores', async () => {
  const files = (await readdir(MODULES_DIRECTORY)).filter(name => name.endsWith('.mjs')).sort();
  assert.ok(files.length >= 2);
  for (const file of files) {
    const brandId = file.replace(/\.mjs$/, '');
    assert.ok(brands.some(brand => brand.id === brandId), `${brandId} no está en brands.json`);
    const module = { ...(await import(pathToFileURL(join(MODULES_DIRECTORY, file)).href)) };
    assert.deepEqual(validateModule(module, { categoryIds: catalog.categories.map(category => category.id), brandId, registry, categories: catalog.categories }), [], brandId);
  }
});

test('MR Seguridad retiene SP1072K con el mismo motivo que SP1033G: la tienda publica su nombre cortado', async () => {
  const { settings } = await import(pathToFileURL(join(MODULES_DIRECTORY, 'mr-seguridad.mjs')).href);
  const reason = model => settings.hold.find(entry => entry.model === model)?.reason;
  assert.equal(typeof reason('SP1033G'), 'string');
  assert.equal(reason('SP1072K'), reason('SP1033G'));
});

// Una fila sintética de una marca, con lo que hace falta para transformarla.
const SYNTHETIC = { fetchedAt: '2026-11-20T10:00:00Z', status: 200, lang: 'es-MX', breadcrumbs: [], categories: [], summary: '', description: [], features: [], specs: [], variants: [], norms: [], documents: [], images: [] };
const moduleOf = async brandId => ({ ...(await import(pathToFileURL(join(MODULES_DIRECTORY, `${brandId}.mjs`)).href)) });
const transform = async (brandId, rows) => transformRows({
  brand: brands.find(brand => brand.id === brandId), rows: rows.map(row => ({ ...SYNTHETIC, ...row })), module: await moduleOf(brandId),
  handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] }, registry, brands,
});

test('DuPont: el nombre es el título con el «Estilo», todo es ropa, y la tabla pierde su encabezado y las tallas que dicen las variantes', async () => {
  const page = 'https://www.dupont.mx/products/overol-sintetico-sin1.html';
  const row = { url: page, title: 'Overol™ sintético', codes: [{ label: 'Estilo', value: 'SIN1' }], summary: 'Overol sintético para ensayos. Blanco sintético.',
    specs: [{ name: 'Nombre', value: 'Descripción' }, { name: 'Tela', value: 'Tela sintética' }, { name: 'Tallas', value: 'CH, GDE' }],
    variants: [{ label: 'CH', attributes: { Talla: 'CH' }, code: '' }, { label: 'GDE', attributes: { Talla: 'GDE' }, code: '' }] };
  const { stops, records: [record] } = await transform('dupont', [row]);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'dupont-sin1');
  assert.equal(record.name, 'Overol sintético SIN1');
  assert.deepEqual(record.categoryIds, ['ropa']);
  assert.equal(record.description, 'Overol sintético para ensayos. Blanco sintético.');
  assert.deepEqual(record.specifications, [{ name: 'Tela', value: 'Tela sintética' }]);
  assert.deepEqual(record.variants.map(variant => variant.label), ['CH', 'GDE']);
  // Sin variantes, la fila de las tallas se queda; una página sin «Estilo» se retiene.
  const plain = await transform('dupont', [{ ...row, variants: [] }, { url: 'https://www.dupont.mx/products/sin-codigo.html', title: 'Prendas sintéticas' }]);
  assert.deepEqual(plain.records[0].specifications, [{ name: 'Tela', value: 'Tela sintética' }, { name: 'Tallas', value: 'CH, GDE' }]);
  assert.deepEqual(plain.report.held.map(entry => entry.reason), ['el fabricante no publica un código para este producto']);
});
