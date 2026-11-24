import test from 'node:test';
import assert from 'node:assert/strict';
import { transformRows } from '../scripts/importar/transformar.mjs';
import { PRODUCT_PAGE_LABEL, foundIn, pageText, proveOrigin } from '../scripts/importar/origen.mjs';
import { readJson } from './helpers.mjs';

// La prueba de origen (scripts/importar/origen.mjs): cada texto de una ficha que se supone del fabricante está en la
// página bajada. Se prueba por mutación: un lector que cambia una letra, agrega una palabra o une dos líneas que no
// están seguidas hace que la importación se detenga; cada pieza que no es del fabricante y que se excusa pasa. Filas
// sintéticas.
const catalog = await readJson('src/data/catalog.json');
const registry = await readJson('research/Sercom_Active_Fuentes_Catalogos.json');
const brands = await readJson('src/data/brands.json');
const SITE = 'https://www.goldeneagle.com.mx';
const URL = `${SITE}/producto-sintetico/?p=1`;

const row = (extra = {}) => ({
  url: URL, fetchedAt: '2026-11-20T10:00:00Z', status: 200, lang: 'es-MX',
  title: 'Guante sintético para ensayos', codes: [{ label: 'Código', value: 'SIN-100' }], categories: ['Guantes sintéticos'],
  summary: 'Primera frase sintética de la prueba. Segunda frase sintética de la prueba.',
  description: [], features: ['Línea sintética uno', 'Línea sintética dos', 'Línea sintética tres'],
  specs: [{ name: 'Material', value: 'Fibra sintética' }], variants: [], norms: ['NORMA-SINTÉTICA 100'], documents: [], images: [], ...extra,
});
const settings = { approvedOn: '2026-11-23', modelLabels: ['Código'], categories: { 'Guantes sintéticos': { categoryIds: ['manos'], noun: 'Guante' } } };
const run = (rows, reader, extra = {}) => transformRows({
  brand: { id: 'golden-eagle', name: 'Golden Eagle' }, rows, module: { settings: { ...settings, ...extra }, ...(reader && { reader }) },
  handWritten: { schemaVersion: 1, categories: catalog.categories, products: [] }, registry, brands,
});

test('el texto de la página es el de la fila, limpio y en su orden, unido con un espacio', () => {
  const text = pageText({ title: 'Título™', features: ['• Uno', 'Dos\nTres'], specs: [{ name: 'A', value: 'B' }], variants: [{ label: 'V', attributes: { Talla: 'Chica' } }] });
  assert.equal(text, 'Título Uno Dos Tres A B V Talla Chica');
});

test('un texto se encuentra solo con palabras enteras', () => {
  const page = 'Guantes de fibra sintética. Talla 10, color gris';
  assert.equal(foundIn(page, 'Guantes de fibra'), true);
  assert.equal(foundIn(page, 'sintética.'), true);
  assert.equal(foundIn(page, 'Talla 10, color gris'), true);
  assert.equal(foundIn(page, 'Guante'), false);
  assert.equal(foundIn(page, 'alla 10'), false);
  assert.equal(foundIn(page, 'Talla 1'), false);
  assert.equal(foundIn(page, ''), false);
});

test('sin lector, cada texto de la ficha se encuentra y la importación sigue', () => {
  const result = run([row()]);
  assert.deepEqual(result.stops, []);
  const [record] = result.records;
  assert.equal(record.name, 'Guante sintético para ensayos SIN-100');
  assert.deepEqual(record.characteristics, ['Línea sintética uno', 'Línea sintética dos', 'Línea sintética tres']);
});

test('un lector que cambia una letra detiene la importación y dice el producto, el campo y el texto', () => {
  const result = run([row()], item => ({ ...item, title: item.title.replace('sintético', 'sintetico') }));
  assert.deepEqual(result.stops, [`La prueba de origen no encuentra en la página bajada el nombre de golden-eagle-sin-100 (${URL}): «Guante sintetico para ensayos SIN-100». Es un defecto del importador o del lector de la marca; no se escribe nada.`]);
  const description = run([row()], item => ({ ...item, summary: item.summary.replace('Primera', 'Primero') }));
  assert.match(description.stops.join('\n'), /la descripción de golden-eagle-sin-100 .*«Primero frase sintética de la prueba\./);
});

test('un lector que agrega una palabra detiene la importación', () => {
  const result = run([row()], item => ({ ...item, features: [`${item.features[0]} reforzada`, ...item.features.slice(1)] }));
  assert.match(result.stops.join('\n'), /la característica 1 de golden-eagle-sin-100 .*«Línea sintética uno reforzada»/);
  const spec = run([row()], item => ({ ...item, specs: [{ name: 'Material', value: 'Fibra sintética gruesa' }] }));
  assert.match(spec.stops.join('\n'), /el valor de la especificación «Material» de golden-eagle-sin-100/);
});

test('un lector que une dos líneas seguidas pasa; uno que une dos que no están seguidas detiene la importación', () => {
  const joined = run([row()], item => ({ ...item, features: [`${item.features[0]} ${item.features[1]}`, item.features[2]] }));
  assert.deepEqual(joined.stops, []);
  assert.deepEqual(joined.records[0].characteristics, ['Línea sintética uno Línea sintética dos', 'Línea sintética tres']);
  const skipped = run([row()], item => ({ ...item, features: [`${item.features[0]} ${item.features[2]}`] }));
  assert.match(skipped.stops.join('\n'), /«Línea sintética uno Línea sintética tres»/);
});

