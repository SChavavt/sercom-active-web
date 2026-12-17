import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { textContext } from '../scripts/importar/contenido.mjs';
import { emptyReport, transformRows } from '../scripts/importar/transformar.mjs';
import { documentsOf, variantsOf } from '../scripts/importar/variantes.mjs';
import { registryLeaks } from '../scripts/scan-dist.mjs';
import { readJson } from './helpers.mjs';

// Las variantes y los documentos de una ficha importada (scripts/importar/variantes.mjs). Filas sintéticas.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');
const leaks = registryLeaks(registry, brands);
const SITE = 'https://www.goldeneagle.com.mx';
const PAGE = `${SITE}/producto-sintetico/?p=1`;
const PAGE_DOCUMENT = { label: 'Página del producto en el sitio del fabricante', url: PAGE };
const fresh = () => {
  const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
  return { report, context: textContext({ report, leaks, title: 'Producto sintético', url: PAGE }) };
};
const dropped = report => [...report.dropped.values()].map(entry => `${entry.field} · ${entry.rule} · ${entry.count}`);
const variantsFrom = (variants, settings = {}) => {
  const { report, context } = fresh();
  return { ...variantsOf({ variants }, settings, context), report };
};

test('una variante: su etiqueta como se publica, su código y un id del código (o de la etiqueta)', () => {
  const result = variantsFrom([{ label: 'Chica', code: 'SIN-1 CH', attributes: { Talla: 'Chica' } }, { label: 'Grande', attributes: { Talla: 'Grande' } }]);
  assert.deepEqual(result.variants, [{ id: 'sin-1-ch', label: 'Chica', manufacturerCode: 'SIN-1 CH' }, { id: 'grande', label: 'Grande' }]);
  assert.deepEqual([...result.attributes], ['talla']);
  assert.deepEqual(dropped(result.report), []);
  assert.equal(variantsFrom([]).variants, undefined);
});

test('sin etiqueta y sin código, o no ofrecida: fuera', () => {
  const result = variantsFrom([
    { label: '', code: '', attributes: { Talla: 'Chica' } },
    { label: 'Mediana', code: 'SIN-M', attributes: { Estado: 'Descontinuado', Talla: 'Mediana' } },
    { label: 'Grande', code: 'SIN-G', attributes: { Estado: 'Vigente', Talla: 'Grande' } },
  ], { variantsNotOffered: [{ attribute: 'Estado', value: 'Descontinuado' }] });
  assert.deepEqual(result.variants, [{ id: 'sin-g', label: 'Grande', manufacturerCode: 'SIN-G' }]);
  assert.deepEqual(dropped(result.report), ['variante · sin etiqueta y sin código · 1', 'variante · no se ofrece (Estado: Descontinuado) · 1']);
});

test('una etiqueta del diccionario de la configuración se usa en lugar de la publicada', () => {
  const result = variantsFrom([{ label: 'njhv', code: 'SIN-NJ' }, { label: 'azl', code: 'SIN-AZ' }], { variantLabels: { njhv: 'Naranja' } });
  assert.deepEqual(result.variants.map(variant => variant.label), ['Naranja', 'azl']);
});

test('una etiqueta que no se puede usar: su código, si la configuración lo dice; si no, fuera', () => {
  const at120 = 'E'.repeat(120);
  const rows = [
    { label: at120, code: 'SIN-1' },
    { label: `${at120}E`, code: 'SIN-2' },
    { label: 'Talla autorizada', code: 'SIN-3' },
    { label: '', code: 'SIN-4' },
    { label: `${at120}E` },
  ];
  const withCode = variantsFrom(rows, { codeAsLabel: true });
  assert.deepEqual(withCode.variants.map(variant => variant.label), [at120, 'SIN-2', 'SIN-3', 'SIN-4']);
  // La etiqueta que cambia por el código se cuenta aparte: la variante sí se escribe.
  assert.deepEqual(dropped(withCode.report).filter(line => !line.includes('R-RULE-07')), ['etiqueta de variante · etiqueta de más de 120 caracteres: se usa su código · 1', 'variante · etiqueta de más de 120 caracteres · 1']);
  assert.match(dropped(withCode.report).find(line => line.includes('R-RULE-07')), /^etiqueta de variante · R-RULE-07, .*: se usa su código · 1$/);
  assert.deepEqual(withCode.report.tally.get('variante'), { read: 5, written: 4 });
  const without = variantsFrom(rows);
  assert.deepEqual(without.variants.map(variant => variant.label), [at120]);
  assert.deepEqual(dropped(without.report).filter(line => !line.includes('R-RULE-07')), ['variante · etiqueta de más de 120 caracteres · 2', 'variante · sin etiqueta · 1']);
  assert.equal(dropped(without.report).filter(line => line.includes('R-RULE-07')).length, 1);
});

