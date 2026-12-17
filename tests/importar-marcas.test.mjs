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

test('Uvex: solo sus filas, sin código, el nombre es el título, y un resumen que repite el título da paso al primer párrafo', async () => {
  const page = n => `https://automation.honeywell.com/mx/es/products/personal-protective-equipment/eye-protection/lente-sintetico-${n}`;
  const rows = [
    { url: page(1), uvexInName: true, title: 'Lente™ sintético uno', codes: [{ label: 'Nombre interno', value: 'Lente sintético uno' }], categories: ['Lentes de seguridad'],
      summary: 'Lente sintético uno', description: ['Lente sintético para ensayos de laboratorio. Otra frase sintética.'] },
    { url: page(2), uvexInName: true, title: 'Gafa sintética dos', categories: ['Gafas de seguridad'], summary: 'Gafa sintética para ensayos.', description: ['Párrafo sintético que no se usa.'] },
    { url: page(3), uvexInName: false, title: 'Careta sintética de otra marca', categories: ['Lentes de seguridad'], summary: 'Careta sintética.' },
    // Una página en inglés: ni sus líneas cortas quedan.
    { url: page(4), uvexInName: true, title: 'Goggle sintético cuatro', categories: ['Gafas de seguridad'], summary: 'A synthetic goggle that is made for the lab and is worn with the frame on.',
      features: ['Large synthetic frame'], norms: ['NORMA-SIN 1'] },
  ];
  const { stops, records, report } = await transform('uvex', rows);
  assert.deepEqual(stops, []);
  assert.deepEqual(records.map(record => [record.id, record.name, record.model, record.categoryIds.join(' '), record.description]), [
    ['uvex-gafa-sintetica-dos', 'Gafa sintética dos', undefined, 'ojos-y-cara', 'Gafa sintética para ensayos.'],
    ['uvex-goggle-sintetico-cuatro', 'Goggle sintético cuatro', undefined, 'ojos-y-cara', undefined],
    ['uvex-lente-sintetico-uno', 'Lente sintético uno', undefined, 'ojos-y-cara', 'Lente sintético para ensayos de laboratorio. Otra frase sintética.'],
  ]);
  assert.deepEqual(report.otherBrand.map(entry => entry.reason), ['de otra marca del mismo sitio']);
  const english = records.find(record => record.id === 'uvex-goggle-sintetico-cuatro');
  assert.equal(english.characteristics, undefined);
  assert.deepEqual(english.standards.map(standard => standard.text), ['NORMA-SIN 1']);
});

test('Derma Care: la descripción sale del primer párrafo y nunca del resumen cortado, la fila «Talla» se quita y la ficha técnica lleva la etiqueta de la configuración', async () => {
  const page = 'https://dermacare.mx/guante-sintetico-sin-1/';
  const row = { url: page, title: 'Guante sintÃ©tico', codes: [{ label: 'SKU', value: 'SIN-1' }], categories: ['Guantes Recubiertos'],
    summary: 'Guante sintético para ensayos de…', description: ['Guante sintético para ensayos. Puño sintético.', 'Segundo párrafo sintético.'],
    specs: [{ name: 'Talla', value: '25' }], documents: [{ label: 'Ver ficha técnica', url: 'https://dermacare.mx/wp-content/uploads/ficha-sintetica.pdf' }],
    variants: [{ label: '7', code: 'SIN-1-7', attributes: { Talla: '7' } }, { label: '8', code: 'SIN-1-8', attributes: { Talla: '8' } }] };
  const { stops, records: [record], report } = await transform('derma-care', [row]);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'derma-care-sin-1');
  assert.equal(record.name, 'Guante sintético SIN-1');
  assert.deepEqual(record.categoryIds, ['manos']);
  assert.equal(record.description, 'Guante sintético para ensayos. Puño sintético.');
  assert.equal(record.specifications, undefined);
  assert.deepEqual(record.variants.map(variant => [variant.label, variant.manufacturerCode]), [['7', 'SIN-1-7'], ['8', 'SIN-1-8']]);
  assert.deepEqual(record.documents.map(document => document.label), ['Ficha técnica del fabricante (PDF)', 'Página del producto en el sitio del fabricante']);
  // El título con caracteres rotos se repara y el informe lo dice; un texto de relleno no es una descripción.
  assert.deepEqual(report.repairs.map(repair => repair.after), ['Guante sintético']);
  const lamp = (await transform('derma-care', [{ url: 'https://dermacare.mx/lampara-sintetica/', title: 'Lámpara sintética', codes: [{ label: 'SKU', value: 'SIN-2' }], categories: ['Lámparas'], description: ['#N/A'] }])).records[0];
  assert.deepEqual(lamp.categoryIds, ['vial-y-senalizacion']);
  assert.equal(lamp.description, undefined);
});

