import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_KEYS, validateModule } from '../scripts/importar/ajustes.mjs';
import { readJson } from './helpers.mjs';

// La configuración de una marca se revisa estrictamente (scripts/importar/ajustes.mjs). Configuraciones sintéticas.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const categoryIds = catalog.categories.map(category => category.id);
const context = { categoryIds, brandId: 'golden-eagle', registry, categories: catalog.categories };
const base = { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } };
const errorsOf = (settings, extra = {}) => validateModule({ settings, ...extra }, context);

test('una configuración completa y correcta no da errores', () => {
  assert.deepEqual(errorsOf(base), []);
  assert.deepEqual(errorsOf({
    ...base, modelByUrl: { 'https://fabricante-sintetico.invalid/p/1': 'SIN-1+' }, titleCodeLabel: 'SKU', only: 'marcaPropia',
    skip: [{ model: 'SIN-9', reason: 'Es una página de relleno del sitio sintético.' }, { url: 'https://fabricante-sintetico.invalid/p/2', reason: 'Es una tarjeta de regalo.' }],
    categories: { Arneses: { categoryIds: ['alturas'], noun: 'Arnés' }, Guantes: { categoryIds: ['manos'], alone: true }, Accesorios: null, Detectores: 'out' },
    defaultCategoryIds: ['ropa'], productCategoryIds: { 'SIN-3': ['manos', 'soldadura'] }, nameFrom: 'noun', names: { 'SIN-4': 'Nombre sintético' },
    productCategories: { 'SIN-6': ['ropa'], 'https://fabricante-sintetico.invalid/p/6': ['manos'] }, nouns: { 'SIN-6': 'Manga sintética' },
    dropValues: [{ value: '99999', products: ['SIN-7'] }, { value: 'Valor sintético de relleno' }],
    brokenTexts: [{ sha256: 'b'.repeat(64), products: ['SIN-7', 'https://fabricante-sintetico.invalid/p/7'], reason: 'Una línea sintética con una palabra rota.' }],
    englishTexts: [{ sha256: 'c'.repeat(64), reason: 'Una característica sintética en inglés.' }, { sha256: 'd'.repeat(64), products: ['SIN-7'], reason: 'Un valor sintético de la tabla en inglés.' }],
    descriptionFrom: 'description', features: false, normSpecs: ['Norma'], dropSpecs: ['Nombre'], variantSpecs: ['Talla', { name: 'Tallas', attribute: 'Talla' }], specNames: ['Material'],
    dropSpecValuesStartingWith: ['Elige una opción'], variantLabels: { njhv: 'Naranja' }, codeAsLabel: true, lowercaseJoins: false, modelWords: ['modelo'], nounsBeforeName: { 'SIN-7': 'Peto', 'https://fabricante-sintetico.invalid/p/7': 'Faja' },
    variantsNotOffered: [{ attribute: 'Estado', value: 'Descontinuado' }], documentLabels: { one: 'Ficha técnica (PDF)', several: 'Ficha técnica: {nombre} (PDF)' },
    saleUnits: { calzado: 'par' }, placeholderPhotos: ['a'.repeat(64), 'https://fabricante-sintetico.invalid/sin-foto.png'],
    retired: [{ model: 'SIN-5', reason: 'El negocio dejó de ofrecerlo.' }], withoutPhoto: [{ model: 'SIN-9', reason: 'El fabricante pidió quitar la foto sintética.' }, { url: 'https://fabricante-sintetico.invalid/p/9', reason: 'Foto sintética retirada.' }], mainPhotos: [{ model: 'SIN-10', file: 'fotos-agregadas/sin-10.jpg', photoUrl: 'https://fabricante-sintetico.invalid/grande/sin-10.jpg', reason: 'Su foto principal es chica.' }, { url: 'https://fabricante-sintetico.invalid/p/10', file: 'fotos-agregadas/p-10.jpg', photoUrl: 'https://fabricante-sintetico.invalid/grande/p-10.jpg', reason: 'Su foto principal no se bajó.' }], hold: [{ model: 'SIN-8', reason: 'Sus variantes son de otro producto.' }, { url: 'https://fabricante-sintetico.invalid/p/8', reason: 'Página sintética en revisión.' }], acknowledged: [{ check: 'paginas-sin-200', max: 3, reason: 'Páginas que el fabricante retiró.' }, { check: 'misma-foto', products: ['SIN-1', 'https://fabricante-sintetico.invalid/p/2'], reason: 'Es la foto de la familia sintética.' }],
  }), []);
  // Cada clave que acepta está documentada.
  assert.ok(Object.values(SETTINGS_KEYS).every(text => typeof text === 'string' && text.length > 10));
});

