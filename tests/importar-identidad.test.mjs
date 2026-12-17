import test from 'node:test';
import assert from 'node:assert/strict';
import { transformRows } from '../scripts/importar/transformar.mjs';
import { modelKey } from '../scripts/importar/texto.mjs';
import { validateCatalog, MAX_ID_LENGTH } from '../src/lib/catalog-policy.mjs';
import { readJson } from './helpers.mjs';

// Quién es cada producto bajado: código, id, nombre, categorías y si ya está escrito a mano (scripts/importar/
// identidad.mjs y transformar.mjs). Filas y fichas sintéticas; la marca es una real del registro porque el validador
// del catálogo la exige, y nada de su texto viene de ella.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');
const brand = { id: 'golden-eagle', name: 'Golden Eagle' };
const SITE = 'https://www.goldeneagle.com.mx';

const row = (n, extra = {}) => ({
  url: `${SITE}/producto-sintetico/?p=${n}`, fetchedAt: '2026-11-20T10:00:00Z', status: 200, lang: 'es-MX',
  title: `Producto sintético ${n}`, codes: [{ label: 'Código', value: `SIN-${n}00` }], categories: ['Guantes sintéticos'],
  summary: '', description: [], features: [], specs: [], variants: [], norms: [], documents: [], images: [], ...extra,
});
const settings = (extra = {}) => ({ approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } }, ...extra });
const handWritten = (...products) => ({ schemaVersion: 1, categories: catalog.categories, products });
const handRecord = (extra = {}) => ({ id: 'ficha-sintetica-a-mano', brandId: 'golden-eagle', model: 'MANO-1', name: 'Ficha sintética escrita a mano', categoryIds: ['manos'], status: 'draft', source: { url: `${SITE}/pagina-a-mano/`, checkedOn: '2026-11-20' }, ...extra });
const run = (rows, extra = {}, input = {}) => transformRows({ brand, rows, module: { settings: settings(extra), ...input.module }, handWritten: input.handWritten ?? handWritten(), otherFiles: input.otherFiles ?? [], existing: input.existing ?? null, registry, brands, acceptDrop: input.acceptDrop });
const heldReasons = result => result.report.held.map(entry => entry.reason);

test('el código sale de la etiqueta de la configuración, del título, de la dirección o de ninguna parte', () => {
  const codes = [{ label: 'Número', value: '5000' }, { label: 'Código', value: 'SIN-100' }];
  assert.equal(run([row(1, { codes })]).records[0].model, 'SIN-100');
  assert.equal(run([row(1, { codes })], { modelLabels: ['Número', 'Código'] }).records[0].model, '5000');
  assert.equal(run([row(1, { title: 'SIN-TIT', codes: [] })], { modelLabels: [], titleIsModel: true }).records[0].model, 'SIN-TIT');
  assert.equal(run([row(1)], { modelByUrl: { [`${SITE}/producto-sintetico/?p=1`]: 'SIN-100+' } }).records[0].model, 'SIN-100+');
  // Una marca sin códigos: ninguna ficha lleva model, y el id sale del nombre.
  const [record] = run([row(1)], { modelLabels: undefined, noModel: true }).records;
  assert.equal('model' in record, false);
  assert.equal(record.id, 'golden-eagle-producto-sintetico-1');
  assert.equal(record.name, 'Producto sintético 1');
});

test('un producto sin código, o con un código que rompe una regla, se retiene; un código largo pasa como código pero no en el nombre', () => {
  const result = run([row(1, { codes: [] }), row(2, { codes: [{ label: 'Código', value: 'AUTORIZADO-2' }] }), row(3, { codes: [{ label: 'Código', value: '70006953338' }] }), row(4, { title: 'Guante sintético', codes: [{ label: 'Código', value: '70006953339' }] })], { names: { '70006953339': 'Guante sintético 70006953339' } });
  assert.deepEqual(result.records.map(record => record.model), []);
  assert.deepEqual(heldReasons(result), [
    'el fabricante no publica un código para este producto',
    'el código «AUTORIZADO-2» no pasa las reglas del sitio: R-RULE-07, «oficial», «autorizado», distribuidor, sucursal o representante',
    'el nombre «Producto sintético 3 70006953338» no pasa las reglas del sitio: R-RULE-24, número con forma de teléfono («70006953338»)',
    'el nombre «Guante sintético 70006953339» no pasa las reglas del sitio: R-RULE-24, número con forma de teléfono («70006953339»)',
  ]);
  assert.equal(result.report.held[0].url, `${SITE}/producto-sintetico/?p=1`);
});

