import test from 'node:test';
import assert from 'node:assert/strict';
import { importedFileLabel, IMPORTED_FILE_KEYS, IMPORTED_SCHEMA_VERSION, isImported, mergeCatalog, originOf, recordLabel } from '../src/lib/catalog-merge.mjs';

// Datos sintéticos exclusivamente de prueba: fichas mínimas (solo lo que lee la unión) de dos marcas inventadas.
const handWritten = () => ({
  schemaVersion: 1,
  categories: [{ id: 'categoria-prueba', name: 'Categoría sintética de prueba', status: 'approved' }],
  products: [{ id: 'mano-1', brandId: 'marca-a', name: 'Producto sintético escrito a mano 1' }, { id: 'mano-2', brandId: 'marca-b', name: 'Producto sintético escrito a mano 2' }],
});
const record = (brandId, id) => ({ id, brandId, name: `Producto sintético importado ${id}` });
const file = (brandId, ids, change = {}) => ({
  file: `src/data/importado/${brandId}.json`,
  data: { schemaVersion: 1, brandId, products: ids.map(id => record(brandId, id)), ...change },
});
const idsOf = catalog => catalog.products.map(product => product.id);

test('sin archivos importados, el catálogo unido es catalog.json con origins vacío', () => {
  for (const files of [undefined, []]) {
    const { catalog, errors } = mergeCatalog(handWritten(), files);
    assert.deepEqual(errors, []);
    assert.deepEqual(catalog, { ...handWritten(), origins: {} });
    assert.deepEqual(Object.keys(catalog), ['schemaVersion', 'categories', 'products', 'origins']);
  }
});

test('el formato de un archivo importado: exactamente schemaVersion 1, brandId y products', () => {
  assert.equal(IMPORTED_SCHEMA_VERSION, 1);
  assert.deepEqual(IMPORTED_FILE_KEYS, ['schemaVersion', 'brandId', 'products']);
  assert.equal(importedFileLabel('src/data/importado/marca-a.json'), 'importado/marca-a.json');
  assert.equal(importedFileLabel('marca-a.json'), 'importado/marca-a.json');
});

test('orden: las escritas a mano en su orden, después cada archivo por su nombre y, dentro, en su orden', () => {
  // Los archivos llegan en cualquier orden; los nombres de archivo se comparan como texto: «marca-b.json» va antes que
  // «marca-c.json», y «marca-a-2.json» antes que «marca-a.json» («-» va antes que «.»).
  const files = [file('marca-c', ['c-2', 'c-1']), file('marca-a', ['a-1']), file('marca-b', ['b-3', 'b-1', 'b-2']), file('marca-a-2', ['a2-1'])];
  const { catalog, errors } = mergeCatalog(handWritten(), files);
  assert.deepEqual(errors, []);
  assert.deepEqual(idsOf(catalog), ['mano-1', 'mano-2', 'a2-1', 'a-1', 'b-3', 'b-1', 'b-2', 'c-2', 'c-1']);
  // Los índices de las escritas a mano no cambian, y los datos de catalog.json no cambian.
  assert.deepEqual(catalog.products.slice(0, 2), handWritten().products);
  assert.deepEqual(catalog.categories, handWritten().categories);
  assert.equal(catalog.schemaVersion, 1);
  // Nada de los archivos importados llega al catálogo salvo sus fichas: ni su brandId ni su schemaVersion.
  assert.deepEqual(Object.keys(catalog), ['schemaVersion', 'categories', 'products', 'origins']);
});

test('origins: una entrada por ficha importada, con su archivo y su posición dentro de él; ninguna para las escritas a mano', () => {
  const { catalog } = mergeCatalog(handWritten(), [file('marca-b', ['b-1', 'b-2']), file('marca-a', ['a-1'])]);
  assert.deepEqual(catalog.origins, {
    'a-1': { file: 'src/data/importado/marca-a.json', index: 0 },
    'b-1': { file: 'src/data/importado/marca-b.json', index: 0 },
    'b-2': { file: 'src/data/importado/marca-b.json', index: 1 },
  });
  assert.deepEqual(catalog.products.map(product => isImported(catalog, product)), [false, false, true, true, true]);
  assert.deepEqual(catalog.products.map((_, index) => recordLabel(catalog, index)), [
    'products[0]', 'products[1]', 'importado/marca-a.json: products[0]', 'importado/marca-b.json: products[0]', 'importado/marca-b.json: products[1]',
  ]);
  assert.deepEqual(originOf(catalog, catalog.products[4]), { file: 'src/data/importado/marca-b.json', index: 1 });
  assert.equal(originOf(catalog, catalog.products[0]), undefined);
});