test('una etiqueta repetida lleva su código entre paréntesis; sin código, o si no cabe, fuera', () => {
  const result = variantsFrom([
    { label: 'Chica', code: 'SIN-1' }, { label: 'chica', code: 'SIN-2' }, { label: 'Chica' },
    { label: 'E'.repeat(110), code: 'SIN-3' }, { label: 'E'.repeat(110), code: 'SIN-4-LARGO' },
  ]);
  assert.deepEqual(result.variants.map(variant => variant.label), ['Chica', 'chica (SIN-2)', 'E'.repeat(110)]);
  assert.deepEqual(dropped(result.report), ['variante · etiqueta repetida · 2']);
});

test('un id repetido o más largo que el límite, o un código que rompe una regla: fuera', () => {
  const result = variantsFrom([
    { label: 'Uno', code: 'SIN 1' }, { label: 'Dos', code: 'SIN-1' },
    { label: 'Tres', code: 'S'.repeat(121) }, { label: 'Cuatro', code: 'S'.repeat(120) },
    { label: 'Cinco', code: 'AUTORIZADO-5' }, { label: 'Seis', code: '70006953338' },
  ]);
  assert.deepEqual(result.variants.map(variant => variant.label), ['Uno', 'Cuatro', 'Seis']);
  const lines = dropped(result.report);
  assert.deepEqual(lines.slice(0, 2), ['variante · id vacío o repetido · 1', 'variante · id de más de 120 caracteres · 1']);
  assert.match(lines[2], /^variante · código: R-RULE-07/);
});

const documentsFrom = (documents, settings = {}) => {
  const { report, context } = fresh();
  return { documents: documentsOf({ documents }, settings, PAGE, context), report };
};
const labels = { documentLabels: { one: 'Ficha técnica sintética (PDF)', several: 'Ficha técnica sintética: {nombre} (PDF)' } };

test('un documento lleva la etiqueta de uno; varios, la de varios con su nombre; la página del producto va al final', () => {
  assert.deepEqual(documentsFrom([{ label: 'Descargar', url: `${SITE}//fichas/sin-1.pdf` }], labels).documents, [
    { label: 'Ficha técnica sintética (PDF)', url: `${SITE}/fichas/sin-1.pdf` }, PAGE_DOCUMENT,
  ]);
  assert.deepEqual(documentsFrom([{ label: 'Manual sintético.PDF', url: `${SITE}/fichas/a.pdf` }, { label: '', url: `${SITE}/fichas/SIN-2.pdf?v=3` }], labels).documents, [
    { label: 'Ficha técnica sintética: Manual sintético (PDF)', url: `${SITE}/fichas/a.pdf` },
    { label: 'Ficha técnica sintética: SIN-2 (PDF)', url: `${SITE}/fichas/SIN-2.pdf?v=3` },
    PAGE_DOCUMENT,
  ]);
  assert.deepEqual(documentsFrom([], labels).documents, [PAGE_DOCUMENT]);
});