test('el id es la marca y el código sin acentos ni signos; dos productos con el mismo id se retienen los dos', () => {
  assert.equal(run([row(1, { codes: [{ label: 'Código', value: 'Ñandú-Ó 1/2' }] })]).records[0].id, 'golden-eagle-nandu-o-1-2');
  const twins = run([row(1, { codes: [{ label: 'Código', value: 'SIN 7' }] }), row(2, { codes: [{ label: 'Código', value: 'SIN-7' }] }), row(3)]);
  assert.deepEqual(twins.records.map(record => record.id), ['golden-eagle-sin-300']);
  assert.deepEqual(heldReasons(twins), ['otro producto de lo bajado da el mismo id (golden-eagle-sin-7)', 'otro producto de lo bajado da el mismo id (golden-eagle-sin-7)']);
  const long = run([row(1, { codes: [{ label: 'Código', value: 'S'.repeat(MAX_ID_LENGTH) }] })]);
  assert.deepEqual(long.records, []);
  assert.match(heldReasons(long)[0], new RegExp(`tiene ${MAX_ID_LENGTH + 'golden-eagle-'.length} caracteres y el máximo es ${MAX_ID_LENGTH}`));
});

test('el nombre es el título con el código si no lo lleva, o el sustantivo de la categoría con el código', () => {
  const result = run([row(1, { title: 'Guante sintético Térmico™' }), row(2, { title: 'Guante sintético sin-200 de prueba' })]);
  assert.deepEqual(result.records.map(record => record.name), ['Guante sintético Térmico SIN-100', 'Guante sintético sin-200 de prueba']);
  const nouns = run([row(1, { title: 'SIN-100', codes: [] })], { modelLabels: [], titleIsModel: true, nameFrom: 'noun', categories: { 'Guantes sintéticos': { categoryIds: ['manos'], noun: 'Guante sintético' } } });
  assert.equal(nouns.records[0].name, 'Guante sintético SIN-100');
  // Un nombre nunca se corta.
  const long = `Guante sintético ${'muy largo '.repeat(20)}de prueba`;
  assert.equal(run([row(1, { title: long })]).records[0].name, `${long} SIN-100`);
});

test('un nombre que rompe una regla, en inglés o repetido se retiene', () => {
  const result = run([
    row(1, { title: 'Guante sintético garantizado' }),
    row(2, { title: 'This is the synthetic glove for the tests and it is for your hands' }),
    row(3, { title: 'Guante repetido', codes: [{ label: 'Código', value: 'SIN-REP' }] }),
    row(4, { title: 'Guante repetido', codes: [{ label: 'Código', value: 'SIN-REP' }] }),
    row(5, { title: 'Guante sintÃ©tico japonÃ©s', codes: [{ label: 'Código', value: 'SIN-J' }] }),
    row(6, { title: 'Guante sintético japonés con â€ sueltas', codes: [{ label: 'Código', value: 'SIN-K' }] }),
  ]);
  assert.deepEqual(result.records.map(record => record.name), ['Guante sintético japonés SIN-J']);
  const reasons = heldReasons(result);
  assert.match(reasons[0], /^el nombre «Guante sintético garantizado SIN-100» no pasa las reglas del sitio: R-RULE-06/);
  assert.match(reasons[1], /está en inglés$/);
  assert.match(reasons[2], /el título lleva caracteres rotos que no se pueden reparar/);
  assert.deepEqual(reasons.slice(3), ['otro producto de lo bajado da el mismo id (golden-eagle-sin-rep)', 'otro producto de lo bajado da el mismo id (golden-eagle-sin-rep)']);
});