test('JYRSA: el código es el título, el nombre es la primera línea del resumen, la descripción la sección «Función:» y las viñetas hacen los elementos', async () => {
  const page = 'https://jyrsa.com/producto/sin-100/';
  const row = {
    url: page, title: 'SIN-100', codes: [{ label: 'SKU', value: 'SIN-100-X' }], categories: ['Prendas resistentes al corte', 'Protección para manos'],
    summary: 'Guante sintético para ensayos.\nSynthetic glove for tests.',
    description: ['Función:', 'Protege la mano en ensayos sintéticos.', 'Uso en laboratorio', 'sintético.', 'Características:', '• Puño sintético.', '• Banda sintética de 19 mm', '(3/4”) de ancho.', 'Descarga las fichas técnicas aquí:', 'SIN-100'],
    features: ['• Banda sintética de 19 mm', '(3/4”) de ancho.', '• Puño sintético.'],
    specs: [{ name: 'Talla', value: 'Elige una opción Chica Grande' }, { name: 'Color', value: 'Gris' }],
    documents: [{ label: 'SIN-100.pdf', url: 'https://jyrsa.com/fichas/sin-100.pdf' }, { label: '', url: 'https://jyrsa.com/fichas/SIN-100-B.pdf' }],
  };
  const { stops, records: [record], report } = await transform('jyrsa', [row]);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'jyrsa-sin-100');
  assert.equal(record.model, 'SIN-100');
  assert.equal(record.name, 'Guante sintético para ensayos SIN-100');
  assert.deepEqual(record.categoryIds, ['manos']);
  assert.equal(record.description, 'Protege la mano en ensayos sintéticos. Uso en laboratorio sintético.');
  assert.deepEqual(record.characteristics, ['Banda sintética de 19 mm (3/4”) de ancho.', 'Puño sintético.']);
  assert.deepEqual(record.specifications, [{ name: 'Color', value: 'Gris' }]);
  assert.deepEqual(record.documents.map(document => document.label), ['Ficha técnica del fabricante: SIN-100 (PDF)', 'Ficha técnica del fabricante: SIN-100-B (PDF)', 'Página del producto en el sitio del fabricante']);
  assert.deepEqual(report.held, []);
  // Una página sin «Función:» no tiene descripción; un producto solo en «Accesorios» no tiene categoría que decida.
  const bare = await transform('jyrsa', [{ ...row, description: ['Características:', 'Puño sintético.'], categories: ['Accesorios', 'Protección para la cabeza'] }]);
  assert.equal(bare.records[0].description, undefined);
  assert.deepEqual(bare.records[0].categoryIds, ['cabeza']);
});