test('una dirección que el validador no acepta o que es del registro de investigación: fuera', () => {
  const [registryUrl] = leaks.urls;
  assert.ok(registryUrl);
  const result = documentsFrom([
    { label: 'A', url: 'http://fabricante-sintetico.invalid/a.pdf' }, { label: 'B', url: 'fichas/b.pdf' },
    { label: 'C', url: registryUrl }, { label: 'D', url: `${SITE}/fichas/d.pdf` },
  ], labels);
  assert.deepEqual(result.documents, [{ label: 'Ficha técnica sintética (PDF)', url: `${SITE}/fichas/d.pdf` }, PAGE_DOCUMENT]);
  assert.deepEqual(dropped(result.report), ['documento · dirección que el validador no acepta · 2', 'documento · dirección del registro de investigación · 1']);
});

test('las etiquetas publicadas, si la configuración las admite; sin configuración, fuera; nunca dos iguales', () => {
  const published = documentsFrom([
    { label: 'Manual sintético', url: `${SITE}/a.pdf` }, { label: 'Hoja autorizada', url: `${SITE}/b.pdf` },
    { label: 'manual sintético', url: `${SITE}/c.pdf` }, { label: 'Otro', url: `${SITE}/a.pdf` }, { label: '', url: `${SITE}/d.pdf` },
  ], { documentLabelsAsPublished: true });
  assert.deepEqual(published.documents, [{ label: 'Manual sintético', url: `${SITE}/a.pdf` }, PAGE_DOCUMENT]);
  const lines = dropped(published.report);
  assert.deepEqual(lines.filter(line => !line.includes('R-RULE-07')), ['documento · documento repetido · 1', 'documento · etiqueta repetida · 1', 'documento · sin etiqueta · 1']);
  const none = documentsFrom([{ label: 'Manual', url: `${SITE}/a.pdf` }]);
  assert.deepEqual(none.documents, [PAGE_DOCUMENT]);
  assert.deepEqual(dropped(none.report), ['documento · la configuración no dice su etiqueta · 1']);
  const several = documentsFrom([{ label: 'Manual', url: `${SITE}/a.pdf` }, { label: 'Manual.pdf', url: `${SITE}/b.pdf` }], labels);
  assert.deepEqual(several.documents.map(document => document.url), [`${SITE}/a.pdf`, PAGE]);
});

test('una fila de la tabla que dicen las variantes se quita solo si las variantes escritas la llevan', () => {
  const run = variants => transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands,
    rows: [{
      url: PAGE, fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: 'Guante sintético', codes: [{ label: 'Código', value: 'SIN-1' }],
      categories: ['Guantes sintéticos'], specs: [{ name: 'Talla', value: 'Chica, Grande' }, { name: 'Material', value: 'Fibra' }], variants,
    }],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } }, variantSpecs: ['Talla'], variantsNotOffered: [{ attribute: 'Estado', value: 'Descontinuado' }] } },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  const carried = run([{ label: 'Chica', code: 'SIN-1-CH', attributes: { Talla: 'Chica' } }]);
  assert.deepEqual(carried.stops, []);
  assert.deepEqual(carried.records[0].specifications, [{ name: 'Material', value: 'Fibra' }]);
  assert.deepEqual(carried.records[0].variants, [{ id: 'sin-1-ch', label: 'Chica', manufacturerCode: 'SIN-1-CH' }]);
  const notOffered = run([{ label: 'Chica', code: 'SIN-1-CH', attributes: { Talla: 'Chica', Estado: 'Descontinuado' } }]);
  assert.deepEqual(notOffered.records[0].specifications, [{ name: 'Talla', value: 'Chica, Grande' }, { name: 'Material', value: 'Fibra' }]);
  assert.equal(notOffered.records[0].variants, undefined);
});