test('dos productos de códigos distintos que dan el mismo nombre se retienen los dos', () => {
  // El título ya lleva los dos códigos: el nombre de cada uno es el título, y sus ids son distintos.
  const title = 'Guante sintético par SIN-PA y SIN-PB';
  const result = run([
    row(1, { title, codes: [{ label: 'Código', value: 'SIN-PA' }] }),
    row(2, { title, codes: [{ label: 'Código', value: 'SIN-PB' }] }),
    row(3),
  ]);
  assert.deepEqual(result.records.map(record => record.id), ['golden-eagle-sin-300']);
  assert.deepEqual(result.report.held.map(entry => entry.url), [`${SITE}/producto-sintetico/?p=1`, `${SITE}/producto-sintetico/?p=2`]);
  assert.deepEqual(heldReasons(result), Array(2).fill(`otro producto de lo bajado tiene el mismo nombre («${title}»)`));
});

test('una ficha escrita a mano gana: por su código, por su página, por su id o por su nombre', () => {
  const hand = handWritten(handRecord(), handRecord({ id: 'otra-marca-sintetica', brandId: 'msa', model: 'SIN-300', name: 'Guante sintético de otra marca', source: { url: 'https://mx.msasafety.com/x/p/1', checkedOn: '2026-11-20' } }));
  const result = run([
    row(1, { codes: [{ label: 'Código', value: 'mano-1 ' }] }),
    row(2, { url: `${SITE}//pagina-a-mano#arriba` }),
    row(3, { codes: [{ label: 'Código', value: 'SIN 300' }], title: 'Ficha sintética', categories: ['Guantes sintéticos'] }),
    row(4, { title: 'Guante sintético de otra marca', codes: [] }),
    row(5),
  ], { modelLabels: ['Código'] }, { handWritten: hand });
  assert.deepEqual(result.report.omitted.map(entry => entry.reason), [
    'ya está escrito a mano (ficha-sintetica-a-mano): el mismo código',
    'ya está escrito a mano (ficha-sintetica-a-mano): la misma página',
    'ya está escrito a mano (otra-marca-sintetica): el mismo nombre',
  ]);
  // El código «SIN-300» es de otra marca: no la reclama. El nombre de otra marca sí, aunque el producto no tenga código.
  assert.deepEqual(result.records.map(record => record.model), ['SIN 300', 'SIN-500']);
  assert.deepEqual(heldReasons(result), []);
  const byId = run([row(1, { codes: [{ label: 'Código', value: 'A MANO' }] })], {}, { handWritten: handWritten(handRecord({ id: 'golden-eagle-a-mano' })) });
  assert.deepEqual(byId.report.omitted.map(entry => entry.reason), ['ya está escrito a mano (golden-eagle-a-mano): el mismo id']);
  const byName = run([row(1, { title: 'FICHA sintética ESCRITA a mano', codes: [{ label: 'Código', value: 'MANO-1' }] })], { modelLabels: ['Código'] }, { handWritten: handWritten(handRecord({ brandId: 'msa', name: 'Ficha sintética escrita a mano mano-1' })) });
  assert.deepEqual(byName.report.omitted.map(entry => entry.reason), ['ya está escrito a mano (ficha-sintetica-a-mano): el mismo nombre']);
  // La misma página según el módulo de la marca.
  const pageKey = url => /\/p\/(\d+)/.exec(url)?.[1];
  const byPage = run([row(1, { url: `${SITE}/otra-ruta/p/77?locale=es` })], {}, { handWritten: handWritten(handRecord({ source: { url: `${SITE}/ruta/p/77`, checkedOn: '2026-11-20' } })), module: { pageKey } });
  assert.deepEqual(byPage.report.omitted.map(entry => entry.reason), ['ya está escrito a mano (ficha-sintetica-a-mano): la misma página']);
});