test('MCR Safety: el nombre y las características salen de las piezas del título, la descripción del primer párrafo de prosa, y las páginas de las líneas hechas en México quedan fuera por decisión de quien dirige el proyecto', async () => {
  const page = code => `https://www.mcrsafety.com.mx/${code.toLowerCase()}`;
  // Una pieza del título que es una frase de más de 80 caracteres y que la descripción repite: no es el párrafo de prosa.
  const LONG_PIECE = 'Palma sintética de nitrilo con un largo de laboratorio que pasa de ochenta caracteres en total.';
  const base = code => ({ url: page(code), codes: [{ label: 'SKU', value: code }], categories: ['Protección de brazos y manos', 'Guantes'] });
  const row = {
    ...base('SIN-100'), title: `SIN-100 - Guante™ sintético para ensayos - Puño sintético tejido de - ${LONG_PIECE}`,
    description: [LONG_PIECE, 'Guante sintético para ensayos', 'Características', 'Frase corta sintética.',
      'Párrafo sintético largo que empieza con mayúscula y que no termina con ningún signo de frase al final',
      'El guante sintético para ensayos lleva un puño tejido y una palma de nitrilo para trabajos de laboratorio. Es ligero.',
      'Otro párrafo sintético de prosa que no se usa, porque solo cuenta el primero que cumple la regla.'],
    specs: [{ name: 'Glove Size', value: 'Large' }, { name: 'Destreza', value: 'Alta' }, { name: 'Clasificación', value: 'Línea sintética' }],
    variants: [{ label: 'Chica / 7', attributes: { 'Glove Size': 'Chica / 7' }, code: '' }, { label: 'Grande / 9', attributes: { 'Glove Size': 'Grande / 9' }, code: '' }],
    norms: ['EN 388'],
  };
  const { stops, records: [record], report } = await transform('mcr-safety', [row]);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'mcr-safety-sin-100');
  assert.equal(record.name, 'Guante sintético para ensayos SIN-100');
  assert.deepEqual(record.categoryIds, ['manos']);
  // Cada pieza es una característica entera, aunque termine en «de».
  assert.deepEqual(record.characteristics, ['Puño sintético tejido de', 'Palma sintética de nitrilo con un largo de laboratorio que pasa de ochenta caracteres en total.']);
  assert.equal(record.description, 'El guante sintético para ensayos lleva un puño tejido y una palma de nitrilo para trabajos de laboratorio. Es ligero.');
  assert.deepEqual(record.specifications, [{ name: 'Destreza', value: 'Alta' }]);
  assert.deepEqual(record.variants.map(variant => variant.label), ['Chica / 7', 'Grande / 9']);
  assert.deepEqual(record.standards.map(standard => standard.text), ['EN 388']);
  assert.deepEqual(report.held, []);

  // El código con el separador sin un espacio, o sin separador; una primera pieza que no empieza con el código se
  // quita entera; un título que es solo el código no da nombre.
  const others = await transform('mcr-safety', [
    { ...base('SIN-101'), title: 'SIN-101 -Guante sintético dos' },
    { ...base('SIN-102'), title: 'SIN-102 Manga sintética tres.' },
    { ...base('SIN-103'), title: 'Serie SIN-103 - Lentes sintéticos cuatro - Mica sintética clara', categories: ['Protección ocular y facial'] },
    { ...base('SIN-104'), title: 'SIN-104' },
  ]);
  assert.deepEqual(others.stops, []);
  assert.deepEqual(others.records.map(item => [item.name, item.characteristics]), [
    ['Guante sintético dos SIN-101', undefined], ['Manga sintética tres SIN-102', undefined], ['Lentes sintéticos cuatro SIN-103', ['Mica sintética clara']],
  ]);
  assert.deepEqual(others.report.held.map(entry => entry.reason), ['el fabricante no publica un nombre']);

  // Dos selectores: ninguna variante, y el informe las cuenta.
  const two = await transform('mcr-safety', [{ ...row, variants: [...row.variants, { label: 'Azul sintético', attributes: { Color: 'Azul sintético' }, code: '' }] }]);
  assert.equal(two.records[0].variants, undefined);
  assert.deepEqual([...two.report.dropped.values()].filter(entry => entry.field === 'variante').map(entry => [entry.rule, entry.count]),
    [['opciones de dos selectores o más: sus combinaciones no se publican', 3]]);

  // Una página con la plantilla de las líneas hechas en México queda fuera por decisión de quien dirige el proyecto (17
  // de diciembre de 2026): no es una retenida.
  const mexican = await transform('mcr-safety', [{ ...row, description: ['BENEFICIOS', 'OPERACIÓN', 'LIMITACIONES DE USO'] }]);
  assert.deepEqual(mexican.records, []);
  assert.deepEqual(mexican.report.held, []);
  assert.deepEqual(mexican.report.outByDecision.map(entry => [entry.url, entry.reason]), [[page('SIN-100'), 'fuera por decisión de quien dirige el proyecto (17 de diciembre de 2026)']]);
});