test('un valor que la configuración deja fuera (dropValues) quita la fila o la variante entera, para los productos que nombra', async () => {
  const { specificationsOf, valuesToDrop } = await import('../scripts/importar/contenido.mjs');
  const settings = { dropValues: [{ value: '99999', products: ['SIN-1', `${SITE}/producto-sintetico/?p=2`] }, { value: 'Valor sintético de relleno' }] };
  // Por código, por página y para todos los productos.
  assert.deepEqual([...valuesToDrop(settings, 'SIN-1', PAGE)], ['99999', 'Valor sintético de relleno']);
  assert.deepEqual([...valuesToDrop(settings, 'SIN-2', `${SITE}/producto-sintetico/?p=2`)], ['99999', 'Valor sintético de relleno']);
  assert.deepEqual([...valuesToDrop(settings, 'SIN-3', `${SITE}/producto-sintetico/?p=3`)], ['Valor sintético de relleno']);
  const context = dropValues => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    return { report, context: textContext({ report, leaks, title: 'Producto sintético', url: PAGE, dropValues }) };
  };
  // La fila de la tabla con ese valor exacto se va; otra con un valor que solo lo contiene se queda.
  const table = context(valuesToDrop(settings, 'SIN-1', PAGE));
  const specs = [{ name: 'Talla', value: '99999' }, { name: 'Calibre', value: '99999 sintético' }, { name: 'Material', value: 'Fibra sintética' }];
  assert.deepEqual(specificationsOf({ specs }, {}, new Set(), table.context).specifications, [{ name: 'Calibre', value: '99999 sintético' }, { name: 'Material', value: 'Fibra sintética' }]);
  assert.deepEqual(dropped(table.report), ['especificación · valor que la configuración deja fuera (dropValues) · 1']);
  assert.deepEqual(table.report.tally.get('especificación'), { read: 3, written: 2 });
  // Otro producto conserva la fila.
  const other = context(valuesToDrop(settings, 'SIN-3', `${SITE}/producto-sintetico/?p=3`));
  assert.equal(specificationsOf({ specs }, {}, new Set(), other.context).specifications.length, 3);
  // Una variante con ese valor en su etiqueta o en un atributo se va; si no queda ninguna, el producto no tiene variantes.
  const variants = context(valuesToDrop(settings, 'SIN-1', PAGE));
  const result = variantsOf({ variants: [{ label: '99999', code: 'SIN-1-A', attributes: { Talla: '99999' } }, { label: 'Única', code: 'SIN-1-B', attributes: { Talla: 'Valor sintético de relleno' } }] }, {}, variants.context);
  assert.equal(result.variants, undefined);
  assert.deepEqual(dropped(variants.report), ['variante · valor que la configuración deja fuera (dropValues) · 2']);
});

test('una fila con otro nombre que el atributo de las variantes (variantSpecs { name, attribute }) se quita solo si las variantes escritas llevan ese atributo', () => {
  const run = variants => transformRows({
    brand: { id: 'golden-eagle', name: 'Golden Eagle' }, registry, brands,
    rows: [{
      url: PAGE, fetchedAt: '2026-11-20T10:00:00Z', status: 200, title: 'Overol sintético', codes: [{ label: 'Código', value: 'SIN-1' }],
      categories: ['Guantes sintéticos'], specs: [{ name: 'Tallas', value: 'CH, GDE' }, { name: 'Talla', value: 'Única sintética' }, { name: 'Material', value: 'Fibra' }], variants,
    }],
    module: { settings: { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } }, variantSpecs: [{ name: 'Tallas', attribute: 'Talla' }] } },
    handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] },
  });
  // Las variantes llevan «Talla»: la fila «Tallas» se va y se cuenta; la fila «Talla» no está en variantSpecs y se queda.
  const carried = run([{ label: 'CH', attributes: { Talla: 'CH' } }, { label: 'GDE', attributes: { Talla: 'GDE' } }]);
  assert.deepEqual(carried.stops, []);
  assert.deepEqual(carried.records[0].specifications, [{ name: 'Talla', value: 'Única sintética' }, { name: 'Material', value: 'Fibra' }]);
  assert.deepEqual(dropped(carried.report).filter(line => line.startsWith('especificación')), ['especificación · la dicen las variantes · 1']);
  // Sin variantes que la lleven, la fila se queda.
  const none = run([]);
  assert.deepEqual(none.records[0].specifications.map(spec => spec.name), ['Tallas', 'Talla', 'Material']);
  const other = run([{ label: 'Rojo', attributes: { Color: 'Rojo' } }]);
  assert.deepEqual(other.records[0].specifications.map(spec => spec.name), ['Tallas', 'Talla', 'Material']);
});