test('el nombre o el id de una ficha importada de otra marca retienen el producto', () => {
  const otherFiles = [{ file: 'src/data/importado/msa.json', data: { schemaVersion: 1, brandId: 'msa', products: [{ id: 'golden-eagle-sin-200', name: 'Algo' }, { id: 'msa-x', name: 'producto SINTÉTICO 1 sin-100' }] } }];
  const result = run([row(1), row(2), row(3)], {}, { otherFiles });
  assert.deepEqual(result.records.map(record => record.id), ['golden-eagle-sin-300']);
  assert.deepEqual(heldReasons(result), ['el nombre «Producto sintético 1 SIN-100» ya lo tiene msa-x de msa.json', 'el id golden-eagle-sin-200 ya lo tiene golden-eagle-sin-200 de msa.json']);
});

test('la tabla de categorías en sus cuatro formas, más las que no lista y las de la configuración', () => {
  const categories = {
    Guantes: { categoryIds: ['manos'] }, Soldadura: { categoryIds: ['soldadura'] }, 'Prendas térmicas': { categoryIds: ['ropa'] },
    'Para manos': { categoryIds: ['manos'], alone: true }, Accesorios: null, Detectores: 'out',
  };
  const result = run([
    row(1, { categories: ['Guantes', 'Soldadura', 'Accesorios'] }),
    row(2, { categories: ['Prendas térmicas', 'Para manos'] }),
    row(3, { categories: ['Detectores', 'Accesorios'] }),
    row(4, { categories: ['Accesorios', 'Nueva del fabricante'] }),
    row(5, { categories: [] }),
    row(6, { categories: [] }),
  ], { categories, productCategoryIds: { 'SIN-500': ['ropa'] } });
  assert.deepEqual(result.records.map(record => [record.model, record.categoryIds]), [['SIN-100', ['manos', 'soldadura']], ['SIN-200', ['manos']], ['SIN-500', ['ropa']]]);
  assert.deepEqual(result.report.out, [{ title: 'Producto sintético 3', url: `${SITE}/producto-sintetico/?p=3`, categories: ['Detectores'] }]);
  assert.deepEqual(heldReasons(result), ['sin categoría del sitio (sus categorías del fabricante: Accesorios, Nueva del fabricante)', 'sin categoría del sitio (la página no tiene categorías)']);
  assert.deepEqual([...result.report.unlistedCategories], [['Nueva del fabricante', 1]]);
  assert.deepEqual(result.report.categories.get('Accesorios'), { action: 'no decide', count: 3 });
  assert.deepEqual(run([row(1, { categories: [] })], { categories: undefined, defaultCategoryIds: ['ropa'] }).records[0].categoryIds, ['ropa']);
});

test('el sustantivo de un producto (nouns) y sus categorías (productCategories) ganan sobre los de la tabla', () => {
  const categories = { 'Guantes sintéticos': { categoryIds: ['manos'], noun: 'Guante sintético' }, Detectores: 'out', Accesorios: null };
  const rows = [
    row(1, { title: 'SIN-100', codes: [], summary: 'Manga sintética tejida para ensayos.' }),
    row(2, { title: 'SIN-200', codes: [], categories: ['Detectores'], summary: 'Soporte sintético de prueba.' }),
    row(3, { title: 'SIN-300', codes: [], categories: ['Accesorios'] }),
    row(4, { title: 'SIN-400', codes: [] }),
  ];
  const result = run(rows, {
    modelLabels: [], titleIsModel: true, nameFrom: 'noun', categories,
    // Por código y por dirección; el sustantivo está en la página con otra mayúscula.
    nouns: { 'SIN-100': 'Manga sintética', [`${SITE}/producto-sintetico/?p=2`]: 'soporte sintético' },
    productCategories: { 'SIN-100': ['ropa'], 'SIN-200': ['ropa', 'manos'], 'SIN-300': ['alturas'] },
  });
  assert.deepEqual(result.stops, []);
  assert.deepEqual(result.records.map(record => [record.model, record.name, record.categoryIds]), [
    ['SIN-100', 'Manga sintética SIN-100', ['ropa']],
    // Una página marcada fuera de las diez categorías entra con las del producto.
    ['SIN-200', 'soporte sintético SIN-200', ['ropa', 'manos']],
    ['SIN-400', 'Guante sintético SIN-400', ['manos']],
  ]);
  // SIN-300: su categoría del fabricante no decide y no tiene sustantivo; con nameFrom noun se retiene aunque la
  // configuración le dé categorías.
  assert.deepEqual(heldReasons(result), ['ninguna de sus categorías tiene sustantivo en la configuración, y el nombre sale del sustantivo']);
  assert.deepEqual(result.report.out, []);
  // El sustantivo de un producto que su página no lleva detiene la importación (la prueba de origen).
  const absent = run([row(1, { title: 'SIN-100', codes: [], summary: 'Texto sintético sin la palabra.' })], {
    modelLabels: [], titleIsModel: true, nameFrom: 'noun', categories, nouns: { 'SIN-100': 'Manga sintética' },
  });
  assert.match(absent.stops.join('\n'), /La prueba de origen no encuentra en la página bajada el nombre de golden-eagle-sin-100 .*«Manga sintética SIN-100»/);
});