test('una clave desconocida es un error que la nombra, también dentro de una entrada', () => {
  assert.deepEqual(errorsOf({ ...base, modelLabel: ['Código'] }), ['settings.modelLabel: clave desconocida; las claves de la configuración están en docs/importar-un-catalogo.md.']);
  assert.match(errorsOf({ ...base, categories: { Guantes: { categoryIds: ['manos'], nombre: 'Guante' } } }).join('\n'), /settings\.categories\["Guantes"\]\.nombre: clave desconocida/);
  assert.match(errorsOf({ ...base, skip: [{ model: 'SIN-1', motivo: 'x' }] }).join('\n'), /settings\.skip\[0\]\.motivo: clave desconocida/);
  assert.match(errorsOf({ ...base, hold: [{ model: 'SIN-1', motivo: 'x' }] }).join('\n'), /settings\.hold\[0\]\.motivo: clave desconocida/);
  assert.match(errorsOf({ ...base, hold: [{ model: 'SIN-1' }] }).join('\n'), /settings\.hold\[0\]\.reason: falta el motivo/);
  assert.match(errorsOf({ ...base, hold: [{ model: 'SIN-1', url: 'https://fabricante-sintetico.invalid/p/1', reason: 'Motivo sintético.' }] }).join('\n'), /settings\.hold\[0\]: lleva model o url, uno de los dos/);
  assert.match(errorsOf({ ...base, acknowledged: [{ check: 'paginas-sin-200', reason: 'Revisado.', productos: ['x'] }] }).join('\n'), /settings\.acknowledged\[0\]\.productos: clave desconocida/);
  assert.match(errorsOf({ ...base, withoutPhoto: [{ model: 'SIN-1' }] }).join('\n'), /settings\.withoutPhoto\[0\]\.reason: falta el motivo/);
  assert.match(errorsOf({ ...base, withoutPhoto: [{ url: 'http://fabricante-sintetico.invalid/p/1', reason: 'Motivo sintético.' }] }).join('\n'), /settings\.withoutPhoto\[0\]\.url: debe ser la dirección https/);
  assert.match(errorsOf({ ...base, withoutPhoto: 'SIN-1' }).join('\n'), /settings\.withoutPhoto: debe ser una lista/);
  // mainPhotos: el archivo dentro de la carpeta de la descarga, la dirección https de donde se bajó y el motivo.
  const chosen = { model: 'SIN-1', file: 'fotos-agregadas/a.jpg', photoUrl: 'https://fabricante-sintetico.invalid/a.jpg', reason: 'Motivo sintético.' };
  assert.deepEqual(errorsOf({ ...base, mainPhotos: [chosen] }), []);
  assert.match(errorsOf({ ...base, mainPhotos: 'SIN-1' }).join('\n'), /settings\.mainPhotos: debe ser una lista/);
  assert.match(errorsOf({ ...base, mainPhotos: [{ ...chosen, foto: 'x' }] }).join('\n'), /settings\.mainPhotos\[0\]\.foto: clave desconocida/);
  assert.match(errorsOf({ ...base, mainPhotos: [{ ...chosen, url: 'https://fabricante-sintetico.invalid/p/1' }] }).join('\n'), /settings\.mainPhotos\[0\]: lleva model o url, uno de los dos/);
  for (const file of ['', '/tmp/a.jpg', '../a.jpg', 'fotos/../../a.jpg', 'fotos\\..\\a.jpg']) {
    assert.match(errorsOf({ ...base, mainPhotos: [{ ...chosen, file }] }).join('\n'), /settings\.mainPhotos\[0\]\.file: debe ser el archivo de la foto/, file);
  }
  assert.match(errorsOf({ ...base, mainPhotos: [{ ...chosen, photoUrl: 'http://fabricante-sintetico.invalid/a.jpg' }] }).join('\n'), /settings\.mainPhotos\[0\]\.photoUrl: debe ser la dirección https/);
  assert.match(errorsOf({ ...base, mainPhotos: [{ ...chosen, reason: undefined }] }).join('\n'), /settings\.mainPhotos\[0\]\.reason: falta el motivo/);
});