test('MSA: sin código, el nombre es el título, solo las familias de equipo de protección, las variantes descontinuadas no se ofrecen y la misma página es el mismo número después de «/p/»', async () => {
  const page = (path, n) => `https://mx.msasafety.com/${path}/p/${n}?locale=es`;
  const long = `Orejera sintética con ${'banda sintética '.repeat(8)}para ensayos`;
  const rows = [
    { url: page('Proteccion-auditiva/Orejera-sintetica', '000999000100001001'), title: 'Orejera™ sintética', categories: ['Protección auditiva', 'Tapones y bandas'],
      summary: 'Lema sintético', description: ['Orejera sintética para ensayos de laboratorio. Otra frase sintética.', 'Segundo párrafo sintético.'],
      features: ['Banda sintética acolchada', 'arco sintético ajustable'], specs: [{ name: 'Mercados', value: 'Industria sintética' }, { name: 'UNSPSC', value: '46181900' }],
      variants: [
        { label: 'Orejera sintética chica', code: 'SIN-1', attributes: { Grupo: 'Orejera sintética' } },
        { label: 'Orejera sintética grande', code: 'SIN-2', attributes: { Grupo: 'Orejera sintética', Estado: 'Descontinuado' } },
        { label: long, code: 'SIN-3', attributes: { Grupo: 'Orejera sintética' } },
      ],
      documents: [{ label: 'Manual de instrucciones: Orejera sintética', url: 'https://mx.msasafety.com/manual-sintetico.pdf' }] },
    { url: page('Detectores-Portatiles/Detector-sintetico', '000999000100001002'), title: 'Detector sintético', categories: ['Detectores Portátiles', 'Multigas'] },
    { url: page('c', '000999000100001003'), title: 'Página sintética sin ruta' },
  ];
  const { stops, records: [record], report } = await transform('msa', rows);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'msa-orejera-sintetica');
  assert.equal(record.model, undefined);
  assert.equal(record.name, 'Orejera sintética');
  assert.deepEqual(record.categoryIds, ['auditiva']);
  assert.equal(record.description, 'Orejera sintética para ensayos de laboratorio. Otra frase sintética.');
  // Una línea que empieza con minúscula es su propio elemento (lowercaseJoins: false).
  assert.deepEqual(record.characteristics, ['Banda sintética acolchada', 'arco sintético ajustable']);
  assert.deepEqual(record.specifications, [{ name: 'Mercados', value: 'Industria sintética' }]);
  assert.deepEqual(record.variants.map(variant => [variant.label, variant.manufacturerCode]), [['Orejera sintética chica', 'SIN-1'], ['SIN-3', 'SIN-3']]);
  assert.deepEqual(record.documents.map(document => document.label), ['Manual de instrucciones: Orejera sintética', 'Página del producto en el sitio del fabricante']);
  assert.deepEqual(report.out.map(entry => entry.title), ['Detector sintético']);
  assert.deepEqual(report.held.map(entry => entry.reason), ['sin categoría del sitio (la página no tiene categorías)']);
  // La misma página con otra ruta: el mismo número después de «/p/».
  const { pageKey } = await moduleOf('msa');
  assert.equal(pageKey(page('Head-Protection/Hard-Hats/Synthetic', '000999000100001001')), pageKey(rows[0].url));
  assert.notEqual(pageKey(rows[1].url), pageKey(rows[0].url));
});