test('con oneSelector, las opciones de dos selectores o más no son variantes: se cuentan y el producto queda sin variantes', () => {
  const two = [
    { label: 'Chica', attributes: { Talla: 'Chica' } }, { label: 'Grande', attributes: { Talla: 'Grande' } },
    { label: 'Azul sintético', attributes: { Color: 'Azul sintético' } },
  ];
  const dropped2 = variantsFrom(two, { oneSelector: true });
  assert.equal(dropped2.variants, undefined);
  assert.deepEqual([...dropped2.attributes], []);
  assert.deepEqual(dropped(dropped2.report), ['variante · opciones de dos selectores o más: sus combinaciones no se publican · 3']);
  // Las leídas son las escritas más las dejadas fuera.
  assert.deepEqual(dropped2.report.tally.get('variante'), { read: 3, written: 0 });
  // Las de un solo selector, también sin atributos, son variantes.
  const one = variantsFrom(two.slice(0, 2), { oneSelector: true });
  assert.deepEqual(one.variants.map(variant => variant.label), ['Chica', 'Grande']);
  assert.deepEqual(dropped(one.report), []);
  assert.deepEqual(variantsFrom([{ label: 'Chica' }, { label: 'Grande' }], { oneSelector: true }).variants.map(variant => variant.label), ['Chica', 'Grande']);
  // Una opción con dos atributos es de dos selectores.
  assert.equal(variantsFrom([{ label: 'Chica azul', attributes: { Talla: 'Chica', Color: 'Azul' } }], { oneSelector: true }).variants, undefined);
  // Sin la clave, cada opción es una variante.
  assert.deepEqual(variantsFrom(two).variants.map(variant => variant.label), ['Chica', 'Grande', 'Azul sintético']);
});

test('con oneSelector, dos nombres de atributo que solo cambian en mayúsculas o acentos son un mismo selector', () => {
  const options = [{ label: 'Chica', attributes: { Talla: 'Chica' } }, { label: 'Grande', attributes: { talla: 'Grande' } }, { label: 'Mediana', attributes: { TALLA: 'Mediana' } }];
  assert.deepEqual(variantsFrom(options, { oneSelector: true }).variants.map(variant => variant.label), ['Chica', 'Grande', 'Mediana']);
  const accents = [{ label: 'Azul', attributes: { Color: 'Azul' } }, { label: 'Rojo', attributes: { 'Cólor': 'Rojo' } }];
  assert.deepEqual(variantsFrom(accents, { oneSelector: true }).variants.map(variant => variant.label), ['Azul', 'Rojo']);
});

test('una etiqueta que la configuración dice en inglés (englishTexts): su código, con codeAsLabel, contado aparte; sin él, fuera', () => {
  const english = 'Synthetic part, large, for the bench';
  const englishTexts = new Set([createHash('sha256').update(english, 'utf8').digest('hex')]);
  const rows = [{ label: english, code: 'SIN-1' }, { label: english, code: 'SIN-2' }, { label: 'Pieza sintética chica', code: 'SIN-3' }, { label: 'Large', code: 'SIN-4' }];
  const run = settings => {
    const report = emptyReport({ id: 'golden-eagle', name: 'Golden Eagle' });
    const context = textContext({ report, leaks, title: 'Producto sintético', url: PAGE, englishTexts });
    return { ...variantsOf({ variants: rows }, settings, context), report };
  };
  const withCode = run({ codeAsLabel: true });
  assert.deepEqual(withCode.variants.map(variant => variant.label), ['SIN-1', 'SIN-2', 'Pieza sintética chica', 'Large']);
  assert.deepEqual(dropped(withCode.report), ['etiqueta de variante · en inglés (englishTexts): se usa su código · 2']);
  assert.deepEqual(withCode.report.tally.get('variante'), { read: 4, written: 4 });
  const without = run({});
  assert.deepEqual(without.variants.map(variant => variant.label), ['Pieza sintética chica', 'Large']);
  assert.deepEqual(dropped(without.report), ['variante · en inglés (englishTexts) · 2']);
});