test('un tipo equivocado es un error con la clave', () => {
  const cases = [
    [{ titleIsModel: 'sí' }, /settings\.titleIsModel: debe ser true o false/],
    [{ lowercaseJoins: 'no' }, /settings\.lowercaseJoins: debe ser true o false/],
    [{ modelWords: 'modelo' }, /settings\.modelWords: debe ser una lista de textos/],
    [{ nounsBeforeName: { 'SIN-1': '' } }, /settings\.nounsBeforeName\["SIN-1"\]: debe ser el sustantivo, un texto/],
    [{ names: { 'SIN-1': 'Nombre sintético' }, nounsBeforeName: { 'SIN-1': 'Peto' } }, /settings\.nounsBeforeName\["SIN-1"\]: el producto también está en names/],
    [{ nouns: { 'SIN-1': 'Manga sintética' }, nounsBeforeName: { 'SIN-1': 'Peto' } }, /settings\.nounsBeforeName\["SIN-1"\]: el producto también está en nouns/],
    [{ modelLabels: 'Código' }, /settings\.modelLabels: debe ser una lista de textos/],
    [{ approvedOn: '2026-02-30' }, /settings\.approvedOn: falta o no es una fecha/],
    [{ nameFrom: 'titulo' }, /settings\.nameFrom: debe ser «title» o «noun»/],
    [{ categories: { Guantes: 'manos' } }, /settings\.categories\["Guantes"\]: debe ser \{ categoryIds/],
    [{ categories: { Guantes: { categoryIds: ['manos'], alone: false } } }, /alone: solo puede ser true/],
    [{ documentLabels: { one: 'Ficha (PDF)', several: 'Ficha (PDF)' } }, /settings\.documentLabels\.several: debe llevar \{nombre\}/],
    [{ placeholderPhotos: ['abc'] }, /settings\.placeholderPhotos: debe ser una lista de sha256/],
    [{ acknowledged: [{ check: 'variantes', reason: 'Revisado.' }] }, /settings\.acknowledged\[0\]\.check: «variantes» no es una revisión/],
    [{ acknowledged: [{ check: 'paginas-sin-200' }] }, /settings\.acknowledged\[0\]\.reason: falta el motivo/],
    // Un motivo de verdad, y los productos que cubre o un máximo.
    [{ acknowledged: [{ check: 'paginas-sin-200', max: 1, reason: '.' }] }, /settings\.acknowledged\[0\]\.reason: el motivo debe decir qué se revisó y por qué está bien: 20 caracteres o más, no solo signos\./],
    [{ acknowledged: [{ check: 'paginas-sin-200', max: 1, reason: '.. -- ,, ;; :: !! ?? ..' }] }, /settings\.acknowledged\[0\]\.reason: el motivo debe decir/],
    [{ acknowledged: [{ check: 'paginas-sin-200', max: 1, reason: 'Revisado bien.' }] }, /settings\.acknowledged\[0\]\.reason: el motivo debe decir/],
    [{ acknowledged: [{ check: 'paginas-sin-200', reason: 'Páginas que el fabricante retiró.' }] }, /settings\.acknowledged\[0\]: lleva products \(los productos que cubre\) o max/],
    [{ acknowledged: [{ check: 'paginas-sin-200', max: 0, reason: 'Páginas que el fabricante retiró.' }] }, /settings\.acknowledged\[0\]\.max: debe ser un número entero mayor que 0/],
    [{ acknowledged: [{ check: 'paginas-sin-200', max: 2, products: ['SIN-1'], reason: 'Páginas que el fabricante retiró.' }] }, /settings\.acknowledged\[0\]: lleva products o max, uno de los dos/],
    [{ retired: [{ model: 'SIN-1', id: 'golden-eagle-sin-1', reason: 'Ya no se ofrece.' }] }, /settings\.retired\[0\]: lleva model o id, uno de los dos/],
    [{ noModel: true }, /settings\.noModel: una marca sin códigos no lleva modelLabels/],
    [{ productCategories: { 'SIN-1': ['guantes'] } }, /settings\.productCategories\["SIN-1"\]/],
    [{ productCategories: { 'SIN-1': ['ropa'] }, productCategoryIds: { 'SIN-1': ['manos'] } }, /settings\.productCategories\["SIN-1"\]: el producto también está en productCategoryIds/],
    [{ nouns: { 'SIN-1': '' } }, /settings\.nouns\["SIN-1"\]: debe ser el sustantivo, un texto/],
    [{ dropValues: ['99999'] }, /settings\.dropValues\[0\]: debe ser un objeto \{ value, products\? \}/],
    [{ dropValues: [{ value: '99999', products: [] }] }, /settings\.dropValues\[0\]\.products: debe ser una lista/],
    [{ dropValues: [{ valor: '99999' }] }, /settings\.dropValues\[0\]\.valor: clave desconocida/],
    [{ brokenTexts: { sha256: 'b'.repeat(64) } }, /settings\.brokenTexts: debe ser una lista de \{ sha256, products, reason \}/],
    [{ brokenTexts: [{ sha256: 'B'.repeat(64), products: ['SIN-1'], reason: 'Una línea sintética con una palabra rota.' }] }, /settings\.brokenTexts\[0\]\.sha256: debe ser la huella sha256/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(63), products: ['SIN-1'], reason: 'Una línea sintética con una palabra rota.' }] }, /settings\.brokenTexts\[0\]\.sha256: debe ser la huella sha256/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(64), reason: 'Una línea sintética con una palabra rota.' }] }, /settings\.brokenTexts\[0\]\.products: debe ser una lista/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(64), products: [], reason: 'Una línea sintética con una palabra rota.' }] }, /settings\.brokenTexts\[0\]\.products: debe ser una lista/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(64), products: ['SIN-1'] }] }, /settings\.brokenTexts\[0\]\.reason: falta el motivo/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(64), products: ['SIN-1'], reason: 'Rota.' }] }, /settings\.brokenTexts\[0\]\.reason: el motivo debe decir qué está roto/],
    [{ brokenTexts: [{ sha256: 'b'.repeat(64), products: ['SIN-1'], reason: 'Una línea sintética con una palabra rota.', texto: 'x' }] }, /settings\.brokenTexts\[0\]\.texto: clave desconocida/],
    [{ englishTexts: { sha256: 'c'.repeat(64) } }, /settings\.englishTexts: debe ser una lista de \{ sha256, products\?, reason \}/],
    [{ englishTexts: ['c'.repeat(64)] }, /settings\.englishTexts\[0\]: debe ser un objeto/],
    [{ englishTexts: [{ sha256: 'C'.repeat(64), reason: 'Una característica sintética en inglés.' }] }, /settings\.englishTexts\[0\]\.sha256: debe ser la huella sha256/],
    [{ englishTexts: [{ sha256: 'c'.repeat(64), products: [], reason: 'Una característica sintética en inglés.' }] }, /settings\.englishTexts\[0\]\.products: debe ser una lista/],
    [{ englishTexts: [{ sha256: 'c'.repeat(64) }] }, /settings\.englishTexts\[0\]\.reason: falta el motivo/],
    [{ englishTexts: [{ sha256: 'c'.repeat(64), reason: 'Inglés.' }] }, /settings\.englishTexts\[0\]\.reason: el motivo debe decir qué texto es/],
    [{ englishTexts: [{ sha256: 'c'.repeat(64), reason: 'Una característica sintética en inglés.', texto: 'x' }] }, /settings\.englishTexts\[0\]\.texto: clave desconocida/],
    [{ nouns: { 'SIN-1': 'Manga' }, names: { 'SIN-1': 'Manga sintética' } }, /settings\.nouns\["SIN-1"\]: el producto también está en names/],
    [{ modelLabels: [] }, /settings\.modelLabels: falta: di qué etiqueta/],
    [{ variantSpecs: [{ name: 'Tallas' }] }, /settings\.variantSpecs\[0\]: debe ser el nombre de una fila o \{ name, attribute \}/],
    [{ variantSpecs: [{ name: 'Tallas', attribute: 'Talla', fila: 'x' }] }, /settings\.variantSpecs\[0\]: debe ser el nombre de una fila o \{ name, attribute \}/],
    [{ variantSpecs: 'Talla' }, /settings\.variantSpecs: debe ser una lista/],
    [{ nameFrom: 'noun' }, /settings\.nameFrom: «noun» necesita el sustantivo/],
  ];
  for (const [change, pattern] of cases) assert.match(errorsOf({ ...base, ...change }).join('\n'), pattern, JSON.stringify(change));
  const { approvedOn, ...withoutDate } = base;
  assert.match(errorsOf(withoutDate).join('\n'), /settings\.approvedOn: falta/);
});