test('una copia o una lista filtrada del catálogo unido sigue diciendo de dónde viene cada ficha', () => {
  const { catalog } = mergeCatalog(handWritten(), [file('marca-a', ['a-1', 'a-2'])]);
  const copy = structuredClone(catalog);
  assert.deepEqual(copy.products.map(product => isImported(copy, product)), [false, false, true, true]);
  // Sin la primera escrita a mano y sin la primera importada: cambian las posiciones en la lista, no las etiquetas.
  const filtered = { ...copy, products: copy.products.filter(product => product.id !== 'mano-1' && product.id !== 'a-1') };
  assert.deepEqual(filtered.products.map((_, index) => recordLabel(filtered, index)), ['products[0]', 'importado/marca-a.json: products[1]']);
});

test('un id que es el nombre de algo heredado («constructor», «tostring») no pasa por importado si no lo es', () => {
  const catalog = handWritten();
  catalog.products.push({ id: 'constructor', brandId: 'marca-a', name: 'Producto sintético constructor' }, { id: 'hasownproperty', brandId: 'marca-a', name: 'Otro producto sintético' });
  const merged = mergeCatalog(catalog, []).catalog;
  assert.deepEqual(merged.products.map(product => isImported(merged, product)), [false, false, false, false]);
  for (const id of ['constructor', 'toString', '__proto__', 'valueOf']) assert.equal(isImported(merged, { id }), false, id);
  // Importado con ese id, sí lo es, y su entrada es suya.
  const imported = mergeCatalog(handWritten(), [file('marca-a', ['constructor'])]).catalog;
  assert.deepEqual(imported.origins.constructor, { file: 'src/data/importado/marca-a.json', index: 0 });
  assert.equal(isImported(imported, imported.products[2]), true);
  assert.equal(recordLabel(imported, 2), 'importado/marca-a.json: products[0]');
  // Sin origins, o con uno que no es un objeto, todo es escrito a mano.
  for (const origins of [undefined, null, [], 'x']) assert.equal(isImported({ products: [], origins }, { id: 'a-1' }), false);
  // Un id que no es texto nunca se busca en origins: una ficha escrita a mano con id 5 no pasa por la importada «5».
  const numeric = mergeCatalog({ ...handWritten(), products: [{ id: 5, brandId: 'marca-a' }] }, [file('marca-a', ['5'])]).catalog;
  assert.equal(isImported(numeric, numeric.products[0]), false);
  assert.equal(isImported(numeric, numeric.products[1]), true);
});

test('un archivo que no es { schemaVersion: 1, brandId, products } sin otra clave no se une, con un mensaje que lo nombra', () => {
  const cases = [
    [file('marca-a', ['a-1'], { notas: 'x' }), 'importado/marca-a.json: la clave «notas» no va en un archivo importado; lleva solo schemaVersion, brandId y products.'],
    [file('marca-a', ['a-1'], { schemaVersion: 2 }), 'importado/marca-a.json: schemaVersion es 2 y debe ser 1.'],
    [file('marca-a', ['a-1'], { schemaVersion: '1' }), 'importado/marca-a.json: schemaVersion es "1" y debe ser 1.'],
    [file('marca-a', ['a-1'], { products: {} }), 'importado/marca-a.json: products debe ser una lista de fichas.'],
    [{ file: 'src/data/importado/marca-a.json', data: { schemaVersion: 1, brandId: 'marca-a' } }, 'importado/marca-a.json: falta la clave products; un archivo importado lleva schemaVersion, brandId y products.'],
    [{ file: 'src/data/importado/marca-a.json', data: [] }, 'importado/marca-a.json: debe ser un objeto { "schemaVersion": 1, "brandId": "marca-a", "products": [ … ] }; genera el archivo otra vez con el importador.'],
    [{ file: 'src/data/importado/marca-a.json', data: null }, 'importado/marca-a.json: debe ser un objeto { "schemaVersion": 1, "brandId": "marca-a", "products": [ … ] }; genera el archivo otra vez con el importador.'],
    // El nombre del archivo no es su brandId.
    [{ ...file('marca-b', ['b-1']), file: 'src/data/importado/marca-a.json' }, 'importado/marca-a.json: el brandId del archivo es "marca-b"; el nombre de un archivo importado es su brandId (importado/marca-b.json).'],
    [file('marca-a', ['a-1'], { brandId: 7 }), 'importado/marca-a.json: brandId es 7 y debe ser el id de la marca, que es también el nombre del archivo («marca-a»).'],
  ];
  for (const [entry, message] of cases) {
    const { catalog, errors } = mergeCatalog(handWritten(), [entry, file('marca-c', ['c-1'])]);
    assert.deepEqual(errors, [message], message);
    // Del archivo malo no se une nada; el otro sí.
    assert.deepEqual(idsOf(catalog), ['mano-1', 'mano-2', 'c-1'], message);
    assert.deepEqual(Object.keys(catalog.origins), ['c-1'], message);
  }
  // Una cuarta clave junto a todo lo demás bien: el archivo no se une.
  assert.deepEqual(mergeCatalog(handWritten(), [file('marca-a', ['a-1'], { fecha: '2026-11-23' })]).catalog.origins, {});
});