test('la unidad de venta sale solo de la configuración y solo si todas las categorías están en su tabla', () => {
  const categories = { Botas: { categoryIds: ['calzado'] }, Soldadura: { categoryIds: ['soldadura'] } };
  const result = run([row(1, { categories: ['Botas'] }), row(2, { categories: ['Botas', 'Soldadura'] })], { categories, saleUnits: { calzado: 'par' } });
  assert.deepEqual(result.records.map(record => record.saleUnit), ['par', undefined]);
});

test('un código retirado en la configuración se escribe retirado; cada ficha lleva su fuente y su aprobación', () => {
  const result = run([row(1), row(2, { fetchedAt: '2026-11-21T23:59:59Z' })], { retired: [{ model: 'sin-100', reason: 'El negocio dejó de ofrecerlo.' }] });
  assert.deepEqual(result.records.map(record => [record.id, record.status]), [['golden-eagle-sin-100', 'retired'], ['golden-eagle-sin-200', 'approved']]);
  assert.deepEqual(result.records[1].source, { url: `${SITE}/producto-sintetico/?p=2`, checkedOn: '2026-11-21' });
  assert.deepEqual(result.records[1].approval, { by: 'Propietario del proyecto', on: '2026-11-23', supplyConfirmed: true });
  assert.deepEqual(Object.keys(result.records[1]), ['id', 'brandId', 'model', 'name', 'categoryIds', 'status', 'documents', 'source', 'approval']);
});

test('las mismas filas en otro orden dan las mismas fichas y el mismo informe', () => {
  const rows = Array.from({ length: 12 }, (_, i) => row(i + 1, i === 4 ? { codes: [] } : i === 7 ? { categories: ['Otra'] } : {}));
  const shuffled = [...rows].reverse();
  [shuffled[0], shuffled[5]] = [shuffled[5], shuffled[0]];
  const a = run(rows);
  const b = run(shuffled);
  assert.deepEqual(b.records, a.records);
  const sorted = list => [...list].sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
  assert.deepEqual(sorted(b.report.held), sorted(a.report.held));
});

test('el código se compara como lo compara el validador del catálogo', () => {
  const pairs = [['AB-1', 'ab-1'], ['AB-1', ' AB-1 '], ['Ñ-1', 'N-1'], ['AB-1', 'AB1'], ['AB 1', 'AB-1'], ['Á', 'a'], ['ß', 'ss']];
  for (const [a, b] of pairs) {
    const product = (id, model) => ({ id, brandId: 'golden-eagle', model, name: id, categoryIds: ['manos'], status: 'draft' });
    const errors = validateCatalog({ schemaVersion: 1, categories: catalog.categories, products: [product('a', a), product('b', b)] }, registry);
    assert.equal(modelKey(a) === modelKey(b), errors.some(error => error.includes('modelo vacío o duplicado')), `${a} / ${b}`);
  }
});