test('una categoría que no está en el catálogo es un error que dice cuáles hay', () => {
  const [message] = errorsOf({ ...base, categories: { Guantes: { categoryIds: ['guantes'] } } });
  assert.match(message, /^settings\.categories\["Guantes"\]\.categoryIds: «guantes» no es una categoría del catálogo; usa una de manos, /);
  assert.match(errorsOf({ ...base, defaultCategoryIds: ['ropa', 'chalecos'] }).join('\n'), /settings\.defaultCategoryIds: «chalecos» no es una categoría/);
  assert.match(errorsOf({ ...base, saleUnits: { botas: 'par' } }).join('\n'), /settings\.saleUnits\["botas"\]: «botas» no es una categoría/);
});

test('la unidad de venta se revisa con la regla del validador', () => {
  assert.match(errorsOf({ ...base, saleUnits: { calzado: 'pares' } }).join('\n'), /settings\.saleUnits\["calzado"\]: la primera palabra va en singular; cambia «pares» por «par»/);
});

test('el módulo exporta solo settings, reader y pageKey, y las dos últimas son funciones', () => {
  assert.deepEqual(validateModule({ settings: base, reader: row => row, pageKey: url => url }, context), []);
  assert.match(validateModule({ settings: base, lector: row => row }, context).join('\n'), /el módulo exporta «lector», que el importador no lee/);
  assert.match(validateModule({ settings: base, reader: 'fila' }, context).join('\n'), /reader debe ser una función/);
  assert.match(validateModule({}, context).join('\n'), /falta settings/);
});