test('los lectores de las marcas, una regla a la vez, con filas sintéticas', async () => {
  const jyrsa = await import('../scripts/importar/marcas/jyrsa.mjs');
  const jyrsaRow = extra => jyrsa.reader({ title: 'SIN-1', summary: 'Guante sintético.', description: [], ...extra });
  // La sección «Función:» llega hasta el siguiente encabezado; una línea que termina en «:» pero niega no es uno.
  assert.deepEqual(jyrsaRow({ description: ['Función:', 'Protege la mano sintética.', 'No apto para:', 'ácidos sintéticos.', 'Características:', '• Puño.'] }).description,
    ['Protege la mano sintética.\nNo apto para:\nácidos sintéticos.']);
  // Solo «Función:» entera empieza la sección.
  assert.deepEqual(jyrsaRow({ description: ['Funcionamiento sintético del guante.', 'Función:', 'Protege la mano sintética.'] }).description, ['Protege la mano sintética.']);
  assert.deepEqual(jyrsaRow({ description: ['Funcionamiento sintético del guante.', 'Uso sintético.'] }).description, []);
  // El nombre pierde un punto final, no unos puntos suspensivos.
  assert.equal(jyrsaRow({ summary: 'Guante sintético para ensayos.\nOtra línea sintética.' }).name, 'Guante sintético para ensayos');
  assert.equal(jyrsaRow({ summary: 'Guante sintético para ensayos...\nOtra línea sintética.' }).name, 'Guante sintético para ensayos...');

  const uvex = await import('../scripts/importar/marcas/uvex.mjs');
  // Un resumen que repite el título, con otras mayúsculas o sin acentos, se quita; uno distinto se queda.
  assert.equal(uvex.reader({ title: 'Lente sintético uno', summary: 'LENTE SINTETICO UNO' }).summary, '');
  assert.equal(uvex.reader({ title: 'Lente sintético uno', summary: 'Lente sintético dos' }).summary, 'Lente sintético dos');

  const mcr = await import('../scripts/importar/marcas/mcr-safety.mjs');
  const mcrRow = extra => mcr.reader({ title: 'SIN-1 - Nombre sintético - Rasgo sintético', codes: [{ label: 'SKU', value: 'SIN-1' }], description: [], ...extra });
  // El código seguido del separador sin su espacio de antes: lo que sigue es el nombre.
  assert.equal(mcrRow({ title: 'SIN-1- Nombre sintético - Rasgo sintético' }).name, 'Nombre sintético');
  assert.equal(mcrRow({ title: 'SIN-1 -Nombre sintético - Rasgo sintético' }).name, 'Nombre sintético');
  assert.equal(mcrRow({}).name, 'Nombre sintético');
  // La descripción es el primer párrafo de prosa: empieza con mayúscula, cifra o signo de apertura; uno en minúscula no.
  const lower = 'texto sintético que empieza en minúscula y sigue largo, con más de ochenta caracteres para esta prueba.';
  const upper = 'Texto sintético que empieza con mayúscula y sigue largo, con más de ochenta caracteres para esta prueba.';
  assert.deepEqual(mcrRow({ description: [lower, upper] }).description, [upper]);
  assert.deepEqual(mcrRow({ description: [lower] }).description, []);

  const msa = await import('../scripts/importar/marcas/msa.mjs');
  // La misma página es el mismo número después de «/p/», con o sin el idioma en la dirección.
  const product = 'https://fabricante-sintetico.invalid/Familia/Producto/p/000100020003';
  assert.equal(msa.pageKey(`${product}?locale=es`), '000100020003');
  assert.equal(msa.pageKey(`${product}?locale=en`), '000100020003');
  assert.equal(msa.pageKey(product), '000100020003');
  assert.equal(msa.pageKey(`${product}#fichas`), '000100020003');
});