test('un lector que escribe una norma que la página no tiene detiene la importación', () => {
  const result = run([row()], item => ({ ...item, norms: ['NORMA-SINTÉTICA 101'] }));
  assert.match(result.stops.join('\n'), /la norma 1 de golden-eagle-sin-100 .*«NORMA-SINTÉTICA 101»/);
});

// Las piezas que no son del fabricante, una por una, sobre una ficha armada a mano para la prueba.
const raw = row({
  title: 'SIN-100', variants: [{ label: 'njhv', code: 'SIN-100-A', attributes: { Color: 'njhv' } }, { label: 'Chica', code: 'SIN-100-B' }, { label: 'Chica', code: 'SIN-100-C' }],
  documents: [{ label: 'Descargar', url: `${SITE}/fichas/ficha-sintetica-1.pdf` }, { label: 'Manual sintético', url: `${SITE}/fichas/manual.pdf` }],
});
const proofSettings = {
  ...settings, variantLabels: { njhv: 'Naranja' }, codeAsLabel: true,
  documentLabels: { one: 'Ficha técnica del fabricante (PDF)', several: 'Ficha técnica del fabricante: {nombre} (PDF)' },
};
const base = { id: 'golden-eagle-sin-100', brandId: 'golden-eagle', model: 'SIN-100', name: 'Guante SIN-100', categoryIds: ['manos'], status: 'approved', source: { url: URL, checkedOn: '2026-11-20' } };
const failures = (extra, extraSettings = {}) => proveOrigin({ ...base, ...extra }, raw, { ...proofSettings, ...extraSettings }).map(failure => `${failure.field}: ${failure.text}`);

test('cada pieza excusada pasa: el código en el nombre, el sustantivo, el diccionario, la etiqueta de la configuración, el código como etiqueta', () => {
  assert.deepEqual(failures({}), []);
  assert.deepEqual(failures({
    variants: [
      { id: 'sin-100-a', label: 'Naranja', manufacturerCode: 'SIN-100-A' },
      { id: 'sin-100-b', label: 'Chica', manufacturerCode: 'SIN-100-B' },
      { id: 'sin-100-c', label: 'Chica (SIN-100-C)', manufacturerCode: 'SIN-100-C' },
      { id: 'sin-100-d', label: 'SIN-100-A', manufacturerCode: 'SIN-100-A' },
    ],
    documents: [
      { label: 'Ficha técnica del fabricante: ficha-sintetica-1 (PDF)', url: `${SITE}/fichas/ficha-sintetica-1.pdf` },
      { label: 'Ficha técnica del fabricante: Manual sintético (PDF)', url: `${SITE}/fichas/manual.pdf` },
      { label: 'Ficha técnica del fabricante (PDF)', url: `${SITE}/fichas/manual.pdf` },
      { label: PRODUCT_PAGE_LABEL, url: URL },
    ],
    image: { file: 'golden-eagle-sin-100.webp', alt: 'Guante SIN-100', sourceUrl: URL, usageConfirmed: true },
  }), []);
});

test('nada más se excusa', () => {
  assert.deepEqual(failures({ name: 'Arnés SIN-100' }), ['el nombre: Arnés SIN-100']);
  assert.deepEqual(failures({ name: 'Guante SIN-100 nuevo' }), ['el nombre: Guante SIN-100 nuevo']);
  assert.deepEqual(failures({ model: 'SIN-101', name: 'Guante SIN-101' }), ['el código: SIN-101']);
  assert.deepEqual(failures({ variants: [{ id: 'x', label: 'Grande', manufacturerCode: 'SIN-100-B' }] }), ['la variante 1: Grande']);
  assert.deepEqual(failures({ variants: [{ id: 'x', label: 'Chica (SIN-100-Z)', manufacturerCode: 'SIN-100-Z' }] }), ['el código de la variante 1: SIN-100-Z']);
  assert.deepEqual(failures({ variants: [{ id: 'x', label: 'Naranja', manufacturerCode: 'SIN-100-A' }] }, { variantLabels: {} }), ['la variante 1: Naranja']);
  assert.deepEqual(failures({ documents: [{ label: 'Ficha técnica del fabricante: Manual inventado (PDF)', url: `${SITE}/fichas/manual.pdf` }] }), ['el documento 1: Ficha técnica del fabricante: Manual inventado (PDF)']);
  assert.deepEqual(failures({ documents: [{ label: 'Manual sintético', url: `${SITE}/fichas/manual.pdf` }] }), ['el documento 1: Manual sintético']);
  assert.deepEqual(failures({ documents: [{ label: 'Manual sintético', url: `${SITE}/fichas/manual.pdf` }] }, { documentLabels: undefined, documentLabelsAsPublished: true }), []);
  assert.deepEqual(failures({ documents: [{ label: PRODUCT_PAGE_LABEL, url: `${SITE}/fichas/manual.pdf` }] }), [`el documento 1: ${PRODUCT_PAGE_LABEL}`]);
  assert.deepEqual(failures({ image: { file: 'golden-eagle-sin-100.webp', alt: 'Foto de un guante', sourceUrl: URL, usageConfirmed: true } }), ['el texto alternativo de la foto: Foto de un guante']);
  // El sustantivo solo vale si es el de la configuración, y el código del nombre solo si es el de la ficha.
  assert.deepEqual(failures({}, { categories: { 'Guantes sintéticos': { categoryIds: ['manos'] } } }), ['el nombre: Guante SIN-100']);
});