test('un archivo con products vacío es válido y no une nada', () => {
  const { catalog, errors } = mergeCatalog(handWritten(), [file('marca-a', [])]);
  assert.deepEqual(errors, []);
  assert.deepEqual(idsOf(catalog), ['mano-1', 'mano-2']);
  assert.deepEqual(catalog.origins, {});
});

test('una ficha que no es un objeto, sin un id válido o de otra marca no se une; las demás del archivo sí', () => {
  const entry = file('marca-a', ['a-1']);
  entry.data.products.push('ficha', null, [], { brandId: 'marca-a' }, { id: 'A-2', brandId: 'marca-a' }, { id: 12, brandId: 'marca-a' }, record('marca-b', 'a-3'), { id: 'a-4' }, record('marca-a', 'a-5'));
  const { catalog, errors } = mergeCatalog(handWritten(), [entry]);
  assert.deepEqual(errors, [
    'importado/marca-a.json: products[1]: debe ser un objeto con los campos de una ficha.',
    'importado/marca-a.json: products[2]: debe ser un objeto con los campos de una ficha.',
    'importado/marca-a.json: products[3]: debe ser un objeto con los campos de una ficha.',
    'importado/marca-a.json: products[4]: el id falta; una ficha lleva un id de minúsculas, cifras y guiones.',
    'importado/marca-a.json: products[5]: el id "A-2" no es válido; una ficha lleva un id de minúsculas, cifras y guiones.',
    'importado/marca-a.json: products[6]: el id 12 no es válido; una ficha lleva un id de minúsculas, cifras y guiones.',
    'importado/marca-a.json: products[7] (a-3): su brandId es "marca-b" y el del archivo es "marca-a"; cada archivo lleva solo las fichas de su marca.',
    'importado/marca-a.json: products[8] (a-4): no lleva brandId y el del archivo es "marca-a"; cada archivo lleva solo las fichas de su marca.',
  ]);
  assert.deepEqual(idsOf(catalog), ['mano-1', 'mano-2', 'a-1', 'a-5']);
  // La posición de cada una es la de su archivo, aunque otras no se hayan unido.
  assert.deepEqual(catalog.origins['a-5'], { file: 'src/data/importado/marca-a.json', index: 9 });
});

test('un id que ya existe en catalog.json o en otra ficha importada no se une: origins nunca tiene dos lecturas', () => {
  const { catalog, errors } = mergeCatalog(handWritten(), [
    file('marca-b', ['b-1', 'a-1', 'b-1']),
    file('marca-a', ['a-1', 'mano-2', 'a-2']),
  ]);
  assert.deepEqual(errors, [
    'importado/marca-a.json: products[1] (mano-2): ese id ya existe en catalog.json; un producto escrito a mano no se importa.',
    'importado/marca-b.json: products[1] (a-1): ese id ya existe en importado/marca-a.json: products[0]; cada ficha va una sola vez.',
    'importado/marca-b.json: products[2] (b-1): ese id ya existe en importado/marca-b.json: products[0]; cada ficha va una sola vez.',
  ]);
  assert.deepEqual(idsOf(catalog), ['mano-1', 'mano-2', 'a-1', 'a-2', 'b-1']);
  assert.deepEqual(catalog.origins['a-1'], { file: 'src/data/importado/marca-a.json', index: 0 });
  assert.equal(isImported(catalog, catalog.products[1]), false);
});

test('catalog.json: una clave que no es de un catálogo es un error; el origins que traiga no se lee', () => {
  const extra = { ...handWritten(), precio: 10, notas: 'x' };
  assert.deepEqual(mergeCatalog(extra, []).errors, [
    'catalog.json: la clave «precio» no es de un catálogo; catalog.json lleva solo schemaVersion, categories y products.',
    'catalog.json: la clave «notas» no es de un catálogo; catalog.json lleva solo schemaVersion, categories y products.',
  ]);
  // Un catálogo unido guardado como catalog.json, con un origins que marca una ficha escrita a mano: la unión lo
  // descarta y escribe el suyo.
  const forged = { ...handWritten(), origins: { 'mano-1': { file: 'src/data/importado/marca-a.json', index: 0 } } };
  const { catalog, errors } = mergeCatalog(forged, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(catalog.origins, {});
  assert.equal(isImported(catalog, catalog.products[0]), false);
});

test('un catálogo sin lista de fichas no une nada: validateCatalog dice qué le falta', () => {
  for (const catalog of [null, {}, { schemaVersion: 1, categories: [] }, { schemaVersion: 1, categories: [], products: 'x' }]) {
    const merged = mergeCatalog(catalog, [file('marca-a', ['a-1'])]);
    assert.deepEqual(merged.errors, [], JSON.stringify(catalog));
    assert.equal(Array.isArray(merged.catalog.products), false);
    assert.deepEqual(merged.catalog.origins, {});
  }
});