test('la configuración retiene un producto por código o por dirección, con su motivo: no se importa, el informe lo lista y su ficha de antes no se conserva', () => {
  const reason = 'Sus variantes llevan los códigos de otro producto sintético.';
  const rows = [row(1), row(2), row(3)];
  const result = run(rows, { hold: [{ model: 'sin-200', reason }, { url: `${SITE}/producto-sintetico/?p=3`, reason: 'Página sintética que alguien tiene que revisar.' }] });
  assert.deepEqual(result.records.map(record => record.id), ['golden-eagle-sin-100']);
  assert.deepEqual(result.report.held.map(entry => [entry.url, entry.reason]), [
    [`${SITE}/producto-sintetico/?p=2`, `la configuración lo retiene: ${reason}`],
    [`${SITE}/producto-sintetico/?p=3`, 'la configuración lo retiene: Página sintética que alguien tiene que revisar.'],
  ]);
  // Una ficha de antes de un producto retenido no se conserva: no se publica mientras está retenido.
  const before = run(rows);
  const again = run(rows, { hold: [{ model: 'SIN-200', reason }] }, { existing: { products: before.records } });
  assert.deepEqual(again.records.map(record => record.id), ['golden-eagle-sin-100', 'golden-eagle-sin-300']);
  assert.deepEqual(again.report.kept, []);
});

test('un nombre que nombra otra marca del sitio, como palabra entera y como la escribe esa marca, retiene el producto', () => {
  const held = title => heldReasons(run([row(1, { title })]));
  assert.deepEqual(held('Lente sintético gris 3M SIN-100'), ['el nombre «Lente sintético gris 3M SIN-100» nombra otra marca del sitio («3M»)']);
  assert.deepEqual(held('Visor sintético para casco MSA'), ['el nombre «Visor sintético para casco MSA SIN-100» nombra otra marca del sitio («MSA»)']);
  assert.deepEqual(held('Guante sintético tipo Ansell'), ['el nombre «Guante sintético tipo Ansell SIN-100» nombra otra marca del sitio («Ansell»)']);
  // Su propia marca, una palabra que solo contiene el nombre de otra, o el nombre escrito de otra forma, no.
  for (const title of ['Guante sintético Golden Eagle', 'Guante sintético 3MX', 'Guante sintético MSAX', 'Guante sintético msa', 'Guante sintético Uvex']) {
    assert.deepEqual(held(title), [], title);
    assert.equal(run([row(1, { title })]).records.length, 1, title);
  }
});

test('el nombre que da la configuración (names) va sin el sustantivo de nounsBeforeName, aunque los dos nombren el producto', () => {
  // La configuración que los lleva a los dos la rechaza su revisión (importar-ajustes); aquí, que names gana entero.
  const page = row(1, { title: 'Línea sintética Pro', summary: 'Peto sintético de ensayo. Línea sintética de guantes.' });
  const both = run([page], { names: { 'SIN-100': 'Línea sintética de guantes' }, nounsBeforeName: { 'SIN-100': 'Peto' } });
  assert.deepEqual(both.stops, []);
  assert.equal(both.records[0].name, 'Línea sintética de guantes SIN-100');
  // Sin names, el sustantivo va delante del título.
  assert.equal(run([page], { nounsBeforeName: { 'SIN-100': 'Peto' } }).records[0].name, 'Peto Línea sintética Pro SIN-100');
});

test('un producto sin categoría del sitio se retiene, y el motivo dice también lo que impide su nombre', () => {
  const result = run([
    row(1, { categories: [], title: '' }),
    row(2, { categories: [] }),
    row(3, { categories: ['Cascos sintéticos'], title: 'Casco sintético garantizado' }),
  ]);
  assert.deepEqual(result.records, []);
  const reasons = heldReasons(result);
  assert.deepEqual(reasons.slice(0, 2), [
    'sin categoría del sitio (la página no tiene categorías); y el fabricante no publica un nombre',
    'sin categoría del sitio (la página no tiene categorías)',
  ]);
  assert.match(reasons[2], /^sin categoría del sitio \(sus categorías del fabricante: Cascos sintéticos\); y el nombre «Casco sintético garantizado SIN-300» no pasa las reglas del sitio: /);
});