test('englishPages se admite como true o false, y otro valor es un error con la clave', () => {
  assert.deepEqual(errorsOf({ ...base, englishPages: true }), []);
  assert.deepEqual(errorsOf({ ...base, englishPages: false }), []);
  assert.match(errorsOf({ ...base, englishPages: 'sí' }).join('\n'), /settings\.englishPages: debe ser true o false/);
});

test('bulletItems y descriptionLines se admiten como true o false, y otro valor es un error con la clave', () => {
  assert.deepEqual(errorsOf({ ...base, bulletItems: true, descriptionLines: true }), []);
  assert.match(errorsOf({ ...base, bulletItems: 'sí' }).join('\n'), /settings\.bulletItems: debe ser true o false/);
  assert.match(errorsOf({ ...base, descriptionLines: 1 }).join('\n'), /settings\.descriptionLines: debe ser true o false/);
});

test('titleSeparator es un texto que no es solo espacios, y oneSelector es true o false; otro valor es un error con la clave', () => {
  assert.deepEqual(errorsOf({ ...base, titleSeparator: ' - ', oneSelector: true }), []);
  for (const wrong of ['', '   ', 3, [' - ']]) assert.match(errorsOf({ ...base, titleSeparator: wrong }).join('\n'), /settings\.titleSeparator: debe ser/);
  assert.match(errorsOf({ ...base, oneSelector: 'sí' }).join('\n'), /settings\.oneSelector: debe ser true o false/);
});