test('JYRSA: «Accesorios» está en su tabla de categorías y no decide; no queda entre las que la tabla no tiene', async () => {
  const row = { url: 'https://jyrsa.com/producto/sin-101/', title: 'SIN-101', summary: 'Casco sintético.', description: [], categories: ['Accesorios', 'Protección para la cabeza'] };
  const { records, report } = await transform('jyrsa', [row]);
  assert.deepEqual(records[0].categoryIds, ['cabeza']);
  assert.deepEqual([...report.unlistedCategories.keys()], []);
  const unknown = await transform('jyrsa', [{ ...row, categories: ['Categoría sintética nueva', 'Protección para la cabeza'] }]);
  assert.deepEqual([...unknown.report.unlistedCategories.keys()], ['Categoría sintética nueva']);
});

test('Safe-Fit: el código es el título de la pestaña, el encabezado con nombre se publica como está, el que es solo el código lleva el sustantivo de su página, «DESECHABLES» y «ropa seguridad» no deciden y cada copia de una página se deja fuera', async () => {
  const { settings } = await moduleOf('safe-fit');
  const site = 'https://www.safe-fit.com/';
  const row = {
    url: `${site}sintetico-1`, title: 'SINTÉTICO® SIN-1', codes: [{ label: 'SKU', value: 'OTRO-9' }, { label: 'Título de la página', value: 'SIN-1' }], categories: ['LENTES'],
    description: ['Lentes sintéticos para ensayos.'], documents: [{ label: 'Ficha técnica', url: `${site}s/sintetico-1.pdf` }],
  };
  const { stops, records: [record], report } = await transform('safe-fit', [row]);
  assert.deepEqual(stops, []);
  assert.equal(record.id, 'safe-fit-sin-1');
  assert.equal(record.model, 'SIN-1');
  assert.equal(record.name, 'SINTÉTICO SIN-1');
  assert.deepEqual(record.categoryIds, ['ojos-y-cara']);
  assert.equal(record.description, 'Lentes sintéticos para ensayos.');
  assert.equal(record.variants, undefined);
  assert.deepEqual(record.documents.map(document => document.label), ['Ficha técnica del fabricante (PDF)', 'Página del producto en el sitio del fabricante']);
  assert.deepEqual(report.held, []);

  // Un encabezado que es solo el código: el sustantivo de la configuración, que su página dice, va antes del código.
  const glove = Object.keys(settings.nouns).find(code => settings.nouns[code] === 'Guante');
  const plain = { url: `${site}sintetico-2`, title: glove, codes: [{ label: 'Título de la página', value: glove }], categories: ['USOS GENERALES'], description: ['Guante sintético para ensayos.'] };
  const named = await transform('safe-fit', [plain]);
  assert.deepEqual(named.stops, []);
  assert.equal(named.records[0].name, `Guante ${glove}`);
  assert.deepEqual(named.records[0].categoryIds, ['manos']);

  // Solo en «DESECHABLES» o en «ropa seguridad», sin una decisión por producto, no hay categoría del sitio: se retiene.
  for (const category of ['DESECHABLES', 'ropa seguridad']) {
    const alone = await transform('safe-fit', [{ ...row, url: `${site}sintetico-3`, title: 'Bata sintética SIN-3', codes: [{ label: 'Título de la página', value: 'SIN-3' }], categories: [category] }]);
    assert.deepEqual(alone.records, [], category);
    assert.equal(alone.report.held.length, 1, category);
  }

  // Cada copia de una página se deja fuera con el mismo motivo, que nombra la página que da la ficha (otra dirección).
  assert.ok(settings.skip.length > 0);
  for (const { url } of settings.skip) {
    const copy = await transform('safe-fit', [{ ...row, url }]);
    assert.deepEqual(copy.records, []);
    assert.equal(copy.report.omitted.length, 1);
    const [, page] = copy.report.omitted[0].reason.match(/^la configuración la deja fuera: la misma página del fabricante con otra dirección \((https:\/\/www\.safe-fit\.com\/[a-z0-9-]+)\)$/) ?? [];
    assert.ok(page && page !== url, url);
  }
});
