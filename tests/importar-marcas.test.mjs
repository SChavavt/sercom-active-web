import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateModule } from '../scripts/importar/ajustes.mjs';
import { MODULES_DIRECTORY } from '../scripts/importar/orden.mjs';
import { readJson } from './helpers.mjs';

// Los módulos de las marcas (scripts/importar/marcas/): cada uno es de una marca de brands.json y su configuración
// pasa la revisión estricta, con las categorías del catálogo.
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
